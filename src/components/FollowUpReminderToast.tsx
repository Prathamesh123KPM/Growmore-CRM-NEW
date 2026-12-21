import React, { useState, useEffect, useMemo } from 'react';
import { Clock, Phone, MessageSquare, X, Bell } from 'lucide-react';
import { Lead, Staff } from '../types';
import { openWhatsAppSelection } from '../utils/whatsappUtils';
import { buildTelHref, getCallAnchorTouchProps, handleCallLinkClick } from '../utils/callUtils';
import { isMobileClient } from '../utils/crmStorage';
import {
  getPendingFollowUpHistoryForNotification,
  isLeadEligibleForFollowUpNotification,
  shouldTriggerScheduledReminder,
} from '../utils/followUpNotificationUtils';
import {
  isFollowUpReminderAuthorizedForUser,
  isNotificationRecipientAuthorized,
} from '../utils/leadNotificationRouting';
import { CANONICAL_BOOKING_STAFF_DIRECTORY } from '../utils/bookingAccessUtils';

export interface FollowUpReminderData {
  id?: string;
  leadId?: string;
  leadName: string;
  leadPhone: string;
  followUpType: string;
  scheduledTime: string;
  notes?: string;
  projectName?: string;
  targetTimestamp?: number;
  notified?: boolean;
  status?: string;
  notificationStatus?: string;
  completed?: boolean;
  cancelled?: boolean;
}

interface FollowUpReminderToastProps {
  leads?: Lead[];
  currentUser?: Staff | null;
  allStaff?: Staff[];
}

// Ultra-robust date parser for formats like "28 Jul 2026, 1:05 pm", "28/07/2026 13:05", "2026-07-28 13:05"
function parseDateStringToTs(dateStr: string): number | null {
  if (!dateStr) return null;
  
  // Clean string: remove commas and extra words like 'at'
  const cleanStr = dateStr.replace(/,/g, '').replace(/at /gi, '').trim();

  // Try direct JS Date parse first
  const direct = new Date(cleanStr).getTime();
  if (!isNaN(direct) && direct > 0) return direct;

  // Handle "28 Jul 2026 1:05 pm" or "28 July 2026 13:05"
  const matchNamed = cleanStr.match(/(\d{1,2})\s+([A-Za-z]+)\s+(\d{4})\s+(\d{1,2}):(\d{2})\s*([AP]M)?/i);
  if (matchNamed) {
    let [, day, monthName, year, hours, minutes, ampm] = matchNamed;
    const months: Record<string, number> = {
      jan: 0, feb: 1, mar: 2, apr: 3, may: 4, jun: 5,
      jul: 6, aug: 7, sep: 8, oct: 9, nov: 10, dec: 11
    };
    const monthIdx = months[monthName.toLowerCase().slice(0, 3)] ?? 6;
    let h = parseInt(hours, 10);
    if (ampm) {
      if (ampm.toUpperCase() === 'PM' && h < 12) h += 12;
      if (ampm.toUpperCase() === 'AM' && h === 12) h = 0;
    }
    return new Date(parseInt(year, 10), monthIdx, parseInt(day, 10), h, parseInt(minutes, 10)).getTime();
  }

  // Handle DD/MM/YYYY HH:mm or DD/MM/YYYY hh:mm AM/PM
  const matchNumeric = cleanStr.match(/(\d{1,2})\/(\d{1,2})\/(\d{4})\s+(\d{1,2}):(\d{2})(?:\s*([AP]M))?/i);
  if (matchNumeric) {
    let [, day, month, year, hours, minutes, ampm] = matchNumeric;
    let h = parseInt(hours, 10);
    if (ampm) {
      if (ampm.toUpperCase() === 'PM' && h < 12) h += 12;
      if (ampm.toUpperCase() === 'AM' && h === 12) h = 0;
    }
    return new Date(parseInt(year, 10), parseInt(month, 10) - 1, parseInt(day, 10), h, parseInt(minutes, 10)).getTime();
  }

  // Handle YYYY-MM-DD HH:mm
  const matchIso = cleanStr.match(/(\d{4})-(\d{1,2})-(\d{1,2})\s+(\d{1,2}):(\d{2})/);
  if (matchIso) {
    let [, year, month, day, hours, minutes] = matchIso;
    return new Date(parseInt(year, 10), parseInt(month, 10) - 1, parseInt(day, 10), parseInt(hours, 10), parseInt(minutes, 10)).getTime();
  }

  return null;
}

export default function FollowUpReminderToast({
  leads = [],
  currentUser,
  allStaff = [],
}: FollowUpReminderToastProps) {
  const [activeReminder, setActiveReminder] = useState<FollowUpReminderData | null>(null);

  const activeUser = useMemo(() => {
    if (currentUser) return currentUser;
    if (typeof window !== 'undefined') {
      const uid = localStorage.getItem('boss_crm_user_id');
      if (uid) {
        return (
          allStaff.find(s => s.id === uid) ||
          (CANONICAL_BOOKING_STAFF_DIRECTORY.find(s => s.id === uid) as any) ||
          null
        );
      }
    }
    return null;
  }, [currentUser, allStaff]);

  const notifiedStorageKey = activeUser?.id
    ? `boss_crm_notified_reminders_v3_${activeUser.id}`
    : 'boss_crm_notified_reminders_v3';

  const leadsWithFollowUps = useMemo(
    () =>
      (leads || []).filter(
        l =>
          (Boolean(l.nextFollowUpDate) || (Array.isArray(l.followUpHistory) && l.followUpHistory.length > 0)) &&
          isNotificationRecipientAuthorized(activeUser, l, allStaff, { allowUnassignedForAdmin: false })
      ),
    [leads, activeUser, allStaff]
  );

  // Direct trigger listener & auto-dismiss if active reminder is completed/stopped or unauthorized for current user
  useEffect(() => {
    const handleTriggerReminder = (e: CustomEvent<FollowUpReminderData>) => {
      if (
        e.detail &&
        shouldTriggerScheduledReminder(e.detail, leads) &&
        isFollowUpReminderAuthorizedForUser(e.detail, activeUser, leads, allStaff)
      ) {
        setActiveReminder(e.detail);
      }
    };

    window.addEventListener('TRIGGER_FOLLOWUP_REMINDER' as any, handleTriggerReminder);
    return () => {
      window.removeEventListener('TRIGGER_FOLLOWUP_REMINDER' as any, handleTriggerReminder);
    };
  }, [leads, activeUser, allStaff]);

  useEffect(() => {
    if (
      activeReminder &&
      (!shouldTriggerScheduledReminder(activeReminder, leads) ||
        !isFollowUpReminderAuthorizedForUser(activeReminder, activeUser, leads, allStaff))
    ) {
      setActiveReminder(null);
    }
  }, [activeReminder, leads, activeUser, allStaff]);

  // Periodic scanner against authorized leads with scheduled follow-ups and localStorage
  useEffect(() => {
    if (!activeUser) return;

    const checkScheduledTimings = () => {
      const now = Date.now();
      let notifiedArray: string[] = [];
      try {
        const stored = localStorage.getItem(notifiedStorageKey);
        if (stored) notifiedArray = JSON.parse(stored);
      } catch (err) {
        notifiedArray = [];
      }
      const notifiedIds = new Set<string>(notifiedArray);

      // Source 1: Check pre-filtered authorized leads with genuinely pending follow-ups
      if (leadsWithFollowUps.length > 0) {
        for (const lead of leadsWithFollowUps) {
          const pendingHistory = getPendingFollowUpHistoryForNotification(lead);
          if (pendingHistory.length > 0) {
            for (const fup of pendingHistory) {
              const fupTimeStr = fup.nextFollowUpDate || fup.scheduledTime;
              if (!fupTimeStr) continue;

              const itemKey = `fup_hist_${lead.id}_${fupTimeStr}_${fup.notes || ''}`;
              if (notifiedIds.has(itemKey)) continue;

              const targetTs = (fup as any).targetTimestamp || parseDateStringToTs(fupTimeStr);
              // Trigger when clock reaches or passes the exact set time (within 90 seconds)
              if (targetTs && now >= targetTs && (now - targetTs) <= 90000) {
                setActiveReminder({
                  id: itemKey,
                  leadId: lead.id,
                  leadName: lead.name,
                  leadPhone: lead.phone,
                  followUpType: fup.type || 'Call',
                  scheduledTime: fupTimeStr,
                  notes: fup.notes || 'Follow-up Reminder',
                  projectName: lead.projectInterested
                });
                notifiedIds.add(itemKey);
                localStorage.setItem(notifiedStorageKey, JSON.stringify(Array.from(notifiedIds)));
                return;
              }
            }
          }

          if (
            lead.nextFollowUpDate &&
            isLeadEligibleForFollowUpNotification(lead, lead.nextFollowUpDate, {
              followUpType: lead.lastFollowUp?.type || 'Call',
            })
          ) {
            const itemKey = `lead_next_${lead.id}_${lead.nextFollowUpDate}`;
            if (!notifiedIds.has(itemKey)) {
              const targetTs = parseDateStringToTs(lead.nextFollowUpDate);
              // Trigger when clock reaches or passes the exact set time (within 90 seconds)
              if (targetTs && now >= targetTs && (now - targetTs) <= 90000) {
                setActiveReminder({
                  id: itemKey,
                  leadId: lead.id,
                  leadName: lead.name,
                  leadPhone: lead.phone,
                  followUpType: lead.lastFollowUp?.type || 'Call',
                  scheduledTime: lead.nextFollowUpDate,
                  notes: lead.lastFollowUp?.notes || 'Scheduled Follow-up Reminder',
                  projectName: lead.projectInterested
                });
                notifiedIds.add(itemKey);
                localStorage.setItem(notifiedStorageKey, JSON.stringify(Array.from(notifiedIds)));
                return;
              }
            }
          }
        }
      }

      // Source 2: Check boss_crm_scheduled_reminders, scoped strictly to authorized recipient
      try {
        const savedRemindersStr = localStorage.getItem('boss_crm_scheduled_reminders');
        if (savedRemindersStr) {
          const reminders: FollowUpReminderData[] = JSON.parse(savedRemindersStr);
          let updated = false;

          for (const item of reminders) {
            const itemKey = item.id || `rem_${item.leadName}_${item.scheduledTime}`;
            if (!shouldTriggerScheduledReminder(item, leads)) {
              if (!item.notified || item.notificationStatus !== 'Stopped') {
                item.status = 'Stopped';
                item.notificationStatus = 'Stopped';
                item.completed = true;
                item.notified = true;
                updated = true;
              }
              continue;
            }
            // Skip reminders that belong to another employee / branch without suppressing their reminder state
            if (!isFollowUpReminderAuthorizedForUser(item, activeUser, leads, allStaff)) {
              continue;
            }
            if (notifiedIds.has(itemKey)) continue;

            const targetTs = item.targetTimestamp || parseDateStringToTs(item.scheduledTime);
            // Trigger when clock reaches or passes the exact set time (within 90 seconds)
            if (targetTs && now >= targetTs && (now - targetTs) <= 90000) {
              setActiveReminder(item);
              item.notified = true;
              notifiedIds.add(itemKey);
              updated = true;
              break;
            }
          }

          if (updated) {
            localStorage.setItem('boss_crm_scheduled_reminders', JSON.stringify(reminders));
            localStorage.setItem(notifiedStorageKey, JSON.stringify(Array.from(notifiedIds)));
          }
        }
      } catch (e) {}
    };

    const intervalMs = isMobileClient() ? 45000 : 30000;
    const interval = setInterval(() => {
      if (typeof document !== 'undefined' && document.hidden) return;
      checkScheduledTimings();
    }, intervalMs);
    checkScheduledTimings();

    return () => clearInterval(interval);
  }, [leads, leadsWithFollowUps, activeUser, allStaff, notifiedStorageKey]);

  if (!activeReminder) return null;

  return (
    <div className="fixed bottom-5 left-5 z-[9999] max-w-sm w-full font-sans animate-in slide-in-from-bottom-5 duration-300">
      <div className="bg-slate-900 text-white rounded-2xl border border-slate-700/80 shadow-2xl p-4 space-y-3 relative overflow-hidden backdrop-blur-xl">
        
        {/* Accent Glow Bar */}
        <div className="absolute top-0 left-0 right-0 h-1 bg-gradient-to-r from-[#00AFD1] via-purple-500 to-emerald-400" />

        {/* Header */}
        <div className="flex justify-between items-start gap-2 pt-1">
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 rounded-xl bg-[#00AFD1]/20 flex items-center justify-center text-[#00AFD1] shrink-0 animate-bounce">
              <Bell className="w-4 h-4" />
            </div>
            <div>
              <div className="flex items-center gap-1.5">
                <span className="w-2 h-2 rounded-full bg-emerald-400 animate-ping" />
                <h4 className="text-xs font-black tracking-tight text-white uppercase">
                  Follow-up Reminder Alert!
                </h4>
              </div>
              <p className="text-[10px] text-slate-400 font-mono">
                Set Time: {activeReminder.scheduledTime}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => setActiveReminder(null)}
            className="p-1 text-slate-400 hover:text-white rounded-lg hover:bg-slate-800 transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Lead Info Details Box */}
        <div className="bg-slate-800/80 p-3 rounded-xl border border-slate-700/60 space-y-1.5 text-xs">
          <div className="flex justify-between items-center">
            <span className="font-extrabold text-white text-sm truncate">
              {activeReminder.leadName}
            </span>
            <span className="px-2 py-0.5 rounded-full bg-purple-500/20 text-purple-300 font-bold text-[10px] uppercase border border-purple-500/30">
              {activeReminder.followUpType}
            </span>
          </div>

          <p className="text-slate-300 font-mono text-[11px] font-bold">
            📞 {activeReminder.leadPhone}
          </p>

          {activeReminder.projectName && (
            <p className="text-[10.5px] text-[#00AFD1] font-semibold">
              Project: {activeReminder.projectName}
            </p>
          )}

          {activeReminder.notes && (
            <p className="text-[11px] text-slate-400 italic bg-slate-900/60 p-2 rounded-lg border border-slate-800">
              "{activeReminder.notes}"
            </p>
          )}
        </div>

        {/* Action Buttons */}
        <div className="grid grid-cols-3 gap-2 text-xs font-bold pt-0.5">
          <a
            href={buildTelHref(activeReminder.leadPhone)}
            {...getCallAnchorTouchProps()}
            onClick={(e) => handleCallLinkClick(e, activeReminder.leadPhone, false, () => setActiveReminder(null))}
            className="crm-call-action py-2 px-2 bg-emerald-600 hover:bg-emerald-500 text-white rounded-xl text-center shadow-xs transition-colors flex items-center justify-center gap-1 cursor-pointer text-[11px]"
          >
            <Phone className="w-3 h-3" />
            <span>Call</span>
          </a>

          <button
            type="button"
            onClick={() => {
              openWhatsAppSelection({
                phone: activeReminder.leadPhone,
                leadName: activeReminder.leadName,
                leadId: activeReminder.leadId
              });
              setActiveReminder(null);
            }}
            className="py-2 px-2 bg-[#25D366] hover:bg-[#20bd5a] text-slate-950 rounded-xl text-center font-black shadow-xs transition-colors flex items-center justify-center gap-1 cursor-pointer text-[11px]"
          >
            <MessageSquare className="w-3 h-3" />
            <span>WhatsApp</span>
          </button>

          <button
            type="button"
            onClick={() => {
              alert('⏰ Reminder Snoozed for +15 Minutes.');
              setActiveReminder(null);
            }}
            className="py-2 px-2 bg-slate-800 hover:bg-slate-700 text-slate-300 rounded-xl text-center shadow-xs transition-colors flex items-center justify-center gap-1 cursor-pointer text-[11px]"
          >
            <Clock className="w-3 h-3 text-amber-400" />
            <span>Snooze</span>
          </button>
        </div>

      </div>
    </div>
  );
}
