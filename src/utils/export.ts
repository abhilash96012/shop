import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import * as XLSX from 'xlsx';
import type { AppDataState, BusinessProfile, Sale } from '../types/models';
import { formatDateDDMMYYYY, formatINR, toISODate } from './format';

/** Export tabular report data to Excel (.xlsx) */
export function exportToExcel(
  sheetName: string,
  fileName: string,
  rows: Record<string, string | number>[]
) {
  const safeRows = rows.length > 0 ? rows : [{ Info: 'No records available for selected filters' }];
  const worksheet = XLSX.utils.json_to_sheet(safeRows);
  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook, worksheet, sheetName.slice(0, 31));
  XLSX.writeFile(workbook, `${fileName}_${toISODate()}.xlsx`);
}

/** Export multi-sheet Excel workbook */
export function exportMultiSheetExcel(
  fileName: string,
  sheets: { name: string; rows: Record<string, string | number>[] }[]
) {
  const workbook = XLSX.utils.book_new();
  for (const s of sheets) {
    const safeRows = s.rows.length > 0 ? s.rows : [{ Info: 'No records' }];
    const ws = XLSX.utils.json_to_sheet(safeRows);
    XLSX.utils.book_append_sheet(workbook, ws, s.name.slice(0, 31));
  }
  XLSX.writeFile(workbook, `${fileName}_${toISODate()}.xlsx`);
}

/** Export tabular report to professional PDF */
export function exportToPDF(options: {
  title: string;
  subtitle?: string;
  businessName: string;
  headers: string[];
  rows: (string | number)[][];
  summaryPairs?: { label: string; value: string }[];
  fileName: string;
}) {
  const doc = new jsPDF({ orientation: options.headers.length > 6 ? 'landscape' : 'portrait' });
  const pageWidth = doc.internal.pageSize.getWidth();

  // Header band
  doc.setFillColor(15, 42, 74); // #0F2A4A Navy
  doc.rect(0, 0, pageWidth, 26, 'F');

  doc.setTextColor(255, 255, 255);
  doc.setFontSize(15);
  doc.setFont('helvetica', 'bold');
  doc.text(options.businessName, 14, 11);

  doc.setFontSize(10);
  doc.setFont('helvetica', 'normal');
  doc.text(options.title, 14, 18);

  doc.setFontSize(8.5);
  doc.text(`Generated: ${formatDateDDMMYYYY(toISODate())}`, pageWidth - 14, 11, { align: 'right' });
  if (options.subtitle) {
    doc.text(options.subtitle, pageWidth - 14, 18, { align: 'right' });
  }

  let currentY = 34;

  // Summary cards if provided
  if (options.summaryPairs && options.summaryPairs.length > 0) {
    doc.setTextColor(15, 23, 42);
    const cols = Math.min(options.summaryPairs.length, 4);
    const gap = 4;
    const boxW = (pageWidth - 28 - gap * (cols - 1)) / cols;
    options.summaryPairs.slice(0, 4).forEach((item, idx) => {
      const x = 14 + idx * (boxW + gap);
      doc.setFillColor(241, 245, 249);
      doc.roundedRect(x, currentY, boxW, 16, 2, 2, 'F');
      doc.setFontSize(7.5);
      doc.setTextColor(100, 116, 139);
      doc.text(item.label, x + 3, currentY + 5.5);
      doc.setFontSize(10);
      doc.setTextColor(15, 42, 74);
      doc.setFont('helvetica', 'bold');
      doc.text(sanitizeCurrencyForPDF(item.value), x + 3, currentY + 12);
      doc.setFont('helvetica', 'normal');
    });
    currentY += 23;
  }

  autoTable(doc, {
    startY: currentY,
    head: [options.headers],
    body: options.rows.map((r) => r.map((c) => sanitizeCurrencyForPDF(String(c)))),
    styles: { fontSize: 8.5, cellPadding: 3 },
    headStyles: { fillColor: [15, 42, 74], textColor: 255, fontStyle: 'bold' },
    alternateRowStyles: { fillColor: [248, 250, 252] },
    margin: { left: 14, right: 14 },
  });

  doc.save(`${options.fileName}_${toISODate()}.pdf`);
}

/** jsPDF default Helvetica does not include ₹ glyph, so replace cleanly with Rs. in PDF output */
function sanitizeCurrencyForPDF(text: string): string {
  return text.replace(/₹/g, 'Rs. ');
}

/** Generate downloadable customer invoice PDF */
export function exportInvoicePDF(sale: Sale, profile: BusinessProfile, customerMobile?: string, customerAddress?: string) {
  const doc = new jsPDF();
  const pageWidth = doc.internal.pageSize.getWidth();

  doc.setFillColor(15, 42, 74);
  doc.rect(0, 0, pageWidth, 34, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFontSize(18);
  doc.setFont('helvetica', 'bold');
  doc.text(profile.shopName, 14, 14);
  doc.setFontSize(9);
  doc.setFont('helvetica', 'normal');
  doc.text(`${profile.address}, ${profile.city} - ${profile.pincode}`, 14, 21);
  doc.text(`Ph: ${profile.mobile}${profile.gstNumber ? ` | GST: ${profile.gstNumber}` : ''}`, 14, 27);

  doc.setFontSize(14);
  doc.setFont('helvetica', 'bold');
  doc.text('TAX INVOICE', pageWidth - 14, 14, { align: 'right' });
  doc.setFontSize(9.5);
  doc.setFont('helvetica', 'normal');
  doc.text(`Invoice No: ${sale.id}`, pageWidth - 14, 21, { align: 'right' });
  doc.text(`Date: ${formatDateDDMMYYYY(sale.saleDate)}`, pageWidth - 14, 27, { align: 'right' });

  doc.setTextColor(15, 23, 42);
  doc.setFontSize(10);
  doc.setFont('helvetica', 'bold');
  doc.text('Bill To:', 14, 46);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.5);
  doc.text(sale.customerName, 14, 52);
  doc.text(`Area: ${sale.areaName}`, 14, 57);
  if (customerMobile) doc.text(`Mobile: ${customerMobile}`, 14, 62);
  if (customerAddress) doc.text(customerAddress, 14, 67);

  doc.setFont('helvetica', 'bold');
  doc.text('Payment Info:', pageWidth - 75, 46);
  doc.setFont('helvetica', 'normal');
  doc.text(`Method: ${sale.paymentMethod}`, pageWidth - 75, 52);
  doc.text(`Status: ${sale.paymentStatus}`, pageWidth - 75, 57);
  if (sale.dueDate) doc.text(`Due Date: ${formatDateDDMMYYYY(sale.dueDate)}`, pageWidth - 75, 62);

  autoTable(doc, {
    startY: 75,
    head: [['#', 'Product', 'Qty', 'Rate (Rs.)', 'Discount (Rs.)', 'Amount (Rs.)']],
    body: sale.items.map((item, idx) => [
      idx + 1,
      item.productName,
      item.quantity,
      item.sellingPrice.toFixed(2),
      item.discount.toFixed(2),
      item.lineTotal.toFixed(2),
    ]),
    headStyles: { fillColor: [15, 42, 74] },
    alternateRowStyles: { fillColor: [248, 250, 252] },
    styles: { fontSize: 9 },
  });

  const finalY = ((doc as unknown as { lastAutoTable?: { finalY?: number } }).lastAutoTable?.finalY || 120) + 10;
  const xLabel = pageWidth - 78;
  const xVal = pageWidth - 14;

  doc.setFontSize(9.5);
  doc.text('Subtotal:', xLabel, finalY);
  doc.text(sanitizeCurrencyForPDF(formatINR(sale.subtotal, true)), xVal, finalY, { align: 'right' });

  doc.text('Discount:', xLabel, finalY + 6);
  doc.text(sanitizeCurrencyForPDF(formatINR(sale.discount, true)), xVal, finalY + 6, { align: 'right' });

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.text('Grand Total:', xLabel, finalY + 14);
  doc.text(sanitizeCurrencyForPDF(formatINR(sale.finalTotal, true)), xVal, finalY + 14, { align: 'right' });

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.5);
  doc.setTextColor(14, 159, 110);
  doc.text('Amount Received:', xLabel, finalY + 21);
  doc.text(sanitizeCurrencyForPDF(formatINR(sale.amountReceived, true)), xVal, finalY + 21, { align: 'right' });

  doc.setTextColor(sale.pendingAmount > 0 ? 220 : 100, sale.pendingAmount > 0 ? 38 : 116, sale.pendingAmount > 0 ? 38 : 139);
  doc.text('Pending Balance:', xLabel, finalY + 27);
  doc.text(sanitizeCurrencyForPDF(formatINR(sale.pendingAmount, true)), xVal, finalY + 27, { align: 'right' });

  doc.setTextColor(71, 85, 105);
  doc.setFontSize(8.5);
  if (profile.upiId) {
    doc.text(`UPI ID: ${profile.upiId}`, 14, finalY + 14);
  }
  doc.text(profile.invoiceFooter || 'Thank you for your business!', 14, finalY + 34);

  doc.save(`${sale.id}_${sale.customerName.replace(/\s+/g, '_')}.pdf`);
}

/** Export complete JSON backup */
export function downloadJSONBackup(state: AppDataState) {
  const payload = JSON.stringify(
    {
      exportedAt: new Date().toISOString(),
      app: 'Smart Shop Manager',
      schemaVersion: state.version,
      data: state,
    },
    null,
    2
  );
  const blob = new Blob([payload], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `smart_shop_backup_${toISODate()}.json`;
  a.click();
  URL.revokeObjectURL(url);
}
