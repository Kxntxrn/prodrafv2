import { useEffect, useRef } from 'react';
import QRCode from 'qrcode';
import { encodeQrContent, type Unit } from '../lib/db';
import { escapeHtml } from '../utils/format';
import { IconPrinter } from './Icons';

interface QRCodeCardProps {
  unit: Unit;
  itemName: string;
}

export function QRCodeCard({ unit, itemName }: QRCodeCardProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    if (!canvasRef.current) return;
    QRCode.toCanvas(canvasRef.current, encodeQrContent(unit), {
      width: 180,
      margin: 2,
      color: { dark: '#000000', light: '#ffffff' },
    }).catch(console.error);
  }, [unit]);

  const handlePrint = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const dataUrl = canvas.toDataURL('image/png');
    const win = window.open('', '_blank');
    if (!win) return;
    win.document.write(`
      <html>
        <head>
          <title>QR Code - ${escapeHtml(unit.serial)}</title>
          <style>
            body {
              display: flex;
              flex-direction: column;
              align-items: center;
              justify-content: center;
              height: 100vh;
              margin: 0;
              font-family: 'IBM Plex Sans Thai', 'Sarabun', sans-serif;
              background: white;
            }
            img { width: 180px; height: 180px; display: block; }
            .serial { font-size: 16px; font-weight: 700; margin: 8px 0 4px; color: #09090b; }
            .item   { font-size: 13px; color: #52525b; margin: 2px 0; }
            .uid    { font-size: 10px; color: #6f6f78; margin-top: 4px; word-break: break-all; max-width: 200px; text-align: center; }
          </style>
        </head>
        <body>
          <img src="${dataUrl}" alt="QR Code" />
          <div class="serial">${escapeHtml(unit.serial)}</div>
          <div class="item">${escapeHtml(itemName)}</div>
          <div class="uid">ID: ${escapeHtml(unit._id)}</div>
        </body>
      </html>
    `);
    win.document.close();
    win.focus();
    win.print();
  };

  return (
    <div
      style={{
        display: 'inline-flex',
        flexDirection: 'column',
        alignItems: 'center',
        gap: '8px',
        padding: '16px',
        background: 'var(--bg-surface)',
        border: '1px solid var(--border-color)',
        borderRadius: '10px',
        boxShadow: 'var(--shadow-sm)',
      }}
    >
      <div style={{ background: '#ffffff', padding: '8px', borderRadius: '8px', lineHeight: 0 }}>
        <canvas ref={canvasRef} />
      </div>
      <span
        className="font-mono"
        style={{ fontSize: '13px', color: 'var(--color-text-primary)', fontWeight: 600 }}
      >
        {unit.serial}
      </span>
      <span style={{ fontSize: '11.5px', color: 'var(--color-text-secondary)' }}>{itemName}</span>
      <button
        type="button"
        className="btn-sm btn-edit"
        onClick={handlePrint}
        style={{ marginTop: '4px' }}
      >
        <IconPrinter size={14} />
        <span>พิมพ์ป้าย</span>
      </button>
    </div>
  );
}
