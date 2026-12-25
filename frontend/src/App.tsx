import { lazy, Suspense, useCallback, useEffect, useRef, useState } from 'react';
import './App.css';
import { onAuthStateChanged } from 'firebase/auth';
import { auth, googleProvider, signInWithPopup, signOut } from './config/firebase';
import {
  autoBorrowItem,
  autoReturnBorrowing,
  extendBorrowReturnDate,
  getItem,
  getUnit,
  importItemsFromCsv,
  listAllBorrowings,
  listItems,
  listLogs,
  listMyBorrowings,
  removeItem,
  saveItem,
  syncUser,
  updateBorrowStatus,
  updateUserProfile,
  type AppUser as User,
  type AuditLog,
  type Borrowing,
  type Item,
} from './lib/db';
import { MobileBottomNav, Navbar, type AppNotification } from './components/Navbar';
import {
  IconAlertCircle,
  IconAlertTriangle,
  IconCheck,
  IconCheckCircle,
  IconShoppingCart,
} from './components/Icons';
import type { QRScanResult } from './components/QRScanner';
import { InventoryPage } from './pages/InventoryPage';
import { LoginPage } from './pages/LoginPage';
import {
  addItemToCart,
  getCartTotalUnits,
  loadCart,
  removeCartEntry,
  saveCart,
  syncCartWithItems,
  updateCartQuantity,
  type CartEntry,
} from './utils/cart';
import { getOverdueDays, type CsvImportItemRow } from './utils/format';
import { navigateTo, parseHashRoute, type AppRoute } from './utils/router';
import {
  applyComfortModeToDocument,
  applyThemeToDocument,
  loadComfortMode,
  loadThemePreference,
  saveComfortMode,
  saveThemePreference,
  type ThemePreference,
} from './utils/theme';

const ItemDetailPage = lazy(() =>
  import('./pages/ItemDetailPage').then((m) => ({ default: m.ItemDetailPage })),
);
const MyBorrowingsPage = lazy(() =>
  import('./pages/MyBorrowingsPage').then((m) => ({ default: m.MyBorrowingsPage })),
);
const AdminPage = lazy(() => import('./pages/AdminPage').then((m) => ({ default: m.AdminPage })));
const ConfirmModal = lazy(() =>
  import('./components/ConfirmModal').then((m) => ({ default: m.ConfirmModal })),
);
const ItemModal = lazy(() =>
  import('./components/ItemModal').then((m) => ({ default: m.ItemModal })),
);
const ProfileModal = lazy(() =>
  import('./components/ProfileModal').then((m) => ({ default: m.ProfileModal })),
);
const QRScanner = lazy(() =>
  import('./components/QRScanner').then((m) => ({ default: m.QRScanner })),
);
const CartModal = lazy(() =>
  import('./components/CartModal').then((m) => ({ default: m.CartModal })),
);

function App() {
  const [route, setRoute] = useState<AppRoute>(() => parseHashRoute());
  const pendingRouteRef = useRef<AppRoute | null>(
    (() => {
      const initial = parseHashRoute();
      return initial.page === 'item-detail' ? initial : null;
    })(),
  );
  const [user, setUser] = useState<User | null>(null);

  const [items, setItems] = useState<Item[]>([]);
  const [currentItem, setCurrentItem] = useState<Item | null>(null);
  const [myBorrowings, setMyBorrowings] = useState<Borrowing[]>([]);
  const [allBorrowings, setAllBorrowings] = useState<Borrowing[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditLog[]>([]);

  const [loading, setLoading] = useState(false);
  const [itemsLoading, setItemsLoading] = useState(true);
  const [actionPopup, setActionPopup] = useState<{
    phase: 'loading' | 'success';
    message: string;
  } | null>(null);
  const popupTimerRef = useRef<number | null>(null);
  const toastTimerRef = useRef<number | null>(null);
  const [isOnline, setIsOnline] = useState(() =>
    typeof navigator === 'undefined' ? true : navigator.onLine,
  );
  const [toast, setToast] = useState<{
    message: string;
    type: 'success' | 'error' | 'warning';
  } | null>(null);

  const [showItemModal, setShowItemModal] = useState(false);
  const [editingItem, setEditingItem] = useState<Item | null>(null);
  const [pendingDeleteItem, setPendingDeleteItem] = useState<{ id: string; name: string } | null>(
    null,
  );
  const [showProfileModal, setShowProfileModal] = useState(false);
  const [showGlobalScanner, setShowGlobalScanner] = useState(false);
  const [cart, setCart] = useState<CartEntry[]>(() => loadCart());
  const cartRef = useRef<CartEntry[]>(cart);
  const [showCartModal, setShowCartModal] = useState(false);
  const [themePref, setThemePref] = useState<ThemePreference>(() => loadThemePreference());
  const [comfortMode, setComfortMode] = useState<boolean>(() => loadComfortMode());

  useEffect(() => {
    applyComfortModeToDocument(comfortMode);
    saveComfortMode(comfortMode);
  }, [comfortMode]);

  useEffect(() => {
    applyThemeToDocument(themePref);
    saveThemePreference(themePref);
    if (themePref !== 'system' || typeof window.matchMedia !== 'function') return;
    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    const onChange = () => applyThemeToDocument('system');
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, [themePref]);

  useEffect(() => {
    cartRef.current = cart;
    saveCart(cart);
  }, [cart]);

  useEffect(() => {
    if (items.length === 0) return;
    setCart((prev) => {
      if (prev.length === 0) return prev;
      const synced = syncCartWithItems(prev, items);
      return JSON.stringify(synced) === JSON.stringify(prev) ? prev : synced;
    });
  }, [items]);

  const showToast = useCallback(
    (message: string, type: 'success' | 'error' | 'warning' = 'success') => {
      if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
      setToast({ message, type });
      toastTimerRef.current = window.setTimeout(() => {
        setToast(null);
        toastTimerRef.current = null;
      }, 3500);
    },
    [],
  );

  useEffect(() => {
    const handleOnline = () => setIsOnline(true);
    const handleOffline = () => setIsOnline(false);
    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
      if (popupTimerRef.current) window.clearTimeout(popupTimerRef.current);
      if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    };
  }, []);

  const runWithPopup = useCallback(
    async (
      loadingMessage: string,
      successMessage: string | ((result: string | void) => string),
      task: () => Promise<string | void>,
      fallbackError: string,
    ): Promise<boolean> => {
      if (popupTimerRef.current) window.clearTimeout(popupTimerRef.current);
      setLoading(true);
      setActionPopup({ phase: 'loading', message: loadingMessage });
      try {
        const res = await task();
        const doneMsg = typeof successMessage === 'function' ? successMessage(res) : successMessage;
        setActionPopup({ phase: 'success', message: doneMsg });
        popupTimerRef.current = window.setTimeout(() => setActionPopup(null), 950);
        return true;
      } catch (err) {
        console.error(err);
        setActionPopup(null);
        showToast(err instanceof Error ? err.message : fallbackError, 'error');
        return false;
      } finally {
        setLoading(false);
      }
    },
    [showToast],
  );

  const goTo = useCallback((nextRoute: AppRoute) => {
    navigateTo(nextRoute);
    setRoute(nextRoute);
  }, []);

  useEffect(() => {
    const onHashChange = () => setRoute(parseHashRoute());
    window.addEventListener('hashchange', onHashChange);
    return () => window.removeEventListener('hashchange', onHashChange);
  }, []);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (firebaseUser) => {
      if (!firebaseUser) {
        setUser(null);
        goTo({ page: 'login' });
        setLoading(false);
        return;
      }
      try {
        const profile = await syncUser(firebaseUser);
        setUser(profile);
        setRoute((current) => {
          if (pendingRouteRef.current) {
            const target = pendingRouteRef.current;
            pendingRouteRef.current = null;
            navigateTo(target);
            return target;
          }
          if (current.page === 'login') {
            navigateTo({ page: 'inventory' });
            return { page: 'inventory' };
          }
          if (current.page === 'admin' && profile.role !== 'admin') {
            navigateTo({ page: 'inventory' });
            return { page: 'inventory' };
          }
          return current;
        });
      } catch (err) {
        console.error(err);
        showToast(err instanceof Error ? err.message : 'เชื่อมต่อ Firebase ไม่สำเร็จ', 'error');
        goTo({ page: 'login' });
      } finally {
        setLoading(false);
      }
    });
    return () => unsubscribe();
  }, [goTo, showToast]);

  const fetchItems = useCallback(async () => {
    setItemsLoading(true);
    try {
      setItems(await listItems());
    } catch (err) {
      console.error(err);
      showToast(err instanceof Error ? err.message : 'ดึงข้อมูลสินค้าไม่สำเร็จ', 'error');
    } finally {
      setItemsLoading(false);
    }
  }, [showToast]);

  const fetchItemDetail = useCallback(
    async (id: string) => {
      setCurrentItem((prev) =>
        prev?._id === id ? prev : (items.find((row) => row._id === id) ?? prev),
      );
      try {
        setCurrentItem(await getItem(id));
      } catch (err) {
        console.error(err);
        showToast(
          err instanceof Error ? err.message : 'ดึงข้อมูลรายละเอียดสินค้าไม่สำเร็จ',
          'error',
        );
        goTo({ page: 'inventory' });
      }
    },
    [goTo, items, showToast],
  );

  const fetchMyBorrowings = useCallback(
    async (firebaseUid: string) => {
      try {
        setMyBorrowings(await listMyBorrowings(firebaseUid));
      } catch (err) {
        console.error(err);
        showToast(err instanceof Error ? err.message : 'ดึงประวัติการยืมไม่สำเร็จ', 'error');
      }
    },
    [showToast],
  );

  const fetchAdminData = useCallback(async () => {
    try {
      const [borrowings, inventory, logs] = await Promise.all([
        listAllBorrowings(),
        listItems(),
        listLogs(),
      ]);
      setAllBorrowings(borrowings);
      setItems(inventory);
      setAuditLogs(logs);
    } catch (err) {
      console.error(err);
      showToast(err instanceof Error ? err.message : 'ดึงข้อมูลผู้ดูแลระบบไม่สำเร็จ', 'error');
    }
  }, [showToast]);

  useEffect(() => {
    if (!user) return;

    if (route.page === 'inventory') {
      fetchItems();
      fetchMyBorrowings(user.firebaseUid);
      if (user.role === 'admin') {
        void listAllBorrowings()
          .then(setAllBorrowings)
          .catch(() => {});
      }
    } else if (route.page === 'item-detail') {
      fetchItemDetail(route.itemId);
      fetchMyBorrowings(user.firebaseUid);
    } else if (route.page === 'my-borrowings') {
      fetchMyBorrowings(user.firebaseUid);
    } else if (route.page === 'admin') {
      if (user.role !== 'admin') {
        goTo({ page: 'inventory' });
        return;
      }
      fetchAdminData();
    }
  }, [route, user, fetchItems, fetchItemDetail, fetchMyBorrowings, fetchAdminData, goTo]);

  const handleGoogleLogin = async () => {
    try {
      setLoading(true);
      const result = await signInWithPopup(auth, googleProvider);
      const profile = await syncUser(result.user, true);
      setUser(profile);
      showToast(`เข้าสู่ระบบสำเร็จในฐานะ ${profile.displayName}`, 'success');
      if (pendingRouteRef.current) {
        const target = pendingRouteRef.current;
        pendingRouteRef.current = null;
        goTo(target);
      } else {
        goTo({ page: 'inventory' });
      }
    } catch (err: unknown) {
      console.error(err);
      const message = err instanceof Error ? err.message : 'ไม่สามารถเข้าสู่ระบบด้วย Google ได้';
      showToast(message, 'error');
    } finally {
      setLoading(false);
    }
  };

  const handleLogout = async () => {
    try {
      await signOut(auth);
    } catch (err) {
      console.error('Firebase sign out error:', err);
    }
    setUser(null);
    setItems([]);
    setCart([]);
    setShowCartModal(false);
    setItemsLoading(true);
    goTo({ page: 'login' });
    showToast('ออกจากระบบเรียบร้อยแล้ว');
  };

  const handleBorrowSubmit = async (input: {
    quantity: number;
    expectedReturnDate: string;
    reason: string;
    unitId?: string;
  }) => {
    if (!user || !currentItem) return;
    const ok = await runWithPopup(
      'กำลังบันทึกการยืม...',
      'ยืมอุปกรณ์เรียบร้อยแล้ว',
      async () => {
        await autoBorrowItem({
          user,
          item: currentItem,
          quantity: input.quantity,
          borrowDate: new Date().toISOString(),
          expectedReturnDate: input.expectedReturnDate,
          reason: input.reason,
          unitId: input.unitId,
        });
      },
      'เกิดข้อผิดพลาดในการยืมอุปกรณ์',
    );
    if (ok) goTo({ page: 'my-borrowings' });
  };

  const handleAddToCart = useCallback(
    (input: { item: Item; quantity?: number; unitId?: string; serial?: string }) => {
      const res = addItemToCart(cartRef.current, input);
      cartRef.current = res.cart;
      setCart(res.cart);
      if (res.status === 'duplicate-unit') {
        showToast(`อุปกรณ์ ${input.serial ?? ''} อยู่ในตะกร้าแล้ว`, 'warning');
      } else if (res.status === 'max-reached') {
        showToast(`${input.item.name} เลือกครบจำนวนคงเหลือแล้ว`, 'warning');
      } else {
        showToast(
          `เพิ่ม ${input.item.name}${input.serial ? ` [${input.serial}]` : ''} ลงตะกร้าแล้ว`,
          'success',
        );
      }
    },
    [showToast],
  );

  const handleScanAddToCart = useCallback(
    async (result: QRScanResult): Promise<{ ok: boolean; message: string }> => {
      try {
        const item = items.find((i) => i._id === result.itemId) ?? (await getItem(result.itemId));
        if (item.status !== 'active' || item.availableQuantity <= 0) {
          return { ok: false, message: `${item.name} ไม่พร้อมให้ยืมในขณะนี้` };
        }
        const unit = await getUnit(result.itemId, result.unitId);
        if (!unit) {
          return { ok: false, message: 'ไม่พบรหัสอุปกรณ์ชิ้นนี้ในระบบ' };
        }
        if (unit.status !== 'available') {
          return { ok: false, message: `${item.name} [${unit.serial}] ไม่ว่างในขณะนี้` };
        }

        const res = addItemToCart(cartRef.current, {
          item,
          quantity: 1,
          unitId: unit._id,
          serial: unit.serial,
        });
        cartRef.current = res.cart;
        setCart(res.cart);

        if (res.status === 'duplicate-unit') {
          return { ok: false, message: `${item.name} [${unit.serial}] อยู่ในตะกร้าแล้ว` };
        }
        if (res.status === 'max-reached') {
          return { ok: false, message: `${item.name} เลือกครบจำนวนคงเหลือแล้ว` };
        }
        return { ok: true, message: `เพิ่ม ${item.name} [${unit.serial}] ลงตะกร้าแล้ว` };
      } catch (err) {
        return {
          ok: false,
          message: err instanceof Error ? err.message : 'ไม่สามารถตรวจสอบอุปกรณ์ชิ้นนี้ได้',
        };
      }
    },
    [items],
  );

  const handleCheckoutCart = async (input: { expectedReturnDate: string; reason: string }) => {
    if (!user || cart.length === 0) return;
    const entries = [...cart];
    if (popupTimerRef.current) window.clearTimeout(popupTimerRef.current);
    setLoading(true);
    setActionPopup({ phase: 'loading', message: `กำลังบันทึกการยืม ${entries.length} รายการ...` });

    const succeededKeys = new Set<string>();
    const failedMessages: string[] = [];
    const borrowDate = new Date().toISOString();

    for (const entry of entries) {
      const targetItem: Item = items.find((i) => i._id === entry.itemId) ?? {
        _id: entry.itemId,
        name: entry.itemName,
        category: 'other',
        totalQuantity: entry.maxAvailable,
        availableQuantity: entry.maxAvailable,
        unit: entry.unitLabel,
        location: entry.location,
        imageUrl: entry.imageUrl,
        status: 'active',
        createdAt: borrowDate,
      };
      try {
        await autoBorrowItem({
          user,
          item: targetItem,
          quantity: entry.quantity,
          borrowDate,
          expectedReturnDate: input.expectedReturnDate,
          reason: input.reason,
          unitId: entry.unitId,
        });
        succeededKeys.add(entry.key);
      } catch (err) {
        failedMessages.push(
          `${entry.itemName}${entry.serial ? ` [${entry.serial}]` : ''}: ${
            err instanceof Error ? err.message : 'ยืมไม่สำเร็จ'
          }`,
        );
      }
    }

    setLoading(false);
    setCart((prev) => prev.filter((e) => !succeededKeys.has(e.key)));

    void Promise.all([fetchItems(), fetchMyBorrowings(user.firebaseUid)]);

    if (failedMessages.length === 0) {
      setShowCartModal(false);
      setActionPopup({
        phase: 'success',
        message: `ยืมอุปกรณ์ครบ ${succeededKeys.size} รายการแล้ว`,
      });
      popupTimerRef.current = window.setTimeout(() => setActionPopup(null), 1000);
      goTo({ page: 'my-borrowings' });
    } else {
      setActionPopup(null);
      showToast(
        `ยืมสำเร็จ ${succeededKeys.size}/${entries.length} รายการ — ไม่สำเร็จ: ${failedMessages[0]}`,
        succeededKeys.size > 0 ? 'warning' : 'error',
      );
    }
  };

  const handleSelfReturn = async (
    borrowingId: string,
    unitId?: string,
    condition: 'normal' | 'damaged' = 'normal',
    returnNote?: string,
  ) => {
    if (!user) return;
    const ok = await runWithPopup(
      'กำลังบันทึกการคืน...',
      condition === 'damaged' ? 'บันทึกการคืนและแจ้งส่งซ่อมบำรุงแล้ว' : 'คืนอุปกรณ์เรียบร้อยแล้ว',
      async () => {
        await autoReturnBorrowing({ borrowingId, user, unitId, condition, returnNote });
      },
      'ไม่สามารถคืนอุปกรณ์ได้',
    );
    if (ok) {
      void Promise.all([
        route.page === 'item-detail' ? fetchItemDetail(route.itemId) : Promise.resolve(),
        fetchMyBorrowings(user.firebaseUid),
        fetchItems(),
      ]);
    }
  };

  const handleBatchReturn = async (borrowingIds: string[]) => {
    if (!user || borrowingIds.length === 0) return;
    if (popupTimerRef.current) window.clearTimeout(popupTimerRef.current);
    setLoading(true);
    setActionPopup({
      phase: 'loading',
      message: `กำลังบันทึกการคืน ${borrowingIds.length} รายการ...`,
    });

    let succeeded = 0;
    let firstError = '';
    for (const id of borrowingIds) {
      try {
        await autoReturnBorrowing({ borrowingId: id, user, condition: 'normal' });
        succeeded += 1;
      } catch (err) {
        if (!firstError) {
          firstError = err instanceof Error ? err.message : 'คืนไม่สำเร็จ';
        }
      }
    }

    setLoading(false);
    void Promise.all([fetchMyBorrowings(user.firebaseUid), fetchItems()]);

    if (succeeded === borrowingIds.length) {
      setActionPopup({ phase: 'success', message: `คืนอุปกรณ์ครบ ${succeeded} รายการแล้ว` });
      popupTimerRef.current = window.setTimeout(() => setActionPopup(null), 1000);
    } else {
      setActionPopup(null);
      showToast(
        `คืนสำเร็จ ${succeeded}/${borrowingIds.length} รายการ — ${firstError}`,
        succeeded > 0 ? 'warning' : 'error',
      );
    }
  };

  const handleBorrowAgain = (borrow: Borrowing) => {
    let added = 0;
    let unavailableName = '';
    for (const line of borrow.items) {
      const targetItem = items.find((i) => i._id === line.itemId);
      if (!targetItem || targetItem.availableQuantity <= 0 || targetItem.status !== 'active') {
        if (!unavailableName) unavailableName = line.itemName;
        continue;
      }
      const res = addItemToCart(cartRef.current, {
        item: targetItem,
        quantity: Math.min(Math.max(1, line.quantity), targetItem.availableQuantity),
      });
      cartRef.current = res.cart;
      setCart(res.cart);
      if (res.status === 'added' || res.status === 'incremented') {
        added += 1;
      }
    }
    if (added > 0) {
      setShowCartModal(true);
      showToast(
        unavailableName
          ? `เพิ่มรายการที่ว่างลงตะกร้าแล้ว (${unavailableName} ไม่พร้อมยืม)`
          : 'เพิ่มรายการลงตะกร้าพร้อมยืมซ้ำแล้ว',
        unavailableName ? 'warning' : 'success',
      );
    } else {
      showToast(
        unavailableName
          ? `${unavailableName} ยังไม่พร้อมให้ยืมในขณะนี้`
          : 'ไม่พบอุปกรณ์ในคลังสำหรับยืมซ้ำ',
        'warning',
      );
    }
  };

  const handleExtendBorrow = async (
    borrowingId: string,
    newExpectedReturnDate: string,
    reason?: string,
  ) => {
    if (!user) return;
    const ok = await runWithPopup(
      'กำลังเลื่อนวันคืน...',
      'เลื่อนวันกำหนดคืนเรียบร้อยแล้ว',
      () => extendBorrowReturnDate({ borrowingId, newExpectedReturnDate, user, reason }),
      'ไม่สามารถเลื่อนวันคืนได้',
    );
    if (ok) {
      void fetchMyBorrowings(user.firebaseUid);
      if (user.role === 'admin')
        void listAllBorrowings()
          .then(setAllBorrowings)
          .catch(() => {});
    }
  };

  const handleImportCsv = async (rows: CsvImportItemRow[]) => {
    if (!user || rows.length === 0) return;
    const ok = await runWithPopup(
      `กำลังนำเข้าอุปกรณ์ ${rows.length} รายการพร้อมสร้าง QR...`,
      `นำเข้าอุปกรณ์ ${rows.length} รายการเรียบร้อยแล้ว`,
      async () => {
        await importItemsFromCsv(rows, user.email);
      },
      'ไม่สามารถนำเข้าไฟล์ CSV ได้',
    );
    if (ok) void fetchAdminData();
  };

  const handleSaveProfile = async (fields: {
    displayName: string;
    phone: string;
    department: string;
  }) => {
    if (!user) return;
    const ok = await runWithPopup(
      'กำลังบันทึกโปรไฟล์...',
      'บันทึกข้อมูลโปรไฟล์แล้ว',
      () => updateUserProfile(user.firebaseUid, fields),
      'ไม่สามารถอัปเดตโปรไฟล์ได้',
    );
    if (ok) {
      setUser((prev) => (prev ? { ...prev, ...fields } : prev));
      setShowProfileModal(false);
    }
  };

  const notifications: AppNotification[] = (() => {
    const list: AppNotification[] = [];
    const seenIds = new Set<string>();
    const now = Date.now();
    for (const b of myBorrowings) {
      if (b.status !== 'borrowed' && b.status !== 'overdue') continue;
      seenIds.add(b._id);
      const overdueDays = getOverdueDays(b);
      const label = b.items.map((i) => i.itemName).join(', ');
      if (overdueDays > 0) {
        list.push({
          id: `overdue-${b._id}`,
          title: `เกินกำหนดคืน ${overdueDays} วัน`,
          subtitle: label,
          severity: 'danger',
          route: { page: 'my-borrowings' },
        });
      } else {
        const hoursLeft = (new Date(b.expectedReturnDate).getTime() - now) / 3_600_000;
        if (hoursLeft <= 24) {
          list.push({
            id: `soon-${b._id}`,
            title: 'ใกล้ครบกำหนดคืน',
            subtitle: label,
            severity: 'warning',
            route: { page: 'my-borrowings' },
          });
        }
      }
    }
    if (user?.role === 'admin') {
      for (const b of allBorrowings) {
        if (seenIds.has(b._id)) continue;
        const overdueDays = getOverdueDays(b);
        if (overdueDays <= 0) continue;
        const borrowerName = typeof b.userId === 'object' ? b.userId.displayName : b.firebaseUid;
        const label = b.items.map((i) => i.itemName).join(', ');
        list.push({
          id: `admin-overdue-${b._id}`,
          title: `[แอดมิน] ${borrowerName} เกินกำหนด ${overdueDays} วัน`,
          subtitle: label,
          severity: 'danger',
          route: { page: 'admin' },
        });
      }
    }
    return list;
  })();

  const handleUpdateBorrowStatus = async (
    id: string,
    status: 'approved' | 'rejected' | 'returned' | 'borrowed',
    notes?: string,
  ) => {
    if (!user) return;
    const ok = await runWithPopup(
      'กำลังอัปเดตสถานะ...',
      (msg) => msg || 'อัปเดตสถานะเรียบร้อยแล้ว',
      () => updateBorrowStatus({ id, status, notes, admin: user }),
      'ไม่สามารถอัปเดตสถานะได้',
    );
    if (ok) void fetchAdminData();
  };

  const handleSaveItem = async (
    fields: Omit<Item, '_id' | 'createdAt'>,
    editingId: string | null,
  ) => {
    if (!user) return;
    const ok = await runWithPopup(
      editingId ? 'กำลังอัปเดตข้อมูล...' : 'กำลังเพิ่มอุปกรณ์และสร้าง QR...',
      editingId ? 'อัปเดตข้อมูลเรียบร้อยแล้ว' : 'เพิ่มอุปกรณ์เรียบร้อยแล้ว',
      () => saveItem(editingId, fields, user.email),
      'ไม่สามารถบันทึกข้อมูลสินค้าได้',
    );
    if (ok) {
      setShowItemModal(false);
      void fetchAdminData();
    }
  };

  const handleDeleteItem = (id: string) => {
    if (!user) return;
    const target = items.find((item) => item._id === id);
    setPendingDeleteItem({ id, name: target?.name || id });
  };

  const confirmDeleteItem = async () => {
    if (!user || !pendingDeleteItem) return;
    const { id, name } = pendingDeleteItem;
    setPendingDeleteItem(null);
    const ok = await runWithPopup(
      'กำลังลบอุปกรณ์...',
      'ลบอุปกรณ์เรียบร้อยแล้ว',
      () => removeItem(id, name, user.email),
      'ไม่สามารถลบสินค้าได้',
    );
    if (ok) void fetchAdminData();
  };

  return (
    <div className="app-container">
      {!isOnline && (
        <div className="offline-banner" role="status" aria-live="polite">
          <IconAlertTriangle size={16} />
          <span>
            คุณกำลังออฟไลน์ —
            ข้อมูลบางส่วนอาจไม่เป็นปัจจุบันจนกว่าจะเชื่อมต่ออินเทอร์เน็ตได้อีกครั้ง
          </span>
        </div>
      )}
      {actionPopup && (
        <div className="action-popup-overlay" role="status" aria-live="polite">
          <div className="action-popup-card">
            <div className={`action-popup-circle ${actionPopup.phase}`}>
              {actionPopup.phase === 'success' && <IconCheck size={26} />}
            </div>
            <div className="action-popup-msg">{actionPopup.message}</div>
          </div>
        </div>
      )}

      {toast && (
        <div
          className={`notification-toast ${toast.type}`}
          role={toast.type === 'error' ? 'alert' : 'status'}
          aria-live={toast.type === 'error' ? 'assertive' : 'polite'}
        >
          {toast.type === 'success' && <IconCheckCircle size={18} />}
          {toast.type === 'error' && <IconAlertCircle size={18} />}
          {toast.type === 'warning' && <IconAlertTriangle size={18} />}
          <span>{toast.message}</span>
        </div>
      )}

      {user && (
        <Navbar
          user={user}
          photoURL={auth.currentUser?.photoURL ?? undefined}
          currentPage={route.page}
          notifications={notifications}
          cartCount={getCartTotalUnits(cart)}
          themePref={themePref}
          onChangeTheme={setThemePref}
          comfortMode={comfortMode}
          onToggleComfortMode={() => setComfortMode((v) => !v)}
          onNavigate={goTo}
          onOpenScanner={() => setShowGlobalScanner(true)}
          onOpenCart={() => setShowCartModal(true)}
          onOpenProfile={() => setShowProfileModal(true)}
          onLogout={handleLogout}
        />
      )}

      <div className="app-body">
        <main className="main-content">
          {route.page === 'login' && (
            <LoginPage loading={loading} onGoogleLogin={handleGoogleLogin} />
          )}

          {route.page === 'inventory' && user && (
            <InventoryPage
              items={items}
              cart={cart}
              loading={itemsLoading}
              userName={user.displayName}
              onSelectItem={(itemId) => goTo({ page: 'item-detail', itemId })}
              onAddToCart={(item) => handleAddToCart({ item, quantity: 1 })}
            />
          )}

          {route.page === 'item-detail' && user && currentItem && (
            <Suspense
              fallback={
                <div
                  style={{
                    padding: '32px',
                    textAlign: 'center',
                    color: 'var(--color-text-secondary)',
                  }}
                >
                  กำลังโหลดรายละเอียดอุปกรณ์...
                </div>
              }
            >
              <ItemDetailPage
                key={`${currentItem._id}-${route.unitId ?? ''}`}
                item={currentItem}
                selectedUnitId={route.unitId}
                myBorrowings={myBorrowings}
                loading={loading}
                onBack={() => goTo({ page: 'inventory' })}
                onSubmitBorrow={handleBorrowSubmit}
                onSelfReturn={handleSelfReturn}
                onAddToCart={handleAddToCart}
                onWarning={(msg) => showToast(msg, 'warning')}
              />
            </Suspense>
          )}

          {route.page === 'my-borrowings' && user && (
            <Suspense
              fallback={
                <div
                  style={{
                    padding: '32px',
                    textAlign: 'center',
                    color: 'var(--color-text-secondary)',
                  }}
                >
                  กำลังโหลดประวัติการยืม...
                </div>
              }
            >
              <MyBorrowingsPage
                borrowings={myBorrowings}
                loading={loading}
                onReturn={handleSelfReturn}
                onExtend={handleExtendBorrow}
                onBatchReturn={handleBatchReturn}
                onBorrowAgain={handleBorrowAgain}
                onBrowseInventory={() => goTo({ page: 'inventory' })}
              />
            </Suspense>
          )}

          {route.page === 'admin' && user?.role === 'admin' && (
            <Suspense
              fallback={
                <div
                  style={{
                    padding: '32px',
                    textAlign: 'center',
                    color: 'var(--color-text-secondary)',
                  }}
                >
                  กำลังเปิดแผงควบคุมแอดมิน...
                </div>
              }
            >
              <AdminPage
                allBorrowings={allBorrowings}
                items={items}
                auditLogs={auditLogs}
                actorEmail={user.email}
                onUpdateBorrowStatus={handleUpdateBorrowStatus}
                onAddItem={() => {
                  setEditingItem(null);
                  setShowItemModal(true);
                }}
                onEditItem={(item) => {
                  setEditingItem(item);
                  setShowItemModal(true);
                }}
                onDeleteItem={handleDeleteItem}
                onImportCsv={handleImportCsv}
                onRefresh={fetchAdminData}
                onToast={showToast}
              />
            </Suspense>
          )}
        </main>
      </div>

      {user && (
        <MobileBottomNav
          user={user}
          currentPage={route.page}
          onNavigate={goTo}
          onOpenScanner={() => setShowGlobalScanner(true)}
        />
      )}

      {showItemModal && (
        <Suspense fallback={null}>
          <ItemModal
            key={editingItem?._id ?? 'new'}
            editingItem={editingItem}
            loading={loading}
            onClose={() => setShowItemModal(false)}
            onSave={handleSaveItem}
            onWarning={(msg) => showToast(msg, 'warning')}
          />
        </Suspense>
      )}

      {showProfileModal && user && (
        <Suspense fallback={null}>
          <ProfileModal
            user={user}
            loading={loading}
            onClose={() => setShowProfileModal(false)}
            onSave={handleSaveProfile}
          />
        </Suspense>
      )}

      {pendingDeleteItem && (
        <Suspense fallback={null}>
          <ConfirmModal
            title="ยืนยันการลบอุปกรณ์"
            message={`คุณต้องการลบ "${pendingDeleteItem.name}" และข้อมูล QR Code รายชิ้นทั้งหมดใช่หรือไม่?`}
            confirmLabel="ลบอุปกรณ์"
            danger
            loading={loading}
            onCancel={() => setPendingDeleteItem(null)}
            onConfirm={confirmDeleteItem}
          />
        </Suspense>
      )}

      {user &&
        cart.length > 0 &&
        (route.page === 'inventory' || route.page === 'item-detail') &&
        !showCartModal && (
          <button
            type="button"
            className="floating-cart-bar"
            onClick={() => setShowCartModal(true)}
          >
            <span className="floating-cart-icon" aria-hidden="true">
              <IconShoppingCart size={17} />
            </span>
            <span className="floating-cart-text">
              ตะกร้ายืม <strong className="font-mono">{cart.length}</strong> รายการ (
              <span className="font-mono">{getCartTotalUnits(cart)}</span> ชิ้น)
            </span>
            <span className="floating-cart-cta">ยืนยันยืม</span>
          </button>
        )}

      {showCartModal && user && (
        <Suspense fallback={null}>
          <CartModal
            entries={cart}
            loading={loading}
            onClose={() => setShowCartModal(false)}
            onUpdateQuantity={(key, nextQty) =>
              setCart((prev) => updateCartQuantity(prev, key, nextQty))
            }
            onRemoveEntry={(key) => setCart((prev) => removeCartEntry(prev, key))}
            onClearCart={() => {
              setCart([]);
              showToast('ล้างตะกร้าเรียบร้อยแล้ว');
            }}
            onCheckout={handleCheckoutCart}
          />
        </Suspense>
      )}

      {showGlobalScanner && (
        <Suspense fallback={null}>
          <QRScanner
            onClose={() => setShowGlobalScanner(false)}
            onResult={(res) => {
              setShowGlobalScanner(false);
              goTo({ page: 'item-detail', itemId: res.itemId, unitId: res.unitId });
            }}
            onAddToCart={handleScanAddToCart}
            cartCount={getCartTotalUnits(cart)}
            onOpenCart={() => {
              setShowGlobalScanner(false);
              setShowCartModal(true);
            }}
          />
        </Suspense>
      )}
    </div>
  );
}

export default App;
