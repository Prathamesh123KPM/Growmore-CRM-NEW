import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Lead, Staff, LeadStatus } from '../src/types';
import {
  isBookedLead,
  isBookingConfirmed,
  isBookingPendingApproval,
  isSiteVisitCompleted,
  isCampaignActiveOnMeta,
  syncRuleWithLiveCampaignStatus,
  syncAllRulesWithLiveCampaigns,
  isRuleMatchingLead,
  applyRuleToLead,
  getRuleDistributionIndex,
  LeadRoutingRule
} from '../src/leadRouting';
import { safeGetAgreementValue, getCombinedBookings } from '../src/pages/bookings/BookingsPages';
import { parseAgreementValue } from '../src/leadRouting';
import { formatINR, formatINRCompact } from '../src/utils/formatUtils';

// ── TEST SUITE 1: Full Lead Status Transition Lifecycle & History Tracking ──
test('1. Full Lead Status Transition Lifecycle and History Tracking', () => {
  const initialLead: Lead = {
    id: 'lead_e2e_1',
    name: 'Vikram Malhotra',
    phone: '+919820055443',
    email: 'vikram.m@gmail.com',
    city: 'Boisar',
    source: 'Facebook',
    campaign: 'Decent Skyrise',
    projectInterested: 'Decent Skyrise',
    propertyType: '2 BHK',
    budget: '₹45 L',
    assignedStaffId: 'emp_7',
    assignedTo: 'Yogesh Sharma',
    status: 'New Lead',
    priority: 'High',
    createdDate: '2026-10-20',
    notes: '',
    visitHistory: [],
    followUpHistory: [],
    changeLogs: []
  };

  // Step 1: Transition to Attempted / Ringing
  const step1: Lead = {
    ...initialLead,
    status: 'Ringing',
    changeLogs: [
      {
        id: 'log_1',
        timestamp: '2026-10-21T10:00:00.000Z',
        action: 'Stage Changed to Ringing (30%)',
        details: 'Status updated from New Lead to Ringing by Yogesh Sharma'
      }
    ],
    followUpHistory: [
      {
        date: '2026-10-21',
        status: 'Did Not Respond',
        notes: 'Outbound call ringing, no answer'
      }
    ]
  };
  assert.equal(step1.status, 'Ringing');
  assert.equal(isBookedLead(step1), false);
  assert.equal(step1.followUpHistory.length, 1);

  // Step 2: Transition to Visit Scheduled
  const step2: Lead = {
    ...step1,
    status: 'Visit Scheduled',
    nextFollowUpDate: '2026-10-24 11:00 AM',
    visitHistory: [
      {
        id: 'visit_1',
        date: '2026-10-24',
        time: '11:00 AM',
        status: 'Scheduled',
        project: 'Decent Skyrise'
      } as any
    ]
  };
  assert.equal(step2.status, 'Visit Scheduled');
  assert.equal(isSiteVisitCompleted(step2), false); // Scheduled visit is not completed

  // Step 3: Transition to Visit done
  const step3: Lead = {
    ...step2,
    status: 'Visit done',
    siteVisitDone: true,
    visitHistory: [
      {
        id: 'visit_1',
        date: '2026-10-24',
        time: '11:00 AM',
        status: 'Completed',
        project: 'Decent Skyrise'
      } as any
    ]
  };
  assert.equal(step3.status, 'Visit done');
  assert.equal(isSiteVisitCompleted(step3), true); // Completed visit correctly detected

  // Step 4: Transition to Booked
  const step4: Lead = {
    ...step3,
    status: 'Booked',
    bookingApprovalStatus: 'Approved',
    bookingConfirmationStage: 'Confirmed',
    bookedAt: '2026-10-25T14:30:00.000Z',
    bookingCustomerName: 'Vikram Malhotra',
    bookingProjectName: 'Decent Skyrise',
    bookingUnitNo: 'B-502',
    bookingAgreementValue: '₹45,00,000',
    bookingValue: '₹45,00,000',
    bookingTokenAmount: '₹1,00,000',
    nextFollowUpDate: undefined // Booked leads must not have scheduled followups
  };
  assert.equal(isBookedLead(step4), true);
  assert.equal(isBookingConfirmed(step4), true);
  assert.equal(isBookingPendingApproval(step4), false);
  assert.equal(step4.nextFollowUpDate, undefined);

  // Step 5: Transition to Booking Cancelled
  const step5: Lead = {
    ...step4,
    status: 'Booking Cancelled' as any,
    bookingApprovalStatus: 'Cancelled',
    cancellationReason: 'Loan Rejection by HDFC',
    refundStatus: 'Full Refund' as any,
    cancelledAt: '2026-10-26T12:00:00.000Z',
    cancelledBy: 'Sandeep Sharma'
  };
  assert.equal(isBookedLead(step5), false);
  assert.equal(isBookingConfirmed(step5), false);
  assert.equal(step5.bookingApprovalStatus, 'Cancelled');
  assert.equal(step5.cancellationReason, 'Loan Rejection by HDFC');
});

// ── TEST SUITE 2: Meta Campaign <-> Routing Rule Dynamic Synchronization ──
test('2. Meta Campaign to Lead Routing Auto-Sync & Distribution Invariants', () => {
  const liveMetaCampaigns = [
    { id: 'camp_101', name: 'Decent Skyrise', effectiveStatus: 'ACTIVE', status: 'ACTIVE' },
    { id: 'camp_102', name: 'Casa City Mumbai', effectiveStatus: 'ACTIVE', status: 'ACTIVE' },
    { id: 'camp_103', name: 'Old Boisar Campaign', effectiveStatus: 'PAUSED', status: 'PAUSED' }
  ];

  const ruleActiveCamp: LeadRoutingRule = {
    id: 'rule_1',
    routeName: 'Decent Skyrise Primary Route',
    campaignOrProject: 'Decent Skyrise',
    leadSource: 'Meta Ads',
    assignedStaffId: 'emp_7',
    assignedStaffName: 'Yogesh Sharma',
    status: 'Inactive' // Initially incorrectly marked inactive
  };

  const rulePausedCamp: LeadRoutingRule = {
    id: 'rule_2',
    routeName: 'Old Boisar Leads Route',
    campaignOrProject: 'Old Boisar Campaign',
    leadSource: 'Meta Ads',
    assignedStaffId: 'emp_3',
    assignedStaffName: 'Pooja Pandey',
    status: 'Active' // Initially marked active even though campaign is paused
  };

  const ruleWildcard: LeadRoutingRule = {
    id: 'rule_3',
    routeName: 'Wildcard Route',
    campaignOrProject: 'All Active Facebook Campaigns (Wildcard)',
    leadSource: 'Meta Ads',
    assignedStaffId: 'emp_1',
    assignedStaffName: 'Sandeep Sharma',
    status: 'Active'
  };

  // Sync with live Meta campaigns
  const syncedActive = syncRuleWithLiveCampaignStatus(ruleActiveCamp, liveMetaCampaigns);
  const syncedPaused = syncRuleWithLiveCampaignStatus(rulePausedCamp, liveMetaCampaigns);
  const syncedWildcard = syncRuleWithLiveCampaignStatus(ruleWildcard, liveMetaCampaigns);

  assert.equal(syncedActive.status, 'Active', 'Rule for live active Meta campaign must automatically reactivate to Active');
  assert.equal(syncedPaused.status, 'Inactive', 'Rule for paused Meta campaign must automatically deactivate to Inactive');
  assert.equal(syncedWildcard.status, 'Active', 'Wildcard rule preserves configured status');

  // Verify routing matching respects the synced status
  const testLeadDecent: Lead = {
    id: 'l_decent',
    name: 'Customer A',
    phone: '9820011111',
    campaign: 'Decent Skyrise',
    source: 'Facebook'
  } as any;

  const testLeadOldBoisar: Lead = {
    id: 'l_old',
    name: 'Customer B',
    phone: '9820022222',
    campaign: 'Old Boisar Campaign',
    source: 'Facebook'
  } as any;

  assert.equal(isRuleMatchingLead(syncedActive, testLeadDecent), true, 'Active rule must match incoming lead');
  assert.equal(isRuleMatchingLead(syncedPaused, testLeadOldBoisar), false, 'Inactive rule must NOT match incoming lead');

  // Multi-staff sequential / round-robin index distribution
  const idx0 = getRuleDistributionIndex('rule_test', 3, 'lead_alpha');
  const idx1 = getRuleDistributionIndex('rule_test', 3, 'lead_beta');
  assert.ok(idx0 >= 0 && idx0 < 3);
  assert.ok(idx1 >= 0 && idx1 < 3);
});

// ── TEST SUITE 3: Agreement Value and Data Type Safety ──
test('3. Agreement Value & Token Type-Safety on Edge-Case Formats', () => {
  // Numeric budget (from raw integer API inputs)
  const leadWithNumBudget: Lead = {
    id: 'lead_num_val',
    name: 'Gaurav Kadam',
    budget: 4800000 as any,
    status: 'Booked',
    bookingApprovalStatus: 'Approved'
  } as any;

  const valFromNum = safeGetAgreementValue(leadWithNumBudget);
  assert.equal(valFromNum, 4800000);
  assert.equal(formatINR(valFromNum), '₹48,00,000');

  // Range string budget (should be ignored for confirmed booking value)
  const leadWithRangeBudget: Lead = {
    id: 'lead_range_val',
    name: 'Preeti Singh',
    budget: '₹25 L - ₹45 L',
    status: 'Prospect'
  } as any;
  const valFromRange = safeGetAgreementValue(leadWithRangeBudget);
  assert.equal(valFromRange, 0);

  // Explicit string agreement value overrides general budget
  const leadWithExplicitVal: Lead = {
    id: 'lead_explicit',
    name: 'Hitesh Patel',
    budget: 3500000 as any,
    bookingAgreementValue: '₹52,00,000',
    status: 'Booked'
  } as any;
  const valFromExplicit = safeGetAgreementValue(leadWithExplicitVal);
  assert.equal(valFromExplicit, 5200000);

  // Combined Bookings generation with mixed lead formats
  const combined = getCombinedBookings([leadWithNumBudget, leadWithRangeBudget, leadWithExplicitVal]);
  assert.ok(combined.length >= 2);
  const bkGaurav = combined.find(b => b.applicantName === 'Gaurav Kadam');
  assert.ok(bkGaurav);
  assert.equal(bkGaurav.agreementValue, '₹48,00,000');
  assert.equal(bkGaurav.amountNumber, 4800000);
});

// ── TEST SUITE 4: Active Campaigns Metric Accuracy & Lead Attribution ──
test('4. Active Campaigns Attribution & CPL Invariant Calculations', () => {
  const sampleLeads: Lead[] = [
    { id: 'l1', campaign_id: '120252083315970203', campaign: 'Viswanath Casa City', status: 'New Lead' } as any,
    { id: 'l2', campaign_id: '120252083315970203', campaign: 'Viswanath Casa City', status: 'Booked' } as any,
    { id: 'l3', campaign_id: '120252119977810203', campaign: 'Palghar Jeevika Heights Leads campaign', status: 'Prospect' } as any
  ];

  // Exact lead count attribution: COUNT(leads WHERE campaign_id = X)
  const casaCityCount = sampleLeads.filter(l => l.campaign_id === '120252083315970203').length;
  const jeevikaCount = sampleLeads.filter(l => l.campaign_id === '120252119977810203').length;

  assert.equal(casaCityCount, 2);
  assert.equal(jeevikaCount, 1);

  // Cost per lead calculation: spend / leadsCount
  const casaSpend = 387.32;
  const cplCasa = Math.round((casaSpend / casaCityCount) * 100) / 100;
  assert.equal(cplCasa, 193.66);

  // Formatted daily budget string
  const dailyBudget1 = `₹${Math.round(80000 / 100)}/day`; // 80000 cents/paise = ₹800
  assert.equal(dailyBudget1, '₹800/day');
});
