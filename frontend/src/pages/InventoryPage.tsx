import { useState } from 'react';
import type { Item } from '../lib/db';
import { getCategoryLabel } from '../utils/format';

interface InventoryPageProps {
  items: Item[];
  userName?: string;
  onSelectItem: (itemId: string) => void;
}

export function InventoryPage({ items, userName, onSelectItem }: InventoryPageProps) {
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<string>('all');

  const categories = Array.from(new Set(items.map((item) => item.category)));

  const filteredItems = items.filter((item) => {
    const matchesCategory = selectedCategory === 'all' || item.category === selectedCategory;
    const matchesSearch =
      item.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
      (item.description && item.description.toLowerCase().includes(searchTerm.toLowerCase()));
    return matchesCategory && matchesSearch;
  });

  const readyItems = items.filter((item) => item.availableQuantity > 0).length;
  const totalAvailableUnits = items.reduce((sum, item) => sum + item.availableQuantity, 0);

  return (
    <div>
      <div className="page-header">
        <div>
          <h1 className="page-title">{userName ? `สวัสดี, ${userName}` : 'รายการอุปกรณ์'}</h1>
          <p className="page-subtitle">เลือกดูและส่งคำขอยืมพัสดุอุปกรณ์ที่มีในระบบ</p>
        </div>
        <div className="search-filter-bar">
          <input
            type="text"
            className="search-input"
            placeholder="ค้นหาอุปกรณ์ตามชื่อหรือรายละเอียด..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
          />
        </div>
      </div>

      <div className="kpi-grid">
        <div className="kpi-card mint">
          <div className="kpi-icon" aria-hidden="true">
            <svg
              width="20"
              height="20"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
            >
              <path d="M21 8l-9-5-9 5v8l9 5 9-5V8z" />
              <path d="M3.3 7L12 12l8.7-5M12 22V12" />
            </svg>
          </div>
          <div>
            <div className="kpi-value">{items.length}</div>
            <div className="kpi-label">รายการอุปกรณ์ทั้งหมด</div>
          </div>
        </div>

        <div className="kpi-card sage">
          <div className="kpi-icon" aria-hidden="true">
            <svg
              width="20"
              height="20"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
            >
              <path d="M20 6L9 17l-5-5" />
            </svg>
          </div>
          <div>
            <div className="kpi-value">{readyItems}</div>
            <div className="kpi-label">รายการที่พร้อมให้ยืม</div>
          </div>
        </div>

        <div className="kpi-card">
          <div className="kpi-icon" aria-hidden="true">
            <svg
              width="20"
              height="20"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
            >
              <circle cx="12" cy="12" r="9" />
              <path d="M8 12h8M12 8v8" />
            </svg>
          </div>
          <div>
            <div className="kpi-value">{totalAvailableUnits}</div>
            <div className="kpi-label">จำนวนชิ้นคงเหลือรวม</div>
          </div>
        </div>
      </div>

      {categories.length > 1 && (
        <div className="filter-chips" role="group" aria-label="กรองตามหมวดหมู่">
          <button
            type="button"
            className={`filter-chip ${selectedCategory === 'all' ? 'active' : ''}`}
            onClick={() => setSelectedCategory('all')}
          >
            ทั้งหมด ({items.length})
          </button>
          {categories.map((cat) => (
            <button
              key={cat}
              type="button"
              className={`filter-chip ${selectedCategory === cat ? 'active' : ''}`}
              onClick={() => setSelectedCategory(cat)}
            >
              {getCategoryLabel(cat)} ({items.filter((i) => i.category === cat).length})
            </button>
          ))}
        </div>
      )}

      {filteredItems.length === 0 ? (
        <div className="empty-state">
          <div className="empty-state-icon">📦</div>
          <h3>ไม่พบพัสดุที่ค้นหา</h3>
          <p>ลองใช้คำค้นหาอื่นๆ หรือเปลี่ยนหมวดหมู่ที่เลือก</p>
        </div>
      ) : (
        <div className="item-grid">
          {filteredItems.map((item) => (
            <div key={item._id} className="item-card" onClick={() => onSelectItem(item._id)}>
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
              <p className="item-card-desc">{item.description || 'ไม่มีคำอธิบายสำหรับสินค้านี้'}</p>
              <div className="item-card-footer">
                <div className="item-qty">
                  <span>คงเหลือ: </span>
                  {item.availableQuantity} / {item.totalQuantity} {item.unit}
                </div>
                <span className="item-card-action">รายละเอียด →</span>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
