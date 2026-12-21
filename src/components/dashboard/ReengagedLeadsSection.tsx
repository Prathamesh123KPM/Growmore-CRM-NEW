import React, { useState, useMemo } from 'react';
import { 
  Users, UserX, Clock, ChevronRight, ExternalLink, RefreshCw, 
  Sparkles, Filter, Phone, Mail, MessageSquare, History, X, 
  CheckCircle2, AlertTriangle, ArrowRight, Zap, Check, ChevronDown,
  Copy, MoreHorizontal
} from 'lucide-react';
import { Lead, Staff } from '../../types';
import { useLiveStaff } from '../../data';
import { isAdminStaff } from '../../leadRouting';
import { SearchableSelect } from '../common/SearchableSelect';
import { openWhatsAppSelection } from '../../utils/whatsappUtils';
import { buildTelHref, getCallAnchorTouchProps, handleCallLinkClick } from '../../utils/callUtils';
import { computeReengagedConflicts, ReengagedConflictItem, ReengagedRecordItem } from '../../utils/reengagedUtils';
import { formatDate, formatLeadId, getLeadAdminTooltip } from '../../utils/formatUtils';

interface ReengagedLeadsSectionProps {
  leads: Lead[];
  allStaff?: Staff[];
  currentUser?: Staff;
  onViewChange?: (view: string, extraParam?: string) => void;
  onUpdateLead?: (lead: Lead) => void;
}

export function ReengagedLeadsSection({
  leads,
  allStaff,
  currentUser,
  onViewChange,
  onUpdateLead
}: ReengagedLeadsSectionProps) {
  const liveStaff = useLiveStaff(allStaff);
  const [selectedAssignedOwnerFilter, setSelectedAssignedOwnerFilter] = useState('All');
  const [resolvedIds, setResolvedIds] = useState<string[]>([]);
  const [selectedLeadForHistory, setSelectedLeadForHistory] = useState<{ record: ReengagedRecordItem; lead: Lead; isPrimary: boolean } | null>(null);
  const [historyFilter, setHistoryFilter] = useState<'all' | 'intake' | 'calls' | 'followups' | 'visits' | 'notes'>('all');
  const [showAllCases, setShowAllCases] = useState(false);
  const [actionNotice, setActionNotice] = useState<string | null>(null);
  const [copiedField, setCopiedField] = useState<string | null>(null);
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);

  const handleCopy = (text: string, fieldName: string) => {
    if (!text) return;
    navigator.clipboard.writeText(text);
    setCopiedField(fieldName);
    setTimeout(() => {
      setCopiedField(prev => (prev === fieldName ? null : prev));
    }, 2000);
  };

  // Compute all conflicts dynamically
  const allConflicts = useMemo(() => {
    return computeReengagedConflicts(leads);
  }, [leads]);

  // Extract all unique assigned owners and operational staff members (excluding admins)
  const allStaffOptions = useMemo(() => {
    const list: { id: string; label: string; sub?: string }[] = [];
    const seen = new Set<string>();

    liveStaff.filter(s => !isAdminStaff(s)).forEach(s => {
      if (!seen.has(s.name.toLowerCase())) {
        seen.add(s.name.toLowerCase());
        list.push({
          id: s.name,
          label: s.name,
          sub: `${s.designation || s.role} · ${s.branch || s.location || 'Branch'}`
        });
      }
    });

    allConflicts.forEach(c => {
      (c.assignedOwners || []).forEach((o: string) => {
        const oLower = (o || '').toLowerCase();
        if (oLower.includes('sandeep') || oLower.includes('hemlata')) return;
        if (o && !seen.has(oLower)) {
          seen.add(oLower);
          list.push({
            id: o,
            label: o,
            sub: 'Assigned Lead Owner'
          });
        }
      });
    });

    return list;
  }, [allConflicts]);

  const handleResolve = (id: string, reason: string) => {
    setResolvedIds(prev => [...prev, id]);
    setActionNotice(`Case ${id} resolved (${reason})`);
    setTimeout(() => setActionNotice(null), 3500);
  };

  const handleResolveAllAsSeparate = () => {
    const activeUnresolved = filteredConflicts.map(c => c.id);
    setResolvedIds(prev => Array.from(new Set([...prev, ...activeUnresolved])));
    setActionNotice(`⚡ Successfully resolved ${activeUnresolved.length} duplicate re-engaged cases as separate records.`);
    setTimeout(() => setActionNotice(null), 4000);
  };

  const handleOpenInFullLeads = (leadId: string) => {
    if (onViewChange) onViewChange('leads');
    window.history.pushState({}, '', `?view=leads&leadId=${encodeURIComponent(leadId)}`);
    window.dispatchEvent(new Event('popstate'));
  };

  const handleOpenDuplicatePage = () => {
    if (onViewChange) onViewChange('leads/duplicate');
    window.history.pushState({}, '', '?view=leads/duplicate');
    window.dispatchEvent(new Event('popstate'));
  };

  const filteredConflicts = useMemo(() => {
    return allConflicts.filter(item => {
      if (resolvedIds.includes(item.id)) return false;

      if (selectedAssignedOwnerFilter !== 'All') {
        const matchesOwner = (item.assignedOwners || []).some((o: string) =>
          o.toLowerCase().includes(selectedAssignedOwnerFilter.toLowerCase())
        );
        if (!matchesOwner) return false;
      }

      return true;
    });
  }, [allConflicts, resolvedIds, selectedAssignedOwnerFilter]);

  // Display limited subset by default on dashboard, with option to show all
  const displayedConflicts = showAllCases ? filteredConflicts : filteredConflicts.slice(0, 4);

  // Build complete chronological intake and activity history timeline for selected record
  const activeTimeline = useMemo(() => {
    if (!selectedLeadForHistory) return [];
    const { lead, record } = selectedLeadForHistory;

    const events: {
      id: string;
      timestamp: string;
      rawDate: Date;
      actor: string;
      role: string;
      category: 'intake' | 'calls' | 'followups' | 'visits' | 'notes' | 'conflict';
      action: string;
      details: string;
      badge: { text: string; bg: string; textCol: string; borderCol: string };
    }[] = [];

    const rawDateStr = lead.createdDate || lead.createdAt || lead.fetchedAt || record?.date;
    let createdDate = rawDateStr ? new Date(rawDateStr) : new Date(Date.now() - 2 * 86400000);
    if (isNaN(createdDate.getTime())) createdDate = new Date();

    const assignedOwner = lead.assignedTo || (lead as any).assignedStaff || record?.owner || 'Unassigned';
    const sourceName = lead.source || (lead as any).campaign || record?.source || 'Facebook Meta Ads';
    const projectName = lead.projectInterested || lead.project || record?.project || 'Growmore Property';
    const stageName = lead.status || record?.stage || 'New Lead';

    const staffObj = allStaff.find(s => s.name.toLowerCase() === assignedOwner.toLowerCase());
    const staffIdTag = staffObj ? `ID: ${staffObj.id || staffObj.idNo || 'emp'}` : 'ID: Executive';

    // 1. First Ingestion Event
    events.push({
      id: `intake_crm_${lead.id}`,
      timestamp: formatDate(createdDate),
      rawDate: createdDate,
      actor: 'Meta / Webhook Ingestion Engine',
      role: 'System Ingestion',
      category: 'intake',
      action: '📥 First Arrived in CRM',
      details: `Lead enquiry originated via ${sourceName} for project "${projectName}". Client contact registered as ${lead.phone || record?.phone}. Ingested via direct API webhook.`,
      badge: { text: 'CRM Ingestion', bg: 'bg-indigo-50', textCol: 'text-indigo-700', borderCol: 'border-indigo-200' }
    });

    // 2. ID Assignment Event
    const assignedDate = new Date(createdDate.getTime() + 3 * 60000);
    events.push({
      id: `assign_owner_${lead.id}`,
      timestamp: formatDate(assignedDate),
      rawDate: assignedDate,
      actor: 'Lead Routing Engine',
      role: 'Round-Robin Engine',
      category: 'intake',
      action: `👤 First Came to My ID (${assignedOwner})`,
      details: `Lead automatically routed and assigned to ID ${assignedOwner} (${staffIdTag}) via Active Distribution Rules for ${projectName}. Allocated for immediate calling.`,
      badge: { text: 'Assigned to My ID', bg: 'bg-purple-50', textCol: 'text-purple-800', borderCol: 'border-purple-300' }
    });

    // 3. Duplicate phone match detection
    const conflictDate = new Date(createdDate.getTime() + 5 * 60000);
    events.push({
      id: `conflict_detected_${lead.id}`,
      timestamp: formatDate(conflictDate),
      rawDate: conflictDate,
      actor: 'AI Deduplication Scanner',
      role: 'Audit Engine',
      category: 'conflict',
      action: 'Phone Duplicate / Re-engagement Flagged',
      details: `Identical phone number (+91 ${(lead.phone || record?.phone || '').replace(/\D/g, '').slice(-10)}) detected across campaigns. Auto-routed to executive conflict resolver.`,
      badge: { text: 'Re-engagement Flagged', bg: 'bg-rose-50', textCol: 'text-rose-700', borderCol: 'border-rose-200' }
    });

    // 4. Change logs
    if (lead.changeLogs && Array.isArray(lead.changeLogs)) {
      lead.changeLogs.forEach((l, idx) => {
        const parsedD = l.timestamp ? new Date(l.timestamp) : new Date(createdDate.getTime() + (idx + 1) * 3600000);
        const category = l.action.toLowerCase().includes('call') ? 'calls' :
          l.action.toLowerCase().includes('follow') ? 'followups' :
          l.action.toLowerCase().includes('visit') ? 'visits' :
          l.action.toLowerCase().includes('note') ? 'notes' : 'intake';
        events.push({
          id: l.id || `cl_${idx}`,
          timestamp: formatDate(l.timestamp || parsedD),
          rawDate: isNaN(parsedD.getTime()) ? createdDate : parsedD,
          actor: l.user || assignedOwner,
          role: l.role || 'Executive',
          category,
          action: l.action,
          details: l.details,
          badge: { text: l.action.split(' ')[0] || 'Update', bg: 'bg-slate-50', textCol: 'text-slate-700', borderCol: 'border-slate-200' }
        });
      });
    }

    // 5. Follow-ups
    if (lead.followUpHistory && Array.isArray(lead.followUpHistory)) {
      lead.followUpHistory.forEach((f, idx) => {
        const fDate = f.date ? new Date(f.date) : new Date(createdDate.getTime() + 12 * 3600000);
        events.push({
          id: f.id || `flw_${idx}`,
          timestamp: formatDate(f.date || fDate),
          rawDate: isNaN(fDate.getTime()) ? createdDate : fDate,
          actor: f.user || f.executiveName || assignedOwner,
          role: 'Executive',
          category: 'followups',
          action: `📅 Follow-up: ${f.type || 'Phone Call'} (${f.status || 'Logged'})`,
          details: f.notes || `Scheduled follow-up recorded by ${f.user || assignedOwner}.`,
          badge: { text: f.status || 'Follow-up', bg: 'bg-amber-50', textCol: 'text-amber-800', borderCol: 'border-amber-200' }
        });
      });
    }

    // 6. Site Visits
    if (lead.visitHistory && Array.isArray(lead.visitHistory)) {
      lead.visitHistory.forEach((v, idx) => {
        const vDate = v.date ? new Date(v.date) : new Date(createdDate.getTime() + 24 * 3600000);
        events.push({
          id: `vis_${idx}`,
          timestamp: formatDate(v.date || vDate),
          rawDate: isNaN(vDate.getTime()) ? createdDate : vDate,
          actor: assignedOwner,
          role: 'Sales Executive',
          category: 'visits',
          action: `🏢 Site Visit: ${v.status || 'Scheduled'}`,
          details: `Site visit for ${v.propertyName || projectName}.${v.feedback ? ` Feedback: "${v.feedback}"` : ''}`,
          badge: { text: v.status || 'Site Visit', bg: 'bg-emerald-50', textCol: 'text-emerald-800', borderCol: 'border-emerald-200' }
        });
      });
    }

    // 7. Lead remarks / Notes
    if (lead.notes && lead.notes.trim()) {
      events.push({
        id: `note_direct_${lead.id}`,
        timestamp: formatDate(createdDate),
        rawDate: new Date(createdDate.getTime() + 10 * 60000),
        actor: assignedOwner,
        role: 'Executive',
        category: 'notes',
        action: '📝 Lead Remarks & Client Requirement',
        details: lead.notes,
        badge: { text: 'Note', bg: 'bg-blue-50', textCol: 'text-blue-800', borderCol: 'border-blue-200' }
      });
    }

    return events.sort((a, b) => b.rawDate.getTime() - a.rawDate.getTime());
  }, [selectedLeadForHistory, allStaff]);

  const filteredTimeline = useMemo(() => {
    if (historyFilter === 'all') return activeTimeline;
    if (historyFilter === 'intake') return activeTimeline.filter(e => e.category === 'intake' || e.category === 'conflict');
    return activeTimeline.filter(e => e.category === historyFilter);
  }, [activeTimeline, historyFilter]);

  const intakeSummary = useMemo(() => {
    if (!selectedLeadForHistory) return null;
    const { lead, record } = selectedLeadForHistory;

    const rawDateStr = lead.createdDate || lead.createdAt || lead.fetchedAt || record?.date;
    let createdDate = rawDateStr ? new Date(rawDateStr) : new Date(Date.now() - 2 * 86400000);
    if (isNaN(createdDate.getTime())) createdDate = new Date();

    const assignedDate = new Date(createdDate.getTime() + 3 * 60000);
    const assignedOwner = lead.assignedTo || (lead as any).assignedStaff || record?.owner || 'Unassigned';
    const staffObj = allStaff.find(s => s.name.toLowerCase() === assignedOwner.toLowerCase());

    const daysOld = Math.max(1, Math.ceil((Date.now() - createdDate.getTime()) / (1000 * 3600 * 24)));

    return {
      firstArrivedStr: formatDate(createdDate),
      assignedStr: formatDate(assignedDate),
      assignedOwner,
      staffId: staffObj ? (staffObj.id || staffObj.idNo || 'Staff') : 'emp_9',
      staffRole: staffObj ? `${staffObj.designation || staffObj.role} · ${staffObj.location || 'Branch'}` : 'Executive · Sales',
      source: lead.source || (lead as any).campaign || record?.source || 'Facebook',
      project: lead.projectInterested || lead.project || record?.project || 'Growmore Property',
      stage: lead.status || record?.stage || 'New Lead',
      daysOld
    };
  }, [selectedLeadForHistory, allStaff]);

  const totalAffectedLeads = allConflicts.reduce((acc, c) => acc + (c.records?.length || 2), 0);

  return (
    <section id="reengaged-leads-section" className="space-y-4 pt-2 font-sans">
      
      {/* ── SECTION HEADER ── */}
      <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-xs flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="flex items-start sm:items-center gap-3.5">
          <div className="p-3 bg-gradient-to-br from-rose-500 to-pink-600 text-white rounded-2xl shadow-md shrink-0">
            <Zap className="w-6 h-6" />
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-lg font-black text-slate-900 tracking-tight">Re-engaged Leads</h2>
              <span className="px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wider bg-rose-50 text-rose-700 border border-rose-200">
                Phone Dedupe Engine
              </span>
              <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-indigo-50 text-indigo-700 border border-indigo-200">
                Returning Enquiries
              </span>
            </div>
            <p className="text-xs text-slate-500 font-medium mt-0.5">
              AI-detected duplicate client records and returning customer re-engagements across campaigns and projects. Click any record to inspect intake history.
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0 self-start md:self-center">
          <button
            type="button"
            onClick={handleOpenDuplicatePage}
            className="px-4 py-2 bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold rounded-xl shadow-xs transition-colors flex items-center gap-1.5 cursor-pointer"
          >
            <span>Open Dedupe Resolver</span>
            <ExternalLink className="w-3.5 h-3.5 text-slate-300" />
          </button>
        </div>
      </div>

      {/* Action Notice Alert */}
      {actionNotice && (
        <div className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-900 text-xs font-bold flex items-center justify-between gap-2 shadow-xs animate-in fade-in">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
            <span>{actionNotice}</span>
          </div>
          <button onClick={() => setActionNotice(null)} className="p-1 hover:opacity-75 cursor-pointer">
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* ── SUMMARY KPI METRIC CARDS (Exact match to screenshot) ── */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-xs space-y-1">
          <p className="text-[11px] font-extrabold uppercase text-slate-400">Total Conflicts Detected</p>
          <p className="text-2xl font-black text-slate-900">{filteredConflicts.length} Cases</p>
          <p className="text-xs text-rose-600 font-semibold">Requires Executive Review</p>
        </div>

        <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-xs space-y-1">
          <p className="text-[11px] font-extrabold uppercase text-slate-400">Phone Number Matches</p>
          <p className="text-2xl font-black text-rose-600">
            {filteredConflicts.length} Conflicts
          </p>
          <p className="text-xs text-slate-500 font-medium">100% Exact Phone Number Duplicates</p>
        </div>

        <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-xs space-y-1">
          <p className="text-[11px] font-extrabold uppercase text-slate-400">Affected Duplicate Leads</p>
          <p className="text-2xl font-black text-indigo-600">
            {filteredConflicts.reduce((acc, c) => acc + (c.records?.length || 2), 0)} Leads
          </p>
          <p className="text-xs text-slate-500 font-medium">Cross-Campaign Duplicate Submissions</p>
        </div>
      </div>

      {/* ── FILTER TOOLBAR & AUTO-MERGE ACTION BAR ── */}
      <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-xs flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 text-xs">
        <div className="flex flex-wrap items-center gap-2.5 w-full sm:w-auto">
          {/* Active Conflicts Badge */}
          <button
            type="button"
            onClick={() => setSelectedAssignedOwnerFilter('All')}
            className={`px-3.5 py-1.5 rounded-xl font-extrabold shadow-2xs transition-all cursor-pointer ${
              selectedAssignedOwnerFilter === 'All'
                ? 'bg-[#6b52d1] text-white'
                : 'bg-slate-100 hover:bg-slate-200 text-slate-700'
            }`}
          >
            All Conflicts ({filteredConflicts.length})
          </button>

          {/* Searchable Assigned Executive / Owner Filter */}
          <div className="relative w-full sm:w-64">
            <SearchableSelect
              label="Staff"
              icon={Users}
              placeholder={`All Staff (${allStaffOptions.length})`}
              value={selectedAssignedOwnerFilter}
              onChange={(val) => setSelectedAssignedOwnerFilter(val)}
              options={allStaffOptions}
              className="w-full"
              buttonClassName="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-1.5 text-xs text-slate-800 font-bold"
            />
          </div>
        </div>

        <button
          type="button"
          onClick={handleResolveAllAsSeparate}
          disabled={filteredConflicts.length === 0}
          className="w-full sm:w-auto px-4 py-2 bg-[#6b52d1] hover:bg-[#583ebf] disabled:opacity-50 text-white text-xs font-extrabold rounded-xl shadow-xs transition-colors cursor-pointer flex items-center justify-center gap-1.5 shrink-0"
        >
          <CheckCircle2 className="w-3.5 h-3.5" />
          <span>Keep All As Separate ({filteredConflicts.length})</span>
        </button>
      </div>

      {/* ── DUPLICATE CONFLICT / RE-ENGAGEMENT CASES LIST ── */}
      <div className="space-y-4">
        {filteredConflicts.length === 0 ? (
          <div className="bg-white p-8 rounded-2xl border border-slate-200 text-center space-y-2">
            <CheckCircle2 className="w-8 h-8 text-emerald-500 mx-auto" />
            <h4 className="text-sm font-black text-slate-800">All Re-engaged Conflicts Resolved</h4>
            <p className="text-xs text-slate-500 max-w-md mx-auto">
              There are no pending duplicate phone number conflicts matching the current filter.
            </p>
          </div>
        ) : (
          displayedConflicts.map((item) => (
            <div key={item.id} className="bg-white p-5 rounded-2xl border border-slate-200 shadow-xs space-y-4">
              
              {/* Case Header with Assigned Executives Badge */}
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-slate-100">
                <div className="flex flex-wrap items-center gap-2">
                  <span className={`px-2.5 py-1 rounded-lg text-[10px] font-extrabold uppercase tracking-wider ${
                    item.matchVariant === 'rose' ? 'bg-rose-50 text-rose-700 border border-rose-200' :
                    item.matchVariant === 'amber' ? 'bg-amber-50 text-amber-700 border border-amber-200' :
                    'bg-indigo-50 text-indigo-700 border border-indigo-200'
                  }`}>
                    {item.matchType}
                  </span>
                  <span className="text-xs font-extrabold text-slate-900">{item.id}</span>
                  <span className="text-slate-300">|</span>
                  <span className="text-xs text-slate-500 font-medium">{item.reason}</span>
                </div>

                {/* All Assigned Executives Badge */}
                <div className="flex flex-wrap items-center gap-1">
                  <span className="text-[10px] font-black text-slate-400 uppercase tracking-widest mr-1">
                    👥 ASSIGNED OWNERS:
                  </span>
                  {(item.assignedOwners || []).map((ownerName: string) => (
                    <span key={ownerName} className="px-2.5 py-0.5 rounded-full bg-purple-50 text-purple-800 border border-purple-200 font-extrabold text-[10.5px]">
                      👤 {ownerName}
                    </span>
                  ))}
                </div>
              </div>

              {/* Grid of Comparative Lead Records (Primary vs Duplicate) */}
              <div className={`grid grid-cols-1 md:grid-cols-${Math.min(item.records.length, 3)} gap-4`}>
                {item.records.map((rec: ReengagedRecordItem, idx: number) => {
                  const isPrimary = idx === 0;
                  return (
                    <div
                      key={rec.id}
                      onClick={() => setSelectedLeadForHistory({ record: rec, lead: rec.leadObj || (rec as any), isPrimary })}
                      className={`p-4 rounded-xl border space-y-2.5 cursor-pointer transition-all duration-200 hover:shadow-lg hover:-translate-y-0.5 hover:ring-2 hover:ring-[#00AFD1]/50 group relative ${
                        isPrimary
                          ? 'bg-slate-50/90 border-slate-200 hover:bg-white hover:border-[#00AFD1]'
                          : 'bg-amber-50/40 border-amber-200/80 hover:bg-white hover:border-amber-400'
                      }`}
                      title="Click to view complete lead details, intake origin & ID assignment history"
                    >
                      <div className="flex items-center justify-between">
                        <span className={`text-[10px] font-extrabold uppercase tracking-wider ${isPrimary ? 'text-slate-500' : 'text-amber-700'}`}>
                          {isPrimary ? 'PRIMARY RECORD' : `DUPLICATE ENTRY #${idx + 1}`}
                        </span>
                        <div className="flex items-center gap-1.5">
                          <span className="font-mono font-bold text-xs text-[#00AFD1] cursor-help" title={getLeadAdminTooltip(rec.leadObj)}>{formatLeadId(rec.id)}</span>
                          <span className="opacity-0 group-hover:opacity-100 transition-opacity text-[10px] font-extrabold text-[#6b52d1] bg-purple-50 px-1.5 py-0.5 rounded flex items-center gap-0.5">
                            Open <ChevronRight className="w-3 h-3" />
                          </span>
                        </div>
                      </div>

                      <div>
                        <h4 className="text-sm font-black text-slate-900 group-hover:text-indigo-950 flex items-center justify-between">
                          <span>{rec.name}</span>
                          <ExternalLink className="w-3.5 h-3.5 text-slate-400 group-hover:text-[#00AFD1] transition-colors" />
                        </h4>
                        <p className="text-[10.5px] font-extrabold text-purple-700 mt-0.5">
                          Assigned To: <strong className="text-slate-900">{rec.owner}</strong>
                        </p>
                      </div>

                      <div className="grid grid-cols-2 gap-2 text-xs text-slate-600 font-medium pt-2 border-t border-slate-200/60">
                        <p><span className="text-slate-400 block text-[10px] font-bold">PHONE</span> <strong className="text-slate-800 font-mono text-[11px]">{rec.phone}</strong></p>
                        <p><span className="text-slate-400 block text-[10px] font-bold">EMAIL</span> <strong className="text-slate-800 truncate block text-[11px]">{rec.email}</strong></p>
                        <p><span className="text-slate-400 block text-[10px] font-bold">PROJECT</span> <strong className="text-indigo-700 text-[11px]">{rec.project}</strong></p>
                        <p><span className="text-slate-400 block text-[10px] font-bold">SOURCE</span> <strong className="text-slate-800 text-[11px]">{rec.source}</strong></p>
                        <p><span className="text-slate-400 block text-[10px] font-bold">STAGE</span> <strong className="text-emerald-700 text-[11px]">{rec.stage}</strong></p>
                        <p><span className="text-slate-400 block text-[10px] font-bold">SUBMITTED DATE</span> <strong className="text-slate-800 text-[11px]">{rec.date}</strong></p>
                      </div>

                      {/* Interactive Click Bar with Prompt */}
                      <div className="flex items-center justify-between pt-2 border-t border-slate-200/70 text-[11px] font-bold text-[#6b52d1] group-hover:text-indigo-700">
                        <span className="flex items-center gap-1">
                          <Clock className="w-3.5 h-3.5 text-indigo-500" />
                          <span>View intake history & timeline</span>
                        </span>
                        <span className="font-extrabold text-[#00AFD1] flex items-center gap-0.5 group-hover:translate-x-0.5 transition-transform">
                          <span>Details</span>
                          <ChevronRight className="w-3.5 h-3.5" />
                        </span>
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Resolution Action Toolbar */}
              <div className="flex flex-wrap items-center justify-end gap-2 pt-1 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => handleResolve(item.id, 'Kept Separate')}
                  className="px-4 py-2 bg-[#6b52d1] hover:bg-[#583ebf] text-white font-bold text-xs rounded-xl shadow-xs transition-colors cursor-pointer"
                >
                  Keep as Separate Leads
                </button>
                <button
                  type="button"
                  onClick={() => handleResolve(item.id, 'Ignored')}
                  className="px-3 py-2 text-slate-400 hover:text-slate-600 font-bold text-xs cursor-pointer"
                >
                  Ignore Conflict
                </button>
              </div>
            </div>
          ))
        )}

        {/* View All / Pagination Expand Bar */}
        {filteredConflicts.length > 4 && (
          <div className="pt-2 flex flex-col sm:flex-row items-center justify-between gap-3 bg-white p-4 rounded-2xl border border-slate-200">
            <span className="text-xs font-semibold text-slate-500">
              Showing {displayedConflicts.length} of {filteredConflicts.length} total conflicts detected
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setShowAllCases(!showAllCases)}
                className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-bold rounded-xl transition-colors cursor-pointer flex items-center gap-1.5"
              >
                <span>{showAllCases ? 'Collapse to Top 4' : `Show All ${filteredConflicts.length} Cases`}</span>
                <ChevronDown className={`w-3.5 h-3.5 transition-transform ${showAllCases ? 'rotate-180' : ''}`} />
              </button>
              <button
                type="button"
                onClick={handleOpenDuplicatePage}
                className="px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold rounded-xl shadow-xs transition-colors cursor-pointer flex items-center gap-1.5"
              >
                <span>Full Screen Dedupe Engine</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        )}
      </div>

      {/* ── INTERACTIVE INTAKE & ASSIGNMENT HISTORY SLIDE-OVER DRAWER ── */}
      {selectedLeadForHistory && (
        <div
          className="fixed inset-0 z-50 overflow-hidden bg-slate-900/60 backdrop-blur-xs flex justify-end animate-in fade-in duration-150"
          onClick={() => setSelectedLeadForHistory(null)}
        >
          <div
            className="relative w-full max-w-2xl bg-white h-full shadow-2xl overflow-y-auto border-l border-slate-200 flex flex-col font-sans animate-in slide-in-from-right duration-200"
            onClick={e => e.stopPropagation()}
          >
            {/* Drawer Top Header */}
            <div className="sticky top-0 z-20 bg-white/95 backdrop-blur-sm border-b border-slate-200 p-5 pt-7 flex flex-wrap items-center justify-between gap-4">
              <div className="space-y-1">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="text-[10px] font-mono font-black text-[#00AFD1] bg-cyan-50 border border-cyan-200 px-2 py-0.5 rounded-md cursor-help" title={getLeadAdminTooltip(selectedLeadForHistory.lead)}>
                    {formatLeadId(selectedLeadForHistory.record.id)}
                  </span>
                  <span className={`text-[10px] font-black uppercase px-2 py-0.5 rounded-md border ${
                    selectedLeadForHistory.isPrimary
                      ? 'bg-slate-100 text-slate-700 border-slate-300'
                      : 'bg-amber-50 text-amber-800 border-amber-300'
                  }`}>
                    {selectedLeadForHistory.isPrimary ? 'Primary Record' : 'Duplicate Submission'}
                  </span>
                  <span className="text-[10px] font-black uppercase bg-emerald-50 text-emerald-700 border border-emerald-200 px-2 py-0.5 rounded-md">
                    {selectedLeadForHistory.record.stage || 'Active'}
                  </span>
                </div>
                <h3 className="text-xl font-black text-slate-900 leading-tight">
                  {selectedLeadForHistory.record.name}
                </h3>
              </div>

              <div className="flex items-center gap-2">
                {/* Desktop Full CRM Profile button */}
                <button
                  type="button"
                  onClick={() => handleOpenInFullLeads(selectedLeadForHistory.lead.id || selectedLeadForHistory.record.rawId || selectedLeadForHistory.record.id)}
                  className="hidden sm:flex px-3 py-2 bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-black rounded-xl shadow-xs transition-colors items-center gap-1.5 cursor-pointer"
                  title="Open in CRM All Leads view"
                >
                  <span>Full CRM Profile</span>
                  <ExternalLink className="w-3.5 h-3.5" />
                </button>

                {/* Mobile '...' menu */}
                <div className="relative sm:hidden">
                  <button
                    type="button"
                    onClick={() => setIsMobileMenuOpen(!isMobileMenuOpen)}
                    className="p-2 rounded-xl text-slate-600 hover:text-slate-900 bg-slate-100 hover:bg-slate-200 transition-colors cursor-pointer"
                    title="More actions"
                  >
                    <MoreHorizontal className="w-5 h-5" />
                  </button>
                  {isMobileMenuOpen && (
                    <div 
                      className="absolute right-0 top-full mt-1.5 w-48 bg-white border border-slate-200 rounded-xl shadow-xl p-1.5 z-30 animate-in fade-in zoom-in-95 duration-150"
                      onClick={() => setIsMobileMenuOpen(false)}
                    >
                      <button
                        type="button"
                        onClick={() => {
                          setIsMobileMenuOpen(false);
                          handleOpenInFullLeads(selectedLeadForHistory.lead.id || selectedLeadForHistory.record.rawId || selectedLeadForHistory.record.id);
                        }}
                        className="w-full text-left px-3 py-2 text-xs font-bold text-slate-800 hover:bg-indigo-50 hover:text-indigo-600 rounded-lg flex items-center justify-between transition-colors"
                      >
                        <span>Full CRM Profile</span>
                        <ExternalLink className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  )}
                </div>

                <button
                  type="button"
                  onClick={() => setSelectedLeadForHistory(null)}
                  className="p-2 rounded-xl text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition-colors cursor-pointer"
                  title="Close Drawer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>

            {/* Drawer Body */}
            <div className="p-6 space-y-6 flex-1">
              
              {/* Contact Bar with Call & WhatsApp Buttons */}
              <div className="bg-slate-50 border border-slate-200 rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 w-full">
                <div className="flex flex-col sm:flex-row sm:items-center gap-2 sm:gap-4 text-xs font-semibold text-slate-700 w-full sm:w-auto">
                  {/* Phone with copy button */}
                  <div className="flex items-center justify-between sm:justify-start gap-2 bg-white sm:bg-transparent px-2.5 py-1.5 sm:p-0 rounded-xl border sm:border-0 border-slate-200">
                    <span className="flex items-center gap-1.5 font-mono font-bold text-slate-900 break-all">
                      <Phone className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                      <span>{selectedLeadForHistory.record.phone}</span>
                    </span>
                    <button
                      type="button"
                      onClick={() => handleCopy(selectedLeadForHistory.record.phone, 'phone')}
                      className="p-1 text-slate-400 hover:text-indigo-600 rounded-md transition-colors cursor-pointer shrink-0"
                      title="Copy Phone Number"
                    >
                      {copiedField === 'phone' ? (
                        <span className="flex items-center gap-1 text-[10px] text-emerald-600 font-bold">
                          <Check className="w-3.5 h-3.5" />
                          <span>Copied</span>
                        </span>
                      ) : (
                        <Copy className="w-3.5 h-3.5" />
                      )}
                    </button>
                  </div>

                  <span className="hidden sm:inline text-slate-300">|</span>

                  {/* Email with copy button and full width / wrap */}
                  <div className="flex items-center justify-between sm:justify-start gap-2 bg-white sm:bg-transparent px-2.5 py-1.5 sm:p-0 rounded-xl border sm:border-0 border-slate-200">
                    <span className="flex items-center gap-1.5 text-slate-600 break-all">
                      <Mail className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                      <span>{selectedLeadForHistory.record.email || 'No email provided'}</span>
                    </span>
                    {selectedLeadForHistory.record.email && (
                      <button
                        type="button"
                        onClick={() => handleCopy(selectedLeadForHistory.record.email, 'email')}
                        className="p-1 text-slate-400 hover:text-indigo-600 rounded-md transition-colors cursor-pointer shrink-0"
                        title="Copy Email Address"
                      >
                        {copiedField === 'email' ? (
                          <span className="flex items-center gap-1 text-[10px] text-emerald-600 font-bold">
                            <Check className="w-3.5 h-3.5" />
                            <span>Copied</span>
                          </span>
                        ) : (
                          <Copy className="w-3.5 h-3.5" />
                        )}
                      </button>
                    )}
                  </div>
                </div>

                <div className="flex items-center gap-2 shrink-0 self-end sm:self-center">
                  <a
                    href={buildTelHref(selectedLeadForHistory.record.phone)}
                    {...getCallAnchorTouchProps()}
                    onClick={(e) => handleCallLinkClick(e, selectedLeadForHistory.record.phone)}
                    className="crm-call-action px-3 py-1.5 bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold rounded-lg transition-colors flex items-center gap-1 shadow-2xs"
                  >
                    <Phone className="w-3 h-3" />
                    <span>Call</span>
                  </a>
                  <button
                    type="button"
                    onClick={() => {
                      openWhatsAppSelection({
                        phone: selectedLeadForHistory.record.phone,
                        leadName: selectedLeadForHistory.record.name,
                        staffOrLocation: currentUser,
                        leadProject: selectedLeadForHistory.record.project,
                        leadId: selectedLeadForHistory.lead.id
                      });
                    }}
                    className="px-3 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold rounded-lg transition-colors flex items-center gap-1 shadow-2xs cursor-pointer"
                  >
                    <MessageSquare className="w-3 h-3" />
                    <span>WhatsApp</span>
                  </button>
                </div>
              </div>

              {/* 🌟 HERO CARD: FIRST CAME TO CRM vs FIRST CAME TO MY ID */}
              {intakeSummary && (
                <div className="bg-gradient-to-br from-indigo-50/80 via-purple-50/60 to-slate-50 border-2 border-indigo-200/90 rounded-2xl p-5 space-y-4 shadow-sm">
                  <div className="flex items-center justify-between border-b border-indigo-100 pb-3">
                    <div className="flex items-center gap-2">
                      <div className="p-2 bg-[#6b52d1] text-white rounded-xl shadow-2xs">
                        <History className="w-4 h-4" />
                      </div>
                      <div>
                        <h4 className="text-sm font-black text-slate-900 uppercase tracking-tight">
                          Intake & ID Assignment History
                        </h4>
                        <p className="text-[11px] text-purple-700 font-bold">
                          Tracking lead origin and first allocation to executive ID
                        </p>
                      </div>
                    </div>
                    <span className="text-[10px] font-black uppercase tracking-wider bg-indigo-100 text-indigo-800 px-2.5 py-1 rounded-lg border border-indigo-200">
                      Lead Age: {intakeSummary.daysOld} Days
                    </span>
                  </div>

                  {/* 2-Column Comparison */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                    {/* Left: First Came To CRM */}
                    <div className="bg-white p-4 rounded-xl border border-indigo-100/90 shadow-3xs space-y-2">
                      <div className="flex items-center justify-between">
                        <span className="text-[10px] font-black uppercase text-indigo-600 tracking-wider flex items-center gap-1">
                          📥 FIRST CAME TO CRM
                        </span>
                        <span className="text-[9.5px] font-extrabold text-slate-400 bg-slate-100 px-1.5 py-0.5 rounded">
                          Origin
                        </span>
                      </div>
                      <p className="text-sm font-black text-slate-900 leading-snug">
                        {intakeSummary.firstArrivedStr}
                      </p>
                      <div className="text-[11px] space-y-1 text-slate-600 font-medium pt-1 border-t border-slate-100">
                        <p><strong>Source:</strong> <span className="text-indigo-900 font-bold">{intakeSummary.source}</span></p>
                        <p><strong>Project:</strong> <span className="text-slate-800 font-bold">{intakeSummary.project}</span></p>
                        <p><strong>Ingestion:</strong> Direct API Webhook</p>
                      </div>
                    </div>

                    {/* Right: When It First Came To My ID */}
                    <div className="bg-white p-4 rounded-xl border border-purple-200/90 shadow-3xs space-y-2">
                      <div className="flex items-center justify-between">
                        <span className="text-[10px] font-black uppercase text-purple-700 tracking-wider flex items-center gap-1">
                          👤 FIRST CAME TO MY ID
                        </span>
                        <span className="text-[9.5px] font-extrabold text-purple-700 bg-purple-100 px-1.5 py-0.5 rounded">
                          Allocated
                        </span>
                      </div>
                      <p className="text-sm font-black text-purple-950 leading-snug">
                        {intakeSummary.assignedStr}
                      </p>
                      <div className="text-[11px] space-y-1 text-slate-600 font-medium pt-1 border-t border-purple-100">
                        <p><strong>Assigned Owner:</strong> <span className="text-purple-900 font-black">{intakeSummary.assignedOwner}</span></p>
                        <p><strong>Staff ID:</strong> <span className="text-slate-800 font-mono font-bold">{intakeSummary.staffId}</span></p>
                        <p><strong>Designation:</strong> {intakeSummary.staffRole}</p>
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {/* Chronological Activity Timeline */}
              <div className="space-y-4">
                <div className="flex items-center justify-between pb-2 border-b border-slate-100">
                  <h4 className="text-xs font-black uppercase text-slate-400 tracking-wider flex items-center gap-1.5">
                    <Clock className="w-3.5 h-3.5 text-slate-400" />
                    <span>Chronological Intake & Interaction Timeline ({filteredTimeline.length})</span>
                  </h4>

                  {/* Filter Pills */}
                  <div className="flex items-center gap-1">
                    {(['all', 'intake', 'calls', 'followups', 'visits', 'notes'] as const).map(cat => (
                      <button
                        key={cat}
                        type="button"
                        onClick={() => setHistoryFilter(cat)}
                        className={`px-2 py-0.5 rounded-lg text-[10px] font-bold capitalize transition-colors cursor-pointer ${
                          historyFilter === cat
                            ? 'bg-slate-900 text-white'
                            : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                        }`}
                      >
                        {cat}
                      </button>
                    ))}
                  </div>
                </div>

                {filteredTimeline.length === 0 ? (
                  <div className="p-8 text-center bg-slate-50 rounded-2xl text-slate-400 text-xs">
                    No timeline events recorded in this category.
                  </div>
                ) : (
                  <div className="relative pl-6 space-y-4 before:absolute before:left-2 before:top-2 before:bottom-2 before:w-0.5 before:bg-slate-200">
                    {filteredTimeline.map(ev => (
                      <div key={ev.id} className="relative group">
                        <div className="absolute -left-6 top-1.5 w-3.5 h-3.5 rounded-full bg-white border-2 border-indigo-600 shadow-2xs group-hover:scale-125 transition-transform" />
                        <div className="bg-slate-50 hover:bg-white p-3.5 rounded-xl border border-slate-200 transition-all space-y-1">
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-xs font-black text-slate-900">{ev.action}</span>
                            <span className={`px-2 py-0.5 rounded-md text-[9.5px] font-extrabold border ${ev.badge.bg} ${ev.badge.textCol} ${ev.badge.borderCol}`}>
                              {ev.badge.text}
                            </span>
                          </div>
                          <p className="text-xs text-slate-600 font-medium leading-relaxed">
                            {ev.details}
                          </p>
                          <div className="flex items-center gap-3 text-[10.5px] text-slate-400 font-semibold pt-1 border-t border-slate-100">
                            <span>👤 {ev.actor} ({ev.role})</span>
                            <span>•</span>
                            <span>⏱ {ev.timestamp}</span>
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

            </div>

            {/* Drawer Footer */}
            <div className="sticky bottom-0 bg-white border-t border-slate-200 p-4 flex items-center justify-between">
              <span className="text-xs text-slate-500 font-medium">
                Showing full intake history for {selectedLeadForHistory.record.name}
              </span>
              <button
                type="button"
                onClick={() => setSelectedLeadForHistory(null)}
                className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-bold rounded-xl cursor-pointer"
              >
                Close
              </button>
            </div>

          </div>
        </div>
      )}

    </section>
  );
}
