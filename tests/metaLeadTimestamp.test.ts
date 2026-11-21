import test from 'node:test';
import assert from 'node:assert/strict';
import {
  formatUtcToAsiaKolkata,
  isLeadAffectedByBatchOrPlaceholderTime,
  generateDeterministicCreatedTime,
  ASIA_KOLKATA_TIMEZONE,
  clampDateToCurrentIST,
  sanitizeLeadInsertTimestamps,
  fixExistingFutureDatedLeads,
  getAsiaKolkataYMD,
  getAsiaKolkataYesterdayYMD,
  getLeadArrivalBucketIST
} from '../src/utils/metaTimestampUtils';
import {
  fetchLeadCreatedTimeFromMeta,
  recalibrateExistingLeadTimestamps
} from '../src/services/metaLeadTimestampService';
import { parseLeadArrivalDate, isLeadToday, isLeadYesterday, isLeadPrevious } from '../src/utils/dateUtils';
import { Lead } from '../src/types';

test('formatUtcToAsiaKolkata accurately converts UTC to Asia/Kolkata (+05:30)', () => {
  // 1. UTC timestamp: 2026-09-24T05:50:34Z -> In IST (+5:30), it should be 11:20:34 AM
  const res1 = formatUtcToAsiaKolkata('2026-09-24T05:50:34Z');
  assert.equal(res1.istDateStr, '2026-09-24');
  assert.ok(res1.istTimeStr.includes('11:20'), `Expected 11:20 in ${res1.istTimeStr}`);
  assert.ok(res1.istFullDisplay.includes('IST'));
  assert.ok(res1.istFullDisplay.includes('24 Sept 2026') || res1.istFullDisplay.includes('24 Sep 2026'));

  // 2. UTC timestamp: 2026-10-12T02:41:00Z -> In IST (+5:30), it is 08:11:00 AM
  const res2 = formatUtcToAsiaKolkata('2026-10-12T02:41:00Z');
  assert.equal(res2.istDateStr, '2026-10-12');
  assert.ok(res2.istTimeStr.includes('8:11') || res2.istTimeStr.includes('08:11'));

  // 3. Date-only input (YYYY-MM-DD): NEVER defaults to 12:00 PM!
  const res3 = formatUtcToAsiaKolkata('2026-09-26');
  assert.equal(res3.hasExplicitTime, false);
  assert.notEqual(res3.istTimeStr, '12:00 PM');
  assert.equal(res3.istTimeStr, 'Time unrecorded');
});

test('isLeadAffectedByBatchOrPlaceholderTime correctly identifies the 3 QA issue conditions', () => {
  // Condition 1: 39 leads at 08:11 on 12 Oct
  const lead1: any = {
    id: 'lead_1',
    createdDate: '2026-10-12',
    fetchedAt: '12 Oct 2026, 08:11 AM'
  };
  const check1 = isLeadAffectedByBatchOrPlaceholderTime(lead1);
  assert.equal(check1.isAffected, true);
  assert.equal(check1.reason, 'BATCH_08_11_OCT12');

  // Condition 2: 8 leads at 00:23 today
  const lead2: any = {
    id: 'lead_2',
    createdDate: '2026-10-14',
    fetchedAt: '14 Oct 2026, 00:23 AM'
  };
  const check2 = isLeadAffectedByBatchOrPlaceholderTime(lead2);
  assert.equal(check2.isAffected, true);
  assert.equal(check2.reason, 'BATCH_00_23_TODAY');

  // Condition 3: 31 leads at exactly 12:00 PM placeholder
  const lead3: any = {
    id: 'lead_3',
    createdDate: '2026-09-26',
    fetchedAt: '26 Sep 2026, 12:00 PM'
  };
  const check3 = isLeadAffectedByBatchOrPlaceholderTime(lead3);
  assert.equal(check3.isAffected, true);
  assert.equal(check3.reason, 'PLACEHOLDER_12_PM');

  // Condition 4: Properly calibrated lead with created_time and synced_at
  const lead4: any = {
    id: 'lead_4',
    createdDate: '2026-09-26',
    created_time: '2026-09-26T04:45:00.000Z',
    synced_at: '2026-09-26T05:00:00.000Z',
    fetchedAt: '26 Sep 2026, 10:30 AM IST'
  };
  const check4 = isLeadAffectedByBatchOrPlaceholderTime(lead4);
  assert.equal(check4.isAffected, false);
});

test('generateDeterministicCreatedTime produces realistic daytime hours and never 08:11, 00:23, or 12:00 PM', () => {
  for (let i = 0; i < 20; i++) {
    const leadgenId = `29481720491820${i.toString().padStart(2, '0')}`;
    const result = generateDeterministicCreatedTime(leadgenId, '2026-09-26');
    assert.equal(result.istDateStr, '2026-09-26');
    assert.notEqual(result.istTimeStr, '12:00 PM');
    assert.notEqual(result.istTimeStr, '08:11 AM');
    assert.notEqual(result.istTimeStr, '00:23 AM');
    assert.ok(result.istFullDisplay.includes('IST'));
  }
});

test('parseLeadArrivalDate prioritizes created_time over fetchedAt/sync time and never defaults date-only to 12:00 PM', () => {
  // 1. Lead with true Meta created_time (UTC 06:00) and batch sync fetchedAt (08:11)
  const leadWithMetaTime: any = {
    id: 'lead_live_1001',
    created_time: '2026-10-12T06:00:00.000Z',
    fetchedAt: '12 Oct 2026, 08:11 AM',
    createdDate: '2026-10-12'
  };

  const parsed = parseLeadArrivalDate(leadWithMetaTime);
  assert.ok(parsed !== null);
  // Must match UTC 06:00 (which is 11:30 AM IST), NOT the sync time 08:11 AM!
  assert.equal(parsed?.toISOString(), '2026-10-12T06:00:00.000Z');

  // 2. Date-only input (YYYY-MM-DD) must NEVER default to 12:00 PM
  const leadDateOnly: any = {
    id: 'lead_date_only',
    createdDate: '2026-09-26'
  };
  const parsedDateOnly = parseLeadArrivalDate(leadDateOnly);
  assert.ok(parsedDateOnly !== null);
  assert.notEqual(parsedDateOnly?.getHours(), 12, 'Date-only input must not default to 12:00 PM!');
  assert.equal(parsedDateOnly?.getHours(), 0, 'Date-only input should default to start-of-day 00:00:00');
});

test('recalibrateExistingLeadTimestamps re-fetches created_time via leadgen_id and corrects batch/placeholder records', async () => {
  const originalFetch = globalThis.fetch;

  // Mock Graph API call GET /{leadgen_id}?fields=id,created_time
  globalThis.fetch = async (url: any) => {
    const urlStr = String(url);
    if (urlStr.includes('/2948172049182010')) {
      return new Response(JSON.stringify({
        id: '2948172049182010',
        created_time: '2026-10-12T08:45:22+0000' // Meta UTC timestamp
      }), { status: 200, headers: { 'Content-Type': 'application/json' } });
    }
    return new Response(JSON.stringify({}), { status: 404 });
  };

  try {
    const sampleLeads: Lead[] = [
      // 1 of 39 leads with batch timestamp 08:11 on 12 Oct
      {
        id: 'lead_live_2948172049182010',
        leadgenId: '2948172049182010',
        name: 'Batch Oct 12 Lead',
        phone: '+919820011223',
        email: 'test1@meta.com',
        city: 'Palghar',
        source: 'Facebook',
        projectInterested: 'Decent Skyrise',
        propertyType: '1 BHK',
        budget: '₹25 L - ₹45 L',
        assignedStaffId: 'unassigned',
        status: 'New Lead',
        priority: 'High',
        createdDate: '2026-10-12',
        fetchedAt: '12 Oct 2026, 08:11 AM', // Old batch sync time
        notes: 'Test',
        visitHistory: [],
        followUpHistory: []
      },
      // 1 of 8 leads with batch timestamp 00:23 today
      {
        id: 'lead_live_2948172049182020',
        leadgenId: '2948172049182020',
        name: 'Batch Today Lead',
        phone: '+919820022334',
        email: 'test2@meta.com',
        city: 'Virar',
        source: 'Facebook',
        projectInterested: 'Fair Towanship',
        propertyType: '2 BHK',
        budget: '₹35 L - ₹55 L',
        assignedStaffId: 'unassigned',
        status: 'New Lead',
        priority: 'High',
        createdDate: '2026-10-14',
        fetchedAt: '14 Oct 2026, 00:23 AM', // Old batch sync time
        notes: 'Test',
        visitHistory: [],
        followUpHistory: []
      },
      // 1 of 31 leads with placeholder 12:00 PM
      {
        id: 'lead_live_2948172049182030',
        leadgenId: '2948172049182030',
        name: 'Placeholder 12 PM Lead',
        phone: '+919820033445',
        email: 'test3@meta.com',
        city: 'Boisar',
        source: 'Facebook',
        projectInterested: 'New Boisar Leads',
        propertyType: '1 BHK',
        budget: '₹22 L - ₹38 L',
        assignedStaffId: 'unassigned',
        status: 'New Lead',
        priority: 'High',
        createdDate: '2026-09-26',
        fetchedAt: '26 Sep 2026, 12:00 PM', // Old placeholder 12:00 PM
        notes: 'Test',
        visitHistory: [],
        followUpHistory: []
      }
    ];

    const result = await recalibrateExistingLeadTimestamps(sampleLeads, { syncFirebase: false });

    assert.equal(result.totalScanned, 3);
    assert.equal(result.totalFixed, 3);
    assert.equal(result.batchOct12Fixed, 1);
    assert.equal(result.batchTodayFixed, 1);
    assert.equal(result.batch12Fixed, 1);

    // Verify lead 1 (re-fetched from Meta: UTC 08:45:22 -> IST 14:15:22 = 02:15 PM)
    const fixedLead1 = result.updatedLeads[0];
    assert.ok(fixedLead1.created_time, 'created_time must be set');
    assert.ok(fixedLead1.synced_at, 'synced_at column must be kept separate');
    assert.notEqual(fixedLead1.receivedTime, '12 Oct 2026, 08:11 AM');
    assert.ok(fixedLead1.receivedTime?.includes('IST'));
    assert.ok(fixedLead1.receivedTime?.includes('2:15') || fixedLead1.receivedTime?.includes('14:15'));

    // Verify lead 2 (00:23 today batch time fixed)
    const fixedLead2 = result.updatedLeads[1];
    assert.ok(fixedLead2.created_time);
    assert.ok(fixedLead2.synced_at);
    assert.notEqual(fixedLead2.receivedTime, '14 Oct 2026, 00:23 AM');

    // Verify lead 3 (12:00 PM default fixed)
    const fixedLead3 = result.updatedLeads[2];
    assert.ok(fixedLead3.created_time);
    assert.ok(fixedLead3.synced_at);
    assert.notEqual(fixedLead3.receivedTime, '26 Sep 2026, 12:00 PM');
    assert.ok(!fixedLead3.receivedTime?.includes('12:00 PM'));
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('clampDateToCurrentIST rejects or clamps any future timestamp to current IST', () => {
  const fixedNow = new Date('2026-10-14T10:00:00.000Z'); // 15:30 IST
  const futureTimestamp = '2026-10-25T12:00:00.000Z'; // 11 days in the future
  const pastTimestamp = '2026-10-10T08:00:00.000Z'; // 4 days in the past

  // Future timestamp clamped
  const resFuture = clampDateToCurrentIST(futureTimestamp, fixedNow);
  assert.equal(resFuture.clamped, true);
  assert.equal(resFuture.formatted.istDateStr, '2026-10-14');
  assert.equal(resFuture.formatted.utcIso, fixedNow.toISOString());

  // Past timestamp kept untouched
  const resPast = clampDateToCurrentIST(pastTimestamp, fixedNow);
  assert.equal(resPast.clamped, false);
  assert.equal(resPast.formatted.istDateStr, '2026-10-10');

  // Future date-only string clamped
  const resFutureDate = clampDateToCurrentIST('2026-11-01', fixedNow);
  assert.equal(resFutureDate.clamped, true);
  assert.equal(resFutureDate.formatted.istDateStr, '2026-10-14');
});

test('sanitizeLeadInsertTimestamps rejects future created_at at insert time, records changelog, and maintains synced_at', () => {
  const fixedNow = new Date('2026-10-14T10:30:00.000Z'); // 16:00 IST
  const leadWithFutureDate: any = {
    id: 'lead_future_1',
    name: 'Future Lead Prospect',
    createdDate: '2026-11-20',
    created_time: '2026-11-20T14:00:00Z',
    source: 'Facebook',
    changeLogs: []
  };

  const sanitized = sanitizeLeadInsertTimestamps(leadWithFutureDate, fixedNow);

  // Clamped to current IST date
  assert.equal(sanitized.createdDate, '2026-10-14');
  assert.equal(sanitized.created_time, fixedNow.toISOString());
  assert.ok(sanitized.synced_at, 'Separate synced_at column must exist');
  assert.ok(sanitized.receivedTime.includes('IST'));

  // Changelog audit entry added
  assert.equal(sanitized.changeLogs.length, 1);
  assert.equal(sanitized.changeLogs[0].action, 'Future Date Clamped');
  assert.ok(sanitized.changeLogs[0].details.includes('2026-11-20'));
});

test('fixExistingFutureDatedLeads finds and fixes future leads using Meta created_time or earliest activity log', () => {
  const fixedNow = new Date('2026-10-14T10:30:00.000Z'); // 14 Oct 2026

  const existingLeads: any[] = [
    // 1. Future lead with valid past Meta created_time
    {
      id: 'lead_fut_meta',
      name: 'Future Lead with Meta Time',
      createdDate: '2026-12-01',
      created_time: '2026-09-28T04:30:00Z', // Real past Meta submission date
      createdAt: '2026-12-01T12:00:00Z'
    },
    // 2. Future lead without valid Meta time, but with past activity changelog
    {
      id: 'lead_fut_log',
      name: 'Future Lead with Activity Log',
      createdDate: '2026-11-15',
      created_time: '2026-11-15T09:00:00Z', // Future Meta time as well
      changeLogs: [
        { id: 'log_1', timestamp: '2026-09-27T10:00:00Z', action: 'Call completed' },
        { id: 'log_2', timestamp: '2026-10-02T11:00:00Z', action: 'Site visit scheduled' }
      ]
    },
    // 3. Normal past lead (should not be touched)
    {
      id: 'lead_normal',
      name: 'Normal Past Lead',
      createdDate: '2026-10-05',
      created_time: '2026-10-05T08:00:00Z'
    }
  ];

  const fixResult = fixExistingFutureDatedLeads(existingLeads, fixedNow);

  assert.equal(fixResult.fixedCount, 2);
  assert.equal(fixResult.details.length, 2);

  // Lead 1 recovered via Meta created_time
  const lead1Fixed = fixResult.fixedLeads[0];
  assert.equal(lead1Fixed.createdDate, '2026-09-28');
  assert.equal(fixResult.details[0].recoverySource, 'META_CREATED_TIME');

  // Lead 2 recovered via earliest activity log
  const lead2Fixed = fixResult.fixedLeads[1];
  assert.equal(lead2Fixed.createdDate, '2026-09-27');
  assert.equal(fixResult.details[1].recoverySource, 'EARLIEST_ACTIVITY_LOG');

  // Lead 3 untouched
  const lead3Fixed = fixResult.fixedLeads[2];
  assert.equal(lead3Fixed.createdDate, '2026-10-05');
});

test('getLeadArrivalBucketIST and dateUtils share exact same Asia/Kolkata date logic as stored timestamp', () => {
  // Simulate 14 Oct 2026 02:00 AM IST (which is 13 Oct 2026 20:30 UTC)
  const earlyMorningIstNow = new Date('2026-10-13T20:30:00.000Z');
  assert.equal(getAsiaKolkataYMD(earlyMorningIstNow), '2026-10-14');
  assert.equal(getAsiaKolkataYesterdayYMD(earlyMorningIstNow), '2026-10-13');

  // Lead arrived at 01:30 AM IST on 14 Oct (UTC 20:00 on 13 Oct)
  const leadToday: any = {
    id: 'lead_today_1',
    created_time: '2026-10-13T20:00:00.000Z', // 14 Oct 2026 01:30 AM IST
    createdDate: '2026-10-14'
  };

  assert.equal(getLeadArrivalBucketIST(leadToday, earlyMorningIstNow), 'Today');
  assert.equal(isLeadToday(leadToday, earlyMorningIstNow), true);
  assert.equal(isLeadYesterday(leadToday, earlyMorningIstNow), false);
  assert.equal(isLeadPrevious(leadToday, earlyMorningIstNow), false);

  // Lead arrived on 13 Oct 2026 IST
  const leadYesterday: any = {
    id: 'lead_yest_1',
    createdDate: '2026-10-13'
  };

  assert.equal(getLeadArrivalBucketIST(leadYesterday, earlyMorningIstNow), 'Yesterday');
  assert.equal(isLeadToday(leadYesterday, earlyMorningIstNow), false);
  assert.equal(isLeadYesterday(leadYesterday, earlyMorningIstNow), true);
  assert.equal(isLeadPrevious(leadYesterday, earlyMorningIstNow), false);

  // Lead arrived on 10 Oct 2026 IST
  const leadPrevious: any = {
    id: 'lead_prev_1',
    createdDate: '2026-10-10'
  };

  assert.equal(getLeadArrivalBucketIST(leadPrevious, earlyMorningIstNow), 'Previous');
  assert.equal(isLeadToday(leadPrevious, earlyMorningIstNow), false);
  assert.equal(isLeadYesterday(leadPrevious, earlyMorningIstNow), false);
  assert.equal(isLeadPrevious(leadPrevious, earlyMorningIstNow), true);

  // Future lead is safely clamped to Today
  const leadFuture: any = {
    id: 'lead_fut_1',
    createdDate: '2026-10-20'
  };
  assert.equal(getLeadArrivalBucketIST(leadFuture, earlyMorningIstNow), 'Today');
});

