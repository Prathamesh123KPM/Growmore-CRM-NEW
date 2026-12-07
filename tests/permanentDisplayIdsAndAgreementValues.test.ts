import test from 'node:test';
import assert from 'node:assert/strict';
import {
  formatLeadId,
  formatBookingId,
  formatINR,
  parseRupees,
  extractAgreementValue
} from '../src/utils/formatUtils';
import {
  getOrAssignLeadDisplayId,
  getOrAssignBookingDisplayId,
  ensureLeadDisplayIds,
  ensureBookingDisplayIds
} from '../src/services/displayIdService';
import { parseAgreementValue } from '../src/leadRouting';
import { getCombinedBookings } from '../src/pages/bookings/BookingsPages';
import { Lead } from '../src/types';

test('1. Permanent Sequential Lead Display IDs: Assigned once and stable everywhere', () => {
  const mockLeads = [
    {
      id: 'lead_live_1001',
      name: 'QA TEST Lead',
      email: 'qa@example.com',
      phone: '+919876543210',
      city: 'Mumbai',
      source: 'Facebook Ads',
      projectInterested: 'Decent Skyrise',
      propertyType: '2 BHK',
      budget: '₹45 L',
      assignedStaffId: 'staff_1',
      status: 'Prospect' as const,
      priority: 'High' as const,
      createdDate: '2026-10-22'
    },
    {
      id: 'lead_live_1002',
      name: 'Second Lead',
      email: 'lead2@example.com',
      phone: '+919876543211',
      city: 'Thane',
      source: 'Google Ads',
      projectInterested: 'Mahadev Complex',
      propertyType: '1 BHK',
      budget: '₹35 L',
      assignedStaffId: 'staff_2',
      status: 'Hot' as const,
      priority: 'High' as const,
      createdDate: '2026-10-23'
    }
  ] as any as Lead[];

  // Assign permanent IDs
  const initialized = ensureLeadDisplayIds(mockLeads);
  const qaLead = initialized[0];
  const permanentId = qaLead.displayId;

  assert.ok(permanentId && (permanentId.startsWith('L-') || /^\d+$/.test(permanentId)), 'Lead must have permanent sequential displayId');
  assert.equal(formatLeadId(qaLead), permanentId, 'formatLeadId returns permanent displayId');

  // Verify ID never changes across different smart lists or row positions
  // Even if smart list A has index 1019 and smart list B has index 1001
  const idInSmartListA = formatLeadId(qaLead, 1020);
  const idInSmartListB = formatLeadId(qaLead, 1002);
  const idInDifferentList = formatLeadId(qaLead, 1);

  assert.equal(idInSmartListA, permanentId, 'ID in Smart List A must equal permanent ID');
  assert.equal(idInSmartListB, permanentId, 'ID in Smart List B must equal permanent ID');
  assert.equal(idInDifferentList, permanentId, 'ID must never fluctuate based on list position');

  // ID lookup by string ID also returns the exact same permanent ID
  const idByString = formatLeadId(qaLead.id);
  assert.equal(idByString, permanentId, 'String lookup must return the same permanent display ID');
});

test('2. Permanent Sequential Booking Display IDs: Stable across all pages and lists', () => {
  const booking1 = {
    id: 'bk_live_001',
    leadId: 'lead_1001',
    applicantName: 'Rohan Mehta',
    projectName: 'Decent Skyrise',
    bookingName: 'Decent Skyrise 201',
    projectUnit: 'Decent Skyrise - Flat 201',
    stage: 'Confirmed',
    source: 'Facebook Ads',
    bookedBySales: 'Sandeep Sharma',
    bookedOn: '2026-10-20'
  };

  const booking2 = {
    id: 'bk_live_179',
    leadId: 'lead_1179',
    applicantName: 'Anita Roy',
    projectName: 'Mahadev Complex',
    bookingName: 'Mahadev Complex 304',
    projectUnit: 'Mahadev Complex - Flat 304',
    stage: 'Confirmed',
    source: 'Facebook Ads',
    bookedBySales: 'Nilesh Bhagat',
    bookedOn: '2026-10-22'
  };

  const initialized = ensureBookingDisplayIds([booking1, booking2]);
  const b1Id = (initialized[0] as any).displayId;
  const b2Id = (initialized[1] as any).displayId;

  assert.ok(b1Id && b1Id.startsWith('BK-'), 'Booking 1 must have BK-xxxx ID');
  assert.ok(b2Id && b2Id.startsWith('BK-'), 'Booking 2 must have BK-xxxx ID');

  // Test across pages: Approvals (index 1), All Bookings (index 179), or PostSales (index 3198)
  const idInApprovals = formatBookingId(booking1, 1);
  const idInAllBookings = formatBookingId(booking1, 179);
  const idInPostSales = formatBookingId(booking1, 3198);

  assert.equal(idInApprovals, b1Id, 'Booking ID in Approvals must match permanent ID');
  assert.equal(idInAllBookings, b1Id, 'Booking ID in All Bookings must match permanent ID');
  assert.equal(idInPostSales, b1Id, 'Booking ID in PostSales must match permanent ID');
});

test('3. Agreement Value Object Safety: Unpacks object shapes and rejects [object Object]', () => {
  // Test object shapes in formatINR
  assert.equal(formatINR({ amount: 4500000 }), '₹45,00,000');
  assert.equal(formatINR({ value: 3500000 }), '₹35,00,000');
  assert.equal(formatINR({ agreementValue: 5000000 }), '₹50,00,000');
  assert.equal(formatINR({ dealValue: 2800000 }), '₹28,00,000');

  // Test parseRupees with object shapes
  assert.equal(parseRupees({ amount: 4500000 }), 4500000);
  assert.equal(parseRupees({ value: 3500000 }), 3500000);

  // Test parseAgreementValue with object shapes
  assert.equal(parseAgreementValue({ amount: 4500000 }), 4500000);
  assert.equal(parseAgreementValue({ value: 3500000 }), 3500000);

  // Test corrupted [object Object] strings return 0 without throwing or printing corrupt string
  assert.equal(parseRupees('[object Object]'), 0);
  assert.equal(parseRupees('Rs [object Object]'), 0);
  assert.equal(parseAgreementValue('[object Object]'), 0);
  assert.equal(parseAgreementValue('Rs [object Object]'), 0);
  assert.equal(extractAgreementValue('[object Object]'), 0);
});

test('4. Booking Queries & Status Reconciliation: Approvals and All Unit Bookings agree on counts', () => {
  // 179 total leads: 2 pending approval, 177 confirmed active deals
  const testLeads: any[] = [];

  // 2 Pending
  for (let i = 1; i <= 2; i++) {
    testLeads.push({
      id: `lead_pending_${i}`,
      name: `Pending Customer ${i}`,
      email: `pending${i}@test.com`,
      phone: `+91982000000${i}`,
      city: 'Mumbai',
      source: 'Facebook Ads',
      projectInterested: 'Decent Skyrise',
      propertyType: '2 BHK',
      budget: '₹45 L',
      assignedStaffId: 'staff_1',
      status: 'Booked',
      bookingApprovalStatus: 'Pending Approval',
      bookingValue: '₹45,00,000',
      bookingAgreementValue: { amount: 4500000 },
      bookingCustomerName: `Pending Customer ${i}`,
      priority: 'High',
      createdDate: '2026-10-22'
    });
  }

  // 177 Confirmed
  for (let i = 1; i <= 177; i++) {
    testLeads.push({
      id: `lead_confirmed_${i}`,
      name: `Confirmed Customer ${i}`,
      email: `confirmed${i}@test.com`,
      phone: `+91983000000${i}`,
      city: 'Thane',
      source: 'Facebook Ads',
      projectInterested: 'Mahadev Complex',
      propertyType: '1 BHK',
      budget: '₹35 L',
      assignedStaffId: 'staff_2',
      status: i <= 2 ? 'Booked' : (i % 2 === 0 ? 'Deal Closed' : 'Won'),
      bookingApprovalStatus: i <= 2 ? 'Approved' : undefined,
      bookingValue: '₹35,00,000',
      bookingAgreementValue: { amount: 3500000 },
      bookingCustomerName: `Confirmed Customer ${i}`,
      priority: 'High',
      createdDate: '2026-10-20'
    });
  }

  assert.equal(testLeads.length, 179, 'Total test leads must be 179');

  // Verify getCombinedBookings produces 179 bookings
  const bookings = getCombinedBookings(testLeads);
  assert.equal(bookings.length, 179, 'All Unit Bookings must show all 179 bookings');

  const pendingBookings = bookings.filter(b => (b.stage || '').includes('Pending'));
  const confirmedBookings = bookings.filter(b => b.stage === 'Confirmed');

  assert.equal(pendingBookings.length, 2, 'Pending bookings count must be exactly 2');
  assert.equal(confirmedBookings.length, 177, 'Confirmed bookings count must be exactly 177');

  // Verify none of the bookings have agreementValue as "[object Object]"
  for (const b of bookings) {
    assert.ok(!b.agreementValue?.includes('[object'), `Booking ${b.id} must not have [object Object] agreementValue`);
    assert.ok(b.agreementValue?.startsWith('₹'), `Booking ${b.id} agreementValue must be formatted INR`);
    assert.ok(formatBookingId(b).startsWith('BK-'), `Booking ${b.id} must format to permanent BK-xxxx display ID`);
    assert.ok(formatLeadId(b.rawLead || b.leadId), `Booking leadId must format to permanent sequential display ID`);
  }
});
