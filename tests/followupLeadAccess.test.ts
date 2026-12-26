import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  canUserAccessFollowupLead,
  filterFollowupsForUserScope,
  isLeadEligibleForFollowupList,
  resolveFollowupNavigationTarget,
  resolveLeadByIdentifier,
} from '../src/utils/followupAccessUtils';
import { getCombinedFollowups } from '../src/pages/conversations/ConversationsPages';
import { canAccessEndpoint, canAccessView } from '../src/auth/permissionService';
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
  location: 'Head Office',
};

const BOISAR_HEAD: Staff = {
  id: 'emp_3',
  name: 'Pooja Pandey',
  email: 'pooja.pandey@growmore.com',
  role: 'Branch Head',
  designation: 'Branch Head Boisar',
  phone: '9820000003',
  status: 'Active',
  salesTarget: 5000000,
  salesAchieved: 0,
  location: 'Boisar',
};

const VIRAR_EXEC: Staff = {
  id: 'emp_8',
  name: 'Shashank Tiwari',
  email: 'shashank@growmore.com',
  role: 'Sales Executive',
  designation: 'Senior Sales Manager',
  phone: '9820000008',
  status: 'Active',
  salesTarget: 2500000,
  salesAchieved: 0,
  location: 'Virar',
};

const PALGHAR_EXEC: Staff = {
  id: 'emp_9',
  name: 'Nitu Rajbhar',
  email: 'nitu@growmore.com',
  role: 'Telecaller',
  designation: 'Telecalling Head',
  phone: '9820000009',
  status: 'Active',
  salesTarget: 2500000,
  salesAchieved: 0,
  location: 'Palghar',
};

const ACCOUNTANT_USER: Staff = {
  id: 'emp_accounts',
  name: 'Nandani Jha',
  email: 'nandani.jha@growmore.com',
  role: 'Accountant',
  designation: 'Accountant',
  phone: '9820000012',
  status: 'Active',
  salesTarget: 0,
  salesAchieved: 0,
  location: 'Head Office',
};

function makeLead(overrides: Partial<Lead> = {}): Lead {
  return {
    id: 'ld_base',
    name: 'Test Lead',
    phone: '+91 98201 00001',
    email: 'lead@example.com',
    source: 'Meta Ads',
    projectInterested: 'Super Home Virar',
    propertyType: '2 BHK',
    budget: '45L',
    requirement: '2 BHK',
    status: 'Follow-up',
    priority: 'Medium',
    assignedTo: 'Shashank Tiwari',
    assignedStaffId: 'emp_8',
    city: 'Virar',
    branch: 'Virar',
    createdDate: '2026-12-20',
    notes: '',
    visitHistory: [],
    followUpHistory: [],
    ...overrides,
  };
}

test('resolveLeadByIdentifier resolves raw ID, fb_ ID, displayId (#0042), seqNumber, and phone without substring collisions', () => {
  const wrongSubstringLead = makeLead({
    id: 'fb_990042888',
    displayId: '900',
    seqNumber: 900,
    name: 'Wrong Substring Lead',
    phone: '+91 98111 11111',
  } as any);

  const targetLead = makeLead({
    id: 'fb_123456',
    displayId: '42',
    seqNumber: 42,
    name: 'Target Followup Lead',
    phone: '+91 98222 22222',
  } as any);

  const deletedLead = makeLead({
    id: 'ld_deleted',
    displayId: '77',
    seqNumber: 77,
    name: 'Deleted Lead',
    _deleted: true,
  } as any);

  const leads = [wrongSubstringLead, targetLead, deletedLead];

  assert.equal(resolveLeadByIdentifier(leads, 'fb_123456')?.id, 'fb_123456');
  assert.equal(resolveLeadByIdentifier(leads, '123456')?.id, 'fb_123456');
  assert.equal(resolveLeadByIdentifier(leads, '#0042')?.id, 'fb_123456');
  assert.equal(resolveLeadByIdentifier(leads, '0042')?.id, 'fb_123456');
  assert.equal(resolveLeadByIdentifier(leads, '42')?.id, 'fb_123456');
  assert.equal(resolveLeadByIdentifier(leads, 'L-42')?.id, 'fb_123456');
  assert.equal(resolveLeadByIdentifier(leads, 'unknown', '9822222222')?.id, 'fb_123456');
  assert.equal(resolveLeadByIdentifier(leads, 'ld_deleted'), undefined);
});

test('resolveFollowupNavigationTarget prioritizes rawLeadId over formatted displayId', () => {
  const leadA = makeLead({ id: 'fb_real_alpha', displayId: '15', seqNumber: 15, name: 'Duplicate Display', phone: '+91 98333 33331' } as any);
  const leadB = makeLead({ id: 'fb_real_beta', displayId: '15', seqNumber: 15, name: 'Beta Client', phone: '+91 98333 33332' } as any);

  const target = resolveFollowupNavigationTarget(
    { rawLeadId: 'fb_real_beta', leadId: '#15', phone: '+91 98333 33332' },
    [leadA, leadB]
  );
  assert.equal(target, 'fb_real_beta');
});

test('isLeadEligibleForFollowupList & getCombinedFollowups filter out deleted, terminal, and non-followup leads', () => {
  const eligible = makeLead({
    id: 'fb_elig_1',
    displayId: '101',
    name: 'Eligible Client',
    phone: '+91 98400 10001',
    status: 'Follow-up',
    nextFollowUpDate: '2026-12-27 11:00 AM',
    branch: 'Boisar',
    assignedTo: 'Pooja Pandey',
    assignedStaffId: 'emp_3',
    followUpHistory: [
      { id: 'f1', type: 'Call', date: '2026-12-26', nextFollowUpDate: '2026-12-27 11:00 AM', status: 'Pending', notes: 'Callback' } as any,
    ],
  } as any);

  const bareProspect = makeLead({
    id: 'fb_bare_prospect',
    name: 'Bare Prospect No Followup',
    phone: '+91 98400 10002',
    status: 'Prospect',
    nextFollowUpDate: undefined,
    followUpHistory: [],
  });

  const lostLead = makeLead({
    id: 'fb_lost_1',
    name: 'Lost Lead',
    phone: '+91 98400 10003',
    status: 'Lost',
    nextFollowUpDate: '2026-12-27 11:00 AM',
  });

  const unqualifiedLead = makeLead({
    id: 'fb_unq_1',
    name: 'Unqualified Lead',
    phone: '+91 98400 10004',
    status: 'Unqualified',
    nextFollowUpDate: '2026-12-27 11:00 AM',
  });

  const bookedLead = makeLead({
    id: 'fb_booked_1',
    name: 'Booked Lead',
    phone: '+91 98400 10005',
    status: 'Booked',
    nextFollowUpDate: '2026-12-27 11:00 AM',
  });

  const deletedLead = makeLead({
    id: 'fb_del_1',
    name: 'Deleted Lead',
    phone: '+91 98400 10006',
    status: 'Follow-up',
    nextFollowUpDate: '2026-12-27 11:00 AM',
    _deleted: true,
  } as any);

  assert.equal(isLeadEligibleForFollowupList(eligible), true);
  assert.equal(isLeadEligibleForFollowupList(bareProspect), false);
  assert.equal(isLeadEligibleForFollowupList(lostLead), false);
  assert.equal(isLeadEligibleForFollowupList(unqualifiedLead), false);
  assert.equal(isLeadEligibleForFollowupList(bookedLead), false);
  assert.equal(isLeadEligibleForFollowupList(deletedLead), false);

  const combined = getCombinedFollowups({}, [eligible, bareProspect, lostLead, unqualifiedLead, bookedLead, deletedLead]);
  assert.equal(combined.length, 1);
  assert.equal(combined[0].rawLeadId, 'fb_elig_1');
  assert.equal(combined[0].branch, 'Boisar');
});

test('Role-based scoping enforces Admin global, Branch Head own-branch, Staff own-assigned, and Accountant blocked access', () => {
  const boisarLead = makeLead({
    id: 'ld_boisar',
    name: 'Boisar Client',
    phone: '+91 98500 00001',
    branch: 'Boisar',
    assignedTo: 'Pooja Pandey',
    assignedStaffId: 'emp_3',
    status: 'Follow-up',
    nextFollowUpDate: '2026-12-27 10:00 AM',
  });

  const virarLeadReassigned = makeLead({
    id: 'ld_virar',
    name: 'Virar Client',
    phone: '+91 98500 00002',
    branch: 'Virar',
    assignedTo: 'Shashank Tiwari',
    assignedStaffId: 'emp_8',
    status: 'Follow-up',
    nextFollowUpDate: '2026-12-27 11:00 AM',
    // Previously initiated by Nitu before reassignment to Shashank
    followUpHistory: [
      { id: 'f_v', type: 'Call', date: '2026-12-26', nextFollowUpDate: '2026-12-27 11:00 AM', status: 'Pending', initiatedBy: 'Nitu Rajbhar', notes: 'Follow up' } as any,
    ],
  });

  const palgharLead = makeLead({
    id: 'ld_palghar',
    name: 'Palghar Client',
    phone: '+91 98500 00003',
    branch: 'Palghar',
    assignedTo: 'Nitu Rajbhar',
    assignedStaffId: 'emp_9',
    status: 'Follow-up',
    nextFollowUpDate: '2026-12-27 12:00 PM',
  });

  const allLeads = [boisarLead, virarLeadReassigned, palgharLead];
  const combined = getCombinedFollowups({}, allLeads);
  assert.equal(combined.length, 3);

  // Super Admin
  assert.equal(filterFollowupsForUserScope(combined, ADMIN_USER, allLeads).length, 3);
  assert.equal(canUserAccessFollowupLead(ADMIN_USER, virarLeadReassigned), true);

  // Branch Head (Boisar)
  const boisarScoped = filterFollowupsForUserScope(combined, BOISAR_HEAD, allLeads, [BOISAR_HEAD]);
  assert.equal(boisarScoped.length, 1);
  assert.equal(boisarScoped[0].rawLeadId, 'ld_boisar');
  assert.equal(canUserAccessFollowupLead(BOISAR_HEAD, boisarLead), true);
  assert.equal(canUserAccessFollowupLead(BOISAR_HEAD, virarLeadReassigned), false);
  assert.equal(canUserAccessFollowupLead(BOISAR_HEAD, palgharLead), false);

  // Telecaller / Staff (Nitu) — must NOT see virarLeadReassigned even though initiatedBy mentions her
  const nituScoped = filterFollowupsForUserScope(combined, PALGHAR_EXEC, allLeads);
  assert.equal(nituScoped.length, 1);
  assert.equal(nituScoped[0].rawLeadId, 'ld_palghar');
  assert.equal(canUserAccessFollowupLead(PALGHAR_EXEC, palgharLead), true);
  assert.equal(canUserAccessFollowupLead(PALGHAR_EXEC, virarLeadReassigned), false);
  assert.equal(canUserAccessFollowupLead(VIRAR_EXEC, virarLeadReassigned), true);

  // Accountant — blocked from Follow-up leads
  assert.equal(filterFollowupsForUserScope(combined, ACCOUNTANT_USER, allLeads).length, 0);
  assert.equal(canUserAccessFollowupLead(ACCOUNTANT_USER, boisarLead), false);
});

test('Backend API permissions, single-lead/followup endpoints, and UI navigation wiring are aligned', () => {
  assert.equal(canAccessView(ACCOUNTANT_USER, 'conversations/followups').status, 403);
  assert.equal(canAccessEndpoint(ACCOUNTANT_USER, 'GET', '/api/followups').status, 403);
  assert.equal(canAccessEndpoint(PALGHAR_EXEC, 'GET', '/api/followups').allowed, true);
  assert.equal(canAccessEndpoint(BOISAR_HEAD, 'GET', '/api/leads/fb_123').allowed, true);

  const serverSrc = fs.readFileSync(path.resolve('server.ts'), 'utf8');
  const convSrc = fs.readFileSync(path.resolve('src/pages/conversations/ConversationsPages.tsx'), 'utf8');
  const leadsViewSrc = fs.readFileSync(path.resolve('src/components/LeadsView.tsx'), 'utf8');
  const appSrc = fs.readFileSync(path.resolve('src/App.tsx'), 'utf8');

  assert.match(serverSrc, /app\.get\('\/api\/leads\/:id'/);
  assert.match(serverSrc, /app\.get\('\/api\/followups'/);
  assert.match(convSrc, /handleOpenFollowupLead/);
  assert.match(convSrc, /filterFollowupsForUserScope/);
  assert.match(leadsViewSrc, /resolveLeadByIdentifier/);
  assert.match(leadsViewSrc, /\/api\/leads\/\$\{encodeURIComponent\(initialActiveLeadId\)\}/);
  assert.match(appSrc, /onOpenLead=\{\(leadId\) => changeView\('leads', leadId\)\}/);
});
