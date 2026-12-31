import React, { useMemo, useState } from 'react';
import {
  Download,
  Edit2,
  History,
  MapPin,
  MessageCircle,
  Package,
  Phone,
  Plus,
  Repeat,
  ShoppingBag,
  Trash2,
  Wallet,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { PAYMENT_METHODS } from '../data/seedData';
import type { Customer, PaymentMethod } from '../types/models';
import { computeCustomerStats, getActiveSales } from '../utils/calculations';
import { exportToPDF } from '../utils/export';
import { openWhatsAppMessage } from '../utils/whatsapp';
import { formatDateDDMMYYYY, formatINR, isOverdue, roundCurrency, shortProductLabel, toISODate } from '../utils/format';
import { isValidIndianMobile } from '../utils/validators';
import {
  AccessDeniedView,
  Badge,
  Button,
  ConfirmDialog,
  EmptyState,
  ErrorBanner,
  InputField,
  ModalSheet,
  PaymentStatusBadge,
  SearchBar,
  SelectField,
  TextAreaField,
} from '../components/ui/Primitives';

interface TimelineEntry {
  id: string;
  date: string;
  type: 'sale' | 'payment';
  title: string;
  subtitle: string;
  amount: number;
  runningBalance: number;
  items?: { name: string; qty: number; price: number }[];
  status?: 'Paid' | 'Partial' | 'Unpaid';
  overdue?: boolean;
  refId: string;
  pendingAmount?: number;
}

export const CustomersView: React.FC = () => {
  const { state, hasPermission, saveCustomer, deleteCustomer, deleteSale, recordPayment, startRepeatOrder, showToast } = useApp();
  const [search, setSearch] = useState('');
  const [areaFilter, setAreaFilter] = useState('ALL');
  const [typeFilter, setTypeFilter] = useState<'ALL' | 'shops' | 'due'>('ALL');
  const [showForm, setShowForm] = useState(false);
  const [editing, setEditing] = useState<Customer | null>(null);
  const [viewing, setViewing] = useState<Customer | null>(null);
  const [historyTab, setHistoryTab] = useState<'timeline' | 'bills' | 'items'>('timeline');
  const [deleteTarget, setDeleteTarget] = useState<Customer | null>(null);
  const [deleteBillTarget, setDeleteBillTarget] = useState<{ id: string; status: string } | null>(null);

  // Quick collect payment state right inside shop history
  const [quickPayInvoice, setQuickPayInvoice] = useState<{ id: string; pending: number } | null>(null);
  const [quickPayAmt, setQuickPayAmt] = useState(0);
  const [quickPayMethod, setQuickPayMethod] = useState<PaymentMethod>('Cash');
  const [quickPayDate, setQuickPayDate] = useState(toISODate());
  const [quickPayError, setQuickPayError] = useState<string | null>(null);

  // Form fields
  const [name, setName] = useState('');
  const [mobile, setMobile] = useState('');
  const [address, setAddress] = useState('');
  const [areaId, setAreaId] = useState(state.areas[0]?.id || '');
  const [city, setCity] = useState('Local');
  const [customerType, setCustomerType] = useState<Customer['customerType']>('Bulk Buyer');
  const [notes, setNotes] = useState('');
  const [formError, setFormError] = useState<string | null>(null);

  if (!hasPermission('canManageCustomers')) {
    return <AccessDeniedView moduleName="Customers & Shop Histories" />;
  }

  const areaMap = useMemo(() => new Map(state.areas.map((a) => [a.id, a])), [state.areas]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return state.customers
      .filter((c) => {
        if (areaFilter !== 'ALL' && c.areaId !== areaFilter) return false;
        if (typeFilter === 'shops' && c.customerType === 'Individual') return false;
        if (typeFilter === 'due' && computeCustomerStats(c.id, state.sales).outstanding <= 0) return false;
        if (!q) return true;
        return (
          c.name.toLowerCase().includes(q) ||
          c.mobile.includes(q) ||
          (areaMap.get(c.areaId)?.name || '').toLowerCase().includes(q)
        );
      })
      .sort((a, b) => {
        const dueA = computeCustomerStats(a.id, state.sales).outstanding;
        const dueB = computeCustomerStats(b.id, state.sales).outstanding;
        if (dueB !== dueA) return dueB - dueA;
        return a.name.localeCompare(b.name);
      });
  }, [state.customers, state.sales, search, areaFilter, typeFilter, areaMap]);

  const openAdd = () => {
    setEditing(null);
    setFormError(null);
    setName('');
    setMobile('');
    setAddress('');
    setAreaId(state.areas[0]?.id || '');
    setCity(state.businessProfile.city || 'Local');
    setCustomerType('Bulk Buyer');
    setNotes('');
    setShowForm(true);
  };

  const openEdit = (c: Customer) => {
    setEditing(c);
    setFormError(null);
    setName(c.name);
    setMobile(c.mobile);
    setAddress(c.address);
    setAreaId(c.areaId);
    setCity(c.city);
    setCustomerType(c.customerType);
    setNotes(c.notes || '');
    setShowForm(true);
  };

  const openShopHistory = (c: Customer) => {
    setViewing(c);
    setHistoryTab('timeline');
    setQuickPayInvoice(null);
    setQuickPayError(null);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    if (!isValidIndianMobile(mobile)) {
      setFormError('Enter a valid 10-digit mobile number.');
      return;
    }
    const res = saveCustomer({
      id: editing?.id,
      name,
      mobile,
      address,
      areaId,
      city,
      customerType,
      notes,
    });
    if (!res.ok) {
      setFormError(res.error || 'Could not save.');
      return;
    }
    setShowForm(false);
  };

  const viewingHistory = useMemo(() => {
    if (!viewing) return null;
    const stats = computeCustomerStats(viewing.id, state.sales);
    const sales = getActiveSales(state.sales)
      .filter((s) => s.customerId === viewing.id)
      .sort((a, b) => a.saleDate.localeCompare(b.saleDate));
    const payments = state.payments
      .filter((p) => p.direction === 'customer' && p.partyId === viewing.id)
      .sort((a, b) => a.paymentDate.localeCompare(b.paymentDate));

    // Build chronological running ledger
    const events: Omit<TimelineEntry, 'runningBalance'>[] = [
      ...sales.map((s) => ({
        id: `sale_${s.id}`,
        date: s.saleDate,
        type: 'sale' as const,
        title: `Bill ${s.id}`,
        subtitle: `${s.items.length} item(s) • ${s.paymentMethod}`,
        amount: s.finalTotal,
        items: s.items.map((i) => ({ name: i.productName, qty: i.quantity, price: i.sellingPrice })),
        status: s.paymentStatus,
        overdue: isOverdue(s.dueDate, s.pendingAmount),
        refId: s.id,
        pendingAmount: s.pendingAmount,
      })),
      ...payments.map((p) => ({
        id: `pay_${p.id}`,
        date: p.paymentDate,
        type: 'payment' as const,
        title: `Payment Received`,
        subtitle: `Against ${p.referenceId} • ${p.paymentMethod}`,
        amount: p.amount,
        refId: p.referenceId,
      })),
    ].sort((a, b) => {
      if (a.date !== b.date) return a.date.localeCompare(b.date);
      return a.type === 'sale' ? -1 : 1; // Bill before payment on same date
    });

    let running = 0;
    const timeline: TimelineEntry[] = events
      .map((ev) => {
        running = roundCurrency(ev.type === 'sale' ? running + ev.amount : Math.max(0, running - ev.amount));
        return { ...ev, runningBalance: running };
      })
      .reverse(); // Newest on top

    // Items most bought by this shop
    const itemMap = new Map<string, { name: string; totalQty: number; totalSpent: number; orders: number }>();
    for (const s of sales) {
      for (const it of s.items) {
        const prev = itemMap.get(it.productId) || { name: it.productName, totalQty: 0, totalSpent: 0, orders: 0 };
        itemMap.set(it.productId, {
          name: it.productName,
          totalQty: prev.totalQty + it.quantity,
          totalSpent: roundCurrency(prev.totalSpent + it.lineTotal),
          orders: prev.orders + 1,
        });
      }
    }
    const frequentItems = Array.from(itemMap.values()).sort((a, b) => b.totalSpent - a.totalSpent);

    return {
      stats,
      salesDesc: [...sales].reverse(),
      timeline,
      frequentItems,
      openBills: sales.filter((s) => s.pendingAmount > 0),
    };
  }, [viewing, state.sales, state.payments]);

  const handleExportStatement = () => {
    if (!viewing || !viewingHistory) return;
    exportToPDF({
      title: `Shop History: ${viewing.name}`,
      subtitle: `${areaMap.get(viewing.areaId)?.name || viewing.city} • ${viewing.mobile}`,
      businessName: state.businessProfile.shopName,
      headers: ['Date', 'Entry', 'Details', 'Bill (+)', 'Paid (-)', 'Balance Due'],
      rows: [...viewingHistory.timeline].reverse().map((t) => [
        formatDateDDMMYYYY(t.date),
        t.title,
        t.type === 'sale' && t.items
          ? t.items.map((i) => `${i.qty}x ${shortProductLabel(i.name)}`).join(', ')
          : t.subtitle,
        t.type === 'sale' ? formatINR(t.amount) : '-',
        t.type === 'payment' ? formatINR(t.amount) : '-',
        formatINR(t.runningBalance),
      ]),
      summaryPairs: [
        { label: 'Total Bought', value: formatINR(viewingHistory.stats.totalPurchases) },
        { label: 'Total Paid', value: formatINR(viewingHistory.stats.totalPaid) },
        { label: 'Balance Due', value: formatINR(viewingHistory.stats.outstanding) },
        { label: 'Total Bills', value: String(viewingHistory.stats.orderCount) },
      ],
      fileName: `shop_history_${viewing.name.replace(/\s+/g, '_')}`,
    });
    showToast(`Downloaded statement for ${viewing.name}!`, 'success');
  };

  const handleShareReminder = () => {
    if (!viewing || !viewingHistory) return;
    const msg = `Namaste ${viewing.name}, from ${state.businessProfile.shopName}.\nTotal billed: ${formatINR(viewingHistory.stats.totalPurchases)}\nPaid: ${formatINR(viewingHistory.stats.totalPaid)}\nPending balance: ${formatINR(viewingHistory.stats.outstanding)}${state.businessProfile.upiId ? `\nUPI: ${state.businessProfile.upiId}` : ''}\nThank you!`;
    openWhatsAppMessage(viewing.mobile, msg);
    showToast('Opening WhatsApp...', 'info');
  };

  const handleRepeatLastOrder = () => {
    if (!viewing || !viewingHistory || viewingHistory.salesDesc.length === 0) return;
    const lastBill = viewingHistory.salesDesc[0];
    startRepeatOrder({
      customerId: viewing.id,
      items: lastBill.items.map((i) => ({
        productId: i.productId,
        quantity: i.quantity,
        sellingPrice: i.sellingPrice,
      })),
    });
    setViewing(null);
  };

  const handleQuickPaySubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!quickPayInvoice) return;
    setQuickPayError(null);
    const res = recordPayment({
      direction: 'customer',
      referenceId: quickPayInvoice.id,
      amount: quickPayAmt,
      paymentDate: quickPayDate,
      paymentMethod: quickPayMethod,
      notes: 'Collected from shop history',
    });
    if (!res.ok) {
      setQuickPayError(res.error || 'Could not record payment');
      return;
    }
    setQuickPayInvoice(null);
  };

  return (
    <div className="space-y-4 animate-fade-in-up">
      <div className="flex items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-extrabold text-slate-900">Shops & Customers</h2>
          <p className="text-xs text-slate-500">Tap any shop to see its full history, items & balance</p>
        </div>
        <Button onClick={openAdd}>
          <Plus className="w-4 h-4" /> Add Shop
        </Button>
      </div>

      {/* Filters */}
      <div className="space-y-2">
        <div className="flex flex-col sm:flex-row gap-2">
          <SearchBar value={search} onChange={setSearch} placeholder="Search shop name, phone, area..." />
          <select
            value={areaFilter}
            onChange={(e) => setAreaFilter(e.target.value)}
            className="h-11 rounded-xl border border-slate-200 bg-white px-3 text-xs font-semibold sm:w-44"
          >
            <option value="ALL">All Areas</option>
            {state.areas.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
          </select>
        </div>
        <div className="flex gap-1.5">
          {[
            { id: 'ALL', label: 'All' },
            { id: 'shops', label: 'Shops / Bulk' },
            { id: 'due', label: 'Has Due' },
          ].map((t) => (
            <button
              key={t.id}
              onClick={() => setTypeFilter(t.id as typeof typeFilter)}
              className={`px-3 py-1.5 rounded-full text-xs font-semibold cursor-pointer ${
                typeFilter === t.id ? 'bg-[#0F2A4A] text-white' : 'bg-white text-slate-600 border border-slate-200'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>
      </div>

      {filtered.length === 0 ? (
        <EmptyState
          icon={<ShoppingBag className="w-6 h-6" />}
          title="No shops found"
          description="Add tea stalls, kirana shops, or regular customers to track their full history."
          action={<Button onClick={openAdd}><Plus className="w-4 h-4" /> Add Shop</Button>}
        />
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {filtered.map((c) => {
            const stats = computeCustomerStats(c.id, state.sales);
            const area = areaMap.get(c.areaId);
            return (
              <div
                key={c.id}
                onClick={() => openShopHistory(c)}
                className="card-surface p-3.5 hover:border-[#0F2A4A]/35 cursor-pointer transition-all"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <span className="text-sm font-extrabold text-slate-900">{c.name}</span>
                      <Badge tone={c.customerType === 'Bulk Buyer' ? 'navy' : c.customerType === 'Retailer' ? 'purple' : 'slate'}>
                        {c.customerType === 'Bulk Buyer' ? 'Shop' : c.customerType}
                      </Badge>
                      {stats.overdueAmount > 0 && <Badge tone="red">Overdue</Badge>}
                    </div>
                    <div className="flex items-center gap-3 text-[11px] text-slate-500 mt-1">
                      {c.mobile ? (
                        <a
                          href={`tel:${c.mobile.replace(/\s+/g, '')}`}
                          onClick={(e) => e.stopPropagation()}
                          className="inline-flex items-center gap-1 text-[#0F2A4A] font-semibold hover:underline"
                        >
                          <Phone className="w-3 h-3" /> {c.mobile}
                        </a>
                      ) : (
                        <span className="inline-flex items-center gap-1"><Phone className="w-3 h-3" /> -</span>
                      )}
                      <span className="inline-flex items-center gap-1"><MapPin className="w-3 h-3" /> {area?.name || c.city}</span>
                    </div>
                  </div>
                  <div className="text-right shrink-0">
                    <div className="text-xs font-extrabold text-[#0F2A4A] tabular-nums">{formatINR(stats.totalPurchases)}</div>
                    <div className="text-[10px] text-slate-400">
                      {stats.orderCount} bill(s){stats.lastOrderDate ? ` • ${formatDateDDMMYYYY(stats.lastOrderDate)}` : ''}
                    </div>
                  </div>
                </div>
                <div className="flex items-center justify-between mt-3 pt-2.5 border-t border-slate-100 text-[11px]">
                  <span className="text-emerald-700 font-semibold">Paid: {formatINR(stats.totalPaid)}</span>
                  <div className="flex items-center gap-2">
                    <span className={`font-extrabold ${stats.outstanding > 0 ? 'text-red-600' : 'text-slate-400'}`}>
                      {stats.outstanding > 0 ? `Due: ${formatINR(stats.outstanding)}` : 'Settled'}
                    </span>
                    <span className="text-[#0F2A4A] font-bold inline-flex items-center gap-0.5">
                      <History className="w-3 h-3" /> History
                    </span>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Particular Shop History Modal */}
      <ModalSheet
        open={Boolean(viewing)}
        onClose={() => setViewing(null)}
        title={viewing?.name || ''}
        subtitle={viewing ? `${areaMap.get(viewing.areaId)?.name || viewing.city} • ${viewing.mobile}` : ''}
        maxWidthClass="sm:max-w-xl"
      >
        {viewing && viewingHistory && (
          <div className="space-y-4">
            {/* Summary Strip */}
            <div className="grid grid-cols-3 gap-2 text-center">
              <div className="rounded-xl bg-[#F2F6FB] p-2.5">
                <div className="text-[10.5px] font-semibold text-slate-500">Total Bought</div>
                <div className="text-sm font-extrabold text-[#0F2A4A] tabular-nums">{formatINR(viewingHistory.stats.totalPurchases)}</div>
                <div className="text-[10px] text-slate-400">{viewingHistory.stats.orderCount} bill(s)</div>
              </div>
              <div className="rounded-xl bg-emerald-50 p-2.5">
                <div className="text-[10.5px] font-semibold text-emerald-700">Total Paid</div>
                <div className="text-sm font-extrabold text-emerald-700 tabular-nums">{formatINR(viewingHistory.stats.totalPaid)}</div>
              </div>
              <div className="rounded-xl bg-red-50 p-2.5">
                <div className="text-[10.5px] font-semibold text-red-600">Balance Due</div>
                <div className="text-sm font-extrabold text-red-600 tabular-nums">{formatINR(viewingHistory.stats.outstanding)}</div>
              </div>
            </div>

            {viewing.notes && (
              <div className="rounded-xl bg-amber-50 border border-amber-200 px-3 py-2 text-[11px] text-amber-900">
                <strong>Note:</strong> {viewing.notes}
              </div>
            )}

            {/* Quick Action Buttons */}
            <div className="flex flex-wrap gap-2">
              {viewingHistory.openBills.length > 0 && (
                <Button
                  variant="success"
                  size="sm"
                  className="flex-1"
                  onClick={() => {
                    const bill = viewingHistory.openBills[0];
                    setQuickPayInvoice({ id: bill.id, pending: bill.pendingAmount });
                    setQuickPayAmt(bill.pendingAmount);
                    setQuickPayDate(toISODate());
                    setQuickPayMethod('Cash');
                    setQuickPayError(null);
                  }}
                >
                  <Wallet className="w-3.5 h-3.5" /> Collect Due
                </Button>
              )}
              {viewingHistory.salesDesc.length > 0 && (
                <Button variant="primary" size="sm" onClick={handleRepeatLastOrder} title="Repeat last order">
                  <Repeat className="w-3.5 h-3.5" /> Repeat Order
                </Button>
              )}
              {viewing.mobile && (
                <a
                  href={`tel:${viewing.mobile.replace(/\s+/g, '')}`}
                  className="inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs rounded-xl min-h-[36px] font-semibold bg-white text-[#0F2A4A] border border-slate-300 hover:bg-slate-50 active:scale-[0.98]"
                >
                  <Phone className="w-3.5 h-3.5 text-[#0F2A4A]" /> Call
                </a>
              )}
              <Button variant="outline" size="sm" onClick={handleShareReminder} title="Send on WhatsApp">
                <MessageCircle className="w-3.5 h-3.5 text-emerald-700" /> WhatsApp
              </Button>
              <Button
                variant="outline"
                size="sm"
                onClick={() => {
                  const msg = `Hello ${viewing.name}, we are taking orders today from *${state.businessProfile.shopName}*. Please reply with what items you need${state.businessProfile.mobile ? ` or call us at ${state.businessProfile.mobile}` : ''}.`;
                  openWhatsAppMessage(viewing.mobile, msg);
                  showToast('Opening WhatsApp...', 'info');
                }}
                title="Ask customer what items they need"
              >
                Ask Order
              </Button>
              <Button variant="outline" size="sm" onClick={handleExportStatement}>
                <Download className="w-3.5 h-3.5" /> PDF
              </Button>
            </div>

            {/* Inline Quick Collect Payment Form */}
            {quickPayInvoice && (
              <form onSubmit={handleQuickPaySubmit} className="rounded-2xl border border-emerald-200 bg-emerald-50/70 p-3 space-y-2.5">
                <div className="flex items-center justify-between text-xs font-bold text-emerald-900">
                  <span>Collect against {quickPayInvoice.id}</span>
                  <button type="button" onClick={() => setQuickPayInvoice(null)} className="text-slate-500 underline cursor-pointer">
                    Cancel
                  </button>
                </div>
                {quickPayError && <ErrorBanner message={quickPayError} onDismiss={() => setQuickPayError(null)} />}
                <div className="grid grid-cols-3 gap-2">
                  <input
                    type="number"
                    min="1"
                    max={quickPayInvoice.pending}
                    value={quickPayAmt}
                    onChange={(e) => setQuickPayAmt(Number(e.target.value))}
                    className="h-9 rounded-lg border border-emerald-300 bg-white px-2 text-xs font-bold"
                    placeholder="Amount"
                  />
                  <select
                    value={quickPayMethod}
                    onChange={(e) => setQuickPayMethod(e.target.value as PaymentMethod)}
                    className="h-9 rounded-lg border border-emerald-300 bg-white px-1.5 text-xs font-semibold"
                  >
                    {PAYMENT_METHODS.filter((m) => m !== 'Credit').map((m) => (
                      <option key={m} value={m}>{m}</option>
                    ))}
                  </select>
                  <Button type="submit" variant="success" size="sm">Save</Button>
                </div>
              </form>
            )}

            {/* History Tabs */}
            <div className="flex gap-1 bg-slate-100 p-1 rounded-xl">
              {[
                { id: 'timeline', label: 'Full History' },
                { id: 'bills', label: `Bills (${viewingHistory.salesDesc.length})` },
                { id: 'items', label: `Items (${viewingHistory.frequentItems.length})` },
              ].map((t) => (
                <button
                  key={t.id}
                  onClick={() => setHistoryTab(t.id as typeof historyTab)}
                  className={`flex-1 py-1.5 rounded-lg text-xs font-bold cursor-pointer ${
                    historyTab === t.id ? 'bg-white text-[#0F2A4A] shadow-sm' : 'text-slate-500'
                  }`}
                >
                  {t.label}
                </button>
              ))}
            </div>

            {/* Tab 1: Unified Chronological Running Ledger */}
            {historyTab === 'timeline' && (
              <div className="space-y-2">
                {viewingHistory.timeline.length === 0 ? (
                  <p className="text-xs text-slate-400 text-center py-6">No transactions yet for this shop.</p>
                ) : (
                  viewingHistory.timeline.map((ev) => (
                    <div
                      key={ev.id}
                      className={`rounded-xl border p-3 text-xs space-y-1.5 ${
                        ev.type === 'payment'
                          ? 'bg-emerald-50/60 border-emerald-100'
                          : 'bg-white border-slate-200'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <span className={`font-extrabold ${ev.type === 'payment' ? 'text-emerald-800' : 'text-[#0F2A4A]'}`}>
                              {ev.title}
                            </span>
                            {ev.status && <PaymentStatusBadge status={ev.status} />}
                            {ev.overdue && <Badge tone="red">Overdue</Badge>}
                          </div>
                          <div className="text-[10.5px] text-slate-500">
                            {formatDateDDMMYYYY(ev.date)} • {ev.subtitle}
                          </div>
                        </div>
                        <div className="text-right shrink-0">
                          <div className={`font-extrabold tabular-nums ${ev.type === 'payment' ? 'text-emerald-700' : 'text-slate-900'}`}>
                            {ev.type === 'payment' ? '-' : '+'}
                            {formatINR(ev.amount)}
                          </div>
                          <div className="text-[10px] text-slate-500 tabular-nums">
                            Bal: {formatINR(ev.runningBalance)}
                          </div>
                        </div>
                      </div>
                      {ev.items && ev.items.length > 0 && (
                        <div className="pt-1.5 border-t border-slate-100 flex flex-wrap gap-1.5">
                          {ev.items.map((it, idx) => (
                            <span key={idx} className="inline-flex items-center gap-1 bg-slate-100 text-slate-700 rounded-md px-2 py-0.5 text-[10.5px] font-medium">
                              {it.qty}× {it.name.split(' (')[0]}
                            </span>
                          ))}
                        </div>
                      )}
                    </div>
                  ))
                )}
              </div>
            )}

            {/* Tab 2: Individual Bills */}
            {historyTab === 'bills' && (
              <div className="space-y-2">
                {viewingHistory.salesDesc.map((s) => (
                  <div key={s.id} className="rounded-xl border border-slate-200 p-3 text-xs space-y-2">
                    <div className="flex justify-between items-start">
                      <div>
                        <div className="font-extrabold text-[#0F2A4A]">{s.id}</div>
                        <div className="text-[10.5px] text-slate-500">{formatDateDDMMYYYY(s.saleDate)} • {s.paymentMethod}</div>
                      </div>
                      <div className="flex items-center gap-2">
                        <div className="text-right">
                          <div className="font-extrabold tabular-nums">{formatINR(s.finalTotal)}</div>
                          <PaymentStatusBadge status={s.paymentStatus} />
                        </div>
                        <button
                          type="button"
                          onClick={() => setDeleteBillTarget({ id: s.id, status: s.status })}
                          className="p-1.5 rounded-lg text-red-500 hover:bg-red-50 cursor-pointer"
                          aria-label={`Delete bill ${s.id}`}
                          title="Delete this bill"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                    <div className="text-[11px] text-slate-600 space-y-0.5 bg-slate-50 rounded-lg p-2">
                      {s.items.map((it) => (
                        <div key={it.id} className="flex justify-between">
                          <span>{it.quantity}× {it.productName}</span>
                          <span className="font-semibold tabular-nums">{formatINR(it.lineTotal)}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            )}

            {/* Tab 3: Most Bought Products by This Shop */}
            {historyTab === 'items' && (
              <div className="space-y-2">
                {viewingHistory.frequentItems.length === 0 ? (
                  <p className="text-xs text-slate-400 text-center py-6">No items sold to this shop yet.</p>
                ) : (
                  viewingHistory.frequentItems.map((item) => (
                    <div key={item.name} className="rounded-xl bg-slate-50 p-3 flex items-center justify-between gap-2 text-xs">
                      <div className="flex items-center gap-2 min-w-0">
                        <Package className="w-4 h-4 text-[#0F2A4A] shrink-0" />
                        <div className="min-w-0">
                          <div className="font-bold text-slate-900 truncate">{item.name}</div>
                          <div className="text-[10.5px] text-slate-500">Ordered {item.orders} time(s)</div>
                        </div>
                      </div>
                      <div className="text-right shrink-0">
                        <div className="font-extrabold text-[#0F2A4A] tabular-nums">{item.totalQty} qty</div>
                        <div className="text-[10.5px] text-emerald-700 font-semibold tabular-nums">{formatINR(item.totalSpent)}</div>
                      </div>
                    </div>
                  ))
                )}
              </div>
            )}

            <div className="flex gap-2 pt-2 border-t border-slate-100">
              <Button variant="outline" fullWidth size="sm" onClick={() => { const c = viewing; setViewing(null); openEdit(c); }}>
                <Edit2 className="w-3.5 h-3.5" /> Edit Shop
              </Button>
              <Button variant="danger" size="sm" onClick={() => setDeleteTarget(viewing)}>
                <Trash2 className="w-3.5 h-3.5" />
              </Button>
            </div>
          </div>
        )}
      </ModalSheet>

      {/* Add/Edit Shop Modal */}
      <ModalSheet open={showForm} onClose={() => setShowForm(false)} title={editing ? 'Edit Shop / Customer' : 'Add Shop / Customer'}>
        <form onSubmit={handleSubmit} className="space-y-3.5">
          {formError && <ErrorBanner message={formError} onDismiss={() => setFormError(null)} />}
          <InputField label="Shop / Customer Name *" value={name} onChange={(e) => setName(e.target.value)} placeholder="Enter shop or customer name" />
          <div className="grid grid-cols-2 gap-3">
            <InputField label="Mobile Number *" value={mobile} onChange={(e) => setMobile(e.target.value)} placeholder="10-digit mobile" />
            <SelectField label="Type" value={customerType} onChange={(e) => setCustomerType(e.target.value as Customer['customerType'])}>
              <option value="Bulk Buyer">Shop / Bulk Buyer</option>
              <option value="Retailer">Kirana / Retailer</option>
              <option value="Individual">Individual Customer</option>
            </SelectField>
          </div>
          <SelectField label="Area" value={areaId} onChange={(e) => setAreaId(e.target.value)}>
            {state.areas.length === 0 && <option value="">Local (default)</option>}
            {state.areas.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
          </SelectField>
          <InputField label="Address / Landmark" value={address} onChange={(e) => setAddress(e.target.value)} />
          <TextAreaField label="Notes" rows={2} value={notes} onChange={(e) => setNotes(e.target.value)} />
          <div className="flex gap-2.5 pt-2">
            <Button type="button" variant="secondary" fullWidth onClick={() => setShowForm(false)}>Cancel</Button>
            <Button type="submit" fullWidth>{editing ? 'Save' : 'Add Shop'}</Button>
          </div>
        </form>
      </ModalSheet>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        danger
        title="Delete Shop?"
        message={`Delete "${deleteTarget?.name}"? Shops with bills cannot be deleted.`}
        confirmLabel="Delete"
        onCancel={() => setDeleteTarget(null)}
        onConfirm={() => {
          if (deleteTarget) {
            deleteCustomer(deleteTarget.id);
            setDeleteTarget(null);
            setViewing(null);
          }
        }}
      />

      <ConfirmDialog
        open={Boolean(deleteBillTarget)}
        danger
        title={`Move ${deleteBillTarget?.id} to Bin?`}
        message={
          deleteBillTarget?.status === 'Completed'
            ? 'Moves this bill to the Deleted Bills Bin (under Sell → Bin) and restores sold items to stock.'
            : 'Moves this cancelled/returned bill to the Deleted Bills Bin (under Sell → Bin).'
        }
        confirmLabel="Move to Bin"
        onCancel={() => setDeleteBillTarget(null)}
        onConfirm={() => {
          if (deleteBillTarget) {
            deleteSale(deleteBillTarget.id);
            setDeleteBillTarget(null);
          }
        }}
      />
    </div>
  );
};
