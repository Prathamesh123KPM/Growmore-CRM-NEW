import { Lead } from '../types';
import { PipelineStageConfig } from '../services/pipelineStagesService';
import { isLeadBookedOrTerminalForFollowUp } from './followUpNotificationUtils';

const BOOKED_STAGES_SET = new Set([
  'booked',
  'booking',
  'booking done',
  'bookings done',
  'tentative booking',
  'deal closed',
  'won',
  'booking approved',
]);

/**
 * Checks whether a lead record represents an active/approved booking (not cancelled).
 */
export function isLeadBookedForLostCheck(lead?: Partial<Lead> | any): boolean {
  if (!lead) return false;
  const st = String(lead.status || '').trim().toLowerCase();
  const stage = String(lead.stage || '').trim().toLowerCase();
  const appStatus = String(lead.bookingApprovalStatus || '').trim().toLowerCase();

  if (appStatus === 'cancelled' || appStatus === 'rejected' || st === 'booking cancelled') {
    return false;
  }
  if (BOOKED_STAGES_SET.has(st)) return true;
  if (st && !BOOKED_STAGES_SET.has(st) && st !== 'active') return false;
  if (!st || st === 'active') {
    if (BOOKED_STAGES_SET.has(stage)) return true;
    if (appStatus === 'approved' || Boolean(lead.bookedAt) || Boolean(lead.bookingAgreementValue) || Boolean(lead.bookingCustomerName)) {
      return true;
    }
  }
  return false;
}

/**
 * Canonical predicate for identifying Lost leads consistently across Dashboard cards,
 * Leads filters, stage counters, and reports.
 */
export function isLostLead(lead?: Partial<Lead> | any): boolean {
  if (!lead || isLeadBookedForLostCheck(lead)) return false;

  const stLower = String(lead.status || '').trim().toLowerCase();
  const sgLower = String(lead.stage || '').trim().toLowerCase();

  if (stLower === 'lost' || sgLower === 'lost' || stLower === 'closed' || sgLower === 'closed') {
    return true;
  }

  // Leads dropped explicitly with a lostReason (not overridden into another active or distinct stage)
  const hasLostReason = Boolean(lead.lostReason && String(lead.lostReason).trim());
  if (hasLostReason && !stLower && !sgLower) return true;
  if (
    hasLostReason &&
    stLower !== 'unqualified' &&
    stLower !== 'not interested' &&
    !stLower.includes('cancel')
  ) {
    return ['lost', 'closed', ''].includes(sgLower) || !sgLower;
  }

  return false;
}

/**
 * Excludes Lost and other terminal leads from active follow-up & reminder workflows.
 */
export function isExcludedFromActiveFollowUps(lead?: Partial<Lead> | any): boolean {
  if (!lead) return true;
  return isLeadBookedForLostCheck(lead) || isLostLead(lead) || isLeadBookedOrTerminalForFollowUp(lead);
}

/**
 * Ensures stage filter lists (Pipeline Stage Pills & Stage <select> dropdowns) always include
 * `'Lost'` and `'Unqualified'` even when Settings > Pipeline Stages only configures `'Not Interested'`.
 */
export function buildEffectiveStageFilterOptions(
  pipelineStages: PipelineStageConfig[],
  options?: { includeSpecialAliases?: boolean }
): Array<{ id: string; label: string; color?: string; isSynthetic?: boolean }> {
  const seen = new Set<string>();
  const result: Array<{ id: string; label: string; color?: string; isSynthetic?: boolean }> = [];

  for (const st of pipelineStages || []) {
    const name = String(st?.name || '').trim();
    if (!name) continue;
    const key = name.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    result.push({ id: name, label: name, color: st.color });
  }

  if (options?.includeSpecialAliases !== false) {
    if (!seen.has('lost')) {
      seen.add('lost');
      result.push({ id: 'Lost', label: 'Lost', color: '#e11d48', isSynthetic: true });
    }
    if (!seen.has('unqualified')) {
      seen.add('unqualified');
      result.push({ id: 'Unqualified', label: 'Unqualified', color: '#64748b', isSynthetic: true });
    }
  }

  return result;
}

/**
 * Normalizes URL/view stage aliases into canonical filter keys used by LeadsView.
 */
export function resolveUrlStageFilterParam(
  rawStageOrView?: string | null
): string | null {
  const clean = String(rawStageOrView || '').trim();
  if (!clean) return null;
  const lower = clean.toLowerCase();

  if (lower === 'sv done') return 'Visit done';
  if (lower === 'lost' || lower === 'leads/lost' || lower === 'leads/stage-lost' || lower === 'stage-lost' || lower === 'closed' || lower === 'leads/stage-closed') {
    return 'Lost';
  }
  if (lower === 'unqualified' || lower === 'leads/unqualified' || lower === 'leads/stage-unqualified' || lower === 'stage-unqualified') {
    return 'Unqualified';
  }
  if (lower === 'unassigned' || lower === 'leads/stage-unassigned') return 'Unassigned';
  if (lower === 'prospect' || lower === 'leads/stage-prospect') return 'Prospect';
  if (lower === 'qualified' || lower === 'leads/stage-qualified') return 'Interested';
  if (lower === 'opportunity' || lower === 'leads/stage-opportunity') return 'Opportunity';
  if (lower === 'booking' || lower === 'leads/stage-booking') return 'Booked';

  if (lower.startsWith('leads/stage-')) {
    const raw = clean.slice('leads/stage-'.length);
    return raw ? raw.charAt(0).toUpperCase() + raw.slice(1) : null;
  }

  return clean;
}
