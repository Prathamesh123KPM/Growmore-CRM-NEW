import { supabase, createRealtimeChannel, isSupabaseQuotaBlocked } from '../supabase';
import { db, doc, setDoc, onSnapshot } from '../firebase';
import { DEFAULT_PIPELINE_STAGES, PIPELINE_STAGES_STORAGE_KEY } from './pipelineStagesService';

/** Bridge the existing settings UI to one shared configuration document in Firestore & Supabase. */
export function subscribeCloudPipelineStages() {
  const applyStages = (stages: any[]) => {
    localStorage.setItem(PIPELINE_STAGES_STORAGE_KEY, JSON.stringify(stages));
    const event = Object.assign(new CustomEvent('pipeline_stages_updated', { detail: stages }), { cloudOrigin: true });
    window.dispatchEvent(event);
  };

  const save = async (event: Event) => {
    const custom = event as CustomEvent;
    if ((event as any).cloudOrigin || !Array.isArray(custom.detail)) return;
    try {
      await setDoc(doc(db, 'crm_settings', 'pipeline_stages'), { stages: custom.detail, updated_at: new Date().toISOString() });
    } catch {}
    if (isSupabaseQuotaBlocked()) return;
    try {
      const { error } = await supabase
        .from('crm_settings')
        .upsert({ id: 'pipeline_stages', data: { stages: custom.detail }, updated_at: new Date().toISOString() });
      if (error) console.warn('Supabase pipeline stages sync notice:', error.message);
    } catch {}
  };

  window.addEventListener('pipeline_stages_updated', save);

  let unsubFirestore: (() => void) | null = null;
  try {
    unsubFirestore = onSnapshot(doc(db, 'crm_settings', 'pipeline_stages'), (snap) => {
      const data = snap.data();
      if (data?.stages && Array.isArray(data.stages)) {
        applyStages(data.stages);
      }
    }, () => {});
  } catch {}

  let channel: any = null;
  if (!isSupabaseQuotaBlocked()) {
    // Initial fetch
    supabase
      .from('crm_settings')
      .select('data')
      .eq('id', 'pipeline_stages')
      .maybeSingle()
      .then(({ data, error }) => {
        if (!error && data?.data?.stages && Array.isArray(data.data.stages)) {
          applyStages(data.data.stages);
        }
      });

    // Realtime subscription
    channel = createRealtimeChannel('pipeline_stages')
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'crm_settings', filter: 'id=eq.pipeline_stages' },
        (payload) => {
          const newData = payload.new as any;
          const stages = newData?.data?.stages && Array.isArray(newData.data.stages)
            ? newData.data.stages : DEFAULT_PIPELINE_STAGES;
          applyStages(stages);
        }
      )
      .subscribe();
  }

  return () => {
    unsubFirestore?.();
    if (channel) supabase.removeChannel(channel);
    window.removeEventListener('pipeline_stages_updated', save);
  };
}
