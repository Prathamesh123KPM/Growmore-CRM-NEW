export interface RenameLeadsResult<T extends Record<string, any>> {
  updatedLeads: T[];
  changedLeads: T[];
}

function cleanStr(raw?: unknown): string {
  if (raw === undefined || raw === null) return '';
  return String(raw).replace(/\s+/g, ' ').trim();
}

/**
 * Deduplicates a list of setting option labels case-insensitively while preserving
 * the exact spelling and capitalization of each unique entry.
 */
export function deduplicateOptionLabels(raw: unknown): string[] {
  if (!Array.isArray(raw)) return [];
  const result: string[] = [];
  const seen = new Set<string>();
  for (const item of raw) {
    const cleaned = cleanStr(item);
    if (!cleaned) continue;
    const lower = cleaned.toLowerCase();
    if (lower === 'undefined' || lower === 'null' || lower === 'nan' || lower === '-') continue;
    if (seen.has(lower)) continue;
    seen.add(lower);
    result.push(cleaned);
  }
  return result;
}

/**
 * Propagates an option rename or capitalization edit across all matching leads
 * on the specified string fields (plus nested `rawLead` mirrors when present).
 */
export function renameStringFieldsInLeadsCollection<T extends Record<string, any>>(
  leads: T[],
  fields: string[],
  oldNameRaw: string,
  newNameRaw: string
): RenameLeadsResult<T> {
  const oldClean = cleanStr(oldNameRaw);
  const newClean = cleanStr(newNameRaw);
  if (!Array.isArray(leads) || !oldClean || !newClean || oldClean === newClean) {
    return { updatedLeads: leads || [], changedLeads: [] };
  }

  const oldLower = oldClean.toLowerCase();
  const nowIso = new Date().toISOString();
  const changedLeads: T[] = [];

  const updateTarget = (obj: Record<string, any>): { next: Record<string, any>; dirty: boolean } => {
    let dirty = false;
    const copy: Record<string, any> = { ...obj };
    for (const field of fields) {
      const current = cleanStr(copy[field]);
      if (current && current.toLowerCase() === oldLower && current !== newClean) {
        copy[field] = newClean;
        dirty = true;
      }
    }
    return { next: copy, dirty };
  };

  const updatedLeads = leads.map((lead) => {
    if (!lead || typeof lead !== 'object') return lead;
    const { next, dirty: topDirty } = updateTarget(lead);
    let dirty = topDirty;

    if (lead.rawLead && typeof lead.rawLead === 'object') {
      const rawRes = updateTarget(lead.rawLead);
      if (rawRes.dirty) {
        next.rawLead = { ...rawRes.next, updatedAt: nowIso };
        dirty = true;
      }
    }

    if (!dirty) return lead;
    const finalLead = { ...next, updatedAt: nowIso } as unknown as T;
    changedLeads.push(finalLead);
    return finalLead;
  });

  return { updatedLeads, changedLeads };
}
