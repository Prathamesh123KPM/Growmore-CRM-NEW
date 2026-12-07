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

/**
 * Intelligently extracts and normalizes a 10-digit Indian mobile number from any lead object,
 * checking lead.phone, secondary phone fields (mobile, contactNo, phone_number, etc.),
 * virtual relay emails (e.g. 9004360865@99acres.com), and notes/details.
 * Returns formatted '+91 XXXXX XXXXX' or empty string if no valid 10-digit number exists.
 * Strictly prevents bare '+91', '+91-', or partial prefixes from being returned.
 */
export function resolveLeadPhone(lead?: any): string {
  if (!lead || typeof lead !== 'object') return '';

  const cleanDigits = (val: any): string => {
    if (!val) return '';
    return String(val).replace(/\D/g, '');
  };

  const get10DigitMobile = (digits: string): string | null => {
    if (!digits) return null;
    if (digits.length === 10 && /^[6-9]/.test(digits)) return digits;
    if (digits.length === 12 && digits.startsWith('91')) {
      const last10 = digits.slice(2);
      if (/^[6-9]/.test(last10)) return last10;
    }
    if (digits.length === 11 && digits.startsWith('0')) {
      const last10 = digits.slice(1);
      if (/^[6-9]/.test(last10)) return last10;
    }
    if (digits.length > 10) {
      const last10 = digits.slice(-10);
      if (/^[6-9]/.test(last10)) return last10;
    }
    return null;
  };

  // 1. Direct phone property
  const directDigits = cleanDigits(lead.phone);
  const direct10 = get10DigitMobile(directDigits);
  if (direct10) {
    return `+91 ${direct10.slice(0, 5)} ${direct10.slice(5)}`;
  }

  // 2. Alternative phone & mobile properties
  const cntctArrFirst = Array.isArray(lead.CntctDtl) ? lead.CntctDtl[0] : lead.CntctDtl;
  const dataCntctFirst = Array.isArray(lead.data?.CntctDtl) ? lead.data.CntctDtl[0] : lead.data?.CntctDtl;
  const altCandidates = [
    lead.mobile,
    lead.contactNo,
    lead.contact_no,
    lead.contactNumber,
    lead.contact_number,
    lead.phone_no,
    lead.phoneNo,
    lead.phone_number,
    lead.phoneNumber,
    lead.mobile_no,
    lead.mobileNo,
    lead.user_mobile,
    lead.userMobile,
    lead.user_phone,
    lead.userPhone,
    lead.sender_phone,
    lead.senderPhone,
    lead.client_mobile,
    lead.clientMobile,
    lead.client_phone,
    lead.clientPhone,
    lead.customer_mobile,
    lead.customerMobile,
    lead.customer_phone,
    lead.customerPhone,
    lead.buyer_mobile,
    lead.buyerMobile,
    lead.buyer_phone,
    lead.buyerPhone,
    lead.whatsapp,
    lead.whatsapp_no,
    lead.whatsappNo,
    lead.alternatePhone,
    lead.altPhone,
    lead.Mobile,
    lead.Phone,
    cntctArrFirst?.Phone,
    cntctArrFirst?.Mobile,
    cntctArrFirst?.phone,
    cntctArrFirst?.mobile,
    lead.contact_details?.phone,
    lead.contact_details?.mobile,
    lead.contactDetails?.phone,
    lead.contactDetails?.mobile,
    lead.data?.mobile,
    lead.data?.phone,
    lead.data?.contactNo,
    lead.data?.contact_no,
    lead.data?.contactNumber,
    lead.data?.phone_no,
    lead.data?.phoneNo,
    lead.data?.phoneNumber,
    lead.data?.phone_number,
    lead.data?.user_mobile,
    lead.data?.sender_phone,
    lead.data?.client_mobile,
    lead.data?.customer_mobile,
    lead.data?.buyer_mobile,
    dataCntctFirst?.Phone,
    dataCntctFirst?.Mobile,
    lead.data?.lead_details?.phone,
    lead.data?.lead_details?.mobile,
    lead.data?.lead_details?.sender_phone
  ];

  for (const cand of altCandidates) {
    const cand10 = get10DigitMobile(cleanDigits(cand));
    if (cand10) {
      return `+91 ${cand10.slice(0, 5)} ${cand10.slice(5)}`;
    }
  }

  // 3. Extract from email (99acres forwards portal leads as <10digits>@99acres.com or user9876543210@gmail.com)
  const emailCandidates = [lead.email, lead.data?.email];
  for (const em of emailCandidates) {
    if (typeof em === 'string' && em.trim()) {
      const emailPrefixMatch = em.match(/^([6-9]\d{9})@/);
      if (emailPrefixMatch) {
        const num = emailPrefixMatch[1];
        return `+91 ${num.slice(0, 5)} ${num.slice(5)}`;
      }
      const anyEmailMatch = em.match(/[6-9]\d{9}/);
      if (anyEmailMatch) {
        const num = anyEmailMatch[0];
        return `+91 ${num.slice(0, 5)} ${num.slice(5)}`;
      }
    }
  }

  // 4. Extract from notes or enquiry comments (supports spaces/hyphens inside digits)
  const notesCandidates = [lead.notes, lead.details, lead.data?.notes, lead.data?.details];
  for (const n of notesCandidates) {
    if (typeof n === 'string' && n.trim()) {
      const match = n.match(/(?:phone|mobile|contact|cell|call|tel|wa)?[:\s\-]*((?:\+?91[\s\-]?)?[6-9](?:[\s\-]?\d){9})/i);
      if (match) {
        const num = match[1].replace(/\D/g, '').slice(-10);
        if (/^[6-9]\d{9}$/.test(num)) {
          return `+91 ${num.slice(0, 5)} ${num.slice(5)}`;
        }
      }
    }
  }

  // 5. Preserve valid international or landline numbers (e.g. +971..., +1..., +44...) if explicitly present
  for (const cand of [lead.phone, ...altCandidates]) {
    if (!cand) continue;
    const raw = String(cand).trim();
    const digits = cleanDigits(raw);
    if (digits.length >= 8 && digits.length <= 15 && !/^91\d{0,9}$/.test(digits)) {
      return raw.startsWith('+') ? `+${digits}` : digits;
    }
  }

  // If phone was literally just "+91" or invalid with < 8 digits, do NOT return "+91"!
  return '';
}
