import { useId, useState, type FormEvent } from 'react';
import {
  dateStringAfterDays,
  QUICK_BORROW_REASONS,
  RETURN_DATE_PRESETS,
} from '../utils/borrowPresets';
import { getCartTotalUnits, getItemReservedInCart, type CartEntry } from '../utils/cart';
import { sanitizeImageUrl } from '../utils/format';
import {
  CategoryIllustration,
  IconMapPin,
  IconMinus,
  IconPlus,
  IconQr,
  IconShoppingCart,
  IconTrash,
  IconX,
} from './Icons';
import { ModalDialog } from './ModalDialog';

interface CartModalProps {
  entries: CartEntry[];
  loading: boolean;
  onClose: () => void;
  onUpdateQuantity: (key: string, nextQty: number) => void;
  onRemoveEntry: (key: string) => void;
  onClearCart: () => void;
  onCheckout: (input: { expectedReturnDate: string; reason: string }) => Promise<void>;
}

export function CartModal({
  entries,
  loading,
  onClose,
  onUpdateQuantity,
  onRemoveEntry,
  onClearCart,
  onCheckout,
}: CartModalProps) {
  const titleId = useId();
  const [expectedReturnDate, setExpectedReturnDate] = useState(() => dateStringAfterDays(7));
  const [reason, setReason] = useState('');
  const [error, setError] = useState<string | null>(null);

  const totalUnits = getCartTotalUnits(entries);
  const todayStr = dateStringAfterDays(0);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (entries.length === 0) return;
    if (!expectedReturnDate) {
      setError('กรุณาระบุวันที่คาดว่าจะคืน');
      return;
    }
    if (!reason.trim()) {
      setError('กรุณาระบุเหตุผลการยืม');
      return;
    }
    setError(null);
    await onCheckout({ expectedReturnDate, reason: reason.trim() });
  };

  return (
    <ModalDialog
      open
      onClose={onClose}
      ariaLabelledBy={titleId}
      maxWidth="540px"
      scrollable
      disableClose={loading}
    >
      <div className="modal-header">
        <h1 id={titleId} className="modal-title">
          <IconShoppingCart size={18} />
          <span>ตะกร้ายืมอุปกรณ์</span>
          {entries.length > 0 && (
            <span className="item-category-badge font-mono">{totalUnits} ชิ้น</span>
          )}
        </h1>
        <button
          type="button"
          className="close-btn"
          aria-label="ปิด"
          disabled={loading}
          onClick={onClose}
        >
          <IconX size={18} />
        </button>
      </div>

      {entries.length === 0 ? (
        <div className="empty-state" style={{ padding: '36px 20px' }}>
          <div className="empty-state-icon" aria-hidden="true">
            <IconShoppingCart size={24} />
          </div>
          <h3>ยังไม่มีรายการในตะกร้า</h3>
          <p>กดปุ่ม + ที่การ์ดอุปกรณ์ หรือสแกน QR ต่อเนื่องเพื่อสะสมรายการยืมพร้อมกัน</p>
        </div>
      ) : (
        <>
          <div className="cart-modal-list">
            {entries.map((entry) => {
              const safeImg = sanitizeImageUrl(entry.imageUrl);
              const reserved = getItemReservedInCart(entries, entry.itemId);
              const canIncrement = !entry.unitId && reserved < entry.maxAvailable;
              return (
                <div key={entry.key} className="cart-item-row">
                  <div className="cart-item-thumb" aria-hidden="true">
                    {safeImg ? (
                      <img src={safeImg} alt="" />
                    ) : (
                      <CategoryIllustration category="equipment" size={24} />
                    )}
                  </div>

                  <div className="cart-item-info">
                    <div className="cart-item-name">{entry.itemName}</div>
                    <div className="cart-item-meta">
                      {entry.serial && (
                        <span className="cart-serial-badge font-mono">
                          <IconQr size={11} />
                          {entry.serial}
                        </span>
                      )}
                      {entry.location && (
                        <span className="inline-icon" style={{ gap: '3px' }}>
                          <IconMapPin size={11} />
                          {entry.location}
                        </span>
                      )}
                    </div>
                  </div>

                  <div className="cart-item-actions">
                    {entry.unitId ? (
                      <span className="cart-unit-qty font-mono">1 {entry.unitLabel}</span>
                    ) : (
                      <div
                        className="cart-qty-stepper"
                        role="group"
                        aria-label={`จำนวน ${entry.itemName}`}
                      >
                        <button
                          type="button"
                          className="cart-qty-btn"
                          aria-label="ลดจำนวน"
                          disabled={loading}
                          onClick={() => onUpdateQuantity(entry.key, entry.quantity - 1)}
                        >
                          <IconMinus size={13} />
                        </button>
                        <span className="cart-qty-val font-mono">{entry.quantity}</span>
                        <button
                          type="button"
                          className="cart-qty-btn"
                          aria-label="เพิ่มจำนวน"
                          disabled={loading || !canIncrement}
                          onClick={() => onUpdateQuantity(entry.key, entry.quantity + 1)}
                        >
                          <IconPlus size={13} />
                        </button>
                      </div>
                    )}

                    <button
                      type="button"
                      className="cart-remove-btn"
                      aria-label={`ลบ ${entry.itemName} ออกจากตะกร้า`}
                      disabled={loading}
                      onClick={() => onRemoveEntry(entry.key)}
                    >
                      <IconTrash size={14} />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>

          <form onSubmit={handleSubmit} className="cart-checkout-form">
            <div className="form-group">
              <label className="form-label" htmlFor="cart-return-date">
                วันที่คาดว่าจะส่งคืน *
              </label>
              <div className="preset-chips" role="group" aria-label="เลือกวันคืนด่วน">
                {RETURN_DATE_PRESETS.map((preset) => {
                  const target = dateStringAfterDays(preset.days);
                  const active = expectedReturnDate === target;
                  return (
                    <button
                      key={preset.label}
                      type="button"
                      className={`preset-chip ${active ? 'active' : ''}`}
                      disabled={loading}
                      onClick={() => setExpectedReturnDate(target)}
                    >
                      {preset.label}
                    </button>
                  );
                })}
              </div>
              <input
                id="cart-return-date"
                type="date"
                className="form-input"
                min={todayStr}
                required
                value={expectedReturnDate}
                onChange={(e) => setExpectedReturnDate(e.target.value)}
                disabled={loading}
              />
            </div>

            <div className="form-group">
              <label className="form-label" htmlFor="cart-borrow-reason">
                เหตุผลการยืม (ใช้ร่วมกันทุกรายการ) *
              </label>
              <div className="preset-chips" role="group" aria-label="เลือกเหตุผลด่วน">
                {QUICK_BORROW_REASONS.map((presetReason) => {
                  const active = reason.trim() === presetReason;
                  return (
                    <button
                      key={presetReason}
                      type="button"
                      className={`preset-chip ${active ? 'active' : ''}`}
                      disabled={loading}
                      onClick={() => {
                        setReason(presetReason);
                        if (error) setError(null);
                      }}
                    >
                      {presetReason}
                    </button>
                  );
                })}
              </div>
              <textarea
                id="cart-borrow-reason"
                className="form-input"
                rows={2}
                required
                placeholder="เช่น ออกซ่อมเครื่องตึก6 ชั้น 3, จัดอบรมประจำสัปดาห์..."
                value={reason}
                onChange={(e) => {
                  setReason(e.target.value);
                  if (error) setError(null);
                }}
                disabled={loading}
              />
            </div>

            {error && (
              <p style={{ fontSize: '12.5px', color: 'var(--color-danger)', marginBottom: '12px' }}>
                {error}
              </p>
            )}

            <div className="cart-checkout-footer">
              <button
                type="button"
                className="btn-sm btn-reject"
                disabled={loading}
                onClick={onClearCart}
              >
                ล้างตะกร้า
              </button>
              <button
                type="submit"
                className="form-submit-btn"
                style={{ width: 'auto', flex: 1 }}
                disabled={loading}
              >
                {loading ? 'กำลังบันทึกการยืม...' : `ยืนยันยืมทั้งหมด (${entries.length} รายการ)`}
              </button>
            </div>
          </form>
        </>
      )}
    </ModalDialog>
  );
}
