import React, { useMemo, useState } from 'react';
import {
  ChevronDown,
  ChevronUp,
  Edit2,
  FileSpreadsheet,
  FileText,
  History,
  ListChecks,
  MessageCircle,
  Package,
  Plus,
  RotateCcw,
  ScanBarcode,
  ShoppingBag,
  ShoppingCart,
  Trash2,
  TrendingUp,
  Upload,
} from 'lucide-react';
import * as XLSX from 'xlsx';
import { useApp } from '../context/AppContext';
import { BarcodeScannerModal } from '../components/BarcodeScannerModal';
import { PRODUCT_CATEGORIES, PURCHASE_SOURCES } from '../data/seedData';
import type { Product, PurchaseSource } from '../types/models';
import { computeProductPerformance } from '../utils/calculations';
import { exportToExcel, exportToPDF } from '../utils/export';
import { formatDateDDMMYYYY, formatDateTime, formatINR, formatProductLabel } from '../utils/format';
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
    bulkUpdateProductPrices,
    deleteProduct,
    restoreDeletedProduct,
    permanentlyDeleteProduct,
    emptyProductBin,
    navigateTo,
    showToast,
  } = useApp();
  const [scanMode, setScanMode] = useState<'search' | 'form' | null>(null);
  const [showBulkPrices, setShowBulkPrices] = useState(false);
  const [bulkSearch, setBulkSearch] = useState('');
  const [bulkEdits, setBulkEdits] = useState<
    Record<string, { mrp: string; buy: string; sell: string }>
  >({});
  const [showBin, setShowBin] = useState(false);
  const [confirmEmptyBin, setConfirmEmptyBin] = useState(false);
  const [binError, setBinError] = useState<string | null>(null);
  const deletedProducts = state.deletedProducts || [];
  const [showReorder, setShowReorder] = useState(false);
  const [reorderQtys, setReorderQtys] = useState<Record<string, number>>({});
  const [reorderSupplierId, setReorderSupplierId] = useState('');
  const [showPriceList, setShowPriceList] = useState(false);
  const [priceListInStockOnly, setPriceListInStockOnly] = useState(false);
  const [priceListSearch, setPriceListSearch] = useState('');
  const [showCustomCat, setShowCustomCat] = useState(false);
  const [customCatName, setCustomCatName] = useState('');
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
  const [pcsPerBox, setPcsPerBox] = useState<number>(0);
  const [mrp, setMrp] = useState<number>(0);
  const [purchasePrice, setPurchasePrice] = useState(0);
  const [sellingPrice, setSellingPrice] = useState(0);
  const [stockQty, setStockQty] = useState(0);
  const [minStockLevel, setMinStockLevel] = useState(0);
  const [supplierId, setSupplierId] = useState(state.suppliers[0]?.id || '');
  const [purchaseSource, setPurchaseSource] = useState<PurchaseSource>('Amazon');
  const [imageUrl, setImageUrl] = useState('');
  const [formError, setFormError] = useState<string | null>(null);

  const allCategories = useMemo(() => {
    const seen = new Set<string>();
    const list: string[] = [];
    for (const c of [
      ...PRODUCT_CATEGORIES,
      ...state.products.map((p) => p.category),
      ...(category ? [category] : []),
    ]) {
      const clean = (c || '').trim();
      if (!clean) continue;
      const key = clean.toLowerCase();
      if (!seen.has(key)) {
        seen.add(key);
        list.push(clean);
      }
    }
    return list;
  }, [state.products, category]);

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
          (p.sku || '').toLowerCase().includes(q) ||
          (p.mrp ? String(p.mrp).includes(q) : false);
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
    setPcsPerBox(0);
    setMrp(0);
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
    setPcsPerBox(p.pcsPerBox || 0);
    setMrp(p.mrp || 0);
    setPurchasePrice(p.purchasePrice);
    setSellingPrice(p.sellingPrice);
    setStockQty(p.stockQty);
    setMinStockLevel(p.minStockLevel);
    setSupplierId(p.supplierId);
    setPurchaseSource(p.purchaseSource);
    setImageUrl(p.imageUrl || '');
    setShowForm(true);
  };

  /** 1-tap shortcut to add the same product with a different MRP & price */
  const openAddAnotherMrp = (p: Product) => {
    setEditing(null);
    setFormError(null);
    setShowMoreFields(false);
    setName(p.name);
    setSku('');
    setCategory(p.category);
    setBrand(p.brand);
    setDescription(p.description);
    setUnit(p.unit);
    setPcsPerBox(p.pcsPerBox || 0);
    setMrp(0);
    setPurchasePrice(0);
    setSellingPrice(0);
    setStockQty(0);
    setMinStockLevel(p.minStockLevel);
    setSupplierId(p.supplierId);
    setPurchaseSource(p.purchaseSource);
    setImageUrl(p.imageUrl || '');
    setViewing(null);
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
      mrp: mrp > 0 ? mrp : undefined,
      pcsPerBox: pcsPerBox > 0 ? pcsPerBox : undefined,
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

  const lowOrOutProducts = useMemo(
    () =>
      state.products
        .filter((p) => p.stockQty <= p.minStockLevel)
        .sort((a, b) => a.stockQty - b.stockQty),
    [state.products]
  );

  const openReorderList = () => {
    const defaults: Record<string, number> = {};
    for (const p of lowOrOutProducts) {
      defaults[p.id] = Math.max(p.minStockLevel * 2 - p.stockQty, 10);
    }
    setReorderQtys(defaults);
    setReorderSupplierId(state.suppliers[0]?.id || '');
    setShowReorder(true);
  };

  const priceListProducts = useMemo(() => {
    const q = priceListSearch.trim().toLowerCase();
    return [...state.products]
      .filter((p) => (!priceListInStockOnly || p.stockQty > 0))
      .filter((p) => (!q ? true : p.name.toLowerCase().includes(q) || p.category.toLowerCase().includes(q)))
      .sort((a, b) => a.name.localeCompare(b.name));
  }, [state.products, priceListInStockOnly, priceListSearch]);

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

      {/* Quick Tools Strip: Reorder List + Price List + Bulk Prices */}
      <div className="grid grid-cols-3 gap-2">
        <button
          type="button"
          onClick={openReorderList}
          className="card-surface px-2 py-2.5 flex items-center justify-center gap-1 text-[11.5px] font-bold text-[#0F2A4A] hover:border-[#0F2A4A]/30 cursor-pointer whitespace-nowrap"
        >
          <ListChecks className="w-3.5 h-3.5 text-amber-600 shrink-0" />
          Reorder{lowOrOutProducts.length > 0 ? ` (${lowOrOutProducts.length})` : ''}
        </button>
        <button
          type="button"
          onClick={() => {
            setPriceListSearch('');
            setShowPriceList(true);
          }}
          className="card-surface px-2 py-2.5 flex items-center justify-center gap-1 text-[11.5px] font-bold text-[#0F2A4A] hover:border-[#0F2A4A]/30 cursor-pointer whitespace-nowrap"
        >
          <FileText className="w-3.5 h-3.5 text-emerald-700 shrink-0" />
          Price List
        </button>
        <button
          type="button"
          onClick={() => {
            setBulkSearch('');
            setBulkEdits({});
            setShowBulkPrices(true);
          }}
          className="card-surface px-2 py-2.5 flex items-center justify-center gap-1 text-[11.5px] font-bold text-[#0F2A4A] hover:border-[#0F2A4A]/30 cursor-pointer whitespace-nowrap"
        >
          <Edit2 className="w-3.5 h-3.5 text-[#0F2A4A] shrink-0" />
          Bulk Prices
        </button>
      </div>

      {/* Filters */}
      <div className="space-y-2.5">
        <div className="flex flex-col sm:flex-row gap-2">
          <div className="flex items-center gap-2 flex-1">
            <SearchBar value={search} onChange={setSearch} placeholder="Search product, MRP, barcode..." />
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="h-11 px-3 shrink-0"
              onClick={() => setScanMode('search')}
              title="Scan product barcode"
            >
              <ScanBarcode className="w-4 h-4 text-[#0F2A4A]" />
            </Button>
          </div>
          <div className="grid grid-cols-2 gap-2 sm:w-80">
            <select
              value={categoryFilter}
              onChange={(e) => setCategoryFilter(e.target.value)}
              className="h-11 rounded-xl border border-slate-200 bg-white px-2.5 text-xs font-semibold"
            >
              <option value="ALL">All Categories</option>
              {allCategories.map((c) => (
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
                    <h3 className="text-sm font-bold text-slate-900 line-clamp-1">
                      {p.name}
                      {p.mrp ? <span className="ml-1.5 text-[11px] font-bold text-slate-500">MRP {formatINR(p.mrp)}</span> : null}
                    </h3>
                    <Badge tone={p.stockQty <= 0 ? 'red' : p.stockQty <= p.minStockLevel ? 'amber' : 'green'}>
                      {p.stockQty <= 0 ? 'Out' : `${p.stockQty} ${p.unit}`}
                    </Badge>
                  </div>
                  <p className="text-[11px] text-slate-500 mt-0.5 truncate">
                    {p.brand || 'Generic'} • {p.category} • {p.purchaseSource}{p.pcsPerBox ? ` • ${p.pcsPerBox}/box` : ''}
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

          <div className="space-y-2">
            <div className="flex items-end gap-2">
              <div className="flex-1 min-w-0">
                <SelectField label="Category" value={category} onChange={(e) => setCategory(e.target.value)}>
                  {allCategories.map((c) => <option key={c} value={c}>{c}</option>)}
                </SelectField>
              </div>
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="h-11 shrink-0"
                onClick={() => {
                  setCustomCatName('');
                  setShowCustomCat((v) => !v);
                }}
              >
                <Plus className="w-3.5 h-3.5" /> New
              </Button>
            </div>
            {showCustomCat && (
              <div className="flex items-center gap-2 rounded-xl border border-[#0F2A4A]/20 bg-[#F2F6FB] p-2.5">
                <input
                  type="text"
                  value={customCatName}
                  onChange={(e) => setCustomCatName(e.target.value)}
                  placeholder="Type category (e.g., Cold Drinks)"
                  className="flex-1 h-9 rounded-lg border border-slate-200 bg-white px-2.5 text-xs font-semibold"
                />
                <Button
                  type="button"
                  size="sm"
                  variant="success"
                  onClick={() => {
                    const clean = customCatName.trim();
                    if (!clean) return;
                    setCategory(clean);
                    setCustomCatName('');
                    setShowCustomCat(false);
                  }}
                >
                  Use
                </Button>
              </div>
            )}
          </div>

          <div className="grid grid-cols-3 gap-2.5">
            <InputField
              label="MRP (₹)"
              type="number"
              min="0"
              step="0.01"
              placeholder="e.g., 10"
              value={mrp === 0 ? '' : mrp}
              onChange={(e) => setMrp(e.target.value === '' ? 0 : Number(e.target.value))}
            />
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
              <div className="flex items-end gap-2">
                <div className="flex-1 min-w-0">
                  <InputField
                    label="Barcode / SKU (optional)"
                    value={sku}
                    onChange={(e) => setSku(e.target.value)}
                    placeholder="Scan or type barcode"
                  />
                </div>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="h-11 px-3 shrink-0"
                  onClick={() => setScanMode('form')}
                  title="Scan barcode into SKU"
                >
                  <ScanBarcode className="w-4 h-4 text-[#0F2A4A]" /> Scan
                </Button>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <InputField label="Unit" value={unit} onChange={(e) => setUnit(e.target.value)} placeholder="Pcs / Pack / Bottle" />
                <InputField
                  label="Pcs / Box (auto-fills)"
                  type="number"
                  min="1"
                  placeholder="e.g., 12"
                  value={pcsPerBox === 0 ? '' : pcsPerBox}
                  onChange={(e) => setPcsPerBox(e.target.value === '' ? 0 : Math.max(0, Number(e.target.value)))}
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <SelectField label="Bought From" value={purchaseSource} onChange={(e) => setPurchaseSource(e.target.value as PurchaseSource)}>
                  {PURCHASE_SOURCES.map((s) => <option key={s} value={s}>{s}</option>)}
                </SelectField>
                <SelectField label="Default Supplier" value={supplierId} onChange={(e) => setSupplierId(e.target.value)}>
                  {state.suppliers.length === 0 && <option value="">None</option>}
                  {state.suppliers.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
                </SelectField>
              </div>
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
        title={viewing ? formatProductLabel(viewing.name, viewing.mrp) : ''}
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

            <div className="space-y-2 pt-2 border-t border-slate-100">
              <Button
                variant="secondary"
                size="sm"
                fullWidth
                onClick={() => openAddAnotherMrp(viewing)}
              >
                <Plus className="w-4 h-4" /> Add Same Item (Different MRP / Price)
              </Button>
              <div className="flex gap-2">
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
                          <span className="font-extrabold text-slate-900">{formatProductLabel(rec.product.name, rec.product.mrp)}</span>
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

      {/* Low-Stock Reorder List Modal */}
      <ModalSheet
        open={showReorder}
        onClose={() => setShowReorder(false)}
        title={`Reorder List (${lowOrOutProducts.length})`}
        subtitle="Send low-stock order straight to supplier on WhatsApp"
        maxWidthClass="sm:max-w-lg"
      >
        {lowOrOutProducts.length === 0 ? (
          <EmptyState
            icon={<ListChecks className="w-6 h-6" />}
            title="All stock looks good!"
            description="No products are currently low or out of stock."
          />
        ) : (
          <div className="space-y-3">
            {state.suppliers.length > 0 && (
              <SelectField
                label="Send To Supplier"
                value={reorderSupplierId}
                onChange={(e) => setReorderSupplierId(e.target.value)}
              >
                <option value="">Pick any contact on WhatsApp</option>
                {state.suppliers.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}{s.contactNumber ? ` (${s.contactNumber})` : ''}
                  </option>
                ))}
              </SelectField>
            )}

            <div className="space-y-2 max-h-72 overflow-y-auto pr-0.5">
              {lowOrOutProducts.map((p) => (
                <div
                  key={p.id}
                  className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 flex items-center justify-between gap-2 text-xs"
                >
                  <div className="min-w-0">
                    <div className="font-bold text-slate-900 truncate">{formatProductLabel(p.name, p.mrp)}</div>
                    <div className="text-[10.5px] text-slate-500">
                      Left: <span className={p.stockQty <= 0 ? 'text-red-600 font-bold' : 'text-amber-700 font-bold'}>{p.stockQty} {p.unit}</span> (alert at {p.minStockLevel})
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <span className="text-[10.5px] text-slate-500 font-semibold">Order:</span>
                    <input
                      type="number"
                      min="0"
                      value={reorderQtys[p.id] ?? 0}
                      onChange={(e) =>
                        setReorderQtys((prev) => ({
                          ...prev,
                          [p.id]: Math.max(0, Number(e.target.value) || 0),
                        }))
                      }
                      className="w-16 h-9 rounded-lg border border-slate-300 bg-white px-2 text-center font-extrabold tabular-nums"
                    />
                  </div>
                </div>
              ))}
            </div>

            <div className="grid grid-cols-2 gap-2 pt-1">
              <Button
                variant="outline"
                size="sm"
                onClick={() => {
                  const rows = lowOrOutProducts
                    .filter((p) => (reorderQtys[p.id] || 0) > 0)
                    .map((p) => ({
                      Item: p.name,
                      'MRP (₹)': p.mrp || '',
                      'Current Stock': p.stockQty,
                      'Order Qty': reorderQtys[p.id] || 0,
                      Unit: p.unit,
                      'Pcs/Box': p.pcsPerBox || '',
                    }));
                  exportToExcel('Reorder List', 'low_stock_reorder', rows);
                  showToast('Reorder Excel downloaded!', 'success');
                }}
              >
                <FileSpreadsheet className="w-4 h-4 text-emerald-700" /> Excel
              </Button>
              <Button
                variant="success"
                size="sm"
                onClick={() => {
                  const supplier = state.suppliers.find((s) => s.id === reorderSupplierId);
                  const chosen = lowOrOutProducts.filter((p) => (reorderQtys[p.id] || 0) > 0);
                  if (chosen.length === 0) {
                    showToast('Enter at least one order qty.', 'error');
                    return;
                  }
                  const lines = chosen
                    .map((p) => `• ${formatProductLabel(p.name, p.mrp)} — ${reorderQtys[p.id]} ${p.unit || 'pcs'}`)
                    .join('\n');
                  const msg = `*${state.businessProfile.shopName} — Stock Order*\n\nPlease send these items:\n${lines}\n\nThank you!`;
                  openWhatsAppMessage(supplier?.contactNumber, msg);
                  showToast('Opening WhatsApp...', 'info');
                }}
              >
                <MessageCircle className="w-4 h-4" /> Send Order
              </Button>
            </div>
          </div>
        )}
      </ModalSheet>

      {/* Shareable Customer Price List Modal */}
      <ModalSheet
        open={showPriceList}
        onClose={() => setShowPriceList(false)}
        title={`Price List (${priceListProducts.length})`}
        subtitle="Share selling rates on WhatsApp, Excel or PDF"
        maxWidthClass="sm:max-w-lg"
      >
        <div className="space-y-3">
          <div className="flex items-center gap-2">
            <SearchBar value={priceListSearch} onChange={setPriceListSearch} placeholder="Filter items..." />
            <button
              type="button"
              onClick={() => setPriceListInStockOnly((v) => !v)}
              className={`h-11 px-3 rounded-xl text-xs font-bold border whitespace-nowrap cursor-pointer ${
                priceListInStockOnly
                  ? 'bg-[#0F2A4A] text-white border-[#0F2A4A]'
                  : 'bg-white text-slate-600 border-slate-200'
              }`}
            >
              In Stock
            </button>
          </div>

          {priceListProducts.length === 0 ? (
            <EmptyState
              icon={<FileText className="w-6 h-6" />}
              title="No products to list"
              description="Add products or adjust your filter to generate a price list."
            />
          ) : (
            <>
              <div className="rounded-2xl border border-slate-200 overflow-hidden max-h-72 overflow-y-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-[#0F2A4A] text-white sticky top-0">
                    <tr>
                      <th className="px-3 py-2 font-bold">Item</th>
                      <th className="px-3 py-2 font-bold text-right">Pack</th>
                      <th className="px-3 py-2 font-bold text-right">Rate</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {priceListProducts.map((p, idx) => (
                      <tr key={p.id} className={idx % 2 === 1 ? 'bg-slate-50/70' : 'bg-white'}>
                        <td className="px-3 py-2 font-bold text-slate-900">{formatProductLabel(p.name, p.mrp)}</td>
                        <td className="px-3 py-2 text-right text-slate-500">
                          {p.pcsPerBox ? `${p.pcsPerBox}/box` : p.unit || 'pc'}
                        </td>
                        <td className="px-3 py-2 text-right font-extrabold text-[#0F2A4A] tabular-nums">
                          {formatINR(p.sellingPrice)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <div className="grid grid-cols-3 gap-2">
                <Button
                  variant="success"
                  size="sm"
                  onClick={() => {
                    const lines = priceListProducts
                      .map((p) => `• ${formatProductLabel(p.name, p.mrp)} — ${formatINR(p.sellingPrice)}${p.unit ? ` / ${p.unit}` : ''}${p.pcsPerBox ? ` (${p.pcsPerBox}/box)` : ''}`)
                      .join('\n');
                    const msg = `*${state.businessProfile.shopName} — Rate List*\n\n${lines}${state.businessProfile.mobile ? `\n\nOrder: ${state.businessProfile.mobile}` : ''}`;
                    openWhatsAppMessage(undefined, msg);
                    showToast('Opening WhatsApp...', 'info');
                  }}
                >
                  <MessageCircle className="w-3.5 h-3.5" /> WhatsApp
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => {
                    exportToExcel(
                      'Price List',
                      'shop_price_list',
                      priceListProducts.map((p) => ({
                        Item: p.name,
                        'MRP (₹)': p.mrp || '',
                        Category: p.category,
                        Unit: p.unit,
                        'Pcs/Box': p.pcsPerBox || '',
                        'Rate (₹)': p.sellingPrice,
                        Available: p.stockQty,
                      }))
                    );
                    showToast('Price list Excel downloaded!', 'success');
                  }}
                >
                  <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-700" /> Excel
                </Button>
                <Button
                  size="sm"
                  onClick={() => {
                    exportToPDF({
                      title: 'Rate List',
                      subtitle: priceListInStockOnly ? 'In-stock items' : 'All items',
                      businessName: state.businessProfile.shopName,
                      headers: ['Item', 'MRP', 'Pack', 'Rate'],
                      rows: priceListProducts.map((p) => [
                        p.name,
                        p.mrp ? formatINR(p.mrp) : '-',
                        p.pcsPerBox ? `${p.pcsPerBox}/box` : p.unit || 'pc',
                        formatINR(p.sellingPrice),
                      ]),
                      fileName: 'shop_price_list',
                    });
                    showToast('Price list PDF downloaded!', 'success');
                  }}
                >
                  <FileText className="w-3.5 h-3.5" /> PDF
                </Button>
              </div>
            </>
          )}
        </div>
      </ModalSheet>

      {/* Fast Bulk Price Update Modal */}
      <ModalSheet
        open={showBulkPrices}
        onClose={() => setShowBulkPrices(false)}
        title="Bulk Price Update"
        subtitle="Edit MRP, Buy & Sell price of multiple items at once"
        maxWidthClass="sm:max-w-2xl"
      >
        {(() => {
          const q = bulkSearch.trim().toLowerCase();
          const rows = [...state.products]
            .filter(
              (p) =>
                !q ||
                p.name.toLowerCase().includes(q) ||
                p.category.toLowerCase().includes(q) ||
                (p.mrp ? String(p.mrp).includes(q) : false)
            )
            .sort((a, b) => a.name.localeCompare(b.name));
          const changedIds = Object.keys(bulkEdits);

          const updateRowField = (
            p: Product,
            field: 'mrp' | 'buy' | 'sell',
            value: string
          ) => {
            setBulkEdits((prev) => {
              const base = prev[p.id] || {
                mrp: p.mrp ? String(p.mrp) : '',
                buy: String(p.purchasePrice),
                sell: String(p.sellingPrice),
              };
              return { ...prev, [p.id]: { ...base, [field]: value } };
            });
          };

          const handleBulkSave = () => {
            const updates = changedIds
              .map((id) => {
                const p = state.products.find((x) => x.id === id);
                const e = bulkEdits[id];
                if (!p || !e) return null;
                return {
                  id,
                  mrp: e.mrp.trim() === '' ? undefined : Number(e.mrp),
                  purchasePrice: e.buy.trim() === '' ? 0 : Number(e.buy),
                  sellingPrice: e.sell.trim() === '' ? 0 : Number(e.sell),
                };
              })
              .filter(Boolean) as {
              id: string;
              mrp?: number;
              purchasePrice: number;
              sellingPrice: number;
            }[];
            const res = bulkUpdateProductPrices(updates);
            if (res.ok) {
              setBulkEdits({});
              setShowBulkPrices(false);
            }
          };

          const handleBulkDownloadExcel = () => {
            exportToExcel(
              'Bulk Prices',
              'products_bulk_prices',
              rows.map((p) => ({
                ID: p.id,
                Item: p.name,
                MRP: p.mrp ?? '',
                'Buy Price': p.purchasePrice,
                'Sell Price': p.sellingPrice,
                Stock: p.stockQty,
              }))
            );
            showToast('Price sheet Excel downloaded!', 'success');
          };

          const handleBulkUploadExcel = (e: React.ChangeEvent<HTMLInputElement>) => {
            const file = e.target.files?.[0];
            e.target.value = '';
            if (!file) return;
            const reader = new FileReader();
            reader.onload = () => {
              try {
                const data = new Uint8Array(reader.result as ArrayBuffer);
                const wb = XLSX.read(data, { type: 'array' });
                const ws = wb.Sheets[wb.SheetNames[0]];
                const json = XLSX.utils.sheet_to_json<Record<string, unknown>>(ws, { defval: '' });
                const nextEdits: Record<string, { mrp: string; buy: string; sell: string }> = {
                  ...bulkEdits,
                };
                let matchedCount = 0;

                for (const row of json) {
                  const rowId = String(row['ID'] || row['id'] || '').trim();
                  const rowName = String(row['Item'] || row['Name'] || row['item'] || row['name'] || '').trim().toLowerCase();
                  const rawMrp = row['MRP'] ?? row['MRP (₹)'] ?? row['mrp'] ?? '';
                  const rowMrpNum = String(rawMrp).trim() === '' ? 0 : Number(rawMrp) || 0;

                  const prod = rowId
                    ? state.products.find((p) => p.id === rowId)
                    : state.products.find(
                        (p) =>
                          p.name.trim().toLowerCase() === rowName &&
                          (p.mrp || 0) === rowMrpNum
                      );
                  if (!prod) continue;

                  const buyRaw = row['Buy Price'] ?? row['Buy'] ?? row['BuyPrice'] ?? row['buy'];
                  const sellRaw = row['Sell Price'] ?? row['Sell'] ?? row['SellPrice'] ?? row['Rate (₹)'] ?? row['sell'];
                  const mrpStr = String(rawMrp).trim() === '' ? (prod.mrp ? String(prod.mrp) : '') : String(Number(rawMrp));
                  const buyStr =
                    buyRaw !== undefined && String(buyRaw).trim() !== ''
                      ? String(Number(buyRaw))
                      : String(prod.purchasePrice);
                  const sellStr =
                    sellRaw !== undefined && String(sellRaw).trim() !== ''
                      ? String(Number(sellRaw))
                      : String(prod.sellingPrice);

                  if (
                    mrpStr !== (prod.mrp ? String(prod.mrp) : '') ||
                    Number(buyStr) !== prod.purchasePrice ||
                    Number(sellStr) !== prod.sellingPrice
                  ) {
                    nextEdits[prod.id] = { mrp: mrpStr, buy: buyStr, sell: sellStr };
                    matchedCount++;
                  }
                }

                setBulkEdits(nextEdits);
                showToast(
                  matchedCount > 0
                    ? `Loaded ${matchedCount} updated item(s) from Excel — review & tap Save!`
                    : 'No price changes found in that Excel file.',
                  matchedCount > 0 ? 'success' : 'info'
                );
              } catch {
                showToast('Could not read Excel file. Use .xlsx, .xls or .csv.', 'error');
              }
            };
            reader.readAsArrayBuffer(file);
          };

          return (
            <div className="space-y-3">
              <SearchBar
                value={bulkSearch}
                onChange={setBulkSearch}
                placeholder="Filter items by name, category or MRP..."
              />
              <div className="grid grid-cols-2 gap-2">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={handleBulkDownloadExcel}
                >
                  <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-700" /> Download Excel
                </Button>
                <label className="inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs rounded-xl min-h-[36px] font-semibold bg-[#E6EEF7] text-[#0F2A4A] border border-[#C9DAEC] hover:bg-sky-100 cursor-pointer">
                  <Upload className="w-3.5 h-3.5" /> Upload Excel
                  <input
                    type="file"
                    accept=".xlsx,.xls,.csv"
                    onChange={handleBulkUploadExcel}
                    className="hidden"
                  />
                </label>
              </div>
              {rows.length === 0 ? (
                <EmptyState
                  icon={<Package className="w-6 h-6" />}
                  title="No products found"
                  description="Add products first to update prices in bulk."
                />
              ) : (
                <div className="space-y-2 max-h-80 overflow-y-auto pr-0.5">
                  {rows.map((p) => {
                    const edited = bulkEdits[p.id];
                    const valMrp = edited ? edited.mrp : p.mrp ? String(p.mrp) : '';
                    const valBuy = edited ? edited.buy : String(p.purchasePrice);
                    const valSell = edited ? edited.sell : String(p.sellingPrice);
                    return (
                      <div
                        key={p.id}
                        className={`rounded-xl border p-2.5 space-y-2 ${
                          edited
                            ? 'border-[#0F2A4A]/40 bg-[#F2F6FB]'
                            : 'border-slate-200 bg-white'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2 text-xs">
                          <span className="font-bold text-slate-900 truncate">
                            {formatProductLabel(p.name, p.mrp)}
                          </span>
                          <span className="text-[10.5px] text-slate-500 shrink-0">
                            {p.stockQty} {p.unit}
                          </span>
                        </div>
                        <div className="grid grid-cols-3 gap-2">
                          <div>
                            <label className="text-[10px] font-semibold text-slate-500">MRP (₹)</label>
                            <input
                              type="number"
                              min="0"
                              step="0.01"
                              placeholder="-"
                              value={valMrp}
                              onChange={(e) => updateRowField(p, 'mrp', e.target.value)}
                              className="w-full h-9 rounded-lg border border-slate-200 bg-white px-2 text-xs font-bold tabular-nums"
                            />
                          </div>
                          <div>
                            <label className="text-[10px] font-semibold text-slate-500">Buy (₹)</label>
                            <input
                              type="number"
                              min="0"
                              step="0.01"
                              placeholder="0"
                              value={valBuy}
                              onChange={(e) => updateRowField(p, 'buy', e.target.value)}
                              className="w-full h-9 rounded-lg border border-slate-200 bg-white px-2 text-xs font-bold tabular-nums"
                            />
                          </div>
                          <div>
                            <label className="text-[10px] font-semibold text-slate-500">Sell (₹)</label>
                            <input
                              type="number"
                              min="0"
                              step="0.01"
                              placeholder="0"
                              value={valSell}
                              onChange={(e) => updateRowField(p, 'sell', e.target.value)}
                              className="w-full h-9 rounded-lg border border-slate-200 bg-white px-2 text-xs font-bold text-[#0F2A4A] tabular-nums"
                            />
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}

              <Button
                fullWidth
                disabled={changedIds.length === 0}
                onClick={handleBulkSave}
              >
                Save {changedIds.length} {changedIds.length === 1 ? 'Change' : 'Changes'}
              </Button>
            </div>
          );
        })()}
      </ModalSheet>

      {/* Barcode / QR Camera Scanner Modal */}
      <BarcodeScannerModal
        open={Boolean(scanMode)}
        onClose={() => setScanMode(null)}
        title={scanMode === 'form' ? 'Scan Product Barcode' : 'Find / Add by Barcode'}
        onScan={(code) => {
          const clean = code.trim();
          if (scanMode === 'form') {
            setSku(clean);
            showToast(`Barcode ${clean} attached!`, 'success');
            return;
          }
          const matched = state.products.find(
            (p) => (p.sku || '').trim().toLowerCase() === clean.toLowerCase()
          );
          if (matched) {
            setViewing(matched);
            showToast(`Found: ${formatProductLabel(matched.name, matched.mrp)}`, 'success');
          } else {
            openAdd();
            setSku(clean);
            setShowMoreFields(true);
            showToast(`New barcode ${clean} — enter item details & save.`, 'info');
          }
        }}
      />
    </div>
  );
};
