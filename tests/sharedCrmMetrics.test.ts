import test from 'node:test';
import assert from 'node:assert/strict';
import {
  getMissedFollowupsMetric,
  getNewEnquiriesMetric,
  getDuplicatesMetric,
  getUntouchedLeadsMetric,
  getTotalLeadsMetric,
  getBookingsWonMetric,
  getSiteVisitsMetric,
  getSharedCrmMetrics,
  scopeLeadsByRoleAndBranch,
  filterLeadsByTimeWindow
} from '../src/services/crmMetricsService';

// Mock test dataset
const referenceNow = new Date('2026-10-22T12:00:00+05:30'); // Fixed IST reference time

const mockLeads: any[] = [
  // 1. Fresh New Enquiry (Arrived 2 hours ago, uncontacted)
  {
    id: 'lead_1',
    name: 'Aarav Patel',
    phone: '9820011111',
    status: 'New Lead',
    branch: 'Boisar',
    assignedStaffId: 'emp_3',
    assignedTo: 'Pooja Pandey',
    createdAt: new Date(referenceNow.getTime() - 2 * 3600 * 1000).toISOString(),
    createdDate: '2026-10-22'
  },
  // 2. Overdue Followup (Due yesterday, not completed)
  {
    id: 'lead_2',
    name: 'Bhavna Shah',
    phone: '9820022222',
    status: 'Attempted',
    branch: 'Boisar',
    assignedStaffId: 'emp_3',
    assignedTo: 'Pooja Pandey',
    createdAt: '2026-10-20T10:00:00+05:30',
    nextFollowUpDate: '2026-10-21 11:00 AM'
  },
  // 3. Future Followup (Due tomorrow, should NOT be missed)
  {
    id: 'lead_3',
    name: 'Chirag Joshi',
    phone: '9820033333',
    status: 'Interested',
    branch: 'Virar',
    assignedStaffId: 'emp_4',
    assignedTo: 'Arvind Sharma',
    createdAt: '2026-10-20T10:00:00+05:30',
    nextFollowUpDate: '2026-10-23 03:00 PM'
  },
  // 4. Duplicate Pair A (Same phone number as Lead 1)
  {
    id: 'lead_4',
    name: 'Aarav Patel Enquiry 2',
    phone: '9820011111',
    status: 'New Lead',
    branch: 'Boisar',
    assignedStaffId: 'emp_3',
    assignedTo: 'Pooja Pandey',
    createdAt: new Date(referenceNow.getTime() - 1 * 3600 * 1000).toISOString()
  },
  // 5. Untouched Lead (Arrived 48h ago, untouched status, no activity)
  {
    id: 'lead_5',
    name: 'Deepak Verma',
    phone: '9820055555',
    status: 'Attempted',
    branch: 'Palghar',
    assignedStaffId: 'emp_5',
    assignedTo: 'Shubham Pandey',
    createdAt: '2026-10-20T08:00:00+05:30'
  },
  // 6. Confirmed Booked Lead (Won)
  {
    id: 'lead_6',
    name: 'Esha Gupta',
    phone: '9820066666',
    status: 'Confirmed',
    stage: 'Deal Closed',
    branch: 'Virar',
    assignedStaffId: 'emp_4',
    assignedTo: 'Arvind Sharma',
    bookingApprovalStatus: 'Approved',
    bookingConfirmationStage: 'Confirmed',
    bookingValue: '₹50,00,000',
    bookingRevenue: 150000,
    createdAt: '2026-10-18T10:00:00+05:30'
  },
  // 7. Pending Approval Booking (Should NOT be counted in Won)
  {
    id: 'lead_7',
    name: 'Farhan Khan',
    phone: '9820077777',
    status: 'Deal Closed',
    branch: 'Saphale',
    assignedStaffId: 'emp_6',
    assignedTo: 'Nandani Yadav',
    bookingApprovalStatus: 'Pending approval',
    bookingConfirmationStage: 'Tentative',
    bookingValue: '₹40,00,000',
    bookingRevenue: 120000,
    createdAt: '2026-10-19T10:00:00+05:30'
  },
  // 8. Site Visit Conducted
  {
    id: 'lead_8',
    name: 'Gaurav Mehta',
    phone: '9820088888',
    status: 'Visit done',
    siteVisitDone: true,
    branch: 'Boisar',
    assignedStaffId: 'emp_3',
    assignedTo: 'Pooja Pandey',
    createdAt: '2026-10-19T10:00:00+05:30'
  },
  // 9. Site Visit Scheduled (Upcoming)
  {
    id: 'lead_9',
    name: 'Harish Nair',
    phone: '9820099999',
    status: 'Visit Scheduled',
    siteVisitScheduledAt: '2026-10-24 11:00 AM',
    branch: 'Palghar',
    assignedStaffId: 'emp_5',
    assignedTo: 'Shubham Pandey',
    createdAt: '2026-10-19T10:00:00+05:30'
  }
];

test('Shared Metric 1: getMissedFollowupsMetric identifies overdue followups strictly before now IST', () => {
  const result = getMissedFollowupsMetric(mockLeads, { now: referenceNow });
  // lead_2 has due date yesterday -> overdue
  // lead_3 has due date tomorrow -> not overdue
  assert.ok(result.count >= 1);
  assert.ok(result.leadIds.has('lead_2'));
  assert.ok(!result.leadIds.has('lead_3'));
  assert.equal(result.label, `${result.count} Overdue`);
});

test('Shared Metric 2: getNewEnquiriesMetric filters uncontacted leads received in last 24h IST', () => {
  const result = getNewEnquiriesMetric(mockLeads, { now: referenceNow });
  // lead_1 and lead_4 arrived 2h and 1h ago -> counted
  // lead_5 arrived 48h ago -> not counted
  assert.ok(result.leadIds.has('lead_1'));
  assert.ok(result.leadIds.has('lead_4'));
  assert.ok(!result.leadIds.has('lead_5'));
  assert.equal(result.count, 2);
});

test('Shared Metric 3: getDuplicatesMetric detects duplicate phone clusters', () => {
  const result = getDuplicatesMetric(mockLeads);
  // lead_1 and lead_4 have same phone number 9820011111
  assert.ok(result.conflictCasesCount >= 1);
  assert.ok(result.duplicateLeadsCount >= 2);
  assert.ok(result.duplicateLeadIds.has('lead_1'));
  assert.ok(result.duplicateLeadIds.has('lead_4'));
});

test('Shared Metric 4: getUntouchedLeadsMetric detects inactive leads >24h without activity', () => {
  const result = getUntouchedLeadsMetric(mockLeads, { now: referenceNow });
  // lead_5 is >48h old and untouched
  assert.ok(result.count >= 1);
  assert.ok(result.leadIds.has('lead_5'));
  // Confirmed booked lead_6 is never untouched
  assert.ok(!result.leadIds.has('lead_6'));
});

test('Shared Metric 5: getTotalLeadsMetric counts scoped leads with optional time window', () => {
  const allLeads = getTotalLeadsMetric(mockLeads);
  assert.equal(allLeads.count, mockLeads.length);

  const todayLeads = getTotalLeadsMetric(mockLeads, { timeWindow: 'today', now: referenceNow });
  assert.ok(todayLeads.count >= 1);
  assert.ok(todayLeads.count < mockLeads.length);
});

test('Shared Metric 6: getBookingsWonMetric counts ONLY confirmed bookings and separates pending approvals', () => {
  const wonResult = getBookingsWonMetric(mockLeads);
  // lead_6 is Confirmed with Approved status -> WON
  // lead_7 is Pending approval -> PENDING
  assert.equal(wonResult.count, 1);
  assert.equal(wonResult.leads[0].id, 'lead_6');
  assert.equal(wonResult.salesValue, 5000000);
  assert.equal(wonResult.revenueValue, 150000);

  // Pending approvals separated
  assert.equal(wonResult.pendingApprovalsCount, 1);
  assert.equal(wonResult.pendingApprovals[0].id, 'lead_7');
});

test('Shared Metric 7: getSiteVisitsMetric tracks conducted vs scheduled site visits', () => {
  const svResult = getSiteVisitsMetric(mockLeads, { branch: 'Boisar' });
  // lead_8 is Boisar conducted
  assert.equal(svResult.conductedCount, 1);
  assert.equal(svResult.conductedLeads[0].id, 'lead_8');
  assert.ok(svResult.target > 0);
  assert.ok(svResult.percentage >= 0);
});

test('Role & Branch Scope: Admin vs Branch Head vs Telecaller isolation', () => {
  // 1. Admin sees all 9 leads
  const adminScoped = scopeLeadsByRoleAndBranch(mockLeads, {
    isAdmin: true
  });
  assert.equal(adminScoped.length, 9);

  // 2. Admin filtered by Boisar sees only Boisar leads (lead_1, lead_2, lead_4, lead_8)
  const boisarAdmin = scopeLeadsByRoleAndBranch(mockLeads, {
    isAdmin: true,
    branch: 'Boisar'
  });
  assert.equal(boisarAdmin.length, 4);

  // 3. Branch Head (Pooja Pandey - Boisar) sees only Boisar branch team leads
  const branchHeadScoped = scopeLeadsByRoleAndBranch(mockLeads, {
    currentUser: { id: 'emp_3', name: 'Pooja Pandey', role: 'Branch Head', location: 'Boisar' }
  });
  assert.equal(branchHeadScoped.length, 4);

  // 4. Sales Executive (Arvind Sharma - Virar) sees only leads assigned to him (lead_3, lead_6)
  const telecallerScoped = scopeLeadsByRoleAndBranch(mockLeads, {
    currentUser: { id: 'emp_4', name: 'Arvind Sharma', role: 'Sales Executive' }
  });
  assert.equal(telecallerScoped.length, 2);
  assert.ok(telecallerScoped.every((l: any) => l.assignedStaffId === 'emp_4'));
});

test('Master Engine: getSharedCrmMetrics aggregates all 7 metrics with identical scope & IST window', () => {
  const result = getSharedCrmMetrics(mockLeads, {
    currentUser: { id: 'emp_3', name: 'Pooja Pandey', role: 'Branch Head', location: 'Boisar' },
    now: referenceNow
  });

  assert.equal(result.scopedLeadsCount, 4);
  assert.equal(result.scope.branch, 'Boisar');
  assert.equal(result.scope.userRole, 'Branch Head');
  assert.ok(result.missedFollowups.count >= 1);
  assert.ok(result.newEnquiries.count >= 1);
  assert.ok(result.duplicates.conflictCasesCount >= 1);
  assert.equal(result.siteVisits.conductedCount, 1);
});
