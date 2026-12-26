import type { Lead, Staff } from '../types';
import { formatDate } from './formatUtils';
import { isAccountantUser } from './accountantBookingUtils';
import { isStaffDeleted } from './deletedRecords';
import { isSuperAdminOrDirector } from '../auth/permissionService';

export type BulkLeadTransferMode = 'branch' | 'employee';

export interface BranchTransferOption {
  branch: string;
  branchHead: Staff | null;
  staffCount: number;
}

export function normalizeTransferBranchName(raw?: string | null): string {
  const clean = String(raw || '').trim();
  if (!clean) return '';
  const lower = clean.toLowerCase();
  if (lower.includes('boisar')) return 'Boisar';
  if (lower.includes('palghar')) return 'Palghar';
  if (lower.includes('virar')) return 'Virar';
  if (lower.includes('saphale')) return 'Saphale';
  if (lower === 'hq' || lower.includes('head office') || lower.includes('company hq')) {
    return 'Head Office';
  }
  return clean;
}

function isStaffEligibleForAssignment(staff: Staff): boolean {
  if (!staff) return false;
  if (isStaffDeleted(staff)) return false;
  if (staff.status && String(staff.status).toLowerCase().trim() !== 'active') return false;
  if (isSuperAdminOrDirector(staff) || isAccountantUser(staff)) return false;
  const roleLower = String(staff.role || '').toLowerCase();
  const desigLower = String(staff.designation || '').toLowerCase();
  if (roleLower === 'accountant' || roleLower === 'director' || desigLower.includes('md & ceo')) {
    return false;
  }
  return true;
}

function isBranchHeadStaff(staff: Staff): boolean {
  if (!staff) return false;
  const roleLower = String(staff.role || '').toLowerCase();
  const desigLower = String(staff.designation || '').toLowerCase();
  return (
    roleLower.includes('branch head') ||
    desigLower.includes('branch head') ||
    staff.id === 'emp_3' ||
    staff.id === 'emp_4' ||
    staff.id === 'emp_5' ||
    staff.id === 'emp_6'
  );
}

/**
 * Builds the list of assignable branches along with their active Branch Head
 * (or lead staff representative) and total active staff count.
 */
export function buildBulkTransferBranchOptions(staffList: Staff[] = []): BranchTransferOption[] {
  const standardBranches = ['Boisar', 'Virar', 'Palghar', 'Saphale'];
  const branchSet = new Set<string>(standardBranches);

  const eligibleStaff = (staffList || []).filter(isStaffEligibleForAssignment);
  for (const s of eligibleStaff) {
    const br = normalizeTransferBranchName((s as any).branch || s.location);
    if (br && br !== 'Head Office') branchSet.add(br);
  }

  return Array.from(branchSet).map(branch => {
    const bLower = branch.toLowerCase();
    const members = eligibleStaff.filter(s => {
      const br = normalizeTransferBranchName((s as any).branch || s.location).toLowerCase();
      const desig = String(s.designation || '').toLowerCase();
      return br === bLower || br.includes(bLower) || desig.includes(bLower);
    });
    const branchHead = members.find(isBranchHeadStaff) || members[0] || null;
    return {
      branch,
      branchHead,
      staffCount: members.length,
    };
  });
}

export interface BulkTransferLeadsParams {
  leads: Lead[];
  selectedLeadIds: string[];
  staffList: Staff[];
  mode: BulkLeadTransferMode;
  targetBranch?: string;
  targetStaffId?: string;
  actor?: Partial<Staff> | null;
  now?: Date;
}

export interface BulkTransferLeadsResult {
  updatedLeads: Lead[];
  transferredCount: number;
  targetLabel: string;
}

/**
 * Transfers selected leads either to a Branch (assigning its Branch Head / representative
 * and updating `branch`) or directly to an individual Employee (`assignedStaffId`, `assignedTo`,
 * `branch`, role-specific owner fields, and manual lock + audit changelog).
 */
export function buildBulkTransferLeadUpdates(params: BulkTransferLeadsParams): BulkTransferLeadsResult {
  const {
    leads = [],
    selectedLeadIds = [],
    staffList = [],
    mode,
    targetBranch,
    targetStaffId,
    actor,
    now = new Date(),
  } = params;

  const selectedSet = new Set(
    (selectedLeadIds || []).map(id => String(id || '').trim()).filter(Boolean)
  );
  if (selectedSet.size === 0) {
    return { updatedLeads: [], transferredCount: 0, targetLabel: '' };
  }

  const nowIso = now.toISOString();
  const nowStr = formatDate(now);
  const actorName = actor?.name || 'Admin';
  const actorRole = actor?.role || 'Super Admin';

  let resolvedStaff: Staff | null = null;
  let resolvedBranch = '';
  let targetLabel = '';

  if (mode === 'branch') {
    resolvedBranch = normalizeTransferBranchName(targetBranch);
    if (!resolvedBranch) {
      return { updatedLeads: [], transferredCount: 0, targetLabel: '' };
    }
    const branchOpts = buildBulkTransferBranchOptions(staffList);
    const matchedOpt = branchOpts.find(o => o.branch.toLowerCase() === resolvedBranch.toLowerCase());
    resolvedStaff = matchedOpt?.branchHead || null;
    targetLabel = resolvedStaff
      ? `${resolvedBranch} Branch (${resolvedStaff.name})`
      : `${resolvedBranch} Branch`;
  } else {
    const cleanStaffId = String(targetStaffId || '').trim();
    if (!cleanStaffId) {
      return { updatedLeads: [], transferredCount: 0, targetLabel: '' };
    }
    resolvedStaff =
      (staffList || []).find(
        s => s && (s.id === cleanStaffId || s.name.trim().toLowerCase() === cleanStaffId.toLowerCase())
      ) || null;
    if (!resolvedStaff) {
      return { updatedLeads: [], transferredCount: 0, targetLabel: '' };
    }
    resolvedBranch =
      normalizeTransferBranchName((resolvedStaff as any).branch || resolvedStaff.location) || 'Head Office';
    targetLabel = `${resolvedStaff.name} (${resolvedBranch})`;
  }

  const updatedLeads: Lead[] = [];

  for (const lead of leads || []) {
    if (!lead) continue;
    const matchesSelection =
      selectedSet.has(lead.id) ||
      Boolean((lead as any).displayId && selectedSet.has(String((lead as any).displayId)));
    if (!matchesSelection) continue;

    const isTelecaller = String(resolvedStaff?.role || '').toLowerCase().includes('telecaller');
    const nextStaffId = resolvedStaff ? resolvedStaff.id : 'unassigned';
    const nextStaffName = resolvedStaff ? resolvedStaff.name : 'Unassigned';

    const updated: Lead = {
      ...lead,
      branch: resolvedBranch || lead.branch,
      assignedStaffId: nextStaffId,
      assignedTo: nextStaffName,
      isManuallyAssigned: true,
      transferLocked: true,
      ...(resolvedStaff && !isTelecaller
        ? { salesExecutiveStaffId: resolvedStaff.id, salesExecutiveName: resolvedStaff.name }
        : {}),
      ...(resolvedStaff && isTelecaller
        ? { telecallerStaffId: resolvedStaff.id, telecallerName: resolvedStaff.name }
        : {}),
      changeLogs: [
        {
          id: `log_bulk_transfer_${now.getTime()}_${lead.id}`,
          timestamp: nowStr,
          user: `${actorName} (${actorRole})`,
          role: actorRole,
          action: mode === 'branch' ? 'Bulk Transferred to Branch' : 'Bulk Transferred to Employee',
          details:
            mode === 'branch'
              ? `Lead bulk-transferred to ${targetLabel} by ${actorName}.`
              : `Lead bulk-transferred to ${resolvedStaff?.name} (${resolvedBranch}) by ${actorName}.`,
        },
        ...(Array.isArray(lead.changeLogs) ? lead.changeLogs : []),
      ],
      ...( { lastUpdatedAt: nowIso } as Partial<Lead> ),
    };

    updatedLeads.push(updated);
  }

  return {
    updatedLeads,
    transferredCount: updatedLeads.length,
    targetLabel,
  };
}
