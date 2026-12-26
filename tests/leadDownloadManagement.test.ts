import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { Lead, Staff } from '../src/types';
import {
  DEFAULT_LEAD_DOWNLOAD_CONFIG,
  partitionLeadsForDownload,
  groupLeadsBySalesExecutive,
  getLeadsForDownloadScope,
  buildLeadExportCSVPayload,
  buildSalesExecutiveOptions,
} from '../src/utils/leadDownloadUtils';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT = path.resolve(__dirname, '..');

function makeStaff(overrides: Partial<Staff>): Staff {
  return {
    id: 'emp_test',
    name: 'Staff Member',
    email: 'staff@growmore.com',
    phone: '9999999999',
    role: 'Sales Executive',
    designation: 'Sales Executive',
    department: 'Sales',
    location: 'Virar',
    status: 'Active',
    avatar: '',
    joiningDate: '2025-01-01',
    ...overrides,
  };
}

function makeLead(overrides: Partial<Lead>): Lead {
  return {
    id: 'L-1',
    name: 'Test Lead',
    phone: '+91 98200 11111',
    email: 'lead@example.com',
    city: 'Virar',
    source: 'Meta Ads',
    campaign: 'WinterFest',
    projectInterested: 'Sky City Virar',
    propertyType: '2 BHK',
    budget: '5000000',
    assignedStaffId: 'emp_8',
    assignedTo: 'Shashank Tiwari',
    status: 'New Lead',
    priority: 'High',
    createdDate: '2026-12-01',
    notes: '',
    visitHistory: [],
    followUpHistory: [],
    ...overrides,
  };
}

const staffList: Staff[] = [
  makeStaff({ id: 'emp_8', name: 'Shashank Tiwari', location: 'Virar' }),
  makeStaff({ id: 'emp_9', name: 'Nitu Rajbhar', location: 'Palghar' }),
  makeStaff({ id: 'emp_accounts', name: 'Nandani Jha', role: 'Accountant', department: 'Accounts' }),
];

const sampleLeads: Lead[] = [
  // Phone 9820011111 appears twice (L1 Booked -> Unique master, L2 earlier duplicate)
  makeLead({
    id: 'L1',
    name: 'Ramesh Primary',
    phone: '+919820011111',
    status: 'Booked',
    assignedStaffId: 'emp_8',
    assignedTo: 'Shashank Tiwari',
    createdDate: '2026-12-05',
  }),
  makeLead({
    id: 'L2',
    name: 'Ramesh Duplicate',
    phone: '098200 11111',
    status: 'New Lead',
    assignedStaffId: '',
    assignedTo: 'Nitu Rajbhar', // name-only assignment
    createdDate: '2026-12-06',
  }),
  // Exact same ID appearing twice in input (must not duplicate on export)
  makeLead({
    id: 'L1',
    name: 'Ramesh Primary',
    phone: '+919820011111',
    status: 'Booked',
    assignedStaffId: 'emp_8',
    assignedTo: 'Shashank Tiwari',
    createdDate: '2026-12-05',
  }),
  // Single unique lead
  makeLead({
    id: 'L3',
    name: 'Priya Unique',
    phone: '+91 98765 43210',
    campaign: 'DiwaliPush',
    projectInterested: 'Rajlaxmi Park',
    source: 'Housing.com',
    assignedStaffId: 'emp_9',
    assignedTo: 'Nitu Rajbhar',
  }),
  // Unassigned lead with blank phone (must remain in Unique, never dropped)
  makeLead({
    id: 'L4',
    name: 'Walkin Blank Phone',
    phone: '',
    campaign: 'WalkinDrive',
    projectInterested: 'Rajlaxmi Park',
    source: 'Walk-in',
    assignedStaffId: '',
    assignedTo: 'Unassigned',
  }),
];

test('partitionLeadsForDownload separates unique and duplicate leads without missing or duplicated records', () => {
  const res = partitionLeadsForDownload(sampleLeads, DEFAULT_LEAD_DOWNLOAD_CONFIG, staffList);

  const uniqueIds = res.uniqueLeads.map(l => l.id);
  const dupIds = res.duplicateLeads.map(l => l.id);
  const bothIds = res.bothLeads.map(l => l.id);

  assert.deepEqual(uniqueIds.sort(), ['L1', 'L3', 'L4']);
  assert.deepEqual(dupIds, ['L2']);
  assert.deepEqual(bothIds.sort(), ['L1', 'L2', 'L3', 'L4']);

  // Zero overlap & exact completeness invariant
  const overlap = uniqueIds.filter(id => dupIds.includes(id));
  assert.equal(overlap.length, 0);
  assert.equal(uniqueIds.length + dupIds.length, bothIds.length);
  assert.equal(new Set(bothIds).size, bothIds.length);
  assert.equal(res.metaByLeadId.get('L2')?.masterLeadId, 'L1');
  assert.equal(res.metaByLeadId.get('L2')?.recordType, 'Duplicate');
  assert.equal(res.metaByLeadId.get('L1')?.recordType, 'Unique');
});

test('partitionLeadsForDownload filters by Sales Executive, Campaign, Project, and Source accurately', () => {
  const shashankOnly = partitionLeadsForDownload(
    sampleLeads,
    { ...DEFAULT_LEAD_DOWNLOAD_CONFIG, selectedExecutive: 'emp_8' },
    staffList
  );
  assert.deepEqual(shashankOnly.uniqueLeads.map(l => l.id), ['L1']);
  assert.deepEqual(shashankOnly.duplicateLeads.map(l => l.id), []);
  assert.deepEqual(shashankOnly.bothLeads.map(l => l.id), ['L1']);

  const nituOnly = partitionLeadsForDownload(
    sampleLeads,
    { ...DEFAULT_LEAD_DOWNLOAD_CONFIG, selectedExecutive: 'emp_9' },
    staffList
  );
  // L2 has name-only assignedTo 'Nitu Rajbhar' + is Duplicate of L1; L3 is Unique for Nitu
  assert.deepEqual(nituOnly.uniqueLeads.map(l => l.id), ['L3']);
  assert.deepEqual(nituOnly.duplicateLeads.map(l => l.id), ['L2']);
  assert.deepEqual(nituOnly.bothLeads.map(l => l.id).sort(), ['L2', 'L3']);

  const unassignedOnly = partitionLeadsForDownload(
    sampleLeads,
    { ...DEFAULT_LEAD_DOWNLOAD_CONFIG, selectedExecutive: 'Unassigned' },
    staffList
  );
  assert.deepEqual(unassignedOnly.uniqueLeads.map(l => l.id), ['L4']);
  assert.deepEqual(unassignedOnly.bothLeads.map(l => l.id), ['L4']);

  const projectFiltered = partitionLeadsForDownload(
    sampleLeads,
    { ...DEFAULT_LEAD_DOWNLOAD_CONFIG, selectedProject: 'Rajlaxmi Park', selectedSource: 'Housing.com' },
    staffList
  );
  assert.deepEqual(projectFiltered.bothLeads.map(l => l.id), ['L3']);
});

test('groupLeadsBySalesExecutive and buildLeadExportCSVPayload split records cleanly with exact counts', () => {
  const res = partitionLeadsForDownload(sampleLeads, DEFAULT_LEAD_DOWNLOAD_CONFIG, staffList);
  const bothLeads = getLeadsForDownloadScope(res, 'both');
  const buckets = groupLeadsBySalesExecutive(bothLeads, staffList);

  const totalAcrossBuckets = buckets.reduce((sum, b) => sum + b.leads.length, 0);
  assert.equal(totalAcrossBuckets, bothLeads.length);
  assert.deepEqual(
    buckets.map(b => ({ name: b.executiveLabel, count: b.leads.length })),
    [
      { name: 'Nitu Rajbhar', count: 2 },
      { name: 'Shashank Tiwari', count: 1 },
      { name: 'Unassigned', count: 1 },
    ]
  );

  const payload = buildLeadExportCSVPayload({
    records: res.duplicateLeads,
    metaByLeadId: res.metaByLeadId,
    config: DEFAULT_LEAD_DOWNLOAD_CONFIG,
    staffList,
    scope: 'duplicate',
  });
  assert.equal(payload.headers[1], 'Record Type');
  assert.equal(payload.rows.length, 1);
  assert.equal(payload.rows[0][0], 'L2');
  assert.equal(payload.rows[0][1], 'Duplicate');
  assert.equal(payload.rows[0][2], 'L1');

  // Accountant excluded from Sales Executive options
  const execOpts = buildSalesExecutiveOptions(sampleLeads, staffList);
  assert.ok(!execOpts.some(o => o.value === 'emp_accounts'));
  assert.ok(execOpts.some(o => o.value === 'emp_8'));
  assert.ok(execOpts.some(o => o.value === 'emp_9'));
});

test('UI separates configuration/filters into Settings while Lead Download page keeps only download functionality', () => {
  const settingsSrc = fs.readFileSync(path.join(ROOT, 'src/components/SettingsView.tsx'), 'utf8');
  const downloadStart = settingsSrc.indexOf('function DownloadLeadsTab(');
  const parseStart = settingsSrc.indexOf('const parseSettingsTabFromRoute');
  assert.ok(downloadStart !== -1 && parseStart > downloadStart);

  const downloadSection = settingsSrc.slice(downloadStart, parseStart);
  assert.ok(downloadSection.includes("triggerDownload('unique')"));
  assert.ok(downloadSection.includes("triggerDownload('duplicate')"));
  assert.ok(downloadSection.includes("triggerDownload('both')"));
  // Lead Download page must NOT embed SearchableSelect filters or <select> filter dropdowns
  assert.ok(!downloadSection.includes('<SearchableSelect'));
  assert.ok(!downloadSection.includes('<select'));

  // Settings LeadDownloadSettingsTab holds all filters and config options
  const configStart = settingsSrc.indexOf('function LeadDownloadSettingsTab(');
  assert.ok(configStart !== -1 && configStart < downloadStart);
  const configSection = settingsSrc.slice(configStart, downloadStart);
  assert.ok(configSection.includes('Filter by Sales Executive'));
  assert.ok(configSection.includes('separate_by_executive'));
  assert.ok(configSection.includes('All Campaigns'));
  assert.ok(configSection.includes('All Projects'));
  assert.ok(configSection.includes('All Sources'));
});
