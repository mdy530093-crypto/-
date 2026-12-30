import type {
  AdminConfig,
  AuditLogCategory,
  AuditLogEntry,
  BackupPayload,
  Customer,
  Payment,
  Sale,
  ShopSettings,
} from '../types';
import {
  generateId,
  getCurrentLocalTime,
  getTodayLocalDate,
  roundMoney,
  shiftDate,
} from '../utils/bengali';

const DB_NAME = 'dokan_hisab_db';
const DB_VERSION = 2; // v2 adds adminConfig & auditLogs while preserving all v1 records
const LS_MIRROR_KEY = 'dokan_hisab_backup_mirror_v1';
const LS_THEME_KEY = 'dokan_hisab_theme';
const LS_ADMIN_CONFIG_KEY = 'dokan_hisab_admin_config_v1';
const SYNC_CHANNEL_NAME = 'dokan_hisab_sync';

export const DEFAULT_SETTINGS: ShopSettings = {
  shopName: 'আমার দোকান',
  ownerName: '',
  phone: '',
  address: '',
  footerNote: 'ধন্যবাদ! আবার আসবেন।',
  logoDataUrl: '',
  darkMode: false,
  autoBackupEnabled: true,
};

export const DEFAULT_ADMIN_CONFIG: AdminConfig = {
  appLocked: false,
  lockMessage: 'সাময়িক রক্ষণাবেক্ষণের জন্য দোকান হিসাব অ্যাপটি বন্ধ রাখা হয়েছে। কিছুক্ষণ পর আবার চেষ্টা করুন।',
  announcementEnabled: false,
  announcement: '',
  features: {
    allowSalesEntry: true,
    allowDueCollection: true,
    allowCustomerEdit: true,
    allowDeleteTransactions: true,
    allowExports: true,
    allowShopSettingsEdit: true,
  },
  limits: {
    maxSingleSaleAmount: 0,
    maxCustomerDueLimit: 0,
  },
  pinHash: '',
  pinSalt: '',
  updatedAt: new Date(0).toISOString(),
};

export interface SyncMessage {
  source: 'shop' | 'admin';
  type: 'data-updated' | 'admin-config-updated';
  at: number;
}

export function broadcastSync(source: 'shop' | 'admin', type: SyncMessage['type']): void {
  try {
    if (typeof BroadcastChannel !== 'undefined') {
      const ch = new BroadcastChannel(SYNC_CHANNEL_NAME);
      ch.postMessage({source, type, at: Date.now()} satisfies SyncMessage);
      ch.close();
    }
    localStorage.setItem('dokan_hisab_last_sync', String(Date.now()));
  } catch {
    // ignore environments without BroadcastChannel
  }
}

export function subscribeSync(onMessage: (msg: SyncMessage) => void): () => void {
  let ch: BroadcastChannel | null = null;
  try {
    if (typeof BroadcastChannel !== 'undefined') {
      ch = new BroadcastChannel(SYNC_CHANNEL_NAME);
      ch.onmessage = (ev: MessageEvent<SyncMessage>) => {
        if (ev.data) onMessage(ev.data);
      };
    }
  } catch {
    ch = null;
  }

  const onStorage = (ev: StorageEvent) => {
    if (ev.key === 'dokan_hisab_last_sync' || ev.key === LS_ADMIN_CONFIG_KEY || ev.key === LS_MIRROR_KEY) {
      onMessage({source: 'admin', type: 'data-updated', at: Date.now()});
    }
  };
  window.addEventListener('storage', onStorage);

  return () => {
    window.removeEventListener('storage', onStorage);
    if (ch) ch.close();
  };
}

function openDatabase(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB unavailable'));
      return;
    }
    const request = indexedDB.open(DB_NAME, DB_VERSION);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains('customers')) {
        db.createObjectStore('customers', {keyPath: 'id'});
      }
      if (!db.objectStoreNames.contains('sales')) {
        const saleStore = db.createObjectStore('sales', {keyPath: 'id'});
        saleStore.createIndex('date', 'date', {unique: false});
        saleStore.createIndex('customerId', 'customerId', {unique: false});
        saleStore.createIndex('idempotencyKey', 'idempotencyKey', {unique: true});
      }
      if (!db.objectStoreNames.contains('payments')) {
        const payStore = db.createObjectStore('payments', {keyPath: 'id'});
        payStore.createIndex('date', 'date', {unique: false});
        payStore.createIndex('customerId', 'customerId', {unique: false});
        payStore.createIndex('idempotencyKey', 'idempotencyKey', {unique: true});
      }
      if (!db.objectStoreNames.contains('settings')) {
        db.createObjectStore('settings', {keyPath: 'key'});
      }
      if (!db.objectStoreNames.contains('adminConfig')) {
        db.createObjectStore('adminConfig', {keyPath: 'key'});
      }
      if (!db.objectStoreNames.contains('auditLogs')) {
        const auditStore = db.createObjectStore('auditLogs', {keyPath: 'id'});
        auditStore.createIndex('timestamp', 'timestamp', {unique: false});
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error('Failed to open DB'));
  });
}

function getAllFromStore<T>(db: IDBDatabase, storeName: string): Promise<T[]> {
  return new Promise((resolve, reject) => {
    if (!db.objectStoreNames.contains(storeName)) {
      resolve([]);
      return;
    }
    const tx = db.transaction(storeName, 'readonly');
    const store = tx.objectStore(storeName);
    const req = store.getAll();
    req.onsuccess = () => resolve((req.result as T[]) ?? []);
    req.onerror = () => reject(req.error);
  });
}

function putInStore<T>(db: IDBDatabase, storeName: string, value: T): Promise<void> {
  return new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, 'readwrite');
    const store = tx.objectStore(storeName);
    const req = store.put(value);
    req.onsuccess = () => resolve();
    req.onerror = () => reject(req.error);
  });
}

function deleteFromStore(db: IDBDatabase, storeName: string, key: string): Promise<void> {
  return new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, 'readwrite');
    const store = tx.objectStore(storeName);
    const req = store.delete(key);
    req.onsuccess = () => resolve();
    req.onerror = () => reject(req.error);
  });
}

function mergeAdminConfig(raw?: Partial<AdminConfig> | null): AdminConfig {
  if (!raw) return {...DEFAULT_ADMIN_CONFIG, features: {...DEFAULT_ADMIN_CONFIG.features}, limits: {...DEFAULT_ADMIN_CONFIG.limits}};
  return {
    ...DEFAULT_ADMIN_CONFIG,
    ...raw,
    features: {
      ...DEFAULT_ADMIN_CONFIG.features,
      ...(raw.features ?? {}),
    },
    limits: {
      ...DEFAULT_ADMIN_CONFIG.limits,
      ...(raw.limits ?? {}),
    },
  };
}

export interface DatabaseSnapshot {
  customers: Customer[];
  sales: Sale[];
  payments: Payment[];
  settings: ShopSettings;
  adminConfig?: AdminConfig;
  auditLogs?: AuditLogEntry[];
}

export function saveMirrorSnapshot(snapshot: DatabaseSnapshot): void {
  try {
    const payload: BackupPayload = {
      app: 'dokan-hisab',
      version: 2,
      exportedAt: new Date().toISOString(),
      data: snapshot,
    };
    localStorage.setItem(LS_MIRROR_KEY, JSON.stringify(payload));
    localStorage.setItem(LS_THEME_KEY, snapshot.settings.darkMode ? 'dark' : 'light');
    if (snapshot.adminConfig) {
      localStorage.setItem(LS_ADMIN_CONFIG_KEY, JSON.stringify(snapshot.adminConfig));
    }
  } catch {
    // Ignore storage quota errors gracefully
  }
}

export function loadMirrorSnapshot(): DatabaseSnapshot | null {
  try {
    const raw = localStorage.getItem(LS_MIRROR_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as BackupPayload;
    if (parsed?.app === 'dokan-hisab' && parsed?.data) {
      let adminCfg: AdminConfig | undefined;
      try {
        const rawAdmin = localStorage.getItem(LS_ADMIN_CONFIG_KEY);
        if (rawAdmin) adminCfg = mergeAdminConfig(JSON.parse(rawAdmin) as Partial<AdminConfig>);
      } catch {
        // ignore
      }
      return {
        customers: Array.isArray(parsed.data.customers) ? parsed.data.customers : [],
        sales: Array.isArray(parsed.data.sales) ? parsed.data.sales : [],
        payments: Array.isArray(parsed.data.payments) ? parsed.data.payments : [],
        settings: {...DEFAULT_SETTINGS, ...(parsed.data.settings ?? {})},
        adminConfig: mergeAdminConfig(parsed.data.adminConfig ?? adminCfg),
        auditLogs: Array.isArray(parsed.data.auditLogs) ? parsed.data.auditLogs : [],
      };
    }
  } catch {
    // Corrupt mirror ignored
  }
  return null;
}

export async function loadAllData(): Promise<DatabaseSnapshot & {adminConfig: AdminConfig; auditLogs: AuditLogEntry[]}> {
  try {
    const db = await openDatabase();
    const [customers, sales, payments, settingsRows, adminRows, auditLogs] = await Promise.all([
      getAllFromStore<Customer>(db, 'customers'),
      getAllFromStore<Sale>(db, 'sales'),
      getAllFromStore<Payment>(db, 'payments'),
      getAllFromStore<{key: string; value: ShopSettings}>(db, 'settings'),
      getAllFromStore<{key: string; value: AdminConfig}>(db, 'adminConfig'),
      getAllFromStore<AuditLogEntry>(db, 'auditLogs'),
    ]);
    db.close();

    const storedSettings = settingsRows.find((r) => r.key === 'shop')?.value;
    const themeFromLS = localStorage.getItem(LS_THEME_KEY);
    const settings: ShopSettings = {
      ...DEFAULT_SETTINGS,
      ...(storedSettings ?? {}),
      darkMode:
        storedSettings?.darkMode ?? (themeFromLS ? themeFromLS === 'dark' : DEFAULT_SETTINGS.darkMode),
    };

    let storedAdmin = adminRows.find((r) => r.key === 'config')?.value;
    if (!storedAdmin) {
      try {
        const rawLS = localStorage.getItem(LS_ADMIN_CONFIG_KEY);
        if (rawLS) storedAdmin = JSON.parse(rawLS) as AdminConfig;
      } catch {
        // ignore
      }
    }
    const adminConfig = mergeAdminConfig(storedAdmin);

    const sortedLogs = [...auditLogs].sort((a, b) => b.timestamp.localeCompare(a.timestamp));

    // Recover from mirror if IndexedDB is empty but mirror exists
    if (customers.length === 0 && sales.length === 0 && payments.length === 0 && !storedSettings) {
      const mirror = loadMirrorSnapshot();
      if (
        mirror &&
        (mirror.customers.length > 0 || mirror.sales.length > 0 || mirror.payments.length > 0)
      ) {
        const merged = {
          ...mirror,
          adminConfig: mergeAdminConfig(mirror.adminConfig ?? adminConfig),
          auditLogs: mirror.auditLogs ?? sortedLogs,
        };
        await replaceAllData(merged);
        return merged;
      }
    }

    return {customers, sales, payments, settings, adminConfig, auditLogs: sortedLogs};
  } catch {
    const mirror = loadMirrorSnapshot();
    return {
      customers: mirror?.customers ?? [],
      sales: mirror?.sales ?? [],
      payments: mirror?.payments ?? [],
      settings: mirror?.settings ?? DEFAULT_SETTINGS,
      adminConfig: mergeAdminConfig(mirror?.adminConfig),
      auditLogs: mirror?.auditLogs ?? [],
    };
  }
}

export async function saveAdminConfig(config: AdminConfig): Promise<void> {
  const normalized: AdminConfig = {
    ...mergeAdminConfig(config),
    updatedAt: new Date().toISOString(),
  };
  try {
    localStorage.setItem(LS_ADMIN_CONFIG_KEY, JSON.stringify(normalized));
  } catch {
    // ignore
  }
  try {
    const db = await openDatabase();
    await putInStore(db, 'adminConfig', {key: 'config', value: normalized});
    db.close();
  } catch {
    // fallback already saved in localStorage
  }
  broadcastSync('admin', 'admin-config-updated');
}

export async function loadAdminConfig(): Promise<AdminConfig> {
  try {
    const db = await openDatabase();
    const rows = await getAllFromStore<{key: string; value: AdminConfig}>(db, 'adminConfig');
    db.close();
    const found = rows.find((r) => r.key === 'config')?.value;
    if (found) return mergeAdminConfig(found);
  } catch {
    // ignore
  }
  try {
    const raw = localStorage.getItem(LS_ADMIN_CONFIG_KEY);
    if (raw) return mergeAdminConfig(JSON.parse(raw) as Partial<AdminConfig>);
  } catch {
    // ignore
  }
  return mergeAdminConfig(null);
}

export async function appendAuditLog(
  category: AuditLogCategory,
  action: string,
  details: string,
): Promise<AuditLogEntry> {
  const entry: AuditLogEntry = {
    id: generateId('log'),
    timestamp: new Date().toISOString(),
    category,
    action,
    details,
  };
  try {
    const db = await openDatabase();
    await putInStore(db, 'auditLogs', entry);
    db.close();
  } catch {
    // ignore
  }
  return entry;
}

export async function clearAuditLogs(): Promise<void> {
  try {
    const db = await openDatabase();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction('auditLogs', 'readwrite');
      tx.objectStore('auditLogs').clear();
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
    db.close();
  } catch {
    // ignore
  }
}

export async function upsertCustomer(customer: Customer): Promise<void> {
  try {
    const db = await openDatabase();
    await putInStore(db, 'customers', customer);
    db.close();
  } catch {
    // fallback handled by mirror snapshot in state hook
  }
}

export async function removeCustomer(customerId: string): Promise<void> {
  try {
    const db = await openDatabase();
    await deleteFromStore(db, 'customers', customerId);
    db.close();
  } catch {
    // fallback handled by mirror
  }
}

export async function upsertSale(sale: Sale): Promise<void> {
  try {
    const db = await openDatabase();
    await putInStore(db, 'sales', sale);
    db.close();
  } catch {
    // fallback handled by mirror
  }
}

export async function removeSale(saleId: string): Promise<void> {
  try {
    const db = await openDatabase();
    await deleteFromStore(db, 'sales', saleId);
    db.close();
  } catch {
    // fallback handled by mirror
  }
}

export async function upsertPayment(payment: Payment): Promise<void> {
  try {
    const db = await openDatabase();
    await putInStore(db, 'payments', payment);
    db.close();
  } catch {
    // fallback handled by mirror
  }
}

export async function removePayment(paymentId: string): Promise<void> {
  try {
    const db = await openDatabase();
    await deleteFromStore(db, 'payments', paymentId);
    db.close();
  } catch {
    // fallback handled by mirror
  }
}

export async function saveSettings(settings: ShopSettings): Promise<void> {
  try {
    localStorage.setItem(LS_THEME_KEY, settings.darkMode ? 'dark' : 'light');
    const db = await openDatabase();
    await putInStore(db, 'settings', {key: 'shop', value: settings});
    db.close();
  } catch {
    // fallback handled by mirror
  }
}

export async function replaceAllData(snapshot: DatabaseSnapshot): Promise<void> {
  const db = await openDatabase();
  const stores = ['customers', 'sales', 'payments', 'settings'];
  if (snapshot.adminConfig) stores.push('adminConfig');
  if (snapshot.auditLogs) stores.push('auditLogs');

  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(stores, 'readwrite');
    tx.objectStore('customers').clear();
    tx.objectStore('sales').clear();
    tx.objectStore('payments').clear();
    tx.objectStore('settings').clear();

    for (const c of snapshot.customers) tx.objectStore('customers').put(c);
    for (const s of snapshot.sales) tx.objectStore('sales').put(s);
    for (const p of snapshot.payments) tx.objectStore('payments').put(p);
    tx.objectStore('settings').put({key: 'shop', value: snapshot.settings});

    if (snapshot.adminConfig && stores.includes('adminConfig')) {
      tx.objectStore('adminConfig').clear();
      tx.objectStore('adminConfig').put({key: 'config', value: mergeAdminConfig(snapshot.adminConfig)});
    }
    if (snapshot.auditLogs && stores.includes('auditLogs')) {
      tx.objectStore('auditLogs').clear();
      for (const l of snapshot.auditLogs) tx.objectStore('auditLogs').put(l);
    }

    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error ?? new Error('Restore failed'));
  });
  db.close();
  saveMirrorSnapshot(snapshot);
  broadcastSync('admin', 'data-updated');
}

export function validateBackupJson(rawText: string): BackupPayload {
  const parsed = JSON.parse(rawText) as Partial<BackupPayload>;
  if (!parsed || typeof parsed !== 'object') {
    throw new Error('ফাইলটি সঠিক ব্যাকআপ ফরম্যাটে নেই।');
  }
  if (parsed.app !== 'dokan-hisab' || !parsed.data || typeof parsed.data !== 'object') {
    throw new Error('এটি দোকান হিসাব অ্যাপের বৈধ ব্যাকআপ ফাইল নয়।');
  }
  const {customers, sales, payments, settings, adminConfig, auditLogs} = parsed.data;
  if (!Array.isArray(customers) || !Array.isArray(sales) || !Array.isArray(payments)) {
    throw new Error('ব্যাকআপ ফাইলের ডেটা অসম্পূর্ণ।');
  }

  const sanitizedCustomers: Customer[] = customers
    .filter((c) => c && typeof c.id === 'string' && typeof c.name === 'string')
    .map((c) => ({
      id: c.id,
      name: String(c.name).trim(),
      phone: String(c.phone ?? '').trim(),
      address: c.address ? String(c.address).trim() : '',
      openingDue: Math.max(0, roundMoney(Number(c.openingDue) || 0)),
      note: c.note ? String(c.note).trim() : '',
      createdAt: String(c.createdAt || new Date().toISOString()),
      updatedAt: String(c.updatedAt || new Date().toISOString()),
    }));

  const sanitizedSales: Sale[] = sales
    .filter((s) => s && typeof s.id === 'string' && typeof s.date === 'string')
    .map((s) => {
      const total = Math.max(0, roundMoney(Number(s.total) || 0));
      const paid = Math.min(total, Math.max(0, roundMoney(Number(s.paidAmount) || 0)));
      return {
        id: s.id,
        idempotencyKey: String(s.idempotencyKey || s.id),
        customerId: s.customerId ?? null,
        customerName: String(s.customerName || 'নগদ কাস্টমার'),
        description: String(s.description || 'পণ্য বিক্রি'),
        date: s.date,
        time: String(s.time || '12:00'),
        total,
        paidAmount: paid,
        dueAmount: Math.max(0, roundMoney(total - paid)),
        note: s.note ? String(s.note) : '',
        createdAt: String(s.createdAt || new Date().toISOString()),
        updatedAt: String(s.updatedAt || new Date().toISOString()),
      };
    });

  const sanitizedPayments: Payment[] = payments
    .filter((p) => p && typeof p.id === 'string' && typeof p.customerId === 'string')
    .map((p) => ({
      id: p.id,
      idempotencyKey: String(p.idempotencyKey || p.id),
      customerId: p.customerId,
      customerName: String(p.customerName || ''),
      amount: Math.max(0, roundMoney(Number(p.amount) || 0)),
      date: String(p.date || getTodayLocalDate()),
      time: String(p.time || '12:00'),
      method: p.method === 'bkash' || p.method === 'other' ? p.method : 'cash',
      note: p.note ? String(p.note) : '',
      createdAt: String(p.createdAt || new Date().toISOString()),
      updatedAt: String(p.updatedAt || new Date().toISOString()),
    }));

  const sanitizedLogs: AuditLogEntry[] = Array.isArray(auditLogs)
    ? auditLogs
        .filter((l) => l && typeof l.id === 'string' && typeof l.action === 'string')
        .map((l) => ({
          id: l.id,
          timestamp: String(l.timestamp || new Date().toISOString()),
          category: l.category ?? 'system',
          action: String(l.action),
          details: String(l.details ?? ''),
        }))
    : [];

  return {
    app: 'dokan-hisab',
    version: 2,
    exportedAt: String(parsed.exportedAt || new Date().toISOString()),
    data: {
      customers: sanitizedCustomers,
      sales: sanitizedSales,
      payments: sanitizedPayments,
      settings: {
        ...DEFAULT_SETTINGS,
        ...(settings && typeof settings === 'object' ? settings : {}),
      },
      adminConfig: adminConfig ? mergeAdminConfig(adminConfig) : undefined,
      auditLogs: sanitizedLogs,
    },
  };
}

/** Optional demo data generator triggered explicitly by user button */
export function buildDemoDataset(): DatabaseSnapshot {
  const today = getTodayLocalDate();
  const d1 = shiftDate(today, -1);
  const d2 = shiftDate(today, -2);
  const d3 = shiftDate(today, -3);
  const d4 = shiftDate(today, -4);
  const d5 = shiftDate(today, -5);
  const nowIso = new Date().toISOString();

  const customers: Customer[] = [
    {
      id: generateId('cust'),
      name: 'রহিম মিয়া',
      phone: '01711223344',
      address: 'স্টেশন রোড, বাজার',
      openingDue: 1200,
      note: 'নিয়মিত পাইকারি কাস্টমার',
      createdAt: `${d5}T09:00:00.000Z`,
      updatedAt: nowIso,
    },
    {
      id: generateId('cust'),
      name: 'করিম এন্টারপ্রাইজ',
      phone: '01819556677',
      address: 'কলেজ মোড়',
      openingDue: 2500,
      note: 'প্রতি সপ্তাহে টাকা পরিশোধ করেন',
      createdAt: `${d5}T09:15:00.000Z`,
      updatedAt: nowIso,
    },
    {
      id: generateId('cust'),
      name: 'ফাতেমা বেগম',
      phone: '01912334455',
      address: 'উত্তর পাড়া',
      openingDue: 0,
      note: 'মাসিক বাজার করেন',
      createdAt: `${d4}T11:00:00.000Z`,
      updatedAt: nowIso,
    },
    {
      id: generateId('cust'),
      name: 'সোহেল রানা',
      phone: '01677889900',
      address: 'নতুন বাজার',
      openingDue: 600,
      note: '',
      createdAt: `${d3}T10:30:00.000Z`,
      updatedAt: nowIso,
    },
  ];

  const [c1, c2, c3, c4] = customers;

  const sales: Sale[] = [
    {
      id: generateId('sale'),
      idempotencyKey: generateId('key'),
      customerId: c1.id,
      customerName: c1.name,
      description: 'মিনিকেট চাল ২৫ কেজি, সয়াবিন তেল ৫ লিটার',
      date: today,
      time: '09:40',
      total: 2850,
      paidAmount: 1850,
      dueAmount: 1000,
      note: '',
      createdAt: `${today}T09:40:00.000Z`,
      updatedAt: nowIso,
    },
    {
      id: generateId('sale'),
      idempotencyKey: generateId('key'),
      customerId: null,
      customerName: 'নগদ কাস্টমার',
      description: 'চিনি ২ কেজি, ডাল ১ কেজি, চা পাতা',
      date: today,
      time: '11:15',
      total: 680,
      paidAmount: 680,
      dueAmount: 0,
      note: '',
      createdAt: `${today}T11:15:00.000Z`,
      updatedAt: nowIso,
    },
    {
      id: generateId('sale'),
      idempotencyKey: generateId('key'),
      customerId: c2.id,
      customerName: c2.name,
      description: 'আটা ২০ কেজি, মসুর ডাল ১০ কেজি, লবণ',
      date: today,
      time: getCurrentLocalTime(),
      total: 3200,
      paidAmount: 1500,
      dueAmount: 1700,
      note: 'বাকি শুক্রবারে দেবেন',
      createdAt: `${today}T13:20:00.000Z`,
      updatedAt: nowIso,
    },
    {
      id: generateId('sale'),
      idempotencyKey: generateId('key'),
      customerId: c3.id,
      customerName: c3.name,
      description: 'মসলা, দুধ পাউডার, বিস্কুট কার্টন',
      date: d1,
      time: '16:10',
      total: 1450,
      paidAmount: 950,
      dueAmount: 500,
      note: '',
      createdAt: `${d1}T16:10:00.000Z`,
      updatedAt: nowIso,
    },
    {
      id: generateId('sale'),
      idempotencyKey: generateId('key'),
      customerId: c4.id,
      customerName: c4.name,
      description: 'সাবান, ডিটারজেন্ট, নিত্যপ্রয়োজনীয় সামগ্রী',
      date: d2,
      time: '18:05',
      total: 1100,
      paidAmount: 600,
      dueAmount: 500,
      note: '',
      createdAt: `${d2}T18:05:00.000Z`,
      updatedAt: nowIso,
    },
    {
      id: generateId('sale'),
      idempotencyKey: generateId('key'),
      customerId: c1.id,
      customerName: c1.name,
      description: 'নাজিরশাইল চাল ১০ কেজি, তেল ২ লিটার',
      date: d4,
      time: '10:30',
      total: 1200,
      paidAmount: 1200,
      dueAmount: 0,
      note: '',
      createdAt: `${d4}T10:30:00.000Z`,
      updatedAt: nowIso,
    },
  ];

  const payments: Payment[] = [
    {
      id: generateId('pay'),
      idempotencyKey: generateId('key'),
      customerId: c1.id,
      customerName: c1.name,
      amount: 700,
      date: today,
      time: '10:05',
      method: 'bkash',
      note: 'পুরোনো বাকি জমা',
      createdAt: `${today}T10:05:00.000Z`,
      updatedAt: nowIso,
    },
    {
      id: generateId('pay'),
      idempotencyKey: generateId('key'),
      customerId: c2.id,
      customerName: c2.name,
      amount: 1000,
      date: d1,
      time: '19:15',
      method: 'cash',
      note: 'সাপ্তাহিক কিস্তি জমা',
      createdAt: `${d1}T19:15:00.000Z`,
      updatedAt: nowIso,
    },
  ];

  return {
    customers,
    sales,
    payments,
    settings: {
      ...DEFAULT_SETTINGS,
      shopName: 'মদিনা জেনারেল স্টোর',
      ownerName: 'মোঃ হাসান আলী',
      phone: '01700112233',
      address: 'প্রধান বাজার রোড, ঢাকা',
    },
  };
}
