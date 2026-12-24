import test from 'node:test';
import assert from 'node:assert/strict';
import { isBookingPendingApproval, isBookingConfirmed } from '../src/leadRouting';
import { isLeadBookingPending, isLeadBookingConfirmed } from '../src/services/crmMetricsService';
import { buildBookingApprovalMetadata, buildBookingSubmissionMetadata } from '../src/utils/bookingDatesUtils';
import { applyCloudLeadChanges, preserveBookingApprovalProgression } from '../src/services/cloudLeadState';
import { Lead } from '../src/types';

function makeBookingLead(overrides: Partial<Lead> & Record<string, any> = {}): Lead {
  return {
    id: overrides.id || 'lead_booking_1',
    name: overrides.name || 'Aarav Kulkarni',
    phone: '+91 98200 12345',
    email: 'aarav@example.com',
    projectInterested: 'Growmore Park',
    city: 'Palghar',
    source: 'Meta',
    stage: 'Booking Done',
    status: 'Booked',
    assignedTo: 'Shubham Pandey',
    assignedStaffId: 'emp_5',
    createdDate: '2026-12-20T10:00:00.000Z',
    bookingCustomerName: 'Aarav Kulkarni',
    bookingAgreementValue: '4500000',
    ...overrides,
  } as Lead;
}

test('Accepted/approved booking immediately clears pending booking notification predicates', () => {
  const submittedMeta = buildBookingSubmissionMetadata({
    submittedBy: 'Shubham Pandey',
    nowIso: '2026-12-23T09:00:00.000Z',
  });
  const pendingBooking = makeBookingLead({
    ...submittedMeta,
    bookingConfirmationStage: 'Tentative',
  });

  // Pending before admin approval
  assert.equal(isBookingPendingApproval(pendingBooking), true);
  assert.equal(isLeadBookingPending(pendingBooking), true);
  assert.equal(isBookingConfirmed(pendingBooking), false);

  // Admin accepts / approves the booking
  const approvedMeta = buildBookingApprovalMetadata({
    existingLead: pendingBooking,
    approvedBy: 'Sandeep Sharma',
    nowIso: '2026-12-24T05:00:00.000Z',
  });
  const approvedBooking: Lead = {
    ...pendingBooking,
    status: 'Booked',
    stage: 'Booked' as any,
    ...approvedMeta,
  };

  assert.equal(approvedBooking.bookingApprovalStatus, 'Approved');
  assert.equal(isBookingPendingApproval(approvedBooking), false);
  assert.equal(isLeadBookingPending(approvedBooking), false);
  assert.equal(isBookingConfirmed(approvedBooking), true);
  assert.equal(isLeadBookingConfirmed(approvedBooking), true);
});

test('Merged, cancelled, or already-timestamped bookings never remain in pending notifications', () => {
  const approvedWithStaleField = makeBookingLead({
    bookingApprovalStatus: 'Pending Approval',
    bookingApprovedAt: '2026-12-24T05:00:00.000Z',
    bookingApprovedBy: 'Sandeep Sharma',
  });
  assert.equal(isBookingPendingApproval(approvedWithStaleField), false);
  assert.equal(isLeadBookingPending(approvedWithStaleField), false);

  const cancelledWithStaleApproval = makeBookingLead({
    status: 'Booking Cancelled' as any,
    bookingApprovalStatus: 'Pending Approval',
    cancelledAt: '2026-12-24T06:00:00.000Z',
  });
  assert.equal(isBookingPendingApproval(cancelledWithStaleApproval), false);
  assert.equal(isLeadBookingPending(cancelledWithStaleApproval), false);

  const mergedLead = makeBookingLead({
    bookingApprovalStatus: 'Pending Approval',
    _mergedIntoLeadId: 'lead_primary',
  });
  assert.equal(isBookingPendingApproval(mergedLead), false);
  assert.equal(isLeadBookingPending(mergedLead), false);
});

test('applyCloudLeadChanges and preserveBookingApprovalProgression never regress an approved booking back to Pending Approval', () => {
  const approvedLead = makeBookingLead({
    id: 'bk_sync_1',
    bookingApprovalStatus: 'Approved',
    bookingConfirmationStage: 'Confirmed',
    bookingSubmittedAt: '2026-12-23T09:00:00.000Z',
    bookingApprovedAt: '2026-12-24T05:30:00.000Z',
    bookingApprovedBy: 'Sandeep Sharma',
  });

  const staleCloudPendingLead = makeBookingLead({
    id: 'bk_sync_1',
    bookingApprovalStatus: 'Pending Approval',
    bookingConfirmationStage: 'Tentative',
    bookingSubmittedAt: '2026-12-23T09:00:00.000Z',
  });

  const preserved = preserveBookingApprovalProgression(approvedLead, staleCloudPendingLead);
  assert.equal(preserved.bookingApprovalStatus, 'Approved');
  assert.equal(preserved.bookingApprovedAt, '2026-12-24T05:30:00.000Z');
  assert.equal(isBookingPendingApproval(preserved), false);

  const mergedList = applyCloudLeadChanges(
    [approvedLead],
    [{ type: 'modified', id: 'bk_sync_1', lead: staleCloudPendingLead }]
  );
  assert.equal(mergedList.length, 1);
  assert.equal(mergedList[0].bookingApprovalStatus, 'Approved');
  assert.equal(isBookingPendingApproval(mergedList[0]), false);
});
