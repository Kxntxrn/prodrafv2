import { lazy, Suspense, useCallback, useEffect, useState } from 'react';
import type { AuditLog, Borrowing, Item, Unit } from '../lib/db';
import {
  completeUnitMaintenance,
  getUnit,
  listMaintenanceUnitsForItems,
  processUnitScanAction,
} from '../lib/db';
import {
  downloadCsv,
  formatDate,
  getEffectiveBorrowStatus,
  getOverdueDays,
  getStatusClass,
  getStatusText,
} from '../utils/format';
import type { QRScanResult } from '../components/QRScanner';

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
  onRefresh: () => void;
  onToast: (message: string, type: 'success' | 'error' | 'warning') => void;
}

interface ScanResultState {
  raw: QRScanResult;
  unit: Unit | null;
  itemName: string;
  loading: boolean;
}

export function AdminPage({
  allBorrowings,
  items,
  auditLogs,
  actorEmail,
  onUpdateBorrowStatus,
  onAddItem,
  onEditItem,
  onDeleteItem,
  onRefresh,
  onToast,
}: AdminPageProps) {
  const [adminTab, setAdminTab] = useState<'overview' | 'requests' | 'inventory' | 'logs'>(
    'overview',
  );
  const [borrowFilter, setBorrowFilter] = useState<'all' | 'borrowed' | 'overdue' | 'returned'>(
    'all',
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

  const scanMatchingBorrowings = scanResult
    ? getMatchingBorrowings(scanResult.raw.itemId, scanResult.unit)
    : [];

  const STATUS_LABEL: Record<Unit['status'], string> = {
    available: '🟢 ว่าง',
    borrowed: '🟡 ถูกยืม',
    maintenance: '🔧 ซ่อมบำรุง',
    lost: '🔴 สูญหาย',
  };

  const overdueBorrowings = allBorrowings.filter((b) => getOverdueDays(b) > 0);
  const overdueCount = overdueBorrowings.length;
  const activeBorrowCount = allBorrowings.filter(
    (b) => b.status === 'borrowed' || b.status === 'overdue',
  ).length;
  const returnedCount = allBorrowings.filter((b) => b.status === 'returned').length;

  const topBorrowedItems = (() => {
    const counts = new Map<string, { name: string; count: number }>();
    for (const b of allBorrowings) {
      for (const line of b.items) {
        const entry = counts.get(line.itemId) ?? { name: line.itemName, count: 0 };
        entry.count += Number(line.quantity || 1);
        counts.set(line.itemId, entry);
      }
    }
    return [...counts.values()].sort((a, b) => b.count - a.count).slice(0, 5);
  })();

  const filteredBorrowings = allBorrowings.filter((b) => {
    const eff = getEffectiveBorrowStatus(b);
    if (borrowFilter === 'all') return true;
    if (borrowFilter === 'overdue') return eff === 'overdue';
    if (borrowFilter === 'borrowed') return b.status === 'borrowed' || b.status === 'overdue';
    return b.status === 'returned';
  });

  const handleExportCsv = () => {
    const rows = filteredBorrowings.map((b) => {
      const overdueDays = getOverdueDays(b);
      const eff = getEffectiveBorrowStatus(b);
      return [
        typeof b.userId === 'object' ? b.userId.displayName : b.firebaseUid,
        typeof b.userId === 'object' ? b.userId.email : '',
        b.items
          .map((i) => `${i.itemName}${i.serialNumber ? ` [${i.serialNumber}]` : ''} x${i.quantity}`)
          .join('; '),
        formatDate(b.borrowDate),
        formatDate(b.expectedReturnDate),
        b.actualReturnDate ? formatDate(b.actualReturnDate) : '-',
        getStatusText(eff, overdueDays),
        b.reason,
      ];
    });
    const stamp = new Date().toISOString().slice(0, 10);
    downloadCsv(
      `qrdiwa-borrowings-${stamp}.csv`,
      ['ผู้ยืม', 'อีเมล', 'อุปกรณ์', 'วันที่ยืม', 'กำหนดคืน', 'วันที่คืนจริง', 'สถานะ', 'เหตุผล'],
      rows,
    );
    onToast(`ส่งออกไฟล์ CSV (${rows.length} รายการ) แล้ว`, 'success');
  };

  return (
    <div className="admin-layout">
      <div className="page-header" style={{ marginBottom: '12px' }}>
        <div>
          <h1 className="page-title">🛡️ แผงควบคุมผู้ดูแลระบบ (Admin Console)</h1>
          <p className="page-subtitle">
            จัดการรายการพัสดุ อนุมัติการยืม และตรวจสอบระบบ/Log ประวัติกิจกรรม
          </p>
        </div>
        <button
          className="form-submit-btn"
          style={{ width: 'auto', padding: '10px 18px', alignSelf: 'center' }}
          onClick={() => setShowQRScanner(true)}
        >
          📷 สแกน QR Code
        </button>
      </div>

      <div className="tab-nav">
        <button
          className={`tab-btn ${adminTab === 'overview' ? 'active' : ''}`}
          onClick={() => setAdminTab('overview')}
        >
          📊 ภาพรวม
        </button>
        <button
          className={`tab-btn ${adminTab === 'requests' ? 'active' : ''}`}
          onClick={() => setAdminTab('requests')}
        >
          📥 รายการยืม-คืน ({activeBorrowCount}
          {overdueCount > 0 ? ` · เกินกำหนด ${overdueCount}` : ''})
        </button>
        <button
          className={`tab-btn ${adminTab === 'inventory' ? 'active' : ''}`}
          onClick={() => setAdminTab('inventory')}
        >
          📦 จัดการคลังอุปกรณ์ ({items.length})
        </button>
        <button
          className={`tab-btn ${adminTab === 'logs' ? 'active' : ''}`}
          onClick={() => setAdminTab('logs')}
        >
          🪵 บันทึกประวัติ (Audit logs)
        </button>
      </div>

      {/* ───────── TAB: OVERVIEW ───────── */}
      {adminTab === 'overview' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
          <div className="overview-kpi-grid">
            <div className="overview-kpi mint">
              <div className="overview-kpi-value">{items.length}</div>
              <div className="overview-kpi-label">รายการอุปกรณ์ทั้งหมด</div>
            </div>
            <div className="overview-kpi amber">
              <div className="overview-kpi-value">{activeBorrowCount}</div>
              <div className="overview-kpi-label">กำลังถูกยืมอยู่</div>
            </div>
            <div className="overview-kpi rose">
              <div className="overview-kpi-value">{overdueCount}</div>
              <div className="overview-kpi-label">เกินกำหนดคืน</div>
            </div>
            <div className="overview-kpi sky">
              <div className="overview-kpi-value">{returnedCount}</div>
              <div className="overview-kpi-label">คืนเรียบร้อยแล้ว</div>
            </div>
          </div>

          <div className="overview-grid">
            <div className="overview-card">
              <div className="overview-card-header">
                <h3>รายการที่ต้องติดตาม (เกินกำหนด / กำลังยืม)</h3>
                <button
                  type="button"
                  className="btn-sm btn-edit"
                  onClick={() => setAdminTab('requests')}
                >
                  ดูทั้งหมด
                </button>
              </div>
              {overdueBorrowings.length === 0 && activeBorrowCount === 0 ? (
                <p className="overview-empty">ไม่มีรายการค้างยืมในขณะนี้</p>
              ) : (
                <div className="overview-list">
                  {(overdueBorrowings.length > 0
                    ? overdueBorrowings
                    : allBorrowings.filter((b) => b.status === 'borrowed')
                  )
                    .slice(0, 6)
                    .map((borrow) => {
                      const days = getOverdueDays(borrow);
                      const eff = getEffectiveBorrowStatus(borrow);
                      const borrower = typeof borrow.userId === 'object' ? borrow.userId : null;
                      return (
                        <div key={borrow._id} className="overview-row">
                          <div>
                            <div style={{ fontWeight: 600, fontSize: '14px' }}>
                              {borrow.items
                                .map(
                                  (i) =>
                                    `${i.itemName}${i.serialNumber ? ` [${i.serialNumber}]` : ''}`,
                                )
                                .join(', ')}
                            </div>
                            <div style={{ fontSize: '12px', color: 'var(--color-text-secondary)' }}>
                              {borrower?.displayName ?? borrow.firebaseUid}
                              {borrower?.phone ? ` · ${borrower.phone}` : ''}
                              {borrower?.department ? ` · ${borrower.department}` : ''}
                            </div>
                          </div>
                          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                            <span className={getStatusClass(eff)}>{getStatusText(eff, days)}</span>
                            <button
                              type="button"
                              className="btn-sm btn-approve"
                              onClick={() => onUpdateBorrowStatus(borrow._id, 'returned')}
                            >
                              รับคืน
                            </button>
                          </div>
                        </div>
                      );
                    })}
                </div>
              )}
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
              {maintenanceUnits.length > 0 && (
                <div className="overview-card">
                  <div className="overview-card-header">
                    <h3>รายการรอซ่อมบำรุง ({maintenanceUnits.length})</h3>
                  </div>
                  <div className="overview-list">
                    {maintenanceUnits.map((u) => (
                      <div key={u._id} className="overview-row">
                        <div>
                          <div style={{ fontWeight: 600, fontSize: '14px' }}>{u.serial}</div>
                          <div style={{ fontSize: '12px', color: 'var(--color-text-secondary)' }}>
                            {u.itemName}
                            {u.location ? ` · ${u.location}` : ''}
                          </div>
                        </div>
                        <button
                          type="button"
                          className="btn-sm btn-approve"
                          disabled={restoringUnitId === u._id}
                          onClick={() => handleRestoreMaintenanceUnit(u)}
                        >
                          ซ่อมเสร็จ / คืนสต็อก
                        </button>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              <div className="overview-card">
                <div className="overview-card-header">
                  <h3>อุปกรณ์ที่ถูกยืมบ่อยสุด</h3>
                </div>
                {topBorrowedItems.length === 0 ? (
                  <p className="overview-empty">ยังไม่มีสถิติการยืม</p>
                ) : (
                  <div className="overview-list">
                    {topBorrowedItems.map((entry) => (
                      <div key={entry.name} className="overview-row">
                        <span style={{ fontWeight: 500, fontSize: '14px' }}>{entry.name}</span>
                        <span className="status-badge available">{entry.count} ครั้ง</span>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="overview-card">
                <div className="overview-card-header">
                  <h3>กิจกรรมล่าสุด</h3>
                  <button
                    type="button"
                    className="btn-sm btn-edit"
                    onClick={() => setAdminTab('logs')}
                  >
                    ดูทั้งหมด
                  </button>
                </div>
                {auditLogs.length === 0 ? (
                  <p className="overview-empty">ยังไม่มีบันทึกกิจกรรม</p>
                ) : (
                  <div className="overview-list">
                    {auditLogs.slice(0, 5).map((log) => (
                      <div key={log._id} className="overview-row">
                        <div style={{ fontSize: '13px' }}>
                          <span
                            className={`action-badge ${log.action.toLowerCase().split('_')[0]}`}
                            style={{ marginRight: '6px' }}
                          >
                            {log.action}
                          </span>
                          <span>{log.details}</span>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ───────── TAB: REQUESTS ───────── */}
      {adminTab === 'requests' && (
        <div>
          <div className="table-toolbar">
            <div className="filter-chips" style={{ marginBottom: 0 }}>
              <button
                type="button"
                className={`filter-chip ${borrowFilter === 'all' ? 'active' : ''}`}
                onClick={() => setBorrowFilter('all')}
              >
                ทั้งหมด ({allBorrowings.length})
              </button>
              <button
                type="button"
                className={`filter-chip ${borrowFilter === 'borrowed' ? 'active' : ''}`}
                onClick={() => setBorrowFilter('borrowed')}
              >
                กำลังยืม ({activeBorrowCount})
              </button>
              <button
                type="button"
                className={`filter-chip ${borrowFilter === 'overdue' ? 'active' : ''} ${overdueCount > 0 ? 'danger' : ''}`}
                onClick={() => setBorrowFilter('overdue')}
              >
                เกินกำหนด ({overdueCount})
              </button>
              <button
                type="button"
                className={`filter-chip ${borrowFilter === 'returned' ? 'active' : ''}`}
                onClick={() => setBorrowFilter('returned')}
              >
                คืนแล้ว ({allBorrowings.filter((b) => b.status === 'returned').length})
              </button>
            </div>
            {filteredBorrowings.length > 0 && (
              <button type="button" className="btn-sm btn-edit" onClick={handleExportCsv}>
                📥 Export CSV
              </button>
            )}
          </div>

          {filteredBorrowings.length === 0 ? (
            <div className="empty-state">
              <h3>ไม่มีรายการยืม-คืนในหมวดนี้</h3>
            </div>
          ) : (
            <div className="table-container">
              <table className="admin-table">
                <thead>
                  <tr>
                    <th>ผู้ยืม</th>
                    <th>รายการพัสดุ</th>
                    <th>วันที่ยืม - กำหนดคืน</th>
                    <th>เหตุผล</th>
                    <th>สถานะ</th>
                    <th>การจัดการ</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredBorrowings.map((borrow) => {
                    const overdueDays = getOverdueDays(borrow);
                    const effectiveStatus = getEffectiveBorrowStatus(borrow);
                    return (
                      <tr key={borrow._id}>
                        <td>
                          <div style={{ fontWeight: 600 }}>
                            {typeof borrow.userId === 'object'
                              ? borrow.userId.displayName
                              : 'Unknown User'}
                          </div>
                          <div style={{ fontSize: '11px', color: 'var(--color-text-secondary)' }}>
                            {typeof borrow.userId === 'object'
                              ? borrow.userId.email
                              : borrow.firebaseUid}
                          </div>
                          {typeof borrow.userId === 'object' &&
                            (borrow.userId.phone || borrow.userId.department) && (
                              <div style={{ fontSize: '11px', color: 'var(--color-primary-dark)' }}>
                                {[borrow.userId.phone, borrow.userId.department]
                                  .filter(Boolean)
                                  .join(' · ')}
                              </div>
                            )}
                        </td>
                        <td>
                          {borrow.items.map((item) => (
                            <div key={item._id} style={{ fontWeight: 500 }}>
                              {item.itemName}
                              {item.serialNumber ? ` [${item.serialNumber}]` : ''}{' '}
                              <span style={{ color: 'var(--color-primary-light)' }}>
                                (x{item.quantity})
                              </span>
                            </div>
                          ))}
                        </td>
                        <td>
                          <div style={{ fontSize: '12px' }}>
                            เริ่ม: {formatDate(borrow.borrowDate)}
                          </div>
                          <div
                            style={{
                              fontSize: '12px',
                              color:
                                overdueDays > 0 ? 'var(--color-danger)' : 'var(--color-warning)',
                              fontWeight: overdueDays > 0 ? 600 : 400,
                            }}
                          >
                            คืน: {formatDate(borrow.expectedReturnDate)}
                          </div>
                        </td>
                        <td
                          style={{ fontSize: '13px', maxWidth: '200px', wordBreak: 'break-word' }}
                        >
                          {borrow.reason}
                        </td>
                        <td>
                          <span className={getStatusClass(effectiveStatus)}>
                            {getStatusText(effectiveStatus, overdueDays)}
                          </span>
                        </td>
                        <td>
                          <div className="action-buttons">
                            {borrow.status === 'pending' && (
                              <>
                                <button
                                  className="btn-sm btn-approve"
                                  onClick={() => onUpdateBorrowStatus(borrow._id, 'approved')}
                                >
                                  อนุมัติ
                                </button>
                                <button
                                  className="btn-sm btn-reject"
                                  onClick={() => {
                                    const note = prompt('ระบุเหตุผลการปฏิเสธคำขอ:');
                                    if (note !== null)
                                      onUpdateBorrowStatus(borrow._id, 'rejected', note);
                                  }}
                                >
                                  ปฏิเสธ
                                </button>
                              </>
                            )}
                            {borrow.status === 'approved' && (
                              <button
                                className="btn-sm btn-approve"
                                onClick={() => onUpdateBorrowStatus(borrow._id, 'borrowed')}
                                style={{
                                  background: 'var(--color-info-bg)',
                                  color: 'var(--color-info)',
                                  borderColor: 'rgba(59, 130, 246, 0.2)',
                                }}
                              >
                                ส่งมอบของแล้ว
                              </button>
                            )}
                            {(borrow.status === 'borrowed' || borrow.status === 'overdue') && (
                              <button
                                className="btn-sm btn-approve"
                                onClick={() => onUpdateBorrowStatus(borrow._id, 'returned')}
                              >
                                รับคืนพัสดุ
                              </button>
                            )}
                            {(borrow.status === 'returned' || borrow.status === 'rejected') && (
                              <span style={{ color: 'var(--color-text-muted)', fontSize: '12px' }}>
                                เสร็จสิ้นการทำรายการ
                              </span>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* ───────── TAB: INVENTORY ───────── */}
      {adminTab === 'inventory' && (
        <div>
          <div style={{ display: 'flex', justifyContent: 'flex-end', marginBottom: '16px' }}>
            <button
              className="form-submit-btn"
              style={{ width: 'auto', padding: '10px 20px' }}
              onClick={onAddItem}
            >
              ➕ เพิ่มอุปกรณ์/พัสดุชิ้นใหม่
            </button>
          </div>

          <div className="table-container">
            <table className="admin-table">
              <thead>
                <tr>
                  <th>ชื่อพัสดุ</th>
                  <th>หมวดหมู่</th>
                  <th>คงเหลือ / ทั้งหมด</th>
                  <th>สถานที่จัดเก็บ</th>
                  <th>สถานะ</th>
                  <th>การจัดการ</th>
                </tr>
              </thead>
              <tbody>
                {items.map((item) => (
                  <tr
                    key={item._id}
                    style={item.name === 'เอสแดง' ? { background: 'var(--bg-subtle)' } : {}}
                  >
                    <td>
                      <div
                        style={{
                          fontWeight: 600,
                          color: 'var(--color-text-primary)',
                          display: 'flex',
                          alignItems: 'center',
                          gap: '6px',
                        }}
                      >
                        {item.name}
                        {item.name === 'เอสแดง' && (
                          <span
                            style={{
                              fontSize: '10px',
                              background: 'var(--color-primary)',
                              color: '#ffffff',
                              padding: '2px 6px',
                              borderRadius: '4px',
                            }}
                          >
                            MOCK UP
                          </span>
                        )}
                      </div>
                      <div
                        style={{
                          fontSize: '12px',
                          color: 'var(--color-text-secondary)',
                          maxWidth: '280px',
                          textOverflow: 'ellipsis',
                          overflow: 'hidden',
                          whiteSpace: 'nowrap',
                        }}
                      >
                        {item.description || 'ไม่มีรายละเอียด'}
                      </div>
                    </td>
                    <td style={{ textTransform: 'capitalize' }}>{item.category}</td>
                    <td>
                      <span style={{ fontWeight: 600 }}>{item.availableQuantity}</span> /{' '}
                      {item.totalQuantity} {item.unit}
                    </td>
                    <td>{item.location || '-'}</td>
                    <td>
                      <span
                        className={
                          item.status === 'active'
                            ? 'status-badge available'
                            : item.status === 'maintenance'
                              ? 'status-badge maintenance'
                              : 'status-badge unavailable'
                        }
                      >
                        {item.status === 'active'
                          ? '🟢 ใช้งานปกติ'
                          : item.status === 'maintenance'
                            ? '🟡 ซ่อมบำรุง'
                            : '🔴 เลิกใช้งาน'}
                      </span>
                    </td>
                    <td>
                      <div className="action-buttons">
                        <button
                          className="btn-sm btn-edit"
                          onClick={() => setSelectedItemForUnits(item)}
                          style={{
                            background: 'rgba(139,92,246,0.15)',
                            color: '#a78bfa',
                            borderColor: 'rgba(139,92,246,0.3)',
                          }}
                        >
                          🏷️ Units
                        </button>
                        <button className="btn-sm btn-edit" onClick={() => onEditItem(item)}>
                          แก้ไข
                        </button>
                        <button
                          className="btn-sm btn-delete"
                          onClick={() => onDeleteItem(item._id)}
                        >
                          ลบ
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* ───────── TAB: LOGS ───────── */}
      {adminTab === 'logs' && (
        <div>
          <h3 style={{ fontSize: '16px', fontWeight: 600, marginBottom: '16px' }}>
            🪵 บันทึกกิจกรรมระบบ (System Audit Log / History)
          </h3>
          {auditLogs.length === 0 ? (
            <div className="empty-state">
              <p>ยังไม่มีบันทึกกิจกรรมในระบบ</p>
            </div>
          ) : (
            <div className="logs-list">
              {auditLogs.map((log) => (
                <div key={log._id} className="log-item">
                  <div className="log-meta-group">
                    <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                      <span className={`action-badge ${log.action.toLowerCase().split('_')[0]}`}>
                        {log.action}
                      </span>
                      <span className="log-details">{log.details}</span>
                    </div>
                    <span className="log-actor">
                      ดำเนินการโดย:{' '}
                      <span style={{ color: 'var(--color-text-primary)', fontWeight: 500 }}>
                        {log.performedBy}
                      </span>
                    </span>
                  </div>
                  <span className="log-date">{formatDate(log.createdAt)}</span>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* ───────── UNITS MODAL ───────── */}
      {selectedItemForUnits && (
        <Suspense fallback={null}>
          <UnitsModal
            item={selectedItemForUnits}
            actorEmail={actorEmail}
            onClose={() => setSelectedItemForUnits(null)}
            onToast={onToast}
            onStockChanged={onRefresh}
          />
        </Suspense>
      )}

      {/* ───────── QR SCANNER ───────── */}
      {showQRScanner && (
        <Suspense fallback={null}>
          <QRScanner onResult={handleScanResult} onClose={() => setShowQRScanner(false)} />
        </Suspense>
      )}

      {/* ───────── SCAN RESULT CARD ───────── */}
      {scanResult && (
        <div className="modal-overlay">
          <div className="modal-content" style={{ maxWidth: '420px' }}>
            <div className="modal-header">
              <h3 className="modal-title">🔲 ผลการสแกน QR Code</h3>
              <button className="close-btn" onClick={() => setScanResult(null)}>
                ×
              </button>
            </div>

            {scanResult.loading ? (
              <div
                style={{
                  textAlign: 'center',
                  padding: '24px',
                  color: 'var(--color-primary-light)',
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
                    style={{
                      fontSize: '18px',
                      fontWeight: 700,
                      color: 'var(--color-text-primary)',
                    }}
                  >
                    {scanResult.unit.serial}
                  </div>
                  <div
                    style={{
                      fontSize: '14px',
                      color: 'var(--color-text-secondary)',
                      marginTop: '4px',
                    }}
                  >
                    📦 {scanResult.itemName}
                  </div>
                  {scanResult.unit.location && (
                    <div style={{ fontSize: '13px', color: 'var(--color-text-secondary)' }}>
                      📍 {scanResult.unit.location}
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
                      className="btn-sm btn-approve"
                      disabled={updatingScanUnit}
                      onClick={() => handleQuickUnitAction('checkout')}
                    >
                      📤 บันทึกรับของ
                    </button>
                  )}
                  {scanResult.unit.status === 'borrowed' && (
                    <button
                      className="btn-sm btn-approve"
                      disabled={updatingScanUnit}
                      onClick={() => handleQuickUnitAction('return')}
                    >
                      📥 บันทึกคืนของ
                    </button>
                  )}
                  <button
                    className="btn-sm btn-edit"
                    onClick={() => {
                      const item = items.find((i) => i._id === scanResult.raw.itemId);
                      if (item) setSelectedItemForUnits(item);
                      setScanResult(null);
                    }}
                  >
                    🏷️ จัดการ Units
                  </button>
                  <button className="btn-sm btn-edit" onClick={() => setScanResult(null)}>
                    ปิด
                  </button>
                </div>
              </div>
            ) : (
              <div style={{ padding: '16px', color: 'var(--color-text-secondary)' }}>
                <p>ไม่พบ Unit ที่ตรงกับ QR Code นี้ในระบบ</p>
                <p style={{ fontSize: '12px', marginTop: '8px', fontFamily: 'monospace' }}>
                  itemId: {scanResult.raw.itemId}
                  <br />
                  unitId: {scanResult.raw.unitId}
                </p>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
