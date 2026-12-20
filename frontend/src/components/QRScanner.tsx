import { useCallback, useEffect, useId, useRef, useState, type FormEvent } from 'react';
import jsQR from 'jsqr';
import { decodeQrContent } from '../lib/db';
import {
  IconCameraOff,
  IconCheckCircle,
  IconAlertCircle,
  IconScan,
  IconShoppingCart,
  IconX,
} from './Icons';
import { ModalDialog } from './ModalDialog';

export interface QRScanResult {
  itemId: string;
  unitId: string;
  serial: string;
}

export interface ContinuousScanConfig {
  label: string;
  hint: string;
  buttonLabel?: string;
  onScan: (result: QRScanResult) => Promise<{ ok: boolean; message: string }>;
}

interface QRScannerProps {
  onResult: (result: QRScanResult) => void;
  onClose: () => void;
  onAddToCart?: (result: QRScanResult) => Promise<{ ok: boolean; message: string }>;
  onQuickReturn?: (result: QRScanResult) => Promise<{ ok: boolean; message: string }>;
  continuousAction?: ContinuousScanConfig;
  cartCount?: number;
  onOpenCart?: () => void;
}

const SCAN_INTERVAL_MS = 100;
const MAX_DECODE_DIMENSION = 640;
const CART_SCAN_COOLDOWN_MS = 1600;

export function QRScanner({
  onResult,
  onClose,
  onAddToCart,
  onQuickReturn,
  continuousAction,
  cartCount = 0,
  onOpenCart,
}: QRScannerProps) {
  const titleId = useId();
  const videoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const rafRef = useRef<number>(0);
  const lastScanRef = useRef<number>(0);
  const resolvedRef = useRef(false);
  const initialMode: 'open' | 'cart' | 'return' | 'custom' = continuousAction ? 'custom' : 'open';
  const modeRef = useRef<'open' | 'cart' | 'return' | 'custom'>(initialMode);
  const cartBusyRef = useRef(false);
  const lastCartScanRef = useRef<{ key: string; at: number } | null>(null);
  const onAddToCartRef = useRef(onAddToCart);
  const onQuickReturnRef = useRef(onQuickReturn);
  const continuousActionRef = useRef(continuousAction);

  const [mode, setMode] = useState<'open' | 'cart' | 'return' | 'custom'>(initialMode);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [manualInput, setManualInput] = useState('');
  const [manualError, setManualError] = useState<string | null>(null);
  const [scanFeedback, setScanFeedback] = useState<{ ok: boolean; message: string } | null>(null);
  const [returnedCount, setReturnedCount] = useState(0);
  const [customScanCount, setCustomScanCount] = useState(0);

  useEffect(() => {
    modeRef.current = mode;
  }, [mode]);

  useEffect(() => {
    onAddToCartRef.current = onAddToCart;
  }, [onAddToCart]);

  useEffect(() => {
    onQuickReturnRef.current = onQuickReturn;
  }, [onQuickReturn]);

  useEffect(() => {
    continuousActionRef.current = continuousAction;
  }, [continuousAction]);

  const stopStream = useCallback(() => {
    cancelAnimationFrame(rafRef.current);
    streamRef.current?.getTracks().forEach((t) => t.stop());
    streamRef.current = null;
  }, []);

  const handleClose = useCallback(() => {
    stopStream();
    onClose();
  }, [onClose, stopStream]);

  const handleDecoded = useCallback(
    async (decoded: QRScanResult) => {
      const currentMode = modeRef.current;
      const continuousHandler =
        currentMode === 'cart'
          ? onAddToCartRef.current
          : currentMode === 'return'
            ? onQuickReturnRef.current
            : currentMode === 'custom'
              ? continuousActionRef.current?.onScan
              : undefined;

      if (continuousHandler) {
        const key = `${decoded.itemId}::${decoded.unitId}`;
        const now = Date.now();
        if (
          cartBusyRef.current ||
          (lastCartScanRef.current &&
            lastCartScanRef.current.key === key &&
            now - lastCartScanRef.current.at < CART_SCAN_COOLDOWN_MS)
        ) {
          return;
        }
        cartBusyRef.current = true;
        lastCartScanRef.current = { key, at: now };
        try {
          const res = await continuousHandler(decoded);
          setScanFeedback(res);
          if (res.ok && currentMode === 'return') {
            setReturnedCount((c) => c + 1);
          } else if (res.ok && currentMode === 'custom') {
            setCustomScanCount((c) => c + 1);
          }
          if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
            navigator.vibrate(res.ok ? 40 : [20, 40, 20]);
          }
        } finally {
          cartBusyRef.current = false;
        }
        return;
      }

      if (resolvedRef.current) return;
      resolvedRef.current = true;
      stopStream();
      onResult(decoded);
    },
    [onResult, stopStream],
  );

  useEffect(() => {
    let active = true;

    function scanFrame(timestamp: number) {
      if (!active || resolvedRef.current) return;
      const video = videoRef.current;
      const canvas = canvasRef.current;
      if (!video || !canvas || video.readyState < video.HAVE_ENOUGH_DATA) {
        rafRef.current = requestAnimationFrame(scanFrame);
        return;
      }
      if (timestamp - lastScanRef.current >= SCAN_INTERVAL_MS) {
        lastScanRef.current = timestamp;
        const srcW = video.videoWidth;
        const srcH = video.videoHeight;
        const scale = Math.min(1, MAX_DECODE_DIMENSION / Math.max(srcW, srcH));
        canvas.width = Math.max(1, Math.round(srcW * scale));
        canvas.height = Math.max(1, Math.round(srcH * scale));
        const ctx = canvas.getContext('2d');
        if (ctx) {
          ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
          const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);
          const code = jsQR(imageData.data, imageData.width, imageData.height);
          if (code?.data) {
            const decoded = decodeQrContent(code.data);
            if (decoded) {
              void handleDecoded(decoded);
              if (modeRef.current === 'open') return;
            }
          }
        }
      }
      rafRef.current = requestAnimationFrame(scanFrame);
    }

    async function startCamera() {
      if (!navigator.mediaDevices?.getUserMedia) {
        if (active) setCameraError('เบราว์เซอร์นี้ไม่รองรับการเปิดกล้อง กรุณากรอกรหัส QR ด้านล่าง');
        return;
      }
      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: 'environment' },
        });
        if (!active) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        streamRef.current = stream;
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          videoRef.current.play().catch(() => {});
        }
        rafRef.current = requestAnimationFrame(scanFrame);
      } catch {
        if (active) {
          setCameraError('ไม่สามารถเข้าถึงกล้องได้ กรุณาอนุญาตการใช้งานกล้องหรือกรอกรหัสด้านล่าง');
        }
      }
    }

    startCamera();

    return () => {
      active = false;
      cancelAnimationFrame(rafRef.current);
      streamRef.current?.getTracks().forEach((t) => t.stop());
    };
  }, [handleDecoded]);

  const handleManualSubmit = (e: FormEvent) => {
    e.preventDefault();
    const decoded = decodeQrContent(manualInput);
    if (!decoded) {
      setManualError('รูปแบบลิงก์หรือรหัส QR ไม่ถูกต้อง');
      return;
    }
    setManualError(null);
    if (mode !== 'open') setManualInput('');
    void handleDecoded(decoded);
  };

  const isContinuousMode = mode !== 'open';

  return (
    <ModalDialog open onClose={handleClose} ariaLabelledBy={titleId} maxWidth="430px">
      <div className="modal-header">
        <h1 id={titleId} className="modal-title">
          <IconScan size={17} />
          <span>{continuousAction ? continuousAction.label : 'สแกน QR Code'}</span>
        </h1>
        <button type="button" className="close-btn" aria-label="ปิด" onClick={handleClose}>
          <IconX size={18} />
        </button>
      </div>

      {!continuousAction && (onAddToCart || onQuickReturn) && (
        <div className="scanner-mode-tabs" role="tablist" aria-label="โหมดการสแกน">
          <button
            type="button"
            role="tab"
            aria-selected={mode === 'open'}
            className={`scanner-mode-tab ${mode === 'open' ? 'active' : ''}`}
            onClick={() => {
              setMode('open');
              setScanFeedback(null);
            }}
          >
            {onQuickReturn ? 'ตรวจสอบ / ผูกใบยืม' : 'เปิดดูอุปกรณ์'}
          </button>
          {onAddToCart && (
            <button
              type="button"
              role="tab"
              aria-selected={mode === 'cart'}
              className={`scanner-mode-tab ${mode === 'cart' ? 'active' : ''}`}
              onClick={() => {
                setMode('cart');
                lastCartScanRef.current = null;
              }}
            >
              <IconShoppingCart size={14} />
              <span>สแกนใส่ตะกร้า</span>
            </button>
          )}
          {onQuickReturn && (
            <button
              type="button"
              role="tab"
              aria-selected={mode === 'return'}
              className={`scanner-mode-tab ${mode === 'return' ? 'active' : ''}`}
              onClick={() => {
                setMode('return');
                setScanFeedback(null);
                lastCartScanRef.current = null;
              }}
            >
              <IconCheckCircle size={14} />
              <span>สแกนรับคืนต่อเนื่อง</span>
            </button>
          )}
        </div>
      )}

      {cameraError ? (
        <div
          style={{
            padding: '20px',
            textAlign: 'center',
            color: 'var(--color-danger)',
          }}
        >
          <div style={{ marginBottom: '10px', display: 'flex', justifyContent: 'center' }}>
            <IconCameraOff size={32} />
          </div>
          <p style={{ fontSize: '14px' }}>{cameraError}</p>
        </div>
      ) : (
        <div style={{ position: 'relative' }}>
          <video
            ref={videoRef}
            muted
            playsInline
            style={{ width: '100%', borderRadius: '14px', display: 'block', background: '#0f172a' }}
          />
          <canvas ref={canvasRef} style={{ display: 'none' }} />
          <div
            style={{
              textAlign: 'center',
              marginTop: '10px',
              color: 'var(--color-text-secondary)',
              fontSize: '13px',
            }}
          >
            {mode === 'cart'
              ? 'ยิงสแกนหลายชิ้นต่อเนื่องได้ทันที ระบบจะสะสมลงตะกร้าให้'
              : mode === 'return'
                ? 'สแกน QR ไล่ทีละชิ้นเพื่อรับคืนเข้าสต็อกทันที'
                : mode === 'custom' && continuousAction
                  ? continuousAction.hint
                  : 'จัดให้ QR Code อยู่กลางเฟรมเพื่อสแกนอัตโนมัติ'}
          </div>
        </div>
      )}

      {mode === 'return' && returnedCount > 0 && (
        <div className="scanner-count-pill font-mono">รับคืนแล้ว {returnedCount} ชิ้นในรอบนี้</div>
      )}

      {mode === 'custom' && customScanCount > 0 && (
        <div className="scanner-count-pill font-mono">
          สแกนสำเร็จ {customScanCount} ชิ้นในรอบนี้
        </div>
      )}

      {isContinuousMode && scanFeedback && (
        <div className={`scanner-feedback ${scanFeedback.ok ? 'ok' : 'warn'}`} role="status">
          {scanFeedback.ok ? <IconCheckCircle size={16} /> : <IconAlertCircle size={16} />}
          <span>{scanFeedback.message}</span>
        </div>
      )}

      <form
        onSubmit={handleManualSubmit}
        style={{
          marginTop: '14px',
          paddingTop: '14px',
          borderTop: '1px solid var(--border-color)',
        }}
      >
        <label className="form-label" htmlFor="manual-qr-input">
          หรือวางลิงก์ / กรอกรหัส QR ด้วยตนเอง
        </label>
        <div style={{ display: 'flex', gap: '8px' }}>
          <input
            id="manual-qr-input"
            type="text"
            className="form-input font-mono"
            placeholder="วาง URL หรือ itemId::unitId::serial"
            value={manualInput}
            onChange={(e) => {
              setManualInput(e.target.value);
              if (manualError) setManualError(null);
            }}
          />
          <button type="submit" className="btn-sm btn-approve" style={{ whiteSpace: 'nowrap' }}>
            {mode === 'cart'
              ? 'เพิ่มลงตะกร้า'
              : mode === 'return'
                ? 'รับคืน'
                : mode === 'custom'
                  ? (continuousAction?.buttonLabel ?? 'บันทึก')
                  : 'เปิดดู'}
          </button>
        </div>
        {manualError && (
          <p style={{ fontSize: '12px', color: 'var(--color-danger)', marginTop: '6px' }}>
            {manualError}
          </p>
        )}
      </form>

      {mode === 'cart' && onOpenCart && (
        <div style={{ marginTop: '14px' }}>
          <button
            type="button"
            className="form-submit-btn"
            onClick={() => {
              stopStream();
              onOpenCart();
            }}
          >
            <IconShoppingCart size={16} />
            <span>เปิดตะกร้า ({cartCount} ชิ้น)</span>
          </button>
        </div>
      )}
    </ModalDialog>
  );
}
