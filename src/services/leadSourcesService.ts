import type { Lead } from '../types';
import { createSyncedSettingsStore } from './settingsConfigSync';
import {
  deduplicateOptionLabels,
  renameStringFieldsInLeadsCollection,
} from '../utils/settingsRenameUtils';

export const LEAD_SOURCES_STORAGE_KEY = 'growmore_custom_lead_sources_v1';
export const LEAD_SOURCES_UPDATED_EVENT = 'growmore_lead_sources_updated';

export const DEFAULT_LEAD_SOURCES: string[] = [
  'Meta Ads',
  'Facebook',
  'Instagram Ads',
  'Google Ads',
  'Google Search',
  'Housing.com',
  'MagicBricks',
  '99acres',
  'Walk-in',
  'Manual Entry',
  'Referral',
  'Website',
  'WhatsApp Broadcast',
  'Channel Partner',
  'IVR / Missed Call',
  'Telecalling',
  'Newspaper',
  'Cold Call',
  'Exhibition / Event',
  'Email Campaign',
  'Bulk Upload',
  'Direct',
  'Other',
];

function shouldSkipCloudSettingsSync(): boolean {
  return Boolean((globalThis as any).__DISABLE_CLOUD_SYNC__);
}

export function sanitizeLeadSourceName(raw?: unknown): string {
  if (raw === undefined || raw === null) return '';
  const cleaned = String(raw).replace(/\s+/g, ' ').trim();
  if (!cleaned) return '';
  const lower = cleaned.toLowerCase();
  if (lower === 'undefined' || lower === 'null' || lower === 'nan' || lower === '-') {
    return '';
  }
  return cleaned;
}

export function hasMetaLeadIdentifiers(lead?: any): boolean {
  if (!lead || typeof lead !== 'object') return false;
  return Boolean(
    lead.leadgenId ||
      lead.formId ||
      lead.form_id ||
      lead.adId ||
      lead.ad_id ||
      lead.adsetId ||
      lead.adset_id ||
      lead.campaign_id ||
      lead.campaignId
  );
}

/**
 * Resolves the effective lead source from either `source` or `leadSource`,
 * never substituting an unrelated channel when a valid source is stored.
 */
export function getEffectiveLeadSource(lead?: any, fallback = 'Direct'): string {
  if (!lead) return fallback;
  if (typeof lead === 'string') {
    return sanitizeLeadSourceName(lead) || fallback;
  }
  const direct = sanitizeLeadSourceName(lead.source) || sanitizeLeadSourceName(lead.leadSource);
  if (direct) return direct;

  const portal = sanitizeLeadSourceName(lead.portal);
  if (portal) return portal;

  if (hasMetaLeadIdentifiers(lead)) return 'Meta Ads';
  return fallback;
}

export function normalizeLeadSourceValue(
  rawSource?: unknown,
  options?: { fallback?: string; lead?: any }
): string {
  const cleaned = sanitizeLeadSourceName(rawSource);
  if (cleaned) return cleaned;
  if (options?.lead) {
    return getEffectiveLeadSource(options.lead, options?.fallback ?? 'Direct');
  }
  return sanitizeLeadSourceName(options?.fallback) || 'Direct';
}

export function applyCanonicalLeadSourceFields<T extends Record<string, any>>(
  lead: T,
  explicitSource?: string,
  fallback = 'Walk-in'
): T & { source: string; leadSource: string } {
  const resolved = normalizeLeadSourceValue(explicitSource, { fallback, lead });
  return {
    ...lead,
    source: resolved,
    leadSource: resolved,
  };
}

export function deduplicateLeadSources(list: string[]): string[] {
  return deduplicateOptionLabels(list);
}

export function renameLeadSourceInLeadsCollection<T extends Record<string, any>>(
  leads: T[],
  oldName: string,
  newName: string
): { updatedLeads: T[]; changedLeads: T[] } {
  return renameStringFieldsInLeadsCollection(leads, ['source', 'leadSource'], oldName, newName);
}

export function matchesLeadSourceFilter(leadOrSource: Lead | any, filterSource?: string): boolean {
  const f = sanitizeLeadSourceName(filterSource);
  if (!f || f.toLowerCase() === 'all' || f.toLowerCase().startsWith('all ')) return true;
  const fLower = f.toLowerCase();

  const isObj = leadOrSource && typeof leadOrSource === 'object';
  const primarySrc = sanitizeLeadSourceName(isObj ? (leadOrSource.source || leadOrSource.leadSource) : leadOrSource).toLowerCase();
  const secondarySrc = sanitizeLeadSourceName(isObj ? leadOrSource.leadSource : '').toLowerCase();
  const portalSrc = sanitizeLeadSourceName(isObj ? leadOrSource.portal : '').toLowerCase();
  const campSrc = sanitizeLeadSourceName(isObj ? (leadOrSource.campaign || leadOrSource.campaignName) : '').toLowerCase();

  if (primarySrc === fLower || secondarySrc === fLower || portalSrc === fLower) return true;

  // Channel equivalence rules
  if (fLower === '99acres' || fLower.includes('99 acres') || fLower === '99') {
    const combined = `${primarySrc} ${secondarySrc} ${portalSrc} ${campSrc}`;
    return combined.includes('99acres') || combined.includes('99 acres');
  }

  if (fLower === 'instagram ads' || fLower === 'instagram') {
    return `${primarySrc} ${secondarySrc} ${campSrc}`.includes('instagram');
  }

  if (fLower === 'meta' || fLower === 'meta ads' || fLower === 'facebook' || fLower === 'facebook ads' || fLower === 'facebook leads' || fLower === 'meta leads') {
    const srcCombined = `${primarySrc} ${secondarySrc} ${portalSrc}`;
    if (srcCombined.includes('facebook') || srcCombined.includes('meta') || srcCombined === 'fb' || srcCombined.includes('instagram')) {
      return true;
    }
    if (!primarySrc && !secondarySrc && isObj && hasMetaLeadIdentifiers(leadOrSource)) {
      return true;
    }
    return false;
  }

  if (fLower.includes('google')) {
    return primarySrc.includes('google') || secondarySrc.includes('google');
  }

  if (fLower === 'website' || fLower === 'organic website' || fLower === 'website organic' || fLower === 'website direct' || fLower === 'organic search') {
    return (
      primarySrc.includes('website') ||
      secondarySrc.includes('website') ||
      primarySrc === 'organic' ||
      primarySrc.includes('organic search')
    );
  }

  if (fLower === 'referral' || fLower === 'customer referral') {
    return (
      primarySrc.includes('referral') ||
      secondarySrc.includes('referral') ||
      primarySrc.includes('reference')
    );
  }

  if (fLower.includes('walk-in') || fLower.includes('walkin')) {
    return primarySrc.includes('walk-in') || primarySrc.includes('walkin') || secondarySrc.includes('walk-in') || secondarySrc.includes('walkin');
  }

  if (fLower.includes('whatsapp')) {
    return primarySrc.includes('whatsapp') || secondarySrc.includes('whatsapp');
  }

  if (fLower.includes('ivr') || fLower.includes('missed call') || fLower.includes('phone call')) {
    return primarySrc.includes('ivr') || primarySrc.includes('missed call') || primarySrc.includes('phone call');
  }

  if (fLower.includes('exhibition') || fLower.includes('event')) {
    return primarySrc.includes('exhibition') || primarySrc.includes('event') || secondarySrc.includes('exhibition') || secondarySrc.includes('event');
  }

  return (
    (Boolean(primarySrc) && primarySrc.includes(fLower)) ||
    (Boolean(secondarySrc) && secondarySrc.includes(fLower)) ||
    (Boolean(portalSrc) && portalSrc.includes(fLower))
  );
}

const leadSourcesSyncStore = createSyncedSettingsStore<string[]>({
  storageKey: LEAD_SOURCES_STORAGE_KEY,
  eventName: LEAD_SOURCES_UPDATED_EVENT,
  apiEndpoint: '/api/lead-sources',
  cloudDocId: 'lead_sources',
  sseEventType: 'LEAD_SOURCES_UPDATED',
  responseField: 'sources',
  getDefaultValue: () => [...DEFAULT_LEAD_SOURCES],
  sanitize: (raw) => deduplicateLeadSources(Array.isArray(raw) ? raw : []),
  isValidNonEmpty: (val) => Array.isArray(val) && val.length > 0,
});

export function getStoredLeadSources(): string[] {
  return leadSourcesSyncStore.get();
}

export function getAllLeadSourceOptions(
  leads?: Array<{ source?: unknown; leadSource?: unknown }>,
  configuredSources?: string[]
): string[] {
  const configured = configuredSources && configuredSources.length > 0
    ? deduplicateLeadSources(configuredSources)
    : getStoredLeadSources();

  const leadSources = (leads || [])
    .map(l => getEffectiveLeadSource(l, ''))
    .filter(Boolean);

  return deduplicateLeadSources([...configured, ...leadSources]);
}

export async function persistLeadSourcesToCloudAndServer(
  rawSources: string[],
  renameMeta?: { oldName: string; newName: string }
): Promise<string[]> {
  return leadSourcesSyncStore.persist(
    rawSources,
    renameMeta && renameMeta.oldName && renameMeta.newName && renameMeta.oldName !== renameMeta.newName
      ? { renameFrom: renameMeta.oldName, renameTo: renameMeta.newName }
      : undefined
  );
}

export async function fetchLeadSourcesFromServer(): Promise<string[]> {
  return leadSourcesSyncStore.fetchFromServer();
}

export function resetLeadSourcesCacheForTests(): void {
  leadSourcesSyncStore.resetMemoryCacheForTests();
}

export function saveStoredLeadSources(
  rawSources: string[],
  options?: { skipCloudSync?: boolean; renameMeta?: { oldName: string; newName: string } }
): string[] {
  const next = leadSourcesSyncStore.saveLocal(rawSources, { force: !options?.skipCloudSync });
  if (!options?.skipCloudSync) {
    void persistLeadSourcesToCloudAndServer(next, options?.renameMeta);
  }
  return next;
}

export function addLeadSourceOption(
  newNameRaw: string,
  currentSources?: string[]
): { ok: boolean; error?: string; sources: string[]; added?: string } {
  const cleaned = sanitizeLeadSourceName(newNameRaw);
  if (!cleaned) {
    return { ok: false, error: 'Lead source name cannot be empty.', sources: currentSources || getStoredLeadSources() };
  }
  const base = deduplicateLeadSources(currentSources || getStoredLeadSources());
  if (base.some(s => s.toLowerCase() === cleaned.toLowerCase())) {
    return { ok: false, error: `Lead source "${cleaned}" already exists!`, sources: base };
  }
  const next = saveStoredLeadSources([...base, cleaned]);
  return { ok: true, sources: next, added: cleaned };
}

export function renameLeadSourceOption(
  index: number,
  nextNameRaw: string,
  currentSources?: string[]
): { ok: boolean; error?: string; sources: string[]; oldName?: string; newName?: string } {
  const base = deduplicateLeadSources(currentSources || getStoredLeadSources());
  if (index < 0 || index >= base.length) {
    return { ok: false, error: 'Invalid lead source selected.', sources: base };
  }
  const cleaned = sanitizeLeadSourceName(nextNameRaw);
  if (!cleaned) {
    return { ok: false, error: 'Lead source name cannot be empty.', sources: base };
  }
  const oldName = base[index];
  const duplicateIdx = base.findIndex((s, i) => i !== index && s.toLowerCase() === cleaned.toLowerCase());
  if (duplicateIdx !== -1) {
    return { ok: false, error: `Lead source "${cleaned}" already exists!`, sources: base };
  }
  const updated = [...base];
  updated[index] = cleaned;
  const renamed = Boolean(oldName && oldName !== cleaned);
  const saved = saveStoredLeadSources(
    updated,
    renamed ? { renameMeta: { oldName, newName: cleaned } } : undefined
  );
  return { ok: true, sources: saved, oldName, newName: cleaned };
}

export function deleteLeadSourceOption(
  index: number,
  currentSources?: string[]
): { ok: boolean; error?: string; sources: string[]; removed?: string } {
  const base = deduplicateLeadSources(currentSources || getStoredLeadSources());
  if (index < 0 || index >= base.length) {
    return { ok: false, error: 'Invalid lead source selected.', sources: base };
  }
  if (base.length <= 1) {
    return { ok: false, error: 'At least one Lead Source must remain configured.', sources: base };
  }
  const removed = base[index];
  const saved = saveStoredLeadSources(base.filter((_, i) => i !== index));
  return { ok: true, sources: saved, removed };
}

export function subscribeToLeadSources(callback: (sources: string[]) => void): () => void {
  return leadSourcesSyncStore.subscribe(callback);
}

export function subscribeCloudLeadSources(): () => void {
  return leadSourcesSyncStore.subscribeCloud();
}
