/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import {useCallback, useEffect, useMemo, useRef, useState} from 'react';
import {
  BarChart3,
  ExternalLink,
  HandCoins,
  LayoutDashboard,
  Lock,
  MessageCircle,
  Pencil,
  Phone,
  Plus,
  ReceiptText,
  Save,
  Search,
  ShieldCheck,
  Sliders,
  Trash2,
  Unlock,
  UserPlus,
  Users,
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
import type {
  AdminConfig,
  AuditLogCategory,
  AuditLogEntry,
  Customer,
  Payment,
  PaymentMethod,
  Sale,
  ShopSettings,
  ToastMessage,
} from '../types';
import {
  appendAuditLog,
  broadcastSync,
  buildDemoDataset,
  clearAuditLogs,
  DEFAULT_ADMIN_CONFIG,
  DEFAULT_SETTINGS,
  loadAllData,
  removeCustomer,
  removePayment,
  removeSale,
  replaceAllData,
  saveAdminConfig,
  saveMirrorSnapshot,
  saveSettings,
  subscribeSync,
  upsertCustomer,
  upsertPayment,
  upsertSale,
} from '../db/database';
import {
  buildDailyChartSeries,
  computeCustomerSummaries,
  computeDailySummary,
} from '../utils/accounting';
import {
  buildTelHref,
  buildWhatsAppDueLink,
  formatBDT,
  formatEnDateBn,
  formatTimeBn,
  generateId,
  getBanglaDate,
  getTodayLocalDate,
  paymentMethodLabel,
  roundMoney,
  toBnDigits,
  toEnDigits,
} from '../utils/bengali';
import {ShopLogo} from '../components/ShopLogo';
import {ConfirmDialog} from '../components/ConfirmDialog';
import {ToastStack} from '../components/Toast';
import {CustomerModal} from '../components/CustomerModal';
import {SaleModal} from '../components/SaleModal';
import {PaymentModal} from '../components/PaymentModal';
import {AdminAuthScreen} from './AdminAuthScreen';
import {AdminControlsTab} from './AdminControlsTab';
import {AdminDatabaseTab} from './AdminDatabaseTab';

type AdminTab = 'overview' | 'controls' | 'customers' | 'transactions' | 'system';

const ADMIN_NAV: {id: AdminTab; label: string; icon: typeof LayoutDashboard}[] = [
  {id: 'overview', label: 'ওভারভিউ', icon: LayoutDashboard},
  {id: 'controls', label: 'নিয়ন্ত্রণ', icon: Sliders},
  {id: 'customers', label: 'কাস্টমার', icon: Users},
  {id: 'transactions', label: 'লেনদেন', icon: ReceiptText},
  {id: 'system', label: 'সিস্টেম', icon: ShieldCheck},
];

const SESSION_UNLOCK_KEY = 'dokan_hisab_admin_unlocked';

export default function AdminApp() {
  const [loading, setLoading] = useState(true);
  const [authenticated, setAuthenticated] = useState(false);

  const [customers, setCustomers] = useState<Customer[]>([]);
  const [sales, setSales] = useState<Sale[]>([]);
  const [payments, setPayments] = useState<Payment[]>([]);
  const [settings, setSettings] = useState<ShopSettings>(DEFAULT_SETTINGS);
  const [adminConfig, setAdminConfig] = useState<AdminConfig>(DEFAULT_ADMIN_CONFIG);
  const [auditLogs, setAuditLogs] = useState<AuditLogEntry[]>([]);

  const [activeTab, setActiveTab] = useState<AdminTab>('overview');
  const [customerSearch, setCustomerSearch] = useState('');
  const [txTab, setTxTab] = useState<'sales' | 'payments'>('sales');
  const [txSearch, setTxSearch] = useState('');

  // Branding quick form
  const [brandForm, setBrandForm] = useState<ShopSettings>(DEFAULT_SETTINGS);
  const logoInputRef = useRef<HTMLInputElement>(null);

  // Modals
  const [customerModalOpen, setCustomerModalOpen] = useState(false);
  const [editingCustomer, setEditingCustomer] = useState<Customer | null>(null);
  const [saleModalOpen, setSaleModalOpen] = useState(false);
  const [editingSale, setEditingSale] = useState<Sale | null>(null);
  const [paymentModalOpen, setPaymentModalOpen] = useState(false);
  const [editingPayment, setEditingPayment] = useState<Payment | null>(null);

  const [confirmState, setConfirmState] = useState<{
    open: boolean;
    title: string;
    message: string;
    confirmLabel?: string;
    danger?: boolean;
    onConfirm: () => Promise<void> | void;
  }>({
    open: false,
    title: '',
    message: '',
    onConfirm: () => {},
  });

  const [toasts, setToasts] = useState<ToastMessage[]>([]);

  const pushToast = useCallback((text: string, tone: 'success' | 'error' | 'info' = 'success') => {
    const id = generateId('atoast');
    setToasts((prev) => [...prev.slice(-2), {id, text, tone}]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 3400);
  }, []);

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  // Force dark class on admin HTML root so shared modals render seamlessly dark
  useEffect(() => {
    document.documentElement.classList.add('dark');
  }, []);

  const refreshFromDb = useCallback(async () => {
    const snap = await loadAllData();
    setCustomers(snap.customers);
    setSales(snap.sales);
    setPayments(snap.payments);
    setSettings(snap.settings);
    setBrandForm(snap.settings);
    setAdminConfig(snap.adminConfig);
    setAuditLogs(snap.auditLogs);
  }, []);

  useEffect(() => {
    let active = true;
    loadAllData()
      .then((snap) => {
        if (!active) return;
        setCustomers(snap.customers);
        setSales(snap.sales);
        setPayments(snap.payments);
        setSettings(snap.settings);
        setBrandForm(snap.settings);
        setAdminConfig(snap.adminConfig);
        setAuditLogs(snap.auditLogs);
        if (
          snap.adminConfig.pinHash &&
          sessionStorage.getItem(SESSION_UNLOCK_KEY) === snap.adminConfig.pinHash
        ) {
          setAuthenticated(true);
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    const unsub = subscribeSync((msg) => {
      if (msg.source === 'shop') {
        void refreshFromDb();
      }
    });

    return () => {
      active = false;
      unsub();
    };
  }, [refreshFromDb]);

  const recordLog = useCallback(
    async (category: AuditLogCategory, action: string, details: string) => {
      const entry = await appendAuditLog(category, action, details);
      setAuditLogs((prev) => [entry, ...prev].slice(0, 200));
    },
    [],
  );

  // Derived analytics
  const customerSummaries = useMemo(
    () => computeCustomerSummaries(customers, sales, payments),
    [customers, sales, payments],
  );
  const today = getTodayLocalDate();
  const todaySummary = useMemo(
    () => computeDailySummary(today, sales, payments),
    [today, sales, payments],
  );

  const totals = useMemo(() => {
    const allSales = roundMoney(sales.reduce((acc, s) => acc + s.total, 0));
    const allCashFromSales = roundMoney(sales.reduce((acc, s) => acc + s.paidAmount, 0));
    const allCollected = roundMoney(payments.reduce((acc, p) => acc + p.amount, 0));
    const allDue = roundMoney(customerSummaries.reduce((acc, c) => acc + c.currentDue, 0));
    return {
      allSales,
      allCashReceived: roundMoney(allCashFromSales + allCollected),
      allCollected,
      allDue,
      dueCount: customerSummaries.filter((c) => c.currentDue > 0).length,
    };
  }, [sales, payments, customerSummaries]);

  const chartData = useMemo(
    () => buildDailyChartSeries(sales, payments, 14, today),
    [sales, payments, today],
  );

  const filteredCustomers = useMemo(() => {
    const q = customerSearch.trim().toLowerCase();
    const qEn = toEnDigits(q);
    return customerSummaries
      .filter(
        (c) =>
          !q ||
          c.name.toLowerCase().includes(q) ||
          toEnDigits(c.phone).includes(qEn) ||
          (c.address ?? '').toLowerCase().includes(q),
      )
      .sort((a, b) => b.currentDue - a.currentDue);
  }, [customerSummaries, customerSearch]);

  const filteredSales = useMemo(() => {
    const q = txSearch.trim().toLowerCase();
    return sales
      .filter(
        (s) =>
          !q ||
          s.customerName.toLowerCase().includes(q) ||
          s.description.toLowerCase().includes(q),
      )
      .sort((a, b) => `${b.date}_${b.time}_${b.createdAt}`.localeCompare(`${a.date}_${a.time}_${a.createdAt}`));
  }, [sales, txSearch]);

  const filteredPayments = useMemo(() => {
    const q = txSearch.trim().toLowerCase();
    return payments
      .filter((p) => !q || p.customerName.toLowerCase().includes(q) || (p.note ?? '').toLowerCase().includes(q))
      .sort((a, b) => `${b.date}_${b.time}_${b.createdAt}`.localeCompare(`${a.date}_${a.time}_${a.createdAt}`));
  }, [payments, txSearch]);

  // Handlers
  const handleSetupPin = async (pinHash: string, pinSalt: string) => {
    const next: AdminConfig = {...adminConfig, pinHash, pinSalt, updatedAt: new Date().toISOString()};
    await saveAdminConfig(next);
    setAdminConfig(next);
    sessionStorage.setItem(SESSION_UNLOCK_KEY, pinHash);
    await recordLog('security', 'এডমিন পিন তৈরি হয়েছে', 'প্রথমবার নিরাপদ পিন সেট করা হয়েছে।');
  };

  const handleChangePin = async (pinHash: string, pinSalt: string) => {
    const next: AdminConfig = {...adminConfig, pinHash, pinSalt, updatedAt: new Date().toISOString()};
    await saveAdminConfig(next);
    setAdminConfig(next);
    sessionStorage.setItem(SESSION_UNLOCK_KEY, pinHash);
    await recordLog('security', 'এডমিন পিন পরিবর্তন', 'নতুন পিন সফলভাবে সেট করা হয়েছে।');
    pushToast('এডমিন পিন সফলভাবে পরিবর্তন হয়েছে।', 'success');
  };

  const handleUpdateConfig = async (next: AdminConfig, logAction: string, logDetails: string) => {
    const updated: AdminConfig = {...next, updatedAt: new Date().toISOString()};
    await saveAdminConfig(updated);
    setAdminConfig(updated);
    saveMirrorSnapshot({customers, sales, payments, settings, adminConfig: updated, auditLogs});
    await recordLog('control', logAction, logDetails);
    pushToast(`${logAction} — পরিবর্তন সাথে সাথে কার্যকর হয়েছে।`, 'success');
  };

  const handleSaveBranding = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!brandForm.shopName.trim()) {
      pushToast('দোকানের নাম লিখুন।', 'error');
      return;
    }
    const nextSettings: ShopSettings = {...brandForm, shopName: brandForm.shopName.trim()};
    await saveSettings(nextSettings);
    setSettings(nextSettings);
    saveMirrorSnapshot({customers, sales, payments, settings: nextSettings, adminConfig, auditLogs});
    broadcastSync('admin', 'data-updated');
    await recordLog('branding', 'দোকানের তথ্য ও ব্র্যান্ডিং আপডেট', nextSettings.shopName);
    pushToast('দোকানের নাম, লোগো ও তথ্য আপডেট হয়েছে।', 'success');
  };

  const handleLogoUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !file.type.startsWith('image/')) return;
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const canvas = document.createElement('canvas');
        const max = 160;
        const scale = Math.min(1, max / Math.max(img.width, img.height));
        canvas.width = Math.round(img.width * scale);
        canvas.height = Math.round(img.height * scale);
        const ctx = canvas.getContext('2d');
        if (!ctx) return;
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        setBrandForm((prev) => ({...prev, logoDataUrl: canvas.toDataURL('image/png', 0.9)}));
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  const handleSaveCustomer = async (data: {
    id?: string;
    name: string;
    phone: string;
    address: string;
    openingDue: number;
    note: string;
  }) => {
    const nowIso = new Date().toISOString();
    if (data.id) {
      const existing = customers.find((c) => c.id === data.id);
      if (!existing) return;
      const updated: Customer = {...existing, ...data, id: existing.id, updatedAt: nowIso};
      await upsertCustomer(updated);
      const nextCustomers = customers.map((c) => (c.id === updated.id ? updated : c));
      setCustomers(nextCustomers);
      saveMirrorSnapshot({customers: nextCustomers, sales, payments, settings, adminConfig, auditLogs});
      broadcastSync('admin', 'data-updated');
      await recordLog('customer', 'কাস্টমার সম্পাদনা', updated.name);
      pushToast('কাস্টমারের তথ্য আপডেট হয়েছে।', 'success');
    } else {
      const created: Customer = {
        id: generateId('cust'),
        name: data.name,
        phone: data.phone,
        address: data.address,
        openingDue: data.openingDue,
        note: data.note,
        createdAt: nowIso,
        updatedAt: nowIso,
      };
      await upsertCustomer(created);
      const nextCustomers = [...customers, created];
      setCustomers(nextCustomers);
      saveMirrorSnapshot({customers: nextCustomers, sales, payments, settings, adminConfig, auditLogs});
      broadcastSync('admin', 'data-updated');
      await recordLog('customer', 'নতুন কাস্টমার যোগ', created.name);
      pushToast(`${created.name} যোগ হয়েছে।`, 'success');
    }
  };

  const handleDeleteCustomer = (c: Customer) => {
    setConfirmState({
      open: true,
      title: 'কাস্টমার মুছবেন?',
      message: `"${c.name}" এবং তার সাথে যুক্ত সকল লেনদেন স্থায়ীভাবে মুছে যাবে।`,
      confirmLabel: 'হ্যাঁ, মুছে ফেলুন',
      danger: true,
      onConfirm: async () => {
        const custSales = sales.filter((s) => s.customerId === c.id);
        const custPays = payments.filter((p) => p.customerId === c.id);
        await Promise.all([
          removeCustomer(c.id),
          ...custSales.map((s) => removeSale(s.id)),
          ...custPays.map((p) => removePayment(p.id)),
        ]);
        const nextC = customers.filter((x) => x.id !== c.id);
        const nextS = sales.filter((s) => s.customerId !== c.id);
        const nextP = payments.filter((p) => p.customerId !== c.id);
        setCustomers(nextC);
        setSales(nextS);
        setPayments(nextP);
        saveMirrorSnapshot({customers: nextC, sales: nextS, payments: nextP, settings, adminConfig, auditLogs});
        broadcastSync('admin', 'data-updated');
        setConfirmState((st) => ({...st, open: false}));
        await recordLog('customer', 'কাস্টমার মুছে ফেলা হয়েছে', c.name);
        pushToast('কাস্টমার মুছে ফেলা হয়েছে।', 'info');
      },
    });
  };

  const handleSaveSale = async (data: {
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
  }) => {
    const nowIso = new Date().toISOString();
    if (data.id) {
      const existing = sales.find((s) => s.id === data.id);
      if (!existing) return;
      const updated: Sale = {...existing, ...data, id: existing.id, updatedAt: nowIso};
      await upsertSale(updated);
      const nextS = sales.map((s) => (s.id === updated.id ? updated : s));
      setSales(nextS);
      saveMirrorSnapshot({customers, sales: nextS, payments, settings, adminConfig, auditLogs});
      broadcastSync('admin', 'data-updated');
      await recordLog('sale', 'বিক্রি সম্পাদনা', `${updated.customerName} — ${formatBDT(updated.total)}`);
      pushToast('বিক্রি আপডেট হয়েছে।', 'success');
    } else {
      const created: Sale = {
        id: generateId('sale'),
        ...data,
        createdAt: nowIso,
        updatedAt: nowIso,
      };
      await upsertSale(created);
      const nextS = [created, ...sales];
      setSales(nextS);
      saveMirrorSnapshot({customers, sales: nextS, payments, settings, adminConfig, auditLogs});
      broadcastSync('admin', 'data-updated');
      await recordLog('sale', 'এডমিন কর্তৃক বিক্রি যোগ', `${created.customerName} — ${formatBDT(created.total)}`);
      pushToast('নতুন বিক্রি সংরক্ষিত হয়েছে।', 'success');
    }
  };

  const handleDeleteSale = (sale: Sale) => {
    setConfirmState({
      open: true,
      title: 'বিক্রি মুছবেন?',
      message: `${sale.customerName}-এর ${formatBDT(sale.total)} টাকার বিক্রিটি মুছে ফেলবেন?`,
      confirmLabel: 'হ্যাঁ, মুছে ফেলুন',
      danger: true,
      onConfirm: async () => {
        await removeSale(sale.id);
        const nextS = sales.filter((s) => s.id !== sale.id);
        setSales(nextS);
        saveMirrorSnapshot({customers, sales: nextS, payments, settings, adminConfig, auditLogs});
        broadcastSync('admin', 'data-updated');
        setConfirmState((st) => ({...st, open: false}));
        await recordLog('sale', 'বিক্রি মুছে ফেলা হয়েছে', `${sale.customerName} — ${formatBDT(sale.total)}`);
        pushToast('বিক্রি মুছে ফেলা হয়েছে।', 'info');
      },
    });
  };

  const handleSavePayment = async (data: {
    id?: string;
    idempotencyKey: string;
    customerId: string;
    customerName: string;
    amount: number;
    date: string;
    time: string;
    method: PaymentMethod;
    note: string;
  }) => {
    const nowIso = new Date().toISOString();
    if (data.id) {
      const existing = payments.find((p) => p.id === data.id);
      if (!existing) return;
      const updated: Payment = {...existing, ...data, id: existing.id, updatedAt: nowIso};
      await upsertPayment(updated);
      const nextP = payments.map((p) => (p.id === updated.id ? updated : p));
      setPayments(nextP);
      saveMirrorSnapshot({customers, sales, payments: nextP, settings, adminConfig, auditLogs});
      broadcastSync('admin', 'data-updated');
      await recordLog('payment', 'জমা সম্পাদনা', `${updated.customerName} — ${formatBDT(updated.amount)}`);
      pushToast('বাকি আদায়ের তথ্য আপডেট হয়েছে।', 'success');
    } else {
      const created: Payment = {
        id: generateId('pay'),
        ...data,
        createdAt: nowIso,
        updatedAt: nowIso,
      };
      await upsertPayment(created);
      const nextP = [created, ...payments];
      setPayments(nextP);
      saveMirrorSnapshot({customers, sales, payments: nextP, settings, adminConfig, auditLogs});
      broadcastSync('admin', 'data-updated');
      await recordLog('payment', 'এডমিন কর্তৃক বাকি আদায়', `${created.customerName} — ${formatBDT(created.amount)}`);
      pushToast('টাকা জমা সংরক্ষিত হয়েছে।', 'success');
    }
  };

  const handleDeletePayment = (payment: Payment) => {
    setConfirmState({
      open: true,
      title: 'জমা মুছবেন?',
      message: `${payment.customerName}-এর ${formatBDT(payment.amount)} টাকা জমার রেকর্ডটি মুছে ফেলবেন?`,
      confirmLabel: 'হ্যাঁ, মুছে ফেলুন',
      danger: true,
      onConfirm: async () => {
        await removePayment(payment.id);
        const nextP = payments.filter((p) => p.id !== payment.id);
        setPayments(nextP);
        saveMirrorSnapshot({customers, sales, payments: nextP, settings, adminConfig, auditLogs});
        broadcastSync('admin', 'data-updated');
        setConfirmState((st) => ({...st, open: false}));
        await recordLog('payment', 'জমা মুছে ফেলা হয়েছে', `${payment.customerName} — ${formatBDT(payment.amount)}`);
        pushToast('জমা মুছে ফেলা হয়েছে।', 'info');
      },
    });
  };

  const handleRestoreBackup = async (data: {
    customers: Customer[];
    sales: Sale[];
    payments: Payment[];
    settings: ShopSettings;
    adminConfig?: AdminConfig;
    auditLogs?: AuditLogEntry[];
  }) => {
    const mergedAdmin = data.adminConfig
      ? {...data.adminConfig, pinHash: adminConfig.pinHash, pinSalt: adminConfig.pinSalt}
      : adminConfig;
    await replaceAllData({...data, adminConfig: mergedAdmin, auditLogs: data.auditLogs ?? auditLogs});
    setCustomers(data.customers);
    setSales(data.sales);
    setPayments(data.payments);
    setSettings(data.settings);
    setBrandForm(data.settings);
    setAdminConfig(mergedAdmin);
    if (data.auditLogs) setAuditLogs(data.auditLogs);
    await recordLog('system', 'ব্যাকআপ রিস্টোর', `${data.customers.length} কাস্টমার, ${data.sales.length} বিক্রি`);
  };

  const handleLoadDemo = () => {
    setConfirmState({
      open: true,
      title: 'নমুনা ডেটা লোড করবেন?',
      message: 'বর্তমান সব কাস্টমার ও লেনদেন প্রতিস্থাপন করে নমুনা ডেটা লোড হবে।',
      confirmLabel: 'হ্যাঁ, লোড করুন',
      danger: false,
      onConfirm: async () => {
        const demo = buildDemoDataset();
        await replaceAllData({...demo, adminConfig, auditLogs});
        setCustomers(demo.customers);
        setSales(demo.sales);
        setPayments(demo.payments);
        setSettings(demo.settings);
        setBrandForm(demo.settings);
        setConfirmState((st) => ({...st, open: false}));
        await recordLog('system', 'নমুনা ডেটা লোড', 'এডমিন প্যানেল থেকে নমুনা ডেটা লোড হয়েছে।');
        pushToast('নমুনা ডেটা লোড হয়েছে।', 'success');
      },
    });
  };

  const handleResetAll = () => {
    setConfirmState({
      open: true,
      title: 'সম্পূর্ণ ডেটাবেজ রিসেট?',
      message: 'সকল কাস্টমার, বিক্রি এবং বাকি আদায় স্থায়ীভাবে মুছে যাবে। আপনি কি নিশ্চিত?',
      confirmLabel: 'হ্যাঁ, সব মুছে ফেলুন',
      danger: true,
      onConfirm: async () => {
        const empty = {customers: [], sales: [], payments: [], settings, adminConfig, auditLogs};
        await replaceAllData(empty);
        setCustomers([]);
        setSales([]);
        setPayments([]);
        setConfirmState((st) => ({...st, open: false}));
        await recordLog('system', 'সম্পূর্ণ ডেটাবেজ রিসেট', 'সব হিসাব মুছে খালি করা হয়েছে।');
        pushToast('ডেটাবেজ সম্পূর্ণ খালি করা হয়েছে।', 'info');
      },
    });
  };

  const handleClearLogs = () => {
    setConfirmState({
      open: true,
      title: 'অডিট লগ মুছবেন?',
      message: 'সকল এডমিন কার্যক্রমের ইতিহাস মুছে যাবে।',
      confirmLabel: 'মুছে ফেলুন',
      danger: true,
      onConfirm: async () => {
        await clearAuditLogs();
        setAuditLogs([]);
        setConfirmState((st) => ({...st, open: false}));
        pushToast('অডিট লগ মুছে ফেলা হয়েছে।', 'info');
      },
    });
  };

  const handleLockAdmin = () => {
    sessionStorage.removeItem(SESSION_UNLOCK_KEY);
    setAuthenticated(false);
  };

  if (loading) {
    return (
      <div className="min-h-dvh bg-[#0B1120] text-slate-300 flex items-center justify-center p-6">
        <p className="text-sm">এডমিন প্যানেল লোড হচ্ছে...</p>
      </div>
    );
  }

  if (!authenticated) {
    return (
      <AdminAuthScreen
        hasPin={Boolean(adminConfig.pinHash)}
        pinHash={adminConfig.pinHash}
        pinSalt={adminConfig.pinSalt}
        shopName={settings.shopName}
        onSetupPin={handleSetupPin}
        onAuthenticated={() => {
          if (adminConfig.pinHash) {
            sessionStorage.setItem(SESSION_UNLOCK_KEY, adminConfig.pinHash);
          }
          setAuthenticated(true);
        }}
      />
    );
  }

  return (
    <div className="min-h-dvh bg-[#0B1120] text-slate-100 flex">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex lg:flex-col lg:w-64 lg:fixed lg:inset-y-0 lg:left-0 bg-slate-900 border-r border-slate-800 z-30">
        <div className="px-5 py-5 border-b border-slate-800 flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-blue-600 flex items-center justify-center text-white shrink-0">
            <ShieldCheck className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <p className="text-sm font-bold text-white truncate">দোকান হিসাব এডমিন</p>
            <p className="text-[11px] text-slate-400 truncate">{settings.shopName}</p>
          </div>
        </div>

        <nav className="flex-1 px-3 py-4 space-y-1">
          {ADMIN_NAV.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveTab(item.id)}
                className={`w-full min-h-[46px] px-3.5 rounded-xl flex items-center gap-3 text-sm font-semibold transition-colors ${
                  active
                    ? 'bg-blue-600 text-white'
                    : 'text-slate-300 hover:bg-slate-800 hover:text-white'
                }`}
              >
                <Icon className="w-5 h-5 shrink-0" />
                <span>{item.label}</span>
              </button>
            );
          })}
        </nav>

        <div className="px-3 py-3 border-t border-slate-800 space-y-2">
          <a
            href="/"
            className="w-full min-h-[42px] px-3 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-semibold flex items-center justify-center gap-2 transition-colors"
          >
            <ExternalLink className="w-4 h-4" />
            দোকান অ্যাপ খুলুন
          </a>
          <button
            type="button"
            onClick={handleLockAdmin}
            className="w-full min-h-[40px] px-3 rounded-xl border border-slate-700 hover:bg-slate-800 text-slate-300 text-xs font-medium flex items-center justify-center gap-2"
          >
            <Lock className="w-3.5 h-3.5" />
            প্যানেল লক করুন
          </button>
          <div className="px-2 pt-1 text-[11px] text-slate-500">
            <p>{formatEnDateBn(today)}</p>
            <p>{getBanglaDate(today)}</p>
          </div>
        </div>
      </aside>

      {/* Main Content */}
      <div className="flex-1 flex flex-col min-w-0 lg:pl-64">
        {/* Mobile Header */}
        <header className="lg:hidden sticky top-0 z-30 h-14 bg-slate-900/95 backdrop-blur-md border-b border-slate-800 px-3.5 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-blue-600 flex items-center justify-center text-white shrink-0">
              <ShieldCheck className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <p className="text-sm font-bold text-white truncate">দোকান এডমিন</p>
              <p className="text-[10px] text-slate-400 truncate">{settings.shopName}</p>
            </div>
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            <a
              href="/"
              className="min-h-[36px] px-2.5 rounded-lg bg-slate-800 text-slate-200 text-xs font-medium inline-flex items-center gap-1 whitespace-nowrap"
            >
              <ExternalLink className="w-3.5 h-3.5" />
              অ্যাপ
            </a>
            <button
              type="button"
              onClick={handleLockAdmin}
              aria-label="লক করুন"
              className="min-w-[36px] min-h-[36px] rounded-lg border border-slate-700 flex items-center justify-center text-slate-300"
            >
              <Lock className="w-4 h-4" />
            </button>
          </div>
        </header>

        <main className="flex-1 w-full max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 pt-5 pb-24 lg:pb-10">
          {activeTab === 'overview' && (
            <div className="space-y-6">
              {/* Top Action Header */}
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div>
                  <h1 className="text-xl sm:text-2xl font-bold text-white">
                    মাস্টার কন্ট্রোল ওভারভিউ
                  </h1>
                  <p className="text-sm text-slate-400">
                    {settings.shopName} · {formatEnDateBn(today, true)} · {getBanglaDate(today)}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() =>
                    void handleUpdateConfig(
                      {...adminConfig, appLocked: !adminConfig.appLocked},
                      adminConfig.appLocked ? 'অ্যাপ চালু করা হয়েছে' : 'অ্যাপ লক করা হয়েছে',
                      adminConfig.appLocked ? 'ওভারভিউ থেকে আনলক' : 'ওভারভিউ থেকে লক',
                    )
                  }
                  className={`min-h-[44px] px-4 rounded-xl text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors whitespace-nowrap ${
                    adminConfig.appLocked
                      ? 'bg-emerald-600 hover:bg-emerald-500 text-white'
                      : 'bg-red-600 hover:bg-red-500 text-white'
                  }`}
                >
                  {adminConfig.appLocked ? (
                    <>
                      <Unlock className="w-4 h-4" />
                      অ্যাপ পুনরায় চালু করুন
                    </>
                  ) : (
                    <>
                      <Lock className="w-4 h-4" />
                      জরুরি অ্যাপ লক করুন
                    </>
                  )}
                </button>
              </div>

              {/* KPI Strip */}
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
                <div className="rounded-2xl bg-slate-900 border border-slate-800 p-4">
                  <p className="text-xs text-slate-400">সর্বমোট বিক্রি</p>
                  <p className="mt-1.5 text-2xl font-bold text-white font-money">
                    {formatBDT(totals.allSales)}
                  </p>
                  <p className="mt-1 text-[11px] text-slate-400 tabular-nums">
                    আজকে: {formatBDT(todaySummary.totalSales)}
                  </p>
                </div>
                <div className="rounded-2xl bg-slate-900 border border-slate-800 p-4">
                  <p className="text-xs text-slate-400">মোট নগদ আদায়</p>
                  <p className="mt-1.5 text-2xl font-bold text-emerald-400 font-money">
                    {formatBDT(totals.allCashReceived)}
                  </p>
                  <p className="mt-1 text-[11px] text-slate-400 tabular-nums">
                    পুরোনো বাকি আদায়: {formatBDT(totals.allCollected)}
                  </p>
                </div>
                <div className="rounded-2xl bg-slate-900 border border-slate-800 p-4">
                  <p className="text-xs text-slate-400">সর্বমোট বকেয়া পাওনা</p>
                  <p className="mt-1.5 text-2xl font-bold text-red-400 font-money">
                    {formatBDT(totals.allDue)}
                  </p>
                  <p className="mt-1 text-[11px] text-slate-400 tabular-nums">
                    বাকি কাস্টমার: {toBnDigits(totals.dueCount)} জন
                  </p>
                </div>
                <div className="rounded-2xl bg-slate-900 border border-slate-800 p-4">
                  <p className="text-xs text-slate-400">মোট রেকর্ড</p>
                  <p className="mt-1.5 text-2xl font-bold text-blue-400 font-money">
                    {toBnDigits(sales.length + payments.length)}
                  </p>
                  <p className="mt-1 text-[11px] text-slate-400 tabular-nums">
                    {toBnDigits(customers.length)} কাস্টমার · {toBnDigits(sales.length)} বিক্রি
                  </p>
                </div>
              </div>

              {/* Shop Status & 14-day Chart */}
              <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
                <section className="lg:col-span-2 rounded-2xl bg-slate-900 border border-slate-800 p-5">
                  <div className="flex items-center gap-2 mb-4">
                    <BarChart3 className="w-5 h-5 text-blue-400" />
                    <h2 className="text-base font-semibold text-white">গত ১৪ দিনের বিশ্লেষণ</h2>
                  </div>
                  <div className="h-64 w-full">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart data={chartData} margin={{top: 8, right: 8, left: -12, bottom: 0}}>
                        <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.18)" />
                        <XAxis dataKey="label" tick={{fontSize: 11, fill: '#94a3b8'}} stroke="#475569" />
                        <YAxis tick={{fontSize: 11, fill: '#94a3b8'}} stroke="#475569" />
                        <Tooltip
                          formatter={(val: unknown) => formatBDT(Number(val) || 0)}
                          contentStyle={{
                            background: '#0f172a',
                            border: '1px solid #334155',
                            borderRadius: 12,
                            fontSize: 12,
                            color: '#f8fafc',
                          }}
                        />
                        <Legend wrapperStyle={{fontSize: 12}} />
                        <Bar dataKey="নগদ_বিক্রি" name="নগদ বিক্রি" fill="#3b82f6" radius={[4, 4, 0, 0]} />
                        <Bar dataKey="বাকি_বিক্রি" name="বাকি বিক্রি" fill="#ef4444" radius={[4, 4, 0, 0]} />
                        <Bar dataKey="বাকি_আদায়" name="বাকি আদায়" fill="#10b981" radius={[4, 4, 0, 0]} />
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                </section>

                {/* Shop Branding Quick Edit */}
                <form
                  onSubmit={handleSaveBranding}
                  className="rounded-2xl bg-slate-900 border border-slate-800 p-5 space-y-3.5"
                >
                  <h2 className="text-base font-semibold text-white">দোকান ব্র্যান্ডিং নিয়ন্ত্রণ</h2>
                  <div className="flex items-center gap-3">
                    <ShopLogo
                      logoDataUrl={brandForm.logoDataUrl}
                      shopName={brandForm.shopName}
                      size="md"
                    />
                    <input
                      ref={logoInputRef}
                      type="file"
                      accept="image/*"
                      onChange={handleLogoUpload}
                      className="hidden"
                    />
                    <button
                      type="button"
                      onClick={() => logoInputRef.current?.click()}
                      className="min-h-[36px] px-3 rounded-lg border border-slate-700 bg-slate-800 hover:bg-slate-700 text-xs font-medium text-white"
                    >
                      লোগো পরিবর্তন
                    </button>
                  </div>
                  <input
                    type="text"
                    value={brandForm.shopName}
                    onChange={(e) => setBrandForm((p) => ({...p, shopName: e.target.value}))}
                    placeholder="দোকানের নাম"
                    className="w-full min-h-[42px] px-3 rounded-xl border border-slate-700 bg-slate-950 text-sm text-white"
                  />
                  <input
                    type="text"
                    value={brandForm.ownerName}
                    onChange={(e) => setBrandForm((p) => ({...p, ownerName: e.target.value}))}
                    placeholder="মালিকের নাম"
                    className="w-full min-h-[42px] px-3 rounded-xl border border-slate-700 bg-slate-950 text-sm text-white"
                  />
                  <input
                    type="tel"
                    value={brandForm.phone}
                    onChange={(e) => setBrandForm((p) => ({...p, phone: e.target.value}))}
                    placeholder="মোবাইল নম্বর"
                    className="w-full min-h-[42px] px-3 rounded-xl border border-slate-700 bg-slate-950 text-sm text-white font-money"
                  />
                  <input
                    type="text"
                    value={brandForm.address}
                    onChange={(e) => setBrandForm((p) => ({...p, address: e.target.value}))}
                    placeholder="ঠিকানা"
                    className="w-full min-h-[42px] px-3 rounded-xl border border-slate-700 bg-slate-950 text-sm text-white"
                  />
                  <button
                    type="submit"
                    className="w-full min-h-[42px] rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-sm font-semibold inline-flex items-center justify-center gap-1.5"
                  >
                    <Save className="w-4 h-4" />
                    আপডেট করুন
                  </button>
                </form>
              </div>

              {/* Recent Audit Logs */}
              <section className="rounded-2xl bg-slate-900 border border-slate-800 overflow-hidden">
                <div className="px-5 py-4 border-b border-slate-800 flex items-center justify-between">
                  <h2 className="text-base font-semibold text-white">সাম্প্রতিক এডমিন কার্যক্রম</h2>
                  <button
                    type="button"
                    onClick={() => setActiveTab('system')}
                    className="text-xs font-medium text-blue-400 hover:underline"
                  >
                    সব লগ দেখুন
                  </button>
                </div>
                {auditLogs.length === 0 ? (
                  <p className="px-5 py-8 text-center text-sm text-slate-400">
                    এখনো কোনো কার্যক্রম রেকর্ড হয়নি।
                  </p>
                ) : (
                  <ul className="divide-y divide-slate-800">
                    {auditLogs.slice(0, 5).map((log) => (
                      <li key={log.id} className="px-5 py-3 flex items-center justify-between gap-3">
                        <div className="min-w-0">
                          <p className="text-sm font-medium text-white truncate">{log.action}</p>
                          <p className="text-xs text-slate-400 truncate">{log.details}</p>
                        </div>
                        <span className="text-[11px] text-slate-500 whitespace-nowrap shrink-0">
                          {formatEnDateBn(log.timestamp.slice(0, 10))}
                        </span>
                      </li>
                    ))}
                  </ul>
                )}
              </section>
            </div>
          )}

          {activeTab === 'controls' && (
            <AdminControlsTab config={adminConfig} onUpdateConfig={handleUpdateConfig} />
          )}

          {activeTab === 'customers' && (
            <div className="space-y-5">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <h1 className="text-xl sm:text-2xl font-bold text-white">কাস্টমার নিয়ন্ত্রণ</h1>
                  <p className="text-sm text-slate-400 tabular-nums">
                    মোট {toBnDigits(customers.length)} জন কাস্টমার · মোট বাকি {formatBDT(totals.allDue)}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setEditingCustomer(null);
                    setCustomerModalOpen(true);
                  }}
                  className="min-h-[44px] px-4 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-sm font-semibold inline-flex items-center justify-center gap-2"
                >
                  <UserPlus className="w-4 h-4" />
                  নতুন কাস্টমার
                </button>
              </div>

              <div className="relative">
                <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={customerSearch}
                  onChange={(e) => setCustomerSearch(e.target.value)}
                  placeholder="নাম, মোবাইল বা ঠিকানা দিয়ে খুঁজুন..."
                  className="w-full min-h-[46px] pl-10 pr-4 rounded-xl border border-slate-700 bg-slate-900 text-sm text-white focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>

              <section className="rounded-2xl bg-slate-900 border border-slate-800 overflow-x-auto">
                {filteredCustomers.length === 0 ? (
                  <p className="px-5 py-12 text-center text-sm text-slate-400">
                    কোনো কাস্টমার পাওয়া যায়নি।
                  </p>
                ) : (
                  <table className="w-full text-sm">
                    <thead className="bg-slate-950/60 text-xs text-slate-400 border-b border-slate-800">
                      <tr>
                        <th className="text-left px-4 py-3 font-medium">কাস্টমার</th>
                        <th className="text-right px-4 py-3 font-medium hidden sm:table-cell">মোট কেনাকাটা</th>
                        <th className="text-right px-4 py-3 font-medium hidden sm:table-cell">মোট জমা</th>
                        <th className="text-right px-4 py-3 font-medium">বর্তমান বাকি</th>
                        <th className="text-right px-4 py-3 font-medium">অ্যাকশন</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-800">
                      {filteredCustomers.map((c) => {
                        const tel = buildTelHref(c.phone);
                        const wa = buildWhatsAppDueLink({
                          phone: c.phone,
                          customerName: c.name,
                          shopName: settings.shopName,
                          dueAmount: c.currentDue,
                          shopPhone: settings.phone,
                        });
                        return (
                          <tr key={c.id} className="hover:bg-slate-800/40">
                            <td className="px-4 py-3.5">
                              <p className="font-semibold text-white">{c.name}</p>
                              <p className="text-xs text-slate-400 font-money">{c.phone}</p>
                            </td>
                            <td className="px-4 py-3.5 text-right font-money text-slate-300 hidden sm:table-cell">
                              {formatBDT(c.totalPurchases)}
                            </td>
                            <td className="px-4 py-3.5 text-right font-money text-emerald-400 hidden sm:table-cell">
                              {formatBDT(c.totalPaid)}
                            </td>
                            <td className="px-4 py-3.5 text-right font-bold font-money">
                              <span className={c.currentDue > 0 ? 'text-red-400' : 'text-emerald-400'}>
                                {formatBDT(c.currentDue)}
                              </span>
                            </td>
                            <td className="px-4 py-3.5 text-right whitespace-nowrap">
                              <div className="inline-flex items-center gap-1">
                                {tel && (
                                  <a
                                    href={tel}
                                    aria-label="কল"
                                    className="p-2 rounded-lg text-slate-400 hover:text-blue-400 hover:bg-slate-800"
                                  >
                                    <Phone className="w-4 h-4" />
                                  </a>
                                )}
                                {wa && c.currentDue > 0 && (
                                  <a
                                    href={wa}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    aria-label="WhatsApp"
                                    className="p-2 rounded-lg text-slate-400 hover:text-emerald-400 hover:bg-slate-800"
                                  >
                                    <MessageCircle className="w-4 h-4" />
                                  </a>
                                )}
                                <button
                                  type="button"
                                  onClick={() => {
                                    setEditingCustomer(c);
                                    setCustomerModalOpen(true);
                                  }}
                                  aria-label="সম্পাদনা"
                                  className="p-2 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800"
                                >
                                  <Pencil className="w-4 h-4" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleDeleteCustomer(c)}
                                  aria-label="মুছুন"
                                  className="p-2 rounded-lg text-slate-400 hover:text-red-400 hover:bg-slate-800"
                                >
                                  <Trash2 className="w-4 h-4" />
                                </button>
                              </div>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                )}
              </section>
            </div>
          )}

          {activeTab === 'transactions' && (
            <div className="space-y-5">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <h1 className="text-xl sm:text-2xl font-bold text-white">লেনদেন নিয়ন্ত্রণ</h1>
                  <p className="text-sm text-slate-400">
                    সকল বিক্রি ও বাকি আদায় সরাসরি সম্পাদনা বা মুছে ফেলুন।
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setEditingSale(null);
                      setSaleModalOpen(true);
                    }}
                    className="min-h-[44px] px-4 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-sm font-semibold inline-flex items-center gap-1.5"
                  >
                    <Plus className="w-4 h-4" />
                    বিক্রি যোগ
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setEditingPayment(null);
                      setPaymentModalOpen(true);
                    }}
                    className="min-h-[44px] px-4 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-sm font-semibold inline-flex items-center gap-1.5"
                  >
                    <HandCoins className="w-4 h-4" />
                    জমা যোগ
                  </button>
                </div>
              </div>

              <div className="flex flex-col sm:flex-row gap-3">
                <div className="grid grid-cols-2 p-1 rounded-xl bg-slate-800 sm:w-64">
                  <button
                    type="button"
                    onClick={() => setTxTab('sales')}
                    className={`min-h-[38px] rounded-lg text-sm font-semibold ${
                      txTab === 'sales' ? 'bg-slate-950 text-white' : 'text-slate-400'
                    }`}
                  >
                    বিক্রি ({toBnDigits(sales.length)})
                  </button>
                  <button
                    type="button"
                    onClick={() => setTxTab('payments')}
                    className={`min-h-[38px] rounded-lg text-sm font-semibold ${
                      txTab === 'payments' ? 'bg-slate-950 text-white' : 'text-slate-400'
                    }`}
                  >
                    আদায় ({toBnDigits(payments.length)})
                  </button>
                </div>
                <div className="relative flex-1">
                  <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="text"
                    value={txSearch}
                    onChange={(e) => setTxSearch(e.target.value)}
                    placeholder="কাস্টমার বা বিবরণ খুঁজুন..."
                    className="w-full min-h-[44px] pl-10 pr-4 rounded-xl border border-slate-700 bg-slate-900 text-sm text-white focus:outline-none focus:ring-2 focus:ring-blue-500"
                  />
                </div>
              </div>

              <section className="rounded-2xl bg-slate-900 border border-slate-800 overflow-x-auto">
                {txTab === 'sales' ? (
                  filteredSales.length === 0 ? (
                    <p className="px-5 py-12 text-center text-sm text-slate-400">
                      কোনো বিক্রি নেই।
                    </p>
                  ) : (
                    <table className="w-full text-sm">
                      <thead className="bg-slate-950/60 text-xs text-slate-400 border-b border-slate-800">
                        <tr>
                          <th className="text-left px-4 py-3 font-medium">তারিখ</th>
                          <th className="text-left px-4 py-3 font-medium">কাস্টমার ও বিবরণ</th>
                          <th className="text-right px-4 py-3 font-medium">মোট</th>
                          <th className="text-right px-4 py-3 font-medium hidden sm:table-cell">নগদ</th>
                          <th className="text-right px-4 py-3 font-medium hidden sm:table-cell">বাকি</th>
                          <th className="text-right px-4 py-3 font-medium">অ্যাকশন</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-800">
                        {filteredSales.map((s) => (
                          <tr key={s.id} className="hover:bg-slate-800/40">
                            <td className="px-4 py-3 text-xs text-slate-400 whitespace-nowrap">
                              {formatEnDateBn(s.date)}
                              <div className="text-[11px]">{formatTimeBn(s.time)}</div>
                            </td>
                            <td className="px-4 py-3">
                              <p className="font-semibold text-white">{s.customerName}</p>
                              <p className="text-xs text-slate-400">{s.description}</p>
                            </td>
                            <td className="px-4 py-3 text-right font-bold font-money whitespace-nowrap">
                              {formatBDT(s.total)}
                            </td>
                            <td className="px-4 py-3 text-right font-money text-emerald-400 hidden sm:table-cell whitespace-nowrap">
                              {formatBDT(s.paidAmount)}
                            </td>
                            <td className="px-4 py-3 text-right font-money text-red-400 hidden sm:table-cell whitespace-nowrap">
                              {formatBDT(s.dueAmount)}
                            </td>
                            <td className="px-4 py-3 text-right whitespace-nowrap">
                              <button
                                type="button"
                                onClick={() => {
                                  setEditingSale(s);
                                  setSaleModalOpen(true);
                                }}
                                className="p-2 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800"
                              >
                                <Pencil className="w-4 h-4" />
                              </button>
                              <button
                                type="button"
                                onClick={() => handleDeleteSale(s)}
                                className="p-2 rounded-lg text-slate-400 hover:text-red-400 hover:bg-slate-800"
                              >
                                <Trash2 className="w-4 h-4" />
                              </button>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  )
                ) : filteredPayments.length === 0 ? (
                  <p className="px-5 py-12 text-center text-sm text-slate-400">
                    কোনো বাকি আদায়ের রেকর্ড নেই।
                  </p>
                ) : (
                  <table className="w-full text-sm">
                    <thead className="bg-slate-950/60 text-xs text-slate-400 border-b border-slate-800">
                      <tr>
                        <th className="text-left px-4 py-3 font-medium">তারিখ</th>
                        <th className="text-left px-4 py-3 font-medium">কাস্টমার</th>
                        <th className="text-left px-4 py-3 font-medium">পদ্ধতি</th>
                        <th className="text-right px-4 py-3 font-medium">জমা</th>
                        <th className="text-right px-4 py-3 font-medium">অ্যাকশন</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-800">
                      {filteredPayments.map((p) => (
                        <tr key={p.id} className="hover:bg-slate-800/40">
                          <td className="px-4 py-3 text-xs text-slate-400 whitespace-nowrap">
                            {formatEnDateBn(p.date)}
                          </td>
                          <td className="px-4 py-3 font-semibold text-white">{p.customerName}</td>
                          <td className="px-4 py-3 text-xs text-slate-300">
                            {paymentMethodLabel(p.method)}
                          </td>
                          <td className="px-4 py-3 text-right font-bold font-money text-emerald-400 whitespace-nowrap">
                            +{formatBDT(p.amount)}
                          </td>
                          <td className="px-4 py-3 text-right whitespace-nowrap">
                            <button
                              type="button"
                              onClick={() => {
                                setEditingPayment(p);
                                setPaymentModalOpen(true);
                              }}
                              className="p-2 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800"
                            >
                              <Pencil className="w-4 h-4" />
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDeletePayment(p)}
                              className="p-2 rounded-lg text-slate-400 hover:text-red-400 hover:bg-slate-800"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                )}
              </section>
            </div>
          )}

          {activeTab === 'system' && (
            <AdminDatabaseTab
              customers={customers}
              sales={sales}
              payments={payments}
              settings={settings}
              adminConfig={adminConfig}
              auditLogs={auditLogs}
              onRestoreBackup={handleRestoreBackup}
              onChangePin={handleChangePin}
              onClearLogs={handleClearLogs}
              onLoadDemo={handleLoadDemo}
              onResetAll={handleResetAll}
              onLockAdmin={handleLockAdmin}
              onToast={pushToast}
            />
          )}
        </main>
      </div>

      {/* Mobile Bottom Nav */}
      <nav className="lg:hidden fixed bottom-0 left-0 right-0 z-40 bg-slate-900/95 backdrop-blur-md border-t border-slate-800 pb-safe">
        <div className="grid grid-cols-5 h-16 items-center">
          {ADMIN_NAV.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveTab(item.id)}
                className={`h-full flex flex-col items-center justify-center gap-0.5 ${
                  active ? 'text-blue-400' : 'text-slate-400'
                }`}
              >
                <Icon className="w-5 h-5" strokeWidth={active ? 2.4 : 1.9} />
                <span className="text-[11px] font-medium">{item.label}</span>
              </button>
            );
          })}
        </div>
      </nav>

      {/* Modals */}
      <CustomerModal
        open={customerModalOpen}
        initialCustomer={editingCustomer}
        onClose={() => {
          setCustomerModalOpen(false);
          setEditingCustomer(null);
        }}
        onSave={handleSaveCustomer}
      />
      <SaleModal
        open={saleModalOpen}
        customers={customerSummaries}
        initialSale={editingSale}
        onClose={() => {
          setSaleModalOpen(false);
          setEditingSale(null);
        }}
        onQuickAddCustomer={() => {
          setEditingCustomer(null);
          setCustomerModalOpen(true);
        }}
        onSave={handleSaveSale}
      />
      <PaymentModal
        open={paymentModalOpen}
        customers={customerSummaries}
        initialPayment={editingPayment}
        onClose={() => {
          setPaymentModalOpen(false);
          setEditingPayment(null);
        }}
        onSave={handleSavePayment}
      />
      <ConfirmDialog
        open={confirmState.open}
        title={confirmState.title}
        message={confirmState.message}
        confirmLabel={confirmState.confirmLabel}
        danger={confirmState.danger}
        onConfirm={() => void confirmState.onConfirm()}
        onCancel={() => setConfirmState((s) => ({...s, open: false}))}
      />
      <ToastStack toasts={toasts} onDismiss={dismissToast} />
    </div>
  );
}
