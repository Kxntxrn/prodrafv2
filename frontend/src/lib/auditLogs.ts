import { collection, doc, getDocs, limit, orderBy, query, setDoc } from 'firebase/firestore';
import { db } from '../config/firebase';
import { asAppError, withId, type AuditLog } from './types';

export function writeLog(action: string, details: string, performedBy: string) {
  const ref = doc(collection(db, 'auditLogs'));
  void setDoc(ref, {
    action,
    details,
    performedBy,
    createdAt: new Date().toISOString(),
  }).catch((err) => console.error('writeLog failed:', err));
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
