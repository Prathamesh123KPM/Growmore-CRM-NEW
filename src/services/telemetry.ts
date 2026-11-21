import { ConsoleErrorEntry, DeviceTelemetry, BugReportPayload } from '../types/bugs';

class TelemetryService {
  private static instance: TelemetryService;
  private consoleErrors: ConsoleErrorEntry[] = [];
  private routeHistory: string[] = [];
  private maxBufferSize = 30;
  private initialized = false;

  private constructor() {}

  public static getInstance(): TelemetryService {
    if (!TelemetryService.instance) {
      TelemetryService.instance = new TelemetryService();
    }
    return TelemetryService.instance;
  }

  public init() {
    if (this.initialized || typeof window === 'undefined') return;
    this.initialized = true;

    // Record initial route path
    this.recordRoute(window.location.pathname + window.location.search + window.location.hash);

    // 1. Intercept console.error
    const originalConsoleError = console.error;
    console.error = (...args: any[]) => {
      try {
        const message = args
          .map((arg) => {
            if (arg instanceof Error) {
              return `${arg.name}: ${arg.message}\n${arg.stack || ''}`;
            }
            if (typeof arg === 'object' && arg !== null) {
              try {
                return JSON.stringify(arg);
              } catch {
                return String(arg);
              }
            }
            return String(arg);
          })
          .join(' ');

        this.pushError({
          type: 'error',
          message,
          stack: new Error().stack,
          timestamp: new Date().toISOString(),
        });
      } catch {
        // Safe fail-through
      }
      originalConsoleError.apply(console, args);
    };

    // 2. Global uncaught exceptions
    window.addEventListener('error', (event: ErrorEvent) => {
      this.pushError({
        type: 'error',
        message: event.message || 'Uncaught Error Event',
        stack: event.error?.stack,
        timestamp: new Date().toISOString(),
      });
    });

    // 3. Global unhandled promise rejections
    window.addEventListener('unhandledrejection', (event: PromiseRejectionEvent) => {
      const reason = event.reason;
      this.pushError({
        type: 'unhandledrejection',
        message: reason instanceof Error ? reason.message : String(reason || 'Unhandled Promise Rejection'),
        stack: reason instanceof Error ? reason.stack : undefined,
        timestamp: new Date().toISOString(),
      });
    });

    // 4. Track SPA popstate route transitions
    window.addEventListener('popstate', () => {
      this.recordRoute(window.location.pathname + window.location.search + window.location.hash);
    });

    // 5. Intercept pushState & replaceState
    const originalPushState = window.history.pushState;
    window.history.pushState = (...args: Parameters<typeof window.history.pushState>) => {
      originalPushState.apply(window.history, args);
      this.recordRoute(window.location.pathname + window.location.search + window.location.hash);
    };

    const originalReplaceState = window.history.replaceState;
    window.history.replaceState = (...args: Parameters<typeof window.history.replaceState>) => {
      originalReplaceState.apply(window.history, args);
      this.recordRoute(window.location.pathname + window.location.search + window.location.hash);
    };
  }

  public recordRoute(path: string) {
    if (!path) return;
    const currentLast = this.routeHistory[this.routeHistory.length - 1];
    if (currentLast !== path) {
      this.routeHistory.push(path);
      if (this.routeHistory.length > 15) {
        this.routeHistory.shift();
      }
    }
  }

  private pushError(entry: ConsoleErrorEntry) {
    this.consoleErrors.push(entry);
    if (this.consoleErrors.length > this.maxBufferSize) {
      this.consoleErrors.shift();
    }
  }

  public getSnapshot(): {
    url: string;
    routeHistory: string[];
    deviceInfo: DeviceTelemetry;
    consoleErrors: ConsoleErrorEntry[];
  } {
    const nav = typeof navigator !== 'undefined' ? navigator : ({} as any);
    const win = typeof window !== 'undefined' ? window : ({} as any);

    return {
      url: win.location ? win.location.href : '',
      routeHistory: [...this.routeHistory],
      deviceInfo: {
        userAgent: nav.userAgent || 'Unknown User-Agent',
        screenResolution: win.screen ? `${win.screen.width}x${win.screen.height}` : '0x0',
        windowSize: `${win.innerWidth || 0}x${win.innerHeight || 0}`,
        devicePixelRatio: win.devicePixelRatio || 1,
        platform: nav.platform || 'Unknown Platform',
        language: nav.language || 'en',
        online: nav.onLine !== undefined ? nav.onLine : true,
      },
      consoleErrors: [...this.consoleErrors],
    };
  }

  public clearErrors() {
    this.consoleErrors = [];
  }
}

export const telemetry = TelemetryService.getInstance();
