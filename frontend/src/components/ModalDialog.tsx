import { useEffect, useRef, type ReactNode } from 'react';

interface ModalDialogProps {
  open?: boolean;
  onClose: () => void;
  ariaLabelledBy?: string;
  ariaLabel?: string;
  maxWidth?: string;
  scrollable?: boolean;
  closeOnBackdrop?: boolean;
  disableClose?: boolean;
  children: ReactNode;
}

export function ModalDialog({
  open = true,
  onClose,
  ariaLabelledBy,
  ariaLabel,
  maxWidth,
  scrollable = false,
  closeOnBackdrop = true,
  disableClose = false,
  children,
}: ModalDialogProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const onCloseRef = useRef(onClose);
  const disableCloseRef = useRef(disableClose);

  useEffect(() => {
    onCloseRef.current = onClose;
  }, [onClose]);

  useEffect(() => {
    disableCloseRef.current = disableClose;
  }, [disableClose]);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    if (open) {
      if (!dialog.open) {
        dialog.showModal();
      }
    } else if (dialog.open) {
      dialog.close();
    }

    const handleCancel = (event: Event) => {
      if (disableCloseRef.current) {
        event.preventDefault();
      }
    };

    const handleClose = () => {
      onCloseRef.current();
    };

    dialog.addEventListener('cancel', handleCancel);
    dialog.addEventListener('close', handleClose);

    // Fallback light-dismiss for browsers lacking <dialog closedby="any">
    let removeBackdropFallback: (() => void) | undefined;
    if (closeOnBackdrop && !('closedBy' in HTMLDialogElement.prototype)) {
      let pressedOutside = false;
      const isOutside = (e: PointerEvent) => {
        const rect = dialog.getBoundingClientRect();
        return (
          e.clientX < rect.left ||
          e.clientX > rect.right ||
          e.clientY < rect.top ||
          e.clientY > rect.bottom
        );
      };
      const onPointerDown = (e: PointerEvent) => {
        pressedOutside = isOutside(e);
      };
      const onPointerUp = (e: PointerEvent) => {
        if (pressedOutside && isOutside(e) && !disableCloseRef.current && dialog.open) {
          dialog.close();
        }
        pressedOutside = false;
      };
      dialog.addEventListener('pointerdown', onPointerDown);
      dialog.addEventListener('pointerup', onPointerUp);
      removeBackdropFallback = () => {
        dialog.removeEventListener('pointerdown', onPointerDown);
        dialog.removeEventListener('pointerup', onPointerUp);
      };
    }

    return () => {
      dialog.removeEventListener('cancel', handleCancel);
      dialog.removeEventListener('close', handleClose);
      removeBackdropFallback?.();
      if (dialog.open) {
        dialog.close();
      }
    };
  }, [open, closeOnBackdrop]);

  const className = scrollable ? 'modal-dialog modal-dialog-scrollable' : 'modal-dialog';

  return (
    <dialog
      ref={dialogRef}
      className={className}
      closedby={closeOnBackdrop && !disableClose ? 'any' : 'closerequest'}
      aria-labelledby={ariaLabelledBy}
      aria-label={ariaLabel}
      style={maxWidth ? { maxWidth } : undefined}
    >
      {children}
    </dialog>
  );
}
