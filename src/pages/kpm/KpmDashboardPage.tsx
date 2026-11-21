import React, { useState, useEffect, useMemo, useCallback } from 'react';
import {
  kpmTracker,
  KpmIssue,
  KpmSeverity,
  KpmStatus,
  KpmErrorType,
  humanizeErrorInfo
} from '../../services/kpmErrorTracker';
import {
  subscribeToFirebaseBugs,
  updateBugStatusInFirebase,
  deleteBugFromFirebase
} from '../../services/bugSync';
import { BugStatus } from '../../types/bugs';
import { isDemoModeAllowed } from '../../utils/envUtils';
import { formatDate as sharedFormatDate } from '../../utils/formatUtils';
import {
  Terminal,
  AlertOctagon,
  AlertTriangle,
  Clock,
  CheckCircle2,
  RefreshCw,
  Search,
  Filter,
  Plus,
  ExternalLink,
  ShieldAlert,
  Layers,
  ArrowUpRight,
  TrendingUp,
  Cpu,
  Monitor,
  Calendar,
  X,
  User,
  Send,
  Trash2,
  Activity,
  ChevronRight,
  Bug,
  Zap,
  Radio,
  Sparkles,
  Camera,
  Maximize2
} from 'lucide-react';

interface KpmDashboardPageProps {
  currentUser?: {
    id: string;
    name: string;
    role: string;
    branch?: string;
  };
  onNavigateToView?: (view: string) => void;
}

export const KpmDashboardPage: React.FC<KpmDashboardPageProps> = ({
  currentUser,
  onNavigateToView
}) => {
  const [issues, setIssues] = useState<KpmIssue[]>([]);
  const [selectedIssue, setSelectedIssue] = useState<KpmIssue | null>(null);
  const [isReportModalOpen, setIsReportModalOpen] = useState(false);
  const [activeTab, setActiveTab] = useState<'issues' | 'analytics'>('issues');

  // Filters State
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [severityFilter, setSeverityFilter] = useState<string>('all');
  const [moduleFilter, setModuleFilter] = useState<string>('all');
  const [typeFilter, setTypeFilter] = useState<string>('all');
  const [dateFilter, setDateFilter] = useState<string>('all');

  // Detail Modal Note Input
  const [newNote, setNewNote] = useState('');

  // Manual Report Form State
  const [reportForm, setReportForm] = useState({
    title: '',
    module: 'Leads',
    route: '?view=leads',
    description: '',
    stepsToReproduce: '',
    expectedResult: '',
    actualResult: '',
    severity: 'medium' as KpmSeverity,
    errorType: 'ui' as KpmErrorType,
    screenshotUrl: '',
    developerNotes: ''
  });

  const [activeScreenshot, setActiveScreenshot] = useState<string | null>(null);
  const [feedbackToast, setFeedbackToast] = useState<string | null>(null);

  // Refresh issues from central tracker - STRICTLY SUBMITTED BUGS ONLY (no auto errors)
  const reloadIssues = useCallback(() => {
    const submittedOnly = kpmTracker.getSubmittedBugs();
    setIssues(submittedOnly);
    setSelectedIssue(prev => prev ? (submittedOnly.find(i => i.id === prev.id) || null) : null);
  }, []);

  const handleClearAll = async () => {
    if (!window.confirm('⚠️ Are you sure you want to permanently clear ALL submitted bug reports? This will reset the board to a clean slate with 0 bugs.')) {
      return;
    }

    // 1. Wipe KPM Tracker issues and mark cleared in localStorage
    kpmTracker.clearAllIssues();

    // 2. Wipe Backend server bug storage
    try {
      await fetch('/api/bugs/all', { method: 'DELETE' });
    } catch {}

    // 3. Wipe local telemetry bugs
    try {
      localStorage.removeItem('growmore_telemetry_bugs_v1');
    } catch {}

    setSelectedIssue(null);
    setIssues([]);
    setFeedbackToast('All submitted bug reports cleared successfully!');
    setTimeout(() => setFeedbackToast(null), 3500);
  };

  const handleResetSamples = () => {
    kpmTracker.resetToSampleIssues();
    reloadIssues();
    setFeedbackToast('Sample test issues restored.');
    setTimeout(() => setFeedbackToast(null), 3500);
  };

  useEffect(() => {
    let isMounted = true;

    // Fetch genuine submitted bugs from API, Firebase & LocalStorage
    const fetchSubmittedBugs = async () => {
      // 1. Fetch from backend API (/api/bugs)
      try {
        const res = await fetch('/api/bugs');
        if (res.ok) {
          const data = await res.json();
          if (Array.isArray(data.bugs) && data.bugs.length > 0) {
            kpmTracker.ingestSubmittedBugs(data.bugs);
          }
        }
      } catch (err) {
        console.warn('[KPM] Notice fetching /api/bugs:', err);
      }

      // 2. Fetch from local telemetry backup
      try {
        const raw = localStorage.getItem('growmore_telemetry_bugs_v1');
        if (raw) {
          const localBugs = JSON.parse(raw);
          if (Array.isArray(localBugs) && localBugs.length > 0) {
            kpmTracker.ingestSubmittedBugs(localBugs);
          }
        }
      } catch {}

      if (isMounted) {
        reloadIssues();
      }
    };

    fetchSubmittedBugs();

    // 3. Real-time Firebase subscription for bugs submitted across all live users & domains
    const unsubscribeFirebase = subscribeToFirebaseBugs((liveBugs) => {
      if (liveBugs && liveBugs.length > 0) {
        kpmTracker.ingestSubmittedBugs(liveBugs);
        if (isMounted) {
          reloadIssues();
        }
      }
    });

    // 4. Debounced event listener for updates across tabs to prevent tight render loops
    let debounceTimer: any = null;
    const handleUpdate = () => {
      if (debounceTimer) clearTimeout(debounceTimer);
      debounceTimer = setTimeout(() => {
        if (isMounted) reloadIssues();
      }, 80);
    };

    window.addEventListener('kpm_issues_updated', handleUpdate);
    window.addEventListener('storage', handleUpdate);

    return () => {
      isMounted = false;
      if (debounceTimer) clearTimeout(debounceTimer);
      unsubscribeFirebase();
      window.removeEventListener('kpm_issues_updated', handleUpdate);
      window.removeEventListener('storage', handleUpdate);
    };
  }, [reloadIssues]);

  // Filtered Issues
  const filteredIssues = useMemo(() => {
    return issues.filter((issue) => {
      // Search
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        const matchTitle = issue.title.toLowerCase().includes(q);
        const matchId = issue.id.toLowerCase().includes(q);
        const matchModule = issue.module.toLowerCase().includes(q);
        const matchError = (issue.errorMessage || '').toLowerCase().includes(q);
        if (!matchTitle && !matchId && !matchModule && !matchError) return false;
      }

      // Status
      if (statusFilter !== 'all' && issue.status !== statusFilter) return false;

      // Severity
      if (severityFilter !== 'all' && issue.severity !== severityFilter) return false;

      // Module
      if (moduleFilter !== 'all' && issue.module.toLowerCase() !== moduleFilter.toLowerCase()) return false;

      // Type
      if (typeFilter !== 'all' && issue.errorType !== typeFilter) return false;

      // Date
      if (dateFilter === 'today') {
        const firstSeenDate = new Date(issue.lastSeen);
        const today = new Date();
        const isToday =
          firstSeenDate.getDate() === today.getDate() &&
          firstSeenDate.getMonth() === today.getMonth() &&
          firstSeenDate.getFullYear() === today.getFullYear();
        if (!isToday) return false;
      } else if (dateFilter === '7days') {
        const weekAgo = Date.now() - 7 * 24 * 60 * 60 * 1000;
        if (new Date(issue.lastSeen).getTime() < weekAgo) return false;
      }

      return true;
    });
  }, [issues, searchQuery, statusFilter, severityFilter, moduleFilter, typeFilter, dateFilter]);

  // KPI Metrics Calculations: Critical, High, Medium, Resolved, Total, Errors Today, Error Spikes
  const stats = useMemo(() => {
    const total = issues.length;
    const critical = issues.filter((i) => i.severity === 'critical' && i.status !== 'Closed').length;
    const high = issues.filter((i) => i.severity === 'high' && i.status !== 'Closed').length;
    const medium = issues.filter((i) => i.severity === 'medium' && i.status !== 'Closed').length;
    const resolved = issues.filter((i) => i.status === 'Fixed' || i.status === 'Closed').length;

    // Errors today
    const today = new Date();
    const errorsToday = issues.filter((i) => {
      const d = new Date(i.lastSeen);
      return (
        d.getDate() === today.getDate() &&
        d.getMonth() === today.getMonth() &&
        d.getFullYear() === today.getFullYear()
      );
    }).reduce((sum, item) => sum + item.occurrences, 0);

    // Error spikes: Count occurrences in the last 1 hour
    const oneHourAgo = Date.now() - 60 * 60 * 1000;
    const recentHits = issues
      .filter((i) => new Date(i.lastSeen).getTime() >= oneHourAgo)
      .reduce((sum, item) => sum + item.occurrences, 0);

    const isSpike = recentHits >= 5;

    return { total, critical, high, medium, resolved, errorsToday, recentHits, isSpike };
  }, [issues]);

  // Analytics Aggregations
  const analytics = useMemo(() => {
    const byModule: Record<string, number> = {};
    const bySeverity: Record<string, number> = { critical: 0, high: 0, medium: 0, low: 0 };
    const sortedByOccurrences = [...issues].sort((a, b) => b.occurrences - a.occurrences).slice(0, 5);

    issues.forEach((i) => {
      byModule[i.module] = (byModule[i.module] || 0) + i.occurrences;
      bySeverity[i.severity] = (bySeverity[i.severity] || 0) + 1;
    });

    return { byModule, bySeverity, sortedByOccurrences };
  }, [issues]);

  // Status badge styling helper
  const getStatusBadge = (status: KpmStatus) => {
    switch (status) {
      case 'Open':
        return 'bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300 border-amber-300/40';
      case 'In Progress':
        return 'bg-blue-100 text-blue-800 dark:bg-blue-950/60 dark:text-blue-300 border-blue-300/40';
      case 'Fixed':
        return 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300 border-emerald-300/40';
      case 'Testing':
        return 'bg-purple-100 text-purple-800 dark:bg-purple-950/60 dark:text-purple-300 border-purple-300/40';
      case 'Closed':
        return 'bg-slate-150 text-slate-700 dark:bg-slate-800 dark:text-slate-400 border-slate-300/40';
      case 'Reopened':
        return 'bg-rose-100 text-rose-800 dark:bg-rose-950/60 dark:text-rose-300 border-rose-300/40 animate-pulse font-bold';
      default:
        return 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300';
    }
  };

  // Severity badge styling helper
  const getSeverityBadge = (severity: KpmSeverity) => {
    switch (severity) {
      case 'critical':
        return 'bg-rose-600 text-white font-bold';
      case 'high':
        return 'bg-orange-500 text-white font-medium';
      case 'medium':
        return 'bg-amber-500/20 text-amber-700 dark:text-amber-400 border border-amber-500/30';
      case 'low':
        return 'bg-slate-200 dark:bg-slate-800 text-slate-600 dark:text-slate-400';
    }
  };

  // Type badge styling helper
  const getTypeBadge = (type: KpmErrorType) => {
    switch (type) {
      case 'js':
        return 'bg-yellow-50 text-yellow-800 dark:bg-yellow-950/30 dark:text-yellow-400 border-yellow-300/30';
      case 'api':
        return 'bg-sky-50 text-sky-800 dark:bg-sky-950/30 dark:text-sky-400 border-sky-300/30';
      case 'supabase':
        return 'bg-emerald-50 text-emerald-800 dark:bg-emerald-950/30 dark:text-emerald-400 border-emerald-300/30 font-bold';
      case 'auth':
        return 'bg-indigo-50 text-indigo-800 dark:bg-indigo-950/30 dark:text-indigo-400 border-indigo-300/30';
      case 'network':
        return 'bg-rose-50 text-rose-800 dark:bg-rose-950/30 dark:text-rose-400 border-rose-300/30';
      case 'ui':
        return 'bg-pink-50 text-pink-800 dark:bg-pink-950/30 dark:text-pink-400 border-pink-300/30';
      case 'form':
        return 'bg-amber-50 text-amber-800 dark:bg-amber-950/30 dark:text-amber-400 border-amber-300/30';
      default:
        return 'bg-slate-100 text-slate-800 dark:bg-slate-800 dark:text-slate-300';
    }
  };

  // Format date helper
  const formatDate = (isoString?: string) => {
    if (!isoString) return 'N/A';
    return sharedFormatDate(isoString, { fallback: 'N/A' });
  };

  // Open in CRM handler
  const handleOpenInCrm = (route: string) => {
    let targetView = 'dashboard';
    if (route.includes('view=')) {
      const match = route.match(/view=([^&]+)/);
      if (match && match[1]) targetView = match[1];
    } else if (route.startsWith('/')) {
      const clean = route.replace('/', '').split('?')[0];
      if (clean && clean !== 'kpm') targetView = clean;
    }

    if (onNavigateToView) {
      onNavigateToView(targetView);
    } else {
      window.history.pushState({}, '', `?view=${targetView}`);
      window.dispatchEvent(new PopStateEvent('popstate'));
    }
  };

  // Add Developer Note
  const handleAddNote = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedIssue || !newNote.trim()) return;
    kpmTracker.addDeveloperNote(selectedIssue.id, newNote.trim(), currentUser?.name || 'Developer');
    setNewNote('');
    reloadIssues();
  };

  // Submit Manual Bug
  const handleManualSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!reportForm.title.trim() || !reportForm.description.trim()) return;

    kpmTracker.reportManualBug({
      ...reportForm,
      reporterName: currentUser?.name || 'Developer',
      reporterRole: currentUser?.role || 'Super Admin'
    });

    setIsReportModalOpen(false);
    setReportForm({
      title: '',
      module: 'Leads',
      route: '?view=leads',
      description: '',
      stepsToReproduce: '',
      expectedResult: '',
      actualResult: '',
      severity: 'medium',
      errorType: 'ui',
      screenshotUrl: '',
      developerNotes: ''
    });
    reloadIssues();
  };

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 font-sans p-4 sm:p-6 lg:p-8">
      {/* Top Banner & Header */}
      <div className="max-w-7xl mx-auto space-y-6">
        <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4 border-b border-slate-200 dark:border-slate-800 pb-5">
          <div className="space-y-1">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-indigo-600 via-indigo-700 to-indigo-900 text-white flex items-center justify-center shadow-lg shadow-indigo-500/20">
                <Terminal className="w-6 h-6" />
              </div>
              <div>
                <h1 className="text-2xl font-black tracking-tight text-slate-900 dark:text-white flex items-center gap-3">
                  KPM Bug Reports
                  <span className="inline-flex items-center gap-1.5 text-xs px-2.5 py-0.5 rounded-full font-mono bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20">
                    <span className="w-2 h-2 rounded-full bg-emerald-500 animate-ping" />
                    Live Submitted Bugs
                  </span>
                </h1>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  User & Tester submitted bug reports across CRM (widget & manual submissions; auto-errors excluded)
                </p>
              </div>
            </div>
          </div>

          {/* Action buttons */}
          <div className="flex items-center gap-2.5 flex-wrap">
            <button
              onClick={() => reloadIssues()}
              className="inline-flex items-center gap-2 px-3 py-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 hover:bg-slate-100 dark:hover:bg-slate-800 text-xs font-semibold shadow-sm transition-all cursor-pointer"
              title="Refresh and sync submitted bug reports"
            >
              <RefreshCw className="w-3.5 h-3.5 text-slate-500" />
              Refresh
            </button>

            {/* Clear All Action */}
            <button
              onClick={handleClearAll}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-rose-50 hover:bg-rose-600 dark:bg-rose-950/40 dark:hover:bg-rose-600 text-rose-600 hover:text-white border border-rose-200 dark:border-rose-900/60 text-xs font-bold transition-all shadow-sm cursor-pointer"
              title="Permanently clear all submitted bug reports"
            >
              <Trash2 className="w-3.5 h-3.5" />
              Clear All
            </button>

            <button
              onClick={() => setIsReportModalOpen(true)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold shadow-md shadow-indigo-600/20 transition-all cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              + Report Bug
            </button>

            <button
              onClick={() => handleOpenInCrm('?view=dashboard')}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-slate-200/80 dark:bg-slate-800/80 hover:bg-slate-300 dark:hover:bg-slate-700 text-xs font-semibold transition-all text-slate-700 dark:text-slate-300 cursor-pointer"
            >
              Back to CRM
              <ArrowUpRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        {/* Feedback Alert Toast */}
        {feedbackToast && (
          <div className="p-3 bg-emerald-500/10 border border-emerald-500/30 rounded-xl text-emerald-400 text-xs font-semibold flex items-center justify-between animate-in fade-in">
            <span>{feedbackToast}</span>
            {isDemoModeAllowed() && (
              <button
                onClick={handleResetSamples}
                className="underline text-emerald-300 hover:text-white text-[11px] cursor-pointer"
              >
                Restore Sample Issues
              </button>
            )}
          </div>
        )}

        {/* 7 KPI CARDS EXACTLY AS REQUESTED */}
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-7 gap-3">
          {/* 🔴 Critical Errors */}
          <div className="bg-white dark:bg-slate-900 p-4 rounded-2xl border border-rose-200 dark:border-rose-900/40 shadow-sm flex flex-col justify-between bg-rose-50/20 dark:bg-rose-950/10">
            <div className="flex items-center justify-between text-rose-600 dark:text-rose-400">
              <span className="text-xs font-bold uppercase tracking-wider flex items-center gap-1.5">
                <span>🔴</span> Critical
              </span>
              <AlertOctagon className="w-4 h-4 animate-pulse" />
            </div>
            <div className="mt-2 text-2xl font-black text-rose-600 dark:text-rose-400">
              {stats.critical}
            </div>
            <span className="text-[11px] text-rose-600/80 dark:text-rose-400/80 mt-1">Blocking issues</span>
          </div>

          {/* 🟠 High Errors */}
          <div className="bg-white dark:bg-slate-900 p-4 rounded-2xl border border-orange-200 dark:border-orange-900/40 shadow-sm flex flex-col justify-between bg-orange-50/20 dark:bg-orange-950/10">
            <div className="flex items-center justify-between text-orange-600 dark:text-orange-400">
              <span className="text-xs font-bold uppercase tracking-wider flex items-center gap-1.5">
                <span>🟠</span> High
              </span>
              <AlertTriangle className="w-4 h-4" />
            </div>
            <div className="mt-2 text-2xl font-black text-orange-600 dark:text-orange-400">
              {stats.high}
            </div>
            <span className="text-[11px] text-orange-600/80 dark:text-orange-400/80 mt-1">Major flaws</span>
          </div>

          {/* 🟡 Medium Errors */}
          <div className="bg-white dark:bg-slate-900 p-4 rounded-2xl border border-amber-200 dark:border-amber-900/40 shadow-sm flex flex-col justify-between bg-amber-50/20 dark:bg-amber-950/10">
            <div className="flex items-center justify-between text-amber-600 dark:text-amber-400">
              <span className="text-xs font-bold uppercase tracking-wider flex items-center gap-1.5">
                <span>🟡</span> Medium
              </span>
              <Clock className="w-4 h-4" />
            </div>
            <div className="mt-2 text-2xl font-black text-amber-600 dark:text-amber-400">
              {stats.medium}
            </div>
            <span className="text-[11px] text-amber-600/80 dark:text-amber-400/80 mt-1">Standard bugs</span>
          </div>

          {/* 🟢 Resolved */}
          <div className="bg-white dark:bg-slate-900 p-4 rounded-2xl border border-emerald-200 dark:border-emerald-900/40 shadow-sm flex flex-col justify-between bg-emerald-50/20 dark:bg-emerald-950/10">
            <div className="flex items-center justify-between text-emerald-600 dark:text-emerald-400">
              <span className="text-xs font-bold uppercase tracking-wider flex items-center gap-1.5">
                <span>🟢</span> Resolved
              </span>
              <CheckCircle2 className="w-4 h-4" />
            </div>
            <div className="mt-2 text-2xl font-black text-emerald-600 dark:text-emerald-400">
              {stats.resolved}
            </div>
            <span className="text-[11px] text-emerald-600/80 dark:text-emerald-400/80 mt-1">Fixed / Closed</span>
          </div>

          {/* Total Errors */}
          <div className="bg-white dark:bg-slate-900 p-4 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm flex flex-col justify-between">
            <div className="flex items-center justify-between text-slate-500 dark:text-slate-400">
              <span className="text-xs font-medium uppercase tracking-wider">Total</span>
              <Layers className="w-4 h-4 text-indigo-500" />
            </div>
            <div className="mt-2 text-2xl font-black text-slate-900 dark:text-white">
              {stats.total}
            </div>
            <span className="text-[11px] text-slate-400 mt-1">Grouped unique bugs</span>
          </div>

          {/* Errors Today */}
          <div className="bg-white dark:bg-slate-900 p-4 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm flex flex-col justify-between bg-indigo-50/20 dark:bg-indigo-950/10">
            <div className="flex items-center justify-between text-indigo-600 dark:text-indigo-400">
              <span className="text-xs font-bold uppercase tracking-wider">Today</span>
              <TrendingUp className="w-4 h-4" />
            </div>
            <div className="mt-2 text-2xl font-black text-indigo-600 dark:text-indigo-400">
              {stats.errorsToday}
            </div>
            <span className="text-[11px] text-indigo-600/80 dark:text-indigo-400/80 mt-1">Total hits last 24h</span>
          </div>

          {/* ⚡ Error Spikes */}
          <div
            className={`p-4 rounded-2xl border shadow-sm flex flex-col justify-between transition-all ${
              stats.isSpike
                ? 'bg-rose-50 dark:bg-rose-950/30 border-rose-300 dark:border-rose-800 animate-pulse'
                : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800'
            }`}
          >
            <div className="flex items-center justify-between text-slate-500 dark:text-slate-400">
              <span className="text-xs font-bold uppercase tracking-wider flex items-center gap-1">
                <span>⚡</span> Spikes
              </span>
              <Activity className={`w-4 h-4 ${stats.isSpike ? 'text-rose-500' : 'text-slate-400'}`} />
            </div>
            <div className="mt-2 text-xl font-black text-slate-900 dark:text-white">
              {stats.isSpike ? `+${stats.recentHits} Hits` : 'Normal'}
            </div>
            <span
              className={`text-[10px] mt-1 font-semibold ${
                stats.isSpike ? 'text-rose-600 dark:text-rose-400' : 'text-slate-400'
              }`}
            >
              {stats.isSpike ? 'Active 1-hour spike' : 'No spike detected'}
            </span>
          </div>
        </div>

        {/* View Tabs: Issues Table vs Analytics View */}
        <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 pb-2">
          <div className="flex items-center gap-2">
            <button
              onClick={() => setActiveTab('issues')}
              className={`px-4 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                activeTab === 'issues'
                  ? 'bg-indigo-600 text-white shadow-sm'
                  : 'bg-transparent text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800'
              }`}
            >
              Detected Bugs ({filteredIssues.length})
            </button>
            <button
              onClick={() => setActiveTab('analytics')}
              className={`px-4 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                activeTab === 'analytics'
                  ? 'bg-indigo-600 text-white shadow-sm'
                  : 'bg-transparent text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800'
              }`}
            >
              Analytics & Trends
            </button>
          </div>

          <span className="text-xs text-slate-500 font-mono hidden sm:inline">
            Active Developer: {currentUser?.name || 'Developer Admin'}
          </span>
        </div>

        {/* TAB 1: ISSUES TABLE */}
        {activeTab === 'issues' && (
          <div className="space-y-4">
            {/* Filter Bar */}
            <div className="bg-white dark:bg-slate-900 p-4 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm space-y-3">
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3">
                {/* Search */}
                <div className="lg:col-span-2 relative">
                  <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
                  <input
                    type="text"
                    placeholder="Search by ID, title, module, or error text..."
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    className="w-full pl-9 pr-3 py-2 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl text-xs text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  />
                </div>

                {/* Status Filter */}
                <div>
                  <select
                    value={statusFilter}
                    onChange={(e) => setStatusFilter(e.target.value)}
                    className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl text-xs text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  >
                    <option value="all">All Statuses</option>
                    <option value="Open">Open</option>
                    <option value="In Progress">In Progress</option>
                    <option value="Fixed">Fixed</option>
                    <option value="Testing">Testing</option>
                    <option value="Closed">Closed</option>
                    <option value="Reopened">Reopened</option>
                  </select>
                </div>

                {/* Severity Filter */}
                <div>
                  <select
                    value={severityFilter}
                    onChange={(e) => setSeverityFilter(e.target.value)}
                    className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl text-xs text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  >
                    <option value="all">All Severities</option>
                    <option value="critical">🔴 Critical</option>
                    <option value="high">🟠 High</option>
                    <option value="medium">🟡 Medium</option>
                    <option value="low">Low</option>
                  </select>
                </div>

                {/* Module Filter */}
                <div>
                  <select
                    value={moduleFilter}
                    onChange={(e) => setModuleFilter(e.target.value)}
                    className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl text-xs text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  >
                    <option value="all">All Modules</option>
                    <option value="leads">Leads</option>
                    <option value="bookings">Bookings</option>
                    <option value="dashboard">Dashboard</option>
                    <option value="targets">Targets</option>
                    <option value="authentication">Authentication</option>
                    <option value="employees">Employees</option>
                    <option value="settings">Settings</option>
                    <option value="automation">Automation</option>
                    <option value="general">General</option>
                  </select>
                </div>

                {/* Date Filter */}
                <div>
                  <select
                    value={dateFilter}
                    onChange={(e) => setDateFilter(e.target.value)}
                    className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl text-xs text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  >
                    <option value="all">All Time</option>
                    <option value="today">Seen Today</option>
                    <option value="7days">Last 7 Days</option>
                  </select>
                </div>
              </div>
            </div>

            {/* Issues Table */}
            <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="bg-slate-50 dark:bg-slate-950/80 border-b border-slate-200 dark:border-slate-800 text-slate-500 font-semibold">
                      <th className="py-3 px-4">Bug ID</th>
                      <th className="py-3 px-4">Title & Context</th>
                      <th className="py-3 px-4">Module</th>
                      <th className="py-3 px-4">Route</th>
                      <th className="py-3 px-4">Type</th>
                      <th className="py-3 px-4">Severity</th>
                      <th className="py-3 px-4">Status</th>
                      <th className="py-3 px-4 text-center">Hits</th>
                      <th className="py-3 px-4">Last Seen</th>
                      <th className="py-3 px-4">Assigned</th>
                      <th className="py-3 px-4 text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800/60 font-sans">
                    {filteredIssues.length === 0 ? (
                      <tr>
                        <td colSpan={11} className="py-12 text-center text-slate-400">
                          <Bug className="w-8 h-8 mx-auto mb-2 text-slate-300 dark:text-slate-700" />
                          No issues match the selected filters.
                        </td>
                      </tr>
                    ) : (
                      filteredIssues.map((issue) => (
                        <tr
                          key={issue.id}
                          onClick={() => setSelectedIssue(issue)}
                          className="hover:bg-slate-50 dark:hover:bg-slate-800/40 cursor-pointer transition-colors"
                        >
                          {/* ID */}
                          <td className="py-3 px-4 font-mono font-bold text-indigo-600 dark:text-indigo-400 whitespace-nowrap">
                            {issue.id}
                          </td>

                          {/* Title & Context */}
                          <td className="py-3 px-4 max-w-sm">
                            {(() => {
                              const info = humanizeErrorInfo(issue.title, issue.errorMessage, issue.id);
                              return (
                                <>
                                  <div className="flex items-center gap-1.5 font-semibold text-slate-900 dark:text-white truncate">
                                    <span className="truncate">{info.title}</span>
                                    {issue.screenshotUrl && (
                                      <span className="shrink-0 inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-indigo-50 dark:bg-indigo-950/60 text-indigo-600 dark:text-indigo-400 text-[10px] font-semibold border border-indigo-200 dark:border-indigo-800">
                                        <Camera className="w-2.5 h-2.5" />
                                        Snapshot
                                      </span>
                                    )}
                                  </div>
                                  <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate mt-0.5 font-normal">
                                    {info.subtitle}
                                  </div>
                                </>
                              );
                            })()}
                          </td>

                          {/* Module */}
                          <td className="py-3 px-4 whitespace-nowrap font-medium text-slate-700 dark:text-slate-300">
                            {issue.module}
                          </td>

                          {/* Route */}
                          <td className="py-3 px-4 font-mono text-[11px] text-slate-500 truncate max-w-[120px]">
                            {issue.route}
                          </td>

                          {/* Error Type */}
                          <td className="py-3 px-4 whitespace-nowrap">
                            <span
                              className={`px-2 py-0.5 rounded-md text-[10px] font-mono uppercase border ${getTypeBadge(
                                issue.errorType
                              )}`}
                            >
                              {issue.errorType}
                            </span>
                          </td>

                          {/* Severity */}
                          <td className="py-3 px-4 whitespace-nowrap">
                            <span
                              className={`px-2 py-0.5 rounded-full text-[10px] uppercase font-bold tracking-wider ${getSeverityBadge(
                                issue.severity
                              )}`}
                            >
                              {issue.severity}
                            </span>
                          </td>

                          {/* Status */}
                          <td className="py-3 px-4 whitespace-nowrap">
                            <span
                              className={`px-2.5 py-0.5 rounded-full text-[11px] font-semibold border ${getStatusBadge(
                                issue.status
                              )}`}
                            >
                              {issue.status}
                            </span>
                          </td>

                          {/* Occurrences */}
                          <td className="py-3 px-4 text-center whitespace-nowrap">
                            <span
                              className={`font-mono font-bold px-2 py-0.5 rounded-md ${
                                issue.occurrences > 1
                                  ? 'bg-rose-100 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300 font-extrabold'
                                  : 'text-slate-700 dark:text-slate-300 bg-slate-100 dark:bg-slate-800'
                              }`}
                            >
                              {issue.occurrences}x
                            </span>
                          </td>

                          {/* Last Seen */}
                          <td className="py-3 px-4 whitespace-nowrap text-slate-500 text-[11px]">
                            {formatDate(issue.lastSeen)}
                          </td>

                          {/* Assigned Developer */}
                          <td className="py-3 px-4 whitespace-nowrap text-slate-600 dark:text-slate-400">
                            {issue.assignedDeveloper || 'Unassigned'}
                          </td>

                          {/* Action */}
                          <td className="py-3 px-4 text-right whitespace-nowrap">
                            <button
                              onClick={(e) => {
                                e.stopPropagation();
                                handleOpenInCrm(issue.route);
                              }}
                              title="Open in CRM"
                              className="p-1.5 rounded-lg text-slate-400 hover:text-indigo-600 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
                            >
                              <ExternalLink className="w-3.5 h-3.5" />
                            </button>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}

        {/* TAB 2: ANALYTICS & TRENDS */}
        {activeTab === 'analytics' && (
          <div className="space-y-6">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              {/* Errors by Module */}
              <div className="bg-white dark:bg-slate-900 p-6 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm space-y-4">
                <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
                  <Layers className="w-4 h-4 text-indigo-500" />
                  Errors by Module (Occurrences)
                </h3>
                <div className="space-y-3">
                  {Object.entries(analytics.byModule).map(([mod, count]) => {
                    const pct = Math.round((count / (stats.total || 1)) * 100);
                    return (
                      <div key={mod} className="space-y-1">
                        <div className="flex justify-between text-xs">
                          <span className="font-semibold text-slate-700 dark:text-slate-300">{mod}</span>
                          <span className="font-mono text-slate-500">{count} hits</span>
                        </div>
                        <div className="w-full bg-slate-100 dark:bg-slate-800 h-2 rounded-full overflow-hidden">
                          <div
                            className="bg-indigo-600 h-full rounded-full transition-all duration-500"
                            style={{ width: `${Math.min(100, Math.max(8, pct))}%` }}
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Errors by Severity */}
              <div className="bg-white dark:bg-slate-900 p-6 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm space-y-4">
                <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
                  <ShieldAlert className="w-4 h-4 text-rose-500" />
                  Errors by Severity Breakdown
                </h3>
                <div className="grid grid-cols-2 gap-3 pt-2">
                  <div className="p-4 bg-rose-50/50 dark:bg-rose-950/20 rounded-xl border border-rose-200 dark:border-rose-900/40">
                    <span className="text-xs text-rose-600 font-bold uppercase">🔴 Critical</span>
                    <div className="text-2xl font-black text-rose-600 mt-1">
                      {analytics.bySeverity.critical || 0}
                    </div>
                  </div>
                  <div className="p-4 bg-orange-50/50 dark:bg-orange-950/20 rounded-xl border border-orange-200 dark:border-orange-900/40">
                    <span className="text-xs text-orange-600 font-bold uppercase">🟠 High</span>
                    <div className="text-2xl font-black text-orange-600 mt-1">
                      {analytics.bySeverity.high || 0}
                    </div>
                  </div>
                  <div className="p-4 bg-amber-50/50 dark:bg-amber-950/20 rounded-xl border border-amber-200 dark:border-amber-900/40">
                    <span className="text-xs text-amber-600 font-bold uppercase">🟡 Medium</span>
                    <div className="text-2xl font-black text-amber-600 mt-1">
                      {analytics.bySeverity.medium || 0}
                    </div>
                  </div>
                  <div className="p-4 bg-slate-50 dark:bg-slate-800/40 rounded-xl border border-slate-200 dark:border-slate-800">
                    <span className="text-xs text-slate-500 font-bold uppercase">Low</span>
                    <div className="text-2xl font-black text-slate-700 dark:text-slate-300 mt-1">
                      {analytics.bySeverity.low || 0}
                    </div>
                  </div>
                </div>
              </div>
            </div>

            {/* Most Frequent Recurring Errors */}
            <div className="bg-white dark:bg-slate-900 p-6 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm space-y-4">
              <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
                <TrendingUp className="w-4 h-4 text-emerald-500" />
                Most Frequent Hotspot Errors
              </h3>
              <div className="divide-y divide-slate-100 dark:divide-slate-800">
                {analytics.sortedByOccurrences.map((item) => (
                  <div
                    key={item.id}
                    onClick={() => {
                      setSelectedIssue(item);
                      setActiveTab('issues');
                    }}
                    className="py-3 flex items-center justify-between hover:bg-slate-50 dark:hover:bg-slate-800/50 px-2 rounded-xl cursor-pointer"
                  >
                    <div className="space-y-0.5 max-w-xl">
                      <div className="flex items-center gap-2">
                        <span className="font-mono text-xs font-bold text-indigo-600">{item.id}</span>
                        <span className="text-xs font-semibold text-slate-900 dark:text-white truncate">
                          {item.title}
                        </span>
                      </div>
                      <div className="text-[11px] text-slate-500 font-mono">
                        Route: {item.route} | Module: {item.module}
                      </div>
                    </div>
                    <div className="flex items-center gap-3">
                      <span className="px-2 py-1 bg-rose-100 dark:bg-rose-950/60 text-rose-700 dark:text-rose-400 font-mono font-bold text-xs rounded-lg">
                        {item.occurrences} occurrences
                      </span>
                      <ChevronRight className="w-4 h-4 text-slate-400" />
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}
      </div>

      {/* BUG DETAILS DRAWER / MODAL */}
      {selectedIssue && (
        <div className="fixed inset-0 z-50 flex items-center justify-end bg-slate-950/60 backdrop-blur-xs animate-fadeIn">
          <div className="w-full max-w-2xl h-full bg-white dark:bg-slate-900 border-l border-slate-200 dark:border-slate-800 shadow-2xl flex flex-col overflow-hidden">
            {/* Drawer Header */}
            <div className="p-5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between bg-slate-50/70 dark:bg-slate-950/60">
              <div className="space-y-1">
                <div className="flex items-center gap-2">
                  <span className="font-mono text-sm font-black text-indigo-600 dark:text-indigo-400">
                    {selectedIssue.id}
                  </span>
                  <span
                    className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase ${getSeverityBadge(
                      selectedIssue.severity
                    )}`}
                  >
                    {selectedIssue.severity}
                  </span>
                  <span
                    className={`px-2.5 py-0.5 rounded-full text-xs font-semibold border ${getStatusBadge(
                      selectedIssue.status
                    )}`}
                  >
                    {selectedIssue.status}
                  </span>
                </div>
                <h2 className="text-base font-bold text-slate-900 dark:text-white leading-tight">
                  {humanizeErrorInfo(selectedIssue.title, selectedIssue.errorMessage, selectedIssue.id).title}
                </h2>
              </div>
              <button
                onClick={() => setSelectedIssue(null)}
                className="p-2 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 rounded-xl cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Drawer Body */}
            <div className="p-6 overflow-y-auto space-y-6 text-xs flex-1">
              {/* Action Bar: Status flow, Assigned dev, Open in CRM */}
              <div className="p-4 bg-slate-50 dark:bg-slate-950/80 rounded-2xl border border-slate-200 dark:border-slate-800 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-2">
                    <span className="font-semibold text-slate-600 dark:text-slate-400">Status Workflow:</span>
                    <select
                      value={selectedIssue.status}
                      onChange={(e) => {
                        const newStatus = e.target.value as KpmStatus;
                        kpmTracker.updateIssueStatus(selectedIssue.id, newStatus, currentUser?.name || 'Developer');
                        
                        // Sync to Firebase and API
                        if (selectedIssue.id) {
                          let mappedBugStatus: BugStatus = 'OPEN';
                          if (newStatus === 'Fixed' || newStatus === 'Closed') mappedBugStatus = 'RESOLVED';
                          else if (newStatus === 'In Progress' || newStatus === 'Testing') mappedBugStatus = 'IN_PROGRESS';

                          updateBugStatusInFirebase(selectedIssue.id, mappedBugStatus).catch(() => {});
                          fetch(`/api/bugs/${selectedIssue.id}`, {
                            method: 'PATCH',
                            headers: { 'Content-Type': 'application/json' },
                            body: JSON.stringify({ status: mappedBugStatus })
                          }).catch(() => {});
                        }

                        reloadIssues();
                      }}
                      className="px-2.5 py-1.5 bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-xl font-bold text-slate-900 dark:text-white text-xs"
                    >
                      <option value="Open">Open</option>
                      <option value="In Progress">In Progress</option>
                      <option value="Fixed">Fixed</option>
                      <option value="Testing">Testing</option>
                      <option value="Closed">Closed</option>
                      <option value="Reopened">Reopened</option>
                    </select>
                  </div>

                  {/* Open in CRM button */}
                  <button
                    onClick={() => handleOpenInCrm(selectedIssue.route)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-indigo-600 hover:bg-indigo-700 text-white font-semibold rounded-xl text-xs shadow-sm transition-all cursor-pointer"
                  >
                    <ExternalLink className="w-3.5 h-3.5" />
                    Open in CRM
                  </button>
                </div>

                <div className="flex flex-wrap items-center gap-4 pt-2 border-t border-slate-200 dark:border-slate-800/80 text-slate-600 dark:text-slate-400">
                  <div className="flex items-center gap-1.5">
                    <User className="w-3.5 h-3.5 text-slate-400" />
                    <span>Assigned:</span>
                    <select
                      value={selectedIssue.assignedDeveloper || 'Unassigned'}
                      onChange={(e) => {
                        kpmTracker.assignDeveloper(selectedIssue.id, e.target.value, currentUser?.name || 'Developer');
                        reloadIssues();
                      }}
                      className="bg-transparent font-medium text-slate-900 dark:text-white border-b border-dashed border-slate-400 focus:outline-none"
                    >
                      <option value="Unassigned">Unassigned</option>
                      <option value="Sandeep Sharma">Sandeep Sharma</option>
                      <option value="Lead Dev">Lead Dev</option>
                      <option value="Backend Team">Backend Team</option>
                    </select>
                  </div>

                  <div>
                    <span className="font-semibold">Occurrences: </span>
                    <span className="font-mono font-bold text-indigo-600">{selectedIssue.occurrences}x</span>
                  </div>

                  <div>
                    <span className="font-semibold">First Seen: </span>
                    <span>{formatDate(selectedIssue.firstSeen)}</span>
                  </div>
                </div>
              </div>

              {/* Simple Description & Explanation */}
              {(() => {
                const info = humanizeErrorInfo(selectedIssue.title, selectedIssue.errorMessage, selectedIssue.id);
                return (
                  <>
                    <div className="space-y-1.5">
                      <h4 className="font-bold text-slate-800 dark:text-slate-200 uppercase tracking-wider text-[11px]">
                        What Happened (Plain Language)
                      </h4>
                      <p className="p-3 bg-slate-50 dark:bg-slate-950/60 rounded-xl border border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300 whitespace-pre-wrap leading-relaxed">
                        {info.description || selectedIssue.description}
                      </p>
                    </div>

                    <div className="space-y-1.5">
                      <h4 className="font-bold text-slate-800 dark:text-slate-200 uppercase tracking-wider text-[11px]">
                        Simple Explanation
                      </h4>
                      <div className="p-3 bg-indigo-50/50 dark:bg-indigo-950/20 text-indigo-950 dark:text-indigo-200 border border-indigo-200 dark:border-indigo-900/40 rounded-xl text-xs font-medium leading-relaxed">
                        {info.subtitle}
                      </div>
                    </div>
                  </>
                );
              })()}

              {/* Developer Technical Details & Stack Trace (Collapsible) */}
              {(selectedIssue.errorMessage || selectedIssue.stackTrace) && (
                <details className="group border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
                  <summary className="px-3.5 py-2.5 bg-slate-50 dark:bg-slate-950 text-slate-600 dark:text-slate-400 font-semibold cursor-pointer select-none text-[11px] flex items-center justify-between">
                    <span>Developer Technical Details & Stack Trace</span>
                    <span className="text-[10px] text-slate-400 group-open:rotate-180 transition-transform">▼</span>
                  </summary>
                  <div className="p-3 space-y-3 bg-slate-900 text-slate-200 font-mono text-[10px]">
                    {selectedIssue.errorMessage && (
                      <div>
                        <div className="text-slate-400 text-[9px] uppercase tracking-wider mb-1">Raw Error Message:</div>
                        <pre className="whitespace-pre-wrap text-rose-300">{selectedIssue.errorMessage}</pre>
                      </div>
                    )}
                    {selectedIssue.stackTrace && (
                      <div>
                        <div className="text-slate-400 text-[9px] uppercase tracking-wider mb-1">Stack Trace:</div>
                        <pre className="overflow-x-auto max-h-48 text-slate-300">{selectedIssue.stackTrace}</pre>
                      </div>
                    )}
                  </div>
                </details>
              )}

              {/* Captured DOM State Snapshot (if bug report has visual attachment) */}
              {selectedIssue.screenshotUrl && (
                <div className="p-3.5 bg-slate-50 dark:bg-slate-950/80 rounded-2xl border border-slate-200 dark:border-slate-800 space-y-2">
                  <div className="flex items-center justify-between">
                    <h4 className="font-bold text-slate-800 dark:text-slate-200 uppercase tracking-wider text-[11px] flex items-center gap-1.5">
                      <Camera className="w-3.5 h-3.5 text-indigo-500" />
                      Captured DOM Visual Snapshot
                    </h4>
                    <span className="text-[10px] text-slate-400">Click to expand</span>
                  </div>
                  <div
                    onClick={() => setActiveScreenshot(selectedIssue.screenshotUrl!)}
                    className="relative rounded-xl overflow-hidden border border-slate-200 dark:border-slate-800 bg-black cursor-pointer group max-h-52 flex items-center justify-center shadow-sm"
                  >
                    <img
                      src={selectedIssue.screenshotUrl}
                      alt="Visual DOM Snapshot"
                      className="w-full h-auto max-h-52 object-contain group-hover:opacity-80 transition"
                    />
                    <div className="absolute inset-0 bg-black/40 opacity-0 group-hover:opacity-100 flex items-center justify-center transition">
                      <span className="px-3 py-1.5 rounded-lg bg-black/80 text-white text-xs font-semibold flex items-center gap-1.5">
                        <Maximize2 className="w-3.5 h-3.5" />
                        Click to Inspect Snapshot
                      </span>
                    </div>
                  </div>
                </div>
              )}

              {/* API Info (if applicable) */}
              {(selectedIssue.apiEndpoint || selectedIssue.apiStatus) && (
                <div className="p-3 bg-sky-50/50 dark:bg-sky-950/20 rounded-xl border border-sky-200 dark:border-sky-900/40 space-y-1">
                  <h4 className="font-bold text-sky-800 dark:text-sky-300 uppercase tracking-wider text-[11px]">
                    API Telemetry
                  </h4>
                  <div className="font-mono text-xs text-sky-950 dark:text-sky-200">
                    <span className="font-bold">{selectedIssue.apiMethod || 'GET'}</span> {selectedIssue.apiEndpoint}
                    {selectedIssue.apiStatus && (
                      <span className="ml-2 px-2 py-0.5 bg-rose-500 text-white rounded font-bold">
                        HTTP {selectedIssue.apiStatus}
                      </span>
                    )}
                  </div>
                </div>
              )}

              {/* Context: User, Device & Route */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="p-3 bg-slate-50 dark:bg-slate-950 rounded-xl border border-slate-200 dark:border-slate-800 space-y-1">
                  <span className="font-semibold text-slate-500 text-[10px] uppercase">User Context</span>
                  <div className="font-mono text-xs">
                    Role: {selectedIssue.userSafeInfo?.role || 'Guest / Unauthenticated'}
                  </div>
                  {selectedIssue.userSafeInfo?.branch && (
                    <div className="text-slate-500 text-xs">Branch: {selectedIssue.userSafeInfo.branch}</div>
                  )}
                </div>

                <div className="p-3 bg-slate-50 dark:bg-slate-950 rounded-xl border border-slate-200 dark:border-slate-800 space-y-1">
                  <span className="font-semibold text-slate-500 text-[10px] uppercase">Device & Browser</span>
                  <div className="font-mono text-xs">
                    {selectedIssue.deviceInfo?.browser || 'Unknown Browser'} on{' '}
                    {selectedIssue.deviceInfo?.os || 'OS'}
                  </div>
                  <div className="text-slate-400 text-[10px]">{selectedIssue.deviceInfo?.screen}</div>
                </div>
              </div>

              {/* Steps to Reproduce & Expected vs Actual */}
              {selectedIssue.stepsToReproduce && (
                <div className="space-y-1.5">
                  <h4 className="font-bold text-slate-800 dark:text-slate-200 uppercase tracking-wider text-[11px]">
                    Steps to Reproduce
                  </h4>
                  <div className="p-3 bg-slate-50 dark:bg-slate-950 rounded-xl border border-slate-200 dark:border-slate-800 whitespace-pre-wrap">
                    {selectedIssue.stepsToReproduce}
                  </div>
                </div>
              )}

              {/* Developer Notes & Add Note */}
              <div className="space-y-2 pt-2 border-t border-slate-200 dark:border-slate-800">
                <h4 className="font-bold text-slate-800 dark:text-slate-200 uppercase tracking-wider text-[11px]">
                  Developer Notes & Workarounds
                </h4>
                {selectedIssue.developerNotes && selectedIssue.developerNotes.length > 0 ? (
                  <div className="space-y-2">
                    {selectedIssue.developerNotes.map((note, idx) => (
                      <div
                        key={idx}
                        className="p-2.5 bg-indigo-50/50 dark:bg-indigo-950/20 border border-indigo-200 dark:border-indigo-900/40 rounded-xl text-slate-800 dark:text-indigo-200"
                      >
                        {note}
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="text-slate-400 italic">No developer notes added yet.</p>
                )}

                <form onSubmit={handleAddNote} className="flex gap-2 pt-2">
                  <input
                    type="text"
                    placeholder="Add an internal note or fix summary..."
                    value={newNote}
                    onChange={(e) => setNewNote(e.target.value)}
                    className="flex-1 px-3 py-2 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl text-xs text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  />
                  <button
                    type="submit"
                    className="px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white font-semibold rounded-xl text-xs shadow-sm cursor-pointer"
                  >
                    Add Note
                  </button>
                </form>
              </div>

              {/* Activity Timeline */}
              <div className="space-y-2 pt-2 border-t border-slate-200 dark:border-slate-800">
                <h4 className="font-bold text-slate-800 dark:text-slate-200 uppercase tracking-wider text-[11px]">
                  Activity Timeline
                </h4>
                <div className="space-y-2 max-h-40 overflow-y-auto">
                  {selectedIssue.activityTimeline.map((act) => (
                    <div key={act.id} className="flex items-start gap-2 text-[11px]">
                      <span className="w-1.5 h-1.5 rounded-full bg-indigo-500 mt-1.5 shrink-0" />
                      <div className="flex-1">
                        <span className="font-bold text-slate-900 dark:text-slate-200">{act.actor}: </span>
                        <span className="text-slate-600 dark:text-slate-400">{act.action}</span>
                        {act.details && (
                          <div className="text-[10px] text-slate-500 font-mono">{act.details}</div>
                        )}
                      </div>
                      <span className="text-slate-400 text-[10px] whitespace-nowrap">
                        {formatDate(act.timestamp)}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            </div>

            {/* Drawer Footer */}
            <div className="p-4 border-t border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/60 flex items-center justify-between">
              <button
                onClick={() => {
                  if (confirm(`Delete bug report ${selectedIssue.id}?`)) {
                    kpmTracker.deleteIssue(selectedIssue.id);
                    deleteBugFromFirebase(selectedIssue.id).catch(() => {});
                    fetch(`/api/bugs/${selectedIssue.id}`, { method: 'DELETE' }).catch(() => {});
                    setSelectedIssue(null);
                    reloadIssues();
                  }
                }}
                className="inline-flex items-center gap-1.5 text-xs text-rose-600 dark:text-rose-400 hover:underline cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" />
                Delete Bug Report
              </button>

              <button
                onClick={() => setSelectedIssue(null)}
                className="px-4 py-2 bg-slate-200 dark:bg-slate-800 hover:bg-slate-300 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-200 font-medium rounded-xl text-xs transition-colors cursor-pointer"
              >
                Close Drawer
              </button>
            </div>
          </div>
        </div>
      )}

      {/* + REPORT BUG MODAL */}
      {isReportModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/70 backdrop-blur-sm animate-fadeIn">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl w-full max-w-2xl max-h-[90vh] shadow-2xl flex flex-col overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between bg-slate-50/50 dark:bg-slate-900/50">
              <div className="flex items-center gap-3">
                <div className="w-9 h-9 rounded-xl bg-indigo-600/10 text-indigo-600 flex items-center justify-center">
                  <Bug className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-base font-bold text-slate-900 dark:text-white">
                    Manual Bug Submission
                  </h3>
                  <p className="text-xs text-slate-500">Record a defect or missing function into KPM tracker</p>
                </div>
              </div>
              <button
                onClick={() => setIsReportModalOpen(false)}
                className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 p-1 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleManualSubmit} className="p-6 overflow-y-auto space-y-4 text-xs">
              <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                <div className="md:col-span-2">
                  <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Title *
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="Short summary of the bug"
                    value={reportForm.title}
                    onChange={(e) => setReportForm({ ...reportForm, title: e.target.value })}
                    className="w-full px-3 py-2 bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  />
                </div>
                <div>
                  <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Module *
                  </label>
                  <select
                    value={reportForm.module}
                    onChange={(e) => setReportForm({ ...reportForm, module: e.target.value })}
                    className="w-full px-3 py-2 bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  >
                    <option value="Leads">Leads</option>
                    <option value="Bookings">Bookings</option>
                    <option value="Dashboard">Dashboard</option>
                    <option value="Targets">Targets</option>
                    <option value="Incentives">Incentives</option>
                    <option value="Employees">Employees</option>
                    <option value="Authentication">Authentication</option>
                    <option value="Settings">Settings</option>
                    <option value="Automation">Automation</option>
                    <option value="General">General</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                <div>
                  <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Page / Route
                  </label>
                  <input
                    type="text"
                    value={reportForm.route}
                    onChange={(e) => setReportForm({ ...reportForm, route: e.target.value })}
                    className="w-full px-3 py-2 bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  />
                </div>
                <div>
                  <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Severity
                  </label>
                  <select
                    value={reportForm.severity}
                    onChange={(e) =>
                      setReportForm({ ...reportForm, severity: e.target.value as KpmSeverity })
                    }
                    className="w-full px-3 py-2 bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  >
                    <option value="critical">🔴 Critical</option>
                    <option value="high">🟠 High</option>
                    <option value="medium">🟡 Medium</option>
                    <option value="low">Low</option>
                  </select>
                </div>
                <div>
                  <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Type
                  </label>
                  <select
                    value={reportForm.errorType}
                    onChange={(e) =>
                      setReportForm({ ...reportForm, errorType: e.target.value as KpmErrorType })
                    }
                    className="w-full px-3 py-2 bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  >
                    <option value="ui">UI / Broken Button</option>
                    <option value="js">JavaScript / React Error</option>
                    <option value="api">API 400-500 Error</option>
                    <option value="supabase">Supabase / Database</option>
                    <option value="auth">Auth / Permissions</option>
                    <option value="form">Form Submit Error</option>
                    <option value="network">Network Connection</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Description *
                </label>
                <textarea
                  required
                  rows={2}
                  placeholder="Explain what went wrong..."
                  value={reportForm.description}
                  onChange={(e) => setReportForm({ ...reportForm, description: e.target.value })}
                  className="w-full px-3 py-2 bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
                />
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                <div>
                  <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Steps to Reproduce
                  </label>
                  <textarea
                    rows={2}
                    placeholder="1. Open page...&#10;2. Click button..."
                    value={reportForm.stepsToReproduce}
                    onChange={(e) =>
                      setReportForm({ ...reportForm, stepsToReproduce: e.target.value })
                    }
                    className="w-full px-3 py-2 bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  />
                </div>
                <div>
                  <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Expected vs Actual Result
                  </label>
                  <textarea
                    rows={2}
                    placeholder="Expected behavior vs actual behavior..."
                    value={reportForm.expectedResult}
                    onChange={(e) =>
                      setReportForm({ ...reportForm, expectedResult: e.target.value })
                    }
                    className="w-full px-3 py-2 bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                <div>
                  <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Screenshot / Attachment URL
                  </label>
                  <input
                    type="url"
                    placeholder="https://..."
                    value={reportForm.screenshotUrl}
                    onChange={(e) =>
                      setReportForm({ ...reportForm, screenshotUrl: e.target.value })
                    }
                    className="w-full px-3 py-2 bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  />
                </div>
                <div>
                  <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Developer Notes
                  </label>
                  <input
                    type="text"
                    placeholder="Internal developer notes or hints..."
                    value={reportForm.developerNotes}
                    onChange={(e) =>
                      setReportForm({ ...reportForm, developerNotes: e.target.value })
                    }
                    className="w-full px-3 py-2 bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  />
                </div>
              </div>

              <div className="pt-3 border-t border-slate-200 dark:border-slate-800 flex justify-end gap-3">
                <button
                  type="button"
                  onClick={() => setIsReportModalOpen(false)}
                  className="px-4 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 font-medium cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="inline-flex items-center gap-2 px-5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-semibold shadow-md cursor-pointer"
                >
                  <Send className="w-3.5 h-3.5" />
                  Save Issue
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Full-Screen Screenshot Lightbox Modal */}
      {activeScreenshot && (
        <div
          onClick={() => setActiveScreenshot(null)}
          className="fixed inset-0 z-[100] flex items-center justify-center bg-black/90 p-4 backdrop-blur-sm animate-in fade-in"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="relative max-w-6xl max-h-[90vh] bg-slate-900 border border-slate-800 rounded-2xl overflow-hidden flex flex-col shadow-2xl"
          >
            <div className="flex items-center justify-between px-5 py-3 bg-slate-950 border-b border-slate-800">
              <span className="text-xs font-mono text-slate-300">DOM State Snapshot Inspector</span>
              <button
                onClick={() => setActiveScreenshot(null)}
                className="p-1 text-slate-400 hover:text-white rounded-lg hover:bg-slate-800 transition cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="overflow-auto p-3 bg-slate-950 flex items-center justify-center">
              <img
                src={activeScreenshot}
                alt="Bug Screenshot Preview"
                className="max-w-full max-h-[80vh] object-contain rounded-lg border border-slate-800 shadow"
              />
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
