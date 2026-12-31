import React, { useMemo, useState } from 'react';
import {
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Plus,
  Repeat,
  RotateCcw,
  ScanBarcode,
  ShoppingCart,
  Trash2,
  Upload,
  XCircle,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { BarcodeScannerModal } from '../components/BarcodeScannerModal';
import { compressImageToDataUrl } from '../utils/storageHealth';
import { PURCHASE_SOURCES } from '../data/seedData';
import type { DateRange, PaymentMethod, Purchase, PurchaseSource } from '../types/models';
import {
  formatDateDDMMYYYY,
  formatDateTime,
  formatINR,
  formatProductLabel,
  getDateRangeFromPreset,
  isDateInRange,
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

interface LineDraft {
  productId: string;
  quantity: number; // Always total pieces stored on the purchase
  unitPrice: number;
  entryMode?: 'pcs' | 'box';
  boxes?: number;
  pcsPerBox?: number;
}

export const PurchasesView: React.FC = () => {
  const {
    state,
    hasPermission,
    createPurchase,
    saveSupplier,
    confirmPendingPurchase,
    updatePurchaseDetails,
    cancelOrReturnPurchase,
    deletePurchase,
    restoreDeletedPurchase,
    permanentlyDeletePurchase,
    emptyPurchaseBin,
    recordPayment,
    showToast,
  } = useApp();
  const [showQuickSupplier, setShowQuickSupplier] = useState(false);
  const [quickSupName, setQuickSupName] = useState('');
  const [quickSupPhone, setQuickSupPhone] = useState('');
  const [quickSupError, setQuickSupError] = useState<string | null>(null);
  const [showScanner, setShowScanner] = useState(false);

  const [showBin, setShowBin] = useState(false);
  const [confirmEmptyBin, setConfirmEmptyBin] = useState(false);
  const [binError, setBinError] = useState<string | null>(null);
  const deletedPurchases = state.deletedPurchases || [];

  const [search, setSearch] = useState('');
  const [sourceFilter, setSourceFilter] = useState('ALL');
  const [dateRange, setDateRange] = useState<DateRange>(() => getDateRangeFromPreset('all'));

  const [showForm, setShowForm] = useState(false);
  const [showExtras, setShowExtras] = useState(false);
  const [viewing, setViewing] = useState<Purchase | null>(null);
  const [editNote, setEditNote] = useState('');
  const [cancelTarget, setCancelTarget] = useState<{ purchase: Purchase; mode: 'Cancelled' | 'Returned' } | null>(null);
  const [cancelReason, setCancelReason] = useState('');
  const [deleteTarget, setDeleteTarget] = useState<Purchase | null>(null);

  // Form state
  const [source, setSource] = useState<PurchaseSource>('Wholesale Market');
  const [supplierId, setSupplierId] = useState(state.suppliers[0]?.id || '');
  const [purchaseDate, setPurchaseDate] = useState(toISODate());
  const [lines, setLines] = useState<LineDraft[]>([]);
  const [deliveryCharges, setDeliveryCharges] = useState(0);
  const [discount, setDiscount] = useState(0);
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('Cash');
  const [amountPaid, setAmountPaid] = useState(0);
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
  }, [state.purchases, search, sourceFilter, dateRange]);

  const totals = useMemo(() => {
    const confirmed = filtered.filter((p) => p.status === 'Confirmed');
    return {
      spend: roundCurrency(confirmed.reduce((a, p) => a + p.finalCost, 0)),
      paid: roundCurrency(confirmed.reduce((a, p) => a + p.amountPaid, 0)),
      due: roundCurrency(confirmed.reduce((a, p) => a + p.pendingAmount, 0)),
    };
  }, [filtered]);

  const subtotal = roundCurrency(lines.reduce((a, l) => a + l.quantity * l.unitPrice, 0));
  const finalCost = roundCurrency(Math.max(0, subtotal + deliveryCharges - discount));

  const openNewForm = () => {
    setFormError(null);
    setShowExtras(false);
    const firstProd = state.products[0];
    setSource('Wholesale Market');
    setSupplierId(state.suppliers[0]?.id || '');
    setPurchaseDate(toISODate());
    setLines(firstProd ? [{ productId: firstProd.id, quantity: 10, unitPrice: firstProd.purchasePrice }] : []);
    setDeliveryCharges(0);
    setDiscount(0);
    setPaymentMethod('Credit');
    setAmountPaid(0);
    setInvoiceFileName('');
    setInvoiceDataUrl('');
    setNotes('');
    setShowForm(true);
  };

  /** Copy any previous purchase into the Add Purchase form so user can edit & re-order */
  const openRepeatPurchase = (p: Purchase) => {
    setFormError(null);
    setShowExtras(p.deliveryCharges > 0 || p.discount > 0);
    setSource(p.source);
    setSupplierId(p.supplierId);
    setPurchaseDate(toISODate());
    const validLines: LineDraft[] = p.items
      .filter((it) => state.products.some((prod) => prod.id === it.productId))
      .map((it) => {
        const prod = state.products.find((x) => x.id === it.productId);
        return {
          productId: it.productId,
          quantity: it.quantity,
          unitPrice: it.unitPrice,
          pcsPerBox: prod?.pcsPerBox,
        };
      });
    const skipped = p.items.length - validLines.length;
    setLines(validLines);
    setDeliveryCharges(p.deliveryCharges || 0);
    setDiscount(p.discount || 0);
    setPaymentMethod('Credit');
    setAmountPaid(0);
    setInvoiceFileName('');
    setInvoiceDataUrl('');
    setNotes(p.notes || '');
    setViewing(null);
    setShowForm(true);
    showToast(
      skipped > 0
        ? `Copied from ${p.id} (${skipped} deleted item skipped) — edit & save.`
        : `Copied from ${p.id} — edit quantities/prices and save.`,
      'info'
    );
  };

  const addLine = () => {
    const nextProd = state.products.find((p) => !lines.some((l) => l.productId === p.id)) || state.products[0];
    if (!nextProd) return;
    const next = [...lines, { productId: nextProd.id, quantity: 10, unitPrice: nextProd.purchasePrice }];
    setLines(next);
    if (paymentMethod !== 'Credit') {
      const sum = roundCurrency(Math.max(0, next.reduce((a, l) => a + l.quantity * l.unitPrice, 0) + deliveryCharges - discount));
      setAmountPaid(sum);
    }
  };

  const updateLine = (idx: number, patch: Partial<LineDraft>) => {
    const next = lines.map((l, i) => {
      if (i !== idx) return l;
      const u = { ...l, ...patch };
      if (patch.productId) {
        const prod = state.products.find((p) => p.id === patch.productId);
        if (prod) {
          u.unitPrice = prod.purchasePrice;
          if (prod.pcsPerBox && prod.pcsPerBox > 0) {
            u.pcsPerBox = prod.pcsPerBox;
            if (u.entryMode === 'box') {
              u.quantity = (u.boxes || 1) * prod.pcsPerBox;
            }
          }
        }
      }
      return u;
    });
    setLines(next);
    if (paymentMethod !== 'Credit') {
      const sum = roundCurrency(Math.max(0, next.reduce((a, l) => a + l.quantity * l.unitPrice, 0) + deliveryCharges - discount));
      setAmountPaid(sum);
    }
  };

  const handleInvoiceUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    // Auto-compress image bills so they take ~60-120 KB instead of clogging ~5 MB storage
    if (file.type.startsWith('image/')) {
      try {
        const compressed = await compressImageToDataUrl(file, 1000, 0.72);
        setInvoiceFileName(file.name);
        setInvoiceDataUrl(compressed);
        showToast('Bill photo compressed & attached!', 'success');
      } catch {
        showToast('Could not read that image file.', 'error');
      }
      return;
    }

    // Cap PDF / Excel / CSV attachments at 400 KB to protect localStorage & cloud sync
    const MAX_DOC_BYTES = 400 * 1024;
    if (file.size > MAX_DOC_BYTES) {
      showToast(
        `File too big (${Math.round(file.size / 1024)} KB). Keep PDF/Excel bills under 400 KB, or store in Google Drive and save a note.`,
        'error'
      );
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
    const res = createPurchase({
      source,
      supplierId,
      purchaseDate,
      items: lines,
      deliveryCharges,
      transportationCharges: 0,
      additionalExpenses: 0,
      discount,
      amountPaid: Math.min(amountPaid, finalCost),
      paymentMethod,
      status: 'Confirmed',
      invoiceFileName,
      invoiceDataUrl,
      notes,
    });
    if (!res.ok) {
      setFormError(res.error || 'Could not save purchase.');
      return;
    }
    setShowForm(false);
  };

  return (
    <div className="space-y-4 animate-fade-in-up">
      <div className="flex items-center justify-between gap-2">
        <div>
          <h2 className="text-lg font-extrabold text-slate-900">Purchases</h2>
          <p className="text-xs text-slate-500">Stock auto-adds when you save</p>
        </div>
        <div className="flex items-center gap-2">
          <Button variant="outline" size="sm" onClick={() => { setBinError(null); setShowBin(true); }}>
            <Trash2 className="w-3.5 h-3.5 text-slate-600" />
            Bin{deletedPurchases.length > 0 ? ` (${deletedPurchases.length})` : ''}
          </Button>
          <Button size="sm" onClick={openNewForm}>
            <Plus className="w-4 h-4" /> Add Buy
          </Button>
        </div>
      </div>

      <div className="grid grid-cols-3 gap-2.5">
        <div className="card-surface p-3">
          <div className="text-[11px] font-semibold text-slate-500">Bought</div>
          <div className="text-sm sm:text-base font-extrabold text-[#0F2A4A] tabular-nums mt-0.5">{formatINR(totals.spend)}</div>
        </div>
        <div className="card-surface p-3">
          <div className="text-[11px] font-semibold text-slate-500">Paid</div>
          <div className="text-sm sm:text-base font-extrabold text-emerald-700 tabular-nums mt-0.5">{formatINR(totals.paid)}</div>
        </div>
        <div className="card-surface p-3">
          <div className="text-[11px] font-semibold text-slate-500">To Pay</div>
          <div className="text-sm sm:text-base font-extrabold text-red-600 tabular-nums mt-0.5">{formatINR(totals.due)}</div>
        </div>
      </div>

      <div className="space-y-2">
        <div className="flex flex-col sm:flex-row gap-2">
          <SearchBar value={search} onChange={setSearch} placeholder="Search item, supplier or source..." />
          <select
            value={sourceFilter}
            onChange={(e) => setSourceFilter(e.target.value)}
            className="h-11 rounded-xl border border-slate-200 bg-white px-3 text-xs font-semibold sm:w-44"
          >
            <option value="ALL">All Places</option>
            {PURCHASE_SOURCES.map((s) => <option key={s} value={s}>{s}</option>)}
          </select>
        </div>
        <DateFilterBar range={dateRange} onChange={setDateRange} />
      </div>

      {filtered.length === 0 ? (
        <EmptyState
          icon={<ShoppingCart className="w-6 h-6" />}
          title="No purchases yet"
          description="Tap Add Buy to record new stock from Amazon, Flipkart, wholesale or local."
          action={<Button onClick={openNewForm}><Plus className="w-4 h-4" /> Add Buy</Button>}
        />
      ) : (
        <div className="space-y-2">
          {filtered.map((p) => (
            <div
              key={p.id}
              onClick={() => {
                setViewing(p);
                setEditNote(p.notes || '');
              }}
              className="card-surface p-3.5 hover:border-[#0F2A4A]/30 cursor-pointer flex items-center justify-between gap-3"
            >
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-1.5 flex-wrap">
                  <span className="text-sm font-bold text-slate-900 truncate">{p.supplierName}</span>
                  <Badge tone="navy">{p.source}</Badge>
                  {p.status !== 'Confirmed' && <Badge tone="red">{p.status}</Badge>}
                </div>
                <div className="text-[11px] text-slate-500 truncate mt-0.5">
                  {formatDateDDMMYYYY(p.purchaseDate)} • {p.items.map((i) => `${i.quantity}× ${shortProductLabel(i.productName)}`).join(', ')}
                </div>
                {p.notes && (
                  <div className="text-[10.5px] text-amber-800 bg-amber-50 border border-amber-100 rounded-md px-1.5 py-0.5 mt-1 inline-block max-w-full truncate">
                    Note: {p.notes}
                  </div>
                )}
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <div className="text-right space-y-0.5">
                  <div className="text-sm font-extrabold text-slate-900 tabular-nums">{formatINR(p.finalCost)}</div>
                  <PaymentStatusBadge status={p.paymentStatus} />
                </div>
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    setDeleteTarget(p);
                  }}
                  className="p-2 rounded-xl text-red-500 hover:bg-red-50 cursor-pointer"
                  aria-label={`Move purchase ${p.id} to bin`}
                  title="Move to bin"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* SIMPLE ADD PURCHASE MODAL */}
      <ModalSheet open={showForm} onClose={() => setShowForm(false)} title="Add Purchase" maxWidthClass="sm:max-w-lg">
        <form onSubmit={handleSave} className="space-y-4">
          {formError && <ErrorBanner message={formError} onDismiss={() => setFormError(null)} />}

          <div className="space-y-2">
            <div className="grid grid-cols-2 gap-3">
              <SelectField label="Bought From" value={source} onChange={(e) => setSource(e.target.value as PurchaseSource)}>
                {PURCHASE_SOURCES.map((s) => <option key={s} value={s}>{s}</option>)}
              </SelectField>
              <div className="flex items-end gap-1.5">
                <div className="flex-1 min-w-0">
                  <SelectField label="Supplier" value={supplierId} onChange={(e) => setSupplierId(e.target.value)}>
                    {state.suppliers.length === 0 && <option value="">Add supplier first</option>}
                    {state.suppliers.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
                  </SelectField>
                </div>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="h-11 px-2.5 shrink-0"
                  title="Quick add supplier"
                  onClick={() => {
                    setQuickSupError(null);
                    setShowQuickSupplier((v) => !v);
                  }}
                >
                  <Plus className="w-3.5 h-3.5" />
                </Button>
              </div>
            </div>

            {showQuickSupplier && (
              <div className="rounded-2xl border border-[#0F2A4A]/20 bg-[#F2F6FB] p-3 space-y-2">
                <div className="text-[11px] font-bold text-[#0F2A4A]">Quick Add Supplier</div>
                {quickSupError && <ErrorBanner message={quickSupError} onDismiss={() => setQuickSupError(null)} />}
                <div className="grid grid-cols-2 gap-2">
                  <input
                    type="text"
                    value={quickSupName}
                    onChange={(e) => setQuickSupName(e.target.value)}
                    placeholder="Supplier Name *"
                    className="h-9 rounded-lg border border-slate-200 bg-white px-2.5 text-xs font-semibold"
                  />
                  <input
                    type="tel"
                    value={quickSupPhone}
                    onChange={(e) => setQuickSupPhone(e.target.value)}
                    placeholder="Mobile (optional)"
                    className="h-9 rounded-lg border border-slate-200 bg-white px-2.5 text-xs font-semibold"
                  />
                </div>
                <div className="flex justify-end">
                  <Button
                    type="button"
                    size="sm"
                    variant="success"
                    onClick={() => {
                      const cleanName = quickSupName.trim();
                      if (!cleanName) {
                        setQuickSupError('Enter supplier name.');
                        return;
                      }
                      const res = saveSupplier({
                        name: cleanName,
                        contactNumber: quickSupPhone.trim(),
                        address: '',
                        city: '',
                        purchaseSource: source,
                        gstNumber: '',
                        notes: '',
                      });
                      if (!res.ok) {
                        setQuickSupError(res.error || 'Could not add supplier.');
                        return;
                      }
                      if (res.id) setSupplierId(res.id);
                      setQuickSupName('');
                      setQuickSupPhone('');
                      setShowQuickSupplier(false);
                    }}
                  >
                    Save & Select
                  </Button>
                </div>
              </div>
            )}
          </div>

          <div className="space-y-2">
            <div className="flex items-center justify-between gap-2">
              <label className="text-xs font-bold text-slate-800">Items Bought</label>
              <div className="flex items-center gap-3">
                <button
                  type="button"
                  onClick={() => setShowScanner(true)}
                  className="text-xs font-bold text-emerald-700 inline-flex items-center gap-1 cursor-pointer"
                >
                  <ScanBarcode className="w-3.5 h-3.5" /> Scan
                </button>
                <button type="button" onClick={addLine} className="text-xs font-bold text-[#0F2A4A] inline-flex items-center gap-1 cursor-pointer">
                  <Plus className="w-3.5 h-3.5" /> Add Item
                </button>
              </div>
            </div>
            {lines.map((line, idx) => (
              <div key={idx} className="rounded-2xl border border-slate-200 bg-slate-50 p-3 space-y-2">
                <div className="flex items-center gap-2">
                  <select
                    value={line.productId}
                    onChange={(e) => updateLine(idx, { productId: e.target.value })}
                    className="flex-1 h-10 rounded-xl border border-slate-200 bg-white px-2.5 text-xs font-bold"
                  >
                    {state.products.map((p) => (
                      <option key={p.id} value={p.id}>
                        {formatProductLabel(p.name, p.mrp)} — Buy ₹{p.purchasePrice}
                      </option>
                    ))}
                  </select>
                  {lines.length > 1 && (
                    <button type="button" onClick={() => setLines(lines.filter((_, i) => i !== idx))} className="p-2 text-red-500 cursor-pointer">
                      <Trash2 className="w-4 h-4" />
                    </button>
                  )}
                </div>
                <div className="flex items-center justify-between gap-2">
                  <div className="flex bg-white border border-slate-200 rounded-lg p-0.5 text-[10px] font-bold">
                    <button
                      type="button"
                      onClick={() => updateLine(idx, { entryMode: 'pcs' })}
                      className={`px-2 py-0.5 rounded-md cursor-pointer ${(line.entryMode || 'pcs') === 'pcs' ? 'bg-[#0F2A4A] text-white' : 'text-slate-500'}`}
                    >
                      Pcs
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        const prod = state.products.find((p) => p.id === line.productId);
                        const ppb = line.pcsPerBox || prod?.pcsPerBox || 12;
                        const bx = line.boxes || 1;
                        updateLine(idx, { entryMode: 'box', boxes: bx, pcsPerBox: ppb, quantity: bx * ppb });
                      }}
                      className={`px-2 py-0.5 rounded-md cursor-pointer ${line.entryMode === 'box' ? 'bg-[#0F2A4A] text-white' : 'text-slate-500'}`}
                    >
                      Box
                    </button>
                  </div>
                  {line.entryMode === 'box' && (
                    <span className="text-[10.5px] font-bold text-[#0F2A4A]">= {line.quantity} pcs</span>
                  )}
                </div>

                {line.entryMode === 'box' ? (
                  <div className="grid grid-cols-3 gap-2">
                    <div>
                      <label className="text-[10px] font-semibold text-slate-500">Boxes</label>
                      <input
                        type="number"
                        min="1"
                        value={line.boxes ?? 1}
                        onChange={(e) => {
                          const bx = Math.max(1, Number(e.target.value) || 1);
                          updateLine(idx, { boxes: bx, quantity: bx * (line.pcsPerBox || 12) });
                        }}
                        className="w-full h-9 rounded-lg border border-slate-200 bg-white px-2 text-xs font-bold"
                      />
                    </div>
                    <div>
                      <label className="text-[10px] font-semibold text-slate-500">Pcs / Box</label>
                      <input
                        type="number"
                        min="1"
                        value={line.pcsPerBox ?? 12}
                        onChange={(e) => {
                          const ppb = Math.max(1, Number(e.target.value) || 1);
                          updateLine(idx, { pcsPerBox: ppb, quantity: (line.boxes || 1) * ppb });
                        }}
                        className="w-full h-9 rounded-lg border border-slate-200 bg-white px-2 text-xs font-bold"
                      />
                    </div>
                    <div>
                      <label className="text-[10px] font-semibold text-slate-500">Price / Pc (₹)</label>
                      <input
                        type="number"
                        min="0"
                        step="0.01"
                        value={line.unitPrice}
                        onChange={(e) => updateLine(idx, { unitPrice: Number(e.target.value) })}
                        className="w-full h-9 rounded-lg border border-slate-200 bg-white px-2 text-xs font-bold"
                      />
                    </div>
                  </div>
                ) : (
                  <div className="grid grid-cols-3 gap-2">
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
                      <label className="text-[10px] font-semibold text-slate-500">Price / Pc (₹)</label>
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
                      <label className="text-[10px] font-semibold text-slate-500">Total</label>
                      <div className="h-9 rounded-lg bg-white border border-slate-200 px-2 flex items-center text-xs font-extrabold text-[#0F2A4A] tabular-nums">
                        {formatINR(line.quantity * line.unitPrice)}
                      </div>
                    </div>
                  </div>
                )}
              </div>
            ))}
          </div>

          <div className="grid grid-cols-3 gap-2">
            {([
              { id: 'Credit', label: 'Unpaid / Due' },
              { id: 'Cash', label: 'Paid (Cash)' },
              { id: 'UPI', label: 'Paid (UPI)' },
            ] as const).map((pm) => (
              <button
                key={pm.id}
                type="button"
                onClick={() => {
                  setPaymentMethod(pm.id);
                  setAmountPaid(pm.id === 'Credit' ? 0 : finalCost);
                }}
                className={`py-2.5 rounded-xl text-xs font-extrabold border cursor-pointer ${
                  paymentMethod === pm.id
                    ? pm.id === 'Credit'
                      ? 'bg-red-600 text-white border-red-600'
                      : 'bg-[#0F2A4A] text-white border-[#0F2A4A]'
                    : 'bg-white text-slate-700 border-slate-200'
                }`}
              >
                {pm.label}
              </button>
            ))}
          </div>

          <div className="rounded-2xl bg-[#0F2A4A] text-white px-4 py-3 flex items-center justify-between">
            <span className="text-xs font-semibold text-sky-200">Total Cost</span>
            <span className="text-2xl font-extrabold tabular-nums">{formatINR(finalCost)}</span>
          </div>

          {(paymentMethod === 'Credit' || showExtras) && (
            <InputField
              label="Paid Now (₹)"
              type="number"
              min="0"
              max={finalCost}
              value={amountPaid === 0 ? '' : amountPaid}
              placeholder="0"
              onChange={(e) => setAmountPaid(e.target.value === '' ? 0 : Number(e.target.value))}
              hint={`Pending to pay: ${formatINR(Math.max(0, finalCost - amountPaid))}`}
            />
          )}

          <InputField
            label="Note (optional — delivery / courier / reminder)"
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="e.g., Expected tomorrow, auto delivery..."
          />

          <button
            type="button"
            onClick={() => setShowExtras((v) => !v)}
            className="w-full py-1.5 text-xs font-bold text-slate-500 flex items-center justify-center gap-1 cursor-pointer"
          >
            {showExtras ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
            {showExtras ? 'Hide extra options' : 'Delivery charge, date or bill photo (optional)'}
          </button>

          {showExtras && (
            <div className="space-y-3">
              <div className="grid grid-cols-3 gap-2">
                <InputField
                  label="Delivery (₹)"
                  type="number"
                  min="0"
                  placeholder="0"
                  value={deliveryCharges === 0 ? '' : deliveryCharges}
                  onChange={(e) => {
                    const d = e.target.value === '' ? 0 : Number(e.target.value);
                    setDeliveryCharges(d);
                    if (paymentMethod !== 'Credit') setAmountPaid(Math.max(0, subtotal + d - discount));
                  }}
                />
                <InputField
                  label="Discount (₹)"
                  type="number"
                  min="0"
                  placeholder="0"
                  value={discount === 0 ? '' : discount}
                  onChange={(e) => {
                    const d = e.target.value === '' ? 0 : Number(e.target.value);
                    setDiscount(d);
                    if (paymentMethod !== 'Credit') setAmountPaid(Math.max(0, subtotal + deliveryCharges - d));
                  }}
                />
                <InputField label="Date" type="date" value={purchaseDate} onChange={(e) => setPurchaseDate(e.target.value)} />
              </div>
              <div className="flex items-center gap-2">
                <label className="flex-1 flex items-center justify-center gap-2 h-10 rounded-xl border border-dashed border-slate-300 bg-slate-50 text-xs font-semibold text-slate-600 cursor-pointer px-2 truncate">
                  <Upload className="w-3.5 h-3.5 shrink-0" />
                  <span className="truncate">{invoiceFileName || 'Attach bill photo, PDF or Excel'}</span>
                  <input type="file" accept="image/*,.pdf,.xlsx,.xls,.csv" onChange={(e) => void handleInvoiceUpload(e)} className="hidden" />
                </label>
                {invoiceFileName && (
                  <button
                    type="button"
                    onClick={() => {
                      setInvoiceFileName('');
                      setInvoiceDataUrl('');
                    }}
                    className="px-2.5 h-10 rounded-xl text-xs font-bold text-red-600 hover:bg-red-50 cursor-pointer shrink-0"
                  >
                    Remove
                  </button>
                )}
              </div>
            </div>
          )}

          <Button type="submit" fullWidth size="lg">
            Save Purchase & Add Stock
          </Button>
        </form>
      </ModalSheet>

      {/* Purchase Detail Modal */}
      <ModalSheet
        open={Boolean(viewing)}
        onClose={() => setViewing(null)}
        title={viewing ? viewing.supplierName : ''}
        subtitle={viewing ? `${viewing.id} • ${viewing.source} • ${formatDateDDMMYYYY(viewing.purchaseDate)}` : ''}
      >
        {viewing && (
          <div className="space-y-4">
            <div className="space-y-1.5 text-xs bg-slate-50 rounded-2xl p-3">
              {viewing.items.map((it) => (
                <div key={it.id} className="flex justify-between">
                  <span>{it.quantity}× {it.productName} (@ ₹{it.unitPrice})</span>
                  <span className="font-bold tabular-nums">{formatINR(it.lineSubtotal)}</span>
                </div>
              ))}
              {viewing.deliveryCharges + viewing.transportationCharges > 0 && (
                <div className="flex justify-between text-slate-500 pt-1 border-t border-slate-200">
                  <span>Delivery / Transport</span>
                  <span>+{formatINR(viewing.deliveryCharges + viewing.transportationCharges)}</span>
                </div>
              )}
              <div className="flex justify-between text-sm font-extrabold text-[#0F2A4A] pt-1.5 border-t border-slate-200">
                <span>Total</span><span>{formatINR(viewing.finalCost)}</span>
              </div>
              <div className="flex justify-between text-emerald-700"><span>Paid</span><span>{formatINR(viewing.amountPaid)}</span></div>
              {viewing.pendingAmount > 0 && (
                <div className="flex justify-between text-red-600 font-bold"><span>To Pay</span><span>{formatINR(viewing.pendingAmount)}</span></div>
              )}
            </div>

            {viewing.invoiceDataUrl && (
              <a
                href={viewing.invoiceDataUrl}
                download={viewing.invoiceFileName || `${viewing.id}_bill`}
                className="flex items-center justify-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-bold text-[#0F2A4A] hover:bg-slate-100"
              >
                <Upload className="w-3.5 h-3.5 rotate-180" />
                Download Attached Bill ({viewing.invoiceFileName || 'file'})
              </a>
            )}

            <div className="space-y-2">
              <TextAreaField
                label="Note (delivery / reminder)"
                rows={2}
                value={editNote}
                onChange={(e) => setEditNote(e.target.value)}
                placeholder="Add or edit a note for this purchase..."
              />
              <Button
                variant="outline"
                size="sm"
                onClick={() => {
                  const res = updatePurchaseDetails(viewing.id, { notes: editNote.trim() });
                  if (res.ok) setViewing({ ...viewing, notes: editNote.trim() });
                }}
              >
                Save Note
              </Button>
            </div>

            {viewing.status === 'Confirmed' && viewing.pendingAmount > 0 && (
              <div className="grid grid-cols-2 gap-2">
                <Button
                  variant="success"
                  size="sm"
                  onClick={() => {
                    const res = recordPayment({
                      direction: 'supplier',
                      referenceId: viewing.id,
                      amount: viewing.pendingAmount,
                      paymentDate: toISODate(),
                      paymentMethod: 'Cash',
                      notes: 'Marked paid in cash',
                    });
                    if (res.ok) {
                      setViewing({
                        ...viewing,
                        amountPaid: viewing.finalCost,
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
                      direction: 'supplier',
                      referenceId: viewing.id,
                      amount: viewing.pendingAmount,
                      paymentDate: toISODate(),
                      paymentMethod: 'UPI',
                      notes: 'Marked paid via UPI',
                    });
                    if (res.ok) {
                      setViewing({
                        ...viewing,
                        amountPaid: viewing.finalCost,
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

            <Button
              variant="secondary"
              size="sm"
              fullWidth
              onClick={() => openRepeatPurchase(viewing)}
            >
              <Repeat className="w-3.5 h-3.5" /> Order Again (Edit & Save)
            </Button>

            <div className="flex gap-2">
              {viewing.status === 'Pending' && (
                <Button variant="success" fullWidth onClick={() => { confirmPendingPurchase(viewing.id); setViewing(null); }}>
                  <CheckCircle2 className="w-4 h-4" /> Add to Stock
                </Button>
              )}
              {viewing.status === 'Confirmed' && (
                <>
                  <Button variant="outline" size="sm" fullWidth onClick={() => { setCancelReason(''); setCancelTarget({ purchase: viewing, mode: 'Returned' }); }}>
                    <RotateCcw className="w-3.5 h-3.5" /> Return
                  </Button>
                  <Button variant="outline" size="sm" fullWidth onClick={() => { setCancelReason(''); setCancelTarget({ purchase: viewing, mode: 'Cancelled' }); }}>
                    <XCircle className="w-3.5 h-3.5" /> Cancel
                  </Button>
                </>
              )}
            </div>

            <div className="pt-2 border-t border-slate-100">
              <Button variant="danger" size="sm" fullWidth onClick={() => setDeleteTarget(viewing)}>
                <Trash2 className="w-3.5 h-3.5" /> Move Purchase to Bin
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
          deleteTarget?.status === 'Confirmed'
            ? 'The purchase moves to the Deleted Purchases Bin and its added stock is reversed. You can restore it anytime from Bin.'
            : 'This cancelled/returned purchase will move to the Deleted Purchases Bin. You can restore it anytime.'
        }
        confirmLabel="Move to Bin"
        onCancel={() => setDeleteTarget(null)}
        onConfirm={() => {
          if (deleteTarget) {
            const res = deletePurchase(deleteTarget.id);
            if (res.ok) {
              setDeleteTarget(null);
              setViewing(null);
            } else {
              setDeleteTarget(null);
              showToast(res.error || 'Could not move purchase to bin.', 'error');
            }
          }
        }}
      />

      {/* Deleted Purchases Bin Modal */}
      <ModalSheet
        open={showBin}
        onClose={() => setShowBin(false)}
        title={`Deleted Purchases Bin (${deletedPurchases.length})`}
        subtitle="Restore purchases anytime or delete forever"
        maxWidthClass="sm:max-w-lg"
      >
        <div className="space-y-3">
          {binError && <ErrorBanner message={binError} onDismiss={() => setBinError(null)} />}

          {deletedPurchases.length === 0 ? (
            <EmptyState
              icon={<Trash2 className="w-6 h-6" />}
              title="Bin is empty"
              description="Deleted purchases are saved here safely so you can restore them anytime."
            />
          ) : (
            <>
              <div className="space-y-2">
                {deletedPurchases.map((rec) => (
                  <div key={rec.id} className="rounded-2xl border border-slate-200 bg-slate-50 p-3 space-y-2 text-xs">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span className="font-extrabold text-slate-900">{rec.purchase.supplierName}</span>
                          <Badge tone="slate">{rec.purchase.id}</Badge>
                          <Badge tone="navy">{rec.purchase.source}</Badge>
                          {rec.purchase.status !== 'Confirmed' && <Badge tone="red">{rec.purchase.status}</Badge>}
                        </div>
                        <div className="text-[10.5px] text-slate-500 mt-0.5">
                          Purchase date: {formatDateDDMMYYYY(rec.purchase.purchaseDate)} • Deleted: {formatDateTime(rec.deletedAt)}
                        </div>
                        <div className="text-[10.5px] text-slate-600 truncate mt-0.5">
                          {rec.purchase.items.map((i) => `${i.quantity}× ${shortProductLabel(i.productName)}`).join(', ')}
                        </div>
                        {rec.purchase.notes && (
                          <div className="text-[10.5px] text-amber-800 bg-amber-50 border border-amber-100 rounded-md px-1.5 py-0.5 mt-1 inline-block max-w-full truncate">
                            Note: {rec.purchase.notes}
                          </div>
                        )}
                      </div>
                      <div className="font-extrabold text-[#0F2A4A] tabular-nums shrink-0">
                        {formatINR(rec.purchase.finalCost)}
                      </div>
                    </div>
                    <div className="flex gap-2 pt-1">
                      <Button
                        variant="success"
                        size="sm"
                        fullWidth
                        onClick={() => {
                          setBinError(null);
                          const res = restoreDeletedPurchase(rec.id);
                          if (!res.ok) setBinError(res.error || 'Could not restore purchase.');
                        }}
                      >
                        <RotateCcw className="w-3.5 h-3.5" /> Restore
                      </Button>
                      <Button
                        variant="danger"
                        size="sm"
                        onClick={() => permanentlyDeletePurchase(rec.id)}
                      >
                        <Trash2 className="w-3.5 h-3.5" /> Delete Forever
                      </Button>
                    </div>
                  </div>
                ))}
              </div>
              <Button variant="outline" size="sm" fullWidth onClick={() => setConfirmEmptyBin(true)}>
                <Trash2 className="w-3.5 h-3.5 text-red-600" /> Empty Bin ({deletedPurchases.length})
              </Button>
            </>
          )}
        </div>
      </ModalSheet>

      <ConfirmDialog
        open={confirmEmptyBin}
        danger
        title="Empty Deleted Purchases Bin?"
        message="This permanently removes all purchases inside the bin. They cannot be restored after this."
        confirmLabel="Empty Bin"
        onCancel={() => setConfirmEmptyBin(false)}
        onConfirm={() => {
          emptyPurchaseBin();
          setConfirmEmptyBin(false);
        }}
      />

      <ModalSheet
        open={Boolean(cancelTarget)}
        onClose={() => setCancelTarget(null)}
        title={cancelTarget ? `${cancelTarget.mode} ${cancelTarget.purchase.id}?` : ''}
        subtitle="Added stock will be removed back"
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
                const res = cancelOrReturnPurchase(cancelTarget.purchase.id, cancelTarget.mode, cancelReason || 'Reversed');
                if (res.ok) {
                  setCancelTarget(null);
                  setViewing(null);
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
        title="Scan Item to Add to Purchase"
        onScan={(code) => {
          const clean = code.trim().toLowerCase();
          const prod = state.products.find((p) => (p.sku || '').trim().toLowerCase() === clean);
          if (!prod) {
            showToast(`No product with barcode "${code}". Link it in Products first.`, 'error');
            return;
          }
          const existingIdx = lines.findIndex((l) => l.productId === prod.id);
          let next: LineDraft[];
          if (existingIdx >= 0) {
            next = lines.map((l, i) =>
              i === existingIdx ? { ...l, quantity: l.quantity + 1 } : l
            );
          } else {
            next = [
              ...lines,
              {
                productId: prod.id,
                quantity: 1,
                unitPrice: prod.purchasePrice,
                pcsPerBox: prod.pcsPerBox,
              },
            ];
          }
          setLines(next);
          if (paymentMethod !== 'Credit') {
            const sum = roundCurrency(
              Math.max(0, next.reduce((a, l) => a + l.quantity * l.unitPrice, 0) + deliveryCharges - discount)
            );
            setAmountPaid(sum);
          }
          showToast(`Added ${formatProductLabel(prod.name, prod.mrp)}`, 'success');
        }}
      />
    </div>
  );
};
