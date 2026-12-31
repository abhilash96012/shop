import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  Calculator,
  MessageCircle,
  Package,
  ReceiptIndianRupee,
  ShoppingBag,
  ShoppingCart,
  TrendingDown,
  TrendingUp,
  Wallet,
} from 'lucide-react';
import { openWhatsAppMessage } from '../utils/whatsapp';
import { useI18n } from '../utils/i18n';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { useApp } from '../context/AppContext';
import {
  buildDailyTrendSeries,
  buildMonthlyTrendSeries,
  computeFinancialSummary,
  computeInventorySummary,
  computePendingPayables,
  computePendingReceivables,
  getActivePurchases,
  getActiveSales,
} from '../utils/calculations';
import {
  formatDateDDMMYYYY,
  formatINR,
  formatINRCompact,
  getDateRangeFromPreset,
  isOverdue,
} from '../utils/format';
import { Badge, SectionHeader } from '../components/ui/Primitives';

export const DashboardView: React.FC = () => {
  const { state, navigateTo, hasPermission, showToast } = useApp();
  const { t } = useI18n();
  const canSeeFinancials = hasPermission('canViewDashboardFinancials');
  const [chartMode, setChartMode] = useState<'daily' | 'monthly'>('daily');

  const todaySummary = useMemo(
    () =>
      computeFinancialSummary(
        state.sales,
        state.purchases,
        state.expenses,
        getDateRangeFromPreset('today')
      ),
    [state.sales, state.purchases, state.expenses]
  );

  const monthSummary = useMemo(
    () =>
      computeFinancialSummary(
        state.sales,
        state.purchases,
        state.expenses,
        getDateRangeFromPreset('this_month')
      ),
    [state.sales, state.purchases, state.expenses]
  );

  const invSummary = useMemo(() => computeInventorySummary(state.products), [state.products]);
  const customerDues = useMemo(() => computePendingReceivables(state.sales), [state.sales]);
  const supplierDues = useMemo(() => computePendingPayables(state.purchases), [state.purchases]);

  // Today's Day Close cash breakdown (Cash vs UPI vs Credit vs Cash Expenses)
  const dayClose = useMemo(() => {
    const todayISO = getDateRangeFromPreset('today').startDate;
    const todayPayments = state.payments.filter((p) => p.direction === 'customer' && p.paymentDate === todayISO);
    const cashIn = todayPayments
      .filter((p) => p.paymentMethod === 'Cash')
      .reduce((a, p) => a + p.amount, 0);
    const upiIn = todayPayments
      .filter((p) => p.paymentMethod === 'UPI' || p.paymentMethod === 'Bank Transfer')
      .reduce((a, p) => a + p.amount, 0);
    const cashExp = state.expenses
      .filter((e) => e.date === todayISO && e.paymentMethod === 'Cash')
      .reduce((a, e) => a + e.amount, 0);
    return {
      cashIn,
      upiIn,
      creditGiven: todaySummary.creditGivenInSales,
      cashExp,
      cashInHand: cashIn - cashExp,
    };
  }, [state.payments, state.expenses, todaySummary.creditGivenInSales]);

  const chartSeries = useMemo(
    () =>
      chartMode === 'daily'
        ? buildDailyTrendSeries(state.sales, state.purchases, state.expenses, 7)
        : buildMonthlyTrendSeries(state.sales, state.purchases, state.expenses, 6).map((m) => ({
            ...m,
            profit: m.netProfit,
          })),
    [chartMode, state.sales, state.purchases, state.expenses]
  );

  const lowStockList = useMemo(
    () => [...invSummary.outOfStockProducts, ...invSummary.lowStockProducts].slice(0, 4),
    [invSummary]
  );

  const pendingDues = useMemo(
    () =>
      getActiveSales(state.sales)
        .filter((s) => s.pendingAmount > 0)
        .sort((a, b) => (a.dueDate || '9999').localeCompare(b.dueDate || '9999'))
        .slice(0, 4),
    [state.sales]
  );

  const recentActivity = useMemo(() => {
    return [
      ...getActiveSales(state.sales).map((s) => ({
        id: s.id,
        label: s.customerName,
        sub: `Sold • ${formatDateDDMMYYYY(s.saleDate)}`,
        amount: s.finalTotal,
        positive: true,
        module: 'sales' as const,
        date: s.saleDate,
      })),
      ...getActivePurchases(state.purchases).map((p) => ({
        id: p.id,
        label: p.supplierName,
        sub: `Bought (${p.source}) • ${formatDateDDMMYYYY(p.purchaseDate)}`,
        amount: p.finalCost,
        positive: false,
        module: 'purchases' as const,
        date: p.purchaseDate,
      })),
    ]
      .sort((a, b) => b.date.localeCompare(a.date))
      .slice(0, 5);
  }, [state.sales, state.purchases]);

  return (
    <div className="space-y-4 animate-fade-in-up">
      {/* Clean Today Hero */}
      {canSeeFinancials ? (
        <div className="rounded-3xl bg-gradient-to-br from-[#0F2A4A] to-[#1E4D87] text-white p-5 shadow-md">
          <div className="flex items-start justify-between gap-3">
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-wider text-sky-200">
                {t('today_sales')}
              </p>
              <div className="text-3xl font-extrabold tabular-nums mt-0.5">
                {formatINR(todaySummary.salesRevenue)}
              </div>
              <p className="text-xs text-sky-200/85 mt-1">
                {todaySummary.saleCount} bill(s) today • {formatDateDDMMYYYY(getDateRangeFromPreset('today').startDate)}
              </p>
            </div>
            <div className="rounded-2xl bg-white/12 px-3.5 py-2 text-right">
              <div className="text-[10px] font-semibold text-sky-200 uppercase">{t('today_profit')}</div>
              <div className={`text-lg font-extrabold tabular-nums ${todaySummary.netProfit >= 0 ? 'text-emerald-300' : 'text-red-300'}`}>
                {formatINR(todaySummary.netProfit)}
              </div>
            </div>
          </div>

          <div className="grid grid-cols-3 gap-2 mt-4 pt-3.5 border-t border-white/15 text-xs">
            <div>
              <div className="text-sky-200/80 text-[10.5px]">{t('this_month')}</div>
              <div className="font-extrabold tabular-nums">{formatINR(monthSummary.salesRevenue)}</div>
            </div>
            <div>
              <div className="text-sky-200/80 text-[10.5px]">{t('spent_exp')}</div>
              <div className="font-extrabold tabular-nums">{formatINR(monthSummary.purchaseSpend + monthSummary.operatingExpenses)}</div>
            </div>
            <div>
              <div className="text-sky-200/80 text-[10.5px]">{t('month_profit')}</div>
              <div className="font-extrabold text-emerald-300 tabular-nums">{formatINR(monthSummary.netProfit)}</div>
            </div>
          </div>
        </div>
      ) : (
        <div className="rounded-3xl bg-[#0F2A4A] text-white p-5">
          <div className="text-lg font-extrabold">{state.businessProfile.shopName}</div>
          <p className="text-xs text-sky-200 mt-1">
            {invSummary.totalProducts} products • {invSummary.totalStockUnits} items in stock
          </p>
        </div>
      )}

      {/* 4 Big Quick Actions */}
      <div className="grid grid-cols-4 gap-2">
        {[
          { label: t('qa_new_sale'), icon: ShoppingBag, module: 'sales' as const, cls: 'bg-[#0E9F6E] text-white' },
          { label: t('qa_add_buy'), icon: ShoppingCart, module: 'purchases' as const, cls: 'bg-[#0F2A4A] text-white' },
          { label: t('qa_product'), icon: Package, module: 'products' as const, cls: 'bg-sky-700 text-white' },
          { label: t('qa_expense'), icon: ReceiptIndianRupee, module: 'expenses' as const, cls: 'bg-amber-600 text-white' },
        ].map((qa) => {
          const Icon = qa.icon;
          return (
            <button
              key={qa.label}
              type="button"
              onClick={() => navigateTo(qa.module)}
              className="card-surface py-3 px-1.5 flex flex-col items-center gap-1.5 active:scale-[0.97] transition-all cursor-pointer"
            >
              <div className={`w-10 h-10 rounded-2xl flex items-center justify-center ${qa.cls}`}>
                <Icon className="w-5 h-5" />
              </div>
              <span className="text-[11px] font-bold text-slate-700">{qa.label}</span>
            </button>
          );
        })}
      </div>

      {/* 1-tap Quantity Calculator shortcut */}
      <button
        type="button"
        onClick={() => navigateTo('calculator')}
        className="w-full card-surface px-4 py-3 flex items-center justify-between gap-3 hover:border-[#0F2A4A]/30 active:scale-[0.99] transition-all cursor-pointer"
      >
        <div className="flex items-center gap-3">
          <div className="w-9 h-9 rounded-xl bg-teal-50 text-teal-700 flex items-center justify-center shrink-0">
            <Calculator className="w-5 h-5" />
          </div>
          <div className="text-left">
            <div className="text-xs font-extrabold text-slate-900">{t('qty_calc')}</div>
            <div className="text-[11px] text-slate-500">Box → Pcs · Qty × Rate · ₹ → Qty</div>
          </div>
        </div>
        <ArrowRight className="w-4 h-4 text-slate-400" />
      </button>

      {/* Daily Cash Summary ("Day Close") + Nightly WhatsApp Summary */}
      {canSeeFinancials && (
        <div className="card-surface p-3.5 space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-extrabold text-slate-900">{t('day_summary')}</span>
            <div className="flex items-center gap-2">
              <span className="text-xs font-extrabold text-emerald-700 tabular-nums">
                {t('cash_in_hand')}: {formatINR(dayClose.cashInHand)}
              </span>
              <button
                type="button"
                onClick={() => {
                  const todayStr = formatDateDDMMYYYY(getDateRangeFromPreset('today').startDate);
                  const lowCount = invSummary.lowStockProducts.length + invSummary.outOfStockProducts.length;
                  const msg = `*${state.businessProfile.shopName} — Day Summary (${todayStr})*\nSales: ${formatINR(todaySummary.salesRevenue)} (${todaySummary.saleCount} bills)\nProfit: ${formatINR(todaySummary.netProfit)}\nCash In: ${formatINR(dayClose.cashIn)} | UPI In: ${formatINR(dayClose.upiIn)}\nCredit Given: ${formatINR(dayClose.creditGiven)}\nCash Expenses: ${formatINR(dayClose.cashExp)}\n*Cash in Hand: ${formatINR(dayClose.cashInHand)}*\nTo Collect (Total): ${formatINR(customerDues)}\nLow/Out Stock: ${lowCount} item(s)`;
                  openWhatsAppMessage(state.businessProfile.mobile, msg);
                  showToast('Opening WhatsApp summary...', 'info');
                }}
                className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-emerald-50 text-emerald-700 text-[10.5px] font-bold hover:bg-emerald-100 cursor-pointer"
                title="Send nightly summary on WhatsApp"
              >
                <MessageCircle className="w-3 h-3" /> {t('share_summary')}
              </button>
            </div>
          </div>
          <div className="grid grid-cols-4 gap-2 text-center text-[10.5px]">
            <div className="rounded-xl bg-slate-50 py-1.5 px-1">
              <div className="text-slate-500">Cash In</div>
              <div className="font-extrabold text-slate-900 tabular-nums">{formatINR(dayClose.cashIn)}</div>
            </div>
            <div className="rounded-xl bg-slate-50 py-1.5 px-1">
              <div className="text-slate-500">UPI In</div>
              <div className="font-extrabold text-[#0F2A4A] tabular-nums">{formatINR(dayClose.upiIn)}</div>
            </div>
            <div className="rounded-xl bg-slate-50 py-1.5 px-1">
              <div className="text-slate-500">Credit</div>
              <div className="font-extrabold text-amber-700 tabular-nums">{formatINR(dayClose.creditGiven)}</div>
            </div>
            <div className="rounded-xl bg-slate-50 py-1.5 px-1">
              <div className="text-slate-500">Cash Exp</div>
              <div className="font-extrabold text-red-600 tabular-nums">{formatINR(dayClose.cashExp)}</div>
            </div>
          </div>
        </div>
      )}

      {/* 4 Essential Summary Cards */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
        <button onClick={() => navigateTo('payments')} className="card-surface p-3.5 text-left cursor-pointer hover:border-[#0F2A4A]/30">
          <div className="flex items-center justify-between text-[11px] font-semibold text-slate-500">
            <span>To Collect</span>
            <Wallet className="w-3.5 h-3.5 text-emerald-600" />
          </div>
          <div className="text-lg font-extrabold text-emerald-700 tabular-nums mt-1">{formatINR(customerDues)}</div>
          <div className="text-[10.5px] text-slate-400">From customers</div>
        </button>

        <button onClick={() => navigateTo('payments')} className="card-surface p-3.5 text-left cursor-pointer hover:border-[#0F2A4A]/30">
          <div className="flex items-center justify-between text-[11px] font-semibold text-slate-500">
            <span>To Pay</span>
            <ShoppingCart className="w-3.5 h-3.5 text-red-500" />
          </div>
          <div className="text-lg font-extrabold text-red-600 tabular-nums mt-1">{formatINR(supplierDues)}</div>
          <div className="text-[10.5px] text-slate-400">To suppliers</div>
        </button>

        <button onClick={() => navigateTo('inventory')} className="card-surface p-3.5 text-left cursor-pointer hover:border-[#0F2A4A]/30">
          <div className="flex items-center justify-between text-[11px] font-semibold text-slate-500">
            <span>Low Stock</span>
            <AlertTriangle className="w-3.5 h-3.5 text-amber-500" />
          </div>
          <div className="text-lg font-extrabold text-amber-700 tabular-nums mt-1">
            {invSummary.lowStockProducts.length + invSummary.outOfStockProducts.length} items
          </div>
          <div className="text-[10.5px] text-slate-400">{invSummary.outOfStockProducts.length} out of stock</div>
        </button>

        <button onClick={() => navigateTo('products')} className="card-surface p-3.5 text-left cursor-pointer hover:border-[#0F2A4A]/30">
          <div className="flex items-center justify-between text-[11px] font-semibold text-slate-500">
            <span>Stock Value</span>
            {monthSummary.netProfit >= 0 ? (
              <TrendingUp className="w-3.5 h-3.5 text-[#0F2A4A]" />
            ) : (
              <TrendingDown className="w-3.5 h-3.5 text-red-500" />
            )}
          </div>
          <div className="text-lg font-extrabold text-[#0F2A4A] tabular-nums mt-1">
            {formatINRCompact(invSummary.totalStockValue)}
          </div>
          <div className="text-[10.5px] text-slate-400">{invSummary.totalStockUnits} total units</div>
        </button>
      </div>

      {/* Single Clean Switchable Chart */}
      {canSeeFinancials && (
        <div className="card-surface p-4">
          <div className="flex items-center justify-between gap-2 mb-3">
            <h2 className="text-sm font-extrabold text-slate-900">Sales & Profit</h2>
            <div className="flex bg-slate-100 p-0.5 rounded-lg text-[11px] font-bold">
              <button
                onClick={() => setChartMode('daily')}
                className={`px-2.5 py-1 rounded-md cursor-pointer ${chartMode === 'daily' ? 'bg-white text-[#0F2A4A] shadow-sm' : 'text-slate-500'}`}
              >
                7 Days
              </button>
              <button
                onClick={() => setChartMode('monthly')}
                className={`px-2.5 py-1 rounded-md cursor-pointer ${chartMode === 'monthly' ? 'bg-white text-[#0F2A4A] shadow-sm' : 'text-slate-500'}`}
              >
                6 Months
              </button>
            </div>
          </div>
          <div className="h-52 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={chartSeries} margin={{ top: 4, right: 6, left: -14, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                <XAxis dataKey="label" tick={{ fontSize: 10, fill: '#64748B' }} />
                <YAxis tickFormatter={(v) => formatINRCompact(v).replace('₹', '')} tick={{ fontSize: 10, fill: '#64748B' }} />
                <Tooltip formatter={(val: number) => formatINR(val)} />
                <Bar dataKey="sales" name="Sales" fill="#0F2A4A" radius={[4, 4, 0, 0]} />
                <Bar dataKey="profit" name="Profit" fill="#0E9F6E" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      )}

      {/* Alerts Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
        <div className="card-surface p-4">
          <SectionHeader
            title="Pending Dues"
            action={
              <button onClick={() => navigateTo('payments')} className="text-xs font-bold text-[#0F2A4A] inline-flex items-center gap-0.5 cursor-pointer">
                View <ArrowRight className="w-3.5 h-3.5" />
              </button>
            }
          />
          {pendingDues.length === 0 ? (
            <p className="text-xs text-emerald-700 bg-emerald-50 rounded-xl p-3 font-medium">No pending customer dues!</p>
          ) : (
            <div className="space-y-2">
              {pendingDues.map((s) => {
                const overdue = isOverdue(s.dueDate, s.pendingAmount);
                return (
                  <div
                    key={s.id}
                    onClick={() => navigateTo('payments')}
                    className="flex items-center justify-between p-2.5 rounded-xl bg-slate-50 cursor-pointer hover:bg-slate-100"
                  >
                    <div className="min-w-0">
                      <div className="text-xs font-bold text-slate-900 truncate">{s.customerName}</div>
                      <div className="text-[11px] text-slate-500">{s.areaName}</div>
                    </div>
                    <div className="text-right shrink-0">
                      <div className={`text-xs font-extrabold tabular-nums ${overdue ? 'text-red-600' : 'text-amber-700'}`}>
                        {formatINR(s.pendingAmount)}
                      </div>
                      {overdue && <span className="text-[10px] font-bold text-red-600">Overdue</span>}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        <div className="card-surface p-4">
          <SectionHeader
            title="Low Stock Items"
            action={
              <button onClick={() => navigateTo('inventory')} className="text-xs font-bold text-[#0F2A4A] inline-flex items-center gap-0.5 cursor-pointer">
                Restock <ArrowRight className="w-3.5 h-3.5" />
              </button>
            }
          />
          {lowStockList.length === 0 ? (
            <p className="text-xs text-emerald-700 bg-emerald-50 rounded-xl p-3 font-medium">Stock looks good!</p>
          ) : (
            <div className="space-y-2">
              {lowStockList.map((p) => (
                <div
                  key={p.id}
                  onClick={() => navigateTo('inventory')}
                  className="flex items-center justify-between gap-2 p-2.5 rounded-xl bg-slate-50 cursor-pointer hover:bg-slate-100"
                >
                  <div className="text-xs font-bold text-slate-900 truncate">{p.name}</div>
                  <Badge tone={p.stockQty <= 0 ? 'red' : 'amber'}>
                    {p.stockQty <= 0 ? 'Out' : `${p.stockQty} left`}
                  </Badge>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Simple Recent List */}
      <div className="card-surface p-4">
        <SectionHeader title="Recent Activity" />
        <div className="divide-y divide-slate-100">
          {recentActivity.map((item) => (
            <div
              key={item.id}
              onClick={() => navigateTo(item.module)}
              className="py-2.5 flex items-center justify-between gap-2 cursor-pointer"
            >
              <div className="min-w-0">
                <div className="text-xs font-bold text-slate-900 truncate">{item.label}</div>
                <div className="text-[11px] text-slate-500">{item.sub}</div>
              </div>
              <span className={`text-xs font-extrabold tabular-nums ${item.positive ? 'text-emerald-700' : 'text-slate-700'}`}>
                {item.positive ? '+' : '-'}
                {formatINR(item.amount)}
              </span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};
