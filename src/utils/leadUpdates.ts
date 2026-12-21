import type { Lead } from '../types';
import { preservePermanentBookingTimestamps } from './bookingDatesUtils';

/** Merge deltas in O(records + updates), retaining unchanged object/array identity. */
export function mergeLeadUpdates(previous: Lead[], updates: Lead[], insertMissing = true): Lead[] {
  const byId = new Map<string, Lead>();
  for (const update of updates) {
    if (!update?.id) continue;
    byId.set(update.id, update);
    if (update.displayId) byId.set(update.displayId, update);
  }
  const matched = new Set<Lead>();
  let changed = false;
  const next = previous.map(lead => {
    const update = byId.get(lead.id) || (lead.displayId ? byId.get(lead.displayId) : undefined);
    if (!update) return lead;
    matched.add(update);
    // Firestore and SSE can deliver the same record. Avoid a global render for repeats.
    if (Object.entries(update).every(([key, value]) => {
      const current = (lead as any)[key];
      return Object.is(current, value) || (value !== null && typeof value === 'object' && JSON.stringify(current) === JSON.stringify(value));
    })) return lead;
    changed = true;
    return preservePermanentBookingTimestamps(lead, { ...lead, ...update });
  });
  const added: Lead[] = [];
  if (insertMissing) {
    for (const update of new Set(byId.values())) {
      if (!matched.has(update)) added.push(update);
    }
  }
  return added.length ? [...added, ...next] : changed ? next : previous;
}

/** Queue all events within a batching window; never discard a distinct lead's update. */
export function createLeadUpdateQueue(deliver: (updates: Lead[]) => void, delayMs = 100) {
  const pending = new Map<string, Lead>();
  let timer: ReturnType<typeof setTimeout> | undefined;
  return {
    push(updates: Lead[]) {
      for (const lead of updates) {
        if (lead?.id) pending.set(lead.id, { ...pending.get(lead.id), ...lead });
      }
      // Fixed window prevents starvation under a continuous stream of updates.
      if (timer === undefined) timer = setTimeout(() => {
        timer = undefined;
        const batch = [...pending.values()];
        pending.clear();
        deliver(batch);
      }, delayMs);
    },
    dispose() {
      if (timer !== undefined) clearTimeout(timer);
      timer = undefined;
      pending.clear();
    }
  };
}
