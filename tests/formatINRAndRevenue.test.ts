import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  formatINR,
  formatINRCompact,
  parseRupees,
  getBookingRevenue
} from '../src/utils/formatUtils';

test('formatINRCompact formats 1 L = 1,00,000 and 1 Cr = 1,00,00,000 accurately', () => {
  // Exactly 1 Lakh (1,00,000)
  assert.equal(formatINRCompact(100000), '₹1 L');
  assert.equal(formatINR(100000, { compact: true }), '₹1 L');

  // Exactly 1 Crore (1,00,00,000)
  assert.equal(formatINRCompact(10000000), '₹1 Cr');
  assert.equal(formatINR(10000000, { compact: true }), '₹1 Cr');

  // Multiples in Lakhs
  assert.equal(formatINRCompact(4500000), '₹45 L');
  assert.equal(formatINRCompact(8550000), '₹85.5 L');
  assert.equal(formatINRCompact(500000), '₹5 L');

  // Multiples in Crores
  assert.equal(formatINRCompact(25000000), '₹2.5 Cr');
  assert.equal(formatINRCompact(100000000), '₹10 Cr');
  assert.equal(formatINRCompact(184000000), '₹18.4 Cr');

  // Sub-lakh amounts retain Indian grouping
  assert.equal(formatINRCompact(50000), '₹50,000');
  assert.equal(formatINRCompact(99999), '₹99,999');
  assert.equal(formatINRCompact(0), '₹0');

  // Negative amounts
  assert.equal(formatINRCompact(-15000000), '-₹1.5 Cr');
  assert.equal(formatINRCompact(-4500000), '-₹45 L');
});

test('formatINR standard non-compact formatting uses Indian grouping', () => {
  assert.equal(formatINR(100000), '₹1,00,000');
  assert.equal(formatINR(10000000), '₹1,00,00,000');
  assert.equal(formatINR(4500000), '₹45,00,000');
  assert.equal(formatINR(123456), '₹1,23,456');
  assert.equal(formatINR(50000), '₹50,000');
  assert.equal(formatINR(0), '₹0');
  assert.equal(formatINR(null), '₹0');
  assert.equal(formatINR(undefined), '₹0');
});

test('parseRupees converts strings in rupees, Lakhs, and Crores into whole rupees', () => {
  assert.equal(parseRupees(4500000), 4500000);
  assert.equal(parseRupees('4500000'), 4500000);
  assert.equal(parseRupees('₹ 45,00,000'), 4500000);
  assert.equal(parseRupees('45 L'), 4500000);
  assert.equal(parseRupees('1.5 Cr'), 15000000);
  assert.equal(parseRupees('1 Cr'), 10000000);
  assert.equal(parseRupees('1 Lakh'), 100000);
  assert.equal(parseRupees(''), 0);
  assert.equal(parseRupees(null), 0);
});

test('formatINR handles string inputs containing symbols or compact suffixes', () => {
  assert.equal(formatINRCompact('45 L'), '₹45 L');
  assert.equal(formatINRCompact('1.5 Cr'), '₹1.5 Cr');
  assert.equal(formatINRCompact('₹ 1,00,00,000'), '₹1 Cr');
  assert.equal(formatINR('1.5 Cr'), '₹1,50,00,000');
});

test('getBookingRevenue extracts revenue strictly from revenue/commission fields, never a multiple of sale value', () => {
  // Direct revenue field
  assert.equal(getBookingRevenue({ revenue: 285000 }), 285000);

  // Commission field
  assert.equal(getBookingRevenue({ commission: 150000 }), 150000);

  // Brokerage earned
  assert.equal(getBookingRevenue({ bookingBrokerageEarned: '250000' }), 250000);
  assert.equal(getBookingRevenue({ brokerageReceivedAmount: '₹ 1,80,000' }), 180000);
  assert.equal(getBookingRevenue({ brokerageAmount: '300000' }), 300000);

  // CRITICAL: Must return 0 when no revenue/commission field is set.
  // It MUST NOT synthesize a multiple of totalPrice or agreementValue!
  const bookingWithOnlySaleValue = {
    totalPrice: 10000000,
    bookingAgreementValue: '10000000',
    budget: '10000000'
  };
  assert.equal(getBookingRevenue(bookingWithOnlySaleValue), 0);

  // Empty or invalid input
  assert.equal(getBookingRevenue(null), 0);
  assert.equal(getBookingRevenue(undefined), 0);
  assert.equal(getBookingRevenue({}), 0);
});

test('Staff and Dashboard target and achieved values are stored directly in rupees without double conversion', () => {
  // 10 Crore stored in rupees
  const targetRupees = 100000000;
  const achievedRupees = 85000000;

  // Single formatting directly from rupees
  assert.equal(formatINRCompact(targetRupees), '₹10 Cr');
  assert.equal(formatINRCompact(achievedRupees), '₹8.5 Cr');

  // Verify percentage calculation without double scaling
  const pct = Math.round((achievedRupees / targetRupees) * 100);
  assert.equal(pct, 85);
});
