import React, { useState } from 'react';
import {
  AlertTriangle,
  Bell,
  CheckCheck,
  Info,
  ShoppingCart,
  Wallet,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { formatDateDDMMYYYY } from '../utils/format';
import { Badge, Button, EmptyState } from '../components/ui/Primitives';

export const NotificationsView: React.FC = () => {
  const { notifications, unreadNotificationCount, markNotificationRead, markAllNotificationsRead, navigateTo } = useApp();
  const [filter, setFilter] = useState<'all' | 'unread' | 'stock' | 'payments'>('all');

  const filtered = notifications.filter((n) => {
    if (filter === 'unread') return !n.read;
    if (filter === 'stock') return n.type === 'low_stock' || n.type === 'out_of_stock';
    if (filter === 'payments') return n.type === 'customer_pending' || n.type === 'customer_overdue' || n.type === 'supplier_pending';
    return true;
  });

  return (
    <div className="space-y-4 animate-fade-in-up">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-extrabold text-slate-900">Notifications & Alerts</h2>
          <p className="text-xs text-slate-500">{unreadNotificationCount} unread business alert(s)</p>
        </div>
        {unreadNotificationCount > 0 && (
          <Button variant="outline" size="sm" onClick={markAllNotificationsRead}>
            <CheckCheck className="w-4 h-4" /> Mark All Read
          </Button>
        )}
      </div>

      <div className="flex gap-1.5 overflow-x-auto pb-1">
        {[
          { id: 'all', label: `All (${notifications.length})` },
          { id: 'unread', label: `Unread (${unreadNotificationCount})` },
          { id: 'stock', label: 'Stock Alerts' },
          { id: 'payments', label: 'Payment Reminders' },
        ].map((t) => (
          <button
            key={t.id}
            onClick={() => setFilter(t.id as typeof filter)}
            className={`px-3 py-1.5 rounded-full text-xs font-semibold whitespace-nowrap cursor-pointer ${
              filter === t.id ? 'bg-[#0F2A4A] text-white' : 'bg-white text-slate-600 border border-slate-200'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {filtered.length === 0 ? (
        <EmptyState
          icon={<Bell className="w-6 h-6" />}
          title="No alerts here"
          description="You are all caught up on stock levels, overdue dues, and supplier reminders."
        />
      ) : (
        <div className="space-y-2.5">
          {filtered.map((n) => {
            const Icon =
              n.type === 'low_stock' || n.type === 'out_of_stock'
                ? AlertTriangle
                : n.type === 'supplier_pending'
                  ? ShoppingCart
                  : n.type === 'customer_overdue' || n.type === 'customer_pending'
                    ? Wallet
                    : Info;
            const toneBg =
              n.severity === 'danger'
                ? 'bg-red-50 text-red-600'
                : n.severity === 'warning'
                  ? 'bg-amber-50 text-amber-700'
                  : 'bg-sky-50 text-sky-700';

            return (
              <div
                key={n.id}
                onClick={() => {
                  markNotificationRead(n.id);
                  if (n.linkModule) navigateTo(n.linkModule, n.linkId);
                }}
                className={`card-surface p-3.5 flex items-start gap-3 cursor-pointer transition-all hover:border-[#0F2A4A]/30 ${
                  !n.read ? 'border-l-4 border-l-[#0F2A4A] bg-white' : 'opacity-80'
                }`}
              >
                <div className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${toneBg}`}>
                  <Icon className="w-5 h-5" />
                </div>
                <div className="flex-1 min-w-0">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-extrabold text-slate-900">{n.title}</span>
                    {!n.read && <Badge tone="navy">New</Badge>}
                  </div>
                  <p className="text-xs text-slate-600 mt-0.5 leading-relaxed">{n.message}</p>
                  <p className="text-[10.5px] text-slate-400 mt-1">{formatDateDDMMYYYY(n.date)}</p>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
