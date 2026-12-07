/**
 * Display ID Service
 * Provides permanent, sequential digit display IDs starting from 1:
 * - Leads: 1, 2, 3, 4, ... N (clean numeric digit codes, no random data or hashes)
 * - Bookings: BK-0001, BK-0002, BK-0003...
 * 
 * IDs are assigned sequentially starting from 1 and stored permanently
 * so that they NEVER change across pages, filters, sorting, or smart lists.
 * When a new lead arrives, the next sequential number is immediately reflected.
 */

const STORAGE_KEY_LEAD_IDS = 'boss_crm_permanent_lead_digit_ids';
const STORAGE_KEY_BOOKING_IDS = 'boss_crm_permanent_booking_display_ids';
const STORAGE_KEY_LEAD_MAX_SEQ = 'boss_crm_lead_max_digit_seq';
const STORAGE_KEY_BOOKING_MAX_SEQ = 'boss_crm_booking_max_seq';

// Legacy keys for migration
const LEGACY_STORAGE_KEY_LEAD_IDS = 'boss_crm_permanent_lead_display_ids';
const LEGACY_STORAGE_KEY_LEAD_MAX_SEQ = 'boss_crm_lead_max_seq';

// In-memory registries for fast and consistent lookup
const leadIdRegistry = new Map<string, string>();
const bookingIdRegistry = new Map<string, string>();
let maxLeadSeq = 0;
let maxBookingSeq = 0;
let isInitialized = false;

function initRegistries(): void {
  if (isInitialized) return;
  if (typeof localStorage === 'undefined') {
    isInitialized = true;
    return;
  }

  try {
    const rawLeads = localStorage.getItem(STORAGE_KEY_LEAD_IDS) || localStorage.getItem(LEGACY_STORAGE_KEY_LEAD_IDS);
    if (rawLeads) {
      const parsed: Record<string, string> = JSON.parse(rawLeads);
      Object.entries(parsed).forEach(([k, v]) => {
        // Sanitize: clean up any epoch timestamps or random date codes
        const digits = String(v).replace(/\D/g, '');
        if (digits && digits.length <= 7) {
          const num = parseInt(digits, 10);
          if (!isNaN(num) && num > 0 && num < 1000000) {
            const digitCode = String(num);
            leadIdRegistry.set(k, digitCode);
            if (num > maxLeadSeq) maxLeadSeq = num;
          }
        }
      });
    }

    const savedLeadMax = localStorage.getItem(STORAGE_KEY_LEAD_MAX_SEQ);
    if (savedLeadMax) {
      const num = parseInt(savedLeadMax, 10);
      if (!isNaN(num) && num > 0 && num < 1000000 && num > maxLeadSeq) maxLeadSeq = num;
    }

    const rawBookings = localStorage.getItem(STORAGE_KEY_BOOKING_IDS);
    if (rawBookings) {
      const parsed: Record<string, string> = JSON.parse(rawBookings);
      Object.entries(parsed).forEach(([k, v]) => {
        bookingIdRegistry.set(k, v);
        const num = parseInt(v.replace(/\D/g, ''), 10);
        if (!isNaN(num) && num > maxBookingSeq) maxBookingSeq = num;
      });
    }

    const savedBookingMax = localStorage.getItem(STORAGE_KEY_BOOKING_MAX_SEQ);
    if (savedBookingMax) {
      const num = parseInt(savedBookingMax, 10);
      if (!isNaN(num) && num > maxBookingSeq) maxBookingSeq = num;
    }
  } catch (e) {}

  isInitialized = true;
}

function persistLeadRegistry(): void {
  if (typeof localStorage === 'undefined') return;
  try {
    const obj: Record<string, string> = {};
    leadIdRegistry.forEach((v, k) => { obj[k] = v; });
    localStorage.setItem(STORAGE_KEY_LEAD_IDS, JSON.stringify(obj));
    localStorage.setItem(STORAGE_KEY_LEAD_MAX_SEQ, String(maxLeadSeq));
  } catch (e) {}
}

function persistBookingRegistry(): void {
  if (typeof localStorage === 'undefined') return;
  try {
    const obj: Record<string, string> = {};
    bookingIdRegistry.forEach((v, k) => { obj[k] = v; });
    localStorage.setItem(STORAGE_KEY_BOOKING_IDS, JSON.stringify(obj));
    localStorage.setItem(STORAGE_KEY_BOOKING_MAX_SEQ, String(maxBookingSeq));
  } catch (e) {}
}

/**
 * Normalizes an arbitrary ID string for registry keying
 */
export function normalizeIdKey(id: any): string {
  if (id === undefined || id === null) return '';
  return String(id).trim().toLowerCase().replace(/^#\s*/, '').replace(/^l-/, '');
}

/**
 * Extracts a valid sequential integer code (between 1 and 999,999) from any input.
 * Rejects timestamps (> 7 digits) and date-based random codes.
 */
export function extractValidSeqNumber(val: any): number | null {
  if (val === undefined || val === null) return null;
  if (typeof val === 'number') {
    return val > 0 && val < 1000000 ? Math.floor(val) : null;
  }
  const str = String(val).trim();
  // If starts with timestamp prefix or date code (e.g. L-179239... or L-261127-...)
  if (/^L-\d{6,}/i.test(str) || /^fb_\d{6,}/i.test(str)) {
    return null;
  }
  const digits = str.replace(/\D/g, '');
  if (!digits || digits.length > 7) return null;
  const num = parseInt(digits, 10);
  return !isNaN(num) && num > 0 && num < 1000000 ? num : null;
}

/**
 * Gets or assigns a permanent sequential digit code ID (1, 2, 3...) for a lead.
 * Guarantees IDs are clean numbers starting at 1, incrementing monotonically for each new lead.
 */
export function getOrAssignLeadDisplayId(leadOrId: any): string {
  initRegistries();
  if (!leadOrId) return '1';

  // 1. If object with existing valid sequence number, register and return it
  if (typeof leadOrId === 'object' && leadOrId !== null) {
    // Check seqNumber directly
    if (typeof leadOrId.seqNumber === 'number' && leadOrId.seqNumber > 0 && leadOrId.seqNumber < 1000000) {
      const digitCode = String(leadOrId.seqNumber);
      if (leadOrId.seqNumber > maxLeadSeq) {
        maxLeadSeq = leadOrId.seqNumber;
        persistLeadRegistry();
      }
      if (leadOrId.id) {
        leadIdRegistry.set(normalizeIdKey(leadOrId.id), digitCode);
        leadIdRegistry.set(String(leadOrId.id), digitCode);
      }
      leadOrId.displayId = digitCode;
      leadOrId.displayIdCompact = digitCode;
      leadOrId.seqStr = digitCode;
      return digitCode;
    }

    // Check displayId or seqStr for valid sequence number
    const candidateStr = leadOrId.displayId || leadOrId.seqStr || leadOrId.displayIdCompact;
    const extractedNum = extractValidSeqNumber(candidateStr);
    if (extractedNum !== null) {
      const digitCode = String(extractedNum);
      if (extractedNum > maxLeadSeq) {
        maxLeadSeq = extractedNum;
        persistLeadRegistry();
      }
      if (leadOrId.id) {
        leadIdRegistry.set(normalizeIdKey(leadOrId.id), digitCode);
        leadIdRegistry.set(String(leadOrId.id), digitCode);
      }
      leadOrId.seqNumber = extractedNum;
      leadOrId.seqStr = digitCode;
      leadOrId.displayId = digitCode;
      leadOrId.displayIdCompact = digitCode;
      return digitCode;
    }

    // Check registry by lead.id
    if (leadOrId.id) {
      const normId = normalizeIdKey(leadOrId.id);
      if (leadIdRegistry.has(normId)) {
        const found = leadIdRegistry.get(normId)!;
        leadOrId.displayId = found;
        leadOrId.displayIdCompact = found;
        leadOrId.seqNumber = parseInt(found, 10);
        leadOrId.seqStr = found;
        return found;
      }
      if (leadIdRegistry.has(String(leadOrId.id))) {
        const found = leadIdRegistry.get(String(leadOrId.id))!;
        leadOrId.displayId = found;
        leadOrId.displayIdCompact = found;
        leadOrId.seqNumber = parseInt(found, 10);
        leadOrId.seqStr = found;
        return found;
      }
      // Allocate next sequence number
      const assigned = getOrAssignLeadDisplayId(leadOrId.id);
      leadOrId.displayId = assigned;
      leadOrId.displayIdCompact = assigned;
      leadOrId.seqNumber = parseInt(assigned, 10);
      leadOrId.seqStr = assigned;
      return assigned;
    }
  }

  const str = String(leadOrId).trim();
  const norm = normalizeIdKey(str);

  // 2. Check registry
  if (leadIdRegistry.has(norm)) {
    return leadIdRegistry.get(norm)!;
  }
  if (leadIdRegistry.has(str)) {
    return leadIdRegistry.get(str)!;
  }

  // 3. If string is already a clean valid number (< 1,000,000)
  const validNum = extractValidSeqNumber(str);
  if (validNum !== null) {
    const digitCode = String(validNum);
    leadIdRegistry.set(norm, digitCode);
    leadIdRegistry.set(str, digitCode);
    if (validNum > maxLeadSeq) {
      maxLeadSeq = validNum;
      persistLeadRegistry();
    }
    return digitCode;
  }

  // 4. Allocate next sequential digit code starting from 1
  maxLeadSeq += 1;
  const newDigitCode = String(maxLeadSeq);
  leadIdRegistry.set(norm, newDigitCode);
  leadIdRegistry.set(str, newDigitCode);
  if (typeof leadOrId === 'object' && leadOrId !== null) {
    leadOrId.displayId = newDigitCode;
    leadOrId.displayIdCompact = newDigitCode;
    leadOrId.seqNumber = maxLeadSeq;
    leadOrId.seqStr = newDigitCode;
  }
  persistLeadRegistry();
  return newDigitCode;
}

/**
 * Ensures all leads in an array have permanent sequential digit IDs assigned starting from 1.
 */
export function ensureLeadDisplayIds<T extends { id?: string; displayId?: string; displayIdCompact?: string; seqNumber?: number; seqStr?: string; createdAt?: string; createdDate?: string }>(leads: T[]): T[] {
  initRegistries();
  if (!Array.isArray(leads)) return leads;

  let changed = false;

  // Verify if existing leads already have clean contiguous sequential numbers (no inflated 5-digit jumps like 44351)
  const seenSeqs = new Set<number>();
  let isCleanSequence = leads.length > 0;
  for (const l of leads) {
    if (!l || typeof l.seqNumber !== 'number' || l.seqNumber <= 0 || l.seqNumber > leads.length + 50 || seenSeqs.has(l.seqNumber)) {
      isCleanSequence = false;
      break;
    }
    seenSeqs.add(l.seqNumber);
  }
  if (isCleanSequence) {
    maxLeadSeq = 0;
    leads.forEach(l => {
      const code = String(l.seqNumber);
      l.displayId = code;
      l.displayIdCompact = code;
      l.seqStr = code;
      if (l.id) {
        leadIdRegistry.set(normalizeIdKey(l.id), code);
        leadIdRegistry.set(String(l.id), code);
      }
      if (l.seqNumber! > maxLeadSeq) maxLeadSeq = l.seqNumber!;
    });
    persistLeadRegistry();
    return leads;
  }

  // Re-sequence chronologically from oldest (1) to newest (N)
  leadIdRegistry.clear();
  maxLeadSeq = 0;

  // Sort chronologically from oldest (1) to newest (N) to assign sequence
  const sorted = [...leads].sort((a, b) => {
    const tA = getLeadTime(a);
    const tB = getLeadTime(b);
    if (tA !== tB) return tA - tB;
    return String(a?.id || '').localeCompare(String(b?.id || ''));
  });

  const result = sorted.map((lead, idx) => {
    if (!lead) return lead;
    const seq = idx + 1;
    const digitCode = String(seq);
    if (lead.id) {
      leadIdRegistry.set(normalizeIdKey(lead.id), digitCode);
      leadIdRegistry.set(String(lead.id), digitCode);
    }
    if (seq > maxLeadSeq) maxLeadSeq = seq;
    changed = true;
    return {
      ...lead,
      displayId: digitCode,
      displayIdCompact: digitCode,
      seqNumber: seq,
      seqStr: digitCode
    };
  });

  if (changed) {
    persistLeadRegistry();
  }
  return result;
}

function getLeadTime(lead: any): number {
  if (!lead) return 0;
  const raw = lead.created_at || lead.createdAt || lead.created_time || lead.createdDate || lead.rawDate ||
    (lead.data && (lead.data.created_at || lead.data.createdAt || lead.data.created_time || lead.data.createdDate || lead.data.rawDate));
  if (!raw) return 0;
  const t = new Date(raw).getTime();
  return isNaN(t) ? 0 : t;
}

/**
 * Gets or assigns a permanent sequential display ID (BK-0001, BK-0002...) for a booking.
 */
export function getOrAssignBookingDisplayId(bookingOrId: any): string {
  initRegistries();
  if (!bookingOrId) return 'BK-0001';

  // 1. If object with existing valid displayId, register and return it
  if (typeof bookingOrId === 'object' && bookingOrId !== null) {
    if (bookingOrId.displayId && typeof bookingOrId.displayId === 'string') {
      const clean = bookingOrId.displayId.trim();
      if (/^BK-\d+/i.test(clean)) {
        const canonical = clean.toUpperCase();
        if (bookingOrId.id) {
          bookingIdRegistry.set(normalizeIdKey(bookingOrId.id), canonical);
          bookingIdRegistry.set(String(bookingOrId.id), canonical);
        }
        const num = parseInt(canonical.replace(/\D/g, ''), 10);
        if (!isNaN(num) && num > maxBookingSeq) {
          maxBookingSeq = num;
          persistBookingRegistry();
        }
        return canonical;
      }
    }

    // Check bookingNo like BK-2026-0041 or BK-0041
    if (bookingOrId.bookingNo && typeof bookingOrId.bookingNo === 'string') {
      const clean = bookingOrId.bookingNo.trim();
      const parts = clean.split('-');
      const lastDigits = parts[parts.length - 1].replace(/\D/g, '');
      if (lastDigits) {
        const canonical = `BK-${lastDigits.padStart(4, '0')}`;
        if (bookingOrId.id) {
          bookingIdRegistry.set(normalizeIdKey(bookingOrId.id), canonical);
        }
        return canonical;
      }
    }

    // Check linked lead or id
    const key = bookingOrId.id || bookingOrId.leadId || (bookingOrId.rawLead ? bookingOrId.rawLead.id : null);
    if (key) {
      const assigned = getOrAssignBookingDisplayId(key);
      bookingOrId.displayId = assigned;
      return assigned;
    }
  }

  const str = String(bookingOrId).trim();
  const norm = normalizeIdKey(str);

  // 2. Already formatted as BK-XXXX
  if (/^BK-\d+/i.test(str)) {
    const parts = str.split('-');
    const num = parts[parts.length - 1].replace(/\D/g, '');
    const canonical = `BK-${num.padStart(4, '0')}`;
    bookingIdRegistry.set(norm, canonical);
    const n = parseInt(num, 10);
    if (!isNaN(n) && n > maxBookingSeq) {
      maxBookingSeq = n;
      persistBookingRegistry();
    }
    return canonical;
  }

  // 3. Check registry
  if (bookingIdRegistry.has(norm)) {
    return bookingIdRegistry.get(norm)!;
  }
  if (bookingIdRegistry.has(str)) {
    return bookingIdRegistry.get(str)!;
  }

  // 4. Allocate next sequential ID
  maxBookingSeq += 1;
  const newDisplayId = `BK-${String(maxBookingSeq).padStart(4, '0')}`;
  bookingIdRegistry.set(norm, newDisplayId);
  bookingIdRegistry.set(str, newDisplayId);
  if (typeof bookingOrId === 'object' && bookingOrId !== null) {
    bookingOrId.displayId = newDisplayId;
    bookingOrId.seqNumber = maxBookingSeq;
    if (bookingOrId.rawLead) {
      bookingOrId.rawLead.bookingDisplayId = newDisplayId;
    }
  }
  persistBookingRegistry();
  return newDisplayId;
}

/**
 * Ensures all bookings in an array have permanent sequential display IDs assigned
 */
export function ensureBookingDisplayIds<T extends { id?: string; displayId?: string; seqNumber?: number }>(bookings: T[]): T[] {
  initRegistries();
  if (!Array.isArray(bookings)) return bookings;

  let changed = false;
  const result = bookings.map((b, idx) => {
    if (!b) return b;
    if (b.displayId && /^BK-\d+/i.test(b.displayId)) {
      const canonical = b.displayId.toUpperCase();
      if (b.id) {
        bookingIdRegistry.set(normalizeIdKey(b.id), canonical);
      }
      return b;
    }

    const id = getOrAssignBookingDisplayId(b);
    changed = true;
    return {
      ...b,
      displayId: id,
      seqNumber: parseInt(id.replace(/\D/g, ''), 10) || (idx + 1)
    };
  });

  if (changed) {
    persistBookingRegistry();
  }
  return result;
}
