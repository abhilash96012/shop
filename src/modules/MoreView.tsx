import React from 'react';
import {
  Bell,
  Box,
  Calculator,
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
  const { navigateTo, unreadNotificationCount } = useApp();

  const items: {
    id: ModuleKey;
    title: string;
    icon: React.ComponentType<{ className?: string }>;
    tone: string;
    badge?: number;
  }[] = [
    { id: 'calculator', title: 'Qty Calculator', icon: Calculator, tone: 'bg-teal-50 text-teal-700' },
    { id: 'customers', title: 'Shops & History', icon: Users, tone: 'bg-indigo-50 text-indigo-700' },
    { id: 'suppliers', title: 'Suppliers', icon: Truck, tone: 'bg-slate-100 text-slate-700' },
    { id: 'payments', title: 'Dues & Pay', icon: Wallet, tone: 'bg-emerald-50 text-emerald-700' },
    { id: 'expenses', title: 'Expenses', icon: ReceiptIndianRupee, tone: 'bg-amber-50 text-amber-700' },
    { id: 'inventory', title: 'Stock Log', icon: Box, tone: 'bg-sky-50 text-sky-700' },
    { id: 'areas', title: 'Area Sales', icon: MapPin, tone: 'bg-violet-50 text-violet-700' },
    { id: 'pnl', title: 'Profit & Loss', icon: TrendingUp, tone: 'bg-emerald-50 text-emerald-800' },
    { id: 'reports', title: 'Reports', icon: FileBarChart2, tone: 'bg-[#E6EEF7] text-[#0F2A4A]' },
    { id: 'notifications', title: 'Alerts', icon: Bell, tone: 'bg-red-50 text-red-600', badge: unreadNotificationCount },
    { id: 'settings', title: 'Settings', icon: Settings, tone: 'bg-slate-100 text-slate-800' },
  ];

  return (
    <div className="space-y-4 animate-fade-in-up">
      <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
        {items.map((item) => {
          const Icon = item.icon;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => navigateTo(item.id)}
              className="card-surface p-4 flex flex-col items-center justify-center gap-2.5 text-center relative hover:border-[#0F2A4A]/30 active:scale-[0.97] transition-all cursor-pointer"
            >
              {item.badge !== undefined && item.badge > 0 && (
                <span className="absolute top-2.5 right-2.5 px-1.5 py-0.5 rounded-full bg-red-500 text-white text-[10px] font-bold">
                  {item.badge}
                </span>
              )}
              <div className={`w-12 h-12 rounded-2xl flex items-center justify-center ${item.tone}`}>
                <Icon className="w-6 h-6" />
              </div>
              <span className="text-xs font-bold text-slate-900">{item.title}</span>
            </button>
          );
        })}
      </div>
    </div>
  );
};
