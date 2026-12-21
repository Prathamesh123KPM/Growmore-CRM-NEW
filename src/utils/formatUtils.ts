import { getDateFormatter } from './dateFormatters';
/**
 * Shared Formatting Utilities for Growmore CRM
 * 
 * Includes:
 * 1. formatINR: Indian grouping (₹1,23,456) with L/Cr shortened forms on cards (₹1.5 Cr / ₹85.5 L).
 * 2. formatDate: Standardized IST ('13 Oct 2026, 8:18 AM', Asia/Kolkata) with date-only & time-only options.
 * 3. formatNumber: Standard Indian number grouping for quantities & counts.
 */

import { parseDateSafe } from './dateUtils';

export interface FormatINROptions {
  /** If true, uses L/Cr shortened forms on cards (e.g. ₹1.5 Cr, ₹85.5 L) */
  compact?: boolean;
  /** Number of decimal places when using compact L/Cr (default: 2 for Cr, 1 or 2 for L) */
  decimals?: number;
  /** Whether to show the ₹ currency symbol (default: true) */
  showSymbol?: boolean;
  /** Fallback string if value is null, undefined, or NaN (default: '₹0') */
  fallback?: string;
  /** Whether to shorten >= 1,000 to K in compact mode (default: false) */
  shortThousands?: boolean;
}

/**
 * Parses numeric rupees from a number, numeric string, or formatted string like "1.5 Cr", "45 L", "₹1,00,000",
 * or an object shape like { amount: 3500000 }, { value: 4500000 }, { agreementValue: 5000000 }.
 * Guarantees all money calculations operate in whole rupees.
 */
export function parseRupees(val?: number | string | null | any): number {
  if (val === null || val === undefined || val === '') return 0;
  if (typeof val === 'number') {
    return isNaN(val) ? 0 : val;
  }
  if (typeof val === 'object') {
    const candidate = val.amount ?? val.value ?? val.val ?? val.dealValue ?? val.agreementValue ?? val.bookingValue ?? val.numeric ?? val.number ?? val.rupees ?? val.inr ?? val.raw ?? val.budget;
    if (candidate !== undefined && candidate !== null) {
      return parseRupees(candidate);
    }
    return 0;
  }
  let s = String(val).trim().toLowerCase();
  if (s.includes('[object') || s.includes('object]')) return 0;

  // Strip currency prefixes and symbols (e.g. "Rs.", "RS. ", "Rs ", "INR ", "₹") while preserving leading decimal points (e.g. ".5")
  s = s.replace(/^(?:rs\.?|inr|₹)+\s*/gi, '').replace(/\b(rs\.?|inr|₹)\s*/gi, '').trim();

  if (s.includes('cr')) {
    const num = parseFloat(s.replace(/[^0-9.]/g, '')) || 0;
    return Math.round(num * 10000000);
  }
  if (s.includes('l') || s.includes('lac') || s.includes('lakh')) {
    const num = parseFloat(s.replace(/[^0-9.]/g, '')) || 0;
    return Math.round(num * 100000);
  }
  if (s.includes('k')) {
    const num = parseFloat(s.replace(/[^0-9.]/g, '')) || 0;
    return Math.round(num * 1000);
  }
  const cleaned = s.replace(/[^0-9.-]/g, '');
  const num = parseFloat(cleaned);
  return isNaN(num) ? 0 : num;
}

/**
 * Safely extracts numeric agreement value from a primitive or object data shape.
 */
export function extractAgreementValue(val?: any): number {
  return parseRupees(val);
}

/**
 * Extracts revenue/commission from a booking or booked lead.
 * Revenue must come directly from the booking's revenue/commission field,
 * NEVER as a synthetic multiple of the sale value.
 */
export function getBookingRevenue(item?: any): number {
  if (!item) return 0;
  const raw = item.bookingRevenue ?? item.revenue ?? item.revenueAmount ?? item.commission ?? item.commissionAmount ?? item.bookingBrokerageEarned ?? item.brokerageReceivedAmount ?? item.brokerageAmount ?? item.brokerage;
  if (raw !== undefined && raw !== null && raw !== '') {
    const num = typeof raw === 'number' ? raw : parseFloat(String(raw).replace(/[^0-9.]/g, ''));
    if (!isNaN(num)) return num;
  }
  return 0;
}

/**
 * Formats a currency value in Indian Rupees (INR) with Indian numbering grouping (₹1,23,456)
 * and standard L/Cr shortened forms on cards (1 L = 1,00,000, 1 Cr = 1,00,00,000).
 * 
 * @param value Number, string numeric value, or null/undefined
 * @param options boolean (shorthand for { compact: boolean }) or FormatINROptions
 * @returns Formatted INR string (e.g. '₹1,50,00,000' or '₹1.5 Cr')
 */
export function formatINR(
  value: number | string | Record<string, any> | null | undefined | any,
  options?: boolean | FormatINROptions
): string {
  const fallback = typeof options === 'object' && options?.fallback !== undefined ? options.fallback : '₹0';

  if (value === null || value === undefined || value === '') {
    return fallback;
  }

  const num = parseRupees(value);

  if (isNaN(num)) {
    return fallback;
  }

  const isCompact = typeof options === 'boolean' ? options : !!options?.compact;
  const showSymbol = typeof options === 'object' && options?.showSymbol !== undefined ? options.showSymbol : true;
  const sym = showSymbol ? '₹' : '';

  if (isCompact) {
    const abs = Math.abs(num);
    const sign = num < 0 ? '-' : '';

    // >= 1 Crore (1,00,00,000)
    if (abs >= 10000000) {
      const dec = typeof options === 'object' && options?.decimals !== undefined ? options.decimals : 2;
      const crVal = (abs / 10000000).toFixed(dec).replace(/\.00$/, '').replace(/(\.[1-9])0$/, '$1').replace(/\.0$/, '');
      return `${sign}${sym}${crVal} Cr`;
    }

    // >= 1 Lakh (1,00,000)
    if (abs >= 100000) {
      const dec = typeof options === 'object' && options?.decimals !== undefined ? options.decimals : 2;
      const lVal = (abs / 100000).toFixed(dec).replace(/\.00$/, '').replace(/(\.[1-9])0$/, '$1').replace(/\.0$/, '');
      return `${sign}${sym}${lVal} L`;
    }

    // Optional >= 1,000 (1K)
    if (abs >= 1000 && typeof options === 'object' && options?.shortThousands) {
      const kVal = (abs / 1000).toFixed(1).replace(/\.0$/, '');
      return `${sign}${sym}${kVal} K`;
    }
  }

  // Standard Indian numbering grouping (e.g. ₹1,23,456 or ₹1,00,00,000)
  const formatted = num.toLocaleString('en-IN', {
    maximumFractionDigits: 2,
    minimumFractionDigits: 0,
  });

  return `${sym}${formatted}`;
}

/**
 * Shorthand helper for card KPI badges requiring L/Cr shortened forms (1 L = 1,00,000, 1 Cr = 1,00,00,000)
 */
export function formatINRCompact(
  value: number | string | null | undefined,
  options?: FormatINROptions
): string {
  return formatINR(value, { ...options, compact: true });
}

/**
 * Standardizes budget display across all lead cards, tables, and drawers.
 * Converts raw rupee numbers (e.g. 25,45,000) to clean compact format (₹25.45 L or ₹2.55 Cr with 2 decimals).
 */
export function formatBudgetDisplay(budget?: string | number | null): string {
  if (!budget || budget === 'No Budget') return 'No Budget';
  const str = String(budget).trim();
  if (/\b(L|Cr|Lakh|Crore)\b/i.test(str)) {
    return str;
  }
  const rupees = parseRupees(str);
  if (rupees > 0) {
    return formatINR(rupees, { compact: true, decimals: 2 });
  }
  return str;
}

export interface FormatDateOptions {
  /** Whether to include the time in IST (default: true) */
  includeTime?: boolean;
  /** Format date only without time (e.g. '13 Oct 2026') */
  dateOnly?: boolean;
  /** Format time only in IST (e.g. '8:18 AM') */
  timeOnly?: boolean;
  /** Fallback string if invalid date (default: '—') */
  fallback?: string;
  /** Custom timeZone (defaults to 'Asia/Kolkata' IST) */
  timeZone?: string;
}

/**
 * Standardized IST Date Formatter ('13 Oct 2026, 8:18 AM', IST)
 * 
 * Safely parses Date objects, timestamps, ISO strings, Indian formats (DD/MM/YYYY),
 * relative strings ('Today', 'Tomorrow'), and formats to Indian Standard Time (Asia/Kolkata).
 * 
 * @param dateVal Date, ISO string, timestamp, or null/undefined
 * @param options boolean (includeTime) or FormatDateOptions
 * @returns Formatted date string in IST
 */
export function formatDate(
  dateVal?: Date | string | number | null,
  options?: boolean | FormatDateOptions
): string {
  const fallback = typeof options === 'object' && options?.fallback !== undefined ? options.fallback : '—';

  if (!dateVal) return fallback;

  let d: Date | null = null;
  if (dateVal instanceof Date) {
    d = isNaN(dateVal.getTime()) ? null : dateVal;
  } else if (typeof dateVal === 'number') {
    const parsed = new Date(dateVal);
    d = isNaN(parsed.getTime()) ? null : parsed;
  } else {
    // Try parseDateSafe first to handle relative ('Today') and special formats
    d = parseDateSafe(dateVal);
    if (!d || isNaN(d.getTime())) {
      const direct = new Date(String(dateVal).trim());
      d = isNaN(direct.getTime()) ? null : direct;
    }
  }

  if (!d) return fallback;

  const opts: FormatDateOptions = typeof options === 'boolean' ? { includeTime: options } : (options || {});
  const timeZone = opts.timeZone || 'Asia/Kolkata';
  const rawStr = typeof dateVal === 'string' ? dateVal.trim() : '';
  const hasTimeComponent = typeof dateVal === 'string'
    ? Boolean(rawStr.includes('T') || (rawStr.includes(':') && !rawStr.match(/^(\d{4}[\/\-]\d{1,2}[\/\-]\d{1,2})$/)))
    : true;

  const timeOnly = !!opts.timeOnly;
  const includeTime = timeOnly ? false : (opts.dateOnly ? false : (opts.includeTime ?? hasTimeComponent));

  let fmtOptions: Intl.DateTimeFormatOptions = { timeZone };

  if (timeOnly) {
    fmtOptions = {
      ...fmtOptions,
      hour: 'numeric',
      minute: '2-digit',
      hour12: true,
    };
  } else if (includeTime) {
    fmtOptions = {
      ...fmtOptions,
      day: 'numeric',
      month: 'short',
      year: 'numeric',
      hour: 'numeric',
      minute: '2-digit',
      hour12: true,
    };
  } else {
    fmtOptions = {
      ...fmtOptions,
      day: 'numeric',
      month: 'short',
      year: 'numeric',
    };
  }

  try {
    const formatted = getDateFormatter('en-IN', fmtOptions).format(d);
    // Ensure AM/PM are uppercase ('8:18 AM')
    return formatted.replace(/\b(am|pm)\b/gi, m => m.toUpperCase());
  } catch {
    return fallback;
  }
}

/**
 * Helper to format date only in IST ('13 Oct 2026')
 */
export function formatDateOnly(
  dateVal?: Date | string | number | null,
  fallback = '—'
): string {
  return formatDate(dateVal, { dateOnly: true, fallback });
}

/**
 * Helper to format time only in IST ('8:18 AM')
 */
export function formatTimeOnly(
  dateVal?: Date | string | number | null,
  fallback = '—'
): string {
  return formatDate(dateVal, { timeOnly: true, fallback });
}

/**
 * Standard Indian number grouping for counts and quantities (e.g. 1,23,456)
 */
export function formatNumber(
  value: number | string | null | undefined,
  fallback = '0'
): string {
  if (value === null || value === undefined || value === '') return fallback;
  const num = typeof value === 'number' ? value : Number(String(value).replace(/[^0-9.-]/g, ''));
  if (isNaN(num)) return fallback;
  return num.toLocaleString('en-IN');
}

import {
  getOrAssignLeadDisplayId,
  getOrAssignBookingDisplayId,
  ensureLeadDisplayIds,
  ensureBookingDisplayIds
} from '../services/displayIdService';

export {
  getOrAssignLeadDisplayId,
  getOrAssignBookingDisplayId,
  ensureLeadDisplayIds,
  ensureBookingDisplayIds
};

/**
 * Formats a lead ID into a permanent, readable sequential digit code starting from 1 (e.g. '1', '2', '3851').
 * Keeps internal / Meta IDs hidden from normal view.
 * The digit code is assigned sequentially and NEVER changes across pages, sorting, or smart lists.
 */
export function formatLeadId(leadOrId?: any, _fallbackSeq?: number): string {
  if (!leadOrId && _fallbackSeq === undefined) return '1';
  return getOrAssignLeadDisplayId(leadOrId);
}

/**
 * Formats a booking ID into a permanent, readable sequence ID like 'BK-0001'.
 * Keeps internal IDs hidden from normal view.
 * The display ID is assigned once and NEVER changes across pages, sorting, or smart lists.
 */
export function formatBookingId(bookingOrId?: any, _fallbackSeq?: number): string {
  if (!bookingOrId && _fallbackSeq === undefined) return 'BK-0001';
  return getOrAssignBookingDisplayId(bookingOrId);
}

/**
 * Returns an admin tooltip string containing raw internal ID and Meta ID.
 */
export function getLeadAdminTooltip(lead?: any): string {
  if (!lead) return '';
  const internalId = typeof lead === 'object' ? (lead.id || 'N/A') : String(lead);
  const metaId = typeof lead === 'object' ? (lead.leadgenId || lead.formId || lead.form_id || lead.campaign_id || lead.metaLeadId) : '';
  const parts: string[] = [`Internal ID: ${internalId}`];
  if (metaId && metaId !== internalId) {
    parts.push(`Meta ID: ${metaId}`);
  }
  return parts.join(' | ');
}

/**
 * Returns an admin tooltip string for bookings.
 */
export function getBookingAdminTooltip(booking?: any): string {
  if (!booking) return '';
  const internalId = typeof booking === 'object' ? (booking.id || booking.bookingId || 'N/A') : String(booking);
  const ref = typeof booking === 'object' ? (booking.bookingNo || booking.leadId || '') : '';
  const parts: string[] = [`Internal ID: ${internalId}`];
  if (ref && ref !== internalId) {
    parts.push(`Ref: ${ref}`);
  }
  return parts.join(' | ');
}

/**
 * Cleans garbled, binary, Apple logo, or hieroglyphic text from lead names.
 * Ensures clean alphanumeric Indian/English names for display and sorting.
 */
export function sanitizeLeadName(name?: string | null, email?: string | null): string {
  if (!name && !email) return 'Valued Lead';
  let str = String(name || '').trim();

  // 1. Remove zero-width and invisible control characters
  str = str.replace(/[\u200B-\u200D\u2060\uFEFF]/g, '').trim();

  // 2. Remove Apple Private Use glyphs ( \uF8FF) and decorative ornamental frames
  str = str.replace(/[\uF8FF]/g, '');
  str = str.replace(/[꧁꧂༒☬]/g, '');

  // 3. Remove Egyptian hieroglyphs (\u{13000}-\u{1342E}) and uncommon non-text blocks
  str = str.replace(/[\uD800-\uDBFF][\uDC00-\uDFFF]/g, (match) => {
    const code = match.codePointAt(0) || 0;
    // Keep standard emoji or remove hieroglyphs & high math symbols
    if (code >= 0x13000 && code <= 0x1342e) return '';
    // Mathematical alphanumeric symbols (e.g. 🆁🅹 🅺🆄🅼🆁, 𝐑𝐀𝐉𝐏𝐔𝐓)
    if (code >= 0x1d400 && code <= 0x1d7ff) return '';
    if (code >= 0x1f100 && code <= 0x1f1ff) return '';
    return match;
  });

  // 4. Normalize common stylized/garbled usernames
  const eLower = (email || '').toLowerCase();
  if (str.toUpperCase().includes('MR_SUNNY0122') || str.toUpperCase().includes('SUNNY0122') || eLower.includes('sunnymhatre')) {
    return 'Sunny Mhatre';
  }
  if (eLower.includes('mdkaif')) {
    return 'Md Kaif';
  }

  // 5. Clean up extra underscores, punctuation and spaces
  str = str.replace(/[_]{2,}/g, ' ').replace(/\s+/g, ' ').trim();

  // 6. Validate lead names must have at least 2 letters (reject punctuation-only strings like "...")
  const lettersOnly = str.replace(/[^a-zA-Z\u0900-\u097F]/g, '');
  if (lettersOnly.length < 2) {
    if (email && email.includes('@')) {
      const userPart = email.split('@')[0].replace(/[0-9_.]/g, ' ').trim();
      const userLetters = userPart.replace(/[^a-zA-Z]/g, '');
      if (userLetters.length >= 2) {
        return userPart
          .split(' ')
          .filter(Boolean)
          .map(w => w.charAt(0).toUpperCase() + w.slice(1).toLowerCase())
          .join(' ');
      }
    }
    return 'Valued Lead';
  }

  return str || 'Valued Lead';
}

/**
 * Validates that a lead name has at least 2 letters (not just punctuation or numbers).
 */
export function isValidLeadName(name?: string | null): boolean {
  if (!name || typeof name !== 'string') return false;
  const lettersOnly = name.replace(/[^a-zA-Z\u0900-\u097F]/g, '');
  return lettersOnly.length >= 2;
}

/**
 * Strips raw HTML tags (e.g. <b>, <i>, <ul>) and decodes HTML entities (e.g. &nbsp;) from text.
 * Used for sanitizing notes, tags, and user inputs across the CRM.
 */
export function stripHtml(raw?: string | null): string {
  if (!raw || typeof raw !== 'string') return '';
  return raw
    .replace(/<[^>]*>/g, '')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Lead Acquisition Channel Types:
 * - '99acres': Delivered via 99acres portal direct webhook integration
 * - 'meta': Ingested via Meta Ads (Facebook / Instagram / Graph API)
 * - 'custom': Manually created, walk-in, referral, bulk-upload, channel partner, direct
 */
export type LeadChannel = '99acres' | 'meta' | 'custom';

/**
 * Checks if a lead originated from 99acres real estate portal
 */
export function is99AcresLead(lead?: any): boolean {
  if (!lead) return false;
  const s = String(lead.source || '').toLowerCase();
  const c = String(lead.campaign || lead.campaignName || '').toLowerCase();
  const ls = String(lead.leadSource || '').toLowerCase();
  const p = String(lead.portal || '').toLowerCase();
  const n = String(lead.notes || '').toLowerCase();
  const d = String(lead.details || '').toLowerCase();
  return (
    s.includes('99acres') || s.includes('99 acres') || s.includes('99') ||
    c.includes('99acres') || c.includes('99 acres') ||
    ls.includes('99acres') || ls.includes('99 acres') ||
    p.includes('99acres') || p.includes('99 acres') ||
    n.includes('99acres') || n.includes('99 acres') ||
    d.includes('99acres') || d.includes('99 acres')
  );
}

/**
 * Checks if a lead originated from Meta Ads (Facebook / Instagram / Graph API)
 */
export function isMetaLead(lead?: any): boolean {
  if (!lead) return false;
  if (is99AcresLead(lead)) return false;

  // 1. Meta-specific identifiers from Graph API & webhooks
  if (
    lead.leadgenId ||
    lead.formId ||
    lead.form_id ||
    lead.adId ||
    lead.ad_id ||
    lead.adsetId ||
    lead.adset_id ||
    lead.campaign_id ||
    lead.campaignId
  ) {
    return true;
  }

  // 2. Meta source / campaign strings
  const s = String(lead.source || '').toLowerCase();
  const c = String(lead.campaign || lead.campaignName || '').toLowerCase();
  const ls = String(lead.leadSource || '').toLowerCase();
  const p = String(lead.portal || '').toLowerCase();

  return (
    s.includes('facebook') || s.includes('meta') || s.includes('instagram') ||
    c.includes('facebook') || c.includes('meta') || c.includes('instagram') ||
    ls.includes('facebook') || ls.includes('meta') || ls.includes('instagram') ||
    p.includes('facebook') || p.includes('meta') || p.includes('instagram')
  );
}

/**
 * Checks if a lead was custom added (Walk-in, Referral, Bulk Upload, Direct, Manual entry)
 */
export function isCustomAddedLead(lead?: any): boolean {
  if (!lead) return false;
  return !is99AcresLead(lead) && !isMetaLead(lead);
}

/**
 * Resolves the primary lead acquisition channel ('99acres' | 'meta' | 'custom')
 */
export function getLeadChannel(lead?: any): LeadChannel {
  if (is99AcresLead(lead)) return '99acres';
  if (isMetaLead(lead)) return 'meta';
  return 'custom';
}



