import { useState } from 'react';
import type { Item } from '../lib/db';
import { getCategoryLabel, sanitizeImageUrl } from '../utils/format';

interface InventoryPageProps {
  items: Item[];
  userName?: string;
  onSelectItem: (itemId: string) => void;
}

const PAGE_SIZE = 24;

export function InventoryPage({ items, userName, onSelectItem }: InventoryPageProps) {
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<string>('all');
  const [onlyAvailable, setOnlyAvailable] = useState(false);
  const [visibleCount, setVisibleCount] = useState(PAGE_SIZE);

  const categories = Array.from(new Set(items.map((item) => item.category)));

  const filteredItems = items.filter((item) => {
    if (onlyAvailable && item.availableQuantity <= 0) return false;
    if (selectedCategory !== 'all' && item.category !== selectedCategory) return false;
    const term = searchTerm.trim().toLowerCase();
    if (!term) return true;
    return (
      item.name.toLowerCase().includes(term) ||
      (item.description && item.description.toLowerCase().includes(term)) ||
      (item.location && item.location.toLowerCase().includes(term))
    );
  });

  const visibleItems = filteredItems.slice(0, visibleCount);
  const hasMore = visibleItems.length < filteredItems.length;
  const hasAnyThumb = visibleItems.some((item) => Boolean(sanitizeImageUrl(item.imageUrl)));

  const readyItems = items.filter((item) => item.availableQuantity > 0).length;
  const totalAvailableUnits = items.reduce((sum, item) => sum + item.availableQuantity, 0);

  return (
    <div>
      <div className="page-header" style={{ marginBottom: '16px' }}>
        <div>
          <h1 className="page-title">{userName ? `สวัสดี, ${userName}` : 'รายการอุปกรณ์'}</h1>
          <p className="page-subtitle">เลือกดูและยืมพัสดุอุปกรณ์ที่มีในระบบ</p>
        </div>
        <div className="search-filter-bar">
          <input
            type="text"
            className="search-input"
            placeholder="ค้นหาชื่อ รายละเอียด หรือสถานที่..."
            value={searchTerm}
            onChange={(e) => {
              setSearchTerm(e.target.value);
              setVisibleCount(PAGE_SIZE);
            }}
          />
        </div>
      </div>

      {/* Compact single-row stats bar (stays horizontal even on mobile) */}
      <div className="stats-bar" aria-label="สรุปคลังอุปกรณ์">
        <div className="stats-bar-item">
          <span className="stats-bar-value">{items.length}</span>
          <span className="stats-bar-label">รายการทั้งหมด</span>
        </div>
        <div className="stats-bar-item">
          <span className="stats-bar-value accent">{readyItems}</span>
          <span className="stats-bar-label">พร้อมให้ยืม</span>
        </div>
        <div className="stats-bar-item">
          <span className="stats-bar-value">{totalAvailableUnits}</span>
          <span className="stats-bar-label">ชิ้นคงเหลือ</span>
        </div>
      </div>

      <div className="filter-chips" role="group" aria-label="ตัวกรองอุปกรณ์">
        <button
          type="button"
          className={`filter-chip ${onlyAvailable ? 'active' : ''}`}
          onClick={() => {
            setOnlyAvailable((v) => !v);
            setVisibleCount(PAGE_SIZE);
          }}
        >
          พร้อมยืมเท่านั้น ({readyItems})
        </button>
        {categories.length > 1 && (
          <>
            <button
              type="button"
              className={`filter-chip ${selectedCategory === 'all' ? 'active' : ''}`}
              onClick={() => {
                setSelectedCategory('all');
                setVisibleCount(PAGE_SIZE);
              }}
            >
              ทุกหมวด ({items.length})
            </button>
            {categories.map((cat) => (
              <button
                key={cat}
                type="button"
                className={`filter-chip ${selectedCategory === cat ? 'active' : ''}`}
                onClick={() => {
                  setSelectedCategory(cat);
                  setVisibleCount(PAGE_SIZE);
                }}
              >
                {getCategoryLabel(cat)} ({items.filter((i) => i.category === cat).length})
              </button>
            ))}
          </>
        )}
      </div>

      {filteredItems.length === 0 ? (
        <div className="empty-state">
          <div className="empty-state-icon">📦</div>
          <h3>ไม่พบพัสดุที่ค้นหา</h3>
          <p>ลองเปลี่ยนคำค้นหาหรือยกเลิกตัวกรอง</p>
        </div>
      ) : (
        <>
          <div className="item-grid">
            {visibleItems.map((item) => {
              const safeImg = sanitizeImageUrl(item.imageUrl);
              return (
                <div key={item._id} className="item-card" onClick={() => onSelectItem(item._id)}>
                  {safeImg ? (
                    <img src={safeImg} alt={item.name} className="item-card-thumb" loading="lazy" />
                  ) : hasAnyThumb ? (
                    <div className="item-card-thumb item-card-thumb-placeholder" aria-hidden="true">
                      <svg
                        width="32"
                        height="32"
                        viewBox="0 0 24 24"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="1.5"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      >
                        <path d="M21 16V8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16z" />
                        <polyline points="3.27 6.96 12 12.01 20.73 6.96" />
                        <line x1="12" y1="22.08" x2="12" y2="12" />
                      </svg>
                      <span>ไม่มีรูปภาพ</span>
                    </div>
                  ) : null}
                  <div className="item-card-header">
                    <span className="item-category-badge">{getCategoryLabel(item.category)}</span>
                    <span
                      className={
                        item.availableQuantity > 0
                          ? 'status-badge available'
                          : 'status-badge unavailable'
                      }
                    >
                      {item.availableQuantity > 0 ? 'ว่าง' : 'หมด'}
                    </span>
                  </div>
                  <h3 className="item-card-title">{item.name}</h3>
                  <p className="item-card-desc">
                    {item.description || 'ไม่มีคำอธิบายสำหรับสินค้านี้'}
                  </p>
                  <div className="item-card-footer">
                    <div className="item-qty">
                      <span>คงเหลือ: </span>
                      {item.availableQuantity} / {item.totalQuantity} {item.unit}
                    </div>
                    <span className="item-card-action">รายละเอียด →</span>
                  </div>
                </div>
              );
            })}
          </div>

          {hasMore && (
            <div style={{ textAlign: 'center', marginTop: '20px' }}>
              <button
                type="button"
                className="btn-sm btn-edit"
                style={{ padding: '10px 24px', fontSize: '14px' }}
                onClick={() => setVisibleCount((c) => c + PAGE_SIZE)}
              >
                แสดงเพิ่มเติม ({visibleItems.length} / {filteredItems.length})
              </button>
            </div>
          )}
        </>
      )}
    </div>
  );
}
