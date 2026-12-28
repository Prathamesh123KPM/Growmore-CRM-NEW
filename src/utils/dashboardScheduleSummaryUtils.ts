import { Lead, Staff } from '../types';
import { getUserScopedLeads, isBookedLead } from '../leadRouting';
import {
  isFollowUpItemCompletedOrStopped,
  isLeadBookedOrTerminalForFollowUp,
} from './followUpNotificationUtils';
import {
  isDateExceeded,
  isScheduledForTargetDate,
  parseDateSafe,
} from './dateUtils';
import { isOverdueFollowup } from '../services/crmMetricsService';

export type DashboardScheduleDateFilter =
  | 'All Time'
  | 'Today'
  | 'Tomorrow'
  | 'This Week'
  | 'This Month'
  | 'Custom date range';

const DONE_OR_TERMINAL_SITE_VISIT_STATUSES = new Set([
  'visit done',
  'post visit',
  'sv done',
  'completed',
  'conducted',
  'done',
  'visit cancelled',
  'site visit cancelled',
  'cancelled',
  'canceled',
  'did not visit',
  'missed visit',
  'missed site visit',
  'missed',
  'lost',
  'unqualified',
  'not interested',
  'booked',
  'deal closed',
  'won',
  'booking done',
  'bookings done',
]);

const DONE_OR_CLOSED_SITE_VISIT_ENTRY_STATUSES = new Set([
  'conducted',
  'completed',
  'done',
  'cancelled',
  'canceled',
  'did not visit',
  'stopped',
  'missed',
]);

const STOPPED_NOTIF_STATUSES = new Set(['stopped', 'completed', 'cancelled', 'canceled', 'conducted']);

function isNonEmptyScheduleString(val: unknown): val is string {
  if (typeof val !== 'string' && typeof val !== 'number') return false;
  const s = String(val).trim();
  return Boolean(s && s !== 'undefined' && s !== 'null');
}

/**
 * Resolves the active non-completed, non-cancelled, non-overdue scheduled site visit date for a lead,
 * or returns null if the lead does not currently have an active scheduled site visit.
 */
export function resolveScheduledSiteVisitDate(lead: Partial<Lead> | any, now: Date = new Date()): string | null {
  if (!lead) return null;
  if (isBookedLead(lead) || isLeadBookedOrTerminalForFollowUp(lead)) return null;
  if (lead.siteVisitDone === true) return null;

  const svNotifLower = String(lead.siteVisitNotificationStatus || '').toLowerCase().trim();
  if (STOPPED_NOTIF_STATUSES.has(svNotifLower)) {
    return null;
  }

  const st = String(lead.status || lead.stage || '').toLowerCase().trim();
  if (DONE_OR_TERMINAL_SITE_VISIT_STATUSES.has(st)) {
    return null;
  }

  // Check if latest visitHistory record was already completed/cancelled without a newer schedule
  if (Array.isArray(lead.visitHistory) && lead.visitHistory.length > 0) {
    const latestVisit = lead.visitHistory[0];
    const latestSt = String(latestVisit?.status || '').toLowerCase().trim();
    if (DONE_OR_CLOSED_SITE_VISIT_ENTRY_STATUSES.has(latestSt) && !isNonEmptyScheduleString(lead.siteVisitScheduledAt)) {
      return null;
    }
  }

  // Check explicit siteVisitScheduledAt field first
  let candidateDate: string | null = isNonEmptyScheduleString(lead.siteVisitScheduledAt)
    ? String(lead.siteVisitScheduledAt).trim()
    : null;

  // Check active followUpHistory entries of type 'Site Visit'
  if (!candidateDate && Array.isArray(lead.followUpHistory)) {
    const activeSvFollowUp = lead.followUpHistory.find((f: any) => {
      if (!f || String(f.type || '').toLowerCase().trim() !== 'site visit') return false;
      if (isFollowUpItemCompletedOrStopped(f)) return false;
      const fSt = String(f.status || '').toLowerCase().trim();
      if (DONE_OR_CLOSED_SITE_VISIT_ENTRY_STATUSES.has(fSt)) return false;
      return isNonEmptyScheduleString(f.nextFollowUpDate || f.scheduledTime || f.date);
    });
    if (activeSvFollowUp) {
      candidateDate = String(
        activeSvFollowUp.nextFollowUpDate || activeSvFollowUp.scheduledTime || activeSvFollowUp.date
      ).trim();
    }
  }

  // Check active visitHistory entries
  if (!candidateDate && Array.isArray(lead.visitHistory)) {
    const activeVisit = lead.visitHistory.find((v: any) => {
      if (!v) return false;
      const vSt = String(v.status || '').toLowerCase().trim();
      if (DONE_OR_CLOSED_SITE_VISIT_ENTRY_STATUSES.has(vSt)) return false;
      return (vSt === 'scheduled' || vSt === 'pending' || !vSt) && isNonEmptyScheduleString(v.date);
    });
    if (activeVisit) {
      candidateDate = String(activeVisit.date).trim();
    }
  }

  // Fallback for leads explicitly in Visit Scheduled / Site Visit stage
  if (!candidateDate && (st === 'visit scheduled' || st === 'site visit')) {
    candidateDate = isNonEmptyScheduleString(lead.nextFollowUpDate)
      ? String(lead.nextFollowUpDate).trim()
      : 'Today';
  }

  if (!candidateDate) return null;

  // Overdue site visits belong to MISSED SITE VISIT, not upcoming/scheduled
  if (isDateExceeded(candidateDate, now)) {
    return null;
  }

  return candidateDate;
}

/**
 * Resolves the active non-completed, non-stopped, non-overdue pending follow-up date for a lead,
 * or returns null if no active pending follow-up exists.
 */
export function resolvePendingFollowUpDate(lead: Partial<Lead> | any, now: Date = new Date()): string | null {
  if (!lead) return null;
  if (isBookedLead(lead) || isLeadBookedOrTerminalForFollowUp(lead)) return null;

  // Overdue follow-ups belong to MISSED FOLLOWUPS, not pending Follow-Up count
  if (isOverdueFollowup(lead, now)) return null;

  const st = String(lead.status || lead.stage || '').toLowerCase().trim();
  if (
    st === 'conducted' ||
    st === 'completed' ||
    st === 'cancelled' ||
    st === 'canceled' ||
    st === 'missed followup' ||
    st === 'missed'
  ) {
    return null;
  }

  const notifLower = String(lead.followUpNotificationStatus || '').toLowerCase().trim();
  const hasTopLevelNextDate = isNonEmptyScheduleString(lead.nextFollowUpDate);
  if (STOPPED_NOTIF_STATUSES.has(notifLower) && !hasTopLevelNextDate) {
    return null;
  }

  if (lead.lastFollowUp && isFollowUpItemCompletedOrStopped(lead.lastFollowUp)) {
    const lastType = String(lead.lastFollowUp.type || '').toLowerCase().trim();
    if (lastType !== 'site visit') {
      const lastDate = lead.lastFollowUp.nextFollowUpDate || lead.lastFollowUp.scheduledTime;
      if (!hasTopLevelNextDate || (lastDate && String(lastDate).trim() === String(lead.nextFollowUpDate).trim())) {
        return null;
      }
    }
  }

  // Active non-site-visit entry in followUpHistory
  const activeHistoryFollowUp = Array.isArray(lead.followUpHistory)
    ? lead.followUpHistory.find((f: any) => {
        if (!f) return false;
        const fType = String(f.type || '').toLowerCase().trim();
        if (fType === 'site visit') return false;
        if (isFollowUpItemCompletedOrStopped(f)) return false;
        const fSt = String(f.status || '').toLowerCase().trim();
        if (['missed', 'overdue'].includes(fSt)) return false;
        return isNonEmptyScheduleString(f.nextFollowUpDate || f.scheduledTime || f.dueOn || f.date);
      })
    : null;

  let candidateDate: string | null = null;
  const isSiteVisitOnlyStage = st === 'visit scheduled' || st === 'site visit';

  if (hasTopLevelNextDate && !isSiteVisitOnlyStage && !STOPPED_NOTIF_STATUSES.has(notifLower)) {
    candidateDate = String(lead.nextFollowUpDate).trim();
  } else if (activeHistoryFollowUp) {
    candidateDate = String(
      activeHistoryFollowUp.nextFollowUpDate ||
        activeHistoryFollowUp.scheduledTime ||
        activeHistoryFollowUp.dueOn ||
        activeHistoryFollowUp.date
    ).trim();
  } else if (
    st === 'followup scheduled' ||
    st === 'follow-up' ||
    st === 'follow up' ||
    st === 'followup' ||
    st === 'call scheduled'
  ) {
    const lastPendingDate =
      lead.lastFollowUp && !isFollowUpItemCompletedOrStopped(lead.lastFollowUp)
        ? lead.lastFollowUp.nextFollowUpDate || lead.lastFollowUp.date
        : null;
    candidateDate = isNonEmptyScheduleString(lastPendingDate)
      ? String(lastPendingDate).trim()
      : 'Today';
  }

  if (!candidateDate) return null;

  if (isDateExceeded(candidateDate, now)) {
    return null;
  }

  return candidateDate;
}

/**
 * Checks whether a scheduled date falls within the selected dashboard date filter.
 */
export function matchesScheduleDateFilter(
  dateVal: string | number | null | undefined,
  dateFilter: DashboardScheduleDateFilter | string = 'All Time',
  customStart?: string,
  customEnd?: string,
  now: Date = new Date()
): boolean {
  if (!dateFilter || dateFilter === 'All Time') return true;
  if (!dateVal) return false;

  if (dateFilter === 'Today') {
    return isScheduledForTargetDate(dateVal, now);
  }

  if (dateFilter === 'Tomorrow') {
    const tomorrow = new Date(now);
    tomorrow.setDate(tomorrow.getDate() + 1);
    return isScheduledForTargetDate(dateVal, tomorrow);
  }

  const parsed = parseDateSafe(dateVal);
  if (!parsed) return false;

  const todayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 0, 0, 0, 0);

  if (dateFilter === 'This Week') {
    const weekEnd = new Date(todayStart);
    weekEnd.setDate(weekEnd.getDate() + 6);
    weekEnd.setHours(23, 59, 59, 999);
    return parsed.getTime() >= todayStart.getTime() && parsed.getTime() <= weekEnd.getTime();
  }

  if (dateFilter === 'This Month' || dateFilter === 'This month') {
    return parsed.getMonth() === now.getMonth() && parsed.getFullYear() === now.getFullYear();
  }

  if (dateFilter === 'Custom date range') {
    if (!customStart && !customEnd) return true;
    let valid = true;
    if (customStart) {
      const [y, m, d] = customStart.split('-').map(Number);
      const startD = new Date(y, (m || 1) - 1, d || 1, 0, 0, 0, 0);
      valid = valid && parsed.getTime() >= startD.getTime();
    }
    if (customEnd) {
      const [y, m, d] = customEnd.split('-').map(Number);
      const endD = new Date(y, (m || 1) - 1, d || 1, 23, 59, 59, 999);
      valid = valid && parsed.getTime() <= endD.getTime();
    }
    return valid;
  }

  return true;
}

export interface DashboardScheduleSummaryOptions {
  currentUser?: Partial<Staff> | any;
  isAdmin?: boolean;
  branch?: string;
  dateFilter?: DashboardScheduleDateFilter | string;
  customStart?: string;
  customEnd?: string;
  now?: Date;
}

export interface DashboardScheduleSummaryResult {
  siteVisitScheduleCount: number;
  followUpCount: number;
  scheduledSiteVisitLeads: Lead[];
  pendingFollowUpLeads: Lead[];
}

/**
 * Computes real-time dashboard counts for Site Visit Schedule and Follow-Up summary boxes,
 * strictly enforcing role/branch access permissions and active date filters.
 */
export function computeDashboardScheduleSummary(
  leads: Lead[],
  options: DashboardScheduleSummaryOptions = {}
): DashboardScheduleSummaryResult {
  const now = options.now || new Date();
  const isAdmin = Boolean(options.isAdmin);
  const scopedLeads = options.currentUser
    ? getUserScopedLeads(leads || [], options.currentUser as Staff, isAdmin, options.branch)
    : (leads || []);

  const dateFilter = options.dateFilter || 'All Time';
  const scheduledSiteVisitLeads: Lead[] = [];
  const pendingFollowUpLeads: Lead[] = [];

  for (const lead of scopedLeads) {
    if (!lead) continue;

    const svDate = resolveScheduledSiteVisitDate(lead, now);
    if (svDate && matchesScheduleDateFilter(svDate, dateFilter, options.customStart, options.customEnd, now)) {
      scheduledSiteVisitLeads.push(lead);
    }

    const fupDate = resolvePendingFollowUpDate(lead, now);
    if (fupDate && matchesScheduleDateFilter(fupDate, dateFilter, options.customStart, options.customEnd, now)) {
      pendingFollowUpLeads.push(lead);
    }
  }

  return {
    siteVisitScheduleCount: scheduledSiteVisitLeads.length,
    followUpCount: pendingFollowUpLeads.length,
    scheduledSiteVisitLeads,
    pendingFollowUpLeads,
  };
}

/**
 * Builds the navigation URL for clicking Site Visit Schedule or Follow-Up dashboard boxes,
 * carrying branch and date filter context.
 */
export function buildScheduleBoxNavigationUrl(
  boxType: 'site-visits' | 'followups',
  options: {
    isAdmin?: boolean;
    branch?: string;
    employee?: string;
    dateFilter?: string;
    customStart?: string;
    customEnd?: string;
  } = {}
): string {
  const params = new URLSearchParams();
  if (boxType === 'site-visits') {
    params.set('view', 'conversations/site-visits');
    params.set('filter', 'upcoming');
  } else {
    params.set('view', 'conversations/followups');
    params.set('filter', 'pending');
  }

  if (options.isAdmin && options.branch && options.branch !== 'Head Office' && options.branch !== 'All') {
    params.set('branch', options.branch);
  }

  if (options.employee && options.employee !== 'All') {
    params.set('employee', options.employee);
  }

  if (options.dateFilter && options.dateFilter !== 'All Time') {
    params.set('dateRange', options.dateFilter);
    if (options.dateFilter === 'Custom date range') {
      if (options.customStart) params.set('from', options.customStart);
      if (options.customEnd) params.set('to', options.customEnd);
    }
  }

  return `?${params.toString()}`;
}
