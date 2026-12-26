import { doc, onSnapshot, setDoc } from '../firebase';
import { db } from '../firebase';
import { isSupabaseQuotaBlocked, supabase } from '../supabase';
import { Lead } from '../types';
import {
  ACCEPTED_BOOKINGS_LEDGER_KEY,
  AcceptedBookingLedgerEntry,
  buildAcceptedBookingLedgerEntry,
  isAcceptedBookingLead,
  isCancelledOrRejectedBookingLead,
  mergeAcceptedBookingsLedger,
  rehydrateAcceptedBookingsIntoLeads,
} from '../utils/acceptedBookingsLedger';

export * from '../utils/acceptedBookingsLedger';

const PENDING_BOOKING_SYNC_KEY = 'boss_crm_pending_booking_cloud_writes_v1';
let inMemoryLedger: Record<string, AcceptedBookingLedgerEntry> | null = null;
const ledgerSubscribers = new Set<(ledger: Record<string, AcceptedBookingLedgerEntry>) => void>();
let unsubFirestoreLedger: (() => void) | null = null;
let isSyncStarted = false;

function isBrowser(): boolean {
  return typeof window !== 'undefined' && typeof window.localStorage !== 'undefined';
}

export function getStoredAcceptedBookingsLedger(): Record<string, AcceptedBookingLedgerEntry> {
  if (inMemoryLedger) return inMemoryLedger;
  if (!isBrowser()) return {};
  try {
    const raw = localStorage.getItem(ACCEPTED_BOOKINGS_LEDGER_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
      inMemoryLedger = parsed;
      return parsed;
    }
  } catch {}
  return {};
}

function saveLedgerToStorage(next: Record<string, AcceptedBookingLedgerEntry>): void {
  inMemoryLedger = next;
  if (isBrowser()) {
    try {
      localStorage.setItem(ACCEPTED_BOOKINGS_LEDGER_KEY, JSON.stringify(next));
    } catch {}
  }
  for (const listener of ledgerSubscribers) {
    try {
      listener(next);
    } catch {}
  }
}

export function getPendingBookingSyncLeads(): Record<string, Lead> {
  if (!isBrowser()) return {};
  try {
    const raw = localStorage.getItem(PENDING_BOOKING_SYNC_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed : {};
  } catch {
    return {};
  }
}

export function enqueuePendingBookingSyncLead(lead: Lead): void {
  if (!isBrowser() || !lead?.id) return;
  try {
    const cur = getPendingBookingSyncLeads();
    cur[lead.id] = lead;
    localStorage.setItem(PENDING_BOOKING_SYNC_KEY, JSON.stringify(cur));
  } catch {}
}

export function clearPendingBookingSyncLead(leadId: string): void {
  if (!isBrowser() || !leadId) return;
  try {
    const cur = getPendingBookingSyncLeads();
    if (cur[leadId]) {
      delete cur[leadId];
      localStorage.setItem(PENDING_BOOKING_SYNC_KEY, JSON.stringify(cur));
    }
  } catch {}
}

export async function persistAcceptedBookingsLedger(
  entriesOrLeads: AcceptedBookingLedgerEntry[] | Lead[],
  allLeadsForCancellationCheck: Partial<Lead>[] = []
): Promise<Record<string, AcceptedBookingLedgerEntry>> {
  const entries: AcceptedBookingLedgerEntry[] = [];
  for (const item of entriesOrLeads || []) {
    if (!item) continue;
    if ('leadId' in item && 'lead' in item) {
      entries.push(item);
    } else {
      const built = buildAcceptedBookingLedgerEntry(item as Lead);
      if (built) entries.push(built);
    }
  }

  const next = mergeAcceptedBookingsLedger(
    getStoredAcceptedBookingsLedger(),
    entries,
    allLeadsForCancellationCheck
  );
  saveLedgerToStorage(next);

  const updatedAt = new Date().toISOString();

  setDoc(doc(db, 'crm_settings', 'accepted_bookings'), {
    data: next,
    updatedAt,
  }).catch(() => {});

  if (!isSupabaseQuotaBlocked()) {
    Promise.resolve(
      supabase.from('crm_settings').upsert({
        id: 'accepted_bookings',
        data: next,
        updated_at: updatedAt,
      })
    ).catch(() => {});
  }

  if (typeof fetch !== 'undefined') {
    fetch('/api/accepted-bookings/sync', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ entries: Object.values(next) }),
    })
      .then(async (resp) => {
        if (!resp.ok) return;
        const json = await resp.json().catch(() => null);
        if (json?.ledger && typeof json.ledger === 'object') {
          const mergedRemote = mergeAcceptedBookingsLedger(
            getStoredAcceptedBookingsLedger(),
            Object.values(json.ledger),
            allLeadsForCancellationCheck
          );
          saveLedgerToStorage(mergedRemote);
        }
      })
      .catch(() => {});
  }

  return next;
}

export function syncLeadToAcceptedBookingsLedger(lead: Lead): Record<string, AcceptedBookingLedgerEntry> {
  if (!lead || !lead.id) return getStoredAcceptedBookingsLedger();
  const current = getStoredAcceptedBookingsLedger();

  if (isAcceptedBookingLead(lead)) {
    const entry = buildAcceptedBookingLedgerEntry(lead);
    if (!entry) return current;
    const next = mergeAcceptedBookingsLedger(current, [entry]);
    saveLedgerToStorage(next);
    persistAcceptedBookingsLedger([entry]).catch(() => {});
    return next;
  }

  if (isCancelledOrRejectedBookingLead(lead) && current[lead.id]) {
    const next = mergeAcceptedBookingsLedger(current, [], [lead]);
    saveLedgerToStorage(next);
    persistAcceptedBookingsLedger([], [lead]).catch(() => {});
    return next;
  }

  return current;
}

export function reconcileLeadsWithAcceptedBookingsLedger(leads: Lead[]): Lead[] {
  const current = getStoredAcceptedBookingsLedger();
  const discovered: AcceptedBookingLedgerEntry[] = [];
  for (const lead of leads || []) {
    if (isAcceptedBookingLead(lead)) {
      const built = buildAcceptedBookingLedgerEntry(lead);
      if (built) discovered.push(built);
    }
  }

  const nextLedger = mergeAcceptedBookingsLedger(current, discovered, leads);
  if (JSON.stringify(nextLedger) !== JSON.stringify(current)) {
    saveLedgerToStorage(nextLedger);
    persistAcceptedBookingsLedger(Object.values(nextLedger), leads).catch(() => {});
  }

  const { leads: rehydrated } = rehydrateAcceptedBookingsIntoLeads(leads || [], nextLedger);
  return rehydrated;
}

export async function fetchAcceptedBookingsLedgerFromCloudAndServer(): Promise<
  Record<string, AcceptedBookingLedgerEntry>
> {
  const entries: AcceptedBookingLedgerEntry[] = [];

  if (typeof fetch !== 'undefined') {
    try {
      const resp = await fetch('/api/accepted-bookings', { cache: 'no-store' });
      if (resp.ok) {
        const json = await resp.json().catch(() => null);
        if (json?.ledger && typeof json.ledger === 'object') {
          entries.push(...(Object.values(json.ledger) as AcceptedBookingLedgerEntry[]));
        }
      }
    } catch {}
  }

  if (!isSupabaseQuotaBlocked()) {
    try {
      const { data } = await Promise.resolve(
        supabase.from('crm_settings').select('data').eq('id', 'accepted_bookings').maybeSingle()
      );
      if (data?.data && typeof data.data === 'object') {
        entries.push(...(Object.values(data.data) as AcceptedBookingLedgerEntry[]));
      }
    } catch {}
  }

  if (entries.length > 0) {
    const merged = mergeAcceptedBookingsLedger(getStoredAcceptedBookingsLedger(), entries);
    saveLedgerToStorage(merged);
    return merged;
  }

  return getStoredAcceptedBookingsLedger();
}

export function subscribeToAcceptedBookingsLedger(
  listener: (ledger: Record<string, AcceptedBookingLedgerEntry>) => void
): () => void {
  ledgerSubscribers.add(listener);
  listener(getStoredAcceptedBookingsLedger());

  if (!isSyncStarted && isBrowser()) {
    isSyncStarted = true;
    fetchAcceptedBookingsLedgerFromCloudAndServer().catch(() => {});
    try {
      unsubFirestoreLedger = onSnapshot(
        doc(db, 'crm_settings', 'accepted_bookings'),
        (snap) => {
          if (!snap.exists()) return;
          const raw = (snap.data() as any)?.data;
          if (!raw || typeof raw !== 'object') return;
          const merged = mergeAcceptedBookingsLedger(
            getStoredAcceptedBookingsLedger(),
            Object.values(raw) as AcceptedBookingLedgerEntry[]
          );
          saveLedgerToStorage(merged);
        },
        () => {}
      );
    } catch {}
  }

  return () => {
    ledgerSubscribers.delete(listener);
    if (ledgerSubscribers.size === 0) {
      isSyncStarted = false;
      unsubFirestoreLedger?.();
      unsubFirestoreLedger = null;
    }
  };
}
