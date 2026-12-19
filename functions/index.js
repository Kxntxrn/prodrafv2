const { onCall, HttpsError } = require('firebase-functions/v2/https');
const { initializeApp } = require('firebase-admin/app');
const { getFirestore } = require('firebase-admin/firestore');
const { parseSerialNumbers, validateBorrowInput, validateReturnInput } = require('./validation');

initializeApp();
const db = getFirestore();

const ENFORCE_APP_CHECK = process.env.ENFORCE_APP_CHECK === 'true';
const CALLABLE_OPTS = { region: 'asia-southeast1', enforceAppCheck: ENFORCE_APP_CHECK };

function requireVerifiedAuth(request) {
  if (!request.auth) {
    throw new HttpsError('unauthenticated', 'กรุณาเข้าสู่ระบบก่อนทำรายการ');
  }
  if (request.auth.token.email_verified !== true) {
    throw new HttpsError('permission-denied', 'กรุณายืนยันอีเมลก่อนทำรายการ');
  }
  return request.auth;
}

/**
 * Server-side atomic borrow callable (deploy when Firebase project is on Blaze plan).
 * Allows tightening firestore.rules so regular users have zero direct write access to items/units.
 */
exports.borrowItem = onCall(CALLABLE_OPTS, async (request) => {
  const auth = requireVerifiedAuth(request);
  const parsed = validateBorrowInput(request.data);
  if (!parsed.ok) {
    throw new HttpsError(parsed.error.code, parsed.error.message);
  }
  const {
    itemId: normalizedItemId,
    unitId: normalizedUnitId,
    quantity: qty,
    reason: trimmedReason,
    expectedReturnDateIso,
  } = parsed.value;

  const uid = auth.uid;
  const email = auth.token.email || '';
  const now = new Date().toISOString();

  return db.runTransaction(async (tx) => {
    const itemRef = db.collection('items').doc(normalizedItemId);
    const userRef = db.collection('users').doc(uid);
    const unitRef = normalizedUnitId ? itemRef.collection('units').doc(normalizedUnitId) : null;

    const [itemSnap, userSnap, unitSnap] = await Promise.all([
      tx.get(itemRef),
      tx.get(userRef),
      unitRef ? tx.get(unitRef) : Promise.resolve(null),
    ]);

    if (!itemSnap.exists) throw new HttpsError('not-found', 'ไม่พบสินค้าในระบบ');
    const item = itemSnap.data();
    if (item.status !== 'active') throw new HttpsError('failed-precondition', 'สินค้างดให้บริการ');
    if (Number(item.availableQuantity || 0) < qty) {
      throw new HttpsError('failed-precondition', 'จำนวนสินค้าคงเหลือไม่พอ');
    }

    let serialNumber;
    if (unitRef) {
      if (!unitSnap.exists) throw new HttpsError('not-found', 'ไม่พบรหัสชิ้นอุปกรณ์');
      const unit = unitSnap.data();
      if (unit.status !== 'available') {
        throw new HttpsError('failed-precondition', 'อุปกรณ์ชิ้นนี้ไม่ว่างในขณะนี้');
      }
      serialNumber = unit.serial;
      tx.update(unitRef, { status: 'borrowed', borrowedByUid: uid, updatedAt: now });
    }

    tx.update(itemRef, {
      availableQuantity: Number(item.availableQuantity) - qty,
      updatedAt: now,
    });

    const userData = userSnap.exists ? userSnap.data() : {};
    const borrowRef = db.collection('borrowings').doc();
    tx.set(borrowRef, {
      userId: {
        _id: uid,
        firebaseUid: uid,
        email,
        displayName: userData.displayName || auth.token.name || email,
        role: auth.token.admin === true ? 'admin' : 'user',
        phone: userData.phone || '',
        department: userData.department || '',
      },
      firebaseUid: uid,
      items: [
        {
          _id: normalizedItemId,
          itemId: normalizedItemId,
          itemName: item.name,
          quantity: qty,
          ...(serialNumber ? { serialNumber } : {}),
        },
      ],
      borrowDate: now,
      expectedReturnDate: expectedReturnDateIso,
      reason: trimmedReason,
      status: 'borrowed',
      notes: 'อนุมัติอัตโนมัติ (Cloud Function)',
      createdAt: now,
      updatedAt: now,
    });

    const logRef = db.collection('auditLogs').doc();
    tx.set(logRef, {
      action: 'AUTO_BORROW',
      details:
        `ยืมอัตโนมัติ: ${item.name}${serialNumber ? ` [${serialNumber}]` : ''} (จำนวน ${qty}) | เหตุผล: ${trimmedReason}`.slice(
          0,
          2000,
        ),
      performedBy: email,
      createdAt: now,
    });

    return { borrowingId: borrowRef.id, serialNumber: serialNumber || null };
  });
});

exports.returnItem = onCall(CALLABLE_OPTS, async (request) => {
  const auth = requireVerifiedAuth(request);
  const parsed = validateReturnInput(request.data);
  if (!parsed.ok) {
    throw new HttpsError(parsed.error.code, parsed.error.message);
  }
  const {
    borrowingId: normalizedBorrowingId,
    unitId: normalizedUnitId,
    condition,
    returnNote: trimmedNote,
  } = parsed.value;

  const isDamaged = condition === 'damaged';
  const uid = auth.uid;
  const email = auth.token.email || '';
  const isAdmin = auth.token.admin === true;
  const now = new Date().toISOString();

  await db.runTransaction(async (tx) => {
    const borrowRef = db.collection('borrowings').doc(normalizedBorrowingId);
    const borrowSnap = await tx.get(borrowRef);
    if (!borrowSnap.exists) throw new HttpsError('not-found', 'ไม่พบรายการยืม');

    const borrowing = borrowSnap.data();
    if (borrowing.firebaseUid !== uid && !isAdmin) {
      throw new HttpsError('permission-denied', 'ไม่มีสิทธิ์คืนรายการยืมนี้');
    }
    if (borrowing.status !== 'borrowed' && borrowing.status !== 'overdue') {
      throw new HttpsError('failed-precondition', 'รายการนี้ถูกคืนไปแล้ว');
    }

    const line = borrowing.items?.[0];
    const itemRef = line?.itemId ? db.collection('items').doc(line.itemId) : null;
    const unitRef =
      line?.itemId && normalizedUnitId ? itemRef.collection('units').doc(normalizedUnitId) : null;

    const [itemSnap, unitSnap] = await Promise.all([
      itemRef ? tx.get(itemRef) : Promise.resolve(null),
      unitRef ? tx.get(unitRef) : Promise.resolve(null),
    ]);

    if (unitRef) {
      if (!unitSnap?.exists) {
        throw new HttpsError('not-found', 'ไม่พบรหัสชิ้นอุปกรณ์');
      }
      const unitData = unitSnap.data();
      if (unitData.status !== 'borrowed') {
        throw new HttpsError('failed-precondition', 'อุปกรณ์ชิ้นนี้ไม่ได้อยู่ในสถานะถูกยืม');
      }
      if (!isAdmin && unitData.borrowedByUid !== uid) {
        throw new HttpsError('permission-denied', 'ไม่มีสิทธิ์คืนอุปกรณ์ชิ้นนี้');
      }
      if (line?.serialNumber && !parseSerialNumbers(line.serialNumber).includes(unitData.serial)) {
        throw new HttpsError('invalid-argument', 'รหัสอุปกรณ์ไม่ตรงกับรายการยืมนี้');
      }
      tx.update(unitRef, {
        status: isDamaged ? 'maintenance' : 'available',
        borrowedByUid: '',
        updatedAt: now,
      });
    }

    if (!isDamaged && itemRef && itemSnap?.exists && line) {
      const item = itemSnap.data();
      const total = Number(item.totalQuantity || 0);
      const next = Number(item.availableQuantity || 0) + Number(line.quantity || 1);
      tx.update(itemRef, {
        availableQuantity: total > 0 ? Math.min(total, next) : next,
        updatedAt: now,
      });
    }

    tx.update(borrowRef, {
      status: 'returned',
      actualReturnDate: now,
      notes: isDamaged
        ? `แจ้งชำรุดตอนคืน${trimmedNote ? `: ${trimmedNote}` : ''}`
        : trimmedNote || borrowing.notes || '',
      updatedAt: now,
    });

    const logRef = db.collection('auditLogs').doc();
    tx.set(logRef, {
      action: isDamaged ? 'RETURN_DAMAGED' : 'AUTO_RETURN',
      details: `${isDamaged ? 'แจ้งชำรุดตอนคืน (ส่งซ่อมบำรุง)' : 'คืนอุปกรณ์อัตโนมัติ'}: ${
        line?.itemName ?? normalizedBorrowingId
      }${line?.serialNumber ? ` [${line.serialNumber}]` : ''}${
        trimmedNote ? ` | ${trimmedNote}` : ''
      }`.slice(0, 2000),
      performedBy: email,
      createdAt: now,
    });
  });

  return { ok: true };
});
