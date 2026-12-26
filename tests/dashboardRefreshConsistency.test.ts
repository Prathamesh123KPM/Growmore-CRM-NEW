import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { applyCloudLeadChanges, pickNewerLeadRecord } from '../src/services/cloudLeadState';
import { getSharedCrmMetrics } from '../src/services/crmMetricsService';
import { computeDashboardScheduleSummary } from '../src/utils/dashboardScheduleSummaryUtils';
import { Lead } from '../src/types';

const rootDir = path.resolve(process.cwd());

function makeLead(overrides: Partial<Lead> & Record<string, any>): Lead {
  return {
    id: overrides.id || 'ld_1',
    name: overrides.name || 'Test Client',
    phone: overrides.phone || '+91 98200 11111',
    email: 'client@example.com',
    projectInterested: 'Growmore Park',
    city: 'Palghar',
    source: 'Meta',
    stage: overrides.stage || 'New Lead',
    status: overrides.status || 'New Lead',
    assignedTo: overrides.assignedTo || 'Nitu Rajbhar',
    assignedStaffId: overrides.assignedStaffId || 'emp_9',
    createdDate: overrides.createdDate || '2026-12-26T04:00:00.000Z',
    createdAt: overrides.createdAt || '2026-12-26T04:00:00.000Z',
    updatedAt: overrides.updatedAt || '2026-12-26T04:00:00.000Z',
    ...overrides,
  } as Lead;
}

test('pickNewerLeadRecord and applyCloudLeadChanges keep newer database record regardless of snapshot arrival order', () => {
  const newerSupabaseLead = makeLead({
    id: 'ld_race_1',
    status: 'Prospect',
    stage: 'Prospect',
    updatedAt: '2026-12-26T05:00:00.000Z',
    nextFollowUpDate: '2026-12-27T10:00:00.000Z',
  });

  const olderFirestoreStaleLead = makeLead({
    id: 'ld_race_1',
    status: 'New Lead',
    stage: 'New Lead',
    updatedAt: '2026-12-25T10:00:00.000Z',
  });

  // Stale Firestore snapshot arriving AFTER newer Supabase snapshot must NOT overwrite it
  const kept = pickNewerLeadRecord(newerSupabaseLead, olderFirestoreStaleLead);
  assert.equal(kept.status, 'Prospect');
  assert.equal(kept.updatedAt, '2026-12-26T05:00:00.000Z');

  const appliedAfterStale = applyCloudLeadChanges(
    [newerSupabaseLead],
    [{ type: 'modified', id: 'ld_race_1', lead: olderFirestoreStaleLead }]
  );
  assert.equal(appliedAfterStale.length, 1);
  assert.equal(appliedAfterStale[0].status, 'Prospect');

  // Reverse arrival order: older arrives first, newer arrives second -> newer still wins!
  const appliedNewerSecond = applyCloudLeadChanges(
    [olderFirestoreStaleLead],
    [{ type: 'modified', id: 'ld_race_1', lead: newerSupabaseLead }]
  );
  assert.equal(appliedNewerSecond.length, 1);
  assert.equal(appliedNewerSecond[0].status, 'Prospect');
});

test('Dashboard metrics and schedule summary stay identical across repeated refreshes and lead order permutations', () => {
  const fixedNow = new Date('2026-12-26T05:00:00.000Z');
  const dataset: Lead[] = [
    makeLead({ id: 'l1', status: 'New Lead', createdAt: '2026-12-26T02:00:00.000Z', createdDate: '2026-12-26T02:00:00.000Z' }),
    makeLead({ id: 'l2', status: 'Prospect', stage: 'Prospect', nextFollowUpDate: '2026-12-26T11:00:00.000Z', followUpScheduledAt: '2026-12-26T11:00:00.000Z' }),
    makeLead({ id: 'l3', status: 'Visit Scheduled', stage: 'Visit Scheduled', siteVisitScheduledAt: '2026-12-26T12:00:00.000Z' }),
    makeLead({ id: 'l4', status: 'Booked', stage: 'Booked', bookingApprovalStatus: 'Approved', bookingAgreementValue: '5500000', bookingApprovedAt: '2026-12-26T03:00:00.000Z' }),
    makeLead({ id: 'l5', status: 'Ringing', stage: 'Ringing', createdAt: '2026-12-20T02:00:00.000Z', createdDate: '2026-12-20T02:00:00.000Z' }),
  ];

  const reversedDataset = [...dataset].reverse();
  const nituUser = { id: 'emp_9', name: 'Nitu Rajbhar', role: 'Telecaller', location: 'Palghar', status: 'Active' } as any;

  const metricsA = getSharedCrmMetrics(dataset, { branch: 'Palghar', now: fixedNow });
  const metricsB = getSharedCrmMetrics(reversedDataset, { branch: 'Palghar', now: fixedNow });
  assert.equal(metricsA.scopedLeadsCount, metricsB.scopedLeadsCount);
  assert.equal(metricsA.totalLeads.count, metricsB.totalLeads.count);
  assert.equal(metricsA.newEnquiries.count, metricsB.newEnquiries.count);
  assert.equal(metricsA.noFutureActivity.count, metricsB.noFutureActivity.count);
  assert.equal(metricsA.todayFollowups.count, metricsB.todayFollowups.count);
  assert.equal(metricsA.upcomingFollowups.count, metricsB.upcomingFollowups.count);
  assert.equal(metricsA.overdueFollowups.count, metricsB.overdueFollowups.count);
  assert.equal(metricsA.convertedLeads.count, metricsB.convertedLeads.count);
  assert.equal(metricsA.bookingsWon.salesValue, metricsB.bookingsWon.salesValue);
  assert.equal(metricsA.bookingsWon.pendingApprovalsCount, metricsB.bookingsWon.pendingApprovalsCount);
  assert.equal(metricsA.siteVisits.conductedCount, metricsB.siteVisits.conductedCount);
  assert.equal(metricsA.siteVisits.scheduledCount, metricsB.siteVisits.scheduledCount);
  assert.equal(metricsA.duplicates.conflictCasesCount, metricsB.duplicates.conflictCasesCount);
  assert.deepEqual(metricsA.statusWise, metricsB.statusWise);

  const schedA = computeDashboardScheduleSummary(dataset, {
    currentUser: nituUser,
    isAdmin: false,
    branch: 'Palghar',
    dateFilter: 'All Time',
    now: fixedNow,
  });
  const schedB = computeDashboardScheduleSummary(reversedDataset, {
    currentUser: nituUser,
    isAdmin: false,
    branch: 'Palghar',
    dateFilter: 'All Time',
    now: fixedNow,
  });
  assert.equal(schedA.siteVisitScheduleCount, schedB.siteVisitScheduleCount);
  assert.equal(schedA.followUpCount, schedB.followUpCount);
});

test('cloudLeadStore guards against truncated Delta Sync, Firestore initial overwrite, and 4k pagination cap', () => {
  const storeSrc = fs.readFileSync(path.join(rootDir, 'src/services/cloudLeadStore.ts'), 'utf8');
  const supabaseSrc = fs.readFileSync(path.join(rootDir, 'src/supabase.ts'), 'utf8');

  // Deterministic tie-breaker ordering and dynamic pagination loop (no hardcoded [1, 2, 3] 4k limit)
  assert.match(storeSrc, /\.order\('id',\s*\{\s*ascending:\s*true\s*\}\)/);
  assert.doesNotMatch(storeSrc, /const nextBatches = \[1,\s*2,\s*3\]/);

  // IndexedDB completeness verified before trusting Delta Sync and awaited before setLastServerSync
  assert.match(storeSrc, /isIdbCacheComplete/);
  assert.match(storeSrc, /await saveLeadsToIdb\(allLeads\)/);

  // Initial Firestore snapshot skipped when Supabase primary sync is active
  assert.match(storeSrc, /if \(wasFirst && !isSupabaseQuotaBlocked\(\) && \(hasAuthoritativeSupabaseSync \|\| activeSyncPromise !== null\)\)/);

  // Transient network blips do not block Supabase for 15 minutes
  const catchMatch = supabaseSrc.match(/\} catch \(err\) \{[\s\S]*?\}/);
  assert.ok(catchMatch);
  assert.doesNotMatch(catchMatch[0], /markSupabaseQuotaBlocked\(\)/);

  // Truncated localStorage boot slice must never emit status: 'synced' or erase idbComplete metadata
  assert.doesNotMatch(storeSrc, /emit\(\{\s*\.\.\.existing,\s*status:\s*existing\.leads\.length > 0 \? 'synced' : 'connecting'\s*\}\)/);
  assert.match(storeSrc, /isTruncatedBootSlice/);
  assert.match(storeSrc, /isAuthoritative:\s*false/);
  const deltaLines = storeSrc.slice(storeSrc.indexOf('Fast Delta Sync ONLY'));
  assert.match(deltaLines, /isExcludedPreCutoffLead\(l\)/);

  const storageSrc = fs.readFileSync(path.join(rootDir, 'src/utils/crmStorage.ts'), 'utf8');
  assert.match(storageSrc, /if \(!prevMeta\?\.idbComplete\)/);

  const appSrc = fs.readFileSync(path.join(rootDir, 'src/App.tsx'), 'utf8');
  assert.match(appSrc, /state\.status === 'synced' && state\.isAuthoritative !== false/);

  const dashSrc = fs.readFileSync(path.join(rootDir, 'src/pages/dashboard/DashboardPages.tsx'), 'utf8');
  const dashCodeOnly = dashSrc.replace(/\/\/.*$/gm, '');
  assert.doesNotMatch(dashCodeOnly, /getCombinedSiteVisits\(\)/);
  assert.match(dashCodeOnly, /getCombinedSiteVisits\(undefined,\s*effectiveLeads\)/);
});
