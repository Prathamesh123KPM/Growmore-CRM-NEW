import { Lead, Staff } from '../types';
import { formatDate, formatINR } from './formatUtils';
import { normalizePhone10 } from './leadDedupeAndMergeUtils';

export type LeadDownloadScope = 'unique' | 'duplicate' | 'both';
export type LeadExecutiveExportMode = 'combined' | 'separate_by_executive';

export interface LeadDownloadConfig {
  defaultScope: LeadDownloadScope;
  selectedCampaign: string;
  selectedProject: string;
  selectedSource: string;
  selectedExecutive: string;
  executiveMode: LeadExecutiveExportMode;
  includeRecordTypeColumn: boolean;
  updatedAt?: number;
}

export const LEAD_DOWNLOAD_CONFIG_STORAGE_KEY = 'growmore_crm_lead_download_config_v1';
const LEAD_DOWNLOAD_CONFIG_EVENT = 'lead_download_config_updated';

export const DEFAULT_LEAD_DOWNLOAD_CONFIG: LeadDownloadConfig = {
  defaultScope: 'both',
  selectedCampaign: 'All',
  selectedProject: 'All',
  selectedSource: 'All',
  selectedExecutive: 'All',
  executiveMode: 'combined',
  includeRecordTypeColumn: true,
};

export function getStoredLeadDownloadConfig(): LeadDownloadConfig {
  if (typeof window === 'undefined' || !window.localStorage) {
    return { ...DEFAULT_LEAD_DOWNLOAD_CONFIG };
  }
  try {
    const raw = window.localStorage.getItem(LEAD_DOWNLOAD_CONFIG_STORAGE_KEY);
    if (!raw) return { ...DEFAULT_LEAD_DOWNLOAD_CONFIG };
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object') return { ...DEFAULT_LEAD_DOWNLOAD_CONFIG };
    return {
      ...DEFAULT_LEAD_DOWNLOAD_CONFIG,
      ...parsed,
      defaultScope:
        parsed.defaultScope === 'unique' || parsed.defaultScope === 'duplicate' || parsed.defaultScope === 'both'
          ? parsed.defaultScope
          : 'both',
      executiveMode:
        parsed.executiveMode === 'separate_by_executive' ? 'separate_by_executive' : 'combined',
      selectedCampaign: String(parsed.selectedCampaign || 'All'),
      selectedProject: String(parsed.selectedProject || 'All'),
      selectedSource: String(parsed.selectedSource || 'All'),
      selectedExecutive: String(parsed.selectedExecutive || 'All'),
      includeRecordTypeColumn:
        typeof parsed.includeRecordTypeColumn === 'boolean' ? parsed.includeRecordTypeColumn : true,
    };
  } catch {
    return { ...DEFAULT_LEAD_DOWNLOAD_CONFIG };
  }
}

export function saveStoredLeadDownloadConfig(config: LeadDownloadConfig): LeadDownloadConfig {
  const next: LeadDownloadConfig = {
    ...DEFAULT_LEAD_DOWNLOAD_CONFIG,
    ...config,
    updatedAt: Date.now(),
  };
  if (typeof window !== 'undefined' && window.localStorage) {
    try {
      window.localStorage.setItem(LEAD_DOWNLOAD_CONFIG_STORAGE_KEY, JSON.stringify(next));
      window.dispatchEvent(new CustomEvent(LEAD_DOWNLOAD_CONFIG_EVENT, { detail: next }));
    } catch {}
  }
  return next;
}

export function subscribeToLeadDownloadConfig(callback: (cfg: LeadDownloadConfig) => void): () => void {
  if (typeof window === 'undefined') return () => {};
  const handleCustom = (ev: Event) => {
    const detail = (ev as CustomEvent).detail;
    callback(detail ? { ...DEFAULT_LEAD_DOWNLOAD_CONFIG, ...detail } : getStoredLeadDownloadConfig());
  };
  const handleStorage = (ev: StorageEvent) => {
    if (!ev.key || ev.key === LEAD_DOWNLOAD_CONFIG_STORAGE_KEY) {
      callback(getStoredLeadDownloadConfig());
    }
  };
  window.addEventListener(LEAD_DOWNLOAD_CONFIG_EVENT, handleCustom);
  window.addEventListener('storage', handleStorage);
  return () => {
    window.removeEventListener(LEAD_DOWNLOAD_CONFIG_EVENT, handleCustom);
    window.removeEventListener('storage', handleStorage);
  };
}

export const getLeadCampaignValue = (l: Lead): string => String(l.campaign || l.campaignName || '').trim();
export const getLeadProjectValue = (l: Lead): string => String(l.projectInterested || l.project || '').trim();
export const getLeadSourceValue = (l: Lead): string => String(l.source || '').trim();

function getLeadNormalizedPhoneKey(lead: Lead): string {
  const rawPhone = String(lead.phone || (lead as any).contactNo || '').trim();
  if (!rawPhone) return '';
  const p10 = normalizePhone10(rawPhone);
  if (p10 && p10.length === 10) return p10;
  const digits = rawPhone.replace(/\D/g, '');
  if (digits.length >= 10) return digits.slice(-10);
  return digits.length >= 7 ? digits : '';
}

export interface LeadExecutiveResolved {
  key: string;
  staffId: string;
  name: string;
  isUnassigned: boolean;
}

export function resolveLeadExecutiveForDownload(
  lead: Lead,
  staffList: Staff[] = []
): LeadExecutiveResolved {
  const rawId = String(lead.assignedStaffId || '').trim();
  const rawName = String(lead.assignedTo || (lead as any).assignedStaff || '').trim();
  const rawNameLower = rawName.toLowerCase();

  const isPlaceholder = (val: string) => {
    const lower = val.toLowerCase();
    return !lower || lower === 'unassigned' || lower === 'unassigned queue';
  };

  if (rawId && !isPlaceholder(rawId)) {
    const byId = staffList.find(s => s.id === rawId);
    if (byId) {
      return { key: byId.id, staffId: byId.id, name: byId.name, isUnassigned: false };
    }
    if (!isPlaceholder(rawName)) {
      return { key: rawId, staffId: rawId, name: rawName, isUnassigned: false };
    }
    return { key: rawId, staffId: rawId, name: rawId, isUnassigned: false };
  }

  if (!isPlaceholder(rawName)) {
    const byName = staffList.find(s => String(s.name || '').trim().toLowerCase() === rawNameLower);
    if (byName) {
      return { key: byName.id, staffId: byName.id, name: byName.name, isUnassigned: false };
    }
    return { key: `name:${rawNameLower}`, staffId: '', name: rawName, isUnassigned: false };
  }

  return { key: 'Unassigned', staffId: '', name: 'Unassigned', isUnassigned: true };
}

export interface SalesExecutiveOption {
  value: string;
  label: string;
}

export function buildSalesExecutiveOptions(
  leads: Lead[],
  staffList: Staff[] = []
): SalesExecutiveOption[] {
  const map = new Map<string, string>();

  staffList.forEach(s => {
    if (!s || s.status === 'Inactive') return;
    const roleLower = String(s.role || '').toLowerCase();
    if (roleLower === 'accountant' || roleLower.includes('account')) return;
    map.set(s.id, s.name);
  });

  leads.forEach(l => {
    if (!l) return;
    const resolved = resolveLeadExecutiveForDownload(l, staffList);
    if (!resolved.isUnassigned && !map.has(resolved.key)) {
      map.set(resolved.key, resolved.name);
    }
  });

  const sorted = Array.from(map.entries())
    .map(([value, label]) => ({ value, label }))
    .sort((a, b) => a.label.localeCompare(b.label));

  return [{ value: 'Unassigned', label: 'Unassigned Leads' }, ...sorted];
}

export function doesLeadMatchExecutiveFilter(
  lead: Lead,
  selectedExecutive: string,
  staffList: Staff[] = []
): boolean {
  const filter = String(selectedExecutive || 'All').trim();
  if (!filter || filter === 'All') return true;

  const resolved = resolveLeadExecutiveForDownload(lead, staffList);
  if (filter === 'Unassigned') {
    return resolved.isUnassigned;
  }

  const filterLower = filter.toLowerCase();
  if (resolved.key.toLowerCase() === filterLower || resolved.staffId.toLowerCase() === filterLower) {
    return true;
  }
  if (resolved.name.toLowerCase() === filterLower) {
    return true;
  }

  // Allow matching when selectedExecutive is a staff ID whose name appears in rawName (or vice versa)
  const staffMatch = staffList.find(
    s => s.id === filter || String(s.name || '').trim().toLowerCase() === filterLower
  );
  if (staffMatch) {
    return (
      resolved.staffId === staffMatch.id ||
      resolved.name.toLowerCase() === String(staffMatch.name || '').trim().toLowerCase()
    );
  }

  return false;
}

export interface LeadDuplicateMeta {
  recordType: 'Unique' | 'Duplicate';
  phoneKey: string;
  groupSize: number;
  masterLeadId: string;
}

export interface PartitionedLeadDownloadData {
  allScopedLeads: Lead[];
  uniqueLeads: Lead[];
  duplicateLeads: Lead[];
  bothLeads: Lead[];
  metaByLeadId: Map<string, LeadDuplicateMeta>;
}

function choosePrimaryMasterLead(group: Lead[]): Lead {
  const sorted = [...group].sort((a, b) => {
    const aBooked = a.status === 'Booked' ? 10 : 0;
    const bBooked = b.status === 'Booked' ? 10 : 0;
    if (aBooked !== bBooked) return bBooked - aBooked;

    const aVisits = Array.isArray(a.visitHistory) ? a.visitHistory.length : 0;
    const bVisits = Array.isArray(b.visitHistory) ? b.visitHistory.length : 0;
    if (aVisits !== bVisits) return bVisits - aVisits;

    const aLogs = Array.isArray(a.changeLogs) ? a.changeLogs.length : 0;
    const bLogs = Array.isArray(b.changeLogs) ? b.changeLogs.length : 0;
    if (aLogs !== bLogs) return bLogs - aLogs;

    const aTime = new Date(a.createdDate || a.createdAt || 0).getTime() || 0;
    const bTime = new Date(b.createdDate || b.createdAt || 0).getTime() || 0;
    if (aTime !== bTime) return aTime - bTime;

    return String(a.id || '').localeCompare(String(b.id || ''));
  });
  return sorted[0];
}

/**
 * Filters leads by Settings criteria and partitions them cleanly into disjoint
 * `uniqueLeads` and `duplicateLeads` sets so `unique ∪ duplicate === both` with
 * zero missing or duplicated rows.
 */
export function partitionLeadsForDownload(
  leads: Lead[],
  config: LeadDownloadConfig,
  staffList: Staff[] = []
): PartitionedLeadDownloadData {
  // 1. Defensively deduplicate exact identical Lead IDs in memory
  const seenLeadIds = new Set<string>();
  const uniqueByIdLeads: Lead[] = [];
  for (const lead of leads || []) {
    if (!lead || !lead.id) continue;
    if (seenLeadIds.has(lead.id)) continue;
    seenLeadIds.add(lead.id);
    uniqueByIdLeads.push(lead);
  }

  // 2. Apply Settings dimension filters (Campaign, Project, Source) before phone duplicate classification
  const preExecLeads = uniqueByIdLeads.filter(l => {
    if (config.selectedCampaign !== 'All' && getLeadCampaignValue(l) !== config.selectedCampaign) return false;
    if (config.selectedProject !== 'All' && getLeadProjectValue(l) !== config.selectedProject) return false;
    if (config.selectedSource !== 'All' && getLeadSourceValue(l) !== config.selectedSource) return false;
    return true;
  });

  // 3. Classify every record cleanly into Unique vs Duplicate using normalized 10-digit phone groups
  const phoneGroups = new Map<string, Lead[]>();
  for (const lead of preExecLeads) {
    const phoneKey = getLeadNormalizedPhoneKey(lead);
    if (!phoneKey) continue;
    if (!phoneGroups.has(phoneKey)) phoneGroups.set(phoneKey, []);
    phoneGroups.get(phoneKey)!.push(lead);
  }

  const metaByLeadId = new Map<string, LeadDuplicateMeta>();
  const masterIdByPhone = new Map<string, string>();
  phoneGroups.forEach((group, phoneKey) => {
    const master = choosePrimaryMasterLead(group);
    masterIdByPhone.set(phoneKey, master.id);
  });

  const allUniqueClassified: Lead[] = [];
  const allDuplicateClassified: Lead[] = [];

  for (const lead of preExecLeads) {
    const phoneKey = getLeadNormalizedPhoneKey(lead);
    if (!phoneKey) {
      // Missing/invalid short phone numbers remain preserved in Unique so zero rows are ever dropped
      metaByLeadId.set(lead.id, {
        recordType: 'Unique',
        phoneKey: '',
        groupSize: 1,
        masterLeadId: lead.id,
      });
      allUniqueClassified.push(lead);
      continue;
    }

    const group = phoneGroups.get(phoneKey)!;
    const masterId = masterIdByPhone.get(phoneKey) || lead.id;
    if (lead.id === masterId) {
      metaByLeadId.set(lead.id, {
        recordType: 'Unique',
        phoneKey,
        groupSize: group.length,
        masterLeadId: masterId,
      });
      allUniqueClassified.push(lead);
    } else {
      metaByLeadId.set(lead.id, {
        recordType: 'Duplicate',
        phoneKey,
        groupSize: group.length,
        masterLeadId: masterId,
      });
      allDuplicateClassified.push(lead);
    }
  }

  // 4. Filter by Sales Executive while preserving exact disjoint partition
  const execFilter = config.selectedExecutive || 'All';
  const uniqueLeads = allUniqueClassified.filter(l => doesLeadMatchExecutiveFilter(l, execFilter, staffList));
  const duplicateLeads = allDuplicateClassified.filter(l => doesLeadMatchExecutiveFilter(l, execFilter, staffList));
  const bothLeads = preExecLeads.filter(l => doesLeadMatchExecutiveFilter(l, execFilter, staffList));

  return {
    allScopedLeads: preExecLeads,
    uniqueLeads,
    duplicateLeads,
    bothLeads,
    metaByLeadId,
  };
}

export interface ExecutiveLeadBucket {
  executiveKey: string;
  executiveLabel: string;
  leads: Lead[];
}

export function groupLeadsBySalesExecutive(
  leads: Lead[],
  staffList: Staff[] = []
): ExecutiveLeadBucket[] {
  const bucketMap = new Map<string, ExecutiveLeadBucket>();
  const seenIds = new Set<string>();

  for (const lead of leads) {
    if (!lead || !lead.id || seenIds.has(lead.id)) continue;
    seenIds.add(lead.id);
    const resolved = resolveLeadExecutiveForDownload(lead, staffList);
    if (!bucketMap.has(resolved.key)) {
      bucketMap.set(resolved.key, {
        executiveKey: resolved.key,
        executiveLabel: resolved.name,
        leads: [],
      });
    }
    bucketMap.get(resolved.key)!.leads.push(lead);
  }

  return Array.from(bucketMap.values()).sort((a, b) => {
    if (a.executiveKey === 'Unassigned') return 1;
    if (b.executiveKey === 'Unassigned') return -1;
    return a.executiveLabel.localeCompare(b.executiveLabel);
  });
}

export function getLeadsForDownloadScope(
  partition: PartitionedLeadDownloadData,
  scope: LeadDownloadScope
): Lead[] {
  if (scope === 'unique') return partition.uniqueLeads;
  if (scope === 'duplicate') return partition.duplicateLeads;
  return partition.bothLeads;
}

export interface PreparedLeadCSVPayload {
  filename: string;
  headers: string[];
  rows: (string | number)[][];
  filterSummary: string;
}

export function buildLeadExportCSVPayload(params: {
  records: Lead[];
  metaByLeadId: Map<string, LeadDuplicateMeta>;
  config: LeadDownloadConfig;
  staffList: Staff[];
  scope: LeadDownloadScope;
  executiveLabelOverride?: string;
}): PreparedLeadCSVPayload {
  const { records, metaByLeadId, config, staffList, scope, executiveLabelOverride } = params;

  const baseHeaders = [
    'Lead ID',
    'Lead Name',
    'Phone Number',
    'Email',
    'City / Location',
    'Project',
    'Campaign',
    'Source',
    'Requirement / Type',
    'Budget',
    'Stage / Status',
    'Sub-Status',
    'Priority',
    'Assigned Executive',
    'Branch',
    'Created Date',
    'Notes',
  ];

  const headers = config.includeRecordTypeColumn
    ? ['Lead ID', 'Record Type', 'Master Lead ID', ...baseHeaders.slice(1)]
    : baseHeaders;

  const rows = records.map(l => {
    const meta = metaByLeadId.get(l.id);
    const exec = resolveLeadExecutiveForDownload(l, staffList);
    const baseRow = [
      l.id,
      l.name || '',
      l.phone || (l as any).contactNo || '',
      l.email || '',
      l.city || '',
      getLeadProjectValue(l),
      getLeadCampaignValue(l),
      getLeadSourceValue(l),
      l.propertyType || '',
      l.budget ? formatINR(l.budget) : '',
      l.status || '',
      l.subStatus || '',
      l.priority || '',
      exec.name,
      l.branch || '',
      l.createdDate ? formatDate(l.createdDate) : '',
      (l.notes || '').replace(/[\r\n]+/g, ' '),
    ];

    if (config.includeRecordTypeColumn) {
      return [
        l.id,
        meta?.recordType || 'Unique',
        meta?.masterLeadId || l.id,
        ...baseRow.slice(1),
      ];
    }
    return baseRow;
  });

  const scopeLabel =
    scope === 'unique' ? 'Unique Leads' : scope === 'duplicate' ? 'Duplicate Leads' : 'Unique + Duplicate Leads';

  const filterParts: string[] = [`Type: ${scopeLabel}`];
  if (executiveLabelOverride) {
    filterParts.push(`Sales Executive: ${executiveLabelOverride}`);
  } else if (config.selectedExecutive !== 'All') {
    const staffMatch = staffList.find(s => s.id === config.selectedExecutive);
    filterParts.push(`Sales Executive: ${staffMatch?.name || config.selectedExecutive}`);
  }
  if (config.selectedCampaign !== 'All') filterParts.push(`Campaign: ${config.selectedCampaign}`);
  if (config.selectedProject !== 'All') filterParts.push(`Project: ${config.selectedProject}`);
  if (config.selectedSource !== 'All') filterParts.push(`Source: ${config.selectedSource}`);

  const filenameParts = ['leads', scope === 'both' ? 'unique_and_duplicate' : scope];
  if (executiveLabelOverride) {
    filenameParts.push(executiveLabelOverride);
  } else if (config.selectedExecutive !== 'All') {
    const staffMatch = staffList.find(s => s.id === config.selectedExecutive);
    filenameParts.push(staffMatch?.name || config.selectedExecutive);
  }
  if (config.selectedProject !== 'All') filenameParts.push(config.selectedProject);
  if (config.selectedCampaign !== 'All') filenameParts.push(config.selectedCampaign);
  if (config.selectedSource !== 'All') filenameParts.push(config.selectedSource);

  return {
    filename: filenameParts.join('_'),
    headers,
    rows,
    filterSummary: filterParts.join(' | '),
  };
}
