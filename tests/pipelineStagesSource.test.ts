import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_PIPELINE_STAGES,
  getStoredPipelineStages,
  saveStoredPipelineStages,
  subscribeToPipelineStages,
  migrateLeadStage,
  migrateLead,
  migrateAllLeads,
  getStageColor,
  PipelineStageConfig
} from '../src/services/pipelineStagesService';
import { Lead } from '../src/types';

// Setup Mock localStorage & window for Node test runner
const mockStore: Record<string, string> = {};
const mockLocalStorage = {
  getItem: (key: string) => mockStore[key] || null,
  setItem: (key: string, val: string) => { mockStore[key] = String(val); },
  removeItem: (key: string) => { delete mockStore[key]; },
  clear: () => {
    for (const k in mockStore) delete mockStore[k];
  }
};
(globalThis as any).localStorage = mockLocalStorage;

const listeners: Record<string, Function[]> = {};
(globalThis as any).window = {
  addEventListener: (event: string, cb: Function) => {
    if (!listeners[event]) listeners[event] = [];
    listeners[event].push(cb);
  },
  removeEventListener: (event: string, cb: Function) => {
    if (listeners[event]) {
      listeners[event] = listeners[event].filter(fn => fn !== cb);
    }
  },
  dispatchEvent: (event: any) => {
    const list = listeners[event.type] || [];
    list.forEach(fn => fn(event));
    return true;
  }
};
(globalThis as any).CustomEvent = class CustomEvent {
  type: string;
  detail: any;
  constructor(type: string, opts?: any) {
    this.type = type;
    this.detail = opts?.detail;
  }
};
(globalThis as any).Event = class Event {
  type: string;
  constructor(type: string) {
    this.type = type;
  }
};

test('Pipeline Stages Service: returns default canonical stages when storage is empty', () => {
  mockLocalStorage.clear();
  const stages = getStoredPipelineStages();
  assert.equal(stages.length, 11);
  assert.equal(stages[0].name, 'New Lead');
  assert.equal(stages[1].name, 'Attempted');
  assert.equal(stages[2].name, 'Details Sent');
  assert.equal(stages[3].name, 'Interested');
  assert.equal(stages[4].name, 'Follow-up');
  assert.equal(stages[5].name, 'Opportunity');
  assert.equal(stages[6].name, 'Visit Scheduled');
  assert.equal(stages[7].name, 'Visit done');
  assert.equal(stages[8].name, 'Booking');
  assert.equal(stages[9].name, 'Deal Closed');
  assert.equal(stages[10].name, 'Not Interested');
});

test('Pipeline Stages Service: saveStoredPipelineStages updates positions and triggers subscriber', () => {
  mockLocalStorage.clear();
  let notifiedStages: PipelineStageConfig[] | null = null;
  const unsubscribe = subscribeToPipelineStages((stages) => {
    notifiedStages = stages;
  });

  const customStages: PipelineStageConfig[] = [
    { id: 'stage_1', name: 'Fresh Enquiry', color: '#3b82f6', rottingDays: 1, position: 0 },
    { id: 'stage_2', name: 'Discussion', color: '#10b981', rottingDays: 3, position: 1 },
    { id: 'stage_3', name: 'Deal Closed', color: '#059669', rottingDays: 0, position: 2 }
  ];

  saveStoredPipelineStages(customStages);
  assert.ok(notifiedStages);
  assert.equal(notifiedStages.length, 3);
  assert.equal(notifiedStages[0].name, 'Fresh Enquiry');
  assert.equal(notifiedStages[0].position, 1);
  assert.equal(notifiedStages[1].name, 'Discussion');
  assert.equal(notifiedStages[1].position, 2);

  const stored = getStoredPipelineStages();
  assert.equal(stored.length, 3);
  assert.equal(stored[0].name, 'Fresh Enquiry');

  unsubscribe();
});

test('Pipeline Stages Service: migrateLeadStage maps legacy statuses accurately to configured canonical stages', () => {
  mockLocalStorage.clear();
  const stages = getStoredPipelineStages();

  // Test legacy status mappings
  assert.equal(migrateLeadStage('Prospect', stages), 'Interested');
  assert.equal(migrateLeadStage('Opportunity', stages), 'Opportunity');
  assert.equal(migrateLeadStage('Ringing', stages), 'Attempted');
  assert.equal(migrateLeadStage('Whatsapp', stages), 'Details Sent');
  assert.equal(migrateLeadStage('WhatsApp', stages), 'Details Sent');
  assert.equal(migrateLeadStage('Visit done', stages), 'Visit done');
  assert.equal(migrateLeadStage('Revisit', stages), 'Visit done');
  assert.equal(migrateLeadStage('Site Visit', stages), 'Visit Scheduled');
  assert.equal(migrateLeadStage('Booked', stages), 'Deal Closed');
  assert.equal(migrateLeadStage('Booking', stages), 'Booking');
  assert.equal(migrateLeadStage('Unqualified', stages), 'Not Interested');
  assert.equal(migrateLeadStage('Lost', stages), 'Not Interested');
  assert.equal(migrateLeadStage('New Lead', stages), 'New Lead');
  assert.equal(migrateLeadStage('Documentation', stages), 'Booking');
});

test('Pipeline Stages Service: migrateLead preserves booking confirmation and approval metadata', () => {
  mockLocalStorage.clear();
  const stages = getStoredPipelineStages();

  const legacyBookedLead = {
    id: 'lead_b1',
    name: 'Rajesh Sharma',
    phone: '9820011223',
    status: 'Booked',
    stage: 'Booked',
    bookingApprovalStatus: 'Approved',
    bookingConfirmationStage: 'Confirmed',
    bookingValue: '₹45,00,000',
    bookingRevenue: 90000,
    source: 'Meta Ads',
    receivedAt: '2026-03-01'
  } as any;

  const migrated = migrateLead(legacyBookedLead, stages);
  assert.equal(migrated.status, 'Deal Closed');
  assert.equal(migrated.stage, 'Deal Closed');
  // Confirm confirmation & revenue status preserved
  assert.equal(migrated.bookingApprovalStatus, 'Approved');
  assert.equal(migrated.bookingConfirmationStage, 'Confirmed');
  assert.equal(migrated.bookingValue, '₹45,00,000');
  assert.equal((migrated as any).bookingRevenue, 90000);
});

test('Pipeline Stages Service: migrateAllLeads migrates full batch of leads', () => {
  mockLocalStorage.clear();
  const stages = getStoredPipelineStages();

  const testLeads: any[] = [
    { id: '1', name: 'Lead A', phone: '9800000001', status: 'Prospect', source: 'Meta' },
    { id: '2', name: 'Lead B', phone: '9800000002', status: 'Ringing', source: 'Google' },
    { id: '3', name: 'Lead C', phone: '9800000003', status: 'Whatsapp', source: 'Direct' },
    { id: '4', name: 'Lead D', phone: '9800000004', status: 'Visit done', source: 'Walk-in' },
    { id: '5', name: 'Lead E', phone: '9800000005', status: 'Booked', source: 'Referral' },
    { id: '6', name: 'Lead F', phone: '9800000006', status: 'Unqualified', source: 'Website' },
    { id: '7', name: 'Lead G', phone: '9800000007', status: 'New Lead', source: 'Meta' }
  ];

  const migrated = migrateAllLeads(testLeads, stages);
  assert.equal(migrated[0].status, 'Interested');
  assert.equal(migrated[1].status, 'Attempted');
  assert.equal(migrated[2].status, 'Details Sent');
  assert.equal(migrated[3].status, 'Visit done');
  assert.equal(migrated[4].status, 'Deal Closed');
  assert.equal(migrated[5].status, 'Not Interested');
  assert.equal(migrated[6].status, 'New Lead');
});

test('Pipeline Stages Service: getStageColor returns correct configured stage color', () => {
  mockLocalStorage.clear();
  const stages = getStoredPipelineStages();

  assert.equal(getStageColor('New Lead', stages), '#6366f1');
  assert.equal(getStageColor('Deal Closed', stages), '#22c55e');
  assert.equal(getStageColor('Not Interested', stages), '#ef4444');
});
