import { Staff } from '../types';
import {
  CANONICAL_BOOKING_STAFF_DIRECTORY,
  getUserBookingBranch,
  isBookingAccountantUser,
  isBookingAdminUser,
  isBookingBranchHeadUser,
  normalizeBookingBranchName,
} from './bookingAccessUtils';

export interface NotificationLeadTarget {
  leadId?: string;
  assignedStaffId?: string;
  assignedTo?: string;
  salesExecutiveStaffId?: string;
  salesExecutiveName?: string;
  telecallerStaffId?: string;
  telecallerName?: string;
  user?: string;
  initiatedBy?: string;
  activityOwner?: string;
  conductedBy?: string;
  branch?: string;
  projectInterested?: string;
  projectName?: string;
  city?: string;
}

export interface LeadNotificationRecipientOptions {
  allowUnassignedForAdmin?: boolean;
  allowBookingApprovalForAdmin?: boolean;
  reminderContext?: NotificationLeadTarget | null;
}

function cleanLower(val?: string | number | null): string {
  return String(val ?? '').trim().toLowerCase();
}

function lookupDirectoryBranch(
  staffList: Partial<Staff>[] = [],
  idCandidate?: string | null,
  nameCandidate?: string | null
): string | null {
  const cleanId = cleanLower(idCandidate);
  const cleanName = cleanLower(nameCandidate);

  if (cleanId && cleanId !== 'unassigned') {
    const rtById = staffList.find(s => s && cleanLower(s.id) === cleanId);
    if (rtById) {
      const br = normalizeBookingBranchName((rtById as any).branch || rtById.location);
      if (br !== 'Unassigned' && br !== 'All' && br !== 'Head Office') return br;
    }
    const canonById = CANONICAL_BOOKING_STAFF_DIRECTORY.find(s => s.id.toLowerCase() === cleanId);
    if (canonById && canonById.branch !== 'Head Office') return canonById.branch;
  }

  if (cleanName && cleanName !== 'unassigned' && cleanName !== 'unassigned queue' && cleanName !== 'staff') {
    const rtByName = staffList.find(s => s && s.name && cleanLower(s.name) === cleanName);
    if (rtByName) {
      const br = normalizeBookingBranchName((rtByName as any).branch || rtByName.location);
      if (br !== 'Unassigned' && br !== 'All' && br !== 'Head Office') return br;
    }
    const canonByName = CANONICAL_BOOKING_STAFF_DIRECTORY.find(
      s => s.name.toLowerCase() === cleanName || (cleanName.length >= 4 && s.name.toLowerCase().includes(cleanName))
    );
    if (canonByName && canonByName.branch !== 'Head Office') return canonByName.branch;
  }

  return null;
}

/**
 * Extracts explicit owner IDs, owner names, branch, and unassigned status for a lead / reminder.
 */
export function resolveLeadNotificationOwnership(
  leadOrRecord: any,
  staffList: Partial<Staff>[] = [],
  reminderContext?: NotificationLeadTarget | null
): {
  ownerIds: string[];
  ownerNames: string[];
  leadBranch: string;
  isUnassigned: boolean;
} {
  const src = leadOrRecord || {};
  const ctx = reminderContext || {};

  const ownerIds = Array.from(
    new Set(
      [
        src.assignedStaffId,
        src.salesExecutiveStaffId,
        src.telecallerStaffId,
        ctx.assignedStaffId,
        ctx.salesExecutiveStaffId,
        ctx.telecallerStaffId,
      ]
        .map(v => String(v ?? '').trim())
        .filter(v => v && cleanLower(v) !== 'unassigned' && cleanLower(v) !== 'unassigned queue')
    )
  );

  const ownerNames = Array.from(
    new Set(
      [
        src.assignedTo,
        src.salesExecutiveName,
        src.telecallerName,
        src.bookingApprovalRequestedBy,
        ctx.assignedTo,
        ctx.user,
        ctx.initiatedBy,
        ctx.activityOwner,
        ctx.conductedBy,
      ]
        .map(v => String(v ?? '').trim())
        .filter(v => v && cleanLower(v) !== 'unassigned' && cleanLower(v) !== 'unassigned queue' && cleanLower(v) !== 'staff')
    )
  );

  const isUnassigned = ownerIds.length === 0 && ownerNames.length === 0;

  let leadBranch = 'Unassigned';
  const staffChecks: Array<{ id?: string; name?: string }> = [
    { id: src.assignedStaffId, name: src.assignedTo },
    { id: src.salesExecutiveStaffId, name: src.salesExecutiveName },
    { id: src.telecallerStaffId, name: src.telecallerName },
    { id: ctx.assignedStaffId, name: ctx.assignedTo || ctx.user || ctx.activityOwner || ctx.conductedBy },
  ];

  for (const sc of staffChecks) {
    const resolved = lookupDirectoryBranch(staffList, sc.id, sc.name);
    if (resolved) {
      leadBranch = resolved;
      break;
    }
  }

  if (leadBranch === 'Unassigned') {
    const explicit = normalizeBookingBranchName(src.branch || ctx.branch);
    if (explicit !== 'Unassigned' && explicit !== 'All' && explicit !== 'Head Office') {
      leadBranch = explicit;
    }
  }

  if (leadBranch === 'Unassigned') {
    const hint = [
      src.projectInterested,
      src.project,
      src.projectName,
      src.city,
      src.campaign,
      ctx.projectName,
    ]
      .filter(Boolean)
      .join(' ')
      .toLowerCase();

    if (hint.includes('virar')) leadBranch = 'Virar';
    else if (hint.includes('palghar') || hint.includes('bafna') || hint.includes('skyrise')) leadBranch = 'Palghar';
    else if (hint.includes('saphale') || hint.includes('rajlaxmi')) leadBranch = 'Saphale';
    else if (hint.includes('boisar') || hint.includes('casa city') || hint.includes('fia')) leadBranch = 'Boisar';
  }

  return { ownerIds, ownerNames, leadBranch, isUnassigned };
}

export function doesUserMatchLeadOwner(
  user: Partial<Staff> | any | null | undefined,
  ownerIds: string[],
  ownerNames: string[]
): boolean {
  if (!user) return false;
  const userId = cleanLower(user.id);
  const userName = cleanLower(user.name);

  if (userId && ownerIds.some(id => id.toLowerCase() === userId)) {
    return true;
  }

  if (userName && ownerNames.some(n => {
    const lower = n.toLowerCase();
    return lower === userName || (userName.length >= 4 && lower.includes(userName));
  })) {
    return true;
  }

  return false;
}

/**
 * Determines whether a user is an authorized recipient for an individual lead's notification.
 * Rules:
 * - Unauthenticated or Accountant users do not receive individual sales lead notifications.
 * - Direct owner / assigned staff member / follow-up activity owner ALWAYS receives their notification.
 * - Branch Head receives notifications ONLY for leads belonging to their OWN assigned branch.
 * - Super Admin / Director receives notifications ONLY if directly assigned, or if allowUnassignedForAdmin
 *   is enabled for unassigned/SLA leads or allowBookingApprovalForAdmin for pending approvals.
 * - All other online staff members and Branch Heads of other branches are strictly blocked.
 */
export function isNotificationRecipientAuthorized(
  user: Partial<Staff> | any | null | undefined,
  leadOrRecord: any,
  staffList: Partial<Staff>[] = [],
  options: LeadNotificationRecipientOptions = {}
): boolean {
  if (!user || !leadOrRecord) return false;
  if (isBookingAccountantUser(user)) return false;

  const { ownerIds, ownerNames, leadBranch, isUnassigned } = resolveLeadNotificationOwnership(
    leadOrRecord,
    staffList,
    options.reminderContext
  );

  // 1. Direct owner / assigned staff member / activity owner
  if (doesUserMatchLeadOwner(user, ownerIds, ownerNames)) {
    return true;
  }

  // 2. Super Admin / Director oversight rules (unassigned SLA & admin approvals only unless directly owned)
  if (isBookingAdminUser(user)) {
    if (options.allowUnassignedForAdmin && isUnassigned) {
      return true;
    }
    const appSt = cleanLower(leadOrRecord.bookingApprovalStatus);
    if (options.allowBookingApprovalForAdmin && appSt === 'pending approval') {
      return true;
    }
    return false;
  }

  // 3. Authorized Branch Head for the lead's own branch ONLY
  if (isBookingBranchHeadUser(user)) {
    const userBranch = getUserBookingBranch(user, staffList);
    if (!userBranch || userBranch === 'Unassigned' || userBranch === 'Head Office' || userBranch === 'All') {
      return false;
    }
    return Boolean(
      leadBranch &&
      leadBranch !== 'Unassigned' &&
      leadBranch !== 'Head Office' &&
      leadBranch.toLowerCase() === userBranch.toLowerCase()
    );
  }

  // 4. All other employees / non-owners are NOT associated with this lead
  return false;
}

/**
 * Filters a list of leads down to those whose individual notifications may be delivered to `user`.
 */
export function filterLeadsForNotificationRecipient<T>(
  leads: T[],
  user: Partial<Staff> | any | null | undefined,
  staffList: Partial<Staff>[] = [],
  options: LeadNotificationRecipientOptions = {}
): T[] {
  if (!Array.isArray(leads) || leads.length === 0 || !user) return [];
  return leads.filter(lead => isNotificationRecipientAuthorized(user, lead, staffList, options));
}

/**
 * Filters an SSE real-time server event per connected user so individual lead notifications and updates
 * are never broadcast to all online staff members or unauthorized Branch Heads.
 */
export function filterSSEEventForRecipient(
  clientUser: Partial<Staff> | any | null | undefined,
  eventData: { type: string; [key: string]: any } | null | undefined,
  staffList: Partial<Staff>[] = []
): { type: string; [key: string]: any } | null {
  if (!clientUser || !eventData || !eventData.type) return null;

  if (eventData.type === 'CONNECTED') {
    return eventData;
  }

  if (
    eventData.type === 'CRM_TAGS_UPDATED' ||
    eventData.type === 'LEAD_SOURCES_UPDATED' ||
    eventData.type === 'UNQUALIFIED_REASONS_UPDATED' ||
    eventData.type === 'LOST_REASONS_UPDATED' ||
    eventData.type === 'CUSTOM_FIELDS_UPDATED' ||
    eventData.type === 'PIPELINE_STAGES_UPDATED'
  ) {
    return eventData;
  }

  if (
    eventData.type === 'BOOKING_NOTIFICATION_CREATED' ||
    eventData.type === 'BOOKING_NOTIFICATION_UPDATED' ||
    eventData.type === 'BOOKING_NOTIFICATIONS_SYNCED'
  ) {
    if (isBookingAccountantUser(clientUser)) return null;
    const rawItems = Array.isArray(eventData.notifications)
      ? eventData.notifications
      : eventData.notification
      ? [eventData.notification]
      : [];
    const scopedItems = rawItems.filter((n: any) =>
      n &&
      (isBookingAdminUser(clientUser) ||
        isNotificationRecipientAuthorized(
          clientUser,
          {
            id: n.leadId,
            branch: n.branch,
            assignedStaffId: n.requestedById,
            assignedTo: n.requestedBy,
            projectInterested: n.projectName,
            bookingApprovalStatus: n.status,
          },
          staffList,
          { allowUnassignedForAdmin: true, allowBookingApprovalForAdmin: true }
        ))
    );
    if (scopedItems.length === 0) return null;
    if (eventData.notification && !Array.isArray(eventData.notifications)) {
      return { ...eventData, notification: scopedItems[0] };
    }
    return { ...eventData, notifications: scopedItems };
  }

  if (eventData.type === 'LEADS_SYNCED') {
    if (isBookingAdminUser(clientUser)) {
      return eventData;
    }
    return null;
  }

  if (eventData.type === 'LEAD_DELETED') {
    if (eventData.lead) {
      const allowed =
        isBookingAdminUser(clientUser) ||
        isNotificationRecipientAuthorized(clientUser, eventData.lead, staffList, { allowUnassignedForAdmin: true });
      return allowed ? eventData : null;
    }
    return isBookingAdminUser(clientUser) ? eventData : null;
  }

  if (eventData.type === 'LEADS_BATCH_UPDATED' || eventData.type === 'SLA_LEADS_ASSIGNED') {
    const rawList = Array.isArray(eventData.leads) ? eventData.leads : [];
    const scoped = isBookingAdminUser(clientUser)
      ? rawList
      : filterLeadsForNotificationRecipient(rawList, clientUser, staffList, {
          allowUnassignedForAdmin: true,
          allowBookingApprovalForAdmin: true,
        });
    if (scoped.length === 0) return null;
    return {
      ...eventData,
      leads: scoped,
      count: scoped.length,
    };
  }

  if (eventData.lead) {
    const isAdminDataSync =
      isBookingAdminUser(clientUser) &&
      (eventData.type === 'LEAD_CREATED' || eventData.type === 'LEAD_UPDATED');
    const isAccountantBookingSync =
      isBookingAccountantUser(clientUser) &&
      eventData.type === 'LEAD_UPDATED' &&
      (String(eventData.lead?.bookingApprovalStatus || '').trim() !== '' ||
        ['booked', 'booking', 'booking done', 'bookings done', 'booking approved', 'booking cancelled', 'deal closed', 'won'].includes(
          cleanLower(eventData.lead?.status)
        ));
    const allowed =
      isAdminDataSync ||
      isAccountantBookingSync ||
      isNotificationRecipientAuthorized(clientUser, eventData.lead, staffList, {
        allowUnassignedForAdmin: true,
        allowBookingApprovalForAdmin: true,
      });
    if (!allowed) return null;
    return {
      ...eventData,
      recipientUserId: clientUser.id,
    };
  }

  return isBookingAdminUser(clientUser) ? eventData : null;
}

/**
 * Resolves a reminder notification against live leads + active user ownership so
 * another employee's follow-up reminder never pops up for an unauthorized user.
 */
export function isFollowUpReminderAuthorizedForUser(
  reminder: any,
  user: Partial<Staff> | any | null | undefined,
  leads: any[] = [],
  staffList: Partial<Staff>[] = []
): boolean {
  if (!reminder || !user) return false;

  const cleanRemLeadId = cleanLower(reminder.leadId).replace(/#/g, '');
  const remPhoneDigits = String(reminder.leadPhone || reminder.phone || '').replace(/\D/g, '').slice(-10);

  const matchedLead = (leads || []).find(l => {
    if (!l) return false;
    const cleanId = cleanLower(l.id).replace(/#/g, '');
    const cleanDisplayId = cleanLower((l as any).displayId).replace(/#/g, '');
    if (cleanRemLeadId && (cleanId === cleanRemLeadId || cleanDisplayId === cleanRemLeadId)) return true;
    const leadPhoneDigits = String(l.phone || '').replace(/\D/g, '').slice(-10);
    if (remPhoneDigits && remPhoneDigits.length >= 8 && leadPhoneDigits === remPhoneDigits) return true;
    if (!cleanRemLeadId && reminder.leadName && cleanLower(l.name) === cleanLower(reminder.leadName)) return true;
    return false;
  });

  const targetLeadOrFallback = matchedLead || {
    id: reminder.leadId,
    name: reminder.leadName,
    phone: reminder.leadPhone,
    assignedStaffId: reminder.assignedStaffId,
    assignedTo: reminder.assignedTo || reminder.user || reminder.conductedBy || reminder.activityOwner,
    projectInterested: reminder.projectName,
    branch: reminder.branch,
  };

  return isNotificationRecipientAuthorized(user, targetLeadOrFallback, staffList, {
    allowUnassignedForAdmin: false,
    allowBookingApprovalForAdmin: false,
    reminderContext: {
      assignedTo: reminder.assignedTo,
      user: reminder.user,
      initiatedBy: reminder.initiatedBy,
      activityOwner: reminder.activityOwner,
      conductedBy: reminder.conductedBy,
      projectName: reminder.projectName,
      branch: reminder.branch,
    },
  });
}
