import { createClient } from '@supabase/supabase-js';

const supabaseUrl = (typeof import.meta !== 'undefined' && import.meta.env?.VITE_SUPABASE_URL) 
  || process.env.VITE_SUPABASE_URL 
  || 'https://pvcymitlqoypixcskcvt.supabase.co';

const supabaseKey = (typeof import.meta !== 'undefined' && import.meta.env?.VITE_SUPABASE_PUBLISHABLE_KEY) 
  || process.env.VITE_SUPABASE_PUBLISHABLE_KEY 
  || 'sb_publishable_8Pfst7GPOTUFEqeuVYAC-w_Mg4U7w1S';

const SUPABASE_BLOCK_KEY = 'crm_supabase_quota_blocked_until';
const SUPABASE_BLOCK_TTL_MS = 15 * 60 * 1000; // 15 minutes
let memoryBlockedUntil = 0;

export function isSupabaseQuotaBlocked(): boolean {
  const now = Date.now();
  if (memoryBlockedUntil > now) return true;
  if (typeof window !== 'undefined') {
    for (const storage of [typeof sessionStorage !== 'undefined' ? sessionStorage : null, typeof localStorage !== 'undefined' ? localStorage : null]) {
      if (!storage) continue;
      try {
        const raw = storage.getItem(SUPABASE_BLOCK_KEY);
        if (raw) {
          const until = parseInt(raw, 10);
          if (!isNaN(until) && until > now) {
            memoryBlockedUntil = until;
            return true;
          }
          storage.removeItem(SUPABASE_BLOCK_KEY);
        }
      } catch {}
    }
  }
  return false;
}

export function markSupabaseQuotaBlocked(): void {
  const until = Date.now() + SUPABASE_BLOCK_TTL_MS;
  memoryBlockedUntil = until;
  if (typeof window !== 'undefined') {
    try {
      if (typeof sessionStorage !== 'undefined') sessionStorage.setItem(SUPABASE_BLOCK_KEY, String(until));
    } catch {}
    try {
      if (typeof localStorage !== 'undefined') localStorage.setItem(SUPABASE_BLOCK_KEY, String(until));
    } catch {}
  }
}

export function clearSupabaseQuotaBlock(): void {
  memoryBlockedUntil = 0;
  if (typeof window !== 'undefined') {
    try {
      if (typeof sessionStorage !== 'undefined') sessionStorage.removeItem(SUPABASE_BLOCK_KEY);
    } catch {}
    try {
      if (typeof localStorage !== 'undefined') localStorage.removeItem(SUPABASE_BLOCK_KEY);
    } catch {}
  }
}

const guardedSupabaseFetch: typeof fetch = async (input, init) => {
  // In browser sessions, short-circuit immediately if Supabase recently returned 402/CORS quota block
  if (typeof window !== 'undefined' && isSupabaseQuotaBlocked()) {
    return new Response(
      JSON.stringify({ message: 'Supabase egress quota restricted; using cloud fallback.' }),
      { status: 402, statusText: 'Payment Required', headers: { 'Content-Type': 'application/json' } }
    );
  }

  try {
    const response = await fetch(input, init);
    if (typeof window !== 'undefined' && response.status === 402) {
      markSupabaseQuotaBlocked();
    }
    return response;
  } catch (err) {
    // Browser CORS/network failure on a restricted endpoint (e.g. missing ACAO header on 402 gateway response)
    if (typeof window !== 'undefined') {
      markSupabaseQuotaBlocked();
      return new Response(
        JSON.stringify({ message: 'Supabase endpoint unreachable; using cloud fallback.' }),
        { status: 503, statusText: 'Service Unavailable', headers: { 'Content-Type': 'application/json' } }
      );
    }
    throw err;
  }
};

export const supabase = createClient(supabaseUrl, supabaseKey, {
  auth: {
    persistSession: true,
    autoRefreshToken: true
  },
  global: {
    fetch: guardedSupabaseFetch
  },
  realtime: {
    params: {
      eventsPerSecond: 20
    }
  }
});

// Multiplexed channel registry to prevent duplicate subscriptions and leaking channels
const activeChannels = new Map<string, any>();

export function createRealtimeChannel(prefix: string) {
  // If an active channel for this prefix already exists, cleanly remove it first to avoid stale/duplicate joins
  const existing = activeChannels.get(prefix);
  if (existing) {
    try {
      supabase.removeChannel(existing);
    } catch {}
    activeChannels.delete(prefix);
  }
  const channelName = `${prefix}_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`;
  const channel = supabase.channel(channelName);
  activeChannels.set(prefix, channel);
  return channel;
}

export function removeRealtimeChannel(prefixOrChannel: any) {
  if (!prefixOrChannel) return;
  if (typeof prefixOrChannel === 'string') {
    const ch = activeChannels.get(prefixOrChannel);
    if (ch) {
      try {
        supabase.removeChannel(ch);
      } catch {}
      activeChannels.delete(prefixOrChannel);
    }
  } else {
    for (const [key, val] of activeChannels.entries()) {
      if (val === prefixOrChannel) {
        activeChannels.delete(key);
        break;
      }
    }
    try {
      supabase.removeChannel(prefixOrChannel);
    } catch {}
  }
}

export default supabase;

