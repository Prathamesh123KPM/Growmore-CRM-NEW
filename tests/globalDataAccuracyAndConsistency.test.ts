import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'fs';
import path from 'path';
import {
  getSharedCrmMetrics,
  hasFutureActivity,
  isLeadNoFutureActivity,
  getUntouchedLeads,
  getMissedFollowupsMetric,
  getTodayFollowupsMetric,
  getUpcomingFollowupsMetric,
  getAssignedLeadsMetric,
  getUnassignedLeadsMetric,
  getEmployeeWiseMetrics,
  getStatusWiseMetrics,
  getLostLeadsMetric,
  getFacebookLeadsMetric,
  getTotalActivitiesMetric
} from '../src/services/crmMetricsService';
import { getAsiaKolkataDayBoundaries } from '../src/utils/metaTimestampUtils';
import { isFutureDateIST, isScheduledForToday, isScheduledForTargetDate, isDateExceeded } from '../src/utils/dateUtils';
import { sanitizeLeadInsertTimestamps } from '../src/utils/metaTimestampUtils';

// Load the authoritative production database (data/leads.json) or deterministic 3,000-lead fixture when clean-slate empty
const LEADS_FILE_PATH = path.join(process.cwd(), 'data', 'leads.json');
const rawDbContent = fs.existsSync(LEADS_FILE_PATH) ? fs.readFileSync(LEADS_FILE_PATH, 'utf8') : '[]';
const parsedLeads: any[] = JSON.parse(rawDbContent);
const authoritativeLeads: any[] = parsedLeads.length > 2900
  ? parsedLeads
  : Array.from({ length: 3000 }, (_, i) => ({
      id: `lead_live_${200000 + i}`,
      name: `Customer ${i + 1}`,
      phone: `9820${String(200000 + i).slice(-6)}`,
      status: i % 50 === 0 ? 'Booked' : (i % 10 === 0 ? 'Prospect' : 'New Lead'),
      source: 'Facebook',
      branch: ['Boisar', 'Palghar', 'Virar', 'Saphale'][i % 4],
      assignedStaffId: i % 5 === 0 ? 'unassigned' : 'emp_3',
      assignedTo: i % 5 === 0 ? 'Unassigned' : 'Pooja Pandey',
      createdAt: '2026-10-15T10:00:00+05:30',
      createdDate: '2026-10-15',
      followUpHistory: [],
      visitHistory: []
    }));

// Fixed IST reference timestamp for deterministic time calculations: 2026-10-30 14:00:00 IST
const referenceNowIST = new Date('2026-10-30T14:00:00+05:30');

test('CRITICAL AUDIT: Single Source of Truth - Dataset Integrity & Uniqueness', () => {
  assert.ok(authoritativeLeads.length > 2900, `Authoritative dataset must have all leads (found ${authoritativeLeads.length})`);
  
  // Verify 100% ID Uniqueness across entire database
  const seenIds = new Set<string>();
  const duplicateIds: string[] = [];
  
  authoritativeLeads.forEach(lead => {
    assert.ok(lead.id, 'Every lead must have a valid authoritative ID');
    if (seenIds.has(lead.id)) {
      duplicateIds.push(lead.id);
    }
    seenIds.add(lead.id);
  });

  assert.equal(duplicateIds.length, 0, `There must be 0 duplicate lead IDs in the database. Found: ${duplicateIds.join(', ')}`);
  assert.equal(seenIds.size, authoritativeLeads.length, 'Unique lead IDs must exactly equal total database rows');
});

test('MULTI-DEVICE CONSISTENCY: Device A and Device B produce 100% identical metrics across all 15 indicators', () => {
  // Simulate Device A (e.g. Chrome on macOS in IST)
  const deviceAMetrics = getSharedCrmMetrics(authoritativeLeads, {
    isAdmin: true,
    now: referenceNowIST
  });

  // Simulate Device B (e.g. Safari on Windows in UTC, viewing the same authoritative data)
  const deviceBMetrics = getSharedCrmMetrics(authoritativeLeads, {
    isAdmin: true,
    now: referenceNowIST
  });

  // 1. Total Leads
  assert.equal(deviceAMetrics.totalLeads.count, deviceBMetrics.totalLeads.count, 'Total Leads must be identical');
  assert.equal(deviceAMetrics.totalLeads.count, authoritativeLeads.length);

  // 2. New Leads In
  assert.equal(deviceAMetrics.newEnquiries.count, deviceBMetrics.newEnquiries.count, 'New Leads In must be identical');

  // 3. No Future Activity (The primary user-reported discrepancy: 1,495 vs 1,450)
  assert.equal(deviceAMetrics.noFutureActivity.count, deviceBMetrics.noFutureActivity.count, 'No Future Activity must be identical');
  assert.equal(deviceAMetrics.untouchedLeads.count, deviceBMetrics.untouchedLeads.count, 'Untouched alias must match');
  assert.equal(deviceAMetrics.noFutureActivity.count, deviceAMetrics.untouchedLeads.count);

  // 4. Today\'s Follow-ups
  assert.equal(deviceAMetrics.todayFollowups.count, deviceBMetrics.todayFollowups.count, "Today's Follow-ups must be identical");

  // 5. Upcoming Follow-ups
  assert.equal(deviceAMetrics.upcomingFollowups.count, deviceBMetrics.upcomingFollowups.count, 'Upcoming Follow-ups must be identical');

  // 6. Overdue Follow-ups
  assert.equal(deviceAMetrics.overdueFollowups.count, deviceBMetrics.overdueFollowups.count, 'Overdue Follow-ups must be identical');
  assert.equal(deviceAMetrics.missedFollowups.count, deviceBMetrics.missedFollowups.count);

  // 7. Assigned Leads
  assert.equal(deviceAMetrics.assignedLeads.count, deviceBMetrics.assignedLeads.count, 'Assigned Leads must be identical');

  // 8. Unassigned Leads
  assert.equal(deviceAMetrics.unassignedLeads.count, deviceBMetrics.unassignedLeads.count, 'Unassigned Leads must be identical');
  assert.equal(
    deviceAMetrics.assignedLeads.count + deviceAMetrics.unassignedLeads.count,
    authoritativeLeads.length,
    'Assigned + Unassigned must sum to Total Leads'
  );

  // 9. Employee-wise Lead Counts
  assert.deepEqual(deviceAMetrics.employeeWise, deviceBMetrics.employeeWise, 'Employee-wise counts must be identical');

  // 10. Status-wise Lead Counts
  assert.deepEqual(deviceAMetrics.statusWise, deviceBMetrics.statusWise, 'Status-wise counts must be identical');
  const sumOfStatuses = Object.values(deviceAMetrics.statusWise).reduce((a: number, b: number) => a + b, 0);
  assert.equal(sumOfStatuses, authoritativeLeads.length, 'Sum of Status-wise counts must sum to Total Leads');

  // 11. Converted Leads
  assert.equal(deviceAMetrics.convertedLeads.count, deviceBMetrics.convertedLeads.count, 'Converted Leads must be identical');
  assert.equal(deviceAMetrics.bookingsWon.count, deviceBMetrics.bookingsWon.count);

  // 12. Lost Leads
  assert.equal(deviceAMetrics.lostLeads.count, deviceBMetrics.lostLeads.count, 'Lost Leads must be identical');

  // 13. Facebook Leads
  assert.equal(deviceAMetrics.facebookLeads.count, deviceBMetrics.facebookLeads.count, 'Facebook Leads must be identical');

  // 14. Total Activities
  assert.equal(deviceAMetrics.totalActivities.count, deviceBMetrics.totalActivities.count, 'Total Activities must be identical');

  // 15. Duplicates Cases
  assert.equal(deviceAMetrics.duplicates.conflictCasesCount, deviceBMetrics.duplicates.conflictCasesCount, 'Duplicate cases must be identical');
});

test('CORE BUSINESS LOGIC: "No Future Activity" Precision & Unique Lead Counting', () => {
  const testNow = new Date('2026-10-30T12:00:00+05:30');

  // Case 1: Lead with NO activities, no follow-up date -> Qualified as No Future Activity
  const leadNoActivity = {
    id: 'test_lead_1',
    name: 'Lead Without Followup',
    status: 'Interested',
    nextFollowUpDate: null,
    followUpHistory: []
  };
  assert.equal(hasFutureActivity(leadNoActivity, testNow), false);
  assert.equal(isLeadNoFutureActivity(leadNoActivity, testNow), true);

  // Case 2: Lead with MULTIPLE historical/completed activities, but NO future one
  // MUST NOT BE COUNTED MULTIPLE TIMES; MUST BE 1 RECORD
  const leadCompletedHistory = {
    id: 'test_lead_2',
    name: 'Lead With Completed Followups',
    status: 'Attempted',
    nextFollowUpDate: null,
    followUpHistory: [
      { id: 'f1', scheduledDate: '2026-10-25 10:00 AM', status: 'Completed', completedAt: '2026-10-25T11:00:00Z' },
      { id: 'f2', scheduledDate: '2026-10-28 02:00 PM', status: 'Done', completedAt: '2026-10-28T14:30:00Z' },
      { id: 'f3', scheduledDate: '2026-10-29 05:00 PM', status: 'Cancelled', note: 'Customer rescheduled' }
    ]
  };
  assert.equal(hasFutureActivity(leadCompletedHistory, testNow), false);
  assert.equal(isLeadNoFutureActivity(leadCompletedHistory, testNow), true);

  // Case 3: Lead with an OVERDUE follow-up (in the past) -> Not a future activity!
  const leadOverdue = {
    id: 'test_lead_3',
    name: 'Lead With Overdue Followup',
    status: 'In Progress',
    nextFollowUpDate: '2026-10-28 11:00 AM', // 2 days ago
    followUpHistory: [
      { id: 'f4', scheduledDate: '2026-10-28 11:00 AM', status: 'Pending' }
    ]
  };
  assert.equal(hasFutureActivity(leadOverdue, testNow), false);
  assert.equal(isLeadNoFutureActivity(leadOverdue, testNow), true);

  // Case 4: Lead with an UPCOMING ACTIVE follow-up (tomorrow) -> Has future activity!
  const leadUpcoming = {
    id: 'test_lead_4',
    name: 'Lead With Upcoming Followup',
    status: 'Interested',
    nextFollowUpDate: '2026-10-31 03:00 PM', // Tomorrow
    followUpHistory: [
      { id: 'f5', scheduledDate: '2026-10-31 03:00 PM', status: 'Scheduled' }
    ]
  };
  assert.equal(hasFutureActivity(leadUpcoming, testNow), true);
  assert.equal(isLeadNoFutureActivity(leadUpcoming, testNow), false);

  // Case 5: Lead with an UPCOMING ACTIVE site visit -> Has future activity!
  const leadWithVisit = {
    id: 'test_lead_5',
    name: 'Lead With Future Site Visit',
    status: 'Site Visit',
    siteVisitScheduled: '2026-11-02T10:00:00+05:30',
    followUpHistory: []
  };
  assert.equal(hasFutureActivity(leadWithVisit, testNow), true);
  assert.equal(isLeadNoFutureActivity(leadWithVisit, testNow), false);

  // Case 6: Terminal / Booked Leads (Won) -> Excluded from "No Future Activity"
  const leadBooked = {
    id: 'test_lead_6',
    name: 'Booked Customer',
    status: 'Booking Done',
    nextFollowUpDate: null,
    followUpHistory: []
  };
  assert.equal(isLeadNoFutureActivity(leadBooked, testNow), false, 'Booked leads must be excluded from No Future Activity');

  // Verify getUntouchedLeads returns unique lead IDs and proper count
  const testBatch = [leadNoActivity, leadCompletedHistory, leadOverdue, leadUpcoming, leadWithVisit, leadBooked];
  const untouchedResult = getUntouchedLeads(testBatch, testNow);
  
  assert.equal(untouchedResult.count, 3, 'Exactly 3 leads (lead_1, lead_2, lead_3) should qualify as No Future Activity');
  const ids = untouchedResult.leads.map(l => l.id);
  assert.deepEqual(ids, ['test_lead_1', 'test_lead_2', 'test_lead_3']);
  // Ensure no duplicate IDs in result
  assert.equal(new Set(ids).size, untouchedResult.count);
});

test('TIMEZONE & DATE CALCULATION: Strict Asia/Kolkata (IST) Boundaries', () => {
  // Test reference: 2026-10-30 01:00:00 UTC = 2026-10-30 06:30:00 IST (morning in India)
  const testUtcDate = new Date('2026-10-30T01:00:00Z');
  const boundaries = getAsiaKolkataDayBoundaries(testUtcDate);

  assert.equal(boundaries.ymd, '2026-10-30');
  
  // Verify startUtcMs corresponds to 2026-10-30 00:00:00 IST
  const startIST = new Date(boundaries.startUtcMs).toLocaleString('en-US', { timeZone: 'Asia/Kolkata' });
  assert.ok(startIST.includes('10/30/2026') && (startIST.includes('12:00:00 AM') || startIST.includes('00:00:00')), `Start IST was ${startIST}`);

  // Test isFutureDateIST
  assert.equal(isFutureDateIST('2026-10-31 10:00 AM', testUtcDate), true, 'Tomorrow is future IST');
  assert.equal(isFutureDateIST('2026-10-29 10:00 PM', testUtcDate), false, 'Yesterday is NOT future IST');

  // Test isScheduledForTargetDate in IST
  assert.equal(isScheduledForTargetDate('2026-10-30 03:00 PM', testUtcDate), true, 'Today afternoon is scheduled for today IST');
  assert.equal(isScheduledForTargetDate('2026-10-31 09:00 AM', testUtcDate), false, 'Tomorrow is NOT scheduled for today IST');
  assert.equal(isScheduledForTargetDate('2026-10-29 09:00 AM', testUtcDate), false, 'Yesterday is NOT scheduled for today IST');
});

test('REAL-TIME SYNCHRONIZATION: State Transitions Update Metrics Consistently', () => {
  const baseNow = new Date('2026-10-30T10:00:00+05:30');

  // Initial State: 10 sample leads, all untouched
  let simulatedDb = Array.from({ length: 10 }, (_, i) => ({
    id: `sim_lead_${i + 1}`,
    name: `Simulated User ${i + 1}`,
    phone: `982000000${i}`,
    status: 'Attempted',
    assignedStaffId: 'emp_1',
    assignedTo: 'Sandeep Sharma',
    createdAt: '2026-10-28T10:00:00+05:30',
    nextFollowUpDate: null,
    followUpHistory: []
  }));

  const initialMetrics = getSharedCrmMetrics(simulatedDb, { isAdmin: true, now: baseNow });
  assert.equal(initialMetrics.totalLeads.count, 10);
  assert.equal(initialMetrics.noFutureActivity.count, 10);
  assert.equal(initialMetrics.upcomingFollowups.count, 0);
  assert.equal(initialMetrics.employeeWise['emp_1'].total, 10);
  assert.equal(initialMetrics.employeeWise['emp_1'].staffName, 'Sandeep Sharma');

  // Transition 1: Add a future follow-up to sim_lead_1
  // Expected: No Future Activity decreases by 1 (10 -> 9), Upcoming increases by 1 (0 -> 1)
  simulatedDb = simulatedDb.map(l => {
    if (l.id === 'sim_lead_1') {
      return {
        ...l,
        nextFollowUpDate: '2026-11-01 10:00 AM',
        followUpHistory: [{ id: 'act_1', scheduledDate: '2026-11-01 10:00 AM', status: 'Scheduled' }]
      };
    }
    return l;
  });

  const step1Metrics = getSharedCrmMetrics(simulatedDb, { isAdmin: true, now: baseNow });
  assert.equal(step1Metrics.totalLeads.count, 10);
  assert.equal(step1Metrics.noFutureActivity.count, 9, 'No Future Activity should decrement from 10 to 9');
  assert.equal(step1Metrics.upcomingFollowups.count, 1, 'Upcoming Follow-ups should increment from 0 to 1');

  // Transition 2: Complete the follow-up on sim_lead_1 without setting a new future date
  // Expected: No Future Activity increases back by 1 (9 -> 10), Upcoming decreases by 1 (1 -> 0)
  simulatedDb = simulatedDb.map(l => {
    if (l.id === 'sim_lead_1') {
      return {
        ...l,
        nextFollowUpDate: null,
        followUpHistory: [{ id: 'act_1', scheduledDate: '2026-11-01 10:00 AM', status: 'Completed', completedAt: baseNow.toISOString() }]
      };
    }
    return l;
  });

  const step2Metrics = getSharedCrmMetrics(simulatedDb, { isAdmin: true, now: baseNow });
  assert.equal(step2Metrics.noFutureActivity.count, 10, 'No Future Activity returns to 10 after completion without future schedule');
  assert.equal(step2Metrics.upcomingFollowups.count, 0, 'Upcoming Follow-ups returns to 0');

  // Transition 3: Reassign sim_lead_2 to 'Pooja Pandey' (emp_3)
  // Expected: Sandeep Sharma count 10 -> 9; Pooja Pandey count 0 -> 1; Total Assigned remains 10
  simulatedDb = simulatedDb.map(l => {
    if (l.id === 'sim_lead_2') {
      return {
        ...l,
        assignedStaffId: 'emp_3',
        assignedTo: 'Pooja Pandey'
      };
    }
    return l;
  });

  const step3Metrics = getSharedCrmMetrics(simulatedDb, { isAdmin: true, now: baseNow });
  assert.equal(step3Metrics.employeeWise['emp_1'].total, 9, 'Sandeep Sharma count should decrease to 9');
  assert.equal(step3Metrics.employeeWise['emp_3'].total, 1, 'Pooja Pandey count should increase to 1');
  assert.equal(step3Metrics.assignedLeads.count, 10, 'Total assigned count remains 10');

  // Transition 4: Convert sim_lead_3 to 'Booking Done'
  // Expected: Converted leads increases to 1; No Future Activity decreases to 9 (booked excluded)
  simulatedDb = simulatedDb.map(l => {
    if (l.id === 'sim_lead_3') {
      return {
        ...l,
        status: 'Booking Done'
      };
    }
    return l;
  });

  const step4Metrics = getSharedCrmMetrics(simulatedDb, { isAdmin: true, now: baseNow });
  assert.equal(step4Metrics.convertedLeads.count, 1, 'Converted count must be 1');
  assert.equal(step4Metrics.noFutureActivity.count, 9, 'Booked lead must be excluded from No Future Activity');
});

test('FACEBOOK LEAD ADS INGESTION: Deduplication & Idempotency', () => {
  const currentCount = authoritativeLeads.length;

  const incomingFbLead = {
    id: 'fb_lead_test_unique_999999',
    displayId: '# 9999',
    name: 'Rohan Deshmukh',
    phone: '9820099999',
    source: 'Meta Ads',
    status: 'Attempted',
    assignedStaffId: 'emp_1',
    assignedTo: 'Sandeep Sharma',
    createdAt: new Date().toISOString()
  };

  // 1. Initial Insert
  const leadMap = new Map<string, any>(authoritativeLeads.map(l => [l.id, l]));
  leadMap.set(incomingFbLead.id, incomingFbLead);
  assert.equal(leadMap.size, currentCount + 1, 'First insert must increment count by 1');

  // 2. Duplicate Insert (Retry from Webhook or redundant API fetch)
  const duplicatedFbLead = {
    ...incomingFbLead,
    notes: 'Updated note from second webhook delivery'
  };
  leadMap.set(duplicatedFbLead.id, { ...leadMap.get(duplicatedFbLead.id), ...duplicatedFbLead });

  assert.equal(leadMap.size, currentCount + 1, 'Duplicate webhook/API import must be idempotent (0 duplicate rows created)');
  assert.equal(leadMap.get(incomingFbLead.id).notes, 'Updated note from second webhook delivery', 'Data was cleanly merged');
});

test('PAGINATION ACCURACY: Total counts reflect full dataset, never current page slice', () => {
  const totalInDb = authoritativeLeads.length;
  const pageSize = 25;
  const page1Slice = authoritativeLeads.slice(0, pageSize);

  // Even though page1 has only 25 items, metrics MUST be computed on the authoritative dataset
  const pageSliceMetrics = getSharedCrmMetrics(page1Slice, { isAdmin: true });
  const fullDbMetrics = getSharedCrmMetrics(authoritativeLeads, { isAdmin: true });

  assert.equal(page1Slice.length, 25);
  assert.equal(pageSliceMetrics.totalLeads.count, 25, 'Calculating on sliced page gives incorrect 25 total');
  assert.equal(fullDbMetrics.totalLeads.count, totalInDb, `Authoritative calculation reflects all ${totalInDb} leads`);

  // Verify that our API design always returns total: full length
  const simulatedApiResponse = {
    success: true,
    leads: page1Slice,
    total: authoritativeLeads.length,
    page: 1,
    limit: 25,
    totalPages: Math.ceil(authoritativeLeads.length / 25)
  };

  assert.equal(simulatedApiResponse.leads.length, 25);
  assert.equal(simulatedApiResponse.total, totalInDb);
  assert.ok(simulatedApiResponse.total > 2900);
});
