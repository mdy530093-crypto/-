import {useMemo, useState} from 'react';
import {HandCoins, Pencil, Plus, Search, Trash2} from 'lucide-react';
import type {Payment, Sale} from '../types';
import {
  formatBDT,
  formatEnDateBn,
  formatTimeBn,
  getTodayLocalDate,
  paymentMethodLabel,
  toBnDigits,
} from '../utils/bengali';

interface SalesViewProps {
  sales: Sale[];
  payments: Payment[];
  onNewSale: () => void;
  onCollectDue: () => void;
  onEditSale: (sale: Sale) => void;
  onDeleteSale: (sale: Sale) => void;
  onEditPayment: (payment: Payment) => void;
  onDeletePayment: (payment: Payment) => void;
}

type TabMode = 'sales' | 'payments';
type DateMode = 'all' | 'today' | 'custom';

export function SalesView({
  sales,
  payments,
  onNewSale,
  onCollectDue,
  onEditSale,
  onDeleteSale,
  onEditPayment,
  onDeletePayment,
}: SalesViewProps) {
  const [tab, setTab] = useState<TabMode>('sales');
  const [dateMode, setDateMode] = useState<DateMode>('all');
  const [customDate, setCustomDate] = useState(getTodayLocalDate());
  const [search, setSearch] = useState('');

  const today = getTodayLocalDate();

  const filteredSales = useMemo(() => {
    const q = search.trim().toLowerCase();
    return sales
      .filter((s) => {
        if (dateMode === 'today' && s.date !== today) return false;
        if (dateMode === 'custom' && s.date !== customDate) return false;
        if (!q) return true;
        return (
          s.customerName.toLowerCase().includes(q) ||
          s.description.toLowerCase().includes(q) ||
          (s.note ?? '').toLowerCase().includes(q)
        );
      })
      .sort((a, b) => `${b.date}_${b.time}_${b.createdAt}`.localeCompare(`${a.date}_${a.time}_${a.createdAt}`));
  }, [sales, dateMode, customDate, today, search]);

  const filteredPayments = useMemo(() => {
    const q = search.trim().toLowerCase();
    return payments
      .filter((p) => {
        if (dateMode === 'today' && p.date !== today) return false;
        if (dateMode === 'custom' && p.date !== customDate) return false;
        if (!q) return true;
        return (
          p.customerName.toLowerCase().includes(q) ||
          (p.note ?? '').toLowerCase().includes(q)
        );
      })
      .sort((a, b) => `${b.date}_${b.time}_${b.createdAt}`.localeCompare(`${a.date}_${a.time}_${a.createdAt}`));
  }, [payments, dateMode, customDate, today, search]);

  const salesTotals = useMemo(
    () =>
      filteredSales.reduce(
        (acc, s) => ({
          total: acc.total + s.total,
          paid: acc.paid + s.paidAmount,
          due: acc.due + s.dueAmount,
        }),
        {total: 0, paid: 0, due: 0},
      ),
    [filteredSales],
  );

  const paymentsTotal = useMemo(
    () => filteredPayments.reduce((acc, p) => acc + p.amount, 0),
    [filteredPayments],
  );

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold text-slate-900 dark:text-slate-100">
            বিক্রি ও টাকা জমা
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            নতুন বিক্রি এবং পুরোনো বাকি আদায় আলাদাভাবে সংরক্ষিত থাকে।
          </p>
        </div>
        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={onNewSale}
            className="flex-1 sm:flex-none min-h-[46px] px-4 rounded-xl bg-blue-700 hover:bg-blue-800 text-white text-sm font-semibold inline-flex items-center justify-center gap-1.5 whitespace-nowrap"
          >
            <Plus className="w-4 h-4" />
            নতুন বিক্রি
          </button>
          <button
            type="button"
            onClick={onCollectDue}
            className="flex-1 sm:flex-none min-h-[46px] px-4 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-semibold inline-flex items-center justify-center gap-1.5 whitespace-nowrap"
          >
            <HandCoins className="w-4 h-4" />
            টাকা জমা
          </button>
        </div>
      </div>

      {/* Mode Switch + Date Filters */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="grid grid-cols-2 p-1 rounded-xl bg-slate-200/70 dark:bg-slate-800 lg:w-72">
          <button
            type="button"
            onClick={() => setTab('sales')}
            className={`min-h-[40px] px-3 rounded-lg text-sm font-semibold transition-colors whitespace-nowrap ${
              tab === 'sales'
                ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
                : 'text-slate-600 dark:text-slate-400'
            }`}
          >
            বিক্রি ({toBnDigits(sales.length)})
          </button>
          <button
            type="button"
            onClick={() => setTab('payments')}
            className={`min-h-[40px] px-3 rounded-lg text-sm font-semibold transition-colors whitespace-nowrap ${
              tab === 'payments'
                ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
                : 'text-slate-600 dark:text-slate-400'
            }`}
          >
            বাকি আদায় ({toBnDigits(payments.length)})
          </button>
        </div>

        <div className="flex flex-col sm:flex-row gap-2.5 flex-1 lg:max-w-xl">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="কাস্টমার বা বিবরণ খুঁজুন..."
              className="w-full min-h-[44px] pl-10 pr-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-600"
            />
          </div>
          <select
            value={dateMode}
            onChange={(e) => setDateMode(e.target.value as DateMode)}
            className="min-h-[44px] px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-600"
          >
            <option value="all">সব তারিখ</option>
            <option value="today">শুধু আজ</option>
            <option value="custom">নির্দিষ্ট তারিখ</option>
          </select>
          {dateMode === 'custom' && (
            <input
              type="date"
              value={customDate}
              onChange={(e) => setCustomDate(e.target.value)}
              className="min-h-[44px] px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-600"
            />
          )}
        </div>
      </div>

      {/* Summary Bar */}
      {tab === 'sales' ? (
        <div className="grid grid-cols-3 gap-3">
          <div className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-3.5">
            <p className="text-xs text-slate-500 dark:text-slate-400">মোট বিক্রি</p>
            <p className="mt-0.5 text-base sm:text-xl font-bold text-slate-900 dark:text-slate-100 font-money">
              {formatBDT(salesTotals.total)}
            </p>
          </div>
          <div className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-3.5">
            <p className="text-xs text-slate-500 dark:text-slate-400">নগদ পেয়েছি</p>
            <p className="mt-0.5 text-base sm:text-xl font-bold text-emerald-700 dark:text-emerald-400 font-money">
              {formatBDT(salesTotals.paid)}
            </p>
          </div>
          <div className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-3.5">
            <p className="text-xs text-slate-500 dark:text-slate-400">বাকি বিক্রি</p>
            <p className="mt-0.5 text-base sm:text-xl font-bold text-red-600 dark:text-red-400 font-money">
              {formatBDT(salesTotals.due)}
            </p>
          </div>
        </div>
      ) : (
        <div className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4 flex items-center justify-between">
          <div>
            <p className="text-xs text-slate-500 dark:text-slate-400">মোট পুরোনো বাকি আদায়</p>
            <p className="text-xs text-slate-400 dark:text-slate-500">
              এই টাকা নতুন বিক্রি হিসেবে গণনা হয় না।
            </p>
          </div>
          <p className="text-2xl font-bold text-emerald-700 dark:text-emerald-400 font-money">
            {formatBDT(paymentsTotal)}
          </p>
        </div>
      )}

      {/* Records List */}
      <section className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 overflow-hidden">
        {tab === 'sales' ? (
          filteredSales.length === 0 ? (
            <div className="px-5 py-12 text-center">
              <p className="text-sm text-slate-500 dark:text-slate-400">
                কোনো বিক্রির রেকর্ড পাওয়া যায়নি।
              </p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="bg-slate-50 dark:bg-slate-800/60 text-xs text-slate-500 dark:text-slate-400 border-b border-slate-100 dark:border-slate-800">
                  <tr>
                    <th className="text-left font-medium px-4 py-3">কাস্টমার ও বিবরণ</th>
                    <th className="text-left font-medium px-4 py-3 hidden md:table-cell">তারিখ ও সময়</th>
                    <th className="text-right font-medium px-4 py-3">মোট</th>
                    <th className="text-right font-medium px-4 py-3 hidden sm:table-cell">নগদ</th>
                    <th className="text-right font-medium px-4 py-3 hidden sm:table-cell">বাকি</th>
                    <th className="text-right font-medium px-4 py-3">অ্যাকশন</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {filteredSales.map((s) => (
                    <tr key={s.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                      <td className="px-4 py-3.5">
                        <p className="font-semibold text-slate-900 dark:text-slate-100">
                          {s.customerName}
                        </p>
                        <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                          {s.description}
                        </p>
                        <p className="text-[11px] text-slate-400 mt-0.5 md:hidden">
                          {formatEnDateBn(s.date)} · {formatTimeBn(s.time)}
                        </p>
                        <div className="sm:hidden mt-1 flex items-center gap-2 text-xs">
                          <span className="text-emerald-700 dark:text-emerald-400 tabular-nums">
                            নগদ {formatBDT(s.paidAmount)}
                          </span>
                          {s.dueAmount > 0 && (
                            <span className="text-red-600 dark:text-red-400 tabular-nums">
                              বাকি {formatBDT(s.dueAmount)}
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="px-4 py-3.5 hidden md:table-cell text-xs text-slate-600 dark:text-slate-300 whitespace-nowrap">
                        <p>{formatEnDateBn(s.date)}</p>
                        <p className="text-slate-400">{formatTimeBn(s.time)}</p>
                      </td>
                      <td className="px-4 py-3.5 text-right font-bold text-slate-900 dark:text-slate-100 font-money whitespace-nowrap">
                        {formatBDT(s.total)}
                      </td>
                      <td className="px-4 py-3.5 text-right font-semibold text-emerald-700 dark:text-emerald-400 font-money hidden sm:table-cell whitespace-nowrap">
                        {formatBDT(s.paidAmount)}
                      </td>
                      <td className="px-4 py-3.5 text-right font-semibold font-money hidden sm:table-cell whitespace-nowrap">
                        <span
                          className={
                            s.dueAmount > 0
                              ? 'text-red-600 dark:text-red-400'
                              : 'text-slate-400 dark:text-slate-500'
                          }
                        >
                          {formatBDT(s.dueAmount)}
                        </span>
                      </td>
                      <td className="px-4 py-3.5 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => onEditSale(s)}
                            aria-label="সম্পাদনা"
                            className="min-w-[36px] min-h-[36px] flex items-center justify-center rounded-lg text-slate-500 hover:text-blue-700 hover:bg-blue-50 dark:hover:bg-slate-800"
                          >
                            <Pencil className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => onDeleteSale(s)}
                            aria-label="মুছুন"
                            className="min-w-[36px] min-h-[36px] flex items-center justify-center rounded-lg text-slate-500 hover:text-red-600 hover:bg-red-50 dark:hover:bg-slate-800"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )
        ) : filteredPayments.length === 0 ? (
          <div className="px-5 py-12 text-center">
            <p className="text-sm text-slate-500 dark:text-slate-400">
              কোনো বাকি আদায়ের রেকর্ড পাওয়া যায়নি।
            </p>
          </div>
        ) : (
          <ul className="divide-y divide-slate-100 dark:divide-slate-800">
            {filteredPayments.map((p) => (
              <li
                key={p.id}
                className="px-4 sm:px-5 py-3.5 hover:bg-slate-50/70 dark:hover:bg-slate-800/40 flex items-center justify-between gap-3"
              >
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-semibold text-slate-900 dark:text-slate-100 truncate">
                    {p.customerName}
                  </p>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                    {formatEnDateBn(p.date)} · {formatTimeBn(p.time)} · {paymentMethodLabel(p.method)}
                  </p>
                  {p.note && (
                    <p className="text-xs text-slate-400 truncate mt-0.5">{p.note}</p>
                  )}
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <p className="text-base font-bold text-emerald-700 dark:text-emerald-400 font-money">
                    +{formatBDT(p.amount)}
                  </p>
                  <button
                    type="button"
                    onClick={() => onEditPayment(p)}
                    aria-label="সম্পাদনা"
                    className="min-w-[36px] min-h-[36px] flex items-center justify-center rounded-lg text-slate-500 hover:text-blue-700 hover:bg-blue-50 dark:hover:bg-slate-800"
                  >
                    <Pencil className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => onDeletePayment(p)}
                    aria-label="মুছুন"
                    className="min-w-[36px] min-h-[36px] flex items-center justify-center rounded-lg text-slate-500 hover:text-red-600 hover:bg-red-50 dark:hover:bg-slate-800"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
