import React, { useMemo, useState } from 'react';
import {
  Edit2,
  MapPin,
  Phone,
  Plus,
  Trash2,
  Users,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import type { Customer } from '../types/models';
import { computeCustomerStats, getActiveSales } from '../utils/calculations';
import { formatDateDDMMYYYY, formatINR } from '../utils/format';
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

export const CustomersView: React.FC = () => {
  const { state, hasPermission, saveCustomer, deleteCustomer, navigateTo } = useApp();
  const [search, setSearch] = useState('');
  const [areaFilter, setAreaFilter] = useState('ALL');
  const [showForm, setShowForm] = useState(false);
  const [editing, setEditing] = useState<Customer | null>(null);
  const [viewing, setViewing] = useState<Customer | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<Customer | null>(null);

  const [name, setName] = useState('');
  const [mobile, setMobile] = useState('');
  const [address, setAddress] = useState('');
  const [areaId, setAreaId] = useState(state.areas[0]?.id || '');
  const [city, setCity] = useState('Pune');
  const [customerType, setCustomerType] = useState<Customer['customerType']>('Individual');
  const [notes, setNotes] = useState('');
  const [formError, setFormError] = useState<string | null>(null);

  if (!hasPermission('canManageCustomers')) {
    return <AccessDeniedView moduleName="Customers" />;
  }

  const areaMap = useMemo(() => new Map(state.areas.map((a) => [a.id, a])), [state.areas]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return state.customers
      .filter((c) => {
        if (areaFilter !== 'ALL' && c.areaId !== areaFilter) return false;
        if (!q) return true;
        return (
          c.name.toLowerCase().includes(q) ||
          c.mobile.includes(q) ||
          c.city.toLowerCase().includes(q) ||
          (areaMap.get(c.areaId)?.name || '').toLowerCase().includes(q)
        );
      })
      .sort((a, b) => a.name.localeCompare(b.name));
  }, [state.customers, search, areaFilter, areaMap]);

  const openAdd = () => {
    setEditing(null);
    setFormError(null);
    setName('');
    setMobile('');
    setAddress('');
    setAreaId(state.areas[0]?.id || '');
    setCity(state.businessProfile.city || 'Pune');
    setCustomerType('Individual');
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

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    if (!isValidIndianMobile(mobile)) {
      setFormError('Please enter a valid 10-digit Indian mobile number.');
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
      setFormError(res.error || 'Could not save customer.');
      return;
    }
    setShowForm(false);
  };

  const viewingLedger = useMemo(() => {
    if (!viewing) return null;
    const stats = computeCustomerStats(viewing.id, state.sales);
    const sales = getActiveSales(state.sales)
      .filter((s) => s.customerId === viewing.id)
      .sort((a, b) => b.saleDate.localeCompare(a.saleDate));
    const payments = state.payments
      .filter((p) => p.direction === 'customer' && p.partyId === viewing.id)
      .sort((a, b) => b.paymentDate.localeCompare(a.paymentDate));
    return { stats, sales, payments };
  }, [viewing, state.sales, state.payments]);

  return (
    <div className="space-y-4 animate-fade-in-up">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-extrabold text-slate-900">Customers & Ledgers</h2>
          <p className="text-xs text-slate-500">{state.customers.length} customers across {state.areas.length} areas</p>
        </div>
        <Button onClick={openAdd}><Plus className="w-4 h-4" /> Add Customer</Button>
      </div>

      <div className="flex flex-col sm:flex-row gap-2">
        <SearchBar value={search} onChange={setSearch} placeholder="Search name, mobile, area..." />
        <select
          value={areaFilter}
          onChange={(e) => setAreaFilter(e.target.value)}
          className="h-11 rounded-xl border border-slate-200 bg-white px-3 text-xs font-semibold sm:w-48"
        >
          <option value="ALL">All Areas</option>
          {state.areas.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
        </select>
      </div>

      {filtered.length === 0 ? (
        <EmptyState
          icon={<Users className="w-6 h-6" />}
          title="No customers found"
          description="Add individual buyers, bulk buyers, or local retailers."
          action={<Button onClick={openAdd}><Plus className="w-4 h-4" /> Add Customer</Button>}
        />
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {filtered.map((c) => {
            const stats = computeCustomerStats(c.id, state.sales);
            const area = areaMap.get(c.areaId);
            return (
              <div
                key={c.id}
                onClick={() => setViewing(c)}
                className="card-surface p-3.5 hover:border-[#0F2A4A]/30 cursor-pointer transition-all"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <span className="text-sm font-bold text-slate-900">{c.name}</span>
                      <Badge tone={c.customerType === 'Bulk Buyer' ? 'navy' : c.customerType === 'Retailer' ? 'purple' : 'slate'}>
                        {c.customerType}
                      </Badge>
                    </div>
                    <div className="flex items-center gap-3 text-[11px] text-slate-500 mt-1">
                      <span className="inline-flex items-center gap-1"><Phone className="w-3 h-3" /> {c.mobile}</span>
                      <span className="inline-flex items-center gap-1"><MapPin className="w-3 h-3" /> {area?.name || c.city}</span>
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
                    {stats.outstanding > 0 ? `Due: ${formatINR(stats.outstanding)}` : 'Settled'}
                  </span>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Add/Edit Customer Modal */}
      <ModalSheet open={showForm} onClose={() => setShowForm(false)} title={editing ? 'Edit Customer' : 'Add Customer'}>
        <form onSubmit={handleSubmit} className="space-y-3.5">
          {formError && <ErrorBanner message={formError} onDismiss={() => setFormError(null)} />}
          <InputField label="Full Name *" value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g., Rajesh Sharma" />
          <div className="grid grid-cols-2 gap-3">
            <InputField label="Mobile Number *" value={mobile} onChange={(e) => setMobile(e.target.value)} placeholder="10-digit mobile" />
            <SelectField label="Customer Type" value={customerType} onChange={(e) => setCustomerType(e.target.value as Customer['customerType'])}>
              <option value="Individual">Individual</option>
              <option value="Bulk Buyer">Bulk Buyer</option>
              <option value="Retailer">Retailer</option>
            </SelectField>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <SelectField label="Selling Area *" value={areaId} onChange={(e) => setAreaId(e.target.value)}>
              {state.areas.map((a) => <option key={a.id} value={a.id}>{a.name} ({a.city})</option>)}
            </SelectField>
            <InputField label="City *" value={city} onChange={(e) => setCity(e.target.value)} />
          </div>
          <InputField label="Address" value={address} onChange={(e) => setAddress(e.target.value)} />
          <TextAreaField label="Notes" rows={2} value={notes} onChange={(e) => setNotes(e.target.value)} />
          <div className="flex gap-2.5 pt-2">
            <Button type="button" variant="secondary" fullWidth onClick={() => setShowForm(false)}>Cancel</Button>
            <Button type="submit" fullWidth>{editing ? 'Update' : 'Add Customer'}</Button>
          </div>
        </form>
      </ModalSheet>

      {/* Customer Ledger Modal */}
      <ModalSheet
        open={Boolean(viewing)}
        onClose={() => setViewing(null)}
        title={viewing?.name || ''}
        subtitle={viewing ? `${viewing.mobile} • ${areaMap.get(viewing.areaId)?.name || viewing.city}` : ''}
        maxWidthClass="sm:max-w-xl"
      >
        {viewing && viewingLedger && (
          <div className="space-y-4">
            <div className="grid grid-cols-3 gap-2 text-center">
              <div className="rounded-xl bg-[#F2F6FB] p-2.5">
                <div className="text-[10.5px] font-semibold text-slate-500">Total Billed</div>
                <div className="text-sm font-extrabold text-[#0F2A4A] tabular-nums">{formatINR(viewingLedger.stats.totalPurchases)}</div>
              </div>
              <div className="rounded-xl bg-emerald-50 p-2.5">
                <div className="text-[10.5px] font-semibold text-emerald-700">Total Paid</div>
                <div className="text-sm font-extrabold text-emerald-700 tabular-nums">{formatINR(viewingLedger.stats.totalPaid)}</div>
              </div>
              <div className="rounded-xl bg-red-50 p-2.5">
                <div className="text-[10.5px] font-semibold text-red-600">Outstanding</div>
                <div className="text-sm font-extrabold text-red-600 tabular-nums">{formatINR(viewingLedger.stats.outstanding)}</div>
              </div>
            </div>

            {viewingLedger.stats.outstanding > 0 && (
              <Button variant="success" fullWidth size="sm" onClick={() => navigateTo('payments')}>
                Record Payment for {viewing.name}
              </Button>
            )}

            <div>
              <h4 className="text-xs font-bold text-slate-800 mb-2">Invoice Ledger ({viewingLedger.sales.length})</h4>
              {viewingLedger.sales.length === 0 ? (
                <p className="text-xs text-slate-400">No invoices yet.</p>
              ) : (
                <div className="space-y-1.5">
                  {viewingLedger.sales.map((s) => (
                    <div key={s.id} className="rounded-xl bg-slate-50 px-3 py-2 flex items-center justify-between text-xs">
                      <div>
                        <div className="font-bold text-[#0F2A4A]">{s.id}</div>
                        <div className="text-[10.5px] text-slate-500">{formatDateDDMMYYYY(s.saleDate)} • {s.paymentMethod}</div>
                      </div>
                      <div className="text-right">
                        <div className="font-extrabold tabular-nums">{formatINR(s.finalTotal)}</div>
                        <PaymentStatusBadge status={s.paymentStatus} />
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div>
              <h4 className="text-xs font-bold text-slate-800 mb-2">Payment History ({viewingLedger.payments.length})</h4>
              {viewingLedger.payments.length === 0 ? (
                <p className="text-xs text-slate-400">No payments logged yet.</p>
              ) : (
                <div className="space-y-1.5">
                  {viewingLedger.payments.map((p) => (
                    <div key={p.id} className="rounded-xl border border-emerald-100 bg-emerald-50/50 px-3 py-2 flex items-center justify-between text-xs">
                      <div>
                        <div className="font-bold text-emerald-800">{p.referenceId} • {p.paymentMethod}</div>
                        <div className="text-[10.5px] text-emerald-700/80">{formatDateDDMMYYYY(p.paymentDate)}</div>
                      </div>
                      <div className="font-extrabold text-emerald-700 tabular-nums">+{formatINR(p.amount)}</div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="flex gap-2 pt-2 border-t border-slate-100">
              <Button variant="outline" fullWidth onClick={() => { const c = viewing; setViewing(null); openEdit(c); }}>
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
        title="Delete Customer?"
        message={`Delete "${deleteTarget?.name}"? Customers with existing sales history cannot be deleted.`}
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
    </div>
  );
};
