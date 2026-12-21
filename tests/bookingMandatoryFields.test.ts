import test from 'node:test';
import assert from 'node:assert/strict';
import {
  applyCanonicalBookingDetailAliases,
  extractBookingCarpetArea,
  extractBookingOtherCharges,
  shouldEnforceBookingMandatoryValidationOnUpdate,
  validateBookingMandatoryFields,
} from '../src/utils/bookingValidationUtils';

test('validateBookingMandatoryFields rejects empty Carpet Area and Other Charges with clear errors', () => {
  const emptyBoth = validateBookingMandatoryFields({ carpetArea: '', otherCharges: '' });
  assert.equal(emptyBoth.valid, false);
  assert.match(emptyBoth.errors.carpetArea || '', /Carpet Area is required/i);
  assert.match(emptyBoth.errors.otherCharges || '', /Other Charges \/ Other Things is required/i);

  const missingOther = validateBookingMandatoryFields({ carpetArea: '650 sq.ft.', otherCharges: '   ' });
  assert.equal(missingOther.valid, false);
  assert.equal(missingOther.errors.carpetArea, undefined);
  assert.match(missingOther.errors.otherCharges || '', /Other Charges \/ Other Things is required/i);

  const zeroCarpet = validateBookingMandatoryFields({ carpetArea: '0', otherCharges: 'Parking ₹ 1,00,000' });
  assert.equal(zeroCarpet.valid, false);
  assert.match(zeroCarpet.errors.carpetArea || '', /greater than 0/i);
});

test('validateBookingMandatoryFields accepts valid Carpet Area and Other Charges / Other Things values', () => {
  const ok = validateBookingMandatoryFields({
    carpetArea: '685 sq.ft.',
    otherCharges: 'Parking ₹1,50,000 + Club & MSEB ₹75,000',
  });
  assert.equal(ok.valid, true);
  assert.equal(ok.carpetArea, '685 sq.ft.');
  assert.equal(ok.otherCharges, 'Parking ₹1,50,000 + Club & MSEB ₹75,000');
  assert.equal(ok.message, '');

  const okNilOther = validateBookingMandatoryFields({
    carpetAreaSqft: '540',
    otherThings: 'Nil / ₹ 0',
  });
  assert.equal(okNilOther.valid, true);
});

test('applyCanonicalBookingDetailAliases synchronizes fields for DB, details view, and reports', () => {
  const saved = applyCanonicalBookingDetailAliases(
    { id: '#LD-900', name: 'Test Buyer', status: 'Booked' },
    '720 sq.ft.',
    'Stilt Parking ₹ 2,00,000 + Society Maintenance'
  );

  assert.equal(saved.carpetAreaSqft, '720 sq.ft.');
  assert.equal(saved.carpetArea, '720 sq.ft.');
  assert.equal(saved.otherCharges, 'Stilt Parking ₹ 2,00,000 + Society Maintenance');
  assert.equal(saved.otherThings, 'Stilt Parking ₹ 2,00,000 + Society Maintenance');

  assert.equal(extractBookingCarpetArea(saved), '720 sq.ft.');
  assert.equal(extractBookingOtherCharges(saved), 'Stilt Parking ₹ 2,00,000 + Society Maintenance');
});

test('backend update validation guard enforces mandatory fields on booking submission without breaking cancellations or brokerage toggles', () => {
  const existingUnbooked = { id: 'L-1', status: 'Visit done' };
  assert.equal(
    shouldEnforceBookingMandatoryValidationOnUpdate({ id: 'L-1', status: 'Booked' }, existingUnbooked),
    true
  );

  // Explicit carpet / other charges update on existing booking is validated
  assert.equal(
    shouldEnforceBookingMandatoryValidationOnUpdate(
      { id: 'L-1', status: 'Booked', carpetAreaSqft: '', otherCharges: '' },
      { id: 'L-1', status: 'Booked', bookingApprovalStatus: 'Pending Approval' }
    ),
    true
  );

  // Cancellation never blocked by booking form mandatory fields
  assert.equal(
    shouldEnforceBookingMandatoryValidationOnUpdate(
      { id: 'L-1', status: 'Booking Cancelled', bookingApprovalStatus: 'Cancelled' },
      { id: 'L-1', status: 'Booked' }
    ),
    false
  );

  // Accountant toggling brokerageReceived on historical booking is allowed
  assert.equal(
    shouldEnforceBookingMandatoryValidationOnUpdate(
      { id: 'L-1', status: 'Booked', brokerageReceived: 'Yes' },
      { id: 'L-1', status: 'Booked', bookingApprovalStatus: 'Approved' }
    ),
    false
  );
});
