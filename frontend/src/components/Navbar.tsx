import { useEffect, useState, type ReactNode } from 'react';
import type { AppUser } from '../lib/db';
import type { AppRoute } from '../utils/router';

export interface AppNotification {
  id: string;
  title: string;
  subtitle: string;
  severity: 'danger' | 'warning';
  route: AppRoute;
}

interface NavbarProps {
  user: AppUser;
  photoURL?: string;
  notifications: AppNotification[];
  onNavigate: (route: AppRoute) => void;
  onOpenProfile: () => void;
  onLogout: () => void;
}

interface SidebarNavProps {
  user: AppUser;
  currentPage: AppRoute['page'];
  onNavigate: (route: AppRoute) => void;
  onOpenScanner: () => void;
}

export function Navbar({
  user,
  photoURL,
  notifications,
  onNavigate,
  onOpenProfile,
  onLogout,
}: NavbarProps) {
  const [showNotif, setShowNotif] = useState(false);

  useEffect(() => {
    if (!showNotif) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setShowNotif(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [showNotif]);

  return (
    <>
      <header className="navbar">
        <div className="navbar-container">
          <button
            type="button"
            className="nav-brand"
            onClick={() => onNavigate({ page: 'inventory' })}
          >
            <div className="nav-brand-icon" aria-hidden="true">
              <svg
                width="16"
                height="16"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2.2"
              >
                <rect x="3" y="3" width="7" height="7" rx="1.5" />
                <rect x="14" y="3" width="7" height="7" rx="1.5" />
                <rect x="3" y="14" width="7" height="7" rx="1.5" />
                <path d="M14 14h3v3h-3zM19 19h2v2h-2zM14 19h2v2h-2zM19 14h2v2h-2z" />
              </svg>
            </div>
            <span>
              QR<span className="nav-brand-highlight">diwa</span>
            </span>
          </button>

          <div className="nav-user-actions">
            <button
              type="button"
              className="notif-btn"
              aria-label="การแจ้งเตือน"
              aria-expanded={showNotif}
              onClick={() => setShowNotif((v) => !v)}
            >
              <svg
                width="18"
                height="18"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
              >
                <path d="M18 8a6 6 0 0 0-12 0c0 7-3 9-3 9h18s-3-2-3-9" />
                <path d="M13.73 21a2 2 0 0 1-3.46 0" />
              </svg>
              {notifications.length > 0 && (
                <span className="notif-badge">{notifications.length}</span>
              )}
            </button>

            <button
              type="button"
              className="user-avatar-wrap"
              style={{ background: 'none', border: 'none', cursor: 'pointer', padding: 0 }}
              title={`${user.displayName} (${user.email}) — คลิกเพื่อแก้ไขโปรไฟล์`}
              onClick={onOpenProfile}
            >
              {photoURL ? (
                <img
                  src={photoURL}
                  alt={user.displayName}
                  className="user-avatar"
                  referrerPolicy="no-referrer"
                />
              ) : (
                <div className="user-avatar">{user.displayName.charAt(0).toUpperCase()}</div>
              )}
              {user.role === 'admin' && <span className="user-role-dot" title="Admin" />}
            </button>

            <button className="logout-btn" onClick={onLogout}>
              ออกจากระบบ
            </button>
          </div>
        </div>
      </header>

      {/* Rendered outside <header> so backdrop-filter does not trap fixed positioning on mobile */}
      {showNotif && (
        <>
          <div className="notif-backdrop" onClick={() => setShowNotif(false)} aria-hidden="true" />
          <div className="notif-popover" role="dialog" aria-label="การแจ้งเตือน">
            <div className="notif-popover-header">
              <strong>การแจ้งเตือน ({notifications.length})</strong>
              <button
                type="button"
                className="close-btn"
                style={{ width: '28px', height: '28px', fontSize: '18px' }}
                onClick={() => setShowNotif(false)}
              >
                ×
              </button>
            </div>
            {notifications.length === 0 ? (
              <div className="notif-empty">ไม่มีรายการใกล้ครบกำหนดหรือเกินกำหนดคืน</div>
            ) : (
              <div className="notif-list">
                {notifications.map((n) => (
                  <button
                    key={n.id}
                    type="button"
                    className={`notif-item ${n.severity}`}
                    onClick={() => {
                      setShowNotif(false);
                      onNavigate(n.route);
                    }}
                  >
                    <div className="notif-item-title">{n.title}</div>
                    <div className="notif-item-sub">{n.subtitle}</div>
                  </button>
                ))}
              </div>
            )}
          </div>
        </>
      )}
    </>
  );
}

export function SidebarNav({ user, currentPage, onNavigate, onOpenScanner }: SidebarNavProps) {
  const isInventory = currentPage === 'inventory' || currentPage === 'item-detail';

  const navItems: Array<{
    key: string;
    label: string;
    shortLabel: string;
    active: boolean;
    route: AppRoute;
    icon: ReactNode;
  }> = [
    {
      key: 'inventory',
      label: 'สินค้าทั้งหมด',
      shortLabel: 'สินค้า',
      active: isInventory,
      route: { page: 'inventory' },
      icon: (
        <svg
          width="18"
          height="18"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
        >
          <rect x="3" y="3" width="7" height="7" rx="1.5" />
          <rect x="14" y="3" width="7" height="7" rx="1.5" />
          <rect x="3" y="14" width="7" height="7" rx="1.5" />
          <rect x="14" y="14" width="7" height="7" rx="1.5" />
        </svg>
      ),
    },
    {
      key: 'my-borrowings',
      label: 'ประวัติของฉัน',
      shortLabel: 'ประวัติ',
      active: currentPage === 'my-borrowings',
      route: { page: 'my-borrowings' },
      icon: (
        <svg
          width="18"
          height="18"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
        >
          <circle cx="12" cy="12" r="9" />
          <path d="M12 7v5l3 2" />
        </svg>
      ),
    },
  ];

  if (user.role === 'admin') {
    navItems.push({
      key: 'admin',
      label: 'แดชบอร์ดแอดมิน',
      shortLabel: 'แอดมิน',
      active: currentPage === 'admin',
      route: { page: 'admin' },
      icon: (
        <svg
          width="18"
          height="18"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
        >
          <path d="M12 3l7 4v5c0 5-3.5 8-7 9-3.5-1-7-4-7-9V7l7-4z" />
        </svg>
      ),
    });
  }

  const scanIcon = (
    <svg
      width="18"
      height="18"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
    >
      <path d="M4 7V5a1 1 0 0 1 1-1h2M17 4h2a1 1 0 0 1 1 1v2M20 17v2a1 1 0 0 1-1 1h-2M7 20H5a1 1 0 0 1-1-1v-2" />
      <path d="M7 12h10" />
    </svg>
  );

  return (
    <>
      <aside className="sidebar" aria-label="เมนูหลัก">
        {navItems.map((item) => (
          <button
            key={item.key}
            className={`sidebar-btn ${item.active ? 'active' : ''}`}
            onClick={() => onNavigate(item.route)}
          >
            {item.icon}
            <span>{item.label}</span>
          </button>
        ))}

        <div
          style={{
            marginTop: '8px',
            paddingTop: '12px',
            borderTop: '1px solid var(--border-color)',
          }}
        >
          <button type="button" className="sidebar-btn scan-btn" onClick={onOpenScanner}>
            {scanIcon}
            <span>สแกน QR ยืม-คืน</span>
          </button>
        </div>
      </aside>

      <nav className="mobile-bottom-nav" aria-label="เมนูหลักบนมือถือ">
        {navItems.slice(0, 1).map((item) => (
          <button
            key={item.key}
            className={`mobile-tab-btn ${item.active ? 'active' : ''}`}
            onClick={() => onNavigate(item.route)}
          >
            {item.icon}
            <span>{item.shortLabel}</span>
          </button>
        ))}

        <button type="button" className="mobile-tab-btn scan-cta" onClick={onOpenScanner}>
          {scanIcon}
          <span>สแกน QR</span>
        </button>

        {navItems.slice(1).map((item) => (
          <button
            key={item.key}
            className={`mobile-tab-btn ${item.active ? 'active' : ''}`}
            onClick={() => onNavigate(item.route)}
          >
            {item.icon}
            <span>{item.shortLabel}</span>
          </button>
        ))}
      </nav>
    </>
  );
}
