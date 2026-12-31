import type { AppDataState, UserPermissions } from '../types/models';

export const OWNER_PERMISSIONS: UserPermissions = {
  canViewDashboardFinancials: true,
  canManagePurchases: true,
  canManageProducts: true,
  canManageInventory: true,
  canManageSales: true,
  canManageCustomers: true,
  canManageSuppliers: true,
  canManagePayments: true,
  canManageExpenses: true,
  canViewReports: true,
  canViewProfitLoss: true,
  canManageEmployees: true,
  canManageSettings: true,
};

export const DEFAULT_EMPLOYEE_PERMISSIONS: UserPermissions = {
  canViewDashboardFinancials: false,
  canManagePurchases: false,
  canManageProducts: true,
  canManageInventory: true,
  canManageSales: true,
  canManageCustomers: true,
  canManageSuppliers: false,
  canManagePayments: true,
  canManageExpenses: false,
  canViewReports: false,
  canViewProfitLoss: false,
  canManageEmployees: false,
  canManageSettings: false,
};

export const PRODUCT_CATEGORIES = [
  'Chocolates',
  'Biscuits',
  'Comfort & Home Care',
  'Snacks & Noodles',
  'Soaps & Personal Care',
  'Tea & Drinks',
  'Groceries',
  'Other',
];

export const PURCHASE_SOURCES = [
  'Amazon',
  'Flipkart',
  'Other Online',
  'Wholesale Market',
  'Local Supplier',
  'Other Location',
] as const;

export const EXPENSE_CATEGORIES = [
  'Transportation',
  'Fuel',
  'Delivery',
  'Packaging',
  'Rent',
  'Employee Expenses',
  'Maintenance',
  'Other Expenses',
] as const;

export const PAYMENT_METHODS = ['Cash', 'UPI', 'Bank Transfer', 'Credit', 'Other'] as const;

/** Completely clean empty state — zero sample or fake data. */
export function createSeedData(): AppDataState {
  return {
    version: 4,
    isDemoSeeded: false,
    businessProfile: {
      shopName: 'My Shop',
      ownerName: '',
      mobile: '',
      email: '',
      address: '',
      city: 'Local',
      state: '',
      pincode: '',
      gstNumber: '',
      upiId: '',
      invoicePrefix: 'INV',
      purchasePrefix: 'PUR',
      invoiceFooter: 'Thank you!',
    },
    settings: {
      allowNegativeStock: false,
      includeDeliveryInProductCost: true,
      defaultPaymentTermsDays: 7,
      lowStockAlertsEnabled: true,
      overduePaymentAlertsEnabled: true,
      supplierReminderAlertsEnabled: true,
      apiBaseUrl: '',
      autoSyncOnReconnect: true,
      lastSyncedAt: undefined,
      showDemoBanner: false,
    },
    users: [],
    areas: [],
    suppliers: [],
    customers: [],
    products: [],
    purchases: [],
    sales: [],
    stockMovements: [],
    payments: [],
    expenses: [],
    readNotificationIds: [],
    customNotifications: [],
    syncQueue: [],
  };
}
