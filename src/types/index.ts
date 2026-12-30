export type NavTab = 'home' | 'customers' | 'sales' | 'due' | 'reports';

export type PaymentMethod = 'cash' | 'bkash' | 'other';

export interface Customer {
  id: string;
  name: string;
  phone: string;
  address?: string;
  openingDue: number;
  note?: string;
  createdAt: string; // ISO string
  updatedAt: string;
}

export interface Sale {
  id: string;
  idempotencyKey: string;
  customerId: string | null; // null = walk-in cash customer (সাধারণ নগদ কাস্টমার)
  customerName: string; // snapshot for display/history
  description: string;
  date: string; // YYYY-MM-DD (local date)
  time: string; // HH:mm
  total: number;
  paidAmount: number;
  dueAmount: number; // total - paidAmount (>= 0)
  note?: string;
  createdAt: string;
  updatedAt: string;
}

export interface Payment {
  id: string;
  idempotencyKey: string;
  customerId: string;
  customerName: string;
  amount: number;
  date: string; // YYYY-MM-DD (local date)
  time: string; // HH:mm
  method: PaymentMethod;
  note?: string;
  createdAt: string;
  updatedAt: string;
}

export interface ShopSettings {
  shopName: string;
  ownerName: string;
  phone: string;
  address: string;
  footerNote: string;
  logoDataUrl: string; // empty string = default emblem
  darkMode: boolean;
  autoBackupEnabled: boolean;
  lastBackupAt?: string;
}

export interface CustomerSummary extends Customer {
  totalSalesCount: number;
  totalSalesAmount: number; // sales only (excluding openingDue)
  totalPurchases: number; // openingDue + totalSalesAmount
  totalPaidOnSales: number;
  totalDueCollected: number; // separate old-due payments
  totalPaid: number; // totalPaidOnSales + totalDueCollected
  currentDue: number; // Math.max(0, totalPurchases - totalPaid)
  lastTransactionDate: string; // YYYY-MM-DD or ''
  lastTransactionTime: string;
}

export type LedgerEntryType = 'opening' | 'sale' | 'payment';

export interface CustomerLedgerEntry {
  id: string;
  type: LedgerEntryType;
  date: string;
  time: string;
  createdAt: string;
  title: string;
  subtitle?: string;
  debit: number; // বাকি বেড়েছে (sale total / opening due)
  credit: number; // টাকা জমা (paid at sale / payment)
  runningDue: number;
  method?: PaymentMethod;
  sale?: Sale;
  payment?: Payment;
}

export interface DailySummary {
  date: string;
  totalSales: number;
  totalCashFromSales: number; // paid at time of sale
  totalDueSales: number; // new credit given today
  totalDueCollected: number; // old due collected today (NOT counted as new sale!)
  totalCashReceived: number; // totalCashFromSales + totalDueCollected
  salesCount: number;
  paymentsCount: number;
  totalTransactions: number;
  sales: Sale[];
  payments: Payment[];
}

export type ReportPreset = 'today' | 'yesterday' | 'month' | 'single' | 'range' | 'all';

export interface AdminFeatures {
  allowSalesEntry: boolean;
  allowDueCollection: boolean;
  allowCustomerEdit: boolean;
  allowDeleteTransactions: boolean;
  allowExports: boolean;
  allowShopSettingsEdit: boolean;
}

export interface AdminLimits {
  maxSingleSaleAmount: number; // 0 = unlimited
  maxCustomerDueLimit: number; // 0 = unlimited
}

export interface AdminConfig {
  appLocked: boolean;
  lockMessage: string;
  announcementEnabled: boolean;
  announcement: string;
  features: AdminFeatures;
  limits: AdminLimits;
  pinHash: string;
  pinSalt: string;
  updatedAt: string;
}

export type AuditLogCategory = 'control' | 'customer' | 'sale' | 'payment' | 'branding' | 'security' | 'system';

export interface AuditLogEntry {
  id: string;
  timestamp: string; // ISO string
  category: AuditLogCategory;
  action: string;
  details: string;
}

export interface BackupPayload {
  app: 'dokan-hisab';
  version: number;
  exportedAt: string;
  data: {
    customers: Customer[];
    sales: Sale[];
    payments: Payment[];
    settings: ShopSettings;
    adminConfig?: AdminConfig;
    auditLogs?: AuditLogEntry[];
  };
}

export interface ToastMessage {
  id: string;
  text: string;
  tone: 'success' | 'error' | 'info';
}

export const PAYMENT_METHOD_LABELS: Record<PaymentMethod, string> = {
  cash: 'নগদ',
  bkash: 'বিকাশ',
  other: 'অন্যান্য',
};

export const WALK_IN_LABEL = 'নগদ কাস্টমার';
