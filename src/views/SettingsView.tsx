import {useEffect, useRef, useState} from 'react';
import {
  ArrowLeft,
  Download,
  ExternalLink,
  Moon,
  RotateCcw,
  Save,
  ShieldCheck,
  Smartphone,
  Sparkles,
  Sun,
  Trash2,
  Upload,
} from 'lucide-react';
import type {Customer, Payment, Sale, ShopSettings} from '../types';
import {formatEnDateBn, toBnDigits} from '../utils/bengali';
import {exportBackupJson} from '../utils/export';
import {validateBackupJson} from '../db/database';
import {ShopLogo} from '../components/ShopLogo';
import {PWAInstallButton} from '../components/PWAInstallButton';

interface SettingsViewProps {
  settings: ShopSettings;
  customers: Customer[];
  sales: Sale[];
  payments: Payment[];
  allowSettingsEdit?: boolean;
  onClose: () => void;
  onSaveSettings: (next: ShopSettings) => Promise<void>;
  onRestoreBackup: (data: {
    customers: Customer[];
    sales: Sale[];
    payments: Payment[];
    settings: ShopSettings;
  }) => Promise<void>;
  onClearAll: () => void;
  onLoadDemo: () => void;
  onToast: (text: string, tone?: 'success' | 'error' | 'info') => void;
}

export function SettingsView({
  settings,
  customers,
  sales,
  payments,
  allowSettingsEdit = true,
  onClose,
  onSaveSettings,
  onRestoreBackup,
  onClearAll,
  onLoadDemo,
  onToast,
}: SettingsViewProps) {
  const [form, setForm] = useState<ShopSettings>(settings);
  const [saving, setSaving] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const logoInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    setForm(settings);
  }, [settings]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!allowSettingsEdit) {
      onToast('এডমিন প্যানেল থেকে সেটিংস পরিবর্তন বন্ধ রাখা হয়েছে।', 'error');
      return;
    }
    if (!form.shopName.trim()) {
      onToast('দোকানের নাম লিখুন।', 'error');
      return;
    }
    setSaving(true);
    try {
      await onSaveSettings({...form, shopName: form.shopName.trim()});
      onToast('দোকানের তথ্য সংরক্ষিত হয়েছে।', 'success');
    } catch {
      onToast('তথ্য সংরক্ষণ করা যায়নি।', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleLogoUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      onToast('অনুগ্রহ করে একটি ছবির ফাইল নির্বাচন করুন।', 'error');
      return;
    }

    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        // Resize logo to max 160x160 to keep offline DB compact and fast
        const canvas = document.createElement('canvas');
        const max = 160;
        const scale = Math.min(1, max / Math.max(img.width, img.height));
        canvas.width = Math.round(img.width * scale);
        canvas.height = Math.round(img.height * scale);
        const ctx = canvas.getContext('2d');
        if (!ctx) return;
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        const dataUrl = canvas.toDataURL('image/png', 0.9);
        setForm((prev) => ({...prev, logoDataUrl: dataUrl}));
        onToast('লোগো নির্বাচিত হয়েছে। সংরক্ষণ করতে "তথ্য সংরক্ষণ করুন" চাপুন।', 'info');
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  const handleExportBackup = async () => {
    const nowIso = new Date().toISOString();
    exportBackupJson({customers, sales, payments, settings: {...form, lastBackupAt: nowIso}});
    await onSaveSettings({...form, lastBackupAt: nowIso});
    onToast('ব্যাকআপ JSON ফাইল ডাউনলোড হয়েছে।', 'success');
  };

  const handleImportBackup = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const validated = validateBackupJson(text);
      await onRestoreBackup(validated.data);
      onToast(
        `ব্যাকআপ রিস্টোর হয়েছে: ${toBnDigits(validated.data.customers.length)} জন কাস্টমার, ${toBnDigits(validated.data.sales.length)}টি বিক্রি।`,
        'success',
      );
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'ব্যাকআপ ফাইল পড়া যায়নি।', 'error');
    } finally {
      e.target.value = '';
    }
  };

  return (
    <div className="space-y-5 max-w-3xl">
      <div className="flex items-center gap-3">
        <button
          type="button"
          onClick={onClose}
          className="min-h-[42px] px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm font-medium inline-flex items-center gap-1.5 hover:bg-slate-50 dark:hover:bg-slate-800"
        >
          <ArrowLeft className="w-4 h-4" />
          ফিরে যান
        </button>
        <h1 className="text-xl sm:text-2xl font-bold text-slate-900 dark:text-slate-100">
          সেটিংস ও ব্যাকআপ
        </h1>
      </div>

      {/* Shop Info Form */}
      <form
        onSubmit={handleSave}
        className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 space-y-4"
      >
        <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
          দোকান ও দোকানদারের তথ্য
        </h2>

        <div className="flex items-center gap-4">
          <ShopLogo logoDataUrl={form.logoDataUrl} shopName={form.shopName} size="lg" />
          <div className="space-y-2">
            <input
              ref={logoInputRef}
              type="file"
              accept="image/*"
              onChange={handleLogoUpload}
              className="hidden"
            />
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => logoInputRef.current?.click()}
                className="min-h-[38px] px-3 rounded-xl border border-slate-300 dark:border-slate-700 text-xs sm:text-sm font-medium hover:bg-slate-50 dark:hover:bg-slate-800"
              >
                লোগো পরিবর্তন করুন
              </button>
              {form.logoDataUrl && (
                <button
                  type="button"
                  onClick={() => setForm((prev) => ({...prev, logoDataUrl: ''}))}
                  className="min-h-[38px] px-3 rounded-xl border border-red-200 dark:border-red-900 text-xs sm:text-sm font-medium text-red-600 dark:text-red-400"
                >
                  ডিফল্ট লোগো
                </button>
              )}
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              PDF রিপোর্ট ও হেডারে এই লোগো দেখাবে।
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1.5">
              দোকানের নাম <span className="text-red-600">*</span>
            </label>
            <input
              type="text"
              value={form.shopName}
              onChange={(e) => setForm((p) => ({...p, shopName: e.target.value}))}
              className="w-full min-h-[44px] px-3.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
            />
          </div>
          <div>
            <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1.5">
              মালিকের নাম
            </label>
            <input
              type="text"
              value={form.ownerName}
              onChange={(e) => setForm((p) => ({...p, ownerName: e.target.value}))}
              placeholder="আপনার নাম"
              className="w-full min-h-[44px] px-3.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
            />
          </div>
          <div>
            <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1.5">
              মোবাইল নম্বর
            </label>
            <input
              type="tel"
              value={form.phone}
              onChange={(e) => setForm((p) => ({...p, phone: e.target.value}))}
              placeholder="01XXXXXXXXX"
              className="w-full min-h-[44px] px-3.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 font-money"
            />
          </div>
          <div>
            <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1.5">
              ঠিকানা
            </label>
            <input
              type="text"
              value={form.address}
              onChange={(e) => setForm((p) => ({...p, address: e.target.value}))}
              placeholder="দোকানের ঠিকানা"
              className="w-full min-h-[44px] px-3.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
            />
          </div>
        </div>

        <div>
          <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1.5">
            PDF রিপোর্টের নিচের বার্তা
          </label>
          <input
            type="text"
            value={form.footerNote}
            onChange={(e) => setForm((p) => ({...p, footerNote: e.target.value}))}
            className="w-full min-h-[44px] px-3.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
          />
        </div>

        <button
          type="submit"
          disabled={saving}
          className="min-h-[46px] px-5 rounded-xl bg-blue-700 hover:bg-blue-800 disabled:opacity-60 text-white text-sm font-semibold inline-flex items-center gap-2"
        >
          <Save className="w-4 h-4" />
          {saving ? 'সংরক্ষণ হচ্ছে...' : 'তথ্য সংরক্ষণ করুন'}
        </button>
      </form>

      {/* Theme Toggle */}
      <section className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 flex items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-slate-100 dark:bg-slate-800 flex items-center justify-center">
            {settings.darkMode ? (
              <Moon className="w-5 h-5 text-blue-400" />
            ) : (
              <Sun className="w-5 h-5 text-amber-500" />
            )}
          </div>
          <div>
            <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
              ডার্ক মোড (Dark Mode)
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              রাতে চোখের আরামের জন্য গাঢ় থিম চালু করুন।
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => onSaveSettings({...settings, darkMode: !settings.darkMode})}
          className={`min-h-[42px] px-4 rounded-xl text-sm font-semibold transition-colors whitespace-nowrap ${
            settings.darkMode
              ? 'bg-blue-600 text-white hover:bg-blue-700'
              : 'bg-slate-100 text-slate-800 hover:bg-slate-200'
          }`}
        >
          {settings.darkMode ? 'হালকা মোড' : 'ডার্ক মোড'}
        </button>
      </section>

      {/* Backup & Restore */}
      <section className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 space-y-4">
        <div>
          <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
            ব্যাকআপ ও রিস্টোর (অফলাইন ডাটাবেজ)
          </h2>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
            সব তথ্য আপনার ফোনের IndexedDB ও স্বয়ংক্রিয় লোকাল মিররে সংরক্ষিত থাকে। ফোন পরিবর্তন বা নিরাপদ কপি রাখতে নিচে থেকে ব্যাকআপ ফাইল ডাউনলোড করে রাখুন।
          </p>
          <p className="mt-1.5 text-xs text-slate-600 dark:text-slate-300 tabular-nums">
            বর্তমান ডেটা: {toBnDigits(customers.length)} জন কাস্টমার · {toBnDigits(sales.length)}টি বিক্রি · {toBnDigits(payments.length)}টি বাকি আদায়
            {settings.lastBackupAt && (
              <> · সর্বশেষ ব্যাকআপ: {formatEnDateBn(settings.lastBackupAt.slice(0, 10))}</>
            )}
          </p>
        </div>

        <div className="flex flex-wrap gap-2.5">
          <button
            type="button"
            onClick={handleExportBackup}
            className="min-h-[44px] px-4 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-semibold inline-flex items-center gap-2"
          >
            <Download className="w-4 h-4" />
            ব্যাকআপ ডাউনলোড
          </button>

          <input
            ref={fileInputRef}
            type="file"
            accept="application/json,.json"
            onChange={handleImportBackup}
            className="hidden"
          />
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="min-h-[44px] px-4 rounded-xl border border-slate-300 dark:border-slate-700 text-slate-800 dark:text-slate-100 hover:bg-slate-50 dark:hover:bg-slate-800 text-sm font-semibold inline-flex items-center gap-2"
          >
            <Upload className="w-4 h-4" />
            ব্যাকআপ রিস্টোর
          </button>

          <button
            type="button"
            onClick={onLoadDemo}
            className="min-h-[44px] px-4 rounded-xl border border-blue-200 dark:border-blue-900 bg-blue-50 dark:bg-blue-950/40 text-blue-700 dark:text-blue-300 text-sm font-semibold inline-flex items-center gap-2"
          >
            <Sparkles className="w-4 h-4" />
            নমুনা ডেটা লোড
          </button>
        </div>

        <div className="pt-3 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between gap-3">
          <div>
            <p className="text-sm font-medium text-red-700 dark:text-red-400">সব ডেটা মুছে ফেলুন</p>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              মুছে ফেলার আগে অবশ্যই ব্যাকআপ ডাউনলোড করে রাখুন।
            </p>
          </div>
          <button
            type="button"
            onClick={onClearAll}
            className="min-h-[40px] px-3.5 rounded-xl border border-red-200 dark:border-red-900 bg-red-50 dark:bg-red-950/40 text-red-700 dark:text-red-400 text-xs sm:text-sm font-semibold inline-flex items-center gap-1.5 whitespace-nowrap"
          >
            <Trash2 className="w-4 h-4" />
            রিসেট করুন
          </button>
        </div>
      </section>

      {/* Separate Admin Panel App Launcher */}
      <section className="rounded-2xl bg-slate-900 text-white border border-slate-800 p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-start gap-3">
          <div className="w-11 h-11 rounded-xl bg-blue-600 flex items-center justify-center shrink-0">
            <ShieldCheck className="w-5 h-5 text-white" />
          </div>
          <div>
            <h2 className="text-base font-semibold text-white">
              এডমিন প্যানেল অ্যাপ (আলাদা কন্ট্রোল প্যানেল)
            </h2>
            <p className="mt-0.5 text-xs text-slate-300 leading-relaxed">
              পিন-সুরক্ষিত আলাদা এডমিন অ্যাপ থেকে অ্যাপ লক, নোটিশ, অনুমতি, সীমা, লেনদেন, ব্র্যান্ডিং ও অডিট লগ নিয়ন্ত্রণ করুন।
            </p>
          </div>
        </div>
        <a
          href="/admin.html"
          className="min-h-[44px] px-4 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-sm font-semibold inline-flex items-center justify-center gap-2 whitespace-nowrap shrink-0 transition-colors"
        >
          <ExternalLink className="w-4 h-4" />
          এডমিন অ্যাপ খুলুন
        </a>
      </section>

      {/* Android Install & APK Guide */}
      <section className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 space-y-3">
        <div className="flex items-center gap-2.5">
          <Smartphone className="w-5 h-5 text-blue-700 dark:text-blue-400" />
          <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
            Android ফোনে ইনস্টল ও APK তৈরি
          </h2>
        </div>

        <PWAInstallButton />

        <div className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 space-y-2 leading-relaxed">
          <p>
            <strong>১. সরাসরি Android অ্যাপ হিসেবে ব্যবহার:</strong> ফোনের Chrome ব্রাউজারে এই অ্যাপটি খুলে উপরের মেনু (⋮) থেকে <strong>"Add to Home screen / Install app"</strong> চাপুন। এটি অফলাইনেও কাজ করবে।
          </p>
          <p>
            <strong>২. APK ফাইল তৈরি করতে:</strong> প্রোজেক্টটি <code>npm run build</code> করার পর <strong>Capacitor</strong> (<code>npx cap add android</code> → <code>npx cap open android</code>) অথবা <strong>Bubblewrap TWA</strong> দিয়ে Android Studio থেকে সরাসরি সাইনড APK বিল্ড করতে পারবেন।
          </p>
        </div>

        <div className="pt-1 flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
          <RotateCcw className="w-3.5 h-3.5" />
          <span>এই অ্যাপটি স্বয়ংক্রিয়ভাবে অফলাইন ক্যাশিং ও লোকাল ব্যাকআপ সমর্থন করে।</span>
        </div>
      </section>
    </div>
  );
}
