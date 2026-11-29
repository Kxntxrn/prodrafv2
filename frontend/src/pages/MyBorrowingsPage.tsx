import type { Borrowing } from '../lib/db';
import {
  formatDate,
  getEffectiveBorrowStatus,
  getOverdueDays,
  getStatusClass,
  getStatusText,
} from '../utils/format';

interface MyBorrowingsPageProps {
  borrowings: Borrowing[];
  loading: boolean;
  onReturn: (borrowingId: string) => Promise<void>;
}

export function MyBorrowingsPage({ borrowings, loading, onReturn }: MyBorrowingsPageProps) {
  return (
    <div>
      <div className="page-header">
        <div>
          <h1 className="page-title">ประวัติการยืมสินค้าของฉัน</h1>
          <p className="page-subtitle">แสดงรายการยืมและกดคืนอุปกรณ์ได้ด้วยตัวเองทันที</p>
        </div>
      </div>

      {borrowings.length === 0 ? (
        <div className="empty-state">
          <div className="empty-state-icon">📜</div>
          <h3>ยังไม่มีประวัติการยืม</h3>
          <p>รายการที่คุณยืมทั้งหมดจะบันทึกและแสดงสถานะที่นี่</p>
        </div>
      ) : (
        <div className="borrowings-list">
          {borrowings.map((borrow) => {
            const overdueDays = getOverdueDays(borrow);
            const effectiveStatus = getEffectiveBorrowStatus(borrow);
            return (
              <div key={borrow._id} className="borrowing-card">
                <div className="borrowing-info">
                  <div className="borrowing-items-title">
                    {borrow.items
                      .map(
                        (item) =>
                          `${item.itemName}${item.serialNumber ? ` [${item.serialNumber}]` : ''} (จำนวน ${item.quantity} ชิ้น)`,
                      )
                      .join(', ')}
                  </div>
                  <div className="borrowing-meta">
                    <span>ยืมเมื่อ: {formatDate(borrow.createdAt)}</span>
                    <span
                      style={
                        overdueDays > 0
                          ? { color: 'var(--color-danger)', fontWeight: 600 }
                          : undefined
                      }
                    >
                      กำหนดคืน: {formatDate(borrow.expectedReturnDate)}
                    </span>
                    {borrow.actualReturnDate && (
                      <span style={{ color: 'var(--color-success)' }}>
                        คืนจริงเมื่อ: {formatDate(borrow.actualReturnDate)}
                      </span>
                    )}
                    <span>เหตุผล: {borrow.reason}</span>
                  </div>
                  {borrow.notes && (
                    <div
                      style={{
                        fontSize: '13px',
                        marginTop: '6px',
                        padding: '6px 12px',
                        background: 'var(--bg-subtle)',
                        borderRadius: '6px',
                        borderLeft: '2px solid var(--color-primary)',
                      }}
                    >
                      หมายเหตุ:{' '}
                      <span style={{ color: 'var(--color-text-primary)', fontWeight: 500 }}>
                        {borrow.notes}
                      </span>
                    </div>
                  )}
                </div>
                <div
                  style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}
                >
                  <span className={getStatusClass(effectiveStatus)}>
                    {getStatusText(effectiveStatus, overdueDays)}
                  </span>
                  {(borrow.status === 'borrowed' || borrow.status === 'overdue') && (
                    <button
                      className="btn-sm btn-approve"
                      disabled={loading}
                      onClick={() => onReturn(borrow._id)}
                    >
                      คืนอุปกรณ์
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
