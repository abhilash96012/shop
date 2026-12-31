import React from 'react';
import {
  BarChart3,
  Bell,
  Box,
  CloudOff,
  FileBarChart2,
  Grid,
  Home,
  LogOut,
  MapPin,
  Package,
  ReceiptIndianRupee,
  RefreshCw,
  Settings,
  ShoppingBag,
  ShoppingCart,
  Store,
  TrendingUp,
  Truck,
  Users,
  Wallet,
  Wifi,
  WifiOff,
  X,
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import type { ModuleKey } from '../../types/models';

const PAGE_TITLES: Record<ModuleKey, string> = {
  dashboard: 'Dashboard',
  purchases: 'Purchases',
  products: 'Products',
  inventory: 'Inventory',
  sales: 'Sales & Billing',
  customers: 'Customers',
  areas: 'Area Sales',
  suppliers: 'Suppliers',
  payments: 'Payments',
  expenses: 'Expenses',
  pnl: 'Profit & Loss',
  reports: 'Business Reports',
  notifications: 'Notifications',
  settings: 'Settings & Backup',
  more: 'All Modules',
};

const BOTTOM_NAV: { id: ModuleKey; label: string; icon: React.ComponentType<{ className?: string }> }[] = [
  { id: 'dashboard', label: 'Home', icon: Home },
  { id: 'purchases', label: 'Purchases', icon: ShoppingCart },
  { id: 'products', label: 'Products', icon: Package },
  { id: 'sales', label: 'Sales', icon: ShoppingBag },
  { id: 'more', label: 'More', icon: Grid },
];

const SIDEBAR_GROUPS: {
  title: string;
  items: { id: ModuleKey; label: string; icon: React.ComponentType<{ className?: string }> }[];
}[] = [
  {
    title: 'Core',
    items: [
      { id: 'dashboard', label: 'Dashboard', icon: Home },
      { id: 'purchases', label: 'Purchases', icon: ShoppingCart },
      { id: 'products', label: 'Products', icon: Package },
      { id: 'inventory', label: 'Inventory', icon: Box },
      { id: 'sales', label: 'Sales & Invoices', icon: ShoppingBag },
    ],
  },
  {
    title: 'Parties & Areas',
    items: [
      { id: 'customers', label: 'Customers', icon: Users },
      { id: 'areas', label: 'Area Management', icon: MapPin },
      { id: 'suppliers', label: 'Suppliers', icon: Truck },
    ],
  },
  {
    title: 'Finance',
    items: [
      { id: 'payments', label: 'Payments', icon: Wallet },
      { id: 'expenses', label: 'Expenses', icon: ReceiptIndianRupee },
      { id: 'pnl', label: 'Profit & Loss', icon: TrendingUp },
      { id: 'reports', label: 'Reports & Export', icon: FileBarChart2 },
    ],
  },
  {
    title: 'System',
    items: [
      { id: 'notifications', label: 'Notifications', icon: Bell },
      { id: 'settings', label: 'Settings & Sync', icon: Settings },
    ],
  },
];

export const AppShell: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const {
    state,
    activeModule,
    navigateTo,
    currentUser,
    logout,
    isOnline,
    isSyncing,
    triggerSync,
    unreadNotificationCount,
    updateSettings,
  } = useApp();

  const pendingSyncCount = state.syncQueue.filter((q) => q.status !== 'synced').length;
  const backendConfigured = Boolean(state.settings.apiBaseUrl.trim());
  const isMoreActive = [
    'more',
    'customers',
    'suppliers',
    'inventory',
    'payments',
    'expenses',
    'areas',
    'pnl',
    'reports',
    'notifications',
    'settings',
  ].includes(activeModule);

  return (
    <div className="min-h-screen bg-[#EEF2F6] flex">
      {/* Desktop / Tablet Sidebar */}
      <aside className="hidden lg:flex lg:flex-col lg:w-64 lg:fixed lg:inset-y-0 bg-[#0F2A4A] text-white z-30 no-print">
        <div className="flex items-center gap-3 px-5 py-4 border-b border-white/10">
          <div className="w-10 h-10 rounded-xl bg-white/12 flex items-center justify-center shrink-0">
            <Store className="w-5 h-5 text-white" />
          </div>
          <div className="min-w-0">
            <h1 className="text-sm font-extrabold truncate">Smart Shop Manager</h1>
            <p className="text-[11px] text-sky-200/80 truncate">{state.businessProfile.shopName}</p>
          </div>
        </div>

        <nav className="flex-1 overflow-y-auto px-3 py-3 space-y-4">
          {SIDEBAR_GROUPS.map((group) => (
            <div key={group.title}>
              <p className="px-3 mb-1.5 text-[10px] font-bold uppercase tracking-wider text-sky-200/50">
                {group.title}
              </p>
              <div className="space-y-0.5">
                {group.items.map((item) => {
                  const Icon = item.icon;
                  const active = activeModule === item.id;
                  return (
                    <button
                      key={item.id}
                      onClick={() => navigateTo(item.id)}
                      className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-xs font-semibold transition-all cursor-pointer ${
                        active
                          ? 'bg-white text-[#0F2A4A] shadow-sm'
                          : 'text-sky-100/85 hover:bg-white/10 hover:text-white'
                      }`}
                    >
                      <Icon className="w-4 h-4 shrink-0" />
                      <span className="truncate flex-1 text-left">{item.label}</span>
                      {item.id === 'notifications' && unreadNotificationCount > 0 && (
                        <span className="px-1.5 py-0.5 rounded-full bg-red-500 text-white text-[10px] font-bold">
                          {unreadNotificationCount}
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            </div>
          ))}
        </nav>

        <div className="p-3 border-t border-white/10 space-y-2">
          <div className="flex items-center gap-2.5 px-2.5 py-2 rounded-xl bg-white/5">
            <div className="w-8 h-8 rounded-full bg-emerald-500/20 text-emerald-300 flex items-center justify-center text-xs font-bold shrink-0">
              {currentUser?.name.slice(0, 1).toUpperCase() || 'U'}
            </div>
            <div className="min-w-0 flex-1">
              <div className="text-xs font-bold truncate">{currentUser?.name}</div>
              <div className="text-[10px] text-sky-200/75 capitalize">{currentUser?.role} Account</div>
            </div>
            <button
              onClick={logout}
              className="p-1.5 rounded-lg text-sky-200 hover:bg-white/10 hover:text-white cursor-pointer"
              title="Sign Out"
            >
              <LogOut className="w-4 h-4" />
            </button>
          </div>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex-1 lg:pl-64 flex flex-col min-h-screen w-full">
        {/* Top Mobile-First App Bar */}
        <header className="sticky top-0 z-20 bg-[#0F2A4A] text-white pt-safe shadow-md no-print">
          <div className="flex items-center justify-between gap-2 px-4 h-15">
            <div className="flex items-center gap-2.5 min-w-0">
              <button
                onClick={() => navigateTo('dashboard')}
                className="lg:hidden w-9 h-9 rounded-xl bg-white/12 flex items-center justify-center shrink-0"
                aria-label="Home"
              >
                <Store className="w-5 h-5" />
              </button>
              <div className="min-w-0">
                <div className="text-sm sm:text-base font-extrabold leading-tight truncate">
                  {PAGE_TITLES[activeModule]}
                </div>
                <div className="flex items-center gap-1.5 text-[10.5px] text-sky-200/85 truncate">
                  <span className="truncate">{state.businessProfile.shopName}</span>
                  <span>•</span>
                  <span className="capitalize">{currentUser?.role}</span>
                </div>
              </div>
            </div>

            <div className="flex items-center gap-1.5 shrink-0">
              {/* Online / Offline / Sync Pill */}
              <button
                type="button"
                onClick={triggerSync}
                disabled={isSyncing}
                title={
                  !isOnline
                    ? 'Offline — changes saved locally'
                    : backendConfigured
                      ? 'Tap to sync with server'
                      : 'Local Mode — Spring Boot backend not connected yet'
                }
                className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1.5 text-[10.5px] font-bold transition-all cursor-pointer ${
                  !isOnline
                    ? 'bg-amber-500/25 text-amber-200 border border-amber-400/30'
                    : backendConfigured
                      ? 'bg-emerald-500/25 text-emerald-200 border border-emerald-400/30'
                      : 'bg-white/12 text-sky-100 border border-white/15'
                }`}
              >
                {isSyncing ? (
                  <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                ) : !isOnline ? (
                  <WifiOff className="w-3.5 h-3.5" />
                ) : backendConfigured ? (
                  <Wifi className="w-3.5 h-3.5" />
                ) : (
                  <CloudOff className="w-3.5 h-3.5" />
                )}
                <span className="hidden sm:inline">
                  {!isOnline ? 'Offline' : backendConfigured ? 'Online' : 'Local'}
                </span>
                {pendingSyncCount > 0 && (
                  <span className="px-1.5 rounded-full bg-amber-400 text-[#0F2A4A] text-[9.5px] font-extrabold">
                    {pendingSyncCount}
                  </span>
                )}
              </button>

              {/* Notification Bell */}
              <button
                type="button"
                onClick={() => navigateTo('notifications')}
                className="relative w-9 h-9 rounded-xl bg-white/10 hover:bg-white/20 flex items-center justify-center transition-colors cursor-pointer"
                aria-label="Notifications"
              >
                <Bell className="w-4.5 h-4.5" />
                {unreadNotificationCount > 0 && (
                  <span className="absolute -top-0.5 -right-0.5 min-w-[18px] h-[18px] px-1 rounded-full bg-red-500 text-white text-[10px] font-extrabold flex items-center justify-center border-2 border-[#0F2A4A]">
                    {unreadNotificationCount > 9 ? '9+' : unreadNotificationCount}
                  </span>
                )}
              </button>

              {/* Quick Logout on mobile */}
              <button
                type="button"
                onClick={logout}
                className="lg:hidden w-9 h-9 rounded-xl bg-white/10 hover:bg-white/20 flex items-center justify-center transition-colors cursor-pointer"
                title="Sign Out"
                aria-label="Sign Out"
              >
                <LogOut className="w-4 h-4" />
              </button>
            </div>
          </div>
        </header>

        {/* Honest Demo Data Banner */}
        {state.isDemoSeeded && state.settings.showDemoBanner && (
          <div className="bg-amber-50 border-b border-amber-200 px-4 py-2 flex items-center gap-2 text-[11px] text-amber-900 no-print">
            <BarChart3 className="w-3.5 h-3.5 text-amber-600 shrink-0" />
            <span className="flex-1">
              <strong>Demo Data Mode:</strong> Sample Indian business records loaded locally. Switch to live records or clear data anytime in{' '}
              <button
                onClick={() => navigateTo('settings')}
                className="underline font-bold cursor-pointer"
              >
                Settings
              </button>
              .
            </span>
            <button
              onClick={() => updateSettings({ showDemoBanner: false })}
              className="p-0.5 rounded hover:bg-amber-100 cursor-pointer"
              aria-label="Dismiss banner"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        {/* Scrollable Content */}
        <main className="flex-1 px-3.5 sm:px-5 lg:px-7 py-4 pb-24 lg:pb-8 max-w-6xl w-full mx-auto">
          {children}
        </main>

        {/* Android Mobile Bottom Navigation Bar */}
        <nav className="lg:hidden fixed bottom-0 inset-x-0 z-30 bg-white border-t border-slate-200 pb-safe shadow-[0_-4px_20px_rgba(15,42,74,0.06)] no-print">
          <div className="grid grid-cols-5 h-16 max-w-lg mx-auto">
            {BOTTOM_NAV.map((tab) => {
              const Icon = tab.icon;
              const active = tab.id === 'more' ? isMoreActive : activeModule === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => navigateTo(tab.id)}
                  className={`flex flex-col items-center justify-center gap-1 transition-colors relative cursor-pointer ${
                    active ? 'text-[#0F2A4A]' : 'text-slate-400 hover:text-slate-600'
                  }`}
                >
                  {active && (
                    <span className="absolute top-0 w-9 h-1 rounded-b-full bg-[#0F2A4A]" />
                  )}
                  <Icon className={`w-5 h-5 ${active ? 'stroke-[2.4]' : 'stroke-[1.9]'}`} />
                  <span className={`text-[10.5px] leading-none ${active ? 'font-bold' : 'font-medium'}`}>
                    {tab.label}
                  </span>
                  {tab.id === 'more' && unreadNotificationCount > 0 && (
                    <span className="absolute top-2.5 right-4 w-2 h-2 rounded-full bg-red-500" />
                  )}
                </button>
              );
            })}
          </div>
        </nav>
      </div>
    </div>
  );
};
