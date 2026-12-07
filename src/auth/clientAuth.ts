/**
 * Client-Side Authentication & Session Synchronization Helper
 * Ensures all HTTP view navigations and API fetch calls carry current user credentials.
 */

import { Staff } from '../types';

export function syncClientCredentials(user?: Staff | null): void {
  if (typeof document === 'undefined') return;

  try {
    if (user && user.id) {
      document.cookie = `crm_user_id=${encodeURIComponent(user.id)}; path=/; max-age=604800; SameSite=Lax`;
      document.cookie = `crm_user_role=${encodeURIComponent(user.role || '')}; path=/; max-age=604800; SameSite=Lax`;
    } else {
      document.cookie = `crm_user_id=; path=/; max-age=0; SameSite=Lax`;
      document.cookie = `crm_user_role=; path=/; max-age=0; SameSite=Lax`;
    }
  } catch (e) {
    console.warn('[ClientAuth] Failed to sync session cookie:', e);
  }
}

/**
 * Initializes global fetch interceptor to append x-user-id and x-user-role headers
 * to all backend API requests without modifying existing call sites.
 */
export function initGlobalFetchAuthInterceptor(): void {
  if (typeof window === 'undefined') return;

  const originalFetch = window.fetch;
  if ((originalFetch as any).__crm_auth_interceptor_installed) {
    return;
  }

  window.fetch = async function (input: RequestInfo | URL, init?: RequestInit): Promise<Response> {
    const urlStr = typeof input === 'string'
      ? input
      : input instanceof URL
      ? input.href
      : input instanceof Request
      ? input.url
      : '';
    const isSameOrigin = !urlStr || urlStr.startsWith('/') || urlStr.startsWith(window.location.origin);

    if (!isSameOrigin) {
      return originalFetch.call(this, input, init);
    }

    const customInit: RequestInit = { ...init };
    const headers = new Headers(customInit.headers || {});

    // Try reading current user from storage
    try {
      const storedUserId = localStorage.getItem('boss_crm_user_id');
      if (storedUserId && !headers.has('x-user-id')) {
        headers.set('x-user-id', storedUserId);
      }

      // Try resolving user role
      const staffListRaw = localStorage.getItem('boss_crm_staff_v4');
      if (staffListRaw && storedUserId) {
        try {
          const staffList: any[] = JSON.parse(staffListRaw);
          const found = staffList.find(s => s.id === storedUserId);
          if (found && found.role && !headers.has('x-user-role')) {
            headers.set('x-user-role', found.role);
          }
        } catch { }
      }
    } catch { }

    customInit.headers = headers;
    return originalFetch.call(this, input, customInit);
  };

  (window.fetch as any).__crm_auth_interceptor_installed = true;
}
