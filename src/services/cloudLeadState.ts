import type { Lead } from '../types';
import { isLeadDeleted, recordDeletedLeadTombstone } from '../utils/deletedRecords';

export type LeadSyncStatus = 'connecting' | 'synced' | 'pending' | 'offline' | 'error';
export interface CloudLeadState { leads: Lead[]; status: LeadSyncStatus; error?: string; lastServerSync?: number; }
export interface LeadDocumentChange { type: 'added' | 'modified' | 'removed'; id: string; lead?: Lead; }

/** An initial snapshot replaces caches completely, including a legitimate empty database. */
export function applyCloudLeadChanges(previous: Lead[], changes: LeadDocumentChange[], initial = false): Lead[] {
  const records = new Map<string, Lead>(initial ? [] : previous.map(lead => [lead.id, lead]));
  const removedIds = new Set<string>();
  for (const change of changes) {
    if (change.type === 'removed') {
      removedIds.add(change.id);
      records.delete(change.id);
      for (const [key, existing] of records.entries()) {
        if ((existing as any)?.displayId === change.id) {
          records.delete(key);
        }
      }
    } else if (change.lead) {
      if (isLeadDeleted(change.lead, removedIds)) {
        records.delete(change.id);
      } else {
        records.set(change.id, { ...change.lead, id: change.id });
      }
    }
  }
  return [...records.values()].filter(lead => !(lead as any)._mergedIntoLeadId && !isLeadDeleted(lead, removedIds));
}
function loadInitialCachedLeads(): Lead[] {
  if (typeof window === 'undefined') return [];
  try {
    if (!localStorage.getItem('boss_crm_clean_slate_20261127_v8')) return [];
    const raw = localStorage.getItem('boss_crm_leads_v105_authoritative') || localStorage.getItem('boss_crm_leads_cache_v1');
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed) && parsed.length > 0) {
        return (parsed as Lead[]).filter(lead => lead && !(lead as any)._mergedIntoLeadId && !isLeadDeleted(lead));
      }
    }
  } catch {}
  return [];
}

let state: CloudLeadState = { leads: loadInitialCachedLeads(), status: 'connecting' };
export function getCloudLeadState(): CloudLeadState { return state; }
export function getCloudLeads(): Lead[] { return state.leads; }
export function publishCloudLeadState(next: CloudLeadState) {
  state = {
    ...next,
    leads: (next.leads || []).filter(lead => lead && !(lead as any)._mergedIntoLeadId && !isLeadDeleted(lead)),
  };
  if (next.status === 'synced' && typeof window !== 'undefined') {
    try {
      localStorage.removeItem('boss_crm_leads_v105_authoritative');
      localStorage.removeItem('boss_crm_leads_cache_v1');
    } catch {}
  }
}

export function removeCloudLead(leadIds: string | string[]): Lead[] {
  const list = (Array.isArray(leadIds) ? leadIds : [leadIds]).filter(Boolean);
  if (list.length === 0) return state.leads;
  recordDeletedLeadTombstone(list);
  const nextLeads = applyCloudLeadChanges(
    state.leads,
    list.map(id => ({ type: 'removed' as const, id }))
  );
  publishCloudLeadState({
    ...state,
    leads: nextLeads,
  });
  return nextLeads;
}
