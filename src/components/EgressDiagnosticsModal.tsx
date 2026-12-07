import React, { useEffect, useState } from 'react';
import { Activity, Database, Zap, RefreshCw, X, CheckCircle, ShieldCheck, HardDrive, ArrowDown, ArrowUp, Flame } from 'lucide-react';
import { egressMonitor, EgressStats } from '../services/egressMonitor';
import { syncLeads } from '../services/cloudLeadStore';
import { syncAllLeadsToFirebase } from '../firebaseSync';
import { getCloudLeadState } from '../services/cloudLeadState';

interface EgressDiagnosticsModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export default function EgressDiagnosticsModal({ isOpen, onClose }: EgressDiagnosticsModalProps) {
  const [stats, setStats] = useState<EgressStats>(egressMonitor.getStats());
  const [isSyncing, setIsSyncing] = useState(false);
  const [syncMessage, setSyncMessage] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    const unsubscribe = egressMonitor.subscribe(newStats => {
      setStats(newStats);
    });
    return () => unsubscribe();
  }, [isOpen]);

  if (!isOpen) return null;

  const formatBytes = (bytes: number): string => {
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
    return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
  };

  const handleManualDeltaSync = async (forceFull: boolean = false) => {
    setIsSyncing(true);
    setSyncMessage(null);
    try {
      const leads = await syncLeads(forceFull);
      setSyncMessage(`✓ Delta sync completed: ${leads.length} leads loaded, latest state synchronized.`);
    } catch (e: any) {
      setSyncMessage(`✕ Sync error: ${e?.message || 'Unknown error'}`);
    } finally {
      setIsSyncing(false);
    }
  };

  const handleSyncToFirebase = async () => {
    setIsSyncing(true);
    setSyncMessage(null);
    try {
      const currentLeads = getCloudLeadState().leads;
      const count = await syncAllLeadsToFirebase(currentLeads);
      setSyncMessage(`✓ Firebase Firestore sync complete: ${count} leads uploaded to project growmore-6e6b7.`);
    } catch (e: any) {
      setSyncMessage(`✕ Firebase sync error: ${e?.message || 'Unknown error'}`);
    } finally {
      setIsSyncing(false);
    }
  };

  const totalTransferred = stats.totalBytesDownloaded + stats.totalBytesUploaded;
  const savingsPercent = stats.estimatedBytesSaved > 0
    ? Math.round((stats.estimatedBytesSaved / (stats.estimatedBytesSaved + totalTransferred)) * 100)
    : 0;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-fade-in">
      <div className="relative w-full max-w-3xl bg-white dark:bg-slate-900 rounded-2xl shadow-2xl border border-slate-200 dark:border-slate-800 overflow-hidden flex flex-col max-h-[90vh]">
        
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/50">
          <div className="flex items-center gap-3">
            <div className="p-2 rounded-xl bg-teal-50 dark:bg-teal-950/60 text-teal-600 dark:text-teal-400 border border-teal-200 dark:border-teal-800/60">
              <Activity className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base font-bold text-slate-800 dark:text-slate-100 flex items-center gap-2">
                Cloud Database & Diagnostics
                <span className="px-2 py-0.5 text-[10px] font-mono font-bold bg-amber-100 dark:bg-amber-900/60 text-amber-800 dark:text-amber-300 rounded-full flex items-center gap-1">
                  <Flame className="w-3 h-3 text-amber-500" /> Firebase Connected
                </span>
                <span className="px-2 py-0.5 text-[10px] font-mono font-bold bg-teal-100 dark:bg-teal-900/60 text-teal-800 dark:text-teal-300 rounded-full">
                  ₹0 Free Tier Guard
                </span>
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Connected to Firebase Firestore (<span className="font-mono text-amber-600 dark:text-amber-400">growmore-6e6b7</span>) and Supabase with Delta Sync.
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-200/50 dark:hover:bg-slate-800 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Content Body */}
        <div className="p-6 space-y-6 overflow-y-auto">
          
          {/* Key Metrics Cards */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700/60">
              <div className="flex items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400 font-medium">
                <ArrowDown className="w-3.5 h-3.5 text-blue-500" />
                Downloaded
              </div>
              <div className="text-lg font-bold font-mono text-slate-800 dark:text-slate-100 mt-1">
                {formatBytes(stats.totalBytesDownloaded)}
              </div>
              <div className="text-[10px] text-slate-400 mt-0.5">
                {stats.totalQueries} Supabase queries
              </div>
            </div>

            <div className="p-3 rounded-xl bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800/50">
              <div className="flex items-center gap-1.5 text-xs text-emerald-700 dark:text-emerald-300 font-medium">
                <ShieldCheck className="w-3.5 h-3.5 text-emerald-500" />
                Bandwidth Saved
              </div>
              <div className="text-lg font-bold font-mono text-emerald-600 dark:text-emerald-400 mt-1">
                {formatBytes(stats.estimatedBytesSaved)}
              </div>
              <div className="text-[10px] text-emerald-600/80 dark:text-emerald-400/80 mt-0.5">
                {savingsPercent}% egress reduced
              </div>
            </div>

            <div className="p-3 rounded-xl bg-purple-50 dark:bg-purple-950/30 border border-purple-200 dark:border-purple-800/50">
              <div className="flex items-center gap-1.5 text-xs text-purple-700 dark:text-purple-300 font-medium">
                <Zap className="w-3.5 h-3.5 text-purple-500" />
                Delta Syncs
              </div>
              <div className="text-lg font-bold font-mono text-purple-600 dark:text-purple-400 mt-1">
                {stats.deltaSyncs}
              </div>
              <div className="text-[10px] text-purple-600/80 dark:text-purple-400/80 mt-0.5">
                {stats.fullScans} full table scans
              </div>
            </div>

            <div className="p-3 rounded-xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800/50">
              <div className="flex items-center gap-1.5 text-xs text-amber-700 dark:text-amber-300 font-medium">
                <HardDrive className="w-3.5 h-3.5 text-amber-500" />
                Cache Hits
              </div>
              <div className="text-lg font-bold font-mono text-amber-600 dark:text-amber-400 mt-1">
                {stats.cacheHits}
              </div>
              <div className="text-[10px] text-amber-600/80 dark:text-amber-400/80 mt-0.5">
                {stats.cacheHits + stats.cacheMisses > 0
                  ? `${Math.round((stats.cacheHits / (stats.cacheHits + stats.cacheMisses)) * 100)}% hit rate`
                  : '0% hit rate'}
              </div>
            </div>
          </div>

          {/* Quick Actions */}
          <div className="flex flex-wrap items-center justify-between gap-3 p-4 rounded-xl bg-slate-50 dark:bg-slate-800/40 border border-slate-200 dark:border-slate-800">
            <div>
              <div className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                Lead Store Synchronization
              </div>
              <div className="text-[11px] text-slate-500 dark:text-slate-400">
                Delta Sync fetches only leads updated since the last synchronization stamp.
              </div>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleSyncToFirebase}
                disabled={isSyncing}
                className="px-3 py-1.5 text-xs font-semibold rounded-lg bg-amber-600 hover:bg-amber-700 text-white transition-colors flex items-center gap-1.5 disabled:opacity-50 shadow-xs"
                title="Sync all CRM leads to Firebase Firestore (growmore-6e6b7)"
              >
                <Flame className={`w-3.5 h-3.5 ${isSyncing ? 'animate-pulse' : ''}`} />
                Sync All to Firebase
              </button>
              <button
                type="button"
                onClick={() => handleManualDeltaSync(false)}
                disabled={isSyncing}
                className="px-3 py-1.5 text-xs font-semibold rounded-lg bg-teal-600 hover:bg-teal-700 text-white transition-colors flex items-center gap-1.5 disabled:opacity-50"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${isSyncing ? 'animate-spin' : ''}`} />
                Run Delta Sync
              </button>
              <button
                type="button"
                onClick={() => egressMonitor.resetStats()}
                className="px-3 py-1.5 text-xs font-semibold rounded-lg bg-slate-200 dark:bg-slate-700 hover:bg-slate-300 dark:hover:bg-slate-600 text-slate-700 dark:text-slate-200 transition-colors"
              >
                Reset Counters
              </button>
            </div>
          </div>

          {syncMessage && (
            <div className="px-4 py-2.5 rounded-lg text-xs font-medium bg-teal-50 dark:bg-teal-950/40 border border-teal-200 dark:border-teal-800/50 text-teal-800 dark:text-teal-200">
              {syncMessage}
            </div>
          )}

          {/* Query Log */}
          <div>
            <div className="text-xs font-bold text-slate-700 dark:text-slate-300 mb-2 flex items-center justify-between">
              <span>Recent Supabase Operations ({stats.recentQueries.length})</span>
              <span className="text-[10px] font-normal text-slate-400">Telemetry retained for current session</span>
            </div>
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 overflow-hidden max-h-60 overflow-y-auto font-mono text-xs">
              <table className="w-full text-left">
                <thead className="bg-slate-100 dark:bg-slate-800/70 text-slate-600 dark:text-slate-300 sticky top-0 text-[11px]">
                  <tr>
                    <th className="px-3 py-2">Time</th>
                    <th className="px-3 py-2">Operation</th>
                    <th className="px-3 py-2">Table</th>
                    <th className="px-3 py-2">Size</th>
                    <th className="px-3 py-2">Duration</th>
                    <th className="px-3 py-2">Type</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 dark:divide-slate-800 text-[11px]">
                  {stats.recentQueries.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="px-3 py-4 text-center text-slate-400">
                        No queries recorded yet in this session.
                      </td>
                    </tr>
                  ) : (
                    stats.recentQueries.map((q) => (
                      <tr key={q.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                        <td className="px-3 py-1.5 text-slate-400">{q.timestamp}</td>
                        <td className="px-3 py-1.5 font-semibold text-slate-700 dark:text-slate-200">{q.operation}</td>
                        <td className="px-3 py-1.5 text-slate-500">{q.table || '-'}</td>
                        <td className="px-3 py-1.5 text-blue-600 dark:text-blue-400 font-bold">{formatBytes(q.estimatedBytes)}</td>
                        <td className="px-3 py-1.5 text-slate-500">{q.durationMs}ms</td>
                        <td className="px-3 py-1.5">
                          {q.isDeltaSync ? (
                            <span className="px-1.5 py-0.5 rounded text-[10px] bg-purple-100 dark:bg-purple-900/60 text-purple-700 dark:text-purple-300 font-bold">
                              DELTA
                            </span>
                          ) : q.isCacheHit ? (
                            <span className="px-1.5 py-0.5 rounded text-[10px] bg-amber-100 dark:bg-amber-900/60 text-amber-700 dark:text-amber-300 font-bold">
                              CACHE
                            </span>
                          ) : (
                            <span className="px-1.5 py-0.5 rounded text-[10px] bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400">
                              QUERY
                            </span>
                          )}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>

        {/* Footer */}
        <div className="px-6 py-3 border-t border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/50 flex items-center justify-between text-xs text-slate-500">
          <div className="flex items-center gap-1.5">
            <CheckCircle className="w-3.5 h-3.5 text-emerald-500" />
            <span>Delta Sync active: Bounded payload sizes &lt; 2 KB</span>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-1.5 font-medium rounded-lg bg-slate-200 dark:bg-slate-800 hover:bg-slate-300 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-200 transition-colors"
          >
            Close
          </button>
        </div>

      </div>
    </div>
  );
}
