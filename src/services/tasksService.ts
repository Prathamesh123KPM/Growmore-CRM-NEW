import { doc, onSnapshot, setDoc } from '../firebase';
import { db } from '../firebase';
import { isSupabaseQuotaBlocked, supabase, createRealtimeChannel } from '../supabase';
import { Staff } from '../types';
import {
  TASKS_STORAGE_KEY,
  DELETED_TASKS_STORAGE_KEY,
  TASKS_UPDATED_EVENT,
  TaskItem,
  canUserDeleteTask,
  mergeTasksCollections,
  sanitizeTaskList,
  TaskMutationResult,
} from '../utils/taskAllocationUtils';

export * from '../utils/taskAllocationUtils';

function isBrowser(): boolean {
  return typeof window !== 'undefined' && typeof window.localStorage !== 'undefined';
}

export function getDeletedTaskIds(): string[] {
  if (!isBrowser()) return [];
  try {
    const raw = localStorage.getItem(DELETED_TASKS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.map(x => String(x).trim()).filter(Boolean) : [];
  } catch {
    return [];
  }
}

export function saveDeletedTaskIds(ids: Iterable<string>): string[] {
  const unique = Array.from(new Set(Array.from(ids).map(x => String(x).trim()).filter(Boolean))).slice(-500);
  if (isBrowser()) {
    try {
      localStorage.setItem(DELETED_TASKS_STORAGE_KEY, JSON.stringify(unique));
    } catch {}
  }
  return unique;
}

export function getStoredTasks(): TaskItem[] {
  if (!isBrowser()) return [];
  try {
    const raw = localStorage.getItem(TASKS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    const deletedSet = new Set(getDeletedTaskIds());
    return sanitizeTaskList(parsed).filter(t => !deletedSet.has(t.id));
  } catch {
    return [];
  }
}

export function saveStoredTasks(tasks: TaskItem[], broadcast: boolean = true): TaskItem[] {
  const deletedSet = new Set(getDeletedTaskIds());
  const cleaned = sanitizeTaskList(tasks).filter(t => !deletedSet.has(t.id));
  if (isBrowser()) {
    try {
      localStorage.setItem(TASKS_STORAGE_KEY, JSON.stringify(cleaned));
      if (broadcast) {
        window.dispatchEvent(new CustomEvent(TASKS_UPDATED_EVENT, { detail: cleaned }));
      }
    } catch {}
  }
  return cleaned;
}

export function subscribeToTasks(callback: (tasks: TaskItem[]) => void): () => void {
  if (typeof window === 'undefined') return () => {};
  const handler = (event: Event) => {
    const detail = (event as CustomEvent).detail;
    callback(Array.isArray(detail) ? sanitizeTaskList(detail) : getStoredTasks());
  };
  const storageHandler = (event: StorageEvent) => {
    if (event.key === TASKS_STORAGE_KEY) {
      callback(getStoredTasks());
    }
  };
  window.addEventListener(TASKS_UPDATED_EVENT, handler);
  window.addEventListener('storage', storageHandler);
  return () => {
    window.removeEventListener(TASKS_UPDATED_EVENT, handler);
    window.removeEventListener('storage', storageHandler);
  };
}

export function deleteAllocatedTask(
  existingTasks: TaskItem[],
  taskId: string,
  currentUser: Staff,
  staffList: Staff[]
): TaskMutationResult {
  const target = existingTasks.find(t => t.id === taskId);
  if (!target) {
    return { ok: false, error: 'Task not found.', tasks: existingTasks };
  }
  if (!canUserDeleteTask(target, currentUser, staffList)) {
    return {
      ok: false,
      error: 'Permission Denied: Regular staff members cannot delete tasks. Only Branch Heads and Admin can delete tasks.',
      tasks: existingTasks,
    };
  }
  const deletedIds = saveDeletedTaskIds([...getDeletedTaskIds(), taskId]);
  const nextTasks = existingTasks.filter(t => t.id !== taskId && !deletedIds.includes(t.id));
  return { ok: true, task: target, tasks: nextTasks };
}

async function pushTasksToServer(tasks: TaskItem[], deletedIds: string[]): Promise<TaskItem[] | null> {
  if (typeof fetch === 'undefined') return null;
  try {
    const res = await fetch('/api/tasks', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ tasks, deletedIds }),
    });
    if (!res.ok) return null;
    const data = await res.json();
    if (Array.isArray(data?.tasks)) {
      return sanitizeTaskList(data.tasks);
    }
  } catch {}
  return null;
}

export async function syncTasksToCloudAndServer(
  tasks: TaskItem[],
  deletedIds: string[] = getDeletedTaskIds()
): Promise<TaskItem[]> {
  const cleanTasks = saveStoredTasks(tasks, true);
  const cleanDeleted = saveDeletedTaskIds(deletedIds);
  const updatedAt = new Date().toISOString();

  const serverMerged = await pushTasksToServer(cleanTasks, cleanDeleted);
  const finalTasks = serverMerged
    ? saveStoredTasks(mergeTasksCollections(cleanTasks, serverMerged, cleanDeleted), true)
    : cleanTasks;

  if (typeof window !== 'undefined') {
    try {
      await setDoc(doc(db, 'crm_settings', 'crm_tasks'), {
        tasks: finalTasks,
        deletedIds: cleanDeleted,
        updated_at: updatedAt,
      });
    } catch {}

    if (!isSupabaseQuotaBlocked()) {
      try {
        await supabase
          .from('crm_settings')
          .upsert({
            id: 'crm_tasks',
            data: { tasks: finalTasks, deletedIds: cleanDeleted },
            updated_at: updatedAt,
          });
      } catch {}
    }
  }

  return finalTasks;
}

export async function deleteTaskOnServer(taskId: string): Promise<void> {
  if (typeof fetch === 'undefined') return;
  try {
    await fetch(`/api/tasks/${encodeURIComponent(taskId)}`, { method: 'DELETE' });
  } catch {}
}

export function subscribeCloudTasks(): () => void {
  if (!isBrowser()) return () => {};

  const applyRemote = (remoteTasks: any[], remoteDeleted: any[] = []) => {
    const mergedDeleted = saveDeletedTaskIds([
      ...getDeletedTaskIds(),
      ...(Array.isArray(remoteDeleted) ? remoteDeleted : []),
    ]);
    const localTasks = getStoredTasks();
    const merged = mergeTasksCollections(localTasks, sanitizeTaskList(remoteTasks), mergedDeleted);
    saveStoredTasks(merged, true);
  };

  fetch('/api/tasks', { cache: 'no-store' })
    .then(res => (res.ok ? res.json() : null))
    .then(data => {
      if (Array.isArray(data?.tasks)) {
        applyRemote(data.tasks, data.deletedIds);
      }
    })
    .catch(() => {});

  let unsubFirestore: (() => void) | null = null;
  try {
    unsubFirestore = onSnapshot(
      doc(db, 'crm_settings', 'crm_tasks'),
      snap => {
        const data = snap.data();
        if (Array.isArray(data?.tasks)) {
          applyRemote(data.tasks, data.deletedIds);
        }
      },
      () => {}
    );
  } catch {}

  let channel: any = null;
  if (!isSupabaseQuotaBlocked()) {
    Promise.resolve(
      supabase.from('crm_settings').select('data').eq('id', 'crm_tasks').maybeSingle()
    )
      .then(({ data, error }) => {
        if (!error && Array.isArray(data?.data?.tasks)) {
          applyRemote(data.data.tasks, data.data.deletedIds);
        }
      })
      .catch(() => {});

    try {
      channel = createRealtimeChannel('crm_tasks')
        .on(
          'postgres_changes',
          { event: '*', schema: 'public', table: 'crm_settings', filter: 'id=eq.crm_tasks' },
          (payload: any) => {
            const newData = payload.new as any;
            if (Array.isArray(newData?.data?.tasks)) {
              applyRemote(newData.data.tasks, newData.data.deletedIds);
            }
          }
        )
        .subscribe();
    } catch {}
  }

  return () => {
    unsubFirestore?.();
    if (channel) {
      try { supabase.removeChannel(channel); } catch {}
    }
  };
}
