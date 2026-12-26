import test from 'node:test';
import assert from 'node:assert/strict';
import { Lead, Staff } from '../src/types';
import { getBookingsWonMetric } from '../src/services/crmMetricsService';
import { scopeBookingRecordsForUser } from '../src/utils/bookingAccessUtils';
import {
  computeBookingAnalysisMetrics,
  filterBookingAnalysisRecords,
  isBookingMatchingAnalysisDateFilter,
} from '../src/utils/bookingAnalysisUtils';
import { isBookedLead, isBookingConfirmed } from '../src/leadRouting';
import {
  buildAcceptedBookingLedgerEntry,
  rehydrateAcceptedBookingsIntoLeads,
} from '../src/utils/acceptedBookingsLedger';

const superAdmin: Staff = {
  id: 'emp_1',
  name: 'Sandeep Sharma',
  email: 'sandeep.sharma@growmore.com',
  role: 'Super Admin',
  branch: 'Head Office',
  status: 'Active',
  targetLeads: 0,
  completedLeads: 0,
  avatar: '',
};

const virarHead: Staff = {
  id: 'emp_4',
  name: 'Arvind Sharma',
  email: 'arvind.sharma@growmore.com',
  role: 'Branch Head',
  branch: 'Virar',
  status: 'Active',
  targetLeads: 0,
  completedLeads: 0,
  avatar: '',
};

const virarExec: Staff = {
  id: 'emp_10',
  name: 'Nilesh Bhagat',
  email: 'nilesh.bhagat@growmore.com',
  role: 'Sales Executive',
  branch: 'Virar',
  status: 'Active',
  targetLeads: 0,
  completedLeads: 0,
  avatar: '',
};

const boisarExec: Staff = {
  id: 'emp_13',
  name: 'Gaurav Sharma',
  email: 'gaurav.sharma@growmore.com',
  role: 'Sales Executive',
  branch: 'Boisar',
  status: 'Active',
  targetLeads: 0,
  completedLeads: 0,
  avatar: '',
};

const staffList = [superAdmin, virarHead, virarExec, boisarExec];

function makeBookedLead(
  id: string,
  name: string,
  branch: string,
  exec: Staff,
  createdAt: string,
  bookedAt: string,
  agVal: string,
  stage: string = 'Confirmed'
): Lead {
  return {
    id,
    name,
    phone: '+91 9876543210',
    status: 'Booked',
    stage,
    priority: 'High',
    budget: agVal,
    projectInterested: branch === 'Boisar' ? 'Fia Aangan' : 'Super Home Virar',
    bookingProjectName: branch === 'Boisar' ? 'Fia Aangan' : 'Super Home Virar',
    branch,
    assignedStaffId: exec.id,
    assignedTo: exec.name,
    bookingCustomerName: name,
    bookingAgreementValue: agVal,
    bookingValue: agVal,
    bookingConfirmationStage: stage,
    bookingApprovalStatus: 'Approved',
    bookingSubmittedAt: bookedAt,
    bookingApprovedAt: bookedAt,
    bookedAt,
    createdAt,
    updatedAt: bookedAt,
  } as Lead;
}

test('all 4 CRM bookings display in Booking Analysis default view even when created and booked on earlier days/months', () => {
  const now = new Date('2026-12-26T12:50:00.000Z'); // ~18:20 IST

  // 4 bookings whose lead arrival predates today (and 2 from prior month!), booked across December/November
  const fourBookings: Lead[] = [
    makeBookedLead('bk_1', 'Mohasin', 'Virar', virarExec, '2026-10-12T08:00:00.000Z', '2026-12-05T10:00:00.000Z', '₹ 35,00,000'),
    makeBookedLead('bk_2', 'Preet Kaur', 'Virar', virarExec, '2026-11-02T09:00:00.000Z', '2026-12-10T11:30:00.000Z', '₹ 42,00,000'),
    makeBookedLead('bk_3', 'Jennifer Sarkar', 'Boisar', boisarExec, '2026-11-18T10:00:00.000Z', '2026-12-18T14:00:00.000Z', '₹ 38,00,000'),
    makeBookedLead('bk_4', 'Rajesh Bhurke', 'Boisar', boisarExec, '2026-10-28T07:00:00.000Z', '2026-11-29T16:00:00.000Z', '₹ 45,00,000', 'Growmore Offer'),
  ];

  // Default Booking Analysis filter ('All Time') displays ALL 4 bookings (not 0!)
  const defaultEntries = filterBookingAnalysisRecords(fourBookings, staffList);
  assert.equal(defaultEntries.length, 4);
  const metrics = computeBookingAnalysisMetrics(defaultEntries);
  assert.equal(metrics.confirmedCount, 4);
  assert.equal(metrics.activeBookingsCount, 4);
  assert.equal(metrics.totalAgreementValue, 16000000);

  // 'This month' filters strictly by booking timestamp (bk_1, bk_2, bk_3 booked in Dec even though bk_1 arrived in Oct and bk_2 in Nov)
  assert.equal(isBookingMatchingAnalysisDateFilter(fourBookings[0], 'This month', undefined, undefined, now), true);
  assert.equal(isBookingMatchingAnalysisDateFilter(fourBookings[1], 'This month', undefined, undefined, now), true);
  assert.equal(isBookingMatchingAnalysisDateFilter(fourBookings[2], 'This month', undefined, undefined, now), true);
  assert.equal(isBookingMatchingAnalysisDateFilter(fourBookings[3], 'This month', undefined, undefined, now), false);

  // Today has 0 bookings on Dec 26 (explaining why defaulting to Today hid all 4)
  assert.equal(isBookingMatchingAnalysisDateFilter(fourBookings[0], 'Today', undefined, undefined, now), false);

  // Dashboard bookingsWon metric matches all 4 confirmed bookings
  const dashWon = getBookingsWonMetric(fourBookings, { isAdmin: true });
  assert.equal(dashWon.count, 4);
  assert.equal(dashWon.salesValue, 16000000);

  // All 4 satisfy isBookedLead & isBookingConfirmed
  fourBookings.forEach(b => {
    assert.equal(isBookedLead(b), true);
    assert.equal(isBookingConfirmed(b), true);
  });

  // Role & branch permissions preserve exact scoping across users
  assert.equal(scopeBookingRecordsForUser(fourBookings, superAdmin, staffList).length, 4);
  assert.equal(scopeBookingRecordsForUser(fourBookings, virarHead, staffList).length, 2);
  assert.equal(scopeBookingRecordsForUser(fourBookings, virarExec, staffList).length, 2);
  assert.equal(scopeBookingRecordsForUser(fourBookings, boisarExec, staffList).length, 2);

  // Even after page reload / stale lead sync drop, ledger restores all 4 bookings
  const ledger = Object.fromEntries(
    fourBookings.map(b => {
      const e = buildAcceptedBookingLedgerEntry(b)!;
      return [e.leadId, e];
    })
  );
  const { leads: restored, restoredCount } = rehydrateAcceptedBookingsIntoLeads([], ledger);
  assert.equal(restoredCount, 4);
  assert.equal(restored.length, 4);
});
