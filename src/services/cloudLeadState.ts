import type { Lead } from '../types';
export type LeadSyncStatus = 'connecting' | 'synced' | 'pending' | 'offline' | 'error';
export interface CloudLeadState { leads: Lead[]; status: LeadSyncStatus; error?: string; lastServerSync?: number; }
export interface LeadDocumentChange { type: 'added' | 'modified' | 'removed'; id: string; lead?: Lead; }

/** An initial snapshot replaces caches completely, including a legitimate empty database. */
export function applyCloudLeadChanges(previous: Lead[], changes: LeadDocumentChange[], initial = false): Lead[] {
  const records = new Map<string, Lead>(initial ? [] : previous.map(lead => [lead.id, lead]));
  for (const change of changes) {
    if (change.type === 'removed') records.delete(change.id);
    else if (change.lead) records.set(change.id, { ...change.lead, id: change.id });
  }
  return [...records.values()].filter(lead => !(lead as any)._mergedIntoLeadId);
}
function loadInitialCachedLeads(): Lead[] {
  if (typeof window === 'undefined') return [];
  try {
    if (!localStorage.getItem('boss_crm_clean_slate_20261127_v8')) return [];
    const raw = localStorage.getItem('boss_crm_leads_v105_authoritative') || localStorage.getItem('boss_crm_leads_cache_v1');
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed) && parsed.length > 0) {
        return parsed as Lead[];
      }
    }
  } catch {}
  return [];
}

let state: CloudLeadState = { leads: loadInitialCachedLeads(), status: 'connecting' };
export function getCloudLeadState(): CloudLeadState { return state; }
export function getCloudLeads(): Lead[] { return state.leads; }
export function publishCloudLeadState(next: CloudLeadState) {
  state = next;
  if (next.status === 'synced' && typeof window !== 'undefined') {
    try {
      localStorage.removeItem('boss_crm_leads_v105_authoritative');
      localStorage.removeItem('boss_crm_leads_cache_v1');
    } catch {}
  }
}
