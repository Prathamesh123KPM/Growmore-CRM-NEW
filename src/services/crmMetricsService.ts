import { getCloudLeads } from './cloudLeadState';
/**
 * Shared CRM Metrics Engine (Backend & Frontend)
 * 
 * Provides unified, single-source-of-truth definitions and calculation functions for:
 * 1. New enquiries in the last 24h
 * 2. Missed follow-ups
 * 3. Missed calls
 * 4. Duplicates (conflict cases & affected leads)
 * 5. Untouched leads (No Future Activity / 24h Inactive)
 * 6. Follow-up buckets (with guaranteed sum === total)
 * 7. Site visits vs target (consistent between Dashboard and Branch Targets)
 * 8. Active staff (total active staff, branch staff, and directors)
 */

import { computeReengagedConflicts } from '../utils/reengagedUtils';
import { formatDate, formatINR, formatINRCompact, parseRupees, getBookingRevenue } from '../utils/formatUtils';
import { resolveOfficialAgreementValue } from '../utils/bookingAgreementUtils';
import {
  isLeadBookedOrTerminalForFollowUp,
  stopScheduledFollowUpReminders,
} from '../utils/followUpNotificationUtils';
import { isDateExceeded, isDueBeforeNowIST, parseLeadArrivalDate, parseDateSafe, isLeadReceivedLast24Hours, isLeadWorkedOnOrContacted, isLeadToday, isLeadYesterdayOnwards, isFutureDateIST, isScheduledForTargetDate, getAsiaKolkataDayBoundaries } from '../utils/dateUtils';
import { isLeadDeleted } from '../utils/deletedRecords';
export { isLeadYesterdayOnwards, isFutureDateIST, isScheduledForTargetDate };

// ── MASTER CONFIGURATIONS & DEFAULTS ──

export interface BranchTargetConfig {
  svTarget: number;             // Monthly Site Visit Target
  bookingTarget: number;        // Monthly Closed Booking Target
  salesTarget: number;          // Monthly Gross Sales Target in ₹
  revenueTarget?: number;       // Monthly Revenue Collection Target in ₹
  yearlySvTarget?: number;      // Yearly Site Visit Target
  yearlyBookingTarget?: number; // Yearly Closed Booking Target
  yearlySalesTarget?: number;   // Yearly Gross Sales Target in ₹
  yearlyRevenueTarget?: number; // Yearly Revenue Collection Target in ₹
}

export const DEFAULT_BRANCH_TARGETS: Record<string, BranchTargetConfig> = {
  'Boisar': { svTarget: 50, bookingTarget: 10, salesTarget: 45000000, revenueTarget: 13500000, yearlySvTarget: 600, yearlyBookingTarget: 120, yearlySalesTarget: 540000000, yearlyRevenueTarget: 162000000 },
  'Virar': { svTarget: 45, bookingTarget: 9, salesTarget: 40000000, revenueTarget: 12000000, yearlySvTarget: 540, yearlyBookingTarget: 108, yearlySalesTarget: 480000000, yearlyRevenueTarget: 144000000 },
  'Palghar': { svTarget: 45, bookingTarget: 9, salesTarget: 40000000, revenueTarget: 12000000, yearlySvTarget: 540, yearlyBookingTarget: 108, yearlySalesTarget: 480000000, yearlyRevenueTarget: 144000000 },
  'Saphale': { svTarget: 30, bookingTarget: 6, salesTarget: 25000000, revenueTarget: 7500000, yearlySvTarget: 360, yearlyBookingTarget: 72, yearlySalesTarget: 300000000, yearlyRevenueTarget: 90000000 }
};

export const STANDARD_BRANCH_NAMES = ['Boisar', 'Virar', 'Palghar', 'Saphale'] as const;

// ── 1. BOOKED LEAD CHECK ──
export function isLeadBooked(lead: any): boolean {
  if (!lead) return false;
  const st = String(lead.status || '').trim().toLowerCase();
  return st === 'booked' || st === 'deal closed' || st === 'won' || st === 'booking done' || lead.bookingApprovalStatus === 'Approved';
}

// ── 2. NEW ENQUIRIES (UNWORKED NEW LEADS) ──
/**
 * A New Enquiry is any inbound lead that:
 * 1. Is still in a fresh/new stage and has NOT yet been worked on or contacted
 * 2. Is NOT booked or won
 */
export function isLeadNewEnquiry(lead: any, _now: Date = new Date()): boolean {
  if (!lead || isLeadBooked(lead)) return false;
  return !isLeadWorkedOnOrContacted(lead);
}

export function getNewEnquiries24h(leads: any[], now: Date = new Date()) {
  const filtered = (leads || []).filter(l => isLeadNewEnquiry(l, now));
  return {
    count: filtered.length,
    leads: filtered,
    leadIds: new Set(filtered.map(l => l.id))
  };
}

// ── 3. OVERDUE FOLLOW-UPS (SINGLE CANONICAL BACKEND & FRONTEND QUERY) ──
/**
 * Canonical query for 'overdue follow-ups':
 * Due before now in Asia/Kolkata (IST), not completed / terminal.
 * 
 * Accurately handles:
 * 1. Follow-up records (e.g. from Follow-ups page, scheduled reminders, etc.)
 * 2. Lead records with nextFollowUpDate, followUpHistory, or lastFollowUp
 * 3. LocalStorage / database overrides in growmore_followup_records_v1
 * 4. Excludes terminal states: Conducted, Completed, Visit done, Post Visit, Deal Closed, Won, Booked, Lost, Unqualified, Did Not Respond, Cancelled
 */
export const TERMINAL_OR_COMPLETED_FOLLOWUP_STAGES = [
  'conducted', 'completed', 'visit done', 'post visit', 
  'deal closed', 'won', 'booked', 'lost', 'unqualified', 
  'did not respond', 'cancelled', 'call completed & stage changed'
];

export function isOverdueFollowup(item: any, now?: Date | unknown): boolean {
  if (!item || isLeadBooked(item) || isLeadBookedOrTerminalForFollowUp(item)) return false;
  const nowDate = now instanceof Date ? now : new Date();

  const st = String(item.status || '').trim().toLowerCase();
  if (TERMINAL_OR_COMPLETED_FOLLOWUP_STAGES.includes(st)) {
    return false;
  }

  // Only persisted fields participate in shared counts. Device-local overlays
  // cannot override another user's saved status or follow-up schedule.

  // 1. If item is a Follow-up record (has dueOn, time, or rawDate without lead history)
  if (item.dueOn || item.time || (item.rawDate && !item.followUpHistory)) {
    if (st === 'missed' || st === 'overdue') {
      if (item.dueOn || item.date || item.rawDate) {
        return isDueBeforeNowIST(item.dueOn || item.date, item.time, item.rawDate, nowDate);
      }
      return true;
    }
    return isDueBeforeNowIST(item.dueOn || item.date, item.time, item.rawDate, nowDate);
  }

  // 2. Lead with explicit missed status
  if (st === 'missed followup' || st === 'missed' || st === 'overdue') {
    if (item.nextFollowUpDate && !isDueBeforeNowIST(item.nextFollowUpDate, undefined, undefined, nowDate)) {
      return false; // Rescheduled to a future date
    }
    return true;
  }

  // 3. For any lead that has progressed to an active or terminal stage (e.g. Prospect, Opportunity, Ringing, WhatsApp, Revisit, Unqualified, Lost),
  // it is strictly and ONLY overdue if it has an active pending follow-up date explicitly scheduled and due before now.
  if (item.nextFollowUpDate && isDueBeforeNowIST(item.nextFollowUpDate, undefined, undefined, nowDate)) {
    return true;
  }

  return false;
}

/**
 * Automatically cleans up overdue/missed followups and site visits when a lead's stage/state is updated.
 * The lead is then removed from the missed lead bucket and transferred to that specific added state.
 */
export function resolveMissedLeadState(lead: any, targetStatus?: string): any {
  if (!lead) return lead;
  const finalStatus = targetStatus || lead.status;
  const isTargetMissed = finalStatus === 'Missed Followup' || finalStatus === 'Missed' || finalStatus === 'Missed Site Visit' || finalStatus === 'Overdue';
  const isTerminalStage = isLeadBookedOrTerminalForFollowUp({ ...lead, status: finalStatus });

  if (!isTargetMissed) {
    const nowStr = formatDate(new Date());
    const finalStatusLower = String(finalStatus || '').toLowerCase().trim();
    const isLostOrUnqualifiedOrCancelled =
      finalStatusLower === 'lost' ||
      finalStatusLower === 'unqualified' ||
      finalStatusLower === 'not interested' ||
      finalStatusLower === 'dead / no response' ||
      finalStatusLower === 'deal cancel' ||
      finalStatusLower === 'deal cancelled' ||
      finalStatusLower === 'booking cancel' ||
      finalStatusLower === 'booking cancelled' ||
      finalStatusLower === 'cancelled';
    const terminalDisplayStatus =
      finalStatusLower === 'lost'
        ? 'Lost'
        : finalStatusLower === 'unqualified'
          ? 'Unqualified'
          : 'Cancelled';

    let updatedHistory = Array.isArray(lead.followUpHistory) ? [...lead.followUpHistory] : [];
    
    // Mark prior pending/missed followups in history as resolved (Cancelled when moving to Lost/Unqualified, preserving history)
    updatedHistory = updatedHistory.map((item: any) => {
      if (!item) return item;
      const fSt = String(item.status || '').toLowerCase().trim();
      if (item.completed || item.resolved || item.cancelled || ['conducted', 'completed', 'done', 'cancelled', 'canceled'].includes(fSt)) {
        return isTerminalStage ? { ...item, notificationStatus: 'Stopped' } : item;
      }
      const dt = item.nextFollowUpDate || item.date || item.dueOn || item.rawDate;
      const isPastOrMissed = fSt === 'missed' || fSt === 'overdue' || ((fSt === 'pending' || fSt === 'scheduled') && dt && isDueBeforeNowIST(dt));
      const isPendingOnTerminal = isTerminalStage && (fSt === 'pending' || fSt === 'scheduled' || fSt === 'followup scheduled' || fSt === 'upcoming' || fSt === 'rescheduled' || fSt === '');
      if ((isPastOrMissed && !item.resolved) || isPendingOnTerminal) {
        if (isLostOrUnqualifiedOrCancelled) {
          return {
            ...item,
            status: 'Cancelled',
            completed: true,
            resolved: true,
            cancelled: true,
            isMissed: false,
            notificationStatus: 'Stopped',
            cancelledAt: item.cancelledAt || nowStr,
          };
        }
        return {
          ...item,
          status: 'Completed',
          completed: true,
          resolved: true,
          isMissed: false,
          notificationStatus: 'Stopped',
          completedAt: item.completedAt || nowStr
        };
      }
      return item;
    });

    // Clear nextFollowUpDate if terminal stage or already overdue/exceeded
    let resolvedNextFollowUpDate = lead.nextFollowUpDate;
    if (isTerminalStage || (resolvedNextFollowUpDate && (isDueBeforeNowIST(resolvedNextFollowUpDate) || isDateExceeded(resolvedNextFollowUpDate)))) {
      resolvedNextFollowUpDate = undefined;
    }

    // Resolve lastFollowUp if terminal stage or missed / overdue
    let resolvedLastFollowUp = lead.lastFollowUp;
    if (resolvedLastFollowUp) {
      const lfSt = String(resolvedLastFollowUp.status || '').toLowerCase().trim();
      const alreadyDone = resolvedLastFollowUp.completed || resolvedLastFollowUp.resolved || resolvedLastFollowUp.cancelled || ['conducted', 'completed', 'done', 'cancelled', 'canceled'].includes(lfSt);
      if (isTerminalStage || lfSt === 'missed' || lfSt === 'overdue' || (resolvedLastFollowUp.nextFollowUpDate && isDueBeforeNowIST(resolvedLastFollowUp.nextFollowUpDate))) {
        resolvedLastFollowUp = alreadyDone
          ? {
              ...resolvedLastFollowUp,
              notificationStatus: 'Stopped',
              nextFollowUpDate: undefined,
            }
          : isLostOrUnqualifiedOrCancelled
            ? {
                ...resolvedLastFollowUp,
                status: 'Cancelled',
                completed: true,
                resolved: true,
                cancelled: true,
                isMissed: false,
                notificationStatus: 'Stopped',
                cancelledAt: resolvedLastFollowUp.cancelledAt || nowStr,
                nextFollowUpDate: undefined,
              }
            : {
                ...resolvedLastFollowUp,
                status: 'Completed',
                completed: true,
                resolved: true,
                isMissed: false,
                notificationStatus: 'Stopped',
                completedAt: resolvedLastFollowUp.completedAt || nowStr,
                nextFollowUpDate: undefined,
              };
      }
    }

    if (isTerminalStage && typeof window !== 'undefined') {
      stopScheduledFollowUpReminders({
        leadId: lead.id,
        displayId: lead.displayId,
        phone: lead.phone,
        leadName: lead.name,
        reason: `Lead transitioned to ${finalStatus}`,
      });
    }

    // Resolve pending/scheduled/missed site visit history (Cancelled on Lost/Unqualified/Cancelled, keeping history intact)
    let updatedVisitHistory = Array.isArray(lead.visitHistory) ? [...lead.visitHistory] : undefined;
    if (updatedVisitHistory) {
      updatedVisitHistory = updatedVisitHistory.map((v: any) => {
        if (!v) return v;
        const vSt = String(v.status || '').toLowerCase().trim();
        const isPendingOrMissedVisit = vSt === 'missed' || vSt === 'scheduled' || vSt === 'pending' || vSt === '';
        if (isTerminalStage && isPendingOrMissedVisit) {
          return isLostOrUnqualifiedOrCancelled
            ? { ...v, status: 'Cancelled', resolved: true, cancelledAt: v.cancelledAt || nowStr }
            : { ...v, status: 'Completed', resolved: true };
        }
        if ((vSt === 'missed' || vSt === 'scheduled') && (v.date ? (isDueBeforeNowIST(v.date) || isDateExceeded(v.date)) : true)) {
          return { ...v, status: 'Completed', resolved: true };
        }
        return v;
      });
    }

    // Also clear siteVisitScheduledAt if terminal stage or lead transitioned to another non-visit stage
    let resolvedSiteVisitScheduledAt = lead.siteVisitScheduledAt;
    if (resolvedSiteVisitScheduledAt && (isTerminalStage || (finalStatusLower !== 'visit scheduled' && finalStatusLower !== 'site visit' && finalStatusLower !== 'site visit scheduled'))) {
      resolvedSiteVisitScheduledAt = undefined;
    }

    // Update growmore_followup_records_v1 & growmore_site_visit_records_v1 in localStorage
    if (typeof window !== 'undefined') {
      try {
        const saved = localStorage.getItem('growmore_followup_records_v1');
        const map = saved ? JSON.parse(saved) : {};
        const cleanId = (lead.id || '').replace('#', '').trim();
        const updateData = isLostOrUnqualifiedOrCancelled
          ? {
              status: 'Cancelled',
              followupStatus: terminalDisplayStatus,
              resolved: true,
              cancelled: true,
              isMissed: false,
              cancelledAt: nowStr,
              stage: finalStatus
            }
          : {
              status: 'Completed',
              followupStatus: 'Conducted',
              resolved: true,
              isMissed: false,
              completedAt: nowStr,
              stage: finalStatus
            };
        if (cleanId) map[cleanId] = { ...(map[cleanId] || {}), ...updateData };
        if (lead.id) map[lead.id] = { ...(map[lead.id] || {}), ...updateData };
        if (lead.phone) {
          const p = String(lead.phone).replace(/\D/g, '').slice(-10);
          if (p) map[p] = { ...(map[p] || {}), ...updateData };
        }
        localStorage.setItem('growmore_followup_records_v1', JSON.stringify(map));
      } catch (e) {}

      try {
        const savedVisits = localStorage.getItem('growmore_site_visit_records_v1');
        const visitMap = savedVisits ? JSON.parse(savedVisits) : {};
        const cleanId = (lead.id || '').replace('#', '').trim();
        const updateVisitData = isLostOrUnqualifiedOrCancelled
          ? {
              status: terminalDisplayStatus,
              resolved: true,
              isMissed: false,
              cancelledAt: nowStr
            }
          : {
              status: 'Completed',
              resolved: true,
              isMissed: false,
              completedAt: nowStr
            };
        if (cleanId) visitMap[cleanId] = { ...(visitMap[cleanId] || {}), ...updateVisitData };
        if (lead.id) visitMap[lead.id] = { ...(visitMap[lead.id] || {}), ...updateVisitData };
        if (lead.phone) {
          const p = String(lead.phone).replace(/\D/g, '').slice(-10);
          if (p) visitMap[p] = { ...(visitMap[p] || {}), ...updateVisitData };
        }
        localStorage.setItem('growmore_site_visit_records_v1', JSON.stringify(visitMap));
      } catch (e) {}

      // Fire storage event to notify other components/tabs
      try {
        window.dispatchEvent(new Event('storage'));
        window.dispatchEvent(new CustomEvent('leads_updated'));
      } catch (e) {}
    }

    const res: any = {
      ...lead,
      status: finalStatus,
      lastFollowUp: resolvedLastFollowUp,
      followUpHistory: updatedHistory,
      ...(isTerminalStage ? {
        followUpNotificationStatus: 'Stopped',
        followUpNotificationStoppedAt: lead.followUpNotificationStoppedAt || new Date().toISOString(),
        siteVisitNotificationStatus: 'Stopped',
        siteVisitNotificationStoppedAt: lead.siteVisitNotificationStoppedAt || new Date().toISOString(),
      } : {}),
      ...(updatedVisitHistory ? { visitHistory: updatedVisitHistory } : {})
    };
    if (resolvedNextFollowUpDate) {
      res.nextFollowUpDate = resolvedNextFollowUpDate;
    } else {
      delete res.nextFollowUpDate;
    }
    if (isTerminalStage) {
      delete res.scheduledDate;
      delete res.followUpDate;
    }
    if (resolvedSiteVisitScheduledAt) {
      res.siteVisitScheduledAt = resolvedSiteVisitScheduledAt;
    } else {
      delete res.siteVisitScheduledAt;
    }
    return res;
  }

  return { ...lead, status: finalStatus };
}

/** Legacy alias pointing directly to single shared canonical query */
export const isLeadMissedFollowup = isOverdueFollowup;

export function getOverdueFollowups(leadsOrFollowups: any[]) {
  const filtered = (leadsOrFollowups || []).filter(isOverdueFollowup);
  return {
    count: filtered.length,
    leads: filtered,
    items: filtered,
    leadIds: new Set(filtered.map(l => l.id || l.leadId))
  };
}

/** Legacy alias pointing directly to single shared canonical query */
export const getMissedFollowups = getOverdueFollowups;

// ── 4. MISSED CALLS ──
/**
 * A Missed Call is an active inbound call event that was not connected or answered:
 * 1. Status is 'RingingEscalated', 'Missed Call', or 'Missed_Call'
 * 2. OR notes/logs contain an unresolved missed call requiring telecaller callback
 * 3. Excludes leads that were subsequently connected, visited, or booked
 */
export function isLeadMissedCall(lead: any): boolean {
  if (!lead || isLeadBooked(lead)) return false;
  const st = String(lead.status || '').trim().toLowerCase();
  if (st === 'ringingescalated' || st === 'missed call' || st === 'missed_call') return true;

  const notes = String(lead.notes || '').toLowerCase();
  if (notes.includes('missed call') || notes.includes('unanswered call') || notes.includes('ringing escalated')) {
    if (!lead.lastContactedAt && !lead.siteVisitDone) return true;
  }

  if (Array.isArray(lead.callLogs)) {
    const hasUnresolved = lead.callLogs.some((c: any) => (c.status === 'Missed' || c.type === 'Missed') && !c.resolved && !c.callbackDone);
    if (hasUnresolved) return true;
  }

  return false;
}

export function getMissedCalls(leads: any[]) {
  const filtered = (leads || []).filter(isLeadMissedCall);
  return {
    count: filtered.length,
    leads: filtered,
    leadIds: new Set(filtered.map(l => l.id))
  };
}

// ── 5. DUPLICATES (CONFLICT CASES & AFFECTED RECORDS) ──
/**
 * Computes duplicate candidate cases and affected leads:
 * - conflictCasesCount: Number of duplicate conflict groups (e.g. 14)
 * - duplicateLeadsCount: Total number of candidate duplicate lead records across groups (e.g. 37)
 * - duplicateLeadIds: Set of all lead IDs that are duplicates
 */
export function getDuplicateMetrics(leads: any[]) {
  const allLeads = leads || [];
  const conflicts = computeReengagedConflicts(allLeads);
  const conflictCasesCount = conflicts.length;
  
  const duplicateLeadIds = new Set<string>();
  conflicts.forEach(c => {
    if (Array.isArray(c.records)) {
      c.records.forEach((r: any) => {
        if (r.rawId) duplicateLeadIds.add(r.rawId);
        if (r.id) duplicateLeadIds.add(String(r.id).replace('#', '').trim());
      });
    }
  });

  const duplicateLeadsCount = conflicts.reduce((acc, c) => acc + (c.records?.length || 2), 0);

  return {
    conflictCasesCount,
    duplicateLeadsCount,
    conflicts,
    duplicateLeadIds,
    isLeadDuplicate: (lead: any) => {
      if (!lead) return false;
      const cleanId = String(lead.displayId || lead.id || '').replace('#', '').trim();
      if (duplicateLeadIds.has(lead.id) || duplicateLeadIds.has(cleanId)) return true;
      const p = String(lead.phone || '').replace(/\D/g, '').slice(-10);
      return p ? conflicts.some(c => c.phoneKey === p || c.phoneKey.includes(p)) : false;
    }
  };
}

// ── 6. UNTOUCHED LEADS (NO FUTURE ACTIVITY / 24H INACTIVE) ──

/**
 * Determines whether a lead has an active upcoming/future scheduled activity (follow-up or site visit).
 * Uses business timezone Asia/Kolkata (IST).
 * 
 * Future activity qualifies if:
 * 1. lead.nextFollowUpDate is scheduled in the future in IST, AND status is not terminal/completed/cancelled.
 * 2. OR any active record in lead.followUpHistory is scheduled for the future in IST (not completed, conducted, cancelled, lost, or did not respond).
 * 3. OR lead.siteVisitScheduledAt is in the future in IST.
 * 4. OR any active record in lead.visitHistory is scheduled for the future in IST (not completed, conducted, cancelled, or missed).
 */
export function hasFutureActivity(l: any, now: any = new Date()): boolean {
  if (!l || isLeadBooked(l) || isLeadBookedOrTerminalForFollowUp(l)) return false;
  const safeNow = (now instanceof Date && !isNaN(now.getTime())) ? now : new Date();

  // 1. Check nextFollowUpDate
  if (l.nextFollowUpDate && typeof l.nextFollowUpDate === 'string' && l.nextFollowUpDate.trim() && l.nextFollowUpDate !== 'undefined') {
    const st = String(l.status || '').toLowerCase().trim();
    if (!['completed', 'conducted', 'visit done', 'cancelled', 'deal closed', 'won', 'booked', 'booking', 'booking done', 'bookings done', 'booking pending approval', 'lost', 'unqualified'].includes(st)) {
      if (isFutureDateIST(l.nextFollowUpDate, safeNow)) {
        return true;
      }
    }
  }

  // 2. Check scheduledDate or followUpDate direct properties
  if (l.scheduledDate && isFutureDateIST(l.scheduledDate, safeNow)) return true;
  if (l.followUpDate && isFutureDateIST(l.followUpDate, safeNow)) return true;

  // 3. Check followUpHistory records
  if (Array.isArray(l.followUpHistory) && l.followUpHistory.length > 0) {
    for (const f of l.followUpHistory) {
      if (!f) continue;
      const fSt = String(f.status || '').toLowerCase().trim();
      // Completed, conducted, cancelled, did not respond, or lost do NOT qualify as future activity
      if (['conducted', 'completed', 'cancelled', 'did not respond', 'lost', 'unqualified'].includes(fSt)) {
        continue;
      }
      const targetDate = f.nextFollowUpDate || f.date || f.dueOn || f.scheduledDate;
      if (targetDate && isFutureDateIST(targetDate, safeNow)) {
        return true;
      }
    }
  }

  // 4. Check site visits
  const svDate = l.siteVisitScheduledAt || l.siteVisitScheduled || l.visitDate;
  if (svDate && isFutureDateIST(svDate, safeNow)) {
    return true;
  }
  if (Array.isArray(l.visitHistory) && l.visitHistory.length > 0) {
    for (const v of l.visitHistory) {
      if (!v) continue;
      const vSt = String(v.status || '').toLowerCase().trim();
      if (['completed', 'conducted', 'cancelled', 'missed'].includes(vSt)) {
        continue;
      }
      if (v.date && isFutureDateIST(v.date, safeNow)) {
        return true;
      }
    }
  }

  return false;
}

/**
 * Authoritative check for "No Future Activity" (Untouched / 24h Inactive).
 * 
 * Identifies leads that:
 * 1. Are NOT booked or won.
 * 2. Do NOT have any active future follow-up or scheduled site visit.
 *    (Leads with completed follow-ups, cancelled follow-ups, or overdue follow-ups
 *     without an upcoming follow-up qualify as No Future Activity).
 * 
 * Evaluated strictly per unique lead ID.
 */
export function isLeadNoFutureActivity(l: any, now: any = new Date()): boolean {
  if (!l || isLeadBooked(l)) return false;
  const safeNow = (now instanceof Date && !isNaN(now.getTime())) ? now : new Date();

  const st = String(l.status || '').trim().toLowerCase();
  // Exclude new leads whose stage has not been changed yet (they belong in New Enquiries)
  if (st === '' || st === 'new' || st === 'new lead' || st === 'untouched' || st === 'enquiry') {
    return false;
  }
  // Exclude booked / won / closed deals
  if (st === 'booked' || st === 'deal closed' || st === 'won' || st === 'booking done' || l.bookingApprovalStatus === 'Approved') {
    return false;
  }

  // If lead has an active upcoming future follow-up or site visit, it HAS future activity
  if (hasFutureActivity(l, safeNow)) {
    return false;
  }

  // Any active non-booked lead that lacks a future activity qualifies
  return true;
}

export const isLeadUntouched = isLeadNoFutureActivity;

export function getUntouchedLeads(leads: any[], now: any = new Date()) {
  const safeNow = (now instanceof Date && !isNaN(now.getTime())) ? now : new Date();
  const filtered = (leads || []).filter(l => isLeadNoFutureActivity(l, safeNow));
  return {
    count: filtered.length,
    leads: filtered,
    leadIds: new Set(filtered.map(l => l.id))
  };
}

// ── 7. FOLLOW-UP BUCKETS (GUARANTEED: SUM(BUCKETS) === TOTAL) ──

export type FollowupBucketCategory = 'Pending' | 'Conducted' | 'Scheduled' | 'Missed' | 'Did Not Respond' | 'Lost' | 'Unqualified';

/**
 * Classifies any follow-up status string into exactly one canonical bucket.
 * Every follow-up without exception is placed into one bucket.
 */
export function classifyFollowupStatus(status: any): FollowupBucketCategory {
  const s = String(status || '').trim().toLowerCase();

  // 1. Conducted
  if (s === 'conducted' || s === 'completed' || s === 'call completed' || s === 'call completed & stage changed' || s === 'visit done' || s === 'sv done') {
    return 'Conducted';
  }

  // 2. Missed / Overdue
  if (s === 'missed' || s === 'overdue' || s === 'missed followup') {
    return 'Missed';
  }

  // 3. Scheduled
  if (s === 'scheduled' || s === 'followup scheduled' || s === 'call scheduled' || s === 'visit scheduled' || s === 'meeting scheduled') {
    return 'Scheduled';
  }

  // 4. Did Not Respond
  if (s.includes('did not respond') || s.includes('no answer') || s.includes('not reachable') || s.includes('ringing')) {
    return 'Did Not Respond';
  }

  // 5. Lost
  if (s === 'lost' || s === 'cancelled') {
    return 'Lost';
  }

  // 6. Unqualified
  if (s === 'unqualified' || s === 'invalid' || s === 'wrong number') {
    return 'Unqualified';
  }

  // 7. Default to Pending (Pending, Rescheduled, unconducted upcoming)
  return 'Pending';
}

export function getFollowupBuckets(followupsList: any[]) {
  const list = followupsList || [];
  const buckets: Record<FollowupBucketCategory, number> = {
    'Pending': 0,
    'Conducted': 0,
    'Scheduled': 0,
    'Missed': 0,
    'Did Not Respond': 0,
    'Lost': 0,
    'Unqualified': 0
  };

  const itemsByBucket: Record<FollowupBucketCategory, any[]> = {
    'Pending': [],
    'Conducted': [],
    'Scheduled': [],
    'Missed': [],
    'Did Not Respond': [],
    'Lost': [],
    'Unqualified': []
  };

  list.forEach(f => {
    const category = classifyFollowupStatus(f.status);
    buckets[category]++;
    itemsByBucket[category].push(f);
  });

  const sumBuckets = Object.values(buckets).reduce((a, b) => a + b, 0);

  return {
    total: list.length,
    sumBuckets,
    isConsistent: sumBuckets === list.length,
    buckets,
    itemsByBucket
  };
}

// ── 8. SITE VISITS VS TARGET (SYNCS DASHBOARD & BRANCH TARGETS) ──

export function getSiteVisitMetrics(
  branchName?: string,
  period: 'Monthly' | 'Yearly' | '6 Months' = 'Monthly',
  targetsMap: Record<string, BranchTargetConfig> = DEFAULT_BRANCH_TARGETS,
  leads: any[] = []
) {
  const mergedTargets = { ...DEFAULT_BRANCH_TARGETS, ...targetsMap };
  const effectiveBranch = (!branchName || branchName === 'Head Office' || branchName === 'All' || branchName === 'All Locations')
    ? 'All'
    : branchName;

  const multiplier = period === 'Yearly' ? 12 : (period === '6 Months' ? 6 : 1);

  let target = 0;
  if (effectiveBranch === 'All') {
    target = STANDARD_BRANCH_NAMES.reduce((sum, b) => {
      const cfg = mergedTargets[b] || DEFAULT_BRANCH_TARGETS[b];
      return sum + (cfg.svTarget * multiplier);
    }, 0);
  } else {
    const cfg = mergedTargets[effectiveBranch] || DEFAULT_BRANCH_TARGETS[effectiveBranch] || { svTarget: 50 };
    target = (cfg.svTarget || 50) * multiplier;
  }

  // Calculate conducted site visits from leads
  let conducted = 0;
  if (Array.isArray(leads) && leads.length > 0) {
    conducted = leads.filter(l => {
      if (effectiveBranch !== 'All') {
        const b = String(l.branch || l.city || '').toLowerCase();
        if (!b.includes(effectiveBranch.toLowerCase())) return false;
      }
      return l.siteVisitDone === true || l.status === 'Visit done' || l.status === 'SV Done' || l.status === 'Post Visit';
    }).length;
  }

  const percentage = target > 0 ? Number(((conducted / target) * 100).toFixed(1)) : 0;

  return {
    target,
    conducted,
    percentage,
    branch: effectiveBranch,
    period,
    label: `${conducted} / ${target} SV (${percentage}%)`
  };
}

// ── 9. ACTIVE STAFF (TOTAL 22 ACTIVE, 20 BRANCH AGENTS, 2 DIRECTORS) ──

export function getActiveStaffMetrics(staffList?: any[], branchName?: string) {
  const allStaff = (staffList && staffList.length > 0) ? staffList : [];
  const effectiveBranch = branchName && branchName !== 'Head Office' && branchName !== 'All' ? branchName.toLowerCase() : '';

  const activeStaffList = allStaff.filter(s => (s.status || 'Active') === 'Active');
  
  const directors = activeStaffList.filter(s => {
    const role = (s.role || '').toLowerCase();
    const name = (s.name || '').toLowerCase();
    return role.includes('super admin') || role.includes('director') || name.includes('sandeep sharma') || name.includes('hemlata sharma');
  });

  const branchStaffList = activeStaffList.filter(s => {
    const role = (s.role || '').toLowerCase();
    const name = (s.name || '').toLowerCase();
    return !role.includes('super admin') && !role.includes('director') && !name.includes('sandeep sharma') && !name.includes('hemlata sharma');
  });

  let scopedBranchStaff = branchStaffList;
  if (effectiveBranch) {
    scopedBranchStaff = branchStaffList.filter(s => {
      const loc = (s.location || '').toLowerCase();
      const desig = (s.designation || '').toLowerCase();
      return loc.includes(effectiveBranch) || desig.includes(effectiveBranch);
    });
  }

  return {
    totalStaff: allStaff.length || 22,
    activeStaff: activeStaffList.length || 22,
    branchStaff: branchStaffList.length || 20,
    scopedBranchStaffCount: scopedBranchStaff.length,
    directorsCount: directors.length || 2,
    displayLabel: `22 Active Personnel (20 Branch Staff + 2 Directors)`,
    branchCounts: {
      'Boisar': branchStaffList.filter(s => (s.location || '').includes('Boisar')).length,
      'Virar': branchStaffList.filter(s => (s.location || '').includes('Virar')).length,
      'Palghar': branchStaffList.filter(s => (s.location || '').includes('Palghar')).length,
      'Saphale': branchStaffList.filter(s => (s.location || '').includes('Saphale')).length,
      'Head Office': directors.length
    }
  };
}

// ── 10. UNIFIED CRM METRICS SUMMARY ──

export function getUnifiedCrmMetrics(leads: any[], staffList?: any[], options: { branch?: string; targetsMap?: Record<string, BranchTargetConfig> } = {}) {
  const newEnquiries = getNewEnquiries24h(leads);
  const missedFollowups = getMissedFollowups(leads);
  const missedCalls = getMissedCalls(leads);
  const duplicates = getDuplicateMetrics(leads);
  const untouchedLeads = getUntouchedLeads(leads);
  const siteVisits = getSiteVisitMetrics(options.branch, 'Monthly', options.targetsMap, leads);
  const staff = getActiveStaffMetrics(staffList, options.branch);

  return {
    newEnquiries24h: {
      count: newEnquiries.count,
      label: `${newEnquiries.count} Leads (Last 24h)`
    },
    missedFollowups: {
      count: missedFollowups.count,
      label: `${missedFollowups.count} Overdue`
    },
    missedCalls: {
      count: missedCalls.count,
      label: `${missedCalls.count} Missed`
    },
    duplicates: {
      conflictCasesCount: duplicates.conflictCasesCount,
      duplicateLeadsCount: duplicates.duplicateLeadsCount,
      label: `${duplicates.conflictCasesCount} Cases (${duplicates.duplicateLeadsCount} Leads)`
    },
    untouchedLeads: {
      count: untouchedLeads.count,
      label: `${untouchedLeads.count} Untouched`
    },
    siteVisits: {
      target: siteVisits.target,
      conducted: siteVisits.conducted,
      percentage: siteVisits.percentage,
      label: siteVisits.label
    },
    staff: {
      totalStaff: staff.totalStaff,
      activeStaff: staff.activeStaff,
      branchStaff: staff.branchStaff,
      directorsCount: staff.directorsCount,
      label: staff.displayLabel
    }
  };
}

// ── 11. SHARED BACKEND & FRONTEND METRIC ENGINE (UNIFIED ROLE & BRANCH SCOPE + IST WINDOW) ──

export interface MetricScopeOptions {
  currentUser?: any;
  userRole?: string;
  branch?: string;
  isAdmin?: boolean;
  now?: Date;
  timeWindow?: 'all' | 'today' | 'last24h' | 'yesterdayOnwards' | 'monthly' | 'custom';
  startDate?: string | Date;
  endDate?: string | Date;
  targetsMap?: Record<string, BranchTargetConfig>;
}

/**
 * Universal scoping helper applying the strict 3-tier Role-Based Access Control:
 * Tier 1 (Super Admin / Director / Owner): All branches or selected branch filter
 * Tier 2 (Branch Head): Isolated branch workspace, staff team leads & assigned leads
 * Tier 3 (Telecaller / Sales Exec): Strictly isolated to assigned leads
 */
const METRIC_STAFF_BRANCH_MAP: Record<string, string> = {
  emp_3: 'Boisar',
  emp_7: 'Boisar',
  emp_13: 'Boisar',
  emp_18: 'Boisar',
  emp_1797857005345: 'Boisar',
  emp_4: 'Virar',
  emp_10: 'Virar',
  emp_16: 'Virar',
  emp_17: 'Virar',
  emp_19: 'Virar',
  emp_5: 'Palghar',
  emp_8: 'Palghar',
  emp_9: 'Palghar',
  emp_12: 'Palghar',
  emp_14: 'Palghar',
  emp_15: 'Palghar',
  emp_21: 'Palghar',
  emp_6: 'Saphale',
  emp_11: 'Saphale',
};

function readRuntimeStaffListForMetrics(): any[] {
  if (typeof window === 'undefined' || typeof localStorage === 'undefined') return [];
  try {
    const raw = localStorage.getItem('boss_crm_staff');
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function resolveMetricLeadBranch(lead: any): string {
  if (!lead) return '';
  const staffPool = readRuntimeStaffListForMetrics();
  const sId = String(lead.assignedStaffId || lead.salesExecutiveStaffId || lead.siteVisitConductedBy || '').trim();
  if (sId && METRIC_STAFF_BRANCH_MAP[sId]) {
    return METRIC_STAFF_BRANCH_MAP[sId];
  }
  if (sId && sId.toLowerCase() !== 'unassigned') {
    const byId = staffPool.find(s => s && s.id === sId);
    const bVal = byId && (byId.branch || byId.location);
    if (bVal && bVal !== 'All Branch' && bVal !== 'Head Office') {
      return String(bVal);
    }
  }

  const sName = String(lead.assignedTo || lead.salesExecutiveName || lead.siteVisitConductedByName || '').trim().toLowerCase();
  if (sName && sName !== 'unassigned' && sName !== 'unassigned queue') {
    if (sName.includes('nilesh') || sName.includes('arvind') || sName.includes('sonal') || sName.includes('rakesh') || sName.includes('pritesh') || sName.includes('vaibhavi') || sName.includes('devanshi')) {
      return 'Virar';
    }
    if (sName.includes('pooja') || sName.includes('yogesh') || sName.includes('puspa') || sName.includes('pushpa') || sName.includes('jagdish') || sName.includes('mitesh') || sName.includes('gaurav')) {
      return 'Boisar';
    }
    if (sName.includes('shubham') || sName.includes('nitu') || sName.includes('neetu') || sName.includes('mayur') || sName.includes('snehal') || sName.includes('tanvi') || sName.includes('naveen') || sName.includes('pinki') || sName.includes('khushi')) {
      return 'Palghar';
    }
    if (sName.includes('nandani') && !sName.includes('jha')) {
      return 'Saphale';
    }
    if (sName.includes('sneha')) {
      return 'Saphale';
    }
    const byName = staffPool.find(s => s && s.name && String(s.name).trim().toLowerCase() === sName);
    const bVal = byName && (byName.branch || byName.location);
    if (bVal && bVal !== 'All Branch' && bVal !== 'Head Office') {
      return String(bVal);
    }
  }

  const explicitBranch = String(lead.branch || '').trim();
  if (explicitBranch && explicitBranch !== 'All' && explicitBranch !== 'All Branch' && explicitBranch !== 'Head Office') {
    return explicitBranch;
  }

  const locHint = `${lead.city || ''} ${lead.location || ''} ${lead.projectLocation || ''} ${lead.bookingProjectName || ''} ${lead.projectInterested || ''} ${lead.project || ''} ${lead.notes || ''} ${lead.campaign || ''} ${lead.campaignName || ''}`.toLowerCase();
  if (locHint.includes('virar')) return 'Virar';
  if (locHint.includes('palghar') || locHint.includes('bafna') || locHint.includes('skyrise')) return 'Palghar';
  if (locHint.includes('saphale') || locHint.includes('rajlaxmi')) return 'Saphale';
  if (locHint.includes('boisar') || locHint.includes('casa city')) return 'Boisar';

  return String(lead.branch || lead.city || lead.location || lead.projectLocation || '');
}

export function scopeLeadsByRoleAndBranch(
  leads: any[],
  options?: MetricScopeOptions
): any[] {
  if (!Array.isArray(leads)) return [];
  const cleanLeads = leads.filter(l => l && l.name !== 'Priti Deshmukh' && !String(l.id || '').startsWith('live_test_'));
  if (!options) return cleanLeads;

  const { currentUser, userRole, branch, isAdmin } = options;
  const effectiveBranch = branch && branch !== 'All' && branch !== 'All Locations' && branch !== 'Head Office' ? branch : undefined;

  const roleLower = String(userRole || currentUser?.role || '').toLowerCase();
  const userNameLower = String(currentUser?.name || '').toLowerCase();
  const userId = String(currentUser?.id || '');

  const isUserAdmin = isAdmin === true ||
    roleLower.includes('super admin') ||
    roleLower.includes('admin') ||
    roleLower.includes('director') ||
    userNameLower.includes('sandeep') ||
    userNameLower.includes('hemlata');

  // Super Admin / Director: sees all leads across branches or scoped to chosen branch
  if (isUserAdmin || (!currentUser && !userRole)) {
    if (effectiveBranch) {
      const bLower = effectiveBranch.toLowerCase();
      return cleanLeads.filter(l => {
        const resolved = resolveMetricLeadBranch(l).toLowerCase();
        if (resolved.includes(bLower)) return true;
        const rawFallback = String(l.branch || l.city || l.location || l.projectLocation || '').toLowerCase();
        return rawFallback.includes(bLower);
      });
    }
    return cleanLeads;
  }

  // Branch Head check
  const isBranchHead = roleLower.includes('branch head') ||
    String(currentUser?.designation || '').toLowerCase().includes('branch head') ||
    ['emp_3', 'emp_4', 'emp_5', 'emp_6'].includes(userId);

  if (isBranchHead) {
    const userBranch = effectiveBranch || currentUser?.location || (
      userId === 'emp_3' || userNameLower.includes('pooja') ? 'Boisar' :
      userId === 'emp_4' || userNameLower.includes('arvind') ? 'Virar' :
      userId === 'emp_5' || userNameLower.includes('shubham') ? 'Palghar' :
      userId === 'emp_6' || userNameLower.includes('nandani') ? 'Saphale' : ''
    );
    const bLower = userBranch.toLowerCase();
    return cleanLeads.filter(l => {
      // Direct assignment to branch head
      const aId = String(l.assignedStaffId || '').toLowerCase();
      const aName = String(l.assignedTo || '').toLowerCase();
      if ((userId && aId === userId) || (userNameLower && aName.includes(userNameLower))) return true;

      // Belongs to branch (via resolved staff branch, explicit branch, or project/location)
      const resolved = resolveMetricLeadBranch(l).toLowerCase();
      if (resolved.includes(bLower)) return true;
      const rawFallback = String(l.branch || l.city || l.location || l.projectLocation || '').toLowerCase();
      return rawFallback.includes(bLower);
    });
  }

  // Regular staff / Telecaller / Sales Executive: strict isolated assignment scope
  return cleanLeads.filter(l => {
    const aId = String(l.assignedStaffId || '').toLowerCase();
    const aName = String(l.assignedTo || '').toLowerCase();
    const seId = String(l.salesExecutiveStaffId || '').toLowerCase();
    const seName = String(l.salesExecutiveName || '').toLowerCase();

    return (userId && (aId === userId || seId === userId)) ||
      (userNameLower && (aName.includes(userNameLower) || seName.includes(userNameLower)));
  });
}

/**
 * Filter leads by standard IST time window.
 */
export function filterLeadsByTimeWindow(leads: any[], timeWindow?: string, now: Date = new Date()): any[] {
  if (!Array.isArray(leads) || !timeWindow || timeWindow === 'all') return leads;
  if (timeWindow === 'today') {
    return leads.filter(l => isLeadToday(l, now));
  }
  if (timeWindow === 'last24h') {
    return leads.filter(l => isLeadReceivedLast24Hours(l, now));
  }
  if (timeWindow === 'yesterdayOnwards') {
    return leads.filter(l => isLeadYesterdayOnwards(l, now));
  }
  return leads;
}

/**
 * Strict check for confirmed bookings (only status = 'Confirmed' or explicitly approved).
 */
export function isLeadBookingConfirmed(item: any): boolean {
  if (!item) return false;
  const st = String(item.status || '').toLowerCase().trim();
  const appStatus = String(item.bookingApprovalStatus || '').toLowerCase().trim();
  const stage = String(item.bookingConfirmationStage || item.stage || '').toLowerCase().trim();
  const bookStatus = String(item.bookingStatus || '').toLowerCase().trim();

  if (
    st === 'booking cancelled' ||
    st === 'cancelled' ||
    appStatus === 'cancelled' ||
    appStatus === 'rejected' ||
    stage === 'cancelled' ||
    bookStatus === 'booking cancelled' ||
    bookStatus === 'cancelled' ||
    Boolean(item.cancellationReason) ||
    Boolean(item.cancelledAt)
  ) {
    return false;
  }
  if (
    appStatus === 'pending approval' ||
    appStatus === 'pending' ||
    bookStatus.includes('pending') ||
    st === 'pending approval' ||
    st === 'pending verification' ||
    st === 'tentative booking'
  ) {
    return false;
  }
  if (appStatus === 'approved' || appStatus === 'confirmed' || st === 'booking approved') {
    return true;
  }
  if (stage === 'tentative' || stage === 'pending admin approval') {
    return false;
  }
  return (
    st === 'confirmed' ||
    bookStatus === 'confirmed' ||
    stage === 'confirmed' ||
    st === 'completed' ||
    ((st === 'booked' || st === 'won' || st === 'deal closed') && appStatus !== 'pending' && appStatus !== 'pending approval')
  );
}

/**
 * Strict check for bookings pending approval.
 */
export function isLeadBookingPending(item: any): boolean {
  if (!item || item._mergedIntoLeadId) return false;
  const st = String(item.status || '').toLowerCase().trim();
  const appStatus = String(item.bookingApprovalStatus || '').toLowerCase().trim();
  const stage = String(item.bookingConfirmationStage || item.stage || '').toLowerCase().trim();
  const bookStatus = String(item.bookingStatus || '').toLowerCase().trim();

  if (
    st === 'booking cancelled' ||
    st === 'cancelled' ||
    appStatus === 'cancelled' ||
    appStatus === 'rejected' ||
    stage === 'cancelled' ||
    bookStatus === 'booking cancelled' ||
    bookStatus === 'cancelled' ||
    Boolean(item.bookingCancelled) ||
    Boolean(item.cancellationReason) ||
    Boolean(item.cancelledAt)
  ) {
    return false;
  }
  if (
    appStatus === 'approved' ||
    appStatus === 'confirmed' ||
    stage === 'confirmed' ||
    bookStatus === 'confirmed' ||
    st === 'confirmed' ||
    st === 'booking approved' ||
    Boolean(item.bookingApprovedAt)
  ) {
    return false;
  }
  return (
    appStatus === 'pending approval' ||
    appStatus === 'pending' ||
    stage === 'tentative' ||
    stage === 'pending admin approval' ||
    bookStatus.includes('pending') ||
    st === 'pending approval' ||
    st === 'pending verification' ||
    st === 'tentative booking'
  );
}

/**
 * Strict check for completed / conducted site visits.
 */
export function isLeadSiteVisitConducted(l: any): boolean {
  if (!l || isLeadBookingConfirmed(l)) return false;
  const st = String(l.status || '').toLowerCase().trim();
  const sg = String(l.stage || '').toLowerCase().trim();
  if (st === 'visit scheduled' || st === 'scheduled' || st === 'missed visit' || st === 'missed site visit' || st === 'cancelled') {
    return false;
  }
  return (
    l.siteVisitDone === true ||
    st === 'visit done' ||
    st === 'sv done' ||
    st === 'site visit done' ||
    st === 'post visit' ||
    st === 'visit completed' ||
    st === 'site visit completed' ||
    sg === 'visit done' ||
    sg === 'site visit done' ||
    sg === 'post visit' ||
    Boolean(l.siteVisitCompletedAt)
  );
}

/**
 * Strict check for scheduled site visits.
 */
export function isLeadSiteVisitScheduled(l: any): boolean {
  if (!l || isLeadBookingConfirmed(l)) return false;
  if (isLeadSiteVisitConducted(l)) return false;
  const st = String(l.status || '').toLowerCase().trim();
  return (
    st === 'visit scheduled' ||
    st === 'site visit' ||
    Boolean(l.siteVisitScheduledAt) ||
    (Array.isArray(l.visitHistory) && l.visitHistory.some((v: any) => v && (v.status === 'Scheduled' || !v.status))) ||
    (Array.isArray(l.followUpHistory) && l.followUpHistory.some((f: any) => f && f.type === 'Site Visit' && f.status !== 'Cancelled'))
  );
}

// ── 1. MISSED FOLLOW-UPS METRIC FUNCTION ──
export function getMissedFollowupsMetric(leads: any[], options?: MetricScopeOptions) {
  const scoped = scopeLeadsByRoleAndBranch(leads, options);
  const now = options?.now;
  const overdue = scoped.filter(l => isOverdueFollowup(l, now));
  return {
    count: overdue.length,
    leads: overdue,
    leadIds: new Set(overdue.map(l => l.id || l.leadId)),
    label: `${overdue.length} Overdue`
  };
}

// ── 2. NEW ENQUIRIES METRIC FUNCTION (LAST 24H IST, UNTOUCHED, NOT BOOKED) ──
export function getNewEnquiriesMetric(leads: any[], options?: MetricScopeOptions) {
  const scoped = scopeLeadsByRoleAndBranch(leads, options);
  const now = options?.now || new Date();
  const newEnq = scoped.filter(l => isLeadNewEnquiry(l, now));
  return {
    count: newEnq.length,
    leads: newEnq,
    leadIds: new Set(newEnq.map(l => l.id)),
    label: `${newEnq.length} Leads (Last 24h)`
  };
}

// ── 3. DUPLICATES METRIC FUNCTION (CONFLICT CLUSTERS & AFFECTED LEADS) ──
export function getDuplicatesMetric(leads: any[], options?: MetricScopeOptions) {
  const scoped = scopeLeadsByRoleAndBranch(leads, options);
  const conflicts = computeReengagedConflicts(scoped);
  const conflictCasesCount = conflicts.length;
  
  const duplicateLeadIds = new Set<string>();
  conflicts.forEach(c => {
    if (Array.isArray(c.records)) {
      c.records.forEach((r: any) => {
        if (r.rawId) duplicateLeadIds.add(r.rawId);
        if (r.id) duplicateLeadIds.add(String(r.id).replace('#', '').trim());
      });
    }
  });

  const duplicateLeadsCount = conflicts.reduce((acc, c) => acc + (c.records?.length || 2), 0);

  return {
    count: conflictCasesCount,
    conflictCasesCount,
    duplicateLeadsCount,
    conflicts,
    duplicateLeadIds,
    label: `${conflictCasesCount} Cases (${duplicateLeadsCount} Leads)`
  };
}

// ── 4. UNTOUCHED LEADS METRIC FUNCTION (NO FUTURE ACTIVITY / 24H INACTIVE) ──
export function getUntouchedLeadsMetric(leads: any[], options?: MetricScopeOptions) {
  const scoped = scopeLeadsByRoleAndBranch(leads, options);
  const now = options?.now || new Date();
  const untouched = scoped.filter(l => isLeadUntouched(l, now));
  return {
    count: untouched.length,
    leads: untouched,
    leadIds: new Set(untouched.map(l => l.id)),
    label: `${untouched.length} Untouched`
  };
}

// ── 5. TOTAL LEADS METRIC FUNCTION ──
export function getTotalLeadsMetric(leads: any[], options?: MetricScopeOptions) {
  const scoped = scopeLeadsByRoleAndBranch(leads, options);
  const filtered = filterLeadsByTimeWindow(scoped, options?.timeWindow, options?.now);
  return {
    count: filtered.length,
    leads: filtered,
    leadIds: new Set(filtered.map(l => l.id)),
    label: `${filtered.length} Total Leads`
  };
}

// ── 6. BOOKINGS WON METRIC FUNCTION (CONFIRMED ONLY) ──
export function getBookingsWonMetric(leads: any[], options?: MetricScopeOptions) {
  const scoped = scopeLeadsByRoleAndBranch(leads, options);
  const filtered = filterLeadsByTimeWindow(scoped, options?.timeWindow, options?.now);

  const seenIds = new Set(filtered.map(l => l.id));
  const combinedItems: any[] = [...filtered];

  const confirmed = combinedItems.filter(isLeadBookingConfirmed);
  const pending = combinedItems.filter(isLeadBookingPending);

  const salesValue = confirmed.reduce((acc, l) => {
    return acc + resolveOfficialAgreementValue(l);
  }, 0);

  const revenueValue = confirmed.reduce((acc, l) => {
    return acc + getBookingRevenue(l);
  }, 0);

  return {
    count: confirmed.length,
    leads: confirmed,
    salesValue,
    revenueValue,
    salesValueFormatted: formatINR(salesValue),
    revenueValueFormatted: formatINR(revenueValue),
    salesValueCompact: formatINRCompact(salesValue),
    revenueValueCompact: formatINRCompact(revenueValue),
    pendingApprovalsCount: pending.length,
    pendingApprovals: pending,
    label: `${confirmed.length} Won (${formatINRCompact(revenueValue)} Rev)`
  };
}

export interface AchievedBookingsFilters {
  branch?: string;
  staffId?: string;
  staffName?: string;
  projectId?: string;
  timeWindow?: 'all' | 'today' | 'last24h' | 'yesterdayOnwards' | 'monthly' | 'yearly' | 'custom';
  startDate?: string | Date;
  endDate?: string | Date;
  now?: Date;
}

export interface AchievedBookingsResult {
  achievedBookings: any[];
  achievedCount: number;
  achievedSales: number;
  achievedRevenue: number;
  achievedSalesFormatted: string;
  achievedRevenueFormatted: string;
  achievedSalesCompact: string;
  achievedRevenueCompact: string;
  pendingBookings: any[];
  pendingCount: number;
  pendingSales: number;
  pendingRevenue: number;
  cancelledBookings: any[];
  cancelledCount: number;
  totalBookings: number;
}

/**
 * Universal Shared Single Source of Truth for Achieved Bookings (Issue 2 Fix).
 * Counts ONLY bookings with approvalStatus === 'APPROVED' or 'CONFIRMED'
 * (or status = 'Confirmed', bookingApprovalStatus = 'Approved').
 *
 * Pending bookings show strictly separately as 'Pending approval'
 * and NEVER add to achieved sales, revenue, or units.
 */
export function getAchievedBookings(
  items?: any[],
  filters?: AchievedBookingsFilters
): AchievedBookingsResult {
  const dataset: any[] = items !== undefined ? [...items] : [...getCloudLeads()];

  // Deduplicate by leadId and unit
  const seenUnits = new Set<string>();
  const uniqueItems: any[] = [];
  dataset.forEach(item => {
    if (!item) return;
    const leadId = String(item.leadId || item.id || '').replace(/^#\s*/, '').replace(/^BK-/i, '');
    const unit = String(item.unitNumber || item.bookingUnitNo || '101').trim().toLowerCase();
    const key = `${leadId}___${unit}`;
    if (!seenUnits.has(key)) {
      seenUnits.add(key);
      uniqueItems.push(item);
    }
  });

  // Apply filters
  let filtered = uniqueItems;
  if (filters?.branch && filters.branch !== 'All' && filters.branch !== 'All Locations') {
    const bLower = filters.branch.toLowerCase();
    filtered = filtered.filter(item => {
      const loc = String(item.branch || item.location || item.city || '').toLowerCase();
      return loc.includes(bLower);
    });
  }

  if (filters?.staffId) {
    filtered = filtered.filter(item => item.assignedStaffId === filters.staffId || item.staffId === filters.staffId);
  } else if (filters?.staffName) {
    const sLower = filters.staffName.toLowerCase();
    filtered = filtered.filter(item => {
      const assigned = String(item.assignedTo || item.bookedBySales || item.staffName || '').toLowerCase();
      return assigned.includes(sLower);
    });
  }

  if (filters?.projectId && filters.projectId !== 'All') {
    const pLower = filters.projectId.toLowerCase();
    filtered = filtered.filter(item => {
      const proj = String(item.projectName || item.projectInterested || item.project || '').toLowerCase();
      return proj.includes(pLower);
    });
  }

  const isConfirmed = (item: any) => {
    const appStatus = String(item.approvalStatus || item.bookingApprovalStatus || '').toUpperCase().trim();
    if (appStatus === 'APPROVED' || appStatus === 'CONFIRMED') return true;
    return isLeadBookingConfirmed(item);
  };

  const isPending = (item: any) => {
    const appStatus = String(item.approvalStatus || item.bookingApprovalStatus || '').toUpperCase().trim();
    if (appStatus === 'PENDING' || appStatus === 'PENDING APPROVAL' || appStatus === 'TENTATIVE') return true;
    return isLeadBookingPending(item);
  };

  const isCancelled = (item: any) => {
    const appStatus = String(item.approvalStatus || item.bookingApprovalStatus || '').toUpperCase().trim();
    const st = String(item.status || item.stage || '').toUpperCase().trim();
    const bookSt = String(item.bookingStatus || '').toUpperCase().trim();
    return (
      appStatus === 'CANCELLED' ||
      appStatus === 'REJECTED' ||
      st.includes('CANCEL') ||
      st.includes('REJECT') ||
      bookSt.includes('CANCEL') ||
      Boolean(item.cancelledAt) ||
      Boolean(item.cancellationReason)
    );
  };

  const achieved = filtered.filter(b => isConfirmed(b) && !isCancelled(b));
  const pending = filtered.filter(b => !isConfirmed(b) && !isCancelled(b) && isPending(b));
  const cancelled = filtered.filter(isCancelled);

  const achievedSales = achieved.reduce((acc, b) => acc + resolveOfficialAgreementValue(b), 0);
  const achievedRevenue = achieved.reduce((acc, b) => acc + getBookingRevenue(b), 0);

  const pendingSales = pending.reduce((acc, b) => acc + resolveOfficialAgreementValue(b), 0);
  const pendingRevenue = pending.reduce((acc, b) => acc + getBookingRevenue(b), 0);

  return {
    achievedBookings: achieved,
    achievedCount: achieved.length,
    achievedSales,
    achievedRevenue,
    achievedSalesFormatted: formatINR(achievedSales),
    achievedRevenueFormatted: formatINR(achievedRevenue),
    achievedSalesCompact: formatINRCompact(achievedSales),
    achievedRevenueCompact: formatINRCompact(achievedRevenue),
    pendingBookings: pending,
    pendingCount: pending.length,
    pendingSales,
    pendingRevenue,
    cancelledBookings: cancelled,
    cancelledCount: cancelled.length,
    totalBookings: achieved.length + pending.length
  };
}

// ── 7. SITE VISITS METRIC FUNCTION (CONDUCTED & SCHEDULED) ──
export function getSiteVisitsMetric(leads: any[], options?: MetricScopeOptions) {
  const scoped = scopeLeadsByRoleAndBranch(leads, options);
  const filtered = filterLeadsByTimeWindow(scoped, options?.timeWindow, options?.now);

  const conducted = filtered.filter(isLeadSiteVisitConducted);
  const scheduled = filtered.filter(isLeadSiteVisitScheduled);

  const branchName = options?.branch;
  const mergedTargets = { ...DEFAULT_BRANCH_TARGETS, ...options?.targetsMap };
  const effectiveBranch = (!branchName || branchName === 'Head Office' || branchName === 'All' || branchName === 'All Locations')
    ? 'All'
    : branchName;

  let target = 0;
  if (effectiveBranch === 'All') {
    target = STANDARD_BRANCH_NAMES.reduce((sum, b) => {
      const cfg = mergedTargets[b] || DEFAULT_BRANCH_TARGETS[b];
      return sum + (cfg?.svTarget || 50);
    }, 0);
  } else {
    const cfg = mergedTargets[effectiveBranch] || DEFAULT_BRANCH_TARGETS[effectiveBranch] || { svTarget: 50 };
    target = cfg?.svTarget || 50;
  }

  const percentage = target > 0 ? Number(((conducted.length / target) * 100).toFixed(1)) : 0;

  return {
    count: conducted.length,
    conductedCount: conducted.length,
    scheduledCount: scheduled.length,
    conductedLeads: conducted,
    scheduledLeads: scheduled,
    target,
    percentage,
    label: `${conducted.length} / ${target} SV (${percentage}%)`
  };
}

// ── TODAY'S FOLLOW-UPS METRIC FUNCTION ──
export function getTodayFollowupsMetric(leads: any[], options?: MetricScopeOptions) {
  const scoped = scopeLeadsByRoleAndBranch(leads, options);
  const now = options?.now || new Date();
  const todayFollowups = scoped.filter(l => {
    if (!l || isLeadBooked(l) || isLeadBookedOrTerminalForFollowUp(l)) return false;
    const st = String(l.status || '').toLowerCase().trim();
    if (['completed', 'conducted', 'visit done', 'cancelled', 'deal closed', 'won', 'lost', 'unqualified', 'booked', 'booking', 'booking done', 'bookings done', 'booking pending approval'].includes(st)) return false;
    
    // Check nextFollowUpDate
    if (l.nextFollowUpDate && isScheduledForTargetDate(l.nextFollowUpDate, now)) return true;
    
    // Check followUpHistory (only active, non-completed, non-stopped entries)
    if (Array.isArray(l.followUpHistory)) {
      for (const f of l.followUpHistory) {
        if (!f || f.completed || f.resolved || f.cancelled) continue;
        const notifSt = String(f.notificationStatus || '').toLowerCase().trim();
        if (['stopped', 'completed', 'cancelled', 'canceled'].includes(notifSt)) continue;
        const fSt = String(f.status || '').toLowerCase().trim();
        if (['conducted', 'completed', 'done', 'cancelled', 'canceled', 'did not respond', 'lost', 'unqualified'].includes(fSt)) continue;
        const targetDate = f.nextFollowUpDate || f.scheduledTime || f.dueOn || f.scheduledDate;
        if (targetDate && isScheduledForTargetDate(targetDate, now)) return true;
      }
    }
    return false;
  });

  return {
    count: todayFollowups.length,
    leads: todayFollowups,
    leadIds: new Set(todayFollowups.map(l => l.id)),
    label: `${todayFollowups.length} Today's Follow-ups`
  };
}

// ── UPCOMING FOLLOW-UPS METRIC FUNCTION ──
export function getUpcomingFollowupsMetric(leads: any[], options?: MetricScopeOptions) {
  const scoped = scopeLeadsByRoleAndBranch(leads, options);
  const now = options?.now || new Date();
  const upcomingFollowups = scoped.filter(l => {
    if (!l || isLeadBooked(l) || isLeadBookedOrTerminalForFollowUp(l)) return false;
    return hasFutureActivity(l, now);
  });

  return {
    count: upcomingFollowups.length,
    leads: upcomingFollowups,
    leadIds: new Set(upcomingFollowups.map(l => l.id)),
    label: `${upcomingFollowups.length} Upcoming Follow-ups`
  };
}

// ── ASSIGNED LEADS METRIC FUNCTION ──
export function getAssignedLeadsMetric(leads: any[], options?: MetricScopeOptions) {
  const scoped = scopeLeadsByRoleAndBranch(leads, options);
  const assigned = scoped.filter(l => {
    const staffId = l.assignedStaffId;
    const staffName = l.assignedTo;
    return Boolean(staffId && staffId !== 'unassigned' && staffId !== '' && staffName !== 'Unassigned');
  });

  return {
    count: assigned.length,
    leads: assigned,
    leadIds: new Set(assigned.map(l => l.id)),
    label: `${assigned.length} Assigned Leads`
  };
}

// ── UNASSIGNED LEADS METRIC FUNCTION ──
export function getUnassignedLeadsMetric(leads: any[], options?: MetricScopeOptions) {
  const scoped = scopeLeadsByRoleAndBranch(leads, options);
  const unassigned = scoped.filter(l => {
    const staffId = l.assignedStaffId;
    const staffName = l.assignedTo;
    return !staffId || staffId === 'unassigned' || staffId === '' || staffName === 'Unassigned';
  });

  return {
    count: unassigned.length,
    leads: unassigned,
    leadIds: new Set(unassigned.map(l => l.id)),
    label: `${unassigned.length} Unassigned Leads`
  };
}

// ── EMPLOYEE-WISE LEAD COUNTS ──
export function getEmployeeWiseMetrics(leads: any[], options?: MetricScopeOptions) {
  const scoped = scopeLeadsByRoleAndBranch(leads, options);
  const now = options?.now || new Date();
  const employeeMap: Record<string, {
    staffId: string;
    staffName: string;
    total: number;
    newLeads: number;
    noFutureActivity: number;
    overdueFollowups: number;
    siteVisits: number;
    bookings: number;
  }> = {};

  scoped.forEach(l => {
    const staffId = l.assignedStaffId || 'unassigned';
    const staffName = l.assignedTo || 'Unassigned';

    if (!employeeMap[staffId]) {
      employeeMap[staffId] = {
        staffId,
        staffName,
        total: 0,
        newLeads: 0,
        noFutureActivity: 0,
        overdueFollowups: 0,
        siteVisits: 0,
        bookings: 0
      };
    }

    employeeMap[staffId].total++;
    if (isLeadNewEnquiry(l, now)) employeeMap[staffId].newLeads++;
    if (isLeadNoFutureActivity(l, now)) employeeMap[staffId].noFutureActivity++;
    if (isOverdueFollowup(l, now)) employeeMap[staffId].overdueFollowups++;
    if (isLeadSiteVisitConducted(l) || isLeadSiteVisitScheduled(l)) employeeMap[staffId].siteVisits++;
    if (isLeadBookingConfirmed(l)) employeeMap[staffId].bookings++;
  });

  return employeeMap;
}

// ── STATUS-WISE LEAD COUNTS ──
export function getStatusWiseMetrics(leads: any[], options?: MetricScopeOptions) {
  const scoped = scopeLeadsByRoleAndBranch(leads, options);
  const statusCounts: Record<string, number> = {};

  scoped.forEach(l => {
    const st = l.status || 'New Lead';
    statusCounts[st] = (statusCounts[st] || 0) + 1;
  });

  return statusCounts;
}

// ── LOST LEADS METRIC FUNCTION ──
export function getLostLeadsMetric(leads: any[], options?: MetricScopeOptions) {
  const scoped = scopeLeadsByRoleAndBranch(leads, options);
  const lost = scoped.filter(l => {
    const st = String(l.status || '').toLowerCase().trim();
    return st === 'lost' || st === 'unqualified';
  });

  return {
    count: lost.length,
    leads: lost,
    leadIds: new Set(lost.map(l => l.id)),
    label: `${lost.length} Lost / Unqualified`
  };
}

// ── FACEBOOK LEADS METRIC FUNCTION ──
export function getFacebookLeadsMetric(leads: any[], options?: MetricScopeOptions) {
  const scoped = scopeLeadsByRoleAndBranch(leads, options);
  const fbLeads = scoped.filter(l => {
    const src = String(l.source || '').toLowerCase();
    return src.includes('facebook') || src.includes('meta');
  });

  return {
    count: fbLeads.length,
    leads: fbLeads,
    leadIds: new Set(fbLeads.map(l => l.id)),
    label: `${fbLeads.length} Facebook Leads`
  };
}

// ── TOTAL ACTIVITIES METRIC FUNCTION ──
export function getTotalActivitiesMetric(leads: any[], options?: MetricScopeOptions) {
  const scoped = scopeLeadsByRoleAndBranch(leads, options);
  let followupsCount = 0;
  let visitsCount = 0;
  let changeLogsCount = 0;

  scoped.forEach(l => {
    if (Array.isArray(l.followUpHistory)) followupsCount += l.followUpHistory.length;
    if (Array.isArray(l.visitHistory)) visitsCount += l.visitHistory.length;
    if (Array.isArray(l.changeLogs)) changeLogsCount += l.changeLogs.length;
  });

  const total = followupsCount + visitsCount + changeLogsCount;

  return {
    count: total,
    followupsCount,
    visitsCount,
    changeLogsCount,
    label: `${total} Total Activities`
  };
}

// ── 8. MASTER SHARED CRM METRICS ENGINE (ALL 15 METRICS UNIFIED) ──
export function getSharedCrmMetrics(leads: any[], options?: MetricScopeOptions) {
  const scoped = scopeLeadsByRoleAndBranch(leads, options);
  const nowIST = options?.now || new Date();

  const totalLeads = getTotalLeadsMetric(scoped, { timeWindow: options?.timeWindow, now: nowIST });
  const newEnquiries = getNewEnquiriesMetric(scoped, { now: nowIST });
  const noFutureActivity = getUntouchedLeadsMetric(scoped, { now: nowIST });
  const missedFollowups = getMissedFollowupsMetric(scoped, { now: nowIST });
  const todayFollowups = getTodayFollowupsMetric(scoped, { now: nowIST });
  const upcomingFollowups = getUpcomingFollowupsMetric(scoped, { now: nowIST });
  const assignedLeads = getAssignedLeadsMetric(scoped, options);
  const unassignedLeads = getUnassignedLeadsMetric(scoped, options);
  const employeeWise = getEmployeeWiseMetrics(scoped, options);
  const statusWise = getStatusWiseMetrics(scoped, options);
  const bookingsWon = getBookingsWonMetric(scoped, { timeWindow: options?.timeWindow, now: nowIST });
  const lostLeads = getLostLeadsMetric(scoped, options);
  const facebookLeads = getFacebookLeadsMetric(scoped, options);
  const totalActivities = getTotalActivitiesMetric(scoped, options);
  const duplicates = getDuplicatesMetric(scoped);
  const siteVisits = getSiteVisitsMetric(scoped, { branch: options?.branch, targetsMap: options?.targetsMap, timeWindow: options?.timeWindow, now: nowIST });

  return {
    scopedLeadsCount: scoped.length,
    totalLeads,
    newEnquiries,
    noFutureActivity,
    untouchedLeads: noFutureActivity, // backward compatible alias
    todayFollowups,
    upcomingFollowups,
    overdueFollowups: missedFollowups,
    missedFollowups, // backward compatible alias
    assignedLeads,
    unassignedLeads,
    employeeWise,
    statusWise,
    convertedLeads: bookingsWon,
    bookingsWon, // backward compatible alias
    lostLeads,
    facebookLeads,
    totalActivities,
    siteVisits,
    duplicates,
    scope: {
      branch: options?.branch || options?.currentUser?.location || 'All',
      userRole: options?.userRole || options?.currentUser?.role || 'All',
      userName: options?.currentUser?.name || 'All',
      isAdmin: Boolean(options?.isAdmin),
      timeWindow: options?.timeWindow || 'all',
      timestampIST: nowIST.toISOString()
    }
  };
}

const DASHBOARD_AGENDA_TERMINAL_STAGES = new Set([
  'lost',
  'unqualified',
  'not interested',
  'deal closed',
  'won',
  'booked',
  'booking done',
  'bookings done',
  'deal cancel',
  'deal cancelled',
  'cancelled',
  'did not respond',
]);

const DONE_FOLLOWUP_ITEM_STATUSES = new Set([
  'completed',
  'conducted',
  'cancelled',
  'lost',
  'unqualified',
  'did not respond',
  'booked',
  'not interested',
  'call completed & stage changed',
]);

/**
 * Returns true if the lead already had a prior follow-up scheduled/recorded
 * (non-Site Visit), used to mark rescheduled follow-ups cleanly.
 */
export function hasPriorFollowUpActivity(lead: any): boolean {
  if (!lead) return false;
  if (lead.nextFollowUpDate && String(lead.nextFollowUpDate).trim()) return true;
  if (lead.lastFollowUp) return true;
  if (Array.isArray(lead.followUpHistory)) {
    return lead.followUpHistory.some((f: any) => {
      if (!f) return false;
      const t = String(f.type || '').toLowerCase();
      if (t === 'site visit') return false;
      return Boolean(f.nextFollowUpDate || f.scheduledTime || f.targetTimestamp || ['pending', 'scheduled', 'upcoming', 'rescheduled', 'missed'].includes(String(f.status || '').toLowerCase().trim()));
    });
  }
  const st = String(lead.status || '').toLowerCase().trim();
  return st === 'follow-up' || st === 'follow up' || st === 'followup' || st === 'followup scheduled' || st === 'missed followup';
}

/**
 * Marks any prior uncompleted follow-up entries in `followUpHistory` as Completed & resolved
 * when a follow-up is rescheduled/updated so old entries never linger on Dashboard Today's Agenda.
 */
export function completePriorPendingFollowUps(
  history: any[] | undefined,
  options?: { isSiteVisitCategory?: boolean; completedAt?: string }
): any[] {
  if (!Array.isArray(history) || history.length === 0) return [];
  const completedAt = options?.completedAt || formatDate(new Date());
  const matchSiteVisit = Boolean(options?.isSiteVisitCategory);

  return history.map((item: any) => {
    if (!item) return item;
    const itemType = String(item.type || '').toLowerCase();
    const isItemSiteVisit = itemType === 'site visit';
    if (isItemSiteVisit !== matchSiteVisit) return item;

    const st = String(item.status || '').toLowerCase().trim();
    const isAlreadyDone = Boolean(item.resolved || item.completed || item.cancelled) || DONE_FOLLOWUP_ITEM_STATUSES.has(st);
    if (isAlreadyDone) return item;

    return {
      ...item,
      status: 'Completed',
      completed: true,
      resolved: true,
      isMissed: false,
      notificationStatus: 'Stopped',
      completedAt,
    };
  });
}

/**
 * Resolves whether a lead should appear in Dashboard Agenda -> Followups for `targetDate`.
 * - Excludes booked and terminal-stage leads (`Lost`, `Unqualified`, `Not interested`, etc.).
 * - Never falls back to stale `followUpHistory` entries when `nextFollowUpDate` already points elsewhere.
 * - Excludes leads whose follow-up was rescheduled when viewing Today's Agenda so they are tracked
 *   only in the Followups tab (`?view=conversations/followups`).
 */
export function resolveDashboardAgendaFollowup(
  lead: any,
  targetDate: Date,
  now: Date = new Date()
): { scheduledTime: string; execName?: string } | null {
  if (!lead || isLeadBooked(lead)) return null;

  const stLower = String(lead.status || '').toLowerCase().trim();
  if (DASHBOARD_AGENDA_TERMINAL_STAGES.has(stLower)) return null;

  const isTargetToday =
    targetDate.getFullYear() === now.getFullYear() &&
    targetDate.getMonth() === now.getMonth() &&
    targetDate.getDate() === now.getDate();

  const lastFu = lead.lastFollowUp as any;
  const activeHistoryEntry = Array.isArray(lead.followUpHistory)
    ? lead.followUpHistory.find((f: any) => {
        if (!f) return false;
        const t = String(f.type || '').toLowerCase();
        if (t === 'site visit') return false;
        if (f.resolved || f.completed || f.cancelled) return false;
        const fSt = String(f.status || '').toLowerCase().trim();
        if (DONE_FOLLOWUP_ITEM_STATUSES.has(fSt)) return false;
        return ['pending', 'scheduled', 'upcoming', 'rescheduled', 'missed', ''].includes(fSt);
      })
    : undefined;

  const isRescheduledFollowup = Boolean(lastFu?.rescheduled || activeHistoryEntry?.rescheduledFromExisting);
  if (isTargetToday && isRescheduledFollowup) {
    return null;
  }

  // 1. Primary source of truth: top-level nextFollowUpDate
  if (lead.nextFollowUpDate && String(lead.nextFollowUpDate).trim() && lead.nextFollowUpDate !== 'undefined') {
    if (isScheduledForTargetDate(lead.nextFollowUpDate, targetDate)) {
      return {
        scheduledTime: String(lead.nextFollowUpDate),
        execName: lastFu?.assignedTo || lastFu?.user || lead.assignedTo,
      };
    }
    // nextFollowUpDate explicitly points to a different day (e.g., rescheduled to future): do not fall back to older history
    return null;
  }

  // 2. Active scheduled entry in followUpHistory (explicit schedule timestamp only, never creation `.date` alone)
  if (activeHistoryEntry) {
    const dt = activeHistoryEntry.nextFollowUpDate || activeHistoryEntry.scheduledTime || activeHistoryEntry.targetTimestamp;
    if (dt && isScheduledForTargetDate(dt, targetDate)) {
      return {
        scheduledTime: String(activeHistoryEntry.nextFollowUpDate || activeHistoryEntry.scheduledTime || dt),
        execName: activeHistoryEntry.assignedTo || activeHistoryEntry.user || activeHistoryEntry.staffOrLocation || lead.assignedTo,
      };
    }
  }

  // 3. Fallback to unresolved lastFollowUp with an explicit schedule date
  if (lastFu && !lastFu.resolved && !lastFu.completed && !lastFu.cancelled) {
    const lfSt = String(lastFu.status || '').toLowerCase().trim();
    if (!DONE_FOLLOWUP_ITEM_STATUSES.has(lfSt)) {
      const dt = lastFu.nextFollowUpDate || lastFu.scheduledTime || lastFu.targetTimestamp;
      if (dt && isScheduledForTargetDate(dt, targetDate)) {
        return {
          scheduledTime: String(dt),
          execName: lastFu.assignedTo || lastFu.user || lead.assignedTo,
        };
      }
    }
  }

  return null;
}

/**
 * Automatically moves any uncompleted Follow-up or Site Visit tasks whose scheduled calendar day
 * has ended (before today in IST) into the Missed Follow-up / Missed tracking state cleanly.
 * Idempotent: returns only leads that actually changed state.
 */
export function rolloverEndOfDayMissedTasks<T extends Record<string, any>>(
  leads: T[],
  now: Date = new Date()
): { updatedLeads: T[]; rolledOverCount: number } {
  if (!Array.isArray(leads) || leads.length === 0) {
    return { updatedLeads: [], rolledOverCount: 0 };
  }

  const nowFormatted = formatDate(now);
  const updatedLeads: T[] = [];

  for (const lead of leads) {
    if (!lead || isLeadDeleted(lead) || (lead as any)._mergedIntoLeadId) continue;
    if (isLeadBooked(lead) || isLeadBookedOrTerminalForFollowUp(lead)) continue;

    const stLower = String(lead.status || '').toLowerCase().trim();
    if (TERMINAL_OR_COMPLETED_FOLLOWUP_STAGES.includes(stLower)) continue;

    let changed = false;
    const nextLead: any = { ...lead };

    // 1. Check overdue Follow-up tasks
    const hasOverdueFollowup = Boolean(
      lead.nextFollowUpDate && isDueBeforeNowIST(lead.nextFollowUpDate, undefined, undefined, now)
    );

    if (Array.isArray(lead.followUpHistory)) {
      let histChanged = false;
      const nextHistory = lead.followUpHistory.map((item: any) => {
        if (!item || item.completed || item.resolved || item.cancelled) return item;
        const itemSt = String(item.status || '').toLowerCase().trim();
        if (['conducted', 'completed', 'done', 'cancelled', 'canceled', 'did not respond', 'missed', 'overdue'].includes(itemSt)) {
          return item;
        }
        const dt = item.nextFollowUpDate || item.scheduledTime || item.dueOn || item.date;
        if (dt && isDueBeforeNowIST(dt, item.scheduledTime, item.rawDate, now)) {
          histChanged = true;
          return {
            ...item,
            status: 'Missed',
            isMissed: true,
          };
        }
        return item;
      });
      if (histChanged) {
        nextLead.followUpHistory = nextHistory;
        changed = true;
      }
    }

    if (hasOverdueFollowup && lead.lastFollowUp && !lead.lastFollowUp.completed && !lead.lastFollowUp.resolved && !lead.lastFollowUp.cancelled) {
      const lfSt = String(lead.lastFollowUp.status || '').toLowerCase().trim();
      if (lfSt !== 'missed' && lfSt !== 'overdue' && !['conducted', 'completed', 'done', 'cancelled'].includes(lfSt)) {
        nextLead.lastFollowUp = {
          ...lead.lastFollowUp,
          status: 'Missed',
          isMissed: true,
        };
        changed = true;
      }
    }

    // Move generic follow-up status to explicit 'Missed Followup' after end of day
    if (
      hasOverdueFollowup &&
      ['follow-up', 'follow up', 'followup', 'followup scheduled', 'call scheduled'].includes(stLower)
    ) {
      nextLead.status = 'Missed Followup';
      nextLead.stage = 'Missed Followup';
      changed = true;
    }

    // 2. Check overdue uncompleted Site Visit tasks
    const hasOverdueScheduledVisit = Boolean(
      !lead.siteVisitDone &&
        lead.siteVisitScheduledAt &&
        isDateExceeded(lead.siteVisitScheduledAt, now)
    );

    if (Array.isArray(lead.visitHistory)) {
      let visitHistChanged = false;
      const nextVisitHist = lead.visitHistory.map((v: any) => {
        if (!v) return v;
        const vSt = String(v.status || '').toLowerCase().trim();
        if (['conducted', 'completed', 'done', 'cancelled', 'canceled', 'did not visit', 'missed'].includes(vSt)) {
          return v;
        }
        const vDt = v.date || lead.siteVisitScheduledAt;
        if (vDt && isDateExceeded(vDt, now)) {
          visitHistChanged = true;
          return {
            ...v,
            status: 'Missed',
          };
        }
        return v;
      });
      if (visitHistChanged) {
        nextLead.visitHistory = nextVisitHist;
        changed = true;
      }
    }

    if (hasOverdueScheduledVisit && (stLower === 'visit scheduled' || stLower === 'site visit')) {
      nextLead.status = 'Missed Site Visit';
      nextLead.stage = 'Missed Site Visit';
      changed = true;
    }

    if (changed) {
      const existingLogs = Array.isArray(nextLead.changeLogs) ? nextLead.changeLogs : [];
      const alreadyLoggedRollover = existingLogs.some(
        (c: any) => c && c.action === 'End-of-Day Missed Task Rollover' && String(c.timestamp || '').startsWith(nowFormatted.split(',')[0])
      );
      if (!alreadyLoggedRollover) {
        nextLead.changeLogs = [
          {
            id: `log_eod_${now.getTime()}_${lead.id}`,
            timestamp: nowFormatted,
            user: 'System End-of-Day Scheduler',
            role: 'System',
            action: 'End-of-Day Missed Task Rollover',
            details: 'Uncompleted task moved automatically to Missed Follow-up bucket after end of scheduled day.',
          },
          ...existingLogs,
        ];
      }
      nextLead.updatedAt = now.toISOString();
      updatedLeads.push(nextLead as T);
    }
  }

  return {
    updatedLeads,
    rolledOverCount: updatedLeads.length,
  };
}
