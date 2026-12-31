import React, { useMemo, useState } from 'react';
import {
  CheckCircle2,
  ClipboardList,
  MessageCircle,
  Minus,
  Phone,
  Plus,
  Receipt,
  Trash2,
  XCircle,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import type { CustomerOrder, CustomerOrderStatus } from '../types/models';
import {
  formatDateDDMMYYYY,
  formatINR,
  formatProductLabel,
  roundCurrency,
  shortProductLabel,
  toISODate,
} from '../utils/format';
import { openWhatsAppMessage } from '../utils/whatsapp';
import {
  Badge,
  Button,
  ConfirmDialog,
  EmptyState,
  ErrorBanner,
  InputField,
  ModalSheet,
  SelectField,
} from './ui/Primitives';

interface OrderLineDraft {
  productId: string;
  quantity: number;
  sellingPrice: number;
  entryMode?: 'pcs' | 'box';
  boxes?: number;
  pcsPerBox?: number;
}

const STATUS_TONE: Record<CustomerOrderStatus, 'amber' | 'blue' | 'green' | 'red'> = {
  Pending: 'amber',
  Confirmed: 'blue',
  Billed: 'green',
  Cancelled: 'red',
};

export const OrdersPanel: React.FC<{ search: string }> = ({ search }) => {
  const {
    state,
    saveCustomer,
    saveCustomerOrder,
    updateCustomerOrderStatus,
    convertOrderToSale,
    deleteCustomerOrder,
    showToast,
  } = useApp();

  const orders = state.customerOrders || [];
  const [showForm, setShowForm] = useState(false);
  const [editingOrder, setEditingOrder] = useState<CustomerOrder | null>(null);
  const [viewingOrder, setViewingOrder] = useState<CustomerOrder | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<CustomerOrder | null>(null);

  // Form state
  const [customerId, setCustomerId] = useState('');
  const [orderDate, setOrderDate] = useState(toISODate());
  const [lines, setLines] = useState<OrderLineDraft[]>([]);
  const [notes, setNotes] = useState('');
  const [formError, setFormError] = useState<string | null>(null);

  // Quick-add shop state
  const [showQuickCust, setShowQuickCust] = useState(false);
  const [quickCustName, setQuickCustName] = useState('');
  const [quickCustMobile, setQuickCustMobile] = useState('');

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return [...orders]
      .filter((o) => {
        if (!q) return true;
        return (
          o.id.toLowerCase().includes(q) ||
          o.customerName.toLowerCase().includes(q) ||
          o.areaName.toLowerCase().includes(q) ||
          o.items.some((i) => i.productName.toLowerCase().includes(q))
        );
      })
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }, [orders, search]);

  const totalAmount = roundCurrency(lines.reduce((a, l) => a + l.quantity * l.sellingPrice, 0));

  const getCustomerPhone = (o: CustomerOrder) => {
    return (
      o.customerMobile ||
      state.customers.find((c) => c.id === o.customerId)?.mobile ||
      ''
    );
  };

  const buildOrderWhatsApp = (o: CustomerOrder) => {
    const itemsText = o.items
      .map((i) => `• ${i.quantity}× ${i.productName} = ${formatINR(i.lineTotal)}`)
      .join('\n');
    return `*${state.businessProfile.shopName} — Order ${o.id}*\nDate: ${formatDateDDMMYYYY(o.orderDate)}\n\n${itemsText}\n\nTotal: *${formatINR(o.totalAmount)}*${o.notes ? `\nNote: ${o.notes}` : ''}\n\nPlease confirm this order or call us if you want to add/change anything.`;
  };

  const buildAskOrderWhatsApp = (customerName: string) => {
    return `Hello ${customerName}, this is *${state.businessProfile.shopName}*. Please let us know what items you need for your order today.${state.businessProfile.mobile ? ` You can also call us at ${state.businessProfile.mobile}.` : ''}`;
  };

  const openNew = () => {
    setEditingOrder(null);
    setFormError(null);
    setShowQuickCust(false);
    setCustomerId(state.customers[0]?.id || '');
    setOrderDate(toISODate());
    const firstProd = state.products[0];
    setLines(
      firstProd
        ? [{ productId: firstProd.id, quantity: 1, sellingPrice: firstProd.sellingPrice }]
        : []
    );
    setNotes('');
    setShowForm(true);
  };

  const openEdit = (o: CustomerOrder) => {
    setEditingOrder(o);
    setFormError(null);
    setShowQuickCust(false);
    setCustomerId(o.customerId);
    setOrderDate(o.orderDate);
    setLines(
      o.items.map((it) => ({
        productId: it.productId,
        quantity: it.quantity,
        sellingPrice: it.sellingPrice,
      }))
    );
    setNotes(o.notes || '');
    setViewingOrder(null);
    setShowForm(true);
  };

  const addLine = () => {
    const nextProd =
      state.products.find((p) => !lines.some((l) => l.productId === p.id)) || state.products[0];
    if (!nextProd) return;
    setLines([...lines, { productId: nextProd.id, quantity: 1, sellingPrice: nextProd.sellingPrice }]);
  };

  const updateLine = (idx: number, patch: Partial<OrderLineDraft>) => {
    setLines((prev) =>
      prev.map((l, i) => {
        if (i !== idx) return l;
        const next = { ...l, ...patch };
        if (patch.productId) {
          const prod = state.products.find((p) => p.id === patch.productId);
          if (prod) {
            next.sellingPrice = prod.sellingPrice;
            if (prod.pcsPerBox && prod.pcsPerBox > 0) {
              next.pcsPerBox = prod.pcsPerBox;
              if (next.entryMode === 'box') {
                next.quantity = (next.boxes || 1) * prod.pcsPerBox;
              }
            }
          }
        }
        if (next.quantity < 1) next.quantity = 1;
        return next;
      })
    );
  };

  const handleSave = (andSendWhatsApp: boolean) => {
    setFormError(null);
    const res = saveCustomerOrder({
      id: editingOrder?.id,
      customerId,
      orderDate,
      items: lines,
      notes,
    });
    if (!res.ok) {
      setFormError(res.error || 'Could not save order.');
      return;
    }
    setShowForm(false);
    if (andSendWhatsApp) {
      const cust = state.customers.find((c) => c.id === customerId);
      const area = state.areas.find((a) => a.id === cust?.areaId);
      const itemsObj = lines
        .filter((l) => l.productId && l.quantity > 0)
        .map((l) => {
          const prod = state.products.find((p) => p.id === l.productId);
          return {
            productId: l.productId,
            productName: prod?.name || 'Item',
            quantity: l.quantity,
            unit: prod?.unit || 'pcs',
            sellingPrice: l.sellingPrice,
            lineTotal: roundCurrency(l.quantity * l.sellingPrice),
          };
        });
      const fakeOrder: CustomerOrder = {
        id: res.id || 'ORD',
        customerId,
        customerName: cust?.name || 'Customer',
        customerMobile: cust?.mobile || '',
        areaName: area?.name || cust?.city || '',
        orderDate,
        items: itemsObj,
        totalAmount: roundCurrency(itemsObj.reduce((a, i) => a + i.lineTotal, 0)),
        status: 'Pending',
        notes: notes.trim(),
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      };
      openWhatsAppMessage(cust?.mobile, buildOrderWhatsApp(fakeOrder));
      showToast('Opening WhatsApp...', 'info');
    }
  };

  const pendingCount = orders.filter((o) => o.status === 'Pending' || o.status === 'Confirmed').length;

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between gap-2">
        <div>
          <h3 className="text-sm font-extrabold text-slate-900">
            Customer Orders{pendingCount > 0 ? ` (${pendingCount} open)` : ''}
          </h3>
          <p className="text-[11px] text-slate-500">Take order, call & WhatsApp before making bill</p>
        </div>
        <Button size="sm" onClick={openNew}>
          <Plus className="w-4 h-4" /> Take Order
        </Button>
      </div>

      {filtered.length === 0 ? (
        <EmptyState
          icon={<ClipboardList className="w-6 h-6" />}
          title="No orders yet"
          description="Save what a customer wants, call or message them on WhatsApp, then convert to a bill anytime."
          action={<Button onClick={openNew}><Plus className="w-4 h-4" /> Take Order</Button>}
        />
      ) : (
        <div className="space-y-2">
          {filtered.map((o) => {
            const phone = getCustomerPhone(o);
            return (
              <div
                key={o.id}
                onClick={() => setViewingOrder(o)}
                className="card-surface p-3.5 hover:border-[#0F2A4A]/30 cursor-pointer space-y-2.5"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <span className="text-sm font-bold text-slate-900 truncate">{o.customerName}</span>
                      <Badge tone={STATUS_TONE[o.status]}>{o.status}</Badge>
                    </div>
                    <div className="text-[11px] text-slate-500 truncate mt-0.5">
                      {o.id} • {formatDateDDMMYYYY(o.orderDate)} • {o.items.map((i) => `${i.quantity}× ${shortProductLabel(i.productName)}`).join(', ')}
                    </div>
                    {o.notes && (
                      <div className="text-[10.5px] text-amber-800 bg-amber-50 border border-amber-100 rounded-md px-1.5 py-0.5 mt-1 inline-block max-w-full truncate">
                        Note: {o.notes}
                      </div>
                    )}
                  </div>
                  <div className="text-sm font-extrabold text-[#0F2A4A] tabular-nums shrink-0">
                    {formatINR(o.totalAmount)}
                  </div>
                </div>

                {/* Quick Call + WhatsApp + Convert strip */}
                {o.status !== 'Cancelled' && (
                  <div className="flex items-center gap-2 pt-2 border-t border-slate-100" onClick={(e) => e.stopPropagation()}>
                    {phone && (
                      <a
                        href={`tel:${phone.replace(/\s+/g, '')}`}
                        className="inline-flex items-center justify-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white text-[11px] font-bold text-[#0F2A4A] hover:bg-slate-50"
                      >
                        <Phone className="w-3.5 h-3.5" /> Call
                      </a>
                    )}
                    <button
                      type="button"
                      onClick={() => {
                        openWhatsAppMessage(phone, buildOrderWhatsApp(o));
                        showToast('Opening WhatsApp...', 'info');
                      }}
                      className="inline-flex items-center justify-center gap-1 px-2.5 py-1.5 rounded-lg border border-emerald-200 bg-emerald-50 text-[11px] font-bold text-emerald-800 cursor-pointer"
                    >
                      <MessageCircle className="w-3.5 h-3.5" /> WhatsApp
                    </button>
                    {(o.status === 'Pending' || o.status === 'Confirmed') && (
                      <button
                        type="button"
                        onClick={() => {
                          const res = convertOrderToSale(o.id);
                          if (!res.ok) showToast(res.error || 'Could not convert to bill.', 'error');
                        }}
                        className="ml-auto inline-flex items-center justify-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#0F2A4A] text-white text-[11px] font-bold cursor-pointer"
                      >
                        <Receipt className="w-3.5 h-3.5" /> Make Bill
                      </button>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* New / Edit Order Modal */}
      <ModalSheet
        open={showForm}
        onClose={() => setShowForm(false)}
        title={editingOrder ? `Edit Order ${editingOrder.id}` : 'Take Customer Order'}
        subtitle="Stock is NOT reduced until you tap Make Bill"
        maxWidthClass="sm:max-w-lg"
      >
        <div className="space-y-3.5">
          {formError && <ErrorBanner message={formError} onDismiss={() => setFormError(null)} />}

          <div className="space-y-2">
            <div className="flex items-end gap-2">
              <div className="flex-1 min-w-0">
                <SelectField
                  label="Shop / Customer"
                  value={customerId}
                  onChange={(e) => setCustomerId(e.target.value)}
                >
                  {state.customers.length === 0 && <option value="">Add customer first</option>}
                  {state.customers.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}{c.mobile ? ` (${c.mobile})` : ''}
                    </option>
                  ))}
                </SelectField>
              </div>
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="h-11 shrink-0"
                onClick={() => setShowQuickCust((v) => !v)}
              >
                <Plus className="w-3.5 h-3.5" /> New
              </Button>
            </div>

            {showQuickCust && (
              <div className="rounded-2xl border border-[#0F2A4A]/20 bg-[#F2F6FB] p-3 space-y-2">
                <div className="grid grid-cols-2 gap-2">
                  <input
                    type="text"
                    value={quickCustName}
                    onChange={(e) => setQuickCustName(e.target.value)}
                    placeholder="Customer / Shop *"
                    className="h-9 rounded-lg border border-slate-200 bg-white px-2.5 text-xs font-semibold"
                  />
                  <input
                    type="tel"
                    value={quickCustMobile}
                    onChange={(e) => setQuickCustMobile(e.target.value)}
                    placeholder="Mobile (for call/WA)"
                    className="h-9 rounded-lg border border-slate-200 bg-white px-2.5 text-xs font-semibold"
                  />
                </div>
                <div className="flex justify-end">
                  <Button
                    type="button"
                    size="sm"
                    variant="success"
                    onClick={() => {
                      if (!quickCustName.trim()) {
                        setFormError('Enter customer name.');
                        return;
                      }
                      const res = saveCustomer({
                        name: quickCustName.trim(),
                        mobile: quickCustMobile.trim(),
                        address: '',
                        areaId: state.areas[0]?.id || '',
                        city: state.businessProfile.city || '',
                        customerType: 'Bulk Buyer',
                        notes: '',
                      });
                      if (res.ok && res.id) {
                        setCustomerId(res.id);
                        setQuickCustName('');
                        setQuickCustMobile('');
                        setShowQuickCust(false);
                      }
                    }}
                  >
                    Save & Select
                  </Button>
                </div>
              </div>
            )}
          </div>

          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <label className="text-xs font-bold text-slate-800">Items Needed</label>
              <button
                type="button"
                onClick={addLine}
                className="text-xs font-bold text-[#0E9F6E] inline-flex items-center gap-1 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" /> Add Item
              </button>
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
                          {formatProductLabel(p.name, p.mrp)} — ₹{p.sellingPrice}
                        </option>
                      ))}
                    </select>
                    {lines.length > 1 && (
                      <button
                        type="button"
                        onClick={() => setLines(lines.filter((_, i) => i !== idx))}
                        className="p-2 text-red-500 cursor-pointer"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    )}
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5">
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
                              updateLine(idx, { boxes: bx, quantity: bx * (line.pcsPerBox || 12) });
                            }}
                            className="w-10 text-center font-extrabold focus:outline-none tabular-nums"
                          />
                          <span className="text-slate-400 font-bold">×</span>
                          <input
                            type="number"
                            min="1"
                            value={line.pcsPerBox ?? 12}
                            onChange={(e) => {
                              const ppb = Math.max(1, Number(e.target.value) || 1);
                              updateLine(idx, { pcsPerBox: ppb, quantity: (line.boxes || 1) * ppb });
                            }}
                            className="w-10 text-center font-extrabold focus:outline-none tabular-nums"
                          />
                        </div>
                      ) : (
                        <div className="flex items-center gap-1 bg-white border border-slate-200 rounded-xl p-1">
                          <button
                            type="button"
                            onClick={() => updateLine(idx, { quantity: Math.max(1, line.quantity - 1) })}
                            className="w-7 h-7 rounded-lg bg-slate-100 flex items-center justify-center cursor-pointer"
                          >
                            <Minus className="w-3.5 h-3.5" />
                          </button>
                          <input
                            type="number"
                            min="1"
                            value={line.quantity}
                            onChange={(e) => updateLine(idx, { quantity: Number(e.target.value) })}
                            className="w-10 text-center text-xs font-extrabold focus:outline-none tabular-nums"
                          />
                          <button
                            type="button"
                            onClick={() => updateLine(idx, { quantity: line.quantity + 1 })}
                            className="w-7 h-7 rounded-lg bg-slate-100 flex items-center justify-center cursor-pointer"
                          >
                            <Plus className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      )}
                    </div>
                    <div className="text-right space-y-0.5">
                      <div className="text-xs font-extrabold text-[#0F2A4A] tabular-nums">
                        {formatINR(line.quantity * line.sellingPrice)}
                      </div>
                      <label className="inline-flex items-center gap-1 text-[10px] text-slate-500">
                        <span>@ ₹</span>
                        <input
                          type="number"
                          min="0"
                          step="0.01"
                          value={line.sellingPrice === 0 ? '' : line.sellingPrice}
                          placeholder="0"
                          onChange={(e) => updateLine(idx, { sellingPrice: e.target.value === '' ? 0 : Number(e.target.value) })}
                          className="w-12 h-6 rounded-md border border-slate-200 bg-white px-1 text-right text-[10.5px] font-bold text-[#0F2A4A] tabular-nums"
                          aria-label="Selling price per unit"
                        />
                      </label>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>

          <InputField
            label="Note (delivery time / reminder)"
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="e.g., Evening 6 PM delivery, call before going..."
          />

          <div className="rounded-2xl bg-[#0F2A4A] text-white px-4 py-3 flex items-center justify-between">
            <span className="text-xs font-semibold text-sky-200">Order Total</span>
            <span className="text-2xl font-extrabold tabular-nums">{formatINR(totalAmount)}</span>
          </div>

          <div className="grid grid-cols-2 gap-2">
            <Button variant="outline" onClick={() => handleSave(false)}>
              Save Order
            </Button>
            <Button variant="success" onClick={() => handleSave(true)}>
              <MessageCircle className="w-4 h-4" /> Save & Send
            </Button>
          </div>
        </div>
      </ModalSheet>

      {/* Order Detail Modal */}
      <ModalSheet
        open={Boolean(viewingOrder)}
        onClose={() => setViewingOrder(null)}
        title={viewingOrder ? `${viewingOrder.customerName}` : ''}
        subtitle={viewingOrder ? `${viewingOrder.id} • ${formatDateDDMMYYYY(viewingOrder.orderDate)}` : ''}
      >
        {viewingOrder && (() => {
          const phone = getCustomerPhone(viewingOrder);
          return (
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <Badge tone={STATUS_TONE[viewingOrder.status]}>{viewingOrder.status}</Badge>
                {viewingOrder.linkedSaleId && (
                  <span className="text-xs font-bold text-emerald-700">Bill: {viewingOrder.linkedSaleId}</span>
                )}
              </div>

              <div className="space-y-1.5 text-xs bg-slate-50 rounded-2xl p-3">
                {viewingOrder.items.map((it, idx) => (
                  <div key={`${it.productId}_${idx}`} className="flex justify-between">
                    <span>{it.quantity}× {it.productName} (@ ₹{it.sellingPrice})</span>
                    <span className="font-bold tabular-nums">{formatINR(it.lineTotal)}</span>
                  </div>
                ))}
                <div className="flex justify-between text-sm font-extrabold text-[#0F2A4A] pt-1.5 border-t border-slate-200">
                  <span>Order Total</span>
                  <span>{formatINR(viewingOrder.totalAmount)}</span>
                </div>
              </div>

              {viewingOrder.notes && (
                <div className="rounded-xl bg-amber-50 border border-amber-200 px-3 py-2 text-xs text-amber-900">
                  <strong>Note:</strong> {viewingOrder.notes}
                </div>
              )}

              <div className="grid grid-cols-3 gap-2">
                {phone ? (
                  <a
                    href={`tel:${phone.replace(/\s+/g, '')}`}
                    className="inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs rounded-xl min-h-[36px] font-semibold bg-white text-[#0F2A4A] border border-slate-300 hover:bg-slate-50"
                  >
                    <Phone className="w-3.5 h-3.5" /> Call
                  </a>
                ) : (
                  <Button variant="outline" size="sm" disabled>
                    <Phone className="w-3.5 h-3.5" /> No Phone
                  </Button>
                )}
                <Button
                  variant="success"
                  size="sm"
                  onClick={() => {
                    openWhatsAppMessage(phone, buildOrderWhatsApp(viewingOrder));
                    showToast('Opening WhatsApp...', 'info');
                  }}
                >
                  <MessageCircle className="w-3.5 h-3.5" /> Send Order
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => {
                    openWhatsAppMessage(phone, buildAskOrderWhatsApp(viewingOrder.customerName));
                    showToast('Opening WhatsApp...', 'info');
                  }}
                >
                  Ask Items
                </Button>
              </div>

              {(viewingOrder.status === 'Pending' || viewingOrder.status === 'Confirmed') && (
                <div className="space-y-2">
                  <Button
                    fullWidth
                    onClick={() => {
                      const res = convertOrderToSale(viewingOrder.id);
                      if (!res.ok) {
                        showToast(res.error || 'Could not convert to bill.', 'error');
                        return;
                      }
                      setViewingOrder(null);
                    }}
                  >
                    <Receipt className="w-4 h-4" /> Convert to Bill (Reduce Stock)
                  </Button>
                  <div className="grid grid-cols-3 gap-2">
                    {viewingOrder.status === 'Pending' && (
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => {
                          updateCustomerOrderStatus(viewingOrder.id, 'Confirmed');
                          setViewingOrder({ ...viewingOrder, status: 'Confirmed' });
                        }}
                      >
                        <CheckCircle2 className="w-3.5 h-3.5 text-emerald-700" /> Confirm
                      </Button>
                    )}
                    <Button variant="outline" size="sm" onClick={() => openEdit(viewingOrder)}>
                      Edit
                    </Button>
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => {
                        updateCustomerOrderStatus(viewingOrder.id, 'Cancelled');
                        setViewingOrder({ ...viewingOrder, status: 'Cancelled' });
                      }}
                    >
                      <XCircle className="w-3.5 h-3.5 text-red-600" /> Cancel
                    </Button>
                  </div>
                </div>
              )}

              <div className="pt-2 border-t border-slate-100">
                <Button variant="danger" size="sm" fullWidth onClick={() => setDeleteTarget(viewingOrder)}>
                  <Trash2 className="w-3.5 h-3.5" /> Delete Order
                </Button>
              </div>
            </div>
          );
        })()}
      </ModalSheet>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        danger
        title={`Delete ${deleteTarget?.id}?`}
        message="This removes the order booking. Real bills and stock are not affected."
        confirmLabel="Delete Order"
        onCancel={() => setDeleteTarget(null)}
        onConfirm={() => {
          if (deleteTarget) {
            deleteCustomerOrder(deleteTarget.id);
            setDeleteTarget(null);
            setViewingOrder(null);
          }
        }}
      />
    </div>
  );
};
