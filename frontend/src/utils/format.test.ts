import { describe, expect, it } from 'vitest';
import {
  escapeHtml,
  getCategoryLabel,
  getEffectiveBorrowStatus,
  getOverdueDays,
  getStatusText,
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
});
