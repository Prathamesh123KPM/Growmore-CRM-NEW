import { formatDate } from './dateUtils';

export const SCHEDULED_REMINDERS_STORAGE_KEY = 'boss_crm_scheduled_reminders';
export const FOLLOWUP_RECORDS_STORAGE_KEY = 'growmore_followup_records_v1';

export const DONE_FOLLOWUP_ITEM_STATUSES = new Set([
  'completed',
  'conducted',
  'cancelled',
  'canceled',
  'stopped',
  'done',
  'resolved',
  'booked',
  'lost',
  'closed',
  'unqualified',
  'not interested',
  'did not respond',
  'did not visit',
  'call completed & stage changed',
]);

export const TERMINAL_FOLLOWUP_LEAD_STAGES = new Set([
  'booked',
  'booking',
  'booking done',
  'bookings done',
  'deal closed',
  'won',
  'booking pending approval',
  'lost',
  'closed',
  'unqualified',
  'not interested',
  'dead / no response',
  'booking cancelled',
  'cancelled',
]);

const STOPPED_NOTIFICATION_STATUSES = new Set([
  'stopped',
  'completed',
  'cancelled',
  'canceled',
]);

const UNANSWERED_OUTCOME_KEYWORDS = [
  'ringing',
  'not picked',
  'no answer',
  'busy',
  'switched off',
  'not reachable',
  'did not respond',
];

export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

function getDefaultStorage(): StorageLike | null {
  if (typeof window === 'undefined' || !window.localStorage) return null;
  return window.localStorage;
}

export function cleanLeadIdValue(val?: string | number | null): string {
  return String(val ?? '').replace(/#/g, '').trim().toLowerCase();
}

export function normalizePhoneDigits(val?: string | null): string {
  const digits = String(val ?? '').replace(/\D/g, '');
  return digits.length > 10 ? digits.slice(-10) : digits;
}

/**
 * Parses common CRM follow-up date strings into epoch milliseconds.
 * Returns null for empty/unparseable values.
 */
export function parseFollowUpDateTimeMs(dateStr?: string | number | null): number | null {
  if (dateStr === undefined || dateStr === null) return null;
  if (typeof dateStr === 'number' && !Number.isNaN(dateStr)) return dateStr;

  const trimmed = String(dateStr).trim();
  if (!trimmed || trimmed === 'undefined' || trimmed === 'null') return null;

  const parsedNative = Date.parse(trimmed);
  if (!Number.isNaN(parsedNative) && trimmed.includes('T')) {
    return parsedNative;
  }

  const parts = trimmed.split(/[\s,]+/);
  const datePart = parts[0];
  let timePart = parts[1] || '00:00';
  let ampm = parts[2] || '';

  if (timePart && !ampm && (timePart.toUpperCase().endsWith('AM') || timePart.toUpperCase().endsWith('PM'))) {
    ampm = timePart.slice(-2);
    timePart = timePart.slice(0, -2);
  }

  const dateMatch = datePart.match(/^(\d{4})[-/](\d{1,2})[-/](\d{1,2})$/);
  if (dateMatch) {
    const year = parseInt(dateMatch[1], 10);
    const month = parseInt(dateMatch[2], 10) - 1;
    const day = parseInt(dateMatch[3], 10);

    const timeMatch = timePart.match(/^(\d{1,2}):(\d{1,2})(?::(\d{1,2}))?$/);
    let hour = timeMatch ? parseInt(timeMatch[1], 10) : 0;
    const min = timeMatch ? parseInt(timeMatch[2], 10) : 0;
    const sec = timeMatch && timeMatch[3] ? parseInt(timeMatch[3], 10) : 0;

    if (ampm.toUpperCase() === 'PM' && hour < 12) hour += 12;
    if (ampm.toUpperCase() === 'AM' && hour === 12) hour = 0;

    return new Date(year, month, day, hour, min, sec, 0).getTime();
  }

  if (!Number.isNaN(parsedNative)) return parsedNative;
  return null;
}

export function isSameScheduledInstant(a?: string | number | null, b?: string | number | null): boolean {
  if (!a || !b) return false;
  const normA = String(a).trim().replace(/\s+/g, ' ');
  const normB = String(b).trim().replace(/\s+/g, ' ');
  if (normA === normB) return true;
  const msA = parseFollowUpDateTimeMs(normA);
  const msB = parseFollowUpDateTimeMs(normB);
  if (msA === null || msB === null) return false;
  return Math.abs(msA - msB) <= 60_000;
}

export function isFollowUpItemCompletedOrStopped(item: any): boolean {
  if (!item) return true;
  if (item.completed === true || item.resolved === true || item.cancelled === true || item.notified === true) {
    return true;
  }
  const notifSt = String(item.notificationStatus || '').toLowerCase().trim();
  if (STOPPED_NOTIFICATION_STATUSES.has(notifSt)) {
    return true;
  }
  const st = String(item.status || '').toLowerCase().trim();
  if (DONE_FOLLOWUP_ITEM_STATUSES.has(st)) {
    return true;
  }
  return false;
}

export function isCallOutcomeConnected(outcome?: string): boolean {
  const lower = String(outcome || '').toLowerCase().trim();
  if (!lower) return false;
  return !UNANSWERED_OUTCOME_KEYWORDS.some((kw) => lower.includes(kw));
}

export function isLeadBookedOrTerminalForFollowUp(lead: any): boolean {
  if (!lead) return true;
  if (typeof lead === 'string') {
    return TERMINAL_FOLLOWUP_LEAD_STAGES.has(lead.toLowerCase().trim());
  }
  if (lead.bookedAt || lead.bookingConducted || lead.isBooked) return true;
  if (String(lead.bookingApprovalStatus || '').toLowerCase().trim() === 'approved') return true;
  const statusLower = String(lead.status || '').toLowerCase().trim();
  const stageLower = String(lead.stage || '').toLowerCase().trim();
  if (TERMINAL_FOLLOWUP_LEAD_STAGES.has(statusLower) || TERMINAL_FOLLOWUP_LEAD_STAGES.has(stageLower)) {
    return true;
  }
  const hasLostReason = Boolean(lead.lostReason && String(lead.lostReason).trim());
  if (hasLostReason && (!statusLower || statusLower === 'active')) {
    return true;
  }
  return false;
}

/**
 * Returns true when a lead is in a locked stage (Unqualified, Lost, or Booking/Booked)
 * that cannot be auto-modified and requires an authorized user to explicitly reopen/change.
 */
export function isLockedTerminalLeadStage(leadOrStatus: any): boolean {
  if (!leadOrStatus) return false;
  return isLeadBookedOrTerminalForFollowUp(leadOrStatus);
}

/**
 * Cleans up all active/pending follow-up schedules, visit schedules, and reminders
 * whenever a lead is in Unqualified, Lost, or Booking stages, while preserving history.
 */
export function buildTerminalLeadStageCleanupPatch(lead: any, targetStatus?: string) {
  const nowStr = formatDate(new Date());
  const nowIso = new Date().toISOString();
  const finalStatus = targetStatus || lead?.status;
  const finalLower = String(finalStatus || '').toLowerCase().trim();
  const isLostOrUnqualifiedOrCancelled =
    finalLower === 'lost' ||
    finalLower === 'unqualified' ||
    finalLower === 'not interested' ||
    finalLower === 'dead / no response' ||
    finalLower === 'deal cancel' ||
    finalLower === 'deal cancelled' ||
    finalLower === 'booking cancel' ||
    finalLower === 'booking cancelled' ||
    finalLower === 'cancelled';

  const updatedFollowUpHistory = (Array.isArray(lead?.followUpHistory) ? lead.followUpHistory : []).map((item: any) => {
    if (!item) return item;
    if (isFollowUpItemCompletedOrStopped(item)) return item;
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
      completedAt: item.completedAt || nowStr,
    };
  });

  const updatedVisitHistory = (Array.isArray(lead?.visitHistory) ? lead.visitHistory : []).map((v: any) => {
    if (!v) return v;
    const vSt = String(v.status || '').toLowerCase().trim();
    if (vSt === 'scheduled' || vSt === 'pending' || vSt === 'missed' || vSt === '') {
      return isLostOrUnqualifiedOrCancelled
        ? { ...v, status: 'Cancelled', resolved: true, cancelledAt: v.cancelledAt || nowStr }
        : { ...v, status: 'Completed', resolved: true };
    }
    return v;
  });

  const updatedLastFollowUp = lead?.lastFollowUp
    ? isFollowUpItemCompletedOrStopped(lead.lastFollowUp)
      ? {
          ...lead.lastFollowUp,
          notificationStatus: 'Stopped',
          nextFollowUpDate: undefined,
        }
      : isLostOrUnqualifiedOrCancelled
        ? {
            ...lead.lastFollowUp,
            status: 'Cancelled',
            completed: true,
            resolved: true,
            cancelled: true,
            isMissed: false,
            notificationStatus: 'Stopped',
            cancelledAt: lead.lastFollowUp.cancelledAt || nowStr,
            nextFollowUpDate: undefined,
          }
        : {
            ...lead.lastFollowUp,
            status: 'Completed',
            completed: true,
            resolved: true,
            isMissed: false,
            notificationStatus: 'Stopped',
            completedAt: lead.lastFollowUp.completedAt || nowStr,
            nextFollowUpDate: undefined,
          }
    : undefined;

  return {
    ...(finalStatus ? { status: finalStatus, stage: finalStatus } : {}),
    nextFollowUpDate: undefined,
    scheduledDate: undefined,
    followUpDate: undefined,
    siteVisitScheduledAt: undefined,
    followUpNotificationStatus: 'Stopped' as const,
    followUpNotificationStoppedAt: lead?.followUpNotificationStoppedAt || nowIso,
    siteVisitNotificationStatus: 'Stopped' as const,
    siteVisitNotificationStoppedAt: lead?.siteVisitNotificationStoppedAt || nowIso,
    followUpHistory: updatedFollowUpHistory,
    visitHistory: updatedVisitHistory,
    ...(updatedLastFollowUp ? { lastFollowUp: updatedLastFollowUp } : {}),
  };
}

/**
 * Checks whether a lead is genuinely eligible for a follow-up reminder notification.
 * Rejects stopped, completed, booked, terminal, cleared, or superseded schedules.
 */
export function isLeadEligibleForFollowUpNotification(
  lead: any,
  expectedScheduledTime?: string | number | null,
  options?: { followUpType?: string }
): boolean {
  if (!lead) return false;
  if (isLeadBookedOrTerminalForFollowUp(lead)) return false;

  const isSiteVisit = String(options?.followUpType || '').toLowerCase().trim() === 'site visit';

  if (isSiteVisit) {
    if (lead.siteVisitDone === true) return false;

    const svNotifLower = String(lead.siteVisitNotificationStatus || '').toLowerCase().trim();
    if (STOPPED_NOTIFICATION_STATUSES.has(svNotifLower) || svNotifLower === 'conducted') {
      return false;
    }

    const statusLower = String(lead.status || '').toLowerCase().trim();
    if (
      statusLower === 'visit done' ||
      statusLower === 'post visit' ||
      statusLower === 'sv done' ||
      statusLower === 'missed visit' ||
      statusLower === 'missed site visit' ||
      statusLower === 'visit cancelled' ||
      statusLower === 'site visit cancelled'
    ) {
      return false;
    }

    // Must have an active scheduled site visit timestamp; clearing it on Conduct/Cancel stops visit alerts
    if (!lead.siteVisitScheduledAt || String(lead.siteVisitScheduledAt).trim() === '' || String(lead.siteVisitScheduledAt).trim() === 'undefined') {
      return false;
    }

    if (expectedScheduledTime && !isSameScheduledInstant(expectedScheduledTime, lead.siteVisitScheduledAt)) {
      return false;
    }

    // Reject if latest visitHistory entry is already Conducted/Completed/Cancelled/Did Not Visit
    if (Array.isArray(lead.visitHistory) && lead.visitHistory.length > 0) {
      const latestVisitStatus = String(lead.visitHistory[0]?.status || '').toLowerCase().trim();
      if (
        latestVisitStatus === 'conducted' ||
        latestVisitStatus === 'completed' ||
        latestVisitStatus === 'done' ||
        latestVisitStatus === 'cancelled' ||
        latestVisitStatus === 'canceled' ||
        latestVisitStatus === 'did not visit' ||
        latestVisitStatus === 'stopped'
      ) {
        return false;
      }
    }

    if (
      lead.lastFollowUp &&
      String(lead.lastFollowUp.type || '').toLowerCase().trim() === 'site visit' &&
      isFollowUpItemCompletedOrStopped(lead.lastFollowUp)
    ) {
      return false;
    }

    return true;
  }

  const notifStatusLower = String(lead.followUpNotificationStatus || '').toLowerCase().trim();
  if (STOPPED_NOTIFICATION_STATUSES.has(notifStatusLower)) {
    return false;
  }

  const hasTopLevelNextDate = Boolean(
    lead.nextFollowUpDate &&
    String(lead.nextFollowUpDate).trim() !== '' &&
    String(lead.nextFollowUpDate).trim() !== 'undefined'
  );

  // When a staff member conducts/completes/cancels a follow-up, nextFollowUpDate is cleared and
  // lastFollowUp is marked completed/resolved/cancelled/stopped.
  if (!hasTopLevelNextDate) {
    if (lead.lastFollowUp && isFollowUpItemCompletedOrStopped(lead.lastFollowUp)) {
      return false;
    }
    // Also check if an uncompleted active follow-up still exists in followUpHistory
    const hasPendingHistory = Array.isArray(lead.followUpHistory) && lead.followUpHistory.some((f: any) => {
      if (!f) return false;
      const t = String(f.type || '').toLowerCase().trim();
      if (t === 'site visit') return false;
      if (isFollowUpItemCompletedOrStopped(f)) return false;
      return Boolean(f.nextFollowUpDate || f.scheduledTime || f.targetTimestamp);
    });
    if (!hasPendingHistory) {
      return false;
    }
  }

  // If the lead's latest follow-up record is marked completed/stopped and no newer schedule exists, block.
  if (lead.lastFollowUp && isFollowUpItemCompletedOrStopped(lead.lastFollowUp)) {
    const lastScheduled = lead.lastFollowUp.nextFollowUpDate || lead.lastFollowUp.scheduledTime;
    if (!hasTopLevelNextDate || !lastScheduled || isSameScheduledInstant(lastScheduled, lead.nextFollowUpDate)) {
      return false;
    }
  }

  // If checking a specific history item or scheduled reminder timestamp while nextFollowUpDate is set to a different time,
  // reject the stale/superseded timestamp unless another pending history item explicitly matches it.
  if (expectedScheduledTime && hasTopLevelNextDate) {
    if (!isSameScheduledInstant(expectedScheduledTime, lead.nextFollowUpDate)) {
      return false;
    }
  }

  return true;
}

/**
 * Returns only genuinely pending follow-up history items eligible to raise a reminder toast.
 */
export function getPendingFollowUpHistoryForNotification(lead: any): any[] {
  if (!lead || !Array.isArray(lead.followUpHistory) || lead.followUpHistory.length === 0) return [];
  if (isLeadBookedOrTerminalForFollowUp(lead)) return [];

  return lead.followUpHistory.filter((fup: any) => {
    if (!fup || isFollowUpItemCompletedOrStopped(fup)) return false;
    const fupType = String(fup.type || '').toLowerCase().trim();
    const isSiteVisit = fupType === 'site visit';
    const scheduledVal = fup.nextFollowUpDate || fup.scheduledTime || fup.targetTimestamp;
    if (!scheduledVal) return false;
    return isLeadEligibleForFollowUpNotification(lead, scheduledVal, {
      followUpType: isSiteVisit ? 'Site Visit' : fup.type,
    });
  });
}

export function matchesReminderLead(
  reminder: any,
  target: { leadId?: string; displayId?: string; phone?: string; leadName?: string }
): boolean {
  if (!reminder) return false;
  const targetCleanIds = new Set(
    [cleanLeadIdValue(target.leadId), cleanLeadIdValue(target.displayId)].filter(Boolean)
  );
  const remCleanId = cleanLeadIdValue(reminder.leadId);
  if (remCleanId && targetCleanIds.has(remCleanId)) return true;

  const targetPhone = normalizePhoneDigits(target.phone);
  const remPhone = normalizePhoneDigits(reminder.leadPhone || reminder.phone);
  if (targetPhone && targetPhone.length >= 8 && remPhone === targetPhone) return true;

  if (!remCleanId && target.leadName && reminder.leadName) {
    return String(reminder.leadName).trim().toLowerCase() === String(target.leadName).trim().toLowerCase();
  }
  return false;
}

/**
 * Checks if a stored reminder in `boss_crm_scheduled_reminders` should be allowed to trigger a notification
 * after cross-checking against its own fields and live `leads` state.
 */
export function shouldTriggerScheduledReminder(
  reminder: any,
  leads: any[] = []
): boolean {
  if (!reminder || isFollowUpItemCompletedOrStopped(reminder)) return false;

  const matchedLead = (leads || []).find((lead) =>
    matchesReminderLead(reminder, {
      leadId: lead?.id,
      displayId: lead?.displayId,
      phone: lead?.phone,
      leadName: lead?.name,
    })
  );

  if (!matchedLead) {
    return true;
  }

  const reminderTime = reminder.scheduledTime || reminder.nextFollowUpDate || reminder.targetTimestamp;
  return isLeadEligibleForFollowUpNotification(matchedLead, reminderTime, {
    followUpType: reminder.followUpType || reminder.type,
  });
}

/**
 * Marks pending reminders for a lead in `boss_crm_scheduled_reminders` as Stopped/Completed
 * and stamps notification status on `growmore_followup_records_v1` so notifications never fire again.
 */
export function stopScheduledFollowUpReminders(
  target: {
    leadId?: string;
    displayId?: string;
    phone?: string;
    leadName?: string;
    followUpType?: string;
    reason?: string;
  },
  storage: StorageLike | null = getDefaultStorage()
): any[] {
  if (!storage) return [];

  const stoppedAtIso = new Date().toISOString();
  const stopReason = target.reason || 'Follow-up completed';
  const filterTypeLower = target.followUpType ? String(target.followUpType).toLowerCase().trim() : '';
  let updatedReminders: any[] = [];

  try {
    const raw = storage.getItem(SCHEDULED_REMINDERS_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) {
        updatedReminders = parsed.map((rem: any) => {
          if (!matchesReminderLead(rem, target)) return rem;
          if (filterTypeLower) {
            const remTypeLower = String(rem.followUpType || rem.type || '').toLowerCase().trim();
            if (filterTypeLower === 'site visit' && remTypeLower !== 'site visit') return rem;
            if (filterTypeLower !== 'site visit' && remTypeLower === 'site visit') return rem;
          }
          return {
            ...rem,
            status: 'Stopped',
            notificationStatus: 'Stopped',
            completed: true,
            notified: true,
            stoppedAt: rem.stoppedAt || stoppedAtIso,
            stopReason: rem.stopReason || stopReason,
          };
        });
        storage.setItem(SCHEDULED_REMINDERS_STORAGE_KEY, JSON.stringify(updatedReminders));
      }
    }
  } catch (_) {}

  if (!filterTypeLower || filterTypeLower !== 'site visit') {
    try {
      const rawMap = storage.getItem(FOLLOWUP_RECORDS_STORAGE_KEY);
      if (rawMap) {
        const map = JSON.parse(rawMap);
        if (map && typeof map === 'object') {
          const strippedLeadId = target.leadId ? String(target.leadId).replace(/#/g, '').trim() : '';
          const strippedDisplayId = target.displayId ? String(target.displayId).replace(/#/g, '').trim() : '';
          const normalizedTargetIds = new Set(
            [cleanLeadIdValue(target.leadId), cleanLeadIdValue(target.displayId)].filter(Boolean)
          );
          const normalizedTargetPhone = normalizePhoneDigits(target.phone);

          const keysToUpdate = new Set<string>(
            [
              target.leadId,
              strippedLeadId,
              cleanLeadIdValue(target.leadId),
              target.displayId,
              strippedDisplayId,
              cleanLeadIdValue(target.displayId),
              target.phone,
              normalizedTargetPhone,
            ].filter(Boolean) as string[]
          );

          for (const existingKey of Object.keys(map)) {
            const cleanExistingKey = cleanLeadIdValue(existingKey);
            const phoneExistingKey = normalizePhoneDigits(existingKey);
            if (
              (cleanExistingKey && normalizedTargetIds.has(cleanExistingKey)) ||
              (normalizedTargetPhone && normalizedTargetPhone.length >= 8 && phoneExistingKey === normalizedTargetPhone)
            ) {
              keysToUpdate.add(existingKey);
            }
          }

          let changed = false;
          for (const key of keysToUpdate) {
            if (map[key]) {
              map[key] = {
                ...map[key],
                notificationStatus: 'Stopped',
                notificationStoppedAt: stoppedAtIso,
              };
              changed = true;
            }
          }
          if (changed) {
            storage.setItem(FOLLOWUP_RECORDS_STORAGE_KEY, JSON.stringify(map));
          }
        }
      }
    } catch (_) {}
  }

  return updatedReminders;
}

/**
 * Stops any older reminders of the same follow-up category and saves a newly scheduled active reminder.
 */
export function upsertScheduledFollowUpReminder(
  reminderPayload: any,
  storage: StorageLike | null = getDefaultStorage()
): any[] {
  if (!storage || !reminderPayload) return [];

  stopScheduledFollowUpReminders(
    {
      leadId: reminderPayload.leadId,
      phone: reminderPayload.leadPhone || reminderPayload.phone,
      leadName: reminderPayload.leadName,
      followUpType: String(reminderPayload.followUpType || '').toLowerCase() === 'site visit' ? 'Site Visit' : 'Call',
      reason: 'Superseded by rescheduled follow-up',
    },
    storage
  );

  try {
    const raw = storage.getItem(SCHEDULED_REMINDERS_STORAGE_KEY);
    const existing = raw ? JSON.parse(raw) : [];
    const list = Array.isArray(existing) ? existing : [];
    const next = [
      ...list,
      {
        ...reminderPayload,
        status: 'Pending',
        notificationStatus: 'Pending',
        completed: false,
        notified: false,
      },
    ];
    storage.setItem(SCHEDULED_REMINDERS_STORAGE_KEY, JSON.stringify(next));
    return next;
  } catch (_) {
    return [];
  }
}

/**
 * Builds the canonical lead field updates when a scheduled follow-up has been conducted,
 * completed, cancelled, or answered early before its scheduled time.
 */
export function buildLeadFollowUpStoppedFields(
  lead: any,
  options?: {
    completedAt?: string;
    completedBy?: string;
    status?: 'Completed' | 'Conducted' | 'Cancelled';
    isSiteVisitCategory?: boolean;
  }
): {
  followUpHistory: any[];
  lastFollowUp?: any;
  followUpNotificationStatus: 'Stopped';
  followUpNotificationStoppedAt: string;
  nextFollowUpDate: undefined;
} {
  const completedAt = options?.completedAt || formatDate(new Date());
  const finalEntryStatus = options?.status || 'Completed';
  const isCancel = finalEntryStatus === 'Cancelled';
  const matchSiteVisit = Boolean(options?.isSiteVisitCategory);

  const updatedHistory = (Array.isArray(lead?.followUpHistory) ? lead.followUpHistory : []).map((f: any) => {
    if (!f) return f;
    const itemType = String(f.type || '').toLowerCase().trim();
    const isItemSiteVisit = itemType === 'site visit';
    if (isItemSiteVisit !== matchSiteVisit) return f;
    if (isFollowUpItemCompletedOrStopped(f)) return f;

    return {
      ...f,
      status: finalEntryStatus,
      completed: !isCancel,
      cancelled: isCancel,
      resolved: true,
      isMissed: false,
      notificationStatus: 'Stopped',
      completedAt,
      ...(options?.completedBy ? { completedBy: options.completedBy } : {}),
    };
  });

  const lastFollowUp = lead?.lastFollowUp
    ? {
        ...lead.lastFollowUp,
        status: finalEntryStatus,
        completed: !isCancel,
        cancelled: isCancel,
        resolved: true,
        isMissed: false,
        notificationStatus: 'Stopped',
        completedAt,
        nextFollowUpDate: undefined,
      }
    : undefined;

  return {
    followUpHistory: updatedHistory,
    ...(lastFollowUp ? { lastFollowUp } : {}),
    followUpNotificationStatus: 'Stopped',
    followUpNotificationStoppedAt: new Date().toISOString(),
    nextFollowUpDate: undefined,
  };
}

export interface SiteVisitLeadStateUpdateOptions {
  lead: any;
  outcome: 'Conducted' | 'Cancelled' | 'Booked' | 'Did Not Visit';
  nowFormatted?: string;
  reason?: string;
  targetStageOverride?: string;
  visitDoneStageName?: string;
  bookedStageName?: string;
}

/**
 * Computes synchronized database fields for a Lead when a scheduled Site Visit is marked
 * Conducted, Cancelled, Booked, or Did Not Visit.
 * - Stops all pending site visit reminders cleanly.
 * - Preserves lead stage and lead score when cancelling a visit (never auto-downgrades).
 */
export function buildSiteVisitOutcomeLeadUpdate(options: SiteVisitLeadStateUpdateOptions): {
  status: any;
  stage: any;
  aiScore?: number;
  siteVisitDone?: boolean;
  siteVisitScheduledAt: undefined;
  siteVisitCompletedAt?: string;
  siteVisitNotificationStatus: 'Stopped';
  siteVisitNotificationStoppedAt: string;
  followUpNotificationStatus?: 'Stopped' | string;
  followUpNotificationStoppedAt?: string;
  nextFollowUpDate?: string;
  lastFollowUp?: any;
  visitHistory: any[];
  followUpHistory: any[];
} {
  const { lead, outcome } = options;
  const nowFormatted = options.nowFormatted || formatDate(new Date());
  const nowIso = new Date().toISOString();
  const isCancelled = outcome === 'Cancelled';
  const isConducted = outcome === 'Conducted';
  const isBooked = outcome === 'Booked';
  const isDidNotVisit = outcome === 'Did Not Visit';

  const entryStatus = isCancelled
    ? 'Cancelled'
    : (isDidNotVisit ? 'Did Not Visit' : 'Completed');

  const visitHistoryStatus = isCancelled
    ? 'Cancelled'
    : (isDidNotVisit ? 'Did Not Visit' : 'Conducted');

  const updatedVisitHistory = (Array.isArray(lead?.visitHistory) ? lead.visitHistory : []).map((v: any) => {
    if (!v) return v;
    const vst = String(v.status || '').toLowerCase().trim();
    if (vst === 'scheduled' || vst === 'pending' || vst === 'missed' || vst === '') {
      return {
        ...v,
        status: visitHistoryStatus,
        resolved: true,
        ...(isCancelled && options.reason
          ? { feedback: `${v.feedback ? `${v.feedback} | ` : ''}Cancelled: ${options.reason}` }
          : {}),
      };
    }
    return v;
  });

  const updatedFollowUpHistory = (Array.isArray(lead?.followUpHistory) ? lead.followUpHistory : []).map((f: any) => {
    if (!f) return f;
    const fType = String(f.type || '').toLowerCase();
    if (!fType.includes('visit')) return f;
    if (isFollowUpItemCompletedOrStopped(f)) return f;

    return {
      ...f,
      status: entryStatus,
      completed: !isCancelled && !isDidNotVisit,
      cancelled: isCancelled,
      resolved: true,
      isMissed: false,
      notificationStatus: 'Stopped',
      ...(isCancelled ? { cancelledAt: nowFormatted, ...(options.reason ? { cancelReason: options.reason } : {}) } : { completedAt: nowFormatted }),
      ...(isCancelled && options.reason ? { notes: `${f.notes ? `${f.notes} | ` : ''}Cancelled: ${options.reason}` } : {}),
    };
  });

  const lastFu = lead?.lastFollowUp;
  const lastFuIsVisit = Boolean(lastFu && String(lastFu.type || '').toLowerCase().includes('visit'));
  const nextDateMatchesVisit = Boolean(
    lead?.nextFollowUpDate &&
    lead?.siteVisitScheduledAt &&
    isSameScheduledInstant(lead.nextFollowUpDate, lead.siteVisitScheduledAt)
  );
  const currentStatusLower = String(lead?.status || '').toLowerCase().trim();
  const isCurrentStageVisit = currentStatusLower === 'visit scheduled' || currentStatusLower === 'site visit';
  const shouldClearNextDate = lastFuIsVisit || nextDateMatchesVisit || isCurrentStageVisit;

  const updatedLastFollowUp = lastFuIsVisit
    ? {
        ...lastFu,
        status: entryStatus,
        completed: !isCancelled && !isDidNotVisit,
        cancelled: isCancelled,
        resolved: true,
        isMissed: false,
        notificationStatus: 'Stopped',
        nextFollowUpDate: undefined,
      }
    : lastFu;

  // Stage transition strictly follows business rules:
  // Cancelled visits NEVER automatically decrease lead score or alter lead stage unless explicitly chosen.
  let nextStatus = lead?.status;
  if (isConducted) {
    nextStatus = options.visitDoneStageName || 'Visit done';
  } else if (isBooked) {
    nextStatus = options.bookedStageName || 'Booked';
  } else if (isDidNotVisit) {
    nextStatus = 'Missed Visit';
  } else if (isCancelled) {
    const explicitStage = options.targetStageOverride && options.targetStageOverride !== 'Keep Current Stage'
      ? options.targetStageOverride
      : null;
    nextStatus = explicitStage || lead?.status;
  }

  return {
    status: nextStatus,
    stage: isCancelled && (!options.targetStageOverride || options.targetStageOverride === 'Keep Current Stage')
      ? (lead?.stage || lead?.status)
      : nextStatus,
    ...(lead?.aiScore !== undefined ? { aiScore: lead.aiScore } : {}),
    siteVisitDone: isBooked ? false : (isConducted ? true : lead?.siteVisitDone),
    siteVisitScheduledAt: undefined,
    ...(isConducted ? { siteVisitCompletedAt: nowIso } : {}),
    siteVisitNotificationStatus: 'Stopped',
    siteVisitNotificationStoppedAt: nowIso,
    ...(shouldClearNextDate ? {
      followUpNotificationStatus: 'Stopped',
      followUpNotificationStoppedAt: nowIso,
      nextFollowUpDate: undefined,
    } : {
      followUpNotificationStatus: lead?.followUpNotificationStatus,
      followUpNotificationStoppedAt: lead?.followUpNotificationStoppedAt,
      nextFollowUpDate: lead?.nextFollowUpDate,
    }),
    ...(updatedLastFollowUp ? { lastFollowUp: updatedLastFollowUp } : {}),
    visitHistory: updatedVisitHistory,
    followUpHistory: updatedFollowUpHistory,
  };
}

