import type { DocumentData } from 'firebase/firestore';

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

export class AppError extends Error {}

export function asAppError(error: unknown): never {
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

export function withId<T>(id: string, data: DocumentData): T {
  return { ...(data as object), _id: id } as T;
}

export function byNewest<T extends { createdAt?: string }>(rows: T[]): T[] {
  return [...rows].sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''));
}
