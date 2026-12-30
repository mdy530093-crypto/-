import {useEffect, useMemo, useRef, useState} from 'react';
import {HandCoins, X} from 'lucide-react';
import type {CustomerSummary, Payment, PaymentMethod} from '../types';
import {PAYMENT_METHOD_LABELS} from '../types';
import {
  formatBDT,
  generateId,
  getCurrentLocalTime,
  getTodayLocalDate,
  parseNumericInput,
  roundMoney,
} from '../utils/bengali';

interface PaymentModalProps {
  open: boolean;
  customers: CustomerSummary[];
  initialPayment?: Payment | null;
  defaultCustomerId?: string | null;
  onClose: () => void;
  onSave: (data: {
    id?: string;
    idempotencyKey: string;
    customerId: string;
    customerName: string;
    amount: number;
    date: string;
    time: string;
    method: PaymentMethod;
    note: string;
  }) => Promise<void>;
}

const METHODS: PaymentMethod[] = ['cash', 'bkash', 'other'];

export function PaymentModal({
  open,
  customers,
  initialPayment,
  defaultCustomerId,
  onClose,
  onSave,
}: PaymentModalProps) {
  const [customerId, setCustomerId] = useState('');
  const [amountRaw, setAmountRaw] = useState('');
  const [date, setDate] = useState(getTodayLocalDate());
  const [time, setTime] = useState(getCurrentLocalTime());
  const [method, setMethod] = useState<PaymentMethod>('cash');
  const [note, setNote] = useState('');
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const [idempotencyKey, setIdempotencyKey] = useState('');
  const submittingRef = useRef(false);

  const dueCustomers = useMemo(
    () =>
      customers
        .filter((c) => c.currentDue > 0 || c.id === defaultCustomerId || c.id === initialPayment?.customerId)
        .sort((a, b) => b.currentDue - a.currentDue),
    [customers, defaultCustomerId, initialPayment],
  );

  useEffect(() => {
    if (!open) return;
    if (initialPayment) {
      setCustomerId(initialPayment.customerId);
      setAmountRaw(String(initialPayment.amount));
      setDate(initialPayment.date);
      setTime(initialPayment.time || getCurrentLocalTime());
      setMethod(initialPayment.method);
      setNote(initialPayment.note ?? '');
      setIdempotencyKey(initialPayment.idempotencyKey);
    } else {
      const initialId =
        defaultCustomerId ??
        customers
          .filter((c) => c.currentDue > 0)
          .sort((a, b) => b.currentDue - a.currentDue)[0]?.id ??
        '';
      setCustomerId(initialId);
      setAmountRaw('');
      setDate(getTodayLocalDate());
      setTime(getCurrentLocalTime());
      setMethod('cash');
      setNote('');
      setIdempotencyKey(generateId('idem_pay'));
    }
    setError('');
    setSaving(false);
    submittingRef.current = false;
  }, [open, initialPayment, defaultCustomerId, customers]);

  const selectedCustomer = useMemo(
    () => customers.find((c) => c.id === customerId) ?? null,
    [customers, customerId],
  );

  // When editing an existing payment, add back its old amount to compute allowed max
  const maxPayable = useMemo(() => {
    if (!selectedCustomer) return 0;
    if (initialPayment && initialPayment.customerId === selectedCustomer.id) {
      return roundMoney(selectedCustomer.currentDue + initialPayment.amount);
    }
    return selectedCustomer.currentDue;
  }, [selectedCustomer, initialPayment]);

  const amountNum = useMemo(
    () => Math.max(0, roundMoney(parseNumericInput(amountRaw))),
    [amountRaw],
  );

  const remainingDue = useMemo(
    () => Math.max(0, roundMoney(maxPayable - amountNum)),
    [maxPayable, amountNum],
  );

  const exceedsDue = amountNum > maxPayable && maxPayable >= 0;

  if (!open) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submittingRef.current) return;

    if (!selectedCustomer) {
      setError('বাকি আদায়ের জন্য একজন কাস্টমার নির্বাচন করুন।');
      return;
    }
    if (amountNum <= 0) {
      setError('জমা টাকার পরিমাণ সঠিকভাবে লিখুন।');
      return;
    }
    if (amountNum > maxPayable) {
      setError(`জমা টাকা বর্তমান বাকি (${formatBDT(maxPayable)})-এর বেশি হতে পারবে না।`);
      return;
    }

    submittingRef.current = true;
    setSaving(true);
    setError('');
    try {
      await onSave({
        id: initialPayment?.id,
        idempotencyKey: idempotencyKey || generateId('idem_pay'),
        customerId: selectedCustomer.id,
        customerName: selectedCustomer.name,
        amount: amountNum,
        date: date || getTodayLocalDate(),
        time: time || getCurrentLocalTime(),
        method,
        note: note.trim(),
      });
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'জমা সংরক্ষণ করা যায়নি।');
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
      <div className="w-full sm:max-w-lg rounded-t-3xl sm:rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-2xl max-h-[92dvh] flex flex-col animate-sheet-up">
        <div className="w-10 h-1 bg-slate-300 dark:bg-slate-700 rounded-full mx-auto mt-2.5 sm:hidden" />
        <div className="flex items-center justify-between px-5 py-4 border-b border-slate-100 dark:border-slate-800">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-400 flex items-center justify-center">
              <HandCoins className="w-5 h-5" />
            </div>
            <h2 className="text-lg font-semibold text-slate-900 dark:text-slate-100">
              {initialPayment ? 'জমা সম্পাদনা করুন' : 'টাকা জমা / বাকি আদায়'}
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

          {dueCustomers.length === 0 ? (
            <div className="p-5 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-900 text-center">
              <p className="text-sm font-medium text-emerald-800 dark:text-emerald-300">
                বর্তমানে কোনো কাস্টমারের কাছে বাকি নেই।
              </p>
            </div>
          ) : (
            <>
              <div>
                <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                  কাস্টমার নির্বাচন করুন <span className="text-red-600">*</span>
                </label>
                <select
                  value={customerId}
                  onChange={(e) => setCustomerId(e.target.value)}
                  disabled={!!initialPayment}
                  className="w-full min-h-[46px] px-3.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-emerald-600 disabled:opacity-70"
                >
                  <option value="">কাস্টমার বাছাই করুন</option>
                  {dueCustomers.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name} — বাকি {formatBDT(c.currentDue)}
                    </option>
                  ))}
                </select>
              </div>

              {selectedCustomer && (
                <div className="rounded-xl p-3.5 bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 flex items-center justify-between">
                  <div>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      {initialPayment ? 'সম্পাদনার আগে সর্বোচ্চ জমা' : 'বর্তমান মোট বাকি'}
                    </p>
                    <p className="text-lg font-bold text-red-600 dark:text-red-400 font-money">
                      {formatBDT(maxPayable)}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setAmountRaw(String(maxPayable))}
                    className="min-h-[38px] px-3 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold"
                  >
                    পুরো বাকি জমা
                  </button>
                </div>
              )}

              <div>
                <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                  কত টাকা জমা দিয়েছে (৳) <span className="text-red-600">*</span>
                </label>
                <input
                  type="text"
                  inputMode="decimal"
                  value={amountRaw}
                  onChange={(e) => setAmountRaw(e.target.value)}
                  placeholder="০"
                  className="w-full min-h-[48px] px-3.5 rounded-xl border border-emerald-300 dark:border-emerald-800 bg-white dark:bg-slate-950 text-emerald-700 dark:text-emerald-400 text-xl font-bold font-money focus:outline-none focus:ring-2 focus:ring-emerald-600"
                />
                {selectedCustomer && amountNum > 0 && !exceedsDue && (
                  <p className="mt-1.5 text-xs text-slate-600 dark:text-slate-300">
                    জমার পর বাকি থাকবে:{' '}
                    <span className="font-semibold text-red-600 dark:text-red-400 font-money">
                      {formatBDT(remainingDue)}
                    </span>
                  </p>
                )}
                {exceedsDue && (
                  <p className="mt-1.5 text-xs font-medium text-red-600 dark:text-red-400">
                    জমা টাকা বাকির চেয়ে বেশি হতে পারবে না।
                  </p>
                )}
              </div>

              <div>
                <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                  পেমেন্ট পদ্ধতি
                </label>
                <div className="grid grid-cols-3 gap-2">
                  {METHODS.map((m) => (
                    <button
                      key={m}
                      type="button"
                      onClick={() => setMethod(m)}
                      className={`min-h-[42px] rounded-xl text-sm font-medium border transition-colors ${
                        method === m
                          ? 'bg-emerald-600 text-white border-emerald-600'
                          : 'bg-white dark:bg-slate-950 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800'
                      }`}
                    >
                      {PAYMENT_METHOD_LABELS[m]}
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                    তারিখ
                  </label>
                  <input
                    type="date"
                    value={date}
                    onChange={(e) => setDate(e.target.value)}
                    className="w-full min-h-[44px] px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-600"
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
                    className="w-full min-h-[44px] px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-600"
                  />
                </div>
              </div>

              <div>
                <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                  নোট (ঐচ্ছিক)
                </label>
                <input
                  type="text"
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  placeholder="যেমন: বিকাশ ট্রানজেকশন নম্বর বা মন্তব্য"
                  className="w-full min-h-[44px] px-3.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-emerald-600"
                />
              </div>
            </>
          )}

          <div className="pt-2 pb-safe flex items-center gap-3">
            <button
              type="button"
              onClick={onClose}
              className="flex-1 min-h-[48px] rounded-xl border border-slate-200 dark:border-slate-700 text-sm font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
            >
              বাতিল
            </button>
            {dueCustomers.length > 0 && (
              <button
                type="submit"
                disabled={saving || exceedsDue || !selectedCustomer}
                className="flex-[1.6] min-h-[48px] rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 text-white text-sm font-semibold transition-colors"
              >
                {saving ? 'সংরক্ষণ হচ্ছে...' : initialPayment ? 'জমা আপডেট করুন' : 'জমা সংরক্ষণ করুন'}
              </button>
            )}
          </div>
        </form>
      </div>
    </div>
  );
}
