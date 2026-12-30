import {useMemo, useState} from 'react';
import {
  ChevronLeft,
  ChevronRight,
  FileSpreadsheet,
  Pencil,
  Printer,
  Trash2,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import type {CustomerSummary, Payment, ReportPreset, Sale, ShopSettings} from '../types';
import {
  buildDailyChartSeries,
  computeDailySummary,
  computePeriodSummary,
  resolveReportRange,
} from '../utils/accounting';
import {
  formatBDT,
  formatEnDateBn,
  formatTimeBn,
  getBanglaDate,
  getTodayLocalDate,
  paymentMethodLabel,
  shiftDate,
  toBnDigits,
} from '../utils/bengali';
import {exportReportExcel} from '../utils/export';
import {ShopLogo} from '../components/ShopLogo';

interface ReportsViewProps {
  customers: CustomerSummary[];
  sales: Sale[];
  payments: Payment[];
  settings: ShopSettings;
  allowExports?: boolean;
  onEditSale: (sale: Sale) => void;
  onDeleteSale: (sale: Sale) => void;
  onEditPayment: (payment: Payment) => void;
  onDeletePayment: (payment: Payment) => void;
  onToast: (text: string, tone?: 'success' | 'error' | 'info') => void;
}

type SectionTab = 'report' | 'daily';
type ReportType = 'sales' | 'due' | 'collection';

const PRESETS: {id: ReportPreset; label: string}[] = [
  {id: 'today', label: 'আজ'},
  {id: 'yesterday', label: 'গতকাল'},
  {id: 'month', label: 'চলতি মাস'},
  {id: 'single', label: 'নির্দিষ্ট তারিখ'},
  {id: 'range', label: 'তারিখ পরিসীমা'},
  {id: 'all', label: 'সর্বমোট'},
];

export function ReportsView({
  customers,
  sales,
  payments,
  settings,
  allowExports = true,
  onEditSale,
  onDeleteSale,
  onEditPayment,
  onDeletePayment,
  onToast,
}: ReportsViewProps) {
  const today = getTodayLocalDate();
  const [section, setSection] = useState<SectionTab>('report');

  // Daily ledger state
  const [dailyDate, setDailyDate] = useState(today);
  const dailySummary = useMemo(
    () => computeDailySummary(dailyDate, sales, payments),
    [dailyDate, sales, payments],
  );

  // Report filter state
  const [preset, setPreset] = useState<ReportPreset>('month');
  const [singleDate, setSingleDate] = useState(today);
  const [rangeStart, setRangeStart] = useState(shiftDate(today, -6));
  const [rangeEnd, setRangeEnd] = useState(today);
  const [reportType, setReportType] = useState<ReportType>('sales');

  const resolvedRange = useMemo(
    () => resolveReportRange(preset, singleDate, rangeStart, rangeEnd),
    [preset, singleDate, rangeStart, rangeEnd],
  );

  const period = useMemo(
    () => computePeriodSummary(resolvedRange.start, resolvedRange.end, sales, payments),
    [resolvedRange, sales, payments],
  );

  const dueCustomers = useMemo(
    () => customers.filter((c) => c.currentDue > 0).sort((a, b) => b.currentDue - a.currentDue),
    [customers],
  );
  const totalOutstandingDue = useMemo(
    () => dueCustomers.reduce((acc, c) => acc + c.currentDue, 0),
    [dueCustomers],
  );

  const chartData = useMemo(
    () => buildDailyChartSeries(sales, payments, 7, today),
    [sales, payments, today],
  );

  const handleExcelExport = () => {
    if (!allowExports) {
      onToast('এডমিন প্যানেল থেকে এক্সপোর্ট সুবিধা বন্ধ রাখা হয়েছে।', 'error');
      return;
    }
    try {
      const title = section === 'daily' ? `দৈনিক-হিসাব-${dailyDate}` : resolvedRange.label;
      const exportPeriod =
        section === 'daily'
          ? computePeriodSummary(dailyDate, dailyDate, sales, payments)
          : period;

      exportReportExcel({
        title,
        shopName: settings.shopName,
        period: exportPeriod,
        dueCustomers,
      });
      onToast('Excel ফাইল সফলভাবে ডাউনলোড হয়েছে।', 'success');
    } catch {
      onToast('Excel এক্সপোর্ট করতে সমস্যা হয়েছে।', 'error');
    }
  };

  const handlePdfPrint = () => {
    if (!allowExports) {
      onToast('এডমিন প্যানেল থেকে PDF এক্সপোর্ট বন্ধ রাখা হয়েছে।', 'error');
      return;
    }
    window.print();
  };

  const activePeriodForPrint =
    section === 'daily'
      ? computePeriodSummary(dailyDate, dailyDate, sales, payments)
      : period;
  const activeTitleForPrint =
    section === 'daily' ? `দৈনিক হিসাব (${formatEnDateBn(dailyDate)})` : resolvedRange.label;

  return (
    <div className="space-y-5">
      {/* Screen UI */}
      <div className="no-print space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h1 className="text-xl sm:text-2xl font-bold text-slate-900 dark:text-slate-100">
              রিপোর্ট ও দৈনিক হিসাব
            </h1>
            <p className="text-sm text-slate-500 dark:text-slate-400">
              বিক্রি, বাকি ও আদায়ের নির্ভুল রিপোর্ট দেখুন এবং PDF বা Excel-এ ডাউনলোড করুন।
            </p>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handlePdfPrint}
              className="flex-1 sm:flex-none min-h-[44px] px-3.5 rounded-xl bg-blue-700 hover:bg-blue-800 text-white text-sm font-semibold inline-flex items-center justify-center gap-1.5 whitespace-nowrap"
            >
              <Printer className="w-4 h-4 shrink-0" />
              PDF রিপোর্ট
            </button>
            <button
              type="button"
              onClick={handleExcelExport}
              className="flex-1 sm:flex-none min-h-[44px] px-3.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-semibold inline-flex items-center justify-center gap-1.5 whitespace-nowrap"
            >
              <FileSpreadsheet className="w-4 h-4 shrink-0" />
              Excel ডাউনলোড
            </button>
          </div>
        </div>

        {/* Section Switch */}
        <div className="grid grid-cols-2 p-1 rounded-xl bg-slate-200/70 dark:bg-slate-800 sm:w-80">
          <button
            type="button"
            onClick={() => setSection('report')}
            className={`min-h-[40px] rounded-lg text-sm font-semibold transition-colors ${
              section === 'report'
                ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
                : 'text-slate-600 dark:text-slate-400'
            }`}
          >
            রিপোর্ট ও বিশ্লেষণ
          </button>
          <button
            type="button"
            onClick={() => setSection('daily')}
            className={`min-h-[40px] rounded-lg text-sm font-semibold transition-colors ${
              section === 'daily'
                ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
                : 'text-slate-600 dark:text-slate-400'
            }`}
          >
            দৈনিক হিসাব
          </button>
        </div>

        {section === 'daily' ? (
          <div className="space-y-5">
            {/* Date Stepper */}
            <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setDailyDate((d) => shiftDate(d, -1))}
                  aria-label="আগের দিন"
                  className="min-w-[42px] min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 flex items-center justify-center hover:bg-slate-50 dark:hover:bg-slate-800"
                >
                  <ChevronLeft className="w-5 h-5" />
                </button>
                <div className="px-2">
                  <p className="text-sm sm:text-base font-bold text-slate-900 dark:text-slate-100">
                    {formatEnDateBn(dailyDate, true)}
                  </p>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    {getBanglaDate(dailyDate)}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setDailyDate((d) => shiftDate(d, 1))}
                  aria-label="পরের দিন"
                  className="min-w-[42px] min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 flex items-center justify-center hover:bg-slate-50 dark:hover:bg-slate-800"
                >
                  <ChevronRight className="w-5 h-5" />
                </button>
              </div>
              <div className="flex items-center gap-2">
                <input
                  type="date"
                  value={dailyDate}
                  onChange={(e) => e.target.value && setDailyDate(e.target.value)}
                  className="min-h-[42px] px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm text-slate-900 dark:text-slate-100"
                />
                {dailyDate !== today && (
                  <button
                    type="button"
                    onClick={() => setDailyDate(today)}
                    className="min-h-[42px] px-3 rounded-xl bg-blue-50 dark:bg-blue-950/60 text-blue-700 dark:text-blue-300 text-xs font-semibold whitespace-nowrap"
                  >
                    আজ
                  </button>
                )}
              </div>
            </div>

            {/* Daily Summary Cards */}
            <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">
              <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4">
                <p className="text-xs text-slate-500 dark:text-slate-400">মোট বিক্রি</p>
                <p className="mt-1 text-xl font-bold text-slate-900 dark:text-slate-100 font-money">
                  {formatBDT(dailySummary.totalSales)}
                </p>
              </div>
              <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4">
                <p className="text-xs text-slate-500 dark:text-slate-400">নগদ বিক্রি</p>
                <p className="mt-1 text-xl font-bold text-emerald-700 dark:text-emerald-400 font-money">
                  {formatBDT(dailySummary.totalCashFromSales)}
                </p>
              </div>
              <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4">
                <p className="text-xs text-slate-500 dark:text-slate-400">বাকি বিক্রি</p>
                <p className="mt-1 text-xl font-bold text-red-600 dark:text-red-400 font-money">
                  {formatBDT(dailySummary.totalDueSales)}
                </p>
              </div>
              <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4">
                <p className="text-xs text-slate-500 dark:text-slate-400">পুরোনো বাকি আদায়</p>
                <p className="mt-1 text-xl font-bold text-emerald-700 dark:text-emerald-400 font-money">
                  {formatBDT(dailySummary.totalDueCollected)}
                </p>
              </div>
              <div className="col-span-2 lg:col-span-1 rounded-2xl bg-blue-50 dark:bg-blue-950/40 border border-blue-200 dark:border-blue-900 p-4">
                <p className="text-xs text-blue-800 dark:text-blue-200">মোট লেনদেন</p>
                <p className="mt-1 text-xl font-bold text-blue-900 dark:text-blue-100 font-money">
                  {toBnDigits(dailySummary.totalTransactions)} টি
                </p>
              </div>
            </div>

            {/* Daily Sales */}
            <section className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 overflow-hidden">
              <div className="px-5 py-3.5 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between">
                <h2 className="text-sm sm:text-base font-semibold text-slate-900 dark:text-slate-100">
                  বিক্রির তালিকা ({toBnDigits(dailySummary.salesCount)}টি)
                </h2>
                <span className="text-sm font-bold text-slate-900 dark:text-slate-100 font-money">
                  {formatBDT(dailySummary.totalSales)}
                </span>
              </div>
              {dailySummary.sales.length === 0 ? (
                <p className="px-5 py-8 text-center text-sm text-slate-500 dark:text-slate-400">
                  এই তারিখে কোনো বিক্রি হয়নি।
                </p>
              ) : (
                <ul className="divide-y divide-slate-100 dark:divide-slate-800">
                  {dailySummary.sales.map((s) => (
                    <li key={s.id} className="px-5 py-3.5 flex items-start justify-between gap-3">
                      <div className="min-w-0 flex-1">
                        <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                          {s.customerName}
                        </p>
                        <p className="text-xs text-slate-500 dark:text-slate-400">
                          {s.description} · {formatTimeBn(s.time)}
                        </p>
                        <p className="text-xs mt-0.5 tabular-nums">
                          <span className="text-emerald-700 dark:text-emerald-400">
                            নগদ {formatBDT(s.paidAmount)}
                          </span>
                          {s.dueAmount > 0 && (
                            <span className="ml-2 text-red-600 dark:text-red-400">
                              বাকি {formatBDT(s.dueAmount)}
                            </span>
                          )}
                        </p>
                      </div>
                      <div className="text-right shrink-0">
                        <p className="text-sm font-bold font-money">{formatBDT(s.total)}</p>
                        <div className="mt-1 flex items-center justify-end gap-1">
                          <button
                            type="button"
                            onClick={() => onEditSale(s)}
                            className="p-1.5 rounded-lg text-slate-400 hover:text-blue-700"
                          >
                            <Pencil className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => onDeleteSale(s)}
                            className="p-1.5 rounded-lg text-slate-400 hover:text-red-600"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </section>

            {/* Daily Payments */}
            <section className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 overflow-hidden">
              <div className="px-5 py-3.5 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between">
                <h2 className="text-sm sm:text-base font-semibold text-slate-900 dark:text-slate-100">
                  বাকি আদায়ের তালিকা ({toBnDigits(dailySummary.paymentsCount)}টি)
                </h2>
                <span className="text-sm font-bold text-emerald-700 dark:text-emerald-400 font-money">
                  {formatBDT(dailySummary.totalDueCollected)}
                </span>
              </div>
              {dailySummary.payments.length === 0 ? (
                <p className="px-5 py-8 text-center text-sm text-slate-500 dark:text-slate-400">
                  এই তারিখে কোনো বাকি আদায় হয়নি।
                </p>
              ) : (
                <ul className="divide-y divide-slate-100 dark:divide-slate-800">
                  {dailySummary.payments.map((p) => (
                    <li key={p.id} className="px-5 py-3.5 flex items-center justify-between gap-3">
                      <div>
                        <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                          {p.customerName}
                        </p>
                        <p className="text-xs text-slate-500 dark:text-slate-400">
                          {paymentMethodLabel(p.method)} · {formatTimeBn(p.time)}
                          {p.note ? ` · ${p.note}` : ''}
                        </p>
                      </div>
                      <div className="flex items-center gap-1.5">
                        <p className="text-sm font-bold text-emerald-700 dark:text-emerald-400 font-money mr-1">
                          +{formatBDT(p.amount)}
                        </p>
                        <button
                          type="button"
                          onClick={() => onEditPayment(p)}
                          className="p-1.5 rounded-lg text-slate-400 hover:text-blue-700"
                        >
                          <Pencil className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => onDeletePayment(p)}
                          className="p-1.5 rounded-lg text-slate-400 hover:text-red-600"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          </div>
        ) : (
          <div className="space-y-5">
            {/* Period Preset Filters */}
            <section className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4 space-y-3">
              <div className="flex flex-wrap gap-2">
                {PRESETS.map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => setPreset(p.id)}
                    className={`min-h-[38px] px-3.5 rounded-xl text-xs sm:text-sm font-medium border transition-colors whitespace-nowrap ${
                      preset === p.id
                        ? 'bg-blue-700 text-white border-blue-700'
                        : 'bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-700'
                    }`}
                  >
                    {p.label}
                  </button>
                ))}
              </div>

              {preset === 'single' && (
                <div className="flex items-center gap-3 pt-1">
                  <label className="text-sm text-slate-600 dark:text-slate-300">তারিখ নির্বাচন:</label>
                  <input
                    type="date"
                    value={singleDate}
                    onChange={(e) => e.target.value && setSingleDate(e.target.value)}
                    className="min-h-[42px] px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm"
                  />
                </div>
              )}

              {preset === 'range' && (
                <div className="flex flex-wrap items-center gap-3 pt-1">
                  <input
                    type="date"
                    value={rangeStart}
                    onChange={(e) => e.target.value && setRangeStart(e.target.value)}
                    className="min-h-[42px] px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm"
                  />
                  <span className="text-sm text-slate-500">থেকে</span>
                  <input
                    type="date"
                    value={rangeEnd}
                    onChange={(e) => e.target.value && setRangeEnd(e.target.value)}
                    className="min-h-[42px] px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm"
                  />
                </div>
              )}
            </section>

            {/* Period KPIs */}
            <section className="grid grid-cols-2 lg:grid-cols-4 gap-3">
              <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4">
                <p className="text-xs text-slate-500 dark:text-slate-400">মোট বিক্রি</p>
                <p className="mt-1 text-xl sm:text-2xl font-bold text-slate-900 dark:text-slate-100 font-money">
                  {formatBDT(period.totalSales)}
                </p>
                <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 tabular-nums">
                  {toBnDigits(period.salesCount)} টি বিক্রি
                </p>
              </div>
              <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4">
                <p className="text-xs text-slate-500 dark:text-slate-400">মোট নগদ প্রাপ্তি</p>
                <p className="mt-1 text-xl sm:text-2xl font-bold text-emerald-700 dark:text-emerald-400 font-money">
                  {formatBDT(period.totalCashReceived)}
                </p>
                <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 tabular-nums">
                  নগদ বিক্রি + আদায়
                </p>
              </div>
              <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4">
                <p className="text-xs text-slate-500 dark:text-slate-400">নতুন বাকি বিক্রি</p>
                <p className="mt-1 text-xl sm:text-2xl font-bold text-red-600 dark:text-red-400 font-money">
                  {formatBDT(period.totalDueSales)}
                </p>
                <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                  নির্বাচিত সময়ে
                </p>
              </div>
              <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4">
                <p className="text-xs text-slate-500 dark:text-slate-400">বাকি আদায়</p>
                <p className="mt-1 text-xl sm:text-2xl font-bold text-emerald-700 dark:text-emerald-400 font-money">
                  {formatBDT(period.totalDueCollected)}
                </p>
                <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 tabular-nums">
                  মোট পাওনা: {formatBDT(totalOutstandingDue)}
                </p>
              </div>
            </section>

            {/* 7-Day Visual Chart */}
            <section className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4 sm:p-5">
              <div className="mb-4">
                <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                  গত ৭ দিনের লেনদেনের চিত্র
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  নগদ বিক্রি, বাকি বিক্রি ও পুরোনো বাকি আদায়ের তুলনা
                </p>
              </div>
              <div className="h-64 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={chartData} margin={{top: 8, right: 8, left: -12, bottom: 0}}>
                    <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.25)" />
                    <XAxis dataKey="label" tick={{fontSize: 12}} stroke="#94a3b8" />
                    <YAxis tick={{fontSize: 11}} stroke="#94a3b8" />
                    <Tooltip
                      formatter={(val: unknown) => formatBDT(Number(val) || 0)}
                      contentStyle={{
                        borderRadius: 12,
                        border: '1px solid rgba(148,163,184,0.3)',
                        fontSize: 12,
                      }}
                    />
                    <Legend wrapperStyle={{fontSize: 12}} />
                    <Bar dataKey="নগদ_বিক্রি" name="নগদ বিক্রি" fill="#1d4ed8" radius={[6, 6, 0, 0]} />
                    <Bar dataKey="বাকি_বিক্রি" name="বাকি বিক্রি" fill="#dc2626" radius={[6, 6, 0, 0]} />
                    <Bar dataKey="বাকি_আদায়" name="বাকি আদায়" fill="#059669" radius={[6, 6, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </section>

            {/* Report Category Table */}
            <section className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 overflow-hidden">
              <div className="px-4 py-3 border-b border-slate-100 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3">
                <div className="grid grid-cols-3 p-1 rounded-xl bg-slate-100 dark:bg-slate-800 w-full sm:w-auto">
                  {(
                    [
                      {id: 'sales', label: 'মোট বিক্রি'},
                      {id: 'due', label: 'মোট বাকি'},
                      {id: 'collection', label: 'মোট আদায়'},
                    ] as const
                  ).map((rt) => (
                    <button
                      key={rt.id}
                      type="button"
                      onClick={() => setReportType(rt.id)}
                      className={`min-h-[36px] px-3 rounded-lg text-xs sm:text-sm font-medium transition-colors whitespace-nowrap ${
                        reportType === rt.id
                          ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
                          : 'text-slate-600 dark:text-slate-400'
                      }`}
                    >
                      {rt.label}
                    </button>
                  ))}
                </div>
                <span className="text-xs text-slate-500 dark:text-slate-400">
                  {resolvedRange.label}
                </span>
              </div>

              {reportType === 'sales' && (
                <div className="overflow-x-auto">
                  {period.sales.length === 0 ? (
                    <p className="px-5 py-10 text-center text-sm text-slate-500 dark:text-slate-400">
                      এই সময়ে কোনো বিক্রি নেই।
                    </p>
                  ) : (
                    <table className="w-full text-sm">
                      <thead className="bg-slate-50 dark:bg-slate-800/60 text-xs text-slate-500 border-b border-slate-100 dark:border-slate-800">
                        <tr>
                          <th className="text-left px-4 py-3 font-medium">তারিখ</th>
                          <th className="text-left px-4 py-3 font-medium">কাস্টমার</th>
                          <th className="text-right px-4 py-3 font-medium">মোট</th>
                          <th className="text-right px-4 py-3 font-medium">নগদ</th>
                          <th className="text-right px-4 py-3 font-medium">বাকি</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                        {period.sales.map((s) => (
                          <tr key={s.id}>
                            <td className="px-4 py-3 text-xs whitespace-nowrap">
                              {formatEnDateBn(s.date)}
                            </td>
                            <td className="px-4 py-3">
                              <p className="font-medium text-slate-900 dark:text-slate-100">
                                {s.customerName}
                              </p>
                              <p className="text-xs text-slate-500 truncate max-w-[200px]">
                                {s.description}
                              </p>
                            </td>
                            <td className="px-4 py-3 text-right font-semibold font-money whitespace-nowrap">
                              {formatBDT(s.total)}
                            </td>
                            <td className="px-4 py-3 text-right text-emerald-700 dark:text-emerald-400 font-money whitespace-nowrap">
                              {formatBDT(s.paidAmount)}
                            </td>
                            <td className="px-4 py-3 text-right text-red-600 dark:text-red-400 font-money whitespace-nowrap">
                              {formatBDT(s.dueAmount)}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  )}
                </div>
              )}

              {reportType === 'due' && (
                <div className="overflow-x-auto">
                  {dueCustomers.length === 0 ? (
                    <p className="px-5 py-10 text-center text-sm text-emerald-700 dark:text-emerald-400">
                      বর্তমানে কোনো কাস্টমারের কাছে বাকি নেই।
                    </p>
                  ) : (
                    <table className="w-full text-sm">
                      <thead className="bg-slate-50 dark:bg-slate-800/60 text-xs text-slate-500 border-b border-slate-100 dark:border-slate-800">
                        <tr>
                          <th className="text-left px-4 py-3 font-medium">কাস্টমার</th>
                          <th className="text-left px-4 py-3 font-medium">মোবাইল</th>
                          <th className="text-right px-4 py-3 font-medium">মোট কেনাকাটা</th>
                          <th className="text-right px-4 py-3 font-medium">মোট জমা</th>
                          <th className="text-right px-4 py-3 font-medium">বর্তমান বাকি</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                        {dueCustomers.map((c) => (
                          <tr key={c.id}>
                            <td className="px-4 py-3 font-medium">{c.name}</td>
                            <td className="px-4 py-3 font-money text-xs">{c.phone}</td>
                            <td className="px-4 py-3 text-right font-money whitespace-nowrap">
                              {formatBDT(c.totalPurchases)}
                            </td>
                            <td className="px-4 py-3 text-right text-emerald-700 dark:text-emerald-400 font-money whitespace-nowrap">
                              {formatBDT(c.totalPaid)}
                            </td>
                            <td className="px-4 py-3 text-right font-bold text-red-600 dark:text-red-400 font-money whitespace-nowrap">
                              {formatBDT(c.currentDue)}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  )}
                </div>
              )}

              {reportType === 'collection' && (
                <div className="overflow-x-auto">
                  {period.payments.length === 0 ? (
                    <p className="px-5 py-10 text-center text-sm text-slate-500 dark:text-slate-400">
                      এই সময়ে কোনো বাকি আদায়ের রেকর্ড নেই।
                    </p>
                  ) : (
                    <table className="w-full text-sm">
                      <thead className="bg-slate-50 dark:bg-slate-800/60 text-xs text-slate-500 border-b border-slate-100 dark:border-slate-800">
                        <tr>
                          <th className="text-left px-4 py-3 font-medium">তারিখ</th>
                          <th className="text-left px-4 py-3 font-medium">কাস্টমার</th>
                          <th className="text-left px-4 py-3 font-medium">পদ্ধতি</th>
                          <th className="text-right px-4 py-3 font-medium">জমা টাকা</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                        {period.payments.map((p) => (
                          <tr key={p.id}>
                            <td className="px-4 py-3 text-xs whitespace-nowrap">
                              {formatEnDateBn(p.date)}
                            </td>
                            <td className="px-4 py-3 font-medium">{p.customerName}</td>
                            <td className="px-4 py-3 text-xs">{paymentMethodLabel(p.method)}</td>
                            <td className="px-4 py-3 text-right font-bold text-emerald-700 dark:text-emerald-400 font-money whitespace-nowrap">
                              +{formatBDT(p.amount)}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  )}
                </div>
              )}
            </section>
          </div>
        )}
      </div>

      {/* Dedicated Print / PDF A4 Bengali Report Layout */}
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
            <p className="font-bold text-sm">{activeTitleForPrint}</p>
            <p>তৈরির তারিখ: {formatEnDateBn(today)}</p>
            <p>{getBanglaDate(today)}</p>
          </div>
        </div>

        <table className="mb-5">
          <thead>
            <tr>
              <th className="text-center">মোট বিক্রি</th>
              <th className="text-center">বিক্রিতে নগদ</th>
              <th className="text-center">বাকি বিক্রি</th>
              <th className="text-center">পুরোনো বাকি আদায়</th>
              <th className="text-center">মোট নগদ প্রাপ্তি</th>
              <th className="text-center">সর্বমোট পাওনা</th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <td className="text-center font-bold">{formatBDT(activePeriodForPrint.totalSales)}</td>
              <td className="text-center">{formatBDT(activePeriodForPrint.totalCashFromSales)}</td>
              <td className="text-center text-red-700">{formatBDT(activePeriodForPrint.totalDueSales)}</td>
              <td className="text-center text-emerald-700">{formatBDT(activePeriodForPrint.totalDueCollected)}</td>
              <td className="text-center font-bold text-emerald-700">{formatBDT(activePeriodForPrint.totalCashReceived)}</td>
              <td className="text-center font-bold text-red-700">{formatBDT(totalOutstandingDue)}</td>
            </tr>
          </tbody>
        </table>

        {activePeriodForPrint.sales.length > 0 && (
          <div className="mb-5">
            <h2 className="text-sm font-bold mb-2">বিক্রির তালিকা</h2>
            <table>
              <thead>
                <tr>
                  <th className="text-left">তারিখ</th>
                  <th className="text-left">কাস্টমার</th>
                  <th className="text-left">বিবরণ</th>
                  <th className="text-right">মোট</th>
                  <th className="text-right">নগদ</th>
                  <th className="text-right">বাকি</th>
                </tr>
              </thead>
              <tbody>
                {activePeriodForPrint.sales.map((s) => (
                  <tr key={s.id}>
                    <td>{formatEnDateBn(s.date)}</td>
                    <td>{s.customerName}</td>
                    <td>{s.description}</td>
                    <td className="text-right">{formatBDT(s.total)}</td>
                    <td className="text-right">{formatBDT(s.paidAmount)}</td>
                    <td className="text-right">{formatBDT(s.dueAmount)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {activePeriodForPrint.payments.length > 0 && (
          <div className="mb-5">
            <h2 className="text-sm font-bold mb-2">বাকি আদায়ের তালিকা</h2>
            <table>
              <thead>
                <tr>
                  <th className="text-left">তারিখ</th>
                  <th className="text-left">কাস্টমার</th>
                  <th className="text-left">পদ্ধতি</th>
                  <th className="text-right">জমা টাকা</th>
                </tr>
              </thead>
              <tbody>
                {activePeriodForPrint.payments.map((p) => (
                  <tr key={p.id}>
                    <td>{formatEnDateBn(p.date)}</td>
                    <td>{p.customerName}</td>
                    <td>{paymentMethodLabel(p.method)}</td>
                    <td className="text-right">{formatBDT(p.amount)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {dueCustomers.length > 0 && (
          <div>
            <h2 className="text-sm font-bold mb-2">বর্তমান বাকি তালিকা</h2>
            <table>
              <thead>
                <tr>
                  <th className="text-left">কাস্টমার</th>
                  <th className="text-left">মোবাইল</th>
                  <th className="text-right">বর্তমান বাকি</th>
                </tr>
              </thead>
              <tbody>
                {dueCustomers.map((c) => (
                  <tr key={c.id}>
                    <td>{c.name}</td>
                    <td>{c.phone}</td>
                    <td className="text-right font-bold">{formatBDT(c.currentDue)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        <p className="mt-6 text-center text-xs text-slate-600">{settings.footerNote}</p>
      </div>
    </div>
  );
}
