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
