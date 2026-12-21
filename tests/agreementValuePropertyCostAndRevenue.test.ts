import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeRevenueFromAgreementValue,
  extractAllInclusiveValueDisplay,
  formatOfficialAgreementValue,
  resolveOfficialAgreementValue,
} from '../src/utils/bookingAgreementUtils';
import {
  computeBookingAnalysisMetrics,
  extractBookingFinancialNumbers,
  filterBookingAnalysisRecords,
} from '../src/utils/bookingAnalysisUtils';
import {
  computeAccountantBookingReportSummary,
  computeAccountantDashboardStats,
  computeSelectedEmployeeAccountantOverview,
} from '../src/utils/accountantBookingUtils';
import { cleanupDuplicateOrphanBookings } from '../src/utils/bookingCleanupUtils';
import { getAchievedBookings, getBookingsWonMetric } from '../src/services/crmMetricsService';

test('Agreement Value is resolved as official Property Cost and never replaced by All-Inclusive Value', () => {
  const leadWithBoth: any = {
    id: 'ag_1',
    name: 'Siddharth Deshmukh',
    status: 'Booked',
    bookingApprovalStatus: 'Approved',
    bookingAgreementValue: '₹ 42,00,000',
    agreementValueSource: 'explicit_agreement_value',
    allInclusivePackage: '₹ 48,50,000 (incl. Stamp Duty & Registration)',
    allInclusiveValue: '4850000',
    basicPropertyCost: '₹ 40,00,000',
  };

  assert.equal(resolveOfficialAgreementValue(leadWithBoth), 4200000);
  assert.equal(formatOfficialAgreementValue(leadWithBoth), '₹42,00,000');
  assert.equal(
    extractAllInclusiveValueDisplay(leadWithBoth),
    '4850000'
  );

  // If record only has All-Inclusive Value and no Agreement Value / Basic Cost, All-Inclusive MUST NOT be treated as Agreement Value
  const onlyAllInclusive: any = {
    id: 'ag_only_allinc',
    name: 'All Inclusive Only',
    status: 'Booked',
    allInclusivePackage: '₹ 55,00,000',
  };
  assert.equal(resolveOfficialAgreementValue(onlyAllInclusive), 0);
  assert.equal(extractAllInclusiveValueDisplay(onlyAllInclusive), '₹ 55,00,000');
});

test('Historical booking records polluted by legacy All-Inclusive fallback are recovered accurately', () => {
  // Legacy booking created before fix where LeadsView copied bookingAllInclusive into bookingAgreementValue while basicPropertyCost had true base cost
  const legacyPollutedLead: any = {
    id: 'ag_legacy_1',
    name: 'Historical Buyer',
    status: 'Booked',
    bookingApprovalStatus: 'Approved',
    bookingAgreementValue: '₹ 51,00,000',
    bookingValue: '₹ 51,00,000',
    basicPropertyCost: '₹ 44,00,000',
    allInclusivePackage: '₹ 51,00,000',
  };

  assert.equal(resolveOfficialAgreementValue(legacyPollutedLead), 4400000);
  assert.equal(extractAllInclusiveValueDisplay(legacyPollutedLead), '₹ 51,00,000');

  // Legacy booking with explicit bookingAgreementValue distinct from All-Inclusive uses bookingAgreementValue
  const legacyCleanLead: any = {
    id: 'ag_legacy_2',
    name: 'Historical Clean Buyer',
    status: 'Booked',
    bookingApprovalStatus: 'Approved',
    bookingAgreementValue: '₹ 46,00,000',
    basicPropertyCost: '₹ 44,00,000',
    allInclusivePackage: '₹ 52,00,000',
  };
  assert.equal(resolveOfficialAgreementValue(legacyCleanLead), 4600000);
});

test('computeRevenueFromAgreementValue bases brokerage/revenue on Agreement Value only, never All-Inclusive Value', () => {
  const lead: any = {
    bookingAgreementValue: '4000000',
    agreementValueSource: 'explicit_agreement_value',
    allInclusivePackage: '4700000',
  };

  // 2% of 40,00,000 Agreement Value = 80,000 (NOT 2% of 47,00,000 = 94,000)
  assert.equal(computeRevenueFromAgreementValue(lead, '2'), 80000);
});

test('Dashboards, Accountant summaries, Booking Analysis, and Cleanup never mix All-Inclusive Value into totals', () => {
  const staffList: any[] = [
    { id: 'emp_pooja', name: 'Pooja Pandey', role: 'Sales Executive', location: 'Boisar', status: 'Active' },
  ];
  const bookings: any[] = [
    {
      id: 'b_rev_1',
      name: 'Buyer One',
      status: 'Booked',
      bookingApprovalStatus: 'Approved',
      bookingAgreementValue: '4000000',
      agreementValueSource: 'explicit_agreement_value',
      allInclusivePackage: '4650000',
      bookingRevenue: 80000,
      bookingTokenAmount: '100000',
      assignedTo: 'Pooja Pandey',
      assignedStaffId: 'emp_pooja',
      branch: 'Boisar',
      bookedAt: '2026-12-20T10:00:00.000Z',
    },
    {
      id: 'b_rev_2_legacy',
      name: 'Buyer Two',
      status: 'Booked',
      bookingApprovalStatus: 'Approved',
      bookingAgreementValue: '3500000',
      basicPropertyCost: '3000000',
      allInclusivePackage: '3500000',
      bookingRevenue: 60000,
      bookingTokenAmount: '50000',
      assignedTo: 'Pooja Pandey',
      assignedStaffId: 'emp_pooja',
      branch: 'Boisar',
      bookedAt: '2026-12-20T11:00:00.000Z',
    },
  ];

  // Expected official Agreement Value total = 40,00,000 + 30,00,000 = 70,00,000 (NOT 46.5L + 35L = 81.5L)
  const fin1 = extractBookingFinancialNumbers(bookings[0]);
  const fin2 = extractBookingFinancialNumbers(bookings[1]);
  assert.equal(fin1.agreementValue, 4000000);
  assert.equal(fin2.agreementValue, 3000000);

  const entries = filterBookingAnalysisRecords(bookings, staffList, { dateFilterOption: 'All' });
  const analysis = computeBookingAnalysisMetrics(entries);
  assert.equal(analysis.totalAgreementValue, 7000000);
  assert.equal(analysis.totalRevenue, 140000);

  const accSummary = computeAccountantBookingReportSummary(bookings, staffList);
  assert.equal(accSummary.totalAgreementValue, 7000000);

  const accStats = computeAccountantDashboardStats(bookings);
  assert.equal(accStats.totalAgreementValue, 7000000);

  const empOverview = computeSelectedEmployeeAccountantOverview({
    bookings,
    employeeSelection: 'Pooja Pandey',
    staffList,
    targetConfig: { salesTarget: 10000000 },
  });
  assert.equal(empOverview?.totalAgreementValue, 7000000);
  assert.equal(empOverview?.achievementPercentage, 70);

  const won = getBookingsWonMetric(bookings, { timeWindow: 'all' });
  assert.equal(won.salesValue, 7000000);

  const achieved = getAchievedBookings(bookings);
  assert.equal(achieved.achievedSales, 7000000);

  // Cleanup utility must also fix polluted booking rows without using All-Inclusive Value
  const cleanup = cleanupDuplicateOrphanBookings(
    [
      {
        ...bookings[0],
        bookingAgreementValue: undefined,
        bookingValue: undefined,
        basicPropertyCost: undefined,
        allInclusivePackage: '4650000',
      },
    ],
    [
      {
        id: 'BK-b_rev_1',
        leadId: '#b_rev_1',
        bookingName: 'Buyer One',
        applicantName: 'Buyer One',
        projectUnit: 'Project - 101',
        stage: 'Confirmed',
        source: 'Direct',
        bookedBySales: 'Pooja Pandey',
        bookedOn: '20 Dec 2026',
        agreementValue: '25 L',
      },
    ]
  );
  assert.equal(cleanup.cleanedBookings[0].amountNumber, 0);
  assert.equal(cleanup.cleanedBookings[0].agreementValue, '—');
});
