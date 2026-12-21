import test from 'node:test';
import assert from 'node:assert/strict';
import {
  filterBookingAnalysisRecords,
  computeBookingAnalysisMetrics,
  buildBookingBranchOptions,
  resolveBookingRecordBranch
} from '../src/utils/bookingAnalysisUtils';
import type { Lead, Staff } from '../src/types';

const mockStaff: Staff[] = [
  { id: 'emp_arvind', name: 'Arvind Sharma', role: 'Branch Head', location: 'Virar', branch: 'Virar', email: '', phone: '', department: 'Sales', status: 'Active', joiningDate: '' } as any,
  { id: 'emp_shubham', name: 'Shubham Pandey', role: 'Branch Head', location: 'Palghar', branch: 'Palghar', email: '', phone: '', department: 'Sales', status: 'Active', joiningDate: '' } as any,
  { id: 'emp_pooja', name: 'Pooja Verma', role: 'Branch Head', location: 'Boisar', branch: 'Boisar', email: '', phone: '', department: 'Sales', status: 'Active', joiningDate: '' } as any,
  { id: 'emp_nandani', name: 'Nandani Yadav', role: 'Branch Head', location: 'Saphale', branch: 'Saphale', email: '', phone: '', department: 'Sales', status: 'Active', joiningDate: '' } as any,
  { id: 'emp_1', name: 'Sandeep Sharma', role: 'Super Admin', location: 'Head Office', branch: 'Head Office', email: '', phone: '', department: 'Management', status: 'Active', joiningDate: '' } as any,
];

const mockBookings: Lead[] = [
  {
    id: 'bk_virar_1',
    name: 'Jennifer Sarkar',
    status: 'Booked',
    bookingApprovalStatus: 'Approved',
    assignedStaffId: 'emp_arvind',
    assignedTo: 'Arvind Sharma',
    projectInterested: 'AV Greenvelly',
    bookingAgreementValue: 3250000,
    bookingRevenue: 65000,
    bookingTokenAmount: '250000',
    bookedAt: '2026-12-20T10:00:00Z',
    source: 'Meta Ads'
  } as any,
  {
    id: 'bk_virar_2',
    name: 'Rajesh Bhurke',
    status: 'Booked',
    bookingApprovalStatus: 'Approved',
    assignedStaffId: 'emp_arvind',
    assignedTo: 'Arvind Sharma',
    projectInterested: 'Seabreeze Global City Virar',
    bookingAgreementValue: 4500000,
    bookingRevenue: 90000,
    bookingTokenAmount: '500000',
    bookedAt: '2026-12-10T10:00:00Z',
    source: '99acres'
  } as any,
  {
    id: 'bk_palghar_1',
    name: 'preet Kaur',
    status: 'Booked',
    bookingApprovalStatus: 'Pending Approval',
    assignedStaffId: 'emp_shubham',
    assignedTo: 'Shubham Pandey',
    projectInterested: 'Rajlaxmi Park',
    bookingAgreementValue: 2000000,
    bookingRevenue: 40000,
    bookingTokenAmount: '100000',
    bookedAt: '2026-12-20T12:00:00Z',
    source: 'Walk-in'
  } as any,
  {
    id: 'bk_saphale_cancelled',
    name: 'Cancelled Buyer',
    status: 'Booking Cancelled',
    bookingApprovalStatus: 'Cancelled',
    assignedStaffId: 'emp_nandani',
    assignedTo: 'Nandani Yadav',
    projectInterested: 'Prithvi Anand',
    bookingAgreementValue: 3000000,
    bookingRevenue: 60000,
    bookedAt: '2026-12-20T14:00:00Z',
    cancellationReason: 'Loan rejected',
    source: 'Google Ads'
  } as any,
];

test('Branch Filter isolates bookings, agreement value, revenue, and received totals per branch', () => {
  const virarRecords = filterBookingAnalysisRecords(mockBookings, mockStaff, {
    branchFilter: 'Virar',
    dateFilterOption: 'All time'
  });
  assert.equal(virarRecords.length, 2);
  assert.deepEqual(virarRecords.map(r => r.lead.id), ['bk_virar_1', 'bk_virar_2']);

  const virarMetrics = computeBookingAnalysisMetrics(virarRecords);
  assert.equal(virarMetrics.totalBookings, 2);
  assert.equal(virarMetrics.confirmedCount, 2);
  assert.equal(virarMetrics.tentativeCount, 0);
  assert.equal(virarMetrics.cancelledCount, 0);
  assert.equal(virarMetrics.totalAgreementValue, 7750000);
  assert.equal(virarMetrics.totalRevenue, 155000);
  assert.equal(virarMetrics.totalAmountReceived, 750000);
  assert.equal(virarMetrics.totalBalanceReceivable, 7000000);

  const palgharRecords = filterBookingAnalysisRecords(mockBookings, mockStaff, {
    branchFilter: 'Palghar',
    dateFilterOption: 'All time'
  });
  const palgharMetrics = computeBookingAnalysisMetrics(palgharRecords);
  assert.equal(palgharMetrics.totalBookings, 1);
  assert.equal(palgharMetrics.tentativeCount, 1);
  assert.equal(palgharMetrics.totalAgreementValue, 2000000);
  assert.equal(palgharMetrics.totalRevenue, 40000);
});

test('Branch Filter combines properly with Employee and Date filters and excludes cancelled sales from revenue', () => {
  // Virar + Date Range containing only Dec 20 (excludes Dec 10 Virar booking)
  const virarDec20 = filterBookingAnalysisRecords(mockBookings, mockStaff, {
    branchFilter: 'Virar',
    employeeFilter: 'emp_arvind',
    dateFilterOption: 'Custom date range',
    customStartDate: '2026-12-20',
    customEndDate: '2026-12-20'
  });
  assert.equal(virarDec20.length, 1);
  assert.equal(virarDec20[0].lead.id, 'bk_virar_1');

  const dec20Metrics = computeBookingAnalysisMetrics(virarDec20);
  assert.equal(dec20Metrics.totalAgreementValue, 3250000);
  assert.equal(dec20Metrics.totalRevenue, 65000);

  // Branch mismatch with employee yields 0 bookings
  const mismatch = filterBookingAnalysisRecords(mockBookings, mockStaff, {
    branchFilter: 'Boisar',
    employeeFilter: 'emp_arvind',
    dateFilterOption: 'All time'
  });
  assert.equal(mismatch.length, 0);

  // Cancelled booking in Saphale counts in cancelledCount but contributes 0 to agreementValue or revenue
  const saphaleCancelled = filterBookingAnalysisRecords(mockBookings, mockStaff, {
    branchFilter: 'Saphale',
    dateFilterOption: 'All time'
  });
  const saphaleMetrics = computeBookingAnalysisMetrics(saphaleCancelled);
  assert.equal(saphaleMetrics.totalBookings, 1);
  assert.equal(saphaleMetrics.activeBookingsCount, 0);
  assert.equal(saphaleMetrics.cancelledCount, 1);
  assert.equal(saphaleMetrics.totalAgreementValue, 0);
  assert.equal(saphaleMetrics.totalRevenue, 0);
  assert.equal(saphaleMetrics.branchSummaries[0]?.activeBookings, 0);
  assert.equal(saphaleMetrics.branchSummaries[0]?.cancelledCount, 1);
});

test('buildBookingBranchOptions returns branches with accurate staff counts excluding admins', () => {
  const options = buildBookingBranchOptions(mockStaff, mockBookings);
  const virarOpt = options.find(o => o.name === 'Virar');
  const palgharOpt = options.find(o => o.name === 'Palghar');
  assert.equal(virarOpt?.staffCount, 1);
  assert.equal(palgharOpt?.staffCount, 1);
  assert.equal(resolveBookingRecordBranch(mockBookings[0], mockStaff), 'Virar');
});
