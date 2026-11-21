import React, { useState, useMemo } from 'react';
import { Calendar, ChevronLeft, ChevronRight, X, Clock, Check, Sparkles } from 'lucide-react';
import { Lead, Staff } from '../types';
import { isBookedLead } from '../leadRouting';
import { getCombinedSiteVisits } from '../pages/conversations/ConversationsPages';
import { isScheduledForTargetDate } from '../utils/dateUtils';
import { formatDateOnly } from '../utils/formatUtils';

export interface AgendaDateActivity {
  hasSiteVisit: boolean;
  hasFollowup: boolean;
  siteVisitCount: number;
  followupCount: number;
}

export function computeDateActivity(
  targetDate: Date,
  sourceLeads: Lead[],
  combinedVisits: any[],
  currentUser?: Staff,
  isAdmin: boolean = false,
  effectiveBranch?: string
): AgendaDateActivity {
  const uName = (currentUser?.name || '').toLowerCase();
  const uId = currentUser?.id;
  const isGlobalAdmin = isAdmin && (effectiveBranch === 'Head Office' || !effectiveBranch);

  // 1. Direct site visits scheduled from sourceLeads
  const leadVisits = sourceLeads.filter(l => {
    if (!l || isBookedLead(l)) return false;
    
    const isLeadAssigned = isGlobalAdmin || !uName || 
      (l.assignedTo && l.assignedTo.toLowerCase().includes(uName)) || 
      uName.includes((l.assignedTo || '').toLowerCase()) || 
      (l.siteVisitConductedByName && l.siteVisitConductedByName.toLowerCase().includes(uName)) ||
      l.assignedStaffId === uId || 
      l.siteVisitConductedBy === uId;

    if (!isLeadAssigned) return false;

    const scheduledVisitDate = 
      l.siteVisitScheduledAt ||
      l.followUpHistory?.find((f: any) => f.type === 'Site Visit' && f.status !== 'Cancelled')?.nextFollowUpDate || 
      l.visitHistory?.find((v: any) => v.status === 'Scheduled' || !v.status)?.date || 
      (l.status === 'Visit Scheduled' ? l.nextFollowUpDate : null);

    if (scheduledVisitDate && isScheduledForTargetDate(scheduledVisitDate, targetDate)) {
      return true;
    }

    if (l.siteVisitCompletedAt && isScheduledForTargetDate(l.siteVisitCompletedAt, targetDate)) {
      return true;
    }

    return false;
  });

  // 2. Extra scheduled site visits from getCombinedSiteVisits
  const extraVisits = (combinedVisits || []).filter(v => {
    if (!v || v.status === 'Booked') return false;
    const cleanId = (v.leadId || '').replace('#', '').trim().toLowerCase();
    const cleanName = (v.leadName || '').trim().toLowerCase();
    const isLeadBooked = sourceLeads.some(l => {
      const lId = (l.id || (l as any).displayId || '').replace('#', '').trim().toLowerCase();
      const lName = (l.name || '').trim().toLowerCase();
      return (lId === cleanId || lName === cleanName) && isBookedLead(l);
    });
    if (isLeadBooked) return false;

    const vDate = v.scheduledOn || v.date;
    if (!isScheduledForTargetDate(vDate, targetDate)) return false;
    if (isGlobalAdmin) return true;

    const init = (v.initiatedBy || '').toLowerCase();
    const owner = (v.activityOwner || '').toLowerCase();
    const cond = (v.conductedBy || '').toLowerCase();
    if (uName && (init.includes(uName) || owner.includes(uName) || cond.includes(uName))) return true;
    return false;
  });

  // Deduplicate site visits
  const visitKeySet = new Set<string>();
  leadVisits.forEach(l => visitKeySet.add((l.name || l.id).toLowerCase().trim()));
  extraVisits.forEach(v => visitKeySet.add((v.leadName || v.leadId || '').toLowerCase().trim()));
  const siteVisitCount = visitKeySet.size;

  // 3. Followups from sourceLeads
  let followupCount = 0;
  const seenLeadIds = new Set<string>();

  sourceLeads.forEach(l => {
    if (!l || seenLeadIds.has(l.id) || isBookedLead(l)) return;

    const isLeadAssigned = isGlobalAdmin || !uName || 
      (l.assignedTo && l.assignedTo.toLowerCase().includes(uName)) || 
      uName.includes((l.assignedTo || '').toLowerCase()) || 
      l.assignedStaffId === uId;

    if (!isLeadAssigned) return;

    let scheduledTime: string | null = null;

    if (l.nextFollowUpDate && isScheduledForTargetDate(l.nextFollowUpDate, targetDate)) {
      scheduledTime = l.nextFollowUpDate;
    }

    if (!scheduledTime && l.followUpHistory && Array.isArray(l.followUpHistory)) {
      const pendingFup = l.followUpHistory.find((f: any) => {
        const dt = f.nextFollowUpDate || f.scheduledTime || f.targetTimestamp || f.date;
        const isPending = f.status !== 'Conducted' && f.status !== 'Completed' && f.status !== 'Did Not Respond' && f.status !== 'Cancelled';
        return dt && isScheduledForTargetDate(dt, targetDate) && isPending;
      });

      if (pendingFup) {
        scheduledTime = pendingFup.nextFollowUpDate || pendingFup.scheduledTime || pendingFup.date || 'Scheduled';
      }
    }

    if (!scheduledTime && l.lastFollowUp) {
      const dt = (l.lastFollowUp as any).nextFollowUpDate || (l.lastFollowUp as any).scheduledTime;
      if (dt && isScheduledForTargetDate(dt, targetDate)) {
        scheduledTime = dt;
      }
    }

    if (scheduledTime) {
      seenLeadIds.add(l.id);
      followupCount++;
    }
  });

  return {
    hasSiteVisit: siteVisitCount > 0,
    hasFollowup: followupCount > 0,
    siteVisitCount,
    followupCount
  };
}

export interface AgendaCalendarPickerProps {
  selectedDate: Date;
  onSelectDate: (date: Date, ymdString: string) => void;
  onClose: () => void;
  sourceLeads: Lead[];
  currentUser?: Staff;
  isAdmin?: boolean;
  effectiveBranch?: string;
  presetOption?: 'Today' | 'Tomorrow' | 'Yesterday' | 'Custom';
  onSelectPreset?: (preset: 'Yesterday' | 'Today' | 'Tomorrow') => void;
}

export default function AgendaCalendarPicker({
  selectedDate,
  onSelectDate,
  onClose,
  sourceLeads,
  currentUser,
  isAdmin = false,
  effectiveBranch,
  presetOption = 'Today',
  onSelectPreset,
}: AgendaCalendarPickerProps) {
  const containerRef = React.useRef<HTMLDivElement>(null);

  // Close when clicking outside
  React.useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        onClose();
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, [onClose]);

  // Calendar month navigation state (defaults to month of selectedDate)
  const [viewDate, setViewDate] = useState<Date>(() => new Date(selectedDate.getFullYear(), selectedDate.getMonth(), 1));

  const combinedVisits = useMemo(() => {
    try {
      return getCombinedSiteVisits();
    } catch {
      return [];
    }
  }, []);

  const today = useMemo(() => new Date(), []);

  // Format date helper: YYYY-MM-DD
  const formatYMD = (d: Date) => {
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${y}-${m}-${day}`;
  };

  const isSameDay = (d1: Date, d2: Date) => {
    return (
      d1.getFullYear() === d2.getFullYear() &&
      d1.getMonth() === d2.getMonth() &&
      d1.getDate() === d2.getDate()
    );
  };

  const monthYearLabel = useMemo(() => {
    return viewDate.toLocaleDateString('en-US', { month: 'long', year: 'numeric' });
  }, [viewDate]);

  const handlePrevMonth = () => {
    setViewDate(prev => new Date(prev.getFullYear(), prev.getMonth() - 1, 1));
  };

  const handleNextMonth = () => {
    setViewDate(prev => new Date(prev.getFullYear(), prev.getMonth() + 1, 1));
  };

  const handleJumpToToday = () => {
    const now = new Date();
    setViewDate(new Date(now.getFullYear(), now.getMonth(), 1));
    if (onSelectPreset) {
      onSelectPreset('Today');
    } else {
      onSelectDate(now, formatYMD(now));
    }
  };

  // Generate calendar grid cells (42 cells: 6 weeks)
  const calendarCells = useMemo(() => {
    const year = viewDate.getFullYear();
    const month = viewDate.getMonth();

    const firstDayIndex = new Date(year, month, 1).getDay(); // 0: Sun ... 6: Sat
    const daysInMonth = new Date(year, month + 1, 0).getDate();
    const daysInPrevMonth = new Date(year, month, 0).getDate();

    const cells: Array<{
      date: Date;
      ymd: string;
      isCurrentMonth: boolean;
      dayNum: number;
    }> = [];

    // Prev month padding
    for (let i = firstDayIndex - 1; i >= 0; i--) {
      const d = new Date(year, month - 1, daysInPrevMonth - i);
      cells.push({
        date: d,
        ymd: formatYMD(d),
        isCurrentMonth: false,
        dayNum: daysInPrevMonth - i
      });
    }

    // Current month days
    for (let day = 1; day <= daysInMonth; day++) {
      const d = new Date(year, month, day);
      cells.push({
        date: d,
        ymd: formatYMD(d),
        isCurrentMonth: true,
        dayNum: day
      });
    }

    // Next month padding to fill grid (35 or 42 cells)
    const remaining = (cells.length > 35 ? 42 : 35) - cells.length;
    for (let day = 1; day <= remaining; day++) {
      const d = new Date(year, month + 1, day);
      cells.push({
        date: d,
        ymd: formatYMD(d),
        isCurrentMonth: false,
        dayNum: day
      });
    }

    return cells;
  }, [viewDate]);

  // Compute activity for all cells in the current view
  const activityMap = useMemo(() => {
    const map = new Map<string, AgendaDateActivity>();
    calendarCells.forEach(cell => {
      const act = computeDateActivity(cell.date, sourceLeads, combinedVisits, currentUser, isAdmin, effectiveBranch);
      map.set(cell.ymd, act);
    });
    return map;
  }, [calendarCells, sourceLeads, combinedVisits, currentUser, isAdmin, effectiveBranch]);

  // Selected date's activity
  const selectedYMD = formatYMD(selectedDate);
  const selectedActivity = activityMap.get(selectedYMD) || computeDateActivity(selectedDate, sourceLeads, combinedVisits, currentUser, isAdmin, effectiveBranch);

  return (
    <div ref={containerRef} className="w-[316px] sm:w-[328px] bg-white border border-slate-200/90 rounded-2xl shadow-2xl p-3.5 space-y-3 animate-in fade-in zoom-in-95 duration-150 font-sans select-none text-xs">
      
      {/* Top Header with Title and Close Button */}
      <div className="flex items-center justify-between pb-2 border-b border-slate-100">
        <div className="flex items-center gap-1.5 font-black text-slate-800 uppercase text-[10.5px] tracking-wider">
          <span className="p-1 rounded-lg bg-[#00AFD1]/10 text-[#00AFD1]">
            <Calendar className="w-3.5 h-3.5" />
          </span>
          <span>Agenda Date Filter</span>
        </div>
        <button
          type="button"
          onClick={onClose}
          className="p-1 text-slate-400 hover:text-slate-700 hover:bg-slate-100 rounded-lg font-bold text-xs transition-colors cursor-pointer"
          title="Close Calendar"
        >
          <X className="w-3.5 h-3.5" />
        </button>
      </div>

      {/* Quick Presets Row */}
      <div className="grid grid-cols-3 gap-1.5">
        {(['Yesterday', 'Today', 'Tomorrow'] as const).map(opt => {
          const isPresetActive = presetOption === opt;
          return (
            <button
              key={opt}
              type="button"
              onClick={() => {
                if (onSelectPreset) {
                  onSelectPreset(opt);
                }
                // Also align the calendar view month
                const now = new Date();
                if (opt === 'Tomorrow') now.setDate(now.getDate() + 1);
                if (opt === 'Yesterday') now.setDate(now.getDate() - 1);
                setViewDate(new Date(now.getFullYear(), now.getMonth(), 1));
                onSelectDate(now, formatYMD(now));
              }}
              className={`py-1.5 px-2 rounded-xl text-center font-extrabold text-[11px] transition-all cursor-pointer ${
                isPresetActive
                  ? 'bg-[#00AFD1] text-white shadow-xs'
                  : 'bg-slate-50 text-slate-700 hover:bg-slate-100 border border-slate-200'
              }`}
            >
              {opt}
            </button>
          );
        })}
      </div>

      {/* Calendar Month & Navigation */}
      <div className="bg-slate-50/80 rounded-xl p-2 border border-slate-100 space-y-2">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-1">
            <span className="font-extrabold text-slate-800 text-xs tracking-tight">
              {monthYearLabel}
            </span>
            <button
              type="button"
              onClick={handleJumpToToday}
              className="text-[9.5px] font-bold text-[#00AFD1] hover:underline px-1.5 py-0.5 rounded-md hover:bg-[#00AFD1]/10 transition-colors"
              title="Jump to current month"
            >
              Today
            </button>
          </div>
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={handlePrevMonth}
              className="p-1 hover:bg-white rounded-lg border border-transparent hover:border-slate-200 text-slate-600 hover:text-slate-900 transition-colors cursor-pointer shadow-2xs"
              title="Previous Month"
            >
              <ChevronLeft className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={handleNextMonth}
              className="p-1 hover:bg-white rounded-lg border border-transparent hover:border-slate-200 text-slate-600 hover:text-slate-900 transition-colors cursor-pointer shadow-2xs"
              title="Next Month"
            >
              <ChevronRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        {/* Days of Week Header */}
        <div className="grid grid-cols-7 gap-1 text-center">
          {['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'].map((day, idx) => (
            <span
              key={idx}
              className={`text-[9.5px] font-black uppercase tracking-wider ${
                idx === 0 || idx === 6 ? 'text-rose-400' : 'text-slate-400'
              }`}
            >
              {day}
            </span>
          ))}
        </div>

        {/* Calendar Days Grid */}
        <div className="grid grid-cols-7 gap-1">
          {calendarCells.map((cell) => {
            const isSelected = isSameDay(cell.date, selectedDate);
            const isCurrentToday = isSameDay(cell.date, today);
            const act = activityMap.get(cell.ymd) || {
              hasSiteVisit: false,
              hasFollowup: false,
              siteVisitCount: 0,
              followupCount: 0
            };

            const hasSV = act.hasSiteVisit;
            const hasFUP = act.hasFollowup;
            const hasBoth = hasSV && hasFUP;

            // Determine shade color classes:
            // Shade 1: Follow-up (Soft Warm Amber/Peach)
            // Shade 2: Site Visit (Soft Rich Purple/Lavender)
            // Dual: Both (Two-tone split gradient)
            let colorClasses = 'text-slate-700 hover:bg-white';
            if (hasBoth) {
              colorClasses = 'bg-gradient-to-br from-purple-100 via-indigo-50 to-amber-100 border border-indigo-300/80 text-slate-900 font-black shadow-2xs';
            } else if (hasSV) {
              colorClasses = 'bg-purple-100 text-purple-950 border border-purple-300 font-black hover:bg-purple-200/90 shadow-2xs';
            } else if (hasFUP) {
              colorClasses = 'bg-amber-100 text-amber-950 border border-amber-300 font-black hover:bg-amber-200/90 shadow-2xs';
            } else if (!cell.isCurrentMonth) {
              colorClasses = 'text-slate-300 hover:bg-white/60';
            }

            // Selection ring
            const selectedClasses = isSelected
              ? 'ring-2 ring-[#00AFD1] ring-offset-1 font-black shadow-sm ' + (!hasSV && !hasFUP ? 'bg-[#00AFD1] text-white border-transparent' : '')
              : '';

            // Tooltip title
            const tooltipTitle = `${cell.date.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' })}${
              hasSV || hasFUP
                ? ` • ${act.siteVisitCount} Site Visit${act.siteVisitCount === 1 ? '' : 's'}, ${act.followupCount} Follow-up${act.followupCount === 1 ? '' : 's'}`
                : ''
            }`;

            return (
              <button
                key={cell.ymd}
                type="button"
                onClick={() => {
                  onSelectDate(cell.date, cell.ymd);
                  // If outside current month, advance month view
                  if (!cell.isCurrentMonth) {
                    setViewDate(new Date(cell.date.getFullYear(), cell.date.getMonth(), 1));
                  }
                }}
                title={tooltipTitle}
                className={`relative h-8 rounded-lg flex flex-col items-center justify-center transition-all cursor-pointer ${colorClasses} ${selectedClasses}`}
              >
                <span className={`text-[11px] leading-tight ${isSelected && !hasSV && !hasFUP ? 'text-white font-black' : ''}`}>
                  {cell.dayNum}
                </span>

                {/* Activity Dots */}
                <div className="flex items-center justify-center gap-0.5 mt-0.5">
                  {hasBoth ? (
                    <>
                      <span className="w-1.5 h-1.5 rounded-full bg-purple-600 ring-1 ring-white" title="Site Visit" />
                      <span className="w-1.5 h-1.5 rounded-full bg-amber-500 ring-1 ring-white" title="Follow-up" />
                    </>
                  ) : hasSV ? (
                    <span className="w-1.5 h-1.5 rounded-full bg-purple-600 ring-1 ring-white" title="Site Visit" />
                  ) : hasFUP ? (
                    <span className="w-1.5 h-1.5 rounded-full bg-amber-500 ring-1 ring-white" title="Follow-up" />
                  ) : isCurrentToday ? (
                    <span className="w-1 h-1 rounded-full bg-[#00AFD1]" title="Today" />
                  ) : null}
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* Selected Date Activity Badge */}
      <div className="bg-slate-50 border border-slate-200/80 rounded-xl px-2.5 py-1.5 flex items-center justify-between text-[10.5px]">
        <span className="font-bold text-slate-700">
          {formatDateOnly(selectedDate)}
        </span>
        <div className="flex items-center gap-2">
          {selectedActivity.hasSiteVisit && (
            <span className="px-1.5 py-0.5 rounded-md bg-purple-100 text-purple-900 border border-purple-200 font-extrabold text-[9.5px]">
              {selectedActivity.siteVisitCount} SV
            </span>
          )}
          {selectedActivity.hasFollowup && (
            <span className="px-1.5 py-0.5 rounded-md bg-amber-100 text-amber-900 border border-amber-200 font-extrabold text-[9.5px]">
              {selectedActivity.followupCount} FUP
            </span>
          )}
          {!selectedActivity.hasSiteVisit && !selectedActivity.hasFollowup && (
            <span className="text-slate-400 font-medium">No tasks</span>
          )}
        </div>
      </div>

      {/* 2 Color Shades Legend */}
      <div className="pt-2 border-t border-slate-100 flex items-center justify-between text-[10px] font-bold px-1 text-slate-600">
        <div className="flex items-center gap-1.5">
          <span className="w-2.5 h-2.5 rounded-full bg-purple-600 shadow-2xs"></span>
          <span className="text-purple-900">Site Visit (Shade 1)</span>
        </div>
        <div className="flex items-center gap-1.5">
          <span className="w-2.5 h-2.5 rounded-full bg-amber-500 shadow-2xs"></span>
          <span className="text-amber-900">Follow-up (Shade 2)</span>
        </div>
        <div className="flex items-center gap-1">
          <span className="flex -space-x-1">
            <span className="w-2 h-2 rounded-full bg-purple-600"></span>
            <span className="w-2 h-2 rounded-full bg-amber-500"></span>
          </span>
          <span className="text-slate-700">Both</span>
        </div>
      </div>

      {/* Close / Done Action Button */}
      <div className="pt-1">
        <button
          type="button"
          onClick={onClose}
          className="w-full py-1.5 bg-slate-900 hover:bg-slate-800 text-white rounded-xl text-xs font-bold transition-colors cursor-pointer shadow-xs"
        >
          Apply Date
        </button>
      </div>

    </div>
  );
}
