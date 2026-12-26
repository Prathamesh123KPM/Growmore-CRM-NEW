import { doc, onSnapshot, setDoc } from '../firebase';
import { db } from '../firebase';
import { Lead } from '../types';
import {
  BOOKING_NOTIFICATIONS_STORAGE_KEY,
  BOOKING_NOTIFICATIONS_UPDATED_EVENT,
  BookingApprovalNotification,
  buildBookingApprovalNotificationFromLead,
  dismissBookingNotifications,
  markBookingNotificationsRead,
  mergeBookingApprovalNotifications,
  reconcileBookingApprovalNotifications,
  sanitizeBookingNotification,
} from '../utils/bookingApprovalNotificationUtils';

export * from '../utils/bookingApprovalNotificationUtils';

let inMemoryNotifications: BookingApprovalNotification[] | null = null;
const notificationSubscribers = new Set<(list: BookingApprovalNotification[]) => void>();
let unsubFirestoreNotifications: (() => void) | null = null;
let serverEventSource: EventSource | null = null;
let isSyncStarted = false;

function isBrowser(): boolean {
  return typeof window !== 'undefined' && typeof window.localStorage !== 'undefined';
}

export function getStoredBookingNotifications(): BookingApprovalNotification[] {
  if (inMemoryNotifications) return inMemoryNotifications;
  if (!isBrowser()) return [];
  try {
    const raw = localStorage.getItem(BOOKING_NOTIFICATIONS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    const cleaned = parsed
      .map(sanitizeBookingNotification)
      .filter((x): x is BookingApprovalNotification => x !== null);
    inMemoryNotifications = cleaned;
    return cleaned;
  } catch {
    return [];
  }
}

function emitNotifications(next: BookingApprovalNotification[], broadcastWindow: boolean = true): void {
  inMemoryNotifications = next;
  if (isBrowser()) {
    try {
      localStorage.setItem(BOOKING_NOTIFICATIONS_STORAGE_KEY, JSON.stringify(next));
      if (broadcastWindow) {
        window.dispatchEvent(new CustomEvent(BOOKING_NOTIFICATIONS_UPDATED_EVENT, { detail: next }));
      }
    } catch {}
  }
  for (const listener of notificationSubscribers) {
    try {
      listener(next);
    } catch {}
  }
}

export function saveStoredBookingNotifications(
  next: BookingApprovalNotification[]
): BookingApprovalNotification[] {
  const merged = mergeBookingApprovalNotifications([], next);
  emitNotifications(merged);
  return merged;
}

export async function persistBookingNotificationsToServerAndCloud(
  notifications: BookingApprovalNotification[]
): Promise<BookingApprovalNotification[]> {
  const current = getStoredBookingNotifications();
  const merged = mergeBookingApprovalNotifications(current, notifications);
  emitNotifications(merged);

  // Persist to Firestore crm_settings/booking_approval_notifications
  setDoc(doc(db, 'crm_settings', 'booking_approval_notifications'), {
    data: merged,
    updatedAt: new Date().toISOString(),
  }).catch(() => {});

  // Persist to Express server API
  if (typeof fetch !== 'undefined') {
    try {
      const resp = await fetch('/api/booking-notifications/sync', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ notifications: merged }),
      });
      if (resp.ok) {
        const json = await resp.json();
        if (Array.isArray(json?.notifications)) {
          const synced = mergeBookingApprovalNotifications(getStoredBookingNotifications(), json.notifications);
          emitNotifications(synced);
          return synced;
        }
      }
    } catch {}
  }

  return merged;
}

export async function syncBookingNotificationForLead(
  lead: Partial<Lead>
): Promise<BookingApprovalNotification | null> {
  if (!lead || !lead.id) return null;
  const current = getStoredBookingNotifications();
  const existing = current.find(n => n.leadId === lead.id) || null;
  const built = buildBookingApprovalNotificationFromLead(lead, existing);
  if (!built) return null;
  const merged = mergeBookingApprovalNotifications(current, [built]);
  emitNotifications(merged);

  persistBookingNotificationsToServerAndCloud([built]).catch(() => {});
  return merged.find(n => n.leadId === lead.id) || built;
}

export function reconcileAndSyncBookingNotificationsFromLeads(
  leads: Partial<Lead>[]
): BookingApprovalNotification[] {
  const current = getStoredBookingNotifications();
  const { notifications, changed } = reconcileBookingApprovalNotifications(current, leads);
  if (changed) {
    emitNotifications(notifications);
    // Sync newly discovered or updated items asynchronously without blocking UI
    persistBookingNotificationsToServerAndCloud(notifications).catch(() => {});
  }
  return notifications;
}

export async function markBookingNotificationReadRemote(
  ids: string[] | 'all'
): Promise<BookingApprovalNotification[]> {
  const updated = markBookingNotificationsRead(getStoredBookingNotifications(), ids);
  emitNotifications(updated);

  setDoc(doc(db, 'crm_settings', 'booking_approval_notifications'), {
    data: updated,
    updatedAt: new Date().toISOString(),
  }).catch(() => {});

  if (typeof fetch !== 'undefined') {
    try {
      const resp = await fetch('/api/booking-notifications/read', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ids }),
      });
      if (resp.ok) {
        const json = await resp.json();
        if (Array.isArray(json?.notifications)) {
          const synced = mergeBookingApprovalNotifications(updated, json.notifications);
          emitNotifications(synced);
          return synced;
        }
      }
    } catch {}
  }
  return updated;
}

export async function dismissBookingNotificationRemote(
  ids: string[] | 'handled'
): Promise<BookingApprovalNotification[]> {
  const updated = dismissBookingNotifications(getStoredBookingNotifications(), ids);
  emitNotifications(updated);

  setDoc(doc(db, 'crm_settings', 'booking_approval_notifications'), {
    data: updated,
    updatedAt: new Date().toISOString(),
  }).catch(() => {});

  if (typeof fetch !== 'undefined') {
    try {
      const resp = await fetch('/api/booking-notifications/dismiss', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ids }),
      });
      if (resp.ok) {
        const json = await resp.json();
        if (Array.isArray(json?.notifications)) {
          const synced = mergeBookingApprovalNotifications(updated, json.notifications);
          emitNotifications(synced);
          return synced;
        }
      }
    } catch {}
  }
  return updated;
}

export async function fetchBookingNotificationsFromServer(): Promise<BookingApprovalNotification[]> {
  if (typeof fetch === 'undefined') return getStoredBookingNotifications();
  try {
    const resp = await fetch('/api/booking-notifications', { cache: 'no-store' });
    if (!resp.ok) return getStoredBookingNotifications();
    const json = await resp.json();
    if (Array.isArray(json?.notifications)) {
      const merged = mergeBookingApprovalNotifications(
        getStoredBookingNotifications(),
        json.notifications
      );
      emitNotifications(merged);
      return merged;
    }
  } catch {}
  return getStoredBookingNotifications();
}

function startBookingNotificationStreams(): void {
  if (isSyncStarted || !isBrowser()) return;
  isSyncStarted = true;

  fetchBookingNotificationsFromServer().catch(() => {});

  try {
    unsubFirestoreNotifications = onSnapshot(
      doc(db, 'crm_settings', 'booking_approval_notifications'),
      (snap) => {
        if (!snap.exists()) return;
        const raw = (snap.data() as any)?.data;
        if (!Array.isArray(raw)) return;
        const merged = mergeBookingApprovalNotifications(getStoredBookingNotifications(), raw);
        emitNotifications(merged);
      },
      () => {}
    );
  } catch {}

  try {
    const userId = localStorage.getItem('boss_crm_user_id') || '';
    if (typeof EventSource !== 'undefined' && userId) {
      const src = new EventSource(`/api/events?userId=${encodeURIComponent(userId)}`);
      serverEventSource = src;
      src.onmessage = (event) => {
        try {
          const payload = JSON.parse(event.data);
          if (
            (payload?.type === 'BOOKING_NOTIFICATION_CREATED' ||
              payload?.type === 'BOOKING_NOTIFICATION_UPDATED' ||
              payload?.type === 'BOOKING_NOTIFICATIONS_SYNCED') &&
            (payload.notification || Array.isArray(payload.notifications))
          ) {
            const incoming = payload.notifications || [payload.notification];
            const merged = mergeBookingApprovalNotifications(getStoredBookingNotifications(), incoming);
            emitNotifications(merged);
          } else if (payload?.type === 'LEAD_UPDATED' && payload.lead) {
            const built = buildBookingApprovalNotificationFromLead(payload.lead);
            if (built) {
              const merged = mergeBookingApprovalNotifications(getStoredBookingNotifications(), [built]);
              emitNotifications(merged);
            }
          }
        } catch {}
      };
      src.onerror = () => {
        // EventSource handles reconnection automatically; fallback fetch keeps data fresh
      };
    }
  } catch {}
}

export function subscribeToBookingNotifications(
  listener: (list: BookingApprovalNotification[]) => void
): () => void {
  notificationSubscribers.add(listener);
  listener(getStoredBookingNotifications());
  startBookingNotificationStreams();

  const onStorage = (e: StorageEvent) => {
    if (e.key === BOOKING_NOTIFICATIONS_STORAGE_KEY) {
      inMemoryNotifications = null;
      listener(getStoredBookingNotifications());
    }
  };
  const onCustom = (e: Event) => {
    const detail = (e as CustomEvent).detail;
    if (Array.isArray(detail)) listener(detail);
  };
  if (isBrowser()) {
    window.addEventListener('storage', onStorage);
    window.addEventListener(BOOKING_NOTIFICATIONS_UPDATED_EVENT, onCustom);
  }

  return () => {
    notificationSubscribers.delete(listener);
    if (isBrowser()) {
      window.removeEventListener('storage', onStorage);
      window.removeEventListener(BOOKING_NOTIFICATIONS_UPDATED_EVENT, onCustom);
    }
    if (notificationSubscribers.size === 0) {
      isSyncStarted = false;
      unsubFirestoreNotifications?.();
      unsubFirestoreNotifications = null;
      serverEventSource?.close();
      serverEventSource = null;
    }
  };
}
