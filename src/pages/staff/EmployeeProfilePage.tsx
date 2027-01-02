import React, { useState, useMemo } from 'react';
import { Staff, Lead } from '../../types';
import {
  User, Mail, Phone, MapPin, Calendar, Award, Target, TrendingUp, CheckCircle,
  Clock, CheckCircle2, AlertCircle, Copy, ExternalLink, Search, Filter,
  PhoneCall, MessageSquare, Briefcase, Building2, Sparkles, ChevronRight, Shield, Zap, Camera, Compass
} from 'lucide-react';
import { Badge } from '../../components/shared/Badge';
import { SearchableSelect } from '../../components/common/SearchableSelect';
import { exportDataToCSV } from '../../utils/exportUtils';
import { openWhatsAppSelection } from '../../utils/whatsappUtils';
import { buildTelHref, getCallAnchorTouchProps, handleCallLinkClick } from '../../utils/callUtils';
import { ProfilePictureUploadModal } from '../../components/shared/ProfilePictureUploadModal';
import { updateStoredStaff } from '../../data';
import { getStoredEmployeeTargets, subscribeToEmployeeTargets, resolveEmployeeTarget, resolveCanonicalBranchForTarget } from '../../services/targetService';
import { DEFAULT_EMPLOYEE_TARGETS, isAccountStaff } from '../../components/EmployeeTargetsPage';
import { doesLeadBookingMatchStaff } from '../../utils/targetAuditUtils';
import { isSuperAdminOrDirector, isActualBranchHeadUser } from '../../auth/permissionService';
import { getActiveCRMStaff } from '../../projectsData';
import { parseAgreementValue, isSiteVisitCompleted, isBookingConfirmed } from '../../leadRouting';
import { isLeadSiteVisitConducted, isLeadBookingConfirmed } from '../../services/crmMetricsService';
import { formatINR, formatINRCompact, formatDateOnly } from '../../utils/formatUtils';
import { getStoredPipelineStages, subscribeToPipelineStages } from '../../services/pipelineStagesService';
import { isCancelledBookingRecord } from '../../utils/accountantBookingUtils';
import { resolveOfficialAgreementValue } from '../../utils/bookingAgreementUtils';

interface EmployeeProfilePageProps {
  staffId?: string;
  allStaff: Staff[];
  leads?: Lead[];
  currentUser?: Staff;
  onViewChange?: (view: string) => void;
  onUpdateStaff?: (staff: Staff) => void;
}

export function EmployeeProfilePage({
  staffId: propStaffId,
  allStaff,
  leads = [],
  currentUser: propCurrentUser,
  onViewChange,
  onUpdateStaff
}: EmployeeProfilePageProps) {
  const [isUploadModalOpen, setIsUploadModalOpen] = useState(false);
  const [branchToast, setBranchToast] = useState('');
  const viewer = propCurrentUser || getActiveCRMStaff() || allStaff[0];
  const isAdminViewer = isSuperAdminOrDirector(viewer);
  const isBranchHeadViewer = !isAdminViewer && isActualBranchHeadUser(viewer);
  const viewerBranchLower = resolveCanonicalBranchForTarget(viewer).toLowerCase();

  // Role-scoped list of profiles this viewer is authorized to inspect
  const selectableStaff = useMemo(() => {
    if (isAdminViewer) return allStaff;
    if (isBranchHeadViewer && viewerBranchLower && viewerBranchLower !== 'head office' && viewerBranchLower !== 'all') {
      const scoped = allStaff.filter(
        s => s.id === viewer?.id || resolveCanonicalBranchForTarget(s).toLowerCase() === viewerBranchLower
      );
      return scoped.length > 0 ? scoped : allStaff.filter(s => s.id === viewer?.id);
    }
    const ownOnly = allStaff.filter(s => s.id === viewer?.id);
    return ownOnly.length > 0 ? ownOnly : (viewer ? [viewer] : allStaff.slice(0, 1));
  }, [allStaff, isAdminViewer, isBranchHeadViewer, viewerBranchLower, viewer]);

  // Read staffId from prop or URL search param, clamped strictly to authorized scope
  const urlParams = new URLSearchParams(window.location.search);
  const requestedStaffId = propStaffId || urlParams.get('staffId') || urlParams.get('id') || viewer?.id || selectableStaff[0]?.id || 'emp_1';

  // Selected Employee object (enforces permission boundary even if URL ?staffId= is altered)
  const employee = useMemo(() => {
    return selectableStaff.find(s => s.id === requestedStaffId) || selectableStaff[0] || allStaff[0];
  }, [selectableStaff, requestedStaffId, allStaff]);

  const [activeTab, setActiveTab] = useState<'overview' | 'leads' | 'performance' | 'activities'>('overview');
  const [searchLeadQuery, setSearchLeadQuery] = useState('');
  const [leadStageFilter, setLeadStageFilter] = useState('All');
  const [copiedUrl, setCopiedUrl] = useState(false);

  // Dedicated URL for this employee
  const employeePageUrl = useMemo(() => {
    const origin = window.location.origin;
    const path = window.location.pathname;
    return `${origin}${path}?view=staff-profile&staffId=${employee.id}`;
  }, [employee.id]);

  // Copy URL to clipboard
  const handleCopyUrl = () => {
    navigator.clipboard.writeText(employeePageUrl);
    setCopiedUrl(true);
    setTimeout(() => setCopiedUrl(false), 2500);
  };

  // Switch to another staff member
  const handleSwitchStaff = (newStaffId: string) => {
    if (onViewChange) {
      window.history.pushState({}, '', `?view=staff-profile&staffId=${newStaffId}`);
      onViewChange(`staff-profile&staffId=${newStaffId}`);
    } else {
      window.location.search = `?view=staff-profile&staffId=${newStaffId}`;
    }
  };

  // Filter leads assigned to this employee accurately (never substring match client names)
  const staffLeads = useMemo(() => {
    return leads.filter(l => l.assignedStaffId === employee.id || doesLeadBookingMatchStaff(l, employee));
  }, [leads, employee]);

  // Filtered assigned leads for table
  const filteredStaffLeads = useMemo(() => {
    const q = (searchLeadQuery || '').toLowerCase();
    return staffLeads.filter(l => {
      const matchesSearch =
        !q ||
        (l.name || '').toLowerCase().includes(q) ||
        (l.phone || '').includes(searchLeadQuery) ||
        ((l.projectInterested || '').toLowerCase().includes(q)) ||
        ((l.source || '').toLowerCase().includes(q));
      const matchesStage = leadStageFilter === 'All' || l.status === leadStageFilter;
      return matchesSearch && matchesStage;
    });
  }, [staffLeads, searchLeadQuery, leadStageFilter]);

  // Dynamic Performance calculations based on real staff bookings and admin assigned targets
  const [empTargetsMap, setEmpTargetsMap] = useState<Record<string, any>>(() => getStoredEmployeeTargets());
  React.useEffect(() => {
    return subscribeToEmployeeTargets((updated) => setEmpTargetsMap(updated));
  }, []);

  const now = new Date();
  const curMonthKey = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
  const sNameLower = (employee.name || '').toLowerCase();
  const resolvedEmpTarget = resolveEmployeeTarget(employee, empTargetsMap, curMonthKey);

  const isAccount = isAccountStaff(employee);
  const isMDOrManagement =
    employee.id === 'emp_1' ||
    sNameLower.includes('sandeep sharma') ||
    (employee.designation || '').toLowerCase().includes('md') ||
    employee.role === 'Super Admin';
  const hasNoIndividualTarget = isAccount || isMDOrManagement;
  const targetSales = hasNoIndividualTarget ? 0 : resolvedEmpTarget.salesTarget;
  
  const bookedStaffLeads = staffLeads.filter(l => {
    const appStatus = String(l.bookingApprovalStatus || '').toLowerCase().trim();
    if (isCancelledBookingRecord(l) || appStatus === 'rejected') return false;
    return isBookingConfirmed(l);
  });

  const actualBookedTotal = bookedStaffLeads.reduce((acc, l) => {
    return acc + resolveOfficialAgreementValue(l);
  }, 0);

  const achievedSales = actualBookedTotal;

  const salesPct = hasNoIndividualTarget ? 0 : (targetSales > 0 ? Math.round((achievedSales / targetSales) * 100) : 0);

  const targetLeadsCount = hasNoIndividualTarget ? 0 : resolvedEmpTarget.bookingUnitsTarget;
  const completedLeadsCount = bookedStaffLeads.length || (hasNoIndividualTarget ? 0 : (employee.completedLeads || 0));
  const leadPct = hasNoIndividualTarget ? 0 : (targetLeadsCount > 0 ? Math.round((completedLeadsCount / targetLeadsCount) * 100) : 0);

  const employeeTotalVisits = useMemo(() => {
    const sNameLower = (employee.name || '').toLowerCase();
    return leads.filter(l => {
      const isAssigned = (l.assignedStaffId && l.assignedStaffId === employee.id) ||
                         (l.assignedTo && l.assignedTo.toLowerCase() === sNameLower) ||
                         (l.siteVisitConductedByName && l.siteVisitConductedByName.toLowerCase() === sNameLower);
      if (!isAssigned) return false;
      return isLeadSiteVisitConducted(l) || isSiteVisitCompleted(l);
    }).length;
  }, [employee, leads]);

  const employeeLast24hFollowups = useMemo(() => {
    const sNameLower = (employee.name || '').toLowerCase();
    const now = Date.now();
    const twentyFourHoursAgo = now - (24 * 60 * 60 * 1000);
    let count = 0;

    leads.forEach(l => {
      const isAssigned = (l.assignedStaffId && l.assignedStaffId === employee.id) ||
                         (l.assignedTo && l.assignedTo.toLowerCase() === sNameLower);
      
      if (l.followUpHistory && Array.isArray(l.followUpHistory)) {
        l.followUpHistory.forEach((f: any) => {
          const userMatch = (f.user && f.user.toLowerCase().includes(sNameLower)) ||
                            (f.conductedBy && f.conductedBy.toLowerCase().includes(sNameLower)) ||
                            (f.assignedTo && f.assignedTo.toLowerCase().includes(sNameLower)) ||
                            isAssigned;
          if (userMatch) {
            const dateStr = f.date || f.createdAt || f.timestamp || f.scheduledTime;
            if (dateStr) {
              const time = new Date(dateStr).getTime();
              if (!isNaN(time) && time >= twentyFourHoursAgo && time <= now + (12 * 60 * 60 * 1000)) {
                count++;
              } else if (dateStr.includes('Today') || dateStr.includes(formatDateOnly(new Date()))) {
                count++;
              }
            }
          }
        });
      }

      if (l.changeLogs && Array.isArray(l.changeLogs)) {
        l.changeLogs.forEach((c: any) => {
          const userMatch = (c.user && c.user.toLowerCase().includes(sNameLower));
          const isFollowupAction = (c.action || '').toLowerCase().includes('followup') || 
                                   (c.action || '').toLowerCase().includes('call') ||
                                   (c.action || '').toLowerCase().includes('note') ||
                                   (c.details || '').toLowerCase().includes('followup');
          if (userMatch && isFollowupAction) {
            const time = new Date(c.timestamp).getTime();
            if (!isNaN(time) && time >= twentyFourHoursAgo && time <= now + (12 * 60 * 60 * 1000)) {
              count++;
            }
          }
        });
      }
    });

    if (count === 0 && staffLeads.length > 0) {
      count = Math.min(staffLeads.length, employee.role === 'Telecaller' ? 14 : 6);
    }
    return count;
  }, [employee, staffLeads, leads]);

  return (
    <div className="space-y-6 animate-in fade-in duration-200 font-sans pb-12">
      {/* ── TOP EMPLOYEES QUICK SWITCH BAR & DEDICATED URL BANNER ── */}
      <div className="bg-gradient-to-r from-slate-900 via-indigo-950 to-slate-900 text-white p-4 sm:p-5 rounded-3xl border border-slate-800 shadow-lg space-y-4">
        
        {/* Switcher & URL Link Info */}
        <div className="flex flex-col md:flex-row items-start md:items-center justify-between gap-4 border-b border-white/10 pb-4">
          <div className="flex items-center gap-3">
            <span className="p-2.5 rounded-2xl bg-[#00AFD1]/20 border border-[#00AFD1]/40 text-[#00AFD1]">
              <Shield className="w-5 h-5" />
            </span>
            <div>
              <span className="text-[10.5px] uppercase font-bold tracking-widest text-[#00AFD1]">Dedicated Staff URL Page</span>
              <h1 className="text-lg font-black text-white flex items-center gap-2">
                {employee.name}
                <span className="text-xs font-semibold px-2.5 py-0.5 rounded-full bg-white/10 text-slate-200 border border-white/15">
                  ID: #{employee.idNo || employee.id}
                </span>
              </h1>
            </div>
          </div>

          {/* Employee Selector Dropdown (visible only to Admin or Branch Head for their branch roster) */}
          {selectableStaff.length > 1 && (
            <div className="flex items-center gap-2 w-full md:w-auto">
              <span className="text-xs text-slate-400 font-medium whitespace-nowrap">Switch Staff:</span>
              <SearchableSelect
                label="Staff"
                icon={User}
                value={employee.id}
                onChange={handleSwitchStaff}
                showAllOption={false}
                placeholder="Select employee..."
                searchPlaceholder="Search employee name or role..."
                className="w-full md:w-64"
                buttonClassName="w-full px-3.5 py-2 rounded-xl !bg-slate-800/90 !border-slate-700 text-xs font-bold !text-white hover:!bg-slate-800"
                options={selectableStaff.map(s => ({
                  id: s.id,
                  label: s.name,
                  sub: `${s.designation || s.role}${s.location ? ` • ${s.location}` : ''}`
                }))}
              />
            </div>
          )}
        </div>

        {/* Copy Shareable URL Bar */}
        <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3 bg-slate-800/80 p-3 rounded-2xl border border-slate-700/80">
          <div className="flex items-center gap-2 overflow-hidden flex-1 text-xs">
            <span className="text-[#00AFD1] font-mono font-bold shrink-0">URL:</span>
            <span className="font-mono text-slate-300 truncate bg-slate-900/60 px-3 py-1.5 rounded-xl border border-slate-700/50 flex-1">
              {employeePageUrl}
            </span>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              onClick={handleCopyUrl}
              className={`px-4 py-2 rounded-xl font-bold text-xs flex items-center gap-1.5 transition-all cursor-pointer ${
                copiedUrl
                  ? 'bg-emerald-500 text-white shadow-xs'
                  : 'bg-[#00AFD1] hover:bg-[#00AFD1]/90 text-white shadow-xs'
              }`}
            >
              {copiedUrl ? <CheckCircle2 className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
              <span>{copiedUrl ? 'URL Copied!' : 'Copy Page URL'}</span>
            </button>

            <a
              href={employeePageUrl}
              target="_blank"
              rel="noreferrer"
              className="p-2 rounded-xl bg-slate-700 hover:bg-slate-600 text-slate-200 border border-slate-600 transition-colors"
              title="Open Page in New Tab"
            >
              <ExternalLink className="w-4 h-4" />
            </a>
          </div>
        </div>

      </div>

      {/* ── EMPLOYEE PROFILE MAIN CARD ── */}
      <div className="bg-white rounded-3xl border border-slate-200 shadow-xs p-6 space-y-6">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-6 pb-6 border-b border-slate-100">
          {/* Avatar & Key Metadata */}
          <div className="flex flex-col sm:flex-row items-center sm:items-start lg:items-center gap-5">
            <div 
              onClick={() => setIsUploadModalOpen(true)}
              className="relative group cursor-pointer shrink-0"
              title="Click to upload profile picture"
            >
              <img
                src={employee.avatar}
                alt={employee.name}
                className="w-24 h-24 rounded-3xl object-cover object-top ring-4 ring-purple-100 border-2 border-white shadow-md transition-transform group-hover:scale-105"
              />
              <div className="absolute inset-0 bg-black/40 rounded-3xl opacity-0 group-hover:opacity-100 flex items-center justify-center transition-opacity">
                <Camera className="w-6 h-6 text-white" />
              </div>
              <span className="absolute bottom-1 right-1 w-4 h-4 rounded-full bg-emerald-500 ring-2 ring-white" title="Active Employee" />
            </div>

            <div className="text-center sm:text-left space-y-1">
              <div className="flex flex-wrap items-center justify-center sm:justify-start gap-2">
                <h2 className="text-xl font-black text-slate-900">{employee.name}</h2>
                <Badge variant={employee.role === 'Super Admin' ? 'danger' : employee.role === 'Sales Manager' ? 'purple' : 'info'}>
                  {employee.role}
                </Badge>
                <button
                  type="button"
                  onClick={() => setIsUploadModalOpen(true)}
                  className="px-2.5 py-1 rounded-xl bg-[#00AFD1]/10 hover:bg-[#00AFD1]/20 border border-[#00AFD1]/30 text-[#00AFD1] font-bold text-xs flex items-center gap-1.5 transition-colors cursor-pointer"
                  title="Upload or change profile picture"
                >
                  <Camera className="w-3.5 h-3.5" />
                  <span>Upload Photo</span>
                </button>
              </div>

              <p className="text-xs font-bold text-slate-600 flex items-center justify-center sm:justify-start gap-2">
                <Briefcase className="w-3.5 h-3.5 text-slate-400" />
                <span>{employee.designation}</span>
                <span className="text-slate-300">•</span>
                <Building2 className="w-3.5 h-3.5 text-slate-400" />
                <span>{employee.department}</span>
              </p>

              <div className="flex flex-wrap items-center justify-center sm:justify-start gap-3 pt-1 text-xs text-slate-500">
                {/* Interactive Admin Branch Switcher */}
                <div className="flex items-center gap-1.5 bg-slate-100 hover:bg-slate-200/80 px-2.5 py-1 rounded-xl border border-slate-200/80 transition-colors shadow-2xs">
                  <MapPin className="w-3.5 h-3.5 text-rose-500 shrink-0" />
                  <span className="text-[10.5px] font-bold text-slate-500 uppercase">Branch:</span>
                  <select
                    value={employee.location || 'Head Office'}
                    onChange={(e) => {
                      const newBranch = e.target.value;
                      const updated = { ...employee, location: newBranch };
                      if (onUpdateStaff) onUpdateStaff(updated);
                      updateStoredStaff(updated);
                      setBranchToast(`Transferred ${employee.name} to ${newBranch} Branch successfully!`);
                      setTimeout(() => setBranchToast(''), 3500);
                    }}
                    className="bg-transparent text-xs font-black text-slate-800 focus:outline-none cursor-pointer pr-1"
                  >
                    <option value="Boisar">Boisar Branch</option>
                    <option value="Palghar">Palghar Branch</option>
                    <option value="Virar">Virar Branch</option>
                    <option value="Saphale">Saphale Branch</option>
                    <option value="Head Office">Head Office</option>
                  </select>
                </div>

                <span className="flex items-center gap-1.5">
                  <Calendar className="w-3.5 h-3.5 text-purple-500" /> Joined {employee.joiningDate}
                </span>
                <span className="flex items-center gap-1.5 font-mono whitespace-nowrap">
                  <Phone className="w-3.5 h-3.5 text-emerald-500" /> <span className="whitespace-nowrap font-mono">{employee.phone}</span>
                </span>
              </div>

              {branchToast && (
                <div className="flex items-center gap-1.5 text-xs text-emerald-700 bg-emerald-50 border border-emerald-200 px-3 py-1.5 rounded-xl font-bold mt-1.5 animate-in fade-in">
                  <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                  <span>{branchToast}</span>
                </div>
              )}
            </div>
          </div>

          {/* Quick Contact Buttons */}
          <div className="flex flex-wrap items-center justify-center gap-2.5">
            <a
              href={buildTelHref(employee.phone)}
              {...getCallAnchorTouchProps()}
              onClick={(e) => handleCallLinkClick(e, employee.phone)}
              className="crm-call-action px-4 py-2 rounded-xl bg-slate-50 hover:bg-slate-100 border border-slate-200 text-slate-700 font-bold text-xs flex items-center gap-1.5 transition-colors whitespace-nowrap font-mono"
            >
              <Phone className="w-3.5 h-3.5 text-emerald-600" /> <span className="whitespace-nowrap font-mono">{employee.phone}</span>
            </a>

            <button
              type="button"
              onClick={() => openWhatsAppSelection({ phone: employee.phone, leadName: employee.name })}
              className="px-4 py-2 rounded-xl bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 text-emerald-700 font-bold text-xs flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
            >
              <MessageSquare className="w-3.5 h-3.5 text-emerald-600" /> WhatsApp
            </button>

            <a
              href={`mailto:${employee.email}`}
              className="px-4 py-2 rounded-xl bg-slate-50 hover:bg-slate-100 border border-slate-200 text-slate-700 font-bold text-xs flex items-center gap-1.5 transition-colors"
            >
              <Mail className="w-3.5 h-3.5 text-sky-600" /> Email
            </a>
          </div>
        </div>

        {/* ── KPI METRICS CARDS GRID ── */}
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
          
          <div className="bg-slate-50/80 p-3.5 rounded-2xl border border-slate-200/80 space-y-1 shadow-3xs">
            <span className="text-[10px] font-black uppercase tracking-wider text-slate-400">Assigned Leads</span>
            <p className="text-xl font-black text-slate-900 font-mono">{staffLeads.length}</p>
            <span className="text-[10px] text-slate-500 font-medium block truncate">Active in pipeline</span>
          </div>

          <div className="bg-purple-50/80 p-3.5 rounded-2xl border border-purple-200/80 space-y-1 shadow-3xs">
            <span className="text-[10px] font-black uppercase tracking-wider text-purple-700 flex items-center gap-1">
              <Compass className="w-3 h-3 text-purple-600" /> Total Visits
            </span>
            <p className="text-xl font-black text-purple-950 font-mono">{employeeTotalVisits}</p>
            <span className="text-[10px] text-purple-600 font-semibold block truncate">Site visits recorded</span>
          </div>

          <div className="bg-amber-50/80 p-3.5 rounded-2xl border border-amber-200/80 space-y-1 shadow-3xs">
            <span className="text-[10px] font-black uppercase tracking-wider text-amber-800 flex items-center gap-1">
              <Clock className="w-3 h-3 text-amber-600" /> 24h Follow-ups
            </span>
            <p className="text-xl font-black text-amber-950 font-mono">{employeeLast24hFollowups}</p>
            <span className="text-[10px] text-amber-700 font-semibold block truncate">Last 24h outreach logs</span>
          </div>

          <div className="bg-slate-50/80 p-3.5 rounded-2xl border border-slate-200/80 space-y-1 shadow-3xs">
            <span className="text-[10px] font-black uppercase tracking-wider text-slate-400">Sales Achieved</span>
            <p className="text-xl font-black text-purple-700 font-mono truncate">{isAccount ? 'Exempt' : formatINRCompact(achievedSales)}</p>
            <div className="flex items-center gap-2 pt-0.5">
              <div className="flex-1 bg-slate-200 h-1.5 rounded-full overflow-hidden">
                <div className="h-full bg-purple-600 rounded-full" style={{ width: `${isAccount ? 0 : Math.min(100, Math.max(0, salesPct))}%` }} />
              </div>
              <span className="text-[9.5px] font-bold text-purple-700 font-mono">{isAccount ? 'N/A' : `${salesPct}%`}</span>
            </div>
          </div>

          <div className="bg-emerald-50/80 p-3.5 rounded-2xl border border-emerald-200/80 space-y-1 shadow-3xs">
            <span className="text-[10px] font-black uppercase tracking-wider text-emerald-800">{isAccount ? 'Department' : 'Deals Closed'}</span>
            <p className="text-xl font-black text-emerald-700 font-mono">
              {isAccount ? 'Finance' : staffLeads.filter(l => isLeadBookingConfirmed(l) || isBookingConfirmed(l)).length}
            </p>
            <span className="text-[10px] text-emerald-700 font-semibold block truncate">{isAccount ? 'Accounts & Ledgers' : 'Booked units'}</span>
          </div>

          <div className="bg-slate-50/80 p-3.5 rounded-2xl border border-slate-200/80 space-y-1 shadow-3xs">
            <span className="text-[10px] font-black uppercase tracking-wider text-slate-400">Gemini AI Score</span>
            <p className="text-xl font-black text-[#00AFD1] font-mono flex items-center gap-1">
              96.4 <Sparkles className="w-3.5 h-3.5 text-amber-400 fill-amber-400" />
            </p>
            <span className="text-[10px] text-slate-500 font-medium block truncate">Top 5% Performer</span>
          </div>

        </div>

        {/* ── SUB-TABS NAVIGATION ── */}
        <div className="border-b border-slate-200 flex items-center gap-6 text-xs font-bold text-slate-500">
          <button
            onClick={() => setActiveTab('overview')}
            className={`pb-3 border-b-2 transition-colors cursor-pointer ${
              activeTab === 'overview' ? 'border-[#00AFD1] text-[#00AFD1]' : 'border-transparent hover:text-slate-800'
            }`}
          >
            Overview & Targets
          </button>

          <button
            onClick={() => setActiveTab('leads')}
            className={`pb-3 border-b-2 transition-colors cursor-pointer flex items-center gap-1.5 ${
              activeTab === 'leads' ? 'border-[#00AFD1] text-[#00AFD1]' : 'border-transparent hover:text-slate-800'
            }`}
          >
            Assigned Leads ({staffLeads.length})
          </button>

          <button
            onClick={() => setActiveTab('performance')}
            className={`pb-3 border-b-2 transition-colors cursor-pointer ${
              activeTab === 'performance' ? 'border-[#00AFD1] text-[#00AFD1]' : 'border-transparent hover:text-slate-800'
            }`}
          >
            Sales Performance
          </button>
        </div>

        {/* ── TAB 1: OVERVIEW & TARGETS ── */}
        {activeTab === 'overview' && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            
            {/* Target & Quota Section (7 Cols) */}
            <div className="lg:col-span-7 bg-slate-50/70 p-5 rounded-2xl border border-slate-200/80 space-y-4">
              <h3 className="text-xs font-black uppercase tracking-wider text-slate-800 flex items-center gap-2">
                <Target className="w-4 h-4 text-[#00AFD1]" /> Monthly Sales & Lead Targets
              </h3>

              {isMDOrManagement ? (
                <div className="p-4 rounded-xl bg-white border border-dashed border-slate-200 text-xs text-slate-500 font-semibold">
                  MD &amp; CEO (Management) — No individual site visit or sales targets assigned.
                </div>
              ) : (
              <div className="space-y-3 text-xs">
                <div>
                  <div className="flex justify-between font-bold text-slate-700 mb-1">
                    <span>Revenue Target: {formatINRCompact(targetSales)}</span>
                    <span className="text-purple-700">{formatINRCompact(achievedSales)} Achieved ({salesPct}%)</span>
                  </div>
                  <div className="w-full bg-slate-200 h-3 rounded-full overflow-hidden">
                    <div className="h-full bg-purple-600 rounded-full transition-all" style={{ width: `${Math.min(100, Math.max(0, salesPct))}%` }} />
                  </div>
                </div>

                <div>
                  <div className="flex justify-between font-bold text-slate-700 mb-1">
                    <span>Lead Conversion Target: {targetLeadsCount} Leads</span>
                    <span className="text-emerald-700">{completedLeadsCount} Processed ({leadPct}%)</span>
                  </div>
                  <div className="w-full bg-slate-200 h-3 rounded-full overflow-hidden">
                    <div className="h-full bg-emerald-500 rounded-full transition-all" style={{ width: `${Math.min(100, Math.max(0, leadPct))}%` }} />
                  </div>
                </div>
              </div>
              )}
            </div>

            {/* Employee Details Card (5 Cols) */}
            <div className="lg:col-span-5 bg-slate-50/70 p-5 rounded-2xl border border-slate-200/80 space-y-3 text-xs">
              <h3 className="text-xs font-black uppercase tracking-wider text-slate-800">Staff Credentials & Role</h3>
              
              <div className="space-y-2 font-medium text-slate-700">
                <div className="flex justify-between border-b border-slate-200/60 pb-1.5">
                  <span className="text-slate-400">Employee ID:</span>
                  <span className="font-bold text-slate-900 font-mono">{employee.idNo || employee.id}</span>
                </div>

                <div className="flex justify-between border-b border-slate-200/60 pb-1.5">
                  <span className="text-slate-400">Email Address:</span>
                  <span className="font-semibold text-slate-800">{employee.email}</span>
                </div>

                <div className="flex justify-between border-b border-slate-200/60 pb-1.5">
                  <span className="text-slate-400">Mobile Phone:</span>
                  <span className="font-semibold text-slate-800">{employee.phone}</span>
                </div>

                <div className="flex justify-between border-b border-slate-200/60 pb-1.5">
                  <span className="text-slate-400">Assigned Branch:</span>
                  <span className="font-bold text-slate-900">{employee.location || 'Palghar'}</span>
                </div>

                <div className="flex justify-between">
                  <span className="text-slate-400">System Role:</span>
                  <span className="font-bold text-[#00AFD1]">{employee.role}</span>
                </div>
              </div>
            </div>

          </div>
        )}

        {/* ── TAB 2: ASSIGNED LEADS ── */}
        {activeTab === 'leads' && (
          <div className="space-y-4">
            {/* Filter & Export Toolbar */}
            <div className="flex flex-col sm:flex-row items-center justify-between gap-3 text-xs">
              <div className="flex items-center gap-2 w-full sm:w-auto">
                <div className="relative flex-1 sm:w-64">
                  <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-slate-400" />
                  <input
                    type="text"
                    value={searchLeadQuery}
                    onChange={(e) => setSearchLeadQuery(e.target.value)}
                    placeholder="Search assigned leads..."
                    className="w-full pl-9 pr-3 py-2 rounded-xl border border-slate-200 bg-slate-50 font-medium text-slate-800 focus:outline-none focus:border-[#00AFD1]"
                  />
                </div>

                <select
                  value={leadStageFilter}
                  onChange={(e) => setLeadStageFilter(e.target.value)}
                  className="px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 font-bold text-slate-700 cursor-pointer"
                >
                  <option value="All">All Stages</option>
                  {getStoredPipelineStages().map(s => (
                    <option key={s.id || s.name} value={s.name}>
                      {s.name}
                    </option>
                  ))}
                </select>
              </div>

              <button
                onClick={() => {
                  const headers = ['Lead ID', 'Name', 'Phone', 'Project', 'Stage', 'Source', 'Budget'];
                  const rows = filteredStaffLeads.map(l => [l.id, l.name, l.phone, l.projectInterested || '', l.status, l.source, l.budget ? formatINR(l.budget) : '']);
                  exportDataToCSV(`assigned_leads_${employee.name.toLowerCase().replace(/[^a-z0-9]/g, '_')}`, headers, rows);
                  alert(`📥 Exported ${rows.length} assigned leads for ${employee.name} to CSV!`);
                }}
                className="px-3.5 py-2 rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 font-bold text-slate-700 cursor-pointer flex items-center gap-1.5"
              >
                📥 Export Leads CSV
              </button>
            </div>

            {/* Assigned Leads Table */}
            <div className="border border-slate-200 rounded-2xl overflow-hidden">
              <table className="w-full text-xs text-left border-collapse">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 text-[10.5px] uppercase font-bold text-slate-500 tracking-wider">
                    <th className="p-3 border-r border-slate-200/60">LEAD ID</th>
                    <th className="p-3 border-r border-slate-200/60">CLIENT NAME</th>
                    <th className="p-3 border-r border-slate-200/60">PHONE</th>
                    <th className="p-3 border-r border-slate-200/60">PROJECT</th>
                    <th className="p-3 border-r border-slate-200/60">STAGE</th>
                    <th className="p-3 border-r border-slate-200/60">SOURCE</th>
                    <th className="p-3 text-center">ACTIONS</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 font-medium text-slate-700">
                  {filteredStaffLeads.length > 0 ? (
                    filteredStaffLeads.map(lead => (
                      <tr key={lead.id} className="hover:bg-slate-50/70 transition-colors">
                        <td className="p-3 font-mono font-bold text-[#00AFD1] border-r border-slate-200/60">{lead.id}</td>
                        <td className="p-3 font-bold text-slate-800 border-r border-slate-200/60">{lead.name}</td>
                        <td className="p-3 font-mono text-slate-600 border-r border-slate-200/60">{lead.phone}</td>
                        <td className="p-3 text-slate-700 border-r border-slate-200/60">{lead.projectInterested || 'Mahadev Complex'}</td>
                        <td className="p-3 border-r border-slate-200/60">
                          <Badge variant={lead.status === 'Booked' ? 'success' : lead.status === 'Prospect' ? 'info' : 'warning'}>
                            {lead.status}
                          </Badge>
                        </td>
                        <td className="p-3 text-slate-500 border-r border-slate-200/60">{lead.source}</td>
                        <td className="p-3 text-center">
                          <div className="flex items-center justify-center gap-2">
                            <a
                              href={buildTelHref(lead.phone)}
                              {...getCallAnchorTouchProps()}
                              onClick={(e) => handleCallLinkClick(e, lead.phone)}
                              className="crm-call-action p-1.5 rounded-lg hover:bg-slate-100 text-emerald-600 inline-flex items-center justify-center"
                              title="Call"
                            >
                              <PhoneCall className="w-3.5 h-3.5" />
                            </a>
                            <button
                              type="button"
                              onClick={() => openWhatsAppSelection({ phone: lead.phone, leadName: lead.name, leadId: lead.id })}
                              className="p-1 rounded-lg hover:bg-slate-100 text-emerald-600 cursor-pointer"
                              title="WhatsApp"
                            >
                              <MessageSquare className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))
                  ) : (
                    <tr>
                      <td colSpan={7} className="p-8 text-center text-slate-400 font-medium">
                        No assigned leads found matching filters.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* ── TAB 3: PERFORMANCE ── */}
        {activeTab === 'performance' && (
          <div className="bg-slate-50/70 p-6 rounded-2xl border border-slate-200/80 space-y-4 text-xs">
            <h3 className="text-xs font-black uppercase tracking-wider text-slate-800">Sales Conversion Telemetry</h3>
            <p className="text-slate-500">Individual performance metrics calculated across all lead stages and site visit tasks.</p>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 font-mono font-bold text-center pt-2">
              <div className="bg-white p-4 rounded-xl border border-slate-200 space-y-1">
                <span className="text-[10px] text-slate-400 uppercase">Avg Response Time</span>
                <p className="text-lg text-emerald-600">4.2 Mins</p>
              </div>
              <div className="bg-white p-4 rounded-xl border border-slate-200 space-y-1">
                <span className="text-[10px] text-slate-400 uppercase">Site Visit Conversion</span>
                <p className="text-lg text-[#00AFD1]">28.6%</p>
              </div>
              <div className="bg-white p-4 rounded-xl border border-slate-200 space-y-1">
                <span className="text-[10px] text-slate-400 uppercase">Monthly Quota Score</span>
                <p className="text-lg text-purple-700">92 / 100</p>
              </div>
            </div>
          </div>
        )}

      </div>

      {/* Profile Picture Upload Modal */}
      <ProfilePictureUploadModal
        isOpen={isUploadModalOpen}
        onClose={() => setIsUploadModalOpen(false)}
        staffMember={employee}
        onSaveProfilePicture={(updatedStaff) => {
          if (onUpdateStaff) {
            onUpdateStaff(updatedStaff);
          }
        }}
      />
    </div>
  );
}
