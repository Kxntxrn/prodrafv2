import { useCallback, useEffect, useId, useState, type FormEvent } from 'react';
import QRCode from 'qrcode';
import {
  listUnits,
  addUnit,
  updateUnit,
  deleteUnit,
  completeUnitMaintenance,
  encodeQrContent,
  generateUnitsForItem,
  syncItemStockFromUnits,
  type Item,
  type Unit,
} from '../lib/db';
import { escapeHtml } from '../utils/format';
import { ConfirmModal } from './ConfirmModal';
import {
  IconCheck,
  IconFileText,
  IconMapPin,
  IconPlus,
  IconPrinter,
  IconQr,
  IconTag,
  IconX,
} from './Icons';
import { ModalDialog } from './ModalDialog';
import { QRCodeCard } from './QRCodeCard';

interface UnitsModalProps {
  item: Item;
  actorEmail: string;
  onClose: () => void;
  onToast: (message: string, type: 'success' | 'error' | 'warning') => void;
  onStockChanged?: () => void;
}

const STATUS_OPTIONS: { value: Unit['status']; label: string }[] = [
  { value: 'available', label: 'ว่าง' },
  { value: 'borrowed', label: 'ถูกยืม' },
  { value: 'maintenance', label: 'ซ่อมบำรุง' },
  { value: 'lost', label: 'สูญหาย' },
];

function StatusBadge({ status }: { status: Unit['status'] }) {
  const opt = STATUS_OPTIONS.find((o) => o.value === status);
  const cls =
    status === 'available'
      ? 'status-badge available'
      : status === 'lost'
        ? 'status-badge unavailable'
        : 'status-badge maintenance';
  return (
    <span className={cls}>
      <span className="status-dot" aria-hidden="true" />
      {opt?.label ?? status}
    </span>
  );
}

export function UnitsModal({
  item,
  actorEmail,
  onClose,
  onToast,
  onStockChanged,
}: UnitsModalProps) {
  const titleId = useId();
  const [units, setUnits] = useState<Unit[]>([]);
  const [loading, setLoading] = useState(false);
  const [showAddForm, setShowAddForm] = useState(false);
  const [expandedQR, setExpandedQR] = useState<string | null>(null);
  const [pendingDeleteUnit, setPendingDeleteUnit] = useState<Unit | null>(null);

  // Add form state
  const [serial, setSerial] = useState('');
  const [status, setStatus] = useState<Unit['status']>('available');
  const [location, setLocation] = useState('');
  const [notes, setNotes] = useState('');

  const fetchUnits = useCallback(async () => {
    setLoading(true);
    try {
      setUnits(await listUnits(item._id));
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'โหลด units ไม่สำเร็จ', 'error');
    } finally {
      setLoading(false);
    }
  }, [item._id, onToast]);

  useEffect(() => {
    fetchUnits();
  }, [fetchUnits]);

  const resetForm = () => {
    setSerial('');
    setStatus('available');
    setLocation('');
    setNotes('');
  };

  const handleAdd = async (e: FormEvent) => {
    e.preventDefault();
    if (!serial.trim()) {
      onToast('กรุณาระบุ Serial Number', 'warning');
      return;
    }
    setLoading(true);
    try {
      await addUnit(item._id, { serial: serial.trim(), status, location, notes }, actorEmail);
      onToast(`เพิ่ม Unit "${serial}" เรียบร้อยแล้ว`, 'success');
      setShowAddForm(false);
      resetForm();
      await fetchUnits();
      onStockChanged?.();
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'เพิ่ม Unit ไม่สำเร็จ', 'error');
    } finally {
      setLoading(false);
    }
  };

  const handleUpdateStatus = async (unit: Unit, newStatus: Unit['status']) => {
    setLoading(true);
    try {
      await updateUnit(item._id, unit._id, { status: newStatus }, actorEmail);
      onToast('อัปเดตสถานะและซิงก์สต็อกเรียบร้อยแล้ว', 'success');
      await fetchUnits();
      onStockChanged?.();
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'อัปเดตไม่สำเร็จ', 'error');
    } finally {
      setLoading(false);
    }
  };

  const handleDelete = (unit: Unit) => {
    setPendingDeleteUnit(unit);
  };

  const confirmDeleteUnit = async () => {
    if (!pendingDeleteUnit) return;
    const unit = pendingDeleteUnit;
    setPendingDeleteUnit(null);
    setLoading(true);
    try {
      await deleteUnit(item._id, unit._id, actorEmail);
      onToast('ลบ Unit และซิงก์สต็อกเรียบร้อยแล้ว', 'success');
      setExpandedQR(null);
      await fetchUnits();
      onStockChanged?.();
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'ลบไม่สำเร็จ', 'error');
    } finally {
      setLoading(false);
    }
  };

  const availableCount = units.filter((u) => u.status === 'available').length;
  const stockOutOfSync =
    units.length > 0 &&
    (item.totalQuantity !== units.length || item.availableQuantity !== availableCount);

  const handleSyncStock = async () => {
    setLoading(true);
    try {
      await syncItemStockFromUnits(item._id);
      onToast(`ซิงก์สต็อกเป็น ${availableCount}/${units.length} เรียบร้อย`, 'success');
      onStockChanged?.();
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'ซิงก์สต็อกไม่สำเร็จ', 'error');
    } finally {
      setLoading(false);
    }
  };

  const handleAutoGenerate = async () => {
    setLoading(true);
    try {
      const created = await generateUnitsForItem(
        item._id,
        item.name,
        item.totalQuantity,
        item.location ?? '',
      );
      await syncItemStockFromUnits(item._id);
      onToast(`สร้าง QR Code อัตโนมัติ ${created} ชิ้นเรียบร้อย`, 'success');
      await fetchUnits();
      onStockChanged?.();
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'สร้าง Units อัตโนมัติไม่สำเร็จ', 'error');
      setLoading(false);
    }
  };

  const handleCompleteMaintenance = async (unit: Unit) => {
    setLoading(true);
    try {
      const msg = await completeUnitMaintenance(item._id, unit._id, actorEmail);
      onToast(msg, 'success');
      fetchUnits();
      onStockChanged?.();
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'บันทึกซ่อมเสร็จไม่สำเร็จ', 'error');
      setLoading(false);
    }
  };

  const handlePrintAll = async () => {
    if (units.length === 0) return;
    const win = window.open('', '_blank');
    if (!win) {
      onToast('กรุณาอนุญาตป๊อปอัปเพื่อพิมพ์ป้าย QR', 'warning');
      return;
    }
    try {
      const cards = await Promise.all(
        units.map(async (unit) => {
          const dataUrl = await QRCode.toDataURL(encodeQrContent(unit), {
            width: 160,
            margin: 1,
            color: { dark: '#000000', light: '#ffffff' },
          });
          return `
            <div class="label">
              <img src="${dataUrl}" alt="${escapeHtml(unit.serial)}" />
              <div class="serial">${escapeHtml(unit.serial)}</div>
              <div class="item">${escapeHtml(item.name)}</div>
            </div>
          `;
        }),
      );
      win.document.write(`
        <html>
          <head>
            <title>QR Labels - ${escapeHtml(item.name)}</title>
            <style>
              @page { size: A4; margin: 10mm; }
              body { margin: 0; font-family: 'IBM Plex Sans Thai', 'Sarabun', sans-serif; background: #fff; }
              .grid { display: grid; grid-template-columns: repeat(3, 1fr); gap: 10px; }
              .label {
                border: 1px dashed #cbd5e1;
                border-radius: 8px;
                padding: 12px 8px;
                display: flex;
                flex-direction: column;
                align-items: center;
                text-align: center;
                break-inside: avoid;
                page-break-inside: avoid;
              }
              img { width: 136px; height: 136px; display: block; }
              .serial { font-size: 13px; font-weight: 700; margin-top: 6px; color: #111; }
              .item { font-size: 11px; color: #555; margin-top: 2px; }
            </style>
          </head>
          <body>
            <div class="grid">${cards.join('')}</div>
            <script>window.onload = () => { window.focus(); window.print(); };</script>
          </body>
        </html>
      `);
      win.document.close();
    } catch (err) {
      win.close();
      onToast(err instanceof Error ? err.message : 'สร้างหน้าพิมพ์ QR ไม่สำเร็จ', 'error');
    }
  };

  return (
    <>
      <ModalDialog
        open
        onClose={onClose}
        ariaLabelledBy={titleId}
        maxWidth="680px"
        scrollable
        disableClose={loading}
      >
        <div className="modal-header">
          <h1 id={titleId} className="modal-title">
            <IconTag size={17} />
            <span>Units ของ {item.name}</span>
            <span
              className="tabular-nums"
              style={{
                marginLeft: '6px',
                fontSize: '13px',
                fontWeight: 400,
                color: 'var(--color-text-secondary)',
              }}
            >
              {units.length} ชิ้น · ว่าง {availableCount} ชิ้น
            </span>
          </h1>
          <button type="button" className="close-btn" aria-label="ปิด" onClick={onClose}>
            <IconX size={18} />
          </button>
        </div>

        <div
          style={{
            display: 'flex',
            justifyContent: 'flex-end',
            gap: '8px',
            flexWrap: 'wrap',
            marginBottom: '16px',
          }}
        >
          {stockOutOfSync && (
            <button
              type="button"
              className="btn-sm btn-approve"
              style={{ padding: '8px 14px', fontSize: '13px' }}
              disabled={loading}
              onClick={handleSyncStock}
            >
              ซิงก์สต็อก ({availableCount}/{units.length})
            </button>
          )}
          {units.length > 0 && (
            <button
              type="button"
              className="btn-sm btn-edit"
              style={{ padding: '8px 14px', fontSize: '13px' }}
              onClick={handlePrintAll}
            >
              <IconPrinter size={14} />
              <span>พิมพ์ป้ายทั้งหมด ({units.length})</span>
            </button>
          )}
          <button
            type="button"
            className="form-submit-btn"
            style={{ width: 'auto', padding: '8px 16px', minHeight: '36px', fontSize: '13px' }}
            onClick={() => {
              setShowAddForm((v) => !v);
              resetForm();
            }}
          >
            {showAddForm ? (
              <span>ยกเลิก</span>
            ) : (
              <>
                <IconPlus size={15} />
                <span>เพิ่ม Unit</span>
              </>
            )}
          </button>
        </div>

        {showAddForm && (
          <form
            onSubmit={handleAdd}
            style={{
              marginBottom: '20px',
              padding: '16px',
              background: 'var(--bg-subtle)',
              borderRadius: '10px',
              border: '1px solid var(--border-color)',
            }}
          >
            <div className="grid-2">
              <div className="form-group">
                <label className="form-label">Serial Number *</label>
                <input
                  className="form-input font-mono"
                  value={serial}
                  onChange={(e) => setSerial(e.target.value)}
                  placeholder="เช่น SN-2026-001"
                  required
                />
              </div>
              <div className="form-group">
                <label className="form-label">สถานะเริ่มต้น</label>
                <select
                  className="form-input"
                  value={status}
                  onChange={(e) => setStatus(e.target.value as Unit['status'])}
                >
                  {STATUS_OPTIONS.map((o) => (
                    <option key={o.value} value={o.value}>
                      {o.label}
                    </option>
                  ))}
                </select>
              </div>
            </div>
            <div className="form-group">
              <label className="form-label">สถานที่จัดเก็บ</label>
              <input
                className="form-input"
                value={location}
                onChange={(e) => setLocation(e.target.value)}
                placeholder="เช่น ตู้ IT ชั้น 3"
              />
            </div>
            <div className="form-group">
              <label className="form-label">หมายเหตุ</label>
              <input
                className="form-input"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="หมายเหตุเพิ่มเติม..."
              />
            </div>
            <div className="flex-end">
              <button
                type="submit"
                className="form-submit-btn"
                style={{ width: 'auto', padding: '8px 20px', minHeight: '36px', fontSize: '13px' }}
                disabled={loading}
              >
                <IconCheck size={15} />
                <span>บันทึก</span>
              </button>
            </div>
          </form>
        )}

        {loading && (
          <div
            style={{
              textAlign: 'center',
              padding: '12px',
              color: 'var(--color-text-secondary)',
            }}
          >
            กำลังโหลด...
          </div>
        )}

        {!loading && units.length === 0 ? (
          <div className="empty-state">
            <div className="empty-state-icon" aria-hidden="true">
              <IconTag size={22} />
            </div>
            <h3>ยังไม่มี Units สำหรับสินค้านี้</h3>
            <p style={{ marginBottom: '16px' }}>
              สร้าง QR Code อัตโนมัติตามจำนวน ({item.totalQuantity} ชิ้น) หรือเพิ่มทีละชิ้นได้
            </p>
            {item.totalQuantity > 0 && (
              <button
                type="button"
                className="form-submit-btn"
                style={{ width: 'auto', padding: '10px 20px' }}
                onClick={handleAutoGenerate}
              >
                สร้าง QR อัตโนมัติ {item.totalQuantity} ชิ้น
              </button>
            )}
          </div>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
            {units.map((unit) => (
              <div
                key={unit._id}
                style={{
                  background: 'var(--bg-subtle)',
                  border: '1px solid var(--border-color)',
                  borderRadius: '10px',
                  padding: '12px 16px',
                }}
              >
                <div
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'flex-start',
                    flexWrap: 'wrap',
                    gap: '8px',
                  }}
                >
                  <div>
                    <div
                      className="font-mono"
                      style={{
                        fontWeight: 600,
                        color: 'var(--color-text-primary)',
                        fontSize: '14.5px',
                      }}
                    >
                      {unit.serial}
                    </div>
                    {unit.location && (
                      <div
                        className="inline-icon"
                        style={{
                          fontSize: '12px',
                          color: 'var(--color-text-secondary)',
                          marginTop: '3px',
                        }}
                      >
                        <IconMapPin size={12} />
                        <span>{unit.location}</span>
                      </div>
                    )}
                    {unit.notes && (
                      <div
                        className="inline-icon"
                        style={{
                          fontSize: '12px',
                          color: 'var(--color-text-secondary)',
                          marginTop: '2px',
                        }}
                      >
                        <IconFileText size={12} />
                        <span>{unit.notes}</span>
                      </div>
                    )}
                    <div
                      className="font-mono"
                      style={{
                        fontSize: '10px',
                        color: 'var(--color-text-muted)',
                        marginTop: '4px',
                      }}
                    >
                      {unit._id}
                    </div>
                  </div>

                  <div
                    style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}
                  >
                    <StatusBadge status={unit.status} />
                    {unit.status === 'maintenance' && (
                      <button
                        type="button"
                        className="btn-sm btn-approve"
                        disabled={loading}
                        onClick={() => handleCompleteMaintenance(unit)}
                      >
                        ซ่อมเสร็จ (+1 สต็อก)
                      </button>
                    )}
                    <select
                      className="form-input"
                      style={{ padding: '4px 8px', fontSize: '12px', width: 'auto' }}
                      value={unit.status}
                      onChange={(e) => handleUpdateStatus(unit, e.target.value as Unit['status'])}
                    >
                      {STATUS_OPTIONS.map((o) => (
                        <option key={o.value} value={o.value}>
                          {o.label}
                        </option>
                      ))}
                    </select>
                    <button
                      type="button"
                      className="btn-sm btn-edit"
                      onClick={() => setExpandedQR(expandedQR === unit._id ? null : unit._id)}
                    >
                      <IconQr size={13} />
                      <span>{expandedQR === unit._id ? 'ซ่อน QR' : 'QR Code'}</span>
                    </button>
                    <button
                      type="button"
                      className="btn-sm btn-delete"
                      onClick={() => handleDelete(unit)}
                    >
                      ลบ
                    </button>
                  </div>
                </div>

                {expandedQR === unit._id && (
                  <div
                    style={{
                      marginTop: '12px',
                      paddingTop: '12px',
                      borderTop: '1px solid var(--border-color)',
                      display: 'flex',
                      justifyContent: 'center',
                    }}
                  >
                    <QRCodeCard unit={unit} itemName={item.name} />
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </ModalDialog>

      {pendingDeleteUnit && (
        <ConfirmModal
          title="ยืนยันการลบ Unit"
          message={`ต้องการลบ Unit "${pendingDeleteUnit.serial}" ใช่หรือไม่?`}
          confirmLabel="ลบ Unit"
          danger
          loading={loading}
          onCancel={() => setPendingDeleteUnit(null)}
          onConfirm={confirmDeleteUnit}
        />
      )}
    </>
  );
}
