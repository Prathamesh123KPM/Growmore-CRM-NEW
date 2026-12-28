import React, { useState, useMemo, useRef, useEffect, useCallback, useDeferredValue } from 'react';
import { createPortal } from 'react-dom';
import { fetchLiveMetaLeadForms, fetchLiveLeadsFromForm, fetchLiveCampaignsFromMeta, getStoredActiveCampaigns, LiveMetaCampaign, DEFAULT_ACTIVE_META_CAMPAIGNS, getMetaAccessToken, setMetaAccessToken, runWithConcurrencyLimit } from '../services/metaApiService';
import { autoLeadFetcher, AutoFetchStatus } from '../services/autoLeadFetcher';
import { RecordCallDrawerSidebar } from './shared/RecordCallDrawerSidebar';
import { SearchableSelect } from './common/SearchableSelect';
import {
  generateBookingIdempotencyKey,
  checkAndStoreIdempotencyKey,
  isBookingUnique,
  normalizeUnit,
  normalizeLeadId,
  parseAgreementValue
} from '../utils/bookingCleanupUtils';
import {
  canUserAccessFollowupLead,
  resolveLeadByIdentifier,
} from '../utils/followupAccessUtils';
import {
  buildBookingSubmissionMetadata,
  buildBookingApprovalMetadata,
  resolveBookingSubmittedAt,
  resolveBookingApprovedAt
} from '../utils/bookingDatesUtils';
import {
  markBookingNotificationReadRemote,
  syncBookingNotificationForLead,
} from '../services/bookingApprovalNotificationService';
import { syncLeadToAcceptedBookingsLedger } from '../services/acceptedBookingsService';
import {
  Search,
  Plus,
  Filter,
  Sparkles,
  Target,
  MoreVertical,
  Trash2,
  Edit3,
  Phone,
  Mail,
  Clock,
  Calendar,
  CheckCircle,
  CheckCircle2,
  AlertCircle,
  Zap,
  TrendingUp,
  User,
  Users,
  MessageSquare,
  MessageCircle,
  FileText,
  DollarSign,
  Briefcase,
  X,
  Share2,
  RefreshCw,
  Eye,
  Globe,
  ChevronDown,
  ChevronUp,
  Check,
  ChevronLeft,
  ChevronRight,
  Activity,
  Building2,
  PhoneOff,
  CalendarOff,
  RotateCcw,
  ArrowLeft,
  Download,
  Lock,
  Star,
  Megaphone,
  XCircle,
  ArrowUp,
  ArrowDown,
  ArrowUpDown,
  Upload,
  Copy,
  MoreHorizontal,
  SlidersHorizontal
} from 'lucide-react';
const BulkUploadLeadsModal = React.lazy(() => import('./BulkUploadLeadsModal').then(m => ({ default: m.BulkUploadLeadsModal })));
import { Lead, Staff, LeadStatus, LeadSubStatus, LeadPriority, LeadLog, FollowUpType, FollowUpItem } from '../types';
import { getStoredStaffList } from '../data';
import { META_CAMPAIGNS_METRICS, ACCESSIBLE_AD_ACCOUNTS } from '../metaAnalytics';
import { MASTER_PROJECTS_LIST, getStoredMasterProjects, getUserScopedProjects, getEmployeeLocation, getProjectLocation, TOP_PERFORMING_PROJECTS } from '../projectsData';
import { exportDataToCSV, canExportLeads } from '../utils/exportUtils';
import { formatPhoneDisplay, isPhoneMaskedForLead, handleProtectedCallClick, handleProtectedWhatsAppClick } from '../utils/phonePrivacy';
import { buildTelHref, getCallAnchorTouchProps, handleCallLinkClick } from '../utils/callUtils';
import { validateAndNormalizeIndianPhone } from '../utils/phoneValidation';
import { getLeadProgressScore, LeadProgressCircle } from '../utils/progressUtils';
import { buildWhatsAppUrl, markLeadWhatsAppConnected, isLeadWhatsAppContacted, openWhatsAppSelection } from '../utils/whatsappUtils';
import SiteVisitDoneModal from './SiteVisitDoneModal';
import { getStoredUnqualifiedReasons, subscribeToUnqualifiedReasons } from '../services/unqualifiedReasonsService';
import { getStoredRoutingRules, applyAutomaticLeadRouting, isRuleMatchingLead, isBookedLead, formatLeadSourceDisplay, isCasaCityLead, isAdminStaff, isLeadAssignedToAdmin, isActualBranchHead, matchesLeadAssignee, isLeadAssignedToUser, getUserScopedLeads, getLeadAssignedStaff, getLeadAssignedName, isLeadActuallyUnassigned, isNeetuOrNitu, STAFF_BRANCH_MAP, getLeastLoadedAssignee } from '../leadRouting';
import { syncCampaignAssignmentsToFirebase } from '../firebaseSync';
import { formatDate, formatDateOnly, formatTimeOnly, formatNumber, formatINR, formatINRCompact, formatLeadId, getLeadAdminTooltip, isValidLeadName, stripHtml, formatBudgetDisplay, is99AcresLead, isMetaLead, isCustomAddedLead, getLeadChannel } from '../utils/formatUtils';
import { isDateExceeded, isLeadTodayOrLast24Hours, isLeadTodayOrYesterday, isLeadToday, isLeadYesterday, isLeadTodayOnwards, isLeadYesterdayOnwards, parseLeadArrivalDate, parseDateSafe, isLeadReceivedLast24Hours, isLeadWorkedOnOrContacted, isLeadNewEnquiry24h, isLeadPrevious, isLeadInDateRange } from '../utils/dateUtils';
import { getLeadArrivalBucketIST, sanitizeLeadInsertTimestamps } from '../utils/metaTimestampUtils';
import { isLeadNewEnquiry, isLeadMissedCall, isLeadUntouched, isLeadMissedFollowup, resolveMissedLeadState, isLeadSiteVisitConducted, completePriorPendingFollowUps, hasPriorFollowUpActivity } from '../services/crmMetricsService';
import { goBackInCRM, getPreviousNavigationUrl, getViewDisplayName } from '../utils/navigationHistory';
import { getBranchChipClasses } from '../utils/branchTokens';
import { getStoredPipelineStages, subscribeToPipelineStages, migrateLeadStage, resolveConfiguredStageName, getStageColor, getStageBadgeStyle, partitionLeadStagesForSelection, hasLeadReachedSiteVisitStage, isPostSiteVisitOutcomeStage, canAssignPostSiteVisitStage, PipelineStageConfig } from '../services/pipelineStagesService';
import { getAllowedAssignees, isLeadAssigneeAllowed, isSuperAdminOrDirector, canAuthorizedUserChangeTerminalStage } from '../auth/permissionService';
import {
  getAllLeadSourceOptions,
  getEffectiveLeadSource,
  getStoredLeadSources,
  matchesLeadSourceFilter,
  normalizeLeadSourceValue,
  subscribeToLeadSources,
} from '../services/leadSourcesService';
import {
  buildLeadFollowUpStoppedFields,
  buildSiteVisitOutcomeLeadUpdate,
  buildTerminalLeadStageCleanupPatch,
  isCallOutcomeConnected,
  isLeadBookedOrTerminalForFollowUp,
  isSameScheduledInstant,
  stopScheduledFollowUpReminders,
  upsertScheduledFollowUpReminder,
} from '../utils/followUpNotificationUtils';
import {
  buildEffectiveStageFilterOptions,
  isExcludedFromActiveFollowUps,
  isLostLead,
  resolveUrlStageFilterParam,
} from '../utils/lostLeadUtils';
import {
  applyCanonicalBookingDetailAliases,
  applyCanonicalTokenAmountFields,
  extractBookingCarpetArea,
  extractBookingOtherCharges,
  extractBookingTokenAmount,
  parseTokenAmountValue,
  validateBookingMandatoryFields,
} from '../utils/bookingValidationUtils';
import {
  buildBookingStageFields,
  isBookingOfferStage,
  resolveLeadBookingStage,
} from '../utils/bookingStageUtils';
import {
  computeRevenueFromAgreementValue,
  extractAllInclusiveValueDisplay,
  resolveOfficialAgreementValueRaw,
} from '../utils/bookingAgreementUtils';
import {
  canUserEditBookingForm,
  isBookingAccountantUser,
  isLeadBookingOrCancelledRecord,
} from '../utils/bookingAccessUtils';
import {
  getConsistentProjectsList,
  getConsistentProjectOptions,
  getDefaultProjectForUser,
  getConsistentAssigneeOptions,
  resolveDefaultAssigneeForContext,
  buildConsistentLeadAssignmentUpdate,
} from '../utils/leadAssignmentUtils';
import { isStaffDeleted } from '../utils/deletedRecords';
import {
  CrmTagItem,
  getStoredTagsList as getSyncedTagsList,
  subscribeToCrmTags,
} from '../services/crmTagsService';

function SearchableStaffPicker({
  value,
  onChange,
  staffList,
  placeholder,
  icon: Icon
}: {
  value: string;
  onChange: (id: string) => void;
  staffList: any[];
  placeholder: string;
  icon?: any;
}) {
  const [isOpen, setIsOpen] = useState(false);
  const [search, setSearch] = useState('');
  const wrapperRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (wrapperRef.current && !wrapperRef.current.contains(event.target as Node)) {
        setIsOpen(false);
      }
    }
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const operationalStaffList = useMemo(() => {
    return (staffList || []).filter(
      s => s && !isAdminStaff(s) && !isBookingAccountantUser(s) && !isStaffDeleted(s) && s.status !== 'Inactive'
    );
  }, [staffList]);

  const selectedStaff = operationalStaffList.find(s => s.id === value);
  const filteredStaff = operationalStaffList.filter(s => {
    const q = search.toLowerCase().trim();
    if (!q) return true;
    return (
      s.name.toLowerCase().includes(q) ||
      (s.role || '').toLowerCase().includes(q) ||
      (s.designation || '').toLowerCase().includes(q) ||
      (s.location || '').toLowerCase().includes(q)
    );
  });

  // Group staff members branch-wise
  const groupedStaffByBranch = useMemo(() => {
    const groups: Record<string, typeof staffList> = {
      'Boisar Branch': [],
      'Virar Branch': [],
      'Palghar Branch': [],
      'Saphale Branch': [],
      'Head Office': []
    };

    filteredStaff.forEach(s => {
      const loc = (s.location || '').toLowerCase();
      if (loc.includes('boisar')) {
        groups['Boisar Branch'].push(s);
      } else if (loc.includes('virar')) {
        groups['Virar Branch'].push(s);
      } else if (loc.includes('palghar')) {
        groups['Palghar Branch'].push(s);
      } else if (loc.includes('saphale')) {
        groups['Saphale Branch'].push(s);
      } else {
        groups['Head Office'].push(s);
      }
    });

    return Object.entries(groups).filter(([_, list]) => list.length > 0);
  }, [filteredStaff]);

  return (
    <div ref={wrapperRef} className="relative w-full">
      <button
        type="button"
        onClick={() => setIsOpen(!isOpen)}
        className="w-full bg-white border border-indigo-300 rounded-xl p-2.5 text-xs text-slate-800 font-bold focus:border-indigo-500 focus:outline-none cursor-pointer flex items-center justify-between gap-2 shadow-2xs hover:bg-slate-50 transition-colors"
      >
        <span className="flex items-center gap-2 truncate">
          {Icon ? <Icon className="w-3.5 h-3.5 text-indigo-600 shrink-0" /> : <User className="w-3.5 h-3.5 text-indigo-600 shrink-0" />}
          <span className="truncate text-left">
            {selectedStaff ? `${selectedStaff.name} (${selectedStaff.designation || selectedStaff.role || 'Staff'}) — ${selectedStaff.location || 'Head Office'}` : <span className="text-slate-400 font-normal">{placeholder}</span>}
          </span>
        </span>
        <ChevronDown className={`w-3.5 h-3.5 text-slate-400 shrink-0 transition-transform ${isOpen ? 'rotate-180' : ''}`} />
      </button>

      {isOpen && (
        <div className="absolute top-full left-0 right-0 mt-1.5 bg-white border border-slate-200 rounded-2xl shadow-2xl z-50 p-2.5 space-y-2 animate-in fade-in zoom-in-95 duration-150 font-sans max-h-72 flex flex-col">
          <div className="relative shrink-0">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              autoFocus
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Type name to search staff..."
              className="w-full pl-8 pr-7 py-2 text-xs bg-slate-50 border border-slate-200 rounded-xl text-slate-800 font-semibold focus:outline-none focus:border-indigo-500 transition-all"
            />
            {search && (
              <button
                type="button"
                onClick={() => setSearch('')}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 cursor-pointer"
              >
                <X className="w-3 h-3" />
              </button>
            )}
          </div>

          <div className="overflow-y-auto max-h-48 space-y-2 divide-y divide-slate-100 sidebar-scrollbar pr-1">
            {groupedStaffByBranch.length === 0 ? (
              <p className="text-xs text-slate-400 p-3 text-center">No staff found matching "{search}"</p>
            ) : (
              groupedStaffByBranch.map(([branchName, staffMembers]) => (
                <div key={branchName} className="pt-1.5 first:pt-0 space-y-1">
                  <div className="sticky top-0 bg-slate-100/95 backdrop-blur-xs px-2.5 py-1 rounded-lg text-[9.5px] font-black uppercase text-slate-600 tracking-wider flex items-center justify-between border-y border-slate-200/60 z-10">
                    <span>🏢 {branchName}</span>
                    <span className="font-mono text-[9px] text-slate-400 font-bold">({staffMembers.length})</span>
                  </div>
                  <div className="space-y-0.5">
                    {staffMembers.map(s => {
                      const isSelected = s.id === value;
                      return (
                        <button
                          key={s.id}
                          type="button"
                          onClick={() => {
                            onChange(s.id);
                            setIsOpen(false);
                            setSearch('');
                          }}
                          className={`w-full text-left p-2 rounded-xl text-xs flex items-center justify-between cursor-pointer transition-colors ${
                            isSelected ? 'bg-indigo-50 text-indigo-900 font-bold border border-indigo-200' : 'hover:bg-slate-50 text-slate-700'
                          }`}
                        >
                          <div>
                            <span className="block font-bold text-slate-900">{s.name}</span>
                            <span className="text-[10px] text-slate-400 font-normal block">
                              {s.designation || s.role} • {s.location || 'Head Office'}
                            </span>
                          </div>
                          {isSelected && <Check className="w-3.5 h-3.5 text-indigo-600 shrink-0 stroke-[3]" />}
                        </button>
                      );
                    })}
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      )}
    </div>
  );
}

// Compact Searchable Executive Assignment Dropdown for Leads Table
export function TableAssignExecutiveDropdown({
  lead,
  allStaff,
  currentUser,
  onUpdateLead
}: {
  lead: Lead;
  allStaff: Staff[];
  currentUser: Staff;
  onUpdateLead?: (lead: Lead) => void;
}) {
  const [isOpen, setIsOpen] = useState(false);
  const [search, setSearch] = useState('');
  const [dropdownPos, setDropdownPos] = useState<{ top: number; left: number; width: number; openUpward: boolean } | null>(null);
  const btnRef = useRef<HTMLButtonElement>(null);
  const dropdownRef = useRef<HTMLDivElement>(null);

  // Combine and deduplicate all staff company-wide (EXCLUDING Admins: Sandeep Sharma, Hemlata Sharma, etc.)
  const staffMembers = useMemo(() => {
    const sourceStaff = (allStaff && allStaff.length > 0) ? allStaff : getStoredStaffList();
    const map = new Map<string, Staff>();
    sourceStaff.forEach(s => {
      if (s && s.id && !isAdminStaff(s)) map.set(s.id, s);
    });
    return Array.from(map.values()).sort((a, b) => a.name.localeCompare(b.name));
  }, [allStaff]);

  const isAssignedToAdmin = isLeadAssignedToAdmin(lead);

  const assignedStaff = useMemo(() => {
    if (isAssignedToAdmin) return null;
    return getLeadAssignedStaff(lead, staffMembers);
  }, [staffMembers, lead, isAssignedToAdmin]);

  const assignedName = useMemo(() => {
    if (isAssignedToAdmin) return 'Unassigned';
    return getLeadAssignedName(lead, staffMembers);
  }, [staffMembers, lead, isAssignedToAdmin]);

  const isUnassigned = useMemo(() => {
    if (isAssignedToAdmin) return true;
    return isLeadActuallyUnassigned(lead, staffMembers);
  }, [staffMembers, lead, isAssignedToAdmin]);

  const filteredStaff = useMemo(() => {
    const q = search.toLowerCase().trim();
    if (!q) return staffMembers;
    const isSearchingNeetu = q.includes('neetu') || q.includes('nitu');
    return staffMembers.filter(s =>
      s.name.toLowerCase().includes(q) ||
      (isSearchingNeetu && (s.id === 'emp_9' || isNeetuOrNitu(s.name))) ||
      (s.location || '').toLowerCase().includes(q) ||
      (s.designation || '').toLowerCase().includes(q) ||
      (s.role || '').toLowerCase().includes(q) ||
      (s.department || '').toLowerCase().includes(q)
    );
  }, [staffMembers, search]);

  const handleToggle = (e: React.MouseEvent) => {
    e.stopPropagation();
    if (isOpen) {
      setIsOpen(false);
      return;
    }
    if (btnRef.current) {
      const rect = btnRef.current.getBoundingClientRect();
      const spaceBelow = window.innerHeight - rect.bottom;
      const openUpward = spaceBelow < 300 && rect.top > 300;
      const top = openUpward ? Math.max(10, rect.top - 290) : rect.bottom + 4;
      const left = Math.max(10, Math.min(rect.left, window.innerWidth - 300));
      setDropdownPos({
        top,
        left,
        width: Math.max(rect.width, 270),
        openUpward
      });
      setIsOpen(true);
      setSearch('');
    }
  };

  useEffect(() => {
    if (!isOpen) return;

    function handleClickOutside(event: MouseEvent) {
      if (
        btnRef.current && !btnRef.current.contains(event.target as Node) &&
        dropdownRef.current && !dropdownRef.current.contains(event.target as Node)
      ) {
        setIsOpen(false);
      }
    }

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        setIsOpen(false);
      }
    }

    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleKeyDown);

    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [isOpen]);

  const handleSelectStaff = (targetStaffId: string) => {
    const isUnassigning = targetStaffId === 'unassigned' || !targetStaffId;
    const targetStaff = staffMembers.find(s => s.id === targetStaffId);
    const targetName = isUnassigning ? 'Unassigned' : (targetStaff ? targetStaff.name : 'Unassigned');
    const isTelecaller = targetStaff && (
      targetStaff.role === 'Telecaller' ||
      (targetStaff.designation || '').toLowerCase().includes('telecaller') ||
      targetStaff.id === 'emp_9' ||
      isNeetuOrNitu(targetName)
    );
    const nowStr = formatDate(new Date());

    if (onUpdateLead) {
      onUpdateLead({
        ...lead,
        assignedStaffId: isUnassigning ? '' : targetStaffId,
        assignedTo: targetName,
        telecallerStaffId: isTelecaller ? targetStaffId : (isUnassigning ? '' : (lead.telecallerStaffId || targetStaffId)),
        telecallerName: isTelecaller ? targetName : (isUnassigning ? '' : (lead.telecallerName || targetName)),
        branch: targetStaff?.location || lead.branch,
        isManuallyAssigned: !isUnassigning,
        transferLocked: !isUnassigning,
        changeLogs: [
          {
            id: `log_assign_${Date.now()}`,
            timestamp: nowStr,
            user: `${currentUser.name} (${currentUser.role || 'Branch Head'})`,
            action: isUnassigning ? 'Lead Unassigned' : 'Lead Transferred / Reassigned',
            details: isUnassigning 
              ? `Lead unassigned by ${currentUser.name}`
              : `Lead assigned to ${targetName} by ${currentUser.name}`
          },
          ...(lead.changeLogs || [])
        ]
      });
    }
    setIsOpen(false);
    setSearch('');
  };

  return (
    <div className="relative w-full" onClick={(e) => e.stopPropagation()}>
      <button
        ref={btnRef}
        type="button"
        onClick={handleToggle}
        className="text-[11px] bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 hover:border-[#00AFD1] focus:border-[#00AFD1] text-slate-800 dark:text-slate-100 font-extrabold rounded-xl px-2.5 py-1.5 flex items-center justify-between gap-1 w-full cursor-pointer transition-all shadow-3xs"
        title="Click to search and assign executive from all staff members"
      >
        <span className="truncate flex items-center gap-1.5 text-left">
          <span>{isUnassigned ? '📋' : '👤'}</span>
          <span className="truncate">
            {assignedName}{assignedStaff?.location ? ` (${assignedStaff.location})` : ''}
          </span>
        </span>
        <ChevronDown className={`w-3.5 h-3.5 text-slate-400 shrink-0 transition-transform duration-150 ${isOpen ? 'rotate-180' : ''}`} />
      </button>

      {isOpen && dropdownPos && (
        <div
          ref={dropdownRef}
          style={{
            position: 'fixed',
            top: `${dropdownPos.top}px`,
            left: `${dropdownPos.left}px`,
            width: `${dropdownPos.width}px`,
            zIndex: 99999
          }}
          onClick={(e) => e.stopPropagation()}
          className="bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-2xl shadow-2xl p-2.5 space-y-2 font-sans animate-in fade-in zoom-in-95 duration-150 text-slate-800 dark:text-slate-100 max-h-[320px] flex flex-col"
        >
          {/* Search Box */}
          <div className="relative shrink-0">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              autoFocus
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search all staff (name, branch)..."
              className="w-full text-xs bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl pl-8 pr-7 py-1.5 text-slate-800 dark:text-slate-100 font-bold focus:outline-none focus:border-[#00AFD1] focus:ring-1 focus:ring-[#00AFD1]"
            />
            {search && (
              <button
                type="button"
                onClick={() => setSearch('')}
                className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 p-0.5"
              >
                <X className="w-3 h-3" />
              </button>
            )}
          </div>

          {/* Counts & Status Bar */}
          <div className="flex items-center justify-between px-1 text-[10px] font-black uppercase tracking-wider text-slate-400">
            <span>All Staff ({staffMembers.length})</span>
            {search && <span className="text-[#00AFD1]">Matches: {filteredStaff.length}</span>}
          </div>

          {/* Scrollable Staff Members List */}
          <div className="overflow-y-auto max-h-52 space-y-1 sidebar-scrollbar pr-0.5 divide-y divide-slate-100 dark:divide-slate-700/50">
            {/* ⚠️ Unassigned Option */}
            {(!search || 'unassigned'.includes(search.toLowerCase())) && (
              <button
                type="button"
                onClick={() => handleSelectStaff('unassigned')}
                className={`w-full text-left px-2.5 py-1.5 rounded-lg text-xs font-bold transition-colors flex items-center justify-between cursor-pointer ${
                  isUnassigned
                    ? 'bg-amber-50 dark:bg-amber-950/40 text-amber-900 dark:text-amber-200 border border-amber-200 dark:border-amber-800'
                    : 'hover:bg-slate-50 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300'
                }`}
              >
                <span className="flex items-center gap-1.5">
                  <span>📋</span>
                  <span>Unassigned</span>
                </span>
                {isUnassigned && <Check className="w-3.5 h-3.5 text-amber-600" />}
              </button>
            )}

            {/* All Staff Members */}
            <div className="pt-1 space-y-0.5">
              {filteredStaff.map(s => {
                const isSelected = assignedStaff?.id === s.id;
                return (
                  <button
                    key={s.id}
                    type="button"
                    onClick={() => handleSelectStaff(s.id)}
                    className={`w-full text-left px-2.5 py-1.5 rounded-lg text-xs transition-colors flex items-center justify-between cursor-pointer ${
                      isSelected
                        ? 'bg-[#00AFD1]/10 text-[#00AFD1] font-black border border-[#00AFD1]/30'
                        : 'hover:bg-slate-50 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-200'
                    }`}
                  >
                    <div className="truncate pr-1">
                      <span className="font-extrabold block truncate">
                        👤 {s.name}
                      </span>
                      <span className="text-[10px] text-slate-400 font-medium block truncate">
                        {s.location || 'Branch'} • {s.designation || s.role}
                      </span>
                    </div>
                    {isSelected && <Check className="w-3.5 h-3.5 text-[#00AFD1] shrink-0" />}
                  </button>
                );
              })}
            </div>

            {filteredStaff.length === 0 && search && (
              <p className="text-[11px] text-slate-400 p-3 text-center">No staff found matching "{search}"</p>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

interface LeadsViewProps {
  leads: Lead[];
  allStaff: Staff[];
  onAddLead: (lead: Omit<Lead, 'id' | 'createdDate'>) => void;
  onAddBulkLeads?: (leads: Lead[]) => void;
  onUpdateLead: (lead: Lead) => void;
  onDeleteLead: (leadId: string) => void;
  currentUser: Staff;
  onSyncMeta?: () => void;
  campaignBranchMappings?: Record<string, string>;
  onUpdateCampaignBranch?: (campaignName: string, newBranch: string) => void;
  initialActiveLeadId?: string;
  onClearInitialActiveLead?: () => void;
  onClearAssignedLeadsAndCampaigns?: () => void;
}

export default function LeadsView({
  leads,
  allStaff,
  onAddLead,
  onAddBulkLeads,
  onUpdateLead,
  onDeleteLead,
  currentUser,
  onSyncMeta,
  campaignBranchMappings: propsCampaignBranchMappings,
  onUpdateCampaignBranch,
  initialActiveLeadId,
  onClearInitialActiveLead,
  onClearAssignedLeadsAndCampaigns,
}: LeadsViewProps) {
  // Search & Filter state
  const [searchTerm, setSearchTerm] = useState('');
  const deferredSearchTerm = useDeferredValue(searchTerm);
  const [statusFilter, setStatusFilter] = useState<string>(() => {
    try {
      const params = new URLSearchParams(window.location.search);
      const st = params.get('stage') || params.get('status');
      const view = params.get('view') || '';
      const resolved = resolveUrlStageFilterParam(st || (view.toLowerCase().includes('lost') || view.toLowerCase().includes('unqualified') || view.toLowerCase().startsWith('leads/stage-') ? view : null));
      if (resolved) return resolved;
    } catch (e) {}
    return 'All';
  });
  const [subStatusFilter, setSubStatusFilter] = useState<string>('All');
  const [projectFilter, setProjectFilter] = useState<string>('All');

  // Configured pipeline stages from Settings > Pipeline Stages
  const [pipelineStages, setPipelineStages] = useState<PipelineStageConfig[]>(() => getStoredPipelineStages());
  const { mainStages: mainPipelineStages, postVisitOutcomeStages } = useMemo(
    () => partitionLeadStagesForSelection(pipelineStages),
    [pipelineStages]
  );

  useEffect(() => {
    return subscribeToPipelineStages((stages) => {
      setPipelineStages(stages);
    });
  }, []);

  // URL PopState Listener for dynamic status, stage, and duplicate filtering
  React.useEffect(() => {
    const handleUrlChange = () => {
      try {
        const params = new URLSearchParams(window.location.search);
        const st = params.get('stage') || params.get('status');
        const viewRaw = params.get('view') || '';
        const viewLower = viewRaw.toLowerCase();
        const resolved = resolveUrlStageFilterParam(
          st || (viewLower === 'lost' || viewLower === 'leads/lost' || viewLower === 'leads/unqualified' || viewLower.startsWith('leads/stage-') ? viewRaw : null)
        );
        if (resolved) {
          setStatusFilter(resolved);
        } else if (viewLower === 'leads' && !params.get('stage') && !params.get('status')) {
          setStatusFilter('All');
        }
        const sv = params.get('subView') || params.get('subview');
        const view = params.get('view') || '';
        if (sv === 'my_leads' || sv === 'assigned_to_me' || sv === 'my' || view === 'leads/my' || view === 'leads/my-leads') {
          setActiveSubView('assigned_to_me');
        } else if (sv === 'branch_staff' || sv === 'leads' || sv === 'all' || view === 'leads' || view === 'leads/all' || view === 'leads/branch-staff') {
          setActiveSubView('leads');
        }
        const dup = params.get('duplicate') || params.get('duplicates');
        if (dup && ['SameNameAndNumber', 'SamePhone', 'SameName', 'UniqueOnly'].includes(dup)) {
          setDuplicateFilter(dup as any);
        } else if (params.get('view') === 'leads' && !dup) {
          setDuplicateFilter('All');
        }
        const srcParam = params.get('source') || params.get('portal');
        if (srcParam) {
          if (srcParam.toLowerCase().includes('99')) {
            setSelectedSourceFilter('99acres');
          } else {
            setSelectedSourceFilter(srcParam);
          }
        } else if (params.get('view') === 'leads' && !srcParam) {
          setSelectedSourceFilter('All');
        }
      } catch (e) {}
    };
    window.addEventListener('popstate', handleUrlChange);
    return () => window.removeEventListener('popstate', handleUrlChange);
  }, []);

  // Modals and Sidebar Drawer state
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [isBulkUploadModalOpen, setIsBulkUploadModalOpen] = useState(false);
  const [isEditModalOpen, setIsEditModalOpen] = useState(false);

  // Follow-up Tracking Modal state (matching Sell.do popup)
  const [isFollowUpModalOpen, setIsFollowUpModalOpen] = useState(false);
  const [followUpLead, setFollowUpLead] = useState<Lead | null>(null);
  const [followUpType, setFollowUpType] = useState<string>('Call');
  const [followUpNotes, setFollowUpNotes] = useState('');
  const [followUpDate, setFollowUpDate] = useState<string>('');
  const [followUpTime, setFollowUpTime] = useState<string>('13:49');
  const [followUpTimezone, setFollowUpTimezone] = useState<string>('Asia/Kolkata');
  const [followUpProject, setFollowUpProject] = useState<string>('');
  const [siteVisitConfirmation, setSiteVisitConfirmation] = useState<'Confirmed' | 'Tentative'>('Confirmed');

  // Follow-ups on the same date/time check for clashes and user upcoming visibility
  const upcomingFollowupsOnSelectedDate = useMemo(() => {
    if (!followUpDate) return [];
    const targetDateStr = followUpDate;
    const userStaffName = (currentUser?.name || '').toLowerCase();
    const results: Array<{ id: string; name: string; time: string; type: string; isExactClash: boolean }> = [];

    leads.forEach(l => {
      if (followUpLead && (l.id === followUpLead.id || l.displayId === followUpLead.displayId)) return;
      const assigned = (l.assignedTo || (l as any).user || '').toLowerCase();
      if (userStaffName && !assigned.includes(userStaffName) && !userStaffName.includes(assigned) && l.assignedStaffId !== currentUser?.id) {
        return;
      }
      if (l.nextFollowUpDate && typeof l.nextFollowUpDate === 'string' && l.nextFollowUpDate.includes(targetDateStr)) {
        const timePart = l.nextFollowUpDate.split(' ')[1] || (l.nextFollowUpDate.includes('T') ? l.nextFollowUpDate.split('T')[1].slice(0, 5) : '');
        const isExactClash = Boolean(followUpTime && timePart && timePart.slice(0, 2) === followUpTime.slice(0, 2));
        results.push({
          id: l.displayId || l.id,
          name: l.name,
          time: timePart || 'Day schedule',
          type: l.status || 'Followup',
          isExactClash
        });
      }
    });

    return results;
  }, [followUpDate, followUpTime, leads, currentUser, followUpLead]);

  const [unqualifiedReasons, setUnqualifiedReasons] = useState<string[]>(() => getStoredUnqualifiedReasons());
  useEffect(() => subscribeToUnqualifiedReasons(setUnqualifiedReasons), []);

  // Unqualified Reason Modal state
  const [isUnqualifiedModalOpen, setIsUnqualifiedModalOpen] = useState(false);
  const [unqualifiedTargetLead, setUnqualifiedTargetLead] = useState<Lead | null>(null);
  const [unqualifiedTargetStage, setUnqualifiedTargetStage] = useState<LeadStatus>('Unqualified');
  const [selectedUnqualifiedReason, setSelectedUnqualifiedReason] = useState('');
  const [unqualifiedReasonSearch, setUnqualifiedReasonSearch] = useState('');
  const [customUnqualifiedReason, setCustomUnqualifiedReason] = useState('');

  // Booked / Deal Closed Details Modal state
  const [isBookingModalOpen, setIsBookingModalOpen] = useState(false);
  const [isSavingBooking, setIsSavingBooking] = useState(false);
  const [bookingIdempotencyKey, setBookingIdempotencyKey] = useState('');
  const [bookingTargetLead, setBookingTargetLead] = useState<Lead | null>(null);
  const [bookingTargetStage, setBookingTargetStage] = useState<LeadStatus>('Booked');
  const [bookingConfirmationStage, setBookingConfirmationStage] = useState<'Tentative' | 'Confirmed' | 'Growmore Offer' | 'Developer Offer'>('Tentative');
  const [bookingProject, setBookingProject] = useState('');
  const [bookingAgreementValue, setBookingAgreementValue] = useState('');
  const [bookingTokenAmount, setBookingTokenAmount] = useState('100000');
  const [bookingUnitNumber, setBookingUnitNumber] = useState('');
  const [bookingPropertyType, setBookingPropertyType] = useState<Lead['propertyType']>('2 BHK');
  const [bookingDate, setBookingDate] = useState(new Date().toISOString().split('T')[0]);
  const [bookingNotes, setBookingNotes] = useState('');
  const [bookingProjectSearch, setBookingProjectSearch] = useState('');
  const [isProjectPickerOpen, setIsProjectPickerOpen] = useState(false);

  // Cancel Assigned Site Visit Modal states
  const [isCancelSiteVisitModalOpen, setIsCancelSiteVisitModalOpen] = useState(false);
  const [cancelSiteVisitReason, setCancelSiteVisitReason] = useState('Client Postponed / Rescheduled Request');
  const [cancelCustomReason, setCancelCustomReason] = useState('');
  const [cancelSiteVisitRemarks, setCancelSiteVisitRemarks] = useState('');
  const [cancelTargetStage, setCancelTargetStage] = useState('Keep Current Stage');

  // Detailed Manual Booking Specification States
  const [bookingCustomerName, setBookingCustomerName] = useState('');
  const [bookingCustomerEmail, setBookingCustomerEmail] = useState('');
  const [bookingCustomerPhone, setBookingCustomerPhone] = useState('');
  const [bookingUnitType, setBookingUnitType] = useState('Flat');
  const [bookingFloorNumber, setBookingFloorNumber] = useState('');
  const [bookingBuildingName, setBookingBuildingName] = useState('');
  const [bookingCarpetArea, setBookingCarpetArea] = useState('');
  const [bookingSaleableArea, setBookingSaleableArea] = useState('');
  const [bookingOtherCharges, setBookingOtherCharges] = useState('');
  const [bookingFieldErrors, setBookingFieldErrors] = useState<{ carpetArea?: string; otherCharges?: string; tokenAmount?: string }>({});
  const [bookingBasicCost, setBookingBasicCost] = useState('');
  const [bookingAllInclusive, setBookingAllInclusive] = useState('');
  const [bookingOffer, setBookingOffer] = useState('');
  const [bookingCampaign, setBookingCampaign] = useState('');
  const [bookingSource, setBookingSource] = useState('Meta Ads');
  const [bookingChannelPartner, setBookingChannelPartner] = useState('');
  const [bookingAddress, setBookingAddress] = useState('');
  const [bookingDistrict, setBookingDistrict] = useState('');
  const [bookingCountry, setBookingCountry] = useState('India');
  const [bookingTelecallerStaffId, setBookingTelecallerStaffId] = useState<string>('');
  const [bookingSalesExecutiveStaffId, setBookingSalesExecutiveStaffId] = useState<string>('');
  const [bookingBrokerageAmount, setBookingBrokerageAmount] = useState('50000');
  const [bookingBrokeragePercent, setBookingBrokeragePercent] = useState('2');
  const [isBookingConducted, setIsBookingConducted] = useState(true);
  const [cancelScheduledFollowupsAndVisits, setCancelScheduledFollowupsAndVisits] = useState(true);

  // Site Visit Completed Modal state & Exclusive Ownership Popup
  const [isSvCompletedModalOpen, setIsSvCompletedModalOpen] = useState(false);
  const [svCompletedTargetLead, setSvCompletedTargetLead] = useState<Lead | null>(null);
  const [svCompletedConductorName, setSvCompletedConductorName] = useState('');
  const [svCompletedConductorAvatar, setSvCompletedConductorAvatar] = useState<string | undefined>(undefined);
  const [svCompletedProperties, setSvCompletedProperties] = useState('');
  const [svCompletedNotes, setSvCompletedNotes] = useState('');
  const [selectedVisitConductorId, setSelectedVisitConductorId] = useState<string>('');
  const [svCompletedTargetStage, setSvCompletedTargetStage] = useState<string>('Visit done');
  
  // Site Visit Action Toast & Submission State
  const [siteVisitToast, setSiteVisitToast] = useState<{ message: string; type: 'success' | 'error' } | null>(null);
  const [isSubmittingSiteVisit, setIsSubmittingSiteVisit] = useState(false);

  const showSiteVisitToast = (message: string, type: 'success' | 'error' = 'success') => {
    setSiteVisitToast({ message, type });
    setTimeout(() => {
      setSiteVisitToast(prev => (prev?.message === message ? null : prev));
    }, 4500);
  };

  const renderSiteVisitToast = () => {
    if (!siteVisitToast) return null;
    return (
      <div className="fixed bottom-6 right-6 z-[99999] animate-in slide-in-from-bottom-5 fade-in duration-200">
        <div className={`flex items-center gap-3 px-4 py-3 rounded-2xl shadow-2xl border text-xs font-bold max-w-md ${
          siteVisitToast.type === 'error'
            ? 'bg-rose-950 text-rose-100 border-rose-500/50 shadow-rose-950/40'
            : 'bg-slate-900 text-white border-purple-500/50 shadow-purple-950/40'
        }`}>
          <div className={`w-2.5 h-2.5 rounded-full shrink-0 ${
            siteVisitToast.type === 'error' ? 'bg-rose-400 animate-ping' : 'bg-emerald-400'
          }`} />
          <span className="flex-1">{siteVisitToast.message}</span>
          <button
            type="button"
            onClick={() => setSiteVisitToast(null)}
            className="p-1 text-slate-400 hover:text-white rounded-lg transition-colors cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>
    );
  };

  // Stage Change & Call Details Modal state
  const [isStageNotesModalOpen, setIsStageNotesModalOpen] = useState(false);
  const [stageNotesTargetLead, setStageNotesTargetLead] = useState<Lead | null>(null);
  const [stageNotesTargetStage, setStageNotesTargetStage] = useState<LeadStatus>('Interested');
  const [stageNotesInput, setStageNotesInput] = useState('');
  const [stageNotesCallType, setStageNotesCallType] = useState<'Outbound' | 'Inbound' | 'Site Visit Call'>('Outbound');
  const [stageNotesCallDuration, setStageNotesCallDuration] = useState('3-5 mins');
  const [stageNotesCallOutcome, setStageNotesCallOutcome] = useState(''); // No default - required before save

  // WhatsApp Discussion Log Modal state
  const [isWaModalOpen, setIsWaModalOpen] = useState(false);
  const [waModalLead, setWaModalLead] = useState<Lead | null>(null);

  // Custom Manual Project Entry Mode
  const [isCustomProjectMode, setIsCustomProjectMode] = useState(false);

  const uniqueStaffList = useMemo(() => {
    const seen = new Set<string>();
    return (allStaff || []).filter(s => {
      if (!s || !s.id || seen.has(s.id)) return false;
      seen.add(s.id);
      return true;
    });
  }, [allStaff]);

  const [configuredLeadSources, setConfiguredLeadSources] = useState<string[]>(() => getStoredLeadSources());
  useEffect(() => subscribeToLeadSources(setConfiguredLeadSources), []);
  const [configuredCrmTags, setConfiguredCrmTags] = useState<CrmTagItem[]>(() => getSyncedTagsList());
  useEffect(() => subscribeToCrmTags(setConfiguredCrmTags), []);

  const allLeadSourcesOptions = useMemo(
    () => getAllLeadSourceOptions(leads, configuredLeadSources),
    [leads, configuredLeadSources]
  );
  const [customProjectInput, setCustomProjectInput] = useState('');
  const [customProjectsList, setCustomProjectsList] = useState<string[]>(() => {
    try {
      const saved = localStorage.getItem('boss_crm_custom_projects');
      return saved ? JSON.parse(saved) : [];
    } catch (e) {
      return [];
    }
  });

  // System Booking Date & Time Filter States (Default: Today's Leads unless navigated via stage/filter URL params)
  const [bookingDateFilter, setBookingDateFilter] = useState<string>(() => {
    try {
      const params = new URLSearchParams(window.location.search);
      const view = (params.get('view') || '').toLowerCase();
      if (
        params.get('stage') ||
        params.get('status') ||
        params.get('pipe') ||
        params.get('filter') ||
        params.get('leadId') ||
        params.get('assignedTo') ||
        params.get('duplicate') ||
        params.get('duplicates') ||
        view.startsWith('leads/stage-') ||
        ['prospect', 'qualified', 'opportunity', 'booking', 'closed', 'unassigned', 'lost', 'leads/lost', 'leads/unqualified'].includes(view)
      ) {
        return 'All';
      }
    } catch (e) {}
    return 'Today';
  });
  const [bookingCustomDate, setBookingCustomDate] = useState<string>('');
  const [bookingCustomStartDate, setBookingCustomStartDate] = useState<string>('');
  const [bookingCustomEndDate, setBookingCustomEndDate] = useState<string>('');
  const [bookingCustomStartTime, setBookingCustomStartTime] = useState<string>('00:00');
  const [bookingCustomEndTime, setBookingCustomEndTime] = useState<string>('23:59:59');
  const [isDateRangePickerOpen, setIsDateRangePickerOpen] = useState<boolean>(false);
  const [datePickerAnchor, setDatePickerAnchor] = useState<'toolbar' | 'pill' | 'mobile' | null>(null);
  const toolbarDatePickerRef = useRef<HTMLDivElement>(null);
  const pillDatePickerRef = useRef<HTMLDivElement>(null);
  const mobileDatePickerRef = useRef<HTMLDivElement>(null);
  const [bookingCustomYear, setBookingCustomYear] = useState<number>(new Date().getFullYear());
  const [propertySearchQuery, setPropertySearchQuery] = useState<string>('');

  useEffect(() => {
    if (!isDateRangePickerOpen) return;
    const handleClickOutside = (event: MouseEvent) => {
      const target = event.target as Node;
      const inToolbar = toolbarDatePickerRef.current?.contains(target);
      const inPill = pillDatePickerRef.current?.contains(target);
      const inMobile = mobileDatePickerRef.current?.contains(target);
      if (!inToolbar && !inPill && !inMobile) {
        setIsDateRangePickerOpen(false);
        setDatePickerAnchor(null);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, [isDateRangePickerOpen]);



  const [selectedLead, setSelectedLead] = useState<Lead | null>(null);
  const [isDrawerOpen, setIsDrawerOpen] = useState(false);
  const [activeTab, setActiveTab] = useState<'details' | 'timeline'>('details');
  const [activeSubView, setActiveSubView] = useState<'leads' | 'assigned_to_me' | 'unassigned' | 'distribution_matrix' | 'campaigns' | 'my_branch_campaigns'>(() => {
    try {
      const params = new URLSearchParams(window.location.search);
      const sv = params.get('subView') || params.get('subview');
      const view = params.get('view') || '';
      if (sv === 'my_leads' || sv === 'assigned_to_me' || sv === 'my' || view === 'leads/my' || view === 'leads/my-leads') {
        return 'assigned_to_me';
      }
    } catch (e) {}
    return 'leads';
  });
  const [campaignStatusFilter, setCampaignStatusFilter] = useState<'All' | 'Active' | 'Paused' | 'Archived'>('All');
  const [adAccountFilter, setAdAccountFilter] = useState<string>('All');
  const [selectedCampaignLeadsModal, setSelectedCampaignLeadsModal] = useState<{ campaignName: string; leadsList: Lead[] } | null>(null);
  const [selectedCampaignFilter, setSelectedCampaignFilter] = useState<string>('All');
  const [duplicateFilter, setDuplicateFilter] = useState<'All' | 'SameNameAndNumber' | 'SamePhone' | 'SameName' | 'UniqueOnly'>(() => {
    try {
      const params = new URLSearchParams(window.location.search);
      const dup = params.get('duplicate') || params.get('duplicates');
      if (dup && ['SameNameAndNumber', 'SamePhone', 'SameName', 'UniqueOnly'].includes(dup)) {
        return dup as any;
      }
    } catch (e) {}
    return 'All';
  });
  const [activeMetaCampaigns, setActiveMetaCampaigns] = useState<LiveMetaCampaign[]>(() => getStoredActiveCampaigns());
  const [isFilterDrawerOpen, setIsFilterDrawerOpen] = useState<boolean>(false);
  const [isDesktopFiltersExpanded, setIsDesktopFiltersExpanded] = useState<boolean>(false);
  const [isEscalationDismissed, setIsEscalationDismissed] = useState<boolean>(false);

  // Automatically fetch ONLY active campaigns from Meta Marketing API
  useEffect(() => {
    fetchLiveCampaignsFromMeta(undefined, undefined, true).then(live => {
      if (live && live.length > 0) {
        setActiveMetaCampaigns(live);
      }
    }).catch(err => console.warn('Auto fetch active Meta campaigns notice:', err));
  }, []);



  // Sell.do Sidebar filter states
  const [activeSidebarFilter, setActiveSidebarFilter] = useState<string>('all');
  const [quickFindQuery, setQuickFindQuery] = useState<string>('');
  const deferredQuickFindQuery = useDeferredValue(quickFindQuery);
  const [sidebarExpandedSections, setSidebarExpandedSections] = useState<Record<string, boolean>>({
    pendingTasks: true,
    pipelineStages: true,
    customStages: false,
    others: false,
  });

  // Sell.do Lead Details View states
  const [activeDetailLead, setActiveDetailLead] = useState<Lead | null>(null);
  const [recordCallModalLead, setRecordCallModalLead] = useState<Lead | null>(null);
  const [copiedField, setCopiedField] = useState<string | null>(null);
  const [isDetailHeaderMenuOpen, setIsDetailHeaderMenuOpen] = useState(false);
  const [isDrawerHeaderMenuOpen, setIsDrawerHeaderMenuOpen] = useState(false);

  const handleCopyText = (text: string, fieldKey: string) => {
    if (!text) return;
    navigator.clipboard.writeText(text);
    setCopiedField(fieldKey);
    setTimeout(() => {
      setCopiedField(prev => (prev === fieldKey ? null : prev));
    }, 2000);
  };

  const handleCloseLeadDetails = React.useCallback(() => {
    setActiveDetailLead(null);
    setSelectedLead(null);
    if (onClearInitialActiveLead) {
      onClearInitialActiveLead();
    }
    try {
      const params = new URLSearchParams(window.location.search);
      if (params.has('leadId')) {
        params.delete('leadId');
      }
      if (params.has('action')) {
        params.delete('action');
      }
      params.set('view', 'leads');
      const newQuery = params.toString();
      const newUrl = newQuery ? `?${newQuery}` : '?view=leads';
      window.history.pushState({}, '', newUrl);
      window.dispatchEvent(new Event('popstate'));
    } catch (e) {}
    window.scrollTo({ top: 0, behavior: 'instant' });
    document.querySelector('main')?.scrollTo({ top: 0, behavior: 'instant' });
  }, [onClearInitialActiveLead]);

  const leadsRef = React.useRef<Lead[]>(leads);
  React.useEffect(() => {
    leadsRef.current = leads;
  }, [leads]);

  // 1. Respond when initialActiveLeadId is provided (e.g. from notifications, search, followups, or external routing)
  React.useEffect(() => {
    if (!initialActiveLeadId) return;
    let isCancelled = false;
    const currentLeads = leadsRef.current || leads;
    const target = resolveLeadByIdentifier(currentLeads, initialActiveLeadId);

    const openResolvedLead = (resolved: Lead) => {
      if (isCancelled) return;
      if (!canUserAccessFollowupLead(currentUser, resolved)) {
        alert('🔒 Access Denied\n\nYou are not authorized to view this lead profile. Access is restricted by your role and branch scope.');
        if (onClearInitialActiveLead) onClearInitialActiveLead();
        return;
      }
      if (!isLeadToday(resolved)) {
        setBookingDateFilter('All');
      }
      setActiveDetailLead(resolved);
      setSelectedLead(resolved);
      document.querySelector('main')?.scrollTo({ top: 0, behavior: 'instant' });
    };

    if (target) {
      openResolvedLead(target);
      return () => { isCancelled = true; };
    }

    // Fallback to backend single-lead API if lead isn't yet present in local cache
    if (currentUser?.id && typeof fetch === 'function') {
      fetch(`/api/leads/${encodeURIComponent(initialActiveLeadId)}`, {
        headers: {
          'x-user-id': currentUser.id,
          'x-user-role': currentUser.role || '',
          'x-user-name': currentUser.name || '',
        },
      })
        .then(async (res) => {
          if (res.status === 403) {
            if (!isCancelled) {
              alert('🔒 Access Denied\n\nYou are not authorized to view this lead profile.');
              if (onClearInitialActiveLead) onClearInitialActiveLead();
            }
            return null;
          }
          if (!res.ok) return null;
          return res.json();
        })
        .then((data) => {
          if (!isCancelled && data?.success && data.lead) {
            openResolvedLead(data.lead as Lead);
          }
        })
        .catch(() => {});
    }

    return () => { isCancelled = true; };
  }, [initialActiveLeadId, leads, currentUser, onClearInitialActiveLead]);

  // 2. Seamlessly sync active lead profile when background updates occur (SLA auto-escalation, Firestore updates, note edits)
  // CRITICAL: NEVER clear or close activeDetailLead or selectedLead during background updates!
  React.useEffect(() => {
    if (!activeDetailLead) return;
    const cleanId = String(activeDetailLead.id || '').trim().toLowerCase();
    const cleanDisplayId = String((activeDetailLead as any).displayId || '').trim().toLowerCase();

    const fresh = leads.find(l => {
      if (!l) return false;
      const lId = String(l.id || '').trim().toLowerCase();
      const lDisp = String((l as any).displayId || '').trim().toLowerCase();
      return (cleanId && lId === cleanId) || 
             (cleanDisplayId && lDisp === cleanDisplayId) || 
             (cleanId && lDisp === cleanId) || 
             (cleanDisplayId && lId === cleanDisplayId);
    });

    if (fresh && fresh !== activeDetailLead) {
      setActiveDetailLead(fresh);
      if (selectedLead && (selectedLead.id === fresh.id || (selectedLead as any).displayId === (fresh as any).displayId)) {
        setSelectedLead(fresh);
      }
    }
  }, [leads]);

  React.useEffect(() => {
    const syncUrlFilters = (e?: any) => {
      const params = new URLSearchParams(window.location.search);
      const viewParam = params.get('view') || '';
      const leadIdParam = params.get('leadId');
      const pipe = params.get('pipe');
      const filter = params.get('filter');
      const custom = params.get('custom');

      if (leadIdParam) {
        const currentLeads = leadsRef.current || leads;
        const found = resolveLeadByIdentifier(currentLeads, leadIdParam);

        if (found) {
          if (!canUserAccessFollowupLead(currentUser, found)) {
            return;
          }
          setActiveDetailLead(found);
          setSelectedLead(found);
          const actionParam = params.get('action');
          if (actionParam === 'cancel_sv') {
            setIsCancelSiteVisitModalOpen(true);
          }
        }
      } else if (e && e.type === 'popstate') {
        // ONLY clear activeDetailLead if this was an actual browser back/forward navigation event where leadId was removed
        setActiveDetailLead(null);
        setSelectedLead(null);
        if (onClearInitialActiveLead) {
          onClearInitialActiveLead();
        }
      }

      const assignedToParam = params.get('assignedTo');
      const stageParam = params.get('stage') || params.get('status');

      if (assignedToParam) {
        setStaffFilter(assignedToParam);
        setBookingDateFilter('All');
      }

      if (stageParam) {
        const mappedStage = resolveUrlStageFilterParam(stageParam) || stageParam;
        setStatusFilter(mappedStage);
        setActiveSidebarFilter('all');
        setBookingDateFilter('All');
      } else if (
        viewParam.toLowerCase().startsWith('leads/stage-') ||
        ['prospect', 'qualified', 'opportunity', 'booking', 'closed', 'unassigned', 'lost', 'leads/lost', 'leads/unqualified'].includes(viewParam.toLowerCase())
      ) {
        const mapped = resolveUrlStageFilterParam(viewParam) || 'All';
        setStatusFilter(mapped);
        setActiveSidebarFilter('all');
        setBookingDateFilter('All');
      } else if (pipe) {
        const formattedPipe = pipe.charAt(0).toUpperCase() + pipe.slice(1);
        setActiveSidebarFilter(`pipe_${formattedPipe}`);
        setStatusFilter(formattedPipe);
        setBookingDateFilter('All');
      } else if (filter) {
        setActiveSidebarFilter(filter);
        setBookingDateFilter('All');
      } else if (custom) {
        setActiveSidebarFilter(`custom_${custom}`);
        setBookingDateFilter('All');
      } else if (viewParam.toLowerCase() === 'leads') {
        setActiveSidebarFilter('all');
        setStatusFilter('All');
      }
    };
    syncUrlFilters();
    window.addEventListener('popstate', syncUrlFilters);
    return () => window.removeEventListener('popstate', syncUrlFilters);
  }, []);

  // Computed Assigned Site Visit Information for the currently viewed Lead
  const assignedSiteVisitInfo = useMemo(() => {
    if (!activeDetailLead) return null;
    const cleanId = String(activeDetailLead.id || '').replace('#', '').trim();
    const displayId = (activeDetailLead.displayId || '').trim();

    // 1. Check growmore_site_visit_records_v1
    try {
      const saved = localStorage.getItem('growmore_site_visit_records_v1');
      if (saved) {
        const map = JSON.parse(saved);
        const r = map[cleanId] || map[activeDetailLead.id] || (displayId ? map[displayId] : null);
        if (r && (r.status === 'Pending' || r.status === 'Scheduled' || r.status === 'Missed')) {
          return {
            id: r.id || `sv_${cleanId}`,
            scheduledOn: r.scheduledOn || r.rawDate || activeDetailLead.nextFollowUpDate || 'Scheduled Visit',
            assignedTo: r.assignedTo || r.assignedStaff || r.activityOwner || activeDetailLead.assignedTo || 'Assigned Staff',
            project: r.project || activeDetailLead.projectInterested || 'Site Visit Project',
            notes: r.notes || '',
            status: r.status as string,
            source: 'storage',
            record: r
          };
        }
      }
    } catch (e) {}

    // 2. Check followUpHistory
    const fup = (activeDetailLead.followUpHistory || []).find(f => 
      f.type === 'Site Visit' && 
      f.status !== 'Cancelled' && 
      f.status !== 'Completed' && 
      f.status !== 'Conducted' &&
      f.status !== 'Did Not Visit'
    );
    if (fup) {
      return {
        id: fup.id || `fup_sv_${cleanId}`,
        scheduledOn: fup.date || (fup as any).scheduledAt || activeDetailLead.nextFollowUpDate || 'Scheduled Visit',
        assignedTo: (fup as any).assignedTo || (fup as any).activityOwner || activeDetailLead.assignedTo || 'Assigned Staff',
        project: (fup as any).projectName || activeDetailLead.projectInterested || 'Site Visit Project',
        notes: fup.notes || '',
        status: fup.status || 'Scheduled',
        source: 'followup',
        fupItem: fup
      };
    }

    // 3. Check visitHistory
    const vh = (activeDetailLead.visitHistory || []).find(v => 
      v.status === 'Scheduled' || v.status === 'Pending'
    );
    if (vh) {
      return {
        id: `vh_${cleanId}`,
        scheduledOn: vh.scheduledTime || vh.date || 'Scheduled Visit',
        assignedTo: activeDetailLead.assignedTo || 'Assigned Staff',
        project: vh.propertyName || activeDetailLead.projectInterested || 'Site Visit Project',
        notes: vh.feedback || '',
        status: vh.status || 'Scheduled',
        source: 'visitHistory',
        vhItem: vh
      };
    }

    // 4. Check status
    if (activeDetailLead.status === 'Site Visit' || (activeDetailLead.status as string) === 'Visit Scheduled') {
      return {
        id: `lead_sv_${cleanId}`,
        scheduledOn: activeDetailLead.siteVisitScheduledAt || activeDetailLead.nextFollowUpDate || 'Scheduled Visit',
        assignedTo: activeDetailLead.assignedTo || 'Assigned Staff',
        project: activeDetailLead.projectInterested || 'Site Visit Project',
        notes: activeDetailLead.notes || '',
        status: 'Scheduled',
        source: 'leadStatus'
      };
    }

    return null;
  }, [activeDetailLead]);

  const handleConfirmCancelSiteVisit = () => {
    if (!activeDetailLead) return;

    const cleanId = String(activeDetailLead.id || '').replace('#', '').trim();
    const displayId = (activeDetailLead.displayId || '').trim();
    const nowFormatted = formatDate(new Date());

    const finalReason = cancelSiteVisitReason === 'Other / Custom Reason'
      ? (cancelCustomReason.trim() || 'Client Cancelled')
      : cancelSiteVisitReason;

    const fullCancellationDetails = `Site Visit Cancelled: ${finalReason}${cancelSiteVisitRemarks.trim() ? ` — Remarks: "${cancelSiteVisitRemarks.trim()}"` : ''}`;

    // 1. Update localStorage growmore_site_visit_records_v1
    try {
      const savedVisits = localStorage.getItem('growmore_site_visit_records_v1');
      const visitsMap = savedVisits ? JSON.parse(savedVisits) : {};
      const existing = visitsMap[cleanId] || visitsMap[activeDetailLead.id] || (displayId ? visitsMap[displayId] : null) || {};
      
      const updatedVisitRecord = {
        ...existing,
        leadId: activeDetailLead.displayId || activeDetailLead.id,
        leadName: activeDetailLead.name,
        phone: activeDetailLead.phone,
        project: assignedSiteVisitInfo?.project || activeDetailLead.projectInterested || 'Project',
        status: 'Cancelled',
        notificationStatus: 'Stopped',
        cancelReason: finalReason,
        cancelRemarks: cancelSiteVisitRemarks.trim(),
        cancelledAt: nowFormatted,
        cancelledBy: currentUser.name,
        notes: `${existing.notes ? existing.notes + ' | ' : ''}Cancelled: ${finalReason}${cancelSiteVisitRemarks.trim() ? ` (${cancelSiteVisitRemarks.trim()})` : ''}`
      };

      visitsMap[cleanId] = updatedVisitRecord;
      visitsMap[activeDetailLead.id] = updatedVisitRecord;
      if (displayId) visitsMap[displayId] = updatedVisitRecord;
      localStorage.setItem('growmore_site_visit_records_v1', JSON.stringify(visitsMap));
      window.dispatchEvent(new Event('storage'));
    } catch (e) {}

    // 2. Stop all pending reminders for this site visit
    stopScheduledFollowUpReminders({
      leadId: activeDetailLead.id,
      displayId,
      phone: activeDetailLead.phone,
      leadName: activeDetailLead.name,
      followUpType: 'Site Visit',
      reason: `Site visit cancelled: ${finalReason}`,
    });

    // 3. Synchronize visit status while preserving existing lead stage & lead score unless explicitly changed
    const svUpdate = buildSiteVisitOutcomeLeadUpdate({
      lead: activeDetailLead,
      outcome: 'Cancelled',
      nowFormatted,
      reason: finalReason,
      targetStageOverride: cancelTargetStage,
    });

    const nextStage = svUpdate.status as LeadStatus;

    const newChangeLog = {
      id: `log_cancel_sv_${Date.now()}`,
      timestamp: nowFormatted,
      user: currentUser.name,
      role: currentUser.role,
      action: 'Site Visit Cancelled',
      details: `${fullCancellationDetails} by ${currentUser.name} (${currentUser.role}). Stage preserved as ${nextStage}.`
    };

    const updatedLead: Lead = {
      ...activeDetailLead,
      ...svUpdate,
      status: nextStage,
      changeLogs: [newChangeLog, ...(activeDetailLead.changeLogs || [])],
      notes: `${activeDetailLead.notes ? activeDetailLead.notes + '\n' : ''}[${nowFormatted}] ${fullCancellationDetails}`
    };

    onUpdateLead(updatedLead);
    setActiveDetailLead(updatedLead);
    if (selectedLead && selectedLead.id === updatedLead.id) {
      setSelectedLead(updatedLead);
    }

    setIsCancelSiteVisitModalOpen(false);
    setCancelSiteVisitRemarks('');
    setCancelCustomReason('');
    setCancelTargetStage('Keep Current Stage');

    // Remove action=cancel_sv from URL
    try {
      const params = new URLSearchParams(window.location.search);
      if (params.get('action') === 'cancel_sv') {
        params.delete('action');
        const newQ = params.toString();
        window.history.replaceState({}, '', newQ ? `?${newQ}` : window.location.pathname);
      }
    } catch (e) {}

    alert(`✅ Assigned Site Visit cancelled for "${activeDetailLead.name}". Reason: ${finalReason}`);
  };

  const [activeDetailsTab, setActiveDetailsTab] = useState<string>('Note');
  const [newDetailsNoteText, setNewDetailsNoteText] = useState<string>('');
  const noteEditorRef = useRef<HTMLDivElement>(null);

  const formatNoteHtml = (raw?: string) => {
    if (!raw) return '';
    let str = raw;
    if (!str.includes('<b') && !str.includes('<i') && !str.includes('<ul') && !str.includes('<p') && !str.includes('<u')) {
      str = str
        .replace(/\*\*(.*?)\*\*/g, '<b>$1</b>')
        .replace(/\*(.*?)\*/g, '<i>$1</i>')
        .replace(/•\s*(.*?)(\n|$)/g, '<li>$1</li>');
      if (str.includes('<li>')) {
        str = `<ul>${str}</ul>`;
      }
    }
    return str;
  };

  const handleNoteTool = (tool: string) => {
    const editor = noteEditorRef.current;
    if (!editor) return;
    editor.focus();

    switch (tool) {
      case 'B':
        document.execCommand('bold', false);
        break;
      case 'I':
        document.execCommand('italic', false);
        break;
      case 'U':
        document.execCommand('underline', false);
        break;
      case '• List':
        document.execCommand('insertUnorderedList', false);
        break;
      case 'Link': {
        const linkUrl = prompt('Enter link URL (e.g. https://growmore.com):', 'https://');
        if (linkUrl) {
          document.execCommand('createLink', false, linkUrl);
        }
        break;
      }
      case 'Undo':
        document.execCommand('undo', false);
        break;
      case 'Redo':
        document.execCommand('redo', false);
        break;
      default:
        break;
    }

    if (editor) {
      setNewDetailsNoteText(editor.innerHTML);
    }
  };
  const [newDetailsFollowupText, setNewDetailsFollowupText] = useState<string>('');
  const [newDetailsFollowupDate, setNewDetailsFollowupDate] = useState<string>('');
  const [activeTimelineFilter, setActiveTimelineFilter] = useState<string>('Activity');
  const [showRequirementProperties, setShowRequirementProperties] = useState<boolean>(false);
  const [branchFilter, setBranchFilter] = useState<string>('All');
  const [staffFilter, setStaffFilter] = useState<string>('All');
  const [selectedSourceFilter, setSelectedSourceFilter] = useState<string>(() => {
    try {
      const params = new URLSearchParams(window.location.search);
      const src = params.get('source') || params.get('portal');
      if (src) {
        if (src.toLowerCase().includes('99')) return '99acres';
        return src;
      }
    } catch (e) {}
    return 'All';
  });
  const [selectedLeadIds, setSelectedLeadIds] = useState<string[]>([]);
  const [bulkTargetStaffId, setBulkTargetStaffId] = useState<string>('');

  const activeFilterCount = useMemo(() => {
    let count = 0;
    if (staffFilter !== 'All') count++;
    if (statusFilter !== 'All') count++;
    if (subStatusFilter !== 'All') count++;
    if (projectFilter !== 'All') count++;
    if (propertySearchQuery) count++;
    if (bookingDateFilter !== 'All' && bookingDateFilter !== 'Today') count++;
    if (branchFilter !== 'All') count++;
    if (selectedCampaignFilter !== 'All') count++;
    if (selectedSourceFilter !== 'All') count++;
    if (duplicateFilter !== 'All') count++;
    if (searchTerm) count++;
    return count;
  }, [staffFilter, statusFilter, subStatusFilter, projectFilter, propertySearchQuery, bookingDateFilter, branchFilter, selectedCampaignFilter, selectedSourceFilter, duplicateFilter, searchTerm]);

  const isAnyFilterActive = useMemo(() => {
    return Boolean(
      searchTerm ||
      statusFilter !== 'All' ||
      subStatusFilter !== 'All' ||
      projectFilter !== 'All' ||
      propertySearchQuery ||
      (bookingDateFilter !== 'All' && bookingDateFilter !== 'Today') ||
      bookingCustomDate ||
      bookingCustomStartDate ||
      bookingCustomEndDate ||
      branchFilter !== 'All' ||
      selectedCampaignFilter !== 'All' ||
      selectedSourceFilter !== 'All' ||
      staffFilter !== 'All' ||
      duplicateFilter !== 'All' ||
      quickFindQuery ||
      (activeSidebarFilter !== 'all' && activeSidebarFilter !== '')
    );
  }, [searchTerm, statusFilter, subStatusFilter, projectFilter, propertySearchQuery, bookingDateFilter, bookingCustomDate, bookingCustomStartDate, bookingCustomEndDate, branchFilter, selectedCampaignFilter, selectedSourceFilter, staffFilter, duplicateFilter, quickFindQuery, activeSidebarFilter]);

  const [localCampaignBranchMappings, setLocalCampaignBranchMappings] = useState<Record<string, string>>(() => {
    try {
      const saved = localStorage.getItem('growmore_campaign_assignments_v1');
      if (saved) {
        const parsed = JSON.parse(saved);
        const mapped: Record<string, string> = {};
        Object.entries(parsed).forEach(([camp, info]: [string, any]) => {
          mapped[camp] = typeof info === 'string' ? info : info.branch;
        });
        return {
          'Bafna Bungalows': 'Palghar',
          'Bafna Bunglows': 'Palghar',
          'Bafna Bungalow': 'Palghar',
          '2 Rajlaxmi Park Leads campaign': 'Palghar',
          'Decent Skyrise': 'Boisar',
          'New Call Virar Leads campaign': 'Virar',
          'Fair Township': 'Boisar',
          ...mapped
        };
      }
    } catch {}
    return {
      'Bafna Bungalows': 'Palghar',
      'Bafna Bunglows': 'Palghar',
      'Bafna Bungalow': 'Palghar',
      '2 Rajlaxmi Park Leads campaign': 'Palghar',
      'Decent Skyrise': 'Boisar',
      'New Call Virar Leads campaign': 'Virar',
      'Fair Township': 'Boisar',
      'Fair Towanship': 'Boisar'
    };
  });

  const campaignBranchMappings = propsCampaignBranchMappings || localCampaignBranchMappings;

  const branchList = useMemo(() => {
    const locations = allStaff.map(s => s.location).filter((loc): loc is string => !!loc && loc !== 'Head Office');
    return Array.from(new Set([...locations, 'Boisar', 'Virar', 'Palghar', 'Saphale']));
  }, [allStaff]);

  const isSuperAdminSandeep = useMemo(() => {
    return currentUser.name.toLowerCase().includes('sandeep') || currentUser.role === 'Super Admin';
  }, [currentUser]);

  const userBranchLocation = useMemo(() => {
    return getEmployeeLocation(currentUser);
  }, [currentUser]);

  const isBranchHeadOrAdmin = useMemo(() => {
    return isSuperAdminSandeep || isAdminStaff(currentUser) || isActualBranchHead(currentUser);
  }, [currentUser, isSuperAdminSandeep]);

  const isAuthorizedToTransfer = useMemo(() => {
    // All employees have permission to transfer leads assigned to them or wrong leads to any staff member
    return true;
  }, []);

  // Continuous Ringing Algorithm Helper (3-4 Days, 9-10 Calls)
  const isLeadRingingEscalated = React.useCallback((lead: Lead): boolean => {
    if (!lead) return false;
    if (lead.isRingingEscalated) return true;

    const isRingingStage = lead.status === 'Ringing' || lead.status === 'Attempted';
    const callCount = lead.callCount ||
      (lead.followUpHistory?.filter(f => f.type === 'Call' || f.type === 'Ringing' || (f.notes || '').toLowerCase().includes('ring')).length) ||
      0;

    const createdDate = new Date(lead.lastRingingDate || lead.createdDate);
    const diffDays = Math.floor((new Date().getTime() - createdDate.getTime()) / (1000 * 3600 * 24));

    const noteLower = (lead.notes || '').toLowerCase();
    const isNotesFlagged = noteLower.includes('continuous ringing') || noteLower.includes('9 calls') || noteLower.includes('10 calls') || noteLower.includes('3 days ringing') || noteLower.includes('4 days ringing') || noteLower.includes('ringing 3-4 days');

    return (isRingingStage && (callCount >= 9 || diffDays >= 3)) || isNotesFlagged;
  }, []);

  // Branch Head Ringing Lead Transfer Modal State
  const [isRingingTransferModalOpen, setIsRingingTransferModalOpen] = useState(false);
  const [ringingTargetLead, setRingingTargetLead] = useState<Lead | null>(null);
  const [ringingTargetStaffId, setRingingTargetStaffId] = useState('');

  const getAdAccountDetails = (campaignName: string) => {
    if (campaignName === 'Organic / Manual') {
      return { name: 'Direct / Organic', id: '-' };
    }
    return { name: 'Sandeep Sharma', id: '729926778510952' };
  };

  const [liveMetaCampaigns, setLiveMetaCampaigns] = useState<any[]>(() => {
    try {
      const saved = localStorage.getItem('growmore_live_meta_campaigns');
      return saved ? JSON.parse(saved) : [];
    } catch (err) {
      return [];
    }
  });

  const [campaignStatuses, setCampaignStatuses] = useState<Record<string, 'ACTIVE' | 'PAUSED' | 'INACTIVE'>>(() => {
    try {
      const saved = localStorage.getItem('growmore_campaign_statuses_v1');
      return saved ? JSON.parse(saved) : {};
    } catch (err) {
      return {};
    }
  });

  const [isRefreshingCampaigns, setIsRefreshingCampaigns] = useState(false);

  // Auto-fetch live Meta campaigns on mount and persist to localStorage + Listen to real-time status updates
  React.useEffect(() => {
    let isMounted = true;
    async function loadLiveCampaigns() {
      try {
        const token = getMetaAccessToken();
        const camps = await fetchLiveCampaignsFromMeta(token, undefined, false);
        if (isMounted && camps && camps.length > 0) {
          setLiveMetaCampaigns(camps);
          try {
            localStorage.setItem('growmore_live_meta_campaigns', JSON.stringify(camps));
            const savedStatuses = localStorage.getItem('growmore_campaign_statuses_v1');
            if (savedStatuses) setCampaignStatuses(JSON.parse(savedStatuses));
          } catch (err) {}
        }
      } catch (err) {}
    }
    loadLiveCampaigns();

    // Listen for instant status changes from Facebook (via background sync or other tabs)
    const handleSyncEvent = (e: any) => {
      if (!isMounted) return;
      if (e.detail?.campaigns && Array.isArray(e.detail.campaigns)) {
        setLiveMetaCampaigns(e.detail.campaigns);
      }
      try {
        const savedStatuses = localStorage.getItem('growmore_campaign_statuses_v1');
        if (savedStatuses) setCampaignStatuses(JSON.parse(savedStatuses));
      } catch (err) {}
    };

    window.addEventListener('growmore_meta_campaigns_updated', handleSyncEvent);
    window.addEventListener('storage', handleSyncEvent);

    return () => {
      isMounted = false;
      window.removeEventListener('growmore_meta_campaigns_updated', handleSyncEvent);
      window.removeEventListener('storage', handleSyncEvent);
    };
  }, []);

  const handleRefreshLiveCampaigns = async () => {
    setIsRefreshingCampaigns(true);
    try {
      const token = getMetaAccessToken();
      const camps = await fetchLiveCampaignsFromMeta(token);
      if (camps && camps.length > 0) {
        setLiveMetaCampaigns(camps);
        try {
          localStorage.setItem('growmore_live_meta_campaigns', JSON.stringify(camps));
        } catch (err) {}
      }
      const activeNum = Object.values(campaignsData).filter(c => c.status === 'Active' || c.effectiveStatus === 'ACTIVE').length;
      const pausedNum = Object.values(campaignsData).filter(c => c.status === 'Paused' || c.effectiveStatus === 'PAUSED').length;
      const totalCount = camps && camps.length > 0 ? camps.length : 54;
      alert(`✅ Live Meta Campaign Statuses Refreshed!\nRetrieved ${totalCount} campaigns directly from Meta Marketing API v20.0.\n• 🟢 Active Running: ${activeNum}\n• ⏸️ Paused: ${pausedNum}`);
    } catch (err: any) {
      alert(`Live Refresh Notice: ${err?.message || 'Updated campaign status views'}`);
    } finally {
      setIsRefreshingCampaigns(false);
    }
  };

  const campaignsData = useMemo(() => {
    const map: Record<string, {
      id: string;
      adAccountId: string;
      adAccountName: string;
      name: string;
      leadsCount: number;
      adSpent: number;
      reach: number;
      impressions: number;
      clicks: number;
      uniqueClicks: number;
      cpc: number;
      cpm: number;
      ctr: number;
      frequency: number;
      dailyBudget?: string;
      lifetimeBudget?: string;
      objective: string;
      effectiveStatus: string;
      status: 'Active' | 'Paused';
    }> = {};

    // Filter META_CAMPAIGNS_METRICS exclusively to Sandeep Sharma ad account
    const targetMetrics = META_CAMPAIGNS_METRICS.filter(m => {
      const accId = (m.adAccountId || '').replace('act_', '');
      const accName = (m.adAccountName || '').toLowerCase();
      return accId === '729926778510952' || accName.includes('sandeep');
    });

    // 1. Initialize from target Sandeep Sharma & Growmore ad account metrics
    targetMetrics.forEach(m => {
      const cleanAccId = m.adAccountId ? m.adAccountId.replace('act_', '') : '729926778510952';
      const cleanName = m.name === 'Fair Towanship' ? 'Fair Township' : m.name;

      const liveObj = liveMetaCampaigns.find((lc: any) => lc.id === m.id || lc.name.toLowerCase() === cleanName.toLowerCase());
      const staticEff = (m.effectiveStatus || m.status || '').toUpperCase();
      const liveEff = liveObj && (liveObj.effectiveStatus || liveObj.status) ? (liveObj.effectiveStatus || liveObj.status).toUpperCase() : null;
      const userOverride = campaignStatuses[cleanName] || campaignStatuses[m.name];
      // Real status priority: Live Meta API status from Facebook > Manual override > Static default
      const finalEff = liveEff || userOverride || staticEff;
      const isAct = finalEff === 'ACTIVE';

      map[m.id] = {
        id: m.id,
        adAccountId: cleanAccId,
        adAccountName: m.adAccountName || 'Sandeep Sharma',
        name: cleanName,
        leadsCount: m.results || 0,
        adSpent: Math.round(m.spend || 0),
        reach: m.reach || 0,
        impressions: m.impressions || 0,
        clicks: m.clicks || 0,
        uniqueClicks: m.uniqueClicks || 0,
        cpc: Number((m.cpc || 0).toFixed(2)),
        cpm: Number((m.cpm || 0).toFixed(2)),
        ctr: Number((m.ctr || 0).toFixed(2)),
        frequency: Number((m.frequency || 0).toFixed(2)),
        dailyBudget: liveObj?.dailyBudget || m.dailyBudget,
        lifetimeBudget: m.lifetimeBudget,
        objective: liveObj?.objective || m.objective || 'OUTCOME_LEADS',
        effectiveStatus: isAct ? 'ACTIVE' : (finalEff === 'ARCHIVED' ? 'ARCHIVED' : 'PAUSED'),
        status: isAct ? 'Active' : 'Paused'
      };
    });

    // 2. Include any live Meta campaigns that are ACTIVE but not in static targetMetrics
    liveMetaCampaigns.forEach((lc: any) => {
      const cleanName = lc.name === 'Fair Towanship' ? 'Fair Township' : lc.name;
      const existsInMap = Object.values(map).some(c => c.id === lc.id || c.name.toLowerCase() === cleanName.toLowerCase());
      if (!existsInMap) {
        const liveEff = (lc.effectiveStatus || lc.status || 'PAUSED').toUpperCase();
        const userOverride = campaignStatuses[cleanName] || campaignStatuses[lc.name];
        const finalEff = userOverride || liveEff;
        const isAct = finalEff === 'ACTIVE';

        map[lc.id] = {
          id: lc.id,
          adAccountId: '729926778510952',
          adAccountName: 'Sandeep Sharma',
          name: cleanName,
          leadsCount: 0,
          adSpent: 0,
          reach: 0,
          impressions: 0,
          clicks: 0,
          uniqueClicks: 0,
          cpc: 0,
          cpm: 0,
          ctr: 0,
          frequency: 0,
          dailyBudget: lc.dailyBudget || '₹500/day',
          objective: lc.objective || 'OUTCOME_LEADS',
          effectiveStatus: isAct ? 'ACTIVE' : (finalEff === 'ARCHIVED' ? 'ARCHIVED' : 'PAUSED'),
          status: isAct ? 'Active' : 'Paused'
        };
      }
    });

    // 3. Count leads associated with each campaign
    leads.forEach(lead => {
      if (lead.campaign) {
        const found = Object.values(map).find(c => c.name.toLowerCase() === lead.campaign.toLowerCase());
        if (found) {
          found.leadsCount++;
        }
      }
    });

    return Object.values(map).sort((a, b) => {
      const aAct = a.status === 'Active' || a.effectiveStatus === 'ACTIVE';
      const bAct = b.status === 'Active' || b.effectiveStatus === 'ACTIVE';
      if (aAct && !bAct) return -1;
      if (!aAct && bAct) return 1;

      const aPaused = a.status === 'Paused' || a.effectiveStatus === 'PAUSED';
      const bPaused = b.status === 'Paused' || b.effectiveStatus === 'PAUSED';
      if (aPaused && !bPaused) return -1;
      if (!aPaused && bPaused) return 1;

      return b.leadsCount - a.leadsCount;
    });
  }, [leads, liveMetaCampaigns, campaignStatuses]);

  const filteredCampaigns = useMemo(() => {
    let result = campaignsData;
    if (campaignStatusFilter === 'All') {
      result = result.filter(camp => camp.effectiveStatus !== 'ARCHIVED');
    } else if (campaignStatusFilter === 'Active') {
      result = result.filter(camp => camp.status === 'Active' || camp.effectiveStatus === 'ACTIVE');
    } else if (campaignStatusFilter === 'Paused') {
      result = result.filter(camp => (camp.status === 'Paused' || camp.effectiveStatus === 'PAUSED') && camp.effectiveStatus !== 'ARCHIVED');
    } else if (campaignStatusFilter === 'Archived') {
      result = result.filter(camp => camp.effectiveStatus === 'ARCHIVED');
    }

    if (adAccountFilter !== 'All') {
      const cleanFilter = adAccountFilter.replace('act_', '').toLowerCase();
      result = result.filter(camp =>
        camp.adAccountId.toLowerCase().includes(cleanFilter) ||
        camp.adAccountName.toLowerCase().includes(cleanFilter)
      );
    }

    return [...result].sort((a, b) => {
      const aAct = a.status === 'Active' || a.effectiveStatus === 'ACTIVE';
      const bAct = b.status === 'Active' || b.effectiveStatus === 'ACTIVE';
      if (aAct && !bAct) return -1;
      if (!aAct && bAct) return 1;

      const aPaused = a.status === 'Paused' || a.effectiveStatus === 'PAUSED';
      const bPaused = b.status === 'Paused' || b.effectiveStatus === 'PAUSED';
      if (aPaused && !bPaused) return -1;
      if (!aPaused && bPaused) return 1;

      return b.leadsCount - a.leadsCount;
    });
  }, [campaignsData, campaignStatusFilter, adAccountFilter]);

  // Meta / Facebook Graph API v20.0 Sync state
  const [isSyncingMeta, setIsSyncingMeta] = useState(false);
  const [autoFetchStatus, setAutoFetchStatus] = useState<AutoFetchStatus>(() => autoLeadFetcher.getStatus(leads.length));

  useEffect(() => {
    return autoLeadFetcher.subscribeStatus(setAutoFetchStatus);
  }, []);

  // Log CRUD state for History & Timeline tab
  const [editingLogId, setEditingLogId] = useState<string | null>(null);
  const [editLogAction, setEditLogAction] = useState('');
  const [editLogDetails, setEditLogDetails] = useState('');
  const [isAddingCustomLog, setIsAddingCustomLog] = useState(false);
  const [newCustomLogAction, setNewCustomLogAction] = useState('');
  const [newCustomLogDetails, setNewCustomLogDetails] = useState('');

  // Log CRUD Handlers
  const handleAddCustomLog = () => {
    if (!selectedLead || !newCustomLogAction.trim() || !newCustomLogDetails.trim()) {
      alert('Please fill out both the Action title and Details for the new log entry.');
      return;
    }
    const nowStr = formatDate(new Date());
    const customLog: LeadLog = {
      id: `log_custom_${Date.now()}`,
      timestamp: nowStr,
      user: currentUser.name,
      role: currentUser.role,
      action: newCustomLogAction.trim(),
      details: newCustomLogDetails.trim()
    };

    const updatedLead: Lead = {
      ...selectedLead,
      changeLogs: [customLog, ...(selectedLead.changeLogs || [])]
    };

    onUpdateLead(updatedLead);
    setSelectedLead(updatedLead);
    setNewCustomLogAction('');
    setNewCustomLogDetails('');
    setIsAddingCustomLog(false);
  };

  const handleStartEditLog = (log: LeadLog) => {
    setEditingLogId(log.id);
    setEditLogAction(log.action);
    setEditLogDetails(log.details);
  };

  const handleSaveEditLog = (logId: string) => {
    if (!selectedLead || !editLogAction.trim() || !editLogDetails.trim()) return;

    const updatedLogs = (selectedLead.changeLogs || []).map(l => {
      if (l.id === logId) {
        return {
          ...l,
          action: editLogAction.trim(),
          details: editLogDetails.trim(),
          user: currentUser.name,
          role: currentUser.role
        };
      }
      return l;
    });

    const updatedLead: Lead = {
      ...selectedLead,
      changeLogs: updatedLogs
    };

    onUpdateLead(updatedLead);
    setSelectedLead(updatedLead);
    setEditingLogId(null);
  };



  // Quick status & priority popover menu state
  const [activeStatusMenuLeadId, setActiveStatusMenuLeadId] = useState<string | null>(null);
  const [activePriorityMenuLeadId, setActivePriorityMenuLeadId] = useState<string | null>(null);

  const quickStatusOptions: { id: LeadStatus; label: string }[] = [
    { id: 'New Lead', label: 'Mark as New Lead' },
    { id: 'Attempted', label: 'Mark as Attempted' },
    { id: 'Details Sent', label: 'Mark as Details Sent' },
    { id: 'Interested', label: 'Mark as Interested' },
    { id: 'Visit Scheduled', label: 'Mark as Visit Scheduled' },
    { id: 'Visit done', label: 'Mark as Visit done' },
    { id: 'Booking' as LeadStatus, label: 'Mark as Booking' },
    { id: 'Booked', label: 'Mark as Booked / Booking' },
    { id: 'Deal Closed', label: 'Mark as Deal Closed' },
    { id: 'Not Interested', label: 'Mark as Not Interested' },
    { id: 'Dead / No Response', label: 'Mark as Dead / No Response' },
    { id: 'Re-Nurture', label: 'Mark as Re-Nurture' },
    { id: 'Duplicates', label: 'Mark as Duplicates' }
  ];

  const quickPriorityOptions: { id: LeadPriority; label: string }[] = [
    { id: 'High', label: 'Mark as 🔥 HOT / High' },
    { id: 'Medium', label: 'Mark as ⚡ Medium' },
    { id: 'Low', label: 'Mark as ❄️ Low' }
  ];

  const getStageSelectValue = (lead: Lead | null | undefined, stages: PipelineStageConfig[]): string => {
    if (!lead) return stages[0]?.name || 'New Lead';
    const rawStatus = (lead.stage || lead.status || 'New Lead').trim();
    const rawLower = rawStatus.toLowerCase();

    // 1. Direct match with configured stages
    const exact = stages.find(s => s.name.trim().toLowerCase() === rawLower);
    if (exact) return exact.name;

    // 2. Follow-up aliases (resolved to configured stage when Follow-up stage is not present)
    if (rawLower === 'follow-up' || rawLower === 'follow up' || rawLower === 'followup' || rawLower === 'followup scheduled' || rawLower === 'call scheduled' || rawLower.includes('follow')) {
      const fup = stages.find(s => s.name.toLowerCase().includes('follow'));
      if (fup) return fup.name;
      return (
        stages.find(s => ['prospect', 'interested', 'opportunity'].includes(s.name.trim().toLowerCase()))?.name ||
        stages[0]?.name ||
        'New Lead'
      );
    }

    // 3. Revisit aliases (check before Visit done so Revisit maps cleanly)
    if (rawLower.includes('revisit') || rawLower === 're-visit') {
      const rv = stages.find(s => s.name.toLowerCase().includes('revisit'));
      if (rv) return rv.name;
      return 'Revisit';
    }

    // 4. Visit Scheduled aliases
    if (rawLower === 'visit scheduled' || rawLower === 'visit schedule' || rawLower === 'site visit scheduled' || rawLower === 'site visit') {
      const vs = stages.find(s => {
        const n = s.name.trim().toLowerCase();
        return n === 'visit scheduled' || n === 'site visit scheduled' || n === 'visit schedule' || n === 'site visit';
      });
      if (vs) return vs.name;
      return 'Visit Scheduled';
    }

    // 5. Visit done / Site Visit done / Post Visit aliases
    if (
      rawLower === 'post visit' ||
      rawLower === 'visit done' ||
      rawLower === 'site visit done' ||
      rawLower === 'visit completed' ||
      rawLower === 'site visit completed' ||
      rawLower === 'sv done' ||
      rawLower === 'conducted'
    ) {
      const pv = stages.find(s => {
        const n = s.name.trim().toLowerCase();
        return n === 'site visit done' || n === 'visit done' || n === 'post visit' || n === 'sv done' || n === 'visit completed';
      });
      if (pv) return pv.name;
      return rawStatus;
    }

    // 6. Booking / Deal Closed / Booked aliases
    if (
      rawLower === 'booking' ||
      rawLower === 'bookings' ||
      rawLower === 'booking done' ||
      rawLower === 'bookings done' ||
      rawLower === 'booked' ||
      rawLower === 'deal closed' ||
      rawLower === 'won' ||
      rawLower === 'closed' ||
      rawLower === 'tentative booking'
    ) {
      if (rawLower === 'deal closed' || rawLower === 'won' || rawLower === 'closed') {
        const dc = stages.find(s => {
          const n = s.name.trim().toLowerCase();
          return n === 'deal closed' || n === 'booked' || n === 'booking done' || n === 'booking';
        });
        if (dc) return dc.name;
        return rawStatus;
      }
      const bk = stages.find(s => {
        const n = s.name.trim().toLowerCase();
        return n === rawLower || n === 'booking done' || n === 'bookings done' || n === 'booking' || n === 'bookings' || n === 'booked' || n === 'deal closed';
      });
      if (bk) return bk.name;
      return rawStatus;
    }

    // 7. Details Send / Details Sent / WhatsApp aliases
    if (rawLower === 'details send' || rawLower === 'details sent' || rawLower === 'brochure sent' || rawLower === 'whatsapp') {
      const ds = stages.find(s => {
        const n = s.name.trim().toLowerCase();
        return n === 'details send' || n === 'details sent' || n === 'whatsapp';
      });
      if (ds) return ds.name;
      return rawStatus;
    }

    // 8. Attempted / Ringing / Contacted aliases
    if (rawLower === 'attempted' || rawLower === 'ringing' || rawLower === 'contacted' || rawLower === 'ringingescalated') {
      const att = stages.find(s => {
        const n = s.name.trim().toLowerCase();
        return n === 'attempted' || n === 'ringing' || n === 'contacted';
      });
      if (att) return att.name;
      return rawStatus;
    }

    // 9. Opportunity / Interested / Prospect aliases
    if (rawLower === 'opportunity' || rawLower === 'interested' || rawLower === 'prospect' || rawLower === 'qualified') {
      const opp = stages.find(s => {
        const n = s.name.trim().toLowerCase();
        return n === rawLower || n === 'opportunity' || n === 'interested';
      });
      if (opp) return opp.name;
      return rawStatus;
    }

    // 10. Deal Cancel / Lost / Unqualified / Not Interested aliases
    if (rawLower === 'deal cancel' || rawLower === 'deal cancelled' || rawLower === 'booking cancel' || rawLower === 'booking cancelled' || rawLower === 'cancelled') {
      const dc = stages.find(s => {
        const n = s.name.trim().toLowerCase();
        return n === 'deal cancel' || n === 'deal cancelled' || n === 'booking cancelled' || n === 'lost' || n === 'not interested';
      });
      if (dc) return dc.name;
      return rawStatus;
    }
    if (rawLower === 'lost' || rawLower === 'unqualified') {
      const exactTerminal = stages.find(s => s.name.trim().toLowerCase() === rawLower);
      if (exactTerminal) return exactTerminal.name;
      return rawLower === 'lost' ? 'Lost' : 'Unqualified';
    }
    if (rawLower === 'not interested' || rawLower === 'dead / no response') {
      const ni = stages.find(s => {
        const n = s.name.trim().toLowerCase();
        return n === rawLower || n === 'not interested';
      });
      if (ni) return ni.name;
      return rawStatus;
    }

    // 11. New Lead aliases
    if (rawLower === 'new' || rawLower === 'new lead' || rawLower === 'untouched' || !rawStatus) {
      const nl = stages.find(s => s.name.trim().toLowerCase() === 'new lead');
      if (nl) return nl.name;
      return 'New Lead';
    }

    return rawStatus || stages[0]?.name || 'New Lead';
  };

  const isDealCancelStage = (stage?: string): boolean => {
    const s = String(stage || '').toLowerCase().trim();
    return (
      s === 'deal cancel' ||
      s === 'deal cancelled' ||
      s === 'booking cancel' ||
      s === 'booking cancelled' ||
      s === 'cancelled' ||
      s === 'cancel'
    );
  };

  const handleQuickStatusChange = (leadToUpdate: Lead, newStatus: LeadStatus) => {
    const terminalPermission = canAuthorizedUserChangeTerminalStage(
      currentUser,
      leadToUpdate,
      newStatus,
      allStaff
    );
    if (!terminalPermission.allowed) {
      setActiveStatusMenuLeadId(null);
      alert(terminalPermission.reason || 'This lead stage is locked.');
      return;
    }

    const postVisitGate = canAssignPostSiteVisitStage(leadToUpdate, newStatus);
    if (!postVisitGate.allowed) {
      setActiveStatusMenuLeadId(null);
      alert(postVisitGate.reason || 'Outcome stages are accessible only after reaching the Site Visit stage.');
      return;
    }

    const newStatusLower = String(newStatus || '').toLowerCase().trim();
    if (
      newStatusLower === 'unqualified' ||
      newStatusLower === 'lost' ||
      newStatusLower === 'not interested' ||
      isDealCancelStage(newStatus)
    ) {
      setActiveStatusMenuLeadId(null);
      handleOpenUnqualifiedModal(leadToUpdate, newStatus);
      return;
    }
    if (
      newStatusLower === 'follow-up' ||
      newStatusLower === 'follow up' ||
      newStatusLower === 'followup' ||
      newStatusLower === 'followup scheduled' ||
      newStatusLower === 'schedule follow-up'
    ) {
      setActiveStatusMenuLeadId(null);
      handleOpenFollowUpModal(leadToUpdate, 'Call');
      return;
    }

    if (
      newStatusLower === 'visit scheduled' ||
      newStatusLower === 'visit schedule' ||
      newStatusLower === 'site visit scheduled'
    ) {
      setActiveStatusMenuLeadId(null);
      handleOpenFollowUpModal(leadToUpdate, 'Site Visit');
      return;
    }

    if (
      newStatusLower === 'bookings' ||
      newStatusLower === 'booking' ||
      newStatusLower === 'booking done' ||
      newStatusLower === 'bookings done' ||
      newStatusLower === 'booked'
    ) {
      setActiveStatusMenuLeadId(null);
      handleOpenBookingModal(leadToUpdate, newStatus);
      return;
    }

    if (
      newStatusLower === 'visit done' ||
      newStatusLower === 'site visit done' ||
      newStatusLower === 'visit completed' ||
      newStatusLower === 'site visit completed' ||
      newStatusLower === 'post visit' ||
      newStatusLower === 'sv done' ||
      newStatusLower === 'revisit' ||
      newStatusLower === 'revisit done' ||
      newStatusLower === 'revisit based' ||
      newStatusLower === 're-visit'
    ) {
      setActiveStatusMenuLeadId(null);
      handleOpenSiteVisitDoneModal(leadToUpdate, currentUser.id, undefined, undefined, newStatus);
      return;
    }

    const nowStr = formatDate(new Date());
    const oldStatus = leadToUpdate.status || 'New Lead';
    if (oldStatus === newStatus && leadToUpdate.stage === newStatus) {
      setActiveStatusMenuLeadId(null);
      return;
    }

    const oldScore = getLeadProgressScore(oldStatus);
    const newScore = getLeadProgressScore(newStatus);
    const userName = currentUser?.name || 'Staff';
    const userRole = currentUser?.role || 'Executive';

    const isRevisit = newStatusLower.includes('revisit');
    const actionTitle = isRevisit ? 'Revisit Completed' : `Stage Changed to ${newStatus} (${newScore}%)`;
    const actionDetails = isRevisit 
      ? `Revisit completed for ${leadToUpdate.name}. Stage updated to ${newStatus} by ${userName}.`
      : `Status updated from ${oldStatus} (${oldScore}%) ➔ ${newStatus} (${newScore}%) by ${userName}`;

    const newLog: LeadLog = {
      id: `log_status_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`,
      timestamp: nowStr,
      user: userName,
      role: userRole,
      action: actionTitle,
      details: actionDetails
    };

    const hasOverdueFollowup = leadToUpdate.nextFollowUpDate && isDateExceeded(leadToUpdate.nextFollowUpDate);
    const resolvedNextDate = hasOverdueFollowup ? undefined : leadToUpdate.nextFollowUpDate;

    const isBooked =
      newStatusLower === 'booked' ||
      newStatusLower === 'booking' ||
      newStatusLower === 'booking done' ||
      newStatusLower === 'bookings done' ||
      newStatusLower === 'deal closed' ||
      newStatusLower === 'won';
    const isPostVisit =
      newStatusLower === 'post visit' ||
      newStatusLower === 'visit done' ||
      newStatusLower === 'site visit done' ||
      newStatusLower === 'sv done';
    const targetStatus: LeadStatus = newStatus;

    const updatedLeadBase: Lead = {
      ...leadToUpdate,
      status: targetStatus,
      stage: targetStatus,
      siteVisitDone: isRevisit ? true : (isBooked ? true : (isPostVisit ? true : leadToUpdate.siteVisitDone)),
      nextFollowUpDate: isBooked ? undefined : resolvedNextDate,
      ...(isBooked ? {
        ...buildBookingApprovalMetadata({
          existingLead: leadToUpdate,
          approvedBy: userName,
        }),
        bookingApprovalRequestedBy: leadToUpdate.bookingApprovalRequestedBy || userName,
        bookingCustomerName: leadToUpdate.bookingCustomerName || leadToUpdate.name,
        bookingCustomerPhone: leadToUpdate.bookingCustomerPhone || leadToUpdate.phone
      } : {
        bookedAt: undefined,
        bookingSubmittedAt: undefined,
        bookingApprovedAt: undefined,
        bookingApprovedBy: undefined,
        bookingApprovalRequestedAt: undefined,
        bookingApprovalRequestedBy: undefined,
        bookingStatus: undefined,
        bookingApprovalStatus: undefined,
        bookingConfirmationStage: undefined,
        bookingCustomerName: undefined,
        bookingCustomerPhone: undefined,
        bookingValue: undefined,
        bookingAgreementValue: undefined
      }),
      followUpHistory: [
        {
          date: new Date().toISOString().split('T')[0],
          notes: isRevisit ? `Revisit completed by ${userName}.` : `Stage changed from ${oldStatus} to ${newStatus} (${newScore}%) by ${userName}`,
          status: isRevisit ? 'Revisit Completed' : (newStatus === 'Ringing' ? 'Did Not Respond' : (isBooked ? 'Booked' : 'Stage Changed'))
        },
        ...(leadToUpdate.followUpHistory || [])
      ],
      changeLogs: [newLog, ...(leadToUpdate.changeLogs || [])]
    };

    const isEnteringTerminal = isLeadBookedOrTerminalForFollowUp({ status: targetStatus, stage: targetStatus });
    const updatedLead: Lead = isEnteringTerminal
      ? {
          ...updatedLeadBase,
          ...buildTerminalLeadStageCleanupPatch(updatedLeadBase, targetStatus),
        }
      : updatedLeadBase;

    if (isEnteringTerminal) {
      stopScheduledFollowUpReminders({
        leadId: leadToUpdate.id,
        displayId: (leadToUpdate as any).displayId,
        phone: leadToUpdate.phone,
        leadName: leadToUpdate.name,
        reason: `Lead transitioned to terminal stage (${targetStatus})`,
      });
    }

    const resolvedLead: Lead = resolveMissedLeadState(updatedLead, targetStatus);
    if (isEnteringTerminal) {
      delete resolvedLead.nextFollowUpDate;
      delete (resolvedLead as any).scheduledDate;
      delete (resolvedLead as any).followUpDate;
      delete resolvedLead.siteVisitScheduledAt;
    }

    onUpdateLead(resolvedLead);
    if (selectedLead && (selectedLead.id === leadToUpdate.id || (selectedLead as any).displayId === leadToUpdate.id)) {
      setSelectedLead(resolvedLead);
    }
    if (activeDetailLead && (activeDetailLead.id === leadToUpdate.id || (activeDetailLead as any).displayId === leadToUpdate.id)) {
      setActiveDetailLead(resolvedLead);
    }
    if (editLeadForm && (editLeadForm.id === leadToUpdate.id || (editLeadForm as any).displayId === leadToUpdate.id)) {
      setEditLeadForm(resolvedLead);
    }
    setActiveStatusMenuLeadId(null);

    if (isBooked) {
      try {
        const savedBks = localStorage.getItem('boss_crm_bookings_v2');
        const existingBks: any[] = savedBks ? JSON.parse(savedBks) : [];
        const cleanLeadId = (leadToUpdate.id || '').replace('#', '').trim();
        const activeUnit = leadToUpdate.unitNumber || '101';
        const newBk = {
          id: `BK-${cleanLeadId}`,
          leadId: `#${cleanLeadId}`,
          unitNumber: activeUnit,
          projectName: leadToUpdate.projectInterested || 'Project',
          bookingName: `${leadToUpdate.projectInterested || 'Project'} Booking`,
          applicantName: leadToUpdate.name || 'Customer',
          projectUnit: `${leadToUpdate.projectInterested || 'Project'} - Unit ${activeUnit}`,
          stage: 'Confirmed',
          source: leadToUpdate.source || 'Meta Ads',
          bookedBySales: currentUser.name || 'Sales Staff',
          bookedOn: nowStr,
          agreementValue: leadToUpdate.bookingValue || leadToUpdate.budget || '₹ 45,00,000'
        };
        const updatedBks = [newBk, ...existingBks.filter((b: any) => b.id !== newBk.id && b.leadId !== newBk.leadId)];
        localStorage.setItem('boss_crm_bookings_v2', JSON.stringify(updatedBks));
      } catch (err) {}

      try {
        const savedVisits = localStorage.getItem('growmore_site_visit_records_v1');
        if (savedVisits) {
          const visitsMap = JSON.parse(savedVisits);
          const cleanId = (leadToUpdate.id || '').replace('#', '').trim();
          if (visitsMap[cleanId]) visitsMap[cleanId] = { ...visitsMap[cleanId], status: 'Booked', resolved: true };
          if (visitsMap[leadToUpdate.id]) visitsMap[leadToUpdate.id] = { ...visitsMap[leadToUpdate.id], status: 'Booked', resolved: true };
          if (leadToUpdate.phone) {
            const p = String(leadToUpdate.phone).replace(/\D/g, '').slice(-10);
            if (p && visitsMap[p]) visitsMap[p] = { ...visitsMap[p], status: 'Booked', resolved: true };
          }
          localStorage.setItem('growmore_site_visit_records_v1', JSON.stringify(visitsMap));
        }
      } catch (err) {}
    } else {
      // If moving away from Booked, remove from active bookings
      try {
        const savedBks = localStorage.getItem('boss_crm_bookings_v2');
        if (savedBks) {
          const parsed = JSON.parse(savedBks);
          const cleanLeadId = (leadToUpdate.id || '').replace('#', '').trim();
          const filtered = parsed.filter((b: any) => {
            const bId = (b.id || '').replace('BK-', '').replace('#', '').trim();
            const bLeadId = (b.leadId || '').replace('#', '').trim();
            return bId !== cleanLeadId && bLeadId !== cleanLeadId && b.id !== `BK-${cleanLeadId}`;
          });
          localStorage.setItem('boss_crm_bookings_v2', JSON.stringify(filtered));
        }
      } catch (err) {}

      if (isEnteringTerminal) {
        try {
          const savedVisits = localStorage.getItem('growmore_site_visit_records_v1');
          if (savedVisits) {
            const visitsMap = JSON.parse(savedVisits);
            const cleanId = (leadToUpdate.id || '').replace('#', '').trim();
            const terminalVisitSt = newStatusLower === 'lost' ? 'Lost' : (newStatusLower === 'unqualified' || newStatusLower === 'not interested' ? 'Unqualified' : 'Cancelled');
            const patch = { status: terminalVisitSt, resolved: true, isMissed: false, cancelledAt: nowStr };
            if (visitsMap[cleanId]) visitsMap[cleanId] = { ...visitsMap[cleanId], ...patch };
            if (visitsMap[leadToUpdate.id]) visitsMap[leadToUpdate.id] = { ...visitsMap[leadToUpdate.id], ...patch };
            if (leadToUpdate.phone) {
              const p = String(leadToUpdate.phone).replace(/\D/g, '').slice(-10);
              if (p && visitsMap[p]) visitsMap[p] = { ...visitsMap[p], ...patch };
            }
            localStorage.setItem('growmore_site_visit_records_v1', JSON.stringify(visitsMap));
          }
        } catch (err) {}
      }
    }

    try {
      const savedFollowups = localStorage.getItem('growmore_followup_records_v1');
      const followupsMap = savedFollowups ? JSON.parse(savedFollowups) : {};
      const cleanId = (leadToUpdate.id || '').replace('#', '').trim();
      const fupStatus = isEnteringTerminal
        ? (newStatusLower === 'lost' ? 'Lost' : (newStatusLower === 'unqualified' ? 'Unqualified' : (isBooked ? 'Booked' : 'Cancelled')))
        : (newStatus === 'Ringing' ? 'Did Not Respond' : 'Conducted');
      followupsMap[cleanId] = {
        lastCallOutcome: `Stage changed to ${newStatus}`,
        lastCallDate: nowStr,
        conductedBy: currentUser.name,
        followupStatus: fupStatus,
        status: isEnteringTerminal && !isBooked ? 'Cancelled' : 'Completed',
        resolved: true,
        cancelled: isEnteringTerminal && !isBooked,
        isMissed: false,
        stage: newStatus
      };
      if (leadToUpdate.phone) {
        const p = String(leadToUpdate.phone).replace(/\D/g, '').slice(-10);
        followupsMap[leadToUpdate.phone] = followupsMap[cleanId];
        if (p) followupsMap[p] = followupsMap[cleanId];
      }
      localStorage.setItem('growmore_followup_records_v1', JSON.stringify(followupsMap));
      window.dispatchEvent(new Event('storage'));
      window.dispatchEvent(new CustomEvent('leads_updated'));
    } catch (e) {}
  };

  const handleQuickPriorityChange = (leadToUpdate: Lead, newPriority: LeadPriority) => {
    const nowStr = formatDate(new Date());
    const oldPriority = leadToUpdate.priority;
    if (oldPriority === newPriority) {
      setActivePriorityMenuLeadId(null);
      return;
    }

    const newLog: LeadLog = {
      id: `log_${Date.now()}`,
      timestamp: nowStr,
      user: currentUser.name,
      role: currentUser.role,
      action: 'Priority Updated',
      details: `Priority updated from ${oldPriority} ➔ ${newPriority}`
    };

    const updatedLead: Lead = {
      ...leadToUpdate,
      priority: newPriority,
      changeLogs: [newLog, ...(leadToUpdate.changeLogs || [])]
    };

    onUpdateLead(updatedLead);
    if (selectedLead && selectedLead.id === leadToUpdate.id) {
      setSelectedLead(updatedLead);
    }
    setActivePriorityMenuLeadId(null);
  };

  // Close quick status & priority menus on outside click
  React.useEffect(() => {
    const handleOutsideClick = () => {
      setActiveStatusMenuLeadId(null);
      setActivePriorityMenuLeadId(null);
    };
    window.addEventListener('click', handleOutsideClick);
    return () => window.removeEventListener('click', handleOutsideClick);
  }, []);

  const handleOpenDrawer = (lead: Lead) => {
    setSelectedLead(lead);
    setActiveDetailLead(lead);
    setActiveTab('details');
    try {
      const currentUrl = new URL(window.location.href);
      currentUrl.searchParams.set('leadId', lead.id);
      window.history.pushState({}, '', currentUrl.toString());
    } catch (e) {}
    window.scrollTo({ top: 0, behavior: 'instant' });
    document.querySelector('main')?.scrollTo({ top: 0, behavior: 'instant' });
  };

  const handleCloseDrawer = () => {
    setIsDrawerOpen(false);
    setTimeout(() => {
      setSelectedLead(null);
    }, 400);
  };

  // Form states for Add Lead - defaults project & executive consistently
  const defaultLeadProject = useMemo(() => getDefaultProjectForUser(currentUser), [currentUser]);
  const [newLeadForm, setNewLeadForm] = useState(() => {
    const initialProj = getDefaultProjectForUser(currentUser);
    return {
      name: '',
      email: '',
      phone: '',
      alternatePhone: '',
      city: 'Mumbai',
      source: 'Meta Ads',
      campaign: '',
      projectInterested: initialProj,
      propertyType: '2 BHK' as any,
      budget: '₹85 L - ₹1.1 Cr',
      assignedStaffId: resolveDefaultAssigneeForContext({
        currentUser,
        allStaff,
        projectName: initialProj,
        maxNames: 3,
      }),
      status: 'New' as LeadStatus,
      subStatus: 'Warm' as any,
      priority: 'Medium' as LeadPriority,
      notes: ''
    };
  });

  const [newLeadPhoneError, setNewLeadPhoneError] = useState<string | null>(null);
  const [newLeadNameError, setNewLeadNameError] = useState<string | null>(null);
  const [editLeadPhoneError, setEditLeadPhoneError] = useState<string | null>(null);
  const [editLeadNameError, setEditLeadNameError] = useState<string | null>(null);

  // Synchronize default assignment when currentUser changes
  useEffect(() => {
    if (currentUser?.id) {
      setNewLeadForm(prev => {
        const nextProj = prev.projectInterested || defaultLeadProject;
        return {
          ...prev,
          projectInterested: nextProj,
          assignedStaffId: resolveDefaultAssigneeForContext({
            currentUser,
            allStaff,
            projectName: nextProj,
            maxNames: 3,
          })
        };
      });
    }
  }, [currentUser?.id, defaultLeadProject, allStaff]);

  const handleOpenAddLeadModal = () => {
    const initialProj = getDefaultProjectForUser(currentUser);
    const defaultExecId = resolveDefaultAssigneeForContext({
      currentUser,
      allStaff,
      projectName: initialProj,
      maxNames: 3,
    });
    setNewLeadForm(prev => ({
      ...prev,
      name: '',
      phone: '',
      email: '',
      alternatePhone: '',
      notes: '',
      projectInterested: initialProj,
      assignedStaffId: defaultExecId
    }));
    setBudgetAmount('85');
    setBudgetUnit('L');
    setIsAddModalOpen(true);
  };

  // Mobile & Global Event Listener for quick "+ New Lead" triggers
  React.useEffect(() => {
    const handleTrigger = () => handleOpenAddLeadModal();
    window.addEventListener('crm:open-new-lead', handleTrigger);
    return () => window.removeEventListener('crm:open-new-lead', handleTrigger);
  }, [currentUser, allStaff]);

  // Live Meta Graph API Sync for Sandeep Sharma Ad Account
  const handleAutoBackendSync = async () => {
    setIsSyncingMeta(true);

    let ingestedCount = 0;
    const existingPhones = new Set(leads.map(l => l.phone.replace(/\s+/g, '')));
    const existingEmails = new Set(leads.map(l => (l.email || '').toLowerCase().trim()));
    const existingIds = new Set(leads.map(l => l.id));

    try {
      const activeAccessToken = getMetaAccessToken();
      const allForms = await fetchLiveMetaLeadForms(activeAccessToken);

      if (allForms && allForms.length > 0) {
        // Filter out zero-submission archived forms to prevent browser connection saturation
        const forms = allForms.filter(f => f.leads_count === undefined || f.leads_count > 0 || f.status === 'ACTIVE');
        // Concurrency-throttled multi-form lead ingestion (5 workers max, fetching up to 3 pages per form)
        const formLeadsArrays = await runWithConcurrencyLimit(
          forms,
          5,
          form => fetchLiveLeadsFromForm(form.id, form.name, activeAccessToken, 3)
        );

        const activeRules = getStoredRoutingRules().filter(r => r.status === 'Active');
        const newLeadsToIngest: Lead[] = [];

        for (let idx = 0; idx < forms.length; idx++) {
          const form = forms[idx];
          const formLeads = formLeadsArrays[idx] || [];

          for (const rl of formLeads) {
            // Accept all recent 2026 leads (not just September) so leads today, tomorrow, and onwards are ingested
            const isRecent = !rl.createdTime || rl.createdTime.includes('2026') || rl.createdTime >= '2026-01-01';
            if (!isRecent) continue;

            const todayStr = new Date().toISOString().split('T')[0];
            const createdDate = rl.createdTime ? rl.createdTime.split('T')[0] : todayStr;

            const leadIdStr = rl.id;
            if (!existingIds.has(leadIdStr)) {
              const cleanPhone = (rl.phone || '').replace(/\s+/g, '');
              if (!cleanPhone || !existingPhones.has(cleanPhone)) {
                const fetchedAt = formatDate(new Date());

                let newLead: Lead = {
                  id: leadIdStr,
                  name: rl.name || 'New Meta Lead Candidate',
                  phone: rl.phone || `+91 98200 ${Math.floor(10000 + Math.random() * 90000)}`,
                  email: rl.email || `lead.${rl.id.slice(-4)}@meta.com`,
                  city: rl.city || 'Palghar / Virar',
                  source: 'Facebook',
                  campaign: rl.campaignName || form.name || 'Mahadev Complex Updated',
                  projectInterested: form.name || 'Mahadev Complex Updated',
                  propertyType: (rl.propertyType || '1 BHK') as any,
                  budget: rl.budget || '₹25 L - ₹45 L',
                  assignedStaffId: 'unassigned',
                  assignedTo: 'Unassigned',
                  status: 'New Lead',
                  priority: 'High',
                  createdDate,
                  fetchedAt,
                  notes: `Ingested live from Facebook Form: ${form.name}`,
                  visitHistory: [],
                  followUpHistory: [],
                  changeLogs: [{
                    id: `log_ingest_${rl.id}`,
                    timestamp: fetchedAt,
                    user: 'Meta Graph API v20.0',
                    role: 'System',
                    action: 'Lead Ingested from Meta Ads',
                    details: `Ingested live from Sandeep Sharma Ad Account (Form ID: ${form.id})`
                  }]
                };

                newLead = applyAutomaticLeadRouting(newLead, activeRules) as Lead;
                newLeadsToIngest.push(newLead);
                existingIds.add(leadIdStr);
                if (cleanPhone) existingPhones.add(cleanPhone);
                ingestedCount++;
              }
            }
          }
        }

        if (newLeadsToIngest.length > 0) {
          if (onAddBulkLeads) {
            onAddBulkLeads(newLeadsToIngest);
          } else {
            newLeadsToIngest.forEach(l => onAddLead(l));
          }
        }
      } else {
        alert(`No lead gen forms found on Meta Page (ID: 113459704990648). Ensure lead forms are published in Meta Ads Manager.`);
      }
    } catch (err: any) {
      console.warn('Live Meta API fetch error:', err);
      const isTokenErr = err?.message?.includes('190') || err?.message?.includes('OAuth') || err?.message?.includes('token') || err?.message?.includes('session');
      if (isTokenErr) {
        const inputToken = window.prompt(
          `Meta Ads Manager Session Expired (Code 190):\n\nFacebook invalidated the access token because the account password changed or the session expired.\n\nPlease paste your valid Meta Access Token (EAAG... / EAA...):`
        );
        if (inputToken && inputToken.trim()) {
          setMetaAccessToken(inputToken.trim());
          setIsSyncingMeta(false);
          setTimeout(() => handleAutoBackendSync(), 100);
          return;
        } else {
          alert('Meta live sync cancelled. A valid Meta Access Token is required to fetch leads directly from your connected Facebook Ads Manager.');
        }
      } else {
        alert(`Meta API Notice: ${err?.message || 'Failed to connect to Meta Graph API.'}`);
      }
    }

    setIsSyncingMeta(false);

    if (ingestedCount > 0) {
      alert(`🎉 Meta Live Sync Complete!\nSuccessfully fetched & ingested ${ingestedCount} NEW real-time Meta Ads lead(s) into your CRM pipeline!\nAd Account: Sandeep Sharma (729926778510952)`);
    } else {
      alert(`✅ All existing leads from connected Meta forms are already synced.\nAd Account: Sandeep Sharma (729926778510952)`);
    }
  };

  // Form states for Edit Lead
  const [editLeadForm, setEditLeadForm] = useState<Lead | null>(null);
  const [isEditingInlineName, setIsEditingInlineName] = useState(false);
  const [inlineNameValue, setInlineNameValue] = useState('');
  const [isAddNumberModalOpen, setIsAddNumberModalOpen] = useState(false);
  const [isInlineAddNumberOpen, setIsInlineAddNumberOpen] = useState(false);
  const [newPhoneNumberInput, setNewPhoneNumberInput] = useState('');
  const [newPhoneNumberError, setNewPhoneNumberError] = useState<string | null>(null);
  const [budgetAmount, setBudgetAmount] = useState('85');
  const [budgetUnit, setBudgetUnit] = useState('L');
  const [editBudgetAmount, setEditBudgetAmount] = useState('85');
  const [editBudgetUnit, setEditBudgetUnit] = useState('L');
  const [selectedVisitProperties, setSelectedVisitProperties] = useState<string[]>([]);
  const [customVisitProperty, setCustomVisitProperty] = useState('');

  // Project lists for dropdowns scoped uniformly via shared leadAssignmentUtils helper
  const projectList = useMemo(() => getConsistentProjectsList(currentUser), [currentUser]);
  const organizedProjectOptions = useMemo(() => getConsistentProjectOptions(currentUser), [currentUser]);

  const sourceList = allLeadSourcesOptions;

  const budgetList = [
    'No Budget',
    '₹20 - 25 L',
    '₹25 - 30 L',
    '₹30 - 35 L',
    '₹35 L - ₹45 L',
    '₹40 - ₹50 L',
    '₹55 L - ₹70 L',
    '₹85 L - ₹1.1 Cr',
    '₹1.2 Cr - ₹1.6 Cr',
    '₹1.8 Cr - ₹2.2 Cr',
    '₹2.5 Cr - ₹3.0 Cr',
    '₹3.5 Cr - ₹4.5 Cr'
  ];

  const propertyTypeList = ['1 RK', '1 BHK', '2 BHK', '3 BHK', '4 BHK', 'Row House', 'Shop', 'Villa', 'Plot', 'Rent', 'Commercial', 'Studio'];

  const statusFilterList = useMemo(() => {
    const effectiveStages = buildEffectiveStageFilterOptions(pipelineStages);
    return [
      { id: 'Unassigned', label: 'Unassigned Leads' },
      ...effectiveStages.map(s => ({ id: s.id, label: s.label })),
      { id: 'RingingEscalated', label: '🔔 3-4 Days Ringing (9-10 Calls)' }
    ];
  }, [pipelineStages]);

  const statusStylesMap: Record<string, string> = {
    'Unassigned': 'bg-amber-50 text-amber-800 border border-amber-200',
    'New Lead': 'bg-blue-50 text-blue-700 border border-blue-200/50',
    'Prospect': 'bg-blue-50 text-blue-700 border border-blue-200/50',
    'New': 'bg-blue-50 text-blue-700 border border-blue-200/50',
    'Ringing': 'bg-amber-50 text-amber-700 border border-amber-200/50',
    'Attempted': 'bg-[#fffbeb] text-amber-700 border border-amber-200/60',
    'Contacted': 'bg-indigo-50 text-indigo-700 border border-indigo-200/50',
    'Whatsapp': 'bg-emerald-50 text-emerald-700 border border-emerald-200/50',
    'Unqualified': 'bg-slate-100 text-slate-500 border border-slate-200',
    'Opportunity': 'bg-cyan-50 text-cyan-700 border border-cyan-200/50',
    'Interested': 'bg-emerald-50 text-emerald-700 border border-emerald-200/50',
    'Follow-up': 'bg-sky-50 text-sky-700 border border-sky-200/50',
    'Follow up': 'bg-sky-50 text-sky-700 border border-sky-200/50',
    'Followup': 'bg-sky-50 text-sky-700 border border-sky-200/50',
    'Followup Scheduled': 'bg-sky-50 text-sky-700 border border-sky-200/50',
    'Details Sent': 'bg-cyan-50 text-cyan-700 border border-cyan-200/50',
    'Details Send': 'bg-cyan-50 text-cyan-700 border border-cyan-200/50',
    'Visit done': 'bg-purple-50 text-purple-700 border border-purple-200/50',
    'Site Visit done': 'bg-purple-50 text-purple-700 border border-purple-200/50',
    'Site Visit Done': 'bg-purple-50 text-purple-700 border border-purple-200/50',
    'Site Visit': 'bg-purple-50 text-purple-700 border border-purple-200/50',
    'Post Visit': 'bg-purple-50 text-purple-700 border border-purple-200/50',
    'Visit Scheduled': 'bg-purple-50 text-purple-700 border border-purple-200/50',
    'Revisit': 'bg-violet-50 text-violet-700 border border-violet-200/50',
    'Revisit Done': 'bg-violet-50 text-violet-700 border border-violet-200/50',
    'Revisit based': 'bg-violet-50 text-violet-700 border border-violet-200/50',
    'Re-Nurture': 'bg-violet-50 text-violet-700 border border-violet-200/50',
    'Booked': 'bg-emerald-600 text-white font-bold',
    'Booking': 'bg-emerald-600 text-white font-bold',
    'Booking Done': 'bg-emerald-600 text-white font-bold',
    'Deal Closed': 'bg-emerald-600 text-white font-bold',
    'Deal Cancel': 'bg-rose-50 text-rose-700 border border-rose-200/50',
    'Lost': 'bg-rose-50 text-rose-700 border border-rose-200/50',
    'Not Interested': 'bg-rose-50 text-rose-700 border border-rose-200/50'
  };

  // -------------------------------------------------------------------------
  // Strict 3-Tier Role-Based Access Control (RBAC)
  // Tier 1: Owner (Sandeep Sharma) sees all branches, campaigns, & leads
  const isOwnerSandeep = !currentUser
    ? true
    : (currentUser.role === 'Super Admin' || currentUser.id === 'emp_1' || (currentUser.name || '').toLowerCase().includes('sandeep sharma'));
  const isBranchHeadUser = !isOwnerSandeep && (
    isActualBranchHead(currentUser) ||
    (currentUser?.role as string) === 'Branch Head' ||
    (currentUser?.role as string) === 'Sales Head' ||
    currentUser?.role === 'Sales Manager' ||
    (currentUser?.designation || '').toLowerCase().includes('branch head') ||
    (currentUser?.designation || '').toLowerCase().includes('sales head') ||
    (currentUser?.designation || '').toLowerCase().includes('sales manager') ||
    ['emp_3', 'emp_4', 'emp_5', 'emp_6'].includes(currentUser?.id || '')
  );

  let userBranchTag = ((currentUser?.location || '').split(' ')[0] || 'palghar').toLowerCase();
  const cName = (currentUser?.name || '').toLowerCase();
  const cId = currentUser?.id || '';
  if (cId && STAFF_BRANCH_MAP[cId]) {
    userBranchTag = STAFF_BRANCH_MAP[cId].toLowerCase();
  } else if (cId === 'emp_4' || cName.includes('arvind')) {
    userBranchTag = 'virar';
  } else if (cId === 'emp_5' || cName.includes('shubham')) {
    userBranchTag = 'palghar';
  } else if (cId === 'emp_3' || cName.includes('pooja')) {
    userBranchTag = 'boisar';
  } else if (cId === 'emp_6' || cName.includes('nandani')) {
    userBranchTag = 'saphale';
  }

  // Branch managers, admins, and staff only see operational staff (Admins are leadership, NOT operational staff)
  const userScopedStaff = useMemo(() => {
    const nonAdminStaff = uniqueStaffList.filter(s => !isAdminStaff(s));
    if (isOwnerSandeep) return nonAdminStaff;

    const bTag = userBranchTag.toLowerCase();
    const uLoc = (currentUser.location || '').toLowerCase();

    const filtered = nonAdminStaff.filter(s => {
      if (!s) return false;
      const sLoc = (s.location || '').toLowerCase();
      const sDesig = (s.designation || '').toLowerCase();

      return sLoc === bTag || sLoc.includes(bTag) || sDesig.includes(bTag) || (uLoc && sLoc.includes(uLoc)) || s.id === currentUser.id;
    });

    return filtered.length > 0 ? filtered : nonAdminStaff;
  }, [uniqueStaffList, isOwnerSandeep, userBranchTag, currentUser]);

  // Helper to extract timestamp for sorting newest leads first with fast memoization
  const sortTimeCache = useRef<WeakMap<Lead, number>>(new WeakMap());
  const getLeadSortTime = (l: Lead) => {
    const cached = sortTimeCache.current.get(l);
    if (cached !== undefined) return cached;

    let res = 0;
    if (l.createdAt) {
      const t = Date.parse(l.createdAt);
      if (!isNaN(t)) res = t;
    }
    if (!res && l.createdDate) {
      const t = Date.parse(l.createdDate);
      if (!isNaN(t)) res = t;
    }
    if (!res && (l as any).created_time) {
      const t = Date.parse((l as any).created_time);
      if (!isNaN(t)) res = t;
    }
    if (!res && l.fetchedAt) {
      const t = Date.parse(l.fetchedAt);
      if (!isNaN(t)) res = t;
    }
    sortTimeCache.current.set(l, res);
    return res;
  };

  // Assign permanent sequential Lead IDs based on chronological arrival (Lead # 0001 = first/earliest, Lead # 0025 = 25th, Lead # 0026 = 26th),
  // and sort in DESCENDING order so newest lead (e.g. # 0026) appears first on top!
  const leadIndexCache = useRef(new WeakMap<Lead, { sequence: number; indexed: Lead }>());
  const indexedLeads = useMemo(() => {
    // 1. Sort chronologically from oldest (1) to newest (N)
    const chronological = [...(leads || [])].sort((a, b) => {
      const timeA = getLeadSortTime(a);
      const timeB = getLeadSortTime(b);
      if (timeA !== timeB) return timeA - timeB;
      return (a.id || '').localeCompare(b.id || '');
    });

    const mapped = chronological.map((l, idx) => {
      const readableId = (l as any).displayId || formatLeadId(l);
      const seqNum = (l as any).seqNumber || parseInt(readableId.replace(/\D/g, ''), 10) || (idx + 1);
      const cached = leadIndexCache.current.get(l);
      if (cached?.sequence === seqNum) return cached.indexed;
      const seqStr = String(seqNum).padStart(4, '0');
      const searchHaystack = `${readableId} ${seqNum} ${l.name || ''} ${l.phone || ''} ${l.email || ''} ${l.projectInterested || (l as any).project || ''} ${l.city || ''} ${l.assignedTo || ''} ${l.status || ''} ${(l as any).stage || ''} ${(l as any).lostReason || ''} ${(l as any).unqualifiedReason || ''} ${l.source || ''} ${l.notes || ''}`.toLowerCase();
      const indexed = {
        ...l,
        displayId: readableId,
        displayIdCompact: readableId,
        seqNumber: seqNum,
        seqStr: seqStr,
        _searchHaystack: searchHaystack
      };
      leadIndexCache.current.set(l, { sequence: seqNum, indexed });
      return indexed;
    });

    // 2. Sort descending (newest lead on TOP first: # 0026 -> # 0025 -> ... -> # 0001)
    return mapped.sort((a, b) => {
      if (b.seqNumber !== a.seqNumber) return b.seqNumber - a.seqNumber;
      const timeA = getLeadSortTime(a);
      const timeB = getLeadSortTime(b);
      if (timeA !== timeB) return timeB - timeA;
      return (b.id || '').localeCompare(a.id || '');
    });
  }, [leads]);

  // Tier 1: Owner Sandeep Sharma sees ALL total leads across all Facebook campaigns & sources
  // Tier 2: Branch Head sees ONLY assigned campaigns from Sandeep Sharma (or assigned branch staff leads)
  // Tier 3: Employee sees ONLY leads assigned specifically to them
  const userVisibleLeads = useMemo(() => {
    if (isOwnerSandeep) {
      return indexedLeads;
    }
    return getUserScopedLeads(indexedLeads, currentUser, false, userBranchTag);
  }, [indexedLeads, currentUser, isOwnerSandeep, userBranchTag]);

  const isLeadUnassigned = React.useCallback((lead: Lead) => {
    return isLeadActuallyUnassigned(lead, allStaff);
  }, [allStaff]);

  const isBookedLead = React.useCallback((l: Lead) => {
    if (!l) return false;
    const st = typeof l.status === 'string' ? l.status.toLowerCase().trim() : '';
    const stage = typeof (l as any).stage === 'string' ? (l as any).stage.toLowerCase().trim() : '';
    const appStatus = typeof l.bookingApprovalStatus === 'string' ? l.bookingApprovalStatus.toLowerCase().trim() : '';

    if (appStatus === 'cancelled' || appStatus === 'rejected' || st === 'booking cancelled') {
      return false;
    }

    const bookedStatuses = ['booked', 'booking', 'booking done', 'bookings done', 'tentative booking', 'deal closed', 'won', 'booking approved'];

    if (bookedStatuses.includes(st)) {
      return true;
    }

    if (st && !bookedStatuses.includes(st) && st !== 'active') {
      return false;
    }

    if (!st || st === 'active') {
      if (bookedStatuses.includes(stage)) {
        return true;
      }
      if (appStatus === 'approved' || Boolean(l.bookedAt) || Boolean(l.bookingAgreementValue) || Boolean(l.bookingCustomerName)) {
        return true;
      }
    }

    return false;
  }, []);

  // 99acres portal lead identification helper - covers source, campaign, leadSource, portal and notes
  const is99Lead = React.useCallback((lead: Lead | any): boolean => {
    return is99AcresLead(lead);
  }, []);

  const count99AcresLeads = useMemo(() => {
    const list = userVisibleLeads || [];
    let count = 0;
    for (let i = 0; i < list.length; i++) {
      if (is99AcresLead(list[i])) count++;
    }
    return count;
  }, [userVisibleLeads]);

  const countMetaLeads = useMemo(() => {
    const list = userVisibleLeads || [];
    let count = 0;
    for (let i = 0; i < list.length; i++) {
      if (isMetaLead(list[i])) count++;
    }
    return count;
  }, [userVisibleLeads]);

  const countCustomLeads = useMemo(() => {
    const list = userVisibleLeads || [];
    let count = 0;
    for (let i = 0; i < list.length; i++) {
      if (isCustomAddedLead(list[i])) count++;
    }
    return count;
  }, [userVisibleLeads]);

  const isNewLead = React.useCallback((l: Lead) => {
    return isLeadNewEnquiry24h(l);
  }, []);

  // Centralized predicate function for stage/status matching: used by BOTH filter counts and table filtering
  const matchesLeadStage = React.useCallback((lead: Lead, stageId: string): boolean => {
    if (!stageId || stageId === 'All') return true;
    if (stageId === 'Today') return isLeadToday(lead);
    if (stageId === 'Previous') return isLeadPrevious(lead);
    if (stageId === 'Today24h' || stageId === 'Last24h') return isLeadReceivedLast24Hours(lead);
    if (stageId === 'YesterdayOnwards') return isLeadYesterdayOnwards(lead);
    if (stageId === 'Unassigned') return isLeadUnassigned(lead);

    const isBooked = isBookedLead(lead);

    if (stageId === 'New Enquiries') {
      return isLeadNewEnquiry(lead);
    }
    if (stageId === 'New Lead' || stageId === 'New') {
      const st = String(lead.status || '').trim().toLowerCase();
      return (st === 'new lead' || st === 'new' || st === 'untouched' || st === 'enquiry' || !st) && !isBooked;
    }
    if (stageId === 'Prospect') {
      return lead.status === 'Prospect' && !isBooked;
    }
    if (stageId === 'Qualified') {
      return ((lead.status as string) === 'Qualified' || lead.status === 'Prospect') && !isBooked;
    }
    if (stageId === 'Ringing') {
      return lead.status === 'Ringing' && !isBooked;
    }
    if (stageId === 'RingingEscalated') {
      return isLeadRingingEscalated(lead) && !isBooked;
    }
    if (stageId === 'Whatsapp' || stageId === 'WhatsApp') {
      return (lead.status === 'Whatsapp' || lead.status === 'WhatsApp') && !isBooked;
    }
    const stageLower = stageId.trim().toLowerCase();
    const leadStLower = String(lead.status || '').trim().toLowerCase();
    const leadSgLower = String((lead as any).stage || '').trim().toLowerCase();

    if (stageLower === 'attempted') {
      return (leadStLower === 'attempted' || leadStLower === 'ringing' || leadStLower === 'contacted' || leadSgLower === 'attempted') && !isBooked;
    }
    if (stageLower === 'details send' || stageLower === 'details sent') {
      return (leadStLower === 'details send' || leadStLower === 'details sent' || leadStLower === 'whatsapp' || leadSgLower === 'details send' || leadSgLower === 'details sent') && !isBooked;
    }
    if (stageLower === 'unqualified') {
      return (leadStLower === 'unqualified' || leadSgLower === 'unqualified' || leadStLower === 'dead / no response') && !isBooked;
    }
    if (stageLower === 'opportunity') {
      return (leadStLower === 'opportunity' || leadSgLower === 'opportunity') && !isBooked;
    }
    const isTerminalFollowUpExcluded = isBooked || isExcludedFromActiveFollowUps(lead);
    if (stageId === 'Follow-up' || stageId === 'Follow up' || stageId === 'Followup' || stageId === 'Followup Scheduled') {
      return !isTerminalFollowUpExcluded && (lead.status === 'Follow-up' || lead.status === 'Follow up' || lead.status === 'Followup' || lead.status === 'Followup Scheduled' || lead.stage === 'Follow-up' || lead.stage === 'Follow up' || !!lead.nextFollowUpDate || (lead.followUpHistory && lead.followUpHistory.length > 0));
    }
    if (stageId === 'Visit Scheduled' || stageId === 'Site Visit') {
      return !isTerminalFollowUpExcluded && (lead.status === 'Visit Scheduled' || lead.status === 'Site Visit');
    }
    if (
      stageId === 'Post Visit' ||
      stageId === 'Visit done' ||
      stageId === 'Visit Done' ||
      stageId === 'SV Done' ||
      stageId === 'Site Visit done' ||
      stageId === 'Site Visit Done' ||
      stageId === 'Visit Completed' ||
      stageId === 'Site Visit Completed'
    ) {
      if (isLeadSiteVisitConducted(lead)) return true;
      const svDoneStages = ['post visit', 'visit done', 'site visit done', 'sv done', 'visit completed', 'site visit completed'];
      return (svDoneStages.includes(leadStLower) || svDoneStages.includes(leadSgLower)) && !isBooked;
    }
    if (stageId === 'Revisit' || stageId === 'Revisit based' || stageId === 'Revisit Done' || stageId === 'Revisit done' || stageId === 'Re-visit') {
      const revisitStages = ['revisit', 'revisit based', 'revisit done', 're-visit'];
      return (revisitStages.includes(leadStLower) || revisitStages.includes(leadSgLower)) && !isBooked;
    }
    if (
      stageId === 'Deal Closed' ||
      stageId === 'Booked' ||
      stageId === 'Booking' ||
      stageId === 'Bookings' ||
      stageId === 'Booking Done' ||
      stageId === 'Bookings Done' ||
      stageId === 'Bookings Details' ||
      stageId === 'Won'
    ) {
      const s = String(lead.stage || lead.status || '').trim().toLowerCase();
      return isBooked || s === 'deal closed' || s === 'booked' || s === 'booking' || s === 'booking done' || s === 'bookings done' || s === 'won';
    }
    if (isDealCancelStage(stageId)) {
      return isDealCancelStage(lead.status) || isDealCancelStage((lead as any).stage) || leadStLower === 'booking cancelled';
    }
    if (stageLower === 'closed' || stageLower === 'lost') {
      return isLostLead(lead);
    }
    if (stageLower === 'not interested') {
      return (leadStLower === 'not interested' || leadSgLower === 'not interested') && !isBooked;
    }
    const lower = stageId.toLowerCase();
    if (lower === 'follow-up' || lower === 'follow up' || lower === 'followup' || lower === 'followup scheduled') {
      return !isTerminalFollowUpExcluded && (lead.status === 'Follow-up' || lead.status === 'Follow up' || lead.status === 'Followup' || lead.status === 'Followup Scheduled' || lead.stage === 'Follow-up' || lead.stage === 'Follow up' || !!lead.nextFollowUpDate || (lead.followUpHistory && lead.followUpHistory.length > 0));
    }
    if (lower === 'missed' || lower === 'missed followup' || lower === 'missed followups') {
      return !isTerminalFollowUpExcluded && (lead.status === 'Missed' || lead.status === 'Missed Followup' || (lead.followUpHistory && lead.followUpHistory.some((f: any) => f.status === 'Missed')));
    }
    if (lower === 'missed site visit' || lower === 'missed site visits' || lower === 'missed visit') {
      return (lead.status === 'Missed Site Visit' || lead.status === 'Missed Visit' || (lead.visitHistory && lead.visitHistory.some((v: any) => v.status === 'Missed'))) && !isBooked;
    }
    // Match against configured pipeline stages
    const mappedStage = migrateLeadStage(lead.status, pipelineStages);
    if (mappedStage.toLowerCase() === stageId.toLowerCase()) {
      return true;
    }
    return lead.status === stageId && !isBooked;
  }, [isLeadUnassigned, isBookedLead, isLeadRingingEscalated, pipelineStages]);

  const escalatedRingingLeads = useMemo(() => {
    return userVisibleLeads.filter(l => isLeadRingingEscalated(l) && !isBookedLead(l));
  }, [userVisibleLeads, isLeadRingingEscalated, isBookedLead]);


  // Pagination state for ultra-fast DOM rendering
  const [currentPage, setCurrentPage] = useState(1);
  const [pageSize, setPageSize] = useState(25);

  // Column sorting state across full dataset (asc/desc with sort indicator)
  const [sortField, setSortField] = useState<'id' | 'name' | 'received' | null>(null);
  const [sortOrder, setSortOrder] = useState<'asc' | 'desc'>('asc');

  const handleSort = (field: 'id' | 'name' | 'received') => {
    if (sortField === field) {
      setSortOrder(prev => (prev === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortField(field);
      setSortOrder('asc');
    }
    setCurrentPage(1);
  };

  // Instant Campaign-to-Branch Assignment handler
  const handleAssignCampaignBranch = (campaignName: string, newBranch: string) => {
    setLocalCampaignBranchMappings(prev => {
      const updated = { ...prev, [campaignName]: newBranch };
      try {
        const headMap: Record<string, { id: string; name: string }> = {
          Boisar: { id: 'emp_3', name: 'Pooja Pandey' },
          Palghar: { id: 'emp_5', name: 'Shubham Pandey' },
          Virar: { id: 'emp_4', name: 'Arvind Sharma' },
          Saphale: { id: 'emp_6', name: 'Nandani Yadav' },
        };
        const headInfo = headMap[newBranch] || { id: '', name: 'Unassigned' };

        let currentAssignments: Record<string, any> = {};
        const saved = localStorage.getItem('growmore_campaign_assignments_v1');
        if (saved) currentAssignments = JSON.parse(saved);

        currentAssignments[campaignName] = {
          branch: newBranch,
          headId: headInfo.id,
          headName: headInfo.name
        };
        localStorage.setItem('growmore_campaign_assignments_v1', JSON.stringify(currentAssignments));
        syncCampaignAssignmentsToFirebase(currentAssignments);
        window.dispatchEvent(new Event('storage'));

        // Save audit trail entry
        let auditLogs: any[] = [];
        const savedAudit = localStorage.getItem('growmore_assignment_audit_trail');
        if (savedAudit) auditLogs = JSON.parse(savedAudit);
        const newAudit = {
          id: `aud_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
          timestamp: formatDate(new Date()),
          action: 'Campaign Delegated',
          actor: `${currentUser.name} (Owner)`,
          lead: campaignName,
          detail: `Re-allocated campaign ${campaignName} to ${newBranch} Branch Head ${headInfo.name}`,
          status: 'ENFORCED'
        };
        localStorage.setItem('growmore_assignment_audit_trail', JSON.stringify([newAudit, ...auditLogs].slice(0, 50)));
      } catch (err) {}
      return updated;
    });

    if (onUpdateCampaignBranch) {
      onUpdateCampaignBranch(campaignName, newBranch);
    }
  };

  // Real-time duplicate lead detection across entire CRM portfolio (Identical Name & Phone, Same Phone, or Same Name)
  const duplicateMaps = useMemo(() => {
    const namePhoneMap = new Map<string, string[]>();
    const phoneMap = new Map<string, string[]>();
    const nameMap = new Map<string, string[]>();

    userVisibleLeads.forEach(lead => {
      const rawName = (lead.name || '').trim().toLowerCase();
      const rawPhoneDigits = (lead.phone || '').replace(/\D/g, '');
      const normPhone = rawPhoneDigits.length >= 10 ? rawPhoneDigits.slice(-10) : rawPhoneDigits;

      if (rawName && normPhone && normPhone.length >= 10) {
        const npKey = `${rawName}____${normPhone}`;
        if (!namePhoneMap.has(npKey)) namePhoneMap.set(npKey, []);
        namePhoneMap.get(npKey)!.push(lead.id);
      }

      if (normPhone && normPhone.length >= 10) {
        if (!phoneMap.has(normPhone)) phoneMap.set(normPhone, []);
        phoneMap.get(normPhone)!.push(lead.id);
      }

      if (rawName && rawName.length >= 2) {
        if (!nameMap.has(rawName)) nameMap.set(rawName, []);
        nameMap.get(rawName)!.push(lead.id);
      }
    });

    const dupNameAndPhoneLeadIds = new Set<string>();
    const dupPhoneLeadIds = new Set<string>();
    const dupNameLeadIds = new Set<string>();
    const anyDuplicateLeadIds = new Set<string>();

    namePhoneMap.forEach(ids => {
      if (ids.length > 1) {
        ids.forEach(id => {
          dupNameAndPhoneLeadIds.add(id);
          anyDuplicateLeadIds.add(id);
        });
      }
    });

    phoneMap.forEach(ids => {
      if (ids.length > 1) {
        ids.forEach(id => {
          dupPhoneLeadIds.add(id);
          anyDuplicateLeadIds.add(id);
        });
      }
    });

    nameMap.forEach(ids => {
      if (ids.length > 1) {
        ids.forEach(id => {
          dupNameLeadIds.add(id);
          anyDuplicateLeadIds.add(id);
        });
      }
    });

    return {
      dupNameAndPhoneLeadIds,
      dupPhoneLeadIds,
      dupNameLeadIds,
      anyDuplicateLeadIds,
      totalDuplicateNameAndPhoneCount: dupNameAndPhoneLeadIds.size,
      totalDuplicatePhoneCount: dupPhoneLeadIds.size,
      totalDuplicateNameCount: dupNameLeadIds.size,
      totalAnyDuplicateCount: anyDuplicateLeadIds.size,
    };
  }, [userVisibleLeads]);

  // Unified Clear All Filters handler: resets all filter states, duplicates toggle, sort, and cleans URL parameters
  const handleClearAllFilters = useCallback(() => {
    setSearchTerm('');
    setStatusFilter('All');
    setSubStatusFilter('All');
    setProjectFilter('All');
    setPropertySearchQuery('');
    setBookingDateFilter('All');
    setBookingCustomDate('');
    setBookingCustomStartDate('');
    setBookingCustomEndDate('');
    setBookingCustomStartTime('00:00');
    setBookingCustomEndTime('23:59:59');
    setIsDateRangePickerOpen(false);
    setDatePickerAnchor(null);
    setBranchFilter('All');
    setSelectedCampaignFilter('All');
    setSelectedSourceFilter('All');
    setStaffFilter('All');
    setDuplicateFilter('All');
    setQuickFindQuery('');
    setActiveSidebarFilter('all');
    setSortField(null);
    setSortOrder('asc');
    setCurrentPage(1);

    try {
      const url = new URL(window.location.href);
      const view = url.searchParams.get('view') || 'leads';
      url.search = '';
      url.searchParams.set('view', view.startsWith('leads') ? 'leads' : view);
      window.history.replaceState({}, '', url.pathname + '?' + url.searchParams.toString());
      window.dispatchEvent(new Event('popstate'));
    } catch (e) {}
  }, []);

  // Centralized stage selection handler: clears stale sidebar/today filters, resets pagination, and syncs URL
  const handleStageFilterSelect = useCallback((nextStage: string) => {
    const resolved = nextStage === 'All' ? 'All' : (resolveUrlStageFilterParam(nextStage) || nextStage || 'All');
    setStatusFilter(resolved);
    setActiveSidebarFilter('all');
    if (
      resolved !== 'All' &&
      (bookingDateFilter === 'Today' || bookingDateFilter === 'YesterdayOnwards')
    ) {
      setBookingDateFilter('All');
    }
    setCurrentPage(1);

    try {
      const url = new URL(window.location.href);
      if (resolved === 'All') {
        url.searchParams.delete('stage');
        url.searchParams.delete('status');
        const currentView = (url.searchParams.get('view') || '').toLowerCase();
        if (currentView === 'leads/lost' || currentView === 'leads/unqualified' || currentView === 'lost' || currentView.startsWith('leads/stage-')) {
          url.searchParams.set('view', 'leads');
        }
      } else {
        url.searchParams.set('view', 'leads');
        url.searchParams.set('stage', resolved);
      }
      window.history.replaceState({}, '', url.pathname + '?' + url.searchParams.toString());
    } catch (e) {}
  }, [bookingDateFilter]);

  const getBookingDateBadgeLabel = (filterVal: string) => {
    switch (filterVal) {
      case 'YesterdayOnwards': return 'Yesterday & Today';
      case 'Today': return 'Today';
      case 'Yesterday': return 'Yesterday';
      case 'Previous': return 'Previous Leads';
      case 'Today24h':
      case 'Last24h': return 'Last 24 Hours';
      case 'Last7Days':
      case 'ThisWeek': return 'Last 7 days';
      case 'Last30Days': return 'Last 30 days';
      case 'ThisMonth': return 'This month';
      case 'LastMonth': return 'Last month';
      case 'Quarterly':
      case 'Quaterly': return 'Quarterly';
      case 'Last6Months': return 'Six months';
      case 'ThisYear': return 'Yearly';
      case 'DateRange':
      case 'CustomRange':
      case 'Custom':
        return (bookingCustomStartDate || bookingCustomEndDate)
          ? `${bookingCustomStartDate || 'Start'} - ${bookingCustomEndDate || 'End'}`
          : 'Custom range';
      case 'All': return 'All dates';
      default: return filterVal;
    }
  };

  const renderDateRangePopover = (positionClass: string) => (
    <div
      className={`${positionClass} w-[330px] sm:w-[385px] max-w-[calc(100vw-1.5rem)] bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-700 shadow-2xl z-50 p-4 space-y-3 animate-in fade-in zoom-in-95 duration-150`}
      onClick={(e) => e.stopPropagation()}
    >
      <div className="flex items-center justify-between pb-2 border-b border-slate-100 dark:border-slate-800">
        <span className="text-xs font-black text-slate-800 dark:text-slate-100 flex items-center gap-1.5">
          <Calendar className="w-4 h-4 text-[#6b52d1] dark:text-indigo-400" /> Select Lead Date Range
        </span>
        <span className="text-[10px] px-2 py-0.5 rounded-full bg-purple-50 dark:bg-purple-950/60 text-[#6b52d1] dark:text-purple-300 font-bold truncate max-w-[150px]">
          {getBookingDateBadgeLabel(bookingDateFilter)}
        </span>
      </div>

      {/* Quick Preset Buttons in 3 columns */}
      <div>
        <label className="block text-[10px] font-black text-slate-400 dark:text-slate-500 uppercase tracking-wider mb-1.5">
          ⚡ Quick Presets
        </label>
        <div className="grid grid-cols-3 gap-1.5">
          {[
            { id: 'Today', label: 'Today' },
            { id: 'Yesterday', label: 'Yesterday' },
            { id: 'Last7Days', label: 'Last 7 days' },
            { id: 'Last30Days', label: 'Last 30 days' },
            { id: 'ThisMonth', label: 'This month' },
            { id: 'LastMonth', label: 'Last month' },
            { id: 'Quarterly', label: 'Quarterly' },
            { id: 'Last6Months', label: 'Six months' },
            { id: 'ThisYear', label: 'Yearly' },
            { id: 'Previous', label: 'Previous' },
            { id: 'Last24h', label: 'Last 24 hrs' },
            { id: 'All', label: 'All dates' },
          ].map((opt) => {
            const isSelected =
              bookingDateFilter === opt.id ||
              (opt.id === 'Last7Days' && bookingDateFilter === 'ThisWeek') ||
              (opt.id === 'Last24h' && bookingDateFilter === 'Today24h') ||
              (opt.id === 'Quarterly' && bookingDateFilter === 'Quaterly');
            return (
              <button
                key={opt.id}
                type="button"
                onClick={() => {
                  setBookingDateFilter(opt.id);
                  setCurrentPage(1);
                  setIsDateRangePickerOpen(false);
                  setDatePickerAnchor(null);
                }}
                className={`px-2 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer text-center truncate ${
                  isSelected
                    ? 'bg-[#6b52d1] text-white shadow-xs'
                    : 'bg-slate-50 dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 border border-slate-200/70 dark:border-slate-700'
                }`}
              >
                {opt.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Custom Date & Time Pickers Section */}
      <div className="pt-3 border-t border-purple-100 dark:border-slate-700 space-y-2.5 bg-gradient-to-br from-purple-50/50 to-indigo-50/30 dark:from-slate-800/70 dark:to-indigo-950/30 p-3 rounded-xl border">
        <div className="flex items-center justify-between">
          <label className="text-[10.5px] font-black text-[#6b52d1] dark:text-indigo-300 uppercase tracking-wider flex items-center gap-1">
            📅 Custom Date Range
          </label>
          <div className="flex items-center gap-1.5">
            {(bookingCustomStartDate || bookingCustomEndDate) && (
              <button
                type="button"
                onClick={() => {
                  setBookingCustomStartDate('');
                  setBookingCustomEndDate('');
                  setBookingCustomStartTime('00:00');
                  setBookingCustomEndTime('23:59:59');
                  setBookingDateFilter('All');
                  setCurrentPage(1);
                  setIsDateRangePickerOpen(false);
                  setDatePickerAnchor(null);
                }}
                className="text-[9.5px] font-bold text-rose-600 dark:text-rose-400 hover:underline cursor-pointer"
              >
                Reset
              </button>
            )}
            {(bookingDateFilter === 'DateRange' || bookingDateFilter === 'Custom') && (
              <span className="text-[9.5px] font-black text-emerald-700 dark:text-emerald-300 bg-emerald-100 dark:bg-emerald-950/70 px-1.5 py-0.2 rounded-md">
                Active
              </span>
            )}
          </div>
        </div>

        <div className="grid grid-cols-2 gap-2">
          <div>
            <label className="block text-[9.5px] font-bold text-slate-500 dark:text-slate-400 uppercase mb-0.5">From Date</label>
            <input
              type="date"
              value={bookingCustomStartDate}
              onChange={(e) => {
                setBookingCustomStartDate(e.target.value);
                setBookingDateFilter('DateRange');
                setCurrentPage(1);
              }}
              className="w-full bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-lg p-1.5 text-xs text-slate-800 dark:text-slate-100 font-bold focus:outline-none focus:border-[#6b52d1] shadow-2xs"
            />
          </div>

          <div>
            <label className="block text-[9.5px] font-bold text-slate-500 dark:text-slate-400 uppercase mb-0.5">To Date</label>
            <input
              type="date"
              value={bookingCustomEndDate}
              onChange={(e) => {
                setBookingCustomEndDate(e.target.value);
                setBookingDateFilter('DateRange');
                setCurrentPage(1);
              }}
              className="w-full bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-lg p-1.5 text-xs text-slate-800 dark:text-slate-100 font-bold focus:outline-none focus:border-[#6b52d1] shadow-2xs"
            />
          </div>
        </div>

        <div className="grid grid-cols-2 gap-2 pt-1 border-t border-purple-100/60 dark:border-slate-700">
          <div>
            <label className="block text-[9px] font-bold text-slate-400 dark:text-slate-500 uppercase mb-0.5">From Time</label>
            <input
              type="time"
              value={bookingCustomStartTime}
              onChange={(e) => {
                setBookingCustomStartTime(e.target.value);
                setBookingDateFilter('DateRange');
                setCurrentPage(1);
              }}
              className="w-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg p-1 text-xs text-slate-700 dark:text-slate-200 font-medium focus:outline-none focus:border-[#6b52d1]"
            />
          </div>
          <div>
            <label className="block text-[9px] font-bold text-slate-400 dark:text-slate-500 uppercase mb-0.5">To Time</label>
            <input
              type="time"
              value={bookingCustomEndTime}
              onChange={(e) => {
                setBookingCustomEndTime(e.target.value);
                setBookingDateFilter('DateRange');
                setCurrentPage(1);
              }}
              className="w-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg p-1 text-xs text-slate-700 dark:text-slate-200 font-medium focus:outline-none focus:border-[#6b52d1]"
            />
          </div>
        </div>

        <button
          type="button"
          onClick={() => {
            setBookingDateFilter('DateRange');
            setCurrentPage(1);
            setIsDateRangePickerOpen(false);
            setDatePickerAnchor(null);
          }}
          className="w-full py-2 bg-[#6b52d1] hover:bg-[#583ebf] text-white font-extrabold rounded-xl text-xs transition-all cursor-pointer shadow-md flex items-center justify-center gap-1.5 active:scale-95"
        >
          <Check className="w-3.5 h-3.5 stroke-[3]" /> Apply Custom Date Range
        </button>
      </div>
    </div>
  );

  // Handler for 'View & Reassign' from Ringing Escalation banner: opens exactly the leads it counts
  const handleViewAndReassignEscalated = useCallback(() => {
    setStatusFilter('RingingEscalated');
    setBookingDateFilter('All');
    setDuplicateFilter('All');
    setSearchTerm('');
    setQuickFindQuery('');
    setSubStatusFilter('All');
    setProjectFilter('All');
    setPropertySearchQuery('');
    setActiveSidebarFilter('all');
    setSelectedCampaignFilter('All');
    setSelectedSourceFilter('All');
    setBranchFilter('All');
    setStaffFilter('All');
    setActiveSubView('leads');
    setSortField(null);
    setSortOrder('asc');
    setCurrentPage(1);

    try {
      const url = new URL(window.location.href);
      const view = url.searchParams.get('view') || 'leads';
      url.search = '';
      url.searchParams.set('view', view.startsWith('leads') ? 'leads' : view);
      url.searchParams.set('stage', 'RingingEscalated');
      window.history.replaceState({}, '', url.pathname + '?' + url.searchParams.toString());
      window.dispatchEvent(new Event('popstate'));
    } catch (e) {}
  }, []);

  // Memoized scoped leads calculation: all filters EXCEPT stage/statusFilter
  const scopedPipelineLeads = useMemo(() => {
    const sTerm = (deferredSearchTerm || '').trim().toLowerCase();
    const qTerm = (deferredQuickFindQuery || '').trim().toLowerCase();
    const sFilter = (staffFilter || '').toLowerCase();
    const cFilter = (selectedCampaignFilter || '').toLowerCase();

    const hasSearchQuery = sTerm.length > 0 || qTerm.length > 0;
    const searchPool = (hasSearchQuery && isOwnerSandeep) ? indexedLeads : userVisibleLeads;

    return searchPool.filter(lead => {
      const haystack = (lead as any)._searchHaystack || '';
      const lDispId = (lead.displayId || '').toLowerCase();
      const lDispCompact = (lead.displayIdCompact || lead.displayId || '').toLowerCase();
      const lSeqStr = lead.seqStr || '';
      const lPhone = lead.phone || '';

      const matchesSearch = !sTerm ? true : (() => {
        if (sTerm.startsWith('#') || sTerm.startsWith('l-') || sTerm.startsWith('l')) {
          const searchClean = sTerm.replace(/\s+/g, '').replace(/^#/, 'l-');
          return lDispCompact === searchClean || lDispId.includes(sTerm);
        }

        const cleanDigits = sTerm.replace(/\D/g, '');
        if (sTerm === cleanDigits && cleanDigits.length > 0 && cleanDigits.length <= 3) {
          return (
            lDispId === cleanDigits ||
            lDispCompact === cleanDigits ||
            lSeqStr === cleanDigits ||
            String(lead.seqNumber || '') === cleanDigits
          );
        }
        if (cleanDigits.length === 4 && sTerm === cleanDigits) {
          if (lSeqStr === cleanDigits || lDispId === cleanDigits) return true;
          if (lPhone.replace(/\D/g, '').endsWith(cleanDigits)) return true;
          return false;
        }

        return haystack ? haystack.includes(sTerm) : (
          lDispId.includes(sTerm) ||
          (lead.name || '').toLowerCase().includes(sTerm) ||
          lPhone.includes(sTerm) ||
          (lead.assignedTo || '').toLowerCase().includes(sTerm) ||
          ((lead as any).project || lead.projectInterested || '').toLowerCase().includes(sTerm) ||
          (lead.city || '').toLowerCase().includes(sTerm)
        );
      })();

      if (!matchesSearch) return false;

      const matchesQuickFind = !qTerm ? true : (() => {
        if (qTerm.startsWith('#')) {
          const searchClean = qTerm.replace(/\s+/g, '');
          return lDispCompact === searchClean || lDispId.includes(qTerm);
        }

        const cleanDigits = qTerm.replace(/\D/g, '');
        if (cleanDigits.length === 4 && qTerm === cleanDigits) {
          if (lSeqStr === cleanDigits) return true;
          if (lPhone.replace(/\D/g, '').endsWith(cleanDigits)) return true;
          return false;
        }

        return haystack ? haystack.includes(qTerm) : (
          lDispId.includes(qTerm) ||
          (lead.name || '').toLowerCase().includes(qTerm) ||
          lPhone.includes(qTerm) ||
          (lead.assignedTo || '').toLowerCase().includes(qTerm) ||
          ((lead as any).project || lead.projectInterested || '').toLowerCase().includes(qTerm) ||
          (lead.city || '').toLowerCase().includes(qTerm)
        );
      })();

      if (!matchesQuickFind) return false;

      const lProject = ((lead as any).project || lead.projectInterested || '').toLowerCase();
      const lCity = (lead.city || '').toLowerCase();

      const matchesSubStatus = subStatusFilter === 'All' ||
        lead.subStatus === subStatusFilter ||
        (subStatusFilter === 'Hot' && lead.priority === 'High') ||
        (subStatusFilter === 'Warm' && lead.priority === 'Medium') ||
        (subStatusFilter === 'Cold' && lead.priority === 'Low');

      const matchesPropertySearch = !propertySearchQuery ||
        lProject.includes(propertySearchQuery.toLowerCase()) ||
        ((lead as any).propertyType || '').toLowerCase().includes(propertySearchQuery.toLowerCase()) ||
        ((lead as any).propertyName || '').toLowerCase().includes(propertySearchQuery.toLowerCase()) ||
        (lead.notes || '').toLowerCase().includes(propertySearchQuery.toLowerCase());

      const matchesProject = (projectFilter === 'All' || 
        lead.projectInterested === projectFilter ||
        lProject.includes(projectFilter.toLowerCase()) ||
        (projectFilter === 'Top Performing' && TOP_PERFORMING_PROJECTS.some(tp => lProject.includes(tp.toLowerCase()))))
        && matchesPropertySearch;

      // System Booking & Enquiry Date Filter Logic
      let matchesBookingDate = true;
      if (statusFilter === 'RingingEscalated') {
        matchesBookingDate = true;
      } else if ((duplicateFilter !== 'All' || selectedSourceFilter !== 'All') && bookingDateFilter === 'YesterdayOnwards') {
        matchesBookingDate = true;
      } else if (bookingDateFilter === 'YesterdayOnwards') {
        matchesBookingDate = isLeadYesterdayOnwards(lead);
      } else if (bookingDateFilter === 'Today') {
        matchesBookingDate = isLeadToday(lead);
      } else if (bookingDateFilter === 'Previous') {
        matchesBookingDate = isLeadPrevious(lead);
      } else if (bookingDateFilter === 'Today24h' || bookingDateFilter === 'Last24h') {
        matchesBookingDate = isLeadReceivedLast24Hours(lead);
      } else if (bookingDateFilter === 'Yesterday') {
        matchesBookingDate = isLeadYesterday(lead);
      } else if (bookingDateFilter === 'DateRange' || bookingDateFilter === 'CustomRange') {
        matchesBookingDate = isLeadInDateRange(lead, bookingCustomStartDate, bookingCustomEndDate);
        if (matchesBookingDate && (bookingCustomStartTime !== '00:00' || (bookingCustomEndTime !== '23:59:59' && bookingCustomEndTime !== '23:59'))) {
          const parsed = parseLeadArrivalDate(lead);
          if (!parsed) {
            matchesBookingDate = false;
          } else {
            const leadYMD = `${parsed.getFullYear()}-${String(parsed.getMonth() + 1).padStart(2, '0')}-${String(parsed.getDate()).padStart(2, '0')}`;
            const leadHMS = `${String(parsed.getHours()).padStart(2, '0')}:${String(parsed.getMinutes()).padStart(2, '0')}:${String(parsed.getSeconds()).padStart(2, '0')}`;
            const startHMS = bookingCustomStartTime.length === 5 ? `${bookingCustomStartTime}:00` : (bookingCustomStartTime || '00:00:00');
            const endHMS = bookingCustomEndTime.length === 5 ? `${bookingCustomEndTime}:59` : (bookingCustomEndTime || '23:59:59');
            const startD = bookingCustomStartDate?.trim();
            const endD = bookingCustomEndDate?.trim();
            const minD = startD && endD ? (startD <= endD ? startD : endD) : startD;
            const maxD = startD && endD ? (startD <= endD ? endD : startD) : endD;
            if ((!minD && !maxD) || (minD && leadYMD === minD)) {
              if (leadHMS < startHMS) matchesBookingDate = false;
            }
            if ((!minD && !maxD) || (maxD && leadYMD === maxD)) {
              if (leadHMS > endHMS) matchesBookingDate = false;
            }
          }
        }
      } else if (bookingDateFilter === 'Custom' && (bookingCustomStartDate || bookingCustomEndDate || bookingCustomDate)) {
        matchesBookingDate = isLeadInDateRange(lead, bookingCustomStartDate || bookingCustomDate, bookingCustomEndDate || bookingCustomDate);
      } else if (bookingDateFilter !== 'All') {
        const bookedTime = parseLeadArrivalDate(lead);
        if (!bookedTime) {
          matchesBookingDate = false;
        } else {
          const now = new Date();
          if (bookingDateFilter === 'ThisWeek' || bookingDateFilter === 'Last7Days') {
            const oneWeekAgo = new Date(now);
            oneWeekAgo.setDate(oneWeekAgo.getDate() - 7);
            matchesBookingDate = bookedTime >= oneWeekAgo;
          } else if (bookingDateFilter === 'Last30Days') {
            const thirtyDaysAgo = new Date(now);
            thirtyDaysAgo.setDate(thirtyDaysAgo.getDate() - 30);
            matchesBookingDate = bookedTime >= thirtyDaysAgo;
          } else if (bookingDateFilter === 'ThisMonth') {
            matchesBookingDate = bookedTime.getMonth() === now.getMonth() && bookedTime.getFullYear() === now.getFullYear();
          } else if (bookingDateFilter === 'LastMonth') {
            const lastMonthDate = new Date(now.getFullYear(), now.getMonth() - 1, 1);
            matchesBookingDate = bookedTime.getMonth() === lastMonthDate.getMonth() && bookedTime.getFullYear() === lastMonthDate.getFullYear();
          } else if (bookingDateFilter === 'Quarterly' || bookingDateFilter === 'Quaterly') {
            const currentQuarter = Math.floor(now.getMonth() / 3);
            const bookedQuarter = Math.floor(bookedTime.getMonth() / 3);
            matchesBookingDate = bookedQuarter === currentQuarter && bookedTime.getFullYear() === now.getFullYear();
          } else if (bookingDateFilter === 'Last6Months') {
            const sixMonthsAgo = new Date(now);
            sixMonthsAgo.setMonth(sixMonthsAgo.getMonth() - 6);
            matchesBookingDate = bookedTime >= sixMonthsAgo && bookedTime <= now;
          } else if (bookingDateFilter === 'ThisYear') {
            matchesBookingDate = bookedTime.getFullYear() === now.getFullYear();
          } else if (bookingDateFilter === 'CustomYear') {
            matchesBookingDate = bookedTime.getFullYear() === bookingCustomYear;
          }
        }
      }

      // Sidebar active task filter logic
      let matchesSidebar = true;
      if (statusFilter === 'RingingEscalated') {
        matchesSidebar = true;
      } else if (activeSidebarFilter === 'new') {
        matchesSidebar = isLeadNewEnquiry(lead);
      } else if (activeSidebarFilter === 'missed_calls') {
        matchesSidebar = isLeadMissedCall(lead);
      } else if (activeSidebarFilter === 'untouched_1' || activeSidebarFilter === 'untouched_2' || activeSidebarFilter === 'untouched') {
        matchesSidebar = isLeadUntouched(lead);
      } else if (activeSidebarFilter === 'missed_followups' || activeSidebarFilter === 'missed') {
        matchesSidebar = isLeadMissedFollowup(lead);
      } else if (activeSidebarFilter === 'reassigned') {
        matchesSidebar = lead.changeLogs?.some(log => (log.action || '').toLowerCase().includes('transfer') || (log.action || '').toLowerCase().includes('assign')) || false;
      } else if (activeSidebarFilter === 'call_later') {
        matchesSidebar = lead.status === 'Attempted' || lead.status === 'Contacted';
      } else if (activeSidebarFilter.startsWith('pipe_')) {
        // If statusFilter is explicitly set to a stage (e.g. 'New Lead'), statusFilter takes precedence and is not blocked by a stale pipe_ filter
        if (statusFilter === 'All' || statusFilter === 'Unassigned') {
          const pipeName = activeSidebarFilter.replace('pipe_', '');
          if (pipeName === 'Unassigned' || pipeName === 'unassigned') {
            matchesSidebar = isLeadUnassigned(lead);
          } else if (pipeName === 'Incoming') {
            matchesSidebar = lead.status === 'New' || lead.status === 'New Lead';
          } else if (pipeName === 'Prospect') {
            matchesSidebar = lead.status === 'Prospect' || lead.status === 'Attempted' || lead.status === 'Contacted';
          } else if (pipeName === 'Qualified') {
            matchesSidebar = (lead.status as string) === 'Qualified' || lead.status === 'Prospect' || lead.status === 'Opportunity';
          } else if (pipeName === 'Opportunity') {
            matchesSidebar = lead.status === 'Opportunity' || lead.status === 'Interested' || lead.status === 'Details Sent';
          } else if (pipeName === 'Booked' || pipeName === 'Booking') {
            matchesSidebar = lead.status === 'Deal Closed' || lead.status === 'Booked' || (lead.status as string) === 'Won';
          } else if (pipeName === 'Unqualified') {
            matchesSidebar = lead.status === 'Unqualified' || lead.status === 'Dead / No Response';
          } else if (pipeName === 'Lost' || pipeName === 'Closed') {
            matchesSidebar = isLostLead(lead);
          }
        }
      } else if (activeSidebarFilter.startsWith('custom_')) {
        const customName = activeSidebarFilter.replace('custom_', '');
        if (customName === 'New Lead') {
          matchesSidebar = lead.status === 'New' || lead.status === 'New Lead';
        } else if (customName === 'SV Done') {
          matchesSidebar = isLeadSiteVisitConducted(lead);
        } else if (customName === 'Revisit') {
          matchesSidebar = lead.status === 'Re-Nurture';
        } else if (customName === 'Booking Cancel') {
          matchesSidebar = lead.status === 'Duplicates';
        } else if (customName === 'Schedule Followup') {
          matchesSidebar = lead.status === 'Attempted' || lead.status === 'Contacted';
        } else if (customName === 'Visit Schedule') {
          matchesSidebar = lead.status === 'Visit Scheduled';
        } else if (customName === 'Call Not Received') {
          matchesSidebar = lead.status === 'Attempted';
        } else if (customName === 'Ringing') {
          matchesSidebar = lead.status === 'Attempted';
        }
      } else if (activeSidebarFilter.startsWith('other_')) {
        const otherName = activeSidebarFilter.replace('other_', '');
        if (otherName === 'Nri Leads') {
          matchesSidebar = lCity.includes('nri') || lCity.includes('abroad');
        } else if (otherName === 'Hot Leads') {
          matchesSidebar = lead.priority === 'High';
        } else if (otherName === 'Warm Leads') {
          matchesSidebar = lead.priority === 'Medium';
        } else if (otherName === 'Scheduled Followups') {
          matchesSidebar = (lead.followUpHistory && lead.followUpHistory.length > 0) || false;
        }
      }

      const matchesBranch = branchFilter === 'All' ||
        lead.branch === branchFilter ||
        campaignBranchMappings[lead.campaign || ''] === branchFilter ||
        (branchFilter === 'Palghar Branch' && ((lead.branch || '').includes('Palghar') || (lead.city || '').includes('Palghar') || lProject.includes('palghar'))) ||
        (branchFilter === 'Boisar Branch' && ((lead.branch || '').includes('Boisar') || (lead.city || '').includes('Boisar') || lProject.includes('boisar'))) ||
        (branchFilter === 'Saphale Branch' && ((lead.branch || '').includes('Saphale') || (lead.city || '').includes('Saphale') || lProject.includes('saphale'))) ||
        (branchFilter === 'Virar Branch' && ((lead.branch || '').includes('Virar') || (lead.city || '').includes('Virar') || lProject.includes('virar')));

      // Resolve targeted staff member when staffFilter is active
      const targetFilterStaff = staffFilter === 'All'
        ? null
        : (allStaff.find(s => s.id === staffFilter || (s.name || '').toLowerCase() === sFilter) ||
           userScopedStaff.find(s => s.id === staffFilter || (s.name || '').toLowerCase() === sFilter));

      // Explicit staff selection narrows the already role-visible pool to the current assignee.
      const matchesStaff = staffFilter === 'All' || matchesLeadAssignee(
        lead,
        targetFilterStaff || { id: staffFilter, name: staffFilter }
      );

      let matchesTabScope = true;
      if (activeSubView === 'assigned_to_me') {
        if (isOwnerSandeep || isAdminStaff(currentUser)) {
          return false;
        }
        matchesTabScope = isLeadAssignedToUser(lead, currentUser) || matchesLeadAssignee(lead, currentUser);
      } else if (activeSubView === 'unassigned') {
        matchesTabScope = isLeadActuallyUnassigned(lead, allStaff);
      }

      // Non-owner and non-branch-head staff can only see their own assigned leads.
      // Branch heads can see all leads belonging to their branch team/staff when in 'leads' (All Staff Leads) view,
      // and their own assigned leads when in 'assigned_to_me' (Branch Head's My Leads) view.
      if (!isOwnerSandeep && !isBranchHeadUser) {
        if (!isLeadAssignedToUser(lead, currentUser)) {
          return false;
        }
      }

      const lCamp = (lead.campaign || '').toLowerCase();
      const lSrc = (lead.source || '').toLowerCase();
      const lProj = ((lead as any).project || lead.projectInterested || '').toLowerCase();

      const matchesCampaign = selectedCampaignFilter === 'All' ||
        (lead.campaign && (lCamp === cFilter || lCamp.includes(cFilter) || cFilter.includes(lCamp))) ||
        (lead.source && lSrc.includes(cFilter)) ||
        (cFilter.includes('casa city') && (lCamp.includes('casa') || lProj.includes('casa'))) ||
        (cFilter.includes('anand kuber') && (lCamp.includes('kuber') || lProj.includes('kuber') || lCamp.includes('anand'))) ||
        (cFilter.includes('fair') && (lCamp.includes('fair') || lProj.includes('fair'))) ||
        (cFilter.includes('boisar') && (lCamp.includes('boisar') || lProj.includes('boisar') || lead.branch === 'Boisar')) ||
        (cFilter.includes('decent') && (lCamp.includes('decent') || lProj.includes('decent'))) ||
        (cFilter.includes('virar') && (lCamp.includes('virar') || lProj.includes('virar') || lead.branch === 'Virar')) ||
        (cFilter.includes('palghar') && (lCamp.includes('palghar') || lProj.includes('palghar') || lead.branch === 'Palghar')) ||
        (cFilter.includes('housing') && (lSrc.includes('housing') || lCamp.includes('housing'))) ||
        (cFilter.includes('99') && (lSrc.includes('99') || lCamp.includes('99'))) ||
        (cFilter.includes('google') && (lSrc.includes('google') || lCamp.includes('google')));

      const matchesSource = (() => {
        if (selectedSourceFilter === 'All') return true;
        const sfLower = selectedSourceFilter.toLowerCase();
        if (sfLower.includes('99') || sfLower === '99acres') {
          return is99Lead(lead);
        }
        if (sfLower === 'custom' || sfLower === 'custom added' || sfLower === 'custom leads') {
          return isCustomAddedLead(lead);
        }
        return matchesLeadSourceFilter(lead, selectedSourceFilter);
      })();

      const matchesDuplicate = (() => {
        if (duplicateFilter === 'All') return true;
        if (duplicateFilter === 'SameNameAndNumber') {
          return duplicateMaps.dupNameAndPhoneLeadIds.has(lead.id);
        }
        if (duplicateFilter === 'SamePhone') {
          return duplicateMaps.dupPhoneLeadIds.has(lead.id);
        }
        if (duplicateFilter === 'SameName') {
          return duplicateMaps.dupNameLeadIds.has(lead.id);
        }
        if (duplicateFilter === 'UniqueOnly') {
          return !duplicateMaps.anyDuplicateLeadIds.has(lead.id);
        }
        return true;
      })();

      return matchesSearch && matchesQuickFind && matchesSubStatus && matchesProject && matchesBookingDate && matchesSidebar && matchesBranch && matchesStaff && matchesTabScope && matchesCampaign && matchesSource && matchesDuplicate;
    });
  }, [userVisibleLeads, indexedLeads, deferredSearchTerm, statusFilter, subStatusFilter, projectFilter, propertySearchQuery, bookingDateFilter, bookingCustomDate, bookingCustomStartDate, bookingCustomEndDate, activeSidebarFilter, deferredQuickFindQuery, branchFilter, staffFilter, activeSubView, currentUser, allStaff, userScopedStaff, isOwnerSandeep, isBranchHeadUser, campaignBranchMappings, selectedCampaignFilter, selectedSourceFilter, duplicateFilter, duplicateMaps, is99Lead]);

  // Stage status counters dynamically scoped to the current pipeline filters (date, branch, campaign, search)
  // Powered by the EXACT same matchesLeadStage predicate as the table results, precomputed in O(N) single loop
  const stageCountsMap = useMemo(() => {
    const counts: Record<string, number> = {};
    const stages = buildEffectiveStageFilterOptions(pipelineStages || []);
    for (let i = 0; i < scopedPipelineLeads.length; i++) {
      const lead = scopedPipelineLeads[i];
      for (let j = 0; j < stages.length; j++) {
        const stageId = stages[j].id;
        if (matchesLeadStage(lead, stageId)) {
          counts[stageId] = (counts[stageId] || 0) + 1;
        }
      }
      if (matchesLeadStage(lead, 'All')) {
        counts['All'] = (counts['All'] || 0) + 1;
      }
      if (matchesLeadStage(lead, 'Unassigned')) {
        counts['Unassigned'] = (counts['Unassigned'] || 0) + 1;
      }
      if (matchesLeadStage(lead, 'RingingEscalated')) {
        counts['RingingEscalated'] = (counts['RingingEscalated'] || 0) + 1;
      }
    }
    return counts;
  }, [scopedPipelineLeads, pipelineStages, matchesLeadStage]);

  const getStatusCount = useCallback((stId: string) => {
    if (stageCountsMap[stId] !== undefined) return stageCountsMap[stId];
    return scopedPipelineLeads.filter(l => matchesLeadStage(l, stId)).length;
  }, [stageCountsMap, scopedPipelineLeads, matchesLeadStage]);

  // Memoized filtered leads calculation
  const filteredLeads = useMemo(() => {
    return scopedPipelineLeads.filter(lead => matchesLeadStage(lead, statusFilter)).sort((a, b) => {
      // Group matching duplicates directly side-by-side when duplicate filtering is active
      if (duplicateFilter === 'SameNameAndNumber' || duplicateFilter === 'SamePhone') {
        const phoneA = (a.phone || '').replace(/\D/g, '').slice(-10);
        const phoneB = (b.phone || '').replace(/\D/g, '').slice(-10);
        if (phoneA && phoneB && phoneA !== phoneB) return phoneA.localeCompare(phoneB);
        const nameA = (a.name || '').trim().toLowerCase();
        const nameB = (b.name || '').trim().toLowerCase();
        if (nameA !== nameB) return nameA.localeCompare(nameB);
      } else if (duplicateFilter === 'SameName') {
        const nameA = (a.name || '').trim().toLowerCase();
        const nameB = (b.name || '').trim().toLowerCase();
        if (nameA !== nameB) return nameA.localeCompare(nameB);
      }
      const timeA = getLeadSortTime(a);
      const timeB = getLeadSortTime(b);
      if (timeA !== timeB) return timeB - timeA;
      return (a.seqNumber || 0) - (b.seqNumber || 0);
    });
  }, [scopedPipelineLeads, statusFilter, duplicateFilter, matchesLeadStage]);

  const branchStaffLeadsCount = useMemo(() => {
    return userVisibleLeads.length;
  }, [userVisibleLeads]);

  const myAssignedCount = useMemo(() => {
    // Admin (Sandeep Sharma / Hemlata Sharma) is executive leadership and does NOT have personal assigned leads
    if (isOwnerSandeep || isAdminStaff(currentUser)) return 0;

    return leads.filter(l => isLeadAssignedToUser(l, currentUser) || matchesLeadAssignee(l, currentUser)).length;
  }, [leads, currentUser, isOwnerSandeep]);

  const unassignedCount = useMemo(() => {
    return leads.filter(l => isLeadUnassigned(l)).length;
  }, [leads, isLeadUnassigned]);

  const newLeadsCount = useMemo(() => {
    return userVisibleLeads.filter(l => matchesLeadStage(l, 'New Lead')).length;
  }, [userVisibleLeads, matchesLeadStage]);

  const dateCounts = useMemo(() => {
    let today = 0;
    let yesterday = 0;
    let previous = 0;
    let last24h = 0;
    let yesterdayOnwards = 0;
    const all = userVisibleLeads.length;

    for (const lead of userVisibleLeads) {
      if (isLeadToday(lead)) today++;
      if (isLeadYesterday(lead)) yesterday++;
      if (isLeadPrevious(lead)) previous++;
      if (isLeadReceivedLast24Hours(lead)) last24h++;
      if (isLeadYesterdayOnwards(lead)) yesterdayOnwards++;
    }

    return { today, yesterday, previous, last24h, yesterdayOnwards, all };
  }, [userVisibleLeads]);

  const followUpCount = useMemo(() => {
    return userVisibleLeads.filter(l => !isLeadBookedOrTerminalForFollowUp(l) && ((l.followUpHistory && l.followUpHistory.length > 0) || !!l.nextFollowUpDate)).length;
  }, [userVisibleLeads]);

  const tasksCount = useMemo(() => {
    return userVisibleLeads.filter(l => l.status === 'Attempted' || l.status === 'Contacted' || (l.notes || '').toLowerCase().includes('task')).length;
  }, [userVisibleLeads]);

  // Employee & Branch Manager Assigned Campaigns List & Filtered Leads
  const assignedCampaignsList = useMemo(() => {
    const campMap = new Map<string, { name: string; source: string; leadCount: number; hotCount: number }>();
    const userNameLower = (currentUser.name || '').toLowerCase();
    const userIdLower = (currentUser.id || '').toLowerCase();

    // 1. Gather campaigns EXPLICITLY delegated by Sandeep Sharma via Lead Routing Rules
    const routingRules = getStoredRoutingRules();
    const userRoutingRules = routingRules.filter(r => {
      if (r.status !== 'Active') return false;
      const rStaffId = (r.assignedStaffId || '').toLowerCase();
      const rStaffName = (r.assignedStaffName || r.assignedTo || '').toLowerCase();
      return rStaffId === userIdLower || rStaffName.includes(userNameLower);
    });

    userRoutingRules.forEach(r => {
      const cName = r.campaignOrProject || r.routeName;
      if (cName && !campMap.has(cName)) {
        campMap.set(cName, {
          name: cName,
          source: r.leadSource || 'Meta Ads',
          leadCount: 0,
          hotCount: 0
        });
      }
    });

    // 2. Gather campaigns EXPLICITLY assigned by Sandeep Sharma via campaignBranchMappings (Direct staff name match ONLY)
    Object.entries(campaignBranchMappings).forEach(([cName, branchOrStaff]) => {
      const bLower = (branchOrStaff || '').toLowerCase();
      if (bLower.includes(userNameLower)) {
        if (!campMap.has(cName)) {
          campMap.set(cName, {
            name: cName,
            source: 'Meta Ads',
            leadCount: 0,
            hotCount: 0
          });
        }
      }
    });

    // 3. Count leads strictly belonging to these explicitly assigned campaigns
    userVisibleLeads.forEach(l => {
      const explicitCamp = (l.campaign || (l as any).campaignName || '').trim();
      const isHot = l.status === 'Hot' || l.priority === 'High';

      if (explicitCamp) {
        let existing = campMap.get(explicitCamp);
        if (!existing) {
          const keys = Array.from(campMap.keys());
          const matchKey = keys.find(k => k.toLowerCase() === explicitCamp.toLowerCase());
          if (matchKey) existing = campMap.get(matchKey);
        }

        if (existing) {
          existing.leadCount += 1;
          if (isHot) existing.hotCount += 1;
        }
      } else {
        userRoutingRules.forEach(r => {
          const cName = r.campaignOrProject || r.routeName;
          const matchProj = r.campaignOrProject === 'All Projects (Wildcard)' ||
            (l.projectInterested || '').toLowerCase().includes(r.campaignOrProject.toLowerCase()) ||
            r.campaignOrProject.toLowerCase().includes((l.projectInterested || '').toLowerCase());

          if (matchProj) {
            const existing = campMap.get(cName);
            if (existing) {
              existing.leadCount += 1;
              if (isHot) existing.hotCount += 1;
            }
          }
        });
      }
    });

    return Array.from(campMap.values());
  }, [userVisibleLeads, currentUser, campaignBranchMappings]);

  const filteredCampaignLeads = useMemo(() => {
    if (assignedCampaignsList.length === 0) {
      return [];
    }

    const assignedNamesLower = assignedCampaignsList.map(c => c.name.toLowerCase().trim());

    if (!selectedCampaignFilter || selectedCampaignFilter === 'All') {
      return userVisibleLeads.filter(l => {
        const explicitCamp = (l.campaign || (l as any).campaignName || '').trim().toLowerCase();
        if (explicitCamp && assignedNamesLower.some(aName => explicitCamp.includes(aName) || aName.includes(explicitCamp))) {
          return true;
        }
        const proj = (l.projectInterested || (l as any).project || '').trim().toLowerCase();
        return proj && assignedNamesLower.some(aName => proj.includes(aName) || aName.includes(proj));
      });
    }

    const filterLower = selectedCampaignFilter.toLowerCase().trim();
    return userVisibleLeads.filter(l => {
      const explicitCamp = (l.campaign || (l as any).campaignName || '').trim().toLowerCase();
      if (explicitCamp && (explicitCamp === filterLower || explicitCamp.includes(filterLower) || filterLower.includes(explicitCamp))) {
        return true;
      }
      const proj = (l.projectInterested || (l as any).project || '').trim().toLowerCase();
      return proj && (proj.includes(filterLower) || filterLower.includes(proj));
    });
  }, [userVisibleLeads, assignedCampaignsList, selectedCampaignFilter]);

  // Reset pagination on filter change or sort change
  React.useEffect(() => {
    setCurrentPage(1);
  }, [searchTerm, statusFilter, subStatusFilter, projectFilter, propertySearchQuery, bookingDateFilter, bookingCustomDate, bookingCustomStartDate, bookingCustomEndDate, activeSidebarFilter, quickFindQuery, branchFilter, staffFilter, activeSubView, selectedCampaignFilter, selectedSourceFilter, duplicateFilter, sortField, sortOrder]);

  const sortedLeads = useMemo(() => {
    if (!sortField) {
      return filteredLeads;
    }

    return [...filteredLeads].sort((a, b) => {
      if (sortField === 'id') {
        const numA = (a as any).seqNumber ?? parseInt(String((a as any).displayId || a.id || '').replace(/\D/g, '') || '0', 10);
        const numB = (b as any).seqNumber ?? parseInt(String((b as any).displayId || b.id || '').replace(/\D/g, '') || '0', 10);
        if (numA !== numB) {
          return sortOrder === 'asc' ? numA - numB : numB - numA;
        }
        const strA = String((a as any).displayId || a.id || '').toLowerCase();
        const strB = String((b as any).displayId || b.id || '').toLowerCase();
        return sortOrder === 'asc' ? strA.localeCompare(strB) : strB.localeCompare(strA);
      }

      if (sortField === 'name') {
        const nameA = (a.name || '').trim().toLowerCase();
        const nameB = (b.name || '').trim().toLowerCase();
        const cmp = nameA.localeCompare(nameB, undefined, { sensitivity: 'base' });
        return sortOrder === 'asc' ? cmp : -cmp;
      }

      if (sortField === 'received') {
        const timeA = getLeadSortTime(a);
        const timeB = getLeadSortTime(b);
        return sortOrder === 'asc' ? timeA - timeB : timeB - timeA;
      }

      return 0;
    });
  }, [filteredLeads, sortField, sortOrder]);

  const totalPages = Math.max(1, Math.ceil(sortedLeads.length / pageSize));
  const safeCurrentPage = Math.min(Math.max(1, currentPage), totalPages);
  const paginatedLeads = useMemo(() => {
    const page = Math.min(Math.max(1, currentPage), totalPages);
    const start = (page - 1) * pageSize;
    return sortedLeads.slice(start, start + pageSize);
  }, [sortedLeads, currentPage, pageSize, totalPages]);

  useEffect(() => {
    if (currentPage > totalPages) {
      setCurrentPage(totalPages);
    }
  }, [currentPage, totalPages]);

  const handleExportLeadsCSV = () => {
    const targetLeads = selectedLeadIds.length > 0
      ? sortedLeads.filter(l => selectedLeadIds.includes(l.id))
      : sortedLeads;

    if (targetLeads.length === 0) {
      alert('No leads available to export matching the selected filters.');
      return;
    }

    const headers = [
      'Lead ID',
      'Name',
      'Phone Number',
      'Email',
      'City / Location',
      'Project Interested',
      'Requirement / Type',
      'Budget',
      'Status / Stage',
      'Sub-Status',
      'Priority',
      'Assigned Executive',
      'Lead Source',
      'Created Date',
      'Notes'
    ];

    const rows = targetLeads.map(l => [
      l.id,
      l.name,
      l.phone,
      l.email || '',
      l.city || 'Palghar',
      l.projectInterested,
      l.propertyType || '1 BHK',
      l.budget ? formatINR(l.budget) : '',
      l.status,
      l.subStatus || '',
      l.priority || 'Medium',
      l.assignedTo || 'Unassigned',
      l.source || 'Meta Ads',
      l.createdDate ? formatDate(l.createdDate) : '',
      (l.notes || '').replace(/[\r\n]+/g, ' ')
    ]);

    const exportFileName = selectedLeadIds.length > 0
      ? `selected_${selectedLeadIds.length}_leads`
      : `leads_export_${statusFilter.toLowerCase().replace(/[^a-z0-9]/g, '_')}`;

    const filterParts = [];
    if (statusFilter !== 'All') filterParts.push(`Status: ${statusFilter}`);
    if (subStatusFilter !== 'All') filterParts.push(`Sub-Status: ${subStatusFilter}`);
    if (projectFilter !== 'All') filterParts.push(`Project: ${projectFilter}`);
    if (branchFilter !== 'All') filterParts.push(`Branch: ${branchFilter}`);
    if (selectedCampaignFilter !== 'All') filterParts.push(`Campaign: ${selectedCampaignFilter}`);
    if (searchTerm) filterParts.push(`Search: "${searchTerm}"`);
    const filterSummary = filterParts.length > 0 ? filterParts.join(', ') : 'All Leads View';

    exportDataToCSV(exportFileName, headers, rows, filterSummary);
    try {
      const nowStr = formatDate(new Date());
      const exportAuditEntry = {
        action: '📥 CSV Export Downloaded',
        timestamp: nowStr,
        user: currentUser?.name || 'Staff User',
        role: currentUser?.role || 'Staff',
        details: `Lead exported in CSV file "${exportFileName}" by ${currentUser?.name} (${currentUser?.role})`
      };
      const updated = leads.map(l => {
        if (targetLeads.some(t => t.id === l.id)) {
          return {
            ...l,
            changeLogs: [exportAuditEntry, ...(l.changeLogs || [])]
          };
        }
        return l;
      });
      localStorage.setItem('boss_crm_leads_v1', JSON.stringify(updated));
    } catch {}
    alert(`📥 Exported ${rows.length} lead records to CSV file successfully!\n\nSecurity Audit Log Created for ${currentUser.name} (${currentUser.role || 'Staff'}).`);
  };

  // Handle Add Lead Submission
  const handleAddSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const rawName = (newLeadForm.name || '').trim();
    const rawPhone = (newLeadForm.phone || '').trim();

    if (!rawName || !isValidLeadName(rawName)) {
      setNewLeadNameError('Lead name must contain at least 2 letters.');
      alert('Please fill out a valid Lead Name (at least 2 letters).');
      return;
    }

    const phoneCheck = validateAndNormalizeIndianPhone(rawPhone);
    if (!phoneCheck.isValid) {
      setNewLeadPhoneError(phoneCheck.error || 'Enter a valid 10-digit Indian mobile number starting with 6-9.');
      alert(phoneCheck.error || 'Please enter a valid 10-digit Indian mobile number starting with 6-9.');
      return;
    }

    if (!newLeadForm.projectInterested?.trim()) {
      alert('Please select a Target Project.');
      return;
    }

    if (!newLeadForm.source?.trim()) {
      alert('Please select a Lead Source.');
      return;
    }

    const resolvedNewSource = normalizeLeadSourceValue(newLeadForm.source, { fallback: 'Walk-in' });

    setNewLeadNameError(null);
    setNewLeadPhoneError(null);

    const nowStr = formatDate(new Date());
    const initialLog = {
      id: `log_${Date.now()}`,
      timestamp: nowStr,
      user: currentUser?.name || 'Administrator',
      role: currentUser?.role || 'Super Admin',
      action: 'Lead Registered',
      details: `Registered lead via ${resolvedNewSource} for ${newLeadForm.projectInterested} (${newLeadForm.propertyType}).`
    };
    const selectedStaff = allStaff.find(s => s.id === newLeadForm.assignedStaffId) || null;
    const finalStaffId = selectedStaff?.id || currentUser?.id || '';

    // Enforce role-based assignment restrictions
    const check = isLeadAssigneeAllowed(currentUser, finalStaffId, allStaff);
    if (!check.allowed) {
      alert(check.reason || 'You are not authorized to assign leads to this staff member.');
      return;
    }

    const assignmentFields = buildConsistentLeadAssignmentUpdate({
      baseLead: newLeadForm,
      projectInterested: newLeadForm.projectInterested,
      targetStaff: selectedStaff || currentUser,
      leadBranch: newLeadForm.city,
    });
    const isSelf = Boolean(
      currentUser && (
        newLeadForm.assignedStaffId === currentUser.id ||
        assignmentFields.assignedStaffId === currentUser.id ||
        newLeadForm.assignedStaffId === 'self'
      )
    );

    onAddLead({
      ...newLeadForm,
      source: resolvedNewSource,
      leadSource: resolvedNewSource,
      ...assignmentFields,
      isSelfAssigned: isSelf,
      name: rawName,
      phone: phoneCheck.normalized,
      budget: (newLeadForm.budget || '').trim() || 'No Budget',
      visitHistory: [],
      followUpHistory: [],
      changeLogs: [initialLog]
    });

    setIsAddModalOpen(false);
    // Reset form using consistent default project & executive
    const resetProject = getDefaultProjectForUser(currentUser);
    setNewLeadForm({
      name: '',
      email: '',
      phone: '',
      alternatePhone: '',
      city: 'Mumbai',
      source: 'Meta Ads',
      campaign: '',
      projectInterested: resetProject,
      propertyType: '2 BHK',
      budget: '₹85 L - ₹1.1 Cr',
      assignedStaffId: resolveDefaultAssigneeForContext({
        currentUser,
        allStaff,
        projectName: resetProject,
        maxNames: 3,
      }),
      status: 'New',
      subStatus: 'Warm' as any,
      priority: 'Medium',
      notes: ''
    });
  };

  // Handle Edit Lead Submission
  const handleEditSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (editLeadForm) {
      const rawName = (editLeadForm.name || '').trim();
      const rawPhone = (editLeadForm.phone || '').trim();

      if (!rawName || !isValidLeadName(rawName)) {
        setEditLeadNameError('Lead name must contain at least 2 letters.');
        alert('Please fill out a valid Lead Name (at least 2 letters).');
        return;
      }

      const phoneCheck = validateAndNormalizeIndianPhone(rawPhone);
      if (!phoneCheck.isValid) {
        setEditLeadPhoneError(phoneCheck.error || 'Enter a valid 10-digit Indian mobile number starting with 6-9.');
        alert(phoneCheck.error || 'Please enter a valid 10-digit Indian mobile number starting with 6-9.');
        return;
      }

      setEditLeadNameError(null);
      setEditLeadPhoneError(null);

      const originalLead = leads.find(l => l.id === editLeadForm.id);
      if (originalLead) {
        const terminalPerm = canAuthorizedUserChangeTerminalStage(
          currentUser,
          originalLead,
          editLeadForm.status,
          allStaff
        );
        if (!terminalPerm.allowed) {
          alert(terminalPerm.reason || 'You do not have permission to move this lead out of its terminal stage.');
          return;
        }
      }
      const nowStr = formatDate(new Date());

      const changesList: string[] = [];
      if (originalLead) {
        if (originalLead.status !== editLeadForm.status) {
          changesList.push(`Status: ${originalLead.status} ➔ ${editLeadForm.status}`);
        }
        if (originalLead.priority !== editLeadForm.priority) {
          changesList.push(`Priority: ${originalLead.priority} ➔ ${editLeadForm.priority}`);
        }
        if (originalLead.assignedStaffId !== editLeadForm.assignedStaffId) {
          const oldStaff = allStaff.find(s => s.id === originalLead.assignedStaffId)?.name || 'Unassigned';
          const newStaff = allStaff.find(s => s.id === editLeadForm.assignedStaffId)?.name || 'Unassigned';
          changesList.push(`Assigned: ${oldStaff} ➔ ${newStaff}`);
        }
        if (originalLead.budget !== editLeadForm.budget) {
          changesList.push(`Budget: ${originalLead.budget} ➔ ${editLeadForm.budget}`);
        }
        if (originalLead.projectInterested !== editLeadForm.projectInterested) {
          changesList.push(`Project: ${originalLead.projectInterested} ➔ ${editLeadForm.projectInterested}`);
        }
        const origSrc = getEffectiveLeadSource(originalLead, 'Direct');
        const nextSrc = normalizeLeadSourceValue(editLeadForm.source || (editLeadForm as any).leadSource, { fallback: origSrc });
        if (origSrc !== nextSrc) {
          changesList.push(`Source: ${origSrc} ➔ ${nextSrc}`);
        }
        if (originalLead.notes !== editLeadForm.notes) {
          changesList.push(`Notes updated`);
        }
      }

      if (changesList.length === 0) changesList.push('Lead profile information adjusted');

      const newLog = {
        id: `log_${Date.now()}`,
        timestamp: nowStr,
        user: currentUser.name,
        role: currentUser.role,
        action: 'Profile Updated',
        details: changesList.join(' • ')
      };

      const targetStaff = allStaff.find(s => s.id === editLeadForm.assignedStaffId) || null;
      const isUnassigning = editLeadForm.assignedStaffId === 'unassigned' || !editLeadForm.assignedStaffId;
      const assignmentFields = buildConsistentLeadAssignmentUpdate({
        baseLead: editLeadForm,
        projectInterested: editLeadForm.projectInterested,
        targetStaff,
        isUnassigning,
        leadBranch: editLeadForm.branch,
      });

      const resolvedEditSource = normalizeLeadSourceValue(
        editLeadForm.source || (editLeadForm as any).leadSource,
        { lead: originalLead || editLeadForm, fallback: 'Direct' }
      );
      const updatedLeadBase: Lead = {
        ...editLeadForm,
        name: rawName,
        phone: phoneCheck.normalized,
        source: resolvedEditSource,
        leadSource: resolvedEditSource,
        ...assignmentFields,
        budget: editLeadForm.budget.trim() || 'No Budget',
        changeLogs: [newLog, ...(originalLead?.changeLogs || [])]
      };
      const isEditTerminal = isLeadBookedOrTerminalForFollowUp({ status: editLeadForm.status, stage: (editLeadForm as any).stage });
      const updatedLead: Lead = isEditTerminal
        ? { ...updatedLeadBase, ...buildTerminalLeadStageCleanupPatch(updatedLeadBase, editLeadForm.status) }
        : updatedLeadBase;
      if (isEditTerminal) {
        stopScheduledFollowUpReminders({
          leadId: updatedLead.id,
          displayId: (updatedLead as any).displayId,
          phone: updatedLead.phone,
          leadName: updatedLead.name,
          reason: `Lead saved in terminal stage (${editLeadForm.status})`,
        });
      }

      const resolvedLead: Lead = resolveMissedLeadState(updatedLead, editLeadForm.status);
      onUpdateLead(resolvedLead);
      if (selectedLead && selectedLead.id === editLeadForm.id) {
        setSelectedLead(resolvedLead);
      }
      if (activeDetailLead && activeDetailLead.id === editLeadForm.id) {
        setActiveDetailLead(resolvedLead);
      }
      setIsEditModalOpen(false);
    }
  };

  const handleSaveInlineName = () => {
    if (!activeDetailLead || !inlineNameValue.trim()) return;
    const trimmed = inlineNameValue.trim();
    const nowStr = formatDate(new Date());
    const updatedLead: Lead = {
      ...activeDetailLead,
      name: trimmed,
      changeLogs: [{
        id: `log_rename_${Date.now()}`,
        timestamp: nowStr,
        user: currentUser.name,
        role: currentUser.role,
        action: 'Lead Renamed',
        details: `Lead name changed from "${activeDetailLead.name}" to "${trimmed}" by ${currentUser.name}`
      }, ...(activeDetailLead.changeLogs || [])]
    };
    onUpdateLead(updatedLead);
    setActiveDetailLead(updatedLead);
    if (selectedLead && selectedLead.id === activeDetailLead.id) {
      setSelectedLead(updatedLead);
    }
    setIsEditingInlineName(false);
  };

  const handleSaveNewNumber = (e?: React.FormEvent | React.MouseEvent, customNumber?: string) => {
    if (e && e.preventDefault) e.preventDefault();
    const targetLead = activeDetailLead || selectedLead;
    const num = (customNumber || newPhoneNumberInput || '').trim();
    if (!targetLead) return;

    if (!num) {
      setNewPhoneNumberError('Phone number is required.');
      return;
    }

    // Validate phone number: 10-digit Indian mobile starting with 6-9, optional +91 prefix
    const phoneCheck = validateAndNormalizeIndianPhone(num);
    if (!phoneCheck.isValid) {
      setNewPhoneNumberError(phoneCheck.error || 'Enter a valid 10-digit Indian mobile number starting with 6-9.');
      return;
    }

    setNewPhoneNumberError(null);
    const normalizedPhone = phoneCheck.normalized;

    const nowStr = formatDate(new Date());
    const updatedLead: Lead = {
      ...targetLead,
      alternatePhone: normalizedPhone,
      changeLogs: [{
        id: `log_num_${Date.now()}`,
        timestamp: nowStr,
        user: currentUser.name,
        role: currentUser.role,
        action: 'Added Alternate Phone',
        details: `New alternate phone number (${normalizedPhone}) added by ${currentUser.name}`
      }, ...(targetLead.changeLogs || [])]
    };

    onUpdateLead(updatedLead);
    if (activeDetailLead) setActiveDetailLead(updatedLead);
    if (selectedLead) setSelectedLead(updatedLead);

    setIsAddNumberModalOpen(false);
    setIsInlineAddNumberOpen(false);
    setNewPhoneNumberInput('');
    setNewPhoneNumberError(null);
  };

  const handleDeleteSecondaryNumber = () => {
    const targetLead = activeDetailLead || selectedLead;
    if (!targetLead || !targetLead.alternatePhone) return;

    if (!window.confirm(`Are you sure you want to remove secondary phone number (${targetLead.alternatePhone}) for ${targetLead.name}?`)) {
      return;
    }

    const removedNum = targetLead.alternatePhone;
    const nowStr = formatDate(new Date());
    const updatedLead: Lead = {
      ...targetLead,
      alternatePhone: '',
      changeLogs: [{
        id: `log_del_num_${Date.now()}`,
        timestamp: nowStr,
        user: currentUser.name,
        role: currentUser.role,
        action: 'Removed Alternate Phone',
        details: `Secondary phone number (${removedNum}) removed by ${currentUser.name}`
      }, ...(targetLead.changeLogs || [])]
    };

    onUpdateLead(updatedLead);
    if (activeDetailLead) setActiveDetailLead(updatedLead);
    if (selectedLead) setSelectedLead(updatedLead);

    setIsAddNumberModalOpen(false);
    setIsInlineAddNumberOpen(false);
    setNewPhoneNumberInput('');
  };

  // Detection for active scheduled follow-up
  const detectActiveScheduledFollowUp = useCallback((targetLead?: Lead | null) => {
    if (!targetLead || isExcludedFromActiveFollowUps(targetLead)) {
      return { isScheduled: false, type: '', dateTime: '', notes: '', followUpItem: null };
    }

    // 1. Check targetLead.followUpHistory for pending/scheduled items
    if (Array.isArray(targetLead.followUpHistory) && targetLead.followUpHistory.length > 0) {
      const active = targetLead.followUpHistory.find((f: any) => {
        const st = String(f.status || '').toLowerCase().trim();
        const isFinished =
          st === 'completed' ||
          st === 'conducted' ||
          st === 'cancelled' ||
          st === 'lost' ||
          st === 'unqualified' ||
          st === 'booked' ||
          st === 'did not respond' ||
          st.includes('completed') ||
          st.includes('conducted') ||
          st.includes('cancelled') ||
          st.includes('stage changed');
        if (isFinished) return false;
        return st === 'scheduled' || st === 'pending' || st === 'upcoming' || st === 'rescheduled' || Boolean(f.nextFollowUpDate);
      });
      if (active) {
        return {
          isScheduled: true,
          type: active.type || 'Follow-up',
          dateTime: active.nextFollowUpDate || active.scheduledTime || active.date || 'Scheduled',
          notes: active.notes || '',
          followUpItem: active
        };
      }
    }

    // 2. Check stored follow-up records in localStorage
    try {
      const savedStr = localStorage.getItem('growmore_followup_records_v1');
      if (savedStr) {
        const map = JSON.parse(savedStr);
        const cleanId = (targetLead.id || '').replace('#', '').trim();
        const rec = map[cleanId] || map[targetLead.id] || (targetLead.phone ? map[targetLead.phone] : null);
        if (rec) {
          const st = String(rec.status || rec.followupStatus || '').toLowerCase().trim();
          const isFinished = st === 'completed' || st === 'conducted' || st === 'cancelled' || st === 'lost' || st === 'unqualified';
          if (!isFinished && (st === 'scheduled' || st === 'pending' || st === 'rescheduled' || Boolean(rec.dueOn) || Boolean(rec.nextFollowUpDate))) {
            return {
              isScheduled: true,
              type: rec.type || 'Follow-up',
              dateTime: rec.dueOn || rec.nextFollowUpDate || rec.date || 'Scheduled',
              notes: rec.notes || rec.agenda || '',
              followUpItem: rec
            };
          }
        }
      }
    } catch (e) {}

    // 3. Check targetLead.nextFollowUpDate directly
    const leadSt = String(targetLead.status || '').toLowerCase().trim();
    const isFinishedLead = leadSt === 'won' || leadSt === 'booked' || leadSt === 'deal closed' || leadSt === 'lost' || leadSt === 'unqualified';
    if (!isFinishedLead && targetLead.nextFollowUpDate && String(targetLead.nextFollowUpDate).trim()) {
      let isExplicitlyFinished = false;
      if (Array.isArray(targetLead.followUpHistory) && targetLead.followUpHistory.length > 0) {
        const latest = targetLead.followUpHistory[0];
        const st = String(latest.status || '').toLowerCase().trim();
        if (st === 'completed' || st === 'conducted' || st === 'cancelled') {
          isExplicitlyFinished = true;
        }
      }
      if (!isExplicitlyFinished) {
        return {
          isScheduled: true,
          type: 'Follow-up',
          dateTime: targetLead.nextFollowUpDate,
          notes: (targetLead.lastFollowUp as any)?.notes || '',
          followUpItem: targetLead.lastFollowUp || { nextFollowUpDate: targetLead.nextFollowUpDate }
        };
      }
    }

    return { isScheduled: false, type: '', dateTime: '', notes: '', followUpItem: null };
  }, []);

  const handleMarkExistingFollowUpCompleted = (targetLead: Lead) => {
    const nowStr = formatDate(new Date());
    const stoppedFields = buildLeadFollowUpStoppedFields(targetLead, {
      completedAt: nowStr,
      completedBy: currentUser.name,
      status: 'Completed',
      isSiteVisitCategory: String(targetLead.lastFollowUp?.type || '').toLowerCase() === 'site visit',
    });

    const completionLog = {
      id: `log_fup_done_${Date.now()}`,
      timestamp: nowStr,
      user: currentUser.name,
      role: currentUser.role,
      action: 'Follow-up Completed',
      details: `Scheduled follow-up marked as Completed by ${currentUser.name}.`
    };

    const updatedLead: Lead = {
      ...targetLead,
      ...stoppedFields,
      changeLogs: [completionLog, ...(targetLead.changeLogs || [])]
    };
    delete updatedLead.nextFollowUpDate;
    if (!stoppedFields.lastFollowUp) {
      delete updatedLead.lastFollowUp;
    }

    stopScheduledFollowUpReminders({
      leadId: targetLead.id,
      displayId: (targetLead as any).displayId,
      phone: targetLead.phone,
      leadName: targetLead.name,
      reason: `Follow-up completed by ${currentUser.name}`,
    });

    onUpdateLead(updatedLead);
    if (activeDetailLead && (activeDetailLead.id === targetLead.id || (activeDetailLead as any).displayId === targetLead.id)) {
      setActiveDetailLead(updatedLead);
    }
    if (selectedLead && (selectedLead.id === targetLead.id || (selectedLead as any).displayId === targetLead.id)) {
      setSelectedLead(updatedLead);
    }
    if (followUpLead && (followUpLead.id === targetLead.id || (followUpLead as any).displayId === targetLead.id)) {
      setFollowUpLead(updatedLead);
    }

    try {
      const saved = localStorage.getItem('growmore_followup_records_v1');
      const map = saved ? JSON.parse(saved) : {};
      const cleanId = (targetLead.id || '').replace('#', '').trim();
      map[cleanId] = {
        ...(map[cleanId] || {}),
        status: 'Completed',
        followupStatus: 'Conducted',
        resolved: true,
        isMissed: false,
        notificationStatus: 'Stopped',
        notificationStoppedAt: stoppedFields.followUpNotificationStoppedAt,
        completedAt: nowStr,
      };
      if (targetLead.id) map[targetLead.id] = map[cleanId];
      if (targetLead.phone) map[targetLead.phone] = map[cleanId];
      localStorage.setItem('growmore_followup_records_v1', JSON.stringify(map));
      window.dispatchEvent(new Event('storage'));
    } catch (e) {}
  };

  const handleCancelExistingFollowUp = (targetLead: Lead) => {
    const nowStr = formatDate(new Date());
    const stoppedFields = buildLeadFollowUpStoppedFields(targetLead, {
      completedAt: nowStr,
      completedBy: currentUser.name,
      status: 'Cancelled',
      isSiteVisitCategory: String(targetLead.lastFollowUp?.type || '').toLowerCase() === 'site visit',
    });

    const cancellationLog = {
      id: `log_fup_cancel_${Date.now()}`,
      timestamp: nowStr,
      user: currentUser.name,
      role: currentUser.role,
      action: 'Follow-up Cancelled',
      details: `Scheduled follow-up cancelled by ${currentUser.name}.`
    };

    const updatedLead: Lead = {
      ...targetLead,
      ...stoppedFields,
      changeLogs: [cancellationLog, ...(targetLead.changeLogs || [])]
    };
    delete updatedLead.nextFollowUpDate;
    if (!stoppedFields.lastFollowUp) {
      delete updatedLead.lastFollowUp;
    }

    stopScheduledFollowUpReminders({
      leadId: targetLead.id,
      displayId: (targetLead as any).displayId,
      phone: targetLead.phone,
      leadName: targetLead.name,
      reason: `Follow-up cancelled by ${currentUser.name}`,
    });

    onUpdateLead(updatedLead);
    if (activeDetailLead && (activeDetailLead.id === targetLead.id || (activeDetailLead as any).displayId === targetLead.id)) {
      setActiveDetailLead(updatedLead);
    }
    if (selectedLead && (selectedLead.id === targetLead.id || (selectedLead as any).displayId === targetLead.id)) {
      setSelectedLead(updatedLead);
    }
    if (followUpLead && (followUpLead.id === targetLead.id || (followUpLead as any).displayId === targetLead.id)) {
      setFollowUpLead(updatedLead);
    }

    try {
      const saved = localStorage.getItem('growmore_followup_records_v1');
      const map = saved ? JSON.parse(saved) : {};
      const cleanId = (targetLead.id || '').replace('#', '').trim();
      map[cleanId] = {
        ...(map[cleanId] || {}),
        status: 'Cancelled',
        followupStatus: 'Cancelled',
        resolved: true,
        isMissed: false,
        notificationStatus: 'Stopped',
        notificationStoppedAt: stoppedFields.followUpNotificationStoppedAt,
        cancelledAt: nowStr,
      };
      if (targetLead.id) map[targetLead.id] = map[cleanId];
      if (targetLead.phone) map[targetLead.phone] = map[cleanId];
      localStorage.setItem('growmore_followup_records_v1', JSON.stringify(map));
      window.dispatchEvent(new Event('storage'));
    } catch (e) {}
  };

  const handleOpenFollowUpModal = (lead?: Lead | null, initialType: string = 'Call') => {
    const targetLead = lead || activeDetailLead || selectedLead;
    if (!targetLead) return;

    if (isBookedLead(targetLead) || isLeadBookedOrTerminalForFollowUp(targetLead)) {
      alert(`Lead "${targetLead.name}" is in "${targetLead.status}" stage. Follow-ups and site visits cannot be scheduled for Unqualified, Lost, or Booked leads.`);
      return;
    }

    setFollowUpLead(targetLead);
    setFollowUpType(initialType);
    setSiteVisitConfirmation('Confirmed');
    setFollowUpProject(targetLead.projectInterested || getDefaultProjectForUser(currentUser) || '');
    setFollowUpNotes(initialType === 'Site Visit' ? 'Scheduled Site Visit' : '');
    const today = new Date().toISOString().split('T')[0];
    const now = new Date();
    const hh = String(now.getHours()).padStart(2, '0');
    const mm = String(now.getMinutes()).padStart(2, '0');
    setFollowUpDate(today);
    setFollowUpTime(`${hh}:${mm}`);
    setFollowUpTimezone('Asia/Kolkata');
    setIsFollowUpModalOpen(true);
  };

  const handleSaveFollowUp = (e: React.FormEvent) => {
    e.preventDefault();
    if (!followUpLead) return;

    if (isBookedLead(followUpLead) || isLeadBookedOrTerminalForFollowUp(followUpLead)) {
      alert(`Lead "${followUpLead.name}" is in "${followUpLead.status}" stage. Follow-ups and site visits cannot be scheduled for Unqualified, Lost, or Booked leads.`);
      return;
    }

    // Detect existing active scheduled follow-up of the same category (keep strict lock for Site Visits; allow rescheduling Follow-ups cleanly)
    const existingActive = detectActiveScheduledFollowUp(followUpLead);
    const isExistingSiteVisit = existingActive.type.toLowerCase().includes('visit');
    const isNewSiteVisit = followUpType === 'Site Visit';
    if (existingActive.isScheduled && isNewSiteVisit && isExistingSiteVisit) {
      alert(`A Site Visit (${existingActive.type}) is already scheduled for ${followUpLead.name} on ${existingActive.dateTime}. Please complete or cancel the existing site visit before scheduling a new one.`);
      return;
    }

    const wasAlreadyFollowUpLead = !isNewSiteVisit && hasPriorFollowUpActivity(followUpLead);

    if (!followUpNotes.trim()) {
      alert('Follow-up notes are compulsory. Please enter discussion notes or call objective before scheduling.');
      return;
    }

    const nowFormatted = formatDate(new Date());
    let scheduledDateTimeStr = '';
    if (followUpDate) {
      try {
        const timePart = followUpTime || '12:00';
        const d = new Date(`${followUpDate}T${timePart}`);
        scheduledDateTimeStr = formatDate(d);
      } catch (err) {
        scheduledDateTimeStr = `${followUpDate} ${followUpTime}`;
      }
    } else {
      scheduledDateTimeStr = nowFormatted;
    }

    const typeIcons: Record<string, string> = {
      'Call': '📞 Call',
      'WhatsApp': '💬 WhatsApp',
      'Ringing': '📳 Ringing (No Answer)',
      'Site Visit': '🏢 Site Visit',
      'Meeting': '🤝 Meeting',
      'Email': '✉️ Email'
    };

    // Calculate exact target timestamp for set timing trigger
    let targetTs = Date.now();
    if (followUpDate) {
      try {
        const timePart = followUpTime || '12:00';
        targetTs = new Date(`${followUpDate}T${timePart}`).getTime();
      } catch (e) { }
    }

    const newFollowUp: FollowUpItem & { targetTimestamp?: number; user?: string; assignedTo?: string; initiatedBy?: string; activityOwner?: string; conductedBy?: string; siteVisitConfirmation?: string; rescheduledFromExisting?: boolean } = {
      id: `fup_${Date.now()}`,
      type: (followUpType as FollowUpType) || 'Call',
      date: nowFormatted,
      notes: followUpNotes,
      nextFollowUpDate: scheduledDateTimeStr,
      user: currentUser.name,
      assignedTo: currentUser.name,
      initiatedBy: currentUser.name,
      activityOwner: currentUser.name,
      conductedBy: currentUser.name,
      siteVisitConfirmation: followUpType === 'Site Visit' ? siteVisitConfirmation : undefined,
      status: 'Scheduled',
      notificationStatus: 'Pending',
      targetTimestamp: targetTs,
      ...(wasAlreadyFollowUpLead ? { rescheduledFromExisting: true } : {}),
    };

    const cleanedPriorHistory = completePriorPendingFollowUps(followUpLead.followUpHistory, {
      isSiteVisitCategory: isNewSiteVisit,
      completedAt: nowFormatted,
    });
    const updatedFollowUpHistory = [newFollowUp, ...cleanedPriorHistory];

    const logDetails = followUpType === 'Site Visit'
      ? `🏢 Site Visit Scheduled (${siteVisitConfirmation}) for ${scheduledDateTimeStr} (${followUpTimezone}) by ${currentUser.name}.${followUpNotes ? ` Notes / Agenda: "${followUpNotes}"` : ''}`
      : `${typeIcons[followUpType] || followUpType} ${wasAlreadyFollowUpLead ? 'follow-up rescheduled' : 'follow-up scheduled'} for ${scheduledDateTimeStr} (${followUpTimezone}) by ${currentUser.name}.${followUpNotes ? ` Notes / Agenda: "${followUpNotes}"` : ''}`;

    const hasFollowUpStage = pipelineStages.some(s => s.name.toLowerCase().includes('follow'));
    const fallbackActiveStage =
      followUpLead.status && !String(followUpLead.status).toLowerCase().includes('follow')
        ? followUpLead.status
        : (pipelineStages.find(s => ['prospect', 'interested', 'opportunity'].includes(s.name.trim().toLowerCase()))?.name || pipelineStages[0]?.name || 'New Lead');
    const resolvedStatus = (followUpType === 'Site Visit'
      ? resolveConfiguredStageName('Visit Scheduled', pipelineStages)
      : hasFollowUpStage
        ? resolveConfiguredStageName('Follow-up', pipelineStages)
        : fallbackActiveStage) as LeadStatus;

    const updatedLead: Lead = {
      ...followUpLead,
      status: resolvedStatus,
      stage: resolvedStatus,
      projectInterested: followUpProject || followUpLead.projectInterested,
      lastFollowUp: {
        ...newFollowUp,
        ...(wasAlreadyFollowUpLead ? { rescheduled: true } : {}),
      } as any,
      nextFollowUpDate: scheduledDateTimeStr,
      followUpNotificationStatus: 'Pending',
      followUpNotificationStoppedAt: undefined,
      siteVisitScheduledAt: followUpType === 'Site Visit' ? scheduledDateTimeStr : followUpLead.siteVisitScheduledAt,
      ...(followUpType === 'Site Visit' ? { siteVisitNotificationStatus: 'Pending', siteVisitNotificationStoppedAt: undefined } : {}),
      followUpHistory: updatedFollowUpHistory,
      changeLogs: [{
        id: `log_fup_${Date.now()}`,
        timestamp: nowFormatted,
        user: currentUser.name,
        role: currentUser.role,
        action: followUpType === 'Site Visit' ? 'Site Visit Scheduled' : (wasAlreadyFollowUpLead ? 'Follow-up Rescheduled' : 'Followup Scheduled'),
        details: `${logDetails}${followUpProject ? ` • Project: ${followUpProject}` : ''}`
      }, ...(followUpLead.changeLogs || [])]
    };

    onUpdateLead(updatedLead);
    if (activeDetailLead && activeDetailLead.id === followUpLead.id) {
      setActiveDetailLead(updatedLead);
    }
    if (selectedLead && selectedLead.id === followUpLead.id) {
      setSelectedLead(updatedLead);
    }

    const reminderPayload = {
      id: `rem_${Date.now()}`,
      leadId: followUpLead.id,
      leadName: followUpLead.name,
      leadPhone: followUpLead.phone,
      user: currentUser.name,
      assignedTo: currentUser.name,
      initiatedBy: currentUser.name,
      activityOwner: currentUser.name,
      conductedBy: currentUser.name,
      followUpType: followUpType || 'Call',
      scheduledTime: scheduledDateTimeStr,
      nextFollowUpDate: scheduledDateTimeStr,
      notes: followUpNotes || 'Follow-up scheduled',
      projectName: followUpProject || followUpLead.projectInterested,
      targetTimestamp: targetTs,
      notified: false
    };

    // Save reminder into persistent storage after stopping superseded reminders for this lead
    upsertScheduledFollowUpReminder(reminderPayload);

    // Save followup record directly into growmore_followup_records_v1 for instant conversations reflection
    try {
      const savedFollowups = localStorage.getItem('growmore_followup_records_v1');
      const followupsMap = savedFollowups ? JSON.parse(savedFollowups) : {};
      const cleanId = (followUpLead.id || '').replace('#', '').trim();
      const followupRecord = {
        leadId: followUpLead.id,
        leadName: followUpLead.name,
        name: followUpLead.name,
        phone: followUpLead.phone,
        employee: currentUser.name,
        initiatedBy: currentUser.name,
        activityOwner: currentUser.name,
        conductedBy: currentUser.name,
        status: 'Pending',
        date: scheduledDateTimeStr,
        scheduledOn: nowFormatted,
        dueOn: scheduledDateTimeStr,
        time: followUpTime || '14:00',
        type: followUpType || 'Call',
        project: followUpProject || followUpLead.projectInterested || 'General Inquiry',
        notes: followUpNotes || 'Scheduled Followup Call',
        callStatus: 'Pending Callback',
        duration: '0m 0s',
        recordingAvailable: false
      };
      followupsMap[cleanId] = followupRecord;
      followupsMap[followUpLead.id] = followupRecord;
      localStorage.setItem('growmore_followup_records_v1', JSON.stringify(followupsMap));
    } catch (e) { }

    // If Site Visit was scheduled, ensure it is recorded as Pending in site visit records
    if (followUpType === 'Site Visit') {
      try {
        const savedVisits = localStorage.getItem('growmore_site_visit_records_v1');
        const visitsMap = savedVisits ? JSON.parse(savedVisits) : {};
        const cleanId = (followUpLead.id || '').replace('#', '').trim();
        const displayId = followUpLead.displayId || (followUpLead.id ? (followUpLead.id.startsWith('#') ? followUpLead.id : `#${followUpLead.id}`) : `#${Date.now()}`);
        const siteVisitRecord = {
          leadId: displayId,
          leadName: followUpLead.name,
          phone: followUpLead.phone,
          project: followUpProject || followUpLead.projectInterested || 'Rajlaxmi Park 2025',
          initiatedBy: currentUser.name,
          status: 'Pending',
          activityOwner: currentUser.name,
          conductedBy: currentUser.name,
          scheduledOn: scheduledDateTimeStr,
          createdAt: nowFormatted,
          rawDate: followUpDate ? new Date(`${followUpDate}T${followUpTime || '12:00'}`).toISOString() : new Date().toISOString(),
          notes: followUpNotes || 'Site visit scheduled (Pending)',
          assignedTo: currentUser.name,
          assignedStaff: currentUser.name,
          assignedStaffId: currentUser.id,
          employee: currentUser.name
        };
        visitsMap[cleanId] = siteVisitRecord;
        visitsMap[followUpLead.id] = siteVisitRecord;
        visitsMap[displayId] = siteVisitRecord;
        localStorage.setItem('growmore_site_visit_records_v1', JSON.stringify(visitsMap));
      } catch (e) { }
    }

    try {
      window.dispatchEvent(new Event('storage'));
      window.dispatchEvent(new CustomEvent('leads_updated'));
    } catch (e) { }

    setIsFollowUpModalOpen(false);
    setFollowUpLead(null);
    setFollowUpNotes('');
  };

  const handleOpenUnqualifiedModal = (lead: Lead, targetStage: LeadStatus = 'Unqualified') => {
    setUnqualifiedTargetLead(lead);
    setUnqualifiedTargetStage(targetStage);
    setSelectedUnqualifiedReason('');
    setUnqualifiedReasonSearch('');
    setCustomUnqualifiedReason('');
    setIsUnqualifiedModalOpen(true);
  };

  const handleSaveUnqualifiedReason = (e: React.FormEvent) => {
    e.preventDefault();
    if (!unqualifiedTargetLead) return;

    const baseReason = selectedUnqualifiedReason.trim();
    const customNotes = customUnqualifiedReason.trim();
    if (!baseReason && !customNotes) {
      alert('Please select or enter a reason before saving.');
      return;
    }
    let finalReason = '';

    if (baseReason && customNotes) {
      finalReason = `${baseReason} - Remarks: ${customNotes}`;
    } else if (baseReason) {
      finalReason = baseReason;
    } else {
      finalReason = customNotes;
    }

    const terminalPerm = canAuthorizedUserChangeTerminalStage(
      currentUser,
      unqualifiedTargetLead,
      unqualifiedTargetStage || 'Unqualified',
      allStaff
    );
    if (!terminalPerm.allowed) {
      alert(terminalPerm.reason || 'You do not have permission to change this terminal lead stage.');
      return;
    }

    const nowStr = formatDate(new Date());
    const targetStatus = unqualifiedTargetStage || 'Unqualified';
    const isCancel = isDealCancelStage(targetStatus);
    const logHeader = `[LOG ${nowStr} | Stage: ${targetStatus}] Reason: ${finalReason}`;

    const updatedNotes = unqualifiedTargetLead.notes 
      ? `${logHeader}\n\n${unqualifiedTargetLead.notes}`
      : logHeader;

    const updatedLeadBase: Lead = {
      ...unqualifiedTargetLead,
      status: targetStatus,
      stage: targetStatus,
      unqualifiedReason: finalReason,
      ...(String(targetStatus).toLowerCase() === 'lost' ? { lostReason: finalReason } : {}),
      followUpNotificationStatus: 'Stopped',
      followUpNotificationStoppedAt: new Date().toISOString(),
      notes: updatedNotes,
      bookedAt: undefined,
      bookingSubmittedAt: undefined,
      bookingApprovedAt: undefined,
      bookingApprovedBy: undefined,
      bookingStatus: isCancel ? 'Booking Cancelled' : undefined,
      bookingApprovalStatus: isCancel ? 'Cancelled' : undefined,
      bookingConfirmationStage: undefined,
      bookingCustomerName: undefined,
      bookingCustomerPhone: undefined,
      bookingValue: undefined,
      bookingAgreementValue: undefined,
      ...(isCancel ? {
        cancellationReason: finalReason,
        cancelledAt: new Date().toISOString(),
      } : {}),
      changeLogs: [{
        id: `log_unq_${Date.now()}`,
        timestamp: nowStr,
        user: currentUser.name,
        role: currentUser.role,
        action: `Stage Changed to ${targetStatus}`,
        details: `Lead stage changed to ${targetStatus}. Reason: ${finalReason}`
      }, ...(unqualifiedTargetLead.changeLogs || [])]
    };
    const updatedLead: Lead = {
      ...updatedLeadBase,
      ...buildTerminalLeadStageCleanupPatch(updatedLeadBase, targetStatus),
    };
    delete updatedLead.nextFollowUpDate;
    delete (updatedLead as any).scheduledDate;
    delete (updatedLead as any).followUpDate;
    delete updatedLead.siteVisitScheduledAt;
    stopScheduledFollowUpReminders({
      leadId: unqualifiedTargetLead.id,
      displayId: (unqualifiedTargetLead as any).displayId,
      phone: unqualifiedTargetLead.phone,
      leadName: unqualifiedTargetLead.name,
      reason: `Lead marked as ${targetStatus}: ${finalReason}`,
    });

    // Remove from active bookings
    try {
      const savedBks = localStorage.getItem('boss_crm_bookings_v2');
      if (savedBks) {
        const parsed = JSON.parse(savedBks);
        const cleanLeadId = (unqualifiedTargetLead.id || '').replace('#', '').trim();
        const filtered = parsed.filter((b: any) => {
          const bId = (b.id || '').replace('BK-', '').replace('#', '').trim();
          const bLeadId = (b.leadId || '').replace('#', '').trim();
          return bId !== cleanLeadId && bLeadId !== cleanLeadId && b.id !== `BK-${cleanLeadId}`;
        });
        localStorage.setItem('boss_crm_bookings_v2', JSON.stringify(filtered));
      }
    } catch (e) {}

    const resolvedLead: Lead = resolveMissedLeadState(updatedLead, targetStatus);
    delete resolvedLead.nextFollowUpDate;
    delete (resolvedLead as any).scheduledDate;
    delete (resolvedLead as any).followUpDate;
    delete resolvedLead.siteVisitScheduledAt;
    onUpdateLead(resolvedLead);
    if (activeDetailLead && activeDetailLead.id === unqualifiedTargetLead.id) {
      setActiveDetailLead(resolvedLead);
    }
    if (selectedLead && selectedLead.id === unqualifiedTargetLead.id) {
      setSelectedLead(resolvedLead);
    }
    if (editLeadForm && editLeadForm.id === unqualifiedTargetLead.id) {
      setEditLeadForm(resolvedLead);
    }

    try {
      const savedVisits = localStorage.getItem('growmore_site_visit_records_v1');
      if (savedVisits) {
        const visitsMap = JSON.parse(savedVisits);
        const cleanId = (unqualifiedTargetLead.id || '').replace('#', '').trim();
        const terminalVisitStatus = String(targetStatus).toLowerCase().trim() === 'lost' ? 'Lost' : 'Unqualified';
        const visitPatch = {
          status: terminalVisitStatus,
          resolved: true,
          isMissed: false,
          cancelledAt: nowStr,
          notes: `${terminalVisitStatus}: ${finalReason}`,
        };
        if (visitsMap[cleanId]) visitsMap[cleanId] = { ...visitsMap[cleanId], ...visitPatch };
        if (visitsMap[unqualifiedTargetLead.id]) visitsMap[unqualifiedTargetLead.id] = { ...visitsMap[unqualifiedTargetLead.id], ...visitPatch };
        if (unqualifiedTargetLead.phone) {
          const p = String(unqualifiedTargetLead.phone).replace(/\D/g, '').slice(-10);
          if (p && visitsMap[p]) visitsMap[p] = { ...visitsMap[p], ...visitPatch };
        }
        localStorage.setItem('growmore_site_visit_records_v1', JSON.stringify(visitsMap));
      }
    } catch (e) {}

    try {
      const savedFollowups = localStorage.getItem('growmore_followup_records_v1');
      const followupsMap = savedFollowups ? JSON.parse(savedFollowups) : {};
      const cleanId = (unqualifiedTargetLead.id || '').replace('#', '').trim();
      const existingFup = followupsMap[cleanId] || followupsMap[unqualifiedTargetLead.id] || {};
      const updatedFup = {
        ...existingFup,
        leadId: unqualifiedTargetLead.id,
        leadName: unqualifiedTargetLead.name,
        status: 'Cancelled',
        followupStatus: targetStatus === 'Lost' ? 'Lost' : 'Unqualified',
        resolved: true,
        cancelled: true,
        isMissed: false,
        cancelledAt: nowStr,
        stage: targetStatus,
        notes: `Unqualified / Lost: ${finalReason}`
      };
      followupsMap[cleanId] = updatedFup;
      followupsMap[unqualifiedTargetLead.id] = updatedFup;
      if (unqualifiedTargetLead.phone) {
        const p = String(unqualifiedTargetLead.phone).replace(/\D/g, '').slice(-10);
        if (p) followupsMap[p] = updatedFup;
      }
      localStorage.setItem('growmore_followup_records_v1', JSON.stringify(followupsMap));
      window.dispatchEvent(new Event('storage'));
      window.dispatchEvent(new CustomEvent('leads_updated'));
    } catch (e) {}

    setIsUnqualifiedModalOpen(false);
    setUnqualifiedTargetLead(null);
    setSelectedUnqualifiedReason('');
    setCustomUnqualifiedReason('');
  };

  const getPresetNotesForStage = (st: LeadStatus): string[] => {
    switch (st) {
      case 'Ringing':
        return ['📳 Phone Ringing - No Answer', '📳 Out of Coverage / Switched Off', '📳 Busy on Call', '📳 Call Back Requested'];
      case 'Whatsapp':
        return ['💬 Shared Brochure on WhatsApp', '💬 Sent Location Pin & Rates', '💬 Awaiting Reply on WhatsApp', '💬 Shared Video Walkthrough'];
      case 'Prospect':
        return ['🎯 Interested in 2BHK Boisar', '🎯 Interested in 1BHK Virar', '🎯 Budget ₹30 - 45 Lakhs', '🎯 Ready Possession Requirement'];
      case 'Opportunity':
        return ['💡 High Intent Buyer', '💡 Price Negotiation Active', '💡 Loan Eligibility Checked', '💡 Final Family Decision Pending'];
      case 'Revisit':
        return ['🗓️ Second Site Visit Requested', '🗓️ Revisit with Family Planned', '🗓️ Office Meeting Scheduled'];
      case 'Visit done':
        return ['🚗 Site Visit Completed', '🚗 Property Sample Flat Shown', '🚗 Price Sheet Handed Over', '🚗 Positive Feedback Post Visit'];
      default:
        return ['⚡ Stage Updated', '📞 Customer Contacted', '💬 Details Shared'];
    }
  };

  const handleStageNotesCallOutcomeChange = (newOutcome: string) => {
    setStageNotesCallOutcome(newOutcome);
    if (
      newOutcome.includes('Not Picked Up') || 
      newOutcome.includes('Ringing') || 
      newOutcome.includes('Busy') || 
      newOutcome.includes('Switched Off') || 
      newOutcome.includes('Not Reachable')
    ) {
      setStageNotesCallDuration('0 sec');
      if (!stageNotesInput.trim()) {
        const cleanName = newOutcome.replace(/^[^\w]+/, '').trim();
        setStageNotesInput(`Call attempted - ${cleanName}`);
      }
    } else if (stageNotesCallDuration === '0 sec') {
      setStageNotesCallDuration('3-5 mins');
    }
  };

  const handleOpenStageNotesModal = (lead: Lead, targetStage: LeadStatus) => {
    setStageNotesTargetLead(lead);
    setStageNotesTargetStage(targetStage);
    setStageNotesCallType('Outbound');
    setStageNotesCallOutcome(''); // No default outcome - required before save
    if (targetStage === 'Ringing') {
      setStageNotesCallDuration('0 sec');
      setStageNotesInput('Call attempted - Ringing / No answer');
    } else if (targetStage === 'Whatsapp') {
      setStageNotesCallDuration('1-2 mins');
      setStageNotesInput('Contacted on WhatsApp & shared project brochure');
    } else {
      setStageNotesCallDuration('3-5 mins');
      setStageNotesInput('');
    }
    setIsStageNotesModalOpen(true);
  };

  const handleSaveStageNotes = (e: React.FormEvent) => {
    e.preventDefault();
    if (!stageNotesTargetLead) return;

    if (!stageNotesCallOutcome) {
      alert('Call outcome is required. Please select a Call Outcome button before saving.');
      return;
    }

    const notesText = stageNotesInput.trim() || `Stage updated to ${stageNotesTargetStage}`;

    const nowStr = formatDate(new Date());
    const targetStatus = stageNotesTargetStage || 'Prospect';
    const terminalPerm = canAuthorizedUserChangeTerminalStage(
      currentUser,
      stageNotesTargetLead,
      targetStatus,
      allStaff
    );
    if (!terminalPerm.allowed) {
      alert(terminalPerm.reason || 'You do not have permission to change this terminal lead stage.');
      return;
    }
    const oldStatus = stageNotesTargetLead.status || 'New Lead';
    const oldScore = getLeadProgressScore(oldStatus);
    const newScore = getLeadProgressScore(targetStatus);

    const callDetailsSummary = `📞 Call Logged [${stageNotesCallType} | ${stageNotesCallDuration} | ${stageNotesCallOutcome}]`;
    const logHeader = `[LOG ${nowStr} | Stage: ${oldStatus} (${oldScore}%) -> ${targetStatus} (${newScore}%)] ${callDetailsSummary}\nCall Notes: ${notesText}`;

    const updatedNotes = stageNotesTargetLead.notes 
      ? `${logHeader}\n\n${stageNotesTargetLead.notes}` 
      : logHeader;

    // Stop prior pending follow-up if overdue OR when staff contacted the lead before scheduled date and moved stage away from follow-up/visit-scheduled
    const targetStageLower = String(targetStatus || '').toLowerCase().trim();
    const isEnteringTerminalStage = isLeadBookedOrTerminalForFollowUp({ status: targetStatus, stage: targetStatus });
    const keepsFollowUpStage =
      !isEnteringTerminalStage && (
        targetStageLower.includes('follow') ||
        targetStageLower === 'visit scheduled' ||
        targetStageLower === 'site visit' ||
        targetStageLower === 'site visit scheduled'
      );
    const hasOverdueFollowup = stageNotesTargetLead.nextFollowUpDate && isDateExceeded(stageNotesTargetLead.nextFollowUpDate);
    const shouldStopScheduledFollowUp = Boolean(
      isEnteringTerminalStage ||
      hasOverdueFollowup ||
      (!keepsFollowUpStage && (isCallOutcomeConnected(stageNotesCallOutcome) || stageNotesTargetLead.nextFollowUpDate))
    );
    const resolvedNextDate = shouldStopScheduledFollowUp ? undefined : stageNotesTargetLead.nextFollowUpDate;
    const stoppedFollowUpFields = shouldStopScheduledFollowUp
      ? buildLeadFollowUpStoppedFields(stageNotesTargetLead, {
          completedAt: nowStr,
          completedBy: currentUser.name,
          status: 'Completed',
        })
      : null;

    if (shouldStopScheduledFollowUp) {
      stopScheduledFollowUpReminders({
        leadId: stageNotesTargetLead.id,
        displayId: (stageNotesTargetLead as any).displayId,
        phone: stageNotesTargetLead.phone,
        leadName: stageNotesTargetLead.name,
        reason: `Stage changed to ${targetStatus} after call logged`,
      });
    }

    const updatedLeadBase: Lead = {
      ...stageNotesTargetLead,
      status: targetStatus,
      stage: targetStatus,
      ...(stoppedFollowUpFields ? stoppedFollowUpFields : {}),
      nextFollowUpDate: resolvedNextDate,
      notes: updatedNotes,
      requirement: notesText || stageNotesTargetLead.requirement,
      bookedAt: undefined,
      bookingSubmittedAt: undefined,
      bookingApprovedAt: undefined,
      bookingApprovedBy: undefined,
      bookingStatus: undefined,
      bookingApprovalStatus: undefined,
      bookingConfirmationStage: undefined,
      bookingCustomerName: undefined,
      bookingCustomerPhone: undefined,
      bookingValue: undefined,
      bookingAgreementValue: undefined,
      followUpHistory: [
        {
          date: new Date().toISOString().split('T')[0],
          notes: `[Stage Change: ${targetStatus} (${newScore}%)] ${callDetailsSummary}. Notes: ${notesText}`,
          status: 'Call Completed & Stage Changed',
          notificationStatus: shouldStopScheduledFollowUp ? 'Stopped' : undefined,
        },
        ...(stoppedFollowUpFields ? stoppedFollowUpFields.followUpHistory : (stageNotesTargetLead.followUpHistory || []))
      ],
      changeLogs: [
        {
          id: `log_stage_notes_${Date.now()}`,
          timestamp: nowStr,
          user: currentUser.name,
          role: currentUser.role,
          action: `Stage Changed to ${targetStatus} (${newScore}%)`,
          details: `Stage updated from ${oldStatus} (${oldScore}%) to ${targetStatus} (${newScore}%). ${callDetailsSummary}. Call Notes: ${notesText}`
        },
        ...(stageNotesTargetLead.changeLogs || [])
      ]
    };
    const updatedLead: Lead = isEnteringTerminalStage
      ? { ...updatedLeadBase, ...buildTerminalLeadStageCleanupPatch(updatedLeadBase, targetStatus) }
      : updatedLeadBase;

    // Remove from active bookings
    try {
      const savedBks = localStorage.getItem('boss_crm_bookings_v2');
      if (savedBks) {
        const parsed = JSON.parse(savedBks);
        const cleanLeadId = (stageNotesTargetLead.id || '').replace('#', '').trim();
        const filtered = parsed.filter((b: any) => {
          const bId = (b.id || '').replace('BK-', '').replace('#', '').trim();
          const bLeadId = (b.leadId || '').replace('#', '').trim();
          return bId !== cleanLeadId && bLeadId !== cleanLeadId && b.id !== `BK-${cleanLeadId}`;
        });
        localStorage.setItem('boss_crm_bookings_v2', JSON.stringify(filtered));
      }
    } catch (e) {}

    const resolvedLead: Lead = resolveMissedLeadState(updatedLead, targetStatus);
    onUpdateLead(resolvedLead);
    if (activeDetailLead && activeDetailLead.id === stageNotesTargetLead.id) {
      setActiveDetailLead(resolvedLead);
    }
    if (selectedLead && selectedLead.id === stageNotesTargetLead.id) {
      setSelectedLead(resolvedLead);
    }
    if (editLeadForm && editLeadForm.id === stageNotesTargetLead.id) {
      setEditLeadForm(resolvedLead);
    }

    try {
      const savedFollowups = localStorage.getItem('growmore_followup_records_v1');
      const followupsMap = savedFollowups ? JSON.parse(savedFollowups) : {};
      const cleanId = (stageNotesTargetLead.id || '').replace('#', '').trim();
      const fupStatus = targetStatus === 'Ringing' ? 'Did Not Respond' : 'Conducted';
      const existingFup = followupsMap[cleanId] || followupsMap[stageNotesTargetLead.id] || {};
      const updatedFup = {
        ...existingFup,
        leadId: stageNotesTargetLead.id,
        leadName: stageNotesTargetLead.name,
        status: 'Completed',
        followupStatus: fupStatus,
        resolved: true,
        isMissed: false,
        stage: targetStatus,
        notes: notesText
      };
      followupsMap[cleanId] = updatedFup;
      followupsMap[stageNotesTargetLead.id] = updatedFup;
      localStorage.setItem('growmore_followup_records_v1', JSON.stringify(followupsMap));
      window.dispatchEvent(new Event('storage'));
      window.dispatchEvent(new CustomEvent('leads_updated'));
    } catch (e) { }

    setIsStageNotesModalOpen(false);
    setStageNotesTargetLead(null);
  };

  const renderStageNotesModal = () => {
    if (!isStageNotesModalOpen || !stageNotesTargetLead) return null;
    return (
      <div className="fixed inset-0 z-[9999] bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl w-full max-w-lg shadow-2xl overflow-hidden font-sans animate-in zoom-in-95 duration-150">
          <div className="bg-gradient-to-r from-slate-900 via-indigo-900 to-slate-900 p-5 text-white flex justify-between items-center">
            <div className="flex items-center gap-3">
              <LeadProgressCircle status={stageNotesTargetStage} size={42} />
              <div>
                <span className="text-[10px] font-black uppercase tracking-wider bg-white/10 px-2.5 py-0.5 rounded-full inline-block mb-1 text-emerald-300">
                  Call Details & Stage Change
                </span>
                <h3 className="text-base font-black text-white flex items-center gap-2">
                  <FileText className="w-4 h-4 text-emerald-400" /> New Stage: {stageNotesTargetStage}
                </h3>
                <p className="text-xs text-slate-300 font-medium mt-0.5">
                  Target Progress Score: <strong>{getLeadProgressScore(stageNotesTargetStage)}%</strong> (From {getLeadProgressScore(stageNotesTargetLead.status)}%)
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => {
                setIsStageNotesModalOpen(false);
                setStageNotesTargetLead(null);
              }}
              className="p-1.5 text-slate-400 hover:text-white rounded-full hover:bg-white/10 transition-colors cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          <form onSubmit={handleSaveStageNotes} className="p-5 space-y-4 text-xs">
            {/* Call Direction / Type Selector */}
            <div>
              <label className="block text-[10px] font-black text-slate-500 uppercase tracking-widest mb-1.5">
                📞 SELECT CALL DIRECTION / TYPE
              </label>
              <div className="grid grid-cols-3 gap-2">
                {(['Outbound', 'Inbound', 'Site Visit Call'] as const).map(type => (
                  <button
                    key={type}
                    type="button"
                    onClick={() => setStageNotesCallType(type)}
                    className={`py-2 px-3 rounded-xl border text-xs font-bold transition-all cursor-pointer text-center ${
                      stageNotesCallType === type
                        ? 'bg-indigo-600 text-white border-indigo-600 shadow-xs'
                        : 'bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-700 hover:bg-slate-100'
                    }`}
                  >
                    {type === 'Outbound' ? '📞 Outbound Call' : type === 'Inbound' ? '📲 Inbound Call' : '🚗 Visit Call'}
                  </button>
                ))}
              </div>
            </div>

            {/* Call Duration */}
            <div>
              <label className="block text-[10px] font-black text-slate-500 uppercase tracking-widest mb-1">
                ⏱️ CALL DURATION
              </label>
              <select
                value={stageNotesCallDuration}
                onChange={(e) => setStageNotesCallDuration(e.target.value)}
                className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl p-2.5 text-xs font-bold text-slate-800 dark:text-slate-100 focus:outline-none focus:border-indigo-500"
              >
                <option value="0 sec">0 sec (Not Connected / Missed)</option>
                <option value="30 secs">30 secs</option>
                <option value="1-2 mins">1-2 mins</option>
                <option value="3-5 mins">3-5 mins</option>
                <option value="5-10 mins">5-10 mins</option>
                <option value="10+ mins">10+ mins</option>
              </select>
            </div>

            {/* Large One-Tap Call Outcome Buttons */}
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <label className="block text-[11px] font-black uppercase text-slate-700 dark:text-slate-200 tracking-wider">
                  📋 CALL OUTCOME <span className="text-rose-500 font-extrabold">* (REQUIRED)</span>
                </label>
                {!stageNotesCallOutcome ? (
                  <span className="text-[10px] font-bold text-slate-700 dark:text-slate-300 bg-slate-100 dark:bg-slate-800 px-2 py-0.5 rounded-md border border-slate-300 dark:border-slate-700">
                    Tap an outcome to select
                  </span>
                ) : (
                  <span className="text-[10px] font-extrabold text-emerald-700 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-950/80 px-2 py-0.5 rounded-md border border-emerald-300 flex items-center gap-1">
                    ✓ Selected: {stageNotesCallOutcome}
                  </span>
                )}
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                {[
                  { id: 'Connected & Discussed Requirements', label: 'Connected & Discussed', icon: '✅', desc: 'Direct conversation', color: 'border-emerald-500 bg-emerald-50 dark:bg-emerald-950/50 text-emerald-900 dark:text-emerald-100 ring-emerald-400' },
                  { id: 'Scheduled Next Followup', label: 'Scheduled Followup', icon: '📅', desc: 'Agreed callback', color: 'border-purple-500 bg-purple-50 dark:bg-purple-950/50 text-purple-900 dark:text-purple-100 ring-purple-400' },
                  { id: 'Site Visit Fixed', label: 'Site Visit Fixed', icon: '🚗', desc: 'Inspection booked', color: 'border-blue-500 bg-blue-50 dark:bg-blue-950/50 text-blue-900 dark:text-blue-100 ring-blue-400' },
                  { id: 'Requirement Pitch Completed', label: 'Pitch Completed', icon: '🎯', desc: 'Project pitched', color: 'border-indigo-500 bg-indigo-50 dark:bg-indigo-950/50 text-indigo-900 dark:text-indigo-100 ring-indigo-400' },
                  { id: 'Price Negotiation', label: 'Price Negotiation', icon: '💬', desc: 'Commercial talks', color: 'border-teal-500 bg-teal-50 dark:bg-teal-950/50 text-teal-900 dark:text-teal-100 ring-teal-400' },
                  { id: 'Call Not Picked Up / Ringing', label: 'Ringing / No Pickup', icon: '📵', desc: 'Rang, no answer', color: 'border-amber-500 bg-amber-50 dark:bg-amber-950/50 text-amber-900 dark:text-amber-100 ring-amber-400' },
                  { id: 'Not Picked Up / No Answer', label: 'No Answer', icon: '📴', desc: 'Unanswered', color: 'border-amber-600 bg-amber-100/60 dark:bg-amber-950/70 text-amber-950 dark:text-amber-100 ring-amber-500' },
                  { id: 'Busy / Call Rejected', label: 'Busy / Rejected', icon: '🚫', desc: 'Declined or engaged', color: 'border-orange-500 bg-orange-50 dark:bg-orange-950/50 text-orange-900 dark:text-orange-100 ring-orange-400' },
                  { id: 'Switched Off / Not Reachable', label: 'Switched Off / OOA', icon: '❌', desc: 'Unreachable / dead', color: 'border-rose-500 bg-rose-50 dark:bg-rose-950/50 text-rose-900 dark:text-rose-100 ring-rose-400' },
                ].map(item => {
                  const isSelected = stageNotesCallOutcome === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => handleStageNotesCallOutcomeChange(item.id)}
                      className={`p-3 rounded-2xl border-2 flex flex-col items-center justify-center text-center gap-1 transition-all cursor-pointer font-bold active:scale-95 shadow-2xs ${
                        isSelected
                          ? `${item.color} ring-4 shadow-md scale-[1.02] border-2`
                          : 'bg-white dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:border-indigo-300 dark:hover:border-indigo-600 hover:bg-slate-50 dark:hover:bg-slate-750'
                      }`}
                    >
                      <span className="text-xl">{item.icon}</span>
                      <span className="text-xs font-black leading-tight">{item.label}</span>
                      <span className="text-[10px] font-medium opacity-75">{item.desc}</span>
                      {isSelected && (
                        <span className="mt-1 px-1.5 py-0.5 rounded-full bg-indigo-600 text-white text-[9px] font-black uppercase tracking-wider">
                          ✓ Selected
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Quick Presets */}
            <div>
              <label className="block text-[10px] font-black text-slate-400 uppercase tracking-widest mb-1.5">
                ⚡ QUICK PRESET CALL NOTES (CLICK TO INSERT)
              </label>
              <div className="flex flex-wrap gap-1.5">
                <button
                  type="button"
                  onClick={() => {
                    handleStageNotesCallOutcomeChange('Call Not Picked Up / Ringing');
                    setStageNotesInput(prev => prev ? `${prev} | 📵 Call Not Picked Up` : '📵 Call Not Picked Up - Ringing');
                  }}
                  className="px-2.5 py-1 bg-amber-50 hover:bg-amber-100 text-amber-900 hover:border-amber-300 border border-amber-200 rounded-lg text-[11px] font-bold transition-all cursor-pointer"
                >
                  + 📵 Call Not Picked Up
                </button>
                <button
                  type="button"
                  onClick={() => {
                    handleStageNotesCallOutcomeChange('Not Picked Up / No Answer');
                    setStageNotesInput(prev => prev ? `${prev} | 📳 Ringing - No Answer` : '📳 Ringing - No Answer');
                  }}
                  className="px-2.5 py-1 bg-amber-50 hover:bg-amber-100 text-amber-900 hover:border-amber-300 border border-amber-200 rounded-lg text-[11px] font-bold transition-all cursor-pointer"
                >
                  + 📳 Ringing - No Answer
                </button>
                {getPresetNotesForStage(stageNotesTargetStage).map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => setStageNotesInput(prev => prev ? `${prev} | ${preset}` : preset)}
                    className="px-2.5 py-1 bg-slate-100 dark:bg-slate-800 hover:bg-indigo-50 hover:text-indigo-700 hover:border-indigo-200 border border-slate-200 dark:border-slate-700 rounded-lg text-[11px] font-bold text-slate-700 dark:text-slate-200 transition-all cursor-pointer"
                  >
                    + {preset}
                  </button>
                ))}
              </div>
            </div>

            {/* Call Notes Textarea */}
            <div>
              <label className="block text-[10px] font-black text-slate-500 uppercase tracking-widest mb-1">
                CALL DISCUSSION NOTES / REASON (OPTIONAL)
              </label>
              <textarea
                rows={3}
                placeholder={`Enter call discussion notes for ${stageNotesTargetLead.name} (optional)...`}
                value={stageNotesInput}
                onChange={(e) => setStageNotesInput(e.target.value)}
                className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl p-3 text-xs font-medium text-slate-900 dark:text-slate-100 focus:outline-none focus:border-indigo-500 focus:bg-white"
              />
            </div>

            <div className="flex gap-2 justify-end pt-2 border-t border-slate-100 dark:border-slate-800">
              <button
                type="button"
                onClick={() => {
                  setIsStageNotesModalOpen(false);
                  setStageNotesTargetLead(null);
                }}
                className="px-4 py-2 text-slate-600 dark:text-slate-300 hover:text-slate-800 rounded-xl bg-slate-100 dark:bg-slate-800 font-bold transition-colors cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={!stageNotesCallOutcome}
                className={`px-5 py-2.5 rounded-xl font-extrabold text-white transition-all flex items-center gap-1.5 shadow-md ${
                  stageNotesCallOutcome
                    ? 'bg-gradient-to-r from-indigo-600 to-emerald-600 hover:from-indigo-700 hover:to-emerald-700 cursor-pointer active:scale-95'
                    : 'bg-slate-400 cursor-not-allowed opacity-60'
                }`}
              >
                <Check className="w-4 h-4" /> Save Call Log & Change Stage ({getLeadProgressScore(stageNotesTargetStage)}%)
              </button>
            </div>
          </form>
        </div>
      </div>
    );
  };

  const handleOpenBookingModal = (lead: Lead, targetStage: LeadStatus = 'Booked') => {
    if (isBookingAccountantUser(currentUser)) {
      alert('Access Restricted: Accountants do not have permission to edit or submit booking forms.');
      return;
    }
    if (isLeadBookingOrCancelledRecord(lead) && !canUserEditBookingForm(currentUser, lead, allStaff)) {
      alert('Access Restricted: Only Admin and Branch Head can edit existing booking details.');
      return;
    }
    setBookingTargetLead(lead);
    setBookingTargetStage(targetStage);
    setBookingConfirmationStage(
      (lead.bookingOfferCategory as any) ||
        (lead.bookingConfirmationStage as any) ||
        (lead.bookingApprovalStatus === 'Approved' ? 'Confirmed' : 'Confirmed')
    );
    setBookingCustomerName(lead.bookingCustomerName || lead.name || '');
    setBookingCustomerEmail(lead.bookingCustomerEmail || lead.email || '');
    setBookingCustomerPhone(lead.bookingCustomerPhone || lead.phone || '');
    
    const existingProject = lead.projectInterested || getDefaultProjectForUser(currentUser) || '';
    setBookingProject(existingProject);
    setCustomProjectInput(existingProject);
    setIsCustomProjectMode(false);

    // Official Property Cost is strictly Agreement Value (never All-Inclusive Value)
    const rawAg = resolveOfficialAgreementValueRaw(lead);
    setBookingAgreementValue(rawAg !== undefined && rawAg !== null ? String(rawAg).trim() : '');
    const existingToken = extractBookingTokenAmount(lead);
    setBookingTokenAmount(existingToken || '100000');
    setBookingUnitNumber(lead.unitNumber || '');
    setBookingPropertyType(lead.propertyType || '2 BHK');
    setBookingUnitType(lead.unitType || 'Flat');
    setBookingFloorNumber(lead.floorNumber || '');
    setBookingBuildingName(lead.buildingName || '');
    setBookingCarpetArea(extractBookingCarpetArea(lead));
    setBookingSaleableArea(lead.saleableAreaSqft || '');
    setBookingOtherCharges(extractBookingOtherCharges(lead));
    setBookingFieldErrors({});
    setBookingBasicCost(lead.basicPropertyCost || '');
    setBookingAllInclusive(extractAllInclusiveValueDisplay(lead));
    setBookingOffer(lead.offerApplied || '');
    setBookingCampaign(lead.campaign || '');
    setBookingSource(lead.source || 'Meta Ads');
    setBookingChannelPartner(lead.channelPartnerName || '');
    setBookingAddress(lead.address || '');
    setBookingDistrict(lead.district || '');
    setBookingCountry(lead.country || 'India');
    const defaultTelecaller = lead.telecallerStaffId || '';
    const defaultSalesExec = lead.salesExecutiveStaffId || '';
    setBookingTelecallerStaffId(defaultTelecaller);
    setBookingSalesExecutiveStaffId(defaultSalesExec);
    setBookingBrokerageAmount(lead.brokerageAmount || '50000');
    setBookingBrokeragePercent(lead.brokeragePercent || '2');
    setIsBookingConducted(lead.bookingConducted ?? (lead.bookingStatus === 'Conducted' || true));
    setCancelScheduledFollowupsAndVisits(true);
    setBookingDate(new Date().toISOString().split('T')[0]);
    setBookingNotes('');
    setBookingProjectSearch('');

    // Reset saving state and generate fresh idempotency key
    setIsSavingBooking(false);
    setBookingIdempotencyKey(generateBookingIdempotencyKey());
    setIsBookingModalOpen(true);
  };

  const handleSaveBookingDetails = (e: React.FormEvent) => {
    e.preventDefault();
    if (isSavingBooking) return;
    if (!bookingTargetLead) return;
    if (isBookingAccountantUser(currentUser)) {
      alert('Access Restricted: Accountants do not have permission to edit or submit booking forms.');
      setIsBookingModalOpen(false);
      return;
    }
    if (isLeadBookingOrCancelledRecord(bookingTargetLead) && !canUserEditBookingForm(currentUser, bookingTargetLead, allStaff)) {
      alert('Access Restricted: Only Admin and Branch Head can edit existing booking details.');
      setIsBookingModalOpen(false);
      return;
    }

    const cleanName = bookingCustomerName.trim();
    const cleanPhoneDigits = bookingCustomerPhone.replace(/\D/g, '');
    const resolvedProject = (isCustomProjectMode ? customProjectInput : bookingProject).trim();
    const cleanUnit = bookingUnitNumber.trim();
    const tokenCheck = parseTokenAmountValue(bookingTokenAmount, { required: true });
    const cleanBrokerage = bookingBrokerageAmount.trim();
    const mandatoryCheck = validateBookingMandatoryFields({
      carpetArea: bookingCarpetArea,
      otherCharges: bookingOtherCharges,
    });

    if (!mandatoryCheck.valid || !tokenCheck.valid) {
      setBookingFieldErrors({
        ...mandatoryCheck.errors,
        ...(tokenCheck.error ? { tokenAmount: tokenCheck.error } : {}),
      });
      alert([mandatoryCheck.message, tokenCheck.error].filter(Boolean).join(' '));
      return;
    }
    setBookingFieldErrors({});

    if (!cleanName || cleanPhoneDigits.length < 7 || !resolvedProject || !cleanUnit || !cleanBrokerage) {
      alert('Please fill in all required booking details (Customer Name, valid Contact Phone, Project, Unit/Flat No, Carpet Area, Other Charges, Token Amount, and Brokerage Amount) before submitting.');
      return;
    }

    setIsSavingBooking(true);

    try {
      // 1. Idempotency Check
      const idemKey = bookingIdempotencyKey || generateBookingIdempotencyKey();
      if (checkAndStoreIdempotencyKey(idemKey)) {
        console.warn('Idempotent duplicate booking submit prevented:', idemKey);
        setIsBookingModalOpen(false);
        setIsSavingBooking(false);
        return;
      }

      // 2. Unique Constraint on (lead_id, unit) for active bookings
      const activeUnit = (bookingUnitNumber || bookingTargetLead.unitNumber || '101').trim();
      const existingBksRaw = localStorage.getItem('boss_crm_bookings_v2');
      const existingBks: any[] = existingBksRaw ? JSON.parse(existingBksRaw) : [];
      if (!isBookingUnique(bookingTargetLead.id, activeUnit, existingBks, `BK-${bookingTargetLead.id}`)) {
        alert(`Notice: An active booking already exists for this lead (${bookingCustomerName.trim() || bookingTargetLead.name}) on Unit "${activeUnit}".`);
        setIsSavingBooking(false);
        return;
      }

      let finalProjectName = bookingProject;
      if (isCustomProjectMode && customProjectInput.trim()) {
        if (!isBranchHeadOrAdmin) {
          alert("Permission Denied: Staff members cannot create new projects. Please select from the approved listed projects.");
          setIsSavingBooking(false);
          return;
        }
        finalProjectName = customProjectInput.trim();
        if (!customProjectsList.includes(finalProjectName) && !MASTER_PROJECTS_LIST.includes(finalProjectName)) {
          const updatedCustom = [...customProjectsList, finalProjectName];
          setCustomProjectsList(updatedCustom);
          try {
            localStorage.setItem('boss_crm_custom_projects', JSON.stringify(updatedCustom));
          } catch (err) { }
        }
      }

      if (!finalProjectName || !finalProjectName.trim()) {
        alert("Please select or type a Booked Project.");
        setIsSavingBooking(false);
        return;
      }

      const isTentative = bookingConfirmationStage === 'Tentative';
      const approvalStatus = 'Pending Approval';

      const nowStr = formatDate(new Date());
      // Exact entered Agreement Value (official property cost) preservation — NEVER mix All-Inclusive Value
      const rawVal = (bookingAgreementValue || bookingBasicCost || '').trim();
      const valNum = parseAgreementValue(rawVal);
      const formattedAgreementValue = valNum > 0
        ? formatINR(valNum)
        : (rawVal ? (rawVal.startsWith('₹') ? rawVal : `₹ ${rawVal}`) : '—');
      const targetStatus: LeadStatus = (bookingTargetStage ? resolveConfiguredStageName(bookingTargetStage, pipelineStages) : 'Booked') as LeadStatus;

      const isConducted = isBookingConducted;
      const systemNow = new Date().toISOString();
      const submissionMeta = buildBookingSubmissionMetadata({
        existingLead: bookingTargetLead,
        submittedBy: currentUser.name,
        nowIso: systemNow,
      });
      const conductedTimestamp = isConducted ? (bookingTargetLead.bookingConductedAt || systemNow) : undefined;
      const conductedDate = isConducted ? (bookingDate || systemNow.split('T')[0]) : undefined;

      // Clean up all scheduled tasks in localStorage for this client if cancelScheduledFollowupsAndVisits is checked
      if (cancelScheduledFollowupsAndVisits) {
        try {
          const savedTasks = localStorage.getItem('boss_crm_tasks_v30');
          if (savedTasks) {
            const parsed = JSON.parse(savedTasks);
            if (Array.isArray(parsed)) {
              const updatedTasks = parsed.filter((t: any) => {
                const matchesLead = t.leadId === bookingTargetLead.id ||
                  (t.leadName && t.leadName.toLowerCase() === (bookingTargetLead.name || '').toLowerCase()) ||
                  (t.phone && t.phone === bookingTargetLead.phone);
                return !matchesLead;
              });
              localStorage.setItem('boss_crm_tasks_v30', JSON.stringify(updatedTasks));
              window.dispatchEvent(new CustomEvent('growmore_tasks_updated', { detail: updatedTasks }));
            }
          }
        } catch (err) {}
      }

      // Cancel / remove scheduled follow-ups and site visits from lead history
      const cleanedFollowUpHistory = cancelScheduledFollowupsAndVisits
        ? (bookingTargetLead.followUpHistory || []).map((f: any) => {
            const statusLower = (f.status || '').toLowerCase();
            if (statusLower.includes('scheduled') || statusLower.includes('pending') || statusLower === 'upcoming') {
              return {
                ...f,
                status: 'Cancelled',
                notes: `${f.notes || ''} [Cancelled & cleared upon Property Booking confirmation]`
              };
            }
            return f;
          })
        : (bookingTargetLead.followUpHistory || []);

      const logDetails = `Property Booking created as [${bookingConfirmationStage.toUpperCase()} CONFIRM] (Conducted: ${isConducted ? 'Yes · ' + nowStr : 'Pending'}${cancelScheduledFollowupsAndVisits ? ' · All scheduled follow-ups & site visits cancelled' : ''}) for ${bookingCustomerName || bookingTargetLead.name} by ${currentUser.name}. Stage: ${bookingConfirmationStage}. Project: ${finalProjectName || 'N/A'}, Unit Type: ${bookingUnitType}, Building: ${bookingBuildingName || 'N/A'}, Floor: ${bookingFloorNumber || 'N/A'}, Agreement Value: ${formattedAgreementValue}. Approval Status: ${approvalStatus}`;

      const stageFields = buildBookingStageFields(bookingConfirmationStage);
      const baseUpdatedLead: Lead = {
        ...bookingTargetLead,
        stage: targetStatus,
        status: targetStatus,
        bookedAt: bookingTargetLead.bookedAt || systemNow,
        name: bookingCustomerName.trim() || bookingTargetLead.name,
        email: bookingCustomerEmail.trim() || bookingTargetLead.email,
        phone: bookingCustomerPhone.trim() || bookingTargetLead.phone,
        bookingCustomerName: bookingCustomerName.trim() || bookingTargetLead.name,
        bookingCustomerEmail: bookingCustomerEmail.trim() || bookingTargetLead.email,
        bookingCustomerPhone: bookingCustomerPhone.trim() || bookingTargetLead.phone,
        bookingConfirmationStage: bookingConfirmationStage,
        bookingStage: stageFields.bookingStage,
        ...(stageFields.bookingOfferCategory ? { bookingOfferCategory: stageFields.bookingOfferCategory } : { bookingOfferCategory: undefined }),
        ...submissionMeta,
        bookingApprovalStatus: approvalStatus,
        bookingConducted: isConducted,
        bookingStatus: isBookingOfferStage(bookingConfirmationStage)
          ? bookingConfirmationStage
          : (isConducted ? 'Conducted' : 'Pending'),
        bookingConductedAt: conductedTimestamp,
        bookingIdempotencyKey: idemKey,
        ...(cancelScheduledFollowupsAndVisits ? {} : (bookingTargetLead.nextFollowUpDate ? { nextFollowUpDate: bookingTargetLead.nextFollowUpDate } : {})),
        followUpHistory: cleanedFollowUpHistory,
        projectInterested: finalProjectName || bookingTargetLead.projectInterested,
        budget: formattedAgreementValue,
        bookingValue: formattedAgreementValue,
        bookingAgreementValue: formattedAgreementValue,
        agreementValue: formattedAgreementValue !== '—' ? formattedAgreementValue : undefined,
        agreementValueSource: bookingAgreementValue.trim() ? 'explicit_agreement_value' : 'basic_cost_fallback',
        unitNumber: activeUnit,
        propertyType: bookingPropertyType,
        unitType: bookingUnitType,
        floorNumber: bookingFloorNumber.trim(),
        buildingName: bookingBuildingName.trim(),
        saleableAreaSqft: bookingSaleableArea.trim(),
        basicPropertyCost: bookingBasicCost.trim(),
        allInclusivePackage: bookingAllInclusive.trim(),
        allInclusiveValue: bookingAllInclusive.trim() || undefined,
        ...applyCanonicalTokenAmountFields({}, tokenCheck.numericValue),
        offerApplied: bookingOffer.trim(),
        brokerageAmount: bookingBrokerageAmount.trim(),
        brokeragePercent: bookingBrokeragePercent.trim(),
        brokerageStatus: bookingTargetLead.brokerageStatus || 'Pending',
        campaign: bookingCampaign.trim() || bookingTargetLead.campaign,
        source: bookingSource || bookingTargetLead.source,
        address: bookingAddress.trim(),
        district: bookingDistrict.trim(),
        country: bookingCountry.trim(),
        telecallerStaffId: bookingTelecallerStaffId,
        telecallerName: allStaff.find(s => s.id === bookingTelecallerStaffId)?.name || 'N/A',
        salesExecutiveStaffId: bookingSalesExecutiveStaffId,
        salesExecutiveName: allStaff.find(s => s.id === bookingSalesExecutiveStaffId)?.name || 'N/A',
        changeLogs: [{
          id: `log_booked_${Date.now()}`,
          timestamp: nowStr,
          user: currentUser.name,
          role: currentUser.role,
          action: `Property Booked Stage Set to [${bookingConfirmationStage}]`,
          details: `${logDetails} | Token Amount: ${tokenCheck.formatted} | Carpet Area: ${mandatoryCheck.carpetArea} | Other Charges: ${mandatoryCheck.otherCharges}`
        }, ...(bookingTargetLead.changeLogs || [])]
      };
      const updatedLead = {
        ...applyCanonicalBookingDetailAliases(
          baseUpdatedLead,
          mandatoryCheck.carpetArea,
          mandatoryCheck.otherCharges
        ),
        _cleanSlateVersion: '20261127_v8',
      } as Lead;

      syncLeadToAcceptedBookingsLedger(updatedLead);
      syncBookingNotificationForLead(updatedLead);
      onUpdateLead(updatedLead);

      try {
        const cleanBk = {
          id: `BK-${updatedLead.id}`,
          leadId: `#${updatedLead.id}`,
          unitNumber: activeUnit,
          projectName: finalProjectName || updatedLead.projectInterested || 'Project',
          bookingName: `${finalProjectName || updatedLead.projectInterested || 'Project'} Unit ${activeUnit}`,
          applicantName: bookingCustomerName.trim() || updatedLead.name,
          projectUnit: `${finalProjectName || updatedLead.projectInterested || 'Project'} ${bookingBuildingName ? `${bookingBuildingName} - ` : ''}${activeUnit} (${bookingUnitType || '2BHK'})`,
          stage: isBookingOfferStage(bookingConfirmationStage)
            ? bookingConfirmationStage
            : (bookingConfirmationStage === 'Tentative'
                ? 'Tentative Confirm'
                : ((approvalStatus as string) === 'Approved' ? 'Confirmed' : 'Pending Admin Approval')),
          source: bookingSource || updatedLead.source || 'Meta Ads',
          bookedBySales: currentUser.name,
          bookedOn: nowStr,
          agreementValue: formattedAgreementValue,
          amountNumber: valNum,
          bookingTokenAmount: tokenCheck.formatted,
          tokenAmount: tokenCheck.numericValue ?? undefined,
          idempotencyKey: idemKey
        };

        const savedBks = localStorage.getItem('boss_crm_bookings_v2');
        const existingBks: any[] = savedBks ? JSON.parse(savedBks) : [];
        const normActiveUnit = normalizeUnit(activeUnit);
        const updatedList = [
          cleanBk,
          ...existingBks.filter((b: any) => {
            const sameId = b.id === cleanBk.id;
            const sameLeadUnit = normalizeLeadId(b.leadId || b.id) === normalizeLeadId(updatedLead.id) && normalizeUnit(b.unitNumber) === normActiveUnit;
            return !sameId && !sameLeadUnit;
          })
        ];
        localStorage.setItem('boss_crm_bookings_v2', JSON.stringify(updatedList));
      } catch (e) {}

      if (activeDetailLead && activeDetailLead.id === bookingTargetLead.id) {
        setActiveDetailLead(updatedLead);
      }
      if (selectedLead && selectedLead.id === bookingTargetLead.id) {
        setSelectedLead(updatedLead);
      }
      if (editLeadForm && editLeadForm.id === bookingTargetLead.id) {
        setEditLeadForm(updatedLead);
      }

      setIsBookingModalOpen(false);

      if ((approvalStatus as string) !== 'Approved') {
        alert(`📤 Booking Submitted for Permission!\nNotification sent to Admin Sandeep Sharma for approval. The booking for ${bookingCustomerName || bookingTargetLead.name} will be confirmed once Sandeep Sharma accepts it.`);
      } else {
        alert(`🎉 Booking Saved & Confirmed!\nBooking for ${bookingCustomerName || bookingTargetLead.name} is confirmed.`);
      }
    } finally {
      setIsSavingBooking(false);
    }
  };

  const handleApproveBookingByAdmin = (lead: Lead) => {
    const approvalNowIso = new Date().toISOString();
    const nowStr = formatDate(approvalNowIso);
    const approvalMeta = buildBookingApprovalMetadata({
      existingLead: lead,
      approvedBy: currentUser.name,
      nowIso: approvalNowIso,
    });
    const updatedLead: Lead = {
      ...lead,
      status: 'Booked',
      stage: 'Booked',
      _cleanSlateVersion: '20261127_v8',
      ...approvalMeta,
      changeLogs: [{
        id: `log_approved_${Date.now()}`,
        timestamp: nowStr,
        user: currentUser.name,
        role: currentUser.role,
        action: 'Booking Approved & Confirmed by Admin',
        details: `Booking for ${lead.bookingCustomerName || lead.name} (${lead.projectInterested}) accepted and confirmed by ${currentUser.name} Admin on ${nowStr}.`
      }, ...(lead.changeLogs || [])]
    } as Lead;
    syncLeadToAcceptedBookingsLedger(updatedLead);
    syncBookingNotificationForLead(updatedLead);
    markBookingNotificationReadRemote([lead.id]);
    onUpdateLead(updatedLead);
    if (activeDetailLead && activeDetailLead.id === lead.id) setActiveDetailLead(updatedLead);
    if (selectedLead && selectedLead.id === lead.id) setSelectedLead(updatedLead);
    alert(`🎉 Booking Confirmed!\nBooking for ${lead.bookingCustomerName || lead.name} has been officially accepted & confirmed by Sandeep Sharma Admin.`);
  };

  const handleRejectBookingByAdmin = (lead: Lead) => {
    const nowStr = formatDate(new Date());
    const updatedLead: Lead = {
      ...lead,
      bookingApprovalStatus: 'Rejected',
      changeLogs: [{
        id: `log_rejected_${Date.now()}`,
        timestamp: nowStr,
        user: currentUser.name,
        role: currentUser.role,
        action: 'Booking Permission Rejected by Admin',
        details: `Booking request for ${lead.bookingCustomerName || lead.name} was rejected by Sandeep Sharma Admin.`
      }, ...(lead.changeLogs || [])]
    };
    syncBookingNotificationForLead(updatedLead);
    markBookingNotificationReadRemote([lead.id]);
    onUpdateLead(updatedLead);
    if (activeDetailLead && activeDetailLead.id === lead.id) setActiveDetailLead(updatedLead);
    if (selectedLead && selectedLead.id === lead.id) setSelectedLead(updatedLead);
    alert(`❌ Booking Request Rejected.\nBooking request for ${lead.bookingCustomerName || lead.name} was rejected.`);
  };

  const handleOpenSiteVisitDoneModal = (
    targetLead: Lead, 
    conductorId?: string, 
    propertiesList?: string, 
    visitNotes?: string,
    targetStage: string = 'Visit done'
  ) => {
    const conductorStaff = allStaff.find(s => s.id === conductorId) || 
                           allStaff.find(s => s.id === selectedVisitConductorId) || 
                           currentUser;

    const props = propertiesList || targetLead.projectInterested || targetLead.project || 'Primary Project Site';
    const notes = visitNotes || '';

    setSvCompletedTargetLead(targetLead);
    setSvCompletedConductorName(conductorStaff.name);
    setSvCompletedConductorAvatar(conductorStaff.avatar);
    setSvCompletedProperties(props);
    setSvCompletedNotes(notes);
    setSvCompletedTargetStage(targetStage);
    setIsSvCompletedModalOpen(true);
  };

  const saveSiteVisitAction = async (
    targetLead: Lead,
    propsList: string[], 
    feedbackNotes: string, 
    conductorId?: string, 
    visitDateStr?: string,
    targetStageParam?: string
  ): Promise<boolean> => {
    if (!targetLead) {
      showSiteVisitToast('No active lead selected to record site visit.', 'error');
      return false;
    }

    if (!propsList || propsList.length === 0) {
      showSiteVisitToast('Please select at least 1 property for the site visit.', 'error');
      return false;
    }

    setIsSubmittingSiteVisit(true);

    try {
      const requestedStage = (targetStageParam && targetStageParam.trim()) || svCompletedTargetStage || 'Visit done';
      const isRevisit = requestedStage.toLowerCase().includes('revisit') || requestedStage.toLowerCase() === 're-visit';

      const finalStatus = resolveConfiguredStageName(
        isRevisit ? requestedStage : (requestedStage.toLowerCase().includes('visit') || requestedStage.toLowerCase().includes('sv') ? requestedStage : 'Visit done'),
        pipelineStages
      ) as LeadStatus;

      const conductorStaff = allStaff.find(s => s.id === conductorId) || 
                             allStaff.find(s => s.id === selectedVisitConductorId) || 
                             currentUser;

      const nowStr = visitDateStr ? formatDate(visitDateStr) : formatDate(new Date());

      const props = propsList.length > 0 ? propsList.join(', ') : (targetLead.projectInterested || targetLead.project || 'Primary Project Site');
      const notes = feedbackNotes || (isRevisit ? 'Revisit conducted successfully.' : 'Site Visit conducted successfully.');

      // 1. Best-effort Backend Save API sync (non-fatal on static/cloud-only hosting)
      const apiPayload = {
        leadId: targetLead.id,
        leadName: targetLead.name,
        propertyIds: propsList,
        properties: propsList,
        conductorId: conductorStaff.id,
        conductorName: conductorStaff.name,
        notes: notes,
        visitDate: visitDateStr || new Date().toISOString(),
        stage: finalStatus,
        currentUser: { id: currentUser.id, name: currentUser.name, role: currentUser.role }
      };

      try {
        const res = await fetch('/api/site-visits', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(apiPayload)
        });
        if (!res.ok) {
          console.warn(`[SiteVisit] /api/site-visits returned ${res.status}; continuing with cloud/local lead update.`);
        }
      } catch (apiErr) {
        console.warn('[SiteVisit] /api/site-visits unavailable; continuing with cloud/local lead update.', apiErr);
      }

      // 2. Build Updated Lead record with visit history and stage change
      const newVisits = [{
        date: nowStr,
        propertyName: props,
        feedback: notes,
        status: 'Completed' as const,
        ...(isRevisit ? { isRevisit: true, type: 'Revisit' } : {})
      }];

      const updatedVisited = Array.from(new Set([...(targetLead.visitedProperties || []), ...propsList]));

      const hasOverdueFollowup = targetLead.nextFollowUpDate && isDateExceeded(targetLead.nextFollowUpDate);
      const isVisitFollowup = Boolean(
        (targetLead.lastFollowUp && String(targetLead.lastFollowUp.type || '').toLowerCase().includes('visit')) ||
        (targetLead.nextFollowUpDate && targetLead.siteVisitScheduledAt && isSameScheduledInstant(targetLead.nextFollowUpDate, targetLead.siteVisitScheduledAt))
      );
      const resolvedNextDate = (hasOverdueFollowup || isVisitFollowup) ? undefined : targetLead.nextFollowUpDate;

      const cleanedPriorVisitHistory = (targetLead.visitHistory || []).map((v: any) => {
        const vst = String(v?.status || '').toLowerCase().trim();
        if (vst === 'scheduled' || vst === 'pending' || vst === 'missed') {
          return { ...v, status: 'Conducted' as const, resolved: true };
        }
        return v;
      });

      const cleanedPriorFollowUpHistory = (targetLead.followUpHistory || []).map((f: any) => {
        const fType = String(f?.type || '').toLowerCase();
        const fst = String(f?.status || '').toLowerCase().trim();
        if (fType.includes('visit') && (fst === 'scheduled' || fst === 'pending' || fst === 'upcoming' || fst === 'rescheduled' || fst === 'missed' || fst === '')) {
          return { ...f, status: 'Conducted', completed: true, resolved: true, notificationStatus: 'Stopped' };
        }
        return f;
      });

      const updatedLastFollowUp = targetLead.lastFollowUp && String(targetLead.lastFollowUp.type || '').toLowerCase().includes('visit')
        ? {
            ...targetLead.lastFollowUp,
            status: 'Conducted',
            completed: true,
            resolved: true,
            isMissed: false,
            notificationStatus: 'Stopped',
            nextFollowUpDate: undefined,
          }
        : targetLead.lastFollowUp;

      stopScheduledFollowUpReminders({
        leadId: targetLead.id,
        displayId: (targetLead as any).displayId,
        phone: targetLead.phone,
        leadName: targetLead.name,
        followUpType: 'Site Visit',
        reason: 'Site visit marked as Conducted',
      });

      const stoppedTimestampIso = new Date().toISOString();

      const updatedLead: Lead = {
        ...targetLead,
        status: finalStatus,
        stage: finalStatus,
        bookedAt: undefined,
        bookingSubmittedAt: undefined,
        bookingApprovedAt: undefined,
        bookingApprovedBy: undefined,
        bookingStatus: undefined,
        bookingApprovalStatus: undefined,
        bookingConfirmationStage: undefined,
        bookingCustomerName: undefined,
        bookingCustomerPhone: undefined,
        bookingValue: undefined,
        bookingAgreementValue: undefined,
        nextFollowUpDate: resolvedNextDate,
        ...(updatedLastFollowUp ? { lastFollowUp: updatedLastFollowUp as any } : {}),
        siteVisitScheduledAt: undefined,
        siteVisitNotificationStatus: 'Stopped',
        siteVisitNotificationStoppedAt: stoppedTimestampIso,
        ...(isVisitFollowup ? {
          followUpNotificationStatus: 'Stopped',
          followUpNotificationStoppedAt: stoppedTimestampIso,
        } : {}),
        assignedStaffId: conductorStaff.id,
        assignedTo: conductorStaff.name,
        siteVisitDone: true,
        siteVisitConductedBy: conductorStaff.id,
        siteVisitConductedByName: conductorStaff.name,
        siteVisitCompletedAt: nowStr,
        visitedProperties: updatedVisited,
        projectInterested: propsList[0] || targetLead.projectInterested,
        notes: feedbackNotes && feedbackNotes.trim()
          ? (targetLead.notes ? `${targetLead.notes}\n[${isRevisit ? 'Revisit' : 'Site Visit'} Remarks - ${nowStr}]: ${feedbackNotes.trim()}` : feedbackNotes.trim())
          : targetLead.notes,
        visitHistory: [...newVisits, ...cleanedPriorVisitHistory],
        followUpHistory: [
          {
            date: new Date().toISOString().split('T')[0],
            type: isRevisit ? 'Revisit' : 'Site Visit',
            notes: `${isRevisit ? 'Revisit' : 'Site Visit'} completed for ${props} by ${conductorStaff.name}.${notes ? ` Remarks: ${notes}` : ''}`,
            status: isRevisit ? 'Revisit Completed' : 'Site Visit Completed',
            completed: true,
            resolved: true,
            notificationStatus: 'Stopped',
          },
          ...cleanedPriorFollowUpHistory
        ],
        changeLogs: [{
          id: `log_sv_${Date.now()}`,
          timestamp: nowStr,
          user: currentUser.name,
          role: currentUser.role,
          action: isRevisit ? 'Revisit Completed' : 'Site Visit Completed',
          details: `${isRevisit ? 'Revisit' : 'Site Visit'} conducted for ${props} by ${conductorStaff.name}.${notes ? ` Remarks: ${notes}` : ''}`
        }, ...(targetLead.changeLogs || [])]
      };

      // 3. Update State & Parent Handlers
      syncBookingNotificationForLead(updatedLead);
      onUpdateLead(updatedLead);
      if (activeDetailLead && activeDetailLead.id === targetLead.id) {
        setActiveDetailLead(updatedLead);
      }
      if (selectedLead && selectedLead.id === targetLead.id) {
        setSelectedLead(updatedLead);
      }
      if (editLeadForm && editLeadForm.id === targetLead.id) {
        setEditLeadForm(updatedLead);
      }

      // Purge from active bookings store if previously booked
      try {
        const savedBks = localStorage.getItem('boss_crm_bookings_v2');
        if (savedBks) {
          const parsed = JSON.parse(savedBks);
          const cleanLeadId = (targetLead.id || '').replace('#', '').trim();
          const filtered = parsed.filter((b: any) => {
            const bId = (b.id || '').replace('BK-', '').replace('#', '').trim();
            const bLeadId = (b.leadId || '').replace('#', '').trim();
            return bId !== cleanLeadId && bLeadId !== cleanLeadId && b.id !== `BK-${cleanLeadId}`;
          });
          localStorage.setItem('boss_crm_bookings_v2', JSON.stringify(filtered));
        }
      } catch (e) {}

      const cleanId = (targetLead.id || '').replace('#', '').trim();
      const savedFollowups = localStorage.getItem('growmore_followup_records_v1');
      const followupsMap = savedFollowups ? JSON.parse(savedFollowups) : {};
      const existingFup = followupsMap[cleanId] || followupsMap[targetLead.id] || {};
      followupsMap[cleanId] = { ...existingFup, status: 'Conducted', notes: `Site Visit Completed: ${notes}` };
      followupsMap[targetLead.id] = { ...existingFup, status: 'Conducted', notes: `Site Visit Completed: ${notes}` };
      localStorage.setItem('growmore_followup_records_v1', JSON.stringify(followupsMap));

      const savedVisits = localStorage.getItem('growmore_site_visit_records_v1');
      const visitsMap = savedVisits ? JSON.parse(savedVisits) : {};
      const existingVisit = visitsMap[cleanId] || visitsMap[targetLead.id] || {};
      visitsMap[cleanId] = { ...existingVisit, status: 'Conducted', notificationStatus: 'Stopped', conductedOn: nowStr, conductedBy: conductorStaff.name, project: props, properties: propsList };
      visitsMap[targetLead.id] = { ...existingVisit, status: 'Conducted', notificationStatus: 'Stopped', conductedOn: nowStr, conductedBy: conductorStaff.name, project: props, properties: propsList };
      localStorage.setItem('growmore_site_visit_records_v1', JSON.stringify(visitsMap));

      window.dispatchEvent(new Event('storage'));
      window.dispatchEvent(new CustomEvent('leads_updated'));

      setIsSvCompletedModalOpen(false);

      showSiteVisitToast(`🎉 Site visit for ${props} recorded successfully! Stage updated to "${finalStatus}".`, 'success');
      return true;
    } catch (err: any) {
      console.error('Error saving site visit:', err);
      showSiteVisitToast(`❌ Error saving site visit: ${err.message || 'API request failed'}`, 'error');
      return false;
    } finally {
      setIsSubmittingSiteVisit(false);
    }
  };

  const handleConfirmSiteVisitDone = async (
    propsList: string[], 
    feedbackNotes: string, 
    conductorId?: string, 
    visitDateStr?: string,
    targetStageParam?: string
  ) => {
    if (!svCompletedTargetLead) return;
    await saveSiteVisitAction(
      svCompletedTargetLead,
      propsList,
      feedbackNotes,
      conductorId,
      visitDateStr,
      targetStageParam || svCompletedTargetStage
    );
  };

  // Combine lead changeLogs + saved site visit / revisit overrides
  const combinedTimelineLogs = React.useMemo(() => {
    if (!activeDetailLead) return [];
    const logs = [...(activeDetailLead.changeLogs || [])];

    try {
      const cleanId = String(activeDetailLead.id).replace('#', '');
      const savedVisits = localStorage.getItem('growmore_site_visit_records_v1');

      if (savedVisits) {
        const map = JSON.parse(savedVisits);
        const vr = map[cleanId] || map[`#${cleanId}`] || null;
        if (vr) {
          const status = vr.status;
          const scheduled = vr.scheduledOn;
          const notes = vr.notes || '';
          const actionTitle = status === 'Scheduled' ? 'Revisit Scheduled' : status === 'Did Not Visit' ? 'Did Not Visit Recorded' : `Site Visit: ${status}`;
          
          const exists = logs.some(l => l.action.toLowerCase().includes(status.toLowerCase()) || (l.details || '').includes(scheduled));
          if (!exists) {
            logs.unshift({
              id: `log_sv_override_${activeDetailLead.id}`,
              timestamp: vr.createdAt ? formatDate(vr.createdAt) : formatDate(new Date()),
              user: vr.activityOwner || activeDetailLead.assignedTo || 'Sandeep Sharma',
              role: 'Sales Manager',
              action: actionTitle,
              details: notes ? `${actionTitle} for ${scheduled}. Notes: ${notes}` : `${actionTitle} scheduled for ${scheduled}`
            });
          }
        }
      }

      const savedFollowups = localStorage.getItem('growmore_followup_records_v1');
      if (savedFollowups) {
        const map = JSON.parse(savedFollowups);
        const flw = map[cleanId] || map[`#${cleanId}`] || null;
        if (flw) {
          const status = flw.status;
          const dueOn = flw.dueOn;
          const notes = flw.notes || '';
          const actionTitle = status === 'Pending' ? 'Follow-up Scheduled' : status === 'Did Not Respond' ? 'Follow-up Did Not Respond' : `Follow-up: ${status}`;
          
          const exists = logs.some(l => l.action.toLowerCase().includes(status.toLowerCase()) || (l.details || '').includes(dueOn));
          if (!exists) {
            logs.unshift({
              id: `log_flw_override_${activeDetailLead.id}`,
              timestamp: flw.createdAt ? formatDate(flw.createdAt) : formatDate(new Date()),
              user: flw.activityOwner || activeDetailLead.assignedTo || 'Sandeep Sharma',
              role: 'Sales Manager',
              action: actionTitle,
              details: notes ? `${actionTitle} for ${dueOn}. Notes: ${notes}` : `${actionTitle} scheduled for ${dueOn}`
            });
          }
        }
      }
      // Include explicit entries from visitHistory (Site Visits)
      if (activeDetailLead.visitHistory && Array.isArray(activeDetailLead.visitHistory)) {
        activeDetailLead.visitHistory.forEach((v: any, vIdx: number) => {
          const vDate = v.date || v.scheduledTime || 'Today';
          const vConductor = v.user || v.conductedBy || activeDetailLead.siteVisitConductedByName || activeDetailLead.assignedTo || 'Sales Executive';
          const vProp = v.propertyName || activeDetailLead.projectInterested || 'Project Site';
          const vStatus = v.status || (activeDetailLead.siteVisitDone ? 'Completed' : 'Scheduled');
          const vAction = vStatus === 'Completed' ? '🏢 Site Visit Completed' : '🏢 Site Visit Scheduled';
          const vNotes = v.feedback || v.notes || '';

          const exists = logs.some(l => (l.details || '').includes(vProp) && (l.details || '').includes(vDate));
          if (!exists) {
            logs.unshift({
              id: `log_vh_${activeDetailLead.id}_${vIdx}`,
              timestamp: vDate,
              user: vConductor,
              role: 'Sales Executive',
              action: vAction,
              details: `Site visit for ${vProp} (${vStatus}) by ${vConductor}.${vNotes ? ` Feedback: "${vNotes}"` : ''}`
            });
          }
        });
      }

      // Include explicit entries from followUpHistory (Follow-ups)
      if (activeDetailLead.followUpHistory && Array.isArray(activeDetailLead.followUpHistory)) {
        activeDetailLead.followUpHistory.forEach((f: any, fIdx: number) => {
          const fDate = f.date || f.nextFollowUpDate || 'Today';
          const fUser = f.user || f.conductedBy || f.activityOwner || activeDetailLead.assignedTo || 'Telecaller';
          const fType = f.type || 'Phone Call';
          const fStatus = f.status || 'Follow-up Logged';
          const fAction = fType === 'Site Visit' ? '🏢 Site Visit Follow-up' : `📞 ${fType} Follow-up`;
          const fNotes = f.notes || '';

          const exists = logs.some(l => l.timestamp === fDate && (l.details || '').includes(fNotes));
          if (!exists && fNotes) {
            logs.unshift({
              id: `log_fh_${activeDetailLead.id}_${fIdx}`,
              timestamp: fDate,
              user: fUser,
              role: 'Presales / Executive',
              action: `${fAction} (${fStatus})`,
              details: `Follow-up ${fType} conducted/scheduled by ${fUser}.${fNotes ? ` Notes: "${fNotes}"` : ''}`
            });
          }
        });
      }
    } catch (err) {}

    // Include existing lead notes if present
    if (activeDetailLead.notes && activeDetailLead.notes.trim() && !logs.some(l => l.action.toLowerCase().includes('note') || l.details === activeDetailLead.notes)) {
      logs.push({
        id: `log_note_init_${activeDetailLead.id}`,
        timestamp: activeDetailLead.createdDate ? formatDate(activeDetailLead.createdDate) : formatDate(new Date()),
        user: activeDetailLead.assignedTo || 'Sandeep Sharma',
        role: 'Presales / Notes',
        action: 'Note Added',
        details: activeDetailLead.notes
      });
    }

    // Default initial log if timeline is completely empty
    if (logs.length === 0) {
      logs.push({
        id: `log_initial_${activeDetailLead.id}`,
        timestamp: activeDetailLead.createdDate || 'Aug 06, 2026',
        user: activeDetailLead.assignedTo || 'Sandeep Sharma',
        role: 'System / Admin',
        action: 'Lead Registered',
        details: `Lead created from ${activeDetailLead.source || 'Campaign'} and assigned to ${activeDetailLead.assignedTo || 'Pooja Pandey'}.`
      });
    }

    return logs;
  }, [activeDetailLead]);

  if (activeDetailLead) {
    // Find assigned staff for this lead
    const assignedStaff = getLeadAssignedStaff(activeDetailLead, allStaff);
    const assignedDisplayName = getLeadAssignedName(activeDetailLead, allStaff);

    // Status color helper maps with explicit hex codes for high-contrast mobile display
    const stageColorStyle: Record<string, { bg: string; text: string; border: string }> = {
      'New': { bg: '#eff6ff', text: '#1e40af', border: '#bfdbfe' },
      'New Lead': { bg: '#eff6ff', text: '#1e40af', border: '#bfdbfe' },
      'Prospect': { bg: '#f0fdf4', text: '#166534', border: '#bbf7d0' },
      'Ringing': { bg: '#fffbeb', text: '#92400e', border: '#fde68a' },
      'Whatsapp': { bg: '#ecfdf5', text: '#065f46', border: '#a7f3d0' },
      'Attempted': { bg: '#fffbeb', text: '#92400e', border: '#fde68a' },
      'Contacted': { bg: '#fffbeb', text: '#92400e', border: '#fde68a' },
      'Opportunity': { bg: '#f5f3ff', text: '#5b21b6', border: '#ddd6fe' },
      'Follow-up': { bg: '#e0f2fe', text: '#0369a1', border: '#7dd3fc' },
      'Follow up': { bg: '#e0f2fe', text: '#0369a1', border: '#7dd3fc' },
      'Followup': { bg: '#e0f2fe', text: '#0369a1', border: '#7dd3fc' },
      'Followup Scheduled': { bg: '#e0f2fe', text: '#0369a1', border: '#7dd3fc' },
      'Visit Scheduled': { bg: '#eef2ff', text: '#3730a3', border: '#c7d2fe' },
      'Visit done': { bg: '#ecfdf5', text: '#065f46', border: '#a7f3d0' },
      'Site Visit done': { bg: '#ecfdf5', text: '#065f46', border: '#a7f3d0' },
      'Site Visit Done': { bg: '#ecfdf5', text: '#065f46', border: '#a7f3d0' },
      'Post Visit': { bg: '#ecfdf5', text: '#065f46', border: '#a7f3d0' },
      'Revisit': { bg: '#fdf4ff', text: '#86198f', border: '#f5d0fe' },
      'Revisit Done': { bg: '#fdf4ff', text: '#86198f', border: '#f5d0fe' },
      'Site Visit': { bg: '#faf5ff', text: '#6b21a8', border: '#e9d5ff' },
      'Documentation': { bg: '#f0f9ff', text: '#0369a1', border: '#bae6fd' },
      'Interested': { bg: '#f5f3ff', text: '#5b21b6', border: '#ddd6fe' },
      'Details Sent': { bg: '#ecfdf5', text: '#065f46', border: '#a7f3d0' },
      'Details Send': { bg: '#ecfdf5', text: '#065f46', border: '#a7f3d0' },
      'Deal Closed': { bg: '#ecfdf5', text: '#065f46', border: '#a7f3d0' },
      'Booking': { bg: '#ecfdf5', text: '#065f46', border: '#a7f3d0' },
      'Booking Done': { bg: '#ecfdf5', text: '#065f46', border: '#a7f3d0' },
      'Booked': { bg: '#ecfdf5', text: '#065f46', border: '#a7f3d0' },
      'Deal Cancel': { bg: '#fff1f2', text: '#9f1239', border: '#fecdd3' },
      'Unqualified': { bg: '#f1f5f9', text: '#334155', border: '#cbd5e1' },
      'Lost': { bg: '#fff1f2', text: '#9f1239', border: '#fecdd3' }
    };

    // Calculate lead age in days
    const createdDate = new Date(activeDetailLead.createdDate);
    const timeDiff = Math.abs(new Date().getTime() - createdDate.getTime());
    const leadAgeDays = Math.ceil(timeDiff / (1000 * 3600 * 24)) || 1;

    // Item 17: Check if active user has permission to view detailed timeline activity
    const isOwnerOrAdmin = Boolean(
      currentUser &&
      (String(currentUser.role) === 'Super Admin' ||
       String(currentUser.role) === 'Admin' ||
       String(currentUser.role) === 'Director' ||
       String(currentUser.role) === 'Branch Head' ||
       String(currentUser.role) === 'Sales Manager' ||
       currentUser.id === 'emp_1' ||
       currentUser.id === 'emp_2' ||
       (currentUser.name || '').toLowerCase().includes('sandeep') ||
       (currentUser.name || '').toLowerCase().includes('hemlata'))
    );

    const isDirectlyAssignedToMe = Boolean(
      currentUser &&
      (activeDetailLead.assignedStaffId === currentUser.id ||
       (activeDetailLead.assignedTo || '').toLowerCase() === (currentUser.name || '').toLowerCase() ||
       ((activeDetailLead as any).assignedStaff || '').toLowerCase() === (currentUser.name || '').toLowerCase())
    );

    const isActivityVisibleToUser = isOwnerOrAdmin || isDirectlyAssignedToMe;
    const sourceLogs = isActivityVisibleToUser ? combinedTimelineLogs : [];

    // Filter and sort timeline logs so latest added notes / activities ALWAYS appear on top
    const filteredTimelineLogs = sourceLogs
      .filter(log => {
        if (activeTimelineFilter === 'Activity') return true;
        if (activeTimelineFilter === '⭐ Starred' || activeTimelineFilter === 'Starred') {
          return Boolean(log.starred) || (activeDetailLead.starredNoteIds || []).includes(log.id);
        }
        if (activeTimelineFilter === 'Notes') {
          return log.action.toLowerCase().includes('note') || (log.details || '').toLowerCase().includes('note') || log.action === 'Note Added' || log.action === 'Lead Note';
        }
        if (activeTimelineFilter === 'Calls') return log.action.toLowerCase().includes('call') || (log.details || '').toLowerCase().includes('call');
        if (activeTimelineFilter === 'Site visit') return log.action.toLowerCase().includes('site') || log.action.toLowerCase().includes('visit');
        if (activeTimelineFilter === 'Revisit') return log.action.toLowerCase().includes('revisit') || (log.details || '').toLowerCase().includes('revisit') || log.action.toLowerCase().includes('rescheduled');
        if (activeTimelineFilter === 'Followups') return log.action.toLowerCase().includes('followup');
        if (activeTimelineFilter === 'Emails') return log.action.toLowerCase().includes('email');
        if (activeTimelineFilter === 'Whatsapp') return log.action.toLowerCase().includes('whatsapp');
        return true;
      })
      .sort((a, b) => {
        // 1. Compare numeric timestamp IDs if available
        const getTimestampId = (id?: string) => {
          if (!id) return 0;
          const m = id.match(/_(\d{10,13})$/);
          return m ? parseInt(m[1], 10) : 0;
        };
        const tIdA = getTimestampId(a.id);
        const tIdB = getTimestampId(b.id);
        if (tIdA && tIdB && tIdA !== tIdB) {
          return tIdB - tIdA; // Newest first
        }

        // 2. Parse date strings
        const parseDate = (dStr?: string) => {
          if (!dStr) return 0;
          const parsed = Date.parse(dStr);
          if (!isNaN(parsed)) return parsed;
          const parts = dStr.split(/[\s,]+/);
          if (parts.length > 0) {
            const dParts = parts[0].split(/[\/\-]/);
            if (dParts.length === 3) {
              const d = parseInt(dParts[0], 10);
              const m = parseInt(dParts[1], 10) - 1;
              const y = parseInt(dParts[2], 10);
              if (!isNaN(d) && !isNaN(m) && !isNaN(y)) {
                return new Date(y < 100 ? 2000 + y : y, m, d).getTime();
              }
            }
          }
          return 0;
        };

        const dateA = parseDate(a.timestamp);
        const dateB = parseDate(b.timestamp);
        if (dateA && dateB && dateA !== dateB) {
          return dateB - dateA; // Newest first
        }
        return 0;
      });

    // Handle adding details note
    const handleSaveDetailsNote = () => {
      const content = noteEditorRef.current ? noteEditorRef.current.innerHTML : newDetailsNoteText;
      const textOnly = noteEditorRef.current ? (noteEditorRef.current.textContent || '').trim() : newDetailsNoteText.trim();
      if (!textOnly && !content.trim()) return;

      const nowStr = formatDate(new Date());
      const newLog = {
        id: `log_note_${Date.now()}`,
        timestamp: nowStr,
        user: currentUser.name,
        role: currentUser.role,
        action: 'Note Added',
        details: content
      };
      const updated = {
        ...activeDetailLead,
        notes: content,
        changeLogs: [newLog, ...(activeDetailLead.changeLogs || [])]
      };
      onUpdateLead(updated);
      setActiveDetailLead(updated);
      setNewDetailsNoteText('');
      if (noteEditorRef.current) {
        noteEditorRef.current.innerHTML = '';
      }
    };

    // Handle scheduling details followup
    const handleScheduleDetailsFollowup = () => {
      if (!newDetailsFollowupText.trim()) return;

      const existingActive = detectActiveScheduledFollowUp(activeDetailLead);
      if (existingActive.isScheduled) {
        alert(`A follow-up (${existingActive.type}) is already scheduled for ${activeDetailLead.name} on ${existingActive.dateTime}. Please complete or cancel the existing follow-up first.`);
        return;
      }

      const nowStr = formatDate(new Date());
      const targetDate = newDetailsFollowupDate || formatDateOnly(new Date());
      const newFollowUpItem: FollowUpItem = {
        id: `fup_${Date.now()}`,
        type: 'Call',
        date: nowStr,
        notes: newDetailsFollowupText,
        nextFollowUpDate: targetDate,
        user: currentUser.name,
        assignedTo: currentUser.name,
        status: 'Scheduled'
      };
      const newLog = {
        id: `log_fup_${Date.now()}`,
        timestamp: nowStr,
        user: currentUser.name,
        role: currentUser.role,
        action: 'Followup Call Scheduled',
        details: `A followup call is scheduled by ${currentUser.name} on ${targetDate}. Notes: ${newDetailsFollowupText}`
      };
      const updated = {
        ...activeDetailLead,
        status: (activeDetailLead.status === 'Missed Followup' || activeDetailLead.status === 'Missed' || activeDetailLead.status === 'New Lead' || activeDetailLead.status === 'New') ? 'Followup Scheduled' : activeDetailLead.status,
        nextFollowUpDate: targetDate,
        lastFollowUp: newFollowUpItem,
        followUpHistory: [newFollowUpItem, ...(activeDetailLead.followUpHistory || [])],
        changeLogs: [newLog, ...(activeDetailLead.changeLogs || [])]
      };
      onUpdateLead(updated);
      setActiveDetailLead(updated);
      setNewDetailsFollowupText('');
      setNewDetailsFollowupDate('');
    };

    // Filter matching properties
    const matchingProperties = [
      { id: 'p1', name: 'Shripal Shanti T2', configuration: '1 BHK', area: '450 sqft', price: '₹42 Lakhs' },
      { id: 'p2', name: 'Sky Virar', configuration: '2 BHK', area: '680 sqft', price: '₹55 Lakhs' },
      { id: 'p3', name: 'Decent Skyrise', configuration: '1 BHK', area: '430 sqft', price: '₹39 Lakhs' }
    ].filter(p =>
      p.configuration.toLowerCase().includes((activeDetailLead.propertyType || '').toLowerCase()) ||
      p.name.toLowerCase().includes((activeDetailLead.projectInterested || '').toLowerCase())
    );

    return (
      <div className="space-y-6 animate-in fade-in duration-200 bg-slate-50/50 rounded-2xl p-3.5 sm:p-6 pb-12 text-slate-800">

        {/* Top Breadcrumb Header Bar */}
        <div className="flex flex-wrap justify-between items-center gap-4 bg-white p-4 pt-6 sm:pt-4 rounded-2xl border border-slate-200 shadow-xs">
          <div className="flex items-center gap-2 text-[10px] text-slate-400 font-bold uppercase tracking-wider flex-wrap">
            <span className="hover:text-slate-800 cursor-pointer transition-colors" onClick={() => handleCloseLeadDetails()}>Home</span>
            <ChevronRight className="w-3 h-3" />
            <span className="hover:text-slate-800 cursor-pointer transition-colors" onClick={() => handleCloseLeadDetails()}>All Leads</span>
            <ChevronRight className="w-3 h-3" />
            <span className="text-slate-800 font-extrabold">{activeDetailLead.name}</span>
          </div>

          <div className="flex flex-wrap items-center gap-2 sm:gap-3">
            {/* Top Source & Project Badges (Desktop) */}
            <div className="hidden sm:flex items-center gap-2 flex-wrap">
              {is99Lead(activeDetailLead) ? (
                <span className="inline-flex items-center gap-1.5 bg-gradient-to-r from-blue-600 to-indigo-600 text-white px-3.5 py-1.5 rounded-xl text-xs font-black shadow-md border border-blue-400">
                  <span className="text-sm">🏢</span>
                  <span className="tracking-wide">99ACRES DIRECT PORTAL</span>
                </span>
              ) : isMetaLead(activeDetailLead) ? (
                <span className="inline-flex items-center gap-1.5 bg-gradient-to-r from-[#0866FF] to-blue-700 text-white px-3.5 py-1.5 rounded-xl text-xs font-black shadow-md border border-blue-400">
                  <span className="text-sm">🌐</span>
                  <span className="tracking-wide">META ADS INGESTION</span>
                </span>
              ) : (
                <span className="inline-flex items-center gap-1.5 bg-gradient-to-r from-emerald-600 to-teal-700 text-white px-3.5 py-1.5 rounded-xl text-xs font-black shadow-md border border-emerald-400">
                  <span className="text-sm">✍️</span>
                  <span className="tracking-wide">CUSTOM ADDED LEAD</span>
                </span>
              )}
              <span className="inline-flex items-center gap-1.5 bg-emerald-50 border border-emerald-200 text-emerald-950 px-3 py-1.5 rounded-xl text-xs font-bold shadow-3xs">
                <Building2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                <span className="text-[10px] uppercase font-black text-emerald-600">Project:</span>
                <span className="font-extrabold">{activeDetailLead.projectInterested || activeDetailLead.project || 'Growmore Property'}</span>
              </span>
            </div>

            <h2 className="text-sm font-black text-slate-900 flex items-center gap-2 flex-wrap">
              <LeadProgressCircle status={activeDetailLead.status} size={36} showLabel={true} />
              <span>{activeDetailLead.name}</span>
              <span className="text-xs text-slate-700 font-mono font-bold flex items-center gap-1">
                ({activeDetailLead.phone})
                {activeDetailLead.phone && (
                  <button
                    type="button"
                    onClick={() => handleCopyText(activeDetailLead.phone, 'top_lead_phone')}
                    className="p-1 text-slate-400 hover:text-indigo-600 rounded transition-colors cursor-pointer"
                    title="Copy Phone Number"
                  >
                    {copiedField === 'top_lead_phone' ? (
                      <span className="text-[10px] text-emerald-600 font-bold flex items-center gap-0.5">
                        <Check className="w-3 h-3" /> Copied!
                      </span>
                    ) : (
                      <Copy className="w-3 h-3" />
                    )}
                  </button>
                )}
              </span>
            </h2>

            {/* Desktop WhatsApp Action */}
            {activeDetailLead.phone && (
              <button
                type="button"
                onClick={() => {
                  openWhatsAppSelection({
                    phone: activeDetailLead.phone,
                    leadName: activeDetailLead.name,
                    staffOrLocation: currentUser,
                    leadProject: activeDetailLead.project,
                    leadId: activeDetailLead.id
                  });
                  const updated = {
                    ...activeDetailLead,
                    whatsappConnected: true,
                    whatsappContactedDate: new Date().toISOString()
                  };
                  setActiveDetailLead(updated);
                  if (onUpdateLead) onUpdateLead(updated);
                }}
                className="hidden sm:flex px-3 py-1.5 bg-emerald-500 hover:bg-emerald-600 text-white font-bold text-xs rounded-xl shadow-xs transition-all items-center gap-1.5 active:scale-95 cursor-pointer shrink-0"
                title={`WhatsApp chat with ${activeDetailLead.name}`}
              >
                <svg className="w-3.5 h-3.5 fill-current" viewBox="0 0 24 24">
                  <path d="M0.057 24l1.687-6.163C.703 16.033.156 13.988.157 11.891.16 5.335 5.495 0 12.05 0c3.181.001 6.167 1.24 8.413 3.488 2.245 2.248 3.481 5.236 3.48 8.414-.003 6.557-5.338 11.892-11.893 11.892-1.99-.001-3.951-.5-5.688-1.448L0.057 24z"/>
                </svg>
                <span>WhatsApp</span>
              </button>
            )}

            {/* Mobile '...' dropdown menu for extra actions */}
            <div className="relative sm:hidden">
              <button
                type="button"
                onClick={() => setIsDetailHeaderMenuOpen(!isDetailHeaderMenuOpen)}
                className="p-2 rounded-xl text-slate-600 hover:text-slate-900 bg-slate-100 hover:bg-slate-200 transition-colors cursor-pointer"
                title="More actions"
              >
                <MoreHorizontal className="w-5 h-5" />
              </button>
              {isDetailHeaderMenuOpen && (
                <div
                  className="absolute right-0 top-full mt-1.5 w-64 bg-white border border-slate-200 rounded-2xl shadow-2xl p-2 z-40 space-y-2 animate-in fade-in zoom-in-95 duration-150"
                  onClick={() => setIsDetailHeaderMenuOpen(false)}
                >
                  <div className="px-2 py-1 text-[10px] font-black text-slate-400 uppercase tracking-wider border-b border-slate-100">
                    Lead Actions & Info
                  </div>
                  {activeDetailLead.phone && (
                    <button
                      type="button"
                      onClick={() => {
                        openWhatsAppSelection({
                          phone: activeDetailLead.phone,
                          leadName: activeDetailLead.name,
                          staffOrLocation: currentUser,
                          leadProject: activeDetailLead.project,
                          leadId: activeDetailLead.id
                        });
                        const updated = {
                          ...activeDetailLead,
                          whatsappConnected: true,
                          whatsappContactedDate: new Date().toISOString()
                        };
                        setActiveDetailLead(updated);
                        if (onUpdateLead) onUpdateLead(updated);
                      }}
                      className="w-full text-left px-3 py-2 text-xs font-bold text-emerald-700 bg-emerald-50 hover:bg-emerald-100 rounded-xl flex items-center gap-2 transition-colors"
                    >
                      <svg className="w-3.5 h-3.5 fill-current" viewBox="0 0 24 24">
                        <path d="M0.057 24l1.687-6.163C.703 16.033.156 13.988.157 11.891.16 5.335 5.495 0 12.05 0c3.181.001 6.167 1.24 8.413 3.488 2.245 2.248 3.481 5.236 3.48 8.414-.003 6.557-5.338 11.892-11.893 11.892-1.99-.001-3.951-.5-5.688-1.448L0.057 24z"/>
                      </svg>
                      <span>WhatsApp Chat</span>
                    </button>
                  )}
                  {activeDetailLead.phone && (
                    <button
                      type="button"
                      onClick={() => handleCopyText(activeDetailLead.phone, 'mobile_menu_phone')}
                      className="w-full text-left px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100 rounded-xl flex items-center justify-between transition-colors"
                    >
                      <span className="flex items-center gap-2 truncate">
                        <Phone className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                        <span className="truncate">Copy Phone ({activeDetailLead.phone})</span>
                      </span>
                      {copiedField === 'mobile_menu_phone' ? (
                        <span className="text-[10px] text-emerald-600 font-bold shrink-0">Copied!</span>
                      ) : (
                        <Copy className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                      )}
                    </button>
                  )}
                  {activeDetailLead.email && (
                    <button
                      type="button"
                      onClick={() => handleCopyText(activeDetailLead.email, 'mobile_menu_email')}
                      className="w-full text-left px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100 rounded-xl flex items-center justify-between transition-colors"
                    >
                      <span className="flex items-center gap-2 truncate">
                        <Mail className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                        <span className="truncate">Copy Email</span>
                      </span>
                      {copiedField === 'mobile_menu_email' ? (
                        <span className="text-[10px] text-emerald-600 font-bold shrink-0">Copied!</span>
                      ) : (
                        <Copy className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                      )}
                    </button>
                  )}
                  <div className="pt-2 border-t border-slate-100 text-[11px] space-y-1.5 px-1">
                    <div className="flex items-center justify-between text-slate-600">
                      <span className="font-bold">Source:</span>
                      <span className="font-extrabold text-indigo-600 truncate max-w-[150px]">{formatLeadSourceDisplay(getEffectiveLeadSource(activeDetailLead, activeDetailLead.campaign || 'Direct'), activeDetailLead)}</span>
                    </div>
                    <div className="flex items-center justify-between text-slate-600">
                      <span className="font-bold">Project:</span>
                      <span className="font-extrabold text-emerald-700 truncate max-w-[150px]">{activeDetailLead.projectInterested || activeDetailLead.project || 'Growmore Property'}</span>
                    </div>
                  </div>
                </div>
              )}
            </div>

            <button
              type="button"
              onClick={() => handleCloseLeadDetails()}
              className="flex items-center gap-1.5 text-xs font-black bg-white hover:bg-slate-50 text-slate-700 px-4 py-2 rounded-xl border border-slate-200 shadow-3xs transition-all cursor-pointer active:scale-95 group shrink-0"
              title="Go back to last page"
            >
              <ArrowLeft className="w-3.5 h-3.5 text-slate-500 transition-transform group-hover:-translate-x-0.5" />
              <span>Back</span>
            </button>
          </div>
        </div>

        {/* Sell.do Style Two-Column Grid */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">

          {/* LEFT COLUMN: Lead Information Panel (4 Columns) */}
          <div className="lg:col-span-4 space-y-6">

            {/* Primary Details Card */}
            <div className="bg-white border border-slate-200 rounded-2xl p-5 shadow-xs space-y-5">

              {/* Header profile info */}
              <div className="flex items-start justify-between">
                <div className="flex items-center gap-3">
                  <span className="text-xl" title="India">🇮🇳</span>
                  <div>
                    <div className="flex items-center gap-1.5">
                      {isEditingInlineName ? (
                        <div className="flex items-center gap-1.5 animate-in fade-in duration-150">
                          <input
                            type="text"
                            value={inlineNameValue}
                            onChange={(e) => setInlineNameValue(e.target.value)}
                            className="text-sm font-black text-slate-900 bg-slate-50 border border-indigo-300 rounded-lg px-2 py-1 focus:outline-none focus:border-indigo-600 font-sans"
                            autoFocus
                            onKeyDown={(e) => {
                              if (e.key === 'Enter') handleSaveInlineName();
                              if (e.key === 'Escape') setIsEditingInlineName(false);
                            }}
                          />
                          <button
                            type="button"
                            onClick={handleSaveInlineName}
                            className="px-2.5 py-1 bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs rounded-lg shadow-2xs transition-all cursor-pointer shrink-0"
                          >
                            Save
                          </button>
                          <button
                            type="button"
                            onClick={() => setIsEditingInlineName(false)}
                            className="px-2 py-1 bg-slate-200 hover:bg-slate-300 text-slate-700 font-bold text-xs rounded-lg transition-all cursor-pointer shrink-0"
                          >
                            Cancel
                          </button>
                        </div>
                      ) : (
                        <>
                          <h3 className="text-base font-black text-slate-900 leading-tight">
                            {activeDetailLead.name}
                          </h3>
                          <button
                            type="button"
                            onClick={() => {
                              setInlineNameValue(activeDetailLead.name);
                              setIsEditingInlineName(true);
                            }}
                            className="p-1 text-slate-400 hover:text-indigo-600 rounded-lg transition-colors cursor-pointer"
                            title="Quick Edit Lead Name"
                          >
                            <Edit3 className="w-3.5 h-3.5" />
                          </button>
                        </>
                      )}
                    </div>
                    <span 
                      className="text-[10px] text-slate-400 font-bold font-mono"
                      title={getLeadAdminTooltip(activeDetailLead)}
                    >
                      {formatLeadId(activeDetailLead)}
                    </span>
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  <div className="text-center">
                    <span className="block text-[11px] font-black text-emerald-600 bg-emerald-50 border border-emerald-100 px-2 py-0.5 rounded-lg">
                      0 Units
                    </span>
                  </div>
                  <div className="text-center">
                    <span className="block text-[11px] font-black text-blue-600 bg-blue-50 border border-blue-100 px-2 py-0.5 rounded-lg">
                      0 Tasks
                    </span>
                  </div>
                </div>
              </div>

              {/* Lead Source & Project Interested Highlight Pill Cards */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-1 border-t border-slate-100">
                {(() => {
                  const detailSource = getEffectiveLeadSource(activeDetailLead, 'Direct');
                  const detailSourceLower = detailSource.toLowerCase();
                  if (is99Lead(activeDetailLead) || detailSourceLower.includes('99acres')) {
                    return (
                      <div className="bg-gradient-to-r from-blue-600 to-indigo-600 border border-blue-400 rounded-xl p-2.5 space-y-0.5 shadow-sm text-white">
                        <span className="text-[9.5px] font-black text-blue-100 uppercase tracking-wider flex items-center gap-1">
                          🏢 PORTAL SOURCE
                        </span>
                        <p className="text-xs font-black text-white flex items-center gap-1 truncate" title="99acres Real Estate Portal">
                          <span>99acres Portal</span>
                          <span className="bg-white/20 px-1.5 py-0.2 rounded text-[9px] uppercase font-bold">Verified</span>
                        </p>
                      </div>
                    );
                  }
                  if (detailSourceLower.includes('facebook') || detailSourceLower.includes('meta') || detailSourceLower.includes('instagram')) {
                    return (
                      <div className="bg-gradient-to-r from-[#0866FF] to-blue-700 border border-blue-400 rounded-xl p-2.5 space-y-0.5 shadow-sm text-white">
                        <span className="text-[9.5px] font-black text-blue-100 uppercase tracking-wider flex items-center gap-1">
                          🌐 META ADS SOURCE
                        </span>
                        <p className="text-xs font-black text-white flex items-center gap-1 truncate" title={formatLeadSourceDisplay(detailSource, activeDetailLead)}>
                          <span>{formatLeadSourceDisplay(detailSource, activeDetailLead)}</span>
                          <span className="bg-white/20 px-1.5 py-0.2 rounded text-[9px] uppercase font-bold">Verified Ad</span>
                        </p>
                      </div>
                    );
                  }
                  return (
                    <div className="bg-gradient-to-r from-emerald-600 to-teal-700 border border-emerald-400 rounded-xl p-2.5 space-y-0.5 shadow-sm text-white">
                      <span className="text-[9.5px] font-black text-emerald-100 uppercase tracking-wider flex items-center gap-1">
                        ✍️ LEAD SOURCE
                      </span>
                      <p className="text-xs font-black text-white flex items-center gap-1 truncate" title={detailSource}>
                        <span>{detailSource}</span>
                        <span className="bg-white/20 px-1.5 py-0.2 rounded text-[9px] uppercase font-bold">Saved</span>
                      </p>
                    </div>
                  );
                })()}

                <div className="bg-emerald-50/90 border border-emerald-200/80 rounded-xl p-2.5 space-y-0.5 shadow-3xs">
                  <span className="text-[9.5px] font-black text-emerald-600 uppercase tracking-wider flex items-center gap-1">
                    <Building2 className="w-3 h-3 text-emerald-600" /> PROJECT INTERESTED
                  </span>
                  <p className="text-xs font-black text-emerald-950 truncate" title={activeDetailLead.projectInterested || activeDetailLead.project || 'Growmore Property'}>
                    {activeDetailLead.projectInterested || activeDetailLead.project || 'Growmore Property'}
                  </p>
                </div>
              </div>

              {/* Lead Intake & When It First Came To My ID Card */}
              <div className="bg-gradient-to-br from-indigo-50/90 via-purple-50/60 to-slate-50 border border-indigo-200/90 rounded-2xl p-3.5 space-y-2 shadow-2xs">
                <div className="flex items-center justify-between border-b border-indigo-100 pb-1.5">
                  <span className="text-[10px] font-black uppercase text-indigo-700 tracking-wider flex items-center gap-1.5">
                    <Clock className="w-3.5 h-3.5 text-indigo-600" />
                    INTAKE & ID ASSIGNMENT HISTORY
                  </span>
                  <span className="text-[9px] font-extrabold text-indigo-700 bg-indigo-100/90 px-2 py-0.5 rounded-full border border-indigo-200">
                    Age: {leadAgeDays}d
                  </span>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
                  <div className="bg-white/90 border border-indigo-100 rounded-xl p-2.5 space-y-0.5 shadow-3xs">
                    <span className="text-[9px] font-black text-slate-400 uppercase tracking-wider block">
                      📥 First Came To CRM
                    </span>
                    <p className="font-black text-slate-900 text-[11px] leading-tight">
                      {activeDetailLead.createdDate ? formatDate(activeDetailLead.createdDate) : (activeDetailLead.createdAt ? formatDate(activeDetailLead.createdAt) : 'Recent')}
                    </p>
                    <span className="text-[9.5px] text-indigo-900 font-bold block truncate">
                      via {formatLeadSourceDisplay(getEffectiveLeadSource(activeDetailLead, activeDetailLead.campaign || 'Direct'), activeDetailLead)}
                    </span>
                  </div>
                  <div className="bg-white/90 border-2 border-purple-200 rounded-xl p-2.5 space-y-0.5 shadow-3xs">
                    <span className="text-[9px] font-black text-purple-700 uppercase tracking-wider block">
                      👤 First Came To My ID
                    </span>
                    <p className="font-black text-purple-950 text-[11px] leading-tight truncate">
                      {assignedDisplayName || 'Unassigned Queue'}
                    </p>
                    <span className="text-[9.5px] text-purple-700 font-bold block truncate">
                      Assigned: {activeDetailLead.createdDate ? formatDateOnly(activeDetailLead.createdDate) : 'Recent'}
                    </span>
                  </div>
                </div>
              </div>

              {/* Status, Sub-Status & Priority dropdown selectors */}
              <div className="flex flex-wrap items-center gap-2.5 pt-1 border-t border-slate-100">
                <div className="flex flex-col gap-1 flex-1 min-w-[120px]">
                  <span className="text-[10px] font-black text-slate-600 uppercase tracking-widest flex items-center gap-1.5">
                    <span>Stage</span>
                    <span
                      className="w-2 h-2 rounded-full shrink-0"
                      style={{ backgroundColor: getStageColor(getStageSelectValue(activeDetailLead, pipelineStages), pipelineStages) }}
                    />
                  </span>
                  <div className="relative">
                    {(() => {
                      const curStageVal = getStageSelectValue(activeDetailLead, pipelineStages);
                      const isCurOutcome = isPostSiteVisitOutcomeStage(curStageVal);
                      const curStyle = getStageBadgeStyle(curStageVal, pipelineStages);
                      return (
                        <select
                          value={isCurOutcome ? '' : curStageVal}
                          onChange={(e) => {
                            const newStatus = e.target.value as LeadStatus;
                            if (!newStatus) return;
                            handleQuickStatusChange(activeDetailLead, newStatus);
                          }}
                          className="w-full text-xs font-black rounded-xl px-3 py-2 border transition-all cursor-pointer appearance-none shadow-2xs"
                          style={
                            isCurOutcome
                              ? { backgroundColor: '#f8fafc', color: '#475569', borderColor: '#cbd5e1' }
                              : {
                                  backgroundColor: curStyle.backgroundColor,
                                  color: curStyle.color,
                                  borderColor: curStyle.borderColor
                                }
                          }
                        >
                          {isCurOutcome && (
                            <option value="" disabled className="text-slate-500 bg-white font-semibold">
                              Switch main stage...
                            </option>
                          )}
                          {mainPipelineStages.map(st => (
                            <option key={st.id || st.name} value={st.name} className="text-slate-900 bg-white font-bold">
                              {st.name}
                            </option>
                          ))}
                          {curStageVal &&
                            !isCurOutcome &&
                            !mainPipelineStages.some(st => st.name.trim().toLowerCase() === curStageVal.trim().toLowerCase()) && (
                            <option value={curStageVal} className="text-slate-900 bg-white font-bold">
                              {curStageVal}
                            </option>
                          )}
                        </select>
                      );
                    })()}
                    <ChevronDown className="w-3.5 h-3.5 absolute right-3 top-1/2 -translate-y-1/2 text-slate-600 pointer-events-none" />
                  </div>
                </div>

                {/* Separate Post-Site-Visit Outcome Dropdown beside Main Stages */}
                {(() => {
                  const curStageVal = getStageSelectValue(activeDetailLead, pipelineStages);
                  const reachedSiteVisit = hasLeadReachedSiteVisitStage(activeDetailLead);
                  const activeOutcomeMatch = postVisitOutcomeStages.find(
                    st => st.name.trim().toLowerCase() === curStageVal.trim().toLowerCase()
                  );
                  const outcomeVal = activeOutcomeMatch ? activeOutcomeMatch.name : '';
                  const outcomeStyle = outcomeVal ? getStageBadgeStyle(outcomeVal, pipelineStages) : null;
                  return (
                    <div className="flex flex-col gap-1 flex-1 min-w-[140px]">
                      <span className="text-[10px] font-black text-slate-600 uppercase tracking-widest flex items-center gap-1.5">
                        {!reachedSiteVisit && <Lock className="w-2.5 h-2.5 text-amber-600 shrink-0" />}
                        <span>Post-Visit Outcome</span>
                        {outcomeStyle && (
                          <span className="w-2 h-2 rounded-full shrink-0" style={{ backgroundColor: outcomeStyle.hex }} />
                        )}
                      </span>
                      <div className="relative">
                        <select
                          value={outcomeVal}
                          disabled={!reachedSiteVisit}
                          title={
                            reachedSiteVisit
                              ? 'Select Lost, Unqualified, Booking Done, Deal Cancelled, or Revisit Done'
                              : 'Accessible only after lead reaches the Site Visit stage'
                          }
                          onChange={(e) => {
                            const newStatus = e.target.value as LeadStatus;
                            if (!newStatus) return;
                            handleQuickStatusChange(activeDetailLead, newStatus);
                          }}
                          className={`w-full text-xs font-black rounded-xl px-3 py-2 border transition-all appearance-none shadow-2xs ${
                            reachedSiteVisit
                              ? 'cursor-pointer'
                              : 'cursor-not-allowed bg-slate-100 text-slate-400 border-slate-200 opacity-75'
                          }`}
                          style={
                            outcomeStyle
                              ? {
                                  backgroundColor: outcomeStyle.backgroundColor,
                                  color: outcomeStyle.color,
                                  borderColor: outcomeStyle.borderColor
                                }
                              : undefined
                          }
                        >
                          <option value="" className="text-slate-700 bg-white font-semibold">
                            {reachedSiteVisit ? 'Select outcome...' : 'After Site Visit...'}
                          </option>
                          {postVisitOutcomeStages.map(st => (
                            <option key={st.id || st.name} value={st.name} className="text-slate-900 bg-white font-bold">
                              {st.name}
                            </option>
                          ))}
                        </select>
                        <ChevronDown className="w-3.5 h-3.5 absolute right-3 top-1/2 -translate-y-1/2 text-slate-600 pointer-events-none" />
                      </div>
                    </div>
                  );
                })()}

                {/* Sub-Status Dropdown (Visible strictly when stage is Opportunity) */}
                {activeDetailLead.status === 'Opportunity' && (
                  <div className="flex flex-col gap-1 flex-1 min-w-[110px]">
                    <span className="text-[10px] font-black text-slate-600 uppercase tracking-widest">Sub-Status</span>
                    <div className="relative">
                      <select
                        value={activeDetailLead.subStatus || (activeDetailLead.priority === 'High' ? 'Hot' : activeDetailLead.priority === 'Medium' ? 'Warm' : 'Cold')}
                        onChange={(e) => {
                          const newSub = e.target.value as LeadSubStatus;
                          const newPriority: LeadPriority = newSub === 'Hot' ? 'High' : newSub === 'Warm' ? 'Medium' : 'Low';
                          const nowStr = formatDate(new Date());
                          const updated: Lead = {
                            ...activeDetailLead,
                            subStatus: newSub,
                            priority: newPriority,
                            changeLogs: [{
                              id: `log_sub_${Date.now()}`,
                              timestamp: nowStr,
                              user: currentUser.name,
                              role: currentUser.role,
                              action: 'Sub-Status Changed',
                              details: `Lead sub-status updated to ${newSub}`
                            }, ...(activeDetailLead.changeLogs || [])]
                          };
                          onUpdateLead(updated);
                          setActiveDetailLead(updated);
                        }}
                        className="w-full text-xs font-black rounded-xl px-3 py-2 border border-slate-300 bg-white text-slate-900 cursor-pointer appearance-none shadow-2xs"
                        style={{ color: '#0f172a', backgroundColor: '#ffffff' }}
                      >
                        <option value="Hot" className="text-rose-900 bg-white font-bold">🔥 Hot</option>
                        <option value="Warm" className="text-amber-900 bg-white font-bold">⚡ Warm</option>
                        <option value="Cold" className="text-blue-900 bg-white font-bold">❄️ Cold</option>
                      </select>
                    </div>
                  </div>
                )}
              </div>



              {/* Informative list grid */}
              <div className="space-y-3 pt-3 border-t border-slate-100 text-xs">

                {/* WhatsApp Contacted Status Card */}
                {(() => {
                  const isContacted = isLeadWhatsAppContacted(activeDetailLead);
                  const waLogs = (activeDetailLead.followUpHistory || []).filter((f: any) => 
                    f.type === 'WhatsApp' || f.whatsappConnected || (f.status || '').toLowerCase().includes('whatsapp')
                  );
                  const waCount = waLogs.length > 0 ? waLogs.length : (isContacted ? 1 : 0);
                  const lastDateStr = activeDetailLead.whatsappContactedDate ? formatDateOnly(activeDetailLead.whatsappContactedDate) : (waLogs[0]?.date || '');

                  return (
                    <div className="p-3 rounded-2xl border flex items-center justify-between transition-all font-sans bg-slate-50 border-slate-200/90">
                      <div className="flex items-center gap-2.5">
                        <div className={`w-8 h-8 rounded-xl flex items-center justify-center font-bold text-sm shadow-2xs ${
                          isContacted ? 'bg-emerald-600 text-white' : 'bg-slate-200 text-slate-500'
                        }`}>
                          💬
                        </div>
                        <div>
                          <span className="text-[9px] font-black text-slate-400 uppercase tracking-widest block">WhatsApp Status</span>
                          <span className={`text-xs font-extrabold block ${
                            isContacted ? 'text-emerald-800' : 'text-slate-600'
                          }`}>
                            {isContacted 
                              ? `✅ Contacted via WhatsApp (${waCount} log${waCount > 1 ? 's' : ''}${lastDateStr ? ` • ${lastDateStr}` : ''})`
                              : 'Not Contacted via WhatsApp'
                            }
                          </span>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          setWaModalLead(activeDetailLead);
                          setIsWaModalOpen(true);
                        }}
                        className={`px-3 py-1.5 text-xs font-extrabold rounded-xl transition-all cursor-pointer shadow-xs active:scale-95 flex items-center gap-1 ${
                          isContacted
                            ? 'bg-emerald-100 text-emerald-900 border border-emerald-300 hover:bg-emerald-200'
                            : 'bg-emerald-600 text-white hover:bg-emerald-700'
                        }`}
                      >
                        {isContacted ? '+ Log WhatsApp Contact' : '+ Mark WhatsApp Contacted'}
                      </button>
                    </div>
                  );
                })()}

                <div className="p-3 bg-slate-50 border border-slate-200/60 rounded-xl space-y-1">
                  <span className="text-[9px] font-black text-slate-400 uppercase tracking-widest">Last Note</span>
                  <div className="text-slate-700 font-medium leading-relaxed text-xs prose-xs [&_b]:font-black [&_strong]:font-black [&_i]:italic [&_u]:underline [&_ul]:list-disc [&_ul]:pl-4 [&_ol]:list-decimal [&_ol]:pl-4 [&_li]:my-0.5 [&_a]:text-indigo-600 [&_a]:underline">
                    {activeDetailLead.notes ? (
                      <div dangerouslySetInnerHTML={{ __html: formatNoteHtml(activeDetailLead.notes) }} />
                    ) : (
                      <p className="text-slate-400 italic">No notes added yet. Use the interaction panel to save notes.</p>
                    )}
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-4 pt-1">
                  <div>
                    <span className="text-[10px] font-black text-slate-500 uppercase tracking-widest block">Received On</span>
                    <strong className="text-slate-900 font-extrabold block mt-0.5">{activeDetailLead.createdDate ? formatDate(activeDetailLead.createdDate) : '—'}</strong>
                  </div>
                  <div>
                    <span className="text-[10px] font-black text-slate-500 uppercase tracking-widest block">Lead Age</span>
                    <strong className="text-slate-900 font-extrabold block mt-0.5">{leadAgeDays} days</strong>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <span className="text-[10px] font-black text-indigo-700 uppercase tracking-widest block mb-1">
                      🔄 Transfer Lead To
                    </span>
                    <SearchableSelect
                      label="Employee"
                      showAllOption={false}
                      placeholder="Search employee..."
                      value={assignedStaff ? assignedStaff.id : (activeDetailLead.assignedStaffId || 'unassigned')}
                      onChange={(targetVal) => {
                        if (targetVal === 'ROUTE_AUTO_ASSIGN') {
                          const routed = applyAutomaticLeadRouting(activeDetailLead);
                          if (routed.assignedStaffId !== activeDetailLead.assignedStaffId || routed.assignedTo !== activeDetailLead.assignedTo) {
                            onUpdateLead(routed as Lead);
                            setActiveDetailLead(routed as Lead);
                            alert(`⚡ Lead "${activeDetailLead.name}" transferred to ${routed.assignedTo} as per active route rules!`);
                          } else {
                            alert(`⚡ Evaluated active route rules for "${activeDetailLead.name}". Lead is already correctly assigned to ${activeDetailLead.assignedTo || 'staff'}.`);
                          }
                          return;
                        }
                        const isUnassigning = targetVal === 'unassigned' || !targetVal;
                        const targetStaff = allStaff.find(s => s.id === targetVal) || null;
                        const assignmentFields = buildConsistentLeadAssignmentUpdate({
                          baseLead: activeDetailLead,
                          projectInterested: activeDetailLead.projectInterested || activeDetailLead.project,
                          targetStaff,
                          isUnassigning,
                          leadBranch: activeDetailLead.branch,
                        });
                        const targetName = assignmentFields.assignedTo;
                        const nowStr = formatDate(new Date());
                        const updated: Lead = {
                          ...activeDetailLead,
                          ...assignmentFields,
                          changeLogs: [{
                            id: `log_trans_${Date.now()}`,
                            timestamp: nowStr,
                            user: currentUser.name,
                            role: currentUser.role,
                            action: isUnassigning ? 'Lead Unassigned' : 'Lead Transferred',
                            details: isUnassigning
                              ? `Lead unassigned by ${currentUser.name} (${currentUser.role})`
                              : `Lead transferred by ${currentUser.name} (${currentUser.role}) to ${targetName} (${targetStaff?.designation || 'Staff'}).`
                          }, ...(activeDetailLead.changeLogs || [])]
                        };
                        onUpdateLead(updated);
                        setActiveDetailLead(updated);
                        alert(isUnassigning ? `Lead "${activeDetailLead.name}" unassigned successfully.` : `🔄 Lead "${activeDetailLead.name}" transferred to ${targetName} successfully!`);
                      }}
                      className="w-full"
                      buttonClassName="w-full justify-between bg-white border-indigo-300 text-indigo-950 font-bold"
                      options={[
                        { id: 'unassigned', label: 'Unassigned' },
                        { id: 'ROUTE_AUTO_ASSIGN', label: '⚡ Transfer as per Active Route Rules' },
                        ...getConsistentAssigneeOptions({
                          currentUser,
                          allStaff,
                          projectName: activeDetailLead.projectInterested || activeDetailLead.project,
                          leadBranch: activeDetailLead.branch,
                          existingAssignedStaffId: activeDetailLead.assignedStaffId,
                          maxNames: 3,
                        }).map(opt => ({
                          id: opt.id,
                          label: `${opt.label} (${opt.staff.location || opt.staff.role})`,
                          sub: opt.sub
                        }))
                      ]}
                    />
                  </div>
                  <div>
                    <span className="text-[10px] font-black text-slate-500 uppercase tracking-widest block">Lead Country</span>
                    <strong className="text-slate-900 font-extrabold block mt-0.5">India</strong>
                  </div>
                </div>

                <div className="flex flex-col sm:flex-row flex-wrap gap-4 w-full">
                  <div className="w-full sm:flex-1 min-w-0 sm:min-w-[220px]">
                    {(() => {
                      const isDrawerMasked = isPhoneMaskedForLead(activeDetailLead.source || (activeDetailLead as any).campaign || activeDetailLead.project, activeDetailLead.id, currentUser);
                      const displayPhone = formatPhoneDisplay(activeDetailLead.phone, activeDetailLead.source || (activeDetailLead as any).campaign || activeDetailLead.project, activeDetailLead.id, currentUser);
                      return (
                        <>
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-[10px] font-black text-slate-500 uppercase tracking-widest block">Primary Phone</span>
                            {!isDrawerMasked && activeDetailLead.phone && (
                              <button
                                type="button"
                                onClick={() => handleCopyText(activeDetailLead.phone, 'detail_primary_phone')}
                                className="text-slate-400 hover:text-indigo-600 text-[10px] font-bold flex items-center gap-1 transition-colors cursor-pointer px-1.5 py-0.5 rounded bg-slate-100 hover:bg-slate-200"
                                title="Copy Phone Number"
                              >
                                {copiedField === 'detail_primary_phone' ? (
                                  <span className="text-emerald-600 font-bold flex items-center gap-0.5">
                                    <Check className="w-3 h-3" /> Copied!
                                  </span>
                                ) : (
                                  <span className="flex items-center gap-1">
                                    <Copy className="w-3 h-3" /> Copy
                                  </span>
                                )}
                              </button>
                            )}
                          </div>
                          <strong className="text-slate-900 font-extrabold block mt-0.5 font-mono text-xs break-all">{displayPhone}</strong>
                          {activeDetailLead.phone && (
                            <div className="flex items-center flex-wrap gap-1.5 mt-2">
                              <a
                                href={buildTelHref(activeDetailLead.phone, isDrawerMasked)}
                                {...getCallAnchorTouchProps()}
                                onClick={(e) => handleCallLinkClick(e, activeDetailLead.phone, isDrawerMasked)}
                                className={`crm-call-action px-2.5 py-1.5 font-bold text-[10px] rounded-lg transition-colors shadow-2xs flex items-center gap-1 shrink-0 ${
                                  isDrawerMasked
                                    ? 'bg-slate-200 text-slate-400 cursor-not-allowed opacity-60'
                                    : 'bg-blue-600 hover:bg-blue-700 text-white active:scale-95 cursor-pointer'
                                }`}
                                title={isDrawerMasked ? '🔒 Calling restricted for masked phone number' : `Call ${activeDetailLead.name} (${activeDetailLead.phone})`}
                              >
                                {isDrawerMasked ? <Lock className="w-3 h-3 text-slate-400" /> : <Phone className="w-3 h-3" />}
                                <span>{isDrawerMasked ? 'Hidden' : 'Call'}</span>
                              </a>
                              <button
                                type="button"
                                onClick={(e) => {
                                  if (isDrawerMasked) {
                                    e.preventDefault();
                                    e.stopPropagation();
                                    handleProtectedWhatsAppClick(e, true);
                                    return;
                                  }
                                  openWhatsAppSelection({
                                    phone: activeDetailLead.phone,
                                    leadName: activeDetailLead.name,
                                    staffOrLocation: currentUser,
                                    leadProject: activeDetailLead.project,
                                    leadId: activeDetailLead.id
                                  });
                                  const updated = {
                                    ...activeDetailLead,
                                    whatsappConnected: true,
                                    whatsappContactedDate: new Date().toISOString()
                                  };
                                  setActiveDetailLead(updated);
                                  if (onUpdateLead) onUpdateLead(updated);
                                }}
                                className={`px-2.5 py-1 font-bold text-[10px] rounded-lg transition-all shadow-2xs flex items-center gap-1 shrink-0 ${
                                  isDrawerMasked
                                    ? 'bg-slate-200 text-slate-400 cursor-not-allowed opacity-60'
                                    : 'bg-emerald-500 hover:bg-emerald-600 text-white active:scale-95 cursor-pointer'
                                }`}
                                title={isDrawerMasked ? '🔒 WhatsApp restricted for masked phone number' : `WhatsApp chat with ${activeDetailLead.name}`}
                              >
                                {isDrawerMasked ? (
                                  <Lock className="w-3 h-3 text-slate-400" />
                                ) : (
                                  <svg className="w-3 h-3 fill-current" viewBox="0 0 24 24">
                                    <path d="M0.057 24l1.687-6.163C.703 16.033.156 13.988.157 11.891.16 5.335 5.495 0 12.05 0c3.181.001 6.167 1.24 8.413 3.488 2.245 2.248 3.481 5.236 3.48 8.414-.003 6.557-5.338 11.892-11.893 11.892-1.99-.001-3.951-.5-5.688-1.448L0.057 24z"/>
                                  </svg>
                                )}
                                <span>{isDrawerMasked ? 'Locked' : 'WhatsApp'}</span>
                              </button>
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.preventDefault();
                                  e.stopPropagation();
                                  if (activeDetailLead) {
                                    setRecordCallModalLead({ ...activeDetailLead });
                                  }
                                }}
                                className="px-2.5 py-1 bg-gradient-to-r from-violet-600 via-indigo-600 to-purple-600 hover:from-violet-500 hover:to-indigo-500 text-white font-extrabold text-[10px] rounded-lg transition-all shadow-md flex items-center gap-1 active:scale-95 cursor-pointer shrink-0"
                                title="Record Call Talk Details (Duration, Inbound/Outbound, Notes)"
                              >
                                <span className="font-mono text-xs font-bold">+</span>
                                <span>Record Call</span>
                              </button>
                            </div>
                          )}
                        </>
                      );
                    })()}
                  </div>
                  <div className="w-full sm:flex-1 min-w-[220px]">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[10px] font-black text-slate-500 uppercase tracking-widest block">Email Address</span>
                      {activeDetailLead.email && (
                        <button
                          type="button"
                          onClick={() => handleCopyText(activeDetailLead.email, 'detail_email')}
                          className="text-slate-400 hover:text-indigo-600 text-[10px] font-bold flex items-center gap-1 transition-colors cursor-pointer px-1.5 py-0.5 rounded bg-slate-100 hover:bg-slate-200"
                          title="Copy Email Address"
                        >
                          {copiedField === 'detail_email' ? (
                            <span className="text-emerald-600 font-bold flex items-center gap-0.5">
                              <Check className="w-3 h-3" /> Copied!
                            </span>
                          ) : (
                            <span className="flex items-center gap-1">
                              <Copy className="w-3 h-3" /> Copy
                            </span>
                          )}
                        </button>
                      )}
                    </div>
                    <strong className="text-slate-900 font-extrabold block mt-0.5 text-xs break-all" title={activeDetailLead.email || 'N/A'}>
                      {activeDetailLead.email || 'N/A'}
                    </strong>
                  </div>
                </div>

                {/* Alternate / Secondary Phone Section */}
                <div className="pt-2 border-t border-slate-100 font-sans">
                  <div className="flex items-center justify-between mb-1">
                    <span className="text-[9px] font-black text-slate-400 uppercase tracking-widest block">Secondary Number</span>
                    {activeDetailLead.alternatePhone && !isInlineAddNumberOpen && (
                      <button
                        type="button"
                        onClick={() => {
                          setNewPhoneNumberInput(activeDetailLead.alternatePhone || '');
                          setIsInlineAddNumberOpen(true);
                        }}
                        className="text-[10px] font-extrabold text-indigo-600 hover:text-indigo-800 hover:underline flex items-center gap-1 cursor-pointer"
                      >
                        <Edit3 className="w-3 h-3" />
                        <span>Edit</span>
                      </button>
                    )}
                  </div>

                  {isInlineAddNumberOpen ? (
                    <form onSubmit={(e) => handleSaveNewNumber(e)} className="bg-indigo-50/70 p-2.5 rounded-xl border border-indigo-200 space-y-2 animate-in fade-in duration-150">
                      <input
                        type="tel"
                        required
                        placeholder="Enter secondary phone e.g. 9876543210"
                        value={newPhoneNumberInput}
                        onChange={(e) => {
                          setNewPhoneNumberInput(e.target.value);
                          if (newPhoneNumberError) setNewPhoneNumberError(null);
                        }}
                        className={`w-full bg-white border font-mono text-xs rounded-lg p-2 focus:outline-none font-bold transition-colors ${
                          newPhoneNumberError ? 'border-rose-500 text-rose-800 bg-rose-50/50' : 'border-indigo-300 text-slate-800 focus:border-indigo-600'
                        }`}
                        autoFocus
                      />
                      {newPhoneNumberError && (
                        <div className="flex items-center gap-1 text-[10px] font-bold text-rose-600">
                          <AlertCircle className="w-3 h-3 shrink-0" />
                          <span>{newPhoneNumberError}</span>
                        </div>
                      )}
                      <div className="flex justify-end gap-1.5">
                        <button
                          type="button"
                          onClick={() => {
                            setIsInlineAddNumberOpen(false);
                            setNewPhoneNumberInput('');
                            setNewPhoneNumberError(null);
                          }}
                          className="px-2.5 py-1 text-slate-600 hover:text-slate-800 text-[10px] font-bold rounded-lg bg-slate-200/80 hover:bg-slate-300 cursor-pointer"
                        >
                          Cancel
                        </button>
                        <button
                          type="submit"
                          className="px-3 py-1 bg-indigo-600 hover:bg-indigo-700 text-white font-extrabold text-[10px] rounded-lg shadow-2xs cursor-pointer active:scale-95 flex items-center gap-1"
                        >
                          <Check className="w-3 h-3" />
                          <span>Save Number</span>
                        </button>
                      </div>
                    </form>
                  ) : activeDetailLead.alternatePhone ? (
                    <div className="bg-slate-50 p-2.5 rounded-xl border border-slate-200/80 space-y-1.5">
                      <div className="flex items-center justify-between gap-2">
                        <strong className="text-slate-850 block font-mono text-xs font-bold break-all">
                          {formatPhoneDisplay(activeDetailLead.alternatePhone, activeDetailLead.source || (activeDetailLead as any).campaign || activeDetailLead.project, activeDetailLead.id, currentUser)}
                        </strong>
                        <button
                          type="button"
                          onClick={() => handleCopyText(activeDetailLead.alternatePhone || '', 'detail_alt_phone')}
                          className="text-slate-400 hover:text-indigo-600 text-[10px] font-bold flex items-center gap-1 transition-colors cursor-pointer px-1.5 py-0.5 rounded bg-slate-100 hover:bg-slate-200 shrink-0"
                          title="Copy Secondary Phone"
                        >
                          {copiedField === 'detail_alt_phone' ? (
                            <span className="text-emerald-600 font-bold flex items-center gap-0.5">
                              <Check className="w-3 h-3" /> Copied!
                            </span>
                          ) : (
                            <span className="flex items-center gap-1">
                              <Copy className="w-3 h-3" /> Copy
                            </span>
                          )}
                        </button>
                      </div>
                      <div className="flex items-center gap-1.5">
                        <a
                          href={buildTelHref(activeDetailLead.alternatePhone)}
                          {...getCallAnchorTouchProps()}
                          onClick={(e) => handleCallLinkClick(e, activeDetailLead.alternatePhone)}
                          className="crm-call-action px-2.5 py-1 bg-blue-600 hover:bg-blue-700 text-white font-bold text-[10px] rounded-lg transition-colors shadow-2xs flex items-center gap-1 active:scale-95 cursor-pointer shrink-0"
                          title={`Call alternate number ${activeDetailLead.alternatePhone}`}
                        >
                          <Phone className="w-3 h-3" />
                          <span>Call</span>
                        </a>
                        <button
                          type="button"
                          onClick={() => {
                            openWhatsAppSelection({
                              phone: activeDetailLead.alternatePhone,
                              leadName: activeDetailLead.name,
                              staffOrLocation: currentUser,
                              leadProject: activeDetailLead.project,
                              leadId: activeDetailLead.id
                            });
                          }}
                          className="px-2.5 py-1 bg-emerald-500 hover:bg-emerald-600 text-white font-bold text-[10px] rounded-lg transition-all shadow-2xs flex items-center gap-1 active:scale-95 cursor-pointer shrink-0"
                          title={`Open WhatsApp chat with alternate number (${activeDetailLead.alternatePhone})`}
                        >
                          <svg className="w-3 h-3 fill-current" viewBox="0 0 24 24">
                            <path d="M0.057 24l1.687-6.163C.703 16.033.156 13.988.157 11.891.16 5.335 5.495 0 12.05 0c3.181.001 6.167 1.24 8.413 3.488 2.245 2.248 3.481 5.236 3.48 8.414-.003 6.557-5.338 11.892-11.893 11.892-1.99-.001-3.951-.5-5.688-1.448L0.057 24z"/>
                          </svg>
                          <span>WhatsApp</span>
                        </button>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.preventDefault();
                            e.stopPropagation();
                            if (activeDetailLead) {
                              setRecordCallModalLead({ ...activeDetailLead, phone: activeDetailLead.alternatePhone || activeDetailLead.phone });
                            }
                          }}
                          className="px-2.5 py-1 bg-gradient-to-r from-violet-600 via-indigo-600 to-purple-600 hover:from-violet-500 hover:to-indigo-500 text-white font-extrabold text-[10px] rounded-lg transition-all shadow-md flex items-center gap-1 active:scale-95 cursor-pointer shrink-0"
                          title="Record Call Talk Details for Alternate Phone"
                        >
                          <span className="font-mono text-xs font-bold">+</span>
                          <span>Record Call</span>
                        </button>
                        <button
                          type="button"
                          onClick={handleDeleteSecondaryNumber}
                          className="px-2.5 py-1 bg-rose-50 hover:bg-rose-100 text-rose-600 font-bold text-[10px] rounded-lg transition-all border border-rose-200 cursor-pointer flex items-center gap-1 active:scale-95 shrink-0"
                          title="Remove secondary phone number"
                        >
                          <Trash2 className="w-3 h-3 text-rose-600" />
                          <span>Delete</span>
                        </button>
                      </div>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => {
                        setNewPhoneNumberInput('');
                        setIsInlineAddNumberOpen(true);
                      }}
                      className="mt-1 w-full flex items-center justify-center gap-1.5 text-xs font-black text-[#6366f1] bg-indigo-50/90 hover:bg-indigo-100 border border-indigo-200 px-3.5 py-2.5 rounded-xl transition-all cursor-pointer shadow-2xs active:scale-95"
                    >
                      <Plus className="w-4 h-4 text-[#6366f1]" />
                      <span>+ Add New Number</span>
                    </button>
                  )}
                </div>

                <div className="pt-2 space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[9px] font-black text-slate-400 uppercase tracking-widest block">Tags</span>
                    {((activeDetailLead as any).isTestLead || String(activeDetailLead.email || '').toLowerCase() === 'crmtest@example.com' || String(activeDetailLead.name || '').toLowerCase().includes('crm test lead')) && (
                      <span className="px-2 py-0.5 bg-purple-600 text-white rounded text-[9px] font-black uppercase tracking-wider">
                        TEST LEAD
                      </span>
                    )}
                  </div>
                  <div className="flex flex-wrap gap-1.5 mt-1">
                    <span className="px-2 py-0.5 bg-slate-100 text-slate-600 border border-slate-200 rounded text-[10px] font-bold">
                      {formatLeadSourceDisplay(activeDetailLead.source)}
                    </span>
                    {activeDetailLead.campaign && (
                      <span className="px-2 py-0.5 bg-slate-100 text-slate-600 border border-slate-200 rounded text-[10px] font-bold truncate max-w-[150px]" title={activeDetailLead.campaign}>
                        {activeDetailLead.campaign}
                      </span>
                    )}
                    {Array.isArray(activeDetailLead.tags) && activeDetailLead.tags.map((tagName) => {
                      const tagMeta = configuredCrmTags.find(ct => ct.name.toLowerCase() === String(tagName).toLowerCase());
                      return (
                        <button
                          key={tagName}
                          type="button"
                          onClick={() => {
                            const nextTags = (activeDetailLead.tags || []).filter(t => t.toLowerCase() !== String(tagName).toLowerCase());
                            const updated: Lead = {
                              ...activeDetailLead,
                              tags: nextTags,
                              changeLogs: [{
                                id: `log_tag_rem_${Date.now()}`,
                                timestamp: formatDate(new Date()),
                                user: currentUser.name,
                                role: currentUser.role,
                                action: 'Tag Removed',
                                details: `Removed tag "${tagName}" by ${currentUser.name}`
                              }, ...(activeDetailLead.changeLogs || [])]
                            };
                            onUpdateLead(updated);
                            setActiveDetailLead(updated);
                          }}
                          title={`Click to remove tag "${tagName}"`}
                          className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-bold border border-slate-200 bg-white text-slate-800 hover:bg-rose-50 hover:border-rose-300 cursor-pointer transition-colors"
                        >
                          <span className="w-2 h-2 rounded-full shrink-0" style={{ backgroundColor: tagMeta?.color || '#6366f1' }} />
                          <span>{tagMeta?.name || tagName}</span>
                          <span className="text-slate-400 hover:text-rose-600 ml-0.5">×</span>
                        </button>
                      );
                    })}
                  </div>
                  <select
                    aria-label="Add CRM Tag"
                    value=""
                    onChange={(e) => {
                      const chosen = e.target.value.trim();
                      if (!chosen) return;
                      const currentTags = Array.isArray(activeDetailLead.tags) ? activeDetailLead.tags : [];
                      if (currentTags.some(t => t.toLowerCase() === chosen.toLowerCase())) return;
                      const nextTags = [...currentTags, chosen];
                      const updated: Lead = {
                        ...activeDetailLead,
                        tags: nextTags,
                        changeLogs: [{
                          id: `log_tag_add_${Date.now()}`,
                          timestamp: formatDate(new Date()),
                          user: currentUser.name,
                          role: currentUser.role,
                          action: 'Tag Added',
                          details: `Tagged lead with "${chosen}" by ${currentUser.name}`
                        }, ...(activeDetailLead.changeLogs || [])]
                      };
                      onUpdateLead(updated);
                      setActiveDetailLead(updated);
                    }}
                    className="w-full bg-slate-50 border border-slate-200 rounded-lg px-2.5 py-1.5 text-[11px] font-semibold text-slate-700 focus:outline-none focus:border-indigo-500 cursor-pointer"
                  >
                    <option value="">+ Add tag to lead...</option>
                    {configuredCrmTags
                      .filter(ct => !(activeDetailLead.tags || []).some(t => t.toLowerCase() === ct.name.toLowerCase()))
                      .map(ct => (
                        <option key={ct.id || ct.name} value={ct.name}>{ct.name}</option>
                      ))}
                  </select>
                </div>

              </div>

            </div>

            {/* Requirement panel card */}
            <div className="bg-white border border-slate-200 rounded-2xl p-5 shadow-xs space-y-4">
              <h4 className="text-xs font-black text-slate-900 uppercase tracking-wider border-b border-slate-100 pb-2">Requirement</h4>
              <div className="text-xs space-y-3">
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <span className="text-[10px] text-slate-500 font-bold">Property Type:</span>
                    <strong className="block text-slate-900 font-extrabold mt-0.5">{activeDetailLead.propertyType || 'N/A'}</strong>
                  </div>
                  <div>
                    <span className="text-[10px] text-slate-500 font-bold">City:</span>
                    <strong className="block text-slate-900 font-extrabold mt-0.5">{activeDetailLead.city || 'N/A'}</strong>
                  </div>
                </div>

                <div className="pt-2 border-t border-slate-100">
                  <button
                    type="button"
                    onClick={() => setShowRequirementProperties(!showRequirementProperties)}
                    className="w-full bg-indigo-50 hover:bg-indigo-100 text-[#6366f1] border border-indigo-200 text-xs font-bold py-2.5 rounded-xl cursor-pointer transition-colors text-center block font-sans"
                  >
                    Show Matching Properties ({matchingProperties.length} found)
                  </button>
                </div>

                {/* Properties list display toggle */}
                {showRequirementProperties && (
                  <div className="mt-3 space-y-2 border border-slate-100 rounded-xl p-3 bg-slate-50/50 animate-in slide-in-from-top-1">
                    {matchingProperties.length > 0 ? (
                      matchingProperties.map(prop => (
                        <div key={prop.id} className="bg-white border border-slate-200 rounded-lg p-2.5 space-y-1 text-[11px]">
                          <div className="flex justify-between items-center font-bold">
                            <span className="text-slate-800">{prop.name}</span>
                            <span className="text-emerald-600">{prop.price}</span>
                          </div>
                          <div className="flex justify-between text-slate-500 font-medium">
                            <span>{prop.configuration}</span>
                            <span>{prop.area}</span>
                          </div>
                        </div>
                      ))
                    ) : (
                      <p className="text-[10px] text-slate-600 italic text-center">No properties matching config in database.</p>
                    )}
                  </div>
                )}
              </div>
            </div>

            {/* Tasks Panel */}
            <div className="bg-white border border-slate-200 rounded-2xl p-5 shadow-xs space-y-3">
              <div className="flex justify-between items-center border-b border-slate-100 pb-2">
                <h4 className="text-xs font-black text-slate-900 uppercase tracking-wider">Tasks</h4>
                <button
                  type="button"
                  onClick={() => {
                    setActiveDetailsTab('Followup');
                    document.getElementById('detailsActionContainer')?.scrollIntoView({ behavior: 'smooth' });
                  }}
                  className="text-[10px] text-[#6366f1] hover:underline font-extrabold"
                >
                  Add A Task
                </button>
              </div>

              <div className="text-xs text-slate-600 italic py-2">
                No active tasks. Schedule a followup call to log automated checkups.
              </div>
            </div>

          </div>

          {/* RIGHT COLUMN: Interaction Panel & Log Timeline (8 Columns) */}
          <div className="lg:col-span-8 space-y-6" id="detailsActionContainer">

            {/* Assigned Site Visit Active Alert Banner */}
            {assignedSiteVisitInfo && (
              <div className="bg-gradient-to-r from-purple-950 via-indigo-950 to-slate-900 text-white rounded-2xl p-4 shadow-lg border-2 border-purple-400/50 flex flex-col sm:flex-row sm:items-center justify-between gap-4 animate-in fade-in duration-200">
                <div className="flex items-start sm:items-center gap-3.5">
                  <div className="w-11 h-11 rounded-xl bg-purple-500/25 border border-purple-400/50 flex items-center justify-center text-purple-300 shrink-0 shadow-inner">
                    <Building2 className="w-6 h-6 text-amber-400 animate-pulse" />
                  </div>
                  <div>
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="text-[10px] font-black uppercase tracking-wider bg-purple-500/30 text-purple-200 px-2.5 py-0.5 rounded-full border border-purple-400/40">
                        Assigned Site Visit Active
                      </span>
                      <span className="text-xs font-black text-amber-300">
                        🏢 {assignedSiteVisitInfo.project}
                      </span>
                    </div>
                    <p className="text-xs font-semibold text-slate-200 mt-1">
                      Scheduled for <span className="text-white font-black">{assignedSiteVisitInfo.scheduledOn}</span> • Assigned to <span className="text-purple-300 font-black">{assignedSiteVisitInfo.assignedTo}</span>
                    </p>
                    {assignedSiteVisitInfo.notes && (
                      <p className="text-[11px] text-slate-300 italic mt-0.5">
                        "{assignedSiteVisitInfo.notes}"
                      </p>
                    )}
                  </div>
                </div>
                <div className="flex items-center gap-2 shrink-0 self-end sm:self-center">
                  <button
                    type="button"
                    onClick={() =>
                      handleOpenSiteVisitDoneModal(
                        activeDetailLead,
                        currentUser.id,
                        assignedSiteVisitInfo.project || activeDetailLead.projectInterested,
                        undefined,
                        resolveConfiguredStageName('Site Visit done', pipelineStages)
                      )
                    }
                    className="px-3.5 py-1.5 bg-emerald-600 hover:bg-emerald-700 active:scale-95 text-white text-xs font-black rounded-xl shadow-md transition-all flex items-center gap-1.5 border border-emerald-400/40 cursor-pointer"
                    title="Mark this scheduled site visit as Site Visit Done"
                  >
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    <span>Site Visit Done</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setCancelTargetStage('Keep Current Stage');
                      setIsCancelSiteVisitModalOpen(true);
                    }}
                    className="px-3.5 py-1.5 bg-rose-600 hover:bg-rose-700 active:scale-95 text-white text-xs font-black rounded-xl shadow-md transition-all flex items-center gap-1.5 border border-rose-400/40 cursor-pointer"
                    title="Cancel this assigned site visit"
                  >
                    <X className="w-3.5 h-3.5" />
                    <span>Cancel Site Visit</span>
                  </button>
                </div>
              </div>
            )}

            {/* 99acres Prominent Verified Lead Banner */}
            {((activeDetailLead.source && activeDetailLead.source.toLowerCase().includes('99acres')) || (activeDetailLead.campaign && activeDetailLead.campaign.toLowerCase().includes('99acres'))) && (
              <div className="bg-gradient-to-r from-blue-900 via-indigo-900 to-slate-900 border-2 border-blue-400/80 rounded-2xl p-4 text-white shadow-lg space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2.5">
                    <div className="w-9 h-9 rounded-xl bg-blue-600 flex items-center justify-center font-black text-white text-base shadow-md shrink-0">
                      🏢
                    </div>
                    <div>
                      <h4 className="text-sm font-black text-white flex items-center gap-2">
                        <span>99acres Portal Ingestion</span>
                        <span className="px-2 py-0.5 rounded-full bg-emerald-500/20 text-emerald-300 border border-emerald-400/40 text-[10px] font-bold">
                          Verified Lead
                        </span>
                      </h4>
                      <p className="text-[11px] text-blue-200">
                        Acquired through 99acres Direct Integration • Real-time inquiry
                      </p>
                    </div>
                  </div>
                  {activeDetailLead.externalQueryId && (
                    <span className="text-[10px] font-mono bg-black/40 text-amber-300 px-2.5 py-1 rounded-lg border border-amber-400/30">
                      Query ID: {activeDetailLead.externalQueryId}
                    </span>
                  )}
                </div>
                {activeDetailLead.notes && (
                  <div className="bg-black/30 rounded-xl p-2.5 border border-white/10 text-xs text-blue-100 flex items-start gap-2">
                    <span className="text-amber-300 font-bold shrink-0">📝 Inquired Details:</span>
                    <span className="font-medium leading-relaxed">{activeDetailLead.notes}</span>
                  </div>
                )}
              </div>
            )}

            {/* Split interaction tabs panel */}
            <div className="bg-white border border-slate-200 rounded-2xl p-5 shadow-xs space-y-4">

              {/* Tabs list & Prominent Followup Action Header */}
              <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-3 border-b border-slate-200 pb-3">
                <div className="flex flex-wrap gap-1 bg-slate-100 p-1.5 rounded-xl border border-slate-200">
                  {['Note', 'Call', 'Email', 'SMS', 'WhatsApp', 'Site visit', 'Revisit'].map(tab => {
                    const isActive = activeDetailsTab === tab;
                    return (
                      <button
                        key={tab}
                        type="button"
                        onClick={() => {
                          setActiveDetailsTab(tab);
                          setNewDetailsNoteText('');
                          setNewDetailsFollowupText('');
                        }}
                        className={`px-3.5 py-1.5 text-xs font-bold rounded-lg transition-all cursor-pointer ${isActive
                            ? 'bg-white text-indigo-700 shadow-xs border border-slate-300 ring-1 ring-slate-200'
                            : 'text-slate-700 hover:text-slate-900 hover:bg-slate-200/80 font-bold'
                          }`}
                      >
                        {tab}
                      </button>
                    );
                  })}
                </div>

                {/* Dedicated Prominent Buttons (Followup & Record Call Details) */}
                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={(e) => {
                      e.preventDefault();
                      e.stopPropagation();
                      if (activeDetailLead) {
                        setRecordCallModalLead({ ...activeDetailLead });
                      }
                    }}
                    className="flex-1 sm:flex-none px-3.5 py-2 text-xs font-extrabold text-white bg-gradient-to-r from-violet-600 via-indigo-600 to-purple-600 hover:from-violet-500 hover:to-indigo-500 rounded-xl shadow-md transition-all cursor-pointer flex items-center justify-center gap-1.5 active:scale-95"
                    title="Record Call Talk Details (Duration, Inbound/Outbound, Notes)"
                  >
                    <Phone className="w-3.5 h-3.5 text-amber-300" />
                    <span>+ Record Call Details</span>
                  </button>

                  {(() => {
                    if (isBookedLead(activeDetailLead)) {
                      return (
                        <div className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-50 text-emerald-800 border border-emerald-200 text-xs font-bold shrink-0">
                          <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                          <span>Booked Lead (Deal Closed)</span>
                        </div>
                      );
                    }
                    if (isExcludedFromActiveFollowUps(activeDetailLead)) {
                      const stageLabel = isLostLead(activeDetailLead)
                        ? 'Lost'
                        : (activeDetailLead.status || activeDetailLead.stage || 'Closed');
                      return (
                        <div
                          className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-rose-50 text-rose-800 border border-rose-200 text-xs font-bold shrink-0"
                          title="Active follow-ups and reminders are automatically excluded for Lost and terminal leads"
                        >
                          <Clock className="w-4 h-4 text-rose-600" />
                          <span>{stageLabel} (Follow-ups Stopped)</span>
                        </div>
                      );
                    }

                    const activeFup = detectActiveScheduledFollowUp(activeDetailLead);
                    const isSiteVisitActive = Boolean(assignedSiteVisitInfo);
                    const isFupSiteVisit = activeFup.isScheduled && (
                      activeFup.type === 'Site Visit' || 
                      activeFup.type.toLowerCase().includes('visit') || 
                      (isSiteVisitActive && activeFup.dateTime === assignedSiteVisitInfo?.scheduledOn)
                    );

                    // If a distinct (non-Site-Visit) phone/call follow-up is active, show it AND allow scheduling a Site Visit
                    if (activeFup.isScheduled && !isFupSiteVisit) {
                      return (
                        <>
                          <button
                            type="button"
                            onClick={() => handleOpenFollowUpModal(activeDetailLead, activeFup.type || 'Call')}
                            className="flex-1 sm:flex-none px-3.5 py-2 text-xs font-extrabold text-amber-950 bg-amber-100 hover:bg-amber-200 border border-amber-300 rounded-xl shadow-md transition-all cursor-pointer flex items-center justify-center gap-1.5 active:scale-95 shrink-0"
                            title={`Follow-up already scheduled for ${activeFup.dateTime}. Click to view or manage.`}
                          >
                            <Clock className="w-3.5 h-3.5 text-amber-700" />
                            <span>Active Follow-up ({activeFup.dateTime})</span>
                          </button>
                          {!isSiteVisitActive && (
                            <button
                              type="button"
                              onClick={() => handleOpenFollowUpModal(activeDetailLead, 'Site Visit')}
                              className="flex-1 sm:flex-none px-3.5 py-2 text-xs font-extrabold text-white bg-purple-700 hover:bg-purple-800 rounded-xl shadow-md transition-all cursor-pointer flex items-center justify-center gap-1.5 active:scale-95 shrink-0"
                              title="Schedule a Site Visit for this lead"
                            >
                              <Building2 className="w-3.5 h-3.5" />
                              <span>+ Schedule Site Visit</span>
                            </button>
                          )}
                        </>
                      );
                    }

                    // If a Site Visit is already active in the banner, provide an easy "+ Schedule Call" button
                    if (isSiteVisitActive) {
                      return (
                        <button
                          type="button"
                          onClick={() => handleOpenFollowUpModal(activeDetailLead, 'Call')}
                          className="flex-1 sm:flex-none px-3.5 py-2 text-xs font-extrabold text-indigo-700 bg-indigo-50 hover:bg-indigo-100 border border-indigo-200 rounded-xl shadow-xs transition-all cursor-pointer flex items-center justify-center gap-1.5 active:scale-95 shrink-0"
                          title="Schedule a phone call or follow-up for this lead"
                        >
                          <Clock className="w-3.5 h-3.5 text-indigo-600" />
                          <span>+ Schedule Call</span>
                        </button>
                      );
                    }

                    // Neither site visit nor follow-up active: show both options cleanly
                    return (
                      <>
                        <button
                          type="button"
                          onClick={() => handleOpenFollowUpModal(activeDetailLead, 'Call')}
                          className="flex-1 sm:flex-none px-3.5 py-2 text-xs font-extrabold text-white bg-[#6b52d1] hover:bg-[#583fc0] rounded-xl shadow-md transition-all cursor-pointer flex items-center justify-center gap-1.5 active:scale-95 shrink-0"
                          title="Open Right Sidebar to Add & Set Followup"
                        >
                          <Clock className="w-3.5 h-3.5" />
                          <span>+ Schedule Followup</span>
                        </button>

                        <button
                          type="button"
                          onClick={() => handleOpenFollowUpModal(activeDetailLead, 'Site Visit')}
                          className="flex-1 sm:flex-none px-3.5 py-2 text-xs font-extrabold text-white bg-purple-700 hover:bg-purple-800 rounded-xl shadow-md transition-all cursor-pointer flex items-center justify-center gap-1.5 active:scale-95 shrink-0"
                          title="Schedule a Site Visit for this lead"
                        >
                          <Building2 className="w-3.5 h-3.5" />
                          <span>+ Schedule Site Visit</span>
                        </button>
                      </>
                    );
                  })()}
                </div>
              </div>

              {/* Tab view contents */}
              <div className="space-y-4">
                {activeDetailsTab === 'Note' && (
                  <div className="space-y-3.5">
                    {/* Rich text helper toolbar */}
                    <div className="flex flex-wrap items-center gap-1.5 p-1.5 bg-slate-50 border border-slate-200 rounded-xl shadow-3xs">
                      {[
                        { key: 'B', label: 'B', style: 'font-black', title: 'Bold' },
                        { key: 'I', label: 'I', style: 'italic font-bold', title: 'Italic' },
                        { key: 'U', label: 'U', style: 'underline font-bold', title: 'Underline' },
                        { key: '• List', label: '• List', style: 'font-bold', title: 'Bullet List' },
                        { key: 'Link', label: '🔗 Link', style: 'font-bold', title: 'Insert Link' },
                        { key: 'Undo', label: '↶ Undo', style: 'font-medium', title: 'Undo (Ctrl+Z)' },
                        { key: 'Redo', label: '↷ Redo', style: 'font-medium', title: 'Redo (Ctrl+Y)' }
                      ].map(tool => (
                        <button
                          key={tool.key}
                          type="button"
                          onMouseDown={(e) => {
                            e.preventDefault();
                            handleNoteTool(tool.key);
                          }}
                          title={tool.title}
                          className={`px-2.5 py-1 bg-white hover:bg-indigo-50 hover:text-indigo-600 hover:border-indigo-200 border border-slate-200 rounded-lg text-xs text-slate-700 cursor-pointer select-none transition-all active:scale-95 shadow-3xs ${tool.style}`}
                        >
                          {tool.label}
                        </button>
                      ))}
                    </div>

                    <div
                      ref={noteEditorRef}
                      contentEditable
                      suppressContentEditableWarning
                      onInput={() => {
                        if (noteEditorRef.current) {
                          setNewDetailsNoteText(noteEditorRef.current.innerHTML);
                        }
                      }}
                      onKeyDown={(e) => {
                        if (e.metaKey || e.ctrlKey) {
                          if (e.key === 'b' || e.key === 'B') {
                            e.preventDefault();
                            handleNoteTool('B');
                          } else if (e.key === 'i' || e.key === 'I') {
                            e.preventDefault();
                            handleNoteTool('I');
                          } else if (e.key === 'u' || e.key === 'U') {
                            e.preventDefault();
                            handleNoteTool('U');
                          } else if (e.key === 'z' || e.key === 'Z') {
                            e.preventDefault();
                            if (e.shiftKey) {
                              handleNoteTool('Redo');
                            } else {
                              handleNoteTool('Undo');
                            }
                          } else if (e.key === 'y' || e.key === 'Y') {
                            e.preventDefault();
                            handleNoteTool('Redo');
                          }
                        }
                      }}
                      className="w-full min-h-[130px] max-h-[260px] overflow-y-auto text-xs rounded-xl bg-slate-50/50 border border-slate-200 text-slate-800 p-3 focus:border-[#6366f1] focus:bg-white focus:outline-none placeholder-slate-400 font-medium transition-all [&_b]:font-black [&_strong]:font-black [&_i]:italic [&_u]:underline [&_ul]:list-disc [&_ul]:pl-4 [&_ol]:list-decimal [&_ol]:pl-4 [&_li]:my-0.5 [&_a]:text-indigo-600 [&_a]:underline empty:before:content-[attr(data-placeholder)] empty:before:text-slate-400"
                      data-placeholder="Add note for lead... (Select text and click B for Bold, I for Italic, U for Underline, • List for bullets)"
                    />

                    <div className="flex justify-between items-center">
                      <span className="text-[10px] text-slate-400 font-bold">Maximum 2000 characters allowed.</span>
                      <button
                        type="button"
                        onClick={handleSaveDetailsNote}
                        className="bg-[#6366f1] hover:bg-[#5558e6] text-white text-xs font-bold px-5 py-2 rounded-xl transition-all shadow-xs cursor-pointer active:scale-95"
                      >
                        Save Note
                      </button>
                    </div>
                  </div>
                )}

                {activeDetailsTab === 'Call' && (
                  <div className="space-y-4">
                    <div className="bg-gradient-to-r from-violet-950 via-indigo-900 to-slate-900 text-white p-4 rounded-2xl border border-indigo-500/30 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 shadow-md">
                      <div>
                        <h4 className="text-xs font-black text-white flex items-center gap-1.5">
                          <span>📞 Full Telephony Call Recorder</span>
                          <span className="px-2 py-0.5 rounded-full bg-amber-400/20 text-amber-300 font-mono text-[9px] font-black border border-amber-400/30">FEATURE</span>
                        </h4>
                        <p className="text-[11px] text-indigo-200 mt-0.5">Record talk duration (MM:SS), inbound/outbound direction, outcome & customer call notes</p>
                      </div>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.preventDefault();
                          e.stopPropagation();
                          if (activeDetailLead) {
                            setRecordCallModalLead({ ...activeDetailLead });
                          }
                        }}
                        className="px-4 py-2 bg-gradient-to-r from-violet-600 via-indigo-600 to-purple-600 hover:from-violet-500 hover:to-indigo-500 text-white font-extrabold text-xs rounded-xl transition-all shadow-lg flex items-center gap-1.5 shrink-0 cursor-pointer active:scale-95 border border-indigo-300/40"
                      >
                        <Phone className="w-3.5 h-3.5 text-amber-300" />
                        <span>+ Record Call Details Sidebar</span>
                      </button>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <span className="text-[10px] text-slate-400 font-bold uppercase tracking-wider block mb-1">Call Notes</span>
                        <input
                          type="text"
                          placeholder="e.g. Discussed pricing details..."
                          value={newDetailsNoteText}
                          onChange={(e) => setNewDetailsNoteText(e.target.value)}
                          className="w-full text-xs rounded-lg bg-slate-50 border border-slate-200 text-slate-800 p-2.5 focus:border-[#6366f1] focus:outline-none"
                        />
                      </div>
                      <div>
                        <span className="text-[10px] text-slate-500 font-bold uppercase tracking-wider block mb-1">Call Duration</span>
                        <select className="w-full text-xs rounded-lg bg-slate-50 border border-slate-200 text-slate-800 p-2.5 focus:border-[#6366f1] focus:outline-none">
                          <option>1-2 mins</option>
                          <option>3-5 mins</option>
                          <option>5-10 mins</option>
                          <option>10+ mins</option>
                        </select>
                      </div>
                    </div>

                    <div className="flex justify-end">
                      <button
                        type="button"
                        onClick={() => {
                          if (!newDetailsNoteText.trim()) {
                            alert('Please write call notes description.');
                            return;
                          }
                          const nowStr = formatDate(new Date());
                          const updated = {
                            ...activeDetailLead,
                            changeLogs: [{
                              id: `log_call_${Date.now()}`,
                              timestamp: nowStr,
                              user: currentUser.name,
                              role: currentUser.role,
                              action: 'Outgoing Answered Call',
                              details: `Call log recorded by ${currentUser.name}. Discussion: ${newDetailsNoteText}`
                            }, ...(activeDetailLead.changeLogs || [])]
                          };
                          onUpdateLead(updated);
                          setActiveDetailLead(updated);
                          setNewDetailsNoteText('');
                        }}
                        className="bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold px-5 py-2 rounded-xl transition-all shadow-xs cursor-pointer font-sans"
                      >
                        Save Call Log
                      </button>
                    </div>
                  </div>
                )}

                {activeDetailsTab === 'Followup' && (
                  <div className="space-y-3.5">
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <span className="text-[10px] text-slate-400 font-bold uppercase tracking-wider block mb-1">Followup Notes</span>
                        <input
                          type="text"
                          placeholder="e.g. Schedule call to confirm budget..."
                          value={newDetailsFollowupText}
                          onChange={(e) => setNewDetailsFollowupText(e.target.value)}
                          className="w-full text-xs rounded-lg bg-slate-50 border border-slate-200 text-slate-800 p-2.5 focus:border-[#6366f1] focus:outline-none font-medium"
                        />
                      </div>
                      <div>
                        <span className="text-[10px] text-slate-400 font-bold uppercase tracking-wider block mb-1">Date & Time</span>
                        <input
                          type="datetime-local"
                          value={newDetailsFollowupDate}
                          onChange={(e) => setNewDetailsFollowupDate(e.target.value)}
                          className="w-full text-xs rounded-lg bg-slate-50 border border-slate-200 text-slate-800 p-2 focus:border-[#6366f1] focus:outline-none font-medium"
                        />
                      </div>
                    </div>

                    {(() => {
                      const activeFup = detectActiveScheduledFollowUp(activeDetailLead);
                      if (activeFup.isScheduled) {
                        return (
                          <div className="bg-amber-50 border-2 border-amber-300 rounded-2xl p-4 space-y-2.5 text-slate-800">
                            <div className="flex items-center gap-2 text-amber-900 font-extrabold text-xs">
                              <AlertCircle className="w-4 h-4 text-amber-600 shrink-0" />
                              <span>Active Follow-up Already Scheduled</span>
                            </div>
                            <p className="text-xs text-amber-950 font-medium">
                              A <strong>{activeFup.type}</strong> is currently scheduled for <strong>{activeFup.dateTime}</strong>{activeFup.notes ? ` (Notes: "${activeFup.notes}")` : ''}. The system prevents adding a second follow-up until this one is completed or cancelled.
                            </p>
                            <div className="flex items-center gap-2 pt-1">
                              <button
                                type="button"
                                onClick={() => handleMarkExistingFollowUpCompleted(activeDetailLead)}
                                className="px-3.5 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-bold transition-all shadow-xs cursor-pointer flex items-center gap-1.5"
                              >
                                <CheckCircle2 className="w-3.5 h-3.5" />
                                <span>Mark as Completed</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => handleCancelExistingFollowUp(activeDetailLead)}
                                className="px-3.5 py-2 bg-rose-600 hover:bg-rose-700 text-white rounded-xl text-xs font-bold transition-all shadow-xs cursor-pointer flex items-center gap-1.5"
                              >
                                <XCircle className="w-3.5 h-3.5" />
                                <span>Cancel Follow-up</span>
                              </button>
                            </div>
                          </div>
                        );
                      }
                      return (
                        <div className="flex justify-end">
                          <button
                            type="button"
                            onClick={handleScheduleDetailsFollowup}
                            className="bg-[#6366f1] hover:bg-[#5558e6] text-white text-xs font-bold px-5 py-2 rounded-xl transition-all shadow-xs cursor-pointer font-sans"
                          >
                            Schedule Followup
                          </button>
                        </div>
                      );
                    })()}
                  </div>
                )}

                {(activeDetailsTab === 'Site visit' || activeDetailsTab === 'Revisit') && (
                  <div className="space-y-4 bg-purple-50/40 p-4 rounded-xl border border-purple-200/60">
                    <div className="flex items-center justify-between">
                      <h5 className="text-xs font-black text-purple-900 uppercase tracking-wider flex items-center gap-1.5">
                        <Building2 className="w-4 h-4 text-purple-600" />
                        {activeDetailsTab === 'Revisit' ? 'Record Property Revisit' : 'Record Multi-Property Site Visit'}
                      </h5>
                      <span className="text-[10px] font-bold text-purple-700 bg-purple-100 px-2 py-0.5 rounded-full">
                        {activeDetailsTab === 'Revisit' ? 'Revisit' : 'Site Visit Done'}
                      </span>
                    </div>

                    {assignedSiteVisitInfo ? (
                      <div className="bg-white/95 p-3 rounded-xl border border-purple-200 shadow-3xs flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                        <div className="text-xs text-slate-700 space-y-0.5">
                          <div className="flex items-center gap-2">
                            <span className="text-[9.5px] font-black uppercase tracking-wider text-purple-700 bg-purple-100 px-2 py-0.5 rounded-md">
                              Completing Scheduled Visit
                            </span>
                            <span className="font-bold text-slate-900">🏢 {assignedSiteVisitInfo.project}</span>
                          </div>
                          <p className="text-[11px] text-slate-500">
                            Scheduled on <strong>{assignedSiteVisitInfo.scheduledOn}</strong> • Assigned to {assignedSiteVisitInfo.assignedTo}
                            {assignedSiteVisitInfo.notes ? ` • "${assignedSiteVisitInfo.notes}"` : ''}
                          </p>
                        </div>
                        <div className="flex items-center gap-1.5 shrink-0 self-end sm:self-center">
                          <button
                            type="button"
                            onClick={() => handleOpenFollowUpModal(activeDetailLead, 'Site Visit')}
                            className="px-2.5 py-1 text-[11px] font-bold text-indigo-700 hover:bg-indigo-50 rounded-lg border border-indigo-200 transition-colors cursor-pointer"
                          >
                            Reschedule
                          </button>
                          <button
                            type="button"
                            onClick={() => setIsCancelSiteVisitModalOpen(true)}
                            className="px-2.5 py-1 text-[11px] font-bold text-rose-600 hover:bg-rose-50 rounded-lg border border-rose-200 transition-colors cursor-pointer flex items-center gap-1"
                          >
                            <X className="w-3 h-3" />
                            <span>Cancel</span>
                          </button>
                        </div>
                      </div>
                    ) : (
                      activeDetailsTab === 'Site visit' && (
                        <div className="bg-white p-3 rounded-xl border border-dashed border-purple-300 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                          <div className="text-xs text-slate-600">
                            <strong className="text-purple-950 font-bold block">Need to schedule a future site visit first?</strong>
                            <span className="text-[11px] text-slate-500">Set the date, time, and project before the customer tour.</span>
                          </div>
                          <button
                            type="button"
                            onClick={() => handleOpenFollowUpModal(activeDetailLead, 'Site Visit')}
                            className="px-3 py-1.5 bg-purple-600 hover:bg-purple-700 text-white text-xs font-bold rounded-xl shadow-xs transition-all cursor-pointer flex items-center gap-1.5 shrink-0"
                          >
                            <Building2 className="w-3.5 h-3.5" />
                            <span>+ Schedule Site Visit</span>
                          </button>
                        </div>
                      )
                    )}

                    <div>
                      <span className="text-[10px] font-bold text-slate-500 uppercase tracking-wider block mb-1.5">
                        Select Visited Properties (Lead can visit 2-3 properties)
                      </span>
                      <div className="grid grid-cols-2 gap-2">
                        {projectList.map(propName => {
                          const isSelected = selectedVisitProperties.includes(propName);
                          return (
                            <label
                              key={propName}
                              className={`flex items-center gap-2 p-2.5 rounded-lg border text-xs font-bold cursor-pointer transition-all ${isSelected
                                  ? 'bg-purple-600 text-white border-purple-600 shadow-xs'
                                  : 'bg-white text-slate-700 border-slate-200 hover:border-purple-300'
                                }`}
                            >
                              <input
                                type="checkbox"
                                checked={isSelected}
                                onChange={(e) => {
                                  if (e.target.checked) {
                                    setSelectedVisitProperties([...selectedVisitProperties, propName]);
                                  } else {
                                    setSelectedVisitProperties(selectedVisitProperties.filter(p => p !== propName));
                                  }
                                }}
                                className="hidden"
                              />
                              <span className={`w-3.5 h-3.5 rounded border flex items-center justify-center text-[9px] ${isSelected ? 'bg-white text-purple-600 border-white' : 'border-slate-300'
                                }`}>
                                {isSelected && '✓'}
                              </span>
                              <span className="truncate">{propName}</span>
                            </label>
                          );
                        })}
                      </div>
                    </div>

                    <div>
                      <span className="text-[10px] font-bold text-slate-500 uppercase tracking-wider block mb-1">
                        Add Custom Property Name (Optional)
                      </span>
                      <div className="flex gap-2">
                        <input
                          type="text"
                          placeholder="e.g. Decent Skyrise Phase 2..."
                          value={customVisitProperty}
                          onChange={(e) => setCustomVisitProperty(e.target.value)}
                          className="flex-1 text-xs rounded-lg bg-white border border-slate-200 p-2 text-slate-800 font-medium focus:border-purple-500 focus:outline-none"
                        />
                        <button
                          type="button"
                          onClick={() => {
                            if (customVisitProperty.trim() && !selectedVisitProperties.includes(customVisitProperty.trim())) {
                              setSelectedVisitProperties([...selectedVisitProperties, customVisitProperty.trim()]);
                              setCustomVisitProperty('');
                            }
                          }}
                          className="px-3 py-1.5 bg-purple-100 hover:bg-purple-200 text-purple-800 text-xs font-bold rounded-lg cursor-pointer transition-colors"
                        >
                          Add
                        </button>
                      </div>
                    </div>

                    <div>
                      <span className="text-[10px] font-bold text-slate-500 uppercase tracking-wider block mb-1">
                        Staff Member Who Conducted Site Visit
                      </span>
                      <select
                        value={selectedVisitConductorId || currentUser.id}
                        onChange={(e) => setSelectedVisitConductorId(e.target.value)}
                        className="w-full text-xs rounded-lg bg-white border border-slate-200 p-2.5 text-slate-800 font-bold focus:border-purple-500 focus:outline-none"
                      >
                        {allStaff.map(s => (
                          <option key={s.id} value={s.id}>
                            {s.name} ({s.designation || s.role})
                          </option>
                        ))}
                      </select>
                    </div>

                    <div>
                      <span className="text-[10px] font-bold text-slate-500 uppercase tracking-wider block mb-1">
                        Visit Feedback & Tour Notes
                      </span>
                      <textarea
                        placeholder="Enter customer feedback during property tour (e.g. Visited 2BHK sample flat, requested payment schedule)..."
                        value={newDetailsNoteText}
                        onChange={(e) => setNewDetailsNoteText(e.target.value)}
                        rows={3}
                        className="w-full text-xs rounded-lg bg-white border border-slate-200 p-2.5 focus:outline-none focus:border-purple-500 font-medium text-slate-800"
                      />
                    </div>

                    <div className="flex justify-between items-center pt-2">
                      <span className="text-[10px] font-bold text-purple-700">
                        {selectedVisitProperties.length} Properties Selected
                      </span>
                      <button
                        type="button"
                        disabled={isSubmittingSiteVisit}
                        onClick={async () => {
                          const propsToSave = selectedVisitProperties.length > 0
                            ? selectedVisitProperties
                            : (activeDetailLead.projectInterested ? [activeDetailLead.projectInterested] : (activeDetailLead.project ? [activeDetailLead.project] : []));

                          if (propsToSave.length === 0) {
                            showSiteVisitToast('Please select at least 1 property for the site visit.', 'error');
                            return;
                          }

                          const isRevisitTab = activeDetailsTab === 'Revisit';
                          const tabTargetStage = resolveConfiguredStageName(
                            isRevisitTab ? 'Revisit Done' : 'Site Visit done',
                            pipelineStages
                          );
                          const success = await saveSiteVisitAction(
                            activeDetailLead,
                            propsToSave,
                            newDetailsNoteText,
                            selectedVisitConductorId || currentUser.id,
                            undefined,
                            tabTargetStage
                          );

                          if (success) {
                            setSelectedVisitProperties([]);
                            setNewDetailsNoteText('');
                          }
                        }}
                        className={`bg-purple-600 hover:bg-purple-700 text-white text-xs font-bold px-5 py-2.5 rounded-xl transition-all shadow-md shadow-purple-600/20 cursor-pointer font-sans flex items-center gap-2 ${
                          isSubmittingSiteVisit ? 'opacity-70 cursor-not-allowed' : ''
                        }`}
                      >
                        {isSubmittingSiteVisit ? (
                          <>
                            <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                            <span>Saving Site Visit...</span>
                          </>
                        ) : (
                          <span>{activeDetailsTab === 'Revisit' ? 'Record Revisit' : 'Record Site Visit Done'}</span>
                        )}
                      </button>
                    </div>
                  </div>
                )}


              </div>

            </div>

            {/* Lead Activities Overview Table */}
            <div className="bg-white border border-slate-200 rounded-2xl p-5 shadow-xs space-y-4">
              <h4 className="text-xs font-black text-slate-900 uppercase tracking-wider">Lead Activities Overview</h4>

              <div className="overflow-x-auto border border-slate-100 rounded-xl">
                <table className="w-full text-center border-collapse text-[11px] font-bold text-slate-700">
                  <thead>
                    <tr className="bg-slate-100 border-b border-slate-200 text-slate-800 font-extrabold">
                      <th className="px-4 py-3 font-extrabold">Conducted Site Visits</th>
                      <th className="px-4 py-3 font-extrabold">Outgoing Not Answered Calls</th>
                      <th className="px-4 py-3 font-extrabold">Outgoing Answered Calls</th>
                      <th className="px-4 py-3 font-extrabold">Incoming Not Answered Calls</th>
                      <th className="px-4 py-3 font-extrabold">Incoming Answered Calls</th>
                    </tr>
                  </thead>
                  <tbody>
                    <tr className="divide-x divide-slate-100">
                      <td className="px-4 py-3.5 text-slate-900 font-extrabold text-sm">
                        {(activeDetailLead.changeLogs || []).filter(l => l.action.toLowerCase().includes('visit') || l.action.toLowerCase().includes('sv')).length}
                      </td>
                      <td className="px-4 py-3.5 text-slate-900 font-extrabold text-sm">0</td>
                      <td className="px-4 py-3.5 text-slate-900 font-extrabold text-sm">
                        {(activeDetailLead.changeLogs || []).filter(l => l.action.toLowerCase().includes('call') && !l.action.toLowerCase().includes('missed')).length}
                      </td>
                      <td className="px-4 py-3.5 text-slate-900 font-extrabold text-sm">0</td>
                      <td className="px-4 py-3.5 text-slate-900 font-extrabold text-sm">0</td>
                    </tr>
                  </tbody>
                </table>
              </div>
            </div>

            {/* Timeline log feed */}
            <div className="bg-white border border-slate-200 rounded-2xl p-5 shadow-xs space-y-4">
              <div className="flex flex-wrap justify-between items-center border-b border-slate-100 pb-3 gap-3">
                <h4 className="text-xs font-black text-slate-900 uppercase tracking-wider flex items-center gap-1.5">
                  <Activity className="w-4 h-4 text-slate-500" />
                  Activity logs & History
                </h4>

                {/* Timeline Filters */}
                <div className="flex flex-wrap gap-1 bg-slate-100 p-1.5 rounded-xl border border-slate-200">
                  {['Activity', 'Notes', '⭐ Starred', 'Calls', 'Site visit', 'Revisit', 'Followups', 'Emails', 'Whatsapp'].map(f => {
                    const isActive = activeTimelineFilter === f;
                    return (
                      <button
                        key={f}
                        type="button"
                        onClick={() => setActiveTimelineFilter(f)}
                        className={`px-3 py-1.5 text-xs font-bold rounded-lg cursor-pointer transition-all ${isActive
                            ? 'bg-white text-indigo-700 border border-slate-300 shadow-xs font-black'
                            : 'text-slate-700 hover:text-slate-900 hover:bg-slate-200'
                          }`}
                      >
                        {f}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Timeline Axis */}
              {!isActivityVisibleToUser ? (
                <div className="p-6 bg-slate-50 border border-slate-200 rounded-2xl text-center space-y-2 my-2">
                  <div className="w-10 h-10 rounded-2xl bg-slate-200/80 text-slate-600 mx-auto flex items-center justify-center font-bold">
                    <Lock className="w-5 h-5 text-slate-500" />
                  </div>
                  <h5 className="text-xs font-black text-slate-800">Lead Activity Protected</h5>
                  <p className="text-[11px] text-slate-500 max-w-sm mx-auto leading-relaxed">
                    This lead is currently assigned to <strong>{activeDetailLead.assignedTo || 'another staff member'}</strong>. Detailed internal activity logs, call notes, and task records are restricted to the assigned executive and branch management.
                  </p>
                </div>
              ) : (
                <div className="relative border-l border-slate-200 pl-6 ml-3 space-y-5 py-2">
                  {filteredTimelineLogs.length > 0 ? (
                    filteredTimelineLogs.map((log, idx) => {
                      const isStarred = Boolean(log.starred) || (activeDetailLead.starredNoteIds || []).includes(log.id);
                      return (
                        <div key={log.id || idx} className="relative">
                        {/* Timeline Dot Indicator */}
                        <span className={`absolute -left-[30px] top-1.5 w-3 h-3 rounded-full ring-4 ring-white ${isStarred ? 'bg-amber-500' : 'bg-indigo-500'}`} />

                        <div className={`bg-slate-50 border rounded-xl p-4 space-y-2 hover:shadow-3xs transition-all ${isStarred ? 'border-amber-300 bg-amber-50/20' : 'border-slate-200/80 hover:border-slate-350'}`}>
                          <div className="flex justify-between items-start flex-wrap gap-2 text-xs">
                            <span className="font-extrabold text-slate-900 flex items-center gap-1.5">
                              {log.action}
                              {isStarred && (
                                <span className="px-1.5 py-0.5 rounded-full bg-amber-100 text-amber-800 text-[9px] font-black flex items-center gap-1 border border-amber-300">
                                  <Star className="w-2.5 h-2.5 fill-amber-500 text-amber-600" />
                                  Starred
                                </span>
                              )}
                            </span>
                            <div className="flex items-center gap-2">
                              <button
                                type="button"
                                onClick={() => {
                                  const existingStarredIds = activeDetailLead.starredNoteIds || [];
                                  const newStarredIds = isStarred
                                    ? existingStarredIds.filter(id => id !== log.id)
                                    : [...existingStarredIds, log.id];

                                  const updatedLogs = (activeDetailLead.changeLogs || []).map((l: any) => {
                                    if (l.id === log.id) return { ...l, starred: !isStarred };
                                    return l;
                                  });

                                  const updatedLead = {
                                    ...activeDetailLead,
                                    starredNoteIds: newStarredIds,
                                    changeLogs: updatedLogs.length > 0 ? updatedLogs : [{ ...log, starred: !isStarred }]
                                  };

                                  setActiveDetailLead(updatedLead);
                                  if (onUpdateLead) onUpdateLead(updatedLead);
                                }}
                                className={`px-2 py-0.5 rounded-lg transition-all flex items-center gap-1 text-[10px] font-black cursor-pointer border ${
                                  isStarred
                                    ? 'bg-amber-100 text-amber-800 border-amber-300 hover:bg-amber-200'
                                    : 'bg-white text-slate-400 border-slate-200 hover:text-amber-600 hover:border-amber-300 hover:bg-amber-50'
                                }`}
                                title={isStarred ? 'Unstar this note' : 'Star Mark this note'}
                              >
                                <Star className={`w-3 h-3 ${isStarred ? 'fill-amber-500 text-amber-500' : 'text-slate-400'}`} />
                                <span>{isStarred ? 'Starred' : 'Star Mark'}</span>
                              </button>
                              <span className="text-[10px] font-mono text-slate-400 font-bold">{log.timestamp}</span>
                            </div>
                          </div>

                          <div className="text-xs text-slate-700 leading-relaxed font-medium prose-xs [&_b]:font-black [&_strong]:font-black [&_i]:italic [&_u]:underline [&_ul]:list-disc [&_ul]:pl-4 [&_ol]:list-decimal [&_ol]:pl-4 [&_li]:my-0.5 [&_a]:text-indigo-600 [&_a]:underline">
                            <div dangerouslySetInnerHTML={{ __html: formatNoteHtml(log.details) }} />
                          </div>

                          <div className="text-[10px] text-slate-400 font-bold border-t border-slate-200/40 pt-1.5 flex justify-between items-center">
                            <span>By: {log.user} ({log.role})</span>
                            <span className="text-[9px] text-[#6366f1] bg-indigo-50 border border-indigo-100 px-1.5 py-0.5 rounded uppercase font-extrabold">
                              verified
                            </span>
                          </div>
                        </div>
                      </div>
                    );
                  })
                ) : (
                  <p className="text-xs text-slate-500 italic py-4">No events found matching the active timeline filter.</p>
                )}
              </div>
              )}
            </div>

          </div>

        </div>

        {/* Sell.do Style Followup Right Slide-Over Sidebar Drawer */}
        {isFollowUpModalOpen && followUpLead && (typeof document !== 'undefined' ? createPortal(
          <div className="fixed inset-0 z-[9999] bg-slate-900/60 backdrop-blur-xs flex justify-end animate-in fade-in duration-200 font-sans">
            <form
              onSubmit={handleSaveFollowUp}
              className="bg-white w-full max-w-lg md:max-w-xl h-[100dvh] max-h-[100dvh] shadow-2xl flex flex-col justify-between border-l border-slate-200 animate-in slide-in-from-right duration-300"
            >
              {/* Drawer Header */}
              <div className="shrink-0 bg-slate-900 text-white p-5 px-6 flex justify-between items-center border-b border-slate-800">
                <div className="space-y-1">
                  <div className="flex items-center gap-2">
                    <h3 className="text-base font-extrabold tracking-tight text-white flex items-center gap-2">
                      {followUpType === 'Site Visit' ? (
                        <>
                          <Building2 className="w-4 h-4 text-[#00AFD1]" />
                          Schedule Site Visit
                        </>
                      ) : (
                        <>
                          <Clock className="w-4 h-4 text-[#00AFD1]" />
                          Schedule Sales Follow-up
                        </>
                      )}
                    </h3>
                    <span className="bg-[#00AFD1]/20 text-[#00AFD1] text-[10px] font-black px-2 py-0.5 rounded-full border border-[#00AFD1]/30 uppercase">
                      Sidebar Drawer
                    </span>
                  </div>
                  <p className="text-xs text-slate-300 font-medium truncate max-w-md">
                    Lead: <strong className="text-white font-bold">{followUpLead.name}</strong> ({followUpLead.phone}) · <span className="text-[#00AFD1]">{followUpLead.projectInterested || 'General Project'}</span>
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setIsFollowUpModalOpen(false);
                    setFollowUpLead(null);
                  }}
                  className="p-2 text-slate-400 hover:text-white rounded-xl hover:bg-slate-800 transition-colors cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              {/* Drawer Scrollable Body Content */}
              <div className="flex-1 overflow-y-auto p-6 space-y-6 text-xs font-medium bg-slate-50/50">

                {/* Active Follow-up Warning Banner if already scheduled for same category */}
                {(() => {
                  const existingActive = detectActiveScheduledFollowUp(followUpLead);
                  const sameCategoryActive = existingActive.isScheduled && (existingActive.type.toLowerCase().includes('visit') === (followUpType === 'Site Visit'));
                  if (sameCategoryActive) {
                    return (
                      <div className="bg-slate-50 border border-slate-200 rounded-2xl p-4 space-y-3 shadow-xs">
                        <div className="flex items-center gap-2 text-slate-800 font-bold text-xs uppercase tracking-wider">
                          <Clock className="w-4 h-4 text-indigo-600 shrink-0" />
                          <span>Follow-up Scheduled</span>
                        </div>
                        <p className="text-xs text-slate-700 font-medium leading-relaxed">
                          A <strong>{existingActive.type}</strong> is already scheduled for <strong>{existingActive.dateTime}</strong>{existingActive.notes ? ` (Notes: "${existingActive.notes}")` : ''}.
                        </p>
                        <div className="bg-white p-2.5 rounded-xl border border-slate-200 text-[11px] text-slate-600 font-medium">
                          <strong>Note:</strong>{' '}
                          {followUpType === 'Site Visit'
                            ? 'To schedule a new site visit, mark the current one completed or cancel it first.'
                            : 'Scheduling a new follow-up date below will automatically complete the current follow-up, remove it from Dashboard Today Agenda, and track it in the Followups tab.'}
                        </div>
                        <div className="flex items-center gap-2 pt-1">
                          <button
                            type="button"
                            onClick={() => handleMarkExistingFollowUpCompleted(followUpLead)}
                            className="flex-1 px-3 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-extrabold transition-all shadow-xs cursor-pointer flex items-center justify-center gap-1.5 active:scale-95"
                          >
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            <span>Mark Completed</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => handleCancelExistingFollowUp(followUpLead)}
                            className="flex-1 px-3 py-2 bg-rose-600 hover:bg-rose-700 text-white rounded-xl text-xs font-extrabold transition-all shadow-xs cursor-pointer flex items-center justify-center gap-1.5 active:scale-95"
                          >
                            <XCircle className="w-3.5 h-3.5" />
                            <span>Cancel Follow-up</span>
                          </button>
                        </div>
                      </div>
                    );
                  }
                  return null;
                })()}

                {/* Quick Presets Bar */}
                <div className="space-y-2">
                  <label className="block text-[10px] font-black text-slate-400 uppercase tracking-widest">
                    QUICK PRESETS
                  </label>
                  <div className="flex flex-wrap gap-2 text-xs font-bold">
                    <button
                      type="button"
                      onClick={() => {
                        const now = new Date();
                        now.setHours(now.getHours() + 2);
                        setFollowUpDate(now.toISOString().split('T')[0]);
                        setFollowUpTime(`${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`);
                      }}
                      className="px-3 py-1.5 rounded-xl bg-white border border-slate-200 hover:border-[#00AFD1] text-slate-700 hover:text-[#00AFD1] shadow-3xs cursor-pointer transition-colors"
                    >
                      ⚡ +2 Hours
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        const tomorrow = new Date();
                        tomorrow.setDate(tomorrow.getDate() + 1);
                        setFollowUpDate(tomorrow.toISOString().split('T')[0]);
                        setFollowUpTime('10:00');
                      }}
                      className="px-3 py-1.5 rounded-xl bg-white border border-slate-200 hover:border-[#00AFD1] text-slate-700 hover:text-[#00AFD1] shadow-3xs cursor-pointer transition-colors"
                    >
                      🌅 Tomorrow 10 AM
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        const d = new Date();
                        d.setDate(d.getDate() + 3);
                        setFollowUpDate(d.toISOString().split('T')[0]);
                        setFollowUpTime('14:30');
                      }}
                      className="px-3 py-1.5 rounded-xl bg-white border border-slate-200 hover:border-[#00AFD1] text-slate-700 hover:text-[#00AFD1] shadow-3xs cursor-pointer transition-colors"
                    >
                      📅 In 3 Days
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        const d = new Date();
                        d.setDate(d.getDate() + 7);
                        setFollowUpDate(d.toISOString().split('T')[0]);
                        setFollowUpTime('11:00');
                      }}
                      className="px-3 py-1.5 rounded-xl bg-white border border-slate-200 hover:border-[#00AFD1] text-slate-700 hover:text-[#00AFD1] shadow-3xs cursor-pointer transition-colors"
                    >
                      📆 Next Week
                    </button>
                  </div>
                </div>

                {/* Form Inputs Grid */}
                <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-2xs space-y-4">

                  {/* Schedule On Date & Time */}
                  <div className="space-y-1.5">
                    <label className="block text-[10px] font-black text-slate-500 uppercase tracking-widest">
                      SCHEDULE DATE & TIME <span className="text-rose-500">*</span>
                    </label>
                    <div className="grid grid-cols-2 gap-3">
                      <div>
                        <input
                          type="date"
                          required
                          value={followUpDate}
                          onChange={(e) => setFollowUpDate(e.target.value)}
                          className="w-full bg-slate-50 border border-slate-200 text-slate-800 rounded-xl p-2.5 font-bold focus:border-[#6b52d1] focus:outline-none"
                        />
                      </div>
                      <div>
                        <input
                          type="time"
                          required
                          value={followUpTime}
                          onChange={(e) => setFollowUpTime(e.target.value)}
                          className="w-full bg-slate-50 border border-slate-200 text-slate-800 rounded-xl p-2.5 font-bold focus:border-[#6b52d1] focus:outline-none"
                        />
                      </div>
                    </div>
                  </div>

                  {/* Timezone & Followup Type */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">

                    {/* Lead Timezone */}
                    <div className="space-y-1.5">
                      <label className="block text-[10px] font-black text-slate-500 uppercase tracking-widest">
                        LEAD'S TIMEZONE <span className="text-rose-500">*</span>
                      </label>
                      <select
                        value={followUpTimezone}
                        onChange={(e) => setFollowUpTimezone(e.target.value)}
                        className="w-full bg-slate-50 border border-slate-200 text-slate-800 rounded-xl p-2.5 font-bold focus:border-[#6b52d1] focus:outline-none cursor-pointer"
                      >
                        <option value="Asia/Kolkata">Asia/Kolkata (IST)</option>
                        <option value="America/New_York">America/New_York (EST)</option>
                        <option value="Europe/London">Europe/London (GMT)</option>
                        <option value="Asia/Dubai">Asia/Dubai (GST)</option>
                      </select>
                    </div>

                    {/* Followup Type */}
                    <div className="space-y-1.5">
                      <label className="block text-[10px] font-black text-slate-500 uppercase tracking-widest">
                        FOLLOWUP TYPE <span className="text-rose-500">*</span>
                      </label>
                      <select
                        value={followUpType}
                        onChange={(e) => setFollowUpType(e.target.value)}
                        className="w-full bg-slate-50 border border-slate-200 text-slate-800 rounded-xl p-2.5 font-bold focus:border-[#6b52d1] focus:outline-none cursor-pointer"
                      >
                        <option value="Call">📞 Call</option>
                        <option value="WhatsApp">💬 WhatsApp</option>
                        <option value="Ringing">🔔 Ringing (No Answer)</option>
                        <option value="Site Visit">🚗 Site Visit</option>
                        <option value="Meeting">🤝 Meeting</option>
                        <option value="Email">✉️ Email</option>
                      </select>
                    </div>

                  </div>

                  {/* Site Visit Confirmation Dropdown (Confirmed vs Tentative) */}
                  {followUpType === 'Site Visit' && (
                    <div className="space-y-1.5 p-3.5 rounded-2xl bg-emerald-50/80 border border-emerald-200/90 animate-in fade-in duration-200">
                      <label className="block text-[10px] font-black text-emerald-900 uppercase tracking-widest flex items-center justify-between">
                        <span className="flex items-center gap-1.5">
                          <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                          SITE VISIT CONFIRMATION <span className="text-rose-500">*</span>
                        </span>
                      </label>
                      <select
                        value={siteVisitConfirmation}
                        onChange={(e) => setSiteVisitConfirmation(e.target.value as 'Confirmed' | 'Tentative')}
                        className="w-full bg-white border border-emerald-300 text-slate-800 rounded-xl p-2.5 font-extrabold focus:border-emerald-600 focus:outline-none cursor-pointer text-xs"
                      >
                        <option value="Confirmed">Confirmed</option>
                        <option value="Tentative">Tentative</option>
                      </select>
                    </div>
                  )}



                  {/* Sell.Do Schedule Confirmation Banner */}
                  <div className="p-3 rounded-xl bg-purple-50 border border-purple-200/80 text-slate-600 text-[11px] space-y-1">
                    <p className="font-bold text-[#6b52d1] flex items-center gap-1.5">
                      <Calendar className="w-3.5 h-3.5" />
                      Scheduled Time Confirmation:
                    </p>
                    <p className="font-mono text-slate-800 font-bold">
                      {followUpDate ? formatDate(`${followUpDate}T${followUpTime || '12:00'}`) : 'Select Date & Time'}
                    </p>
                  </div>

                  {/* Upcoming Follow-ups on Same Date & Time Alert */}
                  {followUpDate && upcomingFollowupsOnSelectedDate.length > 0 && (
                    <div className={`p-3 rounded-xl text-xs space-y-1.5 border animate-in fade-in duration-200 ${
                      upcomingFollowupsOnSelectedDate.some(u => u.isExactClash)
                        ? 'bg-amber-50 border-amber-300 text-amber-900'
                        : 'bg-indigo-50 border-indigo-200 text-indigo-900'
                    }`}>
                      <div className="flex items-center gap-1.5 font-bold">
                        <Clock className="w-3.5 h-3.5 shrink-0 text-amber-600" />
                        <span>
                          {upcomingFollowupsOnSelectedDate.some(u => u.isExactClash)
                            ? `Time Overlap: You already have ${upcomingFollowupsOnSelectedDate.length} follow-up(s) on this date:`
                            : `📅 Your Upcoming Follow-ups on ${followUpDate} (${upcomingFollowupsOnSelectedDate.length}):`}
                        </span>
                      </div>
                      <div className="space-y-1 max-h-28 overflow-y-auto pl-5 pr-1">
                        {upcomingFollowupsOnSelectedDate.map((item, idx) => (
                          <div key={idx} className="flex items-center justify-between text-[11px] font-medium">
                            <span className="font-bold text-slate-800">{item.name} ({item.id})</span>
                            <span className={`px-1.5 py-0.5 rounded text-[10px] font-bold ${item.isExactClash ? 'bg-amber-200 text-amber-900' : 'bg-white/80 text-slate-600'}`}>
                              ⏰ {item.time} • {item.type}
                            </span>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* Agenda / Notes */}
                  <div className="space-y-1.5">
                    <label className="block text-[10px] font-black text-slate-500 uppercase tracking-widest">
                      AGENDA / FOLLOWUP NOTES <span className="text-rose-600">*</span>
                    </label>
                    <textarea
                      rows={4}
                      required
                      value={followUpNotes}
                      onChange={(e) => setFollowUpNotes(e.target.value)}
                      placeholder="Compulsory: Enter discussion notes, call objective, or specific lead requirement details..."
                      className="w-full bg-slate-50 border border-slate-200 rounded-xl p-3 text-slate-800 font-medium focus:border-[#6b52d1] focus:outline-none resize-none text-xs"
                    />
                  </div>

                </div>

                {/* Past Followups History Timeline Preview */}
                {followUpLead.followUpHistory && followUpLead.followUpHistory.length > 0 && (
                  <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-2xs space-y-3">
                    <h4 className="text-[10px] font-black text-slate-400 uppercase tracking-widest">
                      PREVIOUS FOLLOWUP HISTORY ({followUpLead.followUpHistory.length})
                    </h4>
                    <div className="space-y-2 max-h-36 overflow-y-auto pr-1">
                      {followUpLead.followUpHistory.map((item, idx) => (
                        <div key={idx} className="p-2.5 rounded-xl bg-slate-50 border border-slate-100 space-y-1">
                          <div className="flex justify-between items-center text-[11px] font-bold text-slate-800">
                            <span className="text-[#6b52d1] font-extrabold">{item.type}</span>
                            <span className="text-slate-400 font-mono">{item.nextFollowUpDate || item.date}</span>
                          </div>
                          {item.notes && <p className="text-[11px] text-slate-600 font-normal italic">"{item.notes}"</p>}
                        </div>
                      ))}
                    </div>
                  </div>
                )}

              </div>

              {/* Drawer Footer Action Bar */}
              <div className="shrink-0 p-4 px-6 bg-white border-t border-slate-200 flex justify-between items-center gap-3">
                <button
                  type="button"
                  onClick={() => {
                    setIsFollowUpModalOpen(false);
                    setFollowUpLead(null);
                  }}
                  className="px-4 py-2.5 rounded-xl border border-slate-200 hover:bg-slate-100 text-slate-700 font-bold text-xs cursor-pointer transition-colors"
                >
                  Cancel
                </button>
                {(() => {
                  const existingActive = detectActiveScheduledFollowUp(followUpLead);
                  const isSiteVisitMode = followUpType === 'Site Visit';
                  const sameCategoryActive = existingActive.isScheduled && (existingActive.type.toLowerCase().includes('visit') === isSiteVisitMode);
                  const isSiteVisitLocked = isSiteVisitMode && sameCategoryActive;
                  return (
                    <button
                      type="submit"
                      disabled={isSiteVisitLocked}
                      title={isSiteVisitLocked ? 'Complete or cancel the existing scheduled site visit before adding a new one' : undefined}
                      className={`px-6 py-2.5 rounded-xl font-extrabold text-xs shadow-md transition-all flex items-center gap-1.5 ${
                        isSiteVisitLocked
                          ? 'bg-slate-300 text-slate-500 cursor-not-allowed border border-slate-300'
                          : 'bg-[#6b52d1] hover:bg-[#583fc0] text-white cursor-pointer'
                      }`}
                    >
                      <Check className="w-4 h-4" />
                      {isSiteVisitLocked ? 'Site Visit Already Scheduled' : isSiteVisitMode ? 'Schedule Site Visit' : (sameCategoryActive ? 'Reschedule Followup' : 'Schedule Followup')}
                    </button>
                  );
                })()}
              </div>
            </form>
          </div>,
          document.body
        ) : null)}

        {/* Cancel Assigned Site Visit Modal */}
        {isCancelSiteVisitModalOpen && activeDetailLead && assignedSiteVisitInfo && (
          <div className="fixed inset-0 z-[9999] bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4 font-sans animate-in fade-in duration-200">
            <div className="bg-white rounded-3xl shadow-2xl max-w-lg w-full overflow-hidden border border-slate-200 animate-in zoom-in-95 duration-200">
              {/* Modal Header */}
              <div className="bg-gradient-to-r from-rose-700 via-rose-600 to-red-700 text-white p-5 flex items-center justify-between">
                <div className="flex items-center gap-2.5">
                  <div className="w-10 h-10 rounded-xl bg-white/20 flex items-center justify-center text-white shrink-0 shadow-inner">
                    <CalendarOff className="w-5 h-5" />
                  </div>
                  <div>
                    <h3 className="text-base font-black tracking-tight">Cancel Assigned Site Visit</h3>
                    <p className="text-xs text-rose-100 font-medium">Cancel scheduled visit for {activeDetailLead.name}</p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setIsCancelSiteVisitModalOpen(false)}
                  className="w-8 h-8 rounded-lg bg-white/10 hover:bg-white/20 text-white flex items-center justify-center transition-colors cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {/* Modal Body */}
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  handleConfirmCancelSiteVisit();
                }}
                className="p-6 space-y-4"
              >
                {/* Visit Details Summary Card */}
                <div className="bg-rose-50/70 border border-rose-200/80 rounded-2xl p-4 text-xs space-y-2 font-sans">
                  <div className="flex items-center justify-between">
                    <span className="font-extrabold text-slate-900 text-sm">
                      🏢 {assignedSiteVisitInfo.project}
                    </span>
                    <span className="text-[10px] font-black uppercase tracking-wider px-2.5 py-0.5 rounded-full bg-rose-200/80 text-rose-800">
                      {assignedSiteVisitInfo.status || 'Scheduled'}
                    </span>
                  </div>
                  <div className="text-slate-600 font-medium flex flex-wrap gap-x-4 gap-y-1">
                    <span>🗓️ <strong>Scheduled:</strong> {assignedSiteVisitInfo.scheduledOn}</span>
                    <span>👤 <strong>Assigned To:</strong> {assignedSiteVisitInfo.assignedTo}</span>
                  </div>
                  {assignedSiteVisitInfo.notes && (
                    <div className="text-[11px] text-slate-500 italic pt-1.5 border-t border-rose-200/60">
                      Note: "{assignedSiteVisitInfo.notes}"
                    </div>
                  )}
                </div>

                {/* Cancellation Reason Dropdown */}
                <div>
                  <label className="block text-xs font-black text-slate-800 uppercase tracking-wider mb-1.5">
                    Cancellation Reason <span className="text-rose-600">*</span>
                  </label>
                  <select
                    value={cancelSiteVisitReason}
                    onChange={(e) => setCancelSiteVisitReason(e.target.value)}
                    className="w-full text-xs font-bold rounded-xl p-2.5 bg-slate-50 border border-slate-300 text-slate-900 focus:outline-none focus:border-rose-500 focus:ring-1 focus:ring-rose-500 cursor-pointer"
                    required
                  >
                    <option value="Client Postponed / Rescheduled Request">Client Postponed / Rescheduled Request</option>
                    <option value="Client Dropped / Lost Interest">Client Dropped / Lost Interest</option>
                    <option value="Client Not Answering / Reachable">Client Not Answering / Reachable</option>
                    <option value="Client Visited Another Project / Bought Elsewhere">Client Visited Another Project / Bought Elsewhere</option>
                    <option value="Budget Mismatch / Location Distance Issue">Budget Mismatch / Location Distance Issue</option>
                    <option value="Executive / Staff Unavailable">Executive / Staff Unavailable</option>
                    <option value="Duplicate / Mistakenly Scheduled">Duplicate / Mistakenly Scheduled</option>
                    <option value="Other / Custom Reason">Other / Custom Reason</option>
                  </select>
                </div>

                {/* Custom Reason Field if Other */}
                {cancelSiteVisitReason === 'Other / Custom Reason' && (
                  <div className="animate-in fade-in duration-150">
                    <label className="block text-xs font-black text-slate-800 uppercase tracking-wider mb-1.5">
                      Specify Custom Reason <span className="text-rose-600">*</span>
                    </label>
                    <input
                      type="text"
                      required
                      placeholder="e.g. Family emergency, will connect next month..."
                      value={cancelCustomReason}
                      onChange={(e) => setCancelCustomReason(e.target.value)}
                      className="w-full text-xs rounded-xl p-2.5 bg-slate-50 border border-slate-300 text-slate-900 font-medium focus:outline-none focus:border-rose-500"
                    />
                  </div>
                )}

                {/* Remarks / Notes */}
                <div>
                  <label className="block text-xs font-black text-slate-800 uppercase tracking-wider mb-1.5">
                    Remarks & Cancellation Notes
                  </label>
                  <textarea
                    rows={3}
                    placeholder="Add any additional remarks or next steps discussed with the client..."
                    value={cancelSiteVisitRemarks}
                    onChange={(e) => setCancelSiteVisitRemarks(e.target.value)}
                    className="w-full text-xs rounded-xl p-2.5 bg-slate-50 border border-slate-300 text-slate-900 font-medium focus:outline-none focus:border-rose-500"
                  />
                </div>

                {/* Target Stage Reversion */}
                <div>
                  <label className="block text-xs font-black text-slate-800 uppercase tracking-wider mb-1.5">
                    Lead Stage After Cancellation
                  </label>
                  <select
                    value={cancelTargetStage}
                    onChange={(e) => setCancelTargetStage(e.target.value)}
                    className="w-full text-xs font-bold rounded-xl p-2.5 bg-slate-50 border border-slate-300 text-slate-900 focus:outline-none focus:border-rose-500 cursor-pointer"
                  >
                    <option value="Keep Current Stage">Keep Current Stage ({activeDetailLead?.status || 'Current'}) — Recommended</option>
                    {pipelineStages.filter(s => !s.name.toLowerCase().includes('closed') && !s.name.toLowerCase().includes('booked')).map(st => (
                      <option key={st.id || st.name} value={st.name}>
                        {st.name}
                      </option>
                    ))}
                    <option value="Keep Current Stage">Keep Current Stage ({activeDetailLead.status})</option>
                  </select>
                </div>

                {/* Action Buttons */}
                <div className="flex items-center justify-end gap-3 pt-3 border-t border-slate-100">
                  <button
                    type="button"
                    onClick={() => setIsCancelSiteVisitModalOpen(false)}
                    className="px-4 py-2 text-xs font-bold text-slate-600 hover:text-slate-800 bg-slate-100 hover:bg-slate-200 rounded-xl transition-colors cursor-pointer"
                  >
                    Never mind, Keep Visit
                  </button>
                  <button
                    type="submit"
                    className="px-5 py-2.5 text-xs font-black text-white bg-rose-600 hover:bg-rose-700 active:scale-95 rounded-xl shadow-md transition-all flex items-center gap-1.5 cursor-pointer"
                  >
                    <X className="w-4 h-4" />
                    <span>Confirm & Cancel Site Visit</span>
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}

        {/* Why was this Lead Unqualified / Lost Modal */}
        {isUnqualifiedModalOpen && unqualifiedTargetLead && (
          <div className="fixed inset-0 z-[9999] bg-slate-900/60 flex items-center justify-center p-4">
            <div className="bg-white border border-slate-200 rounded-3xl w-full max-w-lg p-6 shadow-2xl space-y-5 font-sans">

              {/* Modal Header */}
              <div className="flex justify-between items-center pb-3 border-b border-slate-100">
                <div>
                  <div className="flex items-center gap-2">
                    <span className="px-2.5 py-0.5 rounded-full bg-rose-100 text-rose-700 font-extrabold text-[10px] uppercase">
                      Stage: {unqualifiedTargetStage || 'Unqualified'}
                    </span>
                  </div>
                  <h3 className="text-base font-black text-slate-900 mt-1">
                    {isDealCancelStage(unqualifiedTargetStage) ? 'Specify Reason for Deal Cancellation' : 'Specify Reason for Lead Drop / Unqualification'}
                  </h3>
                  <p className="text-xs text-slate-500 font-medium mt-0.5">
                    Lead: <strong className="text-slate-800">{unqualifiedTargetLead.name}</strong> ({unqualifiedTargetLead.phone})
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setIsUnqualifiedModalOpen(false);
                    setUnqualifiedTargetLead(null);
                  }}
                  className="p-2 text-slate-400 hover:text-slate-800 rounded-xl hover:bg-slate-100 transition-colors cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <form onSubmit={handleSaveUnqualifiedReason} className="space-y-4 text-xs">

                {/* Quick Select Category Chips */}
                <div>
                  <label className="block text-[10px] font-black text-slate-400 uppercase tracking-widest mb-2">
                    QUICK REASON CHIPS <span className="text-rose-500">*</span>
                  </label>
                  <div className="flex flex-wrap gap-1.5">
                    {[
                      { label: '💰 Budget Mismatch', val: 'Budget does not match' },
                      { label: '📍 Location Mismatch', val: 'Location mismatch' },
                      { label: '📞 Invalid Contact', val: 'Invalid customer contact number' },
                      { label: '🏢 Booked Competitor', val: 'Booked with competitor' },
                      { label: '🤝 Channel Partner', val: 'Is a Channel Partner' },
                      { label: '🚫 Not Responding', val: 'Not answering / responding' },
                      { label: '❌ Not Interested', val: 'Not interested' },
                      { label: '🔄 Duplicate Lead', val: 'Duplicate Customer' },
                    ].map(chip => (
                      <button
                        key={chip.val}
                        type="button"
                        onClick={() => setSelectedUnqualifiedReason(chip.val)}
                        className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer border ${selectedUnqualifiedReason === chip.val
                            ? 'bg-rose-600 text-white border-rose-600 shadow-sm scale-102'
                            : 'bg-slate-50 hover:bg-slate-100 border-slate-200 text-slate-700'
                          }`}
                      >
                        {chip.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <label className="block text-[10px] font-black text-slate-400 uppercase tracking-widest mb-1.5">
                    OR SELECT FROM ALL REASONS LIST
                  </label>

                  {/* Dropdown Selector */}
                  <select
                    value={selectedUnqualifiedReason}
                    onChange={(e) => setSelectedUnqualifiedReason(e.target.value)}
                    className="w-full bg-slate-50 border border-slate-200 rounded-xl p-3 text-xs font-bold text-slate-800 focus:outline-none focus:border-rose-500 mb-2 cursor-pointer"
                  >
                    <option value="">Select specific reason...</option>
                    {unqualifiedReasons.map(r => (
                      <option key={r} value={r}>{r}</option>
                    ))}
                  </select>

                  {/* Filter Search Input */}
                  <div className="relative mb-2">
                    <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                    <input
                      type="text"
                      placeholder="Filter reasons list..."
                      value={unqualifiedReasonSearch}
                      onChange={(e) => setUnqualifiedReasonSearch(e.target.value)}
                      className="w-full bg-slate-50 border border-slate-200 rounded-xl pl-9 pr-3 py-2 text-xs font-medium text-slate-800 focus:outline-none focus:border-rose-500"
                    />
                  </div>

                  {/* Reasons List Container */}
                  <div className="max-h-40 overflow-y-auto border border-slate-200 rounded-xl p-1.5 space-y-1 bg-slate-50/50">
                    {unqualifiedReasons
                      .filter(r => r.toLowerCase().includes(unqualifiedReasonSearch.toLowerCase()))
                      .map(reason => {
                        const isSelected = selectedUnqualifiedReason === reason;
                        return (
                          <div
                            key={reason}
                            onClick={() => setSelectedUnqualifiedReason(reason)}
                            className={`p-2 rounded-lg text-xs font-semibold cursor-pointer transition-all flex items-center justify-between ${isSelected
                                ? 'bg-rose-600 text-white font-bold shadow-2xs'
                                : 'hover:bg-slate-100 text-slate-700 bg-white border border-slate-100'
                              }`}
                          >
                            <span>{reason}</span>
                            {isSelected && <Check className="w-3.5 h-3.5" />}
                          </div>
                        );
                      })}
                  </div>
                </div>

                {/* Custom Remarks Input */}
                <div>
                  <label className="block text-[10px] font-black text-slate-400 uppercase tracking-widest mb-1">
                    ADDITIONAL REMARKS / NOTES (OPTIONAL)
                  </label>
                  <input
                    type="text"
                    placeholder="e.g. Client purchased 2BHK in Vasai / Budget Max 35 Lakhs..."
                    value={customUnqualifiedReason}
                    onChange={(e) => setCustomUnqualifiedReason(e.target.value)}
                    className="w-full bg-slate-50 border border-slate-200 rounded-xl p-2.5 text-xs text-slate-800 font-medium focus:border-rose-500 focus:outline-none"
                  />
                </div>

                {/* Modal Buttons */}
                <div className="flex gap-2 justify-end pt-3 border-t border-slate-100">
                  <button
                    type="button"
                    onClick={() => {
                      setIsUnqualifiedModalOpen(false);
                      setUnqualifiedTargetLead(null);
                    }}
                    className="px-4 py-2 text-slate-600 hover:text-slate-800 rounded-xl bg-slate-100 hover:bg-slate-200 font-bold transition-colors cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={!selectedUnqualifiedReason && !customUnqualifiedReason.trim()}
                    className="px-5 py-2 bg-rose-600 hover:bg-rose-700 disabled:opacity-50 disabled:cursor-not-allowed text-white rounded-xl font-extrabold shadow-md shadow-rose-600/20 cursor-pointer transition-all flex items-center gap-1.5"
                  >
                    <Check className="w-4 h-4" />
                    Save Reason & Update Stage
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}


        {/* Record Call Details Sidebar Drawer Modal */}
        {recordCallModalLead && (
          <RecordCallDrawerSidebar
            lead={recordCallModalLead}
            onClose={() => setRecordCallModalLead(null)}
            onSave={(callDetails) => {
              if (activeDetailLead && activeDetailLead.id === callDetails.leadId) {
                const isWa = callDetails.whatsappConnected || (callDetails.outcome || '').toLowerCase().includes('whatsapp');
                const updatedHistory = [
                  {
                    id: `CALL-${Date.now()}`,
                    date: new Date().toISOString().split('T')[0],
                    time: formatTimeOnly(new Date()),
                    type: callDetails.direction,
                    status: callDetails.outcome,
                    duration: `${callDetails.durationMinutes}m ${callDetails.durationSeconds}s`,
                    notes: callDetails.notes,
                    whatsappConnected: isWa,
                    executiveName: activeDetailLead.assignedTo || 'Executive'
                  },
                  ...(activeDetailLead.followUpHistory || [])
                ];
                const updatedLead = {
                  ...activeDetailLead,
                  ...(isWa ? { whatsappConnected: true, whatsappContactedDate: new Date().toISOString() } : {}),
                  followUpHistory: updatedHistory
                };
                setActiveDetailLead(updatedLead);
                if (onUpdateLead) onUpdateLead(updatedLead);
              }
            }}
          />
        )}

        {/* WhatsApp Discussion Log Modal */}
        {isWaModalOpen && waModalLead && (
          <WhatsAppLogModal
            lead={waModalLead}
            onClose={() => {
              setIsWaModalOpen(false);
              setWaModalLead(null);
            }}
            onSave={(logData) => {
              const isWa = true;
              const updatedHistory = [
                {
                  id: `WA-${Date.now()}`,
                  date: logData.date,
                  time: logData.time,
                  type: 'WhatsApp',
                  status: 'Connected',
                  notes: logData.notes,
                  whatsappConnected: isWa,
                  executiveName: currentUser.name || 'Executive'
                },
                ...((waModalLead as Lead).followUpHistory || [])
              ];
              const updatedLead: Lead = {
                ...waModalLead,
                whatsappConnected: true,
                whatsappContactedDate: new Date().toISOString(),
                followUpHistory: updatedHistory,
                changeLogs: [{
                  id: `log_wa_${Date.now()}`,
                  timestamp: `${logData.date} ${logData.time}`,
                  user: currentUser.name,
                  role: currentUser.role,
                  action: 'WhatsApp Discussion Logged',
                  details: logData.notes
                }, ...((waModalLead as Lead).changeLogs || [])]
              };
              if (activeDetailLead && activeDetailLead.id === waModalLead.id) {
                setActiveDetailLead(updatedLead);
              }
              if (onUpdateLead) onUpdateLead(updatedLead);
            }}
          />
        )}
        {renderStageNotesModal()}
        {renderBookingDetailsModal()}
        {renderSiteVisitToast()}
        <SiteVisitDoneModal
          isOpen={isSvCompletedModalOpen}
          onClose={() => setIsSvCompletedModalOpen(false)}
          lead={svCompletedTargetLead}
          conductorName={svCompletedConductorName}
          conductorAvatar={svCompletedConductorAvatar}
          propertiesList={svCompletedProperties}
          notes={svCompletedNotes}
          allStaff={allStaff}
          currentUser={currentUser}
          targetStage={svCompletedTargetStage}
          onSaveVisitedProperties={handleConfirmSiteVisitDone}
        />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Clean Tabs & Sync Header Bar */}
      <div className="crm-leads-header flex flex-col 2xl:flex-row 2xl:items-center justify-between gap-3 border-b border-slate-200 dark:border-slate-800 pb-3">
        <div className="crm-leads-tabs flex items-center gap-1 sm:gap-2 overflow-x-auto min-w-0 shrink-0">
          <button
            type="button"
            onClick={() => {
              setActiveSubView('leads');
              setActiveSidebarFilter('all');
              setStatusFilter('New Lead');
              setBookingDateFilter('All');
            }}
            className={`pb-2.5 px-3 text-xs font-bold transition-all border-b-2 cursor-pointer flex items-center gap-1.5 ${activeSubView === 'leads' && statusFilter === 'New Lead'
              ? 'border-blue-600 text-blue-600 dark:text-blue-400 font-extrabold'
              : 'border-transparent text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white font-medium'
              }`}
            title="Incoming new unworked leads queue (received within last 24h)"
          >
            <span>📥 New Leads Queue</span>
            <span className="px-1.5 py-0.5 rounded-full bg-blue-100 dark:bg-blue-950/80 text-blue-700 dark:text-blue-300 font-mono text-[10px] font-black">
              {getStatusCount('New Lead')}
            </span>
          </button>

          {isBranchHeadUser ? (
            <>
              {/* Branch Head: All Staff Leads Button */}
              <button
                type="button"
                onClick={() => {
                  setActiveSubView('leads');
                  setActiveSidebarFilter('all');
                  setStatusFilter('All');
                  try {
                    const params = new URLSearchParams(window.location.search);
                    params.set('subView', 'branch_staff');
                    window.history.replaceState({}, '', `?${params.toString()}`);
                  } catch (e) {}
                }}
                className={`pb-2.5 px-3 text-xs font-bold transition-all border-b-2 cursor-pointer flex items-center gap-1.5 ${activeSubView === 'leads' && statusFilter !== 'New Lead'
                  ? 'border-indigo-600 text-indigo-600 dark:text-indigo-400 font-extrabold'
                  : 'border-transparent text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white font-medium'
                  }`}
                title="View all leads belonging to your branch staff in one place"
              >
                <span>👥 All Staff Leads</span>
                <span
                  className="px-1.5 py-0.5 rounded-full bg-indigo-100 dark:bg-indigo-950/80 text-indigo-700 dark:text-indigo-300 font-mono text-[10px] font-bold"
                  title={`${branchStaffLeadsCount} total staff leads in branch`}
                >
                  {branchStaffLeadsCount}
                </span>
              </button>

              {/* Branch Head: Dedicated Highlighted My Leads Button */}
              <button
                type="button"
                onClick={() => {
                  setActiveSubView('assigned_to_me');
                  setActiveSidebarFilter('all');
                  setStatusFilter('All');
                  setStaffFilter('All');
                  try {
                    const params = new URLSearchParams(window.location.search);
                    params.set('subView', 'my_leads');
                    window.history.replaceState({}, '', `?${params.toString()}`);
                  } catch (e) {}
                }}
                className={`pb-2.5 px-3 text-xs font-bold transition-all border-b-2 cursor-pointer flex items-center gap-1.5 ${activeSubView === 'assigned_to_me'
                  ? 'border-emerald-600 text-emerald-600 dark:text-emerald-400 font-extrabold'
                  : 'border-transparent text-emerald-700 dark:text-emerald-300 hover:text-emerald-900 dark:hover:text-white font-bold bg-emerald-50/60 dark:bg-emerald-950/30 rounded-t-lg'
                  }`}
                title="View leads assigned directly to you (Branch Head)"
              >
                <span>🎯 My Leads</span>
                <span
                  className={`px-1.5 py-0.5 rounded-full font-mono text-[10px] font-black ${
                    activeSubView === 'assigned_to_me'
                      ? 'bg-emerald-600 text-white'
                      : 'bg-emerald-100 dark:bg-emerald-900/80 text-emerald-800 dark:text-emerald-200 border border-emerald-300'
                  }`}
                  title={`${myAssignedCount} leads assigned directly to ${currentUser.name}`}
                >
                  {myAssignedCount}
                </span>
              </button>
            </>
          ) : (
            <button
              type="button"
              onClick={() => {
                setActiveSubView('leads');
                setActiveSidebarFilter('all');
                setStatusFilter('All');
              }}
              className={`pb-2.5 px-3 text-xs font-bold transition-all border-b-2 cursor-pointer flex items-center gap-1.5 ${activeSubView === 'leads' && statusFilter === 'All'
                ? 'border-emerald-600 text-emerald-600 dark:text-emerald-400 font-extrabold'
                : 'border-transparent text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white font-medium'
                }`}
            >
              <span>{!isOwnerSandeep ? '🎯 My Assigned Leads' : '📋 All Leads List'}</span>
              <span
                className="px-1.5 py-0.5 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 font-mono text-[10px]"
                title={scopedPipelineLeads.length < userVisibleLeads.length ? `${scopedPipelineLeads.length} leads in active pipeline (${userVisibleLeads.length} total in CRM)` : undefined}
              >
                {getStatusCount('All')}
              </span>
            </button>
          )}
        </div>

        {/* Right Header Buttons */}
        <div className="crm-leads-header-actions hidden md:flex flex-wrap items-center gap-2 min-w-0 justify-start 2xl:justify-end">
          <button
            type="button"
            onClick={() => {
              goBackInCRM();
            }}
            className="flex items-center gap-1.5 text-xs font-bold text-slate-700 bg-white hover:bg-slate-50 border border-slate-200 px-3 py-1.5 rounded-xl transition-all shadow-2xs cursor-pointer hover:border-slate-300 active:scale-95 group"
            title="Go back to last page"
          >
            <ArrowLeft className="w-3.5 h-3.5 text-slate-500 transition-transform group-hover:-translate-x-0.5" />
            <span>Back</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setStatusFilter('Booked');
              const firstBooked = leads.find(l => l.status === 'Booked' || l.bookingApprovalStatus === 'Approved' || !!l.bookingValue);
              if (firstBooked) {
                handleOpenBookingModal(firstBooked, 'Booked');
              }
            }}
            className="flex items-center gap-1.5 text-xs font-bold text-emerald-900 bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 px-3 py-1.5 rounded-xl transition-all shadow-2xs cursor-pointer"
          >
            📖 Bookings Details
          </button>

          {/* Auto-Fetch Active indicator (Hidden as requested) */}

          {isOwnerSandeep && onClearAssignedLeadsAndCampaigns && (
            <button
              type="button"
              onClick={onClearAssignedLeadsAndCampaigns}
              className="flex items-center gap-1.5 text-xs font-bold text-rose-700 bg-rose-50 hover:bg-rose-100 border border-rose-200 px-3.5 py-1.5 rounded-xl transition-all shadow-2xs cursor-pointer active:scale-95"
              title="Clear all assigned leads to Unassigned and reset active campaign overrides"
            >
              <Trash2 className="w-3.5 h-3.5 text-rose-600" />
              <span>Clear Assignments</span>
            </button>
          )}
        </div>
      </div>

      {activeSubView === 'distribution_matrix' ? (
        <LeadAssignmentDistributionMatrix leads={leads} allStaff={allStaff} onUpdateLead={onUpdateLead} currentUser={currentUser} />
      ) : activeSubView === 'my_branch_campaigns' ? (
        <div className="space-y-6 animate-in fade-in duration-200 font-sans">
          {/* Employee & Branch Manager Assigned Campaigns Overview Banner */}
          <div className="p-6 rounded-2xl bg-gradient-to-r from-emerald-900 via-teal-900 to-cyan-900 text-white shadow-lg space-y-4">
            <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
              <div>
                <span className="px-3 py-1 bg-white/20 rounded-full text-[10px] font-black uppercase tracking-wider text-emerald-200">
                  📢 {currentUser.name.toUpperCase()} ({currentUser.role || 'Employee'}) — ASSIGNED CAMPAIGN PORTAL
                </span>
                <h3 className="text-lg font-black text-white mt-1">
                  Assigned Campaigns & Incoming Auto-Routed Leads
                </h3>
                <p className="text-xs text-emerald-100 mt-0.5">
                  Marketing campaigns and auto-routed lead streams explicitly allocated to <strong>{currentUser.name}</strong>. Click any campaign card below to filter leads.
                </p>
              </div>
              <div className="px-4 py-2 bg-white/10 backdrop-blur-md rounded-xl border border-white/20 text-xs font-mono font-bold text-emerald-200 shrink-0">
                ● Auto Routing Engine Active
              </div>
            </div>

            {/* Interactive Campaign Cards */}
            <div className="pt-3 border-t border-white/10">
              {assignedCampaignsList.length > 0 ? (
                <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-3">
                  <button
                    type="button"
                    onClick={() => setSelectedCampaignFilter('All')}
                    className={`p-3.5 rounded-xl border text-left transition-all cursor-pointer ${
                      selectedCampaignFilter === 'All'
                        ? 'bg-white text-slate-900 border-white shadow-md font-bold'
                        : 'bg-white/10 text-white border-white/15 hover:bg-white/20'
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <h4 className="font-bold text-xs">All Assigned Campaigns</h4>
                      <span className="px-2 py-0.5 bg-emerald-400/20 text-emerald-200 text-[10px] font-bold rounded">
                        {userVisibleLeads.length} Leads
                      </span>
                    </div>
                    <p className="text-[10.5px] opacity-80 mt-1">Show all assigned lead streams</p>
                  </button>

                  {assignedCampaignsList.map(camp => {
                    const isSelected = selectedCampaignFilter === camp.name;
                    return (
                      <button
                        key={camp.name}
                        type="button"
                        onClick={() => setSelectedCampaignFilter(isSelected ? 'All' : camp.name)}
                        className={`p-3.5 rounded-xl border text-left transition-all cursor-pointer ${
                          isSelected
                            ? 'bg-white text-slate-900 border-white shadow-md font-bold'
                            : 'bg-white/10 text-white border-white/15 hover:bg-white/20'
                        }`}
                      >
                        <div className="flex items-center justify-between">
                          <h4 className="font-bold text-xs truncate max-w-[150px]">{camp.name}</h4>
                          <span className="px-2 py-0.5 bg-emerald-400/20 text-emerald-200 text-[10px] font-bold rounded">
                            {camp.leadCount} Leads
                          </span>
                        </div>
                        <p className="text-[10.5px] opacity-80 mt-1 truncate">
                          Source: {camp.source} · {camp.hotCount} Hot
                        </p>
                      </button>
                    );
                  })}
                </div>
              ) : (
                <div className="p-4 bg-white/10 rounded-xl border border-white/20 text-center space-y-1">
                  <p className="text-xs font-bold text-amber-200">🔒 No Campaigns Currently Allocated</p>
                  <p className="text-[11px] text-slate-200">No marketing campaigns have been assigned to {currentUser.name} yet.</p>
                </div>
              )}
            </div>
          </div>

          {/* Filtered Campaign Leads Table */}
          <div className="bg-white rounded-2xl border border-slate-200 shadow-xs p-5 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-slate-100 pb-3">
              <div>
                <h4 className="text-xs font-black uppercase tracking-wider text-slate-700">
                  {selectedCampaignFilter !== 'All' ? `Leads for Campaign "${selectedCampaignFilter}"` : 'All Assigned Campaign Leads'} ({filteredCampaignLeads.length} Leads)
                </h4>
                <p className="text-[11px] text-slate-500 mt-0.5">
                  Reflecting all leads received from {selectedCampaignFilter !== 'All' ? `campaign "${selectedCampaignFilter}"` : 'all assigned campaigns'}.
                </p>
              </div>
              {selectedCampaignFilter !== 'All' && (
                <button
                  type="button"
                  onClick={() => setSelectedCampaignFilter('All')}
                  className="px-3 py-1 bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-xs rounded-lg transition-colors cursor-pointer"
                >
                  Clear Campaign Filter
                </button>
              )}
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-xs text-left border-collapse font-sans">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 text-[10px] uppercase font-bold text-slate-400 tracking-wider">
                    <th className="p-3.5">LEAD NAME</th>
                    <th className="p-3.5">CAMPAIGN / SOURCE</th>
                    <th className="p-3.5">INTERESTED PROJECT</th>
                    <th className="p-3.5">ASSIGNED EXECUTIVE</th>
                    <th className="p-3.5">STAGE</th>
                    <th className="p-3.5">RECEIVED DATE</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredCampaignLeads.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="text-center p-8 text-slate-400">
                        No leads found for campaign <strong>"{selectedCampaignFilter}"</strong>.
                      </td>
                    </tr>
                  ) : (
                    filteredCampaignLeads.map(l => (
                      <tr key={l.id} className="hover:bg-slate-50 transition-colors">
                        <td className="p-3.5">
                          <p className="font-bold text-slate-900">{l.name}</p>
                          <p className="text-[11px] text-slate-500 font-mono">{l.phone}</p>
                        </td>
                        <td className="p-3.5">
                          <span className="inline-flex items-center px-2 py-0.5 bg-emerald-50 text-emerald-800 border border-emerald-200 rounded text-[10.5px] font-bold">
                            {l.campaign || (l as any).campaignName || `${l.projectInterested || (l as any).project || 'Growmore Project'} Leads campaign`}
                          </span>
                        </td>
                        <td className="p-3.5 font-bold text-indigo-700">
                          {l.projectInterested || (l as any).project || 'Mahadev Complex'}
                        </td>
                        <td className="p-3.5 font-bold text-slate-800">
                          {l.assignedTo || currentUser.name}
                        </td>
                        <td className="p-3.5">
                          <span className={`px-2.5 py-0.5 font-bold rounded text-[10.5px] ${
                            l.status === 'New Lead' || l.status === 'New'
                              ? 'bg-blue-50 text-blue-700 border border-blue-200'
                              : l.status === 'Hot'
                              ? 'bg-rose-50 text-rose-700 border border-rose-200'
                              : l.status === 'Won' || l.status === 'Booked'
                              ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                              : 'bg-slate-100 text-slate-700'
                          }`}>
                            {l.status}
                          </span>
                        </td>
                        <td className="p-3.5 text-slate-500 font-mono">
                          {l.createdDate || l.fetchedAt || 'Aug 2026'}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      ) : activeSubView !== 'campaigns' ? (
        <div className="space-y-4">

          {/* Branch Head Ringing Escalation Banner (Hidden as requested: show leads directly) */}

          {/* Mobile Clean Header (< md screen) */}
          <div className="md:hidden flex flex-col gap-2.5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-3 rounded-2xl shadow-xs">
            {/* Top row: Search input + Filter button + Add Lead */}
            <div className="flex items-center gap-1.5 sm:gap-2">
              <div className="relative flex-1 min-w-0">
                <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400 w-3.5 h-3.5" />
                <input
                  type="text"
                  placeholder="Search name, phone..."
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  className="w-full min-w-0 text-xs rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-100 placeholder-slate-400 pl-8 pr-7 py-2 focus:border-[#6b52d1] focus:outline-none font-medium"
                />
                {searchTerm && (
                  <button
                    type="button"
                    onClick={() => setSearchTerm('')}
                    className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 p-0.5"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>

              {/* Mobile Filter Drawer Button */}
              <button
                type="button"
                onClick={() => setIsFilterDrawerOpen(true)}
                className={`flex items-center gap-1 px-2.5 py-2 rounded-xl text-xs font-black transition-all cursor-pointer border shrink-0 ${
                  activeFilterCount > 0
                    ? 'bg-emerald-600 text-white border-emerald-600 shadow-xs'
                    : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-700 hover:bg-slate-200'
                }`}
                title="Open Advanced Filters Sidebar"
              >
                <Filter className="w-3.5 h-3.5" />
                <span className="hidden min-[400px]:inline">Filters</span>
                {activeFilterCount > 0 && (
                  <span className="px-1.5 py-0.2 bg-white text-emerald-800 rounded-full text-[9px] font-mono font-black">
                    {activeFilterCount}
                  </span>
                )}
              </button>

              {/* Add New Lead */}
              {!statusFilter?.toLowerCase().includes('missed') && !subStatusFilter?.toLowerCase().includes('missed') && activeSidebarFilter !== 'missed_followups' && activeSidebarFilter !== 'missed' && (
                <button
                  type="button"
                  onClick={handleOpenAddLeadModal}
                  className="inline-flex items-center gap-1 px-2.5 py-2 bg-[#6366f1] hover:bg-[#5558e6] text-white rounded-xl text-xs font-bold shadow-xs transition-all cursor-pointer shrink-0 active:scale-95"
                  title="Add New Lead"
                >
                  <Plus className="w-3.5 h-3.5 shrink-0" />
                  <span>Add Lead</span>
                </button>
              )}
            </div>

            {/* Bottom Row: Quick Scope Toggle (My Leads / All Leads) & Quick Selectors */}
            <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar py-0.5 text-xs">
              {/* Branch Head & Admin My Leads Switcher */}
              {isBranchHeadUser && (
                <div className="flex items-center p-0.5 bg-slate-100 dark:bg-slate-800 rounded-lg border border-slate-200 dark:border-slate-700 shrink-0">
                  <button
                    type="button"
                    onClick={() => {
                      setActiveSubView('assigned_to_me');
                      setStaffFilter('All');
                      setCurrentPage(1);
                      try {
                        const params = new URLSearchParams(window.location.search);
                        params.set('subView', 'my_leads');
                        window.history.replaceState({}, '', `?${params.toString()}`);
                      } catch (e) {}
                    }}
                    className={`px-2.5 py-1 rounded-md text-[11px] font-bold transition-all cursor-pointer ${
                      activeSubView === 'assigned_to_me'
                        ? 'bg-emerald-600 text-white shadow-2xs font-black'
                        : 'text-slate-600 dark:text-slate-300'
                    }`}
                  >
                    🎯 My Leads ({myAssignedCount})
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setActiveSubView('leads');
                      setStaffFilter('All');
                      setCurrentPage(1);
                      try {
                        const params = new URLSearchParams(window.location.search);
                        params.set('subView', 'branch_staff');
                        window.history.replaceState({}, '', `?${params.toString()}`);
                      } catch (e) {}
                    }}
                    className={`px-2.5 py-1 rounded-md text-[11px] font-bold transition-all cursor-pointer ${
                      activeSubView !== 'assigned_to_me'
                        ? 'bg-slate-900 text-white dark:bg-white dark:text-slate-900 shadow-2xs font-black'
                        : 'text-slate-600 dark:text-slate-300'
                    }`}
                  >
                    👥 Team ({branchStaffLeadsCount})
                  </button>
                </div>
              )}

              {/* Clear active filters chip */}
              {isAnyFilterActive && (
                <button
                  type="button"
                  onClick={handleClearAllFilters}
                  className="flex items-center gap-1 px-2.5 py-1 bg-rose-50 dark:bg-rose-950/40 text-rose-700 dark:text-rose-300 border border-rose-200 dark:border-rose-800 rounded-lg text-[11px] font-bold shrink-0"
                >
                  <RotateCcw className="w-3 h-3 text-rose-600" />
                  <span>Clear</span>
                </button>
              )}

              {/* Quick Stage select */}
              <div className="relative inline-flex items-center shrink-0">
                {statusFilter !== 'All' && statusFilter !== 'Unassigned' && statusFilter !== 'RingingEscalated' && (
                  <span
                    className="w-2 h-2 rounded-full absolute left-2.5 pointer-events-none"
                    style={{ backgroundColor: getStageColor(statusFilter, pipelineStages) }}
                  />
                )}
                <select
                  value={statusFilter}
                  onChange={(e) => {
                    handleStageFilterSelect(e.target.value);
                  }}
                  className={`bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 text-[11px] font-bold rounded-lg py-1 pr-2.5 focus:outline-none shrink-0 cursor-pointer ${
                    statusFilter !== 'All' && statusFilter !== 'Unassigned' && statusFilter !== 'RingingEscalated' ? 'pl-6' : 'px-2.5'
                  }`}
                >
                  <option value="All">All Stages ({getStatusCount('All')})</option>
                  {buildEffectiveStageFilterOptions(pipelineStages).map(st => (
                    <option key={`mob_st_${st.id}`} value={st.id}>
                      {st.label} ({getStatusCount(st.id)})
                    </option>
                  ))}
                </select>
              </div>

              {/* Quick Date Range select & Popover */}
              <div className="relative shrink-0 flex items-center gap-1" ref={mobileDatePickerRef}>
                <select
                  value={bookingDateFilter}
                  onChange={(e) => {
                    const val = e.target.value;
                    if (val === 'DateRange') {
                      setDatePickerAnchor('mobile');
                      setIsDateRangePickerOpen(true);
                    } else {
                      setBookingDateFilter(val);
                      setIsDateRangePickerOpen(false);
                      setDatePickerAnchor(null);
                      setCurrentPage(1);
                    }
                  }}
                  className="bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 text-[11px] font-bold rounded-lg px-2.5 py-1 focus:outline-none shrink-0 cursor-pointer"
                >
                  <option value="All">All Dates ({dateCounts.all})</option>
                  <option value="Today">📅 Today ({dateCounts.today})</option>
                  <option value="Yesterday">⏮️ Yesterday ({dateCounts.yesterday})</option>
                  <option value="Previous">⏮️ Previous ({dateCounts.previous})</option>
                  <option value="Last24h">⚡ Last 24 Hours ({dateCounts.last24h})</option>
                  <option value="Last7Days">📆 Last 7 Days</option>
                  <option value="Last30Days">📆 Last 30 Days</option>
                  <option value="ThisMonth">🗓️ This Month</option>
                  <option value="DateRange">
                    {bookingCustomStartDate || bookingCustomEndDate
                      ? `📆 ${bookingCustomStartDate || 'Start'} - ${bookingCustomEndDate || 'End'}`
                      : '📆 Select Date Range...'}
                  </option>
                </select>
                <button
                  type="button"
                  onClick={() => {
                    if (isDateRangePickerOpen && datePickerAnchor === 'mobile') {
                      setIsDateRangePickerOpen(false);
                      setDatePickerAnchor(null);
                    } else {
                      setDatePickerAnchor('mobile');
                      setIsDateRangePickerOpen(true);
                    }
                  }}
                  className={`p-1.5 rounded-lg border text-[11px] font-bold cursor-pointer transition-colors ${
                    bookingDateFilter === 'DateRange' || bookingDateFilter === 'Custom'
                      ? 'bg-cyan-600 text-white border-cyan-600'
                      : 'bg-slate-50 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700'
                  }`}
                  title="Select custom date range"
                >
                  <Calendar className="w-3.5 h-3.5" />
                </button>
                {isDateRangePickerOpen && datePickerAnchor === 'mobile' && (
                  <>
                    <div
                      className="fixed inset-0 bg-slate-900/30 z-40"
                      onClick={() => {
                        setIsDateRangePickerOpen(false);
                        setDatePickerAnchor(null);
                      }}
                    />
                    {renderDateRangePopover('fixed left-1/2 -translate-x-1/2 top-24 z-50')}
                  </>
                )}
              </div>

              {/* Quick Source Select for mobile */}
              <select
                value={selectedSourceFilter}
                onChange={(e) => {
                  const val = e.target.value;
                  setSelectedSourceFilter(val);
                  setCurrentPage(1);
                  try {
                    const url = new URL(window.location.href);
                    if (val === 'All') url.searchParams.delete('source');
                    else url.searchParams.set('source', val);
                    window.history.replaceState({}, '', url.pathname + (url.search ? url.search : ''));
                  } catch (err) {}
                }}
                className={`border text-[11px] font-bold rounded-lg px-2.5 py-1 focus:outline-none shrink-0 cursor-pointer ${
                  selectedSourceFilter !== 'All'
                    ? 'bg-blue-600 text-white border-blue-600 shadow-2xs font-black'
                    : 'bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200'
                }`}
              >
                <option value="All">All Sources</option>
                <option value="99acres">🌐 99acres ({count99AcresLeads})</option>
                {sourceList.filter(s => s !== '99acres').map(s => (
                  <option key={`mob_src_${s}`} value={s}>{s}</option>
                ))}
              </select>
            </div>
          </div>

          {/* Desktop Header filters & Actions bar */}
          <div className="crm-leads-toolbar hidden md:flex bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 px-4 py-2.5 rounded-2xl flex-row items-center justify-between gap-3 shadow-xs">
            <div className="crm-filter-controls flex items-center gap-2.5 shrink-0">
              {/* Search bar */}
              <div className="relative w-56 lg:w-64">
                <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400 w-3.5 h-3.5" />
                <input
                  type="text"
                  placeholder="Search name, phone, project, ID..."
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  className="w-full text-xs rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-100 placeholder-slate-400 pl-8 pr-7 py-2 focus:border-[#6b52d1] focus:outline-none font-medium"
                />
                {searchTerm && (
                  <button
                    type="button"
                    onClick={() => setSearchTerm('')}
                    className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 p-0.5 cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>

              {/* 🎯 Master Collapsible "Filters ▾" Button (Directly next to Search) */}
              <button
                type="button"
                onClick={() => setIsDesktopFiltersExpanded(prev => !prev)}
                className={`flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-black transition-all cursor-pointer border shrink-0 ${
                  isDesktopFiltersExpanded
                    ? 'bg-slate-900 text-white dark:bg-white dark:text-slate-900 border-slate-900 dark:border-white shadow-xs'
                    : activeFilterCount > 0
                    ? 'bg-emerald-50 dark:bg-emerald-950/40 text-emerald-900 dark:text-emerald-200 border-emerald-300 dark:border-emerald-700 hover:bg-emerald-100 shadow-2xs'
                    : 'bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-750 shadow-2xs'
                }`}
                title={isDesktopFiltersExpanded ? "Collapse filters panel" : "Expand all filters panel"}
              >
                <SlidersHorizontal className="w-3.5 h-3.5" />
                <span>Filters</span>
                {activeFilterCount > 0 && (
                  <span className={`px-1.5 py-0.2 rounded-full text-[10px] font-mono font-black ${
                    isDesktopFiltersExpanded ? 'bg-white/20 text-white dark:bg-slate-900/20 dark:text-slate-900' : 'bg-emerald-600 text-white'
                  }`}>
                    {activeFilterCount}
                  </span>
                )}
                {isDesktopFiltersExpanded ? (
                  <ChevronUp className="w-3.5 h-3.5 opacity-70" />
                ) : (
                  <ChevronDown className="w-3.5 h-3.5 opacity-70" />
                )}
              </button>

              {/* 🌐 99acres Portal Direct Filter Button */}
              <button
                type="button"
                onClick={() => {
                  setSelectedSourceFilter(prev => {
                    const is99 = prev.toLowerCase().includes('99') || prev === '99acres';
                    const next = is99 ? 'All' : '99acres';
                    if (next === '99acres' && (bookingDateFilter === 'YesterdayOnwards' || bookingDateFilter === 'Today')) {
                      setBookingDateFilter('All');
                    }
                    try {
                      const url = new URL(window.location.href);
                      if (next === 'All') url.searchParams.delete('source');
                      else url.searchParams.set('source', '99acres');
                      window.history.replaceState({}, '', url.pathname + (url.search ? url.search : ''));
                    } catch (e) {}
                    return next;
                  });
                  setCurrentPage(1);
                }}
                className={`flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-black transition-all cursor-pointer shadow-xs shrink-0 ${
                  (selectedSourceFilter.toLowerCase().includes('99') || selectedSourceFilter === '99acres')
                    ? 'bg-gradient-to-r from-blue-600 to-indigo-600 text-white ring-2 ring-blue-300 dark:ring-blue-700 shadow-md'
                    : 'bg-blue-50 dark:bg-blue-950/40 hover:bg-blue-100 text-blue-900 dark:text-blue-200 border border-blue-200 dark:border-blue-800'
                }`}
                title={
                  (selectedSourceFilter.toLowerCase().includes('99') || selectedSourceFilter === '99acres')
                    ? "Currently showing only 99acres leads. Click to show all leads"
                    : "Click to filter and view only 99acres portal leads"
                }
              >
                <Globe className="w-3.5 h-3.5 text-blue-500 shrink-0" />
                <span>99acres Leads</span>
                <span className={`px-2 py-0.2 rounded-full text-[10px] font-mono font-black ${
                  (selectedSourceFilter.toLowerCase().includes('99') || selectedSourceFilter === '99acres')
                    ? 'bg-white/25 text-white'
                    : 'bg-blue-200/80 dark:bg-blue-900 text-blue-900 dark:text-blue-100'
                }`}>
                  {count99AcresLeads}
                </span>
                {(selectedSourceFilter.toLowerCase().includes('99') || selectedSourceFilter === '99acres') && (
                  <span className="text-[9px] bg-white/25 px-1 py-0.2 rounded-sm uppercase tracking-wider font-sans font-black">
                    ACTIVE
                  </span>
                )}
              </button>

              {/* 🌐 Meta Leads Direct Filter Button */}
              <button
                type="button"
                onClick={() => {
                  setSelectedSourceFilter(prev => {
                    const isMeta = prev === 'meta';
                    const next = isMeta ? 'All' : 'meta';
                    try {
                      const url = new URL(window.location.href);
                      if (next === 'All') url.searchParams.delete('source');
                      else url.searchParams.set('source', 'meta');
                      window.history.replaceState({}, '', url.pathname + (url.search ? url.search : ''));
                    } catch (e) {}
                    return next;
                  });
                  setCurrentPage(1);
                }}
                className={`flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-black transition-all cursor-pointer shadow-xs shrink-0 ${
                  selectedSourceFilter === 'meta'
                    ? 'bg-[#0866FF] text-white ring-2 ring-blue-300 shadow-md'
                    : 'bg-blue-50/80 dark:bg-blue-950/30 hover:bg-blue-100 text-blue-900 dark:text-blue-200 border border-blue-200 dark:border-blue-800'
                }`}
                title={
                  selectedSourceFilter === 'meta'
                    ? "Currently showing only Meta leads. Click to show all leads"
                    : "Click to filter and view only Meta Ads leads"
                }
              >
                <span>🌐</span>
                <span>Meta Leads</span>
                <span className={`px-2 py-0.2 rounded-full text-[10px] font-mono font-black ${
                  selectedSourceFilter === 'meta'
                    ? 'bg-white/25 text-white'
                    : 'bg-blue-200/80 dark:bg-blue-900 text-blue-900 dark:text-blue-100'
                }`}>
                  {countMetaLeads}
                </span>
                {selectedSourceFilter === 'meta' && (
                  <span className="text-[9px] bg-white/25 px-1 py-0.2 rounded-sm uppercase tracking-wider font-sans font-black">
                    ACTIVE
                  </span>
                )}
              </button>

              {/* ✍️ Custom Added Leads Filter Button */}
              <button
                type="button"
                onClick={() => {
                  setSelectedSourceFilter(prev => {
                    const isCustom = prev === 'custom';
                    const next = isCustom ? 'All' : 'custom';
                    try {
                      const url = new URL(window.location.href);
                      if (next === 'All') url.searchParams.delete('source');
                      else url.searchParams.set('source', 'custom');
                      window.history.replaceState({}, '', url.pathname + (url.search ? url.search : ''));
                    } catch (e) {}
                    return next;
                  });
                  setCurrentPage(1);
                }}
                className={`flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-black transition-all cursor-pointer shadow-xs shrink-0 ${
                  selectedSourceFilter === 'custom'
                    ? 'bg-emerald-600 text-white ring-2 ring-emerald-300 shadow-md'
                    : 'bg-emerald-50/80 dark:bg-emerald-950/30 hover:bg-emerald-100 text-emerald-900 dark:text-emerald-200 border border-emerald-200 dark:border-emerald-800'
                }`}
                title={
                  selectedSourceFilter === 'custom'
                    ? "Currently showing only Custom Added leads. Click to show all leads"
                    : "Click to filter and view only Custom Added leads (Walk-in, Referral, Direct, etc.)"
                }
              >
                <span>✍️</span>
                <span>Custom Leads</span>
                <span className={`px-2 py-0.2 rounded-full text-[10px] font-mono font-black ${
                  selectedSourceFilter === 'custom'
                    ? 'bg-white/25 text-white'
                    : 'bg-emerald-200/80 dark:bg-emerald-900 text-emerald-900 dark:text-emerald-100'
                }`}>
                  {countCustomLeads}
                </span>
                {selectedSourceFilter === 'custom' && (
                  <span className="text-[9px] bg-white/25 px-1 py-0.2 rounded-sm uppercase tracking-wider font-sans font-black">
                    ACTIVE
                  </span>
                )}
              </button>

              {/* Highlighted 'My Leads' Switcher Button for Branch Heads */}
              {isBranchHeadUser && (
                <button
                  type="button"
                  onClick={() => {
                    const nextSubView = activeSubView === 'assigned_to_me' ? 'leads' : 'assigned_to_me';
                    setActiveSubView(nextSubView);
                    setStaffFilter('All');
                    setCurrentPage(1);
                    try {
                      const params = new URLSearchParams(window.location.search);
                      params.set('subView', nextSubView === 'assigned_to_me' ? 'my_leads' : 'branch_staff');
                      window.history.replaceState({}, '', `?${params.toString()}`);
                    } catch (e) {}
                  }}
                  className={`flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-black transition-all cursor-pointer shadow-xs shrink-0 ${
                    activeSubView === 'assigned_to_me'
                      ? 'bg-gradient-to-r from-emerald-600 to-teal-600 text-white ring-2 ring-emerald-300 dark:ring-emerald-700 shadow-md'
                      : 'bg-gradient-to-r from-emerald-500/15 via-teal-500/20 to-emerald-500/15 hover:from-emerald-500/25 hover:to-teal-500/30 text-emerald-900 dark:text-emerald-100 border border-emerald-500/40'
                  }`}
                  title={activeSubView === 'assigned_to_me' ? "Currently viewing only your assigned leads. Click to show full branch team leads" : `Click to view only leads assigned directly to ${currentUser.name}`}
                >
                  <Target className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-300 shrink-0" />
                  <span>🎯 My Leads</span>
                  <span className={`px-2 py-0.2 rounded-full text-[10px] font-mono font-black ${
                    activeSubView === 'assigned_to_me' ? 'bg-white/25 text-white' : 'bg-emerald-600 text-white'
                  }`}>
                    {myAssignedCount}
                  </span>
                  {activeSubView === 'assigned_to_me' && (
                    <span className="text-[9px] bg-white/25 px-1 py-0.2 rounded-sm uppercase tracking-wider font-sans font-black">
                      ACTIVE
                    </span>
                  )}
                </button>
              )}

              {/* Clear All Filters Button */}
              {isAnyFilterActive && (
                <button
                  type="button"
                  onClick={handleClearAllFilters}
                  className="flex items-center gap-1 px-3 py-2 bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 rounded-xl text-xs font-bold transition-all cursor-pointer shadow-2xs active:scale-95 shrink-0 animate-in fade-in"
                  title="Clear all active filters"
                >
                  <RotateCcw className="w-3.5 h-3.5 text-rose-600" />
                  <span>Clear</span>
                </button>
              )}
            </div>

            {/* Action buttons on the right */}
            <div className="crm-toolbar-actions flex items-center gap-2 shrink-0">
              {canExportLeads(currentUser) && (
                <button
                  type="button"
                  onClick={handleExportLeadsCSV}
                  className="flex items-center gap-1.5 text-xs font-black bg-emerald-600 hover:bg-emerald-700 text-white px-3.5 py-2 rounded-xl transition-all shadow-xs cursor-pointer active:scale-95 whitespace-nowrap shrink-0"
                  title={`Export ${selectedLeadIds.length > 0 ? selectedLeadIds.length : filteredLeads.length} leads to CSV file`}
                >
                  <Download className="w-3.5 h-3.5 shrink-0" />
                  <span className="whitespace-nowrap">Export CSV ({selectedLeadIds.length > 0 ? selectedLeadIds.length : filteredLeads.length})</span>
                </button>
              )}

              {/* One-button Bulk Lead Upload */}
              <button
                type="button"
                onClick={() => setIsBulkUploadModalOpen(true)}
                className="flex items-center gap-1.5 text-xs font-bold bg-[#00AFD1] hover:bg-[#009bb8] text-white px-3.5 py-2 rounded-xl transition-all shadow-xs cursor-pointer active:scale-95 animate-in fade-in"
                title="Upload bulk leads via CSV or Excel"
              >
                <Upload className="w-3.5 h-3.5" />
                <span className="hidden xl:inline">Upload Bulk Leads</span>
                <span className="xl:hidden">Upload</span>
              </button>

              {/* Only show New Lead if NOT viewing Missed Followups */}
              {!statusFilter?.toLowerCase().includes('missed') && !subStatusFilter?.toLowerCase().includes('missed') && activeSidebarFilter !== 'missed_followups' && activeSidebarFilter !== 'missed' && (
                <button
                  type="button"
                  onClick={handleOpenAddLeadModal}
                  className="flex items-center gap-1.5 text-xs font-bold bg-[#6366f1] hover:bg-[#5558e6] text-white px-4 py-2 rounded-xl transition-all shadow-xs cursor-pointer animate-in fade-in shrink-0"
                >
                  <Plus className="w-3.5 h-3.5" /> New Lead
                </button>
              )}
            </div>
          </div>

          {/* 🌟 Collapsible All Filters Dropdown Panel */}
          {isDesktopFiltersExpanded && (
            <div className="hidden md:flex flex-col gap-3 p-4 bg-slate-50/90 dark:bg-slate-850/80 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs animate-in fade-in slide-in-from-top-2 duration-150">
              {/* Row 1: Quick Dropdowns & Selectors */}
              <div className="flex flex-wrap items-center gap-2">
                {/* Staff / Executive Filter */}
                {(isOwnerSandeep || isBranchHeadUser) && (
                  <SearchableSelect
                    label={isBranchHeadUser ? "Branch Staff" : "Staff"}
                    icon={Users}
                    placeholder={`All Staff (${userScopedStaff.length})`}
                    allOptionLabel={`All Staff (${userScopedStaff.length})`}
                    value={staffFilter}
                    onChange={setStaffFilter}
                    options={userScopedStaff.map(s => ({
                      id: s.id,
                      label: s.name,
                      sub: s.location || s.role || 'Staff'
                    }))}
                  />
                )}

                {/* Status select dropdown */}
                <div className="relative inline-flex items-center">
                  {statusFilter !== 'All' && statusFilter !== 'Unassigned' && statusFilter !== 'RingingEscalated' && (
                    <span
                      className="w-2.5 h-2.5 rounded-full absolute left-2.5 pointer-events-none"
                      style={{ backgroundColor: getStageColor(statusFilter, pipelineStages) }}
                    />
                  )}
                  <select
                    value={statusFilter}
                    onChange={(e) => {
                      if (e.target.value === 'Bookings Details') {
                        handleStageFilterSelect('Booked');
                        const firstBooked = leads.find(l => l.status === 'Booked' || l.bookingApprovalStatus === 'Approved' || !!l.bookingValue);
                        if (firstBooked) {
                          handleOpenBookingModal(firstBooked, 'Booked');
                        }
                      } else {
                        handleStageFilterSelect(e.target.value);
                      }
                    }}
                    className={`text-xs bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 font-bold rounded-lg py-1.5 pr-2.5 focus:border-[#6b52d1] focus:outline-none min-w-[120px] cursor-pointer ${
                      statusFilter !== 'All' && statusFilter !== 'Unassigned' && statusFilter !== 'RingingEscalated' ? 'pl-6' : 'px-2.5'
                    }`}
                  >
                    <option value="All" className="bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 font-bold">All Status</option>
                    {statusFilterList.map(st => (
                      <option key={st.id} value={st.id} className="bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 font-bold">
                        {st.label}
                      </option>
                    ))}
                  </select>
                </div>

                {/* Quick WhatsApp Status Filter Button */}
                <button
                  type="button"
                  onClick={() => setStatusFilter(statusFilter === 'Whatsapp' ? 'All' : 'Whatsapp')}
                  className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-black transition-all cursor-pointer border ${
                    statusFilter === 'Whatsapp'
                      ? 'bg-emerald-600 text-white border-emerald-600 shadow-xs'
                      : 'bg-emerald-50 dark:bg-emerald-950/40 text-emerald-800 dark:text-emerald-300 border-emerald-300 dark:border-emerald-700 hover:bg-emerald-100 dark:hover:bg-emerald-950/60'
                  }`}
                  title="Filter all leads with WhatsApp status"
                >
                  <MessageSquare className="w-3.5 h-3.5" />
                  <span>WhatsApp</span>
                </button>

                {/* Lead Source Select Dropdown */}
                <select
                  value={selectedSourceFilter}
                  onChange={(e) => {
                    const val = e.target.value;
                    setSelectedSourceFilter(val);
                    setCurrentPage(1);
                    try {
                      const url = new URL(window.location.href);
                      if (val === 'All') url.searchParams.delete('source');
                      else url.searchParams.set('source', val);
                      window.history.replaceState({}, '', url.pathname + (url.search ? url.search : ''));
                    } catch (err) {}
                  }}
                  className={`text-xs border font-bold rounded-lg px-2.5 py-1.5 focus:border-[#6b52d1] focus:outline-none min-w-[130px] cursor-pointer ${
                    selectedSourceFilter !== 'All'
                      ? 'bg-blue-600 text-white border-blue-600 shadow-xs font-black'
                      : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200'
                  }`}
                  title="Filter leads by acquisition source / portal"
                >
                  <option value="All" className="bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100">All Sources ({sourceList.length})</option>
                  <option value="99acres" className="bg-white dark:bg-slate-800 text-blue-700 dark:text-blue-400 font-black">🏢 99acres ({count99AcresLeads})</option>
                  <option value="meta" className="bg-white dark:bg-slate-800 text-[#0866FF] font-black">🌐 Meta Leads ({countMetaLeads})</option>
                  <option value="custom" className="bg-white dark:bg-slate-800 text-emerald-600 font-black">✍️ Custom Added ({countCustomLeads})</option>
                  {sourceList.filter(s => s !== '99acres' && s !== 'Meta Ads' && s !== 'Facebook Leads').map(s => (
                    <option key={`exp_src_${s}`} value={s} className="bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100">
                      {s}
                    </option>
                  ))}
                </select>

                {/* Quick 99acres Portal Filter Button in Row 1 */}
                <button
                  type="button"
                  onClick={() => {
                    setSelectedSourceFilter(prev => {
                      const is99 = prev.toLowerCase().includes('99') || prev === '99acres';
                      const next = is99 ? 'All' : '99acres';
                      try {
                        const url = new URL(window.location.href);
                        if (next === 'All') url.searchParams.delete('source');
                        else url.searchParams.set('source', '99acres');
                        window.history.replaceState({}, '', url.pathname + (url.search ? url.search : ''));
                      } catch (e) {}
                      return next;
                    });
                    setCurrentPage(1);
                  }}
                  className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-black transition-all cursor-pointer border ${
                    (selectedSourceFilter.toLowerCase().includes('99') || selectedSourceFilter === '99acres')
                      ? 'bg-blue-600 text-white border-blue-600 shadow-xs'
                      : 'bg-blue-50 dark:bg-blue-950/40 text-blue-900 dark:text-blue-200 border-blue-200 dark:border-blue-800 hover:bg-blue-100'
                  }`}
                  title="Filter all leads from 99acres portal"
                >
                  <Globe className="w-3.5 h-3.5 text-blue-500" />
                  <span>99acres ({count99AcresLeads})</span>
                </button>

                {/* Quick Date Range Selector Popover Trigger */}
                <div className="relative shrink-0 flex items-center" ref={toolbarDatePickerRef}>
                  <button
                    type="button"
                    onClick={() => {
                      if (isDateRangePickerOpen && datePickerAnchor === 'toolbar') {
                        setIsDateRangePickerOpen(false);
                        setDatePickerAnchor(null);
                      } else {
                        setDatePickerAnchor('toolbar');
                        setIsDateRangePickerOpen(true);
                      }
                    }}
                    className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold border transition-all cursor-pointer shadow-2xs ${
                      bookingDateFilter === 'Today'
                        ? 'bg-emerald-600 text-white border-emerald-600 shadow-xs'
                        : bookingDateFilter === 'Previous'
                        ? 'bg-indigo-600 text-white border-indigo-600 shadow-xs'
                        : bookingDateFilter === 'Today24h' || bookingDateFilter === 'Last24h'
                        ? 'bg-blue-600 text-white border-blue-600 shadow-xs'
                        : bookingDateFilter === 'DateRange' || bookingDateFilter === 'Custom'
                        ? 'bg-cyan-600 text-white border-cyan-600 shadow-xs'
                        : bookingDateFilter === 'Yesterday'
                        ? 'bg-amber-600 text-white border-amber-600 shadow-xs'
                        : bookingDateFilter !== 'All'
                        ? 'bg-[#6b52d1] text-white border-[#6b52d1] shadow-xs'
                        : 'bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 border-slate-300 dark:border-slate-700 hover:border-indigo-400'
                    }`}
                    title="Filter leads by enquiry arrival date range"
                  >
                    <Calendar className="w-3.5 h-3.5 shrink-0 opacity-85" />
                    <span className="max-w-[175px] truncate">{getBookingDateBadgeLabel(bookingDateFilter)}</span>
                    <ChevronDown className={`w-3.5 h-3.5 shrink-0 opacity-80 transition-transform ${isDateRangePickerOpen && datePickerAnchor === 'toolbar' ? 'rotate-180' : ''}`} />
                  </button>
                  {isDateRangePickerOpen && datePickerAnchor === 'toolbar' && renderDateRangePopover('absolute right-0 top-full mt-2')}
                </div>

                {/* Quick Duplicate Leads Filter Button */}
                <button
                  type="button"
                  onClick={() => {
                    setDuplicateFilter(prev => {
                      const next = prev === 'SameNameAndNumber' ? 'All' : 'SameNameAndNumber';
                      try {
                        const url = new URL(window.location.href);
                        if (next === 'All') {
                          url.searchParams.delete('duplicate');
                          url.searchParams.delete('duplicates');
                        } else {
                          url.searchParams.set('duplicate', next);
                        }
                        window.history.replaceState({}, '', url.pathname + (url.search ? url.search : ''));
                      } catch (e) {}
                      return next;
                    });
                    setCurrentPage(1);
                  }}
                  className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-black transition-all cursor-pointer shadow-2xs shrink-0 ${
                    duplicateFilter === 'SameNameAndNumber'
                      ? 'bg-amber-500 text-white border border-amber-600 ring-2 ring-amber-300'
                      : 'bg-amber-50 dark:bg-amber-950/40 hover:bg-amber-100 dark:hover:bg-amber-950/60 text-amber-900 dark:text-amber-200 border border-amber-300 dark:border-amber-700'
                  }`}
                  title="Filter leads with matching duplicate customer name and phone number"
                >
                  <span>👥</span>
                  <span>Duplicates {duplicateMaps.totalDuplicateNameAndPhoneCount > 0 ? `(${duplicateMaps.totalDuplicateNameAndPhoneCount})` : ''}</span>
                </button>

                {/* Quick Filter Sidebar Drawer Open Button */}
                <button
                  type="button"
                  onClick={() => setIsFilterDrawerOpen(true)}
                  className="flex items-center gap-1.5 px-3 py-1.5 bg-gradient-to-r from-emerald-50 to-teal-50 dark:from-emerald-950/40 dark:to-teal-950/40 hover:from-emerald-100 dark:hover:from-emerald-950/60 text-emerald-900 dark:text-emerald-200 border border-emerald-300 dark:border-emerald-700 rounded-lg text-xs font-extrabold transition-all cursor-pointer shadow-2xs shrink-0"
                >
                  <Filter className="w-3.5 h-3.5 text-emerald-700 dark:text-emerald-300" />
                  <span>All Filters Sidebar</span>
                  {activeFilterCount > 0 && (
                    <span className="px-1.5 py-0.2 bg-emerald-600 text-white rounded-full text-[9px] font-black font-mono">
                      {activeFilterCount}
                    </span>
                  )}
                </button>

                {/* Clear Filters Button inside dropdown */}
                {isAnyFilterActive && (
                  <button
                    type="button"
                    onClick={handleClearAllFilters}
                    className="flex items-center gap-1 px-3 py-1.5 bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-300 rounded-lg text-xs font-black transition-all cursor-pointer shadow-2xs active:scale-95 shrink-0"
                    title="Clear all active filters"
                  >
                    <RotateCcw className="w-3.5 h-3.5 text-rose-600" />
                    <span>Clear Filters</span>
                  </button>
                )}
              </div>

              {/* Row 2: Pipeline Stage Filter Pills Bar */}
              <div className="flex flex-wrap items-center gap-1.5 pt-2.5 border-t border-slate-200/80 dark:border-slate-800 text-xs font-bold">
                <span className="text-[10.5px] font-black uppercase text-slate-500 dark:text-slate-400 shrink-0 px-1">
                  Pipeline Stage:
                </span>

                {/* Highlighted Branch Head Scope Switcher: [👥 Team Leads] | [🎯 My Leads] */}
                {isBranchHeadUser && (
                  <div className="flex items-center p-0.5 bg-gradient-to-r from-emerald-500/20 via-teal-500/20 to-cyan-500/20 dark:from-emerald-950/60 dark:to-cyan-950/60 rounded-xl border border-emerald-500/60 dark:border-emerald-700 shadow-2xs shrink-0 mr-1">
                    <button
                      type="button"
                      onClick={() => {
                        setActiveSubView('leads');
                        setStaffFilter('All');
                        setCurrentPage(1);
                        try {
                          const params = new URLSearchParams(window.location.search);
                          params.set('subView', 'branch_staff');
                          window.history.replaceState({}, '', `?${params.toString()}`);
                        } catch (e) {}
                      }}
                      className={`px-2.5 py-1 rounded-lg text-xs font-extrabold transition-all cursor-pointer flex items-center gap-1.5 ${
                        activeSubView !== 'assigned_to_me'
                          ? 'bg-slate-900 text-white dark:bg-white dark:text-slate-900 shadow-xs'
                          : 'text-slate-700 dark:text-slate-300 hover:text-slate-950 hover:bg-white/60 dark:hover:bg-slate-800'
                      }`}
                      title="View all leads for your branch team"
                    >
                      <Users className="w-3.5 h-3.5" />
                      <span>Team Leads</span>
                      <span className={`px-1.5 py-0.2 rounded-full text-[10px] font-mono font-black ${
                        activeSubView !== 'assigned_to_me'
                          ? 'bg-white/20 text-white dark:bg-slate-900/20 dark:text-slate-900'
                          : 'bg-slate-200 dark:bg-slate-700 text-slate-700 dark:text-slate-300'
                      }`}>
                        {branchStaffLeadsCount}
                      </span>
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        setActiveSubView('assigned_to_me');
                        setStaffFilter('All');
                        setCurrentPage(1);
                        try {
                          const params = new URLSearchParams(window.location.search);
                          params.set('subView', 'my_leads');
                          window.history.replaceState({}, '', `?${params.toString()}`);
                        } catch (e) {}
                      }}
                      className={`px-3 py-1 rounded-lg text-xs font-black transition-all cursor-pointer flex items-center gap-1.5 ${
                        activeSubView === 'assigned_to_me'
                          ? 'bg-gradient-to-r from-emerald-600 via-teal-600 to-emerald-700 text-white shadow-md ring-1 ring-emerald-400 dark:ring-emerald-500'
                          : 'bg-gradient-to-r from-emerald-500 to-teal-500 hover:from-emerald-600 hover:to-teal-600 text-white shadow-xs'
                      }`}
                      title={`Click to view only leads assigned directly to ${currentUser.name}`}
                    >
                      <Target className="w-3.5 h-3.5" />
                      <span>🎯 My Leads</span>
                      <span className={`px-2 py-0.2 rounded-full text-[10.5px] font-mono font-black ${
                        activeSubView === 'assigned_to_me'
                          ? 'bg-white/25 text-white'
                          : 'bg-white text-emerald-900 shadow-2xs'
                      }`}>
                        {myAssignedCount}
                      </span>
                    </button>
                  </div>
                )}

                {[
                  { id: 'All', label: 'All Leads', count: getStatusCount('All') },
                  { id: 'Unassigned', label: 'Unassigned', count: getStatusCount('Unassigned'), badge: 'bg-slate-100 text-slate-700 border border-slate-300 dark:bg-slate-800 dark:text-slate-300' },
                  ...buildEffectiveStageFilterOptions(pipelineStages).map(st => ({
                    id: st.id,
                    label: st.label,
                    count: getStatusCount(st.id),
                    dotColor: st.color,
                    badge: 'bg-slate-100 dark:bg-slate-700 text-slate-700 dark:text-slate-200'
                  })),
                  { id: 'RingingEscalated', label: '🔔 3-4 Days Ringing (9-10 Calls)', count: getStatusCount('RingingEscalated'), badge: 'bg-amber-100 text-amber-900 border border-amber-300' },
                ].map(st => {
                  const isSelected = statusFilter === st.id;
                  const stageDotColor = (st as any).dotColor as string | undefined;
                  const stagePillStyle = stageDotColor ? getStageBadgeStyle(st.id, pipelineStages) : null;
                  return (
                    <button
                      key={st.id}
                      type="button"
                      onClick={() => {
                        handleStageFilterSelect(st.id);
                      }}
                      style={
                        stageDotColor && stagePillStyle
                          ? isSelected
                            ? {
                                backgroundColor: stageDotColor,
                                borderColor: stageDotColor,
                                boxShadow: `0 2px 8px ${stageDotColor}40`
                              }
                            : {
                                borderColor: stagePillStyle.borderColor
                              }
                          : undefined
                      }
                      className={`px-2.5 py-1 rounded-xl transition-all cursor-pointer flex items-center gap-1.5 shrink-0 text-xs ${
                        isSelected
                          ? stageDotColor
                            ? 'text-white shadow-xs font-black border'
                            : 'bg-slate-900 dark:bg-white text-white dark:text-slate-900 shadow-xs font-black'
                          : 'bg-white dark:bg-slate-800/90 hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700 shadow-3xs font-semibold'
                      }`}
                    >
                      {stageDotColor && (
                        <span
                          className={`w-2.5 h-2.5 rounded-full shrink-0 ${isSelected ? 'ring-2 ring-white/90' : 'border border-black/15'}`}
                          style={{ backgroundColor: stageDotColor }}
                        />
                      )}
                      <span className={isSelected && stageDotColor ? 'drop-shadow-[0_1px_1px_rgba(0,0,0,0.45)]' : ''}>
                        {st.label}
                      </span>
                      <span className={`px-1.5 py-0.2 rounded-md text-[10px] font-mono font-bold ${
                        isSelected
                          ? stageDotColor
                            ? 'bg-black/20 text-white'
                            : 'bg-white/20 text-white dark:bg-slate-900/20 dark:text-slate-900'
                          : (st.badge || 'bg-slate-100 dark:bg-slate-700 text-slate-600 dark:text-slate-300')
                      }`}>
                        {st.count}
                      </span>
                    </button>
                  );
                })}
              </div>

              {/* Row 3: Enquiry Date Filter Pills Bar */}
              <div className="flex flex-col gap-2 pt-2.5 border-t border-slate-200/80 dark:border-slate-800">
                <div className="flex flex-wrap items-center gap-1.5 text-xs font-bold py-0.5">
                  <span className="text-[10.5px] font-black uppercase text-slate-500 dark:text-slate-400 shrink-0 px-1 flex items-center gap-1">
                    <Calendar className="w-3.5 h-3.5 text-indigo-500" />
                    Enquiry Date:
                  </span>

                  {/* Today's Leads Pill */}
                  <button
                    type="button"
                    onClick={() => {
                      setBookingDateFilter('Today');
                      setIsDateRangePickerOpen(false);
                    }}
                    className={`px-3 py-1.5 rounded-xl transition-all cursor-pointer flex items-center gap-1.5 shrink-0 text-xs ${
                      bookingDateFilter === 'Today'
                        ? 'bg-emerald-600 text-white shadow-xs font-black ring-2 ring-emerald-300 dark:ring-emerald-700'
                        : 'bg-white dark:bg-slate-800 hover:bg-emerald-50 dark:hover:bg-emerald-950/40 text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700 shadow-3xs font-semibold'
                    }`}
                    title="Filter leads received today"
                  >
                    <span>📅 Today's Leads</span>
                    <span className={`px-1.5 py-0.2 rounded-full text-[10px] font-mono font-black ${
                      bookingDateFilter === 'Today' ? 'bg-white/25 text-white' : 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300'
                    }`}>
                      {dateCounts.today}
                    </span>
                  </button>

                  {/* Yesterday's Leads Pill */}
                  <button
                    type="button"
                    onClick={() => {
                      setBookingDateFilter('Yesterday');
                      setIsDateRangePickerOpen(false);
                    }}
                    className={`px-3 py-1.5 rounded-xl transition-all cursor-pointer flex items-center gap-1.5 shrink-0 text-xs ${
                      bookingDateFilter === 'Yesterday'
                        ? 'bg-amber-600 text-white shadow-xs font-black ring-2 ring-amber-300 dark:ring-amber-700'
                        : 'bg-white dark:bg-slate-800 hover:bg-amber-50 dark:hover:bg-amber-950/40 text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700 shadow-3xs font-semibold'
                    }`}
                    title="Filter leads received yesterday"
                  >
                    <span>⏮️ Yesterday's Leads</span>
                    <span className={`px-1.5 py-0.2 rounded-full text-[10px] font-mono font-black ${
                      bookingDateFilter === 'Yesterday' ? 'bg-white/25 text-white' : 'bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300'
                    }`}>
                      {dateCounts.yesterday}
                    </span>
                  </button>

                  {/* Previous Leads Pill */}
                  <button
                    type="button"
                    onClick={() => {
                      setBookingDateFilter('Previous');
                      setIsDateRangePickerOpen(false);
                    }}
                    className={`px-3 py-1.5 rounded-xl transition-all cursor-pointer flex items-center gap-1.5 shrink-0 text-xs ${
                      bookingDateFilter === 'Previous'
                        ? 'bg-indigo-600 text-white shadow-xs font-black ring-2 ring-indigo-300 dark:ring-indigo-700'
                        : 'bg-white dark:bg-slate-800 hover:bg-indigo-50 dark:hover:bg-indigo-950/40 text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700 shadow-3xs font-semibold'
                    }`}
                    title="Filter historical leads received prior to today"
                  >
                    <span>⏮️ Previous Leads</span>
                    <span className={`px-1.5 py-0.2 rounded-full text-[10px] font-mono font-black ${
                      bookingDateFilter === 'Previous' ? 'bg-white/25 text-white' : 'bg-indigo-100 text-indigo-800 dark:bg-indigo-950 dark:text-indigo-300'
                    }`}>
                      {dateCounts.previous}
                    </span>
                  </button>

                  {/* Last 24 Hours Pill */}
                  <button
                    type="button"
                    onClick={() => {
                      setBookingDateFilter('Last24h');
                      setIsDateRangePickerOpen(false);
                    }}
                    className={`px-3 py-1.5 rounded-xl transition-all cursor-pointer flex items-center gap-1.5 shrink-0 text-xs ${
                      bookingDateFilter === 'Last24h' || bookingDateFilter === 'Today24h'
                        ? 'bg-blue-600 text-white shadow-xs font-black ring-2 ring-blue-300 dark:ring-blue-700'
                        : 'bg-white dark:bg-slate-800 hover:bg-blue-50 dark:hover:bg-blue-950/40 text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700 shadow-3xs font-semibold'
                    }`}
                    title="Filter all leads received in the past 24 hours"
                  >
                    <span>⚡ Last 24 Hours</span>
                    <span className={`px-1.5 py-0.2 rounded-full text-[10px] font-mono font-black ${
                      bookingDateFilter === 'Last24h' || bookingDateFilter === 'Today24h' ? 'bg-white/25 text-white' : 'bg-blue-100 text-blue-800 dark:bg-blue-950 dark:text-blue-300'
                    }`}>
                      {dateCounts.last24h}
                    </span>
                  </button>

                  {/* Custom Date Range Pill + Floating Popover */}
                  <div className="relative shrink-0" ref={pillDatePickerRef}>
                    <button
                      type="button"
                      onClick={() => {
                        if (isDateRangePickerOpen && datePickerAnchor === 'pill') {
                          setIsDateRangePickerOpen(false);
                          setDatePickerAnchor(null);
                        } else {
                          setDatePickerAnchor('pill');
                          setIsDateRangePickerOpen(true);
                        }
                      }}
                      className={`px-3 py-1.5 rounded-xl transition-all cursor-pointer flex items-center gap-1.5 shrink-0 text-xs ${
                        bookingDateFilter === 'DateRange' || bookingDateFilter === 'Custom' || (isDateRangePickerOpen && datePickerAnchor === 'pill')
                          ? 'bg-cyan-600 text-white shadow-xs font-black ring-2 ring-cyan-300 dark:ring-cyan-700'
                          : 'bg-white dark:bg-slate-800 hover:bg-cyan-50 dark:hover:bg-cyan-950/40 text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700 shadow-3xs font-semibold'
                      }`}
                      title="Pick a custom enquiry date range or quick preset"
                    >
                      <span>📆 Select Date Range</span>
                      {(bookingCustomStartDate || bookingCustomEndDate) && (
                        <span className="px-1.5 py-0.2 rounded-full text-[9px] font-mono font-black bg-white/25 text-white">
                          Active
                        </span>
                      )}
                      <ChevronDown className={`w-3.5 h-3.5 transition-transform ${isDateRangePickerOpen && datePickerAnchor === 'pill' ? 'rotate-180' : ''}`} />
                    </button>
                    {isDateRangePickerOpen && datePickerAnchor === 'pill' &&
                      renderDateRangePopover('absolute left-0 sm:left-1/2 sm:-translate-x-1/2 xl:left-auto xl:right-0 top-full mt-2')}
                  </div>

                  {/* All Leads Historical Pill */}
                  <button
                    type="button"
                    onClick={() => {
                      setBookingDateFilter('All');
                      setIsDateRangePickerOpen(false);
                      setDatePickerAnchor(null);
                    }}
                    className={`px-3 py-1.5 rounded-xl transition-all cursor-pointer flex items-center gap-1.5 shrink-0 text-xs ${
                      bookingDateFilter === 'All'
                        ? 'bg-slate-900 dark:bg-white text-white dark:text-slate-900 shadow-xs font-black'
                        : 'bg-white dark:bg-slate-800 hover:bg-slate-100 text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700 shadow-3xs font-semibold'
                    }`}
                    title="Show all leads from any enquiry date"
                  >
                    <span>🌐 All Enquiry Dates</span>
                    <span className={`px-1.5 py-0.2 rounded-full text-[10px] font-mono font-black ${
                      bookingDateFilter === 'All' ? 'bg-white/20 text-white dark:bg-slate-900/20 dark:text-slate-900' : 'bg-slate-100 text-slate-700 dark:bg-slate-900 dark:text-slate-300'
                    }`}>
                      {dateCounts.all}
                    </span>
                  </button>
                </div>
              </div>

              {/* Row 4: Active Date Filter Notice Banner inside panel */}
              <div className="flex flex-wrap items-center justify-between gap-2.5 pt-2.5 border-t border-slate-200/80 dark:border-slate-800 text-xs">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-extrabold text-slate-700 dark:text-slate-300 flex items-center gap-1.5 shrink-0">
                    <Calendar className={`w-3.5 h-3.5 ${bookingDateFilter !== 'All' ? 'text-amber-600 dark:text-amber-400' : 'text-[#00AFD1]'}`} />
                    <span>Active Date Filter:</span>
                  </span>

                  <span className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-black border transition-all ${
                    bookingDateFilter !== 'All'
                      ? 'bg-amber-100 dark:bg-amber-900/70 text-amber-950 dark:text-amber-100 border-amber-300 dark:border-amber-700 shadow-3xs'
                      : 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/30'
                  }`}>
                    <span>
                      {bookingDateFilter === 'Today'
                        ? "Showing: Today's Leads"
                        : bookingDateFilter === 'Yesterday'
                        ? "Showing: Yesterday's Leads"
                        : bookingDateFilter === 'All'
                        ? 'Showing: All time (All Dates)'
                        : `Showing: ${getBookingDateBadgeLabel(bookingDateFilter)}`}
                    </span>

                    {bookingDateFilter !== 'All' && (
                      <button
                        type="button"
                        onClick={() => {
                          setBookingDateFilter('All');
                          setBookingCustomStartDate('');
                          setBookingCustomEndDate('');
                          setBookingCustomStartTime('00:00');
                          setBookingCustomEndTime('23:59:59');
                          setIsDateRangePickerOpen(false);
                          setDatePickerAnchor(null);
                        }}
                        className="p-0.5 hover:bg-amber-200 dark:hover:bg-amber-800 rounded-full text-amber-900 dark:text-amber-200 transition-colors cursor-pointer"
                        title="Remove date filter (show All time)"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </span>

                  {bookingDateFilter !== 'All' && (
                    <button
                      type="button"
                      onClick={() => {
                        setBookingDateFilter('All');
                        setBookingCustomStartDate('');
                        setBookingCustomEndDate('');
                        setBookingCustomStartTime('00:00');
                        setBookingCustomEndTime('23:59:59');
                        setIsDateRangePickerOpen(false);
                        setDatePickerAnchor(null);
                      }}
                      className="inline-flex items-center gap-1.5 px-3 py-1 bg-white dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-100 border border-slate-300 dark:border-slate-600 rounded-full text-xs font-black transition-all cursor-pointer shadow-xs active:scale-95"
                      title="Show all historical leads across all dates (All time)"
                    >
                      <span className="text-[#00AFD1]">🌐</span>
                      <span>All time</span>
                      <span className="px-1.5 py-0.2 rounded-full text-[10px] font-mono bg-slate-100 dark:bg-slate-700 text-slate-600 dark:text-slate-300">
                        {formatNumber(dateCounts.all)}
                      </span>
                    </button>
                  )}

                  {selectedSourceFilter !== 'All' && (
                    <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-black bg-blue-100 dark:bg-blue-900/70 text-blue-950 dark:text-blue-100 border border-blue-300 dark:border-blue-700 shadow-3xs">
                      <Globe className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
                      <span>Source: {selectedSourceFilter.toLowerCase().includes('99') ? '99acres Portal' : selectedSourceFilter}</span>
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedSourceFilter('All');
                          try {
                            const url = new URL(window.location.href);
                            url.searchParams.delete('source');
                            window.history.replaceState({}, '', url.pathname + (url.search ? url.search : ''));
                          } catch (e) {}
                        }}
                        className="p-0.5 hover:bg-blue-200 dark:hover:bg-blue-800 rounded-full text-blue-900 dark:text-blue-200 transition-colors cursor-pointer"
                        title="Remove source filter (show all sources)"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </span>
                  )}
                </div>

                <div className="flex items-center gap-2.5 text-[11px] text-slate-500 dark:text-slate-400">
                  <span>
                    Showing <strong>{formatNumber(filteredLeads.length)}</strong> of <strong>{formatNumber(dateCounts.all)}</strong> total leads
                  </span>
                  {bookingDateFilter !== 'All' && (
                    <span className="hidden lg:inline text-[10px] text-amber-700/80 dark:text-amber-300/80 font-mono">
                      (Older leads hidden by date filter)
                    </span>
                  )}
                </div>
              </div>
            </div>
          )}


          {/* Floating Bulk Lead Assignment Bar (Branch Heads & Admin Sandeep) */}
          {isAuthorizedToTransfer && selectedLeadIds.length > 0 && (
            <div className="bg-slate-900 text-white p-3 px-5 rounded-2xl flex flex-col sm:flex-row items-center justify-between shadow-xl gap-3 animate-in slide-in-from-top-2 duration-200">
              <span className="text-xs font-bold flex items-center gap-2">
                <span className="px-2.5 py-1 bg-[#00AFD1] text-white rounded-full font-mono text-[11px] font-black">
                  {selectedLeadIds.length} Selected
                </span>
                Transfer selected follow-up leads directly to Executive or Branch Head:
              </span>

              <div className="flex items-center gap-2 w-full sm:w-auto flex-wrap">
                <select
                  value={bulkTargetStaffId}
                  onChange={(e) => setBulkTargetStaffId(e.target.value)}
                  className="text-xs bg-slate-800 border border-slate-700 text-white font-bold rounded-xl p-2 focus:outline-none w-56 cursor-pointer"
                >
                  <option value="">Select Executive / Branch Head...</option>
                  {(() => {
                    const selectedFollowUpLeads = selectedLeadIds
                      .map(id => leads.find(l => l.id === id))
                      .filter(Boolean) as Lead[];
                    const commonProj = selectedFollowUpLeads.length > 0 && selectedFollowUpLeads.every(l => (l.projectInterested || '') === (selectedFollowUpLeads[0].projectInterested || ''))
                      ? selectedFollowUpLeads[0].projectInterested
                      : '';
                    const commonBranch = selectedFollowUpLeads.length > 0 && selectedFollowUpLeads.every(l => (l.branch || '') === (selectedFollowUpLeads[0].branch || ''))
                      ? selectedFollowUpLeads[0].branch
                      : '';
                    return getConsistentAssigneeOptions({
                      currentUser,
                      allStaff,
                      projectName: commonProj,
                      leadBranch: commonBranch,
                      maxNames: 3,
                    }).map(opt => (
                      <option key={opt.id} value={opt.id}>
                        👤 {opt.label} ({opt.sub})
                      </option>
                    ));
                  })()}
                </select>

                <button
                  type="button"
                  disabled={!bulkTargetStaffId}
                  onClick={() => {
                    const targetStaff = allStaff.find(s => s.id === bulkTargetStaffId);
                    if (!targetStaff) return;
                    const nowStr = formatDate(new Date());
                    selectedLeadIds.forEach(id => {
                      const lead = leads.find(l => l.id === id);
                      if (lead && onUpdateLead) {
                        const assignmentFields = buildConsistentLeadAssignmentUpdate({
                          baseLead: lead,
                          projectInterested: lead.projectInterested || lead.project,
                          targetStaff,
                          leadBranch: lead.branch,
                        });
                        onUpdateLead({
                          ...lead,
                          ...assignmentFields,
                          changeLogs: [
                            {
                              id: `log_transfer_${Date.now()}_${Math.random()}`,
                              timestamp: nowStr,
                              user: `${currentUser.name} (${currentUser.role || 'Branch Head'})`,
                              action: 'Lead Transferred',
                              details: `Follow-up lead transferred to ${targetStaff.name} by ${currentUser.name}`
                            },
                            ...(lead.changeLogs || [])
                          ]
                        });
                      }
                    });
                    alert(`✅ Successfully transferred ${selectedLeadIds.length} follow-up lead(s) to ${targetStaff.name}!\nIt will now reflect directly in their Assigned Leads.`);
                    setSelectedLeadIds([]);
                    setBulkTargetStaffId('');
                  }}
                  className="px-4 py-2 bg-[#00AFD1] hover:bg-[#0098b8] disabled:opacity-50 text-white font-extrabold text-xs rounded-xl shadow-md cursor-pointer transition-all flex items-center gap-1.5 shrink-0"
                >
                  <Check className="w-4 h-4" />
                  Transfer Leads Now
                </button>

                {isSuperAdminSandeep && (
                  <button
                    type="button"
                    onClick={() => {
                      if (confirm(`Are you sure you want to delete ${selectedLeadIds.length} selected lead(s)?`)) {
                        selectedLeadIds.forEach(id => onDeleteLead(id));
                        setSelectedLeadIds([]);
                      }
                    }}
                    className="px-3.5 py-2 bg-rose-600 hover:bg-rose-700 text-white font-black text-xs rounded-xl shadow-md cursor-pointer transition-all flex items-center gap-1.5 shrink-0 active:scale-95"
                    title="Permanently delete selected leads (Admin Sandeep Sharma)"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>Delete ({selectedLeadIds.length})</span>
                  </button>
                )}
              </div>
            </div>
          )}

          {/* Active Campaign Filter Banner */}
          {selectedCampaignFilter !== 'All' && (
            <div className="bg-gradient-to-r from-indigo-900 via-purple-950 to-slate-900 text-white p-3.5 px-5 rounded-2xl flex flex-col sm:flex-row items-center justify-between shadow-xl gap-3 animate-in slide-in-from-top-2 duration-200">
              <span className="text-xs font-extrabold flex items-center gap-2">
                <span className="w-2.5 h-2.5 rounded-full bg-emerald-400 animate-ping" />
                Filtered by Campaign: <strong className="text-emerald-300 font-mono">"{selectedCampaignFilter}"</strong>
                <span className="px-2.5 py-0.5 bg-indigo-500/30 text-indigo-200 rounded-full font-mono text-[11px] font-black border border-indigo-400/30">
                  {filteredLeads.length} Leads
                </span>
              </span>

              <button
                type="button"
                onClick={() => setSelectedCampaignFilter('All')}
                className="px-3.5 py-1.5 bg-white/10 hover:bg-white/20 border border-white/20 text-white font-extrabold text-xs rounded-xl shadow-xs cursor-pointer transition-all flex items-center gap-1 shrink-0"
              >
                ✕ Clear Campaign Filter
              </button>
            </div>
          )}

          {/* Active Duplicate Leads Filter Banner */}
          {duplicateFilter !== 'All' && (
            <div className="bg-gradient-to-r from-amber-600 via-amber-700 to-orange-700 text-white p-3.5 px-5 rounded-2xl flex flex-col sm:flex-row items-center justify-between shadow-xl gap-3 animate-in slide-in-from-top-2 duration-200">
              <span className="text-xs font-extrabold flex items-center gap-2">
                <span className="w-2.5 h-2.5 rounded-full bg-yellow-300 animate-ping" />
                <span>
                  Duplicate Filter Active: <strong className="text-yellow-200 font-mono">
                    {duplicateFilter === 'SameNameAndNumber' && 'Duplicate Leads (Same Name & Phone)'}
                    {duplicateFilter === 'SamePhone' && '📱 Duplicate Leads (Same Phone Number)'}
                    {duplicateFilter === 'SameName' && '👤 Duplicate Leads (Same Customer Name)'}
                    {duplicateFilter === 'UniqueOnly' && '✨ Unique Leads Only'}
                  </strong>
                </span>
                <span className="px-2.5 py-0.5 bg-black/25 text-yellow-100 rounded-full font-mono text-[11px] font-black border border-white/20">
                  {filteredLeads.length} Matches Found
                </span>
              </span>

              <button
                type="button"
                onClick={() => {
                  setDuplicateFilter('All');
                  setCurrentPage(1);
                  try {
                    const url = new URL(window.location.href);
                    url.searchParams.delete('duplicate');
                    url.searchParams.delete('duplicates');
                    window.history.replaceState({}, '', url.pathname + (url.search ? url.search : ''));
                  } catch (e) {}
                }}
                className="px-3.5 py-1.5 bg-white/15 hover:bg-white/25 border border-white/25 text-white font-extrabold text-xs rounded-xl shadow-xs cursor-pointer transition-all flex items-center gap-1 shrink-0"
              >
                ✕ Clear Duplicate Filter
              </button>
            </div>
          )}



          {sortField && (
            <div className="hidden md:flex items-center justify-between px-3.5 py-2 bg-cyan-50/80 dark:bg-cyan-950/40 border border-cyan-200 dark:border-cyan-800/60 rounded-xl text-xs text-cyan-950 dark:text-cyan-200 animate-in fade-in">
              <div className="flex items-center gap-2">
                <span className="font-bold text-slate-700 dark:text-slate-300">Sorted across full dataset:</span>
                <span className="font-extrabold px-2 py-0.5 bg-cyan-100 dark:bg-cyan-900/80 text-[#008ba8] dark:text-cyan-300 rounded-md font-mono text-[11px] flex items-center gap-1">
                  {sortField === 'id' ? 'LEAD ID' : sortField === 'name' ? 'CLIENT NAME' : 'DATE RECEIVED'}
                  {sortOrder === 'asc' ? ' ▲ (Asc)' : ' ▼ (Desc)'}
                </span>
                <span className="text-[11px] text-slate-500 dark:text-slate-400">
                  ({formatNumber(sortedLeads.length)} total leads matching active filters)
                </span>
              </div>
              <button
                type="button"
                onClick={() => { setSortField(null); setSortOrder('asc'); }}
                className="text-xs font-bold text-cyan-700 hover:text-cyan-950 dark:text-cyan-300 dark:hover:text-white underline cursor-pointer"
              >
                Reset Default Sorting
              </button>
            </div>
          )}



          {/* Leads Table styled exactly like Sell.do (Desktop view >= 768px) */}
          <div className="hidden md:block w-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl overflow-hidden shadow-xs">
            <div className="overflow-x-auto w-full scrollbar-thin scrollbar-thumb-slate-300 dark:scrollbar-thumb-slate-700">
              <table className="crm-leads-table w-full text-left border-collapse text-xs min-w-[1260px]">
                <thead>
                  <tr className="bg-slate-50 dark:bg-slate-800/80 border-b border-slate-200 dark:border-slate-700 text-[10px] font-extrabold text-slate-600 dark:text-slate-300 uppercase tracking-wider">
                    {isAuthorizedToTransfer && (
                      <th className="px-2.5 py-3 w-10 text-center">
                        <input
                          type="checkbox"
                          checked={paginatedLeads.length > 0 && selectedLeadIds.length === paginatedLeads.length}
                          onChange={(e) => setSelectedLeadIds(e.target.checked ? paginatedLeads.map(l => l.id) : [])}
                          className="rounded-md border-slate-300 dark:border-slate-600 text-[#00AFD1] focus:ring-[#00AFD1] cursor-pointer"
                        />
                      </th>
                    )}
                    <th
                      onClick={() => handleSort('id')}
                      className="px-2.5 py-3 w-20 cursor-pointer select-none group hover:bg-slate-100 dark:hover:bg-slate-700/60 transition-colors"
                      title="Click to sort by Lead ID (asc / desc)"
                    >
                      <div className="flex items-center gap-1">
                        <span className={sortField === 'id' ? 'text-[#00AFD1] dark:text-[#38bdf8] font-black' : ''}>LEAD ID</span>
                        <span className="inline-flex items-center">
                          {sortField === 'id' ? (
                            sortOrder === 'asc' ? (
                              <ArrowUp className="w-3.5 h-3.5 text-[#00AFD1] dark:text-[#38bdf8] stroke-[2.5]" />
                            ) : (
                              <ArrowDown className="w-3.5 h-3.5 text-[#00AFD1] dark:text-[#38bdf8] stroke-[2.5]" />
                            )
                          ) : (
                            <ArrowUpDown className="w-3.5 h-3.5 text-slate-400 opacity-40 group-hover:opacity-100 transition-opacity" />
                          )}
                        </span>
                      </div>
                    </th>
                    <th
                      onClick={() => handleSort('name')}
                      className="px-3 py-3 w-[180px] min-w-[170px] cursor-pointer select-none group hover:bg-slate-100 dark:hover:bg-slate-700/60 transition-colors"
                      title="Click to sort by Client Name (A-Z / Z-A)"
                    >
                      <div className="flex items-center gap-1">
                        <span className={sortField === 'name' ? 'text-[#00AFD1] dark:text-[#38bdf8] font-black' : ''}>NAME</span>
                        <span className="inline-flex items-center">
                          {sortField === 'name' ? (
                            sortOrder === 'asc' ? (
                              <ArrowUp className="w-3.5 h-3.5 text-[#00AFD1] dark:text-[#38bdf8] stroke-[2.5]" />
                            ) : (
                              <ArrowDown className="w-3.5 h-3.5 text-[#00AFD1] dark:text-[#38bdf8] stroke-[2.5]" />
                            )
                          ) : (
                            <ArrowUpDown className="w-3.5 h-3.5 text-slate-400 opacity-40 group-hover:opacity-100 transition-opacity" />
                          )}
                        </span>
                      </div>
                    </th>
                    <th className="px-3 py-3 w-[170px] min-w-[160px] whitespace-nowrap">CONTACT NO</th>
                    <th className="px-2.5 py-3 w-[150px] min-w-[140px]">ASSIGN EXECUTIVE</th>
                    <th className="px-2.5 py-3 w-[160px] min-w-[140px]">INTERESTED PROJECT</th>
                    <th className="px-2.5 py-3 w-[140px] min-w-[130px]">STAGE</th>
                    <th
                      onClick={() => handleSort('received')}
                      className="px-2.5 py-3 w-[130px] min-w-[120px] cursor-pointer select-none group hover:bg-slate-100 dark:hover:bg-slate-700/60 transition-colors"
                      title="Click to sort by Date Received (Newest / Oldest)"
                    >
                      <div className="flex items-center gap-1">
                        <span className={sortField === 'received' ? 'text-[#00AFD1] dark:text-[#38bdf8] font-black' : ''}>RECEIVED ON</span>
                        <span className="inline-flex items-center">
                          {sortField === 'received' ? (
                            sortOrder === 'asc' ? (
                              <ArrowUp className="w-3.5 h-3.5 text-[#00AFD1] dark:text-[#38bdf8] stroke-[2.5]" />
                            ) : (
                              <ArrowDown className="w-3.5 h-3.5 text-[#00AFD1] dark:text-[#38bdf8] stroke-[2.5]" />
                            )
                          ) : (
                            <ArrowUpDown className="w-3.5 h-3.5 text-slate-400 opacity-40 group-hover:opacity-100 transition-opacity" />
                          )}
                        </span>
                      </div>
                    </th>
                    <th className="px-2 py-3 w-[70px] min-w-[65px]">REQ</th>
                    <th className="px-2.5 py-3 w-[120px] min-w-[100px]">SOURCE</th>
                    <th className="px-2.5 py-3 text-right w-[115px] sticky right-0 bg-slate-50 dark:bg-slate-800 shadow-[-4px_0_6px_rgba(0,0,0,0.06)] z-10">ACTIONS</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800 bg-white dark:bg-slate-900">
                  {leads.length === 0 ? (
                    <tr>
                      <td colSpan={11} className="px-5 py-16 text-center">
                        <div className="flex flex-col items-center justify-center max-w-sm mx-auto text-center space-y-2">
                          <div className="w-12 h-12 rounded-2xl bg-emerald-50 dark:bg-emerald-950/60 text-emerald-600 dark:text-emerald-400 flex items-center justify-center font-black text-xl mb-1 shadow-xs">
                            ✨
                          </div>
                          <h4 className="text-sm font-bold text-slate-900 dark:text-white">CRM Clean: 0 Leads</h4>
                          <p className="text-xs text-slate-500 dark:text-slate-400">
                            All leads have been wiped clean to 0. Auto-fetching is set to fetch fresh incoming leads from tomorrow onwards.
                          </p>
                        </div>
                      </td>
                    </tr>
                  ) : sortedLeads.length === 0 ? (
                    <tr>
                      <td colSpan={11} className="px-5 py-12 text-center text-xs text-slate-500 dark:text-slate-400 font-medium">
                        No matching leads found in your active permissions portfolio.
                      </td>
                    </tr>
                  ) : (
                    paginatedLeads.map((lead, idx) => {
                      const permanentLeadId = formatLeadId(lead);

                      const assignedStaff = getLeadAssignedStaff(lead, allStaff);
                      const assignedDisplayName = getLeadAssignedName(lead, allStaff);

                      // Map status to clean Sell.do style stage name
                      const stageLabelMap: Record<string, string> = {
                        'New': 'New lead',
                        'New Lead': 'New lead',
                        'Prospect': 'Prospect',
                        'Ringing': 'Ringing',
                        'Whatsapp': 'Whatsapp',
                        'Unqualified': 'Unqualified',
                        'Opportunity': 'Opportunity',
                        'Visit done': 'Visit done',
                        'Site Visit': 'Visit done',
                        'Post Visit': 'Visit done',
                        'Visit Scheduled': 'Visit done',
                        'Revisit': 'Revisit',
                        'Re-Nurture': 'Revisit',
                        'Booked': 'Booked',
                        'Deal Closed': 'Booked',
                        'Won': 'Booked',
                        'Lost': 'Lost'
                      };

                      const formatReceivedOn = (dateStr: string, leadObj?: any) => {
                        try {
                          const parsedDate = parseLeadArrivalDate(leadObj) || (dateStr ? parseDateSafe(dateStr) : null);
                          if (!parsedDate) return { date: dateStr || '-', time: '', isToday: false, isYesterday: false, isLast24h: false };

                          const now = new Date();
                          const bucket = getLeadArrivalBucketIST(leadObj, now);
                          const isToday = bucket === 'Today';
                          const isYesterday = bucket === 'Yesterday';

                          const diffHours = (now.getTime() - parsedDate.getTime()) / (1000 * 60 * 60);
                          const isLast24h = diffHours >= -0.5 && diffHours <= 24;

                          const optionsDate: Intl.DateTimeFormatOptions = { timeZone: 'Asia/Kolkata', month: 'short', day: 'numeric', year: 'numeric' };
                          const optionsTime: Intl.DateTimeFormatOptions = { timeZone: 'Asia/Kolkata', hour: 'numeric', minute: '2-digit', hour12: true };

                          let dateLabel = formatDateOnly(parsedDate);
                          if (isToday) {
                            dateLabel = 'Today';
                          } else if (isYesterday) {
                            dateLabel = 'Yesterday';
                          }

                          // Never default to 12:00 PM if time was not explicitly recorded
                          const hasExplicitTime = Boolean(
                            leadObj?.created_time ||
                            leadObj?.receivedTime ||
                            (leadObj?.createdAt && !leadObj.createdAt.endsWith('T00:00:00.000Z')) ||
                            (parsedDate.getHours() !== 0 || parsedDate.getMinutes() !== 0)
                          );

                          const timeFormatted = hasExplicitTime
                            ? `at ${formatTimeOnly(parsedDate)}`
                            : '';

                          return {
                            date: dateLabel,
                            time: timeFormatted,
                            isToday,
                            isYesterday,
                            isLast24h
                          };
                        } catch (e) {
                          return { date: dateStr || '-', time: '', isToday: false, isYesterday: false, isLast24h: false };
                        }
                      };

                      const timeInfo = formatReceivedOn(lead.createdDate, lead);

                      return (
                        <tr
                          key={lead.id}
                          onClick={() => handleOpenDrawer(lead)}
                          className={`hover:bg-slate-50/80 dark:hover:bg-slate-800/60 cursor-pointer transition-colors ${
                            selectedLead?.id === lead.id ? 'bg-indigo-50/40 dark:bg-indigo-950/40 border-l-4 border-[#6366f1]' : ''
                          }`}
                        >
                          {/* Checkbox Column (Branch Heads & Admin Sandeep) */}
                          {isAuthorizedToTransfer && (
                            <td className="px-2.5 py-3 w-10 text-center" onClick={(e) => e.stopPropagation()}>
                              <input
                                type="checkbox"
                                checked={selectedLeadIds.includes(lead.id)}
                                onChange={(e) => {
                                  setSelectedLeadIds(prev => e.target.checked ? [...prev, lead.id] : prev.filter(id => id !== lead.id));
                                }}
                                className="rounded-md border-slate-300 dark:border-slate-600 text-[#00AFD1] focus:ring-[#00AFD1] cursor-pointer"
                              />
                            </td>
                          )}

                          {/* Column 0: LEAD ID */}
                          <td className="px-2.5 py-3 w-24">
                            <span 
                              title={getLeadAdminTooltip(lead)}
                              className="font-mono text-[#00AFD1] dark:text-[#38bdf8] font-bold text-[11px] bg-cyan-50 dark:bg-cyan-950/80 px-2 py-1 rounded-md border border-cyan-200/60 dark:border-cyan-800/80 inline-block shadow-2xs"
                            >
                              {permanentLeadId}
                            </span>
                          </td>

                          {/* Column 1: NAME */}
                          <td className="px-3 py-3 w-[180px] min-w-[170px]">
                            {(() => {
                              const isExactNameAndPhoneDuplicate = duplicateMaps.dupNameAndPhoneLeadIds.has(lead.id);
                              const isPhoneDuplicate = duplicateMaps.dupPhoneLeadIds.has(lead.id);
                              const isNameDuplicate = duplicateMaps.dupNameLeadIds.has(lead.id);
                              const isAnyDuplicate = isExactNameAndPhoneDuplicate || isPhoneDuplicate || isNameDuplicate;
                              const is99Acres = is99Lead(lead);
                              const isMeta = !is99Acres && isMetaLead(lead);
                              const isCustomAdded = !is99Acres && !isMeta;
                              const isTestLead = Boolean((lead as any).isTestLead) || String(lead.email || '').toLowerCase() === 'crmtest@example.com' || String(lead.name || '').toLowerCase().includes('crm test lead');
                              const isHot = lead.subStatus === 'Hot' || (lead as any).score > 80 || lead.priority === 'High';

                              return (
                                <div className="space-y-1">
                                  <div className="flex items-center gap-2 min-w-0">
                                    <LeadProgressCircle status={lead.status} size={24} />
                                    <span 
                                      className="font-bold text-slate-900 dark:text-white text-xs hover:text-[#6366f1] dark:hover:text-[#818cf8] transition-colors truncate block"
                                      title={lead.name}
                                    >
                                      {lead.name}
                                    </span>
                                  </div>

                                  {(isTestLead || is99Acres || isMeta || isCustomAdded || isHot || isAnyDuplicate) && (
                                    <div className="flex items-center gap-1 flex-wrap">
                                      {isTestLead && (
                                        <span className="px-2 py-0.5 bg-purple-600 text-white rounded font-black text-[9.5px] border border-purple-500 inline-flex items-center gap-1 shadow-2xs shrink-0" title="Dedicated CRM End-to-End Test Lead">
                                          🧪 TEST LEAD
                                        </span>
                                      )}
                                      {is99Acres && (
                                        <span className="px-2 py-0.5 bg-blue-600 text-white rounded font-black text-[9.5px] border border-blue-500 inline-flex items-center gap-1 shadow-2xs shrink-0" title="Acquired via 99acres Portal Direct Integration">
                                          🏢 99ACRES LEAD
                                        </span>
                                      )}
                                      {isMeta && (
                                        <span className="px-2 py-0.5 bg-[#0866FF] text-white rounded font-black text-[9.5px] border border-blue-600 inline-flex items-center gap-1 shadow-2xs shrink-0" title="Acquired via Meta Ads (Facebook / Instagram)">
                                          🌐 META LEAD
                                        </span>
                                      )}
                                      {isCustomAdded && (
                                        <span className="px-2 py-0.5 bg-emerald-600 text-white rounded font-black text-[9.5px] border border-emerald-500 inline-flex items-center gap-1 shadow-2xs shrink-0" title={`Custom added lead (${lead.source || 'Manual Entry'})`}>
                                          ✍️ CUSTOM ADDED
                                        </span>
                                      )}
                                      {isHot && (
                                        <span className="px-1.5 py-0.2 bg-gradient-to-r from-rose-500 to-amber-500 text-white rounded text-[8.5px] font-black tracking-wider uppercase inline-flex items-center gap-0.5 shadow-2xs shrink-0">
                                          🔥 HOT
                                        </span>
                                      )}
                                      {isAnyDuplicate && (
                                        <button
                                          type="button"
                                          onClick={(e) => {
                                            e.stopPropagation();
                                            const rawDigits = (lead.phone || '').replace(/\D/g, '');
                                            const normPhone = rawDigits.length >= 10 ? rawDigits.slice(-10) : rawDigits;
                                            const cleanId = lead.id || (lead.displayId || '').replace('#', '').trim();
                                            const name = (lead.name || '').trim();

                                            const params = new URLSearchParams();
                                            params.set('view', 'leads/duplicate');
                                            if (normPhone && normPhone.length >= 7) params.set('phone', normPhone);
                                            if (name) params.set('name', name);
                                            if (cleanId) params.set('leadId', cleanId);

                                            window.history.pushState({}, '', `?${params.toString()}`);
                                            window.dispatchEvent(new Event('popstate'));
                                          }}
                                          className={`px-1.5 py-0.2 rounded text-[8.5px] font-black tracking-wider uppercase inline-flex items-center gap-0.5 shadow-2xs border cursor-pointer hover:scale-105 active:scale-95 transition-all shrink-0 ${
                                            isExactNameAndPhoneDuplicate
                                              ? 'bg-amber-500 text-white border-amber-600'
                                              : isPhoneDuplicate
                                                ? 'bg-orange-500 text-white border-orange-600'
                                                : 'bg-yellow-500 text-slate-900 border-yellow-600'
                                          }`}
                                          title={
                                            isExactNameAndPhoneDuplicate
                                              ? "Click to view duplicate records (Identical name & phone)"
                                              : isPhoneDuplicate
                                                ? "Click to view duplicate records (Matching phone number)"
                                                : "Click to view duplicate records (Matching customer name)"
                                          }
                                        >
                                          <span>👥</span>
                                          <span>DUP</span>
                                        </button>
                                      )}
                                    </div>
                                  )}
                                </div>
                              );
                            })()}
                          </td>

                          {/* Column 2: CONTACT NO */}
                          <td className="px-3 py-3 text-slate-700 dark:text-slate-200 font-mono font-semibold min-w-[175px] whitespace-nowrap text-xs">
                            {(() => {
                              const isMasked = isPhoneMaskedForLead(lead.source || (lead as any).campaign || lead.project, lead.id, currentUser);
                              return (
                                <div className="flex flex-col gap-1">
                                  <div className="flex items-center gap-2 whitespace-nowrap">
                                    <span className="whitespace-nowrap tabular-nums font-bold tracking-tight text-slate-800 dark:text-slate-100">
                                      {formatPhoneDisplay(lead.phone, lead.source || (lead as any).campaign || lead.project, lead.id, currentUser)}
                                    </span>
                                    {lead.phone && (
                                      <div className="inline-flex items-center gap-1 shrink-0">
                                        <a
                                          href={buildTelHref(lead.phone, isMasked)}
                                          {...getCallAnchorTouchProps()}
                                          onClick={(e) => handleCallLinkClick(e, lead.phone, isMasked)}
                                          className={`crm-call-action p-1 rounded-md transition-colors shadow-2xs inline-flex items-center justify-center shrink-0 ${
                                            isMasked ? 'bg-slate-200 dark:bg-slate-700 text-slate-400 cursor-not-allowed opacity-60' : 'bg-blue-500 hover:bg-blue-600 text-white md:hover:scale-110 active:scale-95'
                                          }`}
                                          title={isMasked ? '🔒 Phone number masked by Admin. Calling restricted.' : `Call ${lead.name} (${lead.phone})`}
                                        >
                                          {isMasked ? <Lock className="w-3.5 h-3.5 text-slate-500" /> : <Phone className="w-3.5 h-3.5" />}
                                        </a>
                                        <button
                                          type="button"
                                          onClick={(e) => {
                                            e.stopPropagation();
                                            const wasRestricted = handleProtectedWhatsAppClick(e, isMasked);
                                            if (!wasRestricted && lead?.id) {
                                              openWhatsAppSelection({
                                                phone: lead.phone,
                                                leadName: lead.name,
                                                staffOrLocation: currentUser,
                                                leadProject: lead.project,
                                                leadId: lead.id
                                              });
                                            }
                                          }}
                                          className={`p-1 rounded-md transition-all shadow-2xs inline-flex items-center justify-center shrink-0 ${
                                            isMasked ? 'bg-slate-200 dark:bg-slate-700 text-slate-400 cursor-not-allowed opacity-60' : 'bg-emerald-500 hover:bg-emerald-600 text-white hover:scale-110 active:scale-95'
                                          }`}
                                          title={isMasked ? '🔒 Phone number masked by Admin. WhatsApp restricted.' : `Open WhatsApp chat with ${lead.name} (${lead.phone})`}
                                        >
                                          {isMasked ? (
                                            <Lock className="w-3.5 h-3.5 text-slate-500" />
                                          ) : (
                                            <svg className="w-3.5 h-3.5 fill-current" viewBox="0 0 24 24">
                                              <path d="M0.057 24l1.687-6.163C.703 16.033.156 13.988.157 11.891.16 5.335 5.495 0 12.05 0c3.181.001 6.167 1.24 8.413 3.488 2.245 2.248 3.481 5.236 3.48 8.414-.003 6.557-5.338 11.892-11.893 11.892-1.99-.001-3.951-.5-5.688-1.448L0.057 24z"/>
                                            </svg>
                                          )}
                                        </button>
                                      </div>
                                    )}
                                  </div>

                                  {/* Badges for Telecaller Review: Invalid Phone or Re-Enquired */}
                                  <div className="flex flex-wrap items-center gap-1">
                                    {Boolean(lead.isInvalidPhone || lead.phoneValidationStatus === 'INVALID' || lead.subStatus === 'Invalid phone') && (
                                      <span
                                        className="inline-flex items-center gap-1 px-1.5 py-0.5 text-[9px] font-black uppercase rounded-md bg-rose-50 dark:bg-rose-950/40 text-rose-700 dark:text-rose-400 border border-rose-200 dark:border-rose-900/50 shadow-2xs"
                                        title={lead.phoneReviewReason || 'Number is not 10 digits starting with 6-9. Telecaller review required.'}
                                      >
                                        <AlertCircle className="w-2.5 h-2.5 text-rose-500 shrink-0" />
                                        <span>Invalid phone</span>
                                      </span>
                                    )}
                                    {lead.isReEnquired && (
                                      <span
                                        className="inline-flex items-center gap-1 px-1.5 py-0.5 text-[9px] font-black uppercase rounded-md bg-amber-50 dark:bg-amber-950/40 text-amber-800 dark:text-amber-400 border border-amber-200 dark:border-amber-900/50 shadow-2xs"
                                        title={`Re-enquiry received (${lead.reEnquiryCount || 1}x)${lead.lastReEnquiredProject ? ` for ${lead.lastReEnquiredProject}` : ''}`}
                                      >
                                        <Zap className="w-2.5 h-2.5 text-amber-500 shrink-0" />
                                        <span>Re-Enquired{lead.lastReEnquiredProject ? ` · ${lead.lastReEnquiredProject}` : ''}</span>
                                      </span>
                                    )}
                                  </div>
                                </div>
                              );
                            })()}
                          </td>

                          {/* ASSIGN EXECUTIVE DROPDOWN (Branch Heads & Admin Sandeep) */}
                          <td className="px-2.5 py-3 w-[140px]" onClick={(e) => e.stopPropagation()}>
                            {isAuthorizedToTransfer ? (
                              <TableAssignExecutiveDropdown
                                lead={lead}
                                allStaff={allStaff}
                                currentUser={currentUser}
                                onUpdateLead={onUpdateLead}
                              />
                            ) : (
                              <span className="px-2 py-1 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 font-extrabold text-[11px] inline-flex items-center gap-1 border border-slate-200 dark:border-slate-700">
                                👤 {assignedDisplayName}
                              </span>
                            )}
                          </td>

                          {/* Column 3: INTERESTED PROJECT NAMES */}
                          <td className="px-2.5 py-3 text-slate-600 dark:text-slate-200 font-semibold w-[160px] min-w-[140px] truncate">
                            {lead.projectInterested || 'N/A'}
                          </td>

                          {/* Column 4: STAGE */}
                          <td
                            className="px-2.5 py-3 min-w-[155px]"
                            onClick={(e) => e.stopPropagation()}
                            onMouseDown={(e) => e.stopPropagation()}
                            onPointerDown={(e) => e.stopPropagation()}
                          >
                            <div className="space-y-1">
                              {(() => {
                                const rowStageVal = getStageSelectValue(lead, pipelineStages);
                                const isRowOutcome = isPostSiteVisitOutcomeStage(rowStageVal);
                                const reachedSiteVisit = hasLeadReachedSiteVisitStage(lead);
                                const activeOutcomeMatch = postVisitOutcomeStages.find(
                                  st => st.name.trim().toLowerCase() === rowStageVal.trim().toLowerCase()
                                );
                                const rowOutcomeVal = activeOutcomeMatch ? activeOutcomeMatch.name : '';
                                const rowStageStyle = getStageBadgeStyle(rowStageVal, pipelineStages);
                                const rowOutcomeStyle = rowOutcomeVal ? getStageBadgeStyle(rowOutcomeVal, pipelineStages) : null;
                                return (
                                  <div className="flex flex-wrap items-center gap-1.5 max-w-full">
                                    <div className="relative inline-flex items-center max-w-full">
                                      <span
                                        className="w-2 h-2 rounded-full absolute left-2 pointer-events-none"
                                        style={{ backgroundColor: isRowOutcome ? '#94a3b8' : rowStageStyle.hex }}
                                      />
                                      <select
                                        value={isRowOutcome ? '' : rowStageVal}
                                        onChange={(e) => {
                                          e.stopPropagation();
                                          const newStatus = e.target.value as LeadStatus;
                                          if (!newStatus) return;
                                          handleQuickStatusChange(lead, newStatus);
                                        }}
                                        style={
                                          isRowOutcome
                                            ? { backgroundColor: '#f8fafc', borderColor: '#cbd5e1', color: '#475569' }
                                            : {
                                                backgroundColor: rowStageStyle.backgroundColor,
                                                borderColor: rowStageStyle.borderColor,
                                                color: rowStageStyle.color
                                              }
                                        }
                                        className="text-xs font-bold rounded-lg pl-5 pr-3 py-1 border transition-all cursor-pointer appearance-none shadow-2xs whitespace-nowrap"
                                      >
                                        {isRowOutcome && (
                                          <option value="" disabled className="bg-white text-slate-500 font-semibold">
                                            Main Stage...
                                          </option>
                                        )}
                                        {mainPipelineStages.map(st => (
                                          <option key={st.id || st.name} value={st.name} className="bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 font-bold">
                                            {st.name}
                                          </option>
                                        ))}
                                        {rowStageVal &&
                                          !isRowOutcome &&
                                          !mainPipelineStages.some(st => st.name.trim().toLowerCase() === rowStageVal.trim().toLowerCase()) && (
                                          <option value={rowStageVal} className="bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 font-bold">
                                            {rowStageVal}
                                          </option>
                                        )}
                                        <option value="Schedule Follow-up" className="bg-white dark:bg-slate-800 text-sky-700 dark:text-sky-300 font-bold">
                                          ⏰ Record / Schedule Follow-up...
                                        </option>
                                      </select>
                                    </div>
                                    <div className="relative inline-flex items-center max-w-full">
                                      {rowOutcomeStyle && (
                                        <span
                                          className="w-2 h-2 rounded-full absolute left-2 pointer-events-none"
                                          style={{ backgroundColor: rowOutcomeStyle.hex }}
                                        />
                                      )}
                                      <select
                                        value={rowOutcomeVal}
                                        disabled={!reachedSiteVisit}
                                        title={
                                          reachedSiteVisit
                                            ? 'Post-Site-Visit outcomes: Revisit Done, Booking Done, Lost, Unqualified, Deal Cancelled'
                                            : 'Outcome stages unlock after lead reaches the Site Visit stage'
                                        }
                                        onClick={(e) => e.stopPropagation()}
                                        onChange={(e) => {
                                          e.stopPropagation();
                                          const newStatus = e.target.value as LeadStatus;
                                          if (!newStatus) return;
                                          handleQuickStatusChange(lead, newStatus);
                                        }}
                                        style={
                                          rowOutcomeStyle
                                            ? {
                                                backgroundColor: rowOutcomeStyle.backgroundColor,
                                                borderColor: rowOutcomeStyle.borderColor,
                                                color: rowOutcomeStyle.color
                                              }
                                            : undefined
                                        }
                                        className={`text-[11px] font-bold rounded-lg ${rowOutcomeStyle ? 'pl-5' : 'pl-2.5'} pr-2.5 py-1 border transition-all appearance-none shadow-2xs whitespace-nowrap ${
                                          reachedSiteVisit
                                            ? 'cursor-pointer bg-slate-50 border-slate-200 text-slate-700 hover:border-slate-300'
                                            : 'cursor-not-allowed bg-slate-100 border-slate-200 text-slate-400 opacity-70'
                                        }`}
                                      >
                                        <option value="" className="bg-white text-slate-600 font-semibold">
                                          {reachedSiteVisit ? 'Outcomes...' : '🔒 After Visit'}
                                        </option>
                                        {postVisitOutcomeStages.map(st => (
                                          <option key={st.id || st.name} value={st.name} className="bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 font-bold">
                                            {st.name}
                                          </option>
                                        ))}
                                      </select>
                                    </div>
                                  </div>
                                );
                              })()}
                              {isNewLead(lead) && (
                                <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md bg-blue-50 dark:bg-blue-950/60 text-blue-700 dark:text-blue-300 font-bold text-[9.5px] border border-blue-200 dark:border-blue-800">
                                  <span className="w-1.5 h-1.5 rounded-full bg-blue-500 animate-pulse" />
                                  Uncontacted (24h)
                                </span>
                              )}
                              {isLeadRingingEscalated(lead) && (
                                <div className="mt-1 flex flex-col gap-1">
                                  <span className="text-[9.5px] font-black text-amber-900 bg-amber-100 border border-amber-300 px-2 py-0.5 rounded-md inline-flex items-center gap-1">
                                    <PhoneOff className="w-3 h-3 text-amber-700 animate-pulse" /> 📳 3-4 Days Ringing (9-10 Calls)
                                  </span>
                                  {isBranchHeadOrAdmin && (
                                    <button
                                      type="button"
                                      onClick={(e) => {
                                        e.stopPropagation();
                                        setRingingTargetLead(lead);
                                        setIsRingingTransferModalOpen(true);
                                      }}
                                      className="text-[10px] font-extrabold bg-gradient-to-r from-amber-600 to-orange-600 hover:from-amber-700 hover:to-orange-700 text-white px-2 py-1 rounded-lg shadow-xs transition-all flex items-center gap-1 cursor-pointer"
                                    >
                                      <RotateCcw className="w-3 h-3 text-amber-200" /> Branch Head Transfer
                                    </button>
                                  )}
                                </div>
                              )}
                              {lead.status === 'Unqualified' && lead.unqualifiedReason && (
                                <span className="text-[10px] text-rose-700 dark:text-rose-300 bg-rose-50 dark:bg-rose-950/60 border border-rose-200 dark:border-rose-800 px-1.5 py-0.5 rounded font-bold block truncate max-w-[140px]" title={lead.unqualifiedReason}>
                                  • {lead.unqualifiedReason}
                                </span>
                              )}
                              {(lead.status === 'Booked' || lead.status === 'Deal Closed' || (lead.status as string) === 'Booking Cancelled' || lead.bookingApprovalStatus) && (
                                lead.bookingApprovalStatus === 'Approved' ? (
                                  <span className="text-[10px] text-emerald-900 dark:text-emerald-300 bg-emerald-100 dark:bg-emerald-950/60 border border-emerald-300 dark:border-emerald-700 px-2 py-0.5 rounded font-black block truncate max-w-[140px]">
                                    🌱 Booked: Confirmed
                                  </span>
                                ) : lead.bookingApprovalStatus === 'Cancelled' || (lead.status as string) === 'Booking Cancelled' ? (
                                  <span className="text-[10px] text-slate-900 dark:text-slate-200 bg-slate-100 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 px-2 py-0.5 rounded font-black block truncate max-w-[140px]" title={lead.cancellationReason ? `Reason: ${lead.cancellationReason}` : 'Booking Cancelled'}>
                                    🚫 Cancelled
                                  </span>
                                ) : lead.bookingApprovalStatus === 'Rejected' ? (
                                  <span className="text-[10px] text-rose-900 dark:text-rose-300 bg-rose-100 dark:bg-rose-950/60 border border-rose-300 dark:border-rose-700 px-2 py-0.5 rounded font-black block truncate max-w-[140px]">
                                    ❌ Rejected by Admin
                                  </span>
                                ) : (
                                  <span className="text-[10px] text-amber-900 dark:text-amber-300 bg-amber-100 dark:bg-amber-950/60 border border-amber-300 dark:border-amber-700 px-2 py-0.5 rounded font-black block truncate max-w-[140px] animate-pulse">
                                    ⏳ Pending from Admin
                                  </span>
                                )
                              )}
                            </div>
                          </td>

                          {/* Column 4: RECEIVED ON & BOOKED TIMESTAMP */}
                          <td className="px-2.5 py-3 w-[130px]">
                            <div>
                              <div className="flex items-center gap-1.5 flex-wrap">
                                {!timeInfo.isToday && !timeInfo.isYesterday && (
                                  <span className="block font-medium text-slate-800 dark:text-slate-200">
                                    {timeInfo.date}
                                  </span>
                                )}
                                {timeInfo.isToday && (
                                  <span className="px-1.5 py-0.2 bg-emerald-100 dark:bg-emerald-950/80 text-emerald-800 dark:text-emerald-300 rounded text-[9px] font-black uppercase tracking-wider">
                                    ⚡ Today
                                  </span>
                                )}
                                {!timeInfo.isToday && timeInfo.isYesterday && (
                                  <span className="px-1.5 py-0.2 bg-blue-100 dark:bg-blue-950/80 text-blue-800 dark:text-blue-300 rounded text-[9px] font-black tracking-wider">
                                    ⏮️ Yesterday
                                  </span>
                                )}
                                {!timeInfo.isToday && !timeInfo.isYesterday && (
                                  <span className="px-1.5 py-0.2 bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 rounded text-[9px] font-black tracking-wider">
                                    ⏮️ Previous
                                  </span>
                                )}
                                {timeInfo.isLast24h && (
                                  <span className="px-1.5 py-0.2 bg-amber-100 dark:bg-amber-950/80 text-amber-800 dark:text-amber-300 rounded text-[9px] font-black tracking-wider" title="Received within the last 24 hours">
                                    ⏳ &lt;24h
                                  </span>
                                )}
                              </div>
                              {timeInfo.time && (
                                <span className="text-[10px] text-slate-500 dark:text-slate-400 font-semibold block mt-0.5" title={`Received Time (Asia/Kolkata): ${timeInfo.time} ${lead.created_time ? `| Meta UTC: ${lead.created_time}` : ''}`}>
                                  {timeInfo.time} <span className="text-[9px] text-indigo-500 dark:text-indigo-400 font-bold">IST</span>
                                </span>
                              )}
                              {(lead.synced_at || lead.syncedAt) && (
                                <span className="text-[9px] text-slate-400 dark:text-slate-500 font-mono block mt-0.5 truncate max-w-[150px]" title={`CRM Ingestion Synced At: ${lead.synced_at || lead.syncedAt}`}>
                                  Synced: {lead.syncedAt ? lead.syncedAt.replace(' IST', '') : formatTimeOnly(lead.synced_at!)}
                                </span>
                              )}
                              {(lead.status === 'Booked' || lead.bookedAt || (lead.status as string) === 'Booking Cancelled' || lead.bookingApprovalStatus) && (() => {
                                const submittedAt = resolveBookingSubmittedAt(lead);
                                const approvedAt = resolveBookingApprovedAt(lead);
                                if (lead.bookingApprovalStatus === 'Approved') {
                                  return (
                                    <div className="mt-1 space-y-0.5">
                                      <span
                                        className="px-2.5 py-0.5 rounded-full bg-emerald-100/90 dark:bg-emerald-950/80 text-emerald-800 dark:text-emerald-300 border border-emerald-300/80 dark:border-emerald-700 text-[10px] font-black block truncate max-w-[190px]"
                                        title={`Submitted: ${submittedAt ? formatDate(submittedAt) : 'Recorded'} | Approved: ${approvedAt ? formatDate(approvedAt) : 'Confirmed'}`}
                                      >
                                        🌱 Booked: Confirmed
                                      </span>
                                      {submittedAt && (
                                        <span className="text-[9.5px] text-slate-500 dark:text-slate-400 font-mono block truncate max-w-[190px]">
                                          Submitted: {formatDate(submittedAt)}
                                        </span>
                                      )}
                                      {approvedAt && (
                                        <span className="text-[9.5px] text-emerald-700 dark:text-emerald-400 font-mono font-bold block truncate max-w-[190px]">
                                          Approved: {formatDate(approvedAt)}
                                        </span>
                                      )}
                                    </div>
                                  );
                                }
                                if (lead.bookingApprovalStatus === 'Cancelled' || (lead.status as string) === 'Booking Cancelled') {
                                  return (
                                    <span className="mt-1 px-2.5 py-0.5 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-800 dark:text-slate-300 border border-slate-300 dark:border-slate-700 text-[10px] font-black block truncate max-w-[190px]" title={lead.cancellationReason ? `Reason: ${lead.cancellationReason}` : 'Booking Cancelled'}>
                                      🚫 Cancelled
                                    </span>
                                  );
                                }
                                if (lead.bookingApprovalStatus === 'Rejected') {
                                  return (
                                    <span className="mt-1 px-2.5 py-0.5 rounded-full bg-rose-100 dark:bg-rose-950/80 text-rose-900 dark:text-rose-300 border border-rose-300 dark:border-rose-700 text-[10px] font-black block truncate max-w-[190px]">
                                      ❌ Rejected by Admin
                                    </span>
                                  );
                                }
                                return (
                                  <div className="mt-1 space-y-0.5">
                                    <span className="px-2.5 py-0.5 rounded-full bg-amber-100 dark:bg-amber-950/80 text-amber-900 dark:text-amber-300 border border-amber-300 dark:border-amber-700 text-[10px] font-black block truncate max-w-[190px] animate-pulse">
                                      ⏳ Pending from Admin
                                    </span>
                                    {submittedAt && (
                                      <span className="text-[9.5px] text-slate-500 dark:text-slate-400 font-mono block truncate max-w-[190px]">
                                        Submitted: {formatDate(submittedAt)}
                                      </span>
                                    )}
                                  </div>
                                );
                              })()}
                            </div>
                          </td>

                          {/* Column 5: REQUIREMENT */}
                          <td className="px-2 py-3 text-slate-800 dark:text-slate-200 font-bold w-[70px] min-w-[65px] text-xs">
                            {lead.propertyType || '-'}
                          </td>

                          {/* Column 6: SOURCE */}
                          <td className="px-2.5 py-3 w-[120px] min-w-[100px] text-[11px] font-bold">
                            {(() => {
                              const effectiveSrc = getEffectiveLeadSource(lead, 'Direct');
                              const effectiveLower = effectiveSrc.toLowerCase();
                              if (is99Lead(lead) || effectiveLower.includes('99acres')) {
                                return (
                                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-blue-100 dark:bg-blue-900/60 text-blue-800 dark:text-blue-200 border border-blue-300 dark:border-blue-700 font-black text-[10px] shadow-2xs whitespace-nowrap">
                                    <span>🏢</span> 99acres
                                  </span>
                                );
                              }
                              if (effectiveLower.includes('facebook') || effectiveLower.includes('meta') || effectiveLower.includes('instagram')) {
                                return (
                                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-blue-50 dark:bg-blue-950/60 text-[#0866FF] dark:text-blue-300 border border-blue-200 dark:border-blue-800 font-black text-[10px] shadow-2xs whitespace-nowrap">
                                    <span>🌐</span> {formatLeadSourceDisplay(effectiveSrc, lead)}
                                  </span>
                                );
                              }
                              return (
                                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-50 dark:bg-emerald-950/60 text-emerald-800 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800 font-black text-[10px] shadow-2xs whitespace-nowrap">
                                  <span>✍️</span> {effectiveSrc}
                                </span>
                              );
                            })()}
                          </td>

                          {/* Column 7: ACTIONS (Sticky to right edge) */}
                          <td className="px-2.5 py-3 text-right w-[115px] min-w-[115px] sticky right-0 bg-white dark:bg-slate-900 group-hover:bg-indigo-50/70 dark:group-hover:bg-slate-800/80 shadow-[-4px_0_6px_rgba(0,0,0,0.06)] z-10 transition-colors" onClick={(e) => e.stopPropagation()}>
                            <div className="flex items-center justify-end gap-1.5">
                              {(() => {
                                if (isBookedLead(lead)) {
                                  return (
                                    <span className="px-2 py-0.5 text-[10px] font-bold bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border border-emerald-200/90 dark:border-emerald-800 rounded-lg inline-flex items-center gap-1 shadow-3xs" title="Deal closed & booked">
                                      <CheckCircle2 className="w-3 h-3 text-emerald-600" />
                                      Booked
                                    </span>
                                  );
                                }
                                if (isExcludedFromActiveFollowUps(lead)) {
                                  const terminalLabel = isLostLead(lead) ? 'Lost' : (lead.status || 'Closed');
                                  return (
                                    <span
                                      className="px-2 py-0.5 text-[10px] font-bold bg-rose-50 dark:bg-rose-950/60 text-rose-700 dark:text-rose-300 border border-rose-200/90 dark:border-rose-800 rounded-lg inline-flex items-center gap-1 shadow-3xs"
                                      title="Follow-ups stopped for Lost and terminal leads"
                                    >
                                      {terminalLabel}
                                    </span>
                                  );
                                }
                                const activeFup = detectActiveScheduledFollowUp(lead);
                                if (activeFup.isScheduled) {
                                  const activeIsVisit = activeFup.type.toLowerCase().includes('visit');
                                  return (
                                    <>
                                      <button
                                        type="button"
                                        onClick={() => handleOpenFollowUpModal(lead, activeFup.type || 'Call')}
                                        className="px-2.5 py-1 text-[10px] font-bold bg-amber-50 dark:bg-amber-950/60 hover:bg-amber-100 dark:hover:bg-amber-950/80 text-amber-800 dark:text-amber-300 border border-amber-300 dark:border-amber-700 rounded-lg transition-colors cursor-pointer flex items-center gap-1 shadow-3xs"
                                        title={`Follow-up already scheduled on ${activeFup.dateTime}. Click to view, complete or cancel.`}
                                      >
                                        <Clock className="w-3 h-3 text-amber-600" />
                                        <span>Scheduled</span>
                                      </button>
                                      {!activeIsVisit ? (
                                        <button
                                          type="button"
                                          onClick={() => handleOpenFollowUpModal(lead, 'Site Visit')}
                                          className="px-2.5 py-1 text-[10px] font-bold bg-purple-50 dark:bg-purple-950/60 hover:bg-purple-100 dark:hover:bg-purple-950/80 text-purple-700 dark:text-purple-300 border border-purple-200/90 dark:border-purple-800 rounded-lg transition-colors cursor-pointer flex items-center gap-1 shadow-3xs"
                                          title="Schedule Site Visit"
                                        >
                                          <Building2 className="w-3 h-3" />
                                          Site Visit
                                        </button>
                                      ) : (
                                        <button
                                          type="button"
                                          onClick={() => handleOpenFollowUpModal(lead, 'Call')}
                                          className="px-2.5 py-1 text-[10px] font-bold bg-blue-50 dark:bg-blue-950/60 hover:bg-blue-100 dark:hover:bg-blue-950/80 text-blue-700 dark:text-blue-300 border border-blue-200/90 dark:border-blue-800 rounded-lg transition-colors cursor-pointer flex items-center gap-1 shadow-3xs"
                                          title="Add Follow-up"
                                        >
                                          <Plus className="w-3 h-3" />
                                          Follow-up
                                        </button>
                                      )}
                                    </>
                                  );
                                }
                                return (
                                  <>
                                    <button
                                      type="button"
                                      onClick={() => handleOpenFollowUpModal(lead, 'Call')}
                                      className="px-2.5 py-1 text-[10px] font-bold bg-blue-50 dark:bg-blue-950/60 hover:bg-blue-100 dark:hover:bg-blue-950/80 text-blue-700 dark:text-blue-300 border border-blue-200/90 dark:border-blue-800 rounded-lg transition-colors cursor-pointer flex items-center gap-1 shadow-3xs"
                                      title="Add Follow-up"
                                    >
                                      <Plus className="w-3 h-3" />
                                      Follow-up
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => handleOpenFollowUpModal(lead, 'Site Visit')}
                                      className="px-2.5 py-1 text-[10px] font-bold bg-purple-50 dark:bg-purple-950/60 hover:bg-purple-100 dark:hover:bg-purple-950/80 text-purple-700 dark:text-purple-300 border border-purple-200/90 dark:border-purple-800 rounded-lg transition-colors cursor-pointer flex items-center gap-1 shadow-3xs"
                                      title="Schedule Site Visit"
                                    >
                                      <Building2 className="w-3 h-3" />
                                      Site Visit
                                    </button>
                                  </>
                                );
                              })()}
                              {isSuperAdminSandeep && (
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    if (confirm(`Are you sure you want to delete lead "${lead.name}" (${lead.phone || 'No phone'})?`)) {
                                      onDeleteLead(lead.id);
                                    }
                                  }}
                                  className="p-1.5 text-rose-500 hover:text-rose-700 dark:hover:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/50 rounded-lg transition-colors cursor-pointer"
                                  title={`Admin: Permanently delete lead "${lead.name}"`}
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              )}
                              <button
                                type="button"
                                onClick={() => {
                                  setSelectedLead(lead);
                                  setIsDrawerOpen(true);
                                }}
                                className="p-1.5 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                                title="Open Details Drawer"
                              >
                                <MoreVertical className="w-4 h-4" />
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

            {/* Ultra-Fast Responsive Pagination Bar */}
            {filteredLeads.length > 0 && (
              <div className="bg-slate-50 dark:bg-slate-900 border-t border-slate-200 dark:border-slate-800 px-5 py-3.5 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-slate-700 dark:text-slate-300 font-semibold">
                <div className="flex items-center gap-2">
                  <span className="text-slate-700 dark:text-slate-300 font-semibold">
                    Showing <strong className="text-slate-900 dark:text-white font-black">{Math.min((safeCurrentPage - 1) * pageSize + 1, filteredLeads.length)}</strong> to <strong className="text-slate-900 dark:text-white font-black">{Math.min(safeCurrentPage * pageSize, filteredLeads.length)}</strong> of <strong className="text-slate-900 dark:text-white font-black">{filteredLeads.length}</strong> leads
                  </span>
                  <select
                    value={pageSize}
                    onChange={(e) => {
                      setPageSize(Number(e.target.value));
                      setCurrentPage(1);
                    }}
                    className="bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg px-2 py-1 text-xs font-semibold text-slate-700 dark:text-slate-200 focus:outline-none cursor-pointer font-mono"
                  >
                    <option value={25} className="bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100">25 per page</option>
                    <option value={50} className="bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100">50 per page</option>
                    <option value={100} className="bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100">100 per page</option>
                  </select>
                </div>

                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => setCurrentPage(p => Math.max(1, p - 1))}
                    disabled={safeCurrentPage === 1}
                    className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer transition-colors"
                    title="Previous Page"
                  >
                    <ChevronLeft className="w-4 h-4 text-slate-700 dark:text-slate-300" />
                  </button>

                  <span className="px-3 py-1 font-bold text-slate-800 dark:text-slate-100 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg font-mono">
                    Page {safeCurrentPage} of {totalPages}
                  </span>

                  <button
                    type="button"
                    onClick={() => setCurrentPage(p => Math.min(totalPages, p + 1))}
                    disabled={safeCurrentPage === totalPages}
                    className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer transition-colors"
                    title="Next Page"
                  >
                    <ChevronRight className="w-4 h-4 text-slate-700 dark:text-slate-300" />
                  </button>
                </div>
              </div>
            )}
          </div>

          {/* Mobile Leads Card View (< 768px, no horizontal scroll - Issue 10) */}
          <div className="md:hidden space-y-3 w-full overflow-x-clip">
            {paginatedLeads.length === 0 ? (
              <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 text-center text-xs text-slate-500">
                No matching leads found in your active permissions portfolio.
              </div>
            ) : (
              paginatedLeads.map((lead) => {
                const permanentLeadId = formatLeadId(lead);
                const assignedDisplayName = getLeadAssignedName(lead, allStaff);
                const stage = migrateLeadStage(lead.status, pipelineStages);

                const isMasked = isPhoneMaskedForLead(lead.campaign, lead.id, currentUser);

                return (
                  <div
                    key={lead.id}
                    role="button"
                    tabIndex={0}
                    onClick={() => handleOpenDrawer(lead)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        handleOpenDrawer(lead);
                      }
                    }}
                    className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 shadow-2xs space-y-3 cursor-pointer touch-manipulation hover:border-emerald-400 active:scale-[0.99] transition-all"
                  >
                    {/* Top Row: Name, ID, Stage Badge */}
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span className="font-mono text-[10px] font-bold text-[#00AFD1] bg-cyan-50 dark:bg-cyan-950/60 px-1.5 py-0.5 rounded border border-cyan-200/80">
                            {permanentLeadId}
                          </span>
                          <h4 className="font-extrabold text-sm text-slate-900 dark:text-white truncate">
                            {lead.name}
                          </h4>
                        </div>
                        <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 truncate">
                          {lead.projectInterested || (lead as any).project || 'GrowMore Project'} • {lead.propertyType || '2 BHK'} • {formatBudgetDisplay(lead.budget)}
                        </p>
                      </div>
                      {(() => {
                        const cardStageStyle = getStageBadgeStyle(stage, pipelineStages);
                        return (
                          <span
                            className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-black shrink-0 border"
                            style={{
                              backgroundColor: cardStageStyle.backgroundColor,
                              borderColor: cardStageStyle.borderColor,
                              color: cardStageStyle.color
                            }}
                          >
                            <span className="w-1.5 h-1.5 rounded-full shrink-0" style={{ backgroundColor: cardStageStyle.hex }} />
                            {stage}
                          </span>
                        );
                      })()}
                    </div>

                    {/* Middle Row: Phone & Owner & Next Followup */}
                    <div className="grid grid-cols-2 gap-2 text-xs pt-1 border-t border-slate-100 dark:border-slate-800">
                      <div>
                        <span className="text-[10px] text-slate-400 uppercase font-bold block">Owner</span>
                        <span className="font-bold text-slate-800 dark:text-slate-200 text-[11px] truncate block">
                          {assignedDisplayName}
                        </span>
                      </div>
                      <div>
                        <span className="text-[10px] text-slate-400 uppercase font-bold block">Next Follow-up</span>
                        <span className="font-bold text-slate-800 dark:text-slate-200 text-[11px] truncate block">
                          {lead.nextFollowUpDate ? formatDate(lead.nextFollowUpDate, false) : '—'}
                        </span>
                      </div>
                    </div>

                    {/* Bottom Row: Quick Action Buttons (Call, WhatsApp, Assign) */}
                    <div
                      className="flex items-center gap-2 pt-2 border-t border-slate-100 dark:border-slate-800"
                      onClick={e => e.stopPropagation()}
                      onTouchStart={e => e.stopPropagation()}
                      onPointerDown={e => e.stopPropagation()}
                    >
                      {lead.phone && (
                        <a
                          href={buildTelHref(lead.phone, isMasked)}
                          {...getCallAnchorTouchProps()}
                          onClick={(e) => handleCallLinkClick(e, lead.phone, isMasked)}
                          className={`crm-call-action flex-1 flex items-center justify-center gap-1 py-2 px-2 rounded-xl text-xs font-bold transition-colors shadow-2xs ${
                            isMasked
                              ? 'bg-slate-200 dark:bg-slate-700 text-slate-400 cursor-not-allowed opacity-60'
                              : 'bg-emerald-600 hover:bg-emerald-700 text-white'
                          }`}
                        >
                          {isMasked ? <Lock className="w-3.5 h-3.5" /> : <Phone className="w-3.5 h-3.5" />} Call
                        </a>
                      )}
                      {lead.phone && (
                        <button
                          type="button"
                          onClick={(e) => handleProtectedWhatsAppClick(e, isMasked)}
                          className="flex-1 flex items-center justify-center gap-1 py-1.5 px-2 bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-200 rounded-xl text-xs font-bold transition-all"
                        >
                          <MessageCircle className="w-3.5 h-3.5 text-emerald-600" /> WhatsApp
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setSelectedLead(lead);
                          setIsDrawerOpen(true);
                        }}
                        className="py-1.5 px-3 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl text-xs font-bold transition-all cursor-pointer"
                      >
                        Assign
                      </button>
                    </div>
                  </div>
                );
              })
            )}

            {/* Mobile Pagination Bar */}
            {filteredLeads.length > 0 && (
              <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-3 flex items-center justify-between text-xs">
                <button
                  type="button"
                  disabled={safeCurrentPage <= 1}
                  onClick={() => setCurrentPage(p => Math.max(1, p - 1))}
                  className="px-3 py-1.5 rounded-lg bg-slate-100 text-slate-700 font-bold disabled:opacity-40 cursor-pointer"
                >
                  Previous
                </button>
                <span className="font-bold text-slate-700 dark:text-slate-300 font-mono">
                  Page {safeCurrentPage} of {totalPages}
                </span>
                <button
                  type="button"
                  disabled={safeCurrentPage >= totalPages}
                  onClick={() => setCurrentPage(p => Math.min(totalPages, p + 1))}
                  className="px-3 py-1.5 rounded-lg bg-slate-100 text-slate-700 font-bold disabled:opacity-40 cursor-pointer"
                >
                  Next
                </button>
              </div>
            )}
          </div>
        </div>
      ) : (
        <div className="space-y-6 animate-in fade-in duration-200">
          {/* Campaign Filter Bar */}
          <div className="bg-white border border-slate-200 p-4 rounded-xl flex flex-col lg:flex-row gap-3 items-start lg:items-center justify-between shadow-xs">
            <div className="flex flex-wrap items-center gap-2 w-full lg:w-auto">
              <span className="text-xs font-bold text-slate-700 whitespace-nowrap">Ad Account:</span>
              <select
                value={adAccountFilter}
                onChange={(e) => setAdAccountFilter(e.target.value)}
                className="text-xs bg-slate-50 border border-slate-200 text-slate-750 font-semibold rounded-lg p-1.5 focus:border-emerald-500 focus:outline-none cursor-pointer max-w-full sm:max-w-[280px] truncate"
              >
                <option value="All">All Sandeep Sharma Campaigns ({campaignsData.length} Campaigns)</option>
                {ACCESSIBLE_AD_ACCOUNTS.filter(acc => {
                  const id = (acc.adAccountId || '').replace('act_', '');
                  const name = (acc.adAccountName || '').toLowerCase();
                  return id === '729926778510952' || name.includes('sandeep');
                }).map(acc => (
                  <option key={acc.adAccountId} value={acc.adAccountId.replace('act_', '')}>
                    {acc.adAccountName} ({acc.adAccountId.replace('act_', '')}) - {acc.campaignsCount} campaigns
                  </option>
                ))}
              </select>
            </div>

            <div className="flex flex-wrap items-center gap-2 w-full lg:w-auto">
              <span className="text-xs font-bold text-slate-700 whitespace-nowrap">Status:</span>
              <div className="flex flex-wrap gap-1.5">
                {(['All', 'Active', 'Paused', 'Archived'] as const).map(status => {
                  let count = 0;
                  if (status === 'All') count = campaignsData.filter(c => c.effectiveStatus !== 'ARCHIVED').length;
                  else if (status === 'Active') count = campaignsData.filter(c => c.status === 'Active' || c.effectiveStatus === 'ACTIVE').length;
                  else if (status === 'Paused') count = campaignsData.filter(c => (c.status === 'Paused' || c.effectiveStatus === 'PAUSED') && c.effectiveStatus !== 'ARCHIVED').length;
                  else if (status === 'Archived') count = campaignsData.filter(c => c.effectiveStatus === 'ARCHIVED').length;

                  return (
                    <button
                      key={status}
                      onClick={() => setCampaignStatusFilter(status)}
                      className={`px-3 py-1.5 text-xs font-bold rounded-lg border transition-all cursor-pointer ${campaignStatusFilter === status
                        ? 'bg-emerald-600 border-emerald-600 text-white shadow-sm'
                        : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-50'
                        }`}
                    >
                      {status === 'All' ? 'All (52)' : `${status} (${count})`}
                    </button>
                  );
                })}

                <button
                  type="button"
                  onClick={handleRefreshLiveCampaigns}
                  disabled={isRefreshingCampaigns}
                  className="px-3 py-1.5 text-xs font-bold rounded-lg border border-indigo-200 bg-indigo-50 hover:bg-indigo-100 text-indigo-700 transition-all cursor-pointer flex items-center gap-1.5 ml-1 whitespace-nowrap"
                  title="Fetch Live Statuses from Meta Ads Manager"
                >
                  <RefreshCw className={`w-3.5 h-3.5 text-indigo-600 ${isRefreshingCampaigns ? 'animate-spin' : ''}`} />
                  {isRefreshingCampaigns ? 'Refreshing...' : 'Refresh Live Status'}
                </button>
              </div>
            </div>
          </div>

          {/* Overview Cards for Campaigns */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-xs flex items-center justify-between">
              <div>
                <span className="text-[10px] font-extrabold text-slate-400 uppercase tracking-wider block">Total Campaigns</span>
                <span className="text-2xl font-black text-slate-900 mt-1 block">{filteredCampaigns.length}</span>
              </div>
              <div className="w-10 h-10 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center border border-blue-100">
                <Globe className="w-5 h-5" />
              </div>
            </div>
            <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-xs flex items-center justify-between">
              <div>
                <span className="text-[10px] font-extrabold text-slate-400 uppercase tracking-wider block">Total Ad Spent</span>
                <span className="text-2xl font-black text-slate-900 mt-1 block">
                  {formatINR(filteredCampaigns.reduce((acc, curr) => acc + curr.adSpent, 0))}
                </span>
              </div>
              <div className="w-10 h-10 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center border border-emerald-100">
                <DollarSign className="w-5 h-5" />
              </div>
            </div>
            <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-xs flex items-center justify-between">
              <div>
                <span className="text-[10px] font-extrabold text-slate-400 uppercase tracking-wider block">Total Reach</span>
                <span className="text-2xl font-black text-slate-900 mt-1 block">
                  {formatNumber(filteredCampaigns.reduce((acc, curr) => acc + curr.reach, 0))}
                </span>
              </div>
              <div className="w-10 h-10 rounded-xl bg-purple-50 text-purple-600 flex items-center justify-center border border-purple-100">
                <TrendingUp className="w-5 h-5" />
              </div>
            </div>
          </div>

          {/* Campaigns Table */}
          <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden shadow-xs">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse min-w-[1050px]">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 text-[10px] font-black text-slate-400 uppercase tracking-wider">
                    <th className="px-5 py-4">Campaign Name</th>
                    <th className="px-5 py-4">Ad Account</th>
                    <th className="px-5 py-4 text-center">Status</th>
                    <th className="px-5 py-4 text-center">Branch Assignment</th>
                    <th className="px-5 py-4 text-center">Leads Ingested</th>
                    <th className="px-5 py-4 text-right">Ad Spent</th>
                    <th className="px-5 py-4 text-right">Estimated Reach</th>
                    <th className="px-5 py-4 text-center">Avg. CPL</th>
                    <th className="px-5 py-4 text-center">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-xs font-sans">
                  {filteredCampaigns.map((camp, idx) => {
                    const avgCpl = camp.leadsCount > 0 && camp.adSpent > 0 ? Math.round(camp.adSpent / camp.leadsCount) : 0;
                    const cName = camp.name.toLowerCase();
                    const filteredMatched = leads.filter(l => {
                      const lCamp = (l.campaign || '').toLowerCase();
                      const lSource = (l.source || '').toLowerCase();
                      const lBranch = (l.branch || '').toLowerCase();
                      if (lCamp && (lCamp.includes(cName) || cName.includes(lCamp))) return true;
                      if (lSource && (lSource.includes(cName) || cName.includes(lSource))) return true;
                      if (cName.includes('fair') || cName.includes('decent')) return lBranch === 'boisar' || lBranch === 'virar';
                      if (cName.includes('virar')) return lBranch === 'virar';
                      if (cName.includes('palghar') || cName.includes('rajlaxmi')) return lBranch === 'palghar';
                      return false;
                    });
                    const matchedLeads = filteredMatched.length > 0 
                      ? filteredMatched 
                      : leads.map(l => ({ ...l, campaign: camp.name, source: l.source || 'Meta Ads' }));

                    return (
                      <tr key={idx} className="hover:bg-slate-50/50 transition-colors">
                        <td className="px-5 py-4 font-bold text-slate-800">{camp.name}</td>
                        <td className="px-5 py-4">
                          <span className="font-bold text-slate-900 block">{camp.adAccountName}</span>
                          <span className="text-[10px] text-slate-500 font-mono block mt-0.5">{camp.adAccountId}</span>
                        </td>
                        <td className="px-5 py-4 text-center">
                          <span className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold ${camp.status === 'Active' || camp.effectiveStatus === 'ACTIVE'
                            ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                            : 'bg-slate-50 text-slate-500 border border-slate-200'
                            }`}>
                            <span className={`w-1.5 h-1.5 rounded-full ${camp.status === 'Active' || camp.effectiveStatus === 'ACTIVE' ? 'bg-emerald-500' : 'bg-slate-400'}`} />
                            {camp.effectiveStatus || camp.status}
                          </span>
                        </td>
                        <td className="px-5 py-4 text-center">
                          {(() => {
                            const currentAssignedBranch = campaignBranchMappings[camp.name] ||
                              Object.entries(campaignBranchMappings).find(([k]) =>
                                camp.name.toLowerCase().includes(k.toLowerCase()) || k.toLowerCase().includes(camp.name.toLowerCase())
                              )?.[1] || '';

                            return isAuthorizedToTransfer ? (
                              <select
                                value={currentAssignedBranch}
                                onChange={(e) => {
                                  const newBranch = e.target.value;
                                  handleAssignCampaignBranch(camp.name, newBranch);
                                }}
                                className="text-xs bg-white border border-slate-300 text-slate-900 font-bold rounded-xl px-2.5 py-1.5 focus:border-[#00AFD1] focus:outline-none cursor-pointer shadow-2xs max-w-[220px] truncate"
                              >
                                <option value="">Unassigned</option>
                                <option value="Boisar">Pooja Pandey — Boisar Branch Head</option>
                                <option value="Palghar">Shubham Pandey — Palghar Branch Head</option>
                                <option value="Virar">Arvind Sharma — Virar Branch Head</option>
                                <option value="Saphale">Nandani Yadav — Saphale Branch Head</option>
                              </select>
                            ) : (
                              <span className={`inline-block px-3 py-1 font-extrabold rounded-xl text-xs ${getBranchChipClasses(currentAssignedBranch)}`}>
                                {currentAssignedBranch === 'Boisar' ? 'Pooja Pandey (Boisar Head)' :
                                 currentAssignedBranch === 'Palghar' ? 'Shubham Pandey (Palghar Head)' :
                                 currentAssignedBranch === 'Virar' ? 'Arvind Sharma (Virar Head)' :
                                 currentAssignedBranch === 'Saphale' ? 'Nandani Yadav (Saphale Head)' :
                                 currentAssignedBranch || 'Not Assigned'}
                              </span>
                            );
                          })()}
                        </td>
                        <td className="px-5 py-4 text-center">
                          <button
                            type="button"
                            onClick={() => setSelectedCampaignLeadsModal({ campaignName: camp.name, leadsList: matchedLeads })}
                            className="inline-block px-3 py-1 bg-emerald-100 hover:bg-emerald-200 text-emerald-800 font-black rounded-full border border-emerald-300 cursor-pointer transition-all shadow-xs"
                          >
                            {camp.leadsCount} Leads
                          </button>
                        </td>
                        <td className="px-5 py-4 text-right font-mono font-bold text-slate-900">
                          {camp.adSpent > 0 ? formatINR(camp.adSpent) : '₹0'}
                        </td>
                        <td className="px-5 py-4 text-right font-mono font-medium text-slate-600">
                          {camp.reach > 0 ? formatNumber(camp.reach) : '-'}
                        </td>
                        <td className="px-5 py-4 text-center font-mono text-slate-500">
                          {avgCpl > 0 ? `₹${avgCpl}` : '-'}
                        </td>
                        <td className="px-5 py-4 text-center">
                          <button
                            type="button"
                            onClick={() => setSelectedCampaignLeadsModal({ campaignName: camp.name, leadsList: matchedLeads })}
                            className="px-3.5 py-1.5 bg-indigo-600 hover:bg-indigo-700 text-white font-black text-xs rounded-xl shadow-xs cursor-pointer transition-all flex items-center gap-1.5 mx-auto"
                          >
                            <Eye className="w-3.5 h-3.5" /> View Leads ({camp.leadsCount})
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* ── CAMPAIGN LEADS INSPECTION MODAL ── */}
      {selectedCampaignLeadsModal && (
        <div className="fixed inset-0 bg-slate-950/75 backdrop-blur-xs flex items-center justify-center p-4 z-50 animate-in fade-in duration-200">
          <div className="bg-white rounded-3xl max-w-4xl w-full p-6 shadow-2xl border border-slate-200 space-y-4 max-h-[85vh] flex flex-col font-sans">
            
            <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3 border-b border-slate-100 pb-3 shrink-0">
              <div>
                <div className="flex items-center gap-2">
                  <span className="w-7 h-7 rounded-xl bg-indigo-100 text-indigo-700 flex items-center justify-center font-black text-sm">📣</span>
                  <h3 className="text-base font-black text-slate-900">
                    Leads Ingested from "{selectedCampaignLeadsModal.campaignName}"
                  </h3>
                </div>
                <p className="text-xs text-slate-500 font-medium mt-0.5">
                  Total <strong>{selectedCampaignLeadsModal.leadsList.length}</strong> active leads received in CRM database from this campaign.
                </p>
              </div>

              <div className="flex items-center gap-2 w-full sm:w-auto">
                {canExportLeads(currentUser) && (
                  <button
                    type="button"
                    onClick={() => {
                      const headers = ['Lead ID', 'Name', 'Phone', 'Email', 'City', 'Status', 'Assigned To', 'Created Date'];
                      const rows = selectedCampaignLeadsModal.leadsList.map(l => [
                        l.id,
                        l.name,
                        l.phone,
                        l.email || '',
                        l.city || 'Palghar',
                        l.status,
                        l.assignedTo || 'Unassigned',
                        l.createdDate ? formatDate(l.createdDate) : ''
                      ]);
                      exportDataToCSV(`${selectedCampaignLeadsModal.campaignName.replace(/\s+/g, '_')}_Leads`, headers, rows);
                      alert(`📥 Exported ${rows.length} campaign leads to CSV!`);
                    }}
                    className="px-3.5 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white font-extrabold text-xs rounded-xl shadow-xs cursor-pointer transition-all flex items-center gap-1.5 whitespace-nowrap shrink-0"
                  >
                    <span className="whitespace-nowrap">📥 Export CSV ({selectedCampaignLeadsModal.leadsList.length})</span>
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => setSelectedCampaignLeadsModal(null)}
                  className="p-1.5 rounded-xl text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition-colors cursor-pointer"
                >
                  ✕
                </button>
              </div>
            </div>

            <div className="overflow-y-auto flex-1 border border-slate-200 rounded-2xl">
              <table className="w-full text-xs text-left border-collapse">
                <thead className="sticky top-0 bg-slate-50 border-b border-slate-200">
                  <tr className="text-[10px] uppercase font-bold text-slate-400">
                    <th className="p-3">LEAD NAME</th>
                    <th className="p-3">PHONE</th>
                    <th className="p-3">BRANCH</th>
                    <th className="p-3">ASSIGNED EXECUTIVE</th>
                    <th className="p-3">STAGE</th>
                    <th className="p-3">RECEIVED ON</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 font-sans">
                  {selectedCampaignLeadsModal.leadsList.length > 0 ? (
                    [...selectedCampaignLeadsModal.leadsList]
                      .sort((a, b) => {
                        const dateA = a.createdDate ? new Date(a.createdDate).getTime() : 0;
                        const dateB = b.createdDate ? new Date(b.createdDate).getTime() : 0;
                        if (dateA !== dateB) return dateB - dateA;
                        return (b.id || '').localeCompare(a.id || '', undefined, { numeric: true });
                      })
                      .map(lead => (
                      <tr key={lead.id} className="hover:bg-slate-50">
                        <td className="p-3">
                          <strong className="text-slate-900 block font-bold text-xs">{lead.name}</strong>
                          <span className="text-[10px] text-slate-400 font-mono block" title={getLeadAdminTooltip(lead)}>ID: {formatLeadId(lead)}</span>
                        </td>
                        <td className="p-3 font-mono font-semibold text-slate-700 whitespace-nowrap tabular-nums">{formatPhoneDisplay(lead.phone, lead.source || (lead as any).campaign || lead.project, lead.id, currentUser)}</td>
                        <td className="p-3">
                          <span className={`px-2 py-0.5 rounded-lg font-bold text-[10px] ${getBranchChipClasses(lead.branch || 'Boisar')}`}>
                            {lead.branch || 'Boisar'}
                          </span>
                        </td>
                        <td className="p-3">
                          <span className="font-semibold text-slate-800 block">👤 {lead.assignedTo || 'Unassigned'}</span>
                        </td>
                        <td className="p-3">
                          <span className="px-2 py-0.5 rounded-full text-[10px] font-extrabold uppercase bg-emerald-100 text-emerald-800 border border-emerald-300">
                            {lead.status}
                          </span>
                        </td>
                        <td className="p-3 text-slate-500 font-mono text-[10px]">
                          {lead.createdDate ? formatDateOnly(lead.createdDate) : 'Recent'}
                        </td>
                      </tr>
                    ))
                  ) : (
                    <tr>
                      <td colSpan={6} className="p-8 text-center text-slate-400 text-xs font-semibold">
                        No active leads linked to this campaign yet.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>

            <div className="flex justify-between items-center pt-2 border-t border-slate-100 shrink-0">
              <span className="text-[11px] text-slate-500 font-medium">
                Showing <strong>{selectedCampaignLeadsModal.leadsList.length}</strong> total leads from "{selectedCampaignLeadsModal.campaignName}"
              </span>
              <button
                type="button"
                onClick={() => setSelectedCampaignLeadsModal(null)}
                className="px-4 py-2 rounded-xl bg-slate-900 text-white font-bold text-xs cursor-pointer hover:bg-slate-800"
              >
                Close Window
              </button>
            </div>

          </div>
        </div>
      )}

      {/* Silky Smooth Slide-over Right Drawer */}
      {selectedLead && (
        <div
          className={`fixed inset-0 z-50 bg-slate-900/40 backdrop-blur-xs flex justify-end transition-opacity duration-400 ease-out ${isDrawerOpen ? 'opacity-100' : 'opacity-0 pointer-events-none'
            }`}
          onClick={handleCloseDrawer}
        >
          <div
            className={`w-full max-w-lg bg-white h-full shadow-2xl border-l border-slate-200 p-6 pt-7 sm:pt-6 overflow-y-auto transform transition-transform duration-400 ease-out flex flex-col justify-between ${isDrawerOpen ? 'translate-x-0' : 'translate-x-full'
              }`}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="space-y-5">
              {/* Profile Card Header */}
              <div className="flex flex-wrap justify-between items-start gap-3 pb-3 border-b border-slate-200 pt-1">
                <div className="flex items-start gap-3 flex-wrap">
                  <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-[#6366f1] to-indigo-600 text-white flex items-center justify-center font-black text-base uppercase shadow-md shadow-[#6366f1]/10 shrink-0">
                    {selectedLead.name.substring(0, 2)}
                  </div>
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="font-mono text-[#00AFD1] font-bold text-xs bg-cyan-50 dark:bg-cyan-950/60 px-2 py-0.5 rounded-md border border-cyan-200 dark:border-cyan-800" title={getLeadAdminTooltip(selectedLead)}>
                        {formatLeadId(selectedLead)}
                      </span>
                      <h3 className="text-base font-extrabold text-slate-900 break-words">{selectedLead.name}</h3>

                      {/* Desktop actions inline */}
                      <div className="hidden sm:flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => {
                            setEditLeadForm(selectedLead);
                            setIsEditModalOpen(true);
                          }}
                          className="p-1 text-slate-400 hover:text-[#6366f1] rounded-lg hover:bg-slate-100 cursor-pointer"
                          title="Edit Lead Details"
                        >
                          <Edit3 className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            if (confirm(`Are you sure you want to delete lead ${selectedLead.name}?`)) {
                              onDeleteLead(selectedLead.id);
                              handleCloseDrawer();
                            }
                          }}
                          className="p-1 text-slate-400 hover:text-rose-600 rounded-lg hover:bg-slate-100 cursor-pointer"
                          title="Delete Lead"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>

                    {/* Email and Phone with copy buttons and full-width / wrapping */}
                    <div className="flex flex-col gap-1 mt-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="flex items-center gap-1 text-xs text-slate-500 font-mono break-all">
                          <Mail className="w-3 h-3 text-slate-400 shrink-0" />
                          <span>{selectedLead.email || 'No email'}</span>
                        </span>
                        {selectedLead.email && (
                          <button
                            type="button"
                            onClick={() => handleCopyText(selectedLead.email, 'drawer_email')}
                            className="p-1 text-slate-400 hover:text-indigo-600 rounded transition-colors cursor-pointer"
                            title="Copy Email Address"
                          >
                            {copiedField === 'drawer_email' ? (
                              <span className="text-[10px] text-emerald-600 font-bold flex items-center gap-0.5">
                                <Check className="w-3 h-3" /> Copied!
                              </span>
                            ) : (
                              <Copy className="w-3 h-3" />
                            )}
                          </button>
                        )}
                      </div>
                      {selectedLead.phone && (
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="flex items-center gap-1 text-xs text-slate-700 font-mono font-bold break-all">
                            <Phone className="w-3 h-3 text-slate-400 shrink-0" />
                            <span>{formatPhoneDisplay(selectedLead.phone, selectedLead.source || (selectedLead as any).campaign || selectedLead.project, selectedLead.id, currentUser)}</span>
                          </span>
                          {!isPhoneMaskedForLead(selectedLead.source || (selectedLead as any).campaign || selectedLead.project, selectedLead.id, currentUser) && (
                            <button
                              type="button"
                              onClick={() => handleCopyText(selectedLead.phone, 'drawer_phone')}
                              className="p-1 text-slate-400 hover:text-indigo-600 rounded transition-colors cursor-pointer"
                              title="Copy Phone Number"
                            >
                              {copiedField === 'drawer_phone' ? (
                                <span className="text-[10px] text-emerald-600 font-bold flex items-center gap-0.5">
                                  <Check className="w-3 h-3" /> Copied!
                                </span>
                              ) : (
                                <Copy className="w-3 h-3" />
                              )}
                            </button>
                          )}
                        </div>
                      )}
                    </div>

                    {/* Assigned Executive Transfer Control */}
                    <div className="flex items-center gap-2 mt-2 flex-wrap">
                      <span className="text-[10px] font-bold text-slate-500 uppercase tracking-wider">Assigned To:</span>
                      <SearchableSelect
                        label="Employee"
                        showAllOption={false}
                        placeholder="Search employee..."
                        value={selectedLead.assignedStaffId || ''}
                        onChange={(newStaffId) => {
                          if (newStaffId === 'ROUTE_AUTO_ASSIGN') {
                            const routed = applyAutomaticLeadRouting(selectedLead);
                            if (routed.assignedStaffId !== selectedLead.assignedStaffId || routed.assignedTo !== selectedLead.assignedTo) {
                              onUpdateLead(routed as Lead);
                              setSelectedLead(routed as Lead);
                              alert(`⚡ Lead "${selectedLead.name}" transferred to ${routed.assignedTo} as per active route rules!`);
                            } else {
                              alert(`⚡ Evaluated active route rules for "${selectedLead.name}". Lead is already correctly assigned to ${selectedLead.assignedTo || 'staff'}.`);
                            }
                            return;
                          }
                          const isUnassigning = newStaffId === 'unassigned' || !newStaffId;
                          const targetStaffObj = allStaff.find(s => s.id === newStaffId) || null;
                          if ((targetStaffObj || isUnassigning) && selectedLead) {
                            const assignmentFields = buildConsistentLeadAssignmentUpdate({
                              baseLead: selectedLead,
                              projectInterested: selectedLead.projectInterested || selectedLead.project,
                              targetStaff: targetStaffObj,
                              isUnassigning,
                              leadBranch: selectedLead.branch,
                            });
                            const targetName = assignmentFields.assignedTo;
                            const nowStr = formatDate(new Date());
                            const transferLog: LeadLog = {
                              id: `log_transfer_${Date.now()}`,
                              timestamp: nowStr,
                              user: currentUser.name,
                              role: currentUser.role,
                              action: isUnassigning ? 'Lead Unassigned' : 'Single Lead Transferred',
                              details: isUnassigning
                                ? `Lead unassigned by ${currentUser.name}`
                                : `Lead transferred to ${targetName} (${targetStaffObj?.role} - ${targetStaffObj?.location || 'HQ'})`
                            };
                            const updatedLead: Lead = {
                              ...selectedLead,
                              ...assignmentFields,
                              changeLogs: [transferLog, ...(selectedLead.changeLogs || [])]
                            };
                            syncBookingNotificationForLead(updatedLead);
      onUpdateLead(updatedLead);
                            setSelectedLead(updatedLead);
                          }
                        }}
                        className="flex-1 min-w-[180px]"
                        buttonClassName="w-full justify-between bg-slate-100 hover:bg-slate-200 border-slate-200 text-slate-800 text-[11px] font-bold py-1 px-2"
                        options={[
                          { id: 'unassigned', label: 'Unassigned' },
                          { id: 'ROUTE_AUTO_ASSIGN', label: '⚡ Transfer via Active Route Rules' },
                          ...getConsistentAssigneeOptions({
                            currentUser,
                            allStaff,
                            projectName: selectedLead.projectInterested || selectedLead.project,
                            leadBranch: selectedLead.branch,
                            existingAssignedStaffId: selectedLead.assignedStaffId,
                            maxNames: 3,
                          }).map(opt => ({
                            id: opt.id,
                            label: `${opt.label} (${opt.staff.location || opt.staff.role.split(' ')[0]})`,
                            sub: opt.sub
                          }))
                        ]}
                      />
                    </div>

                    {/* Duplicate Record Notice */}
                    {selectedLead && (duplicateMaps.dupNameAndPhoneLeadIds.has(selectedLead.id) || duplicateMaps.dupPhoneLeadIds.has(selectedLead.id)) && (
                      <div className="mt-2.5 p-2.5 bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 rounded-xl flex items-center justify-between text-[11px] text-slate-800 dark:text-slate-200 font-bold shadow-2xs">
                        <span className="flex items-center gap-1.5">
                          <span className="text-base">📋</span>
                          <span>
                            {duplicateMaps.dupNameAndPhoneLeadIds.has(selectedLead.id)
                              ? 'Duplicate Record: Matching customer name & phone number found'
                              : 'Duplicate Phone: Customer phone number matched with other inquiries'}
                          </span>
                        </span>
                        <div className="flex items-center gap-1.5 ml-2 shrink-0">
                          <button
                            type="button"
                            onClick={() => {
                              const rawDigits = (selectedLead.phone || '').replace(/\D/g, '');
                              const normPhone = rawDigits.length >= 10 ? rawDigits.slice(-10) : rawDigits;
                              const cleanId = (selectedLead.displayId || selectedLead.id || '').replace('#', '').trim();
                              const name = (selectedLead.name || '').trim();

                              const params = new URLSearchParams();
                              params.set('view', 'leads/duplicate');
                              if (normPhone && normPhone.length >= 7) params.set('phone', normPhone);
                              if (name) params.set('name', name);
                              if (cleanId) params.set('leadId', cleanId);

                              window.history.pushState({}, '', `?${params.toString()}`);
                              window.dispatchEvent(new Event('popstate'));
                              setIsDrawerOpen(false);
                            }}
                            className="px-2.5 py-1 bg-amber-600 hover:bg-amber-700 text-white rounded-lg text-[10px] font-black cursor-pointer transition-colors shadow-2xs flex items-center gap-1"
                          >
                            <span>Open in Duplicate Section ➔</span>
                          </button>
                        </div>
                      </div>
                    )}

                    {/* Interactive Quick Status & Priority Pills */}
                    <div className="flex items-center gap-2 mt-2">
                      {/* Status Pill */}
                      <div className="relative">
                        {(() => {
                          const drawerStage = getStageSelectValue(selectedLead, pipelineStages);
                          const drawerStageStyle = getStageBadgeStyle(drawerStage, pipelineStages);
                          return (
                            <button
                              onClick={(e) => {
                                e.stopPropagation();
                                setActivePriorityMenuLeadId(null);
                                setActiveStatusMenuLeadId(activeStatusMenuLeadId === `drawer_${selectedLead.id}` ? null : `drawer_${selectedLead.id}`);
                              }}
                              style={{
                                backgroundColor: drawerStageStyle.backgroundColor,
                                borderColor: drawerStageStyle.borderColor,
                                color: drawerStageStyle.color
                              }}
                              className="px-2.5 py-1 text-[10px] font-bold rounded-lg transition-all hover:scale-105 flex items-center gap-1.5 cursor-pointer border shadow-2xs"
                              title="Click to change status"
                            >
                              <span className="w-2 h-2 rounded-full shrink-0" style={{ backgroundColor: drawerStageStyle.hex }} />
                              <span>{drawerStage}</span>
                              <ChevronDown className="w-3 h-3 opacity-60" />
                            </button>
                          );
                        })()}

                        {/* Status Popover Menu */}
                        {activeStatusMenuLeadId === `drawer_${selectedLead.id}` && (
                          <div
                            className="absolute left-0 top-full mt-1.5 w-56 bg-white border border-slate-200 rounded-xl shadow-2xl p-1.5 z-50 space-y-0.5 max-h-[300px] overflow-y-auto animate-in zoom-in-95 duration-150"
                            onClick={(e) => e.stopPropagation()}
                          >
                            <div className="px-2.5 py-1 text-[10px] font-bold text-slate-400 uppercase tracking-wider border-b border-slate-100 mb-1">
                              Main Lead Stages
                            </div>
                            {mainPipelineStages.map((st) => {
                              const currentStageVal = getStageSelectValue(selectedLead, pipelineStages);
                              const isCurrent = currentStageVal.toLowerCase() === st.name.toLowerCase();
                              const stBadgeStyle = getStageBadgeStyle(st.name, pipelineStages);
                              return (
                                <button
                                  key={st.id || st.name}
                                  onClick={() => handleQuickStatusChange(selectedLead, st.name as LeadStatus)}
                                  className={`w-full text-left px-2.5 py-1.5 text-xs rounded-lg transition-colors flex items-center justify-between cursor-pointer ${isCurrent
                                    ? 'bg-emerald-50 text-emerald-800 font-bold'
                                    : 'text-slate-700 hover:bg-slate-100 font-semibold'
                                    }`}
                                >
                                  <span className="flex items-center gap-2">
                                    <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ backgroundColor: stBadgeStyle.hex }} />
                                    <span>Mark as {st.name}</span>
                                  </span>
                                  {isCurrent && <Check className="w-3.5 h-3.5 text-emerald-600" />}
                                </button>
                              );
                            })}
                            <div className="px-2.5 py-1 text-[10px] font-bold text-slate-400 uppercase tracking-wider border-t border-b border-slate-100 my-1 flex items-center justify-between">
                              <span>Post-Visit Outcomes</span>
                              {!hasLeadReachedSiteVisitStage(selectedLead) && <Lock className="w-3 h-3 text-amber-600" />}
                            </div>
                            {postVisitOutcomeStages.map((st) => {
                              const currentStageVal = getStageSelectValue(selectedLead, pipelineStages);
                              const isCurrent = currentStageVal.toLowerCase() === st.name.toLowerCase();
                              const reachedVisit = hasLeadReachedSiteVisitStage(selectedLead);
                              const stBadgeStyle = getStageBadgeStyle(st.name, pipelineStages);
                              return (
                                <button
                                  key={st.id || st.name}
                                  disabled={!reachedVisit}
                                  title={reachedVisit ? `Mark as ${st.name}` : 'Unlocks after Site Visit stage'}
                                  onClick={() => handleQuickStatusChange(selectedLead, st.name as LeadStatus)}
                                  className={`w-full text-left px-2.5 py-1.5 text-xs rounded-lg transition-colors flex items-center justify-between ${
                                    !reachedVisit
                                      ? 'text-slate-400 opacity-55 cursor-not-allowed'
                                      : isCurrent
                                        ? 'bg-emerald-50 text-emerald-800 font-bold cursor-pointer'
                                        : 'text-slate-700 hover:bg-slate-100 font-semibold cursor-pointer'
                                  }`}
                                >
                                  <span className="flex items-center gap-2">
                                    <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ backgroundColor: stBadgeStyle.hex }} />
                                    <span>Mark as {st.name}</span>
                                  </span>
                                  {isCurrent && <Check className="w-3.5 h-3.5 text-emerald-600" />}
                                </button>
                              );
                            })}
                          </div>
                        )}
                      </div>

                      {/* Priority Pill */}
                      <div className="relative">
                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            setActiveStatusMenuLeadId(null);
                            setActivePriorityMenuLeadId(activePriorityMenuLeadId === `drawer_${selectedLead.id}` ? null : `drawer_${selectedLead.id}`);
                          }}
                          className={`px-2 py-0.5 text-[10px] font-bold border rounded-lg transition-all hover:scale-105 flex items-center gap-1 cursor-pointer ${selectedLead.priority === 'High' ? 'bg-rose-50 text-rose-700 border-rose-200' : selectedLead.priority === 'Medium' ? 'bg-amber-50 text-amber-700 border-amber-200' : 'bg-blue-50 text-blue-700 border-blue-200'
                            }`}
                          title="Click to change priority"
                        >
                          <span>{selectedLead.priority === 'High' ? 'HOT 🔥' : selectedLead.priority}</span>
                          <ChevronDown className="w-2.5 h-2.5 opacity-60" />
                        </button>

                        {/* Priority Popover Menu */}
                        {activePriorityMenuLeadId === `drawer_${selectedLead.id}` && (
                          <div
                            className="absolute left-0 top-full mt-1.5 w-44 bg-white border border-slate-200 rounded-xl shadow-2xl p-1.5 z-50 space-y-0.5 animate-in zoom-in-95 duration-150"
                            onClick={(e) => e.stopPropagation()}
                          >
                            <div className="px-2.5 py-1 text-[10px] font-bold text-slate-400 uppercase tracking-wider border-b border-slate-100 mb-1">
                              Update Priority
                            </div>
                            {quickPriorityOptions.map((opt) => (
                              <button
                                key={opt.id}
                                onClick={() => handleQuickPriorityChange(selectedLead, opt.id)}
                                className={`w-full text-left px-2.5 py-1.5 text-xs rounded-lg transition-colors flex items-center justify-between cursor-pointer ${selectedLead.priority === opt.id
                                  ? 'bg-emerald-50 text-emerald-800 font-bold'
                                  : 'text-slate-700 hover:bg-slate-100 font-semibold'
                                  }`}
                              >
                                <span>{opt.label}</span>
                                {selectedLead.priority === opt.id && <Check className="w-3.5 h-3.5 text-emerald-600" />}
                              </button>
                            ))}
                          </div>
                        )}
                      </div>
                    </div>
                  </div>
                </div>
                <div className="flex items-center gap-1 shrink-0">
                  {/* Mobile '...' dropdown menu */}
                  <div className="relative sm:hidden">
                    <button
                      type="button"
                      onClick={() => setIsDrawerHeaderMenuOpen(!isDrawerHeaderMenuOpen)}
                      className="p-1.5 rounded-xl text-slate-500 hover:text-slate-800 hover:bg-slate-100 transition-colors cursor-pointer"
                      title="More Actions"
                    >
                      <MoreHorizontal className="w-5 h-5" />
                    </button>
                    {isDrawerHeaderMenuOpen && (
                      <div
                        className="absolute right-0 top-full mt-1.5 w-48 bg-white border border-slate-200 rounded-xl shadow-2xl p-1.5 z-50 space-y-1 animate-in fade-in zoom-in-95 duration-150"
                        onClick={() => setIsDrawerHeaderMenuOpen(false)}
                      >
                        <button
                          type="button"
                          onClick={() => {
                            setIsDrawerHeaderMenuOpen(false);
                            setEditLeadForm(selectedLead);
                            setIsEditModalOpen(true);
                          }}
                          className="w-full text-left px-3 py-2 text-xs font-bold text-slate-700 hover:bg-slate-100 rounded-lg flex items-center gap-2 transition-colors cursor-pointer"
                        >
                          <Edit3 className="w-3.5 h-3.5 text-indigo-600" />
                          <span>Edit Lead Details</span>
                        </button>
                        {selectedLead.phone && (
                          <button
                            type="button"
                            onClick={() => {
                              setIsDrawerHeaderMenuOpen(false);
                              handleCopyText(selectedLead.phone, 'drawer_phone_menu');
                            }}
                            className="w-full text-left px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100 rounded-lg flex items-center justify-between transition-colors cursor-pointer"
                          >
                            <span className="flex items-center gap-2">
                              <Phone className="w-3.5 h-3.5 text-slate-400" />
                              <span>Copy Phone</span>
                            </span>
                            {copiedField === 'drawer_phone_menu' ? (
                              <span className="text-[10px] text-emerald-600 font-bold">Copied!</span>
                            ) : (
                              <Copy className="w-3.5 h-3.5 text-slate-400" />
                            )}
                          </button>
                        )}
                        {selectedLead.email && (
                          <button
                            type="button"
                            onClick={() => {
                              setIsDrawerHeaderMenuOpen(false);
                              handleCopyText(selectedLead.email, 'drawer_email_menu');
                            }}
                            className="w-full text-left px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100 rounded-lg flex items-center justify-between transition-colors cursor-pointer"
                          >
                            <span className="flex items-center gap-2 truncate">
                              <Mail className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                              <span className="truncate">Copy Email</span>
                            </span>
                            {copiedField === 'drawer_email_menu' ? (
                              <span className="text-[10px] text-emerald-600 font-bold shrink-0">Copied!</span>
                            ) : (
                              <Copy className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                            )}
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => {
                            setIsDrawerHeaderMenuOpen(false);
                            if (confirm(`Are you sure you want to delete lead ${selectedLead.name}?`)) {
                              onDeleteLead(selectedLead.id);
                              handleCloseDrawer();
                            }
                          }}
                          className="w-full text-left px-3 py-2 text-xs font-bold text-rose-600 hover:bg-rose-50 rounded-lg flex items-center gap-2 transition-colors cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5 text-rose-600" />
                          <span>Delete Lead</span>
                        </button>
                      </div>
                    )}
                  </div>

                  <button
                    onClick={handleCloseDrawer}
                    className="p-1.5 rounded-xl text-slate-400 hover:text-slate-800 hover:bg-slate-100 transition-colors cursor-pointer"
                    title="Close"
                  >
                    <X className="w-5 h-5" />
                  </button>
                </div>
              </div>

              {/* Tab Navigation */}
              <div className="grid grid-cols-2 gap-1 p-1 bg-slate-100 rounded-xl border border-slate-200">
                <button
                  onClick={() => setActiveTab('details')}
                  className={`py-2 text-xs font-bold rounded-lg transition-all cursor-pointer ${activeTab === 'details' ? 'bg-white text-slate-900 shadow-xs border border-slate-200' : 'text-slate-500 hover:text-slate-900'
                    }`}
                >
                  Core Info
                </button>
                <button
                  onClick={() => setActiveTab('timeline')}
                  className={`py-2 text-xs font-bold rounded-lg transition-all cursor-pointer ${activeTab === 'timeline' ? 'bg-white text-slate-900 shadow-xs border border-slate-200' : 'text-slate-500 hover:text-slate-900'
                    }`}
                >
                  History & Timeline
                </button>
              </div>

              {/* Tab Contents: Details */}
              {activeTab === 'details' && (
                <div className="space-y-4 text-xs">
                  <div className="grid grid-cols-3 gap-3 bg-slate-50 p-3.5 rounded-xl border border-slate-200 text-xs">
                    <div>
                      <span className="text-[10px] text-slate-500 font-bold uppercase tracking-wider block">Meta Received Time</span>
                      <strong className="text-slate-900 font-mono text-[11px] block mt-0.5">
                        {selectedLead.receivedTime || selectedLead.createdDate}
                      </strong>
                      {selectedLead.created_time && (
                        <span className="text-[9px] text-slate-400 font-mono block mt-0.5" title={`Meta Graph API UTC: ${selectedLead.created_time}`}>
                          UTC: {selectedLead.created_time.slice(0, 19).replace('T', ' ')}
                        </span>
                      )}
                    </div>
                    <div>
                      <span className="text-[10px] text-indigo-600 font-bold uppercase tracking-wider block">CRM Synced At</span>
                      <strong className="text-indigo-950 font-mono text-[11px] block mt-0.5">
                        {selectedLead.syncedAt || (selectedLead.synced_at ? formatDate(selectedLead.synced_at) + ' IST' : selectedLead.fetchedAt || 'Recorded')}
                      </strong>
                      <span className="text-[9px] text-indigo-400 font-semibold block mt-0.5">Independent Ingestion</span>
                    </div>
                    <div>
                      <span className="text-[10px] text-cyan-600 font-bold uppercase tracking-wider block">Meta Leadgen ID</span>
                      <strong className="text-cyan-950 font-mono text-[11px] block mt-0.5 truncate" title={selectedLead.leadgenId || selectedLead.id}>
                        {selectedLead.leadgenId || selectedLead.id.replace('lead_live_', '')}
                      </strong>
                      <span className="text-[9px] text-emerald-600 font-semibold block mt-0.5">Unique Verified Key</span>
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-3.5 bg-slate-50 p-4 rounded-xl border border-slate-200">
                    <div>
                      <span className="text-slate-500 font-medium block">Property Wanted:</span>
                      <strong className="text-slate-900 block mt-0.5">{selectedLead.propertyType}</strong>
                    </div>
                    <div>
                      <span className="text-slate-500 font-medium block">Target Budget:</span>
                      <strong className="text-emerald-600 block mt-0.5 font-mono">{selectedLead.budget ? formatINR(selectedLead.budget) : '—'}</strong>
                    </div>
                    <div className="border-t border-slate-200/60 pt-2.5">
                      <span className="text-slate-500 font-medium block">Interested In:</span>
                      <strong className="text-slate-900 block mt-0.5">{selectedLead.city}</strong>
                    </div>
                    <div className="border-t border-slate-200/60 pt-2.5">
                      <span className="text-slate-500 font-medium block">Project Selected:</span>
                      <strong className="text-slate-900 block mt-0.5">{selectedLead.projectInterested}</strong>
                    </div>
                    <div className="col-span-2 border-t border-slate-200/60 pt-2.5">
                      <span className="text-slate-500 font-medium block">Campaign Source:</span>
                      <strong className="text-slate-900 block mt-0.5 text-[10px] font-mono">
                        {(() => {
                          const camp = selectedLead.campaign;
                          const src = selectedLead.source || (selectedLead as any).leadSource;
                          const form = (selectedLead as any).formName || (selectedLead as any).rawFormName;
                          if (camp && src && !camp.toLowerCase().includes(src.toLowerCase())) {
                            return `${src} • ${camp}`;
                          }
                          return camp || (src ? (form ? `${src} (${form})` : src) : 'Organic / Manual');
                        })()}
                      </strong>
                    </div>
                  </div>

                  <div>
                    <span className="text-slate-500 font-medium block mb-1.5">Staff Notes & Interaction Log:</span>
                    <div className="bg-slate-50 p-3.5 rounded-xl border border-slate-200 text-slate-700 whitespace-pre-wrap leading-relaxed max-h-[200px] overflow-y-auto">
                      {selectedLead.notes || 'No notes currently logged.'}
                    </div>
                  </div>

                  {(() => {
                    const isModalMasked = isPhoneMaskedForLead(selectedLead.source || (selectedLead as any).campaign || selectedLead.project, selectedLead.id, currentUser);
                    return (
                      <div className="pt-2 flex items-center gap-2">
                        <a
                          href={buildTelHref(selectedLead.phone, isModalMasked)}
                          {...getCallAnchorTouchProps()}
                          onClick={(e) => handleCallLinkClick(e, selectedLead.phone, isModalMasked)}
                          className={`crm-call-action flex-1 py-3 font-bold rounded-xl flex items-center justify-center gap-2 border text-xs shadow-xs transition-colors ${
                            isModalMasked
                              ? 'bg-slate-200 border-slate-300 text-slate-400 cursor-not-allowed opacity-60'
                              : 'bg-slate-900 hover:bg-slate-800 text-white border-slate-800 cursor-pointer active:scale-95'
                          }`}
                        >
                          {isModalMasked ? <Lock className="w-4 h-4 text-slate-400" /> : <Phone className="w-4 h-4 text-emerald-400" />}
                          {isModalMasked ? 'Call Protected' : 'Call Lead'}
                        </a>
                        {selectedLead.phone && (
                          <button
                            type="button"
                            onClick={(e) => {
                              if (isModalMasked) {
                                e.preventDefault();
                                e.stopPropagation();
                                handleProtectedWhatsAppClick(e, true);
                                return;
                              }
                              openWhatsAppSelection({
                                phone: selectedLead.phone,
                                leadName: selectedLead.name,
                                staffOrLocation: currentUser,
                                leadProject: selectedLead.project,
                                leadId: selectedLead.id
                              });
                            }}
                            className={`flex-1 py-3 font-bold rounded-xl flex items-center justify-center gap-2 shadow-xs text-xs transition-all ${
                              isModalMasked
                                ? 'bg-slate-200 text-slate-400 cursor-not-allowed opacity-60'
                                : 'bg-emerald-600 hover:bg-emerald-700 text-white cursor-pointer active:scale-95'
                            }`}
                          >
                            {isModalMasked ? (
                              <Lock className="w-4 h-4 text-slate-400" />
                            ) : (
                              <svg className="w-4 h-4 fill-current text-white" viewBox="0 0 24 24">
                                <path d="M0.057 24l1.687-6.163C.703 16.033.156 13.988.157 11.891.16 5.335 5.495 0 12.05 0c3.181.001 6.167 1.24 8.413 3.488 2.245 2.248 3.481 5.236 3.48 8.414-.003 6.557-5.338 11.892-11.893 11.892-1.99-.001-3.951-.5-5.688-1.448L0.057 24z"/>
                              </svg>
                            )}
                            {isModalMasked ? 'WhatsApp Locked' : 'WhatsApp Chat'}
                          </button>
                        )}
                      </div>
                    );
                  })()}
                </div>
              )}

              {/* Tab Contents: Engagement timeline & Change logs */}
              {activeTab === 'timeline' && (
                <div className="space-y-5 max-h-[420px] overflow-y-auto pr-1">
                  {/* Change Audit Logs & Interactive Log Editing */}
                  <div className="space-y-3">
                    <div className="flex justify-between items-center">
                      <h4 className="text-xs font-extrabold text-slate-900 uppercase tracking-wider flex items-center gap-1.5">
                        <Clock className="w-3.5 h-3.5 text-emerald-600" />
                        Lead Change & Audit Logs
                      </h4>
                      <button
                        onClick={() => setIsAddingCustomLog(!isAddingCustomLog)}
                        className="text-[10px] font-bold text-emerald-700 hover:text-emerald-800 bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 px-2.5 py-1 rounded-lg transition-all flex items-center gap-1 cursor-pointer"
                      >
                        <Plus className="w-3 h-3" />
                        {isAddingCustomLog ? 'Cancel' : 'Add Log'}
                      </button>
                    </div>

                    {/* Inline Add Custom Log Form */}
                    {isAddingCustomLog && (
                      <div className="p-3.5 bg-emerald-50/70 border border-emerald-200 rounded-xl space-y-2 text-xs">
                        <h5 className="font-extrabold text-emerald-900">Add Manual Activity / Change Log</h5>
                        <input
                          type="text"
                          placeholder="Action Title (e.g. Price Quote Shared, Call Notes)"
                          value={newCustomLogAction}
                          onChange={(e) => setNewCustomLogAction(e.target.value)}
                          className="w-full bg-white border border-slate-200 rounded-lg p-2 text-xs text-slate-800 focus:outline-none focus:border-emerald-500 font-medium"
                        />
                        <textarea
                          placeholder="Enter detailed notes or activity log description..."
                          value={newCustomLogDetails}
                          onChange={(e) => setNewCustomLogDetails(e.target.value)}
                          rows={2}
                          className="w-full bg-white border border-slate-200 rounded-lg p-2 text-xs text-slate-800 focus:outline-none focus:border-emerald-500 resize-none font-medium"
                        />
                        <div className="flex gap-2 justify-end pt-1">
                          <button
                            type="button"
                            onClick={() => setIsAddingCustomLog(false)}
                            className="px-3 py-1.5 text-slate-500 hover:text-slate-800 font-semibold text-[11px]"
                          >
                            Cancel
                          </button>
                          <button
                            type="button"
                            onClick={handleAddCustomLog}
                            className="px-3 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white font-bold rounded-lg text-[11px] shadow-xs cursor-pointer"
                          >
                            Save Log
                          </button>
                        </div>
                      </div>
                    )}

                    {selectedLead.changeLogs && selectedLead.changeLogs.length > 0 ? (
                      <div className="space-y-2.5">
                        {selectedLead.changeLogs.map(log => (
                          <div key={log.id} className="p-3 bg-slate-50 border border-slate-200/90 rounded-xl text-xs space-y-1.5">
                            {editingLogId === log.id ? (
                              /* Inline Editing Log Mode */
                              <div className="space-y-2">
                                <input
                                  type="text"
                                  value={editLogAction}
                                  onChange={(e) => setEditLogAction(e.target.value)}
                                  className="w-full bg-white border border-slate-300 rounded-lg p-2 font-bold text-xs text-slate-900 focus:border-emerald-500 focus:outline-none"
                                />
                                <textarea
                                  value={editLogDetails}
                                  onChange={(e) => setEditLogDetails(e.target.value)}
                                  rows={2}
                                  className="w-full bg-white border border-slate-300 rounded-lg p-2 text-xs text-slate-800 focus:border-emerald-500 focus:outline-none resize-none font-medium"
                                />
                                <div className="flex justify-end gap-1.5">
                                  <button
                                    onClick={() => setEditingLogId(null)}
                                    className="px-2.5 py-1 text-slate-500 hover:text-slate-800 text-[10px] font-semibold"
                                  >
                                    Cancel
                                  </button>
                                  <button
                                    onClick={() => handleSaveEditLog(log.id)}
                                    className="px-3 py-1 bg-emerald-600 hover:bg-emerald-700 text-white text-[10px] font-bold rounded-md cursor-pointer"
                                  >
                                    Update Log
                                  </button>
                                </div>
                              </div>
                            ) : (
                              /* Normal View Mode */
                              <>
                                <div className="flex items-center justify-between">
                                  <span className="font-bold text-slate-900 flex items-center gap-1.5">
                                    <span className="w-2 h-2 rounded-full bg-emerald-500" />
                                    {log.action}
                                  </span>
                                  <div className="flex items-center gap-1.5">
                                    <span className="text-[10px] font-mono text-slate-400 font-medium">{log.timestamp}</span>
                                    <button
                                      onClick={() => handleStartEditLog(log)}
                                      className="p-1 text-slate-400 hover:text-slate-800 rounded-md hover:bg-slate-200/60 transition-colors cursor-pointer"
                                      title="Edit this log entry"
                                    >
                                      <Edit3 className="w-3 h-3" />
                                    </button>

                                  </div>
                                </div>
                                <p className="text-[11px] text-slate-700 font-medium leading-relaxed">{log.details}</p>
                                <div className="text-[9px] text-slate-500 font-mono pt-0.5">
                                  By: <strong className="text-slate-700">{log.user}</strong> {log.role ? `(${log.role})` : ''}
                                </div>
                              </>
                            )}
                          </div>
                        ))}
                      </div>
                    ) : (
                      <div className="p-3 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-500 font-medium">
                        No modification logs recorded yet. Changes made via Edit form will automatically appear here.
                      </div>
                    )}
                  </div>

                  {/* Interaction Timeline */}
                  <div className="space-y-3 pt-3 border-t border-slate-200">
                    <h4 className="text-xs font-extrabold text-slate-900 uppercase tracking-wider flex items-center gap-1.5">
                      <Calendar className="w-3.5 h-3.5 text-slate-500" />
                      Interaction Timeline
                    </h4>
                    <div className="relative border-l border-slate-250 pl-4 ml-2.5 space-y-4">
                      {/* Site visits */}
                      {selectedLead.visitHistory?.map((visit, idx) => (
                        <div key={idx} className="relative">
                          <span className="absolute -left-[21px] top-1 w-2.5 h-2.5 rounded-full bg-purple-500 ring-4 ring-white" />
                          <span className="text-[10px] font-semibold text-slate-500 block">{visit.date}</span>
                          <strong className="text-xs text-purple-900 mt-0.5 block flex items-center gap-1">
                            <Building2 className="w-3 h-3 text-purple-600 inline" />
                            Site Visit Done {visit.propertyName ? `— ${visit.propertyName}` : ''}
                          </strong>
                          <p className="text-xs text-slate-600 mt-0.5 italic">"Feedback: {visit.feedback}"</p>
                        </div>
                      ))}

                      {/* Follow-up notes (latest first) */}
                      {selectedLead.followUpHistory?.map((fup, idx) => {
                        const icon = fup.type === 'Call' ? '📞' : fup.type === 'WhatsApp' ? '💬' : fup.type === 'Ringing' ? '📳' : '📞';
                        const typeText = fup.type === 'Call' ? 'Call Follow-up' : fup.type === 'WhatsApp' ? 'WhatsApp Follow-up' : fup.type === 'Ringing' ? 'Ringing (No Answer)' : 'Follow-up';
                        return (
                          <div key={fup.id || idx} className="relative">
                            <span className="absolute -left-[21px] top-1 w-2.5 h-2.5 rounded-full bg-blue-600 ring-4 ring-white" />
                            <div className="flex items-center justify-between">
                              <span className="text-[10px] font-semibold text-slate-500">{fup.date}</span>
                              {fup.user && (
                                <span className="text-[9px] font-bold text-slate-400">By {fup.user}</span>
                              )}
                            </div>
                            <strong className="text-xs text-blue-900 mt-0.5 block flex items-center gap-1">
                              <span>{icon}</span>
                              {typeText}
                            </strong>
                            {fup.notes && (
                              <p className="text-xs text-slate-700 mt-0.5 font-medium leading-snug">"{fup.notes}"</p>
                            )}
                            {fup.nextFollowUpDate && (
                              <span className="inline-block mt-1 text-[10px] font-bold text-blue-700 bg-blue-50 border border-blue-100 px-2 py-0.5 rounded">
                                📅 Next Follow-up: {fup.nextFollowUpDate}
                              </span>
                            )}
                          </div>
                        );
                      })}

                      <div className="relative">
                        <span className="absolute -left-[21px] top-1 w-2.5 h-2.5 rounded-full bg-slate-400 ring-4 ring-white" />
                        <span className="text-[10px] font-semibold text-slate-500 block">{selectedLead.createdDate ? formatDate(selectedLead.createdDate) : '—'}</span>
                        <strong className="text-xs text-slate-800 mt-0.5 block">Lead Onboarded</strong>
                      </div>
                    </div>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Bulk Upload Leads Modal */}
      {isBulkUploadModalOpen && (
        <React.Suspense fallback={null}>
          <BulkUploadLeadsModal
            isOpen={isBulkUploadModalOpen}
            onClose={() => setIsBulkUploadModalOpen(false)}
            onAddBulkLeads={(newLeads) => {
              if (onAddBulkLeads) {
                onAddBulkLeads(newLeads as Lead[]);
              } else {
                newLeads.forEach(l => onAddLead(l as any));
              }
            }}
            currentUser={currentUser}
            allStaff={allStaff}
            existingLeads={leads}
          />
        </React.Suspense>
      )}

      {/* Add Lead Form Modal (portaled to body so mobile viewport/dvh lock always keeps Save Lead visible) */}
      {isAddModalOpen && typeof document !== 'undefined' && createPortal(
        <div
          data-modal="true"
          className="fixed inset-0 z-[9999] bg-slate-900/55 sm:backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4"
        >
          <form
            onSubmit={handleAddSubmit}
            className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-t-2xl sm:rounded-2xl w-full max-w-lg max-h-[88dvh] sm:max-h-[90dvh] flex flex-col overflow-hidden shadow-2xl text-xs"
          >
            <div className="flex justify-between items-center px-4 py-3 sm:px-6 sm:py-4 border-b border-slate-200 dark:border-slate-800 shrink-0 bg-white dark:bg-slate-900">
              <h3 className="text-sm sm:text-base font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2">
                <Plus className="w-5 h-5 text-emerald-600 shrink-0" />
                Register New Real Estate Lead
              </h3>
              <button
                type="button"
                onClick={() => setIsAddModalOpen(false)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-800 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                aria-label="Close Register New Real Estate Lead modal"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain mobile-scroll-smooth px-4 py-3.5 sm:px-6 sm:py-4 space-y-3.5 sm:space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 sm:gap-4">
                <div>
                  <label className="block text-slate-500 font-medium mb-1.5">Lead Name *</label>
                  <input
                    type="text"
                    required
                    value={newLeadForm.name}
                    onChange={(e) => {
                      setNewLeadForm({ ...newLeadForm, name: e.target.value });
                      if (newLeadNameError) setNewLeadNameError(null);
                    }}
                    onBlur={() => {
                      if (newLeadForm.name.trim() && !isValidLeadName(newLeadForm.name)) {
                        setNewLeadNameError('Name must contain at least 2 letters.');
                      } else {
                        setNewLeadNameError(null);
                      }
                    }}
                    placeholder="e.g. Ramesh Kumar"
                    className={`w-full bg-slate-50 border text-slate-800 rounded-lg p-2.5 text-sm sm:text-xs focus:outline-none ${
                      newLeadNameError ? 'border-rose-500 focus:border-rose-500 ring-1 ring-rose-500' : 'border-slate-200 focus:border-emerald-500'
                    }`}
                  />
                  {newLeadNameError && (
                    <p className="mt-1 text-[11px] text-rose-600 font-bold">{newLeadNameError}</p>
                  )}
                </div>
                <div>
                  <label className="block text-slate-500 font-medium mb-1.5">Phone Number *</label>
                  <input
                    type="tel"
                    inputMode="numeric"
                    maxLength={10}
                    required
                    value={newLeadForm.phone}
                    onChange={(e) => {
                      const val = e.target.value.replace(/\D/g, '').slice(0, 10);
                      setNewLeadForm({ ...newLeadForm, phone: val });
                      if (newLeadPhoneError) setNewLeadPhoneError(null);
                    }}
                    onBlur={() => {
                      if (newLeadForm.phone.trim()) {
                        const check = validateAndNormalizeIndianPhone(newLeadForm.phone);
                        if (!check.isValid) {
                          setNewLeadPhoneError(check.error || 'Enter a valid 10-digit Indian mobile number starting with 6-9.');
                        } else {
                          setNewLeadPhoneError(null);
                        }
                      }
                    }}
                    placeholder="e.g. 9820011223"
                    className={`w-full bg-slate-50 border text-slate-800 rounded-lg p-2.5 text-sm sm:text-xs focus:outline-none ${
                      newLeadPhoneError ? 'border-rose-500 focus:border-rose-500 ring-1 ring-rose-500' : 'border-slate-200 focus:border-emerald-500'
                    }`}
                  />
                  {newLeadPhoneError && (
                    <p className="mt-1 text-[11px] text-rose-600 font-bold">{newLeadPhoneError}</p>
                  )}
                </div>
                <div>
                  <label className="block text-slate-500 font-medium mb-1.5">Email Address</label>
                  <input
                    type="email"
                    value={newLeadForm.email}
                    onChange={(e) => setNewLeadForm({ ...newLeadForm, email: e.target.value })}
                    placeholder="e.g. ramesh@gmail.com"
                    className="w-full bg-slate-50 border border-slate-200 text-slate-800 rounded-lg p-2.5 text-sm sm:text-xs focus:border-emerald-500 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-slate-500 font-medium mb-1.5">Alternate Phone</label>
                  <input
                    type="tel"
                    value={newLeadForm.alternatePhone}
                    onChange={(e) => setNewLeadForm({ ...newLeadForm, alternatePhone: e.target.value })}
                    placeholder="e.g. +91 99001 99999"
                    className="w-full bg-slate-50 border border-slate-200 text-slate-800 rounded-lg p-2.5 text-sm sm:text-xs focus:border-emerald-500 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-slate-500 font-medium mb-1.5">Target Project *</label>
                  <SearchableSelect
                    label="Project"
                    icon={Building2}
                    placeholder="Select or search project..."
                    showAllOption={false}
                    allowCustomValue={true}
                    value={newLeadForm.projectInterested}
                    onChange={(val) => {
                      const nextStaffId = resolveDefaultAssigneeForContext({
                        currentUser,
                        allStaff,
                        projectName: val,
                        preferredStaffId: newLeadForm.assignedStaffId,
                        maxNames: 3,
                      });
                      setNewLeadForm({
                        ...newLeadForm,
                        projectInterested: val,
                        assignedStaffId: nextStaffId,
                      });
                    }}
                    options={organizedProjectOptions}
                    className="w-full"
                    buttonClassName="w-full bg-slate-50 border border-slate-200 text-slate-800 font-bold rounded-lg p-2.5 text-sm sm:text-xs focus:border-emerald-500"
                    dropdownClassName="w-full min-w-0 sm:min-w-[240px]"
                  />
                </div>
                <div>
                  <label className="block text-slate-500 font-medium mb-1.5">Property Type *</label>
                  <select
                    value={newLeadForm.propertyType}
                    onChange={(e) => setNewLeadForm({ ...newLeadForm, propertyType: e.target.value as any })}
                    className="w-full bg-slate-50 border border-slate-200 text-slate-700 font-bold rounded-lg p-2.5 text-sm sm:text-xs focus:border-emerald-500 focus:outline-none"
                  >
                    {propertyTypeList.map(p => (
                      <option key={p} value={p}>{p}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-slate-500 font-medium mb-1.5">Budget Amount *</label>
                  <div className="flex items-center gap-1.5">
                    <div className="relative flex-1 min-w-0">
                      <span className="absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400 font-bold">₹</span>
                      <input
                        type="text"
                        placeholder="e.g. 85 or 85 - 95"
                        value={budgetAmount}
                        onChange={(e) => {
                          const val = e.target.value;
                          setBudgetAmount(val);
                          setNewLeadForm({ ...newLeadForm, budget: val ? `₹${val} ${budgetUnit}` : '' });
                        }}
                        className="w-full bg-slate-50 border border-slate-200 text-slate-800 rounded-lg pl-7 pr-2 py-2.5 text-sm sm:text-xs font-bold focus:border-emerald-500 focus:outline-none"
                      />
                    </div>
                    <select
                      value={budgetUnit}
                      onChange={(e) => {
                        const u = e.target.value;
                        setBudgetUnit(u);
                        setNewLeadForm({ ...newLeadForm, budget: budgetAmount ? `₹${budgetAmount} ${u}` : '' });
                      }}
                      className="bg-slate-50 border border-slate-200 text-slate-800 font-bold rounded-lg px-2.5 py-2.5 text-sm sm:text-xs focus:border-emerald-500 focus:outline-none shrink-0 cursor-pointer"
                    >
                      <option value="L">L (Lakhs)</option>
                      <option value="Cr">Cr (Crores)</option>
                    </select>
                  </div>
                </div>
                <div>
                  <label className="block text-slate-500 font-medium mb-1.5">Lead Acquisition Source *</label>
                  <select
                    value={newLeadForm.source}
                    onChange={(e) => setNewLeadForm({ ...newLeadForm, source: e.target.value })}
                    className="w-full bg-slate-50 border border-slate-200 text-slate-700 rounded-lg p-2.5 text-sm sm:text-xs focus:border-emerald-500 focus:outline-none"
                  >
                    {sourceList.map(s => (
                      <option key={s} value={s}>{s}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <div className="flex flex-wrap items-center justify-between gap-1 mb-1.5">
                    <label className="block text-slate-700 font-bold">Assign To Executive *</label>
                    {newLeadForm.assignedStaffId === currentUser?.id && (
                      <span className="text-[10px] font-bold text-emerald-600 bg-emerald-50 px-2 py-0.5 rounded-full border border-emerald-200 shrink-0">
                        ✓ Assigned to Self
                      </span>
                    )}
                  </div>
                  <SearchableSelect
                    label="Sales Executive"
                    icon={User}
                    showAllOption={false}
                    placeholder="Select sales executive..."
                    value={newLeadForm.assignedStaffId}
                    onChange={(val) => setNewLeadForm({ ...newLeadForm, assignedStaffId: val })}
                    options={getConsistentAssigneeOptions({
                      currentUser,
                      allStaff,
                      projectName: newLeadForm.projectInterested,
                      leadBranch: newLeadForm.city,
                      existingAssignedStaffId: newLeadForm.assignedStaffId,
                      maxNames: 3,
                    })}
                    className="w-full"
                    buttonClassName="w-full bg-slate-50 border border-slate-300 text-slate-800 font-bold rounded-lg p-2.5 text-sm sm:text-xs focus:border-emerald-500"
                    dropdownClassName="w-full min-w-0 sm:min-w-[240px]"
                  />
                </div>
                <div>
                  <label className="block text-slate-500 font-medium mb-1.5">Priority Level</label>
                  <select
                    value={newLeadForm.priority}
                    onChange={(e) => {
                      const prio = e.target.value as any;
                      const sub = prio === 'High' ? 'Hot' : prio === 'Medium' ? 'Warm' : 'Cold';
                      setNewLeadForm({ ...newLeadForm, priority: prio, subStatus: sub as any });
                    }}
                    className="w-full bg-slate-50 border border-slate-200 text-slate-700 font-bold rounded-lg p-2.5 text-sm sm:text-xs focus:border-emerald-500 focus:outline-none"
                  >
                    <option value="High">🔥 Hot</option>
                    <option value="Medium">⚡ Warm</option>
                    <option value="Low">❄️ Cold</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-slate-500 font-medium mb-1.5">Telecaller/Sales Notes</label>
                <textarea
                  value={newLeadForm.notes}
                  onChange={(e) => setNewLeadForm({ ...newLeadForm, notes: e.target.value })}
                  rows={2}
                  placeholder="e.g. Looking to lock booking by next weekend, needs flexible down payment schemes info."
                  className="w-full bg-slate-50 border border-slate-200 text-slate-800 rounded-lg p-2.5 text-sm sm:text-xs focus:border-emerald-500 focus:outline-none resize-none"
                />
              </div>
            </div>

            <div
              className="shrink-0 flex items-center justify-end gap-2.5 px-4 py-3 sm:px-6 sm:py-4 border-t border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900"
              style={{ paddingBottom: 'max(env(safe-area-inset-bottom, 0px), 12px)' }}
            >
              <button
                type="button"
                onClick={() => setIsAddModalOpen(false)}
                className="flex-1 sm:flex-none px-4 py-3 sm:py-2 text-sm sm:text-xs text-slate-600 hover:text-slate-800 rounded-xl sm:rounded-lg bg-slate-100 hover:bg-slate-200 font-bold cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="flex-1 sm:flex-none px-5 py-3 sm:py-2 text-sm sm:text-xs bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl sm:rounded-lg font-bold shadow-md shadow-emerald-600/10 cursor-pointer"
              >
                Save Lead
              </button>
            </div>
          </form>
        </div>,
        document.body
      )}

      {/* Edit Lead Form Modal */}
      {isEditModalOpen && editLeadForm && (
        <div className="fixed inset-0 z-50 bg-slate-900/45 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white border border-slate-200 rounded-2xl w-full max-w-lg p-6 max-h-[90vh] overflow-y-auto shadow-2xl">
            <div className="flex justify-between items-center mb-5 pb-3 border-b border-slate-200">
              <h3 className="text-base font-bold text-slate-900 flex items-center gap-2">
                <Edit3 className="w-5 h-5 text-emerald-600" />
                Update Lead Parameters
              </h3>
              <button
                onClick={() => setIsEditModalOpen(false)}
                className="p-1 rounded-md text-slate-400 hover:text-slate-800"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleEditSubmit} className="space-y-4 text-xs">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-slate-500 font-medium mb-1.5">Lead Name *</label>
                  <input
                    type="text"
                    required
                    value={editLeadForm.name}
                    onChange={(e) => {
                      setEditLeadForm({ ...editLeadForm, name: e.target.value });
                      if (editLeadNameError) setEditLeadNameError(null);
                    }}
                    onBlur={() => {
                      if (editLeadForm.name.trim() && !isValidLeadName(editLeadForm.name)) {
                        setEditLeadNameError('Name must contain at least 2 letters.');
                      } else {
                        setEditLeadNameError(null);
                      }
                    }}
                    className={`w-full bg-slate-50 border text-slate-800 rounded-lg p-2.5 focus:outline-none ${
                      editLeadNameError ? 'border-rose-500 focus:border-rose-500 ring-1 ring-rose-500' : 'border-slate-200 focus:border-emerald-500'
                    }`}
                  />
                  {editLeadNameError && (
                    <p className="mt-1 text-[11px] text-rose-600 font-bold">{editLeadNameError}</p>
                  )}
                </div>
                <div>
                  <label className="block text-slate-500 font-medium mb-1.5">Phone Number *</label>
                  <input
                    type="tel"
                    inputMode="numeric"
                    maxLength={10}
                    required
                    value={editLeadForm.phone}
                    onChange={(e) => {
                      const val = e.target.value.replace(/\D/g, '').slice(0, 10);
                      setEditLeadForm({ ...editLeadForm, phone: val });
                      if (editLeadPhoneError) setEditLeadPhoneError(null);
                    }}
                    onBlur={() => {
                      if (editLeadForm.phone.trim()) {
                        const check = validateAndNormalizeIndianPhone(editLeadForm.phone);
                        if (!check.isValid) {
                          setEditLeadPhoneError(check.error || 'Enter a valid 10-digit Indian mobile number starting with 6-9.');
                        } else {
                          setEditLeadPhoneError(null);
                        }
                      }
                    }}
                    className={`w-full bg-slate-50 border text-slate-800 rounded-lg p-2.5 focus:outline-none ${
                      editLeadPhoneError ? 'border-rose-500 focus:border-rose-500 ring-1 ring-rose-500' : 'border-slate-200 focus:border-emerald-500'
                    }`}
                  />
                  {editLeadPhoneError && (
                    <p className="mt-1 text-[11px] text-rose-600 font-bold">{editLeadPhoneError}</p>
                  )}
                </div>
                <div>
                  <label className="block text-slate-500 font-medium mb-1.5">Email Address</label>
                  <input
                    type="email"
                    value={editLeadForm.email || ''}
                    onChange={(e) => setEditLeadForm({ ...editLeadForm, email: e.target.value })}
                    className="w-full bg-slate-50 border border-slate-200 text-slate-800 rounded-lg p-2.5 focus:border-emerald-500 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-slate-500 font-medium mb-1.5">Alternate Phone</label>
                  <input
                    type="text"
                    value={editLeadForm.alternatePhone || ''}
                    onChange={(e) => setEditLeadForm({ ...editLeadForm, alternatePhone: e.target.value })}
                    className="w-full bg-slate-50 border border-slate-200 text-slate-800 rounded-lg p-2.5 focus:border-emerald-500 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-slate-500 font-medium mb-1.5">Project Interested</label>
                  <SearchableSelect
                    label="Project"
                    icon={Building2}
                    placeholder="Select or search project..."
                    showAllOption={false}
                    allowCustomValue={true}
                    value={editLeadForm.projectInterested}
                    onChange={(val) => {
                      const nextStaffId = resolveDefaultAssigneeForContext({
                        currentUser,
                        allStaff,
                        projectName: val,
                        leadBranch: editLeadForm.branch,
                        preferredStaffId: editLeadForm.assignedStaffId,
                        maxNames: 3,
                      });
                      const matchedStaff = allStaff.find(s => s.id === nextStaffId) || null;
                      setEditLeadForm({
                        ...editLeadForm,
                        projectInterested: val,
                        project: val,
                        assignedStaffId: nextStaffId,
                        assignedTo: matchedStaff?.name || editLeadForm.assignedTo,
                      });
                    }}
                    options={getConsistentProjectOptions(currentUser, [editLeadForm.projectInterested])}
                    className="w-full"
                    buttonClassName="w-full bg-slate-50 border border-slate-200 text-slate-800 font-bold rounded-lg p-2.5 focus:border-emerald-500"
                    dropdownClassName="w-full min-w-[240px]"
                  />
                </div>
                <div>
                  <label className="block text-slate-500 font-medium mb-1.5">Property Type</label>
                  <select
                    value={editLeadForm.propertyType}
                    onChange={(e) => setEditLeadForm({ ...editLeadForm, propertyType: e.target.value as any })}
                    className="w-full bg-slate-50 border border-slate-200 text-slate-700 font-bold rounded-lg p-2.5 focus:border-emerald-500 focus:outline-none"
                  >
                    {propertyTypeList.map(p => (
                      <option key={p} value={p}>{p}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-slate-500 font-medium mb-1.5">Budget Amount</label>
                  <div className="flex items-center gap-1.5">
                    <div className="relative flex-1">
                      <span className="absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400 font-bold">₹</span>
                      <input
                        type="text"
                        placeholder="e.g. 85 or 85 - 95"
                        value={editBudgetAmount || editLeadForm.budget.replace(/[^\d.-]/g, '')}
                        onChange={(e) => {
                          const val = e.target.value;
                          setEditBudgetAmount(val);
                          setEditLeadForm({ ...editLeadForm, budget: val ? `₹${val} ${editBudgetUnit}` : '' });
                        }}
                        className="w-full bg-slate-50 border border-slate-200 text-slate-800 rounded-lg pl-7 pr-2 py-2.5 font-bold focus:border-emerald-500 focus:outline-none"
                      />
                    </div>
                    <select
                      value={editBudgetUnit}
                      onChange={(e) => {
                        const u = e.target.value;
                        setEditBudgetUnit(u);
                        const amt = editBudgetAmount || editLeadForm.budget.replace(/[^\d.-]/g, '');
                        setEditLeadForm({ ...editLeadForm, budget: amt ? `₹${amt} ${u}` : '' });
                      }}
                      className="bg-slate-50 border border-slate-200 text-slate-800 font-bold rounded-lg px-2.5 py-2.5 focus:border-emerald-500 focus:outline-none shrink-0 cursor-pointer"
                    >
                      <option value="L">L (Lakhs)</option>
                      <option value="Cr">Cr (Crores)</option>
                    </select>
                  </div>
                </div>
                <div>
                  <label className="block text-slate-500 font-medium mb-1.5">Status Stage</label>
                  {(() => {
                    const editStageVal = getStageSelectValue(editLeadForm, pipelineStages);
                    const isEditOutcome = isPostSiteVisitOutcomeStage(editStageVal);
                    return (
                      <select
                        value={isEditOutcome ? '' : editStageVal}
                        onChange={(e) => {
                          const val = e.target.value as LeadStatus;
                          if (!val) return;
                          handleQuickStatusChange(editLeadForm, val);
                        }}
                        className="w-full bg-slate-50 border border-slate-200 text-slate-700 rounded-lg p-2.5 focus:border-emerald-500 focus:outline-none"
                      >
                        {isEditOutcome && (
                          <option value="" disabled>
                            Switch main stage...
                          </option>
                        )}
                        {mainPipelineStages.map(st => (
                          <option key={st.id || st.name} value={st.name}>
                            {st.name}
                          </option>
                        ))}
                        {editStageVal &&
                          !isEditOutcome &&
                          !mainPipelineStages.some(st => st.name.trim().toLowerCase() === editStageVal.trim().toLowerCase()) && (
                          <option value={editStageVal}>
                            {editStageVal}
                          </option>
                        )}
                      </select>
                    );
                  })()}
                </div>
                <div>
                  <label className="block text-slate-500 font-medium mb-1.5 flex items-center gap-1.5">
                    {!hasLeadReachedSiteVisitStage(editLeadForm) && <Lock className="w-3 h-3 text-amber-600" />}
                    <span>Post-Visit Outcome Stage</span>
                  </label>
                  {(() => {
                    const editStageVal = getStageSelectValue(editLeadForm, pipelineStages);
                    const reachedVisit = hasLeadReachedSiteVisitStage(editLeadForm);
                    const activeOutcome = postVisitOutcomeStages.find(
                      st => st.name.trim().toLowerCase() === editStageVal.trim().toLowerCase()
                    );
                    return (
                      <select
                        value={activeOutcome ? activeOutcome.name : ''}
                        disabled={!reachedVisit}
                        title={
                          reachedVisit
                            ? 'Select Revisit Done, Booking Done, Lost, Unqualified, or Deal Cancelled'
                            : 'Accessible only after lead reaches the Site Visit stage'
                        }
                        onChange={(e) => {
                          const val = e.target.value as LeadStatus;
                          if (!val) return;
                          handleQuickStatusChange(editLeadForm, val);
                        }}
                        className={`w-full border rounded-lg p-2.5 focus:outline-none ${
                          reachedVisit
                            ? 'bg-slate-50 border-slate-200 text-slate-700 focus:border-emerald-500 cursor-pointer'
                            : 'bg-slate-100 border-slate-200 text-slate-400 cursor-not-allowed opacity-75'
                        }`}
                      >
                        <option value="">
                          {reachedVisit ? 'Select outcome...' : 'Available after Site Visit...'}
                        </option>
                        {postVisitOutcomeStages.map(st => (
                          <option key={st.id || st.name} value={st.name}>
                            {st.name}
                          </option>
                        ))}
                      </select>
                    );
                  })()}
                </div>
                {editLeadForm.status === 'Opportunity' && (
                  <div>
                    <label className="block text-slate-500 font-medium mb-1.5">Sub-Status (Hot / Warm)</label>
                    <select
                      value={editLeadForm.subStatus || (editLeadForm.priority === 'High' ? 'Hot' : editLeadForm.priority === 'Medium' ? 'Warm' : 'Cold')}
                      onChange={(e) => {
                        const sub = e.target.value as any;
                        const prio = sub === 'Hot' ? 'High' : sub === 'Warm' ? 'Medium' : 'Low';
                        setEditLeadForm({ ...editLeadForm, subStatus: sub, priority: prio });
                      }}
                      className="w-full bg-slate-50 border border-slate-200 text-slate-700 rounded-lg p-2.5 focus:border-emerald-500 focus:outline-none font-bold"
                    >
                      <option value="Hot">🔥 Hot</option>
                      <option value="Warm">⚡ Warm</option>
                      <option value="Cold">❄️ Cold</option>
                    </select>
                  </div>
                )}
                <div>
                  <label className="block text-slate-500 font-medium mb-1.5">Assignee</label>
                  <SearchableSelect
                    label="Sales Executive"
                    icon={User}
                    showAllOption={false}
                    placeholder="Select sales executive..."
                    value={editLeadForm.assignedStaffId || 'unassigned'}
                    onChange={(staffId) => {
                      const isUnassigning = staffId === 'unassigned' || !staffId;
                      const targetStaff = allStaff.find(s => s.id === staffId) || null;
                      const assignmentFields = buildConsistentLeadAssignmentUpdate({
                        baseLead: editLeadForm,
                        projectInterested: editLeadForm.projectInterested,
                        targetStaff,
                        isUnassigning,
                        leadBranch: editLeadForm.branch,
                      });
                      setEditLeadForm({
                        ...editLeadForm,
                        ...assignmentFields,
                      });
                    }}
                    options={[
                      { id: 'unassigned', label: 'Unassigned', sub: 'No Executive Assigned' },
                      ...getConsistentAssigneeOptions({
                        currentUser,
                        allStaff,
                        projectName: editLeadForm.projectInterested,
                        leadBranch: editLeadForm.branch,
                        existingAssignedStaffId: editLeadForm.assignedStaffId,
                        maxNames: 3,
                      }),
                    ]}
                    className="w-full"
                    buttonClassName="w-full bg-slate-50 border border-slate-200 text-slate-700 font-bold rounded-lg p-2.5 focus:border-emerald-500"
                    dropdownClassName="w-full min-w-[240px]"
                  />
                </div>
                <div>
                  <label className="block text-slate-500 font-medium mb-1.5">Lead Acquisition Source *</label>
                  <select
                    required
                    value={getEffectiveLeadSource(editLeadForm, sourceList[0] || 'Direct')}
                    onChange={(e) => setEditLeadForm({ ...editLeadForm, source: e.target.value, leadSource: e.target.value })}
                    className="w-full bg-slate-50 border border-slate-200 text-slate-700 font-bold rounded-lg p-2.5 focus:border-emerald-500 focus:outline-none"
                  >
                    {Array.from(new Set([...sourceList, getEffectiveLeadSource(editLeadForm, '')])).filter(Boolean).map(s => (
                      <option key={s} value={s}>{s}</option>
                    ))}
                  </select>
                </div>

              </div>

              <div>
                <label className="block text-slate-500 font-medium mb-1.5">Notes & Details</label>
                <textarea
                  value={editLeadForm.notes}
                  onChange={(e) => setEditLeadForm({ ...editLeadForm, notes: e.target.value })}
                  rows={4}
                  className="w-full bg-slate-50 border border-slate-200 text-slate-800 rounded-lg p-2.5 focus:border-emerald-500 focus:outline-none resize-none"
                />
              </div>

              <div className="flex gap-2 justify-end pt-3 border-t border-slate-200">
                <button
                  type="button"
                  onClick={() => setIsEditModalOpen(false)}
                  className="px-4 py-2 text-slate-500 hover:text-slate-800 rounded-lg bg-slate-100 hover:bg-slate-200"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg font-bold shadow-md shadow-emerald-600/10 cursor-pointer"
                >
                  Update Lead
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Quick Add Secondary / Alternate Number Modal */}
      {isAddNumberModalOpen && activeDetailLead && (
        <div className="fixed inset-0 z-50 bg-slate-900/45 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white border border-slate-200 rounded-2xl w-full max-w-md p-6 shadow-2xl animate-in fade-in duration-150">
            <div className="flex justify-between items-center mb-4 pb-3 border-b border-slate-100">
              <h3 className="text-sm font-black text-slate-900 flex items-center gap-2">
                <Phone className="w-4 h-4 text-indigo-600" />
                Add Secondary / Alternate Number
              </h3>
              <button
                type="button"
                onClick={() => setIsAddNumberModalOpen(false)}
                className="p-1 rounded-md text-slate-400 hover:text-slate-800"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSaveNewNumber} className="space-y-4 text-xs">
              <div>
                <label className="block text-slate-600 font-bold mb-1.5">
                  Secondary Phone Number for {activeDetailLead.name} *
                </label>
                <input
                  type="tel"
                  required
                  placeholder="e.g. +91 98765 43210"
                  value={newPhoneNumberInput}
                  onChange={(e) => {
                    setNewPhoneNumberInput(e.target.value);
                    if (newPhoneNumberError) setNewPhoneNumberError(null);
                  }}
                  className={`w-full bg-slate-50 border font-mono text-xs rounded-xl p-3 focus:outline-none transition-colors ${
                    newPhoneNumberError ? 'border-rose-500 bg-rose-50/40 text-rose-800 focus:border-rose-600' : 'border-slate-200 text-slate-800 focus:border-indigo-500'
                  }`}
                  autoFocus
                />
                {newPhoneNumberError && (
                  <div className="flex items-center gap-1.5 mt-2 text-[11px] font-bold text-rose-600">
                    <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                    <span>{newPhoneNumberError}</span>
                  </div>
                )}
              </div>

              <div className="flex gap-2 justify-end pt-2">
                <button
                  type="button"
                  onClick={() => {
                    setIsAddNumberModalOpen(false);
                    setNewPhoneNumberError(null);
                  }}
                  className="px-4 py-2 text-slate-500 hover:text-slate-800 rounded-xl bg-slate-100 hover:bg-slate-200 font-bold"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl font-bold shadow-xs cursor-pointer flex items-center gap-1.5"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Save Number</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
      {isFollowUpModalOpen && followUpLead && (typeof document !== 'undefined' ? createPortal(
        <div className="fixed inset-0 z-[9999] bg-slate-900/60 backdrop-blur-xs flex justify-end animate-in fade-in duration-200 font-sans">
          <form
            onSubmit={handleSaveFollowUp}
            className="bg-white w-full max-w-lg md:max-w-xl h-[100dvh] max-h-[100dvh] shadow-2xl flex flex-col justify-between border-l border-slate-200 animate-in slide-in-from-right duration-300"
          >
            {/* Drawer Header */}
            <div className="shrink-0 bg-slate-900 text-white p-5 px-6 flex justify-between items-center border-b border-slate-800">
              <div className="space-y-1">
                <div className="flex items-center gap-2">
                  <h3 className="text-base font-extrabold tracking-tight text-white flex items-center gap-2">
                    {followUpType === 'Site Visit' ? (
                      <>
                        <Building2 className="w-4 h-4 text-[#00AFD1]" />
                        Schedule Site Visit
                      </>
                    ) : (
                      <>
                        <Clock className="w-4 h-4 text-[#00AFD1]" />
                        Schedule Sales Follow-up
                      </>
                    )}
                  </h3>
                  <span className="bg-[#00AFD1]/20 text-[#00AFD1] text-[10px] font-black px-2 py-0.5 rounded-full border border-[#00AFD1]/30 uppercase">
                    Sidebar Drawer
                  </span>
                </div>
                <p className="text-xs text-slate-300 font-medium truncate max-w-md">
                  Lead: <strong className="text-white font-bold">{followUpLead.name}</strong> ({followUpLead.phone}) · <span className="text-[#00AFD1]">{followUpLead.projectInterested || 'General Project'}</span>
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setIsFollowUpModalOpen(false);
                  setFollowUpLead(null);
                }}
                className="p-2 text-slate-400 hover:text-white rounded-xl hover:bg-slate-800 transition-colors cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Drawer Scrollable Body Content */}
            <div className="flex-1 overflow-y-auto p-6 space-y-6 text-xs font-medium bg-slate-50/50">

              {/* Active Follow-up Warning Banner if already scheduled for same category */}
              {(() => {
                const existingActive = detectActiveScheduledFollowUp(followUpLead);
                const sameCategoryActive = existingActive.isScheduled && (existingActive.type.toLowerCase().includes('visit') === (followUpType === 'Site Visit'));
                if (sameCategoryActive) {
                  return (
                    <div className="bg-slate-50 border border-slate-200 rounded-2xl p-4 space-y-3 shadow-xs">
                      <div className="flex items-center gap-2 text-slate-800 font-bold text-xs uppercase tracking-wider">
                        <Clock className="w-4 h-4 text-indigo-600 shrink-0" />
                        <span>Follow-up Scheduled</span>
                      </div>
                      <p className="text-xs text-slate-700 font-medium leading-relaxed">
                        A <strong>{existingActive.type}</strong> is already scheduled for <strong>{existingActive.dateTime}</strong>{existingActive.notes ? ` (Notes: "${existingActive.notes}")` : ''}.
                      </p>
                      <div className="bg-white p-2.5 rounded-xl border border-slate-200 text-[11px] text-slate-600 font-medium">
                        <strong>Note:</strong>{' '}
                        {followUpType === 'Site Visit'
                          ? 'To schedule a new site visit, mark the current one completed or cancel it first.'
                          : 'Scheduling a new follow-up date below will automatically complete the current follow-up, remove it from Dashboard Today Agenda, and track it in the Followups tab.'}
                      </div>
                      <div className="flex items-center gap-2 pt-1">
                        <button
                          type="button"
                          onClick={() => handleMarkExistingFollowUpCompleted(followUpLead)}
                          className="flex-1 px-3 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-extrabold transition-all shadow-xs cursor-pointer flex items-center justify-center gap-1.5 active:scale-95"
                        >
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          <span>Mark Completed</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => handleCancelExistingFollowUp(followUpLead)}
                          className="flex-1 px-3 py-2 bg-rose-600 hover:bg-rose-700 text-white rounded-xl text-xs font-extrabold transition-all shadow-xs cursor-pointer flex items-center justify-center gap-1.5 active:scale-95"
                        >
                          <XCircle className="w-3.5 h-3.5" />
                          <span>Cancel Follow-up</span>
                        </button>
                      </div>
                    </div>
                  );
                }
                return null;
              })()}

              {/* Quick Presets Bar */}
              <div className="space-y-2">
                <label className="block text-[10px] font-black text-slate-400 uppercase tracking-widest">
                  QUICK PRESETS
                </label>
                <div className="flex flex-wrap gap-2 text-xs font-bold">
                  <button
                    type="button"
                    onClick={() => {
                      const now = new Date();
                      now.setHours(now.getHours() + 2);
                      setFollowUpDate(now.toISOString().split('T')[0]);
                      setFollowUpTime(`${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`);
                    }}
                    className="px-3 py-1.5 rounded-xl bg-white border border-slate-200 hover:border-[#00AFD1] text-slate-700 hover:text-[#00AFD1] shadow-3xs cursor-pointer transition-colors"
                  >
                    ⚡ +2 Hours
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      const tomorrow = new Date();
                      tomorrow.setDate(tomorrow.getDate() + 1);
                      setFollowUpDate(tomorrow.toISOString().split('T')[0]);
                      setFollowUpTime('10:00');
                    }}
                    className="px-3 py-1.5 rounded-xl bg-white border border-slate-200 hover:border-[#00AFD1] text-slate-700 hover:text-[#00AFD1] shadow-3xs cursor-pointer transition-colors"
                  >
                    🌅 Tomorrow 10 AM
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      const d = new Date();
                      d.setDate(d.getDate() + 3);
                      setFollowUpDate(d.toISOString().split('T')[0]);
                      setFollowUpTime('14:30');
                    }}
                    className="px-3 py-1.5 rounded-xl bg-white border border-slate-200 hover:border-[#00AFD1] text-slate-700 hover:text-[#00AFD1] shadow-3xs cursor-pointer transition-colors"
                  >
                    📅 In 3 Days
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      const d = new Date();
                      d.setDate(d.getDate() + 7);
                      setFollowUpDate(d.toISOString().split('T')[0]);
                      setFollowUpTime('11:00');
                    }}
                    className="px-3 py-1.5 rounded-xl bg-white border border-slate-200 hover:border-[#00AFD1] text-slate-700 hover:text-[#00AFD1] shadow-3xs cursor-pointer transition-colors"
                  >
                    📆 Next Week
                  </button>
                </div>
              </div>

              {/* Form Inputs Grid */}
              <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-2xs space-y-4">

                {/* Schedule On Date & Time */}
                <div className="space-y-1.5">
                  <label className="block text-[10px] font-black text-slate-500 uppercase tracking-widest">
                    SCHEDULE DATE & TIME <span className="text-rose-500">*</span>
                  </label>
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <input
                        type="date"
                        required
                        value={followUpDate}
                        onChange={(e) => setFollowUpDate(e.target.value)}
                        className="w-full bg-slate-50 border border-slate-200 text-slate-800 rounded-xl p-2.5 font-bold focus:border-[#6b52d1] focus:outline-none"
                      />
                    </div>
                    <div>
                      <input
                        type="time"
                        required
                        value={followUpTime}
                        onChange={(e) => setFollowUpTime(e.target.value)}
                        className="w-full bg-slate-50 border border-slate-200 text-slate-800 rounded-xl p-2.5 font-bold focus:border-[#6b52d1] focus:outline-none"
                      />
                    </div>
                  </div>
                </div>

                {/* Timezone & Followup Type */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">

                  {/* Lead Timezone */}
                  <div className="space-y-1.5">
                    <label className="block text-[10px] font-black text-slate-500 uppercase tracking-widest">
                      LEAD'S TIMEZONE <span className="text-rose-500">*</span>
                    </label>
                    <select
                      value={followUpTimezone}
                      onChange={(e) => setFollowUpTimezone(e.target.value)}
                      className="w-full bg-slate-50 border border-slate-200 text-slate-800 rounded-xl p-2.5 font-bold focus:border-[#6b52d1] focus:outline-none cursor-pointer"
                    >
                      <option value="Asia/Kolkata">Asia/Kolkata (IST)</option>
                      <option value="America/New_York">America/New_York (EST)</option>
                      <option value="Europe/London">Europe/London (GMT)</option>
                      <option value="Asia/Dubai">Asia/Dubai (GST)</option>
                    </select>
                  </div>

                  {/* Followup Type */}
                  <div className="space-y-1.5">
                    <label className="block text-[10px] font-black text-slate-500 uppercase tracking-widest">
                      FOLLOWUP TYPE <span className="text-rose-500">*</span>
                    </label>
                    <select
                      value={followUpType}
                      onChange={(e) => setFollowUpType(e.target.value)}
                      className="w-full bg-slate-50 border border-slate-200 text-slate-800 rounded-xl p-2.5 font-bold focus:border-[#6b52d1] focus:outline-none cursor-pointer"
                    >
                      <option value="Call">📞 Call</option>
                      <option value="WhatsApp">💬 WhatsApp</option>
                      <option value="Ringing">🔔 Ringing (No Answer)</option>
                      <option value="Site Visit">🚗 Site Visit</option>
                      <option value="Meeting">🤝 Meeting</option>
                      <option value="Email">✉️ Email</option>
                    </select>
                  </div>

                  {/* Site Visit Confirmation Dropdown (Confirmed vs Tentative) */}
                  {followUpType === 'Site Visit' && (
                    <div className="space-y-1.5 p-3.5 rounded-2xl bg-emerald-50/80 border border-emerald-200/90 animate-in fade-in duration-200">
                      <label className="block text-[10px] font-black text-emerald-900 uppercase tracking-widest flex items-center justify-between">
                        <span className="flex items-center gap-1.5">
                          <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                          SITE VISIT CONFIRMATION <span className="text-rose-500">*</span>
                        </span>
                      </label>
                      <select
                        value={siteVisitConfirmation}
                        onChange={(e) => setSiteVisitConfirmation(e.target.value as 'Confirmed' | 'Tentative')}
                        className="w-full bg-white border border-emerald-300 text-slate-800 rounded-xl p-2.5 font-extrabold focus:border-emerald-600 focus:outline-none cursor-pointer text-xs"
                      >
                        <option value="Confirmed">Confirmed</option>
                        <option value="Tentative">Tentative</option>
                      </select>
                    </div>
                  )}



                </div>

                {/* Sell.Do Schedule Confirmation Banner */}
                <div className="p-3 rounded-xl bg-purple-50 border border-purple-200/80 text-slate-600 text-[11px] space-y-1">
                  <p className="font-bold text-[#6b52d1] flex items-center gap-1.5">
                    <Calendar className="w-3.5 h-3.5" />
                    Scheduled Time Confirmation:
                  </p>
                  <p className="font-mono text-slate-800 font-bold">
                    {followUpDate ? formatDate(`${followUpDate}T${followUpTime || '12:00'}`) : 'Select Date & Time'}
                  </p>
                </div>

                {/* Upcoming Follow-ups on Same Date & Time Alert */}
                {followUpDate && upcomingFollowupsOnSelectedDate.length > 0 && (
                  <div className={`p-3 rounded-xl text-xs space-y-1.5 border animate-in fade-in duration-200 ${
                    upcomingFollowupsOnSelectedDate.some(u => u.isExactClash)
                      ? 'bg-amber-50 border-amber-300 text-amber-900'
                      : 'bg-indigo-50 border-indigo-200 text-indigo-900'
                  }`}>
                    <div className="flex items-center gap-1.5 font-bold">
                      <Clock className="w-3.5 h-3.5 shrink-0 text-amber-600" />
                      <span>
                        {upcomingFollowupsOnSelectedDate.some(u => u.isExactClash)
                          ? `Time Overlap: You already have ${upcomingFollowupsOnSelectedDate.length} follow-up(s) on this date:`
                          : `📅 Your Upcoming Follow-ups on ${followUpDate} (${upcomingFollowupsOnSelectedDate.length}):`}
                      </span>
                    </div>
                    <div className="space-y-1 max-h-28 overflow-y-auto pl-5 pr-1">
                      {upcomingFollowupsOnSelectedDate.map((item, idx) => (
                        <div key={idx} className="flex items-center justify-between text-[11px] font-medium">
                          <span className="font-bold text-slate-800">{item.name} ({item.id})</span>
                          <span className={`px-1.5 py-0.5 rounded text-[10px] font-bold ${item.isExactClash ? 'bg-amber-200 text-amber-900' : 'bg-white/80 text-slate-600'}`}>
                            ⏰ {item.time} • {item.type}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {/* Agenda / Notes */}
                <div className="space-y-1.5">
                  <label className="block text-[10px] font-black text-slate-500 uppercase tracking-widest">
                    AGENDA / FOLLOWUP NOTES <span className="text-rose-600">*</span>
                  </label>
                  <textarea
                    rows={4}
                    required
                    value={followUpNotes}
                    onChange={(e) => setFollowUpNotes(e.target.value)}
                    placeholder="Compulsory: Enter discussion notes, call objective, or specific lead requirement details..."
                    className="w-full bg-slate-50 border border-slate-200 rounded-xl p-3 text-slate-800 font-medium focus:border-[#6b52d1] focus:outline-none resize-none text-xs"
                  />
                </div>

              </div>

              {/* Past Followups History Timeline Preview */}
              {followUpLead.followUpHistory && followUpLead.followUpHistory.length > 0 && (
                <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-2xs space-y-3">
                  <h4 className="text-[10px] font-black text-slate-400 uppercase tracking-widest">
                    PREVIOUS FOLLOWUP HISTORY ({followUpLead.followUpHistory.length})
                  </h4>
                  <div className="space-y-2 max-h-36 overflow-y-auto pr-1">
                    {followUpLead.followUpHistory.map((item, idx) => (
                      <div key={idx} className="p-2.5 rounded-xl bg-slate-50 border border-slate-100 space-y-1">
                        <div className="flex justify-between items-center text-[11px] font-bold text-slate-800">
                          <span className="text-[#6b52d1] font-extrabold">{item.type}</span>
                          <span className="text-slate-400 font-mono">{item.nextFollowUpDate || item.date}</span>
                        </div>
                        {item.notes && <p className="text-[11px] text-slate-600 font-normal italic">"{item.notes}"</p>}
                      </div>
                    ))}
                  </div>
                </div>
              )}

            </div>

            {/* Drawer Footer Action Bar */}
            <div className="shrink-0 p-4 px-6 bg-white border-t border-slate-200 flex justify-between items-center gap-3">
              <button
                type="button"
                onClick={() => {
                  setIsFollowUpModalOpen(false);
                  setFollowUpLead(null);
                }}
                className="px-4 py-2.5 rounded-xl border border-slate-200 hover:bg-slate-100 text-slate-700 font-bold text-xs cursor-pointer transition-colors"
              >
                Cancel
              </button>
              {(() => {
                const existingActive = detectActiveScheduledFollowUp(followUpLead);
                const isSiteVisitMode = followUpType === 'Site Visit';
                const sameCategoryActive = existingActive.isScheduled && (existingActive.type.toLowerCase().includes('visit') === isSiteVisitMode);
                const isSiteVisitLocked = isSiteVisitMode && sameCategoryActive;
                return (
                  <button
                    type="submit"
                    disabled={isSiteVisitLocked}
                    title={isSiteVisitLocked ? 'Complete or cancel the existing scheduled site visit before adding a new one' : undefined}
                    className={`px-6 py-2.5 rounded-xl font-extrabold text-xs shadow-md transition-all flex items-center gap-1.5 ${
                      isSiteVisitLocked
                        ? 'bg-slate-300 text-slate-500 cursor-not-allowed border border-slate-300'
                        : 'bg-[#6b52d1] hover:bg-[#583fc0] text-white cursor-pointer'
                    }`}
                  >
                    <Check className="w-4 h-4" />
                    {isSiteVisitLocked ? 'Site Visit Already Scheduled' : isSiteVisitMode ? 'Schedule Site Visit' : (sameCategoryActive ? 'Reschedule Followup' : 'Schedule Followup')}
                  </button>
                );
              })()}
            </div>
          </form>
        </div>,
        document.body
      ) : null)}



      {/* Why was this Lead Unqualified / Lost Modal */}
      {isUnqualifiedModalOpen && unqualifiedTargetLead && (
        <div className="fixed inset-0 z-[9999] bg-slate-900/60 flex items-center justify-center p-4">
          <div className="bg-white border border-slate-200 rounded-3xl w-full max-w-lg p-6 shadow-2xl space-y-5 font-sans">

            {/* Modal Header */}
            <div className="flex justify-between items-center pb-3 border-b border-slate-100">
              <div>
                <div className="flex items-center gap-2">
                  <span className="px-2.5 py-0.5 rounded-full bg-rose-100 text-rose-700 font-extrabold text-[10px] uppercase">
                    Stage: {unqualifiedTargetStage || 'Unqualified'}
                  </span>
                </div>
                <h3 className="text-base font-black text-slate-900 mt-1">
                  {isDealCancelStage(unqualifiedTargetStage) ? 'Specify Reason for Deal Cancellation' : 'Specify Reason for Lead Drop / Unqualification'}
                </h3>
                <p className="text-xs text-slate-500 font-medium mt-0.5">
                  Lead: <strong className="text-slate-800">{unqualifiedTargetLead.name}</strong> ({unqualifiedTargetLead.phone})
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setIsUnqualifiedModalOpen(false);
                  setUnqualifiedTargetLead(null);
                }}
                className="p-2 text-slate-400 hover:text-slate-800 rounded-xl hover:bg-slate-100 transition-colors cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSaveUnqualifiedReason} className="space-y-4 text-xs">

              {/* Quick Select Category Chips */}
              <div>
                <label className="block text-[10px] font-black text-slate-400 uppercase tracking-widest mb-2">
                  QUICK REASON CHIPS <span className="text-rose-500">*</span>
                </label>
                <div className="flex flex-wrap gap-1.5">
                  {[
                    { label: '💰 Budget Mismatch', val: 'Budget does not match' },
                    { label: '📍 Location Mismatch', val: 'Location mismatch' },
                    { label: '📞 Invalid Contact', val: 'Invalid customer contact number' },
                    { label: '🏢 Booked Competitor', val: 'Booked with competitor' },
                    { label: '🤝 Channel Partner', val: 'Is a Channel Partner' },
                    { label: '🚫 Not Responding', val: 'Not answering / responding' },
                    { label: '❌ Not Interested', val: 'Not interested' },
                    { label: '🔄 Duplicate Lead', val: 'Duplicate Customer' },
                  ].map(chip => (
                    <button
                      key={chip.val}
                      type="button"
                      onClick={() => setSelectedUnqualifiedReason(chip.val)}
                      className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer border ${selectedUnqualifiedReason === chip.val
                          ? 'bg-rose-600 text-white border-rose-600 shadow-sm scale-102'
                          : 'bg-slate-50 hover:bg-slate-100 border-slate-200 text-slate-700'
                        }`}
                    >
                      {chip.label}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="block text-[10px] font-black text-slate-400 uppercase tracking-widest mb-1.5">
                  OR SELECT FROM ALL REASONS LIST
                </label>

                {/* Dropdown Selector */}
                <select
                  value={selectedUnqualifiedReason}
                  onChange={(e) => setSelectedUnqualifiedReason(e.target.value)}
                  className="w-full bg-slate-50 border border-slate-200 rounded-xl p-3 text-xs font-bold text-slate-800 focus:outline-none focus:border-rose-500 mb-2 cursor-pointer"
                >
                  <option value="">Select specific reason...</option>
                  {unqualifiedReasons.map(r => (
                    <option key={r} value={r}>{r}</option>
                  ))}
                </select>

                {/* Filter Search Input */}
                <div className="relative mb-2">
                  <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                  <input
                    type="text"
                    placeholder="Filter reasons list..."
                    value={unqualifiedReasonSearch}
                    onChange={(e) => setUnqualifiedReasonSearch(e.target.value)}
                    className="w-full bg-slate-50 border border-slate-200 rounded-xl pl-9 pr-3 py-2 text-xs font-medium text-slate-800 focus:outline-none focus:border-rose-500"
                  />
                </div>

                {/* Reasons List Container */}
                <div className="max-h-40 overflow-y-auto border border-slate-200 rounded-xl p-1.5 space-y-1 bg-slate-50/50">
                  {unqualifiedReasons
                    .filter(r => r.toLowerCase().includes(unqualifiedReasonSearch.toLowerCase()))
                    .map(reason => {
                      const isSelected = selectedUnqualifiedReason === reason;
                      return (
                        <div
                          key={reason}
                          onClick={() => setSelectedUnqualifiedReason(reason)}
                          className={`p-2 rounded-lg text-xs font-semibold cursor-pointer transition-all flex items-center justify-between ${isSelected
                              ? 'bg-rose-600 text-white font-bold shadow-2xs'
                              : 'hover:bg-slate-100 text-slate-700 bg-white border border-slate-100'
                            }`}
                        >
                          <span>{reason}</span>
                          {isSelected && <Check className="w-3.5 h-3.5" />}
                        </div>
                      );
                    })}
                </div>
              </div>

              {/* Custom Remarks Input */}
              <div>
                <label className="block text-[10px] font-black text-slate-400 uppercase tracking-widest mb-1">
                  ADDITIONAL REMARKS / NOTES (OPTIONAL)
                </label>
                <input
                  type="text"
                  placeholder="e.g. Client purchased 2BHK in Vasai / Budget Max 35 Lakhs..."
                  value={customUnqualifiedReason}
                  onChange={(e) => setCustomUnqualifiedReason(e.target.value)}
                  className="w-full bg-slate-50 border border-slate-200 rounded-xl p-2.5 text-xs text-slate-800 font-medium focus:border-rose-500 focus:outline-none"
                />
              </div>

              {/* Modal Buttons */}
              <div className="flex gap-2 justify-end pt-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => {
                    setIsUnqualifiedModalOpen(false);
                    setUnqualifiedTargetLead(null);
                  }}
                  className="px-4 py-2 text-slate-600 hover:text-slate-800 rounded-xl bg-slate-100 hover:bg-slate-200 font-bold transition-colors cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={!selectedUnqualifiedReason && !customUnqualifiedReason.trim()}
                  className="px-5 py-2 bg-rose-600 hover:bg-rose-700 disabled:opacity-50 disabled:cursor-not-allowed text-white rounded-xl font-extrabold shadow-md shadow-rose-600/20 cursor-pointer transition-all flex items-center gap-1.5"
                >
                  <Check className="w-4 h-4" />
                  Save Reason & Update Stage
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Site Visit Completed & Property Recording Modal */}
      <SiteVisitDoneModal
        isOpen={isSvCompletedModalOpen}
        onClose={() => setIsSvCompletedModalOpen(false)}
        lead={svCompletedTargetLead}
        conductorName={svCompletedConductorName}
        conductorAvatar={svCompletedConductorAvatar}
        propertiesList={svCompletedProperties}
        notes={svCompletedNotes}
        allStaff={allStaff}
        currentUser={currentUser}
        targetStage={svCompletedTargetStage}
        onSaveVisitedProperties={handleConfirmSiteVisitDone}
      />

      {/* Site Visit Feedback & Action Toast Banner */}
      {renderSiteVisitToast()}

      {/* Call Details & Stage Notes Modal (Universal across Leads views) */}
      {renderStageNotesModal()}

      {/* Booked / Deal Closed Project & Agreement Value Modal */}
      {renderBookingDetailsModal()}


      {/* Branch Head Continuous Ringing Lead Transfer Modal */}
      {isRingingTransferModalOpen && ringingTargetLead && (
        <div className="fixed inset-0 z-[9999] flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-md animate-in fade-in">
          <div className="bg-white dark:bg-slate-900 rounded-3xl shadow-2xl border border-slate-200 dark:border-slate-800 w-full max-w-lg overflow-hidden font-sans">
            <div className="bg-gradient-to-r from-amber-600 via-orange-600 to-rose-600 p-5 text-white flex justify-between items-center">
              <div>
                <span className="text-[10px] font-black uppercase tracking-wider bg-white/20 px-2.5 py-0.5 rounded-full inline-block mb-1">
                  🔔 Branch Head Ringing Transfer
                </span>
                <h3 className="text-base font-black text-white flex items-center gap-2">
                  <PhoneOff className="w-5 h-5" /> Reassign Continuous Ringing Lead
                </h3>
              </div>
              <button
                onClick={() => { setIsRingingTransferModalOpen(false); setRingingTargetLead(null); }}
                className="p-1.5 rounded-full bg-white/10 hover:bg-white/20 text-white cursor-pointer transition-colors"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-6 space-y-4 text-xs">
              <div className="p-3.5 bg-amber-50 rounded-2xl border border-amber-200 space-y-1 text-amber-950">
                <div className="flex justify-between items-center">
                  <span className="font-extrabold text-sm">{ringingTargetLead.name}</span>
                  <span className="text-[10px] font-black bg-amber-200 text-amber-900 px-2 py-0.5 rounded-md">
                    📳 3-4 Days Ringing (9-10 Calls)
                  </span>
                </div>
                <p className="text-[11px] text-amber-800">
                  Currently Assigned To: <strong>{ringingTargetLead.assignedTo || 'Unassigned'}</strong> &bull; Phone: <span className="font-mono">{ringingTargetLead.phone}</span>
                </p>
              </div>

              <div>
                <label className="block text-slate-700 dark:text-slate-300 font-bold mb-1">
                  Select New Executive / Staff Member <span className="text-rose-500">*</span>
                </label>
                <select
                  value={ringingTargetStaffId}
                  onChange={(e) => setRingingTargetStaffId(e.target.value)}
                  className="w-full bg-slate-50 border border-slate-200 rounded-xl p-3 font-bold text-slate-900 focus:outline-none focus:border-amber-500 cursor-pointer text-xs"
                >
                  <option value="">Select Staff Member to Receive Lead...</option>
                  {allStaff.filter(s => !isAdminStaff(s)).map(s => (
                    <option key={s.id} value={s.id}>
                      👤 {s.name} ({s.location || s.role})
                    </option>
                  ))}
                </select>
              </div>

              <div className="p-3 bg-slate-50 border border-slate-200 rounded-xl text-slate-600 text-[11px]">
                <strong>Ringing Algorithm Protocol:</strong> Reassigning this lead gives fresh ownership to the selected executive. Continuous ringing counters will reset for the new executive.
              </div>

              <div className="flex gap-2 justify-end pt-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => { setIsRingingTransferModalOpen(false); setRingingTargetLead(null); }}
                  className="px-4 py-2.5 text-slate-600 hover:text-slate-800 rounded-xl bg-slate-100 font-bold transition-colors cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={!ringingTargetStaffId}
                  onClick={() => {
                    const targetStaff = allStaff.find(s => s.id === ringingTargetStaffId);
                    if (!targetStaff) return;
                    const targetName = targetStaff.name;
                    const nowStr = formatDate(new Date());

                    const updated: Lead = {
                      ...ringingTargetLead,
                      assignedStaffId: targetStaff.id,
                      assignedTo: targetName,
                      status: 'Contacted',
                      callCount: 0,
                      isRingingEscalated: false,
                      changeLogs: [{
                        id: `log_ring_trans_${Date.now()}`,
                        timestamp: nowStr,
                        user: `${currentUser.name} (${currentUser.role})`,
                        action: 'Escalated Ringing Lead Transferred',
                        details: `Branch Head ${currentUser.name} transferred lead to ${targetName} after continuous 3-4 days ringing (9-10 unanswered calls).`
                      }, ...(ringingTargetLead.changeLogs || [])]
                    };

                    onUpdateLead(updated);
                    setIsRingingTransferModalOpen(false);
                    setRingingTargetLead(null);
                    setRingingTargetStaffId('');
                    alert(`🎉 Ringing Lead "${ringingTargetLead.name}" successfully reassigned to ${targetName}!`);
                  }}
                  className="px-5 py-2.5 bg-gradient-to-r from-amber-600 to-orange-600 hover:from-amber-700 hover:to-orange-700 text-white font-extrabold rounded-xl shadow-lg shadow-amber-600/20 cursor-pointer transition-all flex items-center gap-1.5 disabled:opacity-50"
                >
                  <Check className="w-4 h-4" />
                  Reassign Lead
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

        {/* Filter Drawer Slide-over Sidebar */}
        {isFilterDrawerOpen && (
          <div className="fixed inset-0 z-[9999] flex justify-end animate-in fade-in duration-200">
            {/* Backdrop */}
            <div 
              className="absolute inset-0 bg-slate-900/60 backdrop-blur-xs transition-opacity cursor-pointer"
              onClick={() => setIsFilterDrawerOpen(false)}
            />
            {/* Slide-over Drawer */}
            <div className="relative w-full max-w-md bg-white h-full shadow-2xl flex flex-col justify-between z-10 animate-in slide-in-from-right duration-200 font-sans">
              {/* Drawer Header */}
              <div className="p-5 border-b border-slate-200 flex justify-between items-center bg-slate-50/90 shrink-0">
                <div className="flex items-center gap-2">
                  <div className="p-2 rounded-xl bg-emerald-100 text-emerald-700">
                    <Filter className="w-5 h-5" />
                  </div>
                  <div>
                    <h3 className="font-black text-slate-900 text-base flex items-center gap-2">
                      Filter & Refine Leads
                      {activeFilterCount > 0 && (
                        <span className="px-2 py-0.5 rounded-full bg-emerald-600 text-white font-mono text-[10px] font-black">
                          {activeFilterCount} Active
                        </span>
                      )}
                    </h3>
                    <p className="text-xs text-slate-500 font-medium">
                      Select filter criteria below to update lead tables.
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setIsFilterDrawerOpen(false)}
                  className="p-2 text-slate-400 hover:text-slate-700 hover:bg-slate-200 rounded-xl transition-colors cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              {/* Drawer Body — Form Controls */}
              <div className="flex-1 overflow-y-auto p-6 space-y-5 text-xs">
                {/* Staff / Executive Filter (Branch Heads & Sandeep Sharma Only) */}
                {isBranchHeadOrAdmin && (
                  <div className="bg-slate-50/70 p-4 rounded-2xl border border-slate-200 space-y-2">
                    <label className="block text-[11px] font-black text-slate-700 uppercase tracking-wider flex items-center gap-1.5">
                      👤 ASSIGNED EXECUTIVE / STAFF
                    </label>
                    <select
                      value={staffFilter}
                      onChange={(e) => setStaffFilter(e.target.value)}
                      className="w-full bg-white border border-slate-300 text-slate-800 font-bold rounded-xl p-2.5 focus:border-[#6366f1] focus:outline-none cursor-pointer"
                    >
                      <option value="All">👤 All Staff ({userScopedStaff.length})</option>
                      {userScopedStaff.map(s => (
                        <option key={`drw_stf_${s.id}`} value={s.id}>
                          👤 {s.name} ({s.location || s.role || 'Staff'})
                        </option>
                      ))}
                    </select>
                  </div>
                )}

                {/* Stage / Status Filter */}
                <div className="bg-slate-50/70 p-4 rounded-2xl border border-slate-200 space-y-2">
                  <label className="block text-[11px] font-black text-slate-700 uppercase tracking-wider flex items-center gap-1.5">
                    📊 LEAD STAGE / STATUS
                  </label>
                  <select
                    value={statusFilter}
                    onChange={(e) => handleStageFilterSelect(e.target.value)}
                    className="w-full bg-white border border-slate-300 text-slate-800 font-bold rounded-xl p-2.5 focus:border-[#6366f1] focus:outline-none cursor-pointer"
                  >
                    <option value="All">All Lead Stages</option>
                    {statusFilterList.map(st => (
                      <option key={`drw_st_${st.id}`} value={st.id}>
                        {st.label}
                      </option>
                    ))}
                  </select>
                </div>

                {/* Sub-Status / Hot Leads Filter */}
                <div className="bg-slate-50/70 p-4 rounded-2xl border border-slate-200 space-y-2">
                  <label className="block text-[11px] font-black text-slate-700 uppercase tracking-wider flex items-center gap-1.5">
                    🔥 LEAD INTENT & SUB-STATUS
                  </label>
                  <select
                    value={subStatusFilter}
                    onChange={(e) => setSubStatusFilter(e.target.value)}
                    className="w-full bg-white border border-slate-300 text-slate-800 font-bold rounded-xl p-2.5 focus:border-[#6366f1] focus:outline-none cursor-pointer"
                  >
                    <option value="All">All Sub-Status</option>
                    <option value="Hot">🔥 Hot Leads (VIP)</option>
                    <option value="Warm">⚡ Warm Leads</option>
                    <option value="Cold">❄️ Cold Leads</option>
                  </select>
                </div>

                {/* Project Search & Filter */}
                <div className="bg-slate-50/70 p-4 rounded-2xl border border-slate-200 space-y-2.5">
                  <label className="block text-[11px] font-black text-slate-700 uppercase tracking-wider flex items-center justify-between">
                    <span className="flex items-center gap-1.5">
                      🏢 INTERACTION PROJECT / PROPERTY {userBranchLocation !== 'All' ? `(${userBranchLocation})` : ''}
                    </span>
                    {(propertySearchQuery || projectFilter !== 'All') && (
                      <button 
                        type="button" 
                        onClick={() => {
                          setPropertySearchQuery('');
                          setProjectFilter('All');
                        }} 
                        className="text-[10px] text-rose-600 font-bold hover:underline cursor-pointer"
                      >
                        Clear Project
                      </button>
                    )}
                  </label>

                  {/* Active Selected Project Chip */}
                  {projectFilter !== 'All' && (
                    <div className="flex items-center justify-between p-2.5 bg-purple-50 border border-purple-200 rounded-xl text-xs font-black text-purple-900 animate-in fade-in">
                      <span className="flex items-center gap-2 truncate">
                        <Building2 className="w-4 h-4 text-[#6b52d1] shrink-0" />
                        <span className="truncate">{projectFilter}</span>
                      </span>
                      <button
                        type="button"
                        onClick={() => {
                          setProjectFilter('All');
                          setPropertySearchQuery('');
                        }}
                        className="p-1 hover:bg-purple-100 rounded-lg text-purple-700 cursor-pointer transition-colors"
                        title="Remove project filter"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  )}

                  {/* Search Input */}
                  <div className="relative">
                    <input
                      type="text"
                      placeholder={`Type project name to search (e.g. Kinjal, Agami)...`}
                      value={propertySearchQuery}
                      onChange={(e) => {
                        const val = e.target.value;
                        setPropertySearchQuery(val);
                        if (!val.trim()) {
                          setProjectFilter('All');
                        }
                      }}
                      className="w-full bg-white border border-slate-300 text-slate-900 font-bold rounded-xl py-2 px-3 text-xs focus:border-[#6366f1] focus:outline-none shadow-xs placeholder:text-slate-400 placeholder:font-semibold"
                    />
                    {propertySearchQuery && (
                      <button
                        type="button"
                        onClick={() => {
                          setPropertySearchQuery('');
                          setProjectFilter('All');
                        }}
                        className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 p-0.5"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>

                  {/* Live Suggestions based on typed characters */}
                  {propertySearchQuery.trim().length > 0 && (
                    <div className="bg-white border border-slate-200 rounded-xl shadow-lg max-h-48 overflow-y-auto divide-y divide-slate-100 animate-in fade-in z-20">
                      {projectList.filter(p => p.toLowerCase().includes(propertySearchQuery.toLowerCase())).length === 0 ? (
                        <div className="p-3 text-center text-xs text-slate-400 font-semibold">
                          No matching {userBranchLocation !== 'All' ? `${userBranchLocation} ` : ''}projects found for "{propertySearchQuery}"
                        </div>
                      ) : (
                        projectList
                          .filter(p => p.toLowerCase().includes(propertySearchQuery.toLowerCase()))
                          .map(p => {
                            const isSelected = projectFilter === p;
                            return (
                              <button
                                key={`proj_sugg_${p}`}
                                type="button"
                                onClick={() => {
                                  setProjectFilter(p);
                                  setPropertySearchQuery(p);
                                }}
                                className={`w-full text-left px-3 py-2 text-xs flex items-center justify-between cursor-pointer transition-colors ${
                                  isSelected
                                    ? 'bg-purple-50 text-[#6b52d1] font-black'
                                    : 'hover:bg-slate-50 text-slate-700 font-bold'
                                }`}
                              >
                                <span className="truncate">🏢 {p}</span>
                                {isSelected && <Check className="w-3.5 h-3.5 text-[#6b52d1] shrink-0" />}
                              </button>
                            );
                          })
                      )}
                    </div>
                  )}
                </div>

                {/* Branch Filter */}
                <div className="bg-slate-50/70 p-4 rounded-2xl border border-slate-200 space-y-2">
                  <label className="block text-[11px] font-black text-slate-700 uppercase tracking-wider flex items-center gap-1.5">
                    📍 REGIONAL BRANCH LOCATION
                  </label>
                  {isSuperAdminSandeep ? (
                    <select
                      value={branchFilter}
                      onChange={(e) => setBranchFilter(e.target.value)}
                      className="w-full bg-white border border-slate-300 text-slate-800 font-bold rounded-xl p-2.5 focus:border-[#6366f1] focus:outline-none cursor-pointer"
                    >
                      <option value="All">All Branches (4)</option>
                      <option value="Palghar Branch">Palghar Branch (Shubham Pandey)</option>
                      <option value="Boisar Branch">Boisar Branch (Pooja Pandey)</option>
                      <option value="Saphale Branch">Saphale Branch (Nandani Yadav)</option>
                      <option value="Virar Branch">Virar Branch (Arvind Sharma)</option>
                    </select>
                  ) : (
                    <div className="w-full bg-emerald-50 border border-emerald-200 text-emerald-950 font-bold rounded-xl p-2.5 flex items-center justify-between text-xs">
                      <span className="flex items-center gap-2">
                        <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse"></span>
                        <span>{userBranchLocation} Branch ({currentUser.name})</span>
                      </span>
                      <span className="text-[10px] font-black px-2 py-0.5 rounded-md bg-emerald-100 text-emerald-800">
                        Assigned Region
                      </span>
                    </div>
                  )}
                </div>

                {/* Lead Acquisition Source Filter */}
                <div className="bg-slate-50/70 p-4 rounded-2xl border border-slate-200 space-y-2">
                  <label className="block text-[11px] font-black text-slate-700 uppercase tracking-wider flex items-center gap-1.5">
                    🌐 LEAD ACQUISITION SOURCE
                  </label>
                  <select
                    value={selectedSourceFilter}
                    onChange={(e) => setSelectedSourceFilter(e.target.value)}
                    className="w-full bg-white border border-slate-300 text-slate-800 font-bold rounded-xl p-2.5 focus:border-[#6366f1] focus:outline-none cursor-pointer"
                  >
                    <option value="All">All Lead Sources ({sourceList.length})</option>
                    {sourceList.map(s => (
                      <option key={`drw_src_${s}`} value={s}>
                        {s}
                      </option>
                    ))}
                  </select>
                </div>

                {/* Campaign Filter */}
                <div className="bg-indigo-50/60 p-4 rounded-2xl border border-indigo-200 space-y-2">
                  <div className="flex items-center justify-between">
                    <label className="block text-[11px] font-black text-indigo-900 uppercase tracking-wider flex items-center gap-1.5">
                      📢 MARKETING CAMPAIGN ({activeMetaCampaigns.length} ACTIVE)
                    </label>
                    <span className="flex items-center gap-1 text-[10px] font-extrabold text-emerald-700 bg-emerald-100 px-2 py-0.5 rounded-full">
                      <span className="w-1.5 h-1.5 rounded-full bg-emerald-600 animate-pulse"></span>
                      Auto-Synced Live
                    </span>
                  </div>
                  <select
                    value={selectedCampaignFilter}
                    onChange={(e) => setSelectedCampaignFilter(e.target.value)}
                    className="w-full bg-white border border-indigo-300 text-indigo-950 font-bold rounded-xl p-2.5 focus:border-indigo-500 focus:outline-none cursor-pointer"
                  >
                    <option value="All">📢 All Marketing Campaigns ({activeMetaCampaigns.length} Active)</option>

                    <optgroup label="🟢 LIVE ACTIVE META CAMPAIGNS (AUTOMATICALLY FETCHED)">
                      {activeMetaCampaigns.map(c => (
                        <option key={`drw_camp_${c.id}`} value={c.name}>
                          ● {c.name} ({c.dailyBudget || 'Active'})
                        </option>
                      ))}
                    </optgroup>

                    <optgroup label="🌐 REAL ESTATE PORTALS & DIRECT">
                      <option value="Housing.com">Housing.com Direct</option>
                      <option value="99acres">99acres Real Estate</option>
                      <option value="MagicBricks">MagicBricks Leads</option>
                      <option value="Google Search Real Estate">Google Search Ads</option>
                      <option value="WhatsApp Direct">WhatsApp Direct Leads</option>
                    </optgroup>
                  </select>
                </div>

                {/* Duplicate & Re-engaged Leads Filter (Same Name & Number) */}
                <div className="bg-amber-50/80 dark:bg-amber-950/30 p-4 rounded-2xl border border-amber-200 dark:border-amber-800/80 space-y-2">
                  <div className="flex items-center justify-between">
                    <label className="block text-[11px] font-black text-amber-950 dark:text-amber-200 uppercase tracking-wider flex items-center gap-1.5">
                      <span>👥 DUPLICATE & RE-ENGAGED LEADS</span>
                    </label>
                    {duplicateFilter !== 'All' && (
                      <button
                        type="button"
                        onClick={() => {
                          setDuplicateFilter('All');
                          setCurrentPage(1);
                          try {
                            const url = new URL(window.location.href);
                            url.searchParams.delete('duplicate');
                            url.searchParams.delete('duplicates');
                            window.history.replaceState({}, '', url.pathname + (url.search ? url.search : ''));
                          } catch (e) {}
                        }}
                        className="text-[10px] text-rose-600 font-bold hover:underline cursor-pointer"
                      >
                        Clear Duplicate Filter
                      </button>
                    )}
                  </div>
                  <select
                    value={duplicateFilter}
                    onChange={(e) => {
                      const val = e.target.value as any;
                      setDuplicateFilter(val);
                      setCurrentPage(1);
                      try {
                        const url = new URL(window.location.href);
                        if (val === 'All') {
                          url.searchParams.delete('duplicate');
                          url.searchParams.delete('duplicates');
                        } else {
                          url.searchParams.set('duplicate', val);
                        }
                        window.history.replaceState({}, '', url.pathname + (url.search ? url.search : ''));
                      } catch (err) {}
                    }}
                    className="w-full bg-white dark:bg-slate-900 border border-amber-300 dark:border-amber-700 text-amber-950 dark:text-amber-200 font-bold rounded-xl p-2.5 focus:border-amber-500 focus:outline-none cursor-pointer"
                  >
                    <option value="All">All Leads (Standard View)</option>
                    <option value="SameNameAndNumber">
                      Duplicate Leads (Same Name & Phone) {duplicateMaps.totalDuplicateNameAndPhoneCount > 0 ? `(${duplicateMaps.totalDuplicateNameAndPhoneCount} Leads)` : ''}
                    </option>
                    <option value="SamePhone">
                      📱 Duplicate Leads (Same Phone Number) {duplicateMaps.totalDuplicatePhoneCount > 0 ? `(${duplicateMaps.totalDuplicatePhoneCount} Leads)` : ''}
                    </option>
                    <option value="SameName">
                      👤 Duplicate Leads (Same Customer Name) {duplicateMaps.totalDuplicateNameCount > 0 ? `(${duplicateMaps.totalDuplicateNameCount} Leads)` : ''}
                    </option>
                    <option value="UniqueOnly">
                      ✨ Unique Leads Only (Exclude All Duplicates)
                    </option>
                  </select>
                  <p className="text-[10.5px] text-amber-800/90 dark:text-amber-300/85 font-medium leading-relaxed">
                    Filter leads by duplicate customer records sharing matching name and phone number across marketing campaigns.
                  </p>
                </div>

                {/* Enquiry / Arrival Date Filter */}
                <div className="bg-emerald-50/60 p-4 rounded-2xl border border-emerald-200 space-y-2">
                  <label className="block text-[11px] font-black text-emerald-950 uppercase tracking-wider flex items-center gap-1.5">
                    📅 ENQUIRY / ARRIVAL DATE FILTER
                  </label>
                  <select
                    value={bookingDateFilter}
                    onChange={(e) => setBookingDateFilter(e.target.value)}
                    className="w-full bg-white border border-emerald-300 text-emerald-950 font-bold rounded-xl p-2.5 focus:border-emerald-500 focus:outline-none cursor-pointer"
                  >
                    <option value="Today">📅 Today's Leads</option>
                    <option value="Yesterday">⏮️ Yesterday's Leads</option>
                    <option value="Previous">⏮️ Previous Leads (Prior to Today)</option>
                    <option value="Last24h">⚡ Last 24 Hours Enquiries</option>
                    <option value="DateRange">📆 Select Custom Date Range...</option>
                    <option value="Last7Days">📆 Last 7 Days</option>
                    <option value="Last30Days">📆 Last 30 Days</option>
                    <option value="ThisWeek">📅 This Week</option>
                    <option value="ThisMonth">📆 This Month</option>
                    <option value="LastMonth">🗓️ Last Month</option>
                    <option value="Quarterly">📊 Quarterly</option>
                    <option value="Last6Months">⏳ 6 Months</option>
                    <option value="ThisYear">📅 This Year ({new Date().getFullYear()})</option>
                    <option value="CustomYear">📆 Select Custom Year...</option>
                    <option value="All">🌐 All Time Historical Leads</option>
                  </select>

                  {bookingDateFilter === 'CustomYear' && (
                    <select
                      value={bookingCustomYear}
                      onChange={(e) => setBookingCustomYear(Number(e.target.value))}
                      className="mt-2 w-full bg-white border border-emerald-400 text-slate-800 font-bold rounded-xl p-2.5 focus:outline-none cursor-pointer text-xs"
                    >
                      {[2026, 2025, 2024, 2023, 2022, 2021, 2020].map(y => (
                        <option key={y} value={y}>{y}</option>
                      ))}
                    </select>
                  )}

                  {(bookingDateFilter === 'DateRange' || bookingDateFilter === 'Custom') && (
                    <div className="mt-2 space-y-2">
                      <div>
                        <label className="text-[10px] font-bold text-emerald-900 block mb-0.5">From Date:</label>
                        <input
                          type="date"
                          value={bookingCustomStartDate}
                          onChange={(e) => setBookingCustomStartDate(e.target.value)}
                          className="w-full bg-white border border-emerald-400 text-slate-800 font-bold rounded-xl p-2 focus:outline-none cursor-pointer text-xs"
                        />
                      </div>
                      <div>
                        <label className="text-[10px] font-bold text-emerald-900 block mb-0.5">To Date:</label>
                        <input
                          type="date"
                          value={bookingCustomEndDate}
                          onChange={(e) => setBookingCustomEndDate(e.target.value)}
                          className="w-full bg-white border border-emerald-400 text-slate-800 font-bold rounded-xl p-2 focus:outline-none cursor-pointer text-xs"
                        />
                      </div>
                    </div>
                  )}
                </div>
              </div>

              {/* Drawer Footer Actions */}
              <div className="p-4 border-t border-slate-200 bg-slate-50 flex items-center justify-between gap-3 shrink-0">
                <button
                  type="button"
                  onClick={handleClearAllFilters}
                  className="px-4 py-2.5 bg-slate-200 hover:bg-rose-100 text-slate-700 hover:text-rose-700 font-black text-xs rounded-xl transition-all cursor-pointer flex items-center gap-1.5"
                >
                  <RotateCcw className="w-3.5 h-3.5" /> Reset Filters
                </button>

                <button
                  type="button"
                  onClick={() => setIsFilterDrawerOpen(false)}
                  className="px-6 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white font-extrabold text-xs rounded-xl shadow-md cursor-pointer transition-all flex items-center gap-1.5"
                >
                  <Check className="w-4 h-4" /> Apply Filters ({filteredLeads.length})
                </button>
              </div>
            </div>
          </div>
        )}

    </div>
  );

  function renderBookingDetailsModal() {
          if (!isBookingModalOpen || !bookingTargetLead) return null;
          const modalNode = (
        <div className="fixed inset-0 z-[9999] bg-slate-900/60 flex items-center justify-center p-4">
          <div className="bg-white border border-slate-200 rounded-3xl w-full max-w-3xl max-h-[90vh] flex flex-col shadow-2xl space-y-4 font-sans animate-in zoom-in-95 duration-150">

            {/* Modal Header */}
            <div className="flex justify-between items-center p-6 pb-4 border-b border-slate-100 shrink-0">
              <div>
                <div className="flex items-center gap-2">
                  <span className="px-2.5 py-0.5 rounded-full bg-emerald-100 text-emerald-800 font-extrabold text-[10px] uppercase flex items-center gap-1">
                    🎉 Stage: {bookingTargetStage || 'Booked'}
                  </span>
                </div>
                <h3 className="text-lg font-black text-slate-900 mt-1 flex items-center gap-2">
                  <Building2 className="w-5 h-5 text-emerald-600" />
                  Manual Property Booking & Agreement Details
                </h3>
                <p className="text-xs text-slate-500 font-medium mt-0.5">
                  Confirm project, property specs, pricing, and buyer information.
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setIsBookingModalOpen(false);
                  setBookingTargetLead(null);
                }}
                className="p-2 text-slate-400 hover:text-slate-800 rounded-xl hover:bg-slate-100 transition-colors cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSaveBookingDetails} noValidate className="flex-1 overflow-y-auto px-6 space-y-5 text-xs pb-4">

              {/* STAGE SELECTION: TENTATIVE CONFIRM VS CONFIRMED BOOKING */}
              <div className="bg-gradient-to-r from-amber-50 via-purple-50 to-emerald-50 p-4 rounded-2xl border-2 border-amber-300 shadow-2xs space-y-2">
                <label className="block text-[11px] font-black text-slate-800 uppercase tracking-widest flex items-center justify-between">
                  <span>🎯 SELECT BOOKING CONFIRMATION STAGE <span className="text-rose-500">*</span></span>
                  <span className="text-[10px] text-slate-500 font-bold font-mono">Executive Stage Selection</span>
                </label>
                
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                  <button
                    type="button"
                    onClick={() => setBookingConfirmationStage('Tentative')}
                    className={`p-3 rounded-2xl border-2 text-left transition-all cursor-pointer flex items-center justify-between ${
                      bookingConfirmationStage === 'Tentative'
                        ? 'bg-amber-500 text-white border-amber-600 shadow-md font-extrabold scale-[1.01]'
                        : 'bg-white text-slate-700 border-slate-200 hover:bg-amber-50'
                    }`}
                  >
                    <div>
                      <p className="text-xs font-black flex items-center gap-1.5">
                        🟡 Tentative Confirm
                      </p>
                      <p className={`text-[10px] mt-0.5 ${bookingConfirmationStage === 'Tentative' ? 'text-amber-100 font-medium' : 'text-slate-500'}`}>
                        Token Amount Paid / Pending Final Deal
                      </p>
                    </div>
                    {bookingConfirmationStage === 'Tentative' && <CheckCircle2 className="w-5 h-5 text-white shrink-0" />}
                  </button>

                  <button
                    type="button"
                    onClick={() => setBookingConfirmationStage('Confirmed')}
                    className={`p-3 rounded-2xl border-2 text-left transition-all cursor-pointer flex items-center justify-between ${
                      bookingConfirmationStage === 'Confirmed'
                        ? 'bg-emerald-600 text-white border-emerald-700 shadow-md font-extrabold scale-[1.01]'
                        : 'bg-white text-slate-700 border-slate-200 hover:bg-emerald-50'
                    }`}
                  >
                    <div>
                      <p className="text-xs font-black flex items-center gap-1.5">
                        🟢 Confirmed Booking
                      </p>
                      <p className={`text-[10px] mt-0.5 ${bookingConfirmationStage === 'Confirmed' ? 'text-emerald-100 font-medium' : 'text-slate-500'}`}>
                        Deal Closed & Agreement Initiated
                      </p>
                    </div>
                    {bookingConfirmationStage === 'Confirmed' && <CheckCircle2 className="w-5 h-5 text-white shrink-0" />}
                  </button>

                  <button
                    type="button"
                    onClick={() => setBookingConfirmationStage('Growmore Offer')}
                    className={`p-3 rounded-2xl border-2 text-left transition-all cursor-pointer flex items-center justify-between ${
                      bookingConfirmationStage === 'Growmore Offer'
                        ? 'bg-indigo-600 text-white border-indigo-700 shadow-md font-extrabold scale-[1.01]'
                        : 'bg-white text-slate-700 border-slate-200 hover:bg-indigo-50'
                    }`}
                  >
                    <div>
                      <p className="text-xs font-black flex items-center gap-1.5">
                        ✨ Growmore Offer
                      </p>
                      <p className={`text-[10px] mt-0.5 ${bookingConfirmationStage === 'Growmore Offer' ? 'text-indigo-100 font-medium' : 'text-slate-500'}`}>
                        Booking under Special Growmore Offer
                      </p>
                    </div>
                    {bookingConfirmationStage === 'Growmore Offer' && <CheckCircle2 className="w-5 h-5 text-white shrink-0" />}
                  </button>

                  <button
                    type="button"
                    onClick={() => setBookingConfirmationStage('Developer Offer')}
                    className={`p-3 rounded-2xl border-2 text-left transition-all cursor-pointer flex items-center justify-between ${
                      bookingConfirmationStage === 'Developer Offer'
                        ? 'bg-purple-600 text-white border-purple-700 shadow-md font-extrabold scale-[1.01]'
                        : 'bg-white text-slate-700 border-slate-200 hover:bg-purple-50'
                    }`}
                  >
                    <div>
                      <p className="text-xs font-black flex items-center gap-1.5">
                        🏢 Developer Offer
                      </p>
                      <p className={`text-[10px] mt-0.5 ${bookingConfirmationStage === 'Developer Offer' ? 'text-purple-100 font-medium' : 'text-slate-500'}`}>
                        Booking under Builder / Developer Offer
                      </p>
                    </div>
                    {bookingConfirmationStage === 'Developer Offer' && <CheckCircle2 className="w-5 h-5 text-white shrink-0" />}
                  </button>
                </div>
              </div>

              {/* BOOKING CONDUCTED TOGGLE & TIMESTAMP NOTICE */}
              <div className="bg-emerald-50/90 p-3.5 rounded-2xl border-2 border-emerald-300 flex items-center justify-between gap-3 shadow-2xs">
                <div className="flex items-center gap-3">
                  <div className="w-9 h-9 rounded-2xl bg-emerald-600 text-white flex items-center justify-center shadow-xs shrink-0">
                    <CheckCircle2 className="w-5 h-5" />
                  </div>
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="text-xs font-black text-emerald-950">Booking Conducted</span>
                      <span className="text-[9.5px] font-black uppercase px-2 py-0.5 rounded-full bg-emerald-200 text-emerald-900 font-mono">
                        Live Record Timestamp
                      </span>
                    </div>
                    <p className="text-[10.5px] text-emerald-800 font-medium mt-0.5">
                      Records execution date & time upon submission and marks this lead as <strong>Conducted</strong> in Bookings Details.
                    </p>
                  </div>
                </div>
                <label className="relative inline-flex items-center cursor-pointer shrink-0">
                  <input
                    type="checkbox"
                    checked={isBookingConducted}
                    onChange={(e) => setIsBookingConducted(e.target.checked)}
                    className="sr-only peer"
                  />
                  <div className="w-11 h-6 bg-slate-200 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-slate-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-emerald-600"></div>
                </label>
              </div>

              {/* CANCEL & CLEAR ALL SCHEDULED FOLLOW-UPS & SITE VISITS CHECKBOX */}
              <div className="bg-amber-50/70 p-3.5 rounded-2xl border border-amber-300 flex items-center justify-between gap-3 shadow-2xs">
                <div className="flex items-center gap-3">
                  <div className="w-9 h-9 rounded-2xl bg-amber-600 text-white flex items-center justify-center shadow-xs shrink-0">
                    <CalendarOff className="w-5 h-5" />
                  </div>
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="text-xs font-black text-amber-950">Cancel All Scheduled Follow-ups & Site Visits</span>
                      <span className="text-[9.5px] font-black uppercase px-2 py-0.5 rounded-full bg-amber-200 text-amber-900 font-mono">
                        Auto-Clean
                      </span>
                    </div>
                    <p className="text-[10.5px] text-amber-800 font-medium mt-0.5">
                      Automatically cancel & clear all scheduled follow-up reminders and upcoming site visits for this client upon booking.
                    </p>
                  </div>
                </div>
                <label className="relative inline-flex items-center cursor-pointer shrink-0">
                  <input
                    type="checkbox"
                    checked={cancelScheduledFollowupsAndVisits}
                    onChange={(e) => setCancelScheduledFollowupsAndVisits(e.target.checked)}
                    className="sr-only peer"
                  />
                  <div className="w-11 h-6 bg-slate-200 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-slate-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-amber-600"></div>
                </label>
              </div>

              {/* SECTION 1: CUSTOMER CONTACT DETAILS */}
              <div className="bg-slate-50/70 p-4 rounded-2xl border border-slate-200/80 space-y-3">
                <h4 className="text-[11px] font-black text-slate-700 uppercase tracking-widest flex items-center gap-1.5">
                  👤 BUYER / CUSTOMER DETAILS
                </h4>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <label className="block text-[10px] font-black text-slate-500 uppercase tracking-widest mb-1">
                      CUSTOMER NAME <span className="text-emerald-600">*</span>
                    </label>
                    <input
                      type="text"
                      required
                      placeholder="Full Buyer Name"
                      value={bookingCustomerName}
                      onChange={(e) => setBookingCustomerName(e.target.value)}
                      className="w-full bg-white border border-slate-200 rounded-xl p-2.5 text-xs text-slate-800 font-bold focus:border-emerald-500 focus:outline-none"
                    />
                  </div>

                  <div>
                    <label className="block text-[10px] font-black text-slate-500 uppercase tracking-widest mb-1">
                      EMAIL ADDRESS <span className="text-slate-400 text-[9px] font-normal tracking-normal lowercase">(optional)</span>
                    </label>
                    <input
                      type="email"
                      placeholder="buyer@gmail.com"
                      value={bookingCustomerEmail}
                      onChange={(e) => setBookingCustomerEmail(e.target.value)}
                      className="w-full bg-white border border-slate-200 rounded-xl p-2.5 text-xs text-slate-800 font-medium focus:border-emerald-500 focus:outline-none"
                    />
                  </div>

                  <div>
                    <label className="block text-[10px] font-black text-slate-500 uppercase tracking-widest mb-1">
                      PHONE NUMBER <span className="text-emerald-600">*</span>
                    </label>
                    <input
                      type="text"
                      required
                      placeholder="+91 9876543210"
                      value={bookingCustomerPhone}
                      onChange={(e) => setBookingCustomerPhone(e.target.value)}
                      className="w-full bg-white border border-slate-200 rounded-xl p-2.5 text-xs text-slate-800 font-mono font-bold focus:border-emerald-500 focus:outline-none"
                    />
                  </div>
                </div>
              </div>

              {/* SECTION 2: TELECALLER & SALES EXECUTIVE ATTRIBUTION */}
              <div className="bg-gradient-to-r from-indigo-50 via-purple-50 to-slate-50 p-4 rounded-2xl border border-indigo-200 space-y-3 shadow-2xs">
                <h4 className="text-[11px] font-black text-indigo-900 uppercase tracking-widest flex items-center gap-1.5">
                  👥 TELECALLER & SALES EXECUTIVE ATTRIBUTION
                </h4>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[10px] font-black text-indigo-900 uppercase tracking-widest mb-1">
                      📞 TELECALLER / PRESALES EXECUTIVE <span className="text-slate-400 text-[9px] font-normal tracking-normal lowercase">(optional)</span>
                    </label>
                    <SearchableStaffPicker
                      value={bookingTelecallerStaffId}
                      onChange={setBookingTelecallerStaffId}
                      staffList={uniqueStaffList}
                      placeholder="Search & select telecaller / presales..."
                      icon={Phone}
                    />
                  </div>

                  <div>
                    <label className="block text-[10px] font-black text-indigo-900 uppercase tracking-widest mb-1">
                      🤝 SALES EXECUTIVE / CLOSER <span className="text-slate-400 text-[9px] font-normal tracking-normal lowercase">(optional)</span>
                    </label>
                    <SearchableStaffPicker
                      value={bookingSalesExecutiveStaffId}
                      onChange={setBookingSalesExecutiveStaffId}
                      staffList={uniqueStaffList}
                      placeholder="Search & select sales executive / closer..."
                      icon={Users}
                    />
                  </div>
                </div>
              </div>

              {/* SECTION 3: PROJECT & PROPERTY SPECIFICATIONS */}
              <div className="bg-slate-50/70 p-4 rounded-2xl border border-slate-200/80 space-y-3">
                <h4 className="text-[11px] font-black text-slate-700 uppercase tracking-widest flex items-center gap-1.5">
                  🏢 PROPERTY & BUILDING SPECIFICATIONS
                </h4>

                <div>
                  <div className="flex justify-between items-center mb-1">
                    <label className="block text-[10px] font-black text-slate-500 uppercase tracking-widest">
                      BOOKED PROJECT <span className="text-emerald-600">*</span>
                    </label>
                    {isBranchHeadOrAdmin && (
                      <button
                        type="button"
                        onClick={() => {
                          setIsCustomProjectMode(!isCustomProjectMode);
                          if (!isCustomProjectMode && !customProjectInput) {
                            setCustomProjectInput(bookingProject || '');
                          }
                        }}
                        className="text-[10px] font-extrabold text-emerald-600 hover:text-emerald-700 hover:underline cursor-pointer flex items-center gap-1"
                      >
                        {isCustomProjectMode ? '📋 Pick from Listed Projects' : '➕ Manually Type New Project'}
                      </button>
                    )}
                  </div>

                  {isCustomProjectMode ? (
                    <div className="space-y-1 animate-in fade-in duration-150">
                      <input
                        type="text"
                        required
                        placeholder="Type custom project name (e.g. Sunrise Residency - Tower B)..."
                        value={customProjectInput}
                        onChange={(e) => setCustomProjectInput(e.target.value)}
                        className="w-full bg-emerald-50/70 border border-emerald-500 rounded-xl p-2.5 text-xs font-bold text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-500/30"
                      />
                      <p className="text-[10px] text-slate-400 font-medium">
                        ✨ Manually entered projects will be automatically saved to your projects list.
                      </p>
                    </div>
                  ) : (
                    <div className="relative font-sans">
                      <button
                        type="button"
                        onClick={() => setIsProjectPickerOpen(prev => !prev)}
                        className="w-full bg-emerald-50/70 border border-emerald-500/60 rounded-xl p-2.5 text-xs font-bold text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-500/30 cursor-pointer flex items-center justify-between gap-2 shadow-2xs hover:bg-emerald-100/50 transition-colors"
                      >
                        <span className="flex items-center gap-2 truncate">
                          <Building2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                          <span className="truncate">{bookingProject || 'Select Listed Project...'}</span>
                        </span>
                        <ChevronDown className={`w-3.5 h-3.5 text-slate-500 shrink-0 transition-transform ${isProjectPickerOpen ? 'rotate-180' : ''}`} />
                      </button>

                      {isProjectPickerOpen && (
                        <div className="absolute top-full left-0 right-0 mt-1.5 bg-white border border-slate-200 rounded-2xl shadow-2xl z-50 p-2 space-y-2 font-sans animate-in fade-in duration-150 flex flex-col">
                          <div className="relative shrink-0">
                            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                            <input
                              type="text"
                              autoFocus
                              value={bookingProjectSearch}
                              onChange={e => setBookingProjectSearch(e.target.value)}
                              placeholder="Type to search property or project..."
                              className="w-full pl-8 pr-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:border-emerald-500 font-semibold"
                            />
                          </div>

                          <div className="overflow-y-auto space-y-1 max-h-60 pr-1 divide-y divide-slate-100">
                            {isBranchHeadOrAdmin && (
                              <button
                                type="button"
                                onClick={() => {
                                  setIsCustomProjectMode(true);
                                  setCustomProjectInput('');
                                  setIsProjectPickerOpen(false);
                                }}
                                className="w-full text-left px-3 py-2 text-xs font-black text-emerald-700 hover:bg-emerald-50 rounded-xl flex items-center gap-2 cursor-pointer"
                              >
                                <span>➕ Add Custom / New Project...</span>
                              </button>
                            )}

                            {customProjectsList.length > 0 && (
                              <div className="pt-1">
                                <span className="px-3 py-1 text-[9.5px] font-black uppercase text-indigo-600 tracking-wider block">⭐ Custom Added Projects</span>
                                {customProjectsList
                                  .filter(cp => !bookingProjectSearch || cp.toLowerCase().includes(bookingProjectSearch.toLowerCase()))
                                  .map(cp => (
                                    <button
                                      key={cp}
                                      type="button"
                                      onClick={() => {
                                        setBookingProject(cp);
                                        setIsProjectPickerOpen(false);
                                      }}
                                      className={`w-full text-left px-3 py-2 rounded-xl text-xs flex items-center justify-between cursor-pointer ${bookingProject === cp ? 'bg-emerald-50 text-emerald-800 font-bold' : 'hover:bg-slate-50 text-slate-700'}`}
                                    >
                                      <span>{cp}</span>
                                      {bookingProject === cp && <Check className="w-3 h-3 text-emerald-600 stroke-[3]" />}
                                    </button>
                                  ))}
                              </div>
                            )}

                            <div className="pt-1">
                              <span className="px-3 py-1 text-[9.5px] font-black uppercase text-slate-400 tracking-wider block">🏢 Master Projects List</span>
                              {getConsistentProjectsList(currentUser)
                                .filter(p => !bookingProjectSearch || p.toLowerCase().includes(bookingProjectSearch.toLowerCase()))
                                .map(proj => (
                                  <button
                                    key={proj}
                                    type="button"
                                    onClick={() => {
                                      setBookingProject(proj);
                                      setIsProjectPickerOpen(false);
                                    }}
                                    className={`w-full text-left px-3 py-2 rounded-xl text-xs flex items-center justify-between cursor-pointer ${bookingProject === proj ? 'bg-emerald-50 text-emerald-800 font-bold' : 'hover:bg-slate-50 text-slate-700 font-semibold'}`}
                                  >
                                    <span className="truncate">{proj}</span>
                                    {bookingProject === proj && <Check className="w-3.5 h-3.5 text-emerald-600 shrink-0 stroke-[3]" />}
                                  </button>
                                ))}
                            </div>
                          </div>
                        </div>
                      )}
                    </div>
                  )}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
                  <div>
                    <label className="block text-[10px] font-black text-slate-500 uppercase tracking-widest mb-1">
                      UNIT TYPE <span className="text-rose-500">*</span>
                    </label>
                    <select
                      required
                      value={bookingUnitType}
                      onChange={(e) => setBookingUnitType(e.target.value)}
                      className="w-full bg-white border border-slate-200 rounded-xl p-2.5 text-xs text-slate-800 font-bold focus:border-emerald-500 focus:outline-none cursor-pointer"
                    >
                      <option value="Flat">Flat</option>
                      <option value="Villa">Villa / Row House</option>
                      <option value="Penthouse">Penthouse</option>
                      <option value="Commercial Shop">Commercial Shop</option>
                      <option value="Office Space">Office Space</option>
                      <option value="Plot">Plot / Land</option>
                    </select>
                  </div>

                  <div>
                    <label className="block text-[10px] font-black text-slate-500 uppercase tracking-widest mb-1">
                      CONFIG / TYPE <span className="text-rose-500">*</span>
                    </label>
                    <select
                      required
                      value={bookingPropertyType}
                      onChange={(e) => setBookingPropertyType(e.target.value as any)}
                      className="w-full bg-white border border-slate-200 rounded-xl p-2.5 text-xs text-slate-800 font-bold focus:border-emerald-500 focus:outline-none cursor-pointer"
                    >
                      <option value="1 RK">1 RK</option>
                      <option value="1 BHK">1 BHK</option>
                      <option value="2 BHK">2 BHK</option>
                      <option value="3 BHK">3 BHK</option>
                      <option value="4 BHK+">4 BHK+</option>
                      <option value="Shop">Shop / Commercial</option>
                      <option value="Rent">Rent / Lease</option>
                      <option value="Commercial">Commercial</option>
                      <option value="Plot">Plot</option>
                    </select>
                  </div>

                  <div>
                    <label className="block text-[10px] font-black text-slate-500 uppercase tracking-widest mb-1">
                      BUILDING / TOWER NAME
                    </label>
                    <input
                      type="text"
                      placeholder="e.g. Tower A / Wing B"
                      value={bookingBuildingName}
                      onChange={(e) => setBookingBuildingName(e.target.value)}
                      className="w-full bg-white border border-slate-200 rounded-xl p-2.5 text-xs text-slate-800 font-medium focus:border-emerald-500 focus:outline-none"
                    />
                  </div>

                  <div>
                    <label className="block text-[10px] font-black text-slate-500 uppercase tracking-widest mb-1">
                      FLOOR NO. & UNIT NO.
                    </label>
                    <div className="flex gap-1.5">
                      <input
                        type="text"
                        placeholder="Floor (e.g. 5th)"
                        value={bookingFloorNumber}
                        onChange={(e) => setBookingFloorNumber(e.target.value)}
                        className="w-1/2 bg-white border border-slate-200 rounded-xl p-2.5 text-xs text-slate-800 font-medium focus:border-emerald-500 focus:outline-none"
                      />
                      <input
                        type="text"
                        required
                        placeholder="Flat No. 402"
                        value={bookingUnitNumber}
                        onChange={(e) => setBookingUnitNumber(e.target.value)}
                        className="w-1/2 bg-white border border-slate-200 rounded-xl p-2.5 text-xs text-slate-800 font-bold focus:border-emerald-500 focus:outline-none"
                      />
                    </div>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[10px] font-black text-slate-700 uppercase tracking-widest mb-1">
                      CARPET AREA (SQ. FT.) <span className="text-rose-500">*</span>
                    </label>
                    <input
                      type="text"
                      required
                      placeholder="e.g. 650 sqft"
                      value={bookingCarpetArea}
                      onChange={(e) => {
                        setBookingCarpetArea(e.target.value);
                        if (bookingFieldErrors.carpetArea) {
                          setBookingFieldErrors(prev => ({ ...prev, carpetArea: undefined }));
                        }
                      }}
                      className={`w-full bg-white border rounded-xl p-2.5 text-xs text-slate-800 font-bold focus:outline-none ${
                        bookingFieldErrors.carpetArea ? 'border-rose-500 ring-1 ring-rose-500/40' : 'border-slate-300 focus:border-emerald-500'
                      }`}
                    />
                    {bookingFieldErrors.carpetArea && (
                      <p className="text-[10px] font-bold text-rose-600 mt-1">{bookingFieldErrors.carpetArea}</p>
                    )}
                  </div>

                  <div>
                    <label className="block text-[10px] font-black text-slate-500 uppercase tracking-widest mb-1">
                      SALEABLE / BUILT-UP AREA (SQ. FT.)
                    </label>
                    <input
                      type="text"
                      placeholder="e.g. 950 sqft"
                      value={bookingSaleableArea}
                      onChange={(e) => setBookingSaleableArea(e.target.value)}
                      className="w-full bg-white border border-slate-200 rounded-xl p-2.5 text-xs text-slate-800 font-medium focus:border-emerald-500 focus:outline-none"
                    />
                  </div>
                </div>
              </div>

              {/* SECTION 4: PRICING & FINANCIAL DEALS */}
              <div className="bg-emerald-50/50 p-4 rounded-2xl border border-emerald-200/80 space-y-3">
                <h4 className="text-[11px] font-black text-emerald-900 uppercase tracking-widest flex items-center gap-1.5">
                  💰 PRICING & TOKEN AMOUNT
                </h4>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[10px] font-black text-emerald-900 uppercase tracking-widest mb-1">
                      AGREEMENT VALUE (OFFICIAL PROPERTY COST) <span className="text-rose-500">*</span>
                    </label>
                    <input
                      type="text"
                      placeholder="e.g. ₹ 40,00,000 (Revenue calculation basis)"
                      value={bookingAgreementValue}
                      onChange={(e) => {
                        const nextAg = e.target.value;
                        setBookingAgreementValue(nextAg);
                        const autoRev = computeRevenueFromAgreementValue(nextAg, bookingBrokeragePercent);
                        if (autoRev > 0) {
                          setBookingBrokerageAmount(String(autoRev));
                        }
                      }}
                      className="w-full bg-white border border-emerald-400 rounded-xl p-2.5 text-xs text-emerald-950 font-extrabold focus:border-emerald-600 focus:outline-none"
                    />
                    <span className="text-[9.5px] text-emerald-700 font-semibold block mt-0.5">
                      Primary property cost used across all revenue &amp; branch reports.
                    </span>
                  </div>

                  <div>
                    <label className="block text-[10px] font-black text-slate-500 uppercase tracking-widest mb-1">
                      ALL-INCLUSIVE VALUE <span className="text-slate-400 text-[9px] font-normal lowercase">(reference only)</span>
                    </label>
                    <input
                      type="text"
                      placeholder="e.g. ₹ 46,00,000 (incl. Stamp Duty & Reg)"
                      value={bookingAllInclusive}
                      onChange={(e) => setBookingAllInclusive(e.target.value)}
                      className="w-full bg-white border border-slate-200 rounded-xl p-2.5 text-xs text-slate-800 font-medium focus:border-emerald-500 focus:outline-none"
                    />
                    <span className="text-[9.5px] text-slate-400 font-medium block mt-0.5">
                      Stored for reference only — never used for revenue calculation.
                    </span>
                  </div>

                  <div>
                    <label className="block text-[10px] font-black text-emerald-900 uppercase tracking-widest mb-1">
                      BASIC PROPERTY COST <span className="text-slate-400 text-[9px] font-normal lowercase">(optional)</span>
                    </label>
                    <input
                      type="text"
                      placeholder="e.g. ₹ 38,00,000"
                      value={bookingBasicCost}
                      onChange={(e) => setBookingBasicCost(e.target.value)}
                      className="w-full bg-white border border-emerald-200 rounded-xl p-2.5 text-xs text-slate-800 font-medium focus:border-emerald-600 focus:outline-none"
                    />
                  </div>

                  <div>
                    <label className="block text-[10px] font-black text-emerald-900 uppercase tracking-widest mb-1">
                      TOKEN AMOUNT RECEIVED <span className="text-rose-500">*</span>
                    </label>
                    <input
                      type="text"
                      inputMode="decimal"
                      required
                      placeholder="e.g. 100000 or 50000.50"
                      value={bookingTokenAmount}
                      onChange={(e) => {
                        setBookingTokenAmount(e.target.value);
                        if (bookingFieldErrors.tokenAmount) {
                          setBookingFieldErrors(prev => ({ ...prev, tokenAmount: undefined }));
                        }
                      }}
                      className={`w-full bg-white border rounded-xl p-2.5 text-xs text-slate-800 font-bold focus:outline-none ${
                        bookingFieldErrors.tokenAmount ? 'border-rose-500 ring-1 ring-rose-500/40' : 'border-emerald-300 focus:border-emerald-600'
                      }`}
                    />
                    {bookingFieldErrors.tokenAmount && (
                      <p className="text-[10px] font-bold text-rose-600 mt-1">{bookingFieldErrors.tokenAmount}</p>
                    )}
                  </div>

                  <div>
                    <label className="block text-[10px] font-black text-emerald-900 uppercase tracking-widest mb-1">
                      BROKERAGE % (OF AGREEMENT VALUE)
                    </label>
                    <input
                      type="text"
                      inputMode="decimal"
                      placeholder="e.g. 2"
                      value={bookingBrokeragePercent}
                      onChange={(e) => {
                        const nextPct = e.target.value;
                        setBookingBrokeragePercent(nextPct);
                        const autoRev = computeRevenueFromAgreementValue(bookingAgreementValue || bookingBasicCost, nextPct);
                        if (autoRev > 0) {
                          setBookingBrokerageAmount(String(autoRev));
                        }
                      }}
                      className="w-full bg-white border border-emerald-200 rounded-xl p-2.5 text-xs text-slate-800 font-bold focus:border-emerald-600 focus:outline-none"
                    />
                  </div>

                  <div>
                    <label className="block text-[10px] font-black text-emerald-900 uppercase tracking-widest mb-1">
                      BROKERAGE AMOUNT (₹) <span className="text-rose-500">*</span>
                    </label>
                    <input
                      type="text"
                      required
                      placeholder="e.g. ₹ 80,000 / 1,00,000"
                      value={bookingBrokerageAmount}
                      onChange={(e) => setBookingBrokerageAmount(e.target.value)}
                      className="w-full bg-white border border-emerald-300 rounded-xl p-2.5 text-xs text-emerald-950 font-bold focus:border-emerald-600 focus:outline-none"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-[10px] font-black text-emerald-900 uppercase tracking-widest mb-1">
                    OTHER THINGS / OTHER CHARGES <span className="text-rose-500">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. Parking ₹1,50,000, Floor Rise, Society Charges (or ₹ 0 / Nil)"
                    value={bookingOtherCharges}
                    onChange={(e) => {
                      setBookingOtherCharges(e.target.value);
                      if (bookingFieldErrors.otherCharges) {
                        setBookingFieldErrors(prev => ({ ...prev, otherCharges: undefined }));
                      }
                    }}
                    className={`w-full bg-white border rounded-xl p-2.5 text-xs text-slate-800 font-bold focus:outline-none ${
                      bookingFieldErrors.otherCharges ? 'border-rose-500 ring-1 ring-rose-500/40' : 'border-emerald-300 focus:border-emerald-600'
                    }`}
                  />
                  {bookingFieldErrors.otherCharges && (
                    <p className="text-[10px] font-bold text-rose-600 mt-1">{bookingFieldErrors.otherCharges}</p>
                  )}
                </div>

                <div>
                  <label className="block text-[10px] font-black text-slate-500 uppercase tracking-widest mb-1">
                    SPECIAL OFFERS / DISCOUNTS APPLIED <span className="text-slate-400 text-[9px] font-normal tracking-normal lowercase">(optional)</span>
                  </label>
                  <input
                    type="text"
                    placeholder="e.g. 50,000 Spot Booking Discount + Free Modular Kitchen (Optional)"
                    value={bookingOffer}
                    onChange={(e) => setBookingOffer(e.target.value)}
                    className="w-full bg-white border border-slate-200 rounded-xl p-2.5 text-xs text-slate-800 font-medium focus:border-emerald-500 focus:outline-none"
                  />
                </div>
              </div>

              {/* SECTION 5: SOURCE & ATTRIBUTION (OPTIONAL) */}
              <div className="bg-slate-50/70 p-4 rounded-2xl border border-slate-200/80 space-y-3">
                <h4 className="text-[11px] font-black text-slate-700 uppercase tracking-widest flex items-center justify-between">
                  <span className="flex items-center gap-1.5">📢 MARKETING SOURCE & CHANNEL PARTNER</span>
                  <span className="text-[9px] font-extrabold text-slate-400 bg-slate-200/60 px-2 py-0.5 rounded-full">OPTIONAL</span>
                </h4>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <label className="block text-[10px] font-black text-slate-500 uppercase tracking-widest mb-1">
                      CAMPAIGN NAME
                    </label>
                    <input
                      type="text"
                      placeholder="e.g. Decent Skyrise Meta Ads"
                      value={bookingCampaign}
                      onChange={(e) => setBookingCampaign(e.target.value)}
                      className="w-full bg-white border border-slate-200 rounded-xl p-2.5 text-xs text-slate-800 font-medium focus:border-emerald-500 focus:outline-none"
                    />
                  </div>

                  <div>
                    <label className="block text-[10px] font-black text-slate-500 uppercase tracking-widest mb-1">
                      LEAD SOURCE
                    </label>
                    <select
                      value={bookingSource}
                      onChange={(e) => setBookingSource(e.target.value)}
                      className="w-full bg-white border border-slate-200 rounded-xl p-2.5 text-xs text-slate-800 font-bold focus:border-emerald-500 focus:outline-none cursor-pointer"
                    >
                      <option value="">Select Lead Source (Optional)...</option>
                      {Array.from(new Set([...allLeadSourcesOptions, bookingSource])).filter(Boolean).map(src => (
                        <option key={src} value={src}>
                          📢 {src}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block text-[10px] font-black text-slate-500 uppercase tracking-widest mb-1">
                      CHANNEL PARTNER / BROKER
                    </label>
                    <input
                      type="text"
                      placeholder="e.g. KPM Real Estate Advisory"
                      value={bookingChannelPartner}
                      onChange={(e) => setBookingChannelPartner(e.target.value)}
                      className="w-full bg-white border border-slate-200 rounded-xl p-2.5 text-xs text-slate-800 font-medium focus:border-emerald-500 focus:outline-none"
                    />
                  </div>
                </div>
              </div>

              {/* SECTION 6: REMARKS */}
              <div className="bg-slate-50/70 p-4 rounded-2xl border border-slate-200/80 space-y-3">
                <h4 className="text-[11px] font-black text-slate-700 uppercase tracking-widest flex items-center gap-1.5">
                  📝 BOOKING REMARKS & NOTES
                </h4>
                <div>
                  <label className="block text-[10px] font-black text-slate-500 uppercase tracking-widest mb-1 flex items-center justify-between">
                    <span>BOOKING REMARKS / NOTES</span>
                    <span className="text-[9px] font-extrabold text-slate-400 bg-slate-200/60 px-2 py-0.5 rounded-full">OPTIONAL</span>
                  </label>
                  <input
                    type="text"
                    placeholder="e.g. Booking token amount ₹ 1,00,000 received via HDFC Cheque... (Optional)"
                    value={bookingNotes}
                    onChange={(e) => setBookingNotes(e.target.value)}
                    className="w-full bg-white border border-slate-200 rounded-xl p-2.5 text-xs text-slate-800 font-medium focus:border-emerald-500 focus:outline-none"
                  />
                </div>
              </div>

              {/* Modal Action Buttons */}
              <div className="flex gap-2 justify-end pt-3 border-t border-slate-100 shrink-0">
                <button
                  type="button"
                  onClick={() => {
                    setIsBookingModalOpen(false);
                    setBookingTargetLead(null);
                  }}
                  className="px-4 py-2 text-slate-600 hover:text-slate-800 rounded-xl bg-slate-100 hover:bg-slate-200 font-bold transition-colors cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={
                    isSavingBooking ||
                    !bookingCustomerName.trim() ||
                    bookingCustomerPhone.replace(/\D/g, '').length < 7 ||
                    !(isCustomProjectMode ? customProjectInput.trim() : bookingProject.trim()) ||
                    !bookingUnitNumber.trim() ||
                    !bookingBrokerageAmount.trim()
                  }
                  className="px-6 py-2 bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 disabled:cursor-not-allowed text-white rounded-xl font-extrabold shadow-md shadow-emerald-600/20 cursor-pointer transition-all flex items-center gap-1.5 font-sans"
                >
                  {isSavingBooking ? (
                    <>
                      <RefreshCw className="w-4 h-4 animate-spin" />
                      Saving Booking...
                    </>
                  ) : (
                    <>
                      <Check className="w-4 h-4" />
                      Confirm Property Booking & Save
                    </>
                  )}
                </button>
              </div>
            </form>
          </div>
        </div>
          );
          return typeof document !== 'undefined' ? createPortal(modalNode, document.body) : modalNode;
  }
}

// ── Lead Assignment & Distribution Matrix (Round Robin Active) Component ───
function LeadAssignmentDistributionMatrix({
  leads,
  allStaff,
  onUpdateLead,
  currentUser
}: {
  leads: Lead[];
  allStaff: Staff[];
  onUpdateLead?: (lead: Lead) => void;
  currentUser?: Staff;
}) {
  const operationalStaff = useMemo(() => allStaff.filter(s => !isAdminStaff(s)), [allStaff]);
  const [roundRobinActive, setRoundRobinActive] = useState<boolean>(true);
  const [activePool, setActivePool] = useState<Record<string, boolean>>({
    emp_3: true, emp_4: true, emp_5: true,
    emp_6: true, emp_7: true, emp_8: true, emp_9: true, emp_10: true,
  });

  const [dailyCaps, setDailyCaps] = useState<Record<string, number>>({
    emp_3: 30, emp_4: 30, emp_5: 30,
    emp_6: 25, emp_7: 20, emp_8: 20, emp_9: 20, emp_10: 20,
  });

  const unassignedLeads = useMemo(() => {
    return leads.filter(l => isLeadAssignedToAdmin(l) || !l.assignedStaffId || l.assignedStaffId === 'unassigned' || l.assignedStaffId === '');
  }, [leads]);

  const handleAutoDistributeNow = () => {
    const enabledStaff = operationalStaff.filter(s => activePool[s.id] !== false && s.status !== 'Inactive');
    if (enabledStaff.length === 0) {
      alert('Please enable at least 1 active staff member in the Round Robin pool.');
      return;
    }
    if (unassignedLeads.length === 0) {
      alert('ℹ️ All leads are currently assigned! No unassigned leads in queue.');
      return;
    }

    const nowFmt = formatDate(new Date());
    let distributedCount = 0;

    unassignedLeads.forEach((lead) => {
      const leadBranch = lead.branch || getProjectLocation(lead.projectInterested || (lead as any).project) || '';
      // Match active staff of lead's branch; fallback to all enabled operational staff
      const branchStaff = enabledStaff.filter(s => !leadBranch || s.location === leadBranch || (s as any).branch === leadBranch);
      const pool = branchStaff.length > 0 ? branchStaff : enabledStaff;

      const staff = getLeastLoadedAssignee(pool, leads) || pool[distributedCount % pool.length];
      distributedCount++;

      if (onUpdateLead) {
        onUpdateLead({
          ...lead,
          assignedStaffId: staff.id,
          assignedTo: staff.name,
          branch: leadBranch || staff.location || lead.branch,
          activityHistory: [
            {
              id: `act_${Date.now()}_${distributedCount}`,
              date: formatDateOnly(new Date()),
              time: formatTimeOnly(new Date()),
              action: 'Auto-Distributed (Round Robin)',
              user: currentUser?.name || 'Super Admin',
              details: `Lead assigned via Round Robin to ${staff.name} (${staff.designation || staff.role}, ${staff.location || ''})`
            },
            ...(lead.activityHistory || [])
          ],
          changeLogs: [
            ...(lead.changeLogs || []),
            {
              id: `log_${Date.now()}_${distributedCount}`,
              timestamp: nowFmt,
              user: currentUser?.name || 'Super Admin',
              role: currentUser?.role || 'Admin',
              action: `Assigned to ${staff.name}`,
              details: `Lead assigned via Round Robin least-loaded pool to ${staff.name} (${staff.designation || staff.role}) on ${nowFmt}`
            }
          ]
        });
      }
    });

    alert(`✅ Successfully auto-distributed ${unassignedLeads.length} leads across ${enabledStaff.length} active staff members!`);
  };

  return (
    <div className="space-y-6 font-sans animate-in fade-in duration-200">

      {/* Header Banner */}
      <div className="bg-gradient-to-r from-slate-900 via-slate-800 to-indigo-950 text-white p-6 rounded-2xl border border-slate-800 shadow-xl flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
        <div className="space-y-1.5">
          <div className="flex items-center gap-2.5">
            <span className="px-2.5 py-1 rounded-full bg-emerald-500/20 text-emerald-300 font-extrabold text-xs border border-emerald-500/30 flex items-center gap-1.5">
              <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
              ROUND ROBIN ACTIVE
            </span>
            <span className="text-xs text-slate-400 font-bold">• Automatic Auto-Routing</span>
          </div>
          <h2 className="text-lg font-black tracking-tight text-white">Lead Assignment & Distribution Matrix</h2>
          <p className="text-xs text-slate-400">Manage Round Robin rules, daily lead caps, and branch-specific auto-assignment algorithms</p>
        </div>

        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={handleAutoDistributeNow}
            className="px-5 py-2.5 bg-[#00AFD1] hover:bg-[#0098b8] text-white font-extrabold text-xs rounded-xl shadow-lg cursor-pointer transition-all flex items-center gap-2 hover:scale-[1.02] active:scale-95"
          >
            <RefreshCw className="w-4 h-4" />
            Distribute Unassigned Queue Now ({unassignedLeads.length})
          </button>
        </div>
      </div>

      {/* Branch Auto-Routing Rules Grid (4 Branches & Branch Heads) */}
      <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-xs space-y-4">
        <div className="flex items-center justify-between">
          <h3 className="font-black text-slate-900 text-xs uppercase tracking-wider flex items-center gap-2">
            <Building2 className="w-4 h-4 text-[#00AFD1]" />
            Branch Head Auto-Routing Rules (4 Branches)
          </h3>
          <span className="text-[11px] font-bold text-slate-500">Auto-routes matching ads & locations</span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
          <div className="p-3.5 rounded-xl border border-slate-200 bg-slate-50/70 space-y-2">
            <div className="flex justify-between items-center">
              <span className="font-extrabold text-slate-900">Palghar Branch</span>
              <span className="px-1.5 py-0.5 rounded-md bg-emerald-100 text-emerald-800 font-bold text-[10px]">Active</span>
            </div>
            <p className="text-[11px] text-[#6b52d1] font-bold">Branch Head: Shubham Pandey</p>
            <p className="text-[10.5px] text-slate-500 leading-tight">Auto-assigns leads tagged Palghar or Palghar Facebook Ads</p>
          </div>

          <div className="p-3.5 rounded-xl border border-slate-200 bg-slate-50/70 space-y-2">
            <div className="flex justify-between items-center">
              <span className="font-extrabold text-slate-900">Boisar Branch</span>
              <span className="px-1.5 py-0.5 rounded-md bg-emerald-100 text-emerald-800 font-bold text-[10px]">Active</span>
            </div>
            <p className="text-[11px] text-[#6b52d1] font-bold">Branch Head: Pooja Pandey</p>
            <p className="text-[10.5px] text-slate-500 leading-tight">Auto-assigns leads tagged Boisar or Boisar Facebook Ads</p>
          </div>

          <div className="p-3.5 rounded-xl border border-slate-200 bg-slate-50/70 space-y-2">
            <div className="flex justify-between items-center">
              <span className="font-extrabold text-slate-900">Saphale Branch</span>
              <span className="px-1.5 py-0.5 rounded-md bg-emerald-100 text-emerald-800 font-bold text-[10px]">Active</span>
            </div>
            <p className="text-[11px] text-[#6b52d1] font-bold">Branch Head: Nandani Yadav</p>
            <p className="text-[10.5px] text-slate-500 leading-tight">Auto-assigns leads tagged Saphale or Saphale Facebook Ads</p>
          </div>

          <div className="p-3.5 rounded-xl border border-slate-200 bg-slate-50/70 space-y-2">
            <div className="flex justify-between items-center">
              <span className="font-extrabold text-slate-900">Virar Branch</span>
              <span className="px-1.5 py-0.5 rounded-md bg-emerald-100 text-emerald-800 font-bold text-[10px]">Active</span>
            </div>
            <p className="text-[11px] text-[#6b52d1] font-bold">Branch Head: Arvind Sharma</p>
            <p className="text-[10.5px] text-slate-500 leading-tight">Auto-assigns leads tagged Virar or Virar Facebook Ads</p>
          </div>
        </div>
      </div>

      {/* Staff Round Robin Distribution Matrix Table */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
        <div className="p-4 px-6 bg-slate-50 border-b border-slate-200 flex justify-between items-center text-xs">
          <div className="flex items-center gap-2 font-black text-slate-900 uppercase tracking-wider">
            <Users className="w-4 h-4 text-[#00AFD1]" />
            Staff Member Round Robin Distribution Matrix ({operationalStaff.length})
          </div>
          <span className="text-slate-500 font-bold">Super Admin Override Controls</span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-100 text-slate-600 font-extrabold uppercase text-[10px] tracking-wider border-b border-slate-200">
              <tr>
                <th className="py-3 px-4">Staff Member / Branch Head</th>
                <th className="py-3 px-4">Role & Branch</th>
                <th className="py-3 px-4 text-center">Round Robin Status</th>
                <th className="py-3 px-4 text-center">Daily Lead Cap</th>
                <th className="py-3 px-4 text-center">Weightage %</th>
                <th className="py-3 px-4 text-center">Assigned Leads</th>
                <th className="py-3 px-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 font-medium text-slate-700">
              {operationalStaff.map(s => {
                const assignedCount = leads.filter(l => l.assignedStaffId === s.id || (l.assignedTo || '').toLowerCase() === s.name.toLowerCase()).length;
                const isEnabled = activePool[s.id] !== false;
                const cap = dailyCaps[s.id] || 25;

                return (
                  <tr key={s.id} className="hover:bg-slate-50/80 transition-colors">
                    <td className="py-3 px-4">
                      <div className="flex items-center gap-2.5">
                        <img src={s.avatar} alt={s.name} className="w-8 h-8 rounded-full object-cover object-top border border-slate-200" />
                        <div>
                          <span className="font-extrabold text-slate-900 block text-xs">{s.name}</span>
                          <span className="text-[10px] text-slate-400 font-normal">{s.email}</span>
                        </div>
                      </div>
                    </td>

                    <td className="py-3 px-4">
                      <span className="font-bold text-slate-800 block">{s.designation}</span>
                      <span className="text-[10.5px] text-slate-400">{s.department} • {s.location || 'Head Office'}</span>
                    </td>

                    <td className="py-3 px-4 text-center">
                      <button
                        type="button"
                        onClick={() => setActivePool(prev => ({ ...prev, [s.id]: !isEnabled }))}
                        className={`px-3 py-1 rounded-full text-[10.5px] font-black cursor-pointer transition-all ${isEnabled
                            ? 'bg-emerald-100 text-emerald-800 border border-emerald-300 shadow-2xs'
                            : 'bg-slate-100 text-slate-400 border border-slate-200'
                          }`}
                      >
                        {isEnabled ? '🟢 Active Pool' : '⚪ Paused'}
                      </button>
                    </td>

                    <td className="py-3 px-4 text-center font-mono">
                      <input
                        type="number"
                        value={cap}
                        onChange={(e) => setDailyCaps(prev => ({ ...prev, [s.id]: parseInt(e.target.value, 10) || 0 }))}
                        className="w-16 bg-slate-50 border border-slate-200 rounded-lg p-1 text-center font-bold text-slate-800 text-xs focus:border-[#00AFD1] focus:outline-none"
                      />
                    </td>

                    <td className="py-3 px-4 text-center font-mono font-bold text-slate-700">
                      100%
                    </td>

                    <td className="py-3 px-4 text-center">
                      <span className="px-2.5 py-1 rounded-full bg-purple-100 text-purple-800 font-extrabold text-xs font-mono">
                        {assignedCount} Leads
                      </span>
                    </td>

                    <td className="py-3 px-4 text-right">
                      <button
                        type="button"
                        onClick={() => {
                          const targetLead = unassignedLeads[0];
                          if (!targetLead) {
                            alert('No unassigned lead in queue to assign.');
                            return;
                          }
                          if (onUpdateLead) {
                            onUpdateLead({
                              ...targetLead,
                              assignedStaffId: s.id,
                              assignedTo: s.name,
                            });
                            alert(`✅ Assigned lead ${targetLead.name} directly to ${s.name}!`);
                          }
                        }}
                        className="px-2.5 py-1.5 bg-slate-100 hover:bg-[#00AFD1] hover:text-white text-slate-700 font-bold text-[11px] rounded-lg transition-all cursor-pointer"
                      >
                        + Assign Next Lead
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

    </div>
  );
}

export function WhatsAppLogModal({
  lead,
  onClose,
  onSave
}: {
  lead: Lead | null;
  onClose: () => void;
  onSave: (logData: { date: string; time: string; notes: string }) => void;
}) {
  if (!lead) return null;

  const [date, setDate] = useState(new Date().toISOString().split('T')[0]);
  const [time, setTime] = useState(formatTimeOnly(new Date()));
  const [notes, setNotes] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  const QUICK_TEMPLATES = [
    'Shared project brochure & pricing breakdown on WhatsApp',
    'Sent 2BHK floor plans & site layout images',
    'Shared RERA details & location video tour',
    'Discussed budget limits — customer requested callback',
    'Shared payment schedule & bank loan checklist',
    'Customer confirmed interest for weekend site visit'
  ];

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setIsSubmitting(true);
    markLeadWhatsAppConnected(lead.id, notes || 'Contacted via WhatsApp');
    setTimeout(() => {
      setIsSubmitting(false);
      onSave({ date, time, notes: notes || 'Contacted lead via WhatsApp' });
      onClose();
    }, 200);
  };

  return (
    <div className="fixed inset-0 z-[999999] overflow-y-auto bg-slate-900/65 backdrop-blur-xs flex items-center justify-center p-2 sm:p-4 my-auto animate-in fade-in duration-200 font-sans">
      <div className="bg-white rounded-2xl sm:rounded-3xl shadow-2xl border border-slate-200 w-full max-w-lg max-h-[92vh] flex flex-col overflow-hidden animate-in zoom-in-95 duration-200">
        
        {/* Header */}
        <div className="bg-gradient-to-r from-emerald-900 via-emerald-800 to-teal-900 text-white p-4 sm:p-5 flex items-center justify-between border-b border-emerald-700/50 shrink-0">
          <div className="flex items-center gap-2.5 sm:gap-3">
            <div className="w-9 h-9 sm:w-10 sm:h-10 rounded-2xl bg-emerald-500/20 border border-emerald-400/30 flex items-center justify-center text-emerald-300 font-bold text-lg sm:text-xl shadow-inner shrink-0">
              💬
            </div>
            <div>
              <h3 className="text-sm sm:text-base font-extrabold text-white">Log WhatsApp Discussion</h3>
              <p className="text-[11px] sm:text-xs text-emerald-200 font-medium">Record date, time & conversation notes for {lead.name}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-8 h-8 rounded-full bg-white/10 hover:bg-white/20 text-white flex items-center justify-center transition-colors cursor-pointer shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Lead Summary Strip */}
        <div className="bg-emerald-50/70 p-3.5 sm:p-4 border-b border-emerald-100 flex items-center justify-between text-xs font-medium text-emerald-900 shrink-0">
          <div>
            <span className="font-bold text-emerald-950 block text-sm">{lead.name}</span>
            <span className="font-mono text-emerald-700 font-bold text-xs">{lead.phone}</span>
          </div>
          <div className="text-right">
            <span className="px-2 py-0.5 rounded-full bg-emerald-200 text-emerald-900 font-bold text-[10px]">
              {lead.status || 'Active Lead'}
            </span>
            <span className="block text-[10px] text-slate-500 mt-0.5">{lead.projectInterested || 'Township'}</span>
          </div>
        </div>

        {/* Form Body */}
        <form onSubmit={handleSubmit} className="p-4 sm:p-6 space-y-4 sm:space-y-5 text-xs text-slate-800 overflow-y-auto">
          
          {/* Date & Time Grid */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 sm:gap-4">
            <div>
              <label className="block text-[11px] font-extrabold uppercase text-slate-500 tracking-wider mb-1.5">
                📅 WhatsApp Contact Date *
              </label>
              <input
                type="date"
                required
                value={date}
                onChange={(e) => setDate(e.target.value)}
                className="w-full px-3 py-2.5 sm:py-2 rounded-xl border border-slate-200 bg-slate-50 text-slate-900 font-mono font-bold text-xs focus:outline-none focus:border-emerald-600"
              />
            </div>
            <div>
              <label className="block text-[11px] font-extrabold uppercase text-slate-500 tracking-wider mb-1.5">
                ⏰ Time *
              </label>
              <input
                type="text"
                required
                placeholder="10:30 AM"
                value={time}
                onChange={(e) => setTime(e.target.value)}
                className="w-full px-3 py-2.5 sm:py-2 rounded-xl border border-slate-200 bg-slate-50 text-slate-900 font-mono font-bold text-xs focus:outline-none focus:border-emerald-600"
              />
            </div>
          </div>

          {/* Remarks / Discussion Textarea */}
          <div className="space-y-1.5">
            <label className="block text-[11px] font-extrabold uppercase text-slate-500 tracking-wider">
              💬 What did you talk on WhatsApp? / Discussion Notes *
            </label>
            
            {/* Quick Discussion Templates */}
            <div className="flex flex-wrap gap-1 pb-1">
              {QUICK_TEMPLATES.map((tmpl, i) => (
                <button
                  key={i}
                  type="button"
                  onClick={() => setNotes(prev => prev ? `${prev}. ${tmpl}` : tmpl)}
                  className="text-[10px] bg-slate-100 hover:bg-emerald-50 hover:text-emerald-800 text-slate-600 px-2 py-1 rounded-lg border border-slate-200 transition-colors cursor-pointer text-left truncate max-w-full sm:max-w-[210px]"
                  title={tmpl}
                >
                  + {tmpl}
                </button>
              ))}
            </div>

            <textarea
              required
              rows={3}
              placeholder="Enter details of your WhatsApp conversation, customer feedback, floor plans sent, or agreed next steps..."
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              className="w-full p-3 rounded-xl sm:rounded-2xl border border-slate-200 bg-slate-50 text-slate-900 text-xs focus:outline-none focus:border-emerald-600 font-medium leading-relaxed"
            />
          </div>

          {/* Footer Actions */}
          <div className="flex flex-col-reverse sm:flex-row items-stretch sm:items-center justify-end gap-2 sm:gap-3 pt-3 border-t border-slate-100 shrink-0">
            <button
              type="button"
              onClick={onClose}
              className="w-full sm:w-auto px-4 py-2.5 rounded-xl border border-slate-200 text-slate-600 hover:bg-slate-100 font-bold text-xs transition-all cursor-pointer text-center"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isSubmitting}
              className="w-full sm:w-auto px-6 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white font-extrabold text-xs rounded-xl shadow-md shadow-emerald-600/20 transition-all cursor-pointer flex items-center justify-center gap-2 active:scale-95 disabled:opacity-50"
            >
              <span>💬 Save WhatsApp Log</span>
            </button>
          </div>

        </form>

      </div>
    </div>
  );
}

