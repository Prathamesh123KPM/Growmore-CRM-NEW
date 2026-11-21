import test from 'node:test';
import assert from 'node:assert/strict';
import type { LeadStatus } from '../src/types';

import {
  INITIAL_PROJECT_LOCATIONS,
  getProjectReraNumber,
  KNOWN_MAHARERA_NUMBERS
} from '../src/projectsData';

import {
  sanitizeLeadName
} from '../src/utils/formatUtils';

import {
  matchesReportSource
} from '../src/pages/reports/ReportsPages';

import {
  isQaTestLead,
  isQaTestBooking,
  isQaTestTask,
  isQaTestRecordKey,
  purgeQaTestDataFromStorage
} from '../src/utils/qaTestDataCleanup';

import { isBookedLead } from '../src/leadRouting';

test('1. Project Deduplication and Realistic MahaRERA Generation', () => {
  // Master projects dictionary must not contain duplicates
  assert.ok(INITIAL_PROJECT_LOCATIONS['Mahavir Kalp']);
  assert.ok(INITIAL_PROJECT_LOCATIONS['Bafna Bungalows']);
  assert.strictEqual(INITIAL_PROJECT_LOCATIONS['Bafna Bunglows'], undefined);
  assert.strictEqual(INITIAL_PROJECT_LOCATIONS['Bafna Bungalow'], undefined);
  assert.strictEqual(INITIAL_PROJECT_LOCATIONS['New Mahavir Kalp'], undefined);
  assert.strictEqual(INITIAL_PROJECT_LOCATIONS['New Mahavir Kalp May'], undefined);

  // MahaRERA numbers must be realistic and non-sequential
  const reraBafna = getProjectReraNumber('Bafna Bungalows');
  const reraMahavir = getProjectReraNumber('Mahavir Kalp');
  const reraJoyville = getProjectReraNumber('Joyville virar');

  assert.strictEqual(reraBafna, 'P51700028416');
  assert.strictEqual(reraMahavir, 'P51700015892');
  assert.strictEqual(reraJoyville, 'P51900000444');

  // Variations resolve to canonical RERA
  assert.strictEqual(getProjectReraNumber('Bafna Bunglows'), 'P51700028416');
  assert.strictEqual(getProjectReraNumber('New Mahavir Kalp'), 'P51700015892');

  // Any other project gets a deterministic realistic MahaRERA number
  const reraCustom = getProjectReraNumber('Custom Skyline Tower');
  assert.match(reraCustom, /^P517000\d{5}$/);
  // Deterministic check
  assert.strictEqual(reraCustom, getProjectReraNumber('Custom Skyline Tower'));
});

test('2. Facebook Leads filter and Campaign Source normalization in Reports', () => {
  // Facebook leads match 'Facebook Leads', 'Facebook', and 'Meta Ads' filters
  assert.ok(matchesReportSource('Facebook', 'Facebook Leads'));
  assert.ok(matchesReportSource('Facebook', 'Facebook'));
  assert.ok(matchesReportSource('Facebook', 'Meta Ads'));
  assert.ok(matchesReportSource('Meta Ads', 'Facebook Leads'));
  assert.ok(matchesReportSource('Facebook Leads', 'Facebook'));

  // Negative checks
  assert.strictEqual(matchesReportSource('Google Ads', 'Facebook Leads'), false);
  assert.strictEqual(matchesReportSource('Walk-in', 'Meta Ads'), false);

  // 'All' matches any source
  assert.ok(matchesReportSource('Facebook', 'All'));
  assert.ok(matchesReportSource(undefined, 'All'));
});

test('3. Sanitize garbled, binary, and hieroglyphic lead names', () => {
  // Apple logo glyph () and username format
  const cleanedSunny = sanitizeLeadName('MR_SUNNY0122', 'sunnymhatre195@gmail.com');
  assert.strictEqual(cleanedSunny, 'Sunny Mhatre');

  // Egyptian hieroglyphs
  const cleanedKaif = sanitizeLeadName('𓎡𓄿𓇋𓆑', 'mdkaif997344@gmail.com');
  assert.strictEqual(cleanedKaif, 'Md Kaif');

  // Invisible unicode zero-width spaces
  const cleanedWithSpaces = sanitizeLeadName('\u200B\uFEFFRahul Sharma\u200D');
  assert.strictEqual(cleanedWithSpaces, 'Rahul Sharma');

  // Decorative brackets
  const cleanedOrnamental = sanitizeLeadName('꧁Amit Patil꧂');
  assert.strictEqual(cleanedOrnamental, 'Amit Patil');
});

test('4. Site visits and follow-ups are blocked on booked leads', () => {
  const bookedLead1 = {
    id: 'L-101',
    name: 'Booked Customer',
    status: 'Booked' as LeadStatus,
    bookingConfirmed: true
  };
  const bookedLead2 = {
    id: 'L-102',
    name: 'Closed Customer',
    status: 'Deal Closed' as LeadStatus
  };
  const activeLead = {
    id: 'L-103',
    name: 'Active Inquirer',
    status: 'Visit Scheduled' as LeadStatus
  };

  assert.strictEqual(isBookedLead(bookedLead1), true);
  assert.strictEqual(isBookedLead(bookedLead2), true);
  assert.strictEqual(isBookedLead(activeLead), false);
});

test('5. QA Test Data Identification and Storage Purging', () => {
  // Test identification
  assert.ok(isQaTestLead({ id: 'L-1244', name: 'QA TEST ShortPhone' }));
  assert.ok(isQaTestLead({ id: 'L-1245', name: 'QA TEST Self Assign' }));
  assert.ok(isQaTestLead({ id: 'L-1246', name: 'QA TEST Booking Buyer' }));
  assert.strictEqual(isQaTestLead({ id: 'lead_live_1001', name: 'Real Customer' }), false);

  assert.ok(isQaTestBooking({ leadId: 'L-1246', customerName: 'QA TEST Booking Buyer' }));
  assert.strictEqual(isQaTestBooking({ leadId: 'lead_live_1001', customerName: 'Real Customer' }), false);

  assert.ok(isQaTestTask({ id: 'task-1', task: 'QA TEST task - ignore' }));
  assert.strictEqual(isQaTestTask({ id: 'task-2', task: 'Follow up with client' }), false);

  assert.ok(isQaTestRecordKey('L-1244', { leadId: 'L-1244', notes: 'Scheduled site visit' }));
  assert.strictEqual(isQaTestRecordKey('lead_live_1001', { leadId: 'lead_live_1001', notes: 'Scheduled site visit' }), false);

  // Storage purging mock test
  const storageMock: Record<string, string> = {
    boss_crm_leads_v100_today_only: JSON.stringify([
      { id: 'L-1244', name: 'QA TEST ShortPhone' },
      { id: 'lead_live_9999', name: 'Legitimate Buyer' }
    ]),
    boss_crm_bookings_v1: JSON.stringify([
      { leadId: 'L-1246', customerName: 'QA TEST Booking Buyer', status: 'Pending Approval' },
      { leadId: 'lead_live_8888', customerName: 'Real Booking', status: 'Confirmed' }
    ]),
    boss_crm_tasks_v1: JSON.stringify([
      { id: 't-1', task: 'QA TEST task - ignore' },
      { id: 't-2', task: 'Real follow up' }
    ])
  };

  (globalThis as any).localStorage = {
    getItem: (key: string) => storageMock[key] || null,
    setItem: (key: string, val: string) => { storageMock[key] = val; },
    removeItem: (key: string) => { delete storageMock[key]; }
  };

  const purged = purgeQaTestDataFromStorage();
  assert.ok(purged.leadsPurged >= 1);
  assert.ok(purged.bookingsPurged >= 1);
  assert.ok(purged.tasksPurged >= 1);

  const remainingLeads = JSON.parse(storageMock.boss_crm_leads_v100_today_only);
  assert.strictEqual(remainingLeads.length, 1);
  assert.strictEqual(remainingLeads[0].name, 'Legitimate Buyer');

  const remainingBookings = JSON.parse(storageMock.boss_crm_bookings_v1);
  assert.strictEqual(remainingBookings.length, 1);
  assert.strictEqual(remainingBookings[0].customerName, 'Real Booking');
});
