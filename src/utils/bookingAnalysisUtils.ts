import { Lead, Staff } from '../types';
import { getLeadBranch, isBookingConfirmed, isAdminStaff, parseAgreementValue } from '../leadRouting';
import { isLeadBookingConfirmed } from '../services/crmMetricsService';
import { getBookingRevenue, parseRupees } from './formatUtils';
import { resolveOfficialAgreementValue } from './bookingAgreementUtils';
import { formatUtcToAsiaKolkata, getAsiaKolkataYMD, getAsiaKolkataYesterdayYMD } from './metaTimestampUtils';
import { parseDateSafe } from './dateUtils';
import { isCancelledBookingRecord } from './accountantBookingUtils';
import { matchesBookingStageFilter } from './bookingStageUtils';

export interface BookingAnalysisFilterOptions {
  branchFilter?: string;
  employeeFilter?: string;
  projectFilter?: string;
  sourceFilter?: string;
  bookingStatusFilter?: string;
  dateFilterOption?: string;
  customStartDate?: string;
  customEndDate?: string;
}

export type BookingAnalysisStatus = 'Confirmed' | 'Tentative' | 'Cancelled';

export function normalizeBranchLabel(branch?: string | null): string {
  const raw = String(branch || '').trim();
  if (!raw) return 'Unassigned';
  const lower = raw.toLowerCase();
  if (lower.includes('boisar')) return 'Boisar';
  if (lower.includes('palghar')) return 'Palghar';
  if (lower.includes('virar')) return 'Virar';
  if (lower.includes('saphale')) return 'Saphale';
  if (lower.includes('head office') || lower === 'head' || lower === 'hq' || lower.includes('company hq')) {
    return 'Head Office';
  }
  return raw;
}

export function resolveStaffBranchLabel(staff: Partial<Staff>): string {
  const raw = (staff as any)?.branch || staff?.location || 'Head Office';
  return normalizeBranchLabel(raw);
}

export function resolveBookingRecordBranch(lead: Partial<Lead>, staffList: Staff[] = []): string {
  const resolved = getLeadBranch(lead, staffList);
  return normalizeBranchLabel(resolved);
}

export function classifyBookingAnalysisStatus(lead: Partial<Lead>): BookingAnalysisStatus | null {
  if (!lead) return null;
  if (
    isCancelledBookingRecord(lead) ||
    lead.bookingApprovalStatus === 'Rejected'
  ) {
    return 'Cancelled';
  }
  if (isLeadBookingConfirmed(lead as Lead) || isBookingConfirmed(lead as Lead)) {
    return 'Confirmed';
  }
  if (
    lead.bookingApprovalStatus === 'Pending Approval' ||
    (lead.bookingApprovalStatus as string) === 'Pending' ||
    lead.status === 'Opportunity'
  ) {
    return 'Tentative';
  }
  return null;
}

function normalizeSourceEquivalence(leadSource?: string, filterSource?: string): boolean {
  if (!filterSource || filterSource === 'All') return true;
  const l = (leadSource || '').toLowerCase().trim();
  const f = filterSource.toLowerCase().trim();
  if (l === f) return true;
  const isMetaFilter = f.includes('facebook') || f.includes('meta') || f.includes('fb') || f.includes('instagram');
  const isMetaLead = l.includes('facebook') || l.includes('meta') || l.includes('fb') || l.includes('instagram');
  if (isMetaFilter && isMetaLead) return true;
  if (f.includes('google') && l.includes('google')) return true;
  if ((f.includes('walk-in') || f.includes('walkin')) && (l.includes('walk-in') || l.includes('walkin') || l.includes('direct'))) return true;
  return false;
}

export function matchesEmployeeSelection(
  lead: Partial<Lead>,
  employeeFilter: string | undefined,
  staffList: Staff[] = []
): boolean {
  if (!employeeFilter || employeeFilter === 'All') return true;
  const filterLower = employeeFilter.trim().toLowerCase();
  const targetStaff = staffList.find(
    s => s.id === employeeFilter || s.name.trim().toLowerCase() === filterLower
  );

  if (lead.assignedStaffId && targetStaff && lead.assignedStaffId === targetStaff.id) return true;
  if (lead.assignedStaffId && lead.assignedStaffId === employeeFilter) return true;

  const assignedName = (lead.assignedTo || lead.salesExecutiveName || '').trim().toLowerCase();
  if (!assignedName) return false;
  if (targetStaff) {
    const tName = targetStaff.name.trim().toLowerCase();
    return assignedName === tName || assignedName.includes(tName) || tName.includes(assignedName);
  }
  return assignedName === filterLower || assignedName.includes(filterLower);
}

export function matchesBranchSelection(
  lead: Partial<Lead>,
  branchFilter: string | undefined,
  staffList: Staff[] = []
): boolean {
  if (!branchFilter || branchFilter === 'All') return true;
  const targetBranch = normalizeBranchLabel(branchFilter).toLowerCase();
  const resolved = resolveBookingRecordBranch(lead, staffList).toLowerCase();
  if (resolved === targetBranch || resolved.includes(targetBranch) || targetBranch.includes(resolved)) {
    return true;
  }

  // Fallback check directly against assigned executive's configured branch/location
  const assignedStaff = staffList.find(
    s =>
      (lead.assignedStaffId && s.id === lead.assignedStaffId) ||
      (lead.assignedTo && s.name.trim().toLowerCase() === lead.assignedTo.trim().toLowerCase())
  );
  if (assignedStaff) {
    const staffBranch = resolveStaffBranchLabel(assignedStaff).toLowerCase();
    return staffBranch === targetBranch || staffBranch.includes(targetBranch);
  }
  return false;
}

export function resolveBookingSystemDateYMDIST(
  lead: Partial<Lead> | any,
  now: Date = new Date()
): string | null {
  if (!lead) return null;
  const rawTs =
    lead.bookingApprovedAt ||
    lead.bookingSubmittedAt ||
    lead.bookingApprovalRequestedAt ||
    lead.bookedAt ||
    lead.cancelledAt ||
    lead.updatedAt ||
    lead.createdAt ||
    lead.created_time ||
    lead.createdDate;
  if (!rawTs) return null;
  const str = String(rawTs).trim();
  if (!str) return null;
  if (/^\d{4}-\d{2}-\d{2}$/.test(str)) {
    return str;
  }
  try {
    const formatted = formatUtcToAsiaKolkata(str);
    if (formatted?.istDateStr && /^\d{4}-\d{2}-\d{2}$/.test(formatted.istDateStr)) {
      return formatted.istDateStr;
    }
  } catch {}
  const parsed = parseDateSafe(str);
  if (parsed && !isNaN(parsed.getTime())) {
    return getAsiaKolkataYMD(parsed);
  }
  const m = str.match(/^(\d{4}-\d{2}-\d{2})/);
  if (m) return m[1];
  return null;
}

export function isBookingMatchingAnalysisDateFilter(
  lead: Partial<Lead> | any,
  option: string = 'All Time',
  customStart?: string,
  customEnd?: string,
  now: Date = new Date()
): boolean {
  if (!lead) return false;
  const cleanOpt = String(option || '').trim();
  if (!cleanOpt || cleanOpt === 'All Time' || cleanOpt === 'All') {
    return true;
  }

  const todayYMD = getAsiaKolkataYMD(now);
  const bookingYMD = resolveBookingSystemDateYMDIST(lead, now);
  if (!bookingYMD) return false;

  switch (cleanOpt) {
    case 'Today':
      return bookingYMD === todayYMD;
    case 'Yesterday':
      return bookingYMD === getAsiaKolkataYesterdayYMD(now);
    case 'Last 7 days': {
      const pastYMD = getAsiaKolkataYMD(new Date(now.getTime() - 6 * 86400000));
      return bookingYMD >= pastYMD && bookingYMD <= todayYMD;
    }
    case 'Last 30 days': {
      const pastYMD = getAsiaKolkataYMD(new Date(now.getTime() - 29 * 86400000));
      return bookingYMD >= pastYMD && bookingYMD <= todayYMD;
    }
    case 'This month': {
      const [curY, curM] = todayYMD.split('-');
      return bookingYMD.startsWith(`${curY}-${curM}`);
    }
    case 'Last month': {
      const curY = parseInt(todayYMD.split('-')[0], 10);
      const curM = parseInt(todayYMD.split('-')[1], 10);
      const lastY = curM === 1 ? curY - 1 : curY;
      const lastM = curM === 1 ? 12 : curM - 1;
      const prefix = `${lastY}-${String(lastM).padStart(2, '0')}`;
      return bookingYMD.startsWith(prefix);
    }
    case 'Quaterly': {
      const curY = parseInt(todayYMD.split('-')[0], 10);
      const curM = parseInt(todayYMD.split('-')[1], 10);
      const qStartMonth = Math.floor((curM - 1) / 3) * 3 + 1;
      const qEndMonth = qStartMonth + 2;
      const bkY = parseInt(bookingYMD.split('-')[0], 10);
      const bkM = parseInt(bookingYMD.split('-')[1], 10);
      return bkY === curY && bkM >= qStartMonth && bkM <= qEndMonth;
    }
    case 'Six months': {
      const pastYMD = getAsiaKolkataYMD(new Date(now.getTime() - 180 * 86400000));
      return bookingYMD >= pastYMD && bookingYMD <= todayYMD;
    }
    case 'Yearly': {
      const curY = todayYMD.split('-')[0];
      return bookingYMD.startsWith(`${curY}-`);
    }
    case 'Custom date range': {
      const start = customStart?.trim();
      const end = customEnd?.trim();
      if (start && end) {
        const minD = start <= end ? start : end;
        const maxD = start <= end ? end : start;
        return bookingYMD >= minD && bookingYMD <= maxD;
      }
      if (start) return bookingYMD >= start;
      if (end) return bookingYMD <= end;
      return true;
    }
    default:
      return true;
  }
}

export function filterBookingAnalysisRecords(
  leads: Lead[],
  staffList: Staff[] = [],
  options: BookingAnalysisFilterOptions = {}
): { lead: Lead; status: BookingAnalysisStatus; branch: string }[] {
  const {
    branchFilter = 'All',
    employeeFilter = 'All',
    projectFilter = 'All',
    sourceFilter = 'All',
    bookingStatusFilter = 'All',
    dateFilterOption = 'All Time',
    customStartDate = '',
    customEndDate = ''
  } = options;

  const results: { lead: Lead; status: BookingAnalysisStatus; branch: string }[] = [];

  for (const l of leads || []) {
    const status = classifyBookingAnalysisStatus(l);
    if (!status) continue;
    if (bookingStatusFilter !== 'All') {
      const bfLower = String(bookingStatusFilter).toLowerCase();
      if (bfLower === 'growmore offer' || bfLower === 'developer offer' || bfLower === 'token paid') {
        if (!matchesBookingStageFilter(l, bookingStatusFilter)) continue;
      } else if (status !== bookingStatusFilter) {
        continue;
      }
    }

    if (!matchesBranchSelection(l, branchFilter, staffList)) continue;
    if (!matchesEmployeeSelection(l, employeeFilter, staffList)) continue;

    if (projectFilter && projectFilter !== 'All') {
      const pName = (l.bookingProjectName || l.projectInterested || (l as any).project || '').toLowerCase();
      const targetP = projectFilter.toLowerCase();
      if (!pName.includes(targetP) && !targetP.includes(pName)) continue;
    }

    if (!normalizeSourceEquivalence(l.source || (l as any).leadSource, sourceFilter)) continue;

    if (!isBookingMatchingAnalysisDateFilter(l, dateFilterOption, customStartDate, customEndDate)) continue;

    results.push({
      lead: l,
      status,
      branch: resolveBookingRecordBranch(l, staffList)
    });
  }

  return results;
}

export interface BookingFinancialNumbers {
  agreementValue: number;
  revenue: number;
  amountReceived: number;
  carpetArea: number;
}

export function extractBookingFinancialNumbers(lead: Partial<Lead>): BookingFinancialNumbers {
  const agreementValue = resolveOfficialAgreementValue(lead);

  const revenue = getBookingRevenue(lead) || 0;

  const rawReceived =
    (lead as any).bookingAmountReceived ??
    (lead as any).amountReceived ??
    lead.bookingTokenAmount ??
    (lead as any).tokenAmount;
  const amountReceived =
    rawReceived !== undefined && rawReceived !== null && rawReceived !== ''
      ? Math.max(0, parseRupees(rawReceived) || 0)
      : 0;

  const carpetArea = Number((lead as any).carpetArea || (lead as any).area || (lead as any).sqft) || 0;

  return {
    agreementValue,
    revenue,
    amountReceived,
    carpetArea
  };
}

export interface BookingAnalysisBranchSummary {
  branch: string;
  totalBookings: number;
  activeBookings: number;
  confirmedCount: number;
  tentativeCount: number;
  cancelledCount: number;
  agreementValue: number;
  revenue: number;
  amountReceived: number;
  balanceReceivable: number;
}

export interface BookingAnalysisProjectSummary {
  project: string;
  count: number;
  totalArea: number;
  agreementValue: number;
  avgRate: number;
  revenue: number;
  amountReceived: number;
  balanceReceivable: number;
}

export interface BookingAnalysisMetrics {
  totalBookings: number;
  activeBookingsCount: number;
  confirmedCount: number;
  tentativeCount: number;
  cancelledCount: number;
  totalAgreementValue: number;
  totalRevenue: number;
  totalAmountReceived: number;
  totalBalanceReceivable: number;
  branchSummaries: BookingAnalysisBranchSummary[];
  projectSummaries: BookingAnalysisProjectSummary[];
}

export function computeBookingAnalysisMetrics(
  records: { lead: Lead; status: BookingAnalysisStatus; branch: string }[]
): BookingAnalysisMetrics {
  let confirmedCount = 0;
  let tentativeCount = 0;
  let cancelledCount = 0;
  let totalAgreementValue = 0;
  let totalRevenue = 0;
  let totalAmountReceived = 0;

  const branchMap: Record<string, BookingAnalysisBranchSummary> = {};
  const projectMap: Record<string, BookingAnalysisProjectSummary> = {};

  for (const { lead, status, branch } of records) {
    if (!branchMap[branch]) {
      branchMap[branch] = {
        branch,
        totalBookings: 0,
        activeBookings: 0,
        confirmedCount: 0,
        tentativeCount: 0,
        cancelledCount: 0,
        agreementValue: 0,
        revenue: 0,
        amountReceived: 0,
        balanceReceivable: 0
      };
    }

    const bEntry = branchMap[branch];
    bEntry.totalBookings += 1;

    if (status === 'Confirmed') {
      confirmedCount += 1;
      bEntry.confirmedCount += 1;
      bEntry.activeBookings += 1;
    } else if (status === 'Tentative') {
      tentativeCount += 1;
      bEntry.tentativeCount += 1;
      bEntry.activeBookings += 1;
    } else {
      cancelledCount += 1;
      bEntry.cancelledCount += 1;
    }

    // Cancelled bookings do not contribute to active sales / revenue totals
    if (status !== 'Cancelled') {
      const fin = extractBookingFinancialNumbers(lead);
      totalAgreementValue += fin.agreementValue;
      totalRevenue += fin.revenue;
      totalAmountReceived += fin.amountReceived;

      bEntry.agreementValue += fin.agreementValue;
      bEntry.revenue += fin.revenue;
      bEntry.amountReceived += fin.amountReceived;

      if (status === 'Confirmed') {
        const projName = (lead.bookingProjectName || lead.projectInterested || (lead as any).project || 'Growmore Property').trim();
        if (!projectMap[projName]) {
          projectMap[projName] = {
            project: projName,
            count: 0,
            totalArea: 0,
            agreementValue: 0,
            avgRate: 0,
            revenue: 0,
            amountReceived: 0,
            balanceReceivable: 0
          };
        }
        const pEntry = projectMap[projName];
        pEntry.count += 1;
        pEntry.totalArea += fin.carpetArea || 685;
        pEntry.agreementValue += fin.agreementValue;
        pEntry.revenue += fin.revenue;
        pEntry.amountReceived += fin.amountReceived;
      }
    }
  }

  const branchSummaries = Object.values(branchMap)
    .map(b => ({
      ...b,
      balanceReceivable: Math.max(0, b.agreementValue - b.amountReceived)
    }))
    .sort((a, b) => b.totalBookings - a.totalBookings || b.agreementValue - a.agreementValue);

  const projectSummaries = Object.values(projectMap)
    .map(p => ({
      ...p,
      avgRate: p.totalArea > 0 ? Math.round(p.agreementValue / p.totalArea) : 0,
      balanceReceivable: Math.max(0, p.agreementValue - p.amountReceived)
    }))
    .sort((a, b) => b.count - a.count || b.agreementValue - a.agreementValue);

  return {
    totalBookings: confirmedCount + tentativeCount + cancelledCount,
    activeBookingsCount: confirmedCount + tentativeCount,
    confirmedCount,
    tentativeCount,
    cancelledCount,
    totalAgreementValue,
    totalRevenue,
    totalAmountReceived,
    totalBalanceReceivable: Math.max(0, totalAgreementValue - totalAmountReceived),
    branchSummaries,
    projectSummaries
  };
}

export function buildBookingBranchOptions(
  staffList: Staff[],
  leads: Lead[] = []
): { name: string; staffCount: number }[] {
  const counts: Record<string, number> = {};
  const defaults = ['Boisar', 'Palghar', 'Virar', 'Saphale', 'Head Office'];
  defaults.forEach(d => { counts[d] = 0; });

  staffList.filter(st => !isAdminStaff(st)).forEach(st => {
    const b = resolveStaffBranchLabel(st);
    counts[b] = (counts[b] || 0) + 1;
  });

  leads.forEach(l => {
    const status = classifyBookingAnalysisStatus(l);
    if (!status) return;
    const b = resolveBookingRecordBranch(l, staffList);
    if (!(b in counts)) counts[b] = 0;
  });

  return Object.entries(counts)
    .map(([name, staffCount]) => ({ name, staffCount }))
    .sort((a, b) => {
      const idxA = defaults.indexOf(a.name);
      const idxB = defaults.indexOf(b.name);
      if (idxA !== -1 && idxB !== -1) return idxA - idxB;
      if (idxA !== -1) return -1;
      if (idxB !== -1) return 1;
      return a.name.localeCompare(b.name);
    });
}
