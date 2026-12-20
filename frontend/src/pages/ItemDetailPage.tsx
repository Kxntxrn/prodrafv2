import { useEffect, useState, type FormEvent } from 'react';
import { IconArrowLeft, IconMapPin, IconQr, IconShoppingCart } from '../components/Icons';
import { listUnits, type Borrowing, type Item, type Unit } from '../lib/db';
import { ReturnConditionModal } from '../components/ReturnConditionModal';
import {
  dateStringAfterDays,
  QUICK_BORROW_REASONS,
  RETURN_DATE_PRESETS,
} from '../utils/borrowPresets';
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
  onAddToCart: (input: { item: Item; quantity: number; unitId?: string; serial?: string }) => void;
  onWarning: (message: string) => void;
}

export function ItemDetailPage({
  item,
  selectedUnitId,
  myBorrowings,
  loading,
  onBack,
  onSubmitBorrow,
  onSelfReturn,
  onAddToCart,
  onWarning,
}: ItemDetailPageProps) {
  const [borrowQty, setBorrowQty] = useState(1);
  const [expectedReturnDate, setExpectedReturnDate] = useState(() => dateStringAfterDays(7));
  const [borrowReason, setBorrowReason] = useState('');
  const todayStr = dateStringAfterDays(0);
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
        <IconArrowLeft size={16} />
        <span>กลับไปหน้าคลังอุปกรณ์</span>
      </button>

      {scannedUnit && (
        <div className="unit-qr-banner">
          <div>
            <div
              className="inline-icon"
              style={{ fontSize: '12px', color: 'var(--color-text-secondary)', fontWeight: 500 }}
            >
              <IconQr size={14} />
              <span>เปิดจาก QR Code ประจำชิ้น</span>
            </div>
            <div
              className="font-mono"
              style={{ fontSize: '16px', fontWeight: 600, color: 'var(--color-text-primary)' }}
            >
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
              <span className="status-dot" aria-hidden="true" />
              {UNIT_STATUS_LABEL[scannedUnit.status]}
            </span>
            {activeBorrowingForUnit && (
              <button
                type="button"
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
              style={{ fontSize: '12.5px', padding: '4px 11px' }}
            >
              <span className="status-dot" aria-hidden="true" />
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
              <span className="item-detail-val inline-icon">
                <IconMapPin size={14} />
                <span>{item.location || 'ไม่ได้ระบุ'}</span>
              </span>
            </div>
            <div className="item-detail-item">
              <span className="item-detail-label">จำนวนสินค้าคงเหลือ</span>
              <span className="item-detail-val font-mono">
                {item.availableQuantity} / {item.totalQuantity} {item.unit}
              </span>
            </div>
            <div className="item-detail-item">
              <span className="item-detail-label">รหัสสินค้า (ID)</span>
              <span
                className="item-detail-val font-mono"
                style={{
                  fontSize: '12px',
                  wordBreak: 'break-all',
                  color: 'var(--color-text-secondary)',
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
                    className={`unit-row ${u._id === selectedUnitId ? 'selected' : ''}`}
                  >
                    <span className="font-mono" style={{ fontWeight: 500, fontSize: '13px' }}>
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
                      <span className="status-dot" aria-hidden="true" />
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
              <div className="preset-chips" role="group" aria-label="เลือกวันคืนด่วน">
                {RETURN_DATE_PRESETS.map((preset) => {
                  const target = dateStringAfterDays(preset.days);
                  const active = expectedReturnDate === target;
                  return (
                    <button
                      key={preset.label}
                      type="button"
                      className={`preset-chip ${active ? 'active' : ''}`}
                      disabled={cannotBorrow}
                      onClick={() => setExpectedReturnDate(target)}
                    >
                      {preset.label}
                    </button>
                  );
                })}
              </div>
              <input
                type="date"
                className="form-input"
                min={todayStr}
                value={expectedReturnDate}
                onChange={(e) => setExpectedReturnDate(e.target.value)}
                disabled={cannotBorrow}
              />
            </div>

            <div className="form-group">
              <label className="form-label">เหตุผลความจำเป็นในการยืม</label>
              <div className="preset-chips" role="group" aria-label="เลือกเหตุผลด่วน">
                {QUICK_BORROW_REASONS.map((presetReason) => {
                  const active = borrowReason.trim() === presetReason;
                  return (
                    <button
                      key={presetReason}
                      type="button"
                      className={`preset-chip ${active ? 'active' : ''}`}
                      disabled={cannotBorrow}
                      onClick={() => setBorrowReason(presetReason)}
                    >
                      {presetReason}
                    </button>
                  );
                })}
              </div>
              <textarea
                className="form-input"
                rows={3}
                placeholder="ระบุวัตถุประสงค์ในการยืม..."
                value={borrowReason}
                onChange={(e) => setBorrowReason(e.target.value)}
                disabled={cannotBorrow}
              />
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
              <button type="submit" className="form-submit-btn" disabled={cannotBorrow || loading}>
                {scannedUnit && scannedUnit.status !== 'available'
                  ? 'ชิ้นนี้กำลังถูกยืมหรือไม่พร้อมใช้งาน'
                  : item.availableQuantity === 0
                    ? 'สินค้าหมด ไม่สามารถยืมได้'
                    : 'ยืนยันการยืมทันที'}
              </button>

              {!cannotBorrow && (
                <button
                  type="button"
                  className="btn-sm btn-edit"
                  style={{ width: '100%', minHeight: '42px', fontSize: '13.5px' }}
                  disabled={loading}
                  onClick={() => {
                    const qty = isLockedToSingleUnit ? 1 : borrowQty;
                    const unitId = qty === 1 ? chosenUnitId || undefined : undefined;
                    const unitObj = unitId ? units.find((u) => u._id === unitId) : undefined;
                    onAddToCart({ item, quantity: qty, unitId, serial: unitObj?.serial });
                  }}
                >
                  <IconShoppingCart size={15} />
                  <span>เพิ่มลงตะกร้า</span>
                </button>
              )}
            </div>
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
