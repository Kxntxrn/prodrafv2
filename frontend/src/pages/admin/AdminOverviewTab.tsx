import {
  IconAlertTriangle,
  IconCheckCircle,
  IconClock,
  IconCopy,
  IconPackage,
} from '../../components/Icons';
import type { AuditLog, Borrowing, Item, Unit } from '../../lib/db';
import {
  buildOverdueReminderText,
  getEffectiveBorrowStatus,
  getOverdueDays,
  getStatusClass,
  getStatusText,
} from '../../utils/format';

interface AdminOverviewTabProps {
  items: Item[];
  allBorrowings: Borrowing[];
  auditLogs: AuditLog[];
  maintenanceUnits: Array<Unit & { itemName: string }>;
  restoringUnitId: string | null;
  onUpdateBorrowStatus: (
    id: string,
    status: 'approved' | 'rejected' | 'returned' | 'borrowed',
    notes?: string,
  ) => void;
  onRestoreMaintenanceUnit: (unit: Unit & { itemName: string }) => void;
  onSwitchTab: (tab: 'overview' | 'requests' | 'inventory' | 'logs') => void;
  onToast?: (message: string, type: 'success' | 'error' | 'warning') => void;
}

export function AdminOverviewTab({
  items,
  allBorrowings,
  auditLogs,
  maintenanceUnits,
  restoringUnitId,
  onUpdateBorrowStatus,
  onRestoreMaintenanceUnit,
  onSwitchTab,
  onToast,
}: AdminOverviewTabProps) {
  const handleCopyReminder = async (borrow: Borrowing, days: number) => {
    const text = buildOverdueReminderText(borrow, days);
    try {
      await navigator.clipboard.writeText(text);
      onToast?.('คัดลอกข้อความทวงคืนแล้ว นำไปวางส่งใน LINE ได้ทันที', 'success');
    } catch {
      onToast?.('ไม่สามารถคัดลอกอัตโนมัติได้ กรุณาตรวจสอบสิทธิ์ Clipboard', 'warning');
    }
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

  // Last 7 days daily borrow counts for Doct-style SVG bar chart.
  const last7DaysChart = (() => {
    const days: Array<{ key: string; label: string; count: number }> = [];
    const today = new Date();
    for (let offset = 6; offset >= 0; offset -= 1) {
      const d = new Date(today.getFullYear(), today.getMonth(), today.getDate() - offset);
      const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
      const label = d.toLocaleDateString('th-TH', { weekday: 'short' });
      days.push({ key, label, count: 0 });
    }
    const byKey = new Map(days.map((d) => [d.key, d]));
    for (const b of allBorrowings) {
      const d = new Date(b.createdAt || b.borrowDate);
      if (Number.isNaN(d.getTime())) continue;
      const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
      const bucket = byKey.get(key);
      if (bucket) bucket.count += 1;
    }
    const max = Math.max(1, ...days.map((d) => d.count));
    return { days, max };
  })();

  // Stock distribution donut metrics (available vs borrowed vs maintenance).
  const stockDistribution = (() => {
    const totalPieces = items.reduce((sum, item) => sum + item.totalQuantity, 0);
    const availablePieces = items.reduce((sum, item) => sum + item.availableQuantity, 0);
    const maintenancePieces = maintenanceUnits.length;
    const borrowedPieces = Math.max(0, totalPieces - availablePieces - maintenancePieces);
    const denom = Math.max(1, totalPieces);
    const radius = 44;
    const circumference = 2 * Math.PI * radius;
    const availLen = (availablePieces / denom) * circumference;
    const borrowLen = (borrowedPieces / denom) * circumference;
    const maintLen = (maintenancePieces / denom) * circumference;
    const availPct = totalPieces > 0 ? Math.round((availablePieces / totalPieces) * 100) : 0;
    return {
      totalPieces,
      availablePieces,
      borrowedPieces,
      maintenancePieces,
      radius,
      circumference,
      availLen,
      borrowLen,
      maintLen,
      availPct,
    };
  })();

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
      <div className="overview-kpi-grid">
        <div className="overview-kpi">
          <div className="overview-kpi-head">
            <span className="overview-kpi-label">รายการอุปกรณ์ทั้งหมด</span>
            <span className="kpi-icon sky" aria-hidden="true">
              <IconPackage size={15} />
            </span>
          </div>
          <div className="overview-kpi-value tabular-nums">{items.length}</div>
        </div>
        <div className="overview-kpi">
          <div className="overview-kpi-head">
            <span className="overview-kpi-label">กำลังถูกยืมอยู่</span>
            <span className="kpi-icon amber" aria-hidden="true">
              <IconClock size={15} />
            </span>
          </div>
          <div className="overview-kpi-value tabular-nums">{activeBorrowCount}</div>
        </div>
        <div className="overview-kpi">
          <div className="overview-kpi-head">
            <span className="overview-kpi-label">เกินกำหนดคืน</span>
            <span className="kpi-icon rose" aria-hidden="true">
              <IconAlertTriangle size={15} />
            </span>
          </div>
          <div className="overview-kpi-value tabular-nums">{overdueCount}</div>
        </div>
        <div className="overview-kpi">
          <div className="overview-kpi-head">
            <span className="overview-kpi-label">คืนเรียบร้อยแล้ว</span>
            <span className="kpi-icon mint" aria-hidden="true">
              <IconCheckCircle size={15} />
            </span>
          </div>
          <div className="overview-kpi-value tabular-nums">{returnedCount}</div>
        </div>
      </div>

      <div className="overview-charts-grid">
        <div className="overview-card">
          <div className="overview-card-header">
            <h3>ยอดการยืม 7 วันย้อนหลัง</h3>
            <span style={{ fontSize: '12px', color: 'var(--color-text-secondary)' }}>
              รวม {last7DaysChart.days.reduce((s, d) => s + d.count, 0)} รายการ
            </span>
          </div>
          <svg
            viewBox="0 0 350 140"
            className="chart-svg"
            role="img"
            aria-label="กราฟแท่งยอดการยืม 7 วันย้อนหลัง"
          >
            {last7DaysChart.days.map((d, idx) => {
              const barH = Math.max(6, Math.round((d.count / last7DaysChart.max) * 84));
              const x = 14 + idx * 48;
              const y = 108 - barH;
              return (
                <g key={d.key}>
                  <rect x={x} y={24} width={28} height={84} rx={8} fill="var(--bg-subtle)" />
                  <rect
                    x={x}
                    y={y}
                    width={28}
                    height={barH}
                    rx={8}
                    fill={d.count > 0 ? 'var(--color-primary)' : 'var(--border-strong)'}
                  />
                  <text
                    x={x + 14}
                    y={y - 6}
                    textAnchor="middle"
                    fontSize="11"
                    fontWeight="600"
                    fill="var(--color-text-primary)"
                  >
                    {d.count}
                  </text>
                  <text
                    x={x + 14}
                    y={128}
                    textAnchor="middle"
                    fontSize="11"
                    fill="var(--color-text-secondary)"
                  >
                    {d.label}
                  </text>
                </g>
              );
            })}
          </svg>
        </div>

        <div className="overview-card">
          <div className="overview-card-header">
            <h3>สัดส่วนสถานะคลังอุปกรณ์</h3>
            <span style={{ fontSize: '12px', color: 'var(--color-text-secondary)' }}>
              {stockDistribution.totalPieces} ชิ้น
            </span>
          </div>
          <div className="donut-wrap">
            <svg
              width="116"
              height="116"
              viewBox="0 0 116 116"
              role="img"
              aria-label="กราฟโดนัทสัดส่วนคลังอุปกรณ์"
            >
              <circle
                cx="58"
                cy="58"
                r={stockDistribution.radius}
                fill="none"
                stroke="var(--bg-subtle)"
                strokeWidth="12"
              />
              {stockDistribution.totalPieces > 0 && (
                <g transform="rotate(-90 58 58)">
                  <circle
                    cx="58"
                    cy="58"
                    r={stockDistribution.radius}
                    fill="none"
                    stroke="#10b981"
                    strokeWidth="12"
                    strokeDasharray={`${stockDistribution.availLen} ${stockDistribution.circumference}`}
                    strokeDashoffset={0}
                  />
                  <circle
                    cx="58"
                    cy="58"
                    r={stockDistribution.radius}
                    fill="none"
                    stroke="#71717a"
                    strokeWidth="12"
                    strokeDasharray={`${stockDistribution.borrowLen} ${stockDistribution.circumference}`}
                    strokeDashoffset={-stockDistribution.availLen}
                  />
                  <circle
                    cx="58"
                    cy="58"
                    r={stockDistribution.radius}
                    fill="none"
                    stroke="#ff3b30"
                    strokeWidth="12"
                    strokeDasharray={`${stockDistribution.maintLen} ${stockDistribution.circumference}`}
                    strokeDashoffset={-(stockDistribution.availLen + stockDistribution.borrowLen)}
                  />
                </g>
              )}
              <text
                x="58"
                y="55"
                textAnchor="middle"
                fontSize="18"
                fontWeight="700"
                fill="var(--color-text-primary)"
              >
                {stockDistribution.availPct}%
              </text>
              <text
                x="58"
                y="72"
                textAnchor="middle"
                fontSize="10"
                fill="var(--color-text-secondary)"
              >
                พร้อมยืม
              </text>
            </svg>

            <div className="donut-legend">
              <div className="donut-legend-row">
                <span className="donut-dot" style={{ background: '#10b981' }} />
                <span>พร้อมให้ยืม</span>
                <strong className="font-mono">{stockDistribution.availablePieces}</strong>
              </div>
              <div className="donut-legend-row">
                <span className="donut-dot" style={{ background: '#71717a' }} />
                <span>ถูกยืม / ไม่ว่าง</span>
                <strong className="font-mono">{stockDistribution.borrowedPieces}</strong>
              </div>
              <div className="donut-legend-row">
                <span className="donut-dot" style={{ background: '#ff3b30' }} />
                <span>รอซ่อมบำรุง</span>
                <strong className="font-mono">{stockDistribution.maintenancePieces}</strong>
              </div>
            </div>
          </div>
        </div>
      </div>

      <div className="overview-grid">
        <div className="overview-card">
          <div className="overview-card-header">
            <h3>รายการที่ต้องติดตาม (เกินกำหนด / กำลังยืม)</h3>
            <button
              type="button"
              className="btn-sm btn-edit"
              onClick={() => onSwitchTab('requests')}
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
                              (i) => `${i.itemName}${i.serialNumber ? ` [${i.serialNumber}]` : ''}`,
                            )
                            .join(', ')}
                        </div>
                        <div style={{ fontSize: '12px', color: 'var(--color-text-secondary)' }}>
                          {borrower?.displayName ?? borrow.firebaseUid}
                          {borrower?.phone ? ` · ${borrower.phone}` : ''}
                          {borrower?.department ? ` · ${borrower.department}` : ''}
                        </div>
                      </div>
                      <div
                        style={{
                          display: 'flex',
                          alignItems: 'center',
                          gap: '6px',
                          flexWrap: 'wrap',
                        }}
                      >
                        <span className={getStatusClass(eff)}>
                          <span className="status-dot" aria-hidden="true" />
                          {getStatusText(eff, days)}
                        </span>
                        <button
                          type="button"
                          className="btn-sm btn-edit"
                          title="คัดลอกข้อความทวงคืน"
                          onClick={() => void handleCopyReminder(borrow, days)}
                        >
                          <IconCopy size={13} />
                          <span>ทวงคืน</span>
                        </button>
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
                      <div className="font-mono" style={{ fontWeight: 600, fontSize: '13.5px' }}>
                        {u.serial}
                      </div>
                      <div style={{ fontSize: '12px', color: 'var(--color-text-secondary)' }}>
                        {u.itemName}
                        {u.location ? ` · ${u.location}` : ''}
                      </div>
                    </div>
                    <button
                      type="button"
                      className="btn-sm btn-approve"
                      disabled={restoringUnitId === u._id}
                      onClick={() => onRestoreMaintenanceUnit(u)}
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
                    <span className="item-category-badge font-mono">{entry.count} ครั้ง</span>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="overview-card">
            <div className="overview-card-header">
              <h3>กิจกรรมล่าสุด</h3>
              <button type="button" className="btn-sm btn-edit" onClick={() => onSwitchTab('logs')}>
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
  );
}
