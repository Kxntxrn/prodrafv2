import { useEffect, useState, type FormEvent } from 'react';

interface ReturnConditionModalProps {
  itemLabel: string;
  loading: boolean;
  onClose: () => void;
  onConfirm: (condition: 'normal' | 'damaged', note: string) => Promise<void>;
}

export function ReturnConditionModal({
  itemLabel,
  loading,
  onClose,
  onConfirm,
}: ReturnConditionModalProps) {
  const [condition, setCondition] = useState<'normal' | 'damaged'>('normal');
  const [note, setNote] = useState('');

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !loading) onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [loading, onClose]);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (condition === 'damaged' && !note.trim()) return;
    await onConfirm(condition, note);
  };

  return (
    <div
      className="modal-overlay"
      role="dialog"
      aria-modal="true"
      aria-label="ตรวจสภาพก่อนคืนอุปกรณ์"
    >
      <div className="modal-content" style={{ maxWidth: '440px' }}>
        <div className="modal-header">
          <h3 className="modal-title">ตรวจสภาพก่อนคืนอุปกรณ์</h3>
          <button type="button" className="close-btn" aria-label="ปิด" onClick={onClose}>
            ×
          </button>
        </div>

        <p style={{ fontSize: '14px', color: 'var(--color-text-secondary)', marginBottom: '16px' }}>
          รายการ: <strong style={{ color: 'var(--color-text-primary)' }}>{itemLabel}</strong>
        </p>

        <form onSubmit={handleSubmit}>
          <div className="condition-options">
            <button
              type="button"
              className={`condition-option ${condition === 'normal' ? 'active' : ''}`}
              onClick={() => setCondition('normal')}
            >
              <strong>สภาพปกติ</strong>
              <span>พร้อมให้ผู้อื่นยืมต่อได้ทันที</span>
            </button>
            <button
              type="button"
              className={`condition-option damaged ${condition === 'damaged' ? 'active' : ''}`}
              onClick={() => setCondition('damaged')}
            >
              <strong>ชำรุด / ต้องซ่อม</strong>
              <span>ระบบจะเปลี่ยนสถานะเป็นซ่อมบำรุงอัตโนมัติ</span>
            </button>
          </div>

          <div className="form-group" style={{ marginTop: '14px' }}>
            <label className="form-label">
              {condition === 'damaged' ? 'ระบุอาการชำรุด *' : 'หมายเหตุเพิ่มเติม (ถ้ามี)'}
            </label>
            <textarea
              className="form-input"
              rows={3}
              required={condition === 'damaged'}
              placeholder={
                condition === 'damaged'
                  ? 'เช่น สายชาร์จขาด, ปุ่มกดไม่ติด...'
                  : 'เช่น วางคืนไว้ที่ตู้ชั้น 2 แล้ว'
              }
              value={note}
              onChange={(e) => setNote(e.target.value)}
            />
          </div>

          <div className="flex-end" style={{ marginTop: '18px' }}>
            <button type="button" className="btn-sm btn-edit" onClick={onClose}>
              ยกเลิก
            </button>
            <button
              type="submit"
              className="form-submit-btn"
              style={{ width: 'auto', padding: '10px 22px' }}
              disabled={loading || (condition === 'damaged' && !note.trim())}
            >
              ยืนยันการคืน
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
