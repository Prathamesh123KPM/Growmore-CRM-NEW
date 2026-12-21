import { formatINR, parseRupees } from './formatUtils';

export interface BookingMandatoryFieldsInput {
  carpetArea?: string | number | null;
  carpetAreaSqft?: string | number | null;
  otherCharges?: string | number | null;
  otherThings?: string | number | null;
}

export interface BookingMandatoryValidationResult {
  valid: boolean;
  carpetArea: string;
  otherCharges: string;
  errors: {
    carpetArea?: string;
    otherCharges?: string;
  };
  message: string;
}

export function extractBookingCarpetArea(record: any): string {
  if (!record || typeof record !== 'object') return '';
  const raw = record.carpetAreaSqft ?? record.carpetArea ?? record.area ?? record.sqft ?? '';
  return String(raw).trim();
}

export function extractBookingOtherCharges(record: any): string {
  if (!record || typeof record !== 'object') return '';
  const raw = record.otherCharges ?? record.otherThings ?? '';
  return String(raw).trim();
}

/**
 * Validates that mandatory Carpet Area and Other Charges / Other Things fields are filled
 * before submitting any property booking form on frontend or backend.
 */
export function validateBookingMandatoryFields(
  input: BookingMandatoryFieldsInput
): BookingMandatoryValidationResult {
  const carpetArea = String(input?.carpetAreaSqft ?? input?.carpetArea ?? '').trim();
  const otherCharges = String(input?.otherCharges ?? input?.otherThings ?? '').trim();

  const errors: { carpetArea?: string; otherCharges?: string } = {};

  if (!carpetArea) {
    errors.carpetArea = 'Carpet Area is required. Please enter the unit carpet area (e.g. 650 sq.ft.).';
  } else {
    // Reject pure numeric zero/negative entries such as "0" or "-100"
    const numericOnly = carpetArea.replace(/sq\.?\s*ft\.?/gi, '').replace(/sqft/gi, '').replace(/,/g, '').trim();
    if (/^-?\d+(\.\d+)?$/.test(numericOnly) && parseFloat(numericOnly) <= 0) {
      errors.carpetArea = 'Carpet Area must be greater than 0.';
    }
  }

  if (!otherCharges) {
    errors.otherCharges = 'Other Charges / Other Things is required. Please enter applicable charges or "Nil / ₹ 0".';
  }

  const messages = [errors.carpetArea, errors.otherCharges].filter(Boolean) as string[];
  return {
    valid: messages.length === 0,
    carpetArea,
    otherCharges,
    errors,
    message: messages.join(' '),
  };
}

/**
 * Normalizes and syncs Carpet Area & Other Charges aliases onto a booking/lead record
 * so all views, details panels, and reports display consistent values.
 */
export function applyCanonicalBookingDetailAliases<T extends Record<string, any>>(
  record: T,
  carpetArea: string,
  otherCharges: string
): T & {
  carpetAreaSqft: string;
  carpetArea: string;
  otherCharges: string;
  otherThings: string;
} {
  const cleanCarpet = String(carpetArea || '').trim();
  const cleanOther = String(otherCharges || '').trim();
  return {
    ...record,
    carpetAreaSqft: cleanCarpet,
    carpetArea: cleanCarpet,
    otherCharges: cleanOther,
    otherThings: cleanOther,
  };
}

/**
 * Determines whether a backend lead mutation / booking creation request should enforce
 * mandatory Carpet Area & Other Charges validation.
 * Enforces strictly when transitioning a lead into Booked/Booking approval or when updating/submitting booking fields.
 */
export function shouldEnforceBookingMandatoryValidationOnUpdate(
  incomingLead: any,
  existingLead?: any
): boolean {
  if (!incomingLead || typeof incomingLead !== 'object') return false;

  const stLower = String(incomingLead.status || incomingLead.stage || '').toLowerCase().trim();
  const appLower = String(incomingLead.bookingApprovalStatus || '').toLowerCase().trim();

  // Never block cancellation or pure brokerage-received status toggle on legacy historical bookings
  if (stLower === 'booking cancelled' || appLower === 'cancelled' || appLower === 'rejected') {
    return false;
  }

  const isBookingStage =
    stLower === 'booked' ||
    stLower === 'booking' ||
    stLower === 'booking done' ||
    stLower === 'bookings done' ||
    stLower === 'tentative booking' ||
    stLower === 'deal closed' ||
    stLower === 'won';

  const wasAlreadyBooked = Boolean(
    existingLead && (
      String(existingLead.status || '').toLowerCase().trim() === 'booked' ||
      String(existingLead.status || '').toLowerCase().trim() === 'booking done' ||
      String(existingLead.bookingApprovalStatus || '').toLowerCase().trim() === 'approved' ||
      String(existingLead.bookingApprovalStatus || '').toLowerCase().trim() === 'pending approval' ||
      Boolean(existingLead.bookedAt)
    )
  );

  // Newly booked lead or explicit re-submission
  if (isBookingStage && !wasAlreadyBooked) {
    return true;
  }

  // If payload explicitly provides carpet/otherCharges keys, enforce non-empty values
  if (
    'carpetAreaSqft' in incomingLead ||
    'carpetArea' in incomingLead ||
    'otherCharges' in incomingLead ||
    'otherThings' in incomingLead
  ) {
    return isBookingStage || appLower === 'pending approval' || wasAlreadyBooked;
  }

  return false;
}

export interface TokenAmountParseResult {
  valid: boolean;
  isEmpty: boolean;
  numericValue: number | null;
  formatted: string;
  error?: string;
}

function isEmptyTokenRaw(raw: unknown): boolean {
  if (raw === null || raw === undefined) return true;
  if (typeof raw === 'number') return Number.isNaN(raw);
  const str = String(raw).trim();
  return str === '' || str === '—' || str === '-' || str.toLowerCase() === 'n/a';
}

/**
 * Validates and parses numeric and decimal Token Amount entries across all booking forms and APIs.
 * Accepts numbers ("50000", 50000.75, "50,000.50", "₹ 1,00,000.25", "1.5 L", "50 K")
 * while rejecting negative or non-numeric strings without scaling small numbers up to Lakhs.
 */
export function parseTokenAmountValue(
  raw: unknown,
  options: { required?: boolean; allowZero?: boolean } = {}
): TokenAmountParseResult {
  const { required = true, allowZero = true } = options;

  if (isEmptyTokenRaw(raw)) {
    return {
      valid: !required,
      isEmpty: true,
      numericValue: null,
      formatted: '',
      ...(required
        ? { error: 'Token Amount is required. Please enter a valid amount (e.g. 50000 or 50000.50).' }
        : {}),
    };
  }

  if (typeof raw === 'number') {
    if (!Number.isFinite(raw)) {
      return {
        valid: false,
        isEmpty: false,
        numericValue: null,
        formatted: '',
        error: 'Please enter a valid numeric Token Amount.',
      };
    }
    if (raw < 0) {
      return {
        valid: false,
        isEmpty: false,
        numericValue: null,
        formatted: '',
        error: 'Token Amount cannot be negative.',
      };
    }
    if (!allowZero && raw === 0) {
      return {
        valid: false,
        isEmpty: false,
        numericValue: null,
        formatted: '',
        error: 'Token Amount must be greater than 0.',
      };
    }
    const cleanNum = Math.round(raw * 100) / 100;
    return {
      valid: true,
      isEmpty: false,
      numericValue: cleanNum,
      formatted: formatINR(cleanNum),
    };
  }

  const trimmed = String(raw).trim();
  const stripped = trimmed
    .replace(/^(?:rs\.?|inr|₹)+\s*/gi, '')
    .replace(/\b(?:rs\.?|inr)\s*/gi, '')
    .replace(/₹/g, '')
    .replace(/\/-\s*$/g, '')
    .trim();

  if (!stripped) {
    return {
      valid: !required,
      isEmpty: true,
      numericValue: null,
      formatted: '',
      ...(required
        ? { error: 'Token Amount is required. Please enter a valid amount (e.g. 50000 or 50000.50).' }
        : {}),
    };
  }

  if (stripped.startsWith('-')) {
    return {
      valid: false,
      isEmpty: false,
      numericValue: null,
      formatted: '',
      error: 'Token Amount cannot be negative.',
    };
  }

  const compactPattern = /^(?:\d[\d,]*\.?\d*|\.\d+)\s*(?:cr|crore|crores|l|lac|lakh|lakhs|k)$/i;
  const plainNumericPattern = /^(?:\d[\d,]*\.?\d*|\.\d+)$/;

  if (!compactPattern.test(stripped) && !plainNumericPattern.test(stripped)) {
    return {
      valid: false,
      isEmpty: false,
      numericValue: null,
      formatted: '',
      error: 'Please enter a valid numeric or decimal Token Amount (e.g. 50000 or 50000.50).',
    };
  }

  const parsed = parseRupees(stripped);
  if (!Number.isFinite(parsed) || Number.isNaN(parsed)) {
    return {
      valid: false,
      isEmpty: false,
      numericValue: null,
      formatted: '',
      error: 'Please enter a valid numeric Token Amount.',
    };
  }

  if (parsed < 0) {
    return {
      valid: false,
      isEmpty: false,
      numericValue: null,
      formatted: '',
      error: 'Token Amount cannot be negative.',
    };
  }

  if (!allowZero && parsed === 0) {
    return {
      valid: false,
      isEmpty: false,
      numericValue: null,
      formatted: '',
      error: 'Token Amount must be greater than 0.',
    };
  }

  const cleanNum = Math.round(parsed * 100) / 100;
  return {
    valid: true,
    isEmpty: false,
    numericValue: cleanNum,
    formatted: formatINR(cleanNum),
  };
}

/**
 * Extracts raw token amount value from a lead or booking object (checking canonical & alias keys).
 */
export function extractBookingTokenRaw(record: any): unknown {
  if (!record || typeof record !== 'object') return undefined;
  const candidates = [
    record.bookingTokenAmount,
    record.tokenAmount,
    record.tokenPaid,
    record.rawLead?.bookingTokenAmount,
    record.rawLead?.tokenAmount,
    record.rawLead?.tokenPaid,
  ];
  for (const cand of candidates) {
    if (!isEmptyTokenRaw(cand)) {
      return cand;
    }
  }
  return undefined;
}

/**
 * Returns an editable string representation of the stored token amount (or '' if unset).
 */
export function extractBookingTokenAmount(record: any): string {
  const raw = extractBookingTokenRaw(record);
  if (raw === undefined) return '';
  if (typeof raw === 'number') return String(raw);
  return String(raw).trim();
}

/**
 * Extracts exact numeric (including decimal) Token Amount value without scaling < 100 up to Lakhs.
 */
export function extractBookingTokenNumeric(record: any): number {
  const raw = extractBookingTokenRaw(record);
  if (raw === undefined) return 0;
  const parsed = parseTokenAmountValue(raw, { required: false });
  return parsed.valid && parsed.numericValue !== null ? parsed.numericValue : 0;
}

/**
 * Formats Token Amount consistently across booking details, summaries, tables, and CSV reports.
 */
export function formatBookingTokenDisplay(recordOrValue: any): string {
  const raw =
    recordOrValue && typeof recordOrValue === 'object'
      ? extractBookingTokenRaw(recordOrValue)
      : recordOrValue;
  if (isEmptyTokenRaw(raw)) return '—';
  const parsed = parseTokenAmountValue(raw, { required: false });
  if (parsed.valid && parsed.numericValue !== null) {
    return parsed.formatted;
  }
  return String(raw).trim() || '—';
}

/**
 * Persists both formatted (`bookingTokenAmount`) and numeric (`tokenAmount`) fields without clearing existing values on invalid input.
 */
export function applyCanonicalTokenAmountFields<T extends Record<string, any>>(
  record: T,
  tokenInput: unknown
): T & { bookingTokenAmount?: string; tokenAmount?: number } {
  const parsed = parseTokenAmountValue(tokenInput, { required: false });
  if (!parsed.valid || parsed.numericValue === null) {
    return record;
  }
  return {
    ...record,
    bookingTokenAmount: parsed.formatted,
    tokenAmount: parsed.numericValue,
  };
}

/**
 * Prevents accidental reset or overwriting of stored Token Amount during partial lead/booking updates,
 * approvals, or edits where Token Amount was omitted or left unchanged.
 */
export function preserveBookingTokenAmountOnMerge<T extends Record<string, any>>(
  existingLead: Record<string, any> | null | undefined,
  incomingLead: T
): T {
  if (!incomingLead || typeof incomingLead !== 'object') return incomingLead;

  const incomingStatus = String(incomingLead.status || incomingLead.stage || '').toLowerCase().trim();
  const isUnbookedReset =
    !incomingLead.bookingApprovalStatus &&
    !incomingLead.bookedAt &&
    !['booked', 'booking', 'booking done', 'bookings done', 'deal closed', 'won', 'booking cancelled'].includes(incomingStatus);

  const incomingRaw = extractBookingTokenRaw(incomingLead);
  if (incomingRaw !== undefined) {
    const parsedIncoming = parseTokenAmountValue(incomingRaw, { required: false });
    if (parsedIncoming.valid && parsedIncoming.numericValue !== null) {
      return applyCanonicalTokenAmountFields(incomingLead, parsedIncoming.numericValue);
    }
  }

  if (existingLead && !isUnbookedReset) {
    const existingRaw = extractBookingTokenRaw(existingLead);
    if (existingRaw !== undefined) {
      const parsedExisting = parseTokenAmountValue(existingRaw, { required: false });
      if (parsedExisting.valid && parsedExisting.numericValue !== null) {
        return {
          ...incomingLead,
          bookingTokenAmount: parsedExisting.formatted,
          tokenAmount: parsedExisting.numericValue,
        };
      }
      return {
        ...incomingLead,
        ...(existingLead.bookingTokenAmount !== undefined ? { bookingTokenAmount: existingLead.bookingTokenAmount } : {}),
        ...(existingLead.tokenAmount !== undefined ? { tokenAmount: existingLead.tokenAmount } : {}),
      };
    }
  }

  return incomingLead;
}

/**
 * Validates token fields in API payloads when present (or required during booking submission).
 */
export function validateBookingTokenFieldsIfPresent(
  payload: any,
  options: { required?: boolean } = {}
): TokenAmountParseResult {
  if (!payload || typeof payload !== 'object') {
    return parseTokenAmountValue(undefined, { required: options.required ?? false });
  }
  const hasExplicitTokenKey =
    'bookingTokenAmount' in payload ||
    'tokenAmount' in payload ||
    'tokenPaid' in payload;
  const raw =
    payload.bookingTokenAmount ??
    payload.tokenAmount ??
    payload.tokenPaid;
  return parseTokenAmountValue(raw, {
    required: options.required ? true : hasExplicitTokenKey && !isEmptyTokenRaw(raw),
  });
}
