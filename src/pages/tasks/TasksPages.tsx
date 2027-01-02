import React, { useState, useEffect, useMemo } from 'react';
import { CheckSquare, Plus, Filter, Calendar, X, Check, Clock, User, Link2, Building2, AlertCircle, Trash2, CheckCircle2, ArrowLeft, Lock, Timer, ArrowRight, FileText, Copy, Sparkles, RotateCcw, Share2, Heart, Edit3, Search, ChevronDown, Archive } from 'lucide-react';
import { getStoredStaffList, useLiveStaff } from '../../data';
import { SearchableSelect } from '../../components/common/SearchableSelect';
import { Staff } from '../../types';
import { getEmployeeLocation, getActiveCRMStaff } from '../../projectsData';
import { formatDate, formatDateOnly } from '../../utils/formatUtils';
import {
  TaskItem,
  TaskPriority,
  TaskStatus,
  canUserDeleteTask,
  canUserEditOrReassignTask,
  canUserViewTask,
  changeTaskStatus,
  createAllocatedTask,
  deleteAllocatedTask,
  deleteTaskOnServer,
  generateTaskId,
  getAllowedTaskAssignees,
  getStoredTasks,
  isBranchHeadRelatedTask,
  isBranchHeadUser,
  isSelfAddedTask,
  isSuperAdminUser,
  isTaskAssignedToUser,
  isTaskCreatedByUser,
  isTaskOverdue,
  resolveStaffBranch,
  saveStoredTasks,
  subscribeToTasks,
  syncTasksToCloudAndServer,
  updateAllocatedTask,
} from '../../services/tasksService';
export type { TaskItem };

interface SearchableEmployeeSelectProps {
  value: string;
  onChange: (staffId: string) => void;
  staffList: Staff[];
  placeholder?: string;
}

const SearchableEmployeeSelect: React.FC<SearchableEmployeeSelectProps> = ({
  value,
  onChange,
  staffList,
  placeholder = "Select Employee...",
}) => {
  const [isOpen, setIsOpen] = useState(false);
  const [search, setSearch] = useState('');

  const selectedStaff = staffList.find(s => s.id === value);

  const filteredStaff = useMemo(() => {
    if (!search.trim()) return staffList;
    const q = search.toLowerCase();
    return staffList.filter(s =>
      s.name.toLowerCase().includes(q) ||
      (s.role || '').toLowerCase().includes(q) ||
      (s.location || '').toLowerCase().includes(q) ||
      (s.designation || '').toLowerCase().includes(q)
    );
  }, [staffList, search]);

  return (
    <div className="relative font-sans w-full">
      <button
        type="button"
        onClick={() => setIsOpen(prev => !prev)}
        className="w-full bg-slate-50 border border-slate-200 rounded-xl p-3 text-xs font-bold text-slate-800 focus:border-[#6b52d1] focus:outline-none cursor-pointer flex items-center justify-between gap-2 shadow-2xs hover:bg-slate-100 transition-colors"
      >
        <span className="flex items-center gap-2 truncate">
          <User className="w-4 h-4 text-[#6b52d1] shrink-0" />
          <span className="truncate font-extrabold">
            {selectedStaff ? `👤 ${selectedStaff.name} — ${selectedStaff.role} (${selectedStaff.location || 'Head Office'})` : placeholder}
          </span>
        </span>
        <ChevronDown className={`w-4 h-4 text-slate-400 shrink-0 transition-transform ${isOpen ? 'rotate-180' : ''}`} />
      </button>

      {isOpen && (
        <div className="absolute top-full left-0 right-0 mt-1.5 bg-white border border-slate-200 rounded-2xl shadow-2xl z-[9999] p-2 space-y-2 font-sans animate-in fade-in duration-150 flex flex-col">
          <div className="relative shrink-0">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              autoFocus
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Type employee name, role, or branch..."
              className="w-full pl-8 pr-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:border-[#6b52d1] font-semibold text-slate-800"
            />
          </div>

          <div className="overflow-y-auto space-y-1 max-h-60 pr-1 divide-y divide-slate-50">
            {filteredStaff.length === 0 ? (
              <div className="p-3 text-center text-xs text-slate-400 font-semibold">
                No matching employees found
              </div>
            ) : (
              filteredStaff.map(s => {
                const isSelected = s.id === value;
                return (
                  <button
                    key={s.id}
                    type="button"
                    onClick={() => {
                      onChange(s.id);
                      setIsOpen(false);
                      setSearch('');
                    }}
                    className={`w-full text-left px-3 py-2.5 rounded-xl text-xs flex items-center justify-between cursor-pointer transition-colors ${
                      isSelected ? 'bg-purple-50 text-[#6b52d1] font-extrabold' : 'hover:bg-slate-50 text-slate-700 font-semibold'
                    }`}
                  >
                    <div className="flex items-center gap-2 truncate">
                      <span className="w-6 h-6 rounded-full bg-slate-100 text-[#6b52d1] font-black text-[10px] flex items-center justify-center shrink-0 border border-slate-200">
                        {s.name.charAt(0)}
                      </span>
                      <div className="truncate">
                        <span className="block truncate font-bold text-slate-900">{s.name}</span>
                        <span className="block text-[10px] text-slate-400 font-medium">
                          {s.role} &bull; {s.location || 'Head Office'}
                        </span>
                      </div>
                    </div>
                    {isSelected && <Check className="w-4 h-4 text-[#6b52d1] shrink-0 stroke-[3]" />}
                  </button>
                );
              })
            )}
          </div>
        </div>
      )}
    </div>
  );
};

// ── Pre-Typed Standard Daily To-Do List Structure ──
export interface DailyTodoTemplateItem {
  id: string;
  title: string;
  value: string;
  isStandard?: boolean;
}

export const DEFAULT_5_STANDARD_TODOS: DailyTodoTemplateItem[] = [
  { id: 'dt-1', title: 'Calling on New and re-engage leads', value: 'Total 24+10', isStandard: true },
  { id: 'dt-2', title: 'Follow up of CRM Leads', value: 'Total 141 ---', isStandard: true },
  { id: 'dt-3', title: 'Follow-up of Line up Clients', value: '1 -', isStandard: true },
  { id: 'dt-4', title: 'Calling on All Group Leads', value: '-', isStandard: true },
  { id: 'dt-5', title: 'Visitor Update and Calling', value: '---', isStandard: true },
];

export function getFormattedHeaderDate(): string {
  const d = new Date();
  const dayName = d.toLocaleDateString('en-US', { weekday: 'long' });
  const dd = String(d.getDate()).padStart(2, '0');
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const yy = String(d.getFullYear()).slice(-2);
  return `TO DO List - ${dd}/${mm}/${yy} ${dayName}`;
}

export function generateTodoReportText(items: DailyTodoTemplateItem[], userName: string, header?: string): string {
  const h = header || getFormattedHeaderDate();
  const lines = items.map((item, idx) => {
    const valStr = item.value.trim() ? ` ${item.value.trim()}` : '';
    return `${idx + 1}. ${item.title}${valStr}`;
  });
  return `${h}\n\n${lines.join('\n\n')}\n\nRegards,\n${userName} 🌺`;
}

function getStoredCurrentUser(): Staff {
  const liveList = getStoredStaffList();
  try {
    const active = getActiveCRMStaff();
    if (active) return active;
    const currentId = localStorage.getItem('boss_crm_user_id') || 'emp_1';
    const found = liveList.find(s => s.id === currentId);
    if (found) return found;
  } catch (e) {}
  return liveList[0]; // Sandeep Sharma
}

function formatTaskItemCompletionDuration(createdOn: string, completedAt?: string): string | null {
  if (!completedAt) return null;
  const parseDate = (str: string) => {
    try {
      const clean = str.replace(' at ', ' ');
      const d = new Date(clean);
      return isNaN(d.getTime()) ? null : d.getTime();
    } catch {
      return null;
    }
  };

  const start = parseDate(createdOn);
  const end = parseDate(completedAt);
  if (!start || !end || end < start) return null;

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

// ── Shared Task Management View ────────────────────────────────────────────────
function SellDoTasksView({
  initialFilter = 'All',
  initialOwnership = 'All',
  openCreateOnMount = false,
}: {
  initialFilter?: string;
  initialOwnership?: 'All' | 'AssignedByMe' | 'AssignedToMe' | 'SelfAdded' | 'BranchHeads' | 'Members';
  openCreateOnMount?: boolean;
}) {
  const liveStaff = useLiveStaff();
  const [filter, setFilter] = useState(initialFilter);
  const [staffFilter, setStaffFilter] = useState<string>('All');
  const [ownershipFilter, setOwnershipFilter] = useState<'All' | 'AssignedByMe' | 'AssignedToMe' | 'SelfAdded' | 'BranchHeads' | 'Members'>(initialOwnership);
  const [tasks, setTasks] = useState<TaskItem[]>(() => getStoredTasks());
  const [isModalOpen, setIsModalOpen] = useState<boolean>(openCreateOnMount);
  const [editingTask, setEditingTask] = useState<TaskItem | null>(null);
  const [taskFormError, setTaskFormError] = useState<string | null>(null);
  const [taskToast, setTaskToast] = useState<{ msg: string; type: 'success' | 'error' } | null>(null);
  const [isSubmittingTask, setIsSubmittingTask] = useState(false);

  const showTaskToast = (msg: string, type: 'success' | 'error' = 'success') => {
    setTaskToast({ msg, type });
    setTimeout(() => setTaskToast(null), 4000);
  };

  useEffect(() => {
    return subscribeToTasks(next => {
      setTasks(next);
    });
  }, []);

  useEffect(() => {
    try {
      const urlParams = new URLSearchParams(window.location.search);
      const filterParam = urlParams.get('filter');
      if (filterParam === 'my_assigned' || filterParam === 'my' || filterParam === 'assigned_to_me') {
        setOwnershipFilter('AssignedToMe');
      } else if (filterParam === 'branch_head' || filterParam === 'branch-head') {
        setOwnershipFilter('BranchHeads');
      } else if (filterParam === 'members' || filterParam === 'member') {
        setOwnershipFilter('Members');
      }
    } catch {}
  }, []);

  // Prerequisite restriction warning modal state
  const [blockedPrereqModal, setBlockedPrereqModal] = useState<{
    targetTask: TaskItem;
    prerequisiteTask: TaskItem;
  } | null>(null);

  const [activeUserId, setActiveUserId] = useState<string>(() => {
    try { return localStorage.getItem('boss_crm_user_id') || 'emp_1'; } catch { return 'emp_1'; }
  });

  useEffect(() => {
    const syncUser = () => {
      try {
        const id = localStorage.getItem('boss_crm_user_id') || 'emp_1';
        setActiveUserId(id);
      } catch {}
    };
    window.addEventListener('storage', syncUser);
    return () => window.removeEventListener('storage', syncUser);
  }, []);

  // Current logged in staff user (memoized stably by activeUserId + liveStaff)
  const currentUser = useMemo(() => {
    return liveStaff.find(s => s.id === activeUserId) || getStoredCurrentUser();
  }, [liveStaff, activeUserId]);

  const isSuperAdmin = useMemo(() => isSuperAdminUser(currentUser), [currentUser]);
  const isBranchHead = useMemo(() => isBranchHeadUser(currentUser), [currentUser]);
  const isBranchHeadOrAdmin = isSuperAdmin || isBranchHead;
  const isManagerOrAdmin = isBranchHeadOrAdmin;

  const branchLocation = useMemo(() => {
    return resolveStaffBranch(currentUser) || getEmployeeLocation(currentUser);
  }, [currentUser]);

  // Allowed active staff for assigning tasks:
  // - Admin can assign to all active staff
  // - Branch Head can assign to themselves and their active branch team members only
  // - Regular staff can assign only to themselves
  const allowedAssigneeStaff = useMemo(() => {
    return getAllowedTaskAssignees(currentUser, liveStaff);
  }, [liveStaff, currentUser]);

  const canDeleteTask = (task: TaskItem): boolean => {
    return canUserDeleteTask(task, currentUser, liveStaff);
  };

  // Form State for Creating / Editing / Reassigning Task
  const [title, setTitle] = useState('');
  const [leadName, setLeadName] = useState('');
  const [targetStaffId, setTargetStaffId] = useState<string>(() => currentUser?.id || 'emp_1');
  const [priority, setPriority] = useState<TaskPriority>('High');
  const [dueDate, setDueDate] = useState('');
  const [dueTime, setDueTime] = useState('11:00');
  const [notes, setNotes] = useState('');
  const [estimatedDuration, setEstimatedDuration] = useState('30 mins');
  const [prerequisiteTaskId, setPrerequisiteTaskId] = useState('');
  const [quickTodoInput, setQuickTodoInput] = useState('');

  // Keep targetStaffId valid ONLY when user role/team changes and current selection is not in allowedAssigneeStaff
  useEffect(() => {
    if (!allowedAssigneeStaff.some(s => s.id === targetStaffId)) {
      setTargetStaffId(allowedAssigneeStaff[0]?.id || currentUser.id);
    }
  }, [allowedAssigneeStaff, currentUser.id, targetStaffId]);

  const resetTaskForm = () => {
    setTitle('');
    setLeadName('');
    setTargetStaffId(isBranchHeadOrAdmin ? (allowedAssigneeStaff[0]?.id || currentUser.id) : currentUser.id);
    setPriority('High');
    setDueDate('');
    setDueTime('11:00');
    setNotes('');
    setEstimatedDuration('30 mins');
    setPrerequisiteTaskId('');
    setTaskFormError(null);
    setEditingTask(null);
  };

  const handleOpenCreateModal = () => {
    resetTaskForm();
    setIsModalOpen(true);
  };

  const handleOpenEditModal = (task: TaskItem) => {
    setEditingTask(task);
    setTitle(task.title);
    setLeadName(task.leadName === 'General Task' ? '' : task.leadName);
    const matchingAssignee = allowedAssigneeStaff.find(
      s => s.id === task.assignedToId || s.name.trim().toLowerCase() === (task.assignedTo || '').trim().toLowerCase()
    );
    setTargetStaffId(matchingAssignee?.id || task.assignedToId || currentUser.id);
    setPriority(task.priority);

    const dueParts = String(task.dueOn || '').split(/\s+at\s+/i);
    if (dueParts[0] && /^\d{4}-\d{2}-\d{2}$/.test(dueParts[0].trim())) {
      setDueDate(dueParts[0].trim());
    } else {
      setDueDate('');
    }
    if (dueParts[1] && /^\d{2}:\d{2}$/.test(dueParts[1].trim())) {
      setDueTime(dueParts[1].trim());
    } else {
      setDueTime('11:00');
    }

    setNotes(task.notes || '');
    setEstimatedDuration(task.estimatedDuration || '30 mins');
    setPrerequisiteTaskId(task.prerequisiteTaskId || '');
    setTaskFormError(null);
    setIsModalOpen(true);
  };

  const commitTasksUpdate = (nextTasks: TaskItem[], deletedIds?: string[]) => {
    const clean = saveStoredTasks(nextTasks, true);
    setTasks(clean);
    syncTasksToCloudAndServer(clean, deletedIds).catch(() => {});
  };

  // Daily Pre-Typed To-Do Template State
  const [isDailyTodoModalOpen, setIsDailyTodoModalOpen] = useState(false);
  const [dailyHeaderTitle, setDailyHeaderTitle] = useState(() => getFormattedHeaderDate());
  const [dailyItems, setDailyItems] = useState<DailyTodoTemplateItem[]>(() => {
    try {
      const saved = localStorage.getItem('boss_crm_daily_todo_items_v2');
      if (saved) return JSON.parse(saved);
    } catch (e) {}
    return DEFAULT_5_STANDARD_TODOS;
  });
  const [dailyRegardsName, setDailyRegardsName] = useState(() => `${currentUser.name} 🌺`);
  const [copySuccessToast, setCopySuccessToast] = useState(false);
  const [saveSuccessToast, setSaveSuccessToast] = useState(false);

  // Update item value (e.g., Total 24+10, 141 ---, etc.)
  const handleUpdateItemValue = (id: string, newValue: string) => {
    setDailyItems(prev => prev.map(item => item.id === id ? { ...item, value: newValue } : item));
  };

  // Update item title
  const handleUpdateItemTitle = (id: string, newTitle: string) => {
    setDailyItems(prev => prev.map(item => item.id === id ? { ...item, title: newTitle } : item));
  };

  // Add extra custom to-do item (item 6, 7, etc.)
  const handleAddExtraItem = () => {
    setDailyItems(prev => [
      ...prev,
      { id: `custom-${Date.now()}`, title: 'Extra Daily Task', value: '-', isStandard: false }
    ]);
  };

  // Remove custom item
  const handleRemoveItem = (id: string) => {
    setDailyItems(prev => prev.filter(item => item.id !== id));
  };

  // Reset to default 5 standard items
  const handleResetToStandard = () => {
    setDailyItems(DEFAULT_5_STANDARD_TODOS);
    setDailyHeaderTitle(getFormattedHeaderDate());
  };

  // Copy formatted text report (matching user's screenshot format exactly!)
  const handleCopyFormattedText = () => {
    const textReport = generateTodoReportText(dailyItems, dailyRegardsName, dailyHeaderTitle);
    navigator.clipboard.writeText(textReport);
    setCopySuccessToast(true);
    setTimeout(() => setCopySuccessToast(false), 3000);
  };

  // Save to CRM Tasks for live tracking today (deduplicated against today's existing Daily Work Plan items)
  const handleSaveToCrmTasks = () => {
    const todayStr = formatDateOnly(new Date());
    const dueOn = `${todayStr} at 07:00 PM`;
    const branch = resolveStaffBranch(currentUser);
    const createdNow = formatDate(new Date());
    const nowIso = new Date().toISOString();

    const newTasks: TaskItem[] = [];
    for (let idx = 0; idx < dailyItems.length; idx++) {
      const item = dailyItems[idx];
      const fullTitle = `${item.title}${item.value ? ' (' + item.value + ')' : ''}`;
      const alreadyExists = tasks.some(t =>
        !t.archived &&
        t.assignedToId === currentUser.id &&
        t.dueOn === dueOn &&
        t.leadName === 'Daily Work Plan' &&
        t.title.trim().toLowerCase() === fullTitle.trim().toLowerCase()
      );
      if (!alreadyExists) {
        newTasks.push({
          id: generateTaskId('T-DAILY'),
          title: fullTitle,
          leadName: 'Daily Work Plan',
          assignedTo: currentUser.name,
          assignedToId: currentUser.id,
          assignedBy: currentUser.name,
          assignedById: currentUser.id,
          ...(branch ? { branch } : {}),
          status: 'Pending',
          priority: 'High',
          createdOn: createdNow,
          dueOn,
          notes: `Daily Standard To-Do Item ${idx + 1}`,
          updatedAt: nowIso,
          createdAtIso: nowIso,
        });
      }
    }

    if (newTasks.length > 0) {
      commitTasksUpdate([...newTasks, ...tasks]);
    }

    try {
      localStorage.setItem('boss_crm_daily_todo_items_v2', JSON.stringify(dailyItems));
    } catch (e) {}

    setSaveSuccessToast(true);
    setTimeout(() => setSaveSuccessToast(false), 3000);
  };

  // Quick Add To-Do for Staff
  const handleQuickAddTodo = (e: React.FormEvent) => {
    e.preventDefault();
    if (!quickTodoInput.trim()) return;

    const todayStr = formatDateOnly(new Date());
    const res = createAllocatedTask(
      tasks,
      {
        title: quickTodoInput.trim(),
        leadName: 'Personal To-Do',
        targetStaffId: currentUser.id,
        priority: 'Medium',
        dueOn: `${todayStr} at 06:00 PM`,
      },
      currentUser,
      liveStaff
    );
    if (!res.ok) {
      showTaskToast(res.error || 'Could not add to-do item.', 'error');
      return;
    }
    commitTasksUpdate(res.tasks);
    setQuickTodoInput('');
    showTaskToast('To-do item added to your list.');
  };

  // First enforce role/branch authorization so counts and table NEVER expose unauthorized tasks
  const scopedTasks = useMemo(() => {
    return tasks.filter(t => canUserViewTask(t, currentUser, liveStaff));
  }, [tasks, currentUser, liveStaff]);

  const activeScopedTasks = useMemo(() => scopedTasks.filter(t => !t.archived), [scopedTasks]);

  // Task Ownership & Source Counts (strictly scoped to what currentUser is authorized to see)
  const taskCounts = useMemo(() => {
    return {
      all: activeScopedTasks.length,
      assignedByMe: activeScopedTasks.filter(t => isTaskCreatedByUser(t, currentUser)).length,
      assignedToMe: activeScopedTasks.filter(t => isTaskAssignedToUser(t, currentUser)).length,
      branchHeads: activeScopedTasks.filter(t => isBranchHeadRelatedTask(t, liveStaff)).length,
      members: activeScopedTasks.filter(t => !isBranchHeadRelatedTask(t, liveStaff)).length,
      selfAdded: activeScopedTasks.filter(isSelfAddedTask).length,
      archived: scopedTasks.filter(t => Boolean(t.archived)).length,
    };
  }, [activeScopedTasks, scopedTasks, currentUser, liveStaff]);

  // Filtered task calculation
  const filteredTasks = useMemo(() => {
    return scopedTasks.filter(t => {
      // 1. Archive & Status Filter
      if (filter === 'Archived') {
        if (!t.archived) return false;
      } else {
        if (t.archived) return false;
        let matchesStatus = true;
        if (filter === 'Open') matchesStatus = t.status === 'Pending' || t.status === 'In Progress' || t.status === 'Overdue' || isTaskOverdue(t);
        else if (filter === 'Completed') matchesStatus = t.status === 'Completed';
        else if (filter === 'Overdue') matchesStatus = isTaskOverdue(t);
        if (!matchesStatus) return false;
      }

      // 2. Ownership Tab Filter
      const isCreatedByMe = isTaskCreatedByUser(t, currentUser);
      const isAssignedToMe = isTaskAssignedToUser(t, currentUser);
      const isSelfAdded = isSelfAddedTask(t);
      const isBranchHeadTask = isBranchHeadRelatedTask(t, liveStaff);

      if (ownershipFilter === 'AssignedByMe' && !isCreatedByMe) return false;
      if (ownershipFilter === 'AssignedToMe' && !isAssignedToMe) return false;
      if (ownershipFilter === 'BranchHeads' && !isBranchHeadTask) return false;
      if (ownershipFilter === 'Members' && isBranchHeadTask) return false;
      if (ownershipFilter === 'SelfAdded' && !isSelfAdded) return false;

      // 3. Staff Filter (Available for Admin & Branch Heads)
      if (staffFilter !== 'All') {
        const selectedMember = liveStaff.find(s => s.id === staffFilter);
        const matchesStaff =
          t.assignedToId === staffFilter ||
          (selectedMember && (t.assignedTo || '').trim().toLowerCase() === selectedMember.name.trim().toLowerCase());
        if (!matchesStaff) return false;
      }

      return true;
    });
  }, [scopedTasks, filter, ownershipFilter, staffFilter, currentUser, liveStaff]);

  const handleSaveTaskSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (isSubmittingTask) return;
    setIsSubmittingTask(true);
    setTaskFormError(null);

    try {
      if (editingTask) {
        const res = updateAllocatedTask(
          tasks,
          editingTask.id,
          {
            title,
            leadName,
            targetStaffId: isBranchHeadOrAdmin ? targetStaffId : editingTask.assignedToId,
            priority,
            dueDate: dueDate || undefined,
            dueTime,
            dueOn: !dueDate && editingTask.dueOn ? editingTask.dueOn : undefined,
            notes,
            estimatedDuration,
            prerequisiteTaskId,
          },
          currentUser,
          liveStaff
        );
        if (!res.ok) {
          setTaskFormError(res.error || 'Could not update task.');
          setIsSubmittingTask(false);
          return;
        }
        commitTasksUpdate(res.tasks);
        setIsModalOpen(false);
        resetTaskForm();
        showTaskToast(`Task "${res.task?.title}" updated & assigned to ${res.task?.assignedTo}.`);
      } else {
        const res = createAllocatedTask(
          tasks,
          {
            title,
            leadName,
            targetStaffId: isBranchHeadOrAdmin ? targetStaffId : currentUser.id,
            priority,
            dueDate: dueDate || undefined,
            dueTime,
            notes,
            estimatedDuration,
            prerequisiteTaskId,
          },
          currentUser,
          liveStaff
        );
        if (!res.ok) {
          setTaskFormError(res.error || 'Could not create task.');
          setIsSubmittingTask(false);
          return;
        }
        commitTasksUpdate(res.tasks);
        setIsModalOpen(false);
        resetTaskForm();
        showTaskToast(`Task assigned to ${res.task?.assignedTo} successfully.`);
      }
    } finally {
      setIsSubmittingTask(false);
    }
  };

  // Pending reason modal states
  const [pendingReasonModalTask, setPendingReasonModalTask] = useState<TaskItem | null>(null);
  const [, setSelectedPendingReason] = useState<string>('📞 Customer Did Not Answer Call / Switch Off');
  const [customPendingReason, setCustomPendingReason] = useState<string>('');

  const handleOpenPendingReasonModal = (task: TaskItem) => {
    setPendingReasonModalTask(task);
    if (task.pendingReason) {
      setCustomPendingReason(task.pendingReason);
      setSelectedPendingReason('Custom');
    } else {
      const defaultReason = '📞 Customer Did Not Answer Call / Switch Off';
      setSelectedPendingReason(defaultReason);
      setCustomPendingReason(defaultReason);
    }
  };

  const handleToggleTaskStatus = (taskId: string) => {
    const target = tasks.find(t => t.id === taskId);
    if (!target) return;

    // If task is currently Completed, unchecking it to mark as Pending requires a Pending Reason!
    if (target.status === 'Completed') {
      handleOpenPendingReasonModal(target);
      return;
    }

    const res = changeTaskStatus(tasks, taskId, 'Completed');
    if (!res.ok && res.blockedByPrerequisite) {
      setBlockedPrereqModal({ targetTask: target, prerequisiteTask: res.blockedByPrerequisite });
      return;
    }
    if (res.ok) {
      commitTasksUpdate(res.tasks);
    }
  };

  const handleResolvePrereqAndComplete = () => {
    if (!blockedPrereqModal) return;
    const res = changeTaskStatus(tasks, blockedPrereqModal.targetTask.id, 'Completed', { resolvePrerequisite: true });
    if (res.ok) {
      commitTasksUpdate(res.tasks);
    }
    setBlockedPrereqModal(null);
  };

  const handleChangeTaskStatusSelect = (task: TaskItem, newStatus: TaskStatus) => {
    if (newStatus === 'Pending') {
      handleOpenPendingReasonModal(task);
      return;
    }
    if (newStatus === 'Completed') {
      if (task.status === 'Completed') return;
      handleToggleTaskStatus(task.id);
      return;
    }
    const res = changeTaskStatus(tasks, task.id, newStatus);
    if (res.ok) {
      commitTasksUpdate(res.tasks);
    }
  };

  const handleToggleArchiveTask = (task: TaskItem) => {
    const res = updateAllocatedTask(
      tasks,
      task.id,
      { archived: !task.archived },
      currentUser,
      liveStaff
    );
    if (res.ok) {
      commitTasksUpdate(res.tasks);
      showTaskToast(task.archived ? 'Task restored to active list.' : 'Task moved to archive.');
    } else if (res.error) {
      showTaskToast(res.error, 'error');
    }
  };

  const handleDeleteTask = (taskId: string) => {
    const taskToDelete = tasks.find(t => t.id === taskId);
    if (!taskToDelete) return;

    if (!canDeleteTask(taskToDelete)) {
      alert('Permission Denied: Regular staff members cannot delete tasks. Only Branch Heads and Admin can delete tasks.');
      return;
    }

    if (window.confirm('Are you sure you want to delete this task?')) {
      const res = deleteAllocatedTask(tasks, taskId, currentUser, liveStaff);
      if (res.ok) {
        saveStoredTasks(res.tasks, true);
        setTasks(res.tasks);
        deleteTaskOnServer(taskId).catch(() => {});
        syncTasksToCloudAndServer(res.tasks).catch(() => {});
        showTaskToast('Task deleted permanently.');
      }
    }
  };

  return (
    <div className="space-y-4 animate-in fade-in duration-200 font-sans">
      
      {/* Top Control Header */}
      <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-xs space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          
          <div className="flex flex-wrap items-center gap-3">
            {/* Back to All Leads Button */}
            <button
              type="button"
              onClick={() => {
                window.history.pushState({}, '', '?view=leads');
                window.dispatchEvent(new Event('popstate'));
              }}
              className="px-3.5 py-2 rounded-xl border border-slate-300 text-xs font-black text-slate-800 bg-slate-100 hover:bg-slate-200 transition-all cursor-pointer flex items-center gap-1.5"
            >
              <ArrowLeft className="w-4 h-4 text-slate-600" /> ← Back to All Leads
            </button>

            {/* View Mode Indicator */}
            <div className="px-3 py-1.5 bg-slate-100 text-slate-700 rounded-xl text-xs font-black flex items-center gap-1.5 border border-slate-200">
              <CheckSquare className="w-4 h-4 text-[#6b52d1]" />
              <span>{isBranchHeadOrAdmin ? (isBranchHead ? `${branchLocation} Tasks` : 'Tasks Management') : 'My To-Do List'}</span>
            </div>

            {/* Status Filter */}
            <select
              value={filter}
              onChange={(e) => setFilter(e.target.value)}
              className="px-3.5 py-2 rounded-xl border border-slate-200 text-xs font-bold text-slate-800 bg-slate-50 focus:outline-none focus:border-[#6b52d1] cursor-pointer"
            >
              <option value="All">{isBranchHeadOrAdmin ? 'All Tasks' : 'All To-Do Items'}</option>
              <option value="Open">{isBranchHeadOrAdmin ? 'Open Tasks' : 'Pending To-Do'}</option>
              <option value="Completed">{isBranchHeadOrAdmin ? 'Completed Tasks' : 'Completed Items'}</option>
              <option value="Overdue">{isBranchHeadOrAdmin ? 'Overdue Tasks' : 'Overdue Items'}</option>
              <option value="Archived">Archived ({taskCounts.archived})</option>
            </select>

            {/* Staff Filter (Available for Admin & Branch Heads) */}
            {isBranchHeadOrAdmin && (
              <div className="flex items-center gap-1.5">
                <span className="text-xs font-bold text-slate-400">Filter Staff:</span>
                <SearchableSelect
                  label="Team Member"
                  icon={User}
                  value={staffFilter}
                  onChange={setStaffFilter}
                  allOptionLabel={`All Team Members (${allowedAssigneeStaff.length})`}
                  placeholder={`All Team Members (${allowedAssigneeStaff.length})`}
                  searchPlaceholder="Search employee name, role, or branch..."
                  className="w-56"
                  buttonClassName="w-full px-3.5 py-2 rounded-xl border border-slate-200 text-xs font-bold text-slate-800 bg-slate-50"
                  options={allowedAssigneeStaff.map(s => ({
                    id: s.id,
                    label: s.name,
                    sub: `${s.designation || s.role} • ${s.location || 'Head Office'}`
                  }))}
                />
              </div>
            )}
          </div>

          {/* Add Task Button (Manager/Admin) vs Add To-Do Item (Staff) + Standard Daily To-Do Button */}
          <div className="flex items-center gap-2 flex-wrap">
            <button
              type="button"
              onClick={() => setIsDailyTodoModalOpen(true)}
              className="flex items-center gap-1.5 px-3.5 py-2 bg-gradient-to-r from-pink-500 via-rose-500 to-purple-600 hover:from-pink-600 hover:to-purple-700 text-white rounded-xl text-xs font-black shadow-xs transition-all cursor-pointer"
              title="Open Daily Standard Pre-Typed To-Do List Template"
            >
              <FileText className="w-4 h-4" />
              <span>📝 Daily Standard To-Do List</span>
            </button>

            {isManagerOrAdmin && (
              <button
                type="button"
                onClick={handleOpenCreateModal}
                className="flex items-center gap-1.5 px-4 py-2 bg-[#6b52d1] hover:bg-[#583ebf] text-white rounded-xl text-xs font-extrabold shadow-xs transition-colors cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                <span>+ Add & Assign Task</span>
              </button>
            )}
          </div>

        </div>

        {/* Quick Inline To-Do Bar for Staff */}
        {!isManagerOrAdmin && (
          <form onSubmit={handleQuickAddTodo} className="bg-[#6b52d1]/5 border border-[#6b52d1]/20 p-2.5 rounded-xl flex items-center gap-2">
            <input
              type="text"
              value={quickTodoInput}
              onChange={(e) => setQuickTodoInput(e.target.value)}
              placeholder="Type a new to-do item and press Enter (e.g. Call client for site visit confirmation)..."
              className="flex-1 bg-white border border-slate-200 rounded-xl px-3 py-2 text-xs font-bold text-slate-800 focus:outline-none focus:border-[#6b52d1]"
            />
            <button
              type="submit"
              disabled={!quickTodoInput.trim()}
              className="px-4 py-2 bg-[#6b52d1] hover:bg-[#583ebf] text-white text-xs font-extrabold rounded-xl shadow-xs transition-colors flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
            >
              <Plus className="w-4 h-4" />
              <span>Add</span>
            </button>
          </form>
        )}

        {/* Task Ownership & Source Tab Bar */}
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 bg-slate-50 p-2.5 rounded-xl border border-slate-200">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-[10px] font-black text-slate-400 uppercase tracking-widest mr-1">
              TASK TYPE & SOURCE:
            </span>
            {[
              { key: 'All', label: '📌 All Tasks', count: taskCounts.all, color: 'hover:bg-slate-200 text-slate-700' },
              { key: 'AssignedToMe', label: '📥 My Assigned Tasks', count: taskCounts.assignedToMe, color: 'hover:bg-indigo-100 text-indigo-800' },
              { key: 'BranchHeads', label: '🏢 Branch Head Tasks', count: taskCounts.branchHeads, color: 'hover:bg-amber-100 text-amber-800' },
              { key: 'Members', label: '👥 Member Tasks', count: taskCounts.members, color: 'hover:bg-blue-100 text-blue-800' },
              { key: 'AssignedByMe', label: '📤 Assigned By Me', count: taskCounts.assignedByMe, color: 'hover:bg-purple-100 text-purple-800' },
              { key: 'SelfAdded', label: '👤 Self-Added by Staff', count: taskCounts.selfAdded, color: 'hover:bg-emerald-100 text-emerald-800' },
            ].map(tab => (
              <button
                key={tab.key}
                type="button"
                onClick={() => setOwnershipFilter(tab.key as any)}
                className={`px-3 py-1.5 rounded-lg text-xs font-black transition-all cursor-pointer flex items-center gap-1.5 border ${
                  ownershipFilter === tab.key
                    ? 'bg-slate-900 text-white border-slate-900 shadow-xs scale-102'
                    : `bg-white border-slate-200 ${tab.color}`
                }`}
              >
                <span>{tab.label}</span>
                <span className={`px-1.5 py-0.2 rounded-full text-[10px] font-bold ${
                  ownershipFilter === tab.key ? 'bg-white/20 text-white' : 'bg-slate-100 text-slate-600'
                }`}>
                  {tab.count}
                </span>
              </button>
            ))}
          </div>

        </div>

        {/* Telemetry Bar */}
        <div className="flex justify-between items-center text-[11px] text-slate-400 font-bold uppercase tracking-wider">
          <span>Viewing as: <strong className="text-slate-800 font-black">{currentUser.name} ({isManagerOrAdmin ? currentUser.role : 'Staff To-Do List'})</strong></span>
          <span className="font-mono text-[#6b52d1] font-black">
            {isManagerOrAdmin ? `Total Tasks: ${filteredTasks.length}` : `My To-Do Items: ${filteredTasks.length}`}
          </span>
        </div>

        {taskToast && (
          <div className={`px-3.5 py-2 rounded-xl border text-xs font-bold flex items-center justify-between gap-2 animate-in fade-in duration-150 ${
            taskToast.type === 'error'
              ? 'bg-rose-50 border-rose-200 text-rose-800'
              : 'bg-emerald-50 border-emerald-200 text-emerald-800'
          }`}>
            <span>{taskToast.msg}</span>
            <button type="button" onClick={() => setTaskToast(null)} className="text-current opacity-70 hover:opacity-100 cursor-pointer">
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}
      </div>

      {/* Tasks Table */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-xs text-left border-collapse">
            <thead>
              <tr className="bg-slate-50/80 border-b border-slate-200 text-[10px] uppercase font-bold text-slate-400 tracking-wider">
                <th className="p-3 w-10">DONE</th>
                <th className="p-3">TASK TITLE & LEAD</th>
                <th className="p-3">EST. DURATION & PREREQUISITE</th>
                <th className="p-3">ASSIGNED TO</th>
                <th className="p-3">ASSIGNED BY</th>
                <th className="p-3">STATUS</th>
                <th className="p-3">PRIORITY</th>
                <th className="p-3">DUE DATE</th>
                <th className="p-3 text-right">ACTIONS</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 font-sans">
              {filteredTasks.length > 0 ? (
                filteredTasks.map(task => {
                  const prereqTask = task.prerequisiteTaskId
                    ? tasks.find(t => t.id === task.prerequisiteTaskId)
                    : null;
                  const prereqPending = prereqTask && prereqTask.status !== 'Completed';
                  const completedDurationStr = formatTaskItemCompletionDuration(task.createdOn, task.completedAt);

                  return (
                    <tr key={task.id} className={`hover:bg-slate-50/70 transition-colors ${prereqPending ? 'bg-amber-50/20' : ''}`}>
                      {/* Done Checkbox */}
                      <td className="p-3">
                        <button
                          type="button"
                          onClick={() => handleToggleTaskStatus(task.id)}
                          className="cursor-pointer text-slate-400 hover:text-emerald-600 transition-colors relative"
                          title={prereqPending ? `Prerequisite "${prereqTask.title}" must be completed first!` : task.status === 'Completed' ? 'Mark Pending' : 'Mark Completed'}
                        >
                          {task.status === 'Completed' ? (
                            <CheckCircle2 className="w-5 h-5 text-emerald-500" />
                          ) : prereqPending ? (
                            <div className="relative">
                              <div className="w-4 h-4 rounded border border-amber-400 bg-amber-50" />
                              <Lock className="w-2.5 h-2.5 text-amber-600 absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2" />
                            </div>
                          ) : (
                            <div className="w-4 h-4 rounded border border-slate-300 hover:border-emerald-500" />
                          )}
                        </button>
                      </td>

                      {/* Task Title & Lead */}
                      <td className="p-3 max-w-xs">
                        <p className={`font-bold text-slate-900 ${task.status === 'Completed' ? 'line-through text-slate-400' : ''}`}>
                          {task.title}
                        </p>
                        <p className="text-[10.5px] text-slate-500 mt-0.5 font-medium flex items-center gap-1">
                          <User className="w-3 h-3 text-[#00AFD1]" />
                          {task.leadName}
                        </p>
                        {task.pendingReason && task.status !== 'Completed' && (
                          <div className="inline-flex items-center gap-1 text-[10px] font-extrabold text-amber-800 bg-amber-50 border border-amber-200 px-2 py-0.5 rounded-md mt-1 shadow-2xs">
                            <AlertCircle className="w-3 h-3 text-amber-600 shrink-0" />
                            <span>Reason: {task.pendingReason}</span>
                          </div>
                        )}
                        {task.notes && <p className="text-[10px] text-slate-400 italic truncate mt-0.5">"{task.notes}"</p>}
                      </td>

                      {/* Est. Duration & Prerequisite Badge */}
                      <td className="p-3">
                        <div className="space-y-1">
                          {task.estimatedDuration && (
                            <span className="inline-flex items-center gap-1 text-[10px] font-bold text-indigo-700 bg-indigo-50 border border-indigo-100 px-2 py-0.5 rounded-md" title="Estimated Task Duration">
                              <Timer className="w-3 h-3 text-indigo-500" />
                              Est: {task.estimatedDuration}
                            </span>
                          )}

                          {task.status === 'Completed' && completedDurationStr && (
                            <div className="inline-flex items-center gap-1 text-[10px] font-bold text-emerald-700 bg-emerald-50 border border-emerald-200 px-2 py-0.5 rounded-md" title="Actual Time Taken to Complete">
                              <CheckCircle2 className="w-3 h-3 text-emerald-500" />
                              Took: {completedDurationStr}
                            </div>
                          )}

                          {prereqTask && (
                            <div className={`inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded-md ${
                              prereqTask.status === 'Completed'
                                ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                                : 'bg-amber-100/90 text-amber-900 border border-amber-300'
                            }`} title={prereqPending ? `Requires task ${prereqTask.id} to complete first` : 'Prerequisite completed'}>
                              {prereqTask.status === 'Completed' ? (
                                <>
                                  <CheckCircle2 className="w-3 h-3 text-emerald-500" />
                                  <span className="truncate max-w-[130px]">Prereq: {prereqTask.id}</span>
                                </>
                              ) : (
                                <>
                                  <Lock className="w-3 h-3 text-amber-700" />
                                  <span className="truncate max-w-[130px]">Requires: {prereqTask.id}</span>
                                </>
                              )}
                            </div>
                          )}
                        </div>
                      </td>

                      {/* Assigned To */}
                      <td className="p-3">
                        <div className="font-extrabold text-[#6b52d1]">{task.assignedTo}</div>
                        {task.branch && (
                          <span className="inline-block mt-0.5 text-[9.5px] font-bold px-1.5 py-0.2 rounded bg-slate-100 text-slate-500 border border-slate-200">
                            {task.branch}
                          </span>
                        )}
                      </td>

                      {/* Assigned By */}
                      <td className="p-3 font-semibold">
                        {isSelfAddedTask(task) ? (
                          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[10px] font-black bg-emerald-50 text-emerald-800 border border-emerald-200">
                            👤 Self Added
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[10px] font-black bg-purple-50 text-purple-800 border border-purple-200">
                            📤 {task.assignedBy || 'Manager'}
                          </span>
                        )}
                      </td>

                      {/* Interactive Status Badge / Selector */}
                      <td className="p-3">
                        <select
                          value={task.status}
                          onChange={(e) => handleChangeTaskStatusSelect(task, e.target.value as TaskStatus)}
                          className={`px-2 py-1 rounded-lg text-[10px] font-bold uppercase tracking-wider cursor-pointer focus:outline-none ${
                            task.status === 'Completed' ? 'bg-emerald-50 text-emerald-700 border border-emerald-200' :
                            task.status === 'Overdue' ? 'bg-rose-50 text-rose-700 border border-rose-200' :
                            task.status === 'In Progress' ? 'bg-blue-50 text-blue-700 border border-blue-200' :
                            'bg-amber-50 text-amber-700 border border-amber-200'
                          }`}
                        >
                          <option value="Pending">PENDING</option>
                          <option value="In Progress">IN PROGRESS</option>
                          <option value="Completed">COMPLETED</option>
                          <option value="Overdue">OVERDUE</option>
                        </select>
                      </td>

                      {/* Priority */}
                      <td className="p-3 font-bold">
                        <span className={task.priority === 'High' ? 'text-rose-600 font-extrabold' : task.priority === 'Medium' ? 'text-amber-600' : 'text-slate-500'}>
                          {task.priority}
                        </span>
                      </td>

                      {/* Due Date */}
                      <td className="p-3 text-slate-700 font-mono text-[11px] font-bold">
                        {task.dueOn}
                      </td>

                      {/* Actions */}
                      <td className="p-3 text-right">
                        <div className="inline-flex items-center justify-end gap-1">
                          {canUserEditOrReassignTask(task, currentUser, liveStaff) && (
                            <button
                              type="button"
                              onClick={() => handleOpenEditModal(task)}
                              className="p-1.5 text-slate-400 hover:text-[#6b52d1] hover:bg-purple-50 rounded-lg transition-colors cursor-pointer"
                              title={isManagerOrAdmin ? 'Edit or Reassign Task' : 'Edit Task'}
                            >
                              <Edit3 className="w-4 h-4" />
                            </button>
                          )}
                          {canUserEditOrReassignTask(task, currentUser, liveStaff) && (
                            <button
                              type="button"
                              onClick={() => handleToggleArchiveTask(task)}
                              className="p-1.5 text-slate-400 hover:text-amber-600 hover:bg-amber-50 rounded-lg transition-colors cursor-pointer"
                              title={task.archived ? 'Restore from Archive' : 'Archive Task'}
                            >
                              <Archive className="w-4 h-4" />
                            </button>
                          )}
                          {canDeleteTask(task) ? (
                            <button
                              type="button"
                              onClick={() => handleDeleteTask(task.id)}
                              className="p-1.5 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-lg transition-colors cursor-pointer"
                              title="Delete Task"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          ) : (
                            !canUserEditOrReassignTask(task, currentUser, liveStaff) && (
                              <span className="text-slate-300 text-[11px] p-1.5" title="Only Branch Head or Admin can delete tasks">
                                —
                              </span>
                            )
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })
              ) : (
                <tr>
                  <td colSpan={9} className="p-12 text-center text-slate-400 text-xs font-semibold">
                    No tasks found matching your filter scope.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Prerequisite Task Warning Modal */}
      {blockedPrereqModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4 animate-in fade-in duration-200">
          <div className="bg-white border border-slate-200 rounded-2xl w-full max-w-md shadow-2xl overflow-hidden animate-in zoom-in-95 duration-150">
            <div className="bg-amber-600 text-white px-5 py-3.5 flex justify-between items-center">
              <div className="flex items-center gap-2">
                <Lock className="w-5 h-5 text-amber-200" />
                <h3 className="text-sm font-extrabold">Prerequisite Task Required</h3>
              </div>
              <button
                type="button"
                onClick={() => setBlockedPrereqModal(null)}
                className="p-1 text-amber-200 hover:text-white rounded-lg hover:bg-amber-700 transition-colors"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 space-y-4 text-xs">
              <div className="bg-amber-50 border border-amber-200 rounded-xl p-3.5 text-amber-950 font-medium leading-relaxed">
                <p className="font-bold text-slate-900 mb-1 text-sm">Cannot Complete Task Yet!</p>
                Task <strong className="text-amber-900 font-extrabold">"{blockedPrereqModal.targetTask.title}"</strong> ({blockedPrereqModal.targetTask.id}) cannot be completed before its prerequisite task is finished.
              </div>

              <div className="bg-slate-50 border border-slate-200 rounded-xl p-3 space-y-2">
                <div className="flex items-center justify-between p-2 bg-amber-100/70 rounded-lg border border-amber-200 font-bold text-amber-950">
                  <span className="flex items-center gap-1.5">
                    <Lock className="w-3.5 h-3.5 text-amber-700" />
                    {blockedPrereqModal.prerequisiteTask.id}: {blockedPrereqModal.prerequisiteTask.title}
                  </span>
                  <span className="text-[9px] uppercase px-1.5 py-0.5 rounded bg-amber-200 text-amber-900 font-black">
                    {blockedPrereqModal.prerequisiteTask.status}
                  </span>
                </div>
                <div className="text-center text-slate-400 font-mono text-[10px]">
                  ⬇ must be completed before ⬇
                </div>
                <div className="flex items-center justify-between p-2 bg-white rounded-lg border border-slate-200 text-slate-600">
                  <span>{blockedPrereqModal.targetTask.id}: {blockedPrereqModal.targetTask.title}</span>
                  <span className="text-[9px] uppercase px-1.5 py-0.5 rounded bg-slate-100 text-slate-500 font-bold">
                    Blocked
                  </span>
                </div>
              </div>

              <div className="pt-2 border-t border-slate-100 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setBlockedPrereqModal(null)}
                  className="px-3.5 py-2 rounded-xl border border-slate-200 font-bold text-slate-600 hover:bg-slate-100"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={handleResolvePrereqAndComplete}
                  className="px-4 py-2 bg-amber-600 hover:bg-amber-700 text-white font-extrabold rounded-xl shadow-xs transition-colors flex items-center gap-1"
                >
                  <CheckCircle2 className="w-4 h-4" />
                  Complete Prerequisite & Proceed
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Pending Reason Prompt Modal */}
      {pendingReasonModalTask && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4 animate-in fade-in duration-200">
          <div className="bg-white border border-slate-200 rounded-2xl w-full max-w-md shadow-2xl overflow-hidden animate-in zoom-in-95 duration-150 font-sans">
            
            {/* Modal Header */}
            <div className="bg-amber-600 text-white px-6 py-4 flex justify-between items-center">
              <div className="flex items-center gap-2">
                <AlertCircle className="w-5 h-5 text-amber-100" />
                <h3 className="text-sm font-black tracking-tight">Provide Reason for Pending Status</h3>
              </div>
              <button
                type="button"
                onClick={() => setPendingReasonModalTask(null)}
                className="p-1 text-white/80 hover:text-white rounded-lg transition-colors"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Modal Body */}
            <div className="p-6 space-y-4 text-xs font-medium">
              <p className="font-semibold text-slate-700">
                Select a quick template or type any custom reason for <strong className="text-slate-900 font-bold">"{pendingReasonModalTask.title}"</strong>:
              </p>

              {/* Quick Template Chips */}
              <div className="space-y-1.5">
                <span className="text-[10px] font-black text-slate-400 uppercase tracking-widest block">Quick Reason Templates:</span>
                <div className="space-y-1.5">
                  {[
                    '📞 Customer Did Not Answer Call / Switch Off',
                    '💬 Customer Requested Call Back Later',
                    '🚗 Customer Asked to Postpone Site Visit',
                    '📄 Awaiting Document / Cost Sheet Approval',
                    '⏳ Pending Customer Decision / Budget Review'
                  ].map(template => (
                    <button
                      key={template}
                      type="button"
                      onClick={() => {
                        setSelectedPendingReason(template);
                        setCustomPendingReason(template);
                      }}
                      className={`w-full text-left p-2.5 rounded-xl border text-xs cursor-pointer transition-all ${
                        customPendingReason === template
                          ? 'border-amber-500 bg-amber-50 font-bold text-amber-950 shadow-2xs'
                          : 'border-slate-200 hover:bg-slate-50 text-slate-700 font-medium'
                      }`}
                    >
                      {template}
                    </button>
                  ))}
                </div>
              </div>

              {/* Always Accessible Custom Pending Reason Field */}
              <div>
                <label className="block text-[10px] font-black text-slate-500 uppercase tracking-widest mb-1 flex justify-between items-center">
                  <span>CUSTOM PENDING REASON / SPECIFIC DETAILS <span className="text-rose-500">*</span></span>
                  <span className="text-[9px] text-amber-600 font-bold">Editable</span>
                </label>
                <textarea
                  rows={3}
                  required
                  value={customPendingReason}
                  onChange={(e) => {
                    setCustomPendingReason(e.target.value);
                    setSelectedPendingReason('Custom');
                  }}
                  placeholder="Type any custom pending reason (e.g. Client traveling till Aug 15, call after 4 PM)..."
                  className="w-full bg-slate-50 border border-slate-300 rounded-xl p-3 text-slate-800 font-bold focus:border-amber-500 focus:outline-none text-xs"
                />
              </div>

              {/* Action Buttons */}
              <div className="pt-3 border-t border-slate-100 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setPendingReasonModalTask(null)}
                  className="px-4 py-2.5 rounded-xl border border-slate-200 font-bold text-slate-600 hover:bg-slate-100 transition-colors cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={!customPendingReason.trim()}
                  onClick={() => {
                    const finalReason = customPendingReason.trim() || 'Pending Action';
                    const res = changeTaskStatus(tasks, pendingReasonModalTask.id, 'Pending', { pendingReason: finalReason });
                    if (res.ok) {
                      commitTasksUpdate(res.tasks);
                    }
                    setPendingReasonModalTask(null);
                  }}
                  className="px-5 py-2.5 bg-amber-600 hover:bg-amber-700 text-white font-extrabold rounded-xl shadow-xs transition-colors cursor-pointer flex items-center gap-1.5 disabled:opacity-50"
                >
                  <Check className="w-4 h-4" />
                  Save Reason & Set Pending
                </button>
              </div>

            </div>
          </div>
        </div>
      )}

      {/* Add & Assign Task Modal */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4 animate-in fade-in duration-200">
          <div className="bg-white border border-slate-200 rounded-2xl w-full max-w-lg shadow-2xl overflow-hidden animate-in zoom-in-95 duration-150 max-h-[92vh] flex flex-col font-sans">
            
            {/* Header */}
            <div className="bg-slate-900 text-white px-5 sm:px-6 py-4 flex justify-between items-center border-b border-slate-800 shrink-0">
              <div className="flex items-center gap-2">
                <CheckSquare className="w-5 h-5 text-[#00AFD1]" />
                <h3 className="text-sm sm:text-base font-extrabold tracking-tight">
                  {editingTask
                    ? 'Edit & Reassign Task'
                    : isManagerOrAdmin
                      ? 'Create & Assign Staff Task'
                      : 'Add New Item to My To-Do List'}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => {
                  setIsModalOpen(false);
                  resetTaskForm();
                }}
                className="p-1 text-slate-400 hover:text-white rounded-lg hover:bg-slate-800 transition-colors shrink-0"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Form */}
            <form onSubmit={handleSaveTaskSubmit} className="p-4 sm:p-6 space-y-4 text-xs font-medium overflow-y-auto">
              {taskFormError && (
                <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-xs font-bold flex items-start gap-2">
                  <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
                  <span>{taskFormError}</span>
                </div>
              )}
              
              {/* Task Title */}
              <div>
                <label className="block text-[10px] font-black text-slate-500 uppercase tracking-widest mb-1">
                  {isManagerOrAdmin ? 'TASK TITLE' : 'TO-DO ITEM DESCRIPTION'} <span className="text-rose-500">*</span>
                </label>
                <input
                  required
                  type="text"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder={isManagerOrAdmin ? "e.g. Call customer for site visit confirmation" : "e.g. Follow up on 2BHK brochure & cost sheet"}
                  className="w-full bg-slate-50 border border-slate-200 rounded-xl p-3 text-slate-800 font-bold focus:border-[#6b52d1] focus:outline-none"
                />
              </div>

              {/* Related Lead */}
              <div>
                <label className="block text-[10px] font-black text-slate-500 uppercase tracking-widest mb-1">
                  RELATED LEAD / CUSTOMER NAME
                </label>
                <input
                  type="text"
                  value={leadName}
                  onChange={(e) => setLeadName(e.target.value)}
                  placeholder="e.g. Ajay (#30400) or Ravi"
                  className="w-full bg-slate-50 border border-slate-200 rounded-xl p-3 text-slate-800 font-semibold focus:border-[#6b52d1] focus:outline-none"
                />
              </div>

              {/* Assign To Employee Selector (Branch Head & Admin) */}
              {isBranchHeadOrAdmin ? (
                <div>
                  <label className="block text-[10px] font-black text-slate-500 uppercase tracking-widest mb-1">
                    ASSIGN TO EMPLOYEE {isBranchHead ? `(${branchLocation} Team Only)` : '(All Staff)'} <span className="text-rose-500">*</span>
                  </label>
                  <SearchableEmployeeSelect
                    value={targetStaffId}
                    onChange={(staffId) => setTargetStaffId(staffId)}
                    staffList={allowedAssigneeStaff}
                    placeholder={`Select ${isBranchHead ? `${branchLocation} Team Member` : 'Staff'}...`}
                  />
                </div>
              ) : (
                <div className="bg-slate-50 border border-slate-200 rounded-xl p-3 flex items-center justify-between">
                  <div>
                    <span className="block text-[10px] font-black text-slate-400 uppercase">Assigned To (My Task)</span>
                    <span className="font-extrabold text-slate-800 text-xs">👤 {currentUser.name} ({currentUser.role})</span>
                  </div>
                  <span className="text-[10px] font-bold px-2 py-0.5 rounded-md bg-purple-50 text-[#6b52d1] border border-purple-200">
                    Self Assigned
                  </span>
                </div>
              )}

              {/* Priority & Due Date */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-[10px] font-black text-slate-500 uppercase tracking-widest mb-1">
                    PRIORITY
                  </label>
                  <select
                    value={priority}
                    onChange={(e) => setPriority(e.target.value as any)}
                    className="w-full bg-slate-50 border border-slate-200 rounded-xl p-2.5 text-slate-800 font-bold focus:border-[#6b52d1] focus:outline-none cursor-pointer"
                  >
                    <option value="High">🔴 High</option>
                    <option value="Medium">🟡 Medium</option>
                    <option value="Low">🟢 Low</option>
                  </select>
                </div>

                <div>
                  <label className="block text-[10px] font-black text-slate-500 uppercase tracking-widest mb-1">
                    DUE DATE
                  </label>
                  <input
                    type="date"
                    value={dueDate}
                    onChange={(e) => setDueDate(e.target.value)}
                    className="w-full bg-slate-50 border border-slate-200 rounded-xl p-2.5 text-slate-800 font-bold focus:border-[#6b52d1] focus:outline-none"
                  />
                </div>

                {isManagerOrAdmin && (
                  <div>
                    <label className="block text-[10px] font-black text-slate-500 uppercase tracking-widest mb-1">
                      DUE TIME
                    </label>
                    <input
                      type="time"
                      value={dueTime}
                      onChange={(e) => setDueTime(e.target.value)}
                      className="w-full bg-slate-50 border border-slate-200 rounded-xl p-2.5 text-slate-800 font-bold focus:border-[#6b52d1] focus:outline-none"
                    />
                  </div>
                )}
              </div>

              {/* Estimated Duration & Prerequisite Task Selection (Admin/Manager only) */}
              {isManagerOrAdmin && (
                <>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-[10px] font-black text-slate-500 uppercase tracking-widest mb-1">
                        ESTIMATED DURATION
                      </label>
                      <select
                        value={estimatedDuration}
                        onChange={(e) => setEstimatedDuration(e.target.value)}
                        className="w-full bg-slate-50 border border-slate-200 rounded-xl p-2.5 text-slate-800 font-bold focus:border-[#6b52d1] focus:outline-none cursor-pointer"
                      >
                        {['15 mins', '30 mins', '45 mins', '1 hour', '1.5 hours', '2 hours', '4 hours', '1 day', '2 days'].map(d => (
                          <option key={d} value={d}>⏱️ {d}</option>
                        ))}
                      </select>
                    </div>

                    <div>
                      <label className="block text-[10px] font-black text-slate-500 uppercase tracking-widest mb-1">
                        PREREQUISITE TASK (MUST COMPLETE FIRST)
                      </label>
                      <select
                        value={prerequisiteTaskId}
                        onChange={(e) => setPrerequisiteTaskId(e.target.value)}
                        className="w-full bg-slate-50 border border-slate-200 rounded-xl p-2.5 text-slate-800 font-bold focus:border-[#6b52d1] focus:outline-none cursor-pointer"
                      >
                        <option value="">-- No Prerequisite --</option>
                        {tasks.filter(t => t.status !== 'Completed' && !t.archived && t.id !== editingTask?.id).map(t => (
                          <option key={t.id} value={t.id}>
                            🔒 [{t.id}] {t.title.length > 25 ? t.title.substring(0, 25) + '...' : t.title}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>

                  <div>
                    <label className="block text-[10px] font-black text-slate-500 uppercase tracking-widest mb-1">
                      INSTRUCTIONS / NOTES
                    </label>
                    <textarea
                      rows={3}
                      value={notes}
                      onChange={(e) => setNotes(e.target.value)}
                      placeholder="Enter specific executive instructions..."
                      className="w-full bg-slate-50 border border-slate-200 rounded-xl p-3 text-slate-800 font-normal focus:border-[#6b52d1] focus:outline-none resize-none text-xs"
                    />
                  </div>
                </>
              )}

              {/* Footer Actions */}
              <div className="pt-3 border-t border-slate-100 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setIsModalOpen(false);
                    resetTaskForm();
                  }}
                  className="px-4 py-2.5 rounded-xl border border-slate-200 text-slate-600 font-bold hover:bg-slate-100 transition-colors"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSubmittingTask}
                  className="px-6 py-2.5 bg-[#6b52d1] hover:bg-[#583ebf] text-white font-extrabold rounded-xl shadow-md transition-all cursor-pointer flex items-center gap-1.5 disabled:opacity-60"
                >
                  <Check className="w-4 h-4" />
                  {editingTask
                    ? 'Save Changes'
                    : isManagerOrAdmin
                      ? 'Assign Task'
                      : 'Save To-Do Item'}
                </button>
              </div>

            </form>
          </div>
        </div>
      )}

      {/* ── DAILY STANDARD PRE-TYPED TO-DO LIST MODAL ── */}
      {isDailyTodoModalOpen && (
        <div className="fixed inset-0 z-[9999] bg-slate-950/70 backdrop-blur-md flex items-center justify-center p-4 animate-in fade-in duration-200 font-sans">
          <div className="bg-gradient-to-b from-pink-50 via-rose-50 to-purple-50 rounded-3xl shadow-2xl border border-pink-200/80 w-full max-w-2xl overflow-hidden flex flex-col max-h-[90vh]">
            
            {/* Pink Cute Header matching Screenshot */}
            <div className="bg-gradient-to-r from-pink-500 via-rose-500 to-purple-600 p-5 text-white flex justify-between items-center shrink-0">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-2xl bg-white/20 backdrop-blur-md flex items-center justify-center text-xl shadow-xs">
                  📝
                </div>
                <div>
                  <div className="flex items-center gap-2">
                    <span className="text-[10px] font-black uppercase tracking-wider bg-white/20 px-2 py-0.5 rounded-md">
                      Daily Work Report Template
                    </span>
                    <span className="text-[10px] font-black uppercase tracking-wider bg-emerald-400 text-slate-900 px-2 py-0.5 rounded-md">
                      Auto-Pretyped Everyday
                    </span>
                  </div>
                  <h3 className="text-lg font-black text-white flex items-center gap-2 mt-0.5">
                    Standard Daily To-Do List
                  </h3>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setIsDailyTodoModalOpen(false)}
                className="p-2 rounded-full bg-white/10 hover:bg-white/20 text-white cursor-pointer transition-colors"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Notebook Content Container */}
            <div className="p-6 overflow-y-auto space-y-4 flex-1">
              
              {/* Daily Header Title Input */}
              <div className="bg-white/80 p-3.5 rounded-2xl border border-pink-200/60 shadow-2xs">
                <label className="block text-[10px] font-black text-pink-700 uppercase tracking-widest mb-1">
                  Report Date Header (Auto-Generated)
                </label>
                <input
                  type="text"
                  value={dailyHeaderTitle}
                  onChange={(e) => setDailyHeaderTitle(e.target.value)}
                  className="w-full bg-pink-50/50 border border-pink-200 rounded-xl px-3 py-2 text-sm font-black text-pink-950 focus:outline-none focus:border-pink-500 font-mono"
                  placeholder="e.g. TO DO List - 08/08/26 Saturday"
                />
              </div>

              {/* Toast Notifications */}
              {copySuccessToast && (
                <div className="flex items-center gap-2 p-3.5 bg-emerald-50 border border-emerald-200 text-emerald-800 rounded-xl text-xs font-black animate-in fade-in">
                  <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                  <span>🎉 Copied formatted To-Do List text report to clipboard! Paste into WhatsApp or Notes.</span>
                </div>
              )}
              {saveSuccessToast && (
                <div className="flex items-center gap-2 p-3.5 bg-purple-50 border border-purple-200 text-purple-800 rounded-xl text-xs font-black animate-in fade-in">
                  <CheckCircle2 className="w-4 h-4 text-purple-600 shrink-0" />
                  <span>💾 Saved daily items to CRM Tasks & local storage for today!</span>
                </div>
              )}

              {/* Standard 5 Pre-typed items list */}
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-black text-pink-900 uppercase tracking-wider">
                    Today's Pre-Typed To-Do Items ({dailyItems.length})
                  </span>
                  <button
                    type="button"
                    onClick={handleResetToStandard}
                    className="text-[11px] font-bold text-pink-700 hover:text-pink-900 flex items-center gap-1 cursor-pointer"
                  >
                    <RotateCcw className="w-3 h-3" /> Reset 5 Standard Items
                  </button>
                </div>

                <div className="space-y-2.5">
                  {dailyItems.map((item, idx) => (
                    <div key={item.id} className="bg-white/90 p-3.5 rounded-2xl border border-pink-200/80 shadow-2xs flex flex-col sm:flex-row items-start sm:items-center gap-3 group hover:border-pink-400 transition-colors">
                      <span className="w-7 h-7 rounded-xl bg-pink-100 text-pink-800 font-black text-xs flex items-center justify-center shrink-0">
                        {idx + 1}
                      </span>
                      
                      <div className="flex-1 w-full sm:w-auto">
                        <input
                          type="text"
                          value={item.title}
                          onChange={(e) => handleUpdateItemTitle(item.id, e.target.value)}
                          className="w-full bg-transparent font-extrabold text-slate-800 text-xs focus:outline-none focus:bg-pink-50/50 rounded p-1"
                          placeholder="Task title..."
                        />
                      </div>

                      <div className="flex items-center gap-2 w-full sm:w-auto shrink-0">
                        <span className="text-[11px] font-bold text-pink-600 whitespace-nowrap">Value / Count:</span>
                        <input
                          type="text"
                          value={item.value}
                          onChange={(e) => handleUpdateItemValue(item.id, e.target.value)}
                          className="w-36 bg-pink-50/70 border border-pink-200 rounded-xl px-2.5 py-1.5 text-xs font-black text-slate-900 focus:outline-none focus:border-pink-500 font-mono"
                          placeholder="e.g. Total 24+10"
                        />
                        {!item.isStandard && (
                          <button
                            type="button"
                            onClick={() => handleRemoveItem(item.id)}
                            className="p-1 text-slate-400 hover:text-rose-600 rounded cursor-pointer"
                            title="Remove Extra Item"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        )}
                      </div>
                    </div>
                  ))}
                </div>

                {/* + Add Extra Item Button */}
                <button
                  type="button"
                  onClick={handleAddExtraItem}
                  className="w-full py-2.5 border-2 border-dashed border-pink-300 hover:border-pink-500 bg-pink-50/30 hover:bg-pink-50/70 rounded-2xl text-xs font-black text-pink-700 flex items-center justify-center gap-2 cursor-pointer transition-all"
                >
                  <Plus className="w-4 h-4" />
                  <span>+ Add Extra To-Do Line Item</span>
                </button>
              </div>

              {/* Employee Signature / Regards Line */}
              <div className="bg-white/80 p-3.5 rounded-2xl border border-pink-200/60 shadow-2xs flex items-center justify-between gap-3">
                <div className="flex items-center gap-2">
                  <Heart className="w-4 h-4 text-pink-500 fill-pink-500 shrink-0" />
                  <span className="text-xs font-black text-pink-900">Regards Signature:</span>
                </div>
                <input
                  type="text"
                  value={dailyRegardsName}
                  onChange={(e) => setDailyRegardsName(e.target.value)}
                  className="w-48 bg-pink-50/50 border border-pink-200 rounded-xl px-3 py-1.5 text-xs font-black text-pink-950 focus:outline-none focus:border-pink-500"
                  placeholder="e.g. Nitu Rajbhar 🌺"
                />
              </div>

            </div>

            {/* Footer Action Buttons */}
            <div className="p-4 bg-white/90 border-t border-pink-200/80 flex flex-wrap items-center justify-between gap-3 shrink-0">
              <button
                type="button"
                onClick={handleSaveToCrmTasks}
                className="px-4 py-2.5 rounded-xl border border-purple-200 bg-purple-50 hover:bg-purple-100 text-purple-800 text-xs font-black transition-all cursor-pointer flex items-center gap-1.5"
              >
                <CheckCircle2 className="w-4 h-4 text-purple-600" />
                <span>Save to CRM Tasks Today</span>
              </button>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setIsDailyTodoModalOpen(false)}
                  className="px-4 py-2.5 rounded-xl border border-slate-200 text-slate-600 font-bold hover:bg-slate-100 transition-colors text-xs cursor-pointer"
                >
                  Close
                </button>
                <button
                  type="button"
                  onClick={handleCopyFormattedText}
                  className="px-5 py-2.5 bg-gradient-to-r from-pink-500 to-purple-600 hover:from-pink-600 hover:to-purple-700 text-white text-xs font-black rounded-xl shadow-md transition-all cursor-pointer flex items-center gap-2"
                >
                  <Copy className="w-4 h-4" />
                  <span>📋 Copy Formatted Text Report</span>
                </button>
              </div>
            </div>

          </div>
        </div>
      )}

    </div>
  );
}


export function AllTasksPage() {
  return <SellDoTasksView initialFilter="All" initialOwnership="All" />;
}

export function MyAssignedTasksPage() {
  return <SellDoTasksView initialFilter="All" initialOwnership="AssignedToMe" />;
}

export function BranchHeadTasksPage() {
  return <SellDoTasksView initialFilter="All" initialOwnership="BranchHeads" />;
}

export function MemberTasksPage() {
  return <SellDoTasksView initialFilter="All" initialOwnership="Members" />;
}

export function OpenTasksPage() {
  return <SellDoTasksView initialFilter="Open" />;
}

export function CompletedTasksPage() {
  return <SellDoTasksView initialFilter="Completed" />;
}

export function ArchivedTasksPage() {
  return <SellDoTasksView initialFilter="Archived" />;
}

export function NewTaskPage() {
  return <SellDoTasksView initialFilter="All" openCreateOnMount={true} />;
}
