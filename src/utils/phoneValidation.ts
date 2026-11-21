/**
 * Utility for Indian mobile phone number validation and normalization.
 * Requirements:
 * - 10-digit Indian mobile number
 * - Must start with 6, 7, 8, or 9
 * - Optional +91 (or 91 or 0) prefix
 * - Normalizes to standardized "+91 XXXXX XXXXX" format
 * - Rejects invalid numbers with specific inline error message
 */

export interface PhoneValidationResult {
  isValid: boolean;
  normalized: string;       // e.g. "+91 98765 43210"
  normalizedCompact: string;// e.g. "+919876543210"
  phone10: string;          // e.g. "9876543210"
  error?: string;
}

export function validateAndNormalizeIndianPhone(phone?: string | null): PhoneValidationResult {
  if (!phone || typeof phone !== 'string' || !phone.trim()) {
    return {
      isValid: false,
      normalized: '',
      normalizedCompact: '',
      phone10: '',
      error: 'Phone number is required.'
    };
  }

  const trimmed = phone.trim();

  // Strip formatting spaces, hyphens, parentheses, dots
  let cleaned = trimmed.replace(/[\s\-\(\)\.]/g, '');

  // Strip leading +
  if (cleaned.startsWith('+')) {
    cleaned = cleaned.substring(1);
  }

  // Handle prefixes: "91" (12 digits total), "091" (13 digits), "0" (11 digits)
  if (cleaned.startsWith('091') && cleaned.length === 13) {
    cleaned = cleaned.substring(3);
  } else if (cleaned.startsWith('91') && cleaned.length === 12) {
    cleaned = cleaned.substring(2);
  } else if (cleaned.startsWith('0') && cleaned.length === 11) {
    cleaned = cleaned.substring(1);
  }

  // Check for non-digit characters
  if (!/^\d+$/.test(cleaned)) {
    return {
      isValid: false,
      normalized: trimmed,
      normalizedCompact: trimmed,
      phone10: cleaned.replace(/\D/g, ''),
      error: 'Phone number can only contain digits and an optional +91 country code.'
    };
  }

  // Check length
  if (cleaned.length < 10) {
    return {
      isValid: false,
      normalized: trimmed,
      normalizedCompact: trimmed,
      phone10: cleaned,
      error: `Phone number is incomplete (${cleaned.length}/10 digits). Enter a 10-digit mobile number.`
    };
  }

  if (cleaned.length > 10) {
    return {
      isValid: false,
      normalized: trimmed,
      normalizedCompact: trimmed,
      phone10: cleaned,
      error: `Phone number has too many digits (${cleaned.length}). Enter a 10-digit mobile number starting with 6-9.`
    };
  }

  // Check first digit: must be 6, 7, 8, or 9
  const firstDigit = cleaned[0];
  if (!['6', '7', '8', '9'].includes(firstDigit)) {
    return {
      isValid: false,
      normalized: trimmed,
      normalizedCompact: trimmed,
      phone10: cleaned,
      error: `Invalid starting digit '${firstDigit}'. Indian mobile numbers must start with 6, 7, 8, or 9.`
    };
  }

  const normalized = `+91 ${cleaned.slice(0, 5)} ${cleaned.slice(5)}`;
  const normalizedCompact = `+91${cleaned}`;

  return {
    isValid: true,
    normalized,
    normalizedCompact,
    phone10: cleaned
  };
}

/**
 * Quick boolean checker for phone validity.
 */
export function isValidIndianPhone(phone?: string | null): boolean {
  return validateAndNormalizeIndianPhone(phone).isValid;
}

/**
 * Normalizes phone number to "+91 XXXXX XXXXX" if valid; returns original trimmed string if invalid.
 */
export function normalizeIndianPhone(phone?: string | null): string {
  const res = validateAndNormalizeIndianPhone(phone);
  return res.isValid ? res.normalized : (phone || '').trim();
}
