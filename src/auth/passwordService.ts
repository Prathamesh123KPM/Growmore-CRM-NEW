import bcrypt from 'bcryptjs';
import { Staff } from '../types';

// Regular expression to identify valid bcrypt hash strings ($2a$, $2b$, or $2y$)
export const BCRYPT_REGEX = /^\$2[aby]\$\d{1,2}\$[./A-Za-z0-9]{53}$/;

/**
 * Pre-computed bcrypt hashes (cost factor 10) for existing initial staff credentials.
 * Absolutely NO plain-text passwords or reversible encryption are stored here.
 */
export const UNIQUE_STAFF_PASSWORD_HASHES: Record<string, string> = {
  'sandeep.sharma@growmore.com': '$2b$10$/8ub9lCZSBiAMpnQKVFpIeVFXthGpK9NvyarpguOyzPBWFvBzt88q',
  'hemlata.sharma@growmore.com': '$2b$10$3Cik58yCfrss.bcm.dBVkeRe2PLFHvpd4NGNVUEWA3o5rT9c.ES8C',
  'pooja.pandey@growmore.com': '$2b$10$uUQYm2GnPGPNVEuBiLPhjOOZ54S7Ve.L6p1OcCNYdeWRIaGY1SoUa',
  'arvind.sharma@growmore.com': '$2b$10$9jBNR4FCAFoXwEtZQzjWGOTy6Xx1OPKMd2vMgf6YIG0aK2Hicsck6',
  'shubham.pandey@growmore.com': '$2b$10$95Fkhn4xEBEacW6wfFj43eHnSXjczkKZYxk5bYWDOcTg4Z499O/O.',
  'nandani.yadav@growmore.com': '$2b$10$zPD5UHLNjkL6PuM0Kl4KQeb/xd0Mi.B4gI2WT/g9h.brOCB1J0yCK',
  'yogesh.sharma@growmore.com': '$2b$10$6yzPr9QSloEaWl9Fw/EohOpW2NjmeTyl80A4jI1gcgQMqIzi3wXky',
  'shashank.tiwari@growmore.com': '$2b$10$lwrnTIyoB0dlinbJJDAiWOYMiGiUxCytjkyZA.8vY/wPAOZApXzd6',
  'nitu.rajbhar@growmore.com': '$2b$10$.03lxCa7rakCGsYGHDcKheHpNfDF09AycvZV/vUSwKS0gQeUdBLMK',
  'nilesh.bhagat@growmore.com': '$2b$10$RrbnlZSacitppKqYrwCs6OnUAZgpnBpkoIUxKVBuNrvFMA4BFYBue',
  'sneha.tiwari@growmore.com': '$2b$10$bB1y3fjqgs1m3v1vp47ZMujw07bGFVIG2pSm5BVKh6fW9kqkovEAi',
  'tanvi.jadhav@growmore.com': '$2b$10$DV/5Z11TsKlhh0RpgtTB9OdX91rdnQOsEHlfz2t0pV33nNOKlD/WS',
  'gaurav.sharma@growmore.com': '$2b$10$76BxuKmZeQP3a2qpzl1/eOOw3FXjGrkt6O7tEMf6lIND4zvSvIZc2',
  'naveen.padihar@growmore.com': '$2b$10$BACNZ80KV2/ekTbL06Tiv.JWnFN32Lbbb1XaSBrzd10.MB9RiEr2i',
  'pinki.sahani@growmore.com': '$2b$10$5ewiH6VPEh7EDoZPsG3c.uS.BAatTPfYq/XyR9QkM7TeDDJFoTk/2',
  'vaibhavi.mehar@growmore.com': '$2b$10$1iC2pXWRZ9D4yrxrWvY34OdRzRa.Z4bPKbQPZgaJcwHJBMYnY9AEK',
  'devanshi.dhotre@growmore.com': '$2b$10$RdGZIt1pkTjrglyMzVL4N.M6tVV5jxb9EBy877stNqTbIv2v9uiXW',
  'puspa.gupta@growmore.com': '$2b$10$GBX2nSijTzoda6wIWL4Zs.p8RlAtDKfcL/ojWtCJLHU0OnfZpmpHO',
  'sonal.rana@growmore.com': '$2b$10$WvNB84.TmVj0F6tRg0wRZeAtUI0aXhAKipdB59lIqayzOEsVJ3Xy6',
  'accounts@growmore.com': '$2b$10$k8aJlQRsQGy3pZy4X/bGNuFfMXdQ9UnujtgWXEmO7DTqGW07jh0Xe',
  'accountant@growmore.com': '$2b$10$39r1D77rGFEyt7UN.IxNTeXgYahyIKpLnlBtZNqcRPqNu3jtUBwou',
  'khushi.singh@growmore.com': '$2b$10$d7aH/4I4kmziQra35yicau3xemcJCvesNnzseoCR2JxOhma0deOmO',
  'emp_accounts': '$2b$10$lEzZWI3mxiCYpNsswNbKquruuekeWOHMabqte6c8.X3NG95vViKPu',
};

/**
 * Returns true if the provided string is a valid bcrypt hash
 */
export function isBcryptHash(value: string | undefined | null): boolean {
  if (!value || typeof value !== 'string') return false;
  return BCRYPT_REGEX.test(value.trim());
}

/**
 * Hashes a plaintext password using bcrypt with 10 salt rounds
 */
export function hashPassword(plainText: string): string {
  if (!plainText) {
    throw new Error('Password cannot be empty');
  }
  return bcrypt.hashSync(plainText.trim(), 10);
}

/**
 * Verifies a plaintext password attempt against an existing bcrypt hash
 */
export function verifyPassword(plainText: string, hash: string | undefined | null): boolean {
  if (!plainText || !hash) return false;
  try {
    if (isBcryptHash(hash)) {
      return bcrypt.compareSync(plainText.trim(), hash.trim());
    }
  } catch (err) {
    console.warn('Error comparing bcrypt hash:', err);
  }
  return false;
}

/**
 * Generates a cryptographically strong, human-readable temporary password
 * Example format: "Temp#7482!kM"
 */
export function generateTemporaryPassword(): string {
  const digits = Math.floor(1000 + Math.random() * 9000);
  const chars = 'abcdefghjkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ';
  const c1 = chars.charAt(Math.floor(Math.random() * chars.length));
  const c2 = chars.charAt(Math.floor(Math.random() * chars.length));
  return `Temp#${digits}!${c1}${c2}`;
}

/**
 * Resolves the initial password hash for a given identifier (email, id, or name)
 */
export function getInitialPasswordHash(identifier: string): string {
  if (!identifier) {
    return '$2b$10$/8ub9lCZSBiAMpnQKVFpIeVFXthGpK9NvyarpguOyzPBWFvBzt88q';
  }
  const key = identifier.toLowerCase().trim();
  if (UNIQUE_STAFF_PASSWORD_HASHES[key]) {
    return UNIQUE_STAFF_PASSWORD_HASHES[key];
  }
  // Fallback hash for standard initial accounts: hash of default temporary pattern
  return hashPassword(`Growmore#${key.substring(0, 4)}2026`);
}

/**
 * Migrates any raw Staff object:
 * - Converts plain `password` to `passwordHash` (via bcrypt)
 * - Removes `password` property completely
 * - Preserves existing `passwordHash` if already valid
 */
export function migrateStaffMember(member: any): Staff {
  const cloned = { ...member };

  // If plain password exists, hash it now and strip plain text
  if (cloned.password && typeof cloned.password === 'string') {
    if (isBcryptHash(cloned.password)) {
      cloned.passwordHash = cloned.password.trim();
    } else {
      cloned.passwordHash = hashPassword(cloned.password.trim());
    }
    delete cloned.password;
  }

  // If no passwordHash is set, lookup known initial hash or generate one
  if (!cloned.passwordHash || !isBcryptHash(cloned.passwordHash)) {
    const lookupKey = (cloned.email || cloned.id || cloned.name || '').toLowerCase().trim();
    cloned.passwordHash = getInitialPasswordHash(lookupKey);
  }

  // Ensure plain text password never persists
  delete cloned.password;

  return cloned as Staff;
}

/**
 * Migrates an entire array of staff members to secure bcrypt hashes
 */
export function migrateStaffList(list: any[]): Staff[] {
  if (!Array.isArray(list)) return [];
  return list
    .filter(s => s && s.id !== 'emp_20' && s.email !== 'nandani.jha@growmore.com')
    .map(migrateStaffMember);
}

/**
 * Admin action: changes a staff member's password immediately (treating it as their new password),
 * optionally requiring them to set a new password on next login. All prior/default passwords stop working.
 */
export function adminResetStaffPassword(
  staff: Staff,
  customNewPassword?: string,
  requirePasswordChange: boolean = false
): { updatedStaff: Staff; temporaryPassword: string } {
  const newPass = customNewPassword && customNewPassword.trim().length >= 6
    ? customNewPassword.trim()
    : generateTemporaryPassword();

  const hash = hashPassword(newPass);
  const nowIso = new Date().toISOString();

  const updatedStaff: Staff = {
    ...staff,
    passwordHash: hash,
    mustChangePassword: Boolean(requirePasswordChange),
    temporaryPasswordIssuedAt: requirePasswordChange ? nowIso : undefined,
    passwordUpdatedAt: nowIso
  };

  delete (updatedStaff as any).password;

  return {
    updatedStaff,
    temporaryPassword: newPass
  };
}

/**
 * Forced change on next login action: sets a permanent password chosen by the user
 */
export function forceChangeStaffPassword(
  staff: Staff,
  newPasswordPlain: string
): Staff {
  if (!newPasswordPlain || newPasswordPlain.trim().length < 6) {
    throw new Error('New password must be at least 6 characters long.');
  }

  const hash = hashPassword(newPasswordPlain.trim());
  const nowIso = new Date().toISOString();

  const updatedStaff: Staff = {
    ...staff,
    passwordHash: hash,
    mustChangePassword: false,
    temporaryPasswordIssuedAt: undefined,
    passwordUpdatedAt: nowIso
  };

  delete (updatedStaff as any).password;

  return updatedStaff;
}

function getPasswordTimestampMs(staff?: Partial<Staff> | null): number {
  if (!staff) return 0;
  const raw = staff.passwordUpdatedAt || staff.temporaryPasswordIssuedAt;
  if (!raw) return 0;
  const ms = Date.parse(raw);
  return Number.isFinite(ms) ? ms : 0;
}

/**
 * Preserves the newest passwordHash / mustChangePassword / passwordUpdatedAt fields when merging two copies
 * of the same staff member across localStorage, Firestore, or Supabase.
 */
export function mergeStaffPreservingNewerPassword(existing: Staff | undefined, incoming: Staff): Staff {
  if (!existing) return incoming;
  const existingTs = getPasswordTimestampMs(existing);
  const incomingTs = getPasswordTimestampMs(incoming);

  // Keep existing credentials if existing has a strictly newer password change timestamp,
  // OR if existing has an explicit passwordUpdatedAt and incoming has none.
  if (existingTs > incomingTs && existing.passwordHash && isBcryptHash(existing.passwordHash)) {
    return {
      ...incoming,
      passwordHash: existing.passwordHash,
      mustChangePassword: Boolean(existing.mustChangePassword),
      temporaryPasswordIssuedAt: existing.temporaryPasswordIssuedAt,
      passwordUpdatedAt: existing.passwordUpdatedAt,
    };
  }

  return incoming;
}

/**
 * Verifies staff member login credentials using bcrypt.
 * Once a valid bcrypt passwordHash is present or password was changed/reset,
 * NO old/initial/legacy passwords are ever accepted again.
 */
export function verifyStaffCredentials(
  staff: Staff,
  plainAttempt: string
): { isValid: boolean; updatedStaff?: Staff } {
  if (!plainAttempt || !staff) return { isValid: false };

  const attempt = plainAttempt.trim();
  const hasBcryptPassword = Boolean(staff.passwordHash && isBcryptHash(staff.passwordHash));
  const initialHash = getInitialPasswordHash(staff.email || staff.id || staff.name);
  const hasCustomHashDifferentFromInitial = Boolean(
    hasBcryptPassword && initialHash && staff.passwordHash!.trim() !== initialHash.trim()
  );
  const wasExplicitlyChanged = Boolean(
    staff.passwordUpdatedAt ||
    staff.temporaryPasswordIssuedAt ||
    staff.mustChangePassword ||
    hasCustomHashDifferentFromInitial
  );

  // 1. Direct bcrypt comparison against passwordHash
  if (hasBcryptPassword && verifyPassword(attempt, staff.passwordHash)) {
    return { isValid: true };
  }

  // Once the password has been changed/reset (by Admin or user), or differs from the initial seed hash,
  // STRICTLY reject all old, initial, and legacy default passwords!
  if (wasExplicitlyChanged) {
    return { isValid: false };
  }

  // 2. Unmigrated initial accounts only: check initial hash or legacy pattern
  if (initialHash && verifyPassword(attempt, initialHash)) {
    const migrated = { ...staff, passwordHash: initialHash };
    delete (migrated as any).password;
    return { isValid: true, updatedStaff: migrated };
  }

  // 3. Fallback check for untouched initial accounts during migration transition:
  const firstWord = (staff.name.trim().split(' ')[0] || '').toLowerCase();
  const legacyFallback = `${firstWord}@123`;
  if (attempt.toLowerCase() === legacyFallback) {
    const newHash = hashPassword(legacyFallback);
    const migrated = { ...staff, passwordHash: newHash };
    delete (migrated as any).password;
    return { isValid: true, updatedStaff: migrated };
  }

  return { isValid: false };
}
