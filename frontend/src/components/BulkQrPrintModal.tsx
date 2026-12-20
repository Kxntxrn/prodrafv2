import { useId, useMemo, useState } from 'react';
import QRCode from 'qrcode';
import { encodeQrContent, listUnits, type Item } from '../lib/db';
import { escapeHtml, getCategoryLabel } from '../utils/format';
import { IconPrinter, IconSearch, IconX } from './Icons';
import { ModalDialog } from './ModalDialog';

interface BulkQrPrintModalProps {
  items: Item[];
  onClose: () => void;
  onToast: (message: string, type: 'success' | 'error' | 'warning') => void;
}

const FETCH_BATCH_SIZE = 8;

type LabelSizePreset = 'large' | 'medium' | 'compact';

const LABEL_PRESETS: Record<
  LabelSizePreset,
  {
    label: string;
    cols: number;
    qrPx: number;
    padding: string;
    gap: string;
    serialSize: string;
    itemSize: string;
    locSize: string;
  }
> = {
  large: {
    label: 'ใหญ่ (3 คอลัมน์)',
    cols: 3,
    qrPx: 132,
    padding: '12px 8px',
    gap: '10px',
    serialSize: '12px',
    itemSize: '11px',
    locSize: '10px',
  },
  medium: {
    label: 'กลาง (4 คอลัมน์)',
    cols: 4,
    qrPx: 96,
    padding: '8px 6px',
    gap: '8px',
    serialSize: '10.5px',
    itemSize: '9.5px',
    locSize: '8.5px',
  },
  compact: {
    label: 'จิ๋ว (5 คอลัมน์)',
    cols: 5,
    qrPx: 72,
    padding: '6px 4px',
    gap: '6px',
    serialSize: '9px',
    itemSize: '8.5px',
    locSize: '8px',
  },
};

export function BulkQrPrintModal({ items, onClose, onToast }: BulkQrPrintModalProps) {
  const titleId = useId();
  const [search, setSearch] = useState('');
  const [selectedLocation, setSelectedLocation] = useState('all');
  const [selectedCategory, setSelectedCategory] = useState('all');
  const [labelSize, setLabelSize] = useState<LabelSizePreset>('large');
  const [selectedIds, setSelectedIds] = useState<Set<string>>(() => new Set());
  const [printing, setPrinting] = useState(false);
  const [progress, setProgress] = useState<{ done: number; total: number } | null>(null);

  const locations = useMemo(
    () =>
      Array.from(new Set(items.map((item) => item.location?.trim() || '').filter(Boolean))).sort(
        (a, b) => a.localeCompare(b, 'th'),
      ),
    [items],
  );

  const categories = useMemo(
    () => Array.from(new Set(items.map((item) => item.category))),
    [items],
  );

  const filteredItems = useMemo(() => {
    const q = search.trim().toLowerCase();
    return items.filter((item) => {
      if (selectedLocation !== 'all' && (item.location?.trim() || '') !== selectedLocation) {
        return false;
      }
      if (selectedCategory !== 'all' && item.category !== selectedCategory) return false;
      if (!q) return true;
      return (
        item.name.toLowerCase().includes(q) ||
        (item.location && item.location.toLowerCase().includes(q)) ||
        getCategoryLabel(item.category).toLowerCase().includes(q)
      );
    });
  }, [items, search, selectedLocation, selectedCategory]);

  const selectedItems = useMemo(
    () => items.filter((item) => selectedIds.has(item._id)),
    [items, selectedIds],
  );

  const estimatedLabels = useMemo(
    () => selectedItems.reduce((sum, item) => sum + Math.max(0, item.totalQuantity), 0),
    [selectedItems],
  );

  const toggleItem = (id: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const selectAllVisible = () => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      filteredItems.forEach((item) => next.add(item._id));
      return next;
    });
  };

  const clearSelection = () => {
    setSelectedIds(new Set());
  };

  const handlePrintSelected = async () => {
    if (selectedItems.length === 0) {
      onToast('กรุณาเลือกอุปกรณ์อย่างน้อย 1 รายการ', 'warning');
      return;
    }

    // Open synchronously on click so mobile/desktop popup blockers allow it.
    const win = window.open('', '_blank');
    if (!win) {
      onToast('กรุณาอนุญาตป๊อปอัปเพื่อพิมพ์ป้าย QR', 'warning');
      return;
    }

    win.document.write(
      `<html><head><title>กำลังเตรียมป้าย QR...</title></head><body style="font-family:'IBM Plex Sans Thai',sans-serif;padding:40px;text-align:center;color:#475569;">กำลังสร้างป้าย QR Code สำหรับกระดาษ A4...</body></html>`,
    );

    setPrinting(true);
    setProgress({ done: 0, total: selectedItems.length });

    try {
      const cards: string[] = [];
      let done = 0;

      for (let i = 0; i < selectedItems.length; i += FETCH_BATCH_SIZE) {
        const chunk = selectedItems.slice(i, i + FETCH_BATCH_SIZE);
        const unitGroups = await Promise.all(
          chunk.map(async (item) => ({
            item,
            units: await listUnits(item._id),
          })),
        );

        for (const { item, units } of unitGroups) {
          for (const unit of units) {
            const dataUrl = await QRCode.toDataURL(encodeQrContent(unit), {
              width: 160,
              margin: 1,
              color: { dark: '#000000', light: '#ffffff' },
            });
            const locText = unit.location || item.location || '';
            cards.push(`
              <div class="label">
                <img src="${dataUrl}" alt="${escapeHtml(unit.serial)}" />
                <div class="serial">${escapeHtml(unit.serial)}</div>
                <div class="item">${escapeHtml(item.name)}</div>
                ${locText ? `<div class="loc">${escapeHtml(locText)}</div>` : ''}
              </div>
            `);
          }
          done += 1;
        }
        setProgress({ done, total: selectedItems.length });
      }

      if (cards.length === 0) {
        win.close();
        onToast('รายการที่เลือกยังไม่มี QR Code รายชิ้น (กรุณาสร้าง Units ก่อน)', 'warning');
        return;
      }

      win.document.open();
      const preset = LABEL_PRESETS[labelSize];
      win.document.write(`
        <html>
          <head>
            <title>QR Labels A4 (${cards.length} ป้าย · ${preset.cols} คอลัมน์)</title>
            <style>
              @page { size: A4; margin: 10mm; }
              body {
                margin: 0;
                font-family: 'IBM Plex Sans Thai', 'Sarabun', sans-serif;
                background: #fff;
                color: #0f172a;
              }
              .grid {
                display: grid;
                grid-template-columns: repeat(${preset.cols}, 1fr);
                gap: ${preset.gap};
              }
              .label {
                border: 1px dashed #cbd5e1;
                border-radius: 8px;
                padding: ${preset.padding};
                display: flex;
                flex-direction: column;
                align-items: center;
                text-align: center;
                break-inside: avoid;
                page-break-inside: avoid;
              }
              img {
                width: ${preset.qrPx}px;
                height: ${preset.qrPx}px;
                display: block;
              }
              .serial {
                font-size: ${preset.serialSize};
                font-weight: 700;
                margin-top: 5px;
                color: #0f172a;
                font-family: 'Source Code Pro', monospace;
                word-break: break-all;
              }
              .item {
                font-size: ${preset.itemSize};
                color: #334155;
                margin-top: 2px;
              }
              .loc {
                font-size: ${preset.locSize};
                color: #64748b;
                margin-top: 1px;
              }
            </style>
          </head>
          <body>
            <div class="grid">${cards.join('')}</div>
            <script>window.onload = () => { window.focus(); window.print(); };</script>
          </body>
        </html>
      `);
      win.document.close();
      onToast(`สร้างป้าย QR A4 จำนวน ${cards.length} ป้ายเรียบร้อย`, 'success');
    } catch (err) {
      win.close();
      onToast(err instanceof Error ? err.message : 'สร้างหน้าพิมพ์ QR รวมไม่สำเร็จ', 'error');
    } finally {
      setPrinting(false);
      setProgress(null);
    }
  };

  return (
    <ModalDialog
      open
      onClose={onClose}
      ariaLabelledBy={titleId}
      maxWidth="720px"
      scrollable
      disableClose={printing}
    >
      <div className="modal-header">
        <h1 id={titleId} className="modal-title">
          <IconPrinter size={18} />
          <span>พิมพ์ป้าย QR รวม (A4 — {LABEL_PRESETS[labelSize].cols} คอลัมน์)</span>
        </h1>
        <button
          type="button"
          className="close-btn"
          aria-label="ปิด"
          disabled={printing}
          onClick={onClose}
        >
          <IconX size={18} />
        </button>
      </div>

      <div className="bulk-print-filters">
        <div className="search-input-wrap" style={{ flex: 1, width: 'auto' }}>
          <span className="search-input-icon" aria-hidden="true">
            <IconSearch size={15} />
          </span>
          <input
            type="search"
            className="search-input"
            style={{ paddingRight: '14px' }}
            placeholder="ค้นหาชื่ออุปกรณ์หรือสถานที่..."
            value={search}
            disabled={printing}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>

        <select
          className="form-input bulk-filter-select"
          aria-label="กรองตามสถานที่"
          value={selectedLocation}
          disabled={printing}
          onChange={(e) => setSelectedLocation(e.target.value)}
        >
          <option value="all">ทุกสถานที่ ({items.length})</option>
          {locations.map((loc) => (
            <option key={loc} value={loc}>
              {loc}
            </option>
          ))}
        </select>

        <select
          className="form-input bulk-filter-select"
          aria-label="กรองตามหมวดหมู่"
          value={selectedCategory}
          disabled={printing}
          onChange={(e) => setSelectedCategory(e.target.value)}
        >
          <option value="all">ทุกหมวด</option>
          {categories.map((cat) => (
            <option key={cat} value={cat}>
              {getCategoryLabel(cat)}
            </option>
          ))}
        </select>
      </div>

      <div className="bulk-print-actions-bar">
        <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
          <button
            type="button"
            className="btn-sm btn-edit"
            disabled={printing || filteredItems.length === 0}
            onClick={selectAllVisible}
          >
            เลือกทั้งหมดที่แสดง ({filteredItems.length})
          </button>
          {selectedIds.size > 0 && (
            <button
              type="button"
              className="btn-sm btn-reject"
              disabled={printing}
              onClick={clearSelection}
            >
              ยกเลิกที่เลือก
            </button>
          )}
        </div>

        <span className="bulk-print-summary font-mono">
          เลือก {selectedItems.length} รายการ · ~{estimatedLabels} ป้าย
        </span>
      </div>

      <div className="label-size-group" role="group" aria-label="ขนาดสติกเกอร์ QR">
        <span className="label-size-caption">ขนาดป้าย:</span>
        {(Object.keys(LABEL_PRESETS) as LabelSizePreset[]).map((key) => (
          <button
            key={key}
            type="button"
            className={`filter-chip ${labelSize === key ? 'active' : ''}`}
            disabled={printing}
            onClick={() => setLabelSize(key)}
          >
            {LABEL_PRESETS[key].label}
          </button>
        ))}
      </div>

      <div className="bulk-print-list">
        {filteredItems.length === 0 ? (
          <div style={{ padding: '28px', textAlign: 'center', color: 'var(--color-text-muted)' }}>
            ไม่พบอุปกรณ์ตามตัวกรองที่เลือก
          </div>
        ) : (
          filteredItems.map((item) => {
            const checked = selectedIds.has(item._id);
            return (
              <label key={item._id} className={`bulk-print-row ${checked ? 'checked' : ''}`}>
                <input
                  type="checkbox"
                  checked={checked}
                  disabled={printing}
                  onChange={() => toggleItem(item._id)}
                />
                <div className="bulk-print-row-main">
                  <div className="bulk-print-row-name">{item.name}</div>
                  <div className="bulk-print-row-meta">
                    {getCategoryLabel(item.category)}
                    {item.location ? ` · ${item.location}` : ''}
                  </div>
                </div>
                <span className="item-category-badge font-mono">
                  {item.totalQuantity} {item.unit}
                </span>
              </label>
            );
          })
        )}
      </div>

      <div className="flex-end" style={{ marginTop: '16px', alignItems: 'center', gap: '10px' }}>
        {progress && (
          <span
            className="font-mono"
            style={{ fontSize: '12px', color: 'var(--color-text-secondary)', marginRight: 'auto' }}
          >
            กำลังเตรียมป้าย QR... {progress.done} / {progress.total}
          </span>
        )}
        <button type="button" className="btn-sm btn-edit" disabled={printing} onClick={onClose}>
          ปิด
        </button>
        <button
          type="button"
          className="form-submit-btn"
          style={{ width: 'auto', padding: '10px 22px' }}
          disabled={printing || selectedItems.length === 0}
          onClick={handlePrintSelected}
        >
          <IconPrinter size={16} />
          <span>
            {printing ? 'กำลังสร้างหน้าพิมพ์...' : `พิมพ์ป้าย A4 (${selectedItems.length})`}
          </span>
        </button>
      </div>
    </ModalDialog>
  );
}
