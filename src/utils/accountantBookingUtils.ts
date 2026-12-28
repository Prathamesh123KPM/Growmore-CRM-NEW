import type { Lead, Staff } from '../types';
import { formatDate, parseRupees, getBookingRevenue } from './formatUtils';
import { resolveOfficialAgreementValue } from './bookingAgreementUtils';

export function isAccountantUser(user?: Staff | null): boolean {
  if (!user) return false;
  const role = String(user.role || '').toLowerCase().trim();
  const id = String(user.id || '').toLowerCase().trim();
  const dept = String(user.department || '').toLowerCase().trim();
  const name = String(user.name || '').toLowerCase().trim();
  return role === 'accountant' || id === 'emp_accounts' || dept === 'accounts' || name.includes('nandani jha');
}

/**
 * Only users with the Accountant role may edit Brokerage Received (Yes/No) status.
 */
export function canEditBrokerageReceivedStatus(user?: Staff | null): boolean {
  if (!user) return false;
  return String(user.role || '').toLowerCase().trim() === 'accountant';
}

export function isCancelledBookingRecord(lead: Lead | any): boolean {
  if (!lead) return false;
  const status = String(lead.status || '').toLowerCase().trim();
  const approval = String(lead.bookingApprovalStatus || '').toLowerCase().trim();
  const bookingStatus = String(lead.bookingStatus || '').toLowerCase().trim();
  return (
    status === 'booking cancelled' ||
    status === 'cancelled' ||
    approval === 'cancelled' ||
    bookingStatus === 'booking cancelled' ||
    bookingStatus === 'cancelled' ||
    Boolean(lead.cancelledAt) ||
    Boolean(lead.cancellationReason)
  );
}

export function isTrackedBookingRecord(lead: Lead | any): boolean {
  if (!lead) return false;
  const status = String(lead.status || '').toLowerCase().trim();
  const stage = String(lead.stage || '').toLowerCase().trim();
  return (
    isCancelledBookingRecord(lead) ||
    status === 'booked' ||
    status === 'deal closed' ||
    status === 'won' ||
    stage === 'booked' ||
    stage === 'booking' ||
    stage === 'deal closed' ||
    Boolean(lead.bookingValue) ||
    Boolean(lead.bookingAgreementValue) ||
    Boolean(lead.bookingCustomerName) ||
    Boolean(lead.bookingApprovalStatus) ||
    Boolean(lead.bookedAt)
  );
}

export function getBrokerageReceivedYesNo(lead: Lead | any): 'Yes' | 'No' {
  if (!lead) return 'No';
  if (lead.brokerageReceived === 'Yes') return 'Yes';
  if (lead.brokerageReceived === 'No') return 'No';
  return lead.brokerageStatus === 'Fully Received' ? 'Yes' : 'No';
}

export function applyBrokerageReceivedUpdate(
  lead: Lead,
  nextValue: 'Yes' | 'No',
  actor?: Staff | null
): Lead {
  // Brokerage Received (Yes/No) permission is strictly restricted to Accountant role only
  if (!canEditBrokerageReceivedStatus(actor)) {
    return lead;
  }

  // Cancelled bookings must remain strictly view-only
  if (isCancelledBookingRecord(lead)) {
    return lead;
  }

  const nowStr = formatDate(new Date());
  const nextBrokerageStatus: Lead['brokerageStatus'] =
    nextValue === 'Yes'
      ? 'Fully Received'
      : lead.brokerageStatus === 'Fully Received'
      ? 'Pending'
      : (lead.brokerageStatus || 'Pending');

  return {
    ...lead,
    brokerageReceived: nextValue,
    brokerageStatus: nextBrokerageStatus,
    brokerageReceivedDate:
      nextValue === 'Yes'
        ? (lead.brokerageReceivedDate || new Date().toISOString().split('T')[0])
        : '',
    changeLogs: [
      {
        id: `log_brokerage_${Date.now()}_${lead.id}`,
        timestamp: nowStr,
        user: actor?.name || 'Accountant',
        role: actor?.role || 'Accountant',
        action: 'Brokerage Received Status Updated',
        details: `Brokerage Received set to ${nextValue} by ${actor?.name || 'Accountant'}.`,
      },
      ...(lead.changeLogs || []),
    ],
  };
}

export function normalizeInvoiceNumber(value?: string | null): string {
  return String(value || '').trim().replace(/\s+/g, ' ');
}

export function normalizeInvoiceDateValue(value?: string | null): string {
  const raw = String(value || '').trim();
  if (!raw) return '';
  if (/^\d{4}-\d{2}-\d{2}$/.test(raw)) return raw;
  const parsed = new Date(raw);
  if (Number.isNaN(parsed.getTime())) return '';
  return parsed.toISOString().split('T')[0];
}

export function getInvoiceProjectName(lead: Lead | any): string {
  return String(lead?.bookingProjectName || lead?.projectInterested || lead?.project || '').trim();
}

export function findDuplicateInvoiceBooking(
  leads: Lead[],
  invoiceNumber: string,
  excludeLeadId?: string
): Lead | null {
  const target = normalizeInvoiceNumber(invoiceNumber).toLowerCase();
  if (!target) return null;
  return (
    (leads || []).find(item => {
      if (!item || (excludeLeadId && item.id === excludeLeadId)) return false;
      const existing = normalizeInvoiceNumber(item.invoiceNumber).toLowerCase();
      return Boolean(existing) && existing === target;
    }) || null
  );
}

export function applyBookingInvoiceUpdate(
  lead: Lead,
  invoiceNumber: string,
  invoiceDate: string,
  allLeads: Lead[] = [],
  actor?: Staff | null
): { lead?: Lead; error?: string } {
  if (isAccountantUser(actor)) {
    return { error: 'Accountants can only edit Brokerage Received (Yes/No) status. Other fields are read-only.' };
  }
  if (isCancelledBookingRecord(lead)) {
    return { error: 'Cancelled bookings are view-only and cannot have invoice records modified.' };
  }

  const cleanInvoiceNumber = normalizeInvoiceNumber(invoiceNumber);
  const cleanInvoiceDate = normalizeInvoiceDateValue(invoiceDate);

  if (!cleanInvoiceNumber) {
    return { error: 'Please enter a valid Invoice Number.' };
  }
  if (!cleanInvoiceDate) {
    return { error: 'Please select a valid Invoice Date.' };
  }

  const duplicate = findDuplicateInvoiceBooking(allLeads, cleanInvoiceNumber, lead.id);
  if (duplicate) {
    const dupCustomer = duplicate.bookingCustomerName || duplicate.name || duplicate.id;
    const dupProject = getInvoiceProjectName(duplicate) || 'Unknown Project';
    return {
      error: `Invoice number "${cleanInvoiceNumber}" is already assigned to ${dupCustomer} (${dupProject}). Invoice numbers must be unique.`
    };
  }

  const projectName = getInvoiceProjectName(lead);
  const nowStr = formatDate(new Date());
  const nextBrokerageStatus: Lead['brokerageStatus'] =
    !lead.brokerageStatus || lead.brokerageStatus === 'Pending'
      ? 'Invoice Raised'
      : lead.brokerageStatus;

  return {
    lead: {
      ...lead,
      invoiceNumber: cleanInvoiceNumber,
      invoiceDate: cleanInvoiceDate,
      bookingProjectName: lead.bookingProjectName || projectName || lead.projectInterested,
      brokerageStatus: nextBrokerageStatus,
      changeLogs: [
        {
          id: `log_invoice_${Date.now()}_${lead.id}`,
          timestamp: nowStr,
          user: actor?.name || 'Accountant',
          role: actor?.role || 'Accountant',
          action: 'Invoice Record Updated',
          details: `Invoice #${cleanInvoiceNumber} (${cleanInvoiceDate}) linked to booking ${lead.bookingCustomerName || lead.name}${projectName ? ` · Project: ${projectName}` : ''} by ${actor?.name || 'Accountant'}.`,
        },
        ...(lead.changeLogs || []),
      ],
    },
  };
}

export interface InvoiceRecordFilterOptions {
  query?: string;
  invoiceNumber?: string;
  invoiceDate?: string;
  projectName?: string;
}

export function filterBookingInvoiceRecords(
  records: Lead[],
  filters: InvoiceRecordFilterOptions = {}
): Lead[] {
  const q = String(filters.query || '').toLowerCase().trim();
  const invSearch = normalizeInvoiceNumber(filters.invoiceNumber).toLowerCase();
  const targetDate = normalizeInvoiceDateValue(filters.invoiceDate);
  const targetProject = String(filters.projectName || '').trim().toLowerCase();

  return (records || []).filter(item => {
    const invNo = normalizeInvoiceNumber(item.invoiceNumber).toLowerCase();
    const invDate = normalizeInvoiceDateValue(item.invoiceDate);
    const project = getInvoiceProjectName(item).toLowerCase();

    if (invSearch && !invNo.includes(invSearch)) return false;
    if (targetDate && invDate !== targetDate) return false;
    if (targetProject && targetProject !== 'all') {
      if (!project.includes(targetProject) && !targetProject.includes(project)) return false;
    }

    if (q) {
      const customer = String(item.bookingCustomerName || item.name || '').toLowerCase();
      const unitNo = String(item.bookingUnitNo || item.unitNumber || '').toLowerCase();
      const staffName = String(item.assignedTo || item.siteVisitConductedByName || '').toLowerCase();
      const phone = String(item.bookingCustomerPhone || item.phone || '').toLowerCase();
      const reason = String(item.cancellationReason || '').toLowerCase();
      const bank = String(item.bankName || '').toLowerCase();
      const cp = String(item.channelPartnerName || '').toLowerCase();
      const idStr = String(item.id || '').toLowerCase();
      if (
        !customer.includes(q) &&
        !invNo.includes(q) &&
        !project.includes(q) &&
        !unitNo.includes(q) &&
        !staffName.includes(q) &&
        !phone.includes(q) &&
        !reason.includes(q) &&
        !bank.includes(q) &&
        !cp.includes(q) &&
        !idStr.includes(q)
      ) {
        return false;
      }
    }

    return true;
  });
}

export interface AccountantEmployeeOption {
  id: string;
  name: string;
  branch: string;
  bookingsCount: number;
  cancelledCount?: number;
}

export interface AccountantDashboardStats {
  totalAgreementValue: number;
  totalCommissionRevenue: number;
  /** Alias preserved for UI cards displaying total agreement value of active bookings. */
  totalRevenue: number;
  totalCollected: number;
  pendingBalance: number;
  bookedUnitsCount: number;
  cancelledUnitsCount: number;
  pendingApprovalsCount: number;
}

export interface AccountantBookingFilterOptions {
  bookingStatus?: 'All' | 'Active' | 'Cancelled';
  branch?: string;
  employee?: string;
  brokerageReceived?: 'All' | 'Yes' | 'No';
  dateFilterOption?: string;
  customStartDate?: string;
  customEndDate?: string;
  query?: string;
  invoiceNumber?: string;
  invoiceDate?: string;
  projectName?: string;
}

function toIstYMD(dateInput?: Date | string | null): string | null {
  if (!dateInput) return null;
  if (typeof dateInput === 'string') {
    const trimmed = dateInput.trim();
    if (!trimmed) return null;
    if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) return trimmed;
  }
  const d = dateInput instanceof Date ? dateInput : new Date(dateInput);
  if (Number.isNaN(d.getTime())) {
    if (typeof dateInput === 'string' && /^\d{4}-\d{2}-\d{2}/.test(dateInput.trim())) {
      return dateInput.trim().slice(0, 10);
    }
    return null;
  }
  try {
    const fmt = new Intl.DateTimeFormat('en-CA', {
      timeZone: 'Asia/Kolkata',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    });
    return fmt.format(d);
  } catch {
    return d.toISOString().slice(0, 10);
  }
}

export function resolveAccountantRecordYMD(lead: Partial<Lead>): string | null {
  const candidates = [
    (lead as any).bookingSubmittedAt,
    lead.bookingApprovalRequestedAt,
    lead.bookedAt,
    (lead as any).bookingDate,
    lead.createdDate,
    lead.createdAt,
  ];
  for (const cand of candidates) {
    const ymd = toIstYMD(cand);
    if (ymd) return ymd;
  }
  return null;
}

export function matchesAccountantDateFilter(
  lead: Partial<Lead>,
  dateFilterOption: string = 'All',
  customStartDate?: string,
  customEndDate?: string,
  now: Date = new Date()
): boolean {
  if (!dateFilterOption || dateFilterOption === 'All' || dateFilterOption === 'All Dates') {
    return true;
  }
  const recordYMD = resolveAccountantRecordYMD(lead);
  if (!recordYMD) return false;
  const todayYMD = toIstYMD(now) || new Date().toISOString().slice(0, 10);

  if (dateFilterOption === 'Today') return recordYMD === todayYMD;
  if (dateFilterOption === 'Yesterday') {
    const yestYMD = toIstYMD(new Date(now.getTime() - 86400000));
    return recordYMD === yestYMD;
  }
  if (dateFilterOption === 'Last 7 days') {
    const pastYMD = toIstYMD(new Date(now.getTime() - 6 * 86400000)) || todayYMD;
    return recordYMD >= pastYMD && recordYMD <= todayYMD;
  }
  if (dateFilterOption === 'Last 30 days') {
    const pastYMD = toIstYMD(new Date(now.getTime() - 29 * 86400000)) || todayYMD;
    return recordYMD >= pastYMD && recordYMD <= todayYMD;
  }
  if (dateFilterOption === 'This month') {
    const [y, m] = todayYMD.split('-');
    return recordYMD.startsWith(`${y}-${m}`);
  }
  if (dateFilterOption === 'Last month') {
    const curY = parseInt(todayYMD.split('-')[0], 10);
    const curM = parseInt(todayYMD.split('-')[1], 10);
    const lastY = curM === 1 ? curY - 1 : curY;
    const lastM = curM === 1 ? 12 : curM - 1;
    const prefix = `${lastY}-${String(lastM).padStart(2, '0')}`;
    return recordYMD.startsWith(prefix);
  }
  if (dateFilterOption === 'Yearly') {
    const [y] = todayYMD.split('-');
    return recordYMD.startsWith(`${y}-`);
  }
  if (dateFilterOption === 'Custom date range' || dateFilterOption === 'Custom Range') {
    const s = (customStartDate || '').trim();
    const e = (customEndDate || '').trim();
    if (s && e) {
      const minD = s <= e ? s : e;
      const maxD = s <= e ? e : s;
      return recordYMD >= minD && recordYMD <= maxD;
    }
    if (s) return recordYMD >= s;
    if (e) return recordYMD <= e;
    return true;
  }
  return true;
}

export interface AccountantEmployeeBookingBreakdown {
  staffKey: string;
  staffName: string;
  branch: string;
  totalBookings: number;
  activeBookings: number;
  cancelledBookings: number;
  brokerageYesCount: number;
  brokerageNoCount: number;
  agreementValue: number;
  tokenPaid: number;
}

export interface AccountantBookingReportSummary {
  totalRecords: number;
  activeCount: number;
  cancelledCount: number;
  pendingVerificationCount: number;
  brokerageYesCount: number;
  brokerageNoCount: number;
  totalAgreementValue: number;
  totalTokenPaid: number;
  employeeBreakdown: AccountantEmployeeBookingBreakdown[];
}

function normalizeBranchText(raw?: string | null): string {
  const clean = String(raw || '').trim();
  if (!clean) return 'Unassigned';
  const lower = clean.toLowerCase();
  if (lower.includes('boisar')) return 'Boisar';
  if (lower.includes('palghar')) return 'Palghar';
  if (lower.includes('virar')) return 'Virar';
  if (lower.includes('saphale')) return 'Saphale';
  if (lower.includes('head office') || lower === 'hq' || lower.includes('company hq')) return 'Head Office';
  return clean;
}

export function resolveBookingEmployeeName(lead: Partial<Lead>, staffList: Staff[] = []): string {
  const candidateId = String(lead.assignedStaffId || lead.salesExecutiveStaffId || '').trim();
  if (candidateId) {
    const byId = staffList.find(s => s.id === candidateId);
    if (byId?.name) return byId.name;
  }
  const directName = String(
    lead.bookingApprovalRequestedBy ||
      lead.assignedTo ||
      lead.salesExecutiveName ||
      lead.siteVisitConductedByName ||
      ''
  ).trim();
  if (directName && directName.toLowerCase() !== 'unassigned' && directName.toLowerCase() !== 'staff') {
    return directName;
  }
  return 'Unassigned';
}

export function resolveAccountantBookingBranch(lead: Partial<Lead>, staffList: Staff[] = []): string {
  const execName = resolveBookingEmployeeName(lead, staffList).toLowerCase();
  const sId = String(lead.assignedStaffId || lead.salesExecutiveStaffId || '').trim();
  const matchedStaff = staffList.find(
    s =>
      (sId && s.id === sId) ||
      (execName !== 'unassigned' && s.name.trim().toLowerCase() === execName)
  );
  if (matchedStaff && (matchedStaff.branch || matchedStaff.location)) {
    return normalizeBranchText(matchedStaff.branch || matchedStaff.location);
  }
  if (sId === 'emp_1797857005345' || sId === 'emp_3' || sId === 'emp_7' || sId === 'emp_13' || sId === 'emp_18') {
    return 'Boisar';
  }
  if (sId === 'emp_4' || sId === 'emp_10' || sId === 'emp_16' || sId === 'emp_17' || sId === 'emp_19') {
    return 'Virar';
  }
  if (sId === 'emp_5' || sId === 'emp_8' || sId === 'emp_9' || sId === 'emp_12' || sId === 'emp_14' || sId === 'emp_15' || sId === 'emp_21') {
    return 'Palghar';
  }
  if (sId === 'emp_6' || sId === 'emp_11') {
    return 'Saphale';
  }
  if (execName !== 'unassigned') {
    if (execName.includes('pooja') || execName.includes('yogesh') || execName.includes('gaurav') || execName.includes('puspa') || execName.includes('pushpa')) {
      return 'Boisar';
    }
    if (execName.includes('arvind') || execName.includes('nilesh') || execName.includes('sonal') || execName.includes('vaibhavi') || execName.includes('devanshi')) {
      return 'Virar';
    }
    if (execName.includes('shubham') || execName.includes('nitu') || execName.includes('neetu') || execName.includes('tanvi') || execName.includes('pinki') || execName.includes('shashank') || execName.includes('naveen') || execName.includes('khushi')) {
      return 'Palghar';
    }
    if ((execName.includes('nandani') && !execName.includes('jha')) || execName.includes('sneha')) {
      return 'Saphale';
    }
  }
  const leadLoc = lead.branch || lead.bookingProjectName || lead.projectInterested || lead.city;
  return normalizeBranchText(leadLoc);
}

export function matchesAccountantEmployeeFilter(
  lead: Partial<Lead>,
  employeeFilter?: string,
  staffList: Staff[] = []
): boolean {
  if (!employeeFilter || employeeFilter === 'All') return true;
  const target = employeeFilter.trim().toLowerCase();
  const targetStaff = staffList.find(
    s => s.id.toLowerCase() === target || s.name.trim().toLowerCase() === target
  );

  if (lead.assignedStaffId && targetStaff && lead.assignedStaffId === targetStaff.id) return true;
  if (lead.assignedStaffId && lead.assignedStaffId.toLowerCase() === target) return true;
  if (lead.salesExecutiveStaffId && targetStaff && lead.salesExecutiveStaffId === targetStaff.id) return true;

  const resolvedName = resolveBookingEmployeeName(lead, staffList).toLowerCase();
  const candidates = [
    resolvedName,
    String(lead.assignedTo || '').trim().toLowerCase(),
    String(lead.salesExecutiveName || '').trim().toLowerCase(),
    String(lead.bookingApprovalRequestedBy || '').trim().toLowerCase(),
    String(lead.siteVisitConductedByName || '').trim().toLowerCase(),
  ].filter(Boolean);

  if (targetStaff) {
    const tName = targetStaff.name.trim().toLowerCase();
    return candidates.some(c => c === tName || c.includes(tName) || tName.includes(c));
  }
  return candidates.some(c => c === target || c.includes(target));
}

export function buildAccountantEmployeeOptions(
  bookedLeads: Lead[],
  staffList: Staff[] = [],
  branchFilter: string = 'All'
): AccountantEmployeeOption[] {
  const map = new Map<string, AccountantEmployeeOption>();
  const targetBranch = normalizeBranchText(branchFilter).toLowerCase();

  for (const st of staffList) {
    if (!st || !st.name || st.status === 'Inactive') continue;
    const roleLower = String(st.role || '').toLowerCase();
    if (roleLower === 'accountant' || roleLower === 'super admin' || roleLower === 'director') continue;
    const stBranch = normalizeBranchText((st as any).branch || st.location);
    if (branchFilter !== 'All' && stBranch.toLowerCase() !== targetBranch) continue;
    map.set(st.name.trim().toLowerCase(), {
      id: st.id || st.name,
      name: st.name.trim(),
      branch: stBranch,
      bookingsCount: 0,
    });
  }

  for (const lead of bookedLeads || []) {
    const br = resolveAccountantBookingBranch(lead, staffList);
    if (branchFilter !== 'All' && br.toLowerCase() !== targetBranch) continue;
    const isCancelled = isCancelledBookingRecord(lead);
    const empName = resolveBookingEmployeeName(lead, staffList);
    const key = empName.toLowerCase();
    const existing = map.get(key);
    if (existing) {
      if (isCancelled) {
        existing.cancelledCount = (existing.cancelledCount || 0) + 1;
      } else {
        existing.bookingsCount += 1;
      }
    } else {
      map.set(key, {
        id: empName,
        name: empName,
        branch: br,
        bookingsCount: isCancelled ? 0 : 1,
        cancelledCount: isCancelled ? 1 : 0,
      });
    }
  }

  return Array.from(map.values()).sort((a, b) => {
    if (b.bookingsCount !== a.bookingsCount) return b.bookingsCount - a.bookingsCount;
    return a.name.localeCompare(b.name);
  });
}

export function matchesAccountantBranchFilter(
  lead: Partial<Lead>,
  branchFilter?: string,
  staffList: Staff[] = []
): boolean {
  if (!branchFilter || branchFilter === 'All' || branchFilter === 'All Branches') return true;
  const targetBranch = normalizeBranchText(branchFilter).toLowerCase();
  const leadBranch = resolveAccountantBookingBranch(lead, staffList).toLowerCase();
  if (leadBranch === targetBranch) return true;
  if (leadBranch !== 'unassigned' && leadBranch !== 'head office') {
    return false;
  }
  const projText = `${lead.projectInterested || ''} ${lead.bookingProjectName || ''} ${lead.branch || ''} ${lead.city || ''}`.toLowerCase();
  return projText.includes(targetBranch);
}

export function buildAccountantBranchOptions(
  records: Lead[],
  staffList: Staff[] = []
): { name: string; count: number }[] {
  const orderedBranches = ['Palghar', 'Boisar', 'Virar', 'Saphale', 'Head Office'];
  const counts = new Map<string, number>();
  orderedBranches.forEach(b => counts.set(b, 0));

  for (const r of records || []) {
    const resolved = resolveAccountantBookingBranch(r, staffList);
    const key = resolved && resolved !== 'Unassigned' ? resolved : 'Head Office';
    counts.set(key, (counts.get(key) || 0) + 1);
  }

  return Array.from(counts.entries()).map(([name, count]) => ({ name, count }));
}

export function filterAccountantBookingRecords(
  records: Lead[],
  staffList: Staff[] = [],
  filters: AccountantBookingFilterOptions = {}
): Lead[] {
  const statusAndBranchEmployeeFiltered = (records || []).filter(u => {
    const isCancelled = isCancelledBookingRecord(u);
    if (filters.bookingStatus === 'Active' && isCancelled) return false;
    if (filters.bookingStatus === 'Cancelled' && !isCancelled) return false;

    if (!matchesAccountantBranchFilter(u, filters.branch, staffList)) {
      return false;
    }

    if (!matchesAccountantEmployeeFilter(u, filters.employee, staffList)) {
      return false;
    }

    if (filters.brokerageReceived && filters.brokerageReceived !== 'All') {
      if (getBrokerageReceivedYesNo(u) !== filters.brokerageReceived) return false;
    }

    if (
      filters.dateFilterOption &&
      !matchesAccountantDateFilter(u, filters.dateFilterOption, filters.customStartDate, filters.customEndDate)
    ) {
      return false;
    }

    return true;
  });

  return filterBookingInvoiceRecords(statusAndBranchEmployeeFiltered, {
    query: filters.query,
    invoiceNumber: filters.invoiceNumber,
    invoiceDate: filters.invoiceDate,
    projectName: filters.projectName,
  });
}

export function computeAccountantBookingReportSummary(
  records: Lead[],
  staffList: Staff[] = []
): AccountantBookingReportSummary {
  let activeCount = 0;
  let cancelledCount = 0;
  let pendingVerificationCount = 0;
  let brokerageYesCount = 0;
  let brokerageNoCount = 0;
  let totalAgreementValue = 0;
  let totalTokenPaid = 0;

  const staffMap = new Map<string, AccountantEmployeeBookingBreakdown>();

  for (const unit of records || []) {
    const isCancelled = isCancelledBookingRecord(unit);
    const brokYesNo = getBrokerageReceivedYesNo(unit);
    const staffName = resolveBookingEmployeeName(unit, staffList);
    const branch = resolveAccountantBookingBranch(unit, staffList);
    const agreementVal = resolveOfficialAgreementValue(unit);
    const rawCollected =
      (unit as any).bookingAmountReceived ??
      (unit as any).amountReceived ??
      unit.bookingTokenAmount ??
      (unit as any).tokenAmount ??
      0;
    const tokenVal =
      rawCollected !== undefined && rawCollected !== null && rawCollected !== ''
        ? Math.max(0, parseRupees(rawCollected) || 0)
        : 0;

    if (isCancelled) {
      cancelledCount += 1;
    } else {
      activeCount += 1;
      totalAgreementValue += agreementVal;
      totalTokenPaid += tokenVal;
      if (unit.bookingApprovalStatus === 'Pending Approval' || (!unit.bookingApprovalStatus && unit.status === 'Booked')) {
        pendingVerificationCount += 1;
      }
      if (brokYesNo === 'Yes') brokerageYesCount += 1;
      else brokerageNoCount += 1;
    }

    const key = staffName.toLowerCase();
    if (!staffMap.has(key)) {
      staffMap.set(key, {
        staffKey: staffName,
        staffName,
        branch,
        totalBookings: 0,
        activeBookings: 0,
        cancelledBookings: 0,
        brokerageYesCount: 0,
        brokerageNoCount: 0,
        agreementValue: 0,
        tokenPaid: 0,
      });
    }
    const row = staffMap.get(key)!;
    row.totalBookings += 1;
    if (isCancelled) {
      row.cancelledBookings += 1;
    } else {
      row.activeBookings += 1;
      row.agreementValue += agreementVal;
      row.tokenPaid += tokenVal;
      if (brokYesNo === 'Yes') row.brokerageYesCount += 1;
      else row.brokerageNoCount += 1;
    }
  }

  const employeeBreakdown = Array.from(staffMap.values()).sort((a, b) => {
    if (b.activeBookings !== a.activeBookings) return b.activeBookings - a.activeBookings;
    if (b.totalBookings !== a.totalBookings) return b.totalBookings - a.totalBookings;
    return a.staffName.localeCompare(b.staffName);
  });

  return {
    totalRecords: (records || []).length,
    activeCount,
    cancelledCount,
    pendingVerificationCount,
    brokerageYesCount,
    brokerageNoCount,
    totalAgreementValue,
    totalTokenPaid,
    employeeBreakdown,
  };
}

/**
 * Computes Accountant Dashboard KPI stats using actual booking data only.
 * Cancelled and rejected bookings are excluded from all financial and successful unit totals
 * while remaining tracked separately in `cancelledUnitsCount`.
 */
export function computeAccountantDashboardStats(records: Lead[] = []): AccountantDashboardStats {
  let totalAgreementValue = 0;
  let totalCommissionRevenue = 0;
  let totalCollected = 0;
  let bookedUnitsCount = 0;
  let cancelledUnitsCount = 0;
  let pendingApprovalsCount = 0;

  for (const unit of records || []) {
    if (!unit) continue;
    const appStatus = String(unit.bookingApprovalStatus || '').toLowerCase().trim();
    if (isCancelledBookingRecord(unit)) {
      cancelledUnitsCount += 1;
      continue;
    }
    if (appStatus === 'rejected') {
      continue;
    }

    bookedUnitsCount += 1;

    const agreementVal = resolveOfficialAgreementValue(unit);
    const commissionRevenue = Math.max(0, getBookingRevenue(unit) || 0);

    const rawCollected =
      (unit as any).bookingAmountReceived ??
      (unit as any).amountReceived ??
      unit.bookingTokenAmount ??
      (unit as any).tokenAmount ??
      0;
    const collectedVal =
      rawCollected !== undefined && rawCollected !== null && rawCollected !== ''
        ? Math.max(0, parseRupees(rawCollected) || 0)
        : 0;

    totalAgreementValue += agreementVal;
    totalCommissionRevenue += commissionRevenue;
    totalCollected += collectedVal;

    if (
      unit.bookingApprovalStatus === 'Pending Approval' ||
      (!unit.bookingApprovalStatus && String(unit.status || '').toLowerCase().trim() === 'booked')
    ) {
      pendingApprovalsCount += 1;
    }
  }

  return {
    totalAgreementValue,
    totalCommissionRevenue,
    totalRevenue: totalAgreementValue,
    totalCollected,
    pendingBalance: Math.max(totalAgreementValue - totalCollected, 0),
    bookedUnitsCount,
    cancelledUnitsCount,
    pendingApprovalsCount,
  };
}

export interface SelectedEmployeeAccountantOverview {
  employeeName: string;
  employeeId?: string;
  branch: string;
  role?: string;
  completedBookings: Lead[];
  cancelledBookings: Lead[];
  totalBookingCount: number;
  cancelledBookingCount: number;
  totalRevenue: number;
  totalAgreementValue: number;
  targetAssigned: number;
  targetAchieved: number;
  achievementPercentage: number;
  unitTargetAssigned: number;
  unitAchievementPercentage: number;
  brokerageYesCount: number;
  brokerageNoCount: number;
}

export function computeSelectedEmployeeAccountantOverview(params: {
  bookings: Lead[];
  employeeSelection: string;
  staffList?: Staff[];
  targetConfig?: { salesTarget?: number; revenueTarget?: number; bookingUnitsTarget?: number } | null;
}): SelectedEmployeeAccountantOverview | null {
  const { bookings = [], employeeSelection, staffList = [], targetConfig = null } = params;
  const cleanSel = String(employeeSelection || '').trim();
  if (!cleanSel || cleanSel === 'All') return null;

  const selLower = cleanSel.toLowerCase();
  const matchedStaff = staffList.find(
    s => s.id.toLowerCase() === selLower || s.name.trim().toLowerCase() === selLower
  );

  const employeeBookings = (bookings || []).filter(b =>
    matchesAccountantEmployeeFilter(b, cleanSel, staffList)
  );

  const completedBookings: Lead[] = [];
  const cancelledBookings: Lead[] = [];
  let totalRevenue = 0;
  let totalAgreementValue = 0;
  let brokerageYesCount = 0;
  let brokerageNoCount = 0;

  for (const bk of employeeBookings) {
    const appStatus = String(bk.bookingApprovalStatus || '').toLowerCase().trim();
    if (isCancelledBookingRecord(bk) || appStatus === 'rejected') {
      cancelledBookings.push(bk);
      continue;
    }
    completedBookings.push(bk);
    const agVal = resolveOfficialAgreementValue(bk);
    const revVal = getBookingRevenue(bk) || 0;
    totalAgreementValue += agVal;
    totalRevenue += revVal;
    if (getBrokerageReceivedYesNo(bk) === 'Yes') brokerageYesCount += 1;
    else brokerageNoCount += 1;
  }

  const rawTarget = targetConfig?.salesTarget ?? targetConfig?.revenueTarget ?? matchedStaff?.salesTarget ?? 0;
  const targetAssigned = Number.isFinite(Number(rawTarget)) ? Math.max(0, Number(rawTarget)) : 0;
  const targetAchieved = totalAgreementValue;
  const achievementPercentage =
    targetAssigned > 0 ? Number(((targetAchieved / targetAssigned) * 100).toFixed(1)) : 0;

  const rawUnitTarget = targetConfig?.bookingUnitsTarget ?? matchedStaff?.targetLeads ?? 0;
  const unitTargetAssigned = Number.isFinite(Number(rawUnitTarget)) ? Math.max(0, Number(rawUnitTarget)) : 0;
  const unitAchievementPercentage =
    unitTargetAssigned > 0 ? Number(((completedBookings.length / unitTargetAssigned) * 100).toFixed(1)) : 0;

  const employeeName =
    matchedStaff?.name ||
    (completedBookings[0] ? resolveBookingEmployeeName(completedBookings[0], staffList) : '') ||
    (cancelledBookings[0] ? resolveBookingEmployeeName(cancelledBookings[0], staffList) : '') ||
    cleanSel;

  const branch = matchedStaff
    ? normalizeBranchText((matchedStaff as any).branch || matchedStaff.location)
    : completedBookings[0]
    ? resolveAccountantBookingBranch(completedBookings[0], staffList)
    : 'All Branches';

  return {
    employeeName,
    employeeId: matchedStaff?.id,
    branch,
    role: matchedStaff?.designation || matchedStaff?.role,
    completedBookings,
    cancelledBookings,
    totalBookingCount: completedBookings.length,
    cancelledBookingCount: cancelledBookings.length,
    totalRevenue,
    totalAgreementValue,
    targetAssigned,
    targetAchieved,
    achievementPercentage,
    unitTargetAssigned,
    unitAchievementPercentage,
    brokerageYesCount,
    brokerageNoCount,
  };
}
