/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import {useCallback, useEffect, useMemo, useState} from 'react';
import {
  BarChart3,
  BookOpen,
  HandCoins,
  Home,
  Lock,
  Megaphone,
  Moon,
  Plus,
  ReceiptText,
  Settings,
  ShieldCheck,
  Sun,
  Users,
  WifiOff,
} from 'lucide-react';
import type {
  AdminConfig,
  Customer,
  CustomerSummary,
  NavTab,
  Payment,
  PaymentMethod,
  Sale,
  ShopSettings,
  ToastMessage,
} from './types';
import {
  broadcastSync,
  buildDemoDataset,
  DEFAULT_ADMIN_CONFIG,
  DEFAULT_SETTINGS,
  loadAllData,
  removeCustomer,
  removePayment,
  removeSale,
  replaceAllData,
  saveMirrorSnapshot,
  saveSettings,
  subscribeSync,
  upsertCustomer,
  upsertPayment,
  upsertSale,
} from './db/database';
import {computeCustomerSummaries, computeDailySummary} from './utils/accounting';
import {
  formatBDT,
  formatEnDateBn,
  generateId,
  getBanglaDate,
  getTodayLocalDate,
  roundMoney,
  toBnDigits,
} from './utils/bengali';
import {useOnlineStatus} from './hooks/usePWAInstall';
import {ShopLogo} from './components/ShopLogo';
import {ConfirmDialog} from './components/ConfirmDialog';
import {ToastStack} from './components/Toast';
import {PWAInstallButton} from './components/PWAInstallButton';
import {CustomerModal} from './components/CustomerModal';
import {SaleModal} from './components/SaleModal';
import {PaymentModal} from './components/PaymentModal';
import {DashboardView} from './views/DashboardView';
import {CustomersView} from './views/CustomersView';
import {SalesView} from './views/SalesView';
import {DueView} from './views/DueView';
import {ReportsView} from './views/ReportsView';
import {SettingsView} from './views/SettingsView';

const NAV_ITEMS: {id: NavTab; label: string; icon: typeof Home}[] = [
  {id: 'home', label: 'হোম', icon: Home},
  {id: 'customers', label: 'কাস্টমার', icon: Users},
  {id: 'sales', label: 'বিক্রি', icon: ReceiptText},
  {id: 'due', label: 'বাকি', icon: BookOpen},
  {id: 'reports', label: 'রিপোর্ট', icon: BarChart3},
];

interface ConfirmState {
  open: boolean;
  title: string;
  message: string;
  confirmLabel?: string;
  danger?: boolean;
  onConfirm: () => Promise<void> | void;
}

export default function App() {
  const isOnline = useOnlineStatus();

  const [loading, setLoading] = useState(true);
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [sales, setSales] = useState<Sale[]>([]);
  const [payments, setPayments] = useState<Payment[]>([]);
  const [settings, setSettings] = useState<ShopSettings>(DEFAULT_SETTINGS);
  const [adminConfig, setAdminConfig] = useState<AdminConfig>(DEFAULT_ADMIN_CONFIG);

  const [activeTab, setActiveTab] = useState<NavTab>('home');
  const [showSettings, setShowSettings] = useState(false);
  const [selectedCustomerId, setSelectedCustomerId] = useState<string | null>(null);

  // Modals state
  const [customerModalOpen, setCustomerModalOpen] = useState(false);
  const [editingCustomer, setEditingCustomer] = useState<Customer | null>(null);

  const [saleModalOpen, setSaleModalOpen] = useState(false);
  const [editingSale, setEditingSale] = useState<Sale | null>(null);
  const [saleDefaultCustomerId, setSaleDefaultCustomerId] = useState<string | null>(null);

  const [paymentModalOpen, setPaymentModalOpen] = useState(false);
  const [editingPayment, setEditingPayment] = useState<Payment | null>(null);
  const [paymentDefaultCustomerId, setPaymentDefaultCustomerId] = useState<string | null>(null);

  const [confirmState, setConfirmState] = useState<ConfirmState>({
    open: false,
    title: '',
    message: '',
    onConfirm: () => {},
  });

  const [toasts, setToasts] = useState<ToastMessage[]>([]);

  const pushToast = useCallback((text: string, tone: 'success' | 'error' | 'info' = 'success') => {
    const id = generateId('toast');
    setToasts((prev) => [...prev.slice(-2), {id, text, tone}]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 3400);
  }, []);

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  // Load database on startup & subscribe to real-time sync from separate Admin Panel app
  useEffect(() => {
    let active = true;
    const load = () => {
      loadAllData()
        .then((snap) => {
          if (!active) return;
          setCustomers(snap.customers);
          setSales(snap.sales);
          setPayments(snap.payments);
          setSettings(snap.settings);
          setAdminConfig(snap.adminConfig);
        })
        .finally(() => {
          if (active) setLoading(false);
        });
    };
    load();

    const unsub = subscribeSync((msg) => {
      if (msg.source === 'admin') {
        load();
      }
    });

    return () => {
      active = false;
      unsub();
    };
  }, []);

  // Sync dark mode class on <html>
  useEffect(() => {
    if (settings.darkMode) {
      document.documentElement.classList.add('dark');
    } else {
      document.documentElement.classList.remove('dark');
    }
    try {
      localStorage.setItem('dokan_hisab_theme', settings.darkMode ? 'dark' : 'light');
    } catch {
      // ignore
    }
  }, [settings.darkMode]);

  // Auto-mirror backup whenever data changes (after initial load)
  useEffect(() => {
    if (loading) return;
    if (!settings.autoBackupEnabled) return;
    saveMirrorSnapshot({customers, sales, payments, settings, adminConfig});
  }, [loading, customers, sales, payments, settings, adminConfig]);

  // Derived accounting state
  const customerSummaries = useMemo(
    () => computeCustomerSummaries(customers, sales, payments),
    [customers, sales, payments],
  );

  const today = getTodayLocalDate();
  const todaySummary = useMemo(
    () => computeDailySummary(today, sales, payments),
    [today, sales, payments],
  );

  const totalReceivable = useMemo(
    () => roundMoney(customerSummaries.reduce((acc, c) => acc + c.currentDue, 0)),
    [customerSummaries],
  );

  const dueCustomersCount = useMemo(
    () => customerSummaries.filter((c) => c.currentDue > 0).length,
    [customerSummaries],
  );

  const isDatabaseEmpty =
    customers.length === 0 && sales.length === 0 && payments.length === 0;

  // CRUD handlers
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
      const updated: Customer = {
        ...existing,
        name: data.name,
        phone: data.phone,
        address: data.address,
        openingDue: data.openingDue,
        note: data.note,
        updatedAt: nowIso,
      };
      await upsertCustomer(updated);
      setCustomers((prev) => prev.map((c) => (c.id === updated.id ? updated : c)));
      // Keep customer name snapshot synced across sales & payments
      if (existing.name !== updated.name) {
        const updatedSales = sales.map((s) =>
          s.customerId === updated.id ? {...s, customerName: updated.name} : s,
        );
        const updatedPayments = payments.map((p) =>
          p.customerId === updated.id ? {...p, customerName: updated.name} : p,
        );
        setSales(updatedSales);
        setPayments(updatedPayments);
        await Promise.all([
          ...updatedSales
            .filter((s) => s.customerId === updated.id)
            .map((s) => upsertSale(s)),
          ...updatedPayments
            .filter((p) => p.customerId === updated.id)
            .map((p) => upsertPayment(p)),
        ]);
      }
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
      setCustomers((prev) => [...prev, created]);
      // If adding customer while SaleModal is open, auto-select them!
      if (saleModalOpen) {
        setSaleDefaultCustomerId(created.id);
      }
      pushToast(`${created.name} সফলভাবে যোগ হয়েছে।`, 'success');
    }
    broadcastSync('shop', 'data-updated');
  };

  const handleRequestDeleteCustomer = (customer: CustomerSummary) => {
    if (!adminConfig.features.allowDeleteTransactions) {
      pushToast('এডমিন প্যানেল থেকে মুছে ফেলার অনুমতি বন্ধ রাখা হয়েছে।', 'error');
      return;
    }
    const hasTx =
      sales.some((s) => s.customerId === customer.id) ||
      payments.some((p) => p.customerId === customer.id);

    setConfirmState({
      open: true,
      title: 'কাস্টমার মুছে ফেলবেন?',
      message: hasTx
        ? `"${customer.name}"-এর সাথে যুক্ত সকল বিক্রি ও জমার হিসাবও স্থায়ীভাবে মুছে যাবে। আপনি কি নিশ্চিত?`
        : `"${customer.name}"-কে তালিকা থেকে মুছে ফেলতে চান?`,
      confirmLabel: 'হ্যাঁ, মুছে ফেলুন',
      danger: true,
      onConfirm: async () => {
        const custSales = sales.filter((s) => s.customerId === customer.id);
        const custPayments = payments.filter((p) => p.customerId === customer.id);
        await Promise.all([
          removeCustomer(customer.id),
          ...custSales.map((s) => removeSale(s.id)),
          ...custPayments.map((p) => removePayment(p.id)),
        ]);
        setCustomers((prev) => prev.filter((c) => c.id !== customer.id));
        setSales((prev) => prev.filter((s) => s.customerId !== customer.id));
        setPayments((prev) => prev.filter((p) => p.customerId !== customer.id));
        if (selectedCustomerId === customer.id) {
          setSelectedCustomerId(null);
        }
        setConfirmState((s) => ({...s, open: false}));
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
    // Enforce admin-configured transaction & customer due limits
    if (
      adminConfig.limits.maxSingleSaleAmount > 0 &&
      data.total > adminConfig.limits.maxSingleSaleAmount
    ) {
      throw new Error(
        `এডমিন কর্তৃক নির্ধারিত একক বিক্রির সর্বোচ্চ সীমা (${formatBDT(adminConfig.limits.maxSingleSaleAmount)}) অতিক্রম করেছে।`,
      );
    }
    if (
      data.customerId &&
      data.dueAmount > 0 &&
      adminConfig.limits.maxCustomerDueLimit > 0
    ) {
      const cust = customerSummaries.find((c) => c.id === data.customerId);
      const prevSaleDue = data.id
        ? sales.find((s) => s.id === data.id && s.customerId === data.customerId)?.dueAmount ?? 0
        : 0;
      const projectedDue = roundMoney((cust?.currentDue ?? 0) - prevSaleDue + data.dueAmount);
      if (projectedDue > adminConfig.limits.maxCustomerDueLimit) {
        throw new Error(
          `এই বিক্রিতে কাস্টমারের মোট বাকি (${formatBDT(projectedDue)}) এডমিন সীমা (${formatBDT(adminConfig.limits.maxCustomerDueLimit)}) অতিক্রম করবে।`,
        );
      }
    }

    const nowIso = new Date().toISOString();
    if (data.id) {
      const existing = sales.find((s) => s.id === data.id);
      if (!existing) return;
      const updated: Sale = {
        ...existing,
        customerId: data.customerId,
        customerName: data.customerName,
        description: data.description,
        date: data.date,
        time: data.time,
        total: data.total,
        paidAmount: data.paidAmount,
        dueAmount: data.dueAmount,
        note: data.note,
        updatedAt: nowIso,
      };
      await upsertSale(updated);
      setSales((prev) => prev.map((s) => (s.id === updated.id ? updated : s)));
      pushToast('বিক্রি আপডেট হয়েছে।', 'success');
    } else {
      // Idempotency guard to prevent accidental double entries
      if (sales.some((s) => s.idempotencyKey === data.idempotencyKey)) {
        pushToast('এই লেনদেনটি ইতিমধ্যেই সংরক্ষিত হয়েছে।', 'info');
        return;
      }
      const created: Sale = {
        id: generateId('sale'),
        idempotencyKey: data.idempotencyKey,
        customerId: data.customerId,
        customerName: data.customerName,
        description: data.description,
        date: data.date,
        time: data.time,
        total: data.total,
        paidAmount: data.paidAmount,
        dueAmount: data.dueAmount,
        note: data.note,
        createdAt: nowIso,
        updatedAt: nowIso,
      };
      await upsertSale(created);
      setSales((prev) => [created, ...prev]);
      pushToast(
        data.dueAmount > 0
          ? `বিক্রি সংরক্ষিত (বাকি ${formatBDT(data.dueAmount)})`
          : `বিক্রি সংরক্ষিত (${formatBDT(data.total)})`,
        'success',
      );
    }
    broadcastSync('shop', 'data-updated');
  };

  const handleRequestDeleteSale = (sale: Sale) => {
    if (!adminConfig.features.allowDeleteTransactions) {
      pushToast('এডমিন প্যানেল থেকে বিক্রি মুছে ফেলা বন্ধ রাখা হয়েছে।', 'error');
      return;
    }
    setConfirmState({
      open: true,
      title: 'বিক্রির হিসাব মুছবেন?',
      message: `${sale.customerName}-এর ${formatBDT(sale.total)} টাকার বিক্রিটি মুছে ফেলতে চান? কাস্টমারের বাকি স্বয়ংক্রিয়ভাবে সমন্বয় হবে।`,
      confirmLabel: 'হ্যাঁ, মুছে ফেলুন',
      danger: true,
      onConfirm: async () => {
        await removeSale(sale.id);
        setSales((prev) => prev.filter((s) => s.id !== sale.id));
        setConfirmState((s) => ({...s, open: false}));
        pushToast('বিক্রির হিসাব মুছে ফেলা হয়েছে।', 'info');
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
      const updated: Payment = {
        ...existing,
        amount: data.amount,
        date: data.date,
        time: data.time,
        method: data.method,
        note: data.note,
        updatedAt: nowIso,
      };
      await upsertPayment(updated);
      setPayments((prev) => prev.map((p) => (p.id === updated.id ? updated : p)));
      pushToast('বাকি আদায়ের তথ্য আপডেট হয়েছে।', 'success');
    } else {
      if (payments.some((p) => p.idempotencyKey === data.idempotencyKey)) {
        pushToast('এই জমা এন্ট্রিটি ইতিমধ্যেই সংরক্ষিত হয়েছে।', 'info');
        return;
      }
      const created: Payment = {
        id: generateId('pay'),
        idempotencyKey: data.idempotencyKey,
        customerId: data.customerId,
        customerName: data.customerName,
        amount: data.amount,
        date: data.date,
        time: data.time,
        method: data.method,
        note: data.note,
        createdAt: nowIso,
        updatedAt: nowIso,
      };
      await upsertPayment(created);
      setPayments((prev) => [created, ...prev]);
      pushToast(`${data.customerName} থেকে ${formatBDT(data.amount)} জমা নেওয়া হয়েছে।`, 'success');
    }
    broadcastSync('shop', 'data-updated');
  };

  const handleRequestDeletePayment = (payment: Payment) => {
    if (!adminConfig.features.allowDeleteTransactions) {
      pushToast('এডমিন প্যানেল থেকে জমার হিসাব মুছে ফেলা বন্ধ রাখা হয়েছে।', 'error');
      return;
    }
    setConfirmState({
      open: true,
      title: 'জমার হিসাব মুছবেন?',
      message: `${payment.customerName}-এর ${formatBDT(payment.amount)} টাকা জমার রেকর্ডটি মুছে ফেলবেন? এতে তার বাকি আবার বাড়বে।`,
      confirmLabel: 'হ্যাঁ, মুছে ফেলুন',
      danger: true,
      onConfirm: async () => {
        await removePayment(payment.id);
        setPayments((prev) => prev.filter((p) => p.id !== payment.id));
        setConfirmState((s) => ({...s, open: false}));
        pushToast('জমার হিসাব মুছে ফেলা হয়েছে।', 'info');
      },
    });
  };

  const handleSaveSettings = async (next: ShopSettings) => {
    setSettings(next);
    await saveSettings(next);
    broadcastSync('shop', 'data-updated');
  };

  const handleToggleDarkMode = async () => {
    const next = {...settings, darkMode: !settings.darkMode};
    setSettings(next);
    await saveSettings(next);
  };

  const handleRestoreBackup = async (data: {
    customers: Customer[];
    sales: Sale[];
    payments: Payment[];
    settings: ShopSettings;
  }) => {
    if (!adminConfig.features.allowShopSettingsEdit) {
      pushToast('এডমিন প্যানেল থেকে ব্যাকআপ রিস্টোর বন্ধ রাখা হয়েছে।', 'error');
      return;
    }
    await replaceAllData({...data, adminConfig});
    setCustomers(data.customers);
    setSales(data.sales);
    setPayments(data.payments);
    setSettings(data.settings);
    setSelectedCustomerId(null);
  };

  const handleLoadDemo = () => {
    const run = async () => {
      const demo = buildDemoDataset();
      const mergedSettings = {...demo.settings, darkMode: settings.darkMode};
      const snapshot = {...demo, settings: mergedSettings, adminConfig};
      await replaceAllData(snapshot);
      setCustomers(snapshot.customers);
      setSales(snapshot.sales);
      setPayments(snapshot.payments);
      setSettings(snapshot.settings);
      setConfirmState((s) => ({...s, open: false}));
      setShowSettings(false);
      pushToast('নমুনা ডেটা সফলভাবে লোড হয়েছে।', 'success');
    };

    if (isDatabaseEmpty) {
      void run();
    } else {
      setConfirmState({
        open: true,
        title: 'নমুনা ডেটা লোড করবেন?',
        message: 'বর্তমান সব হিসাব পরিবর্তন করে নমুনা ডেটা লোড হবে। আগে ব্যাকআপ রেখে নিতে পারেন।',
        confirmLabel: 'হ্যাঁ, লোড করুন',
        danger: false,
        onConfirm: run,
      });
    }
  };

  const handleRequestClearAll = () => {
    if (!adminConfig.features.allowShopSettingsEdit) {
      pushToast('এডমিন প্যানেল থেকে ডেটা রিসেট বন্ধ রাখা হয়েছে।', 'error');
      return;
    }
    setConfirmState({
      open: true,
      title: 'সব ডেটা মুছে ফেলবেন?',
      message: 'সকল কাস্টমার, বিক্রি এবং বাকি আদায়ের তথ্য স্থায়ীভাবে মুছে যাবে। আপনি কি নিশ্চিত?',
      confirmLabel: 'হ্যাঁ, সব মুছে ফেলুন',
      danger: true,
      onConfirm: async () => {
        const empty = {
          customers: [],
          sales: [],
          payments: [],
          settings: {...settings, lastBackupAt: undefined},
        };
        await replaceAllData(empty);
        setCustomers([]);
        setSales([]);
        setPayments([]);
        setSettings(empty.settings);
        setSelectedCustomerId(null);
        setConfirmState((s) => ({...s, open: false}));
        pushToast('সব ডেটা রিসেট করা হয়েছে।', 'info');
      },
    });
  };

  // Modal openers with Admin Permission guards
  const openNewSale = (custId: string | null = null) => {
    if (!adminConfig.features.allowSalesEntry) {
      pushToast('এডমিন প্যানেল থেকে নতুন বিক্রি এন্ট্রি বন্ধ রাখা হয়েছে।', 'error');
      return;
    }
    setEditingSale(null);
    setSaleDefaultCustomerId(custId);
    setSaleModalOpen(true);
  };

  const openEditSale = (sale: Sale) => {
    if (!adminConfig.features.allowSalesEntry) {
      pushToast('এডমিন প্যানেল থেকে বিক্রি সম্পাদনা বন্ধ রাখা হয়েছে।', 'error');
      return;
    }
    setEditingSale(sale);
    setSaleDefaultCustomerId(sale.customerId);
    setSaleModalOpen(true);
  };

  const openCollectDue = (custId: string | null = null) => {
    if (!adminConfig.features.allowDueCollection) {
      pushToast('এডমিন প্যানেল থেকে টাকা জমা নেওয়া বন্ধ রাখা হয়েছে।', 'error');
      return;
    }
    setEditingPayment(null);
    setPaymentDefaultCustomerId(custId);
    setPaymentModalOpen(true);
  };

  const openEditPayment = (payment: Payment) => {
    if (!adminConfig.features.allowDueCollection) {
      pushToast('এডমিন প্যানেল থেকে জমা সম্পাদনা বন্ধ রাখা হয়েছে।', 'error');
      return;
    }
    setEditingPayment(payment);
    setPaymentDefaultCustomerId(payment.customerId);
    setPaymentModalOpen(true);
  };

  const openAddCustomer = () => {
    if (!adminConfig.features.allowCustomerEdit) {
      pushToast('এডমিন প্যানেল থেকে নতুন কাস্টমার যোগ বন্ধ রাখা হয়েছে।', 'error');
      return;
    }
    setEditingCustomer(null);
    setCustomerModalOpen(true);
  };

  const openEditCustomer = (customer: Customer) => {
    if (!adminConfig.features.allowCustomerEdit) {
      pushToast('এডমিন প্যানেল থেকে কাস্টমার সম্পাদনা বন্ধ রাখা হয়েছে।', 'error');
      return;
    }
    setEditingCustomer(customer);
    setCustomerModalOpen(true);
  };

  const handleNavigate = (tab: NavTab) => {
    setShowSettings(false);
    setActiveTab(tab);
    if (tab !== 'customers') {
      setSelectedCustomerId(null);
    }
    window.scrollTo({top: 0, behavior: 'smooth'});
  };

  const handleOpenCustomerProfile = (customerId: string) => {
    setShowSettings(false);
    setSelectedCustomerId(customerId);
    setActiveTab('customers');
    window.scrollTo({top: 0, behavior: 'smooth'});
  };

  if (!loading && adminConfig.appLocked) {
    return (
      <div className="min-h-dvh bg-[#0B1120] text-slate-100 flex items-center justify-center p-5">
        <div className="w-full max-w-md rounded-2xl bg-slate-900 border border-slate-800 p-7 text-center shadow-2xl">
          <div className="w-14 h-14 rounded-2xl bg-red-950/70 border border-red-800/60 text-red-400 flex items-center justify-center mx-auto">
            <Lock className="w-7 h-7" />
          </div>
          <h1 className="mt-4 text-xl font-bold text-white">{settings.shopName}</h1>
          <p className="mt-2 text-sm text-slate-300 leading-relaxed">
            {adminConfig.lockMessage ||
              'সাময়িক রক্ষণাবেক্ষণের জন্য দোকান হিসাব অ্যাপটি বন্ধ রাখা হয়েছে।'}
          </p>
          <div className="mt-6">
            <a
              href="/admin.html"
              className="min-h-[46px] px-5 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors"
            >
              <ShieldCheck className="w-4 h-4" />
              এডমিন প্যানেল খুলুন
            </a>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-dvh bg-[#F4F8FC] dark:bg-[#0B1220] text-slate-900 dark:text-slate-100 flex">
      {/* Desktop Sidebar Navigation */}
      <aside className="hidden lg:flex lg:flex-col lg:w-64 lg:fixed lg:inset-y-0 lg:left-0 bg-white dark:bg-slate-900 border-r border-slate-200 dark:border-slate-800 z-30 no-print">
        <div className="px-5 py-5 border-b border-slate-100 dark:border-slate-800 flex items-center gap-3">
          <ShopLogo logoDataUrl={settings.logoDataUrl} shopName={settings.shopName} size="md" />
          <div className="min-w-0">
            <p className="text-base font-bold text-slate-900 dark:text-slate-100 truncate">
              {settings.shopName}
            </p>
            <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
              দোকান হিসাব
            </p>
          </div>
        </div>

        <nav className="flex-1 px-3 py-4 space-y-1">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = !showSettings && activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => handleNavigate(item.id)}
                className={`w-full min-h-[46px] px-3.5 rounded-xl flex items-center justify-between text-sm font-semibold transition-colors ${
                  active
                    ? 'bg-blue-700 text-white shadow-xs'
                    : 'text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                }`}
              >
                <span className="flex items-center gap-3">
                  <Icon className="w-5 h-5 shrink-0" />
                  <span>{item.label}</span>
                </span>
                {item.id === 'due' && dueCustomersCount > 0 && (
                  <span
                    className={`text-xs font-money ${
                      active ? 'text-blue-100' : 'text-red-600 dark:text-red-400'
                    }`}
                  >
                    {toBnDigits(dueCustomersCount)}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        <div className="px-3 py-3 space-y-2 border-t border-slate-100 dark:border-slate-800">
          <button
            type="button"
            onClick={() => openNewSale(null)}
            className="w-full min-h-[44px] rounded-xl bg-blue-50 dark:bg-blue-950/60 text-blue-800 dark:text-blue-300 hover:bg-blue-100 dark:hover:bg-blue-950 text-sm font-semibold flex items-center justify-center gap-2 transition-colors"
          >
            <Plus className="w-4 h-4" />
            নতুন বিক্রি
          </button>
          <button
            type="button"
            onClick={() => openCollectDue(null)}
            className="w-full min-h-[44px] rounded-xl bg-emerald-50 dark:bg-emerald-950/60 text-emerald-800 dark:text-emerald-300 hover:bg-emerald-100 dark:hover:bg-emerald-950 text-sm font-semibold flex items-center justify-center gap-2 transition-colors"
          >
            <HandCoins className="w-4 h-4" />
            টাকা জমা
          </button>
          <PWAInstallButton />
        </div>

        <div className="px-3 py-3 border-t border-slate-100 dark:border-slate-800 space-y-1">
          <button
            type="button"
            onClick={handleToggleDarkMode}
            className="w-full min-h-[42px] px-3 rounded-xl flex items-center gap-3 text-sm text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            {settings.darkMode ? (
              <Sun className="w-4 h-4 text-amber-400" />
            ) : (
              <Moon className="w-4 h-4 text-slate-500" />
            )}
            <span>{settings.darkMode ? 'হালকা মোড' : 'ডার্ক মোড'}</span>
          </button>
          <button
            type="button"
            onClick={() => setShowSettings(true)}
            className={`w-full min-h-[42px] px-3 rounded-xl flex items-center gap-3 text-sm transition-colors ${
              showSettings
                ? 'bg-slate-200 dark:bg-slate-800 text-slate-900 dark:text-slate-100 font-semibold'
                : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
            }`}
          >
            <Settings className="w-4 h-4" />
            <span>সেটিংস ও ব্যাকআপ</span>
          </button>
          <a
            href="/admin.html"
            className="w-full min-h-[42px] px-3 rounded-xl flex items-center gap-3 text-sm text-blue-700 dark:text-blue-400 hover:bg-blue-50 dark:hover:bg-blue-950/40 font-medium transition-colors"
          >
            <ShieldCheck className="w-4 h-4" />
            <span>এডমিন প্যানেল</span>
          </a>
          <div className="px-3 pt-2 text-[11px] text-slate-400 dark:text-slate-500 leading-snug">
            <p>{formatEnDateBn(today)}</p>
            <p>{getBanglaDate(today)}</p>
          </div>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col min-w-0 lg:pl-64">
        {/* Compact Mobile Top App Bar (56px) */}
        <header className="lg:hidden sticky top-0 z-30 h-14 bg-white/95 dark:bg-slate-900/95 backdrop-blur-md border-b border-slate-200 dark:border-slate-800 px-3.5 flex items-center justify-between gap-2 no-print">
          <button
            type="button"
            onClick={() => handleNavigate('home')}
            className="flex items-center gap-2.5 min-w-0"
          >
            <ShopLogo logoDataUrl={settings.logoDataUrl} shopName={settings.shopName} size="sm" />
            <span className="text-base font-bold text-slate-900 dark:text-slate-100 truncate">
              {settings.shopName}
            </span>
          </button>

          <div className="flex items-center gap-1 shrink-0">
            <PWAInstallButton compact />
            <button
              type="button"
              onClick={handleToggleDarkMode}
              aria-label="থিম পরিবর্তন"
              className="min-w-[40px] min-h-[40px] rounded-xl flex items-center justify-center text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
            >
              {settings.darkMode ? <Sun className="w-5 h-5 text-amber-400" /> : <Moon className="w-5 h-5" />}
            </button>
            <button
              type="button"
              onClick={() => setShowSettings((prev) => !prev)}
              aria-label="সেটিংস"
              className={`min-w-[40px] min-h-[40px] rounded-xl flex items-center justify-center transition-colors ${
                showSettings
                  ? 'bg-blue-50 text-blue-700 dark:bg-blue-950/60 dark:text-blue-400'
                  : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
              }`}
            >
              <Settings className="w-5 h-5" />
            </button>
          </div>
        </header>

        {/* Main Viewport */}
        <main className="flex-1 w-full max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 pt-4 sm:pt-6 pb-24 lg:pb-10">
          {!isOnline && (
            <div className="mb-4 px-4 py-2.5 rounded-xl bg-amber-50 dark:bg-amber-950/50 border border-amber-200 dark:border-amber-900 text-amber-900 dark:text-amber-200 text-xs sm:text-sm flex items-center gap-2 no-print">
              <WifiOff className="w-4 h-4 shrink-0" />
              <span>অফলাইন মোডে চলছে — আপনার সব হিসাব ফোনে নিরাপদে সংরক্ষিত হচ্ছে।</span>
            </div>
          )}

          {adminConfig.announcementEnabled && adminConfig.announcement.trim() && (
            <div className="mb-4 px-4 py-3 rounded-xl bg-blue-50 dark:bg-blue-950/50 border border-blue-200 dark:border-blue-900 text-blue-900 dark:text-blue-100 text-xs sm:text-sm flex items-start gap-2.5 no-print">
              <Megaphone className="w-4 h-4 shrink-0 mt-0.5 text-blue-700 dark:text-blue-400" />
              <span className="leading-relaxed">{adminConfig.announcement}</span>
            </div>
          )}

          {loading ? (
            <div className="space-y-4 animate-pulse">
              <div className="h-44 rounded-2xl bg-slate-200/70 dark:bg-slate-800" />
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
                <div className="h-24 rounded-2xl bg-slate-200/70 dark:bg-slate-800" />
                <div className="h-24 rounded-2xl bg-slate-200/70 dark:bg-slate-800" />
                <div className="h-24 rounded-2xl bg-slate-200/70 dark:bg-slate-800" />
                <div className="h-24 rounded-2xl bg-slate-200/70 dark:bg-slate-800" />
              </div>
              <div className="h-64 rounded-2xl bg-slate-200/70 dark:bg-slate-800" />
            </div>
          ) : showSettings ? (
            <SettingsView
              settings={settings}
              customers={customers}
              sales={sales}
              payments={payments}
              allowSettingsEdit={adminConfig.features.allowShopSettingsEdit}
              onClose={() => setShowSettings(false)}
              onSaveSettings={handleSaveSettings}
              onRestoreBackup={handleRestoreBackup}
              onClearAll={handleRequestClearAll}
              onLoadDemo={handleLoadDemo}
              onToast={pushToast}
            />
          ) : activeTab === 'home' ? (
            <DashboardView
              todaySummary={todaySummary}
              totalReceivable={totalReceivable}
              totalCustomers={customers.length}
              dueCustomersCount={dueCustomersCount}
              isDatabaseEmpty={isDatabaseEmpty}
              onNewSale={() => openNewSale(null)}
              onCollectDue={() => openCollectDue(null)}
              onAddCustomer={openAddCustomer}
              onEditSale={openEditSale}
              onDeleteSale={handleRequestDeleteSale}
              onEditPayment={openEditPayment}
              onDeletePayment={handleRequestDeletePayment}
              onNavigate={handleNavigate}
              onLoadDemo={handleLoadDemo}
            />
          ) : activeTab === 'customers' ? (
            <CustomersView
              customers={customerSummaries}
              sales={sales}
              payments={payments}
              settings={settings}
              selectedCustomerId={selectedCustomerId}
              onSelectCustomer={setSelectedCustomerId}
              onAddCustomer={openAddCustomer}
              onEditCustomer={openEditCustomer}
              onDeleteCustomer={handleRequestDeleteCustomer}
              onNewSaleForCustomer={(id) => openNewSale(id)}
              onCollectDueForCustomer={(id) => openCollectDue(id)}
              onEditSale={openEditSale}
              onDeleteSale={handleRequestDeleteSale}
              onEditPayment={openEditPayment}
              onDeletePayment={handleRequestDeletePayment}
            />
          ) : activeTab === 'sales' ? (
            <SalesView
              sales={sales}
              payments={payments}
              onNewSale={() => openNewSale(null)}
              onCollectDue={() => openCollectDue(null)}
              onEditSale={openEditSale}
              onDeleteSale={handleRequestDeleteSale}
              onEditPayment={openEditPayment}
              onDeletePayment={handleRequestDeletePayment}
            />
          ) : activeTab === 'due' ? (
            <DueView
              customers={customerSummaries}
              settings={settings}
              onCollectDue={(id) => openCollectDue(id)}
              onOpenCustomer={handleOpenCustomerProfile}
            />
          ) : (
            <ReportsView
              customers={customerSummaries}
              sales={sales}
              payments={payments}
              settings={settings}
              allowExports={adminConfig.features.allowExports}
              onEditSale={openEditSale}
              onDeleteSale={handleRequestDeleteSale}
              onEditPayment={openEditPayment}
              onDeletePayment={handleRequestDeletePayment}
              onToast={pushToast}
            />
          )}
        </main>
      </div>

      {/* Fixed Mobile Bottom Navigation Bar (5 Tabs, h-16 = 64px) */}
      <nav
        aria-label="প্রধান নেভিগেশন"
        className="lg:hidden fixed bottom-0 left-0 right-0 z-40 bg-white/95 dark:bg-slate-900/95 backdrop-blur-md border-t border-slate-200 dark:border-slate-800 pb-safe no-print"
      >
        <div className="grid grid-cols-5 h-16 items-center">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = !showSettings && activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => handleNavigate(item.id)}
                className={`relative h-full flex flex-col items-center justify-center gap-0.5 transition-colors ${
                  active
                    ? 'text-blue-700 dark:text-blue-400'
                    : 'text-slate-500 dark:text-slate-400'
                }`}
              >
                <Icon className="w-5 h-5" strokeWidth={active ? 2.4 : 1.9} />
                <span className={`text-[11px] leading-tight ${active ? 'font-bold' : 'font-medium'}`}>
                  {item.label}
                </span>
              </button>
            );
          })}
        </div>
      </nav>

      {/* Modals & Dialogs */}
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
        defaultCustomerId={saleDefaultCustomerId}
        onClose={() => {
          setSaleModalOpen(false);
          setEditingSale(null);
          setSaleDefaultCustomerId(null);
        }}
        onQuickAddCustomer={openAddCustomer}
        onSave={handleSaveSale}
      />

      <PaymentModal
        open={paymentModalOpen}
        customers={customerSummaries}
        initialPayment={editingPayment}
        defaultCustomerId={paymentDefaultCustomerId}
        onClose={() => {
          setPaymentModalOpen(false);
          setEditingPayment(null);
          setPaymentDefaultCustomerId(null);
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
