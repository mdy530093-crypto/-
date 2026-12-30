import type {
  Customer,
  CustomerLedgerEntry,
  CustomerSummary,
  DailySummary,
  Payment,
  ReportPreset,
  Sale,
} from '../types';
import {
  getMonthStartDate,
  getTodayLocalDate,
  roundMoney,
  shiftDate,
  toBnDigits,
} from './bengali';

/**
 * Computes each customer's exact balance strictly following:
 * বর্তমান বাকি = (প্রাথমিক বাকি + মোট বিক্রি) - (বিক্রিতে নগদ জমা + পুরোনো বাকি আদায়)
 * Never allows negative due.
 */
export function computeCustomerSummaries(
  customers: Customer[],
  sales: Sale[],
  payments: Payment[],
): CustomerSummary[] {
  const salesByCustomer = new Map<string, Sale[]>();
  const paymentsByCustomer = new Map<string, Payment[]>();

  for (const s of sales) {
    if (!s.customerId) continue;
    const list = salesByCustomer.get(s.customerId) ?? [];
    list.push(s);
    salesByCustomer.set(s.customerId, list);
  }

  for (const p of payments) {
    const list = paymentsByCustomer.get(p.customerId) ?? [];
    list.push(p);
    paymentsByCustomer.set(p.customerId, list);
  }

  return customers.map((customer) => {
    const cSales = salesByCustomer.get(customer.id) ?? [];
    const cPayments = paymentsByCustomer.get(customer.id) ?? [];

    const totalSalesAmount = roundMoney(cSales.reduce((acc, s) => acc + s.total, 0));
    const totalPaidOnSales = roundMoney(cSales.reduce((acc, s) => acc + s.paidAmount, 0));
    const totalDueCollected = roundMoney(cPayments.reduce((acc, p) => acc + p.amount, 0));

    const openingDue = roundMoney(Math.max(0, customer.openingDue || 0));
    const totalPurchases = roundMoney(openingDue + totalSalesAmount);
    const totalPaid = roundMoney(totalPaidOnSales + totalDueCollected);
    const currentDue = Math.max(0, roundMoney(totalPurchases - totalPaid));

    let lastDate = '';
    let lastTime = '';
    let lastStamp = '';

    for (const s of cSales) {
      const stamp = `${s.date}T${s.time || '00:00'}_${s.createdAt}`;
      if (stamp > lastStamp) {
        lastStamp = stamp;
        lastDate = s.date;
        lastTime = s.time || '';
      }
    }
    for (const p of cPayments) {
      const stamp = `${p.date}T${p.time || '00:00'}_${p.createdAt}`;
      if (stamp > lastStamp) {
        lastStamp = stamp;
        lastDate = p.date;
        lastTime = p.time || '';
      }
    }
    if (!lastDate && openingDue > 0) {
      lastDate = customer.createdAt.slice(0, 10);
    }

    return {
      ...customer,
      openingDue,
      totalSalesCount: cSales.length,
      totalSalesAmount,
      totalPurchases,
      totalPaidOnSales,
      totalDueCollected,
      totalPaid,
      currentDue,
      lastTransactionDate: lastDate,
      lastTransactionTime: lastTime,
    };
  });
}

/**
 * Full chronological transaction ledger for a customer profile with running due balance.
 */
export function buildCustomerLedger(
  customer: Customer,
  sales: Sale[],
  payments: Payment[],
): CustomerLedgerEntry[] {
  const entries: CustomerLedgerEntry[] = [];

  if (customer.openingDue > 0) {
    entries.push({
      id: `opening_${customer.id}`,
      type: 'opening',
      date: customer.createdAt.slice(0, 10),
      time: '00:00',
      createdAt: customer.createdAt,
      title: 'প্রাথমিক বাকি (পূর্বের হিসাব)',
      debit: roundMoney(customer.openingDue),
      credit: 0,
      runningDue: 0,
    });
  }

  for (const s of sales) {
    if (s.customerId !== customer.id) continue;
    entries.push({
      id: s.id,
      type: 'sale',
      date: s.date,
      time: s.time || '00:00',
      createdAt: s.createdAt,
      title: s.description || 'পণ্য বিক্রি',
      subtitle: s.note,
      debit: roundMoney(s.total),
      credit: roundMoney(s.paidAmount),
      runningDue: 0,
      sale: s,
    });
  }

  for (const p of payments) {
    if (p.customerId !== customer.id) continue;
    entries.push({
      id: p.id,
      type: 'payment',
      date: p.date,
      time: p.time || '00:00',
      createdAt: p.createdAt,
      title: 'বাকি আদায় / টাকা জমা',
      subtitle: p.note,
      debit: 0,
      credit: roundMoney(p.amount),
      runningDue: 0,
      method: p.method,
      payment: p,
    });
  }

  // Sort chronologically to compute running balance
  entries.sort((a, b) => {
    if (a.type === 'opening' && b.type !== 'opening') return -1;
    if (b.type === 'opening' && a.type !== 'opening') return 1;
    const keyA = `${a.date} ${a.time} ${a.createdAt}`;
    const keyB = `${b.date} ${b.time} ${b.createdAt}`;
    return keyA.localeCompare(keyB);
  });

  let balance = 0;
  for (const e of entries) {
    balance = Math.max(0, roundMoney(balance + e.debit - e.credit));
    e.runningDue = balance;
  }

  // Return newest first for convenient viewing
  return entries.reverse();
}

/**
 * Computes exact summary for a single date.
 * Strictly separates NEW sales cash/due from OLD due collection!
 */
export function computeDailySummary(
  date: string,
  sales: Sale[],
  payments: Payment[],
): DailySummary {
  const daySales = sales
    .filter((s) => s.date === date)
    .sort((a, b) => `${b.time}_${b.createdAt}`.localeCompare(`${a.time}_${a.createdAt}`));
  const dayPayments = payments
    .filter((p) => p.date === date)
    .sort((a, b) => `${b.time}_${b.createdAt}`.localeCompare(`${a.time}_${a.createdAt}`));

  const totalSales = roundMoney(daySales.reduce((acc, s) => acc + s.total, 0));
  const totalCashFromSales = roundMoney(daySales.reduce((acc, s) => acc + s.paidAmount, 0));
  const totalDueSales = roundMoney(daySales.reduce((acc, s) => acc + s.dueAmount, 0));
  const totalDueCollected = roundMoney(dayPayments.reduce((acc, p) => acc + p.amount, 0));
  const totalCashReceived = roundMoney(totalCashFromSales + totalDueCollected);

  return {
    date,
    totalSales,
    totalCashFromSales,
    totalDueSales,
    totalDueCollected,
    totalCashReceived,
    salesCount: daySales.length,
    paymentsCount: dayPayments.length,
    totalTransactions: daySales.length + dayPayments.length,
    sales: daySales,
    payments: dayPayments,
  };
}

export function resolveReportRange(
  preset: ReportPreset,
  singleDate: string,
  rangeStart: string,
  rangeEnd: string,
): {start: string; end: string; label: string} {
  const today = getTodayLocalDate();
  switch (preset) {
    case 'today':
      return {start: today, end: today, label: 'আজকের রিপোর্ট'};
    case 'yesterday': {
      const y = shiftDate(today, -1);
      return {start: y, end: y, label: 'গতকালের রিপোর্ট'};
    }
    case 'month':
      return {start: getMonthStartDate(today), end: today, label: 'চলতি মাসের রিপোর্ট'};
    case 'single':
      return {start: singleDate || today, end: singleDate || today, label: 'নির্দিষ্ট তারিখের রিপোর্ট'};
    case 'range': {
      const s = rangeStart || today;
      const e = rangeEnd || today;
      return s <= e
        ? {start: s, end: e, label: 'নির্বাচিত সময়ের রিপোর্ট'}
        : {start: e, end: s, label: 'নির্বাচিত সময়ের রিপোর্ট'};
    }
    case 'all':
      return {start: '1970-01-01', end: '2999-12-31', label: 'সর্বমোট হিসাব রিপোর্ট'};
  }
}

export interface PeriodSummary {
  start: string;
  end: string;
  totalSales: number;
  totalCashFromSales: number;
  totalDueSales: number;
  totalDueCollected: number;
  totalCashReceived: number;
  salesCount: number;
  paymentsCount: number;
  sales: Sale[];
  payments: Payment[];
}

export function computePeriodSummary(
  start: string,
  end: string,
  sales: Sale[],
  payments: Payment[],
): PeriodSummary {
  const pSales = sales
    .filter((s) => s.date >= start && s.date <= end)
    .sort((a, b) => `${b.date}_${b.time}_${b.createdAt}`.localeCompare(`${a.date}_${a.time}_${a.createdAt}`));
  const pPayments = payments
    .filter((p) => p.date >= start && p.date <= end)
    .sort((a, b) => `${b.date}_${b.time}_${b.createdAt}`.localeCompare(`${a.date}_${a.time}_${a.createdAt}`));

  const totalSales = roundMoney(pSales.reduce((acc, s) => acc + s.total, 0));
  const totalCashFromSales = roundMoney(pSales.reduce((acc, s) => acc + s.paidAmount, 0));
  const totalDueSales = roundMoney(pSales.reduce((acc, s) => acc + s.dueAmount, 0));
  const totalDueCollected = roundMoney(pPayments.reduce((acc, p) => acc + p.amount, 0));
  const totalCashReceived = roundMoney(totalCashFromSales + totalDueCollected);

  return {
    start,
    end,
    totalSales,
    totalCashFromSales,
    totalDueSales,
    totalDueCollected,
    totalCashReceived,
    salesCount: pSales.length,
    paymentsCount: pPayments.length,
    sales: pSales,
    payments: pPayments,
  };
}

export interface DailyChartPoint {
  date: string;
  label: string;
  নগদ_বিক্রি: number;
  বাকি_বিক্রি: number;
  বাকি_আদায়: number;
  মোট_বিক্রি: number;
}

export function buildDailyChartSeries(
  sales: Sale[],
  payments: Payment[],
  days = 7,
  endDate: string = getTodayLocalDate(),
): DailyChartPoint[] {
  const points: DailyChartPoint[] = [];
  for (let i = days - 1; i >= 0; i -= 1) {
    const d = shiftDate(endDate, -i);
    const summary = computeDailySummary(d, sales, payments);
    const [, mm, dd] = d.split('-');
    points.push({
      date: d,
      label: `${toBnDigits(Number(dd))}/${toBnDigits(Number(mm))}`,
      নগদ_বিক্রি: summary.totalCashFromSales,
      বাকি_বিক্রি: summary.totalDueSales,
      বাকি_আদায়: summary.totalDueCollected,
      মোট_বিক্রি: summary.totalSales,
    });
  }
  return points;
}
