import {useRef, useState} from 'react';
import {
  Download,
  History,
  KeyRound,
  Lock,
  Sparkles,
  Trash2,
  Upload,
} from 'lucide-react';
import type {AdminConfig, AuditLogEntry, Customer, Payment, Sale, ShopSettings} from '../types';
import {formatEnDateBn, formatTimeBn, toBnDigits, toEnDigits} from '../utils/bengali';
import {exportBackupJson} from '../utils/export';
import {validateBackupJson} from '../db/database';
import {generateSalt, hashPin, verifyPin} from '../utils/crypto';
import {PWAInstallButton} from '../components/PWAInstallButton';

interface AdminDatabaseTabProps {
  customers: Customer[];
  sales: Sale[];
  payments: Payment[];
  settings: ShopSettings;
  adminConfig: AdminConfig;
  auditLogs: AuditLogEntry[];
  onRestoreBackup: (data: {
    customers: Customer[];
    sales: Sale[];
    payments: Payment[];
    settings: ShopSettings;
    adminConfig?: AdminConfig;
    auditLogs?: AuditLogEntry[];
  }) => Promise<void>;
  onChangePin: (newHash: string, newSalt: string) => Promise<void>;
  onClearLogs: () => void;
  onLoadDemo: () => void;
  onResetAll: () => void;
  onLockAdmin: () => void;
  onToast: (text: string, tone?: 'success' | 'error' | 'info') => void;
}

const LOG_CATEGORY_LABELS: Record<string, string> = {
  control: 'নিয়ন্ত্রণ',
  customer: 'কাস্টমার',
  sale: 'বিক্রি',
  payment: 'আদায়',
  branding: 'ব্র্যান্ডিং',
  security: 'নিরাপত্তা',
  system: 'সিস্টেম',
};

export function AdminDatabaseTab({
  customers,
  sales,
  payments,
  settings,
  adminConfig,
  auditLogs,
  onRestoreBackup,
  onChangePin,
  onClearLogs,
  onLoadDemo,
  onResetAll,
  onLockAdmin,
  onToast,
}: AdminDatabaseTabProps) {
  const fileRef = useRef<HTMLInputElement>(null);
  const [oldPin, setOldPin] = useState('');
  const [newPin, setNewPin] = useState('');
  const [confirmNewPin, setConfirmNewPin] = useState('');
  const [pinBusy, setPinBusy] = useState(false);

  const handleFullBackup = () => {
    exportBackupJson({customers, sales, payments, settings, adminConfig, auditLogs});
    onToast('সম্পূর্ণ সিস্টেম ব্যাকআপ (এডমিন সেটিংস ও লগসহ) ডাউনলোড হয়েছে।', 'success');
  };

  const handleRestoreFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const validated = validateBackupJson(text);
      await onRestoreBackup(validated.data);
      onToast('সম্পূর্ণ ব্যাকআপ রিস্টোর করা হয়েছে।', 'success');
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'ব্যাকআপ ফাইল পড়া যায়নি।', 'error');
    } finally {
      e.target.value = '';
    }
  };

  const handlePinChange = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanOld = toEnDigits(oldPin).trim();
    const cleanNew = toEnDigits(newPin).trim();
    const cleanConf = toEnDigits(confirmNewPin).trim();

    if (!/^\d{4,8}$/.test(cleanNew)) {
      onToast('নতুন পিন অবশ্যই ৪ থেকে ৮ সংখ্যার হতে হবে।', 'error');
      return;
    }
    if (cleanNew !== cleanConf) {
      onToast('নতুন পিন দুটি মিলছে না।', 'error');
      return;
    }

    setPinBusy(true);
    try {
      const ok = await verifyPin(cleanOld, adminConfig.pinSalt, adminConfig.pinHash);
      if (!ok) {
        onToast('বর্তমান পিন ভুল হয়েছে।', 'error');
        return;
      }
      const salt = generateSalt();
      const hash = await hashPin(cleanNew, salt);
      await onChangePin(hash, salt);
      setOldPin('');
      setNewPin('');
      setConfirmNewPin('');
    } finally {
      setPinBusy(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold text-white">ডেটাবেজ, নিরাপত্তা ও লগ</h1>
          <p className="text-sm text-slate-400 mt-0.5">
            সম্পূর্ণ ব্যাকআপ, রিস্টোর, এডমিন পিন পরিবর্তন ও কার্যক্রমের ইতিহাস।
          </p>
        </div>
        <button
          type="button"
          onClick={onLockAdmin}
          className="min-h-[42px] px-4 rounded-xl border border-slate-700 bg-slate-800 hover:bg-slate-700 text-sm font-semibold text-white inline-flex items-center justify-center gap-2 whitespace-nowrap"
        >
          <Lock className="w-4 h-4" />
          এডমিন লক করুন
        </button>
      </div>

      {/* Standalone Admin App Install */}
      <section className="rounded-2xl bg-slate-900 border border-slate-800 p-5 space-y-3">
        <h2 className="text-base font-semibold text-white">আলাদা এডমিন অ্যাপ ইনস্টল</h2>
        <p className="text-xs text-slate-400 leading-relaxed">
          এই এডমিন প্যানেলটি আলাদা অ্যাপ হিসেবে ফোনের বা কম্পিউটারের হোম স্ক্রিনে ইনস্টল করা যাবে। সরাসরি URL: <code className="text-blue-300">/admin.html</code>
        </p>
        <div className="max-w-xs">
          <PWAInstallButton />
        </div>
      </section>

      {/* Full System Backup & Restore */}
      <section className="rounded-2xl bg-slate-900 border border-slate-800 p-5 space-y-4">
        <div>
          <h2 className="text-base font-semibold text-white">সিস্টেম ব্যাকআপ ও রিস্টোর</h2>
          <p className="text-xs text-slate-400 mt-1 tabular-nums">
            মোট ডেটা: {toBnDigits(customers.length)} জন কাস্টমার · {toBnDigits(sales.length)}টি বিক্রি · {toBnDigits(payments.length)}টি আদায় · {toBnDigits(auditLogs.length)}টি অডিট লগ
          </p>
        </div>
        <div className="flex flex-wrap gap-2.5">
          <button
            type="button"
            onClick={handleFullBackup}
            className="min-h-[44px] px-4 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-sm font-semibold inline-flex items-center gap-2"
          >
            <Download className="w-4 h-4" />
            সম্পূর্ণ ব্যাকআপ ডাউনলোড
          </button>
          <input
            ref={fileRef}
            type="file"
            accept="application/json,.json"
            onChange={handleRestoreFile}
            className="hidden"
          />
          <button
            type="button"
            onClick={() => fileRef.current?.click()}
            className="min-h-[44px] px-4 rounded-xl border border-slate-700 bg-slate-800 hover:bg-slate-700 text-white text-sm font-semibold inline-flex items-center gap-2"
          >
            <Upload className="w-4 h-4" />
            ব্যাকআপ রিস্টোর
          </button>
          <button
            type="button"
            onClick={onLoadDemo}
            className="min-h-[44px] px-4 rounded-xl border border-blue-800 bg-blue-950/60 hover:bg-blue-900/60 text-blue-300 text-sm font-semibold inline-flex items-center gap-2"
          >
            <Sparkles className="w-4 h-4" />
            নমুনা ডেটা লোড
          </button>
        </div>

        <div className="pt-4 border-t border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <p className="text-sm font-semibold text-red-400">সম্পূর্ণ ডেটাবেজ রিসেট</p>
            <p className="text-xs text-slate-400">
              সকল কাস্টমার, বিক্রি, জমা মুছে খালি করবে (এডমিন পিন অপরিবর্তিত থাকবে)।
            </p>
          </div>
          <button
            type="button"
            onClick={onResetAll}
            className="min-h-[42px] px-4 rounded-xl bg-red-950/70 hover:bg-red-900/80 border border-red-800 text-red-300 text-sm font-semibold inline-flex items-center justify-center gap-1.5 whitespace-nowrap"
          >
            <Trash2 className="w-4 h-4" />
            সব ডেটা মুছুন
          </button>
        </div>
      </section>

      {/* Change Admin PIN */}
      <form
        onSubmit={handlePinChange}
        className="rounded-2xl bg-slate-900 border border-slate-800 p-5 space-y-4"
      >
        <div className="flex items-center gap-2.5">
          <KeyRound className="w-5 h-5 text-blue-400" />
          <h2 className="text-base font-semibold text-white">এডমিন পিন পরিবর্তন</h2>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <input
            type="password"
            inputMode="numeric"
            maxLength={8}
            value={oldPin}
            onChange={(e) => setOldPin(e.target.value)}
            placeholder="বর্তমান পিন"
            className="min-h-[44px] px-3.5 rounded-xl border border-slate-700 bg-slate-950 text-white font-money focus:outline-none focus:ring-2 focus:ring-blue-500"
          />
          <input
            type="password"
            inputMode="numeric"
            maxLength={8}
            value={newPin}
            onChange={(e) => setNewPin(e.target.value)}
            placeholder="নতুন পিন (৪–৮ সংখ্যা)"
            className="min-h-[44px] px-3.5 rounded-xl border border-slate-700 bg-slate-950 text-white font-money focus:outline-none focus:ring-2 focus:ring-blue-500"
          />
          <input
            type="password"
            inputMode="numeric"
            maxLength={8}
            value={confirmNewPin}
            onChange={(e) => setConfirmNewPin(e.target.value)}
            placeholder="পুনরায় নতুন পিন"
            className="min-h-[44px] px-3.5 rounded-xl border border-slate-700 bg-slate-950 text-white font-money focus:outline-none focus:ring-2 focus:ring-blue-500"
          />
        </div>
        <button
          type="submit"
          disabled={pinBusy}
          className="min-h-[42px] px-5 rounded-xl bg-blue-600 hover:bg-blue-500 disabled:opacity-60 text-white text-sm font-semibold"
        >
          {pinBusy ? 'আপডেট হচ্ছে...' : 'পিন পরিবর্তন করুন'}
        </button>
      </form>

      {/* Audit Log */}
      <section className="rounded-2xl bg-slate-900 border border-slate-800 overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-800 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <History className="w-5 h-5 text-blue-400" />
            <h2 className="text-base font-semibold text-white">অডিট লগ (কার্যক্রমের ইতিহাস)</h2>
          </div>
          {auditLogs.length > 0 && (
            <button
              type="button"
              onClick={onClearLogs}
              className="text-xs font-medium text-red-400 hover:text-red-300"
            >
              লগ মুছুন
            </button>
          )}
        </div>

        {auditLogs.length === 0 ? (
          <p className="px-5 py-10 text-center text-sm text-slate-400">
            এখনো কোনো এডমিন কার্যক্রম রেকর্ড হয়নি।
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-slate-950/60 text-xs text-slate-400 border-b border-slate-800">
                <tr>
                  <th className="text-left px-4 py-3 font-medium">সময়</th>
                  <th className="text-left px-4 py-3 font-medium">ধরন</th>
                  <th className="text-left px-4 py-3 font-medium">কার্যক্রম</th>
                  <th className="text-left px-4 py-3 font-medium hidden md:table-cell">বিস্তারিত</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800">
                {auditLogs.slice(0, 60).map((log) => {
                  const dt = new Date(log.timestamp);
                  const dStr = `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-${String(dt.getDate()).padStart(2, '0')}`;
                  const tStr = `${String(dt.getHours()).padStart(2, '0')}:${String(dt.getMinutes()).padStart(2, '0')}`;
                  return (
                    <tr key={log.id} className="hover:bg-slate-800/30">
                      <td className="px-4 py-3 text-xs text-slate-400 whitespace-nowrap">
                        {formatEnDateBn(dStr)} · {formatTimeBn(tStr)}
                      </td>
                      <td className="px-4 py-3 text-xs text-blue-300 whitespace-nowrap">
                        {LOG_CATEGORY_LABELS[log.category] ?? log.category}
                      </td>
                      <td className="px-4 py-3 text-sm font-medium text-white">
                        {log.action}
                        <p className="md:hidden text-xs text-slate-400 font-normal mt-0.5">
                          {log.details}
                        </p>
                      </td>
                      <td className="px-4 py-3 text-xs text-slate-400 hidden md:table-cell">
                        {log.details}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
