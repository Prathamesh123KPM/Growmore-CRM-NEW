import React from 'react';
import { createPortal } from 'react-dom';
import {
  Building2,
  Clock,
  X,
  CheckCircle2,
  XCircle,
  Calendar,
  Check,
  Search,
} from 'lucide-react';
import { Lead, LeadStatus } from '../../types';
import { formatDate } from '../../utils/formatUtils';

export interface ActiveFollowUpSummary {
  isScheduled: boolean;
  type: string;
  dateTime: string;
  notes: string;
  followUpItem: any;
}

export interface FollowupScheduleDrawerProps {
  isOpen: boolean;
  followUpLead: Lead | null;
  followUpType: string;
  setFollowUpType: (val: string) => void;
  followUpDate: string;
  setFollowUpDate: (val: string) => void;
  followUpTime: string;
  setFollowUpTime: (val: string) => void;
  followUpTimezone: string;
  setFollowUpTimezone: (val: string) => void;
  siteVisitConfirmation: 'Confirmed' | 'Tentative';
  setSiteVisitConfirmation: (val: 'Confirmed' | 'Tentative') => void;
  followUpNotes: string;
  setFollowUpNotes: (val: string) => void;
  upcomingFollowupsOnSelectedDate: Array<{ id: string; name: string; time: string; type: string; isExactClash: boolean }>;
  detectActiveScheduledFollowUp: (lead?: Lead | null) => ActiveFollowUpSummary;
  onClose: () => void;
  onSubmit: (e: React.FormEvent) => void;
  onMarkExistingCompleted: (lead: Lead) => void;
  onCancelExisting: (lead: Lead) => void;
}

export function FollowupScheduleDrawer({
  isOpen,
  followUpLead,
  followUpType,
  setFollowUpType,
  followUpDate,
  setFollowUpDate,
  followUpTime,
  setFollowUpTime,
  followUpTimezone,
  setFollowUpTimezone,
  siteVisitConfirmation,
  setSiteVisitConfirmation,
  followUpNotes,
  setFollowUpNotes,
  upcomingFollowupsOnSelectedDate,
  detectActiveScheduledFollowUp,
  onClose,
  onSubmit,
  onMarkExistingCompleted,
  onCancelExisting,
}: FollowupScheduleDrawerProps) {
  if (!isOpen || !followUpLead || typeof document === 'undefined') return null;

  const existingActive = detectActiveScheduledFollowUp(followUpLead);
  const isSiteVisitMode = followUpType === 'Site Visit';
  const sameCategoryActive = existingActive.isScheduled && (existingActive.type.toLowerCase().includes('visit') === isSiteVisitMode);
  const isSiteVisitLocked = isSiteVisitMode && sameCategoryActive;

  return createPortal(
    <div className="fixed inset-0 z-[9999] bg-slate-900/60 backdrop-blur-xs flex justify-end animate-in fade-in duration-200 font-sans">
      <form
        onSubmit={onSubmit}
        className="bg-white w-full max-w-lg md:max-w-xl h-[100dvh] max-h-[100dvh] shadow-2xl flex flex-col justify-between border-l border-slate-200 animate-in slide-in-from-right duration-300"
      >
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
            onClick={onClose}
            className="p-2 text-slate-400 hover:text-white rounded-xl hover:bg-slate-800 transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-6 space-y-6 text-xs font-medium bg-slate-50/50">
          {sameCategoryActive && (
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
                  onClick={() => onMarkExistingCompleted(followUpLead)}
                  className="flex-1 px-3 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-extrabold transition-all shadow-xs cursor-pointer flex items-center justify-center gap-1.5 active:scale-95"
                >
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  <span>Mark Completed</span>
                </button>
                <button
                  type="button"
                  onClick={() => onCancelExisting(followUpLead)}
                  className="flex-1 px-3 py-2 bg-rose-600 hover:bg-rose-700 text-white rounded-xl text-xs font-extrabold transition-all shadow-xs cursor-pointer flex items-center justify-center gap-1.5 active:scale-95"
                >
                  <XCircle className="w-3.5 h-3.5" />
                  <span>Cancel Follow-up</span>
                </button>
              </div>
            </div>
          )}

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

          <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-2xs space-y-4">
            <div className="space-y-1.5">
              <label className="block text-[10px] font-black text-slate-500 uppercase tracking-widest">
                SCHEDULE DATE & TIME <span className="text-rose-500">*</span>
              </label>
              <div className="grid grid-cols-2 gap-3">
                <input
                  type="date"
                  required
                  value={followUpDate}
                  onChange={(e) => setFollowUpDate(e.target.value)}
                  className="w-full bg-slate-50 border border-slate-200 text-slate-800 rounded-xl p-2.5 font-bold focus:border-[#6b52d1] focus:outline-none"
                />
                <input
                  type="time"
                  required
                  value={followUpTime}
                  onChange={(e) => setFollowUpTime(e.target.value)}
                  className="w-full bg-slate-50 border border-slate-200 text-slate-800 rounded-xl p-2.5 font-bold focus:border-[#6b52d1] focus:outline-none"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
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

            <div className="p-3 rounded-xl bg-purple-50 border border-purple-200/80 text-slate-600 text-[11px] space-y-1">
              <p className="font-bold text-[#6b52d1] flex items-center gap-1.5">
                <Calendar className="w-3.5 h-3.5" />
                Scheduled Time Confirmation:
              </p>
              <p className="font-mono text-slate-800 font-bold">
                {followUpDate ? formatDate(`${followUpDate}T${followUpTime || '12:00'}`) : 'Select Date & Time'}
              </p>
            </div>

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

        <div className="shrink-0 p-4 px-6 bg-white border-t border-slate-200 flex justify-between items-center gap-3">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2.5 rounded-xl border border-slate-200 hover:bg-slate-100 text-slate-700 font-bold text-xs cursor-pointer transition-colors"
          >
            Cancel
          </button>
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
        </div>
      </form>
    </div>,
    document.body
  );
}

export interface UnqualifiedReasonModalProps {
  isOpen: boolean;
  targetLead: Lead | null;
  targetStage: LeadStatus;
  isDealCancel: boolean;
  reasons: string[];
  selectedReason: string;
  setSelectedReason: (val: string) => void;
  reasonSearch: string;
  setReasonSearch: (val: string) => void;
  customRemarks: string;
  setCustomRemarks: (val: string) => void;
  onClose: () => void;
  onSubmit: (e: React.FormEvent) => void;
}

const QUICK_DROP_REASON_CHIPS = [
  { label: '💰 Budget Mismatch', val: 'Budget does not match' },
  { label: '📍 Location Mismatch', val: 'Location mismatch' },
  { label: '📞 Invalid Contact', val: 'Invalid customer contact number' },
  { label: '🏢 Booked Competitor', val: 'Booked with competitor' },
  { label: '🤝 Channel Partner', val: 'Is a Channel Partner' },
  { label: '🚫 Not Responding', val: 'Not answering / responding' },
  { label: '❌ Not Interested', val: 'Not interested' },
  { label: '🔄 Duplicate Lead', val: 'Duplicate Customer' },
];

export function UnqualifiedReasonModal({
  isOpen,
  targetLead,
  targetStage,
  isDealCancel,
  reasons,
  selectedReason,
  setSelectedReason,
  reasonSearch,
  setReasonSearch,
  customRemarks,
  setCustomRemarks,
  onClose,
  onSubmit,
}: UnqualifiedReasonModalProps) {
  if (!isOpen || !targetLead) return null;

  return (
    <div className="fixed inset-0 z-[9999] bg-slate-900/60 flex items-center justify-center p-4">
      <div className="bg-white border border-slate-200 rounded-3xl w-full max-w-lg p-6 shadow-2xl space-y-5 font-sans">
        <div className="flex justify-between items-center pb-3 border-b border-slate-100">
          <div>
            <div className="flex items-center gap-2">
              <span className="px-2.5 py-0.5 rounded-full bg-rose-100 text-rose-700 font-extrabold text-[10px] uppercase">
                Stage: {targetStage || 'Unqualified'}
              </span>
            </div>
            <h3 className="text-base font-black text-slate-900 mt-1">
              {isDealCancel ? 'Specify Reason for Deal Cancellation' : 'Specify Reason for Lead Drop / Unqualification'}
            </h3>
            <p className="text-xs text-slate-500 font-medium mt-0.5">
              Lead: <strong className="text-slate-800">{targetLead.name}</strong> ({targetLead.phone})
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 text-slate-400 hover:text-slate-800 rounded-xl hover:bg-slate-100 transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={onSubmit} className="space-y-4 text-xs">
          <div>
            <label className="block text-[10px] font-black text-slate-400 uppercase tracking-widest mb-2">
              QUICK REASON CHIPS <span className="text-rose-500">*</span>
            </label>
            <div className="flex flex-wrap gap-1.5">
              {QUICK_DROP_REASON_CHIPS.map(chip => (
                <button
                  key={chip.val}
                  type="button"
                  onClick={() => setSelectedReason(chip.val)}
                  className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer border ${selectedReason === chip.val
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

            <select
              value={selectedReason}
              onChange={(e) => setSelectedReason(e.target.value)}
              className="w-full bg-slate-50 border border-slate-200 rounded-xl p-3 text-xs font-bold text-slate-800 focus:outline-none focus:border-rose-500 mb-2 cursor-pointer"
            >
              <option value="">Select specific reason...</option>
              {reasons.map(r => (
                <option key={r} value={r}>{r}</option>
              ))}
            </select>

            <div className="relative mb-2">
              <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                placeholder="Filter reasons list..."
                value={reasonSearch}
                onChange={(e) => setReasonSearch(e.target.value)}
                className="w-full bg-slate-50 border border-slate-200 rounded-xl pl-9 pr-3 py-2 text-xs font-medium text-slate-800 focus:outline-none focus:border-rose-500"
              />
            </div>

            <div className="max-h-40 overflow-y-auto border border-slate-200 rounded-xl p-1.5 space-y-1 bg-slate-50/50">
              {reasons
                .filter(r => r.toLowerCase().includes(reasonSearch.toLowerCase()))
                .map(reason => {
                  const isSelected = selectedReason === reason;
                  return (
                    <div
                      key={reason}
                      onClick={() => setSelectedReason(reason)}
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

          <div>
            <label className="block text-[10px] font-black text-slate-400 uppercase tracking-widest mb-1">
              ADDITIONAL REMARKS / NOTES (OPTIONAL)
            </label>
            <input
              type="text"
              placeholder="e.g. Client purchased 2BHK in Vasai / Budget Max 35 Lakhs..."
              value={customRemarks}
              onChange={(e) => setCustomRemarks(e.target.value)}
              className="w-full bg-slate-50 border border-slate-200 rounded-xl p-2.5 text-xs text-slate-800 font-medium focus:border-rose-500 focus:outline-none"
            />
          </div>

          <div className="flex gap-2 justify-end pt-3 border-t border-slate-100">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-slate-600 hover:text-slate-800 rounded-xl bg-slate-100 hover:bg-slate-200 font-bold transition-colors cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={!selectedReason && !customRemarks.trim()}
              className="px-5 py-2 bg-rose-600 hover:bg-rose-700 disabled:opacity-50 disabled:cursor-not-allowed text-white rounded-xl font-extrabold shadow-md shadow-rose-600/20 cursor-pointer transition-all flex items-center gap-1.5"
            >
              <Check className="w-4 h-4" />
              Save Reason & Update Stage
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
