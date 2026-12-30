import {useState} from 'react';
import {ArrowLeft, KeyRound, Lock, ShieldCheck} from 'lucide-react';
import {generateSalt, hashPin, verifyPin} from '../utils/crypto';
import {toEnDigits} from '../utils/bengali';

interface AdminAuthScreenProps {
  hasPin: boolean;
  pinHash: string;
  pinSalt: string;
  shopName: string;
  onAuthenticated: () => void;
  onSetupPin: (pinHash: string, pinSalt: string) => Promise<void>;
}

export function AdminAuthScreen({
  hasPin,
  pinHash,
  pinSalt,
  shopName,
  onAuthenticated,
  onSetupPin,
}: AdminAuthScreenProps) {
  const [pin, setPin] = useState('');
  const [confirmPin, setConfirmPin] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (busy) return;
    const cleanPin = toEnDigits(pin).trim();

    if (!/^\d{4,8}$/.test(cleanPin)) {
      setError('অনুগ্রহ করে ৪ থেকে ৮ সংখ্যার একটি ডিজিটাল পিন (PIN) লিখুন।');
      return;
    }

    setBusy(true);
    setError('');
    try {
      if (!hasPin) {
        const cleanConfirm = toEnDigits(confirmPin).trim();
        if (cleanPin !== cleanConfirm) {
          setError('দুটি পিন মিলছে না। আবার সঠিকভাবে লিখুন।');
          return;
        }
        const salt = generateSalt();
        const hashed = await hashPin(cleanPin, salt);
        await onSetupPin(hashed, salt);
        onAuthenticated();
      } else {
        const ok = await verifyPin(cleanPin, pinSalt, pinHash);
        if (!ok) {
          setError('ভুল পিন নম্বর! সঠিক এডমিন পিন দিয়ে চেষ্টা করুন।');
          setPin('');
          return;
        }
        onAuthenticated();
      }
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="min-h-dvh bg-[#0B1120] text-slate-100 flex items-center justify-center p-4">
      <div className="w-full max-w-md rounded-2xl bg-slate-900 border border-slate-800 shadow-2xl p-6 sm:p-8">
        <div className="flex flex-col items-center text-center">
          <div className="w-14 h-14 rounded-2xl bg-blue-600/20 border border-blue-500/30 text-blue-400 flex items-center justify-center">
            {hasPin ? <Lock className="w-7 h-7" /> : <ShieldCheck className="w-7 h-7" />}
          </div>
          <h1 className="mt-4 text-xl sm:text-2xl font-bold text-white">
            {hasPin ? 'এডমিন প্যানেল লগইন' : 'এডমিন পিন সেট করুন'}
          </h1>
          <p className="mt-1.5 text-sm text-slate-400 leading-relaxed">
            {hasPin
              ? `${shopName} — সকল নিয়ন্ত্রণ অ্যাক্সেস করতে আপনার এডমিন পিন দিন।`
              : `${shopName}-এর আলাদা এডমিন প্যানেল সুরক্ষিত রাখতে প্রথমবার একটি ৪–৮ সংখ্যার পিন তৈরি করুন।`}
          </p>
        </div>

        <form onSubmit={handleSubmit} className="mt-6 space-y-4">
          {error && (
            <div className="p-3 rounded-xl bg-red-950/60 border border-red-900 text-sm text-red-300">
              {error}
            </div>
          )}

          <div>
            <label className="block text-xs font-medium text-slate-300 mb-1.5">
              {hasPin ? 'এডমিন পিন (PIN)' : 'নতুন পিন (৪–৮ সংখ্যা)'}
            </label>
            <div className="relative">
              <KeyRound className="w-4 h-4 text-slate-500 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="password"
                inputMode="numeric"
                maxLength={8}
                value={pin}
                onChange={(e) => setPin(e.target.value)}
                placeholder="••••"
                autoFocus
                className="w-full min-h-[48px] pl-10 pr-4 rounded-xl border border-slate-700 bg-slate-950 text-white text-lg tracking-[0.35em] font-money focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>
          </div>

          {!hasPin && (
            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1.5">
                পিন পুনরায় লিখুন
              </label>
              <div className="relative">
                <KeyRound className="w-4 h-4 text-slate-500 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="password"
                  inputMode="numeric"
                  maxLength={8}
                  value={confirmPin}
                  onChange={(e) => setConfirmPin(e.target.value)}
                  placeholder="••••"
                  className="w-full min-h-[48px] pl-10 pr-4 rounded-xl border border-slate-700 bg-slate-950 text-white text-lg tracking-[0.35em] font-money focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>
            </div>
          )}

          <button
            type="submit"
            disabled={busy}
            className="w-full min-h-[48px] rounded-xl bg-blue-600 hover:bg-blue-500 disabled:opacity-60 text-white text-sm font-semibold transition-colors"
          >
            {busy
              ? 'যাচাই হচ্ছে...'
              : hasPin
                ? 'এডমিন প্যানেলে প্রবেশ করুন'
                : 'পিন সেট করে প্রবেশ করুন'}
          </button>
        </form>

        <p className="mt-4 text-[11px] text-slate-500 text-center leading-relaxed">
          পিনটি এনক্রিপ্টেড (Salted SHA-256) অবস্থায় আপনার ডিভাইসের অফলাইন ডাটাবেজে সংরক্ষিত থাকে।
        </p>

        <div className="mt-5 pt-4 border-t border-slate-800 text-center">
          <a
            href="/"
            className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-400 hover:text-white transition-colors"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            মূল দোকান হিসাব অ্যাপে ফিরে যান
          </a>
        </div>
      </div>
    </div>
  );
}
