import test from 'node:test';
import assert from 'node:assert/strict';
import {
  adminResetStaffPassword,
  forceChangeStaffPassword,
  getInitialPasswordHash,
  hashPassword,
  mergeStaffPreservingNewerPassword,
  verifyStaffCredentials,
} from '../src/auth/passwordService';
import { Staff } from '../src/types';

function makeStaff(overrides: Partial<Staff> = {}): Staff {
  const email = overrides.email || 'shubham.pandey@growmore.com';
  const name = overrides.name || 'Shubham Pandey';
  return {
    id: overrides.id || 'emp_5',
    name,
    email,
    role: 'Branch Head',
    designation: 'Branch Head Palghar',
    department: 'Sales',
    location: 'Palghar',
    status: 'Active',
    passwordHash: getInitialPasswordHash(email),
    mustChangePassword: false,
    ...overrides,
  };
}

test('When admin changes password, new password works immediately and all old/legacy/initial passwords are rejected', () => {
  const initialStaff = makeStaff();

  // Verify legacy first-name login works only while account is completely untouched
  const preChangeCheck = verifyStaffCredentials(initialStaff, 'shubham@123');
  assert.equal(preChangeCheck.isValid, true);

  // Admin changes password directly to 'Palghar#750Cr'
  const { updatedStaff, temporaryPassword } = adminResetStaffPassword(initialStaff, 'Palghar#750Cr');
  assert.equal(temporaryPassword, 'Palghar#750Cr');
  assert.equal(updatedStaff.mustChangePassword, false);
  assert.ok(updatedStaff.passwordUpdatedAt);

  // New password succeeds immediately
  assert.equal(verifyStaffCredentials(updatedStaff, 'Palghar#750Cr').isValid, true);

  // Old legacy password MUST FAIL and NOT overwrite hash
  const legacyAttempt = verifyStaffCredentials(updatedStaff, 'shubham@123');
  assert.equal(legacyAttempt.isValid, false);
  assert.equal(legacyAttempt.updatedStaff, undefined);

  // Wrong / empty / other old passwords MUST FAIL
  assert.equal(verifyStaffCredentials(updatedStaff, 'Shubham@123').isValid, false);
  assert.equal(verifyStaffCredentials(updatedStaff, 'Growmore#shub2026').isValid, false);
  assert.equal(verifyStaffCredentials(updatedStaff, '123456').isValid, false);
});

test('Subsequent admin or user password changes invalidate every previously active custom password', () => {
  const initial = makeStaff({ id: 'emp_3', name: 'Pooja Pandey', email: 'pooja.pandey@growmore.com' });

  // First change by admin
  const firstReset = adminResetStaffPassword(initial, 'FirstNew@2026').updatedStaff;
  assert.equal(verifyStaffCredentials(firstReset, 'FirstNew@2026').isValid, true);
  assert.equal(verifyStaffCredentials(firstReset, 'pooja@123').isValid, false);

  // Second change by admin (optional forced change enabled)
  const secondReset = adminResetStaffPassword(firstReset, 'SecondTemp@2026', true).updatedStaff;
  assert.equal(secondReset.mustChangePassword, true);
  assert.equal(verifyStaffCredentials(secondReset, 'FirstNew@2026').isValid, false);
  assert.equal(verifyStaffCredentials(secondReset, 'pooja@123').isValid, false);
  assert.equal(verifyStaffCredentials(secondReset, 'SecondTemp@2026').isValid, true);

  // User completes forced change to permanent password
  const permanent = forceChangeStaffPassword(secondReset, 'PermanentPass#99');
  assert.equal(permanent.mustChangePassword, false);
  assert.equal(verifyStaffCredentials(permanent, 'PermanentPass#99').isValid, true);
  assert.equal(verifyStaffCredentials(permanent, 'SecondTemp@2026').isValid, false);
  assert.equal(verifyStaffCredentials(permanent, 'FirstNew@2026').isValid, false);
  assert.equal(verifyStaffCredentials(permanent, 'pooja@123').isValid, false);
});

test('Accounts already holding a custom hash without passwordUpdatedAt also reject legacy fallback passwords', () => {
  const preFixChangedUser = makeStaff({
    passwordHash: hashPassword('CustomExisting#88'),
    mustChangePassword: false,
  });

  assert.equal(verifyStaffCredentials(preFixChangedUser, 'CustomExisting#88').isValid, true);
  assert.equal(verifyStaffCredentials(preFixChangedUser, 'shubham@123').isValid, false);
});

test('mergeStaffPreservingNewerPassword keeps newer changed password over stale cloud or cached snapshots', () => {
  const staleCloudCopy = makeStaff({
    passwordHash: hashPassword('OldPass@111'),
    passwordUpdatedAt: '2026-12-21T10:00:00.000Z',
    mustChangePassword: true,
  });

  const newerLocalCopy = makeStaff({
    passwordHash: hashPassword('NewAdminPass@999'),
    passwordUpdatedAt: '2026-12-21T12:00:00.000Z',
    mustChangePassword: false,
  });

  const merged = mergeStaffPreservingNewerPassword(newerLocalCopy, staleCloudCopy);
  assert.equal(verifyStaffCredentials(merged, 'NewAdminPass@999').isValid, true);
  assert.equal(verifyStaffCredentials(merged, 'OldPass@111').isValid, false);
  assert.equal(verifyStaffCredentials(merged, 'shubham@123').isValid, false);
  assert.equal(merged.mustChangePassword, false);
});
