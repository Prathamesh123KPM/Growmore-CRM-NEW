import { Lead, Staff } from '../types';
import {
  isBookingConfirmed,
  isBookingPendingApproval,
} from '../leadRouting';
import {
  resolveBookingSubmittedAt,
  resolveBookingApprovedAt,
} from './bookingDatesUtils';
import { resolveOfficialAgreementValue } from './bookingAgreementUtils';
import { formatINR } from './formatUtils';
import { isLeadDeleted } from './deletedRecords';
import {
  canUserAccessBookingRecord,
  canUserViewAllBranchBookings,
  isBookingAccountantUser,
  isBookingAdminUser,
  isBookingBranchHeadUser,
  resolveBookingRecordBranchAndOwners,
} from './bookingAccessUtils';

export type BookingApprovalNotificationStatus =
  | 'Pending Approval'
  | 'Approved'
  | 'Rejected'
  | 'Cancelled';

export interface BookingApprovalNotification {
  id: string;
  leadId: string;
  displayId?: string;
  customerName: string;
  projectName: string;
  agreementValue: string;
  agreementValueNumeric: number;
  requestedBy: string;
  requestedById?: string;
  branch: string;
  bookingConfirmationStage?: string;
  status: BookingApprovalNotificationStatus;
  submittedAt: string;
  resolvedAt?: string;
  resolvedBy?: string;
  read: boolean;
  readAt?: string;
  dismissed: boolean;
  dismissedAt?: string;
  createdAt: string;
  updatedAt: string;
}

export const BOOKING_NOTIFICATIONS_STORAGE_KEY =
  'boss_crm_booking_approval_notifications_v1';
export const BOOKING_NOTIFICATIONS_UPDATED_EVENT =
  'growmore_booking_notifications_updated';

function parseMs(raw?: string | null): number {
  if (!raw) return 0;
  const ms = Date.parse(String(raw));
  return Number.isFinite(ms) ? ms : 0;
}

function cleanLower(val?: string | null): string {
  return String(val || '').trim().toLowerCase();
}

export function isResolvedBookingNotificationStatus(
  status?: BookingApprovalNotificationStatus | string | null
): boolean {
  const s = cleanLower(status);
  return s === 'approved' || s === 'rejected' || s === 'cancelled';
}

export function resolveLeadBookingNotificationStatus(
  lead: Partial<Lead> | null | undefined
): BookingApprovalNotificationStatus | null {
  if (!lead) return null;
  const appSt = cleanLower(lead.bookingApprovalStatus);
  const st = cleanLower(lead.status);

  if (appSt === 'cancelled' || st === 'booking cancelled') return 'Cancelled';
  if (appSt === 'rejected') return 'Rejected';
  if (appSt === 'approved' || appSt === 'confirmed' || st === 'booking approved') {
    return 'Approved';
  }
  if (appSt === 'pending approval' || appSt === 'pending' || st === 'booking pending approval') {
    return 'Pending Approval';
  }
  if (isBookingPendingApproval(lead as Lead)) return 'Pending Approval';
  if (isBookingConfirmed(lead as Lead)) return 'Approved';
  return null;
}

export function makeBookingNotificationId(leadId: string): string {
  return `booking_notif_${String(leadId).trim()}`;
}

export function buildBookingApprovalNotificationFromLead(
  lead: Partial<Lead> | null | undefined,
  existing?: BookingApprovalNotification | null,
  nowIso: string = new Date().toISOString()
): BookingApprovalNotification | null {
  if (!lead || !lead.id || isLeadDeleted(lead)) return null;
  const leadId = String(lead.id).trim();
  if (!leadId) return null;

  const incomingStatus = resolveLeadBookingNotificationStatus(lead);
  if (!incomingStatus) return existing || null;

  const submittedAt =
    resolveBookingSubmittedAt(lead as Lead) ||
    existing?.submittedAt ||
    nowIso;

  let resolvedStatus: BookingApprovalNotificationStatus = incomingStatus;
  let resolvedAt: string | undefined =
    incomingStatus === 'Pending Approval'
      ? undefined
      : resolveBookingApprovedAt(lead as Lead) ||
        String((lead as any).cancelledAt || '').trim() ||
        String((lead as any).rejectedAt || '').trim() ||
        existing?.resolvedAt ||
        nowIso;
  let resolvedBy: string | undefined =
    incomingStatus === 'Pending Approval'
      ? undefined
      : String(
          lead.bookingApprovedBy ||
            (lead as any).cancelledBy ||
            (lead as any).rejectedBy ||
            existing?.resolvedBy ||
            'Admin'
        ).trim();

  // Monotonic progression: do not let a stale Pending Approval lead snapshot
  // regress an already Approved / Rejected / Cancelled notification unless re-submitted later.
  const submittedMs = parseMs(submittedAt);
  const existingResolvedMs = parseMs(existing?.resolvedAt || existing?.updatedAt);
  const isResubmittedAfterResolve =
    Boolean(existing) &&
    isResolvedBookingNotificationStatus(existing?.status) &&
    incomingStatus === 'Pending Approval' &&
    submittedMs > existingResolvedMs + 1000 &&
    existingResolvedMs > 0;

  if (
    existing &&
    isResolvedBookingNotificationStatus(existing.status) &&
    incomingStatus === 'Pending Approval' &&
    !isResubmittedAfterResolve
  ) {
    resolvedStatus = existing.status;
    resolvedAt = existing.resolvedAt || existing.updatedAt;
    resolvedBy = existing.resolvedBy || 'Admin';
  }

  const officialAgVal = resolveOfficialAgreementValue(lead as Lead);
  const agreementValueNumeric =
    officialAgVal > 0 ? officialAgVal : existing?.agreementValueNumeric || 0;
  const agreementValue =
    agreementValueNumeric > 0
      ? formatINR(agreementValueNumeric)
      : String(lead.bookingAgreementValue || lead.bookingValue || existing?.agreementValue || '—');

  const statusChanged = existing ? existing.status !== resolvedStatus : false;
  const dismissedForCycle =
    resolvedStatus === 'Pending Approval'
      ? false
      : isResubmittedAfterResolve
      ? false
      : statusChanged
      ? false
      : Boolean(existing?.dismissed);

  const dismissedAt = dismissedForCycle ? existing?.dismissedAt : undefined;

  const readForCycle = isResubmittedAfterResolve
    ? false
    : !existing && isResolvedBookingNotificationStatus(resolvedStatus)
    ? true
    : statusChanged && isResolvedBookingNotificationStatus(resolvedStatus)
    ? Boolean(existing?.read)
    : Boolean(existing?.read);

  const readAt = readForCycle ? existing?.readAt : undefined;

  const branch =
    resolveBookingRecordBranchAndOwners(lead).branch ||
    String(lead.branch || existing?.branch || 'Head Office').trim() ||
    'Head Office';

  return {
    id: makeBookingNotificationId(leadId),
    leadId,
    displayId: (lead as any).displayId || existing?.displayId,
    customerName:
      String(lead.bookingCustomerName || lead.name || existing?.customerName || 'Unnamed Client').trim(),
    projectName:
      String(
        (lead as any).bookingProjectName ||
          lead.projectInterested ||
          (lead as any).project ||
          existing?.projectName ||
          'Growmore Property'
      ).trim(),
    agreementValue,
    agreementValueNumeric,
    requestedBy:
      String(
        lead.bookingApprovalRequestedBy ||
          lead.assignedTo ||
          existing?.requestedBy ||
          'Sales Executive'
      ).trim(),
    requestedById:
      String(
        (lead as any).bookingApprovalRequestedById ||
          lead.assignedStaffId ||
          existing?.requestedById ||
          ''
      ).trim() || undefined,
    branch,
    bookingConfirmationStage:
      String(lead.bookingConfirmationStage || lead.bookingStage || existing?.bookingConfirmationStage || '').trim() ||
      undefined,
    status: resolvedStatus,
    submittedAt,
    ...(resolvedAt ? { resolvedAt } : {}),
    ...(resolvedBy ? { resolvedBy } : {}),
    read: readForCycle,
    ...(readAt ? { readAt } : {}),
    dismissed: dismissedForCycle,
    ...(dismissedAt ? { dismissedAt } : {}),
    createdAt: existing?.createdAt || submittedAt || nowIso,
    updatedAt:
      statusChanged || !existing
        ? nowIso
        : existing.updatedAt || nowIso,
  };
}

export function sortBookingApprovalNotifications(
  list: BookingApprovalNotification[]
): BookingApprovalNotification[] {
  return [...list].sort((a, b) => {
    const aPending = a.status === 'Pending Approval' ? 1 : 0;
    const bPending = b.status === 'Pending Approval' ? 1 : 0;
    if (aPending !== bPending) return bPending - aPending;
    const aMs = Math.max(parseMs(a.submittedAt), parseMs(a.updatedAt), parseMs(a.createdAt));
    const bMs = Math.max(parseMs(b.submittedAt), parseMs(b.updatedAt), parseMs(b.createdAt));
    if (aMs !== bMs) return bMs - aMs;
    return String(a.id).localeCompare(String(b.id));
  });
}

export function sanitizeBookingNotification(raw: any): BookingApprovalNotification | null {
  if (!raw || typeof raw !== 'object') return null;
  const leadId = String(raw.leadId || String(raw.id || '').replace(/^booking_notif_/, '')).trim();
  if (!leadId) return null;
  const stRaw = cleanLower(raw.status);
  const status: BookingApprovalNotificationStatus =
    stRaw === 'approved' || stRaw === 'confirmed'
      ? 'Approved'
      : stRaw === 'rejected'
      ? 'Rejected'
      : stRaw === 'cancelled'
      ? 'Cancelled'
      : 'Pending Approval';

  const nowIso = new Date().toISOString();
  const submittedAt = String(raw.submittedAt || raw.createdAt || nowIso);
  const dismissed =
    status === 'Pending Approval' ? false : Boolean(raw.dismissed);

  return {
    id: makeBookingNotificationId(leadId),
    leadId,
    ...(raw.displayId ? { displayId: String(raw.displayId) } : {}),
    customerName: String(raw.customerName || 'Unnamed Client').trim(),
    projectName: String(raw.projectName || 'Growmore Property').trim(),
    agreementValue: String(raw.agreementValue || '—'),
    agreementValueNumeric: Number(raw.agreementValueNumeric) || 0,
    requestedBy: String(raw.requestedBy || 'Sales Executive').trim(),
    ...(raw.requestedById ? { requestedById: String(raw.requestedById) } : {}),
    branch: String(raw.branch || 'Head Office').trim(),
    ...(raw.bookingConfirmationStage ? { bookingConfirmationStage: String(raw.bookingConfirmationStage) } : {}),
    status,
    submittedAt,
    ...(raw.resolvedAt ? { resolvedAt: String(raw.resolvedAt) } : {}),
    ...(raw.resolvedBy ? { resolvedBy: String(raw.resolvedBy) } : {}),
    read: Boolean(raw.read),
    ...(raw.readAt ? { readAt: String(raw.readAt) } : {}),
    dismissed,
    ...(dismissed && raw.dismissedAt ? { dismissedAt: String(raw.dismissedAt) } : {}),
    createdAt: String(raw.createdAt || submittedAt),
    updatedAt: String(raw.updatedAt || submittedAt),
  };
}

export function mergeBookingApprovalNotifications(
  existingList: BookingApprovalNotification[],
  incomingList: BookingApprovalNotification[]
): BookingApprovalNotification[] {
  const byLeadId = new Map<string, BookingApprovalNotification>();

  for (const raw of existingList || []) {
    const clean = sanitizeBookingNotification(raw);
    if (clean) byLeadId.set(clean.leadId, clean);
  }

  for (const raw of incomingList || []) {
    const incoming = sanitizeBookingNotification(raw);
    if (!incoming) continue;
    const prev = byLeadId.get(incoming.leadId);
    if (!prev) {
      byLeadId.set(incoming.leadId, incoming);
      continue;
    }

    const prevResolved = isResolvedBookingNotificationStatus(prev.status);
    const incResolved = isResolvedBookingNotificationStatus(incoming.status);
    const incSubmittedMs = parseMs(incoming.submittedAt);
    const prevResolvedMs = parseMs(prev.resolvedAt || prev.updatedAt);
    const incIsNewerSubmission =
      prevResolved && !incResolved && incSubmittedMs > prevResolvedMs + 1000 && prevResolvedMs > 0;

    let winner = incoming;
    if (prevResolved && !incResolved && !incIsNewerSubmission) {
      // Never regress a resolved booking notification back to Pending Approval
      winner = {
        ...incoming,
        status: prev.status,
        resolvedAt: prev.resolvedAt,
        resolvedBy: prev.resolvedBy,
      };
    } else if (!prevResolved && incResolved) {
      // Incoming resolved Pending -> Approved/Rejected/Cancelled
      winner = {
        ...incoming,
        dismissed: Boolean(incoming.dismissed),
        dismissedAt: incoming.dismissed ? incoming.dismissedAt : undefined,
      };
    } else if (parseMs(prev.updatedAt) > parseMs(incoming.updatedAt)) {
      winner = {
        ...prev,
        // Always retain resolved status or read/dismiss progress if present on either side
        read: prev.read || incoming.read,
        readAt: prev.readAt || incoming.readAt,
        dismissed: winnerStatusAllowsDismiss(prev.status) ? prev.dismissed || incoming.dismissed : false,
        dismissedAt: prev.dismissedAt || incoming.dismissedAt,
      };
    }

    if (!incIsNewerSubmission) {
      const bothSameResolution =
        isResolvedBookingNotificationStatus(winner.status) &&
        isResolvedBookingNotificationStatus(prev.status) &&
        winner.status === prev.status;
      winner = {
        ...winner,
        read: prev.read || incoming.read,
        readAt: prev.readAt || incoming.readAt,
        dismissed:
          winner.status === 'Pending Approval'
            ? false
            : bothSameResolution
            ? prev.dismissed || incoming.dismissed
            : Boolean(incoming.dismissed),
        dismissedAt:
          winner.status === 'Pending Approval'
            ? undefined
            : bothSameResolution
            ? prev.dismissedAt || incoming.dismissedAt
            : incoming.dismissedAt,
      };
    }

    byLeadId.set(winner.leadId, winner);
  }

  return sortBookingApprovalNotifications(Array.from(byLeadId.values()));
}

function winnerStatusAllowsDismiss(status: BookingApprovalNotificationStatus): boolean {
  return status !== 'Pending Approval';
}

/**
 * Reconciles lead records with persisted booking approval notifications.
 * IMPORTANT: Existing persisted notifications are NEVER automatically removed if a partial/stale
 * lead sync omits booking fields. Only explicit lead deletion removes them from active sync;
 * handled notifications remain until explicitly dismissed by the user.
 */
export function reconcileBookingApprovalNotifications(
  existingNotifications: BookingApprovalNotification[],
  leads: Partial<Lead>[],
  nowIso: string = new Date().toISOString()
): { notifications: BookingApprovalNotification[]; changed: boolean } {
  const existingMap = new Map<string, BookingApprovalNotification>();
  for (const raw of existingNotifications || []) {
    const clean = sanitizeBookingNotification(raw);
    if (clean) existingMap.set(clean.leadId, clean);
  }

  const nextMap = new Map<string, BookingApprovalNotification>(existingMap);

  for (const lead of leads || []) {
    if (!lead || !lead.id) continue;
    const leadId = String(lead.id).trim();
    if (!leadId) continue;

    if (isLeadDeleted(lead)) {
      nextMap.delete(leadId);
      continue;
    }

    const status = resolveLeadBookingNotificationStatus(lead);
    if (!status) {
      // Preserve existing persisted notification even if a stale/incomplete lead object arrives
      continue;
    }

    const prev = existingMap.get(leadId) || null;
    const built = buildBookingApprovalNotificationFromLead(lead, prev, nowIso);
    if (built) {
      nextMap.set(leadId, built);
    }
  }

  const merged = sortBookingApprovalNotifications(Array.from(nextMap.values()));
  const changed = JSON.stringify(merged) !== JSON.stringify(sortBookingApprovalNotifications(Array.from(existingMap.values())));
  return { notifications: merged, changed };
}

export function markBookingNotificationsRead(
  notifications: BookingApprovalNotification[],
  ids: string[] | 'all',
  nowIso: string = new Date().toISOString()
): BookingApprovalNotification[] {
  const idSet = ids === 'all' ? null : new Set(ids.map(id => String(id).trim()));
  return notifications.map(item => {
    if (idSet && !idSet.has(item.id) && !idSet.has(item.leadId)) return item;
    if (item.read) return item;
    return {
      ...item,
      read: true,
      readAt: item.readAt || nowIso,
      updatedAt: nowIso,
    };
  });
}

export function dismissBookingNotifications(
  notifications: BookingApprovalNotification[],
  ids: string[] | 'handled',
  nowIso: string = new Date().toISOString()
): BookingApprovalNotification[] {
  const idSet = ids === 'handled' ? null : new Set(ids.map(id => String(id).trim()));
  return notifications.map(item => {
    // Pending Approval notifications cannot be silently dismissed without handling
    if (item.status === 'Pending Approval') return item;
    if (idSet && !idSet.has(item.id) && !idSet.has(item.leadId)) return item;
    if (item.dismissed) return item;
    return {
      ...item,
      read: true,
      readAt: item.readAt || nowIso,
      dismissed: true,
      dismissedAt: nowIso,
      updatedAt: nowIso,
    };
  });
}

export function scopeBookingNotificationsForUser(
  notifications: BookingApprovalNotification[],
  user: Partial<Staff> | any | null | undefined,
  staffList: Partial<Staff>[] = []
): BookingApprovalNotification[] {
  if (!Array.isArray(notifications) || !user) return [];
  if (isBookingAccountantUser(user)) return [];
  if (isBookingAdminUser(user) || canUserViewAllBranchBookings(user)) {
    return sortBookingApprovalNotifications(notifications);
  }
  if (isBookingBranchHeadUser(user)) {
    return sortBookingApprovalNotifications(
      notifications.filter(n =>
        canUserAccessBookingRecord(
          user,
          {
            id: n.leadId,
            branch: n.branch,
            assignedStaffId: n.requestedById,
            assignedTo: n.requestedBy,
            projectInterested: n.projectName,
          },
          staffList
        )
      )
    );
  }
  const userId = cleanLower(user.id);
  const userName = cleanLower(user.name);
  return sortBookingApprovalNotifications(
    notifications.filter(n => {
      const reqId = cleanLower(n.requestedById);
      const reqName = cleanLower(n.requestedBy);
      return Boolean((userId && reqId === userId) || (userName && reqName === userName));
    })
  );
}
