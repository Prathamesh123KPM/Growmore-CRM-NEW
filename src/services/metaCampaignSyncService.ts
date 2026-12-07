/**
 * Continuous Real-time Meta Facebook Campaign Synchronizer
 * 
 * Provides instant reflection of campaign status updates made on Facebook Ads Manager
 * (such as pausing or activating campaigns) without requiring manual page reloads.
 * 
 * - Polls Meta Graph API on dynamic interval (every 12 seconds)
 * - Triggers immediate sync the millisecond the user returns to the CRM tab (focus / visibilitychange)
 * - Emits global window events ('growmore_meta_campaigns_updated') and updates localStorage
 * - Notifies subscribers and displays unobtrusive live toast banners on status shifts
 */

import { fetchLiveCampaignsFromMeta, LiveMetaCampaign, getMetaAccessToken } from './metaApiService';

export interface CampaignStatusChange {
  campaignId: string;
  campaignName: string;
  previousStatus: 'ACTIVE' | 'PAUSED' | 'INACTIVE';
  newStatus: 'ACTIVE' | 'PAUSED' | 'INACTIVE';
  timestamp: string;
}

export interface MetaCampaignSyncListener {
  (data: { campaigns: LiveMetaCampaign[]; changes: CampaignStatusChange[] }): void;
}

class MetaCampaignSyncService {
  private static instance: MetaCampaignSyncService;

  private isRunning: boolean = false;
  private isSyncing: boolean = false;
  private timerId: any = null;
  private intervalMs: number = 12000; // 12 seconds interval
  private lastSyncTime: number = 0;
  private consecutiveFailures: number = 0;
  private nextAllowedSyncAt: number = 0;
  private previousStatuses: Map<string, 'ACTIVE' | 'PAUSED' | 'INACTIVE'> = new Map();
  private listeners: Set<MetaCampaignSyncListener> = new Set();
  private notificationListeners: Set<(change: CampaignStatusChange) => void> = new Set();

  private constructor() {
    this.seedKnownStatusesFromStorage();
  }

  public static getInstance(): MetaCampaignSyncService {
    if (!MetaCampaignSyncService.instance) {
      MetaCampaignSyncService.instance = new MetaCampaignSyncService();
    }
    return MetaCampaignSyncService.instance;
  }

  private seedKnownStatusesFromStorage() {
    try {
      if (typeof window === 'undefined') return;
      const savedCampaigns = localStorage.getItem('growmore_live_meta_campaigns');
      if (savedCampaigns) {
        const parsed: LiveMetaCampaign[] = JSON.parse(savedCampaigns);
        if (Array.isArray(parsed)) {
          parsed.forEach(c => {
            const eff = (c.effectiveStatus || c.status || 'PAUSED').toUpperCase();
            const clean = eff === 'ACTIVE' ? 'ACTIVE' : (eff.includes('PAUSE') ? 'PAUSED' : 'INACTIVE');
            this.previousStatuses.set(c.id, clean);
            this.previousStatuses.set(c.name.toLowerCase().trim(), clean);
          });
        }
      }

      const savedStatuses = localStorage.getItem('growmore_campaign_statuses_v1');
      if (savedStatuses) {
        const parsed = JSON.parse(savedStatuses);
        Object.entries(parsed).forEach(([name, status]) => {
          this.previousStatuses.set(name.toLowerCase().trim(), status as any);
        });
      }
    } catch (e) {
      console.warn('[MetaCampaignSync] Could not seed statuses from storage:', e);
    }
  }

  /**
   * Subscribe to real-time campaign sync updates
   */
  public subscribe(listener: MetaCampaignSyncListener): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  /**
   * Subscribe to individual status change toasts/notifications
   */
  public onStatusChange(listener: (change: CampaignStatusChange) => void): () => void {
    this.notificationListeners.add(listener);
    return () => this.notificationListeners.delete(listener);
  }

  /**
   * Perform an immediate sync with Meta Marketing API
   */
  public async syncNow(force: boolean = false): Promise<{ campaigns: LiveMetaCampaign[]; changes: CampaignStatusChange[] }> {
    if (this.isSyncing && !force) {
      return { campaigns: [], changes: [] };
    }
    if (!force && Date.now() < this.nextAllowedSyncAt) {
      return { campaigns: [], changes: [] };
    }
    if (typeof navigator !== 'undefined' && navigator.onLine === false) {
      return { campaigns: [], changes: [] };
    }

    this.isSyncing = true;
    try {
      const token = getMetaAccessToken();
      const campaigns = await fetchLiveCampaignsFromMeta(token, undefined, false);
      if (campaigns.length > 0) {
        this.consecutiveFailures = 0;
        this.nextAllowedSyncAt = 0;
      } else {
        this.consecutiveFailures++;
        this.nextAllowedSyncAt = Date.now() + Math.min(300000, 30000 * this.consecutiveFailures);
      }

      const changes: CampaignStatusChange[] = [];
      const nowStr = new Date().toISOString();

      campaigns.forEach(c => {
        const eff = (c.effectiveStatus || c.status || 'PAUSED').toUpperCase();
        const currentStatus: 'ACTIVE' | 'PAUSED' | 'INACTIVE' =
          eff === 'ACTIVE' ? 'ACTIVE' : (eff.includes('PAUSE') ? 'PAUSED' : 'INACTIVE');

        const keyName = c.name.toLowerCase().trim();
        const prevStatus = this.previousStatuses.get(c.id) || this.previousStatuses.get(keyName);

        if (prevStatus && prevStatus !== currentStatus) {
          changes.push({
            campaignId: c.id,
            campaignName: c.name,
            previousStatus: prevStatus,
            newStatus: currentStatus,
            timestamp: nowStr
          });

          console.log(`[MetaCampaignSync] ⚡ Live Facebook status shift detected for "${c.name}": ${prevStatus} ➔ ${currentStatus}`);
        }

        // Store new status
        this.previousStatuses.set(c.id, currentStatus);
        this.previousStatuses.set(keyName, currentStatus);
      });

      this.lastSyncTime = Date.now();

      // Dispatch global events for instant reactive UI updates
      if (typeof window !== 'undefined') {
        window.dispatchEvent(
          new CustomEvent('growmore_meta_campaigns_updated', {
            detail: { campaigns, changes }
          })
        );
        if (changes.length > 0) {
          window.dispatchEvent(new Event('storage'));
        }
      }

      // Notify all component subscribers
      this.listeners.forEach(l => {
        try { l({ campaigns, changes }); } catch (e) {}
      });

      // Status change toast notifications disabled per user request
      // changes.forEach(change => {
      //   this.notificationListeners.forEach(nl => {
      //     try { nl(change); } catch (e) {}
      //   });
      // });

      return { campaigns, changes };
    } catch (err) {
      this.consecutiveFailures++;
      this.nextAllowedSyncAt = Date.now() + Math.min(300000, 30000 * this.consecutiveFailures);
      console.warn('[MetaCampaignSync] Background sync notice:', (err as any)?.message || err);
      return { campaigns: [], changes: [] };
    } finally {
      this.isSyncing = false;
    }
  }

  /**
   * Start background sync & instant event listeners
   */
  public start(intervalSeconds: number = 60): () => void {
    this.intervalMs = intervalSeconds * 1000;
    if (this.isRunning) {
      return () => this.stop();
    }

    this.isRunning = true;

    // 1. Initial immediate background sync after 1 second
    const initialTimer = setTimeout(() => {
      this.syncNow(false);
    }, 1000);

    // 2. Periodic background poll (skips when hidden)
    this.timerId = setInterval(() => {
      if (typeof document !== 'undefined' && document.hidden) return;
      this.syncNow(false);
    }, this.intervalMs);

    // 3. Instant triggers when user returns to CRM tab from Facebook Ads Manager
    const handleFocusOrVisibility = () => {
      if (typeof document !== 'undefined' && document.visibilityState === 'visible') {
        const timeSinceLast = Date.now() - this.lastSyncTime;
        // If it's been more than 3 seconds since last sync, run immediately
        if (timeSinceLast > 3000) {
          console.log('[MetaCampaignSync] Tab focused / visible. Instant check against Meta Graph API...');
          this.syncNow(true);
        }
      }
    };

    if (typeof window !== 'undefined') {
      window.addEventListener('focus', handleFocusOrVisibility);
      document.addEventListener('visibilitychange', handleFocusOrVisibility);
      window.addEventListener('online', handleFocusOrVisibility);
    }

    return () => {
      clearTimeout(initialTimer);
      this.stop();
      if (typeof window !== 'undefined') {
        window.removeEventListener('focus', handleFocusOrVisibility);
        document.removeEventListener('visibilitychange', handleFocusOrVisibility);
        window.removeEventListener('online', handleFocusOrVisibility);
      }
    };
  }

  public stop(): void {
    if (this.timerId) {
      clearInterval(this.timerId);
      this.timerId = null;
    }
    this.isRunning = false;
  }
}

export const metaCampaignSyncService = MetaCampaignSyncService.getInstance();
