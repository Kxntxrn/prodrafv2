import { useEffect, useMemo, useRef, useState } from 'react';
import {
  CategoryIllustration,
  IconArrowRight,
  IconArrowUpDown,
  IconGrid,
  IconList,
  IconMapPin,
  IconPackage,
  IconPlus,
  IconSearch,
  IconShoppingCart,
  IconStar,
} from '../components/Icons';
import type { Item } from '../lib/db';
import { getItemReservedInCart, type CartEntry } from '../utils/cart';
import { loadFavoriteIds, saveFavoriteIds, toggleFavoriteId } from '../utils/favorites';
import { getCategoryLabel, sanitizeImageUrl } from '../utils/format';

interface InventoryPageProps {
  items: Item[];
  cart: CartEntry[];
  loading?: boolean;
  userName?: string;
  onSelectItem: (itemId: string) => void;
  onAddToCart: (item: Item) => void;
}

type SortOption = 'default' | 'available-desc' | 'available-asc' | 'name-asc';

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
  cart,
  loading = false,
  userName,
  onSelectItem,
  onAddToCart,
}: InventoryPageProps) {
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<string>('all');
  const [selectedLocation, setSelectedLocation] = useState<string>('all');
  const [sortBy, setSortBy] = useState<SortOption>('default');
  const [onlyAvailable, setOnlyAvailable] = useState(false);
  const [onlyFavorites, setOnlyFavorites] = useState(false);
  const [favoriteIds, setFavoriteIds] = useState<string[]>(() => loadFavoriteIds());
  const [visibleCount, setVisibleCount] = useState(PAGE_SIZE);
  const [viewMode, setViewMode] = useState<'grid' | 'list'>(readInitialView);
  const searchInputRef = useRef<HTMLInputElement>(null);

  const favoriteSet = useMemo(() => new Set(favoriteIds), [favoriteIds]);

  const handleToggleFavorite = (itemId: string) => {
    setFavoriteIds((prev) => {
      const next = toggleFavoriteId(prev, itemId);
      saveFavoriteIds(next);
      return next;
    });
  };

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        searchInputRef.current?.focus();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const changeViewMode = (next: 'grid' | 'list') => {
    setViewMode(next);
    try {
      window.localStorage.setItem(VIEW_STORAGE_KEY, next);
    } catch {
      // Ignore storage quota/privacy errors
    }
  };

  const categories = useMemo(
    () => Array.from(new Set(items.map((item) => item.category))),
    [items],
  );

  const locations = useMemo(
    () =>
      Array.from(new Set(items.map((item) => item.location?.trim() || '').filter(Boolean))).sort(
        (a, b) => a.localeCompare(b, 'th'),
      ),
    [items],
  );

  const hasActiveFilter =
    Boolean(searchTerm.trim()) ||
    selectedCategory !== 'all' ||
    selectedLocation !== 'all' ||
    onlyAvailable ||
    onlyFavorites ||
    sortBy !== 'default';

  const resetFilters = () => {
    setSearchTerm('');
    setSelectedCategory('all');
    setSelectedLocation('all');
    setOnlyAvailable(false);
    setOnlyFavorites(false);
    setSortBy('default');
    setVisibleCount(PAGE_SIZE);
  };

  const filteredItems = useMemo(() => {
    const term = searchTerm.trim().toLowerCase();
    const list = items.filter((item) => {
      if (onlyAvailable && item.availableQuantity <= 0) return false;
      if (onlyFavorites && !favoriteSet.has(item._id)) return false;
      if (selectedCategory !== 'all' && item.category !== selectedCategory) return false;
      if (selectedLocation !== 'all' && (item.location?.trim() || '') !== selectedLocation) {
        return false;
      }
      if (!term) return true;
      return (
        item.name.toLowerCase().includes(term) ||
        (item.description && item.description.toLowerCase().includes(term)) ||
        (item.location && item.location.toLowerCase().includes(term))
      );
    });

    if (sortBy === 'available-desc') {
      return [...list].sort((a, b) => b.availableQuantity - a.availableQuantity);
    }
    if (sortBy === 'available-asc') {
      return [...list].sort((a, b) => a.availableQuantity - b.availableQuantity);
    }
    if (sortBy === 'name-asc') {
      return [...list].sort((a, b) => a.name.localeCompare(b.name, 'th'));
    }
    if (favoriteSet.size > 0) {
      return [...list].sort((a, b) => {
        const aFav = favoriteSet.has(a._id) ? 0 : 1;
        const bFav = favoriteSet.has(b._id) ? 0 : 1;
        return aFav - bFav;
      });
    }
    return list;
  }, [
    items,
    searchTerm,
    selectedCategory,
    selectedLocation,
    onlyAvailable,
    onlyFavorites,
    favoriteSet,
    sortBy,
  ]);

  const visibleItems = filteredItems.slice(0, visibleCount);
  const hasMore = visibleItems.length < filteredItems.length;

  const readyItems = items.filter((item) => item.availableQuantity > 0).length;
  const totalAvailableUnits = items.reduce((sum, item) => sum + item.availableQuantity, 0);

  return (
    <div className="inventory-page">
      <section className="inventory-header">
        <div className="inventory-title-block">
          {userName && <p className="inventory-greeting">สวัสดี, {userName}</p>}
          <h1 className="page-title">คลังอุปกรณ์</h1>
        </div>

        <div className="stats-strip" aria-label="สรุปคลังอุปกรณ์">
          <div className="stat-card">
            <span className="stat-card-label">รายการทั้งหมด</span>
            <span className="stat-card-value tabular-nums">{items.length}</span>
          </div>
          <div className="stat-card">
            <span className="stat-card-label">พร้อมให้ยืม</span>
            <span className="stat-card-value stat-card-value-dot tabular-nums">
              <span className="status-dot-green" aria-hidden="true" />
              {readyItems}
            </span>
          </div>
          <div className="stat-card">
            <span className="stat-card-label">ชิ้นคงเหลือ</span>
            <span className="stat-card-value tabular-nums">{totalAvailableUnits}</span>
          </div>
        </div>
      </section>

      <section className="inventory-toolbar" aria-label="ค้นหาและตัวกรอง">
        <div className="inventory-toolbar-main">
          <div className="search-row">
            <div className="search-input-wrap">
              <span className="search-input-icon" aria-hidden="true">
                <IconSearch size={16} />
              </span>
              <input
                ref={searchInputRef}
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
              {!searchTerm && (
                <kbd className="search-kbd font-mono" aria-hidden="true">
                  ⌘K
                </kbd>
              )}
            </div>

            <div
              className="view-toggle view-toggle-mobile"
              role="group"
              aria-label="รูปแบบการแสดงผล"
            >
              <button
                type="button"
                className={`view-toggle-btn ${viewMode === 'grid' ? 'active' : ''}`}
                aria-label="มุมมองกริด"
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

          <span className="toolbar-divider" aria-hidden="true" />

          <div className="filter-chips" role="group" aria-label="ตัวกรองอุปกรณ์">
            <button
              type="button"
              className={`filter-chip available-chip ${onlyAvailable ? 'active' : ''}`}
              aria-pressed={onlyAvailable}
              onClick={() => {
                setOnlyAvailable((v) => !v);
                setVisibleCount(PAGE_SIZE);
              }}
            >
              <span className="status-dot-green" aria-hidden="true" />
              <span>พร้อมยืมเท่านั้น</span>
            </button>

            <button
              type="button"
              className={`filter-chip favorite-chip ${onlyFavorites ? 'active' : ''}`}
              aria-pressed={onlyFavorites}
              onClick={() => {
                setOnlyFavorites((v) => !v);
                setVisibleCount(PAGE_SIZE);
              }}
            >
              <IconStar size={13} filled={onlyFavorites} />
              <span>รายการโปรด ({favoriteIds.length})</span>
            </button>

            <button
              type="button"
              className={`filter-chip ${selectedCategory === 'all' ? 'active' : ''}`}
              aria-pressed={selectedCategory === 'all'}
              onClick={() => {
                setSelectedCategory('all');
                setVisibleCount(PAGE_SIZE);
              }}
            >
              ทุกหมวด
            </button>

            {categories.map((cat) => (
              <button
                key={cat}
                type="button"
                className={`filter-chip ${selectedCategory === cat ? 'active' : ''}`}
                aria-pressed={selectedCategory === cat}
                onClick={() => {
                  setSelectedCategory(cat);
                  setVisibleCount(PAGE_SIZE);
                }}
              >
                {getCategoryLabel(cat)}
              </button>
            ))}
          </div>
        </div>

        <div className="view-toggle view-toggle-desktop" role="group" aria-label="รูปแบบการแสดงผล">
          <button
            type="button"
            className={`view-toggle-btn ${viewMode === 'grid' ? 'active' : ''}`}
            aria-label="มุมมองกริด"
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
      </section>

      <div className="inventory-controls-row" aria-label="กรองสถานที่และเรียงลำดับ">
        {locations.length > 1 && (
          <label className="glass-select-pill">
            <IconMapPin size={13} className="glass-select-icon" />
            <select
              aria-label="กรองตามสถานที่"
              value={selectedLocation}
              onChange={(e) => {
                setSelectedLocation(e.target.value);
                setVisibleCount(PAGE_SIZE);
              }}
            >
              <option value="all">ทุกห้อง / สถานที่</option>
              {locations.map((loc) => (
                <option key={loc} value={loc}>
                  {loc}
                </option>
              ))}
            </select>
          </label>
        )}

        <label className="glass-select-pill">
          <IconArrowUpDown size={13} className="glass-select-icon" />
          <select
            aria-label="เรียงลำดับอุปกรณ์"
            value={sortBy}
            onChange={(e) => {
              setSortBy(e.target.value as SortOption);
              setVisibleCount(PAGE_SIZE);
            }}
          >
            <option value="default">เรียง: ล่าสุด</option>
            <option value="available-desc">พร้อมยืมมาก → น้อย</option>
            <option value="available-asc">ใกล้หมด → มาก</option>
            <option value="name-asc">ชื่อ ก–ฮ / A–Z</option>
          </select>
        </label>

        {hasActiveFilter && (
          <button type="button" className="filter-chip" onClick={resetFilters}>
            ล้างตัวกรอง
          </button>
        )}

        <span className="inventory-result-count font-mono">พบ {filteredItems.length} รายการ</span>
      </div>

      {loading && items.length === 0 ? (
        <div className="skeleton-grid" aria-label="กำลังโหลดรายการอุปกรณ์">
          {Array.from({ length: 6 }, (_, i) => (
            <div key={i} className="skeleton-card">
              <div className="skeleton-box" />
              <div className="skeleton-line" style={{ width: '72%', height: '16px' }} />
              <div className="skeleton-line" style={{ width: '40%' }} />
              <div className="skeleton-line skeleton-footer" />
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
          {hasActiveFilter && (
            <button
              type="button"
              className="btn-sm btn-approve"
              style={{ marginTop: '14px', padding: '8px 18px' }}
              onClick={resetFilters}
            >
              ล้างตัวกรองทั้งหมด
            </button>
          )}
        </div>
      ) : (
        <>
          {viewMode === 'grid' ? (
            <section className="item-grid" aria-label="รายการอุปกรณ์">
              {visibleItems.map((item) => {
                const safeImg = sanitizeImageUrl(item.imageUrl);
                const available = item.availableQuantity > 0;
                const isLowStock =
                  available && item.availableQuantity <= 2 && item.totalQuantity > 2;
                const inCartQty = getItemReservedInCart(cart, item._id);
                const canAddMore = available && inCartQty < item.availableQuantity;
                const isFav = favoriteSet.has(item._id);
                return (
                  <article key={item._id} className="item-card">
                    <button
                      type="button"
                      className={`card-fav-btn ${isFav ? 'active' : ''}`}
                      aria-label={
                        isFav ? `เลิกปักหมุด ${item.name}` : `ปักหมุด ${item.name} เป็นรายการโปรด`
                      }
                      aria-pressed={isFav}
                      title={isFav ? 'เลิกปักหมุด' : 'ปักหมุดรายการโปรด'}
                      onClick={() => handleToggleFavorite(item._id)}
                    >
                      <IconStar size={14} filled={isFav} />
                    </button>
                    <button
                      type="button"
                      className="item-card-main"
                      onClick={() => onSelectItem(item._id)}
                    >
                      <div className="item-card-body">
                        <div
                          className={`item-card-media ${safeImg ? 'has-photo' : ''} ${available ? '' : 'is-muted'}`}
                        >
                          {safeImg ? (
                            <img src={safeImg} alt={item.name} loading="lazy" />
                          ) : (
                            <CategoryIllustration
                              category={item.category}
                              className="item-card-svg"
                            />
                          )}
                          <span
                            className={`status-badge item-card-corner-status ${available ? 'available' : 'unavailable'}`}
                          >
                            <span className="status-dot" aria-hidden="true" />
                            {available ? 'ว่าง' : 'หมด'}
                          </span>
                        </div>

                        <div className="item-card-head">
                          <div className="item-card-heading">
                            <h2 className="item-card-title">{item.name}</h2>
                            <p className="item-card-category">{getCategoryLabel(item.category)}</p>
                          </div>
                          <span
                            className={`status-badge item-card-inline-status ${available ? 'available' : 'unavailable'}`}
                          >
                            <span className="status-dot" aria-hidden="true" />
                            {available ? 'ว่าง' : 'หมด'}
                          </span>
                        </div>
                      </div>

                      <div className="item-card-footer">
                        <span className="item-card-location">
                          <IconMapPin size={14} className="item-card-location-icon" />
                          <span className="item-card-location-text">
                            {item.location || 'ไม่ระบุสถานที่'}
                          </span>
                        </span>
                        <span
                          className={`item-qty font-mono ${!available ? 'out' : isLowStock ? 'low' : ''}`}
                        >
                          {item.availableQuantity} / {item.totalQuantity} {item.unit}
                        </span>
                      </div>
                    </button>

                    {available && (
                      <button
                        type="button"
                        className={`card-cart-btn ${inCartQty > 0 ? 'in-cart' : ''}`}
                        aria-label={`เพิ่ม ${item.name} ลงตะกร้า`}
                        title={
                          canAddMore
                            ? `เพิ่ม ${item.name} ลงตะกร้า`
                            : `เลือกครบจำนวนคงเหลือแล้ว (${inCartQty})`
                        }
                        disabled={!canAddMore}
                        onClick={() => onAddToCart(item)}
                      >
                        <IconShoppingCart size={13} />
                        {inCartQty > 0 ? (
                          <>
                            <span className="font-mono" style={{ fontSize: '11.5px' }}>
                              {inCartQty}
                            </span>
                            <IconPlus size={11} />
                          </>
                        ) : (
                          <>
                            <IconPlus size={11} />
                            <span className="card-cart-label">ใส่ตะกร้า</span>
                          </>
                        )}
                      </button>
                    )}
                  </article>
                );
              })}
            </section>
          ) : (
            <section className="item-list" aria-label="รายการอุปกรณ์">
              {visibleItems.map((item) => {
                const safeImg = sanitizeImageUrl(item.imageUrl);
                const available = item.availableQuantity > 0;
                const isLowStock =
                  available && item.availableQuantity <= 2 && item.totalQuantity > 2;
                const inCartQty = getItemReservedInCart(cart, item._id);
                const canAddMore = available && inCartQty < item.availableQuantity;
                const isFav = favoriteSet.has(item._id);
                return (
                  <div key={item._id} className="item-list-row">
                    <button
                      type="button"
                      className={`list-fav-btn ${isFav ? 'active' : ''}`}
                      aria-label={
                        isFav ? `เลิกปักหมุด ${item.name}` : `ปักหมุด ${item.name} เป็นรายการโปรด`
                      }
                      aria-pressed={isFav}
                      title={isFav ? 'เลิกปักหมุด' : 'ปักหมุดรายการโปรด'}
                      onClick={() => handleToggleFavorite(item._id)}
                    >
                      <IconStar size={15} filled={isFav} />
                    </button>
                    <button
                      type="button"
                      className="item-list-row-main"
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
                          <CategoryIllustration category={item.category} size={24} />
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
                        <span
                          className={`item-qty font-mono ${!available ? 'out' : isLowStock ? 'low' : ''}`}
                        >
                          {item.availableQuantity} / {item.totalQuantity} {item.unit}
                        </span>
                        <span className={`status-badge ${available ? 'available' : 'unavailable'}`}>
                          <span className="status-dot" aria-hidden="true" />
                          {available ? 'ว่าง' : 'หมด'}
                        </span>
                        <span className="item-card-action" aria-hidden="true">
                          <IconArrowRight size={15} />
                        </span>
                      </div>
                    </button>

                    {available && (
                      <button
                        type="button"
                        className={`btn-sm list-cart-btn ${inCartQty > 0 ? 'btn-approve' : 'btn-edit'}`}
                        aria-label={`เพิ่ม ${item.name} ลงตะกร้า`}
                        disabled={!canAddMore}
                        onClick={() => onAddToCart(item)}
                      >
                        <IconPlus size={14} />
                        <span>{inCartQty > 0 ? `ในตะกร้า (${inCartQty})` : 'ใส่ตะกร้า'}</span>
                      </button>
                    )}
                  </div>
                );
              })}
            </section>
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
