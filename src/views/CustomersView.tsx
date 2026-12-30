import {useMemo, useState} from 'react';
import {
  ArrowLeft,
  ChevronRight,
  HandCoins,
  MapPin,
  MessageCircle,
  Pencil,
  Phone,
  Plus,
  Printer,
  Search,
  Trash2,
  UserPlus,
} from 'lucide-react';
import type {Customer, CustomerSummary, Payment, Sale, ShopSettings} from '../types';
import {buildCustomerLedger} from '../utils/accounting';
import {
  buildTelHref,
  buildWhatsAppDueLink,
  formatBDT,
  formatEnDateBn,
  formatTimeBn,
  getBanglaDate,
  getTodayLocalDate,
  paymentMethodLabel,
  toBnDigits,
  toEnDigits,
} from '../utils/bengali';
import {ShopLogo} from '../components/ShopLogo';

interface CustomersViewProps {
  customers: CustomerSummary[];
  sales: Sale[];
  payments: Payment[];
  settings: ShopSettings;
  selectedCustomerId: string | null;
  onSelectCustomer: (id: string | null) => void;
  onAddCustomer: () => void;
  onEditCustomer: (customer: Customer) => void;
  onDeleteCustomer: (customer: CustomerSummary) => void;
  onNewSaleForCustomer: (customerId: string) => void;
  onCollectDueForCustomer: (customerId: string) => void;
  onEditSale: (sale: Sale) => void;
  onDeleteSale: (sale: Sale) => void;
  onEditPayment: (payment: Payment) => void;
  onDeletePayment: (payment: Payment) => void;
}

type FilterMode = 'all' | 'due' | 'paid';

export function CustomersView({
  customers,
  sales,
  payments,
  settings,
  selectedCustomerId,
  onSelectCustomer,
  onAddCustomer,
  onEditCustomer,
  onDeleteCustomer,
  onNewSaleForCustomer,
  onCollectDueForCustomer,
  onEditSale,
  onDeleteSale,
  onEditPayment,
  onDeletePayment,
}: CustomersViewProps) {
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<FilterMode>('all');

  const selectedCustomer = useMemo(
    () => customers.find((c) => c.id === selectedCustomerId) ?? null,
    [customers, selectedCustomerId],
  );

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    const qEn = toEnDigits(q);
    return customers
      .filter((c) => {
        if (filter === 'due' && c.currentDue <= 0) return false;
        if (filter === 'paid' && c.currentDue > 0) return false;
        if (!q) return true;
        return (
          c.name.toLowerCase().includes(q) ||
          toEnDigits(c.phone).includes(qEn) ||
          (c.address ?? '').toLowerCase().includes(q)
        );
      })
      .sort((a, b) => b.currentDue - a.currentDue || a.name.localeCompare(b.name, 'bn'));
  }, [customers, query, filter]);

  const ledger = useMemo(() => {
    if (!selectedCustomer) return [];
    return buildCustomerLedger(selectedCustomer, sales, payments);
  }, [selectedCustomer, sales, payments]);

  // Customer Profile View
  if (selectedCustomer) {
    const telHref = buildTelHref(selectedCustomer.phone);
    const waHref = buildWhatsAppDueLink({
      phone: selectedCustomer.phone,
      customerName: selectedCustomer.name,
      shopName: settings.shopName,
      dueAmount: selectedCustomer.currentDue,
      shopPhone: settings.phone,
    });

    return (
      <div className="space-y-5">
        {/* Screen UI */}
        <div className="no-print space-y-5">
          <div className="flex items-center justify-between gap-3">
            <button
              type="button"
              onClick={() => onSelectCustomer(null)}
              className="min-h-[42px] px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm font-medium text-slate-700 dark:text-slate-200 inline-flex items-center gap-1.5 hover:bg-slate-50 dark:hover:bg-slate-800"
            >
              <ArrowLeft className="w-4 h-4" />
              কাস্টমার তালিকা
            </button>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => onEditCustomer(selectedCustomer)}
                className="min-h-[42px] px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm font-medium text-slate-700 dark:text-slate-200 inline-flex items-center gap-1.5 hover:bg-slate-50 dark:hover:bg-slate-800"
              >
                <Pencil className="w-4 h-4" />
                <span className="hidden sm:inline">সম্পাদনা</span>
              </button>
              <button
                type="button"
                onClick={() => onDeleteCustomer(selectedCustomer)}
                className="min-h-[42px] px-3 rounded-xl border border-red-200 dark:border-red-900 bg-red-50 dark:bg-red-950/40 text-sm font-medium text-red-700 dark:text-red-400 inline-flex items-center gap-1.5 hover:bg-red-100 dark:hover:bg-red-950/70"
              >
                <Trash2 className="w-4 h-4" />
                <span className="hidden sm:inline">মুছুন</span>
              </button>
            </div>
          </div>

          {/* Profile Header Card */}
          <section className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 sm:p-6">
            <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
              <div className="flex items-start gap-3.5">
                <div className="w-12 h-12 rounded-2xl bg-blue-100 text-blue-800 dark:bg-blue-950 dark:text-blue-300 font-bold text-lg flex items-center justify-center shrink-0">
                  {selectedCustomer.name.slice(0, 1)}
                </div>
                <div>
                  <h1 className="text-xl sm:text-2xl font-bold text-slate-900 dark:text-slate-100">
                    {selectedCustomer.name}
                  </h1>
                  <p className="mt-0.5 text-sm text-slate-600 dark:text-slate-300 font-money">
                    {selectedCustomer.phone}
                  </p>
                  {selectedCustomer.address && (
                    <p className="mt-1 text-xs text-slate-500 dark:text-slate-400 flex items-center gap-1">
                      <MapPin className="w-3.5 h-3.5 shrink-0" />
                      {selectedCustomer.address}
                    </p>
                  )}
                  {selectedCustomer.note && (
                    <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                      নোট: {selectedCustomer.note}
                    </p>
                  )}
                </div>
              </div>

              <div className="sm:text-right">
                <p className="text-xs text-slate-500 dark:text-slate-400">বর্তমান বাকি</p>
                <p
                  className={`text-3xl font-bold font-money ${
                    selectedCustomer.currentDue > 0
                      ? 'text-red-600 dark:text-red-400'
                      : 'text-emerald-700 dark:text-emerald-400'
                  }`}
                >
                  {formatBDT(selectedCustomer.currentDue)}
                </p>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  {selectedCustomer.currentDue > 0 ? 'পরিশোধযোগ্য বাকি' : 'সম্পূর্ণ পরিশোধিত'}
                </p>
              </div>
            </div>

            {/* Totals Row */}
            <div className="mt-5 pt-4 border-t border-slate-100 dark:border-slate-800 grid grid-cols-3 gap-3">
              <div>
                <p className="text-xs text-slate-500 dark:text-slate-400">মোট কেনাকাটা</p>
                <p className="mt-0.5 text-base sm:text-lg font-bold text-slate-900 dark:text-slate-100 font-money">
                  {formatBDT(selectedCustomer.totalPurchases)}
                </p>
                {selectedCustomer.openingDue > 0 && (
                  <p className="text-[11px] text-slate-400 tabular-nums">
                    প্রাথমিক বাকি {formatBDT(selectedCustomer.openingDue)} সহ
                  </p>
                )}
              </div>
              <div>
                <p className="text-xs text-slate-500 dark:text-slate-400">মোট জমা দিয়েছে</p>
                <p className="mt-0.5 text-base sm:text-lg font-bold text-emerald-700 dark:text-emerald-400 font-money">
                  {formatBDT(selectedCustomer.totalPaid)}
                </p>
              </div>
              <div>
                <p className="text-xs text-slate-500 dark:text-slate-400">মোট বিক্রি সংখ্যা</p>
                <p className="mt-0.5 text-base sm:text-lg font-bold text-slate-900 dark:text-slate-100 font-money">
                  {toBnDigits(selectedCustomer.totalSalesCount)} টি
                </p>
              </div>
            </div>

            {/* Action Buttons */}
            <div className="mt-5 grid grid-cols-2 sm:grid-cols-5 gap-2.5">
              <button
                type="button"
                onClick={() => onNewSaleForCustomer(selectedCustomer.id)}
                className="min-h-[44px] px-3 rounded-xl bg-blue-700 hover:bg-blue-800 text-white text-sm font-semibold inline-flex items-center justify-center gap-1.5"
              >
                <Plus className="w-4 h-4 shrink-0" />
                নতুন বিক্রি
              </button>
              <button
                type="button"
                onClick={() => onCollectDueForCustomer(selectedCustomer.id)}
                disabled={selectedCustomer.currentDue <= 0}
                className="min-h-[44px] px-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-45 text-white text-sm font-semibold inline-flex items-center justify-center gap-1.5"
              >
                <HandCoins className="w-4 h-4 shrink-0" />
                টাকা জমা
              </button>
              {telHref ? (
                <a
                  href={telHref}
                  className="min-h-[44px] px-3 rounded-xl border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 text-sm font-medium inline-flex items-center justify-center gap-1.5"
                >
                  <Phone className="w-4 h-4 shrink-0 text-blue-700 dark:text-blue-400" />
                  কল করুন
                </a>
              ) : (
                <span className="min-h-[44px] px-3 rounded-xl border border-slate-200 dark:border-slate-800 text-slate-400 text-sm inline-flex items-center justify-center gap-1.5">
                  <Phone className="w-4 h-4" />
                  নম্বর নেই
                </span>
              )}
              {waHref && selectedCustomer.currentDue > 0 ? (
                <a
                  href={waHref}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="min-h-[44px] px-3 rounded-xl border border-emerald-200 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-800 dark:text-emerald-300 hover:bg-emerald-100 dark:hover:bg-emerald-950/70 text-sm font-medium inline-flex items-center justify-center gap-1.5"
                >
                  <MessageCircle className="w-4 h-4 shrink-0" />
                  WhatsApp
                </a>
              ) : (
                <button
                  type="button"
                  disabled
                  className="min-h-[44px] px-3 rounded-xl border border-slate-200 dark:border-slate-800 text-slate-400 text-sm inline-flex items-center justify-center gap-1.5"
                >
                  <MessageCircle className="w-4 h-4 shrink-0" />
                  WhatsApp
                </button>
              )}
              <button
                type="button"
                onClick={() => window.print()}
                className="col-span-2 sm:col-span-1 min-h-[44px] px-3 rounded-xl border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 text-sm font-medium inline-flex items-center justify-center gap-1.5"
              >
                <Printer className="w-4 h-4 shrink-0" />
                PDF হিসাব
              </button>
            </div>
          </section>

          {/* Transaction History */}
          <section className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between">
              <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                সম্পূর্ণ লেনদেনের ইতিহাস
              </h2>
              <span className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                {toBnDigits(ledger.length)} টি এন্ট্রি
              </span>
            </div>

            {ledger.length === 0 ? (
              <div className="px-5 py-10 text-center text-sm text-slate-500 dark:text-slate-400">
                এই কাস্টমারের কোনো লেনদেন এখনো হয়নি।
              </div>
            ) : (
              <ul className="divide-y divide-slate-100 dark:divide-slate-800">
                {ledger.map((entry) => (
                  <li
                    key={entry.id}
                    className="px-5 py-3.5 hover:bg-slate-50/70 dark:hover:bg-slate-800/40 transition-colors"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0 flex-1">
                        <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                          {entry.title}
                        </p>
                        <div className="mt-0.5 flex flex-wrap items-center gap-x-2 text-xs text-slate-500 dark:text-slate-400">
                          <span>{formatEnDateBn(entry.date)}</span>
                          {entry.time !== '00:00' && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span>{formatTimeBn(entry.time)}</span>
                            </>
                          )}
                          {entry.method && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span>{paymentMethodLabel(entry.method)}</span>
                            </>
                          )}
                        </div>
                        {entry.subtitle && (
                          <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                            {entry.subtitle}
                          </p>
                        )}
                      </div>

                      <div className="text-right shrink-0 space-y-0.5">
                        {entry.debit > 0 && (
                          <p className="text-sm font-semibold text-slate-900 dark:text-slate-100 font-money">
                            মোট {formatBDT(entry.debit)}
                          </p>
                        )}
                        {entry.credit > 0 && (
                          <p className="text-sm font-semibold text-emerald-700 dark:text-emerald-400 font-money">
                            জমা +{formatBDT(entry.credit)}
                          </p>
                        )}
                        <p
                          className={`text-xs font-medium font-money ${
                            entry.runningDue > 0
                              ? 'text-red-600 dark:text-red-400'
                              : 'text-slate-500 dark:text-slate-400'
                          }`}
                        >
                          ব্যালেন্স বাকি: {formatBDT(entry.runningDue)}
                        </p>
                        {(entry.sale || entry.payment) && (
                          <div className="pt-1 flex items-center justify-end gap-1">
                            <button
                              type="button"
                              onClick={() =>
                                entry.sale
                                  ? onEditSale(entry.sale)
                                  : entry.payment && onEditPayment(entry.payment)
                              }
                              aria-label="সম্পাদনা"
                              className="p-1.5 rounded-lg text-slate-400 hover:text-blue-700 hover:bg-blue-50 dark:hover:bg-slate-800"
                            >
                              <Pencil className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                entry.sale
                                  ? onDeleteSale(entry.sale)
                                  : entry.payment && onDeletePayment(entry.payment)
                              }
                              aria-label="মুছুন"
                              className="p-1.5 rounded-lg text-slate-400 hover:text-red-600 hover:bg-red-50 dark:hover:bg-slate-800"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        )}
                      </div>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>

        {/* Dedicated Print / PDF Statement Layout for this Customer */}
        <div className="print-only text-slate-900">
          <div className="flex items-start justify-between border-b-2 border-blue-700 pb-4 mb-5">
            <div className="flex items-center gap-3">
              <ShopLogo logoDataUrl={settings.logoDataUrl} shopName={settings.shopName} size="lg" />
              <div>
                <h1 className="text-2xl font-bold text-blue-900">{settings.shopName}</h1>
                {settings.ownerName && <p className="text-xs">মালিক: {settings.ownerName}</p>}
                {settings.phone && <p className="text-xs">মোবাইল: {settings.phone}</p>}
                {settings.address && <p className="text-xs">{settings.address}</p>}
              </div>
            </div>
            <div className="text-right text-xs">
              <p className="font-bold text-sm text-slate-900">কাস্টমার হিসাব বিবরণী</p>
              <p>তারিখ: {formatEnDateBn(getTodayLocalDate())}</p>
              <p>{getBanglaDate(getTodayLocalDate())}</p>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-4 mb-5 text-sm">
            <div>
              <p className="font-bold text-base">{selectedCustomer.name}</p>
              <p>মোবাইল: {selectedCustomer.phone}</p>
              {selectedCustomer.address && <p>ঠিকানা: {selectedCustomer.address}</p>}
            </div>
            <div className="text-right">
              <p>মোট কেনাকাটা: <strong>{formatBDT(selectedCustomer.totalPurchases)}</strong></p>
              <p>মোট জমা: <strong>{formatBDT(selectedCustomer.totalPaid)}</strong></p>
              <p className="text-base text-red-700">
                বর্তমান বাকি: <strong>{formatBDT(selectedCustomer.currentDue)}</strong>
              </p>
            </div>
          </div>

          <table>
            <thead>
              <tr>
                <th className="text-left">তারিখ</th>
                <th className="text-left">বিবরণ</th>
                <th className="text-right">মোট / বাকি বৃদ্ধি</th>
                <th className="text-right">টাকা জমা</th>
                <th className="text-right">চলতি বাকি</th>
              </tr>
            </thead>
            <tbody>
              {[...ledger].reverse().map((row) => (
                <tr key={row.id}>
                  <td>{formatEnDateBn(row.date)}</td>
                  <td>
                    {row.title}
                    {row.method ? ` (${paymentMethodLabel(row.method)})` : ''}
                  </td>
                  <td className="text-right">{row.debit > 0 ? formatBDT(row.debit) : '—'}</td>
                  <td className="text-right">{row.credit > 0 ? formatBDT(row.credit) : '—'}</td>
                  <td className="text-right font-semibold">{formatBDT(row.runningDue)}</td>
                </tr>
              ))}
            </tbody>
          </table>

          <p className="mt-6 text-center text-xs text-slate-600">{settings.footerNote}</p>
        </div>
      </div>
    );
  }

  // Customer List View
  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold text-slate-900 dark:text-slate-100">
            কাস্টমার তালিকা
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400 tabular-nums">
            মোট {toBnDigits(customers.length)} জন কাস্টমার · বাকি আছে{' '}
            {toBnDigits(customers.filter((c) => c.currentDue > 0).length)} জন
          </p>
        </div>
        <button
          type="button"
          onClick={onAddCustomer}
          className="min-h-[46px] px-4 rounded-xl bg-blue-700 hover:bg-blue-800 text-white text-sm font-semibold inline-flex items-center justify-center gap-2 shrink-0"
        >
          <UserPlus className="w-4 h-4" />
          নতুন কাস্টমার যোগ করুন
        </button>
      </div>

      {/* Search & Filter */}
      <div className="flex flex-col sm:flex-row gap-3">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="নাম বা মোবাইল নম্বর দিয়ে খুঁজুন..."
            className="w-full min-h-[46px] pl-10 pr-4 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-600"
          />
        </div>

        <div className="grid grid-cols-3 p-1 rounded-xl bg-slate-200/70 dark:bg-slate-800 shrink-0">
          {(
            [
              {id: 'all', label: 'সবাই'},
              {id: 'due', label: 'বাকি আছে'},
              {id: 'paid', label: 'পরিশোধিত'},
            ] as const
          ).map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setFilter(item.id)}
              className={`min-h-[38px] px-3 rounded-lg text-xs sm:text-sm font-medium transition-colors whitespace-nowrap ${
                filter === item.id
                  ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>
      </div>

      {/* List */}
      <section className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 overflow-hidden">
        {filtered.length === 0 ? (
          <div className="px-5 py-12 text-center">
            <p className="text-sm text-slate-500 dark:text-slate-400">
              {customers.length === 0
                ? 'এখনো কোনো কাস্টমার যোগ করা হয়নি।'
                : 'অনুসন্ধানের সাথে মিলছে এমন কোনো কাস্টমার পাওয়া যায়নি।'}
            </p>
            {customers.length === 0 && (
              <button
                type="button"
                onClick={onAddCustomer}
                className="mt-4 min-h-[44px] px-4 rounded-xl bg-blue-700 hover:bg-blue-800 text-white text-sm font-semibold inline-flex items-center gap-2"
              >
                <UserPlus className="w-4 h-4" />
                প্রথম কাস্টমার যোগ করুন
              </button>
            )}
          </div>
        ) : (
          <ul className="divide-y divide-slate-100 dark:divide-slate-800">
            {filtered.map((customer) => (
              <li key={customer.id}>
                <button
                  type="button"
                  onClick={() => onSelectCustomer(customer.id)}
                  className="w-full text-left px-4 sm:px-5 py-3.5 hover:bg-slate-50 dark:hover:bg-slate-800/50 transition-colors flex items-center gap-3.5"
                >
                  <div className="w-11 h-11 rounded-xl bg-blue-50 text-blue-800 dark:bg-blue-950/70 dark:text-blue-300 font-bold text-base flex items-center justify-center shrink-0">
                    {customer.name.slice(0, 1)}
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="text-sm sm:text-base font-semibold text-slate-900 dark:text-slate-100 truncate">
                      {customer.name}
                    </p>
                    <p className="text-xs text-slate-500 dark:text-slate-400 font-money truncate">
                      {customer.phone}
                      {customer.address ? ` · ${customer.address}` : ''}
                    </p>
                  </div>
                  <div className="text-right shrink-0">
                    <p
                      className={`text-sm sm:text-base font-bold font-money ${
                        customer.currentDue > 0
                          ? 'text-red-600 dark:text-red-400'
                          : 'text-emerald-700 dark:text-emerald-400'
                      }`}
                    >
                      {formatBDT(customer.currentDue)}
                    </p>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">
                      {customer.currentDue > 0 ? 'বাকি' : 'পরিশোধিত'}
                    </p>
                  </div>
                  <ChevronRight className="w-4 h-4 text-slate-400 shrink-0" />
                </button>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
