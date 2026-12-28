import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import type { Lead } from '../src/types';
import {
  isDateExceeded,
  isDueBeforeNowIST,
  isScheduledForTargetDate,
} from '../src/utils/dateUtils';
import { computeDashboardScheduleSummary } from '../src/utils/dashboardScheduleSummaryUtils';
import {
  getTodayFollowupsMetric,
  getMissedFollowupsMetric,
  isOverdueFollowup,
  rolloverEndOfDayMissedTasks,
} from '../src/services/crmMetricsService';
import {
  getCombinedSiteVisits,
  isLeadMissedSiteVisit,
} from '../src/services/siteVisitsService';
import { getCombinedFollowups } from '../src/pages/conversations/ConversationsPages';
import { buildServerSyncLeadPayload } from '../src/firebaseSync';

function makeBaseLead(overrides: Record<string, any>): Lead {
  return {
    id: overrides.id || 'lead_test_1',
    name: overrides.name || 'Test Lead',
    email: overrides.email || 'test@example.com',
    phone: overrides.phone || '9876543210',
    city: overrides.city || 'Boisar',
    source: overrides.source || 'Manual Entry',
    status: overrides.status || 'Prospect',
    propertyType: overrides.propertyType || '1 BHK',
    budget: overrides.budget || '25 L',
    priority: overrides.priority || 'High',
    createdDate: overrides.createdDate || '2026-12-28',
    projectInterested: overrides.projectInterested || 'Growmore Towers',
    assignedStaffId: overrides.assignedStaffId || 'emp_1',
    assignedTo: overrides.assignedTo || 'Pooja Pandey',
    notes: overrides.notes || '',
    visitHistory: overrides.visitHistory || [],
    followUpHistory: overrides.followUpHistory || [],
    ...overrides,
  } as Lead;
}

// Same-day IST evening (17:30 IST on 2026-12-28)
const SAME_DAY_EVENING_IST = new Date('2026-12-28T17:30:00+05:30');
// Past midnight into next IST day (00:05 IST on 2026-12-29)
const NEXT_DAY_EARLY_IST = new Date('2026-12-29T00:05:00+05:30');

test('Tasks scheduled earlier today remain pending until end of day (23:59:59 IST)', () => {
  // Follow-up at 10:00 AM today while clock is 17:30 IST today
  assert.equal(
    isDueBeforeNowIST('2026-12-28', '10:00 AM', '2026-12-28 10:00', SAME_DAY_EVENING_IST),
    false
  );
  assert.equal(isDateExceeded('2026-12-28 10:00', SAME_DAY_EVENING_IST), false);
  assert.equal(isScheduledForTargetDate('2026-12-28 10:00', SAME_DAY_EVENING_IST), true);

  // Yesterday's uncompleted task IS overdue/exceeded
  assert.equal(
    isDueBeforeNowIST('2026-12-27', '10:00 AM', '2026-12-27 10:00', SAME_DAY_EVENING_IST),
    true
  );
  assert.equal(isDateExceeded('2026-12-27 10:00', SAME_DAY_EVENING_IST), true);

  // Once end of day passes (2026-12-29 00:05 IST), 2026-12-28 10:00 becomes overdue
  assert.equal(
    isDueBeforeNowIST('2026-12-28', '10:00 AM', '2026-12-28 10:00', NEXT_DAY_EARLY_IST),
    true
  );
  assert.equal(isDateExceeded('2026-12-28 10:00', NEXT_DAY_EARLY_IST), true);
});

test('Shows today scheduled follow-ups & site visits across all employees and drops pending count when completed', () => {
  const fuEmp1 = makeBaseLead({
    id: 'fu_today_emp1',
    name: 'Lead FU Emp1',
    phone: '9876543211',
    branch: 'Boisar',
    assignedTo: 'Pooja Pandey',
    assignedStaffId: 'emp_pooja',
    status: 'Followup Scheduled',
    nextFollowUpDate: '2026-12-28 10:00',
    followUpHistory: [
      {
        id: 'fh_1',
        nextFollowUpDate: '2026-12-28',
        scheduledTime: '10:00 AM',
        status: 'Pending',
        assignedTo: 'Pooja Pandey',
        note: 'Morning call',
      },
    ],
  });

  const fuEmp2 = makeBaseLead({
    id: 'fu_today_emp2',
    name: 'Lead FU Emp2',
    phone: '9876543212',
    branch: 'Virar',
    assignedTo: 'Arvind Sharma',
    assignedStaffId: 'emp_arvind',
    status: 'Prospect',
    nextFollowUpDate: '2026-12-28 16:30',
    followUpHistory: [
      {
        id: 'fh_2',
        nextFollowUpDate: '2026-12-28',
        scheduledTime: '04:30 PM',
        status: 'Pending',
        assignedTo: 'Arvind Sharma',
        note: 'Afternoon follow-up',
      },
    ],
  });

  const svEmp3 = makeBaseLead({
    id: 'sv_today_emp3',
    name: 'Lead SV Emp3',
    phone: '9876543213',
    branch: 'Palghar',
    assignedTo: 'Shubham Varma',
    assignedStaffId: 'emp_shubham',
    status: 'Visit Scheduled',
    siteVisitScheduledAt: '2026-12-28 11:00',
    visitHistory: [
      {
        id: 'vh_1',
        date: '2026-12-28',
        time: '11:00 AM',
        status: 'Scheduled',
        property: 'Growmore Towers',
        assignedTo: 'Shubham Varma',
      },
    ],
  });

  const initialLeads: Lead[] = [fuEmp1, fuEmp2, svEmp3];

  // Dashboard schedule summary shows all today's pending tasks across all employees even at 17:30 IST
  const initialSummary = computeDashboardScheduleSummary(initialLeads, {
    isAdmin: true,
    dateFilter: 'Today',
    now: SAME_DAY_EVENING_IST,
  });
  assert.equal(initialSummary.followUpCount, 2);
  assert.equal(initialSummary.siteVisitScheduleCount, 1);

  const initialTodayFups = getTodayFollowupsMetric(initialLeads, {
    userRole: 'Admin',
    now: SAME_DAY_EVENING_IST,
  });
  assert.equal(initialTodayFups.count, 2);

  // Neither should appear in Missed yet on 2026-12-28 17:30 IST
  assert.equal(
    getMissedFollowupsMetric(initialLeads, { userRole: 'Admin', now: SAME_DAY_EVENING_IST }).count,
    0
  );
  assert.equal(isLeadMissedSiteVisit(svEmp3, SAME_DAY_EVENING_IST), false);

  // Site Visits list uses live `now` and returns today's scheduled visit across all employees
  const combinedVisits = getCombinedSiteVisits({}, initialLeads, SAME_DAY_EVENING_IST);
  assert.equal(combinedVisits.filter((v) => ['Pending', 'Scheduled'].includes(v.status)).length, 1);

  // Follow-ups list selects latest/active follow-up record (even when older history exists)
  const fuWithHistory = makeBaseLead({
    ...fuEmp1,
    followUpHistory: [
      {
        id: 'fh_new',
        nextFollowUpDate: '2026-12-28',
        scheduledTime: '06:00 PM',
        status: 'Pending',
        assignedTo: 'Pooja Pandey',
        note: 'Latest scheduled call',
      },
      {
        id: 'fh_old',
        nextFollowUpDate: '2026-12-20',
        scheduledTime: '11:00 AM',
        status: 'Conducted',
        completed: true,
        assignedTo: 'Pooja Pandey',
        note: 'Previous call',
      },
    ],
  });
  const combinedFups = getCombinedFollowups({}, [fuWithHistory, fuEmp2]);
  assert.equal(combinedFups.length, 2);
  const firstCombined = combinedFups.find((f) => f.rawLeadId === 'fu_today_emp1');
  assert.ok(firstCombined);
  assert.equal(firstCombined.status, 'Pending');
  assert.equal(firstCombined.time, '06:00 PM');

  // Now employee completes 1 follow-up and 1 site visit -> pending count drops immediately
  const completedFu1 = makeBaseLead({
    ...fuEmp1,
    status: 'Prospect',
    nextFollowUpDate: undefined,
    followUpNotificationStatus: 'Stopped',
    followUpHistory: [
      {
        id: 'fh_1',
        nextFollowUpDate: '2026-12-28',
        scheduledTime: '10:00 AM',
        status: 'Conducted',
        completed: true,
        resolved: true,
        assignedTo: 'Pooja Pandey',
      },
    ],
  });
  const conductedSv3 = makeBaseLead({
    ...svEmp3,
    status: 'Site Visit done',
    siteVisitDone: true,
    siteVisitNotificationStatus: 'Stopped',
    siteVisitScheduledAt: undefined,
    visitHistory: [
      {
        id: 'vh_1',
        date: '2026-12-28',
        time: '11:00 AM',
        status: 'Conducted',
        property: 'Growmore Towers',
        assignedTo: 'Shubham Varma',
      },
    ],
  });

  const afterCompletionLeads = [completedFu1, fuEmp2, conductedSv3];
  const afterSummary = computeDashboardScheduleSummary(afterCompletionLeads, {
    isAdmin: true,
    dateFilter: 'Today',
    now: SAME_DAY_EVENING_IST,
  });
  assert.equal(afterSummary.followUpCount, 1);
  assert.equal(afterSummary.siteVisitScheduleCount, 0);
  assert.equal(
    getTodayFollowupsMetric(afterCompletionLeads, { userRole: 'Admin', now: SAME_DAY_EVENING_IST }).count,
    1
  );

  // Server sync payload keeps explicit null so server deletes cleared nextFollowUpDate / siteVisitScheduledAt
  const payloadFu1 = buildServerSyncLeadPayload(completedFu1 as any);
  assert.equal(payloadFu1.nextFollowUpDate, null);
  const payloadSv3 = buildServerSyncLeadPayload(conductedSv3 as any);
  assert.equal(payloadSv3.siteVisitScheduledAt, null);
});

test('End-of-day rollover moves uncompleted follow-ups & site visits into Missed bucket idempotently', () => {
  const uncompletedFollowup = makeBaseLead({
    id: 'eod_fu_pending',
    name: 'Pending EOD Followup',
    status: 'Followup Scheduled',
    nextFollowUpDate: '2026-12-28 16:00',
    followUpHistory: [
      {
        id: 'fh_eod',
        nextFollowUpDate: '2026-12-28',
        scheduledTime: '04:00 PM',
        status: 'Pending',
        assignedTo: 'Pooja Pandey',
      },
    ],
    lastFollowUp: {
      id: 'fh_eod',
      nextFollowUpDate: '2026-12-28',
      scheduledTime: '04:00 PM',
      status: 'Pending',
    },
  });

  const uncompletedVisit = makeBaseLead({
    id: 'eod_sv_pending',
    name: 'Pending EOD Visit',
    status: 'Visit Scheduled',
    siteVisitScheduledAt: '2026-12-28 15:00',
    visitHistory: [
      {
        id: 'vh_eod',
        date: '2026-12-28',
        time: '03:00 PM',
        status: 'Scheduled',
        property: 'Growmore Heights',
      },
    ],
  });

  const completedToday = makeBaseLead({
    id: 'eod_fu_done',
    name: 'Already Completed Followup',
    status: 'Prospect',
    followUpHistory: [
      {
        id: 'fh_done',
        nextFollowUpDate: '2026-12-28',
        scheduledTime: '11:00 AM',
        status: 'Conducted',
        completed: true,
        resolved: true,
      },
    ],
  });

  // Before midnight (same day): zero rollover
  const beforeMidnight = rolloverEndOfDayMissedTasks(
    [uncompletedFollowup, uncompletedVisit, completedToday],
    SAME_DAY_EVENING_IST
  );
  assert.equal(beforeMidnight.rolledOverCount, 0);
  assert.equal(beforeMidnight.updatedLeads.length, 0);

  // After midnight (next day 00:05 IST): uncompleted tasks move to Missed bucket, completed remains untouched
  const afterMidnight = rolloverEndOfDayMissedTasks(
    [uncompletedFollowup, uncompletedVisit, completedToday],
    NEXT_DAY_EARLY_IST
  );
  assert.equal(afterMidnight.rolledOverCount, 2);

  const rolledFu = afterMidnight.updatedLeads.find((l) => l.id === 'eod_fu_pending');
  const rolledSv = afterMidnight.updatedLeads.find((l) => l.id === 'eod_sv_pending');
  assert.ok(rolledFu);
  assert.ok(rolledSv);
  assert.equal(rolledFu.status, 'Missed Followup');
  assert.equal(rolledFu.followUpHistory[0].status, 'Missed');
  assert.equal((rolledFu.lastFollowUp as any).status, 'Missed');
  assert.equal(rolledSv.status, 'Missed Site Visit');
  assert.equal(rolledSv.visitHistory[0].status, 'Missed');

  // Verify dashboard missed metrics include the rolled-over tasks and today's count drops to 0
  const allAfterRollover = [rolledFu, rolledSv, completedToday];
  assert.equal(
    getTodayFollowupsMetric(allAfterRollover, { userRole: 'Admin', now: NEXT_DAY_EARLY_IST }).count,
    0
  );
  assert.equal(
    getMissedFollowupsMetric(allAfterRollover, { userRole: 'Admin', now: NEXT_DAY_EARLY_IST }).count,
    1
  );
  assert.equal(isLeadMissedSiteVisit(rolledSv, NEXT_DAY_EARLY_IST), true);
  assert.equal(
    isOverdueFollowup({ ...rolledFu.followUpHistory[0], lead: rolledFu }, NEXT_DAY_EARLY_IST),
    true
  );

  // Second run at same timestamp is strictly idempotent (0 new updates)
  const secondRun = rolloverEndOfDayMissedTasks(allAfterRollover, NEXT_DAY_EARLY_IST);
  assert.equal(secondRun.rolledOverCount, 0);
});

test('Server and Conversations/Dashboard UI wire end-of-day rollover, null deletion, and real-time Today summary', () => {
  const serverSource = fs.readFileSync(path.resolve(process.cwd(), 'server.ts'), 'utf8');
  assert.match(serverSource, /rolloverEndOfDayMissedTasks/);
  assert.match(serverSource, /runEndOfDayMissedRolloverJob/);
  assert.match(serverSource, /LEADS_BATCH_UPDATED/);
  assert.match(serverSource, /delete merged\.nextFollowUpDate/);
  assert.match(serverSource, /delete merged\.siteVisitScheduledAt/);

  const convSource = fs.readFileSync(
    path.resolve(process.cwd(), 'src/pages/conversations/ConversationsPages.tsx'),
    'utf8'
  );
  assert.match(convSource, /liveNowMs/);
  assert.match(convSource, /Today&apos;s Scheduled Follow-ups \(Pending\)/);
  assert.match(convSource, /Today&apos;s Scheduled Visits \(Pending\)/);
});
