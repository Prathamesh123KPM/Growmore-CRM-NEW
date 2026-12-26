import test from 'node:test';
import assert from 'node:assert/strict';
import { Lead } from '../src/types';
import {
  isBookedLead,
  isBookingConfirmed,
  isBookingPendingApproval,
  process15MinuteUnassignedLeads,
  processSequentialLeadEscalations,
} from '../src/leadRouting';
import {
  applyCloudLeadChanges,
  preserveBookingApprovalProgression,
} from '../src/services/cloudLeadState';
import {
  applyCleanSlateBaseline,
  isExcludedPreCutoffLead,
} from '../src/services/cloudLeadStore';
import {
  buildAcceptedBookingLedgerEntry,
  isAcceptedBookingLead,
  mergeAcceptedBookingsLedger,
  rehydrateAcceptedBookingsIntoLeads,
} from '../src/utils/acceptedBookingsLedger';

function makeLead(overrides: Partial<Lead> = {}): Lead {
  return {
    id: 'lead_test_30m',
    displayId: 'LD-901',
    name: 'Kiran Deshmukh',
    phone: '+91 9820011223',
    email: 'kiran@example.com',
    status: 'Site Visit',
    stage: 'Site Visit',
    priority: 'High',
    budget: '4500000',
    projectInterested: 'Super Home Virar',
    branch: 'Virar',
    assignedStaffId: 'emp_11',
    assignedTo: 'Sonal Rana',
    createdAt: '2026-10-15T10:00:00.000Z', // Pre-clean-slate cutoff lead!
    updatedAt: '2026-12-26T10:00:00.000Z',
    ...overrides,
  } as Lead;
}

test('complete booking flow: create booking, accept it, survive 30-minute SLA/cloud sync cycles, stale overwrites, and visibility checks', () => {
  const t0 = Date.parse('2026-12-26T10:00:00.000Z');
  const originalLead = makeLead();

  // 1. Create booking (Pending Approval)
  const pendingBooking: Lead = {
    ...originalLead,
    status: 'Booked',
    stage: 'Booked',
    bookingCustomerName: 'Kiran Deshmukh',
    bookingCustomerPhone: '+91 9820011223',
    bookingProjectName: 'Super Home Virar',
    bookingUnitNo: 'A-502',
    unitNumber: 'A-502',
    bookingAgreementValue: '₹ 45,00,000',
    agreementValue: '₹ 45,00,000',
    bookingValue: '₹ 45,00,000',
    carpetAreaSqft: '650 sq.ft.',
    otherCharges: 'Parking + Society',
    bookingTokenAmount: '₹1,00,000',
    tokenAmount: 100000,
    bookingApprovalStatus: 'Pending Approval',
    bookingConfirmationStage: 'Pending Approval',
    bookingSubmittedAt: new Date(t0).toISOString(),
    bookingApprovalRequestedAt: new Date(t0).toISOString(),
    bookedAt: new Date(t0).toISOString(),
    bookingApprovalRequestedBy: 'Sonal Rana',
    updatedAt: new Date(t0).toISOString(),
  } as Lead;

  assert.equal(isBookingPendingApproval(pendingBooking), true);
  assert.equal(isBookedLead(pendingBooking), true);
  assert.equal(
    isBookingPendingApproval({ ...pendingBooking, bookingConfirmationStage: 'Confirmed' }),
    true
  );

  // 2. Accept booking by Admin (+1 min)
  const tAccept = t0 + 60 * 1000;
  const acceptedBooking: Lead = {
    ...pendingBooking,
    status: 'Booked',
    stage: 'Booked',
    bookingApprovalStatus: 'Approved',
    bookingConfirmationStage: 'Confirmed',
    bookingStatus: 'Conducted',
    bookingApprovedAt: new Date(tAccept).toISOString(),
    bookingApprovedBy: 'Sandeep Sharma',
    updatedAt: new Date(tAccept).toISOString(),
  } as Lead;

  assert.equal(isAcceptedBookingLead(acceptedBooking), true);
  assert.equal(isBookingConfirmed(acceptedBooking), true);
  assert.equal(isBookedLead(acceptedBooking), true);
  assert.equal(isBookingPendingApproval(acceptedBooking), false);

  // Permanently record in Accepted Bookings Ledger
  const ledgerEntry = buildAcceptedBookingLedgerEntry(acceptedBooking, new Date(tAccept).toISOString())!;
  assert.ok(ledgerEntry);
  let ledger = mergeAcceptedBookingsLedger({}, [ledgerEntry]);

  // 3. Simulate +15m and +30m SLA cycles, stale non-booking Supabase recovery overwrite (missing _cleanSlateVersion), and pre-cutoff filters
  const t30Min = tAccept + 30 * 60 * 1000;

  // Stale cloud row returned after 15-min Supabase quota TTL expires (has old unbooked lead & lacks _cleanSlateVersion)
  const staleSupabaseRow: Lead = {
    ...originalLead,
    status: 'Site Visit',
    stage: 'Site Visit',
    bookingApprovalStatus: undefined,
    bookingApprovedAt: undefined,
    bookingSubmittedAt: undefined,
    bookedAt: undefined,
    updatedAt: new Date(tAccept - 5 * 60 * 1000).toISOString(),
  };

  // Even without _cleanSlateVersion on an accepted booking created from a pre-cutoff lead, it must NOT be excluded or stripped!
  assert.equal(isExcludedPreCutoffLead(acceptedBooking), false);
  const cleanSlated = applyCleanSlateBaseline(acceptedBooking);
  assert.equal(cleanSlated.bookingApprovalStatus, 'Approved');
  assert.equal(isBookedLead(cleanSlated), true);

  // Stale cloud snapshot during delta/initial sync must not regress accepted booking
  const afterDelta = applyCloudLeadChanges(
    [acceptedBooking],
    [{ type: 'modified', id: acceptedBooking.id, lead: staleSupabaseRow }],
    false
  );
  assert.equal(afterDelta[0].bookingApprovalStatus, 'Approved');
  assert.equal(isBookingConfirmed(afterDelta[0]), true);

  const afterInitialOverwrite = applyCloudLeadChanges(
    [acceptedBooking],
    [{ type: 'modified', id: acceptedBooking.id, lead: staleSupabaseRow }],
    true
  );
  assert.equal(afterInitialOverwrite[0].bookingApprovalStatus, 'Approved');

  // Worst-case: full list returned at t+30m from remote DB completely omitted booking fields or dropped lead altogether
  const { leads: rehydratedFromDrop, restoredCount } = rehydrateAcceptedBookingsIntoLeads(
    [staleSupabaseRow],
    ledger
  );
  assert.equal(restoredCount, 1);
  assert.equal(rehydratedFromDrop.length, 1);
  assert.equal(rehydratedFromDrop[0].bookingApprovalStatus, 'Approved');
  assert.equal(rehydratedFromDrop[0].bookingApprovedBy, 'Sandeep Sharma');
  assert.equal(isBookedLead(rehydratedFromDrop[0]), true);
  assert.equal(isBookingConfirmed(rehydratedFromDrop[0]), true);

  // 4. Simulate 15m/30m SLA unassigned & sequential escalation jobs running on the accepted booking
  const sla15 = process15MinuteUnassignedLeads(rehydratedFromDrop, [], t30Min);
  const esc30 = processSequentialLeadEscalations(sla15.updatedLeads);
  assert.equal(esc30.updatedLeads[0].bookingApprovalStatus, 'Approved');
  assert.equal(esc30.updatedLeads[0].assignedTo, 'Sonal Rana');

  // 5. Even if lead status is explicitly 'Confirmed' or a custom stage, Approved booking stays visible in isBookedLead & BookingDetailsView
  const customStageApproved: Lead = {
    ...rehydratedFromDrop[0],
    status: 'Confirmed' as any,
    stage: 'Growmore Offer' as any,
  };
  assert.equal(isBookedLead(customStageApproved), true);
  assert.equal(isBookingConfirmed(customStageApproved), true);

  // 6. Only explicit later Cancellation removes from active accepted ledger
  const cancelledLater: Lead = {
    ...acceptedBooking,
    status: 'Booking Cancelled' as any,
    bookingApprovalStatus: 'Cancelled',
    cancelledAt: new Date(t30Min + 60 * 1000).toISOString(),
    updatedAt: new Date(t30Min + 60 * 1000).toISOString(),
  };
  ledger = mergeAcceptedBookingsLedger(ledger, [], [cancelledLater]);
  assert.equal(Object.keys(ledger).length, 0);
  const finalPreserve = preserveBookingApprovalProgression(acceptedBooking, staleSupabaseRow);
  assert.equal(finalPreserve.bookingApprovalStatus, 'Approved');
});
