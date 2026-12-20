import { lazy, Suspense, useState, type ChangeEvent } from 'react';
import { ConfirmModal } from '../../components/ConfirmModal';
import {
  IconClipboardCheck,
  IconDownload,
  IconFileText,
  IconPlus,
  IconPrinter,
  IconSearch,
  IconTag,
  IconUpload,
} from '../../components/Icons';
import type { Item } from '../../lib/db';
import {
  downloadCsv,
  getCategoryLabel,
  parseItemsCsv,
  type CsvImportItemRow,
} from '../../utils/format';

const BulkQrPrintModal = lazy(() =>
  import('../../components/BulkQrPrintModal').then((m) => ({ default: m.BulkQrPrintModal })),
);
const StockAuditModal = lazy(() =>
  import('../../components/StockAuditModal').then((m) => ({ default: m.StockAuditModal })),
);

interface AdminInventoryTabProps {
  items: Item[];
  onAddItem: () => void;
  onEditItem: (item: Item) => void;
  onDeleteItem: (id: string) => void;
  onManageUnits: (item: Item) => void;
  onImportCsv: (rows: CsvImportItemRow[]) => Promise<void>;
  onToast: (message: string, type: 'success' | 'error' | 'warning') => void;
}

export function AdminInventoryTab({
  items,
  onAddItem,
  onEditItem,
  onDeleteItem,
  onManageUnits,
  onImportCsv,
  onToast,
}: AdminInventoryTabProps) {
  const [inventorySearch, setInventorySearch] = useState('');
  const [pendingCsvRows, setPendingCsvRows] = useState<CsvImportItemRow[] | null>(null);
  const [showBulkPrint, setShowBulkPrint] = useState(false);
  const [showStockAudit, setShowStockAudit] = useState(false);

  const filteredInventory = items.filter((item) => {
    const q = inventorySearch.trim().toLowerCase();
    if (!q) return true;
    return (
      item.name.toLowerCase().includes(q) ||
      getCategoryLabel(item.category).toLowerCase().includes(q) ||
      item.category.toLowerCase().includes(q) ||
      (item.location && item.location.toLowerCase().includes(q)) ||
      (item.description && item.description.toLowerCase().includes(q))
    );
  });

  const handleExportInventoryCsv = () => {
    const rows = filteredInventory.map((item) => [
      item.name,
      getCategoryLabel(item.category),
      String(item.availableQuantity),
      String(item.totalQuantity),
      item.unit,
      item.location || '',
      item.status === 'active'
        ? 'ใช้งานปกติ'
        : item.status === 'maintenance'
          ? 'ซ่อมบำรุง'
          : 'เลิกใช้งาน',
      item.description || '',
    ]);
    const stamp = new Date().toISOString().slice(0, 10);
    downloadCsv(
      `qrdiwa-inventory-${stamp}.csv`,
      [
        'ชื่อสินค้า',
        'หมวดหมู่',
        'พร้อมยืม',
        'ทั้งหมด',
        'หน่วยนับ',
        'สถานที่',
        'สถานะ',
        'รายละเอียด',
      ],
      rows,
    );
    onToast(`ส่งออกข้อมูลคลัง (${rows.length} รายการ) แล้ว`, 'success');
  };

  const handleDownloadCsvTemplate = () => {
    downloadCsv(
      'qrdiwa-import-template.csv',
      ['ชื่อสินค้า', 'หมวดหมู่', 'จำนวน', 'หน่วยนับ', 'สถานที่', 'รายละเอียด'],
      [
        ['ไมโครโฟนไร้สาย', 'device', '3', 'ชุด', 'ห้องโสตชั้น 2', 'พร้อมแบตเตอรี่สำรอง'],
        ['ไขควงชุดซ่อม', 'tool', '5', 'ชุด', 'ตู้ช่างชั้น 1', 'หัวแฉกและหัวแบน'],
      ],
    );
    onToast('ดาวน์โหลดไฟล์ตัวอย่าง CSV แล้ว', 'success');
  };

  const handleCsvFileChange = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const text = await file.text();
      const rows = parseItemsCsv(text);
      if (rows.length === 0) {
        onToast('ไม่พบรายการอุปกรณ์ในไฟล์ CSV', 'warning');
        return;
      }
      setPendingCsvRows(rows);
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'อ่านไฟล์ CSV ไม่สำเร็จ', 'error');
    }
  };

  return (
    <div>
      <div className="table-toolbar">
        <div className="search-input-wrap" style={{ maxWidth: '320px' }}>
          <span className="search-input-icon" aria-hidden="true">
            <IconSearch size={16} />
          </span>
          <input
            type="search"
            className="search-input"
            placeholder="ค้นหาชื่อสินค้า หมวดหมู่ หรือสถานที่..."
            aria-label="ค้นหาสินค้าในคลัง"
            value={inventorySearch}
            onChange={(e) => setInventorySearch(e.target.value)}
          />
        </div>
        <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', alignItems: 'center' }}>
          <button
            type="button"
            className="btn-sm btn-edit"
            disabled={items.length === 0}
            onClick={() => setShowStockAudit(true)}
          >
            <IconClipboardCheck size={14} />
            <span>ตรวจนับสต็อก</span>
          </button>
          <button
            type="button"
            className="btn-sm btn-edit"
            disabled={items.length === 0}
            onClick={() => setShowBulkPrint(true)}
          >
            <IconPrinter size={14} />
            <span>พิมพ์ป้าย QR รวม</span>
          </button>
          <button
            type="button"
            className="btn-sm btn-edit"
            disabled={filteredInventory.length === 0}
            onClick={handleExportInventoryCsv}
          >
            <IconDownload size={14} />
            <span>Export CSV</span>
          </button>
          <button type="button" className="btn-sm btn-edit" onClick={handleDownloadCsvTemplate}>
            <IconFileText size={14} />
            <span>ไฟล์ตัวอย่าง CSV</span>
          </button>
          <label
            className="btn-sm btn-edit"
            style={{ cursor: 'pointer', display: 'inline-flex', alignItems: 'center' }}
          >
            <IconUpload size={14} />
            <span>Import CSV</span>
            <input
              type="file"
              accept=".csv,text/csv"
              onChange={handleCsvFileChange}
              style={{ display: 'none' }}
            />
          </label>
          <button
            type="button"
            className="form-submit-btn"
            style={{ width: 'auto', padding: '7px 14px', minHeight: '34px', fontSize: '13px' }}
            onClick={onAddItem}
          >
            <IconPlus size={15} />
            <span>เพิ่มอุปกรณ์ใหม่</span>
          </button>
        </div>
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
            {filteredInventory.map((item) => (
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
                <td>{getCategoryLabel(item.category)}</td>
                <td className="font-mono">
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
                    <span className="status-dot" aria-hidden="true" />
                    {item.status === 'active'
                      ? 'ใช้งานปกติ'
                      : item.status === 'maintenance'
                        ? 'ซ่อมบำรุง'
                        : 'เลิกใช้งาน'}
                  </span>
                </td>
                <td>
                  <div className="action-buttons">
                    <button
                      type="button"
                      className="btn-sm btn-approve"
                      onClick={() => onManageUnits(item)}
                    >
                      <IconTag size={13} />
                      <span>Units / QR</span>
                    </button>
                    <button
                      type="button"
                      className="btn-sm btn-edit"
                      onClick={() => onEditItem(item)}
                    >
                      แก้ไข
                    </button>
                    <button
                      type="button"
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

      {pendingCsvRows && (
        <ConfirmModal
          title="ยืนยันการนำเข้า CSV"
          message={`พบอุปกรณ์ ${pendingCsvRows.length} รายการ ยืนยันนำเข้าและสร้าง QR Code อัตโนมัติหรือไม่?`}
          confirmLabel="นำเข้าข้อมูล"
          onCancel={() => setPendingCsvRows(null)}
          onConfirm={async () => {
            const rows = pendingCsvRows;
            setPendingCsvRows(null);
            await onImportCsv(rows);
          }}
        />
      )}

      {showBulkPrint && (
        <Suspense fallback={null}>
          <BulkQrPrintModal
            items={items}
            onClose={() => setShowBulkPrint(false)}
            onToast={onToast}
          />
        </Suspense>
      )}

      {showStockAudit && (
        <Suspense fallback={null}>
          <StockAuditModal
            items={items}
            onClose={() => setShowStockAudit(false)}
            onToast={onToast}
          />
        </Suspense>
      )}
    </div>
  );
}
