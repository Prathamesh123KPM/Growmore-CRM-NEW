import { doc, onSnapshot, setDoc } from '../firebase';
import { db } from '../firebase';
import { isSupabaseQuotaBlocked, supabase } from '../supabase';

const SETTINGS_TIMESTAMPS_KEY = 'growmore_crm_settings_timestamps_v1';

type ServerEventHandler = (payload: any) => void;
const sseListenersByType = new Map<string, Set<ServerEventHandler>>();
let sharedEventSource: EventSource | null = null;
let sharedEventSourceUserId = '';

function isBrowser(): boolean {
  return typeof window !== 'undefined' && typeof window.localStorage !== 'undefined';
}

export function shouldSkipCloudSettingsSync(): boolean {
  return Boolean((globalThis as any).__DISABLE_CLOUD_SYNC__);
}

function getActiveSseUserId(): string {
  if (!isBrowser()) return 'crm_sync';
  try {
    return (
      localStorage.getItem('boss_crm_user_id') ||
      localStorage.getItem('user_id') ||
      'crm_sync'
    );
  } catch {
    return 'crm_sync';
  }
}

function ensureSharedEventSource(): void {
  if (!isBrowser() || typeof EventSource === 'undefined' || shouldSkipCloudSettingsSync()) return;
  let totalHandlers = 0;
  for (const set of sseListenersByType.values()) totalHandlers += set.size;
  if (totalHandlers === 0) {
    sharedEventSource?.close();
    sharedEventSource = null;
    sharedEventSourceUserId = '';
    return;
  }
  const userId = getActiveSseUserId();
  if (sharedEventSource && sharedEventSourceUserId === userId) return;
  sharedEventSource?.close();
  sharedEventSourceUserId = userId;
  try {
    const src = new EventSource(`/api/events?userId=${encodeURIComponent(userId)}`);
    src.onmessage = (event) => {
      try {
        const payload = JSON.parse(event.data);
        const evtType = payload?.type;
        if (!evtType) return;
        const handlers = sseListenersByType.get(evtType);
        if (!handlers) return;
        for (const fn of handlers) {
          try {
            fn(payload);
          } catch {}
        }
      } catch {}
    };
    src.onerror = () => {};
    sharedEventSource = src;
  } catch {}
}

export function subscribeSharedServerEvent(
  eventType: string,
  handler: ServerEventHandler
): () => void {
  let set = sseListenersByType.get(eventType);
  if (!set) {
    set = new Set();
    sseListenersByType.set(eventType, set);
  }
  set.add(handler);
  ensureSharedEventSource();
  return () => {
    const current = sseListenersByType.get(eventType);
    current?.delete(handler);
    if (current && current.size === 0) {
      sseListenersByType.delete(eventType);
    }
    ensureSharedEventSource();
  };
}

function parseTimestampMs(raw?: unknown): number {
  if (typeof raw === 'number' && Number.isFinite(raw)) return raw;
  if (typeof raw === 'string' && raw.trim()) {
    const ms = Date.parse(raw.trim());
    if (!Number.isNaN(ms)) return ms;
  }
  return 0;
}

function readStoredTimestampMs(storageKey: string): number {
  if (!isBrowser()) return 0;
  try {
    const raw = localStorage.getItem(SETTINGS_TIMESTAMPS_KEY);
    if (!raw) return 0;
    const parsed = JSON.parse(raw);
    return Number(parsed?.[storageKey]) || 0;
  } catch {
    return 0;
  }
}

function writeStoredTimestampMs(storageKey: string, tsMs: number): void {
  if (!isBrowser() || !tsMs) return;
  try {
    const raw = localStorage.getItem(SETTINGS_TIMESTAMPS_KEY);
    const parsed = raw ? JSON.parse(raw) : {};
    const next = parsed && typeof parsed === 'object' ? { ...parsed, [storageKey]: tsMs } : { [storageKey]: tsMs };
    localStorage.setItem(SETTINGS_TIMESTAMPS_KEY, JSON.stringify(next));
  } catch {}
}

export interface SyncedSettingsStoreConfig<T> {
  storageKey: string;
  eventName: string;
  apiEndpoint: string;
  cloudDocId: string;
  sseEventType: string;
  responseField: string;
  getDefaultValue: () => T;
  sanitize: (raw: unknown) => T;
  isValidNonEmpty: (val: T) => boolean;
}

export function createSyncedSettingsStore<T>(config: SyncedSettingsStoreConfig<T>) {
  let inMemoryValue: T | null = null;
  let lastKnownUpdatedAtMs = readStoredTimestampMs(config.storageKey);
  let hasServerAuthoritative = false;
  const listeners = new Set<(val: T) => void>();
  let unsubFirestore: (() => void) | null = null;
  let unsubSse: (() => void) | null = null;
  let cloudSyncStarted = false;

  const emitLocal = (next: T, dispatchWindowEvent = true): T => {
    inMemoryValue = next;
    if (isBrowser()) {
      try {
        localStorage.setItem(config.storageKey, JSON.stringify(next));
        if (dispatchWindowEvent) {
          window.dispatchEvent(new CustomEvent(config.eventName, { detail: next }));
          window.dispatchEvent(new Event('storage'));
        }
      } catch {}
    }
    for (const cb of listeners) {
      try {
        cb(next);
      } catch {}
    }
    return next;
  };

  const get = (): T => {
    if (inMemoryValue !== null && config.isValidNonEmpty(inMemoryValue)) {
      return inMemoryValue;
    }
    if (isBrowser()) {
      try {
        const saved = localStorage.getItem(config.storageKey);
        if (saved) {
          const parsed = config.sanitize(JSON.parse(saved));
          if (config.isValidNonEmpty(parsed)) {
            inMemoryValue = parsed;
            return parsed;
          }
        }
      } catch {}
    }
    const def = config.getDefaultValue();
    inMemoryValue = def;
    return def;
  };

  const recordTimestamp = (tsMs: number) => {
    if (tsMs > lastKnownUpdatedAtMs) {
      lastKnownUpdatedAtMs = tsMs;
      writeStoredTimestampMs(config.storageKey, tsMs);
    }
  };

  const saveLocal = (
    raw: unknown,
    options?: { updatedAt?: string | number; force?: boolean; dispatchWindowEvent?: boolean }
  ): T => {
    const clean = config.sanitize(raw);
    const next = config.isValidNonEmpty(clean) ? clean : config.getDefaultValue();
    const tsMs = parseTimestampMs(options?.updatedAt);
    if (tsMs > 0) {
      if (!options?.force && tsMs < lastKnownUpdatedAtMs) {
        return get();
      }
      recordTimestamp(tsMs);
    } else if (options?.force) {
      recordTimestamp(Date.now());
    }
    return emitLocal(next, options?.dispatchWindowEvent !== false);
  };

  const persist = async (
    raw: unknown,
    extraBody?: Record<string, any>
  ): Promise<T> => {
    const clean = config.sanitize(raw);
    const next = config.isValidNonEmpty(clean) ? clean : config.getDefaultValue();
    const nowIso = new Date().toISOString();
    const nowMs = Date.parse(nowIso);
    recordTimestamp(nowMs);
    emitLocal(next, true);

    if (shouldSkipCloudSettingsSync()) {
      return next;
    }

    // 1. Authoritative backend REST API (works on ALL origins including production domains)
    if (typeof fetch !== 'undefined') {
      try {
        const resp = await fetch(config.apiEndpoint, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            [config.responseField]: next,
            updatedAt: nowIso,
            ...(extraBody || {}),
          }),
        });
        if (resp.ok) {
          const json = await resp.json().catch(() => null);
          if (json && json[config.responseField] !== undefined) {
            hasServerAuthoritative = Boolean(json.isAuthoritative ?? true);
            const serverVal = config.sanitize(json[config.responseField]);
            if (config.isValidNonEmpty(serverVal)) {
              const serverTsMs = Math.max(nowMs, parseTimestampMs(json.updatedAt));
              recordTimestamp(serverTsMs);
              emitLocal(serverVal, true);
              return serverVal;
            }
          }
        }
      } catch {}
    }

    // 2. Push to Firestore (best-effort)
    try {
      setDoc(doc(db, 'crm_settings', config.cloudDocId), {
        [config.responseField]: next,
        data: next,
        updatedAt: nowIso,
        updated_at: nowIso,
      }).catch(() => {});
    } catch {}

    // 3. Push to Supabase (best-effort)
    if (!isSupabaseQuotaBlocked()) {
      try {
        Promise.resolve(
          supabase.from('crm_settings').upsert({
            id: config.cloudDocId,
            data: { [config.responseField]: next, updatedAt: nowIso },
            updated_at: nowIso,
          })
        ).catch(() => {});
      } catch {}
    }

    return next;
  };

  const fetchFromServer = async (): Promise<T> => {
    if (typeof fetch === 'undefined' || shouldSkipCloudSettingsSync()) return get();
    try {
      const resp = await fetch(config.apiEndpoint, { cache: 'no-store' });
      if (resp.ok) {
        const json = await resp.json().catch(() => null);
        const rawPayload = json?.[config.responseField];
        if (rawPayload !== undefined) {
          const serverVal = config.sanitize(rawPayload);
          const isAuth = Boolean(json?.isAuthoritative);
          const serverUpdatedAtMs = parseTimestampMs(json?.updatedAt);
          if (isAuth && config.isValidNonEmpty(serverVal)) {
            hasServerAuthoritative = true;
            // Authoritative server state replaces stale local cache unless user has a strictly newer local edit waiting
            if (serverUpdatedAtMs === 0 || serverUpdatedAtMs >= lastKnownUpdatedAtMs) {
              if (serverUpdatedAtMs > 0) recordTimestamp(serverUpdatedAtMs);
              return emitLocal(serverVal, true);
            }
          }
        }
      }
    } catch {}
    return get();
  };

  const applyRemoteSnapshot = (rawPayload: unknown, remoteUpdatedAt?: unknown): void => {
    const clean = config.sanitize(rawPayload);
    if (!config.isValidNonEmpty(clean)) return;
    const remoteMs = parseTimestampMs(remoteUpdatedAt);
    // Never allow a stale cloud snapshot (older or missing timestamp when authoritative state exists) to overwrite edits
    if (lastKnownUpdatedAtMs > 0 && (remoteMs === 0 || remoteMs <= lastKnownUpdatedAtMs)) {
      return;
    }
    if (hasServerAuthoritative && remoteMs <= lastKnownUpdatedAtMs) {
      return;
    }
    if (remoteMs > 0) recordTimestamp(remoteMs);
    emitLocal(clean, true);
  };

  const subscribeCloud = (): (() => void) => {
    if (shouldSkipCloudSettingsSync() || !isBrowser()) return () => {};
    if (cloudSyncStarted) {
      void fetchFromServer();
      return () => {};
    }
    cloudSyncStarted = true;
    let active = true;

    void fetchFromServer();

    unsubSse = subscribeSharedServerEvent(config.sseEventType, (payload) => {
      if (!active) return;
      const rawVal = payload?.[config.responseField];
      if (rawVal === undefined) return;
      const clean = config.sanitize(rawVal);
      if (!config.isValidNonEmpty(clean)) return;
      hasServerAuthoritative = true;
      const sseMs = parseTimestampMs(payload?.updatedAt || payload?.timestamp) || Date.now();
      recordTimestamp(sseMs);
      emitLocal(clean, true);
    });

    try {
      unsubFirestore = onSnapshot(
        doc(db, 'crm_settings', config.cloudDocId),
        (snap) => {
          if (!active || !snap.exists()) return;
          const docData: any = snap.data();
          const rawVal = docData?.[config.responseField] ?? docData?.data?.[config.responseField] ?? docData?.data;
          const remoteTs = docData?.updatedAt ?? docData?.updated_at;
          applyRemoteSnapshot(rawVal, remoteTs);
        },
        () => {}
      );
    } catch {}

    if (!isSupabaseQuotaBlocked()) {
      Promise.resolve(
        supabase
          .from('crm_settings')
          .select('data, updated_at')
          .eq('id', config.cloudDocId)
          .maybeSingle()
      )
        .then(({ data }) => {
          if (!active || !data) return;
          const rawVal =
            (data as any)?.data?.[config.responseField] ??
            (data as any)?.data;
          applyRemoteSnapshot(rawVal, (data as any)?.updated_at ?? (data as any)?.data?.updatedAt);
        })
        .catch(() => {});
    }

    return () => {
      active = false;
      cloudSyncStarted = false;
      unsubFirestore?.();
      unsubFirestore = null;
      unsubSse?.();
      unsubSse = null;
    };
  };

  const subscribe = (callback: (val: T) => void): (() => void) => {
    listeners.add(callback);
    if (!isBrowser()) {
      return () => {
        listeners.delete(callback);
      };
    }

    const onCustom = (e: Event) => {
      const detail = (e as CustomEvent).detail;
      if (detail !== undefined) {
        const clean = config.sanitize(detail);
        if (config.isValidNonEmpty(clean)) {
          inMemoryValue = clean;
          callback(clean);
          return;
        }
      }
      callback(get());
    };

    const onStorage = (e: StorageEvent) => {
      if (!e.key || e.key === config.storageKey) {
        inMemoryValue = null;
        callback(get());
      }
    };

    window.addEventListener(config.eventName, onCustom);
    window.addEventListener('storage', onStorage);

    return () => {
      listeners.delete(callback);
      window.removeEventListener(config.eventName, onCustom);
      window.removeEventListener('storage', onStorage);
    };
  };

  const resetMemoryCacheForTests = () => {
    inMemoryValue = null;
    hasServerAuthoritative = false;
    lastKnownUpdatedAtMs = 0;
  };

  return {
    get,
    saveLocal,
    persist,
    fetchFromServer,
    subscribe,
    subscribeCloud,
    resetMemoryCacheForTests,
  };
}
