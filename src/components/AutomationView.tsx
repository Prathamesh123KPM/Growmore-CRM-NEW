import React, { useState } from 'react';
import {
  Zap, Plus, Play, Pause, Edit3, Trash2, ChevronRight,
  ChevronDown, Clock, Users, Phone, Mail, MessageSquare,
  CheckSquare, Bell, TrendingUp, AlertTriangle, RefreshCw,
  ToggleLeft, ToggleRight, Activity, TestTube2, Save,
  ArrowRight, Settings2, X, Check, Copy, Filter, Search, Calendar,
} from 'lucide-react';
import { Badge } from './shared/Badge';
import { EmptyState } from './shared/EmptyState';
import { Modal } from './shared/Modal';
import { isDemoModeAllowed } from '../utils/envUtils';
import { formatDate, formatNumber } from '../utils/formatUtils';

// ── Types ──────────────────────────────────────────────────────────────────────
type TriggerType =
  | 'new-lead' | 'stage-changed' | 'lead-inactive' | 'task-overdue'
  | 'site-visit-created' | 'booking-confirmed' | 'payment-overdue';
type ActionType =
  | 'assign-owner' | 'create-task' | 'update-stage' | 'add-tag'
  | 'send-whatsapp' | 'send-email' | 'send-sms' | 'notify-manager' | 'create-followup';

interface WorkflowCondition {
  field: string;
  operator: 'is' | 'is-not' | 'contains' | 'greater-than' | 'less-than';
  value: string;
}

interface WorkflowAction {
  id: string;
  type: ActionType;
  config: Record<string, string>;
}

interface Workflow {
  id: string;
  name: string;
  description: string;
  trigger: TriggerType;
  conditions: WorkflowCondition[];
  actions: WorkflowAction[];
  isActive: boolean;
  runsTotal: number;
  lastRun?: string;
  successRate: number;
  createdBy: string;
  createdAt: string;
  category: 'lead' | 'communication' | 'task' | 'post-sales';
}

// ── Mock Data ──────────────────────────────────────────────────────────────────
const MOCK_WORKFLOWS: Workflow[] = [
  {
    id: 'wf1', name: 'New Lead Auto-Assignment', description: 'Automatically assign new Meta Ads leads to available executives based on round-robin rotation',
    trigger: 'new-lead', conditions: [{ field: 'source', operator: 'is', value: 'Meta Ads' }],
    actions: [
      { id: 'a1', type: 'assign-owner', config: { rule: 'round-robin', team: 'Sales' } },
      { id: 'a2', type: 'create-task', config: { title: 'Call new Meta lead within 30 mins', priority: 'High', dueIn: '30m' } },
    ],
    isActive: true, runsTotal: 1284, lastRun: '2026-07-23T07:45:00', successRate: 98, createdBy: 'Sandeep Sharma', createdAt: '2026-06-01', category: 'lead',
  },
  {
    id: 'wf2', name: 'Missed Call WhatsApp Followup', description: 'Send WhatsApp template message when a lead call goes unanswered',
    trigger: 'lead-inactive', conditions: [{ field: 'last-contact-type', operator: 'is', value: 'missed-call' }],
    actions: [
      { id: 'a1', type: 'send-whatsapp', config: { template: 'missed_call_followup', delay: '15m' } },
      { id: 'a2', type: 'create-followup', config: { title: 'Follow-up after missed call', dueIn: '1h' } },
    ],
    isActive: true, runsTotal: 532, lastRun: '2026-07-23T09:00:00', successRate: 94, createdBy: 'Raj Kumar', createdAt: '2026-06-15', category: 'communication',
  },
  {
    id: 'wf3', name: 'Site Visit Reminder', description: 'Send WhatsApp + email confirmation 24h before scheduled site visit',
    trigger: 'site-visit-created', conditions: [],
    actions: [
      { id: 'a1', type: 'send-whatsapp', config: { template: 'site_visit_reminder', delay: '24h-before' } },
      { id: 'a2', type: 'send-email', config: { template: 'site_visit_confirmation', delay: '24h-before' } },
    ],
    isActive: true, runsTotal: 218, lastRun: '2026-07-22T18:00:00', successRate: 100, createdBy: 'Sneha Patel', createdAt: '2026-07-01', category: 'communication',
  },
  {
    id: 'wf4', name: 'Overdue Task Manager Notification', description: 'Notify sales manager when executive has 3+ overdue tasks',
    trigger: 'task-overdue', conditions: [{ field: 'overdue-count', operator: 'greater-than', value: '3' }],
    actions: [
      { id: 'a1', type: 'notify-manager', config: { message: 'Executive has 3+ overdue tasks — immediate action required' } },
      { id: 'a2', type: 'add-tag', config: { tag: 'escalated' } },
    ],
    isActive: false, runsTotal: 89, lastRun: '2026-07-20T14:00:00', successRate: 100, createdBy: 'Sandeep Sharma', createdAt: '2026-07-10', category: 'task',
  },
  {
    id: 'wf5', name: 'Booking Confirmation Package', description: 'On booking confirmed, send welcome message, payment schedule, and create post-sales tasks',
    trigger: 'booking-confirmed', conditions: [],
    actions: [
      { id: 'a1', type: 'send-whatsapp', config: { template: 'booking_congratulations' } },
      { id: 'a2', type: 'send-email', config: { template: 'booking_confirmation_with_payment_plan' } },
      { id: 'a3', type: 'create-task', config: { title: 'Collect KYC documents', priority: 'High', dueIn: '3d' } },
    ],
    isActive: true, runsTotal: 46, lastRun: '2026-07-21T11:00:00', successRate: 100, createdBy: 'Sandeep Sharma', createdAt: '2026-06-20', category: 'post-sales',
  },
  {
    id: 'wf6', name: 'Hot Lead Stage Escalation', description: 'Auto-escalate lead to Hot when score > 80 and update stage to Opportunity',
    trigger: 'stage-changed', conditions: [{ field: 'ai-score', operator: 'greater-than', value: '80' }],
    actions: [
      { id: 'a1', type: 'update-stage', config: { stage: 'Opportunity' } },
      { id: 'a2', type: 'add-tag', config: { tag: 'hot-lead' } },
      { id: 'a3', type: 'notify-manager', config: { message: 'High-score lead moved to Opportunity' } },
    ],
    isActive: true, runsTotal: 74, lastRun: '2026-07-23T08:30:00', successRate: 97, createdBy: 'Raj Kumar', createdAt: '2026-07-05', category: 'lead',
  },
];

const TRIGGER_LABELS: Record<TriggerType, { label: string; icon: React.ReactNode; color: string }> = {
  'new-lead':          { label: 'New Lead Captured',     icon: <Users className="w-3.5 h-3.5" />,      color: 'bg-blue-50 text-blue-700 border-blue-200' },
  'stage-changed':     { label: 'Lead Stage Changed',    icon: <TrendingUp className="w-3.5 h-3.5" />,  color: 'bg-cyan-50 text-cyan-700 border-cyan-200' },
  'lead-inactive':     { label: 'Lead Inactive / Missed',icon: <Clock className="w-3.5 h-3.5" />,       color: 'bg-amber-50 text-amber-700 border-amber-200' },
  'task-overdue':      { label: 'Task Overdue',           icon: <AlertTriangle className="w-3.5 h-3.5" />,color: 'bg-rose-50 text-rose-700 border-rose-200' },
  'site-visit-created':{ label: 'Site Visit Scheduled',  icon: <Calendar className="w-3.5 h-3.5" />,   color: 'bg-purple-50 text-purple-700 border-purple-200' },
  'booking-confirmed': { label: 'Booking Confirmed',     icon: <CheckSquare className="w-3.5 h-3.5" />, color: 'bg-emerald-50 text-emerald-700 border-emerald-200' },
  'payment-overdue':   { label: 'Payment Overdue',       icon: <AlertTriangle className="w-3.5 h-3.5" />,color: 'bg-rose-50 text-rose-700 border-rose-200' },
};

const ACTION_LABELS: Record<ActionType, { label: string; icon: React.ReactNode }> = {
  'assign-owner':   { label: 'Assign Owner',          icon: <Users className="w-3 h-3" /> },
  'create-task':    { label: 'Create Task',            icon: <CheckSquare className="w-3 h-3" /> },
  'update-stage':   { label: 'Update Stage',           icon: <TrendingUp className="w-3 h-3" /> },
  'add-tag':        { label: 'Add Tag',                icon: <Filter className="w-3 h-3" /> },
  'send-whatsapp':  { label: 'Send WhatsApp',          icon: <MessageSquare className="w-3 h-3" /> },
  'send-email':     { label: 'Send Email',             icon: <Mail className="w-3 h-3" /> },
  'send-sms':       { label: 'Send SMS',               icon: <Phone className="w-3 h-3" /> },
  'notify-manager': { label: 'Notify Manager',         icon: <Bell className="w-3 h-3" /> },
  'create-followup':{ label: 'Create Follow-up',       icon: <Calendar className="w-3 h-3" /> },
};

const CATEGORY_COLORS: Record<string, string> = {
  lead:          'bg-blue-50 text-blue-700',
  communication: 'bg-emerald-50 text-emerald-700',
  task:          'bg-purple-50 text-purple-700',
  'post-sales':  'bg-amber-50 text-amber-700',
};

// ── Automation Log Mock ─────────────────────────────────────────────────────────
const AUTOMATION_LOGS = [
  { id: 'l1', workflow: 'New Lead Auto-Assignment', trigger: 'New lead from Meta Ads', lead: 'Priya Sharma', result: 'Success', time: '10 min ago' },
  { id: 'l2', workflow: 'Missed Call WhatsApp Followup', trigger: 'Missed call from Deepak Gupta', lead: 'Deepak Gupta', result: 'Success', time: '1h ago' },
  { id: 'l3', workflow: 'Site Visit Reminder', trigger: 'Site visit scheduled for Kavita Rao', lead: 'Kavita Rao', result: 'Success', time: '3h ago' },
  { id: 'l4', workflow: 'Hot Lead Stage Escalation', trigger: 'AI score crossed 80 — Rohan Mehta', lead: 'Rohan Mehta', result: 'Success', time: '4h ago' },
  { id: 'l5', workflow: 'Booking Confirmation Package', trigger: 'Booking confirmed — Anita Kulkarni', lead: 'Anita Kulkarni', result: 'Success', time: '2d ago' },
  { id: 'l6', workflow: 'New Lead Auto-Assignment', trigger: 'New lead from Google Ads', lead: 'Amit Verma', result: 'Failed', time: '2d ago' },
];

// ── Workflow Card ──────────────────────────────────────────────────────────────
function WorkflowCard({ wf, onToggle, onEdit }: { wf: Workflow; onToggle: (id: string) => void; onEdit: (wf: Workflow) => void }) {
  const trigCfg = TRIGGER_LABELS[wf.trigger];
  const lastRun = wf.lastRun
    ? formatDate(wf.lastRun)
    : 'Never';

  return (
    <div className={`bg-white rounded-2xl border p-5 transition-all hover:shadow-md ${wf.isActive ? 'border-slate-200' : 'border-slate-100 opacity-70'}`}>
      <div className="flex items-start justify-between gap-3 mb-3">
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2 mb-1">
            <span className={`text-[10px] font-bold px-2 py-0.5 rounded capitalize ${CATEGORY_COLORS[wf.category]}`}>
              {wf.category}
            </span>
            {!wf.isActive && <span className="text-[10px] font-bold text-slate-400 bg-slate-100 px-2 py-0.5 rounded">Paused</span>}
          </div>
          <h3 className="text-sm font-bold text-slate-900">{wf.name}</h3>
          <p className="text-xs text-slate-500 mt-0.5 line-clamp-1">{wf.description}</p>
        </div>

        {/* Toggle */}
        <button type="button" onClick={() => onToggle(wf.id)} className="cursor-pointer shrink-0">
          {wf.isActive
            ? <ToggleRight className="w-8 h-8 text-[#00AFD1]" />
            : <ToggleLeft className="w-8 h-8 text-slate-300" />
          }
        </button>
      </div>

      {/* Flow preview */}
      <div className="flex items-center gap-2 mb-3 overflow-x-auto pb-1">
        {/* Trigger */}
        <span className={`flex items-center gap-1 px-2.5 py-1 rounded-lg text-[10.5px] font-semibold border shrink-0 ${trigCfg.color}`}>
          {trigCfg.icon}
          {trigCfg.label}
        </span>

        <ArrowRight className="w-3.5 h-3.5 text-slate-300 shrink-0" />

        {/* Conditions */}
        {wf.conditions.length > 0 && (
          <>
            <span className="flex items-center gap-1 px-2.5 py-1 rounded-lg text-[10.5px] font-semibold bg-slate-50 border border-slate-200 text-slate-600 shrink-0">
              <Filter className="w-3 h-3" />
              {wf.conditions.length} condition{wf.conditions.length > 1 ? 's' : ''}
            </span>
            <ArrowRight className="w-3.5 h-3.5 text-slate-300 shrink-0" />
          </>
        )}

        {/* Actions */}
        {wf.actions.map((act, i) => {
          const acCfg = ACTION_LABELS[act.type];
          return (
            <React.Fragment key={act.id}>
              {i > 0 && <ArrowRight className="w-3 h-3 text-slate-300 shrink-0" />}
              <span className="flex items-center gap-1 px-2.5 py-1 rounded-lg text-[10.5px] font-semibold bg-[#00AFD1]/8 border border-[#00AFD1]/20 text-[#00AFD1] shrink-0">
                {acCfg.icon}
                {acCfg.label}
              </span>
            </React.Fragment>
          );
        })}
      </div>

      {/* Stats row */}
      <div className="flex items-center justify-between text-[10.5px] text-slate-400 pt-3 border-t border-slate-100">
        <div className="flex items-center gap-4">
          <span><strong className="text-slate-600">{formatNumber(wf.runsTotal)}</strong> runs</span>
          <span>
            <strong className={wf.successRate >= 95 ? 'text-emerald-600' : wf.successRate >= 80 ? 'text-amber-600' : 'text-rose-600'}>
              {wf.successRate}%
            </strong> success
          </span>
          <span>Last: {lastRun}</span>
        </div>
        <div className="flex items-center gap-1">
          <button type="button" onClick={() => onEdit(wf)} className="p-1.5 rounded-lg hover:bg-slate-100 text-slate-400 hover:text-slate-700 cursor-pointer transition-all" title="Edit">
            <Edit3 className="w-3.5 h-3.5" />
          </button>
          {isDemoModeAllowed() && (
            <button type="button" className="p-1.5 rounded-lg hover:bg-slate-100 text-slate-400 hover:text-slate-700 cursor-pointer transition-all" title="Test Run">
              <TestTube2 className="w-3.5 h-3.5" />
            </button>
          )}
          <button type="button" className="p-1.5 rounded-lg hover:bg-slate-100 text-slate-400 hover:text-slate-700 cursor-pointer transition-all" title="Duplicate">
            <Copy className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>
    </div>
  );
}

// ── Main Component ─────────────────────────────────────────────────────────────
export default function AutomationView() {
  const [workflows, setWorkflows] = useState<Workflow[]>(MOCK_WORKFLOWS);
  const [activeTab, setActiveTab] = useState<'workflows' | 'logs'>('workflows');
  const [categoryFilter, setCategoryFilter] = useState<'all' | Workflow['category']>('all');
  const [search, setSearch] = useState('');
  const [showBuilder, setShowBuilder] = useState(false);
  const [editingWf, setEditingWf] = useState<Workflow | null>(null);

  const filtered = workflows.filter(wf => {
    const matchCat = categoryFilter === 'all' || wf.category === categoryFilter;
    const matchSearch = !search || wf.name.toLowerCase().includes(search.toLowerCase()) || wf.description.toLowerCase().includes(search.toLowerCase());
    return matchCat && matchSearch;
  });

  const activeCount = workflows.filter(w => w.isActive).length;
  const totalRuns = workflows.reduce((s, w) => s + w.runsTotal, 0);

  const handleToggle = (id: string) => {
    setWorkflows(prev => prev.map(w => w.id === id ? { ...w, isActive: !w.isActive } : w));
  };

  return (
    <div className="space-y-4 animate-in fade-in duration-200">
      {/* Header */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-xs px-5 py-4 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold text-slate-900 flex items-center gap-2">
            <span className="w-8 h-8 rounded-xl bg-purple-50 flex items-center justify-center">
              <Zap className="w-4 h-4 text-purple-600" />
            </span>
            Automation Workflows
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">Build trigger-based workflows to automate lead nurturing and team actions</p>
        </div>
        <button
          type="button"
          onClick={() => { setEditingWf(null); setShowBuilder(true); }}
          className="flex items-center gap-1.5 px-4 py-2 bg-[#00AFD1] hover:bg-[#0098b8] text-white rounded-xl text-sm font-bold transition-all shadow-sm cursor-pointer"
        >
          <Plus className="w-4 h-4" />
          New Workflow
        </button>
      </div>

      {/* Stats */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        {[
          { label: 'Active Workflows', value: activeCount, color: 'text-emerald-600' },
          { label: 'Total Workflows', value: workflows.length, color: 'text-slate-800' },
          { label: 'Total Executions', value: formatNumber(totalRuns), color: 'text-[#00AFD1]' },
          { label: 'Avg Success Rate', value: `${Math.round(workflows.reduce((s, w) => s + w.successRate, 0) / workflows.length)}%`, color: 'text-purple-600' },
        ].map(s => (
          <div key={s.label} className="bg-white rounded-xl border border-slate-200 p-4">
            <p className="text-xs text-slate-500">{s.label}</p>
            <p className={`text-2xl font-black mt-1 ${s.color}`}>{s.value}</p>
          </div>
        ))}
      </div>

      {/* Tabs */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
        <div className="flex items-center border-b border-slate-100">
          {(['workflows', 'logs'] as const).map(tab => (
            <button
              key={tab}
              type="button"
              onClick={() => setActiveTab(tab)}
              className={`flex items-center gap-1.5 px-5 py-3 text-xs font-semibold border-b-2 capitalize transition-all cursor-pointer ${
                activeTab === tab ? 'text-[#00AFD1] border-[#00AFD1] bg-[#00AFD1]/5' : 'text-slate-500 border-transparent hover:text-slate-700 hover:bg-slate-50'
              }`}
            >
              {tab === 'workflows' ? <Zap className="w-3.5 h-3.5" /> : <Activity className="w-3.5 h-3.5" />}
              {tab === 'workflows' ? 'Workflows' : 'Execution Logs'}
            </button>
          ))}
        </div>

        <div className="p-5">
          {activeTab === 'workflows' && (
            <div className="space-y-4">
              {/* Filters */}
              <div className="flex items-center gap-2 flex-wrap">
                <div className="relative flex-1 min-w-[200px]">
                  <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-slate-400" />
                  <input type="text" value={search} onChange={e => setSearch(e.target.value)} placeholder="Search workflows..." className="w-full pl-9 pr-3 py-2 rounded-xl border border-slate-200 text-xs focus:outline-none focus:border-[#00AFD1] bg-slate-50 transition-all" />
                </div>
                {(['all', 'lead', 'communication', 'task', 'post-sales'] as const).map(cat => (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => setCategoryFilter(cat)}
                    className={`px-3 py-2 rounded-xl text-xs font-semibold capitalize cursor-pointer transition-all border ${
                      categoryFilter === cat ? 'bg-slate-800 text-white border-slate-800' : 'border-slate-200 text-slate-500 hover:border-slate-300 hover:text-slate-700'
                    }`}
                  >
                    {cat === 'all' ? 'All' : cat}
                  </button>
                ))}
              </div>

              {/* Grid */}
              {filtered.length === 0 ? (
                <EmptyState type="no-results" />
              ) : (
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                  {filtered.map(wf => (
                    <WorkflowCard key={wf.id} wf={wf} onToggle={handleToggle} onEdit={wf => { setEditingWf(wf); setShowBuilder(true); }} />
                  ))}
                </div>
              )}
            </div>
          )}

          {activeTab === 'logs' && (
            <div className="space-y-3">
              <div className="overflow-x-auto">
                <table className="w-full text-xs">
                  <thead>
                    <tr className="bg-slate-50 border-b border-slate-100">
                      {['Workflow', 'Trigger Event', 'Lead', 'Result', 'Time'].map(h => (
                        <th key={h} className="text-left px-4 py-2.5 font-bold text-slate-500 uppercase tracking-wide text-[9.5px]">{h}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-50">
                    {AUTOMATION_LOGS.map(log => (
                      <tr key={log.id} className="hover:bg-slate-50">
                        <td className="px-4 py-3 font-semibold text-slate-700">{log.workflow}</td>
                        <td className="px-4 py-3 text-slate-500">{log.trigger}</td>
                        <td className="px-4 py-3 font-semibold text-[#00AFD1]">{log.lead}</td>
                        <td className="px-4 py-3">
                          <span className={`flex items-center gap-1 w-fit px-2 py-0.5 rounded text-[10px] font-bold ${
                            log.result === 'Success' ? 'bg-emerald-50 text-emerald-700' : 'bg-rose-50 text-rose-700'
                          }`}>
                            {log.result === 'Success' ? <Check className="w-3 h-3" /> : <X className="w-3 h-3" />}
                            {log.result}
                          </span>
                        </td>
                        <td className="px-4 py-3 text-slate-400">{log.time}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Workflow Builder Modal */}
      <Modal
        isOpen={showBuilder}
        onClose={() => { setShowBuilder(false); setEditingWf(null); }}
        title={editingWf ? `Edit: ${editingWf.name}` : 'Create New Workflow'}
        subtitle="Configure trigger, conditions, and actions"
        size="2xl"
        footer={
          <>
            <button type="button" onClick={() => { setShowBuilder(false); setEditingWf(null); }} className="px-4 py-2 rounded-xl text-sm font-semibold text-slate-700 hover:bg-slate-100 cursor-pointer">Cancel</button>
            {isDemoModeAllowed() && (
              <button type="button" className="flex items-center gap-1.5 px-4 py-2 rounded-xl text-sm font-bold bg-slate-700 text-white hover:bg-slate-800 cursor-pointer">
                <TestTube2 className="w-3.5 h-3.5" />
                Test Run
              </button>
            )}
            <button type="button" onClick={() => setShowBuilder(false)} className="flex items-center gap-1.5 px-4 py-2 rounded-xl text-sm font-bold bg-[#00AFD1] text-white hover:bg-[#0098b8] cursor-pointer">
              <Save className="w-3.5 h-3.5" />
              Save Workflow
            </button>
          </>
        }
      >
        <div className="space-y-5">
          {/* Name */}
          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">Workflow Name <span className="text-rose-500">*</span></label>
            <input className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm focus:outline-none focus:border-[#00AFD1] transition-all" defaultValue={editingWf?.name} placeholder="e.g. New Lead Auto-Assignment" />
          </div>

          {/* Trigger */}
          <div>
            <label className="block text-xs font-bold text-slate-700 mb-2">⚡ Trigger — When this happens</label>
            <div className="grid grid-cols-2 gap-2">
              {(Object.keys(TRIGGER_LABELS) as TriggerType[]).map(t => (
                <button
                  key={t}
                  type="button"
                  className={`flex items-center gap-2 px-3 py-2.5 rounded-xl text-xs font-semibold border text-left cursor-pointer transition-all ${
                    (editingWf?.trigger === t) ? 'border-[#00AFD1] bg-[#00AFD1]/5 text-[#00AFD1]' : 'border-slate-200 text-slate-600 hover:border-slate-300'
                  }`}
                >
                  {TRIGGER_LABELS[t].icon}
                  {TRIGGER_LABELS[t].label}
                </button>
              ))}
            </div>
          </div>

          {/* Actions */}
          <div>
            <label className="block text-xs font-bold text-slate-700 mb-2">🎯 Actions — Then do this</label>
            <div className="grid grid-cols-3 gap-2">
              {(Object.keys(ACTION_LABELS) as ActionType[]).map(a => (
                <button
                  key={a}
                  type="button"
                  className="flex items-center gap-2 px-3 py-2.5 rounded-xl text-xs font-semibold border border-slate-200 text-slate-600 hover:border-[#00AFD1] hover:text-[#00AFD1] hover:bg-[#00AFD1]/5 text-left cursor-pointer transition-all"
                >
                  {ACTION_LABELS[a].icon}
                  {ACTION_LABELS[a].label}
                </button>
              ))}
            </div>
          </div>
        </div>
      </Modal>
    </div>
  );
}

