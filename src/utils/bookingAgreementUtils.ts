import { Lead } from '../types';
import { formatINR, parseRupees } from './formatUtils';

/**
 * Parses an agreement value / deal value into numeric whole rupees.
 * Handles numbers, objects ({ amount: 3500000 }, { value: 4500000 }), ranges, "1.5 Cr", "45 L", and plain strings.
 */
export function parseOfficialAgreementRupees(val?: string | number | any): number {
  if (!val) return 0;
  if (typeof val === 'number') {
    if (!Number.isFinite(val)) return 0;
    if (val >= 100000) return val;
    if (val > 0 && val < 100) return val * 100000;
    return val;
  }
  if (typeof val === 'object') {
    const candidate =
      val.amount ??
      val.value ??
      val.val ??
      val.dealValue ??
      val.agreementValue ??
      val.bookingValue ??
      val.numeric ??
      val.number ??
      val.rupees ??
      val.inr ??
      val.raw ??
      val.budget;
    if (candidate !== undefined && candidate !== null) {
      return parseOfficialAgreementRupees(candidate);
    }
    return 0;
  }

  const s = String(val).trim().toLowerCase();
  if (!s || s === '—' || s === '-' || s === 'n/a' || s.includes('[object') || s.includes('object]')) {
    return 0;
  }

  // Range format like "₹25 L - ₹45 L"
  if (s.includes('-')) {
    const parts = s.split('-');
    const minVal = parseOfficialAgreementRupees(parts[0]);
    const maxVal = parseOfficialAgreementRupees(parts[1]);
    if (minVal > 0 && maxVal > 0) return Math.round((minVal + maxVal) / 2);
    if (minVal > 0) return minVal;
    if (maxVal > 0) return maxVal;
  }

  if (s.includes('cr')) {
    const num = parseFloat(s.replace(/[^0-9.]/g, '')) || 0;
    return Math.round(num * 10000000);
  }

  if (s.includes('l') || s.includes('lac') || s.includes('lakh')) {
    const num = parseFloat(s.replace(/[^0-9.]/g, '')) || 0;
    return Math.round(num * 100000);
  }

  const parsed = parseRupees(s);
  if (parsed >= 100000) return parsed;
  if (parsed > 0 && parsed < 100) return parsed * 100000;
  return parsed > 0 ? parsed : 0;
}

/**
 * Extracts All-Inclusive Value strictly for separate reference display (never for revenue/agreement totals).
 */
export function extractAllInclusiveValueDisplay(record: any): string {
  if (!record || typeof record !== 'object') return '';
  const raw = record.allInclusiveValue ?? record.allInclusivePackage ?? '';
  const str = String(raw).trim();
  if (!str || str === '—' || str === '-' || str.toLowerCase() === 'n/a') return '';
  return str;
}

function isNonEmptyAgreementCandidate(val: unknown): boolean {
  if (val === null || val === undefined) return false;
  if (typeof val === 'number') return Number.isFinite(val) && val > 0;
  if (typeof val === 'object') return true;
  const s = String(val).trim();
  if (!s || s === '—' || s === '-' || s.toLowerCase() === 'n/a' || s.includes('[object')) {
    return false;
  }
  return true;
}

/**
 * Resolves the raw Agreement Value (Official Property Cost) for active and historical records.
 * - Strictly excludes All-Inclusive Value (`allInclusivePackage` / `allInclusiveValue`).
 * - Recovers historical records where a prior bug copied `allInclusivePackage` into `bookingAgreementValue`
 *   while `basicPropertyCost` held the true base property cost.
 */
export function resolveOfficialAgreementValueRaw(record: any): unknown {
  if (!record || typeof record !== 'object') return undefined;

  const allIncDisplay = extractAllInclusiveValueDisplay(record);
  const allIncNum = allIncDisplay ? parseOfficialAgreementRupees(allIncDisplay) : 0;
  const basicRaw = record.basicPropertyCost;
  const basicNum = isNonEmptyAgreementCandidate(basicRaw) ? parseOfficialAgreementRupees(basicRaw) : 0;
  const hasExplicitAgreementTag = record.agreementValueSource === 'explicit_agreement_value';

  const isHistoricallyPollutedByAllInclusive = (cand: unknown): boolean => {
    if (!isNonEmptyAgreementCandidate(cand)) return false;
    if (hasExplicitAgreementTag) return false;
    const s = String(cand).trim();
    if (!allIncDisplay) return false;

    if (basicNum > 0 && basicNum !== allIncNum) {
      const candNum = parseOfficialAgreementRupees(cand);
      if (s.toLowerCase() === allIncDisplay.toLowerCase() || (candNum > 0 && candNum === allIncNum)) {
        return true;
      }
    }
    if (/all[\s-]*inclusive/i.test(s) && basicNum > 0) {
      return true;
    }
    return false;
  };

  const candidates = [
    record.bookingAgreementValue,
    record.agreementValue,
    typeof record.bookingValue === 'string' && record.bookingValue.includes('-') ? undefined : record.bookingValue,
  ];

  for (const cand of candidates) {
    if (isNonEmptyAgreementCandidate(cand) && !isHistoricallyPollutedByAllInclusive(cand)) {
      return cand;
    }
  }

  if (isNonEmptyAgreementCandidate(basicRaw)) {
    return basicRaw;
  }

  if (isNonEmptyAgreementCandidate(record.propertyValue)) {
    return record.propertyValue;
  }

  // Only allow non-range budget if it doesn't mirror All-Inclusive Value
  const rawBudget = record.budget;
  const isRangeBudget = typeof rawBudget === 'string' && rawBudget.includes('-');
  if (!isRangeBudget && isNonEmptyAgreementCandidate(rawBudget) && !isHistoricallyPollutedByAllInclusive(rawBudget)) {
    return rawBudget;
  }

  return undefined;
}

/**
 * Resolves the official Agreement Value (Property Cost) in whole rupees.
 * Serves as the single source of truth for primary property cost displays, revenue calculations,
 * branch performance, target achievement, and all CRM reports.
 */
export function resolveOfficialAgreementValue(record?: Partial<Lead> | Record<string, any> | null): number {
  if (!record || typeof record !== 'object') return 0;
  const raw = resolveOfficialAgreementValueRaw(record);
  if (raw === undefined) return 0;
  const parsed = parseOfficialAgreementRupees(raw);
  return parsed > 0 ? parsed : 0;
}

/**
 * Formats the official Agreement Value (Property Cost) for primary display.
 */
export function formatOfficialAgreementValue(record?: Partial<Lead> | Record<string, any> | null): string {
  const num = resolveOfficialAgreementValue(record);
  return num > 0 ? formatINR(num) : '—';
}

/**
 * Calculates brokerage/commission revenue strictly from Agreement Value and percentage,
 * never from All-Inclusive Value.
 */
export function computeRevenueFromAgreementValue(
  agreementValueInput: unknown,
  brokeragePercentInput: unknown
): number {
  const agVal =
    agreementValueInput && typeof agreementValueInput === 'object'
      ? resolveOfficialAgreementValue(agreementValueInput)
      : parseOfficialAgreementRupees(agreementValueInput);
  const pct = parseFloat(String(brokeragePercentInput ?? '').replace(/[^0-9.]/g, '')) || 0;
  if (agVal <= 0 || pct <= 0) return 0;
  return Math.round((agVal * pct) / 100);
}
