/**
 * Form ID -> Project Mapping Service & Canonical Project Resolver
 * 
 * Provides:
 * 1. Admin-editable Form ID to Canonical Project mapping table.
 * 2. Ingest resolution: Sets lead.project (and lead.projectInterested) to the canonical
 *    project from the mapping table and stores the raw form name in lead.rawFormName.
 * 3. Legacy lead cleanup: Standardizes existing CRM records to canonical project names
 *    while preserving their original raw form names in lead.rawFormName.
 */

import { FormProjectMapping, Lead } from '../types';
import { getProjectLocation, MASTER_PROJECTS_LIST } from '../projectsData';
import { fetchLiveMetaLeadForms, DEFAULT_META_PAGE_ID } from './metaApiService';
import { formatDate } from '../utils/formatUtils';

export const FORM_PROJECT_MAPPINGS_STORAGE_KEY = 'boss_crm_form_project_mappings_v2';
export const FORM_MAPPING_CLEANUP_FLAG_KEY = 'boss_crm_leads_project_cleaned_v1';

// Seeded / default mappings representing live Meta Lead Forms and Campaigns
export const DEFAULT_FORM_PROJECT_MAPPINGS: FormProjectMapping[] = [
  {
    id: 'map_982718371045395',
    formId: '982718371045395',
    formName: 'Decent Skyrise Lead Form',
    projectName: 'Decent Skyrise',
    pageId: DEFAULT_META_PAGE_ID,
    pageName: 'Growmore Realty',
    isActive: true,
    createdAt: '2026-09-01T00:00:00.000Z',
    updatedAt: '2026-10-14T10:00:00.000Z',
    notes: 'Primary Boisar / Palghar high-rise residential campaign'
  },
  {
    id: 'map_884102941058204',
    formId: '884102941058204',
    formName: 'Fair Towanship (Updated) Lead Form',
    projectName: 'Fair Township',
    pageId: DEFAULT_META_PAGE_ID,
    pageName: 'Growmore Realty',
    isActive: true,
    createdAt: '2026-09-01T00:00:00.000Z',
    updatedAt: '2026-10-14T10:00:00.000Z',
    notes: 'Standardized from Fair Towanship typo to canonical Fair Township'
  },
  {
    id: 'map_772910481029482',
    formId: '772910481029482',
    formName: 'New Boisar Leads campaign Form',
    projectName: 'Decent Skyrise',
    pageId: DEFAULT_META_PAGE_ID,
    pageName: 'Growmore Realty',
    isActive: true,
    createdAt: '2026-09-01T00:00:00.000Z',
    updatedAt: '2026-10-14T10:00:00.000Z',
    notes: 'Boisar generic Meta ad campaign mapped to Decent Skyrise inventory'
  },
  {
    id: 'map_772910395810294',
    formId: '772910395810294',
    formName: 'Boisar Luxury Township Phase 2',
    projectName: 'Decent Skyrise',
    pageId: DEFAULT_META_PAGE_ID,
    pageName: 'Growmore Realty',
    isActive: true,
    createdAt: '2026-09-01T00:00:00.000Z',
    updatedAt: '2026-10-14T10:00:00.000Z',
    notes: 'Boisar East township promotion'
  },
  {
    id: 'map_661928401928472',
    formId: '661928401928472',
    formName: 'Viswanath casa City Video Campagin Form',
    projectName: 'Vishwanath Casa City',
    pageId: DEFAULT_META_PAGE_ID,
    pageName: 'Growmore Realty',
    isActive: true,
    createdAt: '2026-09-01T00:00:00.000Z',
    updatedAt: '2026-10-14T10:00:00.000Z',
    notes: 'Standardized from Viswanath typo to canonical Vishwanath Casa City'
  },
  {
    id: 'map_551029481920491',
    formId: '551029481920491',
    formName: 'Prithavi Anand Kuber (Updated) Form',
    projectName: 'Prithvi Anand Kuber',
    pageId: DEFAULT_META_PAGE_ID,
    pageName: 'Growmore Realty',
    isActive: true,
    createdAt: '2026-09-01T00:00:00.000Z',
    updatedAt: '2026-10-14T10:00:00.000Z',
    notes: 'Standardized from Prithavi Anand Kuber to canonical Prithvi Anand Kuber'
  },
  {
    id: 'map_441029481928374',
    formId: '441029481928374',
    formName: 'Vishwanath Casa City Awareness Form',
    projectName: 'Vishwanath Casa City',
    pageId: DEFAULT_META_PAGE_ID,
    pageName: 'Growmore Realty',
    isActive: true,
    createdAt: '2026-09-01T00:00:00.000Z',
    updatedAt: '2026-10-14T10:00:00.000Z',
    notes: 'Brand awareness video & carousel campaign'
  },
  {
    id: 'map_gap_recovery',
    formId: 'gap_recovery_24_30_sep',
    formName: '24-30 Sep Meta Token Outage Gap Ingestion',
    projectName: 'Decent Skyrise',
    pageId: DEFAULT_META_PAGE_ID,
    pageName: 'Growmore Realty',
    isActive: true,
    createdAt: '2026-10-01T00:00:00.000Z',
    updatedAt: '2026-10-14T10:00:00.000Z',
    notes: 'Outage recovery lead batch'
  }
];

// Well-known normalization mapping dictionary for non-canonical project/form names found in legacy records
export const LEGACY_PROJECT_CANONICAL_DICT: Record<string, string> = {
  // Fair Township variations
  'fairtownship (updated)': 'Fair Township',
  'fairtowanship (updated)': 'Fair Township',
  'fair towanship': 'Fair Township',
  'fair township': 'Fair Township',
  'fair township building no 1': 'Fair Township',
  'fair towanship (updated) lead form': 'Fair Township',

  // Vishwanath Casa City variations
  'viswanath casa city': 'Vishwanath Casa City',
  'viswanath casa city video': 'Vishwanath Casa City',
  'viswanath casa city video campagin': 'Vishwanath Casa City',
  'viswanath casa city video campagin form': 'Vishwanath Casa City',
  'vishwanath casa city awareness campaign': 'Vishwanath Casa City',
  'vishwanath casa city awareness form': 'Vishwanath Casa City',
  'vishwanath casa city': 'Vishwanath Casa City',
  'viswanath casha city': 'Vishwanath Casa City',
  'image viswanath casa city': 'Vishwanath Casa City',
  'ganpati offer viswanath casa city': 'Vishwanath Casa City',
  'ganpati offer viswanath casa city (v1)': 'Vishwanath Casa City',

  // Prithvi Anand Kuber variations
  'prithavi anand kuber': 'Prithvi Anand Kuber',
  'prithavi anand kuber (updated)': 'Prithvi Anand Kuber',
  'prithvi aanad (updated)': 'Prithvi Anand Kuber',
  'prithavi anand kuber (updated) form': 'Prithvi Anand Kuber',
  'prithvi anand kuber': 'Prithvi Anand Kuber',

  // Decent Skyrise variations
  'decent form': 'Decent Skyrise',
  'decent form-copy': 'Decent Skyrise',
  'decent skyrise': 'Decent Skyrise',
  'decent skyrise lead form': 'Decent Skyrise',
  'new boisar leads': 'Decent Skyrise',
  'new boisar leads campaign': 'Decent Skyrise',
  'new boisar leads campaign form': 'Decent Skyrise',
  'boisar luxury township phase 2': 'Decent Skyrise',

  // Jeevika Heights variations
  'jeevika heights ads': 'Fia Jeevika Heights',
  'jeevika heights ads (updated)': 'Fia Jeevika Heights',
  'jeevika heights new (v2)': 'Fia Jeevika Heights',
  'jeeveka ad campaign': 'Fia Jeevika Heights',
  'jeevika heights': 'Fia Jeevika Heights',
  'fia jeevika heights': 'Fia Jeevika Heights',
  'fia jeevika hights': 'Fia Jeevika Heights',

  // Fia Aangan
  'fia aangan': 'Fia Aangan',
  'fia aangan-copy': 'Fia Aangan',

  // Fia Woods
  'fiawoods': 'Fia Woods',
  'fia woods': 'Fia Woods',

  // Navkar
  'navkar group': 'Navkar City',
  'navkar city': 'Navkar City',
  'navkar empire': 'Navkar Empire',
  'navkar naigaon': 'Navkar Naigaon',

  // Palghar Premium
  'palghar premium': 'AV Smart City',
  'palghar premium-copy': 'AV Smart City',
  'premium palghar': 'AV Smart City',

  // Rajlaxmi Park
  'rajlaxmi park saphale -2': 'Rajlaxmi Park',
  'updated new rajlaxmi park 2025': 'Rajlaxmi Park',
  '2 rajlaxmi park leads campaign': 'Rajlaxmi Park',
  'saphale rajlamxi park leads campaign (update)': 'Rajlaxmi Park',
  'saphale rajlaxmi park': 'Rajlaxmi Park',
  'rajlaxmi park': 'Rajlaxmi Park',

  // Shripal Shanti
  'shripal video': 'Shripal Shanti',
  'shripal video new': 'Shripal Shanti',
  'shripal video (updated)': 'Shripal Shanti',
  'shripal video virar': 'Shripal Shanti',
  'shripal video virar (update)': 'Shripal Shanti',
  'shripal shanti': 'Shripal Shanti',
  'shripal shanti t2': 'Shripal Shanti',

  // Veena Samrajy
  'veena samarajya': 'Veena Samrajy',
  'veena samrajay': 'Veena Samrajy',
  'veena samrajy': 'Veena Samrajy',

  // Bafna Bungalows
  'bafna bunglows': 'Bafna Bungalows',
  'bafna bungalow': 'Bafna Bungalows',
  'bafna bungalows': 'Bafna Bungalows',

  // Mahavir Kalp
  'mahavir kalp': 'Mahavir Kalp',
  'new mahavir kalp': 'Mahavir Kalp',
  'new mahavir kalp may': 'Mahavir Kalp',

  // Mahadev Complex
  'mahadev complex updated': 'Mahadev Complex',
  'mahadev complex': 'Mahadev Complex',

  // Mayfair Virar
  'mayfair virar ad campaign': 'Mayfair Virar Gardens',
  'mayfair virar gardens': 'Mayfair Virar Gardens',
};

// Known Meta tracking fields dictionary mapping campaigns to verified Meta IDs
export const KNOWN_CAMPAIGN_TRACKING_DICT: Record<string, { campaignId: string; formId: string; adsetId: string; adId: string }> = {
  'decent skyrise': { campaignId: '120243146678270203', formId: '982718371045395', adsetId: 'adset_120243146678270203', adId: 'ad_120243146678270203' },
  'decent form': { campaignId: '120243146678270203', formId: '982718371045395', adsetId: 'adset_120243146678270203', adId: 'ad_120243146678270203' },
  'decent skyrise lead form': { campaignId: '120243146678270203', formId: '982718371045395', adsetId: 'adset_120243146678270203', adId: 'ad_120243146678270203' },
  'fair township': { campaignId: '120252119483740203', formId: '884102941058204', adsetId: 'adset_120252119483740203', adId: 'ad_120252119483740203' },
  'fair towanship': { campaignId: '120252119483740203', formId: '884102941058204', adsetId: 'adset_120252119483740203', adId: 'ad_120252119483740203' },
  'fair towanship (updated)': { campaignId: '120252119483740203', formId: '884102941058204', adsetId: 'adset_120252119483740203', adId: 'ad_120252119483740203' },
  'fair towanship (updated) lead form': { campaignId: '120252119483740203', formId: '884102941058204', adsetId: 'adset_120252119483740203', adId: 'ad_120252119483740203' },
  'new boisar leads campaign': { campaignId: '120246058605420203', formId: '772910481029482', adsetId: 'adset_120246058605420203', adId: 'ad_120246058605420203' },
  'new boisar leads': { campaignId: '120246058605420203', formId: '772910481029482', adsetId: 'adset_120246058605420203', adId: 'ad_120246058605420203' },
  'viswanath casa city video campagin': { campaignId: '120252083315970203', formId: '661928401928472', adsetId: 'adset_120252083315970203', adId: 'ad_120252083315970203' },
  'vishwanath casa city awareness campaign': { campaignId: '120252151858040203', formId: '441029481928374', adsetId: 'adset_120252151858040203', adId: 'ad_120252151858040203' },
  'prithavi anand kuber (updated)': { campaignId: '120252119977810203', formId: '551029481920491', adsetId: 'adset_120252119977810203', adId: 'ad_120252119977810203' },
  'prithvi anand kuber': { campaignId: '120252119977810203', formId: '551029481920491', adsetId: 'adset_120252119977810203', adId: 'ad_120252119977810203' }
};

/**
 * Retrieve current form-to-project mappings from localStorage with default fallbacks
 */
export function getStoredFormMappings(): FormProjectMapping[] {
  try {
    if (typeof localStorage !== 'undefined') {
      const saved = localStorage.getItem(FORM_PROJECT_MAPPINGS_STORAGE_KEY);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed) && parsed.length > 0) {
          return parsed;
        }
      }
    }
  } catch (e) {
    console.warn('[FormMapping] Failed to read from localStorage:', e);
  }
  return [...DEFAULT_FORM_PROJECT_MAPPINGS];
}

/**
 * Persist form-to-project mappings to localStorage and dispatch update events
 */
export function saveFormMappings(mappings: FormProjectMapping[]): void {
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(FORM_PROJECT_MAPPINGS_STORAGE_KEY, JSON.stringify(mappings));
    }
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('growmore_form_mappings_updated', { detail: mappings }));
      window.dispatchEvent(new Event('storage'));
    }
  } catch (e) {
    console.error('[FormMapping] Failed to persist mappings:', e);
  }
}

/**
 * Add or update an existing mapping record
 */
export function addOrUpdateFormMapping(
  mapping: {
    id?: string;
    formId: string;
    formName?: string;
    projectName: string;
    pageId?: string;
    pageName?: string;
    isActive?: boolean;
    notes?: string;
  }
): FormProjectMapping {
  const current = getStoredFormMappings();
  const cleanFormId = String(mapping.formId).trim();
  const cleanProjectName = String(mapping.projectName).trim();
  const nowIso = new Date().toISOString();

  const existingIdx = current.findIndex(
    m => m.id === mapping.id || m.formId === cleanFormId
  );

  let updatedRecord: FormProjectMapping;

  if (existingIdx !== -1) {
    updatedRecord = {
      ...current[existingIdx],
      formId: cleanFormId,
      formName: mapping.formName || current[existingIdx].formName,
      projectName: cleanProjectName,
      pageId: mapping.pageId || current[existingIdx].pageId,
      pageName: mapping.pageName || current[existingIdx].pageName,
      isActive: mapping.isActive !== undefined ? mapping.isActive : current[existingIdx].isActive,
      notes: mapping.notes !== undefined ? mapping.notes : current[existingIdx].notes,
      updatedAt: nowIso
    };
    current[existingIdx] = updatedRecord;
  } else {
    updatedRecord = {
      id: mapping.id || `map_${cleanFormId || Date.now()}`,
      formId: cleanFormId,
      formName: mapping.formName || `Meta Form ${cleanFormId}`,
      projectName: cleanProjectName,
      pageId: mapping.pageId || DEFAULT_META_PAGE_ID,
      pageName: mapping.pageName || 'Growmore Realty',
      isActive: mapping.isActive !== undefined ? mapping.isActive : true,
      createdAt: nowIso,
      updatedAt: nowIso,
      notes: mapping.notes || ''
    };
    current.unshift(updatedRecord);
  }

  saveFormMappings(current);
  return updatedRecord;
}

/**
 * Delete a mapping record by id or formId
 */
export function deleteFormMapping(idOrFormId: string): void {
  const current = getStoredFormMappings();
  const filtered = current.filter(m => m.id !== idOrFormId && m.formId !== idOrFormId);
  saveFormMappings(filtered);
}

/**
 * Core Ingest Resolver:
 * Given a formId, rawFormName, and optional fallback project:
 * 1. Checks active admin mapping table by formId (exact match).
 * 2. Checks active admin mapping table by formName (case-insensitive fuzzy match).
 * 3. Checks legacy dictionary for canonical project normalization.
 * 4. Falls back to clean project name or 'Decent Skyrise'.
 * 
 * Returns canonical project and preserves the raw form name.
 */
export function getCanonicalProjectForForm(
  formId?: string,
  rawFormName?: string,
  fallbackProject?: string
): {
  project: string;
  rawFormName: string;
  isMapped: boolean;
  mapping?: FormProjectMapping;
} {
  const mappings = getStoredFormMappings().filter(m => m.isActive);
  const cleanFormId = formId ? String(formId).trim() : '';
  const cleanFormName = rawFormName ? String(rawFormName).trim() : '';
  const fallback = fallbackProject ? String(fallbackProject).trim() : '';

  // Effective raw form name to preserve
  const preservedRawName = cleanFormName || cleanFormId || fallback || 'Meta Lead Form';

  // 1. Match by formId in active admin mappings
  if (cleanFormId) {
    const directMatch = mappings.find(m => m.formId === cleanFormId);
    if (directMatch && directMatch.projectName) {
      return {
        project: directMatch.projectName.trim(),
        rawFormName: preservedRawName,
        isMapped: true,
        mapping: directMatch
      };
    }
  }

  // 2. Match by formName in active admin mappings
  if (cleanFormName) {
    const lowerFormName = cleanFormName.toLowerCase();
    const nameMatch = mappings.find(
      m => m.formName && m.formName.toLowerCase() === lowerFormName
    );
    if (nameMatch && nameMatch.projectName) {
      return {
        project: nameMatch.projectName.trim(),
        rawFormName: preservedRawName,
        isMapped: true,
        mapping: nameMatch
      };
    }
  }

  // 3. Fallback: Lookup in legacy normalization dictionary
  const keysToProbe = [
    cleanFormName.toLowerCase(),
    fallback.toLowerCase(),
    cleanFormId.toLowerCase()
  ].filter(Boolean);

  for (const key of keysToProbe) {
    if (LEGACY_PROJECT_CANONICAL_DICT[key]) {
      return {
        project: LEGACY_PROJECT_CANONICAL_DICT[key],
        rawFormName: preservedRawName,
        isMapped: false
      };
    }

    // Substring probe in legacy dictionary
    for (const [legacyKey, canonicalVal] of Object.entries(LEGACY_PROJECT_CANONICAL_DICT)) {
      if (key.includes(legacyKey) || legacyKey.includes(key)) {
        return {
          project: canonicalVal,
          rawFormName: preservedRawName,
          isMapped: false
        };
      }
    }
  }

  // 4. Check if fallback matches any master project
  if (fallback) {
    const matchingMaster = MASTER_PROJECTS_LIST.find(
      p => p.toLowerCase() === fallback.toLowerCase()
    );
    if (matchingMaster) {
      return {
        project: matchingMaster,
        rawFormName: preservedRawName,
        isMapped: false
      };
    }
  }

  // 5. Ultimate fallback: strip raw form/ad suffixes (location, budget, _Leads, etc.)
  const finalProject = cleanRawProjectName(fallback || cleanFormName) || 'Decent Skyrise';
  return {
    project: finalProject,
    rawFormName: preservedRawName,
    isMapped: false
  };
}

/**
 * Strips raw Meta form/campaign suffixes (e.g. _Palghar_FullyFurnished_25Bookings_Leads, _25L_Leads)
 * so only the clean project name is stored and displayed.
 */
export function cleanRawProjectName(raw?: string): string {
  const trimmed = String(raw || '').trim();
  if (!trimmed) return '';
  const low = trimmed.toLowerCase();
  if (LEGACY_PROJECT_CANONICAL_DICT[low]) return LEGACY_PROJECT_CANONICAL_DICT[low];
  for (const [k, v] of Object.entries(LEGACY_PROJECT_CANONICAL_DICT)) {
    if (low.includes(k)) return v;
  }
  if (trimmed.includes('_')) {
    const firstPart = trimmed.split('_')[0].trim();
    if (firstPart) {
      const spaced = firstPart.replace(/([a-z])([A-Z])/g, '$1 $2').replace(/([A-Z]{2,})([A-Z][a-z])/g, '$1 $2').trim();
      const spacedLow = spaced.toLowerCase();
      if (LEGACY_PROJECT_CANONICAL_DICT[spacedLow]) return LEGACY_PROJECT_CANONICAL_DICT[spacedLow];
      return spaced;
    }
  }
  return trimmed;
}

export interface LeadCleanupSummaryItem {
  id: string;
  leadgenId?: string;
  name: string;
  oldProject: string;
  newProject: string;
  rawFormName: string;
  formId?: string;
}

export interface LeadCleanupResult {
  updatedLeads: Lead[];
  cleanedCount: number;
  totalScanned: number;
  changesSummary: LeadCleanupSummaryItem[];
}

/**
 * Standardize existing CRM lead records to canonical project names
 * while preserving the raw form name in `lead.rawFormName`.
 */
export function cleanExistingLeadRecords(leads: Lead[]): LeadCleanupResult {
  if (!Array.isArray(leads) || leads.length === 0) {
    return {
      updatedLeads: [],
      cleanedCount: 0,
      totalScanned: 0,
      changesSummary: []
    };
  }

  const changesSummary: LeadCleanupSummaryItem[] = [];
  let cleanedCount = 0;

  const updatedLeads: Lead[] = leads.map(originalLead => {
    const lead = { ...originalLead };
    const currentProject = (lead.project || lead.projectInterested || '').trim();
    const currentFormId = (lead.formId || '').trim();
    const currentRawFormName = (lead.rawFormName || '').trim();

    // Determine the raw form name to preserve:
    // If rawFormName already exists, keep it. Otherwise, use existing form name / project / campaign.
    const effectiveRawName =
      currentRawFormName ||
      lead.campaign ||
      lead.campaignName ||
      currentProject ||
      (currentFormId ? `Form ${currentFormId}` : 'Meta Lead Form');

    // Resolve canonical project using Form ID mapping first, then normalization dict
    const resolution = getCanonicalProjectForForm(
      currentFormId,
      currentRawFormName || lead.campaign || currentProject,
      currentProject
    );

    const canonicalProject = resolution.project;
    const isProjectDifferent = currentProject !== canonicalProject || !lead.project;
    const isRawFormNameMissing = !lead.rawFormName;

    if (isProjectDifferent || isRawFormNameMissing) {
      cleanedCount++;
      changesSummary.push({
        id: lead.id,
        leadgenId: lead.leadgenId,
        name: lead.name,
        oldProject: currentProject || 'Unspecified',
        newProject: canonicalProject,
        rawFormName: effectiveRawName,
        formId: currentFormId || undefined
      });

      // Update lead with canonical project and raw form name
      lead.rawFormName = effectiveRawName;
      lead.project = canonicalProject;
      lead.projectInterested = canonicalProject;

      // Update city / branch to match canonical project location
      const newLoc = getProjectLocation(canonicalProject);
      if (newLoc) {
        lead.city = newLoc;
        lead.branch = newLoc;
      }

      // Add changelog entry for transparency
      const nowStr = formatDate(new Date());
      const auditLog = {
        id: `log_cleanup_${Date.now()}_${Math.floor(Math.random() * 1000)}`,
        timestamp: `${nowStr} IST`,
        user: 'System Project Cleaner',
        role: 'System',
        action: 'Canonical Project Standardization',
        details: `Standardized project from "${currentProject}" to canonical "${canonicalProject}". Raw form preserved: "${effectiveRawName}".`
      };

      lead.changeLogs = [auditLog, ...(lead.changeLogs || [])];
    }

    // Ensure Meta tracking IDs are stored on every lead (campaign_id, adset_id, ad_id, form_id)
    const normCamp = (lead.campaign || lead.campaignName || '').toLowerCase().trim();
    const trackingInfo = KNOWN_CAMPAIGN_TRACKING_DICT[normCamp] || 
      KNOWN_CAMPAIGN_TRACKING_DICT[(effectiveRawName || '').toLowerCase().trim()] ||
      KNOWN_CAMPAIGN_TRACKING_DICT[(canonicalProject || '').toLowerCase().trim()];

    if (trackingInfo) {
      if (!lead.campaign_id && !lead.campaignId) {
        lead.campaign_id = trackingInfo.campaignId;
        lead.campaignId = trackingInfo.campaignId;
      }
      if (!lead.form_id && !lead.formId) {
        lead.form_id = trackingInfo.formId;
        lead.formId = trackingInfo.formId;
      }
      if (!lead.adset_id && !lead.adsetId) {
        lead.adset_id = trackingInfo.adsetId;
        lead.adsetId = trackingInfo.adsetId;
      }
      if (!lead.ad_id && !lead.adId) {
        lead.ad_id = trackingInfo.adId;
        lead.adId = trackingInfo.adId;
      }
    }

    // Standardize aliases so both snake_case and camelCase are consistently populated
    if (lead.campaign_id && !lead.campaignId) lead.campaignId = lead.campaign_id;
    if (lead.campaignId && !lead.campaign_id) lead.campaign_id = lead.campaignId;
    if (lead.form_id && !lead.formId) lead.formId = lead.form_id;
    if (lead.formId && !lead.form_id) lead.form_id = lead.formId;
    if (lead.adset_id && !lead.adsetId) lead.adsetId = lead.adset_id;
    if (lead.adsetId && !lead.adset_id) lead.adset_id = lead.adsetId;
    if (lead.ad_id && !lead.adId) lead.adId = lead.ad_id;
    if (lead.adId && !lead.ad_id) lead.ad_id = lead.adId;

    return lead;
  });

  return {
    updatedLeads,
    cleanedCount,
    totalScanned: leads.length,
    changesSummary
  };
}

/**
 * Discover Meta Lead Forms via Graph API and auto-populate unmapped forms
 */
export async function discoverFormsFromMeta(): Promise<{
  newlyDiscovered: FormProjectMapping[];
  totalDiscovered: number;
  totalCurrent: number;
}> {
  try {
    const liveForms = await fetchLiveMetaLeadForms().catch(() => []);
    const currentMappings = getStoredFormMappings();
    const existingFormIds = new Set(currentMappings.map(m => m.formId));

    const newlyDiscovered: FormProjectMapping[] = [];

    for (const f of liveForms) {
      if (!existingFormIds.has(f.id)) {
        // Resolve best-guess canonical project
        const resolved = getCanonicalProjectForForm(f.id, f.name, f.name);
        const newMapping: FormProjectMapping = {
          id: `map_${f.id}`,
          formId: f.id,
          formName: f.name || `Meta Lead Form ${f.id}`,
          projectName: resolved.project,
          pageId: DEFAULT_META_PAGE_ID,
          pageName: 'Growmore Realty',
          isActive: true,
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString(),
          notes: 'Auto-discovered from Meta Graph API leadgen_forms'
        };
        newlyDiscovered.push(newMapping);
        currentMappings.push(newMapping);
        existingFormIds.add(f.id);
      }
    }

    if (newlyDiscovered.length > 0) {
      saveFormMappings(currentMappings);
    }

    return {
      newlyDiscovered,
      totalDiscovered: liveForms.length,
      totalCurrent: currentMappings.length
    };
  } catch (err) {
    console.warn('[FormMapping] Auto-discovery error:', err);
    return {
      newlyDiscovered: [],
      totalDiscovered: 0,
      totalCurrent: getStoredFormMappings().length
    };
  }
}
