import {useEffect, useState} from 'react';
import {Lock, Megaphone, Save, Shield, Sliders, Unlock} from 'lucide-react';
import type {AdminConfig, AdminFeatures} from '../types';
import {parseNumericInput, roundMoney} from '../utils/bengali';

interface AdminControlsTabProps {
  config: AdminConfig;
  onUpdateConfig: (next: AdminConfig, logAction: string, logDetails: string) => Promise<void>;
}

const FEATURE_ITEMS: {key: keyof AdminFeatures; title: string; description: string}[] = [
  {
    key: 'allowSalesEntry',
    title: 'নতুন বিক্রি এন্ট্রি',
    description: 'বন্ধ থাকলে দোকান অ্যাপ থেকে নতুন বিক্রি যোগ বা সম্পাদনা করা যাবে না।',
  },
  {
    key: 'allowDueCollection',
    title: 'টাকা জমা / বাকি আদায়',
    description: 'বন্ধ থাকলে পুরোনো বাকি আদায়ের নতুন এন্ট্রি নেওয়া যাবে না।',
  },
  {
    key: 'allowCustomerEdit',
    title: 'কাস্টমার যোগ ও সম্পাদনা',
    description: 'বন্ধ থাকলে দোকান অ্যাপ থেকে নতুন কাস্টমার তৈরি বা তথ্য পরিবর্তন করা যাবে না।',
  },
  {
    key: 'allowDeleteTransactions',
    title: 'লেনদেন ও কাস্টমার মুছে ফেলা',
    description: 'নিরাপত্তার জন্য বন্ধ রাখলে কর্মচারীরা কোনো হিসাব মুছে ফেলতে পারবে না।',
  },
  {
    key: 'allowExports',
    title: 'PDF ও Excel এক্সপোর্ট',
    description: 'বন্ধ থাকলে দোকান অ্যাপ থেকে রিপোর্ট ডাউনলোড বা প্রিন্ট করা যাবে না।',
  },
  {
    key: 'allowShopSettingsEdit',
    title: 'দোকান সেটিংস ও রিসেট অনুমতি',
    description: 'বন্ধ থাকলে দোকান অ্যাপ থেকে নাম, লোগো, ব্যাকআপ রিস্টোর বা রিসেট করা যাবে না।',
  },
];

function ToggleSwitch({
  checked,
  onChange,
  dangerWhenOn = false,
  label,
}: {
  checked: boolean;
  onChange: () => void;
  dangerWhenOn?: boolean;
  label: string;
}) {
  const activeBg = dangerWhenOn ? 'bg-red-600' : 'bg-emerald-600';
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      onClick={onChange}
      className={`relative w-12 h-7 rounded-full transition-colors shrink-0 ${
        checked ? activeBg : 'bg-slate-700'
      }`}
    >
      <span
        className={`absolute top-1 left-1 w-5 h-5 rounded-full bg-white shadow transition-transform ${
          checked ? 'translate-x-5' : 'translate-x-0'
        }`}
      />
    </button>
  );
}

export function AdminControlsTab({config, onUpdateConfig}: AdminControlsTabProps) {
  const [lockMsg, setLockMsg] = useState(config.lockMessage);
  const [announcement, setAnnouncement] = useState(config.announcement);
  const [maxSaleRaw, setMaxSaleRaw] = useState(
    config.limits.maxSingleSaleAmount > 0 ? String(config.limits.maxSingleSaleAmount) : '',
  );
  const [maxDueRaw, setMaxDueRaw] = useState(
    config.limits.maxCustomerDueLimit > 0 ? String(config.limits.maxCustomerDueLimit) : '',
  );

  useEffect(() => {
    setLockMsg(config.lockMessage);
    setAnnouncement(config.announcement);
    setMaxSaleRaw(
      config.limits.maxSingleSaleAmount > 0 ? String(config.limits.maxSingleSaleAmount) : '',
    );
    setMaxDueRaw(
      config.limits.maxCustomerDueLimit > 0 ? String(config.limits.maxCustomerDueLimit) : '',
    );
  }, [config]);

  const handleToggleLock = async () => {
    const nextLocked = !config.appLocked;
    await onUpdateConfig(
      {...config, appLocked: nextLocked, lockMessage: lockMsg.trim() || config.lockMessage},
      nextLocked ? 'অ্যাপ লক করা হয়েছে' : 'অ্যাপ পুনরায় চালু করা হয়েছে',
      nextLocked ? 'রক্ষণাবেক্ষণ মোড চালু করা হয়েছে।' : 'দোকান হিসাব অ্যাপ সবার জন্য চালু করা হয়েছে।',
    );
  };

  const handleSaveLockMessage = async () => {
    await onUpdateConfig(
      {...config, lockMessage: lockMsg.trim() || 'সাময়িক রক্ষণাবেক্ষণ চলছে।'},
      'লক বার্তা আপডেট',
      lockMsg.trim() || 'ডিফল্ট বার্তা',
    );
  };

  const handleSaveAnnouncement = async () => {
    await onUpdateConfig(
      {...config, announcement: announcement.trim()},
      'ঘোষণা বার্তা সংরক্ষণ',
      announcement.trim() || 'খালি বার্তা',
    );
  };

  const handleToggleAnnouncement = async () => {
    const next = !config.announcementEnabled;
    await onUpdateConfig(
      {...config, announcementEnabled: next, announcement: announcement.trim()},
      next ? 'ঘোষণা বার্তা চালু' : 'ঘোষণা বার্তা বন্ধ',
      announcement.trim() || 'ঘোষণা টগল পরিবর্তন',
    );
  };

  const handleToggleFeature = async (key: keyof AdminFeatures, title: string) => {
    const nextVal = !config.features[key];
    await onUpdateConfig(
      {
        ...config,
        features: {
          ...config.features,
          [key]: nextVal,
        },
      },
      `ফিচার ${nextVal ? 'চালু' : 'বন্ধ'}: ${title}`,
      `${title} অনুমতি ${nextVal ? 'দেওয়া হয়েছে' : 'বন্ধ করা হয়েছে'}।`,
    );
  };

  const handleSaveLimits = async (e: React.FormEvent) => {
    e.preventDefault();
    const maxSale = Math.max(0, roundMoney(parseNumericInput(maxSaleRaw)));
    const maxDue = Math.max(0, roundMoney(parseNumericInput(maxDueRaw)));
    await onUpdateConfig(
      {
        ...config,
        limits: {
          maxSingleSaleAmount: maxSale,
          maxCustomerDueLimit: maxDue,
        },
      },
      'লেনদেন সীমা আপডেট',
      `একক বিক্রি সীমা: ৳${maxSale || 'সীমাহীন'}, কাস্টমার বাকি সীমা: ৳${maxDue || 'সীমাহীন'}`,
    );
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl sm:text-2xl font-bold text-white">ফিচার ও নিরাপত্তা নিয়ন্ত্রণ</h1>
        <p className="text-sm text-slate-400 mt-0.5">
          এখান থেকে যেকোনো পরিবর্তন সাথে সাথে মূল দোকান হিসাব অ্যাপে কার্যকর হবে।
        </p>
      </div>

      {/* Maintenance / App Lock */}
      <section className="rounded-2xl bg-slate-900 border border-slate-800 p-5 space-y-4">
        <div className="flex items-start justify-between gap-4">
          <div className="flex items-start gap-3">
            <div
              className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${
                config.appLocked
                  ? 'bg-red-950/70 text-red-400 border border-red-800/60'
                  : 'bg-emerald-950/70 text-emerald-400 border border-emerald-800/60'
              }`}
            >
              {config.appLocked ? <Lock className="w-5 h-5" /> : <Unlock className="w-5 h-5" />}
            </div>
            <div>
              <h2 className="text-base font-semibold text-white">
                অ্যাপ লক / রক্ষণাবেক্ষণ মোড
              </h2>
              <p className="text-xs text-slate-400 mt-0.5">
                {config.appLocked
                  ? 'বর্তমানে দোকান হিসাব অ্যাপটি লক অবস্থায় আছে।'
                  : 'বর্তমানে দোকান হিসাব অ্যাপটি স্বাভাবিকভাবে চালু আছে।'}
              </p>
            </div>
          </div>
          <ToggleSwitch
            checked={config.appLocked}
            onChange={() => void handleToggleLock()}
            dangerWhenOn
            label="অ্যাপ লক মোড"
          />
        </div>

        <div className="flex flex-col sm:flex-row gap-2.5">
          <input
            type="text"
            value={lockMsg}
            onChange={(e) => setLockMsg(e.target.value)}
            placeholder="লক থাকা অবস্থায় যে বার্তাটি দেখাবে..."
            className="flex-1 min-h-[44px] px-3.5 rounded-xl border border-slate-700 bg-slate-950 text-sm text-white focus:outline-none focus:ring-2 focus:ring-blue-500"
          />
          <button
            type="button"
            onClick={() => void handleSaveLockMessage()}
            className="min-h-[44px] px-4 rounded-xl border border-slate-700 bg-slate-800 hover:bg-slate-700 text-sm font-medium text-white inline-flex items-center justify-center gap-1.5 whitespace-nowrap"
          >
            <Save className="w-4 h-4" />
            বার্তা সেভ করুন
          </button>
        </div>
      </section>

      {/* Live Announcement Banner */}
      <section className="rounded-2xl bg-slate-900 border border-slate-800 p-5 space-y-4">
        <div className="flex items-start justify-between gap-4">
          <div className="flex items-start gap-3">
            <div className="w-10 h-10 rounded-xl bg-blue-950/70 text-blue-400 border border-blue-800/60 flex items-center justify-center shrink-0">
              <Megaphone className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base font-semibold text-white">ঘোষণা বার্তা (Notice Banner)</h2>
              <p className="text-xs text-slate-400 mt-0.5">
                দোকান হিসাব অ্যাপের উপরে সবার জন্য জরুরি নির্দেশনা বা নোটিশ দেখান।
              </p>
            </div>
          </div>
          <ToggleSwitch
            checked={config.announcementEnabled}
            onChange={() => void handleToggleAnnouncement()}
            label="ঘোষণা বার্তা চালু"
          />
        </div>

        <div className="flex flex-col sm:flex-row gap-2.5">
          <input
            type="text"
            value={announcement}
            onChange={(e) => setAnnouncement(e.target.value)}
            placeholder="যেমন: আজ রাত ৮টায় ব্যাকআপ নেওয়া হবে।"
            className="flex-1 min-h-[44px] px-3.5 rounded-xl border border-slate-700 bg-slate-950 text-sm text-white focus:outline-none focus:ring-2 focus:ring-blue-500"
          />
          <button
            type="button"
            onClick={() => void handleSaveAnnouncement()}
            className="min-h-[44px] px-4 rounded-xl bg-blue-600 hover:bg-blue-500 text-sm font-semibold text-white inline-flex items-center justify-center gap-1.5 whitespace-nowrap"
          >
            <Save className="w-4 h-4" />
            প্রকাশ করুন
          </button>
        </div>
      </section>

      {/* Granular Feature Permissions */}
      <section className="rounded-2xl bg-slate-900 border border-slate-800 overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-800 flex items-center gap-2.5">
          <Shield className="w-5 h-5 text-blue-400" />
          <h2 className="text-base font-semibold text-white">মডিউল ও ব্যবহারকারী অনুমতি</h2>
        </div>
        <ul className="divide-y divide-slate-800">
          {FEATURE_ITEMS.map((item) => (
            <li
              key={item.key}
              className="px-5 py-4 flex items-center justify-between gap-4 hover:bg-slate-800/40 transition-colors"
            >
              <div className="min-w-0">
                <p className="text-sm font-semibold text-white">{item.title}</p>
                <p className="text-xs text-slate-400 mt-0.5">{item.description}</p>
              </div>
              <ToggleSwitch
                checked={config.features[item.key]}
                onChange={() => void handleToggleFeature(item.key, item.title)}
                label={item.title}
              />
            </li>
          ))}
        </ul>
      </section>

      {/* Limits */}
      <form
        onSubmit={handleSaveLimits}
        className="rounded-2xl bg-slate-900 border border-slate-800 p-5 space-y-4"
      >
        <div className="flex items-center gap-2.5">
          <Sliders className="w-5 h-5 text-blue-400" />
          <div>
            <h2 className="text-base font-semibold text-white">বিক্রি ও বাকির সীমা</h2>
            <p className="text-xs text-slate-400">
              ০ বা খালি রাখলে কোনো সীমা থাকবে না।
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-medium text-slate-300 mb-1.5">
              একক বিক্রির সর্বোচ্চ পরিমাণ (৳)
            </label>
            <input
              type="text"
              inputMode="decimal"
              value={maxSaleRaw}
              onChange={(e) => setMaxSaleRaw(e.target.value)}
              placeholder="সীমাহীন"
              className="w-full min-h-[44px] px-3.5 rounded-xl border border-slate-700 bg-slate-950 text-white font-money focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-300 mb-1.5">
              প্রতি কাস্টমার সর্বোচ্চ বাকি সীমা (৳)
            </label>
            <input
              type="text"
              inputMode="decimal"
              value={maxDueRaw}
              onChange={(e) => setMaxDueRaw(e.target.value)}
              placeholder="সীমাহীন"
              className="w-full min-h-[44px] px-3.5 rounded-xl border border-slate-700 bg-slate-950 text-white font-money focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
          </div>
        </div>

        <button
          type="submit"
          className="min-h-[44px] px-5 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-sm font-semibold inline-flex items-center gap-2"
        >
          <Save className="w-4 h-4" />
          সীমা সংরক্ষণ করুন
        </button>
      </form>
    </div>
  );
}
