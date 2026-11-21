import test from 'node:test';
import assert from 'node:assert/strict';
import { RAW_STAFF_LIST, INITIAL_LEADS } from '../src/data';
import { MASTER_PROJECTS_LIST, INITIAL_PROJECT_LOCATIONS, getStoredMasterProjects } from '../src/projectsData';
import { getCrmProjectsList } from '../src/pages/reports/ReportsPages';
import { isBookingConfirmed, isBookingPendingApproval, isSiteVisitCompleted } from '../src/leadRouting';
import { isLeadBookingConfirmed, isLeadBookingPending, isLeadSiteVisitConducted, getBookingsWonMetric } from '../src/services/crmMetricsService';
import { isAccountStaff } from '../src/components/EmployeeTargetsPage';

test('1. Total Staff count is 21 and Sales Staff count with targets is 19 (No hardcoded 22)', () => {
  // Total master staff in company
  assert.equal(RAW_STAFF_LIST.length, 21, 'Total master staff must be 21');

  // Non-sales management / accounts
  const nonSalesStaff = RAW_STAFF_LIST.filter(s => s.id === 'emp_1' || isAccountStaff(s));
  assert.equal(nonSalesStaff.length, 2, 'Non-sales staff: Sandeep Sharma (MD) and Nandani Jha (Accountant)');

  // Active sales & telecalling staff with targets
  const salesStaff = RAW_STAFF_LIST.filter(s => s.id !== 'emp_1' && !s.name.toLowerCase().includes('sandeep sharma') && !isAccountStaff(s));
  assert.equal(salesStaff.length, 19, 'Sales staff with targets must be exactly 19 (excluding MD & Accountant)');
});

test('2. Master Projects count is strictly 160 deduplicated across all registries and reports (No 186 or 211)', () => {
  const masterLocationsCount = Object.keys(INITIAL_PROJECT_LOCATIONS).length;
  assert.equal(masterLocationsCount, 160, 'INITIAL_PROJECT_LOCATIONS must contain exactly 160 deduplicated projects');

  assert.equal(MASTER_PROJECTS_LIST.length, 160, 'MASTER_PROJECTS_LIST must contain exactly 160 deduplicated projects');

  const storedMaster = getStoredMasterProjects();
  assert.equal(storedMaster.length, 160, 'getStoredMasterProjects() must return 160 projects');

  const crmProjects = getCrmProjectsList();
  assert.equal(crmProjects.length, 160, 'getCrmProjectsList() must strictly return 160 canonical projects, not 186 or 211');
});

test('3. Bookings Won reflects confirmed bookings (2 confirmed in dataset, never 0)', () => {
  const sampleBookings = [
    {
      id: 'BK-101',
      leadId: '101',
      stage: 'Confirmed',
      bookingValue: '₹50 Lakhs'
    },
    {
      id: 'BK-102',
      leadId: '102',
      status: 'Confirmed',
      stage: 'Confirmed',
      bookingValue: '₹60 Lakhs'
    },
    {
      id: 'BK-103',
      leadId: '103',
      stage: 'Pending Admin Approval',
      bookingApprovalStatus: 'Pending Approval'
    }
  ];

  const confirmed1 = isLeadBookingConfirmed(sampleBookings[0]);
  const confirmed2 = isLeadBookingConfirmed(sampleBookings[1]);
  const pending3 = isLeadBookingPending(sampleBookings[2]);

  assert.equal(confirmed1, true, 'Booking with stage Confirmed is confirmed');
  assert.equal(confirmed2, true, 'Booking with status Confirmed is confirmed');
  assert.equal(pending3, true, 'Booking with Pending Admin Approval is pending');

  const metricResult = getBookingsWonMetric(sampleBookings);
  assert.equal(metricResult.count, 2, 'Bookings Won must count 2 confirmed bookings (not 0)');
  assert.equal(metricResult.pendingApprovalsCount, 1, 'Pending bookings isolated separately');
});

test('4. Site visits are counted per conducted visit, NOT per activity row or loose Site Visit stage', () => {
  // A lead that is merely in "Site Visit" stage (e.g. visit scheduled or planned)
  const scheduledLead = {
    id: 'L-SV-1',
    status: 'Site Visit',
    stage: 'Site Visit',
    assignedTo: 'Pooja Pandey',
    assignedStaffId: 'emp_3',
    siteVisitDone: false,
    visitHistory: [
      { id: 'v1', status: 'Scheduled', date: '2026-10-25' }
    ]
  };

  // A lead with completed / conducted site visit
  const conductedLead = {
    id: 'L-SV-2',
    status: 'SV Done',
    stage: 'SV Done',
    assignedTo: 'Pooja Pandey',
    assignedStaffId: 'emp_3',
    siteVisitDone: true,
    siteVisitCompletedAt: '2026-10-23T12:00:00Z',
    // Even if it has multiple activity history rows, it only counts as 1 visit
    visitHistory: [
      { id: 'v1', status: 'Scheduled', date: '2026-10-20' },
      { id: 'v2', status: 'Conducted', date: '2026-10-23' },
      { id: 'v3', status: 'Followup', date: '2026-10-23' }
    ]
  };

  // Scheduled lead should NOT be counted as conducted
  assert.equal(isLeadSiteVisitConducted(scheduledLead), false, 'Scheduled visit is not conducted');
  assert.equal(isSiteVisitCompleted(scheduledLead as any), false, 'Scheduled visit is not completed');

  // Conducted lead SHOULD be counted as conducted
  assert.equal(isLeadSiteVisitConducted(conductedLead), true, 'Conducted visit is conducted');
  assert.equal(isSiteVisitCompleted(conductedLead as any), true, 'Conducted visit is completed');

  // Verify that an employee with 200 scheduled leads and 1 conducted lead is counted as 1 visit, NOT 201
  const employeePool = [
    conductedLead,
    ...Array.from({ length: 200 }, (_, i) => ({
      id: `L-SV-SCHED-${i}`,
      status: 'Site Visit',
      stage: 'Site Visit',
      assignedTo: 'Pooja Pandey',
      assignedStaffId: 'emp_3',
      siteVisitDone: false
    }))
  ];

  const actualVisits = employeePool.filter(l => isLeadSiteVisitConducted(l) || isSiteVisitCompleted(l as any)).length;
  assert.equal(actualVisits, 1, 'Pooja must have 1 conducted visit, not 201 (preventing Pooja 201 SV anomaly)');
});
