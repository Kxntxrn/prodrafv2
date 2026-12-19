import { useEffect, useState, type FormEvent } from 'react';
import { listUnits, type Borrowing, type Item, type Unit } from '../lib/db';
import { ReturnConditionModal } from '../components/ReturnConditionModal';
import { getCategoryLabel, parseSerialNumbers, sanitizeImageUrl } from '../utils/format';

const UNIT_STATUS_LABEL: Record<Unit['status'], string> = {
  available: 'ว่าง',
  borrowed: 'ถูกยืม',
  maintenance: 'ซ่อมบำรุง',
  lost: 'สูญหาย',
};

interface ItemDetailPageProps {
  item: Item;
  selectedUnitId?: string;
  myBorrowings: Borrowing[];
  loading: boolean;
  onBack: () => void;
  onSubmitBorrow: (input: {
    quantity: number;
    expectedReturnDate: string;
    reason: string;
    unitId?: string;
  }) => Promise<void>;
  onSelfReturn: (
    borrowingId: string,
    unitId?: string,
    condition?: 'normal' | 'damaged',
    returnNote?: string,
  ) => Promise<void>;
  onWarning: (message: string) => void;
}

function defaultReturnDateString(): string {
  const defaultDate = new Date();
  defaultDate.setDate(defaultDate.getDate() + 7);
  return defaultDate.toISOString().split('T')[0];
}

export function ItemDetailPage({
  item,
  selectedUnitId,
  myBorrowings,
  loading,
  onBack,
  onSubmitBorrow,
  onSelfReturn,
  onWarning,
}: ItemDetailPageProps) {
  const [borrowQty, setBorrowQty] = useState(1);
  const [expectedReturnDate, setExpectedReturnDate] = useState(defaultReturnDateString);
  const [borrowReason, setBorrowReason] = useState('');
  const [units, setUnits] = useState<Unit[]>([]);
  const [chosenUnitId, setChosenUnitId] = useState<string>(selectedUnitId ?? '');
  const [showReturnModal, setShowReturnModal] = useState(false);

  useEffect(() => {
    let active = true;
    listUnits(item._id)
      .then((rows) => {
        if (!active) return;
        setUnits(rows);
        if (!selectedUnitId) {
          const firstAvailable = rows.find((u) => u.status === 'available');
          setChosenUnitId(firstAvailable?._id ?? '');
        }
      })
      .catch(() => {
        if (active) setUnits([]);
      });
    return () => {
      active = false;
    };
  }, [item._id, selectedUnitId]);

  const scannedUnit = selectedUnitId ? units.find((u) => u._id === selectedUnitId) : undefined;
  const availableUnits = units.filter((u) => u.status === 'available');
  const activeBorrowingForUnit = scannedUnit
    ? myBorrowings.find(
        (b) =>
          (b.status === 'borrowed' || b.status === 'overdue') &&
          b.items.some(
            (line) =>
              line.itemId === item._id &&
              (!line.serialNumber ||
                parseSerialNumbers(line.serialNumber).includes(scannedUnit.serial)),
          ),
      )
    : undefined;

  const isLockedToSingleUnit = Boolean(scannedUnit);
  const cannotBorrow =
    item.availableQuantity === 0 || (scannedUnit ? scannedUnit.status !== 'available' : false);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const qty = isLockedToSingleUnit ? 1 : borrowQty;
    if (qty <= 0) {
      onWarning('กรุณาระบุจำนวนสินค้าที่ต้องการยืมมากกว่า 0');
      return;
    }
    if (qty > item.availableQuantity) {
      onWarning('จำนวนสินค้าคงเหลือไม่พอสำหรับทำรายการ');
      return;
    }
    if (!expectedReturnDate) {
      onWarning('กรุณาระบุวันที่คาดว่าจะคืน');
      return;
    }
    if (!borrowReason.trim()) {
      onWarning('กรุณาระบุเหตุผลการยืม');
      return;
    }

    await onSubmitBorrow({
      quantity: qty,
      expectedReturnDate,
      reason: borrowReason,
      unitId: qty === 1 ? chosenUnitId || undefined : undefined,
    });
  };

  return (
    <div>
      <button type="button" className="back-link" onClick={onBack}>
        ← กลับไปหน้ารายการสินค้า
      </button>

      {scannedUnit && (
        <div
          style={{
            marginBottom: '20px',
            padding: '16px 20px',
            background: 'var(--color-primary-soft)',
            border: '1px solid var(--border-strong)',
            borderRadius: 'var(--radius-md)',
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            flexWrap: 'wrap',
            gap: '12px',
          }}
        >
          <div>
            <div style={{ fontSize: '12px', color: 'var(--color-text-secondary)' }}>
              เปิดจาก QR Code ประจำชิ้น
            </div>
            <div style={{ fontSize: '17px', fontWeight: 700, color: 'var(--color-text-primary)' }}>
              {scannedUnit.serial}
              {scannedUnit.location ? ` · ${scannedUnit.location}` : ''}
            </div>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
            <span
              className={
                scannedUnit.status === 'available'
                  ? 'status-badge available'
                  : scannedUnit.status === 'lost'
                    ? 'status-badge unavailable'
                    : 'status-badge maintenance'
              }
            >
              {UNIT_STATUS_LABEL[scannedUnit.status]}
            </span>
            {activeBorrowingForUnit && (
              <button
                className="btn-sm btn-approve"
                disabled={loading}
                onClick={() => setShowReturnModal(true)}
              >
                คืนอุปกรณ์ชิ้นนี้ทันที
              </button>
            )}
          </div>
        </div>
      )}

      <div className="item-detail-container">
        <div className="item-info-panel">
          {sanitizeImageUrl(item.imageUrl) && (
            <img
              src={sanitizeImageUrl(item.imageUrl)}
              alt={item.name}
              className="item-detail-thumb"
            />
          )}
          <div className="item-info-header">
            <h1 className="page-title" style={{ margin: 0 }}>
              {item.name}
            </h1>
            <span
              className={
                item.availableQuantity > 0 ? 'status-badge available' : 'status-badge unavailable'
              }
              style={{ fontSize: '13px', padding: '4px 12px' }}
            >
              {item.availableQuantity > 0 ? 'พร้อมให้ยืม' : 'หมดชั่วคราว'}
            </span>
          </div>

          <p
            style={{
              fontSize: '15px',
              color: 'var(--color-text-secondary)',
              marginBottom: '24px',
              lineHeight: '1.6',
            }}
          >
            {item.description || 'ไม่มีคำอธิบายเพิ่มเติมเกี่ยวกับสินค้านี้'}
          </p>

          <div className="item-details-list">
            <div className="item-detail-item">
              <span className="item-detail-label">หมวดหมู่</span>
              <span className="item-detail-val">{getCategoryLabel(item.category)}</span>
            </div>
            <div className="item-detail-item">
              <span className="item-detail-label">สถานที่จัดเก็บ</span>
              <span className="item-detail-val">{item.location || 'ไม่ได้ระบุ'}</span>
            </div>
            <div className="item-detail-item">
              <span className="item-detail-label">จำนวนสินค้าคงเหลือ</span>
              <span className="item-detail-val">
                {item.availableQuantity} / {item.totalQuantity} {item.unit}
              </span>
            </div>
            <div className="item-detail-item">
              <span className="item-detail-label">รหัสสินค้า (ID)</span>
              <span
                className="item-detail-val"
                style={{
                  fontSize: '12px',
                  wordBreak: 'break-all',
                  color: 'var(--color-primary)',
                }}
              >
                {item._id}
              </span>
            </div>
          </div>

          {units.length > 0 && (
            <div style={{ marginTop: '20px' }}>
              <div className="item-detail-label" style={{ marginBottom: '8px' }}>
                รายการอุปกรณ์รายชิ้น ({units.length})
              </div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                {units.map((u) => (
                  <div
                    key={u._id}
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      padding: '8px 12px',
                      borderRadius: '8px',
                      background:
                        u._id === selectedUnitId ? 'var(--color-primary-soft)' : 'var(--bg-subtle)',
                      border:
                        u._id === selectedUnitId
                          ? '1px solid var(--color-primary)'
                          : '1px solid var(--border-color)',
                      fontSize: '13px',
                    }}
                  >
                    <span>
                      {u.serial}
                      {u.location ? ` · ${u.location}` : ''}
                    </span>
                    <span
                      className={
                        u.status === 'available'
                          ? 'status-badge available'
                          : u.status === 'lost'
                            ? 'status-badge unavailable'
                            : 'status-badge maintenance'
                      }
                    >
                      {UNIT_STATUS_LABEL[u.status]}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        <div className="borrow-form-panel">
          <h3 className="borrow-form-title">ยืมอุปกรณ์ (อนุมัติอัตโนมัติ)</h3>

          <form onSubmit={handleSubmit}>
            {!isLockedToSingleUnit && (
              <div className="form-group">
                <label className="form-label">จำนวนที่ต้องการยืม ({item.unit})</label>
                <input
                  type="number"
                  className="form-input"
                  min={1}
                  max={item.availableQuantity}
                  value={borrowQty}
                  onChange={(e) => setBorrowQty(Number(e.target.value))}
                  disabled={cannotBorrow}
                />
              </div>
            )}

            {!isLockedToSingleUnit && borrowQty === 1 && availableUnits.length > 0 && (
              <div className="form-group">
                <label className="form-label">เลือกชิ้นอุปกรณ์ (Serial)</label>
                <select
                  className="form-input"
                  value={chosenUnitId}
                  onChange={(e) => setChosenUnitId(e.target.value)}
                  disabled={cannotBorrow}
                >
                  {availableUnits.map((u) => (
                    <option key={u._id} value={u._id}>
                      {u.serial}
                      {u.location ? ` (${u.location})` : ''}
                    </option>
                  ))}
                </select>
              </div>
            )}

            <div className="form-group">
              <label className="form-label">วันที่คาดว่าจะส่งคืน</label>
              <input
                type="date"
                className="form-input"
                value={expectedReturnDate}
                onChange={(e) => setExpectedReturnDate(e.target.value)}
                disabled={cannotBorrow}
              />
            </div>

            <div className="form-group">
              <label className="form-label">เหตุผลความจำเป็นในการยืม</label>
              <textarea
                className="form-input"
                rows={3}
                placeholder="ระบุวัตถุประสงค์ในการยืม..."
                value={borrowReason}
                onChange={(e) => setBorrowReason(e.target.value)}
                disabled={cannotBorrow}
              />
            </div>

            <button type="submit" className="form-submit-btn" disabled={cannotBorrow || loading}>
              {scannedUnit && scannedUnit.status !== 'available'
                ? 'ชิ้นนี้กำลังถูกยืมหรือไม่พร้อมใช้งาน'
                : item.availableQuantity === 0
                  ? 'สินค้าหมด ไม่สามารถยืมได้'
                  : 'ยืนยันการยืมทันที'}
            </button>
          </form>
        </div>
      </div>

      {showReturnModal && activeBorrowingForUnit && scannedUnit && (
        <ReturnConditionModal
          itemLabel={`${item.name} [${scannedUnit.serial}]`}
          loading={loading}
          onClose={() => setShowReturnModal(false)}
          onConfirm={async (condition, note) => {
            setShowReturnModal(false);
            await onSelfReturn(activeBorrowingForUnit._id, scannedUnit._id, condition, note);
          }}
        />
      )}
    </div>
  );
}
