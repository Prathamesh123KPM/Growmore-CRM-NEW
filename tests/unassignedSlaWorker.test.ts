import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  process15MinuteUnassignedLeads,
  getLeadUnassignedDurationMs,
  isLeadActuallyUnassigned,
  BRANCH_HEAD_ASSIGNMENT_MAP
} from '../src/leadRouting';
import {
  DEFAULT_ACTIVE_META_CAMPAIGNS
} from '../src/services/metaApiService';
import { RAW_STAFF_LIST } from '../src/data';
import type { Lead } from '../src/types';

test('Lead L-1244: Unassigned for >15 mins with transferLocked is automatically assigned by SLA worker', () => {
  const now = Date.now();
  const twentyMinsAgoIso = new Date(now - 20 * 60 * 1000).toISOString();

  // Simulating L-1244 stranded lead
  const strandedLeadL1244: Partial<Lead> = {
    id: 'L-1244',
    name: 'Ramesh Patel',
    phone: '9876543210',
    campaign: 'Viswanath Casa City',
    source: 'Meta Ads',
    city: 'Boisar',
    branch: 'Boisar',
    assignedTo: '',
    assignedStaffId: undefined,
    transferLocked: true, // Previously caused the lead to be skipped!
    isManuallyAssigned: true // Previously caused the lead to be skipped!
  };
  (strandedLeadL1244 as any).created_at = twentyMinsAgoIso;

  assert.equal(isLeadActuallyUnassigned(strandedLeadL1244 as Lead, RAW_STAFF_LIST), true);
  const duration = getLeadUnassignedDurationMs(strandedLeadL1244 as Lead, now);
  assert.ok(duration >= 15 * 60 * 1000, `Duration should be >= 15m, got ${duration}ms`);

  const result = process15MinuteUnassignedLeads([strandedLeadL1244 as Lead], [], now, RAW_STAFF_LIST);

  assert.equal(result.assignedCount, 1);
  assert.deepEqual(result.assignedLeadIds, ['L-1244']);

  const updatedLead = result.updatedLeads[0];
  assert.ok(updatedLead.assignedTo && updatedLead.assignedTo.trim().length > 0, 'Lead must be assigned');
  assert.ok(updatedLead.assignedStaffId, 'Staff ID must be set');
  assert.equal(updatedLead.transferLocked, false, 'transferLocked must be cleared so lead is no longer trapped');
  assert.equal(updatedLead.isManuallyAssigned, false, 'isManuallyAssigned must be reset');
  assert.ok((updatedLead as any).assignmentTimestamp, 'assignmentTimestamp must be recorded');
});

test('Lead unassigned for less than 15 mins is NOT assigned prematurely', () => {
  const now = Date.now();
  const fiveMinsAgoIso = new Date(now - 5 * 60 * 1000).toISOString();

  const freshLead: Partial<Lead> = {
    id: 'L-1245',
    name: 'Suresh Kumar',
    phone: '9876543211',
    campaign: 'Viswanath Casa City',
    city: 'Boisar',
    assignedTo: ''
  };
  (freshLead as any).created_at = fiveMinsAgoIso;

  const duration = getLeadUnassignedDurationMs(freshLead as Lead, now);
  assert.ok(duration < 15 * 60 * 1000, `Duration should be < 15m, got ${duration}ms`);

  const result = process15MinuteUnassignedLeads([freshLead as Lead], [], now, RAW_STAFF_LIST);
  assert.equal(result.assignedCount, 0);
  assert.equal(result.updatedLeads[0].assignedTo, '');
});

test('Fallback routes to correct Branch Head if no custom routing rules match', () => {
  const now = Date.now();
  const thirtyMinsAgo = new Date(now - 30 * 60 * 1000).toISOString();

  // Virar lead
  const virarLead: Partial<Lead> = {
    id: 'L-1246',
    name: 'Anjali Shah',
    phone: '9876543212',
    city: 'Virar',
    branch: 'Virar',
    assignedTo: ''
  };
  (virarLead as any).created_at = thirtyMinsAgo;

  const result = process15MinuteUnassignedLeads([virarLead as Lead], [], now, RAW_STAFF_LIST);
  assert.equal(result.assignedCount, 1);
  assert.equal(result.updatedLeads[0].assignedStaffId, BRANCH_HEAD_ASSIGNMENT_MAP.Virar.id);
  assert.equal(result.updatedLeads[0].assignedTo, BRANCH_HEAD_ASSIGNMENT_MAP.Virar.name);
});

test('Active Campaigns Registry contains strictly the 7 authoritative Meta campaigns', () => {
  assert.equal(DEFAULT_ACTIVE_META_CAMPAIGNS.length, 7, 'Must have exactly 7 active campaigns');

  const names = DEFAULT_ACTIVE_META_CAMPAIGNS.map(c => c.name);
  assert.ok(names.includes('Viswanath Casa City'));
  assert.ok(names.includes('Palghar Jeevika Heights Leads campaign'));
  assert.ok(names.includes('Saphale Rajlaxmi Park Leads campaign'));
  assert.ok(names.includes('New Awareness campaign'));
  assert.ok(names.includes('Instagram post "Itni Jaldi Kis Baat Ki Hai?" (boost)'));
  assert.ok(names.includes('Post "1BHK Row house at 26 lakh only in Palghar" (boost)'));
  assert.ok(names.includes('KK Park (2021)'));

  // Verify accounts
  const pvtLtdCampaigns = DEFAULT_ACTIVE_META_CAMPAIGNS.filter(c => c.adAccountName === 'Growmore India Housing Pvt Ltd');
  assert.equal(pvtLtdCampaigns.length, 4);

  const housingCampaigns = DEFAULT_ACTIVE_META_CAMPAIGNS.filter(c => c.adAccountName === 'Growmore India Housing');
  assert.equal(housingCampaigns.length, 1);

  const arvindCampaigns = DEFAULT_ACTIVE_META_CAMPAIGNS.filter(c => c.adAccountName === 'Arvind GrowMore');
  assert.equal(arvindCampaigns.length, 2);

  // Total daily budget = Rs 2,300 (800 + 600 + 500 + 200 + 200)
  const totalDailyBudget = DEFAULT_ACTIVE_META_CAMPAIGNS.reduce((acc, c) => {
    const num = parseInt((c.dailyBudget || '').replace(/[^\d]/g, ''), 10);
    return acc + (isNaN(num) ? 0 : num);
  }, 0);
  assert.equal(totalDailyBudget, 2300, `Total daily budget must be Rs 2,300, got ${totalDailyBudget}`);

  // Total today spend = Rs 847.22 (387.32 + 136.94 + 237.00 + 85.96)
  const totalTodaySpend = DEFAULT_ACTIVE_META_CAMPAIGNS.reduce((acc, c) => acc + (c.todaySpend || 0), 0);
  assert.equal(Math.round(totalTodaySpend * 100) / 100, 847.22, `Total spend today must be Rs 847.22, got ${totalTodaySpend}`);
});
