import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  query,
  runTransaction,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { db } from '../config/firebase';
import { compareUnitsBySerial, computeStockFromUnits, parseSerialNumbers } from '../utils/format';
import { writeLog } from './auditLogs';
import {
  AppError,
  asAppError,
  withId,
  type Borrowing,
  type BorrowingItem,
  type Item,
  type Unit,
} from './types';

export async function generateUnitsForItem(
  itemId: string,
  itemName: string,
  count: number,
  location = '',
  timestamp = new Date().toISOString(),
): Promise<number> {
  const safeCount = Math.min(Math.max(0, Math.floor(count)), 100);
  if (safeCount === 0) return 0;
  const prefix = itemName.trim().slice(0, 12) || 'UNIT';
  const batch = writeBatch(db);
  for (let idx = 0; idx < safeCount; idx += 1) {
    const unitRef = doc(collection(db, 'items', itemId, 'units'));
    batch.set(unitRef, {
      itemId,
      serial: `${prefix}-${String(idx + 1).padStart(3, '0')}`,
      status: 'available',
      location,
      notes: '',
      qrId: unitRef.id,
      createdAt: timestamp,
      updatedAt: timestamp,
    });
  }
  await batch.commit();
  return safeCount;
}

export async function resolveBorrowedUnitIdsForLine(
  itemId: string,
  line: Pick<BorrowingItem, 'quantity' | 'serialNumber'>,
  borrowerUid: string,
  includeUnassignedLegacy = false,
): Promise<string[]> {
  const snap = await getDocs(collection(db, 'items', itemId, 'units'));
  const borrowedUnits = snap.docs
    .map((row) => withId<Unit>(row.id, { ...row.data(), itemId }))
    .filter((u) => u.status === 'borrowed')
    .sort(compareUnitsBySerial);
  if (borrowedUnits.length === 0) return [];

  const serials = parseSerialNumbers(line.serialNumber);
  if (serials.length > 0) {
    const serialSet = new Set(serials);
    return borrowedUnits.filter((u) => serialSet.has(u.serial)).map((u) => u._id);
  }
  return borrowedUnits
    .filter((u) => u.borrowedByUid === borrowerUid || (includeUnassignedLegacy && !u.borrowedByUid))
    .slice(0, Math.max(1, line.quantity))
    .map((u) => u._id);
}

export async function listUnits(itemId: string): Promise<Unit[]> {
  try {
    const snap = await getDocs(collection(db, 'items', itemId, 'units'));
    return snap.docs
      .map((row) => withId<Unit>(row.id, { ...row.data(), itemId }))
      .sort(compareUnitsBySerial);
  } catch (error) {
    asAppError(error);
  }
}

export async function syncItemStockFromUnits(
  itemId: string,
): Promise<{ totalQuantity: number; availableQuantity: number } | null> {
  try {
    const [unitsSnap, itemSnap] = await Promise.all([
      getDocs(collection(db, 'items', itemId, 'units')),
      getDoc(doc(db, 'items', itemId)),
    ]);
    if (unitsSnap.empty || !itemSnap.exists()) return null;
    const units = unitsSnap.docs.map((row) => row.data() as Unit);
    const next = computeStockFromUnits(units);
    const itemData = itemSnap.data() as Item;
    if (
      itemData.totalQuantity !== next.totalQuantity ||
      itemData.availableQuantity !== next.availableQuantity
    ) {
      await updateDoc(doc(db, 'items', itemId), {
        totalQuantity: next.totalQuantity,
        availableQuantity: next.availableQuantity,
        updatedAt: new Date().toISOString(),
      });
    }
    return next;
  } catch (error) {
    asAppError(error);
  }
}

export async function addUnit(
  itemId: string,
  fields: { serial: string; status: Unit['status']; location?: string; notes?: string },
  actorEmail: string,
): Promise<void> {
  try {
    const ref = doc(collection(db, 'items', itemId, 'units'));
    const now = new Date().toISOString();
    await setDoc(ref, {
      itemId,
      serial: fields.serial,
      status: fields.status,
      location: fields.location ?? '',
      notes: fields.notes ?? '',
      qrId: ref.id,
      createdAt: now,
      updatedAt: now,
    });
    await syncItemStockFromUnits(itemId);
    writeLog('ADD_UNIT', `เพิ่ม Unit: ${fields.serial} ให้กับ item ${itemId}`, actorEmail);
  } catch (error) {
    asAppError(error);
  }
}

export async function updateUnit(
  itemId: string,
  unitId: string,
  fields: Partial<{ serial: string; status: Unit['status']; location: string; notes: string }>,
  actorEmail: string,
): Promise<void> {
  try {
    const now = new Date().toISOString();
    const payload = {
      ...fields,
      ...(fields.status && fields.status !== 'borrowed' ? { borrowedByUid: '' } : {}),
      updatedAt: now,
    };
    await updateDoc(doc(db, 'items', itemId, 'units', unitId), payload);
    await syncItemStockFromUnits(itemId);
    writeLog(
      'UPDATE_UNIT',
      `อัปเดต Unit ${unitId}${fields.status ? ` → ${fields.status}` : ''}`,
      actorEmail,
    );
  } catch (error) {
    asAppError(error);
  }
}

export async function deleteUnit(
  itemId: string,
  unitId: string,
  actorEmail: string,
): Promise<void> {
  try {
    await deleteDoc(doc(db, 'items', itemId, 'units', unitId));
    await syncItemStockFromUnits(itemId);
    writeLog('DELETE_UNIT', `ลบ Unit ${unitId} จาก item ${itemId}`, actorEmail);
  } catch (error) {
    asAppError(error);
  }
}

export async function getUnit(itemId: string, unitId: string): Promise<Unit | null> {
  try {
    const snap = await getDoc(doc(db, 'items', itemId, 'units', unitId));
    if (!snap.exists()) return null;
    return withId<Unit>(snap.id, { ...snap.data(), itemId });
  } catch (error) {
    asAppError(error);
  }
}

export async function listMaintenanceUnitsForItems(
  items: Item[],
): Promise<Array<Unit & { itemName: string }>> {
  try {
    // Only check items that have missing/unavailable stock to avoid scanning every item.
    // Note: Keep per-candidate query until collectionGroup index is deployed alongside hosting.
    const candidates = items.filter((item) => item.availableQuantity < item.totalQuantity);
    if (candidates.length === 0) return [];
    const groups = await Promise.all(
      candidates.map(async (item) => {
        const snap = await getDocs(
          query(collection(db, 'items', item._id, 'units'), where('status', '==', 'maintenance')),
        );
        return snap.docs.map((row) => ({
          ...withId<Unit>(row.id, { ...row.data(), itemId: item._id }),
          itemName: item.name,
        }));
      }),
    );
    return groups.flat();
  } catch (error) {
    asAppError(error);
  }
}

export async function completeUnitMaintenance(
  itemId: string,
  unitId: string,
  actorEmail: string,
): Promise<string> {
  try {
    let errorMessage = '';
    let unitSerial = unitId;
    const now = new Date().toISOString();

    await runTransaction(db, async (tx) => {
      errorMessage = '';
      const unitRef = doc(db, 'items', itemId, 'units', unitId);
      const itemRef = doc(db, 'items', itemId);
      const [unitSnap, itemSnap] = await Promise.all([tx.get(unitRef), tx.get(itemRef)]);

      if (!unitSnap.exists()) {
        errorMessage = 'ไม่พบ Unit นี้ในระบบ';
        return;
      }
      const unit = unitSnap.data() as Unit;
      unitSerial = unit.serial || unitId;
      if (unit.status !== 'maintenance') {
        errorMessage = `Unit ${unitSerial} ไม่ได้อยู่ในสถานะซ่อมบำรุง`;
        return;
      }

      if (itemSnap.exists()) {
        const itemData = itemSnap.data() as Item;
        const available = Number(itemData.availableQuantity || 0);
        const total = Number(itemData.totalQuantity || available);
        tx.update(itemRef, {
          availableQuantity: total > 0 ? Math.min(total, available + 1) : available + 1,
          updatedAt: now,
        });
      }

      tx.update(unitRef, {
        status: 'available',
        borrowedByUid: '',
        updatedAt: now,
      });
    });

    if (errorMessage) throw new AppError(errorMessage);
    writeLog(
      'COMPLETE_MAINTENANCE',
      `ซ่อมบำรุงเสร็จและคืนเข้าสต็อก: Unit ${unitSerial}`,
      actorEmail,
    );
    return `ซ่อม ${unitSerial} เสร็จและคืนเข้าสต็อกเรียบร้อย`;
  } catch (error) {
    asAppError(error);
  }
}

export async function processUnitScanAction(input: {
  itemId: string;
  unitId: string;
  action: 'checkout' | 'return';
  borrowingId?: string;
  actorEmail: string;
}): Promise<string> {
  try {
    let errorMessage = '';
    let unitSerial = input.unitId;
    const now = new Date().toISOString();

    await runTransaction(db, async (tx) => {
      errorMessage = '';
      const unitRef = doc(db, 'items', input.itemId, 'units', input.unitId);
      const itemRef = doc(db, 'items', input.itemId);
      const borrowRef = input.borrowingId ? doc(db, 'borrowings', input.borrowingId) : null;

      // Read all documents before any writes (Firestore transaction requirement).
      const [unitSnap, itemSnap, borrowSnap] = await Promise.all([
        tx.get(unitRef),
        tx.get(itemRef),
        borrowRef ? tx.get(borrowRef) : Promise.resolve(null),
      ]);

      if (!unitSnap.exists()) {
        errorMessage = 'ไม่พบ Unit นี้ในระบบ';
        return;
      }

      const unit = unitSnap.data() as Unit;
      unitSerial = unit.serial || input.unitId;

      if (input.action === 'checkout' && unit.status !== 'available') {
        errorMessage = `Unit ${unitSerial} ไม่ได้อยู่ในสถานะว่าง`;
        return;
      }
      if (input.action === 'return' && unit.status !== 'borrowed') {
        errorMessage = `Unit ${unitSerial} ไม่ได้อยู่ในสถานะถูกยืม`;
        return;
      }

      const itemData = itemSnap.exists() ? itemSnap.data() : null;
      const available = Number(itemData?.availableQuantity ?? 0);
      const total = Number(itemData?.totalQuantity ?? available);

      if (borrowRef && borrowSnap) {
        if (!borrowSnap.exists()) {
          errorMessage = 'ไม่พบใบคำขอยืมที่เลือก';
          return;
        }
        const borrowing = borrowSnap.data() as Borrowing;

        if (input.action === 'checkout') {
          if (borrowing.status !== 'approved') {
            errorMessage = 'ใบคำขอยืมต้องอยู่ในสถานะอนุมัติแล้วก่อนส่งมอบ';
            return;
          }
          // availableQuantity was already decremented when status moved pending -> approved.
          const updatedItems = (borrowing.items || []).map((line) =>
            line.itemId === input.itemId ? { ...line, serialNumber: unitSerial } : line,
          );
          tx.update(borrowRef, {
            items: updatedItems,
            status: 'borrowed',
            updatedAt: now,
          });
          tx.update(unitRef, {
            status: 'borrowed',
            borrowedByUid: borrowing.firebaseUid,
            updatedAt: now,
          });
          return;
        }

        if (borrowing.status !== 'borrowed' && borrowing.status !== 'overdue') {
          errorMessage = 'ใบคำขอยืมนี้ไม่ได้อยู่ในสถานะกำลังยืม';
          return;
        }
        const matchedLine = (borrowing.items || []).find((line) => line.itemId === input.itemId);
        const returnQty = Number(matchedLine?.quantity ?? 1);
        if (itemSnap.exists()) {
          tx.update(itemRef, {
            availableQuantity:
              total > 0 ? Math.min(total, available + returnQty) : available + returnQty,
            updatedAt: now,
          });
        }
        tx.update(borrowRef, {
          status: 'returned',
          actualReturnDate: now,
          updatedAt: now,
        });
        tx.update(unitRef, { status: 'available', borrowedByUid: '', updatedAt: now });
        return;
      }

      // Walk-in / standalone unit scan without a borrowing document.
      if (itemSnap.exists()) {
        const nextAvailable =
          input.action === 'checkout'
            ? Math.max(0, available - 1)
            : total > 0
              ? Math.min(total, available + 1)
              : available + 1;
        tx.update(itemRef, { availableQuantity: nextAvailable, updatedAt: now });
      }
      tx.update(unitRef, {
        status: input.action === 'checkout' ? 'borrowed' : 'available',
        borrowedByUid: '',
        updatedAt: now,
      });
    });

    if (errorMessage) throw new AppError(errorMessage);
    writeLog(
      input.action === 'checkout' ? 'QR_CHECKOUT' : 'QR_RETURN',
      `${input.action === 'checkout' ? 'สแกน QR ส่งมอบ' : 'สแกน QR รับคืน'} Unit ${unitSerial}${
        input.borrowingId ? ` (ใบยืม ${input.borrowingId})` : ''
      }`,
      input.actorEmail,
    );
    return input.action === 'checkout'
      ? `บันทึกส่งมอบ ${unitSerial} เรียบร้อย`
      : `บันทึกรับคืน ${unitSerial} เรียบร้อย`;
  } catch (error) {
    asAppError(error);
  }
}
