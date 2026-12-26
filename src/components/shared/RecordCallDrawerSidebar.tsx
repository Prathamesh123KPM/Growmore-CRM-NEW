import React from 'react';
import { X, Phone } from 'lucide-react';
import { Lead } from '../../types';
import { getCloudLeads } from '../../services/cloudLeadState';
import { PRIMARY_LEADS_KEY, saveLeadsToIdb } from '../../utils/crmStorage';
import { syncLeadToFirebase } from '../../firebaseSync';
import { formatDate, formatTimeOnly } from '../../utils/formatUtils';
import { isDateExceeded } from '../../utils/dateUtils';
import { completePriorPendingFollowUps, hasPriorFollowUpActivity } from '../../services/crmMetricsService';
import {
  buildLeadFollowUpStoppedFields,
  buildTerminalLeadStageCleanupPatch,
  isCallOutcomeConnected,
  isLeadBookedOrTerminalForFollowUp,
  stopScheduledFollowUpReminders,
} from '../../utils/followUpNotificationUtils';

export function saveRealCrmLeadCallLog(leadId: string, callDetails: {
  direction: 'Inbound' | 'Outbound';
  outcome: string;
  durationMinutes: number;
  durationSeconds: number;
  notes: string;
  nextFollowupDate?: string;
  whatsappConnected?: boolean;
}) {
  try {
    const isWa = callDetails.whatsappConnected || (callDetails.outcome || '').toLowerCase().includes('whatsapp');
    const newLog: any = {
      id: `CALL-${Date.now()}`,
      date: new Date().toISOString().split('T')[0],
      time: formatTimeOnly(new Date()),
      type: callDetails.direction, 
      status: callDetails.outcome,
      duration: `${callDetails.durationMinutes}m ${callDetails.durationSeconds}s`,
      notes: callDetails.notes,
      whatsappConnected: isWa,
      executiveName: 'Executive'


    };

    let updatedAny = false;
    const leads = [...getCloudLeads()];

    const idx = leads.findIndex(l => l.id === leadId);
    if (idx !== -1) {
      const targetLead = { ...leads[idx] };
      newLog.executiveName = targetLead.assignedTo || 'Executive';

      if (isWa) {
        targetLead.whatsappConnected = true;
        targetLead.whatsappContactedDate = new Date().toISOString();
      }

      const existingFollowups = targetLead.followUpHistory || [];
      const isSiteVisit = callDetails.outcome === 'Site Visit Scheduled';
      const nowStr = formatDate(new Date());
      const wasAlreadyFollowUp = !isSiteVisit && hasPriorFollowUpActivity(targetLead);
      const isLockedTerminal = isLeadBookedOrTerminalForFollowUp(targetLead);

      if (isLockedTerminal) {
        // Locked Unqualified, Lost, or Booking leads never change stage or generate follow-up schedules/reminders on call logs
        targetLead.followUpHistory = [
          { ...newLog, resolved: true, completed: true, notificationStatus: 'Stopped' },
          ...completePriorPendingFollowUps(existingFollowups, { completedAt: nowStr }),
        ];
        Object.assign(targetLead, buildTerminalLeadStageCleanupPatch(targetLead, targetLead.status));
        delete targetLead.nextFollowUpDate;
        delete (targetLead as any).scheduledDate;
        delete (targetLead as any).followUpDate;
        delete targetLead.siteVisitScheduledAt;
        stopScheduledFollowUpReminders({
          leadId: targetLead.id,
          displayId: (targetLead as any).displayId,
          phone: targetLead.phone,
          leadName: targetLead.name,
          reason: `Lead remains in locked terminal stage (${targetLead.status})`,
        });
      } else if (callDetails.nextFollowupDate) {
        const cleanedHistory = completePriorPendingFollowUps(existingFollowups, {
          isSiteVisitCategory: isSiteVisit,
          completedAt: nowStr,
        });
        const scheduledLog = {
          ...newLog,
          nextFollowUpDate: callDetails.nextFollowupDate,
          outcome: callDetails.outcome,
          status: 'Scheduled',
          notificationStatus: 'Pending',
          ...(wasAlreadyFollowUp ? { rescheduledFromExisting: true } : {}),
        };
        targetLead.followUpHistory = [scheduledLog, ...cleanedHistory];
        targetLead.nextFollowUpDate = callDetails.nextFollowupDate;
        targetLead.followUpNotificationStatus = 'Pending';
        delete targetLead.followUpNotificationStoppedAt;
        stopScheduledFollowUpReminders({
          leadId: targetLead.id,
          displayId: (targetLead as any).displayId,
          phone: targetLead.phone,
          leadName: targetLead.name,
          followUpType: isSiteVisit ? 'Site Visit' : 'Call',
          reason: 'Superseded by new scheduled follow-up from call drawer',
        });
        if (isSiteVisit) {
          targetLead.status = 'Visit Scheduled';
          targetLead.stage = 'Visit Scheduled';
          targetLead.siteVisitScheduledAt = callDetails.nextFollowupDate;
        } else {
          targetLead.status = 'Followup Scheduled';
          targetLead.stage = 'Followup Scheduled';
          targetLead.lastFollowUp = {
            ...scheduledLog,
            ...(wasAlreadyFollowUp ? { rescheduled: true } : {}),
          } as any;
        }
      } else {
        const isConnectedCall = isWa || isCallOutcomeConnected(callDetails.outcome);
        const stoppedFields = isConnectedCall
          ? buildLeadFollowUpStoppedFields(targetLead, {
              completedAt: nowStr,
              status: 'Completed',
              isSiteVisitCategory: isSiteVisit,
            })
          : null;
        const baseHistory = stoppedFields ? stoppedFields.followUpHistory : existingFollowups;
        targetLead.followUpHistory = [
          { ...newLog, resolved: true, notificationStatus: isConnectedCall ? 'Stopped' : undefined },
          ...baseHistory,
        ];
        if (isSiteVisit) {
          targetLead.status = 'Visit Scheduled';
          targetLead.stage = 'Visit Scheduled';
        } else {
          if (isConnectedCall && stoppedFields) {
            delete targetLead.nextFollowUpDate;
            targetLead.followUpNotificationStatus = 'Stopped';
            targetLead.followUpNotificationStoppedAt = stoppedFields.followUpNotificationStoppedAt;
            if (stoppedFields.lastFollowUp) {
              targetLead.lastFollowUp = stoppedFields.lastFollowUp;
            }
            stopScheduledFollowUpReminders({
              leadId: targetLead.id,
              displayId: (targetLead as any).displayId,
              phone: targetLead.phone,
              leadName: targetLead.name,
              followUpType: 'Call',
              reason: 'Lead contacted before scheduled follow-up date',
            });
          } else if (targetLead.nextFollowUpDate && isDateExceeded(targetLead.nextFollowUpDate)) {
            delete targetLead.nextFollowUpDate;
          }
          if (targetLead.status === 'Missed Followup' || targetLead.status === 'Missed') {
            const outLower = (callDetails.outcome || '').toLowerCase();
            if (outLower.includes('ringing') || outLower.includes('not picked') || outLower.includes('no answer') || outLower.includes('busy')) {
              targetLead.status = 'Ringing';
            } else {
              targetLead.status = 'Prospect';
            }
          }
        }
      }

      const existingLogs = targetLead.changeLogs || [];
      targetLead.changeLogs = [
        {
          id: `LOG-${Date.now()}`,
          timestamp: formatDate(new Date()),
          action: isWa ? `Recorded ${callDetails.direction} Call (WhatsApp Connected)` : `Recorded ${callDetails.direction} Call`,
          details: `Outcome: ${callDetails.outcome} | Duration: ${callDetails.durationMinutes}m ${callDetails.durationSeconds}s | Note: ${callDetails.notes}`,
          userName: targetLead.assignedTo || 'Executive'
        },
        ...existingLogs
      ];

      leads[idx] = targetLead;
      try {
        localStorage.setItem(PRIMARY_LEADS_KEY, JSON.stringify(leads));
      } catch (_) { }
      saveLeadsToIdb(leads).catch(() => { });
      syncLeadToFirebase(targetLead);
      updatedAny = true;
    }

    try {
      const cleanId = leadId.replace('#', '').trim();
      const savedFollowups = localStorage.getItem('growmore_followup_records_v1');
      const followupsMap = savedFollowups ? JSON.parse(savedFollowups) : {};
      const existingFup = followupsMap[cleanId] || followupsMap[leadId] || {};
      const outLower = (callDetails.outcome || '').toLowerCase();
      const fupStatus = callDetails.nextFollowupDate
        ? 'Pending'
        : (outLower.includes('ringing') || outLower.includes('not picked') || outLower.includes('no answer') ? 'Did Not Respond' : 'Conducted');
      const updatedFup = {
        ...existingFup,
        leadId: leadId,
        status: fupStatus,
        date: callDetails.nextFollowupDate || existingFup.date || 'Today',
        dueOn: callDetails.nextFollowupDate || existingFup.dueOn || 'Today',
        notes: callDetails.notes || existingFup.notes
      };
      followupsMap[cleanId] = updatedFup;
      followupsMap[leadId] = updatedFup;
      localStorage.setItem('growmore_followup_records_v1', JSON.stringify(followupsMap));
    } catch (e) { }

    window.dispatchEvent(new Event('storage'));
    window.dispatchEvent(new CustomEvent('lead_call_recorded', { detail: { leadId, callLog: newLog } }));
    window.dispatchEvent(new CustomEvent('leads_updated'));
  } catch (err) {
    console.error('Failed to save call log:', err);
  }
}

export function RecordCallDrawerSidebar({
  lead,
  onClose,
  onSave
}: {
  lead: Lead | null;
  onClose: () => void;
  onSave: (callDetails: any) => void;
}) {
  if (!lead) return null;

  const [direction, setDirection] = React.useState<'Outbound' | 'Inbound'>('Outbound');
  const [outcome, setOutcome] = React.useState<string>(''); // No default outcome - required before save
  const [whatsappConnected, setWhatsappConnected] = React.useState<boolean>(lead.whatsappConnected || false);
  const [durationMinutes, setDurationMinutes] = React.useState<number>(2);
  const [durationSeconds, setDurationSeconds] = React.useState<number>(30);
  const [notes, setNotes] = React.useState<string>('');
  const [nextFollowupDate, setNextFollowupDate] = React.useState<string>('');
  const [isSubmitting, setIsSubmitting] = React.useState<boolean>(false);

  const QUICK_TEMPLATES = [
    'Interested in 2BHK Boisar Township project',
    'Requested site visit callback for this weekend',
    'Discussed budget limits capped at ₹32 Lakhs',
    'Home loan eligibility query — sent bank checklist',
    'Customer busy, asked to call back tomorrow evening',
    'Negotiating floor rise discount'
  ];

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!outcome) {
      alert('Call outcome is required. Please select a Call Outcome button before saving.');
      return;
    }
    if (outcome === 'Site Visit Scheduled' && !nextFollowupDate) {
      alert('Please select the Scheduled Site Visit Date and Time before saving.');
      return;
    }
    setIsSubmitting(true);

    saveRealCrmLeadCallLog(lead.id, {
      direction,
      outcome,
      durationMinutes: Number(durationMinutes) || 0,
      durationSeconds: Number(durationSeconds) || 0,
      notes: notes || 'Call logged via Telephony Report',
      nextFollowupDate,
      whatsappConnected
    });

    setTimeout(() => {
      setIsSubmitting(false);
      onSave({
        leadId: lead.id,
        direction,
        outcome,
        durationMinutes,
        durationSeconds,
        notes,
        whatsappConnected
      });
      onClose();
    }, 300);
  };

  return (
    <div className="fixed inset-0 z-[99999] overflow-hidden bg-slate-900/60 backdrop-blur-xs flex justify-end animate-in fade-in duration-200 font-sans">
      <div className="w-full sm:max-w-md bg-white h-full shadow-2xl flex flex-col justify-between border-l border-slate-200 animate-in slide-in-from-right duration-300">

        {/* Drawer Header */}
        <div className="bg-gradient-to-r from-violet-950 via-indigo-900 to-slate-900 text-white p-5 border-b border-indigo-500/30 flex items-center justify-between shrink-0">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl bg-indigo-500/20 border border-indigo-400/30 flex items-center justify-center text-indigo-300 font-bold text-lg">
              📞
            </div>
            <div>
              <h3 className="text-base font-extrabold text-white">Record Call Details</h3>
              <p className="text-xs text-indigo-200 font-medium">Log telephony call outcome, duration & notes</p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="w-8 h-8 rounded-full bg-white/10 hover:bg-white/20 text-white flex items-center justify-center transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Drawer Content Form */}
        <div className="flex-1 overflow-y-auto p-5 space-y-5 text-xs text-slate-800">

          {/* Customer Lead Profile Card */}
          <div className="bg-slate-50 p-4 rounded-2xl border border-slate-200/90 space-y-2">
            <div className="flex items-center justify-between">
              <span className="px-2 py-0.5 rounded-full bg-indigo-100 text-indigo-800 font-mono font-bold text-[10px]">
                ID: {lead.id}
              </span>
              <span className="px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 font-bold text-[10px]">
                {lead.status || 'Active Lead'}
              </span>
            </div>
            <div>
              <h4 className="text-sm font-black text-slate-900">{lead.name}</h4>
              <p className="text-xs font-mono font-bold text-[#00AFD1] flex items-center gap-1.5 mt-0.5">
                <Phone className="w-3.5 h-3.5 text-slate-400" /> {lead.phone}
              </p>
            </div>
            <div className="pt-2 border-t border-slate-200/60 flex items-center justify-between text-[11px] text-slate-500 font-medium">
              <span>Executive: <strong className="text-slate-800 font-semibold">{lead.assignedTo || 'Unassigned'}</strong></span>
              <span>Project: <strong className="text-slate-800 font-semibold">{lead.projectInterested || 'Township'}</strong></span>
            </div>
          </div>

          <form id="record-call-form" onSubmit={handleSubmit} className="space-y-4">

            {/* Direction Selection */}
            <div>
              <label className="block font-bold text-slate-700 mb-1.5">Call Direction</label>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setDirection('Outbound')}
                  className={`py-2 px-3 rounded-xl border font-bold flex items-center justify-center gap-1.5 transition-all cursor-pointer ${direction === 'Outbound'
                      ? 'bg-indigo-50 border-indigo-500 text-indigo-700 ring-1 ring-indigo-500'
                      : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-50'
                    }`}
                >
                  <span>↗️</span> Outbound
                </button>
                <button
                  type="button"
                  onClick={() => setDirection('Inbound')}
                  className={`py-2 px-3 rounded-xl border font-bold flex items-center justify-center gap-1.5 transition-all cursor-pointer ${direction === 'Inbound'
                      ? 'bg-emerald-50 border-emerald-500 text-emerald-700 ring-1 ring-emerald-500'
                      : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-50'
                    }`}
                >
                  <span>↙️</span> Inbound
                </button>
              </div>
            </div>

            {/* Call Outcome Options */}
            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label className="font-bold text-slate-700">Call Outcome <span className="text-rose-500">*</span></label>
                <span className="text-[10px] text-slate-400 font-medium">Select one</span>
              </div>
              <div className="grid grid-cols-2 gap-1.5">
                {[
                  { label: 'Interested / Discussed', val: 'Interested', icon: '🟢', bg: 'hover:border-emerald-300' },
                  { label: 'Ringing / No Answer', val: 'Ringing / No Answer', icon: '🔔', bg: 'hover:border-amber-300' },
                  { label: 'Site Visit Scheduled', val: 'Site Visit Scheduled', icon: '📅', bg: 'hover:border-blue-300' },
                  { label: 'Followup Scheduled', val: 'Followup Scheduled', icon: '⏰', bg: 'hover:border-indigo-300' },
                  { label: 'Call Busy / Waiting', val: 'Busy', icon: '⏳', bg: 'hover:border-amber-300' },
                  { label: 'Switch Off / Unreachable', val: 'Switch Off', icon: '📴', bg: 'hover:border-slate-300' },
                  { label: 'Not Interested / Dead', val: 'Not Interested', icon: '❌', bg: 'hover:border-rose-300' },
                  { label: 'Wrong Number', val: 'Wrong Number', icon: '⚠️', bg: 'hover:border-rose-300' }
                ].map(item => (
                  <button
                    key={item.val}
                    type="button"
                    onClick={() => setOutcome(item.val)}
                    className={`py-2 px-2.5 rounded-xl border text-left font-semibold flex items-center gap-1.5 transition-all cursor-pointer ${outcome === item.val
                        ? 'bg-indigo-600 border-indigo-600 text-white shadow-xs'
                        : `bg-white border-slate-200 text-slate-700 ${item.bg}`
                      }`}
                  >
                    <span className="text-xs">{item.icon}</span>
                    <span className="truncate text-[11px]">{item.label}</span>
                  </button>
                ))}
              </div>
            </div>

            {/* WhatsApp Connected Checkbox */}
            <div className="p-3 bg-emerald-50/60 rounded-xl border border-emerald-200/80 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <span className="text-lg">💬</span>
                <div>
                  <div className="font-bold text-emerald-950 text-xs">WhatsApp Discussion Linked</div>
                  <div className="text-[10px] text-emerald-700 font-medium">Mark lead as WhatsApp Contacted in CRM</div>
                </div>
              </div>
              <input
                type="checkbox"
                checked={whatsappConnected}
                onChange={e => setWhatsappConnected(e.target.checked)}
                className="w-4 h-4 rounded text-emerald-600 focus:ring-emerald-500 cursor-pointer"
              />
            </div>

            {/* Duration Input */}
            <div>
              <label className="block font-bold text-slate-700 mb-1.5">Call Duration</label>
              <div className="grid grid-cols-2 gap-3">
                <div className="flex items-center gap-2 bg-slate-50 p-2.5 rounded-xl border border-slate-200">
                  <input
                    type="number"
                    min="0"
                    max="180"
                    value={durationMinutes}
                    onChange={e => setDurationMinutes(Math.max(0, parseInt(e.target.value) || 0))}
                    className="w-full bg-transparent font-black text-slate-900 text-sm focus:outline-hidden"
                  />
                  <span className="text-slate-400 font-bold shrink-0 text-xs">Minutes</span>
                </div>
                <div className="flex items-center gap-2 bg-slate-50 p-2.5 rounded-xl border border-slate-200">
                  <input
                    type="number"
                    min="0"
                    max="59"
                    value={durationSeconds}
                    onChange={e => setDurationSeconds(Math.max(0, Math.min(59, parseInt(e.target.value) || 0)))}
                    className="w-full bg-transparent font-black text-slate-900 text-sm focus:outline-hidden"
                  />
                  <span className="text-slate-400 font-bold shrink-0 text-xs">Seconds</span>
                </div>
              </div>
            </div>

            {/* Next Scheduled Followup / Site Visit */}
            <div className={outcome === 'Site Visit Scheduled' ? 'p-3 bg-purple-50/70 rounded-xl border border-purple-200' : ''}>
              <div className="flex items-center justify-between mb-1.5">
                <label className="font-bold text-slate-700">
                  {outcome === 'Site Visit Scheduled' ? '🏢 Schedule Site Visit Date & Time' : 'Schedule Next Followup (Optional)'}
                </label>
                {outcome === 'Site Visit Scheduled' && (
                  <span className="text-[10px] text-purple-700 font-bold bg-purple-100 px-2 py-0.5 rounded-full">
                    Required for Site Visit
                  </span>
                )}
              </div>
              <input
                type="datetime-local"
                value={nextFollowupDate}
                onChange={e => setNextFollowupDate(e.target.value)}
                className="w-full bg-white p-2.5 rounded-xl border border-slate-200 font-medium text-slate-800 text-xs focus:ring-2 focus:ring-indigo-500 focus:outline-hidden"
              />
            </div>

            {/* Notes & Quick Templates */}
            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label className="font-bold text-slate-700">Discussion Notes</label>
                <span className="text-[10px] text-slate-400">Click a template below</span>
              </div>
              <textarea
                rows={3}
                value={notes}
                onChange={e => setNotes(e.target.value)}
                placeholder="Log customer requirements, questions, feedback..."
                className="w-full bg-white p-3 rounded-xl border border-slate-200 font-medium text-slate-800 text-xs focus:ring-2 focus:ring-indigo-500 focus:outline-hidden resize-none"
              />

              {/* Quick Template Badges */}
              <div className="flex flex-wrap gap-1.5 mt-2">
                {QUICK_TEMPLATES.map((tmpl, idx) => (
                  <button
                    key={idx}
                    type="button"
                    onClick={() => setNotes(prev => prev ? `${prev}. ${tmpl}` : tmpl)}
                    className="text-[10px] px-2 py-1 bg-slate-100 hover:bg-indigo-50 hover:text-indigo-700 border border-slate-200 rounded-lg text-slate-600 transition-colors cursor-pointer text-left font-medium"
                  >
                    + {tmpl}
                  </button>
                ))}
              </div>
            </div>

          </form>
        </div>

        {/* Drawer Actions Footer */}
        <div className="p-4 bg-slate-50 border-t border-slate-200 flex items-center justify-end gap-3 shrink-0">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2.5 rounded-xl border border-slate-200 font-bold text-slate-600 hover:bg-slate-100 transition-colors cursor-pointer text-xs"
          >
            Cancel
          </button>
          <button
            type="submit"
            form="record-call-form"
            disabled={isSubmitting}
            className="px-6 py-2.5 rounded-xl bg-gradient-to-r from-indigo-600 to-indigo-700 hover:from-indigo-700 hover:to-indigo-800 text-white font-extrabold shadow-md shadow-indigo-500/20 transition-all cursor-pointer flex items-center gap-2 text-xs disabled:opacity-50"
          >
            {isSubmitting ? 'Saving Call...' : 'Save Call Record'}
          </button>
        </div>

      </div>
    </div>
  );
}
