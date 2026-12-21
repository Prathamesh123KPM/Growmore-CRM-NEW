import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildLeadFollowUpStoppedFields,
  getPendingFollowUpHistoryForNotification,
  isCallOutcomeConnected,
  isLeadEligibleForFollowUpNotification,
  shouldTriggerScheduledReminder,
  stopScheduledFollowUpReminders,
  upsertScheduledFollowUpReminder,
  SCHEDULED_REMINDERS_STORAGE_KEY,
  FOLLOWUP_RECORDS_STORAGE_KEY,
  type StorageLike,
} from '../src/utils/followUpNotificationUtils';
import {
  completePriorPendingFollowUps,
  resolveMissedLeadState,
} from '../src/services/crmMetricsService';

function createMemoryStorage(initial: Record<string, string> = {}): StorageLike {
  const store = new Map<string, string>(Object.entries(initial));
  return {
    getItem: (key: string) => (store.has(key) ? store.get(key)! : null),
    setItem: (key: string, value: string) => {
      store.set(key, value);
    },
  };
}

test('genuinely pending follow-up triggers eligibility and scheduled reminder', () => {
  const lead = {
    id: '#LD-501',
    name: 'Rohan Kulkarni',
    phone: '+91 98201 11223',
    status: 'Follow-up',
    nextFollowUpDate: '2026-12-25 11:00 AM',
    followUpNotificationStatus: 'Pending',
    lastFollowUp: {
      id: 'fup_1',
      type: 'Call',
      date: '2026-12-21',
      nextFollowUpDate: '2026-12-25 11:00 AM',
      status: 'Scheduled',
      notificationStatus: 'Pending',
    },
    followUpHistory: [
      {
        id: 'fup_1',
        type: 'Call',
        date: '2026-12-21',
        nextFollowUpDate: '2026-12-25 11:00 AM',
        status: 'Scheduled',
        notificationStatus: 'Pending',
      },
    ],
  };

  assert.equal(isLeadEligibleForFollowUpNotification(lead, '2026-12-25 11:00 AM'), true);
  assert.equal(getPendingFollowUpHistoryForNotification(lead).length, 1);

  const reminder = {
    id: 'rem_501',
    leadId: '#LD-501',
    leadName: 'Rohan Kulkarni',
    leadPhone: '+91 98201 11223',
    followUpType: 'Call',
    scheduledTime: '2026-12-25 11:00 AM',
    status: 'Pending',
    notificationStatus: 'Pending',
    notified: false,
  };
  assert.equal(shouldTriggerScheduledReminder(reminder, [lead]), true);
});

test('marking follow-up as conducted/completed stops pending notifications across lead state and storage', () => {
  const storage = createMemoryStorage({
    [SCHEDULED_REMINDERS_STORAGE_KEY]: JSON.stringify([
      {
        id: 'rem_502',
        leadId: '#LD-502',
        leadName: 'Priya Nair',
        leadPhone: '9820222334',
        followUpType: 'Call',
        scheduledTime: '2026-12-26 03:00 PM',
        status: 'Pending',
        notificationStatus: 'Pending',
        notified: false,
      },
    ]),
    [FOLLOWUP_RECORDS_STORAGE_KEY]: JSON.stringify({
      'LD-502': {
        leadId: '#LD-502',
        status: 'Pending',
        dueOn: '2026-12-26 03:00 PM',
      },
    }),
  });

  const existingLead = {
    id: '#LD-502',
    name: 'Priya Nair',
    phone: '+91 98202 22334',
    status: 'Followup Scheduled',
    nextFollowUpDate: '2026-12-26 03:00 PM',
    lastFollowUp: {
      id: 'fup_2',
      type: 'Call',
      date: '2026-12-21',
      nextFollowUpDate: '2026-12-26 03:00 PM',
      status: 'Scheduled',
    },
    followUpHistory: [
      {
        id: 'fup_2',
        type: 'Call',
        date: '2026-12-21',
        nextFollowUpDate: '2026-12-26 03:00 PM',
        status: 'Scheduled',
      },
    ],
  };

  // Staff marks follow-up completed/conducted early (on Dec 21 before Dec 26)
  const stoppedFields = buildLeadFollowUpStoppedFields(existingLead, {
    completedAt: '21 Dec 2026, 04:00 PM',
    completedBy: 'Nandani Yadav',
    status: 'Conducted',
  });
  const updatedLead = {
    ...existingLead,
    ...stoppedFields,
  };

  stopScheduledFollowUpReminders(
    {
      leadId: updatedLead.id,
      phone: updatedLead.phone,
      leadName: updatedLead.name,
      reason: 'Follow-up conducted before scheduled date',
    },
    storage
  );

  // Database lead fields reflect Stopped notification state & completed history
  assert.equal(updatedLead.followUpNotificationStatus, 'Stopped');
  assert.ok(updatedLead.followUpNotificationStoppedAt);
  assert.equal(updatedLead.nextFollowUpDate, undefined);
  assert.equal(updatedLead.lastFollowUp?.status, 'Conducted');
  assert.equal(updatedLead.lastFollowUp?.notificationStatus, 'Stopped');
  assert.equal(updatedLead.followUpHistory[0].status, 'Conducted');
  assert.equal(updatedLead.followUpHistory[0].completed, true);
  assert.equal(updatedLead.followUpHistory[0].resolved, true);
  assert.equal(updatedLead.followUpHistory[0].notificationStatus, 'Stopped');

  // Toast sources (history, nextFollowUpDate, and stored reminder) must all refuse to notify
  assert.equal(isLeadEligibleForFollowUpNotification(updatedLead, '2026-12-26 03:00 PM'), false);
  assert.equal(getPendingFollowUpHistoryForNotification(updatedLead).length, 0);

  const savedReminders = JSON.parse(storage.getItem(SCHEDULED_REMINDERS_STORAGE_KEY)!);
  assert.equal(savedReminders[0].status, 'Stopped');
  assert.equal(savedReminders[0].notificationStatus, 'Stopped');
  assert.equal(savedReminders[0].completed, true);
  assert.equal(savedReminders[0].notified, true);
  assert.equal(shouldTriggerScheduledReminder(savedReminders[0], [updatedLead]), false);

  const savedMap = JSON.parse(storage.getItem(FOLLOWUP_RECORDS_STORAGE_KEY)!);
  assert.equal(savedMap['LD-502'].notificationStatus, 'Stopped');
});

test('stale reminder record still in storage does not fire if live lead database state is already completed or terminal', () => {
  const staleReminder = {
    id: 'rem_stale',
    leadId: '#LD-503',
    leadName: 'Anil Deshmukh',
    leadPhone: '9811122233',
    followUpType: 'Call',
    scheduledTime: '2026-12-27 10:30 AM',
    notified: false,
  };

  // Scenario A: completed follow-up synced from another staff member
  const completedLead = {
    id: '#LD-503',
    name: 'Anil Deshmukh',
    phone: '9811122233',
    status: 'Prospect',
    followUpNotificationStatus: 'Stopped',
    followUpHistory: [
      {
        id: 'f_3',
        type: 'Call',
        date: '2026-12-21',
        nextFollowUpDate: '2026-12-27 10:30 AM',
        status: 'Completed',
        completed: true,
        resolved: true,
      },
    ],
  };
  assert.equal(shouldTriggerScheduledReminder(staleReminder, [completedLead]), false);

  // Scenario B: terminal stage transition via resolveMissedLeadState (Lost / Unqualified / Booked)
  const terminalLead = resolveMissedLeadState(
    {
      id: '#LD-503',
      name: 'Anil Deshmukh',
      phone: '9811122233',
      status: 'Follow-up',
      nextFollowUpDate: '2026-12-27 10:30 AM',
      followUpHistory: [
        {
          id: 'f_3',
          type: 'Call',
          date: '2026-12-21',
          nextFollowUpDate: '2026-12-27 10:30 AM',
          status: 'Scheduled',
        },
      ],
    },
    'Booked'
  );
  assert.equal(terminalLead.followUpNotificationStatus, 'Stopped');
  assert.equal(terminalLead.nextFollowUpDate, undefined);
  assert.equal(shouldTriggerScheduledReminder(staleReminder, [terminalLead]), false);
});

test('rescheduling stops old reminder and keeps only the new scheduled time active', () => {
  const storage = createMemoryStorage({
    [SCHEDULED_REMINDERS_STORAGE_KEY]: JSON.stringify([
      {
        id: 'rem_old',
        leadId: '#LD-504',
        leadName: 'Kiran Verma',
        leadPhone: '9822334455',
        followUpType: 'Call',
        scheduledTime: '2026-12-22 10:00 AM',
        status: 'Pending',
        notified: false,
      },
    ]),
  });

  const updatedHistory = completePriorPendingFollowUps(
    [
      {
        id: 'fup_old',
        type: 'Call',
        date: '2026-12-20',
        nextFollowUpDate: '2026-12-22 10:00 AM',
        status: 'Scheduled',
      },
    ],
    { isSiteVisitCategory: false, completedAt: '21 Dec 2026, 02:00 PM' }
  );

  assert.equal(updatedHistory[0].status, 'Completed');
  assert.equal(updatedHistory[0].notificationStatus, 'Stopped');

  const leadAfterReschedule = {
    id: '#LD-504',
    name: 'Kiran Verma',
    phone: '9822334455',
    status: 'Followup Scheduled',
    nextFollowUpDate: '2026-12-29 04:00 PM',
    followUpNotificationStatus: 'Pending',
    followUpHistory: [
      {
        id: 'fup_new',
        type: 'Call',
        date: '2026-12-21',
        nextFollowUpDate: '2026-12-29 04:00 PM',
        status: 'Scheduled',
        notificationStatus: 'Pending',
      },
      ...updatedHistory,
    ],
  };

  const list = upsertScheduledFollowUpReminder(
    {
      id: 'rem_new',
      leadId: '#LD-504',
      leadName: 'Kiran Verma',
      leadPhone: '9822334455',
      followUpType: 'Call',
      scheduledTime: '2026-12-29 04:00 PM',
    },
    storage
  );

  assert.equal(list.length, 2);
  assert.equal(list[0].status, 'Stopped');
  assert.equal(list[0].notified, true);
  assert.equal(list[1].status, 'Pending');
  assert.equal(list[1].notified, false);

  assert.equal(shouldTriggerScheduledReminder(list[0], [leadAfterReschedule]), false);
  assert.equal(shouldTriggerScheduledReminder(list[1], [leadAfterReschedule]), true);
  assert.deepEqual(
    getPendingFollowUpHistoryForNotification(leadAfterReschedule).map((f) => f.id),
    ['fup_new']
  );
});

test('isCallOutcomeConnected distinguishes connected interactions from unanswered attempts', () => {
  assert.equal(isCallOutcomeConnected('Call Connected'), true);
  assert.equal(isCallOutcomeConnected('Interested / Prospect'), true);
  assert.equal(isCallOutcomeConnected('Ringing - No Answer'), false);
  assert.equal(isCallOutcomeConnected('Not Picked Up'), false);
  assert.equal(isCallOutcomeConnected('Busy / Call Waiting'), false);
  assert.equal(isCallOutcomeConnected(''), false);
});
