import {
  useEffect,
  useRef,
  useState,
  type KeyboardEvent as ReactKeyboardEvent,
  type ReactNode,
} from 'react';
import type { AppUser } from '../lib/db';
import type { AppRoute } from '../utils/router';
import type { ThemePreference } from '../utils/theme';
import {
  IconBell,
  IconChevronDown,
  IconHistory,
  IconLogOut,
  IconMonitor,
  IconMoon,
  IconPackage,
  IconQr,
  IconScan,
  IconShield,
  IconShoppingCart,
  IconSun,
  IconType,
  IconUser,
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
  currentPage: AppRoute['page'];
  notifications: AppNotification[];
  cartCount: number;
  themePref: ThemePreference;
  onChangeTheme: (pref: ThemePreference) => void;
  comfortMode: boolean;
  onToggleComfortMode: () => void;
  onNavigate: (route: AppRoute) => void;
  onOpenScanner: () => void;
  onOpenCart: () => void;
  onOpenProfile: () => void;
  onLogout: () => void;
}

interface MobileBottomNavProps {
  user: AppUser;
  currentPage: AppRoute['page'];
  onNavigate: (route: AppRoute) => void;
  onOpenScanner: () => void;
}

function positionPopoverFallback(trigger: HTMLElement | null, popover: HTMLElement | null) {
  if (!trigger || !popover) return;
  if (typeof CSS !== 'undefined' && CSS.supports?.('position-area', 'block-end')) return;
  const triggerRect = trigger.getBoundingClientRect();
  const popRect = popover.getBoundingClientRect();
  const width = popRect.width || 240;
  const minLeft = 12;
  const maxLeft = Math.max(minLeft, window.innerWidth - width - 12);
  const desiredLeft = triggerRect.right - width;
  const left = Math.min(Math.max(desiredLeft, minLeft), maxLeft);
  const top = Math.min(triggerRect.bottom + 6, Math.max(12, window.innerHeight - 120));
  popover.style.left = `${left}px`;
  popover.style.top = `${top}px`;
}

function safeHidePopover(popover: HTMLElement | null) {
  if (!popover) return;
  if (typeof popover.hidePopover === 'function') {
    try {
      if (popover.matches(':popover-open')) {
        popover.hidePopover();
      }
    } catch {
      // Ignore if already hidden or unsupported
    }
  }
}

export function Navbar({
  user,
  photoURL,
  currentPage,
  notifications,
  cartCount,
  themePref,
  onChangeTheme,
  comfortMode,
  onToggleComfortMode,
  onNavigate,
  onOpenScanner,
  onOpenCart,
  onOpenProfile,
  onLogout,
}: NavbarProps) {
  const [notifOpen, setNotifOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const [popoverSupported] = useState(() =>
    typeof HTMLElement !== 'undefined' ? Object.hasOwn(HTMLElement.prototype, 'popover') : true,
  );

  const notifTriggerRef = useRef<HTMLButtonElement>(null);
  const notifPopoverRef = useRef<HTMLDivElement>(null);
  const profileTriggerRef = useRef<HTMLButtonElement>(null);
  const profilePopoverRef = useRef<HTMLDivElement>(null);
  const profileMenuGroupRef = useRef<HTMLDivElement>(null);
  const enterMenuOnOpenRef = useRef(false);

  const isInventory = currentPage === 'inventory' || currentPage === 'item-detail';

  const navItems: Array<{
    key: string;
    label: string;
    active: boolean;
    route: AppRoute;
  }> = [
    {
      key: 'inventory',
      label: 'คลังอุปกรณ์',
      active: isInventory,
      route: { page: 'inventory' },
    },
    {
      key: 'my-borrowings',
      label: 'ประวัติของฉัน',
      active: currentPage === 'my-borrowings',
      route: { page: 'my-borrowings' },
    },
  ];

  if (user.role === 'admin') {
    navItems.push({
      key: 'admin',
      label: 'แดชบอร์ดแอดมิน',
      active: currentPage === 'admin',
      route: { page: 'admin' },
    });
  }

  // Wire progressive enhancement: focusgroup attribute + keyboard fallback for menu items
  useEffect(() => {
    const group = profileMenuGroupRef.current;
    if (!group) return;
    group.setAttribute('focusgroup', 'menu nomemory');

    if ('focusGroup' in HTMLElement.prototype) return;

    group.setAttribute('role', 'menu');
    group.querySelectorAll('button:not([role])').forEach((item) => {
      item.setAttribute('role', 'menuitem');
    });

    const onKeyDown = (event: KeyboardEvent) => {
      if (!['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(event.key)) return;
      const items = [...group.querySelectorAll<HTMLButtonElement>('button')].filter(
        (item) => !item.disabled && item.getAttribute('aria-disabled') !== 'true',
      );
      if (items.length === 0) return;
      const current = items.indexOf(document.activeElement as HTMLButtonElement);
      const next =
        event.key === 'Home'
          ? 0
          : event.key === 'End'
            ? items.length - 1
            : current < 0
              ? event.key === 'ArrowUp'
                ? items.length - 1
                : 0
              : (current + (event.key === 'ArrowUp' ? -1 : 1) + items.length) % items.length;
      event.preventDefault();
      event.stopPropagation();
      items[next]?.focus({ preventScroll: true });
    };

    group.addEventListener('keydown', onKeyDown);
    return () => group.removeEventListener('keydown', onKeyDown);
  }, []);

  // Keep aria-expanded and JS fallback coordinates synced with native popover toggle events
  useEffect(() => {
    if (!popoverSupported) return;
    const notifEl = notifPopoverRef.current;
    const profileEl = profilePopoverRef.current;

    const onNotifToggle = (e: Event) => {
      const open = (e as ToggleEvent).newState === 'open';
      setNotifOpen(open);
      if (open) {
        safeHidePopover(profileEl);
        positionPopoverFallback(notifTriggerRef.current, notifEl);
      }
    };

    const onProfileToggle = (e: Event) => {
      const open = (e as ToggleEvent).newState === 'open';
      setProfileOpen(open);
      if (open) {
        safeHidePopover(notifEl);
        positionPopoverFallback(profileTriggerRef.current, profileEl);
        if (enterMenuOnOpenRef.current) {
          enterMenuOnOpenRef.current = false;
          const firstItem = profileMenuGroupRef.current?.querySelector<HTMLButtonElement>('button');
          firstItem?.focus({ preventScroll: true });
        }
      } else {
        enterMenuOnOpenRef.current = false;
      }
    };

    notifEl?.addEventListener('toggle', onNotifToggle);
    profileEl?.addEventListener('toggle', onProfileToggle);
    return () => {
      notifEl?.removeEventListener('toggle', onNotifToggle);
      profileEl?.removeEventListener('toggle', onProfileToggle);
    };
  }, [popoverSupported]);

  // Fallback dismiss handling for browsers without native Popover API
  useEffect(() => {
    if (popoverSupported || (!notifOpen && !profileOpen)) return;
    const onPointerDown = (e: PointerEvent) => {
      const target = e.target as Node;
      if (
        notifOpen &&
        !notifPopoverRef.current?.contains(target) &&
        !notifTriggerRef.current?.contains(target)
      ) {
        setNotifOpen(false);
      }
      if (
        profileOpen &&
        !profilePopoverRef.current?.contains(target) &&
        !profileTriggerRef.current?.contains(target)
      ) {
        setProfileOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (profileOpen) {
          setProfileOpen(false);
          profileTriggerRef.current?.focus();
        }
        if (notifOpen) {
          setNotifOpen(false);
          notifTriggerRef.current?.focus();
        }
      }
    };
    document.addEventListener('pointerdown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('pointerdown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [popoverSupported, notifOpen, profileOpen]);

  const closeNotif = () => {
    if (popoverSupported) safeHidePopover(notifPopoverRef.current);
    else setNotifOpen(false);
  };

  const closeProfile = () => {
    if (popoverSupported) safeHidePopover(profilePopoverRef.current);
    else setProfileOpen(false);
  };

  const handleProfileTriggerKeyDown = (e: ReactKeyboardEvent<HTMLButtonElement>) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      if (profileOpen) {
        profileMenuGroupRef.current?.querySelector<HTMLButtonElement>('button')?.focus();
        return;
      }
      enterMenuOnOpenRef.current = true;
      if (popoverSupported) {
        profileTriggerRef.current?.click();
      } else {
        setProfileOpen(true);
        setNotifOpen(false);
        requestAnimationFrame(() => {
          positionPopoverFallback(profileTriggerRef.current, profilePopoverRef.current);
          profileMenuGroupRef.current?.querySelector<HTMLButtonElement>('button')?.focus();
        });
      }
    } else if (e.key === 'Enter' || e.key === ' ') {
      if (!profileOpen) {
        enterMenuOnOpenRef.current = true;
      }
    }
  };

  const handleFallbackToggle = (kind: 'notif' | 'profile') => {
    if (popoverSupported) return;
    if (kind === 'notif') {
      setNotifOpen((prev) => {
        const next = !prev;
        if (next) {
          setProfileOpen(false);
          requestAnimationFrame(() =>
            positionPopoverFallback(notifTriggerRef.current, notifPopoverRef.current),
          );
        }
        return next;
      });
    } else {
      setProfileOpen((prev) => {
        const next = !prev;
        if (next) {
          setNotifOpen(false);
          requestAnimationFrame(() =>
            positionPopoverFallback(profileTriggerRef.current, profilePopoverRef.current),
          );
        }
        return next;
      });
    }
  };

  return (
    <header className="navbar">
      <div className="navbar-container">
        <div className="nav-left">
          <button
            type="button"
            className="nav-brand"
            onClick={() => onNavigate({ page: 'inventory' })}
          >
            <span className="nav-brand-icon" aria-hidden="true">
              <IconQr size={16} />
            </span>
            <span>QRdiwa</span>
          </button>

          <nav className="desktop-nav" aria-label="เมนูหลัก">
            {navItems.map((item) => (
              <button
                key={item.key}
                type="button"
                className={`desktop-nav-link ${item.active ? 'active' : ''}`}
                aria-current={item.active ? 'page' : undefined}
                onClick={() => onNavigate(item.route)}
              >
                {item.label}
              </button>
            ))}
          </nav>
        </div>

        <div className="nav-user-actions">
          <button type="button" className="nav-scan-btn" onClick={onOpenScanner}>
            <IconScan size={16} />
            <span>สแกน QR ยืม-คืน</span>
          </button>

          <span className="nav-divider" aria-hidden="true" />

          <button
            type="button"
            className="notif-btn cart-nav-btn"
            aria-label={cartCount > 0 ? `ตะกร้ายืม ${cartCount} ชิ้น` : 'ตะกร้ายืม'}
            onClick={onOpenCart}
          >
            <IconShoppingCart size={17} />
            {cartCount > 0 && <span className="notif-badge tabular-nums">{cartCount}</span>}
          </button>

          <button
            ref={notifTriggerRef}
            id="notif-trigger"
            type="button"
            className="notif-btn"
            popoverTarget={popoverSupported ? 'notif-popover' : undefined}
            aria-label={
              notifications.length > 0
                ? `การแจ้งเตือน ${notifications.length} รายการ`
                : 'การแจ้งเตือน'
            }
            aria-expanded={notifOpen}
            onClick={() => handleFallbackToggle('notif')}
          >
            <IconBell size={18} />
            {notifications.length > 0 && (
              <span className="notif-badge tabular-nums">{notifications.length}</span>
            )}
          </button>
          <div
            ref={notifPopoverRef}
            id="notif-popover"
            popover={popoverSupported ? 'auto' : undefined}
            data-fallback-open={!popoverSupported && notifOpen ? 'true' : undefined}
            className="top-popover notif-popover"
            aria-label="การแจ้งเตือน"
          >
            <div className="notif-popover-header">
              <strong className="tabular-nums">การแจ้งเตือน ({notifications.length})</strong>
              <button
                type="button"
                className="close-btn"
                aria-label="ปิด"
                style={{ width: '28px', height: '28px' }}
                onClick={closeNotif}
              >
                <IconX size={15} />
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
                      closeNotif();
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

          <button
            ref={profileTriggerRef}
            id="profile-menu-trigger"
            type="button"
            className="profile-trigger"
            popoverTarget={popoverSupported ? 'profile-menu' : undefined}
            aria-haspopup="menu"
            aria-expanded={profileOpen}
            aria-label="เมนูบัญชีผู้ใช้"
            onKeyDown={handleProfileTriggerKeyDown}
            onClick={() => handleFallbackToggle('profile')}
          >
            {photoURL ? (
              <img src={photoURL} alt="" className="user-avatar" referrerPolicy="no-referrer" />
            ) : (
              <span className="user-avatar" aria-hidden="true">
                {user.displayName.charAt(0).toUpperCase()}
              </span>
            )}
            <span className="profile-trigger-name">{user.displayName}</span>
            <IconChevronDown size={14} className="profile-trigger-chevron" />
          </button>
          <div
            ref={profilePopoverRef}
            id="profile-menu"
            popover={popoverSupported ? 'auto' : undefined}
            data-fallback-open={!popoverSupported && profileOpen ? 'true' : undefined}
            className="top-popover profile-popover"
          >
            <div className="profile-menu-header">
              <div className="profile-menu-name-row">
                <span className="profile-menu-name">{user.displayName}</span>
                {user.role === 'admin' && <span className="profile-role-badge">ผู้ดูแลระบบ</span>}
              </div>
              <div className="profile-menu-email">{user.email}</div>
            </div>
            <hr aria-hidden="true" className="menu-separator" />
            <div
              ref={profileMenuGroupRef}
              className="profile-menu-group"
              aria-labelledby="profile-menu-trigger"
            >
              <button
                type="button"
                className="profile-menu-item"
                onClick={() => {
                  closeProfile();
                  onOpenProfile();
                }}
              >
                <IconUser size={15} />
                <span>แก้ไขโปรไฟล์</span>
              </button>
              <hr aria-hidden="true" className="menu-separator" />
              <div className="theme-switcher-block">
                <div className="theme-switcher-label">โหมดการแสดงผล</div>
                <div className="theme-switcher" role="group" aria-label="สลับโหมดสีหน้าจอ">
                  <button
                    type="button"
                    className={`theme-switcher-btn ${themePref === 'light' ? 'active' : ''}`}
                    aria-pressed={themePref === 'light'}
                    onClick={() => onChangeTheme('light')}
                  >
                    <IconSun size={13} />
                    <span>สว่าง</span>
                  </button>
                  <button
                    type="button"
                    className={`theme-switcher-btn ${themePref === 'dark' ? 'active' : ''}`}
                    aria-pressed={themePref === 'dark'}
                    onClick={() => onChangeTheme('dark')}
                  >
                    <IconMoon size={13} />
                    <span>มืด</span>
                  </button>
                  <button
                    type="button"
                    className={`theme-switcher-btn ${themePref === 'system' ? 'active' : ''}`}
                    aria-pressed={themePref === 'system'}
                    onClick={() => onChangeTheme('system')}
                  >
                    <IconMonitor size={13} />
                    <span>ระบบ</span>
                  </button>
                </div>
                <button
                  type="button"
                  className={`comfort-toggle-btn ${comfortMode ? 'active' : ''}`}
                  aria-pressed={comfortMode}
                  onClick={onToggleComfortMode}
                >
                  <span className="comfort-toggle-label">
                    <IconType size={14} />
                    <span>โหมดอ่านง่าย</span>
                  </span>
                  <span className={`ios-switch ${comfortMode ? 'on' : ''}`} aria-hidden="true">
                    <span className="ios-switch-thumb" />
                  </span>
                </button>
              </div>
              <hr aria-hidden="true" className="menu-separator" />
              <button
                type="button"
                className="profile-menu-item danger"
                onClick={() => {
                  closeProfile();
                  onLogout();
                }}
              >
                <IconLogOut size={15} />
                <span>ออกจากระบบ</span>
              </button>
            </div>
          </div>
        </div>
      </div>
    </header>
  );
}

export function MobileBottomNav({
  user,
  currentPage,
  onNavigate,
  onOpenScanner,
}: MobileBottomNavProps) {
  const isInventory = currentPage === 'inventory' || currentPage === 'item-detail';
  const isAdmin = user.role === 'admin';

  const tabs: Array<{
    key: string;
    label: string;
    active: boolean;
    route: AppRoute;
    icon: ReactNode;
  }> = [
    {
      key: 'inventory',
      label: 'คลังอุปกรณ์',
      active: isInventory,
      route: { page: 'inventory' },
      icon: <IconPackage size={20} />,
    },
    {
      key: 'my-borrowings',
      label: 'ประวัติของฉัน',
      active: currentPage === 'my-borrowings',
      route: { page: 'my-borrowings' },
      icon: <IconHistory size={20} />,
    },
  ];

  return (
    <nav
      className={`mobile-bottom-nav ${isAdmin ? 'cols-4' : 'cols-3'}`}
      aria-label="เมนูหลักบนมือถือ"
    >
      <button
        type="button"
        className={`mobile-tab-btn ${tabs[0].active ? 'active' : ''}`}
        aria-current={tabs[0].active ? 'page' : undefined}
        onClick={() => onNavigate(tabs[0].route)}
      >
        {tabs[0].icon}
        <span>{tabs[0].label}</span>
      </button>

      <div className="mobile-scan-slot">
        <button
          type="button"
          className="mobile-tab-btn scan-cta"
          aria-label="สแกน QR ยืม-คืน"
          onClick={onOpenScanner}
        >
          <IconScan size={20} />
          <span>สแกน QR</span>
        </button>
      </div>

      <button
        type="button"
        className={`mobile-tab-btn ${tabs[1].active ? 'active' : ''}`}
        aria-current={tabs[1].active ? 'page' : undefined}
        onClick={() => onNavigate(tabs[1].route)}
      >
        {tabs[1].icon}
        <span>{tabs[1].label}</span>
      </button>

      {isAdmin && (
        <button
          type="button"
          className={`mobile-tab-btn ${currentPage === 'admin' ? 'active' : ''}`}
          aria-current={currentPage === 'admin' ? 'page' : undefined}
          onClick={() => onNavigate({ page: 'admin' })}
        >
          <IconShield size={20} />
          <span>แอดมิน</span>
        </button>
      )}
    </nav>
  );
}
