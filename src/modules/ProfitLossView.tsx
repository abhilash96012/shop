import React, { useMemo, useState } from 'react';
import {
  Info,
  TrendingDown,
  TrendingUp,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { useApp } from '../context/AppContext';
import type { DateRange } from '../types/models';
import {
  buildMonthlyTrendSeries,
  computeFinancialSummary,
  computeInventorySummary,
  computePendingPayables,
  computePendingReceivables,
} from '../utils/calculations';
import { formatINR, formatINRCompact, getDateRangeFromPreset } from '../utils/format';
import {
  AccessDeniedView,
  DateFilterBar,
  SectionHeader,
} from '../components/ui/Primitives';

export const ProfitLossView: React.FC = () => {
  const { state, hasPermission } = useApp();
  const [dateRange, setDateRange] = useState<DateRange>(() => getDateRangeFromPreset('this_month'));

  if (!hasPermission('canViewProfitLoss')) {
    return <AccessDeniedView moduleName="Profit & Loss Statements" />;
  }

  const fin = useMemo(
    () => computeFinancialSummary(state.sales, state.purchases, state.expenses, dateRange),
    [state.sales, state.purchases, state.expenses, dateRange]
  );
  const inv = useMemo(() => computeInventorySummary(state.products), [state.products]);
  const receivables = useMemo(() => computePendingReceivables(state.sales), [state.sales]);
  const payables = useMemo(() => computePendingPayables(state.purchases), [state.purchases]);
  const monthlySeries = useMemo(
    () => buildMonthlyTrendSeries(state.sales, state.purchases, state.expenses, 6),
    [state.sales, state.purchases, state.expenses]
  );

  return (
    <div className="space-y-4 animate-fade-in-up">
      <div>
        <h2 className="text-lg font-extrabold text-slate-900">Profit & Loss Analysis</h2>
        <p className="text-xs text-slate-500">
          Weighted average cost accounting • Separated cleanly from cash flow
        </p>
      </div>

      <DateFilterBar range={dateRange} onChange={setDateRange} />

      {/* Main Net Profit Card */}
      <div
        className={`rounded-3xl p-5 text-white shadow-lg ${
          fin.netProfit >= 0
            ? 'bg-gradient-to-br from-[#0F2A4A] to-[#0E9F6E]'
            : 'bg-gradient-to-br from-[#0F2A4A] to-red-700'
        }`}
      >
        <div className="flex items-center justify-between gap-3">
          <div>
            <div className="text-xs font-semibold text-white/80 uppercase tracking-wider">Net Accounting Profit</div>
            <div className="text-3xl font-extrabold tabular-nums mt-1">{formatINR(fin.netProfit, true)}</div>
            <div className="text-xs text-white/85 mt-1">
              Net Margin: <strong>{fin.netMarginPct}%</strong> • Gross Margin: <strong>{fin.grossMarginPct}%</strong>
            </div>
          </div>
          <div className="w-12 h-12 rounded-2xl bg-white/15 flex items-center justify-center shrink-0">
            {fin.netProfit >= 0 ? <TrendingUp className="w-7 h-7" /> : <TrendingDown className="w-7 h-7" />}
          </div>
        </div>
      </div>

      {/* Accounting P&L Statement */}
      <div className="card-surface overflow-hidden">
        <div className="bg-slate-50 px-4 py-2.5 border-b border-slate-100 text-xs font-bold text-[#0F2A4A] uppercase tracking-wider">
          Income Statement (Accrual Basis)
        </div>
        <div className="divide-y divide-slate-100 text-sm">
          <div className="px-4 py-3 flex justify-between items-center">
            <span className="font-semibold text-slate-700">Total Net Sales Revenue</span>
            <span className="font-extrabold text-[#0F2A4A] tabular-nums">{formatINR(fin.salesRevenue, true)}</span>
          </div>
          <div className="px-4 py-3 flex justify-between items-center">
            <span className="text-slate-600">Less: Cost of Goods Sold (Weighted Avg Cost)</span>
            <span className="font-bold text-red-600 tabular-nums">-{formatINR(fin.costOfGoodsSold, true)}</span>
          </div>
          <div className="px-4 py-3 flex justify-between items-center bg-[#F2F6FB]">
            <span className="font-bold text-[#0F2A4A]">Gross Profit (Revenue − COGS)</span>
            <span className="font-extrabold text-[#0F2A4A] tabular-nums">{formatINR(fin.grossProfit, true)}</span>
          </div>
          <div className="px-4 py-3 flex justify-between items-center">
            <span className="text-slate-600">Less: Operating Expenses</span>
            <span className="font-bold text-red-600 tabular-nums">-{formatINR(fin.operatingExpenses, true)}</span>
          </div>
          <div className="px-4 py-3.5 flex justify-between items-center bg-emerald-50/70">
            <span className="font-extrabold text-slate-900">Net Profit (Gross Profit − Expenses)</span>
            <span className={`font-extrabold text-base tabular-nums ${fin.netProfit >= 0 ? 'text-emerald-700' : 'text-red-600'}`}>
              {formatINR(fin.netProfit, true)}
            </span>
          </div>
        </div>
      </div>

      {/* Cash Flow vs Balance Position */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <div className="card-surface p-4 space-y-2.5">
          <SectionHeader title="Cash Flow Summary" subtitle="Actual money in & out (period)" />
          <div className="space-y-1.5 text-xs">
            <div className="flex justify-between">
              <span className="text-slate-600">Cash / UPI / Bank Received</span>
              <span className="font-bold text-emerald-700 tabular-nums">+{formatINR(fin.cashReceivedFromSales, true)}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-600">Credit Sales (Not Yet Cash)</span>
              <span className="font-bold text-amber-700 tabular-nums">{formatINR(fin.creditGivenInSales, true)}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-600">Paid on Purchases</span>
              <span className="font-bold text-red-600 tabular-nums">-{formatINR(fin.cashPaidOnPurchases, true)}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-600">Operating Expenses Paid</span>
              <span className="font-bold text-red-600 tabular-nums">-{formatINR(fin.operatingExpenses, true)}</span>
            </div>
            <div className="flex justify-between pt-2 border-t border-slate-100 font-extrabold text-sm">
              <span>Net Cash Flow</span>
              <span className={fin.netCashFlow >= 0 ? 'text-emerald-700' : 'text-red-600'}>
                {formatINR(fin.netCashFlow, true)}
              </span>
            </div>
          </div>
        </div>

        <div className="card-surface p-4 space-y-2.5">
          <SectionHeader title="Current Business Position" subtitle="Assets & dues as of today" />
          <div className="space-y-1.5 text-xs">
            <div className="flex justify-between">
              <span className="text-slate-600">Unsold Inventory Value (WAC)</span>
              <span className="font-bold text-[#0F2A4A] tabular-nums">{formatINR(inv.totalStockValue, true)}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-600">Customer Outstanding Dues</span>
              <span className="font-bold text-emerald-700 tabular-nums">{formatINR(receivables, true)}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-600">Supplier Outstanding Dues</span>
              <span className="font-bold text-red-600 tabular-nums">{formatINR(payables, true)}</span>
            </div>
            <div className="flex justify-between pt-2 border-t border-slate-100 font-extrabold text-sm">
              <span>Total Period Purchases</span>
              <span className="text-slate-800 tabular-nums">{formatINR(fin.purchaseSpend, true)}</span>
            </div>
          </div>
        </div>
      </div>

      {/* Accounting Method Note */}
      <div className="rounded-2xl bg-sky-50 border border-sky-200 p-3.5 flex gap-2.5 text-xs text-sky-900 leading-relaxed">
        <Info className="w-4 h-4 shrink-0 mt-0.5 text-sky-700" />
        <div>
          <strong>How Profit is Calculated Accurately:</strong> Purchases are NOT subtracted directly from sales. Unsold items remain in your <em>Stock Value</em> ({formatINR(inv.totalStockValue)}). Only the landed weighted average cost of sold units (including allocated delivery & transport) is deducted as COGS. Cancelled and returned orders are excluded automatically.
        </div>
      </div>

      {/* Monthly P&L Chart */}
      <div className="card-surface p-4">
        <SectionHeader title="6-Month Profit & Loss Trend" />
        <div className="h-60 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={monthlySeries} margin={{ top: 5, right: 8, left: -12, bottom: 0 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
              <XAxis dataKey="label" tick={{ fontSize: 10, fill: '#64748B' }} />
              <YAxis tickFormatter={(v) => formatINRCompact(v).replace('₹', '')} tick={{ fontSize: 10, fill: '#64748B' }} />
              <Tooltip formatter={(val: number) => formatINR(val)} />
              <Legend wrapperStyle={{ fontSize: 11 }} />
              <Bar dataKey="sales" name="Revenue" fill="#0F2A4A" radius={[4, 4, 0, 0]} />
              <Bar dataKey="grossProfit" name="Gross Profit" fill="#1E4D87" radius={[4, 4, 0, 0]} />
              <Bar dataKey="netProfit" name="Net Profit" fill="#0E9F6E" radius={[4, 4, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>
    </div>
  );
};
