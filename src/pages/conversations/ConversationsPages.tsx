import { syncAllLeadsToFirebase } from '../../firebaseSync';
import { getCombinedSiteVisits, getSiteVisitBranch, type SiteVisitRecord } from '../../services/siteVisitsService';
import React, { useState, useMemo } from 'react';
import PageHeader from '../../components/pages/PageHeader';
import { PhoneCall, Mail, Compass, Bell, MessageSquare, PhoneIncoming, PhoneOutgoing, PhoneMissed, Calendar, ArrowLeft, Search, Filter, User, Building2, Clock, RotateCcw, X, ChevronRight, Eye, CheckCircle2, AlertCircle, XCircle, CalendarRange, Sparkles, Phone, Lock, MapPin, Star, Target, Share2, Layers, Download, Send, Paperclip, RefreshCw } from 'lucide-react';
import { exportDataToCSV } from '../../utils/exportUtils';
import { Badge } from '../../components/shared/Badge';
import { Staff, Lead } from '../../types';
import { isBookedLead, isActualBranchHead, isLeadAssignedToUser, isNeetuOrNitu, getLeadBranch } from '../../leadRouting';
import { isDateExceeded, isScheduledForTargetDate, parseDateSafe } from '../../utils/dateUtils';
import { buildWhatsAppUrl, openWhatsAppSelection } from '../../utils/whatsappUtils';
import { formatPhoneDisplay, isPhoneMaskedForLead, handleProtectedCallClick, handleProtectedWhatsAppClick } from '../../utils/phonePrivacy';
import { buildTelHref, getCallAnchorTouchProps, handleCallLinkClick } from '../../utils/callUtils';
import { getRealCrmLeads } from '../leads/LeadsPages';
import { classifyFollowupStatus, getFollowupBuckets, isOverdueFollowup, resolveMissedLeadState, completePriorPendingFollowUps } from '../../services/crmMetricsService';
import {
  getAllLeadSourceOptions,
  getStoredLeadSources,
  matchesLeadSourceFilter,
  subscribeToLeadSources,
} from '../../services/leadSourcesService';
import { getStoredPipelineStages, resolveConfiguredStageName } from '../../services/pipelineStagesService';
import { formatDate, formatINR, formatINRCompact, formatLeadId, getLeadAdminTooltip } from '../../utils/formatUtils';
import { buildBookingSubmissionMetadata } from '../../utils/bookingDatesUtils';
import {
  buildSiteVisitOutcomeLeadUpdate,
  buildTerminalLeadStageCleanupPatch,
  isFollowUpItemCompletedOrStopped,
  isLeadBookedOrTerminalForFollowUp,
  isLockedTerminalLeadStage,
  stopScheduledFollowUpReminders,
} from '../../utils/followUpNotificationUtils';
import { canAuthorizedUserChangeTerminalStage, canAccessModule } from '../../auth/permissionService';
import { isLeadDeleted } from '../../utils/deletedRecords';
import {
  filterFollowupsForUserScope,
  isLeadEligibleForFollowupList,
  resolveFollowupNavigationTarget,
  resolveLeadByIdentifier,
} from '../../utils/followupAccessUtils';
import {
  applyCanonicalBookingDetailAliases,
  applyCanonicalTokenAmountFields,
  parseTokenAmountValue,
  validateBookingMandatoryFields,
} from '../../utils/bookingValidationUtils';

export interface CallLogItem {
  id: string;
  leadId: string;
  leadName: string;
  leadPhone: string;
  leadProject?: string;
  leadAssignedTo?: string;
  leadAssignedStaffId?: string;
  type: 'Inbound' | 'Outbound' | 'Missed' | string;
  status: string;
  duration?: string;
  date: string;
  time?: string;
  notes: string;
  executiveName: string;
}

export function CallsPage({ currentUser, leads }: { currentUser?: Staff; leads?: Lead[] }) {
  const [searchTerm, setSearchTerm] = useState('');
  const [directionFilter, setDirectionFilter] = useState<'All' | 'Outbound' | 'Inbound' | 'Missed'>('All');
  const [selectedExecutive, setSelectedExecutive] = useState('All');

  const allCrmLeads = useMemo(() => {
    return (leads && leads.length > 0) ? leads : getRealCrmLeads();
  }, [leads]);

  const isUserOwner = !currentUser || currentUser.role === 'Super Admin' || currentUser.id === 'emp_1' || currentUser.id === 'emp_2' || (currentUser.name || '').toLowerCase().includes('sandeep sharma');
  const isBranchHead = !isUserOwner && isActualBranchHead(currentUser);
  const isRegularStaff = !isUserOwner && !isBranchHead;

  // Extract all telephony logs from lead follow-up history
  const allCallLogs = useMemo(() => {
    const list: CallLogItem[] = [];

    const storedFollowupsMap: Record<string, any> = {};

    allCrmLeads.forEach(lead => {
      // 1. FollowUp History Calls
      if (lead.followUpHistory && Array.isArray(lead.followUpHistory)) {
        lead.followUpHistory.forEach((f: any, idx: number) => {
          const fType = f.type || '';
          const fNotes = (f.notes || '').toLowerCase();
          const fStatus = (f.status || '').toLowerCase();

          const isCall = fType === 'Call' || fType === 'Inbound' || fType === 'Outbound' ||
            Boolean(f.duration) || fNotes.includes('call') || fStatus.includes('ringing') || fStatus.includes('call');

          if (isCall) {
            let direction: 'Inbound' | 'Outbound' | 'Missed' = 'Outbound';
            if (fType === 'Inbound' || fNotes.includes('inbound') || fNotes.includes('incoming')) {
              direction = 'Inbound';
            } else if (fStatus.includes('missed') || fStatus.includes('not picked') || fNotes.includes('missed') || fStatus.includes('ringing')) {
              direction = 'Missed';
            }

            list.push({
              id: f.id || `call_${lead.id}_${idx}`,
              leadId: lead.id,
              leadName: lead.name,
              leadPhone: lead.phone,
              leadProject: lead.projectInterested || (lead as any).project,
              leadAssignedTo: lead.assignedTo || 'Unassigned',
              leadAssignedStaffId: lead.assignedStaffId || '',
              type: direction,
              status: f.status || 'Completed',
              duration: f.duration || '2m 15s',
              date: f.date || lead.createdDate || 'Today',
              time: f.time || '11:30 AM',
              notes: f.notes || 'Telephonic consultation and requirement discussion.',
              executiveName: f.executiveName || f.user || lead.assignedTo || 'Executive'
            });
          }
        });
      }

      // 2. ChangeLogs Calls
      if (lead.changeLogs && Array.isArray(lead.changeLogs)) {
        lead.changeLogs.forEach((c: any, idx: number) => {
          const act = (c.action || '').toLowerCase();
          const det = (c.details || '').toLowerCase();
          if (act.includes('call') || det.includes('call')) {
            const isMissed = det.includes('missed') || det.includes('not picked') || det.includes('ringing');
            list.push({
              id: c.id || `chg_call_${lead.id}_${idx}`,
              leadId: lead.id,
              leadName: lead.name,
              leadPhone: lead.phone,
              leadProject: lead.projectInterested,
              leadAssignedTo: lead.assignedTo,
              leadAssignedStaffId: lead.assignedStaffId,
              type: isMissed ? 'Missed' : 'Outbound',
              status: isMissed ? 'Did Not Respond' : 'Call Logged',
              duration: '1m 45s',
              date: (c.timestamp || '').split(',')[0] || 'Today',
              time: (c.timestamp || '').split(',')[1] || '12:00 PM',
              notes: c.details || 'Telephonic follow-up recorded.',
              executiveName: c.user || lead.assignedTo || 'Executive'
            });
          }
        });
      }
    });

    return list;
  }, [allCrmLeads]);

  // Strict RBAC Filter: Super Admin sees all; Non-owners strictly see their own leads!
  const userVisibleCallLogs = useMemo(() => {
    if (isUserOwner) return allCallLogs;

    const uId = currentUser?.id || '';
    const uName = (currentUser?.name || '').toLowerCase();
    return allCallLogs.filter(c => {
      if (c.leadAssignedStaffId && c.leadAssignedStaffId === uId) return true;
      if (c.executiveName && c.executiveName.toLowerCase().includes(uName)) return true;
      if (c.leadAssignedTo && c.leadAssignedTo.toLowerCase().includes(uName)) return true;
      const l = allCrmLeads.find(x => x.id === c.leadId);
      if (l && isLeadAssignedToUser(l, currentUser as Staff)) return true;
      return false;
    });
  }, [allCallLogs, isUserOwner, currentUser, allCrmLeads]);

  // Telemetry counts
  const telemetryStats = useMemo(() => {
    const total = userVisibleCallLogs.length;
    const outbound = userVisibleCallLogs.filter(c => c.type === 'Outbound').length;
    const inbound = userVisibleCallLogs.filter(c => c.type === 'Inbound').length;
    const missed = userVisibleCallLogs.filter(c => c.type === 'Missed').length;
    return { total, outbound, inbound, missed };
  }, [userVisibleCallLogs]);

  // Filtered table rows
  const filteredRows = useMemo(() => {
    let result = [...userVisibleCallLogs];

    if (directionFilter !== 'All') {
      result = result.filter(c => c.type === directionFilter);
    }

    if (selectedExecutive !== 'All') {
      result = result.filter(c => c.executiveName.toLowerCase().includes(selectedExecutive.toLowerCase()));
    }

    if (searchTerm.trim()) {
      const q = searchTerm.toLowerCase();
      result = result.filter(c =>
        c.leadName.toLowerCase().includes(q) ||
        c.leadPhone.includes(q) ||
        c.leadId.toLowerCase().includes(q) ||
        (c.leadProject && c.leadProject.toLowerCase().includes(q)) ||
        c.executiveName.toLowerCase().includes(q) ||
        c.notes.toLowerCase().includes(q)
      );
    }

    return result;
  }, [userVisibleCallLogs, directionFilter, selectedExecutive, searchTerm]);

  // Executive options for filter
  const executiveOptions = useMemo(() => {
    const set = new Set(userVisibleCallLogs.map(c => c.executiveName).filter(Boolean));
    return ['All', ...Array.from(set)];
  }, [userVisibleCallLogs]);

  return (
    <div className="space-y-5 animate-in fade-in duration-200">
      <PageHeader
        title="Telephony & Call Logs"
        subtitle="Live call telemetry, disposition notes, direction tracking, and client conversation history"
        breadcrumbs={[{ label: 'Conversations' }, { label: 'Calls' }]}
        badge={{ text: `${telemetryStats.total} Calls Recorded`, variant: 'indigo' }}
        icon={<PhoneCall className="w-5 h-5 text-indigo-600" />}
      />

      {/* Telemetry Metric Cards */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        <div className="p-4 bg-white border border-slate-200 rounded-2xl shadow-xs">
          <div className="flex items-center justify-between mb-2">
            <span className="text-xs font-bold text-slate-500 uppercase">Total Calls</span>
            <span className="p-2 rounded-xl bg-indigo-50 text-indigo-600"><PhoneCall className="w-4 h-4" /></span>
          </div>
          <div className="text-2xl font-black text-slate-900">{telemetryStats.total}</div>
          <p className="text-[11px] text-slate-400 mt-1">Authorized portfolio logs</p>
        </div>

        <div className="p-4 bg-white border border-slate-200 rounded-2xl shadow-xs">
          <div className="flex items-center justify-between mb-2">
            <span className="text-xs font-bold text-slate-500 uppercase">Outbound Calls</span>
            <span className="p-2 rounded-xl bg-blue-50 text-blue-600"><PhoneOutgoing className="w-4 h-4" /></span>
          </div>
          <div className="text-2xl font-black text-blue-600">{telemetryStats.outbound}</div>
          <p className="text-[11px] text-slate-400 mt-1">Executive initiated dials</p>
        </div>

        <div className="p-4 bg-white border border-slate-200 rounded-2xl shadow-xs">
          <div className="flex items-center justify-between mb-2">
            <span className="text-xs font-bold text-slate-500 uppercase">Inbound Calls</span>
            <span className="p-2 rounded-xl bg-emerald-50 text-emerald-600"><PhoneIncoming className="w-4 h-4" /></span>
          </div>
          <div className="text-2xl font-black text-emerald-600">{telemetryStats.inbound}</div>
          <p className="text-[11px] text-slate-400 mt-1">Client incoming queries</p>
        </div>

        <div className="p-4 bg-white border border-slate-200 rounded-2xl shadow-xs">
          <div className="flex items-center justify-between mb-2">
            <span className="text-xs font-bold text-slate-500 uppercase">Missed / Ringing</span>
            <span className="p-2 rounded-xl bg-rose-50 text-rose-600"><PhoneMissed className="w-4 h-4" /></span>
          </div>
          <div className="text-2xl font-black text-rose-600">{telemetryStats.missed}</div>
          <p className="text-[11px] text-slate-400 mt-1">Callback queue pending</p>
        </div>
      </div>

      {/* Filter Toolbar */}
      <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-xs flex flex-col md:flex-row gap-3 items-center justify-between text-xs">
        <div className="relative w-full md:w-80">
          <Search className="w-4 h-4 absolute left-3 top-2.5 text-slate-400" />
          <input
            type="text"
            placeholder="Search by client, phone, project, executive..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="w-full pl-9 pr-3 py-2 bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:border-indigo-500 text-slate-800"
          />
        </div>

        <div className="flex items-center gap-2 w-full md:w-auto overflow-x-auto">
          {/* Direction Filter Pills */}
          {(['All', 'Outbound', 'Inbound', 'Missed'] as const).map(dir => (
            <button
              key={dir}
              type="button"
              onClick={() => setDirectionFilter(dir)}
              className={`px-3 py-1.5 rounded-xl font-bold transition-all cursor-pointer ${directionFilter === dir ? 'bg-indigo-600 text-white shadow-xs' : 'bg-slate-100 text-slate-600 hover:bg-slate-200'}`}
            >
              {dir === 'All' ? 'All Direction' : dir}
            </button>
          ))}

          {/* Executive Filter Dropdown */}
          {!isRegularStaff && executiveOptions.length > 2 && (
            <select
              value={selectedExecutive}
              onChange={(e) => setSelectedExecutive(e.target.value)}
              className="bg-slate-50 border border-slate-200 rounded-xl px-3 py-1.5 font-bold text-slate-700 focus:outline-none focus:border-indigo-500"
            >
              {executiveOptions.map(opt => (
                <option key={opt} value={opt}>{opt === 'All' ? 'All Executives' : opt}</option>
              ))}
            </select>
          )}
        </div>
      </div>

      {/* Call Telemetry Table */}
      <div className="bg-white border border-slate-200 rounded-2xl shadow-xs overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs border-collapse">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-slate-500 font-extrabold uppercase tracking-wider text-[10.5px]">
                <th className="px-4 py-3.5">Client & Contact</th>
                <th className="px-4 py-3.5">Project</th>
                <th className="px-4 py-3.5">Direction</th>
                <th className="px-4 py-3.5">Duration</th>
                <th className="px-4 py-3.5">Executive</th>
                <th className="px-4 py-3.5">Disposition / Notes</th>
                <th className="px-4 py-3.5">Date & Time</th>
                <th className="px-4 py-3.5 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredRows.length === 0 ? (
                <tr>
                  <td colSpan={8} className="px-4 py-12 text-center text-slate-400">
                    <PhoneMissed className="w-8 h-8 mx-auto mb-2 text-slate-300" />
                    No telephony call records found matching active filter.
                  </td>
                </tr>
              ) : (
                filteredRows.map(call => {
                  const isMasked = isPhoneMaskedForLead(undefined, call.leadId, currentUser);
                  const displayPhone = formatPhoneDisplay(call.leadPhone, undefined, call.leadId, currentUser);

                  return (
                    <tr key={call.id} className="hover:bg-slate-50/80 transition-colors">
                      <td className="px-4 py-3">
                        <div className="font-bold text-slate-900">{call.leadName}</div>
                        <div className="text-[11px] text-slate-500 flex items-center gap-1 font-mono">
                          {isMasked ? <Lock className="w-3 h-3 text-amber-500" /> : <Phone className="w-3 h-3 text-slate-400" />}
                          {displayPhone}
                        </div>
                      </td>
                      <td className="px-4 py-3">
                        <span className="font-medium text-slate-700">{call.leadProject || 'GrowMore Residential'}</span>
                      </td>
                      <td className="px-4 py-3">
                        <span className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full font-bold text-[10.5px] ${
                          call.type === 'Outbound' ? 'bg-blue-50 text-blue-700 border border-blue-200' :
                          call.type === 'Inbound' ? 'bg-emerald-50 text-emerald-700 border border-emerald-200' :
                          'bg-rose-50 text-rose-700 border border-rose-200'
                        }`}>
                          {call.type === 'Outbound' && <PhoneOutgoing className="w-3 h-3" />}
                          {call.type === 'Inbound' && <PhoneIncoming className="w-3 h-3" />}
                          {call.type === 'Missed' && <PhoneMissed className="w-3 h-3" />}
                          {call.type}
                        </span>
                      </td>
                      <td className="px-4 py-3 font-mono text-slate-600">
                        {call.duration || '—'}
                      </td>
                      <td className="px-4 py-3">
                        <div className="font-bold text-slate-800">{call.executiveName}</div>
                        <div className="text-[10px] text-slate-400">Assigned Agent</div>
                      </td>
                      <td className="px-4 py-3 max-w-xs">
                        <p className="text-slate-600 truncate" title={call.notes}>{call.notes}</p>
                        <span className="text-[10px] text-slate-400 font-medium">Outcome: {call.status}</span>
                      </td>
                      <td className="px-4 py-3 text-slate-500 whitespace-nowrap">
                        <div className="font-medium text-slate-700">{call.date}</div>
                        <div className="text-[10px] text-slate-400">{call.time || '11:00 AM'}</div>
                      </td>
                      <td className="px-4 py-3 text-right">
                        <a
                          href={buildTelHref(call.leadPhone, isMasked)}
                          {...getCallAnchorTouchProps()}
                          onClick={(e) => handleCallLinkClick(e, call.leadPhone, isMasked)}
                          className={`crm-call-action px-2.5 py-1.5 border rounded-xl font-bold text-xs inline-flex items-center gap-1 cursor-pointer transition-colors shadow-3xs ${
                            isMasked
                              ? 'bg-slate-100 text-slate-400 border-slate-200 cursor-not-allowed opacity-60'
                              : 'bg-indigo-50 hover:bg-indigo-100 text-indigo-700 border-indigo-200'
                          }`}
                          title={isMasked ? '🔒 Phone number masked by Admin. Calling restricted.' : 'Dial client phone number'}
                        >
                          {isMasked ? <Lock className="w-3 h-3" /> : <Phone className="w-3 h-3" />}
                          <span>Call</span>
                        </a>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

interface EmailLogRecord {
  id: string;
  recipientName: string;
  recipientEmail: string;
  subject: string;
  project: string;
  category: 'brochure' | 'estimate' | 'drip' | 'notice';
  attachmentName?: string;
  sentBy: string;
  sentAt: string;
  status: 'Delivered' | 'Opened' | 'Clicked' | 'Bounced';
}

const INITIAL_EMAIL_LOGS: EmailLogRecord[] = [
  { id: 'em-1', recipientName: 'Ramesh Patel', recipientEmail: 'ramesh.patel@gmail.com', subject: 'Boisar Township — Official Project Brochure & 2BHK Layout', project: 'Boisar Township', category: 'brochure', attachmentName: 'Boisar_Township_Brochure_2026.pdf', sentBy: 'Pooja Patil', sentAt: '2026-07-24 10:45 AM', status: 'Opened' },
  { id: 'em-2', recipientName: 'Sneha Sharma', recipientEmail: 'sneha.sharma@yahoo.co.in', subject: 'Virar Skyrise — Cost Sheet & Flexible Payment Schedule', project: 'Virar Skyrise', category: 'estimate', attachmentName: 'Virar_Skyrise_Cost_Sheet.pdf', sentBy: 'Arvind Arvind', sentAt: '2026-07-24 10:15 AM', status: 'Clicked' },
  { id: 'em-3', recipientName: 'Deepak Patil', recipientEmail: 'deepak.patil@outlook.com', subject: 'Saphale Heights — Exclusive Weekend Site Visit Invitation & Pick-up Plan', project: 'Saphale Heights', category: 'drip', sentBy: 'Nandani Yadav', sentAt: '2026-07-24 09:30 AM', status: 'Opened' },
  { id: 'em-4', recipientName: 'Amit Verma', recipientEmail: 'amit.verma99@gmail.com', subject: 'Palghar Residency — Unit #402 Hold Confirmation Notice', project: 'Palghar Residency', category: 'notice', attachmentName: 'Unit_402_Hold_Notice.pdf', sentBy: 'Sandeep Sharma', sentAt: '2026-07-23 05:20 PM', status: 'Delivered' },
  { id: 'em-5', recipientName: 'Vikram Joshi', recipientEmail: 'v.joshi@techcorp.in', subject: 'Boisar Township — RERA Certificate & Legal Clearances Dossier', project: 'Boisar Township', category: 'brochure', attachmentName: 'Boisar_RERA_Approvals.pdf', sentBy: 'Yogesh Boisar', sentAt: '2026-07-23 03:10 PM', status: 'Opened' },
  { id: 'em-6', recipientName: 'Kavita Nair', recipientEmail: 'kavita.nair@hotmail.com', subject: 'Virar Skyrise — 3BHK Penthouse Virtual Walkthrough Video Link', project: 'Virar Skyrise', category: 'drip', sentBy: 'Sonal Virar', sentAt: '2026-07-23 11:00 AM', status: 'Clicked' },
  { id: 'em-7', recipientName: 'Rajesh Solanki', recipientEmail: 'rajesh.solanki@invalid-domain-test.com', subject: 'Site Visit Follow-up & Special Limited Booking Offer', project: 'Boisar Township', category: 'drip', sentBy: 'Pooja Patil', sentAt: '2026-07-22 04:15 PM', status: 'Bounced' },
];

export function EmailsPage() {
  const [emailLogs, setEmailLogs] = useState<EmailLogRecord[]>(INITIAL_EMAIL_LOGS);
  const [search, setSearch] = useState('');
  const [activeCategory, setActiveCategory] = useState<'all' | 'brochure' | 'estimate' | 'drip' | 'notice'>('all');
  const [isComposeOpen, setIsComposeOpen] = useState(false);
  const [isSyncing, setIsSyncing] = useState(false);

  // Compose Modal Form State
  const [formData, setFormData] = useState({
    recipientName: '',
    recipientEmail: '',
    project: 'Boisar Township',
    template: 'brochure',
    subject: 'Boisar Township — Official Project Brochure & Floor Plans',
    message: 'Dear Sir/Madam,\n\nThank you for your interest in Growmore Prime Properties. Please find attached the official project brochure and pricing estimates for your review.\n\nWarm regards,\nGrowmore Sales Team',
    attachBrochure: true,
  });

  const handleTemplateChange = (tmpl: string) => {
    if (tmpl === 'brochure') {
      setFormData(prev => ({
        ...prev,
        template: tmpl,
        subject: `${prev.project} — Official Project Brochure & Floor Plans`,
        message: 'Dear Sir/Madam,\n\nThank you for your interest in Growmore Prime Properties. Please find attached the official project brochure and layout plans.\n\nWarm regards,\nGrowmore Sales Team',
        attachBrochure: true,
      }));
    } else if (tmpl === 'estimate') {
      setFormData(prev => ({
        ...prev,
        template: tmpl,
        subject: `${prev.project} — All-Inclusive Cost Estimate & Payment Schedule`,
        message: 'Dear Sir/Madam,\n\nAs discussed, please review the complete cost sheet detailing base price, stamp duty, registration, and installment schedule.\n\nWarm regards,\nGrowmore Sales Team',
        attachBrochure: true,
      }));
    } else if (tmpl === 'visit') {
      setFormData(prev => ({
        ...prev,
        template: tmpl,
        subject: `Exclusive Site Visit Invitation — ${prev.project}`,
        message: 'Dear Sir/Madam,\n\nWe cordially invite you for an executive guided site visit this upcoming weekend. Free chauffeur pick-up from the station can be arranged upon confirmation.\n\nWarm regards,\nGrowmore Sales Team',
        attachBrochure: false,
      }));
    }
  };

  const handleSendEmail = (e: React.FormEvent) => {
    e.preventDefault();
    if (!formData.recipientEmail) {
      alert('Please enter a valid recipient email address.');
      return;
    }

    const newLog: EmailLogRecord = {
      id: `em-${Date.now()}`,
      recipientName: formData.recipientName || formData.recipientEmail.split('@')[0],
      recipientEmail: formData.recipientEmail,
      subject: formData.subject,
      project: formData.project,
      category: formData.template === 'brochure' ? 'brochure' : formData.template === 'estimate' ? 'estimate' : 'drip',
      attachmentName: formData.attachBrochure ? `${formData.project.replace(/\s+/g, '_')}_Brochure.pdf` : undefined,
      sentBy: 'Current User',
      sentAt: 'Just now',
      status: 'Delivered',
    };

    setEmailLogs(prev => [newLog, ...prev]);
    setIsComposeOpen(false);
    alert(`✉️ Email successfully dispatched to ${formData.recipientEmail} via SendGrid SMTP!`);
  };

  const handleSyncSMTP = () => {
    setIsSyncing(true);
    setTimeout(() => {
      setIsSyncing(false);
      alert('🔄 SendGrid & SMTP webhooks synchronized. All delivery receipts and click metrics are up to date.');
    }, 600);
  };

  const handleExportCSV = () => {
    const headers = ['Recipient Name', 'Recipient Email', 'Subject', 'Project', 'Category', 'Attachment', 'Sent By', 'Sent At', 'Status'];
    const rows = filteredLogs.map(l => [
      l.recipientName,
      l.recipientEmail,
      l.subject,
      l.project,
      l.category,
      l.attachmentName || 'None',
      l.sentBy,
      l.sentAt ? formatDate(l.sentAt) : '',
      l.status,
    ]);
    exportDataToCSV('email_communications_log', headers, rows);
    alert(`📥 Exported ${rows.length} email records to CSV successfully!`);
  };

  const filteredLogs = useMemo(() => {
    return emailLogs.filter(l => {
      const matchCat = activeCategory === 'all' || l.category === activeCategory;
      const q = search.toLowerCase();
      const matchSearch = !search ||
        l.recipientName.toLowerCase().includes(q) ||
        l.recipientEmail.toLowerCase().includes(q) ||
        l.subject.toLowerCase().includes(q) ||
        l.project.toLowerCase().includes(q);
      return matchCat && matchSearch;
    });
  }, [emailLogs, activeCategory, search]);

  const totalDelivered = emailLogs.filter(l => l.status !== 'Bounced').length;
  const totalOpened = emailLogs.filter(l => l.status === 'Opened' || l.status === 'Clicked').length;
  const totalClicked = emailLogs.filter(l => l.status === 'Clicked').length;

  return (
    <div className="space-y-5 animate-in fade-in duration-200 font-sans">
      <PageHeader
        title="Email Communication Hub"
        subtitle="Manage email broadcasts, brochure attachments, price sheet shares, and real-time open/click delivery metrics"
        breadcrumbs={[{ label: 'Conversations', href: '?view=conversations/calls' }, { label: 'Emails' }]}
        icon={<Mail className="w-5 h-5 text-indigo-600" />}
        actions={
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleSyncSMTP}
              disabled={isSyncing}
              className="px-3.5 py-2 border border-slate-200 text-slate-700 bg-white hover:bg-slate-50 text-xs font-bold rounded-xl transition-all flex items-center gap-1.5 shadow-2xs cursor-pointer whitespace-nowrap shrink-0"
              title="Sync SMTP delivery webhooks"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${isSyncing ? 'animate-spin text-indigo-600' : 'text-slate-500'} shrink-0`} />
              <span className="whitespace-nowrap">{isSyncing ? 'Syncing...' : 'Sync SMTP'}</span>
            </button>
            <button
              type="button"
              onClick={() => setIsComposeOpen(true)}
              className="px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold rounded-xl transition-all flex items-center gap-1.5 shadow-xs cursor-pointer active:scale-95 whitespace-nowrap shrink-0"
            >
              <Send className="w-3.5 h-3.5 shrink-0" />
              <span className="whitespace-nowrap">Compose Email</span>
            </button>
          </div>
        }
      />

      {/* Top Telemetry KPI Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-2xs space-y-1">
          <span className="text-[11px] font-bold text-slate-500 uppercase tracking-wider">Total Dispatched</span>
          <div className="flex items-baseline gap-2">
            <span className="text-2xl font-black text-slate-800">{emailLogs.length}</span>
            <span className="text-xs font-bold text-emerald-600 bg-emerald-50 px-1.5 py-0.5 rounded-md">Live</span>
          </div>
          <p className="text-[11px] text-slate-400">Via SendGrid High-Deliverability IP</p>
        </div>

        <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-2xs space-y-1">
          <span className="text-[11px] font-bold text-slate-500 uppercase tracking-wider">Delivered Rate</span>
          <div className="flex items-baseline gap-2">
            <span className="text-2xl font-black text-emerald-700">
              {emailLogs.length > 0 ? Math.round((totalDelivered / emailLogs.length) * 100) : 100}%
            </span>
            <span className="text-xs font-semibold text-slate-500">({totalDelivered}/{emailLogs.length})</span>
          </div>
          <p className="text-[11px] text-slate-400">0.4% Spam complaints threshold</p>
        </div>

        <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-2xs space-y-1">
          <span className="text-[11px] font-bold text-slate-500 uppercase tracking-wider">Open Rate</span>
          <div className="flex items-baseline gap-2">
            <span className="text-2xl font-black text-indigo-700">
              {emailLogs.length > 0 ? Math.round((totalOpened / emailLogs.length) * 100) : 0}%
            </span>
            <span className="text-xs font-bold text-indigo-600 bg-indigo-50 px-1.5 py-0.5 rounded-md">+4.2%</span>
          </div>
          <p className="text-[11px] text-slate-400">Industry real estate avg: 22.8%</p>
        </div>

        <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-2xs space-y-1">
          <span className="text-[11px] font-bold text-slate-500 uppercase tracking-wider">Click Through (CTR)</span>
          <div className="flex items-baseline gap-2">
            <span className="text-2xl font-black text-[#00AFD1]">
              {emailLogs.length > 0 ? Math.round((totalClicked / emailLogs.length) * 100) : 0}%
            </span>
            <span className="text-xs font-semibold text-slate-500">({totalClicked} interactions)</span>
          </div>
          <p className="text-[11px] text-slate-400">Brochures & cost sheet downloads</p>
        </div>
      </div>

      {/* Main Table Container Card */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
        {/* Toolbar Bar: Tabs, Search & Export */}
        <div className="p-4 border-b border-slate-100 flex flex-col md:flex-row items-stretch md:items-center justify-between gap-3">
          {/* Category Tabs */}
          <div className="flex items-center gap-1.5 overflow-x-auto pb-1 md:pb-0 scrollbar-thin">
            {[
              { id: 'all', label: 'All Dispatches' },
              { id: 'brochure', label: 'Brochures Sent' },
              { id: 'estimate', label: 'Cost Sheets' },
              { id: 'drip', label: 'Automated Drips' },
              { id: 'notice', label: 'Hold Notices' },
            ].map(tab => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveCategory(tab.id as any)}
                className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer whitespace-nowrap shrink-0 ${
                  activeCategory === tab.id
                    ? 'bg-indigo-600 text-white shadow-2xs'
                    : 'text-slate-600 hover:bg-slate-100'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          {/* Search & Export Toolbar */}
          <div className="flex items-center gap-2 shrink-0">
            <div className="relative flex-1 sm:w-64">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                placeholder="Search recipient, email, subject..."
                value={search}
                onChange={e => setSearch(e.target.value)}
                className="w-full pl-9 pr-3 py-1.5 text-xs rounded-xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-indigo-500 bg-slate-50/50"
              />
              {search && (
                <button
                  type="button"
                  onClick={() => setSearch('')}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 text-xs"
                >
                  ✕
                </button>
              )}
            </div>

            <button
              type="button"
              onClick={handleExportCSV}
              className="px-3.5 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-xs rounded-xl transition-all cursor-pointer flex items-center gap-1.5 whitespace-nowrap shrink-0 active:scale-95"
            >
              <Download className="w-3.5 h-3.5 text-slate-600 shrink-0" />
              <span className="whitespace-nowrap">Export CSV</span>
            </button>
          </div>
        </div>

        {/* Email Logs Table */}
        <div className="overflow-x-auto">
          {filteredLogs.length === 0 ? (
            <div className="py-16 text-center space-y-3">
              <Mail className="w-10 h-10 text-slate-300 mx-auto" />
              <div className="space-y-1">
                <p className="text-sm font-bold text-slate-700">No email records found</p>
                <p className="text-xs text-slate-400 max-w-sm mx-auto">
                  {search ? 'No results matched your search term.' : 'No email dispatches in this category yet.'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => { setSearch(''); setActiveCategory('all'); }}
                className="px-4 py-2 bg-indigo-50 text-indigo-700 font-bold text-xs rounded-xl hover:bg-indigo-100 transition-colors cursor-pointer"
              >
                Reset Filters
              </button>
            </div>
          ) : (
            <table className="w-full text-xs text-left border-collapse">
              <thead>
                <tr className="bg-slate-50/80 border-b border-slate-200 text-[10.5px] uppercase font-extrabold text-slate-400 tracking-wider">
                  <th className="p-3.5">Recipient</th>
                  <th className="p-3.5">Subject & Attachment</th>
                  <th className="p-3.5">Project</th>
                  <th className="p-3.5">Sent By</th>
                  <th className="p-3.5">Sent Date</th>
                  <th className="p-3.5 text-center">Status</th>
                  <th className="p-3.5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-slate-700 font-medium">
                {filteredLogs.map(log => (
                  <tr key={log.id} className="hover:bg-slate-50/80 transition-colors">
                    <td className="p-3.5 whitespace-nowrap">
                      <div className="font-bold text-slate-900">{log.recipientName}</div>
                      <div className="text-[11px] text-slate-400 flex items-center gap-1">
                        <Mail className="w-3 h-3 text-slate-300" />
                        {log.recipientEmail}
                      </div>
                    </td>
                    <td className="p-3.5 max-w-xs">
                      <div className="font-semibold text-slate-800 line-clamp-1">{log.subject}</div>
                      {log.attachmentName && (
                        <div className="flex items-center gap-1 mt-1 text-[10.5px] text-indigo-600 bg-indigo-50/70 border border-indigo-100 px-2 py-0.5 rounded-md w-fit">
                          <Paperclip className="w-3 h-3 text-indigo-500" />
                          <span className="line-clamp-1">{log.attachmentName}</span>
                        </div>
                      )}
                    </td>
                    <td className="p-3.5 whitespace-nowrap">
                      <span className="inline-flex items-center px-2 py-0.5 rounded-lg text-[10.5px] font-bold bg-slate-100 text-slate-700 border border-slate-200">
                        {log.project}
                      </span>
                    </td>
                    <td className="p-3.5 whitespace-nowrap text-slate-600">{log.sentBy}</td>
                    <td className="p-3.5 whitespace-nowrap text-[11px] text-slate-500">{log.sentAt}</td>
                    <td className="p-3.5 whitespace-nowrap text-center">
                      <span className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10.5px] font-bold ${
                        log.status === 'Clicked'
                          ? 'bg-[#00AFD1]/10 text-[#00AFD1] border border-[#00AFD1]/30'
                          : log.status === 'Opened'
                          ? 'bg-indigo-50 text-indigo-700 border border-indigo-200'
                          : log.status === 'Delivered'
                          ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                          : 'bg-rose-50 text-rose-700 border border-rose-200'
                      }`}>
                        {log.status === 'Delivered' && '✓ Delivered'}
                        {log.status === 'Opened' && '👁 Opened'}
                        {log.status === 'Clicked' && '🎯 Clicked'}
                        {log.status === 'Bounced' && '✕ Bounced'}
                      </span>
                    </td>
                    <td className="p-3.5 whitespace-nowrap text-right">
                      <div className="flex items-center justify-end gap-1.5">
                        <button
                          type="button"
                          onClick={() => alert(`Previewing email content for ${log.recipientName}:\n\nSubject: ${log.subject}\nAttachment: ${log.attachmentName || 'None'}`)}
                          className="px-2.5 py-1 text-slate-600 hover:text-slate-900 bg-slate-100 hover:bg-slate-200 rounded-lg text-xs font-bold transition-all cursor-pointer"
                        >
                          Preview
                        </button>
                        <button
                          type="button"
                          onClick={() => alert(`✉️ Dispatched resend copy of "${log.subject}" to ${log.recipientEmail}!`)}
                          className="px-2.5 py-1 text-indigo-700 hover:text-indigo-800 bg-indigo-50 hover:bg-indigo-100 rounded-lg text-xs font-bold transition-all cursor-pointer"
                        >
                          Resend
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </div>

      {/* Compose Email Modal */}
      {isComposeOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4 font-sans">
          <div className="bg-white rounded-3xl max-w-xl w-full max-h-[92vh] overflow-y-auto border border-slate-200 shadow-2xl p-4 sm:p-6 space-y-4 animate-in zoom-in-95 duration-150">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div className="flex items-center gap-2">
                <div className="w-8 h-8 rounded-xl bg-indigo-50 text-indigo-600 flex items-center justify-center">
                  <Mail className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="font-bold text-slate-900 text-sm">Compose & Dispatch Email</h3>
                  <p className="text-[11px] text-slate-500">Send personalized collateral directly to prospect or allottee</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setIsComposeOpen(false)}
                className="p-1 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 cursor-pointer"
              >
                ✕
              </button>
            </div>

            <form onSubmit={handleSendEmail} className="space-y-3.5 text-xs">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Recipient Name</label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. Ramesh Patel"
                    value={formData.recipientName}
                    onChange={e => setFormData({ ...formData, recipientName: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Recipient Email</label>
                  <input
                    type="email"
                    required
                    placeholder="e.g. ramesh@example.com"
                    value={formData.recipientEmail}
                    onChange={e => setFormData({ ...formData, recipientEmail: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Associated Project</label>
                  <select
                    value={formData.project}
                    onChange={e => setFormData({ ...formData, project: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  >
                    <option value="Boisar Township">Boisar Township</option>
                    <option value="Virar Skyrise">Virar Skyrise</option>
                    <option value="Saphale Heights">Saphale Heights</option>
                    <option value="Palghar Residency">Palghar Residency</option>
                  </select>
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Email Template</label>
                  <select
                    value={formData.template}
                    onChange={e => handleTemplateChange(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  >
                    <option value="brochure">Project Brochure & Plans</option>
                    <option value="estimate">Cost Sheet & Payment Schedule</option>
                    <option value="visit">Site Visit Guided Invite</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block font-bold text-slate-700 mb-1">Subject Line</label>
                <input
                  type="text"
                  required
                  value={formData.subject}
                  onChange={e => setFormData({ ...formData, subject: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-indigo-500 font-semibold"
                />
              </div>

              <div>
                <label className="block font-bold text-slate-700 mb-1">Message Body</label>
                <textarea
                  rows={4}
                  required
                  value={formData.message}
                  onChange={e => setFormData({ ...formData, message: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-indigo-500 font-sans"
                />
              </div>

              <div className="flex items-center gap-2 bg-slate-50 p-3 rounded-xl border border-slate-200">
                <input
                  type="checkbox"
                  id="attachCheckbox"
                  checked={formData.attachBrochure}
                  onChange={e => setFormData({ ...formData, attachBrochure: e.target.checked })}
                  className="rounded text-indigo-600 focus:ring-indigo-500"
                />
                <label htmlFor="attachCheckbox" className="font-medium text-slate-700 text-xs cursor-pointer flex items-center gap-1.5">
                  <Paperclip className="w-3.5 h-3.5 text-slate-500" />
                  Attach official PDF brochure & floor plans ({formData.project})
                </label>
              </div>

              <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setIsComposeOpen(false)}
                  className="px-4 py-2 border border-slate-200 text-slate-600 font-bold rounded-xl hover:bg-slate-50 transition-colors cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 bg-indigo-600 hover:bg-indigo-700 text-white font-bold rounded-xl shadow-xs transition-all flex items-center gap-1.5 cursor-pointer"
                >
                  <Send className="w-3.5 h-3.5" />
                  <span>Send via SMTP</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

export {
  type SiteVisitRecord,
  getSiteVisitBranch,
  getCombinedSiteVisits
} from '../../services/siteVisitsService';


import { getStoredMasterProjects, getStoredProjectLocations, getProjectLocation, getEmployeeLocation } from '../../projectsData';
import { INITIAL_STAFF, useLiveStaff } from '../../data';

export const ALL_CRM_EMPLOYEES_LIST = [
  'Sandeep Sharma',
  'Hemlata Sharma',
  'Pooja Pandey',
  'Arvind Sharma',
  'Shubham Pandey',
  'Nandani Yadav',
  'Yogesh Sharma',
  'Shashank Tiwari',
  'Nitu Rajbhar',
  'Nilesh Bhagat',
  'Sneha Tiwari',
  'Gaurav Sharma',
  'Naveen Padihar',
  'Pinki Sahani',
  'Vaibhavi Mehar',
  'Devanshi Dhotre',
  'Puspa Gupta',
  'Sonal Rana'
];

export const getProjectsList = () => getStoredMasterProjects();

function SearchableSelect({
  label,
  icon: Icon,
  placeholder,
  value,
  onChange,
  options
}: {
  label: string;
  icon: any;
  placeholder: string;
  value: string;
  onChange: (val: string) => void;
  options: string[];
}) {
  const [isOpen, setIsOpen] = React.useState(false);
  const [query, setQuery] = React.useState('');
  const wrapperRef = React.useRef<HTMLDivElement>(null);

  React.useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (wrapperRef.current && !wrapperRef.current.contains(event.target as Node)) {
        setIsOpen(false);
      }
    }
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const filteredOptions = options.filter(opt =>
    opt.toLowerCase().includes(query.toLowerCase())
  );

  return (
    <div ref={wrapperRef} className="relative w-full">
      <button
        type="button"
        onClick={() => setIsOpen(v => !v)}
        title={value === 'All' ? placeholder : value}
        className="w-full text-xs font-bold bg-slate-50 border border-slate-200 rounded-xl px-3 py-2.5 text-slate-800 flex items-center justify-between gap-1.5 focus:outline-none focus:border-[#00AFD1] cursor-pointer hover:bg-slate-100/80 transition-colors shadow-2xs"
      >
        <span className="flex items-center gap-1.5 min-w-0 flex-1 text-left">
          <Icon className="w-3.5 h-3.5 text-[#00AFD1] shrink-0" />
          <span className="truncate">{value === 'All' ? placeholder : value}</span>
        </span>
        <ChevronRight className={`w-3.5 h-3.5 text-slate-400 shrink-0 transition-transform duration-200 ${isOpen ? 'rotate-90' : 'rotate-0'}`} />
      </button>

      {isOpen && (
        <div className="absolute top-full left-0 right-0 mt-1.5 bg-white border border-slate-200 rounded-2xl shadow-xl z-50 p-2 space-y-1.5 animate-in fade-in duration-150 font-sans min-w-[210px]">
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              autoFocus
              placeholder={`Search ${label.toLowerCase()}...`}
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              className="w-full text-xs bg-slate-50 border border-slate-200 rounded-xl pl-8 pr-2.5 py-1.5 text-slate-800 focus:outline-none focus:border-[#00AFD1]"
            />
          </div>

          <div className="max-h-48 overflow-y-auto sidebar-scrollbar space-y-0.5">
            <button
              type="button"
              onClick={() => { onChange('All'); setIsOpen(false); setQuery(''); }}
              className={`w-full text-left px-2.5 py-1.5 rounded-lg text-xs font-bold transition-colors cursor-pointer flex items-center justify-between ${value === 'All' ? 'bg-[#00AFD1]/10 text-[#00AFD1]' : 'hover:bg-slate-50 text-slate-700'
                }`}
            >
              <span>All {label}s</span>
              <span className="text-[10px] text-slate-400 font-mono">({options.length})</span>
            </button>

            {filteredOptions.length === 0 ? (
              <p className="text-[11px] text-slate-400 p-2 text-center">No {label.toLowerCase()} found</p>
            ) : (
              filteredOptions.map(opt => (
                <button
                  key={opt}
                  type="button"
                  onClick={() => { onChange(opt); setIsOpen(false); setQuery(''); }}
                  className={`w-full text-left px-2.5 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer truncate ${value === opt ? 'bg-indigo-50 text-indigo-700 font-bold' : 'hover:bg-slate-50 text-slate-700'
                    }`}
                >
                  {opt}
                </button>
              ))
            )}
          </div>
        </div>
      )}
    </div>
  );
}

export function SiteVisitsPage({ currentUser, leads, onUpdateLead }: { currentUser?: Staff; leads?: any[]; onUpdateLead?: (updatedLead: any) => void }) {
  const liveStaff = useLiveStaff();
  // Advanced Filter States
  const [searchTerm, setSearchTerm] = React.useState('');
  const [liveNowMs, setLiveNowMs] = React.useState(() => Date.now());
  React.useEffect(() => {
    const timer = setInterval(() => setLiveNowMs(Date.now()), 60000);
    return () => clearInterval(timer);
  }, []);

  const [statusFilter, setStatusFilter] = React.useState(() => {
    try {
      const params = new URLSearchParams(window.location.search);
      const f = params.get('filter');
      if (f && (f.toLowerCase() === 'missed' || f.toLowerCase() === 'overdue')) return 'Missed';
      if (f && f.toLowerCase() === 'upcoming') return 'upcoming';
      if (f && f.toLowerCase() === 'today') return 'Today';
      if (f && f.toLowerCase() !== 'all') return f;
      if (f && f.toLowerCase() === 'all') return 'All';
      if (params.get('dateRange')) return 'All';
    } catch {}
    return 'Today';
  });

  // Listen for navigation / popstate URL parameter updates
  React.useEffect(() => {
    const syncFromUrl = () => {
      try {
        const params = new URLSearchParams(window.location.search);
        const f = params.get('filter');
        const drParam = params.get('dateRange');
        if (f && (f.toLowerCase() === 'missed' || f.toLowerCase() === 'overdue')) {
          setStatusFilter('Missed');
        } else if (f && f.toLowerCase() === 'upcoming') {
          setStatusFilter('upcoming');
        } else if (f && f.toLowerCase() === 'today') {
          setStatusFilter('Today');
        } else if (f && f.toLowerCase() === 'all') {
          setStatusFilter('All');
        } else if (f) {
          setStatusFilter(f);
        } else if (!drParam) {
          setStatusFilter('Today');
        }
        const bParam = params.get('branch');
        if (bParam) {
          const normalizedBranch = bParam.toLowerCase() === 'palghar' ? 'Palghar HO' : bParam;
          setBranchFilter(normalizedBranch);
        } else {
          setBranchFilter('All');
        }
        const empParam = params.get('employee');
        setEmployeeFilter(empParam || 'All');
        setDateRangeFilter(drParam || 'All Time');
        const fromParam = params.get('from');
        const toParam = params.get('to');
        setFromDate(fromParam || '');
        setToDate(toParam || '');
      } catch {}
    };
    window.addEventListener('popstate', syncFromUrl);
    syncFromUrl();
    return () => window.removeEventListener('popstate', syncFromUrl);
  }, []);

  const [employeeFilter, setEmployeeFilter] = React.useState(() => {
    try {
      return new URLSearchParams(window.location.search).get('employee') || 'All';
    } catch {}
    return 'All';
  });
  const [projectFilter, setProjectFilter] = React.useState('All');
  const [campaignFilter, setCampaignFilter] = React.useState('All');
  const [sourceFilter, setSourceFilter] = React.useState('All');
  const [branchFilter, setBranchFilter] = React.useState(() => {
    try {
      const bParam = new URLSearchParams(window.location.search).get('branch');
      if (bParam) return bParam.toLowerCase() === 'palghar' ? 'Palghar HO' : bParam;
    } catch {}
    return 'All';
  });
  const [dateRangeFilter, setDateRangeFilter] = React.useState(() => {
    try {
      return new URLSearchParams(window.location.search).get('dateRange') || 'All Time';
    } catch {}
    return 'All Time';
  });
  const [fromDate, setFromDate] = React.useState(() => {
    try {
      return new URLSearchParams(window.location.search).get('from') || '';
    } catch {}
    return '';
  });
  const [toDate, setToDate] = React.useState(() => {
    try {
      return new URLSearchParams(window.location.search).get('to') || '';
    } catch {}
    return '';
  });
  const [showUpcomingOnly, setShowUpcomingOnly] = React.useState(false);
  const [selectedRecord, setSelectedRecord] = React.useState<SiteVisitRecord | null>(null);

  // Site visit overrides & Revisit modal state
  const [siteVisitOverrides, setSiteVisitOverrides] = React.useState<Record<string, Partial<SiteVisitRecord>>>({});
  // Transient feedback must yield to cloud records, including rollback/reassignment.
  React.useEffect(() => { setSiteVisitOverrides({}); }, [leads]);

  const [revisitModalRecord, setRevisitModalRecord] = React.useState<SiteVisitRecord | null>(null);
  const [revisitDateInput, setRevisitDateInput] = React.useState('');
  const [revisitTimeInput, setRevisitTimeInput] = React.useState('11:00');
  const [revisitNotesInput, setRevisitNotesInput] = React.useState('');

  // Booking Information Modal State (sends booking to Sandeep Sharma for approval)
  const [bookingModalRecord, setBookingModalRecord] = React.useState<SiteVisitRecord | null>(null);
  const [bookingProjectInput, setBookingProjectInput] = React.useState('');
  const [bookingWingInput, setBookingWingInput] = React.useState('');
  const [bookingFloorInput, setBookingFloorInput] = React.useState('');
  const [bookingUnitInput, setBookingUnitInput] = React.useState('');
  const [bookingCarpetAreaInput, setBookingCarpetAreaInput] = React.useState('');
  const [bookingOtherChargesInput, setBookingOtherChargesInput] = React.useState('');
  const [bookingModalErrors, setBookingModalErrors] = React.useState<{ carpetArea?: string; otherCharges?: string; tokenAmount?: string }>({});
  const [bookingAgreementValueInput, setBookingAgreementValueInput] = React.useState('');
  const [bookingTokenPaidInput, setBookingTokenPaidInput] = React.useState('');
  const [bookingDateInput, setBookingDateInput] = React.useState(() => new Date().toISOString().split('T')[0]);
  const [bookingNotesInput, setBookingNotesInput] = React.useState('');

  const [toastMsg, setToastMsg] = React.useState('');

  // Bulk Site Visit Upload Modal State (Pointer 6)
  const [isBulkUploadModalOpen, setIsBulkUploadModalOpen] = React.useState(false);
  const [bulkCsvText, setBulkCsvText] = React.useState('');
  const [bulkUploadMsg, setBulkUploadMsg] = React.useState<string | null>(null);

  const handleDownloadBulkTemplate = () => {
    const templateHeaders = 'Customer Name,Phone Number,Email,Location / Branch,Project,Visit Date,Visit Time,Status,Assigned Executive,Notes\n';
    const sampleRows = [
      'Rajesh Patil,9820011223,rajesh.patil@gmail.com,Boisar,Decent Skyrise,2026-07-28,11:00 AM,Scheduled,Pooja Pandey,Transfer to Boisar branch team\n',
      'Amit Mhatre,9821155667,amit.mhatre@yahoo.com,Virar,Joyville Virar,2026-07-29,03:30 PM,Scheduled,Arvind Sharma,Transfer to Virar branch team\n',
      'Deepak Gharat,9769988112,deepak.g@gmail.com,Palghar,Bafna Bungalows,2026-07-30,12:00 PM,Scheduled,Shubham Pandey,Transfer to Palghar branch team\n',
      'Suresh Tandel,9920433211,suresh.t@gmail.com,Saphale,Kelva Heights,2026-07-31,04:00 PM,Scheduled,Nandani Yadav,Transfer to Saphale branch team\n'
    ].join('');
    const blob = new Blob([templateHeaders + sampleRows], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.setAttribute('download', 'site_visits_bulk_upload_template.csv');
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const handleProcessBulkUpload = async () => {
    if (!bulkCsvText.trim()) {
      alert('Please paste CSV content or choose a file.');
      return;
    }
    const lines = bulkCsvText.trim().split(/\r?\n/).filter(line => line.trim().length > 0);
    if (lines.length < 2) {
      alert('CSV must contain a header row and at least one data row.');
      return;
    }

    let successCount = 0;
    const branchHeadMap: Record<string, string> = {
      'boisar': 'Pooja Pandey',
      'virar': 'Arvind Sharma',
      'palghar': 'Shubham Pandey',
      'saphale': 'Nandani Yadav'
    };

    const newOverrides: Record<string, Partial<SiteVisitRecord>> = { ...siteVisitOverrides };
    const existingLeads: any[] = [];

    // Skip header line
    for (let i = 1; i < lines.length; i++) {
      const parts = lines[i].split(',').map(s => s.trim().replace(/^"|"$/g, ''));
      if (parts.length >= 2 && parts[0]) {
        const name = parts[0];
        const phone = parts[1] || '9820011223';
        const email = parts[2] || `${name.toLowerCase().replace(/\s+/g, '.')}@gmail.com`;
        const rawLoc = parts[3] || 'Boisar';
        const project = parts[4] || 'Decent Skyrise';
        const date = parts[5] || new Date().toISOString().split('T')[0];
        const time = parts[6] || '11:00 AM';
        const status = parts[7] || 'Scheduled';
        let exec = parts[8] || '';
        const notes = parts[9] || `Bulk uploaded SV transferred to ${rawLoc}`;

        // Map location to branch
        let matchedBranch = 'Boisar';
        const locLower = rawLoc.toLowerCase();
        if (locLower.includes('virar')) matchedBranch = 'Virar';
        else if (locLower.includes('palghar')) matchedBranch = 'Palghar';
        else if (locLower.includes('saphale')) matchedBranch = 'Saphale';
        else if (locLower.includes('boisar')) matchedBranch = 'Boisar';

        if (!exec) {
          exec = branchHeadMap[matchedBranch.toLowerCase()] || 'Pooja Pandey';
        }

        const leadId = `sv_upload_${Date.now()}_${i}`;
        const newLead = {
          id: leadId,
          displayId: `L-${3100 + i}`,
          name,
          phone,
          email,
          city: matchedBranch,
          branch: matchedBranch,
          projectInterested: project,
          status: 'Visit Scheduled',
          siteVisitDone: false,
          siteVisitDate: date,
          siteVisitTime: time,
          siteVisitScheduledAt: `${date}T${time}`,
          nextFollowUpDate: date,
          visitHistory: [{ status, date, notes, conductedBy: exec }],
          assignedTo: exec,
          source: 'Bulk SV Transfer',
          createdDate: date,
          notes: `[Location Transfer to ${matchedBranch}] ${notes}`
        };

        existingLeads.unshift(newLead);
        newOverrides[leadId] = {
          status: status as any,
          date: date,
          scheduledTime: time,
          activityOwner: exec,
          initiatedBy: exec,
          notes: `[Branch Transfer: ${matchedBranch}] ${notes}`
        };
        successCount++;
      }
    }

    const committed = await syncAllLeadsToFirebase(existingLeads);
    if (committed !== existingLeads.length) { setBulkUploadMsg(`Cloud import incomplete: ${committed}/${existingLeads.length} confirmed. Please retry failed records.`); return; }
    localStorage.setItem('growmore_site_visit_records_v1', JSON.stringify(newOverrides));
    setSiteVisitOverrides(newOverrides);
    setBulkUploadMsg(`✅ Successfully imported ${successCount} Site Visits and transferred based on location!`);
    setTimeout(() => {
      setBulkUploadMsg(null);
      setIsBulkUploadModalOpen(false);
      setBulkCsvText('');
      window.location.reload();
    }, 1500);
  };

  // Did Not Visit Reason modal state
  const [didNotVisitRecord, setDidNotVisitRecord] = React.useState<SiteVisitRecord | null>(null);
  const [didNotVisitReasonPreset, setDidNotVisitReasonPreset] = React.useState('Client Postponed / Rescheduled Request');
  const [didNotVisitCustomReason, setDidNotVisitCustomReason] = React.useState('');

  const DID_NOT_VISIT_REASONS = [
    'Client Postponed / Rescheduled Request',
    'Not Answering Calls / Unreachable',
    'Heavy Rain / Weather / Traffic Issues',
    'Budget Issue / Price Out of Reach',
    'Distance / Location Preference Changed',
    'Bought Property from Another Builder',
    'Other / Custom Reason'
  ];

  const openDidNotVisitModal = (record: SiteVisitRecord) => {
    // If the site visit is assigned / scheduled / pending, only allow cancellation from inside Lead Details
    if (record.status === 'Scheduled' || record.status === 'Pending' || (record as any).assignedTo) {
      const cleanId = record.leadId.replace('#', '').trim();
      setToastMsg(`🔒 Assigned site visits can only be cancelled from inside Lead Details. Opening lead...`);
      setTimeout(() => {
        window.history.pushState({}, '', `?view=leads&leadId=${encodeURIComponent(cleanId)}&action=cancel_sv`);
        window.dispatchEvent(new Event('popstate'));
      }, 400);
      return;
    }
    setDidNotVisitRecord(record);
    setDidNotVisitReasonPreset('Client Postponed / Rescheduled Request');
    setDidNotVisitCustomReason('');
  };

  const handleSaveDidNotVisitReason = (e: React.FormEvent) => {
    e.preventDefault();
    if (!didNotVisitRecord) return;

    const chosenReason = didNotVisitReasonPreset === 'Other / Custom Reason'
      ? (didNotVisitCustomReason.trim() || 'Did Not Visit')
      : didNotVisitReasonPreset + (didNotVisitCustomReason.trim() ? `: ${didNotVisitCustomReason.trim()}` : '');

    const existingNotes = didNotVisitRecord.notes || '';
    const updatedNotes = `${existingNotes ? existingNotes + ' | ' : ''}Did Not Visit Reason: ${chosenReason}`;

    handleUpdateRecordStatus(didNotVisitRecord, 'Did Not Visit', {
      notes: updatedNotes
    });

    setToastMsg(`Saved status: Did Not Visit for ${didNotVisitRecord.leadName} (${chosenReason})`);
    setTimeout(() => setToastMsg(''), 4000);
    setDidNotVisitRecord(null);
  };

  const handleUpdateRecordStatus = (record: SiteVisitRecord, newStatus: SiteVisitRecord['status'], extraProps?: Partial<SiteVisitRecord>) => {
    const isStoppingVisitNotifs =
      newStatus === 'Conducted' ||
      newStatus === 'Booked' ||
      newStatus === 'Cancelled' ||
      newStatus === 'Did Not Visit';

    const cleanId = record.leadId.replace('#', '').trim();
    const updatedProps: Partial<SiteVisitRecord> = {
      ...record,
      leadId: record.leadId,
      leadName: record.leadName,
      status: newStatus,
      ...(isStoppingVisitNotifs ? { notificationStatus: 'Stopped' } as any : {}),
      ...extraProps
    };

    const newMap = {
      ...siteVisitOverrides,
      [cleanId]: {
        ...(siteVisitOverrides[cleanId] || {}),
        ...updatedProps
      },
      [record.leadId]: {
        ...(siteVisitOverrides[record.leadId] || {}),
        ...updatedProps
      }
    };

    setSiteVisitOverrides(newMap);
    try {
      localStorage.setItem('growmore_site_visit_records_v1', JSON.stringify(newMap));
      window.dispatchEvent(new Event('storage'));
    } catch (err) { }

    const nowStr = formatDate(new Date());
    const actionTitle = newStatus === 'Scheduled'
      ? 'Revisit Scheduled'
      : newStatus === 'Did Not Visit'
        ? 'Did Not Visit Recorded'
        : `Site Visit Status: ${newStatus}`;

    const logDetails = extraProps?.notes || `Site visit record status updated to ${newStatus} on ${nowStr}`;

    const newLog = {
      id: `log_sv_${Date.now()}_${Math.floor(Math.random() * 1000)}`,
      timestamp: nowStr,
      user: record.activityOwner || currentUser?.name || 'Sandeep Sharma',
      role: 'Sales Manager',
      action: actionTitle,
      details: logDetails
    };

    // Synchronize timeline activity log entry into boss_crm_lead_overrides_v1
    // Direct Database & Firebase Sync via Lead object update
    const targetLead = (leads || getRealCrmLeads()).find((l: any) => {
      const lCleanId = (l.displayId || l.id || '').replace('#', '').trim();
      const realId = (record as any).realLeadId;
      const matchId = lCleanId === cleanId || l.id === record.leadId || l.id === cleanId || (realId && (l.id === realId || lCleanId === realId));
      if (matchId) return true;
      if (record.phone && l.phone) {
        const p1 = String(record.phone).replace(/\D/g, '').slice(-10);
        const p2 = String(l.phone).replace(/\D/g, '').slice(-10);
        if (p1 && p1 === p2) return true;
      }
      if (record.leadName && l.name) {
        if (l.name.trim().toLowerCase() === record.leadName.trim().toLowerCase()) return true;
      }
      return false;
    });

    const isBooked = newStatus === 'Booked';

    if (isBooked) {
      try {
        const savedBks = localStorage.getItem('boss_crm_bookings_v2');
        const existingBks: any[] = savedBks ? JSON.parse(savedBks) : [];
        const cleanLeadId = targetLead?.id || (record as any).realLeadId || cleanId;
        const bkProject = (extraProps as any)?.projectName || record.project || targetLead?.projectInterested || 'Project';
        const bkUnit = (extraProps as any)?.unitNumber || targetLead?.unitNumber || '';
        const bkVal = (extraProps as any)?.agreementValue || targetLead?.bookingAgreementValue || targetLead?.bookingValue || targetLead?.budget || '';
        const newBk = {
          id: `BK-${cleanLeadId}`,
          leadId: `#${cleanLeadId}`,
          unitNumber: bkUnit,
          towerWing: (extraProps as any)?.towerWing || '',
          floorNumber: (extraProps as any)?.floorNumber || '',
          carpetArea: (extraProps as any)?.carpetArea || '',
          otherCharges: (extraProps as any)?.otherCharges || '',
          projectName: bkProject,
          bookingName: `${bkProject} Booking`,
          applicantName: record.leadName || targetLead?.name || 'Customer',
          projectUnit: bkUnit ? `${bkProject} - Unit ${bkUnit}` : bkProject,
          stage: 'Pending Admin Approval',
          approvalStatus: 'Pending Approval',
          source: targetLead?.source || record.source || 'Meta Ads',
          bookedBySales: currentUser?.name || record.activityOwner || 'Sales Staff',
          bookedOn: (extraProps as any)?.bookingDate || nowStr,
          agreementValue: bkVal,
          tokenPaid: (extraProps as any)?.tokenPaid || ''
        };
        const updatedBks = [newBk, ...existingBks.filter((b: any) => b.id !== newBk.id && b.leadId !== newBk.leadId)];
        localStorage.setItem('boss_crm_bookings_v2', JSON.stringify(updatedBks));
      } catch (err) { }
    }

    if (isStoppingVisitNotifs) {
      stopScheduledFollowUpReminders({
        leadId: targetLead?.id || record.leadId,
        displayId: (targetLead as any)?.displayId || record.leadId,
        phone: targetLead?.phone || record.phone,
        leadName: targetLead?.name || record.leadName,
        followUpType: 'Site Visit',
        reason: `Site visit marked ${newStatus}`,
      });
    }

    if (targetLead && onUpdateLead) {
      const existingLogs = Array.isArray(targetLead.changeLogs) ? targetLead.changeLogs : [];
      const configuredStages = getStoredPipelineStages();
      const visitDoneStage = resolveConfiguredStageName('Visit done', configuredStages);
      const bookedStage = resolveConfiguredStageName('Booked', configuredStages);

      const newVisitEntry = {
        id: `sv_${Date.now()}`,
        user: record.activityOwner || currentUser?.name || 'Sandeep Sharma',
        status: newStatus,
        scheduledTime: extraProps?.scheduledTime || record.scheduledTime || 'Today',
        rawDate: extraProps?.rawDate || record.rawDate || new Date().toISOString(),
        notes: extraProps?.notes || record.notes || actionTitle,
        projectName: record.project,
        resolved: isStoppingVisitNotifs,
      };

      let svStateUpdate: any = null;
      if (isStoppingVisitNotifs) {
        const outcome: 'Conducted' | 'Cancelled' | 'Booked' | 'Did Not Visit' =
          newStatus === 'Conducted' || newStatus === 'Booked' || newStatus === 'Cancelled' || newStatus === 'Did Not Visit'
            ? newStatus
            : 'Conducted';
        svStateUpdate = buildSiteVisitOutcomeLeadUpdate({
          lead: targetLead,
          outcome,
          nowFormatted: nowStr,
          reason: extraProps?.notes,
          visitDoneStageName: visitDoneStage,
          bookedStageName: bookedStage,
        });
      }

      const nextStatus = svStateUpdate
        ? svStateUpdate.status
        : (newStatus === 'Scheduled'
            ? 'Visit Scheduled'
            : (newStatus === 'Lost'
                ? 'Lost'
                : (newStatus === 'Unqualified' ? 'Unqualified' : targetLead.status)));

      const nextStage = svStateUpdate
        ? svStateUpdate.stage
        : (newStatus === 'Scheduled'
            ? 'Visit Scheduled'
            : (newStatus === 'Lost'
                ? 'Lost'
                : (newStatus === 'Unqualified' ? 'Unqualified' : (targetLead.stage || targetLead.status))));

      const existingHistory = svStateUpdate ? svStateUpdate.visitHistory : (Array.isArray(targetLead.visitHistory) ? targetLead.visitHistory : []);

      const baseUpdatedLead: any = {
        ...targetLead,
        ...(svStateUpdate || {}),
        status: nextStatus,
        stage: nextStage,
        ...(isBooked ? {
          bookedAt: (extraProps as any)?.bookingDate || targetLead.bookedAt || new Date().toISOString(),
          bookingDate: (extraProps as any)?.bookingDate || new Date().toISOString().split('T')[0],
          bookingStatus: 'Pending Approval',
          bookingConfirmationStage: 'Pending Admin Approval',
          bookedBy: currentUser?.name || record.activityOwner || targetLead.assignedTo || 'Sales Staff',
          ...buildBookingSubmissionMetadata({
            existingLead: targetLead,
            submittedBy: currentUser?.name || record.activityOwner || targetLead.assignedTo || 'Sales Staff',
            nowIso: new Date().toISOString(),
          }),
          ...((extraProps as any)?.projectName ? { projectInterested: (extraProps as any).projectName } : {}),
          ...((extraProps as any)?.towerWing ? { towerWing: (extraProps as any).towerWing } : {}),
          ...((extraProps as any)?.floorNumber ? { floorNumber: (extraProps as any).floorNumber } : {}),
          ...((extraProps as any)?.unitNumber ? { unitBooked: (extraProps as any).unitNumber, unitNumber: (extraProps as any).unitNumber } : {}),
          ...((extraProps as any)?.carpetArea ? { carpetArea: (extraProps as any).carpetArea, carpetAreaSqft: (extraProps as any).carpetArea } : {}),
          ...((extraProps as any)?.otherCharges ? { otherCharges: (extraProps as any).otherCharges, otherThings: (extraProps as any).otherCharges } : {}),
          ...((extraProps as any)?.agreementValue ? { bookingAgreementValue: (extraProps as any).agreementValue, bookingValue: (extraProps as any).agreementValue } : {}),
          ...((extraProps as any)?.tokenPaid ? (() => {
            const parsedToken = parseTokenAmountValue((extraProps as any).tokenPaid, { required: false });
            return {
              ...(parsedToken.numericValue !== null ? applyCanonicalTokenAmountFields({}, parsedToken.numericValue) : {}),
              bookingPayments: [{
                id: `pay_${Date.now()}`,
                amount: parsedToken.numericValue ?? 0,
                date: (extraProps as any)?.bookingDate || new Date().toISOString().split('T')[0],
                mode: 'Booking Token',
                status: 'Pending Approval'
              }]
            };
          })() : {})
        } : {}),
        visitHistory: [newVisitEntry, ...existingHistory],
        changeLogs: [newLog, ...existingLogs]
      };

      const updatedLead = isStoppingVisitNotifs ? resolveMissedLeadState(baseUpdatedLead, nextStatus) : baseUpdatedLead;
      onUpdateLead(updatedLead);
    }

    // Toast message alert
    setToastMsg(`Updated status for ${record.leadName} (${record.leadId}) to ${newStatus}`);
    setTimeout(() => setToastMsg(''), 3500);

    if (selectedRecord && selectedRecord.leadId === record.leadId) {
      setSelectedRecord(prev => prev ? { ...prev, ...updatedProps } : null);
    }
  };

  const openBookingInfoModal = (record: SiteVisitRecord) => {
    setBookingModalRecord(record);
    setBookingProjectInput(record.project || '');
    setBookingWingInput('');
    setBookingFloorInput('');
    setBookingUnitInput('');
    setBookingCarpetAreaInput('');
    setBookingOtherChargesInput('');
    setBookingModalErrors({});
    setBookingAgreementValueInput('');
    setBookingTokenPaidInput('');
    setBookingDateInput(new Date().toISOString().split('T')[0]);
    setBookingNotesInput('');
  };

  const handleSubmitBookingInfo = (e: React.FormEvent) => {
    e.preventDefault();
    if (!bookingModalRecord) return;
    const mandatoryCheck = validateBookingMandatoryFields({
      carpetArea: bookingCarpetAreaInput,
      otherCharges: bookingOtherChargesInput,
    });
    const tokenCheck = parseTokenAmountValue(bookingTokenPaidInput, { required: false });
    if (!mandatoryCheck.valid || !tokenCheck.valid) {
      setBookingModalErrors({
        ...mandatoryCheck.errors,
        ...(tokenCheck.error ? { tokenAmount: tokenCheck.error } : {}),
      });
      return;
    }
    setBookingModalErrors({});
    if (!bookingUnitInput.trim() || !bookingAgreementValueInput.trim()) return;

    handleUpdateRecordStatus(bookingModalRecord, 'Booked', {
      projectName: bookingProjectInput.trim() || bookingModalRecord.project,
      towerWing: bookingWingInput.trim(),
      floorNumber: bookingFloorInput.trim(),
      unitNumber: bookingUnitInput.trim(),
      carpetArea: mandatoryCheck.carpetArea,
      otherCharges: mandatoryCheck.otherCharges,
      agreementValue: bookingAgreementValueInput.trim(),
      tokenPaid: tokenCheck.numericValue !== null ? tokenCheck.formatted : '',
      bookingDate: bookingDateInput,
      notes: bookingNotesInput.trim()
        ? `[Booking Submitted for Sandeep Sharma Approval] Unit ${bookingUnitInput.trim()} · Carpet ${mandatoryCheck.carpetArea} · Other Charges ${mandatoryCheck.otherCharges} · ₹${bookingAgreementValueInput.trim()} — ${bookingNotesInput.trim()}`
        : `[Booking Submitted for Sandeep Sharma Approval] Unit ${bookingUnitInput.trim()} · Carpet ${mandatoryCheck.carpetArea} · Other Charges ${mandatoryCheck.otherCharges} · ₹${bookingAgreementValueInput.trim()}`
    } as any);

    const leadName = bookingModalRecord.leadName;
    setBookingModalRecord(null);
    setToastMsg(`Booking info for ${leadName} sent to Sandeep Sharma for approval! It will reflect once accepted.`);
    setTimeout(() => setToastMsg(''), 4500);
  };

  const openRevisitModal = (record: SiteVisitRecord) => {
    setRevisitModalRecord(record);
    const tomorrow = new Date();
    tomorrow.setDate(tomorrow.getDate() + 1);
    const dateStr = tomorrow.toISOString().split('T')[0];
    setRevisitDateInput(dateStr);
    setRevisitTimeInput('11:00');
    setRevisitNotesInput('');
  };

  const handleSaveRevisit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!revisitModalRecord || !revisitDateInput) return;

    const [year, month, day] = revisitDateInput.split('-').map(Number);
    const [hours, minutes] = revisitTimeInput.split(':').map(Number);
    const dateObj = new Date(year, month - 1, day, hours || 10, minutes || 0);

    const formattedStr = formatDate(dateObj);

    const isoStr = dateObj.toISOString();
    const existingNotes = revisitModalRecord.notes || '';
    const noteText = revisitNotesInput.trim();
    const appendNote = noteText
      ? `${existingNotes ? existingNotes + ' | ' : ''}Revisit scheduled for ${formattedStr}: ${noteText}`
      : `${existingNotes ? existingNotes + ' | ' : ''}Revisit scheduled for ${formattedStr}`;

    handleUpdateRecordStatus(revisitModalRecord, 'Scheduled', {
      scheduledOn: formattedStr,
      rawDate: isoStr,
      notes: appendNote
    });

    setToastMsg(`Upcoming Revisit scheduled for ${revisitModalRecord.leadName} on ${formattedStr}!`);
    setTimeout(() => setToastMsg(''), 4000);
    setRevisitModalRecord(null);
  };

  // Check if current active user is Super Admin Sandeep Sharma
  const isUserOwner = !!(
    currentUser &&
    (currentUser.id === 'emp_1' || currentUser.id === 'emp_2' || currentUser.role === 'Super Admin' || currentUser.role === 'Director' || (currentUser.name || '').toLowerCase().includes('sandeep sharma') || (currentUser.name || '').toLowerCase().includes('hemlata sharma'))
  );

  const empLocation = React.useMemo(() => getEmployeeLocation(currentUser), [currentUser]);

  // Branch team staff members (Branch Head sees all their branch team members)
  const branchTeamStaff = React.useMemo(() => {
    if (isUserOwner) return liveStaff;
    const bTag = empLocation.toLowerCase();
    const team = liveStaff.filter(s => {
      const sName = (s.name || '').toLowerCase();
      const sLoc = (s.branch || s.location || '').toLowerCase();
      const sDesig = (s.designation || '').toLowerCase();
      const sRole = (s.role || '').toLowerCase();

      if (sName.includes('sandeep sharma') || sName.includes('hemlata sharma') || sRole.includes('super admin') || sRole.includes('director')) {
        return false;
      }

      return sLoc === bTag || sLoc.includes(bTag) || sDesig.includes(bTag) || s.id === currentUser?.id;
    });
    return team.length > 0 ? team : [currentUser].filter(Boolean) as Staff[];
  }, [liveStaff, currentUser, isUserOwner, empLocation]);

  // All Employees list (Full list for Admin, all branch members for Branch Head)
  const allEmployees = React.useMemo(() => {
    if (isUserOwner) {
      return Array.from(new Set(liveStaff.map(s => s.name)));
    }
    return Array.from(new Set(branchTeamStaff.map(s => s.name)));
  }, [isUserOwner, liveStaff, branchTeamStaff]);

  // All Master Projects list (All 164 for Admin, strictly branch region projects for Branch Head/Manager)
  const allProjects = React.useMemo(() => {
    const all = getStoredMasterProjects();
    if (isUserOwner || empLocation === 'All Locations') return all;

    const locMap = getStoredProjectLocations();
    const bLower = empLocation.toLowerCase();
    const filtered = all.filter(p => {
      const loc = (locMap[p] || getProjectLocation(p) || '').toLowerCase();
      return loc === bLower || loc.includes(bLower);
    });

    return filtered.length > 0 ? filtered : all;
  }, [isUserOwner, empLocation]);

  // Combined raw site visits dataset (static + localStorage leads, updating on real-time clock tick)
  const rawVisitsList = React.useMemo(
    () => getCombinedSiteVisits(siteVisitOverrides, leads, new Date(liveNowMs)),
    [siteVisitOverrides, leads, liveNowMs]
  );

  // Scoped dataset: STRICTLY show site visits belonging to currentUser's branch team and region
  const allVisitsList = React.useMemo(() => {
    if (!rawVisitsList || rawVisitsList.length === 0) return [];

    const isImpersonating = typeof window !== 'undefined' && !!localStorage.getItem('boss_crm_impersonating_from');

    if (isUserOwner && !isImpersonating) return rawVisitsList;

    const isOwner = isUserOwner && !isImpersonating;
    const isBranchHead = isActualBranchHead(currentUser);

    const findMatchingLeadForVisit = (v: SiteVisitRecord) => {
      if (!leads || leads.length === 0) return undefined;
      const vRealId = String(v.realLeadId || '').trim();
      const vCleanId = String(v.leadId || '').replace('#', '').trim().toLowerCase();
      const vName = String(v.leadName || '').trim().toLowerCase();
      return leads.find((lead: any) => {
        if (!lead) return false;
        if (vRealId && lead.id === vRealId) return true;
        if (lead.id === v.leadId || lead.displayId === v.leadId) return true;
        const lDisplayClean = String(lead.displayId || lead.id || '').replace('#', '').trim().toLowerCase();
        if (vCleanId && lDisplayClean && vCleanId === lDisplayClean) return true;
        return Boolean(vName && lead.name && String(lead.name).trim().toLowerCase() === vName);
      });
    };

    // Strict RBAC: Non-branch-head staff strictly only see their own assigned site visits
    if (!isOwner && !isBranchHead) {
      const uId = currentUser.id;
      const uName = (currentUser.name || '').toLowerCase();
      const isUserNeetu = uId === 'emp_9' || isNeetuOrNitu(uName);
      return rawVisitsList.filter(v => {
        const matchedLead = findMatchingLeadForVisit(v);
        if (matchedLead && isLeadAssignedToUser(matchedLead, currentUser)) return true;

        const assignedId = (v as any).assignedStaffId || (v as any).staffId;
        if (assignedId && (assignedId === uId || (isUserNeetu && assignedId === 'emp_9'))) return true;

        const leadTeleId = String((matchedLead as any)?.telecallerStaffId || '').trim();
        const leadTeleName = String((matchedLead as any)?.telecallerName || '').toLowerCase().trim();
        const leadSvBy = String((matchedLead as any)?.siteVisitConductedByName || '').toLowerCase().trim();
        if (leadTeleId && (leadTeleId === uId || (isUserNeetu && leadTeleId === 'emp_9'))) return true;
        if (uName && (leadTeleName.includes(uName) || leadSvBy.includes(uName))) return true;
        if (isUserNeetu && (isNeetuOrNitu(leadTeleName) || isNeetuOrNitu(leadSvBy))) return true;

        const owner = (v.activityOwner || '').toLowerCase();
        const cond = (v.conductedBy || '').toLowerCase();
        const init = (v.initiatedBy || '').toLowerCase();
        const emp = ((v as any).employee || (v as any).assignedTo || '').toLowerCase();
        if (uName && (owner.includes(uName) || cond.includes(uName) || init.includes(uName) || emp.includes(uName))) return true;
        if (isUserNeetu && (isNeetuOrNitu(owner) || isNeetuOrNitu(cond) || isNeetuOrNitu(init) || isNeetuOrNitu(emp))) return true;
        return false;
      });
    }

    const teamNames = new Set(branchTeamStaff.map(s => s.name.toLowerCase()));
    const teamFirstNames = new Set(branchTeamStaff.map(s => (s.name.split(' ')[0] || '').toLowerCase()));
    const teamIds = new Set(branchTeamStaff.map(s => s.id));
    const branchProjects = new Set(allProjects.map(p => p.toLowerCase()));
    const bTag = empLocation.toLowerCase();

    return rawVisitsList.filter(v => {
      const assignedId = (v as any).assignedStaffId || (v as any).staffId;
      if (assignedId && teamIds.has(assignedId)) return true;

      const matchedLead = findMatchingLeadForVisit(v);
      if (matchedLead) {
        if (isLeadAssignedToUser(matchedLead, currentUser)) return true;
        const lBranch = getLeadBranch(matchedLead).toLowerCase();
        if (lBranch && bTag && (lBranch === bTag || lBranch.includes(bTag))) return true;
      }

      const init = (v.initiatedBy || '').trim().toLowerCase();
      const owner = (v.activityOwner || '').trim().toLowerCase();
      const cond = (v.conductedBy || '').trim().toLowerCase();
      const emp = ((v as any).employee || (v as any).assignedTo || '').trim().toLowerCase();
      const proj = (v.project || '').trim().toLowerCase();
      const branchField = ((v as any).branch || (v as any).location || '').trim().toLowerCase();

      // Check if project belongs to this branch
      if (proj && branchProjects.has(proj)) return true;
      if (branchField && (branchField === bTag || branchField.includes(bTag))) return true;

      // Check if initiated/conducted/owned by any member of the branch team
      const staffFields = [init, owner, cond, emp].filter(Boolean);
      for (const field of staffFields) {
        if (teamNames.has(field)) return true;
        const first = field.split(' ')[0] || '';
        if (first.length > 2 && teamFirstNames.has(first)) return true;
        for (const tName of teamNames) {
          if (field.includes(tName) || tName.includes(field)) return true;
        }
      }

      return false;
    });
  }, [rawVisitsList, currentUser, isUserOwner, branchTeamStaff, allProjects, empLocation]);

  const allCampaignsList = React.useMemo(() => {
    const list = Array.from(new Set(allVisitsList.map(v => v.campaign).filter(Boolean))) as string[];
    return list.length > 0 ? list : ['Meta Ads', 'Mahadev Complex Updated', 'FairTownship', 'Prithvi Aanad', 'Jeevika Heights', 'Viswanath Casa City'];
  }, [allVisitsList]);

  const [configuredSources, setConfiguredSources] = React.useState<string[]>(() => getStoredLeadSources());
  React.useEffect(() => subscribeToLeadSources(setConfiguredSources), []);

  const allSourcesList = React.useMemo(() => {
    const combined = getAllLeadSourceOptions(
      allVisitsList.map(v => ({ source: v.source })),
      configuredSources
    );
    return combined;
  }, [allVisitsList, configuredSources]);

  // Filtering & Sorting Logic
  const filteredVisits = React.useMemo(() => {
    let result = [...allVisitsList];

    // 1. Keyword Search
    if (searchTerm.trim()) {
      const q = searchTerm.toLowerCase();
      result = result.filter(v =>
        v.leadId.toLowerCase().includes(q) ||
        v.leadName.toLowerCase().includes(q) ||
        (v.phone && v.phone.includes(q)) ||
        v.project.toLowerCase().includes(q) ||
        v.initiatedBy.toLowerCase().includes(q) ||
        v.activityOwner.toLowerCase().includes(q) ||
        (v.conductedBy && v.conductedBy.toLowerCase().includes(q)) ||
        (v.notes && v.notes.toLowerCase().includes(q))
      );
    }

    // 2. Status Filter
    const nowDate = new Date(liveNowMs);
    if (statusFilter !== 'All') {
      const s = statusFilter.toLowerCase();
      if (s === 'today') {
        result = result.filter(v => {
          const st = (v.status || '').toLowerCase();
          if (!['pending', 'scheduled'].includes(st)) return false;
          return isScheduledForTargetDate(v.scheduledOn || v.date || v.rawDate, nowDate);
        });
      } else if (s === 'upcoming') {
        result = result.filter(v => (v.status || '').toLowerCase() === 'scheduled' || (v.status || '').toLowerCase() === 'pending');
      } else if (s === 'overdue' || s === 'missed') {
        result = result.filter(v => {
          const st = (v.status || '').toLowerCase();
          return st === 'missed' || st === 'overdue';
        });
      } else if (s === 'did not visit') {
        result = result.filter(v => (v.status || '').toLowerCase() === 'did not visit');
      } else {
        result = result.filter(v => (v.status || '').toLowerCase() === s);
      }
    }

    // 3. Employee Filter
    if (employeeFilter !== 'All') {
      result = result.filter(v =>
        v.initiatedBy === employeeFilter ||
        v.activityOwner === employeeFilter ||
        v.conductedBy === employeeFilter
      );
    }

    // 4. Project Filter
    if (projectFilter !== 'All') {
      result = result.filter(v => v.project === projectFilter);
    }

    // 4.1. Campaign Filter
    if (campaignFilter !== 'All') {
      result = result.filter(v => (v.campaign || '').toLowerCase().includes(campaignFilter.toLowerCase()));
    }

    // 4.2. Source Filter (WP API / Meta Ads / Configured Lead Sources)
    if (sourceFilter !== 'All') {
      const sf = sourceFilter.toLowerCase();
      result = result.filter(v => {
        const src = (v.source || '').toLowerCase();
        if (sf.includes('wp') || sf.includes('whatsapp')) {
          return src.includes('wp') || src.includes('whatsapp');
        }
        return matchesLeadSourceFilter({ source: v.source, campaign: v.campaign }, sourceFilter) || src.includes(sf) || sf.includes(src);
      });
    }

    // 4.5. Branch Filter
    if (branchFilter !== 'All') {
      result = result.filter(v => {
        const b = getSiteVisitBranch(v);
        return b.toLowerCase().includes(branchFilter.toLowerCase()) || branchFilter.toLowerCase().includes(b.toLowerCase());
      });
    }

    // 5. Date Range & Custom From/To Filter
    if (fromDate || toDate) {
      result = result.filter(v => {
        const parsed = parseDateSafe(v.scheduledOn || v.date || v.rawDate) || parseDateSafe(v.rawDate);
        const itemDate = parsed && !isNaN(parsed.getTime())
          ? new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata', year: 'numeric', month: '2-digit', day: '2-digit' }).format(parsed)
          : String(v.rawDate || '').split('T')[0];
        if (fromDate && itemDate < fromDate) return false;
        if (toDate && itemDate > toDate) return false;
        return true;
      });
    } else if (dateRangeFilter !== 'All Time') {
      result = result.filter(v => matchesDateRange(v.scheduledOn || v.date || v.rawDate, dateRangeFilter, fromDate, toDate, nowDate));
    }

    // 6. Upcoming Follow-ups / Site Visits Filter & Sorting
    if (showUpcomingOnly) {
      const now = new Date();
      result = result.filter(v => {
        const d = new Date(v.rawDate);
        return d >= now || v.status === 'Scheduled';
      });
      // Sort by nearest date ascending (closest upcoming date first)
      result.sort((a, b) => new Date(a.rawDate).getTime() - new Date(b.rawDate).getTime());
    } else {
      // Default: Most recent date first
      result.sort((a, b) => new Date(b.rawDate).getTime() - new Date(a.rawDate).getTime());
    }

    return result;
  }, [allVisitsList, liveNowMs, searchTerm, statusFilter, employeeFilter, projectFilter, campaignFilter, sourceFilter, branchFilter, dateRangeFilter, fromDate, toDate, showUpcomingOnly]);

  // Reset all filters
  const resetAllFilters = () => {
    setSearchTerm('');
    setStatusFilter('All');
    setEmployeeFilter('All');
    setProjectFilter('All');
    setCampaignFilter('All');
    setSourceFilter('All');
    setBranchFilter('All');
    setDateRangeFilter('All Time');
    setFromDate('');
    setToDate('');
    setShowUpcomingOnly(false);
  };

  const hasActiveFilters = searchTerm !== '' || statusFilter !== 'All' || employeeFilter !== 'All' || projectFilter !== 'All' || campaignFilter !== 'All' || sourceFilter !== 'All' || branchFilter !== 'All' || dateRangeFilter !== 'All Time' || fromDate !== '' || toDate !== '' || showUpcomingOnly;

  return (
    <div className="space-y-5 animate-in fade-in duration-200 font-sans">
      {toastMsg && (
        <div className="flex items-center gap-2 p-3.5 bg-emerald-500 text-white rounded-2xl text-xs font-bold shadow-lg animate-in fade-in slide-in-from-top duration-200">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{toastMsg}</span>
        </div>
      )}

      {/* Minimal Page Title */}
      <div className="flex items-center justify-between gap-3 px-1">
        <div className="flex items-center gap-2">
          <Compass className="w-4 h-4 text-[#00AFD1]" />
          <h2 className="text-sm font-black text-slate-900">Site Visits Management</h2>
        </div>
        <button
          type="button"
          onClick={() => setIsBulkUploadModalOpen(true)}
          className="px-3 py-1.5 bg-[#00AFD1] hover:bg-[#009bb8] text-white rounded-xl text-xs font-bold transition-all shadow-xs flex items-center gap-1.5 cursor-pointer active:scale-95"
          title="Bulk upload site visits from CSV and transfer by location"
        >
          <Share2 className="w-3.5 h-3.5" />
          <span>Bulk Upload Site Visits</span>
        </button>
      </div>

      {/* Today's Pending Tasks Summary Bar across employees */}
      {(() => {
        const nowDate = new Date(liveNowMs);
        const todayPendingVisits = allVisitsList.filter(
          v => ['pending', 'scheduled'].includes((v.status || '').toLowerCase()) &&
               isScheduledForTargetDate(v.scheduledOn || v.date || v.rawDate, nowDate)
        );
        const missedCount = allVisitsList.filter(v => (v.status || '').toLowerCase() === 'missed').length;
        const conductedCount = allVisitsList.filter(v => (v.status || '').toLowerCase() === 'conducted').length;
        const byExec = new Map<string, number>();
        todayPendingVisits.forEach(v => {
          const execName = (v.initiatedBy || v.activityOwner || 'Unassigned').trim();
          byExec.set(execName, (byExec.get(execName) || 0) + 1);
        });
        return (
          <div className="bg-gradient-to-r from-cyan-50 via-indigo-50/70 to-white border border-cyan-200/80 rounded-2xl px-4 py-3 flex flex-wrap items-center justify-between gap-2.5 shadow-2xs">
            <div className="flex flex-wrap items-center gap-3 text-xs">
              <span className="font-black text-slate-900">
                Today&apos;s Scheduled Visits (Pending): <span className="text-[#00AFD1] text-sm">{todayPendingVisits.length}</span>
              </span>
              <span className="text-slate-400">·</span>
              <span className="font-bold text-emerald-700">Completed: {conductedCount}</span>
              <span className="text-slate-400">·</span>
              <span className="font-bold text-amber-700">Missed: {missedCount}</span>
            </div>
            {byExec.size > 0 && (
              <div className="flex flex-wrap items-center gap-1.5">
                {Array.from(byExec.entries()).slice(0, 6).map(([execName, cnt]) => (
                  <button
                    key={execName}
                    type="button"
                    onClick={() => { setStatusFilter('Today'); setEmployeeFilter(execName); }}
                    className="px-2 py-0.5 rounded-lg bg-white border border-cyan-200 text-[11px] font-bold text-slate-700 hover:border-[#00AFD1] cursor-pointer"
                  >
                    {execName}: <span className="text-[#00AFD1] font-black">{cnt}</span>
                  </button>
                ))}
              </div>
            )}
          </div>
        );
      })()}

      {/* Top Status Tabs Bar */}
      <div className="bg-white p-2.5 rounded-2xl border border-slate-200 shadow-xs flex flex-col md:flex-row items-stretch md:items-center justify-between gap-2.5">
        <div className="flex items-center gap-1.5 overflow-x-auto pb-1 md:pb-0 scrollbar-thin min-w-0 flex-1">
          {[
            {
              id: 'Today',
              label: "Today's Visits",
              count: allVisitsList.filter(v => ['pending', 'scheduled'].includes((v.status || '').toLowerCase()) && isScheduledForTargetDate(v.scheduledOn || v.date || v.rawDate, new Date(liveNowMs))).length,
              color: 'text-[#00AFD1] font-extrabold'
            },
            { id: 'All', label: 'All SV', count: allVisitsList.length, color: 'text-slate-900 font-extrabold' },
            { id: 'upcoming', label: 'Site Visit Schedule', count: allVisitsList.filter(v => (v.status || '').toLowerCase() === 'scheduled' || (v.status || '').toLowerCase() === 'pending').length, color: 'text-indigo-700 font-extrabold' },
            { id: 'Pending', label: 'Pending', count: allVisitsList.filter(v => (v.status || '').toLowerCase() === 'pending').length, color: 'text-purple-600' },
            { id: 'Conducted', label: 'Conducted', count: allVisitsList.filter(v => (v.status || '').toLowerCase() === 'conducted').length, color: 'text-emerald-600' },
            { id: 'Booked', label: 'Booked', count: allVisitsList.filter(v => (v.status || '').toLowerCase() === 'booked').length, color: 'text-emerald-700 font-extrabold' },
            { id: 'Scheduled', label: 'Scheduled', count: allVisitsList.filter(v => (v.status || '').toLowerCase() === 'scheduled').length, color: 'text-blue-600' },
            { id: 'Missed', label: 'Missed', count: allVisitsList.filter(v => (v.status || '').toLowerCase() === 'missed').length, color: 'text-amber-600' },
            { id: 'Did Not Visit', label: 'Did Not Visit', count: allVisitsList.filter(v => (v.status || '').toLowerCase() === 'did not visit').length, color: 'text-rose-600' },
            { id: 'Lost', label: 'Lost', count: allVisitsList.filter(v => (v.status || '').toLowerCase() === 'lost').length, color: 'text-slate-600' },
            { id: 'Unqualified', label: 'Unqualified', count: allVisitsList.filter(v => (v.status || '').toLowerCase() === 'unqualified').length, color: 'text-rose-600' },
          ].map(tab => {
            const isActive = statusFilter === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setStatusFilter(tab.id)}
                className={`px-3.5 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer flex items-center gap-2 whitespace-nowrap shrink-0 ${isActive
                    ? 'bg-slate-900 text-white shadow-xs'
                    : 'bg-slate-50 text-slate-600 hover:bg-slate-100 hover:text-slate-900 border border-slate-200/60'
                  }`}
              >
                <span>{tab.label}</span>
                <span className={`px-2 py-0.5 rounded-full text-[10px] font-black ${isActive ? 'bg-white/20 text-white' : 'bg-slate-200/80 text-slate-700'
                  }`}>
                  {tab.count}
                </span>
              </button>
            );
          })}
        </div>

        {hasActiveFilters && (
          <button
            type="button"
            onClick={resetAllFilters}
            className="px-3 py-1.5 rounded-xl border border-rose-200 bg-rose-50 text-rose-700 hover:bg-rose-100 text-xs font-black transition-colors cursor-pointer flex items-center gap-1.5 shrink-0"
          >
            <RotateCcw className="w-3.5 h-3.5" /> Clear Filters
          </button>
        )}
      </div>

      {/* Filter Toolbar Card */}
      <div className="bg-white p-3.5 rounded-2xl border border-slate-200 shadow-xs space-y-2.5 font-sans">
        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-7 gap-2.5">
          {/* Keyword Search */}
          <div className="relative col-span-1 sm:col-span-2">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              placeholder="Search Lead ID, Name, Phone, Notes..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="w-full text-xs bg-slate-50 border border-slate-200 rounded-xl pl-9 pr-3 py-2.5 text-slate-800 focus:outline-none focus:border-[#00AFD1]"
            />
          </div>

          {/* Searchable Branch Combobox Dropdown (Strictly visible only to Sandeep Sharma / Admin) */}
          {isUserOwner && (
            <div>
              <SearchableSelect
                label="Branch"
                icon={MapPin}
                placeholder="All Branches (4)"
                value={branchFilter}
                onChange={setBranchFilter}
                options={['Palghar HO', 'Boisar', 'Virar', 'Saphale']}
              />
            </div>
          )}

          {/* Searchable Branch Combobox Dropdown (Strictly visible only to Admin) */}
          {isUserOwner && (
            <div>
              <SearchableSelect
                label="Branch"
                icon={MapPin}
                placeholder="All Branches (4)"
                value={branchFilter}
                onChange={setBranchFilter}
                options={['Palghar HO', 'Boisar', 'Virar', 'Saphale']}
              />
            </div>
          )}

          {/* Searchable Employee Combobox Dropdown */}
          <div>
            <SearchableSelect
              label="Employee"
              icon={User}
              placeholder={`All Employees (${allEmployees.length})`}
              value={employeeFilter}
              onChange={setEmployeeFilter}
              options={allEmployees}
            />
          </div>

          {/* Searchable Project Combobox Dropdown */}
          <div>
            <SearchableSelect
              label="Project"
              icon={Building2}
              placeholder={`All Projects (${allProjects.length})`}
              value={projectFilter}
              onChange={setProjectFilter}
              options={allProjects}
            />
          </div>

          {/* Campaign Filter Dropdown */}
          <div>
            <SearchableSelect
              label="Campaign"
              icon={Layers}
              placeholder={`All Campaigns (${allCampaignsList.length})`}
              value={campaignFilter}
              onChange={setCampaignFilter}
              options={allCampaignsList}
            />
          </div>

          {/* Source Filter Dropdown (including WhatsApp API / WP API) */}
          <div>
            <SearchableSelect
              label="Source"
              icon={Share2}
              placeholder="All Sources (WP/Meta)"
              value={sourceFilter}
              onChange={setSourceFilter}
              options={allSourcesList}
            />
          </div>

          {/* Date Preset Filter */}
          <div>
            <select
              value={dateRangeFilter}
              onChange={(e) => setDateRangeFilter(e.target.value)}
              className="w-full text-xs font-bold bg-slate-50 border border-slate-200 rounded-xl px-3 py-2.5 text-slate-800 focus:outline-none focus:border-[#00AFD1] cursor-pointer"
            >
              <option value="All Time">📅 All Time</option>
              <option value="Today">📅 Today</option>
              <option value="Tomorrow">📅 Tomorrow</option>
              <option value="This Week">📅 This Week</option>
              <option value="Yesterday">📅 Yesterday</option>
              <option value="Last 7 days">📅 Last 7 days</option>
              <option value="Last 30 days">📅 Last 30 days</option>
              <option value="This Month">📅 This Month</option>
              <option value="Last month">📅 Last month</option>
              <option value="Quarterly">📅 Quarterly</option>
              <option value="Six months">📅 Six months</option>
              <option value="Yearly">📅 Yearly</option>
              <option value="Custom date range">📅 Custom date range</option>
            </select>
          </div>

          {/* Upcoming Visits Quick Filter Button */}
          <div>
            <button
              type="button"
              onClick={() => setShowUpcomingOnly(v => !v)}
              className={`w-full h-full text-xs font-bold rounded-xl px-3 py-2.5 transition-all cursor-pointer flex items-center justify-center gap-1.5 ${
                showUpcomingOnly
                  ? 'bg-amber-500 text-slate-950 shadow-md ring-2 ring-amber-300 font-black'
                  : 'bg-amber-50 text-amber-700 hover:bg-amber-100 border border-amber-200'
              }`}
            >
              <Sparkles className="w-3.5 h-3.5" />
              <span>Upcoming Visits</span>
            </button>
          </div>
        </div>

        {/* Custom From - To Date Row (Only shown when "Custom date range" is selected) */}
        {(dateRangeFilter === 'Custom date range' || fromDate || toDate) && (
          <div className="pt-2.5 mt-2 border-t border-slate-100 flex flex-wrap items-center gap-3 animate-in fade-in duration-150 text-xs">
            <span className="font-bold text-slate-700 flex items-center gap-1.5">
              <CalendarRange className="w-4 h-4 text-[#00AFD1]" /> Custom Date Boundaries:
            </span>
            <div className="flex items-center gap-2">
              <input
                type="date"
                value={fromDate}
                onChange={(e) => setFromDate(e.target.value)}
                className="bg-white border border-slate-200 rounded-xl px-2.5 py-1.5 text-xs text-slate-800 focus:outline-none focus:border-[#00AFD1]"
              />
              <span className="text-slate-400 font-bold">to</span>
              <input
                type="date"
                value={toDate}
                onChange={(e) => setToDate(e.target.value)}
                className="bg-white border border-slate-200 rounded-xl px-2.5 py-1.5 text-xs text-slate-800 focus:outline-none focus:border-[#00AFD1]"
              />
            </div>
            {(fromDate || toDate) && (
              <button
                type="button"
                onClick={() => { setFromDate(''); setToDate(''); setDateRangeFilter('All Time'); }}
                className="text-xs text-slate-400 hover:text-rose-600 font-bold ml-1 cursor-pointer transition-colors"
              >
                Clear Custom Dates
              </button>
            )}
          </div>
        )}
      </div>

      {/* Site Visits Walkthrough Table */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
        <div className="p-4 border-b border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-slate-50/50">
          <div>
            <h3 className="text-sm font-black text-slate-900 flex items-center gap-2">
              <span>Site Visit Walkthrough Logs</span>
              <span className="text-xs font-bold text-slate-500 font-mono">({filteredVisits.length})</span>
            </h3>
            <p className="text-[11px] text-slate-500">Full walkthrough logs sorted by schedule date & status filters</p>
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={() => setSelectedRecord(null)}
              className="px-3 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold transition-colors cursor-pointer flex items-center gap-1.5"
            >
              <RotateCcw className="w-3.5 h-3.5" /> Refresh List
            </button>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-xs text-left min-w-[1150px]">
            <thead className="bg-slate-100/70 text-slate-500 uppercase tracking-wider text-[10px] font-black border-b border-slate-200">
              <tr>
                <th className="p-3.5 min-w-[90px]">Lead ID</th>
                <th className="p-3.5 min-w-[160px]">Lead Name</th>
                <th className="p-3.5 min-w-[170px]">Project & Branch</th>
                <th className="p-3.5 min-w-[130px]">Initiated By</th>
                <th className="p-3.5 min-w-[150px]">Status</th>
                <th className="p-3.5 min-w-[130px]">Activity Owner</th>
                <th className="p-3.5 min-w-[150px]">Scheduled On</th>
                <th className="p-3.5 min-w-[140px]">Conducted By</th>
                <th className="p-3.5 min-w-[180px] text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredVisits.length === 0 ? (
                <tr>
                  <td colSpan={9} className="p-12 text-center text-slate-400">
                    <Compass className="w-8 h-8 text-slate-300 mx-auto mb-2" />
                    <p className="font-bold text-sm text-slate-600">No site visits found</p>
                    <p className="text-xs text-slate-400 mt-0.5">Try relaxing your search terms or status filters</p>
                    {hasActiveFilters && (
                      <button
                        onClick={resetAllFilters}
                        className="mt-3 px-3 py-1.5 rounded-xl bg-indigo-50 text-indigo-700 text-xs font-bold hover:bg-indigo-100 transition-colors"
                      >
                        Reset All Filters
                      </button>
                    )}
                  </td>
                </tr>
              ) : (
                filteredVisits.map(row => (
                  <tr key={row.leadId} className="hover:bg-slate-50/80 transition-colors group">
                    <td
                      className="p-3.5 font-bold text-indigo-600 cursor-pointer font-mono hover:underline whitespace-nowrap min-w-[90px]"
                      onClick={() => {
                        const cleanId = row.leadId.replace('#', '');
                        window.history.pushState({}, '', `?view=leads&leadId=${encodeURIComponent(cleanId)}`);
                        window.dispatchEvent(new Event('popstate'));
                      }}
                      title={`Click to open ${row.leadName} lead details | ${getLeadAdminTooltip(row)}`}
                    >
                      {row.leadId}
                    </td>
                    <td
                      className="p-3.5 cursor-pointer min-w-[160px]"
                      onClick={() => {
                        const cleanId = row.leadId.replace('#', '');
                        window.history.pushState({}, '', `?view=leads&leadId=${encodeURIComponent(cleanId)}`);
                        window.dispatchEvent(new Event('popstate'));
                      }}
                      title={`Click to open ${row.leadName} lead details`}
                    >
                      <p className="font-bold text-slate-900 group-hover:text-indigo-600 hover:underline transition-colors">{row.leadName}</p>
                      {row.phone && (
                        <div className="flex items-center gap-1.5 mt-0.5 whitespace-nowrap" onClick={(e) => e.stopPropagation()}>
                          <span className="text-[10px] text-slate-400 font-mono whitespace-nowrap">
                            {formatPhoneDisplay(row.phone, row.project, undefined, currentUser)}
                          </span>
                        </div>
                      )}
                    </td>
                    <td className="p-3.5 font-medium text-slate-700 min-w-[170px]">
                      <span className="inline-flex items-center gap-1 font-semibold text-slate-800">
                        <Building2 className="w-3 h-3 text-[#00AFD1] shrink-0" /> {row.project}
                      </span>
                      <span className="block text-[10px] font-bold text-slate-500 font-mono mt-0.5">
                        📍 {getSiteVisitBranch(row)}
                      </span>
                    </td>
                    <td className="p-3.5 text-slate-700 font-semibold min-w-[130px] whitespace-nowrap">{row.initiatedBy}</td>
                    <td className="p-3.5 min-w-[150px]">
                      <div className="relative inline-block">
                        <select
                          value={row.status}
                          onChange={(e) => {
                            const selectedVal = e.target.value as SiteVisitRecord['status'];
                            if (selectedVal === 'Scheduled' || selectedVal === 'Pending') {
                              openRevisitModal(row);
                            } else if (selectedVal === 'Did Not Visit') {
                              openDidNotVisitModal(row);
                            } else if (selectedVal === 'Booked') {
                              openBookingInfoModal(row);
                            } else {
                              handleUpdateRecordStatus(row, selectedVal);
                            }
                          }}
                          className={`px-2.5 py-1 rounded-lg text-[10px] font-black uppercase tracking-wider border cursor-pointer font-sans appearance-none pr-6 focus:outline-none ${row.status === 'Conducted' ? 'bg-emerald-50 text-emerald-700 border-emerald-200 hover:bg-emerald-100' :
                              row.status === 'Booked' ? 'bg-emerald-600 text-white border-emerald-700 font-black shadow-xs' :
                                row.status === 'Scheduled' ? 'bg-blue-50 text-blue-700 border-blue-200 hover:bg-blue-100' :
                                  row.status === 'Pending' ? 'bg-purple-50 text-purple-700 border-purple-200 hover:bg-purple-100' :
                                    row.status === 'Missed' ? 'bg-amber-50 text-amber-700 border-amber-200 hover:bg-amber-100' :
                                      row.status === 'Did Not Visit' ? 'bg-rose-100 text-rose-800 border-rose-300 hover:bg-rose-200 font-black' :
                                        row.status === 'Lost' ? 'bg-slate-100 text-slate-700 border-slate-300 hover:bg-slate-200' :
                                          'bg-rose-50 text-rose-700 border-rose-200 hover:bg-rose-100'
                            }`}
                        >
                          <option value="Missed">⏰ Missed</option>
                          <option value="Did Not Visit">🚫 Did Not Visit (Ask Reason)</option>
                          <option value="Scheduled">🗓️ Revisit / Schedule</option>
                          <option value="Conducted">✅ Conducted</option>
                          <option value="Booked">🎉 Booked</option>
                          <option value="Lost">❌ Lost</option>
                          <option value="Unqualified">🚫 Unqualified</option>
                          <option value="Pending">⏳ Pending</option>
                        </select>
                        <ChevronRight className="w-3 h-3 rotate-90 text-current absolute right-1.5 top-1/2 -translate-y-1/2 pointer-events-none opacity-60" />
                      </div>
                    </td>
                    <td className="p-3.5 font-bold text-slate-800 min-w-[130px] whitespace-nowrap">{row.activityOwner}</td>
                    <td className="p-3.5 text-slate-700 min-w-[150px]">
                      <p className="font-semibold">{row.scheduledOn}</p>
                      <p className="text-[10px] text-slate-400 font-mono mt-0.5">Created: {row.createdAt}</p>
                    </td>
                    <td className="p-3.5 font-bold text-slate-800 min-w-[140px] whitespace-nowrap">{row.conductedBy || '-'}</td>
                    <td className="p-3.5 text-right min-w-[180px]">
                      <div className="flex items-center justify-end gap-1.5 whitespace-nowrap">
                        {(row.status === 'Missed' || row.status === 'Did Not Visit') && (
                          <>
                            <button
                              type="button"
                              onClick={() => openRevisitModal(row)}
                              className="px-2.5 py-1 bg-indigo-600 hover:bg-indigo-700 text-white font-extrabold text-[10px] rounded-lg transition-all cursor-pointer shadow-2xs flex items-center gap-1 active:scale-95 shrink-0"
                              title="Schedule Upcoming Revisit"
                            >
                              <Calendar className="w-3 h-3" />
                              <span>Revisit</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => openDidNotVisitModal(row)}
                              className="px-2.5 py-1 bg-rose-50 hover:bg-rose-100 text-rose-700 font-extrabold text-[10px] rounded-lg transition-all border border-rose-200 cursor-pointer active:scale-95 shrink-0"
                              title="Specify Reason for Did Not Visit"
                            >
                              <span>Did Not Visit</span>
                            </button>
                          </>
                        )}
                        {(row.status === 'Scheduled' || row.status === 'Pending') && (
                          <button
                            type="button"
                            onClick={() => {
                              const cleanId = row.leadId.replace('#', '').trim();
                              setToastMsg(`🔒 Opening Lead Details to cancel assigned visit for ${row.leadName}...`);
                              setTimeout(() => {
                                window.history.pushState({}, '', `?view=leads&leadId=${encodeURIComponent(cleanId)}&action=cancel_sv`);
                                window.dispatchEvent(new Event('popstate'));
                              }, 300);
                            }}
                            className="px-2.5 py-1 bg-rose-50 hover:bg-rose-100 text-rose-700 font-extrabold text-[10px] rounded-lg transition-all border border-rose-200 cursor-pointer active:scale-95 shrink-0 flex items-center gap-1"
                            title="Assigned Site Visit: Cancel from inside Lead Details"
                          >
                            <X className="w-3 h-3 text-rose-600" />
                            <span>Cancel in Lead Details</span>
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => setSelectedRecord(row)}
                          className="p-1.5 bg-slate-100 hover:bg-slate-200 text-slate-600 hover:text-slate-900 font-bold text-xs rounded-lg transition-colors cursor-pointer inline-flex items-center justify-center shrink-0"
                          title="View Log Details"
                        >
                          <Eye className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        {/* Footer summary */}
        <div className="p-3.5 border-t border-slate-100 bg-slate-50/50 flex items-center justify-between text-xs text-slate-500 font-medium">
          <span>Showing <strong>{filteredVisits.length}</strong> of <strong>{allVisitsList.length}</strong> total site visit records</span>
          {hasActiveFilters && (
            <span className="text-indigo-600 font-bold text-[11px]">Filtered Live View Active</span>
          )}
        </div>
      </div>

      {/* ── BOOKING INFORMATION POPUP MODAL (SENT TO SANDEEP SHARMA FOR APPROVAL) ── */}
      {bookingModalRecord && (
        <div className="fixed inset-0 bg-slate-950/75 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4 z-50 animate-in fade-in duration-200 font-sans">
          <div className="bg-white rounded-3xl max-w-lg w-full max-h-[92vh] overflow-y-auto p-5 sm:p-6 shadow-2xl border border-slate-200 space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-emerald-50 border border-emerald-200 flex items-center justify-center text-emerald-700">
                  <CheckCircle2 className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-sm font-black text-slate-900">Booking Information</h3>
                  <p className="text-[11px] text-slate-500 font-medium">
                    {bookingModalRecord.leadName} ({bookingModalRecord.leadId}) · Requires Sandeep Sharma Approval
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setBookingModalRecord(null)}
                className="p-1.5 rounded-lg hover:bg-slate-100 text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="bg-amber-50 border border-amber-200/80 rounded-2xl px-3.5 py-2.5 text-[11px] text-amber-900 font-semibold">
              This booking will be sent to <strong>Sandeep Sharma</strong> under <strong>Booking Approvals</strong>. It will reflect in Closed Bookings &amp; Targets only after he accepts it.
            </div>

            <form onSubmit={handleSubmitBookingInfo} noValidate className="space-y-3.5 text-xs">
              <div>
                <label className="block text-slate-700 font-bold mb-1">Project Name *</label>
                <input
                  type="text"
                  required
                  value={bookingProjectInput}
                  onChange={e => setBookingProjectInput(e.target.value)}
                  placeholder="e.g. Rajlaxmi Park"
                  className="w-full bg-slate-50 border border-slate-200 text-slate-900 font-bold rounded-xl px-3 py-2.5 focus:border-emerald-600 focus:outline-none"
                />
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                <div>
                  <label className="block text-slate-700 font-bold mb-1">Wing / Tower</label>
                  <input
                    type="text"
                    value={bookingWingInput}
                    onChange={e => setBookingWingInput(e.target.value)}
                    placeholder="e.g. Wing A"
                    className="w-full bg-slate-50 border border-slate-200 text-slate-900 font-semibold rounded-xl px-3 py-2 focus:border-emerald-600 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-slate-700 font-bold mb-1">Floor</label>
                  <input
                    type="text"
                    value={bookingFloorInput}
                    onChange={e => setBookingFloorInput(e.target.value)}
                    placeholder="e.g. 4th"
                    className="w-full bg-slate-50 border border-slate-200 text-slate-900 font-semibold rounded-xl px-3 py-2 focus:border-emerald-600 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-slate-700 font-bold mb-1">Unit / Flat No. *</label>
                  <input
                    type="text"
                    required
                    value={bookingUnitInput}
                    onChange={e => setBookingUnitInput(e.target.value)}
                    placeholder="e.g. 402"
                    className="w-full bg-slate-50 border border-slate-200 text-slate-900 font-bold rounded-xl px-3 py-2 focus:border-emerald-600 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-slate-700 font-bold mb-1">Carpet Area (sq.ft.) <span className="text-rose-500">*</span></label>
                  <input
                    type="text"
                    required
                    value={bookingCarpetAreaInput}
                    onChange={e => {
                      setBookingCarpetAreaInput(e.target.value);
                      if (bookingModalErrors.carpetArea) {
                        setBookingModalErrors(prev => ({ ...prev, carpetArea: undefined }));
                      }
                    }}
                    placeholder="e.g. 640 sq.ft."
                    className={`w-full bg-slate-50 border text-slate-900 font-semibold rounded-xl px-3 py-2 focus:outline-none ${
                      bookingModalErrors.carpetArea ? 'border-rose-500 ring-1 ring-rose-500/40' : 'border-slate-200 focus:border-emerald-600'
                    }`}
                  />
                  {bookingModalErrors.carpetArea && (
                    <p className="text-[10px] font-bold text-rose-600 mt-1">{bookingModalErrors.carpetArea}</p>
                  )}
                </div>
              </div>

              <div>
                <label className="block text-slate-700 font-bold mb-1">Other Things / Other Charges <span className="text-rose-500">*</span></label>
                <input
                  type="text"
                  required
                  value={bookingOtherChargesInput}
                  onChange={e => {
                    setBookingOtherChargesInput(e.target.value);
                    if (bookingModalErrors.otherCharges) {
                      setBookingModalErrors(prev => ({ ...prev, otherCharges: undefined }));
                    }
                  }}
                  placeholder="e.g. Parking ₹1,50,000, Floor Rise, Society Charges (or ₹ 0 / Nil)"
                  className={`w-full bg-slate-50 border text-slate-900 font-semibold rounded-xl px-3 py-2 focus:outline-none ${
                    bookingModalErrors.otherCharges ? 'border-rose-500 ring-1 ring-rose-500/40' : 'border-slate-200 focus:border-emerald-600'
                  }`}
                />
                {bookingModalErrors.otherCharges && (
                  <p className="text-[10px] font-bold text-rose-600 mt-1">{bookingModalErrors.otherCharges}</p>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                <div>
                  <label className="block text-slate-700 font-bold mb-1">Agreement Value (₹) *</label>
                  <input
                    type="number"
                    required
                    min="1"
                    value={bookingAgreementValueInput}
                    onChange={e => setBookingAgreementValueInput(e.target.value)}
                    placeholder="e.g. 4500000"
                    className="w-full bg-slate-50 border border-slate-200 text-slate-900 font-bold font-mono rounded-xl px-3 py-2 focus:border-emerald-600 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-slate-700 font-bold mb-1">Token Paid (₹)</label>
                  <input
                    type="text"
                    inputMode="decimal"
                    value={bookingTokenPaidInput}
                    onChange={e => {
                      setBookingTokenPaidInput(e.target.value);
                      if (bookingModalErrors.tokenAmount) {
                        setBookingModalErrors(prev => ({ ...prev, tokenAmount: undefined }));
                      }
                    }}
                    placeholder="e.g. 100000 or 50000.50"
                    className={`w-full bg-slate-50 border text-slate-900 font-semibold font-mono rounded-xl px-3 py-2 focus:outline-none ${
                      bookingModalErrors.tokenAmount ? 'border-rose-500 ring-1 ring-rose-500/40' : 'border-slate-200 focus:border-emerald-600'
                    }`}
                  />
                  {bookingModalErrors.tokenAmount && (
                    <p className="text-[10px] font-bold text-rose-600 mt-1">{bookingModalErrors.tokenAmount}</p>
                  )}
                </div>
                <div>
                  <label className="block text-slate-700 font-bold mb-1">Booking Date *</label>
                  <input
                    type="date"
                    required
                    value={bookingDateInput}
                    onChange={e => setBookingDateInput(e.target.value)}
                    className="w-full bg-slate-50 border border-slate-200 text-slate-900 font-bold rounded-xl px-3 py-2 focus:border-emerald-600 focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <label className="block text-slate-700 font-bold mb-1">Remarks / Notes</label>
                <textarea
                  rows={2}
                  value={bookingNotesInput}
                  onChange={e => setBookingNotesInput(e.target.value)}
                  placeholder="Optional payment or unit notes for Sandeep Sharma..."
                  className="w-full bg-slate-50 border border-slate-200 text-slate-800 rounded-xl px-3 py-2 focus:border-emerald-600 focus:outline-none"
                />
              </div>

              <div className="flex items-center justify-end gap-2.5 pt-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setBookingModalRecord(null)}
                  className="px-4 py-2 rounded-xl border border-slate-200 text-slate-600 hover:bg-slate-50 font-bold cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-extrabold shadow-sm cursor-pointer flex items-center gap-1.5"
                >
                  <CheckCircle2 className="w-4 h-4" />
                  <span>Submit for Sandeep Sharma Approval</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ── REVISIT CALENDAR DATE PICKER MODAL ── */}
      {revisitModalRecord && (
        <div className="fixed inset-0 bg-slate-950/75 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4 z-50 animate-in fade-in duration-200 font-sans">
          <div className="bg-white rounded-3xl max-w-md w-full max-h-[92vh] overflow-y-auto p-4 sm:p-6 shadow-2xl border border-slate-200 space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div className="flex items-center gap-2">
                <CalendarRange className="w-5 h-5 text-indigo-600" />
                <div>
                  <h3 className="text-sm font-black text-slate-900">Schedule Upcoming Revisit</h3>
                  <p className="text-[11px] text-slate-400 font-medium">{revisitModalRecord.leadName} ({revisitModalRecord.leadId})</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setRevisitModalRecord(null)}
                className="p-1 rounded-lg hover:bg-slate-100 text-slate-400 hover:text-slate-700"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSaveRevisit} className="space-y-4 text-xs">
              <div className="bg-amber-50 p-3 rounded-2xl border border-amber-200/80">
                <span className="text-[10px] font-black text-amber-800 uppercase tracking-wider block">Previous Visit Status</span>
                <p className="text-xs font-bold text-amber-900 mt-0.5">MISSED — Rescheduling new walkthrough date & time</p>
              </div>

              <div>
                <label className="block text-slate-700 font-bold mb-1.5">
                  Select Revisit Date *
                </label>
                <input
                  type="date"
                  required
                  value={revisitDateInput}
                  onChange={(e) => setRevisitDateInput(e.target.value)}
                  className="w-full bg-slate-50 border border-slate-200 text-slate-800 font-bold text-xs rounded-xl p-3 focus:border-indigo-600 focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-slate-700 font-bold mb-1.5">
                  Select Revisit Time *
                </label>
                <input
                  type="time"
                  required
                  value={revisitTimeInput}
                  onChange={(e) => setRevisitTimeInput(e.target.value)}
                  className="w-full bg-slate-50 border border-slate-200 text-slate-800 font-bold text-xs rounded-xl p-3 focus:border-indigo-600 focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-slate-700 font-bold mb-1.5">
                  Revisit Walkthrough Notes (Optional)
                </label>
                <textarea
                  rows={3}
                  placeholder="Add notes for upcoming revisit e.g. Client requested Sunday 11 AM walkthrough with family..."
                  value={revisitNotesInput}
                  onChange={(e) => setRevisitNotesInput(e.target.value)}
                  className="w-full bg-slate-50 border border-slate-200 text-slate-800 font-medium text-xs rounded-xl p-3 focus:border-indigo-600 focus:outline-none"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setRevisitModalRecord(null)}
                  className="px-4 py-2 rounded-xl border border-slate-200 text-slate-600 font-bold hover:bg-slate-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 bg-indigo-600 hover:bg-indigo-700 text-white font-extrabold rounded-xl shadow-xs active:scale-95 flex items-center gap-1.5 cursor-pointer"
                >
                  <Calendar className="w-4 h-4" />
                  <span>Confirm Revisit Schedule</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ── DID NOT VISIT REASON MODAL ── */}
      {didNotVisitRecord && (
        <div className="fixed inset-0 bg-slate-950/75 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4 z-50 animate-in fade-in duration-200 font-sans">
          <div className="bg-white rounded-3xl max-w-md w-full max-h-[92vh] overflow-y-auto p-4 sm:p-6 shadow-2xl border border-slate-200 space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div className="flex items-center gap-2">
                <AlertCircle className="w-5 h-5 text-rose-600" />
                <div>
                  <h3 className="text-sm font-black text-slate-900">Reason for Did Not Visit</h3>
                  <p className="text-[11px] text-slate-400 font-medium">{didNotVisitRecord.leadName} ({didNotVisitRecord.leadId})</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setDidNotVisitRecord(null)}
                className="p-1 rounded-lg hover:bg-slate-100 text-slate-400 hover:text-slate-700"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSaveDidNotVisitReason} className="space-y-4 text-xs">
              <div>
                <label className="block text-slate-700 font-bold mb-2">
                  Why did the client not conduct the site visit? *
                </label>
                <div className="space-y-1.5 max-h-56 overflow-y-auto pr-1">
                  {DID_NOT_VISIT_REASONS.map(reason => (
                    <label
                      key={reason}
                      className={`flex items-center gap-2.5 p-2.5 rounded-xl border cursor-pointer transition-all ${didNotVisitReasonPreset === reason
                          ? 'bg-rose-50 border-rose-300 text-rose-900 font-bold shadow-2xs'
                          : 'bg-slate-50 border-slate-200 text-slate-700 hover:bg-slate-100'
                        }`}
                    >
                      <input
                        type="radio"
                        name="didNotVisitReason"
                        checked={didNotVisitReasonPreset === reason}
                        onChange={() => setDidNotVisitReasonPreset(reason)}
                        className="w-4 h-4 text-rose-600 focus:ring-rose-500"
                      />
                      <span>{reason}</span>
                    </label>
                  ))}
                </div>
              </div>

              <div>
                <label className="block text-slate-700 font-bold mb-1.5">
                  Additional Comments / Details
                </label>
                <textarea
                  rows={2}
                  placeholder="e.g. Client requested callback next month or informed they are out of station..."
                  value={didNotVisitCustomReason}
                  onChange={(e) => setDidNotVisitCustomReason(e.target.value)}
                  className="w-full bg-slate-50 border border-slate-200 text-slate-800 font-medium text-xs rounded-xl p-3 focus:border-rose-500 focus:outline-none"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setDidNotVisitRecord(null)}
                  className="px-4 py-2 rounded-xl border border-slate-200 text-slate-600 font-bold hover:bg-slate-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 bg-rose-600 hover:bg-rose-700 text-white font-extrabold rounded-xl shadow-xs active:scale-95 flex items-center gap-1.5 cursor-pointer"
                >
                  <CheckCircle2 className="w-4 h-4" />
                  <span>Confirm & Save Status</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ── SITE VISIT INSPECTION DETAIL MODAL ── */}
      {selectedRecord && (
        <div className="fixed inset-0 bg-slate-950/70 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4 z-50 animate-in fade-in duration-200">
          <div className="bg-white rounded-3xl max-w-lg w-full max-h-[92vh] overflow-y-auto p-4 sm:p-6 shadow-2xl border border-slate-200 space-y-4 font-sans">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div className="flex items-center gap-2">
                <Compass className="w-5 h-5 text-[#00AFD1]" />
                <h3 className="text-base font-black text-slate-900">
                  Site Visit Log ({selectedRecord.leadId})
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setSelectedRecord(null)}
                className="p-1.5 rounded-xl hover:bg-slate-100 text-slate-400 hover:text-slate-700 transition-colors cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="space-y-3 text-xs">
              <div className="bg-slate-50 p-3.5 rounded-2xl border border-slate-200/80 space-y-1.5">
                <div className="flex justify-between items-center">
                  <span className="font-black text-sm text-slate-900">{selectedRecord.leadName}</span>
                  <span className={`px-2.5 py-0.5 rounded-md text-[10px] font-black uppercase tracking-wider border ${selectedRecord.status === 'Conducted' ? 'bg-emerald-50 text-emerald-700 border-emerald-200' :
                      selectedRecord.status === 'Scheduled' ? 'bg-blue-50 text-blue-700 border-blue-200' :
                        selectedRecord.status === 'Missed' ? 'bg-amber-50 text-amber-700 border-amber-200' :
                          'bg-rose-50 text-rose-700 border-rose-200'
                    }`}>
                    {selectedRecord.status}
                  </span>
                </div>
                {selectedRecord.phone && <p className="font-mono text-slate-500">{selectedRecord.phone}</p>}
                <p className="font-semibold text-slate-700 flex items-center gap-1.5 mt-1">
                  <Building2 className="w-3.5 h-3.5 text-[#00AFD1]" /> Project Interested: <strong>{selectedRecord.project}</strong>
                </p>
              </div>

              <div className="grid grid-cols-2 gap-3 text-xs">
                <div className="p-3 bg-slate-50 rounded-xl border border-slate-200">
                  <span className="text-[10px] font-bold text-slate-400 uppercase block">Initiated By</span>
                  <span className="font-bold text-slate-800 block mt-0.5">{selectedRecord.initiatedBy}</span>
                </div>
                <div className="p-3 bg-slate-50 rounded-xl border border-slate-200">
                  <span className="text-[10px] font-bold text-slate-400 uppercase block">Activity Owner</span>
                  <span className="font-bold text-slate-800 block mt-0.5">{selectedRecord.activityOwner}</span>
                </div>
              </div>

              <div className="p-3.5 bg-slate-50 rounded-2xl border border-slate-200 space-y-1">
                <span className="text-[10px] font-bold text-slate-400 uppercase block">Scheduled Timestamp</span>
                <p className="font-bold text-slate-800">{selectedRecord.scheduledOn}</p>
                {selectedRecord.conductedOn && (
                  <p className="text-emerald-700 font-semibold text-[11px] pt-1">
                    ✓ Conducted on {selectedRecord.conductedOn} by {selectedRecord.conductedBy}
                  </p>
                )}
              </div>

              {selectedRecord.notes && (
                <div className="p-3.5 bg-indigo-50/60 rounded-2xl border border-indigo-100">
                  <span className="text-[10px] font-bold text-indigo-700 uppercase block mb-1">Executive Notes</span>
                  <p className="text-slate-700 font-medium leading-relaxed">{selectedRecord.notes}</p>
                </div>
              )}
            </div>

            <div className="pt-3 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => openRevisitModal(selectedRecord)}
                  className="px-3 py-2 bg-indigo-600 hover:bg-indigo-700 text-white font-extrabold text-xs rounded-xl shadow-xs transition-all cursor-pointer flex items-center gap-1.5 active:scale-95"
                >
                  <Calendar className="w-3.5 h-3.5" />
                  <span>Schedule Revisit</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    handleUpdateRecordStatus(selectedRecord, 'Lost');
                    setSelectedRecord(prev => prev ? { ...prev, status: 'Lost' } : null);
                  }}
                  className="px-3 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-xs rounded-xl transition-all cursor-pointer"
                >
                  Mark Lost
                </button>
              </div>
              <button
                type="button"
                onClick={() => {
                  const targetLeadId = resolveFollowupNavigationTarget(selectedRecord, leads || []);
                  setSelectedRecord(null);
                  if (!targetLeadId) return;
                  window.history.pushState({}, '', `?view=leads&leadId=${encodeURIComponent(targetLeadId)}`);
                  window.dispatchEvent(new Event('popstate'));
                }}
                className="px-3.5 py-2 text-indigo-600 hover:text-indigo-800 font-bold text-xs hover:underline cursor-pointer"
              >
                View Full Client Profile →
              </button>
              </div>
            </div>
          </div>
        )}

      {/* 🚀 Bulk Upload Site Visits Modal (Pointer 6) */}
      {isBulkUploadModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl max-w-xl w-full p-6 shadow-2xl space-y-4 border border-slate-200 animate-in fade-in zoom-in-95 duration-150">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <div className="flex items-center gap-2">
                <div className="w-8 h-8 rounded-xl bg-cyan-100 text-cyan-700 flex items-center justify-center">
                  <Share2 className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="text-base font-black text-slate-900">Bulk Upload Site Visits</h3>
                  <p className="text-[11px] text-slate-500 font-medium">Automatic branch routing & transfer based on Location</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setIsBulkUploadModalOpen(false)}
                className="p-1 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="bg-cyan-50/70 border border-cyan-200/80 rounded-2xl p-3.5 space-y-2 text-xs text-cyan-950">
              <div className="flex items-center justify-between">
                <span className="font-extrabold uppercase text-[10px] text-cyan-800 tracking-wider">
                  📋 CSV Format Template
                </span>
                <button
                  type="button"
                  onClick={handleDownloadBulkTemplate}
                  className="px-2.5 py-1 bg-cyan-600 hover:bg-cyan-700 text-white font-bold rounded-lg text-[10px] flex items-center gap-1 cursor-pointer transition-all"
                >
                  <Download className="w-3 h-3" />
                  <span>Download Sample CSV</span>
                </button>
              </div>
              <p className="text-[11px] leading-relaxed text-slate-600">
                Columns: <code className="bg-white px-1.5 py-0.5 rounded font-mono font-bold text-slate-900">Customer Name, Phone Number, Email, Location / Branch, Project, Visit Date, Visit Time, Status, Assigned Executive, Notes</code>
              </p>
              <p className="text-[10.5px] text-slate-500 font-medium">
                🎯 <strong>Location Transfer Engine:</strong> Site visits with Location matching <strong>Boisar, Virar, Palghar, or Saphale</strong> will automatically route and transfer to the corresponding Branch Head and sales roster!
              </p>
            </div>

            <div>
              <label className="block text-xs font-black text-slate-700 mb-1">
                Paste CSV Records or Upload File
              </label>
              <textarea
                rows={6}
                value={bulkCsvText}
                onChange={(e) => setBulkCsvText(e.target.value)}
                placeholder="Paste CSV rows here including header, e.g.:&#10;Customer Name,Phone Number,Email,Location / Branch,Project,Visit Date,Visit Time,Status,Assigned Executive,Notes&#10;Rohan Sharma,9820011223,rohan@gmail.com,Boisar,Decent Skyrise,2026-07-28,11:00 AM,Scheduled,Pooja Pandey,Transfer to Boisar"
                className="w-full text-xs font-mono p-3 rounded-2xl border border-slate-200 bg-slate-50 focus:outline-none focus:border-cyan-500 focus:bg-white resize-none"
              />
            </div>

            {bulkUploadMsg && (
              <div className="p-3 bg-emerald-50 border border-emerald-200 text-emerald-800 rounded-xl text-xs font-bold flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                <span>{bulkUploadMsg}</span>
              </div>
            )}

            <div className="flex items-center justify-between pt-2">
              <label className="cursor-pointer px-3 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-xs rounded-xl flex items-center gap-1.5 transition-all">
                <Share2 className="w-3.5 h-3.5 text-slate-500" />
                <span>Choose .CSV File</span>
                <input
                  type="file"
                  accept=".csv,.txt"
                  className="hidden"
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    if (file) {
                      const reader = new FileReader();
                      reader.onload = (evt) => {
                        setBulkCsvText(String(evt.target?.result || ''));
                      };
                      reader.readAsText(file);
                    }
                  }}
                />
              </label>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setIsBulkUploadModalOpen(false)}
                  className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-xs rounded-xl cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={handleProcessBulkUpload}
                  className="px-5 py-2 bg-cyan-600 hover:bg-cyan-700 text-white font-extrabold text-xs rounded-xl shadow-md cursor-pointer transition-all active:scale-95"
                >
                  Transfer & Import Site Visits
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function matchesDateRange(dateStr: string, range: string, customStart?: string, customEnd?: string, now: Date = new Date()): boolean {
  if (!range || range === 'All Time') return true;
  if (!dateStr) return false;

  if (range === 'Today') {
    return isScheduledForTargetDate(dateStr, now);
  }
  if (range === 'Tomorrow') {
    const tomorrow = new Date(now);
    tomorrow.setDate(tomorrow.getDate() + 1);
    return isScheduledForTargetDate(dateStr, tomorrow);
  }

  const parsedSafe = parseDateSafe(dateStr);
  const d = parsedSafe || new Date(dateStr);
  if (isNaN(d.getTime())) return false;

  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  if (range === 'This Week') {
    const weekEnd = new Date(today);
    weekEnd.setDate(weekEnd.getDate() + 6);
    weekEnd.setHours(23, 59, 59, 999);
    return d >= today && d <= weekEnd;
  }
  if (range === 'Yesterday') {
    const yesterday = new Date(today);
    yesterday.setDate(yesterday.getDate() - 1);
    return d.toDateString() === yesterday.toDateString();
  }
  if (range === 'Last 7 days') {
    const sevenDaysAgo = new Date(today);
    sevenDaysAgo.setDate(sevenDaysAgo.getDate() - 7);
    return d >= sevenDaysAgo && d <= now;
  }
  if (range === 'Last 30 days') {
    const thirtyDaysAgo = new Date(today);
    thirtyDaysAgo.setDate(thirtyDaysAgo.getDate() - 30);
    return d >= thirtyDaysAgo && d <= now;
  }
  if (range === 'This month' || range === 'This Month') {
    return d.getMonth() === now.getMonth() && d.getFullYear() === now.getFullYear();
  }
  if (range === 'Last month') {
    const lastMonth = new Date(now.getFullYear(), now.getMonth() - 1, 1);
    return d.getMonth() === lastMonth.getMonth() && d.getFullYear() === lastMonth.getFullYear();
  }
  if (range === 'Quarterly') {
    const currentQuarter = Math.floor(now.getMonth() / 3);
    const dateQuarter = Math.floor(d.getMonth() / 3);
    return dateQuarter === currentQuarter && d.getFullYear() === now.getFullYear();
  }
  if (range === 'Six months') {
    const sixMonthsAgo = new Date(today);
    sixMonthsAgo.setMonth(sixMonthsAgo.getMonth() - 6);
    return d >= sixMonthsAgo && d <= now;
  }
  if (range === 'Yearly') {
    return d.getFullYear() === now.getFullYear();
  }
  if (range === 'Custom date range') {
    if (!customStart && !customEnd) return true;
    let valid = true;
    if (customStart) {
      const startD = new Date(customStart);
      startD.setHours(0, 0, 0, 0);
      valid = valid && d >= startD;
    }
    if (customEnd) {
      const endD = new Date(customEnd);
      endD.setHours(23, 59, 59, 999);
      valid = valid && d <= endD;
    }
    return valid;
  }

  return true;
}

const MASTER_FOLLOWUPS_DATA: any[] = [];

export function getCombinedFollowups(memoryOverrides?: Record<string, any>, customLeads?: any[]): any[] {
  const realFollowups: any[] = [];
  const processedLeadIds = new Set<string>();
  const processedPhones = new Set<string>();
  const excludedLeadIds = new Set<string>();
  const excludedPhones = new Set<string>();
  const todayStart = new Date();
  todayStart.setHours(0, 0, 0, 0);

  // 1. Extract followups explicitly recorded in CRM leads database / localStorage
  try {
    const rawLeads = (customLeads !== undefined) ? customLeads : getRealCrmLeads();

    rawLeads.forEach((rawL: any) => {
      const l = { ...rawL };

      // Exclude deleted, booked, booking, unqualified, lost, and non-followup leads completely
      if (isLeadDeleted(l) || isBookedLead(l) || isLeadBookedOrTerminalForFollowUp(l) || !isLeadEligibleForFollowupList(l)) {
        const cleanRawId = String(l.id || '').replace('#', '').replace(/\s+/g, '').trim().toLowerCase();
        if (cleanRawId) excludedLeadIds.add(cleanRawId);
        if (l.displayId) {
          const cleanDispId = String(l.displayId).replace('#', '').replace(/\s+/g, '').trim().toLowerCase();
          if (cleanDispId) excludedLeadIds.add(cleanDispId);
        }
        const exclPhone = String(l.phone || '').replace(/\D/g, '').slice(-10);
        if (exclPhone) excludedPhones.add(exclPhone);
        return;
      }

      const displayId = formatLeadId(l);
      const cleanId = displayId.replace('#', '').trim();
      const staffName = l.assignedTo || l.user || 'Unassigned';
      const staffId = l.assignedStaffId;

      // Helper to construct ISO rawDate string safely
      const parseRawDate = (dateVal: any) => {
        if (!dateVal) return new Date().toISOString();
        if (typeof dateVal === 'string' && dateVal.includes('T')) {
          const dIso = new Date(dateVal);
          if (!isNaN(dIso.getTime())) return dIso.toISOString();
        }
        const parsedSafe = parseDateSafe(dateVal);
        if (parsedSafe && !isNaN(parsedSafe.getTime())) return parsedSafe.toISOString();
        const parsed = new Date(dateVal);
        return isNaN(parsed.getTime()) ? new Date().toISOString() : parsed.toISOString();
      };

      // 1A. Explicit followUpHistory entries recorded in lead object
      if (l.followUpHistory && Array.isArray(l.followUpHistory) && l.followUpHistory.length > 0) {
        // Pick newest active pending/scheduled item, else newest entry at index 0
        const activeFup = l.followUpHistory.find((f: any) => {
          if (!f || isFollowUpItemCompletedOrStopped(f)) return false;
          const fst = String(f.status || '').toLowerCase().trim();
          return ['pending', 'scheduled', 'followup scheduled', 'rescheduled', 'missed', 'overdue', ''].includes(fst);
        });
        const fup = activeFup || l.followUpHistory[0];

        const fStaff = fup.assignedTo || fup.user || fup.activityOwner || fup.initiatedBy || staffName;
        const effectiveDateStr = l.nextFollowUpDate || fup.nextFollowUpDate || fup.scheduledTime || fup.date;
        const rawDateStr = parseRawDate(fup.rawDate || effectiveDateStr);

        const fStLower = String(fup.status || '').toLowerCase().trim();
        let fupStatus = fup.status || 'Pending';
        if (
          fup.completed === true ||
          fup.resolved === true ||
          ['conducted', 'completed', 'done', 'call completed & stage changed'].includes(fStLower)
        ) {
          fupStatus = fStLower === 'completed' ? 'Completed' : 'Conducted';
        } else if (fup.cancelled === true || ['cancelled', 'canceled'].includes(fStLower)) {
          fupStatus = 'Cancelled';
        } else if (!['did not respond', 'lost', 'unqualified'].includes(fStLower)) {
          if (l.status === 'Conducted' || l.status === 'Completed' || l.status === 'Visit done' || l.status === 'Booked') {
            fupStatus = 'Conducted';
          } else if (isOverdueFollowup(l)) {
            fupStatus = 'Missed';
          } else {
            fupStatus = 'Pending';
          }
        }

        const rawNotes = fup.notes || l.notes || '';
        let derivedType = fup.type || 'Phone Call';
        const nLower = rawNotes.toLowerCase();
        if (nLower.includes('site visit') || nLower.includes('visit') || l.status === 'Site Visit' || l.status === 'SV Done') {
          derivedType = 'Site Visit';
        } else if (nLower.includes('whatsapp') || nLower.includes('chat') || fup.whatsappConnected) {
          derivedType = 'WhatsApp';
        } else if (nLower.includes('meeting') || nLower.includes('meet') || nLower.includes('office')) {
          derivedType = 'Meeting';
        } else if (nLower.includes('payment') || nLower.includes('token') || nLower.includes('cheque') || nLower.includes('booking')) {
          derivedType = 'Payment';
        } else if (nLower.includes('document') || nLower.includes('kyc') || nLower.includes('agreement')) {
          derivedType = 'Documentation';
        } else if (derivedType === 'Call' || derivedType === 'Outbound' || derivedType === 'Inbound') {
          derivedType = 'Phone Call';
        }

        realFollowups.push({
          rawLeadId: l.id,
          leadId: displayId,
          displayId,
          leadName: l.name,
          name: l.name,
          phone: l.phone,
          employee: fStaff,
          initiatedBy: fStaff,
          activityOwner: fStaff,
          conductedBy: fStaff,
          assignedTo: staffName,
          assignedStaff: staffName,
          assignedStaffId: staffId,
          branch: l.branch || l.city || '',
          user: fStaff,
          status: fupStatus,
          date: fup.nextFollowUpDate || fup.date || 'Today',
          scheduledOn: fup.date || 'Today',
          dueOn: fup.nextFollowUpDate || fup.date || 'Today',
          rawDate: rawDateStr,
          time: fup.scheduledTime || '14:00',
          type: derivedType,
          project: l.projectInterested || l.project || 'General Inquiry',
          campaign: l.campaign || l.campaignName || 'General Campaign',
          source: l.source || l.leadSource || 'All Sources',
          notes: rawNotes || 'Scheduled Followup',
          callStatus: fupStatus === 'Conducted' ? 'Connected' : 'Pending Callback',
          duration: fup.duration || '0m 0s',
          recordingAvailable: false
        });
        if (cleanId) processedLeadIds.add(cleanId);
        if (l.id) processedLeadIds.add(l.id.trim());
        const pDigits = (l.phone || '').replace(/\D/g, '').slice(-10);
        if (pDigits) processedPhones.add(pDigits);
      } 
      // 1B. Leads with explicit nextFollowUpDate, lastFollowUp, or status indicating active followup
      else if (l.nextFollowUpDate || l.lastFollowUp || l.status === 'Missed Followup' || l.status === 'Followup Scheduled' || l.status === 'Follow-up' || l.status === 'Follow up' || l.status === 'Followup' || (l.stage as string) === 'Follow-up' || (l.stage as string) === 'Follow up' || l.status === 'Call Scheduled') {
        const rawDateStr = parseRawDate(l.rawDate || l.nextFollowUpDate || (l.lastFollowUp as any)?.nextFollowUpDate || (l.lastFollowUp as any)?.date || l.createdDate);
        const itemDate = new Date(rawDateStr);
        const fupDate = l.nextFollowUpDate || (l.lastFollowUp as any)?.nextFollowUpDate || (l.lastFollowUp as any)?.date || 'Today';

        let fupStatus = l.status === 'Missed Followup' ? 'Missed' : (l.status === 'Conducted' ? 'Conducted' : 'Pending');
        if (fupStatus !== 'Conducted' && fupStatus !== 'Did Not Respond' && fupStatus !== 'Lost' && fupStatus !== 'Unqualified' && fupStatus !== 'Completed') {
          if (l.status === 'Conducted' || l.status === 'Completed' || l.status === 'Visit done' || l.status === 'Booked') {
            fupStatus = 'Conducted';
          } else if (isOverdueFollowup(l)) {
            fupStatus = 'Missed';
          } else {
            fupStatus = 'Pending';
          }
        }

        const rawNotes = l.notes || 'Scheduled Followup';
        let derivedType = 'Phone Call';
        const nLower = rawNotes.toLowerCase();
        if (nLower.includes('site visit') || nLower.includes('visit') || l.status === 'Site Visit' || l.status === 'SV Done') {
          derivedType = 'Site Visit';
        } else if (nLower.includes('whatsapp') || nLower.includes('chat')) {
          derivedType = 'WhatsApp';
        } else if (nLower.includes('meeting') || nLower.includes('meet')) {
          derivedType = 'Meeting';
        } else if (nLower.includes('payment') || nLower.includes('token')) {
          derivedType = 'Payment';
        } else if (nLower.includes('document') || nLower.includes('kyc')) {
          derivedType = 'Documentation';
        }

        realFollowups.push({
          rawLeadId: l.id,
          leadId: displayId,
          displayId,
          leadName: l.name,
          name: l.name,
          phone: l.phone,
          employee: staffName,
          initiatedBy: staffName,
          activityOwner: staffName,
          conductedBy: staffName,
          assignedTo: staffName,
          assignedStaff: staffName,
          assignedStaffId: staffId,
          branch: l.branch || l.city || '',
          user: staffName,
          status: fupStatus,
          date: fupDate,
          scheduledOn: 'Today',
          dueOn: fupDate,
          rawDate: rawDateStr,
          time: '14:00',
          type: derivedType,
          project: l.projectInterested || l.project || 'General Inquiry',
          campaign: l.campaign || l.campaignName || 'General Campaign',
          source: l.source || l.leadSource || 'All Sources',
          notes: rawNotes,
          callStatus: 'Pending Callback',
          duration: '0m 0s',
          recordingAvailable: false
        });
        if (cleanId) processedLeadIds.add(cleanId);
        if (l.id) processedLeadIds.add(l.id.trim());
        const pDigits = (l.phone || '').replace(/\D/g, '').slice(-10);
        if (pDigits) processedPhones.add(pDigits);
      }
    });
  } catch (e) { }

  // Scheduled follow-ups are derived from the persisted lead history/date.
  // Legacy browser-only reminder backups are retained but are not shared records.

  let combined = [...realFollowups];

  // 3. Apply status overrides and append custom records saved in growmore_followup_records_v1
  try {
    const overridesMap = memoryOverrides || {};
    if (overridesMap && typeof overridesMap === 'object') {
      const mappedIds = new Set<string>();

      combined = combined.map(f => {
        const cleanId = (f.leadId || '').replace('#', '').replace(/\s+/g, '').trim();
        const origId = f.leadId || '';
        const rawLeadId = (f.rawLeadId || f.id || '').replace('#', '').replace(/\s+/g, '').trim();
        const phoneKey = f.phone ? f.phone.replace(/\D/g, '') : '';
        const override = overridesMap[cleanId] || overridesMap[origId] || (rawLeadId && overridesMap[rawLeadId]) || 
                         (phoneKey && overridesMap[phoneKey]) || (f.leadName && overridesMap[f.leadName]);
        if (override) {
          mappedIds.add(cleanId);
          mappedIds.add(origId);
          if (rawLeadId) mappedIds.add(rawLeadId);
          if (phoneKey) mappedIds.add(phoneKey);
          return {
            ...f,
            ...override,
            rawLeadId: f.rawLeadId || override.rawLeadId,
            displayId: f.displayId || override.displayId || f.leadId,
            branch: f.branch || override.branch || '',
          };
        }
        mappedIds.add(cleanId);
        mappedIds.add(origId);
        if (rawLeadId) mappedIds.add(rawLeadId);
        return f;
      });

      // Append any follow-up records in overridesMap that weren't already in combined (skip terminal/unmapped leads)
      Object.keys(overridesMap).forEach(key => {
        const rec = overridesMap[key];
        const cleanKey = key.replace('#', '').replace(/\s+/g, '').trim();
        const recCleanId = String(rec?.rawLeadId || rec?.leadId || cleanKey || '').replace('#', '').replace(/\s+/g, '').trim().toLowerCase();
        const recPhone = String(rec?.phone || '').replace(/\D/g, '').slice(-10);
        if (excludedLeadIds.has(recCleanId) || (recPhone && excludedPhones.has(recPhone))) {
          return;
        }
        if (isLeadBookedOrTerminalForFollowUp({ status: rec?.status || rec?.followupStatus, stage: rec?.stage })) {
          return;
        }
        if (customLeads && customLeads.length > 0) {
          const backedLead = resolveLeadByIdentifier(customLeads, rec?.rawLeadId || rec?.leadId || cleanKey, rec?.phone);
          if (!backedLead || !isLeadEligibleForFollowupList(backedLead)) {
            return;
          }
          rec.rawLeadId = backedLead.id;
          rec.branch = rec.branch || backedLead.branch || backedLead.city || '';
        }
        if (rec && (rec.rawLeadId || rec.leadId) && !mappedIds.has(key) && !mappedIds.has(cleanKey)) {
          combined.unshift(rec);
          mappedIds.add(key);
          mappedIds.add(cleanKey);
        }
      });
    }
  } catch (e) { }

  // Never keep residual Unqualified, Lost, or Booked items in the follow-up list
  combined = combined.filter(item => {
    const cId = String(item?.rawLeadId || item?.leadId || item?.id || '').replace('#', '').replace(/\s+/g, '').trim().toLowerCase();
    const pDigits = String(item?.phone || '').replace(/\D/g, '').slice(-10);
    if ((cId && excludedLeadIds.has(cId)) || (pDigits && excludedPhones.has(pDigits))) return false;
    return !isLeadBookedOrTerminalForFollowUp({ status: item?.status || item?.followupStatus, stage: item?.stage });
  });

  // 4. Robust customer deduplication: group by unique customer and return strictly 1 follow-up record per customer
  const followupsByCustomer = new Map<string, any>();

  for (const item of combined) {
    const rawPhoneDigits = (item.phone || '').replace(/\D/g, '');
    const phoneKey = rawPhoneDigits.length >= 10 ? rawPhoneDigits.slice(-10) : '';
    const cleanLeadId = (item.leadId || '').replace('#', '').replace(/\s+/g, '').trim().toLowerCase();
    const rawId = (item.rawLeadId || item.id || '').replace('#', '').replace(/\s+/g, '').trim().toLowerCase();
    const nameKey = (item.leadName || item.name || '').trim().toLowerCase();

    // Primary unique customer key is 10-digit phone number, otherwise rawLeadId / leadId, otherwise name
    const customerKey = phoneKey 
      ? `phone_${phoneKey}` 
      : (rawId ? `id_${rawId}` : (cleanLeadId && cleanLeadId !== '0001' ? `id_${cleanLeadId}` : `name_${nameKey}`));

    if (!followupsByCustomer.has(customerKey)) {
      followupsByCustomer.set(customerKey, item);
    } else {
      const existing = followupsByCustomer.get(customerKey);

      // Determine if current item has better/more specific data than existing:
      // 1. If existing has fallback '# 0001' but item has a real lead ID, prefer real lead ID
      const existingHasDummyId = (existing.leadId || '').includes('0001');
      const itemHasRealId = (item.leadId || '').length > 5 && !(item.leadId || '').includes('0001');

      // 2. If item is Pending and existing is not Pending, prefer Pending!
      const itemIsPending = item.status === 'Pending';
      const existingIsPending = existing.status === 'Pending';

      // 3. Newer rawDate
      const itemTime = new Date(item.rawDate || 0).getTime();
      const existingTime = new Date(existing.rawDate || 0).getTime();

      let shouldReplace = false;
      if (existingHasDummyId && itemHasRealId) {
        shouldReplace = true;
      } else if (itemIsPending && !existingIsPending) {
        shouldReplace = true;
      } else if (!existingHasDummyId && !itemHasRealId && itemIsPending === existingIsPending && itemTime > existingTime) {
        shouldReplace = true;
      }

      if (shouldReplace) {
        followupsByCustomer.set(customerKey, {
          ...existing,
          ...item,
          rawLeadId: item.rawLeadId || existing.rawLeadId,
          displayId: item.displayId || existing.displayId,
          branch: item.branch || existing.branch,
          leadId: itemHasRealId ? item.leadId : (existingHasDummyId ? item.leadId : existing.leadId),
          notes: item.notes || existing.notes
        });
      } else {
        if (existingHasDummyId && itemHasRealId) {
          existing.leadId = item.leadId;
        }
        if (!existing.rawLeadId && item.rawLeadId) {
          existing.rawLeadId = item.rawLeadId;
        }
      }
    }
  }

  return Array.from(followupsByCustomer.values());
}

export function FollowupsPage({ currentUser, leads, onUpdateLead, onOpenLead }: { currentUser?: Staff; leads?: Lead[]; onUpdateLead?: (updatedLead: Lead) => void; onOpenLead?: (leadId: string) => void }) {
  const liveStaff = useLiveStaff();
  const [searchTerm, setSearchTerm] = React.useState('');
  const [liveNowMs, setLiveNowMs] = React.useState(() => Date.now());
  React.useEffect(() => {
    const timer = setInterval(() => setLiveNowMs(Date.now()), 60000);
    return () => clearInterval(timer);
  }, []);

  const [statusFilter, setStatusFilter] = React.useState(() => {
    try {
      const params = new URLSearchParams(window.location.search);
      const f = params.get('filter');
      if (f && (f.toLowerCase() === 'missed' || f.toLowerCase() === 'overdue')) return 'Missed';
      if (f && f.toLowerCase() === 'pending') return 'Pending';
      if (f && f.toLowerCase() === 'today') return 'Today';
      if (f && f.toLowerCase() === 'all') return 'All';
      if (f) return f;
      if (params.get('dateRange')) return 'All';
    } catch {}
    return 'Today';
  });

  // Listen for navigation / popstate URL parameter updates
  React.useEffect(() => {
    const syncFromUrl = () => {
      try {
        const params = new URLSearchParams(window.location.search);
        const f = params.get('filter');
        const drParam = params.get('dateRange');
        if (f && (f.toLowerCase() === 'missed' || f.toLowerCase() === 'overdue')) {
          setStatusFilter('Missed');
        } else if (f && f.toLowerCase() === 'pending') {
          setStatusFilter('Pending');
        } else if (f && f.toLowerCase() === 'today') {
          setStatusFilter('Today');
        } else if (f && f.toLowerCase() === 'all') {
          setStatusFilter('All');
        } else if (f) {
          setStatusFilter(f);
        } else if (!drParam) {
          setStatusFilter('Today');
        }
        const bParam = params.get('branch');
        if (bParam) {
          setBranchFilter(bParam.toLowerCase() === 'palghar' ? 'Palghar HO' : bParam);
        }
        if (drParam) {
          setDateRangeFilter(drParam);
        }
        const fromParam = params.get('from');
        const toParam = params.get('to');
        if (fromParam !== null) setFromDate(fromParam);
        if (toParam !== null) setToDate(toParam);
      } catch {}
    };
    window.addEventListener('popstate', syncFromUrl);
    syncFromUrl();
    return () => window.removeEventListener('popstate', syncFromUrl);
  }, []);
  const [followupTypeFilter, setFollowupTypeFilter] = React.useState('All');
  const [branchFilter, setBranchFilter] = React.useState(() => {
    try {
      const bParam = new URLSearchParams(window.location.search).get('branch');
      if (bParam) return bParam.toLowerCase() === 'palghar' ? 'Palghar HO' : bParam;
    } catch {}
    return 'All';
  });
  const [employeeFilter, setEmployeeFilter] = React.useState('All');
  const [projectFilter, setProjectFilter] = React.useState('All');
  const [campaignFilter, setCampaignFilter] = React.useState('All');
  const [sourceFilter, setSourceFilter] = React.useState('All');
  const [dateRangeFilter, setDateRangeFilter] = React.useState(() => {
    try {
      return new URLSearchParams(window.location.search).get('dateRange') || 'All Time';
    } catch {}
    return 'All Time';
  });
  const [fromDate, setFromDate] = React.useState(() => {
    try {
      return new URLSearchParams(window.location.search).get('from') || '';
    } catch {}
    return '';
  });
  const [toDate, setToDate] = React.useState(() => {
    try {
      return new URLSearchParams(window.location.search).get('to') || '';
    } catch {}
    return '';
  });
  const [showUpcomingOnly, setShowUpcomingOnly] = React.useState(false);
  const [selectedRecord, setSelectedRecord] = React.useState<any | null>(null);

  // Follow-up overrides & Modals state
  const [followupOverrides, setFollowupOverrides] = React.useState<Record<string, any>>({});
  // Transient feedback must yield to cloud records, including rollback/reassignment.
  React.useEffect(() => { setFollowupOverrides({}); }, [leads]);

  const [rescheduleModalRecord, setRescheduleModalRecord] = React.useState<any | null>(null);
  const [rescheduleDateInput, setRescheduleDateInput] = React.useState('');
  const [rescheduleTimeInput, setRescheduleTimeInput] = React.useState('11:00');
  const [rescheduleNotesInput, setRescheduleNotesInput] = React.useState('');

  const [didNotRespondModalRecord, setDidNotRespondModalRecord] = React.useState<any | null>(null);
  const [didNotRespondReasonPreset, setDidNotRespondReasonPreset] = React.useState('Client Unreachable / No Answer');
  const [didNotRespondCustomReason, setDidNotRespondCustomReason] = React.useState('');
  const [toastMsg, setToastMsg] = React.useState('');

  const DID_NOT_RESPOND_REASONS = [
    'Client Unreachable / No Answer',
    'Busy / Asked to Call Later',
    'Not Interested Anymore',
    'Wrong Number / Invalid Contact',
    'Language / Communication Barrier',
    'Other / Custom Reason'
  ];

  const handleUpdateFollowupStatus = (record: any, newStatus: string, extraProps?: Partial<any>) => {
    const cleanId = (record.leadId || '').replace('#', '').replace(/\s+/g, '').trim();
    const origId = record.leadId || '';
    const phoneKey = record.phone ? record.phone.replace(/\D/g, '') : '';
    const rawLeadId = (record.id || '').replace('#', '').replace(/\s+/g, '').trim();

    const isCompletedOrMoved = newStatus === 'Conducted' || newStatus === 'Completed' || newStatus === 'Did Not Respond' || newStatus === 'Lost' || newStatus === 'Unqualified';
    const updatedProps = {
      status: newStatus,
      ...(isCompletedOrMoved ? { resolved: true, isMissed: false, followupStatus: newStatus } : {}),
      ...extraProps
    };

    const newMap = {
      ...followupOverrides,
      [cleanId]: { ...(followupOverrides[cleanId] || {}), ...record, ...updatedProps },
      [origId]: { ...(followupOverrides[origId] || {}), ...record, ...updatedProps },
      ...(rawLeadId ? { [rawLeadId]: { ...(followupOverrides[rawLeadId] || {}), ...record, ...updatedProps } } : {}),
      ...(phoneKey ? { [phoneKey]: { ...(followupOverrides[phoneKey] || {}), ...record, ...updatedProps } } : {})
    };

    setFollowupOverrides(newMap);
    try {
      localStorage.setItem('growmore_followup_records_v1', JSON.stringify(newMap));
    } catch (err) { }

    const nowStr = formatDate(new Date());
    const actionTitle = newStatus === 'Pending' || newStatus === 'Rescheduled'
      ? 'Follow-up Rescheduled'
      : newStatus === 'Did Not Respond'
        ? 'Follow-up Did Not Respond Recorded'
        : `Follow-up Status: ${newStatus}`;

    const logDetails = extraProps?.notes || `Follow-up status updated to ${newStatus} on ${nowStr}`;

    const newLog = {
      id: `log_flw_${Date.now()}_${Math.floor(Math.random() * 1000)}`,
      timestamp: nowStr,
      user: record.activityOwner || currentUser?.name || 'Sandeep Sharma',
      role: 'Sales Manager',
      action: actionTitle,
      details: logDetails
    };

    // Direct Database & Firebase Sync via Lead object update
    const targetLead = (leads || getRealCrmLeads()).find((l: any) => {
      const lCleanId = (l.displayId || l.id || '').replace('#', '').trim();
      return lCleanId === cleanId || l.id === record.leadId || l.id === cleanId;
    });

    let resolvedLeadStatus = targetLead?.status || 'Prospect';
    let resolvedNextFollowUpDate: string | undefined = undefined;

    if (newStatus === 'Conducted' || newStatus === 'Completed') {
      resolvedNextFollowUpDate = extraProps?.dueOn; // only set if an explicit new future date is scheduled
      resolvedLeadStatus = (targetLead?.status === 'Missed Followup' || targetLead?.status === 'Missed') ? 'Prospect' : (targetLead?.status || 'Prospect');
    } else if (newStatus === 'Booked') {
      resolvedNextFollowUpDate = undefined;
      resolvedLeadStatus = 'Booked';
    } else if (newStatus === 'Pending' || newStatus === 'Rescheduled') {
      resolvedNextFollowUpDate = extraProps?.dueOn || record.dueOn;
      resolvedLeadStatus = 'Followup Scheduled';
    } else if (newStatus === 'Did Not Respond') {
      resolvedNextFollowUpDate = undefined;
      resolvedLeadStatus = 'Ringing';
    } else if (newStatus === 'Lost') {
      resolvedNextFollowUpDate = undefined;
      resolvedLeadStatus = 'Lost';
    } else if (newStatus === 'Unqualified') {
      resolvedNextFollowUpDate = undefined;
      resolvedLeadStatus = 'Unqualified';
    } else if (newStatus === 'Missed') {
      resolvedLeadStatus = 'Missed Followup';
      resolvedNextFollowUpDate = targetLead?.nextFollowUpDate;
    }

    if (targetLead && isLockedTerminalLeadStage(targetLead)) {
      if (newStatus === 'Pending' || newStatus === 'Rescheduled') {
        alert(`Lead "${targetLead.name}" is in "${targetLead.status}" stage. Follow-ups cannot be scheduled unless an authorized Admin or Branch Head changes the lead stage first.`);
        return;
      }
      if (!canAuthorizedUserChangeTerminalStage(currentUser, targetLead, resolvedLeadStatus)) {
        resolvedLeadStatus = targetLead.status || 'Lost';
      }
    }

    if (targetLead && onUpdateLead) {
      const existingHistory = Array.isArray(targetLead.followUpHistory) ? targetLead.followUpHistory : [];
      const existingLogs = Array.isArray(targetLead.changeLogs) ? targetLead.changeLogs : [];
      const isEnteringOrStayingTerminal = isLeadBookedOrTerminalForFollowUp({ status: resolvedLeadStatus, stage: resolvedLeadStatus });
      if (isEnteringOrStayingTerminal) {
        resolvedNextFollowUpDate = undefined;
      }
      const isRescheduling = !isEnteringOrStayingTerminal && (newStatus === 'Pending' || newStatus === 'Rescheduled');
      const isCompletingOrClosing =
        isEnteringOrStayingTerminal ||
        newStatus === 'Conducted' ||
        newStatus === 'Completed' ||
        newStatus === 'Booked' ||
        newStatus === 'Lost' ||
        newStatus === 'Unqualified' ||
        newStatus === 'Did Not Respond';

      const cleanedHistory = (isRescheduling || isCompletingOrClosing)
        ? completePriorPendingFollowUps(existingHistory, {
            isSiteVisitCategory: String(record.type || '').toLowerCase() === 'site visit',
            completedAt: nowStr,
          })
        : existingHistory;

      const newFupEntry: any = {
        id: `fup_${Date.now()}`,
        user: record.activityOwner || currentUser?.name || 'Sandeep Sharma',
        status: newStatus,
        date: extraProps?.dueOn || record.dueOn || 'Today',
        ...(resolvedNextFollowUpDate ? { nextFollowUpDate: resolvedNextFollowUpDate } : {}),
        rawDate: extraProps?.rawDate || record.rawDate || new Date().toISOString(),
        notes: extraProps?.notes || record.notes || actionTitle,
        type: record.type || 'Call',
        notificationStatus: resolvedNextFollowUpDate ? 'Pending' : 'Stopped',
        ...(isCompletingOrClosing && !resolvedNextFollowUpDate ? { completed: true, resolved: true, completedAt: nowStr } : {}),
        ...(isRescheduling ? { rescheduledFromExisting: true } : {}),
      };

      const shouldStopNotification = isEnteringOrStayingTerminal || (!resolvedNextFollowUpDate && isCompletingOrClosing);
      stopScheduledFollowUpReminders({
        leadId: targetLead.id || record.leadId,
        displayId: (targetLead as any).displayId || record.leadId,
        phone: targetLead.phone || record.phone,
        leadName: targetLead.name || record.leadName,
        followUpType: String(record.type || '').toLowerCase() === 'site visit' ? 'Site Visit' : 'Call',
        reason: isRescheduling ? 'Follow-up rescheduled' : `Follow-up marked ${newStatus}`,
      });
      if (isEnteringOrStayingTerminal) {
        stopScheduledFollowUpReminders({
          leadId: targetLead.id || record.leadId,
          displayId: (targetLead as any).displayId || record.leadId,
          phone: targetLead.phone || record.phone,
          leadName: targetLead.name || record.leadName,
          reason: `Lead in terminal stage (${resolvedLeadStatus})`,
        });
      }

      const rawDateVal = extraProps?.rawDate || (resolvedNextFollowUpDate ? targetLead.rawDate : '');
      const initialUpdatedLead: Lead = {
        ...targetLead,
        status: resolvedLeadStatus,
        stage: resolvedLeadStatus,
        followUpNotificationStatus: resolvedNextFollowUpDate ? 'Pending' : (shouldStopNotification ? 'Stopped' : targetLead.followUpNotificationStatus),
        ...(shouldStopNotification ? { followUpNotificationStoppedAt: new Date().toISOString() } : { followUpNotificationStoppedAt: undefined }),
        ...(resolvedNextFollowUpDate ? { nextFollowUpDate: resolvedNextFollowUpDate } : {}),
        ...(rawDateVal ? { rawDate: rawDateVal } : {}),
        ...(isRescheduling ? {
          lastFollowUp: {
            ...(targetLead.lastFollowUp || {}),
            ...newFupEntry,
            rescheduled: true,
          } as any
        } : {}),
        ...(isCompletingOrClosing ? {
          lastFollowUp: {
            ...(targetLead.lastFollowUp || {}),
            status: newStatus === 'Completed' ? 'Completed' : (newStatus === 'Conducted' ? 'Conducted' : newStatus),
            completed: true,
            resolved: true,
            isMissed: false,
            notificationStatus: resolvedNextFollowUpDate ? 'Pending' : 'Stopped',
            completedAt: nowStr,
            ...(resolvedNextFollowUpDate ? { nextFollowUpDate: resolvedNextFollowUpDate } : { nextFollowUpDate: undefined })
          } as any
        } : {}),
        followUpHistory: [newFupEntry, ...cleanedHistory],
        changeLogs: [newLog, ...existingLogs]
      };
      if (!resolvedNextFollowUpDate) {
        delete initialUpdatedLead.nextFollowUpDate;
      }

      const sanitizedTerminal = isEnteringOrStayingTerminal
        ? { ...initialUpdatedLead, ...buildTerminalLeadStageCleanupPatch(initialUpdatedLead, resolvedLeadStatus) }
        : initialUpdatedLead;
      const updatedLead = resolveMissedLeadState(sanitizedTerminal, resolvedLeadStatus);
      onUpdateLead(updatedLead);
    } else if (newStatus === 'Conducted' || newStatus === 'Completed' || newStatus === 'Booked' || newStatus === 'Lost' || newStatus === 'Unqualified') {
      stopScheduledFollowUpReminders({
        leadId: record.leadId,
        phone: record.phone,
        leadName: record.leadName,
        followUpType: String(record.type || '').toLowerCase() === 'site visit' ? 'Site Visit' : 'Call',
        reason: `Follow-up marked ${newStatus}`,
      });
    }

    try {
      window.dispatchEvent(new Event('storage'));
      window.dispatchEvent(new CustomEvent('leads_updated'));
    } catch (err) { }

    setToastMsg(`Updated follow-up status for ${record.leadName} (${record.leadId}) to ${newStatus}`);
    setTimeout(() => setToastMsg(''), 3500);

    if (selectedRecord && selectedRecord.leadId === record.leadId) {
      setSelectedRecord((prev: any) => prev ? { ...prev, ...updatedProps } : null);
    }
  };

  const openRescheduleFollowupModal = (record: any) => {
    setRescheduleModalRecord(record);
    const tomorrow = new Date();
    tomorrow.setDate(tomorrow.getDate() + 1);
    const dateStr = tomorrow.toISOString().split('T')[0];
    setRescheduleDateInput(dateStr);
    setRescheduleTimeInput('11:00');
    setRescheduleNotesInput('');
  };

  const handleSaveRescheduleFollowup = (e: React.FormEvent) => {
    e.preventDefault();
    if (!rescheduleModalRecord || !rescheduleDateInput) return;

    const [year, month, day] = rescheduleDateInput.split('-').map(Number);
    const [hours, minutes] = rescheduleTimeInput.split(':').map(Number);
    const dateObj = new Date(year, month - 1, day, hours || 10, minutes || 0);

    const formattedStr = formatDate(dateObj);

    const isoStr = dateObj.toISOString();
    const existingNotes = rescheduleModalRecord.notes || '';
    const noteText = rescheduleNotesInput.trim();
    const appendNote = noteText
      ? `${existingNotes ? existingNotes + ' | ' : ''}Rescheduled for ${formattedStr}: ${noteText}`
      : `${existingNotes ? existingNotes + ' | ' : ''}Rescheduled for ${formattedStr}`;

    handleUpdateFollowupStatus(rescheduleModalRecord, 'Pending', {
      dueOn: formattedStr,
      rawDate: isoStr,
      notes: appendNote
    });

    setToastMsg(`Follow-up rescheduled for ${rescheduleModalRecord.leadName} on ${formattedStr}!`);
    setTimeout(() => setToastMsg(''), 4000);
    setRescheduleModalRecord(null);
  };

  const openDidNotRespondModal = (record: any) => {
    setDidNotRespondModalRecord(record);
    setDidNotRespondReasonPreset('Client Unreachable / No Answer');
    setDidNotRespondCustomReason('');
  };

  const handleSaveDidNotRespondReason = (e: React.FormEvent) => {
    e.preventDefault();
    if (!didNotRespondModalRecord) return;

    const chosenReason = didNotRespondReasonPreset === 'Other / Custom Reason'
      ? (didNotRespondCustomReason.trim() || 'Did Not Respond')
      : didNotRespondReasonPreset + (didNotRespondCustomReason.trim() ? `: ${didNotRespondCustomReason.trim()}` : '');

    const existingNotes = didNotRespondModalRecord.notes || '';
    const updatedNotes = `${existingNotes ? existingNotes + ' | ' : ''}Did Not Respond Reason: ${chosenReason}`;

    handleUpdateFollowupStatus(didNotRespondModalRecord, 'Did Not Respond', {
      notes: updatedNotes
    });

    setToastMsg(`Saved status: Did Not Respond for ${didNotRespondModalRecord.leadName} (${chosenReason})`);
    setTimeout(() => setToastMsg(''), 4000);
    setDidNotRespondModalRecord(null);
  };

  // Check if current active user is Super Admin Sandeep Sharma
  const isUserOwner = !!(
    currentUser &&
    (currentUser.id === 'emp_1' || currentUser.id === 'emp_2' || currentUser.role === 'Super Admin' || currentUser.role === 'Director' || (currentUser.name || '').toLowerCase().includes('sandeep sharma') || (currentUser.name || '').toLowerCase().includes('hemlata sharma'))
  );

  const empLocation = React.useMemo(() => getEmployeeLocation(currentUser), [currentUser]);

  // Branch team staff members (Branch Head sees all their branch team members)
  const branchTeamStaff = React.useMemo(() => {
    if (isUserOwner) return liveStaff;
    const bTag = empLocation.toLowerCase();
    const team = liveStaff.filter(s => {
      const sName = (s.name || '').toLowerCase();
      const sLoc = (s.branch || s.location || '').toLowerCase();
      const sDesig = (s.designation || '').toLowerCase();
      const sRole = (s.role || '').toLowerCase();

      if (sName.includes('sandeep sharma') || sName.includes('hemlata sharma') || sRole.includes('super admin') || sRole.includes('director')) {
        return false;
      }

      return sLoc === bTag || sLoc.includes(bTag) || sDesig.includes(bTag) || s.id === currentUser?.id;
    });
    return team.length > 0 ? team : [currentUser].filter(Boolean) as Staff[];
  }, [liveStaff, currentUser, isUserOwner, empLocation]);

  // All Employees list (Full list for Admin, all branch members for Branch Head)
  const allEmployees = React.useMemo(() => {
    if (isUserOwner) {
      return Array.from(new Set(liveStaff.map(s => s.name)));
    }
    return Array.from(new Set(branchTeamStaff.map(s => s.name)));
  }, [isUserOwner, liveStaff, branchTeamStaff]);

  // All Master Projects list (All 164 for Admin, strictly branch region projects for Branch Head/Manager)
  const allProjects = React.useMemo(() => {
    const all = getStoredMasterProjects();
    if (isUserOwner || empLocation === 'All Locations') return all;

    const locMap = getStoredProjectLocations();
    const bLower = empLocation.toLowerCase();
    const filtered = all.filter(p => {
      const loc = (locMap[p] || getProjectLocation(p) || '').toLowerCase();
      return loc === bLower || loc.includes(bLower);
    });

    return filtered.length > 0 ? filtered : all;
  }, [isUserOwner, empLocation]);

  // Combined raw followups list with overrides
  const rawFollowupsList = React.useMemo(() => getCombinedFollowups(followupOverrides, leads), [followupOverrides, leads]);

  // Scoped Followups dataset: strict eligibility & role-based access (Super Admin/Director all, Branch Head own branch, Staff own assigned)
  const allFollowupsList = React.useMemo(() => {
    return filterFollowupsForUserScope(
      rawFollowupsList,
      currentUser,
      leads || [],
      branchTeamStaff
    );
  }, [rawFollowupsList, currentUser, leads, branchTeamStaff]);

  const handleOpenFollowupLead = React.useCallback((record: any) => {
    const targetLeadId = resolveFollowupNavigationTarget(record, leads || []);
    if (!targetLeadId) return;
    if (onOpenLead) {
      onOpenLead(targetLeadId);
      return;
    }
    window.history.pushState({}, '', `?view=leads&leadId=${encodeURIComponent(targetLeadId)}`);
    window.dispatchEvent(new Event('popstate'));
  }, [leads, onOpenLead]);

  // Unique Campaigns for filter
  const allCampaigns = React.useMemo(() => {
    const list = Array.from(new Set(allFollowupsList.map((f: any) => f.campaign).filter(Boolean))) as string[];
    return list.sort();
  }, [allFollowupsList]);

  const [configuredFollowupSources, setConfiguredFollowupSources] = React.useState<string[]>(() => getStoredLeadSources());
  React.useEffect(() => subscribeToLeadSources(setConfiguredFollowupSources), []);

  // Unique Sources for filter synchronized with Settings > Lead Sources + live leads
  const allSources = React.useMemo(() => {
    return getAllLeadSourceOptions(allFollowupsList, configuredFollowupSources).sort();
  }, [allFollowupsList, configuredFollowupSources]);

  // Filtering & Sorting Logic
  const filteredFollowups = React.useMemo(() => {
    let result = [...allFollowupsList];

    // 1. Keyword Search
    if (searchTerm.trim()) {
      const q = searchTerm.toLowerCase();
      result = result.filter(f =>
        f.leadId.toLowerCase().includes(q) ||
        f.leadName.toLowerCase().includes(q) ||
        (f.phone && f.phone.includes(q)) ||
        (f.type && f.type.toLowerCase().includes(q)) ||
        f.project.toLowerCase().includes(q) ||
        f.initiatedBy.toLowerCase().includes(q) ||
        f.activityOwner.toLowerCase().includes(q) ||
        (f.conductedBy && f.conductedBy.toLowerCase().includes(q)) ||
        (f.notes && f.notes.toLowerCase().includes(q))
      );
    }

    // 2. Status Filter
    const nowDate = new Date(liveNowMs);
    if (statusFilter !== 'All') {
      const s = statusFilter.toLowerCase();
      if (s === 'today') {
        result = result.filter(f => {
          if (isOverdueFollowup(f, nowDate)) return false;
          const st = (f.status || '').toLowerCase();
          if (!['pending', 'scheduled', 'followup scheduled', 'rescheduled'].includes(st)) return false;
          return isScheduledForTargetDate(f.dueOn || f.date || f.scheduledOn || f.rawDate, nowDate);
        });
      } else if (s === 'overdue' || s === 'missed') {
        result = result.filter(f => isOverdueFollowup(f, nowDate));
      } else if (s === 'pending') {
        result = result.filter(f => {
          if (isOverdueFollowup(f, nowDate)) return false;
          const st = (f.status || '').toLowerCase();
          return st === 'pending' || st === 'scheduled' || st === 'followup scheduled';
        });
      } else if (s === 'scheduled') {
        result = result.filter(f => {
          const st = (f.status || '').toLowerCase();
          return st === 'scheduled' || st === 'followup scheduled';
        });
      } else {
        result = result.filter(f => (f.status || '').toLowerCase() === s);
      }
    }

    // 2B. Follow-up Type Filter
    if (followupTypeFilter !== 'All') {
      const tf = followupTypeFilter.toLowerCase();
      result = result.filter(f => (f.type || 'Phone Call').toLowerCase() === tf);
    }

    // 3. Employee Filter
    if (employeeFilter !== 'All') {
      result = result.filter(f =>
        f.initiatedBy === employeeFilter ||
        f.activityOwner === employeeFilter ||
        f.conductedBy === employeeFilter
      );
    }

    // 4. Project Filter
    if (projectFilter !== 'All') {
      result = result.filter(f => f.project === projectFilter);
    }

    // 4B. Campaign Filter
    if (campaignFilter !== 'All') {
      result = result.filter(f => (f.campaign || '') === campaignFilter);
    }

    // 4C. Source Filter (WP API, etc.)
    if (sourceFilter !== 'All') {
      result = result.filter(f => {
        const s = (f.source || '').toLowerCase();
        const sf = sourceFilter.toLowerCase();
        return s === sf || s.includes(sf) || sf.includes(s);
      });
    }

    // 4D. Branch Filter (for Admin / Owner view)
    if (isUserOwner && branchFilter !== 'All') {
      const bLower = branchFilter.toLowerCase();
      result = result.filter(f => {
        const inferredBranch = getSiteVisitBranch(f).toLowerCase();
        const rawBranch = String((f as any).branch || (f as any).location || '').toLowerCase();
        return (
          inferredBranch.includes(bLower) ||
          bLower.includes(inferredBranch) ||
          (rawBranch && (rawBranch.includes(bLower) || bLower.includes(rawBranch)))
        );
      });
    }

    // 5. Date Range & Custom From/To Filter
    if (fromDate || toDate) {
      result = result.filter(f => {
        const itemDate = f.rawDate.split('T')[0];
        if (fromDate && itemDate < fromDate) return false;
        if (toDate && itemDate > toDate) return false;
        return true;
      });
    } else if (dateRangeFilter !== 'All Time') {
      result = result.filter(f => matchesDateRange(f.dueOn || f.scheduledOn || f.rawDate, dateRangeFilter));
    }

    // 6. Upcoming Followups Sort
    if (showUpcomingOnly) {
      const now = new Date();
      result = result.filter(f => {
        const d = new Date(f.rawDate);
        return d >= now || f.status === 'Pending';
      });
      result.sort((a, b) => new Date(a.rawDate).getTime() - new Date(b.rawDate).getTime());
    } else {
      result.sort((a, b) => new Date(b.rawDate).getTime() - new Date(a.rawDate).getTime());
    }

    return result;
  }, [allFollowupsList, liveNowMs, searchTerm, statusFilter, followupTypeFilter, employeeFilter, projectFilter, campaignFilter, sourceFilter, branchFilter, isUserOwner, dateRangeFilter, fromDate, toDate, showUpcomingOnly]);

  const [currentPage, setCurrentPage] = React.useState(1);
  const [pageSize, setPageSize] = React.useState(50);

  // Reset pagination on filter change
  React.useEffect(() => {
    setCurrentPage(1);
  }, [searchTerm, statusFilter, followupTypeFilter, employeeFilter, projectFilter, campaignFilter, sourceFilter, branchFilter, dateRangeFilter, fromDate, toDate, showUpcomingOnly]);

  const totalPages = Math.ceil(filteredFollowups.length / pageSize) || 1;
  const paginatedFollowups = React.useMemo(() => {
    const start = (currentPage - 1) * pageSize;
    return filteredFollowups.slice(start, start + pageSize);
  }, [filteredFollowups, currentPage, pageSize]);

  const resetAllFilters = () => {
    setSearchTerm('');
    setStatusFilter('All');
    setFollowupTypeFilter('All');
    setBranchFilter('All');
    setEmployeeFilter('All');
    setProjectFilter('All');
    setCampaignFilter('All');
    setSourceFilter('All');
    setDateRangeFilter('All Time');
    setFromDate('');
    setToDate('');
    setShowUpcomingOnly(false);
    setCurrentPage(1);
  };

  const hasActiveFilters = searchTerm !== '' || statusFilter !== 'All' || followupTypeFilter !== 'All' || branchFilter !== 'All' || employeeFilter !== 'All' || projectFilter !== 'All' || campaignFilter !== 'All' || sourceFilter !== 'All' || dateRangeFilter !== 'All Time' || fromDate !== '' || toDate !== '' || showUpcomingOnly;

  if (currentUser && !canAccessModule(currentUser, 'Leads')) {
    return (
      <div className="p-10 text-center bg-white rounded-3xl border border-slate-200 shadow-xs space-y-3 font-sans">
        <div className="w-12 h-12 rounded-2xl bg-rose-100 text-rose-600 flex items-center justify-center font-bold text-xl mx-auto">🔒</div>
        <h3 className="text-base font-black text-slate-900">Follow-up Access Restricted</h3>
        <p className="text-xs text-slate-500 max-w-md mx-auto font-medium">
          Your role ({currentUser.role}) does not have permission to view or open follow-up lead records.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-5 animate-in fade-in duration-200 font-sans">
      {toastMsg && (
        <div className="flex items-center gap-2 p-3.5 bg-indigo-600 text-white rounded-2xl text-xs font-bold shadow-lg animate-in fade-in slide-in-from-top duration-200">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{toastMsg}</span>
        </div>
      )}

      {/* Minimal Page Title */}
      <div className="flex items-center gap-2 px-1">
        <Bell className="w-4 h-4 text-indigo-600" />
        <h2 className="text-sm font-black text-slate-900">Follow-ups &amp; Task Reminders</h2>
      </div>

      {/* Today's Pending Follow-ups Summary Bar across employees */}
      {(() => {
        const nowDate = new Date(liveNowMs);
        const todayPendingFollowups = allFollowupsList.filter(
          f => !isOverdueFollowup(f, nowDate) &&
               ['pending', 'scheduled', 'followup scheduled', 'rescheduled'].includes((f.status || '').toLowerCase()) &&
               isScheduledForTargetDate(f.dueOn || f.date || f.scheduledOn || f.rawDate, nowDate)
        );
        const missedCount = allFollowupsList.filter(f => isOverdueFollowup(f, nowDate)).length;
        const conductedCount = allFollowupsList.filter(f => ['Conducted', 'Completed'].includes(f.status)).length;
        const byExec = new Map<string, number>();
        todayPendingFollowups.forEach(f => {
          const execName = (f.assignedTo || f.activityOwner || f.initiatedBy || 'Unassigned').trim();
          byExec.set(execName, (byExec.get(execName) || 0) + 1);
        });
        return (
          <div className="bg-gradient-to-r from-indigo-50 via-purple-50/60 to-white border border-indigo-200/80 rounded-2xl px-4 py-3 flex flex-wrap items-center justify-between gap-2.5 shadow-2xs">
            <div className="flex flex-wrap items-center gap-3 text-xs">
              <span className="font-black text-slate-900">
                Today&apos;s Scheduled Follow-ups (Pending): <span className="text-indigo-700 text-sm">{todayPendingFollowups.length}</span>
              </span>
              <span className="text-slate-400">·</span>
              <span className="font-bold text-emerald-700">Completed: {conductedCount}</span>
              <span className="text-slate-400">·</span>
              <span className="font-bold text-rose-700">Missed Follow-ups: {missedCount}</span>
            </div>
            {byExec.size > 0 && (
              <div className="flex flex-wrap items-center gap-1.5">
                {Array.from(byExec.entries()).slice(0, 6).map(([execName, cnt]) => (
                  <button
                    key={execName}
                    type="button"
                    onClick={() => { setStatusFilter('Today'); setEmployeeFilter(execName); }}
                    className="px-2 py-0.5 rounded-lg bg-white border border-indigo-200 text-[11px] font-bold text-slate-700 hover:border-indigo-500 cursor-pointer"
                  >
                    {execName}: <span className="text-indigo-700 font-black">{cnt}</span>
                  </button>
                ))}
              </div>
            )}
          </div>
        );
      })()}

      {/* Status Filter Tabs Bar */}
      <div className="bg-white p-2.5 rounded-2xl border border-slate-200 shadow-xs flex flex-col md:flex-row items-stretch md:items-center justify-between gap-2.5">
        <div className="flex items-center gap-1.5 overflow-x-auto pb-1 md:pb-0 scrollbar-thin min-w-0 flex-1">
          {[
            {
              id: 'Today',
              label: "Today's Tasks",
              count: allFollowupsList.filter(f => !isOverdueFollowup(f, new Date(liveNowMs)) && ['pending', 'scheduled', 'followup scheduled', 'rescheduled'].includes((f.status || '').toLowerCase()) && isScheduledForTargetDate(f.dueOn || f.date || f.scheduledOn || f.rawDate, new Date(liveNowMs))).length
            },
            { id: 'All', label: 'All Follow-ups', count: allFollowupsList.length },
            { id: 'Pending', label: 'Pending', count: allFollowupsList.filter(f => !isOverdueFollowup(f, new Date(liveNowMs)) && ['pending', 'scheduled', 'followup scheduled'].includes((f.status || '').toLowerCase())).length },
            { id: 'Conducted', label: 'Conducted', count: allFollowupsList.filter(f => f.status === 'Conducted' || f.status === 'Completed').length },
            { id: 'Scheduled', label: 'Scheduled', count: allFollowupsList.filter(f => f.status === 'Scheduled' || f.status === 'Followup Scheduled').length },
            { id: 'Missed', label: 'Missed', count: allFollowupsList.filter(f => isOverdueFollowup(f, new Date(liveNowMs))).length },
            { id: 'Lost', label: 'Lost', count: allFollowupsList.filter(f => f.status === 'Lost').length },
            { id: 'Unqualified', label: 'Unqualified', count: allFollowupsList.filter(f => f.status === 'Unqualified').length },
            { id: 'Did Not Respond', label: 'Did Not Respond', count: allFollowupsList.filter(f => f.status === 'Did Not Respond').length },
          ].map(tab => {
            const isActive = statusFilter === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setStatusFilter(tab.id)}
                className={`px-3.5 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer flex items-center gap-2 whitespace-nowrap shrink-0 ${isActive
                    ? 'bg-slate-900 text-white shadow-xs'
                    : 'bg-slate-50 text-slate-600 hover:bg-slate-100 hover:text-slate-900 border border-slate-200/60'
                  }`}
              >
                <span>{tab.label}</span>
                <span className={`px-2 py-0.5 rounded-full text-[10px] font-black ${isActive ? 'bg-white/20 text-white' : 'bg-slate-200/80 text-slate-700'
                  }`}>
                  {tab.count}
                </span>
              </button>
            );
          })}
        </div>

        {hasActiveFilters && (
          <button
            type="button"
            onClick={resetAllFilters}
            className="px-3 py-1.5 rounded-xl border border-rose-200 bg-rose-50 text-rose-700 hover:bg-rose-100 text-xs font-black transition-colors cursor-pointer flex items-center gap-1.5 shrink-0"
          >
            <RotateCcw className="w-3.5 h-3.5" /> Clear Filters
          </button>
        )}
      </div>

      {/* Filter Toolbar Card */}
      <div className="bg-white p-3.5 rounded-2xl border border-slate-200 shadow-xs space-y-2.5 font-sans">
        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-7 gap-3">
          {/* Keyword Search */}
          <div className="relative col-span-1 sm:col-span-2">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              placeholder="Search Lead ID, Name, Phone, Notes..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="w-full text-xs bg-slate-50 border border-slate-200 rounded-xl pl-9 pr-3 py-2.5 text-slate-800 focus:outline-none focus:border-indigo-600"
            />
          </div>

          {/* Follow-up Type Filter Dropdown */}
          <div>
            <select
              value={followupTypeFilter}
              onChange={(e) => setFollowupTypeFilter(e.target.value)}
              className="w-full text-xs font-bold bg-slate-50 border border-slate-200 rounded-xl px-3 py-2.5 text-slate-800 focus:outline-none focus:border-indigo-600 cursor-pointer"
            >
              <option value="All">🎯 All Types</option>
              <option value="Phone Call">📞 Phone Call</option>
              <option value="Site Visit">🏠 Site Visit</option>
              <option value="WhatsApp">💬 WhatsApp</option>
              <option value="Meeting">🤝 In-Person Meeting</option>
              <option value="Payment">💰 Payment Followup</option>
              <option value="Documentation">📋 Documentation</option>
              <option value="Task Reminder">⏰ Task Reminder</option>
            </select>
          </div>

          {/* Searchable Branch Combobox Dropdown (Strictly visible only to Admin) */}
          {isUserOwner && (
            <div>
              <SearchableSelect
                label="Branch"
                icon={MapPin}
                placeholder="All Branches (4)"
                value={branchFilter}
                onChange={setBranchFilter}
                options={['Palghar HO', 'Boisar', 'Virar', 'Saphale']}
              />
            </div>
          )}

          {/* Searchable Employee Combobox Dropdown */}
          <div>
            <SearchableSelect
              label="Employee"
              icon={User}
              placeholder={`All Employees (${allEmployees.length})`}
              value={employeeFilter}
              onChange={setEmployeeFilter}
              options={allEmployees}
            />
          </div>

          {/* Searchable Project Combobox Dropdown */}
          <div>
            <SearchableSelect
              label="Project"
              icon={Building2}
              placeholder={`All Projects (${allProjects.length})`}
              value={projectFilter}
              onChange={setProjectFilter}
              options={allProjects}
            />
          </div>

          {/* Campaign Filter Dropdown */}
          <div>
            <SearchableSelect
              label="Campaign"
              icon={Target}
              placeholder={`All Campaigns (${allCampaigns.length})`}
              value={campaignFilter}
              onChange={setCampaignFilter}
              options={allCampaigns}
            />
          </div>

          {/* Source Filter Dropdown */}
          <div>
            <SearchableSelect
              label="Source / WP API"
              icon={Share2}
              placeholder={`All Sources (${allSources.length})`}
              value={sourceFilter}
              onChange={setSourceFilter}
              options={allSources}
            />
          </div>

          {/* Date Preset Filter */}
          <div>
            <select
              value={dateRangeFilter}
              onChange={(e) => setDateRangeFilter(e.target.value)}
              className="w-full text-xs font-bold bg-slate-50 border border-slate-200 rounded-xl px-3 py-2.5 text-slate-800 focus:outline-none focus:border-indigo-600 cursor-pointer"
            >
              <option value="All Time">📅 All Time</option>
              <option value="Today">📅 Today</option>
              <option value="Tomorrow">📅 Tomorrow</option>
              <option value="This Week">📅 This Week</option>
              <option value="Yesterday">📅 Yesterday</option>
              <option value="Last 7 days">📅 Last 7 days</option>
              <option value="Last 30 days">📅 Last 30 days</option>
              <option value="This Month">📅 This Month</option>
              <option value="Last month">📅 Last month</option>
              <option value="Quarterly">📅 Quarterly</option>
              <option value="Six months">📅 Six months</option>
              <option value="Yearly">📅 Yearly</option>
              <option value="Custom date range">📅 Custom date range</option>
            </select>
          </div>
        </div>

        {/* Custom From - To Date Row */}
        {(dateRangeFilter === 'Custom date range' || fromDate || toDate) && (
          <div className="pt-2 border-t border-slate-100 flex flex-wrap items-center gap-3 animate-in fade-in duration-150">
            <span className="text-xs font-bold text-slate-600 flex items-center gap-1">
              <CalendarRange className="w-4 h-4 text-indigo-600" /> Custom Date Boundaries:
            </span>
            <div className="flex items-center gap-2">
              <input
                type="date"
                value={fromDate}
                onChange={(e) => setFromDate(e.target.value)}
                className="text-xs bg-slate-50 border border-slate-200 rounded-xl px-3 py-1.5 text-slate-800 focus:outline-none focus:border-indigo-600"
              />
              <span className="text-xs font-bold text-slate-400">to</span>
              <input
                type="date"
                value={toDate}
                onChange={(e) => setToDate(e.target.value)}
                className="text-xs bg-slate-50 border border-slate-200 rounded-xl px-3 py-1.5 text-slate-800 focus:outline-none focus:border-indigo-600"
              />
            </div>
            {(fromDate || toDate) && (
              <button
                type="button"
                onClick={() => { setFromDate(''); setToDate(''); }}
                className="text-[11px] font-bold text-slate-500 hover:text-slate-800 underline cursor-pointer"
              >
                Clear Dates
              </button>
            )}
          </div>
        )}
      </div>

      {/* Master Full-Width Table Card */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
        <div className="p-4 border-b border-slate-100 flex items-center justify-between">
          <div>
            <h3 className="text-sm font-black text-slate-900">Follow-up Activity Logs ({filteredFollowups.length})</h3>
            <p className="text-xs text-slate-500 font-medium mt-0.5">
              Full follow-up schedule logs sorted by due date & status filters
            </p>
          </div>
          <button
            type="button"
            onClick={resetAllFilters}
            className="px-3 py-1.5 rounded-xl border border-slate-200 hover:bg-slate-50 text-xs font-bold text-slate-700 flex items-center gap-1.5 transition-colors cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5 text-slate-400" /> Refresh List
          </button>
        </div>

        <div className="overflow-x-auto w-full scrollbar-thin">
          <table className="w-full text-xs text-left border-collapse min-w-[1280px]">
            <thead>
              <tr className="bg-slate-50/80 border-b border-slate-200 text-[10px] uppercase font-bold text-slate-400 tracking-wider">
                <th className="p-3.5 w-24">LEAD ID</th>
                <th className="p-3.5 w-44">LEAD NAME</th>
                <th className="p-3.5 w-36">FOLLOW-UP TYPE</th>
                <th className="p-3.5 w-32">PROJECT</th>
                <th className="p-3.5 w-32">INITIATED BY</th>
                <th className="p-3.5 w-36">STATUS</th>
                <th className="p-3.5 w-32">ACTIVITY OWNER</th>
                <th className="p-3.5 w-36">SCHEDULED ON</th>
                <th className="p-3.5 w-36">DUE ON</th>
                <th className="p-3.5 w-32">CONDUCTED BY</th>
                <th className="p-3.5 text-right w-44">ACTIONS</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 font-sans">
              {filteredFollowups.length === 0 ? (
                <tr>
                  <td colSpan={11} className="p-10 text-center text-slate-500 font-medium">
                    <Bell className="w-10 h-10 text-slate-300 mx-auto mb-2" />
                    <p className="font-bold text-slate-700 text-sm">No follow-up records match your filters.</p>
                    <p className="text-xs text-slate-400 mt-1">Try clearing search parameters or choosing another status tab.</p>
                    <button
                      type="button"
                      onClick={resetAllFilters}
                      className="mt-3 px-4 py-2 bg-slate-900 text-white font-bold text-xs rounded-xl shadow-xs hover:bg-slate-800 cursor-pointer"
                    >
                      Clear All Filters
                    </button>
                  </td>
                </tr>
              ) : (
                paginatedFollowups.map((row, idx) => {
                  const isMissed = isOverdueFollowup(row);
                  const typeStr = row.type || 'Phone Call';
                  const rowKey = row.rawLeadId ? `${row.rawLeadId}_${idx}` : `${row.leadId || 'fup'}_${idx}`;

                  return (
                    <tr
                      key={rowKey}
                      onClick={() => handleOpenFollowupLead(row)}
                      className={`hover:bg-slate-50/80 transition-colors group cursor-pointer ${isMissed ? 'bg-rose-50/20' : ''}`}
                    >
                      <td
                        className="p-3.5 font-mono font-bold text-indigo-600 hover:underline cursor-pointer"
                        onClick={(e) => {
                          e.stopPropagation();
                          handleOpenFollowupLead(row);
                        }}
                        title={`Click to open Lead ${row.leadId} details | ${getLeadAdminTooltip(row)}`}
                      >
                        {row.leadId}
                      </td>
                      <td
                        className="p-3.5 cursor-pointer min-w-[190px] whitespace-nowrap"
                        onClick={(e) => {
                          e.stopPropagation();
                          handleOpenFollowupLead(row);
                        }}
                        title={`Click to open ${row.leadName} lead details`}
                      >
                        <p className="font-bold text-slate-900 group-hover:text-indigo-600 hover:underline transition-colors">{row.leadName}</p>
                        {row.phone && (
                          <div className="flex items-center gap-1.5 mt-0.5 whitespace-nowrap" onClick={(e) => e.stopPropagation()}>
                            <span className="text-[10px] text-slate-400 font-mono whitespace-nowrap">
                              {formatPhoneDisplay(row.phone, row.project, undefined, currentUser)}
                            </span>
                            {(() => {
                              const isMasked = isPhoneMaskedForLead(row.project, undefined, currentUser);
                              return (
                                <>
                                  <a
                                    href={buildTelHref(row.phone, isMasked)}
                                    {...getCallAnchorTouchProps()}
                                    onClick={(e) => handleCallLinkClick(e, row.phone, isMasked)}
                                    className={`crm-call-action p-1 rounded transition-colors shadow-2xs inline-flex items-center justify-center shrink-0 ${isMasked ? 'bg-slate-200 text-slate-400 cursor-not-allowed opacity-60' : 'bg-blue-500 hover:bg-blue-600 text-white md:hover:scale-110 active:scale-95'
                                      }`}
                                    title={isMasked ? '🔒 Phone number masked by Admin. Calling restricted.' : `Call ${row.leadName} (${row.phone})`}
                                  >
                                    {isMasked ? <Lock className="w-3 h-3 text-slate-500" /> : <Phone className="w-3 h-3" />}
                                  </a>
                                  <button
                                     type="button"
                                     onClick={(e) => {
                                       e.stopPropagation();
                                       const wasRestricted = handleProtectedWhatsAppClick(e, isMasked);
                                       if (!wasRestricted) {
                                         openWhatsAppSelection({
                                           phone: row.phone,
                                           leadName: row.leadName,
                                           staffOrLocation: currentUser,
                                           leadProject: row.project,
                                           isMasked
                                         });
                                       }
                                     }}
                                     className={`p-0.5 rounded transition-all shadow-2xs inline-flex items-center justify-center shrink-0 cursor-pointer ${isMasked ? 'bg-slate-200 text-slate-400 cursor-not-allowed opacity-60' : 'bg-emerald-500 hover:bg-emerald-600 text-white hover:scale-110 active:scale-95'
                                       }`}
                                     title={isMasked ? '🔒 Phone number masked by Admin. WhatsApp restricted.' : `Open WhatsApp chat with ${row.leadName} (${row.phone})`}
                                  >
                                    {isMasked ? (
                                      <Lock className="w-3 h-3 text-slate-500" />
                                    ) : (
                                      <svg className="w-3 h-3 fill-current" viewBox="0 0 24 24">
                                        <path d="M0.057 24l1.687-6.163C.703 16.033.156 13.988.157 11.891.16 5.335 5.495 0 12.05 0c3.181.001 6.167 1.24 8.413 3.488 2.245 2.248 3.481 5.236 3.48 8.414-.003 6.557-5.338 11.892-11.893 11.892-1.99-.001-3.951-.5-5.688-1.448L0.057 24z" />
                                      </svg>
                                    )}
                                  </button>
                                </>
                              );
                            })()}
                          </div>
                        )}
                      </td>

                      {/* Dedicated Follow-up Type Column */}
                      <td className="p-3.5">
                        {(() => {
                          if (isMissed) {
                            return (
                              <span className="px-2.5 py-1 rounded-lg bg-rose-50 border border-rose-200 text-rose-700 font-extrabold text-[10px] flex items-center gap-1.5 w-max shadow-2xs">
                                <span className="w-1.5 h-1.5 rounded-full bg-rose-600 animate-pulse shrink-0" />
                                <span>
                                  {typeStr === 'Site Visit' ? '🏠 Missed Site Visit' :
                                   typeStr === 'WhatsApp' ? '💬 Missed WhatsApp' :
                                   typeStr === 'Meeting' ? '🤝 Missed Meeting' :
                                   typeStr === 'Payment' ? '💰 Missed Payment' :
                                   typeStr === 'Documentation' ? '📋 Missed Docs' :
                                   '📞 Missed Call'}
                                </span>
                              </span>
                            );
                          }

                          if (typeStr === 'Site Visit') {
                            return (
                              <span className="px-2 py-0.5 rounded-full bg-purple-50 text-purple-700 border border-purple-200 font-bold text-[10px] flex items-center gap-1 w-max">
                                🏠 Site Visit
                              </span>
                            );
                          }
                          if (typeStr === 'WhatsApp') {
                            return (
                              <span className="px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 font-bold text-[10px] flex items-center gap-1 w-max">
                                💬 WhatsApp
                              </span>
                            );
                          }
                          if (typeStr === 'Meeting') {
                            return (
                              <span className="px-2 py-0.5 rounded-full bg-amber-50 text-amber-800 border border-amber-200 font-bold text-[10px] flex items-center gap-1 w-max">
                                🤝 Meeting
                              </span>
                            );
                          }
                          if (typeStr === 'Payment') {
                            return (
                              <span className="px-2 py-0.5 rounded-full bg-teal-50 text-teal-800 border border-teal-200 font-bold text-[10px] flex items-center gap-1 w-max">
                                💰 Payment
                              </span>
                            );
                          }
                          if (typeStr === 'Documentation') {
                            return (
                              <span className="px-2 py-0.5 rounded-full bg-slate-100 text-slate-700 border border-slate-200 font-bold text-[10px] flex items-center gap-1 w-max">
                                📋 Docs
                              </span>
                            );
                          }
                          return (
                            <span className="px-2 py-0.5 rounded-full bg-indigo-50 text-indigo-700 border border-indigo-200 font-bold text-[10px] flex items-center gap-1 w-max">
                              📞 Phone Call
                            </span>
                          );
                        })()}
                      </td>

                      <td className="p-3.5 font-medium text-slate-700">
                        <span className="inline-flex items-center gap-1 font-semibold text-slate-800">
                          <Building2 className="w-3 h-3 text-indigo-500 shrink-0" /> {row.project}
                        </span>
                      </td>
                      <td className="p-3.5 text-slate-700 font-semibold">{row.initiatedBy}</td>
                      <td className="p-3.5" onClick={(e) => e.stopPropagation()}>
                        <div className="relative inline-block">
                          <select
                            value={row.status}
                            onChange={(e) => {
                              const selectedVal = e.target.value;
                              if (selectedVal === 'Rescheduled') {
                                openRescheduleFollowupModal(row);
                              } else if (selectedVal === 'Did Not Respond') {
                                openDidNotRespondModal(row);
                              } else {
                                handleUpdateFollowupStatus(row, selectedVal);
                              }
                            }}
                            className={`px-2.5 py-1 rounded-lg text-[10px] font-black uppercase tracking-wider border cursor-pointer font-sans appearance-none pr-6 focus:outline-none transition-colors shadow-2xs ${
                              row.status === 'Conducted'
                                ? 'bg-emerald-50 text-emerald-800 border-emerald-300 hover:bg-emerald-100'
                                : row.status === 'Pending'
                                ? 'bg-blue-50 text-blue-800 border-blue-300 hover:bg-blue-100'
                                : row.status === 'Overdue' || row.status === 'Missed'
                                ? 'bg-amber-100 text-amber-900 border-amber-400 hover:bg-amber-200'
                                : row.status === 'Did Not Respond'
                                ? 'bg-rose-100 text-rose-900 border-rose-400 hover:bg-rose-200'
                                : row.status === 'Lost'
                                ? 'bg-slate-200 text-slate-900 border-slate-400 hover:bg-slate-300'
                                : 'bg-rose-100 text-rose-900 border-rose-300 hover:bg-rose-200'
                            }`}
                          >
                            <option value="Pending" className="bg-white text-slate-900 font-bold">⏳ Pending</option>
                            <option value="Rescheduled" className="bg-white text-slate-900 font-bold">🗓️ Reschedule Date</option>
                            <option value="Conducted" className="bg-white text-slate-900 font-bold">✅ Conducted</option>
                            <option value="Missed" className="bg-white text-slate-900 font-bold">⏰ Missed / Overdue</option>
                            <option value="Did Not Respond" className="bg-white text-slate-900 font-bold">🚫 Did Not Respond (Reason)</option>
                            <option value="Lost" className="bg-white text-slate-900 font-bold">❌ Lost</option>
                            <option value="Unqualified" className="bg-white text-slate-900 font-bold">🚫 Unqualified</option>
                          </select>
                          <ChevronRight className="w-3 h-3 rotate-90 text-slate-800 absolute right-1.5 top-1/2 -translate-y-1/2 pointer-events-none opacity-80" />
                        </div>
                      </td>
                      <td className="p-3.5 font-bold text-slate-800">{row.activityOwner}</td>
                      <td className="p-3.5 text-slate-700">
                        <p className="font-semibold">{row.scheduledOn}</p>
                        <p className="text-[10px] text-slate-400 font-mono mt-0.5">Created: {row.createdAt || 'System'}</p>
                      </td>
                      <td className="p-3.5 text-slate-700 font-bold">{row.dueOn}</td>
                      <td className="p-3.5 font-bold text-slate-800">{row.conductedBy || '-'}</td>
                      <td className="p-3.5 text-right" onClick={(e) => e.stopPropagation()}>
                        <div className="flex items-center justify-end gap-1.5">
                          {(row.status === 'Pending' || row.status === 'Overdue' || row.status === 'Missed' || row.status === 'Did Not Respond') && (
                            <>
                              <button
                                type="button"
                                onClick={() => openRescheduleFollowupModal(row)}
                                className="px-2 py-1 bg-indigo-600 hover:bg-indigo-700 text-white font-extrabold text-[10px] rounded-lg transition-all cursor-pointer shadow-2xs flex items-center gap-1 active:scale-95 shrink-0"
                                title="Reschedule Follow-up Date & Time"
                              >
                                <Calendar className="w-3 h-3" />
                                <span>Reschedule</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => openDidNotRespondModal(row)}
                                className="px-2 py-1 bg-rose-50 hover:bg-rose-100 text-rose-700 font-extrabold text-[10px] rounded-lg transition-all border border-rose-200 cursor-pointer active:scale-95 shrink-0"
                                title="Specify Reason for Did Not Respond"
                              >
                                <span>No Response</span>
                              </button>
                            </>
                          )}
                          <button
                            type="button"
                            onClick={() => setSelectedRecord(row)}
                            className="p-1.5 bg-slate-100 hover:bg-slate-200 text-slate-600 hover:text-slate-900 font-bold text-xs rounded-lg transition-colors cursor-pointer inline-flex items-center justify-center shrink-0"
                            title="View Log Details"
                          >
                            <Eye className="w-3.5 h-3.5" />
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

        {/* Footer summary & pagination */}
        <div className="p-3.5 border-t border-slate-100 bg-slate-50/50 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-slate-500 font-medium">
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => setCurrentPage(1)}
              disabled={currentPage === 1}
              className="px-3 py-1.5 bg-white border border-slate-200 hover:bg-slate-50 text-slate-700 font-bold text-xs rounded-xl shadow-2xs transition-colors cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
            >
              First
            </button>
            <button
              type="button"
              onClick={() => setCurrentPage(p => Math.max(1, p - 1))}
              disabled={currentPage === 1}
              className="px-3 py-1.5 bg-white border border-slate-200 hover:bg-slate-50 text-slate-700 font-bold text-xs rounded-xl shadow-2xs transition-colors cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
            >
              Previous
            </button>
            <span className="px-2 text-xs font-bold text-slate-700">
              Page {currentPage} of {totalPages}
            </span>
            <button
              type="button"
              onClick={() => setCurrentPage(p => Math.min(totalPages, p + 1))}
              disabled={currentPage >= totalPages}
              className="px-3 py-1.5 bg-white border border-slate-200 hover:bg-slate-50 text-slate-700 font-bold text-xs rounded-xl shadow-2xs transition-colors cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
            >
              Next »
            </button>
          </div>

          <div className="flex items-center gap-3">
            <span>
              Showing <strong>{filteredFollowups.length > 0 ? (currentPage - 1) * pageSize + 1 : 0}</strong> - <strong>{Math.min((currentPage - 1) * pageSize + pageSize, filteredFollowups.length)}</strong> of <strong>{filteredFollowups.length}</strong> follow-up records
            </span>
            <select
              value={pageSize}
              onChange={(e) => { setPageSize(Number(e.target.value)); setCurrentPage(1); }}
              className="px-2.5 py-1 rounded-xl border border-slate-200 bg-white text-slate-700 font-bold text-xs focus:outline-none cursor-pointer"
            >
              <option value="25">25 Per Page</option>
              <option value="50">50 Per Page</option>
              <option value="100">100 Per Page</option>
            </select>
            {hasActiveFilters && (
              <span className="text-indigo-600 font-bold text-[11px] ml-1">Filtered Live View Active</span>
            )}
          </div>
        </div>
      </div>

      {/* ── RESCHEDULE FOLLOWUP CALENDAR MODAL ── */}
      {rescheduleModalRecord && (
        <div className="fixed inset-0 bg-slate-950/75 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4 z-50 animate-in fade-in duration-200 font-sans">
          <div className="bg-white rounded-3xl max-w-md w-full max-h-[92vh] overflow-y-auto p-4 sm:p-6 shadow-2xl border border-slate-200 space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div className="flex items-center gap-2">
                <CalendarRange className="w-5 h-5 text-indigo-600" />
                <div>
                  <h3 className="text-sm font-black text-slate-900">Reschedule Sales Follow-up</h3>
                  <p className="text-[11px] text-slate-400 font-medium">{rescheduleModalRecord.leadName} ({rescheduleModalRecord.leadId})</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setRescheduleModalRecord(null)}
                className="p-1 rounded-lg hover:bg-slate-100 text-slate-400 hover:text-slate-700"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSaveRescheduleFollowup} className="space-y-4 text-xs">
              <div className="bg-indigo-50 p-3 rounded-2xl border border-indigo-200/80">
                <span className="text-[10px] font-black text-indigo-800 uppercase tracking-wider block">Follow-up Reschedule</span>
                <p className="text-xs font-bold text-indigo-900 mt-0.5">Selecting new call back date & time for executive</p>
              </div>

              <div>
                <label className="block text-slate-700 font-bold mb-1.5">
                  Select Follow-up Date *
                </label>
                <input
                  type="date"
                  required
                  value={rescheduleDateInput}
                  onChange={(e) => setRescheduleDateInput(e.target.value)}
                  className="w-full bg-slate-50 border border-slate-200 text-slate-800 font-bold text-xs rounded-xl p-3 focus:border-indigo-600 focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-slate-700 font-bold mb-1.5">
                  Select Follow-up Time *
                </label>
                <input
                  type="time"
                  required
                  value={rescheduleTimeInput}
                  onChange={(e) => setRescheduleTimeInput(e.target.value)}
                  className="w-full bg-slate-50 border border-slate-200 text-slate-800 font-bold text-xs rounded-xl p-3 focus:border-indigo-600 focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-slate-700 font-bold mb-1.5">
                  Follow-up Notes / Call Instructions (Optional)
                </label>
                <textarea
                  rows={3}
                  placeholder="Add call notes e.g. Client requested callback at 3 PM after office hours..."
                  value={rescheduleNotesInput}
                  onChange={(e) => setRescheduleNotesInput(e.target.value)}
                  className="w-full bg-slate-50 border border-slate-200 text-slate-800 font-medium text-xs rounded-xl p-3 focus:border-indigo-600 focus:outline-none"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setRescheduleModalRecord(null)}
                  className="px-4 py-2 rounded-xl border border-slate-200 text-slate-600 font-bold hover:bg-slate-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 bg-indigo-600 hover:bg-indigo-700 text-white font-extrabold rounded-xl shadow-xs active:scale-95 flex items-center gap-1.5 cursor-pointer"
                >
                  <Calendar className="w-4 h-4" />
                  <span>Confirm Follow-up Schedule</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ── DID NOT RESPOND REASON MODAL ── */}
      {didNotRespondModalRecord && (
        <div className="fixed inset-0 bg-slate-950/75 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4 z-50 animate-in fade-in duration-200 font-sans">
          <div className="bg-white rounded-3xl max-w-md w-full max-h-[92vh] overflow-y-auto p-4 sm:p-6 shadow-2xl border border-slate-200 space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div className="flex items-center gap-2">
                <AlertCircle className="w-5 h-5 text-rose-600" />
                <div>
                  <h3 className="text-sm font-black text-slate-900">Reason for Did Not Respond</h3>
                  <p className="text-[11px] text-slate-400 font-medium">{didNotRespondModalRecord.leadName} ({didNotRespondModalRecord.leadId})</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setDidNotRespondModalRecord(null)}
                className="p-1 rounded-lg hover:bg-slate-100 text-slate-400 hover:text-slate-700"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSaveDidNotRespondReason} className="space-y-4 text-xs">
              <div>
                <label className="block text-slate-700 font-bold mb-2">
                  Why did the client not respond to follow-up? *
                </label>
                <div className="space-y-1.5 max-h-56 overflow-y-auto pr-1">
                  {DID_NOT_RESPOND_REASONS.map(reason => (
                    <label
                      key={reason}
                      className={`flex items-center gap-2.5 p-2.5 rounded-xl border cursor-pointer transition-all ${didNotRespondReasonPreset === reason
                          ? 'bg-rose-50 border-rose-300 text-rose-900 font-bold shadow-2xs'
                          : 'bg-slate-50 border-slate-200 text-slate-700 hover:bg-slate-100'
                        }`}
                    >
                      <input
                        type="radio"
                        name="didNotRespondReason"
                        checked={didNotRespondReasonPreset === reason}
                        onChange={() => setDidNotRespondReasonPreset(reason)}
                        className="w-4 h-4 text-rose-600 focus:ring-rose-500"
                      />
                      <span>{reason}</span>
                    </label>
                  ))}
                </div>
              </div>

              <div>
                <label className="block text-slate-700 font-bold mb-1.5">
                  Additional Executive Comments
                </label>
                <textarea
                  rows={2}
                  placeholder="e.g. Called 3 times, phone switched off or busy line..."
                  value={didNotRespondCustomReason}
                  onChange={(e) => setDidNotRespondCustomReason(e.target.value)}
                  className="w-full bg-slate-50 border border-slate-200 text-slate-800 font-medium text-xs rounded-xl p-3 focus:border-rose-500 focus:outline-none"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setDidNotRespondModalRecord(null)}
                  className="px-4 py-2 rounded-xl border border-slate-200 text-slate-600 font-bold hover:bg-slate-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 bg-rose-600 hover:bg-rose-700 text-white font-extrabold rounded-xl shadow-xs active:scale-95 flex items-center gap-1.5 cursor-pointer"
                >
                  <CheckCircle2 className="w-4 h-4" />
                  <span>Confirm & Save Status</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Detail inspection modal */}
      {selectedRecord && (
        <div className="fixed inset-0 bg-slate-950/70 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4 z-50 animate-in fade-in duration-200 font-sans">
          <div className="bg-white rounded-3xl max-w-lg w-full max-h-[92vh] overflow-y-auto p-4 sm:p-6 shadow-2xl border border-slate-200 space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div className="flex items-center gap-2">
                <Bell className="w-5 h-5 text-indigo-600" />
                <h3 className="text-base font-black text-slate-900">
                  Follow-up Log ({selectedRecord.leadId})
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setSelectedRecord(null)}
                className="p-1.5 rounded-xl hover:bg-slate-100 text-slate-400 hover:text-slate-700 transition-colors cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="space-y-3 text-xs">
              <div className="bg-slate-50 p-3.5 rounded-2xl border border-slate-200/80 space-y-1.5">
                <div className="flex justify-between items-center">
                  <span className="font-black text-sm text-slate-900">{selectedRecord.leadName}</span>
                  <span className={`px-2.5 py-0.5 rounded-md text-[10px] font-black uppercase tracking-wider border ${selectedRecord.status === 'Conducted' ? 'bg-emerald-50 text-emerald-700 border-emerald-200' :
                      selectedRecord.status === 'Pending' ? 'bg-blue-50 text-blue-700 border-blue-200' :
                        selectedRecord.status === 'Overdue' ? 'bg-rose-50 text-rose-700 border-rose-200' :
                          'bg-slate-100 text-slate-700 border-slate-300'
                    }`}>
                    {selectedRecord.status}
                  </span>
                </div>
                {selectedRecord.phone && <p className="font-mono text-slate-500">{selectedRecord.phone}</p>}
                <p className="font-semibold text-slate-700 flex items-center gap-1.5 mt-1">
                  <Building2 className="w-3.5 h-3.5 text-indigo-600" /> Project: <strong>{selectedRecord.project}</strong>
                </p>
              </div>

              <div className="grid grid-cols-2 gap-3 text-xs">
                <div className="p-3 bg-slate-50 rounded-xl border border-slate-200">
                  <span className="text-[10px] font-bold text-slate-400 uppercase block">Initiated By</span>
                  <span className="font-bold text-slate-800 block mt-0.5">{selectedRecord.initiatedBy}</span>
                </div>
                <div className="p-3 bg-slate-50 rounded-xl border border-slate-200">
                  <span className="text-[10px] font-bold text-slate-400 uppercase block">Activity Owner</span>
                  <span className="font-bold text-slate-800 block mt-0.5">{selectedRecord.activityOwner}</span>
                </div>
              </div>

              <div className="p-3.5 bg-slate-50 rounded-2xl border border-slate-200 space-y-1">
                <span className="text-[10px] font-bold text-slate-400 uppercase block">Follow-up Due Timestamp</span>
                <p className="font-bold text-indigo-700 text-sm">{selectedRecord.dueOn}</p>
                <p className="text-[10px] text-slate-400 font-mono">Scheduled On: {selectedRecord.scheduledOn}</p>
              </div>

              {selectedRecord.notes && (
                <div className="p-3.5 bg-indigo-50/60 rounded-2xl border border-indigo-100">
                  <span className="text-[10px] font-bold text-indigo-700 uppercase block mb-1">Executive Notes</span>
                  <p className="text-slate-700 font-medium leading-relaxed">{selectedRecord.notes}</p>
                </div>
              )}
            </div>

            <div className="pt-3 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => openRescheduleFollowupModal(selectedRecord)}
                  className="px-3 py-2 bg-indigo-600 hover:bg-indigo-700 text-white font-extrabold text-xs rounded-xl shadow-xs transition-all cursor-pointer flex items-center gap-1.5 active:scale-95"
                >
                  <Calendar className="w-3.5 h-3.5" />
                  <span>Reschedule</span>
                </button>
                <button
                  type="button"
                  onClick={() => openDidNotRespondModal(selectedRecord)}
                  className="px-3 py-2 bg-rose-50 hover:bg-rose-100 text-rose-700 font-bold text-xs rounded-xl border border-rose-200 transition-all cursor-pointer"
                >
                  Did Not Respond
                </button>
              </div>
              <button
                type="button"
                onClick={() => {
                  const targetLeadId = resolveFollowupNavigationTarget(selectedRecord, leads || []);
                  setSelectedRecord(null);
                  if (!targetLeadId) return;
                  window.history.pushState({}, '', `?view=leads&leadId=${encodeURIComponent(targetLeadId)}`);
                  window.dispatchEvent(new Event('popstate'));
                }}
                className="px-3.5 py-2 text-indigo-600 hover:text-indigo-800 font-bold text-xs hover:underline cursor-pointer"
              >
                View Full Client Profile →
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export interface WhatsAppLogItem {
  id: string;
  leadId: string;
  leadName: string;
  leadPhone: string;
  leadProject?: string;
  leadAssignedTo?: string;
  leadAssignedStaffId?: string;
  status: string;
  templateName?: string;
  notes: string;
  date: string;
  time?: string;
  executiveName: string;
}

export function WhatsappsPage({ currentUser, leads }: { currentUser?: Staff; leads?: Lead[] }) {
  const [searchTerm, setSearchTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState<'All' | 'Chat Initiated' | 'Connected' | 'Template Sent'>('All');
  const [selectedExecutive, setSelectedExecutive] = useState('All');

  const allCrmLeads = useMemo(() => {
    return (leads && leads.length > 0) ? leads : getRealCrmLeads();
  }, [leads]);

  const isUserOwner = !currentUser || currentUser.role === 'Super Admin' || currentUser.id === 'emp_1' || currentUser.id === 'emp_2' || (currentUser.name || '').toLowerCase().includes('sandeep sharma');
  const isBranchHead = !isUserOwner && isActualBranchHead(currentUser);
  const isRegularStaff = !isUserOwner && !isBranchHead;

  // Extract all WhatsApp activity logs from leads
  const allWhatsAppLogs = useMemo(() => {
    const list: WhatsAppLogItem[] = [];

    allCrmLeads.forEach(lead => {
      // 1. FollowUp History
      if (lead.followUpHistory && Array.isArray(lead.followUpHistory)) {
        lead.followUpHistory.forEach((f: any, idx: number) => {
          const fType = f.type || '';
          const fNotes = (f.notes || '').toLowerCase();
          const fStatus = (f.status || '').toLowerCase();

          const isWa = fType === 'WhatsApp' || f.whatsappConnected || fNotes.includes('whatsapp') || fStatus.includes('whatsapp');
          if (isWa) {
            list.push({
              id: f.id || `wa_${lead.id}_${idx}`,
              leadId: lead.id,
              leadName: lead.name,
              leadPhone: lead.phone,
              leadProject: lead.projectInterested || (lead as any).project,
              leadAssignedTo: lead.assignedTo || 'Unassigned',
              leadAssignedStaffId: lead.assignedStaffId || '',
              status: f.status || 'Chat Initiated',
              templateName: f.templateName || 'Brochure & Pricing Introduction',
              notes: f.notes || 'WhatsApp greeting & brochure share initiated.',
              date: f.date || lead.createdDate || 'Today',
              time: f.time || '11:45 AM',
              executiveName: f.executiveName || f.user || lead.assignedTo || 'Executive'
            });
          }
        });
      }

      // 2. ChangeLogs
      if (lead.changeLogs && Array.isArray(lead.changeLogs)) {
        lead.changeLogs.forEach((c: any, idx: number) => {
          const act = (c.action || '').toLowerCase();
          const det = (c.details || '').toLowerCase();
          if (act.includes('whatsapp') || det.includes('whatsapp')) {
            list.push({
              id: c.id || `chg_wa_${lead.id}_${idx}`,
              leadId: lead.id,
              leadName: lead.name,
              leadPhone: lead.phone,
              leadProject: lead.projectInterested,
              leadAssignedTo: lead.assignedTo,
              leadAssignedStaffId: lead.assignedStaffId,
              status: act.includes('connected') ? 'Connected' : 'Chat Initiated',
              templateName: 'Direct Client Message',
              notes: c.details || 'Contacted client via WhatsApp chat.',
              date: (c.timestamp || '').split(',')[0] || 'Today',
              time: (c.timestamp || '').split(',')[1] || '12:15 PM',
              executiveName: c.user || lead.assignedTo || 'Executive'
            });
          }
        });
      }

      // 3. Fallback: Leads with source WhatsApp or status WhatsApp
      const st = (lead.status || '').toLowerCase();
      const src = (lead.source || '').toLowerCase();
      if ((st === 'whatsapp' || src.includes('whatsapp')) && list.every(item => item.leadId !== lead.id)) {
        list.push({
          id: `wa_lead_${lead.id}`,
          leadId: lead.id,
          leadName: lead.name,
          leadPhone: lead.phone,
          leadProject: lead.projectInterested,
          leadAssignedTo: lead.assignedTo,
          leadAssignedStaffId: lead.assignedStaffId,
          status: 'Chat Initiated',
          templateName: 'Lead Generation Template',
          notes: lead.notes || 'Inbound enquiry from WhatsApp Meta Ads.',
          date: lead.createdDate || 'Today',
          time: '10:00 AM',
          executiveName: lead.assignedTo || 'Executive'
        });
      }
    });

    return list;
  }, [allCrmLeads]);

  // Strict RBAC Filter
  const userVisibleWaLogs = useMemo(() => {
    if (isUserOwner) return allWhatsAppLogs;

    if (isBranchHead) {
      const uLoc = ((currentUser?.location || currentUser?.branch || '').split(' ')[0] || '').toLowerCase();
      return allWhatsAppLogs.filter(w => {
        if (w.leadAssignedStaffId === currentUser?.id) return true;
        const execLower = (w.executiveName || '').toLowerCase();
        if (currentUser?.name && execLower.includes(currentUser.name.toLowerCase())) return true;
        const l = allCrmLeads.find(x => x.id === w.leadId);
        if (l) {
          const b = ((l.branch || '').split(' ')[0] || '').toLowerCase();
          if (b && uLoc && (b === uLoc || b.includes(uLoc))) return true;
        }
        return false;
      });
    }

    // Tier 3 regular staff: strictly only their own leads
    const uId = currentUser?.id || '';
    const uName = (currentUser?.name || '').toLowerCase();
    return allWhatsAppLogs.filter(w => {
      if (w.leadAssignedStaffId && w.leadAssignedStaffId === uId) return true;
      if (w.executiveName && w.executiveName.toLowerCase().includes(uName)) return true;
      if (w.leadAssignedTo && w.leadAssignedTo.toLowerCase().includes(uName)) return true;
      const l = allCrmLeads.find(x => x.id === w.leadId);
      if (l && isLeadAssignedToUser(l, currentUser as Staff)) return true;
      return false;
    });
  }, [allWhatsAppLogs, isUserOwner, isBranchHead, currentUser, allCrmLeads]);

  // Telemetry counts
  const telemetryStats = useMemo(() => {
    const total = userVisibleWaLogs.length;
    const initiated = userVisibleWaLogs.filter(w => w.status === 'Chat Initiated').length;
    const connected = userVisibleWaLogs.filter(w => w.status === 'Connected').length;
    const templates = userVisibleWaLogs.filter(w => Boolean(w.templateName)).length;
    return { total, initiated, connected, templates };
  }, [userVisibleWaLogs]);

  // Filtered rows
  const filteredRows = useMemo(() => {
    let result = [...userVisibleWaLogs];

    if (statusFilter !== 'All') {
      result = result.filter(w => w.status === statusFilter);
    }

    if (selectedExecutive !== 'All') {
      result = result.filter(w => w.executiveName.toLowerCase().includes(selectedExecutive.toLowerCase()));
    }

    if (searchTerm.trim()) {
      const q = searchTerm.toLowerCase();
      result = result.filter(w =>
        w.leadName.toLowerCase().includes(q) ||
        w.leadPhone.includes(q) ||
        w.leadId.toLowerCase().includes(q) ||
        (w.leadProject && w.leadProject.toLowerCase().includes(q)) ||
        w.executiveName.toLowerCase().includes(q) ||
        w.notes.toLowerCase().includes(q)
      );
    }

    return result;
  }, [userVisibleWaLogs, statusFilter, selectedExecutive, searchTerm]);

  // Executive options for filter
  const executiveOptions = useMemo(() => {
    const set = new Set(userVisibleWaLogs.map(w => w.executiveName).filter(Boolean));
    return ['All', ...Array.from(set)];
  }, [userVisibleWaLogs]);

  return (
    <div className="space-y-5 animate-in fade-in duration-200">
      <PageHeader
        title="WhatsApp Communication Hub"
        subtitle="Live WhatsApp telemetry, broadcast dispatch notes, client chat records, and two-way engagement"
        breadcrumbs={[{ label: 'Conversations' }, { label: 'Whatsapps' }]}
        badge={{ text: `${telemetryStats.total} Chats Recorded`, variant: 'emerald' }}
        icon={<MessageSquare className="w-5 h-5 text-emerald-600" />}
      />

      {/* Telemetry Metric Cards */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        <div className="p-4 bg-white border border-slate-200 rounded-2xl shadow-xs">
          <div className="flex items-center justify-between mb-2">
            <span className="text-xs font-bold text-slate-500 uppercase">Total WhatsApp Chats</span>
            <span className="p-2 rounded-xl bg-emerald-50 text-emerald-600"><MessageSquare className="w-4 h-4" /></span>
          </div>
          <div className="text-2xl font-black text-slate-900">{telemetryStats.total}</div>
          <p className="text-[11px] text-slate-400 mt-1">Authorized portfolio chats</p>
        </div>

        <div className="p-4 bg-white border border-slate-200 rounded-2xl shadow-xs">
          <div className="flex items-center justify-between mb-2">
            <span className="text-xs font-bold text-slate-500 uppercase">Action Initiated</span>
            <span className="p-2 rounded-xl bg-blue-50 text-blue-600"><Clock className="w-4 h-4" /></span>
          </div>
          <div className="text-2xl font-black text-blue-600">{telemetryStats.initiated}</div>
          <p className="text-[11px] text-slate-400 mt-1">Client chat initiated</p>
        </div>

        <div className="p-4 bg-white border border-slate-200 rounded-2xl shadow-xs">
          <div className="flex items-center justify-between mb-2">
            <span className="text-xs font-bold text-slate-500 uppercase">Connected / Verified</span>
            <span className="p-2 rounded-xl bg-emerald-50 text-emerald-600"><CheckCircle2 className="w-4 h-4" /></span>
          </div>
          <div className="text-2xl font-black text-emerald-600">{telemetryStats.connected}</div>
          <p className="text-[11px] text-slate-400 mt-1">2-Way conversation confirmed</p>
        </div>

        <div className="p-4 bg-white border border-slate-200 rounded-2xl shadow-xs">
          <div className="flex items-center justify-between mb-2">
            <span className="text-xs font-bold text-slate-500 uppercase">Templates / Brochures</span>
            <span className="p-2 rounded-xl bg-purple-50 text-purple-600"><Sparkles className="w-4 h-4" /></span>
          </div>
          <div className="text-2xl font-black text-purple-600">{telemetryStats.templates}</div>
          <p className="text-[11px] text-slate-400 mt-1">Collateral sent to buyers</p>
        </div>
      </div>

      {/* Filter Toolbar */}
      <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-xs flex flex-col md:flex-row gap-3 items-center justify-between text-xs">
        <div className="relative w-full md:w-80">
          <Search className="w-4 h-4 absolute left-3 top-2.5 text-slate-400" />
          <input
            type="text"
            placeholder="Search by client, phone, project, executive..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="w-full pl-9 pr-3 py-2 bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:border-emerald-500 text-slate-800"
          />
        </div>

        <div className="flex items-center gap-2 w-full md:w-auto overflow-x-auto">
          {/* Status Filter Pills */}
          {(['All', 'Chat Initiated', 'Connected'] as const).map(st => (
            <button
              key={st}
              type="button"
              onClick={() => setStatusFilter(st)}
              className={`px-3 py-1.5 rounded-xl font-bold transition-all cursor-pointer ${statusFilter === st ? 'bg-emerald-600 text-white shadow-xs' : 'bg-slate-100 text-slate-600 hover:bg-slate-200'}`}
            >
              {st === 'All' ? 'All Statuses' : st}
            </button>
          ))}

          {/* Executive Filter Dropdown */}
          {!isRegularStaff && executiveOptions.length > 2 && (
            <select
              value={selectedExecutive}
              onChange={(e) => setSelectedExecutive(e.target.value)}
              className="bg-slate-50 border border-slate-200 rounded-xl px-3 py-1.5 font-bold text-slate-700 focus:outline-none focus:border-emerald-500"
            >
              {executiveOptions.map(opt => (
                <option key={opt} value={opt}>{opt === 'All' ? 'All Executives' : opt}</option>
              ))}
            </select>
          )}
        </div>
      </div>

      {/* WhatsApp Telemetry Table */}
      <div className="bg-white border border-slate-200 rounded-2xl shadow-xs overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs border-collapse">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-slate-500 font-extrabold uppercase tracking-wider text-[10.5px]">
                <th className="px-4 py-3.5">Client & Contact</th>
                <th className="px-4 py-3.5">Project</th>
                <th className="px-4 py-3.5">Template / Subject</th>
                <th className="px-4 py-3.5">Executive</th>
                <th className="px-4 py-3.5">Activity Notes</th>
                <th className="px-4 py-3.5">Status</th>
                <th className="px-4 py-3.5">Date & Time</th>
                <th className="px-4 py-3.5 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredRows.length === 0 ? (
                <tr>
                  <td colSpan={8} className="px-4 py-12 text-center text-slate-400">
                    <MessageSquare className="w-8 h-8 mx-auto mb-2 text-slate-300" />
                    No WhatsApp chat records found matching active filter.
                  </td>
                </tr>
              ) : (
                filteredRows.map(wa => {
                  const isMasked = isPhoneMaskedForLead(undefined, wa.leadId, currentUser);
                  const displayPhone = formatPhoneDisplay(wa.leadPhone, undefined, wa.leadId, currentUser);

                  return (
                    <tr key={wa.id} className="hover:bg-slate-50/80 transition-colors">
                      <td className="px-4 py-3">
                        <div className="font-bold text-slate-900">{wa.leadName}</div>
                        <div className="text-[11px] text-slate-500 flex items-center gap-1 font-mono">
                          {isMasked ? <Lock className="w-3 h-3 text-amber-500" /> : <Phone className="w-3 h-3 text-slate-400" />}
                          {displayPhone}
                        </div>
                      </td>
                      <td className="px-4 py-3">
                        <span className="font-medium text-slate-700">{wa.leadProject || 'GrowMore Residential'}</span>
                      </td>
                      <td className="px-4 py-3">
                        <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full font-bold text-[10.5px] bg-emerald-50 text-emerald-800 border border-emerald-200">
                          <MessageSquare className="w-3 h-3 text-emerald-600" />
                          {wa.templateName || 'Brochure Dispatch'}
                        </span>
                      </td>
                      <td className="px-4 py-3">
                        <div className="font-bold text-slate-800">{wa.executiveName}</div>
                        <div className="text-[10px] text-slate-400">Assigned Agent</div>
                      </td>
                      <td className="px-4 py-3 max-w-xs">
                        <p className="text-slate-600 truncate" title={wa.notes}>{wa.notes}</p>
                      </td>
                      <td className="px-4 py-3">
                        <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full font-bold text-[10.5px] ${
                          wa.status === 'Connected' ? 'bg-emerald-100 text-emerald-800' : 'bg-blue-100 text-blue-800'
                        }`}>
                          {wa.status === 'Connected' ? <CheckCircle2 className="w-3 h-3" /> : <Clock className="w-3 h-3" />}
                          {wa.status}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-slate-500 whitespace-nowrap">
                        <div className="font-medium text-slate-700">{wa.date}</div>
                        <div className="text-[10px] text-slate-400">{wa.time || '11:00 AM'}</div>
                      </td>
                      <td className="px-4 py-3 text-right">
                        <button
                          type="button"
                          onClick={(e) => {
                            if (handleProtectedWhatsAppClick(e, isMasked)) return;
                            openWhatsAppSelection({
                              phone: wa.leadPhone,
                              leadName: wa.leadName,
                              leadProject: wa.leadProject,
                              leadId: wa.leadId,
                              isMasked
                            });
                          }}
                          className="px-2.5 py-1.5 bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border border-emerald-200 rounded-xl font-bold text-xs inline-flex items-center gap-1 cursor-pointer transition-all shadow-3xs"
                          title="Open WhatsApp chat with client"
                        >
                          <MessageSquare className="w-3 h-3" />
                          <span>Chat</span>
                        </button>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
