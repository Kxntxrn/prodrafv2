import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  orderBy,
  query,
  runTransaction,
  setDoc,
  updateDoc,
  where,
  writeBatch,
  type DocumentData,
} from 'firebase/firestore';
import type { User as FirebaseUser } from 'firebase/auth';
import { db } from '../config/firebase';
import {
  compareUnitsBySerial,
  computeStockFromUnits,
  parseSerialNumbers,
  sanitizeImageUrl,
  type CsvImportItemRow,
} from '../utils/format';

export interface Item {
  _id: string;
  name: string;
  category: 'equipment' | 'tool' | 'book' | 'device' | 'other';
  totalQuantity: number;
  availableQuantity: number;
  unit: string;
  description?: string;
  location?: string;
  imageUrl?: string;
  status: 'active' | 'maintenance' | 'discontinued';
  createdAt: string;
}

export interface AppUser {
  _id: string;
  firebaseUid: string;
  email: string;
  displayName: string;
  role: 'user' | 'admin';
  phone?: string;
  department?: string;
}

export interface BorrowingItem {
  _id: string;
  itemId: string;
  itemName: string;
  quantity: number;
  serialNumber?: string;
  condition?: string;
}

export interface Borrowing {
  _id: string;
  userId: AppUser;
  firebaseUid: string;
  items: BorrowingItem[];
  borrowDate: string;
  expectedReturnDate: string;
  actualReturnDate?: string;
  reason: string;
  status: 'pending' | 'approved' | 'rejected' | 'borrowed' | 'returned' | 'overdue';
  approvedBy?: Pick<AppUser, '_id' | 'displayName' | 'email'>;
  approvedAt?: string;
  notes?: string;
  createdAt: string;
}

export interface AuditLog {
  _id: string;
  action: string;
  details: string;
  performedBy: string;
  createdAt: string;
}

export class AppError extends Error {}

function asAppError(error: unknown): never {
  if (error instanceof AppError) throw error;
  const code = typeof error === 'object' && error && 'code' in error ? String(error.code) : '';
  if (code.includes('permission-denied') || code.includes('unauthenticated')) {
    throw new AppError(
      'Firestore ปฏิเสธสิทธิ์ — เปิดฐานข้อมูลในโปรเจกต์ qrcodeborrowdiwa แล้ว deploy rules ก่อนใช้งาน',
    );
  }
  if (
    code.includes('unavailable') ||
    code.includes('not-found') ||
    code.includes('failed-precondition')
  ) {
    throw new AppError(
      'ยังเชื่อม Firestore ของโปรเจกต์ qrcodeborrowdiwa ไม่ได้ — สร้างฐานข้อมูล Firestore (โหมด production) ก่อน',
    );
  }
  if (error instanceof Error) throw error;
  throw new AppError('เกิดข้อผิดพลาดจาก Firebase');
}

function withId<T>(id: string, data: DocumentData): T {
  return { ...(data as object), _id: id } as T;
}

function byNewest<T extends { createdAt?: string }>(rows: T[]): T[] {
  return [...rows].sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''));
}

export async function syncUser(firebaseUser: FirebaseUser, recordLogin = false): Promise<AppUser> {
  try {
    const email = firebaseUser.email || '';
    const ref = doc(db, 'users', firebaseUser.uid);
    const [snap, tokenResult] = await Promise.all([getDoc(ref), firebaseUser.getIdTokenResult()]);
    const isAdmin = tokenResult.claims.admin === true;
    const existing = snap.exists() ? snap.data() : null;
    const displayName =
      firebaseUser.displayName || existing?.displayName || email.split('@')[0] || 'ผู้ใช้';

    const profile: AppUser = {
      _id: firebaseUser.uid,
      firebaseUid: firebaseUser.uid,
      email,
      displayName,
      role: isAdmin ? 'admin' : 'user',
      phone: existing?.phone || '',
      department: existing?.department || '',
    };

    const now = new Date().toISOString();
    if (!existing) {
      await setDoc(ref, {
        ...profile,
        role: 'user',
        createdAt: now,
        updatedAt: now,
      });
    } else if (
      existing.firebaseUid !== profile.firebaseUid ||
      existing.email !== email ||
      existing.displayName !== displayName
    ) {
      await updateDoc(ref, {
        firebaseUid: profile.firebaseUid,
        email: profile.email,
        displayName: profile.displayName,
        updatedAt: now,
      });
    }

    if (recordLogin) {
      await writeLog(
        'LOGIN',
        `ผู้ใช้ ${profile.displayName} (${profile.email}) เข้าสู่ระบบ`,
        profile.email,
      );
    }
    return profile;
  } catch (error) {
    asAppError(error);
  }
}

export async function updateUserProfile(
  uid: string,
  fields: { displayName: string; phone: string; department: string },
): Promise<void> {
  try {
    await updateDoc(doc(db, 'users', uid), {
      displayName: fields.displayName.trim(),
      phone: fields.phone.trim(),
      department: fields.department.trim(),
      updatedAt: new Date().toISOString(),
    });
  } catch (error) {
    asAppError(error);
  }
}

export async function listItems(): Promise<Item[]> {
  try {
    const snap = await getDocs(collection(db, 'items'));
    return byNewest(snap.docs.map((row) => withId<Item>(row.id, row.data())));
  } catch (error) {
    asAppError(error);
  }
}

export async function getItem(id: string): Promise<Item> {
  try {
    const snap = await getDoc(doc(db, 'items', id));
    if (!snap.exists()) throw new AppError('ไม่พบสินค้า');
    return withId<Item>(snap.id, snap.data());
  } catch (error) {
    asAppError(error);
  }
}

export async function saveItem(
  id: string | null,
  fields: Omit<Item, '_id' | 'createdAt'>,
  actorEmail: string,
): Promise<void> {
  try {
    const now = new Date().toISOString();
    const totalQuantity = Math.max(0, Math.floor(Number(fields.totalQuantity) || 0));
    const availableQuantity = Math.min(
      totalQuantity,
      Math.max(0, Math.floor(Number(fields.availableQuantity) || 0)),
    );
    const cleanFields = {
      ...fields,
      totalQuantity,
      availableQuantity,
      imageUrl: sanitizeImageUrl(fields.imageUrl),
    };
    if (id) {
      await updateDoc(doc(db, 'items', id), { ...cleanFields, updatedAt: now });
      writeLog(
        'UPDATE_ITEM',
        `อัปเดตสินค้า: ${cleanFields.name} (คงเหลือ: ${availableQuantity}/${totalQuantity} ${cleanFields.unit})`,
        actorEmail,
      );
      return;
    }
    const ref = doc(collection(db, 'items'));
    await setDoc(ref, { ...cleanFields, createdAt: now, updatedAt: now });
    // shortcut: auto-generates up to 100 units per item creation, upgrade to batched backend job if bulk >100
    const unitCount = Math.min(totalQuantity, 100);
    await generateUnitsForItem(
      ref.id,
      cleanFields.name,
      unitCount,
      cleanFields.location ?? '',
      now,
    );
    writeLog(
      'CREATE_ITEM',
      `สร้างสินค้าใหม่: ${cleanFields.name} (จำนวนรวม: ${totalQuantity} ${cleanFields.unit}, สร้าง QR อัตโนมัติ ${unitCount} ชิ้น)`,
      actorEmail,
    );
  } catch (error) {
    asAppError(error);
  }
}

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

export async function removeItem(id: string, name: string, actorEmail: string): Promise<void> {
  try {
    const unitsSnap = await getDocs(collection(db, 'items', id, 'units'));
    const batch = writeBatch(db);
    unitsSnap.docs.forEach((row) => batch.delete(row.ref));
    batch.delete(doc(db, 'items', id));
    await batch.commit();
    writeLog('DELETE_ITEM', `ลบสินค้า: ${name}`, actorEmail);
  } catch (error) {
    asAppError(error);
  }
}

async function resolveBorrowedUnitIdsForLine(
  itemId: string,
  line: Pick<BorrowingItem, 'quantity' | 'serialNumber'>,
  borrowerUid: string,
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
    .filter((u) => !u.borrowedByUid || u.borrowedByUid === borrowerUid)
    .slice(0, Math.max(1, line.quantity))
    .map((u) => u._id);
}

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
    await writeLog(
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
        tx.update(itemRef, {
          availableQuantity:
            total > 0
              ? Math.min(total, available + primaryLine.quantity)
              : available + primaryLine.quantity,
          updatedAt: now,
        });
      }

      for (let i = 0; i < unitRefs.length; i += 1) {
        const unitSnap = unitSnaps[i];
        if (!unitSnap?.exists()) continue;
        const unitData = unitSnap.data() as Unit;
        if (unitData.status === 'borrowed') {
          tx.update(unitRefs[i], {
            status: isDamaged ? 'maintenance' : 'available',
            borrowedByUid: '',
            updatedAt: now,
          });
        }
      }

      const trimmedNote = input.returnNote?.trim();
      const finalNotes = isDamaged
        ? `แจ้งชำรุดตอนคืน${trimmedNote ? `: ${trimmedNote}` : ''}`
        : trimmedNote
          ? `คืนปกติ: ${trimmedNote}`
          : borrowing.notes || '';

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

export async function importItemsFromCsv(
  rows: CsvImportItemRow[],
  actorEmail: string,
): Promise<number> {
  let imported = 0;
  for (const row of rows) {
    await saveItem(
      null,
      {
        name: row.name,
        category: row.category,
        totalQuantity: row.totalQuantity,
        availableQuantity: row.totalQuantity,
        unit: row.unit,
        location: row.location,
        description: row.description,
        imageUrl: '',
        status: 'active',
      },
      actorEmail,
    );
    imported += 1;
  }
  return imported;
}

export async function extendBorrowReturnDate(input: {
  borrowingId: string;
  newExpectedReturnDate: string;
  user: AppUser;
  reason?: string;
}): Promise<void> {
  try {
    const parsed = new Date(input.newExpectedReturnDate);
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
    const trimmedReason = input.reason?.trim();
    const noteText = trimmedReason
      ? `เลื่อนวันคืนเป็น ${input.newExpectedReturnDate}: ${trimmedReason}`
      : `เลื่อนวันคืนเป็น ${input.newExpectedReturnDate}`;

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
    const snap = await getDocs(collection(db, 'borrowings'));
    return byNewest(snap.docs.map((row) => withId<Borrowing>(row.id, row.data())));
  } catch (error) {
    asAppError(error);
  }
}

export async function listLogs(): Promise<AuditLog[]> {
  try {
    const snap = await getDocs(
      query(collection(db, 'auditLogs'), orderBy('createdAt', 'desc'), limit(100)),
    );
    return snap.docs.map((row) => withId<AuditLog>(row.id, row.data()));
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
    await writeLog(logAction, logDetails, input.admin.email);
    return `อัปเดตสถานะเป็น ${input.status} เรียบร้อย`;
  } catch (error) {
    asAppError(error);
  }
}

// ================================================================
// Units (subcollection items/{itemId}/units/{unitId})
// ================================================================

export interface Unit {
  _id: string;
  itemId: string;
  serial: string;
  status: 'available' | 'borrowed' | 'maintenance' | 'lost';
  borrowedByUid?: string;
  location?: string;
  notes?: string;
  qrId: string; // = _id
  createdAt: string;
  updatedAt: string;
}

export function encodeQrContent(unit: Unit): string {
  const origin =
    typeof window !== 'undefined' ? window.location.origin : 'https://qrcodeborrowdiwa.web.app';
  return `${origin}/#/items/${encodeURIComponent(unit.itemId)}?unit=${encodeURIComponent(unit._id)}`;
}

export function decodeQrContent(
  raw: string,
): { itemId: string; unitId: string; serial: string } | null {
  const hashIndex = raw.indexOf('#/items/');
  if (hashIndex !== -1) {
    const fragment = raw.slice(hashIndex + '#/items/'.length);
    const [rawItemId, queryString = ''] = fragment.split('?');
    const itemId = decodeURIComponent(rawItemId || '');
    const unitId = new URLSearchParams(queryString).get('unit') || '';
    if (itemId && unitId) {
      return { itemId, unitId, serial: '' };
    }
  }
  const parts = raw.split('::');
  if (parts.length < 3) return null;
  const [itemId, unitId, ...serialParts] = parts;
  return { itemId, unitId, serial: serialParts.join('::') };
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
    await writeLog('ADD_UNIT', `เพิ่ม Unit: ${fields.serial} ให้กับ item ${itemId}`, actorEmail);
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
    await writeLog(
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
    await writeLog('DELETE_UNIT', `ลบ Unit ${unitId} จาก item ${itemId}`, actorEmail);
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
    await writeLog(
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

function writeLog(action: string, details: string, performedBy: string) {
  const ref = doc(collection(db, 'auditLogs'));
  void setDoc(ref, {
    action,
    details,
    performedBy,
    createdAt: new Date().toISOString(),
  }).catch((err) => console.error('writeLog failed:', err));
}
