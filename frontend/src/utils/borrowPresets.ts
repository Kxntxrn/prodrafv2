export function formatLocalDateInput(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function dateStringAfterDays(days: number, now = new Date()): string {
  const next = new Date(now.getFullYear(), now.getMonth(), now.getDate() + days);
  return formatLocalDateInput(next);
}

export const RETURN_DATE_PRESETS: ReadonlyArray<{ label: string; days: number }> = [
  { label: 'วันนี้', days: 0 },
  { label: 'พรุ่งนี้', days: 1 },
  { label: '+3 วัน', days: 3 },
  { label: '+7 วัน', days: 7 },
];

export const QUICK_BORROW_REASONS: ReadonlyArray<string> = [
  'ซ่อมบำรุง',
  'ใช้งานหน้างานตึก6',
  'ประชุม / อบรม',
  'ใช้งานทั่วไป',
];
