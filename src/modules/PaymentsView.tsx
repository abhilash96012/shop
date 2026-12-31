import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowDownLeft,
  ArrowUpRight,
  BellRing,
  CheckCircle2,
  History,
  MessageSquare,
  Wallet,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { PAYMENT_METHODS } from '../data/seedData';
import type { PaymentMethod } from '../types/models';
import { getActivePurchases, getActiveSales } from '../utils/calculations';
import { formatDateDDMMYYYY, formatINR, isOverdue, toISODate } from '../utils/format';
import { openWhatsAppMessage } from '../utils/whatsapp';
import {
  AccessDeniedView,
  Badge,
  Button,
  EmptyState,
  ErrorBanner,
  InputField,
  ModalSheet,
  SearchBar,
  SelectField,
  TextAreaField,
} from '../components/ui/Primitives';

interface PayModalTarget {
  direction: 'customer' | 'supplier';
  referenceId: string;
  partyName: string;
  pendingAmount: number;
}

export const PaymentsView: React.FC = () => {
  const { state, hasPermission, recordPayment, showToast, navFocusId, clearNavFocus } = useApp();
  const [tab, setTab] = useState<'customers' | 'suppliers' | 'history'>('customers');
  const [search, setSearch] = useState('');
  const [onlyOverdue, setOnlyOverdue] = useState(false);

  const [payTarget, setPayTarget] = useState<PayModalTarget | null>(null);
  const [amount, setAmount] = useState(0);
  const [paymentDate, setPaymentDate] = useState(toISODate());
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('UPI');
  const [notes, setNotes] = useState('');
  const [formError, setFormError] = useState<string | null>(null);

  // Deep-link directly from notification tap to exact receivable/payable bill
  useEffect(() => {
    if (!navFocusId) return;
    const sale = getActiveSales(state.sales).find((s) => s.id === navFocusId && s.pendingAmount > 0);
    if (sale) {
      setTab('customers');
      setOnlyOverdue(false);
      setSearch(sale.id);
      setPayTarget({
        direction: 'customer',
        referenceId: sale.id,
        partyName: sale.customerName,
        pendingAmount: sale.pendingAmount,
      });
      setAmount(sale.pendingAmount);
      setPaymentDate(toISODate());
      setPaymentMethod('UPI');
      setNotes('');
      setFormError(null);
      clearNavFocus();
      return;
    }
    const purchase = getActivePurchases(state.purchases).find((p) => p.id === navFocusId && p.pendingAmount > 0);
    if (purchase) {
      setTab('suppliers');
      setSearch(purchase.id);
      setPayTarget({
        direction: 'supplier',
        referenceId: purchase.id,
        partyName: purchase.supplierName,
        pendingAmount: purchase.pendingAmount,
      });
      setAmount(purchase.pendingAmount);
      setPaymentDate(toISODate());
      setPaymentMethod('UPI');
      setNotes('');
      setFormError(null);
      clearNavFocus();
    }
  }, [navFocusId, state.sales, state.purchases, clearNavFocus]);

  if (!hasPermission('canManagePayments')) {
    return <AccessDeniedView moduleName="Payments" />;
  }

  const pendingCustomerInvoices = useMemo(() => {
    const q = search.trim().toLowerCase();
    return getActiveSales(state.sales)
      .filter((s) => s.pendingAmount > 0)
      .filter((s) => (onlyOverdue ? isOverdue(s.dueDate, s.pendingAmount) : true))
      .filter((s) => (!q ? true : s.customerName.toLowerCase().includes(q) || s.id.toLowerCase().includes(q)))
      .sort((a, b) => (a.dueDate || '9999').localeCompare(b.dueDate || '9999'));
  }, [state.sales, search, onlyOverdue]);

  const pendingSupplierBills = useMemo(() => {
    const q = search.trim().toLowerCase();
    return getActivePurchases(state.purchases)
      .filter((p) => p.pendingAmount > 0)
      .filter((p) => (!q ? true : p.supplierName.toLowerCase().includes(q) || p.id.toLowerCase().includes(q)))
      .sort((a, b) => a.purchaseDate.localeCompare(b.purchaseDate));
  }, [state.purchases, search]);

  const totalReceivable = pendingCustomerInvoices.reduce((a, s) => a + s.pendingAmount, 0);
  const totalPayable = pendingSupplierBills.reduce((a, p) => a + p.pendingAmount, 0);
  const overdueCount = getActiveSales(state.sales).filter((s) => isOverdue(s.dueDate, s.pendingAmount)).length;

  const openPayModal = (target: PayModalTarget) => {
    setFormError(null);
    setPayTarget(target);
    setAmount(target.pendingAmount);
    setPaymentDate(toISODate());
    setPaymentMethod('UPI');
    setNotes('');
  };

  const handleRecord = (e: React.FormEvent) => {
    e.preventDefault();
    if (!payTarget) return;
    setFormError(null);
    const res = recordPayment({
      direction: payTarget.direction,
      referenceId: payTarget.referenceId,
      amount,
      paymentDate,
      paymentMethod,
      notes,
    });
    if (!res.ok) {
      setFormError(res.error || 'Could not record payment.');
      return;
    }
    setPayTarget(null);
  };

  const copyReminder = (customerId: string, customerName: string, invoiceId: string, balance: number) => {
    const cust = state.customers.find((c) => c.id === customerId);
    const msg = `Namaste ${customerName}, friendly reminder from ${state.businessProfile.shopName}. Balance of ${formatINR(balance)} is pending against bill ${invoiceId}.${state.businessProfile.upiId ? ` UPI: ${state.businessProfile.upiId}.` : ''} Thank you!`;
    openWhatsAppMessage(cust?.mobile, msg);
    showToast('Opening WhatsApp reminder...', 'info');
  };

  return (
    <div className="space-y-4 animate-fade-in-up">
      <div>
        <h2 className="text-lg font-extrabold text-slate-900">Dues & Payments</h2>
        <p className="text-xs text-slate-500">
          Money to collect from shops & money to pay suppliers
        </p>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-3 gap-2.5">
        <div className="card-surface p-3">
          <div className="text-[11px] font-semibold text-slate-500">To Receive</div>
          <div className="text-sm sm:text-base font-extrabold text-emerald-700 tabular-nums mt-0.5">
            {formatINR(totalReceivable)}
          </div>
          <div className="text-[10px] text-slate-400">{pendingCustomerInvoices.length} bills</div>
        </div>
        <div className="card-surface p-3">
          <div className="text-[11px] font-semibold text-slate-500">To Pay Suppliers</div>
          <div className="text-sm sm:text-base font-extrabold text-[#0F2A4A] tabular-nums mt-0.5">
            {formatINR(totalPayable)}
          </div>
          <div className="text-[10px] text-slate-400">{pendingSupplierBills.length} orders</div>
        </div>
        <div className="card-surface p-3">
          <div className="text-[11px] font-semibold text-slate-500">Overdue Bills</div>
          <div className="text-sm sm:text-base font-extrabold text-red-600 tabular-nums mt-0.5">
            {overdueCount}
          </div>
          <div className="text-[10px] text-red-500">Needs follow-up</div>
        </div>
      </div>

      {/* Tabs */}
      <div className="flex flex-col sm:flex-row gap-2.5">
        <div className="flex gap-1 bg-slate-200/70 p-1 rounded-xl shrink-0">
          <button
            onClick={() => setTab('customers')}
            className={`px-3 py-2 rounded-lg text-xs font-bold cursor-pointer flex items-center gap-1 ${tab === 'customers' ? 'bg-white text-[#0F2A4A] shadow-sm' : 'text-slate-600'}`}
          >
            <ArrowDownLeft className="w-3.5 h-3.5" /> Receivables
          </button>
          <button
            onClick={() => setTab('suppliers')}
            className={`px-3 py-2 rounded-lg text-xs font-bold cursor-pointer flex items-center gap-1 ${tab === 'suppliers' ? 'bg-white text-[#0F2A4A] shadow-sm' : 'text-slate-600'}`}
          >
            <ArrowUpRight className="w-3.5 h-3.5" /> Payables
          </button>
          <button
            onClick={() => setTab('history')}
            className={`px-3 py-2 rounded-lg text-xs font-bold cursor-pointer flex items-center gap-1 ${tab === 'history' ? 'bg-white text-[#0F2A4A] shadow-sm' : 'text-slate-600'}`}
          >
            <History className="w-3.5 h-3.5" /> History
          </button>
        </div>
        <SearchBar value={search} onChange={setSearch} placeholder="Search party or bill ID..." />
      </div>

      {tab === 'customers' && (
        <div className="space-y-2.5">
          <label className="inline-flex items-center gap-2 text-xs font-semibold text-slate-600 cursor-pointer">
            <input
              type="checkbox"
              checked={onlyOverdue}
              onChange={(e) => setOnlyOverdue(e.target.checked)}
              className="rounded border-slate-300"
            />
            Show overdue payments only
          </label>

          {pendingCustomerInvoices.length === 0 ? (
            <EmptyState
              icon={<CheckCircle2 className="w-6 h-6" />}
              title="All caught up!"
              description="No pending customer invoices matching your filter."
            />
          ) : (
            pendingCustomerInvoices.map((s) => {
              const overdue = isOverdue(s.dueDate, s.pendingAmount);
              return (
                <div key={s.id} className="card-surface p-3.5 space-y-2.5">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span className="text-sm font-bold text-slate-900">{s.customerName}</span>
                        {overdue && (
                          <Badge tone="red">
                            <BellRing className="w-3 h-3" /> Overdue
                          </Badge>
                        )}
                      </div>
                      <p className="text-[11px] text-slate-500 mt-0.5">
                        {s.id} • Bill: {formatINR(s.finalTotal)} • Paid: {formatINR(s.amountReceived)}
                      </p>
                      <p className="text-[10.5px] text-slate-400">
                        Due date: {s.dueDate ? formatDateDDMMYYYY(s.dueDate) : 'Not set'} • {s.areaName}
                      </p>
                    </div>
                    <div className="text-right shrink-0">
                      <div className="text-[10.5px] text-slate-400 font-semibold">Pending</div>
                      <div className={`text-base font-extrabold tabular-nums ${overdue ? 'text-red-600' : 'text-amber-700'}`}>
                        {formatINR(s.pendingAmount)}
                      </div>
                    </div>
                  </div>
                  <div className="flex gap-2">
                    <Button
                      variant="success"
                      size="sm"
                      fullWidth
                      onClick={() =>
                        openPayModal({
                          direction: 'customer',
                          referenceId: s.id,
                          partyName: s.customerName,
                          pendingAmount: s.pendingAmount,
                        })
                      }
                    >
                      <Wallet className="w-3.5 h-3.5" /> Record Payment
                    </Button>
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => copyReminder(s.customerId, s.customerName, s.id, s.pendingAmount)}
                      title="Send reminder on WhatsApp"
                    >
                      <MessageSquare className="w-3.5 h-3.5 text-emerald-700" /> WhatsApp
                    </Button>
                  </div>
                </div>
              );
            })
          )}
        </div>
      )}

      {tab === 'suppliers' && (
        <div className="space-y-2.5">
          {pendingSupplierBills.length === 0 ? (
            <EmptyState
              icon={<CheckCircle2 className="w-6 h-6" />}
              title="No supplier dues!"
              description="All confirmed purchases are paid in full."
            />
          ) : (
            pendingSupplierBills.map((p) => (
              <div key={p.id} className="card-surface p-3.5 space-y-2.5">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="text-sm font-bold text-slate-900">{p.supplierName}</div>
                    <p className="text-[11px] text-slate-500 mt-0.5">
                      {p.id} • {p.source} • Date: {formatDateDDMMYYYY(p.purchaseDate)}
                    </p>
                    <p className="text-[11px] text-slate-500">
                      Total: {formatINR(p.finalCost)} • Paid: {formatINR(p.amountPaid)}
                    </p>
                  </div>
                  <div className="text-right shrink-0">
                    <div className="text-[10.5px] text-slate-400 font-semibold">Payable</div>
                    <div className="text-base font-extrabold text-red-600 tabular-nums">
                      {formatINR(p.pendingAmount)}
                    </div>
                  </div>
                </div>
                <Button
                  size="sm"
                  fullWidth
                  onClick={() =>
                    openPayModal({
                      direction: 'supplier',
                      referenceId: p.id,
                      partyName: p.supplierName,
                      pendingAmount: p.pendingAmount,
                    })
                  }
                >
                  <Wallet className="w-3.5 h-3.5" /> Pay Supplier
                </Button>
              </div>
            ))
          )}
        </div>
      )}

      {tab === 'history' && (
        <div className="space-y-2">
          {state.payments.length === 0 ? (
            <EmptyState
              icon={<History className="w-6 h-6" />}
              title="No payments logged"
              description="Customer and supplier payments appear here chronologically."
            />
          ) : (
            state.payments
              .filter((p) => {
                const q = search.trim().toLowerCase();
                if (!q) return true;
                return p.partyName.toLowerCase().includes(q) || p.referenceId.toLowerCase().includes(q);
              })
              .map((p) => {
                const isCustomer = p.direction === 'customer';
                return (
                  <div key={p.id} className="card-surface p-3.5 flex items-center justify-between gap-3">
                    <div className="flex items-center gap-3 min-w-0">
                      <div className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${isCustomer ? 'bg-emerald-50 text-emerald-700' : 'bg-[#E6EEF7] text-[#0F2A4A]'}`}>
                        {isCustomer ? <ArrowDownLeft className="w-4.5 h-4.5" /> : <ArrowUpRight className="w-4.5 h-4.5" />}
                      </div>
                      <div className="min-w-0">
                        <div className="text-xs font-bold text-slate-900 truncate">{p.partyName}</div>
                        <div className="text-[11px] text-slate-500">
                          {p.referenceId} • {p.paymentMethod} • {formatDateDDMMYYYY(p.paymentDate)}
                        </div>
                      </div>
                    </div>
                    <div className={`text-sm font-extrabold tabular-nums shrink-0 ${isCustomer ? 'text-emerald-700' : 'text-[#0F2A4A]'}`}>
                      {isCustomer ? '+' : '-'}
                      {formatINR(p.amount)}
                    </div>
                  </div>
                );
              })
          )}
        </div>
      )}

      {/* Record Payment Modal */}
      <ModalSheet
        open={Boolean(payTarget)}
        onClose={() => setPayTarget(null)}
        title={payTarget?.direction === 'customer' ? 'Receive Customer Payment' : 'Record Supplier Payment'}
        subtitle={payTarget ? `${payTarget.partyName} • ${payTarget.referenceId}` : ''}
      >
        {payTarget && (
          <form onSubmit={handleRecord} className="space-y-3.5">
            {formError && <ErrorBanner message={formError} onDismiss={() => setFormError(null)} />}
            <div className="rounded-xl bg-slate-50 p-3 flex justify-between items-center text-xs">
              <span className="text-slate-600 font-semibold">Remaining Balance</span>
              <span className="text-base font-extrabold text-[#0F2A4A] tabular-nums">{formatINR(payTarget.pendingAmount, true)}</span>
            </div>
            <InputField
              label="Amount (₹) *"
              type="number"
              min="1"
              max={payTarget.pendingAmount}
              step="0.01"
              value={amount}
              onChange={(e) => setAmount(Number(e.target.value))}
            />
            <div className="grid grid-cols-2 gap-3">
              <InputField
                label="Payment Date *"
                type="date"
                value={paymentDate}
                onChange={(e) => setPaymentDate(e.target.value)}
              />
              <SelectField
                label="Method *"
                value={paymentMethod}
                onChange={(e) => setPaymentMethod(e.target.value as PaymentMethod)}
              >
                {PAYMENT_METHODS.filter((m) => m !== 'Credit').map((m) => (
                  <option key={m} value={m}>{m}</option>
                ))}
              </SelectField>
            </div>
            <TextAreaField label="Notes / UTR / Ref" rows={2} value={notes} onChange={(e) => setNotes(e.target.value)} />
            <div className="flex gap-2.5 pt-2">
              <Button type="button" variant="secondary" fullWidth onClick={() => setPayTarget(null)}>Cancel</Button>
              <Button type="submit" variant={payTarget.direction === 'customer' ? 'success' : 'primary'} fullWidth>
                Save Payment
              </Button>
            </div>
          </form>
        )}
      </ModalSheet>
    </div>
  );
};
