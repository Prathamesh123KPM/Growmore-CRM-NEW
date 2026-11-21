import { createClient } from '@supabase/supabase-js';

const supabaseUrl = (typeof import.meta !== 'undefined' && import.meta.env?.VITE_SUPABASE_URL) 
  || process.env.VITE_SUPABASE_URL 
  || 'https://pvcymitlqoypixcskcvt.supabase.co';

const supabaseKey = (typeof import.meta !== 'undefined' && import.meta.env?.VITE_SUPABASE_PUBLISHABLE_KEY) 
  || process.env.VITE_SUPABASE_PUBLISHABLE_KEY 
  || 'sb_publishable_8Pfst7GPOTUFEqeuVYAC-w_Mg4U7w1S';

export const supabase = createClient(supabaseUrl, supabaseKey, {
  auth: {
    persistSession: true,
    autoRefreshToken: true
  },
  realtime: {
    params: {
      eventsPerSecond: 20
    }
  }
});

export function createRealtimeChannel(prefix: string) {
  const channelName = `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
  return supabase.channel(channelName);
}

export default supabase;

