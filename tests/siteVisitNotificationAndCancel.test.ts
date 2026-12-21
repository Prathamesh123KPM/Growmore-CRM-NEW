import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildSiteVisitOutcomeLeadUpdate,
  getPendingFollowUpHistoryForNotification,
  isLeadEligibleForFollowUpNotification,
  shouldTriggerScheduledReminder,
  stopScheduledFollowUpReminders,
  SCHEDULED_REMINDERS_STORAGE_KEY,
  type StorageLike,
} from '../src/utils/followUpNotificationUtils';
import { getLeadProgressScore } from '../src/utils/progressUtils';

function createMemoryStorage(initial: Record<string, string> = {}): StorageLike {
  const store = new Map<string, string>(Object.entries(initial));
  return {
    getItem: (key: string) => (store.has(key) ? store.get(key)! : null),
    setItem: (key: string, value: string) => {
      store.set(key, value);
    },
  };
}

function makeScheduledVisitLead() {
  return {
    id: '#LD-701',
    name: 'Meera Joshi',
    phone: '+91 98204 55667',
    status: 'Visit Scheduled',
    stage: 'Visit Scheduled',
    aiScore: 68,
    assignedStaffId: 'emp_3',
    assignedTo: 'Pooja Pandey',
    nextFollowUpDate: '2026-12-26 11:00 AM',
    siteVisitScheduledAt: '2026-12-26 11:00 AM',
    siteVisitDone: false,
    siteVisitNotificationStatus: 'Pending',
    followUpNotificationStatus: 'Pending',
    lastFollowUp: {
      id: 'fup_sv_1',
      type: 'Site Visit',
      date: '2026-12-21',
      nextFollowUpDate: '2026-12-26 11:00 AM',
      status: 'Scheduled',
      notificationStatus: 'Pending',
    },
    visitHistory: [
      {
        date: '2026-12-26 11:00 AM',
        scheduledTime: '11:00',
        propertyName: 'Casa City Boisar',
        status: 'Scheduled',
        feedback: 'Client confirmed morning visit',
      },
    ],
    followUpHistory: [
      {
        id: 'fup_sv_1',
        type: 'Site Visit',
        date: '2026-12-21',
        nextFollowUpDate: '2026-12-26 11:00 AM',
        status: 'Scheduled',
        notificationStatus: 'Pending',
      },
    ],
  };
}

test('genuinely pending scheduled site visit is eligible for visit notification', () => {
  const lead = makeScheduledVisitLead();
  const reminder = {
    id: 'rem_sv_1',
    leadId: '#LD-701',
    leadName: 'Meera Joshi',
    leadPhone: '+91 98204 55667',
    followUpType: 'Site Visit',
    scheduledTime: '2026-12-26 11:00 AM',
    status: 'Pending',
    notificationStatus: 'Pending',
    notified: false,
  };

  assert.equal(isLeadEligibleForFollowUpNotification(lead, '2026-12-26 11:00 AM', { followUpType: 'Site Visit' }), true);
  assert.equal(getPendingFollowUpHistoryForNotification(lead).length, 1);
  assert.equal(shouldTriggerScheduledReminder(reminder, [lead]), true);
});

test('marking site visit as Conducted stops all pending visit reminders cleanly', () => {
  const storage = createMemoryStorage({
    [SCHEDULED_REMINDERS_STORAGE_KEY]: JSON.stringify([
      {
        id: 'rem_sv_conduct',
        leadId: '#LD-701',
        leadName: 'Meera Joshi',
        leadPhone: '9820455667',
        followUpType: 'Site Visit',
        scheduledTime: '2026-12-26 11:00 AM',
        status: 'Pending',
        notified: false,
      },
    ]),
  });

  const lead = makeScheduledVisitLead();
  const patch = buildSiteVisitOutcomeLeadUpdate({
    lead,
    outcome: 'Conducted',
    nowFormatted: '21 Dec 2026, 04:15 PM',
    visitDoneStageName: 'Visit done',
  });
  const conductedLead = { ...lead, ...patch };

  stopScheduledFollowUpReminders(
    {
      leadId: conductedLead.id,
      phone: conductedLead.phone,
      leadName: conductedLead.name,
      followUpType: 'Site Visit',
      reason: 'Site visit marked as Conducted',
    },
    storage
  );

  assert.equal(conductedLead.status, 'Visit done');
  assert.equal(conductedLead.siteVisitDone, true);
  assert.equal(conductedLead.siteVisitScheduledAt, undefined);
  assert.equal(conductedLead.nextFollowUpDate, undefined);
  assert.equal(conductedLead.siteVisitNotificationStatus, 'Stopped');
  assert.equal(conductedLead.visitHistory[0].status, 'Conducted');
  assert.equal(conductedLead.followUpHistory[0].status, 'Completed');
  assert.equal(conductedLead.followUpHistory[0].notificationStatus, 'Stopped');

  // Must never trigger any visit notifications again
  assert.equal(isLeadEligibleForFollowUpNotification(conductedLead, '2026-12-26 11:00 AM', { followUpType: 'Site Visit' }), false);
  assert.equal(getPendingFollowUpHistoryForNotification(conductedLead).length, 0);

  const storedRems = JSON.parse(storage.getItem(SCHEDULED_REMINDERS_STORAGE_KEY)!);
  assert.equal(storedRems[0].status, 'Stopped');
  assert.equal(storedRems[0].notificationStatus, 'Stopped');
  assert.equal(storedRems[0].notified, true);
  assert.equal(shouldTriggerScheduledReminder(storedRems[0], [conductedLead]), false);
});

test('cancelling a site visit stops pending notifications and preserves lead score and lead stage', () => {
  const storage = createMemoryStorage({
    [SCHEDULED_REMINDERS_STORAGE_KEY]: JSON.stringify([
      {
        id: 'rem_sv_cancel',
        leadId: '#LD-701',
        leadName: 'Meera Joshi',
        leadPhone: '9820455667',
        followUpType: 'Site Visit',
        scheduledTime: '2026-12-26 11:00 AM',
        status: 'Pending',
        notified: false,
      },
    ]),
  });

  const leadBefore = makeScheduledVisitLead();
  const scoreBefore = getLeadProgressScore(leadBefore.status);
  assert.equal(scoreBefore, 50);

  const patch = buildSiteVisitOutcomeLeadUpdate({
    lead: leadBefore,
    outcome: 'Cancelled',
    nowFormatted: '21 Dec 2026, 04:20 PM',
    reason: 'Client Postponed',
    targetStageOverride: 'Keep Current Stage',
  });
  const cancelledLead = { ...leadBefore, ...patch };

  stopScheduledFollowUpReminders(
    {
      leadId: cancelledLead.id,
      phone: cancelledLead.phone,
      leadName: cancelledLead.name,
      followUpType: 'Site Visit',
      reason: 'Site visit cancelled',
    },
    storage
  );

  // Stage & scores must NOT drop or change automatically on cancellation
  assert.equal(cancelledLead.status, 'Visit Scheduled');
  assert.equal(cancelledLead.stage, 'Visit Scheduled');
  assert.equal(cancelledLead.aiScore, 68);
  assert.equal(getLeadProgressScore(cancelledLead.status), scoreBefore);

  // Visit status and notifications must be Cancelled / Stopped
  assert.equal(cancelledLead.visitHistory[0].status, 'Cancelled');
  assert.equal(cancelledLead.followUpHistory[0].status, 'Cancelled');
  assert.equal(cancelledLead.followUpHistory[0].notificationStatus, 'Stopped');
  assert.equal(cancelledLead.siteVisitScheduledAt, undefined);
  assert.equal(cancelledLead.nextFollowUpDate, undefined);
  assert.equal(cancelledLead.siteVisitNotificationStatus, 'Stopped');
  assert.equal(cancelledLead.followUpNotificationStatus, 'Stopped');

  // Notifications must never fire again
  assert.equal(isLeadEligibleForFollowUpNotification(cancelledLead, '2026-12-26 11:00 AM', { followUpType: 'Site Visit' }), false);
  assert.equal(isLeadEligibleForFollowUpNotification(cancelledLead, '2026-12-26 11:00 AM'), false);
  assert.equal(getPendingFollowUpHistoryForNotification(cancelledLead).length, 0);

  const storedRems = JSON.parse(storage.getItem(SCHEDULED_REMINDERS_STORAGE_KEY)!);
  assert.equal(storedRems[0].status, 'Stopped');
  assert.equal(storedRems[0].notified, true);
  assert.equal(shouldTriggerScheduledReminder(storedRems[0], [cancelledLead]), false);
});

test('cancelling a visit on an Opportunity lead keeps Opportunity stage and 40% score intact', () => {
  const leadBefore = {
    ...makeScheduledVisitLead(),
    status: 'Opportunity',
    stage: 'Opportunity',
    aiScore: 74,
  };
  const patch = buildSiteVisitOutcomeLeadUpdate({
    lead: leadBefore,
    outcome: 'Cancelled',
    reason: 'Client Busy',
  });
  const cancelledLead = { ...leadBefore, ...patch };

  assert.equal(cancelledLead.status, 'Opportunity');
  assert.equal(cancelledLead.stage, 'Opportunity');
  assert.equal(cancelledLead.aiScore, 74);
  assert.equal(getLeadProgressScore(cancelledLead.status), 40);
  assert.equal(cancelledLead.siteVisitNotificationStatus, 'Stopped');
});
