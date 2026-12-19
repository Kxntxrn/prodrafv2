import { doc, getDoc, setDoc, updateDoc } from 'firebase/firestore';
import type { User as FirebaseUser } from 'firebase/auth';
import { db } from '../config/firebase';
import { writeLog } from './auditLogs';
import { asAppError, type AppUser } from './types';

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
      writeLog(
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
