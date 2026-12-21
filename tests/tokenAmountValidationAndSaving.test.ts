import test from 'node:test';
import assert from 'node:assert/strict';
import {
  applyCanonicalTokenAmountFields,
  extractBookingTokenAmount,
  extractBookingTokenNumeric,
  formatBookingTokenDisplay,
  parseTokenAmountValue,
  preserveBookingTokenAmountOnMerge,
  validateBookingTokenFieldsIfPresent,
} from '../src/utils/bookingValidationUtils';
import { extractBookingFinancialNumbers } from '../src/utils/bookingAnalysisUtils';
import {
  computeAccountantBookingReportSummary,
  computeAccountantDashboardStats,
} from '../src/utils/accountantBookingUtils';

test('parseTokenAmountValue accepts integers, decimals, commas, currency prefixes, and small numbers without scaling to Lakhs', () => {
  const intRes = parseTokenAmountValue('50000');
  assert.equal(intRes.valid, true);
  assert.equal(intRes.numericValue, 50000);
  assert.equal(intRes.formatted, '₹50,000');

  const decRes = parseTokenAmountValue('25000.75');
  assert.equal(decRes.valid, true);
  assert.equal(decRes.numericValue, 25000.75);
  assert.equal(decRes.formatted, '₹25,000.75');

  const leadingDot = parseTokenAmountValue('.50');
  assert.equal(leadingDot.valid, true);
  assert.equal(leadingDot.numericValue, 0.5);

  const formattedInput = parseTokenAmountValue('₹ 1,00,000.50');
  assert.equal(formattedInput.valid, true);
  assert.equal(formattedInput.numericValue, 100000.5);
  assert.equal(formattedInput.formatted, '₹1,00,000.5');

  const compactInput = parseTokenAmountValue('1.5 L');
  assert.equal(compactInput.valid, true);
  assert.equal(compactInput.numericValue, 150000);

  // Crucial regression check: numeric token "50" must remain 50, never 50,00,000
  const smallNumeric = parseTokenAmountValue(50);
  assert.equal(smallNumeric.valid, true);
  assert.equal(smallNumeric.numericValue, 50);
  assert.equal(smallNumeric.formatted, '₹50');

  const zeroRes = parseTokenAmountValue('0');
  assert.equal(zeroRes.valid, true);
  assert.equal(zeroRes.numericValue, 0);
  assert.equal(zeroRes.formatted, '₹0');
});

test('parseTokenAmountValue rejects empty, negative, and malformed token values with clear messages', () => {
  const emptyRes = parseTokenAmountValue('   ');
  assert.equal(emptyRes.valid, false);
  assert.match(emptyRes.error || '', /required/i);

  const negRes = parseTokenAmountValue('-500');
  assert.equal(negRes.valid, false);
  assert.match(negRes.error || '', /cannot be negative/i);

  const alphaRes = parseTokenAmountValue('abc123');
  assert.equal(alphaRes.valid, false);
  assert.match(alphaRes.error || '', /valid numeric or decimal/i);

  const multiDot = parseTokenAmountValue('50.00.25');
  assert.equal(multiDot.valid, false);
});

test('applyCanonicalTokenAmountFields stores both formatted display string and exact numeric float', () => {
  const updated = applyCanonicalTokenAmountFields(
    { id: '#LD-501', name: 'Riya Patel', status: 'Booked' },
    '75000.50'
  );

  assert.equal(updated.bookingTokenAmount, '₹75,000.5');
  assert.equal(updated.tokenAmount, 75000.5);
  assert.equal(extractBookingTokenAmount(updated), '₹75,000.5');
  assert.equal(extractBookingTokenNumeric(updated), 75000.5);
  assert.equal(formatBookingTokenDisplay(updated), '₹75,000.5');
});

test('preserveBookingTokenAmountOnMerge prevents accidental overwrite or reset during edits and approvals', () => {
  const existingBookedLead = {
    id: '#LD-601',
    name: 'Karan Mehta',
    status: 'Booked',
    bookingApprovalStatus: 'Pending Approval',
    bookingTokenAmount: '₹1,25,000.5',
    tokenAmount: 125000.5,
  };

  // Partial approval or milestone update omitting token fields must preserve existing token amount
  const approvedPatch = preserveBookingTokenAmountOnMerge(existingBookedLead, {
    ...existingBookedLead,
    bookingTokenAmount: undefined,
    tokenAmount: undefined,
    bookingApprovalStatus: 'Approved',
  });
  assert.equal(approvedPatch.bookingTokenAmount, '₹1,25,000.5');
  assert.equal(approvedPatch.tokenAmount, 125000.5);

  // Dash or empty string during unrelated edit must not wipe stored token amount
  const milestoneEdit = preserveBookingTokenAmountOnMerge(existingBookedLead, {
    ...existingBookedLead,
    bookingTokenAmount: '',
    tokenAmount: undefined,
    agreementStatus: 'Registered',
  });
  assert.equal(milestoneEdit.bookingTokenAmount, '₹1,25,000.5');
  assert.equal(milestoneEdit.tokenAmount, 125000.5);

  // Explicit new valid token amount updates cleanly
  const explicitEdit = preserveBookingTokenAmountOnMerge(existingBookedLead, {
    ...existingBookedLead,
    bookingTokenAmount: '200000.75',
  });
  assert.equal(explicitEdit.bookingTokenAmount, '₹2,00,000.75');
  assert.equal(explicitEdit.tokenAmount, 200000.75);
});

test('Booking Analysis and Accountant reports compute exact numeric and decimal Token Amounts', () => {
  const leadA: any = {
    id: 'bk_tok_1',
    name: 'Buyer One',
    status: 'Booked',
    bookingApprovalStatus: 'Approved',
    bookingAgreementValue: '4500000',
    bookingTokenAmount: '₹75,000.5',
    tokenAmount: 75000.5,
    assignedTo: 'Pooja Pandey',
    branch: 'Boisar',
  };
  const leadB: any = {
    id: 'bk_tok_2',
    name: 'Buyer Two',
    status: 'Booked',
    bookingApprovalStatus: 'Approved',
    bookingAgreementValue: '3000000',
    bookingTokenAmount: '50',
    assignedTo: 'Pooja Pandey',
    branch: 'Boisar',
  };

  const finA = extractBookingFinancialNumbers(leadA);
  assert.equal(finA.amountReceived, 75000.5);

  const finB = extractBookingFinancialNumbers(leadB);
  assert.equal(finB.amountReceived, 50);

  const summary = computeAccountantBookingReportSummary([leadA, leadB], []);
  assert.equal(summary.totalTokenPaid, 75050.5);

  const stats = computeAccountantDashboardStats([leadA, leadB]);
  assert.equal(stats.totalCollected, 75050.5);
});

test('validateBookingTokenFieldsIfPresent checks API payloads without breaking unrelated updates', () => {
  const omitted = validateBookingTokenFieldsIfPresent({ status: 'Booked', carpetArea: '650 sq.ft.' });
  assert.equal(omitted.valid, true);
  assert.equal(omitted.numericValue, null);

  const validDecimal = validateBookingTokenFieldsIfPresent({ bookingTokenAmount: '150000.25' });
  assert.equal(validDecimal.valid, true);
  assert.equal(validDecimal.numericValue, 150000.25);

  const invalidPayload = validateBookingTokenFieldsIfPresent({ bookingTokenAmount: 'not-a-number' });
  assert.equal(invalidPayload.valid, false);
  assert.match(invalidPayload.error || '', /valid numeric/i);
});
