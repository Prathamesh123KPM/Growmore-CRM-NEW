import React from 'react';
import { formatDateOnly } from '../../utils/formatUtils';
import {
  PhoneCall, PhoneIncoming, PhoneOutgoing, PhoneMissed,
  Mail, MessageSquare, StickyNote, Calendar, UserCheck,
  Tag, FileText, Star, CheckSquare, Building2, DollarSign,
  AlertCircle, Info, Zap, UserPlus, UserX, Send,
} from 'lucide-react';

export interface TimelineEvent {
  id: string;
  timestamp: string;
  type:
    | 'call-out' | 'call-in' | 'call-missed'
    | 'whatsapp' | 'email' | 'note' | 'visit'
    | 'task' | 'stage-change' | 'assign' | 'tag'
    | 'document' | 'booking' | 'payment' | 'alert'
    | 'system' | 'score';
  title: string;
  description?: string;
  user?: string;
  meta?: string;
}

const TYPE_CONFIG: Record<
  TimelineEvent['type'],
  { icon: React.ReactNode; color: string; bg: string }
> = {
  'call-out':     { icon: <PhoneOutgoing  className="w-3.5 h-3.5" />, color: 'text-emerald-600', bg: 'bg-emerald-50 border-emerald-200' },
  'call-in':      { icon: <PhoneIncoming  className="w-3.5 h-3.5" />, color: 'text-blue-600',    bg: 'bg-blue-50 border-blue-200' },
  'call-missed':  { icon: <PhoneMissed    className="w-3.5 h-3.5" />, color: 'text-rose-600',    bg: 'bg-rose-50 border-rose-200' },
  'whatsapp':     { icon: <MessageSquare  className="w-3.5 h-3.5" />, color: 'text-emerald-600', bg: 'bg-emerald-50 border-emerald-200' },
  'email':        { icon: <Mail           className="w-3.5 h-3.5" />, color: 'text-blue-600',    bg: 'bg-blue-50 border-blue-200' },
  'note':         { icon: <StickyNote     className="w-3.5 h-3.5" />, color: 'text-amber-600',   bg: 'bg-amber-50 border-amber-200' },
  'visit':        { icon: <Building2      className="w-3.5 h-3.5" />, color: 'text-purple-600',  bg: 'bg-purple-50 border-purple-200' },
  'task':         { icon: <CheckSquare    className="w-3.5 h-3.5" />, color: 'text-indigo-600',  bg: 'bg-indigo-50 border-indigo-200' },
  'stage-change': { icon: <Zap           className="w-3.5 h-3.5" />, color: 'text-[#00AFD1]',   bg: 'bg-cyan-50 border-cyan-200' },
  'assign':       { icon: <UserCheck      className="w-3.5 h-3.5" />, color: 'text-teal-600',    bg: 'bg-teal-50 border-teal-200' },
  'tag':          { icon: <Tag           className="w-3.5 h-3.5" />, color: 'text-violet-600',  bg: 'bg-violet-50 border-violet-200' },
  'document':     { icon: <FileText       className="w-3.5 h-3.5" />, color: 'text-slate-600',   bg: 'bg-slate-100 border-slate-200' },
  'booking':      { icon: <Star          className="w-3.5 h-3.5" />, color: 'text-amber-600',   bg: 'bg-amber-50 border-amber-200' },
  'payment':      { icon: <DollarSign    className="w-3.5 h-3.5" />, color: 'text-emerald-600', bg: 'bg-emerald-50 border-emerald-200' },
  'alert':        { icon: <AlertCircle   className="w-3.5 h-3.5" />, color: 'text-rose-600',    bg: 'bg-rose-50 border-rose-200' },
  'system':       { icon: <Info          className="w-3.5 h-3.5" />, color: 'text-slate-500',   bg: 'bg-slate-100 border-slate-200' },
  'score':        { icon: <Zap          className="w-3.5 h-3.5" />, color: 'text-purple-600',  bg: 'bg-purple-50 border-purple-200' },
};

function formatRelative(iso: string) {
  try {
    const d = new Date(iso);
    const now = new Date();
    const diff = now.getTime() - d.getTime();
    const mins = Math.floor(diff / 60000);
    if (mins < 1) return 'Just now';
    if (mins < 60) return `${mins}m ago`;
    const hrs = Math.floor(mins / 60);
    if (hrs < 24) return `${hrs}h ago`;
    const days = Math.floor(hrs / 24);
    if (days < 7) return `${days}d ago`;
    return formatDateOnly(d);
  } catch {
    return iso;
  }
}

interface ActivityTimelineProps {
  events: TimelineEvent[];
  emptyMessage?: string;
  maxHeight?: string;
}

export function ActivityTimeline({ events, emptyMessage = 'No activity recorded yet.', maxHeight = 'max-h-[600px]' }: ActivityTimelineProps) {
  if (events.length === 0) {
    return (
      <div className="py-12 text-center">
        <Info className="w-10 h-10 text-slate-200 mx-auto mb-3" />
        <p className="text-sm text-slate-400">{emptyMessage}</p>
      </div>
    );
  }

  return (
    <div className={`overflow-y-auto ${maxHeight} pr-1`}>
      <div className="relative">
        {/* Vertical timeline line */}
        <div className="absolute left-[19px] top-0 bottom-0 w-px bg-slate-100" />

        <div className="space-y-4">
          {events.map((event, idx) => {
            const cfg = TYPE_CONFIG[event.type] ?? TYPE_CONFIG.system;
            return (
              <div key={event.id} className="relative flex items-start gap-3">
                {/* Icon dot */}
                <div className={`relative z-10 w-9 h-9 rounded-xl border flex items-center justify-center shrink-0 shadow-sm ${cfg.bg} ${cfg.color}`}>
                  {cfg.icon}
                </div>

                {/* Content */}
                <div className="flex-1 min-w-0 bg-white rounded-xl border border-slate-100 px-3.5 py-2.5 shadow-xs">
                  <div className="flex items-start justify-between gap-2">
                    <p className="text-xs font-semibold text-slate-800 leading-snug">{event.title}</p>
                    <span className="text-[10px] text-slate-400 font-medium whitespace-nowrap shrink-0 mt-0.5">
                      {formatRelative(event.timestamp)}
                    </span>
                  </div>
                  {event.description && (
                    <p className="text-[11px] text-slate-500 mt-0.5 leading-relaxed">{event.description}</p>
                  )}
                  <div className="flex items-center gap-2 mt-1.5">
                    {event.user && (
                      <span className="text-[10px] text-slate-400 font-medium">by {event.user}</span>
                    )}
                    {event.meta && (
                      <span className="text-[10px] text-slate-300">·</span>
                    )}
                    {event.meta && (
                      <span className="text-[10px] text-slate-400">{event.meta}</span>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
