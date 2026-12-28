import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildTerminalLeadStageCleanupPatch,
  isLeadBookedOrTerminalForFollowUp,
  isLeadEligibleForFollowUpNotification,
  isLockedTerminalLeadStage,
  shouldTriggerScheduledReminder,
  stopScheduledFollowUpReminders,
  upsertScheduledFollowUpReminder,
  SCHEDULED_REMINDERS_STORAGE_KEY,
  type StorageLike,
} from '../src/utils/followUpNotificationUtils';
import { canAuthorizedUserChangeTerminalStage } from '../src/auth/permissionService';
import { handleReengagedLeadIngestion } from '../src/utils/reengagedUtils';
import { deduplicateIncomingLead } from '../src/utils/leadDedupeAndMergeUtils';
import { processSequentialLeadEscalations, process15MinuteUnassignedLeads } from '../src/leadRouting';
import {
  getMissedFollowupsMetric,
  getTodayFollowupsMetric,
  getUpcomingFollowupsMetric,
  hasFutureActivity,
  resolveMissedLeadState,
} from '../src/services/crmMetricsService';
import { computeDashboardScheduleSummary } from '../src/utils/dashboardScheduleSummaryUtils';
import { getCombinedSiteVisits } from '../src/services/siteVisitsService';
import { getCombinedFollowups } from '../src/pages/conversations/ConversationsPages';
import type { Lead, LeadStatus, Staff } from '../src/types';

function createMemoryStorage(initial: Record<string, string> = {}): StorageLike {
  const store = new Map<string, string>(Object.entries(initial));
  return {
    getItem: (key: string) => (store.has(key) ? store.get(key)! : null),
    setItem: (key: string, value: string) => {
      store.set(key, value);
    },
  };
}

const ADMIN_USER: Staff = {
  id: 'emp_1',
  name: 'Sandeep Sharma',
  email: 'sandeep@growmore.com',
  role: 'Super Admin',
  phone: '9820000001',
  status: 'Active',
  salesTarget: 10000000,
  salesAchieved: 0,
  location: 'Company HQ',
};

const BOISAR_HEAD: Staff = {
  id: 'emp_head_boisar',
  name: 'Pooja Pandey',
  email: 'pooja.pandey@growmore.com',
  role: 'Branch Head',
  phone: '9820000002',
  status: 'Active',
  salesTarget: 5000000,
  salesAchieved: 0,
  location: 'Boisar',
};

const VIRAR_HEAD: Staff = {
  id: 'emp_head_virar',
  name: 'Arvind Sharma',
  email: 'arvind.sharma@growmore.com',
  role: 'Branch Head',
  phone: '9820000003',
  status: 'Active',
  salesTarget: 5000000,
  salesAchieved: 0,
  location: 'Virar',
};

const BOISAR_EXEC: Staff = {
  id: 'emp_exec_boisar',
  name: 'Nitu Rajbhar',
  email: 'nitu@growmore.com',
  role: 'Sales Executive',
  phone: '9820000004',
  status: 'Active',
  salesTarget: 2500000,
  salesAchieved: 0,
  location: 'Boisar',
};

const ALL_STAFF = [ADMIN_USER, BOISAR_HEAD, VIRAR_HEAD, BOISAR_EXEC];

function makeBaseLead(overrides: Partial<Lead> = {}): Lead {
  return {
    id: 'ld_1',
    name: 'Test Client',
    phone: '+91 98201 55501',
    email: 'client@example.com',
    source: 'Meta Ads',
    projectInterested: 'Super Home Virar',
    propertyType: '2 BHK',
    budget: '45L',
    requirement: '2 BHK',
    status: 'Follow-up',
    priority: 'High',
    assignedTo: 'Nitu Rajbhar',
    assignedStaffId: 'emp_exec_boisar',
    branch: 'Boisar',
    city: 'Boisar',
    createdDate: '2026-12-20',
    notes: '',
    nextFollowUpDate: '2026-12-27 11:00 AM',
    followUpNotificationStatus: 'Pending',
    visitHistory: [],
    followUpHistory: [
      {
        id: 'fup_active_1',
        type: 'Call',
        date: '2026-12-26',
        nextFollowUpDate: '2026-12-27 11:00 AM',
        status: 'Scheduled',
        notificationStatus: 'Pending',
        notes: 'Discuss floor plan',
      },
    ],
    ...overrides,
  };
}

test('Unqualified, Lost, and Booking leads are completely excluded from follow-up lists, overrides, and dashboard metrics', () => {
  const now = new Date('2026-12-26T06:00:00.000Z'); // IST Dec 26 11:30 AM
  const activeToday = makeBaseLead({
    id: 'ld_active',
    name: 'Active Followup Lead',
    phone: '+91 98201 11111',
    status: 'Follow-up',
    nextFollowUpDate: '2026-12-26 04:00 PM',
    followUpHistory: [
      {
        id: 'fup_act',
        type: 'Call',
        date: '2026-12-26',
        nextFollowUpDate: '2026-12-26 04:00 PM',
        status: 'Pending',
        notificationStatus: 'Pending',
        notes: 'Callback today',
      },
    ],
  });
  const unqualifiedLead = makeBaseLead({
    id: 'ld_unq',
    name: 'Unqualified Lead',
    phone: '+91 98201 22222',
    status: 'Unqualified',
    stage: 'Unqualified',
    nextFollowUpDate: '2026-12-26 04:00 PM',
  });
  const lostLead = makeBaseLead({
    id: 'ld_lost',
    name: 'Lost Lead',
    phone: '+91 98201 33333',
    status: 'Lost',
    stage: 'Lost',
    nextFollowUpDate: '2026-12-25 10:00 AM',
  });
  const bookingLead = makeBaseLead({
    id: 'ld_bk1',
    name: 'Booking Stage Lead',
    phone: '+91 98201 44444',
    status: 'Booking' as LeadStatus,
    stage: 'Booking',
    nextFollowUpDate: '2026-12-27 12:00 PM',
  });
  const bookingDoneLead = makeBaseLead({
    id: 'ld_bk2',
    name: 'Booking Done Lead',
    phone: '+91 98201 55555',
    status: 'Booking Done' as LeadStatus,
    stage: 'Booking Done',
    bookingApprovalStatus: 'Approved',
    nextFollowUpDate: '2026-12-27 02:00 PM',
  });

  const allLeads = [activeToday, unqualifiedLead, lostLead, bookingLead, bookingDoneLead];

  // Even stale browser overrides in growmore_followup_records_v1 must not resurrect terminal leads
  const staleOverrides = {
    ld_unq: { leadId: 'ld_unq', leadName: 'Unqualified Lead', phone: '+91 98201 22222', status: 'Pending', dueOn: '2026-12-26 04:00 PM' },
    ld_lost: { leadId: 'ld_lost', leadName: 'Lost Lead', phone: '+91 98201 33333', status: 'Pending', dueOn: '2026-12-26 04:00 PM' },
    ld_bk1: { leadId: 'ld_bk1', leadName: 'Booking Stage Lead', phone: '+91 98201 44444', status: 'Pending', dueOn: '2026-12-27 12:00 PM' },
  };

  const combined = getCombinedFollowups(staleOverrides, allLeads);
  assert.equal(combined.length, 1);
  assert.equal(combined[0].leadName, 'Active Followup Lead');

  const todayMetric = getTodayFollowupsMetric(allLeads, { currentUser: ADMIN_USER, now });
  assert.equal(todayMetric.count, 1);

  const upcomingMetric = getUpcomingFollowupsMetric(allLeads, { currentUser: ADMIN_USER, now });
  assert.equal(upcomingMetric.count, 1);
  assert.equal(upcomingMetric.leads[0]?.id, 'ld_active');

  const missedMetric = getMissedFollowupsMetric(allLeads, { currentUser: ADMIN_USER, now });
  assert.equal(missedMetric.count, 0);

  const scheduleSummary = computeDashboardScheduleSummary(allLeads, { now });
  assert.equal(scheduleSummary.followUpCount, 1);

  assert.equal(hasFutureActivity(unqualifiedLead, now), false);
  assert.equal(hasFutureActivity(lostLead, now), false);
  assert.equal(hasFutureActivity(bookingLead, now), false);
  assert.equal(hasFutureActivity(bookingDoneLead, now), false);
});

test('No follow-up reminders or notifications fire for Unqualified, Lost, or Booking leads', () => {
  const storage = createMemoryStorage();
  const pendingLead = makeBaseLead({
    id: 'ld_notif_1',
    nextFollowUpDate: '2026-12-27 03:00 PM',
  });

  const savedReminders = upsertScheduledFollowUpReminder(
    {
      leadId: pendingLead.id,
      leadName: pendingLead.name,
      phone: pendingLead.phone,
      followUpType: 'Call',
      followUpDate: '2026-12-27',
      followUpTime: '15:00',
      scheduledTime: '2026-12-27 03:00 PM',
      scheduledDateTime: '2026-12-27 03:00 PM',
      targetTimestamp: Date.now() + 60 * 60 * 1000,
    },
    storage
  );
  const reminder = savedReminders[savedReminders.length - 1];
  assert.equal(shouldTriggerScheduledReminder(reminder, [pendingLead]), true);

  for (const terminalStage of ['Unqualified', 'Lost', 'Booking', 'Booked', 'Booking Done']) {
    const terminalLead = { ...pendingLead, status: terminalStage, stage: terminalStage };
    assert.equal(isLeadBookedOrTerminalForFollowUp(terminalLead), true, `${terminalStage} must be terminal`);
    assert.equal(
      isLeadEligibleForFollowUpNotification(terminalLead, '2026-12-27 03:00 PM'),
      false,
      `Notification eligibility must be false for ${terminalStage}`
    );
    assert.equal(
      shouldTriggerScheduledReminder(reminder, [terminalLead]),
      false,
      `Scheduled reminder must be blocked for ${terminalStage}`
    );
  }

  // Transition cleanup stops reminders and clears stale follow-up/visit dates
  const stopResult = stopScheduledFollowUpReminders(
    {
      leadId: pendingLead.id,
      phone: pendingLead.phone,
      leadName: pendingLead.name,
      reason: 'Lead transitioned to Lost',
    },
    storage
  );
  assert.equal(stopResult.filter((r: any) => r.status === 'Stopped').length, 1);

  const cleaned = resolveMissedLeadState(
    {
      ...pendingLead,
      status: 'Lost',
      stage: 'Lost',
      scheduledDate: '2026-12-27',
      followUpDate: '2026-12-27',
      siteVisitScheduledAt: '2026-12-28 11:00 AM',
    } as Lead,
    'Lost'
  );
  const cleanupPatch = buildTerminalLeadStageCleanupPatch(cleaned, 'Lost');
  assert.equal(cleaned.nextFollowUpDate, undefined);
  assert.equal((cleaned as any).scheduledDate, undefined);
  assert.equal((cleaned as any).followUpDate, undefined);
  assert.equal(cleaned.siteVisitScheduledAt, undefined);
  assert.equal(cleaned.followUpNotificationStatus, 'Stopped');
  assert.equal(cleaned.siteVisitNotificationStatus, 'Stopped');
  assert.equal(cleanupPatch.followUpNotificationStatus, 'Stopped');
  assert.equal(cleanupPatch.siteVisitNotificationStatus, 'Stopped');
  assert.equal(cleanupPatch.followUpHistory.every((h: any) => h.notificationStatus === 'Stopped' && h.resolved === true), true);
  const persistedReminders = JSON.parse(storage.getItem(SCHEDULED_REMINDERS_STORAGE_KEY) || '[]');
  assert.equal(persistedReminders[0].status, 'Stopped');
});

test('Locked terminal stage permissions block automation and unauthorized staff, while allowing Admin and own-branch Branch Head', () => {
  const boisarLostLead = makeBaseLead({ status: 'Lost', stage: 'Lost', branch: 'Boisar' });
  const boisarUnqualifiedLead = makeBaseLead({ status: 'Unqualified', stage: 'Unqualified', branch: 'Boisar' });
  const boisarBookingLead = makeBaseLead({ status: 'Booking' as LeadStatus, stage: 'Booking', branch: 'Boisar' });

  assert.equal(isLockedTerminalLeadStage(boisarLostLead), true);
  assert.equal(isLockedTerminalLeadStage(boisarUnqualifiedLead), true);
  assert.equal(isLockedTerminalLeadStage(boisarBookingLead), true);

  // Automation / system (!user) cannot revert Lost/Unqualified/Booking back to Prospect
  assert.equal(canAuthorizedUserChangeTerminalStage(null, boisarLostLead, 'Prospect', ALL_STAFF).allowed, false);
  assert.equal(canAuthorizedUserChangeTerminalStage(null, boisarUnqualifiedLead, 'Follow-up', ALL_STAFF).allowed, false);
  assert.equal(canAuthorizedUserChangeTerminalStage(null, boisarBookingLead, 'Visit Scheduled', ALL_STAFF).allowed, false);

  // Regular Sales Executive cannot override Lost/Unqualified/Booking stages
  assert.equal(canAuthorizedUserChangeTerminalStage(BOISAR_EXEC, boisarLostLead, 'Prospect', ALL_STAFF).allowed, false);
  assert.equal(canAuthorizedUserChangeTerminalStage(BOISAR_EXEC, boisarUnqualifiedLead, 'Follow-up', ALL_STAFF).allowed, false);
  assert.equal(canAuthorizedUserChangeTerminalStage(BOISAR_EXEC, boisarBookingLead, 'Prospect', ALL_STAFF).allowed, false);

  // Other Branch Head cannot override Boisar terminal leads
  assert.equal(canAuthorizedUserChangeTerminalStage(VIRAR_HEAD, boisarLostLead, 'Prospect', ALL_STAFF).allowed, false);

  // Own Branch Head & Super Admin CAN explicitly change terminal stage
  assert.equal(canAuthorizedUserChangeTerminalStage(BOISAR_HEAD, boisarLostLead, 'Prospect', ALL_STAFF).allowed, true);
  assert.equal(canAuthorizedUserChangeTerminalStage(ADMIN_USER, boisarLostLead, 'Prospect', ALL_STAFF).allowed, true);
  assert.equal(canAuthorizedUserChangeTerminalStage(ADMIN_USER, boisarUnqualifiedLead, 'Opportunity', ALL_STAFF).allowed, true);
  assert.equal(canAuthorizedUserChangeTerminalStage(ADMIN_USER, boisarBookingLead, 'Cancelled', ALL_STAFF).allowed, true);
});

test('Re-engagement, phone deduplication, and routing escalations never revert Unqualified, Lost, or Booking leads', () => {
  for (const stage of ['Lost', 'Unqualified', 'Booking']) {
    const terminalLead = makeBaseLead({
      id: `ld_${stage.toLowerCase()}`,
      phone: '+91 98201 77777',
      status: stage as LeadStatus,
      stage,
      subStatus: undefined,
      assignedTo: 'Unassigned',
      assignedStaffId: 'unassigned',
      routedRuleId: 'rule_seq_1',
      whatsappContacted: false,
      createdDate: '2026-12-20',
      fetchedAt: '2026-12-20T06:00:00.000Z',
      routedAtMs: Date.now() - 3 * 60 * 60 * 1000,
    });

    // 1. Re-engagement ingestion preserves terminal stage
    const reengaged = handleReengagedLeadIngestion(terminalLead, {
      source: 'Meta Ads',
      campaign: 'Winter Campaign',
      projectInterested: 'Super Home Virar',
    });
    assert.equal(reengaged.status, stage);
    assert.equal(reengaged.stage, stage);

    // 2. Meta Ads phone deduplication preserves terminal stage & does not flip subStatus to 'Warm'
    const deduped = deduplicateIncomingLead(
      makeBaseLead({
        id: 'ld_incoming_new',
        phone: '+91 98201 77777',
        leadgenId: 'lg_unique_999',
        status: 'New Lead',
      }),
      [terminalLead]
    );
    assert.equal(deduped.action, 'RE_ENQUIRY_ATTACHED');
    assert.equal(deduped.lead.status, stage);
    assert.equal(deduped.lead.subStatus, undefined);

    // 3. 15-min unassigned SLA & sequential escalation leave terminal leads untouched
    const rule = {
      id: 'rule_seq_1',
      routeName: 'Seq Virar',
      projectName: 'Super Home Virar',
      campaignOrProject: 'Meta Ads',
      leadSource: 'Meta Ads',
      assignedStaffId: 'emp_exec_boisar',
      assignedStaffName: 'Nitu Rajbhar',
      assignedStaffIds: ['emp_exec_boisar', 'emp_head_boisar'],
      intervalMinutes: 10,
      status: 'Active' as const,
    };
    const slaResult = process15MinuteUnassignedLeads([terminalLead], [rule], Date.now(), ALL_STAFF);
    assert.equal(slaResult.assignedCount, 0);
    assert.equal(slaResult.updatedLeads[0].status, stage);

    const escResult = processSequentialLeadEscalations([terminalLead], [rule]);
    assert.equal(escResult.hasChanges, false);
    assert.equal(escResult.updatedLeads[0].status, stage);
  }
});

test('Moving any lead to Lost or Unqualified clears all scheduled follow-ups & site visits from Today counts and pending lists across employees while retaining CRM history', () => {
  const nowIst = new Date('2026-12-28T17:30:00+05:30');
  const todayStr = '2026-12-28';

  for (const terminalStage of ['Lost', 'Unqualified'] as const) {
    const activeLeadWithBothTasks = makeBaseLead({
      id: `ld_term_cleanup_${terminalStage.toLowerCase()}`,
      name: `Lead ${terminalStage}`,
      phone: '+91 98201 88899',
      branch: 'Boisar',
      assignedTo: 'Nitu Rajbhar',
      assignedStaffId: 'emp_exec_boisar',
      status: 'Visit Scheduled',
      stage: 'Visit Scheduled',
      nextFollowUpDate: `${todayStr} 18:00`,
      siteVisitScheduledAt: `${todayStr} 16:30`,
      followUpNotificationStatus: 'Pending',
      siteVisitNotificationStatus: 'Pending',
      notes: 'Original client requirement note',
      changeLogs: [
        {
          id: 'log_prior',
          timestamp: '2026-12-27 11:00 AM',
          user: 'Nitu Rajbhar',
          role: 'Sales Executive',
          action: 'Site Visit Scheduled',
          details: 'Scheduled visit for Dec 28.',
        },
      ],
      followUpHistory: [
        {
          id: 'fup_old_done',
          date: '2026-12-26',
          scheduledTime: '11:00 AM',
          notes: 'Initial intro call',
          status: 'Conducted',
          completed: true,
        },
        {
          id: 'fup_today_pending',
          date: todayStr,
          nextFollowUpDate: `${todayStr} 18:00`,
          scheduledTime: '06:00 PM',
          notes: 'Confirm site visit slot',
          status: 'Pending',
          assignedTo: 'Nitu Rajbhar',
        },
      ],
      visitHistory: [
        {
          date: todayStr,
          scheduledTime: '04:30 PM',
          status: 'Scheduled',
          propertyName: 'Growmore Heights',
        },
      ],
      lastFollowUp: {
        date: todayStr,
        nextFollowUpDate: `${todayStr} 18:00`,
        notes: 'Confirm site visit slot',
        status: 'Pending',
      },
    });

    // Before moving to Lost / Unqualified: shows up in Today counts & pending task lists
    const beforeSummary = computeDashboardScheduleSummary([activeLeadWithBothTasks], {
      currentUser: ADMIN_USER,
      isAdmin: true,
      dateFilter: 'Today',
      now: nowIst,
    });
    assert.equal(beforeSummary.followUpCount, 1);
    assert.equal(beforeSummary.siteVisitScheduleCount, 1);
    assert.equal(getTodayFollowupsMetric([activeLeadWithBothTasks], { userRole: 'Admin', now: nowIst }).count, 1);
    assert.equal(
      getCombinedFollowups({}, [activeLeadWithBothTasks]).filter(f => f.status === 'Pending').length,
      1
    );
    assert.equal(
      getCombinedSiteVisits({}, [activeLeadWithBothTasks], nowIst).filter(v => ['Pending', 'Scheduled'].includes(v.status)).length,
      1
    );

    // Transition to Lost / Unqualified via terminal cleanup + resolveMissedLeadState
    const cleanedLead = resolveMissedLeadState(
      {
        ...activeLeadWithBothTasks,
        ...buildTerminalLeadStageCleanupPatch(activeLeadWithBothTasks, terminalStage),
      },
      terminalStage
    );

    // 1. All active schedule timestamps & notification flags cleared
    assert.equal(cleanedLead.status, terminalStage);
    assert.equal(cleanedLead.nextFollowUpDate, undefined);
    assert.equal(cleanedLead.siteVisitScheduledAt, undefined);
    assert.equal(cleanedLead.followUpNotificationStatus, 'Stopped');
    assert.equal(cleanedLead.siteVisitNotificationStatus, 'Stopped');

    // 2. Removed completely from Today counts, pending task lists, notifications, & even stale device overrides
    const afterSummaryAdmin = computeDashboardScheduleSummary([cleanedLead], {
      currentUser: ADMIN_USER,
      isAdmin: true,
      dateFilter: 'Today',
      now: nowIst,
    });
    const afterSummaryBranchHead = computeDashboardScheduleSummary([cleanedLead], {
      currentUser: BOISAR_HEAD,
      isAdmin: false,
      branch: 'Boisar',
      dateFilter: 'Today',
      now: nowIst,
    });
    const afterSummaryExec = computeDashboardScheduleSummary([cleanedLead], {
      currentUser: BOISAR_EXEC,
      isAdmin: false,
      dateFilter: 'Today',
      now: nowIst,
    });
    assert.equal(afterSummaryAdmin.followUpCount, 0);
    assert.equal(afterSummaryAdmin.siteVisitScheduleCount, 0);
    assert.equal(afterSummaryBranchHead.followUpCount, 0);
    assert.equal(afterSummaryBranchHead.siteVisitScheduleCount, 0);
    assert.equal(afterSummaryExec.followUpCount, 0);
    assert.equal(afterSummaryExec.siteVisitScheduleCount, 0);

    assert.equal(getTodayFollowupsMetric([cleanedLead], { userRole: 'Admin', now: nowIst }).count, 0);
    assert.equal(getMissedFollowupsMetric([cleanedLead], { userRole: 'Admin', now: nowIst }).count, 0);
    assert.equal(getUpcomingFollowupsMetric([cleanedLead], { userRole: 'Admin', now: nowIst }).count, 0);
    assert.equal(hasFutureActivity(cleanedLead), false);
    assert.equal(isLeadEligibleForFollowUpNotification(cleanedLead, `${todayStr} 18:00`), false);
    assert.equal(
      isLeadEligibleForFollowUpNotification(cleanedLead, `${todayStr} 16:30`, { followUpType: 'Site Visit' }),
      false
    );

    const staleFollowupOverrides = {
      [cleanedLead.id]: {
        leadId: cleanedLead.id,
        rawLeadId: cleanedLead.id,
        leadName: cleanedLead.name,
        phone: cleanedLead.phone,
        status: 'Pending',
        dueOn: todayStr,
      },
    };
    const staleSiteVisitOverrides: Record<string, any> = {
      [String(cleanedLead.id)]: {
        leadId: cleanedLead.id,
        realLeadId: cleanedLead.id,
        leadName: cleanedLead.name,
        phone: cleanedLead.phone,
        status: 'Pending' as const,
        scheduledOn: todayStr,
      },
    };
    assert.equal(getCombinedFollowups(staleFollowupOverrides, [cleanedLead]).length, 0);
    assert.equal(
      getCombinedSiteVisits(staleSiteVisitOverrides, [cleanedLead], nowIst).filter(
        v => ['Pending', 'Scheduled', 'Missed'].includes(v.status)
      ).length,
      0
    );

    // 3. Lead CRM history is fully retained (notes, changeLogs, previous conducted follow-up, and cancelled task history entries)
    assert.equal(cleanedLead.notes, 'Original client requirement note');
    assert.equal(cleanedLead.changeLogs.length, 1);
    assert.equal(cleanedLead.followUpHistory.length, 2);
    assert.equal(cleanedLead.followUpHistory[0].status, 'Conducted');
    assert.equal(cleanedLead.followUpHistory[1].status, 'Cancelled');
    assert.equal(cleanedLead.visitHistory.length, 1);
    assert.equal(cleanedLead.visitHistory[0].status, 'Cancelled');
  }
});
