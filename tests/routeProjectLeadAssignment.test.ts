import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { RAW_STAFF_LIST } from '../src/data';
import { Lead } from '../src/types';
import { LeadRoutingRule } from '../src/leadRouting';
import {
  extractRouteProjects,
  doesLeadBelongToRouteProjects,
  doesLeadMatchRouteForExistingAssignment,
  assignExistingLeadsForRouteRule,
} from '../src/utils/routeLeadAssignmentUtils';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT = path.resolve(__dirname, '..');

const superAdmin = RAW_STAFF_LIST.find(s => s.id === 'emp_1')!;
const boisarHead = RAW_STAFF_LIST.find(s => s.id === 'emp_3')!;
const virarExec = RAW_STAFF_LIST.find(s => s.id === 'emp_10')!;
const palgharHead = RAW_STAFF_LIST.find(s => s.id === 'emp_5')!;

function makeLead(overrides: Partial<Lead>): Lead {
  return {
    id: overrides.id || 'lead_1',
    name: overrides.name || 'Test Lead',
    email: overrides.email || 'test@example.com',
    phone: overrides.phone || '+91 9876543210',
    city: overrides.city || 'Boisar',
    source: overrides.source || 'Meta Ads',
    status: overrides.status || 'New Lead',
    propertyType: overrides.propertyType || '2 BHK',
    budget: overrides.budget || '50 Lakhs',
    priority: overrides.priority || 'High',
    createdDate: overrides.createdDate || '01 Dec 2026',
    notes: overrides.notes ?? '',
    visitHistory: overrides.visitHistory || [],
    followUpHistory: overrides.followUpHistory || [],
    projectInterested: overrides.projectInterested || 'Agami Sapphire',
    assignedStaffId: overrides.assignedStaffId || 'unassigned',
    assignedTo: overrides.assignedTo || 'Unassigned',
    createdAt: overrides.createdAt || '2026-12-01T10:00:00.000Z',
    ...overrides,
  };
}

test('assignExistingLeadsForRouteRule assigns all existing CRM leads of selected project across sources to selected employee', () => {
  const richHistory = Array.from({ length: 38 }, (_, i) => ({
    id: `hist_${i}`,
    date: '2026-12-01',
    time: '10:00 AM',
    action: 'Call',
    user: 'Telecaller',
    details: `Historical call note #${i}`,
  }));
  const richChangeLogs = Array.from({ length: 35 }, (_, i) => ({
    id: `clog_${i}`,
    timestamp: '2026-12-01, 10:00 AM',
    user: 'Telecaller',
    role: 'Telecaller',
    action: 'Updated',
    details: `Change #${i}`,
  }));

  const leads: Lead[] = [
    makeLead({
      id: 'lead_meta',
      displayId: '#5001',
      name: 'Meta Buyer',
      projectInterested: 'Agami Sapphire',
      source: 'Meta Ads',
      assignedStaffId: 'unassigned',
      assignedTo: 'Unassigned',
      notes: 'Customer wants 2BHK East facing',
      tags: ['hot-lead'],
      telecallerStaffId: 'emp_9',
      telecallerName: 'Nitu Rajbhar',
      nextFollowUpDate: '2026-12-30',
      activityHistory: richHistory,
      changeLogs: richChangeLogs,
    }),
    makeLead({
      id: 'lead_99acres',
      displayId: '#5002',
      name: 'Portal Buyer',
      projectInterested: 'Agami Sapphire',
      source: '99acres',
      assignedStaffId: 'emp_5',
      assignedTo: 'Shubham Pandey',
      city: 'Mumbai',
      followUpHistory: [{ id: 'fu_1', date: '2026-12-29', notes: 'Follow up at 5pm', status: 'Pending' }],
    }),
    makeLead({
      id: 'lead_manual',
      displayId: '#5003',
      name: 'Manual Entry Buyer',
      projectInterested: 'Agami Sapphire',
      source: 'Manual Entry',
      assignedStaffId: '',
      assignedTo: 'Unassigned',
      siteVisitScheduledAt: '2026-12-31T11:00:00.000Z',
      siteVisitConductedByName: 'Initial Exec',
    }),
    makeLead({
      id: 'lead_other_project',
      displayId: '#5004',
      name: 'Other Project Buyer',
      projectInterested: 'Joyville Virar',
      source: 'Meta Ads',
      assignedStaffId: 'emp_10',
      assignedTo: 'Nilesh Bhagat',
    }),
    makeLead({
      id: 'lead_casa_city',
      displayId: '#5005',
      name: 'Casa City Buyer',
      projectInterested: 'Viswanath Casa City',
      source: 'Meta Ads',
      assignedStaffId: 'emp_5',
      assignedTo: 'Shubham Pandey',
    }),
  ];

  const rule: LeadRoutingRule = {
    id: 'route_rule_agami_1',
    routeName: 'Agami Sapphire Direct Route',
    campaigns: [],
    campaignOrProject: 'All Campaigns',
    projectNames: ['Agami Sapphire'],
    projectName: 'Agami Sapphire',
    leadSources: [],
    leadSource: 'All Sources',
    assignedStaffId: boisarHead.id,
    assignedStaffName: boisarHead.name,
    assignedStaffIds: [boisarHead.id],
    assignedStaffNames: [boisarHead.name],
    intervalMinutes: 60,
    status: 'Active',
  };

  const result = assignExistingLeadsForRouteRule({
    leads,
    rule,
    allStaff: RAW_STAFF_LIST,
    currentUser: superAdmin,
    nowMs: Date.UTC(2026, 11, 28, 12, 0, 0),
  });

  assert.equal(result.matchedLeads.length, 3);
  assert.equal(result.updatedLeads.length, 3);
  assert.deepEqual(
    result.updatedLeads.map(l => l.id),
    ['lead_meta', 'lead_99acres', 'lead_manual']
  );

  // Verify no duplicates (unique ids 1:1)
  const ids = result.updatedLeads.map(l => l.id);
  assert.equal(new Set(ids).size, 3);

  // Verify all 3 leads are assigned to selected employee + branch + lock
  for (const updated of result.updatedLeads) {
    assert.equal(updated.assignedStaffId, boisarHead.id);
    assert.equal(updated.assignedTo, boisarHead.name);
    assert.equal(updated.branch, 'Boisar');
    assert.equal(updated.routedRuleId, 'route_rule_agami_1');
    assert.equal(updated.isManuallyAssigned, true);
    assert.equal(updated.transferLocked, true);
  }

  // Verify NO existing lead data is lost or truncated
  const metaLead = result.updatedLeads.find(l => l.id === 'lead_meta')!;
  assert.equal(metaLead.displayId, '#5001');
  assert.equal(metaLead.notes, 'Customer wants 2BHK East facing');
  assert.deepEqual(metaLead.tags, ['hot-lead']);
  assert.equal(metaLead.telecallerStaffId, 'emp_9');
  assert.equal(metaLead.telecallerName, 'Nitu Rajbhar');
  assert.equal(metaLead.nextFollowUpDate, '2026-12-30');
  assert.equal(metaLead.activityHistory?.length, 39); // 38 preserved + 1 route log
  assert.equal(metaLead.changeLogs?.length, 36); // 35 preserved + 1 route log

  const portalLead = result.updatedLeads.find(l => l.id === 'lead_99acres')!;
  assert.equal(portalLead.followUpHistory?.length, 1);
  assert.equal(portalLead.followUpHistory?.[0].notes, 'Follow up at 5pm');

  const manualLead = result.updatedLeads.find(l => l.id === 'lead_manual')!;
  assert.equal(manualLead.siteVisitScheduledAt, '2026-12-31T11:00:00.000Z');
  assert.equal(manualLead.siteVisitConductedByName, 'Initial Exec');

  // Verify other projects remained untouched
  assert.equal(result.updatedLeads.some(l => l.id === 'lead_other_project'), false);
  assert.equal(result.updatedLeads.some(l => l.id === 'lead_casa_city'), false);
});

test('assignExistingLeadsForRouteRule excludes deleted, merged, and duplicate input IDs and is idempotent on re-run', () => {
  const activeLead = makeLead({
    id: 'lead_dup_1',
    projectInterested: 'Joyville Virar',
    bookingValue: '4500000',
    bookingStatus: 'Confirmed',
    bookingApprovalStatus: 'Approved',
  });
  const leads: Lead[] = [
    activeLead,
    { ...activeLead }, // duplicate copy of same ID in input
    makeLead({ id: 'lead_deleted', projectInterested: 'Joyville Virar', _deleted: true } as any),
    makeLead({ id: 'lead_merged', projectInterested: 'Joyville Virar', _mergedIntoLeadId: 'lead_dup_1' } as any),
    makeLead({ id: 'lead_status_dup', projectInterested: 'Joyville Virar', status: 'Duplicates' }),
  ];

  const rule: LeadRoutingRule = {
    id: 'route_rule_virar_1',
    routeName: 'Joyville Route',
    campaignOrProject: 'All Campaigns',
    projectNames: ['Joyville Virar'],
    projectName: 'Joyville Virar',
    leadSource: 'All Sources',
    assignedStaffId: virarExec.id,
    assignedStaffName: virarExec.name,
    assignedStaffIds: [virarExec.id],
    assignedStaffNames: [virarExec.name],
    status: 'Active',
  };

  const firstRun = assignExistingLeadsForRouteRule({
    leads,
    rule,
    allStaff: RAW_STAFF_LIST,
    currentUser: superAdmin,
  });

  assert.equal(firstRun.matchedLeads.length, 1);
  assert.equal(firstRun.updatedLeads.length, 1);
  assert.equal(firstRun.updatedLeads[0].bookingValue, '4500000');
  assert.equal(firstRun.updatedLeads[0].bookingApprovalStatus, 'Approved');

  // Re-running with already updated lead skips creating duplicate audit logs
  const secondRun = assignExistingLeadsForRouteRule({
    leads: firstRun.updatedLeads,
    rule,
    allStaff: RAW_STAFF_LIST,
    currentUser: superAdmin,
  });
  assert.equal(secondRun.matchedLeads.length, 1);
  assert.equal(secondRun.updatedLeads.length, 0);
  assert.equal(secondRun.alreadyAssignedCount, 1);
});

test('assignExistingLeadsForRouteRule supports multi-project + multi-employee routes without wildcard leak', () => {
  const wildcardRule: LeadRoutingRule = {
    id: 'route_wildcard',
    routeName: 'Wildcard Rule',
    campaignOrProject: 'All Campaigns',
    projectName: 'All Projects',
    leadSource: 'All Sources',
    assignedStaffId: palgharHead.id,
    assignedStaffName: palgharHead.name,
    status: 'Active',
  };
  assert.deepEqual(extractRouteProjects(wildcardRule), []);
  assert.equal(doesLeadBelongToRouteProjects(makeLead({ projectInterested: 'Bafna Complex' }), []), false);
  assert.equal(doesLeadMatchRouteForExistingAssignment(makeLead({ projectInterested: 'Bafna Complex' }), wildcardRule), false);

  const multiRule: LeadRoutingRule = {
    id: 'route_multi',
    routeName: 'Multi Project Route',
    campaignOrProject: 'All Campaigns',
    projectNames: ['Bafna Complex', 'Surya Height'],
    projectName: 'Bafna Complex',
    leadSource: 'All Sources',
    assignedStaffId: palgharHead.id,
    assignedStaffName: `${palgharHead.name}, ${virarExec.name}`,
    assignedStaffIds: [palgharHead.id, virarExec.id],
    assignedStaffNames: [palgharHead.name, virarExec.name],
    intervalMinutes: 30,
    status: 'Active',
  };

  const leads = [
    makeLead({ id: 'm1', projectInterested: 'Bafna Complex' }),
    makeLead({ id: 'm2', projectInterested: 'Surya Height' }),
    makeLead({ id: 'm3', projectInterested: 'Unrelated Tower' }),
  ];

  const multiResult = assignExistingLeadsForRouteRule({
    leads,
    rule: multiRule,
    allStaff: RAW_STAFF_LIST,
    currentUser: superAdmin,
    nowMs: 1_700_000_000_000,
  });

  assert.equal(multiResult.updatedLeads.length, 2);
  assert.equal(multiResult.updatedLeads[0].assignedStaffId, palgharHead.id);
  assert.equal(multiResult.updatedLeads[1].assignedStaffId, virarExec.id);
  assert.equal(multiResult.updatedLeads[0].routedAtMs, 1_700_000_000_000);
  assert.equal(multiResult.updatedLeads[1].routedAtMs, 1_700_000_000_000 + 30 * 60 * 1000);
});

test('UI route handlers and App batch updater wire project-based route assignment cleanly', () => {
  const transferSrc = fs.readFileSync(path.join(ROOT, 'src/components/routing/RouteTransferMatchingPriority.tsx'), 'utf8');
  assert.ok(transferSrc.includes('assignExistingLeadsForRouteRule('));
  assert.ok(transferSrc.includes('applyProjectRouteAssignmentToExistingLeads(rule,'));
  assert.ok(transferSrc.includes('leads={leads}'));

  const drawerSrc = fs.readFileSync(path.join(ROOT, 'src/components/routing/NewRoutingRuleDrawer.tsx'), 'utf8');
  assert.ok(drawerSrc.includes('assignExistingLeadsForRouteRule('));
  assert.ok(drawerSrc.includes('matchingExistingPreview'));

  const leadsPagesSrc = fs.readFileSync(path.join(ROOT, 'src/pages/leads/LeadsPages.tsx'), 'utf8');
  assert.ok(leadsPagesSrc.includes('assignExistingLeadsForRouteRule('));
  assert.ok(leadsPagesSrc.includes("setSourceInput('All Sources (Wildcard)')"));

  const appSrc = fs.readFileSync(path.join(ROOT, 'src/App.tsx'), 'utf8');
  assert.ok(appSrc.includes('flushLeadsSaveNow(nextList)'));
  assert.ok(!appSrc.includes("resolved.assignedStaffId === 'emp_9' || \n          resolved.telecallerStaffId === 'emp_9'"));
});
