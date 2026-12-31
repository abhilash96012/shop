import type { DateFilterPreset, DateRange } from '../types/models';

const inrFormatter = new Intl.NumberFormat('en-IN', {
  style: 'currency',
  currency: 'INR',
  maximumFractionDigits: 2,
  minimumFractionDigits: 0,
});

const inrWholeFormatter = new Intl.NumberFormat('en-IN', {
  style: 'currency',
  currency: 'INR',
  maximumFractionDigits: 0,
});

const numberFormatter = new Intl.NumberFormat('en-IN', {
  maximumFractionDigits: 2,
});

/** Format number as Indian Rupees: ₹1,23,456 or ₹1,234.50 */
export function formatINR(amount: number, showDecimals = false): string {
  const safe = Number.isFinite(amount) ? amount : 0;
  if (!showDecimals) {
    return inrWholeFormatter.format(Math.round(safe));
  }
  return inrFormatter.format(safe);
}

/** Compact Indian notation: ₹1.2L, ₹45.5K, ₹1.8Cr */
export function formatINRCompact(amount: number): string {
  const safe = Number.isFinite(amount) ? amount : 0;
  const sign = safe < 0 ? '-' : '';
  const abs = Math.abs(safe);
  if (abs >= 10000000) return `${sign}₹${(abs / 10000000).toFixed(2)}Cr`;
  if (abs >= 100000) return `${sign}₹${(abs / 100000).toFixed(2)}L`;
  if (abs >= 1000) return `${sign}₹${(abs / 1000).toFixed(1)}K`;
  return `${sign}₹${Math.round(abs)}`;
}

/** Format plain number with Indian grouping: 1,23,456 */
export function formatIndianNumber(val: number): string {
  const safe = Number.isFinite(val) ? val : 0;
  return numberFormatter.format(safe);
}

/** Get local ISO date string YYYY-MM-DD */
export function toISODate(date: Date = new Date()): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

/** Return date offset by `days` relative to today */
export function daysAgoISO(days: number, baseDate: Date = new Date()): string {
  const d = new Date(baseDate.getFullYear(), baseDate.getMonth(), baseDate.getDate());
  d.setDate(d.getDate() - days);
  return toISODate(d);
}

/** Display YYYY-MM-DD as DD-MM-YYYY */
export function formatDateDDMMYYYY(isoDate?: string): string {
  if (!isoDate) return '-';
  const datePart = isoDate.split('T')[0];
  const parts = datePart.split('-');
  if (parts.length !== 3) return isoDate;
  const [y, m, d] = parts;
  return `${d}-${m}-${y}`;
}

/** Display short day label e.g. 31 Dec */
export function formatShortDay(isoDate: string): string {
  const parts = isoDate.split('-');
  if (parts.length !== 3) return isoDate;
  const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const monthIdx = Math.max(0, Math.min(11, parseInt(parts[1], 10) - 1));
  return `${parts[2]} ${months[monthIdx]}`;
}

/** Format ISO timestamp as DD-MM-YYYY hh:mm AM/PM */
export function formatDateTime(isoString?: string): string {
  if (!isoString) return 'Never';
  const d = new Date(isoString);
  if (Number.isNaN(d.getTime())) return isoString;
  const dateStr = formatDateDDMMYYYY(toISODate(d));
  const timeStr = d.toLocaleTimeString('en-IN', {
    hour: '2-digit',
    minute: '2-digit',
    hour12: true,
  });
  return `${dateStr}, ${timeStr}`;
}

/** Build DateRange from preset */
export function getDateRangeFromPreset(
  preset: DateFilterPreset,
  customStart?: string,
  customEnd?: string
): DateRange {
  const today = new Date();
  const todayISO = toISODate(today);

  switch (preset) {
    case 'today':
      return { preset, startDate: todayISO, endDate: todayISO };
    case 'yesterday': {
      const y = daysAgoISO(1, today);
      return { preset, startDate: y, endDate: y };
    }
    case 'this_week': {
      const dayOfWeek = today.getDay(); // 0 = Sun
      const diffToMon = dayOfWeek === 0 ? 6 : dayOfWeek - 1;
      return { preset, startDate: daysAgoISO(diffToMon, today), endDate: todayISO };
    }
    case 'this_month': {
      const start = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-01`;
      return { preset, startDate: start, endDate: todayISO };
    }
    case 'this_year': {
      const start = `${today.getFullYear()}-01-01`;
      return { preset, startDate: start, endDate: todayISO };
    }
    case 'all':
      return { preset, startDate: '2000-01-01', endDate: '2099-12-31' };
    case 'custom':
      return {
        preset,
        startDate: customStart || todayISO,
        endDate: customEnd || todayISO,
      };
  }
}

export function isDateInRange(isoDate: string, range: DateRange): boolean {
  const d = isoDate.split('T')[0];
  return d >= range.startDate && d <= range.endDate;
}

export function isOverdue(dueDate?: string, pendingAmount = 0): boolean {
  if (!dueDate || pendingAmount <= 0) return false;
  return dueDate < toISODate(new Date());
}

/** Generate clean readable IDs like PUR-2026-014 */
export function generateDocId(prefix: string, existingIds: string[]): string {
  const year = new Date().getFullYear();
  const fullPrefix = `${prefix}-${year}-`;
  let maxNum = 0;
  for (const id of existingIds) {
    if (id.startsWith(fullPrefix)) {
      const num = parseInt(id.replace(fullPrefix, ''), 10);
      if (!Number.isNaN(num) && num > maxNum) maxNum = num;
    }
  }
  return `${fullPrefix}${String(maxNum + 1).padStart(3, '0')}`;
}

export function generateUid(prefix = 'id'): string {
  const rand = Math.random().toString(36).slice(2, 8);
  return `${prefix}_${Date.now().toString(36)}_${rand}`;
}

export function roundCurrency(value: number): number {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

/** Display label that distinguishes same-named items by MRP (e.g. "Dairy Milk (MRP ₹10)") */
export function formatProductLabel(name: string, mrp?: number): string {
  const cleanName = (name || '').trim();
  if (mrp && mrp > 0) {
    const cleanMrp = Number.isInteger(mrp) ? String(mrp) : mrp.toFixed(2).replace(/\.?0+$/, '');
    if (cleanName.toLowerCase().includes(`mrp ₹${cleanMrp.toLowerCase()}`)) return cleanName;
    return `${cleanName} (MRP ₹${cleanMrp})`;
  }
  return cleanName;
}

/** Keep "(MRP ₹X)" in compact previews while trimming unrelated parenthetical text */
export function shortProductLabel(name: string): string {
  if (!name) return '';
  if (name.includes('(MRP ₹')) return name;
  return name.split(' (')[0];
}
