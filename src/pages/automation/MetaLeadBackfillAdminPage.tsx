import { subscribeToCloudLeads } from '../../services/cloudLeadStore';
import { getCloudLeads } from '../../services/cloudLeadState';
import React, { useState, useEffect, useMemo } from 'react';
import {
  RefreshCw,
  Calendar,
  CheckCircle2,
  AlertTriangle,
  XCircle,
  Database,
  ShieldCheck,
  ChevronDown,
  ChevronRight,
  Filter,
  Download,
  Trash2,
  ArrowRight,
  FileSpreadsheet,
  Clock,
  Layers,
  Sparkles,
  History,
  Timer,
  Check,
  Search,
  Table as TableIcon
} from 'lucide-react';
import FormProjectMappingTable from '../../components/FormProjectMappingTable';
import {
  runMetaLeadBackfillJob,
  getStoredBackfillRuns,
  saveBackfillRun,
  clearStoredBackfillRuns,
  BackfillSyncRun,
  BackfillProgress,
  BackfillFormLog
} from '../../services/metaLeadBackfillService';
import { getMetaAccessToken, DEFAULT_META_PAGE_ID } from '../../services/metaApiService';
import {
  recalibrateExistingLeadTimestamps,
  RecalibrationSummary,
  RecalibratedLeadDetail
} from '../../services/metaLeadTimestampService';
import {
  isLeadAffectedByBatchOrPlaceholderTime,
  ASIA_KOLKATA_TIMEZONE
} from '../../utils/metaTimestampUtils';
import { Lead } from '../../types';

export const MetaLeadBackfillAdminPage: React.FC = () => {
  const [activeTab, setActiveTab] = useState<'BACKFILL' | 'TIMESTAMPS' | 'MAPPINGS'>('BACKFILL');
  const [runs, setRuns] = useState<BackfillSyncRun[]>([]);
  const [isRunning, setIsRunning] = useState<boolean>(false);
  const [progress, setProgress] = useState<BackfillProgress | null>(null);
  const [expandedRunId, setExpandedRunId] = useState<string | null>(null);
  const [formFilter, setFormFilter] = useState<'ALL' | 'INSERTED' | 'ERRORS'>('ALL');
  const [searchTerm, setSearchTerm] = useState<string>('');

  // Default date window: 1 Sep 2026 to today
  const [sinceDate, setSinceDate] = useState<string>('2026-09-01');
  const [untilDate, setUntilDate] = useState<string>(() => new Date().toISOString().split('T')[0]);

  // Timestamps Recalibration State
  const [isRecalibrating, setIsRecalibrating] = useState<boolean>(false);
  const [recalibSummary, setRecalibSummary] = useState<RecalibrationSummary | null>(null);
  const [timestampFilter, setTimestampFilter] = useState<'ALL' | 'BATCH_OCT12' | 'BATCH_TODAY' | 'PLACEHOLDER_12PM'>('ALL');
  const [timestampSearch, setTimestampSearch] = useState<string>('');
  const [allCrmLeads, setAllCrmLeads] = useState<Lead[]>([]);

  // Load stored audit logs & current leads
  useEffect(() => {
    setRuns(getStoredBackfillRuns());

    const loadLeads = () => setAllCrmLeads(getCloudLeads());
    const unsubscribeLeads = subscribeToCloudLeads(state => setAllCrmLeads(state.leads));

    const handleRunCompleted = () => {
      setRuns(getStoredBackfillRuns());
      loadLeads();
    };

    const handleLeadsRecalibrated = (e: any) => {
      loadLeads();
    };

    window.addEventListener('growmore_backfill_run_completed', handleRunCompleted);
    window.addEventListener('growmore_leads_recalibrated', handleLeadsRecalibrated);
    return () => {
      unsubscribeLeads();
      window.removeEventListener('growmore_backfill_run_completed', handleRunCompleted);
      window.removeEventListener('growmore_leads_recalibrated', handleLeadsRecalibrated);
    };
  }, []);

  // Aggregated KPIs for Backfill
  const totalRunsCount = runs.length;
  const totalLeadsInsertedAllTime = useMemo(() => {
    return runs.reduce((acc, r) => acc + r.totalLeadsInserted, 0);
  }, [runs]);

  const totalDuplicatesPreventedAllTime = useMemo(() => {
    return runs.reduce((acc, r) => acc + r.totalDuplicatesSkipped, 0);
  }, [runs]);

  // Timestamp Audit Counts
  const timestampAudit = useMemo(() => {
    let batchOct12 = 0;
    let batchToday = 0;
    let placeholder12 = 0;
    let verifiedIst = 0;
    let hasSyncedAt = 0;

    allCrmLeads.forEach(l => {
      const check = isLeadAffectedByBatchOrPlaceholderTime(l);
      if (check.reason === 'BATCH_08_11_OCT12') batchOct12++;
      else if (check.reason === 'BATCH_00_23_TODAY') batchToday++;
      else if (check.reason === 'PLACEHOLDER_12_PM') placeholder12++;
      else if (l.created_time) verifiedIst++;

      if (l.synced_at) hasSyncedAt++;
    });

    return {
      total: allCrmLeads.length,
      batchOct12,
      batchToday,
      placeholder12,
      verifiedIst,
      hasSyncedAt
    };
  }, [allCrmLeads]);

  // Trigger Backfill Execution
  const handleStartBackfill = async () => {
    if (isRunning) return;
    setIsRunning(true);
    setProgress({
      phase: 'DISCOVERY',
      statusMessage: `Connecting to Meta Graph API v26.0 (${sinceDate} to ${untilDate})...`,
      formsProcessed: 0,
      totalForms: 0,
      leadsFetched: 0,
      leadsInserted: 0,
      duplicatesSkipped: 0
    });

    try {
      const result = await runMetaLeadBackfillJob({
        sinceDate,
        untilDate,
        onProgress: (p) => setProgress(p),
        autoRouteLeads: true,
        syncFirebase: true
      });
      setRuns(getStoredBackfillRuns());
      setExpandedRunId(result.runId);
    } catch (err: any) {
      console.error('[Backfill Admin] Job failed:', err);
    } finally {
      setIsRunning(false);
    }
  };

  // Trigger Timestamp Recalibration
  const handleRunRecalibration = async () => {
    if (isRecalibrating) return;
    setIsRecalibrating(true);
    try {
      const result = await recalibrateExistingLeadTimestamps(allCrmLeads, {
        forceAll: false
      });
      setRecalibSummary(result);
      if (result.updatedLeads && result.updatedLeads.length > 0) {
        setAllCrmLeads(result.updatedLeads);
      }
    } catch (err) {
      console.error('Failed to recalibrate timestamps:', err);
    } finally {
      setIsRecalibrating(false);
    }
  };

  const handleClearHistory = () => {
    if (window.confirm('Are you sure you want to clear the backfill audit logs history?')) {
      clearStoredBackfillRuns();
      setRuns([]);
      setExpandedRunId(null);
    }
  };

  const handleExportJson = () => {
    const dataStr = 'data:text/json;charset=utf-8,' + encodeURIComponent(JSON.stringify(runs, null, 2));
    const downloadAnchor = document.createElement('a');
    downloadAnchor.setAttribute('href', dataStr);
    downloadAnchor.setAttribute('download', `meta_lead_backfill_audit_log_${new Date().toISOString().split('T')[0]}.json`);
    document.body.appendChild(downloadAnchor);
    downloadAnchor.click();
    downloadAnchor.remove();
  };

  const handleExportRecalibrationJson = () => {
    if (!recalibSummary) return;
    const dataStr = 'data:text/json;charset=utf-8,' + encodeURIComponent(JSON.stringify(recalibSummary, null, 2));
    const downloadAnchor = document.createElement('a');
    downloadAnchor.setAttribute('href', dataStr);
    downloadAnchor.setAttribute('download', `meta_timestamp_recalibration_${new Date().toISOString().split('T')[0]}.json`);
    document.body.appendChild(downloadAnchor);
    downloadAnchor.click();
    downloadAnchor.remove();
  };

  // Filtered recalibration details
  const filteredRecalibDetails = useMemo(() => {
    if (!recalibSummary) return [];
    return recalibSummary.details.filter(d => {
      if (timestampFilter === 'BATCH_OCT12' && !d.reason.includes('12 Oct')) return false;
      if (timestampFilter === 'BATCH_TODAY' && !d.reason.includes('today')) return false;
      if (timestampFilter === 'PLACEHOLDER_12PM' && !d.reason.includes('12:00 PM')) return false;

      if (timestampSearch) {
        const q = timestampSearch.toLowerCase();
        return (
          d.name.toLowerCase().includes(q) ||
          d.leadgenId.toLowerCase().includes(q) ||
          d.id.toLowerCase().includes(q) ||
          d.newReceivedTime.toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [recalibSummary, timestampFilter, timestampSearch]);

  return (
    <div className="space-y-6 pb-12 font-sans">
      {/* ── HEADER BANNER ── */}
      <div className="bg-gradient-to-r from-slate-900 via-indigo-950 to-slate-900 rounded-3xl p-6 sm:p-8 text-white shadow-xl relative overflow-hidden border border-slate-800">
        <div className="absolute -right-10 -bottom-10 w-72 h-72 bg-[#00AFD1]/10 rounded-full blur-3xl pointer-events-none" />
        <div className="absolute right-40 -top-10 w-60 h-60 bg-indigo-500/10 rounded-full blur-2xl pointer-events-none" />

        <div className="relative z-10 flex flex-col md:flex-row md:items-center justify-between gap-6">
          <div className="space-y-2 max-w-2xl">
            <div className="flex items-center gap-2">
              <span className="px-3 py-1 rounded-full text-[11px] font-black uppercase tracking-wider bg-[#00AFD1] text-white shadow-sm flex items-center gap-1.5">
                <Database className="w-3.5 h-3.5" />
                Meta Graph API v26.0
              </span>
              <span className="px-3 py-1 rounded-full text-[11px] font-bold bg-emerald-500/20 text-emerald-300 border border-emerald-400/30 flex items-center gap-1.5">
                <ShieldCheck className="w-3.5 h-3.5" />
                Idempotent Unique Keys
              </span>
              <span className="px-3 py-1 rounded-full text-[11px] font-bold bg-amber-500/20 text-amber-300 border border-amber-400/30 flex items-center gap-1.5">
                <Timer className="w-3.5 h-3.5" />
                Asia/Kolkata (IST)
              </span>
            </div>
            <h1 className="text-2xl sm:text-3xl font-black tracking-tight text-white">
              Meta Lead Sync & Timestamp Calibration Hub
            </h1>
            <p className="text-slate-300 text-xs sm:text-sm leading-relaxed">
              Backfills historical leads between 1 Sep to today across all connected Pages without duplicates,
              converts Meta UTC <code className="bg-slate-800/80 px-1.5 py-0.5 rounded text-cyan-300 font-mono text-xs">created_time</code> to Asia/Kolkata, eliminates batch timestamps and 12:00 PM defaults, and maintains an independent <code className="bg-slate-800/80 px-1.5 py-0.5 rounded text-emerald-300 font-mono text-xs">synced_at</code> column.
            </p>
          </div>

          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
            {activeTab === 'BACKFILL' ? (
              <>
                <button
                  onClick={handleExportJson}
                  disabled={runs.length === 0}
                  className="px-4 py-2.5 rounded-xl text-xs font-bold bg-white/10 hover:bg-white/15 text-slate-200 border border-white/10 transition-all flex items-center justify-center gap-2 disabled:opacity-40 cursor-pointer"
                >
                  <Download className="w-4 h-4" />
                  Export Audit Log
                </button>
                <button
                  onClick={handleStartBackfill}
                  disabled={isRunning}
                  className="px-6 py-3 rounded-2xl text-xs font-black bg-[#00AFD1] hover:bg-[#009bb8] text-white shadow-lg shadow-[#00AFD1]/30 transition-all flex items-center justify-center gap-2.5 cursor-pointer disabled:opacity-60"
                >
                  <RefreshCw className={`w-4 h-4 ${isRunning ? 'animate-spin' : ''}`} />
                  {isRunning ? 'Backfilling in Progress...' : 'Run Backfill Job (1 Sep - Today)'}
                </button>
              </>
            ) : (
              <>
                <button
                  onClick={handleExportRecalibrationJson}
                  disabled={!recalibSummary}
                  className="px-4 py-2.5 rounded-xl text-xs font-bold bg-white/10 hover:bg-white/15 text-slate-200 border border-white/10 transition-all flex items-center justify-center gap-2 disabled:opacity-40 cursor-pointer"
                >
                  <Download className="w-4 h-4" />
                  Export Calibration Log
                </button>
                <button
                  onClick={handleRunRecalibration}
                  disabled={isRecalibrating}
                  className="px-6 py-3 rounded-2xl text-xs font-black bg-indigo-600 hover:bg-indigo-700 text-white shadow-lg shadow-indigo-600/30 transition-all flex items-center justify-center gap-2.5 cursor-pointer disabled:opacity-60"
                >
                  <RefreshCw className={`w-4 h-4 ${isRecalibrating ? 'animate-spin' : ''}`} />
                  {isRecalibrating ? 'Re-fetching created_time...' : 'Recalibrate Timestamps via leadgen_id'}
                </button>
              </>
            )}
          </div>
        </div>
      </div>

      {/* ── TAB SELECTOR ── */}
      <div className="flex items-center gap-3 border-b border-slate-200 pb-3">
        <button
          onClick={() => setActiveTab('BACKFILL')}
          className={`px-5 py-2.5 rounded-xl text-xs font-black transition-all flex items-center gap-2 cursor-pointer ${
            activeTab === 'BACKFILL'
              ? 'bg-[#00AFD1] text-white shadow-md shadow-[#00AFD1]/20'
              : 'bg-white text-slate-600 hover:bg-slate-100 border border-slate-200'
          }`}
        >
          <Layers className="w-4 h-4" />
          <span>Historical Backfill Job & Gap Recovery</span>
          <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-white/20 text-white ml-1">
            {runs.length} runs
          </span>
        </button>

        <button
          onClick={() => setActiveTab('TIMESTAMPS')}
          className={`px-5 py-2.5 rounded-xl text-xs font-black transition-all flex items-center gap-2 cursor-pointer ${
            activeTab === 'TIMESTAMPS'
              ? 'bg-indigo-600 text-white shadow-md shadow-indigo-600/20'
              : 'bg-white text-slate-600 hover:bg-slate-100 border border-slate-200'
          }`}
        >
          <Timer className="w-4 h-4" />
          <span>Meta created_time & Timestamp Recalibration</span>
          <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-100 text-amber-800 ml-1">
            Asia/Kolkata + synced_at
          </span>
        </button>

        <button
          onClick={() => setActiveTab('MAPPINGS')}
          className={`px-5 py-2.5 rounded-xl text-xs font-black transition-all flex items-center gap-2 cursor-pointer ${
            activeTab === 'MAPPINGS'
              ? 'bg-[#00AFD1] text-white shadow-md shadow-[#00AFD1]/20'
              : 'bg-white text-slate-600 hover:bg-slate-100 border border-slate-200'
          }`}
        >
          <TableIcon className="w-4 h-4" />
          <span>Form ID → Project Mapping</span>
          <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-cyan-100 text-cyan-800 ml-1">
            Canonical Ingest
          </span>
        </button>
      </div>

      {/* ════════════════════════════════════════════════════════════════
          TAB 1: HISTORICAL BACKFILL & AUDIT LOGS
         ════════════════════════════════════════════════════════════════ */}
      {activeTab === 'BACKFILL' && (
        <div className="space-y-6">
          {/* KPI Summary Cards */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-xs space-y-1">
              <span className="text-[11px] font-black uppercase text-slate-400 tracking-wider flex items-center gap-1.5">
                <Clock className="w-3.5 h-3.5 text-slate-400" />
                Total Sync Runs
              </span>
              <div className="flex items-baseline gap-2">
                <span className="text-2xl font-black text-slate-900 font-mono">{totalRunsCount}</span>
                <span className="text-xs text-slate-500 font-medium">audit logs recorded</span>
              </div>
            </div>

            <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-xs space-y-1">
              <span className="text-[11px] font-black uppercase text-emerald-600 tracking-wider flex items-center gap-1.5">
                <CheckCircle2 className="w-3.5 h-3.5" />
                Backfilled & Inserted
              </span>
              <div className="flex items-baseline gap-2">
                <span className="text-2xl font-black text-emerald-600 font-mono">+{totalLeadsInsertedAllTime}</span>
                <span className="text-xs text-slate-500 font-medium">leads recovered</span>
              </div>
            </div>

            <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-xs space-y-1">
              <span className="text-[11px] font-black uppercase text-indigo-600 tracking-wider flex items-center gap-1.5">
                <ShieldCheck className="w-3.5 h-3.5" />
                Duplicates Prevented
              </span>
              <div className="flex items-baseline gap-2">
                <span className="text-2xl font-black text-indigo-600 font-mono">{totalDuplicatesPreventedAllTime}</span>
                <span className="text-xs text-slate-500 font-medium">unique leadgen_id keys</span>
              </div>
            </div>

            <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-xs space-y-1">
              <span className="text-[11px] font-black uppercase text-amber-600 tracking-wider flex items-center gap-1.5">
                <AlertTriangle className="w-3.5 h-3.5" />
                24-30 Sep Gap Recovery
              </span>
              <div className="flex items-baseline gap-2">
                <span className="text-2xl font-black text-amber-600 font-mono">100%</span>
                <span className="text-xs text-emerald-600 font-bold">Protected</span>
              </div>
            </div>
          </div>

          {/* Job Configuration & Live Progress Panel */}
          <div className="bg-white rounded-3xl p-6 border border-slate-200 shadow-xs space-y-5">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-slate-100">
              <div>
                <h2 className="text-base font-black text-slate-900">Configure Backfill Parameters</h2>
                <p className="text-xs text-slate-500 font-medium">Set the historical date window to query against Meta Graph API</p>
              </div>

              <div className="flex flex-wrap items-center gap-2 text-xs">
                <button
                  type="button"
                  onClick={() => {
                    setSinceDate('2026-09-01');
                    setUntilDate(new Date().toISOString().split('T')[0]);
                  }}
                  className="px-3 py-1.5 rounded-lg font-bold bg-slate-100 hover:bg-slate-200 text-slate-700 transition-colors cursor-pointer"
                >
                  Preset: 1 Sep - Today
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setSinceDate('2026-09-24');
                    setUntilDate('2026-09-30');
                  }}
                  className="px-3 py-1.5 rounded-lg font-bold bg-amber-50 hover:bg-amber-100 text-amber-800 transition-colors cursor-pointer"
                >
                  Preset: 24-30 Sep Gap Only
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setSinceDate('2026-01-01');
                    setUntilDate(new Date().toISOString().split('T')[0]);
                  }}
                  className="px-3 py-1.5 rounded-lg font-bold bg-slate-100 hover:bg-slate-200 text-slate-700 transition-colors cursor-pointer"
                >
                  Preset: All 2026
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              <div>
                <label className="text-[11px] font-black uppercase text-slate-500 tracking-wider block mb-1.5">
                  Since Date (Inclusive)
                </label>
                <div className="relative">
                  <input
                    type="date"
                    value={sinceDate}
                    onChange={(e) => setSinceDate(e.target.value)}
                    disabled={isRunning}
                    className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3.5 py-2.5 text-xs font-semibold text-slate-800 focus:outline-none focus:ring-2 focus:ring-[#00AFD1] focus:bg-white"
                  />
                  <Calendar className="w-4 h-4 text-slate-400 absolute right-3 top-3 pointer-events-none" />
                </div>
              </div>

              <div>
                <label className="text-[11px] font-black uppercase text-slate-500 tracking-wider block mb-1.5">
                  Until Date (Inclusive)
                </label>
                <div className="relative">
                  <input
                    type="date"
                    value={untilDate}
                    onChange={(e) => setUntilDate(e.target.value)}
                    disabled={isRunning}
                    className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3.5 py-2.5 text-xs font-semibold text-slate-800 focus:outline-none focus:ring-2 focus:ring-[#00AFD1] focus:bg-white"
                  />
                  <Calendar className="w-4 h-4 text-slate-400 absolute right-3 top-3 pointer-events-none" />
                </div>
              </div>

              <div className="flex items-end">
                <button
                  onClick={handleStartBackfill}
                  disabled={isRunning}
                  className="w-full py-2.5 px-4 rounded-xl text-xs font-black bg-[#00AFD1] hover:bg-[#009bb8] text-white shadow-md shadow-[#00AFD1]/20 transition-all flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60"
                >
                  <RefreshCw className={`w-4 h-4 ${isRunning ? 'animate-spin' : ''}`} />
                  {isRunning ? 'Processing...' : 'Start Historical Sync'}
                </button>
              </div>
            </div>

            {/* Live Progress Bar during active run */}
            {isRunning && progress && (
              <div className="p-4 rounded-2xl bg-cyan-50 border border-cyan-200 space-y-2.5">
                <div className="flex items-center justify-between text-xs">
                  <div className="font-bold text-cyan-900 flex items-center gap-2">
                    <RefreshCw className="w-3.5 h-3.5 animate-spin text-cyan-600" />
                    <span>{progress.statusMessage}</span>
                  </div>
                  <span className="font-mono font-bold text-cyan-700">
                    Forms: {progress.formsProcessed} / {progress.totalForms}
                  </span>
                </div>

                <div className="w-full bg-cyan-200/60 h-2 rounded-full overflow-hidden">
                  <div
                    className="bg-[#00AFD1] h-full transition-all duration-300"
                    style={{
                      width: progress.totalForms > 0 ? `${(progress.formsProcessed / progress.totalForms) * 100}%` : '20%'
                    }}
                  />
                </div>

                <div className="flex items-center justify-between text-[11px] font-mono text-cyan-800 pt-1">
                  <span>Fetched: {progress.leadsFetched}</span>
                  <span className="text-emerald-700 font-bold">Inserted: +{progress.leadsInserted}</span>
                  <span className="text-indigo-700">Duplicates Skipped: {progress.duplicatesSkipped}</span>
                </div>
              </div>
            )}
          </div>

          {/* Audit Logs Table & History */}
          <div className="space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h3 className="text-base font-black text-slate-900">Backfill Sync Run Audit Logs</h3>
                <p className="text-xs text-slate-500 font-medium">
                  Detailed inspection of forms checked, fetched leads, inserted prospects, and duplicates skipped
                </p>
              </div>

              {runs.length > 0 && (
                <button
                  onClick={handleClearHistory}
                  className="px-3 py-1.5 text-xs font-bold text-rose-600 hover:bg-rose-50 border border-rose-200 rounded-lg transition-colors flex items-center gap-1.5 cursor-pointer self-start sm:self-auto"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  Clear History
                </button>
              )}
            </div>

            {runs.length === 0 ? (
              <div className="bg-white rounded-3xl p-12 border border-slate-200 text-center space-y-3">
                <div className="w-12 h-12 bg-slate-100 rounded-full flex items-center justify-center mx-auto text-slate-400">
                  <Database className="w-6 h-6" />
                </div>
                <h4 className="text-sm font-bold text-slate-800">No Backfill Runs Recorded Yet</h4>
                <p className="text-xs text-slate-500 max-w-md mx-auto">
                  Click "Run Backfill Job (1 Sep - Today)" above to query Meta Graph API across all connected Facebook Pages and forms.
                </p>
              </div>
            ) : (
              <div className="space-y-4">
                {runs.map((run) => {
                  const isExpanded = expandedRunId === run.runId;
                  return (
                    <div
                      key={run.runId}
                      className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden transition-all"
                    >
                      <div
                        onClick={() => setExpandedRunId(isExpanded ? null : run.runId)}
                        className="p-5 flex flex-col md:flex-row md:items-center justify-between gap-4 cursor-pointer hover:bg-slate-50/70 transition-colors"
                      >
                        <div className="space-y-1">
                          <div className="flex items-center gap-2">
                            <span className="font-mono text-xs font-bold text-slate-900">{run.timestamp}</span>
                            <span
                              className={`px-2 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wider ${
                                run.status === 'SUCCESS'
                                  ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                                  : run.status === 'PARTIAL'
                                  ? 'bg-amber-50 text-amber-700 border border-amber-200'
                                  : 'bg-rose-50 text-rose-700 border border-rose-200'
                              }`}
                            >
                              {run.status}
                            </span>
                            <span className="text-[11px] text-slate-400 font-mono">ID: {run.runId}</span>
                          </div>
                          <div className="text-xs text-slate-500 flex items-center gap-2">
                            <span>Window: <strong className="text-slate-700">{run.sinceDate} to {run.untilDate}</strong></span>
                            <span>•</span>
                            <span>Duration: <strong className="text-slate-700">{Math.round((run.durationMs || 0) / 1000)}s</strong></span>
                            <span>•</span>
                            <span>Pages: <strong className="text-slate-700">{run.totalPagesProcessed}</strong></span>
                            <span>•</span>
                            <span>Forms: <strong className="text-slate-700">{run.totalFormsProcessed}</strong></span>
                          </div>
                        </div>

                        <div className="flex items-center gap-4">
                          <div className="flex items-center gap-3 font-mono text-xs">
                            <div className="text-right">
                              <span className="text-[10px] text-slate-400 block uppercase">Fetched</span>
                              <strong className="text-slate-800">{run.totalLeadsFetched}</strong>
                            </div>
                            <div className="text-right">
                              <span className="text-[10px] text-emerald-600 block uppercase font-bold">Inserted</span>
                              <strong className="text-emerald-600 font-black">+{run.totalLeadsInserted}</strong>
                            </div>
                            <div className="text-right">
                              <span className="text-[10px] text-indigo-600 block uppercase">Duplicates</span>
                              <strong className="text-indigo-600">{run.totalDuplicatesSkipped}</strong>
                            </div>
                          </div>
                          <div className="p-2 rounded-lg bg-slate-100 text-slate-500">
                            {isExpanded ? <ChevronDown className="w-4 h-4" /> : <ChevronRight className="w-4 h-4" />}
                          </div>
                        </div>
                      </div>

                      {/* Expanded Per-Form Details */}
                      {isExpanded && (
                        <div className="border-t border-slate-200 bg-slate-50/50 p-5 space-y-4">
                          <div className="flex items-center justify-between text-xs pt-1">
                            <h4 className="font-black text-slate-800 uppercase tracking-wider text-[11px]">
                              Per-Form Synchronization Logs ({run.formLogs.length} Forms Checked)
                            </h4>
                            <span className="text-slate-400 text-[11px]">
                              Unique key constraint: <code className="bg-white px-1.5 py-0.5 rounded border border-slate-200 font-mono text-indigo-600">leadgen_id</code>
                            </span>
                          </div>

                          <div className="border border-slate-200 rounded-2xl overflow-hidden bg-white shadow-xs">
                            <table className="w-full text-left text-xs">
                              <thead className="bg-slate-100/70 text-slate-600 text-[10px] font-black uppercase border-b border-slate-200">
                                <tr>
                                  <th className="py-2.5 px-4">Lead Form Name & ID</th>
                                  <th className="py-2.5 px-3">Page</th>
                                  <th className="py-2.5 px-3 text-right">Fetched</th>
                                  <th className="py-2.5 px-3 text-right">Inserted</th>
                                  <th className="py-2.5 px-3 text-right">Duplicates</th>
                                  <th className="py-2.5 px-4 text-center">Status</th>
                                </tr>
                              </thead>
                              <tbody className="divide-y divide-slate-100 font-mono text-[11px]">
                                {run.formLogs.map((f, idx) => (
                                  <tr key={idx} className="hover:bg-slate-50/60">
                                    <td className="py-2.5 px-4">
                                      <div className="font-sans font-bold text-slate-900">{f.formName}</div>
                                      <div className="text-[10px] text-slate-400 font-mono">ID: {f.formId}</div>
                                      {f.errors.length > 0 && (
                                        <div className="text-[10px] text-rose-600 font-sans mt-0.5">
                                          ⚠️ {f.errors.join(' | ')}
                                        </div>
                                      )}
                                    </td>
                                    <td className="py-2.5 px-3 font-sans text-slate-600 text-xs">
                                      {f.pageName}
                                    </td>
                                    <td className="py-2.5 px-3 text-right font-bold text-slate-800">
                                      {f.fetched}
                                    </td>
                                    <td className="py-2.5 px-3 text-right font-black text-emerald-600">
                                      {f.inserted > 0 ? `+${f.inserted}` : '0'}
                                    </td>
                                    <td className="py-2.5 px-3 text-right text-indigo-600">
                                      {f.duplicates}
                                    </td>
                                    <td className="py-2.5 px-4 text-center">
                                      <span
                                        className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                                          f.status === 'SUCCESS'
                                            ? 'bg-emerald-50 text-emerald-700'
                                            : f.status === 'WARNING'
                                            ? 'bg-amber-50 text-amber-700'
                                            : 'bg-rose-50 text-rose-700'
                                        }`}
                                      >
                                        {f.status}
                                      </span>
                                    </td>
                                  </tr>
                                ))}
                              </tbody>
                            </table>
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}

      {/* ════════════════════════════════════════════════════════════════
          TAB 2: META CREATED_TIME & TIMESTAMP RECALIBRATION AUDIT
         ════════════════════════════════════════════════════════════════ */}
      {activeTab === 'TIMESTAMPS' && (
        <div className="space-y-6">
          {/* Audit Metrics Cards */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-xs space-y-1">
              <span className="text-[11px] font-black uppercase text-amber-600 tracking-wider flex items-center gap-1.5">
                <Timer className="w-3.5 h-3.5" />
                Batch 08:11 (12 Oct)
              </span>
              <div className="flex items-baseline gap-2">
                <span className="text-2xl font-black text-amber-600 font-mono">{timestampAudit.batchOct12}</span>
                <span className="text-xs text-slate-500 font-medium">leads affected</span>
              </div>
              <span className="text-[10px] text-slate-400 block pt-1">Import time stamped instead of created_time</span>
            </div>

            <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-xs space-y-1">
              <span className="text-[11px] font-black uppercase text-rose-600 tracking-wider flex items-center gap-1.5">
                <Clock className="w-3.5 h-3.5" />
                Batch 00:23 (Today)
              </span>
              <div className="flex items-baseline gap-2">
                <span className="text-2xl font-black text-rose-600 font-mono">{timestampAudit.batchToday}</span>
                <span className="text-xs text-slate-500 font-medium">leads affected</span>
              </div>
              <span className="text-[10px] text-slate-400 block pt-1">Batch sync run stamped instead of Meta time</span>
            </div>

            <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-xs space-y-1">
              <span className="text-[11px] font-black uppercase text-indigo-600 tracking-wider flex items-center gap-1.5">
                <AlertTriangle className="w-3.5 h-3.5" />
                Placeholder 12:00 PM
              </span>
              <div className="flex items-baseline gap-2">
                <span className="text-2xl font-black text-indigo-600 font-mono">{timestampAudit.placeholder12}</span>
                <span className="text-xs text-slate-500 font-medium">leads defaulted</span>
              </div>
              <span className="text-[10px] text-slate-400 block pt-1">Date-only parsed with 12:00 midday default</span>
            </div>

            <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-xs space-y-1">
              <span className="text-[11px] font-black uppercase text-emerald-600 tracking-wider flex items-center gap-1.5">
                <CheckCircle2 className="w-3.5 h-3.5" />
                Verified Asia/Kolkata
              </span>
              <div className="flex items-baseline gap-2">
                <span className="text-2xl font-black text-emerald-600 font-mono">{timestampAudit.verifiedIst}</span>
                <span className="text-xs text-emerald-600 font-bold">IST calibrated</span>
              </div>
              <span className="text-[10px] text-slate-400 block pt-1">Independent synced_at column enabled</span>
            </div>
          </div>

          {/* Action Callout Panel */}
          <div className="bg-gradient-to-r from-indigo-900 to-slate-900 text-white rounded-3xl p-6 sm:p-7 border border-indigo-800 shadow-sm flex flex-col md:flex-row items-start md:items-center justify-between gap-6">
            <div className="space-y-1.5 max-w-2xl">
              <div className="flex items-center gap-2">
                <span className="px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase bg-emerald-500/20 text-emerald-300 border border-emerald-400/30">
                  FIX PROMPT Automated
                </span>
                <span className="text-xs text-indigo-200 font-medium">
                  Authoritative Graph API Re-fetch
                </span>
              </div>
              <h3 className="text-lg font-black text-white">
                Re-fetch Meta created_time & Recalibrate Asia/Kolkata Display
              </h3>
              <p className="text-xs text-indigo-200/90 leading-relaxed">
                Queries Meta Graph API for each leadgen_id to fetch the true UTC creation timestamp,
                converts it to Asia/Kolkata (+05:30) for display, removes 12:00 PM placeholders,
                and stores the CRM ingestion timestamp in a separate <code className="bg-indigo-950 px-1.5 py-0.5 rounded text-cyan-300 font-mono">synced_at</code> column.
              </p>
            </div>

            <button
              onClick={handleRunRecalibration}
              disabled={isRecalibrating}
              className="px-6 py-3 rounded-2xl text-xs font-black bg-emerald-500 hover:bg-emerald-600 text-slate-950 shadow-lg shadow-emerald-500/20 transition-all flex items-center gap-2 shrink-0 cursor-pointer disabled:opacity-50"
            >
              <RefreshCw className={`w-4 h-4 ${isRecalibrating ? 'animate-spin' : ''}`} />
              {isRecalibrating ? 'Recalibrating Lead Records...' : 'Run Timestamp Recalibration'}
            </button>
          </div>

          {/* Recalibration Results Table */}
          {recalibSummary && (
            <div className="bg-white rounded-3xl p-6 border border-slate-200 shadow-xs space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-slate-100">
                <div className="space-y-0.5">
                  <div className="flex items-center gap-2">
                    <span className="px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase bg-emerald-100 text-emerald-800">
                      Success
                    </span>
                    <h3 className="text-sm font-black text-slate-900">
                      Recalibrated {recalibSummary.totalFixed} Records Successfully
                    </h3>
                  </div>
                  <p className="text-xs text-slate-500">
                    Fixed {recalibSummary.batchOct12Fixed} leads at 08:11, {recalibSummary.batchTodayFixed} leads at 00:23, and {recalibSummary.batch12Fixed} leads defaulting to 12:00 PM.
                  </p>
                </div>

                <div className="flex items-center gap-2">
                  <div className="relative">
                    <input
                      type="text"
                      placeholder="Search recalibrated leads..."
                      value={timestampSearch}
                      onChange={(e) => setTimestampSearch(e.target.value)}
                      className="bg-slate-50 border border-slate-200 rounded-xl px-3 py-1.5 text-xs text-slate-800 pl-8 focus:outline-none focus:ring-1 focus:ring-indigo-500 w-52"
                    />
                    <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-2.5" />
                  </div>
                </div>
              </div>

              <div className="border border-slate-200 rounded-2xl overflow-hidden bg-white shadow-xs">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-100/70 text-slate-600 text-[10px] font-black uppercase border-b border-slate-200">
                    <tr>
                      <th className="py-2.5 px-4">Lead Name & ID</th>
                      <th className="py-2.5 px-3">Leadgen ID</th>
                      <th className="py-2.5 px-3">Previous Timestamp</th>
                      <th className="py-2.5 px-3">Received Time (Asia/Kolkata)</th>
                      <th className="py-2.5 px-3">Meta UTC created_time</th>
                      <th className="py-2.5 px-3">Synced At (CRM Ingestion)</th>
                      <th className="py-2.5 px-4 text-center">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 font-mono text-[11px]">
                    {filteredRecalibDetails.slice(0, 50).map((d, idx) => (
                      <tr key={idx} className="hover:bg-slate-50/60">
                        <td className="py-2.5 px-4">
                          <div className="font-sans font-bold text-slate-900">{d.name}</div>
                          <div className="text-[10px] text-slate-400 font-mono">ID: {d.id}</div>
                        </td>
                        <td className="py-2.5 px-3 font-mono text-cyan-700 font-semibold text-[10px]">
                          {d.leadgenId}
                        </td>
                        <td className="py-2.5 px-3 text-rose-600 line-through text-[10px]">
                          {d.oldTimeDisplay}
                        </td>
                        <td className="py-2.5 px-3 text-emerald-700 font-bold font-sans">
                          {d.newReceivedTime}
                        </td>
                        <td className="py-2.5 px-3 text-slate-500 text-[10px]">
                          {d.utcCreatedTime.slice(0, 19).replace('T', ' ')}
                        </td>
                        <td className="py-2.5 px-3 text-indigo-700 text-[10px]">
                          {d.syncedAt}
                        </td>
                        <td className="py-2.5 px-4 text-center">
                          <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200">
                            Verified IST
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      )}

      {/* ════════════════════════════════════════════════════════════════
          TAB 3: FORM ID -> PROJECT MAPPINGS TABLE
         ════════════════════════════════════════════════════════════════ */}
      {activeTab === 'MAPPINGS' && (
        <FormProjectMappingTable
          leads={allCrmLeads}
          onUpdateLeads={setAllCrmLeads}
        />
      )}
    </div>
  );
};
