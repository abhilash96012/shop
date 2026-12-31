import React from 'react';
import {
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
  const { navigateTo } = useApp();

  const items: {
    id: ModuleKey;
    title: string;
    icon: React.ComponentType<{ className?: string }>;
    tone: string;
  }[] = [
    { id: 'calculator', title: 'Qty Calculator', icon: Calculator, tone: 'bg-[#E6EEF7] text-[#0F2A4A]' },
    { id: 'customers', title: 'Shops & History', icon: Users, tone: 'bg-[#E6EEF7] text-[#0F2A4A]' },
    { id: 'payments', title: 'Dues & Pay', icon: Wallet, tone: 'bg-emerald-50 text-emerald-700' },
    { id: 'expenses', title: 'Expenses', icon: ReceiptIndianRupee, tone: 'bg-slate-100 text-slate-700' },
    { id: 'suppliers', title: 'Suppliers', icon: Truck, tone: 'bg-slate-100 text-slate-700' },
    { id: 'areas', title: 'Areas', icon: MapPin, tone: 'bg-slate-100 text-slate-700' },
    { id: 'pnl', title: 'Profit & Loss', icon: TrendingUp, tone: 'bg-emerald-50 text-emerald-700' },
    { id: 'reports', title: 'Reports', icon: FileBarChart2, tone: 'bg-[#E6EEF7] text-[#0F2A4A]' },
    { id: 'settings', title: 'Settings', icon: Settings, tone: 'bg-slate-100 text-slate-700' },
  ];

  return (
    <div className="space-y-4 animate-fade-in-up">
      <div className="grid grid-cols-3 gap-2.5">
        {items.map((item) => {
          const Icon = item.icon;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => navigateTo(item.id)}
              className="card-surface py-4 px-2 flex flex-col items-center justify-center gap-2 text-center hover:border-[#0F2A4A]/30 active:scale-[0.97] transition-all cursor-pointer"
            >
              <div className={`w-11 h-11 rounded-2xl flex items-center justify-center ${item.tone}`}>
                <Icon className="w-5 h-5" />
              </div>
              <span className="text-[11.5px] font-bold text-slate-800 leading-tight">{item.title}</span>
            </button>
          );
        })}
      </div>
    </div>
  );
};
