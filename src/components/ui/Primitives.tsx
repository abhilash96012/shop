import React, { useEffect } from 'react';
import { createPortal } from 'react-dom';
import {
  AlertCircle,
  Calendar,
  Loader2,
  Lock,
  Search,
  X,
} from 'lucide-react';
import type { DateFilterPreset, DateRange } from '../../types/models';
import { getDateRangeFromPreset } from '../../utils/format';

/* ---------- BADGE ---------- */
export type BadgeTone = 'navy' | 'green' | 'red' | 'amber' | 'slate' | 'blue' | 'purple';

const BADGE_STYLES: Record<BadgeTone, string> = {
  navy: 'bg-[#E6EEF7] text-[#0F2A4A] border-[#C9DAEC]',
  green: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  red: 'bg-red-50 text-red-700 border-red-200',
  amber: 'bg-amber-50 text-amber-700 border-amber-200',
  slate: 'bg-slate-100 text-slate-600 border-slate-200',
  blue: 'bg-sky-50 text-sky-700 border-sky-200',
  purple: 'bg-violet-50 text-violet-700 border-violet-200',
};

export const Badge: React.FC<{
  children: React.ReactNode;
  tone?: BadgeTone;
  className?: string;
}> = ({ children, tone = 'slate', className = '' }) => (
  <span
    className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] font-semibold whitespace-nowrap ${BADGE_STYLES[tone]} ${className}`}
  >
    {children}
  </span>
);

export const PaymentStatusBadge: React.FC<{ status: 'Paid' | 'Partial' | 'Unpaid' }> = ({ status }) => {
  if (status === 'Paid') return <Badge tone="green">Paid</Badge>;
  if (status === 'Partial') return <Badge tone="amber">Partial</Badge>;
  return <Badge tone="red">Unpaid</Badge>;
};

/* ---------- BUTTON ---------- */
export type ButtonVariant = 'primary' | 'secondary' | 'success' | 'danger' | 'ghost' | 'outline';

const BTN_STYLES: Record<ButtonVariant, string> = {
  primary: 'bg-[#0F2A4A] text-white hover:bg-[#163A66] active:scale-[0.98] shadow-sm',
  secondary: 'bg-slate-100 text-slate-800 hover:bg-slate-200 active:scale-[0.98]',
  success: 'bg-[#0E9F6E] text-white hover:bg-emerald-700 active:scale-[0.98] shadow-sm',
  danger: 'bg-red-600 text-white hover:bg-red-700 active:scale-[0.98] shadow-sm',
  ghost: 'bg-transparent text-slate-600 hover:bg-slate-100',
  outline: 'bg-white text-[#0F2A4A] border border-slate-300 hover:bg-slate-50 active:scale-[0.98]',
};

export const Button: React.FC<
  React.ButtonHTMLAttributes<HTMLButtonElement> & {
    variant?: ButtonVariant;
    size?: 'sm' | 'md' | 'lg';
    fullWidth?: boolean;
    loading?: boolean;
  }
> = ({ variant = 'primary', size = 'md', fullWidth = false, loading = false, className = '', children, disabled, ...rest }) => {
  const sizeClass =
    size === 'sm'
      ? 'px-3 py-2 text-xs rounded-xl min-h-[36px]'
      : size === 'lg'
        ? 'px-5 py-3.5 text-sm rounded-2xl min-h-[48px]'
        : 'px-4 py-2.5 text-sm rounded-xl min-h-[42px]';
  return (
    <button
      disabled={disabled || loading}
      className={`inline-flex items-center justify-center gap-2 font-semibold transition-all disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer ${BTN_STYLES[variant]} ${sizeClass} ${fullWidth ? 'w-full' : ''} ${className}`}
      {...rest}
    >
      {loading && <Loader2 className="w-4 h-4 animate-spin" />}
      {children}
    </button>
  );
};

/* ---------- STAT CARD ---------- */
export const StatCard: React.FC<{
  label: string;
  value: string;
  sublabel?: string;
  icon: React.ReactNode;
  tone?: 'navy' | 'green' | 'red' | 'amber' | 'slate';
  onClick?: () => void;
}> = ({ label, value, sublabel, icon, tone = 'navy', onClick }) => {
  const iconBg = {
    navy: 'bg-[#E6EEF7] text-[#0F2A4A]',
    green: 'bg-emerald-50 text-emerald-700',
    red: 'bg-red-50 text-red-600',
    amber: 'bg-amber-50 text-amber-600',
    slate: 'bg-slate-100 text-slate-600',
  }[tone];

  const valColor = {
    navy: 'text-[#0F2A4A]',
    green: 'text-emerald-700',
    red: 'text-red-600',
    amber: 'text-amber-700',
    slate: 'text-slate-800',
  }[tone];

  return (
    <div
      onClick={onClick}
      className={`card-surface p-3.5 flex flex-col justify-between gap-2 transition-all ${onClick ? 'cursor-pointer hover:border-[#0F2A4A]/30 active:scale-[0.99]' : ''}`}
    >
      <div className="flex items-start justify-between gap-2">
        <span className="text-[11.5px] font-semibold text-slate-500 leading-tight">{label}</span>
        <div className={`w-8 h-8 rounded-xl flex items-center justify-center shrink-0 ${iconBg}`}>
          {icon}
        </div>
      </div>
      <div>
        <div className={`text-lg font-extrabold tracking-tight tabular-nums leading-tight ${valColor}`}>
          {value}
        </div>
        {sublabel && <div className="text-[11px] text-slate-500 mt-0.5 truncate">{sublabel}</div>}
      </div>
    </div>
  );
};

/* ---------- SECTION HEADER ---------- */
export const SectionHeader: React.FC<{
  title: string;
  subtitle?: string;
  action?: React.ReactNode;
}> = ({ title, subtitle, action }) => (
  <div className="flex items-start justify-between gap-3 mb-3">
    <div className="min-w-0">
      <h2 className="text-base font-bold text-slate-900 truncate">{title}</h2>
      {subtitle && <p className="text-xs text-slate-500 mt-0.5">{subtitle}</p>}
    </div>
    {action && <div className="shrink-0">{action}</div>}
  </div>
);

/* ---------- SEARCH BAR ---------- */
export const SearchBar: React.FC<{
  value: string;
  onChange: (val: string) => void;
  placeholder?: string;
}> = ({ value, onChange, placeholder = 'Search...' }) => (
  <div className="relative flex-1">
    <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
    <input
      type="text"
      value={value}
      onChange={(e) => onChange(e.target.value)}
      placeholder={placeholder}
      className="w-full h-11 pl-10 pr-9 rounded-xl border border-slate-200 bg-white text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#0F2A4A]/20 focus:border-[#0F2A4A]"
    />
    {value && (
      <button
        type="button"
        onClick={() => onChange('')}
        className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 rounded-full text-slate-400 hover:text-slate-700 hover:bg-slate-100"
        aria-label="Clear search"
      >
        <X className="w-3.5 h-3.5" />
      </button>
    )}
  </div>
);

/* ---------- EMPTY / LOADING / ERROR / ACCESS DENIED ---------- */
export const EmptyState: React.FC<{
  icon: React.ReactNode;
  title: string;
  description: string;
  action?: React.ReactNode;
}> = ({ icon, title, description, action }) => (
  <div className="card-surface p-8 text-center flex flex-col items-center justify-center gap-3">
    <div className="w-12 h-12 rounded-2xl bg-[#E6EEF7] text-[#0F2A4A] flex items-center justify-center">
      {icon}
    </div>
    <div>
      <h3 className="text-sm font-bold text-slate-900">{title}</h3>
      <p className="text-xs text-slate-500 mt-1 max-w-xs mx-auto">{description}</p>
    </div>
    {action}
  </div>
);

export const LoadingState: React.FC<{ label?: string }> = ({ label = 'Loading business data...' }) => (
  <div className="flex flex-col items-center justify-center gap-3 py-16 text-slate-500">
    <Loader2 className="w-7 h-7 animate-spin text-[#0F2A4A]" />
    <span className="text-sm font-medium">{label}</span>
  </div>
);

export const ErrorBanner: React.FC<{ message: string; onDismiss?: () => void }> = ({ message, onDismiss }) => (
  <div className="flex items-start gap-2.5 rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs text-red-700 font-medium">
    <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
    <span className="flex-1">{message}</span>
    {onDismiss && (
      <button onClick={onDismiss} className="p-0.5 hover:bg-red-100 rounded">
        <X className="w-3.5 h-3.5" />
      </button>
    )}
  </div>
);

export const AccessDeniedView: React.FC<{ moduleName: string }> = ({ moduleName }) => (
  <EmptyState
    icon={<Lock className="w-6 h-6" />}
    title="Access Restricted"
    description={`Your employee account does not have permission to view ${moduleName}. Please ask the business owner to update your access in Settings.`}
  />
);

/* ---------- DATE FILTER BAR ---------- */
const DATE_PRESETS: { id: DateFilterPreset; label: string }[] = [
  { id: 'today', label: 'Today' },
  { id: 'yesterday', label: 'Yesterday' },
  { id: 'this_week', label: 'This Week' },
  { id: 'this_month', label: 'This Month' },
  { id: 'this_year', label: 'This Year' },
  { id: 'all', label: 'All Time' },
  { id: 'custom', label: 'Custom' },
];

export const DateFilterBar: React.FC<{
  range: DateRange;
  onChange: (next: DateRange) => void;
  showAll?: boolean;
}> = ({ range, onChange, showAll = true }) => {
  const presets = showAll ? DATE_PRESETS : DATE_PRESETS.filter((p) => p.id !== 'all');
  return (
    <div className="space-y-2">
      <div className="flex items-center gap-1.5 overflow-x-auto pb-1 no-scrollbar">
        <Calendar className="w-4 h-4 text-slate-400 shrink-0 mr-0.5" />
        {presets.map((p) => {
          const active = range.preset === p.id;
          return (
            <button
              key={p.id}
              type="button"
              onClick={() => onChange(getDateRangeFromPreset(p.id, range.startDate, range.endDate))}
              className={`px-3 py-1.5 rounded-full text-xs font-semibold whitespace-nowrap transition-all cursor-pointer ${
                active
                  ? 'bg-[#0F2A4A] text-white shadow-sm'
                  : 'bg-white text-slate-600 border border-slate-200 hover:bg-slate-50'
              }`}
            >
              {p.label}
            </button>
          );
        })}
      </div>
      {range.preset === 'custom' && (
        <div className="grid grid-cols-2 gap-2 card-surface p-2.5">
          <div>
            <label className="text-[11px] font-semibold text-slate-500 block mb-1">From Date</label>
            <input
              type="date"
              value={range.startDate}
              onChange={(e) => onChange({ ...range, startDate: e.target.value })}
              className="w-full h-9 rounded-lg border border-slate-200 px-2 text-xs"
            />
          </div>
          <div>
            <label className="text-[11px] font-semibold text-slate-500 block mb-1">To Date</label>
            <input
              type="date"
              value={range.endDate}
              onChange={(e) => onChange({ ...range, endDate: e.target.value })}
              className="w-full h-9 rounded-lg border border-slate-200 px-2 text-xs"
            />
          </div>
        </div>
      )}
    </div>
  );
};

/* ---------- MODAL / BOTTOM SHEET ---------- */
export const ModalSheet: React.FC<{
  open: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  maxWidthClass?: string;
  children: React.ReactNode;
}> = ({ open, onClose, title, subtitle, maxWidthClass = 'sm:max-w-lg', children }) => {
  useEffect(() => {
    if (!open) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = prevOverflow;
    };
  }, [open]);

  if (!open) return null;
  return createPortal(
    <div
      className="fixed inset-0 z-[60] flex items-end sm:items-center justify-center bg-slate-900/55 backdrop-blur-[2px] p-0 sm:p-4"
      onClick={onClose}
    >
      <div
        className={`w-full ${maxWidthClass} max-h-[88dvh] sm:max-h-[90vh] bg-white rounded-t-3xl sm:rounded-2xl shadow-2xl flex flex-col overflow-hidden animate-slide-up sm:animate-scale-in`}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="w-10 h-1 rounded-full bg-slate-300 mx-auto mt-2.5 shrink-0 sm:hidden" />
        <div className="flex items-start justify-between gap-3 px-4 py-3.5 border-b border-slate-100 shrink-0">
          <div className="min-w-0">
            <h3 className="text-base font-bold text-slate-900 truncate">{title}</h3>
            {subtitle && <p className="text-xs text-slate-500 mt-0.5 truncate">{subtitle}</p>}
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-8 h-8 rounded-full bg-slate-100 text-slate-600 flex items-center justify-center hover:bg-slate-200 shrink-0 cursor-pointer"
            aria-label="Close modal"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
        <div className="overflow-y-auto overscroll-contain px-4 py-4 pb-8 flex-1">{children}</div>
      </div>
    </div>,
    document.body
  );
};

/* ---------- CONFIRM DIALOG ---------- */
export const ConfirmDialog: React.FC<{
  open: boolean;
  title: string;
  message: string;
  confirmLabel?: string;
  danger?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}> = ({ open, title, message, confirmLabel = 'Confirm', danger = false, onConfirm, onCancel }) => (
  <ModalSheet open={open} onClose={onCancel} title={title} maxWidthClass="sm:max-w-sm">
    <p className="text-sm text-slate-600 leading-relaxed mb-5">{message}</p>
    <div className="flex items-center gap-2.5">
      <Button variant="secondary" fullWidth onClick={onCancel}>
        Cancel
      </Button>
      <Button variant={danger ? 'danger' : 'primary'} fullWidth onClick={onConfirm}>
        {confirmLabel}
      </Button>
    </div>
  </ModalSheet>
);

/* ---------- FORM FIELDS ---------- */
export const InputField: React.FC<
  React.InputHTMLAttributes<HTMLInputElement> & { label: string; error?: string; hint?: string }
> = ({ label, error, hint, className = '', ...rest }) => (
  <div className="space-y-1">
    <label className="block text-xs font-semibold text-slate-700">{label}</label>
    <input
      className={`w-full h-11 rounded-xl border ${error ? 'border-red-400 bg-red-50/30' : 'border-slate-200 bg-white'} px-3 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#0F2A4A]/20 focus:border-[#0F2A4A] ${className}`}
      {...rest}
    />
    {error && <p className="text-[11px] font-medium text-red-600">{error}</p>}
    {!error && hint && <p className="text-[11px] text-slate-400">{hint}</p>}
  </div>
);

export const SelectField: React.FC<
  React.SelectHTMLAttributes<HTMLSelectElement> & { label: string; error?: string }
> = ({ label, error, children, className = '', ...rest }) => (
  <div className="space-y-1">
    <label className="block text-xs font-semibold text-slate-700">{label}</label>
    <select
      className={`w-full h-11 rounded-xl border ${error ? 'border-red-400' : 'border-slate-200'} bg-white px-3 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#0F2A4A]/20 focus:border-[#0F2A4A] ${className}`}
      {...rest}
    >
      {children}
    </select>
    {error && <p className="text-[11px] font-medium text-red-600">{error}</p>}
  </div>
);

export const TextAreaField: React.FC<
  React.TextareaHTMLAttributes<HTMLTextAreaElement> & { label: string; error?: string }
> = ({ label, error, className = '', ...rest }) => (
  <div className="space-y-1">
    <label className="block text-xs font-semibold text-slate-700">{label}</label>
    <textarea
      className={`w-full rounded-xl border ${error ? 'border-red-400' : 'border-slate-200'} bg-white p-3 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#0F2A4A]/20 focus:border-[#0F2A4A] ${className}`}
      {...rest}
    />
    {error && <p className="text-[11px] font-medium text-red-600">{error}</p>}
  </div>
);
