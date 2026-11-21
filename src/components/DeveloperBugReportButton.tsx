import React, { useState } from 'react';
import { Bug, X, Send, CheckCircle, Terminal } from 'lucide-react';
import { kpmTracker, KpmErrorType, KpmSeverity } from '../services/kpmErrorTracker';

import { isDemoModeAllowed } from '../utils/envUtils';
import { formatTimeOnly } from '../utils/formatUtils';

interface DeveloperBugReportButtonProps {
  currentUser?: {
    id: string;
    name: string;
    role: string;
    branch?: string;
  };
  currentView?: string;
}

export const DeveloperBugReportButton: React.FC<DeveloperBugReportButtonProps> = ({
  currentUser,
  currentView = 'dashboard'
}) => {
  const [isOpen, setIsOpen] = useState(false);
  const [isSuccess, setIsSuccess] = useState(false);

  // Form State
  const [title, setTitle] = useState('');
  const [module, setModule] = useState(currentView.charAt(0).toUpperCase() + currentView.slice(1));
  const [route, setRoute] = useState(window.location.search || window.location.pathname || `?view=${currentView}`);
  const [description, setDescription] = useState('');
  const [stepsToReproduce, setStepsToReproduce] = useState('');
  const [expectedResult, setExpectedResult] = useState('');
  const [actualResult, setActualResult] = useState('');
  const [severity, setSeverity] = useState<KpmSeverity>('medium');
  const [errorType, setErrorType] = useState<KpmErrorType>('ui');
  const [screenshotUrl, setScreenshotUrl] = useState('');
  const [developerNotes, setDeveloperNotes] = useState('');

  // Developer / Admin check & Environment check
  const isDevOrAdmin =
    currentUser?.role === 'Super Admin' ||
    currentUser?.id === 'emp_1' ||
    currentUser?.name?.toLowerCase().includes('sandeep') ||
    currentUser?.role?.toLowerCase().includes('dev') ||
    currentUser?.role?.toLowerCase().includes('admin');

  if (!isDevOrAdmin || !isDemoModeAllowed()) {
    return null;
  }

  const handleOpen = () => {
    const activeRoute = window.location.search || window.location.pathname || `?view=${currentView}`;
    setRoute(activeRoute);
    setModule(currentView.charAt(0).toUpperCase() + currentView.slice(1));
    setIsSuccess(false);
    setIsOpen(true);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !description.trim()) return;

    kpmTracker.reportManualBug({
      title,
      module,
      route,
      description,
      stepsToReproduce,
      expectedResult,
      actualResult,
      severity,
      errorType,
      screenshotUrl: screenshotUrl.trim() || undefined,
      developerNotes: developerNotes.trim() || undefined,
      reporterName: currentUser?.name || 'Developer',
      reporterRole: currentUser?.role || 'Super Admin'
    });

    setIsSuccess(true);
    setTimeout(() => {
      setIsSuccess(false);
      setIsOpen(false);
      // Reset form
      setTitle('');
      setDescription('');
      setStepsToReproduce('');
      setExpectedResult('');
      setActualResult('');
      setScreenshotUrl('');
      setDeveloperNotes('');
    }, 1400);
  };

  return (
    <>
      {/* Floating Developer Bug Button */}
      <button
        onClick={handleOpen}
        title="🐞 Report Developer Bug (KPM)"
        className="fixed bottom-6 right-6 z-50 flex items-center gap-2 px-3.5 py-2.5 bg-slate-900/90 hover:bg-slate-950 text-amber-400 hover:text-amber-300 font-medium text-xs rounded-full shadow-2xl border border-amber-500/30 backdrop-blur-md transition-all transform hover:scale-105 active:scale-95 group"
      >
        <span className="text-base group-hover:rotate-12 transition-transform duration-300">🐞</span>
        <span className="hidden sm:inline font-semibold tracking-wide">Report Bug</span>
        <span className="px-1.5 py-0.5 text-[10px] bg-amber-500/20 text-amber-300 rounded-md font-mono uppercase">
          KPM
        </span>
      </button>

      {/* Modal Dialog */}
      {isOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/70 backdrop-blur-sm animate-fadeIn">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl w-full max-w-2xl max-h-[90vh] shadow-2xl flex flex-col overflow-hidden">
            {/* Header */}
            <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between bg-slate-50/50 dark:bg-slate-900/50">
              <div className="flex items-center gap-3">
                <div className="w-9 h-9 rounded-xl bg-amber-500/10 text-amber-500 flex items-center justify-center">
                  <Bug className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
                    Report Bug to KPM
                    <span className="text-[10px] uppercase font-mono px-2 py-0.5 rounded-full bg-indigo-100 dark:bg-indigo-900/50 text-indigo-600 dark:text-indigo-400">
                      Telemetry
                    </span>
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Capturing current route, user role, and browser diagnostics
                  </p>
                </div>
              </div>
              <button
                onClick={() => setIsOpen(false)}
                className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 p-1 rounded-lg"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Content Form */}
            <form onSubmit={handleSubmit} className="p-6 overflow-y-auto space-y-4 text-xs">
              {isSuccess ? (
                <div className="py-12 text-center space-y-3">
                  <CheckCircle className="w-12 h-12 text-emerald-500 mx-auto animate-bounce" />
                  <h4 className="text-base font-bold text-slate-900 dark:text-white">Bug Logged to KPM Dashboard!</h4>
                  <p className="text-xs text-slate-500">Your report has been stored and indexed for developer resolution.</p>
                </div>
              ) : (
                <>
                  {/* System Context Badges */}
                  <div className="p-3 bg-slate-50 dark:bg-slate-950/60 rounded-xl border border-slate-200/80 dark:border-slate-800 flex flex-wrap items-center gap-2 text-slate-600 dark:text-slate-400">
                    <span className="font-semibold text-slate-700 dark:text-slate-300">Auto Context:</span>
                    <span className="font-mono bg-white dark:bg-slate-900 px-2 py-0.5 rounded border border-slate-200 dark:border-slate-800">
                      Route: {route}
                    </span>
                    <span className="bg-white dark:bg-slate-900 px-2 py-0.5 rounded border border-slate-200 dark:border-slate-800">
                      User: {currentUser?.name} ({currentUser?.role})
                    </span>
                    <span className="bg-white dark:bg-slate-900 px-2 py-0.5 rounded border border-slate-200 dark:border-slate-800">
                      Time: {formatTimeOnly(new Date())}
                    </span>
                  </div>

                  {/* Title & Module */}
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                    <div className="md:col-span-2">
                      <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">
                        Bug Title *
                      </label>
                      <input
                        type="text"
                        required
                        placeholder="e.g. Lead status does not update on click"
                        value={title}
                        onChange={(e) => setTitle(e.target.value)}
                        className="w-full px-3 py-2 bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-amber-500"
                      />
                    </div>
                    <div>
                      <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">
                        Module *
                      </label>
                      <select
                        value={module}
                        onChange={(e) => setModule(e.target.value)}
                        className="w-full px-3 py-2 bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-amber-500"
                      >
                        <option value="Leads">Leads</option>
                        <option value="Bookings">Bookings</option>
                        <option value="Dashboard">Dashboard</option>
                        <option value="Targets">Targets</option>
                        <option value="Incentives">Incentives</option>
                        <option value="Employees">Employees</option>
                        <option value="Authentication">Authentication</option>
                        <option value="Settings">Settings</option>
                        <option value="Reports">Reports</option>
                      </select>
                    </div>
                  </div>

                  {/* Severity & Type */}
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">
                        Severity
                      </label>
                      <select
                        value={severity}
                        onChange={(e) => setSeverity(e.target.value as KpmSeverity)}
                        className="w-full px-3 py-2 bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-amber-500"
                      >
                        <option value="critical">Critical (Blocking work)</option>
                        <option value="high">High (Major flaw)</option>
                        <option value="medium">Medium (Standard bug)</option>
                        <option value="low">Low (Minor / UI tweak)</option>
                      </select>
                    </div>
                    <div>
                      <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">
                        Error Type
                      </label>
                      <select
                        value={errorType}
                        onChange={(e) => setErrorType(e.target.value as KpmErrorType)}
                        className="w-full px-3 py-2 bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-amber-500"
                      >
                        <option value="ui">UI / Button Action</option>
                        <option value="js">JavaScript / React Error</option>
                        <option value="api">API / Backend</option>
                        <option value="supabase">Supabase / Database</option>
                        <option value="auth">Auth / Permissions</option>
                        <option value="form">Form Submission Failure</option>
                        <option value="network">Network Connection</option>
                      </select>
                    </div>
                  </div>

                  {/* Description */}
                  <div>
                    <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">
                      Description *
                    </label>
                    <textarea
                      required
                      rows={2}
                      placeholder="Detailed explanation of what failed..."
                      value={description}
                      onChange={(e) => setDescription(e.target.value)}
                      className="w-full px-3 py-2 bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-amber-500"
                    />
                  </div>

                  {/* Steps to Reproduce */}
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                    <div>
                      <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">
                        Steps to Reproduce
                      </label>
                      <textarea
                        rows={2}
                        placeholder="1. Go to Leads...&#10;2. Click on Status dropdown..."
                        value={stepsToReproduce}
                        onChange={(e) => setStepsToReproduce(e.target.value)}
                        className="w-full px-3 py-2 bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-amber-500"
                      />
                    </div>
                    <div>
                      <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">
                        Expected vs Actual Result
                      </label>
                      <textarea
                        rows={2}
                        placeholder="Expected: Status updates to Converted&#10;Actual: Spinner freezes"
                        value={expectedResult ? `${expectedResult}\n${actualResult}` : ''}
                        onChange={(e) => {
                          const parts = e.target.value.split('\n');
                          setExpectedResult(parts[0] || '');
                          setActualResult(parts.slice(1).join('\n') || '');
                        }}
                        className="w-full px-3 py-2 bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-amber-500"
                      />
                    </div>
                  </div>

                  {/* Screenshot & Notes */}
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                    <div>
                      <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">
                        Screenshot URL / Asset Link (Optional)
                      </label>
                      <input
                        type="url"
                        placeholder="https://..."
                        value={screenshotUrl}
                        onChange={(e) => setScreenshotUrl(e.target.value)}
                        className="w-full px-3 py-2 bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-amber-500"
                      />
                    </div>
                    <div>
                      <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">
                        Developer Notes (Internal)
                      </label>
                      <input
                        type="text"
                        placeholder="e.g. Likely caused by missing branchId check"
                        value={developerNotes}
                        onChange={(e) => setDeveloperNotes(e.target.value)}
                        className="w-full px-3 py-2 bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-amber-500"
                      />
                    </div>
                  </div>
                </>
              )}

              {/* Footer */}
              {!isSuccess && (
                <div className="pt-3 border-t border-slate-200 dark:border-slate-800 flex items-center justify-between">
                  <a
                    href="/kpm"
                    onClick={(e) => {
                      e.preventDefault();
                      setIsOpen(false);
                      window.history.pushState({}, '', '/kpm');
                      window.dispatchEvent(new PopStateEvent('popstate'));
                    }}
                    className="inline-flex items-center gap-1.5 text-xs text-indigo-600 dark:text-indigo-400 hover:underline"
                  >
                    <Terminal className="w-3.5 h-3.5" />
                    Open KPM Developer Dashboard
                  </a>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setIsOpen(false)}
                      className="px-4 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 font-medium transition-colors"
                    >
                      Cancel
                    </button>
                    <button
                      type="submit"
                      className="inline-flex items-center gap-2 px-5 py-2 rounded-xl bg-amber-500 hover:bg-amber-600 text-slate-950 font-semibold shadow-md transition-colors"
                    >
                      <Send className="w-3.5 h-3.5" />
                      Submit Bug
                    </button>
                  </div>
                </div>
              )}
            </form>
          </div>
        </div>
      )}
    </>
  );
};
