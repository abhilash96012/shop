import React, { useMemo, useState } from 'react';
import {
  Download,
  FileText,
  Plus,
  Printer,
  RotateCcw,
  ShoppingBag,
  Trash2,
  XCircle,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { PAYMENT_METHODS } from '../data/seedData';
import type { DateRange, PaymentMethod, Sale } from '../types/models';
import { exportInvoicePDF } from '../utils/export';
import {
  daysAgoISO,
  formatDateDDMMYYYY,
  formatINR,
  getDateRangeFromPreset,
  isDateInRange,
  isOverdue,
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

interface SaleDraftItem {
  productId: string;
  quantity: number;
  sellingPrice: number;
  discount: number;
}

export const SalesView: React.FC = () => {
  const { state, hasPermission, createSale, cancelOrReturnSale } = useApp();
  const [search, setSearch] = useState('');
  const [paymentFilter, setPaymentFilter] = useState('ALL');
  const [areaFilter, setAreaFilter] = useState('ALL');
  const [dateRange, setDateRange] = useState<DateRange>(() => getDateRangeFromPreset('all'));

  const [showForm, setShowForm] = useState(false);
  const [viewingInvoice, setViewingInvoice] = useState<Sale | null>(null);
  const [cancelTarget, setCancelTarget] = useState<{ sale: Sale; mode: 'Cancelled' | 'Returned' } | null>(null);
  const [cancelReason, setCancelReason] = useState('');

  // Sale form state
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
    return <AccessDeniedView moduleName="Sales & Billing" />;
  }

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return state.sales
      .filter((s) => {
        if (!isDateInRange(s.saleDate, dateRange)) return false;
        if (paymentFilter !== 'ALL' && s.paymentStatus !== paymentFilter && s.paymentMethod !== paymentFilter && s.status !== paymentFilter) return false;
        if (areaFilter !== 'ALL' && s.areaId !== areaFilter) return false;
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
  }, [state.sales, search, paymentFilter, areaFilter, dateRange]);

  const summary = useMemo(() => {
    const completed = filtered.filter((s) => s.status === 'Completed');
    return {
      totalSales: roundCurrency(completed.reduce((a, s) => a + s.finalTotal, 0)),
      totalReceived: roundCurrency(completed.reduce((a, s) => a + s.amountReceived, 0)),
      totalPending: roundCurrency(completed.reduce((a, s) => a + s.pendingAmount, 0)),
      count: completed.length,
    };
  }, [filtered]);

  const subtotal = roundCurrency(
    lines.reduce((a, l) => a + Math.max(0, l.quantity * l.sellingPrice - l.discount), 0)
  );
  const finalTotal = roundCurrency(Math.max(0, subtotal - billDiscount));

  const openNewSale = () => {
    setFormError(null);
    const firstProd = state.products.find((p) => p.stockQty > 0) || state.products[0];
    setCustomerId(state.customers[0]?.id || '');
    setSaleDate(toISODate());
    setDueDate(daysAgoISO(-(state.settings.defaultPaymentTermsDays || 7)));
    setLines(
      firstProd
        ? [{ productId: firstProd.id, quantity: 1, sellingPrice: firstProd.sellingPrice, discount: 0 }]
        : []
    );
    setBillDiscount(0);
    setPaymentMethod('UPI');
    setAmountReceived(firstProd ? firstProd.sellingPrice : 0);
    setNotes('');
    setShowForm(true);
  };

  const addLine = () => {
    const nextProd = state.products.find((p) => p.stockQty > 0 && !lines.some((l) => l.productId === p.id)) || state.products[0];
    if (!nextProd) return;
    setLines((prev) => [
      ...prev,
      { productId: nextProd.id, quantity: 1, sellingPrice: nextProd.sellingPrice, discount: 0 },
    ]);
  };

  const updateLine = (idx: number, patch: Partial<SaleDraftItem>) => {
    setLines((prev) =>
      prev.map((l, i) => {
        if (i !== idx) return l;
        const next = { ...l, ...patch };
        if (patch.productId) {
          const prod = state.products.find((p) => p.id === patch.productId);
          if (prod) next.sellingPrice = prod.sellingPrice;
        }
        return next;
      })
    );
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
      setFormError(res.error || 'Could not create sale.');
      return;
    }
    setShowForm(false);
  };

  const invoiceCustomer = viewingInvoice
    ? state.customers.find((c) => c.id === viewingInvoice.customerId)
    : undefined;

  return (
    <div className="space-y-4 animate-fade-in-up">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-extrabold text-slate-900">Sales & Invoices</h2>
          <p className="text-xs text-slate-500">Multi-product billing, partial/credit tracking & PDF invoices</p>
        </div>
        <Button variant="success" onClick={openNewSale}>
          <Plus className="w-4 h-4" /> New Sale
        </Button>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-3 gap-2.5">
        <div className="card-surface p-3">
          <div className="text-[11px] font-semibold text-slate-500">Net Sales</div>
          <div className="text-sm sm:text-base font-extrabold text-[#0F2A4A] tabular-nums mt-0.5">
            {formatINR(summary.totalSales)}
          </div>
          <div className="text-[10px] text-slate-400">{summary.count} bills</div>
        </div>
        <div className="card-surface p-3">
          <div className="text-[11px] font-semibold text-slate-500">Cash Received</div>
          <div className="text-sm sm:text-base font-extrabold text-emerald-700 tabular-nums mt-0.5">
            {formatINR(summary.totalReceived)}
          </div>
        </div>
        <div className="card-surface p-3">
          <div className="text-[11px] font-semibold text-slate-500">Customer Due</div>
          <div className="text-sm sm:text-base font-extrabold text-red-600 tabular-nums mt-0.5">
            {formatINR(summary.totalPending)}
          </div>
        </div>
      </div>

      {/* Filters */}
      <div className="space-y-2.5">
        <div className="flex flex-col sm:flex-row gap-2">
          <SearchBar value={search} onChange={setSearch} placeholder="Search invoice ID, customer, area, product..." />
          <div className="grid grid-cols-2 gap-2 sm:w-80">
            <select
              value={areaFilter}
              onChange={(e) => setAreaFilter(e.target.value)}
              className="h-11 rounded-xl border border-slate-200 bg-white px-2.5 text-xs font-semibold"
            >
              <option value="ALL">All Areas</option>
              {state.areas.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
            </select>
            <select
              value={paymentFilter}
              onChange={(e) => setPaymentFilter(e.target.value)}
              className="h-11 rounded-xl border border-slate-200 bg-white px-2.5 text-xs font-semibold"
            >
              <option value="ALL">All Status</option>
              <option value="Paid">Paid</option>
              <option value="Partial">Partial</option>
              <option value="Unpaid">Unpaid</option>
              <option value="Credit">Credit</option>
              <option value="UPI">UPI</option>
              <option value="Cash">Cash</option>
              <option value="Returned">Returned</option>
              <option value="Cancelled">Cancelled</option>
            </select>
          </div>
        </div>
        <DateFilterBar range={dateRange} onChange={setDateRange} />
      </div>

      {/* Sales List */}
      {filtered.length === 0 ? (
        <EmptyState
          icon={<ShoppingBag className="w-6 h-6" />}
          title="No sales found"
          description="Create your first invoice to automatically deduct stock and track customer payments."
          action={<Button variant="success" onClick={openNewSale}><Plus className="w-4 h-4" /> Create Sale</Button>}
        />
      ) : (
        <div className="space-y-2.5">
          {filtered.map((s) => {
            const overdue = s.status === 'Completed' && isOverdue(s.dueDate, s.pendingAmount);
            return (
              <div
                key={s.id}
                onClick={() => setViewingInvoice(s)}
                className="card-surface p-3.5 hover:border-[#0F2A4A]/30 transition-all cursor-pointer"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center flex-wrap gap-1.5 mb-1">
                      <span className="text-xs font-extrabold text-[#0F2A4A]">{s.id}</span>
                      <Badge tone="navy">{s.areaName}</Badge>
                      {s.status !== 'Completed' && <Badge tone="red">{s.status}</Badge>}
                      {overdue && <Badge tone="red">Overdue</Badge>}
                    </div>
                    <div className="text-sm font-bold text-slate-900 truncate">{s.customerName}</div>
                    <div className="text-[11px] text-slate-500 mt-0.5">
                      {formatDateDDMMYYYY(s.saleDate)} • {s.items.length} item(s) • {s.paymentMethod}
                    </div>
                  </div>
                  <div className="text-right shrink-0 space-y-1">
                    <div className="text-sm font-extrabold text-slate-900 tabular-nums">
                      {formatINR(s.finalTotal)}
                    </div>
                    <PaymentStatusBadge status={s.paymentStatus} />
                    {s.pendingAmount > 0 && s.status === 'Completed' && (
                      <div className="text-[10.5px] font-bold text-red-600 tabular-nums">
                        Bal: {formatINR(s.pendingAmount)}
                      </div>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* New Sale Form Modal */}
      <ModalSheet
        open={showForm}
        onClose={() => setShowForm(false)}
        title="Create New Sale Invoice"
        subtitle="Automatically deducts stock and calculates exact balance"
        maxWidthClass="sm:max-w-2xl"
      >
        <form onSubmit={handleSaveSale} className="space-y-4">
          {formError && <ErrorBanner message={formError} onDismiss={() => setFormError(null)} />}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <SelectField label="Customer *" value={customerId} onChange={(e) => setCustomerId(e.target.value)}>
              {state.customers.map((c) => {
                const area = state.areas.find((a) => a.id === c.areaId);
                return (
                  <option key={c.id} value={c.id}>
                    {c.name} ({area?.name || c.city})
                  </option>
                );
              })}
            </SelectField>
            <InputField label="Sale Date *" type="date" value={saleDate} onChange={(e) => setSaleDate(e.target.value)} />
          </div>

          {/* Line Items */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <label className="text-xs font-bold text-slate-800">Products *</label>
              <button
                type="button"
                onClick={addLine}
                className="text-xs font-bold text-[#0F2A4A] inline-flex items-center gap-1 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" /> Add Product
              </button>
            </div>
            {lines.map((line, idx) => {
              const prod = state.products.find((p) => p.id === line.productId);
              const lineTotal = Math.max(0, line.quantity * line.sellingPrice - line.discount);
              return (
                <div key={idx} className="rounded-xl border border-slate-200 bg-slate-50 p-3 space-y-2">
                  <div className="flex items-center gap-2">
                    <select
                      value={line.productId}
                      onChange={(e) => updateLine(idx, { productId: e.target.value })}
                      className="flex-1 h-10 rounded-lg border border-slate-200 bg-white px-2.5 text-xs font-semibold"
                    >
                      {state.products.map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.name} (Avail: {p.stockQty} {p.unit})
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
                  <div className="grid grid-cols-4 gap-2">
                    <div>
                      <label className="text-[10px] font-semibold text-slate-500">Qty</label>
                      <input
                        type="number"
                        min="1"
                        value={line.quantity}
                        onChange={(e) => updateLine(idx, { quantity: Number(e.target.value) })}
                        className="w-full h-9 rounded-lg border border-slate-200 bg-white px-2 text-xs font-bold"
                      />
                    </div>
                    <div>
                      <label className="text-[10px] font-semibold text-slate-500">Rate (₹)</label>
                      <input
                        type="number"
                        min="0"
                        value={line.sellingPrice}
                        onChange={(e) => updateLine(idx, { sellingPrice: Number(e.target.value) })}
                        className="w-full h-9 rounded-lg border border-slate-200 bg-white px-2 text-xs font-bold"
                      />
                    </div>
                    <div>
                      <label className="text-[10px] font-semibold text-slate-500">Disc (₹)</label>
                      <input
                        type="number"
                        min="0"
                        value={line.discount}
                        onChange={(e) => updateLine(idx, { discount: Number(e.target.value) })}
                        className="w-full h-9 rounded-lg border border-slate-200 bg-white px-2 text-xs font-bold"
                      />
                    </div>
                    <div>
                      <label className="text-[10px] font-semibold text-slate-500">Total</label>
                      <div className="h-9 rounded-lg bg-white border border-slate-200 px-2 flex items-center text-xs font-extrabold text-[#0F2A4A] tabular-nums">
                        {formatINR(lineTotal)}
                      </div>
                    </div>
                  </div>
                  {prod && prod.stockQty < line.quantity && !state.settings.allowNegativeStock && (
                    <p className="text-[11px] font-semibold text-red-600">
                      Only {prod.stockQty} {prod.unit} available in stock!
                    </p>
                  )}
                </div>
              );
            })}
          </div>

          <div className="grid grid-cols-2 gap-3">
            <InputField
              label="Bill Discount (₹)"
              type="number"
              min="0"
              value={billDiscount}
              onChange={(e) => setBillDiscount(Number(e.target.value))}
            />
            <SelectField
              label="Payment Method"
              value={paymentMethod}
              onChange={(e) => {
                const m = e.target.value as PaymentMethod;
                setPaymentMethod(m);
                if (m === 'Credit') setAmountReceived(0);
                else setAmountReceived(finalTotal);
              }}
            >
              {PAYMENT_METHODS.map((m) => <option key={m} value={m}>{m}</option>)}
            </SelectField>
          </div>

          <div className="rounded-2xl bg-[#F2F6FB] border border-[#C9DAEC] p-3.5 space-y-1.5 text-xs">
            <div className="flex justify-between"><span>Subtotal</span><span className="font-bold tabular-nums">{formatINR(subtotal, true)}</span></div>
            <div className="flex justify-between"><span>Bill Discount</span><span className="font-bold text-emerald-700 tabular-nums">-{formatINR(billDiscount, true)}</span></div>
            <div className="flex justify-between pt-1.5 border-t border-[#C9DAEC] text-sm font-extrabold text-[#0F2A4A]">
              <span>Final Total</span><span className="tabular-nums">{formatINR(finalTotal, true)}</span>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <InputField
                label="Amount Received Now (₹)"
                type="number"
                min="0"
                max={finalTotal}
                value={amountReceived}
                onChange={(e) => setAmountReceived(Number(e.target.value))}
                hint={`Pending balance: ${formatINR(Math.max(0, finalTotal - amountReceived), true)}`}
              />
              <button
                type="button"
                onClick={() => setAmountReceived(finalTotal)}
                className="text-[11px] font-bold text-emerald-700 mt-1 cursor-pointer"
              >
                Fill Full Amount ({formatINR(finalTotal)})
              </button>
            </div>
            {finalTotal - amountReceived > 0 && (
              <InputField
                label="Payment Due Date"
                type="date"
                value={dueDate}
                onChange={(e) => setDueDate(e.target.value)}
              />
            )}
          </div>

          <TextAreaField
            label="Notes"
            rows={2}
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="Delivery instruction, UPI ref no..."
          />

          <div className="flex gap-2.5 pt-2">
            <Button type="button" variant="secondary" fullWidth onClick={() => setShowForm(false)}>Cancel</Button>
            <Button type="submit" variant="success" fullWidth>Generate Invoice</Button>
          </div>
        </form>
      </ModalSheet>

      {/* Professional Invoice Preview Modal */}
      <ModalSheet
        open={Boolean(viewingInvoice)}
        onClose={() => setViewingInvoice(null)}
        title={viewingInvoice ? `Invoice ${viewingInvoice.id}` : ''}
        subtitle={viewingInvoice ? `${viewingInvoice.customerName} • ${viewingInvoice.areaName}` : ''}
        maxWidthClass="sm:max-w-xl"
      >
        {viewingInvoice && (
          <div className="space-y-4">
            <div className="rounded-2xl border border-slate-200 overflow-hidden bg-white print-only-full">
              {/* Invoice Header */}
              <div className="bg-[#0F2A4A] text-white p-4 flex justify-between gap-3">
                <div>
                  <h3 className="text-base font-extrabold">{state.businessProfile.shopName}</h3>
                  <p className="text-[11px] text-sky-200 mt-0.5">{state.businessProfile.address}, {state.businessProfile.city}</p>
                  <p className="text-[11px] text-sky-200">Ph: {state.businessProfile.mobile}</p>
                  {state.businessProfile.gstNumber && (
                    <p className="text-[10.5px] text-sky-200/80">GST: {state.businessProfile.gstNumber}</p>
                  )}
                </div>
                <div className="text-right shrink-0">
                  <div className="text-xs font-bold uppercase tracking-wider text-sky-200">Invoice</div>
                  <div className="text-sm font-extrabold">{viewingInvoice.id}</div>
                  <div className="text-[11px] text-sky-200 mt-0.5">{formatDateDDMMYYYY(viewingInvoice.saleDate)}</div>
                </div>
              </div>

              <div className="p-4 space-y-3 text-xs">
                <div className="flex justify-between gap-3 pb-3 border-b border-slate-100">
                  <div>
                    <div className="text-[10px] font-bold uppercase text-slate-400">Bill To</div>
                    <div className="text-sm font-bold text-slate-900">{viewingInvoice.customerName}</div>
                    <div className="text-slate-500">Area: {viewingInvoice.areaName}</div>
                    {invoiceCustomer?.mobile && <div className="text-slate-500">Ph: {invoiceCustomer.mobile}</div>}
                  </div>
                  <div className="text-right space-y-1">
                    <div className="text-[10px] font-bold uppercase text-slate-400">Payment</div>
                    <div><PaymentStatusBadge status={viewingInvoice.paymentStatus} /></div>
                    <div className="text-slate-600 font-semibold">{viewingInvoice.paymentMethod}</div>
                    {viewingInvoice.dueDate && (
                      <div className="text-[10.5px] text-slate-500">Due: {formatDateDDMMYYYY(viewingInvoice.dueDate)}</div>
                    )}
                  </div>
                </div>

                {/* Items Table */}
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-slate-200 text-[10.5px] uppercase text-slate-500">
                      <th className="py-1.5">Product</th>
                      <th className="py-1.5 text-center">Qty</th>
                      <th className="py-1.5 text-right">Rate</th>
                      <th className="py-1.5 text-right">Amount</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {viewingInvoice.items.map((item) => (
                      <tr key={item.id}>
                        <td className="py-2 pr-2">
                          <div className="font-semibold text-slate-900">{item.productName}</div>
                          {item.discount > 0 && (
                            <div className="text-[10px] text-emerald-700">Disc: {formatINR(item.discount)}</div>
                          )}
                        </td>
                        <td className="py-2 text-center tabular-nums">{item.quantity}</td>
                        <td className="py-2 text-right tabular-nums">{formatINR(item.sellingPrice)}</td>
                        <td className="py-2 text-right font-bold tabular-nums">{formatINR(item.lineTotal)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>

                {/* Summary */}
                <div className="pt-3 border-t border-slate-200 space-y-1">
                  <div className="flex justify-between"><span>Subtotal</span><span className="font-bold tabular-nums">{formatINR(viewingInvoice.subtotal, true)}</span></div>
                  {viewingInvoice.discount > 0 && (
                    <div className="flex justify-between text-emerald-700"><span>Discount</span><span className="font-bold tabular-nums">-{formatINR(viewingInvoice.discount, true)}</span></div>
                  )}
                  <div className="flex justify-between text-sm font-extrabold text-[#0F2A4A] pt-1">
                    <span>Grand Total</span><span className="tabular-nums">{formatINR(viewingInvoice.finalTotal, true)}</span>
                  </div>
                  <div className="flex justify-between text-emerald-700 font-semibold">
                    <span>Received</span><span className="tabular-nums">{formatINR(viewingInvoice.amountReceived, true)}</span>
                  </div>
                  <div className="flex justify-between text-red-600 font-bold">
                    <span>Balance Pending</span><span className="tabular-nums">{formatINR(viewingInvoice.pendingAmount, true)}</span>
                  </div>
                </div>

                {state.businessProfile.upiId && (
                  <div className="rounded-lg bg-slate-50 px-3 py-2 text-[11px] text-slate-600 flex items-center gap-2">
                    <FileText className="w-3.5 h-3.5 text-[#0F2A4A]" />
                    <span>Pay via UPI: <strong className="text-slate-900">{state.businessProfile.upiId}</strong></span>
                  </div>
                )}
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2.5 no-print">
              <Button
                variant="primary"
                onClick={() =>
                  exportInvoicePDF(
                    viewingInvoice,
                    state.businessProfile,
                    invoiceCustomer?.mobile,
                    invoiceCustomer?.address
                  )
                }
              >
                <Download className="w-4 h-4" /> Download PDF
              </Button>
              <Button variant="outline" onClick={() => window.print()}>
                <Printer className="w-4 h-4" /> Print Bill
              </Button>
            </div>

            {viewingInvoice.status === 'Completed' && (
              <div className="flex gap-2 pt-2 border-t border-slate-100 no-print">
                <Button
                  variant="outline"
                  size="sm"
                  fullWidth
                  onClick={() => {
                    setCancelReason('');
                    setCancelTarget({ sale: viewingInvoice, mode: 'Returned' });
                  }}
                >
                  <RotateCcw className="w-3.5 h-3.5" /> Return Sale
                </Button>
                <Button
                  variant="danger"
                  size="sm"
                  fullWidth
                  onClick={() => {
                    setCancelReason('');
                    setCancelTarget({ sale: viewingInvoice, mode: 'Cancelled' });
                  }}
                >
                  <XCircle className="w-3.5 h-3.5" /> Cancel Sale
                </Button>
              </div>
            )}
          </div>
        )}
      </ModalSheet>

      <ModalSheet
        open={Boolean(cancelTarget)}
        onClose={() => setCancelTarget(null)}
        title={cancelTarget ? `${cancelTarget.mode} ${cancelTarget.sale.id}` : ''}
        subtitle="Sold quantities will be restored back into inventory"
        maxWidthClass="sm:max-w-sm"
      >
        <div className="space-y-4">
          <TextAreaField
            label="Reason *"
            rows={3}
            value={cancelReason}
            onChange={(e) => setCancelReason(e.target.value)}
            placeholder="e.g., Customer returned items, wrong order..."
          />
          <div className="flex gap-2">
            <Button variant="secondary" fullWidth onClick={() => setCancelTarget(null)}>Back</Button>
            <Button
              variant="danger"
              fullWidth
              onClick={() => {
                if (!cancelTarget) return;
                const res = cancelOrReturnSale(
                  cancelTarget.sale.id,
                  cancelTarget.mode,
                  cancelReason || 'Manual reversal'
                );
                if (res.ok) {
                  setCancelTarget(null);
                  setViewingInvoice(null);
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
