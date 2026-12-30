import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  DEFAULT_PIPELINE_STAGES,
  getStoredPipelineStages,
  saveStoredPipelineStages,
  sanitizePipelineStagesList,
  subscribeToPipelineStages,
  migrateLeadStage,
  migrateLead,
  migrateAllLeads,
  getStageColor,
  getStageBadgeStyle,
  getNextAvailableStageColor,
  assignUniqueStageColors,
  normalizeHexColor,
  PIPELINE_STAGE_COLOR_PALETTE,
  partitionLeadStagesForSelection,
  hasLeadReachedSiteVisitStage,
  isPostSiteVisitOutcomeStage,
  canAssignPostSiteVisitStage,
  PipelineStageConfig
} from '../src/services/pipelineStagesService';
import { Lead } from '../src/types';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT = path.resolve(__dirname, '..');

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

test('Pipeline Stages Service: returns default canonical stages without Follow-up when storage is empty', () => {
  mockLocalStorage.clear();
  const stages = getStoredPipelineStages();
  assert.equal(stages.length, 10);
  assert.equal(stages[0].name, 'New Lead');
  assert.equal(stages[1].name, 'Attempted');
  assert.equal(stages[2].name, 'Details Sent');
  assert.equal(stages[3].name, 'Interested');
  assert.equal(stages[4].name, 'Opportunity');
  assert.equal(stages[5].name, 'Visit Scheduled');
  assert.equal(stages[6].name, 'Visit done');
  assert.equal(stages[7].name, 'Booking');
  assert.equal(stages[8].name, 'Deal Closed');
  assert.equal(stages[9].name, 'Not Interested');
  assert.equal(stages.some(s => s.name.toLowerCase().includes('follow')), false);
});

test('Pipeline Stages Service: strips legacy Follow-up stage from stored lists', () => {
  mockLocalStorage.clear();
  mockLocalStorage.setItem('boss_crm_pipeline_stages_v2', JSON.stringify([
    { id: 'ps1', name: 'New Lead', color: '#6366f1', position: 1 },
    { id: 'ps_followup', name: 'Follow-up', color: '#1e3a8a', position: 2 },
    { id: 'ps2', name: 'Prospect', color: '#f59e0b', position: 3 }
  ]));
  const stages = getStoredPipelineStages();
  assert.deepEqual(stages.map(s => s.name), ['New Lead', 'Prospect']);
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

test('Pipeline Stages Palette: provides at least 13 distinct non-duplicate colors and unique defaults', () => {
  assert.ok(PIPELINE_STAGE_COLOR_PALETTE.length >= 13);

  const normalizedPalette = PIPELINE_STAGE_COLOR_PALETTE.map(c => normalizeHexColor(c.hex));
  assert.equal(new Set(normalizedPalette).size, PIPELINE_STAGE_COLOR_PALETTE.length, 'Palette colors must all be unique');

  // Verify perceptual CIELAB distance between every pair of palette colors (>= 20)
  const toLab = (hex: string): [number, number, number] => {
    const n = parseInt(hex.slice(1), 16);
    const [r, g, b] = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map(v => {
      const c = v / 255;
      return c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
    });
    const fx = (c: number) => (c > 0.008856 ? Math.cbrt(c) : 7.787 * c + 16 / 116);
    const x = fx((r * 0.4124 + g * 0.3576 + b * 0.1805) / 0.95047);
    const y = fx((r * 0.2126 + g * 0.7152 + b * 0.0722) / 1.00000);
    const z = fx((r * 0.0193 + g * 0.1192 + b * 0.9505) / 1.08883);
    return [116 * y - 16, 500 * (x - y), 200 * (y - z)];
  };

  for (let i = 0; i < normalizedPalette.length; i++) {
    for (let j = i + 1; j < normalizedPalette.length; j++) {
      const a = toLab(normalizedPalette[i]);
      const b = toLab(normalizedPalette[j]);
      const deltaE = Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
      assert.ok(deltaE >= 20, `Palette pair ${normalizedPalette[i]} and ${normalizedPalette[j]} too close (deltaE=${deltaE.toFixed(1)})`);
    }
  }

  // Every default stage must have its own unique color
  const defaultColors = DEFAULT_PIPELINE_STAGES.map(s => normalizeHexColor(s.color));
  assert.equal(new Set(defaultColors).size, DEFAULT_PIPELINE_STAGES.length, 'Default stages must have unique colors');
});

test('Pipeline Stages Service: next unused color, deduplication, and saved badge styles work consistently', () => {
  mockLocalStorage.clear();
  const stages = getStoredPipelineStages();

  const nextColor = getNextAvailableStageColor(stages);
  assert.ok(!stages.some(s => normalizeHexColor(s.color) === normalizeHexColor(nextColor)));

  // Simulate legacy duplicate stage colors and verify assignUniqueStageColors fixes duplicates
  const duplicated: PipelineStageConfig[] = [
    { id: '1', name: 'Interested', color: '#10b981', position: 1 },
    { id: '2', name: 'Booking', color: '#10B981', position: 2 },
    { id: '3', name: 'Visit Done', color: '#f97316', position: 3 }
  ];
  const uniqueStages = assignUniqueStageColors(duplicated);
  assert.equal(uniqueStages[0].color, '#10b981');
  assert.notEqual(uniqueStages[1].color, '#10b981');
  assert.equal(new Set(uniqueStages.map(s => normalizeHexColor(s.color))).size, 3);

  // Verify saving custom stage color propagates to getStageColor & getStageBadgeStyle
  const updatedStages = stages.map(s => s.name === 'Booking' ? { ...s, color: '#EC4899' } : s);
  saveStoredPipelineStages(updatedStages);
  const reloaded = getStoredPipelineStages();
  assert.equal(getStageColor('Booking', reloaded), '#ec4899');

  const badgeStyle = getStageBadgeStyle('Booking', reloaded);
  assert.equal(badgeStyle.hex, '#ec4899');
  assert.ok(badgeStyle.backgroundColor.startsWith('rgb('));
  assert.ok(badgeStyle.borderColor.startsWith('rgb('));
  assert.ok(badgeStyle.color.startsWith('rgb('));
});

test('Pipeline Stages Service & LeadsView: sanitizePipelineStagesList and LeadsView stage dropdowns exclude Follow-up', () => {
  const sanitized = sanitizePipelineStagesList([
    { id: '1', name: 'New Lead', color: '#6366f1', position: 1 },
    { id: '2', name: 'Follow-up', color: '#1e3a8a', position: 2 },
    { id: '3', name: 'Follow up', color: '#1e3a8a', position: 3 },
    { id: '4', name: 'Prospect', color: '#f59e0b', position: 4 },
  ]);
  assert.deepEqual(sanitized.map(s => s.name), ['New Lead', 'Prospect']);

  const leadsViewSrc = fs.readFileSync(path.join(ROOT, 'src/components/LeadsView.tsx'), 'utf8');
  assert.equal(leadsViewSrc.includes('<option value="Follow-up"'), false);
});

test('Post-Site-Visit outcomes are separated from default stages and gated behind Site Visit stage', () => {
  const configured: PipelineStageConfig[] = [
    { id: '1', name: 'New Lead', color: '#6366f1', position: 1 },
    { id: '2', name: 'Prospect', color: '#f59e0b', position: 2 },
    { id: '3', name: 'Details Send', color: '#06b6d4', position: 3 },
    { id: '4', name: 'Opportunity', color: '#475569', position: 4 },
    { id: '5', name: 'Unqualified', color: '#ec4899', position: 5 },
    { id: '6', name: 'Site Visit done', color: '#84cc16', position: 6 },
    { id: '7', name: 'Revisit Done', color: '#14b8a6', position: 7 },
    { id: '8', name: 'Lost', color: '#ef4444', position: 8 },
    { id: '9', name: 'Booking Done', color: '#a855f7', position: 9 },
    { id: '10', name: 'Deal Cancel', color: '#6366f1', position: 10 },
  ];

  const { mainStages, postVisitOutcomeStages } = partitionLeadStagesForSelection(configured);
  assert.deepEqual(
    mainStages.map(s => s.name),
    ['New Lead', 'Prospect', 'Details Send', 'Opportunity', 'Unqualified', 'Site Visit done']
  );
  assert.deepEqual(
    postVisitOutcomeStages.map(s => s.name),
    ['Revisit Done', 'Booking Done', 'Lost', 'Unqualified', 'Deal Cancel']
  );

  for (const hiddenName of ['Lost', 'Booking Done', 'Deal Cancelled', 'Deal Cancel', 'Revisit Done']) {
    assert.equal(isPostSiteVisitOutcomeStage(hiddenName), true);
  }
  assert.equal(isPostSiteVisitOutcomeStage('Unqualified'), false);
  assert.equal(isPostSiteVisitOutcomeStage('Site Visit done'), false);
  assert.equal(isPostSiteVisitOutcomeStage('Opportunity'), false);

  // Leads before Site Visit stage can use Unqualified in main stage, while other post-visit outcomes stay gated
  const preVisitLead: Partial<Lead> = { id: 'l1', status: 'Prospect', stage: 'Prospect', siteVisitDone: false, visitHistory: [] };
  assert.equal(hasLeadReachedSiteVisitStage(preVisitLead), false);
  assert.equal(canAssignPostSiteVisitStage(preVisitLead, 'Lost').allowed, false);
  assert.equal(canAssignPostSiteVisitStage(preVisitLead, 'Unqualified').allowed, true);
  assert.equal(canAssignPostSiteVisitStage(preVisitLead, 'Booking Done').allowed, false);
  assert.equal(canAssignPostSiteVisitStage(preVisitLead, 'Deal Cancel').allowed, false);
  assert.equal(canAssignPostSiteVisitStage(preVisitLead, 'Revisit Done').allowed, false);
  assert.equal(canAssignPostSiteVisitStage(preVisitLead, 'Opportunity').allowed, true);

  // Only cancelled visits do not count as reaching Site Visit
  const cancelledVisitOnly: Partial<Lead> = {
    id: 'l2',
    status: 'Prospect',
    visitHistory: [{ date: '2026-12-28', status: 'Cancelled' }],
  };
  assert.equal(hasLeadReachedSiteVisitStage(cancelledVisitOnly), false);

  // Leads that reached Site Visit (Visit Scheduled / Site Visit done / visitHistory / siteVisitDone) unlock outcome dropdown
  assert.equal(hasLeadReachedSiteVisitStage({ id: 'l3', status: 'Visit Scheduled' }), true);
  assert.equal(hasLeadReachedSiteVisitStage({ id: 'l4', status: 'Site Visit done' as any, siteVisitDone: true }), true);
  assert.equal(
    hasLeadReachedSiteVisitStage({
      id: 'l5',
      status: 'Opportunity',
      visitHistory: [{ date: '2026-12-28', status: 'Conducted' }],
    }),
    true
  );
  const visitedLead: Partial<Lead> = { id: 'l4', status: 'Site Visit done' as any, siteVisitDone: true };
  for (const outcome of ['Lost', 'Unqualified', 'Booking Done', 'Deal Cancel', 'Revisit Done']) {
    assert.equal(canAssignPostSiteVisitStage(visitedLead, outcome).allowed, true);
  }

  // Verify LeadsView & LeadsPages wire the split dropdown & Site Visit gate
  const leadsViewSrc = fs.readFileSync(path.join(ROOT, 'src/components/LeadsView.tsx'), 'utf8');
  assert.ok(leadsViewSrc.includes('partitionLeadStagesForSelection'));
  assert.ok(leadsViewSrc.includes('hasLeadReachedSiteVisitStage'));
  assert.ok(leadsViewSrc.includes('canAssignPostSiteVisitStage'));
  assert.ok(leadsViewSrc.includes('Post-Visit Outcome'));

  const leadsPagesSrc = fs.readFileSync(path.join(ROOT, 'src/pages/leads/LeadsPages.tsx'), 'utf8');
  assert.ok(leadsPagesSrc.includes('partitionLeadStagesForSelection'));
  assert.ok(leadsPagesSrc.includes('hasLeadReachedSiteVisitStage'));
  assert.ok(leadsPagesSrc.includes('canAssignPostSiteVisitStage'));
});
