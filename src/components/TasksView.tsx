import React, { useState, useMemo } from 'react';
import {
  CheckSquare, Plus, Search, Filter, Clock, AlertCircle,
  CheckCircle2, Circle, Calendar, User, Tag, ChevronDown,
  MoreHorizontal, Repeat, Link2, Building2, Phone, Trash2,
  Edit3, Star, Archive, SortAsc, LayoutGrid, List,
  Lock, Timer, AlertTriangle, ArrowRight, Hourglass
} from 'lucide-react';
import { Badge, getPriorityVariant, getTaskStatusVariant } from './shared/Badge';
import { EmptyState } from './shared/EmptyState';
import { Modal, Field, inputCls, selectCls, textareaCls } from './shared/Modal';
import { formatDateOnly } from '../utils/formatUtils';

// ── Types ──────────────────────────────────────────────────────────────────────
type TaskStatus = 'Open' | 'In Progress' | 'Done' | 'Overdue' | 'Cancelled';
type TaskPriority = 'High' | 'Medium' | 'Low';
type TaskType = 'Call' | 'Site Visit' | 'Follow-up' | 'Email' | 'Meeting' | 'Document' | 'Other';

interface Task {
  id: string;
  title: string;
  description?: string;
  type: TaskType;
  status: TaskStatus;
  priority: TaskPriority;
  dueDate: string;
  dueTime?: string;
  assignedTo: string;
  assignedToId: string;
  relatedLead?: string;
  relatedProject?: string;
  tags: string[];
  recurring?: 'daily' | 'weekly' | 'monthly';
  completedAt?: string;
  createdAt: string;
  starred: boolean;
  estimatedDuration?: string;
  prerequisiteTaskId?: string;
}

// ── Mock Data ──────────────────────────────────────────────────────────────────
const MOCK_TASKS: Task[] = [
  { id: 't1', title: 'Call Priya Sharma for site visit confirmation', type: 'Call', status: 'Open', priority: 'High', dueDate: '2026-07-23', dueTime: '11:00', assignedTo: 'Raj Kumar', assignedToId: 'emp_2', relatedLead: 'Priya Sharma', relatedProject: 'Growmore Heights', tags: ['hot-lead', 'site-visit'], createdAt: '2026-07-22T10:00:00', starred: true, estimatedDuration: '30 mins' },
  { id: 't2', title: 'Send floor plans to Rohan Mehta', type: 'Email', status: 'Open', priority: 'Medium', dueDate: '2026-07-23', dueTime: '14:00', assignedTo: 'Sneha Tiwari', assignedToId: 'emp_11', relatedLead: 'Rohan Mehta', relatedProject: 'Shree Saphale City', tags: ['documentation'], createdAt: '2026-07-22T11:00:00', starred: false, estimatedDuration: '45 mins', prerequisiteTaskId: 't1' },
  { id: 't3', title: 'Schedule site visit for Kavita Rao', type: 'Site Visit', status: 'In Progress', priority: 'High', dueDate: '2026-07-23', dueTime: '11:00', assignedTo: 'Raj Kumar', assignedToId: 'emp_2', relatedLead: 'Kavita Rao', relatedProject: 'Boisar Township', tags: ['confirmed'], createdAt: '2026-07-22T09:00:00', starred: false, estimatedDuration: '2 hours', prerequisiteTaskId: 't1' },
  { id: 't4', title: 'Follow up with Amit Verma on project brochure', type: 'Follow-up', status: 'Open', priority: 'Low', dueDate: '2026-07-24', assignedTo: 'Meera Singh', assignedToId: 'emp_4', relatedLead: 'Amit Verma', tags: ['cold-lead'], createdAt: '2026-07-21T10:00:00', starred: false, estimatedDuration: '20 mins' },
  { id: 't5', title: 'Prepare payment schedule for Anita Kulkarni', type: 'Document', status: 'Done', priority: 'High', dueDate: '2026-07-22', assignedTo: 'Raj Kumar', assignedToId: 'emp_2', relatedLead: 'Anita Kulkarni', relatedProject: 'Boisar Township', tags: ['booked'], completedAt: '2026-07-22T15:30:00', createdAt: '2026-07-21T14:00:00', starred: false, estimatedDuration: '1.5 hours' },
  { id: 't6', title: 'Daily follow-up check — all overdue leads', type: 'Follow-up', status: 'Overdue', priority: 'High', dueDate: '2026-07-22', dueTime: '09:00', assignedTo: 'Sneha Tiwari', assignedToId: 'emp_11', tags: ['overdue', 'team-task'], recurring: 'daily', createdAt: '2026-07-20T09:00:00', starred: false, estimatedDuration: '1 hour' },
  { id: 't7', title: 'Weekly performance review meeting', type: 'Meeting', status: 'Open', priority: 'Medium', dueDate: '2026-07-25', dueTime: '10:00', assignedTo: 'All Team', assignedToId: 'emp_1', tags: ['team'], recurring: 'weekly', createdAt: '2026-07-20T10:00:00', starred: true, estimatedDuration: '1.5 hours' },
  { id: 't8', title: 'Update lead status for 12 untouched leads', type: 'Other', status: 'Open', priority: 'Medium', dueDate: '2026-07-23', assignedTo: 'Raj Kumar', assignedToId: 'emp_2', tags: ['admin'], createdAt: '2026-07-23T08:00:00', starred: false, estimatedDuration: '40 mins' },
  { id: 't9', title: 'Call back Deepak Gupta (missed call)', type: 'Call', status: 'Overdue', priority: 'High', dueDate: '2026-07-23', dueTime: '10:00', assignedTo: 'Meera Singh', assignedToId: 'emp_4', relatedLead: 'Deepak Gupta', relatedProject: 'Virar Skyrise', tags: ['missed-call', 'urgent'], createdAt: '2026-07-23T09:05:00', starred: true, estimatedDuration: '15 mins', prerequisiteTaskId: 't6' },
  { id: 't10', title: 'Send WhatsApp greeting to new leads batch', type: 'Follow-up', status: 'Done', priority: 'Low', dueDate: '2026-07-21', assignedTo: 'Sneha Tiwari', assignedToId: 'emp_11', tags: ['automation'], completedAt: '2026-07-21T12:00:00', createdAt: '2026-07-21T11:00:00', starred: false, estimatedDuration: '1 hour' },
];

const TYPE_ICONS: Record<TaskType, React.ReactNode> = {
  'Call':       <Phone className="w-3.5 h-3.5" />,
  'Site Visit': <Building2 className="w-3.5 h-3.5" />,
  'Follow-up':  <Clock className="w-3.5 h-3.5" />,
  'Email':      <CheckSquare className="w-3.5 h-3.5" />,
  'Meeting':    <Calendar className="w-3.5 h-3.5" />,
  'Document':   <CheckSquare className="w-3.5 h-3.5" />,
  'Other':      <CheckSquare className="w-3.5 h-3.5" />,
};

const TYPE_COLORS: Record<TaskType, string> = {
  'Call':       'bg-blue-50 text-blue-600',
  'Site Visit': 'bg-purple-50 text-purple-600',
  'Follow-up':  'bg-amber-50 text-amber-600',
  'Email':      'bg-violet-50 text-violet-600',
  'Meeting':    'bg-teal-50 text-teal-600',
  'Document':   'bg-slate-100 text-slate-600',
  'Other':      'bg-slate-100 text-slate-600',
};

function isOverdue(task: Task) {
  if (task.status === 'Done' || task.status === 'Cancelled') return false;
  const due = new Date(task.dueDate + (task.dueTime ? 'T' + task.dueTime : 'T23:59'));
  return due < new Date();
}

function formatDue(task: Task) {
  const d = new Date(task.dueDate);
  const today = new Date(); today.setHours(0,0,0,0);
  const tomorrow = new Date(today); tomorrow.setDate(tomorrow.getDate()+1);
  const due = new Date(task.dueDate); due.setHours(0,0,0,0);
  if (due.getTime() === today.getTime()) return `Today${task.dueTime ? ' · ' + task.dueTime : ''}`;
  if (due.getTime() === tomorrow.getTime()) return `Tomorrow${task.dueTime ? ' · ' + task.dueTime : ''}`;
  return formatDateOnly(d) + (task.dueTime ? ' · ' + task.dueTime : '');
}

function formatCompletionDuration(createdAt: string, completedAt?: string): string | null {
  if (!completedAt) return null;
  const start = new Date(createdAt).getTime();
  const end = new Date(completedAt).getTime();
  if (isNaN(start) || isNaN(end) || end < start) return null;

  const diffMinutes = Math.max(1, Math.round((end - start) / (1000 * 60)));
  if (diffMinutes < 60) return `${diffMinutes}m`;
  
  const diffHours = Math.floor(diffMinutes / 60);
  const remMinutes = diffMinutes % 60;
  if (diffHours < 24) {
    return remMinutes > 0 ? `${diffHours}h ${remMinutes}m` : `${diffHours}h`;
  }

  const diffDays = Math.floor(diffHours / 24);
  const remHours = diffHours % 24;
  return remHours > 0 ? `${diffDays}d ${remHours}h` : `${diffDays}d`;
}

// ── Task Card ──────────────────────────────────────────────────────────────────
function TaskCard({
  task,
  allTasks,
  onToggle,
  onStar
}: {
  task: Task;
  allTasks: Task[];
  onToggle: (id: string) => void;
  onStar: (id: string) => void;
}) {
  const overdue = isOverdue(task);
  const isDone = task.status === 'Done';

  // Find prerequisite task if set
  const prereqTask = task.prerequisiteTaskId
    ? allTasks.find(t => t.id === task.prerequisiteTaskId)
    : null;

  const prereqPending = prereqTask && prereqTask.status !== 'Done';
  const completedDuration = formatCompletionDuration(task.createdAt, task.completedAt);

  return (
    <div className={`bg-white rounded-xl border px-4 py-3 flex items-start gap-3 hover:shadow-sm transition-all group ${
      isDone ? 'border-slate-100 opacity-75' : prereqPending ? 'border-amber-200 bg-amber-50/20' : overdue ? 'border-rose-200' : 'border-slate-200'
    }`}>
      {/* Checkbox */}
      <button
        type="button"
        onClick={() => onToggle(task.id)}
        className="mt-0.5 shrink-0 cursor-pointer hover:scale-110 transition-transform relative"
        title={prereqPending ? `Prerequisite "${prereqTask.title}" must be completed first!` : isDone ? 'Mark Incomplete' : 'Mark Completed'}
      >
        {isDone ? (
          <CheckCircle2 className="w-5 h-5 text-emerald-500" />
        ) : prereqPending ? (
          <div className="relative">
            <Circle className="w-5 h-5 text-amber-400" />
            <Lock className="w-2.5 h-2.5 text-amber-600 absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2" />
          </div>
        ) : (
          <Circle className="w-5 h-5 text-slate-300 hover:text-[#00AFD1]" />
        )}
      </button>

      {/* Content */}
      <div className="flex-1 min-w-0">
        <div className="flex items-start justify-between gap-2">
          <p className={`text-sm font-semibold leading-snug ${isDone ? 'line-through text-slate-400' : 'text-slate-800'}`}>
            {task.title}
          </p>
          <div className="flex items-center gap-1 shrink-0">
            <button type="button" onClick={() => onStar(task.id)} className="opacity-0 group-hover:opacity-100 cursor-pointer transition-opacity">
              <Star className={`w-3.5 h-3.5 ${task.starred ? 'fill-amber-400 text-amber-400 opacity-100' : 'text-slate-300'}`} />
            </button>
            <button type="button" className="opacity-0 group-hover:opacity-100 p-1 rounded hover:bg-slate-100 text-slate-400 cursor-pointer transition-opacity">
              <MoreHorizontal className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        <div className="flex items-center flex-wrap gap-2 mt-1.5">
          {/* Type icon */}
          <span className={`flex items-center gap-1 text-[10.5px] px-2 py-0.5 rounded-md font-medium ${TYPE_COLORS[task.type]}`}>
            {TYPE_ICONS[task.type]}
            {task.type}
          </span>

          {/* Priority */}
          <Badge variant={getPriorityVariant(task.priority)} size="xs">{task.priority}</Badge>

          {/* Estimated Task Duration */}
          {task.estimatedDuration && (
            <span className="flex items-center gap-1 text-[10.5px] px-2 py-0.5 rounded-md font-medium bg-indigo-50 text-indigo-700 border border-indigo-100" title="Estimated Task Duration">
              <Timer className="w-3 h-3 text-indigo-500" />
              Est: {task.estimatedDuration}
            </span>
          )}

          {/* Completion Duration */}
          {isDone && completedDuration && (
            <span className="flex items-center gap-1 text-[10.5px] px-2 py-0.5 rounded-md font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200" title="Actual Time Taken to Complete Task">
              <CheckCircle2 className="w-3 h-3 text-emerald-500" />
              Completed in {completedDuration}
            </span>
          )}

          {/* Prerequisite Task Warning / Badge */}
          {prereqTask && (
            <span className={`flex items-center gap-1 text-[10.5px] px-2 py-0.5 rounded-md font-semibold ${
              prereqTask.status === 'Done'
                ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                : 'bg-amber-100/80 text-amber-800 border border-amber-300'
            }`} title={prereqPending ? `This task requires completing "${prereqTask.title}" before it can be marked completed.` : 'Prerequisite task completed'}>
              {prereqTask.status === 'Done' ? (
                <>
                  <CheckCircle2 className="w-3 h-3 text-emerald-500" />
                  <span className="truncate max-w-[160px]">Prereq: {prereqTask.title}</span>
                </>
              ) : (
                <>
                  <Lock className="w-3 h-3 text-amber-600" />
                  <span className="truncate max-w-[160px]">Complete before: {prereqTask.title}</span>
                </>
              )}
            </span>
          )}

          {/* Due date */}
          <span className={`flex items-center gap-1 text-[10.5px] font-medium ${overdue ? 'text-rose-600' : 'text-slate-500'}`}>
            <Clock className="w-3 h-3" />
            {formatDue(task)}
            {overdue && <AlertCircle className="w-3 h-3" />}
          </span>

          {/* Recurring */}
          {task.recurring && (
            <span className="flex items-center gap-1 text-[10px] text-slate-400">
              <Repeat className="w-3 h-3" />
              {task.recurring}
            </span>
          )}

          {/* Assignee */}
          <span className="flex items-center gap-1 text-[10.5px] text-slate-400 ml-auto">
            <User className="w-3 h-3" />
            {task.assignedTo}
          </span>
        </div>

        {/* Links */}
        <div className="flex items-center gap-3 mt-1">
          {task.relatedLead && (
            <span className="flex items-center gap-1 text-[10px] text-[#00AFD1] font-medium">
              <Link2 className="w-2.5 h-2.5" />
              {task.relatedLead}
            </span>
          )}
          {task.relatedProject && (
            <span className="flex items-center gap-1 text-[10px] text-slate-400 font-medium">
              <Building2 className="w-2.5 h-2.5" />
              {task.relatedProject}
            </span>
          )}
        </div>
      </div>
    </div>
  );
}

// ── Main Component ─────────────────────────────────────────────────────────────
export default function TasksView() {
  const [tasks, setTasks] = useState<Task[]>(MOCK_TASKS);
  const [activeTab, setActiveTab] = useState<'all' | 'mine' | 'today' | 'overdue' | 'done'>('all');
  const [search, setSearch] = useState('');
  const [priorityFilter, setPriorityFilter] = useState<TaskPriority | 'all'>('all');
  const [typeFilter, setTypeFilter] = useState<TaskType | 'all'>('all');
  const [sortBy, setSortBy] = useState<'due' | 'priority' | 'created'>('due');
  const [showNewTaskModal, setShowNewTaskModal] = useState(false);

  // Prerequisite Restriction Modal State
  const [blockedPrereqModal, setBlockedPrereqModal] = useState<{
    targetTask: Task;
    prerequisiteTask: Task;
  } | null>(null);

  // New task form state
  const [newTask, setNewTask] = useState({
    title: '',
    type: 'Call' as TaskType,
    priority: 'Medium' as TaskPriority,
    dueDate: '',
    assignedTo: 'Raj Kumar',
    notes: '',
    estimatedDuration: '30 mins',
    prerequisiteTaskId: '',
  });

  const filtered = useMemo(() => {
    let list = tasks.filter(t => {
      const matchSearch = !search || t.title.toLowerCase().includes(search.toLowerCase()) || t.relatedLead?.toLowerCase().includes(search.toLowerCase());
      const matchPriority = priorityFilter === 'all' || t.priority === priorityFilter;
      const matchType = typeFilter === 'all' || t.type === typeFilter;

      let matchTab = true;
      const today = new Date().toDateString();
      if (activeTab === 'mine') matchTab = t.assignedToId === 'emp_2';
      if (activeTab === 'today') matchTab = new Date(t.dueDate).toDateString() === today;
      if (activeTab === 'overdue') matchTab = isOverdue(t);
      if (activeTab === 'done') matchTab = t.status === 'Done';
      else if (activeTab !== 'all') matchTab = matchTab && t.status !== 'Done';

      return matchSearch && matchPriority && matchType && matchTab;
    });

    list.sort((a, b) => {
      if (sortBy === 'due') return a.dueDate.localeCompare(b.dueDate);
      if (sortBy === 'priority') {
        const p = { High: 0, Medium: 1, Low: 2 };
        return p[a.priority] - p[b.priority];
      }
      return b.createdAt.localeCompare(a.createdAt);
    });

    return list;
  }, [tasks, activeTab, search, priorityFilter, typeFilter, sortBy]);

  const counts = useMemo(() => ({
    all: tasks.filter(t => t.status !== 'Done').length,
    mine: tasks.filter(t => t.assignedToId === 'emp_2' && t.status !== 'Done').length,
    today: tasks.filter(t => new Date(t.dueDate).toDateString() === new Date().toDateString() && t.status !== 'Done').length,
    overdue: tasks.filter(isOverdue).length,
    done: tasks.filter(t => t.status === 'Done').length,
  }), [tasks]);

  const handleToggle = (id: string) => {
    const target = tasks.find(t => t.id === id);
    if (!target) return;

    // Check if trying to complete an uncompleted task with a pending prerequisite
    if (target.status !== 'Done' && target.prerequisiteTaskId) {
      const prereq = tasks.find(t => t.id === target.prerequisiteTaskId);
      if (prereq && prereq.status !== 'Done') {
        setBlockedPrereqModal({ targetTask: target, prerequisiteTask: prereq });
        return;
      }
    }

    setTasks(prev => prev.map(t => t.id === id
      ? { ...t, status: t.status === 'Done' ? 'Open' : 'Done', completedAt: t.status !== 'Done' ? new Date().toISOString() : undefined }
      : t
    ));
  };

  const handleResolvePrereqAndComplete = () => {
    if (!blockedPrereqModal) return;
    const { targetTask, prerequisiteTask } = blockedPrereqModal;
    const now = new Date().toISOString();

    setTasks(prev => prev.map(t => {
      if (t.id === prerequisiteTask.id) {
        return { ...t, status: 'Done', completedAt: now };
      }
      if (t.id === targetTask.id) {
        return { ...t, status: 'Done', completedAt: now };
      }
      return t;
    }));

    setBlockedPrereqModal(null);
  };

  const handleStar = (id: string) => {
    setTasks(prev => prev.map(t => t.id === id ? { ...t, starred: !t.starred } : t));
  };

  const createTask = () => {
    if (!newTask.title || !newTask.dueDate) return;
    const t: Task = {
      id: `t${Date.now()}`,
      title: newTask.title,
      type: newTask.type,
      status: 'Open',
      priority: newTask.priority,
      dueDate: newTask.dueDate,
      assignedTo: newTask.assignedTo,
      assignedToId: 'emp_2',
      description: newTask.notes,
      tags: [],
      createdAt: new Date().toISOString(),
      starred: false,
      estimatedDuration: newTask.estimatedDuration || '30 mins',
      prerequisiteTaskId: newTask.prerequisiteTaskId || undefined,
    };
    setTasks(prev => [t, ...prev]);
    setNewTask({ title: '', type: 'Call', priority: 'Medium', dueDate: '', assignedTo: 'Raj Kumar', notes: '', estimatedDuration: '30 mins', prerequisiteTaskId: '' });
    setShowNewTaskModal(false);
  };

  const TABS = [
    { key: 'all', label: 'All Tasks' },
    { key: 'mine', label: 'My Tasks' },
    { key: 'today', label: "Today's Agenda" },
    { key: 'overdue', label: 'Overdue' },
    { key: 'done', label: 'Completed' },
  ] as const;

  return (
    <div className="space-y-4 animate-in fade-in duration-200">
      {/* Header */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-xs px-5 py-4 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold text-slate-900 flex items-center gap-2">
            <span className="w-8 h-8 rounded-xl bg-purple-50 flex items-center justify-center">
              <CheckSquare className="w-4 h-4 text-purple-600" />
            </span>
            Tasks & Activity
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">Track follow-ups, site visits, estimated task durations & task prerequisites</p>
        </div>
        <button
          type="button"
          onClick={() => setShowNewTaskModal(true)}
          className="flex items-center gap-1.5 px-4 py-2 bg-[#00AFD1] hover:bg-[#0098b8] text-white rounded-xl text-sm font-bold transition-all shadow-sm cursor-pointer"
        >
          <Plus className="w-4 h-4" />
          New Task
        </button>
      </div>

      {/* KPI strip */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        {[
          { label: 'Open Tasks', value: tasks.filter(t => t.status === 'Open').length, color: 'text-blue-600', bg: 'bg-blue-50' },
          { label: 'In Progress', value: tasks.filter(t => t.status === 'In Progress').length, color: 'text-amber-600', bg: 'bg-amber-50' },
          { label: 'Overdue', value: tasks.filter(isOverdue).length, color: 'text-rose-600', bg: 'bg-rose-50' },
          { label: 'Done Today', value: tasks.filter(t => t.status === 'Done' && t.completedAt && new Date(t.completedAt).toDateString() === new Date().toDateString()).length, color: 'text-emerald-600', bg: 'bg-emerald-50' },
        ].map(kpi => (
          <div key={kpi.label} className="bg-white rounded-xl border border-slate-200 p-4">
            <p className="text-xs text-slate-500 font-medium">{kpi.label}</p>
            <p className={`text-2xl font-black mt-1 ${kpi.color}`}>{kpi.value}</p>
          </div>
        ))}
      </div>

      {/* Tab nav + filters */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
        {/* Tabs */}
        <div className="flex items-center gap-0 border-b border-slate-100 overflow-x-auto">
          {TABS.map(tab => (
            <button
              key={tab.key}
              type="button"
              onClick={() => setActiveTab(tab.key)}
              className={`flex items-center gap-1.5 px-4 py-3 text-xs font-semibold whitespace-nowrap border-b-2 transition-all cursor-pointer ${
                activeTab === tab.key
                  ? 'text-[#00AFD1] border-[#00AFD1] bg-[#00AFD1]/5'
                  : 'text-slate-500 border-transparent hover:text-slate-700 hover:bg-slate-50'
              }`}
            >
              {tab.label}
              {counts[tab.key] > 0 && (
                <span className={`px-1.5 py-0.5 rounded-full text-[9px] font-black ${
                  activeTab === tab.key ? 'bg-[#00AFD1] text-white' :
                  tab.key === 'overdue' ? 'bg-rose-100 text-rose-600' : 'bg-slate-100 text-slate-600'
                }`}>
                  {counts[tab.key]}
                </span>
              )}
            </button>
          ))}
        </div>

        {/* Filters */}
        <div className="flex items-center gap-2 px-4 py-3 border-b border-slate-100 flex-wrap">
          <div className="relative flex-1 min-w-[200px]">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-slate-400" />
            <input
              type="text"
              value={search}
              onChange={e => setSearch(e.target.value)}
              placeholder="Search tasks or leads..."
              className="w-full pl-9 pr-3 py-2 rounded-xl border border-slate-200 text-xs text-slate-700 focus:outline-none focus:border-[#00AFD1] bg-slate-50 transition-all"
            />
          </div>
          <select value={priorityFilter} onChange={e => setPriorityFilter(e.target.value as any)} className="px-3 py-2 rounded-xl border border-slate-200 text-xs text-slate-700 focus:outline-none focus:border-[#00AFD1] bg-white cursor-pointer">
            <option value="all">All Priorities</option>
            {(['High', 'Medium', 'Low'] as const).map(p => <option key={p}>{p}</option>)}
          </select>
          <select value={typeFilter} onChange={e => setTypeFilter(e.target.value as any)} className="px-3 py-2 rounded-xl border border-slate-200 text-xs text-slate-700 focus:outline-none focus:border-[#00AFD1] bg-white cursor-pointer">
            <option value="all">All Types</option>
            {(['Call', 'Site Visit', 'Follow-up', 'Email', 'Meeting', 'Document', 'Other'] as const).map(t => <option key={t}>{t}</option>)}
          </select>
          <select value={sortBy} onChange={e => setSortBy(e.target.value as any)} className="px-3 py-2 rounded-xl border border-slate-200 text-xs text-slate-700 focus:outline-none focus:border-[#00AFD1] bg-white cursor-pointer">
            <option value="due">Sort: Due Date</option>
            <option value="priority">Sort: Priority</option>
            <option value="created">Sort: Created</option>
          </select>
        </div>

        {/* Task List */}
        <div className="p-4 space-y-2">
          {filtered.length === 0 ? (
            <EmptyState type="no-tasks" action={{ label: 'Create Task', onClick: () => setShowNewTaskModal(true) }} />
          ) : (
            filtered.map(task => (
              <TaskCard key={task.id} task={task} allTasks={tasks} onToggle={handleToggle} onStar={handleStar} />
            ))
          )}
        </div>
      </div>

      {/* Prerequisite Task Warning Modal */}
      {blockedPrereqModal && (
        <Modal
          isOpen={true}
          onClose={() => setBlockedPrereqModal(null)}
          title="Prerequisite Task Required"
          subtitle="This task cannot be completed until its prerequisite is done"
          size="md"
          footer={
            <>
              <button
                type="button"
                onClick={() => setBlockedPrereqModal(null)}
                className="px-4 py-2 rounded-xl text-sm font-semibold text-slate-700 hover:bg-slate-100 cursor-pointer transition-all"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleResolvePrereqAndComplete}
                className="px-4 py-2 rounded-xl text-sm font-bold bg-amber-600 text-white hover:bg-amber-700 cursor-pointer transition-all flex items-center gap-1.5 shadow-sm"
              >
                <CheckCircle2 className="w-4 h-4" />
                Complete Prerequisite & Proceed
              </button>
            </>
          }
        >
          <div className="space-y-4">
            <div className="p-4 rounded-xl bg-amber-50 border border-amber-200 flex items-start gap-3">
              <div className="p-2 rounded-lg bg-amber-100 text-amber-700 shrink-0 mt-0.5">
                <Lock className="w-5 h-5" />
              </div>
              <div className="text-xs text-amber-900 leading-relaxed">
                <p className="font-bold text-sm text-amber-950 mb-1">Prerequisite Task Must Be Completed First!</p>
                To mark <strong className="text-slate-900 font-extrabold">"{blockedPrereqModal.targetTask.title}"</strong> as completed, you must first complete its assigned prerequisite task:
              </div>
            </div>

            {/* Dependency chain card */}
            <div className="bg-slate-50 border border-slate-200 rounded-xl p-3.5 space-y-3 text-xs">
              <div className="flex items-center justify-between p-2.5 bg-amber-100/60 rounded-lg border border-amber-200">
                <div className="flex items-center gap-2">
                  <Lock className="w-4 h-4 text-amber-700" />
                  <span className="font-bold text-slate-900">{blockedPrereqModal.prerequisiteTask.title}</span>
                </div>
                <span className="px-2 py-0.5 rounded text-[10px] font-black uppercase tracking-wider bg-amber-200 text-amber-900">
                  {blockedPrereqModal.prerequisiteTask.status}
                </span>
              </div>

              <div className="flex justify-center text-slate-400">
                <ArrowRight className="w-4 h-4 rotate-90" />
              </div>

              <div className="flex items-center justify-between p-2.5 bg-white rounded-lg border border-slate-200 opacity-80">
                <div className="flex items-center gap-2">
                  <Circle className="w-4 h-4 text-slate-400" />
                  <span className="font-medium text-slate-700">{blockedPrereqModal.targetTask.title}</span>
                </div>
                <span className="px-2 py-0.5 rounded text-[10px] font-bold uppercase tracking-wider bg-slate-100 text-slate-600">
                  Blocked
                </span>
              </div>
            </div>

            <p className="text-xs text-slate-500">
              Click <strong>"Complete Prerequisite & Proceed"</strong> below to automatically mark <strong className="text-slate-800">{blockedPrereqModal.prerequisiteTask.title}</strong> as Done and complete this task.
            </p>
          </div>
        </Modal>
      )}

      {/* New Task Modal */}
      <Modal
        isOpen={showNewTaskModal}
        onClose={() => setShowNewTaskModal(false)}
        title="Create New Task"
        subtitle="Add a follow-up, call, or site visit task"
        size="md"
        footer={
          <>
            <button type="button" onClick={() => setShowNewTaskModal(false)} className="px-4 py-2 rounded-xl text-sm font-semibold text-slate-700 hover:bg-slate-100 cursor-pointer transition-all">Cancel</button>
            <button type="button" onClick={createTask} className="px-4 py-2 rounded-xl text-sm font-bold bg-[#00AFD1] text-white hover:bg-[#0098b8] cursor-pointer transition-all">Create Task</button>
          </>
        }
      >
        <div className="space-y-4">
          <Field label="Task Title" required>
            <input className={inputCls} placeholder="e.g. Call Priya for site visit confirmation" value={newTask.title} onChange={e => setNewTask(p => ({ ...p, title: e.target.value }))} />
          </Field>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Task Type">
              <select className={selectCls} value={newTask.type} onChange={e => setNewTask(p => ({ ...p, type: e.target.value as TaskType }))}>
                {(['Call', 'Site Visit', 'Follow-up', 'Email', 'Meeting', 'Document', 'Other'] as const).map(t => <option key={t}>{t}</option>)}
              </select>
            </Field>
            <Field label="Priority">
              <select className={selectCls} value={newTask.priority} onChange={e => setNewTask(p => ({ ...p, priority: e.target.value as TaskPriority }))}>
                {(['High', 'Medium', 'Low'] as const).map(p => <option key={p}>{p}</option>)}
              </select>
            </Field>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Due Date" required>
              <input type="date" className={inputCls} value={newTask.dueDate} onChange={e => setNewTask(p => ({ ...p, dueDate: e.target.value }))} />
            </Field>
            <Field label="Assign To">
              <select className={selectCls} value={newTask.assignedTo} onChange={e => setNewTask(p => ({ ...p, assignedTo: e.target.value }))}>
                {['Raj Kumar', 'Sneha Tiwari', 'Meera Singh', 'Arjun Nair'].map(s => <option key={s}>{s}</option>)}
              </select>
            </Field>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Estimated Duration">
              <select className={selectCls} value={newTask.estimatedDuration} onChange={e => setNewTask(p => ({ ...p, estimatedDuration: e.target.value }))}>
                {['15 mins', '30 mins', '45 mins', '1 hour', '1.5 hours', '2 hours', '4 hours', '1 day', '2 days'].map(d => <option key={d}>{d}</option>)}
              </select>
            </Field>
            <Field label="Prerequisite Task (Must Complete First)">
              <select className={selectCls} value={newTask.prerequisiteTaskId} onChange={e => setNewTask(p => ({ ...p, prerequisiteTaskId: e.target.value }))}>
                <option value="">-- No Prerequisite --</option>
                {tasks.filter(t => t.status !== 'Done').map(t => (
                  <option key={t.id} value={t.id}>
                    🔒 {t.title} ({t.assignedTo})
                  </option>
                ))}
              </select>
            </Field>
          </div>
          <Field label="Notes / Description">
            <textarea className={textareaCls} rows={3} placeholder="Add context or instructions..." value={newTask.notes} onChange={e => setNewTask(p => ({ ...p, notes: e.target.value }))} />
          </Field>
        </div>
      </Modal>
    </div>
  );
}

