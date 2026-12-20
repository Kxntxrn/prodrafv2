export function formatDate(dateString?: string): string {
  if (!dateString) return '-';
  return new Date(dateString).toLocaleDateString('th-TH', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

const MS_PER_DAY = 86_400_000;

export function getOverdueDays(
  borrowing: { status: string; expectedReturnDate?: string },
  now = new Date(),
): number {
  if (borrowing.status !== 'borrowed' && borrowing.status !== 'overdue') return 0;
  if (!borrowing.expectedReturnDate) return 0;
  const due = new Date(borrowing.expectedReturnDate);
  if (Number.isNaN(due.getTime())) return 0;
  // Treat the entire due date as valid until end of that local day.
  const endOfDueDay = new Date(due.getFullYear(), due.getMonth(), due.getDate(), 23, 59, 59, 999);
  const diffMs = now.getTime() - endOfDueDay.getTime();
  return diffMs > 0 ? Math.ceil(diffMs / MS_PER_DAY) : 0;
}

export function getEffectiveBorrowStatus(
  borrowing: { status: string; expectedReturnDate?: string },
  now = new Date(),
): string {
  return getOverdueDays(borrowing, now) > 0 ? 'overdue' : borrowing.status;
}

export function getDueCountdown(
  expectedReturnDate?: string,
  now = new Date(),
): { label: string; tone: 'danger' | 'warning' | 'info' } | null {
  if (!expectedReturnDate) return null;
  const due = new Date(expectedReturnDate);
  if (Number.isNaN(due.getTime())) return null;
  const startToday = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const startDue = new Date(due.getFullYear(), due.getMonth(), due.getDate());
  const diffDays = Math.round((startDue.getTime() - startToday.getTime()) / MS_PER_DAY);
  if (diffDays < 0) return { label: `เกินกำหนด ${Math.abs(diffDays)} วัน`, tone: 'danger' };
  if (diffDays === 0) return { label: 'ครบกำหนดวันนี้', tone: 'warning' };
  if (diffDays === 1) return { label: 'ครบกำหนดพรุ่งนี้', tone: 'warning' };
  if (diffDays <= 3) return { label: `เหลืออีก ${diffDays} วัน`, tone: 'warning' };
  return { label: `เหลืออีก ${diffDays} วัน`, tone: 'info' };
}

export function getCategoryLabel(category: string): string {
  switch (category) {
    case 'equipment':
      return 'อุปกรณ์';
    case 'device':
      return 'อิเล็กทรอนิกส์';
    case 'tool':
      return 'เครื่องมือ';
    case 'book':
      return 'หนังสือ';
    case 'other':
      return 'อื่นๆ';
    default:
      return category;
  }
}

export function getStatusText(status: string, overdueDays = 0): string {
  if (status === 'overdue' && overdueDays > 0) {
    return `เกินกำหนด ${overdueDays} วัน`;
  }
  switch (status) {
    case 'pending':
      return 'รอการอนุมัติ';
    case 'approved':
      return 'อนุมัติแล้ว (รอรับของ)';
    case 'rejected':
      return 'ปฏิเสธคำขอ';
    case 'borrowed':
      return 'กำลังยืมอยู่';
    case 'returned':
      return 'คืนแล้ว';
    case 'overdue':
      return 'เกินกำหนดคืน';
    default:
      return status;
  }
}

export function getStatusClass(status: string): string {
  switch (status) {
    case 'pending':
      return 'status-badge maintenance';
    case 'approved':
    case 'borrowed':
    case 'returned':
      return 'status-badge available';
    case 'rejected':
    case 'overdue':
      return 'status-badge unavailable';
    default:
      return 'status-badge';
  }
}

export function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

const SAFE_DATA_IMAGE_RE = /^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/;

export function sanitizeImageUrl(url?: string): string {
  if (!url) return '';
  const trimmed = url.trim();
  if (!trimmed) return '';
  if (trimmed.length > 150_000) return '';
  if (SAFE_DATA_IMAGE_RE.test(trimmed)) return trimmed;
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'https:' ? trimmed : '';
  } catch {
    return '';
  }
}

export function escapeCsvCell(raw: string): string {
  const safe = /^[=+\-@\t\r]/.test(raw) ? `'${raw}` : raw;
  return `"${safe.replace(/"/g, '""')}"`;
}

export function downloadCsv(filename: string, headers: string[], rows: string[][]): void {
  const lines = [
    headers.map(escapeCsvCell).join(','),
    ...rows.map((row) => row.map((cell) => escapeCsvCell(cell ?? '')).join(',')),
  ];
  // UTF-8 BOM ensures Microsoft Excel renders Thai characters cleanly.
  const blob = new Blob([`\uFEFF${lines.join('\r\n')}`], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.click();
  URL.revokeObjectURL(url);
}

export interface CsvImportItemRow {
  name: string;
  category: 'equipment' | 'tool' | 'book' | 'device' | 'other';
  totalQuantity: number;
  unit: string;
  location: string;
  description: string;
}

const VALID_CATEGORIES = new Set(['equipment', 'tool', 'book', 'device', 'other']);

function parseCsvLine(line: string): string[] {
  const cells: string[] = [];
  let cur = '';
  let inQuotes = false;
  for (let i = 0; i < line.length; i += 1) {
    const ch = line[i];
    if (inQuotes) {
      if (ch === '"' && line[i + 1] === '"') {
        cur += '"';
        i += 1;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        cur += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === ',') {
      cells.push(cur.trim());
      cur = '';
    } else {
      cur += ch;
    }
  }
  cells.push(cur.trim());
  return cells;
}

export function parseItemsCsv(csvText: string): CsvImportItemRow[] {
  const cleaned = csvText.replace(/^\uFEFF/, '');
  const lines = cleaned
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);
  if (lines.length === 0) return [];

  const firstCells = parseCsvLine(lines[0]).map((c) => c.toLowerCase());
  const looksLikeHeader =
    firstCells[0] === 'name' ||
    firstCells[0].includes('ชื่อ') ||
    firstCells[1] === 'category' ||
    firstCells[1]?.includes('หมวด');
  const dataLines = looksLikeHeader ? lines.slice(1) : lines;

  const result: CsvImportItemRow[] = [];
  for (const line of dataLines) {
    if (result.length >= 100) break;
    const [rawName = '', rawCat = '', rawQty = '1', rawUnit = 'ชิ้น', rawLoc = '', rawDesc = ''] =
      parseCsvLine(line);
    const name = rawName.trim().slice(0, 200);
    if (!name) continue;
    const catKey = rawCat.trim().toLowerCase();
    const category = (
      VALID_CATEGORIES.has(catKey) ? catKey : 'other'
    ) as CsvImportItemRow['category'];
    const parsedQty = Math.floor(Number(rawQty));
    const totalQuantity =
      Number.isFinite(parsedQty) && parsedQty >= 1 ? Math.min(parsedQty, 100) : 1;
    result.push({
      name,
      category,
      totalQuantity,
      unit: rawUnit.trim().slice(0, 50) || 'ชิ้น',
      location: rawLoc.trim().slice(0, 200),
      description: rawDesc.trim().slice(0, 2000),
    });
  }
  return result;
}

export function parseSerialNumbers(raw?: string): string[] {
  if (!raw) return [];
  return raw
    .split(',')
    .map((part) => part.trim())
    .filter(Boolean);
}

export function computeStockFromUnits(units: Array<{ status: string }>): {
  totalQuantity: number;
  availableQuantity: number;
} {
  return {
    totalQuantity: units.length,
    availableQuantity: units.filter((u) => u.status === 'available').length,
  };
}

export function compareUnitsBySerial(a: { serial: string }, b: { serial: string }): number {
  return a.serial.localeCompare(b.serial, 'th', { numeric: true, sensitivity: 'base' });
}

interface ReminderBorrowingInput {
  userId: string | { displayName?: string; email?: string };
  firebaseUid: string;
  items: Array<{ itemName: string; quantity: number; serialNumber?: string }>;
  expectedReturnDate?: string;
}

export function buildOverdueReminderText(
  borrowing: ReminderBorrowingInput,
  overdueDays: number,
): string {
  const borrowerName =
    typeof borrowing.userId === 'object' && borrowing.userId.displayName
      ? borrowing.userId.displayName
      : borrowing.firebaseUid;
  const itemLines = borrowing.items
    .map(
      (item) =>
        `- ${item.itemName}${item.serialNumber ? ` [${item.serialNumber}]` : ''} จำนวน ${item.quantity} ชิ้น`,
    )
    .join('\n');
  const dueText = borrowing.expectedReturnDate ? formatDate(borrowing.expectedReturnDate) : '-';
  const header =
    overdueDays > 0
      ? `สวัสดีครับคุณ ${borrowerName} แจ้งเตือนคืนอุปกรณ์ (เกินกำหนด ${overdueDays} วัน)`
      : `สวัสดีครับคุณ ${borrowerName} แจ้งเตือนกำหนดคืนอุปกรณ์`;
  return [
    header,
    itemLines,
    `กำหนดคืน: ${dueText}`,
    'สามารถกดคืนอุปกรณ์หรือเลื่อนวันคืนได้ที่:',
    'https://qrcodeborrowdiwa.web.app/#/my-borrowings',
  ].join('\n');
}

interface FilterableBorrowing {
  userId: string | { displayName?: string; email?: string; phone?: string; department?: string };
  firebaseUid: string;
  items: Array<{ itemName: string; serialNumber?: string }>;
  reason?: string;
  borrowDate?: string;
  createdAt?: string;
}

function toLocalDateKey(iso?: string): string | null {
  if (!iso) return null;
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return null;
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function filterBorrowingsBySearchAndDate<T extends FilterableBorrowing>(
  list: T[],
  options: { search?: string; dateFrom?: string; dateTo?: string },
): T[] {
  const term = (options.search ?? '').trim().toLowerCase();
  const from = (options.dateFrom ?? '').trim();
  const to = (options.dateTo ?? '').trim();

  return list.filter((b) => {
    if (from || to) {
      const dateKey = toLocalDateKey(b.borrowDate || b.createdAt);
      if (!dateKey) return false;
      if (from && dateKey < from) return false;
      if (to && dateKey > to) return false;
    }

    if (!term) return true;
    const userObj = typeof b.userId === 'object' ? b.userId : null;
    const haystack = [
      userObj?.displayName ?? '',
      userObj?.email ?? '',
      userObj?.phone ?? '',
      userObj?.department ?? '',
      b.firebaseUid,
      b.reason ?? '',
      ...b.items.flatMap((i) => [i.itemName, i.serialNumber ?? '']),
    ]
      .join(' ')
      .toLowerCase();
    return haystack.includes(term);
  });
}
