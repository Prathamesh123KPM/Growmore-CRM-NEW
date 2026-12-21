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
