import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  DEFAULT_LEAD_SOURCES,
  LEAD_SOURCES_STORAGE_KEY,
  addLeadSourceOption,
  applyCanonicalLeadSourceFields,
  deduplicateLeadSources,
  deleteLeadSourceOption,
  getAllLeadSourceOptions,
  getEffectiveLeadSource,
  getStoredLeadSources,
  matchesLeadSourceFilter,
  normalizeLeadSourceValue,
  renameLeadSourceOption,
  saveStoredLeadSources,
} from '../src/services/leadSourcesService';
import { rowToLead, leadToRow } from '../src/services/cloudLeadStore';
import { formatLeadSourceDisplay } from '../src/leadRouting';
import { matchesReportSource } from '../src/pages/reports/ReportsPages';

(globalThis as any).__DISABLE_CLOUD_SYNC__ = true;

function installMemoryLocalStorage() {
  const store = new Map<string, string>();
  const mockStorage = {
    getItem: (k: string) => (store.has(k) ? store.get(k)! : null),
    setItem: (k: string, v: string) => {
      store.set(k, String(v));
    },
    removeItem: (k: string) => {
      store.delete(k);
    },
    clear: () => {
      store.clear();
    },
    key: (i: number) => Array.from(store.keys())[i] ?? null,
    get length() {
      return store.size;
    },
  };
  const listeners = new Map<string, Set<Function>>();
  const dispatched: string[] = [];
  (globalThis as any).window = {
    localStorage: mockStorage,
    location: { hostname: 'example.com' },
    addEventListener: (type: string, cb: Function) => {
      if (!listeners.has(type)) listeners.set(type, new Set());
      listeners.get(type)!.add(cb);
    },
    removeEventListener: (type: string, cb: Function) => {
      listeners.get(type)?.delete(cb);
    },
    dispatchEvent: (evt: any) => {
      if (evt?.type) dispatched.push(evt.type);
    },
  };
  (globalThis as any).CustomEvent = class {
    type: string;
    detail: any;
    constructor(type: string, init?: any) {
      this.type = type;
      this.detail = init?.detail;
    }
  };
  (globalThis as any).Event = class {
    type: string;
    constructor(type: string) {
      this.type = type;
    }
  };
  return { mockStorage, dispatched };
}

test('Settings Lead Source add, edit/rename, delete, validation, and live propagation work reliably', () => {
  const { mockStorage, dispatched } = installMemoryLocalStorage();

  const initial = getStoredLeadSources();
  assert.ok(initial.includes('Meta Ads'));
  assert.ok(initial.includes('Walk-in'));

  // Reject blank input
  const blankRes = addLeadSourceOption('   ', initial);
  assert.equal(blankRes.ok, false);

  // Add new custom source
  const addRes = addLeadSourceOption('  YouTube   Ads  ', initial);
  assert.equal(addRes.ok, true);
  assert.equal(addRes.added, 'YouTube Ads');
  assert.ok(addRes.sources.includes('YouTube Ads'));
  assert.ok(dispatched.includes('growmore_lead_sources_updated'));

  // Reject case-insensitive duplicate
  const dupRes = addLeadSourceOption('youtube ads', addRes.sources);
  assert.equal(dupRes.ok, false);

  // Edit / rename custom source
  const idx = addRes.sources.indexOf('YouTube Ads');
  const editRes = renameLeadSourceOption(idx, 'YouTube Shorts Ads', addRes.sources);
  assert.equal(editRes.ok, true);
  assert.equal(editRes.oldName, 'YouTube Ads');
  assert.equal(editRes.newName, 'YouTube Shorts Ads');
  assert.equal(editRes.sources.includes('YouTube Ads'), false);
  assert.equal(editRes.sources.includes('YouTube Shorts Ads'), true);

  // Persisted list survives reload
  const storedRaw = mockStorage.getItem(LEAD_SOURCES_STORAGE_KEY);
  assert.ok(storedRaw);
  const reloaded = getStoredLeadSources();
  assert.ok(reloaded.includes('YouTube Shorts Ads'));

  // Dropdown options include configured custom source + lead values without case duplicates
  const options = getAllLeadSourceOptions([
    { source: 'youtube shorts ads' },
    { source: '', leadSource: 'Print Campaign 2026' },
  ]);
  assert.equal(options.filter(o => o.toLowerCase() === 'youtube shorts ads').length, 1);
  assert.ok(options.includes('Print Campaign 2026'));

  // Delete source cleanly
  const delIdx = reloaded.indexOf('YouTube Shorts Ads');
  const delRes = deleteLeadSourceOption(delIdx, reloaded);
  assert.equal(delRes.ok, true);
  assert.equal(delRes.sources.includes('YouTube Shorts Ads'), false);

  saveStoredLeadSources([...DEFAULT_LEAD_SOURCES], { skipCloudSync: true });
});

test('rowToLead, leadToRow, applyCanonicalLeadSourceFields, and display helpers preserve exact lead source and prevent empty/wrong fallback', () => {
  // Bulk import that previously only wrote `leadSource` now hydrates identically via rowToLead
  const hydrated = rowToLead({
    id: 'ld_src_1',
    name: 'Asha Patil',
    phone: '+91 98201 88888',
    created_at: '2026-12-26T04:00:00.000Z',
    data: {
      id: 'ld_src_1',
      name: 'Asha Patil',
      phone: '+91 98201 88888',
      createdAt: '2026-12-26T04:00:00.000Z',
      leadSource: 'YouTube Shorts Ads',
      _cleanSlateVersion: '20261127_v8',
    },
  });
  assert.equal(hydrated.source, 'YouTube Shorts Ads');
  assert.equal(hydrated.leadSource, 'YouTube Shorts Ads');

  // Empty source on manual/non-meta lead does NOT falsely become 'Facebook'
  const nonMetaNoSrc = rowToLead({
    id: 'ld_src_2',
    name: 'Suresh More',
    phone: '+91 98201 77777',
    created_at: '2026-12-26T04:00:00.000Z',
    data: {
      id: 'ld_src_2',
      name: 'Suresh More',
      createdAt: '2026-12-26T04:00:00.000Z',
      _cleanSlateVersion: '20261127_v8',
    },
  });
  assert.equal(nonMetaNoSrc.source, 'Direct');
  assert.equal(formatLeadSourceDisplay(nonMetaNoSrc.source, nonMetaNoSrc), 'Direct');
  assert.equal(formatLeadSourceDisplay('Meta Ads'), 'Meta Ads');

  // Save/update canonicalizes both source & leadSource in Supabase row payload
  const canonical = applyCanonicalLeadSourceFields(
    { id: 'ld_src_3', name: 'Kiran Rao', createdDate: '2026-12-26', createdAt: '2026-12-26T04:00:00.000Z' },
    'Channel Partner'
  );
  assert.equal(canonical.source, 'Channel Partner');
  assert.equal(canonical.leadSource, 'Channel Partner');

  const row = leadToRow(canonical as any);
  assert.equal(row.source, 'Channel Partner');
  assert.equal(row.data.source, 'Channel Partner');
  assert.equal(row.data.leadSource, 'Channel Partner');

  assert.equal(normalizeLeadSourceValue('   undefined  ', { fallback: 'Walk-in' }), 'Walk-in');
  assert.deepEqual(deduplicateLeadSources(['Referral', 'referral', '  Walk-in ', '']), ['Referral', 'Walk-in']);
});

test('Lead Source filters & Report source matchers handle standard channels, aliases, leadSource-only records, and custom sources', () => {
  const leads = [
    { id: '1', source: 'YouTube Ads 2026' },
    { id: '2', source: '', leadSource: 'Organic Website' },
    { id: '3', source: 'Facebook Leads' },
    { id: '4', source: '99acres', portal: '99acres' },
    { id: '5', source: 'Customer Referral' },
  ];

  assert.equal(matchesLeadSourceFilter(leads[0], 'YouTube Ads 2026'), true);
  assert.equal(matchesLeadSourceFilter(leads[1], 'Website'), true);
  assert.equal(matchesLeadSourceFilter(leads[2], 'Meta Ads'), true);
  assert.equal(matchesLeadSourceFilter(leads[3], '99acres'), true);
  assert.equal(matchesLeadSourceFilter(leads[4], 'Referral'), true);
  assert.equal(matchesLeadSourceFilter(leads[0], 'Walk-in'), false);

  assert.equal(matchesReportSource(getEffectiveLeadSource(leads[1]), 'Website'), true);
  assert.equal(matchesReportSource(getEffectiveLeadSource(leads[0]), 'YouTube Ads 2026'), true);
  assert.equal(matchesReportSource(getEffectiveLeadSource(leads[4]), 'Referral'), true);

  // Verify Edit Lead modal & server routes expose Lead Source editing and persistence
  const rootDir = path.resolve(process.cwd());
  const leadsViewSrc = fs.readFileSync(path.join(rootDir, 'src/components/LeadsView.tsx'), 'utf8');
  assert.match(leadsViewSrc, /value=\{getEffectiveLeadSource\(editLeadForm,/);
  assert.match(leadsViewSrc, /Source:\s*\$\{origSrc\}\s*➔\s*\$\{nextSrc\}/);

  const serverSrc = fs.readFileSync(path.join(rootDir, 'server.ts'), 'utf8');
  assert.match(serverSrc, /app\.get\('\/api\/lead-sources'/);
  assert.match(serverSrc, /app\.post\('\/api\/lead-sources'/);
});
