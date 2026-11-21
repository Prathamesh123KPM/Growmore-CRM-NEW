import { supabase, createRealtimeChannel } from '../supabase';
import { DEFAULT_PIPELINE_STAGES, PIPELINE_STAGES_STORAGE_KEY } from './pipelineStagesService';

/** Bridge the existing settings UI to one shared configuration document in Supabase. */
export function subscribeCloudPipelineStages() {
  const failed = (error: any) => window.dispatchEvent(new CustomEvent('crm:sync-error', {
    detail: { message: `Pipeline configuration was not synchronized: ${error.message}` }
  }));

  const save = async (event: Event) => {
    const custom = event as CustomEvent;
    if ((event as any).cloudOrigin || !Array.isArray(custom.detail)) return;
    try {
      const { error } = await supabase
        .from('crm_settings')
        .upsert({ id: 'pipeline_stages', data: { stages: custom.detail }, updated_at: new Date().toISOString() });
      if (error) failed(error);
    } catch (err: any) {
      failed(err);
    }
  };

  window.addEventListener('pipeline_stages_updated', save);

  // Initial fetch
  supabase
    .from('crm_settings')
    .select('data')
    .eq('id', 'pipeline_stages')
    .maybeSingle()
    .then(({ data, error }) => {
      if (!error && data?.data?.stages && Array.isArray(data.data.stages)) {
        localStorage.setItem(PIPELINE_STAGES_STORAGE_KEY, JSON.stringify(data.data.stages));
        const event = Object.assign(new CustomEvent('pipeline_stages_updated', { detail: data.data.stages }), { cloudOrigin: true });
        window.dispatchEvent(event);
      }
    });

  // Realtime subscription
  const channel = createRealtimeChannel('pipeline_stages')
    .on(
      'postgres_changes',
      { event: '*', schema: 'public', table: 'crm_settings', filter: 'id=eq.pipeline_stages' },
      (payload) => {
        const newData = payload.new as any;
        const stages = newData?.data?.stages && Array.isArray(newData.data.stages)
          ? newData.data.stages : DEFAULT_PIPELINE_STAGES;
        localStorage.setItem(PIPELINE_STAGES_STORAGE_KEY, JSON.stringify(stages));
        const event = Object.assign(new CustomEvent('pipeline_stages_updated', { detail: stages }), { cloudOrigin: true });
        window.dispatchEvent(event);
      }
    )
    .subscribe();

  return () => {
    supabase.removeChannel(channel);
    window.removeEventListener('pipeline_stages_updated', save);
  };
}
