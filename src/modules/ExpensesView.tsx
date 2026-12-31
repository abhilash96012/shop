import React, { useMemo, useState } from 'react';
import {
  Edit2,
  Plus,
  ReceiptIndianRupee,
  Trash2,
  Upload,
} from 'lucide-react';
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { useApp } from '../context/AppContext';
import { EXPENSE_CATEGORIES, PAYMENT_METHODS } from '../data/seedData';
import type { DateRange, Expense, ExpenseCategory, PaymentMethod } from '../types/models';
import { computeExpenseByCategory } from '../utils/calculations';
import {
  formatDateDDMMYYYY,
  formatINR,
  formatINRCompact,
  getDateRangeFromPreset,
  isDateInRange,
  roundCurrency,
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
  SearchBar,
  SectionHeader,
  SelectField,
  TextAreaField,
} from '../components/ui/Primitives';

export const ExpensesView: React.FC = () => {
  const { state, hasPermission, saveExpense, deleteExpense } = useApp();
  const [dateRange, setDateRange] = useState<DateRange>(() => getDateRangeFromPreset('this_month'));
  const [categoryFilter, setCategoryFilter] = useState('ALL');
  const [search, setSearch] = useState('');

  const [showForm, setShowForm] = useState(false);
  const [editing, setEditing] = useState<Expense | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<Expense | null>(null);

  const [category, setCategory] = useState<ExpenseCategory>('Transportation');
  const [description, setDescription] = useState('');
  const [amount, setAmount] = useState(0);
  const [date, setDate] = useState(toISODate());
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('Cash');
  const [receiptFileName, setReceiptFileName] = useState('');
  const [receiptDataUrl, setReceiptDataUrl] = useState('');
  const [notes, setNotes] = useState('');
  const [formError, setFormError] = useState<string | null>(null);

  if (!hasPermission('canManageExpenses')) {
    return <AccessDeniedView moduleName="Expenses" />;
  }

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return state.expenses
      .filter((e) => {
        if (!isDateInRange(e.date, dateRange)) return false;
        if (categoryFilter !== 'ALL' && e.category !== categoryFilter) return false;
        if (q && !e.description.toLowerCase().includes(q) && !e.category.toLowerCase().includes(q)) return false;
        return true;
      })
      .sort((a, b) => b.date.localeCompare(a.date));
  }, [state.expenses, dateRange, categoryFilter, search]);

  const totalFiltered = roundCurrency(filtered.reduce((a, e) => a + e.amount, 0));
  const todayTotal = roundCurrency(
    state.expenses.filter((e) => e.date === toISODate()).reduce((a, e) => a + e.amount, 0)
  );
  const categoryBreakdown = useMemo(
    () => computeExpenseByCategory(state.expenses, dateRange),
    [state.expenses, dateRange]
  );

  const openAdd = () => {
    setEditing(null);
    setFormError(null);
    setCategory('Transportation');
    setDescription('');
    setAmount(0);
    setDate(toISODate());
    setPaymentMethod('Cash');
    setReceiptFileName('');
    setReceiptDataUrl('');
    setNotes('');
    setShowForm(true);
  };

  const openEdit = (e: Expense) => {
    setEditing(e);
    setFormError(null);
    setCategory(e.category);
    setDescription(e.description);
    setAmount(e.amount);
    setDate(e.date);
    setPaymentMethod(e.paymentMethod);
    setReceiptFileName(e.receiptFileName || '');
    setReceiptDataUrl(e.receiptDataUrl || '');
    setNotes(e.notes || '');
    setShowForm(true);
  };

  const handleReceiptPick = (ev: React.ChangeEvent<HTMLInputElement>) => {
    const file = ev.target.files?.[0];
    if (!file) return;
    if (file.size > 1.2 * 1024 * 1024) {
      setFormError('Receipt file must be under 1.2 MB.');
      return;
    }
    setReceiptFileName(file.name);
    const reader = new FileReader();
    reader.onload = () => setReceiptDataUrl(String(reader.result || ''));
    reader.readAsDataURL(file);
  };

  const handleSave = (ev: React.FormEvent) => {
    ev.preventDefault();
    const res = saveExpense({
      id: editing?.id,
      category,
      description,
      amount,
      date,
      paymentMethod,
      receiptFileName,
      receiptDataUrl,
      notes,
    });
    if (!res.ok) {
      setFormError(res.error || 'Could not save expense.');
      return;
    }
    setShowForm(false);
  };

  return (
    <div className="space-y-4 animate-fade-in-up">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-extrabold text-slate-900">Expenses</h2>
          <p className="text-xs text-slate-500">Petrol, bags, rent & daily costs</p>
        </div>
        <Button onClick={openAdd}><Plus className="w-4 h-4" /> Add Expense</Button>
      </div>

      <div className="grid grid-cols-2 gap-2.5">
        <div className="card-surface p-3.5">
          <div className="text-[11px] font-semibold text-slate-500">Selected Period Total</div>
          <div className="text-lg font-extrabold text-amber-700 tabular-nums mt-0.5">{formatINR(totalFiltered)}</div>
          <div className="text-[10.5px] text-slate-400">{filtered.length} entries</div>
        </div>
        <div className="card-surface p-3.5">
          <div className="text-[11px] font-semibold text-slate-500">Today&apos;s Expenses</div>
          <div className="text-lg font-extrabold text-[#0F2A4A] tabular-nums mt-0.5">{formatINR(todayTotal)}</div>
        </div>
      </div>

      <DateFilterBar range={dateRange} onChange={setDateRange} />

      {categoryBreakdown.length >= 4 && (
        <div className="card-surface p-4">
          <SectionHeader title="By Category" />
          <div className="h-44 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={categoryBreakdown} margin={{ top: 5, right: 8, left: -12, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                <XAxis dataKey="category" tick={{ fontSize: 9.5, fill: '#64748B' }} />
                <YAxis tickFormatter={(v) => formatINRCompact(v).replace('₹', '')} tick={{ fontSize: 10, fill: '#64748B' }} />
                <Tooltip formatter={(val: number) => formatINR(val)} />
                <Bar dataKey="amount" name="Spend" fill="#D97706" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      )}

      <div className="flex flex-col sm:flex-row gap-2">
        <SearchBar value={search} onChange={setSearch} placeholder="Search description or category..." />
        <select
          value={categoryFilter}
          onChange={(e) => setCategoryFilter(e.target.value)}
          className="h-11 rounded-xl border border-slate-200 bg-white px-3 text-xs font-semibold sm:w-52"
        >
          <option value="ALL">All Categories</option>
          {EXPENSE_CATEGORIES.map((c) => <option key={c} value={c}>{c}</option>)}
        </select>
      </div>

      {filtered.length === 0 ? (
        <EmptyState
          icon={<ReceiptIndianRupee className="w-6 h-6" />}
          title="No expenses found"
          description="Record business operating expenses to keep your net profit accurate."
          action={<Button onClick={openAdd}><Plus className="w-4 h-4" /> Add Expense</Button>}
        />
      ) : (
        <div className="space-y-2.5">
          {filtered.map((e) => (
            <div key={e.id} className="card-surface p-3.5 flex items-center justify-between gap-3">
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-1.5 flex-wrap mb-0.5">
                  <Badge tone="amber">{e.category}</Badge>
                  <span className="text-[10.5px] text-slate-400">{e.id}</span>
                </div>
                <div className="text-sm font-bold text-slate-900 truncate">{e.description}</div>
                <div className="text-[11px] text-slate-500 mt-0.5">
                  {formatDateDDMMYYYY(e.date)} • {e.paymentMethod}
                  {e.receiptFileName ? ` • 📎 ${e.receiptFileName}` : ''}
                </div>
                {e.notes && (
                  <div className="text-[10.5px] text-amber-800 bg-amber-50 border border-amber-100 rounded-md px-1.5 py-0.5 mt-1 inline-block max-w-full truncate">
                    Note: {e.notes}
                  </div>
                )}
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <div className="text-sm font-extrabold text-red-600 tabular-nums">{formatINR(e.amount)}</div>
                <button onClick={() => openEdit(e)} className="p-1.5 rounded-lg hover:bg-slate-100 text-slate-500 cursor-pointer">
                  <Edit2 className="w-3.5 h-3.5" />
                </button>
                <button onClick={() => setDeleteTarget(e)} className="p-1.5 rounded-lg hover:bg-red-50 text-red-500 cursor-pointer">
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      <ModalSheet open={showForm} onClose={() => setShowForm(false)} title={editing ? 'Edit Expense' : 'Add Expense'}>
        <form onSubmit={handleSave} className="space-y-3.5">
          {formError && <ErrorBanner message={formError} onDismiss={() => setFormError(null)} />}
          <SelectField label="Category *" value={category} onChange={(e) => setCategory(e.target.value as ExpenseCategory)}>
            {EXPENSE_CATEGORIES.map((c) => <option key={c} value={c}>{c}</option>)}
          </SelectField>
          <InputField label="Description *" value={description} onChange={(e) => setDescription(e.target.value)} placeholder="What was it for?" />
          <div className="grid grid-cols-2 gap-3">
            <InputField label="Amount (₹) *" type="number" min="1" step="0.01" placeholder="0" value={amount === 0 ? '' : amount} onChange={(e) => setAmount(e.target.value === '' ? 0 : Number(e.target.value))} />
            <InputField label="Date *" type="date" value={date} onChange={(e) => setDate(e.target.value)} />
          </div>
          <SelectField label="Payment Method" value={paymentMethod} onChange={(e) => setPaymentMethod(e.target.value as PaymentMethod)}>
            {PAYMENT_METHODS.filter((m) => m !== 'Credit').map((m) => <option key={m} value={m}>{m}</option>)}
          </SelectField>
          <label className="flex items-center justify-center gap-2 h-11 rounded-xl border-2 border-dashed border-slate-300 bg-slate-50 text-xs font-semibold text-slate-600 cursor-pointer">
            <Upload className="w-4 h-4" />
            <span>{receiptFileName || 'Upload receipt photo (optional)'}</span>
            <input type="file" accept="image/*,.pdf" onChange={handleReceiptPick} className="hidden" />
          </label>
          <TextAreaField label="Notes" rows={2} value={notes} onChange={(e) => setNotes(e.target.value)} />
          <div className="flex gap-2.5 pt-2">
            <Button type="button" variant="secondary" fullWidth onClick={() => setShowForm(false)}>Cancel</Button>
            <Button type="submit" fullWidth>{editing ? 'Save Changes' : 'Add Expense'}</Button>
          </div>
        </form>
      </ModalSheet>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        danger
        title="Delete Expense?"
        message={`Delete "${deleteTarget?.description}" (${formatINR(deleteTarget?.amount || 0)})?`}
        confirmLabel="Delete"
        onCancel={() => setDeleteTarget(null)}
        onConfirm={() => {
          if (deleteTarget) {
            deleteExpense(deleteTarget.id);
            setDeleteTarget(null);
          }
        }}
      />
    </div>
  );
};
