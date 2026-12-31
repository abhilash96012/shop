import React, { useState } from 'react';
import {
  CloudOff,
  Database,
  Download,
  FileSpreadsheet,
  KeyRound,
  Plus,
  RefreshCw,
  RotateCcw,
  Shield,
  Store,
  Trash2,
  Upload,
  Users,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { DEFAULT_EMPLOYEE_PERMISSIONS } from '../data/seedData';
import type { UserPermissions } from '../types/models';
import { downloadJSONBackup, exportMultiSheetExcel } from '../utils/export';
import { formatDateTime } from '../utils/format';
import {
  Badge,
  Button,
  ConfirmDialog,
  ErrorBanner,
  InputField,
  ModalSheet,
} from '../components/ui/Primitives';

type SettingsTab = 'profile' | 'employees' | 'sync' | 'backup' | 'security';

const PERM_LABELS: { key: keyof UserPermissions; label: string }[] = [
  { key: 'canViewDashboardFinancials', label: 'View Revenue & Profit on Dashboard' },
  { key: 'canManagePurchases', label: 'Manage Purchases' },
  { key: 'canManageProducts', label: 'Manage Products' },
  { key: 'canManageInventory', label: 'Manage Inventory' },
  { key: 'canManageSales', label: 'Create Sales & Invoices' },
  { key: 'canManageCustomers', label: 'Manage Customers' },
  { key: 'canManageSuppliers', label: 'Manage Suppliers' },
  { key: 'canManagePayments', label: 'Record Payments' },
  { key: 'canManageExpenses', label: 'Manage Expenses' },
  { key: 'canViewReports', label: 'View Reports & Export' },
  { key: 'canViewProfitLoss', label: 'View Profit & Loss Statement' },
];

export const SettingsView: React.FC = () => {
  const {
    state,
    storageEngine,
    isOnline,
    isSyncing,
    lastSyncMessage,
    triggerSync,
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

  const [tab, setTab] = useState<SettingsTab>('profile');

  // Business profile form
  const [profile, setProfile] = useState(state.businessProfile);
  const [apiUrl, setApiUrl] = useState(state.settings.apiBaseUrl);

  // Password form
  const [oldPwd, setOldPwd] = useState('');
  const [newPwd, setNewPwd] = useState('');
  const [pwdError, setPwdError] = useState<string | null>(null);

  // Add employee modal
  const [showAddEmp, setShowAddEmp] = useState(false);
  const [empName, setEmpName] = useState('');
  const [empUsername, setEmpUsername] = useState('');
  const [empMobile, setEmpMobile] = useState('');
  const [empPwd, setEmpPwd] = useState('');
  const [empDesig, setEmpDesig] = useState('Sales Assistant');
  const [empPerms, setEmpPerms] = useState<UserPermissions>(DEFAULT_EMPLOYEE_PERMISSIONS);
  const [empError, setEmpError] = useState<string | null>(null);

  const [confirmReset, setConfirmReset] = useState(false);
  const [confirmClear, setConfirmClear] = useState(false);

  const isOwner = currentUser?.role === 'owner' || hasPermission('canManageSettings');

  const handleRestoreFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(String(reader.result || '{}'));
        const payload = parsed.data || parsed;
        const res = restoreFromBackup(payload);
        if (!res.ok) showToast(res.error || 'Invalid backup JSON file.', 'error');
      } catch {
        showToast('Could not parse backup JSON file.', 'error');
      }
    };
    reader.readAsText(file);
  };

  const handleFullExcelExport = () => {
    exportMultiSheetExcel('smart_shop_full_export', [
      { name: 'Products', rows: state.products.map((p) => ({ ID: p.id, Name: p.name, Category: p.category, Stock: p.stockQty, WAC: p.weightedAvgCost, SellPrice: p.sellingPrice })) },
      { name: 'Purchases', rows: state.purchases.map((p) => ({ ID: p.id, Date: p.purchaseDate, Source: p.source, Supplier: p.supplierName, FinalCost: p.finalCost, Paid: p.amountPaid, Pending: p.pendingAmount, Status: p.status })) },
      { name: 'Sales', rows: state.sales.map((s) => ({ Invoice: s.id, Date: s.saleDate, Customer: s.customerName, Area: s.areaName, Total: s.finalTotal, Received: s.amountReceived, Pending: s.pendingAmount, Status: s.status })) },
      { name: 'Expenses', rows: state.expenses.map((e) => ({ ID: e.id, Date: e.date, Category: e.category, Description: e.description, Amount: e.amount })) },
      { name: 'Customers', rows: state.customers.map((c) => ({ ID: c.id, Name: c.name, Mobile: c.mobile, City: c.city, Type: c.customerType })) },
      { name: 'Suppliers', rows: state.suppliers.map((s) => ({ ID: s.id, Name: s.name, Phone: s.contactNumber, Source: s.purchaseSource })) },
    ]);
    showToast('Complete multi-sheet Excel backup downloaded!', 'success');
  };

  const pendingSyncCount = state.syncQueue.filter((q) => q.status !== 'synced').length;

  return (
    <div className="space-y-4 animate-fade-in-up">
      <div>
        <h2 className="text-lg font-extrabold text-slate-900">Settings & Data Management</h2>
        <p className="text-xs text-slate-500">Business profile, employee access, offline SQLite sync & backups</p>
      </div>

      {/* Tabs */}
      <div className="flex gap-1.5 overflow-x-auto pb-1">
        {[
          { id: 'profile', label: 'Business Profile', icon: Store },
          { id: 'employees', label: 'Employees & Roles', icon: Users },
          { id: 'sync', label: 'Offline & Sync', icon: Database },
          { id: 'backup', label: 'Backup & Export', icon: Download },
          { id: 'security', label: 'Password & Rules', icon: KeyRound },
        ].map((t) => {
          const Icon = t.icon;
          return (
            <button
              key={t.id}
              onClick={() => setTab(t.id as SettingsTab)}
              className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-full text-xs font-semibold whitespace-nowrap cursor-pointer ${
                tab === t.id ? 'bg-[#0F2A4A] text-white' : 'bg-white text-slate-600 border border-slate-200'
              }`}
            >
              <Icon className="w-3.5 h-3.5" /> {t.label}
            </button>
          );
        })}
      </div>

      {/* Business Profile */}
      {tab === 'profile' && (
        <div className="card-surface p-4 space-y-3.5">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <InputField label="Shop / Business Name" value={profile.shopName} onChange={(e) => setProfile({ ...profile, shopName: e.target.value })} />
            <InputField label="Owner Name" value={profile.ownerName} onChange={(e) => setProfile({ ...profile, ownerName: e.target.value })} />
            <InputField label="Mobile Number" value={profile.mobile} onChange={(e) => setProfile({ ...profile, mobile: e.target.value })} />
            <InputField label="Email" value={profile.email} onChange={(e) => setProfile({ ...profile, email: e.target.value })} />
            <InputField label="GST Number" value={profile.gstNumber} onChange={(e) => setProfile({ ...profile, gstNumber: e.target.value })} />
            <InputField label="UPI ID (shown on invoices)" value={profile.upiId} onChange={(e) => setProfile({ ...profile, upiId: e.target.value })} />
          </div>
          <InputField label="Business Address" value={profile.address} onChange={(e) => setProfile({ ...profile, address: e.target.value })} />
          <div className="grid grid-cols-3 gap-2.5">
            <InputField label="City" value={profile.city} onChange={(e) => setProfile({ ...profile, city: e.target.value })} />
            <InputField label="State" value={profile.state} onChange={(e) => setProfile({ ...profile, state: e.target.value })} />
            <InputField label="Pincode" value={profile.pincode} onChange={(e) => setProfile({ ...profile, pincode: e.target.value })} />
          </div>
          <Button disabled={!isOwner} onClick={() => updateBusinessProfile(profile)}>
            Save Business Profile
          </Button>
        </div>
      )}

      {/* Employees & RBAC */}
      {tab === 'employees' && (
        <div className="space-y-3">
          <div className="flex justify-between items-center">
            <p className="text-xs text-slate-600">Configure role-based permissions for staff accounts.</p>
            {isOwner && (
              <Button size="sm" onClick={() => { setEmpError(null); setShowAddEmp(true); }}>
                <Plus className="w-4 h-4" /> Add Employee
              </Button>
            )}
          </div>
          {state.users.map((u) => (
            <div key={u.id} className="card-surface p-4 space-y-3">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <div className="flex items-center gap-2">
                    <span className="text-sm font-bold text-slate-900">{u.name}</span>
                    <Badge tone={u.role === 'owner' ? 'navy' : 'slate'}>{u.role}</Badge>
                    <Badge tone={u.active ? 'green' : 'red'}>{u.active ? 'Active' : 'Inactive'}</Badge>
                  </div>
                  <p className="text-[11px] text-slate-500 mt-0.5">
                    @{u.username} • {u.mobile} • {u.designation}
                  </p>
                </div>
                {isOwner && u.role !== 'owner' && (
                  <Button
                    size="sm"
                    variant={u.active ? 'outline' : 'success'}
                    onClick={() => updateEmployee(u.id, { active: !u.active })}
                  >
                    {u.active ? 'Disable' : 'Activate'}
                  </Button>
                )}
              </div>

              {isOwner && u.role === 'employee' && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 pt-2 border-t border-slate-100">
                  {PERM_LABELS.map((pl) => (
                    <label key={pl.key} className="flex items-center gap-2 text-xs text-slate-700 cursor-pointer py-0.5">
                      <input
                        type="checkbox"
                        checked={u.permissions[pl.key]}
                        onChange={(e) =>
                          updateEmployee(u.id, {
                            permissions: { ...u.permissions, [pl.key]: e.target.checked },
                          })
                        }
                        className="rounded border-slate-300"
                      />
                      <span>{pl.label}</span>
                    </label>
                  ))}
                </div>
              )}
            </div>
          ))}
        </div>
      )}

      {/* Offline & Sync Architecture */}
      {tab === 'sync' && (
        <div className="space-y-3">
          <div className="rounded-2xl bg-amber-50 border border-amber-200 p-4 flex items-start gap-3 text-xs text-amber-900 leading-relaxed">
            <CloudOff className="w-5 h-5 shrink-0 text-amber-600 mt-0.5" />
            <div>
              <strong>Honest Sync Status: Local Offline Mode Only.</strong>
              <p className="mt-1">
                This frontend saves all records locally ({storageEngine === 'capacitor_sqlite' ? 'Native Capacitor SQLite' : 'Browser LocalStorage fallback for web preview'}). No Java Spring Boot + MySQL server is connected yet, so cloud sync is <strong>not active</strong> and never simulated as fake success.
              </p>
            </div>
          </div>

          <div className="card-surface p-4 grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
            <div>
              <div className="text-slate-500">Device Network</div>
              <div className={`font-extrabold mt-0.5 ${isOnline ? 'text-emerald-700' : 'text-amber-700'}`}>
                {isOnline ? 'Online' : 'Offline'}
              </div>
            </div>
            <div>
              <div className="text-slate-500">Storage Engine</div>
              <div className="font-extrabold text-[#0F2A4A] mt-0.5">
                {storageEngine === 'capacitor_sqlite' ? 'Capacitor SQLite' : 'Web LocalStorage'}
              </div>
            </div>
            <div>
              <div className="text-slate-500">Queued Changes</div>
              <div className="font-extrabold text-amber-700 mt-0.5">{pendingSyncCount} item(s)</div>
            </div>
            <div>
              <div className="text-slate-500">Last Real Sync</div>
              <div className="font-extrabold text-slate-800 mt-0.5">{formatDateTime(state.settings.lastSyncedAt)}</div>
            </div>
          </div>

          <div className="card-surface p-4 space-y-3">
            <InputField
              label="Spring Boot REST API Base URL (Future Backend)"
              value={apiUrl}
              onChange={(e) => setApiUrl(e.target.value)}
              placeholder="e.g., https://api.yourdomain.com"
              hint="Leave empty to stay safely in Local Offline Mode"
            />
            <div className="flex flex-wrap gap-2">
              <Button variant="outline" onClick={() => updateSettings({ apiBaseUrl: apiUrl.trim() })}>
                Save API URL
              </Button>
              <Button onClick={triggerSync} loading={isSyncing}>
                <RefreshCw className="w-4 h-4" /> Test Connection & Sync Now
              </Button>
            </div>
            {lastSyncMessage && (
              <p className="text-xs text-slate-600 bg-slate-50 rounded-xl p-3 border border-slate-200">
                {lastSyncMessage}
              </p>
            )}
          </div>

          {state.syncQueue.length > 0 && (
            <div className="card-surface p-4">
              <h4 className="text-xs font-bold text-slate-900 mb-2">
                Pending Offline Queue ({state.syncQueue.length})
              </h4>
              <div className="space-y-1.5 max-h-60 overflow-y-auto">
                {state.syncQueue.slice(0, 20).map((q) => (
                  <div key={q.id} className="flex justify-between items-center text-[11px] bg-slate-50 rounded-lg px-3 py-2">
                    <div className="min-w-0">
                      <span className="font-bold text-[#0F2A4A]">{q.action}</span> {q.payloadSummary}
                    </div>
                    <Badge tone={q.status === 'synced' ? 'green' : q.status === 'failed' ? 'red' : 'amber'}>
                      {q.status}
                    </Badge>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* Backup & Export */}
      {tab === 'backup' && (
        <div className="space-y-3">
          <div className="card-surface p-4 space-y-3">
            <h3 className="text-sm font-bold text-slate-900">Export & Backup Business Data</h3>
            <p className="text-xs text-slate-500">
              Download a full JSON backup that can be restored on any device, or export all sheets into an Excel workbook.
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <Button onClick={() => { downloadJSONBackup(state); showToast('JSON backup downloaded!', 'success'); }}>
                <Download className="w-4 h-4" /> Download Full JSON Backup
              </Button>
              <Button variant="outline" onClick={handleFullExcelExport}>
                <FileSpreadsheet className="w-4 h-4 text-emerald-700" /> Export Multi-Sheet Excel
              </Button>
            </div>
          </div>

          <div className="card-surface p-4 space-y-3">
            <h3 className="text-sm font-bold text-slate-900">Restore from Backup</h3>
            <label className="flex items-center justify-center gap-2 h-12 rounded-xl border-2 border-dashed border-slate-300 bg-slate-50 text-xs font-semibold text-slate-700 cursor-pointer hover:bg-slate-100">
              <Upload className="w-4 h-4" />
              <span>Choose Smart Shop Manager JSON Backup File</span>
              <input type="file" accept=".json,application/json" onChange={handleRestoreFile} className="hidden" />
            </label>
          </div>

          <div className="card-surface p-4 space-y-3 border-amber-200">
            <h3 className="text-sm font-bold text-slate-900">Demo & Live Data Controls</h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <Button variant="outline" onClick={() => setConfirmReset(true)}>
                <RotateCcw className="w-4 h-4" /> Reload Realistic Demo Data
              </Button>
              <Button variant="danger" onClick={() => setConfirmClear(true)}>
                <Trash2 className="w-4 h-4" /> Clear All & Start Fresh
              </Button>
            </div>
          </div>
        </div>
      )}

      {/* Password & Business Rules */}
      {tab === 'security' && (
        <div className="space-y-3">
          <div className="card-surface p-4 space-y-3">
            <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
              <Shield className="w-4 h-4 text-[#0F2A4A]" /> Change Password ({currentUser?.username})
            </h3>
            {pwdError && <ErrorBanner message={pwdError} onDismiss={() => setPwdError(null)} />}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <InputField label="Current Password" type="password" value={oldPwd} onChange={(e) => setOldPwd(e.target.value)} />
              <InputField label="New Password" type="password" value={newPwd} onChange={(e) => setNewPwd(e.target.value)} />
            </div>
            <Button
              size="sm"
              onClick={() => {
                if (!currentUser) return;
                setPwdError(null);
                const res = changePassword(currentUser.id, oldPwd, newPwd);
                if (!res.ok) setPwdError(res.error || 'Could not change password');
                else { setOldPwd(''); setNewPwd(''); }
              }}
            >
              Update Password
            </Button>
          </div>

          <div className="card-surface p-4 space-y-3">
            <h3 className="text-sm font-bold text-slate-900">Inventory & Alert Rules</h3>
            <label className="flex items-start justify-between gap-3 cursor-pointer text-xs">
              <div>
                <div className="font-bold text-slate-800">Allow Negative Stock (Exceptional Override)</div>
                <div className="text-slate-500">Disabled by default to keep inventory accurate.</div>
              </div>
              <input
                type="checkbox"
                checked={state.settings.allowNegativeStock}
                onChange={(e) => updateSettings({ allowNegativeStock: e.target.checked })}
                className="mt-1 rounded"
              />
            </label>
            <label className="flex items-start justify-between gap-3 cursor-pointer text-xs pt-2 border-t border-slate-100">
              <div>
                <div className="font-bold text-slate-800">Allocate Delivery & Transport to Product Cost (WAC)</div>
                <div className="text-slate-500">Includes freight charges when computing landed unit cost.</div>
              </div>
              <input
                type="checkbox"
                checked={state.settings.includeDeliveryInProductCost}
                onChange={(e) => updateSettings({ includeDeliveryInProductCost: e.target.checked })}
                className="mt-1 rounded"
              />
            </label>
            <label className="flex items-start justify-between gap-3 cursor-pointer text-xs pt-2 border-t border-slate-100">
              <div>
                <div className="font-bold text-slate-800">Low-Stock & Out-of-Stock Alerts</div>
              </div>
              <input
                type="checkbox"
                checked={state.settings.lowStockAlertsEnabled}
                onChange={(e) => updateSettings({ lowStockAlertsEnabled: e.target.checked })}
                className="rounded"
              />
            </label>
            <label className="flex items-start justify-between gap-3 cursor-pointer text-xs">
              <div>
                <div className="font-bold text-slate-800">Overdue Customer Payment Alerts</div>
              </div>
              <input
                type="checkbox"
                checked={state.settings.overduePaymentAlertsEnabled}
                onChange={(e) => updateSettings({ overduePaymentAlertsEnabled: e.target.checked })}
                className="rounded"
              />
            </label>
          </div>
        </div>
      )}

      {/* Add Employee Modal */}
      <ModalSheet open={showAddEmp} onClose={() => setShowAddEmp(false)} title="Add Employee Account">
        <div className="space-y-3">
          {empError && <ErrorBanner message={empError} onDismiss={() => setEmpError(null)} />}
          <InputField label="Full Name *" value={empName} onChange={(e) => setEmpName(e.target.value)} />
          <div className="grid grid-cols-2 gap-3">
            <InputField label="Username *" value={empUsername} onChange={(e) => setEmpUsername(e.target.value)} />
            <InputField label="Mobile" value={empMobile} onChange={(e) => setEmpMobile(e.target.value)} />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <InputField label="Password *" type="password" value={empPwd} onChange={(e) => setEmpPwd(e.target.value)} />
            <InputField label="Designation" value={empDesig} onChange={(e) => setEmpDesig(e.target.value)} />
          </div>
          <div className="space-y-1 pt-1">
            <label className="text-xs font-bold text-slate-700">Permissions</label>
            <div className="grid grid-cols-1 gap-1 max-h-40 overflow-y-auto p-2 bg-slate-50 rounded-xl">
              {PERM_LABELS.map((pl) => (
                <label key={pl.key} className="flex items-center gap-2 text-xs">
                  <input
                    type="checkbox"
                    checked={empPerms[pl.key]}
                    onChange={(e) => setEmpPerms({ ...empPerms, [pl.key]: e.target.checked })}
                  />
                  {pl.label}
                </label>
              ))}
            </div>
          </div>
          <Button
            fullWidth
            onClick={() => {
              const res = addEmployee({
                name: empName,
                username: empUsername,
                mobile: empMobile,
                password: empPwd,
                designation: empDesig,
                permissions: empPerms,
              });
              if (!res.ok) setEmpError(res.error || 'Could not add employee');
              else setShowAddEmp(false);
            }}
          >
            Create Employee Account
          </Button>
        </div>
      </ModalSheet>

      <ConfirmDialog
        open={confirmReset}
        title="Reload Demo Data?"
        message="This will replace current local data with realistic Indian sample business records."
        confirmLabel="Reload Demo"
        onCancel={() => setConfirmReset(false)}
        onConfirm={() => {
          resetDemoData();
          setConfirmReset(false);
        }}
      />

      <ConfirmDialog
        open={confirmClear}
        danger
        title="Clear All Business Data?"
        message="This permanently removes all products, purchases, sales, customers, suppliers, and expenses from local storage. Download a JSON backup first!"
        confirmLabel="Clear Everything"
        onCancel={() => setConfirmClear(false)}
        onConfirm={() => {
          clearBusinessData();
          setConfirmClear(false);
        }}
      />
    </div>
  );
};
