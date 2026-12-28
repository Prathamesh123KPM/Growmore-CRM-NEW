import {
  DEFAULT_PIPELINE_STAGES,
  PIPELINE_STAGES_STORAGE_KEY,
  PipelineStageConfig,
  sanitizePipelineStagesList,
} from './pipelineStagesService';
import { createSyncedSettingsStore } from './settingsConfigSync';

const pipelineStagesSyncStore = createSyncedSettingsStore<PipelineStageConfig[]>({
  storageKey: PIPELINE_STAGES_STORAGE_KEY,
  eventName: 'pipeline_stages_updated',
  apiEndpoint: '/api/pipeline-stages',
  cloudDocId: 'pipeline_stages',
  sseEventType: 'PIPELINE_STAGES_UPDATED',
  responseField: 'stages',
  getDefaultValue: () => DEFAULT_PIPELINE_STAGES.map(s => ({ ...s })),
  sanitize: (raw) => sanitizePipelineStagesList(raw),
  isValidNonEmpty: (val) => Array.isArray(val) && val.length > 0,
});

export async function persistPipelineStagesToCloudAndServer(
  stages: PipelineStageConfig[],
  renameMeta?: { oldName: string; newName: string }
): Promise<PipelineStageConfig[]> {
  return pipelineStagesSyncStore.persist(
    stages,
    renameMeta && renameMeta.oldName && renameMeta.newName && renameMeta.oldName !== renameMeta.newName
      ? { renameFrom: renameMeta.oldName, renameTo: renameMeta.newName }
      : undefined
  );
}

/** Bridge the settings UI to one shared authoritative server + cloud configuration store. */
export function subscribeCloudPipelineStages() {
  const onStageUpdated = (event: Event) => {
    if ((event as any).cloudOrigin) return;
    const detail = (event as CustomEvent).detail;
    const stages = Array.isArray(detail) ? detail : detail?.stages;
    const renameMeta = !Array.isArray(detail) ? detail?.renameMeta : undefined;
    if (!Array.isArray(stages) || stages.length === 0) return;
    void persistPipelineStagesToCloudAndServer(stages, renameMeta);
  };

  if (typeof window !== 'undefined') {
    window.addEventListener('pipeline_stages_updated', onStageUpdated);
  }

  const stopCloud = pipelineStagesSyncStore.subscribeCloud();

  return () => {
    stopCloud();
    if (typeof window !== 'undefined') {
      window.removeEventListener('pipeline_stages_updated', onStageUpdated);
    }
  };
}
