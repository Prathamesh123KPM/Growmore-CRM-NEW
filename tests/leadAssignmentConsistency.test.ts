import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { RAW_STAFF_LIST } from '../src/data';
import {
  getRelevantAssignableStaff,
  getConsistentAssigneeOptions,
  getConsistentProjectsList,
  getConsistentProjectOptions,
  getDefaultProjectForUser,
  resolveDefaultAssigneeForContext,
  buildConsistentLeadAssignmentUpdate,
  isRelevantSalesAssignee,
  mapProjectToKnownBranch,
} from '../src/utils/leadAssignmentUtils';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT = path.resolve(__dirname, '..');

const superAdmin = RAW_STAFF_LIST.find(s => s.id === 'emp_1')!;
const boisarHead = RAW_STAFF_LIST.find(s => s.id === 'emp_3')!;
const virarHead = RAW_STAFF_LIST.find(s => s.id === 'emp_4')!;
const palgharHead = RAW_STAFF_LIST.find(s => s.id === 'emp_5')!;
const virarExecNilesh = RAW_STAFF_LIST.find(s => s.id === 'emp_10')!;
const accountant = RAW_STAFF_LIST.find(s => s.id === 'emp_accounts')!;

test('isRelevantSalesAssignee excludes Admin, Director, Accountant, Inactive, and pure Telecallers', () => {
  assert.equal(isRelevantSalesAssignee(superAdmin), false);
  assert.equal(isRelevantSalesAssignee(RAW_STAFF_LIST.find(s => s.id === 'emp_2')), false);
  assert.equal(isRelevantSalesAssignee(accountant), false);
  assert.equal(isRelevantSalesAssignee(RAW_STAFF_LIST.find(s => s.id === 'emp_15')), false); // Pinki Sahani Telecaller
  assert.equal(isRelevantSalesAssignee(boisarHead), true);
  assert.equal(isRelevantSalesAssignee(virarExecNilesh), true);
  assert.equal(isRelevantSalesAssignee(RAW_STAFF_LIST.find(s => s.id === 'emp_17')), true); // Devanshi Telecaller & Sales Exec
});

test('getRelevantAssignableStaff shows only 2-3 relevant Sales Executive names per selected project/branch', () => {
  const palgharStaff = getRelevantAssignableStaff({
    currentUser: superAdmin,
    allStaff: RAW_STAFF_LIST,
    projectName: 'Bafna Complex',
  });
  assert.ok(palgharStaff.length >= 2 && palgharStaff.length <= 3, `Expected 2-3 Palghar names, got ${palgharStaff.length}`);
  assert.ok(palgharStaff.some(s => s.id === 'emp_5'));
  assert.ok(palgharStaff.every(s => s.id !== 'emp_1' && s.id !== 'emp_accounts'));

  const boisarStaff = getRelevantAssignableStaff({
    currentUser: superAdmin,
    allStaff: RAW_STAFF_LIST,
    projectName: 'Agami Sapphire',
  });
  assert.ok(boisarStaff.length >= 2 && boisarStaff.length <= 3, `Expected 2-3 Boisar names, got ${boisarStaff.length}`);
  assert.ok(boisarStaff.some(s => s.id === 'emp_3'));

  const virarStaff = getRelevantAssignableStaff({
    currentUser: superAdmin,
    allStaff: RAW_STAFF_LIST,
    projectName: 'Joyville Virar',
  });
  assert.ok(virarStaff.length >= 2 && virarStaff.length <= 3, `Expected 2-3 Virar names, got ${virarStaff.length}`);
  assert.ok(virarStaff.some(s => s.id === 'emp_4'));
  assert.ok(virarStaff.some(s => s.id === 'emp_10'));

  const saphaleStaff = getRelevantAssignableStaff({
    currentUser: superAdmin,
    allStaff: RAW_STAFF_LIST,
    leadBranch: 'Saphale',
  });
  assert.ok(saphaleStaff.length >= 1 && saphaleStaff.length <= 3);
  assert.ok(saphaleStaff.some(s => s.id === 'emp_6'));

  // Even without a specific project/branch, cap to at most 3 relevant names instead of all 18 users
  const defaultCap = getRelevantAssignableStaff({
    currentUser: superAdmin,
    allStaff: RAW_STAFF_LIST,
  });
  assert.ok(defaultCap.length <= 3);
});

test('getConsistentAssigneeOptions respects branch permissions for branch staff', () => {
  const virarOpts = getConsistentAssigneeOptions({
    currentUser: virarHead,
    allStaff: RAW_STAFF_LIST,
    projectName: 'Bafna Complex', // Palghar project must NOT override Virar Branch Head boundaries
  });
  assert.ok(virarOpts.length >= 2 && virarOpts.length <= 3);
  assert.ok(virarOpts.every(o => ['emp_4', 'emp_10', 'emp_17'].includes(o.id)));
});

test('getConsistentProjectsList and getConsistentProjectOptions provide consistent deduplicated projects', () => {
  const allList = getConsistentProjectsList(superAdmin);
  const allOpts = getConsistentProjectOptions(superAdmin, ['Custom Special Tower', 'joyville virar']);
  assert.ok(allList.length > 0);
  // Deduplicates case-insensitively and preserves custom project
  assert.equal(allOpts.filter(o => o.label.toLowerCase() === 'joyville virar').length, 1);
  assert.ok(allOpts.some(o => o.id === 'Custom Special Tower'));

  const defaultPalgharProj = getDefaultProjectForUser(palgharHead);
  assert.ok(defaultPalgharProj.length > 0);
  assert.equal(mapProjectToKnownBranch('Mahavir Kalp'), 'Virar');
});

test('buildConsistentLeadAssignmentUpdate and resolveDefaultAssigneeForContext map Sales Executive & Project accurately', () => {
  const defaultExecForVirar = resolveDefaultAssigneeForContext({
    currentUser: superAdmin,
    allStaff: RAW_STAFF_LIST,
    projectName: 'Joyville Virar',
  });
  assert.ok(['emp_4', 'emp_10', 'emp_17'].includes(defaultExecForVirar));

  const mapped = buildConsistentLeadAssignmentUpdate({
    baseLead: { telecallerStaffId: 'emp_9', telecallerName: 'Nitu Rajbhar' },
    projectInterested: 'Joyville Virar',
    targetStaff: virarExecNilesh,
  });

  assert.equal(mapped.assignedStaffId, 'emp_10');
  assert.equal(mapped.assignedTo, 'Nilesh Bhagat');
  assert.equal(mapped.projectInterested, 'Joyville Virar');
  assert.equal(mapped.project, 'Joyville Virar');
  assert.equal(mapped.branch, 'Virar');
  assert.equal(mapped.isManuallyAssigned, true);
  assert.equal(mapped.transferLocked, true);
  // Assigning to a Sales Executive must preserve original Telecaller rather than overwriting it
  assert.equal(mapped.telecallerStaffId, 'emp_9');
  assert.equal(mapped.telecallerName, 'Nitu Rajbhar');
});

test('Lead Add, Lead Edit, Detail Transfer, Bulk Upload, and Bulk Transfer use unified helper across CRM', () => {
  const leadsViewSrc = fs.readFileSync(path.join(ROOT, 'src/components/LeadsView.tsx'), 'utf8');
  assert.ok(leadsViewSrc.includes('getConsistentAssigneeOptions('));
  assert.ok(leadsViewSrc.includes('getConsistentProjectOptions('));
  assert.ok(leadsViewSrc.includes('buildConsistentLeadAssignmentUpdate('));

  const leadsPagesSrc = fs.readFileSync(path.join(ROOT, 'src/pages/leads/LeadsPages.tsx'), 'utf8');
  assert.ok(leadsPagesSrc.includes('getConsistentAssigneeOptions('));
  assert.ok(leadsPagesSrc.includes('getConsistentProjectOptions('));
  assert.ok(leadsPagesSrc.includes('getRelevantAssignableStaff('));
  assert.ok(leadsPagesSrc.includes('buildConsistentLeadAssignmentUpdate('));

  const bulkUploadSrc = fs.readFileSync(path.join(ROOT, 'src/components/BulkUploadLeadsModal.tsx'), 'utf8');
  assert.ok(bulkUploadSrc.includes('getConsistentProjectsList('));
  assert.ok(bulkUploadSrc.includes('getConsistentAssigneeOptions('));
  assert.ok(bulkUploadSrc.includes('buildConsistentLeadAssignmentUpdate('));
});
