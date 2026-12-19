const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const { parseSerialNumbers, validateBorrowInput, validateReturnInput } = require('./validation');

describe('functions validation helpers', () => {
  const fixedNow = new Date('2026-12-19T12:00:00.000Z');

  it('parses comma-separated serial numbers safely', () => {
    assert.deepEqual(parseSerialNumbers('CAM-001, CAM-002 , '), ['CAM-001', 'CAM-002']);
    assert.deepEqual(parseSerialNumbers(''), []);
    assert.deepEqual(parseSerialNumbers(null), []);
  });

  it('accepts valid borrow input', () => {
    const res = validateBorrowInput(
      {
        itemId: 'item-1',
        unitId: 'unit-1',
        quantity: 1,
        expectedReturnDate: '2026-12-25',
        reason: 'ใช้ถ่ายทำกิจกรรม',
      },
      fixedNow,
    );
    assert.equal(res.ok, true);
    assert.equal(res.value.itemId, 'item-1');
    assert.equal(res.value.unitId, 'unit-1');
    assert.equal(res.value.quantity, 1);
  });

  it('rejects invalid quantity, unitId+qty>1, empty/overlong reason, and bad dates', () => {
    assert.equal(
      validateBorrowInput(
        { itemId: 'a', quantity: 0, expectedReturnDate: '2026-12-25', reason: 'ok' },
        fixedNow,
      ).ok,
      false,
    );
    assert.equal(
      validateBorrowInput(
        { itemId: 'a', quantity: 101, expectedReturnDate: '2026-12-25', reason: 'ok' },
        fixedNow,
      ).ok,
      false,
    );
    assert.equal(
      validateBorrowInput(
        { itemId: 'a', quantity: 1.5, expectedReturnDate: '2026-12-25', reason: 'ok' },
        fixedNow,
      ).ok,
      false,
    );
    assert.equal(
      validateBorrowInput(
        {
          itemId: 'a',
          unitId: 'u-1',
          quantity: 2,
          expectedReturnDate: '2026-12-25',
          reason: 'ok',
        },
        fixedNow,
      ).ok,
      false,
    );
    assert.equal(
      validateBorrowInput(
        { itemId: 'a', quantity: 1, expectedReturnDate: '2026-12-25', reason: '   ' },
        fixedNow,
      ).ok,
      false,
    );
    assert.equal(
      validateBorrowInput(
        {
          itemId: 'a',
          quantity: 1,
          expectedReturnDate: '2026-12-25',
          reason: 'x'.repeat(1001),
        },
        fixedNow,
      ).ok,
      false,
    );
    assert.equal(
      validateBorrowInput(
        { itemId: 'a', quantity: 1, expectedReturnDate: '2026-12-01', reason: 'past' },
        fixedNow,
      ).ok,
      false,
    );
    assert.equal(
      validateBorrowInput(
        { itemId: 'a', quantity: 1, expectedReturnDate: '2027-06-01', reason: 'too far' },
        fixedNow,
      ).ok,
      false,
    );
  });

  it('validates return input and truncates returnNote to 800 chars', () => {
    const okRes = validateReturnInput({
      borrowingId: 'b-1',
      unitId: 'u-1',
      condition: 'damaged',
      returnNote: `  ${'a'.repeat(900)}  `,
    });
    assert.equal(okRes.ok, true);
    assert.equal(okRes.value.returnNote.length, 800);

    assert.equal(validateReturnInput({ borrowingId: '', condition: 'normal' }).ok, false);
    assert.equal(validateReturnInput({ borrowingId: 'b-1', condition: 'broken' }).ok, false);
    assert.equal(validateReturnInput({ borrowingId: 'b-1', returnNote: 123 }).ok, false);
  });
});
