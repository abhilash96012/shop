/**
 * Production SQLite Relational Schema for Capacitor (@capacitor-community/sqlite).
 * Designed to mirror the planned Java Spring Boot + MySQL backend schema 1:1.
 * Every transactional table carries sync_status, updated_at, and synced_at for offline-first sync.
 */
export const SQLITE_DATABASE_NAME = 'smart_shop_manager_db';
export const SQLITE_SCHEMA_VERSION = 1;

export const SQLITE_SCHEMA_SQL = `
PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  username TEXT UNIQUE NOT NULL,
  mobile TEXT NOT NULL,
  password_hash TEXT NOT NULL,
  role TEXT NOT NULL CHECK(role IN ('owner', 'employee')),
  designation TEXT,
  active INTEGER NOT NULL DEFAULT 1,
  permissions_json TEXT NOT NULL,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS areas (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  city TEXT NOT NULL,
  pincode TEXT,
  delivery_day TEXT,
  notes TEXT,
  sync_status TEXT NOT NULL DEFAULT 'local_only',
  updated_at TEXT NOT NULL,
  synced_at TEXT
);

CREATE TABLE IF NOT EXISTS suppliers (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  contact_number TEXT NOT NULL,
  address TEXT,
  city TEXT,
  purchase_source TEXT NOT NULL,
  gst_number TEXT,
  notes TEXT,
  sync_status TEXT NOT NULL DEFAULT 'local_only',
  updated_at TEXT NOT NULL,
  synced_at TEXT
);

CREATE TABLE IF NOT EXISTS customers (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  mobile TEXT NOT NULL,
  address TEXT,
  area_id TEXT NOT NULL,
  city TEXT NOT NULL,
  customer_type TEXT NOT NULL DEFAULT 'Individual',
  notes TEXT,
  sync_status TEXT NOT NULL DEFAULT 'local_only',
  updated_at TEXT NOT NULL,
  synced_at TEXT,
  FOREIGN KEY (area_id) REFERENCES areas(id)
);

CREATE TABLE IF NOT EXISTS products (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  sku TEXT,
  image_url TEXT,
  category TEXT NOT NULL,
  brand TEXT,
  description TEXT,
  unit TEXT NOT NULL DEFAULT 'Pcs',
  purchase_price REAL NOT NULL DEFAULT 0,
  weighted_avg_cost REAL NOT NULL DEFAULT 0,
  selling_price REAL NOT NULL DEFAULT 0,
  stock_qty REAL NOT NULL DEFAULT 0,
  min_stock_level REAL NOT NULL DEFAULT 5,
  supplier_id TEXT,
  purchase_source TEXT NOT NULL,
  created_at TEXT NOT NULL,
  sync_status TEXT NOT NULL DEFAULT 'local_only',
  updated_at TEXT NOT NULL,
  synced_at TEXT,
  FOREIGN KEY (supplier_id) REFERENCES suppliers(id)
);

CREATE TABLE IF NOT EXISTS purchases (
  id TEXT PRIMARY KEY,
  source TEXT NOT NULL,
  supplier_id TEXT NOT NULL,
  supplier_name TEXT NOT NULL,
  purchase_date TEXT NOT NULL,
  subtotal REAL NOT NULL,
  delivery_charges REAL NOT NULL DEFAULT 0,
  transportation_charges REAL NOT NULL DEFAULT 0,
  additional_expenses REAL NOT NULL DEFAULT 0,
  discount REAL NOT NULL DEFAULT 0,
  final_cost REAL NOT NULL,
  amount_paid REAL NOT NULL DEFAULT 0,
  pending_amount REAL NOT NULL DEFAULT 0,
  payment_method TEXT NOT NULL,
  payment_status TEXT NOT NULL,
  status TEXT NOT NULL,
  invoice_file_name TEXT,
  invoice_data_url TEXT,
  notes TEXT,
  created_at TEXT NOT NULL,
  sync_status TEXT NOT NULL DEFAULT 'local_only',
  updated_at TEXT NOT NULL,
  synced_at TEXT,
  FOREIGN KEY (supplier_id) REFERENCES suppliers(id)
);

CREATE TABLE IF NOT EXISTS purchase_items (
  id TEXT PRIMARY KEY,
  purchase_id TEXT NOT NULL,
  product_id TEXT NOT NULL,
  product_name TEXT NOT NULL,
  category TEXT,
  quantity REAL NOT NULL,
  unit_price REAL NOT NULL,
  line_subtotal REAL NOT NULL,
  allocated_extra_cost REAL NOT NULL DEFAULT 0,
  effective_unit_cost REAL NOT NULL,
  FOREIGN KEY (purchase_id) REFERENCES purchases(id) ON DELETE CASCADE,
  FOREIGN KEY (product_id) REFERENCES products(id)
);

CREATE TABLE IF NOT EXISTS sales (
  id TEXT PRIMARY KEY,
  customer_id TEXT NOT NULL,
  customer_name TEXT NOT NULL,
  area_id TEXT NOT NULL,
  area_name TEXT NOT NULL,
  sale_date TEXT NOT NULL,
  due_date TEXT,
  subtotal REAL NOT NULL,
  discount REAL NOT NULL DEFAULT 0,
  final_total REAL NOT NULL,
  total_cost_of_goods REAL NOT NULL DEFAULT 0,
  payment_method TEXT NOT NULL,
  amount_received REAL NOT NULL DEFAULT 0,
  pending_amount REAL NOT NULL DEFAULT 0,
  payment_status TEXT NOT NULL,
  status TEXT NOT NULL,
  notes TEXT,
  created_at TEXT NOT NULL,
  sync_status TEXT NOT NULL DEFAULT 'local_only',
  updated_at TEXT NOT NULL,
  synced_at TEXT,
  FOREIGN KEY (customer_id) REFERENCES customers(id),
  FOREIGN KEY (area_id) REFERENCES areas(id)
);

CREATE TABLE IF NOT EXISTS sale_items (
  id TEXT PRIMARY KEY,
  sale_id TEXT NOT NULL,
  product_id TEXT NOT NULL,
  product_name TEXT NOT NULL,
  quantity REAL NOT NULL,
  selling_price REAL NOT NULL,
  unit_cost_at_sale REAL NOT NULL,
  discount REAL NOT NULL DEFAULT 0,
  line_total REAL NOT NULL,
  FOREIGN KEY (sale_id) REFERENCES sales(id) ON DELETE CASCADE,
  FOREIGN KEY (product_id) REFERENCES products(id)
);

CREATE TABLE IF NOT EXISTS stock_movements (
  id TEXT PRIMARY KEY,
  product_id TEXT NOT NULL,
  product_name TEXT NOT NULL,
  movement_type TEXT NOT NULL,
  quantity_change REAL NOT NULL,
  balance_after REAL NOT NULL,
  date TEXT NOT NULL,
  reason TEXT NOT NULL,
  reference_id TEXT,
  reference_type TEXT,
  created_at TEXT NOT NULL,
  sync_status TEXT NOT NULL DEFAULT 'local_only',
  updated_at TEXT NOT NULL,
  synced_at TEXT,
  FOREIGN KEY (product_id) REFERENCES products(id)
);

CREATE TABLE IF NOT EXISTS payments (
  id TEXT PRIMARY KEY,
  direction TEXT NOT NULL CHECK(direction IN ('customer', 'supplier')),
  party_id TEXT NOT NULL,
  party_name TEXT NOT NULL,
  reference_id TEXT NOT NULL,
  total_bill_amount REAL NOT NULL,
  amount REAL NOT NULL,
  payment_date TEXT NOT NULL,
  payment_method TEXT NOT NULL,
  notes TEXT,
  created_at TEXT NOT NULL,
  sync_status TEXT NOT NULL DEFAULT 'local_only',
  updated_at TEXT NOT NULL,
  synced_at TEXT
);

CREATE TABLE IF NOT EXISTS expenses (
  id TEXT PRIMARY KEY,
  category TEXT NOT NULL,
  description TEXT NOT NULL,
  amount REAL NOT NULL,
  date TEXT NOT NULL,
  payment_method TEXT NOT NULL,
  receipt_file_name TEXT,
  receipt_data_url TEXT,
  notes TEXT,
  created_at TEXT NOT NULL,
  sync_status TEXT NOT NULL DEFAULT 'local_only',
  updated_at TEXT NOT NULL,
  synced_at TEXT
);

CREATE TABLE IF NOT EXISTS sync_queue (
  id TEXT PRIMARY KEY,
  entity_type TEXT NOT NULL,
  entity_id TEXT NOT NULL,
  action TEXT NOT NULL CHECK(action IN ('CREATE', 'UPDATE', 'DELETE')),
  payload_summary TEXT,
  created_at TEXT NOT NULL,
  attempts INTEGER NOT NULL DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'queued',
  last_error TEXT
);

CREATE TABLE IF NOT EXISTS app_state_snapshot (
  key TEXT PRIMARY KEY,
  json_value TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_purchases_date ON purchases(purchase_date);
CREATE INDEX IF NOT EXISTS idx_sales_date ON sales(sale_date);
CREATE INDEX IF NOT EXISTS idx_sales_area ON sales(area_id);
CREATE INDEX IF NOT EXISTS idx_sales_customer ON sales(customer_id);
CREATE INDEX IF NOT EXISTS idx_stock_movements_product ON stock_movements(product_id);
CREATE INDEX IF NOT EXISTS idx_payments_ref ON payments(reference_id);
CREATE INDEX IF NOT EXISTS idx_expenses_date ON expenses(date);
CREATE INDEX IF NOT EXISTS idx_sync_queue_status ON sync_queue(status);
`;
