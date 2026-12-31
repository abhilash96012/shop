import React, { useMemo, useState } from 'react';
import { Edit2, MessageCircle, Phone, Plus, Trash2, Truck } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { PURCHASE_SOURCES } from '../data/seedData';
import type { PurchaseSource, Supplier } from '../types/models';
import { computeSupplierStats, getActivePurchases } from '../utils/calculations';
import { formatDateDDMMYYYY, formatINR } from '../utils/format';
import { openWhatsAppMessage } from '../utils/whatsapp';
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

export const SuppliersView: React.FC = () => {
  const { state, hasPermission, saveSupplier, deleteSupplier, navigateTo } = useApp();
  const [search, setSearch] = useState('');
  const [sourceFilter, setSourceFilter] = useState('ALL');
  const [showForm, setShowForm] = useState(false);
  const [editing, setEditing] = useState<Supplier | null>(null);
  const [viewing, setViewing] = useState<Supplier | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<Supplier | null>(null);

  const [name, setName] = useState('');
  const [contactNumber, setContactNumber] = useState('');
  const [address, setAddress] = useState('');
  const [city, setCity] = useState('');
  const [purchaseSource, setPurchaseSource] = useState<PurchaseSource>('Wholesale Market');
  const [gstNumber, setGstNumber] = useState('');
  const [notes, setNotes] = useState('');
  const [formError, setFormError] = useState<string | null>(null);

  if (!hasPermission('canManageSuppliers')) {
    return <AccessDeniedView moduleName="Suppliers" />;
  }

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return state.suppliers
      .filter((s) => {
        if (sourceFilter !== 'ALL' && s.purchaseSource !== sourceFilter) return false;
        if (!q) return true;
        return s.name.toLowerCase().includes(q) || s.contactNumber.includes(q) || s.purchaseSource.toLowerCase().includes(q);
      })
      .sort((a, b) => a.name.localeCompare(b.name));
  }, [state.suppliers, search, sourceFilter]);

  const openAdd = () => {
    setEditing(null);
    setFormError(null);
    setName('');
    setContactNumber('');
    setAddress('');
    setCity('');
    setPurchaseSource('Wholesale Market');
    setGstNumber('');
    setNotes('');
    setShowForm(true);
  };

  const openEdit = (s: Supplier) => {
    setEditing(s);
    setFormError(null);
    setName(s.name);
    setContactNumber(s.contactNumber);
    setAddress(s.address);
    setCity(s.city || '');
    setPurchaseSource(s.purchaseSource);
    setGstNumber(s.gstNumber || '');
    setNotes(s.notes || '');
    setShowForm(true);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const res = saveSupplier({ id: editing?.id, name, contactNumber, address, city, purchaseSource, gstNumber, notes });
    if (!res.ok) {
      setFormError(res.error || 'Could not save supplier.');
      return;
    }
    setShowForm(false);
  };

  const viewingLedger = useMemo(() => {
    if (!viewing) return null;
    const stats = computeSupplierStats(viewing.id, state.purchases);
    const purchases = getActivePurchases(state.purchases)
      .filter((p) => p.supplierId === viewing.id)
      .sort((a, b) => b.purchaseDate.localeCompare(a.purchaseDate));
    const payments = state.payments
      .filter((p) => p.direction === 'supplier' && p.partyId === viewing.id)
      .sort((a, b) => b.paymentDate.localeCompare(a.paymentDate));
    return { stats, purchases, payments };
  }, [viewing, state.purchases, state.payments]);

  return (
    <div className="space-y-4 animate-fade-in-up">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-extrabold text-slate-900">Suppliers</h2>
          <p className="text-xs text-slate-500">Where you buy your stock</p>
        </div>
        <Button onClick={openAdd}><Plus className="w-4 h-4" /> Add Supplier</Button>
      </div>

      <div className="flex flex-col sm:flex-row gap-2">
        <SearchBar value={search} onChange={setSearch} placeholder="Search supplier, phone, source..." />
        <select
          value={sourceFilter}
          onChange={(e) => setSourceFilter(e.target.value)}
          className="h-11 rounded-xl border border-slate-200 bg-white px-3 text-xs font-semibold sm:w-48"
        >
          <option value="ALL">All Sources</option>
          {PURCHASE_SOURCES.map((s) => <option key={s} value={s}>{s}</option>)}
        </select>
      </div>

      {filtered.length === 0 ? (
        <EmptyState
          icon={<Truck className="w-6 h-6" />}
          title="No suppliers found"
          description="Add Amazon, Flipkart, wholesale traders or local suppliers."
          action={<Button onClick={openAdd}><Plus className="w-4 h-4" /> Add Supplier</Button>}
        />
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {filtered.map((s) => {
            const stats = computeSupplierStats(s.id, state.purchases);
            return (
              <div
                key={s.id}
                onClick={() => setViewing(s)}
                className="card-surface p-3.5 hover:border-[#0F2A4A]/30 cursor-pointer transition-all"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <h3 className="text-sm font-bold text-slate-900 truncate">{s.name}</h3>
                    <div className="flex items-center gap-2 mt-1 flex-wrap">
                      <Badge tone="navy">{s.purchaseSource}</Badge>
                      {s.contactNumber && (
                        <a
                          href={`tel:${s.contactNumber.replace(/\s+/g, '')}`}
                          onClick={(e) => e.stopPropagation()}
                          className="text-[11px] text-[#0F2A4A] font-semibold inline-flex items-center gap-1 hover:underline"
                        >
                          <Phone className="w-3 h-3" /> {s.contactNumber}
                        </a>
                      )}
                    </div>
                  </div>
                  <div className="text-right shrink-0">
                    <div className="text-xs font-extrabold text-[#0F2A4A] tabular-nums">{formatINR(stats.totalPurchases)}</div>
                    <div className="text-[10px] text-slate-400">{stats.orderCount} orders</div>
                  </div>
                </div>
                <div className="flex items-center justify-between mt-3 pt-2.5 border-t border-slate-100 text-[11px]">
                  <span className="text-emerald-700 font-semibold">Paid: {formatINR(stats.totalPaid)}</span>
                  <span className={`font-extrabold ${stats.outstanding > 0 ? 'text-red-600' : 'text-slate-400'}`}>
                    {stats.outstanding > 0 ? `Payable: ${formatINR(stats.outstanding)}` : 'Settled'}
                  </span>
                </div>
              </div>
            );
          })}
        </div>
      )}

      <ModalSheet open={showForm} onClose={() => setShowForm(false)} title={editing ? 'Edit Supplier' : 'Add Supplier'}>
        <form onSubmit={handleSubmit} className="space-y-3.5">
          {formError && <ErrorBanner message={formError} onDismiss={() => setFormError(null)} />}
          <InputField label="Supplier Name *" value={name} onChange={(e) => setName(e.target.value)} />
          <div className="grid grid-cols-2 gap-3">
            <InputField label="Contact Number" value={contactNumber} onChange={(e) => setContactNumber(e.target.value)} />
            <SelectField label="Purchase Source" value={purchaseSource} onChange={(e) => setPurchaseSource(e.target.value as PurchaseSource)}>
              {PURCHASE_SOURCES.map((s) => <option key={s} value={s}>{s}</option>)}
            </SelectField>
          </div>
          <InputField label="Address (optional)" value={address} onChange={(e) => setAddress(e.target.value)} />
          <TextAreaField label="Notes (optional)" rows={2} value={notes} onChange={(e) => setNotes(e.target.value)} />
          <div className="flex gap-2.5 pt-2">
            <Button type="button" variant="secondary" fullWidth onClick={() => setShowForm(false)}>Cancel</Button>
            <Button type="submit" fullWidth>{editing ? 'Update' : 'Add Supplier'}</Button>
          </div>
        </form>
      </ModalSheet>

      {/* Supplier Ledger Modal */}
      <ModalSheet
        open={Boolean(viewing)}
        onClose={() => setViewing(null)}
        title={viewing?.name || ''}
        subtitle={viewing ? `${viewing.purchaseSource} • ${viewing.contactNumber}` : ''}
        maxWidthClass="sm:max-w-xl"
      >
        {viewing && viewingLedger && (
          <div className="space-y-4">
            <div className="grid grid-cols-3 gap-2 text-center">
              <div className="rounded-xl bg-[#F2F6FB] p-2.5">
                <div className="text-[10.5px] font-semibold text-slate-500">Purchased</div>
                <div className="text-sm font-extrabold text-[#0F2A4A] tabular-nums">{formatINR(viewingLedger.stats.totalPurchases)}</div>
              </div>
              <div className="rounded-xl bg-emerald-50 p-2.5">
                <div className="text-[10.5px] font-semibold text-emerald-700">Paid</div>
                <div className="text-sm font-extrabold text-emerald-700 tabular-nums">{formatINR(viewingLedger.stats.totalPaid)}</div>
              </div>
              <div className="rounded-xl bg-red-50 p-2.5">
                <div className="text-[10.5px] font-semibold text-red-600">Outstanding</div>
                <div className="text-sm font-extrabold text-red-600 tabular-nums">{formatINR(viewingLedger.stats.outstanding)}</div>
              </div>
            </div>

            {viewing.notes && (
              <div className="rounded-xl bg-amber-50 border border-amber-200 px-3 py-2 text-[11px] text-amber-900">
                <strong>Note:</strong> {viewing.notes}
              </div>
            )}

            <div className="flex flex-wrap gap-2">
              {viewing.contactNumber && (
                <>
                  <a
                    href={`tel:${viewing.contactNumber.replace(/\s+/g, '')}`}
                    className="inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs rounded-xl min-h-[36px] font-semibold bg-white text-[#0F2A4A] border border-slate-300 hover:bg-slate-50 active:scale-[0.98]"
                  >
                    <Phone className="w-3.5 h-3.5" /> Call
                  </a>
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() =>
                      openWhatsAppMessage(
                        viewing.contactNumber,
                        `Hello ${viewing.name}, reaching out from ${state.businessProfile.shopName}.`
                      )
                    }
                  >
                    <MessageCircle className="w-3.5 h-3.5 text-emerald-700" /> WhatsApp
                  </Button>
                </>
              )}
              {viewingLedger.stats.outstanding > 0 && (
                <Button size="sm" className="flex-1" onClick={() => navigateTo('payments')}>
                  Record Payment
                </Button>
              )}
            </div>

            <div>
              <h4 className="text-xs font-bold text-slate-800 mb-2">Purchase Ledger ({viewingLedger.purchases.length})</h4>
              <div className="space-y-1.5">
                {viewingLedger.purchases.map((p) => (
                  <div key={p.id} className="rounded-xl bg-slate-50 px-3 py-2 flex items-center justify-between text-xs">
                    <div>
                      <div className="font-bold text-[#0F2A4A]">{p.id}</div>
                      <div className="text-[10.5px] text-slate-500">{formatDateDDMMYYYY(p.purchaseDate)} • {p.paymentMethod}</div>
                    </div>
                    <div className="text-right">
                      <div className="font-extrabold tabular-nums">{formatINR(p.finalCost)}</div>
                      <PaymentStatusBadge status={p.paymentStatus} />
                    </div>
                  </div>
                ))}
              </div>
            </div>

            <div>
              <h4 className="text-xs font-bold text-slate-800 mb-2">Payment History ({viewingLedger.payments.length})</h4>
              {viewingLedger.payments.length === 0 ? (
                <p className="text-xs text-slate-400">No supplier payments recorded yet.</p>
              ) : (
                <div className="space-y-1.5">
                  {viewingLedger.payments.map((p) => (
                    <div key={p.id} className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 flex items-center justify-between text-xs">
                      <div>
                        <div className="font-bold text-slate-800">{p.referenceId} • {p.paymentMethod}</div>
                        <div className="text-[10.5px] text-slate-500">{formatDateDDMMYYYY(p.paymentDate)}</div>
                      </div>
                      <div className="font-extrabold text-[#0F2A4A] tabular-nums">{formatINR(p.amount)}</div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="flex gap-2 pt-2 border-t border-slate-100">
              <Button variant="outline" fullWidth onClick={() => { const s = viewing; setViewing(null); openEdit(s); }}>
                <Edit2 className="w-4 h-4" /> Edit
              </Button>
              <Button variant="danger" onClick={() => setDeleteTarget(viewing)}>
                <Trash2 className="w-4 h-4" />
              </Button>
            </div>
          </div>
        )}
      </ModalSheet>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        danger
        title="Delete Supplier?"
        message={`Delete "${deleteTarget?.name}"? Suppliers with purchase history cannot be deleted.`}
        confirmLabel="Delete"
        onCancel={() => setDeleteTarget(null)}
        onConfirm={() => {
          if (deleteTarget) {
            deleteSupplier(deleteTarget.id);
            setDeleteTarget(null);
            setViewing(null);
          }
        }}
      />
    </div>
  );
};
