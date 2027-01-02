-- ============================================
-- Bro-POS Multitenant — PostgreSQL 16 Schema
-- ============================================

-- Helper trigger for automatic updated_at
CREATE OR REPLACE FUNCTION set_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- Tenants
CREATE TABLE IF NOT EXISTS tenants (
  id VARCHAR(64) PRIMARY KEY,
  name VARCHAR(255) NOT NULL,
  slug VARCHAR(100) NOT NULL,
  owner_uid VARCHAR(64) NOT NULL,
  status VARCHAR(20) DEFAULT 'trial' CHECK (status IN ('trial','active','suspended')),
  plan VARCHAR(50) DEFAULT 'free',
  branch_count INT DEFAULT 1,
  settings JSONB,
  tax_rate DECIMAL(5,2) DEFAULT 0,
  tax_inclusive BOOLEAN DEFAULT FALSE,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_tenants_slug ON tenants (slug);
CREATE INDEX IF NOT EXISTS idx_tenants_owner ON tenants (owner_uid);

-- Users (global auth)
CREATE TABLE IF NOT EXISTS users (
  id VARCHAR(64) PRIMARY KEY,
  email VARCHAR(255) NOT NULL UNIQUE,
  name VARCHAR(255) NOT NULL,
  password_hash VARCHAR(255) NOT NULL,
  password_algo VARCHAR(20) DEFAULT 'bcrypt' CHECK (password_algo IN ('bcrypt','argon2id')),
  default_tenant_id VARCHAR(64),
  is_superadmin BOOLEAN DEFAULT FALSE,
  failed_login_count INT DEFAULT 0,
  locked_until TIMESTAMPTZ NULL,
  last_failed_at TIMESTAMPTZ NULL,
  auth_version INT DEFAULT 1,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_users_email ON users (email);

-- Sessions
CREATE TABLE IF NOT EXISTS sessions (
  id VARCHAR(64) PRIMARY KEY,
  user_id VARCHAR(64) NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  tenant_id VARCHAR(64),
  role VARCHAR(50),
  branch_ids JSONB,
  device_info TEXT,
  ip_address VARCHAR(45),
  created_at TIMESTAMPTZ DEFAULT NOW(),
  last_activity TIMESTAMPTZ DEFAULT NOW(),
  expires_at TIMESTAMPTZ NOT NULL,
  revoked BOOLEAN DEFAULT FALSE,
  refresh_token_hash VARCHAR(255) NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_sessions_user ON sessions (user_id);
CREATE INDEX IF NOT EXISTS idx_sessions_expires ON sessions (expires_at);

-- Auth Logs
CREATE TABLE IF NOT EXISTS auth_logs (
  id VARCHAR(64) PRIMARY KEY,
  user_id VARCHAR(64),
  tenant_id VARCHAR(64),
  action VARCHAR(50) NOT NULL,
  ip_address VARCHAR(45),
  device_info TEXT,
  metadata JSONB,
  created_at TIMESTAMPTZ DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_auth_logs_user ON auth_logs (user_id);
CREATE INDEX IF NOT EXISTS idx_auth_logs_tenant ON auth_logs (tenant_id);
CREATE INDEX IF NOT EXISTS idx_auth_logs_action ON auth_logs (action);

-- Branches
CREATE TABLE IF NOT EXISTS branches (
  id VARCHAR(64) NOT NULL,
  tenant_id VARCHAR(64) NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  name VARCHAR(255) NOT NULL,
  address TEXT,
  phone VARCHAR(50),
  is_active BOOLEAN DEFAULT TRUE,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  PRIMARY KEY (id, tenant_id)
);

-- Members (tenant membership)
CREATE TABLE IF NOT EXISTS members (
  id VARCHAR(64) PRIMARY KEY,
  tenant_id VARCHAR(64) NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  user_id VARCHAR(64) NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  email VARCHAR(255) NOT NULL,
  name VARCHAR(255) NOT NULL,
  role VARCHAR(20) DEFAULT 'cashier' CHECK (role IN ('owner','admin','cashier')),
  branch_ids JSONB,
  status VARCHAR(20) DEFAULT 'active' CHECK (status IN ('active','disabled')),
  joined_at TIMESTAMPTZ DEFAULT NOW(),
  CONSTRAINT unique_tenant_user UNIQUE (tenant_id, user_id)
);
CREATE INDEX IF NOT EXISTS idx_members_email ON members (email);
CREATE INDEX IF NOT EXISTS idx_members_user ON members (user_id);

-- Categories
CREATE TABLE IF NOT EXISTS categories (
  id VARCHAR(64) PRIMARY KEY,
  tenant_id VARCHAR(64) NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  name VARCHAR(255) NOT NULL,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_categories_tenant ON categories (tenant_id);

-- Products
CREATE TABLE IF NOT EXISTS products (
  id VARCHAR(64) PRIMARY KEY,
  tenant_id VARCHAR(64) NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  name VARCHAR(255) NOT NULL,
  name_lower VARCHAR(255),
  price DECIMAL(15,2) NOT NULL DEFAULT 0,
  category_id VARCHAR(64),
  category_name VARCHAR(255),
  image_url TEXT,
  sku VARCHAR(100),
  barcode VARCHAR(100),
  is_active BOOLEAN DEFAULT TRUE,
  stock_by_branch JSONB,
  total_stock INT DEFAULT 0,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_products_tenant ON products (tenant_id);
CREATE INDEX IF NOT EXISTS idx_products_category ON products (category_id);
CREATE INDEX IF NOT EXISTS idx_products_name ON products (name_lower);

-- Transactions
CREATE TABLE IF NOT EXISTS transactions (
  id VARCHAR(64) PRIMARY KEY,
  tenant_id VARCHAR(64) NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  invoice_code VARCHAR(100) NOT NULL,
  branch_id VARCHAR(64) NOT NULL,
  user_id VARCHAR(64),
  user_name VARCHAR(255),
  subtotal DECIMAL(15,2) DEFAULT 0,
  total_price DECIMAL(15,2) NOT NULL DEFAULT 0,
  tax_amount DECIMAL(15,2) DEFAULT 0,
  discount_amount DECIMAL(15,2) DEFAULT 0,
  discount_snapshot JSONB,
  paid_amount DECIMAL(15,2) NOT NULL DEFAULT 0,
  change_amount DECIMAL(15,2) NOT NULL DEFAULT 0,
  payment_method VARCHAR(20) DEFAULT 'cash' CHECK (payment_method IN ('cash','qris','debit')),
  status VARCHAR(20) DEFAULT 'completed' CHECK (status IN ('completed','voided','refunded')),
  date_key VARCHAR(10),
  month_key VARCHAR(7),
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_transactions_tenant ON transactions (tenant_id);
CREATE INDEX IF NOT EXISTS idx_transactions_date ON transactions (date_key);
CREATE INDEX IF NOT EXISTS idx_transactions_branch ON transactions (branch_id);

-- Transaction Items
CREATE TABLE IF NOT EXISTS transaction_items (
  id SERIAL PRIMARY KEY,
  transaction_id VARCHAR(64) NOT NULL REFERENCES transactions(id) ON DELETE CASCADE,
  product_id VARCHAR(64),
  name VARCHAR(255) NOT NULL,
  price DECIMAL(15,2) NOT NULL DEFAULT 0,
  qty INT NOT NULL DEFAULT 1,
  subtotal DECIMAL(15,2) NOT NULL DEFAULT 0
);
CREATE INDEX IF NOT EXISTS idx_txitems_transaction ON transaction_items (transaction_id);

-- Attendance / Shifts
CREATE TABLE IF NOT EXISTS attendance (
  id VARCHAR(64) PRIMARY KEY,
  tenant_id VARCHAR(64) NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  user_id VARCHAR(64) NOT NULL,
  user_name VARCHAR(255),
  role VARCHAR(20) CHECK (role IN ('owner','admin','cashier')),
  branch_id VARCHAR(64),
  status VARCHAR(20) DEFAULT 'active' CHECK (status IN ('active','closed')),
  opening_cash DECIMAL(15,2),
  closing_cash DECIMAL(15,2),
  started_at TIMESTAMPTZ DEFAULT NOW(),
  ended_at TIMESTAMPTZ NULL
);
CREATE INDEX IF NOT EXISTS idx_attendance_tenant ON attendance (tenant_id);
CREATE INDEX IF NOT EXISTS idx_attendance_user ON attendance (user_id);
CREATE INDEX IF NOT EXISTS idx_attendance_status ON attendance (status);

-- Subscriptions
CREATE TABLE IF NOT EXISTS subscriptions (
  tenant_id VARCHAR(64) PRIMARY KEY REFERENCES tenants(id) ON DELETE CASCADE,
  plan_id VARCHAR(50),
  status VARCHAR(30) DEFAULT 'trial' CHECK (status IN ('trial','active','past_due','cancelled','pending_approval')),
  trial_ends_at TIMESTAMPTZ NULL,
  current_period_start TIMESTAMPTZ NULL,
  current_period_end TIMESTAMPTZ NULL,
  payment_method VARCHAR(50),
  last_payment_at TIMESTAMPTZ NULL,
  cancelled_at TIMESTAMPTZ NULL,
  warning_sent_at TIMESTAMPTZ NULL
);

-- Plans
CREATE TABLE IF NOT EXISTS plans (
  id VARCHAR(50) PRIMARY KEY,
  name VARCHAR(100) NOT NULL,
  price_idr INT DEFAULT 0,
  billing_interval VARCHAR(20) DEFAULT 'monthly' CHECK (billing_interval IN ('monthly','yearly')),
  max_branches INT DEFAULT 1,
  max_products INT DEFAULT 100,
  max_users INT DEFAULT 5,
  transactions_per_month INT DEFAULT 1000,
  feature_multi_branch BOOLEAN DEFAULT FALSE,
  feature_advanced_reports BOOLEAN DEFAULT FALSE,
  feature_excel_export BOOLEAN DEFAULT FALSE,
  feature_api_access BOOLEAN DEFAULT FALSE,
  feature_loyalty BOOLEAN DEFAULT FALSE,
  is_active BOOLEAN DEFAULT TRUE,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- Subscription Requests
CREATE TABLE IF NOT EXISTS subscription_requests (
  id VARCHAR(64) PRIMARY KEY,
  tenant_id VARCHAR(64) NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  tenant_name VARCHAR(255),
  requested_plan_id VARCHAR(50) NOT NULL,
  requested_plan_name VARCHAR(100),
  current_plan_id VARCHAR(50),
  payment_method VARCHAR(50),
  payment_proof_note TEXT,
  payment_proof_url VARCHAR(1024) NULL,
  amount_idr INT DEFAULT 0,
  status VARCHAR(20) DEFAULT 'pending' CHECK (status IN ('pending','approved','rejected','cancelled')),
  admin_note TEXT,
  approved_by VARCHAR(64),
  approved_at TIMESTAMPTZ NULL,
  rejected_at TIMESTAMPTZ NULL,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_subreq_status ON subscription_requests (status);
CREATE INDEX IF NOT EXISTS idx_subreq_tenant ON subscription_requests (tenant_id);

-- Admin Notifications
CREATE TABLE IF NOT EXISTS admin_notifications (
  id SERIAL PRIMARY KEY,
  title VARCHAR(255) NOT NULL,
  message TEXT NOT NULL,
  type VARCHAR(20) DEFAULT 'info' CHECK (type IN ('info','promo','warning')),
  target_tenant_id VARCHAR(64) NULL,
  created_at TIMESTAMPTZ DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_notifications_tenant ON admin_notifications (target_tenant_id);

-- Admin Payment Methods
CREATE TABLE IF NOT EXISTS admin_payment_methods (
  id SERIAL PRIMARY KEY,
  name VARCHAR(100) NOT NULL,
  type VARCHAR(30) NOT NULL CHECK (type IN ('bank_transfer','qris')),
  account_number VARCHAR(100),
  account_name VARCHAR(100),
  qr_image_url TEXT,
  is_active BOOLEAN DEFAULT TRUE,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- User Feedbacks
CREATE TABLE IF NOT EXISTS user_feedbacks (
  id SERIAL PRIMARY KEY,
  tenant_id VARCHAR(64) NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  user_id VARCHAR(64) NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  subject VARCHAR(255) NOT NULL,
  message TEXT NOT NULL,
  status VARCHAR(20) DEFAULT 'pending' CHECK (status IN ('pending','investigating','resolved')),
  created_at TIMESTAMPTZ DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_feedbacks_tenant ON user_feedbacks (tenant_id);
CREATE INDEX IF NOT EXISTS idx_feedbacks_status ON user_feedbacks (status);

-- Files (MinIO metadata)
CREATE TABLE IF NOT EXISTS files (
  id VARCHAR(64) PRIMARY KEY,
  tenant_id VARCHAR(64) REFERENCES tenants(id) ON DELETE CASCADE,
  folder VARCHAR(100) DEFAULT 'uploads',
  original_filename VARCHAR(255) NOT NULL,
  file_path VARCHAR(255) NOT NULL,
  mime_type VARCHAR(100),
  size INT,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  created_by VARCHAR(64) REFERENCES users(id) ON DELETE SET NULL
);
CREATE INDEX IF NOT EXISTS idx_files_tenant ON files (tenant_id);
CREATE INDEX IF NOT EXISTS idx_files_folder ON files (folder);

-- Activity Logs
CREATE TABLE IF NOT EXISTS activity_logs (
  id VARCHAR(64) PRIMARY KEY,
  tenant_id VARCHAR(64) NOT NULL,
  user_id VARCHAR(64),
  user_name VARCHAR(255),
  action VARCHAR(100) NOT NULL,
  description TEXT,
  metadata JSONB,
  created_at TIMESTAMPTZ DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_logs_tenant ON activity_logs (tenant_id);

-- Discount Rules
CREATE TABLE IF NOT EXISTS discount_rules (
  id VARCHAR(50) PRIMARY KEY,
  tenant_id VARCHAR(50) NOT NULL,
  name VARCHAR(100) NOT NULL,
  active BOOLEAN DEFAULT TRUE,
  priority INT DEFAULT 0,
  start_at TIMESTAMPTZ NULL,
  end_at TIMESTAMPTZ NULL,
  condition_type VARCHAR(30) DEFAULT 'NONE' CHECK (condition_type IN ('MIN_SUBTOTAL','MIN_QTY','CATEGORY','PRODUCT','TIME','DAY','MEMBER','NONE')),
  condition_value JSONB NULL,
  discount_type VARCHAR(20) DEFAULT 'PERCENTAGE' CHECK (discount_type IN ('PERCENTAGE','FIXED','SET_PRICE')),
  value DECIMAL(15,2) NOT NULL,
  allow_stack BOOLEAN DEFAULT TRUE,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_discount_rules_tenant_active ON discount_rules (tenant_id, active);

-- Discount Vouchers
CREATE TABLE IF NOT EXISTS discount_vouchers (
  id VARCHAR(50) PRIMARY KEY,
  tenant_id VARCHAR(50) NOT NULL,
  code VARCHAR(50) NOT NULL,
  active BOOLEAN DEFAULT TRUE,
  start_at TIMESTAMPTZ NULL,
  end_at TIMESTAMPTZ NULL,
  usage_limit INT NULL,
  used_count INT DEFAULT 0,
  min_transaction_amount DECIMAL(15,2) DEFAULT 0,
  discount_type VARCHAR(20) DEFAULT 'PERCENTAGE' CHECK (discount_type IN ('PERCENTAGE','FIXED','SET_PRICE')),
  value DECIMAL(15,2) NOT NULL,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW(),
  CONSTRAINT idx_tenant_code UNIQUE (tenant_id, code)
);

-- Transaction Discounts
CREATE TABLE IF NOT EXISTS transaction_discounts (
  id VARCHAR(50) PRIMARY KEY,
  transaction_id VARCHAR(50) NOT NULL,
  tenant_id VARCHAR(50) NOT NULL,
  discount_rule_id VARCHAR(50) NULL,
  voucher_id VARCHAR(50) NULL,
  name VARCHAR(100) NOT NULL,
  amount DECIMAL(15,2) NOT NULL,
  created_at TIMESTAMPTZ DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_tx_discounts_transaction ON transaction_discounts (transaction_id);
CREATE INDEX IF NOT EXISTS idx_tx_discounts_tenant ON transaction_discounts (tenant_id);

-- Seed default plans
INSERT INTO plans (id, name, price_idr, billing_interval, max_branches, max_products, max_users, transactions_per_month, feature_multi_branch, feature_advanced_reports, feature_excel_export, feature_api_access, feature_loyalty, is_active)
VALUES
  ('free', 'Free', 0, 'monthly', 1, 100, 3, 500, FALSE, FALSE, FALSE, FALSE, FALSE, TRUE),
  ('pro', 'Pro', 99000, 'monthly', 3, 1000, 10, 10000, TRUE, TRUE, TRUE, FALSE, FALSE, TRUE),
  ('business', 'Business', 249000, 'monthly', 10, 10000, 50, 100000, TRUE, TRUE, TRUE, TRUE, TRUE, TRUE)
ON CONFLICT (id) DO NOTHING;

-- ============================================
-- Bro-POS v2.5 Schema Upgrades (Idempotent)
-- ============================================

-- Products: Harga Pokok Penjualan (HPP / Cost Price)
ALTER TABLE products ADD COLUMN IF NOT EXISTS cost_price DECIMAL(15,2) NOT NULL DEFAULT 0;
CREATE INDEX IF NOT EXISTS idx_products_barcode ON products (tenant_id, barcode);
CREATE INDEX IF NOT EXISTS idx_products_sku ON products (tenant_id, sku);

-- Transaction Items: HPP snapshot & catatan per item
ALTER TABLE transaction_items ADD COLUMN IF NOT EXISTS cost_price DECIMAL(15,2) NOT NULL DEFAULT 0;
ALTER TABLE transaction_items ADD COLUMN IF NOT EXISTS notes TEXT;

-- Transactions: CRM customer, void/refund metadata, split payment details & idempotency
ALTER TABLE transactions ADD COLUMN IF NOT EXISTS customer_id VARCHAR(64);
ALTER TABLE transactions ADD COLUMN IF NOT EXISTS customer_name VARCHAR(255);
ALTER TABLE transactions ADD COLUMN IF NOT EXISTS void_reason TEXT;
ALTER TABLE transactions ADD COLUMN IF NOT EXISTS voided_by VARCHAR(64);
ALTER TABLE transactions ADD COLUMN IF NOT EXISTS voided_at TIMESTAMPTZ NULL;
ALTER TABLE transactions ADD COLUMN IF NOT EXISTS idempotency_key VARCHAR(100);
ALTER TABLE transactions ADD COLUMN IF NOT EXISTS payment_details JSONB;
CREATE UNIQUE INDEX IF NOT EXISTS idx_transactions_idempotency
  ON transactions (tenant_id, idempotency_key) WHERE idempotency_key IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_transactions_tenant_date_status
  ON transactions (tenant_id, date_key, status);

-- Attendance / Shifts: Reconcile kas laci (expected cash, selisih, catatan)
ALTER TABLE attendance ADD COLUMN IF NOT EXISTS expected_cash DECIMAL(15,2) DEFAULT 0;
ALTER TABLE attendance ADD COLUMN IF NOT EXISTS cash_difference DECIMAL(15,2) DEFAULT 0;
ALTER TABLE attendance ADD COLUMN IF NOT EXISTS notes TEXT;

-- Customers (CRM & Loyalty Points)
CREATE TABLE IF NOT EXISTS customers (
  id VARCHAR(64) PRIMARY KEY,
  tenant_id VARCHAR(64) NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  name VARCHAR(255) NOT NULL,
  phone VARCHAR(50),
  email VARCHAR(255),
  points INT NOT NULL DEFAULT 0,
  total_spent DECIMAL(15,2) NOT NULL DEFAULT 0,
  visit_count INT NOT NULL DEFAULT 0,
  notes TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_customers_tenant ON customers (tenant_id);
CREATE INDEX IF NOT EXISTS idx_customers_phone ON customers (tenant_id, phone);

-- Stock Movements (Kartu Stok & Audit Trail Inventori)
CREATE TABLE IF NOT EXISTS stock_movements (
  id VARCHAR(64) PRIMARY KEY,
  tenant_id VARCHAR(64) NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  product_id VARCHAR(64) NOT NULL REFERENCES products(id) ON DELETE CASCADE,
  product_name VARCHAR(255) NOT NULL,
  branch_id VARCHAR(64) NOT NULL DEFAULT 'main',
  type VARCHAR(30) NOT NULL CHECK (type IN ('sale','restock','void_return','adjustment','initial')),
  qty_delta INT NOT NULL,
  stock_before INT NOT NULL DEFAULT 0,
  stock_after INT NOT NULL DEFAULT 0,
  reference_id VARCHAR(100),
  note TEXT,
  user_id VARCHAR(64),
  user_name VARCHAR(255),
  created_at TIMESTAMPTZ DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_stock_movements_tenant_created
  ON stock_movements (tenant_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_stock_movements_product
  ON stock_movements (product_id, created_at DESC);
