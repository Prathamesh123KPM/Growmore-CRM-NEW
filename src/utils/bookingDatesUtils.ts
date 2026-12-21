import { Lead } from '../types';

function nonEmptyString(val: unknown): string | undefined {
  if (typeof val !== 'string') return undefined;
  const trimmed = val.trim();
  return trimmed.length > 0 ? trimmed : undefined;
}

/**
 * Resolves the canonical Booking Submitted Date & Time (ISO string or stored timestamp)
 * from a lead or booking record.
 */
export function resolveBookingSubmittedAt(
  lead?: Partial<Lead> | { bookingSubmittedAt?: string; bookingApprovalRequestedAt?: string; bookedAt?: string; createdDate?: string } | null
): string | undefined {
  if (!lead) return undefined;
  return (
    nonEmptyString((lead as any).bookingSubmittedAt) ||
    nonEmptyString((lead as any).bookingApprovalRequestedAt) ||
    nonEmptyString((lead as any).bookedAt)
  );
}

/**
 * Resolves the Booking Approved Date & Time only when the booking is not currently
 * pending approval or rejected.
 */
export function resolveBookingApprovedAt(
  lead?: Partial<Lead> | { bookingApprovedAt?: string; bookingApprovalStatus?: string } | null
): string | undefined {
  if (!lead) return undefined;
  const statusLower = String((lead as any).bookingApprovalStatus || '').toLowerCase().trim();
  if (statusLower === 'pending approval' || statusLower === 'pending' || statusLower === 'rejected') {
    return undefined;
  }
  return nonEmptyString((lead as any).bookingApprovedAt);
}

/**
 * Builds consistent metadata when an employee marks a lead as Booking Done / submits a booking.
 * Preserves any existing original submission timestamp permanently and records nowIso only if unset.
 */
export function buildBookingSubmissionMetadata(params: {
  existingLead?: Partial<Lead> | null;
  submittedBy?: string;
  nowIso?: string;
}) {
  const nowIso = params.nowIso || new Date().toISOString();
  const existing = params.existingLead;
  const originalSubmittedAt = resolveBookingSubmittedAt(existing) || nowIso;
  const requester =
    nonEmptyString(existing?.bookingApprovalRequestedBy) ||
    nonEmptyString(params.submittedBy) ||
    nonEmptyString(existing?.assignedTo) ||
    'Staff';

  return {
    bookingSubmittedAt: originalSubmittedAt,
    bookingApprovalRequestedAt: nonEmptyString(existing?.bookingApprovalRequestedAt) || originalSubmittedAt,
    bookingApprovalRequestedBy: requester,
    bookedAt: nonEmptyString(existing?.bookedAt) || originalSubmittedAt,
    bookingApprovalStatus: 'Pending Approval' as const,
    bookingApprovedAt: undefined,
    bookingApprovedBy: undefined,
  };
}

/**
 * Builds consistent metadata when an admin approves a booking.
 * Never overwrites the original bookingSubmittedAt, bookingApprovalRequestedAt, or bookedAt;
 * preserves both original submission timestamp and approval timestamp permanently.
 */
export function buildBookingApprovalMetadata(params: {
  existingLead?: Partial<Lead> | null;
  approvedBy?: string;
  nowIso?: string;
}) {
  const nowIso = params.nowIso || new Date().toISOString();
  const existing = params.existingLead;
  const submittedAt = resolveBookingSubmittedAt(existing) || nowIso;
  const existingApprovalStatus = String(existing?.bookingApprovalStatus || '').toLowerCase().trim();
  const existingApprovedAt =
    existingApprovalStatus === 'approved' ? nonEmptyString(existing?.bookingApprovedAt) : undefined;
  const existingApprovedBy =
    existingApprovalStatus === 'approved' ? nonEmptyString(existing?.bookingApprovedBy) : undefined;

  const existingStageLower = String(existing?.bookingConfirmationStage || existing?.bookingOfferCategory || '').trim().toLowerCase();
  const preservedConfirmationStage =
    existingStageLower === 'growmore offer'
      ? 'Growmore Offer'
      : existingStageLower === 'developer offer'
      ? 'Developer Offer'
      : ('Confirmed' as const);

  return {
    bookingApprovalStatus: 'Approved' as const,
    bookingConfirmationStage: preservedConfirmationStage,
    ...(existing?.bookingOfferCategory ? { bookingOfferCategory: existing.bookingOfferCategory } : {}),
    bookingStatus: existing?.bookingOfferCategory || 'Conducted',
    bookingSubmittedAt: submittedAt,
    bookingApprovalRequestedAt: nonEmptyString(existing?.bookingApprovalRequestedAt) || submittedAt,
    bookedAt: nonEmptyString(existing?.bookedAt) || submittedAt,
    bookingApprovedAt: existingApprovedAt || nowIso,
    bookingApprovedBy: existingApprovedBy || nonEmptyString(params.approvedBy) || 'Sandeep Sharma',
  };
}

/**
 * Guards merged lead updates so once Booking Submitted Date or Booking Approved Date
 * are recorded on an active booking, subsequent edits, approvals, or sync merges never overwrite them.
 */
export function preservePermanentBookingTimestamps(
  existingLead: Partial<Lead> | null | undefined,
  incomingLead: Lead
): Lead {
  if (!existingLead) return incomingLead;

  const incomingStatus = String(incomingLead.status || '').toLowerCase().trim();
  const incomingApproval = String(incomingLead.bookingApprovalStatus || '').toLowerCase().trim();
  const isUnbookedReset =
    incomingLead.bookingSubmittedAt === undefined &&
    incomingLead.bookingApprovalRequestedAt === undefined &&
    incomingLead.bookedAt === undefined &&
    !incomingApproval &&
    !['booked', 'booking', 'booking done', 'bookings done', 'deal closed', 'won', 'booking cancelled'].includes(incomingStatus);

  if (isUnbookedReset) {
    return incomingLead;
  }

  const preservedSubmittedAt =
    nonEmptyString(existingLead.bookingSubmittedAt) ||
    nonEmptyString(existingLead.bookingApprovalRequestedAt) ||
    nonEmptyString(existingLead.bookedAt) ||
    resolveBookingSubmittedAt(incomingLead);

  const preservedRequestedAt =
    nonEmptyString(existingLead.bookingApprovalRequestedAt) ||
    preservedSubmittedAt;

  const preservedBookedAt =
    nonEmptyString(existingLead.bookedAt) ||
    preservedSubmittedAt;

  const shouldPreserveApproved =
    incomingApproval === 'approved' ||
    (String(existingLead.bookingApprovalStatus || '').toLowerCase().trim() === 'approved' &&
      incomingApproval !== 'pending approval' &&
      incomingApproval !== 'rejected' &&
      incomingApproval !== 'cancelled');

  const preservedApprovedAt = shouldPreserveApproved
    ? (nonEmptyString(existingLead.bookingApprovedAt) || nonEmptyString(incomingLead.bookingApprovedAt))
    : incomingLead.bookingApprovedAt;

  const preservedApprovedBy = shouldPreserveApproved
    ? (nonEmptyString(existingLead.bookingApprovedBy) || nonEmptyString(incomingLead.bookingApprovedBy))
    : incomingLead.bookingApprovedBy;

  return {
    ...incomingLead,
    ...(preservedSubmittedAt ? { bookingSubmittedAt: preservedSubmittedAt } : {}),
    ...(preservedRequestedAt ? { bookingApprovalRequestedAt: preservedRequestedAt } : {}),
    ...(preservedBookedAt ? { bookedAt: preservedBookedAt } : {}),
    ...(preservedApprovedAt !== undefined ? { bookingApprovedAt: preservedApprovedAt } : {}),
    ...(preservedApprovedBy !== undefined ? { bookingApprovedBy: preservedApprovedBy } : {}),
  };
}

export interface BookingTimelineSummary {
  submittedAt?: string;
  approvedAt?: string;
  turnaroundLabel: string;
  isDelayedAdminSide: boolean;
  responsibility: 'Approved' | 'Admin Pending' | 'Admin Delayed' | 'Rejected' | 'Cancelled';
}

function formatDurationMs(diffMs: number): string {
  const safeMs = Math.max(0, diffMs);
  const totalMinutes = Math.round(safeMs / 60000);
  if (totalMinutes < 60) return `${totalMinutes}m`;
  const totalHours = Math.floor(totalMinutes / 60);
  const mins = totalMinutes % 60;
  if (totalHours < 24) {
    return mins > 0 ? `${totalHours}h ${mins}m` : `${totalHours}h`;
  }
  const days = Math.floor(totalHours / 24);
  const remHours = totalHours % 24;
  return remHours > 0 ? `${days}d ${remHours}h` : `${days}d`;
}

/**
 * Computes Booking Submitted Date, Booking Approved Date, and turnaround accountability
 * so delayed admin approvals can be distinguished from on-time employee submissions.
 */
export function getBookingTimelineSummary(
  lead?: Partial<Lead> | null,
  referenceNowMs: number = Date.now(),
  delayThresholdHours: number = 24
): BookingTimelineSummary {
  const submittedAt = resolveBookingSubmittedAt(lead);
  const approvedAt = resolveBookingApprovedAt(lead);
  const statusLower = String((lead as any)?.bookingApprovalStatus || '').toLowerCase().trim();
  const leadStLower = String((lead as any)?.status || '').toLowerCase().trim();

  if (statusLower === 'cancelled' || leadStLower === 'booking cancelled') {
    return {
      submittedAt,
      approvedAt: undefined,
      turnaroundLabel: 'Cancelled',
      isDelayedAdminSide: false,
      responsibility: 'Cancelled',
    };
  }

  if (statusLower === 'rejected') {
    return {
      submittedAt,
      approvedAt: undefined,
      turnaroundLabel: 'Rejected by Admin',
      isDelayedAdminSide: false,
      responsibility: 'Rejected',
    };
  }

  const submittedMs = submittedAt ? new Date(submittedAt).getTime() : NaN;
  const approvedMs = approvedAt ? new Date(approvedAt).getTime() : NaN;
  const thresholdMs = delayThresholdHours * 60 * 60 * 1000;

  if (approvedAt) {
    if (!Number.isNaN(submittedMs) && !Number.isNaN(approvedMs)) {
      const diffMs = Math.max(0, approvedMs - submittedMs);
      const isDelayed = diffMs > thresholdMs;
      return {
        submittedAt,
        approvedAt,
        turnaroundLabel: `Approved in ${formatDurationMs(diffMs)}${isDelayed ? ' (Admin Delay)' : ''}`,
        isDelayedAdminSide: isDelayed,
        responsibility: isDelayed ? 'Admin Delayed' : 'Approved',
      };
    }
    return {
      submittedAt,
      approvedAt,
      turnaroundLabel: 'Approved',
      isDelayedAdminSide: false,
      responsibility: 'Approved',
    };
  }

  if (!Number.isNaN(submittedMs)) {
    const waitingMs = Math.max(0, referenceNowMs - submittedMs);
    const isDelayed = waitingMs > thresholdMs;
    return {
      submittedAt,
      approvedAt: undefined,
      turnaroundLabel: isDelayed
        ? `Admin Pending ${formatDurationMs(waitingMs)} (Delayed)`
        : `Pending Admin (${formatDurationMs(waitingMs)})`,
      isDelayedAdminSide: isDelayed,
      responsibility: isDelayed ? 'Admin Delayed' : 'Admin Pending',
    };
  }

  return {
    submittedAt,
    approvedAt: undefined,
    turnaroundLabel: 'Pending Admin Approval',
    isDelayedAdminSide: false,
    responsibility: 'Admin Pending',
  };
}

