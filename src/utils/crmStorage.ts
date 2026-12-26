import { Lead } from '../types';
import { isLeadDeleted } from './deletedRecords';

export const PRIMARY_LEADS_KEY = 'boss_crm_leads_v105_authoritative';
const META_KEY = 'boss_crm_leads_meta_v1';
const IDB_DB_NAME = 'boss_crm_db';
const IDB_STORE_NAME = 'leads_store';
const IDB_KEY = 'current_leads';

/**
 * Check if current client is a mobile device or small screen.
 */
export function isMobileClient(): boolean {
  if (typeof window === 'undefined') return false;
  return window.innerWidth <= 768 || /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent || '');
}

/**
 * Get scaled interval timing (longer on mobile to prevent CPU throttling & battery drain).
 */
export function getAdaptiveInterval(defaultMs: number): number {
  if (isMobileClient()) {
    // 3x slower on mobile (e.g. 15s -> 45s)
    return Math.max(defaultMs * 3, 30000);
  }
  return defaultMs;
}

/**
 * Clean legacy/redundant storage keys to free up browser quota and prevent device divergence.
 */
export function pruneLegacyStorageKeys(): void {
  if (typeof window === 'undefined' || !window.localStorage) return;
  const legacyKeys = [
    'boss_crm_leads',
    'boss_crm_leads_v1',
    'boss_crm_leads_v2',
    'boss_crm_leads_v4',
    'boss_crm_leads_cache_v1',
    'boss_crm_leads_v50_real_fb_2171',
    'boss_crm_leads_v70_clean_live_only',
    'boss_crm_leads_v80_clean_zero_fb',
    'boss_crm_leads_v100_today_only',
    'boss_crm_leads_v101_today_24h_only',
    'boss_crm_leads_v102_today_yesterday',
    'boss_crm_lead_overrides_v1',
    'boss_crm_assigned_leads_map_v1',
    'boss_crm_leads_cleared'
  ];
  legacyKeys.forEach(k => {
    try {
      localStorage.removeItem(k);
    } catch (_) {}
  });
  // Purge Firestore multi-tab WebStorage keys and obsolete lead cache keys to prevent QuotaExceededError
  try {
    const dynamicKeysToRemove: string[] = [];
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i);
      if (!k) continue;
      if (
        k.startsWith('firestore_mutations_') ||
        k.startsWith('firestore_clients_') ||
        k.startsWith('firestore_targets_') ||
        k.startsWith('firestore_online_state_') ||
        k.startsWith('firestore_sequence_number_') ||
        (k.startsWith('boss_crm_leads_v') && k !== PRIMARY_LEADS_KEY && !k.includes('meta'))
      ) {
        dynamicKeysToRemove.push(k);
      }
    }
    for (const k of dynamicKeysToRemove) {
      try { localStorage.removeItem(k); } catch (_) {}
    }
  } catch (_) {}
}

/**
 * Hard cache purge utility for one-click manual synchronization across devices.
 */
export function clearAllStaleLeadsCache(): void {
  pruneLegacyStorageKeys();
  try {
    localStorage.removeItem(PRIMARY_LEADS_KEY);
    localStorage.removeItem(META_KEY);
    if (typeof sessionStorage !== 'undefined') {
      sessionStorage.removeItem('crm_recalibrated_session_done');
    }
  } catch (_) {}
}

/**
 * Lightweight IndexedDB persistence helper (fully asynchronous, unlimited quota).
 */
function openCrmIdb(): Promise<IDBDatabase | null> {
  if (typeof window === 'undefined' || !window.indexedDB) {
    return Promise.resolve(null);
  }
  return new Promise(resolve => {
    try {
      const request = indexedDB.open(IDB_DB_NAME, 1);
      request.onupgradeneeded = () => {
        const db = request.result;
        if (!db.objectStoreNames.contains(IDB_STORE_NAME)) {
          db.createObjectStore(IDB_STORE_NAME);
        }
      };
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

export function getLeadsCacheMeta(): { count: number; timestamp: number; idbComplete?: boolean } | null {
  if (typeof window === 'undefined' || !window.localStorage) return null;
  try {
    const raw = localStorage.getItem(META_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (parsed && typeof parsed.count === 'number') {
      return parsed;
    }
  } catch {}
  return null;
}

export async function saveLeadsToIdb(leads: Lead[]): Promise<boolean> {
  try {
    const cleanLeads = (leads || []).filter(l => l && !isLeadDeleted(l));
    const db = await openCrmIdb();
    if (!db) return false;
    return new Promise(resolve => {
      const tx = db.transaction(IDB_STORE_NAME, 'readwrite');
      const store = tx.objectStore(IDB_STORE_NAME);
      store.put(cleanLeads, IDB_KEY);
      // A successful request can still be followed by a transaction abort.
      tx.oncomplete = () => {
        db.close();
        try {
          if (typeof window !== 'undefined' && window.localStorage) {
            localStorage.setItem(META_KEY, JSON.stringify({
              count: cleanLeads.length,
              timestamp: Date.now(),
              idbComplete: true
            }));
          }
        } catch {}
        resolve(true);
      };
      tx.onabort = tx.onerror = () => { db.close(); resolve(false); };
    });
  } catch {
    return false;
  }
}

export async function loadLeadsFromIdb(): Promise<Lead[] | null> {
  try {
    const db = await openCrmIdb();
    if (!db) return null;
    return new Promise(resolve => {
      const tx = db.transaction(IDB_STORE_NAME, 'readonly');
      const store = tx.objectStore(IDB_STORE_NAME);
      const req = store.get(IDB_KEY);
      let result: Lead[] | null = null;
      req.onsuccess = () => {
        if (Array.isArray(req.result) && req.result.length > 0) result = req.result;
      };
      tx.oncomplete = () => { db.close(); resolve(result); };
      tx.onabort = tx.onerror = () => { db.close(); resolve(null); };
    });
  } catch {
    return null;
  }
}

/**
 * Trim heavy nested historical payloads so localStorage payload stays safely under 2.5MB.
 */
function trimLeadsForLocalStorage(leads: Lead[]): any[] {
  return leads.map(l => {
    if (!l) return l;
    const copy: any = { ...l };
    // Cap changeLogs to 3 recent items for storage
    if (copy.changeLogs && Array.isArray(copy.changeLogs) && copy.changeLogs.length > 3) {
      copy.changeLogs = copy.changeLogs.slice(-3);
    }
    // Delete non-essential duplicate activity lists in localStorage
    delete copy.activityHistory;
    delete copy.secondaryEnquiries;
    return copy;
  });
}

let saveDebounceTimer: any = null;
let pendingLeadsToSave: Lead[] | null = null;

/**
 * Flush any pending write immediately (e.g. on page unload or deletion).
 */
export function flushLeadsSaveNow(leads: Lead[]): void {
  pendingLeadsToSave = leads;
  flushPendingLeadsSave();
}

export function flushPendingLeadsSave(): void {
  if (saveDebounceTimer) {
    clearTimeout(saveDebounceTimer);
    saveDebounceTimer = null;
  }
  if (!pendingLeadsToSave || typeof window === 'undefined' || !window.localStorage) {
    return;
  }
  const leads = pendingLeadsToSave.filter(l => l && !isLeadDeleted(l));
  pendingLeadsToSave = null;

  try {
    // 1. Asynchronously persist full dataset to IndexedDB (virtually unlimited quota)
    saveLeadsToIdb(leads).catch(() => {});

    // 2. Persist a bounded localStorage snapshot (<750 KB) for instant boot without starving WebStorage quota
    try {
      const trimmed = trimLeadsForLocalStorage(leads);
      let payloadStr = JSON.stringify(trimmed);
      if (payloadStr.length > 750_000) {
        // Keep only the newest 300 trimmed leads in localStorage; full list stays in IndexedDB
        payloadStr = JSON.stringify(trimmed.slice(0, 300));
        if (payloadStr.length > 750_000) {
          payloadStr = JSON.stringify(trimmed.slice(0, 100));
        }
      }
      localStorage.setItem(PRIMARY_LEADS_KEY, payloadStr);
    } catch (_) {
      pruneLegacyStorageKeys();
      try {
        const minimal = leads.slice(0, 200).map(l => ({
          id: l.id,
          name: l.name,
          phone: l.phone,
          status: l.status,
          assignedTo: l.assignedTo,
          assignedStaffId: l.assignedStaffId,
          branch: l.branch,
          nextFollowUpDate: l.nextFollowUpDate,
          createdDate: l.createdDate,
          createdAt: l.createdAt
        }));
        localStorage.setItem(PRIMARY_LEADS_KEY, JSON.stringify(minimal));
      } catch (e2) {}
    }

    // 3. Do NOT erase `idbComplete: true` synchronously here; saveLeadsToIdb updates META_KEY once IDB completes.
    const prevMeta = getLeadsCacheMeta();
    if (!prevMeta?.idbComplete) {
      localStorage.setItem(META_KEY, JSON.stringify({
        count: leads.length,
        timestamp: Date.now()
      }));
    }
  } catch (err) {
    pruneLegacyStorageKeys();
  }
}

if (typeof window !== 'undefined') {
  window.addEventListener('beforeunload', flushPendingLeadsSave);
  window.addEventListener('pagehide', flushPendingLeadsSave);
}

/**
 * Debounced, safe persistence of CRM leads state.
 * Never blocks the UI thread on mobile or during rapid edits.
 */
export function debounceSaveLeads(leads: Lead[], delayMs: number = 1500): void {
  pendingLeadsToSave = leads;
  if (saveDebounceTimer) {
    clearTimeout(saveDebounceTimer);
  }
  saveDebounceTimer = setTimeout(() => {
    saveDebounceTimer = null;
    flushPendingLeadsSave();
  }, delayMs);
}

/**
 * Synchronously load cached leads from localStorage on app boot.
 * Returns null if localStorage holds only a truncated subset compared to complete IndexedDB cache.
 */
export function getInitialStoredLeads(): Lead[] | null {
  if (typeof window === 'undefined' || !window.localStorage) return null;
  try {
    const saved = localStorage.getItem(PRIMARY_LEADS_KEY);
    if (saved) {
      const parsed = JSON.parse(saved);
      if (Array.isArray(parsed) && parsed.length > 0) {
        const meta = getLeadsCacheMeta();
        if (meta && typeof meta.count === 'number' && meta.count > parsed.length) {
          return null;
        }
        return (parsed as Lead[]).filter(l => l && !isLeadDeleted(l));
      }
    }
  } catch (_) {}
  return null;
}

/** Preserve legacy device-only data before the first cloud replacement. Never upload
 * or merge this recovery copy automatically: old assignments may be obsolete. */
export async function preserveLegacyCrmCache(): Promise<boolean> {
  try {
    const db = await openCrmIdb();
    if (!db) return false;
    const legacy: Record<string, string> = {};
    for (const key of [PRIMARY_LEADS_KEY, 'boss_crm_bookings_v1', 'boss_crm_bookings_v2', 'boss_crm_followups_v1', 'growmore_site_visit_records_v1', 'growmore_followup_records_v1', 'boss_crm_scheduled_reminders', 'boss_crm_pipeline_stages_v2']) {
      const raw = localStorage.getItem(key);
      if (raw !== null) legacy[key] = raw;
    }
    return await new Promise<boolean>(resolve => {
      const tx = db.transaction(IDB_STORE_NAME, 'readwrite');
      const store = tx.objectStore(IDB_STORE_NAME);
      const request = store.get('recovery_before_cloud_authority_v1');
      request.onsuccess = () => {
        if (!request.result) store.put({ capturedAt: new Date().toISOString(), legacy }, 'recovery_before_cloud_authority_v1');
      };
      tx.oncomplete = () => { db.close(); resolve(true); };
      tx.onerror = tx.onabort = () => { db.close(); resolve(false); };
    });
  } catch { return false; }
}
