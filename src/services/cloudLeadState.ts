import type { Lead } from '../types';
import { isLeadDeleted, recordDeletedLeadTombstone } from '../utils/deletedRecords';

export type LeadSyncStatus = 'connecting' | 'synced' | 'pending' | 'offline' | 'error';
export interface CloudLeadState {
  leads: Lead[];
  status: LeadSyncStatus;
  error?: string;
  lastServerSync?: number;
  isAuthoritative?: boolean;
}
export interface LeadDocumentChange { type: 'added' | 'modified' | 'removed'; id: string; lead?: Lead; }

function parseTimestampMs(raw: unknown): number {
  if (!raw) return 0;
  const ms = Date.parse(String(raw));
  return Number.isFinite(ms) ? ms : 0;
}

/**
 * Prevents stale cloud snapshots (e.g., an in-flight Pending Approval row from Firestore/Supabase)
 * from regressing an already Approved/Cancelled/Rejected booking back to Pending Approval.
 */
export function preserveBookingApprovalProgression(existing: Lead | undefined, incoming: Lead): Lead {
  if (!existing) return incoming;

  const existingApp = String(existing.bookingApprovalStatus || '').toLowerCase().trim();
  const incomingApp = String(incoming.bookingApprovalStatus || '').toLowerCase().trim();
  const existingApprovedMs = parseTimestampMs(existing.bookingApprovedAt);
  const existingCancelledMs = parseTimestampMs((existing as any).cancelledAt);
  const existingSubmittedMs = parseTimestampMs(
    existing.bookingSubmittedAt || existing.bookingApprovalRequestedAt || existing.bookedAt || (existing as any).updatedAt
  );
  const incomingSubmittedMs = parseTimestampMs(
    incoming.bookingSubmittedAt || incoming.bookingApprovalRequestedAt
  );
  const incomingUpdatedMs = parseTimestampMs((incoming as any).updatedAt || (incoming as any).updated_at);

  const isExistingFinal =
    existingApp === 'approved' ||
    existingApp === 'confirmed' ||
    existingApp === 'cancelled' ||
    existingApp === 'rejected' ||
    existingApprovedMs > 0 ||
    existingCancelledMs > 0;

  const isIncomingPendingOrUnset =
    !incomingApp ||
    incomingApp === 'pending approval' ||
    incomingApp === 'pending';

  const existingFinalMs = Math.max(existingApprovedMs, existingCancelledMs);

  // 1. If the booking was already approved/cancelled/rejected and the incoming record is still
  // pending/unset (and does NOT carry a strictly newer re-submission timestamp), keep the finalized status.
  if (isExistingFinal && isIncomingPendingOrUnset && (existingFinalMs === 0 || incomingSubmittedMs <= existingFinalMs)) {
    return {
      ...incoming,
      status: existing.status,
      ...(existing.bookingSubmittedAt ? { bookingSubmittedAt: existing.bookingSubmittedAt } : {}),
      ...(existing.bookingApprovalRequestedAt ? { bookingApprovalRequestedAt: existing.bookingApprovalRequestedAt } : {}),
      ...(existing.bookingApprovalRequestedBy ? { bookingApprovalRequestedBy: existing.bookingApprovalRequestedBy } : {}),
      ...(existing.bookedAt ? { bookedAt: existing.bookedAt } : {}),
      ...(existing.bookingApprovalStatus ? { bookingApprovalStatus: existing.bookingApprovalStatus } : {}),
      ...(existing.bookingApprovedAt ? { bookingApprovedAt: existing.bookingApprovedAt } : {}),
      ...(existing.bookingApprovedBy ? { bookingApprovedBy: existing.bookingApprovedBy } : {}),
      ...(existing.bookingConfirmationStage ? { bookingConfirmationStage: existing.bookingConfirmationStage } : {}),
      ...(existing.bookingStatus ? { bookingStatus: existing.bookingStatus } : {}),
      ...((existing as any).cancelledAt ? { cancelledAt: (existing as any).cancelledAt } : {}),
      ...((existing as any).cancelledBy ? { cancelledBy: (existing as any).cancelledBy } : {}),
      ...((existing as any).cancellationReason ? { cancellationReason: (existing as any).cancellationReason } : {}),
    };
  }

  // 2. If a booking was freshly submitted as Pending Approval locally, do not allow a stale
  // non-booking cloud/SSE snapshot (without any bookingApprovalStatus and without a newer updatedAt)
  // to silently wipe out Pending Approval notification fields.
  const isExistingPending = existingApp === 'pending approval' || existingApp === 'pending';
  const incomingIsBookingStatus = ['booked', 'booking', 'booking done', 'bookings done', 'booking approved', 'booking cancelled'].includes(
    String(incoming.status || '').toLowerCase().trim()
  );
  if (
    isExistingPending &&
    !incomingApp &&
    !incomingIsBookingStatus &&
    (existingSubmittedMs === 0 || incomingUpdatedMs === 0 || incomingUpdatedMs <= existingSubmittedMs)
  ) {
    return {
      ...incoming,
      status: existing.status,
      stage: (existing as any).stage || incoming.stage,
      bookedAt: existing.bookedAt,
      bookingSubmittedAt: existing.bookingSubmittedAt,
      bookingApprovalRequestedAt: existing.bookingApprovalRequestedAt,
      bookingApprovalRequestedBy: existing.bookingApprovalRequestedBy,
      bookingApprovalStatus: existing.bookingApprovalStatus,
      bookingConfirmationStage: existing.bookingConfirmationStage,
      bookingStage: (existing as any).bookingStage,
      bookingStatus: existing.bookingStatus,
      bookingCustomerName: existing.bookingCustomerName,
      bookingCustomerPhone: existing.bookingCustomerPhone,
      bookingProjectName: (existing as any).bookingProjectName,
      bookingValue: existing.bookingValue,
      bookingAgreementValue: existing.bookingAgreementValue,
      agreementValue: (existing as any).agreementValue,
    };
  }

  return incoming;
}

/**
 * Resolves two copies of the same lead deterministically by preserving finalized booking
 * progression and preferring whichever record has the strictly newer `updatedAt` timestamp.
 */
export function pickNewerLeadRecord(existing: Lead | undefined, incoming: Lead): Lead {
  if (!existing) return incoming;

  const existingUpdatedMs = parseTimestampMs((existing as any).updatedAt || (existing as any).updated_at);
  const incomingUpdatedMs = parseTimestampMs((incoming as any).updatedAt || (incoming as any).updated_at);

  if (existingUpdatedMs > 0 && incomingUpdatedMs > 0 && existingUpdatedMs > incomingUpdatedMs) {
    return preserveBookingApprovalProgression(incoming, existing);
  }

  return preserveBookingApprovalProgression(existing, incoming);
}

/** An initial snapshot replaces caches completely while still guarding in-flight newer/booking records. */
export function applyCloudLeadChanges(previous: Lead[], changes: LeadDocumentChange[], initial = false): Lead[] {
  const previousMap = new Map<string, Lead>((previous || []).map(lead => [lead.id, lead]));
  const records = new Map<string, Lead>(initial ? [] : previous.map(lead => [lead.id, lead]));
  const removedIds = new Set<string>();
  for (const change of changes) {
    if (change.type === 'removed') {
      removedIds.add(change.id);
      records.delete(change.id);
      for (const [key, existing] of records.entries()) {
        if ((existing as any)?.displayId === change.id) {
          records.delete(key);
        }
      }
    } else if (change.lead) {
      if (isLeadDeleted(change.lead, removedIds)) {
        records.delete(change.id);
      } else {
        const baselineExisting = initial ? previousMap.get(change.id) : records.get(change.id);
        const nextLead = initial
          ? (baselineExisting
              ? pickNewerLeadRecord(baselineExisting, { ...change.lead, id: change.id })
              : { ...change.lead, id: change.id })
          : pickNewerLeadRecord(records.get(change.id), { ...change.lead, id: change.id });
        records.set(change.id, nextLead);
      }
    }
  }
  return [...records.values()].filter(lead => !(lead as any)._mergedIntoLeadId && !isLeadDeleted(lead, removedIds));
}
function loadInitialCachedLeads(): Lead[] {
  if (typeof window === 'undefined') return [];
  try {
    if (!localStorage.getItem('boss_crm_clean_slate_20261127_v8')) return [];
    const raw = localStorage.getItem('boss_crm_leads_v105_authoritative') || localStorage.getItem('boss_crm_leads_cache_v1');
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed) && parsed.length > 0) {
        const metaRaw = localStorage.getItem('boss_crm_leads_meta_v1');
        if (metaRaw) {
          try {
            const meta = JSON.parse(metaRaw);
            // If localStorage only holds a truncated 100-300 lead boot slice while full cache has more leads,
            // wait for IndexedDB / cloud sync instead of flashing partial dashboard counts on page refresh.
            if (meta && typeof meta.count === 'number' && meta.count > parsed.length) {
              return [];
            }
          } catch {}
        }
        return (parsed as Lead[]).filter(lead => lead && !(lead as any)._mergedIntoLeadId && !isLeadDeleted(lead));
      }
    }
  } catch {}
  return [];
}

let state: CloudLeadState = { leads: loadInitialCachedLeads(), status: 'connecting', isAuthoritative: false };
export function getCloudLeadState(): CloudLeadState { return state; }
export function getCloudLeads(): Lead[] { return state.leads; }
export function publishCloudLeadState(next: CloudLeadState) {
  state = {
    ...next,
    isAuthoritative: next.isAuthoritative ?? state.isAuthoritative ?? false,
    leads: (next.leads || []).filter(lead => lead && !(lead as any)._mergedIntoLeadId && !isLeadDeleted(lead)),
  };
  if (next.status === 'synced' && typeof window !== 'undefined') {
    try {
      localStorage.removeItem('boss_crm_leads_cache_v1');
    } catch {}
  }
}

export function upsertCloudLeads(leadsToUpsert: Lead | Lead[]): Lead[] {
  const list = (Array.isArray(leadsToUpsert) ? leadsToUpsert : [leadsToUpsert]).filter(
    l => l && l.id && !isLeadDeleted(l)
  );
  if (list.length === 0) return state.leads;
  const nextLeads = applyCloudLeadChanges(
    state.leads,
    list.map(l => ({ type: 'modified' as const, id: l.id, lead: l }))
  );
  publishCloudLeadState({
    ...state,
    leads: nextLeads,
  });
  return nextLeads;
}

export function removeCloudLead(leadIds: string | string[]): Lead[] {
  const list = (Array.isArray(leadIds) ? leadIds : [leadIds]).filter(Boolean);
  if (list.length === 0) return state.leads;
  recordDeletedLeadTombstone(list);
  const nextLeads = applyCloudLeadChanges(
    state.leads,
    list.map(id => ({ type: 'removed' as const, id }))
  );
  publishCloudLeadState({
    ...state,
    leads: nextLeads,
  });
  return nextLeads;
}
