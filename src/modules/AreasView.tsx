import React, { useMemo, useState } from 'react';
import { Edit2, MapPin, Plus, Trash2 } from 'lucide-react';
import { useApp } from '../context/AppContext';
import type { Area, DateRange } from '../types/models';
import { computeAreaPerformance } from '../utils/calculations';
import { formatINR, getDateRangeFromPreset } from '../utils/format';
import {
  Button,
  ConfirmDialog,
  DateFilterBar,
  EmptyState,
  ErrorBanner,
  InputField,
  ModalSheet,
} from '../components/ui/Primitives';

export const AreasView: React.FC = () => {
  const { state, saveArea, deleteArea } = useApp();
  const [dateRange, setDateRange] = useState<DateRange>(() => getDateRangeFromPreset('all'));
  const [showForm, setShowForm] = useState(false);
  const [editing, setEditing] = useState<Area | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<Area | null>(null);

  const [name, setName] = useState('');
  const [city, setCity] = useState('Local');
  const [deliveryDay, setDeliveryDay] = useState('');
  const [formError, setFormError] = useState<string | null>(null);

  const areaStats = useMemo(
    () => computeAreaPerformance(state.areas, state.customers, state.sales, dateRange),
    [state.areas, state.customers, state.sales, dateRange]
  );

  const openAdd = () => {
    setEditing(null);
    setFormError(null);
    setName('');
    setCity(state.businessProfile.city || 'Local');
    setDeliveryDay('');
    setShowForm(true);
  };

  const openEdit = (area: Area) => {
    setEditing(area);
    setFormError(null);
    setName(area.name);
    setCity(area.city);
    setDeliveryDay(area.deliveryDay || '');
    setShowForm(true);
  };

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    const res = saveArea({ id: editing?.id, name, city: city || 'Local', deliveryDay });
    if (!res.ok) {
      setFormError(res.error || 'Could not save area.');
      return;
    }
    setShowForm(false);
  };

  return (
    <div className="space-y-4 animate-fade-in-up">
      <div className="flex items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-extrabold text-slate-900">Areas</h2>
          <p className="text-xs text-slate-500">Sales & dues by area</p>
        </div>
        <Button onClick={openAdd}><Plus className="w-4 h-4" /> Add Area</Button>
      </div>

      <DateFilterBar range={dateRange} onChange={setDateRange} />

      {areaStats.length === 0 ? (
        <EmptyState
          icon={<MapPin className="w-6 h-6" />}
          title="No areas yet"
          description="Add roads or colonies where you sell."
          action={<Button onClick={openAdd}><Plus className="w-4 h-4" /> Add Area</Button>}
        />
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {areaStats.map((item) => (
            <div key={item.area.id} className="card-surface p-4 space-y-3">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <h3 className="text-sm font-extrabold text-slate-900">{item.area.name}</h3>
                  <p className="text-[11px] text-slate-500 mt-0.5">
                    {item.customerCount} shop(s) • {item.saleCount} bill(s)
                    {item.area.deliveryDay ? ` • ${item.area.deliveryDay}` : ''}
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
                  <div className="text-[10px] text-slate-500 font-semibold">Sold</div>
                  <div className="text-xs font-extrabold text-[#0F2A4A] tabular-nums">{formatINR(item.revenue)}</div>
                </div>
                <div className="rounded-xl bg-emerald-50 p-2">
                  <div className="text-[10px] text-emerald-700 font-semibold">Profit</div>
                  <div className="text-xs font-extrabold text-emerald-700 tabular-nums">{formatINR(item.grossProfit)}</div>
                </div>
                <div className="rounded-xl bg-red-50 p-2">
                  <div className="text-[10px] text-red-600 font-semibold">Due</div>
                  <div className="text-xs font-extrabold text-red-600 tabular-nums">{formatINR(item.outstanding)}</div>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      <ModalSheet open={showForm} onClose={() => setShowForm(false)} title={editing ? 'Edit Area' : 'Add Area'}>
        <form onSubmit={handleSave} className="space-y-3.5">
          {formError && <ErrorBanner message={formError} onDismiss={() => setFormError(null)} />}
          <InputField label="Area Name *" value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g., Main Road, Bus Stand" />
          <InputField label="Visit Day (optional)" value={deliveryDay} onChange={(e) => setDeliveryDay(e.target.value)} placeholder="e.g., Daily, Mon & Thu" />
          <div className="flex gap-2.5 pt-2">
            <Button type="button" variant="secondary" fullWidth onClick={() => setShowForm(false)}>Cancel</Button>
            <Button type="submit" fullWidth>{editing ? 'Save' : 'Add Area'}</Button>
          </div>
        </form>
      </ModalSheet>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        danger
        title="Delete Area?"
        message={`Delete "${deleteTarget?.name}"? Areas with shops cannot be deleted.`}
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
