import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildBookingSubmissionMetadata,
  buildBookingApprovalMetadata,
  resolveBookingSubmittedAt,
  resolveBookingApprovedAt,
  getBookingTimelineSummary,
  preservePermanentBookingTimestamps,
} from '../src/utils/bookingDatesUtils';
import { mergeLeadUpdates } from '../src/utils/leadUpdates';
import { Lead } from '../src/types';

test('Booking Submitted Date is automatically recorded when employee marks lead as Booking Done', () => {
  const submitTime = '2026-12-21T07:15:30.000Z';
  const existingLead: Partial<Lead> = {
    id: 'lead_101',
    name: 'Rohan Desai',
    assignedTo: 'Pooja Pandey',
    status: 'Visit done',
  };

  const submission = buildBookingSubmissionMetadata({
    existingLead,
    submittedBy: 'Pooja Pandey',
    nowIso: submitTime,
  });

  assert.equal(submission.bookingSubmittedAt, submitTime);
  assert.equal(submission.bookingApprovalRequestedAt, submitTime);
  assert.equal(submission.bookingApprovalRequestedBy, 'Pooja Pandey');
  assert.equal(submission.bookingApprovalStatus, 'Pending Approval');
  assert.equal(submission.bookingApprovedAt, undefined);

  const pendingLead = { ...existingLead, ...submission };
  assert.equal(resolveBookingSubmittedAt(pendingLead), submitTime);
  assert.equal(resolveBookingApprovedAt(pendingLead), undefined);
});

test('Booking Approved Date is recorded when Admin approves while preserving original Booking Submitted Date', () => {
  const submitTime = '2026-12-21T07:15:30.000Z';
  const approveTime = '2026-12-21T09:42:10.000Z';

  const submittedLead: Partial<Lead> = {
    id: 'lead_101',
    name: 'Rohan Desai',
    status: 'Booked',
    ...buildBookingSubmissionMetadata({
      existingLead: { id: 'lead_101', name: 'Rohan Desai' },
      submittedBy: 'Pooja Pandey',
      nowIso: submitTime,
    }),
  };

  const approvalPatch = buildBookingApprovalMetadata({
    existingLead: submittedLead,
    approvedBy: 'Sandeep Sharma',
    nowIso: approveTime,
  });

  const approvedLead: Partial<Lead> = {
    ...submittedLead,
    ...approvalPatch,
  };

  assert.equal(resolveBookingSubmittedAt(approvedLead), submitTime);
  assert.equal(resolveBookingApprovedAt(approvedLead), approveTime);
  assert.equal(approvedLead.bookingApprovalStatus, 'Approved');
  assert.equal(approvedLead.bookingApprovedBy, 'Sandeep Sharma');
});

test('Re-submitting a rejected lead refreshes Booking Submitted Date and clears stale Approved Date', () => {
  const oldApprove = '2026-12-10T10:00:00.000Z';
  const resubmitTime = '2026-12-21T10:30:00.000Z';

  const staleLead: Partial<Lead> = {
    id: 'lead_202',
    bookingApprovedAt: oldApprove,
    bookingApprovedBy: 'Sandeep Sharma',
    bookingApprovalStatus: 'Rejected',
  };

  const resubmission = buildBookingSubmissionMetadata({
    existingLead: staleLead,
    submittedBy: 'Shubham Pandey',
    nowIso: resubmitTime,
  });

  const nextLead = { ...staleLead, ...resubmission };
  assert.equal(resolveBookingSubmittedAt(nextLead), resubmitTime);
  assert.equal(resolveBookingApprovedAt(nextLead), undefined);
});

test('getBookingTimelineSummary detects Admin-side approval delays vs on-time employee submission', () => {
  const submittedAt = '2026-12-18T09:00:00.000Z';
  const delayedApprovedAt = '2026-12-20T12:30:00.000Z'; // 51h 30m later (>24h threshold)

  const delayedApproval = getBookingTimelineSummary({
    bookingSubmittedAt: submittedAt,
    bookingApprovedAt: delayedApprovedAt,
    bookingApprovalStatus: 'Approved',
  });
  assert.equal(delayedApproval.isDelayedAdminSide, true);
  assert.equal(delayedApproval.responsibility, 'Admin Delayed');
  assert.match(delayedApproval.turnaroundLabel, /Approved in 2d 3h.*Admin Delay/);

  const fastApprovedAt = '2026-12-18T11:15:00.000Z'; // 2h 15m later
  const fastApproval = getBookingTimelineSummary({
    bookingSubmittedAt: submittedAt,
    bookingApprovedAt: fastApprovedAt,
    bookingApprovalStatus: 'Approved',
  });
  assert.equal(fastApproval.isDelayedAdminSide, false);
  assert.equal(fastApproval.responsibility, 'Approved');
  assert.equal(fastApproval.turnaroundLabel, 'Approved in 2h 15m');

  const pendingNowMs = new Date('2026-12-20T09:00:00.000Z').getTime(); // 48h pending
  const pendingDelayed = getBookingTimelineSummary(
    {
      bookingSubmittedAt: submittedAt,
      bookingApprovalStatus: 'Pending Approval',
    },
    pendingNowMs
  );
  assert.equal(pendingDelayed.isDelayedAdminSide, true);
  assert.equal(pendingDelayed.responsibility, 'Admin Delayed');
  assert.match(pendingDelayed.turnaroundLabel, /Admin Pending 2d.*Delayed/);
});

test('Original submission and approval timestamps remain permanently preserved across subsequent edits and merges', () => {
  const originalSubmit = '2026-12-10T08:00:00.000Z';
  const originalApprove = '2026-12-11T14:30:00.000Z';
  const laterAttempt = '2026-12-21T13:00:00.000Z';

  const existing: Lead = {
    id: 'lead_perm_1',
    name: 'Neha Kulkarni',
    email: 'neha@example.com',
    phone: '+91 98200 11223',
    city: 'Palghar',
    source: 'Meta Ads',
    status: 'Booked',
    priority: 'High',
    assignedTo: 'Pooja Pandey',
    assignedStaffId: 'emp_pooja',
    createdDate: '2026-12-09',
    projectInterested: 'Decent Skyrise',
    budget: '4500000',
    propertyType: '2 BHK',
    notes: '',
    followUpHistory: [],
    visitHistory: [],
    bookingApprovalStatus: 'Approved',
    bookingSubmittedAt: originalSubmit,
    bookingApprovalRequestedAt: originalSubmit,
    bookedAt: originalSubmit,
    bookingApprovedAt: originalApprove,
    bookingApprovedBy: 'Sandeep Sharma',
  };

  // Calling buildBookingApprovalMetadata again at a later date must preserve both original timestamps
  const reapproved = {
    ...existing,
    ...buildBookingApprovalMetadata({
      existingLead: existing,
      approvedBy: 'Another Admin',
      nowIso: laterAttempt,
    }),
  };
  assert.equal(reapproved.bookingSubmittedAt, originalSubmit);
  assert.equal(reapproved.bookingApprovalRequestedAt, originalSubmit);
  assert.equal(reapproved.bookedAt, originalSubmit);
  assert.equal(reapproved.bookingApprovedAt, originalApprove);
  assert.equal(reapproved.bookingApprovedBy, 'Sandeep Sharma');

  // preservePermanentBookingTimestamps and mergeLeadUpdates must protect both timestamps against accidental overwrite
  const pollutedUpdate: Lead = {
    ...existing,
    bookingSubmittedAt: laterAttempt,
    bookingApprovalRequestedAt: laterAttempt,
    bookedAt: laterAttempt,
    bookingApprovedAt: laterAttempt,
    notes: 'Updated agreement clause',
  };

  const guarded = preservePermanentBookingTimestamps(existing, pollutedUpdate);
  assert.equal(guarded.bookingSubmittedAt, originalSubmit);
  assert.equal(guarded.bookingApprovalRequestedAt, originalSubmit);
  assert.equal(guarded.bookedAt, originalSubmit);
  assert.equal(guarded.bookingApprovedAt, originalApprove);
  assert.equal(guarded.notes, 'Updated agreement clause');

  const mergedList = mergeLeadUpdates([existing], [pollutedUpdate]);
  assert.equal(mergedList[0].bookingSubmittedAt, originalSubmit);
  assert.equal(mergedList[0].bookingApprovedAt, originalApprove);
  assert.equal(mergedList[0].notes, 'Updated agreement clause');
});
