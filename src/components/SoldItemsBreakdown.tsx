import React, { useMemo, useState } from 'react';
import { Calendar, ChevronDown, ChevronUp, FileSpreadsheet, Package, Users } from 'lucide-react';
import type { DateRange, Product, Sale } from '../types/models';
import { getActiveSales } from '../utils/calculations';
import { exportMultiSheetExcel } from '../utils/export';
import { formatDateDDMMYYYY, formatIndianNumber, formatINR, isDateInRange, roundCurrency, shortProductLabel } from '../utils/format';
import { Badge, Button, EmptyState } from './ui/Primitives';

export interface ItemBuyerRow {
  customerId: string;
  customerName: string;
  areaName: string;
  qty: number;
  amount: number;
  bills: number;
}

export interface SoldItemAgg {
  productId: string;
  productName: string;
  unit: string;
  totalQty: number;
  totalAmount: number;
  billCount: number;
  buyers: ItemBuyerRow[];
}

export interface SoldDayAgg {
  date: string;
  totalQty: number;
  totalAmount: number;
  billCount: number;
  items: {
    productId: string;
    productName: string;
    unit: string;
    qty: number;
    amount: number;
    buyers: { customerName: string; qty: number }[];
  }[];
}

export interface SoldShopAgg {
  customerId: string;
  customerName: string;
  areaName: string;
  totalQty: number;
  totalAmount: number;
  billCount: number;
  items: {
    productId: string;
    productName: string;
    unit: string;
    qty: number;
    amount: number;
  }[];
}

export function buildSoldItemsReport(
  sales: Sale[],
  products: Product[],
  dateRange: DateRange,
  searchQuery = ''
): {
  totalQty: number;
  totalAmount: number;
  totalBills: number;
  uniqueItems: number;
  uniqueBuyers: number;
  byItem: SoldItemAgg[];
  byDay: SoldDayAgg[];
  byShop: SoldShopAgg[];
} {
  const unitMap = new Map<string, string>();
  for (const p of products) {
    unitMap.set(p.id, p.unit || 'pcs');
  }

  const q = searchQuery.trim().toLowerCase();
  const filteredSales = getActiveSales(sales).filter((s) => isDateInRange(s.saleDate, dateRange));

  const itemMap = new Map<
    string,
    {
      productId: string;
      productName: string;
      unit: string;
      totalQty: number;
      totalAmount: number;
      billIds: Set<string>;
      buyerMap: Map<string, { customerId: string; customerName: string; areaName: string; qty: number; amount: number; billIds: Set<string> }>;
    }
  >();

  const dayMap = new Map<
    string,
    {
      date: string;
      totalQty: number;
      totalAmount: number;
      billIds: Set<string>;
      itemMap: Map<string, { productId: string; productName: string; unit: string; qty: number; amount: number; buyerMap: Map<string, number> }>;
    }
  >();

  const shopMap = new Map<
    string,
    {
      customerId: string;
      customerName: string;
      areaName: string;
      totalQty: number;
      totalAmount: number;
      billIds: Set<string>;
      itemMap: Map<string, { productId: string; productName: string; unit: string; qty: number; amount: number }>;
    }
  >();

  const countedBills = new Set<string>();
  const countedBuyers = new Set<string>();
  let totalQty = 0;
  let totalAmount = 0;

  for (const s of filteredSales) {
    const custKey = s.customerId || s.customerName;
    const custMatches =
      !q ||
      s.customerName.toLowerCase().includes(q) ||
      s.areaName.toLowerCase().includes(q) ||
      s.id.toLowerCase().includes(q);

    for (const it of s.items) {
      const itemMatches = !q || it.productName.toLowerCase().includes(q);
      if (!custMatches && !itemMatches) continue;

      const unit = unitMap.get(it.productId) || 'pcs';
      const qty = roundCurrency(it.quantity);
      const amt = roundCurrency(it.lineTotal);
      const dayKey = s.saleDate.split('T')[0];

      totalQty = roundCurrency(totalQty + qty);
      totalAmount = roundCurrency(totalAmount + amt);
      countedBills.add(s.id);
      countedBuyers.add(custKey);

      // By Item
      let agg = itemMap.get(it.productId);
      if (!agg) {
        agg = {
          productId: it.productId,
          productName: it.productName,
          unit,
          totalQty: 0,
          totalAmount: 0,
          billIds: new Set(),
          buyerMap: new Map(),
        };
        itemMap.set(it.productId, agg);
      }
      agg.totalQty = roundCurrency(agg.totalQty + qty);
      agg.totalAmount = roundCurrency(agg.totalAmount + amt);
      agg.billIds.add(s.id);

      let b = agg.buyerMap.get(custKey);
      if (!b) {
        b = {
          customerId: s.customerId,
          customerName: s.customerName,
          areaName: s.areaName,
          qty: 0,
          amount: 0,
          billIds: new Set(),
        };
        agg.buyerMap.set(custKey, b);
      }
      b.qty = roundCurrency(b.qty + qty);
      b.amount = roundCurrency(b.amount + amt);
      b.billIds.add(s.id);

      // By Day
      let d = dayMap.get(dayKey);
      if (!d) {
        d = {
          date: dayKey,
          totalQty: 0,
          totalAmount: 0,
          billIds: new Set(),
          itemMap: new Map(),
        };
        dayMap.set(dayKey, d);
      }
      d.totalQty = roundCurrency(d.totalQty + qty);
      d.totalAmount = roundCurrency(d.totalAmount + amt);
      d.billIds.add(s.id);

      let di = d.itemMap.get(it.productId);
      if (!di) {
        di = {
          productId: it.productId,
          productName: it.productName,
          unit,
          qty: 0,
          amount: 0,
          buyerMap: new Map(),
        };
        d.itemMap.set(it.productId, di);
      }
      di.qty = roundCurrency(di.qty + qty);
      di.amount = roundCurrency(di.amount + amt);
      di.buyerMap.set(s.customerName, roundCurrency((di.buyerMap.get(s.customerName) || 0) + qty));

      // By Shop
      let sh = shopMap.get(custKey);
      if (!sh) {
        sh = {
          customerId: s.customerId,
          customerName: s.customerName,
          areaName: s.areaName,
          totalQty: 0,
          totalAmount: 0,
          billIds: new Set(),
          itemMap: new Map(),
        };
        shopMap.set(custKey, sh);
      }
      sh.totalQty = roundCurrency(sh.totalQty + qty);
      sh.totalAmount = roundCurrency(sh.totalAmount + amt);
      sh.billIds.add(s.id);

      let shi = sh.itemMap.get(it.productId);
      if (!shi) {
        shi = { productId: it.productId, productName: it.productName, unit, qty: 0, amount: 0 };
        sh.itemMap.set(it.productId, shi);
      }
      shi.qty = roundCurrency(shi.qty + qty);
      shi.amount = roundCurrency(shi.amount + amt);
    }
  }

  const byItem: SoldItemAgg[] = Array.from(itemMap.values())
    .map((agg) => ({
      productId: agg.productId,
      productName: agg.productName,
      unit: agg.unit,
      totalQty: agg.totalQty,
      totalAmount: agg.totalAmount,
      billCount: agg.billIds.size,
      buyers: Array.from(agg.buyerMap.values())
        .map((b) => ({
          customerId: b.customerId,
          customerName: b.customerName,
          areaName: b.areaName,
          qty: b.qty,
          amount: b.amount,
          bills: b.billIds.size,
        }))
        .sort((a, b) => b.qty - a.qty),
    }))
    .sort((a, b) => b.totalQty - a.totalQty);

  const byDay: SoldDayAgg[] = Array.from(dayMap.values())
    .map((d) => ({
      date: d.date,
      totalQty: d.totalQty,
      totalAmount: d.totalAmount,
      billCount: d.billIds.size,
      items: Array.from(d.itemMap.values())
        .map((di) => ({
          productId: di.productId,
          productName: di.productName,
          unit: di.unit,
          qty: di.qty,
          amount: di.amount,
          buyers: Array.from(di.buyerMap.entries())
            .map(([customerName, qty]) => ({ customerName, qty }))
            .sort((a, b) => b.qty - a.qty),
        }))
        .sort((a, b) => b.qty - a.qty),
    }))
    .sort((a, b) => b.date.localeCompare(a.date));

  const byShop: SoldShopAgg[] = Array.from(shopMap.values())
    .map((sh) => ({
      customerId: sh.customerId,
      customerName: sh.customerName,
      areaName: sh.areaName,
      totalQty: sh.totalQty,
      totalAmount: sh.totalAmount,
      billCount: sh.billIds.size,
      items: Array.from(sh.itemMap.values()).sort((a, b) => b.qty - a.qty),
    }))
    .sort((a, b) => b.totalQty - a.totalQty);

  return {
    totalQty,
    totalAmount,
    totalBills: countedBills.size,
    uniqueItems: byItem.length,
    uniqueBuyers: countedBuyers.size,
    byItem,
    byDay,
    byShop,
  };
}

/** Export Items Sold breakdown (By Item, By Day, By Shop) as a 3-sheet Excel workbook */
export function exportSoldItemsExcel(
  sales: Sale[],
  products: Product[],
  dateRange: DateRange,
  searchQuery = ''
) {
  const report = buildSoldItemsReport(sales, products, dateRange, searchQuery);
  const byItemRows = report.byItem.map((it) => ({
    Item: it.productName,
    Unit: it.unit,
    'Total Qty': it.totalQty,
    Bills: it.billCount,
    'Amount (₹)': it.totalAmount,
    'Sold To (Qty)': it.buyers
      .map((b) => `${b.customerName} (${formatIndianNumber(b.qty)})`)
      .join(', '),
  }));
  const byDayRows = report.byDay.flatMap((d) =>
    d.items.map((it) => ({
      Date: formatDateDDMMYYYY(d.date),
      Item: it.productName,
      Qty: it.qty,
      Unit: it.unit,
      'Amount (₹)': it.amount,
      'Sold To (Qty)': it.buyers
        .map((b) => `${b.customerName} (${formatIndianNumber(b.qty)})`)
        .join(', '),
    }))
  );
  const byShopRows = report.byShop.flatMap((sh) =>
    sh.items.map((it) => ({
      'Shop / Customer': sh.customerName,
      Area: sh.areaName,
      Item: it.productName,
      Qty: it.qty,
      Unit: it.unit,
      'Amount (₹)': it.amount,
    }))
  );
  exportMultiSheetExcel('items_sold_report', [
    { name: 'By Item', rows: byItemRows },
    { name: 'By Day', rows: byDayRows },
    { name: 'By Shop', rows: byShopRows },
  ]);
}

type BreakdownMode = 'item' | 'day' | 'shop';

export const SoldItemsBreakdown: React.FC<{
  sales: Sale[];
  products: Product[];
  dateRange: DateRange;
  search?: string;
  hideSummary?: boolean;
  showExcelExport?: boolean;
}> = ({ sales, products, dateRange, search = '', hideSummary = false, showExcelExport = true }) => {
  const [mode, setMode] = useState<BreakdownMode>('item');
  const [expandedKey, setExpandedKey] = useState<string | null>(null);

  const report = useMemo(
    () => buildSoldItemsReport(sales, products, dateRange, search),
    [sales, products, dateRange, search]
  );

  const toggle = (key: string) => {
    setExpandedKey((prev) => (prev === key ? null : key));
  };

  if (report.byItem.length === 0) {
    return (
      <EmptyState
        icon={<Package className="w-6 h-6" />}
        title="No sold items in this period"
        description="Try switching to This Week, This Month, This Year or All Time."
      />
    );
  }

  return (
    <div className="space-y-3">
      {!hideSummary && (
        <div className="grid grid-cols-3 gap-2.5">
          <div className="card-surface p-3">
            <div className="text-[11px] font-semibold text-slate-500">Total Qty</div>
            <div className="text-sm sm:text-base font-extrabold text-[#0F2A4A] tabular-nums mt-0.5">
              {formatIndianNumber(report.totalQty)}
            </div>
            <div className="text-[10px] text-slate-400">
              {report.byDay.length} {report.byDay.length === 1 ? 'day' : 'days'}
            </div>
          </div>
          <div className="card-surface p-3">
            <div className="text-[11px] font-semibold text-slate-500">Items / Buyers</div>
            <div className="text-sm sm:text-base font-extrabold text-emerald-700 tabular-nums mt-0.5">
              {report.uniqueItems} / {report.uniqueBuyers}
            </div>
            <div className="text-[10px] text-slate-400">
              {report.totalBills} {report.totalBills === 1 ? 'bill' : 'bills'}
            </div>
          </div>
          <div className="card-surface p-3">
            <div className="text-[11px] font-semibold text-slate-500">Item Sales</div>
            <div className="text-sm sm:text-base font-extrabold text-[#0F2A4A] tabular-nums mt-0.5">
              {formatINR(report.totalAmount)}
            </div>
            <div className="text-[10px] text-slate-400">
              {report.byDay.length > 0
                ? `~${formatIndianNumber(Math.round(report.totalQty / report.byDay.length))}/day`
                : '0/day'}
            </div>
          </div>
        </div>
      )}

      {/* Grouping toggle + optional Excel download */}
      <div className="flex items-center gap-2">
        <div className="flex flex-1 gap-1.5 bg-slate-100 p-1 rounded-xl">
          {[
            { id: 'item' as const, label: 'By Item', icon: Package },
            { id: 'day' as const, label: 'By Day', icon: Calendar },
            { id: 'shop' as const, label: 'By Shop', icon: Users },
          ].map((tab) => {
            const Icon = tab.icon;
            const active = mode === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => {
                  setMode(tab.id);
                  setExpandedKey(null);
                }}
                className={`flex-1 py-2 rounded-lg text-xs font-bold inline-flex items-center justify-center gap-1 transition-all cursor-pointer whitespace-nowrap ${
                  active ? 'bg-white text-[#0F2A4A] shadow-sm' : 'text-slate-600'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                {tab.label}
              </button>
            );
          })}
        </div>
        {showExcelExport && (
          <Button
            variant="outline"
            size="sm"
            onClick={() => exportSoldItemsExcel(sales, products, dateRange, search)}
            className="shrink-0"
          >
            <FileSpreadsheet className="w-4 h-4 text-emerald-700" /> Excel
          </Button>
        )}
      </div>

      {/* BY ITEM: Item qty + to whom how many */}
      {mode === 'item' && (
        <div className="space-y-2">
          {report.byItem.map((item) => {
            const key = `item:${item.productId}`;
            const isOpen = expandedKey === key;
            const preview = item.buyers
              .slice(0, 2)
              .map((b) => `${b.customerName} (${formatIndianNumber(b.qty)})`)
              .join(', ');
            const extraBuyers = item.buyers.length - 2;
            return (
              <div key={item.productId} className="card-surface overflow-hidden">
                <button
                  type="button"
                  onClick={() => toggle(key)}
                  className="w-full p-3.5 text-left flex items-center justify-between gap-3 cursor-pointer"
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="text-sm font-bold text-slate-900 truncate">{item.productName}</span>
                      <Badge tone="navy">
                        {formatIndianNumber(item.totalQty)} {item.unit}
                      </Badge>
                    </div>
                    <div className="text-[11px] text-slate-500 mt-0.5 truncate">
                      {item.buyers.length} {item.buyers.length === 1 ? 'buyer' : 'buyers'}: {preview}
                      {extraBuyers > 0 ? ` +${extraBuyers} more` : ''}
                    </div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <div className="text-right">
                      <div className="text-sm font-extrabold text-[#0F2A4A] tabular-nums">
                        {formatINR(item.totalAmount)}
                      </div>
                      <div className="text-[10.5px] text-slate-400">
                        {item.billCount} {item.billCount === 1 ? 'bill' : 'bills'}
                      </div>
                    </div>
                    {isOpen ? (
                      <ChevronUp className="w-4 h-4 text-slate-400" />
                    ) : (
                      <ChevronDown className="w-4 h-4 text-slate-400" />
                    )}
                  </div>
                </button>
                {isOpen && (
                  <div className="border-t border-slate-100 bg-slate-50/70 px-3.5 py-2.5 space-y-1.5">
                    <div className="text-[10.5px] font-bold uppercase tracking-wide text-slate-500">
                      Sold to (Qty)
                    </div>
                    {item.buyers.map((b) => (
                      <div
                        key={b.customerId || b.customerName}
                        className="flex items-center justify-between gap-2 text-xs bg-white rounded-xl border border-slate-100 px-3 py-2"
                      >
                        <div className="min-w-0">
                          <div className="font-bold text-slate-900 truncate">{b.customerName}</div>
                          <div className="text-[10.5px] text-slate-500">
                            {b.areaName ? `${b.areaName} • ` : ''}
                            {b.bills} {b.bills === 1 ? 'bill' : 'bills'}
                          </div>
                        </div>
                        <div className="text-right shrink-0">
                          <div className="font-extrabold text-[#0F2A4A] tabular-nums">
                            {formatIndianNumber(b.qty)} {item.unit}
                          </div>
                          <div className="text-[10.5px] text-emerald-700 font-semibold tabular-nums">
                            {formatINR(b.amount)}
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* BY DAY: Total sold items per day + item list */}
      {mode === 'day' && (
        <div className="space-y-2">
          {report.byDay.map((d) => {
            const key = `day:${d.date}`;
            const isOpen = expandedKey === key;
            const itemPreview = d.items
              .slice(0, 3)
              .map((i) => `${formatIndianNumber(i.qty)}× ${shortProductLabel(i.productName)}`)
              .join(', ');
            const extraItems = d.items.length - 3;
            return (
              <div key={d.date} className="card-surface overflow-hidden">
                <button
                  type="button"
                  onClick={() => toggle(key)}
                  className="w-full p-3.5 text-left flex items-center justify-between gap-3 cursor-pointer"
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="text-sm font-bold text-slate-900">{formatDateDDMMYYYY(d.date)}</span>
                      <Badge tone="green">{formatIndianNumber(d.totalQty)} qty sold</Badge>
                    </div>
                    <div className="text-[11px] text-slate-500 mt-0.5 truncate">
                      {itemPreview}
                      {extraItems > 0 ? ` +${extraItems} more` : ''}
                    </div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <div className="text-right">
                      <div className="text-sm font-extrabold text-[#0F2A4A] tabular-nums">
                        {formatINR(d.totalAmount)}
                      </div>
                      <div className="text-[10.5px] text-slate-400">
                        {d.billCount} {d.billCount === 1 ? 'bill' : 'bills'}
                      </div>
                    </div>
                    {isOpen ? (
                      <ChevronUp className="w-4 h-4 text-slate-400" />
                    ) : (
                      <ChevronDown className="w-4 h-4 text-slate-400" />
                    )}
                  </div>
                </button>
                {isOpen && (
                  <div className="border-t border-slate-100 bg-slate-50/70 px-3.5 py-2.5 space-y-1.5">
                    {d.items.map((it) => (
                      <div
                        key={it.productId}
                        className="bg-white rounded-xl border border-slate-100 px-3 py-2 text-xs space-y-0.5"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-bold text-slate-900 truncate">{it.productName}</span>
                          <span className="font-extrabold text-[#0F2A4A] tabular-nums shrink-0">
                            {formatIndianNumber(it.qty)} {it.unit} • {formatINR(it.amount)}
                          </span>
                        </div>
                        <div className="text-[10.5px] text-slate-500">
                          To: {it.buyers.map((b) => `${b.customerName} (${formatIndianNumber(b.qty)})`).join(', ')}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* BY SHOP: Who bought how many of each item */}
      {mode === 'shop' && (
        <div className="space-y-2">
          {report.byShop.map((sh) => {
            const key = `shop:${sh.customerId || sh.customerName}`;
            const isOpen = expandedKey === key;
            const itemPreview = sh.items
              .slice(0, 2)
              .map((i) => `${formatIndianNumber(i.qty)}× ${shortProductLabel(i.productName)}`)
              .join(', ');
            const extraItems = sh.items.length - 2;
            return (
              <div key={key} className="card-surface overflow-hidden">
                <button
                  type="button"
                  onClick={() => toggle(key)}
                  className="w-full p-3.5 text-left flex items-center justify-between gap-3 cursor-pointer"
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="text-sm font-bold text-slate-900 truncate">{sh.customerName}</span>
                      <Badge tone="navy">{formatIndianNumber(sh.totalQty)} qty</Badge>
                    </div>
                    <div className="text-[11px] text-slate-500 mt-0.5 truncate">
                      {sh.areaName ? `${sh.areaName} • ` : ''}
                      {itemPreview}
                      {extraItems > 0 ? ` +${extraItems} more` : ''}
                    </div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <div className="text-right">
                      <div className="text-sm font-extrabold text-[#0F2A4A] tabular-nums">
                        {formatINR(sh.totalAmount)}
                      </div>
                      <div className="text-[10.5px] text-slate-400">
                        {sh.billCount} {sh.billCount === 1 ? 'bill' : 'bills'}
                      </div>
                    </div>
                    {isOpen ? (
                      <ChevronUp className="w-4 h-4 text-slate-400" />
                    ) : (
                      <ChevronDown className="w-4 h-4 text-slate-400" />
                    )}
                  </div>
                </button>
                {isOpen && (
                  <div className="border-t border-slate-100 bg-slate-50/70 px-3.5 py-2.5 space-y-1.5">
                    {sh.items.map((it) => (
                      <div
                        key={it.productId}
                        className="flex items-center justify-between gap-2 text-xs bg-white rounded-xl border border-slate-100 px-3 py-2"
                      >
                        <span className="font-bold text-slate-900 truncate">{it.productName}</span>
                        <span className="font-extrabold text-[#0F2A4A] tabular-nums shrink-0">
                          {formatIndianNumber(it.qty)} {it.unit} • {formatINR(it.amount)}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
