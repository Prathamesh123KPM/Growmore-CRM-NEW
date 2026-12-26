import { doc, onSnapshot, setDoc } from '../firebase';
import { db } from '../firebase';
import { isSupabaseQuotaBlocked, supabase } from '../supabase';
import {
  CRM_TAGS_STORAGE_KEY,
  CRM_TAGS_UPDATED_EVENT,
  CrmTagItem,
  DEFAULT_CRM_TAGS,
  mergeCrmTagLists,
  sanitizeCrmTagList,
} from '../utils/crmTagsUtils';

export * from '../utils/crmTagsUtils';

let inMemoryTags: CrmTagItem[] | null = null;
const tagSubscribers = new Set<(tags: CrmTagItem[]) => void>();
let unsubFirestoreTags: (() => void) | null = null;
let serverTagEventSource: EventSource | null = null;
let isTagsSyncStarted = false;

function isBrowser(): boolean {
  return typeof window !== 'undefined' && typeof window.localStorage !== 'undefined';
}

export function getStoredTagsList(): CrmTagItem[] {
  if (inMemoryTags && inMemoryTags.length > 0) return inMemoryTags;
  if (isBrowser()) {
    try {
      const saved = localStorage.getItem(CRM_TAGS_STORAGE_KEY);
      if (saved) {
        const parsed = sanitizeCrmTagList(JSON.parse(saved));
        if (parsed.length > 0) {
          inMemoryTags = parsed;
          return parsed;
        }
      }
    } catch {}
  }
  const defaults = DEFAULT_CRM_TAGS.map(t => ({ ...t }));
  inMemoryTags = defaults;
  return defaults;
}

function emitTags(tags: CrmTagItem[], dispatchWindowEvent: boolean = true): void {
  const clean = sanitizeCrmTagList(tags);
  inMemoryTags = clean;
  if (isBrowser()) {
    try {
      localStorage.setItem(CRM_TAGS_STORAGE_KEY, JSON.stringify(clean));
      if (dispatchWindowEvent) {
        window.dispatchEvent(new CustomEvent(CRM_TAGS_UPDATED_EVENT, { detail: clean }));
      }
    } catch {}
  }
  for (const listener of tagSubscribers) {
    try {
      listener(clean);
    } catch {}
  }
}

export function saveStoredTagsList(nextList: CrmTagItem[]): CrmTagItem[] {
  const clean = sanitizeCrmTagList(nextList);
  emitTags(clean);
  return clean;
}

export async function persistCrmTagsToCloudAndServer(
  nextList: CrmTagItem[],
  renameMeta?: { oldName: string; newName: string }
): Promise<CrmTagItem[]> {
  const nowIso = new Date().toISOString();
  const stamped = sanitizeCrmTagList(nextList).map(t => ({
    ...t,
    updatedAt: t.updatedAt || nowIso,
  }));
  emitTags(stamped);

  // 1. Firestore crm_settings/crm_tags
  setDoc(doc(db, 'crm_settings', 'crm_tags'), {
    data: stamped,
    updatedAt: nowIso,
  }).catch(() => {});

  // 2. Supabase crm_settings
  if (!isSupabaseQuotaBlocked()) {
    Promise.resolve(
      supabase.from('crm_settings').upsert({
        id: 'crm_tags',
        data: stamped,
        updated_at: nowIso,
      })
    ).catch(() => {});
  }

  // 3. Express API (/api/tags) — replaces full list atomically so edits/deletions never revert
  if (typeof fetch !== 'undefined') {
    try {
      const resp = await fetch('/api/tags', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          tags: stamped,
          ...(renameMeta ? { renameFrom: renameMeta.oldName, renameTo: renameMeta.newName } : {}),
        }),
      });
      if (resp.ok) {
        const json = await resp.json().catch(() => null);
        if (Array.isArray(json?.tags)) {
          const serverList = sanitizeCrmTagList(json.tags);
          emitTags(serverList);
          return serverList;
        }
      }
    } catch {}
  }

  return stamped;
}

export async function fetchCrmTagsFromServer(): Promise<CrmTagItem[]> {
  if (typeof fetch === 'undefined') return getStoredTagsList();
  try {
    const resp = await fetch('/api/tags', { cache: 'no-store' });
    if (resp.ok) {
      const json = await resp.json().catch(() => null);
      if (Array.isArray(json?.tags) && json.tags.length > 0) {
        const merged = json.isAuthoritative
          ? sanitizeCrmTagList(json.tags)
          : mergeCrmTagLists(getStoredTagsList(), sanitizeCrmTagList(json.tags));
        emitTags(merged);
        return merged;
      }
    }
  } catch {}
  return getStoredTagsList();
}

function startCrmTagsStreams(): void {
  if (isTagsSyncStarted || !isBrowser()) return;
  isTagsSyncStarted = true;

  fetchCrmTagsFromServer().catch(() => {});

  try {
    unsubFirestoreTags = onSnapshot(
      doc(db, 'crm_settings', 'crm_tags'),
      (snap) => {
        if (!snap.exists()) return;
        const raw = (snap.data() as any)?.data;
        if (!Array.isArray(raw) || raw.length === 0) return;
        const merged = mergeCrmTagLists(getStoredTagsList(), sanitizeCrmTagList(raw));
        emitTags(merged);
      },
      () => {}
    );
  } catch {}

  try {
    const userId = localStorage.getItem('boss_crm_user_id') || '';
    if (typeof EventSource !== 'undefined' && userId) {
      const src = new EventSource(`/api/events?userId=${encodeURIComponent(userId)}`);
      serverTagEventSource = src;
      src.onmessage = (event) => {
        try {
          const payload = JSON.parse(event.data);
          if (payload?.type === 'CRM_TAGS_UPDATED' && Array.isArray(payload.tags)) {
            const clean = sanitizeCrmTagList(payload.tags);
            if (clean.length > 0 || payload.allowEmpty) {
              emitTags(clean);
            }
          }
        } catch {}
      };
      src.onerror = () => {};
    }
  } catch {}
}

export function subscribeToCrmTags(listener: (tags: CrmTagItem[]) => void): () => void {
  tagSubscribers.add(listener);
  listener(getStoredTagsList());
  startCrmTagsStreams();

  const onStorage = (e: StorageEvent) => {
    if (e.key === CRM_TAGS_STORAGE_KEY) {
      inMemoryTags = null;
      listener(getStoredTagsList());
    }
  };
  const onCustom = (e: Event) => {
    const detail = (e as CustomEvent).detail;
    if (Array.isArray(detail)) listener(sanitizeCrmTagList(detail));
  };

  if (isBrowser()) {
    window.addEventListener('storage', onStorage);
    window.addEventListener(CRM_TAGS_UPDATED_EVENT, onCustom);
  }

  return () => {
    tagSubscribers.delete(listener);
    if (isBrowser()) {
      window.removeEventListener('storage', onStorage);
      window.removeEventListener(CRM_TAGS_UPDATED_EVENT, onCustom);
    }
    if (tagSubscribers.size === 0) {
      isTagsSyncStarted = false;
      unsubFirestoreTags?.();
      unsubFirestoreTags = null;
      serverTagEventSource?.close();
      serverTagEventSource = null;
    }
  };
}
