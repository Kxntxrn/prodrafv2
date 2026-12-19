import { useId, useState, type FormEvent } from 'react';
import { IconX } from './Icons';
import { ModalDialog } from './ModalDialog';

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

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    await onConfirm(inputLabel ? inputValue : undefined);
  };

  return (
    <ModalDialog
      open
      onClose={onCancel}
      ariaLabelledBy={titleId}
      maxWidth="420px"
      disableClose={loading}
    >
      <div className="modal-header">
        <h1 id={titleId} className="modal-title">
          {title}
        </h1>
        <button
          type="button"
          className="close-btn"
          aria-label="ปิด"
          disabled={loading}
          onClick={onCancel}
        >
          <IconX size={18} />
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
          <button
            type="button"
            className="btn-sm btn-edit"
            disabled={loading}
            autoFocus={danger && !inputLabel}
            onClick={onCancel}
          >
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
    </ModalDialog>
  );
}
