import React, { useMemo, useState } from 'react';
import { Award, Edit2, MapPin, Plus, Trash2 } from 'lucide-react';
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { useApp } from '../context/AppContext';
import type { Area, DateRange } from '../types/models';
import { computeAreaPerformance } from '../utils/calculations';
import { formatINR, formatINRCompact, getDateRangeFromPreset } from '../utils/format';
import {
  Badge,
  Button,
  ConfirmDialog,
  DateFilterBar,
  EmptyState,
  ErrorBanner,
  InputField,
  ModalSheet,
  SectionHeader,
  TextAreaField,
} from '../components/ui/Primitives';

export const AreasView: React.FC = () => {
  const { state, saveArea, deleteArea } = useApp();
  const [dateRange, setDateRange] = useState<DateRange>(() => getDateRangeFromPreset('all'));
  const [showForm, setShowForm] = useState(false);
  const [editing, setEditing] = useState<Area | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<Area | null>(null);

  const [name, setName] = useState('');
  const [city, setCity] = useState('Pune');
  const [pincode, setPincode] = useState('');
  const [deliveryDay, setDeliveryDay] = useState('');
  const [notes, setNotes] = useState('');
  const [formError, setFormError] = useState<string | null>(null);

  const areaStats = useMemo(
    () => computeAreaPerformance(state.areas, state.customers, state.sales, dateRange),
    [state.areas, state.customers, state.sales, dateRange]
  );

  const topArea = useMemo(
    () => [...areaStats].sort((a, b) => b.grossProfit - a.grossProfit)[0],
    [areaStats]
  );

  const chartData = areaStats.map((a) => ({
    name: a.area.name,
    revenue: a.revenue,
    profit: a.grossProfit,
    outstanding: a.outstanding,
  }));

  const openAdd = () => {
    setEditing(null);
    setFormError(null);
    setName('');
    setCity(state.businessProfile.city || 'Pune');
    setPincode('');
    setDeliveryDay('');
    setNotes('');
    setShowForm(true);
  };

  const openEdit = (area: Area) => {
    setEditing(area);
    setFormError(null);
    setName(area.name);
    setCity(area.city);
    setPincode(area.pincode || '');
    setDeliveryDay(area.deliveryDay || '');
    setNotes(area.notes || '');
    setShowForm(true);
  };

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    const res = saveArea({ id: editing?.id, name, city, pincode, deliveryDay, notes });
    if (!res.ok) {
      setFormError(res.error || 'Could not save area.');
      return;
    }
    setShowForm(false);
  };

  return (
    <div className="space-y-4 animate-fade-in-up">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-extrabold text-slate-900">Area-Wise Sales Management</h2>
          <p className="text-xs text-slate-500">Compare revenue, profit & pending dues across selling areas</p>
        </div>
        <Button onClick={openAdd}><Plus className="w-4 h-4" /> Add Area</Button>
      </div>

      <DateFilterBar range={dateRange} onChange={setDateRange} />

      {topArea && topArea.grossProfit > 0 && (
        <div className="rounded-2xl bg-gradient-to-r from-[#0F2A4A] to-[#1E4D87] text-white p-4 flex items-center gap-3 shadow-md">
          <div className="w-11 h-11 rounded-2xl bg-amber-400/20 text-amber-300 flex items-center justify-center shrink-0">
            <Award className="w-6 h-6" />
          </div>
          <div className="flex-1 min-w-0">
            <div className="text-[11px] text-sky-200 font-semibold uppercase tracking-wide">Most Profitable Area</div>
            <div className="text-base font-extrabold">{topArea.area.name} ({topArea.area.city})</div>
            <div className="text-xs text-sky-100 mt-0.5">
              Revenue: {formatINR(topArea.revenue)} • Gross Profit: {formatINR(topArea.grossProfit)}
            </div>
          </div>
        </div>
      )}

      {/* Comparison Chart */}
      {chartData.length > 0 && (
        <div className="card-surface p-4">
          <SectionHeader title="Area Sales vs Gross Profit" />
          <div className="h-56 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={chartData} margin={{ top: 5, right: 8, left: -12, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                <XAxis dataKey="name" tick={{ fontSize: 10, fill: '#64748B' }} />
                <YAxis tickFormatter={(v) => formatINRCompact(v).replace('₹', '')} tick={{ fontSize: 10, fill: '#64748B' }} />
                <Tooltip formatter={(val: number) => formatINR(val)} />
                <Bar dataKey="revenue" name="Revenue" fill="#0F2A4A" radius={[4, 4, 0, 0]} />
                <Bar dataKey="profit" name="Gross Profit" fill="#0E9F6E" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      )}

      {areaStats.length === 0 ? (
        <EmptyState
          icon={<MapPin className="w-6 h-6" />}
          title="No selling areas yet"
          description="Add localities where you deliver products to track area-wise profitability."
          action={<Button onClick={openAdd}><Plus className="w-4 h-4" /> Add Area</Button>}
        />
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {areaStats.map((item) => (
            <div key={item.area.id} className="card-surface p-4 space-y-3">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <div className="flex items-center gap-2 flex-wrap">
                    <h3 className="text-sm font-extrabold text-slate-900">{item.area.name}</h3>
                    <Badge tone="navy">{item.area.city}</Badge>
                  </div>
                  <p className="text-[11px] text-slate-500 mt-0.5">
                    {item.customerCount} customer(s) • {item.saleCount} sale(s)
                    {item.area.deliveryDay ? ` • Route: ${item.area.deliveryDay}` : ''}
                  </p>
                </div>
                <div className="flex gap-1">
                  <button onClick={() => openEdit(item.area)} className="p-1.5 rounded-lg hover:bg-slate-100 text-slate-500 cursor-pointer">
                    <Edit2 className="w-3.5 h-3.5" />
                  </button>
                  <button onClick={() => setDeleteTarget(item.area)} className="p-1.5 rounded-lg hover:bg-red-50 text-red-500 cursor-pointer">
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
              <div className="grid grid-cols-3 gap-2 text-center">
                <div className="rounded-xl bg-[#F2F6FB] p-2">
                  <div className="text-[10px] text-slate-500 font-semibold">Revenue</div>
                  <div className="text-xs font-extrabold text-[#0F2A4A] tabular-nums">{formatINR(item.revenue)}</div>
                </div>
                <div className="rounded-xl bg-emerald-50 p-2">
                  <div className="text-[10px] text-emerald-700 font-semibold">Profit</div>
                  <div className="text-xs font-extrabold text-emerald-700 tabular-nums">{formatINR(item.grossProfit)}</div>
                </div>
                <div className="rounded-xl bg-red-50 p-2">
                  <div className="text-[10px] text-red-600 font-semibold">Pending</div>
                  <div className="text-xs font-extrabold text-red-600 tabular-nums">{formatINR(item.outstanding)}</div>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      <ModalSheet open={showForm} onClose={() => setShowForm(false)} title={editing ? 'Edit Selling Area' : 'Add Selling Area'}>
        <form onSubmit={handleSave} className="space-y-3.5">
          {formError && <ErrorBanner message={formError} onDismiss={() => setFormError(null)} />}
          <InputField label="Area / Locality Name *" value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g., Kothrud, Wakad" />
          <div className="grid grid-cols-2 gap-3">
            <InputField label="City *" value={city} onChange={(e) => setCity(e.target.value)} />
            <InputField label="Pincode" value={pincode} onChange={(e) => setPincode(e.target.value)} />
          </div>
          <InputField label="Delivery Schedule" value={deliveryDay} onChange={(e) => setDeliveryDay(e.target.value)} placeholder="e.g., Mon, Thu" />
          <TextAreaField label="Notes" rows={2} value={notes} onChange={(e) => setNotes(e.target.value)} />
          <div className="flex gap-2.5 pt-2">
            <Button type="button" variant="secondary" fullWidth onClick={() => setShowForm(false)}>Cancel</Button>
            <Button type="submit" fullWidth>{editing ? 'Save Changes' : 'Add Area'}</Button>
          </div>
        </form>
      </ModalSheet>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        danger
        title="Delete Area?"
        message={`Delete "${deleteTarget?.name}"? Areas with assigned customers cannot be deleted.`}
        confirmLabel="Delete"
        onCancel={() => setDeleteTarget(null)}
        onConfirm={() => {
          if (deleteTarget) {
            deleteArea(deleteTarget.id);
            setDeleteTarget(null);
          }
        }}
      />
    </div>
  );
};
