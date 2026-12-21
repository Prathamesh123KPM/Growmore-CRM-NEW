export const DELETED_STAFF_IDS_STORAGE_KEY = 'boss_crm_deleted_staff_ids_v1';
export const DELETED_STAFF_EMAILS_STORAGE_KEY = 'boss_crm_deleted_staff_emails_v1';
export const DELETED_LEAD_IDS_STORAGE_KEY = 'boss_crm_deleted_lead_ids_v1';

// Permanently dismissed staff records that must never resurrect from static defaults or stale DB caches
export const PERMANENTLY_DELETED_STAFF_IDS: readonly string[] = ['emp_12'];
export const PERMANENTLY_DELETED_STAFF_EMAILS: readonly string[] = ['tanvi.jadhav@growmore.com'];
export const PERMANENTLY_DELETED_STAFF_NAMES: readonly string[] = ['tanvi jadhav'];

const MAX_LOCAL_DELETED_LEAD_TOMBSTONES = 1000;

export interface DeletedStaffTombstones {
  ids: string[];
  emails: string[];
}

export interface DeletedLeadTombstones {
  ids: string[];
  entries: Record<string, number>;
}

function readJsonArray(key: string): string[] {
  if (typeof window === 'undefined' || !window.localStorage) return [];
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter((v): v is string => typeof v === 'string' && v.trim().length > 0) : [];
  } catch {
    return [];
  }
}

function writeJsonSafe(key: string, value: unknown): void {
  if (typeof window === 'undefined' || !window.localStorage) return;
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
  } catch {}
}

export function getDeletedStaffTombstones(): DeletedStaffTombstones {
  const idSet = new Set<string>([
    ...PERMANENTLY_DELETED_STAFF_IDS,
    ...readJsonArray(DELETED_STAFF_IDS_STORAGE_KEY).map(v => v.trim()),
  ]);
  const emailSet = new Set<string>([
    ...PERMANENTLY_DELETED_STAFF_EMAILS,
    ...readJsonArray(DELETED_STAFF_EMAILS_STORAGE_KEY).map(v => v.trim().toLowerCase()),
  ]);
  return {
    ids: Array.from(idSet),
    emails: Array.from(emailSet),
  };
}

export function recordDeletedStaffTombstone(staffId?: string | null, email?: string | null): DeletedStaffTombstones {
  const current = getDeletedStaffTombstones();
  const idSet = new Set<string>(current.ids);
  const emailSet = new Set<string>(current.emails);

  if (staffId && staffId.trim()) idSet.add(staffId.trim());
  if (email && email.trim()) emailSet.add(email.trim().toLowerCase());

  const next: DeletedStaffTombstones = {
    ids: Array.from(idSet),
    emails: Array.from(emailSet),
  };
  writeJsonSafe(DELETED_STAFF_IDS_STORAGE_KEY, next.ids);
  writeJsonSafe(DELETED_STAFF_EMAILS_STORAGE_KEY, next.emails);
  return next;
}

export function mergeCloudDeletedStaffTombstones(
  cloud?: { ids?: string[]; emails?: string[] } | null
): DeletedStaffTombstones {
  const current = getDeletedStaffTombstones();
  const idSet = new Set<string>(current.ids);
  const emailSet = new Set<string>(current.emails);

  if (Array.isArray(cloud?.ids)) {
    for (const id of cloud.ids) {
      if (typeof id === 'string' && id.trim()) idSet.add(id.trim());
    }
  }
  if (Array.isArray(cloud?.emails)) {
    for (const email of cloud.emails) {
      if (typeof email === 'string' && email.trim()) emailSet.add(email.trim().toLowerCase());
    }
  }

  const next: DeletedStaffTombstones = {
    ids: Array.from(idSet),
    emails: Array.from(emailSet),
  };
  writeJsonSafe(DELETED_STAFF_IDS_STORAGE_KEY, next.ids);
  writeJsonSafe(DELETED_STAFF_EMAILS_STORAGE_KEY, next.emails);
  return next;
}

export function isStaffDeleted(
  staff: { id?: string; email?: string; name?: string } | null | undefined,
  extra?: { ids?: Iterable<string>; emails?: Iterable<string> }
): boolean {
  if (!staff) return true;
  const tombstones = getDeletedStaffTombstones();
  const idSet = new Set<string>(tombstones.ids);
  const emailSet = new Set<string>(tombstones.emails);

  if (extra?.ids) {
    for (const id of extra.ids) {
      if (id && id.trim()) idSet.add(id.trim());
    }
  }
  if (extra?.emails) {
    for (const email of extra.emails) {
      if (email && email.trim()) emailSet.add(email.trim().toLowerCase());
    }
  }

  const sId = (staff.id || '').trim();
  const sEmail = (staff.email || '').trim().toLowerCase();
  const sName = (staff.name || '').trim().toLowerCase();

  if (sId && idSet.has(sId)) return true;
  if (sEmail && emailSet.has(sEmail)) return true;
  if (sName && PERMANENTLY_DELETED_STAFF_NAMES.includes(sName)) return true;
  return false;
}

function readLeadTombstoneEntries(): Record<string, number> {
  if (typeof window === 'undefined' || !window.localStorage) return {};
  try {
    const raw = window.localStorage.getItem(DELETED_LEAD_IDS_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed)) {
      const map: Record<string, number> = {};
      const now = Date.now();
      for (const id of parsed) {
        if (typeof id === 'string' && id.trim()) map[id.trim()] = now;
      }
      return map;
    }
    if (parsed && typeof parsed === 'object') {
      const entriesSource = (parsed.entries && typeof parsed.entries === 'object') ? parsed.entries : parsed;
      const map: Record<string, number> = {};
      for (const [k, v] of Object.entries(entriesSource)) {
        if (k && typeof v === 'number' && !isNaN(v)) map[k] = v;
      }
      return map;
    }
  } catch {}
  return {};
}

function pruneLeadTombstoneEntries(entries: Record<string, number>): Record<string, number> {
  const list = Object.entries(entries);
  if (list.length <= MAX_LOCAL_DELETED_LEAD_TOMBSTONES) return entries;
  list.sort((a, b) => b[1] - a[1]);
  return Object.fromEntries(list.slice(0, MAX_LOCAL_DELETED_LEAD_TOMBSTONES));
}

export function getDeletedLeadTombstones(): DeletedLeadTombstones {
  const entries = readLeadTombstoneEntries();
  return {
    ids: Object.keys(entries),
    entries,
  };
}

export function recordDeletedLeadTombstone(leadIds: string | string[]): DeletedLeadTombstones {
  const entries = { ...readLeadTombstoneEntries() };
  const list = Array.isArray(leadIds) ? leadIds : [leadIds];
  const now = Date.now();
  for (const id of list) {
    if (typeof id === 'string' && id.trim()) {
      entries[id.trim()] = now;
    }
  }
  const pruned = pruneLeadTombstoneEntries(entries);
  writeJsonSafe(DELETED_LEAD_IDS_STORAGE_KEY, { entries: pruned });
  return {
    ids: Object.keys(pruned),
    entries: pruned,
  };
}

export function mergeCloudDeletedLeadTombstones(
  cloud?: { ids?: string[]; entries?: Record<string, number> } | null
): DeletedLeadTombstones {
  const entries = { ...readLeadTombstoneEntries() };
  const now = Date.now();
  if (cloud?.entries && typeof cloud.entries === 'object') {
    for (const [id, ts] of Object.entries(cloud.entries)) {
      if (id && id.trim()) {
        const numTs = typeof ts === 'number' && !isNaN(ts) ? ts : now;
        entries[id.trim()] = Math.max(entries[id.trim()] || 0, numTs);
      }
    }
  }
  if (Array.isArray(cloud?.ids)) {
    for (const id of cloud.ids) {
      if (typeof id === 'string' && id.trim() && !entries[id.trim()]) {
        entries[id.trim()] = now;
      }
    }
  }
  const pruned = pruneLeadTombstoneEntries(entries);
  writeJsonSafe(DELETED_LEAD_IDS_STORAGE_KEY, { entries: pruned });
  return {
    ids: Object.keys(pruned),
    entries: pruned,
  };
}

export function isLeadDeleted(
  leadOrId: string | { id?: string; displayId?: string; _deleted?: boolean } | null | undefined,
  extraDeletedIds?: Set<string> | Iterable<string>
): boolean {
  if (!leadOrId) return false;
  if (typeof leadOrId === 'object' && leadOrId._deleted === true) return true;

  const entries = readLeadTombstoneEntries();
  const extraSet = extraDeletedIds
    ? (extraDeletedIds instanceof Set ? extraDeletedIds : new Set(extraDeletedIds))
    : null;

  if (typeof leadOrId === 'string') {
    const clean = leadOrId.trim();
    return Boolean(entries[clean] || extraSet?.has(clean));
  }

  const lId = (leadOrId.id || '').trim();
  const dId = (leadOrId.displayId || '').trim();
  return Boolean(
    (lId && (entries[lId] || extraSet?.has(lId))) ||
    (dId && (entries[dId] || extraSet?.has(dId)))
  );
}
