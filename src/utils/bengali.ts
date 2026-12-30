import type {PaymentMethod} from '../types';
import {PAYMENT_METHOD_LABELS} from '../types';

const BN_DIGITS = ['০', '১', '২', '৩', '৪', '৫', '৬', '৭', '৮', '৯'];
const EN_DIGITS_MAP: Record<string, string> = {
  '০': '0',
  '১': '1',
  '২': '2',
  '৩': '3',
  '৪': '4',
  '৫': '5',
  '৬': '6',
  '৭': '7',
  '৮': '8',
  '৯': '9',
};

export const BN_MONTHS_EN = [
  'জানুয়ারি',
  'ফেব্রুয়ারি',
  'মার্চ',
  'এপ্রিল',
  'মে',
  'জুন',
  'জুলাই',
  'আগস্ট',
  'সেপ্টেম্বর',
  'অক্টোবর',
  'নভেম্বর',
  'ডিসেম্বর',
];

export const BN_WEEKDAYS = [
  'রবিবার',
  'সোমবার',
  'মঙ্গলবার',
  'বুধবার',
  'বৃহস্পতিবার',
  'শুক্রবার',
  'শনিবার',
];

export const BANGLA_CALENDAR_MONTHS = [
  'বৈশাখ',
  'জ্যৈষ্ঠ',
  'আষাঢ়',
  'শ্রাবণ',
  'ভাদ্র',
  'আশ্বিন',
  'কার্তিক',
  'অগ্রহায়ণ',
  'পৌষ',
  'মাঘ',
  'ফাল্গুন',
  'চৈত্র',
];

export function toBnDigits(value: string | number): string {
  return String(value).replace(/\d/g, (d) => BN_DIGITS[Number(d)] ?? d);
}

export function toEnDigits(value: string): string {
  return value.replace(/[০-৯]/g, (d) => EN_DIGITS_MAP[d] ?? d);
}

export function parseNumericInput(raw: string): number {
  const normalized = toEnDigits(raw).replace(/[^\d.-]/g, '');
  if (!normalized || normalized === '-' || normalized === '.') return 0;
  const parsed = Number.parseFloat(normalized);
  return Number.isFinite(parsed) ? parsed : 0;
}

export function roundMoney(amount: number): number {
  return Math.round((amount + Number.EPSILON) * 100) / 100;
}

/** Format BDT with Bangladeshi comma grouping (e.g. 1,25,000) and Bengali digits */
export function formatBDT(amount: number, showSymbol = true): string {
  const safe = Number.isFinite(amount) ? roundMoney(amount) : 0;
  const isNeg = safe < 0;
  const abs = Math.abs(safe);
  const hasFraction = Math.abs(abs - Math.floor(abs)) > 0.004;
  const fixed = hasFraction ? abs.toFixed(2) : Math.floor(abs).toString();
  const [intPart, decPart] = fixed.split('.');

  // South Asian grouping: last 3 digits, then pairs of 2
  let grouped = intPart;
  if (intPart.length > 3) {
    const lastThree = intPart.slice(-3);
    const rest = intPart.slice(0, -3).replace(/\B(?=(\d{2})+(?!\d))/g, ',');
    grouped = `${rest},${lastThree}`;
  }

  const combined = decPart ? `${grouped}.${decPart}` : grouped;
  const bn = toBnDigits(combined);
  const sign = isNeg ? '-' : '';
  return showSymbol ? `${sign}৳ ${bn}` : `${sign}${bn}`;
}

export function getTodayLocalDate(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function getCurrentLocalTime(): string {
  const now = new Date();
  return `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
}

export function shiftDate(dateStr: string, deltaDays: number): string {
  const [y, m, d] = dateStr.split('-').map(Number);
  const dt = new Date(y, m - 1, d);
  dt.setDate(dt.getDate() + deltaDays);
  return `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-${String(
    dt.getDate(),
  ).padStart(2, '0')}`;
}

export function getMonthStartDate(dateStr: string = getTodayLocalDate()): string {
  const [y, m] = dateStr.split('-');
  return `${y}-${m}-01`;
}

export function parseLocalDate(dateStr: string): Date {
  const [y, m, d] = dateStr.split('-').map(Number);
  return new Date(y, (m || 1) - 1, d || 1);
}

/** Format Gregorian date in natural Bengali, e.g. "২৯ ডিসেম্বর ২০২৬" */
export function formatEnDateBn(dateStr: string, includeWeekday = false): string {
  if (!dateStr) return '—';
  const dt = parseLocalDate(dateStr);
  const day = toBnDigits(dt.getDate());
  const month = BN_MONTHS_EN[dt.getMonth()] ?? '';
  const year = toBnDigits(dt.getFullYear());
  if (includeWeekday) {
    return `${BN_WEEKDAYS[dt.getDay()]}, ${day} ${month} ${year}`;
  }
  return `${day} ${month} ${year}`;
}

export function formatTimeBn(timeStr: string): string {
  if (!timeStr) return '';
  const [hhRaw, mmRaw] = timeStr.split(':').map(Number);
  if (Number.isNaN(hhRaw) || Number.isNaN(mmRaw)) return toBnDigits(timeStr);
  const period =
    hhRaw < 4
      ? 'রাত'
      : hhRaw < 12
        ? 'সকাল'
        : hhRaw < 16
          ? 'দুপুর'
          : hhRaw < 18
            ? 'বিকাল'
            : hhRaw < 20
              ? 'সন্ধ্যা'
              : 'রাত';
  const hh12 = hhRaw % 12 === 0 ? 12 : hhRaw % 12;
  return `${period} ${toBnDigits(hh12)}:${toBnDigits(String(mmRaw).padStart(2, '0'))}`;
}

function isGregorianLeapYear(year: number): boolean {
  return (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
}

/**
 * Revised Bangladesh Bangla Academy Calendar (বঙ্গাব্দ) converter.
 * Rules (effective 2019): Boishakh 1 = April 14.
 * First 6 months (Boishakh-Ashwin) = 31 days.
 * Next 5 months (Kartik-Magh, plus Chaitra) = 30 days.
 * Falgun = 29 days (30 days in Gregorian leap year).
 */
export function getBanglaDate(dateStr?: string): string {
  const dt = dateStr ? parseLocalDate(dateStr) : new Date();
  const gYear = dt.getFullYear();
  const gMonth = dt.getMonth(); // 0..11
  const gDay = dt.getDate();

  const pohelaBoishakhThisYear = new Date(gYear, 3, 14); // April 14
  const current = new Date(gYear, gMonth, gDay);

  let bnYear: number;
  let start: Date;
  let falgunYear: number;

  if (current >= pohelaBoishakhThisYear) {
    bnYear = gYear - 593;
    start = pohelaBoishakhThisYear;
    falgunYear = gYear + 1;
  } else {
    bnYear = gYear - 594;
    start = new Date(gYear - 1, 3, 14);
    falgunYear = gYear;
  }

  const diffDays = Math.floor((current.getTime() - start.getTime()) / (1000 * 60 * 60 * 24));
  const monthDays = [
    31, // বৈশাখ
    31, // জ্যৈষ্ঠ
    31, // আষাঢ়
    31, // শ্রাবণ
    31, // ভাদ্র
    31, // আশ্বিন
    30, // কার্তিক
    30, // অগ্রহায়ণ
    30, // পৌষ
    30, // মাঘ
    isGregorianLeapYear(falgunYear) ? 30 : 29, // ফাল্গুন
    30, // চৈত্র
  ];

  let remaining = diffDays;
  let monthIdx = 0;
  while (monthIdx < monthDays.length && remaining >= monthDays[monthIdx]) {
    remaining -= monthDays[monthIdx];
    monthIdx += 1;
  }

  const bnDay = remaining + 1;
  const bnMonthName = BANGLA_CALENDAR_MONTHS[monthIdx] ?? 'চৈত্র';
  return `${toBnDigits(bnDay)} ${bnMonthName} ${toBnDigits(bnYear)}`;
}

export function normalizeBDPhone(phone: string): string {
  const digits = toEnDigits(phone).replace(/\D/g, '');
  if (digits.startsWith('880') && digits.length >= 13) return digits;
  if (digits.startsWith('01') && digits.length === 11) return `88${digits}`;
  return digits;
}

export function buildTelHref(phone: string): string {
  const cleaned = toEnDigits(phone).replace(/[^\d+]/g, '');
  return cleaned ? `tel:${cleaned}` : '';
}

export function buildWhatsAppDueLink(params: {
  phone: string;
  customerName: string;
  shopName: string;
  dueAmount: number;
  shopPhone?: string;
}): string {
  const waNumber = normalizeBDPhone(params.phone);
  if (!waNumber) return '';
  const today = formatEnDateBn(getTodayLocalDate());
  const message = [
    `আসসালামু আলাইকুম ${params.customerName},`,
    `${params.shopName}-এ আপনার বর্তমান বাকি হিসাব:`,
    `মোট বাকি: ${formatBDT(params.dueAmount)}`,
    `তারিখ: ${today}`,
    '',
    'সুবিধামতো বাকি টাকা পরিশোধ করার জন্য অনুরোধ করা হলো। ধন্যবাদ।',
    params.shopPhone ? `যোগাযোগ: ${params.shopPhone}` : '',
  ]
    .filter(Boolean)
    .join('\n');

  return `https://wa.me/${waNumber}?text=${encodeURIComponent(message)}`;
}

export function paymentMethodLabel(method: PaymentMethod): string {
  return PAYMENT_METHOD_LABELS[method] ?? 'নগদ';
}

export function generateId(prefix: string): string {
  const rand = Math.random().toString(36).slice(2, 9);
  return `${prefix}_${Date.now()}_${rand}`;
}
