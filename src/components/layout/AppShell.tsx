import React, { useState } from 'react';
import {
  Bell,
  Box,
  Calculator,
  ChevronDown,
  Download,
  FileBarChart2,
  Grid,
  Home,
  LogOut,
  MapPin,
  Package,
  ReceiptIndianRupee,
  Settings,
  ShoppingBag,
  ShoppingCart,
  Store,
  TrendingUp,
  Truck,
  Users,
  Wallet,
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import type { ModuleKey } from '../../types/models';
import { SwitchShopModal } from '../SwitchShopModal';
import { useInstallPrompt } from '../../hooks/useInstallPrompt';
import { getStorageHealth } from '../../utils/storageHealth';
import { useI18n } from '../../utils/i18n';

const PAGE_TITLES: Record<ModuleKey, string> = {
  dashboard: 'Home',
  purchases: 'Purchases',
  products: 'Products',
  inventory: 'Stock',
  sales: 'Sales',
  customers: 'Shops & History',
  areas: 'Areas',
  suppliers: 'Suppliers',
  payments: 'Dues & Payments',
  expenses: 'Expenses',
  pnl: 'Profit & Loss',
  reports: 'Reports',
  notifications: 'Alerts',
  calculator: 'Quantity Calculator',
  settings: 'Settings',
  more: 'More',
};

const BOTTOM_NAV: { id: ModuleKey; label: string; icon: React.ComponentType<{ className?: string }> }[] = [
  { id: 'dashboard', label: 'Home', icon: Home },
  { id: 'purchases', label: 'Buy', icon: ShoppingCart },
  { id: 'products', label: 'Stock', icon: Package },
  { id: 'sales', label: 'Sell', icon: ShoppingBag },
  { id: 'more', label: 'More', icon: Grid },
];

const SIDEBAR_ITEMS: { id: ModuleKey; label: string; icon: React.ComponentType<{ className?: string }> }[] = [
  { id: 'dashboard', label: 'Home', icon: Home },
  { id: 'sales', label: 'Sales', icon: ShoppingBag },
  { id: 'purchases', label: 'Purchases', icon: ShoppingCart },
  { id: 'products', label: 'Products', icon: Package },
  { id: 'inventory', label: 'Stock Log', icon: Box },
  { id: 'customers', label: 'Shops & History', icon: Users },
  { id: 'suppliers', label: 'Suppliers', icon: Truck },
  { id: 'payments', label: 'Dues & Payments', icon: Wallet },
  { id: 'expenses', label: 'Expenses', icon: ReceiptIndianRupee },
  { id: 'areas', label: 'Areas', icon: MapPin },
  { id: 'pnl', label: 'Profit & Loss', icon: TrendingUp },
  { id: 'reports', label: 'Reports', icon: FileBarChart2 },
  { id: 'calculator', label: 'Qty Calculator', icon: Calculator },
  { id: 'settings', label: 'Settings', icon: Settings },
];

export const AppShell: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const {
    state,
    activeModule,
    navigateTo,
    currentUser,
    logout,
    unreadNotificationCount,
  } = useApp();
  const [showShopSwitcher, setShowShopSwitcher] = useState(false);
  const [hideStorageBanner, setHideStorageBanner] = useState(false);
  const { canInstall, installApp } = useInstallPrompt();
  const { t } = useI18n();
  const storageHealth = getStorageHealth();
  const navLabel = (id: ModuleKey, fallback: string) =>
    id === 'dashboard'
      ? t('nav_home')
      : id === 'purchases'
        ? t('nav_buy')
        : id === 'products'
          ? t('nav_stock')
          : id === 'sales'
            ? t('nav_sell')
            : id === 'more'
              ? t('nav_more')
              : fallback;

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
    'calculator',
    'settings',
  ].includes(activeModule);

  return (
    <div className="min-h-screen bg-[#EEF2F6] flex">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex lg:flex-col lg:w-60 lg:fixed lg:inset-y-0 bg-[#0F2A4A] text-white z-30 no-print">
        <div className="flex items-center gap-3 px-4 py-4 border-b border-white/10">
          <div className="w-9 h-9 rounded-xl bg-white/12 flex items-center justify-center shrink-0">
            <Store className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <h1 className="text-sm font-extrabold truncate">{state.businessProfile.shopName}</h1>
            <p className="text-[11px] text-sky-200/75 truncate">Smart Shop Manager</p>
          </div>
        </div>

        <nav className="flex-1 overflow-y-auto px-3 py-3 space-y-0.5">
          {SIDEBAR_ITEMS.map((item) => {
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
              </button>
            );
          })}
        </nav>

        <div className="p-3 border-t border-white/10 space-y-2">
          {canInstall && (
            <button
              type="button"
              onClick={() => void installApp()}
              className="w-full flex items-center justify-center gap-2 px-3 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-600 text-white text-xs font-bold cursor-pointer transition-all"
            >
              <Download className="w-4 h-4" /> Install App
            </button>
          )}
          <div className="flex items-center gap-2.5 px-2.5 py-2 rounded-xl bg-white/5">
            <div className="w-8 h-8 rounded-full bg-emerald-500/20 text-emerald-300 flex items-center justify-center text-xs font-bold shrink-0">
              {currentUser?.name.slice(0, 1).toUpperCase() || 'U'}
            </div>
            <div className="min-w-0 flex-1">
              <div className="text-xs font-bold truncate">{currentUser?.name}</div>
              <div className="text-[10px] text-sky-200/70 capitalize">{currentUser?.role}</div>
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

      {/* Main Content */}
      <div className="flex-1 lg:pl-60 flex flex-col min-h-screen w-full">
        <header className="sticky top-0 z-20 bg-[#0F2A4A] text-white pt-safe shadow-sm no-print">
          <div className="flex items-center justify-between gap-2 px-4 h-14">
            <div className="flex items-center gap-2.5 min-w-0">
              <button
                onClick={() => navigateTo('dashboard')}
                className="lg:hidden w-8 h-8 rounded-xl bg-white/12 flex items-center justify-center shrink-0"
                aria-label="Home"
              >
                <Store className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => setShowShopSwitcher(true)}
                className="flex items-center gap-1 min-w-0 cursor-pointer hover:opacity-90"
                title="Switch shop"
              >
                <span className="text-sm sm:text-base font-extrabold leading-tight truncate">
                  {activeModule === 'dashboard' ? state.businessProfile.shopName : PAGE_TITLES[activeModule]}
                </span>
                <ChevronDown className="w-4 h-4 text-sky-200 shrink-0" />
              </button>
            </div>

            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={() => navigateTo('notifications')}
                className="relative w-9 h-9 rounded-xl bg-white/10 hover:bg-white/20 flex items-center justify-center transition-colors cursor-pointer"
                aria-label="Alerts"
              >
                <Bell className="w-4 h-4" />
                {unreadNotificationCount > 0 && (
                  <span className="absolute -top-0.5 -right-0.5 min-w-[17px] h-[17px] px-1 rounded-full bg-red-500 text-white text-[9.5px] font-extrabold flex items-center justify-center border-2 border-[#0F2A4A]">
                    {unreadNotificationCount > 9 ? '9+' : unreadNotificationCount}
                  </span>
                )}
              </button>
              <button
                type="button"
                onClick={logout}
                className="lg:hidden w-9 h-9 rounded-xl bg-white/10 hover:bg-white/20 flex items-center justify-center transition-colors cursor-pointer"
                aria-label="Sign Out"
              >
                <LogOut className="w-4 h-4" />
              </button>
            </div>
          </div>
        </header>

        <main className="flex-1 px-3.5 sm:px-5 lg:px-7 py-4 pb-24 lg:pb-8 max-w-5xl w-full mx-auto">
          {!hideStorageBanner && storageHealth.pct >= 80 && (
            <div className="mb-3 rounded-xl border border-amber-300 bg-amber-50 px-3 py-2 flex items-center justify-between gap-2 text-xs text-amber-900 no-print">
              <span>
                <strong>Storage {storageHealth.pct}% full</strong> ({storageHealth.usedMB} / ~5 MB). Export backup to stay safe.
              </span>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => navigateTo('settings')}
                  className="font-bold underline cursor-pointer"
                >
                  Backup
                </button>
                <button
                  type="button"
                  onClick={() => setHideStorageBanner(true)}
                  className="text-amber-700 font-bold cursor-pointer"
                  aria-label="Dismiss"
                >
                  ✕
                </button>
              </div>
            </div>
          )}
          {children}
        </main>

        {/* Bottom Nav */}
        <nav className="lg:hidden fixed bottom-0 inset-x-0 z-30 bg-white border-t border-slate-200 pb-safe shadow-[0_-2px_12px_rgba(15,42,74,0.06)] no-print">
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
                  {active && <span className="absolute top-0 w-8 h-1 rounded-b-full bg-[#0F2A4A]" />}
                  <Icon className={`w-5 h-5 ${active ? 'stroke-[2.4]' : 'stroke-[1.9]'}`} />
                  <span className={`text-[10.5px] leading-none ${active ? 'font-bold' : 'font-medium'}`}>
                    {navLabel(tab.id, tab.label)}
                  </span>
                </button>
              );
            })}
          </div>
        </nav>
      </div>
      <SwitchShopModal open={showShopSwitcher} onClose={() => setShowShopSwitcher(false)} />
    </div>
  );
};
