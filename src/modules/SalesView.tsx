import React, { useEffect, useMemo, useState } from 'react';
import {
  ChevronDown,
  ChevronUp,
  Download,
  MessageCircle,
  Minus,
  Plus,
  Printer,
  RotateCcw,
  ScanBarcode,
  ShoppingBag,
  Trash2,
  XCircle,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import type { DateRange, PaymentMethod, Sale } from '../types/models';
import { QRCodeSVG } from 'qrcode.react';
import { BarcodeScannerModal } from '../components/BarcodeScannerModal';
import { OrdersPanel } from '../components/OrdersPanel';
import { SoldItemsBreakdown } from '../components/SoldItemsBreakdown';
import { exportInvoicePDF } from '../utils/export';
import { openWhatsAppMessage } from '../utils/whatsapp';
import {
  daysAgoISO,
  formatDateDDMMYYYY,
  formatDateTime,
  formatINR,
  formatProductLabel,
  getDateRangeFromPreset,
  isDateInRange,
  isOverdue,
  roundCurrency,
  shortProductLabel,
  toISODate,
} from '../utils/format';
import {
  AccessDeniedView,
  Badge,
  Button,
  ConfirmDialog,
  DateFilterBar,
  EmptyState,
  ErrorBanner,
  InputField,
  ModalSheet,
  PaymentStatusBadge,
  SearchBar,
  SelectField,
  TextAreaField,
} from '../components/ui/Primitives';

interface SaleDraftItem {
  productId: string;
  quantity: number; // Always total pieces stored on the bill
  sellingPrice: number;
  discount: number;
  entryMode?: 'pcs' | 'box';
  boxes?: number;
  pcsPerBox?: number;
}

export const SalesView: React.FC = () => {
  const {
    state,
    hasPermission,
    createSale,
    saveCustomer,
    cancelOrReturnSale,
    deleteSale,
    restoreDeletedBill,
    permanentlyDeleteBill,
    emptyTrashBin,
    recordPayment,
    repeatOrderDraft,
    clearRepeatOrderDraft,
    updateSaleNotes,
    showToast,
  } = useApp();
  const [showQuickCustomer, setShowQuickCustomer] = useState(false);
  const [quickCustName, setQuickCustName] = useState('');
  const [quickCustMobile, setQuickCustMobile] = useState('');
  const [quickCustAreaId, setQuickCustAreaId] = useState('');
  const [quickCustError, setQuickCustError] = useState<string | null>(null);
  const [showScanner, setShowScanner] = useState(false);
  const [showBin, setShowBin] = useState(false);
  const [confirmEmptyBin, setConfirmEmptyBin] = useState(false);
  const [binError, setBinError] = useState<string | null>(null);
  const [editBillNote, setEditBillNote] = useState('');
  const deletedBills = state.deletedBills || [];
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [dateRange, setDateRange] = useState<DateRange>(() => getDateRangeFromPreset('all'));

  const [showForm, setShowForm] = useState(false);
  const [showExtras, setShowExtras] = useState(false);
  const [viewingInvoice, setViewingInvoice] = useState<Sale | null>(null);
  const [cancelTarget, setCancelTarget] = useState<{ sale: Sale; mode: 'Cancelled' | 'Returned' } | null>(null);
  const [cancelReason, setCancelReason] = useState('');
  const [deleteTarget, setDeleteTarget] = useState<Sale | null>(null);

  // Form state
  const [customerId, setCustomerId] = useState(state.customers[0]?.id || '');
  const [saleDate, setSaleDate] = useState(toISODate());
  const [dueDate, setDueDate] = useState(daysAgoISO(-7));
  const [lines, setLines] = useState<SaleDraftItem[]>([]);
  const [billDiscount, setBillDiscount] = useState(0);
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('Cash');
  const [amountReceived, setAmountReceived] = useState(0);
  const [notes, setNotes] = useState('');
  const [formError, setFormError] = useState<string | null>(null);

  if (!hasPermission('canManageSales')) {
    return <AccessDeniedView moduleName="Sales" />;
  }

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return state.sales
      .filter((s) => {
        if (!isDateInRange(s.saleDate, dateRange)) return false;
        if (statusFilter === 'DUE' && (s.pendingAmount <= 0 || s.status !== 'Completed')) return false;
        if (statusFilter === 'PAID' && (s.paymentStatus !== 'Paid' || s.status !== 'Completed')) return false;
        if (q) {
          const hit =
            s.id.toLowerCase().includes(q) ||
            s.customerName.toLowerCase().includes(q) ||
            s.areaName.toLowerCase().includes(q) ||
            s.items.some((i) => i.productName.toLowerCase().includes(q));
          if (!hit) return false;
        }
        return true;
      })
      .sort((a, b) => b.saleDate.localeCompare(a.saleDate));
  }, [state.sales, search, statusFilter, dateRange]);

  const summary = useMemo(() => {
    const completed = filtered.filter((s) => s.status === 'Completed');
    return {
      totalSales: roundCurrency(completed.reduce((a, s) => a + s.finalTotal, 0)),
      totalReceived: roundCurrency(completed.reduce((a, s) => a + s.amountReceived, 0)),
      totalPending: roundCurrency(completed.reduce((a, s) => a + s.pendingAmount, 0)),
    };
  }, [filtered]);

  const subtotal = roundCurrency(
    lines.reduce((a, l) => a + Math.max(0, l.quantity * l.sellingPrice - l.discount), 0)
  );
  const finalTotal = roundCurrency(Math.max(0, subtotal - billDiscount));

  /** Find last price sold to this particular shop for a given product */
  const getLastPriceForShop = (custId: string, prodId: string): { price: number; isCustom: boolean } => {
    const prod = state.products.find((p) => p.id === prodId);
    const defaultPrice = prod?.sellingPrice || 0;
    const prevSales = [...state.sales]
      .filter((s) => s.status === 'Completed' && s.customerId === custId)
      .sort((a, b) => b.saleDate.localeCompare(a.saleDate));
    for (const s of prevSales) {
      const hit = s.items.find((i) => i.productId === prodId);
      if (hit) return { price: hit.sellingPrice, isCustom: true };
    }
    return { price: defaultPrice, isCustom: false };
  };

  // Auto-open New Bill when "Repeat Order" is tapped in Shops & History
  useEffect(() => {
    if (!repeatOrderDraft) return;
    setFormError(null);
    setShowExtras(false);
    setCustomerId(repeatOrderDraft.customerId);
    setSaleDate(toISODate());
    setDueDate(daysAgoISO(-(state.settings.defaultPaymentTermsDays || 7)));
    const draftLines = repeatOrderDraft.items.map((it) => ({
      productId: it.productId,
      quantity: it.quantity,
      sellingPrice: it.sellingPrice,
      discount: 0,
    }));
    setLines(draftLines);
    setBillDiscount(0);
    setPaymentMethod('Credit');
    setAmountReceived(0);
    setNotes('');
    setShowForm(true);
    clearRepeatOrderDraft();
  }, [repeatOrderDraft, clearRepeatOrderDraft, state.settings.defaultPaymentTermsDays]);

  const openNewSale = () => {
    setFormError(null);
    setShowExtras(false);
    const walkIn = state.customers.find((c) => c.name.toLowerCase().includes('walk-in')) || state.customers[0];
    const firstProd = state.products.find((p) => p.stockQty > 0) || state.products[0];
    setCustomerId(walkIn?.id || '');
    setSaleDate(toISODate());
    setDueDate(daysAgoISO(-(state.settings.defaultPaymentTermsDays || 7)));
    setLines(
      firstProd
        ? [{ productId: firstProd.id, quantity: 1, sellingPrice: firstProd.sellingPrice, discount: 0 }]
        : []
    );
    setBillDiscount(0);
    setPaymentMethod('Credit');
    setAmountReceived(0);
    setNotes('');
    setShowForm(true);
  };

  const syncReceivedIfFull = (nextTotal: number, method: PaymentMethod) => {
    if (method === 'Cash' || method === 'UPI') {
      setAmountReceived(nextTotal);
    }
  };

  const addLine = () => {
    const nextProd = state.products.find((p) => p.stockQty > 0 && !lines.some((l) => l.productId === p.id)) || state.products[0];
    if (!nextProd) return;
    const nextLines = [...lines, { productId: nextProd.id, quantity: 1, sellingPrice: nextProd.sellingPrice, discount: 0 }];
    setLines(nextLines);
    const nextTotal = roundCurrency(Math.max(0, nextLines.reduce((a, l) => a + l.quantity * l.sellingPrice - l.discount, 0) - billDiscount));
    syncReceivedIfFull(nextTotal, paymentMethod);
  };

  const updateLine = (idx: number, patch: Partial<SaleDraftItem>) => {
    const nextLines = lines.map((l, i) => {
      if (i !== idx) return l;
      const next = { ...l, ...patch };
      if (patch.productId) {
        const prod = state.products.find((p) => p.id === patch.productId);
        next.sellingPrice = getLastPriceForShop(customerId, patch.productId).price;
        if (prod?.pcsPerBox && prod.pcsPerBox > 0) {
          next.pcsPerBox = prod.pcsPerBox;
          if (next.entryMode === 'box') {
            next.quantity = (next.boxes || 1) * prod.pcsPerBox;
          }
        }
      }
      if (next.quantity < 1) next.quantity = 1;
      return next;
    });
    setLines(nextLines);
    const nextTotal = roundCurrency(Math.max(0, nextLines.reduce((a, l) => a + l.quantity * l.sellingPrice - l.discount, 0) - billDiscount));
    syncReceivedIfFull(nextTotal, paymentMethod);
  };

  const removeLine = (idx: number) => {
    const nextLines = lines.filter((_, i) => i !== idx);
    setLines(nextLines);
    const nextTotal = roundCurrency(Math.max(0, nextLines.reduce((a, l) => a + l.quantity * l.sellingPrice - l.discount, 0) - billDiscount));
    syncReceivedIfFull(nextTotal, paymentMethod);
  };

  const selectPaymentMode = (m: PaymentMethod) => {
    setPaymentMethod(m);
    if (m === 'Credit') setAmountReceived(0);
    else setAmountReceived(finalTotal);
  };

  const handleSaveSale = (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    const res = createSale({
      customerId,
      saleDate,
      dueDate,
      items: lines,
      billDiscount,
      paymentMethod,
      amountReceived: Math.min(amountReceived, finalTotal),
      notes,
    });
    if (!res.ok) {
      setFormError(res.error || 'Could not save bill.');
      return;
    }
    setShowForm(false);
  };

  const invoiceCustomer = viewingInvoice
    ? state.customers.find((c) => c.id === viewingInvoice.customerId)
    : undefined;

  return (
    <div className="space-y-4 animate-fade-in-up">
      <div className="flex items-center justify-between gap-2">
        <div>
          <h2 className="text-lg font-extrabold text-slate-900">Sales</h2>
          <p className="text-xs text-slate-500">Quick billing & PDF receipts</p>
        </div>
        <div className="flex items-center gap-2">
          <Button variant="outline" size="sm" onClick={() => { setBinError(null); setShowBin(true); }}>
            <Trash2 className="w-3.5 h-3.5 text-slate-600" />
            Bin{deletedBills.length > 0 ? ` (${deletedBills.length})` : ''}
          </Button>
          <Button variant="success" size="sm" onClick={openNewSale}>
            <Plus className="w-4 h-4" /> New Bill
          </Button>
        </div>
      </div>

      {/* Simple 3-Number Summary (hidden on Items Sold & Orders tabs) */}
      {statusFilter !== 'ITEMS' && statusFilter !== 'ORDERS' && (
        <div className="grid grid-cols-3 gap-2.5">
          <div className="card-surface p-3">
            <div className="text-[11px] font-semibold text-slate-500">Sold</div>
            <div className="text-sm sm:text-base font-extrabold text-[#0F2A4A] tabular-nums mt-0.5">{formatINR(summary.totalSales)}</div>
          </div>
          <div className="card-surface p-3">
            <div className="text-[11px] font-semibold text-slate-500">Received</div>
            <div className="text-sm sm:text-base font-extrabold text-emerald-700 tabular-nums mt-0.5">{formatINR(summary.totalReceived)}</div>
          </div>
          <div className="card-surface p-3">
            <div className="text-[11px] font-semibold text-slate-500">Due</div>
            <div className="text-sm sm:text-base font-extrabold text-red-600 tabular-nums mt-0.5">{formatINR(summary.totalPending)}</div>
          </div>
        </div>
      )}

      {/* Search + Simple Pills */}
      <div className="space-y-2">
        <SearchBar value={search} onChange={setSearch} placeholder="Search shop, item or bill/order no..." />
        <div className="flex gap-1.5 overflow-x-auto pb-0.5 no-scrollbar">
          {[
            { id: 'ALL', label: 'All Bills' },
            { id: 'PAID', label: 'Paid' },
            { id: 'DUE', label: 'Has Due' },
            {
              id: 'ORDERS',
              label: (() => {
                const open = (state.customerOrders || []).filter((o) => o.status === 'Pending' || o.status === 'Confirmed').length;
                return open > 0 ? `Orders (${open})` : 'Orders';
              })(),
            },
            { id: 'ITEMS', label: 'Items Sold' },
          ].map((t) => (
            <button
              key={t.id}
              onClick={() => setStatusFilter(t.id)}
              className={`px-3 py-1.5 rounded-full text-xs font-semibold whitespace-nowrap cursor-pointer ${
                statusFilter === t.id ? 'bg-[#0F2A4A] text-white' : 'bg-white text-slate-600 border border-slate-200'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>
        {statusFilter !== 'ORDERS' && <DateFilterBar range={dateRange} onChange={setDateRange} />}
      </div>

      {/* Orders Panel OR Items Sold Breakdown OR Sales List */}
      {statusFilter === 'ORDERS' ? (
        <OrdersPanel search={search} />
      ) : statusFilter === 'ITEMS' ? (
        <SoldItemsBreakdown
          sales={state.sales}
          products={state.products}
          dateRange={dateRange}
          search={search}
        />
      ) : filtered.length === 0 ? (
        <EmptyState
          icon={<ShoppingBag className="w-6 h-6" />}
          title="No bills found"
          description="Tap New Bill to make a quick sale."
          action={<Button variant="success" onClick={openNewSale}><Plus className="w-4 h-4" /> New Bill</Button>}
        />
      ) : (
        <div className="space-y-2">
          {filtered.map((s) => {
            const overdue = s.status === 'Completed' && isOverdue(s.dueDate, s.pendingAmount);
            return (
              <div
                key={s.id}
                onClick={() => {
                  setViewingInvoice(s);
                  setEditBillNote(s.notes || '');
                }}
                className="card-surface p-3.5 hover:border-[#0F2A4A]/30 cursor-pointer flex items-center justify-between gap-3"
              >
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-1.5 flex-wrap">
                    <span className="text-sm font-bold text-slate-900 truncate">{s.customerName}</span>
                    {s.status !== 'Completed' && <Badge tone="red">{s.status}</Badge>}
                    {overdue && <Badge tone="red">Overdue</Badge>}
                  </div>
                  <div className="text-[11px] text-slate-500 truncate mt-0.5">
                    {formatDateDDMMYYYY(s.saleDate)} • {s.items.map((i) => `${i.quantity}× ${shortProductLabel(i.productName)}`).join(', ')}
                  </div>
                  {s.notes && (
                    <div className="text-[10.5px] text-amber-800 bg-amber-50 border border-amber-100 rounded-md px-1.5 py-0.5 mt-1 inline-block max-w-full truncate">
                      Note: {s.notes}
                    </div>
                  )}
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <div className="text-right space-y-0.5">
                    <div className="text-sm font-extrabold text-[#0F2A4A] tabular-nums">{formatINR(s.finalTotal)}</div>
                    <PaymentStatusBadge status={s.paymentStatus} />
                  </div>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      setDeleteTarget(s);
                    }}
                    className="p-2 rounded-xl text-red-500 hover:bg-red-50 cursor-pointer"
                    aria-label={`Delete bill ${s.id}`}
                    title="Delete bill"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* SIMPLE FAST NEW BILL MODAL */}
      <ModalSheet open={showForm} onClose={() => setShowForm(false)} title="New Sale Bill" maxWidthClass="sm:max-w-lg">
        <form onSubmit={handleSaveSale} className="space-y-4">
          {formError && <ErrorBanner message={formError} onDismiss={() => setFormError(null)} />}

          <div className="space-y-2">
            <div className="flex items-end gap-2">
              <div className="flex-1 min-w-0">
                <SelectField
                  label="Shop / Customer"
                  value={customerId}
                  onChange={(e) => {
                    const nextCustId = e.target.value;
                    setCustomerId(nextCustId);
                    // Update line prices to last price sold to this shop
                    const updated = lines.map((l) => ({
                      ...l,
                      sellingPrice: getLastPriceForShop(nextCustId, l.productId).price,
                    }));
                    setLines(updated);
                    const nextTotal = roundCurrency(Math.max(0, updated.reduce((a, l) => a + l.quantity * l.sellingPrice - l.discount, 0) - billDiscount));
                    syncReceivedIfFull(nextTotal, paymentMethod);
                  }}
                >
                  {state.customers.length === 0 && <option value="">Add a shop/customer first</option>}
                  {state.customers.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name} ({state.areas.find((a) => a.id === c.areaId)?.name || c.city})
                    </option>
                  ))}
                </SelectField>
              </div>
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="h-11 shrink-0"
                onClick={() => {
                  setQuickCustError(null);
                  setQuickCustAreaId(state.areas[0]?.id || '');
                  setShowQuickCustomer((v) => !v);
                }}
              >
                <Plus className="w-3.5 h-3.5" /> New
              </Button>
            </div>

            {showQuickCustomer && (
              <div className="rounded-2xl border border-[#0F2A4A]/20 bg-[#F2F6FB] p-3 space-y-2">
                <div className="text-[11px] font-bold text-[#0F2A4A]">Quick Add Shop / Customer</div>
                {quickCustError && <ErrorBanner message={quickCustError} onDismiss={() => setQuickCustError(null)} />}
                <div className="grid grid-cols-2 gap-2">
                  <input
                    type="text"
                    value={quickCustName}
                    onChange={(e) => setQuickCustName(e.target.value)}
                    placeholder="Shop / Name *"
                    className="h-9 rounded-lg border border-slate-200 bg-white px-2.5 text-xs font-semibold"
                  />
                  <input
                    type="tel"
                    value={quickCustMobile}
                    onChange={(e) => setQuickCustMobile(e.target.value)}
                    placeholder="Mobile (optional)"
                    className="h-9 rounded-lg border border-slate-200 bg-white px-2.5 text-xs font-semibold"
                  />
                </div>
                <div className="flex items-center gap-2">
                  {state.areas.length > 0 && (
                    <select
                      value={quickCustAreaId}
                      onChange={(e) => setQuickCustAreaId(e.target.value)}
                      className="flex-1 h-9 rounded-lg border border-slate-200 bg-white px-2 text-xs font-semibold"
                    >
                      {state.areas.map((a) => (
                        <option key={a.id} value={a.id}>{a.name}</option>
                      ))}
                    </select>
                  )}
                  <Button
                    type="button"
                    size="sm"
                    variant="success"
                    onClick={() => {
                      const cleanName = quickCustName.trim();
                      if (!cleanName) {
                        setQuickCustError('Enter shop or customer name.');
                        return;
                      }
                      const res = saveCustomer({
                        name: cleanName,
                        mobile: quickCustMobile.trim(),
                        address: '',
                        areaId: quickCustAreaId || state.areas[0]?.id || '',
                        city: state.businessProfile.city || '',
                        customerType: 'Bulk Buyer',
                        notes: '',
                      });
                      if (!res.ok) {
                        setQuickCustError(res.error || 'Could not add shop.');
                        return;
                      }
                      if (res.id) setCustomerId(res.id);
                      setQuickCustName('');
                      setQuickCustMobile('');
                      setShowQuickCustomer(false);
                    }}
                  >
                    Save & Select
                  </Button>
                </div>
              </div>
            )}
          </div>

          {/* Items with BIG + / - buttons */}
          <div className="space-y-2">
            <div className="flex items-center justify-between gap-2">
              <label className="text-xs font-bold text-slate-800">Items</label>
              <div className="flex items-center gap-3">
                <button
                  type="button"
                  onClick={() => setShowScanner(true)}
                  className="text-xs font-bold text-[#0F2A4A] inline-flex items-center gap-1 cursor-pointer"
                >
                  <ScanBarcode className="w-3.5 h-3.5" /> Scan
                </button>
                <button
                  type="button"
                  onClick={addLine}
                  className="text-xs font-bold text-[#0E9F6E] inline-flex items-center gap-1 cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" /> Add Item
                </button>
              </div>
            </div>

            {lines.map((line, idx) => {
              const prod = state.products.find((p) => p.id === line.productId);
              return (
                <div key={idx} className="rounded-2xl border border-slate-200 bg-slate-50 p-3 space-y-2">
                  <div className="flex items-center gap-2">
                    <select
                      value={line.productId}
                      onChange={(e) => updateLine(idx, { productId: e.target.value })}
                      className="flex-1 h-10 rounded-xl border border-slate-200 bg-white px-2.5 text-xs font-bold"
                    >
                      {state.products.map((p) => (
                        <option key={p.id} value={p.id}>
                          {formatProductLabel(p.name, p.mrp)} — ₹{p.sellingPrice} ({p.stockQty} left)
                        </option>
                      ))}
                    </select>
                    {lines.length > 1 && (
                      <button type="button" onClick={() => removeLine(idx)} className="p-2 text-red-500 cursor-pointer">
                        <Trash2 className="w-4 h-4" />
                      </button>
                    )}
                  </div>

                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5">
                      {/* Pcs / Box Toggle */}
                      <div className="flex bg-white border border-slate-200 rounded-lg p-0.5 text-[10px] font-bold">
                        <button
                          type="button"
                          onClick={() => updateLine(idx, { entryMode: 'pcs' })}
                          className={`px-2 py-1 rounded-md cursor-pointer ${(line.entryMode || 'pcs') === 'pcs' ? 'bg-[#0F2A4A] text-white' : 'text-slate-500'}`}
                        >
                          Pcs
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            const ppb = line.pcsPerBox || prod?.pcsPerBox || 12;
                            const bx = line.boxes || 1;
                            updateLine(idx, { entryMode: 'box', boxes: bx, pcsPerBox: ppb, quantity: bx * ppb });
                          }}
                          className={`px-2 py-1 rounded-md cursor-pointer ${line.entryMode === 'box' ? 'bg-[#0F2A4A] text-white' : 'text-slate-500'}`}
                        >
                          Box
                        </button>
                      </div>

                      {line.entryMode === 'box' ? (
                        <div className="flex items-center gap-1 bg-white border border-slate-200 rounded-xl px-1.5 py-1 text-xs">
                          <input
                            type="number"
                            min="1"
                            value={line.boxes ?? 1}
                            onChange={(e) => {
                              const bx = Math.max(1, Number(e.target.value) || 1);
                              const ppb = line.pcsPerBox || 12;
                              updateLine(idx, { boxes: bx, quantity: bx * ppb });
                            }}
                            className="w-10 text-center font-extrabold focus:outline-none tabular-nums"
                            aria-label="Boxes"
                          />
                          <span className="text-slate-400 font-bold">×</span>
                          <input
                            type="number"
                            min="1"
                            value={line.pcsPerBox ?? 12}
                            onChange={(e) => {
                              const ppb = Math.max(1, Number(e.target.value) || 1);
                              const bx = line.boxes || 1;
                              updateLine(idx, { pcsPerBox: ppb, quantity: bx * ppb });
                            }}
                            className="w-10 text-center font-extrabold focus:outline-none tabular-nums"
                            aria-label="Pieces per box"
                          />
                        </div>
                      ) : (
                        <div className="flex items-center gap-1 bg-white border border-slate-200 rounded-xl p-1">
                          <button
                            type="button"
                            onClick={() => updateLine(idx, { quantity: Math.max(1, line.quantity - 1) })}
                            className="w-8 h-8 rounded-lg bg-slate-100 flex items-center justify-center text-slate-700 cursor-pointer active:scale-95"
                          >
                            <Minus className="w-4 h-4" />
                          </button>
                          <input
                            type="number"
                            min="1"
                            value={line.quantity}
                            onChange={(e) => updateLine(idx, { quantity: Number(e.target.value) })}
                            className="w-11 text-center text-sm font-extrabold focus:outline-none tabular-nums"
                          />
                          <button
                            type="button"
                            onClick={() => updateLine(idx, { quantity: line.quantity + 1 })}
                            className="w-8 h-8 rounded-lg bg-[#0F2A4A] text-white flex items-center justify-center cursor-pointer active:scale-95"
                          >
                            <Plus className="w-4 h-4" />
                          </button>
                        </div>
                      )}
                    </div>

                    <div className="text-right shrink-0 space-y-0.5">
                      <div className="text-sm font-extrabold text-[#0F2A4A] tabular-nums">
                        {formatINR(line.quantity * line.sellingPrice)}
                      </div>
                      <label className="inline-flex items-center gap-1 text-[10.5px] text-slate-500">
                        <span>@ ₹</span>
                        <input
                          type="number"
                          min="0"
                          step="0.01"
                          value={line.sellingPrice === 0 ? '' : line.sellingPrice}
                          placeholder="0"
                          onChange={(e) => updateLine(idx, { sellingPrice: e.target.value === '' ? 0 : Number(e.target.value) })}
                          className="w-14 h-6 rounded-md border border-slate-200 bg-white px-1.5 text-right text-[11px] font-bold text-[#0F2A4A] tabular-nums"
                          aria-label="Selling price per unit"
                        />
                      </label>
                    </div>
                  </div>
                  {line.entryMode === 'box' && (
                    <div className="flex flex-wrap items-center gap-1">
                      <span className="text-[10px] text-slate-400 font-semibold mr-0.5">Pcs/box:</span>
                      {[6, 10, 12, 20, 24, 30, 50].map((ppb) => (
                        <button
                          key={ppb}
                          type="button"
                          onClick={() => {
                            const bx = line.boxes || 1;
                            updateLine(idx, { pcsPerBox: ppb, quantity: bx * ppb });
                          }}
                          className={`px-2 py-0.5 rounded-full text-[10px] font-bold cursor-pointer ${
                            (line.pcsPerBox || 12) === ppb ? 'bg-[#0F2A4A] text-white' : 'bg-white border border-slate-200 text-slate-600'
                          }`}
                        >
                          {ppb}
                        </button>
                      ))}
                    </div>
                  )}
                  {prod && prod.stockQty < line.quantity && !state.settings.allowNegativeStock && (
                    <p className="text-[11px] font-bold text-red-600">Only {prod.stockQty} left in stock!</p>
                  )}
                </div>
              );
            })}
          </div>

          {/* 3 Big Payment Pills */}
          <div className="space-y-2">
            <label className="text-xs font-bold text-slate-800 block">Payment Status</label>
            <div className="grid grid-cols-3 gap-2">
              {([
                { id: 'Credit', label: 'Unpaid / Due' },
                { id: 'Cash', label: 'Paid (Cash)' },
                { id: 'UPI', label: 'Paid (UPI)' },
              ] as const).map((pm) => (
                <button
                  key={pm.id}
                  type="button"
                  onClick={() => selectPaymentMode(pm.id)}
                  className={`py-2.5 rounded-xl text-xs font-extrabold border cursor-pointer transition-all ${
                    paymentMethod === pm.id
                      ? pm.id === 'Credit'
                        ? 'bg-red-600 text-white border-red-600'
                        : 'bg-[#0E9F6E] text-white border-[#0E9F6E]'
                      : 'bg-white text-slate-700 border-slate-200'
                  }`}
                >
                  {pm.label}
                </button>
              ))}
            </div>
          </div>

          {/* Big Clear Total Box */}
          <div className="rounded-2xl bg-[#0F2A4A] text-white px-4 py-3 flex items-center justify-between">
            <span className="text-xs font-semibold text-sky-200">Total Bill</span>
            <span className="text-2xl font-extrabold tabular-nums">{formatINR(finalTotal)}</span>
          </div>

          {/* Show Received input if Credit selected or extras open */}
          {(paymentMethod === 'Credit' || showExtras) && (
            <div className="grid grid-cols-2 gap-3">
              <InputField
                label="Paid Now (₹)"
                type="number"
                min="0"
                max={finalTotal}
                value={amountReceived === 0 ? '' : amountReceived}
                placeholder="0"
                onChange={(e) => setAmountReceived(e.target.value === '' ? 0 : Number(e.target.value))}
                hint={`Due: ${formatINR(Math.max(0, finalTotal - amountReceived))}`}
              />
              <InputField label="Due Date" type="date" value={dueDate} onChange={(e) => setDueDate(e.target.value)} />
            </div>
          )}

          {/* Always-visible quick note for delivery or reminder */}
          <InputField
            label="Note (optional — delivery / reminder)"
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="e.g., Deliver at evening, call before coming..."
          />

          {/* Collapsible Optional Fields */}
          <button
            type="button"
            onClick={() => setShowExtras((v) => !v)}
            className="w-full py-2 text-xs font-bold text-slate-500 flex items-center justify-center gap-1 cursor-pointer"
          >
            {showExtras ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
            {showExtras ? 'Hide extra options' : 'Discount or date (optional)'}
          </button>

          {showExtras && (
            <div className="grid grid-cols-2 gap-3 pt-1">
              <InputField
                label="Discount (₹)"
                type="number"
                min="0"
                placeholder="0"
                value={billDiscount === 0 ? '' : billDiscount}
                onChange={(e) => {
                  const d = e.target.value === '' ? 0 : Number(e.target.value);
                  setBillDiscount(d);
                  syncReceivedIfFull(Math.max(0, subtotal - d), paymentMethod);
                }}
              />
              <InputField label="Bill Date" type="date" value={saleDate} onChange={(e) => setSaleDate(e.target.value)} />
            </div>
          )}

          <Button type="submit" variant="success" fullWidth size="lg">
            Save Bill • {formatINR(finalTotal)}
          </Button>
        </form>
      </ModalSheet>

      {/* Simple Receipt / Invoice Modal */}
      <ModalSheet
        open={Boolean(viewingInvoice)}
        onClose={() => setViewingInvoice(null)}
        title={viewingInvoice ? `Bill ${viewingInvoice.id}` : ''}
        subtitle={viewingInvoice ? `${viewingInvoice.customerName} • ${formatDateDDMMYYYY(viewingInvoice.saleDate)}` : ''}
      >
        {viewingInvoice && (
          <div className="space-y-4">
            <div className="rounded-2xl border border-slate-200 overflow-hidden bg-white print-only-full">
              <div className="bg-[#0F2A4A] text-white p-4 flex justify-between">
                <div>
                  <h3 className="text-base font-extrabold">{state.businessProfile.shopName}</h3>
                  <p className="text-[11px] text-sky-200">{state.businessProfile.mobile}</p>
                </div>
                <div className="text-right text-xs">
                  <div className="font-bold">{viewingInvoice.id}</div>
                  <div className="text-sky-200">{formatDateDDMMYYYY(viewingInvoice.saleDate)}</div>
                </div>
              </div>

              <div className="p-4 space-y-3 text-xs">
                <div className="flex justify-between pb-2 border-b border-slate-100">
                  <div>
                    <div className="font-bold text-slate-900">{viewingInvoice.customerName}</div>
                    <div className="text-slate-500">{viewingInvoice.areaName}</div>
                  </div>
                  <PaymentStatusBadge status={viewingInvoice.paymentStatus} />
                </div>

                <div className="space-y-1.5">
                  {viewingInvoice.items.map((item) => (
                    <div key={item.id} className="flex justify-between">
                      <span>{item.quantity}× {item.productName}</span>
                      <span className="font-bold tabular-nums">{formatINR(item.lineTotal)}</span>
                    </div>
                  ))}
                </div>

                <div className="pt-2.5 border-t border-slate-200 space-y-1">
                  {viewingInvoice.discount > 0 && (
                    <div className="flex justify-between text-emerald-700"><span>Discount</span><span>-{formatINR(viewingInvoice.discount)}</span></div>
                  )}
                  <div className="flex justify-between text-sm font-extrabold text-[#0F2A4A]">
                    <span>Total</span><span>{formatINR(viewingInvoice.finalTotal)}</span>
                  </div>
                  <div className="flex justify-between text-emerald-700">
                    <span>Paid ({viewingInvoice.paymentMethod})</span><span>{formatINR(viewingInvoice.amountReceived)}</span>
                  </div>
                  {viewingInvoice.pendingAmount > 0 && (
                    <div className="flex justify-between text-red-600 font-bold">
                      <span>Due</span><span>{formatINR(viewingInvoice.pendingAmount)}</span>
                    </div>
                  )}
                </div>

                <div className="space-y-2 no-print">
                  <TextAreaField
                    label="Note (delivery / reminder)"
                    rows={2}
                    value={editBillNote}
                    onChange={(e) => setEditBillNote(e.target.value)}
                    placeholder="Add or edit a note for this bill..."
                  />
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => {
                      const res = updateSaleNotes(viewingInvoice.id, editBillNote.trim());
                      if (res.ok) setViewingInvoice({ ...viewingInvoice, notes: editBillNote.trim() });
                    }}
                  >
                    Save Note
                  </Button>
                </div>

                {/* Live Scannable UPI QR Code — only shown when bill has an unpaid balance! */}
                {state.businessProfile.upiId && viewingInvoice.status === 'Completed' && viewingInvoice.pendingAmount > 0 && (() => {
                  const payAmount = viewingInvoice.pendingAmount;
                  const upiUri = `upi://pay?pa=${encodeURIComponent(state.businessProfile.upiId.trim())}&pn=${encodeURIComponent(state.businessProfile.shopName)}&am=${payAmount.toFixed(2)}&cu=INR&tn=${encodeURIComponent(`Bill ${viewingInvoice.id}`)}`;
                  return (
                    <div className="pt-3 border-t border-slate-100 flex flex-col items-center gap-1.5 text-center">
                      <div className="p-2 bg-white rounded-xl border border-slate-200 shadow-sm">
                        <QRCodeSVG value={upiUri} size={120} level="M" />
                      </div>
                      <div className="text-[11px] font-bold text-[#0F2A4A]">
                        Scan to pay {formatINR(payAmount, true)} (GPay / PhonePe / Paytm)
                      </div>
                      <div className="text-[10px] text-slate-400">{state.businessProfile.upiId}</div>
                    </div>
                  );
                })()}
              </div>
            </div>

            {/* 1-Tap Mark Paid after customer pays cash or scans UPI QR */}
            {viewingInvoice.status === 'Completed' && viewingInvoice.pendingAmount > 0 && (
              <div className="grid grid-cols-2 gap-2 no-print">
                <Button
                  variant="success"
                  size="sm"
                  onClick={() => {
                    const res = recordPayment({
                      direction: 'customer',
                      referenceId: viewingInvoice.id,
                      amount: viewingInvoice.pendingAmount,
                      paymentDate: toISODate(),
                      paymentMethod: 'Cash',
                      notes: 'Marked paid in cash',
                    });
                    if (res.ok) {
                      setViewingInvoice({
                        ...viewingInvoice,
                        amountReceived: viewingInvoice.finalTotal,
                        pendingAmount: 0,
                        paymentStatus: 'Paid',
                      });
                    }
                  }}
                >
                  Mark Paid (Cash)
                </Button>
                <Button
                  variant="primary"
                  size="sm"
                  onClick={() => {
                    const res = recordPayment({
                      direction: 'customer',
                      referenceId: viewingInvoice.id,
                      amount: viewingInvoice.pendingAmount,
                      paymentDate: toISODate(),
                      paymentMethod: 'UPI',
                      notes: 'Marked paid via UPI',
                    });
                    if (res.ok) {
                      setViewingInvoice({
                        ...viewingInvoice,
                        amountReceived: viewingInvoice.finalTotal,
                        pendingAmount: 0,
                        paymentStatus: 'Paid',
                      });
                    }
                  }}
                >
                  Mark Paid (UPI)
                </Button>
              </div>
            )}

            <div className="grid grid-cols-3 gap-2 no-print">
              <Button
                variant="success"
                size="sm"
                onClick={() => {
                  const itemsText = viewingInvoice.items
                    .map((i) => `• ${i.quantity}× ${i.productName} = ${formatINR(i.lineTotal)}`)
                    .join('\n');
                  const msg = `*${state.businessProfile.shopName}*\nBill: ${viewingInvoice.id} (${formatDateDDMMYYYY(viewingInvoice.saleDate)})\n\n${itemsText}\n\nTotal: *${formatINR(viewingInvoice.finalTotal)}*\nPaid: ${formatINR(viewingInvoice.amountReceived)}${viewingInvoice.pendingAmount > 0 ? `\nDue: *${formatINR(viewingInvoice.pendingAmount)}*` : ''}${viewingInvoice.notes ? `\nNote: ${viewingInvoice.notes}` : ''}${state.businessProfile.upiId ? `\nUPI: ${state.businessProfile.upiId}` : ''}`;
                  openWhatsAppMessage(invoiceCustomer?.mobile, msg);
                  showToast('Opening WhatsApp...', 'info');
                }}
              >
                <MessageCircle className="w-4 h-4" /> WhatsApp
              </Button>
              <Button
                size="sm"
                onClick={() =>
                  exportInvoicePDF(
                    viewingInvoice,
                    state.businessProfile,
                    invoiceCustomer?.mobile,
                    invoiceCustomer?.address
                  )
                }
              >
                <Download className="w-4 h-4" /> PDF
              </Button>
              <Button variant="outline" size="sm" onClick={() => window.print()}>
                <Printer className="w-4 h-4" /> Print
              </Button>
            </div>

            {viewingInvoice.status === 'Completed' && (
              <div className="flex gap-2 pt-1 no-print">
                <Button variant="outline" size="sm" fullWidth onClick={() => { setCancelReason(''); setCancelTarget({ sale: viewingInvoice, mode: 'Returned' }); }}>
                  <RotateCcw className="w-3.5 h-3.5" /> Return
                </Button>
                <Button variant="outline" size="sm" fullWidth onClick={() => { setCancelReason(''); setCancelTarget({ sale: viewingInvoice, mode: 'Cancelled' }); }}>
                  <XCircle className="w-3.5 h-3.5" /> Cancel
                </Button>
              </div>
            )}

            <div className="pt-2 border-t border-slate-100 no-print">
              <Button variant="danger" size="sm" fullWidth onClick={() => setDeleteTarget(viewingInvoice)}>
                <Trash2 className="w-3.5 h-3.5" /> Move Bill to Bin
              </Button>
            </div>
          </div>
        )}
      </ModalSheet>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        danger
        title={`Move ${deleteTarget?.id} to Bin?`}
        message={
          deleteTarget?.status === 'Completed'
            ? 'The bill moves to the Deleted Bills Bin and its sold items are restored to stock. You can restore it anytime from Bin.'
            : 'This cancelled/returned bill will move to the Deleted Bills Bin. You can restore it anytime.'
        }
        confirmLabel="Move to Bin"
        onCancel={() => setDeleteTarget(null)}
        onConfirm={() => {
          if (deleteTarget) {
            const res = deleteSale(deleteTarget.id);
            if (res.ok) {
              setDeleteTarget(null);
              setViewingInvoice(null);
            }
          }
        }}
      />

      {/* Deleted Bills Bin Modal */}
      <ModalSheet
        open={showBin}
        onClose={() => setShowBin(false)}
        title={`Deleted Bills Bin (${deletedBills.length})`}
        subtitle="Restore bills anytime or delete forever"
        maxWidthClass="sm:max-w-lg"
      >
        <div className="space-y-3">
          {binError && <ErrorBanner message={binError} onDismiss={() => setBinError(null)} />}

          {deletedBills.length === 0 ? (
            <EmptyState
              icon={<Trash2 className="w-6 h-6" />}
              title="Bin is empty"
              description="Deleted bills are saved here safely so you can restore them anytime."
            />
          ) : (
            <>
              <div className="space-y-2">
                {deletedBills.map((rec) => (
                  <div key={rec.id} className="rounded-2xl border border-slate-200 bg-slate-50 p-3 space-y-2 text-xs">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span className="font-extrabold text-slate-900">{rec.sale.customerName}</span>
                          <Badge tone="slate">{rec.sale.id}</Badge>
                          {rec.sale.status !== 'Completed' && <Badge tone="red">{rec.sale.status}</Badge>}
                        </div>
                        <div className="text-[10.5px] text-slate-500 mt-0.5">
                          Bill date: {formatDateDDMMYYYY(rec.sale.saleDate)} • Deleted: {formatDateTime(rec.deletedAt)}
                        </div>
                        <div className="text-[10.5px] text-slate-600 truncate mt-0.5">
                          {rec.sale.items.map((i) => `${i.quantity}× ${shortProductLabel(i.productName)}`).join(', ')}
                        </div>
                      </div>
                      <div className="font-extrabold text-[#0F2A4A] tabular-nums shrink-0">
                        {formatINR(rec.sale.finalTotal)}
                      </div>
                    </div>
                    <div className="flex gap-2 pt-1">
                      <Button
                        variant="success"
                        size="sm"
                        fullWidth
                        onClick={() => {
                          setBinError(null);
                          const res = restoreDeletedBill(rec.id);
                          if (!res.ok) setBinError(res.error || 'Could not restore bill.');
                        }}
                      >
                        <RotateCcw className="w-3.5 h-3.5" /> Restore
                      </Button>
                      <Button
                        variant="danger"
                        size="sm"
                        onClick={() => permanentlyDeleteBill(rec.id)}
                      >
                        <Trash2 className="w-3.5 h-3.5" /> Delete Forever
                      </Button>
                    </div>
                  </div>
                ))}
              </div>
              <Button variant="outline" size="sm" fullWidth onClick={() => setConfirmEmptyBin(true)}>
                <Trash2 className="w-3.5 h-3.5 text-red-600" /> Empty Bin ({deletedBills.length})
              </Button>
            </>
          )}
        </div>
      </ModalSheet>

      <ConfirmDialog
        open={confirmEmptyBin}
        danger
        title="Empty Deleted Bills Bin?"
        message="This permanently removes all bills inside the bin. They cannot be restored after this."
        confirmLabel="Empty Bin"
        onCancel={() => setConfirmEmptyBin(false)}
        onConfirm={() => {
          emptyTrashBin();
          setConfirmEmptyBin(false);
        }}
      />

      <ModalSheet
        open={Boolean(cancelTarget)}
        onClose={() => setCancelTarget(null)}
        title={cancelTarget ? `${cancelTarget.mode} ${cancelTarget.sale.id}?` : ''}
        subtitle="Items will be added back to your stock"
        maxWidthClass="sm:max-w-sm"
      >
        <div className="space-y-3">
          <TextAreaField label="Reason (optional)" rows={2} value={cancelReason} onChange={(e) => setCancelReason(e.target.value)} />
          <div className="flex gap-2">
            <Button variant="secondary" fullWidth onClick={() => setCancelTarget(null)}>Back</Button>
            <Button
              variant="danger"
              fullWidth
              onClick={() => {
                if (!cancelTarget) return;
                const res = cancelOrReturnSale(cancelTarget.sale.id, cancelTarget.mode, cancelReason || 'Cancelled');
                if (res.ok) {
                  setCancelTarget(null);
                  setViewingInvoice(null);
                }
              }}
            >
              Yes, {cancelTarget?.mode}
            </Button>
          </div>
        </div>
      </ModalSheet>

      <BarcodeScannerModal
        open={showScanner}
        onClose={() => setShowScanner(false)}
        title="Scan Item to Add to Bill"
        onScan={(code) => {
          const clean = code.trim().toLowerCase();
          const prod = state.products.find((p) => (p.sku || '').trim().toLowerCase() === clean);
          if (!prod) {
            showToast(`No product with barcode "${code}". Link it in Products first.`, 'error');
            return;
          }
          const existingIdx = lines.findIndex((l) => l.productId === prod.id);
          let nextLines: SaleDraftItem[];
          if (existingIdx >= 0) {
            nextLines = lines.map((l, i) =>
              i === existingIdx ? { ...l, quantity: l.quantity + 1 } : l
            );
          } else {
            nextLines = [
              ...lines,
              {
                productId: prod.id,
                quantity: 1,
                sellingPrice: getLastPriceForShop(customerId, prod.id).price,
                discount: 0,
              },
            ];
          }
          setLines(nextLines);
          const nextTotal = roundCurrency(
            Math.max(0, nextLines.reduce((a, l) => a + l.quantity * l.sellingPrice - l.discount, 0) - billDiscount)
          );
          syncReceivedIfFull(nextTotal, paymentMethod);
          showToast(`Added ${formatProductLabel(prod.name, prod.mrp)}`, 'success');
        }}
      />
    </div>
  );
};
