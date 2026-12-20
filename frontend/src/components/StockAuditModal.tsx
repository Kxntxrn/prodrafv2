import { lazy, Suspense, useCallback, useId, useMemo, useState, type FormEvent } from 'react';
import { listUnits, type Item } from '../lib/db';
import { computeAuditSummary, type AuditUnitRow, type UnexpectedAuditScan } from '../utils/audit';
import { downloadCsv, getCategoryLabel } from '../utils/format';
import { IconCheck, IconClipboardCheck, IconDownload, IconScan, IconX } from './Icons';
import { ModalDialog } from './ModalDialog';
import type { QRScanResult } from './QRScanner';

const QRScanner = lazy(() => import('./QRScanner').then((m) => ({ default: m.QRScanner })));

interface StockAuditModalProps {
  items: Item[];
  onClose: () => void;
  onToast: (message: string, type: 'success' | 'error' | 'warning') => void;
}

const FETCH_BATCH_SIZE = 8;

const STATUS_TH: Record<AuditUnitRow['expectedStatus'], string> = {
  available: 'ว่าง',
  borrowed: 'ถูกยืม',
  maintenance: 'ซ่อมบำรุง',
  lost: 'สูญหาย',
};

export function StockAuditModal({ items, onClose, onToast }: StockAuditModalProps) {
  const titleId = useId();
  const [selectedLocation, setSelectedLocation] = useState('all');
  const [selectedCategory, setSelectedCategory] = useState('all');
  const [loadingUnits, setLoadingUnits] = useState(false);
  const [progress, setProgress] = useState<{ done: number; total: number } | null>(null);
  const [auditUnits, setAuditUnits] = useState<AuditUnitRow[] | null>(null);
  const [scannedUnitIds, setScannedUnitIds] = useState<Set<string>>(() => new Set());
  const [unexpectedScans, setUnexpectedScans] = useState<UnexpectedAuditScan[]>([]);
  const [filterTab, setFilterTab] = useState<'missing' | 'found' | 'other' | 'all'>('missing');
  const [manualSerial, setManualSerial] = useState('');
  const [showScanner, setShowScanner] = useState(false);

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

  const scopedItems = useMemo(
    () =>
      items.filter((item) => {
        if (selectedLocation !== 'all' && (item.location?.trim() || '') !== selectedLocation) {
          return false;
        }
        if (selectedCategory !== 'all' && item.category !== selectedCategory) return false;
        return true;
      }),
    [items, selectedLocation, selectedCategory],
  );

  const startAudit = async () => {
    if (scopedItems.length === 0) {
      onToast('ไม่พบรายการอุปกรณ์ในขอบเขตที่เลือก', 'warning');
      return;
    }
    setLoadingUnits(true);
    setProgress({ done: 0, total: scopedItems.length });
    try {
      const collected: AuditUnitRow[] = [];
      let done = 0;
      for (let i = 0; i < scopedItems.length; i += FETCH_BATCH_SIZE) {
        const chunk = scopedItems.slice(i, i + FETCH_BATCH_SIZE);
        const groups = await Promise.all(
          chunk.map(async (item) => ({
            item,
            units: await listUnits(item._id),
          })),
        );
        for (const { item, units } of groups) {
          for (const unit of units) {
            collected.push({
              itemId: item._id,
              itemName: item.name,
              location: unit.location || item.location || '-',
              unitId: unit._id,
              serial: unit.serial,
              expectedStatus: unit.status,
            });
          }
          done += 1;
        }
        setProgress({ done, total: scopedItems.length });
      }
      setAuditUnits(collected);
      setScannedUnitIds(new Set());
      setUnexpectedScans([]);
      setFilterTab('missing');
      onToast(`เริ่มตรวจนับสต็อกทั้งหมด ${collected.length} ชิ้น`, 'success');
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'โหลดข้อมูล Units ไม่สำเร็จ', 'error');
    } finally {
      setLoadingUnits(false);
      setProgress(null);
    }
  };

  const summary = useMemo(
    () => (auditUnits ? computeAuditSummary(auditUnits, scannedUnitIds, unexpectedScans) : null),
    [auditUnits, scannedUnitIds, unexpectedScans],
  );

  const registerScan = useCallback(
    (payload: {
      unitId?: string;
      itemId?: string;
      serial?: string;
    }): {
      ok: boolean;
      message: string;
    } => {
      if (!auditUnits) return { ok: false, message: 'ยังไม่ได้เริ่มตรวจนับ' };
      const serialLower = payload.serial?.trim().toLowerCase() ?? '';
      const matched = auditUnits.find(
        (u) =>
          (payload.unitId && u.unitId === payload.unitId) ||
          (serialLower && u.serial.toLowerCase() === serialLower),
      );
      if (!matched) {
        const fallbackSerial = payload.serial || payload.unitId || 'UNKNOWN';
        setUnexpectedScans((prev) =>
          prev.some((x) => x.unitId === (payload.unitId || fallbackSerial))
            ? prev
            : [
                ...prev,
                {
                  itemId: payload.itemId || '',
                  unitId: payload.unitId || fallbackSerial,
                  serial: fallbackSerial,
                },
              ],
        );
        return { ok: false, message: `พบรหัสนอกรายการตรวจนับ: ${fallbackSerial}` };
      }

      if (scannedUnitIds.has(matched.unitId)) {
        return { ok: true, message: `สแกนซ้ำ: ${matched.itemName} [${matched.serial}]` };
      }

      setScannedUnitIds((prev) => {
        const next = new Set(prev);
        next.add(matched.unitId);
        return next;
      });
      return { ok: true, message: `พบแล้ว: ${matched.itemName} [${matched.serial}]` };
    },
    [auditUnits, scannedUnitIds],
  );

  const handleManualCheck = (e: FormEvent) => {
    e.preventDefault();
    const raw = manualSerial.trim();
    if (!raw) return;
    const res = registerScan({ serial: raw });
    onToast(res.message, res.ok ? 'success' : 'warning');
    setManualSerial('');
  };

  const toggleUnitChecked = (unitId: string) => {
    setScannedUnitIds((prev) => {
      const next = new Set(prev);
      if (next.has(unitId)) next.delete(unitId);
      else next.add(unitId);
      return next;
    });
  };

  const visibleRows = useMemo(() => {
    if (!summary || !auditUnits) return [];
    if (filterTab === 'missing') return summary.missing;
    if (filterTab === 'found') return summary.found;
    if (filterTab === 'other') return [...summary.borrowed, ...summary.maintenance];
    return auditUnits;
  }, [summary, auditUnits, filterTab]);

  const handleExportAuditCsv = () => {
    if (!auditUnits || !summary) return;
    const rows = auditUnits.map((u) => {
      const found = scannedUnitIds.has(u.unitId);
      const result = found
        ? 'พบแล้ว'
        : u.expectedStatus === 'borrowed'
          ? 'ถูกยืมอยู่'
          : u.expectedStatus === 'maintenance'
            ? 'ซ่อมบำรุง'
            : 'ยังไม่พบ';
      return [u.serial, u.itemName, u.location, STATUS_TH[u.expectedStatus], result];
    });
    for (const extra of unexpectedScans) {
      rows.push([extra.serial, 'นอกขอบเขตตรวจนับ', '-', '-', 'พบเกินรายการ']);
    }
    const stamp = new Date().toISOString().slice(0, 10);
    downloadCsv(
      `qrdiwa-stock-audit-${stamp}.csv`,
      ['Serial', 'ชื่ออุปกรณ์', 'สถานที่', 'สถานะในระบบ', 'ผลการตรวจนับ'],
      rows,
    );
    onToast(`ส่งออกรายงานตรวจนับ (${rows.length} รายการ) แล้ว`, 'success');
  };

  return (
    <>
      <ModalDialog
        open
        onClose={onClose}
        ariaLabelledBy={titleId}
        maxWidth="760px"
        scrollable
        disableClose={loadingUnits}
      >
        <div className="modal-header">
          <h1 id={titleId} className="modal-title">
            <IconClipboardCheck size={18} />
            <span>ตรวจนับสต็อกด้วย QR Code</span>
          </h1>
          <button
            type="button"
            className="close-btn"
            aria-label="ปิด"
            disabled={loadingUnits}
            onClick={onClose}
          >
            <IconX size={18} />
          </button>
        </div>

        {!auditUnits ? (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
            <p style={{ fontSize: '13.5px', color: 'var(--color-text-secondary)' }}>
              เลือกสถานที่หรือหมวดหมู่ที่ต้องการเดินตรวจนับ ระบบจะโหลดรายการ QR Code
              ทั้งหมดเพื่อเทียบกับของที่สแกนเจอจริง
            </p>
            <div className="bulk-print-filters">
              <select
                className="form-input bulk-filter-select"
                aria-label="เลือกสถานที่ตรวจนับ"
                value={selectedLocation}
                disabled={loadingUnits}
                onChange={(e) => setSelectedLocation(e.target.value)}
              >
                <option value="all">ทุกสถานที่ ({items.length} รายการ)</option>
                {locations.map((loc) => (
                  <option key={loc} value={loc}>
                    {loc}
                  </option>
                ))}
              </select>

              <select
                className="form-input bulk-filter-select"
                aria-label="เลือกหมวดหมู่ตรวจนับ"
                value={selectedCategory}
                disabled={loadingUnits}
                onChange={(e) => setSelectedCategory(e.target.value)}
              >
                <option value="all">ทุกหมวดหมู่</option>
                {categories.map((cat) => (
                  <option key={cat} value={cat}>
                    {getCategoryLabel(cat)}
                  </option>
                ))}
              </select>
            </div>

            <div className="flex-end" style={{ alignItems: 'center', gap: '10px' }}>
              {progress && (
                <span
                  className="font-mono"
                  style={{
                    fontSize: '12px',
                    color: 'var(--color-text-secondary)',
                    marginRight: 'auto',
                  }}
                >
                  กำลังโหลด Units... {progress.done} / {progress.total}
                </span>
              )}
              <button
                type="button"
                className="btn-sm btn-edit"
                disabled={loadingUnits}
                onClick={onClose}
              >
                ปิด
              </button>
              <button
                type="button"
                className="form-submit-btn"
                style={{ width: 'auto', padding: '10px 22px' }}
                disabled={loadingUnits || scopedItems.length === 0}
                onClick={() => void startAudit()}
              >
                <IconClipboardCheck size={16} />
                <span>
                  {loadingUnits
                    ? 'กำลังเตรียมรายการ...'
                    : `เริ่มตรวจนับ (${scopedItems.length} รายการ)`}
                </span>
              </button>
            </div>
          </div>
        ) : (
          summary && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
              <div className="audit-summary-grid">
                <div className="audit-stat-chip">
                  <span>ทั้งหมด</span>
                  <strong className="font-mono">{summary.total}</strong>
                </div>
                <div className="audit-stat-chip ok">
                  <span>พบแล้ว</span>
                  <strong className="font-mono">{summary.found.length}</strong>
                </div>
                <div className="audit-stat-chip warn">
                  <span>ถูกยืม / ซ่อม</span>
                  <strong className="font-mono">
                    {summary.borrowed.length + summary.maintenance.length}
                  </strong>
                </div>
                <div className="audit-stat-chip danger">
                  <span>ยังไม่พบ</span>
                  <strong className="font-mono">{summary.missing.length}</strong>
                </div>
              </div>

              <div className="audit-action-row">
                <button
                  type="button"
                  className="form-submit-btn"
                  style={{ width: 'auto', padding: '9px 18px' }}
                  onClick={() => setShowScanner(true)}
                >
                  <IconScan size={16} />
                  <span>เปิดกล้องสแกนตรวจนับ</span>
                </button>
                <form onSubmit={handleManualCheck} className="audit-manual-form">
                  <input
                    type="text"
                    className="form-input font-mono"
                    placeholder="กรอก Serial เพื่อติ๊กพบ..."
                    value={manualSerial}
                    onChange={(e) => setManualSerial(e.target.value)}
                  />
                  <button type="submit" className="btn-sm btn-approve">
                    ตรวจพบ
                  </button>
                </form>
              </div>

              <div className="filter-chips" style={{ marginBottom: 0 }}>
                <button
                  type="button"
                  className={`filter-chip ${filterTab === 'missing' ? 'active' : ''}`}
                  onClick={() => setFilterTab('missing')}
                >
                  ยังไม่พบ ({summary.missing.length})
                </button>
                <button
                  type="button"
                  className={`filter-chip ${filterTab === 'found' ? 'active' : ''}`}
                  onClick={() => setFilterTab('found')}
                >
                  พบแล้ว ({summary.found.length})
                </button>
                <button
                  type="button"
                  className={`filter-chip ${filterTab === 'other' ? 'active' : ''}`}
                  onClick={() => setFilterTab('other')}
                >
                  ถูกยืม / ซ่อม ({summary.borrowed.length + summary.maintenance.length})
                </button>
                <button
                  type="button"
                  className={`filter-chip ${filterTab === 'all' ? 'active' : ''}`}
                  onClick={() => setFilterTab('all')}
                >
                  ทั้งหมด ({summary.total})
                </button>
              </div>

              <div className="bulk-print-list">
                {visibleRows.length === 0 ? (
                  <div
                    style={{
                      padding: '24px',
                      textAlign: 'center',
                      color: 'var(--color-text-muted)',
                    }}
                  >
                    ไม่มีรายการในหมวดนี้
                  </div>
                ) : (
                  visibleRows.map((unit) => {
                    const isChecked = scannedUnitIds.has(unit.unitId);
                    return (
                      <div
                        key={unit.unitId}
                        className={`bulk-print-row ${isChecked ? 'checked' : ''}`}
                      >
                        <div className="bulk-print-row-main">
                          <div className="bulk-print-row-name">
                            {unit.itemName}{' '}
                            <span className="font-mono" style={{ fontSize: '12px' }}>
                              [{unit.serial}]
                            </span>
                          </div>
                          <div className="bulk-print-row-meta">
                            {unit.location} · สถานะระบบ: {STATUS_TH[unit.expectedStatus]}
                          </div>
                        </div>
                        <button
                          type="button"
                          className={`btn-sm ${isChecked ? 'btn-approve' : 'btn-edit'}`}
                          onClick={() => toggleUnitChecked(unit.unitId)}
                        >
                          {isChecked ? (
                            <>
                              <IconCheck size={13} />
                              <span>พบแล้ว</span>
                            </>
                          ) : (
                            <span>ติ๊กพบ</span>
                          )}
                        </button>
                      </div>
                    );
                  })
                )}
              </div>

              {unexpectedScans.length > 0 && (
                <div className="audit-unexpected-box">
                  <strong>พบรหัสนอกขอบเขตตรวจนับ ({unexpectedScans.length}):</strong>{' '}
                  <span className="font-mono">
                    {unexpectedScans.map((x) => x.serial).join(', ')}
                  </span>
                </div>
              )}

              <div className="flex-end" style={{ gap: '8px', flexWrap: 'wrap' }}>
                <button
                  type="button"
                  className="btn-sm btn-edit"
                  onClick={() => setAuditUnits(null)}
                >
                  เปลี่ยนสถานที่
                </button>
                <button type="button" className="btn-sm btn-edit" onClick={handleExportAuditCsv}>
                  <IconDownload size={14} />
                  <span>Export รายงาน CSV</span>
                </button>
                <button type="button" className="btn-sm btn-approve" onClick={onClose}>
                  เสร็จสิ้น
                </button>
              </div>
            </div>
          )
        )}
      </ModalDialog>

      {showScanner && (
        <Suspense fallback={null}>
          <QRScanner
            onResult={(res: QRScanResult) => {
              const out = registerScan(res);
              onToast(out.message, out.ok ? 'success' : 'warning');
            }}
            continuousAction={{
              label: 'สแกนตรวจนับสต็อก',
              hint: 'ยิงสแกน QR ของที่วางอยู่จริงต่อเนื่องได้ทันที',
              buttonLabel: 'ตรวจพบ',
              onScan: async (res: QRScanResult) => registerScan(res),
            }}
            onClose={() => setShowScanner(false)}
          />
        </Suspense>
      )}
    </>
  );
}
