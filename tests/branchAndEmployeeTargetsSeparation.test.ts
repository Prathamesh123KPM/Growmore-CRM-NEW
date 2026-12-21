import test from 'node:test';
import assert from 'node:assert/strict';
import {
  TARGETS_STORAGE_KEY,
  EMPLOYEE_TARGETS_STORAGE_KEY,
  getStoredBranchTargets,
  saveStoredBranchTargets,
  getStoredEmployeeTargets,
  saveStoredEmployeeTargets,
  calculateBranchEmployeeTargetSum,
  getBranchTargetComparison,
  resolveEmployeeTarget,
  removeEmployeeTarget,
  syncBranchTargetsFromEmployeeTargets,
  getBranchStaff
} from '../src/services/targetService';
import { DEFAULT_BRANCH_TARGETS } from '../src/components/BranchesView';
import { Staff } from '../src/types';

// Mock localStorage for Node test environment
const mockStorage: Record<string, string> = {};
(global as any).localStorage = {
  getItem: (key: string) => mockStorage[key] || null,
  setItem: (key: string, val: string) => { mockStorage[key] = String(val); },
  removeItem: (key: string) => { delete mockStorage[key]; },
  clear: () => {
    Object.keys(mockStorage).forEach(k => delete mockStorage[k]);
  }
};
(global as any).window = {
  dispatchEvent: () => true,
  addEventListener: () => {},
  removeEventListener: () => {}
};

test('Requirement 1: Branch targets and employee targets use separate storage keys', () => {
  assert.notEqual(TARGETS_STORAGE_KEY, EMPLOYEE_TARGETS_STORAGE_KEY);
  assert.equal(TARGETS_STORAGE_KEY, 'boss_crm_branch_targets_v3_fixed');
  assert.equal(EMPLOYEE_TARGETS_STORAGE_KEY, 'boss_crm_employee_targets_v1');
});

test('Requirement 2: Adding, editing, or removing active employee targets automatically recalculates branch total target', () => {
  (global as any).localStorage.clear();
  (globalThis as any).__DISABLE_CLOUD_SYNC__ = true;

  const activeStaff: Staff[] = [
    {
      id: 'emp_3',
      name: 'Pooja Pandey',
      role: 'Branch Head',
      status: 'Active',
      email: 'pooja@growmore.com',
      location: 'Boisar',
      branch: 'Boisar',
      salesTarget: 25000000,
      targetLeads: 6,
      siteVisitsCount: 20
    },
    {
      id: 'emp_new_1',
      name: 'Rohan Sharma',
      role: 'Sales Executive',
      status: 'Active',
      email: 'rohan@growmore.com',
      location: 'Boisar',
      branch: 'Boisar',
      salesTarget: 15000000,
      targetLeads: 4,
      siteVisitsCount: 15
    }
  ];

  const now = new Date();
  const periodKey = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;

  // 1. Admin assigns targets for initial active staff -> Boisar branch target becomes 2.5 Cr + 1.5 Cr = 4.0 Cr
  const mapAfterAdd: Record<string, any> = {
    [`${periodKey}_emp_3`]: {
      staffId: 'emp_3',
      staffName: 'Pooja Pandey',
      targetMonth: periodKey,
      salesTarget: 25000000,
      revenueTarget: 7500000,
      bookingUnitsTarget: 6,
      siteVisitsTarget: 20
    },
    [`${periodKey}_emp_new_1`]: {
      staffId: 'emp_new_1',
      staffName: 'Rohan Sharma',
      targetMonth: periodKey,
      salesTarget: 15000000,
      revenueTarget: 4500000,
      bookingUnitsTarget: 4,
      siteVisitsTarget: 15
    }
  };
  saveStoredEmployeeTargets(mapAfterAdd, { staffList: activeStaff, periodKey });

  let boisarBranch = getStoredBranchTargets()['Boisar'];
  assert.equal(boisarBranch.salesTarget, 40000000, 'Branch sales target must equal sum of active employees (4 Cr)');
  assert.equal(boisarBranch.bookingTarget, 10, 'Branch booking target must equal 6 + 4 = 10 deals');
  assert.equal(boisarBranch.svTarget, 35, 'Branch SV target must equal 20 + 15 = 35 visits');

  // 2. New employee joins and gets assigned ₹1.0 Cr, 3 deals, 12 visits -> branch total auto-updates to 5.0 Cr, 13 deals, 47 visits
  const newJoiner: Staff = {
    id: 'emp_new_2',
    name: 'Meera Nair',
    role: 'Sales Executive',
    status: 'Active',
    email: 'meera@growmore.com',
    location: 'Boisar',
    branch: 'Boisar',
    salesTarget: 10000000,
    targetLeads: 3,
    siteVisitsCount: 12
  };
  const staffWithNewJoiner = [...activeStaff, newJoiner];
  const mapAfterJoiner = {
    ...mapAfterAdd,
    [`${periodKey}_emp_new_2`]: {
      staffId: 'emp_new_2',
      staffName: 'Meera Nair',
      targetMonth: periodKey,
      salesTarget: 10000000,
      revenueTarget: 3000000,
      bookingUnitsTarget: 3,
      siteVisitsTarget: 12
    }
  };
  saveStoredEmployeeTargets(mapAfterJoiner, { staffList: staffWithNewJoiner, periodKey });

  boisarBranch = getStoredBranchTargets()['Boisar'];
  assert.equal(boisarBranch.salesTarget, 50000000, 'Branch sales target auto-adds newly joined employee (5 Cr)');
  assert.equal(boisarBranch.bookingTarget, 13);
  assert.equal(boisarBranch.svTarget, 47);

  // 3. Edit an employee target -> branch total reflects edited amount
  const mapAfterEdit = {
    ...mapAfterJoiner,
    [`${periodKey}_emp_new_1`]: {
      ...mapAfterJoiner[`${periodKey}_emp_new_1`],
      salesTarget: 20000000,
      revenueTarget: 6000000,
      bookingUnitsTarget: 5
    }
  };
  saveStoredEmployeeTargets(mapAfterEdit, { staffList: staffWithNewJoiner, periodKey });
  boisarBranch = getStoredBranchTargets()['Boisar'];
  assert.equal(boisarBranch.salesTarget, 55000000, 'Branch sales target reflects edited employee quota (5.5 Cr)');
  assert.equal(boisarBranch.bookingTarget, 14);

  // 4. Remove an employee target -> branch total subtracts removed target immediately
  removeEmployeeTarget(newJoiner, periodKey, staffWithNewJoiner);
  boisarBranch = getStoredBranchTargets()['Boisar'];
  assert.equal(boisarBranch.salesTarget, 45000000, 'Removing employee target subtracts it from branch total (4.5 Cr)');
  assert.equal(boisarBranch.bookingTarget, 11);
  assert.equal(boisarBranch.svTarget, 35);

  // 5. Inactive employee is excluded when recalculating branch total
  const staffWithInactive = staffWithNewJoiner.map(s =>
    s.id === 'emp_new_1' ? { ...s, status: 'Inactive' as const } : s
  );
  syncBranchTargetsFromEmployeeTargets(getStoredEmployeeTargets(), staffWithInactive, periodKey);
  boisarBranch = getStoredBranchTargets()['Boisar'];
  assert.equal(boisarBranch.salesTarget, 25000000, 'Inactive employee targets must be excluded from branch sum');
  assert.equal(boisarBranch.bookingTarget, 6);
  assert.equal(boisarBranch.svTarget, 20);
});

test('Requirement 3: Saving a branch target must NEVER overwrite employee target records', () => {
  const empTargetObj = {
    staffId: 'emp_4',
    staffName: 'Arvind Sharma',
    targetMonth: '2026-10',
    salesTarget: 20000000,
    revenueTarget: 20000000,
    bookingUnitsTarget: 5,
    siteVisitsTarget: 18,
    callsTargetPerDay: 40,
    cashCollectionsTarget: 6000000
  };

  saveStoredEmployeeTargets({
    'emp_4': empTargetObj
  });

  // Now an Admin updates Virar branch target
  saveStoredBranchTargets({
    ...getStoredBranchTargets(),
    'Virar': {
      svTarget: 60,
      bookingTarget: 12,
      salesTarget: 60000000,
      revenueTarget: 18000000
    }
  });

  // Verify employee target remains completely preserved and untouched
  const empTargetsAfter = getStoredEmployeeTargets();
  assert.equal(empTargetsAfter['emp_4'].salesTarget, 20000000);
  assert.equal(empTargetsAfter['emp_4'].bookingUnitsTarget, 5);
  assert.equal(empTargetsAfter['emp_4'].siteVisitsTarget, 18);
});

test('Requirement 4: calculateBranchEmployeeTargetSum correctly aggregates employee targets per branch', () => {
  const mockStaffList: Staff[] = [
    {
      id: 'emp_1',
      name: 'Sandeep Sharma',
      role: 'Super Admin',
      status: 'Active',
      email: 'sandeep@growmore.com',
      location: 'Boisar'
    },
    {
      id: 'emp_3',
      name: 'Pooja Pandey',
      role: 'Branch Head',
      status: 'Active',
      email: 'pooja@growmore.com',
      location: 'Boisar',
      salesTarget: 25000000,
      targetLeads: 6,
      siteVisitsCount: 20
    },
    {
      id: 'emp_10',
      name: 'Nilesh Bhagat',
      role: 'Sales Executive',
      status: 'Active',
      email: 'nilesh@growmore.com',
      location: 'Boisar',
      salesTarget: 15000000,
      targetLeads: 4,
      siteVisitsCount: 15
    },
    {
      id: 'emp_16',
      name: 'Vaibhavi Mehar',
      role: 'Telecaller',
      status: 'Active',
      email: 'vaibhavi@growmore.com',
      location: 'Boisar',
      salesTarget: 10000000,
      targetLeads: 3,
      siteVisitsCount: 15
    },
    // Staff in other branches
    {
      id: 'emp_4',
      name: 'Arvind Sharma',
      role: 'Branch Head',
      status: 'Active',
      email: 'arvind@growmore.com',
      location: 'Virar',
      salesTarget: 25000000,
      targetLeads: 6,
      siteVisitsCount: 20
    }
  ];

  const empMap = {
    '2026-10_emp_3': { salesTarget: 25000000, revenueTarget: 7500000, bookingUnitsTarget: 6, siteVisitsTarget: 20 },
    '2026-10_emp_10': { salesTarget: 15000000, revenueTarget: 4500000, bookingUnitsTarget: 4, siteVisitsTarget: 15 },
    '2026-10_emp_16': { salesTarget: 10000000, revenueTarget: 3000000, bookingUnitsTarget: 3, siteVisitsTarget: 15 }
  };

  const branchStaff = getBranchStaff('Boisar', mockStaffList);
  // Sandeep Sharma (Super Admin) must be excluded; Boisar sales staff (emp_3, emp_10, emp_16) included
  assert.equal(branchStaff.length, 3);
  assert.ok(!branchStaff.some(s => s.name.includes('Sandeep')));

  const sum = calculateBranchEmployeeTargetSum('Boisar', mockStaffList, empMap, '2026-10');
  assert.equal(sum.branchName, 'Boisar');
  assert.equal(sum.employeeCount, 3);
  assert.equal(sum.totalSalesTarget, 50000000); // 2.5 Cr + 1.5 Cr + 1.0 Cr = 5.0 Cr
  assert.equal(sum.totalBookingUnitsTarget, 13); // 6 + 4 + 3 = 13 deals
  assert.equal(sum.totalSiteVisitsTarget, 50); // 20 + 15 + 15 = 50 SVs
});

test('Requirement 5: getBranchTargetComparison shows branch target alongside employee target sum', () => {
  const branchTarget = {
    svTarget: 50,
    bookingTarget: 10,
    salesTarget: 45000000,
    revenueTarget: 13500000
  };

  const employeeSum = {
    branchName: 'Boisar',
    employeeCount: 3,
    totalSalesTarget: 42000000, // 4.2 Cr employees sum vs 4.5 Cr branch target
    totalRevenueTarget: 12600000,
    totalBookingUnitsTarget: 10, // 10 deals employees sum vs 10 deals branch target
    totalSiteVisitsTarget: 52, // 52 SVs employees sum vs 50 SVs branch target
    totalCallsTarget: 120,
    employees: []
  };

  const comparison = getBranchTargetComparison('Boisar', branchTarget, employeeSum);

  assert.equal(comparison.branchTarget.salesTarget, 45000000);
  assert.equal(comparison.employeeSum.totalSalesTarget, 42000000);
  assert.equal(comparison.salesGap, -3000000); // ₹30 L under-allocated
  assert.equal(comparison.salesAllocatedPct, 93); // 93% allocated

  assert.equal(comparison.branchTarget.bookingTarget, 10);
  assert.equal(comparison.employeeSum.totalBookingUnitsTarget, 10);
  assert.equal(comparison.bookingGap, 0); // perfectly matched
  assert.equal(comparison.bookingAllocatedPct, 100);

  assert.equal(comparison.branchTarget.svTarget, 50);
  assert.equal(comparison.employeeSum.totalSiteVisitsTarget, 52);
  assert.equal(comparison.svGap, 2); // 2 extra site visits covered
  assert.equal(comparison.svAllocatedPct, 104);

  // Clean exit for node:test runner
  setTimeout(() => process.exit(0), 100);
});
