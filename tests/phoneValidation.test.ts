import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  validateAndNormalizeIndianPhone,
  isValidIndianPhone,
  normalizeIndianPhone
} from '../src/utils/phoneValidation';

test('Valid 10-digit Indian mobile numbers starting with 6, 7, 8, 9', () => {
  const validNumbers = [
    '9876543210',
    '8765432109',
    '7654321098',
    '6543210987',
  ];

  for (const num of validNumbers) {
    const res = validateAndNormalizeIndianPhone(num);
    assert.equal(res.isValid, true, `Expected ${num} to be valid`);
    assert.equal(res.error, undefined);
    assert.equal(res.normalizedCompact, `+91${num}`);
    assert.equal(res.normalized, `+91 ${num.slice(0, 5)} ${num.slice(5)}`);
    assert.equal(isValidIndianPhone(num), true);
  }
});

test('Valid numbers with optional +91, 91, or 0 prefixes', () => {
  const testCases = [
    { input: '+919876543210', expected: '+91 98765 43210' },
    { input: '+91 98765 43210', expected: '+91 98765 43210' },
    { input: '+91-9876543210', expected: '+91 98765 43210' },
    { input: '+91 8123456789', expected: '+91 81234 56789' },
    { input: '917890123456', expected: '+91 78901 23456' },
    { input: '09876543210', expected: '+91 98765 43210' },
    { input: '0 6543210987', expected: '+91 65432 10987' },
  ];

  for (const { input, expected } of testCases) {
    const res = validateAndNormalizeIndianPhone(input);
    assert.equal(res.isValid, true, `Expected "${input}" to be valid`);
    assert.equal(res.normalized, expected);
    assert.equal(normalizeIndianPhone(input), expected);
  }
});

test('Rejects invalid phone numbers with descriptive inline error', () => {
  // Empty
  const emptyRes = validateAndNormalizeIndianPhone('');
  assert.equal(emptyRes.isValid, false);
  assert.match(emptyRes.error || '', /required/i);

  // Numbers starting with 0-5
  const invalidLeadingDigits = [
    '1234567890',
    '2345678901',
    '3456789012',
    '4567890123',
    '5678901234',
  ];
  for (const num of invalidLeadingDigits) {
    const res = validateAndNormalizeIndianPhone(num);
    assert.equal(res.isValid, false, `Expected ${num} to fail`);
    assert.match(res.error || '', /must start with 6, 7, 8, or 9/i);
  }

  // Too short (< 10 digits)
  const shortNumbers = ['98765', '987654321', '812345678'];
  for (const num of shortNumbers) {
    const res = validateAndNormalizeIndianPhone(num);
    assert.equal(res.isValid, false);
    assert.match(res.error || '', /incomplete|10-digit/i);
  }

  // Too long (> 10 digits without +91 / 91 / 0 prefix)
  const longNumbers = ['987654321099', '12345678901234'];
  for (const num of longNumbers) {
    const res = validateAndNormalizeIndianPhone(num);
    assert.equal(res.isValid, false);
    assert.match(res.error || '', /too many digits|10-digit/i);
  }

  // Non-digit garbage
  const garbage = ['abcdefghij', '98765abcd0', '!!!@@@###$$$'];
  for (const input of garbage) {
    const res = validateAndNormalizeIndianPhone(input);
    assert.equal(res.isValid, false);
  }
});
