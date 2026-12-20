import { useId, useState, type FormEvent } from 'react';
import { ConfirmModal } from '../components/ConfirmModal';
import {
  IconCheckCircle,
  IconClock,
  IconHistory,
  IconPackage,
  IconRotateCcw,
  IconX,
} from '../components/Icons';
import { ModalDialog } from '../components/ModalDialog';
import type { Borrowing } from '../lib/db';
import { ReturnConditionModal } from '../components/ReturnConditionModal';
import { formatLocalDateInput } from '../utils/borrowPresets';
import {
  formatDate,
  getDueCountdown,
  getEffectiveBorrowStatus,
  getOverdueDays,
  getStatusClass,
  getStatusText,
} from '../utils/format';

interface MyBorrowingsPageProps {
  borrowings: Borrowing[];
  loading: boolean;
  onReturn: (
    borrowingId: string,
    unitId?: string,
    condition?: 'normal' | 'damaged',
    returnNote?: string,
  ) => Promise<void>;
  onExtend: (borrowingId: string, newExpectedReturnDate: string, reason?: string) => Promise<void>;
  onBatchReturn?: (borrowingIds: string[]) => Promise<void>;
  onBorrowAgain?: (borrow: Borrowing) => void;
  onBrowseInventory?: () => void;
}

function addDaysToIsoDate(baseIso: string, days: number): string {
  const base = new Date(baseIso);
  const start = Number.isNaN(base.getTime()) || base < new Date() ? new Date() : base;
  const next = new Date(start.getTime() + days * 86_400_000);
  return next.toISOString().slice(0, 10);
}

export function MyBorrowingsPage({
  borrowings,
  loading,
  onReturn,
  onExtend,
  onBatchReturn,
  onBorrowAgain,
  onBrowseInventory,
}: MyBorrowingsPageProps) {
  const extendTitleId = useId();
  const [activeTab, setActiveTab] = useState<'active' | 'history'>('active');
  const [returningBorrow, setReturningBorrow] = useState<Borrowing | null>(null);
  const [extendingBorrow, setExtendingBorrow] = useState<Borrowing | null>(null);
  const [extendDate, setExtendDate] = useState('');
  const [extendReason, setExtendReason] = useState('');
  const [batchMode, setBatchMode] = useState(false);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(() => new Set());
  const [confirmBatchReturn, setConfirmBatchReturn] = useState(false);

  const openExtendModal = (borrow: Borrowing) => {
    setExtendingBorrow(borrow);
    setExtendDate(addDaysToIsoDate(borrow.expectedReturnDate, 3));
    setExtendReason('');
  };

  const handleExtendSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!extendingBorrow || !extendDate) return;
    const id = extendingBorrow._id;
    setExtendingBorrow(null);
    await onExtend(id, extendDate, extendReason);
  };

  const todayStr = formatLocalDateInput(new Date());
  const activeList = borrowings.filter(
    (b) =>
      b.status === 'borrowed' ||
      b.status === 'overdue' ||
      b.status === 'pending' ||
      b.status === 'approved',
  );
  const returnableActiveIds = activeList
    .filter((b) => b.status === 'borrowed' || b.status === 'overdue')
    .map((b) => b._id);
  const validSelectedIds = returnableActiveIds.filter((id) => selectedIds.has(id));
  const historyList = borrowings.filter((b) => b.status === 'returned' || b.status === 'rejected');
  const visibleList = activeTab === 'active' ? activeList : historyList;

  const toggleSelectBorrow = (id: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  return (
    <div>
      <div className="page-header">
        <div>
          <h1 className="page-title">ประวัติการยืมสินค้าของฉัน</h1>
          <p className="page-subtitle">
            แยกดูรายการที่กำลังยืมกับรายการที่คืนแล้ว กดเลื่อนวันคืนหรือคืนอุปกรณ์ได้ทันที
          </p>
        </div>
      </div>

      <div className="borrowings-toolbar">
        <div className="borrowings-tabs" role="tablist" aria-label="ตัวกรองประวัติการยืม">
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'active'}
            className={`borrowings-tab ${activeTab === 'active' ? 'active' : ''}`}
            onClick={() => setActiveTab('active')}
          >
            <span>กำลังยืมอยู่</span>
            <span className="borrowings-tab-count font-mono">{activeList.length}</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'history'}
            className={`borrowings-tab ${activeTab === 'history' ? 'active' : ''}`}
            onClick={() => {
              setActiveTab('history');
              setBatchMode(false);
            }}
          >
            <span>ประวัติที่คืนแล้ว</span>
            <span className="borrowings-tab-count font-mono">{historyList.length}</span>
          </button>
        </div>

        {activeTab === 'active' && onBatchReturn && returnableActiveIds.length > 1 && (
          <div className="batch-return-bar">
            {!batchMode ? (
              <button
                type="button"
                className="btn-sm btn-edit"
                onClick={() => {
                  setBatchMode(true);
                  setSelectedIds(new Set());
                }}
              >
                <IconCheckCircle size={14} />
                <span>เลือกคืนหลายรายการ</span>
              </button>
            ) : (
              <>
                <button
                  type="button"
                  className="btn-sm btn-edit"
                  onClick={() =>
                    setSelectedIds(
                      validSelectedIds.length === returnableActiveIds.length
                        ? new Set()
                        : new Set(returnableActiveIds),
                    )
                  }
                >
                  {validSelectedIds.length === returnableActiveIds.length
                    ? 'ยกเลิกเลือกทั้งหมด'
                    : `เลือกทั้งหมด (${returnableActiveIds.length})`}
                </button>
                <button
                  type="button"
                  className="btn-sm btn-approve"
                  disabled={loading || validSelectedIds.length === 0}
                  onClick={() => setConfirmBatchReturn(true)}
                >
                  คืนที่เลือก ({validSelectedIds.length})
                </button>
                <button
                  type="button"
                  className="btn-sm btn-reject"
                  onClick={() => {
                    setBatchMode(false);
                    setSelectedIds(new Set());
                  }}
                >
                  ยกเลิก
                </button>
              </>
            )}
          </div>
        )}
      </div>

      {visibleList.length === 0 ? (
        <div className="empty-state">
          <div className="empty-state-icon" aria-hidden="true">
            <IconHistory size={24} />
          </div>
          <h3>
            {activeTab === 'active'
              ? 'ไม่มีอุปกรณ์ค้างยืมในขณะนี้'
              : 'ยังไม่มีประวัติการคืนอุปกรณ์'}
          </h3>
          <p>
            {activeTab === 'active'
              ? 'หากต้องการยืมอุปกรณ์ สามารถเลือกจากคลังหรือสแกน QR ได้ทันที'
              : 'รายการที่คุณคืนเรียบร้อยแล้วจะถูกเก็บไว้เป็นประวัติที่นี่'}
          </p>
          {activeTab === 'active' && onBrowseInventory && (
            <button
              type="button"
              className="form-submit-btn"
              style={{ width: 'auto', marginTop: '16px', padding: '10px 22px' }}
              onClick={onBrowseInventory}
            >
              <IconPackage size={16} />
              <span>ไปเลือกดูอุปกรณ์</span>
            </button>
          )}
        </div>
      ) : (
        <div className="borrowings-list">
          {visibleList.map((borrow) => {
            const overdueDays = getOverdueDays(borrow);
            const effectiveStatus = getEffectiveBorrowStatus(borrow);
            const isActiveBorrow = borrow.status === 'borrowed' || borrow.status === 'overdue';
            const countdown =
              isActiveBorrow && overdueDays === 0
                ? getDueCountdown(borrow.expectedReturnDate)
                : null;
            const isSelected = batchMode && isActiveBorrow && selectedIds.has(borrow._id);
            return (
              <div key={borrow._id} className={`borrowing-card ${isSelected ? 'is-selected' : ''}`}>
                {batchMode && isActiveBorrow && (
                  <label
                    className="borrowing-checkbox-wrap"
                    aria-label="เลือกรายการเพื่อคืนพร้อมกัน"
                  >
                    <input
                      type="checkbox"
                      checked={selectedIds.has(borrow._id)}
                      onChange={() => toggleSelectBorrow(borrow._id)}
                    />
                  </label>
                )}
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
                      className="inline-icon"
                      style={
                        overdueDays > 0
                          ? { color: 'var(--color-danger)', fontWeight: 600 }
                          : undefined
                      }
                    >
                      <IconClock size={13} />
                      <span>กำหนดคืน: {formatDate(borrow.expectedReturnDate)}</span>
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
                        borderLeft: '2px solid var(--border-strong)',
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
                  style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}
                >
                  {countdown && (
                    <span className={`due-pill ${countdown.tone}`}>{countdown.label}</span>
                  )}
                  <span className={getStatusClass(effectiveStatus)}>
                    <span className="status-dot" aria-hidden="true" />
                    {getStatusText(effectiveStatus, overdueDays)}
                  </span>
                  {isActiveBorrow && !batchMode && (
                    <>
                      <button
                        type="button"
                        className="btn-sm btn-edit"
                        disabled={loading}
                        onClick={() => openExtendModal(borrow)}
                      >
                        เลื่อนวันคืน
                      </button>
                      <button
                        type="button"
                        className="btn-sm btn-approve"
                        disabled={loading}
                        onClick={() => setReturningBorrow(borrow)}
                      >
                        คืนอุปกรณ์
                      </button>
                    </>
                  )}
                  {!isActiveBorrow && borrow.status === 'returned' && onBorrowAgain && (
                    <button
                      type="button"
                      className="btn-sm btn-edit"
                      disabled={loading}
                      onClick={() => onBorrowAgain(borrow)}
                    >
                      <IconRotateCcw size={13} />
                      <span>ยืมซ้ำ</span>
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {confirmBatchReturn && onBatchReturn && (
        <ConfirmModal
          title={`ยืนยันคืนพร้อมกัน ${validSelectedIds.length} รายการ`}
          message="รายการที่เลือกทั้งหมดจะถูกบันทึกคืนในสภาพปกติ (หากมีชิ้นที่ชำรุด กรุณากดคืนแยกทีละรายการเพื่อแจ้งซ่อมบำรุง)"
          confirmLabel="ยืนยันคืนทั้งหมด"
          loading={loading}
          onCancel={() => setConfirmBatchReturn(false)}
          onConfirm={async () => {
            const ids = [...validSelectedIds];
            setConfirmBatchReturn(false);
            setBatchMode(false);
            setSelectedIds(new Set());
            await onBatchReturn(ids);
          }}
        />
      )}

      {returningBorrow && (
        <ReturnConditionModal
          itemLabel={returningBorrow.items
            .map((i) => `${i.itemName}${i.serialNumber ? ` [${i.serialNumber}]` : ''}`)
            .join(', ')}
          loading={loading}
          onClose={() => setReturningBorrow(null)}
          onConfirm={async (condition, note) => {
            const targetId = returningBorrow._id;
            setReturningBorrow(null);
            await onReturn(targetId, undefined, condition, note);
          }}
        />
      )}

      {extendingBorrow && (
        <ModalDialog
          open
          onClose={() => setExtendingBorrow(null)}
          ariaLabelledBy={extendTitleId}
          maxWidth="420px"
          disableClose={loading}
        >
          <div className="modal-header">
            <h1 id={extendTitleId} className="modal-title">
              เลื่อนวันกำหนดคืน
            </h1>
            <button
              type="button"
              className="close-btn"
              aria-label="ปิด"
              onClick={() => setExtendingBorrow(null)}
            >
              <IconX size={18} />
            </button>
          </div>
          <p
            style={{
              fontSize: '13px',
              color: 'var(--color-text-secondary)',
              marginBottom: '14px',
            }}
          >
            รายการ:{' '}
            <strong style={{ color: 'var(--color-text-primary)' }}>
              {extendingBorrow.items.map((i) => i.itemName).join(', ')}
            </strong>
          </p>
          <form onSubmit={handleExtendSubmit}>
            <div className="filter-chips" style={{ marginBottom: '12px' }}>
              <button
                type="button"
                className="filter-chip"
                onClick={() =>
                  setExtendDate(addDaysToIsoDate(extendingBorrow.expectedReturnDate, 3))
                }
              >
                +3 วัน
              </button>
              <button
                type="button"
                className="filter-chip"
                onClick={() =>
                  setExtendDate(addDaysToIsoDate(extendingBorrow.expectedReturnDate, 7))
                }
              >
                +7 วัน
              </button>
              <button
                type="button"
                className="filter-chip"
                onClick={() =>
                  setExtendDate(addDaysToIsoDate(extendingBorrow.expectedReturnDate, 14))
                }
              >
                +14 วัน
              </button>
            </div>
            <div className="form-group">
              <label className="form-label">วันกำหนดคืนใหม่ *</label>
              <input
                type="date"
                className="form-input"
                required
                autoFocus
                min={todayStr}
                value={extendDate}
                onChange={(e) => setExtendDate(e.target.value)}
              />
            </div>
            <div className="form-group">
              <label className="form-label">เหตุผลการเลื่อน (ถ้ามี)</label>
              <input
                type="text"
                className="form-input"
                placeholder="เช่น ยังใช้งานในโปรเจกต์ไม่เสร็จ..."
                value={extendReason}
                onChange={(e) => setExtendReason(e.target.value)}
              />
            </div>
            <div className="flex-end" style={{ marginTop: '18px' }}>
              <button
                type="button"
                className="btn-sm btn-edit"
                onClick={() => setExtendingBorrow(null)}
              >
                ยกเลิก
              </button>
              <button
                type="submit"
                className="form-submit-btn"
                style={{ width: 'auto', padding: '10px 22px' }}
                disabled={loading || !extendDate}
              >
                ยืนยันเลื่อนวันคืน
              </button>
            </div>
          </form>
        </ModalDialog>
      )}
    </div>
  );
}
