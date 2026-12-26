import { Staff, UserRole } from '../types';
import { getEmployeeLocation } from '../projectsData';
import { RAW_STAFF_LIST, getStoredStaffList } from '../data';
import { STAFF_BRANCH_MAP } from '../leadRouting';
import { isLeadBookedOrTerminalForFollowUp } from '../utils/followUpNotificationUtils';

export const PERMISSION_MODULES = [
  'Leads',
  'Pipeline',
  'Bookings',
  'Reports',
  'RevenueReports',
  'Staff',
  'Settings',
  'Assets',
  'Automation',
  'BugTracking',
  'DeleteBugs',
  'Developer',
  'AdminApprovals'
] as const;

export type PermissionModule = typeof PERMISSION_MODULES[number];

/**
 * Central Enterprise Permission Matrix
 * Master definition of module accessibility per normalized role.
 * Single source of truth for all client-side and server-side authorization checks.
 */
export const CENTRAL_PERMISSION_MATRIX: Record<string, Record<PermissionModule, boolean>> = {
  'Super Admin': {
    Leads: true,
    Pipeline: true,
    Bookings: true,
    Reports: true,
    RevenueReports: true, // All branches
    Staff: true,
    Settings: true,
    Assets: true,
    Automation: true,
    BugTracking: true,
    DeleteBugs: true,
    Developer: true,
    AdminApprovals: true,
  },
  'Director': {
    Leads: true,
    Pipeline: true,
    Bookings: true,
    Reports: true,
    RevenueReports: true, // All branches
    Staff: true,
    Settings: false,
    Assets: true,
    Automation: false,
    BugTracking: true,
    DeleteBugs: true,
    Developer: true,
    AdminApprovals: true,
  },
  'Branch Head': {
    Leads: true,
    Pipeline: true,
    Bookings: true,
    Reports: true,
    RevenueReports: true, // Strictly restricted to own branch only
    Staff: false,
    Settings: false,
    Assets: true,
    Automation: false,
    BugTracking: false,
    DeleteBugs: false,
    Developer: false,
    AdminApprovals: false,
  },
  'Sales Manager': {
    Leads: true,
    Pipeline: true,
    Bookings: true,
    Reports: true,
    RevenueReports: false, // Sales Head & Sales Managers blocked from Revenue & Collections
    Staff: true,
    Settings: false,
    Assets: true,
    Automation: false,
    BugTracking: true,
    DeleteBugs: false, // Managers can triage bugs but cannot permanently delete them
    Developer: false,
    AdminApprovals: false,
  },
  'Sales Executive': {
    Leads: true,
    Pipeline: true,
    Bookings: true, // Strictly own bookings within own assigned branch
    Reports: false,
    RevenueReports: false, // Blocked -> 403 / Access Restricted
    Staff: false,          // Blocked from settings/users -> 403 / Access Restricted
    Settings: false,       // Blocked
    Assets: true,
    Automation: false,
    BugTracking: false,    // Blocked from admin/bugs -> 403 / Access Restricted
    DeleteBugs: false,     // Must not be able to delete bug reports -> 403 / Access Restricted
    Developer: false,
    AdminApprovals: false,
  },
  'Telecaller': {
    Leads: true,
    Pipeline: false,
    Bookings: true, // Strictly own bookings only (scoped via canUserAccessBookingRecord)
    Reports: false,
    RevenueReports: false, // Blocked -> 403 / Access Restricted
    Staff: false,          // Blocked from settings/users -> 403 / Access Restricted
    Settings: false,       // Blocked
    Assets: true,
    Automation: false,
    BugTracking: false,    // Blocked from admin/bugs -> 403 / Access Restricted
    DeleteBugs: false,     // Must not be able to delete bug reports -> 403 / Access Restricted
    Developer: false,
    AdminApprovals: false,
  },
  'Accountant': {
    Leads: false,
    Pipeline: false,
    Bookings: true,
    Reports: true,
    RevenueReports: false, // Blocked from Revenue & Collections unless specified
    Staff: false,
    Settings: false,
    Assets: false,
    Automation: false,
    BugTracking: false,
    DeleteBugs: false,
    Developer: false,
    AdminApprovals: false,
  },
  'Read-only': {
    Leads: false,
    Pipeline: false,
    Bookings: false,
    Reports: true,
    RevenueReports: false,
    Staff: false,
    Settings: false,
    Assets: false,
    Automation: false,
    BugTracking: false,
    DeleteBugs: false,
    Developer: false,
    AdminApprovals: false,
  },
};

/**
 * Checks if the user is a Super Admin or Director (unrestricted enterprise access)
 */
export function isSuperAdminOrDirector(user?: Staff | any): boolean {
  if (!user) return false;
  const role = (user.role || '').toLowerCase().trim();
  const name = (user.name || '').toLowerCase().trim();
  const id = (user.id || '').toLowerCase().trim();
  const email = (user.email || '').toLowerCase().trim();

  return (
    id === 'emp_1' ||
    id === 'emp_2' ||
    role === 'super admin' ||
    role === 'director' ||
    name.includes('sandeep sharma') ||
    name.includes('hemlata sharma') ||
    email.includes('sandeep.sharma') ||
    email.includes('hemlata.sharma')
  );
}

/**
 * Verifies if the staff member is a genuine Branch Head.
 * Strict checks prevent combined designations like 'Telecaller & Sales Executive',
 * BD Executives, or Sales Head (Yogesh) from falsely matching Branch Head.
 */
export function isActualBranchHeadUser(user?: Staff | any): boolean {
  if (!user) return false;
  const id = (user.id || '').toLowerCase().trim();
  const name = (user.name || '').toLowerCase().trim();
  const desig = (user.designation || '').toLowerCase().trim();
  const role = (user.role || '').toLowerCase().trim();

  // Known Branch Head IDs:
  // emp_3: Pooja Pandey (Boisar)
  // emp_4: Arvind Sharma (Virar)
  // emp_5: Shubham Pandey (Palghar)
  // emp_6: Nandani Yadav (Saphale)
  if (id === 'emp_3' || id === 'emp_4' || id === 'emp_5' || id === 'emp_6') {
    return true;
  }

  // Known Branch Head Names
  if (
    name.includes('pooja pandey') ||
    name.includes('arvind sharma') ||
    name.includes('shubham pandey') ||
    name.includes('nandani yadav')
  ) {
    return true;
  }

  // Explicit rejections: Yogesh (Sales Head), combined designations, telecallers, and executives
  if (name.includes('yogesh') || desig.includes('sales head')) return false;
  if (desig.includes('telecaller') || role.includes('telecaller')) return false;
  if (desig.includes('business d') || desig.includes('closing') || desig.includes('sourcing')) return false;
  if (desig.includes('sales executive') || role.includes('executive')) return false;

  // Strict match on branch head role or designation
  if (role === 'branch head') return true;
  if (
    desig === 'branch head boisar' ||
    desig === 'branch head virar' ||
    desig === 'branch head palghar' ||
    desig === 'branch head saphale' ||
    (desig.startsWith('branch head') && !desig.includes('&'))
  ) {
    return true;
  }

  return false;
}

/**
 * Determines the normalized primary role for permission enforcement,
 * ensuring combined designations like 'Telecaller & Sales Executive' are classified accurately.
 */
export function getNormalizedStaffRole(user?: Staff | any): UserRole {
  if (!user) return 'Telecaller';
  const role = (user.role || '').trim();
  const desig = (user.designation || '').toLowerCase().trim();
  const name = (user.name || '').toLowerCase().trim();

  if (isSuperAdminOrDirector(user)) {
    return role === 'Director' ? 'Director' : 'Super Admin';
  }

  if (isActualBranchHeadUser(user)) {
    return 'Branch Head';
  }

  if (name.includes('yogesh') || desig.includes('sales head') || role === 'Sales Manager') {
    return 'Sales Manager';
  }

  if (
    role === 'Accountant' ||
    user.id === 'emp_accounts' ||
    name.includes('nandani jha') ||
    desig.includes('accountant')
  ) {
    return 'Accountant';
  }

  // Combined designation: 'Telecaller & Sales Executive' (Tanvi, Devanshi) -> Sales Executive
  if (
    desig.includes('telecaller & sales executive') ||
    (desig.includes('telecaller') && desig.includes('sales'))
  ) {
    return 'Sales Executive';
  }

  if (role === 'Telecaller' || desig.includes('telecaller') || desig.includes('telecalling')) {
    return 'Telecaller';
  }

  if (role === 'Sales Executive' || desig.includes('sales executive') || desig.includes('executive')) {
    return 'Sales Executive';
  }

  return 'Sales Executive';
}

/**
 * Central Permission Guard for Reports > Revenue & Collections
 * Only Super Admin, Director and Branch Heads (own branch only) are permitted.
 * Blocked for Sales Head (Yogesh), Tanvi, Telecallers, BD Executives, and Shashank.
 */
export function canAccessRevenueReports(user?: Staff | any): {
  allowed: boolean;
  scope: 'all' | 'own_branch' | 'none';
  branch?: string;
  reason?: string;
} {
  if (!user) {
    return {
      allowed: false,
      scope: 'none',
      reason: 'Authentication required. Access Restricted.'
    };
  }

  // 1. Super Admin & Director -> Full Global Access (All Branches)
  if (isSuperAdminOrDirector(user)) {
    return { allowed: true, scope: 'all' };
  }

  // 2. Genuine Branch Heads -> Strictly their own branch from their profile
  if (isActualBranchHeadUser(user)) {
    const branch = getEmployeeLocation(user);
    return { allowed: true, scope: 'own_branch', branch };
  }

  // 3. Blocked for all other roles (Telecaller, Sales Executive, Sales Manager, Accountant, etc.)
  const normalizedRole = getNormalizedStaffRole(user);
  return {
    allowed: false,
    scope: 'none',
    reason: `Access Restricted: Reports > Revenue & Collections is restricted for ${normalizedRole}. Only Super Admin, Director, and Branch Heads are authorized.`
  };
}

/**
 * Only Admin (Super Admin / Director) and Branch Head may edit booking forms and details.
 * Accountants and other roles must not be allowed to edit booking forms.
 */
export function canEditBookingForms(user?: Staff | any): boolean {
  if (!user) return false;
  const role = getNormalizedStaffRole(user);
  if (role === 'Accountant') return false;
  return isSuperAdminOrDirector(user) || isActualBranchHeadUser(user);
}

/**
 * General Module Access Check based on Central Permission Matrix
 */
export function canAccessModule(user: Staff | any, module: PermissionModule): boolean {
  if (!user) return false;

  if (module === 'RevenueReports') {
    return canAccessRevenueReports(user).allowed;
  }

  // Super Admin bypass
  if (isSuperAdminOrDirector(user)) {
    return true;
  }

  const normalizedRole = getNormalizedStaffRole(user);
  const matrix = CENTRAL_PERMISSION_MATRIX[normalizedRole];
  if (matrix && typeof matrix[module] === 'boolean') {
    return matrix[module];
  }

  return false;
}

/**
 * Maps a given CRM view name / route to its required permission module.
 */
export function getViewRequiredModule(viewName: string): PermissionModule | null {
  if (!viewName) return null;
  const v = viewName.toLowerCase().trim().replace(/^\/+/, '');

  // Specific high-priority view routes
  if (
    v === 'reports/revenue' ||
    v === 'reports/revenue-report' ||
    v === 'reports/collections' ||
    v.startsWith('reports/revenue')
  ) {
    return 'RevenueReports';
  }

  if (
    v === 'settings/users' ||
    v === 'staff' ||
    v === 'staff-list' ||
    v === 'settings/staff' ||
    v.startsWith('settings/users')
  ) {
    return 'Staff';
  }

  if (
    v === 'admin/bugs' ||
    v === 'bugs' ||
    v === 'admin/bug-tracking' ||
    v.startsWith('admin/bugs')
  ) {
    return 'BugTracking';
  }

  if (v === 'kpm' || v.startsWith('kpm')) {
    return 'Developer';
  }

  if (v === 'bookings/admin-approvals') {
    return 'AdminApprovals';
  }

  // Prefix routes
  if (v.startsWith('settings')) {
    if (v === 'settings/employee-targets') return null; // Targets accessible to all staff
    return 'Settings';
  }

  if (v.startsWith('reports')) {
    return 'Reports';
  }

  if (v.startsWith('bookings') || v === 'post-sales') {
    return 'Bookings';
  }

  if (v.startsWith('automation')) {
    return 'Automation';
  }

  if (v.startsWith('assets')) {
    return 'Assets';
  }

  if (
    v.startsWith('leads') ||
    v === 'followups' ||
    v.startsWith('conversations/followups') ||
    v === 'prospect' ||
    v === 'opportunity' ||
    v === 'unassigned' ||
    v === 'closed'
  ) {
    return 'Leads';
  }

  if (v === 'pipeline' || v === 'kanban') {
    return 'Pipeline';
  }

  return null; // Public / open views like dashboard, login, profile, tasks, conversations
}

/**
 * Checks whether a staff member can access a given view route.
 * Returns HTTP status (200 vs 403) and explanatory reason.
 */
export function canAccessView(user: Staff | any, viewName: string): {
  allowed: boolean;
  status: number;
  reason: string;
  module?: PermissionModule;
} {
  const reqModule = getViewRequiredModule(viewName);
  if (!reqModule) {
    return { allowed: true, status: 200, reason: 'Allowed' };
  }

  if (!user) {
    return {
      allowed: false,
      status: 403,
      reason: `Access Restricted: Authentication required to view ${viewName}.`,
      module: reqModule,
    };
  }

  // Super Admin & Director bypass
  if (isSuperAdminOrDirector(user)) {
    return { allowed: true, status: 200, reason: 'Allowed' };
  }

  // Revenue Reports special branch handling
  if (reqModule === 'RevenueReports') {
    const rev = canAccessRevenueReports(user);
    if (!rev.allowed) {
      return {
        allowed: false,
        status: 403,
        reason: rev.reason || 'Access Restricted: Reports > Revenue & Collections is restricted for your role.',
        module: reqModule,
      };
    }
    return { allowed: true, status: 200, reason: 'Allowed', module: reqModule };
  }

  const normalizedRole = getNormalizedStaffRole(user);
  const matrix = CENTRAL_PERMISSION_MATRIX[normalizedRole];
  const isAllowed = matrix ? matrix[reqModule] : false;

  if (!isAllowed) {
    let specificMsg = `Access Restricted: Your role (${normalizedRole}) does not have permission to view ${viewName}.`;
    const v = viewName.toLowerCase().trim().replace(/^\/+/, '');
    if (v === 'settings/users' || v === 'staff' || v.startsWith('settings/users')) {
      specificMsg = `Access Restricted: Users and staff management (/settings/users) is restricted for ${normalizedRole}. Only Super Admin and authorized management can access user settings.`;
    } else if (v === 'admin/bugs' || v === 'bugs' || v.startsWith('admin/bugs')) {
      specificMsg = `Access Restricted: Bug Reports & Telemetry dashboard (/admin/bugs) is restricted for ${normalizedRole}. Only Super Admin, Director, and Sales Managers can review telemetry.`;
    } else if (v === 'reports/revenue' || v.startsWith('reports/revenue')) {
      specificMsg = `Access Restricted: Reports > Revenue & Collections is restricted for ${normalizedRole}. Only Super Admin, Director, and Branch Heads can access revenue reports.`;
    }

    return {
      allowed: false,
      status: 403,
      reason: specificMsg,
      module: reqModule,
    };
  }

  return { allowed: true, status: 200, reason: 'Allowed', module: reqModule };
}

/**
 * Checks whether a staff member can execute a given HTTP method on an API endpoint.
 * Returns HTTP status (200 vs 403) and explanatory reason.
 */
export function canAccessEndpoint(user: Staff | any, method: string, path: string): {
  allowed: boolean;
  status: number;
  reason: string;
  module?: PermissionModule;
} {
  const m = (method || 'GET').toUpperCase();
  const cleanPath = (path || '').toLowerCase().split('?')[0].replace(/\/+$/, '');

  // 1. Delete bug reports (DELETE /api/bugs/:id, DELETE /api/bugs/all, etc.)
  if (cleanPath.startsWith('/api/bugs') && m === 'DELETE') {
    if (!user || !canAccessModule(user, 'DeleteBugs')) {
      const role = user ? getNormalizedStaffRole(user) : 'Anonymous';
      return {
        allowed: false,
        status: 403,
        reason: `Access Restricted: Role '${role}' does not have permission to delete bug reports. Bug records are immutable for this profile.`,
        module: 'DeleteBugs'
      };
    }
    return { allowed: true, status: 200, reason: 'Allowed', module: 'DeleteBugs' };
  }

  // 2. View/Read bug reports (GET /api/bugs)
  if (cleanPath.startsWith('/api/bugs') && (m === 'GET' || m === 'PATCH')) {
    if (!user || !canAccessModule(user, 'BugTracking')) {
      const role = user ? getNormalizedStaffRole(user) : 'Anonymous';
      return {
        allowed: false,
        status: 403,
        reason: `Access Restricted: Role '${role}' does not have permission to access the Bug Reports & Telemetry API (/admin/bugs).`,
        module: 'BugTracking'
      };
    }
    return { allowed: true, status: 200, reason: 'Allowed', module: 'BugTracking' };
  }

  // 3. Ingesting bug telemetry (POST /api/bugs) is open for telemetry logging
  if (cleanPath === '/api/bugs' && m === 'POST') {
    return { allowed: true, status: 200, reason: 'Allowed' };
  }

  // 4. Lead merge operations (POST /api/leads/merge, POST /api/leads/batch-merge)
  if (cleanPath.startsWith('/api/leads/merge') || cleanPath.startsWith('/api/leads/batch-merge')) {
    const role = user ? getNormalizedStaffRole(user) : 'Anonymous';
    if (!user || role === 'Telecaller' || role === 'Sales Executive' || role === 'Accountant' || (role as string) === 'Read-only') {
      return {
        allowed: false,
        status: 403,
        reason: `Access Restricted: Role '${role}' does not have permission to perform lead merge operations.`,
        module: 'Leads'
      };
    }
    return { allowed: true, status: 200, reason: 'Allowed', module: 'Leads' };
  }

  // 5. AI Business Insights (POST /api/ai/business-insights)
  if (cleanPath.startsWith('/api/ai/business-insights')) {
    if (!user || !canAccessModule(user, 'Reports')) {
      const role = user ? getNormalizedStaffRole(user) : 'Anonymous';
      return {
        allowed: false,
        status: 403,
        reason: `Access Restricted: Role '${role}' does not have permission to access AI business insights reports.`,
        module: 'Reports'
      };
    }
    return { allowed: true, status: 200, reason: 'Allowed', module: 'Reports' };
  }

  // 6. Booking endpoints (GET /api/bookings, GET /api/bookings/:id, POST/PUT/PATCH /api/bookings)
  if (cleanPath === '/api/tags' || cleanPath.startsWith('/api/tags/')) {
    if (!user) {
      return {
        allowed: false,
        status: 403,
        reason: 'Authentication required to access CRM tags.',
        module: 'Settings',
      };
    }
    if (m !== 'GET' && m !== 'HEAD') {
      const role = getNormalizedStaffRole(user);
      if (!isSuperAdminOrDirector(user) && role !== 'Branch Head' && !canAccessModule(user, 'Settings')) {
        return {
          allowed: false,
          status: 403,
          reason: `Access Restricted: Role '${role}' cannot modify CRM tags.`,
          module: 'Settings',
        };
      }
    }
    return { allowed: true, status: 200, reason: 'Allowed', module: 'Settings' };
  }

  if (cleanPath.startsWith('/api/accepted-bookings')) {
    const role = user ? getNormalizedStaffRole(user) : 'Anonymous';
    if (!user || (!canAccessModule(user, 'Bookings') && !isSuperAdminOrDirector(user) && role !== 'Accountant')) {
      return {
        allowed: false,
        status: 403,
        reason: `Access Restricted: Role '${role}' does not have permission to access accepted bookings.`,
        module: 'Bookings',
      };
    }
    if (m !== 'GET' && m !== 'HEAD' && role === 'Accountant') {
      return {
        allowed: false,
        status: 403,
        reason: 'Access Restricted: Accountants have read-only access to accepted booking ledgers.',
        module: 'Bookings',
      };
    }
    return { allowed: true, status: 200, reason: 'Allowed', module: 'Bookings' };
  }

  if (cleanPath.startsWith('/api/booking-notifications')) {
    const role = user ? getNormalizedStaffRole(user) : 'Anonymous';
    if (!user || role === 'Accountant' || !canAccessModule(user, 'Bookings')) {
      return {
        allowed: false,
        status: 403,
        reason: `Access Restricted: Role '${role}' does not have permission to access booking approval notifications.`,
        module: 'Bookings',
      };
    }
    return { allowed: true, status: 200, reason: 'Allowed', module: 'Bookings' };
  }

  if (cleanPath.startsWith('/api/bookings')) {
    const role = user ? getNormalizedStaffRole(user) : 'Anonymous';
    if (!user || (!canAccessModule(user, 'Bookings') && !isSuperAdminOrDirector(user) && role !== 'Accountant')) {
      return {
        allowed: false,
        status: 403,
        reason: `Access Restricted: Role '${role}' does not have permission to access bookings.`,
        module: 'Bookings',
      };
    }
    if (m !== 'GET' && m !== 'HEAD') {
      if (role === 'Accountant') {
        return {
          allowed: false,
          status: 403,
          reason: 'Access Restricted: Accountants do not have permission to create or edit booking forms. Only Admin and Branch Head can edit booking details.',
          module: 'Bookings',
        };
      }
      if ((m === 'PUT' || m === 'PATCH' || m === 'DELETE') && !canEditBookingForms(user)) {
        return {
          allowed: false,
          status: 403,
          reason: `Access Restricted: Role '${role}' cannot edit booking forms. Only Admin and Branch Head have booking form edit permission.`,
          module: 'Bookings',
        };
      }
    }
    return { allowed: true, status: 200, reason: 'Allowed', module: 'Bookings' };
  }

  // 7. Follow-ups API (GET /api/followups) — strictly requires Leads module access (blocked for Accountant / Read-only)
  if (cleanPath === '/api/followups' || cleanPath.startsWith('/api/followups/')) {
    if (!user || !canAccessModule(user, 'Leads')) {
      const role = user ? getNormalizedStaffRole(user) : 'Anonymous';
      return {
        allowed: false,
        status: 403,
        reason: `Access Restricted: Role '${role}' does not have permission to access follow-up leads.`,
        module: 'Leads',
      };
    }
    return { allowed: true, status: 200, reason: 'Allowed', module: 'Leads' };
  }

  // 8. General leads listing / access (GET /api/leads) — allow Bookings/Reports roles (e.g. Accountant) to hydrate booking & invoice records
  if (cleanPath === '/api/leads' && m === 'GET') {
    if (user && !canAccessModule(user, 'Leads') && !canAccessModule(user, 'Bookings') && !canAccessModule(user, 'Reports')) {
      const role = getNormalizedStaffRole(user);
      return {
        allowed: false,
        status: 403,
        reason: `Access Restricted: Role '${role}' does not have permission to access Leads.`,
        module: 'Leads'
      };
    }
  }

  // 9. Single lead lookup (GET /api/leads/:id)
  if (
    cleanPath.startsWith('/api/leads/') &&
    m === 'GET' &&
    cleanPath !== '/api/leads/pending-webhooks' &&
    cleanPath !== '/api/leads/sla-status'
  ) {
    if (!user || (!canAccessModule(user, 'Leads') && !canAccessModule(user, 'Bookings'))) {
      const role = user ? getNormalizedStaffRole(user) : 'Anonymous';
      return {
        allowed: false,
        status: 403,
        reason: `Access Restricted: Role '${role}' does not have permission to access individual lead details.`,
        module: 'Leads',
      };
    }
    return { allowed: true, status: 200, reason: 'Allowed', module: 'Leads' };
  }

  return { allowed: true, status: 200, reason: 'Allowed' };
}

/**
 * Extracts staff user identity from an incoming HTTP request across:
 * - Headers (x-user-id, x-staff-id, x-user-role, Authorization: Bearer <id>)
 * - Cookies (crm_user_id, crm_user_role)
 * - Query parameters (?userId=..., ?role=...)
 * - Request body (userId, currentUserId, userRole)
 */
export function extractUserFromRequest(req: any): Staff | null {
  if (!req) return null;

  const headers = req.headers || {};
  const query = req.query || {};
  const body = req.body || {};

  // 1. Headers
  const headerUserId = (headers['x-user-id'] || headers['x-staff-id']) as string;
  const headerRole = headers['x-user-role'] as string;
  let bearerId = '';
  const authHeader = headers['authorization'] || '';
  if (typeof authHeader === 'string' && authHeader.startsWith('Bearer ')) {
    bearerId = authHeader.substring(7).trim();
  }

  // 2. Cookies
  const cookies: Record<string, string> = {};
  const rawCookie = headers.cookie || '';
  if (typeof rawCookie === 'string' && rawCookie) {
    rawCookie.split(';').forEach(c => {
      const [key, ...v] = c.trim().split('=');
      if (key) {
        cookies[key] = decodeURIComponent(v.join('='));
      }
    });
  }
  const cookieUserId = cookies['crm_user_id'] || cookies['boss_crm_user_id'];
  const cookieRole = cookies['crm_user_role'] || cookies['boss_crm_user_role'];

  // 3. Query params
  const queryUserId = (query.userId || query.user_id || query.staffId || query.staff_id) as string;
  const queryRole = (query.role || query.userRole || query.user_role) as string;

  // 4. Request body
  const bodyUserId = (body.userId || body.currentUserId || body.staffId || (body.currentUser && body.currentUser.id)) as string;
  const bodyRole = (body.userRole || body.role || (body.currentUser && body.currentUser.role)) as string;

  const resolvedUserId = headerUserId || bearerId || cookieUserId || queryUserId || bodyUserId;
  const resolvedRole = headerRole || cookieRole || queryRole || bodyRole;

  if (resolvedUserId) {
    const cleanId = String(resolvedUserId).trim();
    const matched = (getStoredStaffList() || RAW_STAFF_LIST || []).find(
      s => s.id === cleanId ||
           s.name.toLowerCase() === cleanId.toLowerCase() ||
           s.email.toLowerCase() === cleanId.toLowerCase()
    );
    if (matched) {
      return matched;
    }
  }

  if (resolvedRole) {
    const cleanRole = String(resolvedRole).trim();
    // Return a standardized proxy staff object matching the given role
    return {
      id: `role_${cleanRole.toLowerCase().replace(/[^a-z0-9]/g, '_')}`,
      name: `${cleanRole} User`,
      email: `${cleanRole.toLowerCase().replace(/[^a-z0-9]/g, '_')}@growmore.com`,
      phone: '+91 00000 00000',
      department: cleanRole === 'Telecaller' ? 'Telecalling' : 'Sales',
      designation: cleanRole,
      role: cleanRole as any,
      status: 'Active',
      joiningDate: '2024-01-01',
      location: 'Head Office',
      avatar: '',
      idNo: '-'
    };
  }

  return null;
}

/**
 * Generates a beautiful, high-contrast, modern HTML page for 403 Forbidden Access Restricted responses.
 */
export function renderAccessRestrictedHtml(viewName: string, reason: string): string {
  const safeReason = (reason || 'Access Restricted: You do not have permission to view this section under the central enterprise permission matrix.')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
  const safeView = (viewName || 'Requested View').replace(/</g, '&lt;').replace(/>/g, '&gt;');

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>403 - Access Restricted | Growmore CRM</title>
  <style>
    * { box-sizing: border-box; margin: 0; padding: 0; }
    body {
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif;
      background-color: #0b0f19;
      color: #f8fafc;
      min-height: 100vh;
      display: flex;
      align-items: center;
      justify-content: center;
      padding: 24px;
    }
    .card {
      max-width: 540px;
      width: 100%;
      background: #111827;
      border: 1px solid #1f2937;
      border-radius: 28px;
      padding: 44px 36px;
      text-align: center;
      box-shadow: 0 25px 50px -12px rgba(0, 0, 0, 0.7);
    }
    .icon-wrapper {
      width: 68px;
      height: 68px;
      border-radius: 22px;
      background: rgba(244, 63, 94, 0.12);
      border: 1px solid rgba(244, 63, 94, 0.28);
      color: #f43f5e;
      display: inline-flex;
      align-items: center;
      justify-content: center;
      font-size: 32px;
      margin-bottom: 22px;
    }
    .badge {
      display: inline-block;
      padding: 4px 14px;
      background: rgba(244, 63, 94, 0.18);
      color: #fb7185;
      border: 1px solid rgba(244, 63, 94, 0.3);
      border-radius: 9999px;
      font-size: 11px;
      font-weight: 800;
      letter-spacing: 0.08em;
      text-transform: uppercase;
      margin-bottom: 14px;
    }
    h1 {
      font-size: 24px;
      font-weight: 900;
      color: #ffffff;
      margin-bottom: 10px;
      letter-spacing: -0.02em;
    }
    .view-chip {
      display: inline-block;
      font-family: monospace;
      font-size: 12px;
      background: #1e293b;
      color: #94a3b8;
      padding: 3px 10px;
      border-radius: 8px;
      border: 1px solid #334155;
      margin-bottom: 18px;
    }
    p {
      font-size: 13.5px;
      color: #94a3b8;
      line-height: 1.6;
      margin-bottom: 28px;
    }
    .btn {
      display: inline-block;
      background: #00AFD1;
      color: #ffffff;
      font-weight: 700;
      font-size: 13px;
      padding: 12px 28px;
      border-radius: 14px;
      text-decoration: none;
      transition: all 0.2s;
      box-shadow: 0 4px 14px rgba(0, 175, 209, 0.3);
    }
    .btn:hover {
      background: #0098b8;
      transform: translateY(-1px);
    }
  </style>
</head>
<body>
  <div class="card">
    <div class="icon-wrapper">🔒</div>
    <br />
    <span class="badge">403 Forbidden</span>
    <h1>Access Restricted</h1>
    <div class="view-chip">${safeView}</div>
    <p>${safeReason}</p>
    <a href="/?view=dashboard" class="btn">Return to CRM Dashboard</a>
  </div>
</body>
</html>`;
}

/**
 * Limits the list of allowed assignees for lead creation and assignment based on the current user's role:
 * - Super Admin / MD / CEO / Director: Can assign to all staff.
 * - Branch Head: Can assign to themselves and members of their branch team (strictly excluding MD / Super Admin).
 * - Telecallers / Sales Executives: Can assign only to themselves (or to members of their own branch team, strictly excluding MD / Super Admin).
 *
 * @param currentUser The staff member attempting to assign or creating a lead.
 * @param allStaff Complete list of staff. Defaults to stored/runtime staff list.
 * @param allowBranchTeam Whether telecallers/sales execs are allowed to assign to branch colleagues (default: true).
 */
export function getAllowedAssignees(
  currentUser?: Staff | any | null,
  allStaff?: Staff[],
  allowBranchTeam: boolean = true
): Staff[] {
  const staffPool = (allStaff && allStaff.length > 0) ? allStaff : (getStoredStaffList() || RAW_STAFF_LIST);
  if (!currentUser) return staffPool;

  // 1. Super Admin / MD / CEO / Director: Unrestricted assignment to any staff member
  if (isSuperAdminOrDirector(currentUser)) {
    return staffPool;
  }

  const userRole = getNormalizedStaffRole(currentUser);
  const userBranch = (STAFF_BRANCH_MAP[currentUser.id] || currentUser.branch || currentUser.location || '').toLowerCase();

  // Helper to determine if a target staff is an Admin / MD / Director
  const isTargetAdmin = (s: Staff) => {
    return isSuperAdminOrDirector(s) || s.id === 'emp_1' || s.id === 'emp_2' || (s.role || '').toLowerCase().includes('admin') || (s.designation || '').toLowerCase().includes('md');
  };

  // 2. Branch Head: Can assign to self and members of their own branch team (never to MD/Admin)
  if (isActualBranchHeadUser(currentUser) || userRole === 'Branch Head' || userRole === 'Sales Manager') {
    return staffPool.filter(s => {
      if (s.id === currentUser.id) return true;
      if (isTargetAdmin(s)) return false;
      const sBranch = (STAFF_BRANCH_MAP[s.id] || s.branch || s.location || '').toLowerCase();
      return Boolean(userBranch && sBranch && userBranch === sBranch);
    });
  }

  // 3. Telecaller / Sales Executive / Operational staff:
  // Can assign only to themselves, or to operational staff in their same branch team (strictly never MD / Sandeep Sharma / Admin)
  return staffPool.filter(s => {
    // Always allowed to assign to themselves
    if (s.id === currentUser.id) return true;

    // If branch team assignment is disallowed for this mode, strictly only self
    if (!allowBranchTeam) return false;

    // Strictly exclude MD, Super Admin, Director, and Head Office
    if (isTargetAdmin(s)) return false;

    // Must be in the exact same branch
    const sBranch = (STAFF_BRANCH_MAP[s.id] || s.branch || s.location || '').toLowerCase();
    return Boolean(userBranch && sBranch && userBranch === sBranch);
  });
}

/**
 * Validates whether a user is authorized to assign a lead to targetStaffId.
 * Enforces role boundaries both in UI forms and on the server.
 */
export function isLeadAssigneeAllowed(
  currentUser?: Staff | any | null,
  targetStaffId?: string,
  allStaff?: Staff[]
): { allowed: boolean; reason?: string } {
  if (!currentUser) return { allowed: true };

  const cleanTargetId = (targetStaffId || '').trim();
  // Self assignment is always permitted
  if (!cleanTargetId || cleanTargetId === 'self' || cleanTargetId === currentUser.id) {
    return { allowed: true };
  }

  // Super Admin / MD can assign to anyone
  if (isSuperAdminOrDirector(currentUser)) {
    return { allowed: true };
  }

  const staffPool = (allStaff && allStaff.length > 0) ? allStaff : (getStoredStaffList() || RAW_STAFF_LIST);
  const targetStaff = staffPool.find(s => s.id === cleanTargetId);

  // Explicit check: Telecaller or Sales Exec assigning to MD / Super Admin
  if (cleanTargetId === 'emp_1' || cleanTargetId === 'emp_2' || (targetStaff && isSuperAdminOrDirector(targetStaff))) {
    return {
      allowed: false,
      reason: `Access Restricted: ${getNormalizedStaffRole(currentUser)}s cannot assign leads to the Managing Director or Super Admin.`
    };
  }

  // Check against allowed assignees pool
  const allowed = getAllowedAssignees(currentUser, staffPool, true);
  const isMatch = allowed.some(s => s.id === cleanTargetId);

  if (!isMatch) {
    return {
      allowed: false,
      reason: `Access Restricted: ${getNormalizedStaffRole(currentUser)}s can assign leads only to themselves or their branch team.`
    };
  }

  return { allowed: true };
}

/**
 * Once a lead enters Unqualified, Lost, or Booking/Booked stage, it must remain in that stage
 * unless explicitly changed by an authorized user (Super Admin, Director, or own-branch Branch Head / Sales Manager).
 */
export function canAuthorizedUserChangeTerminalStage(
  user?: Staff | any | null,
  existingLead?: any,
  nextStatus?: string,
  allStaff?: Staff[]
): { allowed: boolean; reason?: string } {
  if (!existingLead || !isLeadBookedOrTerminalForFollowUp(existingLead)) {
    return { allowed: true };
  }

  const existingStatusLower = String(existingLead.status || existingLead.stage || '').trim().toLowerCase();
  const nextStatusLower = String(nextStatus || existingStatusLower).trim().toLowerCase();

  // No stage change requested (keeping same stage)
  if (!nextStatusLower || nextStatusLower === existingStatusLower) {
    return { allowed: true };
  }

  // Booking-to-booking alias transitions (e.g., Booking Done <-> Booked) stay within Booking stage
  const isBookingAlias = (s: string) =>
    ['booked', 'booking', 'booking done', 'bookings done', 'deal closed', 'won', 'booking pending approval'].includes(s);
  if (isBookingAlias(existingStatusLower) && isBookingAlias(nextStatusLower)) {
    return { allowed: true };
  }

  if (!user) {
    return {
      allowed: false,
      reason: `Lead "${existingLead.name || existingLead.id}" is locked in stage "${existingLead.status}" and can only be changed by an authorized user.`,
    };
  }

  if (isSuperAdminOrDirector(user)) {
    return { allowed: true };
  }

  const role = getNormalizedStaffRole(user);
  if (isActualBranchHeadUser(user) || role === 'Sales Manager') {
    const userBranch = (STAFF_BRANCH_MAP[user.id] || getEmployeeLocation(user) || '').toLowerCase();
    const staffPool = (allStaff && allStaff.length > 0) ? allStaff : (getStoredStaffList() || RAW_STAFF_LIST);
    const assignedMember = existingLead.assignedStaffId
      ? staffPool.find(s => s.id === existingLead.assignedStaffId)
      : null;
    const leadBranch = String(
      (assignedMember && (STAFF_BRANCH_MAP[assignedMember.id] || assignedMember.location || (assignedMember as any).branch)) ||
      existingLead.branch ||
      ''
    ).toLowerCase();

    if (!leadBranch || !userBranch || userBranch === 'all locations' || userBranch === leadBranch || leadBranch.includes(userBranch)) {
      return { allowed: true };
    }
    return {
      allowed: false,
      reason: `Access Restricted: Branch Heads can only modify "${existingLead.status}" stage for leads in their own branch (${userBranch}).`,
    };
  }

  return {
    allowed: false,
    reason: `Stage Locked: "${existingLead.status}" leads remain in this stage unless explicitly changed by an authorized Admin or Branch Head.`,
  };
}
