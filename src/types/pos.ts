export type TenantRole = "owner" | "admin" | "cashier";
// Backward compatibility — beberapa komponen masih memakai `UserRole`.
// Owner mewarisi semua kemampuan admin.
export type UserRole = TenantRole;

export type DateField = Date | string | null;

export type TenantStatus = "trial" | "active" | "suspended";

export type TenantSettings = {
  currency: "IDR";
  taxRate: number;
  timezone: string;
  receiptFooter: string;
  logoUrl?: string;
};

export type Tenant = {
  id: string;
  name: string;
  slug: string;
  ownerUid: string;
  status: TenantStatus;
  plan: "free" | "pro" | "business";
  branchCount: number;
  settings: TenantSettings;
  createdAt: DateField;
  updatedAt?: DateField;
};

export type Branch = {
  id: string;
  name: string;
  address?: string;
  phone?: string;
  isActive: boolean;
  createdAt: DateField;
};

export type Member = {
  id: string;
  uid: string;
  email: string;
  name: string;
  role: TenantRole;
  branchIds: string[];
  status: "active" | "disabled";
  joinedAt: DateField;
};

export type GlobalUser = {
  uid: string;
  email: string;
  name: string;
  defaultTenantId: string | null;
  tenantIds: string[];
  createdAt: DateField;
};

export type UserProfile = {
  id: string;
  name: string;
  email: string;
  role: TenantRole;
  createdAt: DateField;
};

export type ShiftStatus = "active" | "closed";

export type ShiftAttendance = {
  id: string;
  userId: string;
  userName: string;
  role: TenantRole;
  branchId: string;
  status: ShiftStatus;
  openingCash?: number;
  closingCash?: number;
  expectedCash?: number;
  cashDifference?: number;
  notes?: string;
  startedAt: DateField;
  endedAt?: DateField;
};

export type Category = {
  id: string;
  name: string;
  createdAt: DateField;
};

export type Product = {
  id: string;
  name: string;
  nameLower?: string;
  price: number;
  costPrice?: number;
  stock: number;
  categoryId: string;
  categoryName: string;
  imageUrl?: string;
  sku?: string;
  barcode?: string;
  isActive?: boolean;
  stockByBranch?: Record<string, number>;
  totalStock?: number;
  createdAt: DateField;
  updatedAt?: DateField;
};

export type ProductInput = {
  name: string;
  price: number;
  costPrice?: number;
  stock: number;
  categoryId: string;
  categoryName: string;
  imageUrl?: string;
  sku?: string;
  barcode?: string;
};

export type CartItem = {
  productId: string;
  name: string;
  price: number;
  costPrice?: number;
  qty: number;
  stock: number;
  subtotal: number;
  categoryId?: string;
  categoryName?: string;
  imageUrl?: string;
  notes?: string;
};

export type TransactionItem = {
  productId: string;
  name: string;
  price: number;
  costPrice?: number;
  qty: number;
  subtotal: number;
  notes?: string;
};

export type PaymentMethod = "cash" | "qris" | "debit";

export type TransactionStatus = "completed" | "voided" | "refunded";

export type PosTransaction = {
  id: string;
  invoiceCode: string;
  branchId: string;
  userId: string;
  userName: string;
  subtotal?: number;
  taxAmount?: number;
  discountAmount?: number;
  totalPrice: number;
  paidAmount: number;
  changeAmount: number;
  paymentMethod: PaymentMethod;
  paymentDetails?: Record<string, number> | null;
  status: TransactionStatus;
  customerId?: string | null;
  customerName?: string | null;
  voidReason?: string | null;
  voidedAt?: DateField;
  items: TransactionItem[];
  dateKey?: string;
  monthKey?: string;
  createdAt: DateField;
  updatedAt?: DateField;
};

export type TransactionUpdateInput = {
  paidAmount: number;
  paymentMethod: PaymentMethod;
};

export type CheckoutPayload = {
  cart: CartItem[];
  totalPrice: number;
  paidAmount: number;
  paymentMethod: PaymentMethod;
  paymentDetails?: Record<string, number>;
  userId: string;
  userName: string;
  branchId: string;
  voucherCode?: string;
  manualDiscount?: any;
  customerId?: string;
  customerName?: string;
  idempotencyKey?: string;
};

export type Customer = {
  id: string;
  name: string;
  phone?: string;
  email?: string;
  points: number;
  totalSpent: number;
  visitCount: number;
  notes?: string;
  createdAt: DateField;
  updatedAt?: DateField;
};

export type StockMovement = {
  id: string;
  productId: string;
  productName: string;
  branchId: string;
  type: "sale" | "restock" | "void_return" | "adjustment" | "initial";
  qtyDelta: number;
  stockBefore: number;
  stockAfter: number;
  referenceId?: string | null;
  note?: string | null;
  userId?: string | null;
  userName?: string | null;
  createdAt: DateField;
};

export type HeldOrder = {
  id: string;
  label: string;
  cart: CartItem[];
  voucherCode?: string;
  customerId?: string;
  customerName?: string;
  savedAt: string;
};

export type DashboardStats = {
  todayRevenue: number;
  todayProfit?: number;
  todayTransactions: number;
  averageTransaction: number;
  lowStockCount: number;
  rangeDays?: number;
  rangeRevenue?: number;
  rangeProfit?: number;
  rangeTransactions?: number;
  dailyTrend?: Array<{
    date: string;
    label: string;
    revenue: number;
    profit: number;
    transactions: number;
  }>;
  paymentBreakdown?: Array<{
    method: string;
    count: number;
    revenue: number;
  }>;
  lowStockItems?: Array<{
    id: string;
    name: string;
    stock: number;
    categoryName: string;
  }>;
  topProducts: Array<{
    name: string;
    qty: number;
    revenue: number;
    profit?: number;
  }>;
  recentTransactions: PosTransaction[];
};

export type SubscriptionStatus = "trial" | "active" | "past_due" | "cancelled" | "pending_approval";

export type Subscription = {
  tenantId: string;
  planId: string;
  status: SubscriptionStatus;
  trialEndsAt?: DateField;
  currentPeriodStart: DateField;
  currentPeriodEnd: DateField;
  paymentMethod?: "midtrans" | "xendit" | "manual";
  lastPaymentAt?: DateField;
  cancelledAt?: DateField;
};

export type Plan = {
  id: string;
  name: string;
  priceIDR: number;
  interval: "monthly" | "yearly";
  limits: {
    maxBranches: number;
    maxProducts: number;
    maxUsers: number;
    transactionsPerMonth: number;
  };
  features: {
    multiBranch: boolean;
    advancedReports: boolean;
    excelExport: boolean;
    apiAccess: boolean;
    loyalty: boolean;
  };
  isActive: boolean;
};

// Admin Types
export type AdminStats = {
  totalTenants: number;
  totalUsers: number;
  totalRevenue: number;
  activeSubscriptions: number;
  pendingRequests: number;
};

export type AdminTenant = {
  id: string;
  name: string;
  slug: string;
  ownerUid: string;
  ownerName: string;
  ownerEmail: string;
  status: TenantStatus;
  plan: string;
  memberCount: number;
  productCount: number;
  totalRevenue: number;
  createdAt: DateField;
};

export type AdminUser = {
  id: string;
  name: string;
  email: string;
  isSuperadmin: boolean;
  tenantCount: number;
  createdAt: DateField;
};

export type AdminPlan = {
  id: string;
  name: string;
  priceIdr: number;
  billingInterval: "monthly" | "yearly";
  maxBranches: number;
  maxProducts: number;
  maxUsers: number;
  transactionsPerMonth: number;
  featureMultiBranch: boolean;
  featureAdvancedReports: boolean;
  featureExcelExport: boolean;
  featureApiAccess: boolean;
  featureLoyalty: boolean;
  isActive: boolean;
  createdAt: DateField;
};

// Subscription Request Types
export type SubscriptionRequestStatus = "pending" | "approved" | "rejected" | "cancelled";

export type SubscriptionRequest = {
  id: string;
  tenantId: string;
  tenantName: string;
  requestedPlanId: string;
  requestedPlanName: string;
  currentPlanId: string;
  paymentMethod: string;
  paymentProofNote?: string;
  amountIdr: number;
  status: SubscriptionRequestStatus;
  adminNote?: string;
  approvedBy?: string;
  approvedAt?: DateField;
  rejectedAt?: DateField;
  createdAt: DateField;
};

