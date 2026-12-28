import { createSyncedSettingsStore } from './settingsConfigSync';
import {
  deduplicateOptionLabels,
  renameStringFieldsInLeadsCollection,
} from '../utils/settingsRenameUtils';

// Persistence and configuration helpers for CRM Settings modules

export const ROLE_PERMISSIONS_STORAGE_KEY = 'growmore_crm_role_permissions_v1';
export const INTEGRATIONS_STORAGE_KEY = 'growmore_crm_integrations_v1';
export const LOST_REASONS_STORAGE_KEY = 'growmore_crm_lost_reasons_v1';
export const LOST_REASONS_UPDATED_EVENT = 'growmore_lost_reasons_updated';
export const CUSTOM_FIELDS_STORAGE_KEY = 'growmore_crm_custom_fields_v1';
export const CUSTOM_FIELDS_UPDATED_EVENT = 'growmore_custom_fields_updated';
export const MESSAGE_TEMPLATES_STORAGE_KEY = 'growmore_crm_message_templates_v1';
export const NOTIFICATION_SETTINGS_STORAGE_KEY = 'growmore_crm_notification_settings_v1';
export const AUDIT_LOGS_STORAGE_KEY = 'growmore_crm_audit_logs_v1';

export const DEFAULT_PERM_MODULES = [
  'Leads',
  'Pipeline',
  'Bookings',
  'Reports',
  'Staff',
  'Settings',
  'Assets',
  'Automation',
] as const;

export const DEFAULT_PERM_ROLES = [
  'Super Admin',
  'Sales Manager',
  'Sales Executive',
  'Telecaller',
  'Accountant',
  'Read-only',
] as const;

export const DEFAULT_PERM_MATRIX: Record<string, Record<string, boolean>> = {
  'Super Admin': { Leads: true, Pipeline: true, Bookings: true, Reports: true, Staff: true, Settings: true, Assets: true, Automation: true },
  'Sales Manager': { Leads: true, Pipeline: true, Bookings: true, Reports: true, Staff: true, Settings: false, Assets: true, Automation: false },
  'Sales Executive': { Leads: true, Pipeline: true, Bookings: false, Reports: false, Staff: false, Settings: false, Assets: true, Automation: false },
  'Telecaller': { Leads: true, Pipeline: false, Bookings: false, Reports: false, Staff: false, Settings: false, Assets: true, Automation: false },
  'Accountant': { Leads: false, Pipeline: false, Bookings: true, Reports: true, Staff: false, Settings: false, Assets: false, Automation: false },
  'Read-only': { Leads: false, Pipeline: false, Bookings: false, Reports: true, Staff: false, Settings: false, Assets: false, Automation: false },
};

export const DEFAULT_INTEGRATIONS = [
  { name: 'Meta Ads (Facebook Lead Forms)', status: true, description: 'Real-time lead sync from Facebook & Instagram ad forms', icon: '📱' },
  { name: 'Google Ads (Lead Form Extensions)', status: false, description: 'Import leads from Google ad campaigns', icon: '🔍' },
  { name: 'WhatsApp Business API (Meta)', status: true, description: 'Send templates, receive messages and track delivery', icon: '💬' },
  { name: 'Twilio — Cloud Telephony', status: true, description: 'Call tracking, recording and IVR routing', icon: '📞' },
  { name: 'Mailchimp — Email Campaigns', status: false, description: 'Sync contacts and send email newsletters', icon: '✉️' },
  { name: 'Housing.com — Lead Portal', status: true, description: 'Auto-import leads from Housing.com listings', icon: '🏠' },
  { name: 'Zapier — Automation Connector', status: false, description: '1000+ integrations via webhook triggers', icon: '⚡' },
] as const;

export const DEFAULT_LOST_REASONS: string[] = [
  'Pricing too high',
  'Location not suitable',
  'Purchased elsewhere',
  'Postponed buying plan',
  'Loan / Finance issue',
  'Size / Configuration mismatch',
  'Unresponsive after site visit',
  'Competitor offer',
];

export interface CustomFieldConfig {
  id: string;
  label: string;
  key: string;
  entity: 'Lead' | 'Booking' | 'Project';
  type: 'text' | 'number' | 'select' | 'date';
  options?: string[];
  required: boolean;
  active: boolean;
}

export const DEFAULT_CUSTOM_FIELDS: CustomFieldConfig[] = [
  {
    id: 'cf_1',
    label: 'Possession Timeline',
    key: 'possession_timeline',
    entity: 'Lead',
    type: 'select',
    options: ['Ready to Move', 'Within 6 Months', '1 Year+', 'Investment'],
    required: false,
    active: true,
  },
  {
    id: 'cf_2',
    label: 'Funding Source',
    key: 'funding_source',
    entity: 'Lead',
    type: 'select',
    options: ['Self-Funded', 'Home Loan', 'Part Loan'],
    required: false,
    active: true,
  },
  {
    id: 'cf_3',
    label: 'Preferred Facing',
    key: 'preferred_facing',
    entity: 'Booking',
    type: 'select',
    options: ['East', 'North', 'West', 'Garden / Pool View'],
    required: false,
    active: true,
  },
  {
    id: 'cf_4',
    label: 'Tentative Booking Token Date',
    key: 'token_date',
    entity: 'Booking',
    type: 'date',
    required: false,
    active: true,
  },
];

export interface MessageTemplateConfig {
  id: string;
  name: string;
  channel: 'WhatsApp' | 'Email' | 'SMS';
  category: string;
  subject?: string;
  body: string;
  active: boolean;
  updatedAt: string;
}

export const DEFAULT_MESSAGE_TEMPLATES: MessageTemplateConfig[] = [
  {
    id: 'tpl_1',
    name: 'New Enquiry Welcome',
    channel: 'WhatsApp',
    category: 'Lead Intake',
    body: 'Hello {{name}}, thank you for enquiring about {{project}} with Growmore Developers. Our advisor will call you shortly to share floor plans and pricing.',
    active: true,
    updatedAt: '2026-07-20',
  },
  {
    id: 'tpl_2',
    name: 'Site Visit Confirmation',
    channel: 'WhatsApp',
    category: 'Site Visit',
    body: 'Hi {{name}}, your site visit for {{project}} is confirmed on {{date}} at {{time}}. Reply if you need location pin or pick-up assistance.',
    active: true,
    updatedAt: '2026-07-21',
  },
  {
    id: 'tpl_3',
    name: 'Follow-up Brochure Email',
    channel: 'Email',
    category: 'Follow-up',
    subject: '{{project}} Brochure & Pricing Details — Growmore CRM',
    body: 'Dear {{name}},\n\nPlease find the updated project highlights and payment schedule for {{project}}. Reach out anytime for a guided visit.',
    active: true,
    updatedAt: '2026-07-22',
  },
];

export interface NotificationPreferencesConfig {
  newLeadBrowserAlert: boolean;
  missedFollowupAlert: boolean;
  siteVisitReminderMinutes: number;
  dailyDigestEmail: boolean;
  whatsappInstantAlert: boolean;
  soundEnabled: boolean;
}

export const DEFAULT_NOTIFICATION_PREFERENCES: NotificationPreferencesConfig = {
  newLeadBrowserAlert: true,
  missedFollowupAlert: true,
  siteVisitReminderMinutes: 30,
  dailyDigestEmail: true,
  whatsappInstantAlert: true,
  soundEnabled: true,
};

export interface AuditLogEntry {
  id: string;
  user: string;
  action: string;
  time: string;
  ip: string;
  category?: string;
}

export const DEFAULT_AUDIT_LOGS: AuditLogEntry[] = [
  { id: 'al1', user: 'Sandeep Sharma', action: 'Updated pipeline stage — "Attempted" rotting days changed to 2', time: '2026-07-23 09:30', ip: '192.168.1.10', category: 'Pipeline' },
  { id: 'al2', user: 'Raj Kumar', action: 'Created new lead — Priya Sharma from Meta Ads campaign', time: '2026-07-23 08:15', ip: '192.168.1.22', category: 'Leads' },
  { id: 'al3', user: 'Sandeep Sharma', action: 'Invited new user — priya.j@growmore.in (Accountant role)', time: '2026-07-22 17:00', ip: '192.168.1.10', category: 'Users' },
  { id: 'al4', user: 'Meera Singh', action: 'Bulk updated 14 leads — Stage changed to Not Interested', time: '2026-07-22 14:30', ip: '192.168.1.18', category: 'Leads' },
  { id: 'al5', user: 'Sandeep Sharma', action: 'Enabled Meta Ads integration — connected page "Growmore Township"', time: '2026-07-21 11:00', ip: '192.168.1.10', category: 'Integrations' },
  { id: 'al6', user: 'Raj Kumar', action: 'Deleted duplicate lead — Amit Gupta (ID #30514)', time: '2026-07-21 10:15', ip: '192.168.1.22', category: 'Leads' },
];

function safeReadJson<T>(key: string, fallback: T): T {
  if (typeof window === 'undefined' || !window.localStorage) return fallback;
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function safeWriteJson(key: string, value: unknown): void {
  if (typeof window === 'undefined' || !window.localStorage) return;
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Ignore storage quota errors
  }
}

export function getStoredRolePermissions(): Record<string, Record<string, boolean>> {
  const saved = safeReadJson<Record<string, Record<string, boolean>> | null>(ROLE_PERMISSIONS_STORAGE_KEY, null);
  const merged: Record<string, Record<string, boolean>> = {};
  for (const role of DEFAULT_PERM_ROLES) {
    merged[role] = {
      ...DEFAULT_PERM_MATRIX[role],
      ...(saved && typeof saved[role] === 'object' ? saved[role] : {}),
    };
  }
  return merged;
}

export function saveStoredRolePermissions(matrix: Record<string, Record<string, boolean>>): void {
  safeWriteJson(ROLE_PERMISSIONS_STORAGE_KEY, matrix);
}

export function toggleRolePermission(
  matrix: Record<string, Record<string, boolean>>,
  role: string,
  mod: string
): Record<string, Record<string, boolean>> {
  const currentVal = Boolean(matrix[role]?.[mod]);
  return {
    ...matrix,
    [role]: {
      ...(matrix[role] || {}),
      [mod]: !currentVal,
    },
  };
}

export function getStoredIntegrationStates(): Record<string, boolean> {
  const defaults = Object.fromEntries(DEFAULT_INTEGRATIONS.map(i => [i.name, i.status]));
  const saved = safeReadJson<Record<string, boolean> | null>(INTEGRATIONS_STORAGE_KEY, null);
  if (!saved || typeof saved !== 'object') return defaults;
  return { ...defaults, ...saved };
}

export function saveStoredIntegrationStates(states: Record<string, boolean>): void {
  safeWriteJson(INTEGRATIONS_STORAGE_KEY, states);
}

export function deduplicateLostReasons(raw: unknown): string[] {
  return deduplicateOptionLabels(raw);
}

export function renameLostReasonInLeadsCollection<T extends Record<string, any>>(
  leads: T[],
  oldName: string,
  newName: string
): { updatedLeads: T[]; changedLeads: T[] } {
  return renameStringFieldsInLeadsCollection(leads, ['lostReason'], oldName, newName);
}

export function sanitizeCustomFieldsList(raw: unknown): CustomFieldConfig[] {
  if (!Array.isArray(raw)) return [];
  const valid: CustomFieldConfig[] = [];
  const seenIds = new Set<string>();
  for (const item of raw) {
    if (!item || typeof item !== 'object') continue;
    const label = String((item as any).label || '').replace(/\s+/g, ' ').trim();
    const key = String((item as any).key || '').trim();
    if (!label || !key) continue;
    const id = String((item as any).id || `cf_${key}`).trim();
    if (seenIds.has(id)) continue;
    seenIds.add(id);
    const entityRaw = (item as any).entity;
    const entity: 'Lead' | 'Booking' | 'Project' =
      entityRaw === 'Booking' || entityRaw === 'Project' ? entityRaw : 'Lead';
    const typeRaw = (item as any).type;
    const type: 'text' | 'number' | 'select' | 'date' =
      typeRaw === 'number' || typeRaw === 'select' || typeRaw === 'date' ? typeRaw : 'text';
    const options = Array.isArray((item as any).options)
      ? deduplicateOptionLabels((item as any).options)
      : undefined;
    valid.push({
      id,
      label,
      key,
      entity,
      type,
      ...(options && options.length > 0 ? { options } : {}),
      required: Boolean((item as any).required),
      active: (item as any).active !== false,
    });
  }
  return valid;
}

const lostReasonsStore = createSyncedSettingsStore<string[]>({
  storageKey: LOST_REASONS_STORAGE_KEY,
  eventName: LOST_REASONS_UPDATED_EVENT,
  apiEndpoint: '/api/lost-reasons',
  cloudDocId: 'lost_reasons',
  sseEventType: 'LOST_REASONS_UPDATED',
  responseField: 'reasons',
  getDefaultValue: () => [...DEFAULT_LOST_REASONS],
  sanitize: (raw) => deduplicateLostReasons(raw),
  isValidNonEmpty: (val) => Array.isArray(val) && val.length > 0,
});

const customFieldsStore = createSyncedSettingsStore<CustomFieldConfig[]>({
  storageKey: CUSTOM_FIELDS_STORAGE_KEY,
  eventName: CUSTOM_FIELDS_UPDATED_EVENT,
  apiEndpoint: '/api/custom-fields',
  cloudDocId: 'custom_fields',
  sseEventType: 'CUSTOM_FIELDS_UPDATED',
  responseField: 'fields',
  getDefaultValue: () => DEFAULT_CUSTOM_FIELDS.map(f => ({ ...f })),
  sanitize: (raw) => sanitizeCustomFieldsList(raw),
  isValidNonEmpty: (val) => Array.isArray(val),
});

export function getStoredLostReasons(): string[] {
  return lostReasonsStore.get();
}

export function saveStoredLostReasons(
  reasons: string[],
  options?: { skipCloudSync?: boolean; renameMeta?: { oldName: string; newName: string } }
): string[] {
  const next = lostReasonsStore.saveLocal(reasons, { force: !options?.skipCloudSync });
  if (!options?.skipCloudSync) {
    void persistLostReasonsToCloudAndServer(next, options?.renameMeta);
  }
  return next;
}

export async function persistLostReasonsToCloudAndServer(
  reasons: string[],
  renameMeta?: { oldName: string; newName: string }
): Promise<string[]> {
  return lostReasonsStore.persist(
    reasons,
    renameMeta && renameMeta.oldName && renameMeta.newName && renameMeta.oldName !== renameMeta.newName
      ? { renameFrom: renameMeta.oldName, renameTo: renameMeta.newName }
      : undefined
  );
}

export function subscribeToLostReasons(callback: (reasons: string[]) => void): () => void {
  return lostReasonsStore.subscribe(callback);
}

export function subscribeCloudLostReasons(): () => void {
  return lostReasonsStore.subscribeCloud();
}

export function resetLostReasonsCacheForTests(): void {
  lostReasonsStore.resetMemoryCacheForTests();
}

export function getStoredCustomFields(): CustomFieldConfig[] {
  return customFieldsStore.get();
}

export function saveStoredCustomFields(
  fields: CustomFieldConfig[],
  options?: { skipCloudSync?: boolean }
): CustomFieldConfig[] {
  const next = customFieldsStore.saveLocal(fields, { force: !options?.skipCloudSync });
  if (!options?.skipCloudSync) {
    void customFieldsStore.persist(next);
  }
  return next;
}

export async function persistCustomFieldsToCloudAndServer(
  fields: CustomFieldConfig[]
): Promise<CustomFieldConfig[]> {
  return customFieldsStore.persist(fields);
}

export function subscribeToCustomFields(callback: (fields: CustomFieldConfig[]) => void): () => void {
  return customFieldsStore.subscribe(callback);
}

export function subscribeCloudCustomFields(): () => void {
  return customFieldsStore.subscribeCloud();
}

export function getStoredMessageTemplates(): MessageTemplateConfig[] {
  const saved = safeReadJson<MessageTemplateConfig[] | null>(MESSAGE_TEMPLATES_STORAGE_KEY, null);
  if (Array.isArray(saved)) return saved;
  return DEFAULT_MESSAGE_TEMPLATES;
}

export function saveStoredMessageTemplates(templates: MessageTemplateConfig[]): void {
  safeWriteJson(MESSAGE_TEMPLATES_STORAGE_KEY, templates);
}

export function getStoredNotificationPreferences(): NotificationPreferencesConfig {
  const saved = safeReadJson<Partial<NotificationPreferencesConfig> | null>(NOTIFICATION_SETTINGS_STORAGE_KEY, null);
  return {
    ...DEFAULT_NOTIFICATION_PREFERENCES,
    ...(saved && typeof saved === 'object' ? saved : {}),
  };
}

export function saveStoredNotificationPreferences(prefs: NotificationPreferencesConfig): void {
  safeWriteJson(NOTIFICATION_SETTINGS_STORAGE_KEY, prefs);
}

export function getStoredAuditLogs(): AuditLogEntry[] {
  const saved = safeReadJson<AuditLogEntry[] | null>(AUDIT_LOGS_STORAGE_KEY, null);
  if (Array.isArray(saved) && saved.length > 0) return saved;
  return [...DEFAULT_AUDIT_LOGS];
}

export function appendAuditLog(user: string, action: string, category = 'Settings'): AuditLogEntry[] {
  const current = getStoredAuditLogs();
  const now = new Date();
  const pad = (n: number) => String(n).padStart(2, '0');
  const time = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())} ${pad(now.getHours())}:${pad(now.getMinutes())}`;
  const entry: AuditLogEntry = {
    id: `al_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    user: user || 'Super Admin',
    action,
    time,
    ip: 'Web CRM',
    category,
  };
  const updated = [entry, ...current].slice(0, 200);
  safeWriteJson(AUDIT_LOGS_STORAGE_KEY, updated);
  return updated;
}

export function normalizeStaffLocation(location?: string): string {
  const trimmed = (location || '').trim();
  if (!trimmed || trimmed === 'Palghar (HO)') return 'Palghar';
  if (trimmed === 'Boisar' || trimmed === 'Palghar' || trimmed === 'Virar' || trimmed === 'Saphale' || trimmed === 'Head Office') {
    return trimmed;
  }
  return trimmed;
}
