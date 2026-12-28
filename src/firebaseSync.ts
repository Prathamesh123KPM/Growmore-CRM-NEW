import { supabase, createRealtimeChannel, isSupabaseQuotaBlocked } from './supabase';
import { subscribeToCloudLeads, refreshCloudLeads, rowToLead, leadToRow, CLEAN_SLATE_VERSION } from './services/cloudLeadStore';
import { Lead, Staff } from './types';
import { validateAndNormalizeIndianPhone, resolveLeadPhone } from './utils/phoneValidation';
import { db, doc, setDoc, deleteDoc, writeBatch, collection, getDocs, onSnapshot, query, where } from './firebase';
import { pruneLegacyStorageKeys } from './utils/crmStorage';
import { mergeStaffPreservingNewerPassword } from './auth/passwordService';
import {
  clearPendingBookingSyncLead,
  enqueuePendingBookingSyncLead,
  syncLeadToAcceptedBookingsLedger,
} from './services/acceptedBookingsService';
import {
  isStaffDeleted,
  recordDeletedStaffTombstone,
  mergeCloudDeletedStaffTombstones,
  getDeletedStaffTombstones,
  isLeadDeleted,
  recordDeletedLeadTombstone,
  mergeCloudDeletedLeadTombstones,
  DeletedStaffTombstones,
  DeletedLeadTombstones,
} from './utils/deletedRecords';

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
  const appSt = typeof lead.bookingApprovalStatus === 'string' ? lead.bookingApprovalStatus.toLowerCase().trim() : '';
  const bkSt = typeof lead.bookingStatus === 'string' ? lead.bookingStatus.toLowerCase().trim() : '';
  const bkStage = typeof (lead as any).bookingConfirmationStage === 'string' ? (lead as any).bookingConfirmationStage.toLowerCase().trim() : '';
  const bookedStatuses = [
    'booked',
    'booking',
    'booking done',
    'bookings done',
    'booking pending approval',
    'pending approval',
    'tentative booking',
    'tentative confirm',
    'token paid',
    'confirmed',
    'growmore offer',
    'developer offer',
    'deal closed',
    'won',
    'booking approved',
    'booking cancelled',
  ];
  const hasBookingContext =
    bookedStatuses.includes(st) ||
    Boolean(appSt) ||
    Boolean(bkSt) ||
    Boolean(bkStage) ||
    Boolean((lead as any).bookingSubmittedAt) ||
    Boolean((lead as any).bookingApprovalRequestedAt) ||
    Boolean((lead as any).bookingApprovedAt);
  if (!hasBookingContext) {
    delete jsonClean.bookedAt;
    delete jsonClean.bookingSubmittedAt;
    delete jsonClean.bookingApprovedAt;
    delete jsonClean.bookingApprovedBy;
    delete jsonClean.bookingStatus;
    delete jsonClean.bookingApprovalStatus;
    delete jsonClean.bookingApprovalRequestedAt;
    delete jsonClean.bookingApprovalRequestedBy;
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
export function buildServerSyncLeadPayload(lead: Lead): Record<string, any> {
  const payload = cleanLeadForFirestore(lead);
  if (!('nextFollowUpDate' in payload) || !payload.nextFollowUpDate) {
    payload.nextFollowUpDate = null;
  }
  if (!('scheduledDate' in payload) || !(payload as any).scheduledDate) {
    (payload as any).scheduledDate = null;
  }
  if (!('followUpDate' in payload) || !(payload as any).followUpDate) {
    (payload as any).followUpDate = null;
  }
  if (!('siteVisitScheduledAt' in payload) || !payload.siteVisitScheduledAt) {
    payload.siteVisitScheduledAt = null;
  }
  return payload;
}

export async function syncAllLeadsToFirebase(leads: Lead[]): Promise<number> {
  const activeLeads = (leads || []).filter(lead => lead?.id && !isLeadDeleted(lead));
  if (!activeLeads.length) return 0;
  let committed = 0;

  // 1. Sync to Firebase Firestore in batches of 400 (Firestore limit is 500 ops per batch)
  try {
    const firestoreBatchSize = 400;
    for (let index = 0; index < activeLeads.length; index += firestoreBatchSize) {
      const chunk = activeLeads.slice(index, index + firestoreBatchSize);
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

  // 2. Dual-write to Express backend batch endpoint (works on all origins & triggers SSE broadcast)
  if (typeof window !== 'undefined' && typeof fetch !== 'undefined') {
    try {
      await fetch('/api/leads/batch-update', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ leads: activeLeads.map(buildServerSyncLeadPayload) }),
      });
    } catch {}
  }

  // 3. Dual-write to Supabase in chunks of 100
  if (!isSupabaseQuotaBlocked()) {
    try {
      const chunkSize = 100;
      for (let index = 0; index < activeLeads.length; index += chunkSize) {
        const chunk = activeLeads.slice(index, index + chunkSize);
        const rows = chunk.map(leadToRow);
        await supabase.from('leads').upsert(rows);
      }
    } catch (error) {
      // If Supabase quota is restricted, Firebase Firestore keeps data safe
    }
  }

  return committed || activeLeads.length;
}

export async function syncLeadToFirebase(lead: Lead): Promise<boolean> {
  if (!lead?.id || isLeadDeleted(lead)) return false;

  const hasBookingState = Boolean(
    lead.bookingApprovalStatus ||
    lead.bookingApprovedAt ||
    lead.bookingSubmittedAt ||
    lead.bookedAt
  );
  if (hasBookingState) {
    syncLeadToAcceptedBookingsLedger(lead);
  }

  const isLocalHost =
    typeof window !== 'undefined' &&
    (window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1');

  const firestorePromise = (async () => {
    try {
      const docRef = doc(db, 'leads', lead.id);
      await setDoc(docRef, cleanLeadForFirestore(lead));
      return true;
    } catch (fErr) {
      console.warn('[Firebase Firestore] Failed to sync lead:', fErr);
      return false;
    }
  })();

  const supabasePromise = (async () => {
    if (isSupabaseQuotaBlocked()) return false;
    try {
      const row = leadToRow(lead);
      const { error } = await supabase.from('leads').upsert(row);
      if (!error) return true;
      console.warn('[Supabase] Lead upsert failed:', error.message || error);
      return false;
    } catch (error) {
      reportCloudWriteError(error, 'Saving lead');
      return false;
    }
  })();

  // Dispatch authoritative Express persistence on same origin (localhost & hosted Node server) without waiting on cloud quota timeouts
  const expressPromise = (async () => {
    if (typeof window === 'undefined' || typeof fetch === 'undefined') return false;
    try {
      const resp = await fetch('/api/leads/update', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ lead: buildServerSyncLeadPayload(lead) }),
      });
      return resp.ok;
    } catch {
      return false;
    }
  })();

  const [expressOk, supabaseOk, firestoreOk] = await Promise.all([
    expressPromise,
    supabasePromise,
    firestorePromise,
  ]);

  if (hasBookingState) {
    if (supabaseOk && firestoreOk) {
      clearPendingBookingSyncLead(lead.id);
    } else {
      enqueuePendingBookingSyncLead(lead);
    }
  }

  return expressOk || supabaseOk || firestoreOk;
}

export async function syncDeletedLeadTombstonesToCloud(tombstones: DeletedLeadTombstones): Promise<void> {
  try {
    await setDoc(doc(db, 'crm_settings', 'deleted_leads'), {
      data: tombstones,
      updated_at: new Date().toISOString()
    });
  } catch (err) {
    console.warn('[Firebase Firestore] Deleted leads tombstone sync notice:', err);
  }
  if (isSupabaseQuotaBlocked()) return;
  try {
    await supabase.from('crm_settings').upsert({
      id: 'deleted_leads',
      data: tombstones,
      updated_at: new Date().toISOString()
    });
  } catch (err) {
    console.warn('[Supabase] Deleted leads tombstone sync notice:', err);
  }
}

export async function deleteLeadFromFirebase(leadId: string, aliases: string[] = []): Promise<boolean> {
  const ids = Array.from(new Set([leadId, ...aliases].map(id => (id || '').trim()).filter(Boolean)));
  if (ids.length === 0) return false;

  // 0. Record local & cloud tombstones so delta sync / offline tabs never resurrect the lead
  const nextTombstones = recordDeletedLeadTombstone(ids);
  await syncDeletedLeadTombstonesToCloud(nextTombstones);

  let firestoreOk = true;
  // 1. Delete from Firebase Firestore (both canonical doc ID and any non-canonical doc matched by id/displayId)
  try {
    await Promise.all(ids.map(id => deleteDoc(doc(db, 'leads', id))));
    for (const id of ids) {
      const byIdSnap = await getDocs(query(collection(db, 'leads'), where('id', '==', id)));
      for (const d of byIdSnap.docs) {
        await deleteDoc(d.ref);
      }
      const byDisplaySnap = await getDocs(query(collection(db, 'leads'), where('displayId', '==', id)));
      for (const d of byDisplaySnap.docs) {
        await deleteDoc(d.ref);
      }
    }
  } catch (fErr) {
    firestoreOk = false;
    console.warn('[Firebase Firestore] Delete lead error:', fErr);
  }

  // 2. Delete from Supabase
  let supabaseOk = true;
  if (!isSupabaseQuotaBlocked()) {
    try {
      const { error } = await supabase.from('leads').delete().in('id', ids);
      if (error) throw error;
    } catch (error) {
      supabaseOk = false;
      if (!firestoreOk) {
        reportCloudWriteError(error, 'Deleting lead');
      }
    }
  }

  // 3. Also purge from authoritative Express storage on all same-origin deployments
  if (typeof window !== 'undefined' && typeof fetch !== 'undefined') {
    try {
      await fetch(`/api/leads/${encodeURIComponent(leadId)}`, { method: 'DELETE' });
    } catch {}
  }

  return firestoreOk || supabaseOk;
}

export async function syncDeletedStaffTombstonesToCloud(tombstones: DeletedStaffTombstones): Promise<void> {
  try {
    await setDoc(doc(db, 'crm_settings', 'deleted_staff'), {
      data: tombstones,
      updated_at: new Date().toISOString()
    });
  } catch (err) {
    console.warn('[Firebase Firestore] Deleted staff tombstone sync notice:', err);
  }
  if (isSupabaseQuotaBlocked()) return;
  try {
    await supabase.from('crm_settings').upsert({
      id: 'deleted_staff',
      data: tombstones,
      updated_at: new Date().toISOString()
    });
  } catch (err) {
    console.warn('[Supabase] Deleted staff tombstone sync notice:', err);
  }
}

/**
 * Bulk sync all staff accounts and credentials to Firebase Firestore and Supabase
 */
export async function syncStaffToFirebase(staffList: Staff[]) {
  const activeStaff = (staffList || []).filter(s => s?.id && !isStaffDeleted(s));
  if (activeStaff.length === 0) return;

  // 1. Write to Firebase Firestore
  try {
    const batch = writeBatch(db);
    for (const m of activeStaff) {
      batch.set(doc(db, 'staff', m.id), cleanForFirestore(m));
    }
    await batch.commit();
    console.log(`✓ Firebase Firestore: synced ${activeStaff.length} staff records.`);
  } catch (fErr) {
    console.warn('[Firebase Firestore] syncStaff notice:', fErr);
  }

  // 2. Dual-write to Supabase
  if (!isSupabaseQuotaBlocked()) {
    try {
      const rows = activeStaff.map(m => ({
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
}

/** Direct one-shot cloud staff fetch for login verification across devices/sessions */
export async function fetchCloudStaffNow(): Promise<Staff[]> {
  const mergedMap = new Map<string, Staff>();

  if (!isSupabaseQuotaBlocked()) {
    try {
      const { data, error } = await supabase.from('staff').select('id, name, email, phone, role, status, branch, data, updated_at');
      if (!error && Array.isArray(data)) {
        for (const row of data) {
          const member = ((row as any).data || row) as Staff;
          if (!member?.id || isStaffDeleted(member)) continue;
          mergedMap.set(member.id, mergeStaffPreservingNewerPassword(mergedMap.get(member.id), member));
        }
      }
    } catch {}
  }

  try {
    const snap = await getDocs(collection(db, 'staff'));
    snap.forEach((d) => {
      const member = d.data() as Staff;
      if (!member?.id || isStaffDeleted(member)) return;
      mergedMap.set(member.id, mergeStaffPreservingNewerPassword(mergedMap.get(member.id), member));
    });
  } catch {}

  return Array.from(mergedMap.values());
}

/** Shared employee updates via Firebase Firestore and Supabase Realtime */
export function subscribeToFirebaseStaff(onStaff: (staff: Staff[]) => void, onError?: (error: any) => void) {
  let firestoreStaff: Staff[] | null = null;
  let supabaseStaff: Staff[] | null = null;
  const backgroundPurgedIds = new Set<string>();

  const scrubDeletedCloudStaff = (deletedMembers: Staff[]) => {
    for (const member of deletedMembers) {
      const key = member?.id || member?.email;
      if (!key || backgroundPurgedIds.has(key)) continue;
      backgroundPurgedIds.add(key);
      deleteStaffFromFirebase(member.id || '', member.email).catch(() => {});
    }
  };

  const emitMergedStaff = () => {
    const mergedMap = new Map<string, Staff>();
    // Apply Supabase first, then Firestore so canonical Firestore edits take precedence while merging
    const sources = [supabaseStaff || [], firestoreStaff || []];
    const zombieDeleted: Staff[] = [];
    for (const source of sources) {
      for (const member of source) {
        if (!member?.id) continue;
        if (isStaffDeleted(member)) {
          zombieDeleted.push(member);
          mergedMap.delete(member.id);
          continue;
        }
        mergedMap.set(member.id, mergeStaffPreservingNewerPassword(mergedMap.get(member.id), member));
      }
    }
    if (zombieDeleted.length > 0) {
      scrubDeletedCloudStaff(zombieDeleted);
    }
    const result = Array.from(mergedMap.values()).filter(s => s && !isStaffDeleted(s));
    if (result.length > 0 || (firestoreStaff !== null && supabaseStaff !== null)) {
      onStaff(result);
    }
  };

  // Keep cloud deleted-staff tombstones synchronized in both directions
  const mergedLocal = getDeletedStaffTombstones();
  syncDeletedStaffTombstonesToCloud(mergedLocal).catch(() => {});

  let unsubTombstoneFirestore: (() => void) | null = null;
  try {
    unsubTombstoneFirestore = onSnapshot(doc(db, 'crm_settings', 'deleted_staff'), (snap) => {
      const val = snap.data()?.data;
      if (val && typeof val === 'object') {
        mergeCloudDeletedStaffTombstones(val);
        emitMergedStaff();
      }
    }, () => {});
  } catch {}

  // 1. Listen to Firebase Firestore Realtime
  let unsubFirestore: (() => void) | null = null;
  try {
    unsubFirestore = onSnapshot(collection(db, 'staff'), (snapshot) => {
      const list: Staff[] = [];
      const zombieDeleted: Staff[] = [];
      snapshot.forEach(d => {
        const s = d.data() as Staff;
        if (!s?.id) return;
        if (isStaffDeleted(s)) {
          zombieDeleted.push(s);
          return;
        }
        list.push(s);
      });
      if (zombieDeleted.length > 0) {
        scrubDeletedCloudStaff(zombieDeleted);
      }
      firestoreStaff = list;
      emitMergedStaff();
    }, (err) => {
      console.warn('[Firebase Firestore] Staff subscription notice:', err);
    });
  } catch (e) {
    console.warn('[Firebase Firestore] Staff realtime init notice:', e);
  }

  // 2. Supabase fetch and channel listener (skipped when quota-restricted)
  let channel: any = null;
  let tombstoneChannel: any = null;
  if (!isSupabaseQuotaBlocked()) {
    const fetchTombstones = async () => {
      try {
        const { data } = await supabase.from('crm_settings').select('data').eq('id', 'deleted_staff').maybeSingle();
        if (data?.data) {
          mergeCloudDeletedStaffTombstones(data.data);
          emitMergedStaff();
        }
      } catch {}
    };

    const fetchStaff = async () => {
      try {
        const { data, error } = await supabase.from('staff').select('id, name, email, phone, role, status, branch, data, updated_at');
        if (!error && data) {
          const active: Staff[] = [];
          const zombieDeleted: Staff[] = [];
          for (const row of data) {
            const member = (row.data || row) as Staff;
            if (!member?.id) continue;
            if (isStaffDeleted(member)) {
              zombieDeleted.push(member);
              continue;
            }
            active.push(member);
          }
          if (zombieDeleted.length > 0) {
            scrubDeletedCloudStaff(zombieDeleted);
          }
          supabaseStaff = active;
          emitMergedStaff();
        }
      } catch (err) {
        onError?.(err);
      }
    };

    fetchTombstones().finally(() => fetchStaff());

    tombstoneChannel = createRealtimeChannel('deleted_staff_tombstones_realtime')
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'crm_settings', filter: 'id=eq.deleted_staff' },
        (payload) => {
          const val = (payload.new as any)?.data;
          if (val && typeof val === 'object') {
            mergeCloudDeletedStaffTombstones(val);
            emitMergedStaff();
          }
        }
      )
      .subscribe();

    channel = createRealtimeChannel('staff_realtime')
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'staff' },
        (payload) => {
          const current = supabaseStaff || [];
          if (payload.eventType === 'INSERT' || payload.eventType === 'UPDATE') {
            const member = (payload.new?.data || payload.new) as Staff;
            if (member?.id) {
              if (isStaffDeleted(member)) {
                supabaseStaff = current.filter(s => s.id !== member.id);
                scrubDeletedCloudStaff([member]);
              } else {
                const exists = current.some(s => s.id === member.id);
                supabaseStaff = exists
                  ? current.map(s => s.id === member.id ? member : s)
                  : [...current, member];
              }
              emitMergedStaff();
            }
          } else if (payload.eventType === 'DELETE') {
            const deletedId = (payload.old as any)?.id;
            if (deletedId) {
              recordDeletedStaffTombstone(deletedId);
              supabaseStaff = current.filter(s => s.id !== deletedId);
              emitMergedStaff();
            }
          }
        }
      )
      .subscribe();
  }

  return () => {
    unsubTombstoneFirestore?.();
    unsubFirestore?.();
    if (channel) supabase.removeChannel(channel);
    if (tombstoneChannel) supabase.removeChannel(tombstoneChannel);
  };
}

export async function deleteStaffFromFirebase(staffId: string, email?: string): Promise<boolean> {
  if (!staffId && !email) return false;
  const nextTombstones = recordDeletedStaffTombstone(staffId, email);
  await syncDeletedStaffTombstonesToCloud(nextTombstones);

  let firestoreOk = true;
  try {
    if (staffId) {
      await deleteDoc(doc(db, 'staff', staffId));
      const byIdSnap = await getDocs(query(collection(db, 'staff'), where('id', '==', staffId)));
      for (const d of byIdSnap.docs) {
        await deleteDoc(d.ref);
      }
    }
    if (email) {
      const byEmailSnap = await getDocs(query(collection(db, 'staff'), where('email', '==', email)));
      for (const d of byEmailSnap.docs) {
        await deleteDoc(d.ref);
      }
    }
  } catch (fErr) {
    firestoreOk = false;
    console.warn('[Firebase Firestore] Delete staff error:', fErr);
  }

  let supabaseOk = true;
  if (!isSupabaseQuotaBlocked()) {
    try {
      if (staffId) {
        const { error } = await supabase.from('staff').delete().eq('id', staffId);
        if (error) throw error;
      }
      if (email) {
        const { error: emailErr } = await supabase.from('staff').delete().eq('email', email);
        if (emailErr) throw emailErr;
      }
    } catch (error) {
      supabaseOk = false;
      if (!firestoreOk) {
        reportCloudWriteError(error, 'Deleting employee');
      }
    }
  }
  return firestoreOk || supabaseOk;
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

function parseSyncUpdatedAt(val: any): number {
  if (!val || typeof val !== 'object') return 0;
  if (typeof val.updatedAt === 'number' && Number.isFinite(val.updatedAt)) return val.updatedAt;
  if (val.updated_at) {
    const parsed = Date.parse(String(val.updated_at));
    if (Number.isFinite(parsed)) return parsed;
  }
  return 0;
}

function isLocalhostRuntime(): boolean {
  return typeof window !== 'undefined' && (window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1');
}

export async function syncBranchTargetsToFirebase(branchTargets: Record<string, any>, updatedAtMs?: number) {
  const ts = typeof updatedAtMs === 'number' && Number.isFinite(updatedAtMs) ? updatedAtMs : Date.now();
  const isoTs = new Date(ts).toISOString();
  try {
    await setDoc(doc(db, 'crm_settings', 'branch_targets'), { data: branchTargets, updated_at: isoTs, updatedAt: ts });
  } catch (err) {
    console.warn('Firestore branch targets sync notice:', err);
  }
  if (isLocalhostRuntime()) {
    fetch('/api/targets/branch', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ targets: branchTargets, updatedAt: ts })
    }).catch(() => {});
  }
  if (isSupabaseQuotaBlocked()) return;
  try {
    const { error } = await supabase.from('crm_settings').upsert({
      id: 'branch_targets',
      data: branchTargets,
      updated_at: isoTs
    });
    if (error) console.warn('Supabase branch targets sync notice:', error.message);
  } catch (err) {
    console.warn('Supabase branch targets sync notice:', err);
  }
}

export function subscribeToFirebaseBranchTargets(
  onTargetsUpdated: (targets: Record<string, any>, updatedAt?: number) => void
): () => void {
  let latestEmittedTs = -1;
  const emitIfFresher = (targets: Record<string, any>, ts: number) => {
    if (!targets || typeof targets !== 'object' || Object.keys(targets).length === 0) return;
    if (ts < latestEmittedTs) return;
    latestEmittedTs = ts;
    onTargetsUpdated(targets, ts);
  };

  if (isLocalhostRuntime()) {
    fetch('/api/targets')
      .then(res => (res.ok ? res.json() : null))
      .then((json) => {
        if (json?.branchTargets && Object.keys(json.branchTargets).length > 0) {
          emitIfFresher(json.branchTargets, Number(json.branchUpdatedAt) || 0);
        }
      })
      .catch(() => {});
  }

  let unsubFirestore: (() => void) | null = null;
  try {
    unsubFirestore = onSnapshot(doc(db, 'crm_settings', 'branch_targets'), (snap) => {
      const val = snap.data();
      if (val?.data && typeof val.data === 'object') {
        emitIfFresher(val.data, parseSyncUpdatedAt(val));
      }
    }, () => {});
  } catch {}

  let channel: any = null;
  if (!isSupabaseQuotaBlocked()) {
    const fetchTargets = async () => {
      try {
        const { data, error } = await supabase.from('crm_settings').select('data, updated_at').eq('id', 'branch_targets').maybeSingle();
        if (!error && data?.data) {
          emitIfFresher(data.data, parseSyncUpdatedAt(data));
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
          if (newData?.data) {
            emitIfFresher(newData.data, parseSyncUpdatedAt(newData));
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

export async function syncEmployeeTargetsToFirebase(employeeTargets: Record<string, any>, updatedAtMs?: number) {
  const ts = typeof updatedAtMs === 'number' && Number.isFinite(updatedAtMs) ? updatedAtMs : Date.now();
  const isoTs = new Date(ts).toISOString();
  try {
    await setDoc(doc(db, 'crm_settings', 'employee_targets'), { data: employeeTargets, updated_at: isoTs, updatedAt: ts });
  } catch (err) {
    console.warn('Firestore employee targets sync notice:', err);
  }
  if (isLocalhostRuntime()) {
    fetch('/api/targets/employee', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ targets: employeeTargets, updatedAt: ts })
    }).catch(() => {});
  }
  if (isSupabaseQuotaBlocked()) return;
  try {
    const { error } = await supabase.from('crm_settings').upsert({
      id: 'employee_targets',
      data: employeeTargets,
      updated_at: isoTs
    });
    if (error) console.warn('Supabase employee targets sync notice:', error.message);
  } catch (err) {
    console.warn('Supabase employee targets sync notice:', err);
  }
}

export function subscribeToFirebaseEmployeeTargets(
  onTargetsUpdated: (targets: Record<string, any>, updatedAt?: number) => void
): () => void {
  let latestEmittedTs = -1;
  const emitIfFresher = (targets: Record<string, any>, ts: number) => {
    if (!targets || typeof targets !== 'object' || Object.keys(targets).length === 0) return;
    if (ts < latestEmittedTs) return;
    latestEmittedTs = ts;
    onTargetsUpdated(targets, ts);
  };

  if (isLocalhostRuntime()) {
    fetch('/api/targets')
      .then(res => (res.ok ? res.json() : null))
      .then((json) => {
        if (json?.employeeTargets && Object.keys(json.employeeTargets).length > 0) {
          emitIfFresher(json.employeeTargets, Number(json.employeeUpdatedAt) || 0);
        }
      })
      .catch(() => {});
  }

  let unsubFirestore: (() => void) | null = null;
  try {
    unsubFirestore = onSnapshot(doc(db, 'crm_settings', 'employee_targets'), (snap) => {
      const val = snap.data();
      if (val?.data && typeof val.data === 'object') {
        emitIfFresher(val.data, parseSyncUpdatedAt(val));
      }
    }, () => {});
  } catch {}

  let channel: any = null;
  if (!isSupabaseQuotaBlocked()) {
    const fetchTargets = async () => {
      try {
        const { data, error } = await supabase.from('crm_settings').select('data, updated_at').eq('id', 'employee_targets').maybeSingle();
        if (!error && data?.data) {
          emitIfFresher(data.data, parseSyncUpdatedAt(data));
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
          if (newData?.data) {
            emitIfFresher(newData.data, parseSyncUpdatedAt(newData));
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
    if (!updated?.id || isLeadDeleted(updated)) continue;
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
