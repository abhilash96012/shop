import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import type {
  AppDataState,
  AppSettings,
  Area,
  BusinessProfile,
  Customer,
  CustomerOrder,
  CustomerOrderStatus,
  Expense,
  ModuleKey,
  NotificationItem,
  PaymentMethod,
  PaymentRecord,
  Product,
  Purchase,
  PurchaseLineItem,
  PurchaseSource,
  Sale,
  SaleLineItem,
  StockMovement,
  StockMovementType,
  Supplier,
  SyncQueueItem,
  UserAccount,
  UserPermissions,
} from '../types/models';
import { createSeedData, DEFAULT_EMPLOYEE_PERMISSIONS, OWNER_PERMISSIONS } from '../data/seedData';
import { hashPasswordSync, verifyPassword } from '../utils/auth';
import {
  dbRepository,
  loadShopRegistry,
  saveShopRegistry,
  type ShopSlot,
  type StorageEngine,
} from '../database/repository';
import { attemptRealSync, getNetworkStatus } from '../services/sync/syncService';
import {
  getCloudSessionUser,
  pullShopStateFromCloud,
  pushShopStateToCloud,
} from '../services/supabase/cloudSync';
import {
  calculateWeightedAvgCost,
  getActivePurchases,
  getActiveSales,
} from '../utils/calculations';
import {
  formatINR,
  formatProductLabel,
  generateDocId,
  generateUid,
  isOverdue,
  roundCurrency,
  toISODate,
} from '../utils/format';

export interface ToastMessage {
  id: string;
  type: 'success' | 'error' | 'info' | 'warning';
  message: string;
}

export interface PurchaseInput {
  id?: string;
  source: PurchaseSource;
  supplierId: string;
  purchaseDate: string;
  items: { productId: string; quantity: number; unitPrice: number }[];
  deliveryCharges: number;
  transportationCharges: number;
  additionalExpenses: number;
  discount: number;
  amountPaid: number;
  paymentMethod: PaymentMethod;
  status: 'Confirmed' | 'Pending';
  invoiceFileName?: string;
  invoiceDataUrl?: string;
  notes?: string;
}

export interface SaleInput {
  id?: string;
  customerId: string;
  saleDate: string;
  dueDate?: string;
  items: { productId: string; quantity: number; sellingPrice: number; discount: number }[];
  billDiscount: number;
  paymentMethod: PaymentMethod;
  amountReceived: number;
  notes?: string;
}

interface ActionResult {
  ok: boolean;
  error?: string;
  id?: string;
}

export interface RepeatOrderDraft {
  customerId: string;
  items: { productId: string; quantity: number; sellingPrice: number }[];
}

interface AppContextValue {
  state: AppDataState;
  isLoading: boolean;
  storageEngine: StorageEngine;
  isOnline: boolean;
  isSyncing: boolean;
  lastSyncMessage: string | null;
  currentUser: UserAccount | null;
  activeModule: ModuleKey;
  setActiveModule: (module: ModuleKey) => void;
  navFocusId: string | null;
  clearNavFocus: () => void;
  navigateTo: (module: ModuleKey, focusId?: string) => void;
  repeatOrderDraft: RepeatOrderDraft | null;
  startRepeatOrder: (draft: RepeatOrderDraft) => void;
  clearRepeatOrderDraft: () => void;
  toasts: ToastMessage[];
  showToast: (message: string, type?: ToastMessage['type']) => void;
  dismissToast: (id: string) => void;

  // Multi-shop management
  shops: ShopSlot[];
  activeShopId: string;
  switchShop: (shopId: string) => Promise<void>;
  createAndSwitchShop: (shopName: string) => Promise<ActionResult>;
  removeShop: (shopId: string) => Promise<ActionResult>;

  // Auth
  setupOwnerAccount: (input: {
    shopName: string;
    ownerName: string;
    mobile: string;
    username: string;
    password: string;
  }) => ActionResult;
  login: (identifier: string, password: string) => ActionResult;
  logout: () => void;
  changePassword: (userId: string, oldPassword: string, newPassword: string) => ActionResult;
  addEmployee: (input: {
    name: string;
    username: string;
    mobile: string;
    password: string;
    designation: string;
    permissions: UserPermissions;
  }) => ActionResult;
  updateEmployee: (id: string, patch: Partial<Pick<UserAccount, 'name' | 'mobile' | 'designation' | 'active' | 'permissions'>>) => ActionResult;
  hasPermission: (key: keyof UserPermissions) => boolean;

  // Products
  saveProduct: (input: Omit<Product, 'id' | 'syncStatus' | 'updatedAt' | 'createdAt' | 'weightedAvgCost'> & { id?: string; weightedAvgCost?: number }) => ActionResult;
  bulkUpdateProductPrices: (updates: { id: string; mrp?: number; purchasePrice: number; sellingPrice: number }[]) => ActionResult;
  deleteProduct: (id: string) => ActionResult;
  restoreDeletedProduct: (productId: string) => ActionResult;
  permanentlyDeleteProduct: (productId: string) => ActionResult;
  emptyProductBin: () => void;

  // Purchases
  createPurchase: (input: PurchaseInput) => ActionResult;
  updatePurchaseDetails: (id: string, patch: Partial<Pick<Purchase, 'notes' | 'purchaseDate' | 'source' | 'invoiceFileName' | 'invoiceDataUrl' | 'paymentMethod'>>) => ActionResult;
  confirmPendingPurchase: (id: string) => ActionResult;
  cancelOrReturnPurchase: (id: string, newStatus: 'Cancelled' | 'Returned', reason: string) => ActionResult;
  deletePurchase: (id: string) => ActionResult;
  restoreDeletedPurchase: (purchaseId: string) => ActionResult;
  permanentlyDeletePurchase: (purchaseId: string) => ActionResult;
  emptyPurchaseBin: () => void;

  // Inventory
  adjustStock: (input: {
    productId: string;
    movementType: StockMovementType;
    quantity: number;
    direction: 'in' | 'out';
    date: string;
    reason: string;
  }) => ActionResult;

  // Sales
  createSale: (input: SaleInput) => ActionResult;
  updateSaleNotes: (id: string, notes: string, dueDate?: string) => ActionResult;
  cancelOrReturnSale: (id: string, newStatus: 'Cancelled' | 'Returned', reason: string) => ActionResult;
  deleteSale: (id: string) => ActionResult;
  restoreDeletedBill: (saleId: string) => ActionResult;
  permanentlyDeleteBill: (saleId: string) => ActionResult;
  emptyTrashBin: () => void;

  // Customer Orders (Bookings before billing)
  saveCustomerOrder: (input: {
    id?: string;
    customerId: string;
    orderDate: string;
    items: { productId: string; quantity: number; sellingPrice: number }[];
    notes?: string;
  }) => ActionResult;
  updateCustomerOrderStatus: (id: string, status: CustomerOrderStatus) => ActionResult;
  convertOrderToSale: (id: string) => ActionResult;
  deleteCustomerOrder: (id: string) => ActionResult;

  // Customers & Areas & Suppliers
  saveCustomer: (input: Omit<Customer, 'id' | 'syncStatus' | 'updatedAt'> & { id?: string }) => ActionResult;
  deleteCustomer: (id: string) => ActionResult;
  saveArea: (input: Omit<Area, 'id' | 'syncStatus' | 'updatedAt'> & { id?: string }) => ActionResult;
  deleteArea: (id: string) => ActionResult;
  saveSupplier: (input: Omit<Supplier, 'id' | 'syncStatus' | 'updatedAt'> & { id?: string }) => ActionResult;
  deleteSupplier: (id: string) => ActionResult;

  // Payments
  recordPayment: (input: {
    direction: 'customer' | 'supplier';
    referenceId: string;
    amount: number;
    paymentDate: string;
    paymentMethod: PaymentMethod;
    notes?: string;
  }) => ActionResult;

  // Expenses
  saveExpense: (input: Omit<Expense, 'id' | 'syncStatus' | 'updatedAt' | 'createdAt'> & { id?: string }) => ActionResult;
  deleteExpense: (id: string) => ActionResult;

  // Notifications
  notifications: NotificationItem[];
  unreadNotificationCount: number;
  markNotificationRead: (id: string) => void;
  markAllNotificationsRead: () => void;

  // Settings, Sync & Backup
  updateBusinessProfile: (patch: Partial<BusinessProfile>) => void;
  updateSettings: (patch: Partial<AppSettings>) => void;
  triggerSync: () => Promise<void>;
  restoreFromBackup: (backupData: AppDataState, autoLoginOwner?: boolean) => ActionResult;
  resetDemoData: () => void;
  clearBusinessData: () => void;
}

const SESSION_USER_KEY = 'smart_shop_session_user_id';
const AppContext = createContext<AppContextValue | null>(null);

function makeQueueItem(
  entityType: SyncQueueItem['entityType'],
  entityId: string,
  action: SyncQueueItem['action'],
  payloadSummary: string
): SyncQueueItem {
  return {
    id: generateUid('sync'),
    entityType,
    entityId,
    action,
    payloadSummary,
    createdAt: new Date().toISOString(),
    attempts: 0,
    status: 'queued',
  };
}

export const AppProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const initialRegistry = useMemo(() => loadShopRegistry(), []);
  const [shops, setShops] = useState<ShopSlot[]>(initialRegistry.shops);
  const [activeShopId, setActiveShopId] = useState<string>(initialRegistry.activeShopId);
  const activeShopIdRef = useRef<string>(initialRegistry.activeShopId);
  const [state, setState] = useState<AppDataState>(() => createSeedData());
  const [isLoading, setIsLoading] = useState(true);
  const [storageEngine, setStorageEngine] = useState<StorageEngine>('web_local_storage');
  const [isOnline, setIsOnline] = useState<boolean>(
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );
  const [isSyncing, setIsSyncing] = useState(false);
  const [lastSyncMessage, setLastSyncMessage] = useState<string | null>(null);
  const [currentUserId, setCurrentUserId] = useState<string | null>(() => {
    try {
      return localStorage.getItem(SESSION_USER_KEY);
    } catch {
      return null;
    }
  });
  const [activeModule, setActiveModule] = useState<ModuleKey>('dashboard');
  const [navFocusId, setNavFocusId] = useState<string | null>(null);
  const [repeatOrderDraft, setRepeatOrderDraft] = useState<RepeatOrderDraft | null>(null);
  const [toasts, setToasts] = useState<ToastMessage[]>([]);
  const hydratedRef = useRef(false);
  const autoPushTimerRef = useRef<number | null>(null);
  const skipNextAutoPushRef = useRef(false);

  const showToast = useCallback((message: string, type: ToastMessage['type'] = 'success') => {
    const id = generateUid('toast');
    setToasts((prev) => [...prev.slice(-3), { id, type, message }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 3600);
  }, []);

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  // Load initial database state for active shop
  useEffect(() => {
    let mounted = true;
    (async () => {
      const engine = await dbRepository.initialize();
      const loaded = await dbRepository.loadState(activeShopIdRef.current);
      if (!mounted) return;
      setStorageEngine(engine);
      if (loaded && loaded.products && loaded.users) {
        setState(loaded);
        const shopName = loaded.businessProfile?.shopName || 'My Shop';
        setShops((prev) => {
          const next = prev.map((s) =>
            s.id === activeShopIdRef.current ? { ...s, name: shopName } : s
          );
          saveShopRegistry({ activeShopId: activeShopIdRef.current, shops: next });
          return next;
        });
      } else {
        const seed = createSeedData();
        setState(seed);
        await dbRepository.saveState(seed, activeShopIdRef.current);
      }
      const online = await getNetworkStatus();
      setIsOnline(online);
      hydratedRef.current = true;
      setIsLoading(false);
    })();
    return () => {
      mounted = false;
    };
  }, []);

  // Auto-pull newer cloud state once on startup when signed into Supabase
  useEffect(() => {
    if (!hydratedRef.current || isLoading) return;
    let cancelled = false;
    (async () => {
      const cloudUser = await getCloudSessionUser();
      if (!cloudUser || cancelled) return;
      const currentShopId = activeShopIdRef.current;
      const pulled = await pullShopStateFromCloud(currentShopId);
      if (cancelled || !pulled.ok || !pulled.data) return;

      // Sync any extra shops created on another device into Switch Shop registry
      if (pulled.data.extraShops) {
        const extras = pulled.data.extraShops;
        for (const [extId, entry] of Object.entries(extras)) {
          if (extId === currentShopId) continue;
          const localCopy = await dbRepository.loadState(extId);
          const localCopyTs = localCopy?.settings?.lastSyncedAt || '';
          if (!localCopy || (entry.updatedAt && entry.updatedAt > localCopyTs)) {
            await dbRepository.saveState(
              { ...entry.state, settings: { ...entry.state.settings, lastSyncedAt: entry.updatedAt } },
              extId
            );
          }
        }
        setShops((prev) => {
          const next = [...prev];
          let changed = false;
          for (const [extId, entry] of Object.entries(extras)) {
            if (!next.some((s) => s.id === extId)) {
              next.push({ id: extId, name: entry.name, updatedAt: entry.updatedAt });
              changed = true;
            }
          }
          if (changed) saveShopRegistry({ activeShopId: currentShopId, shops: next });
          return changed ? next : prev;
        });
      }

      const localTs = state.settings.lastSyncedAt || '';
      if (!localTs || pulled.data.updatedAt > localTs) {
        // Only auto-apply if remote timestamp is strictly newer
        skipNextAutoPushRef.current = true;
        setState({
          ...pulled.data.state,
          settings: {
            ...pulled.data.state.settings,
            lastSyncedAt: pulled.data.updatedAt,
          },
        });
        showToast('Synced latest data from cloud!', 'info');
      }
    })();
    return () => {
      cancelled = true;
    };
    // Run once after initial hydration completes
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isLoading]);

  // Persist state changes cleanly to the active shop slot + debounced Supabase auto-push
  useEffect(() => {
    if (!hydratedRef.current) return;
    const shopId = activeShopIdRef.current;
    dbRepository.saveState(state, shopId).catch((err) => {
      console.error('Failed to persist state:', err);
    });
    const currentName = state.businessProfile?.shopName || 'My Shop';
    setShops((prev) => {
      const existing = prev.find((s) => s.id === shopId);
      if (existing && existing.name === currentName) return prev;
      const next = prev.map((s) =>
        s.id === shopId ? { ...s, name: currentName, updatedAt: new Date().toISOString() } : s
      );
      saveShopRegistry({ activeShopId: shopId, shops: next });
      return next;
    });

    if (skipNextAutoPushRef.current) {
      skipNextAutoPushRef.current = false;
      return;
    }

    // Debounced hands-free auto-push to Supabase when online & signed in
    if (autoPushTimerRef.current) {
      window.clearTimeout(autoPushTimerRef.current);
    }
    if (isOnline && state.settings.autoSyncOnReconnect && state.users.length > 0) {
      autoPushTimerRef.current = window.setTimeout(async () => {
        const cloudUser = await getCloudSessionUser();
        if (!cloudUser) return;
        const res = await pushShopStateToCloud(state, shopId);
        if (res.ok && res.data?.updatedAt) {
          skipNextAutoPushRef.current = true;
          setState((prev) => ({
            ...prev,
            settings: { ...prev.settings, lastSyncedAt: res.data!.updatedAt },
          }));
        }
      }, 2500);
    }
  }, [state, isOnline]);

  // Multi-shop switch / create / remove
  const switchShop = useCallback(
    async (shopId: string) => {
      if (shopId === activeShopIdRef.current) return;
      // Save current shop before switching
      await dbRepository.saveState(state, activeShopIdRef.current);
      const nextState = (await dbRepository.loadState(shopId)) || createSeedData();
      activeShopIdRef.current = shopId;
      hydratedRef.current = false;
      setActiveShopId(shopId);
      setState(nextState);
      setCurrentUserId(null);
      try {
        localStorage.removeItem(SESSION_USER_KEY);
      } catch {
        // ignore
      }
      setActiveModule('dashboard');
      setShops((prev) => {
        saveShopRegistry({ activeShopId: shopId, shops: prev });
        return prev;
      });
      setTimeout(() => {
        hydratedRef.current = true;
      }, 0);
      const targetName = nextState.businessProfile?.shopName || 'Shop';
      showToast(`Switched to ${targetName}`, 'info');
    },
    [state, showToast]
  );

  const createAndSwitchShop = useCallback(
    async (shopName: string): Promise<ActionResult> => {
      const cleanName = shopName.trim();
      if (!cleanName) return { ok: false, error: 'Please enter a shop name.' };
      // Save current shop first
      await dbRepository.saveState(state, activeShopIdRef.current);
      const newId = generateUid('shop');
      const now = new Date().toISOString();
      const freshState = createSeedData();
      freshState.businessProfile.shopName = cleanName;
      await dbRepository.saveState(freshState, newId);

      const newSlot: ShopSlot = { id: newId, name: cleanName, updatedAt: now };
      activeShopIdRef.current = newId;
      hydratedRef.current = false;
      setShops((prev) => {
        const next = [...prev, newSlot];
        saveShopRegistry({ activeShopId: newId, shops: next });
        return next;
      });
      setActiveShopId(newId);
      setState(freshState);
      setCurrentUserId(null);
      try {
        localStorage.removeItem(SESSION_USER_KEY);
      } catch {
        // ignore
      }
      setActiveModule('dashboard');
      setTimeout(() => {
        hydratedRef.current = true;
      }, 0);
      showToast(`Created "${cleanName}"! Sign up to set its login.`, 'success');
      return { ok: true, id: newId };
    },
    [state, showToast]
  );

  const removeShop = useCallback(
    async (shopId: string): Promise<ActionResult> => {
      if (shops.length <= 1) {
        return { ok: false, error: 'Cannot remove your only shop.' };
      }
      const remaining = shops.filter((s) => s.id !== shopId);
      await dbRepository.deleteShopState(shopId);
      const nextActiveId = activeShopIdRef.current === shopId ? remaining[0].id : activeShopIdRef.current;
      saveShopRegistry({ activeShopId: nextActiveId, shops: remaining });
      setShops(remaining);
      if (activeShopIdRef.current === shopId) {
        const loaded = (await dbRepository.loadState(nextActiveId)) || createSeedData();
        activeShopIdRef.current = nextActiveId;
        hydratedRef.current = false;
        setActiveShopId(nextActiveId);
        setState(loaded);
        setCurrentUserId(null);
        setTimeout(() => {
          hydratedRef.current = true;
        }, 0);
      }
      showToast('Shop removed from this device.', 'info');
      return { ok: true };
    },
    [shops, showToast]
  );

  // Network listeners
  useEffect(() => {
    const onOnline = () => setIsOnline(true);
    const onOffline = () => setIsOnline(false);
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
    };
  }, []);

  const currentUser = useMemo(
    () => state.users.find((u) => u.id === currentUserId && u.active) || null,
    [state.users, currentUserId]
  );

  const navigateTo = useCallback((module: ModuleKey, focusId?: string) => {
    setActiveModule(module);
    setNavFocusId(focusId || null);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  const clearNavFocus = useCallback(() => {
    setNavFocusId(null);
  }, []);

  const startRepeatOrder = useCallback((draft: RepeatOrderDraft) => {
    setRepeatOrderDraft(draft);
    setActiveModule('sales');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  const clearRepeatOrderDraft = useCallback(() => {
    setRepeatOrderDraft(null);
  }, []);

  const hasPermission = useCallback(
    (key: keyof UserPermissions): boolean => {
      if (!currentUser) return false;
      if (currentUser.role === 'owner') return true;
      return Boolean(currentUser.permissions[key]);
    },
    [currentUser]
  );

  // --- AUTH ---
  const setupOwnerAccount = useCallback(
    (input: {
      shopName: string;
      ownerName: string;
      mobile: string;
      username: string;
      password: string;
    }): ActionResult => {
      const shopName = input.shopName.trim();
      const ownerName = input.ownerName.trim();
      const mobile = input.mobile.replace(/\D/g, '');
      const username = (input.username.trim() || mobile).toLowerCase();

      if (!shopName) return { ok: false, error: 'Please enter your shop name.' };
      if (!ownerName) return { ok: false, error: 'Please enter your name.' };
      if (mobile.length < 10) return { ok: false, error: 'Please enter a valid 10-digit mobile number.' };
      if (input.password.length < 4) return { ok: false, error: 'Password must be at least 4 characters.' };

      const ownerId = generateUid('usr');
      const now = new Date().toISOString();
      const owner: UserAccount = {
        id: ownerId,
        name: ownerName,
        username,
        mobile,
        passwordHash: hashPasswordSync(input.password),
        role: 'owner',
        designation: 'Owner',
        active: true,
        permissions: OWNER_PERMISSIONS,
        createdAt: now,
      };

      setState((prev) => ({
        ...prev,
        isDemoSeeded: false,
        users: [owner],
        businessProfile: {
          ...prev.businessProfile,
          shopName,
          ownerName,
          mobile,
        },
      }));
      setCurrentUserId(ownerId);
      try {
        localStorage.setItem(SESSION_USER_KEY, ownerId);
      } catch {
        // Ignore storage error
      }
      setActiveModule('dashboard');
      showToast(`Welcome to ${shopName}!`, 'success');
      return { ok: true, id: ownerId };
    },
    [showToast]
  );

  const login = useCallback(
    (identifier: string, password: string): ActionResult => {
      const cleanId = identifier.trim().toLowerCase();
      const cleanDigits = cleanId.replace(/\D/g, '');
      if (!cleanId || !password) {
        return { ok: false, error: 'Please enter mobile/username and password.' };
      }
      const matched = state.users.find(
        (u) =>
          (u.username.toLowerCase() === cleanId ||
            (cleanDigits.length >= 10 && u.mobile.replace(/\D/g, '') === cleanDigits)) &&
          verifyPassword(password, u.passwordHash)
      );
      if (!matched) {
        return { ok: false, error: 'Wrong mobile/username or password.' };
      }
      if (!matched.active) {
        return { ok: false, error: 'This account is disabled. Ask the owner to enable it.' };
      }
      setCurrentUserId(matched.id);
      try {
        localStorage.setItem(SESSION_USER_KEY, matched.id);
      } catch {
        // Ignore storage error
      }
      setActiveModule('dashboard');
      showToast(`Welcome back, ${matched.name}!`, 'success');
      return { ok: true, id: matched.id };
    },
    [state.users, showToast]
  );

  const logout = useCallback(() => {
    setCurrentUserId(null);
    try {
      localStorage.removeItem(SESSION_USER_KEY);
    } catch {
      // Ignore
    }
    setActiveModule('dashboard');
  }, []);

  const changePassword = useCallback(
    (userId: string, oldPassword: string, newPassword: string): ActionResult => {
      if (newPassword.trim().length < 4) {
        return { ok: false, error: 'New password must be at least 4 characters.' };
      }
      const user = state.users.find((u) => u.id === userId);
      if (!user) return { ok: false, error: 'User not found.' };
      if (!verifyPassword(oldPassword, user.passwordHash)) {
        return { ok: false, error: 'Current password is incorrect.' };
      }
      setState((prev) => ({
        ...prev,
        users: prev.users.map((u) =>
          u.id === userId ? { ...u, passwordHash: hashPasswordSync(newPassword) } : u
        ),
      }));
      showToast('Password updated locally.', 'success');
      return { ok: true };
    },
    [state.users, showToast]
  );

  const addEmployee = useCallback(
    (input: {
      name: string;
      username: string;
      mobile: string;
      password: string;
      designation: string;
      permissions: UserPermissions;
    }): ActionResult => {
      if (!input.name.trim() || !input.username.trim() || !input.password.trim()) {
        return { ok: false, error: 'Name, username, and password are required.' };
      }
      const exists = state.users.some(
        (u) => u.username.toLowerCase() === input.username.trim().toLowerCase()
      );
      if (exists) return { ok: false, error: 'Username already exists.' };

      const newUser: UserAccount = {
        id: generateUid('usr'),
        name: input.name.trim(),
        username: input.username.trim().toLowerCase(),
        mobile: input.mobile.trim(),
        passwordHash: hashPasswordSync(input.password),
        role: 'employee',
        designation: input.designation.trim() || 'Staff Member',
        active: true,
        permissions: input.permissions || DEFAULT_EMPLOYEE_PERMISSIONS,
        createdAt: new Date().toISOString(),
      };
      setState((prev) => ({ ...prev, users: [...prev.users, newUser] }));
      showToast(`Employee "${newUser.name}" added.`, 'success');
      return { ok: true, id: newUser.id };
    },
    [state.users, showToast]
  );

  const updateEmployee = useCallback(
    (
      id: string,
      patch: Partial<Pick<UserAccount, 'name' | 'mobile' | 'designation' | 'active' | 'permissions'>>
    ): ActionResult => {
      setState((prev) => ({
        ...prev,
        users: prev.users.map((u) => (u.id === id ? { ...u, ...patch } : u)),
      }));
      showToast('Employee permissions updated.', 'success');
      return { ok: true };
    },
    [showToast]
  );

  // --- PRODUCTS ---
  const saveProduct = useCallback(
    (
      input: Omit<Product, 'id' | 'syncStatus' | 'updatedAt' | 'createdAt' | 'weightedAvgCost'> & {
        id?: string;
        weightedAvgCost?: number;
      }
    ): ActionResult => {
      if (!input.name.trim()) return { ok: false, error: 'Product name is required.' };
      if (input.sellingPrice < 0 || input.purchasePrice < 0) {
        return { ok: false, error: 'Prices cannot be negative.' };
      }
      const now = new Date().toISOString();
      const today = toISODate();

      if (input.id) {
        const existing = state.products.find((p) => p.id === input.id);
        if (!existing) return { ok: false, error: 'Product not found.' };
        const editedMrp = input.mrp && input.mrp > 0 ? roundCurrency(input.mrp) : undefined;
        setState((prev) => ({
          ...prev,
          products: prev.products.map((p) =>
            p.id === input.id
              ? {
                  ...p,
                  ...input,
                  name: input.name.trim(),
                  mrp: editedMrp,
                  weightedAvgCost:
                    input.weightedAvgCost ?? (existing.weightedAvgCost || input.purchasePrice),
                  syncStatus: 'pending_sync',
                  updatedAt: now,
                  isDemoData: false,
                }
              : p
          ),
          syncQueue: [
            makeQueueItem('product', input.id!, 'UPDATE', `Updated product: ${formatProductLabel(input.name, editedMrp)}`),
            ...prev.syncQueue,
          ],
        }));
        showToast('Product updated.', 'success');
        return { ok: true, id: input.id };
      }

      const incomingMrp = input.mrp && input.mrp > 0 ? roundCurrency(input.mrp) : undefined;
      const incomingPrice = roundCurrency(input.sellingPrice);
      const isSameVariant = (p: Product) =>
        p.name.trim().toLowerCase() === input.name.trim().toLowerCase() &&
        (p.mrp || 0) === (incomingMrp || 0) &&
        roundCurrency(p.sellingPrice) === incomingPrice;

      const duplicate = state.products.find(isSameVariant);
      if (duplicate) {
        return {
          ok: false,
          error: `"${formatProductLabel(duplicate.name, duplicate.mrp)}" at ₹${duplicate.sellingPrice} already exists. Change MRP or sell price to add a separate pack.`,
        };
      }

      const id = generateUid('prod');
      const newProduct: Product = {
        ...input,
        id,
        name: input.name.trim(),
        mrp: incomingMrp,
        weightedAvgCost: roundCurrency(input.weightedAvgCost ?? input.purchasePrice),
        createdAt: today,
        syncStatus: 'pending_sync',
        updatedAt: now,
        isDemoData: false,
      };
      const openingMovement: StockMovement[] =
        input.stockQty > 0
          ? [
              {
                id: generateUid('mv'),
                productId: id,
                productName: formatProductLabel(newProduct.name, newProduct.mrp),
                movementType: 'STOCK_IN',
                quantityChange: input.stockQty,
                balanceAfter: input.stockQty,
                date: today,
                reason: 'Opening stock when product was created',
                referenceType: 'MANUAL',
                createdAt: now,
                syncStatus: 'pending_sync',
                updatedAt: now,
              },
            ]
          : [];

      setState((prev) => ({
        ...prev,
        products: [newProduct, ...prev.products],
        stockMovements: [...openingMovement, ...prev.stockMovements],
        syncQueue: [
          makeQueueItem('product', id, 'CREATE', `Added product: ${newProduct.name}`),
          ...prev.syncQueue,
        ],
      }));
      showToast(`Product "${newProduct.name}" added.`, 'success');
      return { ok: true, id };
    },
    [state.products, showToast]
  );

  const bulkUpdateProductPrices = useCallback(
    (updates: { id: string; mrp?: number; purchasePrice: number; sellingPrice: number }[]): ActionResult => {
      if (updates.length === 0) return { ok: false, error: 'No price changes to save.' };
      const updateMap = new Map(updates.map((u) => [u.id, u]));
      const now = new Date().toISOString();
      setState((prev) => ({
        ...prev,
        products: prev.products.map((p) => {
          const u = updateMap.get(p.id);
          if (!u) return p;
          const nextBuy = roundCurrency(Math.max(0, u.purchasePrice));
          const nextSell = roundCurrency(Math.max(0, u.sellingPrice));
          const nextMrp = u.mrp && u.mrp > 0 ? roundCurrency(u.mrp) : undefined;
          return {
            ...p,
            mrp: nextMrp,
            purchasePrice: nextBuy,
            weightedAvgCost: nextBuy,
            sellingPrice: nextSell,
            syncStatus: 'pending_sync',
            updatedAt: now,
          };
        }),
      }));
      showToast(`Updated prices for ${updates.length} ${updates.length === 1 ? 'item' : 'items'}!`, 'success');
      return { ok: true };
    },
    [showToast]
  );

  const deleteProduct = useCallback(
    (id: string): ActionResult => {
      const product = state.products.find((p) => p.id === id);
      if (!product) return { ok: false, error: 'Product not found.' };
      const usedInSale = state.sales.some((s) => s.items.some((i) => i.productId === id));
      const usedInPurchase = state.purchases.some((p) => p.items.some((i) => i.productId === id));
      if (usedInSale || usedInPurchase) {
        return {
          ok: false,
          error:
            'Cannot delete this product because it is used in purchase or sales history. You can set its stock to 0 instead.',
        };
      }
      const now = new Date().toISOString();
      setState((prev) => {
        const linkedMovements = prev.stockMovements.filter((m) => m.productId === id);
        const binRecord = {
          id: product.id,
          deletedAt: now,
          product,
          linkedMovements,
        };
        return {
          ...prev,
          products: prev.products.filter((p) => p.id !== id),
          deletedProducts: [binRecord, ...(prev.deletedProducts || [])],
          stockMovements: prev.stockMovements.filter((m) => m.productId !== id),
          syncQueue: [makeQueueItem('product', id, 'DELETE', `Moved product ${product.name} to bin`), ...prev.syncQueue],
        };
      });
      showToast(`"${product.name}" moved to Bin. Restore anytime from Products → Bin.`, 'info');
      return { ok: true };
    },
    [state.products, state.sales, state.purchases, showToast]
  );

  const restoreDeletedProduct = useCallback(
    (productId: string): ActionResult => {
      const rec = (state.deletedProducts || []).find((p) => p.id === productId);
      if (!rec) return { ok: false, error: 'Deleted product not found.' };
      const duplicate = state.products.find(
        (p) =>
          p.name.trim().toLowerCase() === rec.product.name.trim().toLowerCase() &&
          (p.mrp || 0) === (rec.product.mrp || 0) &&
          roundCurrency(p.sellingPrice) === roundCurrency(rec.product.sellingPrice)
      );
      if (duplicate) {
        return {
          ok: false,
          error: `"${formatProductLabel(duplicate.name, duplicate.mrp)}" at ₹${duplicate.sellingPrice} already exists. Rename or delete it first.`,
        };
      }
      const now = new Date().toISOString();
      setState((prev) => ({
        ...prev,
        products: [{ ...rec.product, updatedAt: now, syncStatus: 'pending_sync' }, ...prev.products],
        deletedProducts: (prev.deletedProducts || []).filter((p) => p.id !== productId),
        stockMovements: [...rec.linkedMovements, ...prev.stockMovements],
        syncQueue: [makeQueueItem('product', productId, 'CREATE', `Restored product ${rec.product.name}`), ...prev.syncQueue],
      }));
      showToast(`"${rec.product.name}" restored!`, 'success');
      return { ok: true };
    },
    [state.deletedProducts, state.products, showToast]
  );

  const permanentlyDeleteProduct = useCallback(
    (productId: string): ActionResult => {
      const rec = (state.deletedProducts || []).find((p) => p.id === productId);
      if (!rec) return { ok: false, error: 'Deleted product not found.' };
      setState((prev) => ({
        ...prev,
        deletedProducts: (prev.deletedProducts || []).filter((p) => p.id !== productId),
      }));
      showToast(`"${rec.product.name}" deleted forever.`, 'info');
      return { ok: true };
    },
    [state.deletedProducts, showToast]
  );

  const emptyProductBin = useCallback(() => {
    setState((prev) => ({ ...prev, deletedProducts: [] }));
    showToast('Deleted Products Bin emptied.', 'info');
  }, [showToast]);

  // --- PURCHASES ---
  const createPurchase = useCallback(
    (input: PurchaseInput): ActionResult => {
      if (!input.supplierId) return { ok: false, error: 'Please select a supplier.' };
      if (input.items.length === 0) return { ok: false, error: 'Add at least one product.' };
      for (const it of input.items) {
        if (!it.productId || it.quantity <= 0 || it.unitPrice < 0) {
          return { ok: false, error: 'All purchase items need valid product, positive quantity, and non-negative price.' };
        }
      }
      const supplier = state.suppliers.find((s) => s.id === input.supplierId);
      if (!supplier) return { ok: false, error: 'Selected supplier not found.' };

      const now = new Date().toISOString();
      const docId =
        input.id?.trim() ||
        generateDocId(state.businessProfile.purchasePrefix || 'PUR', state.purchases.map((p) => p.id));

      if (state.purchases.some((p) => p.id === docId)) {
        return { ok: false, error: `Duplicate purchase ID "${docId}".` };
      }

      const rawSubtotal = roundCurrency(
        input.items.reduce((acc, it) => acc + it.quantity * it.unitPrice, 0)
      );
      const extraTotal = roundCurrency(
        input.deliveryCharges + input.transportationCharges + input.additionalExpenses - input.discount
      );
      const finalCost = roundCurrency(Math.max(0, rawSubtotal + extraTotal));
      const amountPaid = roundCurrency(Math.max(0, Math.min(input.amountPaid, finalCost)));
      const pendingAmount = roundCurrency(Math.max(0, finalCost - amountPaid));
      const paymentStatus =
        pendingAmount <= 0 ? 'Paid' : amountPaid > 0 ? 'Partial' : 'Unpaid';

      const lineItems: PurchaseLineItem[] = input.items.map((it) => {
        const prod = state.products.find((p) => p.id === it.productId)!;
        const lineSubtotal = roundCurrency(it.quantity * it.unitPrice);
        const weight = rawSubtotal > 0 ? lineSubtotal / rawSubtotal : 1 / input.items.length;
        const allocatedExtraCost = state.settings.includeDeliveryInProductCost
          ? roundCurrency(extraTotal * weight)
          : 0;
        const effectiveUnitCost = roundCurrency(
          Math.max(0, (lineSubtotal + allocatedExtraCost) / it.quantity)
        );
        return {
          id: generateUid('pi'),
          productId: prod.id,
          productName: formatProductLabel(prod.name, prod.mrp),
          mrp: prod.mrp,
          category: prod.category,
          quantity: it.quantity,
          unitPrice: it.unitPrice,
          lineSubtotal,
          allocatedExtraCost,
          effectiveUnitCost,
        };
      });

      const purchase: Purchase = {
        id: docId,
        source: input.source,
        supplierId: supplier.id,
        supplierName: supplier.name,
        purchaseDate: input.purchaseDate,
        items: lineItems,
        subtotal: rawSubtotal,
        deliveryCharges: roundCurrency(input.deliveryCharges),
        transportationCharges: roundCurrency(input.transportationCharges),
        additionalExpenses: roundCurrency(input.additionalExpenses),
        discount: roundCurrency(input.discount),
        finalCost,
        amountPaid,
        pendingAmount,
        paymentMethod: input.paymentMethod,
        paymentStatus,
        status: input.status,
        invoiceFileName: input.invoiceFileName,
        invoiceDataUrl: input.invoiceDataUrl,
        notes: input.notes,
        createdAt: now,
        syncStatus: 'pending_sync',
        updatedAt: now,
        isDemoData: false,
      };

      setState((prev) => {
        let updatedProducts = [...prev.products];
        const newMovements: StockMovement[] = [];

        if (purchase.status === 'Confirmed') {
          for (const item of purchase.items) {
            updatedProducts = updatedProducts.map((p) => {
              if (p.id !== item.productId) return p;
              const newQty = roundCurrency(p.stockQty + item.quantity);
              const newWac = calculateWeightedAvgCost(
                p.stockQty,
                p.weightedAvgCost || p.purchasePrice,
                item.quantity,
                item.effectiveUnitCost
              );
              newMovements.push({
                id: generateUid('mv'),
                productId: p.id,
                productName: p.name,
                movementType: 'PURCHASE',
                quantityChange: item.quantity,
                balanceAfter: newQty,
                date: purchase.purchaseDate,
                reason: `Purchased from ${purchase.supplierName} (${purchase.source})`,
                referenceId: purchase.id,
                referenceType: 'PURCHASE',
                createdAt: now,
                syncStatus: 'pending_sync',
                updatedAt: now,
              });
              return {
                ...p,
                stockQty: newQty,
                purchasePrice: item.unitPrice,
                weightedAvgCost: newWac,
                supplierId: purchase.supplierId,
                purchaseSource: purchase.source,
                updatedAt: now,
                syncStatus: 'pending_sync',
              };
            });
          }
        }

        const newPayments: PaymentRecord[] =
          purchase.status === 'Confirmed' && purchase.amountPaid > 0
            ? [
                {
                  id: generateUid('pay'),
                  direction: 'supplier',
                  partyId: purchase.supplierId,
                  partyName: purchase.supplierName,
                  referenceId: purchase.id,
                  totalBillAmount: purchase.finalCost,
                  amount: purchase.amountPaid,
                  paymentDate: purchase.purchaseDate,
                  paymentMethod: purchase.paymentMethod,
                  notes: 'Initial payment recorded with purchase',
                  createdAt: now,
                  syncStatus: 'pending_sync',
                  updatedAt: now,
                },
              ]
            : [];

        return {
          ...prev,
          purchases: [purchase, ...prev.purchases],
          products: updatedProducts,
          stockMovements: [...newMovements, ...prev.stockMovements],
          payments: [...newPayments, ...prev.payments],
          syncQueue: [
            makeQueueItem('purchase', purchase.id, 'CREATE', `Purchase ${purchase.id} (${formatINR(purchase.finalCost)})`),
            ...prev.syncQueue,
          ],
        };
      });

      showToast(
        purchase.status === 'Confirmed'
          ? `Purchase ${docId} confirmed & inventory updated!`
          : `Purchase ${docId} saved as Pending.`,
        'success'
      );
      return { ok: true, id: docId };
    },
    [state.suppliers, state.products, state.purchases, state.businessProfile.purchasePrefix, state.settings.includeDeliveryInProductCost, showToast]
  );

  const updatePurchaseDetails = useCallback(
    (
      id: string,
      patch: Partial<Pick<Purchase, 'notes' | 'purchaseDate' | 'source' | 'invoiceFileName' | 'invoiceDataUrl' | 'paymentMethod'>>
    ): ActionResult => {
      const now = new Date().toISOString();
      setState((prev) => ({
        ...prev,
        purchases: prev.purchases.map((p) =>
          p.id === id ? { ...p, ...patch, updatedAt: now, syncStatus: 'pending_sync' } : p
        ),
        syncQueue: [makeQueueItem('purchase', id, 'UPDATE', `Updated purchase ${id}`), ...prev.syncQueue],
      }));
      showToast('Purchase details updated.', 'success');
      return { ok: true, id };
    },
    [showToast]
  );

  const confirmPendingPurchase = useCallback(
    (id: string): ActionResult => {
      const purchase = state.purchases.find((p) => p.id === id);
      if (!purchase || purchase.status !== 'Pending') {
        return { ok: false, error: 'Only pending purchases can be confirmed.' };
      }
      const now = new Date().toISOString();
      setState((prev) => {
        let updatedProducts = [...prev.products];
        const newMovements: StockMovement[] = [];
        for (const item of purchase.items) {
          updatedProducts = updatedProducts.map((p) => {
            if (p.id !== item.productId) return p;
            const newQty = roundCurrency(p.stockQty + item.quantity);
            const newWac = calculateWeightedAvgCost(
              p.stockQty,
              p.weightedAvgCost || p.purchasePrice,
              item.quantity,
              item.effectiveUnitCost
            );
            newMovements.push({
              id: generateUid('mv'),
              productId: p.id,
              productName: p.name,
              movementType: 'PURCHASE',
              quantityChange: item.quantity,
              balanceAfter: newQty,
              date: toISODate(),
              reason: `Confirmed pending purchase ${purchase.id}`,
              referenceId: purchase.id,
              referenceType: 'PURCHASE',
              createdAt: now,
              syncStatus: 'pending_sync',
              updatedAt: now,
            });
            return { ...p, stockQty: newQty, weightedAvgCost: newWac, purchasePrice: item.unitPrice, updatedAt: now };
          });
        }
        return {
          ...prev,
          purchases: prev.purchases.map((p) =>
            p.id === id ? { ...p, status: 'Confirmed', updatedAt: now, syncStatus: 'pending_sync' } : p
          ),
          products: updatedProducts,
          stockMovements: [...newMovements, ...prev.stockMovements],
          syncQueue: [makeQueueItem('purchase', id, 'UPDATE', `Confirmed purchase ${id}`), ...prev.syncQueue],
        };
      });
      showToast(`Purchase ${id} confirmed and stock updated!`, 'success');
      return { ok: true };
    },
    [state.purchases, showToast]
  );

  const cancelOrReturnPurchase = useCallback(
    (id: string, newStatus: 'Cancelled' | 'Returned', reason: string): ActionResult => {
      const purchase = state.purchases.find((p) => p.id === id);
      if (!purchase) return { ok: false, error: 'Purchase not found.' };
      if (purchase.status === newStatus) return { ok: false, error: `Already ${newStatus}.` };

      const wasConfirmed = purchase.status === 'Confirmed';
      if (wasConfirmed && !state.settings.allowNegativeStock) {
        for (const item of purchase.items) {
          const prod = state.products.find((p) => p.id === item.productId);
          if (prod && prod.stockQty < item.quantity) {
            return {
              ok: false,
              error: `Cannot reverse "${prod.name}": only ${prod.stockQty} in stock, need ${item.quantity} to reverse this purchase.`,
            };
          }
        }
      }

      const now = new Date().toISOString();
      setState((prev) => {
        let updatedProducts = [...prev.products];
        const newMovements: StockMovement[] = [];
        if (wasConfirmed) {
          for (const item of purchase.items) {
            updatedProducts = updatedProducts.map((p) => {
              if (p.id !== item.productId) return p;
              const newQty = roundCurrency(p.stockQty - item.quantity);
              newMovements.push({
                id: generateUid('mv'),
                productId: p.id,
                productName: p.name,
                movementType: newStatus === 'Returned' ? 'PURCHASE_RETURN' : 'PURCHASE_CANCEL',
                quantityChange: -item.quantity,
                balanceAfter: newQty,
                date: toISODate(),
                reason: `${newStatus}: ${reason || purchase.id}`,
                referenceId: purchase.id,
                referenceType: 'RETURN',
                createdAt: now,
                syncStatus: 'pending_sync',
                updatedAt: now,
              });
              return { ...p, stockQty: newQty, updatedAt: now, syncStatus: 'pending_sync' };
            });
          }
        }
        return {
          ...prev,
          purchases: prev.purchases.map((p) =>
            p.id === id
              ? {
                  ...p,
                  status: newStatus,
                  notes: `${p.notes ? p.notes + ' | ' : ''}[${newStatus}] ${reason}`,
                  updatedAt: now,
                  syncStatus: 'pending_sync',
                }
              : p
          ),
          products: updatedProducts,
          stockMovements: [...newMovements, ...prev.stockMovements],
          syncQueue: [makeQueueItem('purchase', id, 'UPDATE', `${newStatus} purchase ${id}`), ...prev.syncQueue],
        };
      });

      showToast(`Purchase ${id} marked as ${newStatus}${wasConfirmed ? ' & stock reversed' : ''}.`, 'info');
      return { ok: true };
    },
    [state.purchases, state.products, state.settings.allowNegativeStock, showToast]
  );

  const deletePurchase = useCallback(
    (id: string): ActionResult => {
      const purchase = state.purchases.find((p) => p.id === id);
      if (!purchase) return { ok: false, error: 'Purchase not found.' };
      const wasConfirmed = purchase.status === 'Confirmed';

      if (wasConfirmed && !state.settings.allowNegativeStock) {
        for (const item of purchase.items) {
          const prod = state.products.find((p) => p.id === item.productId);
          if (prod && prod.stockQty < item.quantity) {
            return {
              ok: false,
              error: `Cannot move to bin: only ${prod.stockQty} of "${prod.name}" left in stock (need ${item.quantity} to reverse).`,
            };
          }
        }
      }

      const now = new Date().toISOString();
      setState((prev) => {
        let updatedProducts = [...prev.products];
        if (wasConfirmed) {
          for (const item of purchase.items) {
            updatedProducts = updatedProducts.map((p) =>
              p.id === item.productId
                ? { ...p, stockQty: roundCurrency(p.stockQty - item.quantity), updatedAt: now }
                : p
            );
          }
        }
        const linkedPayments = prev.payments.filter(
          (pay) => pay.direction === 'supplier' && pay.referenceId === id
        );
        const linkedMovements = prev.stockMovements.filter((m) => m.referenceId === id);
        const binRecord = {
          id: purchase.id,
          deletedAt: now,
          purchase,
          linkedPayments,
          linkedMovements,
        };
        return {
          ...prev,
          purchases: prev.purchases.filter((p) => p.id !== id),
          deletedPurchases: [binRecord, ...(prev.deletedPurchases || [])],
          products: updatedProducts,
          payments: prev.payments.filter((pay) => !(pay.direction === 'supplier' && pay.referenceId === id)),
          stockMovements: prev.stockMovements.filter((m) => m.referenceId !== id),
          syncQueue: [makeQueueItem('purchase', id, 'DELETE', `Moved purchase ${id} to bin`), ...prev.syncQueue],
        };
      });
      showToast(`Purchase ${id} moved to Bin${wasConfirmed ? ' & stock reversed' : ''}.`, 'info');
      return { ok: true };
    },
    [state.purchases, state.products, state.settings.allowNegativeStock, showToast]
  );

  const restoreDeletedPurchase = useCallback(
    (purchaseId: string): ActionResult => {
      const rec = (state.deletedPurchases || []).find((p) => p.id === purchaseId);
      if (!rec) return { ok: false, error: 'Deleted purchase not found.' };
      const wasConfirmed = rec.purchase.status === 'Confirmed';
      const now = new Date().toISOString();

      setState((prev) => {
        let updatedProducts = [...prev.products];
        if (wasConfirmed) {
          for (const item of rec.purchase.items) {
            updatedProducts = updatedProducts.map((p) =>
              p.id === item.productId
                ? { ...p, stockQty: roundCurrency(p.stockQty + item.quantity), updatedAt: now }
                : p
            );
          }
        }
        return {
          ...prev,
          purchases: [rec.purchase, ...prev.purchases.filter((p) => p.id !== purchaseId)],
          deletedPurchases: (prev.deletedPurchases || []).filter((p) => p.id !== purchaseId),
          products: updatedProducts,
          payments: [...rec.linkedPayments, ...prev.payments],
          stockMovements: [...rec.linkedMovements, ...prev.stockMovements],
          syncQueue: [makeQueueItem('purchase', purchaseId, 'CREATE', `Restored purchase ${purchaseId}`), ...prev.syncQueue],
        };
      });
      showToast(`Purchase ${purchaseId} restored!`, 'success');
      return { ok: true };
    },
    [state.deletedPurchases, showToast]
  );

  const permanentlyDeletePurchase = useCallback(
    (purchaseId: string): ActionResult => {
      setState((prev) => ({
        ...prev,
        deletedPurchases: (prev.deletedPurchases || []).filter((p) => p.id !== purchaseId),
      }));
      showToast(`Purchase ${purchaseId} deleted forever.`, 'info');
      return { ok: true };
    },
    [showToast]
  );

  const emptyPurchaseBin = useCallback(() => {
    setState((prev) => ({
      ...prev,
      deletedPurchases: [],
    }));
    showToast('Deleted purchases bin emptied.', 'info');
  }, [showToast]);

  // --- INVENTORY ADJUSTMENTS ---
  const adjustStock = useCallback(
    (input: {
      productId: string;
      movementType: StockMovementType;
      quantity: number;
      direction: 'in' | 'out';
      date: string;
      reason: string;
    }): ActionResult => {
      const prod = state.products.find((p) => p.id === input.productId);
      if (!prod) return { ok: false, error: 'Product not found.' };
      if (input.quantity <= 0) return { ok: false, error: 'Quantity must be positive.' };
      if (!input.reason.trim()) return { ok: false, error: 'Please provide a reason for stock movement.' };

      const delta = input.direction === 'in' ? input.quantity : -input.quantity;
      const newQty = roundCurrency(prod.stockQty + delta);
      if (newQty < 0 && !state.settings.allowNegativeStock) {
        return {
          ok: false,
          error: `Insufficient stock for "${prod.name}". Available: ${prod.stockQty}. Enable negative stock in Settings only if needed.`,
        };
      }

      const now = new Date().toISOString();
      const mv: StockMovement = {
        id: generateUid('mv'),
        productId: prod.id,
        productName: formatProductLabel(prod.name, prod.mrp),
        movementType: input.movementType,
        quantityChange: delta,
        balanceAfter: newQty,
        date: input.date,
        reason: input.reason.trim(),
        referenceId: `ADJ-${Date.now().toString().slice(-5)}`,
        referenceType: input.movementType === 'DAMAGED' ? 'DAMAGE' : 'MANUAL',
        createdAt: now,
        syncStatus: 'pending_sync',
        updatedAt: now,
      };

      setState((prev) => ({
        ...prev,
        products: prev.products.map((p) =>
          p.id === prod.id ? { ...p, stockQty: newQty, updatedAt: now, syncStatus: 'pending_sync' } : p
        ),
        stockMovements: [mv, ...prev.stockMovements],
        syncQueue: [makeQueueItem('stock_movement', mv.id, 'CREATE', `${input.movementType} ${delta} ${prod.name}`), ...prev.syncQueue],
      }));
      showToast(`Stock updated for "${prod.name}" (New balance: ${newQty}).`, 'success');
      return { ok: true, id: mv.id };
    },
    [state.products, state.settings.allowNegativeStock, showToast]
  );

  // --- SALES ---
  const createSale = useCallback(
    (input: SaleInput): ActionResult => {
      if (!input.customerId) return { ok: false, error: 'Please select a customer.' };
      if (input.items.length === 0) return { ok: false, error: 'Add at least one product to the sale.' };
      const customer = state.customers.find((c) => c.id === input.customerId);
      if (!customer) return { ok: false, error: 'Customer not found.' };
      const area = state.areas.find((a) => a.id === customer.areaId);

      // Aggregate stock requirements per product
      const qtyByProduct = new Map<string, number>();
      for (const it of input.items) {
        if (!it.productId || it.quantity <= 0 || it.sellingPrice < 0) {
          return { ok: false, error: 'Each line item requires valid product, positive qty, and non-negative price.' };
        }
        qtyByProduct.set(it.productId, (qtyByProduct.get(it.productId) || 0) + it.quantity);
      }

      if (!state.settings.allowNegativeStock) {
        for (const [productId, requiredQty] of qtyByProduct.entries()) {
          const prod = state.products.find((p) => p.id === productId);
          if (!prod) return { ok: false, error: 'Selected product missing.' };
          if (prod.stockQty < requiredQty) {
            return {
              ok: false,
              error: `Insufficient stock for "${prod.name}". Available: ${prod.stockQty} ${prod.unit}, requested: ${requiredQty}.`,
            };
          }
        }
      }

      const now = new Date().toISOString();
      const docId =
        input.id?.trim() ||
        generateDocId(state.businessProfile.invoicePrefix || 'INV', state.sales.map((s) => s.id));

      if (state.sales.some((s) => s.id === docId)) {
        return { ok: false, error: `Duplicate Invoice ID "${docId}".` };
      }

      const saleItems: SaleLineItem[] = input.items.map((it) => {
        const prod = state.products.find((p) => p.id === it.productId)!;
        const lineTotal = roundCurrency(Math.max(0, it.quantity * it.sellingPrice - it.discount));
        return {
          id: generateUid('si'),
          productId: prod.id,
          productName: formatProductLabel(prod.name, prod.mrp),
          mrp: prod.mrp,
          quantity: it.quantity,
          sellingPrice: it.sellingPrice,
          unitCostAtSale: prod.weightedAvgCost || prod.purchasePrice,
          discount: roundCurrency(it.discount),
          lineTotal,
        };
      });

      const subtotal = roundCurrency(saleItems.reduce((a, i) => a + i.lineTotal, 0));
      const billDiscount = roundCurrency(Math.max(0, input.billDiscount));
      const finalTotal = roundCurrency(Math.max(0, subtotal - billDiscount));
      const totalCostOfGoods = roundCurrency(
        saleItems.reduce((a, i) => a + i.quantity * i.unitCostAtSale, 0)
      );
      const amountReceived = roundCurrency(
        input.paymentMethod === 'Credit' ? Math.max(0, Math.min(input.amountReceived, finalTotal)) : Math.max(0, Math.min(input.amountReceived, finalTotal))
      );
      const pendingAmount = roundCurrency(Math.max(0, finalTotal - amountReceived));
      const paymentStatus = pendingAmount <= 0 ? 'Paid' : amountReceived > 0 ? 'Partial' : 'Unpaid';

      const sale: Sale = {
        id: docId,
        customerId: customer.id,
        customerName: customer.name,
        areaId: customer.areaId,
        areaName: area?.name || customer.city,
        saleDate: input.saleDate,
        dueDate: pendingAmount > 0 ? input.dueDate : undefined,
        items: saleItems,
        subtotal,
        discount: billDiscount,
        finalTotal,
        totalCostOfGoods,
        paymentMethod: input.paymentMethod,
        amountReceived,
        pendingAmount,
        paymentStatus,
        status: 'Completed',
        notes: input.notes,
        createdAt: now,
        syncStatus: 'pending_sync',
        updatedAt: now,
        isDemoData: false,
      };

      setState((prev) => {
        let updatedProducts = [...prev.products];
        const newMovements: StockMovement[] = [];
        for (const item of sale.items) {
          updatedProducts = updatedProducts.map((p) => {
            if (p.id !== item.productId) return p;
            const newQty = roundCurrency(p.stockQty - item.quantity);
            newMovements.push({
              id: generateUid('mv'),
              productId: p.id,
              productName: p.name,
              movementType: 'SALE',
              quantityChange: -item.quantity,
              balanceAfter: newQty,
              date: sale.saleDate,
              reason: `Sold to ${sale.customerName} (${sale.areaName})`,
              referenceId: sale.id,
              referenceType: 'SALE',
              createdAt: now,
              syncStatus: 'pending_sync',
              updatedAt: now,
            });
            return { ...p, stockQty: newQty, updatedAt: now, syncStatus: 'pending_sync' };
          });
        }

        const newPayments: PaymentRecord[] =
          sale.amountReceived > 0
            ? [
                {
                  id: generateUid('pay'),
                  direction: 'customer',
                  partyId: sale.customerId,
                  partyName: sale.customerName,
                  referenceId: sale.id,
                  totalBillAmount: sale.finalTotal,
                  amount: sale.amountReceived,
                  paymentDate: sale.saleDate,
                  paymentMethod: sale.paymentMethod === 'Credit' ? 'Cash' : sale.paymentMethod,
                  notes: 'Received at time of billing',
                  createdAt: now,
                  syncStatus: 'pending_sync',
                  updatedAt: now,
                },
              ]
            : [];

        return {
          ...prev,
          sales: [sale, ...prev.sales],
          products: updatedProducts,
          stockMovements: [...newMovements, ...prev.stockMovements],
          payments: [...newPayments, ...prev.payments],
          syncQueue: [
            makeQueueItem('sale', sale.id, 'CREATE', `Sale ${sale.id} to ${sale.customerName} (${formatINR(sale.finalTotal)})`),
            ...prev.syncQueue,
          ],
        };
      });

      showToast(`Invoice ${docId} created & stock reduced!`, 'success');
      return { ok: true, id: docId };
    },
    [state.customers, state.areas, state.products, state.sales, state.businessProfile.invoicePrefix, state.settings.allowNegativeStock, showToast]
  );

  const updateSaleNotes = useCallback(
    (id: string, notes: string, dueDate?: string): ActionResult => {
      const now = new Date().toISOString();
      setState((prev) => ({
        ...prev,
        sales: prev.sales.map((s) =>
          s.id === id ? { ...s, notes, dueDate: dueDate ?? s.dueDate, updatedAt: now, syncStatus: 'pending_sync' } : s
        ),
      }));
      showToast('Invoice updated.', 'success');
      return { ok: true };
    },
    [showToast]
  );

  const cancelOrReturnSale = useCallback(
    (id: string, newStatus: 'Cancelled' | 'Returned', reason: string): ActionResult => {
      const sale = state.sales.find((s) => s.id === id);
      if (!sale) return { ok: false, error: 'Sale not found.' };
      if (sale.status !== 'Completed') return { ok: false, error: `Sale is already ${sale.status}.` };

      const now = new Date().toISOString();
      setState((prev) => {
        let updatedProducts = [...prev.products];
        const newMovements: StockMovement[] = [];
        for (const item of sale.items) {
          updatedProducts = updatedProducts.map((p) => {
            if (p.id !== item.productId) return p;
            const newQty = roundCurrency(p.stockQty + item.quantity);
            newMovements.push({
              id: generateUid('mv'),
              productId: p.id,
              productName: p.name,
              movementType: newStatus === 'Returned' ? 'SALE_RETURN' : 'SALE_CANCEL',
              quantityChange: item.quantity,
              balanceAfter: newQty,
              date: toISODate(),
              reason: `${newStatus}: ${reason || sale.id}`,
              referenceId: sale.id,
              referenceType: 'RETURN',
              createdAt: now,
              syncStatus: 'pending_sync',
              updatedAt: now,
            });
            return { ...p, stockQty: newQty, updatedAt: now, syncStatus: 'pending_sync' };
          });
        }
        return {
          ...prev,
          sales: prev.sales.map((s) =>
            s.id === id
              ? {
                  ...s,
                  status: newStatus,
                  notes: `${s.notes ? s.notes + ' | ' : ''}[${newStatus}] ${reason}`,
                  updatedAt: now,
                  syncStatus: 'pending_sync',
                }
              : s
          ),
          products: updatedProducts,
          stockMovements: [...newMovements, ...prev.stockMovements],
          syncQueue: [makeQueueItem('sale', id, 'UPDATE', `${newStatus} sale ${id}`), ...prev.syncQueue],
        };
      });
      showToast(`Invoice ${id} marked as ${newStatus} & stock restored.`, 'info');
      return { ok: true };
    },
    [state.sales, showToast]
  );

  const deleteSale = useCallback(
    (id: string): ActionResult => {
      const sale = state.sales.find((s) => s.id === id);
      if (!sale) return { ok: false, error: 'Bill not found.' };
      const wasCompleted = sale.status === 'Completed';
      const now = new Date().toISOString();

      setState((prev) => {
        let updatedProducts = [...prev.products];
        if (wasCompleted) {
          for (const item of sale.items) {
            updatedProducts = updatedProducts.map((p) =>
              p.id === item.productId
                ? { ...p, stockQty: roundCurrency(p.stockQty + item.quantity), updatedAt: now }
                : p
            );
          }
        }
        const linkedPayments = prev.payments.filter(
          (pay) => pay.direction === 'customer' && pay.referenceId === id
        );
        const linkedMovements = prev.stockMovements.filter((m) => m.referenceId === id);
        const binRecord = {
          id: sale.id,
          deletedAt: now,
          sale,
          linkedPayments,
          linkedMovements,
        };
        return {
          ...prev,
          sales: prev.sales.filter((s) => s.id !== id),
          deletedBills: [binRecord, ...(prev.deletedBills || [])],
          products: updatedProducts,
          payments: prev.payments.filter((pay) => !(pay.direction === 'customer' && pay.referenceId === id)),
          stockMovements: prev.stockMovements.filter((m) => m.referenceId !== id),
          syncQueue: [makeQueueItem('sale', id, 'DELETE', `Moved bill ${id} to bin`), ...prev.syncQueue],
        };
      });
      showToast(`Bill ${id} moved to Bin${wasCompleted ? ' & stock restored' : ''}.`, 'info');
      return { ok: true };
    },
    [state.sales, showToast]
  );

  const restoreDeletedBill = useCallback(
    (saleId: string): ActionResult => {
      const rec = (state.deletedBills || []).find((b) => b.id === saleId);
      if (!rec) return { ok: false, error: 'Deleted bill not found.' };
      const wasCompleted = rec.sale.status === 'Completed';

      if (wasCompleted && !state.settings.allowNegativeStock) {
        for (const item of rec.sale.items) {
          const prod = state.products.find((p) => p.id === item.productId);
          if (prod && prod.stockQty < item.quantity) {
            return {
              ok: false,
              error: `Not enough stock to restore "${prod.name}" (available: ${prod.stockQty}, need: ${item.quantity}).`,
            };
          }
        }
      }

      const now = new Date().toISOString();
      setState((prev) => {
        let updatedProducts = [...prev.products];
        if (wasCompleted) {
          for (const item of rec.sale.items) {
            updatedProducts = updatedProducts.map((p) =>
              p.id === item.productId
                ? { ...p, stockQty: roundCurrency(p.stockQty - item.quantity), updatedAt: now }
                : p
            );
          }
        }
        return {
          ...prev,
          sales: [rec.sale, ...prev.sales.filter((s) => s.id !== saleId)],
          deletedBills: (prev.deletedBills || []).filter((b) => b.id !== saleId),
          products: updatedProducts,
          payments: [...rec.linkedPayments, ...prev.payments],
          stockMovements: [...rec.linkedMovements, ...prev.stockMovements],
          syncQueue: [makeQueueItem('sale', saleId, 'CREATE', `Restored bill ${saleId}`), ...prev.syncQueue],
        };
      });
      showToast(`Bill ${saleId} restored!`, 'success');
      return { ok: true };
    },
    [state.deletedBills, state.products, state.settings.allowNegativeStock, showToast]
  );

  const permanentlyDeleteBill = useCallback(
    (saleId: string): ActionResult => {
      setState((prev) => ({
        ...prev,
        deletedBills: (prev.deletedBills || []).filter((b) => b.id !== saleId),
      }));
      showToast(`Bill ${saleId} deleted forever.`, 'info');
      return { ok: true };
    },
    [showToast]
  );

  const emptyTrashBin = useCallback(() => {
    setState((prev) => ({
      ...prev,
      deletedBills: [],
    }));
    showToast('Deleted bills bin emptied.', 'info');
  }, [showToast]);

  // --- CUSTOMER ORDERS (BOOKINGS) ---
  const saveCustomerOrder = useCallback(
    (input: {
      id?: string;
      customerId: string;
      orderDate: string;
      items: { productId: string; quantity: number; sellingPrice: number }[];
      notes?: string;
    }): ActionResult => {
      const customer = state.customers.find((c) => c.id === input.customerId);
      if (!customer) return { ok: false, error: 'Please select a shop / customer.' };
      const validLines = input.items.filter((it) => it.productId && it.quantity > 0);
      if (validLines.length === 0) return { ok: false, error: 'Please add at least one item.' };

      const area = state.areas.find((a) => a.id === customer.areaId);
      const orderItems = validLines.map((it) => {
        const prod = state.products.find((p) => p.id === it.productId);
        const qty = roundCurrency(it.quantity);
        const price = roundCurrency(Math.max(0, it.sellingPrice));
        return {
          productId: it.productId,
          productName: formatProductLabel(prod?.name || 'Item', prod?.mrp),
          mrp: prod?.mrp,
          quantity: qty,
          unit: prod?.unit || 'pcs',
          sellingPrice: price,
          lineTotal: roundCurrency(qty * price),
        };
      });
      const totalAmount = roundCurrency(orderItems.reduce((a, i) => a + i.lineTotal, 0));
      const now = new Date().toISOString();

      if (input.id) {
        setState((prev) => ({
          ...prev,
          customerOrders: (prev.customerOrders || []).map((o) =>
            o.id === input.id
              ? {
                  ...o,
                  customerId: customer.id,
                  customerName: customer.name,
                  customerMobile: customer.mobile,
                  areaName: area?.name || customer.city || '',
                  orderDate: input.orderDate,
                  items: orderItems,
                  totalAmount,
                  notes: input.notes?.trim() || '',
                  updatedAt: now,
                }
              : o
          ),
        }));
        showToast(`Order ${input.id} updated.`, 'success');
        return { ok: true, id: input.id };
      }

      const existingIds = (state.customerOrders || []).map((o) => o.id);
      const orderId = generateDocId('ORD', existingIds);
      const newOrder: CustomerOrder = {
        id: orderId,
        customerId: customer.id,
        customerName: customer.name,
        customerMobile: customer.mobile,
        areaName: area?.name || customer.city || '',
        orderDate: input.orderDate || toISODate(),
        items: orderItems,
        totalAmount,
        status: 'Pending',
        notes: input.notes?.trim() || '',
        createdAt: now,
        updatedAt: now,
      };
      setState((prev) => ({
        ...prev,
        customerOrders: [newOrder, ...(prev.customerOrders || [])],
      }));
      showToast(`Order ${orderId} saved!`, 'success');
      return { ok: true, id: orderId };
    },
    [state.customers, state.areas, state.products, state.customerOrders, showToast]
  );

  const updateCustomerOrderStatus = useCallback(
    (id: string, status: CustomerOrderStatus): ActionResult => {
      const now = new Date().toISOString();
      setState((prev) => ({
        ...prev,
        customerOrders: (prev.customerOrders || []).map((o) =>
          o.id === id ? { ...o, status, updatedAt: now } : o
        ),
      }));
      showToast(`Order ${id} marked ${status}.`, 'info');
      return { ok: true };
    },
    [showToast]
  );

  const convertOrderToSale = useCallback(
    (id: string): ActionResult => {
      const order = (state.customerOrders || []).find((o) => o.id === id);
      if (!order) return { ok: false, error: 'Order not found.' };
      if (order.status === 'Billed') return { ok: false, error: 'Order is already billed.' };

      const res = createSale({
        customerId: order.customerId,
        saleDate: toISODate(),
        items: order.items.map((it) => ({
          productId: it.productId,
          quantity: it.quantity,
          sellingPrice: it.sellingPrice,
          discount: 0,
        })),
        billDiscount: 0,
        paymentMethod: 'Credit',
        amountReceived: 0,
        notes: order.notes ? `${order.notes} (from ${order.id})` : `From ${order.id}`,
      });
      if (!res.ok) return res;

      const now = new Date().toISOString();
      setState((prev) => ({
        ...prev,
        customerOrders: (prev.customerOrders || []).map((o) =>
          o.id === id ? { ...o, status: 'Billed', linkedSaleId: res.id, updatedAt: now } : o
        ),
      }));
      return { ok: true, id: res.id };
    },
    [state.customerOrders, createSale]
  );

  const deleteCustomerOrder = useCallback(
    (id: string): ActionResult => {
      setState((prev) => ({
        ...prev,
        customerOrders: (prev.customerOrders || []).filter((o) => o.id !== id),
      }));
      showToast(`Order ${id} removed.`, 'info');
      return { ok: true };
    },
    [showToast]
  );

  // --- CUSTOMERS ---
  const saveCustomer = useCallback(
    (input: Omit<Customer, 'id' | 'syncStatus' | 'updatedAt'> & { id?: string }): ActionResult => {
      if (!input.name.trim()) return { ok: false, error: 'Shop / customer name is required.' };
      if (!input.mobile.trim()) return { ok: false, error: 'Mobile number is required.' };
      const resolvedAreaId = input.areaId || state.areas[0]?.id || 'area_local';
      const now = new Date().toISOString();

      if (input.id) {
        setState((prev) => ({
          ...prev,
          customers: prev.customers.map((c) =>
            c.id === input.id ? { ...c, ...input, areaId: resolvedAreaId, updatedAt: now, syncStatus: 'pending_sync', isDemoData: false } : c
          ),
          syncQueue: [makeQueueItem('customer', input.id!, 'UPDATE', `Updated customer: ${input.name}`), ...prev.syncQueue],
        }));
        showToast('Shop updated.', 'success');
        return { ok: true, id: input.id };
      }

      const id = generateUid('cust');
      const newCustomer: Customer = {
        ...input,
        id,
        areaId: resolvedAreaId,
        name: input.name.trim(),
        syncStatus: 'pending_sync',
        updatedAt: now,
        isDemoData: false,
      };
      setState((prev) => {
        const hasArea = prev.areas.some((a) => a.id === resolvedAreaId);
        const nextAreas = hasArea
          ? prev.areas
          : [
              ...prev.areas,
              {
                id: resolvedAreaId,
                name: 'Local',
                city: 'Local',
                syncStatus: 'pending_sync' as const,
                updatedAt: now,
              },
            ];
        return {
          ...prev,
          areas: nextAreas,
          customers: [newCustomer, ...prev.customers],
          syncQueue: [makeQueueItem('customer', id, 'CREATE', `Added customer: ${newCustomer.name}`), ...prev.syncQueue],
        };
      });
      showToast(`"${newCustomer.name}" added.`, 'success');
      return { ok: true, id };
    },
    [state.areas, showToast]
  );

  const deleteCustomer = useCallback(
    (id: string): ActionResult => {
      if (state.sales.some((s) => s.customerId === id)) {
        return { ok: false, error: 'Cannot delete customer with existing invoices.' };
      }
      setState((prev) => ({
        ...prev,
        customers: prev.customers.filter((c) => c.id !== id),
      }));
      showToast('Customer removed.', 'info');
      return { ok: true };
    },
    [state.sales, showToast]
  );

  // --- AREAS ---
  const saveArea = useCallback(
    (input: Omit<Area, 'id' | 'syncStatus' | 'updatedAt'> & { id?: string }): ActionResult => {
      if (!input.name.trim() || !input.city.trim()) {
        return { ok: false, error: 'Area name and city are required.' };
      }
      const now = new Date().toISOString();
      if (input.id) {
        setState((prev) => ({
          ...prev,
          areas: prev.areas.map((a) =>
            a.id === input.id ? { ...a, ...input, updatedAt: now, syncStatus: 'pending_sync' } : a
          ),
        }));
        showToast('Area updated.', 'success');
        return { ok: true, id: input.id };
      }
      const id = generateUid('area');
      setState((prev) => ({
        ...prev,
        areas: [...prev.areas, { ...input, id, syncStatus: 'pending_sync', updatedAt: now, isDemoData: false }],
        syncQueue: [makeQueueItem('area', id, 'CREATE', `Added area: ${input.name}`), ...prev.syncQueue],
      }));
      showToast(`Area "${input.name}" added.`, 'success');
      return { ok: true, id };
    },
    [showToast]
  );

  const deleteArea = useCallback(
    (id: string): ActionResult => {
      if (state.customers.some((c) => c.areaId === id)) {
        return { ok: false, error: 'Cannot delete area while customers are assigned to it.' };
      }
      setState((prev) => ({ ...prev, areas: prev.areas.filter((a) => a.id !== id) }));
      showToast('Area deleted.', 'info');
      return { ok: true };
    },
    [state.customers, showToast]
  );

  // --- SUPPLIERS ---
  const saveSupplier = useCallback(
    (input: Omit<Supplier, 'id' | 'syncStatus' | 'updatedAt'> & { id?: string }): ActionResult => {
      if (!input.name.trim()) return { ok: false, error: 'Supplier name is required.' };
      const now = new Date().toISOString();
      if (input.id) {
        setState((prev) => ({
          ...prev,
          suppliers: prev.suppliers.map((s) =>
            s.id === input.id ? { ...s, ...input, updatedAt: now, syncStatus: 'pending_sync' } : s
          ),
        }));
        showToast('Supplier updated.', 'success');
        return { ok: true, id: input.id };
      }
      const id = generateUid('sup');
      setState((prev) => ({
        ...prev,
        suppliers: [{ ...input, id, syncStatus: 'pending_sync', updatedAt: now, isDemoData: false }, ...prev.suppliers],
        syncQueue: [makeQueueItem('supplier', id, 'CREATE', `Added supplier: ${input.name}`), ...prev.syncQueue],
      }));
      showToast(`Supplier "${input.name}" added.`, 'success');
      return { ok: true, id };
    },
    [showToast]
  );

  const deleteSupplier = useCallback(
    (id: string): ActionResult => {
      if (state.purchases.some((p) => p.supplierId === id)) {
        return { ok: false, error: 'Cannot delete supplier with existing purchase records.' };
      }
      setState((prev) => ({ ...prev, suppliers: prev.suppliers.filter((s) => s.id !== id) }));
      showToast('Supplier deleted.', 'info');
      return { ok: true };
    },
    [state.purchases, showToast]
  );

  // --- PAYMENTS ---
  const recordPayment = useCallback(
    (input: {
      direction: 'customer' | 'supplier';
      referenceId: string;
      amount: number;
      paymentDate: string;
      paymentMethod: PaymentMethod;
      notes?: string;
    }): ActionResult => {
      if (input.amount <= 0) return { ok: false, error: 'Payment amount must be greater than zero.' };
      const now = new Date().toISOString();

      if (input.direction === 'customer') {
        const sale = state.sales.find((s) => s.id === input.referenceId && s.status === 'Completed');
        if (!sale) return { ok: false, error: 'Invoice not found.' };
        if (input.amount > sale.pendingAmount + 0.01) {
          return {
            ok: false,
            error: `Amount exceeds remaining balance (${formatINR(sale.pendingAmount, true)}).`,
          };
        }
        const payAmt = roundCurrency(Math.min(input.amount, sale.pendingAmount));
        const newReceived = roundCurrency(sale.amountReceived + payAmt);
        const newPending = roundCurrency(Math.max(0, sale.finalTotal - newReceived));
        const newPayment: PaymentRecord = {
          id: generateUid('pay'),
          direction: 'customer',
          partyId: sale.customerId,
          partyName: sale.customerName,
          referenceId: sale.id,
          totalBillAmount: sale.finalTotal,
          amount: payAmt,
          paymentDate: input.paymentDate,
          paymentMethod: input.paymentMethod,
          notes: input.notes,
          createdAt: now,
          syncStatus: 'pending_sync',
          updatedAt: now,
        };
        setState((prev) => ({
          ...prev,
          sales: prev.sales.map((s) =>
            s.id === sale.id
              ? {
                  ...s,
                  amountReceived: newReceived,
                  pendingAmount: newPending,
                  paymentStatus: newPending <= 0 ? 'Paid' : 'Partial',
                  updatedAt: now,
                  syncStatus: 'pending_sync',
                }
              : s
          ),
          payments: [newPayment, ...prev.payments],
          syncQueue: [
            makeQueueItem('payment', newPayment.id, 'CREATE', `Received ${formatINR(payAmt)} from ${sale.customerName}`),
            ...prev.syncQueue,
          ],
        }));
        showToast(`Received ${formatINR(payAmt)} for ${sale.id}!`, 'success');
        return { ok: true, id: newPayment.id };
      } else {
        const purchase = state.purchases.find((p) => p.id === input.referenceId && p.status === 'Confirmed');
        if (!purchase) return { ok: false, error: 'Purchase order not found.' };
        if (input.amount > purchase.pendingAmount + 0.01) {
          return {
            ok: false,
            error: `Amount exceeds remaining balance (${formatINR(purchase.pendingAmount, true)}).`,
          };
        }
        const payAmt = roundCurrency(Math.min(input.amount, purchase.pendingAmount));
        const newPaid = roundCurrency(purchase.amountPaid + payAmt);
        const newPending = roundCurrency(Math.max(0, purchase.finalCost - newPaid));
        const newPayment: PaymentRecord = {
          id: generateUid('pay'),
          direction: 'supplier',
          partyId: purchase.supplierId,
          partyName: purchase.supplierName,
          referenceId: purchase.id,
          totalBillAmount: purchase.finalCost,
          amount: payAmt,
          paymentDate: input.paymentDate,
          paymentMethod: input.paymentMethod,
          notes: input.notes,
          createdAt: now,
          syncStatus: 'pending_sync',
          updatedAt: now,
        };
        setState((prev) => ({
          ...prev,
          purchases: prev.purchases.map((p) =>
            p.id === purchase.id
              ? {
                  ...p,
                  amountPaid: newPaid,
                  pendingAmount: newPending,
                  paymentStatus: newPending <= 0 ? 'Paid' : 'Partial',
                  updatedAt: now,
                  syncStatus: 'pending_sync',
                }
              : p
          ),
          payments: [newPayment, ...prev.payments],
          syncQueue: [
            makeQueueItem('payment', newPayment.id, 'CREATE', `Paid ${formatINR(payAmt)} to ${purchase.supplierName}`),
            ...prev.syncQueue,
          ],
        }));
        showToast(`Paid ${formatINR(payAmt)} to ${purchase.supplierName}!`, 'success');
        return { ok: true, id: newPayment.id };
      }
    },
    [state.sales, state.purchases, showToast]
  );

  // --- EXPENSES ---
  const saveExpense = useCallback(
    (input: Omit<Expense, 'id' | 'syncStatus' | 'updatedAt' | 'createdAt'> & { id?: string }): ActionResult => {
      if (!input.description.trim()) return { ok: false, error: 'Expense description is required.' };
      if (input.amount <= 0) return { ok: false, error: 'Expense amount must be greater than zero.' };
      const now = new Date().toISOString();

      if (input.id) {
        setState((prev) => ({
          ...prev,
          expenses: prev.expenses.map((e) =>
            e.id === input.id ? { ...e, ...input, updatedAt: now, syncStatus: 'pending_sync', isDemoData: false } : e
          ),
          syncQueue: [makeQueueItem('expense', input.id!, 'UPDATE', `Updated expense ${input.id}`), ...prev.syncQueue],
        }));
        showToast('Expense updated.', 'success');
        return { ok: true, id: input.id };
      }

      const id = generateDocId('EXP', state.expenses.map((e) => e.id));
      const newExp: Expense = {
        ...input,
        id,
        description: input.description.trim(),
        amount: roundCurrency(input.amount),
        createdAt: now,
        syncStatus: 'pending_sync',
        updatedAt: now,
        isDemoData: false,
      };
      setState((prev) => ({
        ...prev,
        expenses: [newExp, ...prev.expenses],
        syncQueue: [makeQueueItem('expense', id, 'CREATE', `Expense ${formatINR(newExp.amount)} (${newExp.category})`), ...prev.syncQueue],
      }));
      showToast(`Expense ${id} saved.`, 'success');
      return { ok: true, id };
    },
    [state.expenses, showToast]
  );

  const deleteExpense = useCallback(
    (id: string): ActionResult => {
      setState((prev) => ({
        ...prev,
        expenses: prev.expenses.filter((e) => e.id !== id),
        syncQueue: [makeQueueItem('expense', id, 'DELETE', `Deleted expense ${id}`), ...prev.syncQueue],
      }));
      showToast('Expense deleted.', 'info');
      return { ok: true };
    },
    [showToast]
  );

  // --- DERIVED NOTIFICATIONS ---
  const notifications = useMemo<NotificationItem[]>(() => {
    const items: NotificationItem[] = [];
    const today = toISODate();
    const readSet = new Set(state.readNotificationIds);

    if (state.settings.lowStockAlertsEnabled) {
      for (const p of state.products) {
        if (p.stockQty <= 0) {
          const id = `oos_${p.id}`;
          items.push({
            id,
            type: 'out_of_stock',
            severity: 'danger',
            title: 'Out of Stock',
            message: `${p.name} has 0 ${p.unit} remaining. Restock soon.`,
            date: today,
            read: readSet.has(id),
            linkModule: 'inventory',
            linkId: p.id,
          });
        } else if (p.stockQty <= p.minStockLevel) {
          const id = `low_${p.id}`;
          items.push({
            id,
            type: 'low_stock',
            severity: 'warning',
            title: 'Low Stock Alert',
            message: `${p.name}: only ${p.stockQty} ${p.unit} left (min: ${p.minStockLevel}).`,
            date: today,
            read: readSet.has(id),
            linkModule: 'inventory',
            linkId: p.id,
          });
        }
      }
    }

    if (state.settings.overduePaymentAlertsEnabled) {
      for (const s of getActiveSales(state.sales)) {
        if (s.pendingAmount > 0) {
          const overdue = isOverdue(s.dueDate, s.pendingAmount);
          const id = `${overdue ? 'overdue' : 'pending'}_${s.id}`;
          items.push({
            id,
            type: overdue ? 'customer_overdue' : 'customer_pending',
            severity: overdue ? 'danger' : 'warning',
            title: overdue ? 'Overdue Customer Payment' : 'Pending Customer Payment',
            message: `${s.customerName} (${s.id}) owes ${formatINR(s.pendingAmount)}.`,
            date: s.dueDate || s.saleDate,
            read: readSet.has(id),
            linkModule: 'payments',
            linkId: s.id,
          });
        }
      }
    }

    if (state.settings.supplierReminderAlertsEnabled) {
      for (const p of getActivePurchases(state.purchases)) {
        if (p.pendingAmount > 0) {
          const id = `supdue_${p.id}`;
          items.push({
            id,
            type: 'supplier_pending',
            severity: 'info',
            title: 'Supplier Payment Due',
            message: `Balance ${formatINR(p.pendingAmount)} due to ${p.supplierName} (${p.id}).`,
            date: p.purchaseDate,
            read: readSet.has(id),
            linkModule: 'payments',
            linkId: p.id,
          });
        }
      }
    }

    for (const c of state.customNotifications) {
      items.push({ ...c, read: readSet.has(c.id) || c.read });
    }

    return items.sort((a, b) => {
      const sevOrder = { danger: 0, warning: 1, info: 2, success: 3 };
      if (a.read !== b.read) return a.read ? 1 : -1;
      return sevOrder[a.severity] - sevOrder[b.severity];
    });
  }, [state.products, state.sales, state.purchases, state.settings, state.readNotificationIds, state.customNotifications]);

  const unreadNotificationCount = useMemo(
    () => notifications.filter((n) => !n.read).length,
    [notifications]
  );

  const markNotificationRead = useCallback((id: string) => {
    setState((prev) => ({
      ...prev,
      readNotificationIds: prev.readNotificationIds.includes(id)
        ? prev.readNotificationIds
        : [...prev.readNotificationIds, id],
    }));
  }, []);

  const markAllNotificationsRead = useCallback(() => {
    setState((prev) => ({
      ...prev,
      readNotificationIds: notifications.map((n) => n.id),
    }));
    showToast('All notifications marked as read.', 'info');
  }, [notifications, showToast]);

  // --- SETTINGS / SYNC / BACKUP ---
  const updateBusinessProfile = useCallback(
    (patch: Partial<BusinessProfile>) => {
      setState((prev) => ({
        ...prev,
        businessProfile: { ...prev.businessProfile, ...patch },
      }));
      showToast('Business profile saved.', 'success');
    },
    [showToast]
  );

  const updateSettings = useCallback(
    (patch: Partial<AppSettings>) => {
      setState((prev) => ({
        ...prev,
        settings: { ...prev.settings, ...patch },
      }));
      showToast('Settings saved.', 'success');
    },
    [showToast]
  );

  const triggerSync = useCallback(async () => {
    setIsSyncing(true);
    try {
      const result = await attemptRealSync(state.settings.apiBaseUrl, state.syncQueue);
      setLastSyncMessage(result.message);
      if (result.success) {
        setState((prev) => ({
          ...prev,
          settings: { ...prev.settings, lastSyncedAt: result.timestamp },
          syncQueue: prev.syncQueue.map((q) =>
            result.syncedIds.includes(q.id)
              ? { ...q, status: 'synced' }
              : result.failedIds.includes(q.id)
                ? { ...q, status: 'failed', attempts: q.attempts + 1, lastError: result.message }
                : q
          ),
        }));
        showToast(result.message, 'success');
      } else {
        showToast(result.message, result.backendConnected ? 'error' : 'info');
      }
    } finally {
      setIsSyncing(false);
    }
  }, [state.settings.apiBaseUrl, state.syncQueue, showToast]);

  const restoreFromBackup = useCallback(
    (backupData: AppDataState, autoLoginOwner = false): ActionResult => {
      if (!backupData || !Array.isArray(backupData.products) || !Array.isArray(backupData.sales)) {
        return { ok: false, error: 'Invalid backup file structure.' };
      }
      setState(backupData);
      if (autoLoginOwner && Array.isArray(backupData.users)) {
        const owner =
          backupData.users.find((u) => u.role === 'owner' && u.active) ||
          backupData.users.find((u) => u.active);
        if (owner) {
          setCurrentUserId(owner.id);
          try {
            localStorage.setItem(SESSION_USER_KEY, owner.id);
          } catch {
            // ignore
          }
          setActiveModule('dashboard');
          showToast(`Signed in to ${backupData.businessProfile?.shopName || 'your shop'}!`, 'success');
          return { ok: true, id: owner.id };
        }
      }
      showToast('Backup restored successfully!', 'success');
      return { ok: true };
    },
    [showToast]
  );

  const resetDemoData = useCallback(() => {
    const seed = createSeedData();
    setState(seed);
    showToast('Realistic demo data reloaded.', 'info');
  }, [showToast]);

  const clearBusinessData = useCallback(() => {
    setState((prev) => ({
      ...prev,
      isDemoSeeded: false,
      areas: [],
      suppliers: [],
      customers: [],
      products: [],
      purchases: [],
      sales: [],
      stockMovements: [],
      payments: [],
      expenses: [],
      readNotificationIds: [],
      customNotifications: [],
      syncQueue: [],
      settings: { ...prev.settings, showDemoBanner: false },
    }));
    showToast('All business records cleared. Ready for live entries!', 'info');
  }, [showToast]);

  const value: AppContextValue = {
    state,
    isLoading,
    storageEngine,
    isOnline,
    isSyncing,
    lastSyncMessage,
    currentUser,
    activeModule,
    setActiveModule,
    navFocusId,
    clearNavFocus,
    navigateTo,
    repeatOrderDraft,
    startRepeatOrder,
    clearRepeatOrderDraft,
    toasts,
    showToast,
    dismissToast,
    shops,
    activeShopId,
    switchShop,
    createAndSwitchShop,
    removeShop,
    setupOwnerAccount,
    login,
    logout,
    changePassword,
    addEmployee,
    updateEmployee,
    hasPermission,
    saveProduct,
    bulkUpdateProductPrices,
    deleteProduct,
    restoreDeletedProduct,
    permanentlyDeleteProduct,
    emptyProductBin,
    createPurchase,
    updatePurchaseDetails,
    confirmPendingPurchase,
    cancelOrReturnPurchase,
    deletePurchase,
    restoreDeletedPurchase,
    permanentlyDeletePurchase,
    emptyPurchaseBin,
    adjustStock,
    createSale,
    updateSaleNotes,
    cancelOrReturnSale,
    deleteSale,
    restoreDeletedBill,
    permanentlyDeleteBill,
    emptyTrashBin,
    saveCustomerOrder,
    updateCustomerOrderStatus,
    convertOrderToSale,
    deleteCustomerOrder,
    saveCustomer,
    deleteCustomer,
    saveArea,
    deleteArea,
    saveSupplier,
    deleteSupplier,
    recordPayment,
    saveExpense,
    deleteExpense,
    notifications,
    unreadNotificationCount,
    markNotificationRead,
    markAllNotificationsRead,
    updateBusinessProfile,
    updateSettings,
    triggerSync,
    restoreFromBackup,
    resetDemoData,
    clearBusinessData,
  };

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
};

export function useApp() {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useApp must be used within AppProvider');
  return ctx;
}
