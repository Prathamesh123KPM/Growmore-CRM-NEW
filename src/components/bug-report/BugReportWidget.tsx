import React, { useState, useEffect } from 'react';
import { 
  Bug, 
  X, 
  Camera, 
  Send, 
  Loader2, 
  AlertCircle, 
  CheckCircle2, 
  Terminal, 
  Monitor, 
  Layers,
  ChevronLeft,
  ChevronRight
} from 'lucide-react';
import { telemetry } from '../../services/telemetry';
import { BugReportPayload, BugSeverity, BugRecord } from '../../types/bugs';
import { syncBugToFirebase } from '../../services/bugSync';
import { kpmTracker } from '../../services/kpmErrorTracker';

interface BugReportWidgetProps {
  currentUser?: {
    id: string;
    name: string;
    role?: string;
  };
}

export const BugReportWidget: React.FC<BugReportWidgetProps> = ({ currentUser }) => {
  const [isOpen, setIsOpen] = useState(false);
  const [isCapturing, setIsCapturing] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isSuccess, setIsSuccess] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [severity, setSeverity] = useState<BugSeverity>('medium');
  const [screenshot, setScreenshot] = useState<string | null>(null);

  // Automatically hide side edge tab whenever any modal, dialog, or overlay is open
  const [hasModalOpen, setHasModalOpen] = useState(false);

  // Side edge tab collapsible & visibility state
  const [isTabCollapsed, setIsTabCollapsed] = useState<boolean>(() => {
    try {
      return localStorage.getItem('growmore_edge_bug_tab_collapsed') !== 'false';
    } catch {
      return true;
    }
  });

  const [isTabHidden, setIsTabHidden] = useState<boolean>(() => {
    try {
      return localStorage.getItem('growmore_edge_bug_tab_hidden') === 'true';
    } catch {
      return false;
    }
  });

  // Global event listener: opens widget from Profile/Help menu or header button
  useEffect(() => {
    const handleGlobalOpen = () => {
      handleOpenWidget();
    };
    const handleToggleTab = (e: any) => {
      if (typeof e.detail?.hidden === 'boolean') {
        setIsTabHidden(e.detail.hidden);
        try { localStorage.setItem('growmore_edge_bug_tab_hidden', String(e.detail.hidden)); } catch {}
      } else {
        setIsTabHidden(prev => {
          const next = !prev;
          try { localStorage.setItem('growmore_edge_bug_tab_hidden', String(next)); } catch {}
          return next;
        });
      }
    };

    window.addEventListener('open_bug_reporter', handleGlobalOpen);
    window.addEventListener('toggle_edge_bug_tab', handleToggleTab);

    return () => {
      window.removeEventListener('open_bug_reporter', handleGlobalOpen);
      window.removeEventListener('toggle_edge_bug_tab', handleToggleTab);
    };
  }, []);

  // Listen for Escape key to close modal
  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setIsOpen(false);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen]);

  const toggleTabCollapse = (e: React.MouseEvent) => {
    e.stopPropagation();
    setIsTabCollapsed(prev => {
      const next = !prev;
      try { localStorage.setItem('growmore_edge_bug_tab_collapsed', String(next)); } catch {}
      return next;
    });
  };

  const handleHideTab = (e: React.MouseEvent) => {
    e.stopPropagation();
    setIsTabHidden(true);
    try { localStorage.setItem('growmore_edge_bug_tab_hidden', 'true'); } catch {}
  };

  // Open modal and capture current DOM view
  const handleOpenWidget = async () => {
    setIsOpen(true);
    setIsSuccess(false);
    setErrorMsg(null);
    await captureScreen();
  };

  const captureScreen = async () => {
    setIsCapturing(true);
    try {
      // Bulletproof capture for live domains:
      // useCORS=true allows cross-domain images with CORS headers, allowTaint=false avoids tainted canvas security error
      const { default: html2canvas } = await import('html2canvas');
      const canvas = await html2canvas(document.body, {
        logging: false,
        useCORS: true,
        allowTaint: false,
        scale: Math.min(window.devicePixelRatio || 1, 1.2), // Lightweight & sharp
        ignoreElements: (element) => element.getAttribute('data-html2canvas-ignore') === 'true',
      });
      // Convert to compressed JPEG data URL to keep payload size lightweight (~100KB)
      const dataUrl = canvas.toDataURL('image/jpeg', 0.65);
      setScreenshot(dataUrl);
    } catch (err) {
      console.warn('[Telemetry] Screenshot capture notice on live domain:', err);
    } finally {
      setIsCapturing(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !description.trim()) {
      setErrorMsg('Please enter both a title and description.');
      return;
    }

    setIsSubmitting(true);
    setErrorMsg(null);

    const snapshot = telemetry.getSnapshot();

    const payload: BugReportPayload = {
      title: title.trim(),
      description: description.trim(),
      severity,
      timestamp: new Date().toISOString(),
      url: snapshot.url,
      routeHistory: snapshot.routeHistory,
      deviceInfo: snapshot.deviceInfo,
      consoleErrors: snapshot.consoleErrors,
      screenshotBase64: screenshot || undefined,
      reportedBy: currentUser ? `${currentUser.name} (${currentUser.role || 'Staff'})` : 'Anonymous Tester',
    };

    // Always back up locally in case of offline testing or server reload
    const localBug = {
      ...payload,
      id: `bug_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`,
      status: 'OPEN',
      createdAt: payload.timestamp,
      updatedAt: payload.timestamp,
    };

    // 1. Ingest into KPM Developer Dashboard so it immediately displays at /kpm
    try {
      kpmTracker.captureBugReport(localBug as any);
    } catch (e) {
      console.warn('Could not forward bug to KPM tracker:', e);
    }

    // 2. Sync directly to Cloud Firestore (Real-time live multi-user sync on any live domain)
    syncBugToFirebase(localBug as BugRecord).catch((err) => {
      console.warn('Firebase bug sync warning:', err);
    });

    try {
      const saved = localStorage.getItem('growmore_telemetry_bugs_v1');
      const list = saved ? JSON.parse(saved) : [];
      list.unshift(localBug);
      localStorage.setItem('growmore_telemetry_bugs_v1', JSON.stringify(list));
    } catch {
      // Ignore quota errors if storage full
    }

    try {
      const response = await fetch('/api/bugs', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });

      if (!response.ok) {
        console.warn('API returned non-200, local copy preserved.');
      }

      setIsSuccess(true);
      setTitle('');
      setDescription('');
      setTimeout(() => {
        setIsOpen(false);
        setIsSuccess(false);
      }, 1600);
    } catch (err: any) {
      // Even if network fails, local copy is saved
      setIsSuccess(true);
      setTitle('');
      setDescription('');
      setTimeout(() => {
        setIsOpen(false);
        setIsSuccess(false);
      }, 1600);
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <>
      {/* Small Collapsible Side Edge Tab: Docked to right edge, never sits over content */}
      {!isTabHidden && (
        <aside 
          aria-label="Bug Reporter Tab"
          data-bug-reporter="true"
          data-html2canvas-ignore="true" 
          className={`fixed top-1/2 -translate-y-1/2 right-0 z-40 transition-all duration-300 ease-out hidden sm:block ${
            hasModalOpen || isOpen
              ? 'opacity-0 pointer-events-none translate-x-full' 
              : 'opacity-100 pointer-events-auto translate-x-0'
          }`}
        >
          {isTabCollapsed ? (
            /* Collapsed State: Slim, elegant vertical edge tab */
            <div
              className="group relative flex flex-col items-center justify-between h-28 w-8 py-2.5 bg-slate-900/90 hover:bg-slate-800 border-l border-t border-b border-slate-700/50 rounded-l-2xl shadow-[-4px_0_18px_rgba(15,23,42,0.25)] backdrop-blur-md transition-all duration-200 cursor-pointer select-none"
              title="Feedback & Diagnostics"
              onClick={handleOpenWidget}
            >
              {/* Expand Handle Chevron */}
              <button
                type="button"
                onClick={toggleTabCollapse}
                className="p-0.5 text-slate-400 hover:text-white rounded transition-colors cursor-pointer"
                title="Expand tab"
              >
                <ChevronLeft className="w-3.5 h-3.5 text-slate-400 group-hover:text-indigo-400 group-hover:-translate-x-0.5 transition-transform" />
              </button>

              {/* Bug Icon with Live Indicator */}
              <div className="relative my-1 text-slate-400 group-hover:text-indigo-400 group-hover:scale-110 transition-transform">
                <Bug className="w-4 h-4" />
                <span className="absolute -top-0.5 -right-0.5 flex h-1.5 w-1.5">
                  <span className="relative inline-flex rounded-full h-1.5 w-1.5 bg-indigo-500"></span>
                </span>
              </div>

              {/* Vertical Text */}
              <span className="text-[9px] font-bold tracking-widest text-slate-400 group-hover:text-indigo-200 uppercase [writing-mode:vertical-rl] rotate-180 transition-colors">
                SUPPORT
              </span>
            </div>
          ) : (
            /* Expanded State: Docked edge pill with full controls */
            <div className="flex items-center gap-1.5 p-1.5 bg-slate-900/95 border-l border-t border-b border-slate-700/60 rounded-l-2xl shadow-[-6px_0_24px_rgba(15,23,42,0.3)] backdrop-blur-md select-none animate-in slide-in-from-right duration-200">
              <button
                type="button"
                onClick={handleOpenWidget}
                className="flex items-center gap-2 px-3 py-2 bg-slate-800 hover:bg-slate-700 text-white font-medium rounded-xl shadow-xs transition-all cursor-pointer group active:scale-95 border border-slate-600/50"
                title="Send Feedback & Diagnostics"
              >
                <Bug className="w-4 h-4 text-indigo-400 group-hover:rotate-6 transition-transform" />
                <span className="text-xs font-bold tracking-wide">Feedback</span>
              </button>

              <div className="flex flex-col gap-1 pl-0.5 pr-1">
                {/* Collapse button */}
                <button
                  type="button"
                  onClick={toggleTabCollapse}
                  className="p-1 text-slate-400 hover:text-slate-200 rounded-lg hover:bg-slate-800/60 transition-colors cursor-pointer"
                  title="Collapse to edge tab"
                >
                  <ChevronRight className="w-3.5 h-3.5" />
                </button>
                {/* Hide button */}
                <button
                  type="button"
                  onClick={handleHideTab}
                  className="p-1 text-slate-500 hover:text-rose-400 rounded-lg hover:bg-slate-800/60 transition-colors cursor-pointer"
                  title="Hide edge tab (Always available in top Profile/Help menu)"
                >
                  <X className="w-3 h-3" />
                </button>
              </div>
            </div>
          )}
        </aside>
      )}

      {/* Modal Dialog: Also excluded from screenshot via data-html2canvas-ignore */}
      {isOpen && (
        <div
          data-html2canvas-ignore="true"
          className="fixed inset-0 z-[10000] flex items-center justify-center bg-black/70 backdrop-blur-sm p-4 animate-in fade-in duration-200"
        >
          <div className="bg-slate-900 border border-slate-800 rounded-2xl w-full max-w-lg shadow-2xl overflow-hidden flex flex-col text-slate-100">
            {/* Header */}
            <div className="flex items-center justify-between px-6 py-4 border-b border-slate-800 bg-slate-950/70">
              <div className="flex items-center gap-3">
                <div className="p-2 bg-red-500/10 border border-red-500/20 rounded-xl text-red-400">
                  <Bug className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="font-semibold text-sm text-slate-100">Report an Issue</h3>
                  <p className="text-xs text-slate-400">DOM screenshot and telemetry are captured automatically</p>
                </div>
              </div>
              <button
                onClick={() => setIsOpen(false)}
                className="p-1.5 text-slate-400 hover:text-white rounded-lg hover:bg-slate-800 transition"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Modal Body */}
            {isSuccess ? (
              <div className="p-10 flex flex-col items-center justify-center text-center space-y-3">
                <div className="w-14 h-14 bg-emerald-500/20 border border-emerald-500/30 rounded-full flex items-center justify-center text-emerald-400">
                  <CheckCircle2 className="w-8 h-8" />
                </div>
                <h4 className="text-lg font-semibold text-white">Bug Report Submitted!</h4>
                <p className="text-xs text-slate-400 max-w-xs">
                  Your issue has been logged with visual state, route history, and recent console stack traces.
                </p>
              </div>
            ) : (
              <form onSubmit={handleSubmit} className="p-6 space-y-4">
                {errorMsg && (
                  <div className="flex items-center gap-2 p-3 bg-red-500/15 border border-red-500/30 text-red-400 text-xs rounded-xl">
                    <AlertCircle className="w-4 h-4 shrink-0" />
                    <span>{errorMsg}</span>
                  </div>
                )}

                {/* Title */}
                <div>
                  <label className="block text-xs font-semibold text-slate-300 uppercase tracking-wider mb-1.5">
                    Issue Title <span className="text-red-400">*</span>
                  </label>
                  <input
                    type="text"
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    placeholder="e.g. Lead status selector does not save"
                    className="w-full px-3.5 py-2.5 bg-slate-950 border border-slate-800 rounded-xl text-sm text-slate-100 placeholder-slate-500 focus:outline-none focus:border-red-500 focus:ring-1 focus:ring-red-500 transition"
                    required
                  />
                </div>

                {/* Severity & Context */}
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-slate-300 uppercase tracking-wider mb-1.5">
                      Severity
                    </label>
                    <select
                      value={severity}
                      onChange={(e) => setSeverity(e.target.value as BugSeverity)}
                      className="w-full px-3.5 py-2.5 bg-slate-950 border border-slate-800 rounded-xl text-xs text-slate-200 focus:outline-none focus:border-red-500 transition"
                    >
                      <option value="low">Low (Cosmetic/Typo)</option>
                      <option value="medium">Medium (Incorrect behavior)</option>
                      <option value="high">High (Feature blocking)</option>
                      <option value="critical">Critical (Crash/System failure)</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-300 uppercase tracking-wider mb-1.5">
                      Active URL
                    </label>
                    <div className="px-3.5 py-2.5 bg-slate-950/70 border border-slate-800 rounded-xl text-xs text-slate-400 truncate font-mono">
                      {window.location.pathname || '/'}
                    </div>
                  </div>
                </div>

                {/* Description */}
                <div>
                  <label className="block text-xs font-semibold text-slate-300 uppercase tracking-wider mb-1.5">
                    Description <span className="text-red-400">*</span>
                  </label>
                  <textarea
                    rows={3}
                    value={description}
                    onChange={(e) => setDescription(e.target.value)}
                    placeholder="Brief 1-2 sentence description of what you were doing and what went wrong..."
                    className="w-full px-3.5 py-2.5 bg-slate-950 border border-slate-800 rounded-xl text-sm text-slate-100 placeholder-slate-500 focus:outline-none focus:border-red-500 focus:ring-1 focus:ring-red-500 transition resize-none"
                    required
                  />
                </div>

                {/* Auto Telemetry Card */}
                <div className="p-3.5 bg-slate-950/90 border border-slate-800/80 rounded-xl space-y-2.5">
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-slate-400 font-medium flex items-center gap-1.5">
                      <Layers className="w-3.5 h-3.5 text-indigo-400" />
                      Visual Snapshot & Telemetry
                    </span>
                    <button
                      type="button"
                      onClick={captureScreen}
                      disabled={isCapturing}
                      className="text-xs text-indigo-400 hover:text-indigo-300 flex items-center gap-1 font-medium transition cursor-pointer disabled:opacity-50"
                    >
                      <Camera className="w-3.5 h-3.5" />
                      Retake
                    </button>
                  </div>

                  <div className="flex items-center gap-3">
                    <div className="relative w-28 h-16 bg-slate-900 border border-slate-800 rounded-lg overflow-hidden flex items-center justify-center shrink-0">
                      {isCapturing ? (
                        <Loader2 className="w-5 h-5 animate-spin text-slate-400" />
                      ) : screenshot ? (
                        <img src={screenshot} alt="Visual snapshot" className="w-full h-full object-cover" />
                      ) : (
                        <span className="text-[10px] text-slate-500">No Snapshot</span>
                      )}
                    </div>

                    <div className="text-[11px] text-slate-400 space-y-1 leading-tight flex-1">
                      <div className="flex items-center gap-1">
                        <Monitor className="w-3 h-3 text-slate-500" />
                        <span className="text-slate-300 font-mono">{window.innerWidth}×{window.innerHeight}</span>
                      </div>
                      <div className="flex items-center gap-1">
                        <Terminal className="w-3 h-3 text-slate-500" />
                        <span>Recent Errors:</span>
                        <strong className={telemetry.getSnapshot().consoleErrors.length > 0 ? 'text-amber-400' : 'text-emerald-400'}>
                          {telemetry.getSnapshot().consoleErrors.length} detected
                        </strong>
                      </div>
                    </div>
                  </div>
                </div>

                {/* Footer Buttons */}
                <div className="flex items-center justify-end gap-3 pt-2">
                  <button
                    type="button"
                    onClick={() => setIsOpen(false)}
                    className="px-4 py-2 text-xs font-semibold text-slate-400 hover:text-white rounded-xl hover:bg-slate-800 transition cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={isSubmitting || isCapturing}
                    className="flex items-center gap-2 px-5 py-2.5 bg-gradient-to-r from-red-600 to-rose-600 hover:from-red-500 hover:to-rose-500 disabled:opacity-50 text-white text-xs font-bold rounded-xl shadow-md transition cursor-pointer active:scale-95"
                  >
                    {isSubmitting ? (
                      <>
                        <Loader2 className="w-4 h-4 animate-spin" />
                        Submitting...
                      </>
                    ) : (
                      <>
                        <Send className="w-4 h-4" />
                        Submit Report
                      </>
                    )}
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}
    </>
  );
};
