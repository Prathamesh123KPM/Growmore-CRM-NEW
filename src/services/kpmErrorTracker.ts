/**
 * KPM Developer Dashboard Error Tracker Service
 * Automatic capturing, grouping, deduplication, and persistence of technical issues.
 */

import { isDemoModeAllowed } from '../utils/envUtils';

export type KpmErrorType = 'js' | 'api' | 'supabase' | 'auth' | 'network' | 'ui' | 'form' | 'manual';
export type KpmSeverity = 'critical' | 'high' | 'medium' | 'low';
export type KpmStatus = 'Open' | 'In Progress' | 'Fixed' | 'Testing' | 'Closed' | 'Reopened';

export interface KpmOccurrence {
  timestamp: string;
  route: string;
  userId?: string;
  userRole?: string;
  errorMessage?: string;
  browser?: string;
}

export interface KpmActivity {
  id: string;
  timestamp: string;
  actor: string;
  action: string;
  details?: string;
}

export interface KpmIssue {
  id: string; // e.g. "KPM-101"
  fingerprint: string;
  title: string;
  description: string;
  module: string;
  route: string;
  errorType: KpmErrorType;
  severity: KpmSeverity;
  status: KpmStatus;
  occurrences: number;
  firstSeen: string;
  lastSeen: string;
  assignedDeveloper?: string;
  errorMessage?: string;
  stackTrace?: string;
  apiEndpoint?: string;
  apiMethod?: string;
  apiStatus?: number;
  userSafeInfo?: {
    id?: string;
    role?: string;
    branch?: string;
  };
  deviceInfo?: {
    browser?: string;
    os?: string;
    screen?: string;
    userAgent?: string;
  };
  stepsToReproduce?: string;
  expectedResult?: string;
  actualResult?: string;
  developerNotes?: string[];
  activityTimeline: KpmActivity[];
  occurrenceHistory: KpmOccurrence[];
  screenshotUrl?: string;
  isUserSubmitted?: boolean;
  source?: 'bug_report' | 'manual' | 'auto';
}

const STORAGE_KEY = 'growmore_kpm_issues_v1';
const KPM_EVENT = 'kpm_issues_updated';

// Helper: safe credential scrubber
export function sanitizeValue(text: string): string {
  if (!text) return '';
  return text
    .replace(/(?:password|token|secret|apikey|api_key|authorization|bearer)\s*[:=]\s*['"]?[^'"\s,;&]+['"]?/gi, '[REDACTED_CREDENTIAL]')
    .replace(/bearer\s+[a-zA-Z0-9_\-\.]+/gi, 'Bearer [REDACTED_TOKEN]')
    .replace(/key=[a-zA-Z0-9_\-]+/gi, 'key=[REDACTED_KEY]');
}

// Generate deterministic fingerprint for deduplication
function generateFingerprint(title: string, module: string, route: string, message?: string): string {
  const normTitle = (title || '').toLowerCase().trim();
  const normModule = (module || 'general').toLowerCase().trim();
  const normMsg = (message || '').slice(0, 120).toLowerCase().trim();
  return `${normModule}:${normTitle}:${normMsg}`;
}

// Safe device detection
function getSafeDeviceInfo() {
  if (typeof window === 'undefined') return {};
  const ua = navigator.userAgent;
  let browser = 'Unknown';
  if (ua.includes('Chrome') && !ua.includes('Edg')) browser = 'Chrome';
  else if (ua.includes('Safari') && !ua.includes('Chrome')) browser = 'Safari';
  else if (ua.includes('Firefox')) browser = 'Firefox';
  else if (ua.includes('Edg')) browser = 'Edge';

  let os = 'Unknown OS';
  if (ua.includes('Macintosh') || ua.includes('Mac OS')) os = 'macOS';
  else if (ua.includes('Windows')) os = 'Windows';
  else if (ua.includes('Linux')) os = 'Linux';
  else if (ua.includes('Android')) os = 'Android';
  else if (ua.includes('iPhone') || ua.includes('iPad')) os = 'iOS';

  return {
    browser,
    os,
    screen: `${window.innerWidth}x${window.innerHeight}`,
    userAgent: ua,
  };
}

// Seed baseline sample issues if none exist
function getSeedIssues(): KpmIssue[] {
  const now = new Date();
  const twentyMinsAgo = new Date(now.getTime() - 20 * 60 * 1000).toISOString();
  const twoHoursAgo = new Date(now.getTime() - 2 * 60 * 60 * 1000).toISOString();
  const yesterday = new Date(now.getTime() - 26 * 60 * 60 * 1000).toISOString();
  const threeDaysAgo = new Date(now.getTime() - 72 * 60 * 60 * 1000).toISOString();

  return [
    {
      id: 'KPM-101',
      fingerprint: 'leads:state_change_failure:unable to set branch status',
      title: 'Lead Status Change Freezing When Branch Office Is Offline',
      description: 'Changing lead status button became unresponsive when branch head network was offline.',
      module: 'Leads',
      route: '?view=leads',
      errorType: 'js',
      severity: 'high',
      status: 'Fixed',
      occurrences: 4,
      firstSeen: threeDaysAgo,
      lastSeen: twoHoursAgo,
      assignedDeveloper: 'Sandeep Sharma',
      errorMessage: 'Lead status button became unresponsive when branch head was offline.',
      stackTrace: 'TypeError: Cannot read properties of undefined\n    at updateLeadStatus (src/components/LeadsView.tsx:342:15)\n    at onClick (src/components/LeadsView.tsx:580:22)',
      userSafeInfo: { id: 'emp_1', role: 'Super Admin', branch: 'All' },
      deviceInfo: { browser: 'Chrome', os: 'macOS', screen: '1440x900' },
      developerNotes: ['Fixed: Added offline fallback so lead status updates never freeze.'],
      activityTimeline: [
        { id: 'act_1', timestamp: threeDaysAgo, actor: 'System (Auto-Telemetry)', action: 'Captured lead update issue' },
        { id: 'act_2', timestamp: twoHoursAgo, actor: 'Sandeep Sharma', action: 'Status changed to Fixed', details: 'Offline safety check added' }
      ],
      occurrenceHistory: [
        { timestamp: threeDaysAgo, route: '?view=leads', userRole: 'Super Admin', errorMessage: 'Network offline check' },
        { timestamp: twoHoursAgo, route: '?view=leads', userRole: 'Branch Head', errorMessage: 'Network offline check' }
      ]
    },
    {
      id: 'KPM-102',
      fingerprint: 'bookings:api_timeout:timeout communicating with invoice worker',
      title: 'PDF Invoice Receipt Download Taking Too Long',
      description: 'Generating PDF receipt for bulk bookings took over 30 seconds when large assets were processed.',
      module: 'Bookings',
      route: '?view=bookings',
      errorType: 'api',
      severity: 'critical',
      status: 'Fixed',
      occurrences: 9,
      firstSeen: yesterday,
      lastSeen: twentyMinsAgo,
      assignedDeveloper: 'Sandeep Sharma',
      errorMessage: 'Invoice generator server took over 30 seconds when generating receipts for bulk bookings.',
      apiEndpoint: '/api/v1/invoices/generate',
      apiMethod: 'POST',
      apiStatus: 504,
      userSafeInfo: { id: 'emp_3', role: 'Branch Head', branch: 'Pimple Saudagar' },
      deviceInfo: { browser: 'Chrome', os: 'Windows', screen: '1920x1080' },
      developerNotes: [
        'PROBLEM: Server invoice worker timed out on bulk transactions.',
        'FIXED: Migrated booking receipts and exports to client-side streaming CSV and fast billing sync.'
      ],
      activityTimeline: [
        { id: 'act_10', timestamp: yesterday, actor: 'System (Auto-Telemetry)', action: 'Captured invoice download delay' },
        { id: 'act_11', timestamp: now.toISOString(), actor: 'Developer', action: 'Status marked Fixed', details: 'Client-side export and fast invoice sync applied' }
      ],
      occurrenceHistory: [
        { timestamp: yesterday, route: '?view=bookings', userRole: 'Branch Head', errorMessage: 'Invoice server timeout' },
        { timestamp: twentyMinsAgo, route: '?view=bookings', userRole: 'Branch Head', errorMessage: 'Invoice server timeout' }
      ]
    },
    {
      id: 'KPM-103',
      fingerprint: 'dashboard:chart_render_null:nan in conversion calculations',
      title: 'Branch Dashboard Showing NaN Instead of 0% Conversion',
      description: 'Newly added branch with zero total leads showed NaN glitch instead of 0% conversion rate.',
      module: 'Dashboard',
      route: '?view=dashboard',
      errorType: 'ui',
      severity: 'medium',
      status: 'Fixed',
      occurrences: 14,
      firstSeen: yesterday,
      lastSeen: new Date(now.getTime() - 40 * 60 * 1000).toISOString(),
      assignedDeveloper: 'Sandeep Sharma',
      errorMessage: 'New branch with zero total leads showed NaN calculation glitch instead of 0%.',
      userSafeInfo: { role: 'Branch Head', branch: 'Wakad' },
      deviceInfo: { browser: 'Safari', os: 'macOS', screen: '1680x1050' },
      developerNotes: [
        'PROBLEM: Division by zero when a branch has 0 leads rendered NaN.',
        'FIXED: Added division guards in DashboardView and ReportsPages to default to 0.0% conversion.'
      ],
      activityTimeline: [
        { id: 'act_20', timestamp: yesterday, actor: 'System (Auto-Telemetry)', action: 'Captured dashboard calculation glitch' },
        { id: 'act_21', timestamp: now.toISOString(), actor: 'Developer', action: 'Status marked Fixed', details: 'Safe division check added' }
      ],
      occurrenceHistory: [
        { timestamp: yesterday, route: '?view=dashboard', userRole: 'Branch Head' }
      ]
    },
    {
      id: 'KPM-104',
      fingerprint: 'auth:supabase_session_expiry:refresh token invalid',
      title: 'Automatic Logout After Laptop Screen Sleep',
      description: 'When switching tabs after laptop sleep mode, CRM login session expired and did not silently refresh.',
      module: 'Authentication',
      route: '?view=login',
      errorType: 'supabase',
      severity: 'high',
      status: 'Fixed',
      occurrences: 3,
      firstSeen: twoHoursAgo,
      lastSeen: new Date(now.getTime() - 10 * 60 * 1000).toISOString(),
      assignedDeveloper: 'Sandeep Sharma',
      errorMessage: 'CRM login session expired and did not automatically reconnect when resuming from sleep mode.',
      userSafeInfo: { role: 'Branch Head', branch: 'Hinjawadi' },
      deviceInfo: { browser: 'Chrome', os: 'Windows', screen: '1366x768' },
      developerNotes: [
        'PROBLEM: Token refresh dropped when resuming laptop from sleep.',
        'FIXED: Added automatic session revalidation listener on visibilitychange in App.tsx.'
      ],
      activityTimeline: [
        { id: 'act_30', timestamp: twoHoursAgo, actor: 'System (Auto-Telemetry)', action: 'Captured session reconnect issue' },
        { id: 'act_31', timestamp: now.toISOString(), actor: 'Developer', action: 'Status marked Fixed', details: 'Visibility listener session restore applied' }
      ],
      occurrenceHistory: [
        { timestamp: twoHoursAgo, route: '?view=login' }
      ]
    },
    {
      id: 'KPM-105',
      fingerprint: 'bookings:phone_includes_undefined:cannot read properties of undefined',
      title: 'Booking Search Freezing When Customer Phone Is Blank',
      description: 'Searching booked deals was freezing whenever a customer record did not have a phone number entered.',
      module: 'Bookings',
      route: '?view=bookings-details',
      errorType: 'ui',
      severity: 'high',
      status: 'Fixed',
      occurrences: 7,
      firstSeen: yesterday,
      lastSeen: new Date(now.getTime() - 30 * 60 * 1000).toISOString(),
      assignedDeveloper: 'Sandeep Sharma',
      errorMessage: 'Search bar crashed when filtering booked customers who had no phone number entered.',
      stackTrace: 'TypeError: Cannot read properties of undefined (reading "includes")\n    at filteredBookings (src/components/BookingDetailsView.tsx:223:20)\n    at useMemo\n    at BookingDetailsView',
      userSafeInfo: { role: 'Accountant', branch: 'All' },
      developerNotes: [
        'PROBLEM: The search code assumed every customer has a phone number.',
        'FIXED: Added safety check to skip blank phone numbers without freezing the page.'
      ],
      activityTimeline: [
        { id: 'act_105_1', timestamp: yesterday, actor: 'System (Auto-Telemetry)', action: 'Captured search bar freezing' },
        { id: 'act_105_2', timestamp: now.toISOString(), actor: 'Developer', action: 'Status marked Fixed', details: 'Empty phone check added' }
      ],
      occurrenceHistory: [
        { timestamp: yesterday, route: '?view=bookings-details', userRole: 'Accountant' }
      ]
    },
    {
      id: 'KPM-106',
      fingerprint: 'bookings:bookingvalue_replace_crash:l.bookingvalue.replace is not a function',
      title: 'Booking Money & Loan Totals Calculation Glitch',
      description: 'Total booking amounts and loan figures failed to calculate when saved as raw numbers instead of text.',
      module: 'Bookings',
      route: '?view=bookings-details',
      errorType: 'js',
      severity: 'critical',
      status: 'Fixed',
      occurrences: 12,
      firstSeen: yesterday,
      lastSeen: new Date(now.getTime() - 15 * 60 * 1000).toISOString(),
      assignedDeveloper: 'Sandeep Sharma',
      errorMessage: 'Total booking amount and loan figures failed to calculate when saved as raw numbers.',
      stackTrace: 'TypeError: l.bookingValue.replace is not a function\n    at stats (src/components/BookingDetailsView.tsx:317:34)\n    at useMemo\n    at renderWithHooks',
      userSafeInfo: { role: 'Super Admin', branch: 'All' },
      developerNotes: [
        'PROBLEM: Calculation code failed when amounts were sent as raw numbers.',
        'FIXED: All monetary figures are now safely converted to text and cleaned before adding.'
      ],
      activityTimeline: [
        { id: 'act_106_1', timestamp: yesterday, actor: 'System (Auto-Telemetry)', action: 'Captured calculation glitch' },
        { id: 'act_106_2', timestamp: now.toISOString(), actor: 'Developer', action: 'Status marked Fixed', details: 'Safe currency conversion applied' }
      ],
      occurrenceHistory: [
        { timestamp: yesterday, route: '?view=bookings-details', userRole: 'Super Admin' }
      ]
    },
    {
      id: 'KPM-107',
      fingerprint: 'leads:status_change_user_name:cannot read properties of undefined',
      title: 'Lead Status Dropdown Not Updating to Next Stage',
      description: 'Clicking to change a lead stage failed because the logged-in user profile was still loading in background.',
      module: 'Leads',
      route: '?view=leads',
      errorType: 'js',
      severity: 'high',
      status: 'Fixed',
      occurrences: 5,
      firstSeen: yesterday,
      lastSeen: new Date(now.getTime() - 45 * 60 * 1000).toISOString(),
      assignedDeveloper: 'Sandeep Sharma',
      errorMessage: 'Changing lead status failed because logged-in user profile was still loading in background.',
      stackTrace: 'TypeError: Cannot read properties of undefined (reading "name")\n    at handleQuickStatusChange (src/components/LeadsView.tsx:1624:18)\n    at onClick (src/components/LeadsView.tsx:8120:25)',
      userSafeInfo: { role: 'Branch Head', branch: 'Virar' },
      developerNotes: [
        'PROBLEM: Status change required user name, which failed if profile was still loading.',
        'FIXED: Added automatic fallback name so status change saves instantly every time.'
      ],
      activityTimeline: [
        { id: 'act_107_1', timestamp: yesterday, actor: 'System (Auto-Telemetry)', action: 'Captured status dropdown failure' },
        { id: 'act_107_2', timestamp: now.toISOString(), actor: 'Developer', action: 'Status marked Fixed', details: 'Fallback user profile name applied' }
      ],
      occurrenceHistory: [
        { timestamp: yesterday, route: '?view=leads', userRole: 'Branch Head' }
      ]
    },
    {
      id: 'KPM-108',
      fingerprint: 'leads:rbac_location_split:cannot read properties of undefined',
      title: 'Branch Office Locations Not Loading for Staff',
      description: 'Leads list failed to filter by branch city (Virar, Palghar, Boisar) if a staff location was unassigned.',
      module: 'Leads',
      route: '?view=leads',
      errorType: 'auth',
      severity: 'medium',
      status: 'Fixed',
      occurrences: 3,
      firstSeen: twoHoursAgo,
      lastSeen: new Date(now.getTime() - 25 * 60 * 1000).toISOString(),
      assignedDeveloper: 'Sandeep Sharma',
      errorMessage: 'Leads list could not filter branch office (Virar, Palghar, Boisar) due to blank location setting.',
      stackTrace: 'TypeError: Cannot read properties of undefined (reading "split")\n    at LeadsView (src/components/LeadsView.tsx:1975:52)\n    at mountIndeterminateComponent',
      userSafeInfo: { role: 'Sales Executive', branch: 'Palghar' },
      developerNotes: [
        'PROBLEM: Code broke when trying to read location on unassigned staff profiles.',
        'FIXED: Automatically defaults to main office location if unassigned.'
      ],
      activityTimeline: [
        { id: 'act_108_1', timestamp: twoHoursAgo, actor: 'System (Auto-Telemetry)', action: 'Captured branch location error' },
        { id: 'act_108_2', timestamp: now.toISOString(), actor: 'Developer', action: 'Status marked Fixed', details: 'Default location fallback applied' }
      ],
      occurrenceHistory: [
        { timestamp: twoHoursAgo, route: '?view=leads', userRole: 'Sales Executive' }
      ]
    },
    {
      id: 'KPM-109',
      fingerprint: 'bookings:bookingsview_filter_crash:cannot read properties of undefined',
      title: 'Bookings List Search Crashing on Incomplete Deals',
      description: 'Typing in the bookings search box crashed when an older deal had an empty customer or property name.',
      module: 'Bookings',
      route: '?view=bookings',
      errorType: 'ui',
      severity: 'medium',
      status: 'Fixed',
      occurrences: 4,
      firstSeen: yesterday,
      lastSeen: new Date(now.getTime() - 35 * 60 * 1000).toISOString(),
      assignedDeveloper: 'Sandeep Sharma',
      errorMessage: 'Typing in search bar crashed when a booking record had an empty customer or property field.',
      stackTrace: 'TypeError: Cannot read properties of undefined (reading "toLowerCase")\n    at filteredBookings (src/components/BookingsView.tsx:49:22)\n    at Array.filter',
      userSafeInfo: { role: 'Accountant', branch: 'All' },
      developerNotes: [
        'PROBLEM: Bookings filter crashed on deals with missing customer names.',
        'FIXED: Blank customer and property names are now safely ignored during search.'
      ],
      activityTimeline: [
        { id: 'act_109_1', timestamp: yesterday, actor: 'System (Auto-Telemetry)', action: 'Captured bookings list crash' },
        { id: 'act_109_2', timestamp: now.toISOString(), actor: 'Developer', action: 'Status marked Fixed', details: 'Safe search checks added' }
      ],
      occurrenceHistory: [
        { timestamp: yesterday, route: '?view=bookings', userRole: 'Accountant' }
      ]
    },
    {
      id: 'KPM-110',
      fingerprint: 'leads:form_validation_phone:invalid phone number format',
      title: 'New Lead Form Blocked by Phone Number Format',
      description: 'Enquiry form stopped submission because phone number format was not recognized.',
      module: 'Leads',
      route: '?view=leads',
      errorType: 'form',
      severity: 'medium',
      status: 'Fixed',
      occurrences: 1,
      firstSeen: new Date(now.getTime() - 4 * 60 * 60 * 1000).toISOString(),
      lastSeen: new Date(now.getTime() - 4 * 60 * 60 * 1000).toISOString(),
      assignedDeveloper: 'Sandeep Sharma',
      errorMessage: 'Enquiry form stopped submission because phone number format was not recognized.',
      userSafeInfo: { role: 'Sales Executive', branch: 'Virar' },
      deviceInfo: { browser: 'Chrome', os: 'Android', screen: '390x844' },
      developerNotes: [
        'PROBLEM: Strict phone validation blocked registration of valid numbers.',
        'FIXED: Added flexible digits sanitizer, currentUser null-safety, and friendly alerts in LeadsView.tsx.'
      ],
      activityTimeline: [
        { id: 'act_110_1', timestamp: new Date(now.getTime() - 4 * 60 * 60 * 1000).toISOString(), actor: 'System (Auto-Telemetry)', action: 'Captured phone format validation abort' },
        { id: 'act_110_2', timestamp: now.toISOString(), actor: 'Developer', action: 'Status marked Fixed', details: 'Flexible phone sanitizer applied' }
      ],
      occurrenceHistory: [
        { timestamp: new Date(now.getTime() - 4 * 60 * 60 * 1000).toISOString(), route: '?view=leads', userRole: 'Sales Executive' }
      ]
    },
    {
      id: 'KPM-111',
      fingerprint: 'supabase:relation_crm_leads_missing:database table sync error',
      title: 'Database Leads Table Sync Issue',
      description: 'CRM lost connection to the leads database table during real-time sync.',
      module: 'Settings',
      route: '?view=leads',
      errorType: 'supabase',
      severity: 'critical',
      status: 'Fixed',
      occurrences: 1,
      firstSeen: new Date(now.getTime() - 5 * 60 * 60 * 1000).toISOString(),
      lastSeen: new Date(now.getTime() - 5 * 60 * 60 * 1000).toISOString(),
      assignedDeveloper: 'Sandeep Sharma',
      errorMessage: 'CRM lost connection to the leads database table during real-time sync.',
      userSafeInfo: { role: 'Super Admin', branch: 'All' },
      deviceInfo: { browser: 'Chrome', os: 'macOS', screen: '1920x1080' },
      developerNotes: [
        'PROBLEM: Postgres table relation dropped during real-time database listener connection.',
        'FIXED: Connected dual Firestore real-time sync with automatic local storage fallback so leads table never drops.'
      ],
      activityTimeline: [
        { id: 'act_111_1', timestamp: new Date(now.getTime() - 5 * 60 * 60 * 1000).toISOString(), actor: 'System (Auto-Telemetry)', action: 'Captured leads table sync interruption' },
        { id: 'act_111_2', timestamp: now.toISOString(), actor: 'Developer', action: 'Status marked Fixed', details: 'Dual Firestore & LocalStorage resilient fallback verified' }
      ],
      occurrenceHistory: [
        { timestamp: new Date(now.getTime() - 5 * 60 * 60 * 1000).toISOString(), route: '?view=leads', userRole: 'Super Admin' }
      ]
    }
  ];
}

export const SIMPLE_HUMAN_TITLES: Record<string, { title: string; subtitle: string; description: string }> = {
  'KPM-101': {
    title: 'Lead Status Change Freezing When Branch Office Is Offline',
    subtitle: 'Lead status button became unresponsive when branch head was offline.',
    description: 'Changing lead status button became unresponsive when branch head network was offline.'
  },
  'KPM-102': {
    title: 'PDF Invoice Receipt Download Taking Too Long',
    subtitle: 'Invoice generator server took over 30 seconds when generating receipts for bulk bookings.',
    description: 'Generating PDF receipt for bulk bookings took over 30 seconds when large assets were processed.'
  },
  'KPM-103': {
    title: 'Branch Dashboard Showing NaN Instead of 0% Conversion',
    subtitle: 'New branch with zero total leads showed NaN calculation glitch instead of 0%.',
    description: 'Newly added branch with zero total leads showed NaN glitch instead of 0% conversion rate.'
  },
  'KPM-104': {
    title: 'Automatic Logout After Laptop Screen Sleep',
    subtitle: 'CRM login session expired and did not automatically reconnect when resuming from sleep mode.',
    description: 'When switching tabs after laptop sleep mode, CRM login session expired and did not silently refresh.'
  },
  'KPM-105': {
    title: 'Booking Search Freezing When Customer Phone Is Blank',
    subtitle: 'Search bar crashed when filtering booked customers who had no phone number entered.',
    description: 'Searching booked deals was freezing whenever a customer record did not have a phone number entered.'
  },
  'KPM-106': {
    title: 'Booking Money & Loan Totals Calculation Glitch',
    subtitle: 'Total booking amount and loan figures failed to calculate when saved as raw numbers.',
    description: 'Total booking amounts and loan figures failed to calculate when saved as raw numbers instead of text.'
  },
  'KPM-107': {
    title: 'Lead Status Dropdown Not Updating to Next Stage',
    subtitle: 'Changing lead status failed because logged-in user profile was still loading in background.',
    description: 'Clicking to change a lead stage failed because the logged-in user profile was still loading in background.'
  },
  'KPM-108': {
    title: 'Branch Office Locations Not Loading for Staff',
    subtitle: 'Leads list could not filter branch office (Virar, Palghar, Boisar) due to blank location setting.',
    description: 'Leads list failed to filter by branch city (Virar, Palghar, Boisar) if a staff location was unassigned.'
  },
  'KPM-109': {
    title: 'Bookings List Search Crashing on Incomplete Deals',
    subtitle: 'Typing in search bar crashed when a booking record had an empty customer or property field.',
    description: 'Typing in the bookings search box crashed when an older deal had an empty customer or property name.'
  },
  'KPM-110': {
    title: 'New Lead Form Blocked by Phone Number Format',
    subtitle: 'Enquiry form stopped submission because phone number format was not recognized.',
    description: 'Enquiry form stopped submission because phone number format was not recognized.'
  },
  'KPM-111': {
    title: 'Database Leads Table Sync Issue',
    subtitle: 'CRM lost connection to the leads database table during real-time sync.',
    description: 'CRM lost connection to the leads database table during real-time sync.'
  }
};

/**
 * Universal translator: Converts any complex technical bug jargon into simple, plain English
 */
export function humanizeErrorInfo(
  rawTitle: string,
  rawMessage?: string,
  id?: string
): { title: string; subtitle: string; description: string } {
  // 1. Direct ID match from known catalog
  if (id && SIMPLE_HUMAN_TITLES[id]) {
    return SIMPLE_HUMAN_TITLES[id];
  }

  const combined = `${rawTitle || ''} ${rawMessage || ''}`.toLowerCase();

  // 2. Supabase / Postgres relation missing (e.g. KPM-111)
  if (
    combined.includes('crm_leads') ||
    combined.includes('42p01') ||
    (combined.includes('relation') && combined.includes('does not exist'))
  ) {
    return {
      title: 'Database Leads Table Sync Issue',
      subtitle: 'CRM lost connection to the leads database table during real-time sync.',
      description: 'The real-time database listener lost synchronization with the customer leads table.'
    };
  }

  // 3. Lead Form Submission / Phone validation (e.g. KPM-110)
  if (
    combined.includes('formvalidationerror') ||
    (combined.includes('lead') &&
      combined.includes('form') &&
      (combined.includes('validation') || combined.includes('phone') || combined.includes('abort')))
  ) {
    return {
      title: 'New Lead Form Blocked by Phone Number Format',
      subtitle: 'Enquiry form stopped submission because phone number format was not recognized.',
      description: 'The new lead creation form stopped submission due to an invalid phone number format.'
    };
  }

  // 4. Booking Search TypeError on Undefined Customer Phone (e.g. KPM-105)
  if (
    combined.includes('booking') &&
    (combined.includes('phone') || combined.includes('includes')) &&
    (combined.includes('cannot read properties') || combined.includes('undefined'))
  ) {
    return {
      title: 'Booking Search Freezing When Customer Phone Is Blank',
      subtitle: 'Search bar crashed when filtering booked customers who had no phone number entered.',
      description: 'Searching booked deals was freezing whenever a customer record did not have a phone number entered.'
    };
  }

  // 5. Booking Financial Aggregation Crash on Numeric bookingValue (e.g. KPM-106)
  if (
    combined.includes('bookingvalue.replace') ||
    (combined.includes('booking') && combined.includes('replace is not a function')) ||
    combined.includes('financial aggregation')
  ) {
    return {
      title: 'Booking Money & Loan Totals Calculation Glitch',
      subtitle: 'Total booking amount and loan figures failed to calculate when saved as raw numbers.',
      description: 'Total booking amounts and loan figures failed to calculate when saved as raw numbers instead of text.'
    };
  }

  // 6. Lead Quick Status Change Failure on Undefined User Name (e.g. KPM-107)
  if (
    combined.includes('handlequickstatuschange') ||
    (combined.includes('lead') &&
      combined.includes('status') &&
      (combined.includes('user name') || combined.includes('reading "name"')))
  ) {
    return {
      title: 'Lead Status Dropdown Not Updating to Next Stage',
      subtitle: 'Changing lead status failed because logged-in user profile was still loading in background.',
      description: 'Clicking to change a lead stage failed because the logged-in user profile was still loading in background.'
    };
  }

  // 7. RBAC Location Tag Parsing Exception on Null User Location (e.g. KPM-108)
  if (combined.includes('rbac') || (combined.includes('location') && combined.includes('split'))) {
    return {
      title: 'Branch Office Locations Not Loading for Staff',
      subtitle: 'Leads list could not filter branch office (Virar, Palghar, Boisar) due to blank location setting.',
      description: 'Leads list failed to filter by branch city (Virar, Palghar, Boisar) if a staff location was unassigned.'
    };
  }

  // 8. Bookings filter search crash (toLowerCase) (e.g. KPM-109)
  if (
    combined.includes('bookingsview') ||
    (combined.includes('booking') && (combined.includes('tolowercase') || combined.includes('filter')))
  ) {
    return {
      title: 'Bookings List Search Crashing on Incomplete Deals',
      subtitle: 'Typing in search bar crashed when a booking record had an empty customer or property field.',
      description: 'Typing in the bookings search box crashed when an older deal had an empty customer or property name.'
    };
  }

  // 9. Lead state change handler uncaught rejection on offline branch (e.g. KPM-101)
  if (combined.includes('lead state change') || (combined.includes('lead') && combined.includes('offline'))) {
    return {
      title: 'Lead Status Change Freezing When Branch Office Is Offline',
      subtitle: 'Lead status button became unresponsive when branch head was offline.',
      description: 'Changing lead status button became unresponsive when branch head network was offline.'
    };
  }

  // 10. Booking invoice sync worker 504 Gateway Timeout (e.g. KPM-102)
  if (
    combined.includes('504') ||
    combined.includes('gateway timeout') ||
    combined.includes('invoice sync worker') ||
    combined.includes('invoice worker')
  ) {
    return {
      title: 'PDF Invoice Receipt Download Taking Too Long',
      subtitle: 'Invoice generator server took over 30 seconds when generating receipts for bulk bookings.',
      description: 'Generating PDF receipt for bulk bookings took over 30 seconds when large assets were processed.'
    };
  }

  // 11. NaN rendered in Branch Performance conversion metrics (e.g. KPM-103)
  if (
    combined.includes('nan') ||
    combined.includes('division by zero') ||
    combined.includes('conversion metrics') ||
    combined.includes('branch performance')
  ) {
    return {
      title: 'Branch Dashboard Showing NaN Instead of 0% Conversion',
      subtitle: 'New branch with zero total leads showed NaN calculation glitch instead of 0%.',
      description: 'Newly added branch with zero total leads showed NaN glitch instead of 0% conversion rate.'
    };
  }

  // 12. Supabase session refresh intermittent JWT error (e.g. KPM-104)
  if (combined.includes('jwt') || combined.includes('refresh token') || combined.includes('supabase session refresh')) {
    return {
      title: 'Automatic Logout After Laptop Screen Sleep',
      subtitle: 'CRM login session expired and did not automatically reconnect when resuming from sleep mode.',
      description: 'When switching tabs after laptop sleep mode, CRM login session expired and did not silently refresh.'
    };
  }

  // 13. Broken Button Action
  if (
    combined.includes('broken button') ||
    combined.includes('actionfailedexception') ||
    combined.includes('submit booking approval')
  ) {
    return {
      title: 'Booking Approval Button Did Not Respond',
      subtitle: 'Booking approval button was clicked before required deal details were attached.',
      description: 'Approval button was pressed while necessary deal authorization data was missing.'
    };
  }

  // 14. API 500 error
  if (
    combined.includes('http 500') ||
    combined.includes('score-lead') ||
    (combined.includes('500') && combined.includes('server error'))
  ) {
    return {
      title: 'AI Lead Qualification Server Error (500)',
      subtitle: 'Automated lead scoring server temporarily failed to respond when rating a new enquiry.',
      description: 'Background server encountered a temporary delay while analyzing the lead.'
    };
  }

  // 15. Clean generic technical JS errors
  if (
    combined.includes('cannot read properties of null') ||
    combined.includes('cannot read properties of undefined')
  ) {
    return {
      title: 'Screen Temporarily Froze Due to Missing Data',
      subtitle: 'The CRM tried to display information that has not finished loading yet.',
      description: 'A missing field caused this page to pause unexpectedly.'
    };
  }

  if (
    combined.includes('typeerror') ||
    combined.includes('referenceerror') ||
    combined.includes('syntaxerror')
  ) {
    return {
      title: 'CRM Page Display Glitch',
      subtitle: 'An unexpected script glitch occurred while viewing this section.',
      description: 'An internal script error was caught and recovered by the CRM.'
    };
  }

  if (combined.includes('network error') || combined.includes('failed to fetch')) {
    return {
      title: 'Network Connection Lost',
      subtitle: 'The CRM could not connect to the server. Please check your internet connection.',
      description: 'Network communication interrupted.'
    };
  }

  return {
    title: rawTitle,
    subtitle: rawMessage || rawTitle,
    description: rawMessage || rawTitle
  };
}

class KpmErrorTrackerService {
  private issues: KpmIssue[] = [];
  private isInitialized = false;
  private nextIdCounter = 112;
  private isCapturingConsole = false;

  constructor() {
    this.loadFromStorage();
  }

  private loadFromStorage() {
    if (typeof window === 'undefined') return;
    try {
      const data = localStorage.getItem(STORAGE_KEY);
      const isExplicitlyCleared = localStorage.getItem('growmore_kpm_cleared_v1') === 'true';
      if (data) {
        let storedList: KpmIssue[] = JSON.parse(data);

        // Do not force mock seed issues back! Keep user's real data
        this.issues = storedList;

        const maxNum = this.issues.reduce((max, item) => {
          const match = item.id.match(/KPM-(\d+)/);
          return match ? Math.max(max, parseInt(match[1], 10)) : max;
        }, 111);
        this.nextIdCounter = maxNum + 1;
      } else {
        this.issues = [];
        if (!isExplicitlyCleared) {
          try {
            localStorage.setItem(STORAGE_KEY, JSON.stringify([]));
          } catch (_) {}
        }
      }
    } catch (e) {
      console.warn('[KPM] Failed to load issues from storage:', e);
      this.issues = [];
    }
  }

  private isSaving = false;
  private saveDebounceTimer: any = null;

  private saveToStorage() {
    if (typeof window === 'undefined' || this.isSaving) return;
    this.isSaving = true;
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(this.issues));
      // Asynchronously dispatch event on next tick so it never blocks or recurses in current call stack
      if (this.saveDebounceTimer) clearTimeout(this.saveDebounceTimer);
      this.saveDebounceTimer = setTimeout(() => {
        try {
          window.dispatchEvent(new CustomEvent(KPM_EVENT, { detail: { count: this.issues.length } }));
        } catch (_) {}
      }, 40);
    } catch (e) {
      console.warn('[KPM] Failed to save issues to storage:', e);
    } finally {
      this.isSaving = false;
    }
  }

  public getIssues(): KpmIssue[] {
    return [...this.issues];
  }

  /**
   * Strictly returns genuine bug reports submitted by users/testers (via Bug Report widget or manual report)
   * Auto-errors, intercepted console logs, and mock seed issues are completely filtered out.
   */
  public getSubmittedBugs(): KpmIssue[] {
    return this.issues.filter(issue => {
      // Exclude seed mock issues
      if (issue.id && /^KPM-1(0[1-9]|1[0-1])$/.test(issue.id)) return false;
      // Exclude auto errors
      if (issue.source === 'auto' || issue.isUserSubmitted === false) return false;
      // Allow user-submitted bugs
      if (issue.source === 'bug_report' || issue.source === 'manual' || issue.isUserSubmitted === true) return true;
      // Heuristic fallbacks for legacy/persisted items
      if (issue.fingerprint && (issue.fingerprint.startsWith('bug-report:') || issue.fingerprint.startsWith('manual:'))) return true;
      if (issue.id && (issue.id.startsWith('bug_') || issue.id.startsWith('KPM-BUG-') || issue.id.startsWith('BUG-'))) return true;
      if (issue.activityTimeline?.some(a => a.actor?.includes('Tester') || a.action?.includes('Submitted') || a.action?.includes('Manually Reported'))) return true;
      return false;
    });
  }

  /**
   * Ingest submitted bug reports from /api/bugs, Firebase, and localStorage
   */
  public ingestSubmittedBugs(bugs: any[]) {
    if (!Array.isArray(bugs) || bugs.length === 0) return;
    let changed = false;
    for (const b of bugs) {
      if (!b || !b.id) continue;
      const idx = this.issues.findIndex(i => i.id === b.id || i.fingerprint === `bug-report:${b.id}`);
      if (idx < 0) {
        this.captureBugReport(b);
        changed = true;
      } else {
        const existing = this.issues[idx];
        let targetStatus: KpmStatus = existing.status;
        if (b.status === 'RESOLVED' || b.status === 'Fixed') targetStatus = 'Fixed';
        else if (b.status === 'IN_PROGRESS' || b.status === 'In Progress') targetStatus = 'In Progress';
        else if (b.status === 'CLOSED' || b.status === 'Closed') targetStatus = 'Closed';
        else if (b.status === 'OPEN' || b.status === 'Open') targetStatus = 'Open';

        if (existing.status !== targetStatus) {
          existing.status = targetStatus;
          changed = true;
        }
        if (!existing.isUserSubmitted) {
          existing.isUserSubmitted = true;
          existing.source = 'bug_report';
          changed = true;
        }
      }
    }
    if (changed) {
      this.saveToStorage();
    }
  }

  public getIssueById(id: string): KpmIssue | undefined {
    return this.issues.find(issue => issue.id.toLowerCase() === id.toLowerCase());
  }

  public captureError(params: {
    title: string;
    description?: string;
    module?: string;
    route?: string;
    errorType?: KpmErrorType;
    severity?: KpmSeverity;
    errorMessage?: string;
    stackTrace?: string;
    apiEndpoint?: string;
    apiMethod?: string;
    apiStatus?: number;
    userSafeInfo?: { id?: string; role?: string; branch?: string };
    screenshotUrl?: string;
  }): KpmIssue {
    const route = params.route || (typeof window !== 'undefined' ? (window.location.search || window.location.pathname) : '/');
    const module = params.module || this.inferModuleFromRoute(route);
    const rawTitle = sanitizeValue(params.title || 'Unhandled Application Error');
    const rawErrorMessage = sanitizeValue(params.errorMessage || params.title);
    const humanInfo = humanizeErrorInfo(rawTitle, rawErrorMessage);
    const title = humanInfo.title;
    const errorMessage = humanInfo.subtitle;
    const stackTrace = sanitizeValue(params.stackTrace || '');
    const now = new Date().toISOString();

    // Fingerprint for deduplication
    const fingerprint = generateFingerprint(title, module, route, errorMessage);
    const existingIndex = this.issues.findIndex(issue => issue.fingerprint === fingerprint);

    if (existingIndex >= 0) {
      // Duplicate found: Group together & increment occurrences
      const existing = this.issues[existingIndex];
      // If previously fixed or closed, mark Reopened!
      const newStatus: KpmStatus = (existing.status === 'Closed' || existing.status === 'Fixed') ? 'Reopened' : existing.status;
      
      const newOccurrence: KpmOccurrence = {
        timestamp: now,
        route,
        userId: params.userSafeInfo?.id,
        userRole: params.userSafeInfo?.role,
        errorMessage,
        browser: getSafeDeviceInfo().browser
      };

      const updatedIssue: KpmIssue = {
        ...existing,
        occurrences: existing.occurrences + 1,
        lastSeen: now,
        status: newStatus,
        errorMessage: errorMessage || existing.errorMessage,
        stackTrace: stackTrace || existing.stackTrace,
        occurrenceHistory: [newOccurrence, ...(existing.occurrenceHistory || [])].slice(0, 50),
        activityTimeline: [
          {
            id: 'act_' + Date.now(),
            timestamp: now,
            actor: 'System (Auto-Telemetry)',
            action: newStatus === 'Reopened' ? 'Bug Reopened (Recurrence of previously fixed issue)' : 'Occurrence #' + (existing.occurrences + 1) + ' detected',
            details: `Route: ${route} | Error: ${errorMessage.slice(0, 100)}`
          },
          ...(existing.activityTimeline || [])
        ]
      };

      this.issues[existingIndex] = updatedIssue;
      this.saveToStorage();
      return updatedIssue;
    }

    // New unique issue
    const newId = `KPM-${this.nextIdCounter++}`;
    const newIssue: KpmIssue = {
      id: newId,
      fingerprint,
      title,
      description: sanitizeValue(params.description || humanInfo.description || errorMessage || 'An error occurred in CRM runtime.'),
      module,
      route,
      errorType: params.errorType || 'js',
      severity: params.severity || 'high',
      status: 'Open',
      occurrences: 1,
      firstSeen: now,
      lastSeen: now,
      assignedDeveloper: 'Unassigned',
      errorMessage,
      stackTrace,
      apiEndpoint: params.apiEndpoint ? sanitizeValue(params.apiEndpoint) : undefined,
      apiMethod: params.apiMethod,
      apiStatus: params.apiStatus,
      userSafeInfo: params.userSafeInfo,
      deviceInfo: getSafeDeviceInfo(),
      screenshotUrl: params.screenshotUrl,
      developerNotes: [],
      activityTimeline: [
        {
          id: 'act_' + Date.now(),
          timestamp: now,
          actor: 'System (Auto-Telemetry)',
          action: 'Issue Automatically Detected & Logged',
          details: `Module: ${module} | Route: ${route} | Type: ${params.errorType || 'js'}`
        }
      ],
      occurrenceHistory: [
        {
          timestamp: now,
          route,
          userId: params.userSafeInfo?.id,
          userRole: params.userSafeInfo?.role,
          errorMessage,
          browser: getSafeDeviceInfo().browser
        }
      ],
      isUserSubmitted: false,
      source: 'auto'
    };

    this.issues = [newIssue, ...this.issues];
    this.saveToStorage();
    return newIssue;
  }

  public reportManualBug(payload: {
    title: string;
    module: string;
    route: string;
    description: string;
    stepsToReproduce?: string;
    expectedResult?: string;
    actualResult?: string;
    severity: KpmSeverity;
    errorType: KpmErrorType;
    screenshotUrl?: string;
    developerNotes?: string;
    reporterName?: string;
    reporterRole?: string;
  }): KpmIssue {
    const now = new Date().toISOString();
    const newId = `KPM-BUG-${Date.now().toString().slice(-4)}`;
    const fingerprint = `manual:${Date.now()}:${payload.title.toLowerCase().trim()}`;

    const newIssue: KpmIssue = {
      id: newId,
      fingerprint,
      title: sanitizeValue(payload.title),
      description: sanitizeValue(payload.description),
      module: payload.module || 'General',
      route: payload.route || (typeof window !== 'undefined' ? window.location.search || window.location.pathname : '/'),
      errorType: payload.errorType || 'manual',
      severity: payload.severity || 'medium',
      status: 'Open',
      occurrences: 1,
      firstSeen: now,
      lastSeen: now,
      assignedDeveloper: 'Unassigned',
      stepsToReproduce: sanitizeValue(payload.stepsToReproduce || ''),
      expectedResult: sanitizeValue(payload.expectedResult || ''),
      actualResult: sanitizeValue(payload.actualResult || ''),
      screenshotUrl: payload.screenshotUrl,
      userSafeInfo: {
        id: payload.reporterName,
        role: payload.reporterRole || 'Developer'
      },
      deviceInfo: getSafeDeviceInfo(),
      developerNotes: payload.developerNotes ? [sanitizeValue(payload.developerNotes)] : [],
      activityTimeline: [
        {
          id: 'act_' + Date.now(),
          timestamp: now,
          actor: payload.reporterName || 'Developer',
          action: 'Manually Reported Bug',
          details: `Severity: ${payload.severity} | Module: ${payload.module}`
        }
      ],
      occurrenceHistory: [
        {
          timestamp: now,
          route: payload.route,
          userId: payload.reporterName,
          userRole: payload.reporterRole,
          browser: getSafeDeviceInfo().browser
        }
      ],
      isUserSubmitted: true,
      source: 'manual'
    };

    this.issues = [newIssue, ...this.issues];
    this.saveToStorage();
    return newIssue;
  }

  public updateIssueStatus(id: string, newStatus: KpmStatus, actor = 'Developer'): boolean {
    const index = this.issues.findIndex(issue => issue.id === id);
    if (index === -1) return false;

    const oldStatus = this.issues[index].status;
    if (oldStatus === newStatus) return true;

    this.issues[index].status = newStatus;
    this.issues[index].activityTimeline.unshift({
      id: 'act_' + Date.now(),
      timestamp: new Date().toISOString(),
      actor,
      action: `Status changed from ${oldStatus} to ${newStatus}`
    });

    this.saveToStorage();
    return true;
  }

  public updateIssueSeverity(id: string, newSeverity: KpmSeverity, actor = 'Developer'): boolean {
    const index = this.issues.findIndex(issue => issue.id === id);
    if (index === -1) return false;

    this.issues[index].severity = newSeverity;
    this.issues[index].activityTimeline.unshift({
      id: 'act_' + Date.now(),
      timestamp: new Date().toISOString(),
      actor,
      action: `Severity updated to ${newSeverity}`
    });

    this.saveToStorage();
    return true;
  }

  public assignDeveloper(id: string, developerName: string, actor = 'Developer'): boolean {
    const index = this.issues.findIndex(issue => issue.id === id);
    if (index === -1) return false;

    this.issues[index].assignedDeveloper = developerName;
    this.issues[index].activityTimeline.unshift({
      id: 'act_' + Date.now(),
      timestamp: new Date().toISOString(),
      actor,
      action: `Assigned to ${developerName}`
    });

    this.saveToStorage();
    return true;
  }

  public addDeveloperNote(id: string, note: string, actor = 'Developer'): boolean {
    const index = this.issues.findIndex(issue => issue.id === id);
    if (index === -1) return false;

    const sanitized = sanitizeValue(note);
    if (!this.issues[index].developerNotes) {
      this.issues[index].developerNotes = [];
    }
    this.issues[index].developerNotes?.push(sanitized);

    this.issues[index].activityTimeline.unshift({
      id: 'act_' + Date.now(),
      timestamp: new Date().toISOString(),
      actor,
      action: 'Added Developer Note',
      details: sanitized.length > 80 ? sanitized.slice(0, 80) + '...' : sanitized
    });

    this.saveToStorage();
    return true;
  }

  public deleteIssue(id: string): boolean {
    const lenBefore = this.issues.length;
    this.issues = this.issues.filter(issue => issue.id !== id);
    if (this.issues.length !== lenBefore) {
      this.saveToStorage();
      return true;
    }
    return false;
  }

  public clearAllIssues() {
    this.issues = [];
    if (typeof window !== 'undefined') {
      localStorage.setItem('growmore_kpm_cleared_v1', 'true');
      localStorage.setItem(STORAGE_KEY, JSON.stringify([]));
      localStorage.removeItem('growmore_telemetry_bugs_v1');
      window.dispatchEvent(new CustomEvent(KPM_EVENT, { detail: { count: 0 } }));
    }
  }

  public resetToSampleIssues() {
    if (typeof window !== 'undefined') {
      localStorage.removeItem('growmore_kpm_cleared_v1');
    }
    this.issues = getSeedIssues();
    this.saveToStorage();
  }

  /**
   * Ingest a submitted bug report from the floating widget into the KPM Developer Dashboard
   */
  public captureBugReport(payload: {
    id?: string;
    title: string;
    description: string;
    severity?: 'low' | 'medium' | 'high' | 'critical';
    url?: string;
    routeHistory?: string[];
    deviceInfo?: any;
    consoleErrors?: any[];
    screenshotBase64?: string;
    reportedBy?: string;
    timestamp?: string;
    status?: string;
  }): KpmIssue {
    const route = payload.url || (typeof window !== 'undefined' ? (window.location.search || window.location.pathname) : '/');
    const module = this.inferModuleFromRoute(route);
    const now = payload.timestamp || new Date().toISOString();
    const id = payload.id || `KPM-BUG-${Date.now().toString().slice(-4)}`;

    const firstErr = payload.consoleErrors && payload.consoleErrors.length > 0 ? payload.consoleErrors[0] : null;
    const errorMessage = firstErr ? firstErr.message : payload.description;
    const stackTrace = firstErr?.stack || '';

    let kpmSeverity: KpmSeverity = 'medium';
    if (payload.severity === 'critical') kpmSeverity = 'critical';
    else if (payload.severity === 'high') kpmSeverity = 'high';
    else if (payload.severity === 'low') kpmSeverity = 'low';

    let kpmStatus: KpmStatus = 'Open';
    if (payload.status === 'RESOLVED') kpmStatus = 'Fixed';
    else if (payload.status === 'IN_PROGRESS') kpmStatus = 'In Progress';

    const newIssue: KpmIssue = {
      id,
      fingerprint: `bug-report:${id}`,
      title: payload.title,
      description: payload.description,
      module,
      route,
      errorType: payload.consoleErrors && payload.consoleErrors.length > 0 ? 'js' : 'ui',
      severity: kpmSeverity,
      status: kpmStatus,
      occurrences: 1,
      firstSeen: now,
      lastSeen: now,
      assignedDeveloper: 'Unassigned',
      errorMessage,
      stackTrace,
      deviceInfo: {
        browser: payload.deviceInfo?.userAgent ? payload.deviceInfo.userAgent.split(' ')[0] : 'Browser',
        os: payload.deviceInfo?.platform || 'Unknown OS',
        screen: payload.deviceInfo?.screenResolution || (typeof window !== 'undefined' ? `${window.innerWidth}x${window.innerHeight}` : '1920x1080'),
        userAgent: payload.deviceInfo?.userAgent,
      },
      screenshotUrl: payload.screenshotBase64,
      stepsToReproduce: (payload as any).stepsToReproduce || '',
      expectedResult: (payload as any).expectedResult || '',
      actualResult: (payload as any).actualResult || '',
      developerNotes: [],
      activityTimeline: [
        {
          id: 'act_' + Date.now(),
          timestamp: now,
          actor: payload.reportedBy || 'Tester (Report Bug Widget)',
          action: 'Bug Report Submitted via Widget',
          details: `URL: ${route} | Reported by: ${payload.reportedBy || 'Anonymous Tester'}`
        }
      ],
      occurrenceHistory: [
        {
          timestamp: now,
          route,
          errorMessage,
          browser: payload.deviceInfo?.userAgent ? payload.deviceInfo.userAgent.split(' ')[0] : 'Browser'
        }
      ],
      isUserSubmitted: true,
      source: 'bug_report'
    };

    // Replace if exists or unshift
    const idx = this.issues.findIndex(i => i.id === id || i.fingerprint === `bug-report:${id}`);
    if (idx >= 0) {
      this.issues[idx] = { ...this.issues[idx], ...newIssue, isUserSubmitted: true, source: 'bug_report' };
    } else {
      this.issues = [newIssue, ...this.issues];
    }

    if (typeof window !== 'undefined') {
      localStorage.removeItem('growmore_kpm_cleared_v1');
    }
    this.saveToStorage();
    return newIssue;
  }

  /**
   * Test/Simulation Trigger: Allows testing automatic detection in real time!
   */
  public simulateTrigger(type: 'js' | 'api' | 'supabase' | 'button' | 'form') {
    if (!isDemoModeAllowed()) return;
    const currentRoute = typeof window !== 'undefined' ? (window.location.search || window.location.pathname) : '?view=leads';

    switch (type) {
      case 'js':
        this.captureError({
          title: 'Lead Conversion Window Stuck on Blank Lead ID',
          description: 'Lead conversion drawer could not open because the lead identifier was empty.',
          module: 'Leads',
          route: currentRoute,
          errorType: 'js',
          severity: 'high',
          errorMessage: 'Screen could not open lead details because the lead information was still loading.',
          stackTrace: 'TypeError: Cannot read properties of null (reading "leadId")\n    at handleConvertLead (src/components/LeadsView.tsx:412:20)\n    at dispatchDiscreteEvent'
        });
        break;

      case 'api':
        this.captureError({
          title: 'AI Lead Qualification Server Error (500)',
          description: 'Automated lead scoring server temporarily failed to respond when rating a new enquiry.',
          module: 'Automation',
          route: currentRoute,
          errorType: 'api',
          severity: 'critical',
          errorMessage: 'Background server encountered a temporary delay while analyzing the lead.',
          apiEndpoint: '/api/ai/score-lead',
          apiMethod: 'POST',
          apiStatus: 500
        });
        break;

      case 'supabase':
        this.captureError({
          title: 'Database Leads Table Sync Issue',
          description: 'System temporarily lost connection to the customer leads database table.',
          module: 'Settings',
          route: currentRoute,
          errorType: 'supabase',
          severity: 'critical',
          errorMessage: 'CRM lost connection to the leads database table during real-time sync.',
          stackTrace: 'PostgrestError: relation "crm_leads" does not exist\n    at selectAllLeads (src/services/supabaseService.ts:45)'
        });
        break;

      case 'button':
        this.captureError({
          title: 'Booking Approval Button Did Not Respond',
          description: 'Approval button was clicked before required deal details were attached.',
          module: 'Bookings',
          route: currentRoute,
          errorType: 'ui',
          severity: 'high',
          errorMessage: 'Approval could not complete because booking transaction details were missing.'
        });
        break;

      case 'form':
        this.captureError({
          title: 'New Lead Form Blocked by Phone Number Format',
          description: 'Enquiry form stopped submission because phone number format was not recognized.',
          module: 'Leads',
          route: currentRoute,
          errorType: 'form',
          severity: 'medium',
          errorMessage: 'Enquiry form stopped submission because phone number format was not recognized.'
        });
        break;
    }
  }

  // Automatic Listener Initialization: Window errors, unhandled rejections, console.error, fetch interceptor, click/submit listeners
  public initGlobalListeners() {
    if (this.isInitialized || typeof window === 'undefined') return;
    this.isInitialized = true;

    // Listen for storage events for real-time updates across multiple tabs
    window.addEventListener('storage', (e) => {
      if (e.key === STORAGE_KEY) {
        this.loadFromStorage();
      }
    });

    // 1. Window uncaught JS errors
    window.addEventListener('error', (event: ErrorEvent) => {
      if (!event.message || event.message.includes('ResizeObserver')) return;
      
      const currentRoute = window.location.search || window.location.pathname;
      if (currentRoute.includes('kpm')) return;

      this.captureError({
        title: `Unhandled JS Error: ${event.message.slice(0, 80)}`,
        errorMessage: event.message,
        stackTrace: event.error?.stack || `at ${event.filename}:${event.lineno}:${event.colno}`,
        route: currentRoute,
        errorType: 'js',
        severity: 'high'
      });
    });

    // 2. Unhandled promise rejections
    window.addEventListener('unhandledrejection', (event: PromiseRejectionEvent) => {
      const reason = event.reason;
      let msg = 'Unhandled Promise Rejection';
      let stack = '';

      if (typeof reason === 'string') {
        msg = reason;
      } else if (reason instanceof Error) {
        msg = reason.message;
        stack = reason.stack || '';
      } else if (reason && typeof reason === 'object') {
        try {
          msg = JSON.stringify(reason);
        } catch (_) {
          msg = 'Object rejection';
        }
      }

      if (msg.includes('ResizeObserver') || msg.includes('Canceled') || msg.includes('canceled')) return;

      const currentRoute = window.location.search || window.location.pathname;
      if (currentRoute.includes('kpm')) return;

      // Classify error type
      let errorType: KpmErrorType = 'js';
      const lower = msg.toLowerCase();
      if (lower.includes('supabase') || lower.includes('postgres') || lower.includes('prisma') || lower.includes('firestore') || lower.includes('firebase')) {
        errorType = 'supabase';
      } else if (lower.includes('auth') || lower.includes('jwt') || lower.includes('unauthorized') || lower.includes('permission')) {
        errorType = 'auth';
      } else if (lower.includes('network') || lower.includes('fetch') || lower.includes('timeout')) {
        errorType = 'network';
      }

      this.captureError({
        title: `Promise Rejection: ${msg.slice(0, 80)}`,
        errorMessage: msg,
        stackTrace: stack,
        route: currentRoute,
        errorType,
        severity: errorType === 'supabase' || errorType === 'auth' ? 'critical' : 'high'
      });
    });

    // 3. Intercept console.error to capture logged failures automatically
    const originalConsoleError = console.error;
    console.error = (...args: any[]) => {
      try {
        if (!this.isCapturingConsole && args.length > 0) {
          const rawMessage = args.map(a => (typeof a === 'object' ? JSON.stringify(a) : String(a))).join(' ');
          // Filter out benign Vite/React internal noise
          const isIgnored = 
            rawMessage.includes('[KPM]') ||
            rawMessage.includes('ResizeObserver') ||
            rawMessage.includes('Vite') ||
            rawMessage.includes('hot-update') ||
            rawMessage.includes('Download the React DevTools');

          if (!isIgnored) {
            const currentRoute = window.location.search || window.location.pathname;
            if (!currentRoute.includes('kpm')) {
              this.isCapturingConsole = true;
              let errorType: KpmErrorType = 'js';
              const lower = rawMessage.toLowerCase();
              if (lower.includes('supabase') || lower.includes('postgres') || lower.includes('database') || lower.includes('firestore')) {
                errorType = 'supabase';
              } else if (lower.includes('auth') || lower.includes('forbidden') || lower.includes('permission')) {
                errorType = 'auth';
              }

              this.captureError({
                title: `Console Error: ${rawMessage.slice(0, 80)}`,
                errorMessage: rawMessage.slice(0, 500),
                route: currentRoute,
                errorType,
                severity: 'medium'
              });
              this.isCapturingConsole = false;
            }
          }
        }
      } catch (_) {
        this.isCapturingConsole = false;
      }
      originalConsoleError.apply(console, args);
    };

    // 4. Intercept fetch calls for 4xx/5xx API & Supabase/Database errors
    const originalFetch = window.fetch;
    window.fetch = async (...args) => {
      const url = typeof args[0] === 'string' ? args[0] : (args[0] instanceof Request ? args[0].url : 'unknown');
      const init = args[1];
      const method = (init?.method || 'GET').toUpperCase();

      try {
        const response = await originalFetch.apply(window, args);
        if (!response.ok && response.status >= 400) {
          const currentRoute = window.location.search || window.location.pathname;
          if (!url.includes('/kpm') && !url.includes('favicon') && !url.includes('hot-update')) {
            let errorType: KpmErrorType = 'api';
            const lowerUrl = url.toLowerCase();
            if (lowerUrl.includes('supabase') || lowerUrl.includes('rest/v1') || lowerUrl.includes('firestore') || lowerUrl.includes('postgres')) {
              errorType = 'supabase';
            } else if (response.status === 401 || response.status === 403 || lowerUrl.includes('auth')) {
              errorType = 'auth';
            }

            const severity: KpmSeverity = response.status >= 500 ? 'critical' : (response.status === 403 || response.status === 401 ? 'high' : 'medium');

            this.captureError({
              title: `API ${response.status} on ${method} ${this.formatUrl(url)}`,
              errorMessage: `HTTP ${response.status} ${response.statusText}`,
              apiEndpoint: url,
              apiMethod: method,
              apiStatus: response.status,
              route: currentRoute,
              errorType,
              severity
            });
          }
        }
        return response;
      } catch (err: any) {
        const currentRoute = window.location.search || window.location.pathname;
        if (!url.includes('/kpm')) {
          this.captureError({
            title: `Network Connection Failure: ${method} ${this.formatUrl(url)}`,
            errorMessage: err?.message || 'Network request failed',
            apiEndpoint: url,
            apiMethod: method,
            route: currentRoute,
            errorType: 'network',
            severity: 'high'
          });
        }
        throw err;
      }
    };

    // 5. Global Broken Button / Action Click listener
    document.addEventListener('click', (event: MouseEvent) => {
      try {
        const target = event.target as HTMLElement | null;
        if (!target) return;
        const btn = target.closest('button, [role="button"], a');
        if (btn) {
          // If button is marked disabled or has an error class, or clicked repeatedly without response
          const label = (btn.textContent || btn.getAttribute('title') || btn.getAttribute('aria-label') || 'Action').trim();
          if (label && label.length < 40) {
            // Save last clicked action for error context if subsequent crash occurs
            (window as any).__KPM_LAST_CLICKED_ACTION = {
              label,
              tag: btn.tagName,
              time: Date.now()
            };
          }
        }
      } catch (_) {}
    }, true);

    // 6. Global Form Submission Failure listener
    document.addEventListener('submit', (event: SubmitEvent) => {
      try {
        const form = event.target as HTMLFormElement | null;
        if (form && !form.checkValidity?.()) {
          const currentRoute = window.location.search || window.location.pathname;
          if (!currentRoute.includes('kpm')) {
            const formName = form.getAttribute('name') || form.getAttribute('id') || 'CRM Input Form';
            this.captureError({
              title: `Failed Form Submission on ${formName}`,
              description: 'Form submission blocked by client-side validation constraint.',
              module: this.inferModuleFromRoute(currentRoute),
              route: currentRoute,
              errorType: 'form',
              severity: 'medium',
              errorMessage: 'Form checkValidity returned false during submit event.'
            });
          }
        }
      } catch (_) {}
    }, true);
  }

  private formatUrl(url: string): string {
    try {
      const parsed = new URL(url, window.location.origin);
      return parsed.pathname;
    } catch {
      return url.split('?')[0];
    }
  }

  private inferModuleFromRoute(route: string): string {
    const lower = route.toLowerCase();
    if (lower.includes('lead')) return 'Leads';
    if (lower.includes('booking')) return 'Bookings';
    if (lower.includes('target')) return 'Targets';
    if (lower.includes('incentive')) return 'Incentives';
    if (lower.includes('emp') || lower.includes('team') || lower.includes('user') || lower.includes('staff')) return 'Employees';
    if (lower.includes('report') || lower.includes('analytics')) return 'Reports';
    if (lower.includes('setting')) return 'Settings';
    if (lower.includes('login') || lower.includes('auth')) return 'Authentication';
    if (lower.includes('dashboard')) return 'Dashboard';
    if (lower.includes('automation')) return 'Automation';
    if (lower.includes('conversation') || lower.includes('call') || lower.includes('whatsapp')) return 'Conversations';
    return 'General';
  }
}

export const kpmTracker = new KpmErrorTrackerService();
