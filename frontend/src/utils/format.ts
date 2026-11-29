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

function escapeCsvCell(raw: string): string {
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
