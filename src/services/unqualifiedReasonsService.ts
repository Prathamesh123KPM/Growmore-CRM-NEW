export const DEFAULT_UNQUALIFIED_REASONS = [
  'Budget does not match',
  'Location mismatch',
  'Looking for a smaller apartment',
  'Looking for a larger apartment',
  'False enquiry',
  'Possession dates don\'t match',
  'Invalid customer contact number',
  'Customer already booked property in past with us',
  'Booked with competitor',
  'Not answering / responding',
  'Not interested',
  'Is a Channel Partner',
  'Duplicate Customer',
  'Requirement for lower floors'
];

export function getStoredUnqualifiedReasons(): string[] {
  try {
    const saved = localStorage.getItem('growmore_crm_unqualified_reasons_v1');
    if (saved) return JSON.parse(saved);
  } catch {}
  return DEFAULT_UNQUALIFIED_REASONS;
}
