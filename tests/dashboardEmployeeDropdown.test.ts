import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildDashboardEmployeeDropdownOptions,
  doesPendingApprovalMatchEmployee,
  filterLeadsForSelectedEmployee,
} from '../src/utils/dashboardEmployeeScopeUtils';
import { getSharedCrmMetrics } from '../src/services/crmMetricsService';
import { computeDashboardScheduleSummary } from '../src/utils/dashboardScheduleSummaryUtils';

const sampleStaff: any[] = [
  { id: 'emp_1', name: 'Sandeep Sharma', role: 'Super Admin', location: 'Head Office', status: 'Active' },
  { id: 'emp_2', name: 'Hemlata Sharma', role: 'Director', location: 'Head Office', status: 'Active' },
  { id: 'emp_accounts', name: 'Nandani Jha', role: 'Accountant', location: 'Head Office', status: 'Active' },
  { id: 'emp_3', name: 'Pooja Pandey', role: 'Branch Head', location: 'Boisar', designation: 'Branch Head Boisar', status: 'Active' },
  { id: 'emp_1797857005345', name: 'Pooja Panday', role: 'Sales Executive', location: 'Boisar', status: 'Active' },
  { id: 'emp_8', name: 'Shashank Tiwari', role: 'Sales Executive', location: 'Palghar', status: 'Active' },
  { id: 'emp_4', name: 'Arvind Sharma', role: 'Branch Head', location: 'Virar', status: 'Active' },
  { id: 'emp_inactive', name: 'Old Staff', role: 'Telecaller', location: 'Virar', status: 'Inactive' },
];

const sampleLeads: any[] = [
  {
    id: 'l_pooja_1',
    name: 'Deelip jadhav',
    status: 'Booked',
    stage: 'Booked',
    branch: 'Boisar',
    assignedTo: 'Pooja Panday',
    assignedStaffId: 'emp_1797857005345',
    bookingApprovalStatus: 'Approved',
    bookingConfirmationStage: 'Confirmed',
    agreementValue: '₹26,77,500',
  },
  {
    id: 'l_pooja_2',
    name: 'Rohit pandey',
    status: 'Booked',
    stage: 'Booked',
    branch: 'Boisar',
    assignedTo: 'Pooja Panday',
    assignedStaffId: 'emp_1797857005345',
    bookingApprovalStatus: 'Approved',
    bookingConfirmationStage: 'Confirmed',
    agreementValue: '₹26,90,000',
  },
  {
    id: 'l_pooja_new',
    name: 'Kiran Rao',
    status: 'Prospect',
    assignedTo: 'Pooja Panday',
    assignedStaffId: 'emp_1797857005345',
    nextFollowUpDate: '2026-12-28 06:00 PM',
  },
  {
    id: 'l_shashank_1',
    name: 'Amit Desai',
    status: 'Booked',
    branch: 'Palghar',
    assignedTo: 'Shashank Tiwari',
    assignedStaffId: 'emp_8',
    bookingApprovalStatus: 'Pending Approval',
    bookingConfirmationStage: 'Tentative',
    agreementValue: '₹42,50,000',
  },
  {
    id: 'l_arvind_1',
    name: 'Jennifer Sarkar',
    status: 'Booked',
    branch: 'Virar',
    assignedTo: 'Arvind Sharma',
    assignedStaffId: 'emp_4',
    bookingApprovalStatus: 'Approved',
    bookingConfirmationStage: 'Confirmed',
  },
];

test('buildDashboardEmployeeDropdownOptions returns active non-admin employees sorted alphabetically', () => {
  const options = buildDashboardEmployeeDropdownOptions(sampleStaff);
  assert.deepEqual(
    options.map(o => o.name),
    ['Arvind Sharma', 'Pooja Panday', 'Pooja Pandey', 'Shashank Tiwari']
  );
  assert.equal(options.find(o => o.id === 'emp_1797857005345')?.branch, 'Boisar');
});

test('filterLeadsForSelectedEmployee isolates dashboard leads, bookings, and schedule counts per employee', () => {
  const poojaExec = sampleStaff.find(s => s.id === 'emp_1797857005345');
  const arvindHead = sampleStaff.find(s => s.id === 'emp_4');
  const shashankExec = sampleStaff.find(s => s.id === 'emp_8');

  const poojaLeads = filterLeadsForSelectedEmployee(sampleLeads, poojaExec);
  assert.equal(poojaLeads.length, 3);
  const poojaMetrics = getSharedCrmMetrics(poojaLeads);
  assert.equal(poojaMetrics.convertedLeads.count, 2);
  assert.equal(poojaMetrics.convertedLeads.salesValue, 5367500);

  const poojaSchedule = computeDashboardScheduleSummary(poojaLeads, {
    isAdmin: false,
    dateFilter: 'All Time',
    now: new Date('2026-12-28T10:00:00+05:30'),
  });
  assert.equal(poojaSchedule.followUpCount, 1);

  const arvindLeads = filterLeadsForSelectedEmployee(sampleLeads, arvindHead);
  assert.deepEqual(arvindLeads.map(l => l.id), ['l_arvind_1']);
  assert.equal(getSharedCrmMetrics(arvindLeads).convertedLeads.count, 1);

  assert.equal(doesPendingApprovalMatchEmployee(sampleLeads[3], shashankExec), true);
  assert.equal(doesPendingApprovalMatchEmployee(sampleLeads[3], poojaExec), false);
});
