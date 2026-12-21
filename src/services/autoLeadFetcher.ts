/**
 * Automated Continuous Lead Ingestion & Background Fetching Service
 * Automatically fetches new leads from Meta Facebook Graph API Lead Gen Forms,
 * deduplicates them against active CRM records, routes them to designated staff,
 * saves to local storage and syncs to Firebase Cloud Firestore without requiring
 * manual button clicks.
 */

import { Lead } from '../types';
import { fetchLiveMetaLeadForms, fetchLiveLeadsFromForm, fetchLiveLeadByLeadgenId, getMetaAccessToken, getLeadFetchCutoffTimestamp, checkMetaTokenHealth, runWithConcurrencyLimit } from './metaApiService';
import { getStoredRoutingRules, applyAutomaticLeadRouting, process15MinuteUnassignedLeads } from '../leadRouting';
import { syncAllLeadsToFirebase, syncAutomaticLeadUpdates } from '../firebaseSync';
import { formatUtcToAsiaKolkata, sanitizeLeadInsertTimestamps } from '../utils/metaTimestampUtils';
import { deduplicateIncomingLead } from '../utils/leadDedupeAndMergeUtils';
import { getProjectLocation } from '../projectsData';
import { getCanonicalProjectForForm } from './formProjectMappingService';
import { CANONICAL_BOOKING_STAFF_DIRECTORY } from '../utils/bookingAccessUtils';
import { filterLeadsForNotificationRecipient } from '../utils/leadNotificationRouting';

const CURRENT_TAB_ID = typeof crypto !== 'undefined' && crypto.randomUUID ? crypto.randomUUID() : `tab_${Date.now()}_${Math.random()}`;
const LEADER_CLAIM_KEY = 'crm_autofetch_leader_claim';
const LEADER_LEASE_MS = 45000;

function isLeaderTab(): boolean {
  if (typeof window === 'undefined' || typeof localStorage === 'undefined') return true;
  const now = Date.now();
  const raw = localStorage.getItem(LEADER_CLAIM_KEY);
  if (raw) {
    try {
      const claim = JSON.parse(raw);
      if (claim.tabId && claim.expiresAt > now) {
        if (claim.tabId === CURRENT_TAB_ID) {
          claim.expiresAt = now + LEADER_LEASE_MS;
          localStorage.setItem(LEADER_CLAIM_KEY, JSON.stringify(claim));
          return true;
        }
        return false;
      }
    } catch {
      // ignore JSON parse error
    }
  }
  const claim = { tabId: CURRENT_TAB_ID, expiresAt: now + LEADER_LEASE_MS };
  localStorage.setItem(LEADER_CLAIM_KEY, JSON.stringify(claim));
  return true;
}

export interface AutoFetchStatus {
  isRunning: boolean;
  lastRunTime: Date | null;
  lastNewLeadsCount: number;
  totalLeadsInDb: number;
  error: string | null;
  intervalSeconds: number;
}

type StatusListener = (status: AutoFetchStatus) => void;
type NewLeadsListener = (newLeads: Lead[]) => void;

class AutoLeadFetcherService {
  private static instance: AutoLeadFetcherService;
  
  private isRunning: boolean = false;
  private lastRunTime: Date | null = null;
  private lastNewLeadsCount: number = 0;
  private lastError: string | null = null;
  private intervalSeconds: number = 30; // Auto-fetch every 30 seconds
  private timerId: any = null;
  private initialized: boolean = false;
  private nextAllowedFetchAt: number = 0;
  private consecutiveNetworkFailures: number = 0;

  private statusListeners: Set<StatusListener> = new Set();
  private newLeadsListeners: Set<NewLeadsListener> = new Set();
  private broadcastChannel: BroadcastChannel | null = null;

  private getCurrentLeadsRef: (() => Lead[]) | null = null;
  private onAddBulkLeadsRef: ((leads: Lead[]) => void) | null = null;

  private constructor() {
    if (typeof window !== 'undefined' && 'BroadcastChannel' in window) {
      try {
        this.broadcastChannel = new BroadcastChannel('growmore_auto_lead_fetch_channel');
        this.broadcastChannel.onmessage = (event) => {
          if (event.data?.type === 'NEW_LEADS_INGESTED' && Array.isArray(event.data?.leads)) {
            this.notifyNewLeads(event.data.leads);
          }
        };
      } catch (e) {}
    }
  }

  public static getInstance(): AutoLeadFetcherService {
    if (!AutoLeadFetcherService.instance) {
      AutoLeadFetcherService.instance = new AutoLeadFetcherService();
    }
    return AutoLeadFetcherService.instance;
  }

  public getStatus(totalLeads: number = 0): AutoFetchStatus {
    return {
      isRunning: this.isRunning,
      lastRunTime: this.lastRunTime,
      lastNewLeadsCount: this.lastNewLeadsCount,
      totalLeadsInDb: totalLeads,
      error: this.lastError,
      intervalSeconds: this.intervalSeconds,
    };
  }

  public subscribeStatus(listener: StatusListener): () => void {
    this.statusListeners.add(listener);
    listener(this.getStatus());
    return () => this.statusListeners.delete(listener);
  }

  public subscribeNewLeads(listener: NewLeadsListener): () => void {
    this.newLeadsListeners.add(listener);
    return () => this.newLeadsListeners.delete(listener);
  }

  private notifyStatus(): void {
    const currentLeads = this.getCurrentLeadsRef ? this.getCurrentLeadsRef() : [];
    const status = this.getStatus(currentLeads.length);
    this.statusListeners.forEach((l) => {
      try { l(status); } catch (e) {}
    });
  }

  private notifyNewLeads(newLeads: Lead[]): void {
    let scopedLeads = newLeads;
    if (typeof window !== 'undefined' && typeof localStorage !== 'undefined') {
      const uid = localStorage.getItem('boss_crm_user_id');
      if (uid) {
        const activeUser = CANONICAL_BOOKING_STAFF_DIRECTORY.find(s => s.id === uid) || null;
        if (activeUser) {
          scopedLeads = filterLeadsForNotificationRecipient(newLeads, activeUser as any, [], {
            allowUnassignedForAdmin: true,
          });
        }
      }
    }
    if (scopedLeads.length === 0) return;
    this.newLeadsListeners.forEach((l) => {
      try { l(scopedLeads); } catch (e) {}
    });
  }

  /**
   * Initializes the continuous background fetching service.
   */
  public start(
    getCurrentLeads: () => Lead[],
    onAddBulkLeads: (leads: Lead[]) => void,
    intervalSeconds: number = 30
  ): () => void {
    this.getCurrentLeadsRef = getCurrentLeads;
    this.onAddBulkLeadsRef = onAddBulkLeads;
    this.intervalSeconds = intervalSeconds;

    if (this.initialized) {
      return () => this.stop();
    }
    this.initialized = true;

    // 1. Initial immediate background fetch after a short delay for smooth UI load
    const initialTimer = setTimeout(() => {
      this.executeFetch(false);
    }, 2000);

    // 2. Periodic background interval (skips execution when tab/screen is hidden)
    this.timerId = setInterval(() => {
      if (typeof document !== 'undefined' && document.hidden) return;
      this.executeFetch(false);
    }, this.intervalSeconds * 1000);

    // 3. Trigger immediate fetch when user returns to CRM tab or window gains focus
    const handleVisibility = () => {
      if (typeof document !== 'undefined' && document.visibilityState === 'visible') {
        const timeSinceLast = this.lastRunTime ? Date.now() - this.lastRunTime.getTime() : Infinity;
        if (timeSinceLast > 15000) {
          this.executeFetch(false);
        }
      }
    };

    const handleFocus = () => {
      const timeSinceLast = this.lastRunTime ? Date.now() - this.lastRunTime.getTime() : Infinity;
      if (timeSinceLast > 15000) {
        this.executeFetch(false);
      }
    };

    if (typeof window !== 'undefined') {
      document.addEventListener('visibilitychange', handleVisibility);
      window.addEventListener('focus', handleFocus);
    }

    return () => {
      clearTimeout(initialTimer);
      this.stop();
      if (typeof window !== 'undefined') {
        document.removeEventListener('visibilitychange', handleVisibility);
        window.removeEventListener('focus', handleFocus);
      }
    };
  }

  public stop(): void {
    if (this.timerId) {
      clearInterval(this.timerId);
      this.timerId = null;
    }
    this.initialized = false;
  }

  /**
   * Manually trigger an immediate fetch (e.g. from a refresh button)
   */
  public async triggerManualFetch(): Promise<{ newCount: number; error: string | null }> {
    return this.executeFetch(true);
  }

  /**
   * Core execution routine to fetch from Meta Graph API & Webhooks
   */
  public async executeFetch(isManual: boolean = false): Promise<{ newCount: number; error: string | null }> {
    if (!isManual && !isLeaderTab()) {
      return { newCount: 0, error: null };
    }
    if (!isManual && Date.now() < this.nextAllowedFetchAt) {
      return { newCount: 0, error: null };
    }
    if (typeof navigator !== 'undefined' && navigator.onLine === false) {
      return { newCount: 0, error: null };
    }

    if (this.isRunning) {
      return { newCount: 0, error: 'Fetch already in progress' };
    }

    this.isRunning = true;
    this.lastError = null;
    this.notifyStatus();

    let newCount = 0;

    try {
      const activeAccessToken = getMetaAccessToken();
      if (!activeAccessToken) {
        this.lastError = 'No Meta access token configured';
        this.isRunning = false;
        this.notifyStatus();
        return { newCount: 0, error: this.lastError };
      }

      // Fetch active lead forms from Meta Graph API
      const allForms = await fetchLiveMetaLeadForms(activeAccessToken);
      if (!allForms || !Array.isArray(allForms) || allForms.length === 0) {
        this.consecutiveNetworkFailures++;
        this.nextAllowedFetchAt = Date.now() + Math.min(300000, 30000 * this.consecutiveNetworkFailures);
      } else {
        this.consecutiveNetworkFailures = 0;
        this.nextAllowedFetchAt = 0;
      }
      
      if (allForms && Array.isArray(allForms) && allForms.length > 0) {
        // Filter out zero-submission archived forms to prevent connection saturation
        const forms = allForms.filter(f => f.leads_count === undefined || f.leads_count > 0 || f.status === 'ACTIVE');
        // Concurrency-throttled lead ingestion (5 workers max, 3 pages per form)
        const formLeadsArrays = await runWithConcurrencyLimit(
          forms,
          5,
          form => fetchLiveLeadsFromForm(form.id, form.name, activeAccessToken, 3)
        );

        const currentLeads = this.getCurrentLeadsRef ? this.getCurrentLeadsRef() : [];
        const existingPhones = new Set<string>();
        const existingEmails = new Set<string>();
        const existingIds = new Set<string>();

        currentLeads.forEach(l => {
          if (l.id) existingIds.add(l.id);
          if (l.phone) {
            const clean = l.phone.replace(/\D/g, '');
            if (clean.length >= 7) existingPhones.add(clean.slice(-10));
          }
          if (l.email) existingEmails.add(l.email.toLowerCase().trim());
        });

        const activeRules = getStoredRoutingRules().filter(r => r.status === 'Active');
        const newLeadsToIngest: Lead[] = [];

        for (let idx = 0; idx < forms.length; idx++) {
          const form = forms[idx];
          const formLeads = formLeadsArrays[idx] || [];

          for (const rl of formLeads) {
            const leadIdStr = rl.id;
            if (!leadIdStr) continue;

            // Check cutoff if explicitly configured
            const fetchCutoff = getLeadFetchCutoffTimestamp();
            const leadTime = rl.createdTime ? new Date(rl.createdTime).getTime() : Date.now();
            if (fetchCutoff > 0 && leadTime < fetchCutoff) {
              continue;
            }

            const metaUtcCreated = rl.createdTime || new Date().toISOString();
            const timeFormat = formatUtcToAsiaKolkata(metaUtcCreated);
            const syncedAtIso = new Date().toISOString();
            const syncedAtFormatted = formatUtcToAsiaKolkata(syncedAtIso).istFullDisplay;
            const cleanLeadgenId = rl.id.replace('lead_live_', '');

            const rawFormName = form.name || 'Meta Form';
            const { project: canonicalProject } = getCanonicalProjectForForm(form.id, rawFormName, form.name);
            const campaign = rl.campaignName || form.name || canonicalProject;
            const branch = getProjectLocation(canonicalProject);

            let candidateLead: Lead = {
              id: leadIdStr,
              leadgenId: cleanLeadgenId,
              formId: form.id,
              form_id: form.id,
              campaign_id: rl.campaign_id || rl.campaignId,
              campaignId: rl.campaign_id || rl.campaignId,
              adset_id: rl.adset_id || rl.adsetId,
              adsetId: rl.adset_id || rl.adsetId,
              ad_id: rl.ad_id || rl.adId,
              adId: rl.ad_id || rl.adId,
              rawFormName: rawFormName,
              name: rl.name || 'New Meta Lead Candidate',
              phone: rl.phone || '',
              email: rl.email || '',
              city: branch,
              branch: branch,
              source: 'Facebook',
              campaign: campaign,
              projectInterested: canonicalProject,
              project: canonicalProject,
              propertyType: (rl.propertyType || '1 BHK') as any,
              budget: rl.budget || '₹25 L - ₹45 L',
              assignedStaffId: 'unassigned',
              assignedTo: 'Unassigned',
              status: 'New Lead',
              priority: 'High',
              created_time: timeFormat.utcIso,
              createdAt: timeFormat.utcIso,
              createdDate: timeFormat.istDateStr,
              receivedTime: timeFormat.istFullDisplay,
              synced_at: syncedAtIso,
              syncedAt: syncedAtFormatted,
              fetchedAt: syncedAtFormatted,
              notes: `Auto-fetched live from Facebook Lead Form: ${form.name}`,
              visitHistory: [],
              followUpHistory: [],
              changeLogs: [{
                id: `log_autofetch_${rl.id}`,
                timestamp: timeFormat.istFullDisplay,
                user: 'Auto-Fetch Engine',
                role: 'System',
                action: 'Lead Ingested from Meta Ads (Auto-Fetch)',
                details: `Auto-fetched from Form: ${form.name} | Meta created_time: ${timeFormat.utcIso} -> ${timeFormat.istFullDisplay}`
              }]
            };

            // Two-tier deduplication: leadgen_id first, then normalized phone (+91 10-digit)
            const currentCombined = [...newLeadsToIngest, ...currentLeads];
            const dedupeResult = deduplicateIncomingLead(candidateLead, currentCombined, {
              actorName: 'Auto-Fetch Engine'
            });

            if (dedupeResult.action === 'DUPLICATE_LEADGEN_SKIPPED') {
              // Exact duplicate submission on leadgen_id -> drop/skip idempotently
              continue;
            }

            if (dedupeResult.action === 'RE_ENQUIRY_ATTACHED') {
              // Normalized phone already exists! Attached new enquiry as activity and flagged re-enquired.
              // Do NOT create a new row.
              const updatedMaster = dedupeResult.updatedMasterLead || dedupeResult.lead;
              const curIdx = currentLeads.findIndex(l => l.id === updatedMaster.id);
              if (curIdx !== -1) {
                currentLeads[curIdx] = updatedMaster;
              }
              syncAllLeadsToFirebase([updatedMaster]).catch(() => null);
              continue;
            }

            // Brand new lead: apply routing and clamp future timestamps
            let newLead = dedupeResult.sanitizedLead || dedupeResult.lead;
            newLead = applyAutomaticLeadRouting(newLead, activeRules) as Lead;
            newLead = sanitizeLeadInsertTimestamps(newLead);

            newLeadsToIngest.push(newLead);
            existingIds.add(newLead.id);
            newCount++;
          }
        }

        // Process real-time server webhook pending leads
        try {
          const webhookRes = await fetch('/api/leads/pending-webhooks').catch(() => null);
          if (webhookRes && webhookRes.ok) {
            const webhookData = await webhookRes.json().catch(() => null);
            if (webhookData && Array.isArray(webhookData.leads) && webhookData.leads.length > 0) {
              console.log(`[Auto-Fetch] Processing ${webhookData.leads.length} webhook leadgen notifications from server...`);
              for (const wh of webhookData.leads) {
                const whLeadgenId = (wh.leadgenId || '').replace('lead_live_', '').replace('lead_', '');
                if (!whLeadgenId) continue;
                const fullLeadId = `lead_live_${whLeadgenId}`;
                if (existingIds.has(fullLeadId) || existingIds.has(whLeadgenId)) continue;

                // Fetch real-time lead info from Graph API if token available
                const fetchedData = activeAccessToken ? await fetchLiveLeadByLeadgenId(whLeadgenId, activeAccessToken).catch(() => null) : null;
                if (!fetchedData) { console.warn('[Auto-Fetch] Lead details unavailable; retry through form synchronization:', whLeadgenId); continue; }
                const whCreatedTime = wh.createdTime || fetchedData?.createdTime || new Date().toISOString();
                const timeFormat = formatUtcToAsiaKolkata(whCreatedTime);
                const syncedAtIso = new Date().toISOString();
                const syncedAtFormatted = formatUtcToAsiaKolkata(syncedAtIso).istFullDisplay;
                const formName = forms.find(f => f.id === wh.formId)?.name || 'Meta Real-Time Webhook Lead';
                const { project: canonicalProject, rawFormName } = getCanonicalProjectForForm(wh.formId, formName, formName);
                const branch = getProjectLocation(canonicalProject);

                let candidateWhLead: Lead = {
                  id: fullLeadId,
                  leadgenId: whLeadgenId,
                  formId: wh.formId || fetchedData?.formId || 'webhook_form',
                  form_id: wh.formId || fetchedData?.form_id || 'webhook_form',
                  campaign_id: fetchedData?.campaign_id || fetchedData?.campaignId,
                  campaignId: fetchedData?.campaign_id || fetchedData?.campaignId,
                  adset_id: fetchedData?.adset_id || fetchedData?.adsetId,
                  adsetId: fetchedData?.adset_id || fetchedData?.adsetId,
                  ad_id: fetchedData?.ad_id || fetchedData?.adId,
                  adId: fetchedData?.ad_id || fetchedData?.adId,
                  rawFormName: rawFormName,
                  name: fetchedData?.name || 'Meta Real-Time Lead',
                  phone: fetchedData?.phone || '',
                  email: fetchedData?.email || '',
                  city: branch,
                  branch: branch,
                  source: 'Facebook',
                  campaign: formName,
                  projectInterested: canonicalProject,
                  project: canonicalProject,
                  propertyType: (fetchedData?.propertyType || '1 BHK') as any,
                  budget: fetchedData?.budget || '₹25 L - ₹45 L',
                  assignedStaffId: 'unassigned',
                  assignedTo: 'Unassigned',
                  status: 'New Lead',
                  priority: 'High',
                  created_time: timeFormat.utcIso,
                  createdAt: timeFormat.utcIso,
                  createdDate: timeFormat.istDateStr,
                  receivedTime: timeFormat.istFullDisplay,
                  synced_at: syncedAtIso,
                  syncedAt: syncedAtFormatted,
                  fetchedAt: syncedAtFormatted,
                  notes: `Ingested via real-time Meta Webhook (Leadgen ID: ${whLeadgenId})`,
                  visitHistory: [],
                  followUpHistory: [],
                  changeLogs: [{
                    id: `log_wh_${whLeadgenId}`,
                    timestamp: timeFormat.istFullDisplay,
                    user: 'Meta Webhook Receiver',
                    role: 'System',
                    action: 'Lead Ingested via Webhook',
                    details: `Real-time webhook notification processed for Leadgen ID: ${whLeadgenId}`
                  }]
                };

                const currentCombined = [...newLeadsToIngest, ...currentLeads];
                const dedupeResult = deduplicateIncomingLead(candidateWhLead, currentCombined, {
                  actorName: 'Meta Webhook Engine'
                });

                if (dedupeResult.action === 'DUPLICATE_LEADGEN_SKIPPED') {
                  continue;
                }

                if (dedupeResult.action === 'RE_ENQUIRY_ATTACHED') {
                  const updatedMaster = dedupeResult.updatedMasterLead || dedupeResult.lead;
                  const curIdx = currentLeads.findIndex(l => l.id === updatedMaster.id);
                  if (curIdx !== -1) {
                    currentLeads[curIdx] = updatedMaster;
                  }
                  syncAllLeadsToFirebase([updatedMaster]).catch(() => null);
                  continue;
                }

                let newWhLead = dedupeResult.sanitizedLead || dedupeResult.lead;
                newWhLead = applyAutomaticLeadRouting(newWhLead, activeRules) as Lead;
                newWhLead = sanitizeLeadInsertTimestamps(newWhLead);

                newLeadsToIngest.push(newWhLead);
                existingIds.add(newWhLead.id);
                newCount++;
              }
            }
          }
        } catch (e) {}

        if (newLeadsToIngest.length > 0) {
          console.log(`✨ [Auto-Fetch] Ingested ${newLeadsToIngest.length} brand new leads from Meta Ads!`);

          // Persist once to the shared authority; its listener updates every device.
          const savedCount = await syncAllLeadsToFirebase(newLeadsToIngest);
          if (savedCount !== newLeadsToIngest.length) throw new Error(`Only ${savedCount}/${newLeadsToIngest.length} imported leads were confirmed by Firestore`);

          this.notifyNewLeads(newLeadsToIngest);
        }

        // 15-Minute Unassigned SLA Auto-Assignment Job (ensures no lead remains stranded past 15m)
        try {
          const allCurrentToCheck = [...newLeadsToIngest, ...currentLeads];
          const slaResult = process15MinuteUnassignedLeads(allCurrentToCheck, activeRules);
          if (slaResult.assignedCount > 0) {
            console.log(`⚡ [Auto-Fetch] 15-Minute SLA Auto-Assignment job assigned ${slaResult.assignedCount} unassigned lead(s)!`);
            const newlyAssigned = slaResult.updatedLeads.filter(l => slaResult.assignedLeadIds.includes(l.id));
            syncAutomaticLeadUpdates(newlyAssigned, allCurrentToCheck).catch(() => null);
            if (this.broadcastChannel) {
              try {
                this.broadcastChannel.postMessage({
                  type: 'SLA_LEADS_ASSIGNED',
                  leads: newlyAssigned
                });
              } catch (e) {}
            }
          }
        } catch (e) {}
      }
    } catch (err: any) {
      const errMsg = err?.message || 'Error communicating with Meta API';
      this.consecutiveNetworkFailures++;
      this.nextAllowedFetchAt = Date.now() + Math.min(300000, 30000 * this.consecutiveNetworkFailures);
      console.warn('[Auto-Fetch] Background fetch notice:', errMsg);
      this.lastError = errMsg;
      // Alert admins immediately if token invalid or expired (do not fail silently)
      const activeAccessToken = getMetaAccessToken();
      if (activeAccessToken) {
        checkMetaTokenHealth(activeAccessToken, true).catch(() => {});
      }
    } finally {
      this.isRunning = false;
      this.lastRunTime = new Date();
      this.lastNewLeadsCount = newCount;
      this.notifyStatus();
    }

    return { newCount, error: this.lastError };
  }
}

export const autoLeadFetcher = AutoLeadFetcherService.getInstance();
