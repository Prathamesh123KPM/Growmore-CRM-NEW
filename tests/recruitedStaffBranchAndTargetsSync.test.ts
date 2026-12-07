import test from 'node:test';
import assert from 'node:assert/strict';

const mockStorage: Record<string, string> = {};
(globalThis as any).localStorage = {
  getItem: (key: string) => (key in mockStorage ? mockStorage[key] : null),
  setItem: (key: string, val: string) => {
    mockStorage[key] = String(val);
  },
  removeItem: (key: string) => {
    delete mockStorage[key];
  },
  clear: () => {
    Object.keys(mockStorage).forEach(k => delete mockStorage[k]);
  },
};

(globalThis as any).window = {
  localStorage: (globalThis as any).localStorage,
  dispatchEvent: () => true,
  addEventListener: () => {},
  removeEventListener: () => {},
  location: { search: '' },
};

(globalThis as any).CustomEvent = class MockCustomEvent {
  type: string;
  detail: any;
  constructor(type: string, init?: { detail?: any }) {
    this.type = type;
    this.detail = init?.detail;
  }
};

(globalThis as any).Event = class MockEvent {
  type: string;
  constructor(type: string) {
    this.type = type;
  }
};

import { getStoredStaffList, updateStoredStaff, INITIAL_STAFF } from '../src/data';
import {
  getBranchStaff,
  getStoredEmployeeTargets,
  saveStoredEmployeeTargets,
  resolveEmployeeTarget,
} from '../src/services/targetService';
import { getAllowedAssignees } from '../src/auth/permissionService';
import { getLeadBranch, getLeadAssignedStaff } from '../src/leadRouting';
import { Staff, Lead } from '../src/types';

test('Recruited employee persists to assigned branch, syncs bookings/sales targets, and reflects branch-wise across CRM', () => {
  (globalThis as any).localStorage.clear();

  const newRecruit: Staff = {
    id: 'emp_test_palghar_99',
    name: 'Rohan Deshmukh',
    email: 'rohan.deshmukh@growmore.com',
    phone: '+91 98200 11223',
    designation: 'Sales Executive',
    location: 'Palghar',
    branch: 'Palghar',
    role: 'Sales Executive',
    status: 'Active',
    salesAchieved: 0,
    salesTarget: 20000000,
    completedLeads: 0,
    siteVisitsCount: 15,
    targetLeads: 7,
    avatar: 'https://example.com/avatar.png',
  };

  // 1. Save recruited employee via updateStoredStaff
  updateStoredStaff(newRecruit);

  const liveStaff = getStoredStaffList();
  const savedRecruit = liveStaff.find(s => s.id === newRecruit.id);
  assert.ok(savedRecruit, 'Recruited employee should exist in getStoredStaffList()');
  assert.equal(savedRecruit.location, 'Palghar');
  assert.equal(savedRecruit.branch, 'Palghar');
  assert.equal(savedRecruit.salesTarget, 20000000);
  assert.equal(savedRecruit.targetLeads, 7);

  // 2. Sync employee bookings & sales targets
  const now = new Date();
  const monthKey = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
  const targetRecord = {
    staffId: newRecruit.id,
    staffName: newRecruit.name,
    targetMonth: monthKey,
    salesTarget: newRecruit.salesTarget,
    revenueTarget: newRecruit.salesTarget,
    bookingUnitsTarget: newRecruit.targetLeads,
    siteVisitsTarget: 15,
    callsTargetPerDay: 40,
    cashCollectionsTarget: Math.round(newRecruit.salesTarget * 0.3),
  };

  const existingTargets = getStoredEmployeeTargets();
  saveStoredEmployeeTargets({
    ...existingTargets,
    [`${monthKey}_${newRecruit.id}`]: targetRecord,
    [newRecruit.id]: targetRecord,
    [newRecruit.name.toLowerCase()]: targetRecord,
  });

  const resolvedTarget = resolveEmployeeTarget(newRecruit, getStoredEmployeeTargets(), monthKey);
  assert.equal(resolvedTarget.bookingUnitsTarget, 7, 'Bookings target should sync and resolve for the employee');
  assert.equal(resolvedTarget.salesTarget, 20000000, 'Sales target should sync and resolve for the employee');

  // 3. Branch-wise scoping in targetService.getBranchStaff
  const palgharStaff = getBranchStaff('Palghar', liveStaff);
  const boisarStaff = getBranchStaff('Boisar', liveStaff);
  assert.ok(palgharStaff.some(s => s.id === newRecruit.id), 'Recruited Palghar employee should appear in Palghar branch staff');
  assert.ok(!boisarStaff.some(s => s.id === newRecruit.id), 'Recruited Palghar employee should NOT appear in Boisar branch staff');

  // 4. Branch-wise assignee permissions (getAllowedAssignees with default runtime pool & liveStaff)
  const palgharHead = INITIAL_STAFF.find(s => s.id === 'emp_5')!; // Shubham Pandey - Palghar
  const boisarHead = INITIAL_STAFF.find(s => s.id === 'emp_3')!; // Pooja Pandey - Boisar

  const palgharAllowed = getAllowedAssignees(palgharHead);
  const boisarAllowed = getAllowedAssignees(boisarHead);
  assert.ok(palgharAllowed.some(s => s.id === newRecruit.id), 'Palghar Branch Head should see newly recruited Palghar employee');
  assert.ok(!boisarAllowed.some(s => s.id === newRecruit.id), 'Boisar Branch Head should NOT see Palghar employee');

  // 5. Lead routing & branch resolution for newly recruited employee
  const leadAssignedById: Lead = {
    id: 'lead_test_1',
    name: 'Test Customer',
    phone: '+91 99999 88888',
    email: 'cust@example.com',
    status: 'New',
    source: 'Facebook',
    assignedTo: newRecruit.name,
    assignedStaffId: newRecruit.id,
    createdDate: 'Today',
  } as Lead;

  assert.equal(getLeadAssignedStaff(leadAssignedById)?.id, newRecruit.id);
  assert.equal(getLeadBranch(leadAssignedById), 'Palghar');

  // Lead assigned only by name (no assignedStaffId) also resolves to Palghar
  const leadAssignedByName: Lead = {
    ...leadAssignedById,
    id: 'lead_test_2',
    assignedStaffId: undefined,
  };
  assert.equal(getLeadBranch(leadAssignedByName), 'Palghar');

  // 6. Period-specific targets saved on EmployeeTargetsPage preserve explicit values across periods
  const nextMonthKey = '2027-01';
  const currentTargetsMap = getStoredEmployeeTargets();
  const nextMonthRecord = {
    staffId: newRecruit.id,
    staffName: newRecruit.name,
    targetMonth: nextMonthKey,
    salesTarget: 30000000,
    revenueTarget: 30000000,
    bookingUnitsTarget: 10,
    siteVisitsTarget: 25,
    callsTargetPerDay: 50,
    cashCollectionsTarget: 9000000,
  };
  saveStoredEmployeeTargets({
    ...currentTargetsMap,
    [`${nextMonthKey}_${newRecruit.id}`]: nextMonthRecord,
    [`${nextMonthKey}_${newRecruit.name.toLowerCase()}`]: nextMonthRecord,
  });

  // Current month retains its original 2 Cr / 7 units while next month resolves 3 Cr / 10 units
  assert.equal(resolveEmployeeTarget(newRecruit, getStoredEmployeeTargets(), monthKey).salesTarget, 20000000);
  assert.equal(resolveEmployeeTarget(newRecruit, getStoredEmployeeTargets(), monthKey).bookingUnitsTarget, 7);
  assert.equal(resolveEmployeeTarget(newRecruit, getStoredEmployeeTargets(), nextMonthKey).salesTarget, 30000000);
  assert.equal(resolveEmployeeTarget(newRecruit, getStoredEmployeeTargets(), nextMonthKey).bookingUnitsTarget, 10);

  // Exit cleanly without waiting on background Firestore reconnect timers in offline test env
  setTimeout(() => process.exit(0), 100);
});
