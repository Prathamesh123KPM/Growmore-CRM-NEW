import React, { useState, useEffect } from 'react';
import {
  Bug,
  Terminal,
  Monitor,
  ExternalLink,
  ChevronDown,
  ChevronUp,
  CheckCircle2,
  Clock,
  AlertTriangle,
  RefreshCw,
  Maximize2,
  X,
  Trash2,
  Search,
  Filter,
  User,
  ArrowRight,
  ShieldAlert,
  Layers,
  ArrowLeft
} from 'lucide-react';
import { BugRecord, BugStatus, BugSeverity } from '../../types/bugs';
import { formatDate, formatTimeOnly } from '../../utils/formatUtils';
import { 
  subscribeToFirebaseBugs, 
  updateBugStatusInFirebase, 
  deleteBugFromFirebase 
} from '../../services/bugSync';
import { canAccessModule } from '../../auth/permissionService';

interface BugDashboardPageProps {
  onBackToDashboard?: () => void;
  currentUser?: {
    id: string;
    name: string;
    role?: string;
  };
}

export const BugDashboardPage: React.FC<BugDashboardPageProps> = ({
  onBackToDashboard,
  currentUser,
}) => {
  const [bugs, setBugs] = useState<BugRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [expandedBugId, setExpandedBugId] = useState<string | null>(null);
  const [activeScreenshot, setActiveScreenshot] = useState<string | null>(null);
  const [filterStatus, setFilterStatus] = useState<string>('ALL');
  const [filterSeverity, setFilterSeverity] = useState<string>('ALL');
  const [searchQuery, setSearchQuery] = useState('');
  const [actionMessage, setActionMessage] = useState<string | null>(null);

  const fetchBugs = async () => {
    setLoading(true);
    let serverBugs: BugRecord[] = [];
    let localBugs: BugRecord[] = [];

    // 1. Fetch from server API
    try {
      const res = await fetch('/api/bugs');
      if (res.ok) {
        const data = await res.json();
        serverBugs = data.bugs || [];
      }
    } catch {
      // Server may be offline
    }

    // 2. Fetch from local backup
    try {
      const raw = localStorage.getItem('growmore_telemetry_bugs_v1');
      if (raw) {
        localBugs = JSON.parse(raw);
      }
    } catch { }

    // Merge without duplicates by ID
    const map = new Map<string, BugRecord>();
    localBugs.forEach(b => map.set(b.id, b));
    serverBugs.forEach(b => map.set(b.id, b));

    const merged = Array.from(map.values()).sort(
      (a, b) => new Date(b.createdAt || b.timestamp).getTime() - new Date(a.createdAt || a.timestamp).getTime()
    );

    setBugs(merged);
    setLoading(false);
  };

  useEffect(() => {
    fetchBugs();

    // Listen to real-time Cloud Firestore updates across all live domain users
    const unsubscribe = subscribeToFirebaseBugs((liveBugs) => {
      if (liveBugs && liveBugs.length > 0) {
        setBugs((prev) => {
          const map = new Map<string, BugRecord>();
          prev.forEach((b) => map.set(b.id, b));
          liveBugs.forEach((b) => map.set(b.id, b));
          return Array.from(map.values()).sort(
            (a, b) => new Date(b.createdAt || b.timestamp).getTime() - new Date(a.createdAt || a.timestamp).getTime()
          );
        });
      }
    });

    return () => unsubscribe();
  }, []);

  const handleStatusChange = async (bugId: string, newStatus: BugStatus) => {
    // 1. Update Cloud Firestore for live domain
    updateBugStatusInFirebase(bugId, newStatus).catch(() => {});

    // 2. Update local storage
    try {
      const raw = localStorage.getItem('growmore_telemetry_bugs_v1');
      if (raw) {
        const list: BugRecord[] = JSON.parse(raw);
        const updated = list.map(b => b.id === bugId ? { ...b, status: newStatus } : b);
        localStorage.setItem('growmore_telemetry_bugs_v1', JSON.stringify(updated));
      }
    } catch { }

    // 3. Update state immediately
    setBugs((prev) =>
      prev.map((b) => (b.id === bugId ? { ...b, status: newStatus } : b))
    );
    setActionMessage(`Status updated to "${newStatus}"`);
    setTimeout(() => setActionMessage(null), 2500);

    // 4. Call server API if running
    try {
      await fetch(`/api/bugs/${bugId}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status: newStatus }),
      });
    } catch { }
  };

  const handleDeleteBug = async (bugId: string) => {
    if (!canAccessModule(currentUser, 'DeleteBugs')) {
      alert('Access Restricted: You do not have permission to delete bug reports (403 Forbidden).');
      return;
    }

    if (!window.confirm('Are you sure you want to delete this bug report?')) return;

    // 1. Delete from Cloud Firestore
    deleteBugFromFirebase(bugId).catch(() => {});

    // 2. Update local storage
    try {
      const raw = localStorage.getItem('growmore_telemetry_bugs_v1');
      if (raw) {
        const list: BugRecord[] = JSON.parse(raw);
        localStorage.setItem('growmore_telemetry_bugs_v1', JSON.stringify(list.filter(b => b.id !== bugId)));
      }
    } catch { }

    // 3. Update state
    setBugs((prev) => prev.filter((b) => b.id !== bugId));
    setActionMessage('Bug report deleted');
    setTimeout(() => setActionMessage(null), 2500);

    // 4. Call server API if running
    try {
      await fetch(`/api/bugs/${bugId}`, { method: 'DELETE' });
    } catch { }
  };

  // Filtered bug results
  const filteredBugs = bugs.filter((b) => {
    if (filterStatus !== 'ALL' && b.status !== filterStatus) return false;
    if (filterSeverity !== 'ALL' && b.severity !== filterSeverity) return false;
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase();
      const matchTitle = b.title.toLowerCase().includes(q);
      const matchDesc = b.description.toLowerCase().includes(q);
      const matchUrl = b.url.toLowerCase().includes(q);
      const matchReporter = (b.reportedBy || '').toLowerCase().includes(q);
      return matchTitle || matchDesc || matchUrl || matchReporter;
    }
    return true;
  });

  const stats = {
    total: bugs.length,
    open: bugs.filter((b) => b.status === 'OPEN').length,
    inProgress: bugs.filter((b) => b.status === 'IN_PROGRESS').length,
    resolved: bugs.filter((b) => b.status === 'RESOLVED').length,
  };

  return (
    <div className="min-h-full bg-slate-950 text-slate-100 p-6 md:p-8 space-y-6">
      {/* Header bar */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-slate-800 pb-6">
        <div className="flex items-center gap-4">
          {onBackToDashboard && (
            <button
              onClick={onBackToDashboard}
              className="p-2.5 rounded-xl bg-slate-900 border border-slate-800 text-slate-400 hover:text-white hover:bg-slate-800 transition cursor-pointer"
              title="Return to Main CRM Dashboard"
            >
              <ArrowLeft className="w-5 h-5" />
            </button>
          )}
          <div>
            <div className="flex items-center gap-3">
              <span className="p-2 bg-red-500/10 border border-red-500/20 rounded-xl text-red-400 shadow-sm">
                <Bug className="w-6 h-6" />
              </span>
              <div>
                <h1 className="text-xl md:text-2xl font-bold tracking-tight text-white flex items-center gap-2">
                  Bug Reporting & Telemetry
                  <span className="text-xs px-2.5 py-0.5 rounded-full bg-red-500/20 text-red-400 border border-red-500/30 font-semibold uppercase tracking-wider">
                    QA Live
                  </span>
                </h1>
                <p className="text-xs md:text-sm text-slate-400">
                  Client telemetry, DOM snapshots, and console error traces collected automatically from CRM sessions.
                </p>
              </div>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-3">
          {actionMessage && (
            <span className="text-xs text-emerald-400 bg-emerald-950/40 border border-emerald-800/40 px-3 py-1.5 rounded-lg animate-in fade-in">
              {actionMessage}
            </span>
          )}
          <button
            onClick={fetchBugs}
            disabled={loading}
            className="flex items-center gap-2 px-4 py-2 bg-slate-900 border border-slate-800 hover:bg-slate-800 text-slate-200 text-xs font-semibold rounded-xl transition cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            Refresh
          </button>
        </div>
      </div>

      {/* Metrics Banner */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        <div className="bg-slate-900/60 border border-slate-800 rounded-2xl p-4 shadow-sm">
          <span className="text-xs font-semibold uppercase tracking-wider text-slate-400">Total Logged</span>
          <div className="text-2xl md:text-3xl font-bold mt-1 text-slate-100">{stats.total}</div>
        </div>
        <div className="bg-slate-900/60 border border-slate-800 rounded-2xl p-4 shadow-sm">
          <span className="text-xs font-semibold uppercase tracking-wider text-red-400 flex items-center gap-1.5">
            <AlertTriangle className="w-3.5 h-3.5" /> Open Bugs
          </span>
          <div className="text-2xl md:text-3xl font-bold mt-1 text-red-400">{stats.open}</div>
        </div>
        <div className="bg-slate-900/60 border border-slate-800 rounded-2xl p-4 shadow-sm">
          <span className="text-xs font-semibold uppercase tracking-wider text-amber-400 flex items-center gap-1.5">
            <Clock className="w-3.5 h-3.5" /> In Progress
          </span>
          <div className="text-2xl md:text-3xl font-bold mt-1 text-amber-400">{stats.inProgress}</div>
        </div>
        <div className="bg-slate-900/60 border border-slate-800 rounded-2xl p-4 shadow-sm">
          <span className="text-xs font-semibold uppercase tracking-wider text-emerald-400 flex items-center gap-1.5">
            <CheckCircle2 className="w-3.5 h-3.5" /> Resolved
          </span>
          <div className="text-2xl md:text-3xl font-bold mt-1 text-emerald-400">{stats.resolved}</div>
        </div>
      </div>

      {/* Controls & Search Filter Bar */}
      <div className="flex flex-col md:flex-row items-stretch md:items-center justify-between gap-3 bg-slate-900/40 border border-slate-800/80 p-3 rounded-2xl">
        {/* Status Pills */}
        <div className="flex flex-wrap items-center gap-1.5">
          {['ALL', 'OPEN', 'IN_PROGRESS', 'RESOLVED'].map((status) => (
            <button
              key={status}
              onClick={() => setFilterStatus(status)}
              className={`px-3 py-1.5 rounded-xl text-xs font-semibold transition cursor-pointer ${
                filterStatus === status
                  ? 'bg-red-600 text-white shadow-md shadow-red-900/30'
                  : 'bg-slate-900/80 text-slate-400 hover:text-white hover:bg-slate-800 border border-slate-800'
              }`}
            >
              {status === 'ALL' ? 'All Statuses' : status.replace('_', ' ')}
            </button>
          ))}
        </div>

        {/* Severity & Search */}
        <div className="flex items-center gap-2">
          <select
            value={filterSeverity}
            onChange={(e) => setFilterSeverity(e.target.value)}
            className="px-3 py-1.5 bg-slate-900 border border-slate-800 rounded-xl text-xs text-slate-300 focus:outline-none focus:border-red-500"
          >
            <option value="ALL">All Severities</option>
            <option value="critical">Critical</option>
            <option value="high">High</option>
            <option value="medium">Medium</option>
            <option value="low">Low</option>
          </select>

          <div className="relative flex-1 md:w-64">
            <Search className="absolute left-3 top-2.5 w-3.5 h-3.5 text-slate-500" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search title, URL, reporter..."
              className="w-full pl-8 pr-3 py-1.5 bg-slate-900 border border-slate-800 rounded-xl text-xs text-slate-200 placeholder-slate-500 focus:outline-none focus:border-red-500"
            />
          </div>
        </div>
      </div>

      {/* Bug Entries List */}
      <div className="space-y-4">
        {loading && bugs.length === 0 ? (
          <div className="bg-slate-900/40 border border-slate-800/80 rounded-2xl p-12 text-center text-slate-500 text-xs">
            Loading bug telemetry reports...
          </div>
        ) : filteredBugs.length === 0 ? (
          <div className="bg-slate-900/40 border border-slate-800/80 rounded-2xl p-12 text-center text-slate-500 text-xs">
            No bug reports match your filter criteria.
          </div>
        ) : (
          filteredBugs.map((bug) => {
            const isExpanded = expandedBugId === bug.id;
            const hasErrors = bug.consoleErrors && bug.consoleErrors.length > 0;

            return (
              <div
                key={bug.id}
                className="bg-slate-900/80 border border-slate-800 rounded-2xl overflow-hidden shadow-lg hover:border-slate-700 transition"
              >
                <div className="p-5">
                  <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                    {/* Left: Metadata, Title & Reporter */}
                    <div className="space-y-2 flex-1 min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        {/* Severity Badge */}
                        <span
                          className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold tracking-wider uppercase ${
                            bug.severity === 'critical'
                              ? 'bg-red-500/20 text-red-400 border border-red-500/40'
                              : bug.severity === 'high'
                              ? 'bg-orange-500/20 text-orange-400 border border-orange-500/40'
                              : bug.severity === 'medium'
                              ? 'bg-amber-500/20 text-amber-400 border border-amber-500/40'
                              : 'bg-blue-500/20 text-blue-400 border border-blue-500/40'
                          }`}
                        >
                          {bug.severity}
                        </span>

                        {/* Timestamp */}
                        <span className="text-xs text-slate-500">
                          {formatDate(bug.createdAt || bug.timestamp)}
                        </span>

                        {/* Reported By */}
                        {bug.reportedBy && (
                          <span className="flex items-center gap-1 text-[11px] text-slate-400 px-2 py-0.5 bg-slate-950 border border-slate-800 rounded-md">
                            <User className="w-3 h-3 text-slate-500" />
                            {bug.reportedBy}
                          </span>
                        )}

                        {/* Target Page URL */}
                        <a
                          href={bug.url}
                          target="_blank"
                          rel="noreferrer"
                          className="flex items-center gap-1 text-xs text-indigo-400 hover:text-indigo-300 font-mono underline ml-1 truncate max-w-xs"
                          title={bug.url}
                        >
                          {(() => {
                            try {
                              return new URL(bug.url).pathname + new URL(bug.url).search;
                            } catch {
                              return bug.url;
                            }
                          })()}
                          <ExternalLink className="w-3 h-3 shrink-0" />
                        </a>
                      </div>

                      <h3 className="text-base font-semibold text-slate-100">{bug.title}</h3>
                      <p className="text-xs md:text-sm text-slate-300 leading-relaxed">{bug.description}</p>

                      {/* Device & Error Pills */}
                      <div className="flex flex-wrap items-center gap-2 pt-1">
                        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 bg-slate-950 border border-slate-800 text-[11px] text-slate-400 rounded-lg">
                          <Monitor className="w-3 h-3 text-slate-500" />
                          Screen: {bug.deviceInfo?.screenResolution || 'Unknown'} (Viewport: {bug.deviceInfo?.windowSize || 'Unknown'})
                        </span>

                        {bug.deviceInfo?.userAgent && (
                          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 bg-slate-950 border border-slate-800 text-[11px] text-slate-400 rounded-lg font-mono truncate max-w-sm">
                            {bug.deviceInfo.userAgent}
                          </span>
                        )}

                        {hasErrors ? (
                          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 bg-red-950/40 border border-red-800/40 text-[11px] text-red-400 rounded-lg font-medium">
                            <Terminal className="w-3 h-3 text-red-400" />
                            {bug.consoleErrors.length} Captured Errors
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 bg-emerald-950/40 border border-emerald-800/40 text-[11px] text-emerald-400 rounded-lg">
                            <CheckCircle2 className="w-3 h-3 text-emerald-400" />
                            No Console Exceptions
                          </span>
                        )}
                      </div>
                    </div>

                    {/* Right: Screenshot preview, Status selector & Actions */}
                    <div className="flex items-center gap-3 shrink-0">
                      {bug.screenshotBase64 && (
                        <div
                          onClick={() => setActiveScreenshot(bug.screenshotBase64!)}
                          className="group relative w-24 h-16 rounded-xl overflow-hidden border border-slate-700 bg-black cursor-pointer hover:border-red-500 transition shadow"
                          title="Click to zoom visual snapshot"
                        >
                          <img
                            src={bug.screenshotBase64}
                            alt="Bug snapshot"
                            className="w-full h-full object-cover group-hover:scale-105 transition"
                          />
                          <div className="absolute inset-0 flex items-center justify-center opacity-0 group-hover:opacity-100 bg-black/60 transition">
                            <Maximize2 className="w-4 h-4 text-white" />
                          </div>
                        </div>
                      )}

                      <div className="flex flex-col gap-2">
                        {/* Status Dropdown */}
                        <select
                          value={bug.status}
                          onChange={(e) => handleStatusChange(bug.id, e.target.value as BugStatus)}
                          className={`px-3 py-1.5 text-xs font-bold rounded-xl border focus:outline-none transition cursor-pointer ${
                            bug.status === 'RESOLVED'
                              ? 'bg-emerald-950/40 text-emerald-400 border-emerald-800/50'
                              : bug.status === 'IN_PROGRESS'
                              ? 'bg-amber-950/40 text-amber-400 border-amber-800/50'
                              : 'bg-red-950/40 text-red-400 border-red-800/50'
                          }`}
                        >
                          <option value="OPEN">OPEN</option>
                          <option value="IN_PROGRESS">IN PROGRESS</option>
                          <option value="RESOLVED">RESOLVED</option>
                        </select>

                        <div className="flex items-center gap-1.5">
                          <button
                            onClick={() => setExpandedBugId(isExpanded ? null : bug.id)}
                            className="flex items-center justify-center gap-1 text-xs text-slate-300 hover:text-white px-2.5 py-1 rounded-lg bg-slate-800/60 hover:bg-slate-800 transition cursor-pointer flex-1"
                          >
                            <span>{isExpanded ? 'Hide' : 'Trace'}</span>
                            {isExpanded ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
                          </button>

                          {canAccessModule(currentUser, 'DeleteBugs') && (
                            <button
                              onClick={() => handleDeleteBug(bug.id)}
                              className="p-1.5 text-slate-500 hover:text-red-400 rounded-lg hover:bg-red-500/10 transition cursor-pointer"
                              title="Delete bug record"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      </div>
                    </div>
                  </div>
                </div>

                {/* Expanded Telemetry Drawer */}
                {isExpanded && (
                  <div className="border-t border-slate-800 bg-slate-950 p-6 space-y-4 animate-in fade-in">
                    {/* Route Flow */}
                    {bug.routeHistory && bug.routeHistory.length > 0 && (
                      <div>
                        <h4 className="text-xs uppercase font-semibold text-slate-400 tracking-wider mb-2 flex items-center gap-1.5">
                          <Layers className="w-3.5 h-3.5 text-indigo-400" />
                          Route Breadcrumbs Prior to Issue
                        </h4>
                        <div className="flex flex-wrap items-center gap-2">
                          {bug.routeHistory.map((route, i) => (
                            <React.Fragment key={i}>
                              <span className="px-2.5 py-1 bg-slate-900 border border-slate-800 text-xs font-mono text-slate-300 rounded-lg">
                                {route}
                              </span>
                              {i < bug.routeHistory.length - 1 && (
                                <ArrowRight className="w-3 h-3 text-slate-600" />
                              )}
                            </React.Fragment>
                          ))}
                        </div>
                      </div>
                    )}

                    {/* Console Stack Traces */}
                    <div>
                      <h4 className="text-xs uppercase font-semibold text-slate-400 tracking-wider mb-2 flex items-center gap-1.5">
                        <Terminal className="w-3.5 h-3.5 text-red-400" />
                        Captured Console Exceptions ({bug.consoleErrors?.length || 0})
                      </h4>
                      {bug.consoleErrors && bug.consoleErrors.length > 0 ? (
                        <div className="space-y-2">
                          {bug.consoleErrors.map((err, idx) => (
                            <div
                              key={idx}
                              className="p-3 bg-red-950/20 border border-red-900/40 rounded-xl text-xs font-mono text-red-300 space-y-1"
                            >
                              <div className="font-semibold text-red-400 flex items-center justify-between">
                                <span>[{err.type.toUpperCase()}] {err.message}</span>
                                <span className="text-slate-500 text-[10px]">
                                  {formatTimeOnly(err.timestamp)}
                                </span>
                              </div>
                              {err.stack && (
                                <pre className="text-slate-400 text-[11px] whitespace-pre-wrap overflow-x-auto max-h-48 pt-1">
                                  {err.stack}
                                </pre>
                              )}
                            </div>
                          ))}
                        </div>
                      ) : (
                        <p className="text-xs text-slate-500 italic">
                          No errors were intercepted during this session.
                        </p>
                      )}
                    </div>
                  </div>
                )}
              </div>
            );
          })
        )}
      </div>

      {/* High-Resolution Screenshot Lightbox Modal */}
      {activeScreenshot && (
        <div
          onClick={() => setActiveScreenshot(null)}
          className="fixed inset-0 z-[11000] flex items-center justify-center bg-black/90 p-4 backdrop-blur-sm animate-in fade-in"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="relative max-w-6xl max-h-[90vh] bg-slate-900 border border-slate-800 rounded-2xl overflow-hidden flex flex-col shadow-2xl"
          >
            <div className="flex items-center justify-between px-5 py-3 bg-slate-950 border-b border-slate-800">
              <span className="text-xs font-mono text-slate-300">DOM State Snapshot View</span>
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
