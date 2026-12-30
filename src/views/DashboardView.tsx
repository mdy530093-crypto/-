import {
  ArrowRight,
  Calendar,
  HandCoins,
  Pencil,
  Plus,
  ReceiptText,
  Sparkles,
  Trash2,
  UserPlus,
  Wallet,
} from 'lucide-react';
import type {DailySummary, NavTab, Payment, Sale} from '../types';
import {
  formatBDT,
  formatEnDateBn,
  formatTimeBn,
  getBanglaDate,
  paymentMethodLabel,
  toBnDigits,
} from '../utils/bengali';

interface DashboardViewProps {
  todaySummary: DailySummary;
  totalReceivable: number;
  totalCustomers: number;
  dueCustomersCount: number;
  isDatabaseEmpty: boolean;
  onNewSale: () => void;
  onCollectDue: () => void;
  onAddCustomer: () => void;
  onEditSale: (sale: Sale) => void;
  onDeleteSale: (sale: Sale) => void;
  onEditPayment: (payment: Payment) => void;
  onDeletePayment: (payment: Payment) => void;
  onNavigate: (tab: NavTab) => void;
  onLoadDemo: () => void;
}

export function DashboardView({
  todaySummary,
  totalReceivable,
  totalCustomers,
  dueCustomersCount,
  isDatabaseEmpty,
  onNewSale,
  onCollectDue,
  onAddCustomer,
  onEditSale,
  onDeleteSale,
  onEditPayment,
  onDeletePayment,
  onNavigate,
  onLoadDemo,
}: DashboardViewProps) {
  const enDate = formatEnDateBn(todaySummary.date, true);
  const bnDate = getBanglaDate(todaySummary.date);

  return (
    <div className="space-y-6">
      {/* Hero Summary Row */}
      <section className="rounded-2xl bg-gradient-to-br from-blue-700 via-blue-700 to-blue-900 text-white p-5 sm:p-6 shadow-sm">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs sm:text-sm text-blue-100">
              <Calendar className="w-4 h-4 shrink-0" />
              <span>{enDate}</span>
              <span aria-hidden="true">·</span>
              <span>{bnDate}</span>
            </div>
            <p className="text-sm text-blue-100 pt-1">আজকের মোট বিক্রি</p>
            <h1 className="text-3xl sm:text-4xl font-bold tracking-tight font-money">
              {formatBDT(todaySummary.totalSales)}
            </h1>
            <p className="text-xs sm:text-sm text-blue-100/90 tabular-nums">
              আজকের মোট লেনদেন: {toBnDigits(todaySummary.totalTransactions)}টি ({toBnDigits(todaySummary.salesCount)}টি বিক্রি · {toBnDigits(todaySummary.paymentsCount)}টি বাকি আদায়)
            </p>
          </div>

          <div className="sm:text-right border-t sm:border-t-0 sm:border-l border-white/15 pt-3 sm:pt-0 sm:pl-6 shrink-0">
            <p className="text-xs text-blue-100">সকল কাস্টমারের কাছে মোট পাওনা</p>
            <p className="text-2xl sm:text-3xl font-bold text-white font-money mt-0.5">
              {formatBDT(totalReceivable)}
            </p>
            <button
              type="button"
              onClick={() => onNavigate('due')}
              className="mt-1.5 inline-flex items-center gap-1 text-xs font-medium text-blue-100 hover:text-white underline underline-offset-4"
            >
              {toBnDigits(dueCustomersCount)} জন বাকি কাস্টমার দেখুন
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        {/* Primary Quick Actions */}
        <div className="mt-5 grid grid-cols-3 gap-2.5 sm:gap-3">
          <button
            type="button"
            onClick={onNewSale}
            className="min-h-[48px] px-2 sm:px-4 rounded-xl bg-white text-blue-800 hover:bg-blue-50 font-semibold text-xs sm:text-sm flex items-center justify-center gap-1.5 sm:gap-2 transition-colors shadow-xs"
          >
            <Plus className="w-4 h-4 shrink-0" />
            <span className="truncate">নতুন বিক্রি</span>
          </button>
          <button
            type="button"
            onClick={onCollectDue}
            className="min-h-[48px] px-2 sm:px-4 rounded-xl bg-emerald-500 hover:bg-emerald-600 text-white font-semibold text-xs sm:text-sm flex items-center justify-center gap-1.5 sm:gap-2 transition-colors shadow-xs"
          >
            <HandCoins className="w-4 h-4 shrink-0" />
            <span className="truncate">টাকা জমা</span>
          </button>
          <button
            type="button"
            onClick={onAddCustomer}
            className="min-h-[48px] px-2 sm:px-4 rounded-xl bg-white/15 hover:bg-white/25 border border-white/20 text-white font-semibold text-xs sm:text-sm flex items-center justify-center gap-1.5 sm:gap-2 transition-colors"
          >
            <UserPlus className="w-4 h-4 shrink-0" />
            <span className="truncate">কাস্টমার</span>
          </button>
        </div>
      </section>

      {/* KPI Metrics Grid */}
      <section className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4">
          <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400">আজকে মোট নগদ পেয়েছি</p>
          <p className="mt-1.5 text-xl sm:text-2xl font-bold text-emerald-700 dark:text-emerald-400 font-money">
            {formatBDT(todaySummary.totalCashReceived)}
          </p>
          <p className="mt-1 text-[11px] sm:text-xs text-slate-500 dark:text-slate-400 tabular-nums">
            বিক্রির নগদ {formatBDT(todaySummary.totalCashFromSales)} + আদায় {formatBDT(todaySummary.totalDueCollected)}
          </p>
        </div>

        <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4">
          <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400">আজকের বাকি বিক্রি</p>
          <p className="mt-1.5 text-xl sm:text-2xl font-bold text-red-600 dark:text-red-400 font-money">
            {formatBDT(todaySummary.totalDueSales)}
          </p>
          <p className="mt-1 text-[11px] sm:text-xs text-slate-500 dark:text-slate-400">
            নতুন বিক্রিতে বকেয়া
          </p>
        </div>

        <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4">
          <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400">আজকের বাকি আদায়</p>
          <p className="mt-1.5 text-xl sm:text-2xl font-bold text-emerald-700 dark:text-emerald-400 font-money">
            {formatBDT(todaySummary.totalDueCollected)}
          </p>
          <p className="mt-1 text-[11px] sm:text-xs text-slate-500 dark:text-slate-400 tabular-nums">
            পুরোনো বাকি ({toBnDigits(todaySummary.paymentsCount)}টি জমা)
          </p>
        </div>

        <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4">
          <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400">মোট কাস্টমার</p>
          <p className="mt-1.5 text-xl sm:text-2xl font-bold text-slate-900 dark:text-slate-100 font-money">
            {toBnDigits(totalCustomers)} জন
          </p>
          <p className="mt-1 text-[11px] sm:text-xs text-slate-500 dark:text-slate-400 tabular-nums">
            বাকি আছে: {toBnDigits(dueCustomersCount)} জন
          </p>
        </div>
      </section>

      {/* Optional Empty State Onboarding Banner */}
      {isDatabaseEmpty && (
        <section className="rounded-2xl bg-blue-50 dark:bg-blue-950/35 border border-blue-200 dark:border-blue-900/70 p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-1">
            <h2 className="text-base font-semibold text-blue-950 dark:text-blue-100">
              আপনার ডিজিটাল হিসাব খাতা প্রস্তুত
            </h2>
            <p className="text-sm text-blue-800/85 dark:text-blue-200/85">
              সরাসরি নতুন বিক্রি বা কাস্টমার যোগ করে শুরু করুন, অথবা অ্যাপের সব ফিচার দেখতে নমুনা ডেটা লোড করুন।
            </p>
          </div>
          <button
            type="button"
            onClick={onLoadDemo}
            className="min-h-[44px] px-4 rounded-xl bg-blue-700 hover:bg-blue-800 text-white text-sm font-semibold inline-flex items-center justify-center gap-2 whitespace-nowrap shrink-0"
          >
            <Sparkles className="w-4 h-4" />
            নমুনা ডেটা দিয়ে দেখুন
          </button>
        </section>
      )}

      {/* Today's Sales & Collections Two-Column Split */}
      <div className="grid grid-cols-1 lg:grid-cols-5 gap-6 items-start">
        {/* Today's Sales */}
        <section className="lg:col-span-3 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <ReceiptText className="w-5 h-5 text-blue-700 dark:text-blue-400" />
              <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                আজকের বিক্রির তালিকা
              </h2>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('sales')}
              className="text-xs font-semibold text-blue-700 dark:text-blue-400 hover:underline whitespace-nowrap shrink-0"
            >
              সব বিক্রি দেখুন
            </button>
          </div>

          {todaySummary.sales.length === 0 ? (
            <div className="px-5 py-10 text-center">
              <p className="text-sm text-slate-500 dark:text-slate-400">
                আজকে এখনো কোনো বিক্রি যোগ করা হয়নি।
              </p>
              <button
                type="button"
                onClick={onNewSale}
                className="mt-4 min-h-[42px] px-4 rounded-xl bg-blue-700 hover:bg-blue-800 text-white text-sm font-medium inline-flex items-center gap-2"
              >
                <Plus className="w-4 h-4" />
                প্রথম বিক্রি যোগ করুন
              </button>
            </div>
          ) : (
            <ul className="divide-y divide-slate-100 dark:divide-slate-800">
              {todaySummary.sales.map((sale) => (
                <li
                  key={sale.id}
                  className="px-5 py-3.5 hover:bg-slate-50/70 dark:hover:bg-slate-800/40 transition-colors"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-semibold text-slate-900 dark:text-slate-100 truncate">
                        {sale.customerName}
                      </p>
                      <p className="text-xs text-slate-600 dark:text-slate-400 truncate mt-0.5">
                        {sale.description}
                      </p>
                      <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-slate-500 dark:text-slate-400">
                        <span>{formatTimeBn(sale.time)}</span>
                        <span aria-hidden="true">·</span>
                        <span className="text-emerald-700 dark:text-emerald-400 font-medium tabular-nums">
                          নগদ {formatBDT(sale.paidAmount)}
                        </span>
                        {sale.dueAmount > 0 && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="text-red-600 dark:text-red-400 font-medium tabular-nums">
                              বাকি {formatBDT(sale.dueAmount)}
                            </span>
                          </>
                        )}
                      </div>
                    </div>

                    <div className="text-right shrink-0">
                      <p className="text-base font-bold text-slate-900 dark:text-slate-100 font-money">
                        {formatBDT(sale.total)}
                      </p>
                      <div className="mt-1 flex items-center justify-end gap-1">
                        <button
                          type="button"
                          onClick={() => onEditSale(sale)}
                          aria-label="বিক্রি সম্পাদনা"
                          className="p-1.5 rounded-lg text-slate-400 hover:text-blue-700 hover:bg-blue-50 dark:hover:bg-slate-800"
                        >
                          <Pencil className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => onDeleteSale(sale)}
                          aria-label="বিক্রি মুছুন"
                          className="p-1.5 rounded-lg text-slate-400 hover:text-red-600 hover:bg-red-50 dark:hover:bg-slate-800"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>

        {/* Today's Due Collections */}
        <section className="lg:col-span-2 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <Wallet className="w-5 h-5 text-emerald-700 dark:text-emerald-400" />
              <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                আজকের বাকি আদায়
              </h2>
            </div>
            <button
              type="button"
              onClick={onCollectDue}
              className="text-xs font-semibold text-emerald-700 dark:text-emerald-400 hover:underline whitespace-nowrap shrink-0"
            >
              + জমা নিন
            </button>
          </div>

          {todaySummary.payments.length === 0 ? (
            <div className="px-5 py-10 text-center">
              <p className="text-sm text-slate-500 dark:text-slate-400">
                আজকে পুরোনো বাকি আদায়ের কোনো রেকর্ড নেই।
              </p>
            </div>
          ) : (
            <ul className="divide-y divide-slate-100 dark:divide-slate-800">
              {todaySummary.payments.map((pay) => (
                <li
                  key={pay.id}
                  className="px-5 py-3.5 hover:bg-slate-50/70 dark:hover:bg-slate-800/40 transition-colors"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-semibold text-slate-900 dark:text-slate-100 truncate">
                        {pay.customerName}
                      </p>
                      <div className="mt-0.5 flex flex-wrap items-center gap-x-2 text-[11px] text-slate-500 dark:text-slate-400">
                        <span>{paymentMethodLabel(pay.method)}</span>
                        <span aria-hidden="true">·</span>
                        <span>{formatTimeBn(pay.time)}</span>
                      </div>
                      {pay.note && (
                        <p className="text-xs text-slate-500 dark:text-slate-400 truncate mt-0.5">
                          {pay.note}
                        </p>
                      )}
                    </div>

                    <div className="text-right shrink-0">
                      <p className="text-base font-bold text-emerald-700 dark:text-emerald-400 font-money">
                        +{formatBDT(pay.amount)}
                      </p>
                      <div className="mt-1 flex items-center justify-end gap-1">
                        <button
                          type="button"
                          onClick={() => onEditPayment(pay)}
                          aria-label="জমা সম্পাদনা"
                          className="p-1.5 rounded-lg text-slate-400 hover:text-blue-700 hover:bg-blue-50 dark:hover:bg-slate-800"
                        >
                          <Pencil className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => onDeletePayment(pay)}
                          aria-label="জমা মুছুন"
                          className="p-1.5 rounded-lg text-slate-400 hover:text-red-600 hover:bg-red-50 dark:hover:bg-slate-800"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </div>
  );
}
