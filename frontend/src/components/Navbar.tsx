import { useEffect, useState, type ReactNode } from 'react';
import type { AppUser } from '../lib/db';
import type { AppRoute } from '../utils/router';
import {
  IconBell,
  IconHistory,
  IconLogOut,
  IconPackage,
  IconQr,
  IconScan,
  IconShield,
  IconX,
} from './Icons';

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
            <span className="nav-brand-icon" aria-hidden="true">
              <IconQr size={17} />
            </span>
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
              <IconBell size={17} />
              {notifications.length > 0 && (
                <span className="notif-badge">{notifications.length}</span>
              )}
            </button>

            <button
              type="button"
              className="user-avatar-wrap"
              title={`${user.displayName} (${user.email}) — คลิกเพื่อแก้ไขโปรไฟล์`}
              aria-label="แก้ไขโปรไฟล์"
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

            <button type="button" className="logout-btn" onClick={onLogout} aria-label="ออกจากระบบ">
              <IconLogOut size={15} />
              <span className="logout-label">ออกจากระบบ</span>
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
                aria-label="ปิด"
                style={{ width: '28px', height: '28px' }}
                onClick={() => setShowNotif(false)}
              >
                <IconX size={16} />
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
      label: 'คลังอุปกรณ์',
      shortLabel: 'คลัง',
      active: isInventory,
      route: { page: 'inventory' },
      icon: <IconPackage size={18} />,
    },
    {
      key: 'my-borrowings',
      label: 'ประวัติของฉัน',
      shortLabel: 'ประวัติ',
      active: currentPage === 'my-borrowings',
      route: { page: 'my-borrowings' },
      icon: <IconHistory size={18} />,
    },
  ];

  if (user.role === 'admin') {
    navItems.push({
      key: 'admin',
      label: 'แดชบอร์ดแอดมิน',
      shortLabel: 'แอดมิน',
      active: currentPage === 'admin',
      route: { page: 'admin' },
      icon: <IconShield size={18} />,
    });
  }

  return (
    <>
      <aside className="sidebar" aria-label="เมนูหลัก">
        {navItems.map((item) => (
          <button
            key={item.key}
            type="button"
            className={`sidebar-btn ${item.active ? 'active' : ''}`}
            onClick={() => onNavigate(item.route)}
          >
            {item.icon}
            <span>{item.label}</span>
          </button>
        ))}

        <div className="sidebar-divider">
          <button type="button" className="sidebar-btn scan-btn" onClick={onOpenScanner}>
            <IconScan size={17} />
            <span>สแกน QR ยืม-คืน</span>
          </button>
        </div>
      </aside>

      <nav className="mobile-bottom-nav" aria-label="เมนูหลักบนมือถือ">
        {navItems.slice(0, 1).map((item) => (
          <button
            key={item.key}
            type="button"
            className={`mobile-tab-btn ${item.active ? 'active' : ''}`}
            onClick={() => onNavigate(item.route)}
          >
            {item.icon}
            <span>{item.shortLabel}</span>
          </button>
        ))}

        <button
          type="button"
          className="mobile-tab-btn scan-cta"
          aria-label="สแกน QR ยืม-คืน"
          onClick={onOpenScanner}
        >
          <IconScan size={20} />
          <span>สแกน</span>
        </button>

        {navItems.slice(1).map((item) => (
          <button
            key={item.key}
            type="button"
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
