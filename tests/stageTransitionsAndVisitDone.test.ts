import test from 'node:test';
import assert from 'node:assert/strict';
import {
  migrateLeadStage,
  resolveConfiguredStageName,
  PipelineStageConfig
} from '../src/services/pipelineStagesService';
import {
  isBookedLead,
  isSiteVisitCompleted,
  isRevisitCompleted
} from '../src/leadRouting';
import {
  isLeadSiteVisitConducted,
  resolveMissedLeadState
} from '../src/services/crmMetricsService';
import { getLeadProgressScore } from '../src/utils/progressUtils';
import { getBookingRevenue, parseRupees } from '../src/utils/formatUtils';
import { Lead } from '../src/types';

// Configured pipeline stages matching live CRM screenshot
const LIVE_CONFIGURED_STAGES: PipelineStageConfig[] = [
  { id: 's1', name: 'New Lead', color: '#6366f1', position: 1 },
  { id: 's2', name: 'Attempted', color: '#f59e0b', position: 2 },
  { id: 's3', name: 'Details Send', color: '#06b6d4', position: 3 },
  { id: 's4', name: 'Opportunity', color: '#0ea5e9', position: 4 },
  { id: 's5', name: 'Unqualified', color: '#64748b', position: 5 },
  { id: 's6', name: 'Site Visit done', color: '#10b981', position: 6 },
  { id: 's7', name: 'Revisit Done', color: '#8b5cf6', position: 7 },
  { id: 's8', name: 'Lost', color: '#ef4444', position: 8 },
  { id: 's9', name: 'Booking Done', color: '#22c55e', position: 9 },
  { id: 's10', name: 'Deal Cancel', color: '#f43f5e', position: 10 },
  { id: 's11', name: 'Follow-up', color: '#0284c7', position: 11 }
];

test('1. resolveConfiguredStageName resolves every live stage and legacy alias accurately', () => {
  assert.equal(resolveConfiguredStageName('New Lead', LIVE_CONFIGURED_STAGES), 'New Lead');
  assert.equal(resolveConfiguredStageName('Attempted', LIVE_CONFIGURED_STAGES), 'Attempted');
  assert.equal(resolveConfiguredStageName('Details Send', LIVE_CONFIGURED_STAGES), 'Details Send');
  assert.equal(resolveConfiguredStageName('Details Sent', LIVE_CONFIGURED_STAGES), 'Details Send');
  assert.equal(resolveConfiguredStageName('Opportunity', LIVE_CONFIGURED_STAGES), 'Opportunity');
  assert.equal(resolveConfiguredStageName('Unqualified', LIVE_CONFIGURED_STAGES), 'Unqualified');
  assert.equal(resolveConfiguredStageName('Site Visit done', LIVE_CONFIGURED_STAGES), 'Site Visit done');
  assert.equal(resolveConfiguredStageName('Visit done', LIVE_CONFIGURED_STAGES), 'Site Visit done');
  assert.equal(resolveConfiguredStageName('Post Visit', LIVE_CONFIGURED_STAGES), 'Site Visit done');
  assert.equal(resolveConfiguredStageName('Revisit Done', LIVE_CONFIGURED_STAGES), 'Revisit Done');
  assert.equal(resolveConfiguredStageName('Revisit based', LIVE_CONFIGURED_STAGES), 'Revisit Done');
  assert.equal(resolveConfiguredStageName('Lost', LIVE_CONFIGURED_STAGES), 'Lost');
  assert.equal(resolveConfiguredStageName('Booking Done', LIVE_CONFIGURED_STAGES), 'Booking Done');
  assert.equal(resolveConfiguredStageName('Booked', LIVE_CONFIGURED_STAGES), 'Booking Done');
  assert.equal(resolveConfiguredStageName('Deal Cancel', LIVE_CONFIGURED_STAGES), 'Deal Cancel');
  assert.equal(resolveConfiguredStageName('Follow-up', LIVE_CONFIGURED_STAGES), 'Follow-up');
});

test('2. migrateLeadStage maps legacy and custom live stages without falling back to New Lead', () => {
  assert.equal(migrateLeadStage('Details Send', LIVE_CONFIGURED_STAGES), 'Details Send');
  assert.equal(migrateLeadStage('Whatsapp', LIVE_CONFIGURED_STAGES), 'Details Send');
  assert.equal(migrateLeadStage('Interested', LIVE_CONFIGURED_STAGES), 'Opportunity');
  assert.equal(migrateLeadStage('Visit done', LIVE_CONFIGURED_STAGES), 'Site Visit done');
  assert.equal(migrateLeadStage('SV Done', LIVE_CONFIGURED_STAGES), 'Site Visit done');
  assert.equal(migrateLeadStage('Post Visit', LIVE_CONFIGURED_STAGES), 'Site Visit done');
  assert.equal(migrateLeadStage('Revisit', LIVE_CONFIGURED_STAGES), 'Revisit Done');
  assert.equal(migrateLeadStage('Revisit Done', LIVE_CONFIGURED_STAGES), 'Revisit Done');
  assert.equal(migrateLeadStage('Booked', LIVE_CONFIGURED_STAGES), 'Booking Done');
  assert.equal(migrateLeadStage('Booking Done', LIVE_CONFIGURED_STAGES), 'Booking Done');
  assert.equal(migrateLeadStage('Booking Cancelled', LIVE_CONFIGURED_STAGES), 'Deal Cancel');
  assert.equal(migrateLeadStage('Lost', LIVE_CONFIGURED_STAGES), 'Lost');
  assert.equal(migrateLeadStage('Unqualified', LIVE_CONFIGURED_STAGES), 'Unqualified');
  assert.equal(migrateLeadStage('Follow-up', LIVE_CONFIGURED_STAGES), 'Follow-up');
});

test('3. Site Visit done, Revisit Done, Booking Done, and Deal Cancel work properly across routing & metrics helpers', () => {
  const baseLead: Lead = {
    id: 'lead_test_sv',
    name: 'Rima',
    phone: '+918546807498',
    email: '',
    city: 'Palghar',
    source: 'Facebook',
    projectInterested: 'Rajlaxmi Park',
    propertyType: '1 BHK',
    budget: '₹30 L',
    assignedStaffId: 'emp_6',
    assignedTo: 'Nandani Yadav',
    status: 'New Lead',
    stage: 'New Lead',
    priority: 'Medium',
    createdDate: '2026-12-05',
    notes: '',
    visitHistory: [],
    followUpHistory: [],
    changeLogs: []
  };

  // Mark as Site Visit done
  const svDoneLead: Lead = resolveMissedLeadState({
    ...baseLead,
    status: 'Site Visit done' as any,
    stage: 'Site Visit done',
    siteVisitDone: true,
    siteVisitCompletedAt: '2026-12-05T11:00:00.000Z',
    visitHistory: [{ date: '2026-12-05', propertyName: 'Rajlaxmi Park', feedback: 'Visited sample flat', status: 'Completed' }]
  }, 'Site Visit done');

  assert.equal(svDoneLead.status, 'Site Visit done');
  assert.equal(svDoneLead.stage, 'Site Visit done');
  assert.equal(isSiteVisitCompleted(svDoneLead), true);
  assert.equal(isLeadSiteVisitConducted(svDoneLead), true);
  assert.equal(isBookedLead(svDoneLead), false);
  assert.equal(getLeadProgressScore(svDoneLead.status), 60);

  // Mark as Revisit Done
  const revisitDoneLead: Lead = resolveMissedLeadState({
    ...svDoneLead,
    status: 'Revisit Done' as any,
    stage: 'Revisit Done',
    siteVisitDone: true,
    visitHistory: [
      { date: '2026-12-06', propertyName: 'Rajlaxmi Park', feedback: 'Revisited with family', status: 'Completed', isRevisit: true } as any,
      ...(svDoneLead.visitHistory || [])
    ]
  }, 'Revisit Done');

  assert.equal(revisitDoneLead.status, 'Revisit Done');
  assert.equal(revisitDoneLead.stage, 'Revisit Done');
  assert.equal(isRevisitCompleted(revisitDoneLead), true);
  assert.equal(isLeadSiteVisitConducted(revisitDoneLead), true);
  assert.equal(getLeadProgressScore(revisitDoneLead.status), 60);

  // Mark as Booking Done
  const bookedLead: Lead = resolveMissedLeadState({
    ...revisitDoneLead,
    status: 'Booking Done' as any,
    stage: 'Booking Done',
    bookingApprovalStatus: 'Approved',
    bookingConfirmationStage: 'Confirmed',
    bookedAt: '2026-12-07T10:00:00.000Z'
  }, 'Booking Done');

  assert.equal(bookedLead.status, 'Booking Done');
  assert.equal(bookedLead.stage, 'Booking Done');
  assert.equal(isBookedLead(bookedLead), true);
  assert.equal(isSiteVisitCompleted(bookedLead), false); // Progressed beyond site visit
  assert.equal(getLeadProgressScore(bookedLead.status), 100);

  // Mark as Deal Cancel
  const cancelledLead: Lead = resolveMissedLeadState({
    ...bookedLead,
    status: 'Deal Cancel' as any,
    stage: 'Deal Cancel',
    bookingApprovalStatus: 'Cancelled',
    bookingStatus: 'Booking Cancelled'
  }, 'Deal Cancel');

  assert.equal(cancelledLead.status, 'Deal Cancel');
  assert.equal(cancelledLead.stage, 'Deal Cancel');
  assert.equal(isBookedLead(cancelledLead), false);
  assert.equal(getLeadProgressScore(cancelledLead.status), 0);
});

test('4. Scheduled Site Visit does not falsely clear siteVisitScheduledAt or count as completed', () => {
  const scheduledLead = resolveMissedLeadState({
    id: 'lead_sched_1',
    name: 'Test Lead',
    status: 'Visit Scheduled',
    stage: 'Visit Scheduled',
    siteVisitScheduledAt: 'Dec 10, 2026 11:00 AM'
  }, 'Visit Scheduled');

  assert.equal(scheduledLead.status, 'Visit Scheduled');
  assert.equal(scheduledLead.siteVisitScheduledAt, 'Dec 10, 2026 11:00 AM');
  assert.equal(isSiteVisitCompleted(scheduledLead), false);
  assert.equal(isLeadSiteVisitConducted(scheduledLead), false);
});

test('5. Booking dossier revenue updates parse accurately across numeric and INR shorthand inputs', () => {
  const revFromPlain = parseRupees('50000');
  const revFromLakh = parseRupees('1.5 L');
  const revFromFormatted = parseRupees('₹1,25,000');

  assert.equal(revFromPlain, 50000);
  assert.equal(revFromLakh, 150000);
  assert.equal(revFromFormatted, 125000);

  const leadWithRev: Partial<Lead> = {
    bookingRevenue: revFromLakh,
    revenue: revFromLakh,
    bookingBrokerageEarned: revFromLakh,
    brokerageAmount: String(revFromLakh)
  };
  assert.equal(getBookingRevenue(leadWithRev), 150000);

  const leadCleared: Partial<Lead> = {
    bookingRevenue: undefined,
    revenue: undefined,
    bookingBrokerageEarned: undefined,
    brokerageAmount: undefined
  };
  assert.equal(getBookingRevenue(leadCleared), 0);
});
