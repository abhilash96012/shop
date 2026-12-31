import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  BarChart3,
  BellRing,
  Box,
  IndianRupee,
  Package,
  Plus,
  ReceiptIndianRupee,
  ShoppingBag,
  ShoppingCart,
  TrendingDown,
  TrendingUp,
  Truck,
  Users,
  Wallet,
} from 'lucide-react';
import {
  Area,
  AreaChart,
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
  formatIndianNumber,
  formatINR,
  formatINRCompact,
  getDateRangeFromPreset,
  isOverdue,
} from '../utils/format';
import {
  Badge,
  DateFilterBar,
  PaymentStatusBadge,
  SectionHeader,
  StatCard,
} from '../components/ui/Primitives';

export const DashboardView: React.FC = () => {
  const { state, navigateTo, hasPermission, currentUser } = useApp();
  const [dateRange, setDateRange] = useState<DateRange>(() => getDateRangeFromPreset('this_month'));
  const canSeeFinancials = hasPermission('canViewDashboardFinancials');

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

  const filteredSummary = useMemo(
    () => computeFinancialSummary(state.sales, state.purchases, state.expenses, dateRange),
    [state.sales, state.purchases, state.expenses, dateRange]
  );

  const invSummary = useMemo(() => computeInventorySummary(state.products), [state.products]);
  const pendingReceivables = useMemo(() => computePendingReceivables(state.sales), [state.sales]);
  const pendingPayables = useMemo(() => computePendingPayables(state.purchases), [state.purchases]);

  const dailySeries = useMemo(
    () => buildDailyTrendSeries(state.sales, state.purchases, state.expenses, 10),
    [state.sales, state.purchases, state.expenses]
  );
  const monthlySeries = useMemo(
    () => buildMonthlyTrendSeries(state.sales, state.purchases, state.expenses, 6),
    [state.sales, state.purchases, state.expenses]
  );

  const recentSales = useMemo(
    () => [...state.sales].sort((a, b) => b.saleDate.localeCompare(a.saleDate)).slice(0, 4),
    [state.sales]
  );
  const recentPurchases = useMemo(
    () => [...state.purchases].sort((a, b) => b.purchaseDate.localeCompare(a.purchaseDate)).slice(0, 4),
    [state.purchases]
  );

  const recentTransactions = useMemo(() => {
    const items = [
      ...getActiveSales(state.sales).map((s) => ({
        id: s.id,
        type: 'Sale' as const,
        party: s.customerName,
        sub: s.areaName,
        date: s.saleDate,
        amount: s.finalTotal,
        positive: true,
        module: 'sales' as const,
      })),
      ...getActivePurchases(state.purchases).map((p) => ({
        id: p.id,
        type: 'Purchase' as const,
        party: p.supplierName,
        sub: p.source,
        date: p.purchaseDate,
        amount: p.finalCost,
        positive: false,
        module: 'purchases' as const,
      })),
      ...state.expenses.map((e) => ({
        id: e.id,
        type: 'Expense' as const,
        party: e.category,
        sub: e.description,
        date: e.date,
        amount: e.amount,
        positive: false,
        module: 'expenses' as const,
      })),
    ];
    return items.sort((a, b) => b.date.localeCompare(a.date)).slice(0, 6);
  }, [state.sales, state.purchases, state.expenses]);

  const lowAndOutStock = useMemo(
    () => [...invSummary.outOfStockProducts, ...invSummary.lowStockProducts].slice(0, 5),
    [invSummary]
  );

  const pendingReminders = useMemo(
    () =>
      getActiveSales(state.sales)
        .filter((s) => s.pendingAmount > 0)
        .sort((a, b) => (a.dueDate || '9999').localeCompare(b.dueDate || '9999'))
        .slice(0, 4),
    [state.sales]
  );

  const quickActions = [
    { label: 'Add Purchase', icon: ShoppingCart, module: 'purchases' as const, tone: 'bg-[#0F2A4A] text-white' },
    { label: 'Create Sale', icon: ShoppingBag, module: 'sales' as const, tone: 'bg-[#0E9F6E] text-white' },
    { label: 'Add Product', icon: Package, module: 'products' as const, tone: 'bg-sky-700 text-white' },
    { label: 'Add Customer', icon: Users, module: 'customers' as const, tone: 'bg-indigo-700 text-white' },
    { label: 'Add Expense', icon: ReceiptIndianRupee, module: 'expenses' as const, tone: 'bg-amber-600 text-white' },
    { label: 'View Reports', icon: BarChart3, module: 'reports' as const, tone: 'bg-slate-800 text-white' },
  ];

  const rangeLabel =
    dateRange.preset === 'today'
      ? "Today's"
      : dateRange.preset === 'yesterday'
        ? "Yesterday's"
        : dateRange.preset === 'this_week'
          ? 'This Week'
          : dateRange.preset === 'this_month'
            ? 'This Month'
            : dateRange.preset === 'all'
              ? 'All Time'
              : `${formatDateDDMMYYYY(dateRange.startDate)} – ${formatDateDDMMYYYY(dateRange.endDate)}`;

  return (
    <div className="space-y-5 animate-fade-in-up">
      {/* Greeting Hero Banner */}
      <div className="rounded-3xl bg-gradient-to-br from-[#0F2A4A] via-[#15365F] to-[#1E4D87] text-white p-4 sm:p-5 shadow-lg">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <p className="text-xs text-sky-200 font-medium">
              Welcome back, {currentUser?.name.split(' ')[0]}
            </p>
            <h2 className="text-lg sm:text-xl font-extrabold tracking-tight mt-0.5">
              {state.businessProfile.shopName}
            </h2>
            <p className="text-[11px] text-sky-200/80 mt-0.5">
              {formatDateDDMMYYYY(getDateRangeFromPreset('today').startDate)} • {invSummary.totalProducts} products tracked
            </p>
          </div>
          {canSeeFinancials && (
            <div className="rounded-2xl bg-white/10 backdrop-blur border border-white/15 px-3.5 py-2 text-right">
              <div className="text-[10.5px] text-sky-200 uppercase font-semibold tracking-wide">
                Today&apos;s Est. Profit
              </div>
              <div
                className={`text-lg font-extrabold tabular-nums ${
                  todaySummary.netProfit >= 0 ? 'text-emerald-300' : 'text-red-300'
                }`}
              >
                {formatINR(todaySummary.netProfit)}
              </div>
            </div>
          )}
        </div>

        {/* Today strip inside hero */}
        {canSeeFinancials && (
          <div className="grid grid-cols-3 gap-2 mt-4 pt-3.5 border-t border-white/15">
            <div>
              <div className="text-[10.5px] text-sky-200/80">Today&apos;s Sales</div>
              <div className="text-sm sm:text-base font-extrabold tabular-nums">
                {formatINR(todaySummary.salesRevenue)}
              </div>
            </div>
            <div>
              <div className="text-[10.5px] text-sky-200/80">Today&apos;s Purchases</div>
              <div className="text-sm sm:text-base font-extrabold tabular-nums">
                {formatINR(todaySummary.purchaseSpend)}
              </div>
            </div>
            <div>
              <div className="text-[10.5px] text-sky-200/80">Today&apos;s Expenses</div>
              <div className="text-sm sm:text-base font-extrabold tabular-nums">
                {formatINR(todaySummary.operatingExpenses)}
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Quick Actions */}
      <section>
        <SectionHeader title="Quick Actions" />
        <div className="grid grid-cols-3 sm:grid-cols-6 gap-2.5">
          {quickActions.map((qa) => {
            const Icon = qa.icon;
            return (
              <button
                key={qa.label}
                type="button"
                onClick={() => navigateTo(qa.module)}
                className="card-surface p-3 flex flex-col items-center justify-center gap-2 hover:border-[#0F2A4A]/30 active:scale-[0.97] transition-all cursor-pointer"
              >
                <div className={`w-10 h-10 rounded-2xl flex items-center justify-center shadow-sm ${qa.tone}`}>
                  <Icon className="w-5 h-5" />
                </div>
                <span className="text-[11px] font-bold text-slate-700 text-center leading-tight">
                  {qa.label}
                </span>
              </button>
            );
          })}
        </div>
      </section>

      {/* Date Filter Bar */}
      <section className="space-y-3">
        <SectionHeader
          title="Financial Overview"
          subtitle={canSeeFinancials ? `Filtered by: ${rangeLabel}` : 'Summary metrics'}
        />
        <DateFilterBar range={dateRange} onChange={setDateRange} />

        {canSeeFinancials ? (
          <>
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
              <StatCard
                label={`${rangeLabel} Sales`}
                value={formatINR(filteredSummary.salesRevenue)}
                sublabel={`${filteredSummary.saleCount} completed bill(s)`}
                icon={<ShoppingBag className="w-4 h-4" />}
                tone="navy"
                onClick={() => navigateTo('sales')}
              />
              <StatCard
                label={`${rangeLabel} Purchases`}
                value={formatINR(filteredSummary.purchaseSpend)}
                sublabel={`${filteredSummary.purchaseCount} confirmed order(s)`}
                icon={<ShoppingCart className="w-4 h-4" />}
                tone="slate"
                onClick={() => navigateTo('purchases')}
              />
              <StatCard
                label={`${rangeLabel} Expenses`}
                value={formatINR(filteredSummary.operatingExpenses)}
                sublabel={`${filteredSummary.expenseCount} expense entries`}
                icon={<ReceiptIndianRupee className="w-4 h-4" />}
                tone="amber"
                onClick={() => navigateTo('expenses')}
              />
              <StatCard
                label={`${rangeLabel} Net Profit`}
                value={formatINR(filteredSummary.netProfit)}
                sublabel={`Margin: ${filteredSummary.netMarginPct}% (Cash flow: ${formatINRCompact(filteredSummary.netCashFlow)})`}
                icon={
                  filteredSummary.netProfit >= 0 ? (
                    <TrendingUp className="w-4 h-4" />
                  ) : (
                    <TrendingDown className="w-4 h-4" />
                  )
                }
                tone={filteredSummary.netProfit >= 0 ? 'green' : 'red'}
                onClick={() => navigateTo('pnl')}
              />
            </div>

            {/* Monthly Summary Strip */}
            <div className="card-surface p-4 grid grid-cols-2 sm:grid-cols-4 gap-3 bg-[#F8FAFC]">
              <div>
                <div className="text-[11px] font-semibold text-slate-500">Monthly Sales</div>
                <div className="text-sm font-extrabold text-[#0F2A4A] tabular-nums mt-0.5">
                  {formatINR(monthSummary.salesRevenue)}
                </div>
              </div>
              <div>
                <div className="text-[11px] font-semibold text-slate-500">Monthly Purchases</div>
                <div className="text-sm font-extrabold text-slate-800 tabular-nums mt-0.5">
                  {formatINR(monthSummary.purchaseSpend)}
                </div>
              </div>
              <div>
                <div className="text-[11px] font-semibold text-slate-500">Monthly Expenses</div>
                <div className="text-sm font-extrabold text-amber-700 tabular-nums mt-0.5">
                  {formatINR(monthSummary.operatingExpenses)}
                </div>
              </div>
              <div>
                <div className="text-[11px] font-semibold text-slate-500">Monthly Net Profit</div>
                <div
                  className={`text-sm font-extrabold tabular-nums mt-0.5 ${
                    monthSummary.netProfit >= 0 ? 'text-emerald-700' : 'text-red-600'
                  }`}
                >
                  {formatINR(monthSummary.netProfit)}
                </div>
              </div>
            </div>
          </>
        ) : (
          <div className="card-surface p-4 text-xs text-slate-600 flex items-center gap-2.5">
            <IndianRupee className="w-4 h-4 text-[#0F2A4A] shrink-0" />
            <span>
              Sensitive revenue and profit figures are hidden for your employee account. You can manage daily stock, sales, and customer tasks from the quick actions above.
            </span>
          </div>
        )}
      </section>

      {/* Business Overview KPIs */}
      <section>
        <SectionHeader title="Business Overview" subtitle="Live stock, parties & payment balances" />
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3">
          <StatCard
            label="Total Products"
            value={formatIndianNumber(invSummary.totalProducts)}
            sublabel={`Stock value: ${formatINRCompact(invSummary.totalStockValue)}`}
            icon={<Package className="w-4 h-4" />}
            tone="navy"
            onClick={() => navigateTo('products')}
          />
          <StatCard
            label="Available Stock"
            value={`${formatIndianNumber(invSummary.totalStockUnits)}`}
            sublabel="Total units in hand"
            icon={<Box className="w-4 h-4" />}
            tone="green"
            onClick={() => navigateTo('inventory')}
          />
          <StatCard
            label="Low / Out of Stock"
            value={String(invSummary.lowStockProducts.length + invSummary.outOfStockProducts.length)}
            sublabel={`${invSummary.outOfStockProducts.length} out • ${invSummary.lowStockProducts.length} low`}
            icon={<AlertTriangle className="w-4 h-4" />}
            tone={invSummary.outOfStockProducts.length > 0 ? 'red' : 'amber'}
            onClick={() => navigateTo('inventory')}
          />
          <StatCard
            label="Customers"
            value={String(state.customers.length)}
            sublabel={`Across ${state.areas.length} areas`}
            icon={<Users className="w-4 h-4" />}
            tone="navy"
            onClick={() => navigateTo('customers')}
          />
          <StatCard
            label="Suppliers"
            value={String(state.suppliers.length)}
            sublabel="Online & offline sources"
            icon={<Truck className="w-4 h-4" />}
            tone="slate"
            onClick={() => navigateTo('suppliers')}
          />
          <StatCard
            label="Customer Dues"
            value={formatINR(pendingReceivables)}
            sublabel="Pending receivables"
            icon={<Wallet className="w-4 h-4" />}
            tone={pendingReceivables > 0 ? 'amber' : 'green'}
            onClick={() => navigateTo('payments')}
          />
          <StatCard
            label="Supplier Dues"
            value={formatINR(pendingPayables)}
            sublabel="Pending payables"
            icon={<ShoppingCart className="w-4 h-4" />}
            tone={pendingPayables > 0 ? 'red' : 'green'}
            onClick={() => navigateTo('payments')}
          />
          {canSeeFinancials && (
            <StatCard
              label="Cash Received"
              value={formatINR(filteredSummary.cashReceivedFromSales)}
              sublabel={`Credit given: ${formatINRCompact(filteredSummary.creditGivenInSales)}`}
              icon={<IndianRupee className="w-4 h-4" />}
              tone="green"
              onClick={() => navigateTo('payments')}
            />
          )}
        </div>
      </section>

      {/* Charts Grid */}
      {canSeeFinancials && (
        <section className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {/* Daily Sales Chart */}
          <div className="card-surface p-4">
            <SectionHeader title="Daily Sales (Last 10 Days)" subtitle="Completed invoices only" />
            <div className="h-56 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={dailySeries} margin={{ top: 5, right: 8, left: -12, bottom: 0 }}>
                  <defs>
                    <linearGradient id="salesFill" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#0F2A4A" stopOpacity={0.28} />
                      <stop offset="95%" stopColor="#0F2A4A" stopOpacity={0.02} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                  <XAxis dataKey="label" tick={{ fontSize: 10, fill: '#64748B' }} />
                  <YAxis tickFormatter={(v) => formatINRCompact(v).replace('₹', '')} tick={{ fontSize: 10, fill: '#64748B' }} />
                  <Tooltip formatter={(val: number) => formatINR(val)} />
                  <Area type="monotone" dataKey="sales" name="Sales" stroke="#0F2A4A" strokeWidth={2.5} fill="url(#salesFill)" />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          </div>

          {/* Monthly Revenue Chart */}
          <div className="card-surface p-4">
            <SectionHeader title="Monthly Revenue (6 Months)" subtitle="Sales trend across months" />
            <div className="h-56 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={monthlySeries} margin={{ top: 5, right: 8, left: -12, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                  <XAxis dataKey="label" tick={{ fontSize: 10, fill: '#64748B' }} />
                  <YAxis tickFormatter={(v) => formatINRCompact(v).replace('₹', '')} tick={{ fontSize: 10, fill: '#64748B' }} />
                  <Tooltip formatter={(val: number) => formatINR(val)} />
                  <Bar dataKey="sales" name="Revenue" fill="#1E4D87" radius={[6, 6, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>

          {/* Profit & Loss Chart */}
          <div className="card-surface p-4">
            <SectionHeader title="Profit & Loss Trend" subtitle="Gross profit vs operating expenses vs net profit" />
            <div className="h-56 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={monthlySeries} margin={{ top: 5, right: 8, left: -12, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                  <XAxis dataKey="label" tick={{ fontSize: 10, fill: '#64748B' }} />
                  <YAxis tickFormatter={(v) => formatINRCompact(v).replace('₹', '')} tick={{ fontSize: 10, fill: '#64748B' }} />
                  <Tooltip formatter={(val: number) => formatINR(val)} />
                  <Legend wrapperStyle={{ fontSize: 11 }} />
                  <Bar dataKey="grossProfit" name="Gross Profit" fill="#0F2A4A" radius={[4, 4, 0, 0]} />
                  <Bar dataKey="expenses" name="Expenses" fill="#DC2626" radius={[4, 4, 0, 0]} />
                  <Bar dataKey="netProfit" name="Net Profit" fill="#0E9F6E" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>

          {/* Purchase vs Sales Chart */}
          <div className="card-surface p-4">
            <SectionHeader title="Purchase vs Sales" subtitle="Last 10 days comparison" />
            <div className="h-56 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={dailySeries} margin={{ top: 5, right: 8, left: -12, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                  <XAxis dataKey="label" tick={{ fontSize: 10, fill: '#64748B' }} />
                  <YAxis tickFormatter={(v) => formatINRCompact(v).replace('₹', '')} tick={{ fontSize: 10, fill: '#64748B' }} />
                  <Tooltip formatter={(val: number) => formatINR(val)} />
                  <Legend wrapperStyle={{ fontSize: 11 }} />
                  <Bar dataKey="sales" name="Sales" fill="#0E9F6E" radius={[4, 4, 0, 0]} />
                  <Bar dataKey="purchases" name="Purchases" fill="#0F2A4A" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>
        </section>
      )}

      {/* Alerts & Reminders */}
      <section className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {/* Low Stock Alerts */}
        <div className="card-surface p-4">
          <SectionHeader
            title="Low-Stock Alerts"
            subtitle="Reorder soon to avoid missed sales"
            action={
              <button
                onClick={() => navigateTo('inventory')}
                className="text-xs font-bold text-[#0F2A4A] inline-flex items-center gap-1 cursor-pointer"
              >
                Manage <ArrowRight className="w-3.5 h-3.5" />
              </button>
            }
          />
          {lowAndOutStock.length === 0 ? (
            <p className="text-xs text-emerald-700 bg-emerald-50 rounded-xl p-3 font-medium">
              All products are above their minimum stock levels.
            </p>
          ) : (
            <div className="space-y-2">
              {lowAndOutStock.map((p) => (
                <div
                  key={p.id}
                  onClick={() => navigateTo('inventory', p.id)}
                  className="flex items-center justify-between gap-3 p-2.5 rounded-xl bg-slate-50 hover:bg-slate-100 cursor-pointer transition-colors"
                >
                  <div className="min-w-0">
                    <div className="text-xs font-bold text-slate-900 truncate">{p.name}</div>
                    <div className="text-[11px] text-slate-500">
                      Min level: {p.minStockLevel} {p.unit} • {p.purchaseSource}
                    </div>
                  </div>
                  <Badge tone={p.stockQty <= 0 ? 'red' : 'amber'}>
                    {p.stockQty <= 0 ? 'Out of Stock' : `${p.stockQty} left`}
                  </Badge>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Pending Payment Reminders */}
        <div className="card-surface p-4">
          <SectionHeader
            title="Pending Payment Reminders"
            subtitle="Customer credit dues to follow up"
            action={
              <button
                onClick={() => navigateTo('payments')}
                className="text-xs font-bold text-[#0F2A4A] inline-flex items-center gap-1 cursor-pointer"
              >
                Collect <ArrowRight className="w-3.5 h-3.5" />
              </button>
            }
          />
          {pendingReminders.length === 0 ? (
            <p className="text-xs text-emerald-700 bg-emerald-50 rounded-xl p-3 font-medium">
              No pending customer payments!
            </p>
          ) : (
            <div className="space-y-2">
              {pendingReminders.map((s) => {
                const overdue = isOverdue(s.dueDate, s.pendingAmount);
                return (
                  <div
                    key={s.id}
                    onClick={() => navigateTo('payments', s.id)}
                    className="flex items-center justify-between gap-3 p-2.5 rounded-xl bg-slate-50 hover:bg-slate-100 cursor-pointer transition-colors"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <div
                        className={`w-8 h-8 rounded-xl flex items-center justify-center shrink-0 ${
                          overdue ? 'bg-red-100 text-red-600' : 'bg-amber-100 text-amber-700'
                        }`}
                      >
                        <BellRing className="w-4 h-4" />
                      </div>
                      <div className="min-w-0">
                        <div className="text-xs font-bold text-slate-900 truncate">
                          {s.customerName}
                        </div>
                        <div className="text-[11px] text-slate-500">
                          {s.id} • Due: {s.dueDate ? formatDateDDMMYYYY(s.dueDate) : 'Unset'}
                        </div>
                      </div>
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
      </section>

      {/* Recent Transactions + Recent Sales + Recent Purchases */}
      <section className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <div className="card-surface p-4">
          <SectionHeader title="Recent Transactions" />
          <div className="divide-y divide-slate-100">
            {recentTransactions.map((t) => (
              <div
                key={`${t.type}_${t.id}`}
                onClick={() => navigateTo(t.module, t.id)}
                className="py-2.5 flex items-center justify-between gap-2 cursor-pointer hover:bg-slate-50 -mx-2 px-2 rounded-lg"
              >
                <div className="min-w-0">
                  <div className="text-xs font-bold text-slate-900 truncate">{t.party}</div>
                  <div className="text-[11px] text-slate-500 truncate">
                    {t.type} • {formatDateDDMMYYYY(t.date)}
                  </div>
                </div>
                <span
                  className={`text-xs font-extrabold tabular-nums shrink-0 ${
                    t.positive ? 'text-emerald-700' : 'text-slate-700'
                  }`}
                >
                  {t.positive ? '+' : '-'}
                  {formatINR(t.amount)}
                </span>
              </div>
            ))}
          </div>
        </div>

        <div className="card-surface p-4">
          <SectionHeader
            title="Recent Sales"
            action={
              <button onClick={() => navigateTo('sales')} className="text-xs font-bold text-[#0F2A4A] cursor-pointer">
                View All
              </button>
            }
          />
          <div className="space-y-2">
            {recentSales.map((s) => (
              <div
                key={s.id}
                onClick={() => navigateTo('sales', s.id)}
                className="p-2.5 rounded-xl bg-slate-50 hover:bg-slate-100 flex items-center justify-between gap-2 cursor-pointer"
              >
                <div className="min-w-0">
                  <div className="text-xs font-bold text-slate-900 truncate">{s.customerName}</div>
                  <div className="text-[11px] text-slate-500">
                    {s.id} • {formatDateDDMMYYYY(s.saleDate)}
                  </div>
                </div>
                <div className="text-right shrink-0 space-y-0.5">
                  <div className="text-xs font-extrabold text-[#0F2A4A] tabular-nums">
                    {formatINR(s.finalTotal)}
                  </div>
                  <PaymentStatusBadge status={s.paymentStatus} />
                </div>
              </div>
            ))}
          </div>
        </div>

        <div className="card-surface p-4">
          <SectionHeader
            title="Recent Purchases"
            action={
              <button onClick={() => navigateTo('purchases')} className="text-xs font-bold text-[#0F2A4A] cursor-pointer">
                View All
              </button>
            }
          />
          <div className="space-y-2">
            {recentPurchases.map((p) => (
              <div
                key={p.id}
                onClick={() => navigateTo('purchases', p.id)}
                className="p-2.5 rounded-xl bg-slate-50 hover:bg-slate-100 flex items-center justify-between gap-2 cursor-pointer"
              >
                <div className="min-w-0">
                  <div className="text-xs font-bold text-slate-900 truncate">{p.supplierName}</div>
                  <div className="text-[11px] text-slate-500">
                    {p.source} • {formatDateDDMMYYYY(p.purchaseDate)}
                  </div>
                </div>
                <div className="text-right shrink-0 space-y-0.5">
                  <div className="text-xs font-extrabold text-slate-900 tabular-nums">
                    {formatINR(p.finalCost)}
                  </div>
                  <PaymentStatusBadge status={p.paymentStatus} />
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>
    </div>
  );
};
