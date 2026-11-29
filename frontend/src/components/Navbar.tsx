import type { AppUser } from '../lib/db';
import type { AppRoute } from '../utils/router';

interface NavbarProps {
  user: AppUser;
  photoURL?: string;
  onNavigate: (route: AppRoute) => void;
  onLogout: () => void;
}

interface SidebarNavProps {
  user: AppUser;
  currentPage: AppRoute['page'];
  onNavigate: (route: AppRoute) => void;
}

export function Navbar({ user, photoURL, onNavigate, onLogout }: NavbarProps) {
  return (
    <header className="navbar">
      <div className="navbar-container">
        <div className="nav-brand" onClick={() => onNavigate({ page: 'inventory' })}>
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
          <div>
            RED<span className="nav-brand-highlight">EST</span>
          </div>
        </div>

        <div className="nav-user-actions">
          <div
            className="user-avatar-wrap"
            title={`${user.displayName} (${user.email}) · ${user.role}`}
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
          </div>
          <button className="logout-btn" onClick={onLogout}>
            ออกจากระบบ
          </button>
        </div>
      </div>
    </header>
  );
}

export function SidebarNav({ user, currentPage, onNavigate }: SidebarNavProps) {
  const isInventory = currentPage === 'inventory' || currentPage === 'item-detail';

  const navItems: Array<{
    key: string;
    label: string;
    shortLabel: string;
    active: boolean;
    route: AppRoute;
    icon: React.ReactNode;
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
      </aside>

      <nav className="mobile-bottom-nav" aria-label="เมนูหลักบนมือถือ">
        {navItems.map((item) => (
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
