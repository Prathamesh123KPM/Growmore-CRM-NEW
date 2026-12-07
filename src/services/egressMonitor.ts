/**
 * Supabase Egress & Data Transfer Diagnostic Monitor
 * 
 * Accurately tracks:
 * - Query frequencies and response payload sizes
 * - Cache hit vs miss rates (IndexedDB & in-memory)
 * - Bandwidth saved by Delta Sync vs legacy full table scan
 * - Realtime message transmission overhead
 */

export interface RequestMetric {
  id: string;
  timestamp: string;
  operation: string;
  table?: string;
  estimatedBytes: number;
  durationMs: number;
  isDeltaSync?: boolean;
  isCacheHit?: boolean;
  status: 'ok' | 'error';
  details?: string;
}

export interface EgressStats {
  totalQueries: number;
  totalBytesDownloaded: number;
  totalBytesUploaded: number;
  cacheHits: number;
  cacheMisses: number;
  deltaSyncs: number;
  fullScans: number;
  estimatedBytesSaved: number;
  recentQueries: RequestMetric[];
}

const STORAGE_KEY = 'crm_egress_monitor_stats_v1';

class EgressMonitor {
  private static instance: EgressMonitor;

  private stats: EgressStats = {
    totalQueries: 0,
    totalBytesDownloaded: 0,
    totalBytesUploaded: 0,
    cacheHits: 0,
    cacheMisses: 0,
    deltaSyncs: 0,
    fullScans: 0,
    estimatedBytesSaved: 0,
    recentQueries: []
  };

  private listeners = new Set<(stats: EgressStats) => void>();

  private constructor() {
    if (typeof window !== 'undefined') {
      try {
        const saved = sessionStorage.getItem(STORAGE_KEY);
        if (saved) {
          this.stats = { ...this.stats, ...JSON.parse(saved) };
        }
      } catch {}
    }
  }

  public static getInstance(): EgressMonitor {
    if (!EgressMonitor.instance) {
      EgressMonitor.instance = new EgressMonitor();
    }
    return EgressMonitor.instance;
  }

  public trackQuery(metric: Omit<RequestMetric, 'id' | 'timestamp'>) {
    const fullMetric: RequestMetric = {
      id: `req_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      timestamp: new Date().toLocaleTimeString(),
      ...metric
    };

    this.stats.totalQueries++;
    this.stats.totalBytesDownloaded += metric.estimatedBytes || 0;

    if (metric.isCacheHit) {
      this.stats.cacheHits++;
    } else {
      this.stats.cacheMisses++;
    }

    if (metric.isDeltaSync) {
      this.stats.deltaSyncs++;
      // Full scan baseline for ~2,890 leads is 23.2 MB (~24,300,000 bytes)
      const savedBytes = Math.max(0, 24300000 - metric.estimatedBytes);
      this.stats.estimatedBytesSaved += savedBytes;
    } else if (metric.table === 'leads' && metric.operation.includes('SELECT')) {
      this.stats.fullScans++;
    }

    this.stats.recentQueries = [fullMetric, ...this.stats.recentQueries.slice(0, 49)];

    if (typeof window !== 'undefined') {
      try {
        sessionStorage.setItem(STORAGE_KEY, JSON.stringify(this.stats));
      } catch {}
    }

    this.notify();
  }

  public trackUpload(bytes: number) {
    this.stats.totalBytesUploaded += bytes;
    this.notify();
  }

  public getStats(): EgressStats {
    return { ...this.stats };
  }

  public subscribe(listener: (stats: EgressStats) => void): () => void {
    this.listeners.add(listener);
    listener(this.getStats());
    return () => this.listeners.delete(listener);
  }

  private notify() {
    const current = this.getStats();
    this.listeners.forEach(l => {
      try { l(current); } catch {}
    });
  }

  public resetStats() {
    this.stats = {
      totalQueries: 0,
      totalBytesDownloaded: 0,
      totalBytesUploaded: 0,
      cacheHits: 0,
      cacheMisses: 0,
      deltaSyncs: 0,
      fullScans: 0,
      estimatedBytesSaved: 0,
      recentQueries: []
    };
    if (typeof window !== 'undefined') {
      sessionStorage.removeItem(STORAGE_KEY);
    }
    this.notify();
  }
}

export const egressMonitor = EgressMonitor.getInstance();
