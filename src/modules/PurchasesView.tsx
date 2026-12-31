import React, { useMemo, useState } from 'react';
import {
  CheckCircle2,
  Eye,
  FileText,
  Plus,
  RotateCcw,
  ShoppingCart,
  Trash2,
  Upload,
  XCircle,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { PAYMENT_METHODS, PURCHASE_SOURCES } from '../data/seedData';
import type { DateRange, PaymentMethod, Purchase, PurchaseSource } from '../types/models';
import {
  formatDateDDMMYYYY,
  formatINR,
  getDateRangeFromPreset,
  isDateInRange,
  roundCurrency,
  toISODate,
} from '../utils/format';
import {
  AccessDeniedView,
  Badge,
  Button,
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

interface LineDraft {
  productId: string;
  quantity: number;
  unitPrice: number;
}

const SOURCE_TONE: Record<PurchaseSource, 'amber' | 'blue' | 'purple' | 'navy' | 'green' | 'slate'> = {
  Amazon: 'amber',
  Flipkart: 'blue',
  'Other Online': 'purple',
  'Wholesale Market': 'navy',
  'Local Supplier': 'green',
  'Other Location': 'slate',
};

export const PurchasesView: React.FC = () => {
  const {
    state,
    hasPermission,
    createPurchase,
    confirmPendingPurchase,
    updatePurchaseDetails,
    cancelOrReturnPurchase,
  } = useApp();

  const [search, setSearch] = useState('');
  const [sourceFilter, setSourceFilter] = useState<string>('ALL');
  const [statusFilter, setStatusFilter] = useState<string>('ALL');
  const [dateRange, setDateRange] = useState<DateRange>(() => getDateRangeFromPreset('all'));

  const [showForm, setShowForm] = useState(false);
  const [viewing, setViewing] = useState<Purchase | null>(null);
  const [cancelTarget, setCancelTarget] = useState<{ purchase: Purchase; mode: 'Cancelled' | 'Returned' } | null>(null);
  const [cancelReason, setCancelReason] = useState('');
  const [editNotes, setEditNotes] = useState('');

  // Form state
  const [source, setSource] = useState<PurchaseSource>('Amazon');
  const [supplierId, setSupplierId] = useState(state.suppliers[0]?.id || '');
  const [purchaseDate, setPurchaseDate] = useState(toISODate());
  const [lines, setLines] = useState<LineDraft[]>([
    { productId: state.products[0]?.id || '', quantity: 1, unitPrice: state.products[0]?.purchasePrice || 0 },
  ]);
  const [deliveryCharges, setDeliveryCharges] = useState(0);
  const [transportationCharges, setTransportationCharges] = useState(0);
  const [additionalExpenses, setAdditionalExpenses] = useState(0);
  const [discount, setDiscount] = useState(0);
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('UPI');
  const [amountPaid, setAmountPaid] = useState<number>(0);
  const [orderStatus, setOrderStatus] = useState<'Confirmed' | 'Pending'>('Confirmed');
  const [invoiceFileName, setInvoiceFileName] = useState('');
  const [invoiceDataUrl, setInvoiceDataUrl] = useState('');
  const [notes, setNotes] = useState('');
  const [formError, setFormError] = useState<string | null>(null);

  if (!hasPermission('canManagePurchases')) {
    return <AccessDeniedView moduleName="Purchases" />;
  }

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return state.purchases
      .filter((p) => {
        if (!isDateInRange(p.purchaseDate, dateRange)) return false;
        if (sourceFilter !== 'ALL' && p.source !== sourceFilter) return false;
        if (statusFilter !== 'ALL' && p.status !== statusFilter && p.paymentStatus !== statusFilter) return false;
        if (q) {
          const hit =
            p.id.toLowerCase().includes(q) ||
            p.supplierName.toLowerCase().includes(q) ||
            p.source.toLowerCase().includes(q) ||
            p.items.some((i) => i.productName.toLowerCase().includes(q));
          if (!hit) return false;
        }
        return true;
      })
      .sort((a, b) => b.purchaseDate.localeCompare(a.purchaseDate));
  }, [state.purchases, search, sourceFilter, statusFilter, dateRange]);

  const totals = useMemo(() => {
    const confirmed = filtered.filter((p) => p.status === 'Confirmed');
    return {
      totalSpend: roundCurrency(confirmed.reduce((a, p) => a + p.finalCost, 0)),
      totalPaid: roundCurrency(confirmed.reduce((a, p) => a + p.amountPaid, 0)),
      totalPending: roundCurrency(confirmed.reduce((a, p) => a + p.pendingAmount, 0)),
      count: confirmed.length,
    };
  }, [filtered]);

  const subtotal = roundCurrency(lines.reduce((a, l) => a + l.quantity * l.unitPrice, 0));
  const finalCost = roundCurrency(
    Math.max(0, subtotal + deliveryCharges + transportationCharges + additionalExpenses - discount)
  );

  const openNewForm = () => {
    setFormError(null);
    const firstProd = state.products[0];
    setSource('Amazon');
    setSupplierId(state.suppliers[0]?.id || '');
    setPurchaseDate(toISODate());
    setLines(
      firstProd ? [{ productId: firstProd.id, quantity: 10, unitPrice: firstProd.purchasePrice }] : []
    );
    setDeliveryCharges(0);
    setTransportationCharges(0);
    setAdditionalExpenses(0);
    setDiscount(0);
    setPaymentMethod('UPI');
    setAmountPaid(0);
    setOrderStatus('Confirmed');
    setInvoiceFileName('');
    setInvoiceDataUrl('');
    setNotes('');
    setShowForm(true);
  };

  const addLine = () => {
    const nextProd = state.products.find((p) => !lines.some((l) => l.productId === p.id)) || state.products[0];
    if (!nextProd) return;
    setLines((prev) => [...prev, { productId: nextProd.id, quantity: 1, unitPrice: nextProd.purchasePrice }]);
  };

  const updateLine = (idx: number, patch: Partial<LineDraft>) => {
    setLines((prev) =>
      prev.map((l, i) => {
        if (i !== idx) return l;
        const updated = { ...l, ...patch };
        if (patch.productId) {
          const prod = state.products.find((p) => p.id === patch.productId);
          if (prod) updated.unitPrice = prod.purchasePrice;
        }
        return updated;
      })
    );
  };

  const handleInvoiceUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 1.5 * 1024 * 1024) {
      setFormError('Bill image/PDF must be under 1.5 MB for local device storage.');
      return;
    }
    setInvoiceFileName(file.name);
    const reader = new FileReader();
    reader.onload = () => setInvoiceDataUrl(String(reader.result || ''));
    reader.readAsDataURL(file);
  };

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    const effectivePaid = paymentMethod === 'Credit' ? amountPaid : amountPaid === 0 ? finalCost : amountPaid;
    const res = createPurchase({
      source,
      supplierId,
      purchaseDate,
      items: lines,
      deliveryCharges,
      transportationCharges,
      additionalExpenses,
      discount,
      amountPaid: effectivePaid,
      paymentMethod,
      status: orderStatus,
      invoiceFileName,
      invoiceDataUrl,
      notes,
    });
    if (!res.ok) {
      setFormError(res.error || 'Could not save purchase');
      return;
    }
    setShowForm(false);
  };

  return (
    <div className="space-y-4 animate-fade-in-up">
      {/* Header Summary */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-extrabold text-slate-900">Purchase Management</h2>
          <p className="text-xs text-slate-500">Track Amazon, Flipkart, wholesale & local orders</p>
        </div>
        <Button onClick={openNewForm} size="md">
          <Plus className="w-4 h-4" /> New Purchase
        </Button>
      </div>

      <div className="grid grid-cols-3 gap-2.5">
        <div className="card-surface p-3">
          <div className="text-[11px] font-semibold text-slate-500">Confirmed Spend</div>
          <div className="text-sm sm:text-base font-extrabold text-[#0F2A4A] tabular-nums mt-0.5">
            {formatINR(totals.totalSpend)}
          </div>
          <div className="text-[10px] text-slate-400">{totals.count} orders</div>
        </div>
        <div className="card-surface p-3">
          <div className="text-[11px] font-semibold text-slate-500">Amount Paid</div>
          <div className="text-sm sm:text-base font-extrabold text-emerald-700 tabular-nums mt-0.5">
            {formatINR(totals.totalPaid)}
          </div>
        </div>
        <div className="card-surface p-3">
          <div className="text-[11px] font-semibold text-slate-500">Supplier Pending</div>
          <div className="text-sm sm:text-base font-extrabold text-red-600 tabular-nums mt-0.5">
            {formatINR(totals.totalPending)}
          </div>
        </div>
      </div>

      {/* Filters */}
      <div className="space-y-2.5">
        <div className="flex flex-col sm:flex-row gap-2">
          <SearchBar value={search} onChange={setSearch} placeholder="Search ID, supplier, product..." />
          <div className="grid grid-cols-2 gap-2 sm:w-80">
            <select
              value={sourceFilter}
              onChange={(e) => setSourceFilter(e.target.value)}
              className="h-11 rounded-xl border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-700"
            >
              <option value="ALL">All Sources</option>
              {PURCHASE_SOURCES.map((s) => (
                <option key={s} value={s}>{s}</option>
              ))}
            </select>
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="h-11 rounded-xl border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-700"
            >
              <option value="ALL">All Status</option>
              <option value="Confirmed">Confirmed</option>
              <option value="Pending">Pending</option>
              <option value="Unpaid">Unpaid</option>
              <option value="Partial">Partial</option>
              <option value="Paid">Paid</option>
              <option value="Returned">Returned</option>
              <option value="Cancelled">Cancelled</option>
            </select>
          </div>
        </div>
        <DateFilterBar range={dateRange} onChange={setDateRange} />
      </div>

      {/* Purchase List */}
      {filtered.length === 0 ? (
        <EmptyState
          icon={<ShoppingCart className="w-6 h-6" />}
          title="No purchases found"
          description="Try clearing filters or record a new multi-product purchase order."
          action={<Button onClick={openNewForm}><Plus className="w-4 h-4" /> Add First Purchase</Button>}
        />
      ) : (
        <div className="space-y-2.5">
          {filtered.map((p) => (
            <div
              key={p.id}
              onClick={() => {
                setViewing(p);
                setEditNotes(p.notes || '');
              }}
              className="card-surface p-3.5 hover:border-[#0F2A4A]/30 transition-all cursor-pointer"
            >
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0 flex-1">
                  <div className="flex items-center flex-wrap gap-1.5 mb-1">
                    <span className="text-xs font-extrabold text-[#0F2A4A]">{p.id}</span>
                    <Badge tone={SOURCE_TONE[p.source]}>{p.source}</Badge>
                    {p.status !== 'Confirmed' && (
                      <Badge tone={p.status === 'Pending' ? 'amber' : 'red'}>{p.status}</Badge>
                    )}
                  </div>
                  <div className="text-sm font-bold text-slate-900 truncate">{p.supplierName}</div>
                  <div className="text-[11px] text-slate-500 mt-0.5">
                    {formatDateDDMMYYYY(p.purchaseDate)} • {p.items.length} item(s) • {p.paymentMethod}
                  </div>
                </div>
                <div className="text-right shrink-0 space-y-1">
                  <div className="text-sm font-extrabold text-slate-900 tabular-nums">
                    {formatINR(p.finalCost)}
                  </div>
                  <PaymentStatusBadge status={p.paymentStatus} />
                  {p.pendingAmount > 0 && p.status === 'Confirmed' && (
                    <div className="text-[10.5px] font-bold text-red-600 tabular-nums">
                      Due: {formatINR(p.pendingAmount)}
                    </div>
                  )}
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* New Purchase Form Modal */}
      <ModalSheet
        open={showForm}
        onClose={() => setShowForm(false)}
        title="New Purchase Order"
        subtitle="Multi-product entry with automatic stock & weighted average cost update"
        maxWidthClass="sm:max-w-2xl"
      >
        <form onSubmit={handleSave} className="space-y-4">
          {formError && <ErrorBanner message={formError} onDismiss={() => setFormError(null)} />}

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <SelectField
              label="Purchase Source *"
              value={source}
              onChange={(e) => setSource(e.target.value as PurchaseSource)}
            >
              {PURCHASE_SOURCES.map((s) => (
                <option key={s} value={s}>{s}</option>
              ))}
            </SelectField>

            <SelectField
              label="Supplier *"
              value={supplierId}
              onChange={(e) => setSupplierId(e.target.value)}
            >
              {state.suppliers.length === 0 && <option value="">Add supplier first</option>}
              {state.suppliers.map((s) => (
                <option key={s.id} value={s.id}>{s.name}</option>
              ))}
            </SelectField>

            <InputField
              label="Purchase Date *"
              type="date"
              value={purchaseDate}
              onChange={(e) => setPurchaseDate(e.target.value)}
            />
          </div>

          {/* Multi-product items */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <label className="text-xs font-bold text-slate-800">Products in Order *</label>
              <button
                type="button"
                onClick={addLine}
                className="text-xs font-bold text-[#0F2A4A] inline-flex items-center gap-1 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" /> Add Another Product
              </button>
            </div>

            {lines.map((line, idx) => (
              <div key={idx} className="rounded-xl border border-slate-200 bg-slate-50 p-3 space-y-2">
                <div className="flex items-start gap-2">
                  <select
                    value={line.productId}
                    onChange={(e) => updateLine(idx, { productId: e.target.value })}
                    className="flex-1 h-10 rounded-lg border border-slate-200 bg-white px-2.5 text-xs font-semibold"
                  >
                    {state.products.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name} (Stock: {p.stockQty})
                      </option>
                    ))}
                  </select>
                  {lines.length > 1 && (
                    <button
                      type="button"
                      onClick={() => setLines((prev) => prev.filter((_, i) => i !== idx))}
                      className="p-2 text-red-500 hover:bg-red-50 rounded-lg cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  )}
                </div>
                <div className="grid grid-cols-3 gap-2">
                  <div>
                    <label className="text-[10px] font-semibold text-slate-500">Quantity</label>
                    <input
                      type="number"
                      min="1"
                      step="1"
                      value={line.quantity}
                      onChange={(e) => updateLine(idx, { quantity: Number(e.target.value) })}
                      className="w-full h-9 rounded-lg border border-slate-200 bg-white px-2 text-xs font-bold"
                    />
                  </div>
                  <div>
                    <label className="text-[10px] font-semibold text-slate-500">Unit Price (₹)</label>
                    <input
                      type="number"
                      min="0"
                      step="0.01"
                      value={line.unitPrice}
                      onChange={(e) => updateLine(idx, { unitPrice: Number(e.target.value) })}
                      className="w-full h-9 rounded-lg border border-slate-200 bg-white px-2 text-xs font-bold"
                    />
                  </div>
                  <div>
                    <label className="text-[10px] font-semibold text-slate-500">Subtotal</label>
                    <div className="h-9 rounded-lg bg-white border border-slate-200 px-2 flex items-center text-xs font-extrabold text-[#0F2A4A] tabular-nums">
                      {formatINR(line.quantity * line.unitPrice)}
                    </div>
                  </div>
                </div>
              </div>
            ))}
          </div>

          {/* Extra costs & discount */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
            <InputField
              label="Delivery (₹)"
              type="number"
              min="0"
              value={deliveryCharges}
              onChange={(e) => setDeliveryCharges(Number(e.target.value))}
            />
            <InputField
              label="Transport (₹)"
              type="number"
              min="0"
              value={transportationCharges}
              onChange={(e) => setTransportationCharges(Number(e.target.value))}
            />
            <InputField
              label="Other Exp. (₹)"
              type="number"
              min="0"
              value={additionalExpenses}
              onChange={(e) => setAdditionalExpenses(Number(e.target.value))}
            />
            <InputField
              label="Discount (₹)"
              type="number"
              min="0"
              value={discount}
              onChange={(e) => setDiscount(Number(e.target.value))}
            />
          </div>

          {/* Cost Summary Box */}
          <div className="rounded-2xl bg-[#F2F6FB] border border-[#C9DAEC] p-3.5 space-y-1.5 text-xs">
            <div className="flex justify-between">
              <span className="text-slate-600">Products Subtotal</span>
              <span className="font-bold tabular-nums">{formatINR(subtotal, true)}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-600">Allocated Delivery / Transport / Exp</span>
              <span className="font-bold tabular-nums">
                {formatINR(deliveryCharges + transportationCharges + additionalExpenses, true)}
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-600">Discount</span>
              <span className="font-bold text-emerald-700 tabular-nums">-{formatINR(discount, true)}</span>
            </div>
            <div className="flex justify-between pt-1.5 border-t border-[#C9DAEC] text-sm font-extrabold text-[#0F2A4A]">
              <span>Final Purchase Cost</span>
              <span className="tabular-nums">{formatINR(finalCost, true)}</span>
            </div>
          </div>

          {/* Payment & Status */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <SelectField
              label="Payment Method"
              value={paymentMethod}
              onChange={(e) => {
                const m = e.target.value as PaymentMethod;
                setPaymentMethod(m);
                if (m === 'Credit') setAmountPaid(0);
              }}
            >
              {PAYMENT_METHODS.map((m) => (
                <option key={m} value={m}>{m}</option>
              ))}
            </SelectField>
            <InputField
              label="Amount Paid Now (₹)"
              type="number"
              min="0"
              max={finalCost}
              value={amountPaid}
              onChange={(e) => setAmountPaid(Number(e.target.value))}
              hint={paymentMethod !== 'Credit' ? 'Leave 0 to mark full paid' : 'Enter partial advance if any'}
            />
            <SelectField
              label="Order Status"
              value={orderStatus}
              onChange={(e) => setOrderStatus(e.target.value as 'Confirmed' | 'Pending')}
            >
              <option value="Confirmed">Confirmed (Add to Stock)</option>
              <option value="Pending">Pending (Wait for Delivery)</option>
            </SelectField>
          </div>

          {/* Invoice Upload */}
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Invoice / Bill Attachment (Optional)</label>
            <label className="flex items-center justify-center gap-2 h-11 rounded-xl border-2 border-dashed border-slate-300 bg-slate-50 text-xs font-semibold text-slate-600 cursor-pointer hover:bg-slate-100">
              <Upload className="w-4 h-4" />
              <span>{invoiceFileName || 'Upload bill image or PDF (max 1.5 MB)'}</span>
              <input type="file" accept="image/*,.pdf" onChange={handleInvoiceUpload} className="hidden" />
            </label>
          </div>

          <TextAreaField
            label="Notes"
            rows={2}
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="Order reference ID, tracking note, courier details..."
          />

          <div className="flex gap-2.5 pt-2">
            <Button type="button" variant="secondary" fullWidth onClick={() => setShowForm(false)}>
              Cancel
            </Button>
            <Button type="submit" fullWidth>
              Save Purchase
            </Button>
          </div>
        </form>
      </ModalSheet>

      {/* Purchase Detail Modal */}
      <ModalSheet
        open={Boolean(viewing)}
        onClose={() => setViewing(null)}
        title={viewing ? `Purchase ${viewing.id}` : ''}
        subtitle={viewing ? `${viewing.supplierName} • ${viewing.source}` : ''}
        maxWidthClass="sm:max-w-xl"
      >
        {viewing && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center gap-2">
              <Badge tone={SOURCE_TONE[viewing.source]}>{viewing.source}</Badge>
              <PaymentStatusBadge status={viewing.paymentStatus} />
              <Badge tone={viewing.status === 'Confirmed' ? 'green' : viewing.status === 'Pending' ? 'amber' : 'red'}>
                {viewing.status}
              </Badge>
              <span className="text-xs text-slate-500 ml-auto">{formatDateDDMMYYYY(viewing.purchaseDate)}</span>
            </div>

            <div className="rounded-xl border border-slate-200 overflow-hidden">
              <div className="bg-slate-50 px-3 py-2 text-[11px] font-bold text-slate-600 uppercase">
                Order Items
              </div>
              <div className="divide-y divide-slate-100">
                {viewing.items.map((item) => (
                  <div key={item.id} className="px-3 py-2.5 flex items-center justify-between gap-2 text-xs">
                    <div className="min-w-0">
                      <div className="font-bold text-slate-900 truncate">{item.productName}</div>
                      <div className="text-[11px] text-slate-500">
                        {item.quantity} × {formatINR(item.unitPrice)} (Landed: {formatINR(item.effectiveUnitCost, true)}/u)
                      </div>
                    </div>
                    <span className="font-extrabold tabular-nums shrink-0">{formatINR(item.lineSubtotal)}</span>
                  </div>
                ))}
              </div>
            </div>

            <div className="rounded-xl bg-slate-50 p-3 space-y-1 text-xs">
              <div className="flex justify-between"><span>Subtotal</span><span className="font-bold">{formatINR(viewing.subtotal, true)}</span></div>
              <div className="flex justify-between"><span>Delivery + Transport + Extra</span><span className="font-bold">{formatINR(viewing.deliveryCharges + viewing.transportationCharges + viewing.additionalExpenses, true)}</span></div>
              <div className="flex justify-between"><span>Discount</span><span className="font-bold text-emerald-700">-{formatINR(viewing.discount, true)}</span></div>
              <div className="flex justify-between pt-1.5 border-t border-slate-200 text-sm font-extrabold text-[#0F2A4A]">
                <span>Final Cost</span><span>{formatINR(viewing.finalCost, true)}</span>
              </div>
              <div className="flex justify-between text-emerald-700 font-semibold"><span>Paid ({viewing.paymentMethod})</span><span>{formatINR(viewing.amountPaid, true)}</span></div>
              <div className="flex justify-between text-red-600 font-bold"><span>Pending</span><span>{formatINR(viewing.pendingAmount, true)}</span></div>
            </div>

            {viewing.invoiceFileName && (
              <div className="flex items-center gap-2 text-xs bg-sky-50 border border-sky-200 rounded-xl p-2.5 text-sky-900">
                <FileText className="w-4 h-4 shrink-0" />
                <span className="truncate flex-1">{viewing.invoiceFileName}</span>
                {viewing.invoiceDataUrl && (
                  <a href={viewing.invoiceDataUrl} download={viewing.invoiceFileName} className="font-bold underline">
                    Download
                  </a>
                )}
              </div>
            )}

            <div className="space-y-2">
              <TextAreaField
                label="Edit Notes"
                rows={2}
                value={editNotes}
                onChange={(e) => setEditNotes(e.target.value)}
              />
              <Button
                size="sm"
                variant="outline"
                onClick={() => {
                  updatePurchaseDetails(viewing.id, { notes: editNotes });
                  setViewing({ ...viewing, notes: editNotes });
                }}
              >
                Save Note Changes
              </Button>
            </div>

            <div className="flex flex-wrap gap-2 pt-2 border-t border-slate-100">
              {viewing.status === 'Pending' && (
                <Button
                  variant="success"
                  fullWidth
                  onClick={() => {
                    confirmPendingPurchase(viewing.id);
                    setViewing(null);
                  }}
                >
                  <CheckCircle2 className="w-4 h-4" /> Confirm & Add to Stock
                </Button>
              )}
              {viewing.status === 'Confirmed' && (
                <>
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => {
                      setCancelReason('');
                      setCancelTarget({ purchase: viewing, mode: 'Returned' });
                    }}
                  >
                    <RotateCcw className="w-3.5 h-3.5" /> Mark Returned
                  </Button>
                  <Button
                    variant="danger"
                    size="sm"
                    onClick={() => {
                      setCancelReason('');
                      setCancelTarget({ purchase: viewing, mode: 'Cancelled' });
                    }}
                  >
                    <XCircle className="w-3.5 h-3.5" /> Cancel Purchase
                  </Button>
                </>
              )}
            </div>
          </div>
        )}
      </ModalSheet>

      {/* Cancel/Return Reason Dialog */}
      <ModalSheet
        open={Boolean(cancelTarget)}
        onClose={() => setCancelTarget(null)}
        title={cancelTarget ? `${cancelTarget.mode === 'Returned' ? 'Return' : 'Cancel'} ${cancelTarget.purchase.id}` : ''}
        subtitle="Stock quantities will be safely reversed"
        maxWidthClass="sm:max-w-sm"
      >
        <div className="space-y-4">
          <TextAreaField
            label="Reason *"
            rows={3}
            value={cancelReason}
            onChange={(e) => setCancelReason(e.target.value)}
            placeholder="e.g., Damaged items received, order cancelled on Amazon..."
          />
          <div className="flex gap-2">
            <Button variant="secondary" fullWidth onClick={() => setCancelTarget(null)}>
              Back
            </Button>
            <Button
              variant="danger"
              fullWidth
              onClick={() => {
                if (!cancelTarget) return;
                const res = cancelOrReturnPurchase(
                  cancelTarget.purchase.id,
                  cancelTarget.mode,
                  cancelReason || 'Manual reversal'
                );
                if (res.ok) {
                  setCancelTarget(null);
                  setViewing(null);
                }
              }}
            >
              Confirm {cancelTarget?.mode}
            </Button>
          </div>
        </div>
      </ModalSheet>
    </div>
  );
};
