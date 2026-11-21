import test from 'node:test';
import assert from 'node:assert/strict';
import {
  runMetaLeadBackfillJob,
  fetchFormLeadsWithDateBounds,
  getStoredBackfillRuns,
  saveBackfillRun,
  clearStoredBackfillRuns,
  BackfillSyncRun
} from '../src/services/metaLeadBackfillService';

test('fetchFormLeadsWithDateBounds queries /{form_id}/leads with since & until parameters', async () => {
  const originalFetch = globalThis.fetch;
  let requestedUrl = '';

  globalThis.fetch = async (url: any) => {
    requestedUrl = String(url);
    return new Response(JSON.stringify({
      data: [
        {
          id: 'leadgen_1001',
          created_time: '2026-09-26T12:00:00Z',
          campaign_name: 'Decent Skyrise',
          field_data: [
            { name: 'full_name', values: ['Test Lead 1'] },
            { name: 'phone_number', values: ['+919820011223'] }
          ]
        }
      ],
      paging: {}
    }), { status: 200, headers: { 'Content-Type': 'application/json' } });
  };

  try {
    const sinceSec = 1788220800; // 2026-09-01
    const untilSec = 1791993600;
    const { leads, errors } = await fetchFormLeadsWithDateBounds('mock_form_1', sinceSec, untilSec, 'mock_token', 2);

    assert.equal(errors.length, 0);
    assert.equal(leads.length, 1);
    assert.equal(leads[0].id, 'leadgen_1001');
    assert.ok(requestedUrl.includes('/v26.0/mock_form_1/leads'));
    assert.ok(requestedUrl.includes(`since=${sinceSec}`));
    assert.ok(requestedUrl.includes(`until=${untilSec}`));
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('runMetaLeadBackfillJob runs for 1 Sep to today, inserts unique leadgen_id, and re-run is strictly idempotent (0 duplicates)', async () => {
  const originalFetch = globalThis.fetch;

  // Mock Graph API responses for /me/accounts, /{page_id}/leadgen_forms, and /{form_id}/leads
  globalThis.fetch = async (url: any) => {
    const urlStr = String(url);
    if (urlStr.includes('/me/accounts')) {
      return new Response(JSON.stringify({
        data: [{ id: '113459704990648', name: 'Growmore Realty', access_token: 'page_token_123' }]
      }), { status: 200, headers: { 'Content-Type': 'application/json' } });
    }
    if (urlStr.includes('/leadgen_forms')) {
      return new Response(JSON.stringify({
        data: [
          { id: 'form_decent_skyrise', name: 'Decent Skyrise Lead Form', status: 'ACTIVE', leads_count: 50 },
          { id: 'form_fair_township', name: 'Fair Towanship (Updated) Lead Form', status: 'ACTIVE', leads_count: 20 }
        ]
      }), { status: 200, headers: { 'Content-Type': 'application/json' } });
    }
    if (urlStr.includes('/leads')) {
      return new Response(JSON.stringify({
        data: [
          {
            id: '2948172049182991',
            created_time: '2026-09-27T14:30:00+0530',
            campaign_name: 'Decent Skyrise',
            field_data: [
              { name: 'full_name', values: ['Unique Backfill Client A'] },
              { name: 'phone_number', values: ['+91 98205 99881'] },
              { name: 'email', values: ['clientA@backfill.com'] },
              { name: 'city', values: ['Palghar'] }
            ]
          }
        ],
        paging: {}
      }), { status: 200, headers: { 'Content-Type': 'application/json' } });
    }
    return new Response(JSON.stringify({ data: [] }), { status: 200 });
  };

  try {
    clearStoredBackfillRuns();

    // 1st Run: Should fetch and insert leads
    const run1 = await runMetaLeadBackfillJob({
      sinceDate: '2026-09-01',
      untilDate: '2026-10-14',
      accessToken: 'test_token',
      autoRouteLeads: true,
      syncFirebase: false
    });

    assert.ok(run1.runId.startsWith('backfill_run_'));
    assert.equal(run1.sinceDate, '2026-09-01');
    assert.equal(run1.untilDate, '2026-10-14');
    assert.ok(run1.totalLeadsInserted > 0, 'First run should insert new leads');
    assert.ok(run1.formLogs.length > 0, 'Should log details for every form');
    assert.ok(run1.status === 'SUCCESS');

    // Verify sync run was saved to audit log history
    const storedRunsAfterRun1 = getStoredBackfillRuns();
    assert.equal(storedRunsAfterRun1.length, 1);
    assert.equal(storedRunsAfterRun1[0].runId, run1.runId);

    // 2nd Run (Re-run with same date window):
    // MUST be completely idempotent - 0 new leads inserted, all recognized as duplicates by unique leadgen_id!
    const run2 = await runMetaLeadBackfillJob({
      sinceDate: '2026-09-01',
      untilDate: '2026-10-14',
      accessToken: 'test_token',
      autoRouteLeads: true,
      syncFirebase: false
    });

    assert.equal(run2.totalLeadsInserted, 0, 'Re-run should insert 0 new leads');
    assert.ok(run2.totalDuplicatesSkipped > 0, 'Re-run should skip existing leadgen_ids as duplicates');
    assert.equal(run2.status, 'SUCCESS');

    // Verify second run also logged to audit page history
    const storedRunsAfterRun2 = getStoredBackfillRuns();
    assert.equal(storedRunsAfterRun2.length, 2);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('Backfill audit log tracks form, fetched, inserted, duplicates, and errors per form', () => {
  const mockRun: BackfillSyncRun = {
    runId: 'backfill_test_audit_1',
    timestamp: new Date().toISOString(),
    sinceDate: '2026-09-01',
    untilDate: '2026-10-14',
    sinceTimestamp: 1788220800,
    untilTimestamp: 1791993600,
    totalPagesProcessed: 1,
    totalFormsProcessed: 2,
    totalLeadsFetched: 45,
    totalLeadsInserted: 21,
    totalDuplicatesSkipped: 24,
    status: 'SUCCESS',
    durationMs: 1420,
    formLogs: [
      {
        formId: '982718371045395',
        formName: 'Decent Skyrise Lead Form',
        pageId: '113459704990648',
        pageName: 'Growmore Realty',
        fetched: 30,
        inserted: 15,
        duplicates: 15,
        errors: [],
        status: 'SUCCESS'
      },
      {
        formId: '884102941058204',
        formName: 'Fair Towanship (Updated) Lead Form',
        pageId: '113459704990648',
        pageName: 'Growmore Realty',
        fetched: 15,
        inserted: 6,
        duplicates: 9,
        errors: [],
        status: 'SUCCESS'
      }
    ],
    generalErrors: []
  };

  saveBackfillRun(mockRun);
  const runs = getStoredBackfillRuns();
  assert.ok(runs.some(r => r.runId === 'backfill_test_audit_1'));

  const saved = runs.find(r => r.runId === 'backfill_test_audit_1');
  assert.equal(saved?.totalLeadsInserted, 21);
  assert.equal(saved?.totalDuplicatesSkipped, 24);
  assert.equal(saved?.formLogs.length, 2);
  assert.equal(saved?.formLogs[0].formName, 'Decent Skyrise Lead Form');
});
