import {useMemo, useState} from 'react';
import {HandCoins, MessageCircle, Phone, Search, User} from 'lucide-react';
import type {CustomerSummary, ShopSettings} from '../types';
import {
  buildTelHref,
  buildWhatsAppDueLink,
  formatBDT,
  formatEnDateBn,
  toBnDigits,
  toEnDigits,
} from '../utils/bengali';

interface DueViewProps {
  customers: CustomerSummary[];
  settings: ShopSettings;
  onCollectDue: (customerId: string) => void;
  onOpenCustomer: (customerId: string) => void;
}

export function DueView({customers, settings, onCollectDue, onOpenCustomer}: DueViewProps) {
  const [query, setQuery] = useState('');

  const dueList = useMemo(() => {
    const q = query.trim().toLowerCase();
    const qEn = toEnDigits(q);
    return customers
      .filter((c) => c.currentDue > 0)
      .filter((c) => {
        if (!q) return true;
        return c.name.toLowerCase().includes(q) || toEnDigits(c.phone).includes(qEn);
      })
      .sort((a, b) => b.currentDue - a.currentDue);
  }, [customers, query]);

  const totalDue = useMemo(
    () => dueList.reduce((acc, c) => acc + c.currentDue, 0),
    [dueList],
  );

  return (
    <div className="space-y-5">
      {/* Header Summary */}
      <section className="rounded-2xl bg-gradient-to-br from-red-600 to-red-800 text-white p-5 sm:p-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <p className="text-xs sm:text-sm text-red-100">সকল কাস্টমারের কাছে মোট পাওনা</p>
            <h1 className="mt-1 text-3xl sm:text-4xl font-bold font-money">
              {formatBDT(totalDue)}
            </h1>
          </div>
          <div className="sm:text-right">
            <p className="text-xs text-red-100">বাকি থাকা কাস্টমার</p>
            <p className="text-2xl font-bold font-money">{toBnDigits(dueList.length)} জন</p>
            <p className="text-[11px] text-red-100/85">বেশি বাকি আগে সাজানো</p>
          </div>
        </div>
      </section>

      {/* Search */}
      <div className="relative">
        <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
        <input
          type="text"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="কাস্টমারের নাম বা ফোন নম্বর দিয়ে খুঁজুন..."
          className="w-full min-h-[46px] pl-10 pr-4 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-red-600"
        />
      </div>

      {/* Due Customer Cards */}
      {dueList.length === 0 ? (
        <section className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 px-5 py-12 text-center">
          <p className="text-base font-semibold text-emerald-700 dark:text-emerald-400">
            কোনো কাস্টমারের কাছে বাকি নেই।
          </p>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            সব বাকি পরিশোধ হলে বা বাকি বিক্রি না থাকলে এখানে তালিকা খালি দেখাবে।
          </p>
        </section>
      ) : (
        <section className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
          {dueList.map((customer) => {
            const telHref = buildTelHref(customer.phone);
            const waHref = buildWhatsAppDueLink({
              phone: customer.phone,
              customerName: customer.name,
              shopName: settings.shopName,
              dueAmount: customer.currentDue,
              shopPhone: settings.phone,
            });

            return (
              <article
                key={customer.id}
                className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4 sm:p-5 flex flex-col justify-between gap-4"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0 flex-1">
                    <button
                      type="button"
                      onClick={() => onOpenCustomer(customer.id)}
                      className="text-left group"
                    >
                      <h2 className="text-base font-bold text-slate-900 dark:text-slate-100 group-hover:text-blue-700 dark:group-hover:text-blue-400 truncate">
                        {customer.name}
                      </h2>
                    </button>
                    <p className="mt-0.5 text-xs text-slate-600 dark:text-slate-400 font-money">
                      {customer.phone}
                    </p>
                    <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                      সর্বশেষ লেনদেন:{' '}
                      {customer.lastTransactionDate
                        ? formatEnDateBn(customer.lastTransactionDate)
                        : '—'}
                    </p>
                  </div>

                  <div className="text-right shrink-0">
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">মোট বাকি</p>
                    <p className="text-xl font-bold text-red-600 dark:text-red-400 font-money">
                      {formatBDT(customer.currentDue)}
                    </p>
                  </div>
                </div>

                <div className="grid grid-cols-4 gap-2 pt-3 border-t border-slate-100 dark:border-slate-800">
                  <button
                    type="button"
                    onClick={() => onCollectDue(customer.id)}
                    className="col-span-2 min-h-[42px] px-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs sm:text-sm font-semibold inline-flex items-center justify-center gap-1.5 whitespace-nowrap"
                  >
                    <HandCoins className="w-4 h-4 shrink-0" />
                    টাকা জমা
                  </button>
                  {telHref ? (
                    <a
                      href={telHref}
                      aria-label="কল করুন"
                      className="min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 text-xs font-medium inline-flex items-center justify-center gap-1"
                    >
                      <Phone className="w-4 h-4 text-blue-700 dark:text-blue-400" />
                    </a>
                  ) : (
                    <button
                      type="button"
                      disabled
                      className="min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-800 text-slate-300 inline-flex items-center justify-center"
                    >
                      <Phone className="w-4 h-4" />
                    </button>
                  )}
                  {waHref ? (
                    <a
                      href={waHref}
                      target="_blank"
                      rel="noopener noreferrer"
                      aria-label="WhatsApp-এ তাগাদা পাঠান"
                      className="min-h-[42px] rounded-xl border border-emerald-200 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 hover:bg-emerald-100 text-xs font-medium inline-flex items-center justify-center gap-1"
                    >
                      <MessageCircle className="w-4 h-4" />
                    </a>
                  ) : (
                    <button
                      type="button"
                      onClick={() => onOpenCustomer(customer.id)}
                      aria-label="প্রোফাইল দেখুন"
                      className="min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 inline-flex items-center justify-center"
                    >
                      <User className="w-4 h-4" />
                    </button>
                  )}
                </div>
              </article>
            );
          })}
        </section>
      )}
    </div>
  );
}
