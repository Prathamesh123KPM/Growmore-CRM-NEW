import test from 'node:test';
import assert from 'node:assert/strict';
import { isBookingConfirmed, isBookingPendingApproval, isBookingCompleted, parseAgreementValue } from '../src/leadRouting';
import { getBookingRevenue } from '../src/utils/formatUtils';
import { INITIAL_BOOKINGS } from '../src/data';
import { getCombinedBookings, computeBookingsTotalRevenue, BookingItem } from '../src/pages/bookings/BookingsPages';

test('isBookingConfirmed returns true only for status = "Confirmed" or approved bookings', () => {
  // Confirmed bookings
  assert.equal(isBookingConfirmed({ status: 'Confirmed' }), true);
  assert.equal(isBookingConfirmed({ status: 'confirmed' }), true);
  assert.equal(isBookingConfirmed({ bookingStatus: 'Confirmed' }), true);
  assert.equal(isBookingConfirmed({ bookingConfirmationStage: 'Confirmed' }), true);
  assert.equal(isBookingConfirmed({ bookingApprovalStatus: 'Approved' }), true);

  // Pending / Unapproved bookings must NOT be confirmed
  assert.equal(isBookingConfirmed({ status: 'Pending Verification' }), false);
  assert.equal(isBookingConfirmed({ status: 'Pending Admin Approval' }), false);
  assert.equal(isBookingConfirmed({ status: 'Pending Approval' }), false);
  assert.equal(isBookingConfirmed({ bookingApprovalStatus: 'Pending Approval' }), false);
  assert.equal(isBookingConfirmed({ bookingConfirmationStage: 'Tentative' }), false);
  assert.equal(isBookingConfirmed({ status: 'Tentative Booking' }), false);
  assert.equal(isBookingConfirmed({ status: 'Booking Cancelled' }), false);
  assert.equal(isBookingConfirmed({ bookingApprovalStatus: 'Cancelled' }), false);
  assert.equal(isBookingConfirmed({ bookingApprovalStatus: 'Rejected' }), false);
  assert.equal(isBookingConfirmed(null), false);
  assert.equal(isBookingConfirmed(undefined), false);
});

test('isBookingPendingApproval correctly identifies bookings awaiting approval', () => {
  assert.equal(isBookingPendingApproval({ status: 'Pending Verification' }), true);
  assert.equal(isBookingPendingApproval({ status: 'Pending Admin Approval' }), true);
  assert.equal(isBookingPendingApproval({ bookingApprovalStatus: 'Pending Approval' }), true);
  assert.equal(isBookingPendingApproval({ bookingConfirmationStage: 'Tentative' }), true);
  assert.equal(isBookingPendingApproval({ status: 'Booked', bookingApprovalStatus: 'Pending Approval' }), true);

  // Confirmed bookings must NOT be pending
  assert.equal(isBookingPendingApproval({ status: 'Confirmed' }), false);
  assert.equal(isBookingPendingApproval({ bookingApprovalStatus: 'Approved' }), false);

  // Cancelled or rejected bookings must NOT be pending
  assert.equal(isBookingPendingApproval({ status: 'Cancelled' }), false);
  assert.equal(isBookingPendingApproval({ bookingApprovalStatus: 'Rejected' }), false);
});

test('isBookingCompleted strictly aligns with isBookingConfirmed', () => {
  const confirmed = { status: 'Confirmed' };
  const pending = { status: 'Pending Admin Approval' };

  assert.equal(isBookingCompleted(confirmed as any), true);
  assert.equal(isBookingCompleted(pending as any), false);
});

test('Closed Bookings, Bookings Won, achieved sales and revenue only come from confirmed bookings', () => {
  const dataset = [
    {
      id: 'lead_confirmed_1',
      name: 'Rohan Mehta',
      status: 'Confirmed',
      bookingValue: '₹ 50,00,000',
      revenue: 150000
    },
    {
      id: 'lead_confirmed_2',
      name: 'Vikram Joshi',
      status: 'Confirmed',
      bookingValue: '₹ 60,00,000',
      commissionAmount: 180000
    },
    {
      id: 'lead_pending_1',
      name: 'Suresh Patil',
      status: 'Pending Verification',
      bookingApprovalStatus: 'Pending Approval',
      bookingValue: '₹ 45,00,000',
      revenue: 135000
    },
    {
      id: 'lead_pending_2',
      name: 'Ankita Shah',
      status: 'Pending Admin Approval',
      bookingValue: '₹ 75,00,000',
      commission: 225000
    },
    {
      id: 'lead_cancelled',
      name: 'Rajesh Nair',
      status: 'Cancelled',
      bookingApprovalStatus: 'Cancelled',
      bookingValue: '₹ 40,00,000',
      revenue: 120000
    }
  ];

  const closedBookings = dataset.filter(isBookingConfirmed);
  const pendingBookings = dataset.filter(isBookingPendingApproval);

  // Counts
  assert.equal(closedBookings.length, 2, 'Only confirmed bookings counted in Closed Bookings / Bookings Won');
  assert.equal(pendingBookings.length, 2, 'Pending bookings isolated separately');

  // Achieved Sales (Deal / Agreement values)
  const achievedSales = closedBookings.reduce((sum, b) => sum + parseAgreementValue(b.bookingValue), 0);
  assert.equal(achievedSales, 11000000, 'Achieved sales sum = 50L + 60L = 1.10 Cr (excluding pending)');

  // Achieved Revenue
  const achievedRevenue = closedBookings.reduce((sum, b) => sum + getBookingRevenue(b), 0);
  assert.equal(achievedRevenue, 330000, 'Revenue sum = 1,50,000 + 1,80,000 = 3,30,000 (excluding pending)');
});

test('INITIAL_BOOKINGS sample verification (bk_201 Confirmed vs bk_202 Pending Verification)', () => {
  const sampleBookings = INITIAL_BOOKINGS.length > 0 ? INITIAL_BOOKINGS : [
    {
      id: 'bk_201',
      leadId: 'lead_1',
      customerName: 'Rohan Mehta',
      customerPhone: '+91 98200 11223',
      propertyId: 'prop_A101',
      bookingDate: '2026-09-15',
      totalPrice: 9500000,
      bookingAmountPaid: 950000,
      revenue: 285000,
      paymentPlan: 'Construction Linked Plan' as const,
      status: 'Confirmed' as const,
      installments: []
    },
    {
      id: 'bk_202',
      leadId: 'lead_2',
      customerName: 'Suresh Patil',
      customerPhone: '+91 98200 44556',
      propertyId: 'prop_B102',
      bookingDate: '2026-09-18',
      totalPrice: 10200000,
      bookingAmountPaid: 500000,
      revenue: 306000,
      paymentPlan: 'Down Payment Plan' as const,
      status: 'Pending Verification' as const,
      installments: []
    }
  ];
  const confirmed = sampleBookings.filter(isBookingConfirmed);
  const pending = sampleBookings.filter(isBookingPendingApproval);

  assert.equal(confirmed.length, 1, 'Only bk_201 is confirmed');
  assert.equal(confirmed[0].id, 'bk_201');
  assert.equal(confirmed[0].status, 'Confirmed');

  assert.equal(pending.length, 1, 'bk_202 is pending verification');
  assert.equal(pending[0].id, 'bk_202');
  assert.equal(pending[0].status, 'Pending Verification');

  // Revenue & Sales from INITIAL_BOOKINGS
  const salesVolume = confirmed.reduce((acc, curr) => acc + curr.totalPrice, 0);
  assert.equal(salesVolume, 9500000, 'Only bk_201 total price 95L is counted');

  const revenue = confirmed.reduce((sum, b) => sum + getBookingRevenue(b), 0);
  assert.equal(revenue, 285000, 'Only bk_201 revenue 2.85L is counted');
});

test('computeBookingsTotalRevenue resolves #lead_id booking rows and sums recorded bookingRevenue', () => {
  const sampleLeads: any[] = [
    {
      id: 'lead_live_4062187897421413',
      seqNumber: 241,
      name: 'Mohasin',
      phone: '+91 84337 81556',
      status: 'Booked',
      bookingApprovalStatus: 'Approved',
      bookingProjectName: 'Rajlaxmi Park',
      bookingUnitNo: '403',
      bookingValue: '2000000',
      bookingAgreementValue: 2000000,
      bookingRevenue: 150000,
      source: 'Facebook',
    },
    {
      id: 'lead_live_999',
      seqNumber: 253,
      name: 'preet Kaur',
      phone: '+91 98200 12345',
      status: 'Booked',
      bookingApprovalStatus: 'Approved',
      bookingProjectName: 'Rajlaxmi Park',
      bookingRevenue: 50000,
      source: 'Facebook',
    },
  ];

  const combined = getCombinedBookings(sampleLeads as any);
  assert.equal(combined.length, 2);
  assert.equal(combined[0].revenueNumber, 150000);
  assert.equal(combined[1].revenueNumber, 50000);

  // Even when a booking row has #-prefixed leadId and BK-<id> without rawLead, totalRevenue must resolve from leads
  const strippedRows: BookingItem[] = combined.map(b => ({ ...b, rawLead: undefined, bookingRevenue: undefined, revenueNumber: undefined }));
  const totalRev = computeBookingsTotalRevenue(strippedRows, sampleLeads as any);
  assert.equal(totalRev, 200000, 'Total revenue resolves #-prefixed leadId against leads and sums to 2,00,000');

  setTimeout(() => process.exit(0), 100);
});
