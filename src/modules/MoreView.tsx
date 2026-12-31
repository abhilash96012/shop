import React from 'react';
import {
  Bell,
  Box,
  ChevronRight,
  FileBarChart2,
  MapPin,
  ReceiptIndianRupee,
  Settings,
  TrendingUp,
  Truck,
  Users,
  Wallet,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import type { ModuleKey } from '../types/models';

export const MoreView: React.FC = () => {
  const { navigateTo, unreadNotificationCount, currentUser } = useApp();

  const items: {
    id: ModuleKey;
    title: string;
    subtitle: string;
    icon: React.ComponentType<{ className?: string }>;
    tone: string;
    badge?: number;
  }[] = [
    {
      id: 'customers',
      title: 'Customers',
      subtitle: 'Directory, credit balances & ledgers',
      icon: Users,
      tone: 'bg-indigo-50 text-indigo-700',
    },
    {
      id: 'suppliers',
      title: 'Suppliers',
      subtitle: 'Online & offline vendors & payables',
      icon: Truck,
      tone: 'bg-slate-100 text-slate-700',
    },
    {
      id: 'inventory',
      title: 'Inventory',
      subtitle: 'Stock-in/out, damages & movement log',
      icon: Box,
      tone: 'bg-sky-50 text-sky-700',
    },
    {
      id: 'payments',
      title: 'Payments',
      subtitle: 'Receivables, payables & reminders',
      icon: Wallet,
      tone: 'bg-emerald-50 text-emerald-700',
    },
    {
      id: 'expenses',
      title: 'Expenses',
      subtitle: 'Fuel, rent, packaging & daily costs',
      icon: ReceiptIndianRupee,
      tone: 'bg-amber-50 text-amber-700',
    },
    {
      id: 'areas',
      title: 'Area Management',
      subtitle: 'Locality-wise sales & profitability',
      icon: MapPin,
      tone: 'bg-violet-50 text-violet-700',
    },
    {
      id: 'pnl',
      title: 'Profit & Loss',
      subtitle: 'Gross profit, COGS & cash flow',
      icon: TrendingUp,
      tone: 'bg-emerald-50 text-emerald-800',
    },
    {
      id: 'reports',
      title: 'Reports & Export',
      subtitle: 'PDF & Excel business statements',
      icon: FileBarChart2,
      tone: 'bg-[#E6EEF7] text-[#0F2A4A]',
    },
    {
      id: 'notifications',
      title: 'Notifications',
      subtitle: 'Low-stock & overdue payment alerts',
      icon: Bell,
      tone: 'bg-red-50 text-red-600',
      badge: unreadNotificationCount,
    },
    {
      id: 'settings',
      title: 'Settings & Backup',
      subtitle: 'Profile, employees, sync & JSON backup',
      icon: Settings,
      tone: 'bg-slate-100 text-slate-800',
    },
  ];

  return (
    <div className="space-y-4 animate-fade-in-up">
      <div className="card-surface p-4 flex items-center gap-3">
        <div className="w-12 h-12 rounded-2xl bg-[#0F2A4A] text-white flex items-center justify-center text-lg font-extrabold shrink-0">
          {currentUser?.name.slice(0, 1).toUpperCase()}
        </div>
        <div className="min-w-0">
          <h2 className="text-sm font-extrabold text-slate-900 truncate">{currentUser?.name}</h2>
          <p className="text-xs text-slate-500 capitalize">
            {currentUser?.designation} • {currentUser?.role} Account
          </p>
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
        {items.map((item) => {
          const Icon = item.icon;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => navigateTo(item.id)}
              className="card-surface p-3.5 flex items-center gap-3 text-left hover:border-[#0F2A4A]/30 active:scale-[0.99] transition-all cursor-pointer"
            >
              <div className={`w-11 h-11 rounded-2xl flex items-center justify-center shrink-0 ${item.tone}`}>
                <Icon className="w-5 h-5" />
              </div>
              <div className="flex-1 min-w-0">
                <div className="flex items-center gap-2">
                  <span className="text-sm font-bold text-slate-900">{item.title}</span>
                  {item.badge !== undefined && item.badge > 0 && (
                    <span className="px-1.5 py-0.5 rounded-full bg-red-500 text-white text-[10px] font-bold">
                      {item.badge}
                    </span>
                  )}
                </div>
                <p className="text-[11px] text-slate-500 truncate mt-0.5">{item.subtitle}</p>
              </div>
              <ChevronRight className="w-4 h-4 text-slate-400 shrink-0" />
            </button>
          );
        })}
      </div>
    </div>
  );
};
