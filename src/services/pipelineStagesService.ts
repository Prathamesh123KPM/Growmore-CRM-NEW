import { Lead } from '../types';
import { renameStringFieldsInLeadsCollection } from '../utils/settingsRenameUtils';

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
export interface StageColorOption {
  hex: string;
  name: string;
}

/**
 * 14 perceptually distinct, high-contrast pipeline stage colors (minimum CIELAB ΔE > 24)
 * so every pipeline stage and filter chip is easily distinguishable at a glance.
 */
export const PIPELINE_STAGE_COLOR_PALETTE: StageColorOption[] = [
  { hex: '#6366f1', name: 'Indigo' },
  { hex: '#eab308', name: 'Sun Yellow' },
  { hex: '#06b6d4', name: 'Cyan Blue' },
  { hex: '#0f766e', name: 'Deep Teal' },
  { hex: '#1e3a8a', name: 'Navy Blue' },
  { hex: '#a855f7', name: 'Vivid Purple' },
  { hex: '#78350f', name: 'Warm Brown' },
  { hex: '#f97316', name: 'Tangerine Orange' },
  { hex: '#84cc16', name: 'Lime Green' },
  { hex: '#22c55e', name: 'Emerald Green' },
  { hex: '#ef4444', name: 'Crimson Red' },
  { hex: '#ec4899', name: 'Hot Pink' },
  { hex: '#881337', name: 'Burgundy Maroon' },
  { hex: '#475569', name: 'Slate Charcoal' },
];

export const DEFAULT_PIPELINE_STAGES: PipelineStageConfig[] = [
  { id: 'ps1', name: 'New Lead', color: '#6366f1', position: 1, rotting: 3 },
  { id: 'ps2', name: 'Attempted', color: '#eab308', position: 2, rotting: 2 },
  { id: 'ps3', name: 'Details Sent', color: '#06b6d4', position: 3, rotting: 5 },
  { id: 'ps4', name: 'Interested', color: '#0f766e', position: 4, rotting: 7 },
  { id: 'ps_opportunity', name: 'Opportunity', color: '#a855f7', position: 5, rotting: 5 },
  { id: 'ps5', name: 'Visit Scheduled', color: '#78350f', position: 6, rotting: 3 },
  { id: 'ps6', name: 'Visit done', color: '#f97316', position: 7, rotting: 5 },
  { id: 'ps_bookings', name: 'Booking', color: '#84cc16', position: 8, rotting: 0 },
  { id: 'ps9', name: 'Deal Closed', color: '#22c55e', position: 9, rotting: 0 },
  { id: 'ps10', name: 'Not Interested', color: '#ef4444', position: 10, rotting: 0 },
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

        // Auto-rename legacy "Bookings" -> "Booking", "Post Visit" -> "Visit done", and remove deprecated stages ("Documentation", "Follow-up")
        let stageListChanged = false;
        const filteredStages = stages
          .filter(st => {
            const lowerTrimmed = st.name.trim().toLowerCase();
            if (
              lowerTrimmed === 'documentation' ||
              lowerTrimmed === 'follow-up' ||
              lowerTrimmed === 'follow up' ||
              lowerTrimmed === 'followup'
            ) {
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
 * Propagates an edited pipeline stage name/capitalization across leads (`status` & `stage`).
 */
export function renamePipelineStageInLeadsCollection<T extends Record<string, any>>(
  leads: T[],
  oldName: string,
  newName: string
): { updatedLeads: T[]; changedLeads: T[] } {
  return renameStringFieldsInLeadsCollection(leads, ['status', 'stage'], oldName, newName);
}

/**
 * Sanitizes a raw pipeline stage array while preserving exact stage names & capitalization.
 */
export function sanitizePipelineStagesList(raw: unknown): PipelineStageConfig[] {
  if (!Array.isArray(raw)) return [];
  const cleaned: PipelineStageConfig[] = [];
  const seenNames = new Set<string>();
  raw.forEach((st: any) => {
    if (!st || typeof st !== 'object') return;
    const name = String(st.name || '').replace(/\s+/g, ' ').trim();
    if (!name) return;
    const lower = name.toLowerCase();
    if (lower === 'follow-up' || lower === 'follow up' || lower === 'followup' || lower === 'documentation') return;
    if (seenNames.has(lower)) return;
    seenNames.add(lower);
    cleaned.push({
      id: String(st.id || `ps_${cleaned.length + 1}`),
      name,
      color: typeof st.color === 'string' && st.color.trim() ? st.color.trim() : '#6366f1',
      position: typeof st.position === 'number' ? st.position : cleaned.length + 1,
      rotting: typeof st.rotting === 'number' ? st.rotting : Number(st.rotting) || 0,
      ...(st.rottingDays !== undefined ? { rottingDays: Number(st.rottingDays) || 0 } : {}),
    });
  });
  return cleaned
    .sort((a, b) => (a.position || 0) - (b.position || 0))
    .map((st, idx) => ({ ...st, position: idx + 1 }));
}

/**
 * Saves updated pipeline stages to Settings.
 * Automatically reindexes positions and triggers cross-component & server/cloud updates.
 */
export function saveStoredPipelineStages(
  stages: PipelineStageConfig[],
  options?: { renameMeta?: { oldName: string; newName: string }; cloudOrigin?: boolean }
): void {
  if (typeof window === 'undefined') return;
  const reindexed = stages.map((st, idx) => ({
    ...st,
    name: String(st.name || '').replace(/\s+/g, ' ').trim(),
    position: idx + 1
  })).filter(st => Boolean(st.name));
  try {
    const jsonStr = JSON.stringify(reindexed);
    localStorage.setItem(PIPELINE_STAGES_STORAGE_KEY, jsonStr);
    const ev = Object.assign(
      new CustomEvent('pipeline_stages_updated', {
        detail: options?.renameMeta ? { stages: reindexed, renameMeta: options.renameMeta } : reindexed,
      }),
      options?.cloudOrigin ? { cloudOrigin: true } : {}
    );
    window.dispatchEvent(ev);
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
    const custom = e as CustomEvent<any>;
    if (Array.isArray(custom.detail)) {
      callback(custom.detail);
    } else if (custom.detail && Array.isArray(custom.detail.stages)) {
      callback(custom.detail.stages);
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
      'Follow-up': ['prospect', 'interested', 'opportunity', 'attempted', 'details send', 'details sent'],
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
 * Normalizes a hex color string into canonical lowercase #rrggbb format.
 */
export function normalizeHexColor(color: string | null | undefined, fallback = '#6366f1'): string {
  const raw = (color || '').trim().toLowerCase();
  if (/^#[0-9a-f]{6}$/.test(raw)) return raw;
  if (/^#[0-9a-f]{3}$/.test(raw)) {
    return `#${raw[1]}${raw[1]}${raw[2]}${raw[2]}${raw[3]}${raw[3]}`;
  }
  return fallback;
}

/**
 * Returns the color code for a stage name from the configured pipeline stages.
 */
export function getStageColor(
  stageName: string,
  configuredStages: PipelineStageConfig[] = getStoredPipelineStages()
): string {
  const clean = (stageName || '').trim().toLowerCase();
  if (!clean) return '#6366f1';

  const exact = configuredStages.find(s => s.name.trim().toLowerCase() === clean);
  if (exact?.color) return normalizeHexColor(exact.color);

  const canonical = migrateLeadStage(stageName, configuredStages).trim().toLowerCase();
  const mapped = configuredStages.find(s => s.name.trim().toLowerCase() === canonical);
  return normalizeHexColor(mapped?.color);
}

/**
 * Picks the first unused color from PIPELINE_STAGE_COLOR_PALETTE so every stage can have a unique color.
 */
export function getNextAvailableStageColor(
  configuredStages: PipelineStageConfig[] = getStoredPipelineStages(),
  excludeStageIndex: number | null = null
): string {
  const used = new Set(
    configuredStages
      .filter((_, idx) => excludeStageIndex === null || idx !== excludeStageIndex)
      .map(s => normalizeHexColor(s.color))
  );
  const available = PIPELINE_STAGE_COLOR_PALETTE.find(c => !used.has(normalizeHexColor(c.hex)));
  if (available) return available.hex;
  return PIPELINE_STAGE_COLOR_PALETTE[configuredStages.length % PIPELINE_STAGE_COLOR_PALETTE.length].hex;
}

/**
 * Reassigns duplicate colors across a stage list using distinct unused palette colors while preserving first owners.
 */
export function assignUniqueStageColors(stages: PipelineStageConfig[]): PipelineStageConfig[] {
  const seen = new Set<string>();
  return stages.map((stage, idx) => {
    const normalized = normalizeHexColor(stage.color);
    if (!seen.has(normalized)) {
      seen.add(normalized);
      return { ...stage, color: normalized };
    }
    const replacement =
      PIPELINE_STAGE_COLOR_PALETTE.find(c => !seen.has(normalizeHexColor(c.hex)))?.hex ||
      PIPELINE_STAGE_COLOR_PALETTE[idx % PIPELINE_STAGE_COLOR_PALETTE.length].hex;
    seen.add(normalizeHexColor(replacement));
    return { ...stage, color: normalizeHexColor(replacement) };
  });
}

/**
 * Derives readable inline pill/badge colors (tinted surface, border, dark contrast text, and dot hex)
 * directly from the configured stage color.
 */
export function getStageBadgeStyle(
  stageName: string,
  configuredStages: PipelineStageConfig[] = getStoredPipelineStages()
): {
  hex: string;
  backgroundColor: string;
  borderColor: string;
  color: string;
} {
  const hex = getStageColor(stageName, configuredStages);
  const num = parseInt(hex.slice(1), 16);
  const r = (num >> 16) & 255;
  const g = (num >> 8) & 255;
  const b = num & 255;

  // Opaque light-pastel background & border blended with white so contrast stays crisp in both light and dark themes
  const bgR = Math.round(255 * 0.86 + r * 0.14);
  const bgG = Math.round(255 * 0.86 + g * 0.14);
  const bgB = Math.round(255 * 0.86 + b * 0.14);

  const bdR = Math.round(255 * 0.62 + r * 0.38);
  const bdG = Math.round(255 * 0.62 + g * 0.38);
  const bdB = Math.round(255 * 0.62 + b * 0.38);

  // Darken text strongly for high legibility on the pastel surface
  const tr = Math.max(0, Math.round(r * 0.52));
  const tg = Math.max(0, Math.round(g * 0.52));
  const tb = Math.max(0, Math.round(b * 0.52));

  return {
    hex,
    backgroundColor: `rgb(${bgR}, ${bgG}, ${bgB})`,
    borderColor: `rgb(${bdR}, ${bdG}, ${bdB})`,
    color: `rgb(${tr}, ${tg}, ${tb})`,
  };
}

interface PostVisitOutcomeDef {
  id: string;
  canonicalName: string;
  fallbackColor: string;
  aliases: string[];
  postVisitOnly: boolean;
}

const POST_VISIT_OUTCOME_DEFS: PostVisitOutcomeDef[] = [
  {
    id: 'outcome_revisit_done',
    canonicalName: 'Revisit Done',
    fallbackColor: '#14b8a6',
    aliases: ['revisit done', 'revisit', 'revisit based', 're-visit'],
    postVisitOnly: true,
  },
  {
    id: 'outcome_booking_done',
    canonicalName: 'Booking Done',
    fallbackColor: '#a855f7',
    aliases: ['booking done', 'bookings done', 'booking', 'bookings', 'booked'],
    postVisitOnly: true,
  },
  {
    id: 'outcome_lost',
    canonicalName: 'Lost',
    fallbackColor: '#ef4444',
    aliases: ['lost'],
    postVisitOnly: true,
  },
  {
    id: 'outcome_unqualified',
    canonicalName: 'Unqualified',
    fallbackColor: '#ec4899',
    aliases: ['unqualified'],
    postVisitOnly: false,
  },
  {
    id: 'outcome_deal_cancelled',
    canonicalName: 'Deal Cancelled',
    fallbackColor: '#881337',
    aliases: ['deal cancelled', 'deal cancel', 'booking cancelled', 'booking cancel'],
    postVisitOnly: true,
  },
];

const SITE_VISIT_REACHED_STAGE_NAMES = new Set([
  'visit scheduled',
  'visit schedule',
  'site visit scheduled',
  'site visit schedule',
  'site visit',
  'visit done',
  'site visit done',
  'visit completed',
  'site visit completed',
  'sv done',
  'post visit',
  'conducted',
  'missed visit',
  'missed site visit',
  'did not visit',
  'deal closed',
  'won',
  'booking pending approval',
  'pending approval',
]);

/**
 * Returns true if the stage belongs strictly to the gated post-Site-Visit outcomes
 * (`Lost`, `Booking Done`, `Deal Cancelled` / `Deal Cancel`, `Revisit Done`).
 * Note: `Unqualified` is available both in the first/main Stage dropdown and in Post-Visit Outcomes.
 */
export function isPostSiteVisitOutcomeStage(stageName: string | null | undefined): boolean {
  const lower = String(stageName || '').trim().toLowerCase();
  if (!lower) return false;
  return POST_VISIT_OUTCOME_DEFS.some(def => def.postVisitOnly && def.aliases.includes(lower));
}

/**
 * Returns true only after a lead has reached (scheduled/conducted) the Site Visit stage
 * or is already in a post-Site-Visit / outcome stage.
 */
export function hasLeadReachedSiteVisitStage(lead: Partial<Lead> | null | undefined): boolean {
  if (!lead) return false;
  if (lead.siteVisitDone) return true;
  if (lead.siteVisitScheduledAt && String(lead.siteVisitScheduledAt).trim() !== '') {
    return true;
  }

  const stageLower = String(lead.stage || '').trim().toLowerCase();
  const statusLower = String(lead.status || '').trim().toLowerCase();
  if (
    SITE_VISIT_REACHED_STAGE_NAMES.has(stageLower) ||
    SITE_VISIT_REACHED_STAGE_NAMES.has(statusLower) ||
    isPostSiteVisitOutcomeStage(lead.stage) ||
    isPostSiteVisitOutcomeStage(lead.status)
  ) {
    return true;
  }

  if (Array.isArray(lead.visitHistory)) {
    const hasNonCancelledVisit = lead.visitHistory.some((v: any) => {
      if (!v) return false;
      const vSt = String(v.status || '').trim().toLowerCase();
      if (vSt === 'cancelled' || vSt === 'canceled') return false;
      return Boolean(v.date || v.scheduledTime || vSt);
    });
    if (hasNonCancelledVisit) return true;
  }

  return false;
}

/**
 * Splits configured pipeline stages into:
 * 1. `mainStages`: default stages shown in the primary lead stage dropdown
 * 2. `postVisitOutcomeStages`: secondary outcomes (`Revisit Done`, `Booking Done`, `Lost`, `Unqualified`, `Deal Cancelled`)
 */
export function partitionLeadStagesForSelection(
  pipelineStages: PipelineStageConfig[] = getStoredPipelineStages()
): {
  mainStages: PipelineStageConfig[];
  postVisitOutcomeStages: PipelineStageConfig[];
} {
  const safeStages = Array.isArray(pipelineStages) ? pipelineStages : [];
  const mainStages = safeStages.filter(st => !isPostSiteVisitOutcomeStage(st?.name));

  // Ensure Unqualified is always available in the first/main Stage dropdown
  const hasUnqualifiedInMain = mainStages.some(
    st => String(st?.name || '').trim().toLowerCase() === 'unqualified'
  );
  if (!hasUnqualifiedInMain) {
    mainStages.push({
      id: 'outcome_unqualified',
      name: 'Unqualified',
      color: '#ec4899',
      position: mainStages.length + 1,
      rotting: 0,
    });
  }

  const postVisitOutcomeStages: PipelineStageConfig[] = [];
  const seenLowerNames = new Set<string>();

  for (const def of POST_VISIT_OUTCOME_DEFS) {
    const configuredMatch = safeStages.find(st =>
      def.aliases.includes(String(st?.name || '').trim().toLowerCase())
    );
    const chosen: PipelineStageConfig = configuredMatch
      ? configuredMatch
      : {
          id: def.id,
          name: def.canonicalName,
          color: def.fallbackColor,
          position: 100 + postVisitOutcomeStages.length + 1,
          rotting: 0,
        };
    const key = chosen.name.trim().toLowerCase();
    if (!seenLowerNames.has(key)) {
      seenLowerNames.add(key);
      postVisitOutcomeStages.push(chosen);
    }
  }

  // Preserve any additional custom outcome-classified stages configured in Settings
  for (const st of safeStages) {
    if (!st || !isPostSiteVisitOutcomeStage(st.name)) continue;
    const key = st.name.trim().toLowerCase();
    if (!seenLowerNames.has(key)) {
      seenLowerNames.add(key);
      postVisitOutcomeStages.push(st);
    }
  }

  return { mainStages, postVisitOutcomeStages };
}

/**
 * Guards stage transitions to post-Site-Visit outcomes unless the lead has reached Site Visit.
 */
export function canAssignPostSiteVisitStage(
  lead: Partial<Lead> | null | undefined,
  targetStage: string | null | undefined
): { allowed: boolean; reason?: string } {
  const target = String(targetStage || '').trim();
  if (!target || !isPostSiteVisitOutcomeStage(target)) {
    return { allowed: true };
  }
  const curStatus = String(lead?.status || '').trim().toLowerCase();
  const curStage = String(lead?.stage || '').trim().toLowerCase();
  const targetLower = target.toLowerCase();
  if (curStatus === targetLower || curStage === targetLower) {
    return { allowed: true };
  }
  if (!hasLeadReachedSiteVisitStage(lead)) {
    return {
      allowed: false,
      reason: 'Lost, Booking Done, Deal Cancelled, and Revisit Done stages are accessible only after the lead reaches the Site Visit stage.',
    };
  }
  return { allowed: true };
}
