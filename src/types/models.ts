export type UserRole = 'owner' | 'employee';

export interface UserPermissions {
  canViewDashboardFinancials: boolean;
  canManagePurchases: boolean;
  canManageProducts: boolean;
  canManageInventory: boolean;
  canManageSales: boolean;
  canManageCustomers: boolean;
  canManageSuppliers: boolean;
  canManagePayments: boolean;
  canManageExpenses: boolean;
  canViewReports: boolean;
  canViewProfitLoss: boolean;
  canManageEmployees: boolean;
  canManageSettings: boolean;
}

export interface UserAccount {
  id: string;
  name: string;
  username: string;
  mobile: string;
  passwordHash: string; // Local demo credential only — backend must use bcrypt/Argon2
  role: UserRole;
  designation: string;
  active: boolean;
  permissions: UserPermissions;
  createdAt: string;
}

export type PurchaseSource =
  | 'Amazon'
  | 'Flipkart'
  | 'Other Online'
  | 'Wholesale Market'
  | 'Local Supplier'
  | 'Other Location';

export type PaymentMethod = 'Cash' | 'UPI' | 'Bank Transfer' | 'Credit' | 'Other';

export type PaymentStatus = 'Paid' | 'Partial' | 'Unpaid';

export type PurchaseStatus = 'Confirmed' | 'Pending' | 'Returned' | 'Cancelled';

export type SaleStatus = 'Completed' | 'Returned' | 'Cancelled';

export type SyncStatus = 'local_only' | 'pending_sync' | 'synced' | 'sync_error';

export type ExpenseCategory =
  | 'Transportation'
  | 'Fuel'
  | 'Delivery'
  | 'Packaging'
  | 'Rent'
  | 'Employee Expenses'
  | 'Maintenance'
  | 'Other Expenses';

export type StockMovementType =
  | 'STOCK_IN'
  | 'STOCK_OUT'
  | 'PURCHASE'
  | 'PURCHASE_RETURN'
  | 'PURCHASE_CANCEL'
  | 'SALE'
  | 'SALE_RETURN'
  | 'SALE_CANCEL'
  | 'DAMAGED'
  | 'RETURNED'
  | 'ADJUSTMENT';

export interface SyncMeta {
  syncStatus: SyncStatus;
  updatedAt: string;
  syncedAt?: string;
  syncError?: string;
  isDemoData?: boolean;
}

export interface Area extends SyncMeta {
  id: string;
  name: string;
  city: string;
  pincode?: string;
  deliveryDay?: string;
  notes?: string;
}

export interface Supplier extends SyncMeta {
  id: string;
  name: string;
  contactNumber: string;
  address: string;
  city?: string;
  purchaseSource: PurchaseSource;
  gstNumber?: string;
  notes?: string;
}

export interface Customer extends SyncMeta {
  id: string;
  name: string;
  mobile: string;
  address: string;
  areaId: string;
  city: string;
  customerType: 'Individual' | 'Bulk Buyer' | 'Retailer';
  notes?: string;
}

export interface Product extends SyncMeta {
  id: string;
  name: string;
  sku?: string;
  imageUrl?: string;
  category: string;
  brand: string;
  description: string;
  unit: string;
  mrp?: number; // Printed MRP (lets same item exist with different MRPs & prices)
  pcsPerBox?: number; // Default pieces per box/pack for fast Box billing
  purchasePrice: number; // Latest/base purchase price
  weightedAvgCost: number; // Weighted average landed cost (incl. allocated delivery/transport)
  sellingPrice: number;
  stockQty: number;
  minStockLevel: number;
  supplierId: string;
  purchaseSource: PurchaseSource;
  createdAt: string;
}

export interface PurchaseLineItem {
  id: string;
  productId: string;
  productName: string;
  mrp?: number;
  category: string;
  quantity: number;
  unitPrice: number;
  lineSubtotal: number;
  allocatedExtraCost: number; // Share of delivery + transport + extra expenses - discount
  effectiveUnitCost: number; // Landed cost per unit used for WAC
}

export interface Purchase extends SyncMeta {
  id: string; // e.g., PUR-2026-001
  source: PurchaseSource;
  supplierId: string;
  supplierName: string;
  purchaseDate: string; // YYYY-MM-DD (displayed DD-MM-YYYY)
  items: PurchaseLineItem[];
  subtotal: number;
  deliveryCharges: number;
  transportationCharges: number;
  additionalExpenses: number;
  discount: number;
  finalCost: number;
  amountPaid: number;
  pendingAmount: number;
  paymentMethod: PaymentMethod;
  paymentStatus: PaymentStatus;
  status: PurchaseStatus;
  invoiceFileName?: string;
  invoiceDataUrl?: string;
  notes?: string;
  createdAt: string;
}

export interface SaleLineItem {
  id: string;
  productId: string;
  productName: string;
  mrp?: number;
  quantity: number;
  sellingPrice: number;
  unitCostAtSale: number; // Snapshot of WAC at time of sale for accurate historical COGS
  discount: number;
  lineTotal: number;
}

export interface Sale extends SyncMeta {
  id: string; // e.g., INV-2026-001
  customerId: string;
  customerName: string;
  areaId: string;
  areaName: string;
  saleDate: string; // YYYY-MM-DD
  dueDate?: string; // YYYY-MM-DD for credit sales
  items: SaleLineItem[];
  subtotal: number;
  discount: number;
  finalTotal: number;
  totalCostOfGoods: number;
  paymentMethod: PaymentMethod;
  amountReceived: number;
  pendingAmount: number;
  paymentStatus: PaymentStatus;
  status: SaleStatus;
  notes?: string;
  createdAt: string;
}

export interface StockMovement extends SyncMeta {
  id: string;
  productId: string;
  productName: string;
  movementType: StockMovementType;
  quantityChange: number; // Positive for stock in, negative for stock out
  balanceAfter: number;
  date: string; // YYYY-MM-DD
  reason: string;
  referenceId?: string; // PUR-..., INV-..., ADJ-...
  referenceType?: 'PURCHASE' | 'SALE' | 'MANUAL' | 'RETURN' | 'DAMAGE';
  createdAt: string;
}

export interface PaymentRecord extends SyncMeta {
  id: string;
  direction: 'customer' | 'supplier';
  partyId: string;
  partyName: string;
  referenceId: string; // Sale ID or Purchase ID
  totalBillAmount: number;
  amount: number;
  paymentDate: string; // YYYY-MM-DD
  paymentMethod: PaymentMethod;
  notes?: string;
  createdAt: string;
}

export interface Expense extends SyncMeta {
  id: string;
  category: ExpenseCategory;
  description: string;
  amount: number;
  date: string; // YYYY-MM-DD
  paymentMethod: PaymentMethod;
  receiptFileName?: string;
  receiptDataUrl?: string;
  notes?: string;
  createdAt: string;
}

export interface NotificationItem {
  id: string;
  type:
    | 'low_stock'
    | 'out_of_stock'
    | 'customer_pending'
    | 'customer_overdue'
    | 'supplier_pending'
    | 'transaction'
    | 'reminder';
  severity: 'info' | 'warning' | 'danger' | 'success';
  title: string;
  message: string;
  date: string;
  read: boolean;
  linkModule?: ModuleKey;
  linkId?: string;
}

export interface SyncQueueItem {
  id: string;
  entityType:
    | 'product'
    | 'supplier'
    | 'customer'
    | 'area'
    | 'purchase'
    | 'sale'
    | 'stock_movement'
    | 'payment'
    | 'expense'
    | 'settings';
  entityId: string;
  action: 'CREATE' | 'UPDATE' | 'DELETE';
  payloadSummary: string;
  createdAt: string;
  attempts: number;
  status: 'queued' | 'failed' | 'synced';
  lastError?: string;
}

export interface BusinessProfile {
  shopName: string;
  ownerName: string;
  mobile: string;
  email: string;
  address: string;
  city: string;
  state: string;
  pincode: string;
  gstNumber: string;
  upiId: string;
  invoicePrefix: string;
  purchasePrefix: string;
  invoiceFooter: string;
}

export interface AppSettings {
  allowNegativeStock: boolean;
  includeDeliveryInProductCost: boolean;
  defaultPaymentTermsDays: number;
  lowStockAlertsEnabled: boolean;
  overduePaymentAlertsEnabled: boolean;
  supplierReminderAlertsEnabled: boolean;
  apiBaseUrl: string;
  autoSyncOnReconnect: boolean;
  lastSyncedAt?: string;
  showDemoBanner: boolean;
  appPinHash?: string; // Optional 4-digit PIN hash for App Lock
}

export type ModuleKey =
  | 'dashboard'
  | 'purchases'
  | 'products'
  | 'inventory'
  | 'sales'
  | 'customers'
  | 'areas'
  | 'suppliers'
  | 'payments'
  | 'expenses'
  | 'pnl'
  | 'reports'
  | 'notifications'
  | 'calculator'
  | 'settings'
  | 'more';

export type DateFilterPreset = 'today' | 'yesterday' | 'this_week' | 'this_month' | 'this_year' | 'all' | 'custom';

export interface DateRange {
  preset: DateFilterPreset;
  startDate: string; // YYYY-MM-DD
  endDate: string; // YYYY-MM-DD
}

export interface DeletedBillRecord {
  id: string;
  deletedAt: string;
  sale: Sale;
  linkedPayments: PaymentRecord[];
  linkedMovements: StockMovement[];
}

export interface DeletedPurchaseRecord {
  id: string;
  deletedAt: string;
  purchase: Purchase;
  linkedPayments: PaymentRecord[];
  linkedMovements: StockMovement[];
}

export interface DeletedProductRecord {
  id: string;
  deletedAt: string;
  product: Product;
  linkedMovements: StockMovement[];
}

export type CustomerOrderStatus = 'Pending' | 'Confirmed' | 'Billed' | 'Cancelled';

export interface CustomerOrderItem {
  productId: string;
  productName: string;
  mrp?: number;
  quantity: number;
  unit: string;
  sellingPrice: number;
  lineTotal: number;
}

export interface CustomerOrder {
  id: string;
  customerId: string;
  customerName: string;
  customerMobile: string;
  areaName: string;
  orderDate: string; // YYYY-MM-DD
  items: CustomerOrderItem[];
  totalAmount: number;
  status: CustomerOrderStatus;
  notes?: string;
  linkedSaleId?: string;
  createdAt: string;
  updatedAt: string;
}

export interface AppDataState {
  version: number;
  isDemoSeeded: boolean;
  businessProfile: BusinessProfile;
  settings: AppSettings;
  users: UserAccount[];
  areas: Area[];
  suppliers: Supplier[];
  customers: Customer[];
  products: Product[];
  deletedProducts?: DeletedProductRecord[];
  purchases: Purchase[];
  deletedPurchases?: DeletedPurchaseRecord[];
  sales: Sale[];
  deletedBills?: DeletedBillRecord[];
  customerOrders?: CustomerOrder[];
  stockMovements: StockMovement[];
  payments: PaymentRecord[];
  expenses: Expense[];
  readNotificationIds: string[];
  customNotifications: NotificationItem[];
  syncQueue: SyncQueueItem[];
}
