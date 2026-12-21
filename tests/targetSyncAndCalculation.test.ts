import test from 'node:test';
import assert from 'node:assert/strict';

const storageMap = new Map<string, string>();
const mockWindow: any = {
  location: { hostname: 'example.com' },
  localStorage: {
    getItem: (key: string) => (storageMap.has(key) ? storageMap.get(key)! : null),
    setItem: (key: string, val: string) => { storageMap.set(key, String(val)); },
    removeItem: (key: string) => { storageMap.delete(key); },
    clear: () => { storageMap.clear(); },
  },
  addEventListener: () => {},
  removeEventListener: () => {},
  dispatchEvent: () => true,
};
(globalThis as any).window = mockWindow;
(globalThis as any).__DISABLE_CLOUD_SYNC__ = true;
(globalThis as any).localStorage = mockWindow.localStorage;
(globalThis as any).CustomEvent = class CustomEvent {
  type: string;
  detail: any;
  constructor(type: string, init?: any) {
    this.type = type;
    this.detail = init?.detail;
  }
};
(globalThis as any).Event = class Event {
  type: string;
  constructor(type: string) {
    this.type = type;
  }
};

const targetService = await import('../src/services/targetService.ts');

test('saveStoredBranchTargets persists monthly & yearly consistency and exposes updated values via getStoredBranchTargets', () => {
  storageMap.clear();
  const initial = targetService.getStoredBranchTargets();
  assert.equal(initial.Boisar.salesTarget, 45000000);

  targetService.saveStoredBranchTargets({
    ...initial,
    Boisar: {
      svTarget: 80,
      bookingTarget: 16,
      salesTarget: 75000000,
      revenueTarget: 22500000,
    },
  });

  const saved = targetService.getStoredBranchTargets();
  assert.equal(saved.Boisar.svTarget, 80);
  assert.equal(saved.Boisar.bookingTarget, 16);
  assert.equal(saved.Boisar.salesTarget, 75000000);
  assert.equal(saved.Boisar.revenueTarget, 22500000);
  assert.equal(saved.Boisar.yearlySvTarget, 960);
  assert.equal(saved.Boisar.yearlyBookingTarget, 192);
  assert.equal(saved.Boisar.yearlySalesTarget, 900000000);
  assert.equal(saved.Boisar.yearlyRevenueTarget, 270000000);

  // Meta timestamp is persisted so refreshes know recency
  const meta = JSON.parse(storageMap.get(targetService.BRANCH_TARGETS_META_KEY) || '{}');
  assert.ok(typeof meta.updatedAt === 'number' && meta.updatedAt > 0);
});

test('resolveEmployeeTarget separates sales vs collection revenue, respects period keys, and preserves explicit zero quotas', () => {
  storageMap.clear();
  const exec: any = {
    id: 'emp_8',
    name: 'Shashank Tiwari',
    role: 'Sales Executive',
    location: 'Boisar',
    salesTarget: 15000000,
    targetLeads: 4,
    siteVisitsCount: 15,
  };
  const telecaller: any = {
    id: 'emp_11',
    name: 'Sneha Tiwari',
    role: 'Telecaller',
    location: 'Virar',
    salesTarget: 15000000,
    targetLeads: 4,
    siteVisitsCount: 15,
  };
  const accountant: any = {
    id: 'emp_accounts',
    name: 'Nandani Jha',
    role: 'Accountant',
    department: 'Accounts',
    location: 'Palghar',
  };

  // Explicit new-format target with distinct collection revenue + period key
  const periodMap = {
    '2026-12_emp_8': {
      staffId: 'emp_8',
      staffName: 'Shashank Tiwari',
      targetMonth: '2026-12',
      salesTarget: 22000000,
      revenueTarget: 6600000,
      cashCollectionsTarget: 6600000,
      bookingUnitsTarget: 6,
      siteVisitsTarget: 24,
      callsTargetPerDay: 50,
    },
    // Telecaller explicitly set to 0 sales & 0 bookings
    '2026-12_emp_11': {
      staffId: 'emp_11',
      staffName: 'Sneha Tiwari',
      targetMonth: '2026-12',
      salesTarget: 0,
      revenueTarget: 0,
      cashCollectionsTarget: 0,
      bookingUnitsTarget: 0,
      siteVisitsTarget: 0,
      callsTargetPerDay: 65,
    },
  };

  const resolvedExec = targetService.resolveEmployeeTarget(exec, periodMap, '2026-12');
  assert.equal(resolvedExec.salesTarget, 22000000);
  assert.equal(resolvedExec.revenueTarget, 6600000);
  assert.equal(resolvedExec.cashCollectionsTarget, 6600000);
  assert.equal(resolvedExec.bookingUnitsTarget, 6);
  assert.equal(resolvedExec.siteVisitsTarget, 24);
  assert.equal(resolvedExec.callsTargetPerDay, 50);

  const resolvedTelecaller = targetService.resolveEmployeeTarget(telecaller, periodMap, '2026-12');
  assert.equal(resolvedTelecaller.salesTarget, 0);
  assert.equal(resolvedTelecaller.revenueTarget, 0);
  assert.equal(resolvedTelecaller.bookingUnitsTarget, 0);
  assert.equal(resolvedTelecaller.siteVisitsTarget, 0);
  assert.equal(resolvedTelecaller.callsTargetPerDay, 65);

  const resolvedAcc = targetService.resolveEmployeeTarget(accountant, periodMap, '2026-12');
  assert.equal(resolvedAcc.salesTarget, 0);
  assert.equal(resolvedAcc.bookingUnitsTarget, 0);
});

test('calculateBranchEmployeeTargetSum sums active non-admin branch staff using period-specific targets', () => {
  storageMap.clear();
  const staffList: any[] = [
    { id: 'emp_1', name: 'Sandeep Sharma', role: 'Super Admin', location: 'Palghar' },
    { id: 'emp_accounts', name: 'Nandani Jha', role: 'Accountant', location: 'Palghar' },
    { id: 'emp_5', name: 'Shubham Pandey', role: 'Branch Head', designation: 'Branch Head Palghar', location: 'Palghar' },
    { id: 'emp_9', name: 'Nitu Rajbhar', role: 'Telecaller', location: 'Palghar' },
  ];
  const empMap = {
    '2026-12_emp_5': { salesTarget: 30000000, cashCollectionsTarget: 9000000, bookingUnitsTarget: 8, siteVisitsTarget: 25, callsTargetPerDay: 40 },
    '2026-12_emp_9': { salesTarget: 10000000, cashCollectionsTarget: 3000000, bookingUnitsTarget: 2, siteVisitsTarget: 10, callsTargetPerDay: 60 },
  };

  const sum = targetService.calculateBranchEmployeeTargetSum('Palghar', staffList, empMap, '2026-12');
  assert.equal(sum.employeeCount, 2);
  assert.equal(sum.totalSalesTarget, 40000000);
  assert.equal(sum.totalRevenueTarget, 12000000);
  assert.equal(sum.totalBookingUnitsTarget, 10);
  assert.equal(sum.totalSiteVisitsTarget, 35);
  assert.equal(sum.totalCallsTarget, 100);
});

test('Q1-Q4 quarterly and Annual full-year target periods aggregate monthly targets and scale branch comparison cleanly', () => {
  storageMap.clear();
  const staffList: any[] = [
    { id: 'emp_5', name: 'Shubham Pandey', role: 'Branch Head', designation: 'Branch Head Palghar', location: 'Palghar', status: 'Active', salesTarget: 10000000, targetLeads: 2, siteVisitsCount: 10 },
    { id: 'emp_9', name: 'Nitu Rajbhar', role: 'Telecaller', location: 'Palghar', status: 'Active', salesTarget: 0, targetLeads: 0, siteVisitsCount: 0 },
  ];

  // Shubham has month-specific targets in Q1 (Jan, Feb, Mar) & Q3 (Jul) + removed in Dec
  const empMap: Record<string, any> = {
    '2026-01_emp_5': { salesTarget: 10000000, cashCollectionsTarget: 3000000, bookingUnitsTarget: 2, siteVisitsTarget: 10, callsTargetPerDay: 40 },
    '2026-02_emp_5': { salesTarget: 15000000, cashCollectionsTarget: 4500000, bookingUnitsTarget: 3, siteVisitsTarget: 15, callsTargetPerDay: 40 },
    '2026-03_emp_5': { salesTarget: 20000000, cashCollectionsTarget: 6000000, bookingUnitsTarget: 4, siteVisitsTarget: 20, callsTargetPerDay: 40 },
    '2026-07_emp_5': { salesTarget: 25000000, cashCollectionsTarget: 7500000, bookingUnitsTarget: 5, siteVisitsTarget: 25, callsTargetPerDay: 50 },
    '2026-12_emp_5': { salesTarget: 0, cashCollectionsTarget: 0, bookingUnitsTarget: 0, siteVisitsTarget: 0, callsTargetPerDay: 0, removed: true },
    '2026-01_emp_9': { salesTarget: 5000000, cashCollectionsTarget: 1500000, bookingUnitsTarget: 1, siteVisitsTarget: 12, callsTargetPerDay: 60 },
  };

  assert.deepEqual(targetService.getMonthsForTargetPeriod('2026-Q1'), ['2026-01', '2026-02', '2026-03']);
  assert.deepEqual(targetService.getMonthsForTargetPeriod('2026-Q2'), ['2026-04', '2026-05', '2026-06']);
  assert.deepEqual(targetService.getMonthsForTargetPeriod('2026-Q3'), ['2026-07', '2026-08', '2026-09']);
  assert.deepEqual(targetService.getMonthsForTargetPeriod('2026-Q4'), ['2026-10', '2026-11', '2026-12']);
  assert.equal(targetService.getMonthsForTargetPeriod('2026-Annual')?.length, 12);

  // Q1 rollup for Shubham = 1Cr + 1.5Cr + 2Cr = 4.5 Cr, 9 Units, 45 Visits
  const q1Shubham = targetService.resolveEmployeeTarget(staffList[0], empMap, '2026-Q1');
  assert.equal(q1Shubham.salesTarget, 45000000);
  assert.equal(q1Shubham.bookingUnitsTarget, 9);
  assert.equal(q1Shubham.siteVisitsTarget, 45);
  assert.equal(q1Shubham.callsTargetPerDay, 40);

  // Q3 rollup for Shubham = Jul(2.5Cr) + Aug(1Cr base) + Sep(1Cr base) = 4.5 Cr
  const q3Shubham = targetService.resolveEmployeeTarget(staffList[0], empMap, '2026-Q3');
  assert.equal(q3Shubham.salesTarget, 45000000);
  assert.equal(q3Shubham.bookingUnitsTarget, 9);

  // Q4 rollup for Shubham = Oct(1Cr) + Nov(1Cr) + Dec(0 removed) = 2.0 Cr
  const q4Shubham = targetService.resolveEmployeeTarget(staffList[0], empMap, '2026-Q4');
  assert.equal(q4Shubham.salesTarget, 20000000);
  assert.equal(q4Shubham.bookingUnitsTarget, 4);

  // Full Year (Annual) rollup for Shubham = Q1(4.5Cr) + Q2(3Cr) + Q3(4.5Cr) + Q4(2Cr) = 14.0 Cr
  const annualShubham = targetService.resolveEmployeeTarget(staffList[0], empMap, '2026-Annual');
  assert.equal(annualShubham.salesTarget, 140000000);
  assert.equal(annualShubham.bookingUnitsTarget, 28);

  // Branch sum for Palghar in Q1 includes both Shubham (4.5Cr) and Nitu (0.5Cr Jan) = 5.0 Cr
  const q1BranchSum = targetService.calculateBranchEmployeeTargetSum('Palghar', staffList, empMap, '2026-Q1');
  assert.equal(q1BranchSum.totalSalesTarget, 50000000);
  assert.equal(q1BranchSum.totalBookingUnitsTarget, 10);

  // scaleBranchTargetForPeriod scales monthly branch target by 3 for Quarters and 12 for Annual
  const baseBranch = { svTarget: 50, bookingTarget: 10, salesTarget: 20000000, revenueTarget: 6000000 };
  const q1BranchTarget = targetService.scaleBranchTargetForPeriod(baseBranch, '2026-Q1');
  assert.equal(q1BranchTarget.salesTarget, 60000000);
  assert.equal(q1BranchTarget.bookingTarget, 30);
  assert.equal(q1BranchTarget.svTarget, 150);

  const annualBranchTarget = targetService.scaleBranchTargetForPeriod(baseBranch, '2026-Annual');
  assert.equal(annualBranchTarget.salesTarget, 240000000);
  assert.equal(annualBranchTarget.bookingTarget, 120);
  assert.equal(annualBranchTarget.svTarget, 600);
});
