import { Staff } from '../types';
import { formatDate, formatDateOnly } from './formatUtils';
import { isQaTestTask } from './qaTestDataCleanup';

export const TASKS_STORAGE_KEY = 'boss_crm_tasks_v30';
export const DELETED_TASKS_STORAGE_KEY = 'boss_crm_deleted_tasks_v1';
export const TASKS_UPDATED_EVENT = 'growmore_tasks_updated';

export type TaskStatus = 'Pending' | 'In Progress' | 'Completed' | 'Overdue';
export type TaskPriority = 'High' | 'Medium' | 'Low';

export interface TaskItem {
  id: string;
  title: string;
  leadName: string;
  leadId?: string;
  phone?: string;
  assignedTo: string;
  assignedToId: string;
  assignedBy?: string;
  assignedById?: string;
  branch?: string;
  status: TaskStatus;
  priority: TaskPriority;
  createdOn: string;
  dueOn: string;
  notes?: string;
  estimatedDuration?: string;
  completedAt?: string;
  prerequisiteTaskId?: string;
  pendingReason?: string;
  archived?: boolean;
  archivedAt?: string;
  updatedAt?: string;
  createdAtIso?: string;
}

const LEGACY_DEMO_TASK_IDS = new Set(['T-101', 'T-102', 'T-103', 'T-104', 'T-105', 'T-106']);
const KNOWN_BRANCH_HEAD_IDS = new Set(['emp_3', 'emp_4', 'emp_5', 'emp_6']);

export function generateTaskId(prefix: string = 'T'): string {
  const ts = Date.now().toString(36).toUpperCase();
  const rand = Math.random().toString(36).slice(2, 7).toUpperCase();
  return `${prefix}-${ts}-${rand}`;
}

export function normalizeTaskStatus(raw?: any): TaskStatus {
  const s = String(raw || '').trim().toLowerCase();
  if (s === 'completed' || s === 'done') return 'Completed';
  if (s === 'in progress' || s === 'in_progress' || s === 'progress') return 'In Progress';
  if (s === 'overdue') return 'Overdue';
  return 'Pending';
}

export function normalizeTaskPriority(raw?: any): TaskPriority {
  const p = String(raw || '').trim().toLowerCase();
  if (p === 'high') return 'High';
  if (p === 'low') return 'Low';
  return 'Medium';
}

export function parseTaskDueTimestamp(dueOn?: string): number | null {
  if (!dueOn) return null;
  const raw = String(dueOn).trim();
  if (!raw) return null;
  try {
    const normalized = raw.replace(/\s+at\s+/i, ' ');
    const parsed = new Date(normalized);
    if (!isNaN(parsed.getTime())) {
      if (/^\d{4}-\d{2}-\d{2}$/.test(normalized)) {
        parsed.setHours(23, 59, 59, 999);
      }
      return parsed.getTime();
    }
  } catch {}
  return null;
}

export function isTaskOverdue(task: TaskItem, nowMs: number = Date.now()): boolean {
  if (!task || task.archived || task.status === 'Completed') return false;
  if (task.status === 'Overdue') return true;
  const dueMs = parseTaskDueTimestamp(task.dueOn);
  return dueMs !== null && dueMs < nowMs;
}

export function getTaskUpdatedMs(task: Partial<TaskItem>): number {
  const raw = task.updatedAt || task.completedAt || task.createdAtIso || task.createdOn || '';
  if (!raw) return 0;
  const clean = String(raw).replace(/\s+at\s+/i, ' ');
  const t = new Date(clean).getTime();
  return isNaN(t) ? 0 : t;
}

export function sanitizeTaskItem(raw: any): TaskItem | null {
  if (!raw || typeof raw !== 'object') return null;
  const id = String(raw.id || '').trim();
  const title = String(raw.title || raw.task || '').trim();
  if (!id || !title) return null;
  if (LEGACY_DEMO_TASK_IDS.has(id)) return null;
  if (isQaTestTask(raw)) return null;

  return {
    id,
    title,
    leadName: String(raw.leadName || 'General Task').trim() || 'General Task',
    ...(raw.leadId ? { leadId: String(raw.leadId) } : {}),
    ...(raw.phone ? { phone: String(raw.phone) } : {}),
    assignedTo: String(raw.assignedTo || '').trim() || 'Unassigned',
    assignedToId: String(raw.assignedToId || '').trim(),
    ...(raw.assignedBy ? { assignedBy: String(raw.assignedBy).trim() } : {}),
    ...(raw.assignedById ? { assignedById: String(raw.assignedById).trim() } : {}),
    ...(raw.branch ? { branch: String(raw.branch).trim() } : {}),
    status: normalizeTaskStatus(raw.status),
    priority: normalizeTaskPriority(raw.priority),
    createdOn: String(raw.createdOn || formatDate(new Date())),
    dueOn: String(raw.dueOn || `${formatDateOnly(new Date())} at 11:00`),
    ...(raw.notes ? { notes: String(raw.notes) } : {}),
    ...(raw.estimatedDuration ? { estimatedDuration: String(raw.estimatedDuration) } : {}),
    ...(raw.completedAt ? { completedAt: String(raw.completedAt) } : {}),
    ...(raw.prerequisiteTaskId ? { prerequisiteTaskId: String(raw.prerequisiteTaskId) } : {}),
    ...(raw.pendingReason ? { pendingReason: String(raw.pendingReason) } : {}),
    ...(raw.archived ? { archived: true } : {}),
    ...(raw.archivedAt ? { archivedAt: String(raw.archivedAt) } : {}),
    updatedAt: String(raw.updatedAt || raw.createdAtIso || new Date().toISOString()),
    ...(raw.createdAtIso ? { createdAtIso: String(raw.createdAtIso) } : {}),
  };
}

export function sanitizeTaskList(items: any[]): TaskItem[] {
  if (!Array.isArray(items)) return [];
  const byId = new Map<string, TaskItem>();
  for (const raw of items) {
    const clean = sanitizeTaskItem(raw);
    if (!clean) continue;
    const existing = byId.get(clean.id);
    if (!existing || getTaskUpdatedMs(clean) >= getTaskUpdatedMs(existing)) {
      byId.set(clean.id, clean);
    }
  }
  return Array.from(byId.values());
}

export function mergeTasksCollections(
  primary: TaskItem[],
  secondary: TaskItem[],
  deletedIds: Iterable<string> = []
): TaskItem[] {
  const deletedSet = new Set(Array.from(deletedIds).map(id => String(id).trim()).filter(Boolean));
  const merged = new Map<string, TaskItem>();

  for (const list of [secondary, primary]) {
    for (const item of sanitizeTaskList(list)) {
      if (deletedSet.has(item.id)) continue;
      const prev = merged.get(item.id);
      if (!prev || getTaskUpdatedMs(item) >= getTaskUpdatedMs(prev)) {
        merged.set(item.id, item);
      }
    }
  }

  return Array.from(merged.values()).sort((a, b) => getTaskUpdatedMs(b) - getTaskUpdatedMs(a));
}

export function isSuperAdminUser(user?: Partial<Staff> | null): boolean {
  if (!user) return false;
  const role = String(user.role || '').toLowerCase();
  const desig = String(user.designation || '').toLowerCase();
  const email = String(user.email || '').toLowerCase();
  const name = String(user.name || '').toLowerCase();
  return (
    role.includes('super admin') ||
    role === 'admin' ||
    role.includes('director') ||
    desig.includes('md & ceo') ||
    user.id === 'emp_1' ||
    user.id === 'emp_2' ||
    email.includes('sandeep.sharma') ||
    email.includes('hemlata.sharma') ||
    name === 'sandeep sharma' ||
    name === 'hemlata sharma'
  );
}

export function isAccountantUser(user?: Partial<Staff> | null): boolean {
  if (!user) return false;
  const role = String(user.role || '').toLowerCase();
  const desig = String(user.designation || '').toLowerCase();
  return role.includes('accountant') || desig.includes('accountant');
}

export function isBranchHeadUser(user?: Partial<Staff> | null): boolean {
  if (!user || isSuperAdminUser(user) || isAccountantUser(user)) return false;
  const role = String(user.role || '').toLowerCase();
  const desig = String(user.designation || '').toLowerCase();
  const id = String(user.id || '').trim();
  // Explicitly guards against matching Accountant Nandani Jha vs Branch Head Nandani Yadav (emp_6)
  return (
    KNOWN_BRANCH_HEAD_IDS.has(id) ||
    role.includes('branch head') ||
    role.includes('branch manager') ||
    role.includes('sales manager') ||
    role === 'manager' ||
    desig.includes('branch head') ||
    desig.includes('branch manager')
  );
}

export function isActiveStaffMember(staff?: Partial<Staff> | null): boolean {
  if (!staff || !staff.id || !staff.name) return false;
  const status = String(staff.status || 'Active').toLowerCase();
  return status !== 'inactive' && status !== 'suspended' && status !== 'deleted' && status !== 'resigned';
}

export function normalizeBranchLabel(raw?: string): string {
  const b = String(raw || '').trim();
  if (!b) return '';
  const lower = b.toLowerCase();
  if (lower.includes('palghar')) return 'Palghar';
  if (lower.includes('saphale')) return 'Saphale';
  if (lower.includes('virar')) return 'Virar';
  if (lower.includes('boisar')) return 'Boisar';
  if (lower.includes('naigaon')) return 'Naigaon';
  if (lower.includes('vasai')) return 'Vasai';
  if (lower.includes('nalasopara')) return 'Nalasopara';
  return b;
}

export function resolveStaffBranch(staff?: Partial<Staff> | null): string {
  if (!staff) return '';
  if (isSuperAdminUser(staff)) return 'All Locations';
  const rawBranchId = (staff as any).branch_id || (staff as any).branchId;
  if (rawBranchId) {
    const normalized = normalizeBranchLabel(String(rawBranchId));
    if (normalized) return normalized;
  }
  const rawBranch = (staff as any).branch || staff.location;
  if (rawBranch && rawBranch !== 'Head Office' && rawBranch !== 'All Locations' && rawBranch !== 'All Branch') {
    return normalizeBranchLabel(String(rawBranch));
  }
  const desig = String(staff.designation || '');
  if (desig) {
    const fromDesig = normalizeBranchLabel(desig);
    if (['Palghar', 'Saphale', 'Virar', 'Boisar', 'Naigaon', 'Vasai', 'Nalasopara'].includes(fromDesig)) {
      return fromDesig;
    }
  }
  const id = String(staff.id || '').toLowerCase();
  if (['emp_9', 'emp_5', 'emp_8', 'emp_12', 'emp_14', 'emp_15', 'emp_21'].includes(id)) return 'Palghar';
  if (['emp_6', 'emp_11'].includes(id)) return 'Saphale';
  if (['emp_4', 'emp_10', 'emp_16', 'emp_17', 'emp_19'].includes(id)) return 'Virar';
  if (['emp_3', 'emp_7', 'emp_13', 'emp_18'].includes(id)) return 'Boisar';
  return '';
}

export function getAllowedTaskAssignees(currentUser: Staff, staffList: Staff[]): Staff[] {
  const activeStaff = (staffList || []).filter(isActiveStaffMember);
  if (!currentUser) return activeStaff;

  if (isSuperAdminUser(currentUser)) {
    return activeStaff;
  }

  if (isBranchHeadUser(currentUser)) {
    const myBranch = resolveStaffBranch(currentUser).toLowerCase();
    const team = activeStaff.filter(s => {
      if (s.id === currentUser.id) return true;
      if (isSuperAdminUser(s) || isAccountantUser(s)) return false;
      const memberBranch = resolveStaffBranch(s).toLowerCase();
      if (!myBranch || myBranch === 'all locations' || myBranch === 'head office') return false;
      return memberBranch === myBranch;
    });
    return team.length > 0 ? team : [currentUser];
  }

  return [currentUser];
}

export function resolveCanonicalTaskAssignee(
  targetStaffIdOrName: string,
  allowedStaff: Staff[],
  _allStaff: Staff[] = allowedStaff
): Staff | null {
  const needle = String(targetStaffIdOrName || '').trim();
  if (!needle) return null;

  const byIdAllowed = allowedStaff.find(s => s.id === needle);
  if (byIdAllowed) return byIdAllowed;

  const lower = needle.toLowerCase();
  const byNameAllowed = allowedStaff.find(s => s.name.trim().toLowerCase() === lower);
  if (byNameAllowed) return byNameAllowed;

  return null;
}

export function isTaskAssignedToUser(task: TaskItem, user?: Partial<Staff> | null): boolean {
  if (!task || !user) return false;
  if (task.assignedToId && user.id) {
    return task.assignedToId === user.id;
  }
  const taskName = String(task.assignedTo || '').trim().toLowerCase();
  const userName = String(user.name || '').trim().toLowerCase();
  return Boolean(taskName && userName && taskName === userName);
}

export function isTaskCreatedByUser(task: TaskItem, user?: Partial<Staff> | null): boolean {
  if (!task || !user) return false;
  if (task.assignedById && user.id) {
    return task.assignedById === user.id;
  }
  const byName = String(task.assignedBy || '').trim().toLowerCase();
  const userName = String(user.name || '').trim().toLowerCase();
  return Boolean(byName && userName && byName === userName);
}

export function isSelfAddedTask(task: TaskItem): boolean {
  if (task.assignedById && task.assignedToId) {
    return task.assignedById === task.assignedToId;
  }
  const by = String(task.assignedBy || '').trim().toLowerCase();
  const to = String(task.assignedTo || '').trim().toLowerCase();
  return Boolean(by && to && by === to);
}

export function isBranchHeadRelatedTask(task: TaskItem, staffList: Staff[]): boolean {
  const assignee =
    staffList.find(s => s.id === task.assignedToId) ||
    staffList.find(s => s.name.trim().toLowerCase() === String(task.assignedTo || '').trim().toLowerCase());
  const creator =
    staffList.find(s => s.id === task.assignedById) ||
    staffList.find(s => s.name.trim().toLowerCase() === String(task.assignedBy || '').trim().toLowerCase());

  if (isBranchHeadUser(assignee) || isBranchHeadUser(creator)) return true;
  if (task.assignedToId && KNOWN_BRANCH_HEAD_IDS.has(task.assignedToId)) return true;
  if (task.assignedById && KNOWN_BRANCH_HEAD_IDS.has(task.assignedById)) return true;
  return false;
}

export function canUserViewTask(task: TaskItem, currentUser: Staff, staffList: Staff[]): boolean {
  if (!task || !currentUser) return false;
  if (isSuperAdminUser(currentUser)) return true;

  if (isTaskAssignedToUser(task, currentUser) || isTaskCreatedByUser(task, currentUser)) {
    return true;
  }

  if (isBranchHeadUser(currentUser)) {
    const myBranch = resolveStaffBranch(currentUser).toLowerCase();
    const assignee =
      staffList.find(s => s.id === task.assignedToId) ||
      staffList.find(s => s.name.trim().toLowerCase() === String(task.assignedTo || '').trim().toLowerCase());

    if (assignee) {
      if (isSuperAdminUser(assignee)) return false;
      const assigneeBranch = resolveStaffBranch(assignee).toLowerCase();
      return Boolean(myBranch && assigneeBranch === myBranch);
    }

    if (task.branch && myBranch) {
      return normalizeBranchLabel(task.branch).toLowerCase() === myBranch;
    }
    return false;
  }

  return false;
}

export function canUserEditOrReassignTask(task: TaskItem, currentUser: Staff, staffList: Staff[]): boolean {
  if (!task || !currentUser) return false;
  if (isSuperAdminUser(currentUser)) return true;
  if (isBranchHeadUser(currentUser)) {
    return canUserViewTask(task, currentUser, staffList);
  }
  return isTaskAssignedToUser(task, currentUser) || isTaskCreatedByUser(task, currentUser);
}

export function canUserDeleteTask(task: TaskItem, currentUser: Staff, staffList: Staff[]): boolean {
  if (!task || !currentUser) return false;
  if (isSuperAdminUser(currentUser)) return true;
  if (isBranchHeadUser(currentUser)) {
    return canUserViewTask(task, currentUser, staffList);
  }
  return false;
}

export interface CreateTaskInput {
  title: string;
  leadName?: string;
  leadId?: string;
  phone?: string;
  targetStaffId: string;
  priority?: TaskPriority;
  dueDate?: string;
  dueTime?: string;
  dueOn?: string;
  notes?: string;
  estimatedDuration?: string;
  prerequisiteTaskId?: string;
}

export interface TaskMutationResult {
  ok: boolean;
  error?: string;
  duplicate?: boolean;
  task?: TaskItem;
  tasks: TaskItem[];
  blockedByPrerequisite?: TaskItem;
}

export function findDuplicateActiveTask(
  tasks: TaskItem[],
  candidate: { title: string; assignedToId: string; leadName: string; dueOn: string }
): TaskItem | undefined {
  const normTitle = candidate.title.trim().toLowerCase();
  const normLead = candidate.leadName.trim().toLowerCase();
  const normAssignee = candidate.assignedToId.trim();
  const normDue = candidate.dueOn.trim().toLowerCase();

  return tasks.find(t =>
    !t.archived &&
    t.status !== 'Completed' &&
    t.title.trim().toLowerCase() === normTitle &&
    t.assignedToId.trim() === normAssignee &&
    t.leadName.trim().toLowerCase() === normLead &&
    t.dueOn.trim().toLowerCase() === normDue
  );
}

export function wouldCreatePrerequisiteCycle(tasks: TaskItem[], taskId: string, prereqId?: string): boolean {
  if (!prereqId) return false;
  if (prereqId === taskId) return true;
  const visited = new Set<string>([taskId]);
  let cursor: string | undefined = prereqId;
  while (cursor) {
    if (visited.has(cursor)) return true;
    visited.add(cursor);
    const nextTask = tasks.find(t => t.id === cursor);
    cursor = nextTask?.prerequisiteTaskId;
  }
  return false;
}

export function createAllocatedTask(
  existingTasks: TaskItem[],
  input: CreateTaskInput,
  currentUser: Staff,
  staffList: Staff[]
): TaskMutationResult {
  const title = String(input.title || '').trim();
  if (!title) {
    return { ok: false, error: 'Task title is required.', tasks: existingTasks };
  }

  const allowedStaff = getAllowedTaskAssignees(currentUser, staffList);
  const canDelegate = isSuperAdminUser(currentUser) || isBranchHeadUser(currentUser);
  const desiredStaffId = canDelegate ? String(input.targetStaffId || '').trim() : currentUser.id;

  const assignee = resolveCanonicalTaskAssignee(desiredStaffId, allowedStaff, staffList);
  if (!assignee) {
    return {
      ok: false,
      error: 'Please select a valid active staff member you are authorized to assign.',
      tasks: existingTasks,
    };
  }

  const todayStr = formatDateOnly(new Date());
  const dueTime = String(input.dueTime || '11:00').trim() || '11:00';
  const dueOn = String(input.dueOn || (input.dueDate ? `${input.dueDate} at ${dueTime}` : `${todayStr} at ${dueTime}`)).trim();
  const leadName = String(input.leadName || '').trim() || 'General Task';

  const duplicate = findDuplicateActiveTask(existingTasks, {
    title,
    assignedToId: assignee.id,
    leadName,
    dueOn,
  });
  if (duplicate) {
    return {
      ok: false,
      duplicate: true,
      error: `Duplicate task prevented: "${duplicate.title}" is already assigned to ${assignee.name} for ${dueOn}.`,
      task: duplicate,
      tasks: existingTasks,
    };
  }

  const nowIso = new Date().toISOString();
  const branch = resolveStaffBranch(assignee);

  const newTask: TaskItem = {
    id: generateTaskId('T'),
    title,
    leadName,
    ...(input.leadId ? { leadId: String(input.leadId) } : {}),
    ...(input.phone ? { phone: String(input.phone) } : {}),
    assignedTo: assignee.name,
    assignedToId: assignee.id,
    assignedBy: currentUser.name,
    assignedById: currentUser.id,
    ...(branch ? { branch } : {}),
    status: 'Pending',
    priority: normalizeTaskPriority(input.priority || 'High'),
    createdOn: formatDate(nowIso),
    dueOn,
    ...(input.notes?.trim() ? { notes: input.notes.trim() } : {}),
    estimatedDuration: input.estimatedDuration || '30 mins',
    ...(input.prerequisiteTaskId ? { prerequisiteTaskId: input.prerequisiteTaskId } : {}),
    updatedAt: nowIso,
    createdAtIso: nowIso,
  };

  return {
    ok: true,
    task: newTask,
    tasks: [newTask, ...existingTasks],
  };
}

export interface UpdateTaskInput {
  title?: string;
  leadName?: string;
  targetStaffId?: string;
  priority?: TaskPriority;
  dueDate?: string;
  dueTime?: string;
  dueOn?: string;
  notes?: string;
  estimatedDuration?: string;
  prerequisiteTaskId?: string;
  status?: TaskStatus;
  pendingReason?: string;
  archived?: boolean;
}

export function updateAllocatedTask(
  existingTasks: TaskItem[],
  taskId: string,
  input: UpdateTaskInput,
  currentUser: Staff,
  staffList: Staff[]
): TaskMutationResult {
  const target = existingTasks.find(t => t.id === taskId);
  if (!target) {
    return { ok: false, error: 'Task record not found.', tasks: existingTasks };
  }

  if (!canUserEditOrReassignTask(target, currentUser, staffList)) {
    return { ok: false, error: 'Permission denied: You cannot modify this task.', tasks: existingTasks };
  }

  const nextTitle = input.title !== undefined ? input.title.trim() : target.title;
  if (!nextTitle) {
    return { ok: false, error: 'Task title cannot be empty.', tasks: existingTasks };
  }

  let nextAssignedTo = target.assignedTo;
  let nextAssignedToId = target.assignedToId;
  let nextBranch = target.branch;

  if (input.targetStaffId !== undefined && input.targetStaffId !== target.assignedToId) {
    const canReassign = isSuperAdminUser(currentUser) || isBranchHeadUser(currentUser);
    if (!canReassign) {
      return { ok: false, error: 'Only Admin or Branch Head can reassign tasks to another user.', tasks: existingTasks };
    }
    const allowedStaff = getAllowedTaskAssignees(currentUser, staffList);
    const nextAssignee = resolveCanonicalTaskAssignee(input.targetStaffId, allowedStaff, staffList);
    if (!nextAssignee) {
      return { ok: false, error: 'Selected assignee is inactive or outside your authorized team.', tasks: existingTasks };
    }
    nextAssignedTo = nextAssignee.name;
    nextAssignedToId = nextAssignee.id;
    nextBranch = resolveStaffBranch(nextAssignee) || target.branch;
  }

  const nextPrereq = input.prerequisiteTaskId !== undefined ? (input.prerequisiteTaskId || undefined) : target.prerequisiteTaskId;
  if (wouldCreatePrerequisiteCycle(existingTasks, taskId, nextPrereq)) {
    return { ok: false, error: 'Invalid prerequisite: a task cannot depend on itself or form a cycle.', tasks: existingTasks };
  }

  const nextDueOn =
    input.dueOn !== undefined
      ? input.dueOn
      : input.dueDate
        ? `${input.dueDate} at ${(input.dueTime || '11:00').trim() || '11:00'}`
        : target.dueOn;

  const nowIso = new Date().toISOString();
  const updatedTask: TaskItem = {
    ...target,
    title: nextTitle,
    leadName: input.leadName !== undefined ? (input.leadName.trim() || 'General Task') : target.leadName,
    assignedTo: nextAssignedTo,
    assignedToId: nextAssignedToId,
    ...(nextBranch ? { branch: nextBranch } : {}),
    priority: input.priority !== undefined ? normalizeTaskPriority(input.priority) : target.priority,
    dueOn: nextDueOn,
    notes: input.notes !== undefined ? input.notes.trim() : target.notes,
    estimatedDuration: input.estimatedDuration !== undefined ? input.estimatedDuration : target.estimatedDuration,
    prerequisiteTaskId: nextPrereq,
    ...(input.archived !== undefined
      ? { archived: input.archived, archivedAt: input.archived ? nowIso : undefined }
      : {}),
    updatedAt: nowIso,
  };

  if (input.status !== undefined && input.status !== target.status) {
    return changeTaskStatus(
      existingTasks.map(t => (t.id === taskId ? updatedTask : t)),
      taskId,
      input.status,
      { pendingReason: input.pendingReason }
    );
  }

  const nextList = existingTasks.map(t => (t.id === taskId ? updatedTask : t));
  return { ok: true, task: updatedTask, tasks: nextList };
}

export function changeTaskStatus(
  existingTasks: TaskItem[],
  taskId: string,
  newStatus: TaskStatus,
  options: { pendingReason?: string; resolvePrerequisite?: boolean } = {}
): TaskMutationResult {
  const target = existingTasks.find(t => t.id === taskId);
  if (!target) {
    return { ok: false, error: 'Task not found.', tasks: existingTasks };
  }

  if (newStatus === 'Completed' && target.prerequisiteTaskId && !options.resolvePrerequisite) {
    const prereq = existingTasks.find(t => t.id === target.prerequisiteTaskId);
    if (prereq && prereq.status !== 'Completed') {
      return {
        ok: false,
        error: `Prerequisite task "${prereq.title}" must be completed first.`,
        blockedByPrerequisite: prereq,
        tasks: existingTasks,
      };
    }
  }

  const nowIso = new Date().toISOString();
  const completedAtStr = formatDate(nowIso);

  const nextTasks = existingTasks.map(t => {
    if (t.id === target.prerequisiteTaskId && newStatus === 'Completed' && options.resolvePrerequisite && t.status !== 'Completed') {
      return {
        ...t,
        status: 'Completed' as TaskStatus,
        completedAt: completedAtStr,
        pendingReason: undefined,
        updatedAt: nowIso,
      };
    }
    if (t.id !== taskId) return t;

    if (newStatus === 'Completed') {
      return {
        ...t,
        status: 'Completed' as TaskStatus,
        completedAt: completedAtStr,
        pendingReason: undefined,
        updatedAt: nowIso,
      };
    }

    if (newStatus === 'Pending') {
      return {
        ...t,
        status: 'Pending' as TaskStatus,
        completedAt: undefined,
        pendingReason: options.pendingReason !== undefined ? options.pendingReason : t.pendingReason,
        updatedAt: nowIso,
      };
    }

    return {
      ...t,
      status: newStatus,
      completedAt: undefined,
      updatedAt: nowIso,
    };
  });

  const updated = nextTasks.find(t => t.id === taskId);
  return { ok: true, task: updated, tasks: nextTasks };
}
