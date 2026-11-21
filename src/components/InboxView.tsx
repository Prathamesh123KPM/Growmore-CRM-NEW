import React, { useState, useMemo } from 'react';
import {
  MessageSquare, Phone, Mail, MessageCircle, Search, Filter,
  ChevronDown, Send, Paperclip, Smile, MoreHorizontal, Check,
  CheckCheck, PhoneCall, PhoneMissed, PhoneIncoming, PhoneOutgoing,
  Star, Archive, Trash2, UserCheck, Clock, Plus, RefreshCw,
  Volume2, VolumeX, Circle, CircleDot, X,
} from 'lucide-react';
import { EmptyState } from './shared/EmptyState';
import { Badge } from './shared/Badge';
import { formatTimeOnly } from '../utils/formatUtils';

// ── Types ──────────────────────────────────────────────────────────────────────
type ChannelType = 'whatsapp' | 'call' | 'email' | 'sms';
type ConvStatus = 'open' | 'resolved' | 'pending' | 'snoozed';

interface Message {
  id: string;
  text: string;
  sender: 'agent' | 'lead';
  timestamp: string;
  status?: 'sent' | 'delivered' | 'read';
  type?: 'text' | 'audio' | 'document' | 'image';
  duration?: number; // seconds for calls
}

interface Conversation {
  id: string;
  leadName: string;
  phone: string;
  email?: string;
  channel: ChannelType;
  status: ConvStatus;
  unread: number;
  lastMessage: string;
  lastTime: string;
  assignedTo?: string;
  tags: string[];
  messages: Message[];
  projectInterest?: string;
  starred: boolean;
}

// ── Mock Data ──────────────────────────────────────────────────────────────────
const MOCK_CONVERSATIONS: Conversation[] = [
  {
    id: 'conv_1', leadName: 'Priya Sharma', phone: '+91 98765 43210', channel: 'whatsapp',
    status: 'open', unread: 3, lastMessage: 'Can you share the floor plan for 2BHK?',
    lastTime: '10:24 AM', assignedTo: 'Raj Kumar', tags: ['hot-lead', 'site-visit'],
    projectInterest: 'Growmore Heights',
    starred: true,
    messages: [
      { id: 'm1', text: 'Hello, I saw your Facebook ad for Growmore Heights', sender: 'lead', timestamp: '2026-07-23T09:00:00', status: 'read' },
      { id: 'm2', text: 'Hi Priya! Welcome to Growmore. I\'m Raj, your dedicated sales executive. How can I assist you?', sender: 'agent', timestamp: '2026-07-23T09:02:00', status: 'read' },
      { id: 'm3', text: 'I\'m interested in a 2BHK. What\'s the price range?', sender: 'lead', timestamp: '2026-07-23T09:04:00', status: 'read' },
      { id: 'm4', text: '2BHK starts from ₹48L onwards. We have 3 configurations. Shall I send you the brochure?', sender: 'agent', timestamp: '2026-07-23T09:05:00', status: 'read' },
      { id: 'm5', text: 'Yes please! Also can you share the floor plan for 2BHK?', sender: 'lead', timestamp: '2026-07-23T10:24:00', status: 'delivered' },
    ],
  },
  {
    id: 'conv_2', leadName: 'Rohan Mehta', phone: '+91 87654 32109', channel: 'call',
    status: 'resolved', unread: 0, lastMessage: 'Call duration: 4m 32s',
    lastTime: 'Yesterday', assignedTo: 'Sneha Patel', tags: ['negotiation'],
    projectInterest: 'Virar Skyrise',
    starred: false,
    messages: [
      { id: 'm1', text: 'Outgoing call connected', sender: 'agent', timestamp: '2026-07-22T14:30:00', type: 'audio', duration: 272 },
    ],
  },
  {
    id: 'conv_3', leadName: 'Kavita Rao', phone: '+91 76543 21098', email: 'kavita@example.com', channel: 'email',
    status: 'pending', unread: 1, lastMessage: 'Re: Site Visit Confirmation for Saturday',
    lastTime: '2:15 PM', assignedTo: 'Raj Kumar', tags: ['site-visit', 'confirmed'],
    projectInterest: 'Boisar Township',
    starred: false,
    messages: [
      { id: 'm1', text: 'Dear Kavita, Thank you for your interest in Boisar Township. We would like to invite you for a site visit this Saturday at 11 AM. Please confirm your availability.', sender: 'agent', timestamp: '2026-07-22T10:00:00' },
      { id: 'm2', text: 'Hi, Yes I\'ll be there Saturday at 11 AM. Please send me the address and contact number.', sender: 'lead', timestamp: '2026-07-23T14:15:00' },
    ],
  },
  {
    id: 'conv_4', leadName: 'Amit Verma', phone: '+91 65432 10987', channel: 'whatsapp',
    status: 'open', unread: 5, lastMessage: 'When is the next project launch?',
    lastTime: '11:45 AM', assignedTo: undefined, tags: ['unassigned'],
    projectInterest: 'Palghar Residency',
    starred: false,
    messages: [
      { id: 'm1', text: 'Hi, I heard there\'s a new project launch soon?', sender: 'lead', timestamp: '2026-07-23T11:40:00' },
      { id: 'm2', text: 'When is the next project launch?', sender: 'lead', timestamp: '2026-07-23T11:45:00' },
    ],
  },
  {
    id: 'conv_5', leadName: 'Sunita Joshi', phone: '+91 54321 09876', channel: 'sms',
    status: 'open', unread: 0, lastMessage: 'Thank you for the information',
    lastTime: 'Mon', assignedTo: 'Meera Singh', tags: ['cold-lead'],
    projectInterest: 'Growmore Heights',
    starred: false,
    messages: [
      { id: 'm1', text: 'Please send me property details', sender: 'lead', timestamp: '2026-07-21T09:00:00' },
      { id: 'm2', text: 'Hi Sunita, I\'ve shared the brochure to your email. Please check and let us know.', sender: 'agent', timestamp: '2026-07-21T09:15:00' },
      { id: 'm3', text: 'Thank you for the information', sender: 'lead', timestamp: '2026-07-21T10:00:00' },
    ],
  },
  {
    id: 'conv_6', leadName: 'Deepak Gupta', phone: '+91 43210 98765', channel: 'call',
    status: 'open', unread: 1, lastMessage: 'Missed call from lead',
    lastTime: '9:00 AM', assignedTo: undefined, tags: ['missed-call', 'urgent'],
    projectInterest: 'Virar Skyrise',
    starred: true,
    messages: [
      { id: 'm1', text: 'Missed call', sender: 'lead', timestamp: '2026-07-23T09:00:00', type: 'audio', duration: 0 },
    ],
  },
  {
    id: 'conv_7', leadName: 'Anita Kulkarni', phone: '+91 32109 87654', email: 'anita@example.com', channel: 'email',
    status: 'resolved', unread: 0, lastMessage: 'Payment schedule received, thank you!',
    lastTime: '3d ago', assignedTo: 'Raj Kumar', tags: ['booked'],
    projectInterest: 'Boisar Township',
    starred: false,
    messages: [
      { id: 'm1', text: 'Please share the payment schedule', sender: 'lead', timestamp: '2026-07-20T10:00:00' },
      { id: 'm2', text: 'Dear Anita, Please find attached the payment schedule for your 2BHK unit. Construction Linked Plan details are included.', sender: 'agent', timestamp: '2026-07-20T10:30:00' },
      { id: 'm3', text: 'Payment schedule received, thank you!', sender: 'lead', timestamp: '2026-07-20T11:00:00' },
    ],
  },
];

const QUICK_REPLIES = [
  'Thank you for reaching out! I\'ll get back to you shortly.',
  'Would you be available for a site visit this weekend?',
  'I\'ve shared the brochure to your registered email.',
  'Our team will call you within the next 30 minutes.',
  'Congratulations! Your booking has been confirmed.',
];

// ── Channel Config ─────────────────────────────────────────────────────────────
const CHANNEL_CONFIG = {
  whatsapp: { label: 'WhatsApp', icon: MessageSquare, color: 'text-emerald-600', bg: 'bg-emerald-50', badge: 'bg-emerald-500' },
  call:     { label: 'Calls',    icon: Phone,         color: 'text-blue-600',    bg: 'bg-blue-50',    badge: 'bg-blue-500' },
  email:    { label: 'Email',    icon: Mail,           color: 'text-violet-600',  bg: 'bg-violet-50',  badge: 'bg-violet-500' },
  sms:      { label: 'SMS',      icon: MessageCircle,  color: 'text-amber-600',   bg: 'bg-amber-50',   badge: 'bg-amber-500' },
};

// ── Sub-components ─────────────────────────────────────────────────────────────
function ChannelIcon({ channel, size = 4 }: { channel: ChannelType; size?: number }) {
  const cfg = CHANNEL_CONFIG[channel];
  const Icon = cfg.icon;
  return (
    <div className={`w-7 h-7 rounded-lg flex items-center justify-center ${cfg.bg}`}>
      <Icon className={`w-${size} h-${size} ${cfg.color}`} />
    </div>
  );
}

function ConversationItem({ conv, isSelected, onClick }: { conv: Conversation; isSelected: boolean; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`w-full text-left flex items-start gap-3 px-4 py-3.5 border-b border-slate-100 hover:bg-slate-50 transition-colors cursor-pointer ${isSelected ? 'bg-[#00AFD1]/5 border-l-2 border-l-[#00AFD1]' : ''}`}
    >
      {/* Avatar */}
      <div className="relative shrink-0">
        <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-slate-200 to-slate-300 flex items-center justify-center font-bold text-slate-600 text-sm">
          {conv.leadName.split(' ').map(p => p[0]).join('').slice(0, 2)}
        </div>
        <div className={`absolute -bottom-0.5 -right-0.5 w-4 h-4 rounded-md flex items-center justify-center ${CHANNEL_CONFIG[conv.channel].badge}`}>
          {React.createElement(CHANNEL_CONFIG[conv.channel].icon, { className: 'w-2.5 h-2.5 text-white' })}
        </div>
      </div>

      {/* Content */}
      <div className="flex-1 min-w-0">
        <div className="flex items-center justify-between mb-0.5">
          <span className={`text-sm font-semibold truncate ${conv.unread > 0 ? 'text-slate-900' : 'text-slate-700'}`}>
            {conv.leadName}
          </span>
          <div className="flex items-center gap-1.5 shrink-0">
            <span className="text-[10px] text-slate-400">{conv.lastTime}</span>
            {conv.unread > 0 && (
              <span className="w-5 h-5 rounded-full bg-[#00AFD1] text-white text-[10px] font-black flex items-center justify-center">
                {conv.unread}
              </span>
            )}
          </div>
        </div>
        <p className={`text-xs truncate ${conv.unread > 0 ? 'text-slate-700 font-medium' : 'text-slate-400'}`}>
          {conv.lastMessage}
        </p>
        <div className="flex items-center gap-1.5 mt-1">
          {conv.tags.slice(0, 2).map(tag => (
            <span key={tag} className="text-[9px] px-1.5 py-0.5 rounded-md bg-slate-100 text-slate-500 font-medium">
              {tag}
            </span>
          ))}
          {conv.assignedTo && (
            <span className="text-[9px] text-slate-400 ml-auto">{conv.assignedTo}</span>
          )}
        </div>
      </div>
    </button>
  );
}

function MessageBubble({ msg, channel }: { msg: Message; channel: ChannelType }) {
  const isAgent = msg.sender === 'agent';

  if (channel === 'call') {
    const isOutgoing = isAgent;
    const isMissed = !msg.duration;
    return (
      <div className="flex justify-center my-2">
        <div className={`flex items-center gap-2 px-4 py-2 rounded-full text-xs font-semibold ${
          isMissed ? 'bg-rose-50 text-rose-700 border border-rose-200' :
          isOutgoing ? 'bg-emerald-50 text-emerald-700 border border-emerald-200' :
          'bg-blue-50 text-blue-700 border border-blue-200'
        }`}>
          {isMissed ? <PhoneMissed className="w-3.5 h-3.5" /> : isOutgoing ? <PhoneOutgoing className="w-3.5 h-3.5" /> : <PhoneIncoming className="w-3.5 h-3.5" />}
          {isMissed ? 'Missed call' : `${isOutgoing ? 'Outgoing' : 'Incoming'} call · ${Math.floor((msg.duration || 0) / 60)}m ${(msg.duration || 0) % 60}s`}
          <span className="text-[10px] opacity-60">
            {formatTimeOnly(msg.timestamp)}
          </span>
        </div>
      </div>
    );
  }

  return (
    <div className={`flex ${isAgent ? 'justify-end' : 'justify-start'} mb-3`}>
      <div
        className={`max-w-[75%] px-4 py-2.5 rounded-2xl text-sm leading-relaxed ${
          isAgent
            ? 'bg-[#00AFD1] text-white rounded-br-sm'
            : 'bg-white border border-slate-100 text-slate-800 rounded-bl-sm shadow-xs'
        }`}
      >
        <p>{msg.text}</p>
        <div className={`flex items-center justify-end gap-1 mt-1 ${isAgent ? 'text-white/60' : 'text-slate-400'}`}>
          <span className="text-[10px]">
            {formatTimeOnly(msg.timestamp)}
          </span>
          {isAgent && msg.status === 'read' && <CheckCheck className="w-3 h-3" />}
          {isAgent && msg.status === 'delivered' && <Check className="w-3 h-3" />}
        </div>
      </div>
    </div>
  );
}

// ── Main Component ─────────────────────────────────────────────────────────────
export default function InboxView() {
  const [activeChannel, setActiveChannel] = useState<ChannelType | 'all'>('all');
  const [activeStatus, setActiveStatus] = useState<ConvStatus | 'all'>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedConv, setSelectedConv] = useState<Conversation | null>(MOCK_CONVERSATIONS[0]);
  const [newMessage, setNewMessage] = useState('');
  const [conversations, setConversations] = useState(MOCK_CONVERSATIONS);
  const [showQuickReplies, setShowQuickReplies] = useState(false);

  const filtered = useMemo(() => {
    return conversations.filter(c => {
      const matchChannel = activeChannel === 'all' || c.channel === activeChannel;
      const matchStatus = activeStatus === 'all' || c.status === activeStatus;
      const matchSearch = !searchQuery || c.leadName.toLowerCase().includes(searchQuery.toLowerCase()) || c.phone.includes(searchQuery);
      return matchChannel && matchStatus && matchSearch;
    });
  }, [conversations, activeChannel, activeStatus, searchQuery]);

  const unreadCounts = useMemo(() => ({
    all: conversations.reduce((s, c) => s + c.unread, 0),
    whatsapp: conversations.filter(c => c.channel === 'whatsapp').reduce((s, c) => s + c.unread, 0),
    call: conversations.filter(c => c.channel === 'call').reduce((s, c) => s + c.unread, 0),
    email: conversations.filter(c => c.channel === 'email').reduce((s, c) => s + c.unread, 0),
    sms: conversations.filter(c => c.channel === 'sms').reduce((s, c) => s + c.unread, 0),
  }), [conversations]);

  const sendMessage = () => {
    if (!newMessage.trim() || !selectedConv) return;
    const msg: Message = {
      id: `m_${Date.now()}`,
      text: newMessage.trim(),
      sender: 'agent',
      timestamp: new Date().toISOString(),
      status: 'sent',
    };
    setConversations(prev => prev.map(c => c.id === selectedConv.id
      ? { ...c, messages: [...c.messages, msg], lastMessage: msg.text, lastTime: 'Just now', unread: 0 }
      : c
    ));
    setSelectedConv(prev => prev ? { ...prev, messages: [...prev.messages, msg] } : prev);
    setNewMessage('');
  };

  return (
    <div className="flex h-[calc(100vh-80px)] bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden animate-in fade-in duration-200">

      {/* ── Left Panel: Conversation List ── */}
      <div className="w-[320px] shrink-0 flex flex-col border-r border-slate-100">
        {/* Header */}
        <div className="p-4 border-b border-slate-100">
          <div className="flex items-center justify-between mb-3">
            <h2 className="text-base font-bold text-slate-900">Inbox</h2>
            <div className="flex items-center gap-1">
              <button className="p-1.5 rounded-lg hover:bg-slate-100 text-slate-500 cursor-pointer" title="Refresh">
                <RefreshCw className="w-3.5 h-3.5" />
              </button>
              <button className="p-1.5 rounded-lg hover:bg-slate-100 text-slate-500 cursor-pointer" title="New Conversation">
                <Plus className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          {/* Search */}
          <div className="relative">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-slate-400" />
            <input
              type="text"
              value={searchQuery}
              onChange={e => setSearchQuery(e.target.value)}
              placeholder="Search conversations..."
              className="w-full pl-9 pr-3 py-2 rounded-xl bg-slate-50 border border-slate-200 text-xs text-slate-700 focus:outline-none focus:border-[#00AFD1] transition-all"
            />
          </div>

          {/* Channel Tabs */}
          <div className="flex items-center gap-1 mt-3 overflow-x-auto">
            {(['all', 'whatsapp', 'call', 'email', 'sms'] as const).map(ch => {
              const count = unreadCounts[ch as keyof typeof unreadCounts] || 0;
              const label = ch === 'all' ? 'All' : CHANNEL_CONFIG[ch as ChannelType].label;
              return (
                <button
                  key={ch}
                  type="button"
                  onClick={() => setActiveChannel(ch)}
                  className={`relative flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-[10.5px] font-semibold whitespace-nowrap transition-all cursor-pointer ${
                    activeChannel === ch
                      ? 'bg-[#00AFD1] text-white shadow-sm'
                      : 'text-slate-500 hover:bg-slate-100'
                  }`}
                >
                  {label}
                  {count > 0 && (
                    <span className={`w-4 h-4 rounded-full text-[9px] font-black flex items-center justify-center ${activeChannel === ch ? 'bg-white text-[#00AFD1]' : 'bg-rose-500 text-white'}`}>
                      {count}
                    </span>
                  )}
                </button>
              );
            })}
          </div>

          {/* Status filter */}
          <div className="flex gap-1 mt-2">
            {(['all', 'open', 'pending', 'resolved'] as const).map(s => (
              <button
                key={s}
                type="button"
                onClick={() => setActiveStatus(s)}
                className={`px-2 py-1 rounded-md text-[10px] font-semibold capitalize cursor-pointer transition-all ${
                  activeStatus === s
                    ? 'bg-slate-800 text-white'
                    : 'text-slate-400 hover:text-slate-700 hover:bg-slate-100'
                }`}
              >
                {s}
              </button>
            ))}
          </div>
        </div>

        {/* Conversation List */}
        <div className="flex-1 overflow-y-auto">
          {filtered.length === 0 ? (
            <EmptyState type="no-messages" />
          ) : (
            filtered.map(conv => (
              <ConversationItem
                key={conv.id}
                conv={conv}
                isSelected={selectedConv?.id === conv.id}
                onClick={() => {
                  setSelectedConv(conv);
                  // Mark as read
                  setConversations(prev => prev.map(c => c.id === conv.id ? { ...c, unread: 0 } : c));
                }}
              />
            ))
          )}
        </div>
      </div>

      {/* ── Right Panel: Conversation Thread ── */}
      {selectedConv ? (
        <div className="flex-1 flex flex-col min-w-0">
          {/* Thread Header */}
          <div className="flex items-center justify-between px-5 py-3.5 border-b border-slate-100 bg-white shrink-0">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-slate-200 to-slate-300 flex items-center justify-center font-bold text-slate-600">
                {selectedConv.leadName.split(' ').map(p => p[0]).join('').slice(0, 2)}
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <h3 className="text-sm font-bold text-slate-900">{selectedConv.leadName}</h3>
                  <ChannelIcon channel={selectedConv.channel} />
                  <Badge variant={selectedConv.status === 'open' ? 'success' : selectedConv.status === 'pending' ? 'warning' : 'slate'} size="xs">
                    {selectedConv.status}
                  </Badge>
                </div>
                <div className="flex items-center gap-2 mt-0.5">
                  <span className="text-xs text-slate-500">{selectedConv.phone}</span>
                  {selectedConv.projectInterest && (
                    <>
                      <span className="text-slate-300">·</span>
                      <span className="text-xs text-[#00AFD1] font-medium">{selectedConv.projectInterest}</span>
                    </>
                  )}
                </div>
              </div>
            </div>

            <div className="flex items-center gap-1.5">
              {selectedConv.assignedTo ? (
                <span className="text-xs text-slate-500 bg-slate-100 px-2.5 py-1 rounded-lg font-medium">
                  {selectedConv.assignedTo}
                </span>
              ) : (
                <button className="flex items-center gap-1.5 text-xs font-semibold text-[#00AFD1] bg-[#00AFD1]/10 px-2.5 py-1.5 rounded-lg hover:bg-[#00AFD1]/20 transition-all cursor-pointer">
                  <UserCheck className="w-3 h-3" />
                  Assign
                </button>
              )}
              <button className="p-2 rounded-lg hover:bg-slate-100 text-slate-400 cursor-pointer" title="Archive">
                <Archive className="w-4 h-4" />
              </button>
              <button className="p-2 rounded-lg hover:bg-slate-100 text-slate-400 cursor-pointer" title="More">
                <MoreHorizontal className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* Messages Area */}
          <div className="flex-1 overflow-y-auto p-5 bg-slate-50/40">
            {selectedConv.messages.map(msg => (
              <MessageBubble key={msg.id} msg={msg} channel={selectedConv.channel} />
            ))}
          </div>

          {/* Quick Replies */}
          {showQuickReplies && (
            <div className="px-4 pb-2 border-t border-slate-100 bg-white">
              <div className="flex items-center gap-2 flex-wrap pt-2">
                <span className="text-[10px] font-bold text-slate-500 uppercase tracking-wide">Quick Replies:</span>
                {QUICK_REPLIES.map((qr, i) => (
                  <button
                    key={i}
                    type="button"
                    onClick={() => { setNewMessage(qr); setShowQuickReplies(false); }}
                    className="text-[10.5px] px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-[#00AFD1]/10 hover:text-[#00AFD1] text-slate-600 cursor-pointer transition-all font-medium max-w-[200px] truncate"
                  >
                    {qr}
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Message Input */}
          {selectedConv.channel !== 'call' && (
            <div className="p-4 border-t border-slate-100 bg-white shrink-0">
              <div className="flex items-end gap-2">
                <div className="flex-1 relative">
                  <textarea
                    rows={2}
                    value={newMessage}
                    onChange={e => setNewMessage(e.target.value)}
                    onKeyDown={e => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); sendMessage(); } }}
                    placeholder={`Type a ${CHANNEL_CONFIG[selectedConv.channel].label} message... (Enter to send)`}
                    className="w-full px-4 py-2.5 rounded-xl border border-slate-200 text-sm text-slate-800 placeholder-slate-400 focus:outline-none focus:border-[#00AFD1] resize-none bg-slate-50 transition-all"
                  />
                </div>
                <div className="flex flex-col gap-1">
                  <button
                    type="button"
                    onClick={() => setShowQuickReplies(v => !v)}
                    className={`p-2.5 rounded-xl transition-all cursor-pointer ${showQuickReplies ? 'bg-[#00AFD1]/10 text-[#00AFD1]' : 'hover:bg-slate-100 text-slate-400'}`}
                    title="Quick Replies"
                  >
                    <Smile className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={sendMessage}
                    disabled={!newMessage.trim()}
                    className="p-2.5 rounded-xl bg-[#00AFD1] text-white hover:bg-[#0098b8] disabled:opacity-40 disabled:cursor-not-allowed transition-all cursor-pointer shadow-sm"
                  >
                    <Send className="w-4 h-4" />
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>
      ) : (
        <div className="flex-1 flex items-center justify-center bg-slate-50">
          <EmptyState type="no-messages" title="Select a conversation" description="Click any conversation on the left to open it" />
        </div>
      )}
    </div>
  );
}
