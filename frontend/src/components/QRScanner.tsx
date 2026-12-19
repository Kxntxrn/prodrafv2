import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react';
import jsQR from 'jsqr';
import { decodeQrContent } from '../lib/db';
import { IconCameraOff, IconScan, IconX } from './Icons';

export interface QRScanResult {
  itemId: string;
  unitId: string;
  serial: string;
}

interface QRScannerProps {
  onResult: (result: QRScanResult) => void;
  onClose: () => void;
}

const SCAN_INTERVAL_MS = 100;
const MAX_DECODE_DIMENSION = 640;

export function QRScanner({ onResult, onClose }: QRScannerProps) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const rafRef = useRef<number>(0);
  const lastScanRef = useRef<number>(0);
  const resolvedRef = useRef(false);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [manualInput, setManualInput] = useState('');
  const [manualError, setManualError] = useState<string | null>(null);

  const stopStream = useCallback(() => {
    cancelAnimationFrame(rafRef.current);
    streamRef.current?.getTracks().forEach((t) => t.stop());
    streamRef.current = null;
  }, []);

  const handleClose = useCallback(() => {
    stopStream();
    onClose();
  }, [onClose, stopStream]);

  const handleResult = useCallback(
    (result: QRScanResult) => {
      if (resolvedRef.current) return;
      resolvedRef.current = true;
      stopStream();
      onResult(result);
    },
    [onResult, stopStream],
  );

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') handleClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [handleClose]);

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
              handleResult(decoded);
              return;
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
  }, [handleResult]);

  const handleManualSubmit = (e: FormEvent) => {
    e.preventDefault();
    const decoded = decodeQrContent(manualInput);
    if (!decoded) {
      setManualError('รูปแบบลิงก์หรือรหัส QR ไม่ถูกต้อง');
      return;
    }
    setManualError(null);
    handleResult(decoded);
  };

  return (
    <div className="modal-overlay" role="dialog" aria-modal="true" aria-label="สแกน QR Code">
      <div className="modal-content" style={{ maxWidth: '420px' }}>
        <div className="modal-header">
          <h3 className="modal-title">
            <IconScan size={17} />
            <span>สแกน QR Code</span>
          </h3>
          <button type="button" className="close-btn" aria-label="ปิด" onClick={handleClose}>
            <IconX size={18} />
          </button>
        </div>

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
              style={{ width: '100%', borderRadius: '8px', display: 'block' }}
            />
            <canvas ref={canvasRef} style={{ display: 'none' }} />
            <div
              style={{
                textAlign: 'center',
                marginTop: '12px',
                color: 'var(--color-text-secondary)',
                fontSize: '13px',
              }}
            >
              จัดให้ QR Code อยู่กลางเฟรมเพื่อสแกนอัตโนมัติ
            </div>
          </div>
        )}

        <form
          onSubmit={handleManualSubmit}
          style={{
            marginTop: '16px',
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
              className="form-input"
              placeholder="วาง URL หรือ itemId::unitId::serial"
              value={manualInput}
              onChange={(e) => {
                setManualInput(e.target.value);
                if (manualError) setManualError(null);
              }}
            />
            <button type="submit" className="btn-sm btn-approve" style={{ whiteSpace: 'nowrap' }}>
              เปิดดู
            </button>
          </div>
          {manualError && (
            <p style={{ fontSize: '12px', color: 'var(--color-danger)', marginTop: '6px' }}>
              {manualError}
            </p>
          )}
        </form>
      </div>
    </div>
  );
}
