import test from 'node:test';
import assert from 'node:assert/strict';
import { applyCloudLeadChanges, publishCloudLeadState, getCloudLeads } from '../src/services/cloudLeadState';
import { scopeLeadsByRoleAndBranch, getSharedCrmMetrics } from '../src/services/crmMetricsService';
import { getCombinedBookings } from '../src/pages/bookings/BookingsPages';
import { getCombinedSiteVisits } from '../src/services/siteVisitsService';
import type { Lead } from '../src/types';
const lead = (id: string, extra = {}) => ({ id, name: id, status: 'New Lead', createdAt: '2026-10-01T00:00:00Z', ...extra }) as Lead;

test('complete initial cloud snapshot replaces stale caches and is not capped at 50/500/1000', () => {
  const incoming = Array.from({ length: 3104 }, (_, index) => ({ type: 'added' as const, id: `cloud_${index}`, lead: lead(`cloud_${index}`) }));
  const result = applyCloudLeadChanges([lead('stale_local_only')], incoming, true);
  assert.equal(result.length, 3104);
  assert.ok(!result.some(record => record.id === 'stale_local_only'));
  assert.equal(new Set(result.map(record => record.id)).size, 3104);
});

test('updates, deletions and reconnection replacement converge in independent device states', () => {
  let desktop = applyCloudLeadChanges([], [{ type: 'added', id: 'a', lead: lead('a') }, { type: 'added', id: 'b', lead: lead('b') }], true);
  let mobile = [...desktop];
  const delta = [{ type: 'modified' as const, id: 'a', lead: lead('a', { status: 'Prospect', notes: 'shared note', assignedStaffId: 'emp_new' }) }, { type: 'removed' as const, id: 'b' }];
  desktop = applyCloudLeadChanges(desktop, delta);
  mobile = applyCloudLeadChanges(mobile, delta);
  assert.deepEqual(mobile, desktop);
  assert.equal(mobile.length, 1);
  assert.equal(mobile[0].notes, 'shared note');
  // More than 50 changes while mobile is disconnected are recovered by the
  // authoritative collection snapshot, not a bounded recent-updates collection.
  const full = Array.from({ length: 120 }, (_, index) => ({ type: 'added' as const, id: `new_${index}`, lead: lead(`new_${index}`) }));
  assert.deepEqual(applyCloudLeadChanges(mobile, full, true), applyCloudLeadChanges(desktop, full, true));
});

test('transfer changes both assignee scopes and produces identical scoped dashboard counts', () => {
  const employeeA = { id: 'test_a', name: 'Employee A', role: 'Telecaller', location: 'Boisar' };
  const employeeB = { id: 'test_b', name: 'Employee B', role: 'Telecaller', location: 'Boisar' };
  const before = [lead('transfer', { assignedStaffId: employeeA.id, assignedTo: employeeA.name, branch: 'Boisar' })];
  const after = applyCloudLeadChanges(before, [{ type: 'modified', id: 'transfer', lead: { ...before[0], assignedStaffId: employeeB.id, assignedTo: employeeB.name } }]);
  assert.equal(scopeLeadsByRoleAndBranch(after, { currentUser: employeeA }).length, 0);
  assert.equal(scopeLeadsByRoleAndBranch(after, { currentUser: employeeB }).length, 1);
  const options = { currentUser: employeeB, now: new Date('2026-10-31T10:00:00Z') };
  const desktopMetrics = getSharedCrmMetrics(after, options);
  const mobileMetrics = getSharedCrmMetrics(structuredClone(after), options);
  assert.deepEqual(mobileMetrics, desktopMetrics);
});

test('empty cloud data stays empty even when browser caches contain old leads/bookings/visits', () => {
  const previousStorage = (globalThis as any).localStorage;
  (globalThis as any).localStorage = { getItem: () => JSON.stringify([{ id: 'stale', status: 'Booked', name: 'stale' }]) };
  try {
    publishCloudLeadState({ leads: [], status: 'synced' });
    assert.deepEqual(getCloudLeads(), []);
    assert.deepEqual(applyCloudLeadChanges([lead('deleted')], [], true), []);
    assert.deepEqual(getCombinedBookings([]), []);
    assert.deepEqual(getCombinedSiteVisits(undefined, []), []);
  } finally { (globalThis as any).localStorage = previousStorage; }
});

test('unchanged cloud records retain object identity through a targeted change', () => {
  const previous = [lead('a'), lead('b')];
  const next = applyCloudLeadChanges(previous, [{ type: 'modified', id: 'a', lead: lead('a', { status: 'Contacted' }) }]);
  assert.equal(next[1], previous[1]);
  assert.notEqual(next[0], previous[0]);
});

test('shared dashboard metrics ignore stale browser-only completion/booking overlays', () => {
  const oldWindow = (globalThis as any).window;
  const oldStorage = (globalThis as any).localStorage;
  const records = [lead('overdue', { nextFollowUpDate: '2026-01-01', status: 'Prospect' })];
  const options = { currentUser: { id: 'emp_1', role: 'Super Admin', name: 'Sandeep Sharma' }, now: new Date('2026-10-31T10:00:00Z') };
  const expected = getSharedCrmMetrics(records, options);
  (globalThis as any).window = {};
  (globalThis as any).localStorage = { getItem: (key: string) => key.includes('followup')
    ? JSON.stringify({ overdue: { status: 'Completed', resolved: true } })
    : JSON.stringify([{ id: 'local_only_booking', status: 'Confirmed', bookingApprovalStatus: 'Approved' }]) };
  try { assert.deepEqual(getSharedCrmMetrics(records, options), expected); }
  finally { (globalThis as any).window = oldWindow; (globalThis as any).localStorage = oldStorage; }
});

test('merged secondary records leave active views without requiring hard deletion', () => {
  const records = [lead('master'), lead('secondary', { notes: 'historical notes' })];
  const next = applyCloudLeadChanges(records, [{ type: 'modified', id: 'secondary', lead: { ...records[1], _mergedIntoLeadId: 'master' } as Lead }]);
  assert.deepEqual(next.map(record => record.id), ['master']);
  assert.equal(records[1].notes, 'historical notes');
});
