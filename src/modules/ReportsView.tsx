import React, { useMemo, useState } from 'react';
import {
  FileSpreadsheet,
  FileText,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import type { DateRange } from '../types/models';
import {
  computeAreaPerformance,
  computeCustomerStats,
  computeFinancialSummary,
  computeProductPerformance,
  computeSupplierStats,
  getActivePurchases,
  getActiveSales,
} from '../utils/calculations';
import { exportToExcel, exportToPDF } from '../utils/export';
import { formatDateDDMMYYYY, formatINR, getDateRangeFromPreset, isDateInRange } from '../utils/format';
import {
  AccessDeniedView,
  Button,
  DateFilterBar,
  SearchBar,
} from '../components/ui/Primitives';

type ReportType =
  | 'sales'
  | 'purchases'
  | 'inventory'
  | 'products'
  | 'customers'
  | 'suppliers'
  | 'areas'
  | 'expenses'
  | 'pnl'
  | 'payments';

const REPORT_TABS: { id: ReportType; label: string }[] = [
  { id: 'sales', label: 'Sales' },
  { id: 'purchases', label: 'Purchases' },
  { id: 'inventory', label: 'Inventory' },
  { id: 'products', label: 'Product Perf.' },
  { id: 'customers', label: 'Customers' },
  { id: 'suppliers', label: 'Suppliers' },
  { id: 'areas', label: 'Area Sales' },
  { id: 'expenses', label: 'Expenses' },
  { id: 'pnl', label: 'Profit & Loss' },
  { id: 'payments', label: 'Payments' },
];

export const ReportsView: React.FC = () => {
  const { state, hasPermission, showToast } = useApp();
  const [reportType, setReportType] = useState<ReportType>('sales');
  const [dateRange, setDateRange] = useState<DateRange>(() => getDateRangeFromPreset('all'));
  const [search, setSearch] = useState('');

  if (!hasPermission('canViewReports')) {
    return <AccessDeniedView moduleName="Business Reports" />;
  }

  const reportData = useMemo((): {
    title: string;
    headers: string[];
    rows: (string | number)[][];
    summary: { label: string; value: string }[];
  } => {
    const q = search.trim().toLowerCase();

    switch (reportType) {
      case 'sales': {
        const list = getActiveSales(state.sales)
          .filter((s) => isDateInRange(s.saleDate, dateRange))
          .filter((s) => (!q ? true : s.customerName.toLowerCase().includes(q) || s.id.toLowerCase().includes(q) || s.areaName.toLowerCase().includes(q)));
        return {
          title: 'Sales Report',
          headers: ['Invoice', 'Date', 'Customer', 'Area', 'Total', 'Received', 'Pending', 'Status'],
          rows: list.map((s) => [s.id, formatDateDDMMYYYY(s.saleDate), s.customerName, s.areaName, formatINR(s.finalTotal), formatINR(s.amountReceived), formatINR(s.pendingAmount), s.paymentStatus]),
          summary: [
            { label: 'Bills', value: String(list.length) },
            { label: 'Total Sales', value: formatINR(list.reduce((a, b) => a + b.finalTotal, 0)) },
            { label: 'Received', value: formatINR(list.reduce((a, b) => a + b.amountReceived, 0)) },
            { label: 'Pending', value: formatINR(list.reduce((a, b) => a + b.pendingAmount, 0)) },
          ],
        };
      }
      case 'purchases': {
        const list = getActivePurchases(state.purchases)
          .filter((p) => isDateInRange(p.purchaseDate, dateRange))
          .filter((p) => (!q ? true : p.supplierName.toLowerCase().includes(q) || p.source.toLowerCase().includes(q) || p.id.toLowerCase().includes(q)));
        return {
          title: 'Purchase Report',
          headers: ['Order ID', 'Date', 'Source', 'Supplier', 'Final Cost', 'Paid', 'Pending', 'Status'],
          rows: list.map((p) => [p.id, formatDateDDMMYYYY(p.purchaseDate), p.source, p.supplierName, formatINR(p.finalCost), formatINR(p.amountPaid), formatINR(p.pendingAmount), p.paymentStatus]),
          summary: [
            { label: 'Orders', value: String(list.length) },
            { label: 'Total Spend', value: formatINR(list.reduce((a, b) => a + b.finalCost, 0)) },
            { label: 'Paid', value: formatINR(list.reduce((a, b) => a + b.amountPaid, 0)) },
            { label: 'Payable', value: formatINR(list.reduce((a, b) => a + b.pendingAmount, 0)) },
          ],
        };
      }
      case 'inventory': {
        const list = state.products.filter((p) => (!q ? true : p.name.toLowerCase().includes(q) || p.category.toLowerCase().includes(q)));
        const stockVal = list.reduce((a, p) => a + Math.max(0, p.stockQty) * p.weightedAvgCost, 0);
        return {
          title: 'Inventory Valuation Report',
          headers: ['Product', 'Category', 'Qty', 'Unit', 'WAC Cost', 'Sell Price', 'Stock Value'],
          rows: list.map((p) => [p.name, p.category, p.stockQty, p.unit, formatINR(p.weightedAvgCost, true), formatINR(p.sellingPrice), formatINR(Math.max(0, p.stockQty) * p.weightedAvgCost)]),
          summary: [
            { label: 'SKUs', value: String(list.length) },
            { label: 'Units', value: String(list.reduce((a, p) => a + Math.max(0, p.stockQty), 0)) },
            { label: 'Stock Value', value: formatINR(stockVal) },
            { label: 'Low/Out', value: String(list.filter((p) => p.stockQty <= p.minStockLevel).length) },
          ],
        };
      }
      case 'products': {
        const perf = computeProductPerformance(state.products, state.sales, dateRange)
          .filter((p) => (!q ? true : p.product.name.toLowerCase().includes(q)))
          .sort((a, b) => b.revenue - a.revenue);
        return {
          title: 'Product Performance Report',
          headers: ['Product', 'Units Sold', 'Revenue', 'COGS', 'Gross Profit', 'Margin %'],
          rows: perf.map((p) => [p.product.name, p.unitsSold, formatINR(p.revenue), formatINR(p.cogs), formatINR(p.profit), `${p.marginPct}%`]),
          summary: [
            { label: 'Units Sold', value: String(perf.reduce((a, p) => a + p.unitsSold, 0)) },
            { label: 'Revenue', value: formatINR(perf.reduce((a, p) => a + p.revenue, 0)) },
            { label: 'Profit', value: formatINR(perf.reduce((a, p) => a + p.profit, 0)) },
            { label: 'Top Seller', value: perf[0]?.product.name.split(' ')[0] || '-' },
          ],
        };
      }
      case 'customers': {
        const list = state.customers.filter((c) => (!q ? true : c.name.toLowerCase().includes(q) || c.mobile.includes(q)));
        const rowsData = list.map((c) => ({ c, stats: computeCustomerStats(c.id, state.sales) }));
        return {
          title: 'Customer Report',
          headers: ['Customer', 'Type', 'Mobile', 'Orders', 'Total Billed', 'Paid', 'Outstanding'],
          rows: rowsData.map(({ c, stats }) => [c.name, c.customerType, c.mobile, stats.orderCount, formatINR(stats.totalPurchases), formatINR(stats.totalPaid), formatINR(stats.outstanding)]),
          summary: [
            { label: 'Customers', value: String(list.length) },
            { label: 'Total Billed', value: formatINR(rowsData.reduce((a, r) => a + r.stats.totalPurchases, 0)) },
            { label: 'Paid', value: formatINR(rowsData.reduce((a, r) => a + r.stats.totalPaid, 0)) },
            { label: 'Outstanding', value: formatINR(rowsData.reduce((a, r) => a + r.stats.outstanding, 0)) },
          ],
        };
      }
      case 'suppliers': {
        const list = state.suppliers.filter((s) => (!q ? true : s.name.toLowerCase().includes(q) || s.purchaseSource.toLowerCase().includes(q)));
        const rowsData = list.map((s) => ({ s, stats: computeSupplierStats(s.id, state.purchases) }));
        return {
          title: 'Supplier Report',
          headers: ['Supplier', 'Source', 'Contact', 'Orders', 'Purchased', 'Paid', 'Payable'],
          rows: rowsData.map(({ s, stats }) => [s.name, s.purchaseSource, s.contactNumber, stats.orderCount, formatINR(stats.totalPurchases), formatINR(stats.totalPaid), formatINR(stats.outstanding)]),
          summary: [
            { label: 'Suppliers', value: String(list.length) },
            { label: 'Purchased', value: formatINR(rowsData.reduce((a, r) => a + r.stats.totalPurchases, 0)) },
            { label: 'Paid', value: formatINR(rowsData.reduce((a, r) => a + r.stats.totalPaid, 0)) },
            { label: 'Payable', value: formatINR(rowsData.reduce((a, r) => a + r.stats.outstanding, 0)) },
          ],
        };
      }
      case 'areas': {
        const list = computeAreaPerformance(state.areas, state.customers, state.sales, dateRange)
          .filter((a) => (!q ? true : a.area.name.toLowerCase().includes(q)));
        return {
          title: 'Area-Wise Sales Report',
          headers: ['Area', 'City', 'Customers', 'Bills', 'Revenue', 'Gross Profit', 'Outstanding'],
          rows: list.map((a) => [a.area.name, a.area.city, a.customerCount, a.saleCount, formatINR(a.revenue), formatINR(a.grossProfit), formatINR(a.outstanding)]),
          summary: [
            { label: 'Areas', value: String(list.length) },
            { label: 'Revenue', value: formatINR(list.reduce((a, r) => a + r.revenue, 0)) },
            { label: 'Profit', value: formatINR(list.reduce((a, r) => a + r.grossProfit, 0)) },
            { label: 'Due', value: formatINR(list.reduce((a, r) => a + r.outstanding, 0)) },
          ],
        };
      }
      case 'expenses': {
        const list = state.expenses
          .filter((e) => isDateInRange(e.date, dateRange))
          .filter((e) => (!q ? true : e.description.toLowerCase().includes(q) || e.category.toLowerCase().includes(q)));
        return {
          title: 'Expense Report',
          headers: ['ID', 'Date', 'Category', 'Description', 'Method', 'Amount'],
          rows: list.map((e) => [e.id, formatDateDDMMYYYY(e.date), e.category, e.description, e.paymentMethod, formatINR(e.amount)]),
          summary: [
            { label: 'Entries', value: String(list.length) },
            { label: 'Total Expenses', value: formatINR(list.reduce((a, e) => a + e.amount, 0)) },
          ],
        };
      }
      case 'pnl': {
        const fin = computeFinancialSummary(state.sales, state.purchases, state.expenses, dateRange);
        return {
          title: 'Profit & Loss Statement',
          headers: ['Metric', 'Amount / Value'],
          rows: [
            ['Net Sales Revenue', formatINR(fin.salesRevenue, true)],
            ['Cost of Goods Sold (COGS)', formatINR(fin.costOfGoodsSold, true)],
            ['Gross Profit', formatINR(fin.grossProfit, true)],
            ['Gross Margin %', `${fin.grossMarginPct}%`],
            ['Operating Expenses', formatINR(fin.operatingExpenses, true)],
            ['Net Profit', formatINR(fin.netProfit, true)],
            ['Net Margin %', `${fin.netMarginPct}%`],
            ['Cash Received From Sales', formatINR(fin.cashReceivedFromSales, true)],
            ['Credit Given (Receivable)', formatINR(fin.creditGivenInSales, true)],
            ['Net Cash Flow', formatINR(fin.netCashFlow, true)],
          ],
          summary: [
            { label: 'Revenue', value: formatINR(fin.salesRevenue) },
            { label: 'Gross Profit', value: formatINR(fin.grossProfit) },
            { label: 'Expenses', value: formatINR(fin.operatingExpenses) },
            { label: 'Net Profit', value: formatINR(fin.netProfit) },
          ],
        };
      }
      case 'payments': {
        const list = state.payments
          .filter((p) => isDateInRange(p.paymentDate, dateRange))
          .filter((p) => (!q ? true : p.partyName.toLowerCase().includes(q) || p.referenceId.toLowerCase().includes(q)));
        return {
          title: 'Payments Report',
          headers: ['Date', 'Type', 'Party', 'Reference', 'Method', 'Amount'],
          rows: list.map((p) => [formatDateDDMMYYYY(p.paymentDate), p.direction === 'customer' ? 'Received' : 'Paid', p.partyName, p.referenceId, p.paymentMethod, formatINR(p.amount)]),
          summary: [
            { label: 'Records', value: String(list.length) },
            { label: 'Received', value: formatINR(list.filter((p) => p.direction === 'customer').reduce((a, p) => a + p.amount, 0)) },
            { label: 'Paid', value: formatINR(list.filter((p) => p.direction === 'supplier').reduce((a, p) => a + p.amount, 0)) },
          ],
        };
      }
    }
  }, [reportType, state, dateRange, search]);

  const handleExportPDF = () => {
    exportToPDF({
      title: reportData.title,
      subtitle: `${formatDateDDMMYYYY(dateRange.startDate)} to ${formatDateDDMMYYYY(dateRange.endDate)}`,
      businessName: state.businessProfile.shopName,
      headers: reportData.headers,
      rows: reportData.rows,
      summaryPairs: reportData.summary,
      fileName: `ssm_${reportType}_report`,
    });
    showToast(`${reportData.title} PDF downloaded!`, 'success');
  };

  const handleExportExcel = () => {
    const objects = reportData.rows.map((row) => {
      const obj: Record<string, string | number> = {};
      reportData.headers.forEach((h, i) => {
        obj[h] = row[i];
      });
      return obj;
    });
    exportToExcel(reportData.title, `ssm_${reportType}_report`, objects);
    showToast(`${reportData.title} Excel downloaded!`, 'success');
  };

  return (
    <div className="space-y-4 animate-fade-in-up">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-extrabold text-slate-900">Business Reports & Export</h2>
          <p className="text-xs text-slate-500">Export real PDF & Excel (.xlsx) reports for accounting</p>
        </div>
        <div className="flex gap-2">
          <Button variant="outline" size="sm" onClick={handleExportExcel}>
            <FileSpreadsheet className="w-4 h-4 text-emerald-700" /> Excel
          </Button>
          <Button size="sm" onClick={handleExportPDF}>
            <FileText className="w-4 h-4" /> PDF
          </Button>
        </div>
      </div>

      {/* Report Tabs */}
      <div className="flex gap-1.5 overflow-x-auto pb-1">
        {REPORT_TABS.map((t) => (
          <button
            key={t.id}
            onClick={() => setReportType(t.id)}
            className={`px-3 py-1.5 rounded-full text-xs font-semibold whitespace-nowrap cursor-pointer transition-all ${
              reportType === t.id ? 'bg-[#0F2A4A] text-white shadow-sm' : 'bg-white text-slate-600 border border-slate-200'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      <DateFilterBar range={dateRange} onChange={setDateRange} />
      <SearchBar value={search} onChange={setSearch} placeholder="Filter rows in report..." />

      {/* Summary Strip */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
        {reportData.summary.map((s) => (
          <div key={s.label} className="card-surface p-3">
            <div className="text-[11px] font-semibold text-slate-500">{s.label}</div>
            <div className="text-sm sm:text-base font-extrabold text-[#0F2A4A] tabular-nums mt-0.5 truncate">{s.value}</div>
          </div>
        ))}
      </div>

      {/* Responsive Table */}
      <div className="card-surface overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="bg-[#0F2A4A] text-white">
                {reportData.headers.map((h) => (
                  <th key={h} className="px-3.5 py-2.5 font-bold whitespace-nowrap">{h}</th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {reportData.rows.length === 0 ? (
                <tr>
                  <td colSpan={reportData.headers.length} className="px-4 py-8 text-center text-slate-400">
                    No records found for selected filters.
                  </td>
                </tr>
              ) : (
                reportData.rows.map((row, idx) => (
                  <tr key={idx} className={idx % 2 === 1 ? 'bg-slate-50/70' : 'bg-white'}>
                    {row.map((cell, ci) => (
                      <td key={ci} className="px-3.5 py-2.5 whitespace-nowrap font-medium text-slate-800 tabular-nums">
                        {cell}
                      </td>
                    ))}
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
