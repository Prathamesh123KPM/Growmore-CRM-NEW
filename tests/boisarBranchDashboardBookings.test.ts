import test from 'node:test';
import assert from 'node:assert/strict';
import { getUserScopedLeads, getLeadBranch, isBookingConfirmed, isBookingCompleted } from '../src/leadRouting';
import { getSharedCrmMetrics, getBookingsWonMetric, scopeLeadsByRoleAndBranch, isLeadBookingConfirmed } from '../src/services/crmMetricsService';
import { rehydrateAcceptedBookingsIntoLeads, AcceptedBookingLedgerEntry } from '../src/utils/acceptedBookingsLedger';
import { matchesAccountantBranchFilter } from '../src/utils/accountantBookingUtils';

const baseSampleBookings: any[] = [
  {
    id: '1088',
    name: 'Deelip jadhav',
    status: 'Booked',
    stage: 'Booked',
    branch: undefined,
    city: 'Mumbai',
    project: '7 star boisar East',
    projectInterested: 'Shanti Vista II',
    assignedTo: 'Pooja Panday',
    assignedStaffId: 'emp_1797857005345',
    salesExecutiveName: 'Pooja Panday',
    salesExecutiveStaffId: 'emp_1797857005345',
    bookingApprovalStatus: 'Approved',
    bookingConfirmationStage: 'Confirmed',
    bookingStage: 'Confirmed',
    agreementValue: '₹26,77,500',
    bookingValue: '₹26,77,500',
    bookingApprovedAt: '2026-12-27T07:26:51.195Z',
    bookedAt: '2026-12-25T13:37:09.869Z',
  },
  {
    // Simulates Firestore/stale lead with Tentative / Pending Approval before ledger rehydration
    id: '1080',
    name: 'Rohit pandey',
    status: 'Booking Done',
    stage: 'Booking Done',
    branch: undefined,
    city: 'Mumbai',
    project: 'GrowMore Imperial Palms',
    projectInterested: 'Maad Complex building no 4',
    assignedTo: 'Pooja Panday',
    assignedStaffId: 'emp_1797857005345',
    salesExecutiveName: 'Gaurav Sharma',
    salesExecutiveStaffId: 'emp_13',
    bookingApprovalStatus: 'Pending Approval',
    bookingConfirmationStage: 'Tentative',
    bookingStage: 'Tentative Confirm',
    agreementValue: '₹26,90,000',
    bookingValue: '₹26,90,000',
    bookedAt: '2026-12-25T10:40:21.143Z',
  },
  {
    // Simulates Firestore-only confirmed Boisar booking
    id: 'lead_live_1709002847324138',
    name: 'Dipak Deole',
    status: 'Booked',
    stage: 'Booked',
    branch: 'Boisar',
    city: 'Boisar',
    project: 'Prithvi Anand Kuber',
    assignedTo: 'Pooja Pandey',
    assignedStaffId: 'emp_3',
    bookingApprovalStatus: 'Approved',
    bookingConfirmationStage: 'Confirmed',
    bookedAt: '2026-11-27T10:19:38.947Z',
  },
  {
    // Non-Boisar booking whose city text happens to mention Palghar / Boisar
    id: '3858',
    name: 'CRM Test Lead',
    status: 'Booked',
    stage: 'Booked',
    branch: 'Saphale',
    city: 'Palghar / Boisar',
    project: 'Rajlaxmi Park',
    assignedTo: 'Shashank Tiwari',
    assignedStaffId: 'emp_8',
    bookingApprovalStatus: 'Approved',
    bookingConfirmationStage: 'Growmore Offer',
    agreementValue: '₹ 42,50,000',
    bookedAt: '2026-12-28T07:27:46.017Z',
  },
];

const ledger: Record<string, AcceptedBookingLedgerEntry> = {
  '1080': {
    leadId: '1080',
    approvedAt: '2026-12-26T12:21:59.468Z',
    submittedAt: '2026-12-25T10:40:21.143Z',
    updatedAt: '2026-12-26T12:21:59.516Z',
    lead: {
      ...baseSampleBookings[1],
      status: 'Booked',
      stage: 'Booked',
      bookingApprovalStatus: 'Approved',
      bookingConfirmationStage: 'Confirmed',
      bookingStatus: 'Conducted',
      bookingApprovedAt: '2026-12-26T12:21:59.468Z',
    } as any,
  },
};

test('Boisar bookings assigned to Pooja Panday with city=Mumbai resolve to Boisar across all dashboard metrics', () => {
  const { leads: rehydrated } = rehydrateAcceptedBookingsIntoLeads(baseSampleBookings, ledger);
  const superAdmin = { id: 'emp_1', name: 'Sandeep Sharma', role: 'Super Admin' };
  const boisarHead = { id: 'emp_3', name: 'Pooja Pandey', role: 'Branch Head', location: 'Boisar' };

  assert.equal(getLeadBranch(rehydrated[0]), 'Boisar');
  assert.equal(getLeadBranch(rehydrated[1]), 'Boisar');
  assert.equal(isBookingConfirmed(rehydrated[1]), true);
  assert.equal(isLeadBookingConfirmed(rehydrated[1]), true);

  // Super Admin filtered by Boisar
  const adminUserLeads = getUserScopedLeads(rehydrated, superAdmin as any, true, 'Boisar');
  const adminShared = getSharedCrmMetrics(adminUserLeads, {
    currentUser: superAdmin,
    isAdmin: true,
    branch: 'Boisar',
  });
  assert.equal(adminShared.convertedLeads.count, 3);
  assert.deepEqual(
    adminShared.convertedLeads.leads.map((l: any) => l.name),
    ['Deelip jadhav', 'Rohit pandey', 'Dipak Deole']
  );
  assert.equal(adminShared.convertedLeads.salesValue, 5367500);

  // Boisar Branch Head (Pooja Pandey) dashboard metrics
  const headMetrics = getBookingsWonMetric(rehydrated, { currentUser: boisarHead, isAdmin: false });
  assert.equal(headMetrics.count, 3);
  assert.equal(headMetrics.leads.every((l: any) => isBookingCompleted(l)), true);

  // Scope isolation excludes Saphale/Palghar booking even if city mentions "Palghar / Boisar"
  const scopedAdmin = scopeLeadsByRoleAndBranch(rehydrated, { isAdmin: true, branch: 'Boisar' });
  assert.equal(scopedAdmin.some((l: any) => l.id === '3858'), false);
  assert.equal(
    rehydrated.filter(l => matchesAccountantBranchFilter(l, 'Boisar', [])).length,
    3
  );
});

test('Unapproved Tentative booking remains Pending Approval until Admin approves it', () => {
  const unapprovedTentative = {
    id: 'bk_pending_1',
    status: 'Booked',
    bookingApprovalStatus: 'Pending Approval',
    bookingConfirmationStage: 'Tentative',
  };
  assert.equal(isBookingConfirmed(unapprovedTentative), false);
  assert.equal(isLeadBookingConfirmed(unapprovedTentative), false);
});
