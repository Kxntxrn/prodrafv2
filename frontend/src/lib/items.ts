import {
  collection,
  doc,
  getDoc,
  getDocs,
  setDoc,
  updateDoc,
  writeBatch,
} from 'firebase/firestore';
import { db } from '../config/firebase';
import { sanitizeImageUrl, type CsvImportItemRow } from '../utils/format';
import { writeLog } from './auditLogs';
import { AppError, asAppError, byNewest, withId, type Item } from './types';
import { generateUnitsForItem } from './units';

const BATCH_DELETE_CHUNK_SIZE = 450;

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
    // Auto-generates up to 100 units per item creation; use a backend job for bulk >100.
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

export async function removeItem(id: string, name: string, actorEmail: string): Promise<void> {
  try {
    const unitsSnap = await getDocs(collection(db, 'items', id, 'units'));
    const hasBorrowedUnits = unitsSnap.docs.some((row) => row.data().status === 'borrowed');
    if (hasBorrowedUnits) {
      throw new AppError('ไม่สามารถลบอุปกรณ์ที่ยังมีรายการถูกยืมค้างอยู่ได้ กรุณารับคืนก่อนลบ');
    }

    const refsToDelete = [...unitsSnap.docs.map((row) => row.ref), doc(db, 'items', id)];
    for (let i = 0; i < refsToDelete.length; i += BATCH_DELETE_CHUNK_SIZE) {
      const chunk = refsToDelete.slice(i, i + BATCH_DELETE_CHUNK_SIZE);
      const batch = writeBatch(db);
      chunk.forEach((ref) => batch.delete(ref));
      await batch.commit();
    }

    writeLog('DELETE_ITEM', `ลบสินค้า: ${name}`, actorEmail);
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
