import React, { useState, useMemo } from 'react';
import { AlertTriangle, Clock, Zap, ArrowRight, ShieldAlert, CheckCircle2, MapPin } from 'lucide-react';
import { Lead, Staff } from '../types';
import { isLeadActuallyUnassigned, getLeadUnassignedDurationMs, process15MinuteUnassignedLeads } from '../leadRouting';
import { getProjectLocation } from '../projectsData';

interface UnassignedLeadsAlertBannerProps {
  leads: Lead[];
  allStaff?: Staff[];
  currentUser?: Staff;
  onViewChange?: (view: string) => void;
  onRunSlaAssignment?: () => void;
  variant?: 'dashboard' | 'compact';
}

export function UnassignedLeadsAlertBanner({
  leads = [],
  allStaff = [],
  currentUser,
  onViewChange,
  onRunSlaAssignment,
  variant = 'dashboard'
}: UnassignedLeadsAlertBannerProps) {
  const [isProcessing, setIsProcessing] = useState(false);
  const [actionSuccessMsg, setActionSuccessMsg] = useState<string | null>(null);

  // User Permission Check: ONLY show routing / SLA notifications to Sandeep Sharma (emp_1)
  const isSandeepSharma = useMemo(() => {
    // 1. If currentUser prop passed explicitly
    if (currentUser) {
      const uId = (currentUser.id || '').toLowerCase().trim();
      const uName = (currentUser.name || '').toLowerCase().trim();
      const uEmail = (currentUser.email || '').toLowerCase().trim();
      return uId === 'emp_1' || uName.includes('sandeep sharma') || uEmail.includes('sandeep.sharma');
    }

    // 2. Check localStorage session and impersonation state
    if (typeof localStorage !== 'undefined') {
      // If currently impersonating any staff member who is NOT Sandeep Sharma, HIDE it!
      const impersonatedStaffId = (localStorage.getItem('boss_crm_impersonated_staff_id') || '').toLowerCase().trim();
      if (impersonatedStaffId && impersonatedStaffId !== 'emp_1') {
        return false;
      }

      const activeStaffId = (localStorage.getItem('growmore_active_staff') || localStorage.getItem('boss_crm_user_id') || '').toLowerCase().trim();
      const activeStaffName = (localStorage.getItem('growmore_user_name') || localStorage.getItem('boss_crm_user_name') || '').toLowerCase().trim();
      if (activeStaffId) {
        return activeStaffId === 'emp_1' || activeStaffName.includes('sandeep sharma');
      }

      const userStr = localStorage.getItem('growmore_user');
      if (userStr) {
        try {
          const u = JSON.parse(userStr);
          return u.id === 'emp_1' || (u.name && u.name.toLowerCase().includes('sandeep sharma'));
        } catch {}
      }
    }

    return false;
  }, [currentUser]);

  // If not Sandeep Sharma, do not display this banner under any circumstances
  if (!isSandeepSharma) {
    return null;
  }

  // 1. Identify all truly unassigned leads
  const unassignedLeads = useMemo(() => {
    return leads.filter(l => isLeadActuallyUnassigned(l, allStaff));
  }, [leads, allStaff]);

  // 2. Identify leads that have exceeded the 15-minute SLA threshold
  const { breachedLeads, branchBreakdown, maxWaitingMinutes } = useMemo(() => {
    const now = Date.now();
    const breached: Lead[] = [];
    const breakdown: Record<string, number> = {};
    let maxWaitMs = 0;

    for (const lead of unassignedLeads) {
      const waitMs = getLeadUnassignedDurationMs(lead, now);
      if (waitMs > maxWaitMs) {
        maxWaitMs = waitMs;
      }
      if (waitMs >= 15 * 60 * 1000) {
        breached.push(lead);
      }
      const branch = lead.branch || getProjectLocation(lead.projectInterested || (lead as any).project || lead.campaign);
      breakdown[branch] = (breakdown[branch] || 0) + 1;
    }

    return {
      breachedLeads: breached,
      branchBreakdown: breakdown,
      maxWaitingMinutes: Math.round(maxWaitMs / 60000)
    };
  }, [unassignedLeads]);

  // If no unassigned leads exist, do not render anything
  if (unassignedLeads.length === 0) {
    return null;
  }

  const hasBreachedSla = breachedLeads.length > 0;
  const totalCount = unassignedLeads.length;
  const breachedCount = breachedLeads.length;

  const handleRunAssignment = async () => {
    if (isProcessing) return;
    setIsProcessing(true);
    setActionSuccessMsg(null);

    try {
      if (onRunSlaAssignment) {
        onRunSlaAssignment();
      } else {
        const result = process15MinuteUnassignedLeads(leads, undefined, Date.now(), allStaff);
        if (result.assignedCount > 0) {
          window.dispatchEvent(new Event('storage'));
        }
      }
      // Also notify backend SLA worker
      fetch('/api/leads/process-unassigned-sla', { method: 'POST' }).catch(() => null);

      setActionSuccessMsg(`Successfully auto-assigned ${hasBreachedSla ? breachedCount : totalCount} unassigned lead(s) across branch teams!`);
      setTimeout(() => {
        setActionSuccessMsg(null);
      }, 5000);
    } catch (e) {
      console.error('Error running SLA assignment:', e);
    } finally {
      setIsProcessing(false);
    }
  };

  const handleNavigateToUnassigned = () => {
    if (onViewChange) {
      onViewChange('leads/stage-unassigned');
    } else {
      window.location.search = '?view=leads/stage-unassigned';
    }
  };

  return (
    <div
      id="unassigned-leads-dashboard-alert"
      className={`rounded-2xl border transition-all duration-300 shadow-xs overflow-hidden ${
        hasBreachedSla
          ? 'bg-gradient-to-r from-rose-50 via-rose-50/60 to-amber-50/50 border-rose-300/80 text-rose-950 shadow-rose-500/5'
          : 'bg-gradient-to-r from-amber-50 via-amber-50/60 to-orange-50/40 border-amber-300/80 text-amber-950 shadow-amber-500/5'
      } ${variant === 'compact' ? 'p-3' : 'p-4 sm:p-4.5'}`}
    >
      <div className="flex flex-col md:flex-row items-start md:items-center justify-between gap-3.5">
        
        {/* Left: Icon & Description */}
        <div className="flex items-start gap-3 min-w-0">
          <div
            className={`p-2.5 rounded-xl shrink-0 ${
              hasBreachedSla
                ? 'bg-rose-500 text-white shadow-md shadow-rose-500/20 animate-pulse'
                : 'bg-amber-500 text-white shadow-md shadow-amber-500/20'
            }`}
          >
            {hasBreachedSla ? <ShieldAlert className="w-5 h-5" /> : <Clock className="w-5 h-5" />}
          </div>

          <div className="space-y-1 min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <span
                className={`px-2 py-0.5 rounded-full text-[10px] font-black tracking-wide uppercase ${
                  hasBreachedSla
                    ? 'bg-rose-600 text-white shadow-xs'
                    : 'bg-amber-600 text-white shadow-xs'
                }`}
              >
                {hasBreachedSla ? '⚠️ 15-Min SLA Breached' : '⏱️ Pending Routing'}
              </span>

              <h3 className="text-sm sm:text-base font-extrabold tracking-tight text-slate-900">
                {hasBreachedSla
                  ? `${breachedCount} Lead${breachedCount > 1 ? 's' : ''} Left Unassigned Over 15 Minutes (${totalCount} Total in Queue)`
                  : `${totalCount} Unassigned Lead${totalCount > 1 ? 's' : ''} Pending Routing`}
              </h3>
            </div>

            <p className="text-xs text-slate-600 font-medium leading-relaxed">
              {hasBreachedSla ? (
                <>
                  <span className="font-bold text-rose-700">Urgent SLA Attention:</span> Oldest unassigned prospect has been waiting{' '}
                  <span className="font-black text-rose-900 underline decoration-rose-400">{maxWaitingMinutes} minutes</span> without an owner. Auto-assign now to protect conversion rates.
                </>
              ) : (
                <>
                  New leads are in the unassigned queue. The 15-minute auto-assignment SLA engine will assign any lead reaching 15m.
                </>
              )}
            </p>

            {/* Branch Distribution Chips */}
            {Object.keys(branchBreakdown).length > 0 && (
              <div className="flex flex-wrap items-center gap-1.5 pt-1">
                <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">Locations:</span>
                {Object.entries(branchBreakdown).map(([branchName, count]) => (
                  <span
                    key={branchName}
                    className="inline-flex items-center gap-1 text-[11px] font-semibold bg-white/80 border border-slate-200/80 px-2 py-0.5 rounded-lg text-slate-700"
                  >
                    <MapPin className="w-3 h-3 text-slate-400" />
                    <span>{branchName}:</span>
                    <span className="font-extrabold text-slate-900">{count}</span>
                  </span>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Right: Actions */}
        <div className="flex flex-wrap items-center gap-2 shrink-0 w-full md:w-auto justify-end">
          <button
            type="button"
            id="btn-auto-assign-15m-sla"
            onClick={handleRunAssignment}
            disabled={isProcessing}
            className={`px-3.5 py-2 rounded-xl text-xs font-black transition-all flex items-center justify-center gap-1.5 cursor-pointer shadow-sm active:scale-95 ${
              hasBreachedSla
                ? 'bg-rose-600 hover:bg-rose-700 text-white shadow-rose-600/25'
                : 'bg-amber-600 hover:bg-amber-700 text-white shadow-amber-600/25'
            } ${isProcessing ? 'opacity-70 cursor-not-allowed' : ''}`}
          >
            <Zap className={`w-3.5 h-3.5 ${isProcessing ? 'animate-spin' : ''}`} />
            <span>{isProcessing ? 'Assigning...' : '⚡ Auto-Assign 15m SLA'}</span>
          </button>

          <button
            type="button"
            id="btn-view-unassigned-leads-queue"
            onClick={handleNavigateToUnassigned}
            className="px-3.5 py-2 rounded-xl text-xs font-bold bg-white hover:bg-slate-50 border border-slate-300 text-slate-800 transition-all flex items-center justify-center gap-1.5 cursor-pointer shadow-2xs hover:border-slate-400 active:scale-95"
          >
            <span>Review Queue</span>
            <ArrowRight className="w-3.5 h-3.5 text-slate-500" />
          </button>
        </div>
      </div>

      {actionSuccessMsg && (
        <div className="mt-2.5 p-2 bg-emerald-50 border border-emerald-200 rounded-xl flex items-center gap-2 text-xs font-bold text-emerald-800 animate-in fade-in">
          <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
          <span>{actionSuccessMsg}</span>
        </div>
      )}
    </div>
  );
}

export default UnassignedLeadsAlertBanner;
