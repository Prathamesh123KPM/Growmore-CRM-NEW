import test from 'node:test';
import assert from 'node:assert/strict';

(globalThis as any).__DISABLE_CLOUD_SYNC__ = true;

import {
  DEFAULT_LEAD_SOURCES,
  addLeadSourceOption,
  deleteLeadSourceOption,
  fetchLeadSourcesFromServer,
  getAllLeadSourceOptions,
  getStoredLeadSources,
  persistLeadSourcesToCloudAndServer,
  renameLeadSourceInLeadsCollection,
  renameLeadSourceOption,
  resetLeadSourcesCacheForTests,
  saveStoredLeadSources,
  subscribeToLeadSources,
} from '../src/services/leadSourcesService';
import {
  DEFAULT_UNQUALIFIED_REASONS,
  getStoredUnqualifiedReasons,
  renameUnqualifiedReasonInLeadsCollection,
  resetUnqualifiedReasonsCacheForTests,
  saveStoredUnqualifiedReasons,
} from '../src/services/unqualifiedReasonsService';
import {
  DEFAULT_LOST_REASONS,
  getStoredLostReasons,
  renameLostReasonInLeadsCollection,
  resetLostReasonsCacheForTests,
  saveStoredLostReasons,
  sanitizeCustomFieldsList,
} from '../src/services/settingsStorageService';
import {
  renamePipelineStageInLeadsCollection,
  sanitizePipelineStagesList,
} from '../src/services/pipelineStagesService';
import { normalizeReportSource } from '../src/pages/reports/ReportsPages';

function createMockWindow(hostname = 'crm.growmorehousing.com') {
  const store = new Map<string, string>();
  const target = new EventTarget();
  const win: any = {
    location: { hostname, origin: `https://${hostname}` },
    localStorage: {
      getItem: (k: string) => (store.has(k) ? store.get(k)! : null),
      setItem: (k: string, v: string) => store.set(k, String(v)),
      removeItem: (k: string) => store.delete(k),
      clear: () => store.clear(),
    },
    addEventListener: target.addEventListener.bind(target),
    removeEventListener: target.removeEventListener.bind(target),
    dispatchEvent: target.dispatchEvent.bind(target),
    CustomEvent: class CustomEventPolyfill extends Event {
      detail: any;
      constructor(type: string, init?: { detail?: any }) {
        super(type);
        this.detail = init?.detail;
      }
    },
  };
  (globalThis as any).window = win;
  (globalThis as any).localStorage = win.localStorage;
  return win;
}

test('Lead Source spelling and capitalization edits persist without resurrecting old Refrance/Referral values', async () => {
  createMockWindow('crm.growmorehousing.com');
  resetLeadSourcesCacheForTests();

  const initialList = ['Meta Ads', 'Google Ads', 'Growmore Website', 'Refrance', 'Walk-in'];
  saveStoredLeadSources(initialList, { skipCloudSync: true });
  assert.deepEqual(getStoredLeadSources(), initialList);

  const observed: string[][] = [];
  const unsub = subscribeToLeadSources((list) => observed.push(list));

  // 1. Rename misspelled "Refrance" -> "Reference"
  const renamed = renameLeadSourceOption(3, 'Reference', getStoredLeadSources());
  assert.equal(renamed.ok, true);
  assert.equal(renamed.oldName, 'Refrance');
  assert.equal(renamed.newName, 'Reference');
  assert.equal(getStoredLeadSources()[3], 'Reference');
  assert.equal(getStoredLeadSources().includes('Refrance'), false);

  // 2. Capitalization-only edit: "Reference" -> "reference" -> "Reference"
  const lowerEdit = renameLeadSourceOption(3, 'reference', getStoredLeadSources());
  assert.equal(lowerEdit.ok, true);
  assert.equal(getStoredLeadSources()[3], 'reference');
  const capEdit = renameLeadSourceOption(3, 'Reference', getStoredLeadSources());
  assert.equal(capEdit.ok, true);
  assert.equal(getStoredLeadSources()[3], 'Reference');
  assert.ok(observed.length >= 3);

  // 3. Add and delete custom source
  const added = addLeadSourceOption('YouTube Partner', getStoredLeadSources());
  assert.equal(added.ok, true);
  assert.equal(added.added, 'YouTube Partner');
  const dupAdd = addLeadSourceOption('youtube partner', getStoredLeadSources());
  assert.equal(dupAdd.ok, false);
  const deleted = deleteLeadSourceOption(added.sources.length - 1, getStoredLeadSources());
  assert.equal(deleted.ok, true);
  assert.equal(getStoredLeadSources().includes('YouTube Partner'), false);

  // 4. Lead report normalization must preserve configured "Reference" instead of rewriting to "Referral"
  assert.equal(normalizeReportSource('Reference'), 'Reference');
  assert.equal(normalizeReportSource('reference'), 'Reference');

  unsub();
});

test('renameLeadSourceInLeadsCollection migrates leads and accepted booking snapshots cleanly', () => {
  const leads: any[] = [
    { id: 'L1', source: 'Refrance', leadSource: 'Refrance', status: 'New Lead' },
    { id: 'L2', source: 'refrance', status: 'Prospect', rawLead: { id: 'L2', source: 'refrance', leadSource: 'refrance' } },
    { id: 'L3', source: 'Meta Ads', leadSource: 'Meta Ads', status: 'Booked' },
  ];

  const { updatedLeads, changedLeads } = renameLeadSourceInLeadsCollection(leads, 'Refrance', 'Reference');
  assert.equal(changedLeads.length, 2);
  assert.equal(updatedLeads[0].source, 'Reference');
  assert.equal(updatedLeads[0].leadSource, 'Reference');
  assert.equal(updatedLeads[1].source, 'Reference');
  assert.equal(updatedLeads[1].rawLead.source, 'Reference');
  assert.equal(updatedLeads[1].rawLead.leadSource, 'Reference');
  assert.equal(updatedLeads[2].source, 'Meta Ads');

  // After migrating leads, getAllLeadSourceOptions must not contain old "Refrance"
  const options = getAllLeadSourceOptions(updatedLeads, ['Meta Ads', 'Reference', 'Walk-in']);
  assert.equal(options.includes('Refrance'), false);
  assert.equal(options.includes('Reference'), true);
});

test('Production origin server sync fetches authoritative sources without merging stale local Refrance', async () => {
  createMockWindow('crm.growmorehousing.com');
  resetLeadSourcesCacheForTests();
  (globalThis as any).__DISABLE_CLOUD_SYNC__ = false;

  const originalFetch = globalThis.fetch;
  const postCalls: any[] = [];
  globalThis.fetch = (async (url: string, init?: any) => {
    if (init?.method === 'POST') {
      postCalls.push({ url, body: JSON.parse(init.body) });
      return new Response(
        JSON.stringify({
          success: true,
          sources: JSON.parse(init.body).sources,
          isAuthoritative: true,
          updatedAt: new Date().toISOString(),
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      );
    }
    return new Response(
      JSON.stringify({
        sources: ['Meta Ads', 'Google Ads', 'Reference', 'Walk-in'],
        isAuthoritative: true,
        updatedAt: new Date(Date.now() + 5000).toISOString(),
      }),
      { status: 200, headers: { 'Content-Type': 'application/json' } }
    );
  }) as any;

  try {
    // Seed stale browser cache containing old typo "Refrance"
    saveStoredLeadSources(['Meta Ads', 'Refrance', 'Walk-in'], { skipCloudSync: true });

    // Server authoritative fetch must cleanly replace stale "Refrance" instead of merging it back
    const synced = await fetchLeadSourcesFromServer();
    assert.deepEqual(synced, ['Meta Ads', 'Google Ads', 'Reference', 'Walk-in']);
    assert.equal(getStoredLeadSources().includes('Refrance'), false);

    // Persisting from production domain crm.growmorehousing.com must POST to /api/lead-sources with renameFrom/renameTo
    const nextList = ['Meta Ads', 'Google Ads', 'Customer Reference', 'Walk-in'];
    const persisted = await persistLeadSourcesToCloudAndServer(nextList, {
      oldName: 'Reference',
      newName: 'Customer Reference',
    });
    assert.equal(postCalls.length, 1);
    assert.equal(postCalls[0].url, '/api/lead-sources');
    assert.equal(postCalls[0].body.renameFrom, 'Reference');
    assert.equal(postCalls[0].body.renameTo, 'Customer Reference');
    assert.deepEqual(persisted, nextList);
  } finally {
    globalThis.fetch = originalFetch;
    (globalThis as any).__DISABLE_CLOUD_SYNC__ = true;
  }
});

test('Similar Settings fields (Unqualified Reasons, Lost Reasons, Pipeline Stages, Custom Fields) preserve edits and propagate to leads', () => {
  createMockWindow('crm.growmorehousing.com');
  resetUnqualifiedReasonsCacheForTests();
  resetLostReasonsCacheForTests();

  // 1. Unqualified Reasons
  saveStoredUnqualifiedReasons(['Budget does not match', 'Wrong Contact Number'], { skipCloudSync: true });
  assert.deepEqual(getStoredUnqualifiedReasons(), ['Budget does not match', 'Wrong Contact Number']);
  const unqRes = renameUnqualifiedReasonInLeadsCollection(
    [
      { id: 'U1', unqualifiedReason: 'wrong contact number', status: 'Unqualified' },
      { id: 'U2', unqualifiedReason: 'Budget does not match', status: 'Unqualified' },
    ],
    'wrong contact number',
    'Wrong Contact Number'
  );
  assert.equal(unqRes.changedLeads.length, 1);
  assert.equal(unqRes.updatedLeads[0].unqualifiedReason, 'Wrong Contact Number');
  assert.ok(DEFAULT_UNQUALIFIED_REASONS.length > 0);

  // 2. Lost Reasons
  saveStoredLostReasons(['Budget Issue', 'Bought With Competitor'], { skipCloudSync: true });
  assert.deepEqual(getStoredLostReasons(), ['Budget Issue', 'Bought With Competitor']);
  const lostRes = renameLostReasonInLeadsCollection(
    [{ id: 'L1', lostReason: 'budget issue', status: 'Lost' }],
    'budget issue',
    'Budget Issue'
  );
  assert.equal(lostRes.changedLeads.length, 1);
  assert.equal(lostRes.updatedLeads[0].lostReason, 'Budget Issue');
  assert.ok(DEFAULT_LOST_REASONS.length > 0);

  // 3. Pipeline Stages
  const sanitizedStages = sanitizePipelineStagesList([
    { id: 'ps1', name: 'New lead', color: '#6366f1', position: 1, rotting: 3 },
    { id: 'ps2', name: 'Site Visit Scheduled', color: '#f97316', position: 2, rotting: 3 },
  ]);
  assert.equal(sanitizedStages[0].name, 'New lead');
  const stageRes = renamePipelineStageInLeadsCollection(
    [{ id: 'S1', status: 'Visit Scheduled', stage: 'Visit Scheduled' }],
    'Visit Scheduled',
    'Site Visit Scheduled'
  );
  assert.equal(stageRes.changedLeads.length, 1);
  assert.equal(stageRes.updatedLeads[0].status, 'Site Visit Scheduled');
  assert.equal(stageRes.updatedLeads[0].stage, 'Site Visit Scheduled');

  // 4. Custom Fields
  const sanitizedFields = sanitizeCustomFieldsList([
    { id: 'cf1', label: 'Reference Contact', key: 'reference_contact', entity: 'Lead', type: 'text', required: false, active: true },
  ]);
  assert.equal(sanitizedFields.length, 1);
  assert.equal(sanitizedFields[0].label, 'Reference Contact');
  assert.ok(DEFAULT_LEAD_SOURCES.length > 0);
});
