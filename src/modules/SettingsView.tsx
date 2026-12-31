import React, { useState } from 'react';
import {
  Cloud,
  Download,
  FileSpreadsheet,
  KeyRound,
  Lock,
  Plus,
  Store,
  Trash2,
  Upload,
  Users,
} from 'lucide-react';
import { CloudSyncPanel } from '../components/CloudSyncPanel';
import { hashPasswordSync } from '../utils/auth';
import { LANGUAGE_OPTIONS, useI18n, type AppLanguage } from '../utils/i18n';
import { useApp } from '../context/AppContext';
import { DEFAULT_EMPLOYEE_PERMISSIONS } from '../data/seedData';
import { downloadJSONBackup, exportMultiSheetExcel } from '../utils/export';
import { buildSoldItemsReport } from '../components/SoldItemsBreakdown';
import { formatIndianNumber, getDateRangeFromPreset } from '../utils/format';
import { getStorageHealth } from '../utils/storageHealth';
import {
  Badge,
  Button,
  ConfirmDialog,
  ErrorBanner,
  InputField,
  ModalSheet,
} from '../components/ui/Primitives';

type SettingsTab = 'shop' | 'cloud' | 'backup' | 'staff';

export const SettingsView: React.FC = () => {
  const {
    state,
    currentUser,
    hasPermission,
    updateBusinessProfile,
    updateSettings,
    changePassword,
    addEmployee,
    updateEmployee,
    restoreFromBackup,
    resetDemoData,
    clearBusinessData,
    showToast,
  } = useApp();

  const [tab, setTab] = useState<SettingsTab>('shop');
  const { language, setLanguage, t } = useI18n();
  const [profile, setProfile] = useState(state.businessProfile);
  const [oldPwd, setOldPwd] = useState('');
  const [newPwd, setNewPwd] = useState('');
  const [pwdError, setPwdError] = useState<string | null>(null);
  const [showPinForm, setShowPinForm] = useState(false);
  const [pinInput, setPinInput] = useState('');
  const [pinConfirm, setPinConfirm] = useState('');
  const [pinError, setPinError] = useState<string | null>(null);

  const [showAddEmp, setShowAddEmp] = useState(false);
  const [empName, setEmpName] = useState('');
  const [empUsername, setEmpUsername] = useState('');
  const [empMobile, setEmpMobile] = useState('');
  const [empPwd, setEmpPwd] = useState('');
  const [empError, setEmpError] = useState<string | null>(null);

  const [confirmClear, setConfirmClear] = useState(false);

  const isOwner = currentUser?.role === 'owner' || hasPermission('canManageSettings');

  const handleRestoreFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(String(reader.result || '{}'));
        const res = restoreFromBackup(parsed.data || parsed);
        if (!res.ok) showToast(res.error || 'Invalid backup file.', 'error');
      } catch {
        showToast('Could not read backup file.', 'error');
      }
    };
    reader.readAsText(file);
  };

  const handleFullExcelExport = () => {
    const areaMap = new Map(state.areas.map((a) => [a.id, a.name]));
    const soldRep = buildSoldItemsReport(state.sales, state.products, getDateRangeFromPreset('all'));
    exportMultiSheetExcel('smart_shop_export', [
      {
        name: 'Products',
        rows: state.products.map((p) => ({
          Name: p.name,
          'MRP (₹)': p.mrp || '',
          Category: p.category,
          Unit: p.unit,
          'Pcs/Box': p.pcsPerBox || '',
          Stock: p.stockQty,
          BuyPrice: p.weightedAvgCost,
          SellPrice: p.sellingPrice,
        })),
      },
      {
        name: 'Sales',
        rows: state.sales.map((s) => ({
          Bill: s.id,
          Date: s.saleDate,
          Customer: s.customerName,
          Area: s.areaName,
          Total: s.finalTotal,
          Received: s.amountReceived,
          Due: s.pendingAmount,
          Note: s.notes || '',
        })),
      },
      {
        name: 'Items Sold',
        rows: soldRep.byItem.map((it) => ({
          Item: it.productName,
          Unit: it.unit,
          'Total Qty': it.totalQty,
          Bills: it.billCount,
          'Amount (₹)': it.totalAmount,
          'Sold To (Qty)': it.buyers
            .map((b) => `${b.customerName} (${formatIndianNumber(b.qty)})`)
            .join(', '),
        })),
      },
      {
        name: 'Purchases',
        rows: state.purchases.map((p) => ({
          Order: p.id,
          Date: p.purchaseDate,
          Source: p.source,
          Supplier: p.supplierName,
          Total: p.finalCost,
          Paid: p.amountPaid,
          Due: p.pendingAmount,
          Note: p.notes || '',
        })),
      },
      {
        name: 'Customers',
        rows: state.customers.map((c) => ({
          Name: c.name,
          Mobile: c.mobile,
          Area: areaMap.get(c.areaId) || c.city,
          Type: c.customerType,
          Address: c.address,
          Note: c.notes || '',
        })),
      },
      {
        name: 'Suppliers',
        rows: state.suppliers.map((s) => ({
          Name: s.name,
          Mobile: s.contactNumber,
          Source: s.purchaseSource,
          Address: s.address,
          Note: s.notes || '',
        })),
      },
      {
        name: 'Expenses',
        rows: state.expenses.map((e) => ({
          Date: e.date,
          Category: e.category,
          Note: e.description,
          Amount: e.amount,
        })),
      },
    ]);
    showToast('Full Excel backup downloaded (7 sheets)!', 'success');
  };

  return (
    <div className="space-y-4 animate-fade-in-up">
      <div className="flex gap-1.5">
        {[
          { id: 'shop', label: 'My Shop', icon: Store },
          { id: 'cloud', label: 'Cloud', icon: Cloud },
          { id: 'backup', label: 'Backup', icon: Download },
          { id: 'staff', label: 'Staff', icon: Users },
        ].map((t) => {
          const Icon = t.icon;
          return (
            <button
              key={t.id}
              onClick={() => setTab(t.id as SettingsTab)}
              className={`flex-1 inline-flex items-center justify-center gap-1.5 py-2.5 rounded-xl text-xs font-bold cursor-pointer ${
                tab === t.id ? 'bg-[#0F2A4A] text-white' : 'bg-white text-slate-600 border border-slate-200'
              }`}
            >
              <Icon className="w-3.5 h-3.5" /> {t.label}
            </button>
          );
        })}
      </div>

      {tab === 'shop' && (
        <div className="space-y-3">
          <div className="card-surface p-4 space-y-3">
            <InputField label="Shop Name" value={profile.shopName} onChange={(e) => setProfile({ ...profile, shopName: e.target.value })} />
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <InputField label="Phone Number" value={profile.mobile} onChange={(e) => setProfile({ ...profile, mobile: e.target.value })} />
              <InputField label="UPI ID (for bills)" value={profile.upiId} onChange={(e) => setProfile({ ...profile, upiId: e.target.value })} />
            </div>
            <InputField label="Address" value={profile.address} onChange={(e) => setProfile({ ...profile, address: e.target.value })} />
            <Button disabled={!isOwner} onClick={() => updateBusinessProfile(profile)} fullWidth>
              Save Shop Details
            </Button>
          </div>

          <div className="card-surface p-4 space-y-2.5">
            <h3 className="text-sm font-bold text-slate-900">{t('language')}</h3>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              {LANGUAGE_OPTIONS.map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setLanguage(opt.id as AppLanguage)}
                  className={`py-2.5 rounded-xl text-xs font-bold border cursor-pointer ${
                    language === opt.id
                      ? 'bg-[#0F2A4A] text-white border-[#0F2A4A]'
                      : 'bg-white text-slate-700 border-slate-200'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          <div className="card-surface p-4 space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-slate-900 flex items-center gap-1.5">
                <Lock className="w-4 h-4 text-[#0F2A4A]" /> App Lock (4-Digit PIN)
              </h3>
              <Badge tone={state.settings.appPinHash ? 'green' : 'slate'}>
                {state.settings.appPinHash ? 'ON' : 'OFF'}
              </Badge>
            </div>
            <p className="text-xs text-slate-500">
              Ask for a 4-digit PIN whenever the app opens on this phone.
            </p>
            {pinError && <ErrorBanner message={pinError} onDismiss={() => setPinError(null)} />}

            {!showPinForm ? (
              <div className="flex flex-wrap gap-2">
                {state.settings.appPinHash ? (
                  <>
                    <Button
                      size="sm"
                      onClick={() => window.dispatchEvent(new Event('smart-shop-lock'))}
                    >
                      <Lock className="w-3.5 h-3.5" /> Lock Now
                    </Button>
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => {
                        setPinError(null);
                        setPinInput('');
                        setPinConfirm('');
                        setShowPinForm(true);
                      }}
                    >
                      Change PIN
                    </Button>
                    <Button
                      size="sm"
                      variant="danger"
                      onClick={() => {
                        updateSettings({ appPinHash: undefined });
                        showToast('App Lock turned off.', 'info');
                      }}
                    >
                      Turn Off
                    </Button>
                  </>
                ) : (
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => {
                      setPinError(null);
                      setPinInput('');
                      setPinConfirm('');
                      setShowPinForm(true);
                    }}
                  >
                    <Lock className="w-3.5 h-3.5" /> Set 4-Digit PIN
                  </Button>
                )}
              </div>
            ) : (
              <div className="space-y-2.5 pt-1">
                <div className="grid grid-cols-2 gap-2.5">
                  <InputField
                    label="4-Digit PIN"
                    type="password"
                    inputMode="numeric"
                    maxLength={4}
                    placeholder="••••"
                    value={pinInput}
                    onChange={(e) => setPinInput(e.target.value.replace(/\D/g, '').slice(0, 4))}
                  />
                  <InputField
                    label="Confirm PIN"
                    type="password"
                    inputMode="numeric"
                    maxLength={4}
                    placeholder="••••"
                    value={pinConfirm}
                    onChange={(e) => setPinConfirm(e.target.value.replace(/\D/g, '').slice(0, 4))}
                  />
                </div>
                <div className="flex gap-2">
                  <Button
                    size="sm"
                    variant="secondary"
                    onClick={() => {
                      setShowPinForm(false);
                      setPinError(null);
                    }}
                  >
                    Cancel
                  </Button>
                  <Button
                    size="sm"
                    variant="success"
                    onClick={() => {
                      setPinError(null);
                      if (pinInput.length !== 4) {
                        setPinError('Enter exactly 4 digits.');
                        return;
                      }
                      if (pinInput !== pinConfirm) {
                        setPinError('PINs do not match.');
                        return;
                      }
                      window.dispatchEvent(new Event('smart-shop-unlock'));
                      updateSettings({ appPinHash: hashPasswordSync(pinInput) });
                      setShowPinForm(false);
                      setPinInput('');
                      setPinConfirm('');
                      showToast('4-digit PIN lock saved!', 'success');
                    }}
                  >
                    Save PIN
                  </Button>
                </div>
              </div>
            )}
          </div>

          <div className="card-surface p-4 space-y-3">
            <h3 className="text-sm font-bold text-slate-900 flex items-center gap-1.5">
              <KeyRound className="w-4 h-4 text-[#0F2A4A]" /> Change Password
            </h3>
            {pwdError && <ErrorBanner message={pwdError} onDismiss={() => setPwdError(null)} />}
            <div className="grid grid-cols-2 gap-2.5">
              <InputField label="Current" type="password" value={oldPwd} onChange={(e) => setOldPwd(e.target.value)} />
              <InputField label="New" type="password" value={newPwd} onChange={(e) => setNewPwd(e.target.value)} />
            </div>
            <Button
              size="sm"
              variant="outline"
              onClick={() => {
                if (!currentUser) return;
                setPwdError(null);
                const res = changePassword(currentUser.id, oldPwd, newPwd);
                if (!res.ok) setPwdError(res.error || 'Failed');
                else { setOldPwd(''); setNewPwd(''); }
              }}
            >
              Update Password
            </Button>
          </div>
        </div>
      )}

      {tab === 'cloud' && <CloudSyncPanel />}

      {tab === 'backup' && (() => {
        const storage = getStorageHealth();
        return (
        <div className="space-y-3">
          {/* Storage Usage Meter */}
          <div className="card-surface p-4 space-y-2">
            <div className="flex items-center justify-between text-xs">
              <span className="font-bold text-slate-900">Device Storage Used</span>
              <span
                className={`font-extrabold tabular-nums ${
                  storage.level === 'critical'
                    ? 'text-red-600'
                    : storage.level === 'warn'
                      ? 'text-amber-700'
                      : 'text-emerald-700'
                }`}
              >
                {storage.usedMB} MB / ~{storage.limitMB} MB ({storage.pct}%)
              </span>
            </div>
            <div className="h-2.5 w-full rounded-full bg-slate-100 overflow-hidden">
              <div
                className={`h-full rounded-full transition-all ${
                  storage.level === 'critical'
                    ? 'bg-red-500'
                    : storage.level === 'warn'
                      ? 'bg-amber-500'
                      : 'bg-emerald-500'
                }`}
                style={{ width: `${Math.max(2, storage.pct)}%` }}
              />
            </div>
            <p className="text-[11px] text-slate-500">
              {storage.level === 'critical'
                ? 'Almost full! Download your Excel/JSON backup now and avoid attaching big PDF/Excel bills.'
                : storage.level === 'warn'
                  ? 'Getting full — bill photos are auto-compressed, and keep PDF/Excel attachments under 400 KB.'
                  : 'Plenty of space left. Bill photos are automatically compressed to save room.'}
            </p>
          </div>

          <div className="card-surface p-4 space-y-2.5">
            <h3 className="text-sm font-bold text-slate-900">Save or Export Your Data</h3>
            <p className="text-xs text-slate-500">All shop records are stored safely on this device.</p>
            <Button fullWidth onClick={() => { downloadJSONBackup(state); showToast('Backup saved!', 'success'); }}>
              <Download className="w-4 h-4" /> Download Backup (.json)
            </Button>
            <Button fullWidth variant="outline" onClick={handleFullExcelExport}>
              <FileSpreadsheet className="w-4 h-4 text-emerald-700" /> Export Excel (.xlsx)
            </Button>
            <label className="flex items-center justify-center gap-2 h-11 rounded-xl border-2 border-dashed border-slate-300 bg-slate-50 text-xs font-semibold text-slate-700 cursor-pointer">
              <Upload className="w-4 h-4" />
              <span>Restore From Backup</span>
              <input type="file" accept=".json,application/json" onChange={handleRestoreFile} className="hidden" />
            </label>
          </div>

          <div className="card-surface p-4 space-y-2.5">
            <h3 className="text-sm font-bold text-slate-900">Clear Records</h3>
            <p className="text-xs text-slate-500">
              Removes products, bills, purchases, shops & expenses. Your login account stays safe.
            </p>
            <Button fullWidth variant="danger" onClick={() => setConfirmClear(true)}>
              <Trash2 className="w-4 h-4" /> Clear All Shop Records
            </Button>
          </div>
        </div>
        );
      })()}

      {tab === 'staff' && (
        <div className="space-y-3">
          <div className="card-surface p-4 space-y-3">
            <h3 className="text-sm font-bold text-slate-900">Shop Rules</h3>
            <label className="flex items-center justify-between gap-3 text-xs cursor-pointer">
              <span className="font-semibold text-slate-700">Allow selling when stock is 0</span>
              <input
                type="checkbox"
                checked={state.settings.allowNegativeStock}
                onChange={(e) => updateSettings({ allowNegativeStock: e.target.checked })}
              />
            </label>
            <label className="flex items-center justify-between gap-3 text-xs cursor-pointer pt-2 border-t border-slate-100">
              <span className="font-semibold text-slate-700">Low stock alerts</span>
              <input
                type="checkbox"
                checked={state.settings.lowStockAlertsEnabled}
                onChange={(e) => updateSettings({ lowStockAlertsEnabled: e.target.checked })}
              />
            </label>
            <label className="flex items-center justify-between gap-3 text-xs cursor-pointer pt-2 border-t border-slate-100">
              <span className="font-semibold text-slate-700">Overdue payment alerts</span>
              <input
                type="checkbox"
                checked={state.settings.overduePaymentAlertsEnabled}
                onChange={(e) => updateSettings({ overduePaymentAlertsEnabled: e.target.checked })}
              />
            </label>
          </div>

          <div className="card-surface p-4 space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-slate-900">Accounts</h3>
              {isOwner && (
                <Button size="sm" onClick={() => { setEmpError(null); setShowAddEmp(true); }}>
                  <Plus className="w-3.5 h-3.5" /> Add Staff
                </Button>
              )}
            </div>
            {state.users.map((u) => (
              <div key={u.id} className="flex items-center justify-between py-2 border-t border-slate-100 first:border-0">
                <div>
                  <div className="text-xs font-bold text-slate-900 flex items-center gap-1.5">
                    {u.name} <Badge tone={u.role === 'owner' ? 'navy' : 'slate'}>{u.role}</Badge>
                  </div>
                  <div className="text-[11px] text-slate-500">@{u.username} • {u.mobile}</div>
                </div>
                {isOwner && u.role !== 'owner' && (
                  <Button size="sm" variant="outline" onClick={() => updateEmployee(u.id, { active: !u.active })}>
                    {u.active ? 'Disable' : 'Enable'}
                  </Button>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      <ModalSheet open={showAddEmp} onClose={() => setShowAddEmp(false)} title="Add Staff Login">
        <div className="space-y-3">
          {empError && <ErrorBanner message={empError} onDismiss={() => setEmpError(null)} />}
          <InputField label="Name *" value={empName} onChange={(e) => setEmpName(e.target.value)} />
          <div className="grid grid-cols-2 gap-2.5">
            <InputField label="Username *" value={empUsername} onChange={(e) => setEmpUsername(e.target.value)} />
            <InputField label="Mobile" value={empMobile} onChange={(e) => setEmpMobile(e.target.value)} />
          </div>
          <InputField label="Password *" type="password" value={empPwd} onChange={(e) => setEmpPwd(e.target.value)} />
          <Button
            fullWidth
            onClick={() => {
              const res = addEmployee({
                name: empName,
                username: empUsername,
                mobile: empMobile,
                password: empPwd,
                designation: 'Staff',
                permissions: DEFAULT_EMPLOYEE_PERMISSIONS,
              });
              if (!res.ok) setEmpError(res.error || 'Failed');
              else setShowAddEmp(false);
            }}
          >
            Add Staff
          </Button>
        </div>
      </ModalSheet>

      <ConfirmDialog
        open={confirmClear}
        danger
        title="Clear All Data?"
        message="This deletes all products, bills, purchases, customers, and expenses from this device. Download a backup first!"
        confirmLabel="Clear Everything"
        onCancel={() => setConfirmClear(false)}
        onConfirm={() => { clearBusinessData(); setConfirmClear(false); }}
      />
    </div>
  );
};
