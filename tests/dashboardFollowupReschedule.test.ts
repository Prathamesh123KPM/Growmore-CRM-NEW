import test from 'node:test';
import assert from 'node:assert/strict';
import {
  completePriorPendingFollowUps,
  hasPriorFollowUpActivity,
  resolveDashboardAgendaFollowup,
} from '../src/services/crmMetricsService';

const makeTodayDate = () => new Date('2026-12-07T11:30:00+05:30');
const makeTomorrowDate = () => new Date('2026-12-08T11:30:00+05:30');

test('resolveDashboardAgendaFollowup shows first-time follow-up scheduled for Today', () => {
  const today = makeTodayDate();
  const lead = {
    id: 'L-101',
    name: 'Shailesh Shah',
    status: 'Follow-up',
    assignedTo: 'Nitu Rajbhar',
    nextFollowUpDate: '2026-12-07 04:00 PM',
    followUpHistory: [
      {
        id: 'fup_1',
        type: 'Call',
        date: '2026-12-07',
        nextFollowUpDate: '2026-12-07 04:00 PM',
        status: 'Scheduled',
      },
    ],
  };

  assert.equal(hasPriorFollowUpActivity(lead), true);
  const res = resolveDashboardAgendaFollowup(lead, today, today);
  assert.ok(res);
  assert.equal(res.scheduledTime, '2026-12-07 04:00 PM');
});

test('completePriorPendingFollowUps resolves old non-visit follow-ups when rescheduled cleanly without touching Site Visits', () => {
  const history = [
    { id: 'f_old_call', type: 'Call', date: '2026-12-07', nextFollowUpDate: '2026-12-07 02:00 PM', status: 'Pending' },
    { id: 'f_sv', type: 'Site Visit', date: '2026-12-08', nextFollowUpDate: '2026-12-08 11:00 AM', status: 'Scheduled' },
  ];

  const cleaned = completePriorPendingFollowUps(history, {
    isSiteVisitCategory: false,
    completedAt: '2026-12-07 03:00 PM',
  });

  assert.equal(cleaned[0].status, 'Completed');
  assert.equal(cleaned[0].resolved, true);
  assert.equal(cleaned[1].status, 'Scheduled'); // Site visit untouched
});

test('rescheduled follow-up is removed from Dashboard Today Agenda whether moved to future date or later today', () => {
  const today = makeTodayDate();
  const tomorrow = makeTomorrowDate();

  // Case 1: Rescheduled to tomorrow
  const leadMovedToTomorrow = {
    id: 'L-102',
    name: 'Sushmita Dhasade',
    status: 'Follow-up',
    nextFollowUpDate: '2026-12-08 02:00 PM',
    lastFollowUp: {
      id: 'fup_new',
      status: 'Scheduled',
      nextFollowUpDate: '2026-12-08 02:00 PM',
      rescheduled: true,
    },
    followUpHistory: [
      {
        id: 'fup_new',
        type: 'Call',
        date: '2026-12-07',
        nextFollowUpDate: '2026-12-08 02:00 PM',
        status: 'Scheduled',
        rescheduledFromExisting: true,
      },
      {
        id: 'fup_old',
        type: 'Call',
        date: '2026-12-07',
        nextFollowUpDate: '2026-12-07 12:00 PM',
        status: 'Completed',
        resolved: true,
      },
    ],
  };

  assert.equal(resolveDashboardAgendaFollowup(leadMovedToTomorrow, today, today), null);

  // Case 2: Rescheduled to later today on an already follow-up lead -> still excluded from Dashboard Today Agenda
  const leadRescheduledLaterToday = {
    id: 'L-103',
    name: 'Ravi Kulkarni',
    status: 'Followup Scheduled',
    nextFollowUpDate: '2026-12-07 06:30 PM',
    lastFollowUp: {
      id: 'fup_new_today',
      status: 'Scheduled',
      nextFollowUpDate: '2026-12-07 06:30 PM',
      rescheduled: true,
    },
    followUpHistory: [
      {
        id: 'fup_new_today',
        type: 'Call',
        date: '2026-12-07',
        nextFollowUpDate: '2026-12-07 06:30 PM',
        status: 'Scheduled',
        rescheduledFromExisting: true,
      },
      {
        id: 'fup_prev_today',
        type: 'Call',
        date: '2026-12-07',
        nextFollowUpDate: '2026-12-07 11:00 AM',
        status: 'Completed',
        resolved: true,
      },
    ],
  };

  assert.equal(resolveDashboardAgendaFollowup(leadRescheduledLaterToday, today, today), null);

  // Case 3: Historical DB lead with today's call-log date while nextFollowUpDate points to tomorrow (no fallback leak)
  const legacyRescheduledLead = {
    id: 'L-104',
    name: 'Legacy Lead',
    status: 'Follow-up',
    nextFollowUpDate: '2026-12-08',
    followUpHistory: [
      { id: 'call_today', type: 'Outbound', date: '2026-12-07', status: 'Follow-up' },
    ],
  };

  assert.equal(resolveDashboardAgendaFollowup(legacyRescheduledLead, today, today), null);
  assert.ok(resolveDashboardAgendaFollowup(legacyRescheduledLead, tomorrow, today));
});

test('terminal leads like Not interested or Lost are excluded from Dashboard Agenda Followups even with dates', () => {
  const today = makeTodayDate();
  const notInterestedLead = {
    id: '1',
    name: 'Dhiraj Kumar',
    status: 'Not interested',
    nextFollowUpDate: '2026-12-07',
    followUpHistory: [{ id: 'c1', type: 'Call', date: '2026-12-07', status: 'Not interested' }],
  };

  assert.equal(resolveDashboardAgendaFollowup(notInterestedLead, today, today), null);
});
