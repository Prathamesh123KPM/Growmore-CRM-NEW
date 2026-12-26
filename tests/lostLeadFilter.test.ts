import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  buildEffectiveStageFilterOptions,
  isExcludedFromActiveFollowUps,
  isLostLead,
  resolveUrlStageFilterParam,
} from '../src/utils/lostLeadUtils';
import { DEFAULT_PIPELINE_STAGES } from '../src/services/pipelineStagesService';
import {
  getMissedFollowupsMetric,
  getTodayFollowupsMetric,
  getUpcomingFollowupsMetric,
  isOverdueFollowup,
  resolveDashboardAgendaFollowup,
} from '../src/services/crmMetricsService';
import { computeDateActivity } from '../src/components/AgendaCalendarPicker';
import { isLeadBookedOrTerminalForFollowUp } from '../src/utils/followUpNotificationUtils';
import type { Lead, Staff } from '../src/types';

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

function makeLead(overrides: Partial<Lead> = {}): Lead {
  return {
    id: 'ld_1',
    name: 'Sample Lead',
    phone: '+91 98201 00001',
    email: 'sample@example.com',
    source: 'Meta Ads',
    projectInterested: 'Super Home Virar',
    propertyType: '2 BHK',
    budget: '45L',
    requirement: '2 BHK',
    status: 'New Lead',
    priority: 'Medium',
    assignedTo: 'Pooja Pandey',
    assignedStaffId: 'emp_3',
    city: 'Boisar',
    branch: 'Boisar',
    createdDate: '2026-12-20',
    notes: '',
    visitHistory: [],
    followUpHistory: [],
    ...overrides,
  };
}

test('isLostLead recognizes all Lost lead representations without misclassifying Booked or Not Interested', () => {
  assert.equal(isLostLead(makeLead({ status: 'Lost' })), true);
  assert.equal(isLostLead(makeLead({ status: 'Active', stage: 'Lost' } as any)), true);
  assert.equal(isLostLead(makeLead({ status: 'Closed' as any })), true);
  assert.equal(isLostLead(makeLead({ status: '' as any, lostReason: 'Budget mismatch' } as any)), true);

  assert.equal(isLostLead(makeLead({ status: 'Not Interested' })), false);
  assert.equal(isLostLead(makeLead({ status: 'Unqualified' })), false);
  assert.equal(isLostLead(makeLead({ status: 'Booked', lostReason: 'stale' } as any)), false);
  assert.equal(
    isLostLead(makeLead({ status: 'Lost', bookingApprovalStatus: 'Approved', bookingValue: '4500000' })),
    true
  );
  assert.equal(
    isLostLead(makeLead({ status: 'Active' as any, bookingApprovalStatus: 'Approved', lostReason: 'stale' } as any)),
    false
  );
});

test('buildEffectiveStageFilterOptions always exposes Lost and Unqualified options for filters and stage pills', () => {
  const effective = buildEffectiveStageFilterOptions(DEFAULT_PIPELINE_STAGES);
  const ids = effective.map(s => s.id);
  assert.ok(ids.includes('Lost'), 'Effective stage options must include Lost');
  assert.ok(ids.includes('Unqualified'), 'Effective stage options must include Unqualified');
  assert.equal(ids.filter(id => id.toLowerCase() === 'lost').length, 1, 'Lost should appear once without duplicates');

  const withCustomLost = buildEffectiveStageFilterOptions([
    ...DEFAULT_PIPELINE_STAGES,
    { id: 'lost', name: 'Lost', color: '#dc2626', rottingDays: 0, position: 99 },
  ]);
  assert.equal(withCustomLost.filter(s => s.id.toLowerCase() === 'lost').length, 1);
  assert.equal(withCustomLost.find(s => s.id === 'Lost')?.color, '#dc2626');
});

test('resolveUrlStageFilterParam normalizes Dashboard/URL Lost stage variants', () => {
  assert.equal(resolveUrlStageFilterParam('Lost'), 'Lost');
  assert.equal(resolveUrlStageFilterParam('lost'), 'Lost');
  assert.equal(resolveUrlStageFilterParam('leads/lost'), 'Lost');
  assert.equal(resolveUrlStageFilterParam('leads/stage-lost'), 'Lost');
  assert.equal(resolveUrlStageFilterParam('closed'), 'Lost');
  assert.equal(resolveUrlStageFilterParam('leads/stage-closed'), 'Lost');
  assert.equal(resolveUrlStageFilterParam('leads/unqualified'), 'Unqualified');
  assert.equal(resolveUrlStageFilterParam('SV Done'), 'Visit done');
});

test('Lost lead filtering, search, and pagination return exact matching slices', () => {
  const dataset: Lead[] = [
    ...Array.from({ length: 12 }, (_, idx) =>
      makeLead({
        id: `lost_${idx + 1}`,
        displayId: `#${100 + idx}`,
        name: `Lost Prospect ${idx + 1}`,
        phone: `98201001${String(idx).padStart(2, '0')}`,
        status: 'Lost',
        lostReason: idx === 5 ? 'Location too far' : 'Budget issue',
      } as any)
    ),
    makeLead({ id: 'active_1', name: 'Active Client', status: 'Follow-up' }),
    makeLead({ id: 'ni_1', name: 'Not Interested Client', status: 'Not Interested' }),
  ];

  const lostFiltered = dataset.filter(l => isLostLead(l));
  assert.equal(lostFiltered.length, 12);

  // Pagination: 5 items per page => page 2 has items 6..10
  const pageSize = 5;
  const page2 = lostFiltered.slice((2 - 1) * pageSize, 2 * pageSize);
  assert.equal(page2.length, 5);
  assert.equal(page2[0].id, 'lost_6');

  // Search within Lost leads by lostReason / name / phone
  const q = 'location too far';
  const searched = lostFiltered.filter(l =>
    `${(l as any).displayId || ''} ${l.name} ${l.phone} ${(l as any).lostReason || ''}`.toLowerCase().includes(q)
  );
  assert.equal(searched.length, 1);
  assert.equal(searched[0].id, 'lost_6');
});

test('Lost leads are excluded from active follow-up metrics, agenda, overdue checks, and calendar activity', () => {
  const today = new Date();
  const todayStr = today.toISOString().split('T')[0];
  const tomorrow = new Date(today.getTime() + 24 * 60 * 60 * 1000);
  const tomorrowStr = tomorrow.toISOString().split('T')[0];
  const yesterday = new Date(today.getTime() - 24 * 60 * 60 * 1000);
  const yesterdayStr = yesterday.toISOString().split('T')[0];

  const lostWithLegacyReminders = makeLead({
    id: 'lost_with_fup',
    status: 'Lost',
    nextFollowUpDate: todayStr,
    siteVisitScheduledAt: tomorrowStr,
    followUpHistory: [
      {
        id: 'f_1',
        type: 'Call',
        status: 'Scheduled',
        nextFollowUpDate: todayStr,
        nextFollowUpTime: '14:00',
        notes: 'Legacy scheduled call',
        createdAt: yesterdayStr,
      } as any,
      {
        id: 'f_2',
        type: 'Call',
        status: 'Missed',
        nextFollowUpDate: yesterdayStr,
        nextFollowUpTime: '11:00',
        notes: 'Legacy missed call',
        createdAt: yesterdayStr,
      } as any,
    ],
  });

  assert.equal(isExcludedFromActiveFollowUps(lostWithLegacyReminders), true);
  assert.equal(isLeadBookedOrTerminalForFollowUp(lostWithLegacyReminders), true);
  assert.equal(isOverdueFollowup(lostWithLegacyReminders, today), false);
  assert.equal(resolveDashboardAgendaFollowup(lostWithLegacyReminders, today), null);
  assert.equal(getTodayFollowupsMetric([lostWithLegacyReminders]).count, 0);
  assert.equal(getUpcomingFollowupsMetric([lostWithLegacyReminders]).count, 0);
  assert.equal(getMissedFollowupsMetric([lostWithLegacyReminders]).count, 0);

  const todayActivity = computeDateActivity(today, [lostWithLegacyReminders], [], ADMIN_USER, true, 'Head Office');
  assert.equal(todayActivity.hasFollowup, false);
  assert.equal(todayActivity.followupCount, 0);

  const tomorrowActivity = computeDateActivity(tomorrow, [lostWithLegacyReminders], [], ADMIN_USER, true, 'Head Office');
  assert.equal(tomorrowActivity.hasSiteVisit, false);
  assert.equal(tomorrowActivity.siteVisitCount, 0);
});

test('CRM views wire Lost Lead filter navigation, stage options, and follow-up exclusions', () => {
  const leadsViewSrc = fs.readFileSync(path.resolve('src/components/LeadsView.tsx'), 'utf8');
  const dashboardSrc = fs.readFileSync(path.resolve('src/pages/dashboard/DashboardPages.tsx'), 'utf8');
  const appSrc = fs.readFileSync(path.resolve('src/App.tsx'), 'utf8');

  assert.match(leadsViewSrc, /buildEffectiveStageFilterOptions/);
  assert.match(leadsViewSrc, /resolveUrlStageFilterParam/);
  assert.match(leadsViewSrc, /handleStageFilterSelect/);
  assert.match(leadsViewSrc, /isExcludedFromActiveFollowUps/);
  assert.match(leadsViewSrc, /if \(stageLower === 'closed' \|\| stageLower === 'lost'\)/);

  assert.match(dashboardSrc, /isLostLead/);
  assert.match(dashboardSrc, /onViewChange\('leads\?stage=Lost'\)/);

  assert.match(appSrc, /'leads\/lost'/);
});
