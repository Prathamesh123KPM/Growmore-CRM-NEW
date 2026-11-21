/**
 * Display ID Service
 * Provides permanent, sequential display IDs:
 * - Leads: L-0001, L-0002, L-0003...
 * - Bookings: BK-0001, BK-0002, BK-0003...
 * 
 * IDs are assigned ONCE at creation and stored permanently in localStorage
 * so that they NEVER change across pages, filters, sorting, or smart lists.
 */

const STORAGE_KEY_LEAD_IDS = 'boss_crm_permanent_lead_display_ids';
const STORAGE_KEY_BOOKING_IDS = 'boss_crm_permanent_booking_display_ids';
const STORAGE_KEY_LEAD_MAX_SEQ = 'boss_crm_lead_max_seq';
const STORAGE_KEY_BOOKING_MAX_SEQ = 'boss_crm_booking_max_seq';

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
    const rawLeads = localStorage.getItem(STORAGE_KEY_LEAD_IDS);
    if (rawLeads) {
      const parsed: Record<string, string> = JSON.parse(rawLeads);
      Object.entries(parsed).forEach(([k, v]) => {
        leadIdRegistry.set(k, v);
        const num = parseInt(v.replace(/\D/g, ''), 10);
        if (!isNaN(num) && num > maxLeadSeq) maxLeadSeq = num;
      });
    }

    const savedLeadMax = localStorage.getItem(STORAGE_KEY_LEAD_MAX_SEQ);
    if (savedLeadMax) {
      const num = parseInt(savedLeadMax, 10);
      if (!isNaN(num) && num > maxLeadSeq) maxLeadSeq = num;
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
  return String(id).trim().toLowerCase().replace(/^#\s*/, '');
}

/**
 * Gets or assigns a permanent sequential display ID (L-0001, L-0002...) for a lead.
 */
export function getOrAssignLeadDisplayId(leadOrId: any): string {
  initRegistries();
  if (!leadOrId) return 'L-0001';

  // 1. If object with existing valid displayId, register and return it
  if (typeof leadOrId === 'object' && leadOrId !== null) {
    if (leadOrId.displayId && typeof leadOrId.displayId === 'string') {
      const clean = leadOrId.displayId.trim();
      if (/^L-\d+/i.test(clean)) {
        const canonical = clean.toUpperCase();
        if (leadOrId.id) {
          leadIdRegistry.set(normalizeIdKey(leadOrId.id), canonical);
          leadIdRegistry.set(String(leadOrId.id), canonical);
        }
        const num = parseInt(canonical.replace(/\D/g, ''), 10);
        if (!isNaN(num) && num > maxLeadSeq) {
          maxLeadSeq = num;
          persistLeadRegistry();
        }
        return canonical;
      }
    }
    if (leadOrId.id) {
      const assigned = getOrAssignLeadDisplayId(leadOrId.id);
      leadOrId.displayId = assigned;
      leadOrId.displayIdCompact = assigned;
      return assigned;
    }
  }

  const str = String(leadOrId).trim();
  const norm = normalizeIdKey(str);

  // 2. Already formatted as L-XXXX
  if (/^L-\d+/i.test(str)) {
    const canonical = str.toUpperCase();
    leadIdRegistry.set(norm, canonical);
    const num = parseInt(canonical.replace(/\D/g, ''), 10);
    if (!isNaN(num) && num > maxLeadSeq) {
      maxLeadSeq = num;
      persistLeadRegistry();
    }
    return canonical;
  }

  // 3. Check registry
  if (leadIdRegistry.has(norm)) {
    return leadIdRegistry.get(norm)!;
  }
  if (leadIdRegistry.has(str)) {
    return leadIdRegistry.get(str)!;
  }

  // 4. Handle `# 1020` or `#1020`
  if (str.includes('#')) {
    const numOnly = str.replace(/\D/g, '');
    if (numOnly) {
      const canonical = `L-${numOnly.padStart(4, '0')}`;
      leadIdRegistry.set(norm, canonical);
      leadIdRegistry.set(str, canonical);
      const n = parseInt(numOnly, 10);
      if (!isNaN(n) && n > maxLeadSeq) {
        maxLeadSeq = n;
      }
      persistLeadRegistry();
      return canonical;
    }
  }

  // 5. Allocate next sequential ID
  maxLeadSeq += 1;
  const newDisplayId = `L-${String(maxLeadSeq).padStart(4, '0')}`;
  leadIdRegistry.set(norm, newDisplayId);
  leadIdRegistry.set(str, newDisplayId);
  if (typeof leadOrId === 'object' && leadOrId !== null) {
    leadOrId.displayId = newDisplayId;
    leadOrId.displayIdCompact = newDisplayId;
    leadOrId.seqNumber = maxLeadSeq;
  }
  persistLeadRegistry();
  return newDisplayId;
}

/**
 * Ensures all leads in an array have permanent sequential display IDs assigned
 */
export function ensureLeadDisplayIds<T extends { id?: string; displayId?: string; displayIdCompact?: string; seqNumber?: number }>(leads: T[]): T[] {
  initRegistries();
  if (!Array.isArray(leads)) return leads;

  let changed = false;
  const result = leads.map((lead, idx) => {
    if (!lead) return lead;
    if (lead.displayId && /^L-\d+/i.test(lead.displayId)) {
      const canonical = lead.displayId.toUpperCase();
      if (lead.id) {
        leadIdRegistry.set(normalizeIdKey(lead.id), canonical);
      }
      return lead;
    }

    const id = getOrAssignLeadDisplayId(lead);
    changed = true;
    return {
      ...lead,
      displayId: id,
      displayIdCompact: id,
      seqNumber: parseInt(id.replace(/\D/g, ''), 10) || (idx + 1)
    };
  });

  if (changed) {
    persistLeadRegistry();
  }
  return result;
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
