import { supabase, createRealtimeChannel } from '../supabase';
import type { Lead } from '../types';
import { applyCloudLeadChanges, getCloudLeadState, publishCloudLeadState, type CloudLeadState } from './cloudLeadState';
import { loadLeadsFromIdb, saveLeadsToIdb, PRIMARY_LEADS_KEY } from '../utils/crmStorage';

// Eager hydration disabled to prevent resurrecting stale purged leads cache

export function rowToLead(row: any): Lead {
  if (!row) return {} as Lead;
  const leadData = (row.data && typeof row.data === 'object') ? row.data : {};
  return {
    ...leadData,
    id: row.id || leadData.id,
    name: row.name ?? leadData.name ?? 'Unnamed',
    phone: row.phone ?? leadData.phone ?? '',
    email: row.email ?? leadData.email ?? '',
    city: row.city ?? leadData.city ?? '',
    budget: row.budget ?? leadData.budget ?? '',
    status: row.status ?? leadData.status ?? 'New Lead',
    stage: row.stage ?? leadData.stage ?? row.status ?? 'New Lead',
    priority: row.priority ?? leadData.priority ?? 'Medium',
    assignedStaffId: row.assigned_staff_id ?? leadData.assignedStaffId ?? 'unassigned',
    assignedTo: row.assigned_to ?? leadData.assignedTo ?? 'Unassigned',
    branch: row.branch ?? leadData.branch,
    project: row.project ?? leadData.project ?? leadData.projectInterested,
    projectInterested: leadData.projectInterested ?? row.project ?? '',
    source: row.source ?? leadData.source ?? 'Facebook',
    campaign: row.campaign ?? leadData.campaign ?? '',
    createdAt: row.created_at ? new Date(row.created_at).toISOString() : leadData.createdAt,
    createdDate: leadData.createdDate || (row.created_at ? new Date(row.created_at).toISOString().split('T')[0] : '')
  } as Lead;
}

export function leadToRow(lead: Lead) {
  let createdAtDate: string | null = null;
  const rawDate = lead.createdAt || lead.created_time || lead.createdDate;
  if (rawDate) {
    const d = new Date(rawDate);
    if (!isNaN(d.getTime())) createdAtDate = d.toISOString();
  }

  // Strip plain text passwords
  const cleanData = JSON.parse(JSON.stringify(lead));
  delete cleanData.password;
  delete cleanData.plainPassword;
  delete cleanData.rawPassword;

  return {
    id: lead.id,
    name: lead.name || 'Unnamed',
    phone: lead.phone || null,
    email: lead.email || null,
    city: lead.city || null,
    budget: lead.budget || null,
    status: lead.status || 'New Lead',
    stage: lead.stage || lead.status || 'New Lead',
    priority: lead.priority || 'Medium',
    assigned_staff_id: lead.assignedStaffId || 'unassigned',
    assigned_to: lead.assignedTo || 'Unassigned',
    branch: lead.branch || null,
    project: lead.project || lead.projectInterested || null,
    source: lead.source || 'Facebook',
    campaign: lead.campaign || null,
    created_at: createdAtDate,
    updated_at: new Date().toISOString(),
    data: cleanData
  };
}

const listeners = new Set<(state: CloudLeadState) => void>();
let realtimeChannel: any = null;
let cleanupNetwork: (() => void) | undefined;

function emit(next: CloudLeadState) {
  publishCloudLeadState(next);
  listeners.forEach(listener => listener(next));
}

async function loadAllLeads(): Promise<Lead[]> {
  const pageSize = 1000;
  // Concurrently fetch chunks in parallel without waiting for full table count
  const initialBatches = [0, 1, 2, 3];
  const promises = initialBatches.map(i =>
    Promise.resolve(
      supabase
        .from('leads')
        .select('*')
        .order('created_at', { ascending: false })
        .range(i * pageSize, (i + 1) * pageSize - 1)
    )
  );

  const results = await Promise.all(promises);
  const allLeads: Lead[] = [];
  let reachedEnd = false;

  for (let i = 0; i < results.length; i++) {
    const res = results[i];
    if (res.error) throw res.error;
    if (res.data && res.data.length > 0) {
      for (const row of res.data) {
        allLeads.push(rowToLead(row));
      }
      if (res.data.length < pageSize) {
        reachedEnd = true;
        break;
      }
    } else {
      reachedEnd = true;
      break;
    }
  }

  // Progressive emit if no cached leads were present
  if (allLeads.length > 0 && getCloudLeadState().leads.length === 0) {
    emit({ leads: allLeads, status: 'connecting' });
  }

  // Handle databases with more than 4,000 leads
  if (!reachedEnd) {
    let offset = initialBatches.length * pageSize;
    while (!reachedEnd) {
      const nextBatch = [0, 1, 2, 3].map(i =>
        Promise.resolve(
          supabase
            .from('leads')
            .select('*')
            .order('created_at', { ascending: false })
            .range(offset + i * pageSize, offset + (i + 1) * pageSize - 1)
        )
      );
      const nextResults = await Promise.all(nextBatch);
      for (const res of nextResults) {
        if (res.error) throw res.error;
        if (res.data && res.data.length > 0) {
          for (const row of res.data) {
            allLeads.push(rowToLead(row));
          }
          if (res.data.length < pageSize) {
            reachedEnd = true;
            break;
          }
        } else {
          reachedEnd = true;
          break;
        }
      }
      offset += 4 * pageSize;
    }
  }

  return allLeads;
}

function persistLeadsToLocalCache(leads: Lead[]) {
  if (typeof window === 'undefined' || !leads || leads.length === 0) return;
  // 1. Asynchronously persist full dataset to IndexedDB (virtually unlimited quota)
  saveLeadsToIdb(leads).catch(() => {});

  // 2. Persist fast summary to localStorage for 0ms instantaneous boot
  try {
    localStorage.setItem(PRIMARY_LEADS_KEY, JSON.stringify(leads.slice(0, 1500)));
  } catch {
    try {
      const minimal = leads.map(l => ({
        id: l.id,
        name: l.name,
        phone: l.phone,
        status: l.status,
        stage: l.stage,
        assignedTo: l.assignedTo,
        assignedStaffId: l.assignedStaffId,
        branch: l.branch,
        project: l.project,
        source: l.source,
        createdDate: l.createdDate,
        createdAt: l.createdAt
      }));
      localStorage.setItem(PRIMARY_LEADS_KEY, JSON.stringify(minimal));
    } catch {}
  }
}

function start() {
  emit({ ...getCloudLeadState(), status: 'connecting' });

  // Initial fetch from Supabase
  loadAllLeads().then(leads => {
    emit({ leads, status: 'synced', lastServerSync: Date.now() });
    persistLeadsToLocalCache(leads);
  }).catch(error => {
    console.error('[Supabase Lead Store] Initial fetch error:', error);
    // Never wipe out existing cached leads on network error!
    emit({ ...getCloudLeadState(), status: 'error', error: error?.message || 'Failed to fetch leads' });
  });

  // Subscribe to Supabase Realtime changes
  realtimeChannel = createRealtimeChannel('crm_leads')
    .on(
      'postgres_changes',
      { event: '*', schema: 'public', table: 'leads' },
      (payload) => {
        const previous = getCloudLeadState();
        if (payload.eventType === 'INSERT') {
          const lead = rowToLead(payload.new);
          const nextLeads = applyCloudLeadChanges(previous.leads, [{ type: 'added', id: lead.id, lead }]);
          emit({ leads: nextLeads, status: 'synced', lastServerSync: Date.now() });
          persistLeadsToLocalCache(nextLeads);
        } else if (payload.eventType === 'UPDATE') {
          const lead = rowToLead(payload.new);
          const nextLeads = applyCloudLeadChanges(previous.leads, [{ type: 'modified', id: lead.id, lead }]);
          emit({ leads: nextLeads, status: 'synced', lastServerSync: Date.now() });
          persistLeadsToLocalCache(nextLeads);
        } else if (payload.eventType === 'DELETE') {
          const id = (payload.old as any)?.id;
          if (id) {
            const nextLeads = applyCloudLeadChanges(previous.leads, [{ type: 'removed', id }]);
            emit({ leads: nextLeads, status: 'synced', lastServerSync: Date.now() });
            persistLeadsToLocalCache(nextLeads);
          }
        }
      }
    )
    .subscribe((status) => {
      if (status === 'SUBSCRIBED') {
        // Connected to Realtime
      } else if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT') {
        console.warn(`[Supabase Realtime] Channel status: ${status}`);
      }
    });

  if (typeof window !== 'undefined') {
    const offline = () => emit({ ...getCloudLeadState(), status: 'offline' });
    const online = () => {
      emit({ ...getCloudLeadState(), status: 'connecting' });
      loadAllLeads().then(leads => {
        emit({ leads, status: 'synced', lastServerSync: Date.now() });
        persistLeadsToLocalCache(leads);
      });
    };
    window.addEventListener('offline', offline);
    window.addEventListener('online', online);
    cleanupNetwork = () => {
      window.removeEventListener('offline', offline);
      window.removeEventListener('online', online);
    };
  }
}

export function subscribeToCloudLeads(listener: (state: CloudLeadState) => void) {
  listeners.add(listener);
  listener(getCloudLeadState());
  if (!realtimeChannel) start();
  return () => {
    listeners.delete(listener);
    if (!listeners.size) {
      if (realtimeChannel) {
        supabase.removeChannel(realtimeChannel);
        realtimeChannel = null;
      }
      cleanupNetwork?.();
      cleanupNetwork = undefined;
      // Preserve current leads in memory even if listeners temporarily detach (e.g. React StrictMode)
      publishCloudLeadState({ ...getCloudLeadState(), status: 'connecting' });
    }
  };
}

export async function refreshCloudLeads(): Promise<Lead[]> {
  const leads = await loadAllLeads();
  emit({ leads, status: 'synced', lastServerSync: Date.now() });
  return leads;
}
