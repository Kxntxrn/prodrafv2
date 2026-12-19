import { useEffect, useId, useState, type FormEvent } from 'react';

interface ConfirmModalProps {
  title: string;
  message: string;
  confirmLabel?: string;
  cancelLabel?: string;
  danger?: boolean;
  loading?: boolean;
  inputLabel?: string;
  inputPlaceholder?: string;
  initialInput?: string;
  onCancel: () => void;
  onConfirm: (inputValue?: string) => void | Promise<void>;
}

export function ConfirmModal({
  title,
  message,
  confirmLabel = 'ยืนยัน',
  cancelLabel = 'ยกเลิก',
  danger = false,
  loading = false,
  inputLabel,
  inputPlaceholder,
  initialInput = '',
  onCancel,
  onConfirm,
}: ConfirmModalProps) {
  const titleId = useId();
  const [inputValue, setInputValue] = useState(initialInput);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !loading) onCancel();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [loading, onCancel]);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    await onConfirm(inputLabel ? inputValue : undefined);
  };

  return (
    <div className="modal-overlay" role="dialog" aria-modal="true" aria-labelledby={titleId}>
      <div className="modal-content" style={{ maxWidth: '420px' }}>
        <div className="modal-header">
          <h3 id={titleId} className="modal-title">
            {title}
          </h3>
          <button
            type="button"
            className="close-btn"
            aria-label="ปิด"
            disabled={loading}
            onClick={onCancel}
          >
            ×
          </button>
        </div>

        <form onSubmit={handleSubmit}>
          <p
            style={{
              fontSize: '14px',
              color: 'var(--color-text-secondary)',
              lineHeight: 1.6,
              marginBottom: inputLabel ? '14px' : '20px',
            }}
          >
            {message}
          </p>

          {inputLabel && (
            <div className="form-group">
              <label className="form-label">{inputLabel}</label>
              <input
                type="text"
                className="form-input"
                placeholder={inputPlaceholder}
                value={inputValue}
                autoFocus
                onChange={(e) => setInputValue(e.target.value)}
              />
            </div>
          )}

          <div className="flex-end" style={{ marginTop: '18px' }}>
            <button type="button" className="btn-sm btn-edit" disabled={loading} onClick={onCancel}>
              {cancelLabel}
            </button>
            <button
              type="submit"
              className={danger ? 'btn-sm btn-delete' : 'form-submit-btn'}
              style={
                danger
                  ? { padding: '9px 18px', fontWeight: 600 }
                  : { width: 'auto', padding: '9px 20px' }
              }
              disabled={loading}
            >
              {confirmLabel}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
