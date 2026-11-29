const { onCall, HttpsError } = require('firebase-functions/v2/https');
const { initializeApp } = require('firebase-admin/app');
const { getFirestore } = require('firebase-admin/firestore');

initializeApp();
const db = getFirestore();

/**
 * Server-side atomic borrow callable (deploy when Firebase project is on Blaze plan).
 * Allows tightening firestore.rules so regular users have zero direct write access to items/units.
 */
exports.borrowItem = onCall({ region: 'asia-southeast1' }, async (request) => {
  if (!request.auth) {
    throw new HttpsError('unauthenticated', 'กรุณาเข้าสู่ระบบก่อนทำรายการ');
  }
  const { itemId, unitId, quantity = 1, expectedReturnDate, reason } = request.data || {};
  if (!itemId || !expectedReturnDate || !reason || Number(quantity) < 1) {
    throw new HttpsError('invalid-argument', 'ข้อมูลการยืมไม่ครบถ้วน');
  }

  const uid = request.auth.uid;
  const email = request.auth.token.email || '';
  const now = new Date().toISOString();

  return db.runTransaction(async (tx) => {
    const itemRef = db.collection('items').doc(itemId);
    const userRef = db.collection('users').doc(uid);
    const unitRef = unitId ? itemRef.collection('units').doc(unitId) : null;

    const [itemSnap, userSnap, unitSnap] = await Promise.all([
      tx.get(itemRef),
      tx.get(userRef),
      unitRef ? tx.get(unitRef) : Promise.resolve(null),
    ]);

    if (!itemSnap.exists) throw new HttpsError('not-found', 'ไม่พบสินค้าในระบบ');
    const item = itemSnap.data();
    if (item.status !== 'active') throw new HttpsError('failed-precondition', 'สินค้างดให้บริการ');
    if (Number(item.availableQuantity || 0) < Number(quantity)) {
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
      availableQuantity: Number(item.availableQuantity) - Number(quantity),
      updatedAt: now,
    });

    const userData = userSnap.exists ? userSnap.data() : {};
    const borrowRef = db.collection('borrowings').doc();
    tx.set(borrowRef, {
      userId: {
        _id: uid,
        firebaseUid: uid,
        email,
        displayName: userData.displayName || request.auth.token.name || email,
        role: request.auth.token.admin === true ? 'admin' : 'user',
        phone: userData.phone || '',
        department: userData.department || '',
      },
      firebaseUid: uid,
      items: [
        {
          _id: itemId,
          itemId,
          itemName: item.name,
          quantity: Number(quantity),
          ...(serialNumber ? { serialNumber } : {}),
        },
      ],
      borrowDate: now,
      expectedReturnDate: new Date(expectedReturnDate).toISOString(),
      reason: String(reason).slice(0, 1000),
      status: 'borrowed',
      notes: 'อนุมัติอัตโนมัติ (Cloud Function)',
      createdAt: now,
      updatedAt: now,
    });

    return { borrowingId: borrowRef.id, serialNumber: serialNumber || null };
  });
});

exports.returnItem = onCall({ region: 'asia-southeast1' }, async (request) => {
  if (!request.auth) {
    throw new HttpsError('unauthenticated', 'กรุณาเข้าสู่ระบบก่อนทำรายการ');
  }
  const { borrowingId, unitId, condition = 'normal', returnNote = '' } = request.data || {};
  if (!borrowingId) throw new HttpsError('invalid-argument', 'กรุณาระบุรหัสรายการยืม');

  const isDamaged = condition === 'damaged';
  const uid = request.auth.uid;
  const isAdmin = request.auth.token.admin === true;
  const now = new Date().toISOString();

  await db.runTransaction(async (tx) => {
    const borrowRef = db.collection('borrowings').doc(borrowingId);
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
    const unitRef = line?.itemId && unitId ? itemRef.collection('units').doc(unitId) : null;

    const [itemSnap, unitSnap] = await Promise.all([
      itemRef ? tx.get(itemRef) : Promise.resolve(null),
      unitRef ? tx.get(unitRef) : Promise.resolve(null),
    ]);

    if (!isDamaged && itemRef && itemSnap?.exists && line) {
      const item = itemSnap.data();
      const total = Number(item.totalQuantity || 0);
      const next = Number(item.availableQuantity || 0) + Number(line.quantity || 1);
      tx.update(itemRef, {
        availableQuantity: total > 0 ? Math.min(total, next) : next,
        updatedAt: now,
      });
    }

    if (unitRef && unitSnap?.exists && unitSnap.data().status === 'borrowed') {
      tx.update(unitRef, {
        status: isDamaged ? 'maintenance' : 'available',
        borrowedByUid: '',
        updatedAt: now,
      });
    }

    const trimmed = String(returnNote || '').trim();
    tx.update(borrowRef, {
      status: 'returned',
      actualReturnDate: now,
      notes: isDamaged
        ? `แจ้งชำรุดตอนคืน${trimmed ? `: ${trimmed}` : ''}`
        : trimmed || borrowing.notes || '',
      updatedAt: now,
    });
  });

  return { ok: true };
});
