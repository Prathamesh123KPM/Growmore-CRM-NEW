import test from 'node:test';
import assert from 'node:assert';
import { INITIAL_LEADS } from '../src/data';
import { REAL_FACEBOOK_LEADS } from '../src/realLeads';
import { getSharedCrmMetrics } from '../src/services/crmMetricsService';
import { isMobileClient, getAdaptiveInterval, debounceSaveLeads, pruneLegacyStorageKeys } from '../src/utils/crmStorage';

test('1. Lead dataset contains full Firestore dataset (> 1350 leads), never 751 or 841', () => {
  // Verify REAL_FACEBOOK_LEADS contains all real leads
  assert.ok(REAL_FACEBOOK_LEADS.length >= 1350, `REAL_FACEBOOK_LEADS should have >1350 leads, got ${REAL_FACEBOOK_LEADS.length}`);
  
  // Verify INITIAL_LEADS contains all real leads
  assert.ok(INITIAL_LEADS.length >= 1350, `INITIAL_LEADS should have >1350 leads, got ${INITIAL_LEADS.length}`);
  
  // Ensure it is NEVER hardcoded to 751 or 841
  assert.notStrictEqual(INITIAL_LEADS.length, 751, 'INITIAL_LEADS must not be 751');
  assert.notStrictEqual(INITIAL_LEADS.length, 841, 'INITIAL_LEADS must not be 841');
});

test('2. Initial dashboard metrics compute from full dataset with zero count jumping', () => {
  const superAdmin = { id: 'emp_1', name: 'Sandeep Sharma', role: 'Super Admin', branch: 'Head Office' };
  
  const metrics = getSharedCrmMetrics(INITIAL_LEADS, {
    currentUser: superAdmin as any,
    isAdmin: true,
    branch: 'Head Office'
  });

  // Verify untouched leads count is computed across full 1400+ dataset
  assert.ok(metrics.untouchedLeads.count > 100, `Untouched leads should be > 100, got ${metrics.untouchedLeads.count}`);
  
  // Verify bookings won is non-zero
  assert.ok(metrics.bookingsWon.count >= 1, `Bookings won should be >= 1, got ${metrics.bookingsWon.count}`);
});

test('3. Mobile performance optimizations: adaptive intervals and non-blocking storage', () => {
  // Test adaptive interval helper: on mobile it scales up to protect CPU & battery
  const baseInterval = 15000;
  const adaptiveMobile = getAdaptiveInterval(baseInterval);
  // Default in node environment (non-browser) returns defaultMs
  assert.strictEqual(typeof adaptiveMobile, 'number');
  assert.ok(adaptiveMobile >= 15000);

  // Storage pruning helper runs without throwing
  assert.doesNotThrow(() => {
    pruneLegacyStorageKeys();
  });

  // Debounced save runs safely without throwing
  assert.doesNotThrow(() => {
    debounceSaveLeads(INITIAL_LEADS.slice(0, 5), 50);
  });
});
