import { performance } from 'node:perf_hooks';
import { mergeLeadUpdates } from '../src/utils/leadUpdates';
import { createLeadSortCache } from '../src/utils/leadQueryCache';
import type { Lead } from '../src/types';
// Deterministic synthetic workload, used only in this benchmark; no production writes.
const records = Array.from({ length: 20000 }, (_, i) => ({
  id: `lead_${i}`, name: `Name ${20000 - i}`, seqNumber: i, status: 'New Lead'
})) as Lead[];
const updates = records.slice(-500).map(l => ({ ...l, status: 'Contacted' })) as Lead[];
function medianMs(run: () => unknown) {
  run();
  const samples = Array.from({ length: 15 }, () => {
    const start = performance.now();
    run();
    return performance.now() - start;
  }).sort((a, b) => a - b);
  return Number(samples[7].toFixed(6));
}
function legacyMerge(batch: Lead[] = updates) {
  const updateMap = new Map(batch.map(l => [l.id, l]));
  const next = records.map(l => updateMap.has(l.id) ? { ...l, ...updateMap.get(l.id) } : l);
  for (const u of batch) if (!records.some(l => l.id === u.id || l.displayId === u.id)) next.unshift(u);
  return next;
}
const sort = createLeadSortCache<Lead>();
const compare = (a: Lead, b: Lead) => a.name.localeCompare(b.name);
console.log(JSON.stringify({
  environment: { node: process.version, platform: process.platform, arch: process.arch },
  workload: { leads: records.length, updates: updates.length, samples: 15, statistic: 'median milliseconds' },
  deltaMerge: { before: medianMs(() => legacyMerge()), after: medianMs(() => mergeLeadUpdates(records, updates)) },
  unchangedDelta: { before: medianMs(() => legacyMerge(records.slice(-50))), after: medianMs(() => mergeLeadUpdates(records, records.slice(-50))) },
  repeatedServerSort: { before: medianMs(() => [...records].sort(compare)), after: medianMs(() => sort(records, 'name:asc', compare)) }
}, null, 2));
