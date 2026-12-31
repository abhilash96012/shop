import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowDownCircle,
  ArrowUpCircle,
  Box,
  History,
  Plus,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import type { StockMovementType } from '../types/models';
import { computeInventorySummary } from '../utils/calculations';
import { formatDateDDMMYYYY, formatIndianNumber, formatINR, formatProductLabel, toISODate } from '../utils/format';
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

export const InventoryView: React.FC = () => {
  const { state, hasPermission, adjustStock, navFocusId, clearNavFocus } = useApp();
  const [tab, setTab] = useState<'levels' | 'movements' | 'alerts'>('levels');
  const [search, setSearch] = useState('');
  const [showAdjust, setShowAdjust] = useState(false);

  const [productId, setProductId] = useState(state.products[0]?.id || '');
  const [movementType, setMovementType] = useState<StockMovementType>('STOCK_IN');
  const [quantity, setQuantity] = useState(1);
  const [date, setDate] = useState(toISODate());
  const [reason, setReason] = useState('');
  const [formError, setFormError] = useState<string | null>(null);

  // Deep-link directly from stock alert notification to exact product
  useEffect(() => {
    if (!navFocusId) return;
    const prod = state.products.find((p) => p.id === navFocusId);
    if (prod) {
      setTab('alerts');
      setSearch(prod.name);
      setProductId(prod.id);
      setMovementType('STOCK_IN');
      setQuantity(0);
      setDate(toISODate());
      setReason('Restock low-stock item');
      setFormError(null);
      setShowAdjust(true);
      clearNavFocus();
    }
  }, [navFocusId, state.products, clearNavFocus]);

  if (!hasPermission('canManageInventory')) {
    return <AccessDeniedView moduleName="Inventory" />;
  }

  const invSummary = useMemo(() => computeInventorySummary(state.products), [state.products]);

  const filteredProducts = useMemo(() => {
    const q = search.trim().toLowerCase();
    return state.products
      .filter((p) => {
        if (tab === 'alerts' && p.stockQty > p.minStockLevel) return false;
        if (!q) return true;
        return p.name.toLowerCase().includes(q) || p.category.toLowerCase().includes(q) || (p.mrp ? String(p.mrp).includes(q) : false);
      })
      .sort((a, b) => a.stockQty - b.stockQty);
  }, [state.products, search, tab]);

  const filteredMovements = useMemo(() => {
    const q = search.trim().toLowerCase();
    return state.stockMovements.filter((m) => {
      if (!q) return true;
      return (
        m.productName.toLowerCase().includes(q) ||
        m.movementType.toLowerCase().includes(q) ||
        m.reason.toLowerCase().includes(q) ||
        (m.referenceId || '').toLowerCase().includes(q)
      );
    });
  }, [state.stockMovements, search]);

  const openAdjustModal = (presetProductId?: string, presetType?: StockMovementType) => {
    setFormError(null);
    setProductId(presetProductId || state.products[0]?.id || '');
    setMovementType(presetType || 'STOCK_IN');
    setQuantity(1);
    setDate(toISODate());
    setReason('');
    setShowAdjust(true);
  };

  const handleAdjust = (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    const direction =
      movementType === 'STOCK_IN' || movementType === 'RETURNED' ? 'in' : 'out';
    const res = adjustStock({
      productId,
      movementType,
      quantity,
      direction,
      date,
      reason,
    });
    if (!res.ok) {
      setFormError(res.error || 'Could not update stock.');
      return;
    }
    setShowAdjust(false);
  };

  return (
    <div className="space-y-4 animate-fade-in-up">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-extrabold text-slate-900">Stock</h2>
          <p className="text-xs text-slate-500">
            See what is left, add stock, or mark damaged items
          </p>
        </div>
        <Button onClick={() => openAdjustModal()}>
          <Plus className="w-4 h-4" /> Adjust Stock
        </Button>
      </div>

      {/* Valuation Summary */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
        <div className="card-surface p-3">
          <div className="text-[11px] font-semibold text-slate-500">Stock Cost Value</div>
          <div className="text-sm sm:text-base font-extrabold text-[#0F2A4A] tabular-nums mt-0.5">
            {formatINR(invSummary.totalStockValue)}
          </div>
        </div>
        <div className="card-surface p-3">
          <div className="text-[11px] font-semibold text-slate-500">If All Sold</div>
          <div className="text-sm sm:text-base font-extrabold text-emerald-700 tabular-nums mt-0.5">
            {formatINR(invSummary.potentialRetailValue)}
          </div>
        </div>
        <div className="card-surface p-3">
          <div className="text-[11px] font-semibold text-slate-500">Total Items</div>
          <div className="text-sm sm:text-base font-extrabold text-slate-900 tabular-nums mt-0.5">
            {formatIndianNumber(invSummary.totalStockUnits)}
          </div>
        </div>
        <div className="card-surface p-3">
          <div className="text-[11px] font-semibold text-slate-500">Need Restock</div>
          <div className="text-sm sm:text-base font-extrabold text-red-600 tabular-nums mt-0.5">
            {invSummary.outOfStockProducts.length} out • {invSummary.lowStockProducts.length} low
          </div>
        </div>
      </div>

      {/* Tabs + Search */}
      <div className="flex flex-col sm:flex-row gap-2.5 items-stretch sm:items-center">
        <div className="flex gap-1.5 bg-slate-200/70 p-1 rounded-xl shrink-0">
          {[
            { id: 'levels', label: 'Stock Levels', icon: Box },
            { id: 'alerts', label: `Alerts (${invSummary.lowStockProducts.length + invSummary.outOfStockProducts.length})`, icon: AlertTriangle },
            { id: 'movements', label: 'Movements', icon: History },
          ].map((t) => {
            const Icon = t.icon;
            return (
              <button
                key={t.id}
                onClick={() => setTab(t.id as typeof tab)}
                className={`flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                  tab === t.id ? 'bg-white text-[#0F2A4A] shadow-sm' : 'text-slate-600'
                }`}
              >
                <Icon className="w-3.5 h-3.5" /> {t.label}
              </button>
            );
          })}
        </div>
        <SearchBar value={search} onChange={setSearch} placeholder="Search product, movement, reference ID..." />
      </div>

      {tab === 'movements' ? (
        filteredMovements.length === 0 ? (
          <EmptyState
            icon={<History className="w-6 h-6" />}
            title="No stock movements found"
            description="Every purchase, sale, damage, return, and manual adjustment appears here."
          />
        ) : (
          <div className="space-y-2">
            {filteredMovements.map((m) => {
              const isIn = m.quantityChange >= 0;
              return (
                <div key={m.id} className="card-surface p-3.5 flex items-center gap-3">
                  <div
                    className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${
                      isIn ? 'bg-emerald-50 text-emerald-700' : 'bg-red-50 text-red-600'
                    }`}
                  >
                    {isIn ? <ArrowDownCircle className="w-5 h-5" /> : <ArrowUpCircle className="w-5 h-5" />}
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <span className="text-xs font-bold text-slate-900 truncate">{m.productName}</span>
                      <Badge tone={isIn ? 'green' : 'amber'}>{m.movementType.replace(/_/g, ' ')}</Badge>
                    </div>
                    <p className="text-[11px] text-slate-500 truncate mt-0.5">{m.reason}</p>
                    <p className="text-[10.5px] text-slate-400">
                      {formatDateDDMMYYYY(m.date)} {m.referenceId ? `• Ref: ${m.referenceId}` : ''}
                    </p>
                  </div>
                  <div className="text-right shrink-0">
                    <div className={`text-sm font-extrabold tabular-nums ${isIn ? 'text-emerald-700' : 'text-red-600'}`}>
                      {isIn ? `+${m.quantityChange}` : m.quantityChange}
                    </div>
                    <div className="text-[10.5px] text-slate-500">Bal: {m.balanceAfter}</div>
                  </div>
                </div>
              );
            })}
          </div>
        )
      ) : filteredProducts.length === 0 ? (
        <EmptyState
          icon={<Box className="w-6 h-6" />}
          title={tab === 'alerts' ? 'No low-stock alerts!' : 'No products found'}
          description={tab === 'alerts' ? 'Every item in your shop is well stocked.' : 'Add products first to manage stock.'}
        />
      ) : (
        <div className="space-y-2.5">
          {filteredProducts.map((p) => (
            <div key={p.id} className="card-surface p-3.5 flex flex-wrap items-center justify-between gap-3">
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="text-sm font-bold text-slate-900">{formatProductLabel(p.name, p.mrp)}</span>
                  <Badge tone={p.stockQty <= 0 ? 'red' : p.stockQty <= p.minStockLevel ? 'amber' : 'green'}>
                    {p.stockQty <= 0 ? 'Out of Stock' : p.stockQty <= p.minStockLevel ? 'Low Stock' : 'Healthy'}
                  </Badge>
                </div>
                <div className="text-[11px] text-slate-500 mt-0.5">
                  Min: {p.minStockLevel} {p.unit} • Buy: {formatINR(p.weightedAvgCost, true)} • Value: {formatINR(Math.max(0, p.stockQty) * p.weightedAvgCost)}
                </div>
              </div>
              <div className="flex items-center gap-2.5 shrink-0">
                <div className="text-right">
                  <div className="text-base font-extrabold text-[#0F2A4A] tabular-nums">{p.stockQty}</div>
                  <div className="text-[10px] text-slate-400">{p.unit}</div>
                </div>
                <Button size="sm" variant="outline" onClick={() => openAdjustModal(p.id, 'STOCK_IN')}>
                  + In
                </Button>
                <Button size="sm" variant="secondary" onClick={() => openAdjustModal(p.id, 'DAMAGED')}>
                  Adjust
                </Button>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Adjust Stock Modal */}
      <ModalSheet
        open={showAdjust}
        onClose={() => setShowAdjust(false)}
        title="Record Stock Movement"
        subtitle="Negative stock blocked unless owner enables override in Settings"
      >
        <form onSubmit={handleAdjust} className="space-y-3.5">
          {formError && <ErrorBanner message={formError} onDismiss={() => setFormError(null)} />}

          <SelectField label="Product *" value={productId} onChange={(e) => setProductId(e.target.value)}>
            {state.products.map((p) => (
              <option key={p.id} value={p.id}>
                {formatProductLabel(p.name, p.mrp)} (Current: {p.stockQty} {p.unit})
              </option>
            ))}
          </SelectField>

          <SelectField
            label="Movement Type *"
            value={movementType}
            onChange={(e) => setMovementType(e.target.value as StockMovementType)}
          >
            <option value="STOCK_IN">Stock-In (Add Stock)</option>
            <option value="RETURNED">Customer Returned Item (Add Stock)</option>
            <option value="STOCK_OUT">Stock-Out (Deduct Stock)</option>
            <option value="DAMAGED">Damaged / Defective (Deduct Stock)</option>
            <option value="ADJUSTMENT">Manual Count Adjustment (Deduct Stock)</option>
          </SelectField>

          <div className="grid grid-cols-2 gap-3">
            <InputField
              label="Quantity *"
              type="number"
              min="1"
              value={quantity === 0 ? '' : quantity}
              placeholder="0"
              onChange={(e) => setQuantity(e.target.value === '' ? 0 : Number(e.target.value))}
            />
            <InputField
              label="Date *"
              type="date"
              value={date}
              onChange={(e) => setDate(e.target.value)}
            />
          </div>

          <TextAreaField
            label="Reason *"
            rows={2}
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            placeholder="e.g., Damaged during transit, physical stock count mismatch..."
          />

          <div className="flex gap-2.5 pt-2">
            <Button type="button" variant="secondary" fullWidth onClick={() => setShowAdjust(false)}>Cancel</Button>
            <Button type="submit" fullWidth>Save Movement</Button>
          </div>
        </form>
      </ModalSheet>
    </div>
  );
};
