import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { RAW_STAFF_LIST } from '../src/data';
import { isLeadAssignedToUser } from '../src/leadRouting';
import { getCombinedSiteVisits, isLeadMissedSiteVisit } from '../src/services/siteVisitsService';
import { Lead } from '../src/types';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT = path.resolve(__dirname, '..');

const nitu = RAW_STAFF_LIST.find(s => s.id === 'emp_9')!;

function makeLead(overrides: Partial<Lead>): Lead {
  return {
    id: overrides.id || 'lead_sv_1',
    name: overrides.name || 'Visit Lead',
    email: overrides.email || 'visit@example.com',
    phone: overrides.phone || '+91 9876543210',
    city: overrides.city || 'Palghar',
    source: overrides.source || 'Meta Ads',
    status: overrides.status || 'Visit Scheduled',
    propertyType: overrides.propertyType || '2 BHK',
    budget: overrides.budget || '45 Lakhs',
    priority: overrides.priority || 'High',
    createdDate: overrides.createdDate || '2026-12-01',
    notes: overrides.notes ?? '',
    visitHistory: overrides.visitHistory || [],
    followUpHistory: overrides.followUpHistory || [],
    projectInterested: overrides.projectInterested || 'Bafna Complex',
    assignedStaffId: overrides.assignedStaffId || nitu.id,
    assignedTo: overrides.assignedTo || nitu.name,
    ...overrides,
  };
}

test('getCombinedSiteVisits classifies overdue visits with non-Visit-Scheduled status and non-ISO dates as Missed without crashing', () => {
  const leads: Lead[] = [
    // Overdue visit whose lead stage was changed to Follow-up and uses Indian date format (would previously crash rawDate or miss isVisitStage)
    makeLead({
      id: 'sv_followup_stage',
      displayId: '4101',
      name: 'Nitu Overdue Visit',
      status: 'Follow-up',
      siteVisitScheduledAt: '20/12/2026',
      assignedStaffId: 'emp_9',
      assignedTo: 'Neetu Rajbhar',
      siteVisitConductedByName: 'Shubham Pandey',
    }),
    // Overdue visit stored in followUpHistory Site Visit with "at" text format
    makeLead({
      id: 'sv_fup_history',
      displayId: '4102',
      name: 'History Missed Visit',
      status: 'Prospect',
      followUpHistory: [
        {
          id: 'fu_sv_1',
          type: 'Site Visit',
          date: '19 Dec 2026',
          nextFollowUpDate: '21 Dec 2026 at 11:00 AM',
          notes: 'Visit planned',
          status: 'Pending',
        },
      ],
    }),
    // Conducted visit must NOT be missed
    makeLead({
      id: 'sv_conducted',
      displayId: '4103',
      name: 'Conducted Lead',
      status: 'Visit done',
      siteVisitDone: true,
      siteVisitScheduledAt: '20/12/2026',
    }),
    // Cancelled latest visit must NOT be missed
    makeLead({
      id: 'sv_cancelled',
      displayId: '4104',
      name: 'Cancelled Visit Lead',
      status: 'Prospect',
      visitHistory: [{ date: '2026-12-20', status: 'Cancelled' }],
    }),
  ];

  const visits = getCombinedSiteVisits(undefined, leads);
  const missed = visits.filter(v => v.status === 'Missed');

  assert.equal(missed.length, 2);
  assert.ok(missed.some(v => v.realLeadId === 'sv_followup_stage' && v.leadId.replace('#', '') === '4101'));
  assert.ok(missed.some(v => v.realLeadId === 'sv_fup_history' && v.leadId.replace('#', '') === '4102'));
  assert.ok(isLeadMissedSiteVisit(leads[0]));
  assert.ok(isLeadMissedSiteVisit(leads[1]));
  assert.equal(isLeadMissedSiteVisit(leads[2]), false);
  assert.equal(isLeadMissedSiteVisit(leads[3]), false);

  // Verify Nitu Rajbhar (emp_9) matches her realLeadId via isLeadAssignedToUser even with Neetu alias & different conductor
  const nituVisit = missed.find(v => v.realLeadId === 'sv_followup_stage')!;
  const matchedLead = leads.find(l => l.id === nituVisit.realLeadId)!;
  assert.equal(isLeadAssignedToUser(matchedLead, nitu), true);
});

test('Dashboard and SiteVisitsPage wire realLeadId lookup and Missed filter parity', () => {
  const dashboardSrc = fs.readFileSync(path.join(ROOT, 'src/pages/dashboard/DashboardPages.tsx'), 'utf8');
  assert.ok(dashboardSrc.includes('isLeadMissedSiteVisit(l)'));
  assert.ok(dashboardSrc.includes('v.realLeadId && l.id === v.realLeadId'));

  const convSrc = fs.readFileSync(path.join(ROOT, 'src/pages/conversations/ConversationsPages.tsx'), 'utf8');
  assert.ok(convSrc.includes('findMatchingLeadForVisit'));
  assert.ok(convSrc.includes('vRealId && lead.id === vRealId'));
  assert.ok(convSrc.includes('isNeetuOrNitu('));
});
