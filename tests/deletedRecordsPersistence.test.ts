import test from 'node:test';
import assert from 'node:assert/strict';

// Mock minimal browser localStorage for node test environment
const storageMap = new Map<string, string>();
const mockWindow: any = {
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

const deletedUtils = await import('../src/utils/deletedRecords.ts');
const dataModule = await import('../src/data.ts');
const cloudLeadState = await import('../src/services/cloudLeadState.ts');
const crmStorage = await import('../src/utils/crmStorage.ts');

test('Tanvi Jadhav (emp_12) is permanently excluded from INITIAL_STAFF and RAW_STAFF_LIST', () => {
  storageMap.clear();
  assert.equal(
    dataModule.RAW_STAFF_LIST.some(s => s.id === 'emp_12' || /tanvi\s+jadhav/i.test(s.name)),
    false
  );
  assert.equal(
    dataModule.INITIAL_STAFF.some(s => s.id === 'emp_12' || /tanvi\s+jadhav/i.test(s.name)),
    false
  );
});

test('getStoredStaffList and updateStoredStaff strip Tanvi Jadhav and dynamically dismissed staff even from stale cache', () => {
  storageMap.clear();
  const staleStaffCache = [
    { id: 'emp_1', name: 'Sandeep Sharma', email: 'sandeep.sharma@growmore.com', role: 'Super Admin', status: 'Active', location: 'Boisar' },
    { id: 'emp_12', name: 'Tanvi Jadhav', email: 'tanvi.jadhav@growmore.com', role: 'Sales Executive', status: 'Active', location: 'Palghar' },
    { id: 'emp_999', name: 'Tanvi Jadhav', email: 'tanvi.jadhav@growmore.com', role: 'Sales Executive', status: 'Active', location: 'Palghar' },
    { id: 'emp_3', name: 'Pooja Jadhav', email: 'pooja.jadhav@growmore.com', role: 'Branch Head', status: 'Active', location: 'Boisar' },
  ];
  mockWindow.localStorage.setItem('boss_crm_staff_v4', JSON.stringify(staleStaffCache));

  const stored = dataModule.getStoredStaffList();
  assert.deepEqual(stored.map(s => s.id), ['emp_1', 'emp_3']);

  // Attempting to resurrect via updateStoredStaff is ignored
  dataModule.updateStoredStaff({
    id: 'emp_12',
    name: 'Tanvi Jadhav',
    email: 'tanvi.jadhav@growmore.com',
    role: 'Sales Executive',
    status: 'Active',
    location: 'Palghar',
  } as any);
  assert.equal(dataModule.getStoredStaffList().some(s => s.id === 'emp_12' || /tanvi/i.test(s.name)), false);

  // Dynamically dismissed employee via cloud or local tombstone never reappears
  deletedUtils.mergeCloudDeletedStaffTombstones({ ids: ['emp_3'], emails: ['pooja.jadhav@growmore.com'] });
  assert.deepEqual(dataModule.getStoredStaffList().map(s => s.id), ['emp_1']);
});

test('Deleted leads stay excluded across applyCloudLeadChanges, removeCloudLead, and getInitialStoredLeads', () => {
  storageMap.clear();
  const leadA: any = { id: 'lead_a', displayId: '# 0001', name: 'Lead A', phone: '9876543210', status: 'New Lead' };
  const leadB: any = { id: 'lead_b', displayId: '# 0002', name: 'Lead B', phone: '9876543211', status: 'New Lead' };

  cloudLeadState.publishCloudLeadState({ leads: [leadA, leadB], status: 'connecting' });
  mockWindow.localStorage.setItem(crmStorage.PRIMARY_LEADS_KEY, JSON.stringify([leadA, leadB]));

  // Delete leadA by id and displayId alias
  const afterRemove = cloudLeadState.removeCloudLead([leadA.id, leadA.displayId]);
  assert.deepEqual(afterRemove.map(l => l.id), ['lead_b']);
  assert.deepEqual(cloudLeadState.getCloudLeads().map(l => l.id), ['lead_b']);

  // Even if stale localStorage still contained [leadA, leadB], getInitialStoredLeads filters out tombstoned leadA
  const initialStored = crmStorage.getInitialStoredLeads() || [];
  assert.deepEqual(initialStored.map(l => l.id), ['lead_b']);

  // flushLeadsSaveNow also strips any deleted leads if accidentally passed
  crmStorage.flushLeadsSaveNow([leadA, leadB]);
  assert.deepEqual((crmStorage.getInitialStoredLeads() || []).map(l => l.id), ['lead_b']);

  const afterSnapshotMerge = cloudLeadState.applyCloudLeadChanges(
    [leadB],
    [
      { type: 'added', id: 'lead_a', lead: leadA },
      { type: 'modified', id: 'lead_b', lead: { ...leadB, status: 'Follow-up' } },
    ]
  );
  assert.deepEqual(afterSnapshotMerge.map(l => l.id), ['lead_b']);
  assert.equal(afterSnapshotMerge[0].status, 'Follow-up');

  // Cloud tombstone for lead_b (including matching displayId '# 0002') removes it cleanly
  deletedUtils.mergeCloudDeletedLeadTombstones({ ids: ['# 0002'] });
  assert.equal(deletedUtils.isLeadDeleted(leadB), true);
  assert.deepEqual(
    cloudLeadState.applyCloudLeadChanges([leadB], [{ type: 'modified', id: 'lead_b', lead: leadB }]).length,
    0
  );
});
