import { Lead } from '../types';
import { parseAgreementValue } from '../leadRouting';
import { formatINR } from './formatUtils';
import { resolveOfficialAgreementValue, resolveOfficialAgreementValueRaw } from './bookingAgreementUtils';
export { parseAgreementValue };

export interface BookingRecord {
  id: string;
  leadId: string;
  unitNumber?: string;
  projectName?: string;
  bookingName: string;
  applicantName: string;
  projectUnit: string;
  stage: string;
  source: string;
  bookedBySales: string;
  bookedOn: string;
  agreementValue?: string;
  amountNumber?: number;
  idempotencyKey?: string;
  [key: string]: any;
}

/**
 * Normalizes a lead ID to a clean, comparable string
 * e.g., "# lead_12345" -> "12345", "BK-lead_12345" -> "12345", "12345" -> "12345"
 */
export function normalizeLeadId(leadId?: string | number | null): string {
  if (leadId === undefined || leadId === null) return '';
  let clean = String(leadId).trim();
  clean = clean.replace(/^BK-/i, '').replace(/^L-/i, '').replace(/^#\s*/, '');
  clean = clean.replace(/^lead_/i, '');
  clean = clean.replace(/^live_/i, '');
  clean = clean.replace(/^fb_/i, '');
  return clean.trim();
}

/**
 * Normalizes a unit string to a clean, comparable format
 * e.g., "Flat # 101" -> "101", "Unit 402" -> "402", "  101  " -> "101"
 */
export function normalizeUnit(unit?: string | number | null): string {
  if (unit === undefined || unit === null) return '';
  return String(unit)
    .toLowerCase()
    .replace(/\b(flat|unit|flt|no|apartment|apt)\b/gi, '')
    .replace(/#/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Generates a unique idempotency key for booking requests
 */
export function generateBookingIdempotencyKey(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `idem_${Date.now()}_${Math.random().toString(36).substring(2, 10)}`;
}

/**
 * Checks if an idempotency key was already processed, and records it if not.
 * Returns true if the key is DUPLICATE (already seen), false if fresh.
 */
export function checkAndStoreIdempotencyKey(key: string, storageOverride?: Storage): boolean {
  if (!key) return false;
  try {
    const storage = storageOverride || (typeof localStorage !== 'undefined' ? localStorage : null);
    if (!storage) return false;
    const STORAGE_KEY = 'boss_crm_booking_idempotency_keys';
    const raw = storage.getItem(STORAGE_KEY);
    const keys: string[] = raw ? JSON.parse(raw) : [];

    if (keys.includes(key)) {
      return true; // Already processed!
    }

    // Keep the most recent 100 idempotency keys
    const updated = [key, ...keys.filter(k => k !== key)].slice(0, 100);
    storage.setItem(STORAGE_KEY, JSON.stringify(updated));
    return false;
  } catch (e) {
    return false;
  }
}

/**
 * Validates unique constraint on (lead_id, unit) for active bookings.
 * An active booking is any booking whose stage is not 'Cancelled' or 'Rejected'.
 *
 * Returns true if the booking is unique (allowed).
 * Returns false if a conflicting active booking already exists.
 */
export function isBookingUnique(
  leadId: string,
  unit: string,
  existingBookings: BookingRecord[],
  excludeBookingId?: string
): boolean {
  const normLead = normalizeLeadId(leadId);
  const normU = normalizeUnit(unit);

  if (!normLead) return true;

  for (const b of existingBookings) {
    if (!b) continue;
    if (excludeBookingId && (b.id === excludeBookingId || b.id === `BK-${excludeBookingId}`)) {
      continue;
    }

    const bStage = (b.stage || '').toLowerCase();
    const isActive = !bStage.includes('cancel') && !bStage.includes('reject');
    if (!isActive) continue;

    const bNormLead = normalizeLeadId(b.leadId || b.id);
    const bNormUnit = normalizeUnit(b.unitNumber || (b as any).bookingUnitNo || extractUnitFromText(b.projectUnit || b.bookingName));

    if (bNormLead === normLead && normU && bNormUnit && bNormUnit === normU) {
      return false; // Collision on (lead_id, unit)
    }
  }

  return true;
}

/**
 * Extracts a unit number from strings like "Project Wing A - Unit 101 (2BHK)"
 */
export function extractUnitFromText(text?: string | any): string {
  if (!text) return '';
  const str = String(text);
  const match = str.match(/(?:unit|flat|#)\s*([a-zA-Z0-9_-]+)/i);
  return match ? match[1] : '';
}

/**
 * Checks whether an agreement value is a hardcoded/mock placeholder like "₹25.0 Lakh", "25 L", or range "₹25 L - ₹45 L"
 * or a corrupted "[object Object]" / "Rs [object Object]".
 */
export function isHardcodedOrRangeValue(val?: string | number | any): boolean {
  if (!val) return true;
  if (typeof val === 'object') return true;
  const s = String(val).trim();
  if (s.includes('[object')) return true;
  if (s === '₹25.0 Lakh' || s === '25 L' || s === '₹25 L' || s === '25.0 Lakh' || s === '₹25.0 L') return true;
  if (s.includes('-')) return true; // Budget range e.g. "₹25 L - ₹45 L"
  return false;
}

export interface CleanupResult {
  cleanedBookings: BookingRecord[];
  duplicatesRemoved: number;
  orphansRemoved: number;
  fixedAmounts: number;
  details: string[];
}

/**
 * Cleans up duplicate or orphan bookings and fixes hardcoded '25 L'/'₹25.0 Lakh' values.
 * - Deduplicates active bookings having identical (lead_id, unit) or duplicate IDs.
 * - Removes orphan bookings that have no matching lead in CRM leads.
 * - Restores exact entered amount from the lead when available, stripping corrupted '25 L' fallbacks.
 */
export function cleanupDuplicateOrphanBookings(
  leads: Lead[],
  bookings: BookingRecord[]
): CleanupResult {
  const result: CleanupResult = {
    cleanedBookings: [],
    duplicatesRemoved: 0,
    orphansRemoved: 0,
    fixedAmounts: 0,
    details: []
  };

  const leadIdSet = new Set<string>();
  const leadNormIdSet = new Set<string>();
  const leadMap = new Map<string, Lead>();

  leads.forEach(l => {
    if (!l || !l.id) return;
    leadIdSet.add(l.id);
    const norm = normalizeLeadId(l.id);
    leadNormIdSet.add(norm);
    leadMap.set(norm, l);
    leadMap.set(l.id, l);
  });

  const seenActiveUnits = new Map<string, BookingRecord>();
  const seenIds = new Set<string>();

  for (const b of bookings) {
    if (!b || !b.id) continue;

    // 1. Identify orphan bookings
    const rawLeadId = b.leadId || b.id || '';
    const normLead = normalizeLeadId(rawLeadId);

    // If booking has random fake ID like # 31200 or lead cannot be found in CRM leads
    const matchingLead = leadMap.get(normLead) || leadMap.get(rawLeadId);
    const isOrphan = !matchingLead && !leadNormIdSet.has(normLead) && !leadIdSet.has(rawLeadId);

    if (isOrphan) {
      result.orphansRemoved++;
      result.details.push(`Removed orphan booking [${b.id}] with unlinked lead ID [${rawLeadId}] (${b.applicantName || 'Unknown'})`);
      continue;
    }

    // 2. Identify duplicate bookings by ID
    if (seenIds.has(b.id)) {
      result.duplicatesRemoved++;
      result.details.push(`Removed duplicate booking ID [${b.id}]`);
      continue;
    }

    // 3. Check unique constraint on (lead_id, unit) for active bookings
    const unit = normalizeUnit(b.unitNumber || (b as any).bookingUnitNo || extractUnitFromText(b.projectUnit || b.bookingName) || '101');
    const bStage = (b.stage || '').toLowerCase();
    const isActive = !bStage.includes('cancel') && !bStage.includes('reject');
    const constraintKey = `${normLead}___${unit}`;

    if (isActive) {
      if (seenActiveUnits.has(constraintKey)) {
        // We already have an active booking for this lead and unit!
        const existing = seenActiveUnits.get(constraintKey)!;
        result.duplicatesRemoved++;
        result.details.push(
          `Removed duplicate active booking [${b.id}] for lead [${normLead}] unit [${unit}] (retained primary [${existing.id}])`
        );
        continue;
      }
      seenActiveUnits.set(constraintKey, b);
    }

    // 4. Ensure real leadId is linked
    const rawIdStr = String(b.id || '');
    const rawLeadIdStr = String(b.leadId || '');
    const cleanedBk: BookingRecord = {
      ...b,
      id: rawIdStr.startsWith('BK-') ? rawIdStr : `BK-${rawIdStr}`,
      leadId: matchingLead ? `#${matchingLead.id}` : (rawLeadIdStr.startsWith('#') ? rawLeadIdStr : `#${rawLeadIdStr}`),
      unitNumber: b.unitNumber || unit || '101'
    };

    // 5. Clean up corrupted or default '25 L'/'₹25.0 Lakh' / '[object Object]' values (strictly using Agreement Value, never All-Inclusive Value)
    if (isHardcodedOrRangeValue(cleanedBk.agreementValue)) {
      if (matchingLead) {
        const raw = resolveOfficialAgreementValueRaw(matchingLead);
        const num = resolveOfficialAgreementValue(matchingLead);

        if (num > 0) {
          const formatted = formatINR(num);
          cleanedBk.agreementValue = formatted;
          cleanedBk.amountNumber = num;
          result.fixedAmounts++;
          result.details.push(`Corrected placeholder amount on booking [${b.id}] to exact value [${formatted}]`);
        } else {
          cleanedBk.agreementValue = '—';
          cleanedBk.amountNumber = 0;
          result.fixedAmounts++;
        }
      } else {
        const num = parseAgreementValue(cleanedBk.agreementValue ?? cleanedBk.amountNumber);
        if (num > 0) {
          cleanedBk.agreementValue = formatINR(num);
          cleanedBk.amountNumber = num;
          result.fixedAmounts++;
        } else {
          cleanedBk.agreementValue = '—';
          cleanedBk.amountNumber = 0;
        }
      }
    }

    seenIds.add(cleanedBk.id);
    result.cleanedBookings.push(cleanedBk);
  }

  return result;
}

/**
 * Runs cleanup on localStorage in browser environment
 */
export function runLocalStorageBookingCleanup(): CleanupResult {
  if (typeof localStorage === 'undefined') {
    return { cleanedBookings: [], duplicatesRemoved: 0, orphansRemoved: 0, fixedAmounts: 0, details: [] };
  }

  try {
    const rawLeads = localStorage.getItem('boss_crm_leads_v105_authoritative');
    const rawBookings = localStorage.getItem('boss_crm_bookings_v2');

    const leads: Lead[] = rawLeads ? JSON.parse(rawLeads) : [];
    const bookings: BookingRecord[] = rawBookings ? JSON.parse(rawBookings) : [];

    const result = cleanupDuplicateOrphanBookings(leads, bookings);

    if (result.duplicatesRemoved > 0 || result.orphansRemoved > 0 || result.fixedAmounts > 0) {
      localStorage.setItem('boss_crm_bookings_v2', JSON.stringify(result.cleanedBookings));
      console.log(`[Growmore CRM] Booking Cleanup completed: ${result.duplicatesRemoved} duplicates removed, ${result.orphansRemoved} orphans removed, ${result.fixedAmounts} amounts corrected.`);
    }

    return result;
  } catch (err) {
    console.error('[Growmore CRM] Error running booking cleanup:', err);
    return { cleanedBookings: [], duplicatesRemoved: 0, orphansRemoved: 0, fixedAmounts: 0, details: [] };
  }
}
