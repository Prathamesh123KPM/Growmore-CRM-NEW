/**
 * Global CRM Navigation Stack & History Manager
 * Allows users to navigate back to their previous page/view without getting dumped back to the dashboard.
 */

const STORAGE_KEY = 'growmore_crm_nav_history_v1';
const CURRENT_URL_KEY = 'growmore_crm_current_url_v1';
const LAST_NON_DASHBOARD_KEY = 'growmore_crm_last_non_dashboard_v1';
const MAX_HISTORY = 30;

/**
 * Parses string targets passed into App changeView(...) such as:
 * - '?view=conversations%2Ffollowups&filter=pending'
 * - 'leads?stage=Lost'
 * - 'conversations/followups&filter=missed'
 * without double-wrapping the `view=` query parameter.
 */
export function resolveChangeViewUrlTarget(view: string): {
  actualView: string;
  queryString: string;
  leadId?: string;
} {
  const raw = String(view || '').trim();
  let cleanPath = raw.startsWith('?') ? raw.slice(1) : raw;
  let queryPart = '';

  if (raw.startsWith('?') || cleanPath.startsWith('view=') || /(^|&)view=/.test(cleanPath)) {
    queryPart = cleanPath;
    cleanPath = '';
  } else if (cleanPath.includes('?')) {
    const idx = cleanPath.indexOf('?');
    queryPart = cleanPath.slice(idx + 1);
    cleanPath = cleanPath.slice(0, idx);
  } else if (cleanPath.includes('=') && cleanPath.includes('&')) {
    const subParts = cleanPath.split('&');
    cleanPath = subParts[0];
    queryPart = subParts.slice(1).join('&');
  } else if (cleanPath.includes('=')) {
    queryPart = cleanPath;
    cleanPath = '';
  }

  const searchParams = new URLSearchParams(queryPart);
  if (!searchParams.has('view')) {
    searchParams.set('view', cleanPath || 'dashboard');
  }

  let actualView = searchParams.get('view') || cleanPath || 'dashboard';
  if (actualView.startsWith('view=')) {
    try {
      const innerParams = new URLSearchParams(actualView);
      const innerView = innerParams.get('view');
      if (innerView) {
        actualView = innerView;
        searchParams.set('view', innerView);
      }
    } catch {}
  }

  const leadId = searchParams.get('leadId') || undefined;
  return {
    actualView,
    queryString: `?${searchParams.toString()}`,
    leadId,
  };
}

/**
 * Return human-friendly page name from URL query or view name
 */
export function getViewDisplayName(queryOrView: string | null | undefined): string {
  if (!queryOrView) return 'Dashboard';
  let view = queryOrView;
  if (queryOrView.includes('view=')) {
    const cleanQuery = queryOrView.startsWith('?') ? queryOrView : `?${queryOrView}`;
    const params = new URLSearchParams(cleanQuery);
    view = params.get('view') || 'dashboard';
  } else if (queryOrView.startsWith('?')) {
    view = queryOrView.replace('?', '');
  }

  // Handle URL-encoded slashes like 'leads%2Fduplicate'
  try {
    view = decodeURIComponent(view);
  } catch { }

  const map: Record<string, string> = {
    'dashboard': 'Dashboard',
    'dashboard/accounts': 'Accounts Dashboard',
    'dashboard/sales': 'Sales Dashboard',
    'dashboard/marketing': 'Marketing Dashboard',
    'dashboard/executive': 'Executive Dashboard',
    'dashboard/custom': 'Custom Dashboards',
    'dashboard/lead-to-booking': 'Lead To Booking Summary',
    'leads': 'All Leads',
    'leads/all': 'All Leads',
    'leads/import': 'Import Leads',
    'leads/bulk': 'Bulk Import',
    'leads/duplicate': 'Re-engaged Leads',
    'leads/assignment': 'Lead Routing',
    'leads/transfer': 'Lead Transfer',
    'leads/new': 'New Lead',
    'leads/smart/new': 'New Enquiries',
    'leads/smart/missed': 'Missed Calls',
    'leads/smart/untouched': 'Untouched Leads',
    'leads/smart/followups': 'Missed Followups',
    'leads/pipeline/prospect': 'Prospects',
    'leads/pipeline/qualified': 'Qualified Leads',
    'leads/pipeline/opportunity': 'Opportunities',
    'leads/pipeline/booking': 'Bookings',
    'bookings': 'Bookings',
    'bookings/pipeline': 'Bookings Pipeline',
    'bookings/admin-approvals': 'Admin Approvals',
    'bookings/details': 'Booking Details',
    'bookings-details': 'Booking Details',
    'bookings/customers': 'Customers',
    'post-sales': 'Post Sales',
    'conversations/followups': 'Follow-up Schedule',
    'conversations/site-visits': 'Site Visits',
    'conversations/inbox': 'Conversations Inbox',
    'conversations/calls': 'Calls Log',
    'conversations/whatsapps': 'WhatsApp History',
    'tasks': 'Tasks & Reminders',
    'tasks/my': 'My Assigned Tasks',
    'marketing/meta-analytics': 'Meta Ads Live',
    'superadmin/active-campaigns': 'Active Campaigns',
    'active-campaigns': 'Active Campaigns',
    'reports/lead-insights': 'Lead Reports',
    'reports': 'Reports',
    'settings': 'Settings',
  };

  if (map[view]) return map[view];

  // Try partial prefix matches
  for (const [key, label] of Object.entries(map)) {
    if (view.startsWith(key)) return label;
  }

  // Fallback clean title
  const lastPart = view.split('/').pop()?.split('&')[0] || 'Previous Page';
  return lastPart.replace(/[-_]/g, ' ').replace(/\b\w/g, l => l.toUpperCase());
}

/**
 * Check if a URL query or view name is a dashboard view
 */
export function isDashboardView(urlOrView: string | null | undefined): boolean {
  if (!urlOrView) return true;
  if (urlOrView.includes('view=')) {
    const cleanQuery = urlOrView.startsWith('?') ? urlOrView : `?${urlOrView}`;
    const params = new URLSearchParams(cleanQuery);
    const view = params.get('view') || 'dashboard';
    return view === 'dashboard' || view.startsWith('dashboard/');
  }
  return urlOrView === 'dashboard' || urlOrView.startsWith('dashboard/') || urlOrView === '' || urlOrView === '?';
}

/**
 * Get full navigation stack from session storage
 */
export function getNavigationStack(): string[] {
  try {
    const raw = sessionStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) return parsed;
    }
  } catch { }
  return [];
}

/**
 * Get the last opened non-dashboard page URL
 */
export function getLastNonDashboardPage(): string | null {
  try {
    return sessionStorage.getItem(LAST_NON_DASHBOARD_KEY);
  } catch {
    return null;
  }
}

/**
 * Get top (most recent) previous URL from the navigation history.
 * If currently on dashboard, intelligently returns the last opened page before dashboard.
 */
export function getPreviousNavigationUrl(): string | null {
  const currentSearch = typeof window !== 'undefined' ? window.location.search : '';
  const currentlyOnDashboard = isDashboardView(currentSearch);

  const stack = getNavigationStack();

  // If on dashboard, find the most recent non-dashboard page from stack or last opened record
  if (currentlyOnDashboard) {
    for (let i = stack.length - 1; i >= 0; i--) {
      if (!isDashboardView(stack[i])) {
        return stack[i];
      }
    }
    const lastNonDashboard = getLastNonDashboardPage();
    if (lastNonDashboard && !isDashboardView(lastNonDashboard)) {
      return lastNonDashboard;
    }
    // If no non-dashboard, return top of stack if any
    return stack.length > 0 ? stack[stack.length - 1] : null;
  }

  // If not on dashboard, return the top of the stack
  if (stack.length > 0) {
    const top = stack[stack.length - 1];
    // Avoid returning the same page
    if (top !== currentSearch) {
      return top;
    } else if (stack.length > 1) {
      return stack[stack.length - 2];
    }
  }

  return '?view=dashboard';
}

/**
 * Record a page visit in the navigation stack.
 */
export function recordNavigation(newUrl: string): void {
  try {
    if (!newUrl) return;
    const cleanNew = newUrl.startsWith('?') ? newUrl : `?${newUrl}`;
    const lastUrl = sessionStorage.getItem(CURRENT_URL_KEY);

    // If it's a non-dashboard page, remember it as the last opened working page
    if (!isDashboardView(cleanNew)) {
      sessionStorage.setItem(LAST_NON_DASHBOARD_KEY, cleanNew);
    }

    if (lastUrl && lastUrl !== cleanNew) {
      const stack = getNavigationStack();
      // Remove any trailing duplicates of lastUrl
      while (stack.length > 0 && stack[stack.length - 1] === lastUrl) {
        stack.pop();
      }
      stack.push(lastUrl);

      // Keep only up to MAX_HISTORY entries
      if (stack.length > MAX_HISTORY) {
        stack.splice(0, stack.length - MAX_HISTORY);
      }

      sessionStorage.setItem(STORAGE_KEY, JSON.stringify(stack));
      window.dispatchEvent(new Event('growmore_nav_history_updated'));
    }

    sessionStorage.setItem(CURRENT_URL_KEY, cleanNew);
  } catch (err) {
    console.warn('Navigation record error:', err);
  }
}

/**
 * Pops the last visited page from history and navigates back to it.
 * Strips leadId if returning to All Leads to ensure the full list is shown.
 */
export function goBackInCRM(fallbackView?: string): void {
  try {
    const currentSearch = window.location.search || '?view=dashboard';
    const cleanCurrent = currentSearch.startsWith('?') ? currentSearch : `?${currentSearch}`;
    const stack = getNavigationStack();

    let targetUrl: string | null = null;

    // Pop any entries that match current URL
    while (stack.length > 0) {
      const candidate = stack.pop();
      if (candidate && candidate !== cleanCurrent) {
        targetUrl = candidate;
        break;
      }
    }

    sessionStorage.setItem(STORAGE_KEY, JSON.stringify(stack));
    window.dispatchEvent(new Event('growmore_nav_history_updated'));

    if (!targetUrl) {
      if (window.history.length > 1) {
        window.history.back();
        return;
      }
      targetUrl = fallbackView
        ? (fallbackView.startsWith('?') ? fallbackView : `?view=${fallbackView}`)
        : (cleanCurrent.includes('leads') ? '?view=leads' : '?view=dashboard');
    }

    // If returning to All Leads list, strip leadId so the full list displays
    if (targetUrl.includes('view=leads') && !targetUrl.includes('view=leads/')) {
      const params = new URLSearchParams(targetUrl.replace('?', ''));
      params.delete('leadId');
      params.delete('action');
      const cleanStr = params.toString();
      targetUrl = cleanStr ? `?${cleanStr}` : '?view=leads';
    }

    sessionStorage.setItem(CURRENT_URL_KEY, targetUrl);
    window.history.pushState({}, '', targetUrl);
    window.dispatchEvent(new Event('popstate'));
  } catch (err) {
    if (window.history.length > 1) {
      window.history.back();
    } else {
      window.history.pushState({}, '', '?view=dashboard');
      window.dispatchEvent(new Event('popstate'));
    }
  }
}
