import React, { useMemo, useState } from 'react';
import { FileSpreadsheet, FileText } from 'lucide-react';
import { useApp } from '../context/AppContext';
import type { DateRange } from '../types/models';
import {
  computeFinancialSummary,
  getActivePurchases,
  getActiveSales,
} from '../utils/calculations';
import { exportToExcel, exportToPDF } from '../utils/export';
import { buildSoldItemsReport, exportSoldItemsExcel, SoldItemsBreakdown } from '../components/SoldItemsBreakdown';
import { formatDateDDMMYYYY, formatIndianNumber, formatINR, formatProductLabel, getDateRangeFromPreset, isDateInRange } from '../utils/format';
import {
  AccessDeniedView,
  Button,
  DateFilterBar,
  SearchBar,
} from '../components/ui/Primitives';

type ReportType = 'items_sold' | 'sales' | 'purchases' | 'stock' | 'expenses' | 'profit';

const REPORT_TABS: { id: ReportType; label: string }[] = [
  { id: 'items_sold', label: 'Items Sold' },
  { id: 'sales', label: 'Sales' },
  { id: 'purchases', label: 'Purchases' },
  { id: 'stock', label: 'Stock' },
  { id: 'expenses', label: 'Expenses' },
  { id: 'profit', label: 'Profit' },
];

export const ReportsView: React.FC = () => {
  const { state, hasPermission, showToast } = useApp();
  const [reportType, setReportType] = useState<ReportType>('sales');
  const [dateRange, setDateRange] = useState<DateRange>(() => getDateRangeFromPreset('all'));
  const [search, setSearch] = useState('');

  if (!hasPermission('canViewReports')) {
    return <AccessDeniedView moduleName="Reports" />;
  }

  const reportData = useMemo((): {
    title: string;
    headers: string[];
    rows: (string | number)[][];
    summary: { label: string; value: string }[];
  } => {
    const q = search.trim().toLowerCase();

    switch (reportType) {
      case 'items_sold': {
        const rep = buildSoldItemsReport(state.sales, state.products, dateRange, q);
        return {
          title: 'Items Sold Report',
          headers: ['Item', 'Total Qty', 'Bills', 'Amount', 'Sold To (Qty)'],
          rows: rep.byItem.map((it) => [
            it.productName,
            `${formatIndianNumber(it.totalQty)} ${it.unit}`,
            it.billCount,
            formatINR(it.totalAmount),
            it.buyers.map((b) => `${b.customerName} (${formatIndianNumber(b.qty)})`).join(', '),
          ]),
          summary: [
            { label: 'Total Qty', value: formatIndianNumber(rep.totalQty) },
            { label: 'Items', value: String(rep.uniqueItems) },
            { label: 'Buyers', value: String(rep.uniqueBuyers) },
            { label: 'Item Sales', value: formatINR(rep.totalAmount) },
          ],
        };
      }
      case 'sales': {
        const list = getActiveSales(state.sales)
          .filter((s) => isDateInRange(s.saleDate, dateRange))
          .filter((s) => (!q ? true : s.customerName.toLowerCase().includes(q) || s.id.toLowerCase().includes(q) || s.areaName.toLowerCase().includes(q)));
        return {
          title: 'Sales Report',
          headers: ['Bill', 'Date', 'Shop / Customer', 'Total', 'Paid', 'Due'],
          rows: list.map((s) => [s.id, formatDateDDMMYYYY(s.saleDate), s.customerName, formatINR(s.finalTotal), formatINR(s.amountReceived), formatINR(s.pendingAmount)]),
          summary: [
            { label: 'Bills', value: String(list.length) },
            { label: 'Sold', value: formatINR(list.reduce((a, b) => a + b.finalTotal, 0)) },
            { label: 'Paid', value: formatINR(list.reduce((a, b) => a + b.amountReceived, 0)) },
            { label: 'Due', value: formatINR(list.reduce((a, b) => a + b.pendingAmount, 0)) },
          ],
        };
      }
      case 'purchases': {
        const list = getActivePurchases(state.purchases)
          .filter((p) => isDateInRange(p.purchaseDate, dateRange))
          .filter((p) => (!q ? true : p.supplierName.toLowerCase().includes(q) || p.source.toLowerCase().includes(q) || p.id.toLowerCase().includes(q)));
        return {
          title: 'Purchases Report',
          headers: ['Order', 'Date', 'Bought From', 'Supplier', 'Total', 'Paid', 'To Pay'],
          rows: list.map((p) => [p.id, formatDateDDMMYYYY(p.purchaseDate), p.source, p.supplierName, formatINR(p.finalCost), formatINR(p.amountPaid), formatINR(p.pendingAmount)]),
          summary: [
            { label: 'Orders', value: String(list.length) },
            { label: 'Bought', value: formatINR(list.reduce((a, b) => a + b.finalCost, 0)) },
            { label: 'Paid', value: formatINR(list.reduce((a, b) => a + b.amountPaid, 0)) },
            { label: 'To Pay', value: formatINR(list.reduce((a, b) => a + b.pendingAmount, 0)) },
          ],
        };
      }
      case 'stock': {
        const list = state.products.filter((p) => (!q ? true : p.name.toLowerCase().includes(q) || p.category.toLowerCase().includes(q)));
        const stockVal = list.reduce((a, p) => a + Math.max(0, p.stockQty) * p.weightedAvgCost, 0);
        return {
          title: 'Stock Report',
          headers: ['Item', 'MRP', 'Qty Left', 'Buy Price', 'Sell Price', 'Stock Value'],
          rows: list.map((p) => [
            formatProductLabel(p.name, p.mrp),
            p.mrp ? formatINR(p.mrp) : '-',
            `${p.stockQty} ${p.unit}`,
            formatINR(p.weightedAvgCost, true),
            formatINR(p.sellingPrice),
            formatINR(Math.max(0, p.stockQty) * p.weightedAvgCost),
          ]),
          summary: [
            { label: 'Items', value: String(list.length) },
            { label: 'Total Qty', value: String(list.reduce((a, p) => a + Math.max(0, p.stockQty), 0)) },
            { label: 'Stock Value', value: formatINR(stockVal) },
            { label: 'Low / Out', value: String(list.filter((p) => p.stockQty <= p.minStockLevel).length) },
          ],
        };
      }
      case 'expenses': {
        const list = state.expenses
          .filter((e) => isDateInRange(e.date, dateRange))
          .filter((e) => (!q ? true : e.description.toLowerCase().includes(q) || e.category.toLowerCase().includes(q)));
        return {
          title: 'Expenses Report',
          headers: ['Date', 'Category', 'Details', 'Method', 'Amount'],
          rows: list.map((e) => [formatDateDDMMYYYY(e.date), e.category, e.description, e.paymentMethod, formatINR(e.amount)]),
          summary: [
            { label: 'Entries', value: String(list.length) },
            { label: 'Total Spent', value: formatINR(list.reduce((a, e) => a + e.amount, 0)) },
          ],
        };
      }
      case 'profit': {
        const fin = computeFinancialSummary(state.sales, state.purchases, state.expenses, dateRange);
        return {
          title: 'Profit Summary',
          headers: ['Item', 'Amount'],
          rows: [
            ['Total Sales', formatINR(fin.salesRevenue)],
            ['Cost of Sold Items', formatINR(fin.costOfGoodsSold)],
            ['Gross Profit', formatINR(fin.grossProfit)],
            ['Shop Expenses', formatINR(fin.operatingExpenses)],
            ['Final Profit', formatINR(fin.netProfit)],
            ['Cash / UPI Received', formatINR(fin.cashReceivedFromSales)],
            ['Still Due From Shops', formatINR(fin.creditGivenInSales)],
          ],
          summary: [
            { label: 'Sales', value: formatINR(fin.salesRevenue) },
            { label: 'Item Cost', value: formatINR(fin.costOfGoodsSold) },
            { label: 'Expenses', value: formatINR(fin.operatingExpenses) },
            { label: 'Final Profit', value: formatINR(fin.netProfit) },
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
      fileName: `shop_${reportType}_report`,
    });
    showToast('PDF downloaded!', 'success');
  };

  const handleExportExcel = () => {
    if (reportType === 'items_sold') {
      exportSoldItemsExcel(state.sales, state.products, dateRange, search);
      showToast('Excel downloaded!', 'success');
      return;
    }
    const objects = reportData.rows.map((row) => {
      const obj: Record<string, string | number> = {};
      reportData.headers.forEach((h, i) => {
        obj[h] = row[i];
      });
      return obj;
    });
    exportToExcel(reportData.title, `shop_${reportType}_report`, objects);
    showToast('Excel downloaded!', 'success');
  };

  return (
    <div className="space-y-4 animate-fade-in-up">
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-lg font-extrabold text-slate-900">Reports</h2>
        <div className="flex gap-2">
          <Button variant="outline" size="sm" onClick={handleExportExcel}>
            <FileSpreadsheet className="w-4 h-4 text-emerald-700" /> Excel
          </Button>
          <Button size="sm" onClick={handleExportPDF}>
            <FileText className="w-4 h-4" /> PDF
          </Button>
        </div>
      </div>

      <div className="flex gap-1.5 overflow-x-auto pb-1">
        {REPORT_TABS.map((t) => (
          <button
            key={t.id}
            onClick={() => setReportType(t.id)}
            className={`px-3.5 py-2 rounded-full text-xs font-bold whitespace-nowrap cursor-pointer ${
              reportType === t.id ? 'bg-[#0F2A4A] text-white' : 'bg-white text-slate-600 border border-slate-200'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      <DateFilterBar range={dateRange} onChange={setDateRange} />
      {reportType !== 'profit' && (
        <SearchBar value={search} onChange={setSearch} placeholder="Filter rows..." />
      )}

      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
        {reportData.summary.map((s) => (
          <div key={s.label} className="card-surface p-3">
            <div className="text-[11px] font-semibold text-slate-500">{s.label}</div>
            <div className="text-sm sm:text-base font-extrabold text-[#0F2A4A] tabular-nums mt-0.5">{s.value}</div>
          </div>
        ))}
      </div>

      {reportType === 'items_sold' ? (
        <SoldItemsBreakdown
          sales={state.sales}
          products={state.products}
          dateRange={dateRange}
          search={search}
          hideSummary
          showExcelExport={false}
        />
      ) : (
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
                      No records found.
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
      )}
    </div>
  );
};
