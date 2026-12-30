import {useEffect, useMemo, useRef, useState} from 'react';
import {ReceiptText, UserPlus, X} from 'lucide-react';
import type {CustomerSummary, Sale} from '../types';
import {WALK_IN_LABEL} from '../types';
import {
  formatBDT,
  generateId,
  getCurrentLocalTime,
  getTodayLocalDate,
  parseNumericInput,
  roundMoney,
} from '../utils/bengali';

interface SaleModalProps {
  open: boolean;
  customers: CustomerSummary[];
  initialSale?: Sale | null;
  defaultCustomerId?: string | null;
  onClose: () => void;
  onQuickAddCustomer: () => void;
  onSave: (data: {
    id?: string;
    idempotencyKey: string;
    customerId: string | null;
    customerName: string;
    description: string;
    date: string;
    time: string;
    total: number;
    paidAmount: number;
    dueAmount: number;
    note: string;
  }) => Promise<void>;
}

export function SaleModal({
  open,
  customers,
  initialSale,
  defaultCustomerId,
  onClose,
  onQuickAddCustomer,
  onSave,
}: SaleModalProps) {
  const [customerId, setCustomerId] = useState<string>('walk-in');
  const [description, setDescription] = useState('');
  const [date, setDate] = useState(getTodayLocalDate());
  const [time, setTime] = useState(getCurrentLocalTime());
  const [totalRaw, setTotalRaw] = useState('');
  const [paidRaw, setPaidRaw] = useState('');
  const [note, setNote] = useState('');
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const [idempotencyKey, setIdempotencyKey] = useState('');
  const submittingRef = useRef(false);

  const prevOpenRef = useRef(false);

  useEffect(() => {
    if (!open) {
      prevOpenRef.current = false;
      return;
    }
    const justOpened = !prevOpenRef.current;
    prevOpenRef.current = true;

    if (!justOpened) {
      if (defaultCustomerId && !initialSale) {
        setCustomerId(defaultCustomerId);
      }
      return;
    }

    if (initialSale) {
      setCustomerId(initialSale.customerId ?? 'walk-in');
      setDescription(initialSale.description);
      setDate(initialSale.date);
      setTime(initialSale.time || getCurrentLocalTime());
      setTotalRaw(String(initialSale.total));
      setPaidRaw(String(initialSale.paidAmount));
      setNote(initialSale.note ?? '');
      setIdempotencyKey(initialSale.idempotencyKey);
    } else {
      setCustomerId(defaultCustomerId ?? 'walk-in');
      setDescription('');
      setDate(getTodayLocalDate());
      setTime(getCurrentLocalTime());
      setTotalRaw('');
      setPaidRaw('');
      setNote('');
      setIdempotencyKey(generateId('idem_sale'));
    }
    setError('');
    setSaving(false);
    submittingRef.current = false;
  }, [open, initialSale, defaultCustomerId]);

  const totalNum = useMemo(() => Math.max(0, roundMoney(parseNumericInput(totalRaw))), [totalRaw]);
  const paidNum = useMemo(() => Math.max(0, roundMoney(parseNumericInput(paidRaw))), [paidRaw]);
  const calculatedDue = useMemo(
    () => Math.max(0, roundMoney(totalNum - paidNum)),
    [totalNum, paidNum],
  );
  const isWalkIn = customerId === 'walk-in';
  const overpaid = paidNum > totalNum && totalNum > 0;

  const selectedCustomer = useMemo(
    () => customers.find((c) => c.id === customerId) ?? null,
    [customers, customerId],
  );

  if (!open) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submittingRef.current) return;

    if (totalNum <= 0) {
      setError('মোট বিক্রির টাকা সঠিকভাবে লিখুন (শূন্যের বেশি)।');
      return;
    }

    const effectivePaid = isWalkIn ? totalNum : paidNum;

    if (effectivePaid < 0) {
      setError('জমা টাকা ঋণাত্মক হতে পারবে না।');
      return;
    }

    if (effectivePaid > totalNum) {
      setError('নগদ জমা মোট বিক্রির চেয়ে বেশি হতে পারবে না।');
      return;
    }

    if (isWalkIn && calculatedDue > 0 && paidRaw.trim() !== '') {
      setError('বাকি বিক্রি করতে চাইলে তালিকা থেকে কাস্টমার নির্বাচন করুন।');
      return;
    }

    const finalCustomerId = isWalkIn ? null : customerId;
    const finalCustomerName = isWalkIn
      ? WALK_IN_LABEL
      : selectedCustomer?.name ?? initialSale?.customerName ?? 'কাস্টমার';

    submittingRef.current = true;
    setSaving(true);
    setError('');
    try {
      await onSave({
        id: initialSale?.id,
        idempotencyKey: idempotencyKey || generateId('idem_sale'),
        customerId: finalCustomerId,
        customerName: finalCustomerName,
        description: description.trim() || 'পণ্য বিক্রি',
        date: date || getTodayLocalDate(),
        time: time || getCurrentLocalTime(),
        total: totalNum,
        paidAmount: effectivePaid,
        dueAmount: Math.max(0, roundMoney(totalNum - effectivePaid)),
        note: note.trim(),
      });
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'বিক্রি সংরক্ষণ করা যায়নি।');
    } finally {
      setSaving(false);
      submittingRef.current = false;
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-950/60 backdrop-blur-xs sm:p-4 no-print"
      role="dialog"
      aria-modal="true"
    >
      <div className="w-full sm:max-w-lg rounded-t-3xl sm:rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-2xl max-h-[94dvh] flex flex-col animate-sheet-up">
        <div className="w-10 h-1 bg-slate-300 dark:bg-slate-700 rounded-full mx-auto mt-2.5 sm:hidden" />
        <div className="flex items-center justify-between px-5 py-4 border-b border-slate-100 dark:border-slate-800">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-blue-50 text-blue-700 dark:bg-blue-950/60 dark:text-blue-400 flex items-center justify-center">
              <ReceiptText className="w-5 h-5" />
            </div>
            <h2 className="text-lg font-semibold text-slate-900 dark:text-slate-100">
              {initialSale ? 'বিক্রি সম্পাদনা করুন' : 'নতুন বিক্রি এন্ট্রি'}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="বন্ধ করুন"
            className="min-w-[40px] min-h-[40px] flex items-center justify-center rounded-xl text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="overflow-y-auto px-5 py-4 space-y-4">
          {error && (
            <div className="p-3 rounded-xl bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-900 text-sm text-red-700 dark:text-red-300">
              {error}
            </div>
          )}

          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label className="text-sm font-medium text-slate-700 dark:text-slate-300">
                কাস্টমার নির্বাচন করুন
              </label>
              <button
                type="button"
                onClick={onQuickAddCustomer}
                className="inline-flex items-center gap-1 text-xs font-semibold text-blue-700 dark:text-blue-400 hover:underline"
              >
                <UserPlus className="w-3.5 h-3.5" />
                নতুন কাস্টমার
              </button>
            </div>
            <select
              value={customerId}
              onChange={(e) => {
                const next = e.target.value;
                setCustomerId(next);
                if (next === 'walk-in' && totalNum > 0) {
                  setPaidRaw(String(totalNum));
                }
              }}
              className="w-full min-h-[46px] px-3.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-600"
            >
              <option value="walk-in">নগদ কাস্টমার (সরাসরি নগদ বিক্রি)</option>
              {customers.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name} — {c.phone} {c.currentDue > 0 ? `(বাকি ${formatBDT(c.currentDue)})` : ''}
                </option>
              ))}
            </select>
            {selectedCustomer && selectedCustomer.currentDue > 0 && (
              <p className="mt-1.5 text-xs text-slate-500 dark:text-slate-400">
                পূর্বের বাকি:{' '}
                <span className="font-semibold text-red-600 dark:text-red-400 tabular-nums">
                  {formatBDT(selectedCustomer.currentDue)}
                </span>
              </p>
            )}
          </div>

          <div>
            <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1.5">
              পণ্যের বিবরণ
            </label>
            <input
              type="text"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="যেমন: চাল ২৫ কেজি, তেল ৫ লিটার"
              className="w-full min-h-[46px] px-3.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-600"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                মোট বিক্রি (৳) <span className="text-red-600">*</span>
              </label>
              <input
                type="text"
                inputMode="decimal"
                value={totalRaw}
                onChange={(e) => {
                  const val = e.target.value;
                  setTotalRaw(val);
                  if (isWalkIn) {
                    setPaidRaw(val);
                  }
                }}
                placeholder="০"
                className="w-full min-h-[48px] px-3.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 text-lg font-semibold font-money focus:outline-none focus:ring-2 focus:ring-blue-600"
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                নগদ দিয়েছে (৳)
              </label>
              <input
                type="text"
                inputMode="decimal"
                value={isWalkIn ? totalRaw : paidRaw}
                onChange={(e) => setPaidRaw(e.target.value)}
                disabled={isWalkIn}
                placeholder="০"
                className="w-full min-h-[48px] px-3.5 rounded-xl border border-emerald-300 dark:border-emerald-800 bg-white dark:bg-slate-950 text-emerald-700 dark:text-emerald-400 text-lg font-semibold font-money focus:outline-none focus:ring-2 focus:ring-emerald-600 disabled:opacity-70 disabled:bg-slate-50 dark:disabled:bg-slate-800/50"
              />
            </div>
          </div>

          {!isWalkIn && totalNum > 0 && (
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setPaidRaw(String(totalNum))}
                className="flex-1 min-h-[38px] rounded-lg border border-emerald-200 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/40 text-xs font-semibold text-emerald-700 dark:text-emerald-300 hover:bg-emerald-100 dark:hover:bg-emerald-900/50"
              >
                সম্পূর্ণ নগদ
              </button>
              <button
                type="button"
                onClick={() => setPaidRaw('0')}
                className="flex-1 min-h-[38px] rounded-lg border border-red-200 dark:border-red-800 bg-red-50 dark:bg-red-950/40 text-xs font-semibold text-red-700 dark:text-red-300 hover:bg-red-100 dark:hover:bg-red-900/50"
              >
                সম্পূর্ণ বাকি
              </button>
            </div>
          )}

          {/* Auto-calculated Due Display */}
          <div
            className={`rounded-xl p-3.5 border flex items-center justify-between ${
              overpaid
                ? 'bg-amber-50 border-amber-200 dark:bg-amber-950/40 dark:border-amber-900'
                : calculatedDue > 0 && !isWalkIn
                  ? 'bg-red-50 border-red-200 dark:bg-red-950/40 dark:border-red-900'
                  : 'bg-emerald-50 border-emerald-200 dark:bg-emerald-950/40 dark:border-emerald-900'
            }`}
          >
            <div>
              <p className="text-xs font-medium text-slate-600 dark:text-slate-300">
                {overpaid ? 'সতর্কতা: জমা টাকা বেশি' : 'স্বয়ংক্রিয় বাকি হিসাব'}
              </p>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                মোট বিক্রি − নগদ জমা = বাকি
              </p>
            </div>
            <p
              className={`text-xl font-bold font-money ${
                overpaid
                  ? 'text-amber-700 dark:text-amber-400'
                  : calculatedDue > 0 && !isWalkIn
                    ? 'text-red-600 dark:text-red-400'
                    : 'text-emerald-700 dark:text-emerald-400'
              }`}
            >
              {isWalkIn ? formatBDT(0) : formatBDT(calculatedDue)}
            </p>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                বিক্রির তারিখ
              </label>
              <input
                type="date"
                value={date}
                onChange={(e) => setDate(e.target.value)}
                className="w-full min-h-[44px] px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 text-sm focus:outline-none focus:ring-2 focus:ring-blue-600"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                সময়
              </label>
              <input
                type="time"
                value={time}
                onChange={(e) => setTime(e.target.value)}
                className="w-full min-h-[44px] px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 text-sm focus:outline-none focus:ring-2 focus:ring-blue-600"
              />
            </div>
          </div>

          <div>
            <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1.5">
              অতিরিক্ত নোট (ঐচ্ছিক)
            </label>
            <input
              type="text"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="কোনো মন্তব্য থাকলে লিখুন"
              className="w-full min-h-[44px] px-3.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-600"
            />
          </div>

          <div className="pt-2 pb-safe flex items-center gap-3">
            <button
              type="button"
              onClick={onClose}
              className="flex-1 min-h-[48px] rounded-xl border border-slate-200 dark:border-slate-700 text-sm font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
            >
              বাতিল
            </button>
            <button
              type="submit"
              disabled={saving || overpaid}
              className="flex-[1.6] min-h-[48px] rounded-xl bg-blue-700 hover:bg-blue-800 disabled:opacity-60 text-white text-sm font-semibold transition-colors"
            >
              {saving ? 'সংরক্ষণ হচ্ছে...' : initialSale ? 'বিক্রি আপডেট করুন' : 'বিক্রি সংরক্ষণ করুন'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
