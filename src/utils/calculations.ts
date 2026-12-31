import type {
  Area,
  Customer,
  DateRange,
  Expense,
  Product,
  Purchase,
  Sale,
  Supplier,
} from '../types/models';
import { isDateInRange, isOverdue, roundCurrency, formatShortDay, daysAgoISO } from './format';

/** Only confirmed purchases affect stock, supplier dues, and reports */
export function getActivePurchases(purchases: Purchase[]): Purchase[] {
  return purchases.filter((p) => p.status === 'Confirmed');
}

/** Only completed sales affect revenue, COGS, profit, and customer dues */
export function getActiveSales(sales: Sale[]): Sale[] {
  return sales.filter((s) => s.status === 'Completed');
}

export interface FinancialSummary {
  salesRevenue: number;
  purchaseSpend: number;
  costOfGoodsSold: number;
  grossProfit: number;
  operatingExpenses: number;
  netProfit: number;
  grossMarginPct: number;
  netMarginPct: number;
  cashReceivedFromSales: number; // Actual cash/UPI/bank received on sales in range
  creditGivenInSales: number; // Unpaid portion of sales in range
  cashPaidOnPurchases: number; // Actual paid on purchases in range
  supplierCreditInRange: number;
  netCashFlow: number; // cashReceivedFromSales - cashPaidOnPurchases - operatingExpenses
  saleCount: number;
  purchaseCount: number;
  expenseCount: number;
}

/**
 * Single source of truth for accounting Profit & Loss vs Cash Flow.
 * - Gross Profit = Net Sales Revenue - COGS (weighted avg cost snapshot at sale)
 * - Net Profit = Gross Profit - Operating Expenses
 * - Does NOT subtract total purchases from sales (unsold stock stays in inventory value!)
 * - Excludes cancelled and returned transactions
 * - Keeps credit sales separate from cash received
 */
export function computeFinancialSummary(
  sales: Sale[],
  purchases: Purchase[],
  expenses: Expense[],
  range?: DateRange
): FinancialSummary {
  const activeSales = getActiveSales(sales).filter((s) =>
    range ? isDateInRange(s.saleDate, range) : true
  );
  const activePurchases = getActivePurchases(purchases).filter((p) =>
    range ? isDateInRange(p.purchaseDate, range) : true
  );
  const filteredExpenses = expenses.filter((e) =>
    range ? isDateInRange(e.date, range) : true
  );

  const salesRevenue = roundCurrency(activeSales.reduce((acc, s) => acc + s.finalTotal, 0));
  const costOfGoodsSold = roundCurrency(
    activeSales.reduce((acc, s) => acc + s.totalCostOfGoods, 0)
  );
  const cashReceivedFromSales = roundCurrency(
    activeSales.reduce((acc, s) => acc + s.amountReceived, 0)
  );
  const creditGivenInSales = roundCurrency(
    activeSales.reduce((acc, s) => acc + s.pendingAmount, 0)
  );

  const purchaseSpend = roundCurrency(activePurchases.reduce((acc, p) => acc + p.finalCost, 0));
  const cashPaidOnPurchases = roundCurrency(
    activePurchases.reduce((acc, p) => acc + p.amountPaid, 0)
  );
  const supplierCreditInRange = roundCurrency(
    activePurchases.reduce((acc, p) => acc + p.pendingAmount, 0)
  );

  const operatingExpenses = roundCurrency(filteredExpenses.reduce((acc, e) => acc + e.amount, 0));
  const grossProfit = roundCurrency(salesRevenue - costOfGoodsSold);
  const netProfit = roundCurrency(grossProfit - operatingExpenses);
  const grossMarginPct = salesRevenue > 0 ? roundCurrency((grossProfit / salesRevenue) * 100) : 0;
  const netMarginPct = salesRevenue > 0 ? roundCurrency((netProfit / salesRevenue) * 100) : 0;
  const netCashFlow = roundCurrency(
    cashReceivedFromSales - cashPaidOnPurchases - operatingExpenses
  );

  return {
    salesRevenue,
    purchaseSpend,
    costOfGoodsSold,
    grossProfit,
    operatingExpenses,
    netProfit,
    grossMarginPct,
    netMarginPct,
    cashReceivedFromSales,
    creditGivenInSales,
    cashPaidOnPurchases,
    supplierCreditInRange,
    netCashFlow,
    saleCount: activeSales.length,
    purchaseCount: activePurchases.length,
    expenseCount: filteredExpenses.length,
  };
}

/** Inventory valuation using weighted average cost */
export function computeInventorySummary(products: Product[]) {
  const totalProducts = products.length;
  const totalStockUnits = products.reduce((acc, p) => acc + Math.max(0, p.stockQty), 0);
  const totalStockValue = roundCurrency(
    products.reduce((acc, p) => acc + Math.max(0, p.stockQty) * p.weightedAvgCost, 0)
  );
  const potentialRetailValue = roundCurrency(
    products.reduce((acc, p) => acc + Math.max(0, p.stockQty) * p.sellingPrice, 0)
  );
  const outOfStockProducts = products.filter((p) => p.stockQty <= 0);
  const lowStockProducts = products.filter((p) => p.stockQty > 0 && p.stockQty <= p.minStockLevel);
  const inStockProducts = products.filter((p) => p.stockQty > p.minStockLevel);

  return {
    totalProducts,
    totalStockUnits,
    totalStockValue,
    potentialRetailValue,
    outOfStockProducts,
    lowStockProducts,
    inStockProducts,
  };
}

/** Calculate Weighted Average Cost after adding new stock */
export function calculateWeightedAvgCost(
  existingQty: number,
  existingAvgCost: number,
  addedQty: number,
  landedUnitCost: number
): number {
  const safeExistingQty = Math.max(0, existingQty);
  if (safeExistingQty + addedQty <= 0) return roundCurrency(landedUnitCost);
  const totalVal = safeExistingQty * existingAvgCost + addedQty * landedUnitCost;
  return roundCurrency(totalVal / (safeExistingQty + addedQty));
}

export interface CustomerStats {
  totalPurchases: number;
  totalPaid: number;
  outstanding: number;
  overdueAmount: number;
  orderCount: number;
  lastOrderDate?: string;
}

export function computeCustomerStats(customerId: string, sales: Sale[]): CustomerStats {
  const active = getActiveSales(sales).filter((s) => s.customerId === customerId);
  const totalPurchases = roundCurrency(active.reduce((a, s) => a + s.finalTotal, 0));
  const totalPaid = roundCurrency(active.reduce((a, s) => a + s.amountReceived, 0));
  const outstanding = roundCurrency(active.reduce((a, s) => a + s.pendingAmount, 0));
  const overdueAmount = roundCurrency(
    active.filter((s) => isOverdue(s.dueDate, s.pendingAmount)).reduce((a, s) => a + s.pendingAmount, 0)
  );
  const sortedDates = active.map((s) => s.saleDate).sort();
  return {
    totalPurchases,
    totalPaid,
    outstanding,
    overdueAmount,
    orderCount: active.length,
    lastOrderDate: sortedDates[sortedDates.length - 1],
  };
}

export interface SupplierStats {
  totalPurchases: number;
  totalPaid: number;
  outstanding: number;
  orderCount: number;
  lastPurchaseDate?: string;
}

export function computeSupplierStats(supplierId: string, purchases: Purchase[]): SupplierStats {
  const active = getActivePurchases(purchases).filter((p) => p.supplierId === supplierId);
  const totalPurchases = roundCurrency(active.reduce((a, p) => a + p.finalCost, 0));
  const totalPaid = roundCurrency(active.reduce((a, p) => a + p.amountPaid, 0));
  const outstanding = roundCurrency(active.reduce((a, p) => a + p.pendingAmount, 0));
  const sortedDates = active.map((p) => p.purchaseDate).sort();
  return {
    totalPurchases,
    totalPaid,
    outstanding,
    orderCount: active.length,
    lastPurchaseDate: sortedDates[sortedDates.length - 1],
  };
}

export interface AreaPerformance {
  area: Area;
  customerCount: number;
  saleCount: number;
  revenue: number;
  cogs: number;
  grossProfit: number;
  collected: number;
  outstanding: number;
}

export function computeAreaPerformance(
  areas: Area[],
  customers: Customer[],
  sales: Sale[],
  range?: DateRange
): AreaPerformance[] {
  const activeSales = getActiveSales(sales).filter((s) =>
    range ? isDateInRange(s.saleDate, range) : true
  );
  return areas
    .map((area) => {
      const areaCustomers = customers.filter((c) => c.areaId === area.id);
      const areaSales = activeSales.filter((s) => s.areaId === area.id);
      const revenue = roundCurrency(areaSales.reduce((a, s) => a + s.finalTotal, 0));
      const cogs = roundCurrency(areaSales.reduce((a, s) => a + s.totalCostOfGoods, 0));
      const collected = roundCurrency(areaSales.reduce((a, s) => a + s.amountReceived, 0));
      const outstanding = roundCurrency(areaSales.reduce((a, s) => a + s.pendingAmount, 0));
      return {
        area,
        customerCount: areaCustomers.length,
        saleCount: areaSales.length,
        revenue,
        cogs,
        grossProfit: roundCurrency(revenue - cogs),
        collected,
        outstanding,
      };
    })
    .sort((a, b) => b.revenue - a.revenue);
}

export interface ProductPerformance {
  product: Product;
  unitsSold: number;
  revenue: number;
  cogs: number;
  profit: number;
  marginPct: number;
}

export function computeProductPerformance(
  products: Product[],
  sales: Sale[],
  range?: DateRange
): ProductPerformance[] {
  const activeSales = getActiveSales(sales).filter((s) =>
    range ? isDateInRange(s.saleDate, range) : true
  );
  const map = new Map<string, { units: number; rev: number; cogs: number }>();

  for (const sale of activeSales) {
    for (const item of sale.items) {
      const prev = map.get(item.productId) || { units: 0, rev: 0, cogs: 0 };
      map.set(item.productId, {
        units: prev.units + item.quantity,
        rev: prev.rev + item.lineTotal,
        cogs: prev.cogs + item.unitCostAtSale * item.quantity,
      });
    }
  }

  return products.map((product) => {
    const stats = map.get(product.id) || { units: 0, rev: 0, cogs: 0 };
    const revenue = roundCurrency(stats.rev);
    const cogs = roundCurrency(stats.cogs);
    const profit = roundCurrency(revenue - cogs);
    const marginPct = revenue > 0 ? roundCurrency((profit / revenue) * 100) : 0;
    return {
      product,
      unitsSold: stats.units,
      revenue,
      cogs,
      profit,
      marginPct,
    };
  });
}

/** Build last N days chart series */
export function buildDailyTrendSeries(
  sales: Sale[],
  purchases: Purchase[],
  expenses: Expense[],
  days = 10
) {
  const activeSales = getActiveSales(sales);
  const activePurchases = getActivePurchases(purchases);
  const series = [];

  for (let i = days - 1; i >= 0; i--) {
    const iso = daysAgoISO(i);
    const daySales = activeSales.filter((s) => s.saleDate === iso);
    const dayPurchases = activePurchases.filter((p) => p.purchaseDate === iso);
    const dayExpenses = expenses.filter((e) => e.date === iso);

    const salesRev = roundCurrency(daySales.reduce((a, s) => a + s.finalTotal, 0));
    const cogs = roundCurrency(daySales.reduce((a, s) => a + s.totalCostOfGoods, 0));
    const purchaseAmt = roundCurrency(dayPurchases.reduce((a, p) => a + p.finalCost, 0));
    const expAmt = roundCurrency(dayExpenses.reduce((a, e) => a + e.amount, 0));
    const profit = roundCurrency(salesRev - cogs - expAmt);

    series.push({
      date: iso,
      label: formatShortDay(iso),
      sales: salesRev,
      purchases: purchaseAmt,
      expenses: expAmt,
      profit,
    });
  }

  return series;
}

/** Build last 6 months chart series */
export function buildMonthlyTrendSeries(
  sales: Sale[],
  purchases: Purchase[],
  expenses: Expense[],
  monthsCount = 6
) {
  const activeSales = getActiveSales(sales);
  const activePurchases = getActivePurchases(purchases);
  const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const now = new Date();
  const series = [];

  for (let i = monthsCount - 1; i >= 0; i--) {
    const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
    const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
    const label = `${months[d.getMonth()]} ${String(d.getFullYear()).slice(2)}`;

    const mSales = activeSales.filter((s) => s.saleDate.startsWith(key));
    const mPurchases = activePurchases.filter((p) => p.purchaseDate.startsWith(key));
    const mExpenses = expenses.filter((e) => e.date.startsWith(key));

    const salesRev = roundCurrency(mSales.reduce((a, s) => a + s.finalTotal, 0));
    const cogs = roundCurrency(mSales.reduce((a, s) => a + s.totalCostOfGoods, 0));
    const purchaseAmt = roundCurrency(mPurchases.reduce((a, p) => a + p.finalCost, 0));
    const expAmt = roundCurrency(mExpenses.reduce((a, e) => a + e.amount, 0));
    const grossProfit = roundCurrency(salesRev - cogs);
    const netProfit = roundCurrency(grossProfit - expAmt);

    series.push({
      key,
      label,
      sales: salesRev,
      purchases: purchaseAmt,
      expenses: expAmt,
      grossProfit,
      netProfit,
    });
  }

  return series;
}

export function computePendingReceivables(sales: Sale[]): number {
  return roundCurrency(
    getActiveSales(sales).reduce((acc, s) => acc + Math.max(0, s.pendingAmount), 0)
  );
}

export function computePendingPayables(purchases: Purchase[]): number {
  return roundCurrency(
    getActivePurchases(purchases).reduce((acc, p) => acc + Math.max(0, p.pendingAmount), 0)
  );
}

export function computeExpenseByCategory(expenses: Expense[], range?: DateRange) {
  const filtered = expenses.filter((e) => (range ? isDateInRange(e.date, range) : true));
  const map = new Map<string, number>();
  for (const e of filtered) {
    map.set(e.category, (map.get(e.category) || 0) + e.amount);
  }
  return Array.from(map.entries())
    .map(([category, amount]) => ({ category, amount: roundCurrency(amount) }))
    .sort((a, b) => b.amount - a.amount);
}

export function computePurchasesBySource(purchases: Purchase[], range?: DateRange) {
  const active = getActivePurchases(purchases).filter((p) =>
    range ? isDateInRange(p.purchaseDate, range) : true
  );
  const map = new Map<string, { amount: number; count: number }>();
  for (const p of active) {
    const prev = map.get(p.source) || { amount: 0, count: 0 };
    map.set(p.source, { amount: prev.amount + p.finalCost, count: prev.count + 1 });
  }
  return Array.from(map.entries())
    .map(([source, data]) => ({
      source,
      amount: roundCurrency(data.amount),
      count: data.count,
    }))
    .sort((a, b) => b.amount - a.amount);
}
