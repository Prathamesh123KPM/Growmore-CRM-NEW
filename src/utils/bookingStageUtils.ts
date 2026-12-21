import { Lead } from '../types';

export const EXISTING_BOOKING_STAGE_OPTIONS = [
  'Confirmed',
  'Tentative Confirm',
  'Token Paid',
] as const;

export const NEW_BOOKING_STAGE_OFFER_OPTIONS = [
  'Growmore Offer',
  'Developer Offer',
] as const;

export const ALL_BOOKING_STAGE_OPTIONS = [
  ...EXISTING_BOOKING_STAGE_OPTIONS,
  ...NEW_BOOKING_STAGE_OFFER_OPTIONS,
] as const;

export type BookingStageOption = typeof ALL_BOOKING_STAGE_OPTIONS[number];

export function isBookingOfferStage(value?: string | null): boolean {
  const clean = String(value || '').trim().toLowerCase();
  return clean === 'growmore offer' || clean === 'developer offer';
}

export function normalizeBookingStageOption(value?: string | null): string {
  const clean = String(value || '').trim();
  const lower = clean.toLowerCase();
  if (!clean) return 'Confirmed';
  if (lower === 'growmore offer' || lower === 'growmore') return 'Growmore Offer';
  if (lower === 'developer offer' || lower === 'developer') return 'Developer Offer';
  if (lower === 'tentative' || lower === 'tentative confirm' || lower === 'tentative booking') {
    return 'Tentative Confirm';
  }
  if (lower === 'token paid') return 'Token Paid';
  if (lower === 'confirmed' || lower === 'confirmed booking' || lower === 'approved') {
    return 'Confirmed';
  }
  return clean;
}

/**
 * Resolves the selected booking stage / offer category from a Lead or Booking item
 * without losing explicit Growmore Offer / Developer Offer selections after Admin approval.
 */
export function resolveLeadBookingStage(record?: Partial<Lead> | any | null): string {
  if (!record) return 'Confirmed';

  const candidates = [
    record.bookingOfferCategory,
    record.bookingStage,
    record.bookingConfirmationStage,
    record.bookingStatus,
    record.stage,
  ];

  for (const cand of candidates) {
    const clean = String(cand || '').trim();
    if (!clean) continue;
    const lower = clean.toLowerCase();
    if (lower === 'growmore offer') return 'Growmore Offer';
    if (lower === 'developer offer') return 'Developer Offer';
  }

  for (const cand of candidates) {
    const clean = String(cand || '').trim();
    if (!clean) continue;
    const lower = clean.toLowerCase();
    if (lower === 'tentative' || lower === 'tentative confirm') return 'Tentative Confirm';
    if (lower === 'token paid') return 'Token Paid';
    if (lower === 'confirmed') return 'Confirmed';
  }

  const appSt = String(record.bookingApprovalStatus || '').toLowerCase().trim();
  if (appSt === 'cancelled' || appSt === 'rejected' || String(record.status || '').toLowerCase().trim() === 'booking cancelled') {
    return 'Cancelled';
  }
  if (appSt === 'pending approval' || appSt === 'pending') {
    return 'Pending Admin Approval';
  }

  return 'Confirmed';
}

/**
 * Builds canonical database fields when creating or editing a booking stage selection.
 * Keeps existing 'Tentative' / 'Confirmed' semantics untouched while persisting Offer categories cleanly.
 */
export function buildBookingStageFields(
  selectedStage?: string | null
): {
  bookingStage: string;
  bookingStatus: string;
  bookingConfirmationStage: 'Tentative' | 'Confirmed' | 'Growmore Offer' | 'Developer Offer' | string;
  bookingOfferCategory?: string;
} {
  const normalized = normalizeBookingStageOption(selectedStage);
  if (normalized === 'Tentative Confirm') {
    return {
      bookingStage: 'Tentative Confirm',
      bookingStatus: 'Tentative Confirm',
      bookingConfirmationStage: 'Tentative',
      bookingOfferCategory: undefined,
    };
  }
  if (normalized === 'Growmore Offer' || normalized === 'Developer Offer') {
    return {
      bookingStage: normalized,
      bookingStatus: normalized,
      bookingConfirmationStage: normalized,
      bookingOfferCategory: normalized,
    };
  }
  if (normalized === 'Token Paid') {
    return {
      bookingStage: 'Token Paid',
      bookingStatus: 'Token Paid',
      bookingConfirmationStage: 'Confirmed',
      bookingOfferCategory: undefined,
    };
  }
  return {
    bookingStage: 'Confirmed',
    bookingStatus: 'Confirmed',
    bookingConfirmationStage: 'Confirmed',
    bookingOfferCategory: undefined,
  };
}

/**
 * Checks if a lead/booking matches a selected stage filter (including Confirmed, Tentative, Cancelled, Growmore Offer, Developer Offer).
 */
export function matchesBookingStageFilter(
  record: any,
  filterValue?: string | null
): boolean {
  const cleanFilter = String(filterValue || '').trim();
  if (!cleanFilter || cleanFilter === 'All' || cleanFilter === 'All Bookings') {
    return true;
  }

  const filterLower = cleanFilter.toLowerCase();
  const stageText = String(record?.stage || '').toLowerCase();
  const resolvedStage = resolveLeadBookingStage(record).toLowerCase();
  const appStatus = String(record?.bookingApprovalStatus || record?.rawLead?.bookingApprovalStatus || '').toLowerCase();
  const statusLower = String(record?.status || record?.rawLead?.status || '').toLowerCase();
  const isCancelled =
    stageText.includes('cancel') ||
    appStatus === 'cancelled' ||
    appStatus === 'rejected' ||
    statusLower === 'booking cancelled' ||
    Boolean(record?.isCancelled || record?.cancelledAt || record?.rawLead?.cancelledAt);

  if (filterLower === 'cancel' || filterLower === 'cancelled') {
    return isCancelled;
  }
  if (filterLower === 'growmore offer') {
    return !isCancelled && (resolvedStage === 'growmore offer' || stageText.includes('growmore offer'));
  }
  if (filterLower === 'developer offer') {
    return !isCancelled && (resolvedStage === 'developer offer' || stageText.includes('developer offer'));
  }
  if (filterLower === 'token paid') {
    return !isCancelled && (resolvedStage === 'token paid' || stageText.includes('token paid'));
  }
  if (filterLower === 'tentative' || filterLower === 'tentative confirm') {
    return !isCancelled && (stageText.includes('tentative') || resolvedStage === 'tentative confirm' || appStatus === 'pending approval');
  }
  if (filterLower === 'confirmed' || filterLower === 'confirmed bookings') {
    return !isCancelled && (stageText === 'confirmed' || appStatus === 'approved' || resolvedStage === 'confirmed' || isBookingOfferStage(resolvedStage));
  }

  return stageText === filterLower || resolvedStage === filterLower;
}
