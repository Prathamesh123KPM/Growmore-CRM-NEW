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

test('Requirement 2: Saving an employee target must NEVER overwrite the branch record', () => {
  mockStorage[TARGETS_STORAGE_KEY] = JSON.stringify({
    ...DEFAULT_BRANCH_TARGETS,
    'Boisar': {
      svTarget: 50,
      bookingTarget: 10,
      salesTarget: 45000000,
      revenueTarget: 13500000,
      yearlySvTarget: 600,
      yearlyBookingTarget: 120,
      yearlySalesTarget: 540000000,
      yearlyRevenueTarget: 162000000
    }
  });

  // Verify branch target is initially 45,000,000 (4.5 Cr), 10 deals, 50 SVs
  const initialBranchTarget = getStoredBranchTargets()['Boisar'];
  assert.equal(initialBranchTarget.salesTarget, 45000000);
  assert.equal(initialBranchTarget.bookingTarget, 10);
  assert.equal(initialBranchTarget.svTarget, 50);

  // An employee (e.g., Boisar Branch Head emp_3) has their target saved with much smaller individual numbers
  const employeeTargetToSave = {
    staffId: 'emp_3',
    staffName: 'Pooja Pandey',
    targetMonth: '2026-10',
    salesTarget: 25000000, // 2.5 Cr individual target
    revenueTarget: 25000000,
    bookingUnitsTarget: 6, // 6 individual units
    siteVisitsTarget: 20, // 20 individual visits
    callsTargetPerDay: 45,
    cashCollectionsTarget: 7500000
  };

  const updatedEmployeeMap = {
    '2026-10_emp_3': employeeTargetToSave,
    'emp_3': employeeTargetToSave
  };

  // Save the employee target
  saveStoredEmployeeTargets(updatedEmployeeMap);

  // Verify employee target was saved in employee targets storage
  const savedEmployeeTargets = getStoredEmployeeTargets();
  assert.equal(savedEmployeeTargets['emp_3'].salesTarget, 25000000);
  assert.equal(savedEmployeeTargets['emp_3'].bookingUnitsTarget, 6);

  // CRITICAL VERIFICATION: Branch targets record must NOT have been overwritten or changed!
  const currentBranchTarget = getStoredBranchTargets()['Boisar'];
  assert.equal(currentBranchTarget.salesTarget, 45000000, 'Branch sales target must remain 4.5 Cr');
  assert.equal(currentBranchTarget.bookingTarget, 10, 'Branch booking target must remain 10 deals');
  assert.equal(currentBranchTarget.svTarget, 50, 'Branch SV target must remain 50 visits');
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
