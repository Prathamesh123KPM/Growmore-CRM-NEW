import { Lead } from '../types';

export interface CrmTagItem {
  id: string;
  name: string;
  color: string;
  count: number;
  createdAt?: string;
  updatedAt?: string;
}

export const CRM_TAGS_STORAGE_KEY = 'growmore_crm_tags_v1';
export const CRM_TAGS_UPDATED_EVENT = 'growmore_crm_tags_updated';

export const DEFAULT_CRM_TAGS: CrmTagItem[] = [
  { id: 'tag_hot_lead', name: 'hot-lead', color: '#ef4444', count: 124 },
  { id: 'tag_site_visit', name: 'site-visit', color: '#8b5cf6', count: 89 },
  { id: 'tag_booked', name: 'booked', color: '#22c55e', count: 46 },
  { id: 'tag_cold_lead', name: 'cold-lead', color: '#94a3b8', count: 312 },
  { id: 'tag_negotiation', name: 'negotiation', color: '#f59e0b', count: 37 },
  { id: 'tag_referral', name: 'referral', color: '#06b6d4', count: 58 },
  { id: 'tag_overdue', name: 'overdue', color: '#f97316', count: 21 },
];

function parseMs(raw?: string): number {
  if (!raw) return 0;
  const ms = Date.parse(raw);
  return Number.isFinite(ms) ? ms : 0;
}

/**
 * Normalizes a CRM tag name while strictly preserving user-chosen capitalization and spelling.
 * Only trims surrounding whitespace and collapses repeated internal spaces to a single space.
 */
export function normalizeTagDisplayName(raw: unknown): string {
  if (typeof raw !== 'string') return '';
  return raw.trim().replace(/\s+/g, ' ');
}

export function buildTagId(name: string, index: number = 0): string {
  const slug = name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '');
  return slug ? `tag_${slug}` : `tag_${index + 1}`;
}

export function sanitizeCrmTagItem(raw: any, index: number = 0): CrmTagItem | null {
  if (!raw || typeof raw !== 'object') return null;
  const cleanName = normalizeTagDisplayName(raw.name);
  if (!cleanName) return null;
  const cleanColor =
    typeof raw.color === 'string' && /^#[0-9a-f]{3,8}$/i.test(raw.color.trim())
      ? raw.color.trim()
      : '#6366f1';
  const defaultMatch = DEFAULT_CRM_TAGS.find(
    d => d.name.toLowerCase() === cleanName.toLowerCase()
  );
  const stableId =
    (typeof raw.id === 'string' && raw.id.trim()) ||
    defaultMatch?.id ||
    buildTagId(cleanName, index);

  return {
    id: stableId,
    name: cleanName,
    color: cleanColor,
    count: Math.max(0, Number(raw.count) || 0),
    ...(raw.createdAt ? { createdAt: String(raw.createdAt) } : {}),
    ...(raw.updatedAt ? { updatedAt: String(raw.updatedAt) } : {}),
  };
}

export function sanitizeCrmTagList(list: any): CrmTagItem[] {
  if (!Array.isArray(list)) return [];
  const result: CrmTagItem[] = [];
  const seenIds = new Set<string>();
  const seenLowerNames = new Set<string>();

  list.forEach((raw, idx) => {
    const clean = sanitizeCrmTagItem(raw, idx);
    if (!clean) return;
    const lowerName = clean.name.toLowerCase();
    if (seenIds.has(clean.id) || seenLowerNames.has(lowerName)) return;
    seenIds.add(clean.id);
    seenLowerNames.add(lowerName);
    result.push(clean);
  });

  return result;
}

export function mergeCrmTagLists(
  existing: CrmTagItem[],
  incoming: CrmTagItem[]
): CrmTagItem[] {
  const cleanExisting = sanitizeCrmTagList(existing);
  const cleanIncoming = sanitizeCrmTagList(incoming);
  if (cleanExisting.length === 0) return cleanIncoming;
  if (cleanIncoming.length === 0) return cleanExisting;

  const byId = new Map<string, CrmTagItem>();
  cleanExisting.forEach(item => byId.set(item.id, item));

  for (const inc of cleanIncoming) {
    const prev =
      byId.get(inc.id) ||
      Array.from(byId.values()).find(
        x => x.name.toLowerCase() === inc.name.toLowerCase()
      );
    if (!prev) {
      byId.set(inc.id, inc);
      continue;
    }
    const prevMs = parseMs(prev.updatedAt);
    const incMs = parseMs(inc.updatedAt);
    if (incMs >= prevMs) {
      byId.set(prev.id, {
        ...prev,
        ...inc,
        id: prev.id,
      });
    }
  }

  return Array.from(byId.values());
}

/**
 * Validates adding or renaming a tag. Allows case-only or spelling edits to the
 * currently edited tag while blocking collisions with other distinct tags.
 */
export function validateTagSaveInput(
  tags: CrmTagItem[],
  candidateRaw: string,
  editingIndex: number | null = null
): { ok: true; cleanName: string } | { ok: false; error: string } {
  const cleanName = normalizeTagDisplayName(candidateRaw);
  if (!cleanName) {
    return { ok: false, error: 'Please enter a tag name.' };
  }

  const candidateLower = cleanName.toLowerCase();
  const conflict = tags.find((t, idx) => {
    if (editingIndex !== null && idx === editingIndex) return false;
    return normalizeTagDisplayName(t.name).toLowerCase() === candidateLower;
  });

  if (conflict) {
    return {
      ok: false,
      error: `Tag "${conflict.name}" already exists! Please choose a unique tag name.`,
    };
  }

  return { ok: true, cleanName };
}

/**
 * Updates lead.tags references when a tag is renamed (including capitalization-only edits)
 * so leads never continue displaying the stale casing/spelling.
 */
export function renameTagInLeadRecord<T extends Partial<Lead> & { tags?: any }>(
  lead: T,
  oldName: string,
  newName: string
): { lead: T; changed: boolean } {
  const oldClean = normalizeTagDisplayName(oldName);
  const newClean = normalizeTagDisplayName(newName);
  if (!lead || !oldClean || !newClean || oldClean === newClean) {
    return { lead, changed: false };
  }

  const oldLower = oldClean.toLowerCase();
  const rawTags = lead.tags;

  if (Array.isArray(rawTags)) {
    let changed = false;
    const seen = new Set<string>();
    const nextTags: string[] = [];

    for (const entry of rawTags) {
      const entryClean = normalizeTagDisplayName(entry);
      if (!entryClean) continue;
      const mapped =
        entryClean.toLowerCase() === oldLower && entryClean !== newClean
          ? (changed = true, newClean)
          : entryClean;
      const key = mapped.toLowerCase();
      if (!seen.has(key)) {
        seen.add(key);
        nextTags.push(mapped);
      }
    }

    if (!changed) return { lead, changed: false };
    return {
      lead: { ...lead, tags: nextTags } as T,
      changed: true,
    };
  }

  if (typeof rawTags === 'string' && rawTags.trim()) {
    const parts = rawTags.split(',').map(p => normalizeTagDisplayName(p)).filter(Boolean);
    let changed = false;
    const seen = new Set<string>();
    const nextParts: string[] = [];
    for (const p of parts) {
      const mapped = p.toLowerCase() === oldLower && p !== newClean ? (changed = true, newClean) : p;
      const key = mapped.toLowerCase();
      if (!seen.has(key)) {
        seen.add(key);
        nextParts.push(mapped);
      }
    }
    if (!changed) return { lead, changed: false };
    return {
      lead: { ...lead, tags: nextParts.join(', ') } as T,
      changed: true,
    };
  }

  return { lead, changed: false };
}

export function renameTagInLeadsCollection<T extends Partial<Lead> & { tags?: any }>(
  leads: T[],
  oldName: string,
  newName: string
): { updatedLeads: T[]; changedLeads: T[] } {
  const changedLeads: T[] = [];
  const updatedLeads = (leads || []).map(l => {
    const res = renameTagInLeadRecord(l, oldName, newName);
    if (res.changed) {
      changedLeads.push(res.lead);
    }
    return res.lead;
  });
  return { updatedLeads, changedLeads };
}
