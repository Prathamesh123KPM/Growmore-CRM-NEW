import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  scopeTargetsForUser,
  doesTargetEntryBelongToStaff,
} from '../src/services/targetService';
import {
  scopeBookingRecordsForUser,
  canUserAccessBookingRecord,
} from '../src/utils/bookingAccessUtils';
import { extractUserFromRequest } from '../src/auth/permissionService';
import { RAW_STAFF_LIST } from '../src/data';
import { Lead, Staff } from '../src/types';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT = path.resolve(__dirname, '..');

function makeStaff(overrides: Partial<Staff>): Staff {
  return {
    id: 'emp_test',
    name: 'Test Staff',
    email: 'test@growmore.com',
    phone: '9999999999',
    role: 'Sales Executive',
    designation: 'Sales Executive',
    department: 'Sales',
    location: 'Palghar',
    status: 'Active',
    avatar: '',
    joiningDate: '2025-01-01',
    ...overrides,
  };
}

const adminUser = makeStaff({
  id: 'emp_1',
  name: 'Sandeep Sharma',
  role: 'Super Admin',
  designation: 'MD & CEO',
  location: 'Head Office',
});

const palgharHead = makeStaff({
  id: 'emp_5',
  name: 'Shubham Pandey',
  role: 'Branch Head',
  designation: 'Branch Head Palghar',
  location: 'Palghar',
});

const virarHead = makeStaff({
  id: 'emp_4',
  name: 'Arvind Sharma',
  role: 'Branch Head',
  designation: 'Branch Head Virar',
  location: 'Virar',
});

const virarExecOne = makeStaff({
  id: 'emp_virar_exec_1',
  name: 'Virar Exec One',
  role: 'Sales Executive',
  designation: 'Sales Executive',
  location: 'Virar',
});

const virarExecTwo = makeStaff({
  id: 'emp_virar_exec_2',
  name: 'Virar Exec Two',
  role: 'Sales Executive',
  designation: 'Sales Executive',
  location: 'Virar',
});

const palgharTelecaller = makeStaff({
  id: 'emp_palghar_tc_1',
  name: 'Palghar Telecaller',
  role: 'Telecaller',
  designation: 'Telecaller',
  location: 'Palghar',
});

const accountantUser = makeStaff({
  id: 'emp_accounts',
  name: 'Nandani Jha',
  role: 'Accountant',
  designation: 'Accountant',
  department: 'Accounts',
  location: 'Saphale',
});

const staffPool: Staff[] = [
  adminUser,
  palgharHead,
  virarHead,
  virarExecOne,
  virarExecTwo,
  palgharTelecaller,
  accountantUser,
];

const sampleTargetsState = {
  branchUpdatedAt: 1000,
  employeeUpdatedAt: 2000,
  branchTargets: {
    Boisar: { svTarget: 50, bookingTarget: 10, salesTarget: 45000000, revenueTarget: 13500000 },
    Virar: { svTarget: 60, bookingTarget: 12, salesTarget: 55000000, revenueTarget: 16500000 },
    Palghar: { svTarget: 70, bookingTarget: 15, salesTarget: 75000000, revenueTarget: 22500000 },
    Saphale: { svTarget: 40, bookingTarget: 8, salesTarget: 25000000, revenueTarget: 7500000 },
  },
  employeeTargets: {
    '2026-12_emp_5': { staffId: 'emp_5', staffName: 'Shubham Pandey', targetMonth: '2026-12', salesTarget: 30000000 },
    '2026-12_emp_4': { staffId: 'emp_4', staffName: 'Arvind Sharma', targetMonth: '2026-12', salesTarget: 25000000 },
    '2026-12_emp_virar_exec_1': { staffId: 'emp_virar_exec_1', staffName: 'Virar Exec One', targetMonth: '2026-12', salesTarget: 15000000 },
    '2026-12_emp_virar_exec_2': { staffId: 'emp_virar_exec_2', staffName: 'Virar Exec Two', targetMonth: '2026-12', salesTarget: 12000000 },
    '2026-12_emp_palghar_tc_1': { staffId: 'emp_palghar_tc_1', staffName: 'Palghar Telecaller', targetMonth: '2026-12', salesTarget: 5000000 },
  },
};

test('scopeTargetsForUser grants Admin full access to all branches and staff targets', () => {
  const adminScoped = scopeTargetsForUser(sampleTargetsState, adminUser, staffPool);
  assert.deepEqual(Object.keys(adminScoped.branchTargets).sort(), ['Boisar', 'Palghar', 'Saphale', 'Virar']);
  assert.equal(Object.keys(adminScoped.employeeTargets).length, 5);
});

test('scopeTargetsForUser restricts Branch Heads strictly to their own branch target and own branch staff targets', () => {
  const palgharScoped = scopeTargetsForUser(sampleTargetsState, palgharHead, staffPool);
  assert.deepEqual(Object.keys(palgharScoped.branchTargets), ['Palghar']);
  assert.deepEqual(
    Object.keys(palgharScoped.employeeTargets).sort(),
    ['2026-12_emp_5', '2026-12_emp_palghar_tc_1']
  );

  const virarScoped = scopeTargetsForUser(sampleTargetsState, virarHead, staffPool);
  assert.deepEqual(Object.keys(virarScoped.branchTargets), ['Virar']);
  assert.deepEqual(
    Object.keys(virarScoped.employeeTargets).sort(),
    ['2026-12_emp_4', '2026-12_emp_virar_exec_1', '2026-12_emp_virar_exec_2']
  );
});

test('scopeTargetsForUser hides all branch targets and other staff targets from regular staff', () => {
  const exec1Scoped = scopeTargetsForUser(sampleTargetsState, virarExecOne, staffPool);
  assert.deepEqual(exec1Scoped.branchTargets, {});
  assert.deepEqual(Object.keys(exec1Scoped.employeeTargets), ['2026-12_emp_virar_exec_1']);

  const tcScoped = scopeTargetsForUser(sampleTargetsState, palgharTelecaller, staffPool);
  assert.deepEqual(tcScoped.branchTargets, {});
  assert.deepEqual(Object.keys(tcScoped.employeeTargets), ['2026-12_emp_palghar_tc_1']);

  // Accountant and unauthenticated users receive empty targets
  assert.deepEqual(scopeTargetsForUser(sampleTargetsState, accountantUser, staffPool).branchTargets, {});
  assert.deepEqual(scopeTargetsForUser(sampleTargetsState, accountantUser, staffPool).employeeTargets, {});
  assert.deepEqual(scopeTargetsForUser(sampleTargetsState, null, staffPool).branchTargets, {});
  assert.deepEqual(scopeTargetsForUser(sampleTargetsState, null, staffPool).employeeTargets, {});
});

test('doesTargetEntryBelongToStaff matches strictly on staffId when present', () => {
  const entryWithOtherId = { staffId: 'emp_virar_exec_2', staffName: 'Virar Exec One' };
  assert.equal(doesTargetEntryBelongToStaff('2026-12_emp_virar_exec_1', entryWithOtherId, virarExecOne), false);
  assert.equal(doesTargetEntryBelongToStaff('2026-12_emp_virar_exec_2', entryWithOtherId, virarExecTwo), true);
});

function makeBookedLead(overrides: Partial<Lead>): Lead {
  return {
    id: 'BK-0',
    name: 'Client',
    phone: '9800000000',
    email: '',
    city: '',
    source: 'Meta Ads',
    status: 'Booked',
    projectInterested: 'General Project',
    propertyType: '2 BHK',
    budget: '5000000',
    assignedStaffId: '',
    assignedTo: '',
    priority: 'High',
    createdDate: '2026-12-20',
    notes: '',
    visitHistory: [],
    followUpHistory: [],
    ...overrides,
  };
}

test('staff members only view their own bookings and cannot view colleagues or cross-branch bookings', () => {
  const bookings: Lead[] = [
    makeBookedLead({
      id: 'BK-V1',
      name: 'Client V1',
      phone: '9800000001',
      projectInterested: 'Super Home Virar',
      assignedStaffId: virarExecOne.id,
      assignedTo: virarExecOne.name,
      bookingAgreementValue: 5000000,
    }),
    makeBookedLead({
      id: 'BK-V2',
      name: 'Client V2',
      phone: '9800000002',
      projectInterested: 'Super Home Virar',
      assignedStaffId: virarExecTwo.id,
      assignedTo: virarExecTwo.name,
      bookingAgreementValue: 6000000,
    }),
    makeBookedLead({
      id: 'BK-P1',
      name: 'Client P1',
      phone: '9800000003',
      source: 'Walk-in',
      projectInterested: 'Palghar Project',
      assignedStaffId: palgharHead.id,
      assignedTo: palgharHead.name,
      bookingAgreementValue: 7000000,
    }),
  ];

  assert.deepEqual(
    scopeBookingRecordsForUser(bookings, virarExecOne, staffPool).map(b => b.id),
    ['BK-V1']
  );
  assert.equal(canUserAccessBookingRecord(virarExecOne, bookings[1], staffPool), false);
  assert.equal(canUserAccessBookingRecord(virarExecOne, bookings[2], staffPool), false);

  assert.deepEqual(
    scopeBookingRecordsForUser(bookings, virarHead, staffPool).map(b => b.id),
    ['BK-V1', 'BK-V2']
  );
  assert.deepEqual(
    scopeBookingRecordsForUser(bookings, adminUser, staffPool).map(b => b.id),
    ['BK-V1', 'BK-V2', 'BK-P1']
  );
});

test('extractUserFromRequest + scopeTargetsForUser filters real server target headers properly', () => {
  const realBranchHead = RAW_STAFF_LIST.find(s => s.id === 'emp_5');
  const realSalesExec = RAW_STAFF_LIST.find(
    s => s.status === 'Active' && s.role === 'Sales Executive'
  );
  assert.ok(realBranchHead, 'Palghar Branch Head emp_5 should exist in RAW_STAFF_LIST');
  assert.ok(realSalesExec, 'At least one active Sales Executive should exist in RAW_STAFF_LIST');

  const reqHead = extractUserFromRequest({
    headers: { 'x-user-id': realBranchHead.id, 'x-user-role': realBranchHead.role },
  });
  const scopedHead = scopeTargetsForUser(sampleTargetsState, reqHead, RAW_STAFF_LIST);
  assert.deepEqual(Object.keys(scopedHead.branchTargets), ['Palghar']);

  const reqExec = extractUserFromRequest({
    headers: { 'x-user-id': realSalesExec.id, 'x-user-role': realSalesExec.role },
  });
  const execTargetsPayload = {
    branchTargets: sampleTargetsState.branchTargets,
    employeeTargets: {
      [`2026-12_${realSalesExec.id}`]: {
        staffId: realSalesExec.id,
        staffName: realSalesExec.name,
        targetMonth: '2026-12',
        salesTarget: 10000000,
      },
      '2026-12_emp_5': {
        staffId: 'emp_5',
        staffName: 'Shubham Pandey',
        targetMonth: '2026-12',
        salesTarget: 30000000,
      },
    },
  };
  const scopedExec = scopeTargetsForUser(execTargetsPayload, reqExec, RAW_STAFF_LIST);
  assert.deepEqual(scopedExec.branchTargets, {});
  assert.deepEqual(Object.keys(scopedExec.employeeTargets), [`2026-12_${realSalesExec.id}`]);
});

test('UI and API enforce target, branch target, staff profile, and report scoping across roles', () => {
  const serverSrc = fs.readFileSync(path.join(ROOT, 'server.ts'), 'utf8');
  assert.ok(serverSrc.includes('scopeTargetsForUser(rawTargets, reqUser, RAW_STAFF_LIST)'));

  const empTargetsSrc = fs.readFileSync(path.join(ROOT, 'src/components/EmployeeTargetsPage.tsx'), 'utf8');
  assert.ok(empTargetsSrc.includes('isPersonalStaffViewer'));
  assert.ok(empTargetsSrc.includes('if (!isAdminSandeep && !isBranchHeadViewer) {\n      return [];\n    }'));

  const branchesSrc = fs.readFileSync(path.join(ROOT, 'src/components/BranchesView.tsx'), 'utf8');
  assert.ok(branchesSrc.includes('{isBranchHeadOrAdmin && ('));
  assert.ok(!branchesSrc.includes('Total of All Branch Targets (4 Branches)'));
  assert.ok(branchesSrc.includes('(isBranchHeadOrAdmin || m.id === currentUser.id)'));

  const staffViewSrc = fs.readFileSync(path.join(ROOT, 'src/components/StaffView.tsx'), 'utf8');
  assert.ok(staffViewSrc.includes('else if (s.id !== currentUser?.id) {\n        return false;\n      }'));

  const profileSrc = fs.readFileSync(path.join(ROOT, 'src/pages/staff/EmployeeProfilePage.tsx'), 'utf8');
  assert.ok(profileSrc.includes('selectableStaff'));
  assert.ok(profileSrc.includes('doesLeadBookingMatchStaff(l, employee)'));

  const appSrc = fs.readFileSync(path.join(ROOT, 'src/App.tsx'), 'utf8');
  assert.ok(appSrc.includes('currentUser={currentUser}'));

  const reportsSrc = fs.readFileSync(path.join(ROOT, 'src/pages/reports/ReportsPages.tsx'), 'utf8');
  assert.ok(reportsSrc.includes('!isSuperAdminOrDirector(activeUser) &&'));
  assert.ok(reportsSrc.includes('!isActualBranchHeadUser(activeUser)'));
});
