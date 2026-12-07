import { supabase, createRealtimeChannel, isSupabaseQuotaBlocked } from './supabase';
import { subscribeToCloudLeads, refreshCloudLeads, rowToLead, leadToRow, CLEAN_SLATE_VERSION } from './services/cloudLeadStore';
import { Lead, Staff } from './types';
import { validateAndNormalizeIndianPhone, resolveLeadPhone } from './utils/phoneValidation';
import { db, doc, setDoc, deleteDoc, writeBatch, collection, getDocs, onSnapshot } from './firebase';
import { pruneLegacyStorageKeys } from './utils/crmStorage';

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
  clean._cleanSlateVersion = CLEAN_SLATE_VERSION;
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
      const fallbackPhone = resolveLeadPhone(lead);
      const rawDigits = lead.phone.replace(/\D/g, '');
      if (fallbackPhone) {
        jsonClean.phone = fallbackPhone;
      } else if (rawDigits.length >= 7 && !/^(?:\+?91[\s\-]?)?$/.test(lead.phone.trim())) {
        jsonClean.phone = lead.phone.trim();
      } else {
        delete jsonClean.phone;
      }
    }
  }

  const st = typeof lead.status === 'string' ? lead.status.toLowerCase().trim() : '';
  const bookedStatuses = ['booked', 'booking', 'booking done', 'bookings done', 'tentative booking', 'deal closed', 'won', 'booking approved'];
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
  const rawMessage = String(error?.message || error || 'Unknown sync error');
  console.error(`${operation} error:`, rawMessage);

  let uiMessage = `${operation} error: ${rawMessage.split('\n')[0].slice(0, 180)}`;
  if (
    rawMessage.includes('QuotaExceededError') ||
    rawMessage.includes('exceeded the quota') ||
    rawMessage.includes('INTERNAL ASSERTION FAILED')
  ) {
    pruneLegacyStorageKeys();
    uiMessage = `${operation}: browser local storage cache was full and has been cleaned. Refresh page if syncing pauses.`;
  }

  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent('crm:sync-error', { detail: { message: uiMessage } }));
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
 * Bulk sync ALL leads (including notes, change logs, follow-ups, and visit history) to Firebase Firestore and Supabase
 */
export async function syncAllLeadsToFirebase(leads: Lead[]): Promise<number> {
  if (!leads?.length) return 0;
  let committed = 0;

  // 1. Sync to Firebase Firestore in batches of 400 (Firestore limit is 500 ops per batch)
  try {
    const firestoreBatchSize = 400;
    for (let index = 0; index < leads.length; index += firestoreBatchSize) {
      const chunk = leads.slice(index, index + firestoreBatchSize).filter(lead => lead?.id);
      const batch = writeBatch(db);
      for (const lead of chunk) {
        batch.set(doc(db, 'leads', lead.id), cleanLeadForFirestore(lead));
      }
      await batch.commit();
      committed += chunk.length;
    }
    console.log(`✓ Firebase Firestore: successfully synced ${committed} leads.`);
  } catch (fErr) {
    console.warn('[Firebase Firestore] syncAllLeads notice:', fErr);
  }

  // 2. Dual-write to Supabase in chunks of 100
  try {
    const chunkSize = 100;
    for (let index = 0; index < leads.length; index += chunkSize) {
      const chunk = leads.slice(index, index + chunkSize).filter(lead => lead?.id);
      const rows = chunk.map(leadToRow);
      await supabase.from('leads').upsert(rows);
    }
  } catch (error) {
    // If Supabase quota is restricted, Firebase Firestore keeps data safe
  }

  return committed || leads.length;
}

export async function syncLeadToFirebase(lead: Lead): Promise<boolean> {
  if (!lead?.id) return false;
  let firestoreSuccess = false;

  // 1. Write to Firebase Firestore
  try {
    const docRef = doc(db, 'leads', lead.id);
    await setDoc(docRef, cleanLeadForFirestore(lead));
    firestoreSuccess = true;
  } catch (fErr) {
    console.warn('[Firebase Firestore] Failed to sync lead:', fErr);
  }

  // 2. Dual-write to Supabase
  try {
    const row = leadToRow(lead);
    const { error } = await supabase.from('leads').upsert(row);
    if (!error) return true;
  } catch (error) {
    if (!firestoreSuccess) {
      reportCloudWriteError(error, 'Saving lead');
      return false;
    }
  }
  return true;
}

export async function deleteLeadFromFirebase(leadId: string): Promise<boolean> {
  if (!leadId) return false;

  // 1. Delete from Firebase Firestore
  try {
    const docRef = doc(db, 'leads', leadId);
    await deleteDoc(docRef);
  } catch (fErr) {
    console.warn('[Firebase Firestore] Delete error:', fErr);
  }

  // 2. Delete from Supabase
  try {
    const { error } = await supabase.from('leads').delete().eq('id', leadId);
    if (error) throw error;
  } catch (error) {
    // ignore
  }
  return true;
}

/**
 * Bulk sync all staff accounts and credentials to Firebase Firestore and Supabase
 */
export async function syncStaffToFirebase(staffList: Staff[]) {
  if (!staffList || staffList.length === 0) return;

  // 1. Write to Firebase Firestore
  try {
    const batch = writeBatch(db);
    for (const m of staffList) {
      if (m?.id) {
        batch.set(doc(db, 'staff', m.id), cleanForFirestore(m));
      }
    }
    await batch.commit();
    console.log(`✓ Firebase Firestore: synced ${staffList.length} staff records.`);
  } catch (fErr) {
    console.warn('[Firebase Firestore] syncStaff notice:', fErr);
  }

  // 2. Dual-write to Supabase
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
    await supabase.from('staff').upsert(rows);
  } catch (err) {
    // ignore
  }
}

/** Shared employee updates via Firebase Firestore and Supabase Realtime */
export function subscribeToFirebaseStaff(onStaff: (staff: Staff[]) => void, onError?: (error: any) => void) {
  let cachedStaff: Staff[] = [];

  // 1. Listen to Firebase Firestore Realtime
  let unsubFirestore: (() => void) | null = null;
  try {
    unsubFirestore = onSnapshot(collection(db, 'staff'), (snapshot) => {
      if (!snapshot.empty) {
        const list: Staff[] = [];
        snapshot.forEach(d => {
          const s = d.data() as Staff;
          if (s?.id) list.push(s);
        });
        if (list.length > 0) {
          cachedStaff = list;
          onStaff(cachedStaff);
        }
      }
    }, (err) => {
      console.warn('[Firebase Firestore] Staff subscription notice:', err);
    });
  } catch (e) {
    console.warn('[Firebase Firestore] Staff realtime init notice:', e);
  }

  // 2. Supabase fetch and channel listener (skipped when quota-restricted)
  let channel: any = null;
  if (!isSupabaseQuotaBlocked()) {
    const fetchStaff = async () => {
      try {
        const { data, error } = await supabase.from('staff').select('id, name, email, phone, role, status, branch, data, updated_at');
        if (!error && data && data.length > 0) {
          cachedStaff = data.map(r => (r.data || r) as Staff);
          onStaff(cachedStaff);
        }
      } catch (err) {
        onError?.(err);
      }
    };

    fetchStaff();

    channel = createRealtimeChannel('staff_realtime')
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'staff' },
        (payload) => {
          if (payload.eventType === 'INSERT') {
            const newMember = (payload.new?.data || payload.new) as Staff;
            if (newMember?.id) {
              cachedStaff = [...cachedStaff.filter(s => s.id !== newMember.id), newMember];
              onStaff(cachedStaff);
            }
          } else if (payload.eventType === 'UPDATE') {
            const updatedMember = (payload.new?.data || payload.new) as Staff;
            if (updatedMember?.id) {
              cachedStaff = cachedStaff.map(s => s.id === updatedMember.id ? updatedMember : s);
              onStaff(cachedStaff);
            }
          } else if (payload.eventType === 'DELETE') {
            const deletedId = (payload.old as any)?.id;
            if (deletedId) {
              cachedStaff = cachedStaff.filter(s => s.id !== deletedId);
              onStaff(cachedStaff);
            }
          }
        }
      )
      .subscribe();
  }

  return () => {
    unsubFirestore?.();
    if (channel) supabase.removeChannel(channel);
  };
}

export async function deleteStaffFromFirebase(staffId: string) {
  try {
    await deleteDoc(doc(db, 'staff', staffId));
  } catch (fErr) {
    console.warn('[Firebase Firestore] Delete staff error:', fErr);
  }
  try {
    const { error } = await supabase.from('staff').delete().eq('id', staffId);
    if (error) throw error;
  } catch (error) {
    reportCloudWriteError(error, 'Deleting employee');
  }
}

/** Direct async fetch of all Lead Routing Rules from Firebase Firestore / Supabase */
export async function fetchFirebaseRoutingRulesDirectly(): Promise<any[]> {
  try {
    const snap = await getDocs(collection(db, 'lead_routing_rules'));
    const rules: any[] = [];
    snap.forEach(d => {
      const r = d.data();
      if (r?.id) rules.push(r);
    });
    if (!snap.empty || !snap.metadata.fromCache) {
      return rules;
    }
  } catch (fErr) {
    console.warn('[Firebase Firestore] fetchRules notice:', fErr);
  }

  try {
    const { data, error } = await supabase.from('lead_routing_rules').select('id, name, data, updated_at');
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
  let cachedRules: any[] = [];

  // 1. Firebase Firestore Realtime Listener
  let unsubFirestore: (() => void) | null = null;
  try {
    unsubFirestore = onSnapshot(collection(db, 'lead_routing_rules'), (snap) => {
      const rules: any[] = [];
      snap.forEach(d => {
        const r = d.data();
        if (r?.id) rules.push(r);
      });
      if (!snap.empty || !snap.metadata.fromCache) {
        cachedRules = rules;
        try {
          if (typeof localStorage !== 'undefined') {
            localStorage.setItem('boss_crm_lead_routing_rules_v1', JSON.stringify(rules));
          }
        } catch {}
        onRulesUpdated(cachedRules);
      }
    }, (err) => {
      console.warn('[Firebase Firestore] Routing rules subscription notice:', err);
    });
  } catch (e) {
    console.warn('[Firebase Firestore] Routing rules init notice:', e);
  }

  let channel: any = null;
  if (!isSupabaseQuotaBlocked()) {
    const fetchRules = async () => {
      try {
        const { data, error } = await supabase.from('lead_routing_rules').select('id, name, data, updated_at');
        if (!error && data && data.length > 0) {
          cachedRules = data.map(r => r.data || r);
          onRulesUpdated(cachedRules);
        }
      } catch (err) {
        console.warn('Routing rules fetch error:', err);
      }
    };

    fetchRules();

    channel = createRealtimeChannel('routing_rules_realtime')
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'lead_routing_rules' },
        (payload) => {
          if (payload.eventType === 'INSERT') {
            const newRule = payload.new?.data || payload.new;
            if (newRule?.id) {
              cachedRules = [...cachedRules.filter(r => r.id !== newRule.id), newRule];
              onRulesUpdated(cachedRules);
            }
          } else if (payload.eventType === 'UPDATE') {
            const updatedRule = payload.new?.data || payload.new;
            if (updatedRule?.id) {
              cachedRules = cachedRules.map(r => r.id === updatedRule.id ? updatedRule : r);
              onRulesUpdated(cachedRules);
            }
          } else if (payload.eventType === 'DELETE') {
            const deletedId = (payload.old as any)?.id;
            if (deletedId) {
              cachedRules = cachedRules.filter(r => r.id !== deletedId);
              onRulesUpdated(cachedRules);
            }
          }
        }
      )
      .subscribe();
  }

  return () => {
    unsubFirestore?.();
    if (channel) supabase.removeChannel(channel);
  };
}

export async function syncRoutingRuleToFirebase(rule: any): Promise<boolean> {
  if (!rule || !rule.id) return false;
  try {
    await setDoc(doc(db, 'lead_routing_rules', rule.id), cleanForFirestore(rule));
  } catch (fErr) {
    console.warn('[Firebase Firestore] Routing rule save notice:', fErr);
  }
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
    const batch = writeBatch(db);
    for (const r of rules) {
      if (r?.id) batch.set(doc(db, 'lead_routing_rules', r.id), cleanForFirestore(r));
    }
    await batch.commit();
  } catch (fErr) {
    console.warn('[Firebase Firestore] Batch rules save notice:', fErr);
  }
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
    await deleteDoc(doc(db, 'lead_routing_rules', ruleId));
  } catch (fErr) {
    console.warn('[Firebase Firestore] Delete rule error:', fErr);
  }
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
    const snap = await getDocs(collection(db, 'lead_routing_rules'));
    const docs = snap.docs;
    for (let i = 0; i < docs.length; i += 400) {
      const batch = writeBatch(db);
      docs.slice(i, i + 400).forEach(d => batch.delete(doc(db, 'lead_routing_rules', d.id)));
      await batch.commit();
    }
  } catch (fErr) {
    console.warn('[Firebase Firestore] Error clearing routing rules:', fErr);
  }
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
    await setDoc(doc(db, 'crm_settings', 'campaign_assignments_global_map'), { data: assignmentMap, updated_at: new Date().toISOString() });
  } catch {}
  if (isSupabaseQuotaBlocked()) return;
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
  let unsubFirestore: (() => void) | null = null;
  try {
    unsubFirestore = onSnapshot(doc(db, 'crm_settings', 'campaign_assignments_global_map'), (snap) => {
      const val = snap.data();
      if (val?.data && typeof val.data === 'object') onAssignmentsUpdated(val.data);
    }, () => {});
  } catch {}

  let channel: any = null;
  if (!isSupabaseQuotaBlocked()) {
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

    channel = createRealtimeChannel('campaign_assignments_realtime')
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'campaign_assignments', filter: 'id=eq.global_map' },
        (payload) => {
          const newData = payload.new as any;
          if (newData?.data) onAssignmentsUpdated(newData.data);
        }
      )
      .subscribe();
  }

  return () => {
    unsubFirestore?.();
    if (channel) supabase.removeChannel(channel);
  };
}

export async function syncBranchTargetsToFirebase(branchTargets: Record<string, any>) {
  try {
    await setDoc(doc(db, 'crm_settings', 'branch_targets'), { data: branchTargets, updated_at: new Date().toISOString() });
  } catch {}
  if (isSupabaseQuotaBlocked()) return;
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
  let unsubFirestore: (() => void) | null = null;
  try {
    unsubFirestore = onSnapshot(doc(db, 'crm_settings', 'branch_targets'), (snap) => {
      const val = snap.data();
      if (val?.data && typeof val.data === 'object') onTargetsUpdated(val.data);
    }, () => {});
  } catch {}

  let channel: any = null;
  if (!isSupabaseQuotaBlocked()) {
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

    channel = createRealtimeChannel('branch_targets_realtime')
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'crm_settings', filter: 'id=eq.branch_targets' },
        (payload) => {
          const newData = payload.new as any;
          if (newData?.data) onTargetsUpdated(newData.data);
        }
      )
      .subscribe();
  }

  return () => {
    unsubFirestore?.();
    if (channel) supabase.removeChannel(channel);
  };
}

export async function syncEmployeeTargetsToFirebase(employeeTargets: Record<string, any>) {
  try {
    await setDoc(doc(db, 'crm_settings', 'employee_targets'), { data: employeeTargets, updated_at: new Date().toISOString() });
  } catch {}
  if (isSupabaseQuotaBlocked()) return;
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
  let unsubFirestore: (() => void) | null = null;
  try {
    unsubFirestore = onSnapshot(doc(db, 'crm_settings', 'employee_targets'), (snap) => {
      const val = snap.data();
      if (val?.data && typeof val.data === 'object') onTargetsUpdated(val.data);
    }, () => {});
  } catch {}

  let channel: any = null;
  if (!isSupabaseQuotaBlocked()) {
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

    channel = createRealtimeChannel('employee_targets_realtime')
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'crm_settings', filter: 'id=eq.employee_targets' },
        (payload) => {
          const newData = payload.new as any;
          if (newData?.data) onTargetsUpdated(newData.data);
        }
      )
      .subscribe();
  }

  return () => {
    unsubFirestore?.();
    if (channel) supabase.removeChannel(channel);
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

  // Fast batch write to Firestore when Supabase is quota-blocked or unavailable
  const safeFirestoreUpdates: Lead[] = [];
  for (const updated of updates) {
    const original = before.get(updated.id);
    if (!original) continue;
    if (isSupabaseQuotaBlocked()) {
      safeFirestoreUpdates.push(updated);
      continue;
    }
    try {
      const { data: current } = await supabase.from('leads').select('*').eq('id', updated.id).maybeSingle();
      if (!current) {
        safeFirestoreUpdates.push(updated);
        continue;
      }

      const saved = current.data || {};
      if (guardFields.some(key => JSON.stringify(saved[key] ?? null) !== JSON.stringify((original as any)[key] ?? null))) {
        continue;
      }

      safeFirestoreUpdates.push(updated);
      const row = leadToRow(updated);
      await supabase.from('leads').upsert(row);
    } catch (error) {
      safeFirestoreUpdates.push(updated);
    }
  }

  if (safeFirestoreUpdates.length > 0) {
    try {
      const chunkSize = 50;
      for (let i = 0; i < safeFirestoreUpdates.length; i += chunkSize) {
        const batch = writeBatch(db);
        for (const lead of safeFirestoreUpdates.slice(i, i + chunkSize)) {
          if (lead?.id) batch.set(doc(db, 'leads', lead.id), cleanLeadForFirestore(lead), { merge: true });
        }
        await batch.commit();
        if (i + chunkSize < safeFirestoreUpdates.length) {
          await new Promise(resolve => setTimeout(resolve, 25));
        }
      }
    } catch (err) {
      reportCloudWriteError(err, 'Automatic lead assignment');
    }
  }
}


export async function saveCompanyProfileToCloud(profile: Record<string, any>): Promise<void> {
  try {
    await setDoc(doc(db, 'crm_settings', 'company_profile'), { data: profile, updated_at: new Date().toISOString() });
  } catch (err) {
    console.warn('Firestore company profile sync notice:', err);
  }
}

export function subscribeToCompanyProfile(onProfileUpdated: (profile: Record<string, any>) => void): () => void {
  let unsubFirestore: (() => void) | undefined;
  try {
    unsubFirestore = onSnapshot(doc(db, 'crm_settings', 'company_profile'), (snap) => {
      if (snap.exists() && snap.data()?.data) {
        onProfileUpdated(snap.data().data);
      }
    }, () => {});
  } catch {}
  return () => {
    unsubFirestore?.();
  };
}
