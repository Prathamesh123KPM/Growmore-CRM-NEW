import { Lead, Staff } from '../types';
import {
  canAccessModule,
  isActualBranchHeadUser,
  isSuperAdminOrDirector,
} from '../auth/permissionService';
import {
  getUserScopedLeads,
  isBookedLead,
  isLeadAssignedToUser,
} from '../leadRouting';
import { getEmployeeLocation } from '../projectsData';
import { isLeadDeleted } from './deletedRecords';
import {
  isFollowUpItemCompletedOrStopped,
  isLeadBookedOrTerminalForFollowUp,
  normalizePhoneDigits,
} from './followUpNotificationUtils';

const EXPLICIT_FOLLOWUP_STATUS_SET = new Set([
  'follow-up',
  'follow up',
  'followup',
  'followup scheduled',
  'missed followup',
  'missed followups',
  'missed',
  'call scheduled',
]);

function normalizeLeadToken(val?: string | number | null): string {
  return String(val ?? '')
    .replace(/#/g, '')
    .replace(/\s+/g, '')
    .trim()
    .toLowerCase();
}

function normalizeNumericSequence(token: string): string {
  const stripped = token.replace(/^l-?/i, '');
  if (/^\d+$/.test(stripped)) {
    return String(parseInt(stripped, 10));
  }
  return '';
}

/**
 * Resolves a Lead by internal ID, `fb_`-prefixed ID, displayId (`#0042` / `42`),
 * numeric `seqNumber`, or optional exact 10-digit phone fallback.
 * Never performs arbitrary numeric substring matching against unrelated lead IDs.
 */
export function resolveLeadByIdentifier(
  leads: Lead[] | undefined | null,
  identifier?: string | number | null,
  fallbackPhone?: string | null
): Lead | undefined {
  if (!Array.isArray(leads) || leads.length === 0) return undefined;

  const rawIdent = String(identifier ?? '').trim();
  const cleanIdent = normalizeLeadToken(rawIdent);
  const identNumericSeq = normalizeNumericSequence(cleanIdent);
  const cleanPhone = normalizePhoneDigits(fallbackPhone);

  if (!cleanIdent && !cleanPhone) return undefined;

  if (cleanIdent) {
    // 1. Exact internal ID match (including fb_ prefix variations)
    const exactIdMatch = leads.find(l => {
      if (!l || isLeadDeleted(l)) return false;
      const lId = normalizeLeadToken(l.id);
      if (!lId) return false;
      if (lId === cleanIdent) return true;
      if (cleanIdent.startsWith('fb_') && lId === cleanIdent.slice(3)) return true;
      if (lId.startsWith('fb_') && lId.slice(3) === cleanIdent) return true;
      return false;
    });
    if (exactIdMatch) return exactIdMatch;

    // 2. Exact displayId / displayIdCompact / seqNumber match
    const displayMatch = leads.find(l => {
      if (!l || isLeadDeleted(l)) return false;
      const disp = normalizeLeadToken((l as any).displayId);
      const dispCompact = normalizeLeadToken((l as any).displayIdCompact);
      const seqNum = (l as any).seqNumber !== undefined && (l as any).seqNumber !== null
        ? String((l as any).seqNumber).trim()
        : '';

      if (disp && disp === cleanIdent) return true;
      if (dispCompact && dispCompact === cleanIdent) return true;
      if (seqNum && seqNum === cleanIdent) return true;

      if (identNumericSeq) {
        if (disp && normalizeNumericSequence(disp) === identNumericSeq) return true;
        if (dispCompact && normalizeNumericSequence(dispCompact) === identNumericSeq) return true;
        if (seqNum && normalizeNumericSequence(seqNum) === identNumericSeq) return true;
      }
      return false;
    });
    if (displayMatch) return displayMatch;

    // 3. Exact 10-digit phone lookup ONLY if identifier itself is a full 10+ digit phone string
    const rawDigits = rawIdent.replace(/\D/g, '');
    if (rawDigits.length >= 10) {
      const identPhone = rawDigits.slice(-10);
      const phoneIdMatch = leads.find(l => {
        if (!l || isLeadDeleted(l)) return false;
        return normalizePhoneDigits(l.phone) === identPhone;
      });
      if (phoneIdMatch) return phoneIdMatch;
    }
  }

  // 4. Optional explicit fallback phone lookup
  if (cleanPhone.length >= 10) {
    const fallbackMatch = leads.find(l => {
      if (!l || isLeadDeleted(l)) return false;
      return normalizePhoneDigits(l.phone) === cleanPhone;
    });
    if (fallbackMatch) return fallbackMatch;
  }

  return undefined;
}

/**
 * Determines whether a lead is eligible to appear in active Follow-up workflows/pages.
 * Excludes deleted leads, booked leads, terminal leads (Lost, Unqualified, Not Interested,
 * Cancelled, Dead / No Response), and pipeline leads with no scheduled/recorded follow-up.
 */
export function isLeadEligibleForFollowupList(lead?: Partial<Lead> | any): boolean {
  if (!lead || isLeadDeleted(lead)) return false;
  if (isBookedLead(lead) || isLeadBookedOrTerminalForFollowUp(lead)) return false;

  const stLower = String(lead.status || '').trim().toLowerCase();
  const stageLower = String(lead.stage || '').trim().toLowerCase();

  // Explicit non-followup terminal/negative stages even if not caught elsewhere
  if (
    stLower === 'dead / no response' ||
    stageLower === 'dead / no response' ||
    stLower === 'did not respond' ||
    stLower === 'booking cancelled' ||
    stageLower === 'booking cancelled'
  ) {
    return false;
  }

  const hasHistory = Array.isArray(lead.followUpHistory) && lead.followUpHistory.length > 0;
  const hasPendingHistory = hasHistory && lead.followUpHistory.some((f: any) => !isFollowUpItemCompletedOrStopped(f));
  const hasExplicitScheduleDate = Boolean(
    (lead.nextFollowUpDate && String(lead.nextFollowUpDate).trim()) ||
    lead.lastFollowUp
  );
  const hasExplicitFollowupStatus =
    EXPLICIT_FOLLOWUP_STATUS_SET.has(stLower) ||
    EXPLICIT_FOLLOWUP_STATUS_SET.has(stageLower);

  // Stop showing leads whose follow-up notifications were explicitly stopped and have no pending follow-up left
  const notifLower = String(lead.followUpNotificationStatus || '').trim().toLowerCase();
  const isStopped = ['stopped', 'completed', 'cancelled', 'canceled'].includes(notifLower);
  if (isStopped && !hasPendingHistory && !hasExplicitFollowupStatus) {
    return false;
  }

  return hasHistory || hasExplicitScheduleDate || hasExplicitFollowupStatus;
}

/**
 * Strict role-based authorization check for opening/accessing a follow-up lead record.
 */
export function canUserAccessFollowupLead(
  user?: Staff | any | null,
  lead?: Partial<Lead> | any | null
): boolean {
  if (!user || !lead || isLeadDeleted(lead)) return false;

  // Super Admin & Director have global access across branches
  if (isSuperAdminOrDirector(user)) return true;

  // Accountants and Read-only users do not have general Leads / Follow-up access
  if (!canAccessModule(user, 'Leads')) return false;

  // Branch Heads only access leads belonging to their own branch
  if (isActualBranchHeadUser(user)) {
    return getUserScopedLeads([lead as Lead], user, false).length > 0;
  }

  // Sales Executives, Telecallers, and non-owner managers strictly access their own assigned leads
  return isLeadAssignedToUser(lead as Lead, user);
}

/**
 * Resolves the authoritative navigation lead ID for clicking any follow-up item.
 * Always prefers raw internal `Lead.id` so deep links never break or collide on display IDs.
 */
export function resolveFollowupNavigationTarget(
  record?: {
    leadObj?: Partial<Lead> | any;
    rawLeadId?: string;
    leadId?: string;
    id?: string;
    phone?: string;
  } | null,
  leads: Lead[] = []
): string {
  if (!record) return '';
  if (record.leadObj?.id) return String(record.leadObj.id).trim();

  const candidateIds = [record.rawLeadId, record.leadId, record.id]
    .map(v => String(v ?? '').trim())
    .filter(Boolean);

  for (const cid of candidateIds) {
    const matched = resolveLeadByIdentifier(leads, cid, record.phone);
    if (matched?.id) return String(matched.id).trim();
  }

  if (record.phone) {
    const byPhone = resolveLeadByIdentifier(leads, undefined, record.phone);
    if (byPhone?.id) return String(byPhone.id).trim();
  }

  const rawFallback = candidateIds[0] || '';
  return rawFallback.replace(/^#/, '').trim();
}

/**
 * Filters combined follow-up rows by eligibility and strict role scope.
 */
export function filterFollowupsForUserScope<T extends Record<string, any>>(
  followups: T[],
  currentUser?: Staff | null,
  leads: Lead[] = [],
  branchTeamStaff: Staff[] = []
): T[] {
  if (!Array.isArray(followups) || followups.length === 0) return [];
  if (!currentUser) return [];

  const isOwner = isSuperAdminOrDirector(currentUser);
  if (!isOwner && !canAccessModule(currentUser, 'Leads')) {
    return [];
  }

  const isBranchHead = !isOwner && isActualBranchHeadUser(currentUser);
  const userBranch = getEmployeeLocation(currentUser).toLowerCase();
  const teamIds = new Set(branchTeamStaff.map(s => String(s.id || '').trim()).filter(Boolean));
  const teamNames = new Set(branchTeamStaff.map(s => String(s.name || '').trim().toLowerCase()).filter(Boolean));

  return followups.filter(item => {
    if (!item) return false;

    const matchedLead = resolveLeadByIdentifier(
      leads,
      item.rawLeadId || item.leadId || item.id,
      item.phone
    );

    if (matchedLead) {
      if (!isLeadEligibleForFollowupList(matchedLead)) return false;
      return canUserAccessFollowupLead(currentUser, matchedLead);
    }

    // If full leads list is available and this isn't backed by any valid lead, do not show phantom records
    if (leads.length > 0 && item.rawLeadId) {
      return false;
    }

    if (isOwner) return true;

    const assignedId = String(item.assignedStaffId || item.staffId || '').trim();
    const assignedName = String(item.assignedTo || item.assignedStaff || '').trim().toLowerCase();

    if (isBranchHead) {
      if (assignedId && teamIds.has(assignedId)) return true;
      if (assignedName && teamNames.has(assignedName)) return true;
      const itemBranch = String(item.branch || item.location || '').trim().toLowerCase();
      return Boolean(userBranch && userBranch !== 'all locations' && itemBranch && (itemBranch === userBranch || itemBranch.includes(userBranch)));
    }

    // Staff / Executive fallback when no Lead object exists in memory
    if (assignedId && currentUser.id && assignedId === currentUser.id) return true;
    const uName = String(currentUser.name || '').trim().toLowerCase();
    if (uName && assignedName && assignedName === uName) return true;
    const ownerField = String(item.activityOwner || item.initiatedBy || item.employee || '').trim().toLowerCase();
    return Boolean(!assignedId && !assignedName && uName && ownerField === uName);
  });
}
