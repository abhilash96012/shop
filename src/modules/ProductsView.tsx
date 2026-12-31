import React, { useMemo, useState } from 'react';
import {
  ChevronDown,
  ChevronUp,
  Edit2,
  History,
  Package,
  Plus,
  RotateCcw,
  ShoppingBag,
  ShoppingCart,
  Trash2,
  TrendingUp,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { PRODUCT_CATEGORIES, PURCHASE_SOURCES } from '../data/seedData';
import type { Product, PurchaseSource } from '../types/models';
import { computeProductPerformance } from '../utils/calculations';
import { formatDateDDMMYYYY, formatDateTime, formatINR } from '../utils/format';
import {
  AccessDeniedView,
  Badge,
  Button,
  ConfirmDialog,
  EmptyState,
  ErrorBanner,
  InputField,
  ModalSheet,
  SearchBar,
  SelectField,
  TextAreaField,
} from '../components/ui/Primitives';

type StockTab = 'all' | 'in_stock' | 'low_stock' | 'out_of_stock' | 'top_selling' | 'slow_moving';

export const ProductsView: React.FC = () => {
  const {
    state,
    hasPermission,
    saveProduct,
    deleteProduct,
    restoreDeletedProduct,
    permanentlyDeleteProduct,
    emptyProductBin,
    navigateTo,
    showToast,
  } = useApp();
  const [showBin, setShowBin] = useState(false);
  const [confirmEmptyBin, setConfirmEmptyBin] = useState(false);
  const [binError, setBinError] = useState<string | null>(null);
  const deletedProducts = state.deletedProducts || [];
  const [showMoreFields, setShowMoreFields] = useState(false);
  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('ALL');
  const [stockTab, setStockTab] = useState<StockTab>('all');
  const [sortBy, setSortBy] = useState<'name' | 'price_asc' | 'price_desc' | 'qty_asc' | 'qty_desc'>('name');

  const [showForm, setShowForm] = useState(false);
  const [editing, setEditing] = useState<Product | null>(null);
  const [viewing, setViewing] = useState<Product | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<Product | null>(null);

  // Form fields
  const [name, setName] = useState('');
  const [sku, setSku] = useState('');
  const [category, setCategory] = useState(PRODUCT_CATEGORIES[0]);
  const [brand, setBrand] = useState('');
  const [description, setDescription] = useState('');
  const [unit, setUnit] = useState('');
  const [purchasePrice, setPurchasePrice] = useState(0);
  const [sellingPrice, setSellingPrice] = useState(0);
  const [stockQty, setStockQty] = useState(0);
  const [minStockLevel, setMinStockLevel] = useState(0);
  const [supplierId, setSupplierId] = useState(state.suppliers[0]?.id || '');
  const [purchaseSource, setPurchaseSource] = useState<PurchaseSource>('Amazon');
  const [imageUrl, setImageUrl] = useState('');
  const [formError, setFormError] = useState<string | null>(null);

  if (!hasPermission('canManageProducts')) {
    return <AccessDeniedView moduleName="Products" />;
  }

  const perfList = useMemo(
    () => computeProductPerformance(state.products, state.sales),
    [state.products, state.sales]
  );
  const unitsSoldMap = useMemo(() => {
    const map = new Map<string, number>();
    perfList.forEach((p) => map.set(p.product.id, p.unitsSold));
    return map;
  }, [perfList]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    let list = state.products.filter((p) => {
      if (categoryFilter !== 'ALL' && p.category !== categoryFilter) return false;
      if (q) {
        const hit =
          p.name.toLowerCase().includes(q) ||
          p.brand.toLowerCase().includes(q) ||
          p.category.toLowerCase().includes(q) ||
          (p.sku || '').toLowerCase().includes(q);
        if (!hit) return false;
      }
      const sold = unitsSoldMap.get(p.id) || 0;
      if (stockTab === 'in_stock') return p.stockQty > p.minStockLevel;
      if (stockTab === 'low_stock') return p.stockQty > 0 && p.stockQty <= p.minStockLevel;
      if (stockTab === 'out_of_stock') return p.stockQty <= 0;
      if (stockTab === 'top_selling') return sold >= 8;
      if (stockTab === 'slow_moving') return sold < 5;
      return true;
    });

    if (sortBy === 'price_asc') list = [...list].sort((a, b) => a.sellingPrice - b.sellingPrice);
    else if (sortBy === 'price_desc') list = [...list].sort((a, b) => b.sellingPrice - a.sellingPrice);
    else if (sortBy === 'qty_asc') list = [...list].sort((a, b) => a.stockQty - b.stockQty);
    else if (sortBy === 'qty_desc') list = [...list].sort((a, b) => b.stockQty - a.stockQty);
    else if (stockTab === 'top_selling') {
      list = [...list].sort((a, b) => (unitsSoldMap.get(b.id) || 0) - (unitsSoldMap.get(a.id) || 0));
    } else {
      list = [...list].sort((a, b) => a.name.localeCompare(b.name));
    }
    return list;
  }, [state.products, search, categoryFilter, stockTab, sortBy, unitsSoldMap]);

  const openAdd = () => {
    setEditing(null);
    setFormError(null);
    setShowMoreFields(false);
    setName('');
    setSku('');
    setCategory(PRODUCT_CATEGORIES[0]);
    setBrand('');
    setDescription('');
    setUnit('');
    setPurchasePrice(0);
    setSellingPrice(0);
    setStockQty(0);
    setMinStockLevel(0);
    setSupplierId(state.suppliers[0]?.id || '');
    setPurchaseSource('Amazon');
    setImageUrl('');
    setShowForm(true);
  };

  const openEdit = (p: Product) => {
    setEditing(p);
    setFormError(null);
    setName(p.name);
    setSku(p.sku || '');
    setCategory(p.category);
    setBrand(p.brand);
    setDescription(p.description);
    setUnit(p.unit);
    setPurchasePrice(p.purchasePrice);
    setSellingPrice(p.sellingPrice);
    setStockQty(p.stockQty);
    setMinStockLevel(p.minStockLevel);
    setSupplierId(p.supplierId);
    setPurchaseSource(p.purchaseSource);
    setImageUrl(p.imageUrl || '');
    setShowForm(true);
  };

  const handleImagePick = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setFormError(null);
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        // Resize to lightweight thumbnail (~15-25 KB) so localStorage & cloud sync stay fast
        const maxSize = 320;
        let w = img.width;
        let h = img.height;
        if (w > h && w > maxSize) {
          h = Math.round((h * maxSize) / w);
          w = maxSize;
        } else if (h > maxSize) {
          w = Math.round((w * maxSize) / h);
          h = maxSize;
        }
        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d');
        if (ctx) {
          ctx.drawImage(img, 0, 0, w, h);
          setImageUrl(canvas.toDataURL('image/jpeg', 0.72));
        } else {
          setImageUrl(String(reader.result || ''));
        }
      };
      img.src = String(reader.result || '');
    };
    reader.readAsDataURL(file);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    const res = saveProduct({
      id: editing?.id,
      name,
      sku,
      category,
      brand,
      description,
      unit,
      purchasePrice,
      sellingPrice,
      stockQty,
      minStockLevel,
      supplierId,
      purchaseSource,
      imageUrl: imageUrl || undefined,
    });
    if (!res.ok) {
      setFormError(res.error || 'Could not save product.');
      return;
    }
    setShowForm(false);
  };

  const viewingPurchaseHistory = useMemo(() => {
    if (!viewing) return [];
    return state.purchases
      .filter((p) => p.items.some((i) => i.productId === viewing.id))
      .map((p) => ({
        purchase: p,
        item: p.items.find((i) => i.productId === viewing.id)!,
      }));
  }, [viewing, state.purchases]);

  const viewingSalesHistory = useMemo(() => {
    if (!viewing) return [];
    return state.sales
      .filter((s) => s.items.some((i) => i.productId === viewing.id))
      .map((s) => ({
        sale: s,
        item: s.items.find((i) => i.productId === viewing.id)!,
      }));
  }, [viewing, state.sales]);

  const TABS: { id: StockTab; label: string }[] = [
    { id: 'all', label: 'All' },
    { id: 'in_stock', label: 'In Stock' },
    { id: 'low_stock', label: 'Low Stock' },
    { id: 'out_of_stock', label: 'Out of Stock' },
    { id: 'top_selling', label: 'Most Selling' },
    { id: 'slow_moving', label: 'Slow Moving' },
  ];

  return (
    <div className="space-y-4 animate-fade-in-up">
      <div className="flex items-center justify-between gap-2">
        <div>
          <h2 className="text-lg font-extrabold text-slate-900">Products & Stock</h2>
          <p className="text-xs text-slate-500">{state.products.length} items</p>
        </div>
        <div className="flex items-center gap-1.5 flex-wrap justify-end">
          <Button variant="outline" size="sm" onClick={() => { setBinError(null); setShowBin(true); }}>
            <Trash2 className="w-3.5 h-3.5 text-slate-600" />
            Bin{deletedProducts.length > 0 ? ` (${deletedProducts.length})` : ''}
          </Button>
          <Button variant="outline" size="sm" onClick={() => navigateTo('inventory')}>
            <History className="w-3.5 h-3.5" /> Log
          </Button>
          <Button size="sm" onClick={openAdd}>
            <Plus className="w-4 h-4" /> Add
          </Button>
        </div>
      </div>

      {/* Filters */}
      <div className="space-y-2.5">
        <div className="flex flex-col sm:flex-row gap-2">
          <SearchBar value={search} onChange={setSearch} placeholder="Search product, brand, SKU..." />
          <div className="grid grid-cols-2 gap-2 sm:w-80">
            <select
              value={categoryFilter}
              onChange={(e) => setCategoryFilter(e.target.value)}
              className="h-11 rounded-xl border border-slate-200 bg-white px-2.5 text-xs font-semibold"
            >
              <option value="ALL">All Categories</option>
              {PRODUCT_CATEGORIES.map((c) => (
                <option key={c} value={c}>{c}</option>
              ))}
            </select>
            <select
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as typeof sortBy)}
              className="h-11 rounded-xl border border-slate-200 bg-white px-2.5 text-xs font-semibold"
            >
              <option value="name">Sort: Name</option>
              <option value="price_asc">Price: Low → High</option>
              <option value="price_desc">Price: High → Low</option>
              <option value="qty_asc">Stock: Low → High</option>
              <option value="qty_desc">Stock: High → Low</option>
            </select>
          </div>
        </div>

        <div className="flex gap-1.5 overflow-x-auto pb-1">
          {TABS.map((t) => (
            <button
              key={t.id}
              onClick={() => setStockTab(t.id)}
              className={`px-3 py-1.5 rounded-full text-xs font-semibold whitespace-nowrap cursor-pointer transition-all ${
                stockTab === t.id
                  ? 'bg-[#0F2A4A] text-white'
                  : 'bg-white text-slate-600 border border-slate-200 hover:bg-slate-50'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>
      </div>

      {/* Product Cards */}
      {filtered.length === 0 ? (
        <EmptyState
          icon={<Package className="w-6 h-6" />}
          title="No products matched"
          description="Try another filter or add a new product to your catalogue."
          action={<Button onClick={openAdd}><Plus className="w-4 h-4" /> Add Product</Button>}
        />
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {filtered.map((p) => {
            const sold = unitsSoldMap.get(p.id) || 0;
            const margin = p.sellingPrice - p.weightedAvgCost;
            return (
              <div
                key={p.id}
                onClick={() => setViewing(p)}
                className="card-surface p-3.5 flex gap-3 hover:border-[#0F2A4A]/30 cursor-pointer transition-all"
              >
                <div className="w-16 h-16 rounded-2xl bg-[#F2F6FB] border border-slate-200 flex items-center justify-center shrink-0 overflow-hidden">
                  {p.imageUrl ? (
                    <img src={p.imageUrl} alt={p.name} className="w-full h-full object-cover" />
                  ) : (
                    <Package className="w-7 h-7 text-[#0F2A4A]/60" />
                  )}
                </div>
                <div className="flex-1 min-w-0">
                  <div className="flex items-start justify-between gap-2">
                    <h3 className="text-sm font-bold text-slate-900 line-clamp-1">{p.name}</h3>
                    <Badge tone={p.stockQty <= 0 ? 'red' : p.stockQty <= p.minStockLevel ? 'amber' : 'green'}>
                      {p.stockQty <= 0 ? 'Out' : `${p.stockQty} ${p.unit}`}
                    </Badge>
                  </div>
                  <p className="text-[11px] text-slate-500 mt-0.5 truncate">
                    {p.brand || 'Generic'} • {p.category} • {p.purchaseSource}
                  </p>
                  <div className="flex flex-wrap items-center justify-between gap-2 mt-2">
                    <div className="flex items-center gap-3 text-xs">
                      <div>
                        <span className="text-slate-400">Buy: </span>
                        <span className="font-bold text-slate-700 tabular-nums">{formatINR(p.weightedAvgCost)}</span>
                      </div>
                      <div>
                        <span className="text-slate-400">Sell: </span>
                        <span className="font-extrabold text-[#0F2A4A] tabular-nums">{formatINR(p.sellingPrice)}</span>
                      </div>
                    </div>
                    <span className="text-[10.5px] font-bold text-emerald-700 inline-flex items-center gap-1">
                      <TrendingUp className="w-3 h-3" /> +{formatINR(margin)}/u • {sold} sold
                    </span>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Add / Edit Product Modal */}
      <ModalSheet
        open={showForm}
        onClose={() => setShowForm(false)}
        title={editing ? 'Edit Product' : 'Add New Product'}
        maxWidthClass="sm:max-w-xl"
      >
        <form onSubmit={handleSubmit} className="space-y-3.5">
          {formError && <ErrorBanner message={formError} onDismiss={() => setFormError(null)} />}

          <InputField label="Product Name *" value={name} onChange={(e) => setName(e.target.value)} placeholder="Enter product name" />

          <SelectField label="Category" value={category} onChange={(e) => setCategory(e.target.value)}>
            {PRODUCT_CATEGORIES.map((c) => <option key={c} value={c}>{c}</option>)}
          </SelectField>

          <div className="grid grid-cols-2 gap-3">
            <InputField
              label="Buy Price (₹) *"
              type="number"
              min="0"
              step="0.01"
              placeholder="0"
              value={purchasePrice === 0 ? '' : purchasePrice}
              onChange={(e) => setPurchasePrice(e.target.value === '' ? 0 : Number(e.target.value))}
            />
            <InputField
              label="Sell Price (₹) *"
              type="number"
              min="0"
              step="0.01"
              placeholder="0"
              value={sellingPrice === 0 ? '' : sellingPrice}
              onChange={(e) => setSellingPrice(e.target.value === '' ? 0 : Number(e.target.value))}
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <InputField
              label={editing ? 'Available Stock' : 'Opening Stock'}
              type="number"
              min="0"
              placeholder="0"
              value={stockQty === 0 ? '' : stockQty}
              onChange={(e) => setStockQty(e.target.value === '' ? 0 : Number(e.target.value))}
            />
            <InputField
              label="Low Stock Alert At"
              type="number"
              min="0"
              placeholder="0"
              value={minStockLevel === 0 ? '' : minStockLevel}
              onChange={(e) => setMinStockLevel(e.target.value === '' ? 0 : Number(e.target.value))}
            />
          </div>

          {/* Compact Photo Picker (auto-compressed for fast storage & cloud sync) */}
          <div className="flex items-center gap-3">
            <div className="w-14 h-14 rounded-2xl bg-[#F2F6FB] border border-slate-200 flex items-center justify-center overflow-hidden shrink-0">
              {imageUrl ? (
                <img src={imageUrl} alt="Product preview" className="w-full h-full object-cover" />
              ) : (
                <Package className="w-6 h-6 text-[#0F2A4A]/50" />
              )}
            </div>
            <div className="flex items-center gap-2 flex-wrap">
              <label className="px-3 py-2 rounded-xl border border-slate-200 bg-white text-xs font-bold text-[#0F2A4A] hover:bg-slate-50 cursor-pointer">
                {imageUrl ? 'Change Photo' : 'Add Photo (optional)'}
                <input type="file" accept="image/*" onChange={handleImagePick} className="hidden" />
              </label>
              {imageUrl && (
                <button
                  type="button"
                  onClick={() => setImageUrl('')}
                  className="px-2.5 py-2 rounded-xl text-xs font-bold text-red-600 hover:bg-red-50 cursor-pointer"
                >
                  Remove
                </button>
              )}
            </div>
          </div>

          <button
            type="button"
            onClick={() => setShowMoreFields((v) => !v)}
            className="w-full py-1.5 text-xs font-bold text-slate-500 flex items-center justify-center gap-1 cursor-pointer"
          >
            {showMoreFields ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
            {showMoreFields ? 'Hide extra details' : 'Unit, supplier or source (optional)'}
          </button>

          {showMoreFields && (
            <div className="space-y-3 pt-1">
              <div className="grid grid-cols-2 gap-3">
                <InputField label="Unit" value={unit} onChange={(e) => setUnit(e.target.value)} placeholder="Pcs / Pack / Bottle" />
                <SelectField label="Bought From" value={purchaseSource} onChange={(e) => setPurchaseSource(e.target.value as PurchaseSource)}>
                  {PURCHASE_SOURCES.map((s) => <option key={s} value={s}>{s}</option>)}
                </SelectField>
              </div>
              <SelectField label="Default Supplier" value={supplierId} onChange={(e) => setSupplierId(e.target.value)}>
                {state.suppliers.length === 0 && <option value="">None</option>}
                {state.suppliers.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
              </SelectField>
            </div>
          )}

          <div className="flex gap-2.5 pt-2">
            <Button type="button" variant="secondary" fullWidth onClick={() => setShowForm(false)}>Cancel</Button>
            <Button type="submit" fullWidth>{editing ? 'Save Changes' : 'Add Product'}</Button>
          </div>
        </form>
      </ModalSheet>

      {/* Product Detail Modal with Purchase & Sales History */}
      <ModalSheet
        open={Boolean(viewing)}
        onClose={() => setViewing(null)}
        title={viewing?.name || ''}
        subtitle={viewing ? `${viewing.brand} • ${viewing.category} • SKU: ${viewing.sku || 'N/A'}` : ''}
        maxWidthClass="sm:max-w-xl"
      >
        {viewing && (
          <div className="space-y-4">
            <div className="grid grid-cols-3 gap-2 text-center">
              <div className="rounded-xl bg-slate-50 p-2.5">
                <div className="text-[10.5px] text-slate-500 font-semibold">Buy Cost</div>
                <div className="text-sm font-extrabold text-slate-900 tabular-nums">{formatINR(viewing.weightedAvgCost, true)}</div>
              </div>
              <div className="rounded-xl bg-[#F2F6FB] p-2.5">
                <div className="text-[10.5px] text-slate-500 font-semibold">Sell Price</div>
                <div className="text-sm font-extrabold text-[#0F2A4A] tabular-nums">{formatINR(viewing.sellingPrice)}</div>
              </div>
              <div className="rounded-xl bg-emerald-50 p-2.5">
                <div className="text-[10.5px] text-emerald-700 font-semibold">In Stock</div>
                <div className="text-sm font-extrabold text-emerald-700 tabular-nums">{viewing.stockQty} {viewing.unit}</div>
              </div>
            </div>

            {viewing.description && <p className="text-xs text-slate-600">{viewing.description}</p>}

            <div>
              <h4 className="text-xs font-bold text-slate-800 mb-2 flex items-center gap-1.5">
                <ShoppingCart className="w-3.5 h-3.5 text-[#0F2A4A]" /> Purchase History ({viewingPurchaseHistory.length})
              </h4>
              {viewingPurchaseHistory.length === 0 ? (
                <p className="text-xs text-slate-400">No purchase entries recorded yet.</p>
              ) : (
                <div className="space-y-1.5">
                  {viewingPurchaseHistory.map(({ purchase, item }) => (
                    <div key={`${purchase.id}_${item.id}`} className="flex justify-between items-center text-xs bg-slate-50 rounded-lg px-3 py-2">
                      <div>
                        <div className="font-bold text-slate-800">{purchase.supplierName} ({purchase.source})</div>
                        <div className="text-[10.5px] text-slate-500">{purchase.id} • {formatDateDDMMYYYY(purchase.purchaseDate)}</div>
                      </div>
                      <div className="text-right">
                        <div className="font-bold">{item.quantity} {viewing.unit}</div>
                        <div className="text-[10.5px] text-slate-500">@ {formatINR(item.effectiveUnitCost, true)}</div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div>
              <h4 className="text-xs font-bold text-slate-800 mb-2 flex items-center gap-1.5">
                <ShoppingBag className="w-3.5 h-3.5 text-emerald-700" /> Sales History ({viewingSalesHistory.length})
              </h4>
              {viewingSalesHistory.length === 0 ? (
                <p className="text-xs text-slate-400">No sales recorded yet.</p>
              ) : (
                <div className="space-y-1.5">
                  {viewingSalesHistory.map(({ sale, item }) => (
                    <div key={`${sale.id}_${item.id}`} className="flex justify-between items-center text-xs bg-slate-50 rounded-lg px-3 py-2">
                      <div>
                        <div className="font-bold text-slate-800">{sale.customerName} ({sale.areaName})</div>
                        <div className="text-[10.5px] text-slate-500">{sale.id} • {formatDateDDMMYYYY(sale.saleDate)}</div>
                      </div>
                      <div className="text-right">
                        <div className="font-bold text-emerald-700">{item.quantity} {viewing.unit}</div>
                        <div className="text-[10.5px] text-slate-500">@ {formatINR(item.sellingPrice)}</div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="flex gap-2 pt-2 border-t border-slate-100">
              <Button
                variant="outline"
                fullWidth
                onClick={() => {
                  const p = viewing;
                  setViewing(null);
                  openEdit(p);
                }}
              >
                <Edit2 className="w-4 h-4" /> Edit Product
              </Button>
              <Button
                variant="danger"
                onClick={() => setDeleteTarget(viewing)}
              >
                <Trash2 className="w-4 h-4" />
              </Button>
            </div>
          </div>
        )}
      </ModalSheet>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        danger
        title="Move Product to Bin?"
        message={`"${deleteTarget?.name}" will move to the Deleted Products Bin so you can restore it anytime. Products used in bills or purchases cannot be deleted.`}
        confirmLabel="Move to Bin"
        onCancel={() => setDeleteTarget(null)}
        onConfirm={() => {
          if (deleteTarget) {
            const res = deleteProduct(deleteTarget.id);
            setDeleteTarget(null);
            if (res.ok) {
              setViewing(null);
            } else {
              showToast(res.error || 'Could not delete product.', 'error');
            }
          }
        }}
      />

      {/* Deleted Products Bin Modal */}
      <ModalSheet
        open={showBin}
        onClose={() => setShowBin(false)}
        title={`Deleted Products Bin (${deletedProducts.length})`}
        subtitle="Restore products anytime or delete forever"
        maxWidthClass="sm:max-w-lg"
      >
        <div className="space-y-3">
          {binError && <ErrorBanner message={binError} onDismiss={() => setBinError(null)} />}

          {deletedProducts.length === 0 ? (
            <EmptyState
              icon={<Trash2 className="w-6 h-6" />}
              title="Bin is empty"
              description="Deleted products are saved here safely so you can restore them anytime."
            />
          ) : (
            <>
              <div className="space-y-2">
                {deletedProducts.map((rec) => (
                  <div key={rec.id} className="rounded-2xl border border-slate-200 bg-slate-50 p-3 space-y-2 text-xs">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span className="font-extrabold text-slate-900">{rec.product.name}</span>
                          {rec.product.category && <Badge tone="slate">{rec.product.category}</Badge>}
                        </div>
                        <div className="text-[10.5px] text-slate-500 mt-0.5">
                          Stock: {rec.product.stockQty} {rec.product.unit} • Deleted: {formatDateTime(rec.deletedAt)}
                        </div>
                        <div className="text-[10.5px] text-slate-600 mt-0.5">
                          Buy: {formatINR(rec.product.purchasePrice, true)} • Sell: {formatINR(rec.product.sellingPrice)}
                        </div>
                      </div>
                    </div>
                    <div className="flex gap-2 pt-1">
                      <Button
                        variant="success"
                        size="sm"
                        fullWidth
                        onClick={() => {
                          setBinError(null);
                          const res = restoreDeletedProduct(rec.id);
                          if (!res.ok) setBinError(res.error || 'Could not restore product.');
                        }}
                      >
                        <RotateCcw className="w-3.5 h-3.5" /> Restore
                      </Button>
                      <Button
                        variant="danger"
                        size="sm"
                        onClick={() => permanentlyDeleteProduct(rec.id)}
                      >
                        <Trash2 className="w-3.5 h-3.5" /> Delete Forever
                      </Button>
                    </div>
                  </div>
                ))}
              </div>
              <Button variant="outline" size="sm" fullWidth onClick={() => setConfirmEmptyBin(true)}>
                <Trash2 className="w-3.5 h-3.5 text-red-600" /> Empty Bin ({deletedProducts.length})
              </Button>
            </>
          )}
        </div>
      </ModalSheet>

      <ConfirmDialog
        open={confirmEmptyBin}
        danger
        title="Empty Deleted Products Bin?"
        message="This permanently removes all products inside the bin. They cannot be restored after this."
        confirmLabel="Empty Bin"
        onCancel={() => setConfirmEmptyBin(false)}
        onConfirm={() => {
          emptyProductBin();
          setConfirmEmptyBin(false);
        }}
      />
    </div>
  );
};
