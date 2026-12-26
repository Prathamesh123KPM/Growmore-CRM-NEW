import { Lead, Staff } from '../types';
import { getAllowedAssignees, isSuperAdminOrDirector } from '../auth/permissionService';
import { getStoredStaffList } from '../data';
import { STAFF_BRANCH_MAP, isNeetuOrNitu } from '../leadRouting';
import {
  getEmployeeLocation,
  getProjectLocation,
  getStoredProjectLocations,
  getUserScopedProjects,
} from '../projectsData';
import { isAccountantUser } from './accountantBookingUtils';
import { isStaffDeleted } from './deletedRecords';

export const CANONICAL_CRM_BRANCHES = ['Boisar', 'Virar', 'Palghar', 'Saphale'] as const;

export function resolveCanonicalBranchName(raw?: string | null): string {
  const clean = String(raw || '').trim();
  if (!clean) return '';
  const lower = clean.toLowerCase();
  if (lower.includes('boisar')) return 'Boisar';
  if (lower.includes('palghar') || lower.includes('bafna') || lower.includes('decent')) return 'Palghar';
  if (lower.includes('virar') || lower.includes('naigaon') || lower.includes('naigoan') || lower.includes('vasai') || lower.includes('nalasopara')) {
    return 'Virar';
  }
  if (lower.includes('saphale')) return 'Saphale';
  if (lower === 'hq' || lower.includes('head office') || lower.includes('company hq')) return 'Head Office';
  if (lower === 'all' || lower === 'all locations' || lower === 'all branch') return '';
  return '';
}

/**
 * Resolve the canonical CRM branch of a project ONLY when the project explicitly maps
 * to a known project location or branch keyword. Returns '' for unmapped/wildcard values
 * so callers do not falsely default unknown projects to Boisar.
 */
export function mapProjectToKnownBranch(projectName?: string | null): string {
  const clean = String(projectName || '').trim();
  if (!clean) return '';
  const lower = clean.toLowerCase();
  if (
    lower.includes('auto-detect') ||
    lower.includes('all projects') ||
    lower.includes('wildcard') ||
    lower === 'all'
  ) {
    return '';
  }

  const locationsMap = getStoredProjectLocations();
  if (locationsMap[clean]) {
    return resolveCanonicalBranchName(locationsMap[clean]);
  }
  for (const [key, loc] of Object.entries(locationsMap)) {
    if (key.trim().toLowerCase() === lower) {
      return resolveCanonicalBranchName(loc);
    }
  }

  // Fallback ONLY on explicit branch/region keywords in project name
  const keywordBranch = resolveCanonicalBranchName(clean);
  if (keywordBranch && keywordBranch !== 'Head Office') {
    return keywordBranch;
  }

  return '';
}

export function resolveStaffAssignmentBranch(staff?: Partial<Staff> | null): string {
  if (!staff) return '';
  const id = String(staff.id || '').trim();
  if (id && STAFF_BRANCH_MAP[id]) {
    return STAFF_BRANCH_MAP[id];
  }
  const direct = resolveCanonicalBranchName((staff as any).branch || staff.location || staff.designation);
  if (direct && direct !== 'Head Office') return direct;
  return direct;
}

function isBranchHeadMember(staff?: Partial<Staff> | null): boolean {
  if (!staff) return false;
  const id = String(staff.id || '').trim().toLowerCase();
  const role = String(staff.role || '').toLowerCase();
  const desig = String(staff.designation || '').toLowerCase();
  const name = String(staff.name || '').toLowerCase();
  return (
    id === 'emp_3' ||
    id === 'emp_4' ||
    id === 'emp_5' ||
    id === 'emp_6' ||
    role === 'branch head' ||
    desig.includes('branch head') ||
    name.includes('pooja pandey') ||
    name.includes('arvind sharma') ||
    name.includes('shubham pandey') ||
    name.includes('nandani yadav')
  );
}

/**
 * Returns true only for active Sales Executives, Sales Managers, Branch Heads,
 * Sales Heads, or Business Development Executives eligible for lead assignment.
 * Excludes inactive/deleted records, Admins/Directors, Accountants, and pure Telecallers.
 */
export function isRelevantSalesAssignee(staff?: Partial<Staff> | null): boolean {
  if (!staff || !staff.id || !staff.name) return false;
  if (isStaffDeleted(staff as Staff)) return false;
  if (staff.status && String(staff.status).trim().toLowerCase() !== 'active') return false;

  if (isSuperAdminOrDirector(staff)) return false;
  if (isAccountantUser(staff as Staff)) return false;

  const id = String(staff.id).toLowerCase().trim();
  const role = String(staff.role || '').toLowerCase().trim();
  const desig = String(staff.designation || '').toLowerCase().trim();
  const dept = String(staff.department || '').toLowerCase().trim();

  if (
    id === 'emp_1' ||
    id === 'emp_2' ||
    id === 'emp_accounts' ||
    role === 'director' ||
    role === 'super admin' ||
    role === 'accountant' ||
    role === 'read-only' ||
    desig.includes('md & ceo') ||
    dept.includes('account')
  ) {
    return false;
  }

  // Keep Branch Heads and Sales Executives (including combined "Telecaller & Sales Executive")
  if (isBranchHeadMember(staff)) return true;

  const isExplicitSales =
    role.includes('sales') ||
    desig.includes('sales executive') ||
    desig.includes('business d') ||
    desig.includes('sales head') ||
    desig.includes('closing') ||
    desig.includes('sourcing');

  if (isExplicitSales) return true;

  // Exclude pure Telecalling-only staff so lead add/assign shows focused Sales Executives
  if (role === 'telecaller' || role.includes('telecaller') || dept.includes('telecalling')) {
    return false;
  }

  return dept.includes('sales');
}

export interface ConsistentProjectOption {
  id: string;
  label: string;
  sub: string;
  subtext: string;
  branch: string;
}

/**
 * Single source of truth for project dropdowns across Lead Add, Lead Edit,
 * Bulk Upload, Booking modals, and Routing views.
 */
export function getConsistentProjectsList(
  currentUser?: Partial<Staff> | null,
  extraProjects: Array<string | null | undefined> = []
): string[] {
  const baseScoped = getUserScopedProjects(currentUser);
  const seen = new Set<string>();
  const result: string[] = [];

  for (const raw of [...baseScoped, ...extraProjects]) {
    const clean = String(raw || '').trim();
    if (!clean) continue;
    const key = clean.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    result.push(clean);
  }

  return result.sort((a, b) => a.localeCompare(b, undefined, { sensitivity: 'base' }));
}

export function getConsistentProjectOptions(
  currentUser?: Partial<Staff> | null,
  extraProjects: Array<string | null | undefined> = []
): ConsistentProjectOption[] {
  return getConsistentProjectsList(currentUser, extraProjects).map(projectName => {
    const branch = mapProjectToKnownBranch(projectName) || getProjectLocation(projectName);
    const branchLabel = branch && branch !== 'All Locations' ? `${branch} Branch` : 'Branch';
    return {
      id: projectName,
      label: projectName,
      sub: branchLabel,
      subtext: branchLabel,
      branch: branch || '',
    };
  });
}

export function getDefaultProjectForUser(currentUser?: Partial<Staff> | null): string {
  const list = getConsistentProjectsList(currentUser);
  return list[0] || '';
}

export interface RelevantAssignableStaffParams {
  currentUser?: Partial<Staff> | null;
  allStaff?: Staff[];
  projectName?: string | null;
  leadBranch?: string | null;
  existingAssignedStaffId?: string | null;
  maxNames?: number;
}

/**
 * Returns ONLY the 2-3 most relevant active Sales Executives / Branch Heads
 * for a lead based on permissions, selected Project branch, Lead branch,
 * and User branch so dropdowns never list unrelated or non-sales users.
 */
export function getRelevantAssignableStaff({
  currentUser,
  allStaff,
  projectName,
  leadBranch,
  existingAssignedStaffId,
  maxNames = 3,
}: RelevantAssignableStaffParams): Staff[] {
  const rawPool = allStaff && allStaff.length > 0 ? allStaff : getStoredStaffList();
  const cleanPool = (rawPool || []).filter(s => s && s.id && !isStaffDeleted(s) && s.status !== 'Inactive');

  const allowedPool = currentUser
    ? getAllowedAssignees(currentUser as Staff, cleanPool, true)
    : cleanPool;

  const currentUserBranch =
    currentUser && !isSuperAdminOrDirector(currentUser)
      ? resolveCanonicalBranchName(resolveStaffAssignmentBranch(currentUser) || getEmployeeLocation(currentUser))
      : '';

  const projectBranch = mapProjectToKnownBranch(projectName);
  const explicitLeadBranch = resolveCanonicalBranchName(leadBranch);

  // Non-Admin users stay strictly scoped to their authorized branch
  const targetBranch = currentUserBranch || projectBranch || explicitLeadBranch || '';

  const isTargetBranchValid = Boolean(targetBranch && targetBranch !== 'Head Office');

  const salesCandidates = allowedPool.filter(isRelevantSalesAssignee);

  let branchMatches = isTargetBranchValid
    ? salesCandidates.filter(s => resolveStaffAssignmentBranch(s).toLowerCase() === targetBranch.toLowerCase())
    : salesCandidates;

  // Small branches (like Saphale) may have only 1 sales head + 1 active operational branch member
  if (isTargetBranchValid && branchMatches.length < 2) {
    const fallbackBranchMembers = allowedPool.filter(s => {
      if (isSuperAdminOrDirector(s) || isAccountantUser(s)) return false;
      if (branchMatches.some(existing => existing.id === s.id)) return false;
      return resolveStaffAssignmentBranch(s).toLowerCase() === targetBranch.toLowerCase();
    });
    branchMatches = [...branchMatches, ...fallbackBranchMembers];
  }

  // Fallback if salesCandidates was empty (e.g., restricted telecaller self-only context)
  if (branchMatches.length === 0 && currentUser && !isSuperAdminOrDirector(currentUser) && !isAccountantUser(currentUser as Staff)) {
    const selfStaff = cleanPool.find(s => s.id === currentUser.id);
    if (selfStaff) branchMatches = [selfStaff];
  }

  // Deduplicate & sort deterministically:
  // 1) Branch Head of target branch
  // 2) Current user (if non-admin in branch)
  // 3) Branch Heads (when global/HQ view)
  // 4) Alphabetical by Sales Executive name
  const uniqueMap = new Map<string, Staff>();
  for (const s of branchMatches) {
    if (!uniqueMap.has(s.id)) uniqueMap.set(s.id, s);
  }

  const ranked = Array.from(uniqueMap.values()).sort((a, b) => {
    const score = (s: Staff) => {
      let sc = 0;
      if (existingAssignedStaffId && s.id === existingAssignedStaffId) sc += 100;
      if (isBranchHeadMember(s)) sc += 50;
      if (currentUser && s.id === currentUser.id && !isSuperAdminOrDirector(currentUser)) sc += 25;
      if (String(s.role || '').toLowerCase().includes('sales executive')) sc += 10;
      return sc;
    };
    const diff = score(b) - score(a);
    if (diff !== 0) return diff;
    return String(a.name || '').localeCompare(String(b.name || ''));
  });

  const limit = Math.max(1, maxNames);
  const sliced = ranked.slice(0, limit);

  // Preserve current non-admin assignee in Edit Lead if allowed & active and not already in slice
  if (
    existingAssignedStaffId &&
    existingAssignedStaffId !== 'unassigned' &&
    !sliced.some(s => s.id === existingAssignedStaffId)
  ) {
    const existingObj = allowedPool.find(
      s => s.id === existingAssignedStaffId && !isSuperAdminOrDirector(s) && !isAccountantUser(s)
    );
    if (existingObj) {
      return [existingObj, ...sliced].slice(0, limit);
    }
  }

  return sliced;
}

export interface ConsistentAssigneeOption {
  id: string;
  label: string;
  sub: string;
  subtext: string;
  staff: Staff;
}

export function getConsistentAssigneeOptions(params: RelevantAssignableStaffParams): ConsistentAssigneeOption[] {
  return getRelevantAssignableStaff(params).map(s => {
    const branch = resolveStaffAssignmentBranch(s) || 'HQ';
    const roleLabel = s.designation || s.role || 'Sales Executive';
    const meta = `${branch} · ${roleLabel}`;
    return {
      id: s.id,
      label: s.name,
      sub: meta,
      subtext: meta,
      staff: s,
    };
  });
}

export function resolveDefaultAssigneeForContext(params: RelevantAssignableStaffParams & { preferredStaffId?: string }): string {
  const relevant = getRelevantAssignableStaff(params);
  if (relevant.length === 0) {
    return params.currentUser?.id || '';
  }
  if (params.preferredStaffId && relevant.some(s => s.id === params.preferredStaffId)) {
    return params.preferredStaffId;
  }
  if (params.currentUser && relevant.some(s => s.id === params.currentUser?.id)) {
    return params.currentUser.id!;
  }
  return relevant[0].id;
}

export function buildConsistentLeadAssignmentUpdate(params: {
  baseLead?: Partial<Lead>;
  projectInterested?: string;
  targetStaff?: Staff | null;
  isUnassigning?: boolean;
  leadBranch?: string;
}): {
  assignedStaffId: string;
  assignedTo: string;
  projectInterested: string;
  project: string;
  branch: string;
  telecallerStaffId: string;
  telecallerName: string;
  isManuallyAssigned: boolean;
  transferLocked: boolean;
} {
  const { baseLead = {}, projectInterested, targetStaff, isUnassigning = false, leadBranch } = params;

  const finalProject = String(projectInterested ?? baseLead.projectInterested ?? baseLead.project ?? '').trim();
  const projectBranch = mapProjectToKnownBranch(finalProject);
  const staffBranch = targetStaff ? resolveStaffAssignmentBranch(targetStaff) : '';
  const finalBranch =
    (!isUnassigning && staffBranch && staffBranch !== 'Head Office' ? staffBranch : '') ||
    projectBranch ||
    resolveCanonicalBranchName(leadBranch || baseLead.branch) ||
    getProjectLocation(finalProject) ||
    'Boisar';

  const targetName = isUnassigning || !targetStaff ? 'Unassigned' : targetStaff.name;
  const targetId = isUnassigning || !targetStaff ? '' : targetStaff.id;

  const isTargetTelecaller = Boolean(
    targetStaff &&
      (targetStaff.role === 'Telecaller' ||
        String(targetStaff.designation || '').toLowerCase().includes('telecaller') ||
        targetStaff.id === 'emp_9' ||
        isNeetuOrNitu(targetName))
  );

  // Preserve original telecaller attribution when assigning to a Sales Executive
  const telecallerStaffId = isUnassigning
    ? ''
    : isTargetTelecaller
    ? targetId
    : String(baseLead.telecallerStaffId || '');
  const telecallerName = isUnassigning
    ? ''
    : isTargetTelecaller
    ? targetName
    : String(baseLead.telecallerName || '');

  return {
    assignedStaffId: targetId,
    assignedTo: targetName,
    projectInterested: finalProject,
    project: finalProject,
    branch: finalBranch,
    telecallerStaffId,
    telecallerName,
    isManuallyAssigned: !isUnassigning && Boolean(targetId),
    transferLocked: !isUnassigning && Boolean(targetId),
  };
}
