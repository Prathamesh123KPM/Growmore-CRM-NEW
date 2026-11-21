import { formatDate, formatINR } from './formatUtils';

/**
 * Checks whether the logged in user has permission to export leads CSV.
 * Allowed ONLY for:
 * 1. Sandeep Sharma / Super Admin / Director
 * 2. Branch Heads (Pooja Pandey - Boisar, Arvind Sharma - Virar, Shubham Pandey - Palghar, Nandani Yadav - Saphale, Yogesh Sharma - Sales Manager)
 */
export function canExportLeads(user?: { id?: string; name?: string; role?: string; designation?: string } | null): boolean {
  if (!user) return false;
  const name = (user.name || '').toLowerCase();
  const role = (user.role || '').toLowerCase();
  const desig = (user.designation || '').toLowerCase();
  const id = user.id || '';

  // Super Admin / Owner Sandeep Sharma / Director Hemlata Sharma
  if (role === 'super admin' || role === 'director' || id === 'emp_1' || id === 'emp_2' || name.includes('sandeep') || name.includes('hemlata')) {
    return true;
  }

  // Branch Heads
  if (
    role === 'branch head' ||
    role === 'sales manager' ||
    desig.includes('branch head') ||
    desig.includes('sales manager') ||
    name.includes('arvind') ||
    name.includes('shubham') ||
    name.includes('pooja') ||
    name.includes('nandani') ||
    name.includes('yogesh') ||
    ['emp_3', 'emp_4', 'emp_5', 'emp_6'].includes(id)
  ) {
    return true;
  }

  return false;
}

const CURRENCY_HEADER_REGEX = /\b(amount|value|price|revenue|budget|target|commission|brokerage|dues|collected|sales|cost|fee|inr|rs|rupee)\b/i;
const DATE_HEADER_REGEX = /\b(date|time|timestamp|created|updated|due|at|visited|scheduled|onboarded|issued)\b/i;
const NON_CURRENCY_HEADERS = /\b(id|number|no|count|rate|percent|percentage|share|ratio|unit|floor|lead|phone|mobile|pin|code|postal|days|age|ageing|duration|min|mins|sec|hour|hours)\b/i;

/**
 * Utility helper to export tabular data to a downloadable CSV file.
 * Automatically formats currency with formatINR() and dates with formatDate() ('22 Oct 2026, 8:37 AM' IST).
 * Automatically creates an audit trail entry for security & compliance.
 */
export function exportDataToCSV(
  filename: string,
  headers: string[],
  rows: (string | number | boolean | null | undefined)[][],
  filterSummary?: string
) {
  const normalizeExportCell = (val: any, colIdx: number): string => {
    if (val === null || val === undefined || val === '') return '';
    const header = headers[colIdx] || '';

    // Date formatting
    if (val instanceof Date) {
      return formatDate(val);
    }
    if (typeof val === 'string') {
      const trimmed = val.trim();
      // Raw ISO or YYYY-MM-DD or standard timestamp string
      if (/^\d{4}[\/\-]\d{1,2}[\/\-]\d{1,2}/.test(trimmed)) {
        return formatDate(trimmed);
      }
      if (DATE_HEADER_REGEX.test(header) && !NON_CURRENCY_HEADERS.test(header) && !/^(normal|scheduled|completed|pending|missed|active)$/i.test(trimmed)) {
        const formattedDate = formatDate(trimmed);
        if (formattedDate !== '—') return formattedDate;
      }
    }

    // Currency formatting
    if (CURRENCY_HEADER_REGEX.test(header) && !NON_CURRENCY_HEADERS.test(header)) {
      if (typeof val === 'number') {
        return formatINR(val);
      }
      if (typeof val === 'string') {
        const trimmed = val.trim();
        // If string contains Rs, INR or numeric money or compact money
        if (/^(rs\.?|inr|₹)/i.test(trimmed) || /^\d+(\.\d+)?\s*(cr|l|lac|lakh|k)?$/i.test(trimmed)) {
          return formatINR(trimmed);
        }
      }
    }

    // Handle inline Rs/INR in text
    if (typeof val === 'string' && /^(rs\.?|inr)\s*\d+/i.test(val.trim())) {
      return formatINR(val);
    }

    return String(val);
  };

  const escapeCell = (val: any) => {
    const str = String(val ?? '');
    if (str.includes(',') || str.includes('"') || str.includes('\n')) {
      return `"${str.replace(/"/g, '""')}"`;
    }
    return str;
  };

  const headerRow = headers.map(escapeCell).join(',');
  const bodyRows = rows.map(r => r.map((cell, colIdx) => escapeCell(normalizeExportCell(cell, colIdx))).join(',')).join('\n');
  const csvContent = `${headerRow}\n${bodyRows}`;

  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.setAttribute('href', url);
  
  const cleanFilename = filename.toLowerCase().replace(/[^a-z0-9_-]/g, '_');
  const dateStr = new Date().toISOString().split('T')[0];
  link.setAttribute('download', `${cleanFilename}_${dateStr}.csv`);
  
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);

  // ── AUTOMATIC SECURITY AUDIT LOGGING FOR ALL CSV EXPORTS ──
  try {
    const currentId = localStorage.getItem('boss_crm_user_id') || 'emp_1';
    let actorName = localStorage.getItem('boss_crm_user_name') || 'Sandeep Sharma';
    let actorRole = 'Super Admin';

    if (currentId === 'emp_1') { actorName = 'Sandeep Sharma'; actorRole = 'Super Admin'; }
    else if (currentId === 'emp_2') { actorName = 'Hemlata Sharma'; actorRole = 'Director'; }
    else if (currentId === 'emp_3') { actorName = 'Pooja Pandey'; actorRole = 'Branch Head (Boisar)'; }
    else if (currentId === 'emp_4') { actorName = 'Arvind Sharma'; actorRole = 'Branch Head (Virar)'; }
    else if (currentId === 'emp_5') { actorName = 'Shubham Pandey'; actorRole = 'Branch Head (Palghar)'; }
    else if (currentId === 'emp_6') { actorName = 'Nandani Yadav'; actorRole = 'Branch Head (Saphale)'; }
    else if (currentId === 'emp_8') { actorName = 'Shashank Tiwari'; actorRole = 'Sales Executive'; }
    else if (currentId === 'emp_9') { actorName = 'Nitu Rajbhar'; actorRole = 'Sales Executive'; }
    else if (currentId === 'emp_10') { actorName = 'Nilesh Bhagat'; actorRole = 'Sales Executive'; }

    const isLeadsExport = filename.toLowerCase().includes('lead') || headers.includes('Phone Number') || headers.includes('Lead ID');
    const actionLabel = isLeadsExport ? '📥 CSV Leads Export' : '📥 CSV Report Export';
    
    const detailText = `Downloaded ${rows.length} ${isLeadsExport ? 'lead records' : 'rows'} to file "${cleanFilename}_${dateStr}.csv"${filterSummary ? ' | Filters: ' + filterSummary : ''}`;

    const newAuditLog = {
      id: `aud_export_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      timestamp: formatDate(new Date()),
      action: actionLabel,
      actor: `${actorName} (${actorRole})`,
      lead: `${rows.length} Records`,
      detail: detailText,
      status: 'EXPORTED_SUCCESS'
    };

    // 1. Add to main System Audit Trail
    const savedAudit = localStorage.getItem('growmore_assignment_audit_trail');
    const auditLogs: any[] = savedAudit ? JSON.parse(savedAudit) : [];
    localStorage.setItem('growmore_assignment_audit_trail', JSON.stringify([newAuditLog, ...auditLogs].slice(0, 150)));

    // 2. Add to dedicated CSV Export Logs history
    const savedExportLogs = localStorage.getItem('growmore_csv_export_logs_v1');
    const exportLogs: any[] = savedExportLogs ? JSON.parse(savedExportLogs) : [];
    localStorage.setItem('growmore_csv_export_logs_v1', JSON.stringify([newAuditLog, ...exportLogs].slice(0, 150)));
  } catch (err) {
    console.error('Failed to record export audit log:', err);
  }
}
