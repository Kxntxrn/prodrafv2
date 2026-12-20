import { describe, expect, it } from 'vitest';
import {
  buildOverdueReminderText,
  compareUnitsBySerial,
  computeStockFromUnits,
  escapeCsvCell,
  escapeHtml,
  filterBorrowingsBySearchAndDate,
  getCategoryLabel,
  getDueCountdown,
  getEffectiveBorrowStatus,
  getOverdueDays,
  getStatusText,
  parseItemsCsv,
  parseSerialNumbers,
  sanitizeImageUrl,
} from './format';

describe('overdue helpers', () => {
  const now = new Date('2026-11-30T10:00:00');

  it('treats items due later today as not overdue', () => {
    expect(
      getOverdueDays({ status: 'borrowed', expectedReturnDate: '2026-11-30T00:00:00' }, now),
    ).toBe(0);
  });

  it('calculates exact overdue days past the due date', () => {
    expect(
      getOverdueDays({ status: 'borrowed', expectedReturnDate: '2026-11-28T00:00:00' }, now),
    ).toBe(2);
    expect(
      getEffectiveBorrowStatus(
        { status: 'borrowed', expectedReturnDate: '2026-11-28T00:00:00' },
        now,
      ),
    ).toBe('overdue');
  });

  it('never flags returned or pending borrowings as overdue', () => {
    expect(
      getOverdueDays({ status: 'returned', expectedReturnDate: '2026-11-20T00:00:00' }, now),
    ).toBe(0);
    expect(
      getEffectiveBorrowStatus(
        { status: 'returned', expectedReturnDate: '2026-11-20T00:00:00' },
        now,
      ),
    ).toBe('returned');
  });

  it('formats friendly due-date countdowns in local calendar days', () => {
    expect(getDueCountdown('2026-11-28T00:00:00', now)).toEqual({
      label: 'เกินกำหนด 2 วัน',
      tone: 'danger',
    });
    expect(getDueCountdown('2026-11-30T00:00:00', now)).toEqual({
      label: 'ครบกำหนดวันนี้',
      tone: 'warning',
    });
    expect(getDueCountdown('2026-12-01T00:00:00', now)).toEqual({
      label: 'ครบกำหนดพรุ่งนี้',
      tone: 'warning',
    });
    expect(getDueCountdown('2026-12-03T00:00:00', now)).toEqual({
      label: 'เหลืออีก 3 วัน',
      tone: 'warning',
    });
    expect(getDueCountdown('2026-12-07T00:00:00', now)).toEqual({
      label: 'เหลืออีก 7 วัน',
      tone: 'info',
    });
    expect(getDueCountdown(undefined, now)).toBeNull();
  });
});

describe('formatters and escaping', () => {
  it('escapes HTML special characters against XSS in print labels', () => {
    expect(escapeHtml(`<img src="x" onerror='alert(1)'> &`)).toBe(
      '&lt;img src=&quot;x&quot; onerror=&#39;alert(1)&#39;&gt; &amp;',
    );
  });

  it('formats Thai category and overdue status labels', () => {
    expect(getCategoryLabel('device')).toBe('อิเล็กทรอนิกส์');
    expect(getStatusText('overdue', 3)).toBe('เกินกำหนด 3 วัน');
  });

  it('allows only HTTPS or safe raster data URLs for item images', () => {
    expect(sanitizeImageUrl('https://example.com/photo.jpg')).toBe('https://example.com/photo.jpg');
    expect(sanitizeImageUrl('data:image/jpeg;base64,/9j/4AAQ')).toBe(
      'data:image/jpeg;base64,/9j/4AAQ',
    );
    expect(sanitizeImageUrl('javascript:alert(1)')).toBe('');
    expect(sanitizeImageUrl('http://insecure.example.com/a.jpg')).toBe('');
    expect(sanitizeImageUrl('data:image/svg+xml;base64,PHN2Zz4=')).toBe('');
    expect(sanitizeImageUrl('data:text/html;base64,PHNjcmlwdD4=')).toBe('');
  });

  it('parses items CSV with BOM, Thai headers, quoted commas, and safe defaults', () => {
    const csv =
      '\uFEFFชื่อสินค้า,หมวดหมู่,จำนวน,หน่วยนับ,สถานที่,รายละเอียด\r\n' +
      '"ไมโครโฟน, ไร้สาย",device,3,ชุด,ห้องโสต,"พร้อมถ่าน, 2 ก้อน"\r\n' +
      'ไขควงชุด,unknown_cat,0,,ตู้ช่าง,\r\n' +
      ',other,5,ชิ้น,,\r\n';
    expect(parseItemsCsv(csv)).toEqual([
      {
        name: 'ไมโครโฟน, ไร้สาย',
        category: 'device',
        totalQuantity: 3,
        unit: 'ชุด',
        location: 'ห้องโสต',
        description: 'พร้อมถ่าน, 2 ก้อน',
      },
      {
        name: 'ไขควงชุด',
        category: 'other',
        totalQuantity: 1,
        unit: 'ชิ้น',
        location: 'ตู้ช่าง',
        description: '',
      },
    ]);
  });

  it('parses comma-separated serial numbers, sorts naturally, and computes stock from units', () => {
    expect(parseSerialNumbers('เอสแดง-001, เอสแดง-002 , ')).toEqual(['เอสแดง-001', 'เอสแดง-002']);
    expect(parseSerialNumbers('')).toEqual([]);

    const units = [
      { serial: 'เอสแดง-010', status: 'available' },
      { serial: 'เอสแดง-002', status: 'borrowed' },
      { serial: 'เอสแดง-001', status: 'available' },
      { serial: 'เอสแดง-003', status: 'maintenance' },
    ];
    expect([...units].sort(compareUnitsBySerial).map((u) => u.serial)).toEqual([
      'เอสแดง-001',
      'เอสแดง-002',
      'เอสแดง-003',
      'เอสแดง-010',
    ]);
    expect(computeStockFromUnits(units)).toEqual({
      totalQuantity: 4,
      availableQuantity: 2,
    });
  });

  it('neutralizes CSV formula injection payloads and escapes quotes', () => {
    expect(escapeCsvCell('=CMD|"/c calc"!A0')).toBe('"\'=CMD|""/c calc""!A0"');
    expect(escapeCsvCell('+1+1')).toBe('"\'+1+1"');
    expect(escapeCsvCell('-10')).toBe('"\'-10"');
    expect(escapeCsvCell('@SUM(A1)')).toBe('"\'@SUM(A1)"');
    expect(escapeCsvCell('\tmalicious')).toBe('"\'\tmalicious"');
    expect(escapeCsvCell('ปกติ "A"')).toBe('"ปกติ ""A"""');
  });

  it('rejects oversized image data URLs and caps CSV import rows at 100', () => {
    const oversized = `data:image/jpeg;base64,${'A'.repeat(150_000)}`;
    expect(sanitizeImageUrl(oversized)).toBe('');

    const header = 'name,category,qty,unit,location,description';
    const rows = Array.from({ length: 120 }, (_, i) => `item-${i},tool,2,ชิ้น,ห้อง,desc`);
    const parsed = parseItemsCsv([header, ...rows].join('\n'));
    expect(parsed).toHaveLength(100);
    expect(parsed[0].name).toBe('item-0');
    expect(parsed[99].name).toBe('item-99');
  });

  it('builds a clean Thai LINE reminder text for overdue and active borrowings', () => {
    const sample = {
      userId: { displayName: 'สมชาย ใจดี', email: 'somchai@example.com' },
      firebaseUid: 'u1',
      items: [{ itemName: 'คีมย้ำสาย LAN', quantity: 2, serialNumber: 'LAN-001' }],
      expectedReturnDate: '2026-11-28T10:00:00',
    };
    const overdueMsg = buildOverdueReminderText(sample, 3);
    expect(overdueMsg).toContain('สมชาย ใจดี');
    expect(overdueMsg).toContain('เกินกำหนด 3 วัน');
    expect(overdueMsg).toContain('คีมย้ำสาย LAN [LAN-001]');
    expect(overdueMsg).toContain('https://qrcodeborrowdiwa.web.app/#/my-borrowings');

    const activeMsg = buildOverdueReminderText(sample, 0);
    expect(activeMsg).not.toContain('เกินกำหนด');
    expect(activeMsg).toContain('แจ้งเตือนกำหนดคืนอุปกรณ์');
  });

  it('filters borrowings by search text and inclusive local date range', () => {
    const rows = [
      {
        userId: { displayName: 'สมชาย', email: 'a@test.com', department: 'IT' },
        firebaseUid: 'u1',
        items: [{ itemName: 'ไม้กวาด', serialNumber: 'BRM-001' }],
        reason: 'ทำความสะอาดตึก6',
        borrowDate: '2026-11-10T09:00:00',
      },
      {
        userId: { displayName: 'มานี', email: 'b@test.com', phone: '0812345678' },
        firebaseUid: 'u2',
        items: [{ itemName: 'ไขควง', serialNumber: 'SCR-005' }],
        reason: 'ซ่อมคอม',
        borrowDate: '2026-11-25T14:00:00',
      },
    ];

    expect(filterBorrowingsBySearchAndDate(rows, { search: 'brm-001' })).toHaveLength(1);
    expect(filterBorrowingsBySearchAndDate(rows, { search: '081234' })).toHaveLength(1);
    expect(filterBorrowingsBySearchAndDate(rows, { search: 'สมชาย' })).toHaveLength(1);
    expect(
      filterBorrowingsBySearchAndDate(rows, { dateFrom: '2026-11-20', dateTo: '2026-11-30' }),
    ).toHaveLength(1);
    expect(
      filterBorrowingsBySearchAndDate(rows, { dateFrom: '2026-11-10', dateTo: '2026-11-25' }),
    ).toHaveLength(2);
  });
});
