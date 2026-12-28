import { Lead, Staff } from '../types';
import { getLeadBranch, isBookedLead, isLeadAssignedToUser, STAFF_BRANCH_MAP } from '../leadRouting';
import { doesLeadBookingMatchStaff } from './targetAuditUtils';

export interface DashboardEmployeeOption {
  id: string;
  name: string;
  role: string;
  branch: string;
  designation: string;
}

/**
 * Resolves active non-admin employees for the Super Admin Dashboard employee switcher dropdown.
 */
export function buildDashboardEmployeeDropdownOptions(staffList: Staff[] = []): DashboardEmployeeOption[] {
  const seenIds = new Set<string>();
  const options: DashboardEmployeeOption[] = [];

  for (const s of staffList || []) {
    if (!s || !s.id || !s.name) continue;
    if (s.status && String(s.status).toLowerCase() === 'inactive') continue;
    const roleLower = String(s.role || '').toLowerCase().trim();
    const idLower = String(s.id).toLowerCase().trim();
    const nameLower = String(s.name).toLowerCase().trim();
    if (
      idLower === 'emp_1' ||
      idLower === 'emp_2' ||
      idLower === 'emp_accounts' ||
      roleLower === 'super admin' ||
      roleLower === 'director' ||
      roleLower === 'accountant' ||
      nameLower.includes('sandeep sharma') ||
      nameLower.includes('hemlata sharma') ||
      nameLower.includes('nandani jha')
    ) {
      continue;
    }
    if (seenIds.has(s.id)) continue;
    seenIds.add(s.id);

    const branch =
      STAFF_BRANCH_MAP[s.id] ||
      String((s as any).branch || s.location || '').replace(/\bbranch\b/gi, '').trim() ||
      'Head Office';

    options.push({
      id: s.id,
      name: s.name.trim(),
      role: String(s.role || 'Sales Executive').trim(),
      branch,
      designation: String(s.designation || s.role || 'Sales Executive').trim(),
    });
  }

  return options.sort((a, b) => a.name.localeCompare(b.name));
}

/**
 * Filters leads strictly for an individual employee selected in the Dashboard dropdown
 * (combining direct lead assignments and bookings where the employee is assigned/closer).
 */
export function filterLeadsForSelectedEmployee(leads: Lead[], employee?: Staff | null): Lead[] {
  if (!Array.isArray(leads)) return [];
  const cleanLeads = leads.filter(l => l && l.name !== 'Priti Deshmukh' && !String(l.id || '').startsWith('live_test_'));
  if (!employee) return cleanLeads;

  const empBranch = (
    STAFF_BRANCH_MAP[employee.id] ||
    String((employee as any).branch || employee.location || '').trim()
  ).toLowerCase();

  return cleanLeads.filter(l => {
    if (isLeadAssignedToUser(l, employee)) return true;
    if (isBookedLead(l) && doesLeadBookingMatchStaff(l, employee)) {
      if (!empBranch || empBranch === 'head office') return true;
      const leadBranch = getLeadBranch(l).toLowerCase();
      return !leadBranch || leadBranch === 'head office' || leadBranch === empBranch;
    }
    return false;
  });
}

/**
 * Checks whether a lead or booking notification/approval record belongs to the selected employee.
 */
export function doesPendingApprovalMatchEmployee(lead: Partial<Lead> | any, employee?: Staff | null): boolean {
  if (!lead) return false;
  if (!employee) return true;
  return isLeadAssignedToUser(lead, employee) || doesLeadBookingMatchStaff(lead, employee);
}
