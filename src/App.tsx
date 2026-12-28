import { subscribeCloudPipelineStages } from './services/cloudPipelineStages';
import { subscribeCloudLeadSources } from './services/leadSourcesService';
import { subscribeCloudUnqualifiedReasons } from './services/unqualifiedReasonsService';
import { subscribeCloudLostReasons, subscribeCloudCustomFields } from './services/settingsStorageService';
import {
  getStoredTasks,
  isTaskAssignedToUser,
  subscribeCloudTasks,
  subscribeToTasks,
  TaskItem,
} from './services/tasksService';
import { getCloudLeads, removeCloudLead, upsertCloudLeads } from './services/cloudLeadState';
import React, { useState, useEffect, useRef } from 'react';
import { mergeLeadUpdates } from './utils/leadUpdates';
import { subscribeToCloudLeads, refreshCloudLeads, CLEAN_SLATE_VERSION } from './services/cloudLeadStore';
import {
  getStoredAcceptedBookingsLedger,
  rehydrateAcceptedBookingsIntoLeads,
  subscribeToAcceptedBookingsLedger,
  syncLeadToAcceptedBookingsLedger,
} from './services/acceptedBookingsService';
import { subscribeToCrmTags } from './services/crmTagsService';
import type { LeadSyncStatus } from './services/cloudLeadState';
import { Menu, ChevronRight, Bell, Sparkles, Building2, User, PanelLeftClose, PanelLeftOpen, Sun, Moon, Lock, Shield, ShieldCheck, CheckCircle2, ArrowLeft, Upload, Bug, ChevronDown, LogOut, SlidersHorizontal, HelpCircle, Search, RefreshCw, Database, Activity } from 'lucide-react';
import { recordNavigation, getPreviousNavigationUrl, goBackInCRM, getViewDisplayName, isDashboardView, resolveChangeViewUrlTarget } from './utils/navigationHistory';

// Models, typings, and seeded databases
import { Lead, Staff, Property, Booking, ActivityLog, FollowUpSchedule, UserRole, Branch, LeadStatus, LeadPriority } from './types';
import {
  INITIAL_STAFF,
  INITIAL_PROPERTIES,
  INITIAL_ACTIVITY_LOGS,
  INITIAL_BRANCHES
} from './data';
import { subscribeToFirebaseLeads, fetchFirebaseLeadsDirectly, syncLeadToFirebase, syncAllLeadsToFirebase, deleteLeadFromFirebase, deleteAllLeadsFromFirebase, subscribeToFirebaseRoutingRules, fetchFirebaseRoutingRulesDirectly, syncAllRoutingRulesToFirebase, deleteAllRoutingRulesFromFirebase, subscribeToFirebaseCampaignAssignments, syncStaffToFirebase, subscribeToFirebaseStaff, deleteStaffFromFirebase, syncAutomaticLeadUpdates } from './firebaseSync';
import { migrateStaffList, migrateStaffMember, mergeStaffPreservingNewerPassword } from './auth/passwordService';
import { canAccessRevenueReports, canAccessModule, canAccessView, canAuthorizedUserChangeTerminalStage } from './auth/permissionService';
import {
  buildTerminalLeadStageCleanupPatch,
  isLeadBookedOrTerminalForFollowUp,
  stopScheduledFollowUpReminders,
} from './utils/followUpNotificationUtils';
import { syncClientCredentials } from './auth/clientAuth';
import { getMetaAccessToken, fetchLiveMetaLeadForms, fetchLiveLeadsFromForm, checkMetaTokenHealth } from './services/metaApiService';
import { autoLeadFetcher } from './services/autoLeadFetcher';
import { metaCampaignSyncService } from './services/metaCampaignSyncService';
import { dispatchMetaLeadCapi } from './services/metaCapiService';

// Module Components
import Sidebar from './components/Sidebar';
import { MobileBottomNavBar } from './components/Mobile/MobileBottomNavBar';
import { debounceSaveLeads, flushLeadsSaveNow, preserveLegacyCrmCache, pruneLegacyStorageKeys, getAdaptiveInterval, loadLeadsFromIdb, saveLeadsToIdb, clearAllStaleLeadsCache, isMobileClient, PRIMARY_LEADS_KEY, getInitialStoredLeads } from './utils/crmStorage';
import FollowUpReminderToast from './components/FollowUpReminderToast';
import { DEFAULT_EMPLOYEE_TARGETS } from './components/EmployeeTargetsPage';
import { getStoredEmployeeTargets, subscribeToEmployeeTargets, resolveEmployeeTarget, syncBranchTargetsFromEmployeeTargets } from './services/targetService';
import { applyAutomaticLeadRouting, applyRuleToLead, getRoutingRuleSortTime, process24HourUntouchedLeads, ensureTodayAnd24HourLeads, getStoredRoutingRules, saveStoredRoutingRules, processSequentialLeadEscalations, process15MinuteUnassignedLeads, formatLeadSourceDisplay, isCasaCityLead, isLeadAssignedToAdmin, isRuleMatchingLead, getLeadAssignedStaff, getLeadAssignedName, isNeetuOrNitu, isBookedLead, isBookingPendingApproval, parseAgreementValue, isAdminStaff, isLeadAssignedToUser } from './leadRouting';
import { SearchableSelect } from './components/common/SearchableSelect';
import { isLeadToday, isLeadTodayOrLast24Hours, isLeadWorkedOnOrContacted, isLeadYesterdayOnwards } from './utils/dateUtils';
import { sanitizeLeadInsertTimestamps, fixExistingFutureDatedLeads } from './utils/metaTimestampUtils';
import { deduplicateIncomingLead, processIncomingLeadsBatch } from './utils/leadDedupeAndMergeUtils';
import { getMissedCalls, getMissedFollowups, getUntouchedLeads, getNewEnquiries24h, resolveMissedLeadState, scopeLeadsByRoleAndBranch, isLeadMissedCall, isOverdueFollowup, isLeadNewEnquiry, isLeadNoFutureActivity } from './services/crmMetricsService';
import { getStoredPipelineStages, subscribeToPipelineStages, migrateAllLeads } from './services/pipelineStagesService';
import { formatINR, formatDate, sanitizeLeadName } from './utils/formatUtils';
import { buildBookingApprovalMetadata, resolveBookingSubmittedAt, preservePermanentBookingTimestamps } from './utils/bookingDatesUtils';
import {
  BookingApprovalNotification,
  dismissBookingNotificationRemote,
  getStoredBookingNotifications,
  markBookingNotificationReadRemote,
  reconcileAndSyncBookingNotificationsFromLeads,
  scopeBookingNotificationsForUser,
  subscribeToBookingNotifications,
  syncBookingNotificationForLead,
} from './services/bookingApprovalNotificationService';
import { preserveBookingTokenAmountOnMerge } from './utils/bookingValidationUtils';
import { validateBookingFormEditAccess } from './utils/bookingAccessUtils';
import { purgeQaTestDataFromStorage, isQaTestLead, isQaTestBooking } from './utils/qaTestDataCleanup';
import { cleanExistingLeadRecords } from './services/formProjectMappingService';
import { ensureLeadDisplayIds } from './services/displayIdService';
import { KpmErrorBoundary } from './components/KpmErrorBoundary';
import { kpmTracker } from './services/kpmErrorTracker';
import { telemetry } from './services/telemetry';
import { recalibrateExistingLeadTimestamps } from './services/metaLeadTimestampService';
import { isLeadAffectedByBatchOrPlaceholderTime } from './utils/metaTimestampUtils';
import { isStaffDeleted, isLeadDeleted, recordDeletedStaffTombstone } from './utils/deletedRecords';
import { resolveOfficialAgreementValue } from './utils/bookingAgreementUtils';

// Helper for typed lazy named exports
const lazyNamed = <T extends Record<string, any>, K extends keyof T>(
  loader: () => Promise<T>,
  exportName: K
) => React.lazy(() => loader().then(m => ({ default: m[exportName] })));

// Loading Fallback Skeleton for Lazy-Loaded Routes
function RouteLoadingFallback() {
  return (
    <div className="flex items-center justify-center min-h-[300px] w-full py-16">
      <div className="flex flex-col items-center gap-3">
        <div className="w-8 h-8 border-3 border-[#00AFD1] border-t-transparent rounded-full animate-spin" />
        <span className="text-xs font-semibold text-slate-400">Loading module...</span>
      </div>
    </div>
  );
}

// Lazy-Loaded Views
const LeadsView = React.lazy(() => import('./components/LeadsView'));
const DashboardPage = lazyNamed(() => import('./pages/dashboard/DashboardPages'), 'DashboardPage');
const GlobalCommandSearchModal = lazyNamed(() => import('./components/search/GlobalCommandSearchModal'), 'GlobalCommandSearchModal');
const KanbanView = React.lazy(() => import('./components/KanbanView'));
const PropertiesView = React.lazy(() => import('./components/PropertiesView'));
const BookingsView = React.lazy(() => import('./components/BookingsView'));
const BookingDetailsView = React.lazy(() => import('./components/BookingDetailsView'));
const FollowUpCalendarView = React.lazy(() => import('./components/FollowUpCalendarView'));
const ReportsView = React.lazy(() => import('./components/ReportsView'));
const StaffView = React.lazy(() => import('./components/StaffView'));
const BranchesView = React.lazy(() => import('./components/BranchesView'));
const InboxView = React.lazy(() => import('./components/InboxView'));
const TasksView = React.lazy(() => import('./components/TasksView'));
const PostSalesView = React.lazy(() => import('./components/PostSalesView'));
const AutomationView = React.lazy(() => import('./components/AutomationView'));
const AssetsView = React.lazy(() => import('./components/AssetsView'));
const SettingsView = React.lazy(() => import('./components/SettingsView'));
const LoginPage = React.lazy(() => import('./components/LoginPage'));
const BulkUploadLeadsModal = lazyNamed(() => import('./components/BulkUploadLeadsModal'), 'BulkUploadLeadsModal');
const EmployeeTargetsPage = lazyNamed(() => import('./components/EmployeeTargetsPage'), 'EmployeeTargetsPage');
const WhatsAppSelectionModal = React.lazy(() => import('./components/shared/WhatsAppSelectionModal'));
const ProfilePictureUploadModal = lazyNamed(() => import('./components/shared/ProfilePictureUploadModal'), 'ProfilePictureUploadModal');
const EgressDiagnosticsModal = React.lazy(() => import('./components/EgressDiagnosticsModal'));

// Lazy-Loaded Subpages
const CustomDashboardsPage = lazyNamed(() => import('./pages/dashboard/DashboardPages'), 'CustomDashboardsPage');
const LeadToBookingSummaryPage = lazyNamed(() => import('./pages/dashboard/DashboardPages'), 'LeadToBookingSummaryPage');
const AnalyticsDashboardPage = lazyNamed(() => import('./pages/dashboard/DashboardPages'), 'AnalyticsDashboardPage');
const SalesDashboardPage = lazyNamed(() => import('./pages/dashboard/DashboardPages'), 'SalesDashboardPage');
const MarketingDashboardPage = lazyNamed(() => import('./pages/dashboard/DashboardPages'), 'MarketingDashboardPage');
const ExecutiveDashboardPage = lazyNamed(() => import('./pages/dashboard/DashboardPages'), 'ExecutiveDashboardPage');
const AccountsDashboardPage = lazyNamed(() => import('./pages/dashboard/DashboardPages'), 'AccountsDashboardPage');

const AllLeadsPage = lazyNamed(() => import('./pages/leads/LeadsPages'), 'AllLeadsPage');
const NewLeadPage = lazyNamed(() => import('./pages/leads/LeadsPages'), 'NewLeadPage');
const ImportLeadsPage = lazyNamed(() => import('./pages/leads/LeadsPages'), 'ImportLeadsPage');
const DuplicateLeadsPage = lazyNamed(() => import('./pages/leads/LeadsPages'), 'DuplicateLeadsPage');
const LeadAssignmentPage = lazyNamed(() => import('./pages/leads/LeadsPages'), 'LeadAssignmentPage');
const LeadMergePage = lazyNamed(() => import('./pages/leads/LeadsPages'), 'LeadMergePage');
const SmartListLeadsPage = lazyNamed(() => import('./pages/leads/LeadsPages'), 'SmartListLeadsPage');
const PipelineStageLeadsPage = lazyNamed(() => import('./pages/leads/LeadsPages'), 'PipelineStageLeadsPage');

const SuperAdminActiveCampaignsPage = lazyNamed(() => import('./pages/marketing/SuperAdminActiveCampaignsPage'), 'SuperAdminActiveCampaignsPage');

const CallsPage = lazyNamed(() => import('./pages/conversations/ConversationsPages'), 'CallsPage');
const EmailsPage = lazyNamed(() => import('./pages/conversations/ConversationsPages'), 'EmailsPage');
const SiteVisitsPage = lazyNamed(() => import('./pages/conversations/ConversationsPages'), 'SiteVisitsPage');
const FollowupsPage = lazyNamed(() => import('./pages/conversations/ConversationsPages'), 'FollowupsPage');
const WhatsappsPage = lazyNamed(() => import('./pages/conversations/ConversationsPages'), 'WhatsappsPage');

const AllTasksPage = lazyNamed(() => import('./pages/tasks/TasksPages'), 'AllTasksPage');
const NewTaskPage = lazyNamed(() => import('./pages/tasks/TasksPages'), 'NewTaskPage');
const OpenTasksPage = lazyNamed(() => import('./pages/tasks/TasksPages'), 'OpenTasksPage');
const CompletedTasksPage = lazyNamed(() => import('./pages/tasks/TasksPages'), 'CompletedTasksPage');
const ArchivedTasksPage = lazyNamed(() => import('./pages/tasks/TasksPages'), 'ArchivedTasksPage');
const MyAssignedTasksPage = lazyNamed(() => import('./pages/tasks/TasksPages'), 'MyAssignedTasksPage');
const BranchHeadTasksPage = lazyNamed(() => import('./pages/tasks/TasksPages'), 'BranchHeadTasksPage');
const MemberTasksPage = lazyNamed(() => import('./pages/tasks/TasksPages'), 'MemberTasksPage');

const AdminBookingsPage = lazyNamed(() => import('./pages/bookings/BookingsPages'), 'AdminBookingsPage');
const BookingsPage = lazyNamed(() => import('./pages/bookings/BookingsPages'), 'BookingsPage');
const CustomersPage = lazyNamed(() => import('./pages/bookings/BookingsPages'), 'CustomersPage');

const ReportBuilderPage = lazyNamed(() => import('./pages/reports/ReportsPages'), 'ReportBuilderPage');
const LeadStageAnalysisReportPage = lazyNamed(() => import('./pages/reports/ReportsPages'), 'LeadStageAnalysisReportPage');
const LeadUnqualifiedReportPage = lazyNamed(() => import('./pages/reports/ReportsPages'), 'LeadUnqualifiedReportPage');
const LeadLostReasonsReportPage = lazyNamed(() => import('./pages/reports/ReportsPages'), 'LeadLostReasonsReportPage');
const SalesPerformanceReportPage = lazyNamed(() => import('./pages/reports/ReportsPages'), 'SalesPerformanceReportPage');
const ExecutiveSummaryReportPage = lazyNamed(() => import('./pages/reports/ReportsPages'), 'ExecutiveSummaryReportPage');
const EmployeeReportsPage = lazyNamed(() => import('./pages/reports/ReportsPages'), 'EmployeeReportsPage');
const CallActivityReportPage = lazyNamed(() => import('./pages/reports/ReportsPages'), 'CallActivityReportPage');
const FollowupReportPage = lazyNamed(() => import('./pages/reports/ReportsPages'), 'FollowupReportPage');
const SiteVisitReportPage = lazyNamed(() => import('./pages/reports/ReportsPages'), 'SiteVisitReportPage');
const SiteVisitByCampaignReportPage = lazyNamed(() => import('./pages/reports/ReportsPages'), 'SiteVisitByCampaignReportPage');
const InventoryStatusReportPage = lazyNamed(() => import('./pages/reports/ReportsPages'), 'InventoryStatusReportPage');
const BookingReportPage = lazyNamed(() => import('./pages/reports/ReportsPages'), 'BookingReportPage');
const RevenueReportPage = lazyNamed(() => import('./pages/reports/ReportsPages'), 'RevenueReportPage');

const ProjectsPage = lazyNamed(() => import('./pages/projects/ProjectsPages'), 'ProjectsPage');
const ProjectUnitApprovalPage = lazyNamed(() => import('./pages/projects/ProjectsPages'), 'ProjectUnitApprovalPage');
const CreditNoteApprovalPage = lazyNamed(() => import('./pages/projects/ProjectsPages'), 'CreditNoteApprovalPage');
const PriceRevisionPage = lazyNamed(() => import('./pages/projects/ProjectsPages'), 'PriceRevisionPage');

const WorkflowsPage = lazyNamed(() => import('./pages/automation/AutomationPages'), 'WorkflowsPage');
const FacebookAdsPage = lazyNamed(() => import('./pages/automation/AutomationPages'), 'FacebookAdsPage');
const LeadScoringRulesPage = lazyNamed(() => import('./pages/automation/AutomationPages'), 'LeadScoringRulesPage');
const AutoAssignmentPage = lazyNamed(() => import('./pages/automation/AutomationPages'), 'AutoAssignmentPage');
const WhatsAppBroadcastsPage = lazyNamed(() => import('./pages/automation/AutomationPages'), 'WhatsAppBroadcastsPage');
const MetaLeadBackfillAdminPage = lazyNamed(() => import('./pages/automation/AutomationPages'), 'MetaLeadBackfillAdminPage');

const AllAssetsPage = lazyNamed(() => import('./pages/assets/AssetsPages'), 'AllAssetsPage');
const BrochuresPage = lazyNamed(() => import('./pages/assets/AssetsPages'), 'BrochuresPage');
const FloorPlansPage = lazyNamed(() => import('./pages/assets/AssetsPages'), 'FloorPlansPage');
const PriceListsPage = lazyNamed(() => import('./pages/assets/AssetsPages'), 'PriceListsPage');
const ProjectGalleryPage = lazyNamed(() => import('./pages/assets/AssetsPages'), 'ProjectGalleryPage');

const CompanySettingsPage = lazyNamed(() => import('./pages/settings/SettingsPages'), 'CompanySettingsPage');
const UsersSettingsPage = lazyNamed(() => import('./pages/settings/SettingsPages'), 'UsersSettingsPage');
const RolesSettingsPage = lazyNamed(() => import('./pages/settings/SettingsPages'), 'RolesSettingsPage');
const PipelineStagesSettingsPage = lazyNamed(() => import('./pages/settings/SettingsPages'), 'PipelineStagesSettingsPage');
const IntegrationsSettingsPage = lazyNamed(() => import('./pages/settings/SettingsPages'), 'IntegrationsSettingsPage');
const FormMappingSettingsPage = lazyNamed(() => import('./pages/settings/SettingsPages'), 'FormMappingSettingsPage');

const EmployeeProfilePage = lazyNamed(() => import('./pages/staff/EmployeeProfilePage'), 'EmployeeProfilePage');

const KpmDashboardPage = lazyNamed(() => import('./pages/kpm/KpmDashboardPage'), 'KpmDashboardPage');
const BugDashboardPage = lazyNamed(() => import('./pages/bugs/BugDashboardPage'), 'BugDashboardPage');

export default function App() {
  // Mobile drawer and desktop sidebar collapse states
  const [isSidebarOpen, setIsSidebarOpen] = useState(false);
  const [isSidebarCollapsed, setIsSidebarCollapsed] = useState(true);
  const [isTopBarUploadOpen, setIsTopBarUploadOpen] = useState(false);
  const [isGlobalBulkUploadOpen, setIsGlobalBulkUploadOpen] = useState(false);
  const [isProfileMenuOpen, setIsProfileMenuOpen] = useState(false);
  const [isEdgeTabHiddenPreference, setIsEdgeTabHiddenPreference] = useState(() => {
    try {
      return localStorage.getItem('growmore_edge_bug_tab_hidden') === 'true';
    } catch {
      return false;
    }
  });
  const [isGlobalSearchOpen, setIsGlobalSearchOpen] = useState(false);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const isInputLike = target && (
        target.tagName === 'INPUT' ||
        target.tagName === 'TEXTAREA' ||
        target.tagName === 'SELECT' ||
        target.isContentEditable ||
        target.getAttribute('contenteditable') === 'true' ||
        Boolean(target.closest('input, textarea, select, [contenteditable="true"], [role="dialog"]'))
      );

      const isModalOpen = typeof document !== 'undefined' && Boolean(
        document.querySelector('[role="dialog"]') ||
        document.querySelector('.fixed.inset-0')
      );

      if (isInputLike || isModalOpen) {
        return;
      }

      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setIsGlobalSearchOpen(prev => !prev);
      }
    };
    const handleOpenBulk = () => setIsGlobalBulkUploadOpen(true);
    const handleOpenGlobalSearch = () => setIsGlobalSearchOpen(true);

    window.addEventListener('keydown', handleKeyDown);
    window.addEventListener('crm:open-global-search', handleOpenGlobalSearch);
    window.addEventListener('crm:open-bulk-upload', handleOpenBulk);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('crm:open-global-search', handleOpenGlobalSearch);
      window.removeEventListener('crm:open-bulk-upload', handleOpenBulk);
    };
  }, []);

  // Helper for safe, non-blocking persistence
  const safeSetItem = (key: string, data: any) => {
    if (key.includes('boss_crm_leads') && Array.isArray(data)) {
      debounceSaveLeads(data);
    } else {
      try {
        localStorage.setItem(key, typeof data === 'string' ? data : JSON.stringify(data));
      } catch (e) {
        try {
          pruneLegacyStorageKeys();
          localStorage.setItem(key, typeof data === 'string' ? data : JSON.stringify(data));
        } catch (_) {}
      }
    }
  };

  // Shared records initialized with instant local cache (IndexedDB/localStorage)
  // to prevent leads dropping to zero for 9-10 seconds on page refresh.
  const [leads, setLeads] = useState<Lead[]>(() => {
    const cloud = getCloudLeads();
    if (cloud && cloud.length > 0) return cloud;
    const stored = getInitialStoredLeads();
    if (stored && stored.length > 0) return stored;
    return [];
  });
  const [leadSyncStatus, setLeadSyncStatus] = useState<LeadSyncStatus>('connecting');
  const [leadSyncError, setLeadSyncError] = useState<string | null>(null);
  const [hasCloudSnapshot, setHasCloudSnapshot] = useState(false);
  const [hasCloudRoutingRules, setHasCloudRoutingRules] = useState(false);

  const [staff, setStaff] = useState<Staff[]>(() => {
    const empTargets = getStoredEmployeeTargets();
    const now = new Date();
    const curMonthKey = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;

    let baseStaffList = INITIAL_STAFF;
    try {
      const saved = localStorage.getItem('boss_crm_staff_v4');
      if (saved) {
        const parsed: Staff[] = JSON.parse(saved);
        if (Array.isArray(parsed) && parsed.length > 0) {
          baseStaffList = migrateStaffList(parsed);
        }
      }
    } catch (e) { }

    return baseStaffList.filter(s => s && !isStaffDeleted(s)).map(s => {
      const resolvedTarget = resolveEmployeeTarget(s, empTargets, curMonthKey);
      return {
        ...s,
        salesTarget: resolvedTarget.salesTarget,
        siteVisitsCount: resolvedTarget.siteVisitsTarget,
        targetLeads: resolvedTarget.bookingUnitsTarget,
      };
    });
  });

  // Listen to live target updates across tabs and Cloud Firestore to ensure currentUser and staff reflect targets immediately
  useEffect(() => {
    return subscribeToEmployeeTargets((updatedTargets) => {
      if (!updatedTargets || typeof updatedTargets !== 'object') return;
      const now = new Date();
      const curMonthKey = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;

      setStaff(prevStaff => prevStaff.map(s => {
        const resolvedTarget = resolveEmployeeTarget(s, updatedTargets, curMonthKey);
        return {
          ...s,
          salesTarget: resolvedTarget.salesTarget,
          siteVisitsCount: resolvedTarget.siteVisitsTarget,
          targetLeads: resolvedTarget.bookingUnitsTarget,
        };
      }));
    });
  }, []);

  useEffect(() => {
    try {
      localStorage.setItem('boss_crm_staff_v4', JSON.stringify(staff));
    } catch (e) { }
  }, [staff]);

  const [branches, setBranches] = useState<Branch[]>(() => {
    try {
      const saved = localStorage.getItem('boss_crm_branches_v1');
      if (saved) return JSON.parse(saved);
    } catch (e) { }
    return INITIAL_BRANCHES;
  });

  useEffect(() => {
    try {
      localStorage.setItem('boss_crm_branches_v1', JSON.stringify(branches));
    } catch (e) { }
  }, [branches]);

  const [properties, setProperties] = useState<Property[]>(() => {
    try {
      const saved = localStorage.getItem('boss_crm_properties_v1');
      if (saved) return JSON.parse(saved);
    } catch (e) { }
    return INITIAL_PROPERTIES;
  });

  useEffect(() => {
    try {
      localStorage.setItem('boss_crm_properties_v1', JSON.stringify(properties));
    } catch (e) { }
  }, [properties]);

  // User state
  const [currentUserId, setCurrentUserId] = useState<string>(() => {
    return localStorage.getItem('boss_crm_user_id') || 'emp_1';
  });

  // Auto-restore session after laptop screen sleep or tab change (KPM-104 Fix)
  useEffect(() => {
    const handleVisibilityChange = () => {
      if (document.visibilityState === 'visible') {
        const storedAuth = localStorage.getItem('boss_crm_authenticated');
        const storedUser = localStorage.getItem('boss_crm_user_id');
        if (storedAuth === 'true' && storedUser) {
          setIsAuthenticated(true);
          setCurrentUserId(storedUser);
        }
      }
    };
    document.addEventListener('visibilitychange', handleVisibilityChange);
    return () => document.removeEventListener('visibilitychange', handleVisibilityChange);
  }, []);

  const currentUser = staff.find(s => s.id === currentUserId) || staff[0];
  const isSandeepAdmin = !currentUser || currentUser.id === 'emp_1' || currentUser.role === 'Super Admin' || (currentUser.name || '').toLowerCase().includes('sandeep sharma');

  // Keep client authentication cookies synchronized with active staff member
  useEffect(() => {
    syncClientCredentials(currentUser);
  }, [currentUser]);

  // Booking approvals strictly go to Sandeep Sharma Admin & Hemlata Sharma Director to approve the booking
  const isOwnerAdmin = !currentUser || currentUser.id === 'emp_1' || currentUser.id === 'emp_2' || currentUser.role === 'Super Admin' || currentUser.role === 'Director' || (currentUser.name || '').toLowerCase().includes('sandeep') || (currentUser.name || '').toLowerCase().includes('hemlata');
  const [bookingNotifications, setBookingNotifications] = useState<BookingApprovalNotification[]>(() =>
    getStoredBookingNotifications()
  );

  const scopedBookingNotifications = React.useMemo(() => {
    return scopeBookingNotificationsForUser(bookingNotifications, currentUser, staff);
  }, [bookingNotifications, currentUser, staff]);

  const activeBookingNotifications = React.useMemo(() => {
    return scopedBookingNotifications.filter(n => !n.dismissed);
  }, [scopedBookingNotifications]);

  const handledBookingNotifications = React.useMemo(() => {
    if (!isOwnerAdmin) return [];
    return activeBookingNotifications.filter(n => n.status !== 'Pending Approval');
  }, [activeBookingNotifications, isOwnerAdmin]);

  const pendingBookingApprovals = React.useMemo(() => {
    if (!isOwnerAdmin) return [];
    const byLeadId = new Map<string, Lead>();
    const notifByLeadId = new Map(scopedBookingNotifications.map(n => [n.leadId, n]));

    for (const l of leads || []) {
      if (!l || isLeadDeleted(l) || (l as any)._mergedIntoLeadId) continue;
      if (!isBookingPendingApproval(l)) continue;
      const persistedNotif = notifByLeadId.get(l.id);
      if (persistedNotif && persistedNotif.status !== 'Pending Approval') {
        continue;
      }
      byLeadId.set(l.id, l);
    }

    // Keep database-persisted Pending Approval notifications visible even if a cloud/initial lead sync lags
    for (const notif of activeBookingNotifications) {
      if (notif.status !== 'Pending Approval') continue;
      if (byLeadId.has(notif.leadId)) continue;
      const existingLead = (leads || []).find(l => l && l.id === notif.leadId && !isLeadDeleted(l));
      byLeadId.set(
        notif.leadId,
        existingLead
          ? {
              ...existingLead,
              status: existingLead.status || ('Booked' as LeadStatus),
              bookingApprovalStatus: 'Pending Approval',
              bookingSubmittedAt: existingLead.bookingSubmittedAt || notif.submittedAt,
              bookingApprovalRequestedAt: existingLead.bookingApprovalRequestedAt || notif.submittedAt,
              bookingApprovalRequestedBy: existingLead.bookingApprovalRequestedBy || notif.requestedBy,
            }
          : ({
              id: notif.leadId,
              displayId: notif.displayId,
              name: notif.customerName,
              bookingCustomerName: notif.customerName,
              phone: '',
              email: '',
              budget: notif.agreementValue,
              bookingValue: notif.agreementValue,
              bookingAgreementValue: notif.agreementValueNumeric || notif.agreementValue,
              projectInterested: notif.projectName,
              bookingProjectName: notif.projectName,
              branch: notif.branch,
              assignedTo: notif.requestedBy,
              assignedStaffId: notif.requestedById || 'unassigned',
              bookingApprovalRequestedBy: notif.requestedBy,
              bookingSubmittedAt: notif.submittedAt,
              bookingApprovalRequestedAt: notif.submittedAt,
              bookingApprovalStatus: 'Pending Approval',
              bookingConfirmationStage: notif.bookingConfirmationStage,
              status: 'Booked' as LeadStatus,
              priority: 'High' as LeadPriority,
              createdAt: notif.createdAt,
              updatedAt: notif.updatedAt,
            } as unknown as Lead)
      );
    }

    return Array.from(byLeadId.values());
  }, [leads, isOwnerAdmin, scopedBookingNotifications, activeBookingNotifications]);

  const [crmTasks, setCrmTasks] = useState<TaskItem[]>(() => getStoredTasks());
  useEffect(() => {
    return subscribeToTasks(setCrmTasks);
  }, []);

  const assignedOpenTasks = React.useMemo(() => {
    if (!currentUser) return [];
    return crmTasks.filter(t => !t.archived && t.status !== 'Completed' && isTaskAssignedToUser(t, currentUser));
  }, [crmTasks, currentUser]);

  const totalNotificationAlertsCount =
    pendingBookingApprovals.length + assignedOpenTasks.length;

  // Scoped leads strictly aligned to user role and branch hierarchy
  const userScopedLeads = React.useMemo(() => {
    return scopeLeadsByRoleAndBranch(leads, { currentUser });
  }, [leads, currentUser]);

  // Unified CRM metrics for badges and headers (scoped strictly to user's role and branch)
  const { crmMissedCallsCount, crmMissedFollowupsCount, crmNewEnquiriesCount, crmUntouchedCount } = React.useMemo(() => {
    let missedCalls = 0;
    let missedFollowups = 0;
    let newEnquiries = 0;
    let untouched = 0;
    const now = new Date();

    for (let i = 0; i < userScopedLeads.length; i++) {
      const lead = userScopedLeads[i];
      if (isLeadMissedCall(lead)) missedCalls++;
      if (isOverdueFollowup(lead, now)) missedFollowups++;
      if (isLeadNewEnquiry(lead, now)) newEnquiries++;
      if (isLeadNoFutureActivity(lead, now)) untouched++;
    }

    return {
      crmMissedCallsCount: missedCalls,
      crmMissedFollowupsCount: missedFollowups,
      crmNewEnquiriesCount: newEnquiries,
      crmUntouchedCount: untouched,
    };
  }, [userScopedLeads]);

  // Notification Drawer & Booking Approvals State for Admin
  const [isNotificationOpen, setIsNotificationOpen] = useState(false);


  const [activityLogs, setActivityLogs] = useState<ActivityLog[]>(() => {
    try {
      const saved = localStorage.getItem('boss_crm_activity_v1');
      if (saved) return JSON.parse(saved);
    } catch (e) { }
    return INITIAL_ACTIVITY_LOGS;
  });

  useEffect(() => {
    try {
      localStorage.setItem('boss_crm_activity_v1', JSON.stringify(activityLogs));
    } catch (e) { }
  }, [activityLogs]);

  const [isAuthenticated, setIsAuthenticated] = useState<boolean>(() => {
    return localStorage.getItem('boss_crm_authenticated') === 'true';
  });

  const [impersonatorId, setImpersonatorId] = useState<string | null>(() => {
    return localStorage.getItem('boss_crm_impersonating_from') || null;
  });

  const isImpersonating = !!impersonatorId && impersonatorId !== currentUserId;

  useEffect(() => {
    if (!isAuthenticated) {
      setBookingNotifications([]);
      return;
    }
    return subscribeToBookingNotifications(setBookingNotifications);
  }, [isAuthenticated]);

  useEffect(() => {
    if (!isAuthenticated || !leads || leads.length === 0) return;
    reconcileAndSyncBookingNotificationsFromLeads(leads);
  }, [isAuthenticated, leads]);

  useEffect(() => {
    if (!isAuthenticated) return;
    return subscribeToCrmTags(() => {});
  }, [isAuthenticated]);

  useEffect(() => {
    if (!isAuthenticated) return;
    return subscribeToAcceptedBookingsLedger((ledger) => {
      setLeads(prev => {
        const { leads: rehydrated, restoredCount } = rehydrateAcceptedBookingsIntoLeads(prev, ledger);
        if (restoredCount === 0) return prev;
        const sequenced = ensureLeadDisplayIds(rehydrated);
        flushLeadsSaveNow(sequenced);
        return sequenced;
      });
    });
  }, [isAuthenticated]);

  const handleUserChange = (newUserId: string) => {
    if (newUserId === currentUserId) return;

    // Security check: Only Super Admin is authorized to switch accounts / impersonate
    const originStaff = impersonatorId ? staff.find(s => s.id === impersonatorId) : (staff.find(s => s.id === currentUserId) || staff[0]);
    const isSuperAdmin = originStaff?.role === 'Super Admin' || originStaff?.role === 'Director' || originStaff?.id === 'emp_1' || originStaff?.id === 'emp_2' || (originStaff?.name || '').toLowerCase().includes('sandeep sharma') || (originStaff?.name || '').toLowerCase().includes('hemlata sharma');

    if (!isSuperAdmin) {
      alert('Security Restriction: Impersonation is strictly restricted to Super Admin leadership.');
      return;
    }

    const targetStaff = staff.find(s => s.id === newUserId);
    const targetName = targetStaff?.name || newUserId;
    const adminName = originStaff?.name || 'Sandeep Sharma (Super Admin)';

    // Verify & log impersonation on server
    fetch('/api/auth/impersonate', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        adminId: originStaff?.id || 'emp_1',
        adminName,
        targetUserId: newUserId,
        targetUserName: targetName,
        timestamp: new Date().toISOString()
      })
    }).catch(() => {});

    if (!impersonatorId) {
      setImpersonatorId(currentUserId);
      localStorage.setItem('boss_crm_impersonating_from', currentUserId);
    } else if (newUserId === impersonatorId) {
      setImpersonatorId(null);
      localStorage.removeItem('boss_crm_impersonating_from');
    }
    setCurrentUserId(newUserId);
    localStorage.setItem('boss_crm_user_id', newUserId);
  };

  const handleSwitchBackToAdmin = () => {
    const originalId = impersonatorId || 'emp_1';
    setCurrentUserId(originalId);
    localStorage.setItem('boss_crm_user_id', originalId);
    setImpersonatorId(null);
    localStorage.removeItem('boss_crm_impersonating_from');
  };

  const handleLoginSuccess = (user: Staff) => {
    setStaff(prev => {
      const idx = prev.findIndex(s => s.id === user.id);
      const next = idx !== -1
        ? prev.map(s => s.id === user.id ? mergeStaffPreservingNewerPassword(s, user) : s)
        : [user, ...prev];
      try {
        localStorage.setItem('boss_crm_staff_v4', JSON.stringify(next));
      } catch {}
      const prevExisting = idx !== -1 ? prev[idx] : undefined;
      if (
        user.passwordHash !== prevExisting?.passwordHash ||
        user.passwordUpdatedAt !== prevExisting?.passwordUpdatedAt ||
        user.mustChangePassword !== prevExisting?.mustChangePassword
      ) {
        syncStaffToFirebase(next).catch(() => {});
      }
      return next;
    });
    setCurrentUserId(user.id);
    localStorage.setItem('boss_crm_user_id', user.id);
    setIsAuthenticated(true);
    localStorage.setItem('boss_crm_authenticated', 'true');
    setImpersonatorId(null);
    localStorage.removeItem('boss_crm_impersonating_from');
    changeView('dashboard');
  };

  const handleLogout = () => {
    setIsAuthenticated(false);
    localStorage.removeItem('boss_crm_authenticated');
    setImpersonatorId(null);
    localStorage.removeItem('boss_crm_impersonating_from');
    changeView('login');
  };

  const [currentView, setCurrentView] = useState<string>('dashboard');
  const [selectedBranchName, setSelectedBranchName] = useState<string | null>(null);
  const [appActiveLeadId, setAppActiveLeadId] = useState<string | undefined>(undefined);
  const [prevNavUrl, setPrevNavUrl] = useState<string | null>(() => getPreviousNavigationUrl());

  useEffect(() => {
    const handleNavStackChange = () => {
      setPrevNavUrl(getPreviousNavigationUrl());
    };
    window.addEventListener('growmore_nav_history_updated', handleNavStackChange);
    window.addEventListener('popstate', handleNavStackChange);
    return () => {
      window.removeEventListener('growmore_nav_history_updated', handleNavStackChange);
      window.removeEventListener('popstate', handleNavStackChange);
    };
  }, []);

  // Admin Booking Permission Request Modal State
  const [isApprovalsModalOpen, setIsApprovalsModalOpen] = useState(false);
  const [isEgressModalOpen, setIsEgressModalOpen] = useState(false);

  // ── 1-CLICK AUTHORITATIVE CLOUD SYNCHRONIZATION (CROSS-DEVICE GUARANTEE) ──
  const [isSyncingCloud, setIsSyncingCloud] = useState(false);
  const [cloudSyncToast, setCloudSyncToast] = useState<string | null>(null);

  const handleForceCloudSync = async () => {
    if (isSyncingCloud) return;
    setIsSyncingCloud(true);
    setLeadSyncError(null);
    try {
      await refreshCloudLeads();
      setCloudSyncToast('Connected to the shared cloud database.');
      setTimeout(() => setCloudSyncToast(null), 3000);
    } catch (error: any) {
      setLeadSyncError(`Cloud synchronization failed: ${error.message}`);
    } finally { setIsSyncingCloud(false); }
  };

  const [themeMode, setThemeMode] = useState<'light' | 'dark'>(() => {
    try {
      const saved = localStorage.getItem('crm_theme_mode');
      return (saved === 'light' || saved === 'dark') ? saved : 'light';
    } catch {
      return 'light';
    }
  });

  useEffect(() => {
    try {
      localStorage.setItem('crm_theme_mode', themeMode);
    } catch { }
    if (themeMode === 'dark') {
      document.documentElement.classList.add('dark');
      document.documentElement.classList.remove('light');
    } else {
      document.documentElement.classList.add('light');
      document.documentElement.classList.remove('dark');
    }
  }, [themeMode]);

  const toggleTheme = () => {
    setThemeMode(prev => (prev === 'dark' ? 'light' : 'dark'));
  };

  // Initialize Global Bug Telemetry Interception
  useEffect(() => {
    telemetry.init();
  }, []);

  // Always scroll main content container to top on view change & track route telemetry
  useEffect(() => {
    const mainEl = document.querySelector('main');
    if (mainEl) {
      mainEl.scrollTop = 0;
    }
    telemetry.recordRoute(`view:${currentView}`);
  }, [currentView]);

  const handleUpdateStaff = (updatedStaff: Staff) => {
    const branchVal = updatedStaff.location || updatedStaff.branch || 'Palghar';
    const migrated = migrateStaffMember({
      ...updatedStaff,
      location: branchVal,
      branch: branchVal
    });
    setStaff(prev => {
      const next = prev.map(s => s.id === migrated.id ? migrated : s);
      try {
        localStorage.setItem('boss_crm_staff_v4', JSON.stringify(next));
        window.dispatchEvent(new CustomEvent('growmore_staff_updated', { detail: migrated }));
        window.dispatchEvent(new Event('storage'));
      } catch (e) { }
      syncStaffToFirebase(next);
      syncBranchTargetsFromEmployeeTargets(getStoredEmployeeTargets(), next);
      return next;
    });
  };

  const handleAddStaff = (newStaffMember: Staff) => {
    const branchVal = newStaffMember.location || newStaffMember.branch || 'Palghar';
    const member = migrateStaffMember({
      ...newStaffMember,
      id: newStaffMember.id || `emp_${Date.now()}`,
      location: branchVal,
      branch: branchVal
    });
    setStaff(prev => {
      const exists = prev.some(s => s.id === member.id);
      const next = exists
        ? prev.map(s => s.id === member.id ? member : s)
        : [member, ...prev];
      try {
        localStorage.setItem('boss_crm_staff_v4', JSON.stringify(next));
        window.dispatchEvent(new CustomEvent('growmore_staff_updated', { detail: member }));
        window.dispatchEvent(new Event('storage'));
      } catch (e) { }
      syncStaffToFirebase(next);
      syncBranchTargetsFromEmployeeTargets(getStoredEmployeeTargets(), next);
      return next;
    });
  };

  const [dismissStaffModalTarget, setDismissStaffModalTarget] = useState<Staff | null>(null);
  const [dismissTransferStaffId, setDismissTransferStaffId] = useState<string>('');

  const handleDeleteStaff = (staffId: string) => {
    const target = staff.find(s => s.id === staffId);
    if (!target) return;
    setDismissStaffModalTarget(target);
    setDismissTransferStaffId('');
  };

  const confirmDismissStaffAndTransfer = () => {
    if (!dismissStaffModalTarget) return;
    const dismissed = dismissStaffModalTarget;
    const replacement = staff.find(s => s.id === dismissTransferStaffId) || null;

    // 1. Transfer all leads assigned to the dismissed staff to the selected replacement staff
    const affectedLeads: Lead[] = [];
    const nowStr = formatDate(new Date());
    setLeads(prev => {
      const next = prev.map(l => {
        const isOwned =
          l.assignedStaffId === dismissed.id ||
          l.telecallerStaffId === dismissed.id ||
          isLeadAssignedToUser(l, dismissed);
        if (!isOwned) return l;

        if (!replacement) {
          const unassignedLead: Lead = {
            ...l,
            assignedStaffId: '',
            assignedTo: 'Unassigned',
            telecallerStaffId: l.telecallerStaffId === dismissed.id ? '' : l.telecallerStaffId,
            telecallerName: l.telecallerStaffId === dismissed.id ? '' : l.telecallerName,
            changeLogs: [{
              id: `log_dismiss_${Date.now()}_${l.id}`,
              timestamp: nowStr,
              user: currentUser.name,
              role: currentUser.role,
              action: 'Staff Dismissed — Lead Unassigned',
              details: `Previous owner ${dismissed.name} was dismissed permanently by ${currentUser.name}.`
            }, ...(l.changeLogs || [])]
          };
          affectedLeads.push(unassignedLead);
          return unassignedLead;
        }

        const isRepTelecaller =
          replacement.role === 'Telecaller' ||
          (replacement.designation || '').toLowerCase().includes('telecaller') ||
          replacement.id === 'emp_9' ||
          isNeetuOrNitu(replacement.name);

        const transferredLead: Lead = {
          ...l,
          assignedStaffId: replacement.id,
          assignedTo: replacement.name,
          telecallerStaffId: isRepTelecaller ? replacement.id : (l.telecallerStaffId === dismissed.id ? replacement.id : l.telecallerStaffId),
          telecallerName: isRepTelecaller ? replacement.name : (l.telecallerStaffId === dismissed.id ? replacement.name : l.telecallerName),
          branch: replacement.location || l.branch,
          isManuallyAssigned: true,
          transferLocked: true,
          changeLogs: [{
            id: `log_dismiss_${Date.now()}_${l.id}`,
            timestamp: nowStr,
            user: currentUser.name,
            role: currentUser.role,
            action: 'Staff Dismissed — Lead Transferred',
            details: `All leads of dismissed staff ${dismissed.name} transferred to ${replacement.name} by ${currentUser.name}.`
          }, ...(l.changeLogs || [])]
        };
        affectedLeads.push(transferredLead);
        return transferredLead;
      });
      debounceSaveLeads(next);
      return next;
    });

    affectedLeads.forEach(ul => {
      syncLeadToFirebase(ul);
    });

    // 2. Permanently record dismissed staff ID & email tombstones and remove from staff list + cloud
    recordDeletedStaffTombstone(dismissed.id, dismissed.email);
    void deleteStaffFromFirebase(dismissed.id, dismissed.email);
    setStaff(prev => {
      const next = prev.filter(s => s && s.id !== dismissed.id && !isStaffDeleted(s));
      try {
        localStorage.setItem('boss_crm_staff_v4', JSON.stringify(next));
        window.dispatchEvent(new CustomEvent('growmore_staff_updated'));
        window.dispatchEvent(new Event('storage'));
      } catch {}
      syncStaffToFirebase(next);
      syncBranchTargetsFromEmployeeTargets(getStoredEmployeeTargets(), next);
      return next;
    });

    // 3. Clean up dismissed staff from routing rules
    try {
      const rules = getStoredRoutingRules();
      const updatedRules = rules.map(r => {
        const hadInList = Array.isArray(r.assignedStaffIds) && r.assignedStaffIds.includes(dismissed.id);
        const isPrimary = r.assignedStaffId === dismissed.id;
        if (!hadInList && !isPrimary) return r;

        let nextIds = (r.assignedStaffIds || (r.assignedStaffId ? [r.assignedStaffId] : [])).filter(id => id !== dismissed.id);
        let nextNames = (r.assignedStaffNames || (r.assignedStaffName ? [r.assignedStaffName] : [])).filter(n => n !== dismissed.name);
        if (replacement && !nextIds.includes(replacement.id)) {
          nextIds = [...nextIds, replacement.id];
          nextNames = [...nextNames, replacement.name];
        }
        return {
          ...r,
          assignedStaffIds: nextIds,
          assignedStaffNames: nextNames,
          assignedStaffId: nextIds[0] || '',
          assignedStaffName: nextNames.join(', ') || 'Unassigned'
        };
      });
      saveStoredRoutingRules(updatedRules);
    } catch {}

    setDismissStaffModalTarget(null);
    setDismissTransferStaffId('');
  };

  // Initialize KPM Global Error Tracker Listeners on mount
  useEffect(() => {
    kpmTracker.initGlobalListeners();
  }, []);

  // Router sync with URL query & /kpm path
  useEffect(() => {
    const handleUrlChange = () => {
      const pathname = window.location.pathname;
      const rawSearch = window.location.search || '?view=dashboard';

      if (pathname === '/kpm' || pathname.startsWith('/kpm')) {
        recordNavigation('/kpm');
        setCurrentView('kpm');
        setSelectedBranchName(null);
        return;
      }

      recordNavigation(rawSearch);

      const params = new URLSearchParams(window.location.search);
      let view = params.get('view');
      if (view && view.startsWith('view=')) {
        try {
          const inner = new URLSearchParams(view);
          if (inner.get('view')) view = inner.get('view');
        } catch {}
      }
      const branch = params.get('branch');
      const staffId = params.get('staffId');
      const leadId = params.get('leadId');

      if (leadId) {
        setAppActiveLeadId(leadId);
      } else {
        setAppActiveLeadId(undefined);
      }

      if (view === 'kpm') {
        setCurrentView('kpm');
        setSelectedBranchName(null);
        return;
      }

      if (view) {
        if (staffId && !view.includes('staffId=')) {
          setCurrentView(`${view}&staffId=${staffId}`);
        } else {
          setCurrentView(view);
        }
      } else {
        setCurrentView('dashboard');
      }
      if (branch) {
        setSelectedBranchName(branch);
      } else {
        setSelectedBranchName(null);
      }
    };

    window.addEventListener('popstate', handleUrlChange);
    handleUrlChange();
    return () => window.removeEventListener('popstate', handleUrlChange);
  }, []);

  const changeView = (view: string, extraParam?: string) => {
    if (view === 'kpm') {
      setSelectedBranchName(null);
      window.history.pushState({}, '', '/kpm');
      setCurrentView('kpm');
      window.dispatchEvent(new Event('popstate'));
      return;
    }

    if (extraParam) {
      if (
        view === 'leads' ||
        view.startsWith('leads') ||
        view === 'lead-info' ||
        view === 'bookings/admin-approvals' ||
        view === 'bookings/details' ||
        view === 'bookings-details' ||
        view === 'bookings'
      ) {
        const cleanView = view === 'lead-info' ? 'leads' : view;
        setAppActiveLeadId(extraParam);
        setCurrentView(cleanView);
        window.history.pushState({}, '', `?view=${cleanView}&leadId=${encodeURIComponent(extraParam)}`);
        window.dispatchEvent(new Event('popstate'));
        return;
      }
      setSelectedBranchName(extraParam);
      window.history.pushState({}, '', `?view=${view}&branch=${encodeURIComponent(extraParam)}`);
      window.dispatchEvent(new Event('popstate'));
    } else if (view.includes('=') || view.includes('?') || view.includes('&')) {
      setSelectedBranchName(null);
      const resolved = resolveChangeViewUrlTarget(view);
      setAppActiveLeadId(resolved.leadId);
      window.history.pushState({}, '', resolved.queryString);
      setCurrentView(resolved.actualView);
      window.dispatchEvent(new Event('popstate'));
      return;
    } else {
      setSelectedBranchName(null);
      window.history.pushState({}, '', `?view=${view}`);
      window.dispatchEvent(new Event('popstate'));
    }
    setCurrentView(view);
  };

  const getInitials = (name: string) => {
    return name.split(' ').map(n => n[0]).join('').toUpperCase().slice(0, 2);
  };

  useEffect(() => {
    // Keep staff directory (and password updates) synchronized even on the Login screen
    // so Admin password changes apply immediately across devices/sessions.
    return subscribeToFirebaseStaff(cloudStaff => {
      if (!cloudStaff.length) return;
      const activeCloudStaff = cloudStaff.filter(member => member && !isStaffDeleted(member));
      const empTargets = getStoredEmployeeTargets();
      const now = new Date();
      const curMonthKey = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
      setStaff(prev => {
        const prevById = new Map(prev.map(s => [s.id, s]));
        const hydratedCloudStaff = activeCloudStaff.map(rawMember => {
          const member = migrateStaffMember({
            ...rawMember,
            branch: rawMember.branch || rawMember.location
          });
          const mergedCreds = mergeStaffPreservingNewerPassword(prevById.get(member.id), member);
          const resolvedTarget = resolveEmployeeTarget(mergedCreds, empTargets, curMonthKey);
          return {
            ...mergedCreds,
            salesTarget: resolvedTarget.salesTarget,
            siteVisitsCount: resolvedTarget.siteVisitsTarget,
            targetLeads: resolvedTarget.bookingUnitsTarget,
          };
        });
        try {
          localStorage.setItem('boss_crm_staff_v4', JSON.stringify(hydratedCloudStaff));
          window.dispatchEvent(new CustomEvent('growmore_staff_updated'));
        } catch {}
        return hydratedCloudStaff;
      });
      if (isAuthenticated && !activeCloudStaff.some(member => member.id === currentUserId)) {
        setIsAuthenticated(false);
        localStorage.removeItem('boss_crm_authenticated');
      }
    }, error => {
      if (isAuthenticated) {
        setLeadSyncError(`Employee synchronization failed: ${error.message}`);
      }
    });
  }, [isAuthenticated, currentUserId]);

  // Cloud database is authoritative; do not resurrect stale IndexedDB cache on empty startup

  useEffect(() => {
    if (!isAuthenticated) { setLeads([]); setHasCloudSnapshot(false); return; }
    let active = true;
    let unsubscribe: (() => void) | undefined;
    let stopSettings: (() => void) | undefined;
    let stopLeadSources: (() => void) | undefined;
    let stopTasks: (() => void) | undefined;

    // Run cache preservation in background without delaying lead subscription
    preserveLegacyCrmCache().catch(() => {});

    stopSettings = subscribeCloudPipelineStages();
    stopLeadSources = subscribeCloudLeadSources();
    const stopUnqualified = subscribeCloudUnqualifiedReasons();
    const stopLostReasons = subscribeCloudLostReasons();
    const stopCustomFields = subscribeCloudCustomFields();
    stopTasks = subscribeCloudTasks();
    unsubscribe = subscribeToCloudLeads(state => {
      // Do not overwrite leads with empty array during initial connection or save a non-authoritative boot slice to IDB
      if (state.leads.length > 0 || state.status === 'synced') {
        const rehydrated = rehydrateAcceptedBookingsIntoLeads(
          state.leads,
          getStoredAcceptedBookingsLedger()
        ).leads;
        setLeads(rehydrated.length > 0 ? ensureLeadDisplayIds(rehydrated) : rehydrated);
      }
      setLeadSyncStatus(state.status);
      if (state.status === 'synced' && state.isAuthoritative !== false) {
        setHasCloudSnapshot(true);
        if (state.leads.length > 0) {
          debounceSaveLeads(state.leads);
        } else {
          saveLeadsToIdb([]).catch(() => {});
          clearAllStaleLeadsCache();
        }
      }
      setLeadSyncError(state.error || null);
    });

    return () => { active = false; unsubscribe?.(); stopSettings?.(); stopLeadSources?.(); stopUnqualified(); stopLostReasons(); stopCustomFields(); stopTasks?.(); };
  }, [isAuthenticated]);

  useEffect(() => {
    const failed = (event: Event) => { setLeads(getCloudLeads()); setLeadSyncError((event as CustomEvent).detail?.message || 'Cloud save failed. Your change was not confirmed.'); };
    window.addEventListener('crm:sync-error', failed);
    return () => window.removeEventListener('crm:sync-error', failed);
  }, []);

  // ── CONTINUOUS AUTOMATED LEAD FETCHING (Meta Facebook Ads & Webhooks) ──
  const latestLeadsRef = useRef<Lead[]>(leads);
  useEffect(() => {
    latestLeadsRef.current = leads;
  }, [leads]);

  useEffect(() => {
    if (!isAuthenticated || !hasCloudSnapshot || !hasCloudRoutingRules) return;
    // Start background auto-fetcher (checks Meta Lead Ads every 30s + on tab return)
    const stopFetcher = autoLeadFetcher.start(
      () => latestLeadsRef.current,
      (newLeads) => {
        if (!newLeads || newLeads.length === 0) return;
        setLeads(prev => {
          const batchResult = processIncomingLeadsBatch(newLeads, prev, { actorName: 'Auto-Fetch Ingestion' });
          if (batchResult.insertedCount === 0 && batchResult.reEnquiredCount === 0) return prev;
          const sequenced = ensureLeadDisplayIds(batchResult.allLeads);
          debounceSaveLeads(sequenced);
          return sequenced;
        });
      },
      30 // 30-second continuous background check
    );

    // start() schedules the initial fetch after paint; avoid a second startup sweep.

    // Run daily token health check to verify Meta System User token validity, permissions & webhook
    try {
      checkMetaTokenHealth(getMetaAccessToken(), false).catch(() => {});
    } catch (e) {}

    return () => {
      stopFetcher();
    };
  }, [isAuthenticated, hasCloudSnapshot, hasCloudRoutingRules]);

  // Continuous real-time Facebook campaign status synchronizer (polls every 60s + instant check on window focus)
  useEffect(() => {
    const stopCampaignSync = metaCampaignSyncService.start(60);
    return () => {
      stopCampaignSync();
    };
  }, []);

  // Pipeline definitions remain subscribed by the settings service; shared lead
  // statuses are not rewritten merely because another device opens the CRM.

  // Meta Lead created_time recalibration listener (triggered only upon manual admin action)
  useEffect(() => {
    const handleRecalibrated = (e: any) => {
      if (e?.detail?.updatedLeads && Array.isArray(e.detail.updatedLeads) && e.detail.updatedLeads.length > 0) {
        setLeads(e.detail.updatedLeads);
        debounceSaveLeads(e.detail.updatedLeads);
      }
    };
    window.addEventListener('growmore_leads_recalibrated', handleRecalibrated);

    return () => {
      window.removeEventListener('growmore_leads_recalibrated', handleRecalibrated);
    };
  }, []);

  // Real-time Cloud Firestore Routing Rules Sync across all devices
  useEffect(() => {
    // 1. Direct immediate fetch on mount to reflect routes instantly across devices
    fetchFirebaseRoutingRulesDirectly().then(cloudRules => {
      if (cloudRules && Array.isArray(cloudRules) && cloudRules.length > 0) {
        const cleaned = cloudRules.filter(r => r && r.id && typeof r.id === 'string');
        if (cleaned.length > 0) {
          localStorage.setItem('boss_crm_lead_routing_rules_v1', JSON.stringify(cleaned));
          window.dispatchEvent(new Event('storage'));
        }
      }
    }).catch(() => { });

    // 2. Continuous real-time subscription for instant updates
    const unsub = subscribeToFirebaseRoutingRules((cloudRules) => {
      setHasCloudRoutingRules(true);
      if (cloudRules && Array.isArray(cloudRules) && cloudRules.length > 0) {
        try {
          const cleaned = cloudRules.filter(r => r && r.id && typeof r.id === 'string');
          if (cleaned.length > 0) {
            cleaned.sort((a, b) => getRoutingRuleSortTime(b) - getRoutingRuleSortTime(a));
            localStorage.setItem('boss_crm_lead_routing_rules_v1', JSON.stringify(cleaned));
            window.dispatchEvent(new CustomEvent('growmore_routing_updated', { detail: cleaned }));

            // Shared ownership is read from cloud lead records. Assignment
            // actions and the SLA worker persist changes through the write path.
          }
        } catch (e) { }
      } else if (Array.isArray(cloudRules)) {
        localStorage.setItem('boss_crm_lead_routing_rules_v1', '[]');
        window.dispatchEvent(new Event('growmore_routing_updated'));
      }
    });
    return () => {
      if (unsub) unsub();
    };
  }, []);

  // Real-time Cloud Firestore Campaign Assignments Sync across all devices
  useEffect(() => {
    const unsub = subscribeToFirebaseCampaignAssignments((cloudAssignments) => {
      if (cloudAssignments && typeof cloudAssignments === 'object') {
        try {
          localStorage.setItem('growmore_campaign_assignments_v1', JSON.stringify(cloudAssignments));
          window.dispatchEvent(new Event('storage'));
        } catch (e) { }
      }
    });
    return () => {
      if (unsub) unsub();
    };
  }, []);

  // Automatic routing keeps the existing rules, but commits conditional patches
  // so another device's newer manual assignment/activity always wins.
  useEffect(() => {
    if (!isAuthenticated || !hasCloudSnapshot || !hasCloudRoutingRules) return;
    const runEscalationCycle = () => {
      const previous = getCloudLeads();
      if (!previous.length) return;
      const sequential = processSequentialLeadEscalations(previous);
      const result = process15MinuteUnassignedLeads(sequential.updatedLeads);
      if (sequential.hasChanges || result.assignedCount > 0) {
        const changed = result.updatedLeads.filter((lead, index) => lead !== previous[index]);
        syncAutomaticLeadUpdates(changed, previous);
      }
    };
    const initial = setTimeout(runEscalationCycle, 3000);
    const interval = setInterval(() => {
      if (!document.hidden) runEscalationCycle();
    }, getAdaptiveInterval(45000));
    return () => { clearTimeout(initial); clearInterval(interval); };
  }, [isAuthenticated, hasCloudSnapshot, hasCloudRoutingRules]);

  const handleRun15MinSlaAssignment = () => {
    const previous = getCloudLeads();
    const result = process15MinuteUnassignedLeads(previous);
    syncAutomaticLeadUpdates(result.updatedLeads.filter(lead => result.assignedLeadIds.includes(lead.id)), previous);
  };

  const handleUpdateLead = (updatedLead: Lead) => {
    const existingPreCheck = leads.find(
      l => l.id === updatedLead.id || (l as any).displayId === updatedLead.id || l.id === (updatedLead as any).displayId
    );
    const editPermissionCheck = validateBookingFormEditAccess(
      currentUser,
      'lead_update',
      existingPreCheck,
      updatedLead,
      staff
    );
    if (!editPermissionCheck.allowed) {
      console.warn('[Access Restricted] Blocked unauthorized booking edit:', editPermissionCheck.reason);
      return;
    }

    const terminalStageCheck = canAuthorizedUserChangeTerminalStage(
      currentUser,
      existingPreCheck,
      updatedLead.status,
      staff
    );
    if (!terminalStageCheck.allowed) {
      console.warn('[Access Restricted] Blocked unauthorized terminal stage change:', terminalStageCheck.reason);
      return;
    }

    // Automatically resolve missed state when a lead is moved to a new stage
    const resolvedLeadBase = resolveMissedLeadState(updatedLead, updatedLead.status);
    const isTerminalResult = isLeadBookedOrTerminalForFollowUp(resolvedLeadBase);
    const resolvedLead: Lead = isTerminalResult
      ? { ...resolvedLeadBase, ...buildTerminalLeadStageCleanupPatch(resolvedLeadBase, resolvedLeadBase.status) }
      : resolvedLeadBase;

    if (isTerminalResult) {
      stopScheduledFollowUpReminders({
        leadId: resolvedLead.id,
        displayId: (resolvedLead as any).displayId,
        phone: resolvedLead.phone,
        leadName: resolvedLead.name,
        reason: `Lead saved in terminal stage (${resolvedLead.status})`,
      });
    }

    let leadToSave: Lead = { ...resolvedLead };

    // Record writes while impersonating as performed by the Super Admin
    if (isImpersonating) {
      const originUser = staff.find(s => s.id === impersonatorId) || staff.find(s => s.id === 'emp_1');
      const adminName = originUser?.name || 'Sandeep Sharma (Super Admin)';
      const auditLog = {
        id: `log_imp_${Date.now()}`,
        timestamp: formatDate(new Date()),
        user: `${adminName} (Impersonating ${currentUser.name})`,
        role: 'Super Admin',
        action: `Lead Updated via Impersonation`,
        details: `Changes recorded by Super Admin ${adminName} while acting as ${currentUser.name}`
      };
      leadToSave.changeLogs = [auditLog, ...(leadToSave.changeLogs || [])];
    }

    // If assigned to a specific staff member, lock the assignment against automatic resets
    const isAssigned = Boolean(
      leadToSave.assignedStaffId && 
      leadToSave.assignedStaffId !== 'unassigned' && 
      leadToSave.assignedStaffId !== '' &&
      leadToSave.assignedTo &&
      leadToSave.assignedTo !== 'Unassigned'
    );
    const sanitizedLead: Lead = {
      ...leadToSave,
      updatedAt: new Date().toISOString(),
      _cleanSlateVersion: (leadToSave as any)._cleanSlateVersion || CLEAN_SLATE_VERSION,
      ...(isAssigned ? { isManuallyAssigned: true, transferLocked: true } : {})
    } as Lead;
    if (isLeadDeleted(sanitizedLead)) return;

    const existingForGuard = leads.find(
      l => l.id === sanitizedLead.id || (l as any).displayId === sanitizedLead.id || l.id === (sanitizedLead as any).displayId
    );
    const guardedLead = preserveBookingTokenAmountOnMerge(
      existingForGuard,
      preservePermanentBookingTimestamps(existingForGuard, sanitizedLead)
    );

    setLeads(prev => {
      const exists = prev.some(l => l.id === guardedLead.id || (l as any).displayId === guardedLead.id || l.id === (guardedLead as any).displayId);
      const mergeWithClearedFields = (existingLead: Lead) => {
        const merged: any = preserveBookingTokenAmountOnMerge(
          existingLead,
          preservePermanentBookingTimestamps(existingLead, { ...existingLead, ...guardedLead })
        );
        if (!('nextFollowUpDate' in guardedLead) || !guardedLead.nextFollowUpDate) {
          delete merged.nextFollowUpDate;
        }
        if (!('scheduledDate' in guardedLead) || !guardedLead.scheduledDate) {
          delete merged.scheduledDate;
        }
        if (!('followUpDate' in guardedLead) || !guardedLead.followUpDate) {
          delete merged.followUpDate;
        }
        if (!('siteVisitScheduledAt' in guardedLead) || !guardedLead.siteVisitScheduledAt) {
          delete merged.siteVisitScheduledAt;
        }
        if (!('followUpNotificationStoppedAt' in guardedLead) || !guardedLead.followUpNotificationStoppedAt) {
          delete merged.followUpNotificationStoppedAt;
        }
        if (!('siteVisitNotificationStoppedAt' in guardedLead) || !guardedLead.siteVisitNotificationStoppedAt) {
          delete merged.siteVisitNotificationStoppedAt;
        }
        return merged as Lead;
      };
      const updated = exists
        ? prev.map(l => (l.id === guardedLead.id || (l as any).displayId === guardedLead.id || l.id === (guardedLead as any).displayId) ? mergeWithClearedFields(l) : l)
        : [guardedLead, ...prev];
      const nextLeadRecord = updated.find(l => l.id === guardedLead.id) || guardedLead;
      upsertCloudLeads(nextLeadRecord);
      const isBookingApprovalTransition =
        guardedLead.bookingApprovalStatus === 'Approved' ||
        guardedLead.bookingApprovalStatus === 'Pending Approval' ||
        guardedLead.bookingApprovalStatus === 'Cancelled' ||
        guardedLead.bookingApprovalStatus === 'Rejected' ||
        Boolean(guardedLead.bookingApprovedAt) ||
        Boolean(guardedLead.bookingSubmittedAt);
      if (isBookingApprovalTransition) {
        flushLeadsSaveNow(updated);
      } else {
        debounceSaveLeads(updated);
      }
      return updated;
    });

    syncLeadToAcceptedBookingsLedger(guardedLead);
    syncLeadToFirebase(guardedLead);
    if (guardedLead.bookingApprovalStatus || isBookedLead(guardedLead) || String(guardedLead.status || '').toLowerCase() === 'booking cancelled') {
      syncBookingNotificationForLead(guardedLead);
    }
  };

  const handleBatchUpdateLeads = (updatedLeadsList: Lead[]) => {
    if (!updatedLeadsList || updatedLeadsList.length === 0) return;

    const updateMap = new Map<string, Lead>();
    const sanitizedList = updatedLeadsList
      .filter(lead => lead && !isLeadDeleted(lead))
      .map(lead => {
        const resolved = resolveMissedLeadState(lead, lead.status);
        let leadToSave: Lead = { ...resolved };

        // Canonicalize Nitu/Neetu independently on assignee and telecaller fields
        // so historical telecaller attribution on emp_9 never overrides a Sales Executive assignment.
        if (resolved.assignedStaffId === 'emp_9' || isNeetuOrNitu(resolved.assignedTo)) {
          leadToSave.assignedStaffId = 'emp_9';
          leadToSave.assignedTo = 'Nitu Rajbhar';
        }
        if (resolved.telecallerStaffId === 'emp_9' || isNeetuOrNitu(resolved.telecallerName)) {
          leadToSave.telecallerStaffId = 'emp_9';
          leadToSave.telecallerName = 'Nitu Rajbhar';
        }

        const isAssigned = Boolean(
          leadToSave.assignedStaffId && 
          leadToSave.assignedStaffId !== 'unassigned' && 
          leadToSave.assignedStaffId !== '' &&
          leadToSave.assignedTo &&
          leadToSave.assignedTo !== 'Unassigned'
        );
        const sanitized: Lead = {
          ...leadToSave,
          ...(isAssigned ? { isManuallyAssigned: true, transferLocked: true } : {})
        };
        updateMap.set(sanitized.id, sanitized);
        if ((sanitized as any).displayId) {
          updateMap.set((sanitized as any).displayId, sanitized);
        }
        return sanitized;
      });
    if (sanitizedList.length === 0) return;

    setLeads(prev => {
      const nextList = prev.map(l => {
        const found = updateMap.get(l.id) || ((l as any).displayId ? updateMap.get((l as any).displayId) : undefined);
        if (!found) return l;
        const merged: any = preserveBookingTokenAmountOnMerge(
          l,
          preservePermanentBookingTimestamps(l, { ...l, ...found })
        );
        if (!('nextFollowUpDate' in found) || !found.nextFollowUpDate) {
          delete merged.nextFollowUpDate;
        }
        if (!('siteVisitScheduledAt' in found) || !found.siteVisitScheduledAt) {
          delete merged.siteVisitScheduledAt;
        }
        return merged;
      });

      upsertCloudLeads(sanitizedList);
      flushLeadsSaveNow(nextList);
      return nextList;
    });

    // Asynchronously sync to Firebase in background without blocking the UI
    setTimeout(() => {
      syncAllLeadsToFirebase(sanitizedList).catch(console.error);
    }, 50);
  };

  const handleBulkAddLeads = (newLeads: Partial<Lead>[]) => {
    if (!newLeads || newLeads.length === 0) return;
    const sanitized = newLeads.map(l => sanitizeLeadInsertTimestamps(l));
    const activeRules = getStoredRoutingRules().filter(r => r.status === 'Active');
    const routed = sanitized.map(l => {
      const raw = l as any;
      const isManual = Boolean(
        raw.isManuallyAssigned ||
        raw.transferLocked ||
        raw.isSelfAssigned ||
        (raw.assignedStaffId && raw.assignedStaffId !== 'unassigned' && raw.assignedStaffId !== '')
      );
      if (isManual) {
        return {
          ...l,
          isManuallyAssigned: true,
          transferLocked: true
        } as Lead;
      }
      return applyAutomaticLeadRouting(l, activeRules) as Lead;
    });

    const changedLeads: Lead[] = [];
    setLeads(prev => {
      let working = [...prev];
      const newlyAdded: Lead[] = [];

      for (const incoming of routed) {
        const res = deduplicateIncomingLead(incoming, working, {
          actorName: currentUser.name || 'Bulk Upload'
        });
        if (res.action === 'DUPLICATE_LEADGEN_SKIPPED') continue;
        if (res.action === 'RE_ENQUIRY_ATTACHED') {
          const updated = res.updatedMasterLead || res.lead;
          working = working.map(l => (l.id === updated.id ? updated : l));
          changedLeads.push(updated);
        } else if (!working.some(l => l.id === incoming.id)) {
          working = [incoming, ...working];
          newlyAdded.push(incoming);
          changedLeads.push(incoming);
        }
      }

      debounceSaveLeads(working);
      return working;
    });

    if (changedLeads.length > 0) {
      syncAllLeadsToFirebase(changedLeads);
      changedLeads.forEach(l => dispatchMetaLeadCapi(l));
    }
  };

  const handleClearAllAssignedLeadsAndCampaigns = () => {
    if (!window.confirm('Are you sure you want to clear ALL lead assignments and active campaign overrides? All leads will be set to Unassigned.')) {
      return;
    }

    try {
      localStorage.removeItem('boss_crm_assigned_leads_map_v1');
      localStorage.removeItem('boss_crm_lead_overrides_v1');
      localStorage.removeItem('growmore_campaign_assignments_v1');
      localStorage.removeItem('boss_crm_lead_routing_rules_v1');
      localStorage.removeItem('growmore_custom_active_campaigns');
      localStorage.removeItem('growmore_campaign_statuses_v1');
      localStorage.removeItem('growmore_live_meta_campaigns');
      localStorage.removeItem('boss_crm_employee_targets_v1');
      localStorage.removeItem('boss_crm_employee_targets_map_v1');
    } catch (err) { }

    deleteAllRoutingRulesFromFirebase();

    setStaff(prev => prev.map(s => ({
      ...s,
      targetLeads: 0,
      completedLeads: 0,
      salesTarget: 0,
      salesAchieved: 0
    })));

    setLeads(prev => {
      const resetList = prev.map(lead => ({
        ...lead,
        assignedStaffId: 'unassigned',
        assignedTo: 'Unassigned',
        siteVisitConductedByName: '',
        siteVisitConductedBy: ''
      }));
      syncAllLeadsToFirebase(resetList);
      debounceSaveLeads(resetList);
      return resetList;
    });

    alert('🧹 All lead assignments from all employee accounts and campaign overrides have been cleared successfully!');
  };

  // Firestore SDK persistence caches the shared dataset. Keep pre-cloud browser
  // records available for recovery rather than overwriting them on load/logout.

  if (!isAuthenticated || currentView === 'login') {
    return (
      <React.Suspense fallback={<RouteLoadingFallback />}>
        <LoginPage allStaff={staff} onLoginSuccess={handleLoginSuccess} />
      </React.Suspense>
    );
  }

  return (
    <div className={`min-h-screen overflow-x-clip font-sans flex flex-col md:flex-row antialiased transition-colors duration-200 ${themeMode === 'light' ? 'bg-slate-50 text-slate-900' : 'bg-slate-950 text-slate-100'
      }`}>
      {((leadSyncStatus === 'offline' || leadSyncStatus === 'pending' || (leadSyncStatus === 'connecting' && leads.length === 0)) || leadSyncError) && (
        <div role="status" className="fixed bottom-24 md:bottom-4 left-4 right-4 md:right-auto max-w-lg z-[100] rounded-xl bg-slate-900 px-4 py-2.5 text-xs text-white shadow-lg flex items-center justify-between gap-3">
          <span className="truncate sm:whitespace-normal break-words">
            {leadSyncError || (leadSyncStatus === 'offline' ? 'Offline or reconnecting — showing cached cloud data. Changes are not confirmed until connected.' : leadSyncStatus === 'pending' ? 'Saving changes to the shared database…' : 'Connecting to the shared database…')}
          </span>
          {leadSyncError && (
            <button
              type="button"
              onClick={() => setLeadSyncError(null)}
              aria-label="Dismiss sync notice"
              className="shrink-0 rounded-md px-1.5 py-0.5 text-slate-300 hover:bg-slate-800 hover:text-white font-bold"
            >
              ×
            </button>
          )}
        </div>
      )}
      {/* Global Bottom-Left Follow-up Reminder Pop-up Toast (Scoped to Authorized Lead Owner / Branch Head) */}
      <FollowUpReminderToast leads={leads} currentUser={currentUser} allStaff={staff} />

      {/* Global Cloud Sync Status Banner */}
      {cloudSyncToast && (
        <div className="fixed top-4 left-1/2 -translate-x-1/2 z-50 bg-slate-900/95 text-white border border-[#00AFD1]/50 shadow-2xl px-4 py-2.5 rounded-xl text-xs font-bold flex items-center gap-2 backdrop-blur-md animate-in fade-in slide-in-from-top-4 duration-200">
          <Database className="w-4 h-4 text-[#00AFD1] animate-pulse" />
          <span>{cloudSyncToast}</span>
        </div>
      )}

      {/* Sell.Do Inspired Animated Sidebar (Hidden on /kpm developer route) */}
      {currentView !== 'kpm' && (
        <Sidebar
          currentView={currentView}
          onViewChange={changeView}
          currentUser={currentUser}
          allStaff={staff}
          onUserChange={handleUserChange}
          isSidebarOpen={isSidebarOpen}
          setIsSidebarOpen={setIsSidebarOpen}
          isCollapsed={isSidebarCollapsed}
          onToggleCollapse={() => setIsSidebarCollapsed(v => !v)}
          themeMode={themeMode}
          onToggleTheme={toggleTheme}
          isImpersonating={isImpersonating}
          onSwitchBackToAdmin={handleSwitchBackToAdmin}
          leads={userScopedLeads}
          overdueFollowupsCount={crmMissedFollowupsCount}
        />
      )}

      {/* Main Content Area */}
      <div className={`flex-1 flex flex-col min-w-0 min-h-screen transition-all duration-300 ${currentView === 'kpm' ? 'ml-0' : (isSidebarCollapsed ? 'md:ml-[70px]' : 'md:ml-[310px]')}`}>

        {/* Impersonation Top Banner */}
        {isImpersonating && (
          (() => {
            const originUser = staff.find(s => s.id === impersonatorId) || staff.find(s => s.id === 'emp_1');
            const isOriginAdmin = !originUser || originUser.id === 'emp_1' || originUser.role === 'Super Admin';
            const originName = originUser?.name || 'Admin';
            const originLabel = isOriginAdmin ? 'ADMIN IMPERSONATION MODE' : `${(originUser?.location || 'BRANCH').toUpperCase()} HEAD SWITCH MODE`;

            return (
              <div className="bg-gradient-to-r from-violet-950 via-indigo-950 to-purple-950 text-white px-3 sm:px-4 py-2 flex items-center justify-between gap-2 text-xs border-b border-indigo-400/40 shadow-lg shrink-0 z-50 animate-in slide-in-from-top duration-200 sticky top-0">
                <div className="flex items-center gap-2 font-semibold truncate">
                  <span className="w-2.5 h-2.5 rounded-full bg-amber-400 animate-pulse shadow-[0_0_8px_#f59e0b] shrink-0" />
                  <span className="hidden sm:inline-block bg-amber-400/20 text-amber-300 px-2 py-0.5 rounded-md font-mono text-[10px] font-black border border-amber-400/30 uppercase tracking-wider shrink-0">
                    SUPER ADMIN IMPERSONATION
                  </span>
                  <span className="text-slate-200 truncate text-[11px] sm:text-xs">
                    Viewing as <strong className="text-white font-bold">{currentUser.name}</strong> ({currentUser.designation || currentUser.role}) — Writes attributed to Admin ({originName})
                  </span>
                </div>
                <button
                  type="button"
                  onClick={handleSwitchBackToAdmin}
                  className="px-3 sm:px-4 py-1.5 bg-rose-600 hover:bg-rose-500 text-white font-black text-[11px] sm:text-xs rounded-xl transition-all shadow-md hover:shadow-rose-500/30 flex items-center gap-1.5 cursor-pointer active:scale-95 border border-rose-400 shrink-0"
                  title={`Exit impersonation and return to ${originName}`}
                >
                  <ShieldCheck className="w-3.5 h-3.5 text-white" />
                  <span>Exit Impersonation</span>
                </button>
              </div>
            );
          })()
        )}

        {/* Top Header */}
        <header className="h-14 px-3 sm:px-4 flex items-center justify-between gap-2 sticky top-0 z-30 transition-all duration-200 glass-header text-slate-900 dark:text-slate-100 max-w-full">
          <div className="flex items-center gap-2 shrink-0">
            <button
              onClick={() => setIsSidebarOpen(true)}
              className="md:hidden p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 cursor-pointer"
              title="Open Navigation Menu"
            >
              <Menu className="w-5 h-5 text-slate-700 dark:text-slate-200" />
            </button>

            {/* Universal Global Back Button */}
            <button
              type="button"
              onClick={() => goBackInCRM()}
              className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl border border-slate-300 dark:border-white/10 bg-white/70 hover:bg-white/95 dark:bg-slate-800/60 dark:hover:bg-slate-800 backdrop-blur-md text-slate-700 dark:text-slate-200 font-bold text-xs shadow-xs transition-all active:scale-95 cursor-pointer group shrink-0"
              title="Go back to last page"
            >
              <ArrowLeft className="w-4 h-4 text-[#00AFD1] transition-transform group-hover:-translate-x-0.5 shrink-0" />
              <span className="hidden sm:inline">Back</span>
            </button>

            <div className="flex items-center gap-2 shrink-0">
              <img src="/gm-logo.png" alt="Growmore Logo" className="w-8 h-8 object-contain rounded-lg bg-white/90 p-0.5 border border-white/60 shadow-xs" />
            </div>
          </div>

          {/* Global Search Bar (Ctrl+K / ⌘K) */}
          <div className="min-w-0 flex-1 max-w-[200px] lg:max-w-[260px] xl:max-w-xs 2xl:max-w-md mx-1 sm:mx-2 hidden md:block">
            <button
              type="button"
              onClick={() => setIsGlobalSearchOpen(true)}
              className={`w-full flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-xl border text-xs transition-all cursor-pointer shadow-2xs group min-w-0 ${
                themeMode === 'dark'
                  ? 'bg-slate-900/60 backdrop-blur-md hover:bg-slate-800/80 border-slate-700/60 text-slate-300 hover:text-slate-100'
                  : 'bg-white/65 backdrop-blur-md hover:bg-white/95 border-slate-200/80 text-slate-600 hover:text-slate-900 shadow-xs'
              }`}
              title="Global search leads across all dates or jump to menus (Ctrl+K / ⌘K)"
            >
              <span className="flex items-center gap-2 truncate min-w-0">
                <Search className="w-3.5 h-3.5 text-[#00AFD1] group-hover:scale-110 transition-transform shrink-0" />
                <span className="truncate font-medium">Search leads, ID, or menus...</span>
              </span>
              <span className="hidden sm:flex items-center gap-0.5 shrink-0 text-[10px] font-mono px-1.5 py-0.5 rounded-lg bg-slate-200/80 dark:bg-slate-800 text-slate-600 dark:text-slate-400 border border-slate-300/80 dark:border-slate-700 font-bold group-hover:border-[#00AFD1]/50 transition-colors">
                <span className="text-[11px]">⌘</span>K
              </span>
            </button>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            {/* Mobile Global Search Button */}
            <button
              type="button"
              onClick={() => setIsGlobalSearchOpen(true)}
              className="md:hidden p-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:text-[#00AFD1] transition-colors cursor-pointer"
              title="Search leads & menus (Ctrl+K)"
            >
              <Search className="w-4 h-4 text-[#00AFD1]" />
            </button>
            {/* Theme Toggle Button */}
            <button
              type="button"
              onClick={toggleTheme}
              className={`flex items-center gap-1.5 p-2 2xl:px-2.5 2xl:py-1.5 rounded-xl border transition-all text-xs font-bold cursor-pointer shrink-0 ${themeMode === 'dark'
                  ? 'bg-slate-800/60 border-slate-700/60 text-slate-200 hover:bg-slate-800'
                  : 'bg-slate-100 border-slate-300 text-slate-700 hover:bg-slate-200'
                }`}
              title={`Switch to ${themeMode === 'dark' ? 'Light' : 'Dark'} Mode`}
            >
              {themeMode === 'dark' ? (
                <>
                  <Sun className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                  <span className="hidden 2xl:inline">Light Mode</span>
                </>
              ) : (
                <>
                  <Moon className="w-3.5 h-3.5 text-[#00AFD1] shrink-0" />
                  <span className="hidden 2xl:inline">Dark Mode</span>
                </>
              )}
            </button>

            {/* Notification Bell Dropdown (Live Booking Approvals & Allocated Tasks) */}
            <div className="relative">
              <button
                type="button"
                onClick={() => setIsNotificationOpen(prev => !prev)}
                className={`relative p-2 rounded-xl border transition-all cursor-pointer ${totalNotificationAlertsCount > 0
                    ? 'bg-rose-50 dark:bg-rose-950/40 border-rose-200 dark:border-rose-800/60 text-rose-600 dark:text-rose-400 hover:bg-rose-100'
                    : themeMode === 'dark'
                      ? 'bg-slate-800/60 border-slate-700/60 text-slate-300 hover:bg-slate-800'
                      : 'bg-slate-100 border-slate-300 text-slate-600 hover:bg-slate-200'
                  }`}
                title={isSandeepAdmin ? "Notifications, Tasks & Booking Approvals" : "Notifications, Tasks & Alerts"}
              >
                <Bell className="w-4 h-4" />
                {totalNotificationAlertsCount > 0 && (
                  <span className="absolute -top-1 -right-1 flex h-4 min-w-[16px] px-1 items-center justify-center rounded-full bg-rose-600 text-[9px] font-black text-white shadow-sm animate-pulse">
                    {totalNotificationAlertsCount}
                  </span>
                )}
              </button>

              {/* Notification Popover Dropdown */}
              {isNotificationOpen && (
                <>
                  <div
                    className="fixed inset-0 z-40"
                    onClick={() => setIsNotificationOpen(false)}
                  />
                  <div className="absolute right-0 mt-2 w-80 sm:w-96 max-w-[calc(100vw-20px)] rounded-2xl glass-modal z-50 overflow-hidden font-sans animate-in fade-in slide-in-from-top-2 duration-150">
                    <div className="p-3.5 bg-slate-900/90 backdrop-blur-md text-white flex items-center justify-between border-b border-white/10">
                      <div className="flex items-center gap-2">
                        <Bell className="w-4 h-4 text-amber-400" />
                        <span className="text-xs font-black uppercase tracking-wider">
                          {isSandeepAdmin ? 'Approvals, Tasks & Alerts' : 'Tasks & Notifications'}
                        </span>
                      </div>
                      <div className="flex items-center gap-1.5">
                        {activeBookingNotifications.some(n => !n.read) && (
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              markBookingNotificationReadRemote('all');
                            }}
                            className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-white/15 hover:bg-white/25 text-white transition-colors cursor-pointer"
                          >
                            Mark Read
                          </button>
                        )}
                        {totalNotificationAlertsCount > 0 ? (
                          <span className="px-2 py-0.5 rounded-full text-[10px] font-black bg-rose-500 text-white">
                            {totalNotificationAlertsCount} Pending
                          </span>
                        ) : (
                          <span className="px-2 py-0.5 rounded-full text-[10px] font-black bg-emerald-500 text-white">
                            0 Pending
                          </span>
                        )}
                      </div>
                    </div>

                    <div className="max-h-80 overflow-y-auto p-2 space-y-2 divide-y divide-slate-100 dark:divide-slate-800">
                      {pendingBookingApprovals.length === 0 && handledBookingNotifications.length === 0 && assignedOpenTasks.length === 0 ? (
                        <div className="p-6 text-center text-slate-400">
                          <CheckCircle2 className="w-8 h-8 text-emerald-500 mx-auto mb-2 opacity-80" />
                          <p className="text-xs font-bold text-slate-700 dark:text-slate-200">All caught up!</p>
                          <p className="text-[11px] text-slate-400 mt-0.5">
                            {isSandeepAdmin
                              ? 'No pending booking approvals or allocated tasks right now.'
                              : 'No pending tasks or alerts assigned to you right now.'}
                          </p>
                        </div>
                      ) : (
                        <>
                        {assignedOpenTasks.map(task => (
                          <div
                            key={`task_notif_${task.id}`}
                            onClick={() => {
                              setIsNotificationOpen(false);
                              changeView('tasks/my');
                            }}
                            className="pt-2 first:pt-0 p-2.5 rounded-xl hover:bg-purple-50/70 dark:hover:bg-slate-800/60 transition-colors space-y-1 cursor-pointer"
                          >
                            <div className="flex items-center justify-between gap-2">
                              <span className="text-[9px] font-black uppercase tracking-wider text-purple-700 dark:text-purple-300 bg-purple-100 dark:bg-purple-950/60 px-1.5 py-0.5 rounded">
                                📌 Allocated Task ({task.status})
                              </span>
                              <span className="text-[10px] font-bold text-slate-500">{task.priority} Priority</span>
                            </div>
                            <h4 className="text-xs font-bold text-slate-900 dark:text-white">{task.title}</h4>
                            <p className="text-[10.5px] text-slate-500 dark:text-slate-400">
                              Lead: <strong className="text-slate-700 dark:text-slate-200">{task.leadName}</strong> &bull; Due: {task.dueOn}
                            </p>
                            {task.assignedBy && (
                              <p className="text-[10px] text-slate-400">Assigned by: <strong>{task.assignedBy}</strong></p>
                            )}
                          </div>
                        ))}
                        {pendingBookingApprovals.map(lead => {
                          const linkedNotif = activeBookingNotifications.find(n => n.leadId === lead.id);
                          const isUnread = linkedNotif ? !linkedNotif.read : true;
                          return (
                          <div key={lead.id} className={`pt-2 first:pt-0 p-2.5 rounded-xl hover:bg-slate-50 dark:hover:bg-slate-800/50 transition-colors space-y-2 ${isUnread ? 'bg-amber-50/40 dark:bg-amber-950/20' : ''}`}>
                            <div className="flex items-start justify-between gap-2">
                              <div className="w-full">
                                <div className="flex items-center justify-between gap-2">
                                  <span className="text-[9px] font-black uppercase tracking-wider text-rose-600 dark:text-rose-400 bg-rose-50 dark:bg-rose-950/60 px-1.5 py-0.5 rounded">
                                    🚨 Pending Admin Approval
                                  </span>
                                  {isUnread && (
                                    <span className="inline-flex items-center gap-1 text-[9px] font-bold text-rose-600">
                                      <span className="w-1.5 h-1.5 rounded-full bg-rose-500" /> Unread
                                    </span>
                                  )}
                                </div>
                                <h4 className="text-xs font-bold text-slate-900 dark:text-white mt-1">
                                  {lead.bookingCustomerName || lead.name}
                                </h4>
                                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                                  {lead.bookingProjectName || lead.projectInterested || 'Growmore Property'} &bull; <strong className="text-slate-800 dark:text-slate-200">{formatINR(resolveOfficialAgreementValue(lead) || lead.bookingValue || lead.budget || 4500000)}</strong>
                                </p>
                                <p className="text-[10px] text-slate-400 mt-0.5">
                                  Requested by: <strong>{lead.bookingApprovalRequestedBy || lead.assignedTo || 'Executive'}</strong>
                                  {resolveBookingSubmittedAt(lead) && (
                                    <span className="ml-1.5 font-mono text-slate-500 dark:text-slate-400">
                                      • Submitted: {formatDate(resolveBookingSubmittedAt(lead))}
                                    </span>
                                  )}
                                </p>
                              </div>
                            </div>

                            <div className="flex items-center gap-1.5 justify-end pt-1">
                              {isUnread && linkedNotif && (
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    markBookingNotificationReadRemote([linkedNotif.id]);
                                  }}
                                  className="px-2 py-1 rounded-lg bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 text-slate-600 dark:text-slate-300 font-bold text-[10px] cursor-pointer transition-colors"
                                >
                                  Mark Read
                                </button>
                              )}
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  const approvalNowIso = new Date().toISOString();
                                  const approvalPatch = buildBookingApprovalMetadata({
                                    existingLead: lead,
                                    approvedBy: currentUser?.name || 'Sandeep Sharma',
                                    nowIso: approvalNowIso,
                                  });
                                  handleUpdateLead({
                                    ...lead,
                                    status: 'Booked',
                                    stage: 'Booked' as any,
                                    ...approvalPatch,
                                    changeLogs: [{
                                      id: `log_approved_${Date.now()}`,
                                      timestamp: formatDate(approvalNowIso),
                                      user: currentUser?.name || 'Sandeep Sharma',
                                      role: currentUser?.role || 'Super Admin',
                                      action: 'Booking Approved & Confirmed by Admin',
                                      details: `Booking approved by ${currentUser?.name || 'Sandeep Sharma'} at ${formatDate(approvalNowIso)}.`,
                                    }, ...(lead.changeLogs || [])],
                                  });
                                  if (linkedNotif) {
                                    markBookingNotificationReadRemote([linkedNotif.id]);
                                  }
                                  if (pendingBookingApprovals.length <= 1 && handledBookingNotifications.length === 0) {
                                    setIsNotificationOpen(false);
                                  }
                                }}
                                className="px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-[11px] flex items-center gap-1 cursor-pointer transition-colors shadow-2xs"
                              >
                                <CheckCircle2 className="w-3 h-3" /> Approve
                              </button>
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  if (linkedNotif) {
                                    markBookingNotificationReadRemote([linkedNotif.id]);
                                  }
                                  setIsNotificationOpen(false);
                                  if (canAccessView(currentUser, 'bookings/admin-approvals').allowed || isOwnerAdmin) {
                                    changeView('bookings/admin-approvals', lead.id);
                                  } else {
                                    changeView('bookings/details', lead.id);
                                  }
                                }}
                                className="px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 text-slate-700 dark:text-slate-200 font-bold text-[11px] cursor-pointer transition-colors"
                              >
                                Review Details &rarr;
                              </button>
                            </div>
                          </div>
                          );
                        })}
                        {handledBookingNotifications.length > 0 && (
                          <div className="pt-2 space-y-1.5">
                            <div className="flex items-center justify-between px-1">
                              <span className="text-[10px] font-black uppercase tracking-wider text-slate-400">
                                Processed Booking Alerts ({handledBookingNotifications.length})
                              </span>
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  dismissBookingNotificationRemote('handled');
                                }}
                                className="text-[10px] font-bold text-slate-500 hover:text-rose-600 cursor-pointer"
                              >
                                Dismiss All
                              </button>
                            </div>
                            {handledBookingNotifications.slice(0, 8).map(notif => (
                              <div key={notif.id} className="p-2.5 rounded-xl bg-slate-50/80 dark:bg-slate-800/40 space-y-1.5">
                                <div className="flex items-center justify-between gap-2">
                                  <span
                                    className={`text-[9px] font-black uppercase tracking-wider px-1.5 py-0.5 rounded ${
                                      notif.status === 'Approved'
                                        ? 'text-emerald-700 bg-emerald-50 dark:bg-emerald-950/60 dark:text-emerald-300'
                                        : notif.status === 'Cancelled'
                                        ? 'text-amber-700 bg-amber-50 dark:bg-amber-950/60 dark:text-amber-300'
                                        : 'text-rose-700 bg-rose-50 dark:bg-rose-950/60 dark:text-rose-300'
                                    }`}
                                  >
                                    {notif.status === 'Approved' ? '✅ Booking Approved' : notif.status === 'Cancelled' ? '🚫 Booking Cancelled' : '❌ Booking Rejected'}
                                  </span>
                                  <button
                                    type="button"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      dismissBookingNotificationRemote([notif.id]);
                                    }}
                                    className="text-[10px] font-bold text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 cursor-pointer"
                                  >
                                    Dismiss
                                  </button>
                                </div>
                                <div className="flex items-center justify-between gap-2">
                                  <div className="min-w-0">
                                    <p className="text-xs font-bold text-slate-800 dark:text-slate-100 truncate">{notif.customerName}</p>
                                    <p className="text-[10.5px] text-slate-500 dark:text-slate-400 truncate">
                                      {notif.projectName} &bull; {notif.agreementValue}
                                    </p>
                                  </div>
                                  <button
                                    type="button"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      markBookingNotificationReadRemote([notif.id]);
                                      setIsNotificationOpen(false);
                                      changeView('bookings/admin-approvals', notif.leadId);
                                    }}
                                    className="px-2 py-1 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 font-bold text-[10px] shrink-0 cursor-pointer"
                                  >
                                    View
                                  </button>
                                </div>
                              </div>
                            ))}
                          </div>
                        )}
                        </>
                      )}
                    </div>

                    {isSandeepAdmin && pendingBookingApprovals.length > 0 && (
                      <div className="p-2.5 bg-slate-50 dark:bg-slate-800/80 border-t border-slate-100 dark:border-slate-800 text-center">
                        <button
                          type="button"
                          onClick={() => {
                            setIsNotificationOpen(false);
                            changeView('bookings/admin-approvals');
                          }}
                          className="text-xs font-bold text-[#00AFD1] hover:underline cursor-pointer flex items-center justify-center gap-1 w-full"
                        >
                          <ShieldCheck className="w-3.5 h-3.5" /> Go to Full Admin Approvals Queue &rarr;
                        </button>
                      </div>
                    )}
                  </div>
                </>
              )}
            </div>

            {/* 1-Click Authoritative Cloud Sync Trigger */}
            <button
              type="button"
              onClick={handleForceCloudSync}
              disabled={isSyncingCloud}
              className={`p-2 2xl:px-2.5 2xl:py-1.5 rounded-xl border flex items-center gap-1.5 text-xs font-semibold transition-all cursor-pointer shrink-0 ${
                themeMode === 'dark'
                  ? 'bg-slate-800/60 border-slate-700/60 text-slate-300 hover:text-cyan-400 hover:border-cyan-500/40 hover:bg-slate-800'
                  : 'bg-slate-100 border-slate-300 text-slate-600 hover:text-cyan-700 hover:border-cyan-400 hover:bg-cyan-50'
              }`}
              title="Force Sync with Authoritative Cloud Database & Purge Device Cache"
            >
              <RefreshCw className={`w-3.5 h-3.5 text-[#00AFD1] shrink-0 ${isSyncingCloud ? 'animate-spin' : ''}`} />
              <span className="hidden 2xl:inline text-xs font-semibold">
                {isSyncingCloud ? 'Syncing...' : 'Sync Cloud'}
              </span>
            </button>

            {/* Quick Report Bug Trigger (Hidden) */}

            {/* Profile & Help Dropdown Menu */}
            <div className="relative shrink-0">
              <button
                type="button"
                onClick={() => setIsProfileMenuOpen(prev => !prev)}
                className={`flex items-center gap-1.5 sm:gap-2 p-1 pr-2 sm:pr-2.5 rounded-xl border transition-all cursor-pointer ${
                  isProfileMenuOpen
                    ? themeMode === 'dark' ? 'bg-slate-800 border-slate-600' : 'bg-slate-200 border-slate-300'
                    : themeMode === 'dark' ? 'bg-slate-800/60 border-slate-700/60 hover:bg-slate-800' : 'bg-slate-100 border-slate-200 hover:bg-slate-200/80'
                }`}
                title="Profile & Help Menu"
              >
                <div className="relative shrink-0">
                  <img
                    src={currentUser.avatar}
                    alt={currentUser.name}
                    className="w-7 h-7 rounded-lg object-cover border border-slate-300 dark:border-slate-700 shrink-0"
                  />
                  <span className="absolute -bottom-0.5 -right-0.5 w-2 h-2 rounded-full bg-emerald-500 sidebar-status-dot border border-slate-900" />
                </div>
                <div className="hidden sm:flex flex-col text-left leading-tight min-w-0 max-w-[90px] md:max-w-[120px] xl:max-w-[150px]">
                  <span className={`text-xs font-bold truncate ${themeMode === 'light' ? 'text-slate-800' : 'text-slate-200'}`} title={currentUser.name}>
                    {currentUser.name}
                  </span>
                  <span className="text-[10px] text-slate-400 truncate" title={currentUser.role}>
                    {currentUser.role}
                  </span>
                </div>
                <ChevronDown className={`w-3 h-3 text-slate-400 transition-transform shrink-0 ${isProfileMenuOpen ? 'rotate-180' : ''}`} />
              </button>

              {/* Profile & Help Popover Dropdown */}
              {isProfileMenuOpen && (
                <>
                  <div
                    className="fixed inset-0 z-40"
                    onClick={() => setIsProfileMenuOpen(false)}
                  />
                  <div className="absolute right-0 mt-2 w-72 max-w-[calc(100vw-20px)] rounded-2xl glass-modal z-50 overflow-hidden font-sans animate-in fade-in slide-in-from-top-2 duration-150">
                    {/* User Identity Header */}
                    <div className="p-3.5 bg-slate-950/90 backdrop-blur-md text-white flex items-center gap-3 border-b border-white/10">
                      <img
                        src={currentUser.avatar}
                        alt={currentUser.name}
                        className="w-10 h-10 rounded-xl object-cover border border-slate-700"
                      />
                      <div className="min-w-0 flex-1">
                        <h4 className="text-xs font-bold text-white truncate">{currentUser.name}</h4>
                        <p className="text-[11px] text-slate-400 truncate">{currentUser.email || `${currentUser.id}@growmore.com`}</p>
                        <div className="flex items-center gap-1.5 mt-1">
                          <span className="text-[9px] font-black uppercase px-1.5 py-0.5 rounded bg-indigo-500/20 text-indigo-300 border border-indigo-500/30">
                            {currentUser.role}
                          </span>
                          <span className="text-[9px] text-emerald-400 flex items-center gap-1">
                            <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 inline-block" /> Online
                          </span>
                        </div>
                      </div>
                    </div>

                    {/* Menu Actions */}
                    <div className="p-2 space-y-1">
                      {/* Change Avatar */}
                      <button
                        type="button"
                        onClick={() => {
                          setIsProfileMenuOpen(false);
                          setIsTopBarUploadOpen(true);
                        }}
                        className="w-full flex items-center gap-2.5 px-3 py-2 text-xs font-medium text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-xl transition-colors cursor-pointer text-left"
                      >
                        <Upload className="w-3.5 h-3.5 text-slate-400" />
                        <span>Change Profile Picture</span>
                      </button>

                      {/* SYNC CLOUD DATA — Force Purge & Reload Authoritative State */}
                      <button
                        type="button"
                        onClick={() => {
                          setIsProfileMenuOpen(false);
                          handleForceCloudSync();
                        }}
                        disabled={isSyncingCloud}
                        className="w-full flex items-center gap-2.5 px-3 py-2 text-xs font-bold text-cyan-600 dark:text-cyan-400 hover:bg-cyan-50 dark:hover:bg-cyan-950/40 rounded-xl transition-colors cursor-pointer text-left group"
                      >
                        <div className="p-1.5 rounded-lg bg-cyan-500/10 text-[#00AFD1] group-hover:scale-110 transition-transform">
                          <RefreshCw className={`w-3.5 h-3.5 ${isSyncingCloud ? 'animate-spin' : ''}`} />
                        </div>
                        <div className="flex-1 min-w-0">
                          <div className="flex items-center justify-between">
                            <span>Sync Cloud Data</span>
                            <span className="text-[9px] font-mono px-1 py-0.2 rounded bg-cyan-500/15 text-cyan-500 font-bold">1-Click</span>
                          </div>
                          <p className="text-[10px] text-slate-400 font-normal">Purge cache & load authoritative data</p>
                        </div>
                      </button>

                      <div className="h-px bg-slate-100 dark:bg-slate-800 my-1" />


                      {/* Developer / KPM Bug Dashboard */}
                      {(currentUser.role === 'Super Admin' || currentUser.role === 'Director' || isSandeepAdmin) && (
                        <button
                          type="button"
                          onClick={() => {
                            setIsProfileMenuOpen(false);
                            changeView('kpm');
                          }}
                          className="w-full flex items-center gap-2.5 px-3 py-2 text-xs font-medium text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-xl transition-colors cursor-pointer text-left"
                        >
                          <ShieldCheck className="w-3.5 h-3.5 text-indigo-500" />
                          <div className="flex-1 min-w-0">
                            <span>KPM Bug Dashboard</span>
                            <p className="text-[10px] text-slate-400">View logged bugs & telemetry</p>
                          </div>
                        </button>
                      )}

                      {/* Toggle Side Edge Tab */}
                      <button
                        type="button"
                        onClick={() => {
                          const newHidden = !isEdgeTabHiddenPreference;
                          setIsEdgeTabHiddenPreference(newHidden);
                          window.dispatchEvent(new CustomEvent('toggle_edge_bug_tab', { detail: { hidden: newHidden } }));
                        }}
                        className="w-full flex items-center justify-between px-3 py-2 text-xs font-medium text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-xl transition-colors cursor-pointer text-left"
                        title="Toggle the docked side edge bug tab"
                      >
                        <span className="flex items-center gap-2">
                          <SlidersHorizontal className="w-3.5 h-3.5 text-slate-400" />
                          <span>Side Edge Bug Tab</span>
                        </span>
                        <span className={`text-[10px] font-bold px-1.5 py-0.5 rounded ${
                          !isEdgeTabHiddenPreference 
                            ? 'bg-emerald-500/10 text-emerald-500' 
                            : 'bg-slate-500/10 text-slate-500'
                        }`}>
                          {!isEdgeTabHiddenPreference ? 'Docked' : 'Hidden'}
                        </span>
                      </button>

                      <div className="h-px bg-slate-100 dark:bg-slate-800 my-1" />

                      {/* Log Out */}
                      <button
                        type="button"
                        onClick={() => {
                          setIsProfileMenuOpen(false);
                          handleLogout();
                        }}
                        className="w-full flex items-center gap-2.5 px-3 py-2 text-xs font-bold text-rose-500 hover:bg-rose-500/10 rounded-xl transition-colors cursor-pointer text-left"
                      >
                        <LogOut className="w-3.5 h-3.5" />
                        <span>Log Out</span>
                      </button>
                    </div>
                  </div>
                </>
              )}
            </div>

            <button
              type="button"
              onClick={handleLogout}
              className="px-2.5 py-1 rounded-lg bg-rose-500/10 hover:bg-rose-500/20 text-rose-500 border border-rose-500/30 text-xs font-bold transition-all cursor-pointer shrink-0 hidden sm:inline-flex"
              title="Log Out of CRM"
            >
              Log Out
            </button>
          </div>
        </header>

        {/* Dynamic Route Content Stage */}
        <main className="flex-1 p-3.5 sm:p-6 overflow-x-clip min-w-0">
          <div key={currentView} className="animate-in fade-in duration-100">
              <React.Suspense fallback={<RouteLoadingFallback />}>
                <KpmErrorBoundary fallbackModuleName={currentView}>
                {/* ── DASHBOARD PAGES ── */}
                {(currentView === 'dashboard' || currentView === 'dashboard/accounts') && (
                  currentUser?.role === 'Accountant' ? (
                    <AccountsDashboardPage
                      currentUser={currentUser}
                      leads={leads}
                      allStaff={staff}
                      onViewChange={changeView}
                      onUpdateLead={handleUpdateLead}
                    />
                  ) : (
                    <DashboardPage
                      currentUser={currentUser}
                      leads={leads}
                      allStaff={staff}
                      leadSyncStatus={leadSyncStatus}
                      hasCloudSnapshot={hasCloudSnapshot}
                      onViewChange={changeView}
                      onUpdateLead={handleUpdateLead}
                      onUpdateStaff={handleUpdateStaff}
                    />
                  )
                )}
                {currentView === 'dashboard/custom' && <CustomDashboardsPage />}
                {currentView === 'dashboard/lead-to-booking' && <LeadToBookingSummaryPage currentUser={currentUser} leads={leads} allStaff={staff} onViewChange={changeView} />}

                {/* ── LEADS PAGES ── */}
                {(currentView === 'leads' || currentView === 'leads/all' || currentView === 'leads/my' || currentView === 'leads/my-leads' || currentView === 'leads/branch-staff' || currentView === 'leads/lost' || currentView === 'leads/unqualified' || currentView.startsWith('leads/stage-') || currentView === 'prospect' || currentView === 'opportunity' || currentView === 'booking' || currentView === 'closed' || currentView === 'lost' || currentView === 'unassigned') && (
                  <LeadsView
                    leads={leads}
                    initialActiveLeadId={appActiveLeadId}
                    onClearInitialActiveLead={() => setAppActiveLeadId(undefined)}
                    onAddLead={(newLeadData) => {
                      const sanitized = sanitizeLeadInsertTimestamps(newLeadData);
                      const dedupeResult = deduplicateIncomingLead(sanitized as Lead, leads, {
                        actorName: currentUser.name || 'CRM Staff'
                      });

                      if (dedupeResult.action === 'DUPLICATE_LEADGEN_SKIPPED') {
                        return;
                      }

                      if (dedupeResult.action === 'RE_ENQUIRY_ATTACHED') {
                        const updated = dedupeResult.updatedMasterLead || dedupeResult.lead;
                        setLeads(prev => {
                          const next = prev.map(l => l.id === updated.id ? updated : l);
                          debounceSaveLeads(next);
                          return next;
                        });
                        syncLeadToFirebase(updated);
                        return;
                      }

                      const raw = sanitized as any;
                      const maxSeq = (leads || []).reduce((max, l) => {
                        const s = (l.seqNumber && l.seqNumber > 0 && l.seqNumber < 100000) ? l.seqNumber : 0;
                        const d = (l.displayId && /^\d{1,5}$/.test(String(l.displayId).trim())) ? parseInt(String(l.displayId).trim(), 10) : 0;
                        return Math.max(max, s, d);
                      }, 0);
                      const seqNum = typeof raw.seqNumber === 'number' && raw.seqNumber > 0 && raw.seqNumber <= maxSeq + 50 ? raw.seqNumber : (Math.max(maxSeq, (leads || []).length) + 1);
                      const seqStr = String(seqNum);
                      const isManual = Boolean(
                        raw.isManuallyAssigned ||
                        raw.transferLocked ||
                        raw.isSelfAssigned ||
                        (raw.assignedStaffId && raw.assignedStaffId !== 'unassigned' && raw.assignedStaffId !== '')
                      );
                      const isTestMarker =
                        Boolean(raw.isTestLead) ||
                        String(sanitized.email || '').trim().toLowerCase() === 'crmtest@example.com' ||
                        String(sanitized.name || '').trim().toLowerCase().includes('crm test lead');
                      let created: Lead = {
                        ...sanitized,
                        id: raw.id && !/^fb_\d{6,}/.test(raw.id) && !/^L-\d{6,}/.test(raw.id) ? raw.id : seqStr,
                        displayId: seqStr,
                        displayIdCompact: seqStr,
                        seqNumber: seqNum,
                        seqStr: seqStr,
                        source: (sanitized.source || (sanitized as any).leadSource || 'Walk-in').trim(),
                        leadSource: (sanitized.source || (sanitized as any).leadSource || 'Walk-in').trim(),
                        createdDate: raw.createdDate || new Date().toISOString().split('T')[0],
                        ...(isTestMarker ? { isTestLead: true } : {}),
                        isManuallyAssigned: isManual ? true : raw.isManuallyAssigned,
                        transferLocked: isManual ? true : raw.transferLocked,
                        isSelfAssigned: raw.isSelfAssigned
                      };
                      if (!isManual) {
                        created = applyAutomaticLeadRouting(created) as Lead;
                      }
                      setLeads(prev => {
                        const updated = [created, ...prev];
                        upsertCloudLeads(created);
                        debounceSaveLeads(updated);
                        return updated;
                      });
                      syncLeadToFirebase(created);
                      dispatchMetaLeadCapi(created);
                    }}
                    onAddBulkLeads={handleBulkAddLeads}
                    onUpdateLead={handleUpdateLead}
                    onDeleteLead={(leadId) => {
                      const targetLead = leads.find(l => l.id === leadId || (l as any).displayId === leadId);
                      const aliases = targetLead
                        ? [targetLead.id, (targetLead as any).displayId].filter((v): v is string => Boolean(v))
                        : [leadId];
                      removeCloudLead(aliases);
                      setLeads(prev => {
                        const updated = prev.filter(
                          l => l.id !== leadId && (l as any).displayId !== leadId && !isLeadDeleted(l)
                        );
                        flushLeadsSaveNow(updated);
                        return updated;
                      });
                      void deleteLeadFromFirebase(targetLead?.id || leadId, aliases);
                    }}
                    allStaff={staff}
                    currentUser={currentUser}
                    onClearAssignedLeadsAndCampaigns={handleClearAllAssignedLeadsAndCampaigns}
                  />
                )}
                {currentView === 'leads/duplicate' && (
                  <DuplicateLeadsPage
                    currentUser={currentUser}
                    allStaff={staff}
                    leads={leads}
                    onUpdateLeads={(updatedLeads) => {
                      setLeads(updatedLeads);
                      debounceSaveLeads(updatedLeads);
                    }}
                  />
                )}
                {currentView === 'leads/merge' && (
                  <LeadMergePage
                    currentUser={currentUser}
                    allStaff={staff}
                    leads={leads}
                    onUpdateLeads={(updatedLeads) => {
                      setLeads(updatedLeads);
                      debounceSaveLeads(updatedLeads);
                    }}
                  />
                )}
                {currentView === 'leads/new' && (
                  <NewLeadPage
                    onAddLead={(newLead) => {
                      const sanitized = sanitizeLeadInsertTimestamps(newLead);
                      const dedupeResult = deduplicateIncomingLead(sanitized, leads, {
                        actorName: currentUser.name || 'CRM Staff'
                      });

                      if (dedupeResult.action === 'DUPLICATE_LEADGEN_SKIPPED') {
                        alert('A lead with this Meta Leadgen ID already exists in the system.');
                        return;
                      }

                      if (dedupeResult.action === 'RE_ENQUIRY_ATTACHED') {
                        // Phone exists: attach enquiry as activity on existing lead, flag re-enquired, do NOT create new row
                        const updated = dedupeResult.updatedMasterLead || dedupeResult.lead;
                        setLeads(prev => {
                          const next = prev.map(l => l.id === updated.id ? updated : l);
                          debounceSaveLeads(next);
                          return next;
                        });
                        syncLeadToFirebase(updated);
                        alert(`⚡ Contact number already exists! Added new enquiry as activity on Lead #${updated.displayId || updated.id} (${updated.name}) and flagged as Re-Enquired.`);
                        return;
                      }

                      const sanitizedLead = dedupeResult.sanitizedLead || dedupeResult.lead;
                      const raw = sanitizedLead as any;
                      const isManual = Boolean(
                        raw.isManuallyAssigned ||
                        raw.transferLocked ||
                        raw.isSelfAssigned ||
                        (raw.assignedStaffId && raw.assignedStaffId !== 'unassigned' && raw.assignedStaffId !== '')
                      );
                      const finalLead: Lead = isManual ? {
                        ...sanitizedLead,
                        isManuallyAssigned: true,
                        transferLocked: true,
                        isSelfAssigned: raw.isSelfAssigned
                      } : (applyAutomaticLeadRouting(sanitizedLead) as Lead);
                      const sanitizedEmail = String((finalLead as any).email || '').trim().toLowerCase();
                      const isTestMarker = sanitizedEmail === 'crmtest@example.com' || String(finalLead.name || '').toLowerCase().includes('crm test lead');
                      const leadToPersist: Lead = isTestMarker ? ({ ...finalLead, isTestLead: true } as Lead) : finalLead;
                      setLeads(prev => {
                        const updated = [leadToPersist, ...prev];
                        upsertCloudLeads(leadToPersist);
                        debounceSaveLeads(updated);
                        return updated;
                      });
                      syncLeadToFirebase(leadToPersist);
                      dispatchMetaLeadCapi(leadToPersist);
                    }}
                    currentUser={currentUser}
                    allStaff={staff}
                  />
                )}
                {(currentView === 'leads/import' || currentView === 'leads/bulk') && (
                  (currentUser.role === 'Super Admin' || currentUser.role === 'Director' || currentUser.role === 'Sales Manager' || currentUser.id === 'emp_1' || currentUser.name.toLowerCase().includes('sandeep sharma') || currentUser.name.toLowerCase().includes('pooja') || currentUser.name.toLowerCase().includes('shubham') || currentUser.name.toLowerCase().includes('nandani') || currentUser.name.toLowerCase().includes('arvind')) ? (
                    <ImportLeadsPage
                      leads={leads}
                      allStaff={staff}
                      currentUser={currentUser}
                      onAddLead={(newLead) => {
                        const sanitized = sanitizeLeadInsertTimestamps(newLead);
                        const dedupeResult = deduplicateIncomingLead(sanitized as Lead, leads, {
                          actorName: currentUser.name || 'Import Manager'
                        });

                        if (dedupeResult.action === 'DUPLICATE_LEADGEN_SKIPPED') {
                          return;
                        }

                        if (dedupeResult.action === 'RE_ENQUIRY_ATTACHED') {
                          const updated = dedupeResult.updatedMasterLead || dedupeResult.lead;
                          setLeads(prev => {
                            const next = prev.map(l => l.id === updated.id ? updated : l);
                            debounceSaveLeads(next);
                            return next;
                          });
                          syncLeadToFirebase(updated);
                          return;
                        }

                        const sanitizedLead = dedupeResult.sanitizedLead || dedupeResult.lead;
                        const raw = sanitizedLead as any;
                        const isManual = Boolean(
                          raw.isManuallyAssigned ||
                          raw.transferLocked ||
                          raw.isSelfAssigned ||
                          (raw.assignedStaffId && raw.assignedStaffId !== 'unassigned' && raw.assignedStaffId !== '')
                        );
                        const leadObj = sanitizedLead as Lead;
                        const finalLead: Lead = isManual ? {
                          ...leadObj,
                          isManuallyAssigned: true,
                          transferLocked: true,
                          isSelfAssigned: raw.isSelfAssigned
                        } : (applyAutomaticLeadRouting(leadObj) as Lead);
                        setLeads(prev => [finalLead, ...prev]);
                        syncLeadToFirebase(finalLead);
                        dispatchMetaLeadCapi(finalLead);
                      }}
                    />
                  ) : (
                    <div className="p-12 text-center bg-white rounded-3xl border border-slate-200 shadow-xs space-y-3 font-sans">
                      <div className="w-14 h-14 rounded-2xl bg-amber-100 text-amber-600 flex items-center justify-center font-bold text-2xl mx-auto">🔒</div>
                      <h3 className="text-base font-black text-slate-900">Access Restricted to Admin & Branch Heads</h3>
                      <p className="text-xs text-slate-500 max-w-md mx-auto font-medium">
                        The Import Leads section is strictly reserved for Admin Sandeep Sharma and Regional Branch Heads. Please contact your Branch Head or Admin to import bulk lead files.
                      </p>
                    </div>
                  )
                )}
                {(currentView === 'leads/assignment' || currentView === 'leads/transfer') && (
                  <LeadAssignmentPage
                    currentUser={currentUser}
                    leads={leads}
                    allStaff={staff}
                    currentView={currentView}
                    onUpdateLead={handleUpdateLead}
                    onBatchUpdateLeads={handleBatchUpdateLeads}
                  />
                )}
                {(currentView === 'superadmin/active-campaigns' || currentView === 'active-campaigns' || currentView === 'marketing/active-campaigns' || currentView === 'campaigns') && (
                  <SuperAdminActiveCampaignsPage leads={leads} currentUser={currentUser} onUpdateLead={handleUpdateLead} allStaff={staff} />
                )}
                {currentView === 'leads/quick-find' && <SmartListLeadsPage type="quick-find" title="Quick Find Search" description="Global search results across all lead fields" badgeText="Search" currentUser={currentUser} leads={leads} onUpdateLead={handleUpdateLead} onBatchUpdateLeads={handleBatchUpdateLeads} onOpenLead={(leadId) => changeView('leads', leadId)} />}
                {currentView === 'leads/pending-tasks' && <OpenTasksPage />}
                {currentView === 'leads/new-enquiries' && <SmartListLeadsPage type="new-enquiries" title="New Enquiries (24h)" description="Enquiries received in the last 24 hours" badgeText={`${crmNewEnquiriesCount} New`} badgeVariant="rose" currentUser={currentUser} leads={leads} onUpdateLead={handleUpdateLead} onBatchUpdateLeads={handleBatchUpdateLeads} onOpenLead={(leadId) => changeView('leads', leadId)} />}
                {currentView === 'leads/missed-calls' && <SmartListLeadsPage type="missed-calls" title="Missed Call Enquiries" description="Leads with unresolved missed calls requiring callback" badgeText={`${crmMissedCallsCount} Missed`} badgeVariant="rose" currentUser={currentUser} leads={leads} onUpdateLead={handleUpdateLead} onBatchUpdateLeads={handleBatchUpdateLeads} onOpenLead={(leadId) => changeView('leads', leadId)} />}
                {(currentView === 'leads/untouched' || currentView === 'leads/no-future-activity' || currentView === 'leads/no-feature-activity') && <SmartListLeadsPage type="untouched" title="No Feature Activity (24h Inactive)" description="Leads where someone has not changed the state for more than 24 hours" badgeText={`${crmUntouchedCount} Untouched`} badgeVariant="amber" currentUser={currentUser} leads={leads} onUpdateLead={handleUpdateLead} onBatchUpdateLeads={handleBatchUpdateLeads} onOpenLead={(leadId) => changeView('leads', leadId)} />}
                {currentView === 'leads/missed-followups' && <SmartListLeadsPage type="missed-followups" title="Missed Followups" description="Overdue follow-up reminders requiring immediate callback" badgeText={`${crmMissedFollowupsCount} Overdue`} badgeVariant="rose" currentUser={currentUser} leads={leads} onUpdateLead={handleUpdateLead} onBatchUpdateLeads={handleBatchUpdateLeads} onOpenLead={(leadId) => changeView('leads', leadId)} />}
                {currentView === 'leads/hot' && <SmartListLeadsPage type="hot" title="Hot Leads (VIP)" description="High purchase intent leads with Gemini AI score > 80" badgeText="VIP 80+" badgeVariant="rose" currentUser={currentUser} leads={leads} onUpdateLead={handleUpdateLead} onBatchUpdateLeads={handleBatchUpdateLeads} onOpenLead={(leadId) => changeView('leads', leadId)} />}
                {currentView === 'leads/warm' && <SmartListLeadsPage type="warm" title="Warm Nurturing Leads" description="Active leads in site visit stage" badgeText="Warm" badgeVariant="amber" currentUser={currentUser} leads={leads} onUpdateLead={handleUpdateLead} onBatchUpdateLeads={handleBatchUpdateLeads} onOpenLead={(leadId) => changeView('leads', leadId)} />}
                {currentView === 'leads/won' && <SmartListLeadsPage type="won" title="Won Leads (Closed Deals)" description="Successfully closed deal bookings" badgeText="$$$" badgeVariant="emerald" currentUser={currentUser} leads={leads} onUpdateLead={handleUpdateLead} onBatchUpdateLeads={handleBatchUpdateLeads} onOpenLead={(leadId) => changeView('leads', leadId)} />}
                {currentView === 'leads/whatsapp-contacted' && <SmartListLeadsPage type="whatsapp-contacted" title="WhatsApp Contacted Leads" description="Leads actively contacted via WhatsApp conversations and broadcast templates" badgeText="WhatsApp" badgeVariant="emerald" currentUser={currentUser} leads={leads} onUpdateLead={handleUpdateLead} onBatchUpdateLeads={handleBatchUpdateLeads} onOpenLead={(leadId) => changeView('leads', leadId)} />}

                {/* ── CONVERSATIONS PAGES ── */}
                {currentView === 'conversations/calls' && <CallsPage currentUser={currentUser} leads={leads} />}
                {currentView === 'conversations/emails' && <EmailsPage />}
                {(currentView === 'conversations/site-visits' || currentView === 'site-visits' || currentView.startsWith('conversations/site-visits')) && <SiteVisitsPage currentUser={currentUser} leads={leads} onUpdateLead={handleUpdateLead} />}
                {(currentView === 'conversations/followups' || currentView === 'followups' || currentView.startsWith('conversations/followups')) && (
                  canAccessModule(currentUser, 'Leads') ? (
                    <FollowupsPage currentUser={currentUser} leads={leads} onUpdateLead={handleUpdateLead} onOpenLead={(leadId) => changeView('leads', leadId)} />
                  ) : (
                    <div className="p-12 text-center bg-white rounded-3xl border border-slate-200 shadow-xs space-y-3 font-sans">
                      <div className="w-14 h-14 rounded-2xl bg-rose-100 text-rose-600 flex items-center justify-center font-bold text-2xl mx-auto">🔒</div>
                      <h3 className="text-base font-black text-slate-900">Follow-ups Access Restricted</h3>
                      <p className="text-xs text-slate-500 max-w-md mx-auto font-medium">
                        {canAccessView(currentUser, 'conversations/followups').reason}
                      </p>
                    </div>
                  )
                )}
                {currentView === 'conversations/whatsapps' && <WhatsappsPage currentUser={currentUser} leads={leads} />}
                {currentView === 'inbox' && <InboxView />}

                {/* ── TASKS PAGES ── */}
                {currentView === 'tasks' && <AllTasksPage />}
                {currentView === 'tasks/my' && <MyAssignedTasksPage />}
                {currentView === 'tasks/branch-head' && <BranchHeadTasksPage />}
                {currentView === 'tasks/members' && <MemberTasksPage />}
                {currentView === 'tasks/new' && <NewTaskPage />}
                {currentView === 'tasks/open' && <OpenTasksPage />}
                {currentView === 'tasks/completed' && <CompletedTasksPage />}
                {currentView === 'tasks/archived' && <ArchivedTasksPage />}

                {/* ── BOOKINGS & POST-SALES PAGES ── */}
                {currentView === 'bookings/admin-approvals' && (
                  (canAccessView(currentUser, 'bookings/admin-approvals').allowed || isOwnerAdmin) ? (
                    <AdminBookingsPage
                      leads={leads}
                      onUpdateLead={handleUpdateLead}
                      currentUser={currentUser}
                      initialReviewLeadId={appActiveLeadId}
                      onClearInitialReviewLeadId={() => {
                        setAppActiveLeadId(undefined);
                        if (typeof window !== 'undefined') {
                          const params = new URLSearchParams(window.location.search);
                          if (params.has('leadId')) {
                            params.delete('leadId');
                            const nextSearch = params.toString();
                            window.history.replaceState({}, '', nextSearch ? `?${nextSearch}` : '?view=bookings/admin-approvals');
                          }
                        }
                      }}
                    />
                  ) : (
                    <div className="p-12 text-center bg-white rounded-3xl border border-slate-200 shadow-xs space-y-3 font-sans">
                      <div className="w-14 h-14 rounded-2xl bg-rose-100 text-rose-600 flex items-center justify-center font-bold text-2xl mx-auto">🔒</div>
                      <h3 className="text-base font-black text-slate-900">Access Restricted to Admin & Director</h3>
                      <p className="text-xs text-slate-500 max-w-md mx-auto font-medium">
                        The Admin Booking Approvals view is restricted to Admin Sandeep Sharma and Director. Please log in with an authorized account to review and approve bookings.
                      </p>
                    </div>
                  )
                )}
                {currentView === 'bookings' && (
                  canAccessView(currentUser, 'bookings').allowed ? (
                    <BookingsPage currentUser={currentUser} leads={leads} onUpdateLead={handleUpdateLead} />
                  ) : (
                    <div className="p-12 text-center bg-white rounded-3xl border border-slate-200 shadow-xs space-y-3 font-sans">
                      <div className="w-14 h-14 rounded-2xl bg-rose-100 text-rose-600 flex items-center justify-center font-bold text-2xl mx-auto">🔒</div>
                      <h3 className="text-base font-black text-slate-900">Bookings Access Restricted</h3>
                      <p className="text-xs text-slate-500 max-w-md mx-auto font-medium">
                        {canAccessView(currentUser, 'bookings').reason}
                      </p>
                    </div>
                  )
                )}
                {(currentView === 'bookings/details' || currentView === 'bookings-details') && (
                  canAccessView(currentUser, 'bookings/details').allowed ? (
                    <BookingDetailsView
                      leads={leads}
                      allStaff={staff}
                      currentUser={currentUser}
                      onUpdateLead={handleUpdateLead}
                      initialSelectedLeadId={appActiveLeadId}
                      onClearInitialSelectedLeadId={() => {
                        setAppActiveLeadId(undefined);
                        if (typeof window !== 'undefined') {
                          const params = new URLSearchParams(window.location.search);
                          if (params.has('leadId')) {
                            params.delete('leadId');
                            const nextSearch = params.toString();
                            window.history.replaceState({}, '', nextSearch ? `?${nextSearch}` : '?view=bookings/details');
                          }
                        }
                      }}
                    />
                  ) : (
                    <div className="p-12 text-center bg-white rounded-3xl border border-slate-200 shadow-xs space-y-3 font-sans">
                      <div className="w-14 h-14 rounded-2xl bg-rose-100 text-rose-600 flex items-center justify-center font-bold text-2xl mx-auto">🔒</div>
                      <h3 className="text-base font-black text-slate-900">Booking Details Access Restricted</h3>
                      <p className="text-xs text-slate-500 max-w-md mx-auto font-medium">
                        {canAccessView(currentUser, 'bookings/details').reason}
                      </p>
                    </div>
                  )
                )}
                {currentView === 'bookings/customers' && <CustomersPage currentUser={currentUser} />}
                {currentView === 'post-sales' && <PostSalesView />}

                {/* ── REPORTS PAGES (Enforced by Central Permission Matrix) ── */}
                {(() => {
                  const isRevenueRoute = currentView === 'reports/revenue' || currentView === 'reports/revenue-report' || currentView === 'reports/collections';
                  if (isRevenueRoute) {
                    const revAccess = canAccessRevenueReports(currentUser);
                    if (!revAccess.allowed) {
                      return (
                        <div className="p-8 bg-white rounded-3xl border border-slate-200 text-center space-y-3 max-w-lg mx-auto my-12 shadow-sm font-sans">
                          <div className="w-12 h-12 rounded-2xl bg-amber-50 text-amber-600 flex items-center justify-center mx-auto border border-amber-200">
                            <Shield className="w-6 h-6" />
                          </div>
                          <h3 className="text-base font-bold text-slate-900">Revenue & Collections Access Restricted</h3>
                          <p className="text-xs text-slate-500">
                            {revAccess.reason || 'Reports > Revenue & Collections access is restricted. Only Super Admin, Director, and Branch Heads (own branch only) are authorized.'}
                          </p>
                          <button onClick={() => changeView('dashboard')} className="px-4 py-2 bg-slate-900 text-white rounded-xl text-xs font-bold cursor-pointer hover:bg-slate-800 transition-colors">
                            Return to Dashboard
                          </button>
                        </div>
                      );
                    }
                    return <RevenueReportPage currentUser={currentUser} />;
                  }

                  if (currentView.startsWith('reports')) {
                    const hasReportAccess = canAccessModule(currentUser, 'Reports');
                    if (!hasReportAccess) {
                      return (
                        <div className="p-8 bg-white rounded-3xl border border-slate-200 text-center space-y-3 max-w-lg mx-auto my-12 shadow-sm font-sans">
                          <div className="w-12 h-12 rounded-2xl bg-amber-50 text-amber-600 flex items-center justify-center mx-auto border border-amber-200">
                            <Shield className="w-6 h-6" />
                          </div>
                          <h3 className="text-base font-bold text-slate-900">Reports Access Restricted</h3>
                          <p className="text-xs text-slate-500">The Reports module is restricted for your user profile under the central enterprise permission matrix.</p>
                          <button onClick={() => changeView('dashboard')} className="px-4 py-2 bg-slate-900 text-white rounded-xl text-xs font-bold cursor-pointer hover:bg-slate-800 transition-colors">
                            Return to Dashboard
                          </button>
                        </div>
                      );
                    }
                  }
                  return null;
                })()}
                {canAccessModule(currentUser, 'Reports') && !(currentView === 'reports/revenue' || currentView === 'reports/revenue-report' || currentView === 'reports/collections') && (
                  <>
                    {(currentView === 'reports' || currentView === 'reports/custom') && <LeadStageAnalysisReportPage currentUser={currentUser} leads={leads} />}
                    {currentView === 'reports/builder' && <ReportBuilderPage currentUser={currentUser} leads={leads} allStaff={staff} />}
                    {(currentView === 'reports/stage-analysis' || currentView === 'reports/stage-prospect' || currentView === 'reports/stage-qualified' || currentView === 'reports/stage-opportunity' || currentView === 'reports/stage-booking') && <LeadStageAnalysisReportPage currentUser={currentUser} leads={leads} />}
                    {currentView === 'reports/unqualified' && <LeadUnqualifiedReportPage currentUser={currentUser} leads={leads} />}
                    {currentView === 'reports/lost-reasons' && <LeadLostReasonsReportPage currentUser={currentUser} leads={leads} />}
                    {currentView === 'reports/sales-performance' && <SalesPerformanceReportPage currentUser={currentUser} />}
                    {currentView === 'reports/executive-summary' && <ExecutiveSummaryReportPage currentUser={currentUser} />}
                    {currentView === 'reports/employee' && <EmployeeReportsPage currentUser={currentUser} />}
                    {currentView === 'reports/calls' && <CallActivityReportPage currentUser={currentUser} />}
                    {currentView === 'reports/followups' && <FollowupReportPage currentUser={currentUser} />}
                    {currentView === 'reports/site-visits' && <SiteVisitReportPage currentUser={currentUser} leads={leads} />}
                    {(currentView === 'reports/sitevisits_by_campaign' || currentView === 'reports/site-visits-campaign') && <SiteVisitByCampaignReportPage leads={leads} currentUser={currentUser} />}
                    {currentView === 'reports/inventory-status' && <InventoryStatusReportPage currentUser={currentUser} />}
                    {(currentView === 'reports/booking' || currentView === 'reports/booking-report' || currentView === 'reports/bookings') && <BookingReportPage currentUser={currentUser} leads={leads} />}
                  </>
                )}

                {/* ── PRODUCTS & SERVICES PAGES ── */}
                {currentView === 'projects' && <ProjectsPage currentUser={currentUser} />}
                {currentView === 'projects/unit-approval' && <ProjectUnitApprovalPage />}
                {currentView === 'projects/credit-notes' && <CreditNoteApprovalPage />}
                {currentView === 'projects/price-revision' && <PriceRevisionPage />}

                {/* ── AUTOMATION PAGES ── */}
                {currentView === 'automation/workflows' && <WorkflowsPage />}
                {currentView === 'automation/facebook-ads' && (
                  <FacebookAdsPage
                    leads={leads}
                    onAddLead={(newLead) => { const lead = sanitizeLeadInsertTimestamps(newLead); syncLeadToFirebase(lead); }}
                    allStaff={staff}
                  />
                )}
                {(currentView === 'automation/facebook-backfill' || currentView === 'marketing/backfill') && (
                  <MetaLeadBackfillAdminPage />
                )}
                {currentView === 'automation/scoring-rules' && <LeadScoringRulesPage />}
                {currentView === 'automation/auto-assignment' && <AutoAssignmentPage />}
                {currentView === 'automation/whatsapp-broadcasts' && <WhatsAppBroadcastsPage />}
                {currentView === 'automation' && <AutomationView />}

                {/* ── ASSETS & DOCUMENTS PAGES ── */}
                {currentView === 'assets' && <AllAssetsPage />}
                {currentView === 'assets/brochures' && <BrochuresPage />}
                {currentView === 'assets/floor-plans' && <FloorPlansPage />}
                {currentView === 'assets/price-lists' && <PriceListsPage />}
                {currentView === 'assets/gallery' && <ProjectGalleryPage />}

                {/* ── SETTINGS & STAFF PAGES ── */}
                {(currentView.startsWith('staff-profile') || currentView.startsWith('employee') || currentView === 'staff/profile') && (
                  <EmployeeProfilePage
                    allStaff={staff}
                    leads={leads}
                    currentUser={currentUser}
                    onViewChange={changeView}
                    onUpdateStaff={handleUpdateStaff}
                  />
                )}
                {(currentView === 'branches' || currentView.startsWith('branches/')) && (
                  <BranchesView
                    branches={branches}
                    allStaff={staff}
                    leads={leads}
                    onAddBranch={(newB) => setBranches(prev => [{ ...newB, id: `br_${Date.now()}` }, ...prev])}
                    onUpdateBranch={(upB) => setBranches(prev => prev.map(b => b.id === upB.id ? upB : b))}
                    onDeleteBranch={(delId) => setBranches(prev => prev.filter(b => b.id !== delId))}
                    onUpdateStaff={handleUpdateStaff}
                    currentUser={currentUser}
                    currentView={currentView}
                    onViewChange={changeView}
                    onUserChange={handleUserChange}
                  />
                )}
                {(currentView === 'staff' || currentView === 'settings/users') && (
                  (() => {
                    const viewCheck = canAccessView(currentUser, 'settings/users');
                    if (!viewCheck.allowed) {
                      return (
                        <div className="p-8 bg-white dark:bg-slate-900 rounded-3xl border border-rose-200 dark:border-rose-900/50 text-center space-y-3 max-w-lg mx-auto my-12 shadow-sm font-sans">
                          <div className="w-12 h-12 rounded-2xl bg-rose-50 dark:bg-rose-950 text-rose-600 rounded-2xl flex items-center justify-center mx-auto border border-rose-100 dark:border-rose-900">
                            <Lock className="w-6 h-6" />
                          </div>
                          <span className="inline-block px-3 py-1 bg-rose-100 dark:bg-rose-900/60 text-rose-700 dark:text-rose-300 text-xs font-bold rounded-full uppercase tracking-wider">
                            403 Forbidden
                          </span>
                          <h3 className="text-base font-bold text-slate-900 dark:text-white">Access Restricted</h3>
                          <p className="text-xs text-slate-500 dark:text-slate-400">
                            {viewCheck.reason || 'Users & Staff management (/settings/users) is restricted for your profile under the central enterprise permission matrix.'}
                          </p>
                          <button onClick={() => changeView('dashboard')} className="px-4 py-2 bg-slate-900 text-white rounded-xl text-xs font-bold cursor-pointer hover:bg-slate-800 transition-colors">
                            Return to Dashboard
                          </button>
                        </div>
                      );
                    }
                    return (
                      <StaffView
                        allStaff={staff}
                        onAddStaff={handleAddStaff}
                        onUpdateStaff={handleUpdateStaff}
                        onDeleteStaff={handleDeleteStaff}
                        currentUser={currentUser}
                        leads={leads}
                        onViewChange={changeView}
                      />
                    );
                  })()
                )}
                {(currentView === 'settings/employee-targets' || currentView === 'employee-targets') && (
                  <EmployeeTargetsPage
                    allStaff={staff}
                    leads={leads}
                    currentUser={currentUser}
                    onViewChange={changeView}
                    onUpdateStaff={handleUpdateStaff}
                  />
                )}
                {(currentView === 'settings' || (currentView.startsWith('settings/') && currentView !== 'settings/employee-targets' && currentView !== 'settings/users')) && (
                  currentUser.role === 'Super Admin' || currentUser.id === 'emp_1' || currentUser.name.toLowerCase().includes('sandeep sharma') ? (
                    <SettingsView
                      currentView={currentView}
                      onViewChange={changeView}
                      leads={leads}
                      allStaff={staff}
                      onAddStaff={handleAddStaff}
                      onUpdateStaff={handleUpdateStaff}
                      onDeleteStaff={handleDeleteStaff}
                      onUpdateLeads={(updatedLeads) => {
                        setLeads(updatedLeads);
                        flushLeadsSaveNow(updatedLeads);
                      }}
                    />
                  ) : (
                    <div className="p-12 text-center bg-white rounded-2xl border border-slate-200 space-y-4 max-w-lg mx-auto mt-10 shadow-sm">
                      <div className="w-14 h-14 bg-rose-50 text-rose-600 rounded-2xl flex items-center justify-center mx-auto border border-rose-100">
                        <Lock className="w-7 h-7" />
                      </div>
                      <div>
                        <h3 className="text-lg font-bold text-slate-800">Access Restricted</h3>
                        <p className="text-xs text-slate-500 mt-1 leading-relaxed">
                          Settings & System Management is strictly restricted to Super Admin <strong>Sandeep Sharma</strong> (MD & CEO).
                        </p>
                      </div>
                      <button
                        onClick={() => changeView('dashboard')}
                        className="px-5 py-2.5 bg-[#00AFD1] text-white text-xs font-bold rounded-xl hover:bg-[#0098b8] cursor-pointer shadow-sm transition-all"
                      >
                        Return to Dashboard
                      </button>
                    </div>
                  )
                )}

                {/* ── KPM DEVELOPER DASHBOARD ROUTE (/kpm) ── */}
                {currentView === 'kpm' && (
                  currentUser.role === 'Super Admin' ||
                    currentUser.id === 'emp_1' ||
                    currentUser.name.toLowerCase().includes('sandeep') ||
                    currentUser.role?.toLowerCase().includes('dev') ||
                    currentUser.role?.toLowerCase().includes('admin') ? (
                    <KpmDashboardPage
                      currentUser={currentUser}
                      onNavigateToView={changeView}
                    />
                  ) : (
                    <div className="p-12 text-center bg-white dark:bg-slate-900 rounded-2xl border border-rose-200 dark:border-rose-900/50 space-y-4 max-w-lg mx-auto mt-10 shadow-sm">
                      <div className="w-14 h-14 bg-rose-50 dark:bg-rose-950 text-rose-600 rounded-2xl flex items-center justify-center mx-auto border border-rose-100 dark:border-rose-900">
                        <Lock className="w-7 h-7" />
                      </div>
                      <div>
                        <h3 className="text-lg font-bold text-slate-800 dark:text-white">Developer Access Restricted</h3>
                        <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 leading-relaxed">
                          The <strong>/kpm</strong> Developer Dashboard is strictly restricted to system developers and Super Admin <strong>Sandeep Sharma</strong>.
                        </p>
                      </div>
                      <button
                        onClick={() => changeView('dashboard')}
                        className="px-5 py-2.5 bg-indigo-600 text-white text-xs font-bold rounded-xl hover:bg-indigo-700 cursor-pointer shadow-sm transition-all"
                      >
                        Return to CRM Dashboard
                      </button>
                    </div>
                  )
                )}

                {/* ── BUG TRACKING & TELEMETRY DASHBOARD (/admin/bugs) ── */}
                {(currentView === 'admin/bugs' || currentView === 'bugs') && (
                  (() => {
                    const viewCheck = canAccessView(currentUser, 'admin/bugs');
                    if (!viewCheck.allowed) {
                      return (
                        <div className="p-8 bg-white dark:bg-slate-900 rounded-3xl border border-rose-200 dark:border-rose-900/50 text-center space-y-3 max-w-lg mx-auto my-12 shadow-sm font-sans">
                          <div className="w-12 h-12 rounded-2xl bg-rose-50 dark:bg-rose-950 text-rose-600 rounded-2xl flex items-center justify-center mx-auto border border-rose-100 dark:border-rose-900">
                            <Lock className="w-6 h-6" />
                          </div>
                          <span className="inline-block px-3 py-1 bg-rose-100 dark:bg-rose-900/60 text-rose-700 dark:text-rose-300 text-xs font-bold rounded-full uppercase tracking-wider">
                            403 Forbidden
                          </span>
                          <h3 className="text-base font-bold text-slate-900 dark:text-white">Access Restricted</h3>
                          <p className="text-xs text-slate-500 dark:text-slate-400">
                            {viewCheck.reason || 'Bug Reports & Telemetry dashboard (/admin/bugs) is restricted for your profile under the central enterprise permission matrix.'}
                          </p>
                          <button onClick={() => changeView('dashboard')} className="px-4 py-2 bg-slate-900 text-white rounded-xl text-xs font-bold cursor-pointer hover:bg-slate-800 transition-colors">
                            Return to Dashboard
                          </button>
                        </div>
                      );
                    }
                    return (
                      <BugDashboardPage
                        currentUser={currentUser}
                        onBackToDashboard={() => changeView('dashboard')}
                      />
                    );
                  })()
                )}

              </KpmErrorBoundary>
            </React.Suspense>
          </div>
        </main>

        {/* ── Native Mobile App Bottom Navigation Bar & Floating Action Button ── */}
        {currentUser && currentView !== 'login' && (
          <MobileBottomNavBar
            currentView={currentView}
            onNavigate={(v) => changeView(v)}
            onOpenMenu={() => setIsSidebarOpen(true)}
            onQuickAddLead={() => {
              changeView('leads');
              setTimeout(() => {
                window.dispatchEvent(new CustomEvent('crm:open-new-lead'));
              }, 120);
            }}
            pendingApprovalsCount={pendingBookingApprovals.length}
            newLeadsCount={crmNewEnquiriesCount}
            overdueFollowupsCount={crmMissedFollowupsCount}
          />
        )}
      </div>
      <React.Suspense fallback={null}>
        <WhatsAppSelectionModal />
        <ProfilePictureUploadModal
          isOpen={isTopBarUploadOpen}
          onClose={() => setIsTopBarUploadOpen(false)}
          staffMember={currentUser}
          onSaveProfilePicture={handleUpdateStaff}
        />
        {/* Universal One-Button Bulk Leads Upload Modal */}
        <BulkUploadLeadsModal
          isOpen={isGlobalBulkUploadOpen}
          onClose={() => setIsGlobalBulkUploadOpen(false)}
          onAddBulkLeads={handleBulkAddLeads}
          currentUser={currentUser}
          allStaff={staff}
          existingLeads={leads}
        />
        {/* Supabase Egress & Data Transfer Diagnostics Modal */}
        {isEgressModalOpen && (
          <EgressDiagnosticsModal
            isOpen={isEgressModalOpen}
            onClose={() => setIsEgressModalOpen(false)}
          />
        )}
      </React.Suspense>

      {/* Global Command Search (Ctrl+K / ⌘K) Modal */}
      {isGlobalSearchOpen && (
        <React.Suspense fallback={null}>
          <GlobalCommandSearchModal
            isOpen={isGlobalSearchOpen}
            onClose={() => setIsGlobalSearchOpen(false)}
            leads={leads}
            onSelectLead={(lead) => {
              setAppActiveLeadId(lead.id);
              changeView('leads');
            }}
            onNavigate={(route) => changeView(route)}
            currentUser={currentUser}
          />
        </React.Suspense>
      )}
      {/* Dismiss Staff & Transfer Leads Modal */}
      {dismissStaffModalTarget && (() => {
        const dismissedLeadsCount = leads.filter(l =>
          l.assignedStaffId === dismissStaffModalTarget.id ||
          l.telecallerStaffId === dismissStaffModalTarget.id ||
          isLeadAssignedToUser(l, dismissStaffModalTarget)
        ).length;
        const eligibleReplacements = staff.filter(s => !isAdminStaff(s) && s.id !== dismissStaffModalTarget.id);

        return (
          <div
            className="fixed inset-0 z-[99999] bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4 animate-in fade-in duration-150 font-sans"
            onClick={() => setDismissStaffModalTarget(null)}
          >
            <div
              className="bg-white rounded-2xl border border-slate-200 shadow-2xl w-full max-w-md overflow-hidden text-slate-900"
              onClick={e => e.stopPropagation()}
            >
              <div className="px-5 py-4 bg-rose-50 border-b border-rose-100 flex items-center justify-between">
                <div>
                  <span className="text-[10px] font-black uppercase tracking-wider text-rose-600">
                    Permanent Staff Dismissal
                  </span>
                  <h3 className="text-base font-black text-slate-900 mt-0.5">
                    Dismiss {dismissStaffModalTarget.name}
                  </h3>
                </div>
                <button
                  type="button"
                  onClick={() => setDismissStaffModalTarget(null)}
                  className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-white cursor-pointer"
                >
                  ✕
                </button>
              </div>

              <div className="p-5 space-y-4 text-xs">
                <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-amber-950 font-medium leading-relaxed">
                  <strong>{dismissStaffModalTarget.name}</strong> will be permanently removed from the CRM.
                  {dismissedLeadsCount > 0 ? (
                    <span> All <strong>{dismissedLeadsCount}</strong> lead(s) assigned to this staff must be transferred to another employee.</span>
                  ) : (
                    <span> This staff member currently has <strong>0</strong> assigned leads.</span>
                  )}
                </div>

                <div className="space-y-1.5">
                  <label className="block font-bold text-slate-700">
                    Transfer all leads to {dismissedLeadsCount > 0 && <span className="text-rose-500">*</span>}
                  </label>
                  <SearchableSelect
                    label="New Assigned Staff"
                    showAllOption={false}
                    placeholder="Select employee to receive leads..."
                    value={dismissTransferStaffId}
                    onChange={setDismissTransferStaffId}
                    className="w-full"
                    buttonClassName="w-full justify-between bg-white"
                    options={eligibleReplacements.map(s => ({
                      id: s.id,
                      label: `${s.name} (${s.location || s.role})`,
                      sub: s.designation || s.role
                    }))}
                  />
                </div>
              </div>

              <div className="px-5 py-3.5 bg-slate-50 border-t border-slate-100 flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setDismissStaffModalTarget(null)}
                  className="px-4 py-2 rounded-xl border border-slate-200 bg-white text-slate-600 hover:bg-slate-100 text-xs font-bold cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={dismissedLeadsCount > 0 && !dismissTransferStaffId}
                  onClick={confirmDismissStaffAndTransfer}
                  className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 disabled:bg-slate-200 disabled:text-slate-400 text-white text-xs font-bold shadow-xs cursor-pointer disabled:cursor-not-allowed"
                >
                  {dismissedLeadsCount > 0
                    ? `Dismiss & Transfer ${dismissedLeadsCount} Leads`
                    : 'Dismiss Staff Permanently'}
                </button>
              </div>
            </div>
          </div>
        );
      })()}
    </div>
  );
}
