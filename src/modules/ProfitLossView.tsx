import React, { useMemo, useState } from 'react';
import { TrendingDown, TrendingUp } from 'lucide-react';
import { useApp } from '../context/AppContext';
import type { DateRange } from '../types/models';
import {
  computeFinancialSummary,
  computeInventorySummary,
  computePendingPayables,
  computePendingReceivables,
} from '../utils/calculations';
import { formatINR, getDateRangeFromPreset } from '../utils/format';
import { AccessDeniedView, DateFilterBar } from '../components/ui/Primitives';

export const ProfitLossView: React.FC = () => {
  const { state, hasPermission } = useApp();
  const [dateRange, setDateRange] = useState<DateRange>(() => getDateRangeFromPreset('this_month'));

  if (!hasPermission('canViewProfitLoss')) {
    return <AccessDeniedView moduleName="Profit & Loss" />;
  }

  const fin = useMemo(
    () => computeFinancialSummary(state.sales, state.purchases, state.expenses, dateRange),
    [state.sales, state.purchases, state.expenses, dateRange]
  );
  const inv = useMemo(() => computeInventorySummary(state.products), [state.products]);
  const receivables = useMemo(() => computePendingReceivables(state.sales), [state.sales]);
  const payables = useMemo(() => computePendingPayables(state.purchases), [state.purchases]);

  return (
    <div className="space-y-4 animate-fade-in-up">
      <DateFilterBar range={dateRange} onChange={setDateRange} />

      <div
        className={`rounded-3xl p-5 text-white shadow-md ${
          fin.netProfit >= 0
            ? 'bg-gradient-to-br from-[#0F2A4A] to-[#0E9F6E]'
            : 'bg-gradient-to-br from-[#0F2A4A] to-red-700'
        }`}
      >
        <div className="flex items-center justify-between gap-3">
          <div>
            <div className="text-xs text-white/80 font-semibold">Net Profit</div>
            <div className="text-3xl font-extrabold tabular-nums mt-0.5">{formatINR(fin.netProfit)}</div>
            <div className="text-xs text-white/85 mt-1">Margin: {fin.netMarginPct}%</div>
          </div>
          {fin.netProfit >= 0 ? <TrendingUp className="w-9 h-9 text-white/80" /> : <TrendingDown className="w-9 h-9 text-white/80" />}
        </div>
      </div>

      <div className="card-surface overflow-hidden divide-y divide-slate-100 text-sm">
        <div className="px-4 py-3 flex justify-between">
          <span className="text-slate-600">Total Sales</span>
          <span className="font-extrabold text-[#0F2A4A] tabular-nums">{formatINR(fin.salesRevenue)}</span>
        </div>
        <div className="px-4 py-3 flex justify-between">
          <span className="text-slate-600">− Cost of Sold Items</span>
          <span className="font-bold text-red-600 tabular-nums">-{formatINR(fin.costOfGoodsSold)}</span>
        </div>
        <div className="px-4 py-3 flex justify-between bg-[#F2F6FB]">
          <span className="font-bold text-[#0F2A4A]">Gross Profit</span>
          <span className="font-extrabold text-[#0F2A4A] tabular-nums">{formatINR(fin.grossProfit)}</span>
        </div>
        <div className="px-4 py-3 flex justify-between">
          <span className="text-slate-600">− Shop Expenses</span>
          <span className="font-bold text-red-600 tabular-nums">-{formatINR(fin.operatingExpenses)}</span>
        </div>
        <div className="px-4 py-3.5 flex justify-between bg-emerald-50/70">
          <span className="font-extrabold text-slate-900">Final Profit</span>
          <span className={`font-extrabold tabular-nums ${fin.netProfit >= 0 ? 'text-emerald-700' : 'text-red-600'}`}>
            {formatINR(fin.netProfit)}
          </span>
        </div>
      </div>

      <div className="card-surface p-4 space-y-2 text-xs">
        <h3 className="text-sm font-bold text-slate-900 mb-1">Cash vs Credit</h3>
        <div className="flex justify-between">
          <span className="text-slate-600">Cash / UPI Received</span>
          <span className="font-bold text-emerald-700 tabular-nums">{formatINR(fin.cashReceivedFromSales)}</span>
        </div>
        <div className="flex justify-between">
          <span className="text-slate-600">Customers Still Owe (Total)</span>
          <span className="font-bold text-amber-700 tabular-nums">{formatINR(receivables)}</span>
        </div>
        <div className="flex justify-between">
          <span className="text-slate-600">You Owe Suppliers (Total)</span>
          <span className="font-bold text-red-600 tabular-nums">{formatINR(payables)}</span>
        </div>
        <div className="flex justify-between pt-2 border-t border-slate-100">
          <span className="text-slate-600">Unsold Stock Value</span>
          <span className="font-extrabold text-[#0F2A4A] tabular-nums">{formatINR(inv.totalStockValue)}</span>
        </div>
      </div>
    </div>
  );
};
