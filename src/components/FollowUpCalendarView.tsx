import React, { useState, useMemo } from 'react';
import { formatDateOnly, formatTimeOnly } from '../utils/formatUtils';
import { FollowUpSchedule, Lead, Staff } from '../types';
import { isLeadBookedOrTerminalForFollowUp } from '../utils/followUpNotificationUtils';
import { 
  Calendar, 
  Clock, 
  Plus, 
  X, 
  ChevronRight, 
  ChevronLeft,
  MoreVertical, 
  Filter, 
  MessageSquare, 
  Mail, 
  Phone, 
  MapPin, 
  Activity, 
  CheckCircle,
  Eye
} from 'lucide-react';

interface FollowUpCalendarViewProps {
  followUps: FollowUpSchedule[];
  leads: Lead[];
  allStaff: Staff[];
  currentUser: Staff;
  onAddFollowUp: (fup: Omit<FollowUpSchedule, 'id'>) => void;
  onUpdateFollowUpStatus?: (fupId: string, status: 'Pending' | 'Completed' | 'Missed') => void;
  onCompleteFollowUp: (fupId: string, leadId: string, outcomeNotes: string) => void;
}

export default function FollowUpCalendarView({
  followUps,
  leads,
  allStaff,
  currentUser,
  onAddFollowUp,
  onUpdateFollowUpStatus,
  onCompleteFollowUp,
}: FollowUpCalendarViewProps) {
  
  // Sell.do style active activity menu selection tab
  const [activeActivityTab, setActiveActivityTab] = useState<'Calls' | 'Emails' | 'Site Visits' | 'Followups' | 'Whatsapps'>('Followups');
  const [isScheduleModalOpen, setIsScheduleModalOpen] = useState(false);
  const [outcomeModalFup, setOutcomeModalFup] = useState<FollowUpSchedule | null>(null);
  const [selectedOutcome, setSelectedOutcome] = useState(''); // No default - required before save
  const [outcomeNotes, setOutcomeNotes] = useState('');
  
  const [scheduleForm, setScheduleForm] = useState({
    leadId: leads[0]?.id || '',
    dateTime: new Date(Date.now() + 86400000).toISOString().slice(0, 16),
    notes: '',
    executiveId: currentUser.id
  });

  // Extract dynamic activity items from the leads database to keep it fully real-time
  const callActivities = useMemo(() => {
    const list: any[] = [];
    leads.forEach(lead => {
      if (lead.changeLogs) {
        lead.changeLogs.forEach(log => {
          if (log.action.toLowerCase().includes('call') || log.action.toLowerCase().includes('phone')) {
            list.push({
              id: log.id,
              leadName: lead.name,
              type: 'Call',
              status: log.action.toLowerCase().includes('missed') ? 'Missed' : 'Conducted',
              owner: log.user,
              scheduledOn: log.timestamp,
              createdAt: log.timestamp,
              conductedOn: log.timestamp
            });
          }
        });
      }
    });
    return list;
  }, [leads]);

  const emailActivities = useMemo(() => {
    const list: any[] = [];
    leads.forEach(lead => {
      if (lead.changeLogs) {
        lead.changeLogs.forEach(log => {
          if (log.action.toLowerCase().includes('email') || log.action.toLowerCase().includes('mail')) {
            list.push({
              id: log.id,
              leadName: lead.name,
              type: 'Email',
              status: 'Conducted',
              owner: log.user,
              scheduledOn: log.timestamp,
              createdAt: log.timestamp,
              conductedOn: log.timestamp
            });
          }
        });
      }
    });
    return list;
  }, [leads]);

  const siteVisitActivities = useMemo(() => {
    const list: any[] = [];
    leads.forEach(lead => {
      if (lead.visitHistory) {
        lead.visitHistory.forEach((visit, idx) => {
          list.push({
            id: `visit_${lead.id}_${idx}`,
            leadName: lead.name,
            type: 'Site Visit',
            status: visit.status === 'Completed' ? 'Conducted' : 'Scheduled',
            owner: allStaff.find(s => s.id === lead.assignedStaffId)?.name || 'Unassigned',
            scheduledOn: visit.date,
            createdAt: lead.createdDate,
            conductedOn: visit.status === 'Completed' ? visit.date : '-'
          });
        });
      }
    });
    return list;
  }, [leads, allStaff]);

  const whatsappActivities = useMemo(() => {
    const list: any[] = [];
    leads.forEach(lead => {
      if (lead.changeLogs) {
        lead.changeLogs.forEach(log => {
          if (log.action.toLowerCase().includes('whatsapp') || log.action.toLowerCase().includes('chat')) {
            list.push({
              id: log.id,
              leadName: lead.name,
              type: 'WhatsApp',
              status: 'Conducted',
              owner: log.user,
              scheduledOn: log.timestamp,
              createdAt: log.timestamp,
              conductedOn: log.timestamp
            });
          }
        });
      }
    });
    return list;
  }, [leads]);

  const schedulableLeads = useMemo(
    () => leads.filter(l => !isLeadBookedOrTerminalForFollowUp(l)),
    [leads]
  );

  // Handle scheduled followup callbacks
  const followupActivities = useMemo(() => {
    return followUps
      .filter(fup => {
        const matchedLead = leads.find(
          l => l.id === fup.leadId || (fup.leadPhone && l.phone === fup.leadPhone)
        );
        if (matchedLead && isLeadBookedOrTerminalForFollowUp(matchedLead)) {
          return false;
        }
        return !isLeadBookedOrTerminalForFollowUp({ status: (fup as any).leadStatus || (fup as any).stage });
      })
      .map(fup => {
      const execName = allStaff.find(s => s.id === fup.executiveId)?.name || 'Unassigned';
      return {
        id: fup.id,
        leadName: fup.leadName,
        type: 'Call',
        status: fup.status === 'Completed' ? 'Conducted' : fup.status === 'Missed' ? 'Missed' : 'Pending',
        owner: execName,
        scheduledOn: fup.dateTime,
        createdAt: fup.dateTime, // fallback created at
        conductedOn: fup.status === 'Completed' ? fup.dateTime : '-',
        rawFup: fup
      };
    });
  }, [followUps, leads, allStaff]);

  // Determine active dataset to show in table
  const activeDataset = useMemo(() => {
    switch (activeActivityTab) {
      case 'Calls': return callActivities;
      case 'Emails': return emailActivities;
      case 'Site Visits': return siteVisitActivities;
      case 'Whatsapps': return whatsappActivities;
      case 'Followups': default: return followupActivities;
    }
  }, [activeActivityTab, callActivities, emailActivities, siteVisitActivities, whatsappActivities, followupActivities]);

  // Handle callback submit
  const handleScheduleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const selectedLeadObj = leads.find(l => l.id === scheduleForm.leadId);
    if (!selectedLeadObj) {
      alert('Please select a valid Lead.');
      return;
    }
    if (isLeadBookedOrTerminalForFollowUp(selectedLeadObj)) {
      alert(`Lead "${selectedLeadObj.name}" is in "${selectedLeadObj.status}" stage and cannot have new follow-ups scheduled.`);
      return;
    }

    onAddFollowUp({
      leadId: selectedLeadObj.id,
      leadName: selectedLeadObj.name,
      leadPhone: selectedLeadObj.phone,
      dateTime: scheduleForm.dateTime,
      notes: scheduleForm.notes,
      status: 'Pending',
      executiveId: selectedLeadObj.assignedStaffId || currentUser.id
    });

    setIsScheduleModalOpen(false);
    setScheduleForm({
      leadId: leads[0]?.id || '',
      dateTime: new Date(Date.now() + 86400000).toISOString().slice(0, 16),
      notes: '',
      executiveId: currentUser.id
    });
  };

  // Handle marking outcome complete
  const handleOutcomeSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!outcomeModalFup) return;
    if (!selectedOutcome) {
      alert('Call outcome is required. Please select a Call Outcome button before submitting.');
      return;
    }
    const finalNotes = outcomeNotes.trim() ? `[${selectedOutcome}] ${outcomeNotes.trim()}` : `[${selectedOutcome}] Follow-up marked complete`;
    onCompleteFollowUp(outcomeModalFup.id, outcomeModalFup.leadId, finalNotes);
    setOutcomeModalFup(null);
    setSelectedOutcome('');
    setOutcomeNotes('');
  };

  // Helper date formatter
  const formatActivityDate = (dateStr: string) => {
    if (!dateStr || dateStr === '-') return { date: '-', time: '', created: '' };
    try {
      const d = new Date(dateStr);
      if (isNaN(d.getTime())) return { date: dateStr, time: '', created: '' };
      
      const optionsDate: Intl.DateTimeFormatOptions = { month: 'short', day: 'numeric', year: 'numeric' };
      const optionsTime: Intl.DateTimeFormatOptions = { hour: 'numeric', minute: '2-digit', hour12: true };
      
      // Calculate created date (mocked at 3 days before scheduled)
      const createdDate = new Date(d.getTime() - 3 * 86400000);
      
      return {
        date: formatDateOnly(d),
        time: `at ${formatTimeOnly(d)}`,
        created: `Created At: ${formatDateOnly(createdDate)}`
      };
    } catch (e) {
      return { date: dateStr, time: '', created: '' };
    }
  };

  return (
    <div className="space-y-6 animate-in fade-in duration-200">
      
      {/* Top Header Card */}
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 bg-white p-5 rounded-2xl border border-slate-200 shadow-xs">
        <div>
          <h2 className="text-xl font-bold text-slate-900 flex items-center gap-2">
            <Activity className="w-5 h-5 text-emerald-600" />
            Conversations & Activities
          </h2>
          <p className="text-xs text-slate-500 mt-1">
            Monitor telecalling calls, site visits schedules, email triggers, and WhatsApp logs.
          </p>
        </div>
        <button
          onClick={() => setIsScheduleModalOpen(true)}
          className="flex items-center gap-2 text-xs font-bold bg-[#6366f1] hover:bg-[#5558e6] text-white px-4 py-2.5 rounded-xl transition-all cursor-pointer shadow-md shadow-indigo-600/10"
        >
          <Plus className="w-4 h-4" /> Schedule Callback
        </button>
      </div>

      {/* Main Grid View */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        
        {/* LEFT COLUMN: Sub-Sidebar (3 Columns) */}
        <div className="lg:col-span-3 bg-white text-slate-700 rounded-2xl p-4 shadow-xs border border-slate-200 space-y-6">
          <div className="space-y-2">
            <h4 className="text-[10px] font-black text-slate-400 uppercase tracking-widest border-b border-slate-100 pb-1.5">
              CONVERSATIONS
            </h4>
            <div className="space-y-1">
              {[
                { id: 'Calls', label: 'Calls', count: callActivities.length },
                { id: 'Emails', label: 'Emails', count: emailActivities.length },
                { id: 'Site Visits', label: 'Site Visits', count: siteVisitActivities.length },
                { id: 'Followups', label: 'Followups', count: followupActivities.length },
                { id: 'Whatsapps', label: 'Whatsapps', count: whatsappActivities.length }
              ].map(tab => {
                const isActive = activeActivityTab === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setActiveActivityTab(tab.id as any)}
                    className={`w-full text-left py-2 px-3 rounded-lg hover:bg-slate-50 font-bold transition-all flex items-center justify-between text-xs cursor-pointer ${
                      isActive ? 'bg-indigo-50 text-[#6366f1] border-l-2 border-[#6366f1]' : 'text-slate-605'
                    }`}
                  >
                    <span>{tab.label}</span>
                    <span className="bg-slate-100 text-slate-500 text-[8px] font-mono px-1.5 py-0.5 rounded border border-slate-200 font-bold">
                      {tab.count}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {/* RIGHT COLUMN: Table Area (9 Columns) */}
        <div className="lg:col-span-9 space-y-4">
          
          {/* Table Filters Bar */}
          <div className="bg-white border border-slate-200 p-4 rounded-xl flex items-center justify-between shadow-xs">
            <div className="flex items-center gap-2">
              <span className="text-[11px] font-bold text-slate-500 uppercase tracking-wider">Filtered View:</span>
              <span className="px-2.5 py-1 bg-slate-50 border border-slate-200 rounded-lg text-xs font-bold text-slate-700">
                {activeActivityTab} List ({activeDataset.length})
              </span>
            </div>

            <div className="flex items-center gap-2">
              {/* Funnel Filter Badge */}
              <div className="relative p-2 border border-slate-200 rounded-xl bg-slate-50 text-slate-500 flex items-center justify-center cursor-pointer hover:bg-slate-100 transition-colors" title="Filter options">
                <Filter className="w-3.5 h-3.5" />
                <span className="absolute -top-1.5 -right-1.5 bg-[#6366f1] text-white text-[8px] font-black w-4.5 h-4.5 rounded-full flex items-center justify-center border border-white">
                  1
                </span>
              </div>
            </div>
          </div>

          {/* Activities Table */}
          <div className="w-full bg-white border border-slate-200 rounded-2xl overflow-hidden shadow-xs">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse min-w-[800px] text-xs">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 text-[10px] font-bold text-slate-400 uppercase tracking-wider">
                    <th className="px-5 py-4">LEAD NAME</th>
                    <th className="px-5 py-4">FOLLOWUP TYPE</th>
                    <th className="px-5 py-4">STATUS</th>
                    <th className="px-5 py-4">ACTIVITY OWNER</th>
                    <th className="px-5 py-4">SCHEDULED ON</th>
                    <th className="px-5 py-4">CONDUCTED ON</th>
                    <th className="px-5 py-4 text-right">ACTIONS</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {activeDataset.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="px-5 py-12 text-center text-xs text-slate-500 font-medium">
                        No conversations logged yet for this category.
                      </td>
                    </tr>
                  ) : (
                    activeDataset.map((act) => {
                      const schedTime = formatActivityDate(act.scheduledOn);
                      const condTime = formatActivityDate(act.conductedOn);

                      return (
                        <tr key={act.id} className="hover:bg-slate-50/80 transition-colors">
                          
                          {/* Column 1: Lead name */}
                          <td className="px-5 py-4">
                            <span className="font-bold text-slate-900 hover:text-[#6366f1] transition-colors">
                              {act.leadName}
                            </span>
                          </td>

                          {/* Column 2: Followup type */}
                          <td className="px-5 py-4 text-slate-600 font-semibold">
                            {act.type}
                          </td>

                          {/* Column 3: Status */}
                          <td className="px-5 py-4">
                            <span className={`inline-flex px-2 py-0.5 rounded text-[10px] font-bold ${
                              act.status === 'Conducted'
                                ? 'bg-emerald-50 text-emerald-800 border border-emerald-100'
                                : act.status === 'Missed'
                                ? 'bg-rose-50 text-rose-800 border border-rose-100'
                                : 'bg-amber-50 text-amber-800 border border-amber-100'
                            }`}>
                              {act.status}
                            </span>
                          </td>

                          {/* Column 4: Activity owner */}
                          <td className="px-5 py-4 text-slate-700 font-semibold">
                            {act.owner}
                          </td>

                          {/* Column 5: Scheduled on */}
                          <td className="px-5 py-4">
                            <div>
                              <span className="text-slate-800 font-medium block">
                                {schedTime.date}
                              </span>
                              {schedTime.time && (
                                <span className="text-[10px] text-slate-400 font-semibold block mt-0.5">
                                  {schedTime.time}
                                </span>
                              )}
                              {schedTime.created && (
                                <span className="text-[10px] text-slate-600 font-bold block mt-1 font-mono">
                                  {schedTime.created}
                                </span>
                              )}
                            </div>
                          </td>

                          {/* Column 6: Conducted on */}
                          <td className="px-5 py-4">
                            {act.conductedOn === '-' ? (
                              <span className="text-slate-400 font-semibold">-</span>
                            ) : (
                              <div>
                                <span className="text-slate-800 font-medium block">
                                  {condTime.date}
                                </span>
                                {condTime.time && (
                                  <span className="text-[10px] text-slate-400 font-semibold block mt-0.5">
                                    {condTime.time}
                                  </span>
                                )}
                              </div>
                            )}
                          </td>

                          {/* Column 7: Actions */}
                          <td className="px-5 py-4 text-right" onClick={(e) => e.stopPropagation()}>
                            <div className="flex justify-end gap-1.5">
                              {act.status === 'Pending' && act.rawFup && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    setSelectedOutcome('');
                                    setOutcomeNotes('');
                                    setOutcomeModalFup(act.rawFup);
                                  }}
                                  className="p-1 text-emerald-600 hover:text-emerald-700 hover:bg-emerald-50 rounded-lg cursor-pointer"
                                  title="Mark as Conducted"
                                >
                                  <CheckCircle className="w-4 h-4" />
                                </button>
                              )}
                              <button
                                type="button"
                                className="p-1.5 text-slate-400 hover:text-slate-700 rounded-lg hover:bg-slate-100 cursor-pointer"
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
          </div>

        </div>

      </div>

      {/* Outcome Complete Modal */}
      {outcomeModalFup && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white border border-slate-200 rounded-2xl w-full max-w-md p-6 space-y-4 shadow-xl">
            <div className="flex justify-between items-center pb-2 border-b border-slate-100">
              <h3 className="text-sm font-black text-slate-900">Record Followup Outcome Notes</h3>
              <button onClick={() => setOutcomeModalFup(null)} className="p-1 text-slate-400 hover:text-slate-750">
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleOutcomeSubmit} className="space-y-4">
              {/* Call Outcome - Large One-Tap Buttons */}
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <label className="text-[11px] text-slate-700 font-black uppercase tracking-wider block">
                    Call Outcome <span className="text-rose-500 font-bold">* (Required)</span>
                  </label>
                  {!selectedOutcome ? (
                    <span className="text-[10px] font-bold text-slate-700 bg-slate-100 px-2 py-0.5 rounded-md border border-slate-300">
                      Tap an outcome to select
                    </span>
                  ) : (
                    <span className="text-[10px] font-bold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded-md border border-emerald-300 flex items-center gap-1">
                      ✓ Selected: {selectedOutcome}
                    </span>
                  )}
                </div>

                <div className="grid grid-cols-2 gap-2.5">
                  {[
                    { id: 'Connected & Discussed', label: 'Connected', icon: '✅', desc: 'Direct conversation', color: 'border-emerald-500 bg-emerald-50 text-emerald-950 ring-emerald-400' },
                    { id: 'Scheduled Next Followup', label: 'Rescheduled', icon: '📅', desc: 'Agreed callback', color: 'border-purple-500 bg-purple-50 text-purple-950 ring-purple-400' },
                    { id: 'Site Visit Fixed', label: 'Site Visit Fixed', icon: '🚗', desc: 'Visit confirmed', color: 'border-blue-500 bg-blue-50 text-blue-950 ring-blue-400' },
                    { id: 'Call Not Picked Up / Ringing', label: 'Ringing / No Answer', icon: '🔔', desc: 'Rang, no pickup', color: 'border-amber-500 bg-amber-50 text-amber-950 ring-amber-400' },
                    { id: 'Busy / Call Rejected', label: 'Busy / Rejected', icon: '🚫', desc: 'Line busy / declined', color: 'border-orange-500 bg-orange-50 text-orange-950 ring-orange-400' },
                    { id: 'Switched Off / Not Reachable', label: 'Switched Off / OOA', icon: '❌', desc: 'Phone switched off', color: 'border-rose-500 bg-rose-50 text-rose-950 ring-rose-400' },
                  ].map(item => {
                    const isSelected = selectedOutcome === item.id;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => setSelectedOutcome(item.id)}
                        className={`p-3 rounded-2xl border-2 flex flex-col items-center justify-center text-center gap-1 transition-all cursor-pointer font-bold active:scale-95 shadow-2xs ${
                          isSelected
                            ? `${item.color} ring-4 shadow-md scale-[1.02] border-2`
                            : 'bg-white border-slate-200 text-slate-700 hover:border-indigo-300 hover:bg-slate-50'
                        }`}
                      >
                        <span className="text-xl">{item.icon}</span>
                        <span className="text-xs font-black leading-tight">{item.label}</span>
                        <span className="text-[10px] font-medium opacity-70">{item.desc}</span>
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

              <div className="space-y-1.5">
                <label className="text-[10px] text-slate-400 font-bold uppercase tracking-wider block">Discussion Notes (Optional)</label>
                <textarea
                  rows={3}
                  placeholder="e.g. Spoke to client, visit rescheduled to next Sunday..."
                  value={outcomeNotes}
                  onChange={(e) => setOutcomeNotes(e.target.value)}
                  className="w-full text-xs rounded-xl bg-slate-50 border border-slate-200 p-3 focus:outline-none focus:border-[#6366f1] font-medium"
                />
              </div>

              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setOutcomeModalFup(null);
                    setSelectedOutcome('');
                  }}
                  className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold rounded-xl cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={!selectedOutcome}
                  className={`px-5 py-2.5 text-xs font-bold rounded-xl transition-all shadow-md ${
                    selectedOutcome
                      ? 'bg-[#6366f1] hover:bg-[#5254cf] text-white cursor-pointer active:scale-95'
                      : 'bg-slate-300 text-slate-500 cursor-not-allowed opacity-60'
                  }`}
                >
                  Submit outcome
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Schedule Callback Modal */}
      {isScheduleModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white border border-slate-200 rounded-2xl w-full max-w-md p-6 space-y-4 shadow-xl animate-in zoom-in-95 duration-200">
            <div className="flex justify-between items-center pb-2 border-b border-slate-100">
              <h3 className="text-sm font-black text-slate-900">Schedule Callback Activity</h3>
              <button onClick={() => setIsScheduleModalOpen(false)} className="p-1 text-slate-400 hover:text-slate-750">
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleScheduleSubmit} className="space-y-4 text-xs font-semibold">
              <div className="space-y-1">
                <label className="text-[10px] text-slate-400 font-bold uppercase tracking-wider block">Target Lead</label>
                <select
                  value={scheduleForm.leadId}
                  onChange={(e) => setScheduleForm({ ...scheduleForm, leadId: e.target.value })}
                  className="w-full bg-slate-50 border border-slate-200 text-slate-800 rounded-lg p-2.5 focus:outline-none"
                >
                  {schedulableLeads.map(l => (
                    <option key={l.id} value={l.id}>{l.name} ({l.phone})</option>
                  ))}
                </select>
              </div>

              <div className="space-y-1">
                <label className="text-[10px] text-slate-400 font-bold uppercase tracking-wider block">Scheduled DateTime</label>
                <input
                  type="datetime-local"
                  value={scheduleForm.dateTime}
                  onChange={(e) => setScheduleForm({ ...scheduleForm, dateTime: e.target.value })}
                  className="w-full bg-slate-50 border border-slate-200 text-slate-800 rounded-lg p-2.5 focus:outline-none"
                />
              </div>

              <div className="space-y-1">
                <label className="text-[10px] text-slate-400 font-bold uppercase tracking-wider block">Activity Notes</label>
                <textarea
                  rows={3}
                  placeholder="Notes or description of call target..."
                  value={scheduleForm.notes}
                  onChange={(e) => setScheduleForm({ ...scheduleForm, notes: e.target.value })}
                  className="w-full bg-slate-50 border border-slate-200 text-slate-800 rounded-lg p-2.5 focus:outline-none font-medium"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setIsScheduleModalOpen(false)}
                  className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold rounded-xl"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 bg-[#6366f1] text-white text-xs font-bold rounded-xl"
                >
                  Schedule Callback
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

    </div>
  );
}
