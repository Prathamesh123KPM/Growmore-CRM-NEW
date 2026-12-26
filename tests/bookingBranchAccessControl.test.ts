import test from 'node:test';
import assert from 'node:assert/strict';
import {
  canUserAccessBookingRecord,
  canUserViewAllBranchBookings,
  getUserBookingBranch,
  resolveBookingRecordBranchAndOwners,
  scopeBookingRecordsForUser,
  validateBookingBranchQueryAccess,
} from '../src/utils/bookingAccessUtils';
import { canAccessEndpoint, canAccessView } from '../src/auth/permissionService';
import { getUserScopedLeads } from '../src/leadRouting';
import type { Lead, Staff } from '../src/types';

const superAdmin: Staff = {
  id: 'emp_1',
  name: 'Sandeep Sharma',
  email: 'sandeep.sharma@growmore.com',
  role: 'Super Admin',
  designation: 'MD & CEO',
  location: 'Head Office',
  status: 'Active',
};

const accountant: Staff = {
  id: 'emp_accounts',
  name: 'Nandani Jha',
  email: 'accounts@growmore.com',
  role: 'Accountant',
  department: 'Accounts',
  designation: 'Senior Accountant',
  location: 'Head Office',
  status: 'Active',
};

const boisarHead: Staff = {
  id: 'emp_3',
  name: 'Pooja Pandey',
  email: 'pooja.pandey@growmore.com',
  role: 'Branch Head',
  designation: 'Branch Head Boisar',
  location: 'Boisar',
  branch: 'Boisar',
  status: 'Active',
};

const virarHead: Staff = {
  id: 'emp_4',
  name: 'Arvind Sharma',
  email: 'arvind.sharma@growmore.com',
  role: 'Branch Head',
  designation: 'Branch Head Virar',
  location: 'Virar',
  branch: 'Virar',
  status: 'Active',
};

const palgharHead: Staff = {
  id: 'emp_5',
  name: 'Shubham Pandey',
  email: 'shubham.pandey@growmore.com',
  role: 'Branch Head',
  designation: 'Branch Head Palghar',
  location: 'Palghar',
  branch: 'Palghar',
  status: 'Active',
};

const saphaleHead: Staff = {
  id: 'emp_6',
  name: 'Nandani Yadav',
  email: 'nandani.yadav@growmore.com',
  role: 'Branch Head',
  designation: 'Branch Head Saphale',
  location: 'Saphale',
  branch: 'Saphale',
  status: 'Active',
};

const virarExecShashank: Staff = {
  id: 'emp_8',
  name: 'Shashank Tiwari',
  email: 'shashank@growmore.com',
  role: 'Sales Executive',
  designation: 'Senior Sales Manager',
  location: 'Virar',
  branch: 'Virar',
  status: 'Active',
};

const boisarExecYogesh: Staff = {
  id: 'emp_7',
  name: 'Yogesh Sharma',
  email: 'yogesh@growmore.com',
  role: 'Sales Executive',
  designation: 'Sales Head',
  location: 'Boisar',
  branch: 'Boisar',
  status: 'Active',
};

const palgharManager: Staff = {
  id: 'emp_mgr_palghar',
  name: 'Rohan PalgharMgr',
  email: 'rohan.mgr@growmore.com',
  role: 'Sales Manager',
  designation: 'Sales Manager Palghar',
  location: 'Palghar',
  branch: 'Palghar',
  status: 'Active',
};

const telecaller: Staff = {
  id: 'emp_9',
  name: 'Nitu Rajbhar',
  email: 'nitu@growmore.com',
  role: 'Telecaller',
  location: 'Palghar',
  branch: 'Palghar',
  status: 'Active',
};

const readOnlyUser: Staff = {
  id: 'emp_ro',
  name: 'Read Only Viewer',
  email: 'ro@growmore.com',
  role: 'Read-only' as any,
  location: 'Palghar',
  branch: 'Palghar',
  status: 'Active',
};

const staffPool: Staff[] = [
  superAdmin,
  accountant,
  boisarHead,
  virarHead,
  palgharHead,
  saphaleHead,
  virarExecShashank,
  boisarExecYogesh,
  palgharManager,
  telecaller,
  readOnlyUser,
];

function makeBookedLead(overrides: Partial<Lead> & { bookingApprovalRequestedBy?: string }): Lead {
  return {
    id: 'L-0',
    name: 'Test Buyer',
    email: 'buyer@example.com',
    phone: '9800000000',
    city: '',
    source: 'Meta Ads',
    projectInterested: 'General Project',
    propertyType: '2 BHK',
    budget: '4500000',
    assignedStaffId: '',
    assignedTo: '',
    status: 'Booked',
    priority: 'High',
    createdDate: '2026-12-20',
    notes: '',
    visitHistory: [],
    followUpHistory: [],
    bookingValue: '4500000',
    bookingAgreementValue: 4500000,
    bookingApprovalStatus: 'Approved',
    ...overrides,
  };
}

const sampleBookings: Lead[] = [
  makeBookedLead({
    id: 'BK-BOISAR-1',
    name: 'Boisar Buyer (Yogesh)',
    assignedStaffId: 'emp_7',
    assignedTo: 'Yogesh Sharma',
    bookingApprovalRequestedBy: 'Yogesh Sharma',
    projectInterested: 'Casa City Boisar',
  }),
  makeBookedLead({
    id: 'BK-VIRAR-1',
    name: 'Virar Buyer (Shashank)',
    assignedStaffId: 'emp_8',
    assignedTo: 'Shashank Tiwari',
    bookingApprovalRequestedBy: 'Shashank Tiwari',
    projectInterested: 'Shree Super Homez Virar',
  }),
  makeBookedLead({
    id: 'BK-VIRAR-2',
    name: 'Virar Buyer (Nilesh)',
    assignedStaffId: 'emp_10',
    assignedTo: 'Nilesh Bhagat',
    bookingApprovalRequestedBy: 'Nilesh Bhagat',
    projectInterested: 'Joyville Virar',
  }),
  makeBookedLead({
    id: 'BK-PALGHAR-1',
    name: 'Palghar Buyer (Cancelled)',
    assignedStaffId: 'emp_15',
    assignedTo: 'Pinki Sahani',
    status: 'Booking Cancelled' as any,
    bookingApprovalStatus: 'Cancelled',
    projectInterested: 'Green City Palghar',
  }),
  makeBookedLead({
    id: 'BK-SAPHALE-1',
    name: 'Saphale Buyer',
    assignedStaffId: 'emp_6',
    assignedTo: 'Nandani Yadav',
    bookingApprovalRequestedBy: 'Nandani Yadav',
    projectInterested: 'Rajlaxmi Park Saphale',
  }),
];

test('Admin and Accountant retain full visibility across all branches', () => {
  assert.equal(canUserViewAllBranchBookings(superAdmin), true);
  assert.equal(canUserViewAllBranchBookings(accountant), true);

  assert.equal(scopeBookingRecordsForUser(sampleBookings, superAdmin, staffPool).length, 5);
  assert.equal(scopeBookingRecordsForUser(sampleBookings, accountant, staffPool).length, 5);
});

test('Each Branch Head strictly sees only bookings belonging to their own branch', () => {
  assert.equal(getUserBookingBranch(boisarHead, staffPool), 'Boisar');
  assert.equal(getUserBookingBranch(virarHead, staffPool), 'Virar');
  assert.equal(getUserBookingBranch(palgharHead, staffPool), 'Palghar');
  assert.equal(getUserBookingBranch(saphaleHead, staffPool), 'Saphale');

  const boisarVisible = scopeBookingRecordsForUser(sampleBookings, boisarHead, staffPool);
  assert.deepEqual(boisarVisible.map(b => b.id), ['BK-BOISAR-1']);

  const virarVisible = scopeBookingRecordsForUser(sampleBookings, virarHead, staffPool);
  assert.deepEqual(virarVisible.map(b => b.id), ['BK-VIRAR-1', 'BK-VIRAR-2']);

  const palgharVisible = scopeBookingRecordsForUser(sampleBookings, palgharHead, staffPool);
  assert.deepEqual(palgharVisible.map(b => b.id), ['BK-PALGHAR-1']);

  const saphaleVisible = scopeBookingRecordsForUser(sampleBookings, saphaleHead, staffPool);
  assert.deepEqual(saphaleVisible.map(b => b.id), ['BK-SAPHALE-1']);

  // Explicit cross-branch check: Branch A cannot see Branch B's booking
  assert.equal(canUserAccessBookingRecord(boisarHead, sampleBookings[1], staffPool), false);
  assert.equal(canUserAccessBookingRecord(virarHead, sampleBookings[0], staffPool), false);
});

test('Booking branch attribution follows booking creator staff even when Super Admin is final approver', () => {
  const crossLabeledLead = makeBookedLead({
    id: 'BK-SAPHALE-ADMIN-APPROVED',
    assignedStaffId: 'emp_1', // Admin touched/reviewed after approval
    assignedTo: 'Sandeep Sharma',
    bookingApprovalRequestedBy: 'Nandani Yadav', // Submitted by Saphale staff
    projectInterested: 'Unknown Project',
  });

  const info = resolveBookingRecordBranchAndOwners(crossLabeledLead, staffPool);
  assert.equal(info.branch, 'Saphale');
  assert.equal(canUserAccessBookingRecord(saphaleHead, crossLabeledLead, staffPool), true);
  assert.equal(canUserAccessBookingRecord(boisarHead, crossLabeledLead, staffPool), false);
  assert.equal(canUserAccessBookingRecord(virarHead, crossLabeledLead, staffPool), false);
});

test('Employees (Sales Executive, Sales Manager, Telecaller) strictly see ONLY their own bookings', () => {
  // Sales Executive sees strictly their OWN booking within their own branch
  const shashankBookings = scopeBookingRecordsForUser(sampleBookings, virarExecShashank, staffPool);
  assert.deepEqual(shashankBookings.map(b => b.id), ['BK-VIRAR-1']);
  assert.equal(canUserAccessBookingRecord(virarExecShashank, sampleBookings[2], staffPool), false); // Nilesh (Virar colleague)
  assert.equal(canUserAccessBookingRecord(virarExecShashank, sampleBookings[0], staffPool), false); // Yogesh (Boisar)

  // Non-Branch-Head Sales Manager is an employee and cannot see colleague Pinki's Palghar booking
  const mgrBookings = scopeBookingRecordsForUser(sampleBookings, palgharManager, staffPool);
  assert.deepEqual(mgrBookings.map(b => b.id), []);

  // Telecaller employee sees ONLY her own booking, never colleague Pinki's or cross-branch bookings
  const nituOwnBooking = makeBookedLead({
    id: 'BK-PALGHAR-NITU',
    name: 'Palghar Buyer (Nitu)',
    assignedStaffId: 'emp_9',
    assignedTo: 'Nitu Rajbhar',
    bookingApprovalRequestedBy: 'Nitu Rajbhar',
    projectInterested: 'Green City Palghar',
  });
  const telecallerBookings = scopeBookingRecordsForUser([...sampleBookings, nituOwnBooking], telecaller, staffPool);
  assert.deepEqual(telecallerBookings.map(b => b.id), ['BK-PALGHAR-NITU']);
  assert.equal(canUserAccessBookingRecord(telecaller, sampleBookings[3], staffPool), false); // Colleague Pinki in Palghar
  assert.equal(canAccessView(telecaller, 'bookings').allowed, true);
  assert.equal(canAccessEndpoint(telecaller, 'GET', '/api/bookings').allowed, true);

  // Read-only user has zero access
  assert.equal(scopeBookingRecordsForUser(sampleBookings, readOnlyUser, staffPool).length, 0);
  assert.equal(canAccessEndpoint(boisarHead, 'GET', '/api/bookings').allowed, true);
  assert.equal(canAccessEndpoint(virarExecShashank, 'GET', '/api/bookings').allowed, true);
});

test('getUserScopedLeads isolates bookings by branch for Branch Heads and own bookings for employees', () => {
  const scopedForBoisar = getUserScopedLeads(sampleBookings, boisarHead, false);
  assert.deepEqual(scopedForBoisar.map(b => b.id), ['BK-BOISAR-1']);

  const scopedForVirar = getUserScopedLeads(sampleBookings, virarHead, false);
  assert.deepEqual(scopedForVirar.map(b => b.id), ['BK-VIRAR-1', 'BK-VIRAR-2']);

  const scopedForShashank = getUserScopedLeads(sampleBookings, virarExecShashank, false);
  assert.deepEqual(scopedForShashank.map(b => b.id), ['BK-VIRAR-1']);
});

test('Backend branch query validation rejects cross-branch booking requests with 403', () => {
  const crossQuery = validateBookingBranchQueryAccess(boisarHead, 'Virar', staffPool);
  assert.equal(crossQuery.allowed, false);
  assert.equal(crossQuery.status, 403);
  assert.match(crossQuery.reason, /Boisar Branch/i);

  const sameQuery = validateBookingBranchQueryAccess(boisarHead, 'Boisar', staffPool);
  assert.equal(sameQuery.allowed, true);
  assert.equal(sameQuery.status, 200);

  const adminQuery = validateBookingBranchQueryAccess(superAdmin, 'Virar', staffPool);
  assert.equal(adminQuery.allowed, true);

  const accountantQuery = validateBookingBranchQueryAccess(accountant, 'Virar', staffPool);
  assert.equal(accountantQuery.allowed, true);

  const telecallerOwnBranchQuery = validateBookingBranchQueryAccess(telecaller, 'Palghar', staffPool);
  assert.equal(telecallerOwnBranchQuery.allowed, true);

  const telecallerCrossBranchQuery = validateBookingBranchQueryAccess(telecaller, 'Boisar', staffPool);
  assert.equal(telecallerCrossBranchQuery.allowed, false);
  assert.equal(telecallerCrossBranchQuery.status, 403);

  const readOnlyQuery = validateBookingBranchQueryAccess(readOnlyUser, 'Palghar', staffPool);
  assert.equal(readOnlyQuery.allowed, false);
  assert.equal(readOnlyQuery.status, 403);
});
