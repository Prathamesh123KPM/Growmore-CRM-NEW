/**
 * Application Environment Configuration & Feature Flag Utility
 * 
 * Provides unified environment resolution for frontend and build targets.
 * Hides demo, simulation, and test controls when APP_ENV === 'production'.
 * (Only shows them when APP_ENV != 'production').
 */

export function getAppEnv(): string {
  // 1. Runtime window override (allows toggle/verification in QA or dev console)
  if (typeof window !== 'undefined' && (window as any).__APP_ENV__) {
    return String((window as any).__APP_ENV__).toLowerCase().trim();
  }

  // 2. LocalStorage override for QA debugging
  if (typeof window !== 'undefined') {
    try {
      const stored = localStorage.getItem('app_env') || localStorage.getItem('APP_ENV');
      if (stored) return stored.toLowerCase().trim();
    } catch {}
  }

  // 3. Vite import.meta.env
  try {
    if (typeof import.meta !== 'undefined' && import.meta.env) {
      if (import.meta.env.APP_ENV) {
        return String(import.meta.env.APP_ENV).toLowerCase().trim();
      }
      if (import.meta.env.VITE_APP_ENV) {
        return String(import.meta.env.VITE_APP_ENV).toLowerCase().trim();
      }
      if (import.meta.env.MODE) {
        return String(import.meta.env.MODE).toLowerCase().trim();
      }
    }
  } catch {}

  // 4. Node / Vite defined process.env
  try {
    if (typeof process !== 'undefined' && process.env) {
      if (process.env.APP_ENV) {
        return String(process.env.APP_ENV).toLowerCase().trim();
      }
      if (process.env.VITE_APP_ENV) {
        return String(process.env.VITE_APP_ENV).toLowerCase().trim();
      }
      if (process.env.NODE_ENV) {
        return String(process.env.NODE_ENV).toLowerCase().trim();
      }
    }
  } catch {}

  // Default to development if not explicitly set
  return 'development';
}

/**
 * Returns true if the application environment allows demo, simulate, and test buttons.
 * Only returns true when APP_ENV != 'production'.
 */
export function isDemoModeAllowed(): boolean {
  const env = getAppEnv();
  return env !== 'production';
}

/**
 * Convenience constant evaluating once at module load
 */
export const SHOW_DEMO_CONTROLS = isDemoModeAllowed();
