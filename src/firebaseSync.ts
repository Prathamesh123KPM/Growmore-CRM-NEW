import { supabase, createRealtimeChannel } from './supabase';
import { subscribeToCloudLeads, refreshCloudLeads, rowToLead, leadToRow } from './services/cloudLeadStore';
import { Lead, Staff } from './types';
import { validateAndNormalizeIndianPhone } from './utils/phoneValidation';

/**
 * Universal deep sanitization helper.
 */
export function cleanForFirestore<T>(data: T): T {
  if (data === undefined || data === null) return data;
  if (typeof data !== 'object') return data;
  if (Array.isArray(data)) return data.filter(item => item !== undefined).map(cleanForFirestore) as any;
  const result: Record<string, any> = {};
  for (const [key, value] of Object.entries(data as Record<string, any>)) {
    if (value !== undefined) {
      result[key] = typeof value === 'object' && value !== null ? cleanForFirestore(value) : value;
    }
  }
  return result as T;
}

export function cleanLeadForFirestore(lead: Lead): Record<string, any> {
  const clean = cleanForFirestore(lead) as Record<string, any>;
  if (lead.nextFollowUpDate && typeof lead.nextFollowUpDate === 'string' && lead.nextFollowUpDate.trim() && lead.nextFollowUpDate !== 'undefined') {
    clean.nextFollowUpDate = lead.nextFollowUpDate.trim();
  } else {
    delete clean.nextFollowUpDate;
  }
  if (lead.lastFollowUp && typeof lead.lastFollowUp === 'object') {
    clean.lastFollowUp = cleanForFirestore(lead.lastFollowUp);
  } else {
    delete clean.lastFollowUp;
  }
  const jsonClean: Record<string, any> = JSON.parse(JSON.stringify(clean));
  if ('nextFollowUpDate' in jsonClean && (!jsonClean.nextFollowUpDate || jsonClean.nextFollowUpDate === 'undefined')) {
    delete jsonClean.nextFollowUpDate;
  }
  delete jsonClean.password;
  delete jsonClean.plainPassword;
  delete jsonClean.rawPassword;

  if (lead.phone && typeof lead.phone === 'string' && lead.phone.trim()) {
    const phoneCheck = validateAndNormalizeIndianPhone(lead.phone);
    if (phoneCheck.isValid) {
      jsonClean.phone = phoneCheck.normalized;
    } else {
      delete jsonClean.phone;
    }
  }

  const st = typeof lead.status === 'string' ? lead.status.toLowerCase().trim() : '';
  const bookedStatuses = ['booked', 'booking', 'tentative booking', 'deal closed', 'won', 'booking approved'];
  if (!bookedStatuses.includes(st)) {
    delete jsonClean.bookedAt;
    delete jsonClean.bookingStatus;
    delete jsonClean.bookingApprovalStatus;
    delete jsonClean.bookingConfirmationStage;
    delete jsonClean.bookingCustomerName;
    delete jsonClean.bookingCustomerPhone;
    delete jsonClean.bookingValue;
    delete jsonClean.bookingAgreementValue;
  }

  return jsonClean;
}

/** Compatibility entry points sharing the centralized Supabase collection listener. */
export function subscribeToFirebaseLeads(onLeadsUpdated: (leads: Lead[]) => void, _initialFallbackLeads: Lead[] = []) {
  return subscribeToCloudLeads(state => onLeadsUpdated(state.leads));
}

export async function fetchFirebaseLeadsDirectly(): Promise<Lead[]> {
  return refreshCloudLeads();
}

function reportCloudWriteError(error: any, operation: string) {
  const message = `${operation} error: ${error?.message || error}`;
  console.error(message);
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent('crm:sync-error', { detail: { message } }));
  }
}

/**
 * Wipe ALL leads from Supabase
 */
export async function deleteAllLeadsFromFirebase() {
  try {
    const { error } = await supabase.from('leads').delete().neq('id', '');
    if (error) throw error;
    console.log('🗑️ Deleted all leads from Supabase database.');
    return true;
  } catch (err) {
    console.error('Failed to clear leads from Supabase:', err);
    return false;
  }
}

/**
 * Bulk sync ALL leads (including notes, change logs, follow-ups, and visit history) to Supabase
 */
export async function syncAllLeadsToFirebase(leads: Lead[]): Promise<number> {
  if (!leads?.length) return 0;
  let committed = 0;
  const chunkSize = 100;
  for (let index = 0; index < leads.length; index += chunkSize) {
    const chunk = leads.slice(index, index + chunkSize).filter(lead => lead?.id);
    const rows = chunk.map(leadToRow);
    try {
      const { error } = await supabase.from('leads').upsert(rows);
      if (error) throw error;
      committed += chunk.length;
    } catch (error) {
      reportCloudWriteError(error, `Saving leads (${committed}/${leads.length} saved)`);
      return committed;
    }
  }
  return committed;
}

export async function syncLeadToFirebase(lead: Lead): Promise<boolean> {
  if (!lead?.id) return false;
  try {
    const row = leadToRow(lead);
    const { error } = await supabase.from('leads').upsert(row);
    if (error) throw error;
    return true;
  } catch (error) {
    reportCloudWriteError(error, 'Saving lead');
    return false;
  }
}

export async function deleteLeadFromFirebase(leadId: string): Promise<boolean> {
  if (!leadId) return false;
  try {
    const { error } = await supabase.from('leads').delete().eq('id', leadId);
    if (error) throw error;
    return true;
  } catch (error) {
    reportCloudWriteError(error, 'Deleting lead');
    return false;
  }
}

/**
 * Bulk sync all staff accounts and credentials to Supabase
 */
export async function syncStaffToFirebase(staffList: Staff[]) {
  if (!staffList || staffList.length === 0) return;
  try {
    const rows = staffList.filter(s => s?.id).map(m => ({
      id: m.id,
      name: m.name || 'Staff',
      email: m.email || null,
      phone: m.phone || null,
      role: m.role || 'Telecaller',
      status: m.status || 'Active',
      branch: m.branch || (m as any).location || null,
      data: m,
      updated_at: new Date().toISOString()
    }));
    const { error } = await supabase.from('staff').upsert(rows);
    if (error) throw error;
  } catch (err) {
    reportCloudWriteError(err, 'Saving employees');
  }
}

/** Shared employee updates via Supabase Realtime */
export function subscribeToFirebaseStaff(onStaff: (staff: Staff[]) => void, onError?: (error: any) => void) {
  const fetchStaff = async () => {
    try {
      const { data, error } = await supabase.from('staff').select('*');
      if (error) throw error;
      if (data) {
        onStaff(data.map(r => (r.data || r) as Staff));
      }
    } catch (err) {
      onError?.(err);
    }
  };

  fetchStaff();

  const channel = createRealtimeChannel('staff_realtime')
    .on(
      'postgres_changes',
      { event: '*', schema: 'public', table: 'staff' },
      () => { fetchStaff(); }
    )
    .subscribe();

  return () => {
    supabase.removeChannel(channel);
  };
}

export async function deleteStaffFromFirebase(staffId: string) {
  try {
    const { error } = await supabase.from('staff').delete().eq('id', staffId);
    if (error) throw error;
  } catch (error) {
    reportCloudWriteError(error, 'Deleting employee');
  }
}

/** Direct async fetch of all Lead Routing Rules from Supabase */
export async function fetchFirebaseRoutingRulesDirectly(): Promise<any[]> {
  try {
    const { data, error } = await supabase.from('lead_routing_rules').select('*');
    if (error) throw error;
    return (data || []).map(r => r.data || r);
  } catch (err) {
    console.warn('Failed to fetch routing rules from Supabase:', err);
    return [];
  }
}

/** Real-time subscription to Lead Routing Rules */
export function subscribeToFirebaseRoutingRules(
  onRulesUpdated: (rules: any[]) => void,
  _initialFallbackRules: any[] = []
): () => void {
  const fetchRules = async () => {
    try {
      const { data, error } = await supabase.from('lead_routing_rules').select('*');
      if (!error && data) {
        onRulesUpdated(data.map(r => r.data || r));
      }
    } catch (err) {
      console.warn('Routing rules fetch error:', err);
    }
  };

  fetchRules();

  const channel = createRealtimeChannel('routing_rules_realtime')
    .on(
      'postgres_changes',
      { event: '*', schema: 'public', table: 'lead_routing_rules' },
      () => { fetchRules(); }
    )
    .subscribe();

  return () => {
    supabase.removeChannel(channel);
  };
}

export async function syncRoutingRuleToFirebase(rule: any): Promise<boolean> {
  if (!rule || !rule.id) return false;
  try {
    const { error } = await supabase.from('lead_routing_rules').upsert({
      id: rule.id,
      name: rule.name || rule.ruleName || rule.id,
      data: rule,
      updated_at: new Date().toISOString()
    });
    return !error;
  } catch (err) {
    console.error('Error syncing routing rule to Supabase:', err);
    return false;
  }
}

export async function syncAllRoutingRulesToFirebase(rules: any[]): Promise<boolean> {
  if (!rules || rules.length === 0) return true;
  try {
    const rows = rules.filter(r => r?.id).map(r => ({
      id: r.id,
      name: r.name || r.ruleName || r.id,
      data: r,
      updated_at: new Date().toISOString()
    }));
    const { error } = await supabase.from('lead_routing_rules').upsert(rows);
    return !error;
  } catch (err) {
    console.error('Error syncing routing rules to Supabase:', err);
    return false;
  }
}

export async function deleteRoutingRuleFromFirebase(ruleId: string): Promise<boolean> {
  if (!ruleId) return false;
  try {
    const { error } = await supabase.from('lead_routing_rules').delete().eq('id', ruleId);
    return !error;
  } catch (err) {
    console.error('Error deleting routing rule from Supabase:', err);
    return false;
  }
}

export async function deleteAllRoutingRulesFromFirebase(): Promise<boolean> {
  try {
    const { error } = await supabase.from('lead_routing_rules').delete().neq('id', '');
    return !error;
  } catch (err) {
    console.error('Error clearing routing rules:', err);
    return false;
  }
}

export async function syncCampaignAssignmentsToFirebase(assignmentMap: Record<string, any>) {
  try {
    const { error } = await supabase.from('campaign_assignments').upsert({
      id: 'global_map',
      data: assignmentMap,
      updated_at: new Date().toISOString()
    });
    if (error) console.warn('Supabase campaign assignments sync notice:', error.message);
  } catch (err) {
    console.warn('Supabase campaign assignments sync notice:', err);
  }
}

export function subscribeToFirebaseCampaignAssignments(
  onAssignmentsUpdated: (map: Record<string, any>) => void
): () => void {
  const fetchMap = async () => {
    try {
      const { data, error } = await supabase.from('campaign_assignments').select('data').eq('id', 'global_map').maybeSingle();
      if (!error && data?.data) {
        onAssignmentsUpdated(data.data);
      }
    } catch (err) {
      console.warn('Campaign assignments fetch notice:', err);
    }
  };

  fetchMap();

  const channel = createRealtimeChannel('campaign_assignments_realtime')
    .on(
      'postgres_changes',
      { event: '*', schema: 'public', table: 'campaign_assignments', filter: 'id=eq.global_map' },
      (payload) => {
        const newData = payload.new as any;
        if (newData?.data) onAssignmentsUpdated(newData.data);
      }
    )
    .subscribe();

  return () => {
    supabase.removeChannel(channel);
  };
}

export async function syncBranchTargetsToFirebase(branchTargets: Record<string, any>) {
  try {
    const { error } = await supabase.from('crm_settings').upsert({
      id: 'branch_targets',
      data: branchTargets,
      updated_at: new Date().toISOString()
    });
    if (error) console.warn('Supabase branch targets sync notice:', error.message);
  } catch (err) {
    console.warn('Supabase branch targets sync notice:', err);
  }
}

export function subscribeToFirebaseBranchTargets(
  onTargetsUpdated: (targets: Record<string, any>) => void
): () => void {
  const fetchTargets = async () => {
    try {
      const { data, error } = await supabase.from('crm_settings').select('data').eq('id', 'branch_targets').maybeSingle();
      if (!error && data?.data) {
        onTargetsUpdated(data.data);
      }
    } catch (err) {
      console.warn('Branch targets fetch notice:', err);
    }
  };

  fetchTargets();

  const channel = createRealtimeChannel('branch_targets_realtime')
    .on(
      'postgres_changes',
      { event: '*', schema: 'public', table: 'crm_settings', filter: 'id=eq.branch_targets' },
      (payload) => {
        const newData = payload.new as any;
        if (newData?.data) onTargetsUpdated(newData.data);
      }
    )
    .subscribe();

  return () => {
    supabase.removeChannel(channel);
  };
}

export async function syncEmployeeTargetsToFirebase(employeeTargets: Record<string, any>) {
  try {
    const { error } = await supabase.from('crm_settings').upsert({
      id: 'employee_targets',
      data: employeeTargets,
      updated_at: new Date().toISOString()
    });
    if (error) console.warn('Supabase employee targets sync notice:', error.message);
  } catch (err) {
    console.warn('Supabase employee targets sync notice:', err);
  }
}

export function subscribeToFirebaseEmployeeTargets(
  onTargetsUpdated: (targets: Record<string, any>) => void
): () => void {
  const fetchTargets = async () => {
    try {
      const { data, error } = await supabase.from('crm_settings').select('data').eq('id', 'employee_targets').maybeSingle();
      if (!error && data?.data) {
        onTargetsUpdated(data.data);
      }
    } catch (err) {
      console.warn('Employee targets fetch notice:', err);
    }
  };

  fetchTargets();

  const channel = createRealtimeChannel('employee_targets_realtime')
    .on(
      'postgres_changes',
      { event: '*', schema: 'public', table: 'crm_settings', filter: 'id=eq.employee_targets' },
      (payload) => {
        const newData = payload.new as any;
        if (newData?.data) onTargetsUpdated(newData.data);
      }
    )
    .subscribe();

  return () => {
    supabase.removeChannel(channel);
  };
}

export async function persistCloudLeadMerges(masters: Lead[], pairs: { masterId: string; secondaryId: string }[]): Promise<boolean> {
  const byId = new Map(masters.map(lead => [lead.id, lead]));
  const groups = new Map<string, string[]>();
  pairs.forEach(pair => groups.set(pair.masterId, [...(groups.get(pair.masterId) || []), pair.secondaryId]));

  try {
    for (const [masterId, secondaryIds] of groups) {
      const master = byId.get(masterId);
      if (!master) continue;

      // Update master lead
      await syncLeadToFirebase(master);

      // Update secondary leads
      for (const id of secondaryIds) {
        const { data: existing } = await supabase.from('leads').select('data').eq('id', id).maybeSingle();
        const updatedData = {
          ...(existing?.data || {}),
          _mergedIntoLeadId: masterId,
          _mergedAt: new Date().toISOString()
        };
        await supabase.from('leads').update({ data: updatedData, updated_at: new Date().toISOString() }).eq('id', id);
      }
    }
    return true;
  } catch (error) {
    reportCloudWriteError(error, 'Merging leads');
    return false;
  }
}

export async function syncAutomaticLeadUpdates(updates: Lead[], originals: Lead[]) {
  const before = new Map(originals.map(lead => [lead.id, lead]));
  const guardFields = ['assignedStaffId', 'assignedTo', 'status', 'transferLocked', 'isManuallyAssigned', 'notes', 'nextFollowUpDate', 'followUpHistory', 'visitHistory', 'changeLogs', 'lastFollowUp', 'routedRuleId', 'sequentialCurrentIndex', 'sequentialLastAssignedAt'];

  for (const updated of updates) {
    const original = before.get(updated.id);
    if (!original) continue;
    try {
      const { data: current } = await supabase.from('leads').select('*').eq('id', updated.id).maybeSingle();
      if (!current) continue;

      const saved = current.data || {};
      if (guardFields.some(key => JSON.stringify(saved[key] ?? null) !== JSON.stringify((original as any)[key] ?? null))) {
        continue;
      }

      const row = leadToRow(updated);
      await supabase.from('leads').upsert(row);
    } catch (error) {
      reportCloudWriteError(error, 'Automatic lead assignment');
    }
  }
}
