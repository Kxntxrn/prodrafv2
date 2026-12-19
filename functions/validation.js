const MS_PER_DAY = 86_400_000;

function parseSerialNumbers(raw) {
  if (!raw || typeof raw !== 'string') return [];
  return raw
    .split(',')
    .map((part) => part.trim())
    .filter(Boolean);
}

function validateBorrowInput(data, now = new Date()) {
  const { itemId, unitId, quantity = 1, expectedReturnDate, reason } = data || {};

  if (typeof itemId !== 'string' || !itemId.trim() || itemId.length > 128) {
    return { ok: false, error: { code: 'invalid-argument', message: 'รหัสสินค้าไม่ถูกต้อง' } };
  }
  const normalizedItemId = itemId.trim();

  let normalizedUnitId = null;
  if (unitId !== undefined && unitId !== null && unitId !== '') {
    if (typeof unitId !== 'string' || !unitId.trim() || unitId.length > 128) {
      return {
        ok: false,
        error: { code: 'invalid-argument', message: 'รหัสชิ้นอุปกรณ์ไม่ถูกต้อง' },
      };
    }
    normalizedUnitId = unitId.trim();
  }

  const qty = Number(quantity);
  if (!Number.isInteger(qty) || qty < 1 || qty > 100) {
    return {
      ok: false,
      error: {
        code: 'invalid-argument',
        message: 'จำนวนการยืมต้องเป็นจำนวนเต็มระหว่าง 1 ถึง 100',
      },
    };
  }
  if (normalizedUnitId && qty !== 1) {
    return {
      ok: false,
      error: {
        code: 'invalid-argument',
        message: 'การยืมระบุชิ้นอุปกรณ์รองรับครั้งละ 1 ชิ้นเท่านั้น',
      },
    };
  }

  if (typeof reason !== 'string') {
    return { ok: false, error: { code: 'invalid-argument', message: 'กรุณาระบุเหตุผลการยืม' } };
  }
  const trimmedReason = reason.trim();
  if (!trimmedReason || trimmedReason.length > 1000) {
    return {
      ok: false,
      error: {
        code: 'invalid-argument',
        message: 'เหตุผลการยืมต้องมีความยาว 1-1000 ตัวอักษร',
      },
    };
  }

  if (typeof expectedReturnDate !== 'string' || !expectedReturnDate.trim()) {
    return { ok: false, error: { code: 'invalid-argument', message: 'กรุณาระบุวันกำหนดคืน' } };
  }
  const due = new Date(expectedReturnDate);
  if (Number.isNaN(due.getTime())) {
    return {
      ok: false,
      error: { code: 'invalid-argument', message: 'รูปแบบวันกำหนดคืนไม่ถูกต้อง' },
    };
  }
  const todayStart = new Date(now);
  todayStart.setHours(0, 0, 0, 0);
  const maxDueDate = new Date(todayStart.getTime() + 90 * MS_PER_DAY);
  if (due < todayStart || due > maxDueDate) {
    return {
      ok: false,
      error: {
        code: 'invalid-argument',
        message: 'วันกำหนดคืนต้องอยู่ระหว่างวันนี้ถึงไม่เกิน 90 วันข้างหน้า',
      },
    };
  }

  return {
    ok: true,
    value: {
      itemId: normalizedItemId,
      unitId: normalizedUnitId,
      quantity: qty,
      reason: trimmedReason,
      expectedReturnDateIso: due.toISOString(),
    },
  };
}

function validateReturnInput(data) {
  const { borrowingId, unitId, condition = 'normal', returnNote = '' } = data || {};

  if (typeof borrowingId !== 'string' || !borrowingId.trim() || borrowingId.length > 128) {
    return {
      ok: false,
      error: { code: 'invalid-argument', message: 'กรุณาระบุรหัสรายการยืมให้ถูกต้อง' },
    };
  }

  if (condition !== 'normal' && condition !== 'damaged') {
    return {
      ok: false,
      error: { code: 'invalid-argument', message: 'สภาพการคืนไม่ถูกต้อง' },
    };
  }

  let normalizedUnitId = null;
  if (unitId !== undefined && unitId !== null && unitId !== '') {
    if (typeof unitId !== 'string' || !unitId.trim() || unitId.length > 128) {
      return {
        ok: false,
        error: { code: 'invalid-argument', message: 'รหัสชิ้นอุปกรณ์ไม่ถูกต้อง' },
      };
    }
    normalizedUnitId = unitId.trim();
  }

  if (typeof returnNote !== 'string') {
    return {
      ok: false,
      error: { code: 'invalid-argument', message: 'หมายเหตุการคืนไม่ถูกต้อง' },
    };
  }

  return {
    ok: true,
    value: {
      borrowingId: borrowingId.trim(),
      unitId: normalizedUnitId,
      condition,
      returnNote: returnNote.trim().slice(0, 800),
    },
  };
}

module.exports = {
  parseSerialNumbers,
  validateBorrowInput,
  validateReturnInput,
};
