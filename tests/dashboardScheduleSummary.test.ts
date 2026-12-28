import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildScheduleBoxNavigationUrl,
  computeDashboardScheduleSummary,
  resolvePendingFollowUpDate,
  resolveScheduledSiteVisitDate,
} from '../src/utils/dashboardScheduleSummaryUtils';
import { getCombinedSiteVisits, isLeadMissedSiteVisit } from '../src/services/siteVisitsService';
import { resolveChangeViewUrlTarget } from '../src/utils/navigationHistory';

// Fixed reference clock in IST (2026-12-21T10:00:00+05:30)
const REF_NOW = new Date('2026-12-21T10:00:00+05:30');

const ADMIN_USER: any = { id: 'emp_1', name: 'Sandeep Sharma', role: 'Super Admin', location: 'Head Office' };
const BOISAR_HEAD: any = { id: 'emp_bh_boisar', name: 'Pooja Pandey', role: 'Branch Head', designation: 'Branch Head Boisar', location: 'Boisar' };
const VIRAR_HEAD: any = { id: 'emp_bh_virar', name: 'Arvind Sharma', role: 'Branch Head', designation: 'Branch Head Virar', location: 'Virar' };
const BOISAR_EXEC: any = { id: 'emp_exec_boisar', name: 'Yogesh Patil', role: 'Sales Executive', location: 'Boisar' };

const CRM_LEADS: any[] = [
  // Boisar scheduled site visit TODAY
  {
    id: 'sv_boisar_today',
    name: 'Asha Kulkarni',
    status: 'Visit Scheduled',
    branch: 'Boisar',
    assignedTo: 'Pooja Pandey',
    assignedStaffId: 'emp_bh_boisar',
    siteVisitScheduledAt: '2026-12-21 16:00',
  },
  // Boisar scheduled site visit TOMORROW (for Yogesh)
  {
    id: 'sv_boisar_tmrw',
    name: 'Rahul Mhatre',
    status: 'Visit Scheduled',
    branch: 'Boisar',
    assignedTo: 'Yogesh Patil',
    assignedStaffId: 'emp_exec_boisar',
    siteVisitScheduledAt: '2026-12-22 11:30',
  },
  // Virar scheduled site visit NEXT WEEK (in same month)
  {
    id: 'sv_virar_month',
    name: 'Meera Joshi',
    status: 'Visit Scheduled',
    branch: 'Virar',
    assignedTo: 'Arvind Sharma',
    assignedStaffId: 'emp_bh_virar',
    siteVisitScheduledAt: '2026-12-29 15:00',
  },
  // Completed site visit (must NOT count in Site Visit Schedule)
  {
    id: 'sv_done',
    name: 'Completed Visitor',
    status: 'Visit done',
    siteVisitDone: true,
    siteVisitScheduledAt: '2026-12-21 15:00',
    branch: 'Boisar',
    assignedTo: 'Pooja Pandey',
  },
  // Cancelled site visit (must NOT count)
  {
    id: 'sv_cancelled',
    name: 'Cancelled Visitor',
    status: 'Visit Cancelled',
    siteVisitNotificationStatus: 'Cancelled',
    branch: 'Boisar',
    assignedTo: 'Pooja Pandey',
  },
  // Overdue missed site visit (belongs to MISSED SITE VISIT, not scheduled)
  {
    id: 'sv_overdue',
    name: 'Overdue Visitor',
    status: 'Visit Scheduled',
    siteVisitScheduledAt: '2026-12-18 11:00',
    branch: 'Boisar',
    assignedTo: 'Pooja Pandey',
  },
  // Boisar pending follow-up TODAY
  {
    id: 'fup_boisar_today',
    name: 'Suresh Sawant',
    status: 'Followup Scheduled',
    branch: 'Boisar',
    assignedTo: 'Yogesh Patil',
    assignedStaffId: 'emp_exec_boisar',
    nextFollowUpDate: '2026-12-21 18:00',
  },
  // Virar pending follow-up TOMORROW
  {
    id: 'fup_virar_tmrw',
    name: 'Neha Raut',
    status: 'Prospect',
    branch: 'Virar',
    assignedTo: 'Arvind Sharma',
    assignedStaffId: 'emp_bh_virar',
    nextFollowUpDate: '2026-12-22 14:00',
  },
  // Conducted/Completed follow-up (notifications stopped, must NOT count)
  {
    id: 'fup_done',
    name: 'Completed Followup Lead',
    status: 'Prospect',
    branch: 'Boisar',
    assignedTo: 'Pooja Pandey',
    followUpNotificationStatus: 'Stopped',
    lastFollowUp: { status: 'Conducted', completed: true, date: '2026-12-21 09:30' },
  },
  // Overdue follow-up (belongs to MISSED FOLLOWUPS, not pending Follow-Up)
  {
    id: 'fup_overdue',
    name: 'Overdue Followup Lead',
    status: 'Followup Scheduled',
    branch: 'Boisar',
    assignedTo: 'Pooja Pandey',
    nextFollowUpDate: '2026-12-19 11:00',
  },
  // Booked lead (must NEVER count in pending follow-ups or scheduled site visits)
  {
    id: 'bk_1',
    name: 'Booked Buyer',
    status: 'Booked',
    branch: 'Boisar',
    assignedTo: 'Pooja Pandey',
    siteVisitScheduledAt: '2026-12-21 17:00',
    nextFollowUpDate: '2026-12-22 12:00',
  },
];

test('computeDashboardScheduleSummary counts active scheduled site visits and pending follow-ups accurately', () => {
  assert.equal(resolveScheduledSiteVisitDate(CRM_LEADS[0], REF_NOW), '2026-12-21 16:00');
  assert.equal(resolveScheduledSiteVisitDate(CRM_LEADS[3], REF_NOW), null); // Done
  assert.equal(resolveScheduledSiteVisitDate(CRM_LEADS[4], REF_NOW), null); // Cancelled
  assert.equal(resolveScheduledSiteVisitDate(CRM_LEADS[5], REF_NOW), null); // Overdue
  assert.equal(resolveScheduledSiteVisitDate(CRM_LEADS[10], REF_NOW), null); // Booked

  assert.equal(resolvePendingFollowUpDate(CRM_LEADS[6], REF_NOW), '2026-12-21 18:00');
  assert.equal(resolvePendingFollowUpDate(CRM_LEADS[8], REF_NOW), null); // Conducted/Stopped
  assert.equal(resolvePendingFollowUpDate(CRM_LEADS[9], REF_NOW), null); // Overdue
  assert.equal(resolvePendingFollowUpDate(CRM_LEADS[10], REF_NOW), null); // Booked

  // Admin Company HQ sees all branches
  const hqAll = computeDashboardScheduleSummary(CRM_LEADS, {
    currentUser: ADMIN_USER,
    isAdmin: true,
    branch: 'Head Office',
    dateFilter: 'All Time',
    now: REF_NOW,
  });
  assert.equal(hqAll.siteVisitScheduleCount, 3);
  assert.equal(hqAll.followUpCount, 2);
});

test('computeDashboardScheduleSummary enforces branch-level and role-level permissions', () => {
  // Admin viewing Boisar branch only
  const adminBoisar = computeDashboardScheduleSummary(CRM_LEADS, {
    currentUser: ADMIN_USER,
    isAdmin: true,
    branch: 'Boisar',
    now: REF_NOW,
  });
  assert.equal(adminBoisar.siteVisitScheduleCount, 2);
  assert.equal(adminBoisar.followUpCount, 1);

  // Branch Head Virar only sees Virar records
  const virarHead = computeDashboardScheduleSummary(CRM_LEADS, {
    currentUser: VIRAR_HEAD,
    isAdmin: false,
    branch: 'Virar',
    now: REF_NOW,
  });
  assert.equal(virarHead.siteVisitScheduleCount, 1);
  assert.equal(virarHead.followUpCount, 1);

  // Branch Head Boisar cannot see Virar records even if branch param says Virar
  const boisarHead = computeDashboardScheduleSummary(CRM_LEADS, {
    currentUser: BOISAR_HEAD,
    isAdmin: false,
    branch: 'Virar',
    now: REF_NOW,
  });
  assert.equal(boisarHead.siteVisitScheduleCount, 2);
  assert.equal(boisarHead.followUpCount, 1);

  // Sales Executive only sees own assigned leads
  const execSummary = computeDashboardScheduleSummary(CRM_LEADS, {
    currentUser: BOISAR_EXEC,
    isAdmin: false,
    branch: 'Boisar',
    now: REF_NOW,
  });
  assert.equal(execSummary.siteVisitScheduleCount, 1);
  assert.equal(execSummary.followUpCount, 1);
});

test('computeDashboardScheduleSummary applies date filters accurately and builds click URLs', () => {
  const today = computeDashboardScheduleSummary(CRM_LEADS, {
    currentUser: ADMIN_USER,
    isAdmin: true,
    branch: 'Head Office',
    dateFilter: 'Today',
    now: REF_NOW,
  });
  assert.equal(today.siteVisitScheduleCount, 1);
  assert.equal(today.followUpCount, 1);

  const tomorrow = computeDashboardScheduleSummary(CRM_LEADS, {
    currentUser: ADMIN_USER,
    isAdmin: true,
    branch: 'Head Office',
    dateFilter: 'Tomorrow',
    now: REF_NOW,
  });
  assert.equal(tomorrow.siteVisitScheduleCount, 1);
  assert.equal(tomorrow.followUpCount, 1);

  const thisWeek = computeDashboardScheduleSummary(CRM_LEADS, {
    currentUser: ADMIN_USER,
    isAdmin: true,
    branch: 'Head Office',
    dateFilter: 'This Week',
    now: REF_NOW,
  });
  assert.equal(thisWeek.siteVisitScheduleCount, 2); // 21st + 22nd (excludes 29th)
  assert.equal(thisWeek.followUpCount, 2);

  const thisMonth = computeDashboardScheduleSummary(CRM_LEADS, {
    currentUser: ADMIN_USER,
    isAdmin: true,
    branch: 'Head Office',
    dateFilter: 'This Month',
    now: REF_NOW,
  });
  assert.equal(thisMonth.siteVisitScheduleCount, 3);
  assert.equal(thisMonth.followUpCount, 2);

  const svUrl = buildScheduleBoxNavigationUrl('site-visits', {
    isAdmin: true,
    branch: 'Boisar',
    dateFilter: 'Today',
  });
  assert.equal(svUrl, '?view=conversations%2Fsite-visits&filter=upcoming&branch=Boisar&dateRange=Today');

  const fupUrl = buildScheduleBoxNavigationUrl('followups', {
    isAdmin: false,
    branch: 'Boisar',
    dateFilter: 'This Week',
  });
  assert.equal(fupUrl, '?view=conversations%2Ffollowups&filter=pending&dateRange=This+Week');

  const resolvedSv = resolveChangeViewUrlTarget(svUrl);
  assert.equal(resolvedSv.actualView, 'conversations/site-visits');
  assert.equal(new URLSearchParams(resolvedSv.queryString).get('filter'), 'upcoming');
  assert.equal(new URLSearchParams(resolvedSv.queryString).get('branch'), 'Boisar');

  const resolvedFup = resolveChangeViewUrlTarget(fupUrl);
  assert.equal(resolvedFup.actualView, 'conversations/followups');
  assert.equal(new URLSearchParams(resolvedFup.queryString).get('filter'), 'pending');

  const resolvedStage = resolveChangeViewUrlTarget('leads?stage=Lost');
  assert.equal(resolvedStage.actualView, 'leads');
  assert.equal(new URLSearchParams(resolvedStage.queryString).get('stage'), 'Lost');
});

test('Site Visit Schedule drill-down parity: leads counted on Dashboard always appear as Pending in getCombinedSiteVisits even with older Conducted or past visitHistory entries', () => {
  const nituUser: any = { id: 'emp_9', name: 'Nitu Rajbhar', role: 'Telecaller', designation: 'Telecalling Head', location: 'Palghar' };
  const nowEveningIst = new Date('2026-12-28T17:50:00+05:30');

  const leadWithPriorHistory: any = {
    id: 'lead_447',
    displayId: '#447',
    name: 'RAJHARI RANA',
    status: 'Visit Scheduled',
    branch: 'Palghar',
    assignedTo: 'Nitu Rajbhar',
    assignedStaffId: 'emp_9',
    siteVisitScheduledAt: '28 Dec 2026, 5:55 PM',
    visitHistory: [
      { date: '2026-12-20', status: 'Conducted', propertyName: 'Growmore Towers' },
      { date: '2026-12-18', status: 'Scheduled', propertyName: 'Growmore Towers' },
    ],
  };

  // Dashboard counts 1 scheduled visit
  const summary = computeDashboardScheduleSummary([leadWithPriorHistory], {
    currentUser: nituUser,
    isAdmin: false,
    dateFilter: 'All Time',
    now: nowEveningIst,
  });
  assert.equal(summary.siteVisitScheduleCount, 1);

  // getCombinedSiteVisits must NOT misclassify this as 'Conducted' or 'Missed' — it must stay 'Pending' so Site Visit Schedule shows it!
  assert.equal(isLeadMissedSiteVisit(leadWithPriorHistory, nowEveningIst), false);
  const visits = getCombinedSiteVisits({}, [leadWithPriorHistory], nowEveningIst);
  assert.equal(visits.length, 1);
  assert.equal(visits[0].status, 'Pending');
  assert.equal(visits[0].scheduledOn, '28 Dec 2026, 5:55 PM');
});
