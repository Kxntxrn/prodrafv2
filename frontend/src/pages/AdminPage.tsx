import { lazy, Suspense, useCallback, useEffect, useId, useState } from 'react';
import {
  IconBarChart,
  IconDownload,
  IconFileText,
  IconInbox,
  IconMapPin,
  IconPackage,
  IconQr,
  IconScan,
  IconShield,
  IconTag,
  IconUpload,
  IconX,
} from '../components/Icons';
import { ModalDialog } from '../components/ModalDialog';
import type { AuditLog, Borrowing, Item, Unit } from '../lib/db';
import {
  completeUnitMaintenance,
  getUnit,
  listMaintenanceUnitsForItems,
  processUnitScanAction,
} from '../lib/db';
import { getOverdueDays, type CsvImportItemRow } from '../utils/format';
import type { QRScanResult } from '../components/QRScanner';
import { AdminInventoryTab } from './admin/AdminInventoryTab';
import { AdminLogsTab } from './admin/AdminLogsTab';
import { AdminOverviewTab } from './admin/AdminOverviewTab';
import { AdminRequestsTab } from './admin/AdminRequestsTab';

const QRScanner = lazy(() =>
  import('../components/QRScanner').then((m) => ({ default: m.QRScanner })),
);
const UnitsModal = lazy(() =>
  import('../components/UnitsModal').then((m) => ({ default: m.UnitsModal })),
);

interface AdminPageProps {
  allBorrowings: Borrowing[];
  items: Item[];
  auditLogs: AuditLog[];
  actorEmail: string;
  onUpdateBorrowStatus: (
    id: string,
    status: 'approved' | 'rejected' | 'returned' | 'borrowed',
    notes?: string,
  ) => void;
  onAddItem: () => void;
  onEditItem: (item: Item) => void;
  onDeleteItem: (id: string) => void;
  onImportCsv: (rows: CsvImportItemRow[]) => Promise<void>;
  onRefresh: () => void;
  onToast: (message: string, type: 'success' | 'error' | 'warning') => void;
}

interface ScanResultState {
  raw: QRScanResult;
  unit: Unit | null;
  itemName: string;
  loading: boolean;
}

const STATUS_LABEL: Record<Unit['status'], string> = {
  available: 'ว่าง',
  borrowed: 'ถูกยืม',
  maintenance: 'ซ่อมบำรุง',
  lost: 'สูญหาย',
};

export function AdminPage({
  allBorrowings,
  items,
  auditLogs,
  actorEmail,
  onUpdateBorrowStatus,
  onAddItem,
  onEditItem,
  onDeleteItem,
  onImportCsv,
  onRefresh,
  onToast,
}: AdminPageProps) {
  const scanTitleId = useId();
  const [adminTab, setAdminTab] = useState<'overview' | 'requests' | 'inventory' | 'logs'>(
    'overview',
  );
  const [selectedItemForUnits, setSelectedItemForUnits] = useState<Item | null>(null);
  const [showQRScanner, setShowQRScanner] = useState(false);
  const [scanResult, setScanResult] = useState<ScanResultState | null>(null);
  const [selectedBorrowingId, setSelectedBorrowingId] = useState('');
  const [updatingScanUnit, setUpdatingScanUnit] = useState(false);
  const [maintenanceUnits, setMaintenanceUnits] = useState<Array<Unit & { itemName: string }>>([]);
  const [restoringUnitId, setRestoringUnitId] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    listMaintenanceUnitsForItems(items)
      .then((rows) => {
        if (active) setMaintenanceUnits(rows);
      })
      .catch(() => {
        if (active) setMaintenanceUnits([]);
      });
    return () => {
      active = false;
    };
  }, [items]);

  const handleRestoreMaintenanceUnit = async (unit: Unit & { itemName: string }) => {
    setRestoringUnitId(unit._id);
    try {
      const msg = await completeUnitMaintenance(unit.itemId, unit._id, actorEmail);
      setMaintenanceUnits((prev) => prev.filter((u) => u._id !== unit._id));
      onToast(msg, 'success');
      onRefresh();
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'อัปเดตสถานะซ่อมเสร็จไม่สำเร็จ', 'error');
    } finally {
      setRestoringUnitId(null);
    }
  };

  const getMatchingBorrowings = useCallback(
    (itemId: string, unit: Unit | null) => {
      if (!unit) return [];
      const targetStatuses =
        unit.status === 'available'
          ? ['approved']
          : unit.status === 'borrowed'
            ? ['borrowed', 'overdue']
            : [];
      const matches = allBorrowings.filter(
        (b) => targetStatuses.includes(b.status) && b.items.some((i) => i.itemId === itemId),
      );
      if (unit.status === 'borrowed') {
        matches.sort((a, b) => {
          const aExact = a.items.some((i) => i.serialNumber === unit.serial) ? 0 : 1;
          const bExact = b.items.some((i) => i.serialNumber === unit.serial) ? 0 : 1;
          return aExact - bExact;
        });
      }
      return matches;
    },
    [allBorrowings],
  );

  const handleScanResult = useCallback(
    async (result: QRScanResult) => {
      setShowQRScanner(false);
      setSelectedBorrowingId('');
      const matchedItem = items.find((i) => i._id === result.itemId);
      setScanResult({
        raw: result,
        unit: null,
        itemName: matchedItem?.name ?? result.itemId,
        loading: true,
      });
      try {
        const unit = await getUnit(result.itemId, result.unitId);
        const matches = getMatchingBorrowings(result.itemId, unit);
        setSelectedBorrowingId(matches[0]?._id ?? '');
        setScanResult((prev) => (prev ? { ...prev, unit, loading: false } : null));
      } catch {
        setScanResult((prev) => (prev ? { ...prev, loading: false } : null));
      }
    },
    [items, getMatchingBorrowings],
  );

  const handleQuickUnitAction = async (action: 'checkout' | 'return') => {
    if (!scanResult?.unit) return;
    setUpdatingScanUnit(true);
    try {
      const msg = await processUnitScanAction({
        itemId: scanResult.raw.itemId,
        unitId: scanResult.unit._id,
        action,
        borrowingId: selectedBorrowingId || undefined,
        actorEmail,
      });
      const nextStatus: Unit['status'] = action === 'checkout' ? 'borrowed' : 'available';
      setScanResult((prev) =>
        prev?.unit ? { ...prev, unit: { ...prev.unit, status: nextStatus } } : prev,
      );
      setSelectedBorrowingId('');
      onToast(msg, 'success');
      onRefresh();
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'อัปเดตสถานะไม่สำเร็จ', 'error');
    } finally {
      setUpdatingScanUnit(false);
    }
  };

  const handleQuickScanReturn = useCallback(
    async (result: QRScanResult): Promise<{ ok: boolean; message: string }> => {
      try {
        const unit = await getUnit(result.itemId, result.unitId);
        if (!unit) {
          return { ok: false, message: 'ไม่พบข้อมูล Unit นี้ในระบบ' };
        }
        if (unit.status !== 'borrowed') {
          return {
            ok: false,
            message: `${unit.serial} ไม่ได้อยู่ในสถานะถูกยืม (${STATUS_LABEL[unit.status]})`,
          };
        }
        const matches = getMatchingBorrowings(result.itemId, unit);
        const msg = await processUnitScanAction({
          itemId: result.itemId,
          unitId: unit._id,
          action: 'return',
          borrowingId: matches[0]?._id || undefined,
          actorEmail,
        });
        onRefresh();
        return { ok: true, message: msg };
      } catch (err) {
        return {
          ok: false,
          message: err instanceof Error ? err.message : 'รับคืนอุปกรณ์ไม่สำเร็จ',
        };
      }
    },
    [actorEmail, getMatchingBorrowings, onRefresh],
  );

  const scanMatchingBorrowings = scanResult
    ? getMatchingBorrowings(scanResult.raw.itemId, scanResult.unit)
    : [];
  const overdueCount = allBorrowings.filter((b) => getOverdueDays(b) > 0).length;
  const activeBorrowCount = allBorrowings.filter(
    (b) => b.status === 'borrowed' || b.status === 'overdue',
  ).length;

  return (
    <div className="admin-layout">
      <div className="page-header" style={{ marginBottom: '12px' }}>
        <div>
          <h1 className="page-title">
            <IconShield size={22} />
            <span>แผงควบคุมผู้ดูแลระบบ</span>
          </h1>
          <p className="page-subtitle">
            จัดการรายการพัสดุ อนุมัติการยืม และตรวจสอบบันทึกกิจกรรมของระบบ
          </p>
        </div>
        <button
          type="button"
          className="form-submit-btn"
          style={{ width: 'auto', padding: '9px 16px', alignSelf: 'center' }}
          onClick={() => setShowQRScanner(true)}
        >
          <IconScan size={16} />
          <span>สแกน QR Code</span>
        </button>
      </div>

      <div className="tab-nav">
        <button
          type="button"
          className={`tab-btn ${adminTab === 'overview' ? 'active' : ''}`}
          onClick={() => setAdminTab('overview')}
        >
          <IconBarChart size={15} />
          <span>ภาพรวม</span>
        </button>
        <button
          type="button"
          className={`tab-btn ${adminTab === 'requests' ? 'active' : ''}`}
          onClick={() => setAdminTab('requests')}
        >
          <IconInbox size={15} />
          <span className="tabular-nums">
            รายการยืม-คืน ({activeBorrowCount}
            {overdueCount > 0 ? ` · เกินกำหนด ${overdueCount}` : ''})
          </span>
        </button>
        <button
          type="button"
          className={`tab-btn ${adminTab === 'inventory' ? 'active' : ''}`}
          onClick={() => setAdminTab('inventory')}
        >
          <IconPackage size={15} />
          <span className="tabular-nums">จัดการคลังอุปกรณ์ ({items.length})</span>
        </button>
        <button
          type="button"
          className={`tab-btn ${adminTab === 'logs' ? 'active' : ''}`}
          onClick={() => setAdminTab('logs')}
        >
          <IconFileText size={15} />
          <span>บันทึกประวัติ</span>
        </button>
      </div>

      {adminTab === 'overview' && (
        <AdminOverviewTab
          items={items}
          allBorrowings={allBorrowings}
          auditLogs={auditLogs}
          maintenanceUnits={maintenanceUnits}
          restoringUnitId={restoringUnitId}
          onUpdateBorrowStatus={onUpdateBorrowStatus}
          onRestoreMaintenanceUnit={handleRestoreMaintenanceUnit}
          onSwitchTab={setAdminTab}
          onToast={onToast}
        />
      )}

      {adminTab === 'requests' && (
        <AdminRequestsTab
          allBorrowings={allBorrowings}
          onUpdateBorrowStatus={onUpdateBorrowStatus}
          onToast={onToast}
        />
      )}

      {adminTab === 'inventory' && (
        <AdminInventoryTab
          items={items}
          onAddItem={onAddItem}
          onEditItem={onEditItem}
          onDeleteItem={onDeleteItem}
          onManageUnits={setSelectedItemForUnits}
          onImportCsv={onImportCsv}
          onToast={onToast}
        />
      )}

      {adminTab === 'logs' && <AdminLogsTab auditLogs={auditLogs} />}

      {selectedItemForUnits && (
        <Suspense fallback={null}>
          <UnitsModal
            item={items.find((i) => i._id === selectedItemForUnits._id) ?? selectedItemForUnits}
            actorEmail={actorEmail}
            onClose={() => setSelectedItemForUnits(null)}
            onToast={onToast}
            onStockChanged={onRefresh}
          />
        </Suspense>
      )}

      {showQRScanner && (
        <Suspense fallback={null}>
          <QRScanner
            onResult={handleScanResult}
            onQuickReturn={handleQuickScanReturn}
            onClose={() => setShowQRScanner(false)}
          />
        </Suspense>
      )}

      {scanResult && (
        <ModalDialog
          open
          onClose={() => setScanResult(null)}
          ariaLabelledBy={scanTitleId}
          maxWidth="420px"
        >
          <div className="modal-header">
            <h1 id={scanTitleId} className="modal-title">
              <IconQr size={17} />
              <span>ผลการสแกน QR Code</span>
            </h1>
            <button
              type="button"
              className="close-btn"
              aria-label="ปิด"
              onClick={() => setScanResult(null)}
            >
              <IconX size={18} />
            </button>
          </div>

          {scanResult.loading ? (
            <div
              style={{
                textAlign: 'center',
                padding: '24px',
                color: 'var(--color-text-secondary)',
              }}
            >
              กำลังโหลดข้อมูล unit...
            </div>
          ) : scanResult.unit ? (
            <div style={{ padding: '4px 0' }}>
              <div
                style={{
                  padding: '16px',
                  background: 'var(--bg-subtle)',
                  border: '1px solid var(--border-color)',
                  borderRadius: '10px',
                  marginBottom: '16px',
                }}
              >
                <div
                  className="font-mono"
                  style={{
                    fontSize: '17px',
                    fontWeight: 600,
                    color: 'var(--color-text-primary)',
                  }}
                >
                  {scanResult.unit.serial}
                </div>
                <div
                  className="inline-icon"
                  style={{
                    fontSize: '13.5px',
                    color: 'var(--color-text-secondary)',
                    marginTop: '4px',
                  }}
                >
                  <IconPackage size={14} />
                  <span>{scanResult.itemName}</span>
                </div>
                {scanResult.unit.location && (
                  <div
                    className="inline-icon"
                    style={{
                      fontSize: '13px',
                      color: 'var(--color-text-secondary)',
                      marginTop: '2px',
                    }}
                  >
                    <IconMapPin size={13} />
                    <span>{scanResult.unit.location}</span>
                  </div>
                )}
                <div style={{ marginTop: '10px' }}>
                  <span
                    className={
                      scanResult.unit.status === 'available'
                        ? 'status-badge available'
                        : scanResult.unit.status === 'lost'
                          ? 'status-badge unavailable'
                          : 'status-badge maintenance'
                    }
                  >
                    <span className="status-dot" aria-hidden="true" />
                    {STATUS_LABEL[scanResult.unit.status]}
                  </span>
                </div>
              </div>

              {scanMatchingBorrowings.length > 0 && (
                <div className="form-group" style={{ marginBottom: '12px' }}>
                  <label className="form-label">ผูกกับใบคำขอยืม</label>
                  <select
                    className="form-input"
                    value={selectedBorrowingId}
                    onChange={(e) => setSelectedBorrowingId(e.target.value)}
                  >
                    {scanMatchingBorrowings.map((b) => (
                      <option key={b._id} value={b._id}>
                        {typeof b.userId === 'object' ? b.userId.displayName : b.firebaseUid} (
                        {b.status})
                      </option>
                    ))}
                    <option value="">ไม่ผูกใบยืม (ปรับเฉพาะ Unit + สต็อก)</option>
                  </select>
                </div>
              )}

              <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                {scanResult.unit.status === 'available' && (
                  <button
                    type="button"
                    className="btn-sm btn-approve"
                    disabled={updatingScanUnit}
                    onClick={() => handleQuickUnitAction('checkout')}
                  >
                    <IconUpload size={14} />
                    <span>บันทึกรับของ</span>
                  </button>
                )}
                {scanResult.unit.status === 'borrowed' && (
                  <button
                    type="button"
                    className="btn-sm btn-approve"
                    disabled={updatingScanUnit}
                    onClick={() => handleQuickUnitAction('return')}
                  >
                    <IconDownload size={14} />
                    <span>บันทึกคืนของ</span>
                  </button>
                )}
                <button
                  type="button"
                  className="btn-sm btn-edit"
                  onClick={() => {
                    const item = items.find((i) => i._id === scanResult.raw.itemId);
                    if (item) setSelectedItemForUnits(item);
                    setScanResult(null);
                  }}
                >
                  <IconTag size={14} />
                  <span>จัดการ Units</span>
                </button>
                <button
                  type="button"
                  className="btn-sm btn-edit"
                  onClick={() => setScanResult(null)}
                >
                  ปิด
                </button>
              </div>
            </div>
          ) : (
            <div style={{ padding: '16px', color: 'var(--color-text-secondary)' }}>
              <p>ไม่พบ Unit ที่ตรงกับ QR Code นี้ในระบบ</p>
              <p className="font-mono" style={{ fontSize: '12px', marginTop: '8px' }}>
                itemId: {scanResult.raw.itemId}
                <br />
                unitId: {scanResult.raw.unitId}
              </p>
            </div>
          )}
        </ModalDialog>
      )}
    </div>
  );
}
