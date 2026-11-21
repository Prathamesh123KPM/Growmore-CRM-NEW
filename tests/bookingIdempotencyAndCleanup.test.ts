import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  normalizeLeadId,
  normalizeUnit,
  generateBookingIdempotencyKey,
  checkAndStoreIdempotencyKey,
  isBookingUnique,
  cleanupDuplicateOrphanBookings,
  BookingRecord
} from '../src/utils/bookingCleanupUtils';
import { getCombinedBookings } from '../src/pages/bookings/BookingsPages';
import { Lead } from '../src/types';

// Mock in-memory storage for idempotency testing
function createMockStorage() {
  const store = new Map<string, string>();
  return {
    getItem: (key: string) => store.get(key) || null,
    setItem: (key: string, value: string) => store.set(key, value),
    removeItem: (key: string) => store.delete(key),
    clear: () => store.clear(),
    key: (index: number) => Array.from(store.keys())[index] || null,
    length: store.size
  } as unknown as Storage;
}

test('1. Idempotency Key: generates UUID and prevents duplicate submissions', () => {
  const key1 = generateBookingIdempotencyKey();
  const key2 = generateBookingIdempotencyKey();
  assert.ok(key1 && key1.length > 8, 'Key 1 should be a non-empty unique string');
  assert.notEqual(key1, key2, 'Two generated idempotency keys should be distinct');

  const mockStorage = createMockStorage();

  // First submit: fresh key
  const isDuplicate1 = checkAndStoreIdempotencyKey(key1, mockStorage);
  assert.equal(isDuplicate1, false, 'First submission with key1 should be treated as fresh');

  // Second submit: duplicate key (simulating double click or dual form submit)
  const isDuplicate2 = checkAndStoreIdempotencyKey(key1, mockStorage);
  assert.equal(isDuplicate2, true, 'Second submission with same key1 should be recognized as duplicate');

  // Different key should still be allowed
  const isDuplicate3 = checkAndStoreIdempotencyKey(key2, mockStorage);
  assert.equal(isDuplicate3, false, 'Submission with key2 should be fresh');
});

test('2. Unique Constraint on (lead_id, unit) for active bookings', () => {
  const existingBookings: BookingRecord[] = [
    {
      id: 'BK-lead_1001',
      leadId: '#lead_1001',
      unitNumber: '402',
      bookingName: 'Decent Skyrise Unit 402',
      applicantName: 'Vikram Malhotra',
      projectUnit: 'Decent Skyrise - Unit 402',
      stage: 'Confirmed',
      source: 'Facebook Ads',
      bookedBySales: 'Sandeep Sharma',
      bookedOn: '2026-10-14',
      agreementValue: '₹42,00,000',
      amountNumber: 4200000
    },
    {
      id: 'BK-lead_1002',
      leadId: '#lead_1002',
      unitNumber: '501',
      bookingName: 'Fia Aangan Unit 501',
      applicantName: 'Sanjay Gupta',
      projectUnit: 'Fia Aangan - Unit 501',
      stage: 'Cancelled', // Cancelled booking!
      source: 'Direct',
      bookedBySales: 'Nilesh Bhagat',
      bookedOn: '2026-10-10',
      agreementValue: '₹35,00,000',
      amountNumber: 3500000
    }
  ];

  // Attempting to book the SAME unit for the SAME lead when active:
  const isAllowedDuplicate = isBookingUnique('lead_1001', '402', existingBookings);
  assert.equal(isAllowedDuplicate, false, 'Should block duplicate active booking for lead_1001 on unit 402');

  // Booking a DIFFERENT unit for the same lead:
  const isAllowedDiffUnit = isBookingUnique('lead_1001', '603', existingBookings);
  assert.equal(isAllowedDiffUnit, true, 'Should allow booking a different unit for the same lead');

  // Booking the unit that was previously CANCELLED:
  const isAllowedCancelled = isBookingUnique('lead_1002', '501', existingBookings);
  assert.equal(isAllowedCancelled, true, 'Should allow re-booking a unit whose prior booking was cancelled');

  // Normalization checks: "Flat # 402", "  402  "
  const isNormalizedBlocked = isBookingUnique('# lead_1001', 'Flat # 402', existingBookings);
  assert.equal(isNormalizedBlocked, false, 'Normalized lead and unit strings should still trigger unique constraint');
});

test('3. Real lead_id linkage & exact entered amount preservation (no 25 L hardcode)', () => {
  const realLeadId = 'lead_live_meta_9876543210';
  const norm = normalizeLeadId(realLeadId);
  assert.equal(norm, 'meta_9876543210', 'Normalized ID preserves unique suffix without lossy slicing');

  // Verify that an exact custom amount like ₹47,85,000 is saved and not overridden with "₹25.0 Lakh"
  const enteredAmount = '₹47,85,000';
  const sampleLead: Lead = {
    id: realLeadId,
    name: 'Pooja Bhatt',
    phone: '+91 98200 44556',
    email: 'pooja@test.com',
    city: 'Boisar',
    source: 'Meta Ads',
    projectInterested: 'Decent Skyrise',
    propertyType: '2BHK',
    createdDate: '2026-10-14',
    status: 'Booked',
    bookingCustomerName: 'Pooja Bhatt',
    bookingProjectName: 'Decent Skyrise',
    bookingUnitNo: '801',
    unitNumber: '801',
    budget: enteredAmount,
    bookingValue: enteredAmount,
    bookingAgreementValue: enteredAmount,
    assignedStaffId: 'emp_3',
    priority: 'High',
    notes: 'Exact entered deal value',
    visitHistory: [],
    followUpHistory: []
  };

  const combined = getCombinedBookings([sampleLead]);
  assert.equal(combined.length, 1, 'Should produce exactly 1 booking row');
  assert.equal(combined[0].id, `BK-${realLeadId}`, 'Booking ID should use full real lead ID, not 5-char slice');
  assert.equal(combined[0].leadId, `#${realLeadId}`, 'Lead ID should match real lead ID');
  assert.equal(combined[0].agreementValue, enteredAmount, 'Agreement value must be exact entered amount without 25 L default');
});

test('4. Cleanup Script: eliminates duplicate rows, removes orphans, and fixes placeholder amounts', () => {
  const crmLeads: Lead[] = [
    {
      id: 'lead_valid_1',
      name: 'Rohan Sharma',
      phone: '+919820011223',
      email: 'rohan@example.com',
      source: 'Direct',
      projectInterested: 'Decent Palm',
      propertyType: '1BHK',
      createdDate: '2026-10-10',
      city: 'Boisar',
      status: 'Booked',
      budget: '₹38,50,000',
      bookingAgreementValue: '₹38,50,000',
      basicPropertyCost: '38,50,000',
      assignedStaffId: 'emp_1',
      priority: 'High',
      notes: '',
      visitHistory: [],
      followUpHistory: []
    },
    {
      id: 'lead_valid_2',
      name: 'Anita Verma',
      phone: '+919820099887',
      email: 'anita@example.com',
      source: 'Direct',
      projectInterested: 'Fia Aangan',
      propertyType: '2BHK',
      createdDate: '2026-10-11',
      city: 'Virar',
      status: 'Booked',
      budget: '₹52,00,000',
      bookingAgreementValue: '₹52,00,000',
      assignedStaffId: 'emp_1',
      priority: 'High',
      notes: '',
      visitHistory: [],
      followUpHistory: []
    }
  ];

  const messyBookings: BookingRecord[] = [
    // 1. Valid booking
    {
      id: 'BK-lead_valid_1',
      leadId: '#lead_valid_1',
      unitNumber: '101',
      bookingName: 'Decent Skyrise Unit 101',
      applicantName: 'Rohan Sharma',
      projectUnit: 'Decent Skyrise - Unit 101',
      stage: 'Confirmed',
      source: 'Facebook Ads',
      bookedBySales: 'Sandeep Sharma',
      bookedOn: '2026-10-14',
      agreementValue: '₹38,50,000',
      amountNumber: 3850000
    },
    // 2. Duplicate booking for the same lead and unit with corrupted '₹25.0 Lakh' placeholder
    {
      id: 'BK-lead_valid_1_dup',
      leadId: '# lead_valid_1',
      unitNumber: '101',
      bookingName: 'Decent Skyrise Unit 101',
      applicantName: 'Rohan Sharma',
      projectUnit: 'Decent Skyrise - Flat #101',
      stage: 'Confirmed',
      source: 'Facebook Ads',
      bookedBySales: 'Sandeep Sharma',
      bookedOn: '2026-10-14',
      agreementValue: '₹25.0 Lakh',
      amountNumber: 2500000
    },
    // 3. Orphan booking with fake random ID (e.g. # 31200) not linked to any real lead
    {
      id: 'BK-orphan_999',
      leadId: '# 31200',
      unitNumber: '909',
      bookingName: 'Ghost Project Unit 909',
      applicantName: 'Ghost Client',
      projectUnit: 'Ghost - Unit 909',
      stage: 'Confirmed',
      source: 'Direct',
      bookedBySales: 'Unknown',
      bookedOn: '2026-10-14',
      agreementValue: '₹25.0 Lakh',
      amountNumber: 2500000
    },
    // 4. Valid booking for lead_valid_2 with corrupted '25 L' placeholder that should be fixed to lead's real ₹52,00,000
    {
      id: 'BK-lead_valid_2',
      leadId: '#lead_valid_2',
      unitNumber: '204',
      bookingName: 'Fair Township Unit 204',
      applicantName: 'Anita Verma',
      projectUnit: 'Fair Township - Unit 204',
      stage: 'Confirmed',
      source: 'Direct',
      bookedBySales: 'Sandeep Sharma',
      bookedOn: '2026-10-14',
      agreementValue: '₹25.0 Lakh', // Corrupted placeholder
      amountNumber: 2500000
    }
  ];

  const cleanupResult = cleanupDuplicateOrphanBookings(crmLeads, messyBookings);

  assert.equal(cleanupResult.duplicatesRemoved, 1, 'Should detect and remove 1 duplicate booking row');
  assert.equal(cleanupResult.orphansRemoved, 1, 'Should detect and remove 1 orphan booking');
  assert.equal(cleanupResult.fixedAmounts, 1, 'Should correct corrupted 25 L placeholder to real lead amount');
  assert.equal(cleanupResult.cleanedBookings.length, 2, 'Should leave exactly 2 clean valid bookings');

  const anitaBooking = cleanupResult.cleanedBookings.find(b => b.id === 'BK-lead_valid_2');
  assert.ok(anitaBooking, 'Anita booking should be present');
  assert.equal(anitaBooking?.agreementValue, '₹52,00,000', 'Placeholder amount must be updated to exact lead amount');
});
