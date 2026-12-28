import { useCloudLeads } from '../../services/useCloudLeads';
import { getCloudLeads } from '../../services/cloudLeadState';
import {
  BookingApprovalNotification,
  getStoredBookingNotifications,
  markBookingNotificationReadRemote,
  scopeBookingNotificationsForUser,
  subscribeToBookingNotifications,
  syncBookingNotificationForLead,
} from '../../services/bookingApprovalNotificationService';
import React, { useState, useMemo, useEffect } from 'react';
import PageHeader from '../../components/pages/PageHeader';
import {
  BarChart3, LayoutDashboard, Gauge, TrendingUp, Briefcase,
  Megaphone, UserCheck, DollarSign, Users, Award, Compass,
  Calendar, Download, Filter, Plus, ArrowUpRight, ArrowDownRight,
  PieChart, Activity, Zap, CheckCircle2, Clock, Building2,
  RefreshCw, Settings, Phone, PhoneCall, ChevronDown, ChevronRight, Mail, MapPin, Shield, Target,
  FileText, CreditCard, Search, Camera, ShieldCheck, Check, X, Bell, Info, CalendarDays, MessageSquare, ExternalLink, BookOpen
} from 'lucide-react';
import { Badge } from '../../components/shared/Badge';
import { RAW_STAFF_LIST, createInitialsAvatar, useLiveStaff } from '../../data';
import { getStoredMasterProjects, getUserScopedProjects, getActiveCRMStaff } from '../../projectsData';
import { getAllLeadSourceOptions, getStoredLeadSources, subscribeToLeadSources } from '../../services/leadSourcesService';
import { isLeadWhatsAppContacted, openWhatsAppSelection } from '../../utils/whatsappUtils';
import { isLostLead } from '../../utils/lostLeadUtils';
import { isLeadBookedOrTerminalForFollowUp } from '../../utils/followUpNotificationUtils';
import { resolveFollowupNavigationTarget, resolveLeadByIdentifier } from '../../utils/followupAccessUtils';
import { buildTelHref, getCallAnchorTouchProps, handleCallLinkClick } from '../../utils/callUtils';
import { SearchableSelect } from '../../components/common/SearchableSelect';
import { ProfilePictureUploadModal } from '../../components/shared/ProfilePictureUploadModal';
import { getCombinedSiteVisits } from '../../services/siteVisitsService';
import { isLeadNoFutureActivity, isLeadUntouchedOrInactive24h, getStoredRoutingRules, isLeadNewEnquiry, isLeadArrivedLast24Hours, isBookedLead, isBookingCompleted, isBookingConfirmed, isBookingPendingApproval, isSiteVisitCompleted, isRevisitCompleted, getUserScopedLeads, getLeadBranch, getLeadAssignedName, isNeetuOrNitu, isActualBranchHead, STAFF_BRANCH_MAP, isLeadAssignedToUser, parseAgreementValue } from '../../leadRouting';
import { DEFAULT_BRANCH_TARGETS, BranchTargetConfig } from '../../components/BranchesView';
import { getStoredBranchTargets, saveStoredBranchTargets, subscribeToBranchTargets, getStoredEmployeeTargets, saveStoredEmployeeTargets, subscribeToEmployeeTargets, resolveEmployeeTarget, calculateBranchEmployeeTargetSum } from '../../services/targetService';
import { DEFAULT_EMPLOYEE_TARGETS } from '../../components/EmployeeTargetsPage';
import { doesLeadBookingMatchStaff } from '../../utils/targetAuditUtils';
import AgendaCalendarPicker from '../../components/AgendaCalendarPicker';
import { canAccessRevenueReports } from '../../auth/permissionService';
import { canUserViewAllBranchBookings, scopeBookingRecordsForUser } from '../../utils/bookingAccessUtils';
import { formatINR, formatINRCompact, formatDate, formatDateOnly, formatNumber, formatLeadId, getLeadAdminTooltip, getBookingRevenue, parseRupees } from '../../utils/formatUtils';
import { exportDataToCSV } from '../../utils/exportUtils';
import { formatBookingTokenDisplay } from '../../utils/bookingValidationUtils';
import { resolveOfficialAgreementValue } from '../../utils/bookingAgreementUtils';
import { buildBookingApprovalMetadata, resolveBookingSubmittedAt, resolveBookingApprovedAt } from '../../utils/bookingDatesUtils';
import {
  buildDashboardEmployeeDropdownOptions,
  doesPendingApprovalMatchEmployee,
  filterLeadsForSelectedEmployee,
} from '../../utils/dashboardEmployeeScopeUtils';
import { filterReengagedActiveList } from '../../utils/reengagedUtils';
import {
  TaskItem,
  canUserViewTask,
  changeTaskStatus,
  getStoredTasks,
  saveStoredTasks,
  subscribeToTasks,
  syncTasksToCloudAndServer,
} from '../../services/tasksService';
import {
  getNewEnquiries24h,
  getMissedFollowups,
  getOverdueFollowups,
  isOverdueFollowup,
  isLeadSiteVisitConducted,
  getMissedCalls,
  getDuplicateMetrics,
  getUntouchedLeads,
  getSiteVisitMetrics,
  getActiveStaffMetrics,
  getUnifiedCrmMetrics,
  getSharedCrmMetrics,
  getMissedFollowupsMetric,
  getNewEnquiriesMetric,
  getUntouchedLeadsMetric,
  getTotalLeadsMetric,
  getBookingsWonMetric,
  getSiteVisitsMetric,
  resolveDashboardAgendaFollowup
} from '../../services/crmMetricsService';

import { isScheduledForTargetDate, isScheduledForToday, isDateExceeded, parseDateSafe, isDateInFuture, isDateTodayOrFuture, getDaysDifferenceFromToday, formatDateHeading, isLeadTodayOrLast24Hours, isLeadToday, isLeadYesterdayOnwards } from '../../utils/dateUtils';
export { isScheduledForTargetDate, isScheduledForToday, isDateExceeded, parseDateSafe, isDateInFuture, isDateTodayOrFuture, getDaysDifferenceFromToday, formatDateHeading, isLeadTodayOrLast24Hours, isLeadToday, isLeadYesterdayOnwards };
import { UnassignedLeadsAlertBanner } from '../../components/UnassignedLeadsAlertBanner';
import { SelectedEmployeeBookingOverviewCard } from '../../components/shared/SelectedEmployeeBookingOverviewCard';
import { getStoredPipelineStages, subscribeToPipelineStages, PipelineStageConfig } from '../../services/pipelineStagesService';
import {
  isCancelledBookingRecord,
  isTrackedBookingRecord,
  getBrokerageReceivedYesNo,
  applyBrokerageReceivedUpdate,
  applyBookingInvoiceUpdate,
  canEditBrokerageReceivedStatus,
  filterBookingInvoiceRecords,
  buildAccountantEmployeeOptions,
  filterAccountantBookingRecords,
  computeAccountantBookingReportSummary,
  computeAccountantDashboardStats,
  computeSelectedEmployeeAccountantOverview,
  resolveBookingEmployeeName,
  resolveAccountantBookingBranch,
  getInvoiceProjectName,
  isAccountantUser
} from '../../utils/accountantBookingUtils';
import {
  buildScheduleBoxNavigationUrl,
  computeDashboardScheduleSummary,
  DashboardScheduleDateFilter,
} from '../../utils/dashboardScheduleSummaryUtils';

// Sell.Do Metric Card helper
export function SellDoMetricCard({
  label,
  value,
  subtext,
  onClick,
  id
}: {
  label: string;
  value: number | string;
  subtext: string;
  onClick?: () => void;
  id?: string;
}) {
  const isZero = value === 0 || value === '0';
  const cleanSubtext = subtext ? subtext.replace(/→+/g, '').trim() : '';
  return (
    <div
      id={id}
      onClick={onClick}
      className="bg-white p-3 sm:p-3.5 rounded-xl border border-slate-200/90 shadow-2xs flex flex-col justify-between cursor-pointer hover:border-emerald-500 hover:shadow-md transition-all active:scale-[0.98] group min-w-0"
      title={`Click to view ${label}`}
    >
      <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block text-center min-h-[26px] line-clamp-2 leading-tight group-hover:text-emerald-600 transition-colors">
        {label}
      </span>
      <div className="text-center py-1">
        <span className={`text-2xl sm:text-3xl font-bold font-sans ${isZero ? 'text-slate-400' : 'text-emerald-500'}`}>
          {value}
        </span>
      </div>
      <span className="text-[10px] text-slate-400 text-center block truncate mt-1 group-hover:text-slate-700 font-medium">
        {cleanSubtext ? `${cleanSubtext} →` : ''}
      </span>
    </div>
  );
}

// Today's Performance Metric Item helper
function PerformanceMetricItem({ label, value, onClick }: { label: string; value: string | number; onClick?: () => void }) {
  return (
    <div
      onClick={onClick}
      className={`text-center p-3 border-r border-slate-100 last:border-r-0 ${onClick ? 'cursor-pointer hover:bg-indigo-50/60 transition-colors group' : ''}`}
      title={onClick ? `Click to view ${label} call logs list` : undefined}
    >
      <span className="text-[9.5px] font-extrabold text-slate-400 uppercase tracking-wider block truncate mb-1 group-hover:text-indigo-600 transition-colors">{label}</span>
      <span className="text-2xl font-bold text-slate-700 group-hover:text-indigo-700 block tracking-tight font-sans transition-colors">{value}</span>
    </div>
  );
}

import { Staff, Lead } from '../../types';

export function DashboardPage({
  currentUser,
  leads = [],
  allStaff,
  leadSyncStatus,
  hasCloudSnapshot = true,
  onViewChange,
  onUpdateLead,
  onUpdateStaff
}: {
  currentUser?: Staff;
  leads?: Lead[];
  allStaff?: Staff[];
  leadSyncStatus?: string;
  hasCloudSnapshot?: boolean;
  onViewChange?: (view: string, extraParam?: string) => void;
  onUpdateLead?: (lead: Lead) => void;
  onUpdateStaff?: (staff: Staff) => void;
}) {
  const liveStaff = useLiveStaff(allStaff);
  const [activeAgendaTab, setActiveAgendaTab] = useState<'agenda' | 'upcoming' | 'tasks'>('agenda');
  const [activePill, setActivePill] = useState<'visits' | 'followups' | 'upcoming' | 'missed'>('followups');
  const [missedSubFilter, setMissedSubFilter] = useState<'all' | 'followups' | 'visits'>('all');
  const [upcomingDateFilter, setUpcomingDateFilter] = useState<'all' | 'today' | 'tomorrow' | 'visits' | 'followups' | 'missed-followups' | 'missed-visits'>('all');
  const [scheduleDateFilter, setScheduleDateFilter] = useState<DashboardScheduleDateFilter>('All Time');
  const [scheduleCustomFrom, setScheduleCustomFrom] = useState('');
  const [scheduleCustomTo, setScheduleCustomTo] = useState('');
  const [isUploadModalOpen, setIsUploadModalOpen] = useState(false);
  const [approvalToast, setApprovalToast] = useState<{ msg: string; type: 'success' | 'error' } | null>(null);
  const [crmTasks, setCrmTasks] = useState<TaskItem[]>(() => getStoredTasks());

  React.useEffect(() => {
    return subscribeToTasks(setCrmTasks);
  }, []);

  const isAdmin = !currentUser || currentUser.role === 'Super Admin' || currentUser.role === 'Director';
  const [selectedDashboardEmployeeId, setSelectedDashboardEmployeeId] = useState<string>('All');
  const dashboardEmployeeOptions = useMemo(() => buildDashboardEmployeeDropdownOptions(liveStaff), [liveStaff]);
  const selectedDashboardEmployee = useMemo(() => {
    if (!isAdmin || !selectedDashboardEmployeeId || selectedDashboardEmployeeId === 'All') return null;
    return liveStaff.find(s => s && s.id === selectedDashboardEmployeeId) || null;
  }, [isAdmin, selectedDashboardEmployeeId, liveStaff]);

  const scopedDashboardOpenTasks = useMemo(() => {
    const activeUser = selectedDashboardEmployee || currentUser || getActiveCRMStaff();
    return crmTasks.filter(
      t => !t.archived && t.status !== 'Completed' && (!activeUser || canUserViewTask(t, activeUser, liveStaff))
    );
  }, [crmTasks, selectedDashboardEmployee, currentUser, liveStaff]);

  // Use all stored leads for dashboard analytics (single source of truth)
  const effectiveLeads = useMemo(() => {
    if (Array.isArray(leads)) {
      return leads;
    }
    return getCloudLeads();
  }, [leads]);

  const findAvatar = (name: string, fallback: string) => {
    const found = liveStaff.find(s => s.name.toLowerCase() === name.toLowerCase());
    return found?.avatar || fallback;
  };

  const [bookingNotifications, setBookingNotifications] = useState<BookingApprovalNotification[]>(() =>
    getStoredBookingNotifications()
  );

  useEffect(() => {
    return subscribeToBookingNotifications(setBookingNotifications);
  }, []);

  // Dynamic Pending Booking Approvals for Admin & Director (synchronized with persisted booking notifications)
  const pendingBookingApprovals = useMemo(() => {
    const isOwnerOrSuperAdmin = !currentUser || currentUser.id === 'emp_1' || currentUser.id === 'emp_2' || currentUser.role === 'Super Admin' || currentUser.role === 'Director' || (currentUser.name || '').toLowerCase().includes('sandeep') || (currentUser.name || '').toLowerCase().includes('hemlata');
    if (!isOwnerOrSuperAdmin) return [];
    const scopedNotifs = scopeBookingNotificationsForUser(bookingNotifications, currentUser, liveStaff);
    const notifByLeadId = new Map(scopedNotifs.map(n => [n.leadId, n]));
    const byLeadId = new Map<string, Lead>();

    for (const l of effectiveLeads) {
      if (!l || !isBookingPendingApproval(l)) continue;
      const persisted = notifByLeadId.get(l.id);
      if (persisted && persisted.status !== 'Pending Approval') continue;
      byLeadId.set(l.id, l);
    }

    for (const n of scopedNotifs) {
      if (n.dismissed || n.status !== 'Pending Approval' || byLeadId.has(n.leadId)) continue;
      const existing = effectiveLeads.find(l => l && l.id === n.leadId);
      byLeadId.set(
        n.leadId,
        existing
          ? {
              ...existing,
              bookingApprovalStatus: 'Pending Approval',
              bookingSubmittedAt: existing.bookingSubmittedAt || n.submittedAt,
              bookingApprovalRequestedAt: existing.bookingApprovalRequestedAt || n.submittedAt,
              bookingApprovalRequestedBy: existing.bookingApprovalRequestedBy || n.requestedBy,
            }
          : ({
              id: n.leadId,
              displayId: n.displayId,
              name: n.customerName,
              bookingCustomerName: n.customerName,
              projectInterested: n.projectName,
              bookingProjectName: n.projectName,
              budget: n.agreementValue,
              bookingValue: n.agreementValue,
              bookingAgreementValue: n.agreementValueNumeric || n.agreementValue,
              branch: n.branch,
              assignedTo: n.requestedBy,
              assignedStaffId: n.requestedById || 'unassigned',
              bookingApprovalRequestedBy: n.requestedBy,
              bookingSubmittedAt: n.submittedAt,
              bookingApprovalRequestedAt: n.submittedAt,
              bookingApprovalStatus: 'Pending Approval',
              status: 'Booked',
              priority: 'High',
            } as unknown as Lead)
      );
    }

    const allApprovals = Array.from(byLeadId.values());
    if (selectedDashboardEmployee) {
      return allApprovals.filter(l => doesPendingApprovalMatchEmployee(l, selectedDashboardEmployee));
    }
    return allApprovals;
  }, [effectiveLeads, currentUser, bookingNotifications, liveStaff, selectedDashboardEmployee]);


  const handleDashboardApproveBooking = (lead: Lead) => {
    const approvalNowIso = new Date().toISOString();
    const nowStr = formatDate(approvalNowIso);
    const approvalPatch = buildBookingApprovalMetadata({
      existingLead: lead,
      approvedBy: currentUser?.name || 'Sandeep Sharma',
      nowIso: approvalNowIso,
    });
    const updatedLead: Lead = {
      ...lead,
      status: 'Booked',
      stage: 'Booked',
      ...approvalPatch,
      changeLogs: [
        ...(lead.changeLogs || []),
        {
          id: `log_approved_${Date.now()}`,
          timestamp: nowStr,
          user: currentUser?.name || 'Sandeep Sharma',
          role: currentUser?.role || 'Super Admin',
          action: 'Booking Approved by Admin',
          details: `Booking for ${lead.bookingCustomerName || lead.name} approved by ${currentUser?.name || 'Sandeep Sharma'} on ${nowStr}`
        }
      ]
    };
    syncBookingNotificationForLead(updatedLead);
    markBookingNotificationReadRemote([lead.id]);
    if (onUpdateLead) {
      onUpdateLead(updatedLead);
    }
    setApprovalToast({
      msg: `🎉 Booking for ${lead.bookingCustomerName || lead.name} (${lead.projectInterested || 'Property'}) has been approved successfully!`,
      type: 'success'
    });
    setTimeout(() => setApprovalToast(null), 4000);
  };

  const handleDashboardRejectBooking = (lead: Lead) => {
    const nowStr = formatDate(new Date());
    const updatedLead: Lead = {
      ...lead,
      bookingApprovalStatus: 'Rejected',
      changeLogs: [
        ...(lead.changeLogs || []),
        {
          id: `log_rejected_${Date.now()}`,
          timestamp: nowStr,
          user: currentUser?.name || 'Sandeep Sharma',
          role: currentUser?.role || 'Super Admin',
          action: 'Booking Rejected by Admin',
          details: `Booking request rejected by ${currentUser?.name || 'Sandeep Sharma'}`
        }
      ]
    };
    syncBookingNotificationForLead(updatedLead);
    markBookingNotificationReadRemote([lead.id]);
    if (onUpdateLead) {
      onUpdateLead(updatedLead);
    }
    setApprovalToast({
      msg: `Booking request for ${lead.bookingCustomerName || lead.name} has been rejected.`,
      type: 'error'
    });
    setTimeout(() => setApprovalToast(null), 4000);
  };

  // Dynamic Branch Targets State synced across tabs and components via targetService
  const [branchTargetsMap, setBranchTargetsMap] = useState<Record<string, BranchTargetConfig>>(() => getStoredBranchTargets());

  React.useEffect(() => {
    return subscribeToBranchTargets((updated) => {
      setBranchTargetsMap(updated);
    });
  }, []);

  // Dynamic Employee Targets State synced from EmployeeTargetsPage and targetService
  const [employeeTargetsMap, setEmployeeTargetsMap] = useState<Record<string, any>>(() => getStoredEmployeeTargets());

  React.useEffect(() => {
    return subscribeToEmployeeTargets((updated) => {
      setEmployeeTargetsMap(updated);
    });
  }, []);

  // Quick Target Edit Modal for Super Admin
  const [isTargetModalOpen, setIsTargetModalOpen] = useState(false);
  const [targetEditBranch, setTargetEditBranch] = useState('Boisar');
  const [targetEditUnit, setTargetEditUnit] = useState<'lakhs' | 'cr'>('lakhs');
  const [targetEditSv, setTargetEditSv] = useState<number | string>(55);
  const [targetEditBooking, setTargetEditBooking] = useState<number | string>(10);
  const [targetEditSalesCr, setTargetEditSalesCr] = useState<number | string>(500);
  const [targetEditRevenueCr, setTargetEditRevenueCr] = useState<number | string>(150);

  const handleOpenTargetModal = (bName?: string) => {
    let branchKey = bName;
    if (!branchKey || branchKey === 'Head Office') {
      branchKey = effectiveBranch && effectiveBranch !== 'Head Office' ? effectiveBranch : 'Boisar';
    }
    const currentT = branchTargetsMap[branchKey] || DEFAULT_BRANCH_TARGETS[branchKey] || { svTarget: 50, bookingTarget: 10, salesTarget: 50000000, revenueTarget: 15000000 };
    const div = targetEditUnit === 'lakhs' ? 100000 : 10000000;
    setTargetEditBranch(branchKey);
    setTargetEditSv(currentT.svTarget);
    setTargetEditBooking(currentT.bookingTarget);
    setTargetEditSalesCr(Number((currentT.salesTarget / div).toFixed(2)));
    setTargetEditRevenueCr(Number(((currentT.revenueTarget || 0) / div).toFixed(2)));
    setIsTargetModalOpen(true);
  };

  const handleSaveDashboardTarget = () => {
    const mult = targetEditUnit === 'lakhs' ? 100000 : 10000000;
    const slM = Math.round((Number(targetEditSalesCr) || 0) * mult);
    const rvM = Math.round((Number(targetEditRevenueCr) || 0) * mult);
    const svM = Number(targetEditSv) || 0;
    const bkM = Number(targetEditBooking) || 0;

    const latestBranchMap = getStoredBranchTargets();
    const updated = {
      ...latestBranchMap,
      [targetEditBranch]: {
        svTarget: svM,
        bookingTarget: bkM,
        salesTarget: slM,
        revenueTarget: rvM,
        yearlySvTarget: svM * 12,
        yearlyBookingTarget: bkM * 12,
        yearlySalesTarget: slM * 12,
        yearlyRevenueTarget: rvM * 12,
      }
    };
    setBranchTargetsMap(updated);
    saveStoredBranchTargets(updated);

    // Branch targets are stored separately from employee targets.
    // Saving a branch target updates the branch record without overwriting employee targets.
    setIsTargetModalOpen(false);
  };

  // Branch Head details dictionary
  // Helper to compute real branch monthly performance from actual leads database
  const computeRealBranchMonthlyData = (bKey: string) => {
    const now = new Date();
    const curMonth = now.getMonth();
    const curYear = now.getFullYear();
    const curMonthKey = `${curYear}-${String(curMonth + 1).padStart(2, '0')}`;

    const resolveLiveBranchSalesTarget = (branchName: string): number => {
      const explicitCfg = branchTargetsMap[branchName];
      if (explicitCfg && Number.isFinite(Number(explicitCfg.salesTarget))) {
        return Number(explicitCfg.salesTarget);
      }
      const empSum = calculateBranchEmployeeTargetSum(branchName, liveStaff, employeeTargetsMap, curMonthKey);
      if (empSum.totalSalesTarget > 0) return empSum.totalSalesTarget;
      return DEFAULT_BRANCH_TARGETS[branchName]?.salesTarget ?? 45000000;
    };

    // 1. Get branch target from live branchTargetsMap / sum of active branch employees
    let targetInRupees = resolveLiveBranchSalesTarget(bKey);

    if (bKey === 'Head Office') {
      const branchesList = ['Palghar', 'Boisar', 'Saphale', 'Virar'];
      targetInRupees = branchesList.reduce((acc, k) => acc + resolveLiveBranchSalesTarget(k), 0);
    }

    // 2. Filter leads belonging to this branch (excluding Sandeep Sharma owner)
    const branchLeads = effectiveLeads.filter(l => {
      if (l.name === 'Priti Deshmukh' || l.id.startsWith('live_test_')) return false;

      const staffLower = (l.assignedTo || l.siteVisitConductedByName || '').toLowerCase();
      if (l.assignedStaffId === 'emp_1' || staffLower.includes('sandeep')) return false;

      if (bKey === 'Head Office') return true;

      const leadBranch = getLeadBranch(l, liveStaff);
      return leadBranch.toLowerCase() === bKey.toLowerCase();
    });

    // 3. Filter current month booked leads (confirmed non-cancelled bookings only)
    const monthlyBookedLeads = branchLeads.filter(l => {
      if (!isBookingConfirmed(l) || isCancelledBookingRecord(l)) return false;

      const dateStr = l.bookedAt || (l as any).bookingSubmittedAt || l.createdDate;
      if (!dateStr) return true;
      const d = new Date(dateStr);
      if (isNaN(d.getTime())) return true;
      return d.getMonth() === curMonth && d.getFullYear() === curYear;
    });

    // Calculate gross sales / revenue achieved strictly using Agreement Value on confirmed bookings (no synthetic defaults)
    let achievedInRupees = 0;
    monthlyBookedLeads.forEach(l => {
      achievedInRupees += resolveOfficialAgreementValue(l);
    });

    // If no current month bookings exist, include all active confirmed non-cancelled deals for branch
    if (achievedInRupees === 0) {
      const allBooked = branchLeads.filter(l => isBookingConfirmed(l) && !isCancelledBookingRecord(l));
      allBooked.forEach(l => {
        achievedInRupees += resolveOfficialAgreementValue(l);
      });
    }

    // Calculate site visit done count for branch (completed visits only)
    const siteVisitCount = branchLeads.filter(l => isSiteVisitCompleted(l) && !isBookingCompleted(l)).length;

    // Calculate booked count for branch (confirmed bookings only)
    const bookedCount = branchLeads.filter(isBookingCompleted).length;
    const pendingCount = branchLeads.filter(isBookingPendingApproval).length;

    // Format target and achieved strings using shared formatINRCompact
    const targetStr = formatINRCompact(targetInRupees);
    const pct = Math.round((achievedInRupees / (targetInRupees || 1)) * 100);
    const achievedStr = `${formatINRCompact(achievedInRupees)} (${pct}%)`;

    const activeStaff = liveStaff.filter(s => {
      if (s.name === 'Sandeep Sharma' || s.id === 'emp_1') return false; // Exclude Sandeep Sharma owner
      if (bKey === 'Head Office') return true;
      const loc = (s.branch || s.location || '').toLowerCase();
      return loc.includes(bKey.toLowerCase());
    }).length || (bKey === 'Boisar' ? 4 : 3);

    return {
      targetRevenue: targetStr,
      achievedRevenue: achievedStr,
      achievedInRupees,
      targetInRupees,
      percentage: pct,
      staffCount: activeStaff,
      siteVisitCount,
      bookedCount,
      pendingCount
    };
  };

  // Branch Head details dictionary with real dynamic data calculation
  const branchHeadsInfo = useMemo(() => {
    const findAvatar = (name: string, fallback: string) => {
      const found = liveStaff.find(s => s.name.toLowerCase() === name.toLowerCase());
      return found?.avatar || fallback;
    };

    const boisarData = computeRealBranchMonthlyData('Boisar');
    const virarData = computeRealBranchMonthlyData('Virar');
    const palgharData = computeRealBranchMonthlyData('Palghar');
    const saphaleData = computeRealBranchMonthlyData('Saphale');

    // Aggregate Head Office / Company HQ as exact total of all 4 branches
    const hqAchievedInRupees = boisarData.achievedInRupees + virarData.achievedInRupees + palgharData.achievedInRupees + saphaleData.achievedInRupees;
    const hqTargetInRupees = boisarData.targetInRupees + virarData.targetInRupees + palgharData.targetInRupees + saphaleData.targetInRupees;
    const hqPct = Math.round((hqAchievedInRupees / (hqTargetInRupees || 1)) * 100);

    const hqAchievedStr = `${formatINRCompact(hqAchievedInRupees)} (${hqPct}%)`;
    const hqTargetStr = formatINRCompact(hqTargetInRupees);
    const hqStaffCount = boisarData.staffCount + virarData.staffCount + palgharData.staffCount + saphaleData.staffCount;
    const hqSiteVisitCount = boisarData.siteVisitCount + virarData.siteVisitCount + palgharData.siteVisitCount + saphaleData.siteVisitCount;
    const hqBookedCount = boisarData.bookedCount + virarData.bookedCount + palgharData.bookedCount + saphaleData.bookedCount;

    return {
      'Boisar': {
        branchName: 'Boisar Branch',
        headName: 'Pooja Pandey',
        designation: 'Branch Head Boisar',
        role: 'Sales Manager',
        email: 'pooja.pandey@growmore.com',
        phone: '+91 79728 89852',
        location: 'Boisar',
        avatar: findAvatar('Pooja Pandey', createInitialsAvatar('Pooja Pandey', '3B82F6')),
        targetRevenue: boisarData.targetRevenue,
        achievedRevenue: boisarData.achievedRevenue,
        achievedInRupees: boisarData.achievedInRupees,
        targetInRupees: boisarData.targetInRupees,
        staffCount: boisarData.staffCount,
        siteVisitCount: boisarData.siteVisitCount,
        bookedCount: boisarData.bookedCount,
        pendingCount: boisarData.pendingCount,
        badgeColor: 'border-blue-500/40 text-blue-700 bg-blue-50 dark:border-blue-400/40 dark:text-blue-300 dark:bg-blue-950/70'
      },
      'Virar': {
        branchName: 'Virar Branch',
        headName: 'Arvind Sharma',
        designation: 'Branch Head Virar',
        role: 'Sales Manager',
        email: 'arvind.sharma@growmore.com',
        phone: '+91 80073 66707',
        location: 'Virar',
        avatar: findAvatar('Arvind Sharma', createInitialsAvatar('Arvind Sharma', '6366F1')),
        targetRevenue: virarData.targetRevenue,
        achievedRevenue: virarData.achievedRevenue,
        achievedInRupees: virarData.achievedInRupees,
        targetInRupees: virarData.targetInRupees,
        staffCount: virarData.staffCount,
        siteVisitCount: virarData.siteVisitCount,
        bookedCount: virarData.bookedCount,
        pendingCount: virarData.pendingCount,
        badgeColor: 'border-purple-500/40 text-purple-700 bg-purple-50 dark:border-purple-400/40 dark:text-purple-300 dark:bg-purple-950/70'
      },
      'Palghar': {
        branchName: 'Palghar Branch',
        headName: 'Shubham Pandey',
        designation: 'Branch Head Palghar',
        role: 'Sales Manager',
        email: 'shubham.pandey@growmore.com',
        phone: '+91 87882 80377',
        location: 'Palghar',
        avatar: findAvatar('Shubham Pandey', createInitialsAvatar('Shubham Pandey', 'F59E0B')),
        targetRevenue: palgharData.targetRevenue,
        achievedRevenue: palgharData.achievedRevenue,
        achievedInRupees: palgharData.achievedInRupees,
        targetInRupees: palgharData.targetInRupees,
        staffCount: palgharData.staffCount,
        siteVisitCount: palgharData.siteVisitCount,
        bookedCount: palgharData.bookedCount,
        pendingCount: palgharData.pendingCount,
        badgeColor: 'border-amber-500/40 text-amber-800 bg-amber-50 dark:border-amber-400/40 dark:text-amber-300 dark:bg-amber-950/70'
      },
      'Saphale': {
        branchName: 'Saphale Branch',
        headName: 'Nandani Yadav',
        designation: 'Branch Head Saphale',
        role: 'Sales Manager',
        email: 'nandani.yadav@growmore.com',
        phone: '+91 72195 75370',
        location: 'Saphale',
        avatar: findAvatar('Nandani Yadav', createInitialsAvatar('Nandani Yadav', '10B981')),
        targetRevenue: saphaleData.targetRevenue,
        achievedRevenue: saphaleData.achievedRevenue,
        achievedInRupees: saphaleData.achievedInRupees,
        targetInRupees: saphaleData.targetInRupees,
        staffCount: saphaleData.staffCount,
        siteVisitCount: saphaleData.siteVisitCount,
        bookedCount: saphaleData.bookedCount,
        pendingCount: saphaleData.pendingCount,
        badgeColor: 'border-emerald-500/40 text-emerald-800 bg-emerald-50 dark:border-emerald-400/40 dark:text-emerald-300 dark:bg-emerald-950/70'
      },
      'Head Office': {
        branchName: 'Company HQ',
        headName: 'Sandeep Sharma & Hemlata Sharma',
        designation: 'MD & CEO (Super Admin)',
        role: 'Super Admin',
        email: 'sandeep.sharma@growmore.com',
        phone: '+91 91582 56144',
        location: 'Head Office',
        avatar: findAvatar('Sandeep Sharma', createInitialsAvatar('Sandeep Sharma', '00AFD1')),
        targetRevenue: hqTargetStr,
        achievedRevenue: hqAchievedStr,
        achievedInRupees: hqAchievedInRupees,
        targetInRupees: hqTargetInRupees,
        staffCount: hqStaffCount,
        siteVisitCount: hqSiteVisitCount,
        bookedCount: hqBookedCount,
        pendingCount: boisarData.pendingCount + virarData.pendingCount + palgharData.pendingCount + saphaleData.pendingCount,
        badgeColor: 'border-[#00AFD1]/40 text-[#00AFD1] bg-[#00AFD1]/10 dark:border-cyan-400/50 dark:text-cyan-300 dark:bg-cyan-950/70'
      }
    };
  }, [effectiveLeads, branchTargetsMap, employeeTargetsMap, liveStaff]);

  const isBranchHead = isActualBranchHead(currentUser) || (currentUser?.designation || '').toLowerCase().includes('branch head') || currentUser?.role === 'Branch Head';
  const isBranchHeadOrAdmin = isAdmin || isBranchHead;
  const isImpersonating = typeof window !== 'undefined' && !!localStorage.getItem('boss_crm_impersonating_from');
  const canEditTarget = isAdmin || isBranchHead || isImpersonating;

  const userBranch = useMemo(() => {
    if (!currentUser || isAdmin) return 'Head Office';
    const cId = currentUser.id || '';
    const cName = (currentUser.name || '').toLowerCase();
    if (STAFF_BRANCH_MAP[cId]) return STAFF_BRANCH_MAP[cId];
    if (cId === 'emp_3' || cName.includes('pooja')) return 'Boisar';
    if (cId === 'emp_4' || cName.includes('arvind')) return 'Virar';
    if (cId === 'emp_5' || cName.includes('shubham')) return 'Palghar';
    if (cId === 'emp_6' || cName.includes('nandani')) return 'Saphale';
    if (currentUser.location && currentUser.location !== 'Head Office') {
      const loc = currentUser.location.split(' ')[0].trim();
      if (['Boisar', 'Virar', 'Palghar', 'Saphale'].some(b => b.toLowerCase() === loc.toLowerCase())) {
        return loc.charAt(0).toUpperCase() + loc.slice(1).toLowerCase();
      }
    }
    return 'Head Office';
  }, [currentUser, isAdmin]);

  const [activeBranchFilter, setActiveBranchFilter] = useState<string>('Head Office');

  // Enforce strict branch isolation
  const effectiveBranch = isAdmin ? activeBranchFilter : userBranch;
  const branchMeta = branchHeadsInfo[effectiveBranch as keyof typeof branchHeadsInfo] || branchHeadsInfo['Head Office'];

  const scopedBranch = useMemo(() => {
    if (isAdmin) {
      return (effectiveBranch && effectiveBranch !== 'Head Office') ? effectiveBranch : null;
    }
    return (userBranch && userBranch !== 'Head Office') ? userBranch : null;
  }, [isAdmin, effectiveBranch, userBranch]);

  // Branch team staff members for the scoped branch
  const branchStaffMembers = useMemo(() => {
    if (!scopedBranch) return allStaff;
    const bLower = scopedBranch.toLowerCase().trim();
    return allStaff.filter(s => {
      if (!s) return false;
      const sId = s.id || '';
      if (STAFF_BRANCH_MAP[sId]?.toLowerCase() === bLower) return true;
      const sLoc = (s.location || s.branch || '').toLowerCase();
      if (sLoc.includes(bLower)) return true;
      const sDesig = (s.designation || '').toLowerCase();
      if (sDesig.includes(bLower)) return true;
      const sName = (s.name || '').toLowerCase();
      if (bLower === 'boisar' && (sName.includes('pooja') || sName.includes('yogesh') || sName.includes('puspa') || sName.includes('pushpa') || sName.includes('khushi') || sName.includes('nilesh'))) return true;
      if (bLower === 'virar' && (sName.includes('arvind') || sName.includes('shashank') || sName.includes('sneha') || sName.includes('naveen'))) return true;
      if (bLower === 'palghar' && (sName.includes('shubham') || sName.includes('nitu') || sName.includes('tanvi') || sName.includes('pinki'))) return true;
      if (bLower === 'saphale' && (sName.includes('nandani') || sName.includes('vaibhavi'))) return true;
      return false;
    });
  }, [allStaff, scopedBranch]);

  const branchStaffNames = useMemo(() => {
    return new Set(branchStaffMembers.map(s => (s.name || '').toLowerCase().trim()).filter(Boolean));
  }, [branchStaffMembers]);

  const branchStaffIds = useMemo(() => {
    return new Set(branchStaffMembers.map(s => s.id).filter(Boolean));
  }, [branchStaffMembers]);

  const isLeadAllowedInSchedule = React.useCallback((l: Lead): boolean => {
    if (!l) return false;
    // 0. Admin viewing a specific employee's dashboard
    if (selectedDashboardEmployee) {
      return isLeadAssignedToUser(l, selectedDashboardEmployee);
    }
    // 1. Global Admin seeing all
    if (isAdmin && (!scopedBranch || scopedBranch === 'Head Office')) return true;

    // 2. Branch Head or Admin scoped to a branch:
    // Can only see leads related to this branch head and that branch's team
    if (isBranchHead || (isAdmin && scopedBranch)) {
      const bLower = (scopedBranch || '').toLowerCase();
      const leadBranch = getLeadBranch(l).toLowerCase();
      // If lead is from a completely different branch, deny!
      if (leadBranch && leadBranch !== bLower && ['boisar', 'virar', 'palghar', 'saphale'].includes(leadBranch)) {
        return false;
      }
      if (leadBranch === bLower) return true;
      if (isLeadAssignedToUser(l, currentUser)) return true;
      if (l.assignedStaffId && branchStaffIds.has(l.assignedStaffId)) return true;
      const aName = (l.assignedTo || '').toLowerCase().trim();
      if (aName && Array.from(branchStaffNames).some(n => aName.includes(n) || n.includes(aName))) return true;
      return false;
    }

    // 3. Regular team member:
    // They cannot access other teams' members or other branches!
    // They can ONLY see leads assigned specifically to them
    return isLeadAssignedToUser(l, currentUser);
  }, [selectedDashboardEmployee, isAdmin, scopedBranch, isBranchHead, currentUser, branchStaffIds, branchStaffNames]);

  const isVisitAllowedInSchedule = React.useCallback((v: any): boolean => {
    if (!v) return false;
    // 0. Admin viewing a specific employee's dashboard
    if (selectedDashboardEmployee) {
      const selName = (selectedDashboardEmployee.name || '').toLowerCase().trim();
      const selId = selectedDashboardEmployee.id;
      const vStaff = (v.conductedBy || v.initiatedBy || v.activityOwner || '').toLowerCase();
      if (selName && vStaff.includes(selName)) return true;
      if (selId && (v.conductedById === selId || v.initiatedById === selId)) return true;
      const matchedLead = leads.find(l => (l.id && v.leadId && l.id.replace('#', '').trim() === v.leadId.replace('#', '').trim()) || (l.name && v.leadName && l.name.toLowerCase().trim() === v.leadName.toLowerCase().trim()));
      return matchedLead ? isLeadAllowedInSchedule(matchedLead) : false;
    }
    // 1. Global Admin seeing all
    if (isAdmin && (!scopedBranch || scopedBranch === 'Head Office')) return true;

    const vBranch = (v.branch || v.location || '').toLowerCase();
    const vStaff = (v.conductedBy || v.initiatedBy || v.activityOwner || '').toLowerCase();
    const uName = (currentUser?.name || '').toLowerCase();
    const uId = currentUser?.id;

    // 2. Branch Head or Admin scoped to a branch:
    if (isBranchHead || (isAdmin && scopedBranch)) {
      const bLower = (scopedBranch || '').toLowerCase();
      // If visit has a different branch specified, deny
      if (vBranch && vBranch !== bLower && ['boisar', 'virar', 'palghar', 'saphale'].some(b => vBranch.includes(b))) {
        return false;
      }
      if (vBranch.includes(bLower)) return true;
      if (uName && vStaff.includes(uName)) return true;
      if (Array.from(branchStaffNames).some(n => vStaff.includes(n))) return true;
      const matchedLead = leads.find(l => (l.id && v.leadId && l.id.replace('#', '').trim() === v.leadId.replace('#', '').trim()) || (l.name && v.leadName && l.name.toLowerCase().trim() === v.leadName.toLowerCase().trim()));
      if (matchedLead) {
        return isLeadAllowedInSchedule(matchedLead);
      }
      return false;
    }

    // 3. Regular team member:
    // Can only see visits conducted / initiated by themselves
    if (uName && vStaff.includes(uName)) return true;
    if (uId && (v.conductedById === uId || v.initiatedById === uId)) return true;
    return false;
  }, [isAdmin, scopedBranch, isBranchHead, currentUser, branchStaffNames, leads, isLeadAllowedInSchedule]);

  const currentExecName = useMemo(() => {
    if (currentUser?.name) return currentUser.name;
    if (isAdmin) {
      return branchMeta.headName.split(' ')[0] + ' ' + (branchMeta.headName.split(' ')[1] || '');
    }
    return 'Executive';
  }, [isAdmin, branchMeta, currentUser]);

  // Agenda Date Filter State
  const [agendaFilterOption, setAgendaFilterOption] = useState<'Today' | 'Tomorrow' | 'Yesterday' | 'Custom'>('Today');
  const [agendaCustomDate, setAgendaCustomDate] = useState<string>(() => {
    const d = new Date();
    return d.toISOString().slice(0, 10);
  });
  const [isAgendaDatePickerOpen, setIsAgendaDatePickerOpen] = useState(false);

  const agendaTargetDate = useMemo(() => {
    const now = new Date();
    if (agendaFilterOption === 'Today') return now;
    if (agendaFilterOption === 'Tomorrow') {
      const tomorrow = new Date(now);
      tomorrow.setDate(tomorrow.getDate() + 1);
      return tomorrow;
    }
    if (agendaFilterOption === 'Yesterday') {
      const yesterday = new Date(now);
      yesterday.setDate(yesterday.getDate() - 1);
      return yesterday;
    }
    if (agendaFilterOption === 'Custom') {
      const [y, m, d] = agendaCustomDate.split('-').map(Number);
      return new Date(y, (m || 1) - 1, d || 1);
    }
    return now;
  }, [agendaFilterOption, agendaCustomDate]);

  // Filter leads assigned to current logged-in user, selected employee, or active branch profile
  const userLeads = useMemo(() => {
    if (selectedDashboardEmployee) {
      return filterLeadsForSelectedEmployee(effectiveLeads, selectedDashboardEmployee);
    }
    return getUserScopedLeads(effectiveLeads, currentUser, isAdmin, effectiveBranch);
  }, [effectiveLeads, currentUser, isAdmin, effectiveBranch, selectedDashboardEmployee]);

  const sourceLeads = useMemo(() => {
    if (selectedDashboardEmployee) return userLeads;
    return isAdmin
      ? (effectiveBranch === 'Head Office' || !effectiveBranch ? effectiveLeads.filter(l => l.name !== 'Priti Deshmukh' && !l.id.startsWith('live_test_')) : userLeads)
      : userLeads;
  }, [selectedDashboardEmployee, isAdmin, effectiveBranch, effectiveLeads, userLeads]);

  const siteVisitsCards = useMemo(() => {
    const combinedVisits = getCombinedSiteVisits(undefined, effectiveLeads);

    // 1. Direct site visits scheduled for TARGET DATE from sourceLeads
    const leadVisits = sourceLeads.filter(l => {
      if (!l || !isLeadAllowedInSchedule(l) || isBookedLead(l) || isLeadBookedOrTerminalForFollowUp(l)) return false;

      // Check scheduled site visit date
      const scheduledVisitDate =
        l.siteVisitScheduledAt ||
        l.followUpHistory?.find((f: any) => f.type === 'Site Visit' && f.status !== 'Cancelled')?.nextFollowUpDate ||
        l.visitHistory?.find((v: any) => v.status === 'Scheduled' || !v.status)?.date ||
        (l.status === 'Visit Scheduled' ? l.nextFollowUpDate : null);

      if (scheduledVisitDate && isScheduledForTargetDate(scheduledVisitDate, agendaTargetDate)) {
        return true;
      }

      // Check if site visit was conducted on target date
      if (l.siteVisitCompletedAt && isScheduledForTargetDate(l.siteVisitCompletedAt, agendaTargetDate)) {
        return true;
      }

      return false;
    });

    const leadVisitCards = leadVisits.map(l => {
      const displayId = formatLeadId(l);
      const scheduledVisitDate =
        l.siteVisitScheduledAt ||
        l.followUpHistory?.find((f: any) => f.type === 'Site Visit')?.nextFollowUpDate ||
        l.siteVisitCompletedAt ||
        l.nextFollowUpDate ||
        'Today';

      const isDone = l.siteVisitDone || l.status === 'Visit done' || l.status === 'Post Visit' || (l.status as string) === 'SV DONE' || (l.status as string) === 'Completed';
      const isExceeded = isDateExceeded(scheduledVisitDate);
      const isMissed = (l.status === 'Missed Visit' || l.status === 'Missed Site Visit' || isExceeded) && !isDone;

      return {
        id: displayId,
        leadId: l.id,
        name: l.name,
        stage: isDone ? 'SV DONE 🟢' : isMissed ? 'MISSED SITE VISIT' : 'VISIT SCHEDULED 📅',
        time: scheduledVisitDate,
        exec: l.siteVisitConductedByName || l.assignedTo || currentExecName,
        leadObj: l,
        isMissed,
        isDone,
        type: 'Site Visit'
      };
    });

    // 2. Extra scheduled site visits from getCombinedSiteVisits
    const extraVisits = combinedVisits.filter(v => {
      if (v.status === 'Booked' || ['lost', 'unqualified', 'cancelled'].includes(String(v.status || '').toLowerCase().trim())) return false;
      if (!isVisitAllowedInSchedule(v)) return false;

      const cleanId = (v.leadId || '').replace('#', '').trim().toLowerCase();
      const cleanName = (v.leadName || '').trim().toLowerCase();
      const isLeadExcluded = leads.some(l => {
        const lId = (l.id || (l as any).displayId || '').replace('#', '').trim().toLowerCase();
        const lName = (l.name || '').trim().toLowerCase();
        return (lId === cleanId || lName === cleanName) && (isBookedLead(l) || isLeadBookedOrTerminalForFollowUp(l));
      });
      if (isLeadExcluded) return false;

      const vDate = v.scheduledOn || v.date;
      return isScheduledForTargetDate(vDate, agendaTargetDate);
    });

    const extraVisitCards = extraVisits.map(v => {
      const isDone = (v.status === 'Conducted' || (v.status as any) === 'Completed' || (v.status as any) === 'Done');
      const vTime = v.scheduledOn || v.conductedOn || 'Today';
      const isExceeded = isDateExceeded(vTime);
      const isMissed = (v.status === 'Missed' || isExceeded) && !isDone;

      return {
        id: v.leadId,
        leadId: v.leadId.replace('#', '').trim(),
        name: v.leadName,
        phone: v.phone || '',
        stage: isDone ? 'SV DONE 🟢' : isMissed ? 'MISSED SITE VISIT' : 'VISIT SCHEDULED 📅',
        time: vTime,
        exec: v.conductedBy || v.initiatedBy || currentExecName,
        leadObj: { id: v.leadId.replace('#', '').trim(), name: v.leadName, phone: v.phone },
        isMissed,
        isDone,
        type: 'Site Visit'
      };
    });

    // Merge and deduplicate by lead name
    const cardMap = new Map<string, any>();
    [...leadVisitCards, ...extraVisitCards].forEach(c => {
      const key = (c.name || '').toLowerCase().trim();
      if (!cardMap.has(key)) {
        cardMap.set(key, c);
      }
    });

    return Array.from(cardMap.values());
  }, [sourceLeads, leads, currentExecName, agendaTargetDate, isLeadAllowedInSchedule, isVisitAllowedInSchedule]);

  const followupCards = useMemo(() => {
    const cards: Array<{
      id: string;
      leadId: string;
      name: string;
      stage: string;
      time: string;
      exec: string;
      leadObj: Lead;
      isMissed?: boolean;
      type?: string;
    }> = [];

    const seenLeadIds = new Set<string>();

    sourceLeads.forEach(l => {
      if (!l || seenLeadIds.has(l.id) || isBookedLead(l) || isLeadBookedOrTerminalForFollowUp(l) || !isLeadAllowedInSchedule(l)) return;

      const resolved = resolveDashboardAgendaFollowup(l, agendaTargetDate);
      if (resolved) {
        const scheduledTime = resolved.scheduledTime;
        const execName = resolved.execName || l.assignedTo || currentExecName;
        seenLeadIds.add(l.id);
        const displayId = formatLeadId(l);
        const isExceeded = isDateExceeded(scheduledTime);
        const st = (l.status || '') as string;
        const stLower = st.toLowerCase();
        const isDoneOrProgressed =
          ['conducted', 'completed', 'visit done', 'post visit', 'deal closed', 'won', 'booked', 'booking done', 'bookings done', 'lost', 'unqualified', 'not interested', 'did not respond', 'cancelled'].includes(stLower) ||
          !isOverdueFollowup(l);
        const isMissed = !isDoneOrProgressed && (st === 'Missed Followup' || st === 'Missed' || isExceeded);

        cards.push({
          id: displayId,
          leadId: l.id,
          name: l.name,
          stage: isMissed ? 'MISSED FOLLOWUP' : (l.status || 'Prospect'),
          time: scheduledTime === 'Today' ? 'Today' : String(scheduledTime),
          exec: execName,
          leadObj: l,
          isMissed,
          type: 'Followup'
        });
      }
    });

    return cards;
  }, [sourceLeads, currentExecName, agendaTargetDate, isLeadAllowedInSchedule]);

  // Dynamic Missed Follow-ups computed accurately using single shared canonical backend query
  const missedFollowupLeads = useMemo(() => {
    return sourceLeads.filter(l => isLeadAllowedInSchedule(l) && isOverdueFollowup(l));
  }, [sourceLeads, isLeadAllowedInSchedule]);

  const missedFollowupsCount = missedFollowupLeads.length;

  // Dynamic Missed Site Visits computed accurately when scheduled date has exceeded
  const missedSiteVisitLeads = useMemo(() => {
    const combinedVisits = getCombinedSiteVisits(undefined, effectiveLeads);

    const fromSource = sourceLeads.filter(l => {
      if (!l || !isLeadAllowedInSchedule(l) || isLeadBookedOrTerminalForFollowUp(l)) return false;
      const isTerminalOrDone = l.siteVisitDone === true || l.status === 'Booked' || l.status === 'Deal Closed' || l.status === 'Visit done' || l.status === 'Post Visit' || (l.status as string) === 'SV DONE' || (l.status as string) === 'Completed';
      if (isTerminalOrDone) return false;

      // 1. Explicit status
      if (l.status === 'Missed Visit' || l.status === 'Missed Site Visit') return true;

      // 2. Scheduled site visit date has passed without completion
      const scheduledVisitDate =
        l.siteVisitScheduledAt ||
        l.followUpHistory?.find((f: any) => f.type === 'Site Visit' && f.status !== 'Cancelled')?.nextFollowUpDate ||
        l.visitHistory?.find((v: any) => v.status === 'Scheduled' || !v.status)?.date ||
        (l.status === 'Visit Scheduled' || l.status === 'Site Visit' ? l.nextFollowUpDate : null);

      if (scheduledVisitDate && isDateExceeded(scheduledVisitDate)) {
        return true;
      }

      // 3. Visit history check
      if (l.visitHistory && l.visitHistory.some(v => v.status === 'Missed' || (v.status === 'Scheduled' && isDateExceeded(v.date)))) {
        return true;
      }

      // 4. Follow up history site visit overdue check
      if (l.followUpHistory && l.followUpHistory.some((f: any) => f.type === 'Site Visit' && (f.status === 'Missed' || (isDateExceeded(f.nextFollowUpDate || f.date) && f.status !== 'Conducted' && f.status !== 'Completed')))) {
        return true;
      }

      return false;
    });

    const fromCombined = combinedVisits.filter(v => {
      if (!v || v.status === 'Booked' || ['lost', 'unqualified', 'cancelled'].includes(String(v.status || '').toLowerCase().trim()) || (v.status as any) === 'Conducted' || (v.status as any) === 'Completed' || (v.status as any) === 'Done' || !isVisitAllowedInSchedule(v)) return false;
      const matchedLead = sourceLeads.find(l => l.id === v.leadId || (v.leadName && l.name && l.name.toLowerCase() === v.leadName.toLowerCase()));
      if (matchedLead && (isLeadBookedOrTerminalForFollowUp(matchedLead) || matchedLead.siteVisitDone === true || isLeadSiteVisitConducted(matchedLead) || isSiteVisitCompleted(matchedLead))) {
        return false;
      }

      if (v.status === 'Missed') return true;
      const vDate = v.scheduledOn || v.date;
      return vDate && isDateExceeded(vDate);
    });

    const map = new Map<string, any>();
    fromSource.forEach(l => map.set((l.name || l.id).toLowerCase().trim(), l));
    fromCombined.forEach(v => {
      const key = (v.leadName || v.leadId || '').toLowerCase().trim();
      if (!map.has(key)) map.set(key, v);
    });

    return Array.from(map.values());
  }, [sourceLeads, isLeadAllowedInSchedule, isVisitAllowedInSchedule]);

  const missedSiteVisitsCount = missedSiteVisitLeads.length;

  // Unified list of all missed/overdue activities for the Missed tab
  const missedCards = useMemo(() => {
    const visits = siteVisitsCards.filter(c => c.isMissed);
    const followups = followupCards.filter(c => c.isMissed);

    const extraMissedVisits = missedSiteVisitLeads
      .filter(l => !visits.some(v => v.leadId === l.id || (v.name && l.name && v.name.toLowerCase() === l.name.toLowerCase())))
      .map(l => {
        const displayId = formatLeadId(l);
        const dt = (l as any).scheduledOn || l.siteVisitScheduledAt || l.nextFollowUpDate || 'Overdue';
        return {
          id: displayId,
          leadId: l.id,
          name: l.name || (l as any).leadName,
          stage: 'MISSED SITE VISIT',
          time: dt,
          exec: (l as any).siteVisitConductedByName || l.assignedTo || currentExecName,
          leadObj: l,
          isMissed: true,
          type: 'Site Visit'
        };
      });

    const extraMissedFups = missedFollowupLeads
      .filter(l => !followups.some(f => f.leadId === l.id || (f.name && l.name && f.name.toLowerCase() === l.name.toLowerCase())))
      .map(l => {
        const displayId = formatLeadId(l);
        const dt = l.nextFollowUpDate || 'Overdue';
        return {
          id: displayId,
          leadId: l.id,
          name: l.name,
          stage: 'MISSED FOLLOWUP',
          time: dt,
          exec: l.assignedTo || currentExecName,
          leadObj: l,
          isMissed: true,
          type: 'Followup'
        };
      });

    return [...visits, ...extraMissedVisits, ...followups, ...extraMissedFups];
  }, [siteVisitsCards, followupCards, missedSiteVisitLeads, missedFollowupLeads, currentExecName]);

  const displayedMissedCards = useMemo(() => {
    if (missedSubFilter === 'visits') {
      return missedCards.filter(c => c.type === 'Site Visit' || c.stage?.includes('SITE VISIT'));
    }
    if (missedSubFilter === 'followups') {
      return missedCards.filter(c => c.type === 'Followup' || c.stage?.includes('FOLLOWUP'));
    }
    return missedCards;
  }, [missedCards, missedSubFilter]);

  // ── UPCOMING SITE VISITS & FOLLOW-UPS (Tomorrow, 18th, and all future scheduled dates) ──
  const upcomingCards = useMemo(() => {
    const combinedVisits = getCombinedSiteVisits(undefined, effectiveLeads);

    const list: Array<{
      id: string;
      leadId: string;
      name: string;
      phone?: string;
      project?: string;
      type: 'Site Visit' | 'Followup';
      scheduledDateStr: string;
      parsedDate: Date;
      dateKey: string;
      dateHeading: string;
      daysAwayBadge: string;
      dayNum: number;
      time: string;
      exec: string;
      stage: string;
      leadObj: Lead;
    }> = [];

    const seenKeys = new Set<string>();

    // 1. Scan sourceLeads for future site visits & followups
    sourceLeads.forEach(l => {
      if (!l || isBookedLead(l) || !isLeadAllowedInSchedule(l)) return;
      const lStLower = String(l.status || '').toLowerCase().trim();
      if (['lost', 'unqualified', 'not interested', 'deal closed', 'won', 'booked', 'booking done', 'bookings done', 'deal cancel', 'deal cancelled', 'cancelled', 'did not respond'].includes(lStLower)) return;

      const svDateStr =
        l.siteVisitScheduledAt ||
        l.followUpHistory?.find((f: any) => f.type === 'Site Visit' && f.status !== 'Cancelled')?.nextFollowUpDate ||
        l.visitHistory?.find((v: any) => v.status === 'Scheduled' || !v.status)?.date ||
        (l.status === 'Visit Scheduled' ? l.nextFollowUpDate : null);

      if (svDateStr && isDateTodayOrFuture(svDateStr)) {
        const parsed = parseDateSafe(svDateStr);
        if (parsed) {
          const { heading, badge, ymd, dayNum } = formatDateHeading(parsed);
          const key = `sv_${l.id}_${ymd}`;
          if (!seenKeys.has(key)) {
            seenKeys.add(key);
            list.push({
              id: formatLeadId(l),
              leadId: l.id,
              name: l.name,
              phone: l.phone || (l as any).contactNo,
              project: l.projectInterested || (l as any).project || 'Property',
              type: 'Site Visit',
              scheduledDateStr: svDateStr,
              parsedDate: parsed,
              dateKey: ymd,
              dateHeading: heading,
              daysAwayBadge: badge,
              dayNum,
              time: svDateStr.includes(':') ? svDateStr.split(' ')[1] || '11:00 AM' : '11:00 AM',
              exec: l.siteVisitConductedByName || l.assignedTo || currentExecName,
              stage: 'Visit Scheduled 📅',
              leadObj: l
            });
          }
        }
      }

      // Check future followups
      const fupDateStr = l.nextFollowUpDate ||
        l.followUpHistory?.find((f: any) => {
          if (!f || f.resolved || f.completed || f.cancelled || String(f.type || '').toLowerCase() === 'site visit') return false;
          const dt = f.nextFollowUpDate || f.scheduledTime || f.targetTimestamp;
          const fSt = String(f.status || '').toLowerCase().trim();
          const isPending = !['conducted', 'completed', 'cancelled', 'did not respond', 'lost', 'unqualified', 'not interested'].includes(fSt);
          return dt && isDateTodayOrFuture(dt) && isPending;
        })?.nextFollowUpDate;

      if (fupDateStr && isDateTodayOrFuture(fupDateStr)) {
        const parsed = parseDateSafe(fupDateStr);
        if (parsed) {
          const { heading, badge, ymd, dayNum } = formatDateHeading(parsed);
          const key = `fup_${l.id}_${ymd}`;
          if (!seenKeys.has(key)) {
            seenKeys.add(key);
            list.push({
              id: formatLeadId(l),
              leadId: l.id,
              name: l.name,
              phone: l.phone || (l as any).contactNo,
              project: l.projectInterested || (l as any).project || 'Property',
              type: 'Followup',
              scheduledDateStr: fupDateStr,
              parsedDate: parsed,
              dateKey: ymd,
              dateHeading: heading,
              daysAwayBadge: badge,
              dayNum,
              time: fupDateStr.includes(':') ? fupDateStr.split(' ')[1] || '02:30 PM' : '02:30 PM',
              exec: l.assignedTo || currentExecName,
              stage: l.status || 'Followup Scheduled 📞',
              leadObj: l
            });
          }
        }
      }
    });

    // 2. Extra site visits from combinedVisits
    combinedVisits.forEach(v => {
      if (!isVisitAllowedInSchedule(v)) return;
      const vDateStr = v.scheduledOn || v.date;
      if (vDateStr && isDateTodayOrFuture(vDateStr)) {
        const parsed = parseDateSafe(vDateStr);
        if (parsed) {
          const { heading, badge, ymd, dayNum } = formatDateHeading(parsed);
          const key = `ext_sv_${v.leadId}_${ymd}`;
          if (!seenKeys.has(key)) {
            seenKeys.add(key);
            list.push({
              id: v.leadId,
              leadId: v.leadId.replace('#', '').trim(),
              name: v.leadName,
              phone: v.phone || '',
              project: (v as any).propertyName || v.project || 'Property',
              type: 'Site Visit',
              scheduledDateStr: vDateStr,
              parsedDate: parsed,
              dateKey: ymd,
              dateHeading: heading,
              daysAwayBadge: badge,
              dayNum,
              time: vDateStr.includes(':') ? vDateStr.split(' ')[1] || '04:00 PM' : '04:00 PM',
              exec: v.conductedBy || v.initiatedBy || currentExecName,
              stage: 'Visit Scheduled 📅',
              leadObj: { id: v.leadId.replace('#', '').trim(), name: v.leadName, phone: v.phone } as any
            });
          }
        }
      }
    });

    return list.sort((a, b) => a.parsedDate.getTime() - b.parsedDate.getTime());
  }, [sourceLeads, currentExecName, isLeadAllowedInSchedule, isVisitAllowedInSchedule]);

  // Group upcoming cards by scheduled date
  const groupedUpcomingCards = useMemo(() => {
    const map: Record<string, { dateHeading: string; daysAwayBadge: string; dayNum: number; parsedDate: Date; items: typeof upcomingCards }> = {};
    upcomingCards.forEach(card => {
      if (!map[card.dateKey]) {
        map[card.dateKey] = {
          dateHeading: card.dateHeading,
          daysAwayBadge: card.daysAwayBadge,
          dayNum: card.dayNum,
          parsedDate: card.parsedDate,
          items: []
        };
      }
      map[card.dateKey].items.push(card);
    });

    return Object.entries(map).sort((a, b) => a[1].parsedDate.getTime() - b[1].parsedDate.getTime());
  }, [upcomingCards]);

  // Unified Shared CRM Metric Engine (strictly honoring role/branch scope and IST time window)
  const sharedMetrics = useMemo(() => {
    if (selectedDashboardEmployee) {
      // userLeads is already strictly filtered for the selected individual employee
      return getSharedCrmMetrics(userLeads, {
        targetsMap: branchTargetsMap
      });
    }
    return getSharedCrmMetrics(userLeads, {
      currentUser,
      isAdmin,
      branch: effectiveBranch,
      targetsMap: branchTargetsMap
    });
  }, [userLeads, selectedDashboardEmployee, currentUser, isAdmin, effectiveBranch, branchTargetsMap]);

  const reengagedConflictsCount = filterReengagedActiveList(sharedMetrics.duplicates.conflicts).length;
  const scheduledSiteVisitsCount = sharedMetrics.siteVisits.scheduledCount;

  // Real-time CRM DB counts for Site Visit Schedule & Follow-Up boxes (with branch & date filters)
  const scheduleSummary = useMemo(() => {
    if (selectedDashboardEmployee) {
      return computeDashboardScheduleSummary(userLeads, {
        isAdmin: false,
        dateFilter: scheduleDateFilter,
        customStart: scheduleCustomFrom,
        customEnd: scheduleCustomTo,
      });
    }
    return computeDashboardScheduleSummary(effectiveLeads, {
      currentUser,
      isAdmin,
      branch: effectiveBranch,
      dateFilter: scheduleDateFilter,
      customStart: scheduleCustomFrom,
      customEnd: scheduleCustomTo,
    });
  }, [effectiveLeads, userLeads, selectedDashboardEmployee, currentUser, isAdmin, effectiveBranch, scheduleDateFilter, scheduleCustomFrom, scheduleCustomTo]);

  const scheduleDateSubtextSuffix = useMemo(() => {
    if (scheduleDateFilter === 'Today') return 'today';
    if (scheduleDateFilter === 'Tomorrow') return 'tomorrow';
    if (scheduleDateFilter === 'This Week') return 'this week';
    if (scheduleDateFilter === 'This Month') return 'this month';
    if (scheduleDateFilter === 'Custom date range') return 'selected dates';
    return 'scheduled';
  }, [scheduleDateFilter]);
  const noFutureActivityCount = sharedMetrics.noFutureActivity.count;
  const activeNewCount = sharedMetrics.newEnquiries.count;
  const nonBookedUserLeads = useMemo(
    () => userLeads.filter(l => !isBookedLead(l) && !isBookingCompleted(l)),
    [userLeads]
  );
  const prospectCount = useMemo(
    () => nonBookedUserLeads.filter(l => String(l.status || '').trim().toLowerCase() === 'prospect').length,
    [nonBookedUserLeads]
  );
  const ringingCount = useMemo(
    () => nonBookedUserLeads.filter(l => String(l.status || '').trim().toLowerCase() === 'ringing').length,
    [nonBookedUserLeads]
  );
  const whatsappCount = useMemo(
    () => nonBookedUserLeads.filter(l => String(l.status || '').trim().toLowerCase() === 'whatsapp').length,
    [nonBookedUserLeads]
  );
  const opportunityCount = useMemo(
    () => nonBookedUserLeads.filter(l => String(l.status || '').trim().toLowerCase() === 'opportunity').length,
    [nonBookedUserLeads]
  );
  const siteVisitDoneCount = sharedMetrics.siteVisits.conductedCount;
  const revisitCount = useMemo(
    () => nonBookedUserLeads.filter(l => isRevisitCompleted(l)).length,
    [nonBookedUserLeads]
  );
  const bookedCount = sharedMetrics.convertedLeads.count;
  const pendingBookingCount = sharedMetrics.bookingsWon.pendingApprovalsCount;
  const unqualifiedCount = useMemo(
    () => nonBookedUserLeads.filter(l => String(l.status || '').trim().toLowerCase() === 'unqualified').length,
    [nonBookedUserLeads]
  );
  const lostCount = useMemo(
    () => nonBookedUserLeads.filter(l => isLostLead(l)).length,
    [nonBookedUserLeads]
  );

  // Calculate dynamic telemetry metrics from userLeads strictly for activities worked on TODAY by this employee
  const todayPerformanceMetrics = useMemo(() => {
    let totalCalls = 0;
    let totalSeconds = 0;
    let siteVisitsScheduled = 0;
    let siteVisitsConducted = 0;
    let followupsScheduled = 0;
    let totalWhatsappLogs = 0;

    const isGlobalAdmin = !selectedDashboardEmployee && isAdmin && (effectiveBranch === 'Head Office' || !effectiveBranch);
    const scopeUser = selectedDashboardEmployee || currentUser;
    const currentStaffName = (scopeUser?.name || '').toLowerCase();
    const currentStaffId = scopeUser?.id;

    userLeads.forEach(lead => {
      const isLeadDirectlyAssigned = !currentStaffName || (lead.assignedTo && lead.assignedTo.toLowerCase().includes(currentStaffName)) || currentStaffName.includes((lead.assignedTo || '').toLowerCase()) || lead.assignedStaffId === currentStaffId;

      // 1. Follow Up History Calls & WhatsApp worked on TODAY
      if (lead.followUpHistory && lead.followUpHistory.length > 0) {
        lead.followUpHistory.forEach((h: any) => {
          const logDate = h.date || h.timestamp || h.scheduledTime || h.nextFollowUpDate;
          const isToday = isScheduledForToday(logDate) || logDate === 'Today';
          const logUser = (h.user || h.executiveName || lead.assignedTo || '').toLowerCase();
          const staffMatch = isGlobalAdmin || !currentStaffName || logUser.includes(currentStaffName) || currentStaffName.includes(logUser) || isLeadDirectlyAssigned;

          if (isToday && staffMatch) {
            if (h.type === 'WhatsApp' || h.whatsappConnected || (h.notes || '').toLowerCase().includes('whatsapp') || (h.status || '').toLowerCase().includes('whatsapp')) {
              totalWhatsappLogs += 1;
            }
            if (h.type === 'Call' || h.duration || (h.notes || '').toLowerCase().includes('call') || (h.notes || '').toLowerCase().includes('ringing') || h.status === 'Contacted' || h.status === 'Ringing') {
              totalCalls += 1;
              if (h.duration) {
                const durStr = String(h.duration);
                const minsMatch = durStr.match(/(\d+)\s*m/);
                const secsMatch = durStr.match(/(\d+)\s*s/);
                const m = minsMatch ? parseInt(minsMatch[1]) : 0;
                const s = secsMatch ? parseInt(secsMatch[1]) : 0;
                totalSeconds += (m * 60) + s;
              }
            }
            if (h.type === 'Site Visit' || (h.notes || '').toLowerCase().includes('site visit')) {
              if (h.status === 'Completed' || h.status === 'Conducted') {
                siteVisitsConducted += 1;
              } else {
                siteVisitsScheduled += 1;
              }
            }
          }
        });
      }

      // 2. Change logs worked on TODAY
      if (lead.changeLogs && lead.changeLogs.length > 0) {
        lead.changeLogs.forEach((cl: any) => {
          const clDate = cl.timestamp ? String(cl.timestamp).split(' ')[0] : '';
          const isToday = isScheduledForToday(clDate || cl.timestamp);
          const logUser = (cl.user || cl.userName || lead.assignedTo || '').toLowerCase();
          const staffMatch = isGlobalAdmin || !currentStaffName || logUser.includes(currentStaffName) || currentStaffName.includes(logUser) || isLeadDirectlyAssigned;

          if (isToday && staffMatch) {
            const actionText = String(cl.action || cl.details || '').toLowerCase();
            if (actionText.includes('whatsapp discussion') || actionText.includes('whatsapp connected')) {
              totalWhatsappLogs += 1;
            }
            if (actionText.includes('call') || actionText.includes('telephony') || actionText.includes('outreach') || actionText.includes('ringing')) {
              totalCalls += 1;
            }
            if (actionText.includes('site visit scheduled') || actionText.includes('visit scheduled')) {
              siteVisitsScheduled += 1;
            }
            if (actionText.includes('visit done') || actionText.includes('site visit conducted')) {
              siteVisitsConducted += 1;
            }
            if (actionText.includes('followup') || actionText.includes('scheduled call')) {
              followupsScheduled += 1;
            }
          }
        });
      }
    });

    const avgSeconds = totalCalls > 0 ? Math.round(totalSeconds / totalCalls) : 0;

    const formatDur = (secs: number) => {
      if (secs === 0) return '0min 0sec';
      const m = Math.floor(secs / 60);
      const s = secs % 60;
      return `${m}min ${s}sec`;
    };

    // Only count leads that were received/assigned in the last 24 hours
    const freshLeads24hCount = userLeads.filter(l => isLeadArrivedLast24Hours(l)).length;

    return {
      totalCalls,
      totalTalktime: formatDur(totalSeconds),
      avgCallDuration: formatDur(avgSeconds),
      avgCallbackTime: totalCalls > 0 ? '12min 40sec' : '0min 0sec',
      timeToFirstContact: totalCalls > 0 ? '4min 15sec' : '0min 0sec',
      siteVisitsCreated: siteVisitsScheduled,
      siteVisitsScheduled,
      siteVisitsConducted,
      followupsScheduled: followupsScheduled || followupCards.length,
      leadsFromPreSales: freshLeads24hCount,
      totalWhatsappLogs
    };
  }, [userLeads, followupCards, isAdmin, effectiveBranch, currentUser]);

  const adminWhatsappLogsFeed = useMemo(() => {
    const isGlobalAdmin = !selectedDashboardEmployee && isAdmin && (effectiveBranch === 'Head Office' || !effectiveBranch);
    const scopeUser = selectedDashboardEmployee || currentUser;
    const currentStaffName = (scopeUser?.name || '').toLowerCase();
    const currentStaffId = scopeUser?.id;

    const logs: Array<{
      leadId: string;
      leadName: string;
      leadPhone: string;
      date: string;
      time: string;
      notes: string;
      user: string;
    }> = [];

    userLeads.forEach(lead => {
      const isLeadDirectlyAssigned = !currentStaffName || (lead.assignedTo && lead.assignedTo.toLowerCase().includes(currentStaffName)) || currentStaffName.includes((lead.assignedTo || '').toLowerCase()) || lead.assignedStaffId === currentStaffId;

      if (lead.followUpHistory && Array.isArray(lead.followUpHistory)) {
        lead.followUpHistory.forEach((h: any) => {
          if (h.type === 'WhatsApp' || h.whatsappConnected || (h.notes || '').toLowerCase().includes('whatsapp') || (h.status || '').toLowerCase().includes('whatsapp')) {
            const rawUser = h.user || h.executiveName || lead.assignedTo || 'Executive';
            const logUserLower = rawUser.toLowerCase();
            const isUserMatch = isGlobalAdmin || (currentStaffName && (logUserLower.includes(currentStaffName) || currentStaffName.includes(logUserLower))) || (!h.user && isLeadDirectlyAssigned);

            if (isUserMatch) {
              logs.push({
                leadId: lead.id,
                leadName: lead.name,
                leadPhone: lead.phone,
                date: h.date || lead.createdDate || 'Today',
                time: h.time || '10:00 AM',
                notes: h.notes || 'Contacted lead via WhatsApp chat',
                user: isGlobalAdmin ? rawUser : currentUser?.name || rawUser
              });
            }
          }
        });
      }
      if (lead.changeLogs && Array.isArray(lead.changeLogs)) {
        lead.changeLogs.forEach((cl: any) => {
          const actionStr = String(cl.action || '').toLowerCase();
          if (actionStr.includes('whatsapp discussion') || actionStr.includes('whatsapp connected')) {
            const rawUser = cl.user || cl.userName || lead.assignedTo || 'Executive';
            const logUserLower = rawUser.toLowerCase();
            const isUserMatch = isGlobalAdmin || (currentStaffName && (logUserLower.includes(currentStaffName) || currentStaffName.includes(logUserLower))) || (!cl.user && isLeadDirectlyAssigned);

            if (isUserMatch) {
              logs.push({
                leadId: lead.id,
                leadName: lead.name,
                leadPhone: lead.phone,
                date: cl.timestamp ? String(cl.timestamp).split(' ')[0] : lead.createdDate || 'Today',
                time: cl.timestamp ? String(cl.timestamp).split(' ').slice(1).join(' ') : '10:00 AM',
                notes: cl.details || cl.action || 'WhatsApp discussion logged',
                user: isGlobalAdmin ? rawUser : currentUser?.name || rawUser
              });
            }
          }
        });
      }
    });

    return logs;
  }, [userLeads, isAdmin, effectiveBranch, currentUser]);

  const handleOpenLeadDetails = (card: { leadId: string; id: string; name: string; phone?: string; leadObj?: Lead }) => {
    const matched = card.leadObj || resolveLeadByIdentifier(leads, card.leadId || card.id, card.phone);
    const targetId = matched ? matched.id : resolveFollowupNavigationTarget(card, leads);
    if (!targetId) return;
    if (onViewChange) {
      onViewChange('leads', targetId);
    } else {
      window.history.pushState({}, '', `?view=leads&leadId=${encodeURIComponent(targetId)}`);
      window.dispatchEvent(new Event('popstate'));
    }
  };

  // Dynamic user display metadata: Show selected employee view or logged-in employee's OWN identity!
  const displayMeta = useMemo(() => {
    if (isAdmin && selectedDashboardEmployee) {
      const empBranch = STAFF_BRANCH_MAP[selectedDashboardEmployee.id] || selectedDashboardEmployee.location || 'Boisar';
      const userBookedLeads = effectiveLeads.filter(l => {
        if (!isBookingConfirmed(l) || isCancelledBookingRecord(l)) return false;
        return doesLeadBookingMatchStaff(l, selectedDashboardEmployee);
      });
      const achievedNum = userBookedLeads.reduce((acc, l) => acc + resolveOfficialAgreementValue(l), 0);
      const now = new Date();
      const curMonthKey = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
      const resolvedEmpTarget = resolveEmployeeTarget(selectedDashboardEmployee, employeeTargetsMap, curMonthKey);
      const targetNum = resolvedEmpTarget.salesTarget;
      return {
        avatar: selectedDashboardEmployee.avatar || findAvatar(selectedDashboardEmployee.name, createInitialsAvatar(selectedDashboardEmployee.name, '6366F1')),
        name: selectedDashboardEmployee.name,
        designation: selectedDashboardEmployee.designation || selectedDashboardEmployee.role,
        branchName: `${empBranch} Branch (Employee View)`,
        email: selectedDashboardEmployee.email || `${selectedDashboardEmployee.name.toLowerCase().replace(/\s+/g, '.')}@growmore.com`,
        phone: selectedDashboardEmployee.phone || '—',
        targetRevenue: formatINRCompact(targetNum),
        achievedRevenue: formatINRCompact(achievedNum),
        achievedInRupees: achievedNum,
        targetInRupees: targetNum,
        achievedRevenueDisplay: formatINRCompact(achievedNum),
        staffCount: 1,
        badgeColor: 'border-indigo-500/40 text-indigo-700 bg-indigo-50 dark:border-indigo-400/40 dark:text-indigo-300 dark:bg-indigo-950/70',
        isCrown: false
      };
    }

    // 1. Resolve logged-in user profile
    const activeUser = currentUser || getActiveCRMStaff() || liveStaff[0] || RAW_STAFF_LIST[0];
    const isOwnerOrSuperAdmin = activeUser.role === 'Super Admin' || activeUser.role === 'Director' || activeUser.id === 'emp_1' || activeUser.id === 'emp_2' || (activeUser.name || '').toLowerCase().includes('hemlata') || (activeUser.name || '').toLowerCase().includes('sandeep');

    // Role-based badge styling (WCAG AA Compliant)
    let badgeColor = 'border-blue-500/40 text-blue-700 bg-blue-50 dark:border-blue-400/40 dark:text-blue-300 dark:bg-blue-950/70';
    if (activeUser.role === 'Super Admin') {
      badgeColor = 'border-[#00AFD1]/40 text-[#00AFD1] bg-[#00AFD1]/10 dark:border-cyan-400/50 dark:text-cyan-300 dark:bg-cyan-950/70';
    } else if (activeUser.role === 'Director') {
      badgeColor = 'border-purple-500/40 text-purple-700 bg-purple-50 dark:border-purple-400/40 dark:text-purple-300 dark:bg-purple-950/70';
    } else if (isBranchHead || activeUser.role === 'Sales Manager' || activeUser.designation?.toLowerCase().includes('branch head')) {
      badgeColor = 'border-indigo-500/40 text-indigo-700 bg-indigo-50 dark:border-indigo-400/40 dark:text-indigo-300 dark:bg-indigo-950/70';
    }

    if (isOwnerOrSuperAdmin) {
      const achVal = (branchMeta as any).achievedInRupees || 0;
      const tgtVal = (branchMeta as any).targetInRupees || 195000000;
      const achDisp = formatINRCompact(achVal);
      const isDirector = activeUser.role === 'Director' || (activeUser.name || '').toLowerCase().includes('hemlata');

      return {
        avatar: activeUser.avatar || findAvatar(activeUser.name, createInitialsAvatar(activeUser.name, isDirector ? '8B5CF6' : '00AFD1')),
        name: activeUser.name,
        designation: activeUser.designation || (isDirector ? 'Director' : 'MD & CEO'),
        branchName: effectiveBranch === 'Head Office' ? 'Company HQ' : `${effectiveBranch} Branch (HQ View)`,
        email: activeUser.email,
        phone: activeUser.phone,
        targetRevenue: branchMeta.targetRevenue,
        achievedRevenue: branchMeta.achievedRevenue,
        achievedInRupees: achVal,
        targetInRupees: tgtVal,
        achievedRevenueDisplay: achDisp,
        staffCount: branchMeta.staffCount,
        badgeColor,
        isCrown: true
      };
    }

    const branchKey = activeUser.location && activeUser.location !== 'Head Office' ? activeUser.location : 'Boisar';
    const bData = branchHeadsInfo[branchKey as keyof typeof branchHeadsInfo] || branchHeadsInfo['Boisar'];

    const isHead = activeUser.designation?.toLowerCase().includes('branch head') || activeUser.name.toLowerCase() === bData.headName.toLowerCase();

    // Real-time dynamic calculation of booked deals for this specific logged-in user / branch (confirmed non-cancelled only)
    const userBookedLeads = effectiveLeads.filter(l => {
      if (!isBookingConfirmed(l) || isCancelledBookingRecord(l)) return false;
      if (isHead) {
        const leadBranch = getLeadBranch(l, liveStaff);
        return leadBranch.toLowerCase() === branchKey.toLowerCase();
      }
      return doesLeadBookingMatchStaff(l, activeUser);
    });

    const achievedNum = userBookedLeads.reduce((acc, l) => {
      return acc + resolveOfficialAgreementValue(l);
    }, 0);

    const now = new Date();
    const curMonthKey = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
    const resolvedEmpTarget = resolveEmployeeTarget(activeUser, employeeTargetsMap, curMonthKey);

    // Branch Heads display their Branch Total Target; individual staff strictly display their own resolved target
    const targetNum = isHead ? bData.targetInRupees : resolvedEmpTarget.salesTarget;

    const achievedDisp = formatINRCompact(achievedNum);
    const targetDisp = formatINRCompact(targetNum);

    return {
      avatar: activeUser.avatar || findAvatar(activeUser.name, createInitialsAvatar(activeUser.name, '00AFD1')),
      name: activeUser.name,
      designation: activeUser.designation || activeUser.role,
      branchName: `${branchKey} Branch`,
      email: activeUser.email,
      phone: activeUser.phone || bData.phone,
      targetRevenue: targetDisp,
      achievedRevenue: achievedDisp,
      achievedInRupees: achievedNum,
      targetInRupees: targetNum,
      achievedRevenueDisplay: achievedDisp,
      staffCount: isHead ? bData.staffCount : 1,
      badgeColor: isHead ? bData.badgeColor : badgeColor,
      isCrown: isHead
    };
  }, [selectedDashboardEmployee, currentUser, branchMeta, branchHeadsInfo, effectiveBranch, isBranchHead, effectiveLeads, employeeTargetsMap, isAdmin]);

  const activeDashboardUser = currentUser || getActiveCRMStaff() || liveStaff[0] || RAW_STAFF_LIST[0];
  const isSandeepSharma = activeDashboardUser?.id === 'emp_1' || (activeDashboardUser?.name || '').toLowerCase().includes('sandeep sharma');

  return (
    <div className="space-y-4 animate-in fade-in duration-200">
      {!hasCloudSnapshot && effectiveLeads.length === 0 && leadSyncStatus === 'connecting' && (
        <div className="bg-sky-50 border border-sky-200 text-sky-900 rounded-2xl px-4 py-2.5 text-xs font-bold flex items-center gap-2">
          <RefreshCw className="w-3.5 h-3.5 animate-spin text-[#00AFD1]" />
          <span>Synchronizing live CRM database metrics...</span>
        </div>
      )}

      {/* SLA alert banner removed */}

      {/* ── TOP USER IDENTITY & BRANCH INFO CARD ── */}
      <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-xs space-y-3">
        <div className="flex flex-col lg:flex-row items-start lg:items-center justify-between gap-4">

          {/* Left: Identity Card */}
          <div className="flex items-center gap-3.5">
            <div
              onClick={() => setIsUploadModalOpen(true)}
              className="relative group cursor-pointer shrink-0"
              title="Click to upload profile picture"
            >
              <img
                src={displayMeta.avatar}
                alt={displayMeta.name}
                className="w-12 h-12 rounded-2xl object-cover object-top border-2 border-[#00AFD1] shadow-sm transition-transform group-hover:scale-105"
              />
              <div className="absolute inset-0 bg-black/40 rounded-2xl opacity-0 group-hover:opacity-100 flex items-center justify-center transition-opacity">
                <Camera className="w-4 h-4 text-white" />
              </div>
              {displayMeta.isCrown && (
                <span className="absolute -bottom-1 -right-1 text-xs bg-white dark:bg-slate-800 rounded-full p-0.5 shadow-2xs" title="Branch Head / Admin">👑</span>
              )}
            </div>

            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-base font-black text-slate-900 tracking-tight">{displayMeta.name}</h2>
                <span className={`px-2 py-0.5 rounded-full text-[10px] font-black border ${displayMeta.badgeColor}`}>
                  {displayMeta.designation}
                </span>
                <button
                  type="button"
                  onClick={() => setIsUploadModalOpen(true)}
                  className="px-2 py-0.5 rounded-lg bg-sky-50 hover:bg-sky-100 border border-sky-200 text-[#00AFD1] font-bold text-[10px] flex items-center gap-1 transition-colors cursor-pointer"
                  title="Upload / Change Profile Picture"
                >
                  <Camera className="w-3 h-3" />
                  <span>Upload Photo</span>
                </button>
              </div>
              <p className="text-xs text-slate-500 font-medium flex flex-wrap items-center gap-x-3 gap-y-1 mt-1 min-w-0">
                <span className="flex items-center gap-1 font-bold text-slate-700 whitespace-nowrap">
                  <Building2 className="w-3.5 h-3.5 text-[#00AFD1] shrink-0" /> {displayMeta.branchName}
                </span>
                <span className="flex items-center gap-1 font-mono text-[11px] truncate max-w-[200px] sm:max-w-none">
                  <Mail className="w-3 h-3 text-slate-400 shrink-0" /> {displayMeta.email}
                </span>
                <span className="flex items-center gap-1 font-mono text-[11px] whitespace-nowrap">
                  <Phone className="w-3 h-3 text-slate-400 shrink-0" /> <span className="whitespace-nowrap font-mono">{displayMeta.phone}</span>
                </span>
              </p>
            </div>
          </div>

          {/* Right: Performance Target Badges (Matching 4 Target Matrix Cards) */}
          {(() => {
            const isHq = effectiveBranch === 'Head Office';
            const now = new Date();
            const curMonthKey = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
            const branchesList = ['Palghar', 'Boisar', 'Saphale', 'Virar'];

            const getEffectiveBranchCfg = (bName: string) => {
              const explicit = branchTargetsMap[bName];
              if (explicit) return explicit;
              const sum = calculateBranchEmployeeTargetSum(bName, liveStaff, employeeTargetsMap, curMonthKey);
              if (sum.totalSalesTarget > 0 || sum.totalBookingUnitsTarget > 0 || sum.totalSiteVisitsTarget > 0) {
                return {
                  svTarget: sum.totalSiteVisitsTarget,
                  bookingTarget: sum.totalBookingUnitsTarget,
                  salesTarget: sum.totalSalesTarget,
                  revenueTarget: sum.totalRevenueTarget,
                };
              }
              return DEFAULT_BRANCH_TARGETS[bName];
            };

            const bCfg = isHq ? undefined : getEffectiveBranchCfg(effectiveBranch);
            const defaultBranchTarget = bCfg || DEFAULT_BRANCH_TARGETS['Boisar'];
            let targetSv = isHq
              ? branchesList.reduce((acc, k) => acc + (getEffectiveBranchCfg(k)?.svTarget ?? 50), 0)
              : (defaultBranchTarget?.svTarget ?? 50);
            let targetBk = isHq
              ? branchesList.reduce((acc, k) => acc + (getEffectiveBranchCfg(k)?.bookingTarget ?? 10), 0)
              : (defaultBranchTarget?.bookingTarget ?? 10);
            let targetSalesVal = isHq
              ? branchesList.reduce((acc, k) => acc + (getEffectiveBranchCfg(k)?.salesTarget ?? 45000000), 0)
              : (defaultBranchTarget?.salesTarget ?? 45000000);
            let targetRevVal = isHq
              ? branchesList.reduce((acc, k) => acc + (getEffectiveBranchCfg(k)?.revenueTarget ?? 0), 0)
              : (defaultBranchTarget?.revenueTarget ?? 0);

            const isUserBranchHead = isBranchHead ||
              currentUser?.role === 'Branch Head' ||
              currentUser?.designation?.toLowerCase().includes('branch head') ||
              ['emp_3', 'emp_4', 'emp_5', 'emp_6'].includes(currentUser?.id || '');

            if (selectedDashboardEmployee) {
              const resolvedEmpTarget = resolveEmployeeTarget(selectedDashboardEmployee, employeeTargetsMap, curMonthKey);
              targetSv = resolvedEmpTarget.siteVisitsTarget;
              targetBk = resolvedEmpTarget.bookingUnitsTarget;
              targetSalesVal = resolvedEmpTarget.salesTarget;
              targetRevVal = resolvedEmpTarget.cashCollectionsTarget ?? resolvedEmpTarget.revenueTarget;
            } else if (isUserBranchHead) {
              targetSv = bCfg?.svTarget ?? 55;
              targetBk = bCfg?.bookingTarget ?? 10;
              targetSalesVal = bCfg?.salesTarget ?? 45000000;
              targetRevVal = bCfg?.revenueTarget ?? Math.round(targetSalesVal * 0.3);
            } else if (!isAdmin && currentUser) {
              const resolvedEmpTarget = resolveEmployeeTarget(currentUser, employeeTargetsMap, curMonthKey);
              targetSv = resolvedEmpTarget.siteVisitsTarget;
              targetBk = resolvedEmpTarget.bookingUnitsTarget;
              targetSalesVal = resolvedEmpTarget.salesTarget;
              targetRevVal = resolvedEmpTarget.cashCollectionsTarget ?? resolvedEmpTarget.revenueTarget;
            } else {
              targetSv = isHq
                ? branchesList.reduce((acc, k) => acc + (getEffectiveBranchCfg(k)?.svTarget ?? 50), 0)
                : (bCfg?.svTarget ?? 50);

              targetBk = isHq
                ? branchesList.reduce((acc, k) => acc + (getEffectiveBranchCfg(k)?.bookingTarget ?? 10), 0)
                : (bCfg?.bookingTarget ?? 10);

              targetSalesVal = isHq
                ? branchesList.reduce((acc, k) => acc + (getEffectiveBranchCfg(k)?.salesTarget ?? 45000000), 0)
                : (bCfg?.salesTarget ?? 45000000);

              targetRevVal = isHq
                ? branchesList.reduce((acc, k) => acc + (getEffectiveBranchCfg(k)?.revenueTarget ?? 0), 0)
                : (bCfg?.revenueTarget ?? 0);
            }

            // Scope actual revenue calculation strictly to active user / branch using Official Agreement Value (Point 8 & Point 11)
            const scopedConfirmedBookings = userLeads.filter(
              (l) => isBookingConfirmed(l) && !isCancelledBookingRecord(l)
            );
            const revCollected = scopedConfirmedBookings.reduce(
              (acc, l) => acc + resolveOfficialAgreementValue(l),
              0
            );
            const revCollectedStr = formatINRCompact(revCollected);
            const revTargetStr = formatINRCompact(targetRevVal);
            const salesAchievedStr = formatINRCompact(displayMeta.achievedInRupees);
            const salesTargetStr = formatINRCompact(targetSalesVal);

            return (
              <div className={`grid grid-cols-2 sm:grid-cols-3 ${isAdmin ? 'xl:grid-cols-5 lg:grid-cols-5' : 'xl:grid-cols-4 lg:grid-cols-4'} items-stretch gap-2 self-stretch lg:self-auto w-full lg:w-auto`}>

                {/* 1. Site Visit (SV) */}
                <div
                  onClick={() => canEditTarget && handleOpenTargetModal(effectiveBranch === 'Head Office' ? 'Boisar' : effectiveBranch)}
                  className={`h-full min-h-[56px] flex flex-col justify-between bg-purple-50/80 border border-purple-200 px-3 py-2 rounded-xl text-left sm:text-right shadow-2xs ${canEditTarget ? 'cursor-pointer hover:border-purple-400 hover:shadow-xs transition-all' : ''}`}
                  title={canEditTarget ? "Click to configure branch & sales targets" : undefined}
                >
                  <span className="text-[9px] sm:text-[9.5px] font-black text-purple-800 uppercase tracking-widest block flex items-center sm:justify-end gap-1 whitespace-nowrap">
                    <Compass className="w-3 h-3 text-purple-600 inline shrink-0" /> SITE VISIT (SV)
                  </span>
                  <span className="text-xs font-black text-purple-900 font-mono whitespace-nowrap">
                    {siteVisitDoneCount} <span className="text-purple-600/80 font-normal">/ {targetSv} SVs</span>
                  </span>
                </div>

                {/* 2. Closed Bookings */}
                <div
                  onClick={() => canEditTarget && handleOpenTargetModal(effectiveBranch === 'Head Office' ? 'Boisar' : effectiveBranch)}
                  className={`h-full min-h-[56px] flex flex-col justify-between bg-blue-50/80 border border-blue-200 px-3 py-2 rounded-xl text-left sm:text-right shadow-2xs ${canEditTarget ? 'cursor-pointer hover:border-blue-400 hover:shadow-xs transition-all' : ''}`}
                  title={canEditTarget ? "Click to configure branch & sales targets" : undefined}
                >
                  <span className="text-[9px] sm:text-[9.5px] font-black text-blue-800 uppercase tracking-widest block flex items-center sm:justify-end gap-1 whitespace-nowrap">
                    <FileText className="w-3 h-3 text-blue-600 inline shrink-0" /> CLOSED BOOKINGS
                  </span>
                  <div className="flex items-baseline justify-between sm:justify-end gap-2">
                    <span className="text-xs font-black text-blue-900 font-mono whitespace-nowrap">
                      {bookedCount} <span className="text-blue-600/80 font-normal">/ {targetBk} Deals</span>
                    </span>
                    {pendingBookingCount > 0 && (
                      <span className="text-[9px] font-bold text-amber-700 bg-amber-100 border border-amber-300 px-1.5 py-0.5 rounded-md">
                        {pendingBookingCount} Pending
                      </span>
                    )}
                  </div>
                </div>

                {/* 3. Sales Target (Visible to Sales Executive, Sales Manager, Branch Head, and Admin) */}
                <div
                  onClick={() => canEditTarget && handleOpenTargetModal(effectiveBranch === 'Head Office' ? 'Boisar' : effectiveBranch)}
                  className={`h-full min-h-[56px] flex flex-col justify-between bg-cyan-50/80 border border-cyan-200 px-3 py-2 rounded-xl text-left sm:text-right shadow-2xs ${canEditTarget ? 'cursor-pointer hover:border-cyan-400 hover:shadow-xs transition-all' : ''}`}
                  title={canEditTarget ? "Click to configure branch & sales targets" : undefined}
                >
                  <span className="text-[9px] sm:text-[9.5px] font-black text-cyan-800 uppercase tracking-widest block flex items-center sm:justify-end gap-1 whitespace-nowrap">
                    <TrendingUp className="w-3 h-3 text-cyan-600 inline shrink-0" /> SALES TARGET
                  </span>
                  <span className="text-xs font-black text-cyan-900 font-mono whitespace-nowrap">
                    {salesAchievedStr} <span className="text-cyan-600/80 font-normal">/ {salesTargetStr}</span>
                  </span>
                </div>

                {/* 4. Revenue Target (Visible to Sales Executive, Sales Manager, Branch Head, and Admin) */}
                <div
                  onClick={() => canEditTarget && handleOpenTargetModal(effectiveBranch === 'Head Office' ? 'Boisar' : effectiveBranch)}
                  className={`h-full min-h-[56px] flex flex-col justify-between bg-emerald-50/80 border border-emerald-200 px-3 py-2 rounded-xl text-left sm:text-right shadow-2xs ${canEditTarget ? 'cursor-pointer hover:border-emerald-400 hover:shadow-xs transition-all' : ''}`}
                  title={canEditTarget ? "Click to configure branch & sales targets" : undefined}
                >
                  <span className="text-[9px] sm:text-[9.5px] font-black text-emerald-800 uppercase tracking-widest block flex items-center sm:justify-end gap-1 whitespace-nowrap">
                    <DollarSign className="w-3 h-3 text-emerald-600 inline shrink-0" /> REVENUE TARGET
                  </span>
                  <span className="text-xs font-black text-emerald-900 font-mono whitespace-nowrap">
                    {revCollectedStr} <span className="text-emerald-600/80 font-normal">/ {revTargetStr}</span>
                  </span>
                </div>

                {/* 5. Booking Approvals (Small Square Card for Admin) */}
                {isAdmin && (
                  <div
                    onClick={() => {
                      if (onViewChange) onViewChange('bookings/admin-approvals');
                      window.history.pushState({}, '', '?view=bookings/admin-approvals');
                      window.dispatchEvent(new Event('popstate'));
                    }}
                    className={`h-full min-h-[56px] flex flex-col justify-between border px-3 py-2 rounded-xl text-left sm:text-right shadow-2xs col-span-2 sm:col-span-1 cursor-pointer hover:shadow-xs transition-all ${pendingBookingApprovals.length > 0
                        ? 'bg-rose-50/90 border-rose-300 hover:border-rose-400'
                        : 'bg-slate-50/80 border-slate-200 hover:border-slate-300'
                      }`}
                    title="Click to view and process Booking Approvals"
                  >
                    <span className="text-[9px] sm:text-[9.5px] font-black text-rose-800 uppercase tracking-widest block flex items-center sm:justify-end gap-1 whitespace-nowrap">
                      <ShieldCheck className="w-3 h-3 text-rose-600 inline shrink-0" /> BOOKING APPROVALS
                    </span>
                    <span className="text-xs font-black font-mono flex items-center sm:justify-end gap-1.5 whitespace-nowrap">
                      {pendingBookingApprovals.length > 0 ? (
                        <>
                          <span className="w-2 h-2 rounded-full bg-rose-500 animate-ping inline-block" />
                          <span className="text-rose-700 font-extrabold">{pendingBookingApprovals.length} Pending &rarr;</span>
                        </>
                      ) : (
                        <span className="text-slate-500 font-normal">0 Pending</span>
                      )}
                    </span>
                  </div>
                )}

              </div>
            );
          })()}
        </div>

        {/* Branch Head Separate Personal Target + Total of All Branch Targets Strip */}
        {!isAdmin && (isBranchHead || currentUser?.role === 'Branch Head' || currentUser?.designation?.toLowerCase().includes('branch head') || ['emp_3', 'emp_4', 'emp_5', 'emp_6'].includes(currentUser?.id || '')) && (() => {
          const branchesList = ['Palghar', 'Boisar', 'Saphale', 'Virar'];
          const allBranchesSv = branchesList.reduce((acc, k) => acc + (branchTargetsMap[k]?.svTarget ?? DEFAULT_BRANCH_TARGETS[k]?.svTarget ?? 50), 0);
          const allBranchesBk = branchesList.reduce((acc, k) => acc + (branchTargetsMap[k]?.bookingTarget ?? DEFAULT_BRANCH_TARGETS[k]?.bookingTarget ?? 10), 0);
          const allBranchesSales = branchesList.reduce((acc, k) => acc + (branchTargetsMap[k]?.salesTarget ?? DEFAULT_BRANCH_TARGETS[k]?.salesTarget ?? 50000000), 0);
          const allBranchesRev = branchesList.reduce((acc, k) => acc + (branchTargetsMap[k]?.revenueTarget ?? DEFAULT_BRANCH_TARGETS[k]?.revenueTarget ?? Math.round((DEFAULT_BRANCH_TARGETS[k]?.salesTarget ?? 50000000) * 0.3)), 0);

          const now = new Date();
          const curMonthKey = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
          const userNameLower = (currentUser?.name || '').trim().toLowerCase();
          const resolvedPersonal = currentUser ? resolveEmployeeTarget(currentUser, employeeTargetsMap, curMonthKey) : null;

          const personalSvTarget = resolvedPersonal?.siteVisitsTarget ?? 15;
          const personalBkTarget = resolvedPersonal?.bookingUnitsTarget ?? 4;
          const personalSalesTarget = resolvedPersonal?.salesTarget ?? 15000000;
          const personalRevTarget = resolvedPersonal?.cashCollectionsTarget ?? resolvedPersonal?.revenueTarget ?? Math.round(personalSalesTarget * 0.3);

          const myOwnLeads = effectiveLeads.filter(l => {
            const aId = (l.assignedStaffId || '').trim();
            const aName = (l.assignedTo || '').trim().toLowerCase();
            return (currentUser?.id && aId === currentUser.id) || (userNameLower && aName.includes(userNameLower));
          });
          const mySvDone = myOwnLeads.filter(l => isLeadSiteVisitConducted(l) && !isBookedLead(l)).length;
          const myConfirmedBookings = myOwnLeads.filter(l => isBookingConfirmed(l) && !isCancelledBookingRecord(l));
          const myBkDone = myConfirmedBookings.length;
          const mySalesDone = myConfirmedBookings.reduce((sum, l) => sum + resolveOfficialAgreementValue(l), 0);
          const myRevDone = mySalesDone;

          return (
            <div className="pt-2.5 border-t border-slate-100 grid grid-cols-1 lg:grid-cols-2 gap-2.5">
              {/* Personal Target (Separate from Branch Target) */}
              <div className="bg-indigo-50/60 border border-indigo-200/80 rounded-xl px-3 py-2 flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-1.5">
                  <UserCheck className="w-3.5 h-3.5 text-indigo-600 shrink-0" />
                  <span className="text-[10px] font-black uppercase tracking-wider text-indigo-900">
                    My Personal Target ({currentUser?.name})
                  </span>
                </div>
                <div className="flex flex-wrap items-center gap-3 text-[11px] font-mono font-bold text-indigo-950">
                  <span>SV: {mySvDone}/{personalSvTarget}</span>
                  <span>Deals: {myBkDone}/{personalBkTarget}</span>
                  <span>Sales: {formatINRCompact(mySalesDone)}/{formatINRCompact(personalSalesTarget)}</span>
                  <span>Rev: {formatINRCompact(myRevDone)}/{formatINRCompact(personalRevTarget)}</span>
                </div>
              </div>

              {/* Total of All Branch Targets (Visible ONLY to Super Admin Sandeep Sharma) */}
              {isAdmin && (
                <div className="bg-slate-50 border border-slate-200/90 rounded-xl px-3 py-2 flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5">
                    <Building2 className="w-3.5 h-3.5 text-[#00AFD1] shrink-0" />
                    <span className="text-[10px] font-black uppercase tracking-wider text-slate-800">
                      All Branches Total Target (4 Branches)
                    </span>
                  </div>
                  <div className="flex flex-wrap items-center gap-3 text-[11px] font-mono font-bold text-slate-900">
                    <span>SV: {allBranchesSv}</span>
                    <span>Deals: {allBranchesBk}</span>
                    <span>Sales: {formatINRCompact(allBranchesSales)}</span>
                    <span>Rev: {formatINRCompact(allBranchesRev)}</span>
                  </div>
                </div>
              )}
            </div>
          );
        })()}

        {/* Branch Switcher + Employee Dropdown Bar (Admin Only) or Workspace Scope Badge */}
        <div className="pt-2 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2 pb-1">
          {isAdmin ? (
            <div className="flex flex-wrap items-center gap-1.5 min-w-0 flex-1">
              <span className="text-[10px] font-black text-slate-400 dark:text-slate-300 uppercase tracking-widest px-1">Super Admin Branch View:</span>

              {[
                { id: 'Head Office', label: 'Company HQ', head: 'Sandeep Sharma' },
                { id: 'Boisar', label: 'Boisar Branch', head: 'Pooja Pandey' },
                { id: 'Virar', label: 'Virar Branch', head: 'Arvind Sharma' },
                { id: 'Palghar', label: 'Palghar Branch', head: 'Shubham Pandey' },
                { id: 'Saphale', label: 'Saphale Branch', head: 'Nandani Yadav' },
              ].map(b => {
                const isSelected = !selectedDashboardEmployee && effectiveBranch === b.id;
                return (
                  <button
                    key={b.id}
                    type="button"
                    onClick={() => {
                      setSelectedDashboardEmployeeId('All');
                      setActiveBranchFilter(b.id);
                    }}
                    className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer flex items-center gap-1.5 shrink-0 ${isSelected
                        ? 'bg-slate-900 text-white shadow-md dark:bg-cyan-600 dark:text-white'
                        : 'bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700 border border-slate-200 dark:border-slate-700'
                      }`}
                  >
                    <MapPin className="w-3.5 h-3.5 text-[#00AFD1]" />
                    <span>{b.label}</span>
                    <span className="text-[9.5px] opacity-75 dark:opacity-90 font-normal">({b.head.split(' ')[0]})</span>
                  </button>
                );
              })}

              {/* Employee Selector Dropdown (See exact selected employee's data across entire dashboard) */}
              <div className="flex items-center gap-1.5 ml-1">
                <Users className="w-3.5 h-3.5 text-[#6b52d1] shrink-0" />
                <select
                  id="dashboard-employee-filter"
                  aria-label="Select Employee to view Dashboard Data"
                  value={selectedDashboardEmployeeId}
                  onChange={(e) => setSelectedDashboardEmployeeId(e.target.value)}
                  className={`px-2.5 py-1.5 rounded-xl text-xs font-bold border transition-all cursor-pointer focus:outline-none focus:border-[#6b52d1] max-w-[230px] ${
                    selectedDashboardEmployee
                      ? 'bg-[#6b52d1] text-white border-[#6b52d1] shadow-md'
                      : 'bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-700 hover:bg-slate-50'
                  }`}
                >
                  <option value="All" className="bg-white text-slate-800 font-bold">
                    All Employees ({dashboardEmployeeOptions.length})
                  </option>
                  {dashboardEmployeeOptions.map(emp => (
                    <option key={emp.id} value={emp.id} className="bg-white text-slate-800 font-semibold">
                      {emp.name} ({emp.branch} · {emp.role})
                    </option>
                  ))}
                </select>
                {selectedDashboardEmployee && (
                  <button
                    type="button"
                    onClick={() => setSelectedDashboardEmployeeId('All')}
                    className="px-2 py-1.5 rounded-xl text-[11px] font-bold bg-slate-100 hover:bg-slate-200 text-slate-700 border border-slate-200 cursor-pointer shrink-0"
                    title="Clear employee selection and return to HQ / Branch view"
                  >
                    ✕ Clear
                  </button>
                )}
              </div>
            </div>
          ) : isBranchHead ? (
            <div className="flex items-center gap-2 text-xs font-bold text-slate-700 dark:text-slate-200 bg-slate-50 dark:bg-slate-800/80 px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700">
              <Shield className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
              <span>Isolated Branch Workspace:</span>
              <span className="text-emerald-700 dark:text-emerald-300 font-extrabold">{displayMeta.branchName}</span>
              <span className="text-[10px] text-slate-400 dark:text-slate-300 font-normal">(Access strictly restricted to {displayMeta.name})</span>
            </div>
          ) : (
            <div className="flex items-center gap-2 text-xs font-bold text-slate-700 dark:text-slate-200 bg-slate-50 dark:bg-slate-800/80 px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700">
              <Shield className="w-4 h-4 text-blue-600 dark:text-blue-400 shrink-0" />
              <span>Employee Dashboard Workspace:</span>
              <span className="text-blue-700 dark:text-blue-300 font-extrabold">{displayMeta.branchName}</span>
              <span className="text-[10px] text-slate-400 dark:text-slate-300 font-normal">(Logged in as {displayMeta.name})</span>
            </div>
          )}

          <div className="flex items-center gap-2 shrink-0">
            <button className="p-1.5 rounded-xl border border-slate-200 hover:bg-slate-50 text-slate-500 cursor-pointer" title="Refresh Telemetry">
              <RefreshCw className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </div>

      {/* Toast for Approval Actions */}
      {approvalToast && (
        <div className={`p-3.5 rounded-2xl border flex items-center justify-between gap-3 text-xs font-bold shadow-md animate-in fade-in slide-in-from-top-2 ${approvalToast.type === 'success' ? 'bg-emerald-50 border-emerald-200 text-emerald-900' : 'bg-rose-50 border-rose-200 text-rose-900'
          }`}>
          <div className="flex items-center gap-2">
            {approvalToast.type === 'success' ? <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" /> : <Info className="w-4 h-4 text-rose-600 shrink-0" />}
            <span>{approvalToast.msg}</span>
          </div>
          <button onClick={() => setApprovalToast(null)} className="p-1 hover:opacity-75 cursor-pointer">
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Main Split Grid (Left: Analytics 70%, Right: Today's Agenda 30%) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">

        {/* LEFT COLUMN: Main Analytics Canvas (8 Cols ~ 70%) */}
        <div className="lg:col-span-8 space-y-4">

          {/* Schedule Date Filter Bar for Dashboard Summary Boxes */}
          <div className="bg-white/90 px-3 py-2 rounded-xl border border-slate-200/90 shadow-2xs flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 text-[11px] font-bold text-slate-600">
              <CalendarDays className="w-3.5 h-3.5 text-[#00AFD1]" />
              <span>Schedule Filter:</span>
            </div>
            <div className="flex flex-wrap items-center gap-1.5">
              {(['All Time', 'Today', 'Tomorrow', 'This Week', 'This Month', 'Custom date range'] as DashboardScheduleDateFilter[]).map((preset) => {
                const isActive = scheduleDateFilter === preset;
                const label = preset === 'All Time' ? 'All Scheduled' : preset === 'Custom date range' ? 'Custom' : preset;
                return (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => setScheduleDateFilter(preset)}
                    className={`px-2.5 py-1 rounded-lg text-[11px] font-bold transition-all cursor-pointer ${
                      isActive
                        ? 'bg-slate-900 text-white shadow-2xs'
                        : 'bg-slate-100 hover:bg-slate-200 text-slate-700'
                    }`}
                  >
                    {label}
                  </button>
                );
              })}
            </div>
            {scheduleDateFilter === 'Custom date range' && (
              <div className="w-full pt-2 mt-1 border-t border-slate-100 flex flex-wrap items-center gap-2 text-[11px]">
                <span className="font-bold text-slate-500">Range:</span>
                <input
                  type="date"
                  value={scheduleCustomFrom}
                  onChange={(e) => setScheduleCustomFrom(e.target.value)}
                  className="bg-slate-50 border border-slate-200 rounded-lg px-2 py-1 text-xs font-semibold text-slate-800 focus:outline-none focus:border-[#00AFD1]"
                />
                <span className="text-slate-400 font-bold">to</span>
                <input
                  type="date"
                  value={scheduleCustomTo}
                  onChange={(e) => setScheduleCustomTo(e.target.value)}
                  className="bg-slate-50 border border-slate-200 rounded-lg px-2 py-1 text-xs font-semibold text-slate-800 focus:outline-none focus:border-[#00AFD1]"
                />
              </div>
            )}
          </div>

          {/* KPI Metric Cards */}
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 xl:grid-cols-5 gap-2.5">
            <SellDoMetricCard
              id="metric-card-no-feature-activity"
              label="NO FEATURE ACTIVITY"
              value={noFutureActivityCount}
              subtext="no state change →"
              onClick={() => {
                const branchParam = effectiveBranch && effectiveBranch !== 'Head Office' ? `&branch=${encodeURIComponent(effectiveBranch)}` : '';
                if (onViewChange) onViewChange('leads/untouched');
                window.history.pushState({}, '', `?view=leads/untouched${branchParam}`);
                window.dispatchEvent(new Event('popstate'));
              }}
            />
            {isAdmin && (
              <SellDoMetricCard
                label="BOOKING APPROVALS"
                value={pendingBookingApprovals.length}
                subtext={pendingBookingApprovals.length > 0 ? "Pending Approval" : "All Approved"}
                onClick={() => {
                  if (onViewChange) onViewChange('bookings/admin-approvals');
                  window.history.pushState({}, '', '?view=bookings/admin-approvals');
                  window.dispatchEvent(new Event('popstate'));
                }}
              />
            )}
            <SellDoMetricCard
              id="metric-card-new-enquiries"
              label="NEW ENQUIRIES"
              value={activeNewCount}
              subtext="arrived in 24h →"
              onClick={() => {
                const branchParam = effectiveBranch && effectiveBranch !== 'Head Office' ? `&branch=${encodeURIComponent(effectiveBranch)}` : '';
                if (onViewChange) onViewChange('leads/new-enquiries');
                window.history.pushState({}, '', `?view=leads/new-enquiries${branchParam}`);
                window.dispatchEvent(new Event('popstate'));
              }}
            />
            <SellDoMetricCard
              label="RE-ENGAGED LEADS"
              value={reengagedConflictsCount}
              subtext="phone dedupe engine →"
              onClick={() => {
                if (onViewChange) onViewChange('leads/duplicate');
                window.history.pushState({}, '', '?view=leads/duplicate');
                window.dispatchEvent(new Event('popstate'));
              }}
            />
            <SellDoMetricCard
              id="metric-card-site-visit-schedule"
              label="SITE VISIT SCHEDULE"
              value={scheduleSummary.siteVisitScheduleCount}
              subtext={`${scheduleDateSubtextSuffix} visits →`}
              onClick={() => {
                const targetUrl = buildScheduleBoxNavigationUrl('site-visits', {
                  isAdmin,
                  branch: effectiveBranch,
                  dateFilter: scheduleDateFilter,
                  customStart: scheduleCustomFrom,
                  customEnd: scheduleCustomTo,
                });
                if (onViewChange) {
                  onViewChange(targetUrl);
                } else {
                  window.history.pushState({}, '', targetUrl);
                  window.dispatchEvent(new Event('popstate'));
                }
              }}
            />
            <SellDoMetricCard
              id="metric-card-follow-up"
              label="FOLLOW-UP"
              value={scheduleSummary.followUpCount}
              subtext={`pending (${scheduleDateSubtextSuffix}) →`}
              onClick={() => {
                const targetUrl = buildScheduleBoxNavigationUrl('followups', {
                  isAdmin,
                  branch: effectiveBranch,
                  dateFilter: scheduleDateFilter,
                  customStart: scheduleCustomFrom,
                  customEnd: scheduleCustomTo,
                });
                if (onViewChange) {
                  onViewChange(targetUrl);
                } else {
                  window.history.pushState({}, '', targetUrl);
                  window.dispatchEvent(new Event('popstate'));
                }
              }}
            />
            <SellDoMetricCard
              label="PROSPECT"
              value={prospectCount}
              subtext="prospect stage →"
              onClick={() => {
                if (onViewChange) {
                  onViewChange('leads?stage=Prospect');
                } else {
                  window.history.pushState({}, '', '?view=leads&stage=Prospect');
                  window.dispatchEvent(new Event('popstate'));
                }
              }}
            />
            <SellDoMetricCard
              label="RINGING"
              value={ringingCount}
              subtext="ringing stage →"
              onClick={() => {
                if (onViewChange) {
                  onViewChange('leads?stage=Ringing');
                } else {
                  window.history.pushState({}, '', '?view=leads&stage=Ringing');
                  window.dispatchEvent(new Event('popstate'));
                }
              }}
            />
            <SellDoMetricCard
              label="WHATSAPP"
              value={whatsappCount}
              subtext="whatsapp stage →"
              onClick={() => {
                if (onViewChange) {
                  onViewChange('leads?stage=Whatsapp');
                } else {
                  window.history.pushState({}, '', '?view=leads&stage=Whatsapp');
                  window.dispatchEvent(new Event('popstate'));
                }
              }}
            />
            <SellDoMetricCard
              label="OPPORTUNITY"
              value={opportunityCount}
              subtext="opportunity stage →"
              onClick={() => {
                if (onViewChange) {
                  onViewChange('leads?stage=Opportunity');
                } else {
                  window.history.pushState({}, '', '?view=leads&stage=Opportunity');
                  window.dispatchEvent(new Event('popstate'));
                }
              }}
            />
            <SellDoMetricCard
              label="SV DONE"
              value={siteVisitDoneCount}
              subtext="completed visits →"
              onClick={() => {
                if (onViewChange) {
                  onViewChange('leads?stage=Visit+done');
                } else {
                  window.history.pushState({}, '', '?view=leads&stage=Visit+done');
                  window.dispatchEvent(new Event('popstate'));
                }
              }}
            />
            <SellDoMetricCard
              label="REVISIT"
              value={revisitCount}
              subtext="completed revisits →"
              onClick={() => {
                if (onViewChange) {
                  onViewChange('leads?stage=Revisit');
                } else {
                  window.history.pushState({}, '', '?view=leads&stage=Revisit');
                  window.dispatchEvent(new Event('popstate'));
                }
              }}
            />
            <SellDoMetricCard
              label="BOOKINGS WON"
              value={bookedCount}
              subtext={pendingBookingCount > 0 ? `${pendingBookingCount} Pending approval →` : "confirmed bookings →"}
              onClick={() => {
                if (onViewChange) {
                  onViewChange('bookings/details');
                } else {
                  window.history.pushState({}, '', '?view=bookings/details');
                  window.dispatchEvent(new Event('popstate'));
                }
              }}
            />
            <SellDoMetricCard
              label="UNQUALIFIED"
              value={unqualifiedCount}
              subtext="unqualified leads →"
              onClick={() => {
                if (onViewChange) {
                  onViewChange('leads?stage=Unqualified');
                } else {
                  window.history.pushState({}, '', '?view=leads&stage=Unqualified');
                  window.dispatchEvent(new Event('popstate'));
                }
              }}
            />
            <SellDoMetricCard
              label="LOST"
              value={lostCount}
              subtext="lost leads →"
              onClick={() => {
                if (onViewChange) {
                  onViewChange('leads?stage=Lost');
                } else {
                  window.history.pushState({}, '', '?view=leads&stage=Lost');
                  window.dispatchEvent(new Event('popstate'));
                }
              }}
            />
            <SellDoMetricCard
              id="metric-card-missed-followups"
              label="MISSED FOLLOWUPS"
              value={missedFollowupsCount}
              subtext="requires telecall →"
              onClick={() => {
                if (onViewChange) {
                  onViewChange('conversations/followups&filter=missed');
                } else {
                  window.history.pushState({}, '', '?view=conversations/followups&filter=missed');
                  window.dispatchEvent(new Event('popstate'));
                }
              }}
            />
            <SellDoMetricCard
              id="metric-card-missed-site-visit"
              label="MISSED SITE VISIT"
              value={missedSiteVisitsCount}
              subtext="visit not done →"
              onClick={() => {
                if (onViewChange) {
                  onViewChange('conversations/site-visits&filter=missed');
                } else {
                  window.history.pushState({}, '', '?view=conversations/site-visits&filter=missed');
                  window.dispatchEvent(new Event('popstate'));
                }
              }}
            />
          </div>

          {/* Section 4: Upcoming Site Visits & Follow-ups (Main Dashboard Section) */}
          <div className="bg-white rounded-2xl border border-slate-200 p-4 sm:p-5 shadow-xs space-y-4 font-sans">
            {/* Section 4 Header: Clean vertical stack so title never squishes and pills have 100% width */}
            <div className="space-y-3 pb-3 border-b border-slate-100">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2.5 min-w-0">
                  <div className="w-8 h-8 rounded-xl bg-gradient-to-br from-purple-500 to-indigo-600 text-white flex items-center justify-center font-bold shadow-xs shrink-0">
                    <CalendarDays className="w-4 h-4" />
                  </div>
                  <div className="flex flex-wrap items-center gap-2 min-w-0">
                    <h3 className="text-sm font-extrabold text-slate-900 break-words">Site Visits & Follow-ups Schedule</h3>
                    <span className="px-2 py-0.5 rounded-full text-[9.5px] font-black uppercase tracking-wider bg-purple-50 text-purple-700 border border-purple-200 shrink-0">
                      Scheduled Pipeline
                    </span>
                  </div>
                </div>
                <span className="text-xs font-bold text-slate-400 font-mono hidden sm:inline-block">
                  {upcomingCards.length} Records
                </span>
              </div>

              <p className="text-[11px] text-slate-500 font-medium">
                Scheduled client appointments and follow-ups organized by date (Today, Tomorrow & Upcoming)
              </p>

              {/* Filter Pills in full-width horizontally scrollable bar */}
              <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar py-1 w-full -mx-1 px-1">
                <button
                  type="button"
                  onClick={() => setUpcomingDateFilter('all')}
                  className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer whitespace-nowrap shrink-0 ${upcomingDateFilter === 'all'
                      ? 'bg-purple-600 text-white shadow-2xs'
                      : 'bg-slate-100 hover:bg-slate-200 text-slate-700'
                    }`}
                >
                  All ({upcomingCards.length})
                </button>
                <button
                  type="button"
                  onClick={() => setUpcomingDateFilter('today')}
                  className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer whitespace-nowrap shrink-0 ${upcomingDateFilter === 'today'
                      ? 'bg-purple-600 text-white shadow-2xs'
                      : 'bg-purple-50 hover:bg-purple-100 text-purple-800 border border-purple-200 font-extrabold'
                    }`}
                >
                  📅 Today ({upcomingCards.filter(c => c.daysAwayBadge === 'Today').length})
                </button>
                <button
                  type="button"
                  onClick={() => setUpcomingDateFilter('tomorrow')}
                  className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer whitespace-nowrap shrink-0 ${upcomingDateFilter === 'tomorrow'
                      ? 'bg-purple-600 text-white shadow-2xs'
                      : 'bg-purple-50 hover:bg-purple-100 text-purple-800 border border-purple-200 font-extrabold'
                    }`}
                >
                  📅 Tomorrow ({upcomingCards.filter(c => c.daysAwayBadge === 'Tomorrow').length})
                </button>
                <button
                  type="button"
                  onClick={() => setUpcomingDateFilter('visits')}
                  className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer whitespace-nowrap shrink-0 ${upcomingDateFilter === 'visits'
                      ? 'bg-indigo-600 text-white shadow-2xs'
                      : 'bg-indigo-50 hover:bg-indigo-100 text-indigo-800 border border-indigo-200'
                    }`}
                >
                  🏢 Visits ({upcomingCards.filter(c => c.type === 'Site Visit').length})
                </button>
                <button
                  type="button"
                  onClick={() => setUpcomingDateFilter('followups')}
                  className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer whitespace-nowrap shrink-0 ${upcomingDateFilter === 'followups'
                      ? 'bg-amber-600 text-white shadow-2xs'
                      : 'bg-amber-50 hover:bg-amber-100 text-amber-800 border border-amber-200'
                    }`}
                >
                  📞 Followups ({upcomingCards.filter(c => c.type === 'Followup').length})
                </button>
                <button
                  type="button"
                  onClick={() => setUpcomingDateFilter('missed-followups')}
                  className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer whitespace-nowrap shrink-0 ${upcomingDateFilter === 'missed-followups'
                      ? 'bg-rose-600 text-white shadow-2xs'
                      : 'bg-rose-50 hover:bg-rose-100 text-rose-800 border border-rose-200 font-bold'
                    }`}
                >
                  Missed Followups ({missedFollowupsCount})
                </button>
                <button
                  type="button"
                  onClick={() => setUpcomingDateFilter('missed-visits')}
                  className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer whitespace-nowrap shrink-0 ${upcomingDateFilter === 'missed-visits'
                      ? 'bg-rose-600 text-white shadow-2xs'
                      : 'bg-rose-50 hover:bg-rose-100 text-rose-800 border border-rose-200 font-bold'
                    }`}
                >
                  Missed Visits ({missedSiteVisitsCount})
                </button>
              </div>
            </div>

            {/* Content: Grouped by Date */}
            {(() => {
              const filteredList = upcomingDateFilter === 'missed-followups'
                ? missedCards.filter(c => c.type === 'Followup' || !c.type || c.stage?.toLowerCase().includes('followup'))
                : upcomingDateFilter === 'missed-visits'
                  ? missedCards.filter(c => c.type === 'Site Visit' || c.stage?.toLowerCase().includes('visit'))
                  : upcomingCards.filter(c => {
                    if (upcomingDateFilter === 'today') return c.daysAwayBadge === 'Today';
                    if (upcomingDateFilter === 'tomorrow') return c.daysAwayBadge === 'Tomorrow';
                    if (upcomingDateFilter === 'visits') return c.type === 'Site Visit';
                    if (upcomingDateFilter === 'followups') return c.type === 'Followup';
                    return true;
                  });

              if (filteredList.length === 0) {
                return (
                  <div className="p-8 text-center bg-slate-50 rounded-2xl border border-dashed border-slate-200 text-slate-500 space-y-2">
                    <CalendarDays className="w-8 h-8 text-purple-400 mx-auto" />
                    <p className="text-xs font-black text-slate-700">No appointments found matching this filter</p>
                    <p className="text-[11px] text-slate-400">
                      When you set a site visit or follow-up for today, tomorrow, or any future date, it will show here.
                    </p>
                  </div>
                );
              }

              // Group filtered items by dateKey
              const groups: Record<string, { dateHeading: string; daysAwayBadge: string; items: typeof filteredList }> = {};
              filteredList.forEach(item => {
                if (!groups[item.dateKey]) {
                  groups[item.dateKey] = {
                    dateHeading: item.dateHeading,
                    daysAwayBadge: item.daysAwayBadge,
                    items: []
                  };
                }
                groups[item.dateKey].items.push(item);
              });

              return (
                <div className="space-y-4 max-h-[460px] overflow-y-auto pr-1">
                  {Object.entries(groups).map(([dateKey, group]) => (
                    <div key={dateKey} className="space-y-2.5">
                      {/* Date Heading Header */}
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-1.5 bg-gradient-to-r from-purple-50 via-indigo-50/50 to-slate-50 border border-purple-100 px-3.5 py-2 rounded-xl">
                        <div className="flex items-center gap-2">
                          <span className="text-base">📅</span>
                          <span className="text-xs font-black text-slate-900">{group.dateHeading}</span>
                        </div>
                        <span className="px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wider bg-purple-200/80 text-purple-900 font-mono self-start sm:self-auto shrink-0">
                          {group.daysAwayBadge} • {group.items.length} Appointments
                        </span>
                      </div>

                      {/* Cards Grid */}
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                        {group.items.map(item => (
                          <div
                            key={JSON.stringify([item.leadId || item.id, item.type, item.dateKey])}
                            onClick={() => handleOpenLeadDetails(item)}
                            className="bg-slate-50/70 hover:bg-white p-3.5 sm:p-4 rounded-xl border border-slate-200/90 hover:border-purple-300 shadow-2xs hover:shadow-md transition-all space-y-2.5 cursor-pointer group"
                          >
                            <div className="flex items-start justify-between gap-2">
                              <div className="space-y-0.5 min-w-0 flex-1">
                                <div className="flex items-center gap-1.5 flex-wrap">
                                  <span className={`px-2 py-0.5 rounded text-[9.5px] font-black uppercase shrink-0 ${item.type === 'Site Visit'
                                      ? 'bg-indigo-100 text-indigo-800 border border-indigo-200'
                                      : 'bg-amber-100 text-amber-900 border border-amber-200'
                                    }`}>
                                    {item.type === 'Site Visit' ? '🏢 Site Visit' : '📞 Follow-up'}
                                  </span>
                                  <span className="text-[10px] font-bold text-slate-500 font-mono flex items-center gap-0.5 shrink-0">
                                    <Clock className="w-3 h-3 text-slate-400" />
                                    <span>{item.time}</span>
                                  </span>
                                </div>
                                <h4 className="text-xs font-black text-slate-900 group-hover:text-purple-700 transition-colors pt-1 truncate">
                                  ({item.id}) {item.name}
                                </h4>
                                <p className="text-[11px] text-slate-500 font-medium truncate">
                                  {item.project} · <strong className="text-slate-700 font-bold">{item.stage}</strong>
                                </p>
                              </div>

                              {/* Direct Call & WhatsApp Action Buttons */}
                              <div className="flex items-center gap-1 shrink-0">
                                {item.phone && (
                                  <>
                                    <a
                                      href={buildTelHref(item.phone)}
                                      {...getCallAnchorTouchProps()}
                                      onClick={(e) => handleCallLinkClick(e, item.phone)}
                                      className="crm-call-action p-2 rounded-xl bg-white hover:bg-blue-600 hover:text-white border border-slate-200 text-slate-600 shadow-2xs transition-colors flex items-center justify-center"
                                      title={`Call ${item.phone}`}
                                    >
                                      <Phone className="w-3.5 h-3.5" />
                                    </a>
                                    <button
                                      type="button"
                                      onClick={(e) => {
                                        e.stopPropagation();
                                        openWhatsAppSelection({
                                          phone: item.phone,
                                          leadName: item.name,
                                          staffOrLocation: currentUser,
                                          leadProject: item.project,
                                          leadId: item.leadId
                                        });
                                      }}
                                      className="p-1.5 sm:p-2 rounded-xl bg-white hover:bg-emerald-600 hover:text-white border border-slate-200 text-emerald-600 shadow-2xs transition-colors cursor-pointer"
                                      title="Open WhatsApp"
                                    >
                                      <MessageSquare className="w-3.5 h-3.5" />
                                    </button>
                                  </>
                                )}
                              </div>
                            </div>

                            <div className="pt-2 flex items-center justify-between text-[11px] border-t border-slate-200/60">
                              <span className="text-slate-500 text-[10.5px] truncate mr-2">
                                Assigned to <strong className="text-slate-800 font-bold">{item.exec}</strong>
                              </span>
                              <span className="font-extrabold text-purple-600 group-hover:text-purple-800 text-[11px] flex items-center gap-0.5 shrink-0">
                                View Details →
                              </span>
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  ))}
                </div>
              );
            })()}
          </div>

          {/* Section 5: Live WhatsApp Discussion Logs Widget (Admin View) */}
          <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-xs space-y-4 font-sans deferred-render-card">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-xl bg-emerald-500/10 border border-emerald-500/20 text-emerald-600 flex items-center justify-center font-bold text-sm">
                  💬
                </div>
                <div>
                  <h3 className="text-sm font-extrabold text-slate-900">WhatsApp Discussion Logs</h3>
                  <p className="text-[11px] text-slate-500 font-medium">Live record of WhatsApp outreach, discussion notes & customer feedback</p>
                </div>
              </div>
              <span className="px-2.5 py-1 rounded-full bg-emerald-50 text-emerald-800 border border-emerald-200 font-extrabold text-xs font-mono">
                {adminWhatsappLogsFeed.length} Total Logs
              </span>
            </div>

            {adminWhatsappLogsFeed.length === 0 ? (
              <div className="p-6 text-center bg-slate-50 rounded-2xl border border-slate-100 text-slate-500 text-xs font-medium">
                💬 No WhatsApp discussion logs recorded yet. Log WhatsApp contacts on lead profiles to track outreach.
              </div>
            ) : (
              <div className="space-y-2.5 max-h-80 overflow-y-auto pr-1">
                {adminWhatsappLogsFeed.slice(0, 15).map((log, idx) => (
                  <div key={idx} className="p-3.5 rounded-2xl bg-slate-50 hover:bg-emerald-50/40 border border-slate-200/90 transition-all flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div className="space-y-1 flex-1">
                      <div className="flex items-center gap-2">
                        <span className="font-extrabold text-slate-900 text-xs">{log.leadName}</span>
                        <span className="font-mono text-[11px] text-emerald-700 font-bold">({log.leadPhone})</span>
                        <span className="px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 text-[10px] font-mono font-bold">
                          WhatsApp Log
                        </span>
                      </div>
                      <p className="text-slate-700 text-xs font-medium italic leading-relaxed">
                        "{log.notes}"
                      </p>
                      <div className="flex items-center gap-3 text-[10.5px] text-slate-400 font-medium pt-0.5">
                        <span>👤 Executive: <strong className="text-slate-700 font-bold">{log.user}</strong></span>
                        <span>📅 {log.date} {log.time}</span>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => {
                        if (onViewChange) onViewChange('leads');
                        window.history.pushState({}, '', `?view=leads&id=${log.leadId}`);
                        window.dispatchEvent(new Event('popstate'));
                      }}
                      className="px-3 py-1.5 bg-white hover:bg-emerald-600 hover:text-white border border-slate-200 hover:border-emerald-600 text-slate-700 text-[11px] font-bold rounded-xl transition-all shadow-2xs shrink-0 self-start sm:self-center cursor-pointer"
                    >
                      View Lead →
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>

        </div>

        {/* RIGHT COLUMN: Today's Agenda Drawer Panel (4 Cols ~ 30%) */}
        <div className="lg:col-span-4 bg-white rounded-2xl border border-slate-200 shadow-xs flex flex-col overflow-hidden">

          {/* Header Tabs with Date Filter Picker */}
          <div className="flex items-center justify-between px-3.5 pt-3 pb-2 border-b border-slate-100 relative gap-2">
            <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar py-0.5 min-w-0 flex-1">
              <button
                type="button"
                onClick={() => { setActiveAgendaTab('agenda'); if (activePill === 'upcoming') setActivePill('followups'); }}
                className={`pb-1 text-xs font-bold cursor-pointer border-b-2 transition-all flex items-center gap-1 shrink-0 ${activeAgendaTab === 'agenda' ? 'border-[#00AFD1] text-[#00AFD1]' : 'border-transparent text-slate-500 hover:text-slate-700'
                  }`}
              >
                <span>Agenda</span>
                <span className="text-[9.5px] font-bold px-1.5 py-0.2 rounded-full bg-slate-100 text-slate-700 font-mono border border-slate-200">
                  {agendaFilterOption === 'Today' ? 'Today' : agendaFilterOption === 'Tomorrow' ? 'Tomorrow' : agendaFilterOption === 'Yesterday' ? 'Yday' : agendaCustomDate}
                </span>
              </button>
              <button
                type="button"
                onClick={() => { setActiveAgendaTab('upcoming'); setActivePill('upcoming'); }}
                className={`pb-1 text-xs font-bold cursor-pointer border-b-2 transition-all flex items-center gap-1 shrink-0 ${activeAgendaTab === 'upcoming' ? 'border-purple-600 text-purple-600' : 'border-transparent text-slate-500 hover:text-slate-700'
                  }`}
              >
                <span>Upcoming</span>
                <span className="text-[9.5px] font-bold px-1.5 py-0.2 rounded-full bg-purple-100 text-purple-800 font-mono border border-purple-200">
                  {upcomingCards.length}
                </span>
              </button>
              <button
                type="button"
                onClick={() => setActiveAgendaTab('tasks')}
                className={`pb-1 text-xs font-bold cursor-pointer border-b-2 transition-all flex items-center gap-1 shrink-0 ${activeAgendaTab === 'tasks' ? 'border-[#00AFD1] text-[#00AFD1]' : 'border-transparent text-slate-500 hover:text-slate-700'
                  }`}
              >
                <span>Tasks</span>
                <span className={`text-[9.5px] font-bold px-1.5 py-0.2 rounded-full font-mono border ${
                  scopedDashboardOpenTasks.length > 0
                    ? 'bg-purple-100 text-purple-800 border-purple-200'
                    : 'bg-slate-100 text-slate-600 border-slate-200'
                }`}>
                  {scopedDashboardOpenTasks.length}
                </span>
              </button>
            </div>

            {/* Date Filter Button & Popup Dropdown */}
            <div className="relative shrink-0">
              <button
                type="button"
                onClick={() => setIsAgendaDatePickerOpen(prev => !prev)}
                className={`p-1.5 rounded-xl border transition-all cursor-pointer flex items-center gap-1 text-xs font-bold ${isAgendaDatePickerOpen || agendaFilterOption !== 'Today'
                    ? 'bg-[#00AFD1]/10 text-[#00AFD1] border-[#00AFD1]/30 shadow-2xs'
                    : 'bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100 hover:text-slate-900'
                  }`}
                title="Filter Agenda by Date"
              >
                <Calendar className="w-3.5 h-3.5" />
                <Filter className="w-3 h-3 text-slate-400" />
              </button>

              {isAgendaDatePickerOpen && (
                <div className="absolute top-full right-0 mt-2 z-50">
                  <AgendaCalendarPicker
                    selectedDate={agendaTargetDate}
                    onSelectDate={(date, ymd) => {
                      setAgendaCustomDate(ymd);
                      const isToday = (
                        date.getFullYear() === new Date().getFullYear() &&
                        date.getMonth() === new Date().getMonth() &&
                        date.getDate() === new Date().getDate()
                      );
                      setAgendaFilterOption(isToday ? 'Today' : 'Custom');
                    }}
                    onClose={() => setIsAgendaDatePickerOpen(false)}
                    sourceLeads={sourceLeads}
                    currentUser={selectedDashboardEmployee || currentUser}
                    isAdmin={selectedDashboardEmployee ? false : isAdmin}
                    effectiveBranch={selectedDashboardEmployee ? undefined : effectiveBranch}
                    presetOption={agendaFilterOption}
                    onSelectPreset={(opt) => {
                      setAgendaFilterOption(opt);
                    }}
                  />
                </div>
              )}
            </div>
          </div>

          {/* Action Pills: Clean Symmetrical 2x2 Grid */}
          <div className="p-3.5 space-y-3 flex-1 overflow-y-auto">
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => { setActivePill('visits'); setActiveAgendaTab('agenda'); }}
                className={`py-2 px-2.5 rounded-xl text-xs font-bold cursor-pointer shadow-xs transition-all flex items-center justify-between ${activePill === 'visits' ? 'bg-[#00AFD1] text-white shadow-xs' : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                  }`}
              >
                <span className="truncate mr-1">Site visits</span>
                <span className={`font-black font-mono text-[11px] px-1.5 py-0.5 rounded shrink-0 ${activePill === 'visits' ? 'bg-white/20 text-white' : 'bg-slate-200 text-slate-700'}`}>
                  {siteVisitsCards.length}
                </span>
              </button>
              <button
                type="button"
                onClick={() => { setActivePill('followups'); setActiveAgendaTab('agenda'); }}
                className={`py-2 px-2.5 rounded-xl text-xs font-bold cursor-pointer shadow-xs transition-all flex items-center justify-between ${activePill === 'followups' ? 'bg-[#00AFD1] text-white shadow-xs' : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                  }`}
              >
                <span className="truncate mr-1">Followups</span>
                <span className={`font-black font-mono text-[11px] px-1.5 py-0.5 rounded shrink-0 ${activePill === 'followups' ? 'bg-white/20 text-white' : 'bg-slate-200 text-slate-700'}`}>
                  {followupCards.length}
                </span>
              </button>
              <button
                type="button"
                onClick={() => { setActivePill('upcoming'); setActiveAgendaTab('upcoming'); }}
                className={`py-2 px-2.5 rounded-xl text-xs font-bold cursor-pointer shadow-xs transition-all flex items-center justify-between ${activePill === 'upcoming'
                    ? 'bg-purple-600 text-white shadow-xs'
                    : 'bg-purple-50 text-purple-700 hover:bg-purple-100 border border-purple-200'
                  }`}
                title="View Scheduled Future Site Visits & Follow-ups"
              >
                <span className="truncate mr-1">Upcoming</span>
                <span className={`font-black font-mono text-[11px] px-1.5 py-0.5 rounded shrink-0 ${activePill === 'upcoming' ? 'bg-white/20 text-white' : 'bg-purple-100 text-purple-800'}`}>
                  {upcomingCards.length}
                </span>
              </button>
              <button
                type="button"
                onClick={() => { setActivePill('missed'); setActiveAgendaTab('agenda'); }}
                className={`py-2 px-2.5 rounded-xl text-xs font-bold cursor-pointer shadow-xs transition-all flex items-center justify-between ${activePill === 'missed'
                    ? 'bg-rose-600 text-white shadow-xs'
                    : missedCards.length > 0
                      ? 'bg-rose-50 text-rose-700 hover:bg-rose-100 border border-rose-200 font-extrabold'
                      : 'bg-slate-100 text-slate-500 hover:bg-slate-200'
                  }`}
                title="View Exceeded / Missed Activities"
              >
                <span className="truncate mr-1">Missed</span>
                <span className={`font-black font-mono text-[11px] px-1.5 py-0.5 rounded shrink-0 ${activePill === 'missed' ? 'bg-white/20 text-white' : 'bg-rose-100 text-rose-800'}`}>
                  {missedCards.length}
                </span>
              </button>
            </div>

            {/* Stack of Task / Upcoming Cards */}
            <div className="space-y-3 pt-1">
              {activeAgendaTab === 'tasks' ? (
                <div className="space-y-2.5">
                  <div className="flex items-center justify-between px-1">
                    <span className="text-[10.5px] font-black uppercase tracking-wider text-slate-500">
                      Allocated Tasks ({scopedDashboardOpenTasks.length})
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        const route = isAdmin ? 'tasks' : 'tasks/my';
                        if (onViewChange) onViewChange(route);
                        window.history.pushState({}, '', `?view=${route}`);
                        window.dispatchEvent(new Event('popstate'));
                      }}
                      className="text-[10.5px] font-extrabold text-[#6b52d1] hover:underline cursor-pointer flex items-center gap-0.5"
                    >
                      <span>Open Tasks</span>
                      <ExternalLink className="w-2.5 h-2.5" />
                    </button>
                  </div>
                  {scopedDashboardOpenTasks.length === 0 ? (
                    <div className="text-center py-10 px-4 bg-slate-50 rounded-2xl border border-dashed border-slate-200 text-slate-500 space-y-2">
                      <CheckCircle2 className="w-8 h-8 text-emerald-500 mx-auto" />
                      <p className="text-xs font-black text-slate-700">No Pending Tasks</p>
                      <p className="text-[11px] text-slate-400 font-medium">
                        Allocated tasks assigned to you or your team will appear here immediately.
                      </p>
                    </div>
                  ) : (
                    scopedDashboardOpenTasks.slice(0, 10).map(task => (
                      <div
                        key={task.id}
                        className="bg-white border border-slate-200 hover:border-purple-300 rounded-xl p-3 shadow-xs space-y-1.5 transition-all"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <p className="text-xs font-black text-slate-900 truncate">{task.title}</p>
                            <p className="text-[10.5px] text-slate-500 font-medium truncate">
                              {task.leadName} &bull; Due: {task.dueOn}
                            </p>
                          </div>
                          <span className={`px-1.5 py-0.5 rounded text-[9px] font-black uppercase shrink-0 ${
                            task.priority === 'High'
                              ? 'bg-rose-100 text-rose-700'
                              : task.priority === 'Medium'
                                ? 'bg-amber-100 text-amber-800'
                                : 'bg-slate-100 text-slate-600'
                          }`}>
                            {task.priority}
                          </span>
                        </div>
                        <div className="flex items-center justify-between pt-1 border-t border-slate-100 text-[10px]">
                          <span className="font-bold text-[#6b52d1] truncate">
                            To: {task.assignedTo}
                            {task.assignedBy && task.assignedBy !== task.assignedTo ? ` (by ${task.assignedBy})` : ''}
                          </span>
                          <button
                            type="button"
                            onClick={() => {
                              const res = changeTaskStatus(crmTasks, task.id, 'Completed');
                              if (res.ok) {
                                saveStoredTasks(res.tasks, true);
                                setCrmTasks(res.tasks);
                                syncTasksToCloudAndServer(res.tasks).catch(() => {});
                              } else {
                                if (onViewChange) onViewChange('tasks');
                                window.history.pushState({}, '', '?view=tasks');
                                window.dispatchEvent(new Event('popstate'));
                              }
                            }}
                            className="px-2 py-0.5 rounded-md bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border border-emerald-200 font-bold cursor-pointer shrink-0"
                          >
                            Mark Done
                          </button>
                        </div>
                      </div>
                    ))
                  )}
                </div>
              ) : activeAgendaTab === 'upcoming' || activePill === 'upcoming' ? (
                upcomingCards.length === 0 ? (
                  <div className="text-center py-10 px-4 bg-slate-50 rounded-2xl border border-dashed border-slate-200 text-slate-500 space-y-2">
                    <CheckCircle2 className="w-8 h-8 text-purple-500 mx-auto" />
                    <p className="text-xs font-black text-slate-700">No Upcoming Appointments</p>
                    <p className="text-[11px] text-slate-400 font-medium">
                      There are no scheduled future site visits or follow-ups for this filter.
                    </p>
                  </div>
                ) : (
                  <div className="space-y-4">
                    {groupedUpcomingCards.map(([dateKey, group]) => (
                      <div key={dateKey} className="space-y-2">
                        <div className="flex items-center justify-between px-1 py-1 bg-purple-50/80 border border-purple-100 rounded-lg text-purple-900">
                          <span className="text-xs font-black flex items-center gap-1">
                            <span>📅</span>
                            <span>{group.dateHeading}</span>
                          </span>
                          <span className="text-[10px] font-black font-mono uppercase px-1.5 py-0.5 rounded bg-purple-200/70">
                            {group.daysAwayBadge}
                          </span>
                        </div>
                        <div className="space-y-2">
                          {group.items.map(card => (
                            <div
                              key={JSON.stringify([card.leadId || card.id, card.type, card.dateKey])}
                              onClick={() => handleOpenLeadDetails(card)}
                              className="bg-white text-slate-900 border border-slate-200 hover:border-purple-300 rounded-xl p-3.5 shadow-xs hover:shadow-md transition-all space-y-2 cursor-pointer group"
                            >
                              <div className="flex items-start justify-between">
                                <div>
                                  <div className="flex items-center gap-1.5 mb-1">
                                    <span className={`px-1.5 py-0.5 rounded text-[9px] font-black uppercase ${card.type === 'Site Visit'
                                        ? 'bg-indigo-100 text-indigo-800'
                                        : 'bg-amber-100 text-amber-900'
                                      }`}>
                                      {card.type === 'Site Visit' ? '🏢 SV' : '📞 Followup'}
                                    </span>
                                    <span className="text-[10px] font-bold text-slate-500 font-mono flex items-center gap-0.5">
                                      <Clock className="w-2.5 h-2.5 text-slate-400" />
                                      {card.time}
                                    </span>
                                  </div>
                                  <p className="text-xs font-black text-slate-900 group-hover:text-purple-600 transition-colors" title={getLeadAdminTooltip(card.leadObj || card)}>
                                    ({card.id}) {card.name}
                                  </p>
                                  <p className="text-[10.5px] text-slate-500 font-medium">
                                    {card.project} · <strong className="text-slate-700 font-bold">{card.stage}</strong>
                                  </p>
                                </div>
                                <div className="flex items-center gap-1 shrink-0">
                                  {card.phone && (
                                    <>
                                      <a
                                        href={buildTelHref(card.phone)}
                                        {...getCallAnchorTouchProps()}
                                        onClick={(e) => handleCallLinkClick(e, card.phone)}
                                        className="crm-call-action w-8 h-8 rounded-full bg-slate-100 border border-slate-200 flex items-center justify-center hover:bg-blue-600 hover:text-white text-slate-600 transition-colors"
                                        title={`Call ${card.phone}`}
                                      >
                                        <Phone className="w-3.5 h-3.5" />
                                      </a>
                                      <button
                                        type="button"
                                        onClick={(e) => {
                                          e.stopPropagation();
                                          openWhatsAppSelection({
                                            phone: card.phone,
                                            leadName: card.name,
                                            staffOrLocation: currentUser,
                                            leadProject: card.project,
                                            leadId: card.leadId
                                          });
                                        }}
                                        className="w-7 h-7 rounded-full bg-emerald-50 border border-emerald-200 flex items-center justify-center hover:bg-emerald-600 hover:text-white transition-colors"
                                        title="WhatsApp"
                                      >
                                        <MessageSquare className="w-3 h-3 text-emerald-600 hover:text-white" />
                                      </button>
                                    </>
                                  )}
                                </div>
                              </div>
                              <div className="pt-2 flex items-center justify-between text-[10.5px] border-t border-slate-100">
                                <span className="text-slate-500">
                                  by <strong className="text-slate-800 font-bold">{card.exec}</strong>
                                </span>
                                <span className="font-extrabold text-purple-600 group-hover:text-purple-800 text-[10px]">
                                  View Details →
                                </span>
                              </div>
                            </div>
                          ))}
                        </div>
                      </div>
                    ))}
                  </div>
                )
              ) : (activePill === 'visits' ? siteVisitsCards : activePill === 'followups' ? followupCards : displayedMissedCards).length === 0 ? (
                <div className="space-y-2">
                  {activePill === 'missed' && (
                    <div className="flex items-center justify-between gap-1 pb-1.5 pt-0.5 border-b border-rose-100">
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => setMissedSubFilter('all')}
                          className={`px-2 py-0.5 rounded-lg text-[10px] font-bold cursor-pointer transition-all ${missedSubFilter === 'all' ? 'bg-rose-600 text-white shadow-xs' : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                            }`}
                        >
                          All ({missedCards.length})
                        </button>
                        <button
                          type="button"
                          onClick={() => setMissedSubFilter('followups')}
                          className={`px-2 py-0.5 rounded-lg text-[10px] font-bold cursor-pointer transition-all ${missedSubFilter === 'followups' ? 'bg-rose-600 text-white shadow-xs' : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                            }`}
                        >
                          Followups ({missedFollowupsCount})
                        </button>
                        <button
                          type="button"
                          onClick={() => setMissedSubFilter('visits')}
                          className={`px-2 py-0.5 rounded-lg text-[10px] font-bold cursor-pointer transition-all ${missedSubFilter === 'visits' ? 'bg-rose-600 text-white shadow-xs' : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                            }`}
                        >
                          Site Visits ({missedSiteVisitsCount})
                        </button>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          const route = missedSubFilter === 'visits' ? 'conversations/site-visits' : 'conversations/followups';
                          if (onViewChange) onViewChange(route);
                          window.history.pushState({}, '', `?view=${route}&filter=missed`);
                          window.dispatchEvent(new Event('popstate'));
                        }}
                        className="text-[9.5px] font-extrabold text-rose-700 hover:text-rose-900 flex items-center gap-0.5 underline cursor-pointer shrink-0"
                      >
                        <span>Full List</span>
                        <ExternalLink className="w-2.5 h-2.5" />
                      </button>
                    </div>
                  )}
                  <div className="text-center py-10 px-4 bg-slate-50 rounded-2xl border border-dashed border-slate-200 text-slate-500 space-y-2">
                    <CheckCircle2 className="w-8 h-8 text-emerald-500 mx-auto" />
                    <p className="text-xs font-black text-slate-700">🎉 All Caught Up!</p>
                    <p className="text-[11px] text-slate-400 font-medium">
                      {activePill === 'missed'
                        ? 'No missed site visits or follow-ups matching this filter.'
                        : `No pending ${activePill === 'visits' ? 'site visits' : 'followups'} for ${agendaFilterOption === 'Today' ? 'today' : agendaFilterOption === 'Tomorrow' ? 'tomorrow' : agendaFilterOption === 'Yesterday' ? 'yesterday' : agendaCustomDate}.`}
                    </p>
                  </div>
                </div>
              ) : (
                <div className="space-y-2">
                  {activePill === 'missed' && (
                    <div className="flex items-center justify-between gap-1 pb-1.5 pt-0.5 border-b border-rose-100">
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => setMissedSubFilter('all')}
                          className={`px-2 py-0.5 rounded-lg text-[10px] font-bold cursor-pointer transition-all ${missedSubFilter === 'all' ? 'bg-rose-600 text-white shadow-xs' : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                            }`}
                        >
                          All ({missedCards.length})
                        </button>
                        <button
                          type="button"
                          onClick={() => setMissedSubFilter('followups')}
                          className={`px-2 py-0.5 rounded-lg text-[10px] font-bold cursor-pointer transition-all ${missedSubFilter === 'followups' ? 'bg-rose-600 text-white shadow-xs' : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                            }`}
                        >
                          Followups ({missedFollowupsCount})
                        </button>
                        <button
                          type="button"
                          onClick={() => setMissedSubFilter('visits')}
                          className={`px-2 py-0.5 rounded-lg text-[10px] font-bold cursor-pointer transition-all ${missedSubFilter === 'visits' ? 'bg-rose-600 text-white shadow-xs' : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                            }`}
                        >
                          Site Visits ({missedSiteVisitsCount})
                        </button>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          const route = missedSubFilter === 'visits' ? 'conversations/site-visits' : 'conversations/followups';
                          if (onViewChange) onViewChange(route);
                          window.history.pushState({}, '', `?view=${route}&filter=missed`);
                          window.dispatchEvent(new Event('popstate'));
                        }}
                        className="text-[9.5px] font-extrabold text-rose-700 hover:text-rose-900 flex items-center gap-0.5 underline cursor-pointer shrink-0"
                      >
                        <span>Full List</span>
                        <ExternalLink className="w-2.5 h-2.5" />
                      </button>
                    </div>
                  )}
                  {(activePill === 'visits' ? siteVisitsCards : activePill === 'followups' ? followupCards : displayedMissedCards).map(card => (
                    <div
                      key={JSON.stringify([card.leadId || card.id, card.type || ''])}
                      onClick={() => handleOpenLeadDetails(card)}
                      className={`bg-white text-slate-900 border rounded-xl p-4 shadow-sm hover:shadow-md transition-all space-y-2 relative overflow-hidden cursor-pointer group ${card.isMissed ? 'border-rose-300 bg-rose-50/20 border-l-4 border-l-rose-500' : 'border-slate-200 hover:border-slate-300'
                        }`}
                      title={`Click to open lead details for ${card.name}`}
                    >
                      <div className="flex items-start justify-between">
                        <div>
                          <p className="text-xs font-black text-slate-900 group-hover:text-[#00AFD1] transition-colors" title={getLeadAdminTooltip(card.leadObj || card)}>({card.id}) {card.name}</p>
                          <div className="mt-0.5">
                            {card.isMissed ? (
                              <span className="inline-flex items-center gap-1 text-[10px] font-black px-1.5 py-0.5 rounded-md bg-rose-100 text-rose-800 border border-rose-200">
                                {card.stage}
                              </span>
                            ) : (
                              <p className="text-[10.5px] text-slate-500 font-medium">{card.stage}</p>
                            )}
                          </div>
                        </div>
                        {(() => {
                          const cardPhone = (card as any).phone || card.leadObj?.phone;
                          if (cardPhone) {
                            return (
                              <a
                                href={buildTelHref(cardPhone)}
                                {...getCallAnchorTouchProps()}
                                onClick={(e) => handleCallLinkClick(e, cardPhone)}
                                className="crm-call-action w-8 h-8 rounded-full bg-slate-100 border border-slate-200 flex items-center justify-center shrink-0 hover:bg-[#00AFD1] hover:text-white text-slate-600 transition-colors"
                                title={`Call ${cardPhone}`}
                              >
                                <Phone className="w-3.5 h-3.5" />
                              </a>
                            );
                          }
                          return (
                            <div className="w-7 h-7 rounded-full bg-slate-100 border border-slate-200 flex items-center justify-center shrink-0 group-hover:bg-[#00AFD1] transition-colors">
                              <Phone className="w-3.5 h-3.5 text-slate-600 group-hover:text-white transition-colors" />
                            </div>
                          );
                        })()}
                      </div>

                      <div className="pt-2 flex items-center justify-between text-[10.5px] border-t border-slate-100">
                        <div>
                          <p className={`font-semibold ${card.isMissed ? 'text-rose-600 font-bold' : 'text-slate-500'}`}>
                            {card.isMissed ? 'Overdue: ' : 'Pending: '}{card.time}
                          </p>
                          <p className="text-slate-800 font-bold">by {card.exec}</p>
                        </div>
                        <span className="font-extrabold text-slate-700 group-hover:text-[#00AFD1] cursor-pointer bg-slate-50 hover:bg-slate-100 border border-slate-200 px-2 py-0.5 rounded text-[10px] transition-colors">
                          View Details →
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Quick Target Edit Modal for Super Admin */}
      {isTargetModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs animate-in fade-in duration-150">
          <div className="bg-white rounded-2xl border border-slate-200 shadow-2xl max-w-md w-full p-6 space-y-4 animate-in zoom-in-95 duration-150">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div className="flex items-center gap-2">
                <div className="p-2 bg-indigo-50 text-indigo-600 rounded-xl">
                  <Target className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-base font-black text-slate-900">Configure Branch Targets</h3>
                  <p className="text-[11px] text-slate-500 font-medium">Updates sync instantly across all devices and tabs</p>
                </div>
              </div>
              <button
                onClick={() => setIsTargetModalOpen(false)}
                className="p-1 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 cursor-pointer"
              >
                ✕
              </button>
            </div>

            <div className="space-y-3.5">
              {/* Branch Selector */}
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Select Branch</label>
                <select
                  value={targetEditBranch}
                  onChange={(e) => {
                    const b = e.target.value;
                    const cur = branchTargetsMap[b] || DEFAULT_BRANCH_TARGETS[b];
                    setTargetEditBranch(b);
                    if (cur) {
                      const div = targetEditUnit === 'lakhs' ? 100000 : 10000000;
                      setTargetEditSv(cur.svTarget);
                      setTargetEditBooking(cur.bookingTarget);
                      setTargetEditSalesCr(Number((cur.salesTarget / div).toFixed(2)));
                      setTargetEditRevenueCr(Number(((cur.revenueTarget || 0) / div).toFixed(2)));
                    }
                  }}
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-bold text-slate-800 focus:outline-none focus:border-indigo-600 cursor-pointer"
                >
                  <option value="Boisar">Boisar Branch (Pooja Pandey)</option>
                  <option value="Virar">Virar Branch (Arvind Sharma)</option>
                  <option value="Palghar">Palghar Branch (Shubham Pandey)</option>
                  <option value="Saphale">Saphale Branch (Nandani Yadav)</option>
                </select>
              </div>

              {/* Unit Toggle: Lakhs (L) vs Crores (Cr) */}
              <div className="flex items-center justify-between bg-slate-50 px-3 py-2 rounded-xl border border-slate-200">
                <span className="text-xs font-bold text-slate-700">Amount Input Unit</span>
                <div className="flex items-center bg-white p-0.5 rounded-lg border border-slate-200">
                  <button
                    type="button"
                    onClick={() => {
                      if (targetEditUnit !== 'lakhs') {
                        setTargetEditSalesCr(v => Number(((Number(v) || 0) * 100).toFixed(2)));
                        setTargetEditRevenueCr(v => Number(((Number(v) || 0) * 100).toFixed(2)));
                        setTargetEditUnit('lakhs');
                      }
                    }}
                    className={`px-2.5 py-1 rounded-md text-[11px] font-black cursor-pointer transition-all ${
                      targetEditUnit === 'lakhs' ? 'bg-indigo-600 text-white shadow-xs' : 'text-slate-600'
                    }`}
                  >
                    Lakhs (L)
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      if (targetEditUnit !== 'cr') {
                        setTargetEditSalesCr(v => Number(((Number(v) || 0) / 100).toFixed(2)));
                        setTargetEditRevenueCr(v => Number(((Number(v) || 0) / 100).toFixed(2)));
                        setTargetEditUnit('cr');
                      }
                    }}
                    className={`px-2.5 py-1 rounded-md text-[11px] font-black cursor-pointer transition-all ${
                      targetEditUnit === 'cr' ? 'bg-indigo-600 text-white shadow-xs' : 'text-slate-600'
                    }`}
                  >
                    Crores (Cr)
                  </button>
                </div>
              </div>

              {/* Monthly Sales Target */}
              <div>
                <label className="block text-xs font-bold text-cyan-900 mb-1">
                  Monthly Sales Target ({targetEditUnit === 'lakhs' ? 'in ₹ Lakhs' : 'in ₹ Cr'})
                </label>
                <input
                  type="number"
                  step="any"
                  min="0"
                  value={targetEditSalesCr}
                  onChange={(e) => setTargetEditSalesCr(e.target.value)}
                  className="w-full px-3 py-2 bg-cyan-50/50 border border-cyan-200 rounded-xl text-xs font-bold text-cyan-950 focus:outline-none focus:border-cyan-500"
                  placeholder={targetEditUnit === 'lakhs' ? 'e.g. 500 (5 Cr) or 50 (50 L)' : 'e.g. 5.0'}
                />
                <span className="text-[10px] text-cyan-700 font-bold mt-0.5 block">
                  = {formatINRCompact((Number(targetEditSalesCr) || 0) * (targetEditUnit === 'lakhs' ? 100000 : 10000000))}
                </span>
              </div>

              {/* Monthly Revenue Target */}
              <div>
                <label className="block text-xs font-bold text-emerald-900 mb-1">
                  Monthly Revenue Target ({targetEditUnit === 'lakhs' ? 'Collection in ₹ Lakhs' : 'Collection in ₹ Cr'})
                </label>
                <input
                  type="number"
                  step="any"
                  min="0"
                  value={targetEditRevenueCr}
                  onChange={(e) => setTargetEditRevenueCr(e.target.value)}
                  className="w-full px-3 py-2 bg-emerald-50/50 border border-emerald-200 rounded-xl text-xs font-bold text-emerald-950 focus:outline-none focus:border-emerald-500"
                  placeholder={targetEditUnit === 'lakhs' ? 'e.g. 150 (1.5 Cr) or 30 (30 L)' : 'e.g. 1.5'}
                />
                <span className="text-[10px] text-emerald-700 font-bold mt-0.5 block">
                  = {formatINRCompact((Number(targetEditRevenueCr) || 0) * (targetEditUnit === 'lakhs' ? 100000 : 10000000))}
                </span>
              </div>

              {/* Monthly SV Target & Booking Deals Target */}
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-purple-900 mb-1">SV Target (Count)</label>
                  <input
                    type="number"
                    min="0"
                    value={targetEditSv}
                    onChange={(e) => setTargetEditSv(e.target.value)}
                    className="w-full px-3 py-2 bg-purple-50/50 border border-purple-200 rounded-xl text-xs font-bold text-purple-950 focus:outline-none focus:border-purple-500"
                    placeholder="e.g. 55"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-blue-900 mb-1">Closed Deals Target</label>
                  <input
                    type="number"
                    min="0"
                    value={targetEditBooking}
                    onChange={(e) => setTargetEditBooking(e.target.value)}
                    className="w-full px-3 py-2 bg-blue-50/50 border border-blue-200 rounded-xl text-xs font-bold text-blue-950 focus:outline-none focus:border-blue-500"
                    placeholder="e.g. 10"
                  />
                </div>
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
              <button
                type="button"
                onClick={() => setIsTargetModalOpen(false)}
                className="px-4 py-2 text-xs font-bold text-slate-600 hover:bg-slate-100 rounded-xl cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleSaveDashboardTarget}
                className="px-5 py-2 text-xs font-bold text-white bg-indigo-600 hover:bg-indigo-700 rounded-xl shadow-xs cursor-pointer transition-all active:scale-95"
              >
                Save & Broadcast Changes
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Profile Picture Upload Modal */}
      {(() => {
        const staffToUpdate = liveStaff.find(
          s => s.name.toLowerCase() === displayMeta.name.toLowerCase() || s.id === currentUser?.id
        ) || currentUser || liveStaff[0] || RAW_STAFF_LIST[0];

        return (
          <ProfilePictureUploadModal
            isOpen={isUploadModalOpen}
            onClose={() => setIsUploadModalOpen(false)}
            staffMember={staffToUpdate}
            onSaveProfilePicture={(updatedStaff) => {
              if (onUpdateStaff) {
                onUpdateStaff(updatedStaff);
              }
            }}
          />
        );
      })()}

    </div>
  );
}

// 2. CustomDashboardsPage (Sell.Do Custom-Dashboards Inspired)
export function CustomDashboardsPage() {
  const [selectedDashboard, setSelectedDashboard] = useState('System Default Dashboard');

  return (
    <div className="space-y-4 animate-in fade-in duration-200">
      {/* Top Sub-Header & Control Bar */}
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 bg-white p-3.5 rounded-2xl border border-slate-200 shadow-xs">
        <div className="flex items-center gap-3">
          <select
            value={selectedDashboard}
            onChange={(e) => setSelectedDashboard(e.target.value)}
            className="px-3.5 py-2 rounded-xl border border-slate-200 text-xs font-bold text-slate-800 bg-slate-50 focus:outline-none focus:border-[#6b52d1] cursor-pointer"
          >
            <option>System Default Dashboard</option>
            <option>Boisar Branch Sales Dashboard</option>
            <option>Pre-Sales Telemetry View</option>
            <option>Executive Weekly Summary</option>
          </select>
        </div>

        <div className="flex items-center gap-2.5">
          <span className="text-[11px] text-slate-400 font-mono hidden sm:inline">
            Last Refreshed at 23/07/2026 03:07 PM
          </span>
          <button className="p-2 rounded-xl border border-slate-200 hover:bg-slate-50 text-slate-500 cursor-pointer" title="Refresh">
            <RefreshCw className="w-3.5 h-3.5" />
          </button>
          <button className="flex items-center gap-1.5 px-3.5 py-2 bg-[#6b52d1] hover:bg-[#583ebf] text-white rounded-xl text-xs font-bold shadow-xs transition-colors cursor-pointer">
            <Plus className="w-3.5 h-3.5" /> New Dashboard
          </button>
          <button className="p-2 rounded-xl border border-slate-200 hover:bg-slate-50 text-slate-500 cursor-pointer" title="Settings">
            <Settings className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Filter Row */}
      <div className="flex flex-wrap items-center gap-2.5 bg-white p-3.5 rounded-2xl border border-slate-200 shadow-xs text-xs">
        <div className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-slate-200 bg-slate-50 text-slate-700 font-semibold cursor-pointer">
          <Calendar className="w-3.5 h-3.5 text-slate-400" />
          <span>Date Range</span>
          <ChevronDown className="w-3 h-3 text-slate-400" />
        </div>

        <select className="px-3.5 py-1.5 rounded-xl border border-slate-200 text-xs font-semibold text-slate-700 bg-white focus:outline-none focus:border-[#6b52d1] cursor-pointer">
          <option>Project</option>
          <option>Boisar Township</option>
          <option>Virar Skyrise</option>
          <option>Palghar HO</option>
        </select>

        <select className="px-3.5 py-1.5 rounded-xl border border-slate-200 text-xs font-semibold text-slate-700 bg-white focus:outline-none focus:border-[#6b52d1] cursor-pointer">
          <option>Enquired Project</option>
          <option>1BHK Luxury</option>
          <option>2BHK Premium</option>
          <option>3BHK Villa</option>
        </select>

        <button className="px-4 py-1.5 rounded-xl border border-[#6b52d1] text-[#6b52d1] hover:bg-purple-50 font-bold text-xs cursor-pointer transition-colors">
          Apply
        </button>
      </div>

      {/* Main Grid Section */}
      <div className="space-y-4">
        {/* Top Split Row (Left: Lead Stage Stats 50%, Right: 6 KPI Cards 50%) */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">

          {/* Left Card: Lead Stage Stats */}
          <div className="lg:col-span-6 bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden flex flex-col justify-between">
            <div>
              <div className="bg-slate-100/70 px-4 py-3 border-b border-slate-200 flex items-center justify-between">
                <span className="text-xs font-bold text-slate-800">Lead Stage Stats</span>
                <Calendar className="w-3.5 h-3.5 text-slate-500" />
              </div>
              <div className="px-4 py-2 text-[10.5px] text-slate-400 border-b border-slate-100">
                Campaign Responses: Aug 21, 2024 (05:30 am) to Aug 29, 2024 (05:29 am)
              </div>

              <div className="p-4 space-y-3 text-xs">
                <div className="flex justify-between font-bold text-slate-500 border-b border-slate-100 pb-2 text-[10px] uppercase">
                  <span>Interested Project</span>
                  <span>Number of Leads (1)</span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="font-semibold text-slate-700 flex items-center gap-1 w-28 truncate">
                    Not Available <span className="text-[10px] text-slate-400">🛈</span>
                  </span>
                  <div className="flex-1 mx-3 bg-slate-100 h-5 rounded overflow-hidden relative">
                    <div className="h-5 bg-[#6b52d1] rounded transition-all" style={{ width: '100%' }} />
                  </div>
                  <span className="font-bold text-slate-800 font-mono">1</span>
                </div>
              </div>
            </div>
          </div>

          {/* Right Card Grid: 6 KPI Cards (3 cols x 2 rows) */}
          <div className="lg:col-span-6 grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-4 gap-3">
            {[
              { label: 'all_leads', value: 2171 },
              { label: 'reengaged_leads', value: 1 },
              { label: 'contact_new_leads', value: 2 },
              { label: 'unscheduled_leads', value: 0 },
              { label: 'missed_calls', value: 0 },
              { label: 'missed_followups', value: 24 },
            ].map(kpi => (
              <div key={kpi.label} className="bg-white rounded-2xl border border-slate-200 shadow-2xs overflow-hidden flex flex-col justify-between">
                <div className="bg-slate-100/80 px-3 py-2 border-b border-slate-200">
                  <span className="text-[10px] font-bold text-slate-500 lowercase font-mono truncate block">{kpi.label}</span>
                </div>
                <div className="p-4 text-center">
                  <span className="text-3xl font-extralight font-sans text-slate-700 block">{kpi.value}</span>
                </div>
              </div>
            ))}
          </div>

        </div>

        {/* Bottom Split Row (MTD Visits by Project & MTD Visits by Sales) */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">

          {/* Card 1: MTD Visits by Project */}
          <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
            <div className="bg-slate-100/70 px-4 py-3 border-b border-slate-200 flex items-center justify-between">
              <span className="text-xs font-bold text-slate-800">MTD Visits by Project</span>
              <Calendar className="w-3.5 h-3.5 text-slate-500" />
            </div>
            <div className="px-4 py-2 text-[10.5px] text-slate-400 border-b border-slate-100">
              Created At: Aug 21, 2024 (05:30 am) to Aug 29, 2024 (05:29 am)
            </div>
            <div className="p-8 flex flex-col items-center justify-center text-center space-y-3">
              <div className="w-20 h-20 rounded-full bg-purple-50 flex items-center justify-center text-[#6b52d1]">
                <BarChart3 className="w-10 h-10 opacity-70" />
              </div>
              <p className="text-xs font-semibold text-slate-600">No site visits recorded for selected project filters</p>
            </div>
          </div>

          {/* Card 2: MTD Visits by Sales */}
          <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
            <div className="bg-slate-100/70 px-4 py-3 border-b border-slate-200 flex items-center justify-between">
              <span className="text-xs font-bold text-slate-800">MTD Visits by Sales</span>
              <Calendar className="w-3.5 h-3.5 text-slate-500" />
            </div>
            <div className="px-4 py-2 text-[10.5px] text-slate-400 border-b border-slate-100">
              Created At: Aug 21, 2024 (05:30 am) to Aug 29, 2024 (05:29 am)
            </div>
            <div className="p-8 flex flex-col items-center justify-center text-center space-y-3">
              <div className="w-20 h-20 rounded-full bg-purple-50 flex items-center justify-center text-[#6b52d1]">
                <Users className="w-10 h-10 opacity-70" />
              </div>
              <p className="text-xs font-semibold text-slate-600">No sales representative site visits telemetry recorded</p>
            </div>
          </div>

        </div>
      </div>
    </div>
  );
}


// 3. LeadToBookingSummaryPage (Sell.Do CP-Dashboard Inspired)
export function LeadToBookingSummaryPage({ currentUser, leads = [], allStaff = [], onViewChange }: { currentUser?: any; leads?: any[]; allStaff?: any[]; onViewChange?: (view: string) => void }) {
  const isAdmin = !currentUser || currentUser.role === 'Super Admin' || currentUser.role === 'Director' || currentUser.role === 'Admin' || (currentUser.name && currentUser.name.toLowerCase().includes('sandeep'));
  const hasAllBranchBookingScope = isAdmin || canUserViewAllBranchBookings(currentUser);
  const userLeads = React.useMemo(() => {
    const raw = Array.isArray(leads) ? leads : [];
    if (hasAllBranchBookingScope) return raw;
    return getUserScopedLeads(raw, currentUser, false);
  }, [leads, currentUser, hasAllBranchBookingScope]);

  const [activeTab, setActiveTab] = useState<'leads' | 'site-visits' | 'revisits' | 'bookings'>('leads');
  const [activePill, setActivePill] = useState<'visits' | 'followups' | 'tasks'>('followups');
  const [selectedProject, setSelectedProject] = useState('All Projects');
  const [selectedSource, setSelectedSource] = useState('All Sources');
  const [datePreset, setDatePreset] = useState('Monthly Till Date');

  const [pipelineStages, setPipelineStages] = useState<PipelineStageConfig[]>(() => getStoredPipelineStages());
  const [configuredSources, setConfiguredSources] = useState<string[]>(() => getStoredLeadSources());

  React.useEffect(() => {
    return subscribeToLeadSources(setConfiguredSources);
  }, []);

  const analyticsSourceOptions = useMemo(
    () => getAllLeadSourceOptions(userLeads, configuredSources),
    [userLeads, configuredSources]
  );

  React.useEffect(() => {
    return subscribeToPipelineStages((stages) => {
      setPipelineStages(stages);
    });
  }, []);

  // Dynamic helper for date presets
  const getPresetRange = React.useCallback((preset: string) => {
    const now = new Date();
    const year = now.getFullYear();
    const month = now.getMonth();
    const pad = (n: number) => String(n).padStart(2, '0');
    const toDateStr = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;

    switch (preset) {
      case 'Today': {
        const tStr = toDateStr(now);
        return { start: tStr, end: tStr };
      }
      case 'Yesterday': {
        const y = new Date(now);
        y.setDate(y.getDate() - 1);
        const yStr = toDateStr(y);
        return { start: yStr, end: yStr };
      }
      case 'This Week': {
        const d = new Date(now);
        const day = d.getDay();
        const diff = d.getDate() - day + (day === 0 ? -6 : 1); // Monday
        const monday = new Date(d.setDate(diff));
        const sunday = new Date(monday);
        sunday.setDate(sunday.getDate() + 6);
        return { start: toDateStr(monday), end: toDateStr(sunday) };
      }
      case 'Monthly Till Date': {
        const start = `${year}-${pad(month + 1)}-01`;
        const end = toDateStr(now);
        return { start, end };
      }
      case 'Monthly': {
        const start = `${year}-${pad(month + 1)}-01`;
        const lastDay = new Date(year, month + 1, 0).getDate();
        const end = `${year}-${pad(month + 1)}-${pad(lastDay)}`;
        return { start, end };
      }
      case 'Quarterly': {
        const qMonth = Math.floor(month / 3) * 3;
        const start = `${year}-${pad(qMonth + 1)}-01`;
        const lastDay = new Date(year, qMonth + 3, 0).getDate();
        const end = `${year}-${pad(qMonth + 3)}-${pad(lastDay)}`;
        return { start, end };
      }
      case 'Yearly': {
        return { start: `${year}-01-01`, end: `${year}-12-31` };
      }
      default:
        return null;
    }
  }, []);

  const initialRange = getPresetRange('Monthly Till Date') || { start: '2026-08-01', end: '2026-08-31' };
  const [startDate, setStartDate] = useState(initialRange.start);
  const [startTime, setStartTime] = useState('00:00');
  const [endDate, setEndDate] = useState(initialRange.end);
  const [endTime, setEndTime] = useState('23:59');

  // Applied filters state
  const [appliedFilters, setAppliedFilters] = useState({
    project: 'All Projects',
    source: 'All Sources',
    startDate: initialRange.start,
    endDate: initialRange.end,
    startTime: '00:00',
    endTime: '23:59'
  });

  const masterProjects = useMemo(() => getUserScopedProjects(currentUser), [currentUser]);

  // Sync datePreset changes to startDate & endDate
  React.useEffect(() => {
    const range = getPresetRange(datePreset);
    if (range) {
      setStartDate(range.start);
      setEndDate(range.end);
      setAppliedFilters(prev => ({
        ...prev,
        startDate: range.start,
        endDate: range.end
      }));
    }
  }, [datePreset, getPresetRange]);

  const handleApplyFilter = () => {
    setAppliedFilters({
      project: selectedProject,
      source: selectedSource,
      startDate,
      endDate,
      startTime,
      endTime
    });
  };

  const handleRefreshFilters = () => {
    setSelectedProject('All Projects');
    setSelectedSource('All Sources');
    setDatePreset('Monthly Till Date');
    const range = getPresetRange('Monthly Till Date') || { start: '2026-08-01', end: '2026-08-31' };
    setStartDate(range.start);
    setEndDate(range.end);
    setStartTime('00:00');
    setEndTime('23:59');
    setAppliedFilters({
      project: 'All Projects',
      source: 'All Sources',
      startDate: range.start,
      endDate: range.end,
      startTime: '00:00',
      endTime: '23:59'
    });
  };

  // Filtered Leads based on active applied filters
  const filteredLeads = useMemo(() => {
    return userLeads.filter(l => {
      if (!l) return false;

      // 1. Project filter
      if (appliedFilters.project && appliedFilters.project !== 'All Projects' && appliedFilters.project !== 'All') {
        const pName = (l.projectInterested || (l as any).project || (l as any).propertyName || '').toLowerCase();
        const targetP = appliedFilters.project.toLowerCase();
        if (!pName.includes(targetP) && !targetP.includes(pName)) return false;
      }

      // 2. Source filter
      if (appliedFilters.source && appliedFilters.source !== 'All Sources' && appliedFilters.source !== 'All') {
        const src = (l.source || (l as any).leadSource || '').toLowerCase();
        const targetS = appliedFilters.source.toLowerCase();
        if (!src.includes(targetS) && !targetS.includes(src)) return false;
      }

      // 3. Date Range filter
      const lDateStr = (l.createdDate || l.date || (l as any).createdAt || '').split('T')[0];
      if (lDateStr && lDateStr.length >= 10) {
        if (appliedFilters.startDate && lDateStr < appliedFilters.startDate) return false;
        if (appliedFilters.endDate && lDateStr > appliedFilters.endDate) return false;
      }

      return true;
    });
  }, [userLeads, appliedFilters]);

  // Stage counts derived from filteredLeads
  const activeNewCount = filteredLeads.length === 0 ? 0 : filteredLeads.filter(l => isLeadNewEnquiry(l) && !isBookedLead(l)).length;
  const prospectCount = filteredLeads.filter(l => l.status === 'Prospect' && !isBookedLead(l)).length;
  const ringingCount = filteredLeads.filter(l => l.status === 'Ringing' && !isBookedLead(l)).length;
  const whatsappCount = filteredLeads.filter(l => l.status === 'Whatsapp' && !isBookedLead(l)).length;
  const opportunityCount = filteredLeads.filter(l => l.status === 'Opportunity' && !isBookedLead(l)).length;
  // Canonical Conducted Site Visits: combines getCombinedSiteVisits() with leads marked SV done
  const conductedSiteVisitsList = useMemo(() => {
    const combinedVisits = getCombinedSiteVisits(undefined, leads);
    const conductedFromCombined = combinedVisits.filter(v => (v.status || '').toLowerCase() === 'conducted');

    const list: Array<{
      id: string;
      leadId: string;
      name: string;
      phone: string;
      project: string;
      exec: string;
      date: string;
    }> = [];

    const seenKeys = new Set<string>();

    // 1. Conducted site visits from getCombinedSiteVisits
    conductedFromCombined.forEach(v => {
      // Apply Project Filter if selected
      if (appliedFilters.project && appliedFilters.project !== 'All Projects' && appliedFilters.project !== 'All') {
        const p = (v.project || (v as any).propertyName || '').toLowerCase();
        const targetP = appliedFilters.project.toLowerCase();
        if (!p.includes(targetP) && !targetP.includes(p)) return;
      }
      // Apply Source Filter if selected
      if (appliedFilters.source && appliedFilters.source !== 'All Sources' && appliedFilters.source !== 'All') {
        const s = (v.source || (v as any).leadSource || '').toLowerCase();
        const targetS = appliedFilters.source.toLowerCase();
        if (!s.includes(targetS) && !targetS.includes(s)) return;
      }

      const key = (v.leadName || v.leadId || '').toLowerCase().trim();
      if (!seenKeys.has(key)) {
        seenKeys.add(key);
        list.push({
          id: v.leadId || '',
          leadId: v.leadId ? v.leadId.replace('#', '').trim() : '',
          name: v.leadName,
          phone: v.phone || '',
          project: v.project || 'Property',
          exec: v.conductedBy || v.activityOwner || v.initiatedBy || 'Executive',
          date: v.conductedOn || v.scheduledOn || 'Recent'
        });
      }
    });

    // 2. Also include any lead in leads / filteredLeads that has isSiteVisitCompleted
    (leads || []).forEach(l => {
      if (!l || !isSiteVisitCompleted(l)) return;
      // Apply Project Filter if selected
      if (appliedFilters.project && appliedFilters.project !== 'All Projects' && appliedFilters.project !== 'All') {
        const p = (l.projectInterested || (l as any).project || (l as any).propertyName || '').toLowerCase();
        const targetP = appliedFilters.project.toLowerCase();
        if (!p.includes(targetP) && !targetP.includes(p)) return;
      }
      // Apply Source Filter if selected
      if (appliedFilters.source && appliedFilters.source !== 'All Sources' && appliedFilters.source !== 'All') {
        const s = (l.source || (l as any).leadSource || '').toLowerCase();
        const targetS = appliedFilters.source.toLowerCase();
        if (!s.includes(targetS) && !targetS.includes(s)) return;
      }

      const key = (l.name || l.id || '').toLowerCase().trim();
      if (!seenKeys.has(key)) {
        seenKeys.add(key);
        list.push({
          id: formatLeadId(l),
          leadId: l.id,
          name: l.name,
          phone: l.phone || '',
          project: l.projectInterested || 'Property',
          exec: l.siteVisitConductedByName || l.assignedTo || 'Executive',
          date: l.siteVisitCompletedAt || l.nextFollowUpDate || 'Recent'
        });
      }
    });

    return list;
  }, [leads, appliedFilters]);

  const siteVisitDoneCount = conductedSiteVisitsList.length;
  const revisitCount = filteredLeads.filter(l => isRevisitCompleted(l) && !isBookingCompleted(l)).length;
  const bookedCount = filteredLeads.filter(isBookingCompleted).length;
  const unqualifiedCount = filteredLeads.filter(l => l.status === 'Unqualified').length;
  const lostCount = filteredLeads.filter(l => isLostLead(l)).length;

  // Total Agreement Value from completed active booked leads in filteredLeads (no synthetic fallbacks)
  const totalAgreementValue = useMemo(() => {
    return filteredLeads.filter(isBookingCompleted).reduce((acc, l) => {
      return acc + resolveOfficialAgreementValue(l);
    }, 0);
  }, [filteredLeads]);

  const agreementValueStr = useMemo(() => {
    return formatINRCompact(totalAgreementValue);
  }, [totalAgreementValue]);

  // Formatted date range subtitle for breakdown cards
  const dateRangeSubtitle = useMemo(() => {
    try {
      const sParts = appliedFilters.startDate.split('-');
      const eParts = appliedFilters.endDate.split('-');
      const sDateObj = new Date(Number(sParts[0]), Number(sParts[1]) - 1, Number(sParts[2]));
      const eDateObj = new Date(Number(eParts[0]), Number(eParts[1]) - 1, Number(eParts[2]));
      const sStr = formatDateOnly(sDateObj);
      const eStr = formatDateOnly(eDateObj);
      return `Created At: ${sStr} ${appliedFilters.startTime} to ${eStr} ${appliedFilters.endTime}`;
    } catch {
      return `Period: ${appliedFilters.startDate} to ${appliedFilters.endDate}`;
    }
  }, [appliedFilters]);

  // Side Agenda Calendar State
  const [agendaDate, setAgendaDate] = useState<Date>(new Date());
  const [isSummaryDatePickerOpen, setIsSummaryDatePickerOpen] = useState(false);
  const dateInputRef = React.useRef<HTMLInputElement>(null);

  const formattedAgendaDate = useMemo(() => {
    const days = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
    const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
    const dayName = days[agendaDate.getDay()];
    const dateNum = agendaDate.getDate();
    const monthName = months[agendaDate.getMonth()];
    return `${dayName}, ${dateNum} ${monthName}`;
  }, [agendaDate]);

  const handlePrevDay = () => {
    setAgendaDate(prev => {
      const next = new Date(prev);
      next.setDate(next.getDate() - 1);
      return next;
    });
  };

  const handleNextDay = () => {
    setAgendaDate(prev => {
      const next = new Date(prev);
      next.setDate(next.getDate() + 1);
      return next;
    });
  };

  const currentExecName = currentUser?.name || 'Executive';

  const siteVisitsCards = useMemo(() => {
    const visits = (userLeads || []).filter(l => {
      if (!l || isBookingCompleted(l)) return false;
      const svDate = l.siteVisitCompletedAt || l.followUpHistory?.find((f: any) => f.type === 'Site Visit')?.nextFollowUpDate || (l.visitHistory && l.visitHistory[0]?.date) || l.nextFollowUpDate;
      const isTargetVisit = isScheduledForTargetDate(svDate, agendaDate) || isScheduledForTargetDate(l.siteVisitCompletedAt, agendaDate);

      if (isTargetVisit) {
        return isSiteVisitCompleted(l);
      }
      return false;
    });

    return visits.map(l => {
      const displayId = formatLeadId(l);
      return {
        id: displayId,
        leadId: l.id,
        name: l.name,
        phone: l.phone || '',
        stage: 'SV DONE 🟢',
        time: l.siteVisitCompletedAt ? `Completed at ${l.siteVisitCompletedAt.split(',')[1] || l.siteVisitCompletedAt}` : (l.nextFollowUpDate || 'Completed'),
        exec: l.siteVisitConductedByName || l.assignedTo || currentExecName,
        leadObj: l
      };
    });
  }, [userLeads, currentExecName, agendaDate]);

  const followupCards = useMemo(() => {
    const followups: Array<{
      id: string;
      leadId: string;
      name: string;
      phone: string;
      stage: string;
      time: string;
      exec: string;
      leadObj: any;
    }> = [];

    const seenLeadIds = new Set<string>();

    (userLeads || []).forEach(l => {
      if (!l || seenLeadIds.has(l.id) || isBookedLead(l) || isLeadBookedOrTerminalForFollowUp(l) || isLostLead(l)) return;

      let matchedFup: any = null;
      if (l.followUpHistory && Array.isArray(l.followUpHistory) && l.followUpHistory.length > 0) {
        matchedFup = l.followUpHistory.find((f: any) => {
          const dt = f.nextFollowUpDate || f.date || f.scheduledTime || f.targetTimestamp;
          return isScheduledForTargetDate(dt, agendaDate) && f.status !== 'Conducted' && f.status !== 'Did Not Respond' && f.status !== 'Lost' && f.status !== 'Unqualified';
        }) || l.followUpHistory.find((f: any) => isScheduledForTargetDate(f.nextFollowUpDate || f.date || f.scheduledTime || f.targetTimestamp, agendaDate));
      }

      if (!matchedFup && l.lastFollowUp) {
        const dt = (l.lastFollowUp as any).nextFollowUpDate || (l.lastFollowUp as any).date || (l.lastFollowUp as any).targetTimestamp;
        if (isScheduledForTargetDate(dt, agendaDate)) {
          matchedFup = l.lastFollowUp;
        }
      }

      const hasNextMatch = Boolean(l.nextFollowUpDate && isScheduledForTargetDate(l.nextFollowUpDate, agendaDate));

      if (matchedFup || hasNextMatch) {
        seenLeadIds.add(l.id);
        const displayId = formatLeadId(l);
        const scheduledTime = matchedFup?.nextFollowUpDate || matchedFup?.scheduledTime || matchedFup?.date || l.nextFollowUpDate || 'Pending Followup';
        const execName = matchedFup?.assignedTo || matchedFup?.conductedBy || matchedFup?.user || matchedFup?.initiatedBy || l.assignedTo || currentExecName;

        followups.push({
          id: displayId,
          leadId: l.id,
          name: l.name,
          phone: l.phone || '',
          stage: l.status || 'Prospect',
          time: scheduledTime,
          exec: execName,
          leadObj: l
        });
      }
    });

    return followups;
  }, [userLeads, currentExecName, agendaDate]);

  // Agenda Cards data tailored by activePill
  const agendaCardsList = useMemo(() => {
    if (activePill === 'visits') return siteVisitsCards || [];
    return followupCards || [];
  }, [activePill, siteVisitsCards, followupCards]);

  // Dynamic calculation for Lead By Sales breakdown derived from filteredLeads
  const salesBreakdownList = useMemo(() => {
    if (isAdmin) {
      const staffCountsMap = new Map<string, number>();
      const keyStaffNames = [
        'Sandeep Sharma',
        'Pooja Pandey',
        'Arvind Sharma',
        'Shubham Pandey',
        'Nandani Yadav',
        'Nilesh Bhagat',
        'Yogesh Sharma',
        'Nitu Rajbhar'
      ];

      keyStaffNames.forEach(name => staffCountsMap.set(name, 0));

      filteredLeads.forEach(lead => {
        const assignedName = getLeadAssignedName(lead, allStaff);
        let matched = keyStaffNames.find(n => n.toLowerCase() === assignedName.toLowerCase());
        if (!matched && isNeetuOrNitu(assignedName)) matched = 'Nitu Rajbhar';
        if (!matched) matched = assignedName;
        staffCountsMap.set(matched, (staffCountsMap.get(matched) || 0) + 1);
      });

      const total = filteredLeads.length || 1;
      return Array.from(staffCountsMap.entries())
        .filter(([_, count]) => count > 0)
        .map(([name, count]) => ({
          name,
          count,
          pct: filteredLeads.length > 0 ? (count / total) * 100 : 0
        }))
        .sort((a, b) => b.count - a.count);
    } else {
      const loggedInName = currentUser?.name || 'Logged-in Executive';
      return [
        {
          name: loggedInName,
          count: filteredLeads.length,
          pct: 100
        }
      ];
    }
  }, [filteredLeads, isAdmin, currentUser]);

  return (
    <div className="space-y-4 animate-in fade-in duration-200 font-sans pb-8">
      {/* Hidden Date Input for Calendar Picker */}
      <input
        type="date"
        ref={dateInputRef}
        className="hidden"
        value={agendaDate.toISOString().split('T')[0]}
        onChange={(e) => {
          if (e.target.value) {
            const [y, m, d] = e.target.value.split('-').map(Number);
            setAgendaDate(new Date(y, m - 1, d));
          }
        }}
      />
      {/* Main Split Grid (Left 70%, Right Agenda Panel 30%) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">

        {/* LEFT COLUMN: Lead to Booking Analytics Canvas (8 Cols ~ 70%) */}
        <div className="lg:col-span-8 space-y-4">

          {/* Top Filter Controls Card */}
          <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-xs space-y-3">
            {/* Row 1: Project & Source Dropdowns + Refresh */}
            <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
              <div className="flex-1">
                <SearchableSelect
                  label="Project"
                  icon={Building2}
                  placeholder={`All Projects (${masterProjects.length})`}
                  value={selectedProject}
                  onChange={(val) => {
                    setSelectedProject(val);
                    setAppliedFilters(prev => ({ ...prev, project: val }));
                  }}
                  options={masterProjects.map(p => ({ id: p, label: p }))}
                />
              </div>

              <div className="relative flex-1">
                <select
                  value={selectedSource}
                  onChange={(e) => {
                    const val = e.target.value;
                    setSelectedSource(val);
                    setAppliedFilters(prev => ({ ...prev, source: val }));
                  }}
                  className="w-full pl-9 pr-3.5 py-2.5 rounded-xl border border-slate-200 text-xs font-bold text-slate-800 bg-slate-50/60 hover:bg-slate-50 focus:outline-none focus:border-[#6b52d1] cursor-pointer appearance-none transition-all"
                >
                  <option value="All Sources">All Sources ({analyticsSourceOptions.length} Channels)</option>
                  {analyticsSourceOptions.map((src, idx) => (
                    <option key={idx} value={src}>{src}</option>
                  ))}
                </select>
                <Filter className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-3 pointer-events-none" />
              </div>

              <button
                onClick={handleRefreshFilters}
                className="p-2.5 rounded-xl border border-purple-200 bg-purple-50 text-[#6b52d1] hover:bg-purple-100 cursor-pointer shrink-0 transition-all self-end sm:self-auto active:scale-95 shadow-2xs"
                title="Reset / Refresh Analytics Filters"
              >
                <RefreshCw className="w-4 h-4" />
              </button>
            </div>

            {/* Row 2: Date Presets & Date-Time Pickers + Apply */}
            <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-2 pt-1 text-xs">
              <div className="flex flex-wrap items-center gap-1.5 flex-1 min-w-0">
                <select
                  value={datePreset}
                  onChange={(e) => setDatePreset(e.target.value)}
                  className="px-2.5 py-1.5 rounded-xl border border-slate-200 font-bold text-slate-800 bg-slate-50 focus:outline-none focus:border-[#6b52d1] cursor-pointer text-xs shrink-0 max-w-[160px]"
                >
                  <option value="Monthly Till Date">Monthly Till Date</option>
                  <option value="Monthly">Monthly (Full Month)</option>
                  <option value="Quarterly">Quarterly (Q3)</option>
                  <option value="Yearly">Yearly (Annual)</option>
                  <option value="Today">Today</option>
                  <option value="Yesterday">Yesterday</option>
                  <option value="This Week">This Week</option>
                  <option value="Custom Range">Custom Range</option>
                </select>

                {/* Start Date & Time */}
                <div className="flex items-center gap-1 bg-slate-50 border border-slate-200 rounded-xl px-2 py-1.5 focus-within:border-[#6b52d1] text-[11px] shrink-0">
                  <input
                    type="date"
                    value={startDate}
                    onChange={(e) => {
                      setStartDate(e.target.value);
                      setDatePreset('Custom Range');
                    }}
                    className="bg-transparent font-bold text-slate-800 focus:outline-none cursor-pointer max-w-[105px]"
                  />
                  <input
                    type="time"
                    value={startTime}
                    onChange={(e) => setStartTime(e.target.value)}
                    className="bg-transparent font-bold text-slate-600 focus:outline-none cursor-pointer border-l border-slate-200 pl-1 max-w-[70px]"
                  />
                </div>

                <span className="text-slate-400 font-bold text-[10.5px] px-0.5 shrink-0">to</span>

                {/* End Date & Time */}
                <div className="flex items-center gap-1 bg-slate-50 border border-slate-200 rounded-xl px-2 py-1.5 focus-within:border-[#6b52d1] text-[11px] shrink-0">
                  <input
                    type="date"
                    value={endDate}
                    onChange={(e) => {
                      setEndDate(e.target.value);
                      setDatePreset('Custom Range');
                    }}
                    className="bg-transparent font-bold text-slate-800 focus:outline-none cursor-pointer max-w-[105px]"
                  />
                  <input
                    type="time"
                    value={endTime}
                    onChange={(e) => setEndTime(e.target.value)}
                    className="bg-transparent font-bold text-slate-600 focus:outline-none cursor-pointer border-l border-slate-200 pl-1 max-w-[70px]"
                  />
                </div>
              </div>

              {/* Apply Button */}
              <button
                onClick={handleApplyFilter}
                className="px-4 py-1.5 bg-[#6b52d1] hover:bg-[#5941be] text-white font-extrabold text-xs rounded-xl cursor-pointer shadow-xs transition-all active:scale-95 shrink-0 self-end sm:self-auto"
              >
                Apply
              </button>
            </div>
          </div>

          {/* Quick Summary Section (4 Cards - Executive Modern Design) */}
          <div className="bg-white p-4.5 rounded-2xl border border-slate-200 shadow-xs space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-[10.5px] font-black text-slate-400 uppercase tracking-wider block">Lead Conversion Quick Summary</span>
              <span className="text-[10.5px] font-semibold text-indigo-600 bg-indigo-50 px-2 py-0.5 rounded-md border border-indigo-100">Live Ingestion</span>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              {/* Card 1: Total Leads */}
              <div
                onClick={() => {
                  window.history.pushState({}, '', '?view=leads');
                  window.dispatchEvent(new Event('popstate'));
                }}
                className="bg-gradient-to-br from-indigo-50/60 via-white to-white p-4 rounded-2xl border border-slate-200/90 hover:border-indigo-300 text-left space-y-2 cursor-pointer transition-all hover:shadow-md group active:scale-95 flex flex-col justify-between"
              >
                <div className="flex items-center justify-between">
                  <span className="text-[10px] font-extrabold text-slate-500 group-hover:text-indigo-600 uppercase tracking-wider block">Total Leads</span>
                  <div className="w-7 h-7 rounded-lg bg-indigo-100/80 text-indigo-600 flex items-center justify-center">
                    <Users className="w-3.5 h-3.5" />
                  </div>
                </div>
                <div>
                  <span className="text-2xl sm:text-3xl font-black font-sans text-slate-900 group-hover:text-indigo-600 transition-colors">
                    {formatNumber(filteredLeads.length)}
                  </span>
                  <p className="text-[10px] text-slate-400 font-medium mt-0.5">Click to view leads →</p>
                </div>
              </div>

              {/* Card 2: Conducted Site Visits */}
              <div
                onClick={() => {
                  window.history.pushState({}, '', '?view=conversations/site-visits');
                  window.dispatchEvent(new Event('popstate'));
                }}
                className="bg-gradient-to-br from-emerald-50/60 via-white to-white p-4 rounded-2xl border border-slate-200/90 hover:border-emerald-300 text-left space-y-2 cursor-pointer transition-all hover:shadow-md group active:scale-95 flex flex-col justify-between"
              >
                <div className="flex items-center justify-between">
                  <span className="text-[10px] font-extrabold text-slate-500 group-hover:text-emerald-600 uppercase tracking-wider block">Site Visits</span>
                  <div className="w-7 h-7 rounded-lg bg-emerald-100/80 text-emerald-600 flex items-center justify-center">
                    <Compass className="w-3.5 h-3.5" />
                  </div>
                </div>
                <div>
                  <span className="text-2xl sm:text-3xl font-black font-sans text-slate-900 group-hover:text-emerald-600 transition-colors">
                    {siteVisitDoneCount}
                  </span>
                  <p className="text-[10px] text-slate-400 font-medium mt-0.5">Conducted walkthroughs →</p>
                </div>
              </div>

              {/* Card 3: Bookings */}
              <div
                onClick={() => {
                  window.history.pushState({}, '', '?view=bookings/details');
                  window.dispatchEvent(new Event('popstate'));
                }}
                className="bg-gradient-to-br from-purple-50/60 via-white to-white p-4 rounded-2xl border border-slate-200/90 hover:border-purple-300 text-left space-y-2 cursor-pointer transition-all hover:shadow-md group active:scale-95 flex flex-col justify-between"
              >
                <div className="flex items-center justify-between">
                  <span className="text-[10px] font-extrabold text-slate-500 group-hover:text-purple-600 uppercase tracking-wider block">Bookings</span>
                  <div className="w-7 h-7 rounded-lg bg-purple-100/80 text-purple-600 flex items-center justify-center">
                    <CheckCircle2 className="w-3.5 h-3.5" />
                  </div>
                </div>
                <div>
                  <span className="text-2xl sm:text-3xl font-black font-sans text-slate-900 group-hover:text-purple-600 transition-colors">
                    {bookedCount}
                  </span>
                  <p className="text-[10px] text-slate-400 font-medium mt-0.5">Closed deal tokens →</p>
                </div>
              </div>

              {/* Card 4: Agreement Value */}
              <div
                onClick={() => {
                  window.history.pushState({}, '', '?view=bookings/details');
                  window.dispatchEvent(new Event('popstate'));
                }}
                className="bg-gradient-to-br from-amber-50/60 via-white to-white p-4 rounded-2xl border border-slate-200/90 hover:border-amber-300 text-left space-y-2 cursor-pointer transition-all hover:shadow-md group active:scale-95 flex flex-col justify-between"
              >
                <div className="flex items-center justify-between">
                  <span className="text-[10px] font-extrabold text-slate-500 group-hover:text-amber-600 uppercase tracking-wider block">Agreement Value</span>
                  <div className="w-7 h-7 rounded-lg bg-amber-100/80 text-amber-600 flex items-center justify-center">
                    <DollarSign className="w-3.5 h-3.5" />
                  </div>
                </div>
                <div>
                  <span className="text-2xl sm:text-3xl font-black font-sans text-slate-900 group-hover:text-amber-600 transition-colors">
                    {agreementValueStr}
                  </span>
                  <p className="text-[10px] text-slate-400 font-medium mt-0.5">Total closed revenue →</p>
                </div>
              </div>
            </div>
          </div>

          {/* Sub-Navigation Tabs (Leads, Site Visits, Bookings) */}
          <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
            <div className="flex items-center gap-6 px-5 border-b border-slate-100 pt-3">
              <button
                type="button"
                onClick={() => setActiveTab('leads')}
                className={`pb-3 text-xs font-extrabold cursor-pointer border-b-2 transition-all ${activeTab === 'leads' ? 'border-[#6b52d1] text-[#6b52d1]' : 'border-transparent text-slate-400 hover:text-slate-600'
                  }`}
              >
                Leads Analytics ({filteredLeads.length})
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('site-visits')}
                className={`pb-3 text-xs font-extrabold cursor-pointer border-b-2 transition-all ${activeTab === 'site-visits' ? 'border-[#6b52d1] text-[#6b52d1]' : 'border-transparent text-slate-400 hover:text-slate-600'
                  }`}
              >
                Site Visits ({siteVisitDoneCount})
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('revisits')}
                className={`pb-3 text-xs font-extrabold cursor-pointer border-b-2 transition-all ${activeTab === 'revisits' ? 'border-[#6b52d1] text-[#6b52d1]' : 'border-transparent text-slate-400 hover:text-slate-600'
                  }`}
              >
                Revisits ({revisitCount})
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('bookings')}
                className={`pb-3 text-xs font-extrabold cursor-pointer border-b-2 transition-all ${activeTab === 'bookings' ? 'border-[#6b52d1] text-[#6b52d1]' : 'border-transparent text-slate-400 hover:text-slate-600'
                  }`}
              >
                Bookings Summary ({bookedCount})
              </button>
            </div>

            {/* Tab Content Canvas */}
            <div className="p-5">
              {activeTab === 'leads' && (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">

                  {/* Card 1: Lead By Sales (Dynamic Staff Breakdown) */}
                  <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden shadow-2xs">
                    <div className="bg-slate-50/80 px-4 py-3 border-b border-slate-200 flex items-center justify-between">
                      <span className="text-xs font-extrabold text-slate-800 flex items-center gap-1.5">
                        Lead By Sales <span className="text-[10px] text-slate-400 font-normal">🛈</span>
                      </span>
                    </div>
                    <div className="px-4 py-2 text-[10.5px] text-slate-400 border-b border-slate-100 font-medium">
                      {dateRangeSubtitle}
                    </div>

                    <div className="p-4 space-y-3 text-xs">
                      <div className="flex justify-between font-extrabold text-slate-400 border-b border-slate-100 pb-2 text-[10px] uppercase tracking-wider">
                        <span>Sales Staff</span>
                        <span>Unique Leads ({formatNumber(filteredLeads.length)})</span>
                      </div>
                      <div className="space-y-2 max-h-[240px] overflow-y-auto pr-1 sidebar-scrollbar">
                        {salesBreakdownList.length === 0 ? (
                          <div className="py-6 text-center text-xs text-slate-400 font-semibold border border-dashed border-slate-200 rounded-xl bg-slate-50/60">
                            No leads recorded for this period.
                          </div>
                        ) : (
                          salesBreakdownList.map((item) => (
                          <div
                            key={item.name}
                            onClick={() => {
                              window.history.pushState({}, '', `?view=reports/employee&employee=${encodeURIComponent(item.name)}`);
                              window.dispatchEvent(new Event('popstate'));
                            }}
                            className="flex items-center justify-between p-1.5 rounded-xl hover:bg-indigo-50/60 cursor-pointer transition-all group border border-transparent hover:border-indigo-100"
                            title={`Click to open ${item.name}'s Employee Performance Report`}
                          >
                            <span className="font-bold text-slate-800 group-hover:text-[#6b52d1] w-32 truncate">{item.name}</span>
                            <div className="flex-1 mx-3 bg-slate-100 h-3.5 rounded-full overflow-hidden relative">
                              <div className="h-full bg-gradient-to-r from-[#6b52d1] to-[#8b72e1] group-hover:from-[#583dc9] group-hover:to-[#785ed5] rounded-full transition-all duration-300" style={{ width: `${item.count > 0 ? Math.max(6, item.pct) : 0}%` }} />
                            </div>
                            <span className="font-bold text-slate-900 group-hover:text-[#6b52d1] font-mono text-xs w-10 text-right">{item.count}</span>
                          </div>
                          ))
                        )}
                      </div>
                    </div>
                  </div>

                  {/* Card 2: Lead By Stage (All Rows Clickable) */}
                  <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden shadow-2xs">
                    <div className="bg-slate-50/80 px-4 py-3 border-b border-slate-200 flex items-center justify-between">
                      <span className="text-xs font-extrabold text-slate-800 flex items-center gap-1.5">
                        Lead By Stage <span className="text-[10px] text-slate-400 font-normal">🛈</span>
                      </span>
                    </div>
                    <div className="px-4 py-2 text-[10.5px] text-slate-400 border-b border-slate-100 font-medium">
                      {dateRangeSubtitle}
                    </div>

                    <div className="p-4 space-y-3 text-xs">
                      <div className="flex justify-between font-extrabold text-slate-400 border-b border-slate-100 pb-2 text-[10px] uppercase tracking-wider">
                        <span>Pipeline Lead Stage</span>
                        <span>Total ({filteredLeads.length})</span>
                      </div>
                      <div className="space-y-2">
                        {(() => {
                          const total = filteredLeads.length || 1;
                          const stageItems = pipelineStages.map(st => {
                            const count = filteredLeads.filter(l => {
                              const s = (l.status || '').toLowerCase();
                              const target = st.name.toLowerCase();
                              if (s === target) return true;
                              if (target === 'deal closed' || target === 'booked') return isBookedLead(l);
                              return false;
                            }).length;
                            return { st, count };
                          }).filter(item => item.count > 0);
                          if (stageItems.length === 0) {
                            return (
                              <div className="py-6 text-center text-xs text-slate-400 font-semibold border border-dashed border-slate-200 rounded-xl bg-slate-50/60">
                                No stage activity recorded for this period.
                              </div>
                            );
                          }
                          return stageItems.map(({ st, count }) => {
                            const pct = ((count / total) * 100).toFixed(1);
                            const isDealClosed = st.name.toLowerCase().includes('deal closed') || st.name.toLowerCase().includes('booked');
                            const route = isDealClosed ? '?view=bookings/details' : `?view=leads&stage=${encodeURIComponent(st.name)}`;
                            return (
                              <div
                                key={st.id || st.name}
                                onClick={() => {
                                  if (onViewChange) {
                                    onViewChange(route.startsWith('?') ? route.slice(1) : route);
                                  } else {
                                    window.history.pushState({}, '', route);
                                    window.dispatchEvent(new Event('popstate'));
                                  }
                                }}
                                className="flex items-center justify-between p-1.5 rounded-xl hover:bg-slate-50 cursor-pointer transition-all group border border-transparent hover:border-slate-200"
                                title={`Click to view ${st.name} leads`}
                              >
                                <div className="flex items-center gap-2 w-32 truncate">
                                  <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ backgroundColor: st.color || '#6366f1' }} />
                                  <span className="font-bold text-slate-800 group-hover:text-[#6b52d1] truncate">{st.name}</span>
                                </div>
                                <div className="flex-1 mx-3 bg-slate-100 h-3.5 rounded-full overflow-hidden relative">
                                  <div
                                    className="h-full rounded-full transition-all duration-300"
                                    style={{
                                      width: `${Math.max(Number(pct), 2)}%`,
                                      backgroundColor: st.color || '#6366f1'
                                    }}
                                  />
                                </div>
                                <span className="font-bold text-slate-900 group-hover:text-[#6b52d1] font-mono text-xs w-14 text-right">{count} ({pct}%)</span>
                              </div>
                            );
                          });
                        })()}
                      </div>
                    </div>
                  </div>

                </div>
              )}

              {activeTab === 'site-visits' && (
                <div className="space-y-3">
                  <div className="flex items-center justify-between text-xs font-bold text-slate-600 pb-2 border-b border-slate-100">
                    <span>Conducted Site Visits ({siteVisitDoneCount})</span>
                    <span className="text-slate-400 font-medium">{dateRangeSubtitle}</span>
                  </div>
                  {conductedSiteVisitsList.length === 0 ? (
                    <div className="py-8 text-center text-xs text-slate-400 font-bold bg-slate-50 rounded-2xl border border-dashed border-slate-200">
                      No conducted site visits found for this filter period.
                    </div>
                  ) : (
                    <div className="space-y-2 max-h-[350px] overflow-y-auto pr-1 sidebar-scrollbar">
                      {conductedSiteVisitsList.map(v => (
                        <div key={v.id || v.leadId || v.name} className="p-3 bg-slate-50 hover:bg-slate-100 rounded-xl border border-slate-200 flex items-center justify-between text-xs">
                          <div>
                            <p className="font-bold text-slate-800">{v.name} <span className="text-slate-400 font-mono text-[11px]">({v.phone})</span></p>
                            <p className="text-[11px] text-slate-500 mt-0.5">{v.project || 'Township'} • {v.exec || 'Executive'}</p>
                          </div>
                          <span className="px-2.5 py-1 rounded-full bg-emerald-100 text-emerald-800 font-bold text-[10px]">SV Done 🟢</span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {activeTab === 'revisits' && (
                <div className="space-y-3">
                  <div className="flex items-center justify-between text-xs font-bold text-slate-600 pb-2 border-b border-slate-100">
                    <span>Completed Revisits ({revisitCount})</span>
                    <span className="text-slate-400 font-medium">{dateRangeSubtitle}</span>
                  </div>
                  {filteredLeads.filter(l => isRevisitCompleted(l) && !isBookingCompleted(l)).length === 0 ? (
                    <div className="py-8 text-center text-xs text-slate-400 font-bold bg-slate-50 rounded-2xl border border-dashed border-slate-200">
                      No completed revisits found for this filter period.
                    </div>
                  ) : (
                    <div className="space-y-2 max-h-[350px] overflow-y-auto pr-1 sidebar-scrollbar">
                      {filteredLeads.filter(l => isRevisitCompleted(l) && !isBookingCompleted(l)).map(l => (
                        <div key={l.id} className="p-3 bg-fuchsia-50/50 hover:bg-fuchsia-50 rounded-xl border border-fuchsia-200 flex items-center justify-between text-xs">
                          <div>
                            <p className="font-bold text-slate-800">{l.name} <span className="text-slate-400 font-mono text-[11px]">({l.phone})</span></p>
                            <p className="text-[11px] text-slate-500 mt-0.5">{l.projectInterested || 'Township'} • {l.assignedTo || 'Executive'}</p>
                          </div>
                          <span className="px-2.5 py-1 rounded-full bg-fuchsia-100 text-fuchsia-800 font-bold text-[10px]">Revisit Done 🌸</span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {activeTab === 'bookings' && (
                <div className="space-y-3">
                  <div className="flex items-center justify-between text-xs font-bold text-slate-600 pb-2 border-b border-slate-100">
                    <span>Confirmed Bookings ({bookedCount})</span>
                    <span className="text-emerald-700 font-extrabold">{agreementValueStr}</span>
                  </div>
                  {filteredLeads.filter(isBookingCompleted).length === 0 ? (
                    <div className="py-8 text-center text-xs text-slate-400 font-bold bg-slate-50 rounded-2xl border border-dashed border-slate-200">
                      No confirmed bookings found for this filter period.
                    </div>
                  ) : (
                    <div className="space-y-2 max-h-[350px] overflow-y-auto pr-1 sidebar-scrollbar">
                      {filteredLeads.filter(isBookingCompleted).map(l => (
                        <div key={l.id} className="p-3 bg-emerald-50/50 hover:bg-emerald-50 rounded-xl border border-emerald-200 flex items-center justify-between text-xs">
                          <div>
                            <p className="font-bold text-slate-800">{l.bookingCustomerName || l.name} <span className="text-slate-400 font-mono text-[11px]">({l.phone})</span></p>
                            <p className="text-[11px] text-slate-500 mt-0.5">{l.bookingProjectName || l.projectInterested || 'Township'} • Unit: {l.bookingUnitNo || 'N/A'}</p>
                          </div>
                          <div className="text-right">
                            <span className="font-black text-emerald-700 block">{resolveOfficialAgreementValue(l) > 0 ? formatINRCompact(resolveOfficialAgreementValue(l)) : 'Booked'}</span>
                            <span className="text-[10px] text-slate-400 font-medium">By {l.assignedTo || 'Executive'}</span>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}

                  {filteredLeads.filter(isBookingPendingApproval).length > 0 && (
                    <div className="pt-2 border-t border-slate-100 space-y-2">
                      <div className="flex items-center justify-between text-xs font-bold text-amber-800">
                        <span>Pending approval ({filteredLeads.filter(isBookingPendingApproval).length})</span>
                        <span className="text-[10px] bg-amber-100 text-amber-900 px-2 py-0.5 rounded-full font-bold">Awaiting Confirmation</span>
                      </div>
                      <div className="space-y-2 max-h-[200px] overflow-y-auto pr-1 sidebar-scrollbar">
                        {filteredLeads.filter(isBookingPendingApproval).map(l => (
                          <div key={l.id} className="p-2.5 bg-amber-50/70 hover:bg-amber-50 rounded-xl border border-amber-200 flex items-center justify-between text-xs">
                            <div>
                              <p className="font-bold text-slate-800">{l.bookingCustomerName || l.name} <span className="text-slate-400 font-mono text-[11px]">({l.phone})</span></p>
                              <p className="text-[11px] text-slate-500 mt-0.5">{l.bookingProjectName || l.projectInterested || 'Township'} • Unit: {l.bookingUnitNo || 'N/A'}</p>
                            </div>
                            <div className="text-right">
                              <span className="font-black text-amber-700 block">{resolveOfficialAgreementValue(l) > 0 ? formatINRCompact(resolveOfficialAgreementValue(l)) : 'Pending approval'}</span>
                              <span className="text-[10px] text-amber-600 font-bold bg-amber-100 px-1.5 py-0.5 rounded">Pending approval</span>
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>

        </div>

        {/* RIGHT COLUMN: Calendar Agenda Drawer Panel (4 Cols ~ 30%) */}
        <div className="lg:col-span-4 bg-white rounded-2xl border border-slate-200 shadow-xs flex flex-col overflow-hidden">

          {/* Top Calendar Control */}
          <div className="p-3.5 border-b border-slate-100 flex items-center justify-between text-xs font-bold text-slate-700 bg-slate-50/60">
            <button
              onClick={handlePrevDay}
              className="p-1.5 hover:bg-slate-200/80 rounded-lg cursor-pointer transition-colors text-slate-600"
              title="Previous Day"
            >
              &lt;
            </button>

            <div className="relative">
              <div
                onClick={() => setIsSummaryDatePickerOpen(prev => !prev)}
                className="flex items-center gap-1.5 cursor-pointer hover:text-[#00AFD1] transition-colors"
                title="Click to pick custom date"
              >
                <span className="font-black text-slate-800">{formattedAgendaDate}</span>
                <Calendar className="w-3.5 h-3.5 text-[#00AFD1]" />
              </div>

              {isSummaryDatePickerOpen && (
                <div className="absolute top-full left-1/2 -translate-x-1/2 mt-2 z-50">
                  <AgendaCalendarPicker
                    selectedDate={agendaDate}
                    onSelectDate={(date) => {
                      setAgendaDate(date);
                      setIsSummaryDatePickerOpen(false);
                    }}
                    onClose={() => setIsSummaryDatePickerOpen(false)}
                    sourceLeads={userLeads}
                    currentUser={currentUser}
                    isAdmin={isAdmin}
                  />
                </div>
              )}
            </div>

            <button
              onClick={handleNextDay}
              className="p-1.5 hover:bg-slate-200/80 rounded-lg cursor-pointer transition-colors text-slate-600"
              title="Next Day"
            >
              &gt;
            </button>
          </div>

          {/* Action Pill Tabs */}
          <div className="p-3 flex items-center gap-2 border-b border-slate-100 bg-slate-50/30">
            <button
              onClick={() => setActivePill('visits')}
              className={`flex-1 py-2 px-2.5 rounded-xl text-xs font-extrabold text-center transition-all cursor-pointer flex items-center justify-center gap-1 ${activePill === 'visits' ? 'bg-[#00AFD1] text-white shadow-xs' : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                }`}
            >
              <span>Site visits:</span>
              <span className="font-black font-mono">{siteVisitsCards.length}</span>
            </button>

            <button
              onClick={() => setActivePill('followups')}
              className={`flex-1 py-2 px-2.5 rounded-xl text-xs font-extrabold text-center transition-all cursor-pointer flex items-center justify-center gap-1 ${activePill === 'followups' ? 'bg-[#00AFD1] text-white shadow-xs' : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                }`}
            >
              <span>Followups:</span>
              <span className="font-black font-mono">{followupCards.length}</span>
            </button>
          </div>

          {/* Agenda Task Stack */}
          <div className="p-3.5 space-y-3 flex-1 overflow-y-auto max-h-[500px] sidebar-scrollbar">
            {agendaCardsList.length === 0 ? (
              <div className="p-6 text-center text-slate-400 font-bold text-xs bg-slate-50 rounded-2xl border border-dashed border-slate-200">
                No {activePill === 'visits' ? 'site visits' : 'followups'} scheduled.
              </div>
            ) : (
              agendaCardsList.map(card => (
                <div
                  key={card.id}
                  onClick={() => {
                    const targetLeadParam = resolveFollowupNavigationTarget(card as any, leads) || card.leadId || card.id;
                    if (onViewChange) {
                      onViewChange(`leads?leadId=${encodeURIComponent(targetLeadParam)}`);
                    } else {
                      window.history.pushState({}, '', `?view=leads&leadId=${encodeURIComponent(targetLeadParam)}`);
                      window.dispatchEvent(new Event('popstate'));
                    }
                  }}
                  className="bg-white hover:bg-slate-50/80 transition-all text-slate-800 rounded-2xl p-3.5 border border-slate-200 hover:border-cyan-300 shadow-2xs hover:shadow-md space-y-2.5 cursor-pointer group active:scale-[0.99] border-l-4 border-l-[#00AFD1]"
                  title={`Click to open ${card.name}'s Lead Information`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <p className="text-xs font-black font-mono text-[#6b52d1]" title={getLeadAdminTooltip(card.leadObj || card)}>({card.id}) {card.name}</p>
                      <p className="text-[11px] font-bold text-slate-600 mt-0.5">{card.stage}</p>
                    </div>
                    <a
                      href={buildTelHref(card.phone)}
                      {...getCallAnchorTouchProps()}
                      onClick={(e) => handleCallLinkClick(e, card.phone)}
                      className="crm-call-action w-8 h-8 rounded-full bg-indigo-50 hover:bg-[#6b52d1] hover:text-white text-indigo-600 flex items-center justify-center shrink-0 transition-colors cursor-pointer shadow-2xs"
                      title={`Call ${card.phone}`}
                    >
                      <Phone className="w-3.5 h-3.5" />
                    </a>
                  </div>

                  <div className="pt-2 flex items-center justify-between text-[10.5px] border-t border-slate-100">
                    <div>
                      <span className="font-semibold text-slate-500">Pending at {card.time}</span>
                      <span className="text-slate-400 block">by {card.exec}</span>
                    </div>
                    <span
                      onClick={(e) => {
                        e.stopPropagation();
                        const targetLeadParam = resolveFollowupNavigationTarget(card as any, leads) || card.leadId || card.id;
                        if (onViewChange) {
                          onViewChange(`leads?leadId=${encodeURIComponent(targetLeadParam)}`);
                        } else {
                          window.history.pushState({}, '', `?view=leads&leadId=${encodeURIComponent(targetLeadParam)}`);
                          window.dispatchEvent(new Event('popstate'));
                        }
                      }}
                      className="font-bold text-[#6b52d1] hover:underline cursor-pointer flex items-center gap-0.5"
                    >
                      <span>View Details</span>
                      <ChevronRight className="w-3 h-3" />
                    </span>
                  </div>
                </div>
              ))
            )}
          </div>

        </div>

      </div>
    </div>
  );
}


// 4. AnalyticsDashboardPage
export function AnalyticsDashboardPage() {
  return (
    <div className="space-y-5 animate-in fade-in duration-200">
      <PageHeader
        title="Analytics Dashboard"
        subtitle="Deep data telemetry, predictive AI lead scoring distribution, and response time metrics"
        breadcrumbs={[{ label: 'Dashboard' }, { label: 'Analytics' }]}
        icon={<BarChart3 className="w-5 h-5" />}
      />
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-xs">
          <h3 className="text-xs font-bold text-slate-500 uppercase mb-3">AI Lead Score Distribution</h3>
          <div className="space-y-2 text-xs">
            <div className="flex justify-between font-semibold"><span className="text-rose-600">Hot (80-100)</span><span>412 leads (15.5%)</span></div>
            <div className="w-full bg-slate-100 h-2 rounded-full"><div className="bg-rose-500 h-2 rounded-full" style={{ width: '15.5%' }} /></div>
            <div className="flex justify-between font-semibold pt-2"><span className="text-amber-600">Warm (50-79)</span><span>1,120 leads (42.2%)</span></div>
            <div className="w-full bg-slate-100 h-2 rounded-full"><div className="bg-amber-500 h-2 rounded-full" style={{ width: '42.2%' }} /></div>
            <div className="flex justify-between font-semibold pt-2"><span className="text-slate-500">Cold (0-49)</span><span>1,122 leads (42.3%)</span></div>
            <div className="w-full bg-slate-100 h-2 rounded-full"><div className="bg-slate-400 h-2 rounded-full" style={{ width: '42.3%' }} /></div>
          </div>
        </div>
        <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-xs">
          <h3 className="text-xs font-bold text-slate-500 uppercase mb-3">First Contact SLA Performance</h3>
          <div className="space-y-3 text-xs">
            <div className="flex justify-between"><span className="font-semibold text-slate-700">Under 15 Minutes</span><span className="font-bold text-emerald-600">74%</span></div>
            <div className="flex justify-between"><span className="font-semibold text-slate-700">15 - 60 Minutes</span><span className="font-bold text-blue-600">18%</span></div>
            <div className="flex justify-between"><span className="font-semibold text-slate-700">1 - 4 Hours</span><span className="font-bold text-amber-600">5%</span></div>
            <div className="flex justify-between"><span className="font-semibold text-slate-700">Over 4 Hours / Unresponsive</span><span className="font-bold text-rose-600">3%</span></div>
          </div>
        </div>
      </div>
    </div>
  );
}

// 5. SalesDashboardPage
export function SalesDashboardPage() {
  return (
    <div className="space-y-5 animate-in fade-in duration-200">
      <PageHeader
        title="Sales Representative Performance Dashboard"
        subtitle="Individual targets, daily call quotas, site visit achievements, and team leaderboards"
        breadcrumbs={[{ label: 'Dashboard' }, { label: 'Sales Dashboard' }]}
        icon={<Briefcase className="w-5 h-5" />}
      />
      <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
        <table className="w-full text-xs">
          <thead>
            <tr className="bg-slate-50 border-b border-slate-100 text-[9.5px] uppercase font-bold text-slate-500">
              <th className="px-4 py-3 text-left">Executive</th>
              <th className="px-4 py-3 text-left">Branch</th>
              <th className="px-4 py-3 text-left">Leads Handled</th>
              <th className="px-4 py-3 text-left">Visits Completed</th>
              <th className="px-4 py-3 text-left">Bookings Won</th>
              <th className="px-4 py-3 text-left">Target Achieved</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-50">
            {[
              { name: 'Raj Kumar', branch: 'Boisar', leads: 420, visits: 48, bookings: 12, target: '120%' },
              { name: 'Sneha Tiwari', branch: 'Saphale', leads: 380, visits: 41, bookings: 9, target: '95%' },
              { name: 'Meera Singh', branch: 'Palghar HO', leads: 310, visits: 39, bookings: 10, target: '105%' },
              { name: 'Arjun Nair', branch: 'Palghar HO', leads: 290, visits: 32, bookings: 7, target: '88%' },
            ].map(r => (
              <tr key={r.name} className="hover:bg-slate-50">
                <td className="px-4 py-3 font-semibold text-slate-800">{r.name}</td>
                <td className="px-4 py-3 text-slate-600">{r.branch}</td>
                <td className="px-4 py-3 font-semibold text-slate-700">{r.leads}</td>
                <td className="px-4 py-3 text-slate-600">{r.visits}</td>
                <td className="px-4 py-3 font-bold text-emerald-600">{r.bookings}</td>
                <td className="px-4 py-3 font-mono font-bold text-[#00AFD1]">{r.target}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

// 6. MarketingDashboardPage
export function MarketingDashboardPage() {
  const cloudLeads = useCloudLeads();
  const metaCount = cloudLeads.filter(l => (l.source || '').includes('Meta') || (l.source || '').includes('Sandeep Sharma')).length;
  const housingCount = cloudLeads.filter(l => (l.source || '').includes('Housing')).length;
  const organicCount = cloudLeads.filter(l => {
    const src = (l.source || '').toLowerCase();
    return src.includes('walk') || src.includes('referral') || src.includes('reference') || src.includes('refrance');
  }).length;

  return (
    <div className="space-y-5 animate-in fade-in duration-200 font-sans">
      <PageHeader
        title="Marketing & Lead Source Performance"
        subtitle="Meta Ads campaigns, Google Search Ads, Cost Per Lead (CPL), and channel attribution"
        breadcrumbs={[{ label: 'Dashboard' }, { label: 'Marketing' }]}
        icon={<Megaphone className="w-5 h-5" />}
      />
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-xs space-y-2">
          <span className="text-xs font-bold text-slate-400 uppercase">Meta Ad Leads (Sandeep Sharma)</span>
          <p className="text-2xl font-black text-blue-600 font-mono">{formatNumber(metaCount)}</p>
          <p className="text-xs text-slate-500 font-medium">Live Graph API v20.0 (Ad Account: 729926778510952)</p>
        </div>
        <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-xs space-y-2">
          <span className="text-xs font-bold text-slate-400 uppercase">Housing.com Portal Enquiries</span>
          <p className="text-2xl font-black text-amber-600 font-mono">{formatNumber(housingCount)}</p>
          <p className="text-xs text-slate-500 font-medium">API Webhook Ingestion</p>
        </div>
        <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-xs space-y-2">
          <span className="text-xs font-bold text-slate-400 uppercase">Organic / Walk-ins / Kiosk</span>
          <p className="text-2xl font-black text-emerald-600 font-mono">{formatNumber(organicCount)}</p>
          <p className="text-xs text-slate-500 font-medium">Direct site visit QR code scans</p>
        </div>
      </div>
    </div>
  );
}

// 7. ExecutiveDashboardPage
export function ExecutiveDashboardPage() {
  return (
    <div className="space-y-5 animate-in fade-in duration-200">
      <PageHeader
        title="C-Suite Executive Overview"
        subtitle="High-level financial performance, multi-branch revenue targets, and strategic portfolio metrics"
        breadcrumbs={[{ label: 'Dashboard' }, { label: 'Executive Summary' }]}
        badge={{ text: 'C-Level', variant: 'purple' }}
        icon={<UserCheck className="w-5 h-5" />}
      />
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-xs space-y-2">
          <span className="text-xs font-bold text-slate-400 uppercase">Annual Projected Gross</span>
          <p className="text-2xl font-black text-[#00AFD1]">₹64.5 Cr</p>
          <p className="text-xs text-slate-500">FY 2026-27 Target</p>
        </div>
        <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-xs space-y-2">
          <span className="text-xs font-bold text-slate-400 uppercase">Bookings Confirmed</span>
          <p className="text-2xl font-black text-emerald-600">142 Units</p>
          <p className="text-xs text-slate-500">Across 4 active towers</p>
        </div>
        <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-xs space-y-2">
          <span className="text-xs font-bold text-slate-400 uppercase">Total Cash Collected</span>
          <p className="text-2xl font-black text-purple-600">₹19.8 Cr</p>
          <p className="text-xs text-slate-500">Agreement & milestone dues</p>
        </div>
        <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-xs space-y-2">
          <span className="text-xs font-bold text-slate-400 uppercase">Active Land Bank Value</span>
          <p className="text-2xl font-black text-amber-600">₹120 Cr</p>
          <p className="text-xs text-slate-500">Palghar & Boisar townships</p>
        </div>
      </div>
    </div>
  );
}

// 8. Accounts & Financial Money Dashboard (Active & Cancelled Bookings + Brokerage Tracking)
export function AccountsDashboardPage({
  currentUser,
  leads = getCloudLeads(),
  allStaff,
  onViewChange,
  onUpdateLead
}: {
  currentUser?: Staff;
  leads?: Lead[];
  allStaff?: Staff[];
  onViewChange?: (view: string, extraParam?: string) => void;
  onUpdateLead?: (updatedLead: Lead) => void;
}) {
  const liveStaff = useLiveStaff(allStaff);
  const [searchQuery, setSearchQuery] = useState('');
  const [invoiceNumberFilter, setInvoiceNumberFilter] = useState('');
  const [invoiceDateFilter, setInvoiceDateFilter] = useState('');
  const [projectFilter, setProjectFilter] = useState('All');
  const [branchFilter, setBranchFilter] = useState('All');
  const [employeeFilter, setEmployeeFilter] = useState('All');
  const [brokerageFilter, setBrokerageFilter] = useState<'All' | 'Yes' | 'No'>('All');
  const [dateFilterOption, setDateFilterOption] = useState<string>('All');
  const [customStartDate, setCustomStartDate] = useState('');
  const [customEndDate, setCustomEndDate] = useState('');
  const [bookingStatusFilter, setBookingStatusFilter] = useState<'All' | 'Active' | 'Cancelled'>('All');
  const [selectedBookingDetails, setSelectedBookingDetails] = useState<Lead | null>(null);
  const [invoiceNumberInput, setInvoiceNumberInput] = useState('');
  const [invoiceDateInput, setInvoiceDateInput] = useState('');
  const [invoiceFormError, setInvoiceFormError] = useState<string | null>(null);
  const [brokerageToast, setBrokerageToast] = useState<string | null>(null);
  const [employeeTargetsMap, setEmployeeTargetsMap] = useState<Record<string, any>>(() => getStoredEmployeeTargets());

  React.useEffect(() => {
    return subscribeToEmployeeTargets((updatedMap) => {
      setEmployeeTargetsMap(updatedMap);
    });
  }, []);

  // Include both active and cancelled bookings for complete financial & audit tracking
  const bookedUnits = useMemo(() => {
    return (leads || []).filter(isTrackedBookingRecord);
  }, [leads]);

  const employeeFilterOptions = useMemo(() => {
    const dateAndBranchFiltered = filterAccountantBookingRecords(bookedUnits, liveStaff, {
      bookingStatus: 'All',
      branch: branchFilter,
      dateFilterOption,
      customStartDate,
      customEndDate,
      projectName: projectFilter,
    });
    return buildAccountantEmployeeOptions(dateAndBranchFiltered, liveStaff, branchFilter);
  }, [bookedUnits, liveStaff, branchFilter, dateFilterOption, customStartDate, customEndDate, projectFilter]);

  // All bookings matching active Date, Employee, Branch, Project, Brokerage & Search filters (before status tab split)
  const scopedUnitsBeforeStatusTab = useMemo(() => {
    return filterAccountantBookingRecords(bookedUnits, liveStaff, {
      bookingStatus: 'All',
      branch: branchFilter,
      employee: employeeFilter,
      brokerageReceived: brokerageFilter,
      dateFilterOption,
      customStartDate,
      customEndDate,
      query: searchQuery,
      invoiceNumber: invoiceNumberFilter,
      invoiceDate: invoiceDateFilter,
      projectName: projectFilter
    });
  }, [bookedUnits, liveStaff, branchFilter, employeeFilter, brokerageFilter, dateFilterOption, customStartDate, customEndDate, searchQuery, invoiceNumberFilter, invoiceDateFilter, projectFilter]);

  const activeBookedUnits = useMemo(
    () => scopedUnitsBeforeStatusTab.filter(u => !isCancelledBookingRecord(u)),
    [scopedUnitsBeforeStatusTab]
  );

  const cancelledBookedUnits = useMemo(
    () => scopedUnitsBeforeStatusTab.filter(isCancelledBookingRecord),
    [scopedUnitsBeforeStatusTab]
  );

  const filteredBookedUnits = useMemo(() => {
    if (bookingStatusFilter === 'Active') return activeBookedUnits;
    if (bookingStatusFilter === 'Cancelled') return cancelledBookedUnits;
    return scopedUnitsBeforeStatusTab;
  }, [scopedUnitsBeforeStatusTab, activeBookedUnits, cancelledBookedUnits, bookingStatusFilter]);

  // Financial Statistics Computation dynamically updated by selected Employee, Date, Branch & Ledger filters
  // Uses actual booking data only and excludes cancelled bookings from successful totals while tracking them separately.
  const stats = useMemo(() => {
    return computeAccountantDashboardStats(filteredBookedUnits);
  }, [filteredBookedUnits]);

  // Dynamic Branch Sales & Collection Performance using live branch targets & actual active collections (no cancelled bookings)
  const branchPerformance = useMemo(() => {
    const liveBranchTargets = getStoredBranchTargets();
    const branches = [
      { branch: 'Palghar HO', target: liveBranchTargets['Palghar']?.salesTarget ?? DEFAULT_BRANCH_TARGETS['Palghar']?.salesTarget ?? 50000000, key: 'palghar' },
      { branch: 'Boisar', target: liveBranchTargets['Boisar']?.salesTarget ?? DEFAULT_BRANCH_TARGETS['Boisar']?.salesTarget ?? 45000000, key: 'boisar' },
      { branch: 'Virar', target: liveBranchTargets['Virar']?.salesTarget ?? DEFAULT_BRANCH_TARGETS['Virar']?.salesTarget ?? 50000000, key: 'virar' },
      { branch: 'Saphale', target: liveBranchTargets['Saphale']?.salesTarget ?? DEFAULT_BRANCH_TARGETS['Saphale']?.salesTarget ?? 45000000, key: 'saphale' },
    ];

    const displayedActive = filteredBookedUnits.filter(
      u => !isCancelledBookingRecord(u) && String(u.bookingApprovalStatus || '').toLowerCase().trim() !== 'rejected'
    );

    return branches.map(b => {
      let bAgreement = 0;
      let bCollected = 0;

      displayedActive.forEach(unit => {
        const proj = (unit.projectInterested || unit.city || unit.branch || resolveAccountantBookingBranch(unit, liveStaff) || '').toLowerCase();
        if (proj.includes(b.key)) {
          const val = resolveOfficialAgreementValue(unit);
          const rawCollected =
            (unit as any).bookingAmountReceived ??
            (unit as any).amountReceived ??
            unit.bookingTokenAmount ??
            (unit as any).tokenAmount ??
            0;
          const collected =
            rawCollected !== undefined && rawCollected !== null && rawCollected !== ''
              ? Math.max(0, parseRupees(rawCollected) || 0)
              : 0;
          bAgreement += val;
          bCollected += collected;
        }
      });

      const pct = b.target > 0 ? Math.round((bAgreement / b.target) * 100) : 0;
      return {
        branch: b.branch,
        targetStr: `₹${(b.target / 10000000).toFixed(2)} Cr`,
        collectedStr: formatINRCompact(bCollected),
        achievedStr: formatINRCompact(bAgreement),
        pct
      };
    });
  }, [filteredBookedUnits, liveStaff]);

  const projectFilterOptions = useMemo(() => {
    const names = new Set<string>(getStoredMasterProjects());
    bookedUnits.forEach(u => {
      const proj = getInvoiceProjectName(u);
      if (proj) names.add(proj);
    });
    return Array.from(names).sort((a, b) => a.localeCompare(b));
  }, [bookedUnits]);

  const reportSummary = useMemo(() => {
    return computeAccountantBookingReportSummary(filteredBookedUnits, liveStaff);
  }, [filteredBookedUnits, liveStaff]);

  const selectedEmployeeOverview = useMemo(() => {
    if (!employeeFilter || employeeFilter === 'All') return null;
    const empLower = employeeFilter.trim().toLowerCase();
    const matchedStaff = liveStaff.find(
      s => s.id.toLowerCase() === empLower || s.name.trim().toLowerCase() === empLower
    );
    const syntheticStaff: Staff = matchedStaff || {
      id: employeeFilter,
      name: employeeFilter,
      email: '',
      phone: '',
      role: 'Sales Executive',
      designation: 'Sales Executive',
      department: 'Sales',
      location: 'Palghar',
      status: 'Active',
      avatar: '',
      joiningDate: '',
    };
    const resolvedTarget = resolveEmployeeTarget(syntheticStaff, employeeTargetsMap);
    // Scope selected employee's completed bookings & figures by the active Date, Branch, Project, Invoice, and Brokerage filters
    const dateScopedEmployeePool = filterAccountantBookingRecords(bookedUnits, liveStaff, {
      bookingStatus: 'All',
      branch: branchFilter,
      employee: employeeFilter,
      brokerageReceived: brokerageFilter,
      dateFilterOption,
      customStartDate,
      customEndDate,
      query: searchQuery,
      invoiceNumber: invoiceNumberFilter,
      invoiceDate: invoiceDateFilter,
      projectName: projectFilter
    });
    return computeSelectedEmployeeAccountantOverview({
      bookings: dateScopedEmployeePool,
      employeeSelection: employeeFilter,
      staffList: liveStaff,
      targetConfig: resolvedTarget,
    });
  }, [employeeFilter, bookedUnits, liveStaff, employeeTargetsMap, branchFilter, brokerageFilter, dateFilterOption, customStartDate, customEndDate, searchQuery, invoiceNumberFilter, invoiceDateFilter, projectFilter]);

  const handleExportAccountantBookingReportCSV = () => {
    const headers = [
      'Booking ID',
      'Customer Name',
      'Project Name',
      'Unit No',
      'Closing Employee',
      'Branch',
      'Agreement Value',
      'Token Paid',
      'Booking Status',
      'Booking Submitted Date',
      'Booking Approved Date',
      'Brokerage Received (Yes/No)',
      'Invoice Number',
      'Invoice Date'
    ];
    const rows = filteredBookedUnits.map(u => {
      const isCancelled = isCancelledBookingRecord(u);
      const val = resolveOfficialAgreementValue(u);
      const subAt = resolveBookingSubmittedAt(u);
      const appAt = resolveBookingApprovedAt(u);
      return [
        formatLeadId(u),
        u.bookingCustomerName || u.name,
        getInvoiceProjectName(u) || 'Growmore Project',
        u.bookingUnitNo || u.unitNumber || '—',
        resolveBookingEmployeeName(u, liveStaff),
        resolveAccountantBookingBranch(u, liveStaff),
        val > 0 ? formatINR(val) : '—',
        formatBookingTokenDisplay(u),
        isCancelled ? 'Cancelled' : (u.bookingApprovalStatus || u.status || 'Booked'),
        subAt ? formatDate(subAt) : (u.createdDate || '—'),
        appAt ? formatDate(appAt) : (isCancelled ? 'Cancelled' : 'Pending Approval'),
        getBrokerageReceivedYesNo(u),
        u.invoiceNumber || 'Not Issued',
        u.invoiceDate ? formatDateOnly(u.invoiceDate) : '—'
      ];
    });
    const activeFiltersLabel = [
      employeeFilter !== 'All' ? `Employee: ${employeeFilter}` : '',
      branchFilter !== 'All' ? `Branch: ${branchFilter}` : '',
      projectFilter !== 'All' ? `Project: ${projectFilter}` : '',
      bookingStatusFilter !== 'All' ? `Status: ${bookingStatusFilter}` : '',
      brokerageFilter !== 'All' ? `Brokerage: ${brokerageFilter}` : ''
    ].filter(Boolean).join(' | ');
    exportDataToCSV(
      'accountant_booking_report',
      headers,
      rows,
      activeFiltersLabel || 'All Accountant Bookings'
    );
  };

  const hasInvoiceOrLedgerFilters = Boolean(
    searchQuery.trim() ||
    invoiceNumberFilter.trim() ||
    invoiceDateFilter.trim() ||
    projectFilter !== 'All' ||
    branchFilter !== 'All' ||
    employeeFilter !== 'All' ||
    brokerageFilter !== 'All' ||
    dateFilterOption !== 'All' ||
    bookingStatusFilter !== 'All'
  );

  const openBookingModal = (unit: Lead) => {
    setSelectedBookingDetails(unit);
    setInvoiceNumberInput(unit.invoiceNumber || '');
    setInvoiceDateInput(unit.invoiceDate || '');
    setInvoiceFormError(null);
  };

  const handleSaveInvoiceRecord = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedBookingDetails || !onUpdateLead) return;
    if (isAccountantUser(currentUser)) {
      setInvoiceFormError('Accountants can only edit Brokerage Received (Yes/No) status. Other fields are read-only.');
      return;
    }
    const res = applyBookingInvoiceUpdate(
      selectedBookingDetails,
      invoiceNumberInput,
      invoiceDateInput,
      leads,
      currentUser
    );
    if (res.error || !res.lead) {
      setInvoiceFormError(res.error || 'Unable to save invoice record.');
      return;
    }
    onUpdateLead(res.lead);
    setSelectedBookingDetails(res.lead);
    setInvoiceNumberInput(res.lead.invoiceNumber || '');
    setInvoiceDateInput(res.lead.invoiceDate || '');
    setInvoiceFormError(null);
    setBrokerageToast(
      `Invoice #${res.lead.invoiceNumber} (${res.lead.invoiceDate}) saved for ${res.lead.bookingCustomerName || res.lead.name} — ${getInvoiceProjectName(res.lead) || 'Project'}.`
    );
    setTimeout(() => setBrokerageToast(null), 4000);
  };

  const handleToggleBrokerageReceived = (unit: Lead, nextVal: 'Yes' | 'No') => {
    if (!canEditBrokerageReceivedStatus(currentUser)) return;
    if (isCancelledBookingRecord(unit)) return;
    if (!onUpdateLead) return;
    const updated = applyBrokerageReceivedUpdate(unit, nextVal, currentUser);
    if (updated === unit) return;
    onUpdateLead(updated);
    if (selectedBookingDetails?.id === unit.id) {
      setSelectedBookingDetails(updated);
    }
    setBrokerageToast(`Brokerage Received for ${unit.bookingCustomerName || unit.name} updated to ${nextVal}.`);
    setTimeout(() => setBrokerageToast(null), 3500);
  };

  const formatRupees = (amt: number) => {
    return formatINRCompact(amt);
  };

  const isAccountant = isAccountantUser(currentUser);
  const canEditBrokerageStatus = canEditBrokerageReceivedStatus(currentUser);

  return (
    <div className="space-y-6 animate-in fade-in duration-200 font-sans pb-10">
      {/* Top Header */}
      <PageHeader
        title="Accounts & Financial Money Dashboard"
        subtitle="Real-time Growmore CRM cash flow, payment collections, customer money ledgers, demand letters, and unit revenue analytics"
        breadcrumbs={[{ label: 'Dashboard' }, { label: 'Accounts & Finance' }]}
        badge={{ text: 'Accounts Mode', variant: 'emerald' }}
        icon={<DollarSign className="w-5 h-5 text-emerald-500" />}
      />

      {/* User Context Banner */}
      <div className="bg-gradient-to-r from-slate-900 via-slate-900 to-emerald-950 p-4 rounded-2xl border border-emerald-500/30 text-white flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 shadow-lg">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-emerald-500/20 border border-emerald-500/40 flex items-center justify-center shrink-0">
            <Shield className="w-5 h-5 text-emerald-400" />
          </div>
          <div>
            <h3 className="text-sm font-black tracking-tight text-white flex items-center gap-2">
              <span>Accounts & Finance Portal</span>
              <span className="text-[10px] bg-emerald-500/20 text-emerald-300 px-2 py-0.5 rounded-full border border-emerald-500/30 font-mono">
                Role: {currentUser?.role || 'Accountant'}
              </span>
            </h3>
            <p className="text-xs text-slate-300 mt-0.5">
              Logged in as <strong className="text-emerald-400">{currentUser?.name || 'Nandani Jha'}</strong>. Real-time money and financial records generated from live staff work.
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            onClick={() => onViewChange?.('bookings')}
            className="px-3.5 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-600 text-slate-950 font-black text-xs uppercase tracking-wider transition-all flex items-center gap-1.5 cursor-pointer shadow-md"
          >
            <DollarSign className="w-3.5 h-3.5" />
            <span>Manage All Bookings</span>
          </button>
        </div>
      </div>

      {brokerageToast && (
        <div className="bg-emerald-50 border border-emerald-200 text-emerald-800 px-4 py-2.5 rounded-xl text-xs font-bold flex items-center justify-between gap-2 shadow-xs">
          <span className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
            {brokerageToast}
          </span>
          <button type="button" onClick={() => setBrokerageToast(null)} className="text-emerald-600 hover:text-emerald-900 cursor-pointer">
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* 6 Executive Financial KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6 gap-3.5">
        <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-2xs space-y-1.5 hover:border-emerald-500 transition-all">
          <span className="text-[10px] font-black text-slate-400 uppercase tracking-wider block truncate">Active Agreement Value</span>
          <p className="text-xl font-black text-slate-800 font-mono truncate">{formatRupees(stats.totalAgreementValue)}</p>
          <span className="text-[10px] text-emerald-600 font-bold block truncate">
            Rev: {formatRupees(stats.totalCommissionRevenue)} (Excl. Canc.)
          </span>
        </div>

        <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-2xs space-y-1.5 hover:border-emerald-500 transition-all">
          <span className="text-[10px] font-black text-slate-400 uppercase tracking-wider block truncate">Collections Received</span>
          <p className="text-xl font-black text-emerald-600 font-mono truncate">{formatRupees(stats.totalCollected)}</p>
          <span className="text-[10px] text-slate-400 font-bold block">Actual Token &amp; Received</span>
        </div>

        <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-2xs space-y-1.5 hover:border-amber-500 transition-all">
          <span className="text-[10px] font-black text-slate-400 uppercase tracking-wider block truncate">Outstanding Balance</span>
          <p className="text-xl font-black text-amber-600 font-mono truncate">{formatRupees(stats.pendingBalance)}</p>
          <span className="text-[10px] text-amber-600 font-bold block">Pending Milestone Dues</span>
        </div>

        <div
          onClick={() => setBookingStatusFilter('Active')}
          className="bg-white p-4 rounded-2xl border border-slate-200 shadow-2xs space-y-1.5 hover:border-[#00AFD1] transition-all cursor-pointer"
        >
          <span className="text-[10px] font-black text-slate-400 uppercase tracking-wider block truncate">Active Booked Units</span>
          <p className="text-xl font-black text-[#00AFD1] font-mono truncate">{stats.bookedUnitsCount} Units</p>
          <span className="text-[10px] text-slate-400 font-bold block">Click to view active</span>
        </div>

        <div
          onClick={() => setBookingStatusFilter('Cancelled')}
          className="bg-rose-50/50 p-4 rounded-2xl border border-rose-200 shadow-2xs space-y-1.5 hover:border-rose-500 transition-all cursor-pointer"
        >
          <span className="text-[10px] font-black text-rose-700 uppercase tracking-wider block truncate">Cancelled Bookings</span>
          <p className="text-xl font-black text-rose-600 font-mono truncate">{stats.cancelledUnitsCount} Cancelled</p>
          <span className="text-[10px] text-rose-700 font-bold block">View-Only Tracking →</span>
        </div>

        <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-2xs space-y-1.5 hover:border-amber-500 transition-all">
          <span className="text-[10px] font-black text-slate-400 uppercase tracking-wider block truncate">Pending Verification</span>
          <p className="text-xl font-black text-amber-600 font-mono truncate">{stats.pendingApprovalsCount} Bookings</p>
          <span className="text-[10px] text-amber-700 font-bold block">Admin Approval Queue</span>
        </div>
      </div>

      {/* Financial Action Quick Shortcuts */}
      <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-2xs space-y-4">
        <h3 className="text-xs font-black text-slate-800 uppercase tracking-wider flex items-center gap-2">
          <Zap className="w-4 h-4 text-emerald-500" />
          Financial & Accounts Quick Navigation
        </h3>

        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5">
          <button
            onClick={() => onViewChange?.('bookings')}
            className="p-3 rounded-xl bg-slate-50 hover:bg-emerald-50 border border-slate-200 hover:border-emerald-300 text-left transition-all group cursor-pointer"
          >
            <Building2 className="w-4 h-4 text-slate-500 group-hover:text-emerald-600 mb-1.5" />
            <p className="text-xs font-bold text-slate-800 group-hover:text-emerald-700">All Unit Bookings</p>
            <p className="text-[10px] text-slate-400">View deals & flat list</p>
          </button>

          <button
            onClick={() => onViewChange?.('bookings/details')}
            className="p-3 rounded-xl bg-slate-50 hover:bg-emerald-50 border border-slate-200 hover:border-emerald-300 text-left transition-all group cursor-pointer"
          >
            <CheckCircle2 className="w-4 h-4 text-slate-500 group-hover:text-emerald-600 mb-1.5" />
            <p className="text-xs font-bold text-slate-800 group-hover:text-emerald-700">4-Step Booking Tracker</p>
            <p className="text-[10px] text-slate-400">Agreement & milestones</p>
          </button>

          <button
            onClick={() => onViewChange?.('bookings/customers')}
            className="p-3 rounded-xl bg-slate-50 hover:bg-emerald-50 border border-slate-200 hover:border-emerald-300 text-left transition-all group cursor-pointer"
          >
            <Users className="w-4 h-4 text-slate-500 group-hover:text-emerald-600 mb-1.5" />
            <p className="text-xs font-bold text-slate-800 group-hover:text-emerald-700">Customer Allottees</p>
            <p className="text-[10px] text-slate-400">KYC & customer registry</p>
          </button>

          <button
            onClick={() => onViewChange?.('reports/booking')}
            className="p-3 rounded-xl bg-slate-50 hover:bg-emerald-50 border border-slate-200 hover:border-emerald-300 text-left transition-all group cursor-pointer"
          >
            <BookOpen className="w-4 h-4 text-slate-500 group-hover:text-emerald-600 mb-1.5" />
            <p className="text-xs font-bold text-slate-800 group-hover:text-emerald-700">Booking Reports</p>
            <p className="text-[10px] text-slate-400">Team & project analytics</p>
          </button>

          {canAccessRevenueReports(currentUser).allowed && (
            <button
              onClick={() => onViewChange?.('reports/revenue')}
              className="p-3 rounded-xl bg-slate-50 hover:bg-emerald-50 border border-slate-200 hover:border-emerald-300 text-left transition-all group cursor-pointer"
            >
              <BarChart3 className="w-4 h-4 text-slate-500 group-hover:text-emerald-600 mb-1.5" />
              <p className="text-xs font-bold text-slate-800 group-hover:text-emerald-700">Revenue Reports</p>
              <p className="text-[10px] text-slate-400">Collection analytics</p>
            </button>
          )}

          <button
            onClick={() => onViewChange?.('branches/targets')}
            className="p-3 rounded-xl bg-slate-50 hover:bg-emerald-50 border border-slate-200 hover:border-emerald-300 text-left transition-all group cursor-pointer"
          >
            <Target className="w-4 h-4 text-slate-500 group-hover:text-emerald-600 mb-1.5" />
            <p className="text-xs font-bold text-slate-800 group-hover:text-emerald-700">Branch Money Targets</p>
            <p className="text-[10px] text-slate-400">Financial target tracking</p>
          </button>
        </div>
      </div>

      {/* Branch Financial Target Breakdown */}
      <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-2xs space-y-4">
        <h3 className="text-xs font-black text-slate-800 uppercase tracking-wider flex items-center gap-2">
          <Building2 className="w-4 h-4 text-[#00AFD1]" />
          Branch Sales & Cash Collection Progress (Live Staff Work)
        </h3>

        <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
          {branchPerformance.map(b => (
            <div key={b.branch} className="p-4 rounded-xl border border-slate-100 bg-slate-50/50 space-y-2">
              <div className="flex justify-between items-center text-xs font-bold">
                <span className="text-slate-800">{b.branch}</span>
                <span className="text-emerald-600 font-mono">{b.pct}% Achieved</span>
              </div>
              <div className="w-full bg-slate-200 rounded-full h-2 overflow-hidden">
                <div className="h-full bg-emerald-500 rounded-full" style={{ width: `${Math.min(100, Math.max(0, b.pct))}%` }} />
              </div>
              <div className="flex justify-between items-center text-[10px] text-slate-500 font-mono">
                <span>Target: {b.targetStr}</span>
                <span className="font-bold text-slate-700">Sales: {b.achievedStr} · Recd: {b.collectedStr}</span>
              </div>
            </div>
          ))}
        </div>
      </div>

      {selectedEmployeeOverview && (
        <SelectedEmployeeBookingOverviewCard
          overview={selectedEmployeeOverview}
          onClearEmployee={() => setEmployeeFilter('All')}
          onSelectBooking={(bk) => openBookingModal(bk)}
        />
      )}

      {/* Customer Money & Booking Ledger Table */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-2xs overflow-hidden">
        <div className="p-4 sm:p-5 border-b border-slate-100 flex flex-col lg:flex-row justify-between lg:items-center gap-3 bg-slate-50/50">
          <div>
            <h3 className="text-sm font-black text-slate-800 uppercase tracking-wide flex items-center gap-2">
              <CreditCard className="w-4 h-4 text-emerald-500" />
              Customer Booking & Cancelled Bookings Ledger
            </h3>
            <p className="text-xs text-slate-400">
              Track active & cancelled bookings, view details, and update Brokerage Received (Yes/No) for active deals.
            </p>
          </div>

          {/* Filter Pills, Search & Invoice Filters */}
          <div className="flex flex-wrap items-center gap-2">
            <div className="flex items-center bg-white border border-slate-200 rounded-xl p-0.5 text-[11px] font-bold">
              {([
                { id: 'All', label: `All (${scopedUnitsBeforeStatusTab.length})` },
                { id: 'Active', label: `Active (${activeBookedUnits.length})` },
                { id: 'Cancelled', label: `Cancelled (${cancelledBookedUnits.length})` },
              ] as const).map(tab => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setBookingStatusFilter(tab.id)}
                  className={`px-2.5 py-1 rounded-lg cursor-pointer transition-colors ${
                    bookingStatusFilter === tab.id
                      ? tab.id === 'Cancelled'
                        ? 'bg-rose-600 text-white'
                        : 'bg-emerald-600 text-white'
                      : 'text-slate-600 hover:bg-slate-100'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-2.5" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search customer / unit / invoice #..."
                className="pl-8 pr-3 py-1.5 text-xs border border-slate-200 rounded-xl focus:outline-none focus:border-emerald-500 bg-white w-48"
              />
            </div>

            <div className="relative">
              <FileText className="w-3.5 h-3.5 text-indigo-500 absolute left-2.5 top-2.5" />
              <input
                type="text"
                value={invoiceNumberFilter}
                onChange={(e) => setInvoiceNumberFilter(e.target.value)}
                placeholder="Invoice No..."
                aria-label="Filter by Invoice Number"
                className="pl-8 pr-3 py-1.5 text-xs border border-slate-200 rounded-xl focus:outline-none focus:border-indigo-500 bg-white w-36 font-mono font-semibold"
              />
            </div>

            <div className="relative flex items-center gap-1 bg-white border border-slate-200 rounded-xl px-2 py-1">
              <Calendar className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
              <input
                type="date"
                value={invoiceDateFilter}
                onChange={(e) => setInvoiceDateFilter(e.target.value)}
                aria-label="Filter by Invoice Date"
                title="Filter by Invoice Issue Date"
                className="text-xs font-semibold text-slate-700 bg-transparent focus:outline-none cursor-pointer"
              />
              {invoiceDateFilter && (
                <button
                  type="button"
                  onClick={() => setInvoiceDateFilter('')}
                  className="text-slate-400 hover:text-rose-600 cursor-pointer"
                  title="Clear invoice date filter"
                >
                  <X className="w-3 h-3" />
                </button>
              )}
            </div>

            <select
              value={projectFilter}
              onChange={(e) => setProjectFilter(e.target.value)}
              aria-label="Filter by Project Name"
              className="text-xs border border-slate-200 rounded-xl px-2.5 py-1.5 bg-white font-semibold text-slate-700 focus:outline-none focus:border-emerald-500 max-w-[180px]"
            >
              <option value="All">All Projects</option>
              {projectFilterOptions.map(p => (
                <option key={p} value={p}>{p}</option>
              ))}
            </select>

            <select
              value={branchFilter}
              onChange={(e) => {
                setBranchFilter(e.target.value);
                setEmployeeFilter('All');
              }}
              aria-label="Filter Accountant Bookings by Branch"
              className="text-xs border border-slate-200 rounded-xl px-2.5 py-1.5 bg-white font-semibold text-slate-700 focus:outline-none focus:border-emerald-500"
            >
              <option value="All">All Locations</option>
              <option value="Palghar">Palghar</option>
              <option value="Boisar">Boisar</option>
              <option value="Virar">Virar</option>
              <option value="Saphale">Saphale</option>
            </select>

            <select
              value={employeeFilter}
              onChange={(e) => setEmployeeFilter(e.target.value)}
              aria-label="Filter Accountant Bookings by Employee"
              className="text-xs border border-slate-200 rounded-xl px-2.5 py-1.5 bg-white font-semibold text-slate-700 focus:outline-none focus:border-emerald-500 max-w-[190px]"
            >
              <option value="All">All Employees ({employeeFilterOptions.length})</option>
              {employeeFilterOptions.map(emp => (
                <option key={emp.id} value={emp.name}>
                  {emp.name} ({emp.bookingsCount}{emp.cancelledCount ? ` · ${emp.cancelledCount} Canc` : ''})
                </option>
              ))}
            </select>

            <select
              value={brokerageFilter}
              onChange={(e) => setBrokerageFilter(e.target.value as any)}
              aria-label="Filter Accountant Bookings by Brokerage Received"
              className="text-xs border border-slate-200 rounded-xl px-2.5 py-1.5 bg-white font-semibold text-slate-700 focus:outline-none focus:border-emerald-500"
            >
              <option value="All">Brokerage: All</option>
              <option value="Yes">Brokerage Received: Yes</option>
              <option value="No">Brokerage Received: No</option>
            </select>

            <select
              value={dateFilterOption}
              onChange={(e) => setDateFilterOption(e.target.value)}
              aria-label="Filter Accountant Bookings by Date"
              className="text-xs border border-slate-200 rounded-xl px-2.5 py-1.5 bg-white font-semibold text-slate-700 focus:outline-none focus:border-emerald-500 cursor-pointer"
            >
              <option value="All">All Dates</option>
              <option value="Today">Today</option>
              <option value="Yesterday">Yesterday</option>
              <option value="Last 7 days">Last 7 Days</option>
              <option value="Last 30 days">Last 30 Days</option>
              <option value="This month">This Month</option>
              <option value="Last month">Last Month</option>
              <option value="Yearly">This Year</option>
              <option value="Custom date range">Custom Date Range</option>
            </select>

            {dateFilterOption === 'Custom date range' && (
              <div className="flex items-center gap-1.5 bg-white border border-slate-200 rounded-xl px-2 py-1">
                <input
                  type="date"
                  aria-label="Accountant Start Date"
                  value={customStartDate}
                  onChange={(e) => setCustomStartDate(e.target.value)}
                  className="text-xs font-semibold text-slate-700 bg-transparent focus:outline-none cursor-pointer"
                />
                <span className="text-[10px] text-slate-400 font-bold">to</span>
                <input
                  type="date"
                  aria-label="Accountant End Date"
                  value={customEndDate}
                  onChange={(e) => setCustomEndDate(e.target.value)}
                  className="text-xs font-semibold text-slate-700 bg-transparent focus:outline-none cursor-pointer"
                />
              </div>
            )}

            {hasInvoiceOrLedgerFilters && (
              <button
                type="button"
                onClick={() => {
                  setSearchQuery('');
                  setInvoiceNumberFilter('');
                  setInvoiceDateFilter('');
                  setProjectFilter('All');
                  setBranchFilter('All');
                  setEmployeeFilter('All');
                  setBrokerageFilter('All');
                  setDateFilterOption('All');
                  setCustomStartDate('');
                  setCustomEndDate('');
                  setBookingStatusFilter('All');
                }}
                className="px-2.5 py-1.5 rounded-xl bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 text-[11px] font-bold cursor-pointer flex items-center gap-1"
              >
                <X className="w-3 h-3" /> Clear
              </button>
            )}

            <button
              type="button"
              onClick={handleExportAccountantBookingReportCSV}
              className="px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-bold cursor-pointer flex items-center gap-1.5 shadow-2xs"
              title="Export filtered Accountant Booking Report as CSV"
            >
              <Download className="w-3.5 h-3.5" />
              Export Booking Report
            </button>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-xs text-left">
            <thead className="bg-slate-100/70 text-slate-500 uppercase tracking-wider text-[10px] font-black border-b border-slate-200">
              <tr>
                <th className="px-4 py-3">Customer / Buyer</th>
                <th className="px-4 py-3">Project &amp; Unit No</th>
                <th className="px-4 py-3">Booking Dates</th>
                <th className="px-4 py-3">Invoice No &amp; Date</th>
                <th className="px-4 py-3">Closing Staff Member</th>
                <th className="px-4 py-3 text-right">Agreement Value</th>
                <th className="px-4 py-3 text-right">Token Paid</th>
                <th className="px-4 py-3 text-center">Brokerage Received</th>
                <th className="px-4 py-3 text-center">Accounts Status</th>
                <th className="px-4 py-3 text-center">Quick Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredBookedUnits.length === 0 ? (
                <tr>
                  <td colSpan={10} className="px-4 py-10 text-center text-xs text-slate-500 font-medium">
                    {bookingStatusFilter === 'Cancelled'
                      ? 'No cancelled booking records match your current filters.'
                      : 'No booking records match your current filters.'}
                  </td>
                </tr>
              ) : (
                filteredBookedUnits.map((unit) => {
                  const val = resolveOfficialAgreementValue(unit);
                  const revVal = parseRupees(unit.brokerageAmount) || getBookingRevenue(unit);
                  const rawReceived =
                    (unit as any).bookingAmountReceived ??
                    (unit as any).amountReceived ??
                    unit.bookingTokenAmount ??
                    (unit as any).tokenAmount ??
                    0;
                  const token = Math.max(0, parseRupees(rawReceived) || 0);
                  const isCancelled = isCancelledBookingRecord(unit);
                  const isPendingApprove = unit.bookingApprovalStatus === 'Pending Approval';
                  const staffName = resolveBookingEmployeeName(unit, liveStaff);
                  const staffBranch = resolveAccountantBookingBranch(unit, liveStaff);
                  const brokerageYesNo = getBrokerageReceivedYesNo(unit);
                  const subAt = resolveBookingSubmittedAt(unit);
                  const appAt = resolveBookingApprovedAt(unit);

                  return (
                    <tr key={unit.id} className={`transition-colors ${isCancelled ? 'bg-rose-50/35 hover:bg-rose-50/60' : 'hover:bg-slate-50'}`}>
                      <td className="px-4 py-3">
                        <p className="font-bold text-slate-800">{unit.bookingCustomerName || unit.name}</p>
                        <p className="text-[10px] text-slate-400">ID: {formatLeadId(unit)} {unit.phone ? `· ${unit.phone}` : ''}</p>
                      </td>

                      <td className="px-4 py-3">
                        <p className="font-semibold text-slate-700">{unit.bookingProjectName || unit.projectInterested || 'Growmore Township'}</p>
                        <p className="text-[10px] font-bold text-[#00AFD1]">Unit {unit.bookingUnitNo || unit.unitNumber || '—'}</p>
                      </td>

                      <td className="px-4 py-3 whitespace-nowrap text-[10.5px]">
                        <div>
                          <span className="text-slate-400 font-bold uppercase text-[9px] mr-1">Sub:</span>
                          <span className="font-mono font-semibold text-slate-700">{subAt ? formatDate(subAt) : (unit.createdDate || '—')}</span>
                        </div>
                        <div>
                          <span className="text-slate-400 font-bold uppercase text-[9px] mr-1">Appr:</span>
                          <span className={`font-mono font-bold ${appAt ? 'text-emerald-700' : 'text-amber-700'}`}>
                            {appAt ? formatDate(appAt) : (isCancelled ? 'Cancelled' : 'Pending')}
                          </span>
                        </div>
                      </td>

                      <td className="px-4 py-3">
                        {unit.invoiceNumber ? (
                          <div>
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-indigo-50 text-indigo-800 border border-indigo-200 font-mono font-bold text-[10.5px]">
                              <FileText className="w-3 h-3 text-indigo-600 shrink-0" />
                              {unit.invoiceNumber}
                            </span>
                            <p className="text-[10px] text-slate-500 font-mono mt-0.5">
                              {unit.invoiceDate ? formatDateOnly(unit.invoiceDate) : 'No issue date'}
                            </p>
                          </div>
                        ) : isCancelled || isAccountant ? (
                          <span className="text-[10px] text-slate-400 font-medium">Not Issued</span>
                        ) : (
                          <button
                            type="button"
                            onClick={() => openBookingModal(unit)}
                            className="px-2 py-1 rounded-lg bg-amber-50 hover:bg-amber-100 text-amber-800 border border-amber-200 text-[10px] font-bold cursor-pointer transition-colors"
                          >
                            + Add Invoice
                          </button>
                        )}
                      </td>

                      <td className="px-4 py-3">
                        <span className="text-xs font-bold text-slate-700 flex items-center gap-1.5">
                          <span className={`w-2 h-2 rounded-full ${isCancelled ? 'bg-rose-500' : 'bg-emerald-500'}`} />
                          {staffName}
                        </span>
                        <span className="text-[10px] text-slate-400 font-semibold block pl-3.5">{staffBranch}</span>
                      </td>

                      <td className="px-4 py-3 text-right font-mono font-bold text-slate-800">
                        <div>{val > 0 ? formatINR(val) : '—'}</div>
                        <div className="text-[10px] text-indigo-700 font-bold">
                          Rev/Brok: {revVal > 0 ? formatINR(revVal) : '—'}
                        </div>
                      </td>

                      <td className="px-4 py-3 text-right font-mono font-bold text-emerald-600">
                        {formatBookingTokenDisplay(unit)}
                      </td>

                      <td className="px-4 py-3 text-center">
                        {isCancelled || !canEditBrokerageStatus ? (
                          <span
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-100 text-slate-500 border border-slate-200 font-bold text-[10px]"
                            title={isCancelled ? 'Cancelled bookings are view-only' : 'Brokerage Received (Yes/No) can only be edited by Accountant role'}
                          >
                            {brokerageYesNo} · {isCancelled ? 'View Only' : 'Accountant Only'}
                          </span>
                        ) : (
                          <div className="inline-flex items-center rounded-lg border border-slate-200 bg-slate-50 p-0.5">
                            {(['Yes', 'No'] as const).map(opt => (
                              <button
                                key={opt}
                                type="button"
                                disabled={!onUpdateLead}
                                onClick={() => handleToggleBrokerageReceived(unit, opt)}
                                className={`px-2 py-0.5 rounded-md text-[10px] font-black transition-colors cursor-pointer ${
                                  brokerageYesNo === opt
                                    ? opt === 'Yes'
                                      ? 'bg-emerald-600 text-white shadow-2xs'
                                      : 'bg-slate-700 text-white shadow-2xs'
                                    : 'text-slate-500 hover:text-slate-800'
                                }`}
                              >
                                {opt}
                              </button>
                            ))}
                          </div>
                        )}
                      </td>

                      <td className="px-4 py-3 text-center">
                        {isCancelled ? (
                          <div className="inline-flex flex-col items-center">
                            <span className="px-2 py-0.5 rounded-full bg-rose-100 text-rose-800 border border-rose-200 font-black text-[10px]">
                              🚫 Cancelled
                            </span>
                            {unit.cancellationReason && (
                              <span className="text-[9.5px] text-rose-700 truncate max-w-[140px] mt-0.5" title={unit.cancellationReason}>
                                {unit.cancellationReason}
                              </span>
                            )}
                          </div>
                        ) : (
                          <Badge variant={isPendingApprove ? 'amber' : 'emerald'}>
                            {isPendingApprove ? 'Pending Verification' : 'Verified & Approved'}
                          </Badge>
                        )}
                      </td>

                      <td className="px-4 py-3 text-center">
                        <div className="flex items-center justify-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => openBookingModal(unit)}
                            className={`px-2.5 py-1 rounded-lg font-bold text-[10px] border transition-colors cursor-pointer ${
                              isCancelled
                                ? 'bg-rose-50 hover:bg-rose-100 text-rose-700 border-rose-200'
                                : 'bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border-emerald-200'
                            }`}
                          >
                            {isCancelled ? 'View Cancelled Details' : 'Invoice & Details'}
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Accountant Department Employee Booking Report Summary */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-2xs overflow-hidden">
        <div className="p-4 sm:p-5 border-b border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-slate-50/50">
          <div>
            <h3 className="text-sm font-black text-slate-800 uppercase tracking-wide flex items-center gap-2">
              <BookOpen className="w-4 h-4 text-emerald-600" />
              Accountant Employee Booking &amp; Brokerage Report ({reportSummary.activeCount} Active Bookings)
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Live staff-wise booking breakdown matching current filters · Click an employee row to filter bookings.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2 text-[11px] font-bold">
            <span className="px-2.5 py-1 rounded-xl bg-emerald-50 text-emerald-800 border border-emerald-200">
              Active: {reportSummary.activeCount}
            </span>
            <span className="px-2.5 py-1 rounded-xl bg-rose-50 text-rose-800 border border-rose-200">
              Cancelled: {reportSummary.cancelledCount}
            </span>
            <span className="px-2.5 py-1 rounded-xl bg-teal-50 text-teal-800 border border-teal-200">
              Brok. Yes: {reportSummary.brokerageYesCount} · No: {reportSummary.brokerageNoCount}
            </span>
            <span className="px-2.5 py-1 rounded-xl bg-slate-100 text-slate-800 border border-slate-200 font-mono">
              Agreement: {formatINR(reportSummary.totalAgreementValue)}
            </span>
            <span className="px-2.5 py-1 rounded-xl bg-emerald-50 text-emerald-800 border border-emerald-200 font-mono">
              Token Paid: {formatINR(reportSummary.totalTokenPaid)}
            </span>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-xs text-left">
            <thead className="bg-slate-100/70 text-slate-500 uppercase tracking-wider text-[10px] font-black border-b border-slate-200">
              <tr>
                <th className="px-4 py-3">Closing Employee</th>
                <th className="px-4 py-3">Branch</th>
                <th className="px-4 py-3 text-center">Active Bookings</th>
                <th className="px-4 py-3 text-center">Cancelled</th>
                <th className="px-4 py-3 text-center">Brokerage Yes / No</th>
                <th className="px-4 py-3 text-right">Active Agreement Value</th>
                <th className="px-4 py-3 text-right">Token Paid</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {reportSummary.employeeBreakdown.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-4 py-8 text-center text-xs text-slate-400 font-medium">
                    No employee booking report rows match your current filters.
                  </td>
                </tr>
              ) : (
                reportSummary.employeeBreakdown.map(row => {
                  const isSelected = employeeFilter !== 'All' && employeeFilter.toLowerCase() === row.staffName.toLowerCase();
                  return (
                    <tr
                      key={row.staffKey}
                      onClick={() => setEmployeeFilter(prev => prev.toLowerCase() === row.staffName.toLowerCase() ? 'All' : row.staffName)}
                      className={`cursor-pointer transition-colors ${isSelected ? 'bg-emerald-50/70' : 'hover:bg-slate-50'}`}
                      title="Click to filter Accountant Ledger by this employee"
                    >
                      <td className="px-4 py-3 font-bold text-slate-800">
                        {row.staffName}
                        {isSelected && (
                          <span className="ml-2 px-1.5 py-0.5 rounded bg-emerald-600 text-white text-[9px] uppercase">Filtered</span>
                        )}
                      </td>
                      <td className="px-4 py-3 text-slate-600 font-semibold">{row.branch}</td>
                      <td className="px-4 py-3 text-center font-mono font-bold text-emerald-700">{row.activeBookings}</td>
                      <td className="px-4 py-3 text-center font-mono font-bold text-rose-600">{row.cancelledBookings}</td>
                      <td className="px-4 py-3 text-center font-mono text-[11px]">
                        <span className="font-bold text-emerald-700">{row.brokerageYesCount} Yes</span>
                        {' / '}
                        <span className="font-semibold text-amber-700">{row.brokerageNoCount} No</span>
                      </td>
                      <td className="px-4 py-3 text-right font-mono font-bold text-slate-900">
                        {formatINR(row.agreementValue)}
                      </td>
                      <td className="px-4 py-3 text-right font-mono font-bold text-emerald-700">
                        {formatINR(row.tokenPaid)}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Booking & Cancelled Booking Details Modal */}
      {selectedBookingDetails && (() => {
        const bk = selectedBookingDetails;
        const isCancelled = isCancelledBookingRecord(bk);
        const agreementNum = resolveOfficialAgreementValue(bk);
        const brokerageYesNo = getBrokerageReceivedYesNo(bk);

        return (
          <div
            className="fixed inset-0 z-[9999] bg-slate-950/70 backdrop-blur-xs flex items-center justify-center p-4 animate-in fade-in duration-150"
            onClick={() => setSelectedBookingDetails(null)}
          >
            <div
              className="bg-white rounded-3xl border border-slate-200 shadow-2xl max-w-2xl w-full overflow-hidden flex flex-col max-h-[90vh]"
              onClick={(e) => e.stopPropagation()}
            >
              <div className={`p-5 text-white flex items-center justify-between ${isCancelled ? 'bg-gradient-to-r from-rose-900 via-slate-900 to-rose-950' : 'bg-gradient-to-r from-slate-900 via-emerald-950 to-slate-900'}`}>
                <div>
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="text-[10px] font-mono font-bold px-2 py-0.5 rounded bg-white/15">
                      {formatLeadId(bk)}
                    </span>
                    <span className={`px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase ${
                      isCancelled ? 'bg-rose-500/30 text-rose-200 border border-rose-400/40' : 'bg-emerald-500/30 text-emerald-200 border border-emerald-400/40'
                    }`}>
                      {isCancelled ? '🚫 Cancelled Booking — View Only' : 'Active Booking Record'}
                    </span>
                  </div>
                  <h3 className="text-base font-black mt-1">{bk.bookingCustomerName || bk.name}</h3>
                  <p className="text-xs text-slate-300">
                    {bk.bookingProjectName || bk.projectInterested || 'Growmore Project'} · Unit {bk.bookingUnitNo || bk.unitNumber || '—'}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setSelectedBookingDetails(null)}
                  className="p-1.5 rounded-xl bg-white/10 hover:bg-white/20 text-white cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="p-5 space-y-4 overflow-y-auto text-xs">
                {isCancelled && (
                  <div className="p-3.5 rounded-2xl bg-rose-50 border border-rose-200 text-rose-900 space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-black text-rose-800 uppercase text-[11px]">Cancellation Details (View-Only)</span>
                      {bk.refundStatus && (
                        <span className="px-2 py-0.5 rounded-md bg-white border border-rose-200 text-rose-800 font-bold text-[10px]">
                          Refund: {bk.refundStatus}
                        </span>
                      )}
                    </div>
                    <p><strong>Reason:</strong> {bk.cancellationReason || 'Cancelled Booking'}</p>
                    {bk.cancellationNotes && <p><strong>Notes:</strong> {bk.cancellationNotes}</p>}
                    <p className="text-[11px] text-rose-700">
                      {bk.cancelledBy ? `Cancelled By: ${bk.cancelledBy}` : ''}{bk.cancelledAt ? ` · Cancelled At: ${formatDate(bk.cancelledAt)}` : ''}
                    </p>
                  </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="bg-slate-50 border border-slate-200 rounded-2xl p-3.5 space-y-1">
                    <span className="text-[10px] font-black uppercase text-slate-400">Customer & Sales Attribution</span>
                    <p className="font-bold text-slate-900">{bk.bookingCustomerName || bk.name}</p>
                    <p className="font-mono text-slate-600">{bk.bookingCustomerPhone || bk.phone || '—'}</p>
                    {bk.email && <p className="text-slate-500 truncate">{bk.email}</p>}
                    <p className="text-slate-600 pt-1">Closing Executive: <strong>{bk.assignedTo || '—'}</strong></p>
                  </div>

                  <div className="bg-slate-50 border border-slate-200 rounded-2xl p-3.5 space-y-1">
                    <span className="text-[10px] font-black uppercase text-slate-400">Financial & Agreement Summary</span>
                    <p className="font-black text-emerald-700 font-mono text-sm">
                      Agreement: {agreementNum > 0 ? formatINR(agreementNum) : (bk.bookingValue || '—')}
                    </p>
                    <p className="font-black text-indigo-700 font-mono text-xs">
                      Revenue / Brokerage: {(() => {
                        const r = parseRupees(bk.brokerageAmount) || getBookingRevenue(bk);
                        return r > 0 ? formatINR(r) : '—';
                      })()}{bk.brokeragePercent ? ` (${bk.brokeragePercent}%)` : ''}
                    </p>
                    <p className="text-slate-700">
                      Brokerage Status: <strong>{bk.brokerageStatus || 'Pending'}</strong> · Received: <strong>{brokerageYesNo}</strong>{bk.brokerageReceivedAmount ? ` (${formatINR(bk.brokerageReceivedAmount)})` : ''}
                    </p>
                    <p className="text-slate-700">Token Paid: <strong>{formatBookingTokenDisplay(bk)}</strong></p>
                    <p className="text-slate-700">Loan: <strong>{bk.loanStatus || 'Self Funded'}</strong>{bk.bankName ? ` (${bk.bankName})` : ''}</p>
                    <p className="text-slate-700">Agreement Status: <strong>{bk.agreementStatus || 'Pending'}</strong>{bk.agreementNumber ? ` (#${bk.agreementNumber})` : ''}</p>
                  </div>
                </div>

                {/* Invoice Record Card (Linked to Booking & Project) */}
                <div className="bg-indigo-50/50 border border-indigo-200 rounded-2xl p-4 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <span className="text-[10px] font-black uppercase text-indigo-800 tracking-wider flex items-center gap-1.5">
                        <FileText className="w-3.5 h-3.5 text-indigo-600" />
                        Invoice Record (Linked to Booking &amp; Project)
                      </span>
                      <p className="text-[11px] text-slate-600 mt-0.5">
                        Booking: <strong className="font-mono">{formatLeadId(bk)}</strong> ({bk.bookingCustomerName || bk.name}) · Project: <strong>{getInvoiceProjectName(bk) || 'Growmore Project'}</strong>
                      </p>
                    </div>
                    {bk.invoiceNumber && (
                      <span className="px-2.5 py-1 rounded-lg bg-white border border-indigo-200 text-indigo-800 font-mono font-black text-[11px]">
                        #{bk.invoiceNumber}
                      </span>
                    )}
                  </div>

                  {isCancelled || isAccountant ? (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 bg-white/80 rounded-xl p-3 border border-indigo-100">
                      <div>
                        <span className="text-[10px] font-bold uppercase text-slate-400 block">Invoice Number (View-Only)</span>
                        <span className="font-mono font-bold text-slate-800">{bk.invoiceNumber || 'Not Issued'}</span>
                      </div>
                      <div>
                        <span className="text-[10px] font-bold uppercase text-slate-400 block">Invoice Date (View-Only)</span>
                        <span className="font-mono font-bold text-slate-800">{bk.invoiceDate ? formatDateOnly(bk.invoiceDate) : '—'}</span>
                      </div>
                    </div>
                  ) : (
                    <form onSubmit={handleSaveInvoiceRecord} className="space-y-2.5">
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <div>
                          <label className="block text-[10px] font-black uppercase text-slate-600 mb-1">
                            Unique Invoice Number *
                          </label>
                          <input
                            type="text"
                            required
                            placeholder="e.g. INV/2026/001"
                            value={invoiceNumberInput}
                            onChange={(e) => {
                              setInvoiceNumberInput(e.target.value);
                              setInvoiceFormError(null);
                            }}
                            className="w-full bg-white border border-indigo-200 rounded-xl px-3 py-2 text-xs font-mono font-bold text-slate-900 focus:outline-none focus:border-indigo-500"
                          />
                        </div>
                        <div>
                          <label className="block text-[10px] font-black uppercase text-slate-600 mb-1">
                            Invoice Issue Date *
                          </label>
                          <input
                            type="date"
                            required
                            value={invoiceDateInput}
                            onChange={(e) => {
                              setInvoiceDateInput(e.target.value);
                              setInvoiceFormError(null);
                            }}
                            className="w-full bg-white border border-indigo-200 rounded-xl px-3 py-2 text-xs font-bold text-slate-900 focus:outline-none focus:border-indigo-500 cursor-pointer"
                          />
                        </div>
                      </div>

                      {invoiceFormError && (
                        <div className="px-3 py-2 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-[11px] font-bold">
                          {invoiceFormError}
                        </div>
                      )}

                      <div className="flex items-center justify-between gap-2 pt-1">
                        <span className="text-[10px] text-slate-500 font-medium">
                          Saved permanently with booking {formatLeadId(bk)} and {getInvoiceProjectName(bk) || 'project'}.
                        </span>
                        <button
                          type="submit"
                          disabled={!onUpdateLead}
                          className="px-3.5 py-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white text-xs font-black cursor-pointer transition-colors shrink-0"
                        >
                          Save Invoice Record
                        </button>
                      </div>
                    </form>
                  )}
                </div>

                {/* Brokerage Received Status Section */}
                <div className="bg-slate-50 border border-slate-200 rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div>
                    <span className="text-[10px] font-black uppercase text-slate-500 block">
                      Brokerage Received Status
                    </span>
                    <p className="text-xs font-bold text-slate-800 mt-0.5">
                      Current Status: <span className={brokerageYesNo === 'Yes' ? 'text-emerald-700' : 'text-slate-700'}>{brokerageYesNo}</span>
                      {bk.brokerageStatus ? ` (${bk.brokerageStatus})` : ''}
                      {bk.brokerageReceivedAmount ? ` · ₹${bk.brokerageReceivedAmount}` : ''}
                    </p>
                    {isCancelled && (
                      <p className="text-[10px] text-rose-600 font-semibold mt-0.5">
                        Editing is disabled because cancelled booking details are strictly view-only.
                      </p>
                    )}
                    {!isCancelled && isAccountant && (
                      <p className="text-[10px] text-slate-500 mt-0.5">
                        Accountant permissions: Only Brokerage Received (Yes/No) can be edited here. All other booking details, brokerage amount, revenue, and invoices remain view-only.
                      </p>
                    )}
                    {!isCancelled && !canEditBrokerageStatus && (
                      <p className="text-[10px] text-amber-700 font-semibold mt-0.5">
                        Brokerage Received (Yes/No) editing is restricted to the Accountant role only.
                      </p>
                    )}
                  </div>

                  {!isCancelled && canEditBrokerageStatus && (
                    <div className="flex items-center gap-1.5 shrink-0">
                      {(['Yes', 'No'] as const).map(opt => (
                        <button
                          key={opt}
                          type="button"
                          disabled={!onUpdateLead}
                          onClick={() => handleToggleBrokerageReceived(bk, opt)}
                          className={`px-3.5 py-1.5 rounded-xl text-xs font-black border transition-colors cursor-pointer ${
                            brokerageYesNo === opt
                              ? opt === 'Yes'
                                ? 'bg-emerald-600 border-emerald-600 text-white'
                                : 'bg-slate-800 border-slate-800 text-white'
                              : 'bg-white border-slate-300 text-slate-700 hover:bg-slate-100'
                          }`}
                        >
                          Brokerage Received: {opt}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              </div>

              <div className="p-4 border-t border-slate-100 bg-slate-50 flex justify-end">
                <button
                  type="button"
                  onClick={() => setSelectedBookingDetails(null)}
                  className="px-4 py-2 rounded-xl bg-slate-900 text-white text-xs font-bold cursor-pointer hover:bg-slate-800"
                >
                  Close
                </button>
              </div>
            </div>
          </div>
        );
      })()}
    </div>
  );
}

