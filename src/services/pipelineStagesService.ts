import { Lead } from '../types';

export interface PipelineStageConfig {
  id: string;
  name: string;
  color: string;
  position: number;
  rotting?: number;
  rottingDays?: number;
}

export const PIPELINE_STAGES_STORAGE_KEY = 'boss_crm_pipeline_stages_v2';

/**
 * Canonical default pipeline stages configured in Settings > Pipeline Stages.
 * This list is the single source of truth for the entire CRM.
 */
export const DEFAULT_PIPELINE_STAGES: PipelineStageConfig[] = [
  { id: 'ps1', name: 'New Lead', color: '#6366f1', position: 1, rotting: 3 },
  { id: 'ps2', name: 'Attempted', color: '#f59e0b', position: 2, rotting: 2 },
  { id: 'ps3', name: 'Details Sent', color: '#06b6d4', position: 3, rotting: 5 },
  { id: 'ps4', name: 'Interested', color: '#10b981', position: 4, rotting: 7 },
  { id: 'ps_followup', name: 'Follow-up', color: '#0284c7', position: 5, rotting: 3 },
  { id: 'ps_opportunity', name: 'Opportunity', color: '#0ea5e9', position: 6, rotting: 5 },
  { id: 'ps5', name: 'Visit Scheduled', color: '#8b5cf6', position: 7, rotting: 3 },
  { id: 'ps6', name: 'Visit done', color: '#f97316', position: 8, rotting: 5 },
  { id: 'ps_bookings', name: 'Booking', color: '#10b981', position: 9, rotting: 0 },
  { id: 'ps9', name: 'Deal Closed', color: '#22c55e', position: 10, rotting: 0 },
  { id: 'ps10', name: 'Not Interested', color: '#ef4444', position: 11, rotting: 0 },
];

/**
 * Retrieves the currently configured pipeline stages from Settings.
 * Always returns a validated list sorted by position.
 */
export function getStoredPipelineStages(): PipelineStageConfig[] {
  if (typeof window === 'undefined') {
    return DEFAULT_PIPELINE_STAGES;
  }
  try {
    const raw = localStorage.getItem(PIPELINE_STAGES_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed) && parsed.length > 0) {
        let stages = parsed
          .filter(p => p && typeof p.name === 'string' && p.name.trim() !== '')
          .sort((a, b) => (a.position || 0) - (b.position || 0));

        // Auto-heal legacy 9-stage default lists to include "Follow-up" while preserving custom stage lists
        const hasFollowUp = stages.some(p => p.name.toLowerCase().includes('follow'));
        const isLegacyDefaultNine =
          stages.length === 9 &&
          stages.some(p => p.name.toLowerCase() === 'interested') &&
          stages.some(p => p.name.toLowerCase() === 'visit scheduled');
        if (!hasFollowUp && isLegacyDefaultNine) {
          const interestedIdx = stages.findIndex(p => p.name.toLowerCase() === 'interested');
          const insertIdx = interestedIdx >= 0 ? interestedIdx + 1 : Math.min(4, stages.length);
          stages.splice(insertIdx, 0, {
            id: 'ps_followup',
            name: 'Follow-up',
            color: '#0284c7',
            position: insertIdx + 1,
            rotting: 3
          });
          stages = stages.map((st, i) => ({ ...st, position: i + 1 }));
          try {
            localStorage.setItem(PIPELINE_STAGES_STORAGE_KEY, JSON.stringify(stages));
          } catch {}
        }

        // Auto-rename legacy "Bookings" -> "Booking", "Post Visit" -> "Visit done", and remove "Documentation"
        let stageListChanged = false;
        const filteredStages = stages
          .filter(st => {
            if (st.name.trim().toLowerCase() === 'documentation') {
              stageListChanged = true;
              return false;
            }
            return true;
          })
          .map(st => {
            const lowerName = st.name.trim().toLowerCase();
            if (lowerName === 'bookings') {
              stageListChanged = true;
              return { ...st, name: 'Booking' };
            }
            if (lowerName === 'post visit') {
              stageListChanged = true;
              return { ...st, name: 'Visit done' };
            }
            return st;
          });
        stages = stageListChanged ? filteredStages.map((st, i) => ({ ...st, position: i + 1 })) : filteredStages;
        if (stageListChanged) {
          try {
            localStorage.setItem(PIPELINE_STAGES_STORAGE_KEY, JSON.stringify(stages));
          } catch {}
        }

        // Auto-heal default lists that have Visit done + Deal Closed to include "Booking" right after "Visit done"
        const hasBookingsStage = stages.some(p => p.name.toLowerCase() === 'booking' || p.name.toLowerCase() === 'bookings');
        const visitDoneIdx = stages.findIndex(p => p.name.toLowerCase() === 'visit done' || p.name.toLowerCase() === 'post visit');
        const hasDealClosedStage = stages.some(p => p.name.toLowerCase() === 'deal closed');
        if (!hasBookingsStage && visitDoneIdx !== -1 && hasDealClosedStage) {
          stages.splice(visitDoneIdx + 1, 0, {
            id: 'ps_bookings',
            name: 'Booking',
            color: '#10b981',
            position: visitDoneIdx + 2,
            rotting: 0
          });
          stages = stages.map((st, i) => ({ ...st, position: i + 1 }));
          try {
            localStorage.setItem(PIPELINE_STAGES_STORAGE_KEY, JSON.stringify(stages));
          } catch {}
        }

        // Auto-heal default lists that have Visit Scheduled to include "Opportunity" right before "Visit Scheduled"
        const hasOpportunityStage = stages.some(p => p.name.toLowerCase() === 'opportunity');
        const visitScheduledIdx = stages.findIndex(p => p.name.toLowerCase() === 'visit scheduled');
        if (!hasOpportunityStage && visitScheduledIdx !== -1) {
          stages.splice(visitScheduledIdx, 0, {
            id: 'ps_opportunity',
            name: 'Opportunity',
            color: '#0ea5e9',
            position: visitScheduledIdx + 1,
            rotting: 5
          });
          stages = stages.map((st, i) => ({ ...st, position: i + 1 }));
          try {
            localStorage.setItem(PIPELINE_STAGES_STORAGE_KEY, JSON.stringify(stages));
          } catch {}
        }
        return stages;
      }
    }
  } catch (err) {
    console.warn('Failed to parse stored pipeline stages:', err);
  }
  return DEFAULT_PIPELINE_STAGES;
}

/**
 * Saves updated pipeline stages to Settings.
 * Automatically reindexes positions and triggers cross-component updates.
 */
export function saveStoredPipelineStages(stages: PipelineStageConfig[]): void {
  if (typeof window === 'undefined') return;
  const reindexed = stages.map((st, idx) => ({
    ...st,
    position: idx + 1
  }));
  try {
    const jsonStr = JSON.stringify(reindexed);
    localStorage.setItem(PIPELINE_STAGES_STORAGE_KEY, jsonStr);
    window.dispatchEvent(new CustomEvent('pipeline_stages_updated', { detail: reindexed }));
    window.dispatchEvent(new Event('storage'));
  } catch (err) {
    console.error('Failed to save pipeline stages:', err);
  }
}

/**
 * Subscribes to changes to the configured pipeline stages.
 */
export function subscribeToPipelineStages(callback: (stages: PipelineStageConfig[]) => void): () => void {
  if (typeof window === 'undefined') {
    return () => {};
  }

  const handleCustomEvent = (e: Event) => {
    const custom = e as CustomEvent<PipelineStageConfig[]>;
    if (custom.detail && Array.isArray(custom.detail)) {
      callback(custom.detail);
    } else {
      callback(getStoredPipelineStages());
    }
  };

  const handleStorageEvent = (e: StorageEvent) => {
    if (!e.key || e.key === PIPELINE_STAGES_STORAGE_KEY) {
      callback(getStoredPipelineStages());
    }
  };

  window.addEventListener('pipeline_stages_updated', handleCustomEvent);
  window.addEventListener('storage', handleStorageEvent);

  // Initial call with current stages
  callback(getStoredPipelineStages());

  return () => {
    window.removeEventListener('pipeline_stages_updated', handleCustomEvent);
    window.removeEventListener('storage', handleStorageEvent);
  };
}

/**
 * Normalizes legacy lead stages to the configured pipeline stages list.
 * Any stage already in configuredStages is preserved.
 * Legacy stages are migrated to their closest equivalent in the configured list.
 */
export function migrateLeadStage(
  rawStageOrStatus: string | null | undefined,
  configuredStages: PipelineStageConfig[] = getStoredPipelineStages()
): string {
  if (!rawStageOrStatus) {
    return configuredStages[0]?.name || 'New Lead';
  }

  const clean = rawStageOrStatus.trim();
  const lower = clean.toLowerCase();

  // 1. Direct match (case-insensitive) against configured stages
  const exact = configuredStages.find(s => s.name.toLowerCase() === lower);
  if (exact) {
    return exact.name;
  }

  // 2. Canonical mapping dictionary for legacy/historical CRM lead stages
  const legacyToCanonicalMap: Record<string, string> = {
    // New / Incoming
    'new': 'New Lead',
    'new lead': 'New Lead',
    'incoming': 'New Lead',
    'untouched': 'New Lead',
    'new enquiry': 'New Lead',
    'new enquiries': 'New Lead',

    // Attempted / Calling / Outreach
    'ringing': 'Attempted',
    'ringingescalated': 'Attempted',
    'attempted': 'Attempted',
    'contacted': 'Attempted',
    'outreach': 'Attempted',

    // Follow-up
    'follow-up': 'Follow-up',
    'follow up': 'Follow-up',
    'followup': 'Follow-up',
    'followup scheduled': 'Follow-up',
    'call scheduled': 'Follow-up',

    // Details Sent / WhatsApp
    'whatsapp': 'Details Sent',
    'details sent': 'Details Sent',
    'details send': 'Details Sent',
    'brochure sent': 'Details Sent',

    // Interested / Prospect / Opportunity / Qualified
    'prospect': 'Interested',
    'opportunity': 'Interested',
    'interested': 'Interested',
    'qualified': 'Interested',
    'hot': 'Interested',
    'warm': 'Interested',
    'negotiation': 'Interested',

    // Visit Scheduled
    'visit scheduled': 'Visit Scheduled',
    'site visit scheduled': 'Visit Scheduled',
    'site visit': 'Visit Scheduled',
    'scheduled': 'Visit Scheduled',
    'missed visit': 'Visit Scheduled',
    'missed site visit': 'Visit Scheduled',

    // Visit done / Conducted
    'visit done': 'Visit done',
    'site visit done': 'Visit done',
    'visit completed': 'Visit done',
    'site visit completed': 'Visit done',
    'sv done': 'Visit done',
    'post visit': 'Visit done',
    'revisit': 'Visit done',
    'revisit done': 'Visit done',
    'revisit based': 'Visit done',
    're-visit': 'Visit done',
    'conducted': 'Visit done',

    // Legacy Documentation -> Booking
    'documentation': 'Booking',
    'kyc': 'Booking',
    'agreement': 'Booking',

    // Deal Closed / Won / Booked
    'booked': 'Deal Closed',
    'booking': 'Deal Closed',
    'booking done': 'Deal Closed',
    'bookings done': 'Deal Closed',
    'deal closed': 'Deal Closed',
    'won': 'Deal Closed',
    'confirmed': 'Deal Closed',
    'tentative booking': 'Deal Closed',
    'closed': 'Deal Closed',

    // Not Interested / Lost / Unqualified / Deal Cancel
    'unqualified': 'Not Interested',
    'lost': 'Not Interested',
    'not interested': 'Not Interested',
    'dead / no response': 'Not Interested',
    'deal cancel': 'Not Interested',
    'deal cancelled': 'Not Interested',
    'booking cancel': 'Not Interested',
    'cancelled': 'Not Interested',
    'booking cancelled': 'Not Interested',
    'rejected': 'Not Interested',
    'junk': 'Not Interested'
  };

  const findConfiguredByNames = (candidates: string[]): PipelineStageConfig | undefined => {
    for (const c of candidates) {
      const found = configuredStages.find(s => s.name.trim().toLowerCase() === c);
      if (found) return found;
    }
    return undefined;
  };

  // Revisit semantic match when a dedicated Revisit stage exists in configuredStages
  if (lower.includes('revisit') || lower === 're-visit') {
    const revisitMatch = configuredStages.find(s => s.name.toLowerCase().includes('revisit'));
    if (revisitMatch) {
      return revisitMatch.name;
    }
  }

  // Cancel semantic match when a dedicated Deal Cancel / Cancelled stage exists in configuredStages
  if (lower.includes('cancel')) {
    const cancelMatch = findConfiguredByNames(['deal cancel', 'deal cancelled', 'booking cancel', 'booking cancelled', 'cancelled']);
    if (cancelMatch) {
      return cancelMatch.name;
    }
  }

  const targetCanonical = legacyToCanonicalMap[lower];
  if (targetCanonical) {
    // Check if targetCanonical exists in configuredStages
    const configuredTarget = configuredStages.find(s => s.name.toLowerCase() === targetCanonical.toLowerCase());
    if (configuredTarget) {
      return configuredTarget.name;
    }

    // Semantic aliases when configuredStages uses custom stage names (e.g., "Site Visit done", "Booking Done", "Details Send", "Deal Cancel")
    const semanticGroups: Record<string, string[]> = {
      'Details Sent': ['details send', 'details sent', 'whatsapp', 'brochure sent'],
      'Interested': ['interested', 'opportunity', 'prospect', 'qualified'],
      'Visit Scheduled': ['visit scheduled', 'site visit scheduled', 'site visit'],
      'Visit done': ['site visit done', 'visit done', 'post visit', 'sv done', 'visit completed'],
      'Booking': ['booking', 'bookings', 'booking done', 'bookings done'],
      'Deal Closed': ['deal closed', 'booking done', 'bookings done', 'booking', 'booked', 'won'],
      'Not Interested': ['not interested', 'lost', 'unqualified', 'deal cancel', 'deal cancelled']
    };
    const groupCandidates = semanticGroups[targetCanonical];
    if (groupCandidates) {
      const semanticMatch = findConfiguredByNames(groupCandidates);
      if (semanticMatch) {
        return semanticMatch.name;
      }
    }
  }

  // 3. Substring match fallback
  for (const st of configuredStages) {
    const stLower = st.name.toLowerCase();
    if (lower.includes(stLower) || stLower.includes(lower)) {
      return st.name;
    }
  }

  // 4. Default fallback: First stage in configured pipeline (e.g. 'New Lead')
  return configuredStages[0]?.name || 'New Lead';
}

/**
 * Resolves a requested stage name to the matching configured pipeline stage name if one exists,
 * preserving the requested stage name when no configured stage matches.
 */
export function resolveConfiguredStageName(
  requestedStage: string | null | undefined,
  configuredStages: PipelineStageConfig[] = getStoredPipelineStages()
): string {
  const clean = String(requestedStage || '').trim();
  if (!clean) return configuredStages[0]?.name || 'New Lead';
  const lower = clean.toLowerCase();

  const exact = configuredStages.find(s => s.name.trim().toLowerCase() === lower);
  if (exact) return exact.name;

  if (lower.includes('revisit') || lower === 're-visit') {
    const rev = configuredStages.find(s => s.name.toLowerCase().includes('revisit'));
    if (rev) return rev.name;
    return clean;
  }

  if (['visit done', 'site visit done', 'post visit', 'sv done', 'visit completed', 'site visit completed', 'conducted'].includes(lower)) {
    const sv = configuredStages.find(s =>
      ['site visit done', 'visit done', 'post visit', 'sv done', 'visit completed'].includes(s.name.trim().toLowerCase())
    );
    if (sv) return sv.name;
    return clean;
  }

  if (['booking done', 'bookings done', 'booking', 'bookings', 'booked'].includes(lower)) {
    const bk = configuredStages.find(s =>
      ['booking done', 'bookings done', 'booking', 'bookings', 'booked'].includes(s.name.trim().toLowerCase())
    );
    if (bk) return bk.name;
    return clean;
  }

  if (['follow-up', 'follow up', 'followup', 'followup scheduled', 'call scheduled'].includes(lower)) {
    const fu = configuredStages.find(s => s.name.toLowerCase().includes('follow'));
    if (fu) return fu.name;
    return clean;
  }

  if (['details send', 'details sent'].includes(lower)) {
    const ds = configuredStages.find(s => ['details send', 'details sent'].includes(s.name.trim().toLowerCase()));
    if (ds) return ds.name;
    return clean;
  }

  return clean;
}

/**
 * Migrates a single lead so that both its `status` and `stage` match
 * the configured pipeline stage list from Settings.
 */
export function migrateLead(
  lead: Lead,
  configuredStages: PipelineStageConfig[] = getStoredPipelineStages()
): Lead {
  if (!lead) return lead;
  const migratedStatus = migrateLeadStage(lead.status, configuredStages);
  const migratedStage = migrateLeadStage((lead as any).stage || lead.status, configuredStages);

  // Preserve confirmation status if deal was booked/confirmed
  const isPreviouslyConfirmed = (
    (lead.status as string) === 'Confirmed' ||
    (lead as any).stage === 'Confirmed' ||
    lead.bookingApprovalStatus === 'Approved' ||
    lead.bookingConfirmationStage === 'Confirmed'
  );

  return {
    ...lead,
    status: migratedStatus as any,
    stage: migratedStage,
    ...(isPreviouslyConfirmed ? {
      bookingApprovalStatus: lead.bookingApprovalStatus || 'Approved',
      bookingConfirmationStage: lead.bookingConfirmationStage || 'Confirmed'
    } : {})
  };
}

/**
 * Migrates an entire list of leads to the configured stages list.
 */
export function migrateAllLeads(
  leads: Lead[],
  configuredStages: PipelineStageConfig[] = getStoredPipelineStages()
): Lead[] {
  if (!Array.isArray(leads)) return [];
  const migrated = leads.map(l => migrateLead(l, configuredStages));
  return migrated;
}

/**
 * Returns the color code for a stage name from the configured pipeline stages.
 */
export function getStageColor(
  stageName: string,
  configuredStages: PipelineStageConfig[] = getStoredPipelineStages()
): string {
  const found = configuredStages.find(s => s.name.toLowerCase() === (stageName || '').toLowerCase());
  return found?.color || '#6366f1';
}
