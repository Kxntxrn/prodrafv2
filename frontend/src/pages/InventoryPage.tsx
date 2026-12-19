import { useState } from 'react';
import {
  IconArrowRight,
  IconGrid,
  IconList,
  IconMapPin,
  IconPackage,
  IconSearch,
} from '../components/Icons';
import type { Item } from '../lib/db';
import { getCategoryLabel, sanitizeImageUrl } from '../utils/format';

interface InventoryPageProps {
  items: Item[];
  loading?: boolean;
  userName?: string;
  onSelectItem: (itemId: string) => void;
}

const PAGE_SIZE = 24;
const VIEW_STORAGE_KEY = 'qrdiwa_inventory_view';

function readInitialView(): 'grid' | 'list' {
  try {
    return window.localStorage.getItem(VIEW_STORAGE_KEY) === 'list' ? 'list' : 'grid';
  } catch {
    return 'grid';
  }
}

export function InventoryPage({
  items,
  loading = false,
  userName,
  onSelectItem,
}: InventoryPageProps) {
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<string>('all');
  const [onlyAvailable, setOnlyAvailable] = useState(false);
  const [visibleCount, setVisibleCount] = useState(PAGE_SIZE);
  const [viewMode, setViewMode] = useState<'grid' | 'list'>(readInitialView);

  const changeViewMode = (next: 'grid' | 'list') => {
    setViewMode(next);
    try {
      window.localStorage.setItem(VIEW_STORAGE_KEY, next);
    } catch {
      // Ignore storage quota/privacy errors
    }
  };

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
      <div className="page-header">
        <div>
          <h1 className="page-title">{userName ? `สวัสดี, ${userName}` : 'คลังอุปกรณ์'}</h1>
          <p className="page-subtitle">ค้นหา เลือกดู และสแกน QR เพื่อยืมพัสดุอุปกรณ์ได้ทันที</p>
        </div>

        <div className="search-filter-bar">
          <div className="search-input-wrap">
            <span className="search-input-icon" aria-hidden="true">
              <IconSearch size={16} />
            </span>
            <input
              type="search"
              className="search-input"
              placeholder="ค้นหาชื่อ รายละเอียด หรือสถานที่..."
              aria-label="ค้นหาอุปกรณ์"
              value={searchTerm}
              onChange={(e) => {
                setSearchTerm(e.target.value);
                setVisibleCount(PAGE_SIZE);
              }}
            />
          </div>

          <div className="view-toggle" role="group" aria-label="สลับมุมมอง">
            <button
              type="button"
              className={`view-toggle-btn ${viewMode === 'grid' ? 'active' : ''}`}
              aria-label="มุมมองตาราง"
              aria-pressed={viewMode === 'grid'}
              onClick={() => changeViewMode('grid')}
            >
              <IconGrid size={16} />
            </button>
            <button
              type="button"
              className={`view-toggle-btn ${viewMode === 'list' ? 'active' : ''}`}
              aria-label="มุมมองรายการ"
              aria-pressed={viewMode === 'list'}
              onClick={() => changeViewMode('list')}
            >
              <IconList size={16} />
            </button>
          </div>
        </div>
      </div>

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
          className={`filter-chip available-chip ${onlyAvailable ? 'active' : ''}`}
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

      {loading && items.length === 0 ? (
        <div className="skeleton-grid" aria-label="กำลังโหลดรายการอุปกรณ์">
          {Array.from({ length: 6 }, (_, i) => (
            <div key={i} className="skeleton-card">
              <div className="skeleton-box" />
              <div className="skeleton-line" style={{ width: '40%' }} />
              <div className="skeleton-line" style={{ width: '75%', height: '18px' }} />
              <div className="skeleton-line" style={{ width: '90%' }} />
            </div>
          ))}
        </div>
      ) : filteredItems.length === 0 ? (
        <div className="empty-state">
          <div className="empty-state-icon" aria-hidden="true">
            <IconPackage size={24} />
          </div>
          <h3>ไม่พบพัสดุที่ค้นหา</h3>
          <p>ลองเปลี่ยนคำค้นหาหรือยกเลิกตัวกรอง</p>
        </div>
      ) : (
        <>
          {viewMode === 'grid' ? (
            <div className="item-grid">
              {visibleItems.map((item) => {
                const safeImg = sanitizeImageUrl(item.imageUrl);
                const available = item.availableQuantity > 0;
                return (
                  <button
                    key={item._id}
                    type="button"
                    className="item-card"
                    onClick={() => onSelectItem(item._id)}
                  >
                    {safeImg ? (
                      <img
                        src={safeImg}
                        alt={item.name}
                        className="item-card-thumb"
                        loading="lazy"
                      />
                    ) : hasAnyThumb ? (
                      <div
                        className="item-card-thumb item-card-thumb-placeholder"
                        aria-hidden="true"
                      >
                        <IconPackage size={26} />
                        <span>ไม่มีรูปภาพ</span>
                      </div>
                    ) : null}
                    <div className="item-card-header">
                      <span className="item-category-badge">{getCategoryLabel(item.category)}</span>
                      <span className={`status-badge ${available ? 'available' : 'unavailable'}`}>
                        <span className="status-dot" aria-hidden="true" />
                        {available ? 'ว่าง' : 'หมด'}
                      </span>
                    </div>
                    <h3 className="item-card-title">{item.name}</h3>
                    <p className="item-card-desc">
                      {item.description || 'ไม่มีคำอธิบายสำหรับสินค้านี้'}
                    </p>
                    {item.location && (
                      <div className="item-card-location">
                        <IconMapPin size={13} />
                        <span>{item.location}</span>
                      </div>
                    )}
                    <div className="item-card-footer">
                      <div className="item-qty">
                        <span>คงเหลือ </span>
                        {item.availableQuantity} / {item.totalQuantity} {item.unit}
                      </div>
                      <span className="item-card-action">
                        รายละเอียด
                        <IconArrowRight size={14} />
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>
          ) : (
            <div className="item-list">
              {visibleItems.map((item) => {
                const safeImg = sanitizeImageUrl(item.imageUrl);
                const available = item.availableQuantity > 0;
                return (
                  <button
                    key={item._id}
                    type="button"
                    className="item-list-row"
                    onClick={() => onSelectItem(item._id)}
                  >
                    {safeImg ? (
                      <img
                        src={safeImg}
                        alt={item.name}
                        className="item-list-thumb"
                        loading="lazy"
                      />
                    ) : (
                      <div className="item-list-thumb" aria-hidden="true">
                        <IconPackage size={20} />
                      </div>
                    )}
                    <div className="item-list-main">
                      <div className="item-list-title-row">
                        <span className="item-list-title">{item.name}</span>
                        <span className="item-category-badge">
                          {getCategoryLabel(item.category)}
                        </span>
                      </div>
                      <div className="item-list-sub">
                        {item.location ? `${item.location} · ` : ''}
                        {item.description || 'ไม่มีคำอธิบายสำหรับสินค้านี้'}
                      </div>
                    </div>
                    <div className="item-list-meta">
                      <div className="item-qty">
                        {item.availableQuantity} / {item.totalQuantity} <span>{item.unit}</span>
                      </div>
                      <span className={`status-badge ${available ? 'available' : 'unavailable'}`}>
                        <span className="status-dot" aria-hidden="true" />
                        {available ? 'ว่าง' : 'หมด'}
                      </span>
                      <span className="item-card-action" aria-hidden="true">
                        <IconArrowRight size={15} />
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>
          )}

          {hasMore && (
            <div style={{ textAlign: 'center', marginTop: '20px' }}>
              <button
                type="button"
                className="btn-sm btn-edit"
                style={{ padding: '9px 22px', fontSize: '13.5px' }}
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
