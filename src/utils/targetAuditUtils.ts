import { Lead, Staff } from '../types';
import { BranchTargetConfig, DEFAULT_BRANCH_TARGETS } from '../components/BranchesView';
import {
  calculateBranchEmployeeTargetSum,
  EmployeeTargetConfig,
  getBranchStaff,
  getMonthsForTargetPeriod,
  isAccountStaff,
  resolveEmployeeTarget,
  scaleBranchTargetForPeriod,
} from '../services/targetService';
import { STAFF_BRANCH_MAP, getLeadBranch, isBookingConfirmed } from '../leadRouting';
import { isCancelledBookingRecord } from './accountantBookingUtils';
import { resolveOfficialAgreementValue } from './bookingAgreementUtils';
import { resolveBookingSubmittedAt } from './bookingDatesUtils';

export interface AuditedEmployeeTargetPerformance {
  staffId: string;
  staffName: string;
  branch: string;
  role: string;
  periodKey: string;
  target: EmployeeTargetConfig;
  assignedSalesTarget: number;
  assignedRevenueTarget: number;
  assignedBookingUnitsTarget: number;
  assignedSiteVisitsTarget: number;
  confirmedBookingsCount: number;
  actualRevenueAgreementValue: number;
  achievementPercentage: number;
}

export interface AuditedBranchTargetPerformance {
  branchName: string;
  periodKey: string;
  officialBranchTarget: BranchTargetConfig;
  employeeSumSalesTarget: number;
  employeeSumRevenueTarget: number;
  employeeSumBookingUnitsTarget: number;
  employeeSumSiteVisitsTarget: number;
  employeeCount: number;
  confirmedBookingsCount: number;
  actualRevenueAgreementValue: number;
  achievementPercentage: number;
  employees: AuditedEmployeeTargetPerformance[];
}

export interface AuditedOverallTargetReport {
  periodKey: string;
  totalBranchSalesTarget: number;
  totalEmployeeSalesTarget: number;
  totalConfirmedBookings: number;
  totalActualRevenueAgreementValue: number;
  overallAchievementPercentage: number;
  branches: AuditedBranchTargetPerformance[];
}

export const STANDARD_AUDIT_BRANCHES = ['Boisar', 'Virar', 'Palghar', 'Saphale'] as const;

export function resolveStaffCanonicalBranch(staff: Partial<Staff> | null | undefined): string {
  if (!staff) return 'Palghar';
  if (staff.id && STAFF_BRANCH_MAP[staff.id]) {
    return STAFF_BRANCH_MAP[staff.id];
  }
  const raw = String(staff.location || (staff as any).branch || '').trim();
  const lower = raw.toLowerCase();
  if (lower.includes('boisar')) return 'Boisar';
  if (lower.includes('virar')) return 'Virar';
  if (lower.includes('palghar')) return 'Palghar';
  if (lower.includes('saphale')) return 'Saphale';
  if (lower.includes('head office') || lower === 'hq') return 'Head Office';
  return raw || 'Palghar';
}

function toIstYearMonth(dateVal: unknown): string | null {
  if (!dateVal) return null;
  const str = String(dateVal).trim();
  if (/^\d{4}-\d{2}/.test(str)) return str.slice(0, 7);
  const d = new Date(str);
  if (Number.isNaN(d.getTime())) return null;
  try {
    return new Intl.DateTimeFormat('en-CA', {
      timeZone: 'Asia/Kolkata',
      year: 'numeric',
      month: '2-digit',
    }).format(d);
  } catch {
    return d.toISOString().slice(0, 7);
  }
}

export function doesLeadBookingMatchStaff(lead: Partial<Lead> | any, staff: Partial<Staff>): boolean {
  if (!lead || !staff) return false;
  if (staff.id) {
    if (lead.assignedStaffId === staff.id || lead.salesExecutiveStaffId === staff.id) {
      return true;
    }
  }
  const staffNameLower = String(staff.name || '').trim().toLowerCase();
  if (!staffNameLower) return false;

  const candidates = [
    lead.bookedBySales,
    lead.salesExecutiveName,
    lead.assignedTo,
  ]
    .map((v) => String(v || '').trim().toLowerCase())
    .filter(Boolean);

  return candidates.includes(staffNameLower);
}

/**
 * Computes audited employee-wise, branch-wise, and overall target & Agreement-Value revenue achievement
 * metrics using actual CRM booking records (excluding cancelled/rejected/unapproved deals).
 */
export function computeBranchAndEmployeeTargetReport(params: {
  leads: Lead[];
  staffList: Staff[];
  employeeTargetsMap: Record<string, any>;
  branchTargetsMap?: Record<string, BranchTargetConfig>;
  periodKey?: string;
  filterByPeriod?: boolean;
}): AuditedOverallTargetReport {
  const now = new Date();
  const periodKey = params.periodKey || `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
  const filterByPeriod = Boolean(params.filterByPeriod);
  const monthsList = getMonthsForTargetPeriod(periodKey) || [periodKey];
  const monthsSet = new Set(monthsList);

  const branchTargetsMap = params.branchTargetsMap || {};
  const leads = Array.isArray(params.leads) ? params.leads : [];
  const staffList = Array.isArray(params.staffList) ? params.staffList : [];

  const confirmedActiveBookings = leads.filter((l) => {
    if (!l || isCancelledBookingRecord(l)) return false;
    const appStatus = String(l.bookingApprovalStatus || '').toLowerCase().trim();
    if (appStatus === 'rejected') return false;
    if (!isBookingConfirmed(l)) return false;

    if (!filterByPeriod) return true;
    const bDate = resolveBookingSubmittedAt(l) || l.bookedAt || l.bookingApprovalRequestedAt || l.createdDate || l.createdAt;
    const ym = toIstYearMonth(bDate);
    return Boolean(ym && monthsSet.has(ym));
  });

  const branches: AuditedBranchTargetPerformance[] = STANDARD_AUDIT_BRANCHES.map((branchName) => {
    const branchStaff = getBranchStaff(branchName, staffList).filter((s) => !isAccountStaff(s));

    const employees: AuditedEmployeeTargetPerformance[] = branchStaff.map((staff) => {
      const target = resolveEmployeeTarget(staff, params.employeeTargetsMap, periodKey);
      const staffBookings = confirmedActiveBookings.filter((l) => doesLeadBookingMatchStaff(l, staff));
      const actualRevenueAgreementValue = staffBookings.reduce(
        (sum, l) => sum + resolveOfficialAgreementValue(l),
        0
      );
      const assignedSalesTarget = Number(target.salesTarget ?? target.revenueTarget ?? 0) || 0;
      const assignedRevenueTarget = Number(target.cashCollectionsTarget ?? Math.round(assignedSalesTarget * 0.3)) || 0;
      const achievementPercentage =
        assignedSalesTarget > 0 ? Math.round((actualRevenueAgreementValue / assignedSalesTarget) * 100) : 0;

      return {
        staffId: staff.id,
        staffName: staff.name,
        branch: resolveStaffCanonicalBranch(staff),
        role: staff.designation || staff.role,
        periodKey,
        target,
        assignedSalesTarget,
        assignedRevenueTarget,
        assignedBookingUnitsTarget: target.bookingUnitsTarget || 0,
        assignedSiteVisitsTarget: target.siteVisitsTarget || 0,
        confirmedBookingsCount: staffBookings.length,
        actualRevenueAgreementValue,
        achievementPercentage,
      };
    });

    const empSum = calculateBranchEmployeeTargetSum(branchName, staffList, params.employeeTargetsMap, periodKey);
    const storedBranchCfg = branchTargetsMap[branchName];
    const baseBranchTarget = storedBranchCfg || {
      svTarget: empSum.totalSiteVisitsTarget || DEFAULT_BRANCH_TARGETS[branchName]?.svTarget || 45,
      bookingTarget: empSum.totalBookingUnitsTarget || DEFAULT_BRANCH_TARGETS[branchName]?.bookingTarget || 10,
      salesTarget: empSum.totalSalesTarget || DEFAULT_BRANCH_TARGETS[branchName]?.salesTarget || 45000000,
      revenueTarget: empSum.totalRevenueTarget || DEFAULT_BRANCH_TARGETS[branchName]?.revenueTarget || 13500000,
    };
    const officialBranchTarget = scaleBranchTargetForPeriod(baseBranchTarget, periodKey);

    const branchBookings = confirmedActiveBookings.filter((l) => {
      const b = getLeadBranch(l, staffList).toLowerCase();
      return b === branchName.toLowerCase() || b.includes(branchName.toLowerCase());
    });
    const actualRevenueAgreementValue = branchBookings.reduce(
      (sum, l) => sum + resolveOfficialAgreementValue(l),
      0
    );
    const denom = officialBranchTarget.salesTarget || empSum.totalSalesTarget || 0;
    const achievementPercentage = denom > 0 ? Math.round((actualRevenueAgreementValue / denom) * 100) : 0;

    return {
      branchName,
      periodKey,
      officialBranchTarget,
      employeeSumSalesTarget: empSum.totalSalesTarget,
      employeeSumRevenueTarget: empSum.totalRevenueTarget,
      employeeSumBookingUnitsTarget: empSum.totalBookingUnitsTarget,
      employeeSumSiteVisitsTarget: empSum.totalSiteVisitsTarget,
      employeeCount: employees.length,
      confirmedBookingsCount: branchBookings.length,
      actualRevenueAgreementValue,
      achievementPercentage,
      employees,
    };
  });

  const totalBranchSalesTarget = branches.reduce((acc, b) => acc + (b.officialBranchTarget.salesTarget || 0), 0);
  const totalEmployeeSalesTarget = branches.reduce((acc, b) => acc + b.employeeSumSalesTarget, 0);
  const totalActualRevenueAgreementValue = confirmedActiveBookings.reduce(
    (acc, l) => acc + resolveOfficialAgreementValue(l),
    0
  );
  const denom = totalBranchSalesTarget || totalEmployeeSalesTarget || 0;
  const overallAchievementPercentage =
    denom > 0 ? Math.round((totalActualRevenueAgreementValue / denom) * 100) : 0;

  return {
    periodKey,
    totalBranchSalesTarget,
    totalEmployeeSalesTarget,
    totalConfirmedBookings: confirmedActiveBookings.length,
    totalActualRevenueAgreementValue,
    overallAchievementPercentage,
    branches,
  };
}
