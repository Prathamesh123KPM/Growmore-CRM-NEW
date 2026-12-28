import { supabase, createRealtimeChannel, removeRealtimeChannel, isSupabaseQuotaBlocked, clearSupabaseQuotaBlock } from '../supabase';
import { db, collection, doc, deleteDoc, onSnapshot, getDocs, query, where } from '../firebase';
import type { Lead } from '../types';
import { applyCloudLeadChanges, getCloudLeadState, pickNewerLeadRecord, publishCloudLeadState, type CloudLeadState } from './cloudLeadState';
import { debounceSaveLeads, flushLeadsSaveNow, getLeadsCacheMeta, loadLeadsFromIdb, saveLeadsToIdb } from '../utils/crmStorage';
import { resolveLeadPhone } from '../utils/phoneValidation';
import { cleanRawProjectName } from './formProjectMappingService';
import { egressMonitor } from './egressMonitor';
import { isLeadDeleted, mergeCloudDeletedLeadTombstones, recordDeletedLeadTombstone } from '../utils/deletedRecords';
import { getEffectiveLeadSource, normalizeLeadSourceValue } from './leadSourcesService';
import { subscribeSharedServerEvent } from './settingsConfigSync';
import {
  clearPendingBookingSyncLead,
  fetchAcceptedBookingsLedgerFromCloudAndServer,
  getPendingBookingSyncLeads,
  getStoredAcceptedBookingsLedger,
  reconcileLeadsWithAcceptedBookingsLedger,
} from './acceptedBookingsService';
import { isAcceptedBookingLead } from '../utils/acceptedBookingsLedger';

// Explicit column selection - avoids wildcard SELECT * and excludes runaway historical blobs
export const LEAD_QUERY_COLUMNS = 'id,name,phone,email,city,budget,status,stage,priority,assigned_staff_id,assigned_to,branch,project,source,campaign,created_at,updated_at,data';

export const LAST_SYNC_KEY = 'crm_last_server_sync_timestamp';
export const CLEAN_SLATE_VERSION = '20261127_v8';
export const CLEAN_SLATE_LEAD_CUTOFF_MS = Date.UTC(2026, 10, 27, 13, 10, 0); // 2026-11-27T13:10:00Z (18:40 IST)

export function isExcludedPreCutoffLead(lead: Lead): boolean {
  if (!lead) return true;
  if ((lead as any)._cleanSlateVersion === CLEAN_SLATE_VERSION) return false;
  if (
    isAcceptedBookingLead(lead) ||
    Boolean(lead.bookingApprovalStatus) ||
    Boolean(lead.bookingApprovedAt) ||
    Boolean(lead.bookingSubmittedAt) ||
    Boolean(lead.bookingApprovalRequestedAt)
  ) {
    return false;
  }
  const rawTs = lead.createdAt || lead.created_time || lead.createdDate;
  if (rawTs) {
    const parsed = Date.parse(String(rawTs));
    if (!isNaN(parsed) && parsed >= CLEAN_SLATE_LEAD_CUTOFF_MS) {
      return false;
    }
  }
  return true;
}

export function applyCleanSlateBaseline(lead: Lead): Lead {
  if ((lead as any)._cleanSlateVersion === CLEAN_SLATE_VERSION) return lead;
  const appSt = String(lead.bookingApprovalStatus || '').toLowerCase().trim();
  const bookingTsRaw =
    lead.bookingSubmittedAt ||
    lead.bookingApprovalRequestedAt ||
    lead.bookingApprovedAt ||
    lead.bookedAt;
  if (
    appSt === 'approved' ||
    appSt === 'confirmed' ||
    appSt === 'pending approval' ||
    Boolean(lead.bookingApprovedAt)
  ) {
    return { ...lead, _cleanSlateVersion: CLEAN_SLATE_VERSION } as Lead;
  }
  if (bookingTsRaw) {
    const bookingTs = Date.parse(String(bookingTsRaw));
    if (!isNaN(bookingTs) && bookingTs >= CLEAN_SLATE_LEAD_CUTOFF_MS) {
      return { ...lead, _cleanSlateVersion: CLEAN_SLATE_VERSION } as Lead;
    }
  }
  const cleaned: any = { ...lead };
  cleaned.status = 'New Lead';
  cleaned.stage = 'New Lead';
  delete cleaned.subStatus;
  delete cleaned.nextFollowUpDate;
  delete cleaned.lastFollowUp;
  delete cleaned.isBooked;
  delete cleaned.unqualifiedReason;
  delete cleaned.lostReason;
  delete cleaned.whatsappConnected;
  delete cleaned.whatsappContactedDate;
  delete cleaned.closedValue;
  delete cleaned.revenue;
  for (const key of Object.keys(cleaned)) {
    const lk = key.toLowerCase();
    if (
      lk.startsWith('booking') ||
      lk.startsWith('booked') ||
      lk.startsWith('sitevisit') ||
      lk.startsWith('revisit') ||
      lk.startsWith('deal') ||
      lk.startsWith('approved') ||
      lk.startsWith('cancelled') ||
      lk.startsWith('cancellation')
    ) {
      delete cleaned[key];
    }
  }
  cleaned.followUpHistory = [];
  cleaned.visitHistory = [];
  cleaned.changeLogs = [];
  cleaned.callsCount = 0;
  cleaned.siteVisitsCount = 0;
  return cleaned as Lead;
}

export function getLastServerSync(): number {
  if (typeof window === 'undefined') return 0;
  try {
    const val = localStorage.getItem(LAST_SYNC_KEY);
    return val ? parseInt(val, 10) : 0;
  } catch {
    return 0;
  }
}

export function setLastServerSync(ts: number): void {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(LAST_SYNC_KEY, String(ts));
  } catch {}
}

export function rowToLead(row: any): Lead {
  if (!row) return {} as Lead;
  const leadData = (row.data && typeof row.data === 'object') ? row.data : {};
  const rawPhone = row.phone ?? leadData.phone ?? '';
  const resolvedPhone = resolveLeadPhone({ ...leadData, ...row, phone: rawPhone }) || (rawPhone && rawPhone.trim() !== '+91' && rawPhone.trim() !== '+91-' && rawPhone.trim() !== '91' ? rawPhone : '');
  const resolvedSource = normalizeLeadSourceValue(
    row.source ?? leadData.source ?? leadData.leadSource,
    { lead: { ...leadData, ...row }, fallback: 'Direct' }
  );
  return applyCleanSlateBaseline({
    ...leadData,
    id: row.id || leadData.id,
    name: row.name ?? leadData.name ?? 'Unnamed',
    phone: resolvedPhone,
    email: row.email ?? leadData.email ?? '',
    city: row.city ?? leadData.city ?? '',
    budget: row.budget ?? leadData.budget ?? '',
    status: row.status ?? leadData.status ?? 'New Lead',
    stage: row.stage ?? leadData.stage ?? row.status ?? 'New Lead',
    priority: row.priority ?? leadData.priority ?? 'Medium',
    assignedStaffId: row.assigned_staff_id ?? leadData.assignedStaffId ?? 'unassigned',
    assignedTo: row.assigned_to ?? leadData.assignedTo ?? 'Unassigned',
    branch: row.branch ?? leadData.branch,
    project: cleanRawProjectName(row.project ?? leadData.project ?? leadData.projectInterested) || (row.project ?? leadData.project ?? leadData.projectInterested),
    projectInterested: cleanRawProjectName(leadData.projectInterested ?? row.project ?? '') || (leadData.projectInterested ?? row.project ?? ''),
    source: resolvedSource,
    leadSource: resolvedSource,
    campaign: row.campaign ?? leadData.campaign ?? '',
    createdAt: row.created_at ? new Date(row.created_at).toISOString() : leadData.createdAt,
    createdDate: leadData.createdDate || (row.created_at ? new Date(row.created_at).toISOString().split('T')[0] : ''),
    updatedAt: row.updated_at || leadData.updatedAt || (row as any).updatedAt
  } as Lead);
}

export function leadToRow(lead: Lead) {
  let createdAtDate: string | null = null;
  const rawDate = lead.createdAt || lead.created_time || lead.createdDate;
  if (rawDate) {
    const d = new Date(rawDate);
    if (!isNaN(d.getTime())) createdAtDate = d.toISOString();
  }

  // Strip plain text passwords and sanitize excessive nested arrays
  const resolvedSource = getEffectiveLeadSource(lead, 'Direct');
  const cleanData: any = { ...lead, source: resolvedSource, leadSource: resolvedSource, _cleanSlateVersion: CLEAN_SLATE_VERSION };
  delete cleanData.password;
  delete cleanData.plainPassword;
  delete cleanData.rawPassword;

  // Bound changeLogs to 30 most recent entries to prevent runaway JSON growth
  if (Array.isArray(cleanData.changeLogs) && cleanData.changeLogs.length > 30) {
    cleanData.changeLogs = cleanData.changeLogs.slice(0, 30);
  }

  // Deduplicate and cap secondaryEnquiries to 15 entries
  if (Array.isArray(cleanData.secondaryEnquiries) && cleanData.secondaryEnquiries.length > 0) {
    const seen = new Set<string>();
    cleanData.secondaryEnquiries = cleanData.secondaryEnquiries.filter((s: any) => {
      if (!s) return false;
      const key = s.leadgenId || s.formId || `${s.campaign}_${s.receivedTime}`;
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    }).slice(-15);
  }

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
    source: resolvedSource,
    campaign: lead.campaign || null,
    created_at: createdAtDate,
    updated_at: new Date().toISOString(),
    data: cleanData
  };
}

const listeners = new Set<(state: CloudLeadState) => void>();
let realtimeChannel: any = null;
let deletedLeadsChannel: any = null;
let unsubFirestoreLeads: (() => void) | null = null;
let unsubDeletedLeadsFirestore: (() => void) | null = null;
let unsubBatchLeadsSse: (() => void) | null = null;
let unsubCreatedLeadSse: (() => void) | null = null;
let unsubUpdatedLeadSse: (() => void) | null = null;
let unsubDeletedLeadSse: (() => void) | null = null;
let cleanupNetwork: (() => void) | undefined;
let isStoreStarted = false;
let hasAuthoritativeSupabaseSync = false;
let lastLoadSawAuthoritativeRemote = false;
let activeSyncPromise: Promise<Lead[]> | null = null;
const backgroundPurgedLeadIds = new Set<string>();

function scrubZombieCloudLead(lead: Lead) {
  if (!lead?.id || backgroundPurgedLeadIds.has(lead.id)) return;
  backgroundPurgedLeadIds.add(lead.id);
  deleteDoc(doc(db, 'leads', lead.id)).catch(() => {});
  if (!isSupabaseQuotaBlocked()) {
    Promise.resolve(supabase.from('leads').delete().eq('id', lead.id)).catch(() => {});
  }
}

function stripDeletedLeadsFromCurrentState() {
  const previous = getCloudLeadState();
  const filtered = previous.leads.filter(l => l && !isLeadDeleted(l));
  if (filtered.length !== previous.leads.length) {
    emit({ ...previous, leads: filtered });
    flushLeadsSaveNow(filtered);
  }
}

async function refreshDeletedLeadTombstonesFromCloud(): Promise<void> {
  if (!isSupabaseQuotaBlocked()) {
    try {
      const { data } = await withTimeout(
        Promise.resolve(supabase.from('crm_settings').select('data').eq('id', 'deleted_leads').maybeSingle()),
        2000
      );
      if (data?.data) {
        mergeCloudDeletedLeadTombstones(data.data);
      }
    } catch {}
  }
  try {
    const snap = await withTimeout(getDocs(collection(db, 'crm_settings')), 2000);
    snap.forEach(d => {
      if (d.id === 'deleted_leads' && d.data()?.data) {
        mergeCloudDeletedLeadTombstones(d.data().data);
      }
    });
  } catch {}
}

function emit(next: CloudLeadState) {
  publishCloudLeadState(next);
  listeners.forEach(listener => listener(next));
}

function withTimeout<T>(promise: Promise<T>, ms: number): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(`Operation timed out after ${ms}ms`)), ms);
    promise.then(
      val => { clearTimeout(timer); resolve(val); },
      err => { clearTimeout(timer); reject(err); }
    );
  });
}

async function flushPendingBookingWritesBeforeRead(): Promise<void> {
  const pendingMap = getPendingBookingSyncLeads();
  const pendingLeads = Object.values(pendingMap);
  if (pendingLeads.length === 0 || isSupabaseQuotaBlocked()) return;

  for (const lead of pendingLeads) {
    if (!lead?.id || isLeadDeleted(lead)) {
      if (lead?.id) clearPendingBookingSyncLead(lead.id);
      continue;
    }
    try {
      const row = leadToRow(lead);
      const { error } = await Promise.resolve(supabase.from('leads').upsert(row));
      if (!error) {
        clearPendingBookingSyncLead(lead.id);
      }
    } catch {}
  }
}

// Full table paginated query using explicit column selection with Firebase Firestore fallback
async function loadAllLeads(): Promise<Lead[]> {
  const startTime = Date.now();
  const allLeads: Lead[] = [];
  lastLoadSawAuthoritativeRemote = false;

  // Replay any queued booking writes before reading from Supabase (prevents 15-min quota recovery overwrite)
  await flushPendingBookingWritesBeforeRead();
  await fetchAcceptedBookingsLedgerFromCloudAndServer().catch(() => {});

  // 1. Try Supabase paginated fetch dynamically across all pages (deterministic ordering prevents shifting counts)
  if (!isSupabaseQuotaBlocked()) {
    try {
      const pageSize = 1000;
      let totalBytes = 0;
      let offset = 0;
      const maxPages = 25; // Safely supports up to 25,000 leads

      for (let page = 0; page < maxPages; page++) {
        const res = await Promise.resolve(
          supabase
            .from('leads')
            .select(LEAD_QUERY_COLUMNS)
            .order('created_at', { ascending: false })
            .order('id', { ascending: true })
            .range(offset, offset + pageSize - 1)
        );
        if (res.error) throw res.error;
        const rows = res.data || [];
        if (rows.length > 0) {
          totalBytes += JSON.stringify(rows).length;
          for (const row of rows) {
            allLeads.push(rowToLead(row));
          }
        }
        if (rows.length < pageSize) {
          break;
        }
        offset += pageSize;
      }

      if (allLeads.length > 0) {
        egressMonitor.trackQuery({
          operation: 'SELECT leads (Full Batch)',
          table: 'leads',
          estimatedBytes: totalBytes,
          durationMs: Date.now() - startTime,
          isDeltaSync: false,
          isCacheHit: false,
          status: 'ok',
          details: `Fetched ${allLeads.length} leads in full deterministic sync`
        });
        const dedupedById = new Map<string, Lead>();
        for (const l of allLeads) {
          if (isExcludedPreCutoffLead(l)) continue;
          if (isLeadDeleted(l)) {
            scrubZombieCloudLead(l);
            continue;
          }
          dedupedById.set(l.id, pickNewerLeadRecord(dedupedById.get(l.id), l));
        }
        // Merge any bookings persisted on the same-origin backend API so server/cloud split-brain never hides bookings
        if (typeof window !== 'undefined' && typeof fetch !== 'undefined') {
          try {
            const bkResp = await withTimeout(fetch('/api/bookings?status=all', { cache: 'no-store' }), 1500);
            if (bkResp.ok) {
              const bkJson = await bkResp.json().catch(() => null);
              const bkList = Array.isArray(bkJson?.bookings) ? bkJson.bookings : [];
              for (const rawBk of bkList) {
                const normalized = rowToLead({ ...rawBk, data: rawBk.data || rawBk });
                if (!normalized?.id || isLeadDeleted(normalized)) continue;
                dedupedById.set(normalized.id, pickNewerLeadRecord(dedupedById.get(normalized.id), normalized));
              }
            }
          } catch {}
        }
        // Also merge any confirmed/booked leads from Firestore (targeted ~10-doc query, avoids downloading 5k docs)
        try {
          const fsBookingSnap = await withTimeout(
            getDocs(
              query(
                collection(db, 'leads'),
                where('status', 'in', ['Booked', 'Deal Closed', 'Booking Done', 'Confirmed', 'Booking Approved'])
              )
            ),
            2000
          );
          if (!fsBookingSnap.empty) {
            fsBookingSnap.forEach(d => {
              const item = d.data() as Lead;
              if (!item?.id) return;
              const normalized = rowToLead({ ...item, data: item });
              if (!normalized?.id || isExcludedPreCutoffLead(normalized) || isLeadDeleted(normalized)) return;
              dedupedById.set(normalized.id, pickNewerLeadRecord(dedupedById.get(normalized.id), normalized));
            });
          }
        } catch {}
        hasAuthoritativeSupabaseSync = true;
        lastLoadSawAuthoritativeRemote = true;
        return Array.from(dedupedById.values());
      }
    } catch (supaErr: any) {
      console.warn('[Supabase loadAllLeads notice]:', supaErr?.message || supaErr);
    }
  }

  // 2. Fallback to Firebase Firestore (bounded timeout so slow/offline networks never hang UI)
  try {
    const fSnap = await withTimeout(getDocs(collection(db, 'leads')), 6500);
    if (!fSnap.empty) {
      fSnap.forEach(d => {
        const item = d.data() as Lead;
        if (item?.id) {
          const lead = rowToLead({ ...item, data: item });
          if (isExcludedPreCutoffLead(lead)) return;
          if (isLeadDeleted(lead)) {
            scrubZombieCloudLead(lead);
            return;
          }
          allLeads.push(lead);
        }
      });
      if (allLeads.length > 0) {
        lastLoadSawAuthoritativeRemote = true;
      }
      return allLeads;
    }
  } catch (fErr) {
    console.warn('[Firebase Firestore loadAllLeads notice]:', fErr);
  }

  // 3. Fallback to same-origin Express endpoint (localhost & hosted Node server) when cloud queries fail or are quota-exhausted
  if (typeof window !== 'undefined' && typeof fetch !== 'undefined') {
    try {
      const res = await withTimeout(fetch('/api/leads?all=true&limit=10000', { cache: 'no-store' }), 2500);
      if (res.ok) {
        const json = await res.json().catch(() => null);
        const list = Array.isArray(json) ? json : (Array.isArray(json?.leads) ? json.leads : []);
        if (list.length > 0) {
          const mappedLocal = list
            .map((item: any) => rowToLead({ ...item, data: item.data || item }))
            .filter((l: Lead) => !isExcludedPreCutoffLead(l) && !isLeadDeleted(l));
          if (mappedLocal.length > 0) {
            const mergedById = new Map<string, Lead>();
            mappedLocal.forEach((l: Lead) => {
              if (l?.id) mergedById.set(l.id, l);
            });
            try {
              const fsBookingSnap = await withTimeout(
                getDocs(
                  query(
                    collection(db, 'leads'),
                    where('status', 'in', ['Booked', 'Deal Closed', 'Booking Done', 'Confirmed', 'Booking Approved'])
                  )
                ),
                2000
              );
              if (!fsBookingSnap.empty) {
                fsBookingSnap.forEach(d => {
                  const item = d.data() as Lead;
                  if (!item?.id) return;
                  const normalized = rowToLead({ ...item, data: item });
                  if (!normalized?.id || isExcludedPreCutoffLead(normalized) || isLeadDeleted(normalized)) return;
                  mergedById.set(normalized.id, pickNewerLeadRecord(mergedById.get(normalized.id), normalized));
                });
              }
            } catch {}
            lastLoadSawAuthoritativeRemote = true;
            return Array.from(mergedById.values());
          }
        }
      }
    } catch {}
  }

  // 4. Fallback to cached IndexedDB leads
  const idb = await loadLeadsFromIdb();
  return (idb || []).map(applyCleanSlateBaseline).filter(l => !isExcludedPreCutoffLead(l) && !isLeadDeleted(l));
}

// Smart Synchronization: Authoritative Sync with verified IndexedDB completeness & concurrency lock
export async function syncLeads(forceFull: boolean = false): Promise<Lead[]> {
  if (activeSyncPromise && !forceFull) {
    return activeSyncPromise;
  }

  const run = async (): Promise<Lead[]> => {
    const lastSync = getLastServerSync();
    const currentInMemory = getCloudLeadState().leads;
    const cacheMeta = getLeadsCacheMeta();

    await refreshDeletedLeadTombstonesFromCloud();

    // 1. Hydrate from IndexedDB only when verified complete (never delta-sync over a truncated 100-350 boot slice)
    let baseLeads = currentInMemory.filter(l => !isLeadDeleted(l));
    let hadTombstonedLocalCache = baseLeads.length !== currentInMemory.length;
    let isIdbCacheComplete = false;

    if (typeof window !== 'undefined') {
      try {
        const idbLeads = await loadLeadsFromIdb();
        if (idbLeads && idbLeads.length > 0) {
          const filteredIdb = idbLeads.map(applyCleanSlateBaseline).filter(l => !isExcludedPreCutoffLead(l) && !isLeadDeleted(l));
          if (filteredIdb.length !== idbLeads.length) {
            hadTombstonedLocalCache = true;
          }
          isIdbCacheComplete = Boolean(
            cacheMeta?.idbComplete &&
            typeof cacheMeta.count === 'number' &&
            idbLeads.length >= cacheMeta.count
          );
          if (filteredIdb.length >= baseLeads.length || isIdbCacheComplete) {
            baseLeads = filteredIdb;
            emit({
              leads: baseLeads,
              status: isSupabaseQuotaBlocked() ? 'synced' : 'connecting',
              lastServerSync: lastSync,
              isAuthoritative: false,
            });
          }
        }
      } catch (_) {}
    }

    // 2. Fast Delta Sync ONLY when IndexedDB is verified complete and Supabase is reachable
    if (!forceFull && isIdbCacheComplete && baseLeads.length > 0 && lastSync > 0 && !isSupabaseQuotaBlocked()) {
      const startTime = Date.now();
      try {
        const sinceDate = new Date(Math.max(0, lastSync - 90000)).toISOString();
        const { data, error } = await supabase
          .from('leads')
          .select(LEAD_QUERY_COLUMNS)
          .gt('updated_at', sinceDate)
          .order('updated_at', { ascending: false })
          .order('id', { ascending: true })
          .limit(1000);

        if (!error && data !== null) {
          const payloadBytes = JSON.stringify(data).length;
          if (data.length === 0) {
            const nowTs = Date.now();
            const cleanBase = baseLeads.filter(l => !isLeadDeleted(l) && !isExcludedPreCutoffLead(l));
            hasAuthoritativeSupabaseSync = true;
            emit({ leads: cleanBase, status: 'synced', lastServerSync: nowTs, isAuthoritative: true });
            if (hadTombstonedLocalCache || cleanBase.length !== baseLeads.length) {
              await saveLeadsToIdb(cleanBase);
              flushLeadsSaveNow(cleanBase);
            }
            setLastServerSync(nowTs);
            egressMonitor.trackQuery({
              operation: 'SELECT leads (Delta Sync - No Changes)',
              table: 'leads',
              estimatedBytes: payloadBytes,
              durationMs: Date.now() - startTime,
              isDeltaSync: true,
              isCacheHit: true,
              status: 'ok',
              details: `0 records modified since ${sinceDate}`
            });
            return reconcileLeadsWithAcceptedBookingsLedger(cleanBase);
          }

          if (data.length < 1000) {
            const deltaChanges = data
              .map(rowToLead)
              .filter(l => Boolean(l?.id))
              .map(l =>
                isLeadDeleted(l) || isExcludedPreCutoffLead(l)
                  ? { type: 'removed' as const, id: l.id }
                  : { type: 'modified' as const, id: l.id, lead: l }
              );
            const updatedList = reconcileLeadsWithAcceptedBookingsLedger(
              applyCloudLeadChanges(baseLeads, deltaChanges).filter(
                l => !isLeadDeleted(l) && !isExcludedPreCutoffLead(l)
              )
            );
            const nowTs = Date.now();
            hasAuthoritativeSupabaseSync = true;
            emit({ leads: updatedList, status: 'synced', lastServerSync: nowTs, isAuthoritative: true });
            await saveLeadsToIdb(updatedList);
            flushLeadsSaveNow(updatedList);
            setLastServerSync(nowTs);
            egressMonitor.trackQuery({
              operation: `SELECT leads (Delta Sync - ${data.length} modified)`,
              table: 'leads',
              estimatedBytes: payloadBytes,
              durationMs: Date.now() - startTime,
              isDeltaSync: true,
              isCacheHit: true,
              status: 'ok',
              details: `Merged ${data.length} modified leads into cache`
            });
            return updatedList;
          }
        }
      } catch (deltaErr) {
        console.warn('[Supabase Lead Store] Delta sync failed, falling back to full fetch:', deltaErr);
      }
    }

    // 3. Full deterministic load: merge remote with newer in-memory/IndexedDB & Accepted Bookings Ledger
    let remoteLeads = (await loadAllLeads()).filter(l => !isLeadDeleted(l) && !isExcludedPreCutoffLead(l));
    if (remoteLeads.length === 0 && !lastLoadSawAuthoritativeRemote && baseLeads.length > 0) {
      remoteLeads = baseLeads.filter(l => !isLeadDeleted(l) && !isExcludedPreCutoffLead(l));
    }
    const localOverlay = [...baseLeads, ...Object.values(getPendingBookingSyncLeads())];
    const mergedById = new Map<string, Lead>();
    for (const r of remoteLeads) {
      if (r?.id) mergedById.set(r.id, r);
    }
    for (const loc of localOverlay) {
      if (!loc?.id || isLeadDeleted(loc) || isExcludedPreCutoffLead(loc)) continue;
      const existingRemote = mergedById.get(loc.id);
      if (existingRemote) {
        mergedById.set(loc.id, pickNewerLeadRecord(existingRemote, loc));
      } else if (isAcceptedBookingLead(loc) || Boolean(loc.bookingApprovalStatus)) {
        mergedById.set(loc.id, loc);
      }
    }
    const allLeads = reconcileLeadsWithAcceptedBookingsLedger(Array.from(mergedById.values()));
    const nowTs = Date.now();
    emit({ leads: allLeads, status: 'synced', lastServerSync: nowTs, isAuthoritative: true });
    await saveLeadsToIdb(allLeads);
    flushLeadsSaveNow(allLeads);
    setLastServerSync(nowTs);
    return allLeads;
  };

  activeSyncPromise = run().finally(() => {
    activeSyncPromise = null;
  });
  return activeSyncPromise;
}

function persistLeadsToLocalCache(leads: Lead[]) {
  if (typeof window === 'undefined' || !leads) return;
  // Delegate to debounced persistence (async IDB + trimmed localStorage) so UI thread never stalls
  debounceSaveLeads(leads.filter(l => !isLeadDeleted(l)), 1200);
}

function start() {
  if (isStoreStarted) return;
  isStoreStarted = true;

  const existing = getCloudLeadState();
  const meta = getLeadsCacheMeta();
  const isTruncatedBootSlice = Boolean(
    meta &&
    typeof meta.count === 'number' &&
    meta.count > existing.leads.length
  );
  // Never emit a truncated boot cache as 'synced' or overwrite complete IndexedDB with it.
  emit({
    leads: isTruncatedBootSlice ? [] : existing.leads,
    status: 'connecting',
    isAuthoritative: false,
    error: existing.error,
    lastServerSync: existing.lastServerSync,
  });

  // Initial smart delta or full fetch
  syncLeads(false).catch(error => {
    console.warn('[Cloud Lead Store] Initial sync notice:', error?.message || error);
    const cur = getCloudLeadState();
    emit({ ...cur, status: cur.leads.length > 0 ? 'synced' : 'error', error: cur.leads.length > 0 ? undefined : (error?.message || 'Failed to fetch leads') });
  });

  // Subscribe to cloud deleted-leads tombstones in Firestore
  try {
    unsubDeletedLeadsFirestore = onSnapshot(doc(db, 'crm_settings', 'deleted_leads'), (snap) => {
      const val = snap.data()?.data;
      if (val && typeof val === 'object') {
        mergeCloudDeletedLeadTombstones(val);
        stripDeletedLeadsFromCurrentState();
      }
    }, () => {});
  } catch {}

  // Subscribe to Firebase Firestore Realtime incremental changes
  // (skip initial bulk Firestore snapshot overwrite when Supabase primary sync is active)
  let isFirstFirestoreSnapshot = true;
  try {
    unsubFirestoreLeads = onSnapshot(collection(db, 'leads'), (snapshot) => {
      const wasFirst = isFirstFirestoreSnapshot;
      isFirstFirestoreSnapshot = false;
      if (wasFirst && !isSupabaseQuotaBlocked() && (hasAuthoritativeSupabaseSync || activeSyncPromise !== null)) {
        return;
      }
      const docChanges = snapshot.docChanges();
      if (!isSupabaseQuotaBlocked() && hasAuthoritativeSupabaseSync && docChanges.length > 25) {
        return;
      }
      if (docChanges.length > 0) {
        const changes: { type: 'added' | 'modified' | 'removed'; id: string; lead?: Lead }[] = [];
        for (const change of docChanges) {
          const raw = change.doc.data() as Lead;
          const docId = raw?.id || change.doc.id;
          if (docId) {
            const lead = raw?.id ? rowToLead({ ...raw, data: raw }) : ({ id: docId } as Lead);
            if (change.type === 'removed' || isExcludedPreCutoffLead(lead) || isLeadDeleted(lead)) {
              const acceptedLedger = getStoredAcceptedBookingsLedger();
              if (acceptedLedger[docId] && !isLeadDeleted(lead)) {
                changes.push({ type: 'modified', id: docId, lead: acceptedLedger[docId].lead });
                continue;
              }
              if (change.type === 'removed') {
                recordDeletedLeadTombstone(docId);
              } else if (isLeadDeleted(lead)) {
                scrubZombieCloudLead(lead);
              }
              changes.push({ type: 'removed', id: docId });
            } else if (change.type === 'added') {
              changes.push({ type: 'added', id: lead.id, lead });
            } else if (change.type === 'modified') {
              changes.push({ type: 'modified', id: lead.id, lead });
            }
          }
        }
        if (changes.length > 0) {
          const previous = getCloudLeadState();
          const next = applyCloudLeadChanges(previous.leads, changes);
          emit({ leads: next, status: 'synced', lastServerSync: Date.now(), isAuthoritative: true });
          persistLeadsToLocalCache(next);
        }
      }
    }, (fErr) => {
      console.warn('[Firebase Firestore] Leads realtime notice:', fErr);
    });
  } catch (e) {
    console.warn('[Firebase Firestore] Leads realtime init notice:', e);
  }

  // Subscribe to Supabase Realtime changes only if Supabase is not quota-blocked
  if (!isSupabaseQuotaBlocked()) {
    deletedLeadsChannel = createRealtimeChannel('deleted_leads_tombstones_realtime')
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'crm_settings', filter: 'id=eq.deleted_leads' },
        (payload) => {
          const val = (payload.new as any)?.data;
          if (val && typeof val === 'object') {
            mergeCloudDeletedLeadTombstones(val);
            stripDeletedLeadsFromCurrentState();
          }
        }
      )
      .subscribe();

    realtimeChannel = createRealtimeChannel('crm_leads')
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'leads' },
        (payload) => {
          const previous = getCloudLeadState();
          if (payload.eventType === 'INSERT') {
            const lead = rowToLead(payload.new);
            if (isExcludedPreCutoffLead(lead)) return;
            if (isLeadDeleted(lead)) {
              scrubZombieCloudLead(lead);
              return;
            }
            const nextLeads = applyCloudLeadChanges(previous.leads, [{ type: 'added', id: lead.id, lead }]);
            emit({ leads: nextLeads, status: 'synced', lastServerSync: Date.now(), isAuthoritative: true });
            persistLeadsToLocalCache(nextLeads);
          } else if (payload.eventType === 'UPDATE') {
            const lead = rowToLead(payload.new);
            if (isLeadDeleted(lead) || isExcludedPreCutoffLead(lead)) {
              if (isLeadDeleted(lead)) scrubZombieCloudLead(lead);
              const nextLeads = applyCloudLeadChanges(previous.leads, [{ type: 'removed', id: lead.id }]);
              emit({ leads: nextLeads, status: 'synced', lastServerSync: Date.now(), isAuthoritative: true });
              persistLeadsToLocalCache(nextLeads);
              return;
            }
            const nextLeads = applyCloudLeadChanges(previous.leads, [{ type: 'modified', id: lead.id, lead }]);
            emit({ leads: nextLeads, status: 'synced', lastServerSync: Date.now(), isAuthoritative: true });
            persistLeadsToLocalCache(nextLeads);
          } else if (payload.eventType === 'DELETE') {
            const id = (payload.old as any)?.id;
            if (id) {
              recordDeletedLeadTombstone(id);
              const nextLeads = applyCloudLeadChanges(previous.leads, [{ type: 'removed', id }]);
              emit({ leads: nextLeads, status: 'synced', lastServerSync: Date.now(), isAuthoritative: true });
              flushLeadsSaveNow(nextLeads);
            }
          }
        }
      )
      .subscribe((status) => {
        if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT') {
          console.warn(`[Supabase Realtime] Channel status: ${status}`);
        }
      });
  }

  if (typeof window !== 'undefined') {
    const applySseLeads = (rawItems: any[]) => {
      if (!Array.isArray(rawItems) || rawItems.length === 0) return;
      const previous = getCloudLeadState();
      const changes = rawItems
        .map((raw: any) => rowToLead({ ...raw, data: raw?.data || raw }))
        .filter((l: Lead) => Boolean(l?.id) && !isLeadDeleted(l) && !isExcludedPreCutoffLead(l))
        .map((l: Lead) => ({ type: 'modified' as const, id: l.id, lead: l }));
      if (changes.length === 0) return;
      const nextLeads = applyCloudLeadChanges(previous.leads, changes);
      emit({ leads: nextLeads, status: 'synced', lastServerSync: Date.now(), isAuthoritative: true });
      persistLeadsToLocalCache(nextLeads);
    };

    unsubBatchLeadsSse = subscribeSharedServerEvent('LEADS_BATCH_UPDATED', (payload) => {
      applySseLeads(Array.isArray(payload?.leads) ? payload.leads : []);
    });

    unsubCreatedLeadSse = subscribeSharedServerEvent('LEAD_CREATED', (payload) => {
      if (payload?.lead) applySseLeads([payload.lead]);
    });

    unsubUpdatedLeadSse = subscribeSharedServerEvent('LEAD_UPDATED', (payload) => {
      if (payload?.lead) applySseLeads([payload.lead]);
    });

    unsubDeletedLeadSse = subscribeSharedServerEvent('LEAD_DELETED', (payload) => {
      const deletedId = payload?.leadId ? String(payload.leadId).trim() : '';
      if (!deletedId) return;
      recordDeletedLeadTombstone(deletedId);
      const previous = getCloudLeadState();
      const nextLeads = applyCloudLeadChanges(previous.leads, [{ type: 'removed', id: deletedId }]);
      emit({ leads: nextLeads, status: 'synced', lastServerSync: Date.now(), isAuthoritative: true });
      flushLeadsSaveNow(nextLeads);
    });

    const offline = () => emit({ ...getCloudLeadState(), status: 'offline' });
    const online = () => {
      const cur = getCloudLeadState();
      if (cur.leads.length === 0) emit({ ...cur, status: 'connecting' });
      // Reconnection triggers lightweight Delta Sync only
      syncLeads(false).then(leads => {
        emit({ leads, status: 'synced', lastServerSync: Date.now(), isAuthoritative: true });
      }).catch(() => {});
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
  if (!isStoreStarted) start();
  return () => {
    listeners.delete(listener);
    if (!listeners.size) {
      isStoreStarted = false;
      if (realtimeChannel) {
        removeRealtimeChannel(realtimeChannel);
        realtimeChannel = null;
      }
      if (deletedLeadsChannel) {
        removeRealtimeChannel(deletedLeadsChannel);
        deletedLeadsChannel = null;
      }
      unsubFirestoreLeads?.();
      unsubFirestoreLeads = null;
      unsubDeletedLeadsFirestore?.();
      unsubDeletedLeadsFirestore = null;
      unsubBatchLeadsSse?.();
      unsubBatchLeadsSse = null;
      unsubCreatedLeadSse?.();
      unsubCreatedLeadSse = null;
      unsubUpdatedLeadSse?.();
      unsubUpdatedLeadSse = null;
      unsubDeletedLeadSse?.();
      unsubDeletedLeadSse = null;
      cleanupNetwork?.();
      cleanupNetwork = undefined;
      // Preserve current leads in memory even if listeners temporarily detach (e.g. React StrictMode)
      const cur = getCloudLeadState();
      publishCloudLeadState({ ...cur, status: cur.leads.length > 0 ? 'synced' : 'connecting' });
    }
  };
}

export async function refreshCloudLeads(): Promise<Lead[]> {
  clearSupabaseQuotaBlock();
  const leads = await syncLeads(true);
  return leads;
}
