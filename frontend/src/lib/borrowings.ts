import {
  collection,
  doc,
  getDoc,
  getDocs,
  limit,
  orderBy,
  query,
  runTransaction,
  updateDoc,
  where,
} from 'firebase/firestore';
import { db } from '../config/firebase';
import { compareUnitsBySerial } from '../utils/format';
import { writeLog } from './auditLogs';
import {
  AppError,
  asAppError,
  byNewest,
  withId,
  type AppUser,
  type Borrowing,
  type Item,
  type Unit,
} from './types';
import { resolveBorrowedUnitIdsForLine } from './units';

const ALL_BORROWINGS_LIMIT = 500;

export async function autoBorrowItem(input: {
  user: AppUser;
  item: Item;
  quantity: number;
  borrowDate: string;
  expectedReturnDate: string;
  reason: string;
  unitId?: string;
}): Promise<void> {
  try {
    let candidateUnitIds: string[] = [];
    if (input.unitId && input.quantity === 1) {
      candidateUnitIds = [input.unitId];
    } else {
      const unitsSnap = await getDocs(collection(db, 'items', input.item._id, 'units'));
      if (!unitsSnap.empty) {
        const availableUnits = unitsSnap.docs
          .map((row) => withId<Unit>(row.id, { ...row.data(), itemId: input.item._id }))
          .filter((u) => u.status === 'available')
          .sort(compareUnitsBySerial);
        if (availableUnits.length < input.quantity) {
          throw new AppError(
            `อุปกรณ์รายชิ้นที่ว่างไม่พอ (ว่าง ${availableUnits.length} ${input.item.unit})`,
          );
        }
        candidateUnitIds = availableUnits.slice(0, input.quantity).map((u) => u._id);
      }
    }

    let errorMessage = '';
    let borrowedSerial = '';
    const now = new Date().toISOString();

    await runTransaction(db, async (tx) => {
      errorMessage = '';
      borrowedSerial = '';
      const itemRef = doc(db, 'items', input.item._id);
      const unitRefs = candidateUnitIds.map((unitId) =>
        doc(db, 'items', input.item._id, 'units', unitId),
      );
      const [itemSnap, ...unitSnaps] = await Promise.all([
        tx.get(itemRef),
        ...unitRefs.map((ref) => tx.get(ref)),
      ]);

      if (!itemSnap.exists()) {
        errorMessage = 'ไม่พบสินค้าในระบบ';
        return;
      }
      const itemData = itemSnap.data() as Item;
      if (itemData.status !== 'active') {
        errorMessage = 'สินค้านี้งดให้บริการชั่วคราว';
        return;
      }
      const available = Number(itemData.availableQuantity || 0);
      if (available < input.quantity) {
        errorMessage = `สินค้า ${itemData.name} คงเหลือไม่พอ (คงเหลือ ${available} ${itemData.unit})`;
        return;
      }

      const serials: string[] = [];
      for (let i = 0; i < unitRefs.length; i += 1) {
        const unitSnap = unitSnaps[i];
        if (!unitSnap.exists()) {
          errorMessage = 'ไม่พบรหัสอุปกรณ์ชิ้นนี้ในระบบ';
          return;
        }
        const unitData = unitSnap.data() as Unit;
        if (unitData.status !== 'available') {
          errorMessage = `อุปกรณ์ ${unitData.serial} ไม่ว่างในขณะนี้`;
          return;
        }
        serials.push(unitData.serial);
      }

      for (const unitRef of unitRefs) {
        tx.update(unitRef, {
          status: 'borrowed',
          borrowedByUid: input.user.firebaseUid,
          updatedAt: now,
        });
      }
      borrowedSerial = serials.join(', ').slice(0, 200);

      tx.update(itemRef, {
        availableQuantity: available - input.quantity,
        updatedAt: now,
      });

      const borrowRef = doc(collection(db, 'borrowings'));
      tx.set(borrowRef, {
        userId: {
          _id: input.user._id,
          firebaseUid: input.user.firebaseUid,
          email: input.user.email,
          displayName: input.user.displayName,
          role: input.user.role,
          phone: input.user.phone || '',
          department: input.user.department || '',
        },
        firebaseUid: input.user.firebaseUid,
        items: [
          {
            _id: input.item._id,
            itemId: input.item._id,
            itemName: input.item.name,
            quantity: input.quantity,
            ...(borrowedSerial ? { serialNumber: borrowedSerial } : {}),
          },
        ],
        borrowDate: input.borrowDate,
        expectedReturnDate: new Date(input.expectedReturnDate).toISOString(),
        reason: input.reason,
        status: 'borrowed',
        notes: 'อนุมัติอัตโนมัติ',
        createdAt: now,
        updatedAt: now,
      });
    });

    if (errorMessage) throw new AppError(errorMessage);
    writeLog(
      'AUTO_BORROW',
      `ยืมอัตโนมัติ: ${input.item.name}${borrowedSerial ? ` [${borrowedSerial}]` : ''} (จำนวน ${input.quantity}) | เหตุผล: ${input.reason}`,
      input.user.email,
    );
  } catch (error) {
    asAppError(error);
  }
}

export async function autoReturnBorrowing(input: {
  borrowingId: string;
  user: AppUser;
  unitId?: string;
  condition?: 'normal' | 'damaged';
  returnNote?: string;
}): Promise<void> {
  try {
    const isDamaged = input.condition === 'damaged';
    const preSnap = await getDoc(doc(db, 'borrowings', input.borrowingId));
    if (!preSnap.exists()) throw new AppError('ไม่พบรายการยืม');
    const preBorrow = preSnap.data() as Borrowing;
    const primaryLine = preBorrow.items?.[0];

    const unitIdSet = new Set<string>();
    if (input.unitId) unitIdSet.add(input.unitId);
    if (primaryLine?.itemId) {
      const matched = await resolveBorrowedUnitIdsForLine(
        primaryLine.itemId,
        primaryLine,
        preBorrow.firebaseUid,
        input.user.role === 'admin',
      );
      matched.forEach((id) => unitIdSet.add(id));
    }
    const resolvedUnitIds = Array.from(unitIdSet);

    let errorMessage = '';
    const now = new Date().toISOString();

    await runTransaction(db, async (tx) => {
      errorMessage = '';
      const borrowRef = doc(db, 'borrowings', input.borrowingId);
      const itemRef = primaryLine?.itemId ? doc(db, 'items', primaryLine.itemId) : null;
      const unitRefs = primaryLine?.itemId
        ? resolvedUnitIds.map((unitId) => doc(db, 'items', primaryLine.itemId, 'units', unitId))
        : [];

      const [borrowSnap, itemSnap, ...unitSnaps] = await Promise.all([
        tx.get(borrowRef),
        itemRef ? tx.get(itemRef) : Promise.resolve(null),
        ...unitRefs.map((ref) => tx.get(ref)),
      ]);

      if (!borrowSnap.exists()) {
        errorMessage = 'ไม่พบรายการยืม';
        return;
      }
      const borrowing = borrowSnap.data() as Borrowing;
      if (borrowing.firebaseUid !== input.user.firebaseUid && input.user.role !== 'admin') {
        errorMessage = 'คุณไม่มีสิทธิ์คืนรายการยืมนี้';
        return;
      }
      if (borrowing.status !== 'borrowed' && borrowing.status !== 'overdue') {
        errorMessage = 'รายการนี้ถูกคืนไปแล้วหรือยังไม่ได้ยืม';
        return;
      }

      // Only restore availableQuantity if returned in normal working condition.
      if (!isDamaged && itemRef && itemSnap?.exists() && primaryLine) {
        const itemData = itemSnap.data() as Item;
        const available = Number(itemData.availableQuantity || 0);
        const total = Number(itemData.totalQuantity || available);
        const nextAvailable =
          total > 0
            ? Math.min(total, available + primaryLine.quantity)
            : available + primaryLine.quantity;
        if (nextAvailable !== available) {
          tx.update(itemRef, {
            availableQuantity: nextAvailable,
            updatedAt: now,
          });
        }
      }

      for (let i = 0; i < unitRefs.length; i += 1) {
        const unitSnap = unitSnaps[i];
        if (!unitSnap?.exists()) continue;
        const unitData = unitSnap.data() as Unit;
        if (unitData.status === 'borrowed') {
          if (input.user.role !== 'admin' && unitData.borrowedByUid !== input.user.firebaseUid) {
            errorMessage = 'คุณไม่มีสิทธิ์คืนอุปกรณ์ชิ้นนี้ (กรุณาติดต่อผู้ดูแลระบบ)';
            return;
          }
          tx.update(unitRefs[i], {
            status: isDamaged ? 'maintenance' : 'available',
            borrowedByUid: '',
            updatedAt: now,
          });
        }
      }

      const trimmedNote = input.returnNote?.trim();
      const finalNotes = (
        isDamaged
          ? `แจ้งชำรุดตอนคืน${trimmedNote ? `: ${trimmedNote}` : ''}`
          : trimmedNote
            ? `คืนปกติ: ${trimmedNote}`
            : borrowing.notes || ''
      ).slice(0, 1000);

      tx.update(borrowRef, {
        status: 'returned',
        actualReturnDate: now,
        notes: finalNotes,
        updatedAt: now,
      });
    });

    if (errorMessage) throw new AppError(errorMessage);
    writeLog(
      isDamaged ? 'RETURN_DAMAGED' : 'AUTO_RETURN',
      `${isDamaged ? 'แจ้งชำรุดตอนคืน (ส่งซ่อมบำรุง)' : 'คืนอุปกรณ์อัตโนมัติ'}: ${primaryLine?.itemName ?? input.borrowingId}${
        primaryLine?.serialNumber ? ` [${primaryLine.serialNumber}]` : ''
      }${input.returnNote?.trim() ? ` | ${input.returnNote.trim()}` : ''}`,
      input.user.email,
    );
  } catch (error) {
    asAppError(error);
  }
}

export async function extendBorrowReturnDate(input: {
  borrowingId: string;
  newExpectedReturnDate: string;
  user: AppUser;
  reason?: string;
}): Promise<void> {
  try {
    const dateOnlyMatch = /^(\d{4})-(\d{2})-(\d{2})$/.exec(input.newExpectedReturnDate.trim());
    const parsed = dateOnlyMatch
      ? new Date(
          Number(dateOnlyMatch[1]),
          Number(dateOnlyMatch[2]) - 1,
          Number(dateOnlyMatch[3]),
          23,
          59,
          59,
          999,
        )
      : new Date(input.newExpectedReturnDate);
    if (Number.isNaN(parsed.getTime())) {
      throw new AppError('รูปแบบวันที่ไม่ถูกต้อง');
    }
    const todayStart = new Date();
    todayStart.setHours(0, 0, 0, 0);
    const maxDate = new Date(todayStart.getTime() + 90 * 86_400_000);
    if (parsed < todayStart || parsed > maxDate) {
      throw new AppError('วันกำหนดคืนใหม่ต้องอยู่ระหว่างวันนี้ถึงไม่เกิน 90 วันข้างหน้า');
    }

    const ref = doc(db, 'borrowings', input.borrowingId);
    const snap = await getDoc(ref);
    if (!snap.exists()) throw new AppError('ไม่พบรายการยืม');
    const borrowing = snap.data() as Borrowing;
    if (borrowing.firebaseUid !== input.user.firebaseUid && input.user.role !== 'admin') {
      throw new AppError('คุณไม่มีสิทธิ์เลื่อนวันคืนรายการนี้');
    }
    if (borrowing.status !== 'borrowed' && borrowing.status !== 'overdue') {
      throw new AppError('สามารถเลื่อนวันคืนได้เฉพาะรายการที่กำลังยืมอยู่เท่านั้น');
    }

    const now = new Date().toISOString();
    const newIso = parsed.toISOString();
    if (newIso < borrowing.borrowDate) {
      throw new AppError('วันกำหนดคืนใหม่ต้องไม่ก่อนวันที่ยืม');
    }
    const trimmedReason = input.reason?.trim();
    const noteText = (
      trimmedReason
        ? `เลื่อนวันคืนเป็น ${input.newExpectedReturnDate}: ${trimmedReason}`
        : `เลื่อนวันคืนเป็น ${input.newExpectedReturnDate}`
    ).slice(0, 1000);

    await updateDoc(ref, {
      expectedReturnDate: newIso,
      notes: noteText,
      updatedAt: now,
    });

    const itemNames = (borrowing.items || []).map((i) => i.itemName).join(', ');
    writeLog(
      'EXTEND_BORROW',
      `เลื่อนวันคืน: ${itemNames || input.borrowingId} → ${input.newExpectedReturnDate}${
        trimmedReason ? ` | ${trimmedReason}` : ''
      }`,
      input.user.email,
    );
  } catch (error) {
    asAppError(error);
  }
}

export async function listMyBorrowings(firebaseUid: string): Promise<Borrowing[]> {
  try {
    const snap = await getDocs(
      query(collection(db, 'borrowings'), where('firebaseUid', '==', firebaseUid)),
    );
    return byNewest(snap.docs.map((row) => withId<Borrowing>(row.id, row.data())));
  } catch (error) {
    asAppError(error);
  }
}

export async function listAllBorrowings(): Promise<Borrowing[]> {
  try {
    const snap = await getDocs(
      query(
        collection(db, 'borrowings'),
        orderBy('createdAt', 'desc'),
        limit(ALL_BORROWINGS_LIMIT),
      ),
    );
    return snap.docs.map((row) => withId<Borrowing>(row.id, row.data()));
  } catch (error) {
    asAppError(error);
  }
}

const ALLOWED_TRANSITIONS: Record<Borrowing['status'], Borrowing['status'][]> = {
  pending: ['approved', 'rejected'],
  approved: ['borrowed', 'returned'],
  rejected: [],
  borrowed: ['returned', 'overdue'],
  returned: [],
  overdue: ['returned'],
};

export async function updateBorrowStatus(input: {
  id: string;
  status: Borrowing['status'];
  notes?: string;
  admin: AppUser;
}): Promise<string> {
  try {
    // Pre-resolve borrowed unit refs when returning so unit status stays in sync with stock.
    const returnUnitPairs: Array<{ itemId: string; unitId: string }> = [];
    if (input.status === 'returned') {
      const preSnap = await getDoc(doc(db, 'borrowings', input.id));
      if (preSnap.exists()) {
        const preBorrow = preSnap.data() as Borrowing;
        for (const line of preBorrow.items || []) {
          if (!line.itemId) continue;
          const unitIds = await resolveBorrowedUnitIdsForLine(
            line.itemId,
            line,
            preBorrow.firebaseUid,
            true,
          );
          unitIds.forEach((unitId) => returnUnitPairs.push({ itemId: line.itemId, unitId }));
        }
      }
    }

    let errorMessage = '';
    let logAction = 'UPDATE_BORROW';
    let logDetails = '';
    const now = new Date().toISOString();

    await runTransaction(db, async (tx) => {
      errorMessage = '';
      const borrowRef = doc(db, 'borrowings', input.id);
      const borrowSnap = await tx.get(borrowRef);
      if (!borrowSnap.exists()) {
        errorMessage = 'ไม่พบคำขอยืม';
        return;
      }
      const borrowing = borrowSnap.data() as Borrowing;
      const allowed = ALLOWED_TRANSITIONS[borrowing.status] || [];
      if (!allowed.includes(input.status)) {
        errorMessage = `ไม่สามารถเปลี่ยนสถานะจาก ${borrowing.status} เป็น ${input.status} ได้`;
        return;
      }

      const items = borrowing.items || [];
      const itemsList = items.map((item) => `${item.itemName} (จำนวน ${item.quantity})`).join(', ');
      logAction = 'UPDATE_BORROW';
      logDetails = `อัปเดตคำขอยืมสินค้า: ${itemsList} เป็นสถานะ ${input.status}`;

      if (input.status === 'approved') {
        const itemSnaps = await Promise.all(
          items
            .filter((line) => Boolean(line.itemId))
            .map(async (line) => ({
              line,
              ref: doc(db, 'items', line.itemId),
              snap: await tx.get(doc(db, 'items', line.itemId)),
            })),
        );

        for (const entry of itemSnaps) {
          if (!entry.snap.exists()) continue;
          const available = Number(entry.snap.data().availableQuantity || 0);
          if (available < entry.line.quantity) {
            errorMessage = `สินค้า ${entry.line.itemName} คงเหลือไม่พอ`;
            return;
          }
        }

        for (const entry of itemSnaps) {
          if (!entry.snap.exists()) continue;
          const available = Number(entry.snap.data().availableQuantity || 0);
          tx.update(entry.ref, {
            availableQuantity: available - entry.line.quantity,
            updatedAt: now,
          });
        }

        tx.update(borrowRef, {
          status: 'approved',
          approvedBy: {
            _id: input.admin._id,
            displayName: input.admin.displayName,
            email: input.admin.email,
          },
          approvedAt: now,
          notes: input.notes || borrowing.notes || '',
          updatedAt: now,
        });
        logAction = 'APPROVE_BORROW';
        logDetails = `อนุมัติให้ยืมสินค้า: ${itemsList} (โดยผู้ดูแลระบบ)`;
        return;
      }

      if (input.status === 'rejected') {
        tx.update(borrowRef, {
          status: 'rejected',
          notes: input.notes || '',
          updatedAt: now,
        });
        logAction = 'REJECT_BORROW';
        logDetails = `ปฏิเสธคำขอยืมสินค้า: ${itemsList} | เหตุผล/หมายเหตุ: ${input.notes || '-'}`;
        return;
      }

      if (input.status === 'returned') {
        const [itemSnaps, unitSnaps] = await Promise.all([
          Promise.all(
            items
              .filter((line) => Boolean(line.itemId))
              .map(async (line) => ({
                line,
                ref: doc(db, 'items', line.itemId),
                snap: await tx.get(doc(db, 'items', line.itemId)),
              })),
          ),
          Promise.all(
            returnUnitPairs.map(async ({ itemId, unitId }) => {
              const ref = doc(db, 'items', itemId, 'units', unitId);
              return { ref, snap: await tx.get(ref) };
            }),
          ),
        ]);

        for (const entry of itemSnaps) {
          if (!entry.snap.exists()) continue;
          const available = Number(entry.snap.data().availableQuantity || 0);
          const total = Number(entry.snap.data().totalQuantity || available);
          tx.update(entry.ref, {
            availableQuantity:
              total > 0
                ? Math.min(total, available + entry.line.quantity)
                : available + entry.line.quantity,
            updatedAt: now,
          });
        }

        for (const unitEntry of unitSnaps) {
          if (!unitEntry.snap.exists()) continue;
          if (unitEntry.snap.data().status === 'borrowed') {
            tx.update(unitEntry.ref, {
              status: 'available',
              borrowedByUid: '',
              updatedAt: now,
            });
          }
        }

        tx.update(borrowRef, {
          status: 'returned',
          actualReturnDate: now,
          notes: input.notes || borrowing.notes || '',
          updatedAt: now,
        });
        logAction = 'RETURN_ITEM';
        logDetails = `รับคืนสินค้าเรียบร้อย: ${itemsList}`;
        return;
      }

      tx.update(borrowRef, {
        status: input.status,
        notes: input.notes ?? borrowing.notes ?? '',
        updatedAt: now,
      });
    });

    if (errorMessage) throw new AppError(errorMessage);
    writeLog(logAction, logDetails, input.admin.email);
    return `อัปเดตสถานะเป็น ${input.status} เรียบร้อย`;
  } catch (error) {
    asAppError(error);
  }
}
