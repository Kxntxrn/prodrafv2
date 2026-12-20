import { useState } from 'react';
import { ConfirmModal } from '../../components/ConfirmModal';
import { IconCopy, IconDownload, IconSearch } from '../../components/Icons';
import type { Borrowing } from '../../lib/db';
import {
  buildOverdueReminderText,
  downloadCsv,
  filterBorrowingsBySearchAndDate,
  formatDate,
  getEffectiveBorrowStatus,
  getOverdueDays,
  getStatusClass,
  getStatusText,
} from '../../utils/format';

interface AdminRequestsTabProps {
  allBorrowings: Borrowing[];
  onUpdateBorrowStatus: (
    id: string,
    status: 'approved' | 'rejected' | 'returned' | 'borrowed',
    notes?: string,
  ) => void;
  onToast: (message: string, type: 'success' | 'error' | 'warning') => void;
}

export function AdminRequestsTab({
  allBorrowings,
  onUpdateBorrowStatus,
  onToast,
}: AdminRequestsTabProps) {
  const [borrowFilter, setBorrowFilter] = useState<'all' | 'borrowed' | 'overdue' | 'returned'>(
    'all',
  );
  const [searchTerm, setSearchTerm] = useState('');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [rejectingBorrowId, setRejectingBorrowId] = useState<string | null>(null);

  const overdueCount = allBorrowings.filter((b) => getOverdueDays(b) > 0).length;
  const activeBorrowCount = allBorrowings.filter(
    (b) => b.status === 'borrowed' || b.status === 'overdue',
  ).length;

  const statusFiltered = allBorrowings.filter((b) => {
    const eff = getEffectiveBorrowStatus(b);
    if (borrowFilter === 'all') return true;
    if (borrowFilter === 'overdue') return eff === 'overdue';
    if (borrowFilter === 'borrowed') return b.status === 'borrowed' || b.status === 'overdue';
    return b.status === 'returned';
  });

  const filteredBorrowings = filterBorrowingsBySearchAndDate(statusFiltered, {
    search: searchTerm,
    dateFrom,
    dateTo,
  });

  const hasExtraFilter = Boolean(searchTerm.trim() || dateFrom || dateTo);

  const handleCopyReminder = async (borrow: Borrowing) => {
    const text = buildOverdueReminderText(borrow, getOverdueDays(borrow));
    try {
      await navigator.clipboard.writeText(text);
      onToast('คัดลอกข้อความทวงคืนแล้ว นำไปวางส่งใน LINE ได้ทันที', 'success');
    } catch {
      onToast('ไม่สามารถคัดลอกอัตโนมัติได้ กรุณาตรวจสอบสิทธิ์ Clipboard', 'warning');
    }
  };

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
            <IconDownload size={14} />
            <span>Export CSV</span>
          </button>
        )}
      </div>

      <div className="requests-filter-bar">
        <div className="search-input-wrap" style={{ maxWidth: '320px' }}>
          <span className="search-input-icon" aria-hidden="true">
            <IconSearch size={15} />
          </span>
          <input
            type="search"
            className="search-input"
            style={{ paddingRight: '14px' }}
            placeholder="ค้นหาผู้ยืม อุปกรณ์ หรือ Serial..."
            aria-label="ค้นหารายการยืม-คืน"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
          />
        </div>

        <label className="date-filter-field">
          <span>ตั้งแต่</span>
          <input
            type="date"
            className="form-input"
            aria-label="วันที่เริ่มต้น"
            value={dateFrom}
            onChange={(e) => setDateFrom(e.target.value)}
          />
        </label>

        <label className="date-filter-field">
          <span>ถึง</span>
          <input
            type="date"
            className="form-input"
            aria-label="วันที่สิ้นสุด"
            value={dateTo}
            onChange={(e) => setDateTo(e.target.value)}
          />
        </label>

        {hasExtraFilter && (
          <button
            type="button"
            className="btn-sm btn-edit"
            onClick={() => {
              setSearchTerm('');
              setDateFrom('');
              setDateTo('');
            }}
          >
            ล้างตัวกรอง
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
                          <div style={{ fontSize: '11px', color: 'var(--color-text-secondary)' }}>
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
                          {item.serialNumber ? (
                            <span className="font-mono" style={{ fontSize: '12px' }}>
                              {' '}
                              [{item.serialNumber}]
                            </span>
                          ) : (
                            ''
                          )}{' '}
                          <span
                            className="font-mono"
                            style={{ color: 'var(--color-text-secondary)', fontSize: '12px' }}
                          >
                            (x{item.quantity})
                          </span>
                        </div>
                      ))}
                    </td>
                    <td>
                      <div style={{ fontSize: '12px' }}>เริ่ม: {formatDate(borrow.borrowDate)}</div>
                      <div
                        style={{
                          fontSize: '12px',
                          color: overdueDays > 0 ? 'var(--color-danger)' : 'var(--color-warning)',
                          fontWeight: overdueDays > 0 ? 600 : 400,
                        }}
                      >
                        คืน: {formatDate(borrow.expectedReturnDate)}
                      </div>
                    </td>
                    <td style={{ fontSize: '13px', maxWidth: '200px', wordBreak: 'break-word' }}>
                      {borrow.reason}
                    </td>
                    <td>
                      <span className={getStatusClass(effectiveStatus)}>
                        <span className="status-dot" aria-hidden="true" />
                        {getStatusText(effectiveStatus, overdueDays)}
                      </span>
                    </td>
                    <td>
                      <div className="action-buttons">
                        {borrow.status === 'pending' && (
                          <>
                            <button
                              type="button"
                              className="btn-sm btn-approve"
                              onClick={() => onUpdateBorrowStatus(borrow._id, 'approved')}
                            >
                              อนุมัติ
                            </button>
                            <button
                              type="button"
                              className="btn-sm btn-reject"
                              onClick={() => setRejectingBorrowId(borrow._id)}
                            >
                              ปฏิเสธ
                            </button>
                          </>
                        )}
                        {borrow.status === 'approved' && (
                          <button
                            type="button"
                            className="btn-sm btn-approve"
                            onClick={() => onUpdateBorrowStatus(borrow._id, 'borrowed')}
                          >
                            ส่งมอบของแล้ว
                          </button>
                        )}
                        {(borrow.status === 'borrowed' || borrow.status === 'overdue') && (
                          <>
                            <button
                              type="button"
                              className="btn-sm btn-edit"
                              title="คัดลอกข้อความทวงคืนสำหรับ LINE"
                              onClick={() => void handleCopyReminder(borrow)}
                            >
                              <IconCopy size={13} />
                              <span>คัดลอกทวงของ</span>
                            </button>
                            <button
                              type="button"
                              className="btn-sm btn-approve"
                              onClick={() => onUpdateBorrowStatus(borrow._id, 'returned')}
                            >
                              รับคืนพัสดุ
                            </button>
                          </>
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

      {rejectingBorrowId && (
        <ConfirmModal
          title="ปฏิเสธคำขอยืม"
          message="กรุณาระบุเหตุผลการปฏิเสธคำขอ (ถ้ามี)"
          inputLabel="เหตุผล / หมายเหตุ"
          inputPlaceholder="เช่น อุปกรณ์กำลังซ่อมบำรุง..."
          confirmLabel="ยืนยันปฏิเสธ"
          danger
          onCancel={() => setRejectingBorrowId(null)}
          onConfirm={(note) => {
            const targetId = rejectingBorrowId;
            setRejectingBorrowId(null);
            onUpdateBorrowStatus(targetId, 'rejected', (note ?? '').trim());
          }}
        />
      )}
    </div>
  );
}
