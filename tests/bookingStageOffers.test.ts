import test from 'node:test';
import assert from 'node:assert/strict';
import {
  ALL_BOOKING_STAGE_OPTIONS,
  buildBookingStageFields,
  isBookingOfferStage,
  matchesBookingStageFilter,
  normalizeBookingStageOption,
  resolveLeadBookingStage,
} from '../src/utils/bookingStageUtils';
import { buildBookingApprovalMetadata } from '../src/utils/bookingDatesUtils';
import { filterBookingAnalysisRecords } from '../src/utils/bookingAnalysisUtils';

test('Booking Stage dropdown includes Growmore Offer and Developer Offer without modifying or removing existing options', () => {
  assert.ok(ALL_BOOKING_STAGE_OPTIONS.includes('Confirmed'));
  assert.ok(ALL_BOOKING_STAGE_OPTIONS.includes('Tentative Confirm'));
  assert.ok(ALL_BOOKING_STAGE_OPTIONS.includes('Token Paid'));
  assert.ok(ALL_BOOKING_STAGE_OPTIONS.includes('Growmore Offer'));
  assert.ok(ALL_BOOKING_STAGE_OPTIONS.includes('Developer Offer'));
  assert.equal(ALL_BOOKING_STAGE_OPTIONS.length, 5);
});

test('Selecting Growmore Offer or Developer Offer builds persistent DB fields and survives Admin approval', () => {
  const growmoreFields = buildBookingStageFields('Growmore Offer');
  assert.equal(growmoreFields.bookingStage, 'Growmore Offer');
  assert.equal(growmoreFields.bookingStatus, 'Growmore Offer');
  assert.equal(growmoreFields.bookingConfirmationStage, 'Growmore Offer');
  assert.equal(growmoreFields.bookingOfferCategory, 'Growmore Offer');

  const developerFields = buildBookingStageFields('Developer Offer');
  assert.equal(developerFields.bookingStage, 'Developer Offer');
  assert.equal(developerFields.bookingStatus, 'Developer Offer');
  assert.equal(developerFields.bookingConfirmationStage, 'Developer Offer');
  assert.equal(developerFields.bookingOfferCategory, 'Developer Offer');

  // Existing Confirmed & Tentative Confirm options remain untouched
  const tentativeFields = buildBookingStageFields('Tentative Confirm');
  assert.equal(tentativeFields.bookingConfirmationStage, 'Tentative');
  const confirmedFields = buildBookingStageFields('Confirmed');
  assert.equal(confirmedFields.bookingConfirmationStage, 'Confirmed');

  // Admin approval preserves the offer stage cleanly
  const leadWithOffer: any = {
    id: '#LD-950',
    name: 'Sonal Patkar',
    status: 'Booked',
    bookingApprovalStatus: 'Pending Approval',
    ...growmoreFields,
  };
  const approvalPatch = buildBookingApprovalMetadata({
    existingLead: leadWithOffer,
    approvedBy: 'Sandeep Sharma',
    nowIso: '2026-12-21T11:30:00.000Z',
  });
  const approvedLead = { ...leadWithOffer, ...approvalPatch };
  assert.equal(approvedLead.bookingApprovalStatus, 'Approved');
  assert.equal(resolveLeadBookingStage(approvedLead), 'Growmore Offer');
  assert.equal(isBookingOfferStage(resolveLeadBookingStage(approvedLead)), true);
});

test('Filters and Booking Analysis reports match Growmore Offer and Developer Offer accurately', () => {
  const records: any[] = [
    {
      id: 'L-1',
      name: 'Customer A',
      status: 'Booked',
      bookingApprovalStatus: 'Approved',
      assignedTo: 'Pooja Pandey',
      createdDate: '2026-12-21',
      ...buildBookingStageFields('Growmore Offer'),
    },
    {
      id: 'L-2',
      name: 'Customer B',
      status: 'Booked',
      bookingApprovalStatus: 'Approved',
      assignedTo: 'Arvind Sharma',
      createdDate: '2026-12-21',
      ...buildBookingStageFields('Developer Offer'),
    },
    {
      id: 'L-3',
      name: 'Customer C',
      status: 'Booked',
      bookingApprovalStatus: 'Approved',
      assignedTo: 'Shubham Pandey',
      createdDate: '2026-12-21',
      ...buildBookingStageFields('Confirmed'),
    },
  ];

  assert.equal(matchesBookingStageFilter(records[0], 'Growmore Offer'), true);
  assert.equal(matchesBookingStageFilter(records[1], 'Growmore Offer'), false);
  assert.equal(matchesBookingStageFilter(records[1], 'Developer Offer'), true);
  assert.equal(matchesBookingStageFilter(records[2], 'Confirmed'), true);

  const growmoreReport = filterBookingAnalysisRecords(records, [], {
    bookingStatusFilter: 'Growmore Offer',
    dateFilterOption: 'All Time',
  });
  assert.deepEqual(growmoreReport.map(r => r.lead.id), ['L-1']);

  const developerReport = filterBookingAnalysisRecords(records, [], {
    bookingStatusFilter: 'Developer Offer',
    dateFilterOption: 'All Time',
  });
  assert.deepEqual(developerReport.map(r => r.lead.id), ['L-2']);
  assert.equal(normalizeBookingStageOption('Developer Offer'), 'Developer Offer');
});
