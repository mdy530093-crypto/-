import * as XLSX from 'xlsx';
import type {
  BackupPayload,
  CustomerSummary,
  Payment,
  Sale,
  ShopSettings,
} from '../types';
import {getTodayLocalDate, paymentMethodLabel} from './bengali';
import type {PeriodSummary} from './accounting';

function triggerDownload(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function exportBackupJson(params: {
  customers: CustomerSummary[] | {id: string; name: string; phone: string; address?: string; openingDue: number; note?: string; createdAt: string; updatedAt: string}[];
  sales: Sale[];
  payments: Payment[];
  settings: ShopSettings;
  adminConfig?: import('../types').AdminConfig;
  auditLogs?: import('../types').AuditLogEntry[];
}) {
  const cleanCustomers = params.customers.map((c) => ({
    id: c.id,
    name: c.name,
    phone: c.phone,
    address: c.address ?? '',
    openingDue: c.openingDue,
    note: c.note ?? '',
    createdAt: c.createdAt,
    updatedAt: c.updatedAt,
  }));

  const payload: BackupPayload = {
    app: 'dokan-hisab',
    version: 2,
    exportedAt: new Date().toISOString(),
    data: {
      customers: cleanCustomers,
      sales: params.sales,
      payments: params.payments,
      settings: params.settings,
      ...(params.adminConfig ? {adminConfig: params.adminConfig} : {}),
      ...(params.auditLogs ? {auditLogs: params.auditLogs} : {}),
    },
  };

  const blob = new Blob([JSON.stringify(payload, null, 2)], {
    type: 'application/json;charset=utf-8',
  });
  triggerDownload(blob, `dokan-hisab-backup-${getTodayLocalDate()}.json`);
}

export function exportReportExcel(params: {
  title: string;
  shopName: string;
  period: PeriodSummary;
  dueCustomers: CustomerSummary[];
}) {
  const wb = XLSX.utils.book_new();

  // Sheet 1: Summary
  const summaryRows = [
    ['দোকান', params.shopName],
    ['রিপোর্টের ধরন', params.title],
    ['সময়কাল', `${params.period.start} থেকে ${params.period.end}`],
    ['মোট বিক্রি (৳)', params.period.totalSales],
    ['বিক্রিতে নগদ প্রাপ্তি (৳)', params.period.totalCashFromSales],
    ['নতুন বাকি বিক্রি (৳)', params.period.totalDueSales],
    ['পুরোনো বাকি আদায় (৳)', params.period.totalDueCollected],
    ['মোট নগদ আদায় (বিক্রি নগদ + বাকি আদায়) (৳)', params.period.totalCashReceived],
    ['মোট বিক্রির সংখ্যা', params.period.salesCount],
    ['মোট জমা লেনদেন সংখ্যা', params.period.paymentsCount],
  ];
  const wsSummary = XLSX.utils.aoa_to_sheet(summaryRows);
  wsSummary['!cols'] = [{wch: 42}, {wch: 24}];
  XLSX.utils.book_append_sheet(wb, wsSummary, 'সারাংশ');

  // Sheet 2: Sales
  const salesRows = params.period.sales.map((s) => ({
    তারিখ: s.date,
    সময়: s.time,
    কাস্টমার: s.customerName,
    বিবরণ: s.description,
    'মোট (৳)': s.total,
    'নগদ (৳)': s.paidAmount,
    'বাকি (৳)': s.dueAmount,
    নোট: s.note ?? '',
  }));
  const wsSales = XLSX.utils.json_to_sheet(
    salesRows.length > 0
      ? salesRows
      : [{তারিখ: '', সময়: '', কাস্টমার: 'কোনো বিক্রি নেই', বিবরণ: '', 'মোট (৳)': 0, 'নগদ (৳)': 0, 'বাকি (৳)': 0, নোট: ''}],
  );
  wsSales['!cols'] = [{wch: 12}, {wch: 8}, {wch: 22}, {wch: 28}, {wch: 12}, {wch: 12}, {wch: 12}, {wch: 20}];
  XLSX.utils.book_append_sheet(wb, wsSales, 'বিক্রির তালিকা');

  // Sheet 3: Payments
  const paymentRows = params.period.payments.map((p) => ({
    তারিখ: p.date,
    সময়: p.time,
    কাস্টমার: p.customerName,
    'জমা (৳)': p.amount,
    পদ্ধতি: paymentMethodLabel(p.method),
    নোট: p.note ?? '',
  }));
  const wsPayments = XLSX.utils.json_to_sheet(
    paymentRows.length > 0
      ? paymentRows
      : [{তারিখ: '', সময়: '', কাস্টমার: 'কোনো বাকি আদায় নেই', 'জমা (৳)': 0, পদ্ধতি: '', নোট: ''}],
  );
  wsPayments['!cols'] = [{wch: 12}, {wch: 8}, {wch: 22}, {wch: 12}, {wch: 14}, {wch: 24}];
  XLSX.utils.book_append_sheet(wb, wsPayments, 'বাকি আদায়');

  // Sheet 4: Current Due List
  const dueRows = params.dueCustomers.map((c) => ({
    কাস্টমার: c.name,
    মোবাইল: c.phone,
    ঠিকানা: c.address ?? '',
    'মোট কেনাকাটা (৳)': c.totalPurchases,
    'মোট জমা (৳)': c.totalPaid,
    'বর্তমান বাকি (৳)': c.currentDue,
    'সর্বশেষ লেনদেন': c.lastTransactionDate,
  }));
  const wsDue = XLSX.utils.json_to_sheet(
    dueRows.length > 0
      ? dueRows
      : [{কাস্টমার: 'কোনো বাকি নেই', মোবাইল: '', ঠিকানা: '', 'মোট কেনাকাটা (৳)': 0, 'মোট জমা (৳)': 0, 'বর্তমান বাকি (৳)': 0, 'সর্বশেষ লেনদেন': ''}],
  );
  wsDue['!cols'] = [{wch: 22}, {wch: 16}, {wch: 22}, {wch: 16}, {wch: 14}, {wch: 16}, {wch: 14}];
  XLSX.utils.book_append_sheet(wb, wsDue, 'বাকি তালিকা');

  const safeTitle = params.title.replace(/[^\w\u0980-\u09FF-]+/g, '-');
  XLSX.writeFile(wb, `dokan-hisab-${safeTitle}-${getTodayLocalDate()}.xlsx`);
}
