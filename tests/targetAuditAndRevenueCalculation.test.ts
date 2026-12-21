import test from 'node:test';
import assert from 'node:assert/strict';
import {
  resolveEmployeeTarget,
  mergeEmployeeTargetsPreservingNewer,
  sanitizeEmployeeTargetsMap,
  calculateBranchEmployeeTargetSum,
} from '../src/services/targetService';
import {
  computeBranchAndEmployeeTargetReport,
  doesLeadBookingMatchStaff,
  resolveStaffCanonicalBranch,
} from '../src/utils/targetAuditUtils';
import {
  isSuperAdminOrDirector,
  isActualBranchHeadUser,
  canAccessView,
  canAccessRevenueReports,
} from '../src/auth/permissionService';
import { Lead, Staff } from '../src/types';

function makeStaff(overrides: Partial<Staff> & { id: string; name: string }): Staff {
  return {
    email: `${overrides.id}@growmore.com`,
    phone: '+91 90000 00000',
    role: 'Sales Executive',
    designation: 'Sales Executive',
    department: 'Sales',
    location: 'Palghar',
    status: 'Active',
    avatar: '',
    joiningDate: '2026-01-01',
    ...overrides,
  };
}

function makeBookingLead(overrides: Partial<Lead> & Record<string, any>): Lead {
  return {
    id: overrides.id || 'LD-1',
    leadId: overrides.leadId || 'LD-1',
    name: overrides.name || 'Test Client',
    phone: '+91 98765 43210',
    email: 'client@example.com',
    projectInterested: overrides.projectInterested || 'Growmore Park',
    city: overrides.city || 'Palghar',
    source: 'Meta',
    stage: overrides.stage || 'Booking Done',
    assignedTo: overrides.assignedTo || 'Shubham Pandey',
    assignedStaffId: overrides.assignedStaffId || 'emp_5',
    createdDate: overrides.createdDate || '2026-12-10T10:00:00.000Z',
    bookingApprovalStatus: overrides.bookingApprovalStatus || 'Approved',
    ...overrides,
  } as Lead;
}

test('Palghar employee 7.5 Cr assigned target is preserved without reverting to 5 Cr or default fallback', () => {
  const palgharStaff = makeStaff({
    id: 'emp_palghar_1',
    name: 'Palghar Sales Executive',
    location: 'Palghar',
    role: 'Sales Executive',
    salesTarget: 50000000, // stale 5 Cr fallback on Staff object must NOT override explicit target
  });

  const employeeTargetsMap: Record<string, any> = {
    '2026-11_emp_palghar_1': {
      staffId: 'emp_palghar_1',
      staffName: 'Palghar Sales Executive',
      targetMonth: '2026-11',
      salesTarget: 75000000,
      revenueTarget: 75000000,
      bookingUnitsTarget: 10,
      siteVisitsTarget: 30,
      updatedAt: 1795000000000,
    },
    // Even if a stale unscoped key with 5 Cr exists, latest explicit monthly entry must carry forward
    emp_palghar_1: {
      staffId: 'emp_palghar_1',
      staffName: 'Palghar Sales Executive',
      salesTarget: 50000000,
      revenueTarget: 50000000,
      bookingUnitsTarget: 5,
      siteVisitsTarget: 15,
    },
  };

  const novTarget = resolveEmployeeTarget(palgharStaff, employeeTargetsMap, '2026-11');
  assert.equal(novTarget.salesTarget, 75000000);
  assert.equal(novTarget.revenueTarget, 22500000);

  // Rolling into Dec 2026 without an explicit Dec entry yet carries forward 7.5 Cr, NOT 5 Cr
  const decTarget = resolveEmployeeTarget(palgharStaff, employeeTargetsMap, '2026-12');
  assert.equal(decTarget.salesTarget, 75000000);
  assert.equal(decTarget.revenueTarget, 22500000);
});

test('mergeEmployeeTargetsPreservingNewer never lets timestamp-less or older snapshots overwrite newer assigned targets', () => {
  const localNewer = {
    '2026-12_emp_5': {
      staffId: 'emp_5',
      staffName: 'Shubham Pandey',
      targetMonth: '2026-12',
      salesTarget: 75000000,
      revenueTarget: 75000000,
      bookingUnitsTarget: 8,
      siteVisitsTarget: 25,
      updatedAt: 2000,
    },
  };

  const staleCloudWithoutTs = {
    '2026-12_emp_5': {
      staffId: 'emp_5',
      staffName: 'Shubham Pandey',
      targetMonth: '2026-12',
      salesTarget: 50000000,
      revenueTarget: 50000000,
      bookingUnitsTarget: 5,
      siteVisitsTarget: 15,
    },
  };

  const staleCloudOlderTs = {
    '2026-12_emp_5': {
      staffId: 'emp_5',
      staffName: 'Shubham Pandey',
      targetMonth: '2026-12',
      salesTarget: 50000000,
      revenueTarget: 50000000,
      updatedAt: 1000,
    },
  };

  const mergedNoTs = mergeEmployeeTargetsPreservingNewer(localNewer, staleCloudWithoutTs);
  assert.equal(mergedNoTs['2026-12_emp_5'].salesTarget, 75000000);

  const mergedOlderTs = mergeEmployeeTargetsPreservingNewer(localNewer, staleCloudOlderTs);
  assert.equal(mergedOlderTs['2026-12_emp_5'].salesTarget, 75000000);

  // Explicit newer Admin update SHOULD replace older target
  const explicitNewerUpdate = {
    '2026-12_emp_5': {
      staffId: 'emp_5',
      staffName: 'Shubham Pandey',
      targetMonth: '2026-12',
      salesTarget: 80000000,
      revenueTarget: 80000000,
      updatedAt: 3000,
    },
  };
  const mergedUpdated = mergeEmployeeTargetsPreservingNewer(localNewer, explicitNewerUpdate);
  assert.equal(mergedUpdated['2026-12_emp_5'].salesTarget, 80000000);
});

test('sanitizeEmployeeTargetsMap removes accountant/legacy entries in-memory without touching valid targets', () => {
  const raw = {
    emp_5: { staffId: 'emp_5', staffName: 'Shubham Pandey', salesTarget: 75000000 },
    emp_20: { staffId: 'emp_20', staffName: 'Nandani Jha', salesTarget: 5000000 },
    emp_accounts: { staffId: 'emp_accounts', staffName: 'Accounts User', salesTarget: 1000000 },
    '2026-12_nandani jha': { staffId: 'emp_20', staffName: 'Nandani Jha', salesTarget: 2000000 },
  };
  const cleaned = sanitizeEmployeeTargetsMap(raw);
  assert.ok(cleaned.emp_5);
  assert.equal(cleaned.emp_5.salesTarget, 75000000);
  assert.equal(cleaned.emp_20, undefined);
  assert.equal(cleaned.emp_accounts, undefined);
  assert.equal(cleaned['2026-12_nandani jha'], undefined);
});

test('computeBranchAndEmployeeTargetReport computes employee, branch, and overall targets & Agreement Value revenue accurately', () => {
  const palgharHead = makeStaff({
    id: 'emp_5',
    name: 'Shubham Pandey',
    role: 'Branch Head',
    location: 'Palghar',
    salesAchieved: 50000000, // synthetic number that must be ignored
  });
  const palgharExec = makeStaff({
    id: 'emp_8',
    name: 'Shashank Tiwari',
    role: 'Sales Executive',
    location: 'Palghar',
  });
  const boisarHead = makeStaff({
    id: 'emp_3',
    name: 'Pooja Pandey',
    role: 'Branch Head',
    location: 'Boisar',
  });
  const accountant = makeStaff({
    id: 'emp_20',
    name: 'Nandani Jha',
    role: 'Accountant',
    department: 'Accounts',
    location: 'Head Office',
  });

  const staffList: Staff[] = [palgharHead, palgharExec, boisarHead, accountant];

  const employeeTargetsMap = {
    '2026-12_emp_5': {
      staffId: 'emp_5',
      staffName: 'Shubham Pandey',
      targetMonth: '2026-12',
      salesTarget: 75000000, // 7.5 Cr
      revenueTarget: 75000000,
      bookingUnitsTarget: 10,
      siteVisitsTarget: 25,
    },
    '2026-12_emp_8': {
      staffId: 'emp_8',
      staffName: 'Shashank Tiwari',
      targetMonth: '2026-12',
      salesTarget: 25000000, // 2.5 Cr
      revenueTarget: 25000000,
      bookingUnitsTarget: 5,
      siteVisitsTarget: 15,
    },
    '2026-12_emp_3': {
      staffId: 'emp_3',
      staffName: 'Pooja Pandey',
      targetMonth: '2026-12',
      salesTarget: 45000000, // 4.5 Cr
      revenueTarget: 45000000,
      bookingUnitsTarget: 8,
      siteVisitsTarget: 20,
    },
  };

  const leads: Lead[] = [
    // Confirmed Palghar booking: Agreement Value = 50L, All-Inclusive = 60L -> must use 50L!
    makeBookingLead({
      id: 'L1',
      leadId: 'LD-101',
      assignedStaffId: 'emp_5',
      assignedTo: 'Shubham Pandey',
      city: 'Palghar',
      branch: 'Palghar',
      agreementValue: 5000000,
      allInclusiveValue: 6000000,
      brokerageAmount: '150000',
      bookingApprovalStatus: 'Approved',
      bookedAt: '2026-12-05T12:00:00.000Z',
    }),
    // Confirmed Palghar booking for emp_8: Agreement Value = 25L
    makeBookingLead({
      id: 'L2',
      leadId: 'LD-102',
      assignedStaffId: 'emp_8',
      assignedTo: 'Shashank Tiwari',
      city: 'Palghar',
      branch: 'Palghar',
      agreementValue: 2500000,
      allInclusiveValue: 3000000,
      bookingApprovalStatus: 'Approved',
      bookedAt: '2026-12-08T12:00:00.000Z',
    }),
    // Cancelled Palghar booking -> must be EXCLUDED from achieved revenue & booking count
    makeBookingLead({
      id: 'L3',
      leadId: 'LD-103',
      assignedStaffId: 'emp_5',
      assignedTo: 'Shubham Pandey',
      city: 'Palghar',
      branch: 'Palghar',
      agreementValue: 9000000,
      bookingApprovalStatus: 'Cancelled',
      bookingCancelled: true,
      bookedAt: '2026-12-09T12:00:00.000Z',
    }),
    // Unapproved/pending Palghar booking -> must be EXCLUDED
    makeBookingLead({
      id: 'L4',
      leadId: 'LD-104',
      assignedStaffId: 'emp_5',
      assignedTo: 'Shubham Pandey',
      city: 'Palghar',
      branch: 'Palghar',
      agreementValue: 4000000,
      bookingApprovalStatus: 'Pending Approval',
      bookedAt: '2026-12-10T12:00:00.000Z',
    }),
    // Confirmed Boisar booking -> Agreement Value = 45L
    makeBookingLead({
      id: 'L5',
      leadId: 'LD-105',
      assignedStaffId: 'emp_3',
      assignedTo: 'Pooja Pandey',
      city: 'Boisar',
      branch: 'Boisar',
      agreementValue: 4500000,
      allInclusiveValue: 5500000,
      bookingApprovalStatus: 'Approved',
      bookedAt: '2026-12-12T12:00:00.000Z',
    }),
  ];

  // Auto-sum check: Palghar sum = 7.5 Cr + 2.5 Cr = 10 Cr
  const palgharSum = calculateBranchEmployeeTargetSum('Palghar', staffList, employeeTargetsMap, '2026-12');
  assert.equal(palgharSum.totalSalesTarget, 100000000);
  assert.equal(palgharSum.employeeCount, 2);

  const report = computeBranchAndEmployeeTargetReport({
    leads,
    staffList,
    employeeTargetsMap,
    branchTargetsMap: {
      Palghar: { svTarget: 40, bookingTarget: 15, salesTarget: 100000000, revenueTarget: 30000000 },
      Boisar: { svTarget: 20, bookingTarget: 8, salesTarget: 45000000, revenueTarget: 13500000 },
    },
    periodKey: '2026-12',
    filterByPeriod: true,
  });

  const palgharBranch = report.branches.find((b) => b.branchName === 'Palghar')!;
  assert.ok(palgharBranch);
  assert.equal(palgharBranch.officialBranchTarget.salesTarget, 100000000);
  assert.equal(palgharBranch.employeeSumSalesTarget, 100000000);
  assert.equal(palgharBranch.confirmedBookingsCount, 2);
  // 50L + 25L = 75L (Agreement Value only; excludes cancelled L3, pending L4, and All-Inclusive amounts)
  assert.equal(palgharBranch.actualRevenueAgreementValue, 7500000);

  const shubhamPerf = palgharBranch.employees.find((e) => e.staffId === 'emp_5')!;
  assert.equal(shubhamPerf.assignedSalesTarget, 75000000);
  assert.equal(shubhamPerf.actualRevenueAgreementValue, 5000000);
  assert.equal(shubhamPerf.confirmedBookingsCount, 1);

  const boisarBranch = report.branches.find((b) => b.branchName === 'Boisar')!;
  assert.equal(boisarBranch.actualRevenueAgreementValue, 4500000);

  // Overall totals across branches: 75L + 45L = 1.2 Cr (12000000)
  assert.equal(report.totalActualRevenueAgreementValue, 12000000);
  assert.equal(report.totalConfirmedBookings, 3);
  assert.equal(doesLeadBookingMatchStaff(leads[0], palgharHead), true);
  assert.equal(resolveStaffCanonicalBranch(palgharHead), 'Palghar');
});

test('Target management authorization allows Admin edit, grants Branch Head scoped access, and blocks unauthorized edits', () => {
  const admin = makeStaff({ id: 'emp_admin', name: 'Sandeep Sharma', role: 'Super Admin', location: 'Head Office' });
  const branchHead = makeStaff({ id: 'emp_5', name: 'Shubham Pandey', role: 'Branch Head', location: 'Palghar' });
  const salesExec = makeStaff({ id: 'emp_12', name: 'Amitabh', role: 'Sales Executive', location: 'Palghar' });
  const accountant = makeStaff({ id: 'emp_20', name: 'Nandani Jha', role: 'Accountant', department: 'Accounts', location: 'Head Office' });

  // Only Admin/Director can mutate targets (server & UI write gate)
  assert.equal(isSuperAdminOrDirector(admin), true);
  assert.equal(isSuperAdminOrDirector(branchHead), false);
  assert.equal(isSuperAdminOrDirector(salesExec), false);
  assert.equal(isSuperAdminOrDirector(accountant), false);

  // Branch Head CAN view Employee Targets & own-branch Revenue Reports, while Sales Exec cannot access Revenue Reports
  assert.equal(canAccessView(branchHead, 'settings/employee-targets').allowed, true);
  assert.equal(isActualBranchHeadUser(branchHead), true);
  assert.deepEqual(canAccessRevenueReports(admin), { allowed: true, scope: 'all' });
  assert.deepEqual(canAccessRevenueReports(branchHead), { allowed: true, scope: 'own_branch', branch: 'Palghar' });
  assert.equal(canAccessRevenueReports(salesExec).allowed, false);
  assert.equal(canAccessView(salesExec, 'reports/revenue').allowed, false);
});
