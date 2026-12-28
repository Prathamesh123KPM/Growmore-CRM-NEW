import { Lead } from '../types';
import { isLeadDeleted } from './deletedRecords';
import { resolveBookingSubmittedAt, resolveBookingApprovedAt } from './bookingDatesUtils';

export const ACCEPTED_BOOKINGS_LEDGER_KEY = 'boss_crm_accepted_bookings_ledger_v1';

export interface AcceptedBookingLedgerEntry {
  leadId: string;
  lead: Lead;
  approvedAt: string;
  submittedAt: string;
  cancelledAt?: string;
  updatedAt: string;
}

function parseMs(raw?: unknown): number {
  if (!raw) return 0;
  const ms = Date.parse(String(raw));
  return Number.isFinite(ms) ? ms : 0;
}

export function isAcceptedBookingLead(lead?: Partial<Lead> | null): boolean {
  if (!lead || !lead.id || isLeadDeleted(lead)) return false;
  const st = String(lead.status || '').toLowerCase().trim();
  const appSt = String(lead.bookingApprovalStatus || '').toLowerCase().trim();
  const bookSt = String((lead as any).bookingStatus || '').toLowerCase().trim();
  if (
    st === 'booking cancelled' ||
    st === 'cancelled' ||
    appSt === 'cancelled' ||
    appSt === 'rejected' ||
    bookSt === 'cancelled' ||
    bookSt === 'booking cancelled' ||
    Boolean((lead as any).cancelledAt) ||
    Boolean((lead as any).cancellationReason)
  ) {
    return false;
  }
  return (
    appSt === 'approved' ||
    appSt === 'confirmed' ||
    st === 'booking approved' ||
    Boolean(lead.bookingApprovedAt)
  );
}

export function isCancelledOrRejectedBookingLead(lead?: Partial<Lead> | null): boolean {
  if (!lead) return false;
  const st = String(lead.status || '').toLowerCase().trim();
  const appSt = String(lead.bookingApprovalStatus || '').toLowerCase().trim();
  return (
    st === 'booking cancelled' ||
    st === 'cancelled' ||
    appSt === 'cancelled' ||
    appSt === 'rejected' ||
    Boolean((lead as any).cancelledAt) ||
    Boolean((lead as any).cancellationReason)
  );
}

export function buildAcceptedBookingLedgerEntry(
  lead: Lead,
  nowIso: string = new Date().toISOString()
): AcceptedBookingLedgerEntry | null {
  if (!isAcceptedBookingLead(lead)) return null;
  const approvedAt = resolveBookingApprovedAt(lead) || nowIso;
  const submittedAt = resolveBookingSubmittedAt(lead) || approvedAt;
  const snapshot: Lead = {
    ...lead,
    status: (lead.status || 'Booked') as any,
    stage: ((lead as any).stage || lead.status || 'Booked') as any,
    bookingApprovalStatus: 'Approved',
    bookingApprovedAt: approvedAt,
    bookingApprovedBy: lead.bookingApprovedBy || 'Sandeep Sharma',
    bookingSubmittedAt: submittedAt,
    bookingApprovalRequestedAt: lead.bookingApprovalRequestedAt || submittedAt,
    bookedAt: lead.bookedAt || submittedAt,
    updatedAt: (lead as any).updatedAt || nowIso,
    _cleanSlateVersion: (lead as any)._cleanSlateVersion || '20261127_v8',
  } as Lead;

  return {
    leadId: String(lead.id).trim(),
    lead: snapshot,
    approvedAt,
    submittedAt,
    updatedAt: String((snapshot as any).updatedAt || nowIso),
  };
}

export function mergeAcceptedBookingsLedger(
  existing: Record<string, AcceptedBookingLedgerEntry>,
  incomingEntries: AcceptedBookingLedgerEntry[],
  leadsForCancellationCheck: Partial<Lead>[] = []
): Record<string, AcceptedBookingLedgerEntry> {
  const next: Record<string, AcceptedBookingLedgerEntry> = { ...(existing || {}) };

  for (const entry of incomingEntries || []) {
    if (!entry || !entry.leadId || !entry.lead) continue;
    if (isLeadDeleted(entry.lead)) {
      delete next[entry.leadId];
      continue;
    }
    const prev = next[entry.leadId];
    if (!prev) {
      next[entry.leadId] = entry;
      continue;
    }
    const prevMs = Math.max(parseMs(prev.updatedAt), parseMs(prev.approvedAt));
    const incMs = Math.max(parseMs(entry.updatedAt), parseMs(entry.approvedAt));
    if (incMs >= prevMs) {
      next[entry.leadId] = {
        ...prev,
        ...entry,
        approvedAt: prev.approvedAt || entry.approvedAt,
        submittedAt: prev.submittedAt || entry.submittedAt,
        lead: {
          ...prev.lead,
          ...entry.lead,
          bookingApprovalStatus: 'Approved',
          bookingApprovedAt: prev.lead.bookingApprovedAt || entry.lead.bookingApprovedAt || entry.approvedAt,
          bookingApprovedBy: entry.lead.bookingApprovedBy || prev.lead.bookingApprovedBy || 'Sandeep Sharma',
          bookingSubmittedAt: prev.lead.bookingSubmittedAt || entry.lead.bookingSubmittedAt || entry.submittedAt,
          bookedAt: prev.lead.bookedAt || entry.lead.bookedAt || entry.submittedAt,
        },
      };
    }
  }

  for (const lead of leadsForCancellationCheck || []) {
    if (!lead || !lead.id) continue;
    const key = String(lead.id).trim();
    const existingEntry = next[key];
    if (!existingEntry) continue;
    if (isLeadDeleted(lead)) {
      delete next[key];
      continue;
    }
    if (isCancelledOrRejectedBookingLead(lead)) {
      const cancelledMs = Math.max(parseMs((lead as any).cancelledAt), parseMs((lead as any).updatedAt));
      const approvedMs = parseMs(existingEntry.approvedAt);
      if (cancelledMs === 0 || cancelledMs >= approvedMs) {
        delete next[key];
      }
    }
  }

  return next;
}

/**
 * Guarantees that every permanently stored accepted booking remains present and Approved
 * inside any hydrated/synced `leads` list (even if a stale cloud snapshot omits or regresses it).
 */
export function rehydrateAcceptedBookingsIntoLeads(
  leads: Lead[],
  ledger: Record<string, AcceptedBookingLedgerEntry>
): { leads: Lead[]; restoredCount: number } {
  const entries = Object.values(ledger || {});
  if (entries.length === 0) return { leads: leads || [], restoredCount: 0 };

  const working = [...(leads || [])];
  const indexById = new Map<string, number>();
  working.forEach((l, idx) => {
    if (l?.id) indexById.set(l.id, idx);
  });

  let restoredCount = 0;

  for (const entry of entries) {
    if (!entry?.leadId || !entry.lead || isLeadDeleted(entry.lead)) continue;
    const idx = indexById.get(entry.leadId);
    if (idx === undefined) {
      working.unshift(entry.lead);
      indexById.set(entry.leadId, 0);
      restoredCount++;
      continue;
    }

    const current = working[idx];
    if (!current || isLeadDeleted(current)) continue;

    // Respect explicit cancellation/rejection recorded strictly at or after approval
    if (isCancelledOrRejectedBookingLead(current)) {
      const cancelledMs = Math.max(parseMs((current as any).cancelledAt), parseMs((current as any).updatedAt));
      const approvedMs = parseMs(entry.approvedAt);
      if (cancelledMs === 0 || cancelledMs >= approvedMs) {
        continue;
      }
    }

    // Check if current lead regressed (lost its Approved booking fields, approval timestamp, or confirmed stage)
    const currentStageLower = String(current.bookingConfirmationStage || '').toLowerCase().trim();
    const currentStatusLower = String(current.bookingStatus || '').toLowerCase().trim();
    const hasStalePendingStage =
      currentStageLower === 'tentative' ||
      currentStageLower === 'pending' ||
      currentStageLower === 'pending admin approval' ||
      currentStatusLower.includes('pending') ||
      currentStatusLower.includes('tentative');

    if (!isAcceptedBookingLead(current) || !current.bookingApprovedAt || hasStalePendingStage) {
      const mergedUpdatedMs = Math.max(parseMs((current as any).updatedAt), parseMs(entry.updatedAt));
      const resolvedConfirmationStage = hasStalePendingStage
        ? (entry.lead.bookingConfirmationStage || 'Confirmed')
        : (current.bookingConfirmationStage || entry.lead.bookingConfirmationStage);
      const resolvedBookingStatus =
        currentStatusLower.includes('pending') || currentStatusLower.includes('tentative')
          ? (entry.lead.bookingStatus || 'Conducted')
          : (current.bookingStatus || entry.lead.bookingStatus);

      working[idx] = {
        ...entry.lead,
        ...current,
        status: entry.lead.status || 'Booked',
        stage: hasStalePendingStage ? (entry.lead.stage || 'Booked') : ((entry.lead as any).stage || 'Booked'),
        bookingCustomerName: current.bookingCustomerName || entry.lead.bookingCustomerName,
        bookingCustomerPhone: current.bookingCustomerPhone || entry.lead.bookingCustomerPhone,
        bookingProjectName: (current as any).bookingProjectName || (entry.lead as any).bookingProjectName,
        projectInterested: current.projectInterested || entry.lead.projectInterested,
        bookingUnitNo: (current as any).bookingUnitNo || (entry.lead as any).bookingUnitNo,
        unitNumber: current.unitNumber || entry.lead.unitNumber,
        bookingAgreementValue: current.bookingAgreementValue || entry.lead.bookingAgreementValue,
        agreementValue: (current as any).agreementValue || (entry.lead as any).agreementValue,
        bookingValue: current.bookingValue || entry.lead.bookingValue,
        bookingConfirmationStage: resolvedConfirmationStage,
        bookingStage: (current as any).bookingStage || (entry.lead as any).bookingStage,
        bookingStatus: resolvedBookingStatus,
        bookingApprovalStatus: 'Approved',
        bookingApprovedAt: entry.lead.bookingApprovedAt || entry.approvedAt,
        bookingApprovedBy: entry.lead.bookingApprovedBy || 'Sandeep Sharma',
        bookingSubmittedAt: current.bookingSubmittedAt || entry.lead.bookingSubmittedAt || entry.submittedAt,
        bookingApprovalRequestedAt: current.bookingApprovalRequestedAt || entry.lead.bookingApprovalRequestedAt || entry.submittedAt,
        bookedAt: current.bookedAt || entry.lead.bookedAt || entry.submittedAt,
        _cleanSlateVersion: '20261127_v8',
        updatedAt: mergedUpdatedMs > 0 ? new Date(mergedUpdatedMs).toISOString() : entry.updatedAt,
      } as Lead;
      restoredCount++;
    }
  }

  return { leads: working, restoredCount };
}
