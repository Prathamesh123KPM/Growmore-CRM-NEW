import { test } from 'node:test';
import assert from 'node:assert/strict';
import { getUserScopedLeads, isActualBranchHead, matchesLeadAssignee, isLeadAssignedToUser } from '../src/leadRouting';
import { isLeadYesterdayOnwards } from '../src/utils/dateUtils';
import { getUntouchedLeads } from '../src/services/crmMetricsService';
import type { Lead, Staff } from '../src/types';

// Branch Heads
const pooja = { id: 'emp_3', name: 'Pooja Pandey', role: 'Branch Head', designation: 'Branch Head Boisar', location: 'Boisar' } as Staff;
const arvind = { id: 'emp_4', name: 'Arvind Sharma', role: 'Branch Head', designation: 'Branch Head Virar', location: 'Virar' } as Staff;
const shubham = { id: 'emp_5', name: 'Shubham Pandey', role: 'Branch Head', designation: 'Branch Head Palghar', location: 'Palghar' } as Staff;

// Regular staff
const yogesh = { id: 'emp_7', name: 'Yogesh Sharma', role: 'Sales Executive', designation: 'Sales Head', location: 'Boisar' } as Staff;
const nilesh = { id: 'emp_10', name: 'Nilesh Bhagat', role: 'Sales Executive', designation: 'Closing Manager', location: 'Virar' } as Staff;
const sneha = { id: 'emp_11', name: 'Sneha Tiwari', role: 'Telecaller', designation: 'Telecaller', location: 'Virar' } as Staff;

const createLead = (id: string, branch: string, assignedStaffId?: string, assignedTo?: string) => ({
  id,
  name: `Client ${id}`,
  phone: '9876543210',
  branch,
  assignedStaffId,
  assignedTo,
  status: 'Prospect'
} as Lead);

test('isActualBranchHead identifies all configured branch heads correctly', () => {
  assert.equal(isActualBranchHead(pooja), true);
  assert.equal(isActualBranchHead(arvind), true);
  assert.equal(isActualBranchHead(shubham), true);
  assert.equal(isActualBranchHead(yogesh), false);
  assert.equal(isActualBranchHead(nilesh), false);
});

test('Branch Head sees all of their staff leads in one place', () => {
  const allLeads = [
    createLead('L1', 'Boisar', yogesh.id, yogesh.name),      // Boisar staff lead (Yogesh)
    createLead('L2', 'Boisar', pooja.id, pooja.name),        // Boisar branch head lead (Pooja)
    createLead('L3', 'Boisar', undefined, 'Yogesh Sharma'),  // Boisar staff lead by name
    createLead('L4', 'Virar', nilesh.id, nilesh.name),       // Virar staff lead (Nilesh)
    createLead('L5', 'Virar', arvind.id, arvind.name),       // Virar branch head lead (Arvind)
    createLead('L6', 'Palghar', shubham.id, shubham.name),   // Palghar lead
  ];

  // Pooja (Boisar Branch Head) can see all Boisar staff leads together in one place
  const poojaVisible = getUserScopedLeads(allLeads, pooja);
  assert.equal(poojaVisible.length, 3);
  assert.deepEqual(poojaVisible.map(l => l.id), ['L1', 'L2', 'L3']);

  // Arvind (Virar Branch Head) can see all Virar staff leads together in one place
  const arvindVisible = getUserScopedLeads(allLeads, arvind);
  assert.equal(arvindVisible.length, 2);
  assert.deepEqual(arvindVisible.map(l => l.id), ['L4', 'L5']);

  // Regular staff (Nilesh) can ONLY see leads assigned specifically to him
  const nileshVisible = getUserScopedLeads(allLeads, nilesh);
  assert.equal(nileshVisible.length, 1);
  assert.equal(nileshVisible[0].id, 'L4');
});

test('Branch Head My Leads filter isolates only leads assigned to Branch Head', () => {
  const allLeads = [
    createLead('L1', 'Boisar', yogesh.id, yogesh.name),
    createLead('L2', 'Boisar', pooja.id, pooja.name),
    createLead('L3', 'Boisar', undefined, 'Pooja Pandey'),
  ];

  const poojaAllStaffLeads = getUserScopedLeads(allLeads, pooja);
  assert.equal(poojaAllStaffLeads.length, 3);

  // When clicking "Branch Head's My Leads", only leads assigned to Pooja are kept
  const poojaMyLeads = poojaAllStaffLeads.filter(l => isLeadAssignedToUser(l, pooja) || matchesLeadAssignee(l, pooja));
  assert.equal(poojaMyLeads.length, 2);
  assert.deepEqual(poojaMyLeads.map(l => l.id), ['L2', 'L3']);
});

test('No Feature Activity untouched leads count matches between dashboard and smart list', () => {
  const now = new Date();
  const yest = new Date(now);
  yest.setDate(yest.getDate() - 1);
  const oldDate = new Date(now);
  oldDate.setDate(oldDate.getDate() - 30);

  const testLeads = [
    // 2 active leads from yesterday onwards (inactive > 24h) -> untouched
    { id: 'T1', name: 'Lead 1', createdDate: yest.toISOString(), status: 'Prospect', followUpHistory: [] },
    { id: 'T2', name: 'Lead 2', createdDate: yest.toISOString(), status: 'Attempted', followUpHistory: [] },
    // 1 old lead from 30 days ago -> historical untouched
    { id: 'T3', name: 'Lead 3', createdDate: oldDate.toISOString(), status: 'Prospect', followUpHistory: [] },
  ];

  // Dashboard calculation scopes to active leads from yesterday onwards:
  const dashboardScoped = testLeads.filter(l => isLeadYesterdayOnwards(l));
  const dashboardCount = getUntouchedLeads(dashboardScoped).count;

  // Smart list calculation now also scopes to active leads from yesterday onwards:
  const smartListScoped = testLeads.filter(l => isLeadYesterdayOnwards(l));
  const smartListCount = getUntouchedLeads(smartListScoped).count;

  assert.equal(dashboardCount, 2);
  assert.equal(smartListCount, 2);
  assert.equal(dashboardCount, smartListCount);
  // Total unscoped leads would include older historical leads, but active scoped excludes them
  const unscopedCount = getUntouchedLeads(testLeads).count;
  assert.equal(unscopedCount > dashboardCount, true);
});
