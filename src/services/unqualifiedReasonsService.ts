import { createSyncedSettingsStore } from './settingsConfigSync';
import {
  deduplicateOptionLabels,
  renameStringFieldsInLeadsCollection,
} from '../utils/settingsRenameUtils';

export const UNQUALIFIED_REASONS_STORAGE_KEY = 'growmore_crm_unqualified_reasons_v1';
export const UNQUALIFIED_REASONS_UPDATED_EVENT = 'growmore_unqualified_reasons_updated';

export const DEFAULT_UNQUALIFIED_REASONS = [
  'Budget does not match',
  'Location mismatch',
  'Looking for a smaller apartment',
  'Looking for a larger apartment',
  'False enquiry',
  'Possession dates don\'t match',
  'Invalid customer contact number',
  'Customer already booked property in past with us',
  'Booked with competitor',
  'Not answering / responding',
  'Not interested',
  'Is a Channel Partner',
  'Duplicate Customer',
  'Requirement for lower floors',
];

export function deduplicateUnqualifiedReasons(list: unknown): string[] {
  return deduplicateOptionLabels(list);
}

export function renameUnqualifiedReasonInLeadsCollection<T extends Record<string, any>>(
  leads: T[],
  oldName: string,
  newName: string
): { updatedLeads: T[]; changedLeads: T[] } {
  return renameStringFieldsInLeadsCollection(leads, ['unqualifiedReason'], oldName, newName);
}

const unqualifiedReasonsStore = createSyncedSettingsStore<string[]>({
  storageKey: UNQUALIFIED_REASONS_STORAGE_KEY,
  eventName: UNQUALIFIED_REASONS_UPDATED_EVENT,
  apiEndpoint: '/api/unqualified-reasons',
  cloudDocId: 'unqualified_reasons',
  sseEventType: 'UNQUALIFIED_REASONS_UPDATED',
  responseField: 'reasons',
  getDefaultValue: () => [...DEFAULT_UNQUALIFIED_REASONS],
  sanitize: (raw) => deduplicateUnqualifiedReasons(raw),
  isValidNonEmpty: (val) => Array.isArray(val) && val.length > 0,
});

export function getStoredUnqualifiedReasons(): string[] {
  return unqualifiedReasonsStore.get();
}

export function saveStoredUnqualifiedReasons(
  reasons: string[],
  options?: { skipCloudSync?: boolean; renameMeta?: { oldName: string; newName: string } }
): string[] {
  const next = unqualifiedReasonsStore.saveLocal(reasons, { force: !options?.skipCloudSync });
  if (!options?.skipCloudSync) {
    void persistUnqualifiedReasonsToCloudAndServer(next, options?.renameMeta);
  }
  return next;
}

export async function persistUnqualifiedReasonsToCloudAndServer(
  reasons: string[],
  renameMeta?: { oldName: string; newName: string }
): Promise<string[]> {
  return unqualifiedReasonsStore.persist(
    reasons,
    renameMeta && renameMeta.oldName && renameMeta.newName && renameMeta.oldName !== renameMeta.newName
      ? { renameFrom: renameMeta.oldName, renameTo: renameMeta.newName }
      : undefined
  );
}

export function subscribeToUnqualifiedReasons(callback: (reasons: string[]) => void): () => void {
  return unqualifiedReasonsStore.subscribe(callback);
}

export function subscribeCloudUnqualifiedReasons(): () => void {
  return unqualifiedReasonsStore.subscribeCloud();
}

export function resetUnqualifiedReasonsCacheForTests(): void {
  unqualifiedReasonsStore.resetMemoryCacheForTests();
}
