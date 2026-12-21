import { Lead, Staff } from '../types';

export interface CanonicalStaffDirectoryEntry {
  id: string;
  name: string;
  role: string;
  branch: string;
  designation?: string;
}

export const CANONICAL_BOOKING_STAFF_DIRECTORY: CanonicalStaffDirectoryEntry[] = [
  { id: 'emp_1', name: 'Sandeep Sharma', role: 'Super Admin', branch: 'Head Office', designation: 'MD & CEO' },
  { id: 'emp_2', name: 'Hemlata Sharma', role: 'Director', branch: 'Head Office', designation: 'Director' },
  { id: 'emp_3', name: 'Pooja Pandey', role: 'Branch Head', branch: 'Boisar', designation: 'Branch Head Boisar' },
  { id: 'emp_4', name: 'Arvind Sharma', role: 'Branch Head', branch: 'Virar', designation: 'Branch Head Virar' },
  { id: 'emp_5', name: 'Shubham Pandey', role: 'Branch Head', branch: 'Palghar', designation: 'Branch Head Palghar' },
  { id: 'emp_6', name: 'Nandani Yadav', role: 'Branch Head', branch: 'Saphale', designation: 'Branch Head Saphale' },
  { id: 'emp_7', name: 'Yogesh Sharma', role: 'Sales Executive', branch: 'Boisar', designation: 'Sales Head' },
  { id: 'emp_8', name: 'Shashank Tiwari', role: 'Sales Executive', branch: 'Virar', designation: 'Senior Sales Manager' },
  { id: 'emp_9', name: 'Nitu Rajbhar', role: 'Telecaller', branch: 'Palghar', designation: 'Telecalling Head' },
  { id: 'emp_10', name: 'Nilesh Bhagat', role: 'Sales Executive', branch: 'Virar', designation: 'Closing Manager' },
  { id: 'emp_11', name: 'Sneha Tiwari', role: 'Telecaller', branch: 'Virar', designation: 'Telecaller' },
  { id: 'emp_13', name: 'Gaurav Sharma', role: 'Sales Executive', branch: 'Boisar', designation: 'Closing Manager' },
  { id: 'emp_14', name: 'Naveen Padihar', role: 'Sales Executive', branch: 'Virar', designation: 'Sourcing Manager' },
  { id: 'emp_15', name: 'Pinki Sahani', role: 'Sales Executive', branch: 'Palghar', designation: 'Closing Manager' },
  { id: 'emp_16', name: 'Vaibhavi Mehar', role: 'Sales Executive', branch: 'Saphale', designation: 'Sales Executive' },
  { id: 'emp_18', name: 'Puspa Sharma', role: 'Telecaller', branch: 'Boisar', designation: 'Senior Telecaller' },
  { id: 'emp_21', name: 'Khushi Jha', role: 'Telecaller', branch: 'Boisar', designation: 'Telecaller' },
  { id: 'emp_accounts', name: 'Nandani Jha', role: 'Accountant', branch: 'Head Office', designation: 'Senior Accountant' },
];

export function normalizeBookingBranchName(raw?: string | null): string {
  const clean = String(raw || '')
    .replace(/\bbranch\b/gi, '')
    .trim();
  if (!clean) return 'Unassigned';
  const lower = clean.toLowerCase();
  if (lower === 'all' || lower === 'all branches' || lower === 'all locations') return 'All';
  if (lower.includes('boisar')) return 'Boisar';
  if (lower.includes('virar')) return 'Virar';
  if (lower.includes('palghar')) return 'Palghar';
  if (lower.includes('saphale')) return 'Saphale';
  if (lower.includes('head office') || lower === 'hq' || lower.includes('company hq')) return 'Head Office';
  return clean;
}

export function isBookingAdminUser(user?: Partial<Staff> | any | null): boolean {
  if (!user) return false;
  const id = String(user.id || '').toLowerCase().trim();
  const role = String(user.role || '').toLowerCase().trim();
  const email = String(user.email || '').toLowerCase().trim();
  const name = String(user.name || '').toLowerCase().trim();
  const desig = String(user.designation || '').toLowerCase().trim();

  if (id === 'emp_1' || id === 'emp_2') return true;
  if (role === 'super admin' || role === 'director') return true;
  if (email === 'sandeep.sharma@growmore.com' || email === 'hemlata.sharma@growmore.com') return true;
  if (name.includes('sandeep sharma') || name.includes('hemlata sharma')) return true;
  if (desig === 'md & ceo' || desig === 'ceo' || desig === 'director') return true;
  return false;
}

export function isBookingAccountantUser(user?: Partial<Staff> | any | null): boolean {
  if (!user) return false;
  const id = String(user.id || '').toLowerCase().trim();
  const role = String(user.role || '').toLowerCase().trim();
  const dept = String(user.department || '').toLowerCase().trim();
  const desig = String(user.designation || '').toLowerCase().trim();
  const name = String(user.name || '').toLowerCase().trim();

  return (
    role === 'accountant' ||
    id === 'emp_accounts' ||
    dept === 'accounts' ||
    desig.includes('accountant') ||
    name.includes('nandani jha')
  );
}

export function canUserViewAllBranchBookings(user?: Partial<Staff> | any | null): boolean {
  if (!user) return false;
  return isBookingAdminUser(user) || isBookingAccountantUser(user);
}

export function isBookingBranchHeadUser(user?: Partial<Staff> | any | null): boolean {
  if (!user) return false;
  if (isBookingAdminUser(user) || isBookingAccountantUser(user)) return false;

  const id = String(user.id || '').toLowerCase().trim();
  const role = String(user.role || '').toLowerCase().trim();
  const name = String(user.name || '').toLowerCase().trim();
  const desig = String(user.designation || '').toLowerCase().trim();

  return (
    role === 'branch head' ||
    id === 'emp_3' ||
    id === 'emp_4' ||
    id === 'emp_5' ||
    id === 'emp_6' ||
    name.includes('pooja pandey') ||
    name.includes('arvind sharma') ||
    name.includes('shubham pandey') ||
    name.includes('nandani yadav') ||
    (desig.includes('branch head') && !name.includes('yogesh'))
  );
}

export function resolveNormalizedBookingRole(user?: Partial<Staff> | any | null): string {
  if (!user) return 'Read-only';
  if (isBookingAdminUser(user)) {
    const roleLower = String(user.role || '').toLowerCase().trim();
    return roleLower === 'director' ? 'Director' : 'Super Admin';
  }
  if (isBookingAccountantUser(user)) return 'Accountant';
  if (isBookingBranchHeadUser(user)) return 'Branch Head';

  const r = String(user.role || '').toLowerCase().trim();
  if (r.includes('manager') || r === 'sales manager') return 'Sales Manager';
  if (r.includes('exec') || r === 'sales executive' || r === 'sales') return 'Sales Executive';
  if (r.includes('telecaller') || r === 'telecaller' || r === 'calling') return 'Telecaller';
  if (r === 'read-only' || r === 'readonly') return 'Read-only';
  return 'Sales Executive';
}

function findStaffDirectoryMatch(
  staffList: Partial<Staff>[] = [],
  idCandidate?: string | null,
  nameCandidate?: string | null
): { id?: string; name?: string; role?: string; branch: string } | null {
  const cleanId = String(idCandidate || '').trim();
  const cleanName = String(nameCandidate || '').trim().toLowerCase();

  if (cleanId && cleanId.toLowerCase() !== 'unassigned') {
    const runtimeById = staffList.find(s => s && s.id === cleanId);
    if (runtimeById) {
      const br = normalizeBookingBranchName((runtimeById as any).branch || runtimeById.location);
      if (br !== 'Unassigned' && br !== 'All') {
        return { id: runtimeById.id, name: runtimeById.name, role: runtimeById.role, branch: br };
      }
    }
    const canonById = CANONICAL_BOOKING_STAFF_DIRECTORY.find(s => s.id === cleanId);
    if (canonById) return { ...canonById };
  }

  if (cleanName && cleanName !== 'unassigned' && cleanName !== 'unassigned queue' && cleanName !== 'staff') {
    const runtimeByName = staffList.find(
      s => s && s.name && (s.name.trim().toLowerCase() === cleanName || (cleanName.length >= 4 && s.name.trim().toLowerCase().includes(cleanName)))
    );
    if (runtimeByName) {
      const br = normalizeBookingBranchName((runtimeByName as any).branch || runtimeByName.location);
      if (br !== 'Unassigned' && br !== 'All') {
        return { id: runtimeByName.id, name: runtimeByName.name, role: runtimeByName.role, branch: br };
      }
    }
    const canonByName = CANONICAL_BOOKING_STAFF_DIRECTORY.find(
      s => s.name.trim().toLowerCase() === cleanName || (cleanName.length >= 4 && s.name.trim().toLowerCase().includes(cleanName))
    );
    if (canonByName) return { ...canonByName };
  }

  return null;
}

export function getUserBookingBranch(
  user?: Partial<Staff> | any | null,
  staffList: Partial<Staff>[] = []
): string {
  if (!user) return 'Unassigned';
  if (canUserViewAllBranchBookings(user)) return 'All';

  const matched = findStaffDirectoryMatch(staffList, user.id, user.name);
  if (matched && matched.branch !== 'Head Office' && matched.branch !== 'Unassigned' && matched.branch !== 'All') {
    return matched.branch;
  }

  const directBranch = normalizeBookingBranchName((user as any).branch || user.location || user.designation);
  if (directBranch !== 'Unassigned' && directBranch !== 'Head Office' && directBranch !== 'All') {
    return directBranch;
  }

  return 'Unassigned';
}

export function resolveBookingRecordBranchAndOwners(
  record: any,
  staffList: Partial<Staff>[] = []
): { branch: string; ownerIds: string[]; ownerNames: string[] } {
  if (!record) {
    return { branch: 'Unassigned', ownerIds: [], ownerNames: [] };
  }

  const base = record.rawLead ? { ...record.rawLead, ...record } : record;
  const ownerIds = Array.from(
    new Set(
      [
        base.assignedStaffId,
        base.salesExecutiveStaffId,
        base.bookedByStaffId,
        base.siteVisitConductedBy,
        record.rawLead?.assignedStaffId,
        record.rawLead?.salesExecutiveStaffId,
      ]
        .map(v => String(v || '').trim())
        .filter(v => v && v.toLowerCase() !== 'unassigned')
    )
  );

  const ownerNames = Array.from(
    new Set(
      [
        base.bookingApprovalRequestedBy,
        base.bookedBySales,
        base.bookedBy,
        base.assignedTo,
        base.salesExecutiveName,
        base.siteVisitConductedByName,
        base.salesExec,
        base.assignedRM,
        record.rawLead?.bookingApprovalRequestedBy,
        record.rawLead?.assignedTo,
      ]
        .map(v => String(v || '').trim())
        .filter(v => v && v.toLowerCase() !== 'unassigned' && v.toLowerCase() !== 'staff')
    )
  );

  // Resolve non-admin booking creator/owner staff first so cross-branch bookings are strictly attributed
  // to the creating/assigned staff member's branch (never hijacked by Super Admin approver or generic project).
  let resolvedAdminBranch: string | null = null;
  const staffCandidates: Array<{ id?: string; name?: string }> = [
    { id: base.bookedByStaffId, name: base.bookingApprovalRequestedBy },
    { id: base.bookedByStaffId, name: base.bookedBySales || base.bookedBy },
    { id: base.assignedStaffId, name: base.assignedTo },
    { id: base.salesExecutiveStaffId, name: base.salesExecutiveName || base.salesExec || base.assignedRM },
    { id: base.siteVisitConductedBy, name: base.siteVisitConductedByName },
    ...ownerIds.map(id => ({ id })),
    ...ownerNames.map(name => ({ name })),
  ];

  for (const cand of staffCandidates) {
    if (!cand.id && !cand.name) continue;
    const match = findStaffDirectoryMatch(staffList, cand.id, cand.name);
    if (match) {
      if (match.branch === 'Head Office' || match.role === 'Super Admin' || match.role === 'Director') {
        resolvedAdminBranch = match.branch;
        continue;
      }
      if (match.branch !== 'Unassigned' && match.branch !== 'All') {
        return { branch: match.branch, ownerIds, ownerNames };
      }
    }
  }

  // Fallback to explicit branch on record or rawLead
  const explicitBranch = normalizeBookingBranchName(base.branch || record.rawLead?.branch);
  if (explicitBranch !== 'Unassigned' && explicitBranch !== 'All') {
    return { branch: explicitBranch, ownerIds, ownerNames };
  }

  // Fallback to project / city hints
  const hintText = [
    base.bookingProjectName,
    base.projectInterested,
    base.projectName,
    base.project,
    base.city,
    base.propertyId,
    base.location,
  ]
    .filter(Boolean)
    .join(' ')
    .toLowerCase();

  if (hintText.includes('virar')) return { branch: 'Virar', ownerIds, ownerNames };
  if (hintText.includes('palghar') || hintText.includes('bafna') || hintText.includes('skyrise')) {
    return { branch: 'Palghar', ownerIds, ownerNames };
  }
  if (hintText.includes('saphale') || hintText.includes('rajlaxmi')) {
    return { branch: 'Saphale', ownerIds, ownerNames };
  }
  if (hintText.includes('boisar') || hintText.includes('casa city') || hintText.includes('fia')) {
    return { branch: 'Boisar', ownerIds, ownerNames };
  }

  if (resolvedAdminBranch) {
    return { branch: resolvedAdminBranch, ownerIds, ownerNames };
  }

  return { branch: 'Unassigned', ownerIds, ownerNames };
}

export function isBookingOwnedByUser(
  user: Partial<Staff> | any,
  ownerIds: string[],
  ownerNames: string[]
): boolean {
  if (!user) return false;
  const userId = String(user.id || '').trim().toLowerCase();
  const userName = String(user.name || '').trim().toLowerCase();

  if (userId && ownerIds.some(id => id.toLowerCase() === userId)) {
    return true;
  }
  if (userName && ownerNames.some(n => {
    const lower = n.toLowerCase();
    return lower === userName || (userName.length >= 4 && lower.includes(userName));
  })) {
    return true;
  }
  return false;
}

/**
 * Enforces role and branch-level access control on any booking/lead-booking record:
 * - Super Admin / Director / Accountant: all branches.
 * - Branch Head / Sales Manager: strictly own branch only.
 * - Sales Executive: strictly own bookings within own assigned branch.
 * - Telecaller / Read-only / Anonymous: denied.
 */
export function canUserAccessBookingRecord(
  user: Partial<Staff> | any | null | undefined,
  record: any,
  staffList: Partial<Staff>[] = []
): boolean {
  if (!user || !record) return false;
  if (canUserViewAllBranchBookings(user)) return true;

  const role = resolveNormalizedBookingRole(user);
  if (role === 'Telecaller' || role === 'Read-only') {
    return false;
  }

  const userBranch = getUserBookingBranch(user, staffList);
  if (!userBranch || userBranch === 'Unassigned' || userBranch === 'Head Office' || userBranch === 'All') {
    return false;
  }

  const { branch: bookingBranch, ownerIds, ownerNames } = resolveBookingRecordBranchAndOwners(record, staffList);
  if (!bookingBranch || bookingBranch === 'Unassigned' || bookingBranch === 'Head Office') {
    return false;
  }

  if (bookingBranch.toLowerCase() !== userBranch.toLowerCase()) {
    return false;
  }

  if (role === 'Branch Head' || role === 'Sales Manager') {
    return true;
  }

  // Regular Sales Executive: strictly own assigned/created bookings inside own branch
  return isBookingOwnedByUser(user, ownerIds, ownerNames);
}

export function scopeBookingRecordsForUser<T>(
  records: T[],
  user?: Partial<Staff> | any | null,
  staffList: Partial<Staff>[] = []
): T[] {
  if (!Array.isArray(records) || records.length === 0) return [];
  if (!user) return [];
  if (canUserViewAllBranchBookings(user)) return records;
  return records.filter(rec => canUserAccessBookingRecord(user, rec, staffList));
}

export function validateBookingBranchQueryAccess(
  user: Partial<Staff> | any | null | undefined,
  requestedBranch?: string | null,
  staffList: Partial<Staff>[] = []
): { allowed: boolean; status: number; reason: string; userBranch: string } {
  if (!user) {
    return {
      allowed: false,
      status: 403,
      reason: 'Access Restricted: Authentication required to access bookings.',
      userBranch: 'Unassigned',
    };
  }

  if (canUserViewAllBranchBookings(user)) {
    return { allowed: true, status: 200, reason: 'Allowed', userBranch: 'All' };
  }

  const role = resolveNormalizedBookingRole(user);
  if (role === 'Telecaller' || role === 'Read-only') {
    return {
      allowed: false,
      status: 403,
      reason: `Access Restricted: Role '${role}' does not have permission to view bookings.`,
      userBranch: getUserBookingBranch(user, staffList),
    };
  }

  const userBranch = getUserBookingBranch(user, staffList);
  if (!userBranch || userBranch === 'Unassigned' || userBranch === 'Head Office') {
    return {
      allowed: false,
      status: 403,
      reason: 'Access Restricted: No branch is assigned to your account.',
      userBranch: 'Unassigned',
    };
  }

  const cleanReq = normalizeBookingBranchName(requestedBranch);
  if (
    requestedBranch &&
    cleanReq !== 'All' &&
    cleanReq !== 'Unassigned' &&
    cleanReq.toLowerCase() !== userBranch.toLowerCase()
  ) {
    return {
      allowed: false,
      status: 403,
      reason: `Access Restricted: Your booking access is restricted to ${userBranch} Branch. Cross-branch access to ${cleanReq} is denied.`,
      userBranch,
    };
  }

  return { allowed: true, status: 200, reason: 'Allowed', userBranch };
}

export function isLeadBookingOrCancelledRecord(lead?: Partial<Lead> | any | null): boolean {
  if (!lead) return false;
  const st = String(lead.status || lead.stage || '').toLowerCase().trim();
  const appSt = String(lead.bookingApprovalStatus || '').toLowerCase().trim();
  const bkSt = String(lead.bookingStatus || '').toLowerCase().trim();
  const hasBookingStatus =
    st === 'booked' ||
    st === 'booking' ||
    st === 'booking done' ||
    st === 'bookings done' ||
    st === 'tentative booking' ||
    st === 'deal closed' ||
    st === 'deal won' ||
    st === 'won' ||
    st === 'booking approved' ||
    st === 'booking cancelled' ||
    bkSt === 'booking cancelled' ||
    appSt === 'cancelled' ||
    appSt === 'rejected' ||
    appSt === 'pending approval' ||
    appSt === 'approved' ||
    Boolean(lead.bookedAt) ||
    Boolean(lead.bookingConducted) ||
    Boolean(lead.bookingUnitNo) ||
    Boolean(lead.bookingValue && String(lead.bookingValue).trim());
  return hasBookingStatus;
}
