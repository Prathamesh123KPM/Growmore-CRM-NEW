/**
 * Meta Conversions API (CAPI) Service
 * Allows sending Server-to-Server offline and CRM lead conversion events to Meta
 * Endpoint: https://graph.facebook.com/v21.0/{PIXEL_OR_DATASET_ID}/events
 */

import { getMetaAccessToken } from './metaApiService';
import { Lead } from '../types';

export interface MetaCapiUserData {
  em?: string[];
  ph?: string[];
  lead_id?: number | string;
  fn?: string[];
  ln?: string[];
}

export interface MetaCapiCustomData {
  event_source?: string;
  lead_event_source?: string;
  value?: number;
  currency?: string;
  content_name?: string;
  status?: string;
  [key: string]: any;
}

export interface MetaCapiEvent {
  action_source: 'system_generated' | 'website' | 'app' | 'physical_store' | 'other';
  event_name: 'Lead' | 'CompleteRegistration' | 'Contact' | 'Schedule' | 'Purchase' | string;
  event_time: number; // Unix timestamp in seconds
  user_data: MetaCapiUserData;
  custom_data?: MetaCapiCustomData;
}

export interface MetaCapiPayload {
  data: MetaCapiEvent[];
  test_event_code?: string;
}

export interface MetaCapiConfig {
  datasetId: string;
  testEventCode?: string;
  autoSyncOnAdd: boolean;
  enabled: boolean;
}

const STORAGE_KEY_CONFIG = 'growmore_meta_capi_config_v1';
const STORAGE_KEY_LOGS = 'growmore_meta_capi_event_logs_v1';

export function getMetaCapiConfig(): MetaCapiConfig {
  try {
    const raw = localStorage.getItem(STORAGE_KEY_CONFIG);
    if (raw) {
      return JSON.parse(raw);
    }
  } catch (e) {
    console.error('Failed to parse Meta CAPI config', e);
  }
  return {
    datasetId: '',
    testEventCode: '',
    autoSyncOnAdd: true,
    enabled: true
  };
}

export function saveMetaCapiConfig(cfg: MetaCapiConfig): void {
  try {
    localStorage.setItem(STORAGE_KEY_CONFIG, JSON.stringify(cfg));
  } catch (e) {
    console.error('Failed to save Meta CAPI config', e);
  }
}

/**
 * SHA-256 hash a string using the browser's native SubtleCrypto API.
 * Normalizes input: trims whitespace and lowercases.
 */
export async function sha256(value: string): Promise<string> {
  const normalized = value.trim().toLowerCase();
  if (!normalized) return '';
  const msgBuffer = new TextEncoder().encode(normalized);
  const hashBuffer = await crypto.subtle.digest('SHA-256', msgBuffer);
  const hashArray = Array.from(new Uint8Array(hashBuffer));
  return hashArray.map(b => b.toString(16).padStart(2, '0')).join('');
}

/**
 * Normalize phone number by removing all non-digits.
 * If phone does not include country code (e.g. 10 digits), assume India (+91) as default.
 */
export function normalizePhone(rawPhone: string): string {
  const digits = rawPhone.replace(/\D/g, '');
  if (!digits) return '';
  if (digits.length === 10) {
    return `91${digits}`;
  }
  return digits;
}

/**
 * Builds standard Meta CAPI payload from a CRM Lead object
 */
export async function buildMetaCapiPayloadForLead(lead: Partial<Lead>): Promise<MetaCapiPayload> {
  const userData: MetaCapiUserData = {};

  // Hash email if present
  if (lead.email && lead.email.trim()) {
    const hashedEmail = await sha256(lead.email);
    if (hashedEmail) {
      userData.em = [hashedEmail];
    }
  }

  // Hash phone if present
  if (lead.phone && lead.phone.trim()) {
    const cleanPhone = normalizePhone(lead.phone);
    if (cleanPhone) {
      const hashedPhone = await sha256(cleanPhone);
      if (hashedPhone) {
        userData.ph = [hashedPhone];
      }
    }
  }

  // If lead originated from Facebook form with lead_id
  const rawAny = lead as any;
  const leadId = rawAny.lead_id || rawAny.metaLeadId || (lead.id?.startsWith('fb_') ? lead.id.replace('fb_', '') : undefined);
  if (leadId && /^\d+$/.test(String(leadId))) {
    userData.lead_id = String(leadId);
  }

  // Unix timestamp (seconds)
  const eventTime = Math.floor(Date.now() / 1000);

  const event: MetaCapiEvent = {
    action_source: 'system_generated',
    custom_data: {
      event_source: 'crm',
      lead_event_source: 'Your CRM',
      content_name: lead.project || (lead as any).projectName || 'General Inquiry',
      status: lead.status || 'New'
    },
    event_name: 'Lead',
    event_time: eventTime,
    user_data: userData
  };

  const config = getMetaCapiConfig();
  const payload: MetaCapiPayload = {
    data: [event]
  };

  if (config.testEventCode && config.testEventCode.trim()) {
    payload.test_event_code = config.testEventCode.trim();
  }

  return payload;
}

export interface CapiLogEntry {
  id: string;
  timestamp: string;
  leadName?: string;
  leadPhone?: string;
  leadId?: string;
  success: boolean;
  statusText?: string;
  eventsReceived?: number;
  payloadSent: MetaCapiPayload;
  rawResponse?: any;
}

export function getCapiLogs(): CapiLogEntry[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY_LOGS);
    return raw ? JSON.parse(raw) : [];
  } catch {
    return [];
  }
}

function recordCapiLog(entry: CapiLogEntry) {
  try {
    const existing = getCapiLogs();
    const updated = [entry, ...existing.slice(0, 49)]; // keep latest 50 logs
    localStorage.setItem(STORAGE_KEY_LOGS, JSON.stringify(updated));
  } catch (e) {
    console.error('Failed to save CAPI log', e);
  }
}

/**
 * Sends a CAPI payload to Meta Graph API
 */
export async function sendMetaCapiEvent(
  payload: MetaCapiPayload,
  leadMeta?: { id?: string; name?: string; phone?: string }
): Promise<{ success: boolean; data?: any; error?: string }> {
  const config = getMetaCapiConfig();
  const datasetId = (config.datasetId || '').trim();
  const accessToken = getMetaAccessToken();

  if (!datasetId) {
    const msg = 'Meta Dataset ID / Pixel ID is not configured in Settings → Integrations.';
    console.warn('[Meta CAPI]', msg);
    return { success: false, error: msg };
  }

  if (!accessToken) {
    const msg = 'Meta Access Token is missing.';
    console.warn('[Meta CAPI]', msg);
    return { success: false, error: msg };
  }

  const url = `https://graph.facebook.com/v21.0/${datasetId}/events?access_token=${encodeURIComponent(accessToken)}`;

  try {
    const res = await fetch(url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json'
      },
      body: JSON.stringify(payload)
    });

    const json = await res.json();

    const isSuccess = res.ok && (!json.error || json.events_received > 0);

    recordCapiLog({
      id: `log_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
      timestamp: new Date().toISOString(),
      leadId: leadMeta?.id,
      leadName: leadMeta?.name,
      leadPhone: leadMeta?.phone,
      success: isSuccess,
      statusText: isSuccess ? `Delivered (${json.events_received || 1} events)` : (json.error?.message || 'Meta API error'),
      eventsReceived: json.events_received,
      payloadSent: payload,
      rawResponse: json
    });

    if (!res.ok || json.error) {
      return {
        success: false,
        error: json.error?.message || `HTTP ${res.status}: Failed to send event to Meta`
      };
    }

    return { success: true, data: json };
  } catch (err: any) {
    const errorMsg = err.message || 'Network error sending Meta CAPI event';
    recordCapiLog({
      id: `log_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
      timestamp: new Date().toISOString(),
      leadId: leadMeta?.id,
      leadName: leadMeta?.name,
      leadPhone: leadMeta?.phone,
      success: false,
      statusText: errorMsg,
      payloadSent: payload,
      rawResponse: { error: errorMsg }
    });
    return { success: false, error: errorMsg };
  }
}

/**
 * High-level helper: Ingest a lead and trigger CAPI in the background if enabled
 */
export async function dispatchMetaLeadCapi(lead: Partial<Lead>): Promise<void> {
  const config = getMetaCapiConfig();
  if (!config.enabled || !config.autoSyncOnAdd) {
    return;
  }
  // Don't block UI; dispatch asynchronously
  try {
    const payload = await buildMetaCapiPayloadForLead(lead);
    // Only send if there is at least an email or phone or lead_id to match
    const u = payload.data[0]?.user_data;
    if ((u?.em && u.em.length > 0) || (u?.ph && u.ph.length > 0) || u?.lead_id) {
      sendMetaCapiEvent(payload, {
        id: lead.id,
        name: lead.name,
        phone: lead.phone
      }).catch(err => console.error('Meta CAPI background sync error:', err));
    }
  } catch (err) {
    console.error('Error preparing Meta CAPI event for lead:', err);
  }
}
