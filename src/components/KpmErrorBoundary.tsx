import React, { Component, ErrorInfo, ReactNode } from 'react';
import { kpmTracker } from '../services/kpmErrorTracker';
import { RefreshCw } from 'lucide-react';

interface Props {
  children: ReactNode;
  fallbackModuleName?: string;
}

interface State {
  hasError: boolean;
  error: Error | null;
  errorInfo: ErrorInfo | null;
  retryCount: number;
}

export class KpmErrorBoundary extends Component<Props, State> {
  public state: State = {
    hasError: false,
    error: null,
    errorInfo: null,
    retryCount: 0,
  };

  private retryTimeout: any = null;
  private hmrCleanup: (() => void) | null = null;

  public static getDerivedStateFromError(error: Error): Partial<State> {
    return { hasError: true, error, errorInfo: null };
  }

  public componentDidMount() {
    // Auto-recover immediately whenever Vite pushes an HMR update
    if (import.meta.hot) {
      const handleHmr = () => {
        if (this.state.hasError) {
          this.setState({ hasError: false, error: null, errorInfo: null, retryCount: 0 });
        }
      };
      import.meta.hot.on('vite:beforeUpdate', handleHmr);
      import.meta.hot.on('vite:afterUpdate', handleHmr);
      this.hmrCleanup = () => {
        try {
          import.meta.hot?.off?.('vite:beforeUpdate', handleHmr);
          import.meta.hot?.off?.('vite:afterUpdate', handleHmr);
        } catch {}
      };
    }
  }

  public componentWillUnmount() {
    if (this.retryTimeout) clearTimeout(this.retryTimeout);
    if (this.hmrCleanup) this.hmrCleanup();
  }

  public componentDidUpdate(prevProps: Props) {
    // If route, module or children change, automatically attempt recovery
    if (this.state.hasError && (prevProps.fallbackModuleName !== this.props.fallbackModuleName || prevProps.children !== this.props.children)) {
      this.setState({ hasError: false, error: null, errorInfo: null, retryCount: 0 });
    }
  }

  public componentDidCatch(error: Error, errorInfo: ErrorInfo) {
    this.setState({ errorInfo });
    const currentRoute = window.location.search || window.location.pathname;
    console.error(`[KpmErrorBoundary] Caught error in ${this.props.fallbackModuleName || 'module'}:`, error);

    // Report to KPM in the background
    kpmTracker.captureError({
      title: `React Component Crash: ${error.name || 'Error'}`,
      description: error.message || 'React component tree threw an unhandled exception during rendering.',
      module: this.props.fallbackModuleName || 'UI Engine',
      route: currentRoute,
      errorType: 'ui',
      severity: 'critical',
      errorMessage: error.message,
      stackTrace: error.stack || errorInfo.componentStack || '',
    });

    // Auto-heal corrupted lead storage if bookingApprovalStatus, deleteField sentinels or non-string fields caused the crash
    try {
      const stored = localStorage.getItem('boss_crm_leads_v105_authoritative');
      if (stored) {
        const parsed = JSON.parse(stored);
        if (Array.isArray(parsed)) {
          let modified = false;
          const cleaned = parsed.map((l: any) => {
            if (!l) return l;
            let itemMod = false;
            const copy = { ...l };
            for (const [k, v] of Object.entries(copy)) {
              if (v && typeof v === 'object' && ('_methodName' in v || (v as any)._methodName !== undefined)) {
                delete copy[k];
                itemMod = true;
              }
            }
            if (copy.bookingApprovalStatus && typeof copy.bookingApprovalStatus !== 'string') {
              delete copy.bookingApprovalStatus;
              itemMod = true;
            }
            if (copy.budget && typeof copy.budget !== 'string' && typeof copy.budget !== 'number') {
              copy.budget = String(copy.budget);
              itemMod = true;
            }
            if (itemMod) {
              modified = true;
              return copy;
            }
            return l;
          });
          if (modified) {
            localStorage.setItem('boss_crm_leads_v105_authoritative', JSON.stringify(cleaned));
          }
        }
      }
    } catch (e) {}

  }

  private handleRetry = () => {
    if (this.retryTimeout) clearTimeout(this.retryTimeout);
    this.setState({ hasError: false, error: null, errorInfo: null, retryCount: 0 });
  };

  private handleReload = () => {
    this.setState({ hasError: false, error: null, errorInfo: null, retryCount: 0 });
    window.location.reload();
  };

  public render() {
    if (this.state.hasError) {
      const errorMessage = this.state.error?.message || 'A temporary display issue occurred while rendering this view.';

      return (
        <div className="min-h-[260px] flex items-center justify-center p-6 font-sans">
          <div className="max-w-md w-full bg-white dark:bg-slate-900 rounded-2xl shadow-sm border border-slate-200 dark:border-slate-800 p-6 text-center">
            <div className="w-11 h-11 bg-rose-50 dark:bg-rose-950/30 rounded-xl flex items-center justify-center mx-auto mb-3 text-rose-600 dark:text-rose-400">
              <RefreshCw className="w-5 h-5 text-rose-500" />
            </div>
            <h3 className="text-sm font-bold text-slate-900 dark:text-white mb-1">
              Unable to Display View
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 mb-2">
              {errorMessage}
            </p>
            <p className="text-[11px] text-slate-400 dark:text-slate-500 mb-4">
              Module: {this.props.fallbackModuleName || 'Component'}
            </p>
            <div className="flex items-center justify-center gap-2">
              <button
                type="button"
                onClick={this.handleRetry}
                className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold transition-all cursor-pointer shadow-xs"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                Retry View
              </button>
              <button
                type="button"
                onClick={this.handleReload}
                className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-xs font-bold transition-all cursor-pointer shadow-xs"
              >
                Refresh Page
              </button>
            </div>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
