import { createLeadSortCache } from './src/utils/leadQueryCache';
import express from 'express';
import { createHash } from 'node:crypto';
import path from 'path';
import { createServer as createViteServer } from 'vite';
import { GoogleGenAI, Type } from '@google/genai';
import dotenv from 'dotenv';

import fs from 'fs';
import { REAL_FACEBOOK_LEADS } from './src/realLeads';
import {
  getUnifiedCrmMetrics,
  getSharedCrmMetrics,
  getMissedFollowupsMetric,
  getNewEnquiriesMetric,
  getDuplicatesMetric,
  getUntouchedLeadsMetric,
  getTotalLeadsMetric,
  getBookingsWonMetric,
  getSiteVisitsMetric,
  getNewEnquiries24h,
  getMissedFollowups,
  getMissedCalls,
  getDuplicateMetrics,
  getUntouchedLeads,
  getFollowupBuckets,
  getSiteVisitMetrics,
  getActiveStaffMetrics,
  rolloverEndOfDayMissedTasks
} from './src/services/crmMetricsService';
import {
  clampDateToCurrentIST,
  sanitizeLeadInsertTimestamps,
  fixExistingFutureDatedLeads
} from './src/utils/metaTimestampUtils';
import {
  mergeLeadPair,
  batchMergeCleanPhoneDuplicates
} from './src/utils/leadDedupeAndMergeUtils';
import {
  process15MinuteUnassignedLeads,
  isLeadActuallyUnassigned,
  getLeadUnassignedDurationMs,
  getUserScopedLeads
} from './src/leadRouting';
import {
  canUserAccessBookingRecord,
  canUserEditBookingForm,
  canUserViewAllBranchBookings,
  getUserBookingBranch,
  isBookingAccountantUser,
  isLeadBookingOrCancelledRecord,
  normalizeBookingBranchName,
  resolveBookingRecordBranchAndOwners,
  scopeBookingRecordsForUser,
  validateBookingBranchQueryAccess,
  validateBookingFormEditAccess,
} from './src/utils/bookingAccessUtils';
import { filterSSEEventForRecipient } from './src/utils/leadNotificationRouting';
import {
  applyCanonicalBookingDetailAliases,
  applyCanonicalTokenAmountFields,
  parseTokenAmountValue,
  preserveBookingTokenAmountOnMerge,
  shouldEnforceBookingMandatoryValidationOnUpdate,
  validateBookingMandatoryFields,
  validateBookingTokenFieldsIfPresent,
} from './src/utils/bookingValidationUtils';
import { resolveOfficialAgreementValueRaw } from './src/utils/bookingAgreementUtils';
import { buildBookingStageFields } from './src/utils/bookingStageUtils';
import {
  extractUserFromRequest,
  canAccessView,
  canAccessEndpoint,
  canAccessModule,
  renderAccessRestrictedHtml,
  getNormalizedStaffRole,
  isLeadAssigneeAllowed,
  isSuperAdminOrDirector,
  canAuthorizedUserChangeTerminalStage,
} from './src/auth/permissionService';
import {
  buildTerminalLeadStageCleanupPatch,
  isLeadBookedOrTerminalForFollowUp,
  isLockedTerminalLeadStage,
} from './src/utils/followUpNotificationUtils';
import {
  canUserAccessFollowupLead,
  isLeadEligibleForFollowupList,
  resolveLeadByIdentifier,
} from './src/utils/followupAccessUtils';
import {
  DEFAULT_LEAD_SOURCES,
  deduplicateLeadSources,
  getEffectiveLeadSource,
  normalizeLeadSourceValue,
  renameLeadSourceInLeadsCollection,
  sanitizeLeadSourceName,
} from './src/services/leadSourcesService';
import {
  DEFAULT_UNQUALIFIED_REASONS,
  deduplicateUnqualifiedReasons,
  renameUnqualifiedReasonInLeadsCollection,
} from './src/services/unqualifiedReasonsService';
import {
  DEFAULT_LOST_REASONS,
  DEFAULT_CUSTOM_FIELDS,
  deduplicateLostReasons,
  renameLostReasonInLeadsCollection,
  sanitizeCustomFieldsList,
} from './src/services/settingsStorageService';
import {
  DEFAULT_PIPELINE_STAGES,
  renamePipelineStageInLeadsCollection,
  sanitizePipelineStagesList,
} from './src/services/pipelineStagesService';
import { RAW_STAFF_LIST } from './src/data';
import {
  mergeTasksCollections,
  sanitizeTaskItem,
  sanitizeTaskList,
  TaskItem,
} from './src/utils/taskAllocationUtils';
import { scopeTargetsForUser } from './src/services/targetService';
import {
  BookingApprovalNotification,
  buildBookingApprovalNotificationFromLead,
  dismissBookingNotifications,
  markBookingNotificationsRead,
  mergeBookingApprovalNotifications,
  reconcileBookingApprovalNotifications,
  sanitizeBookingNotification,
  scopeBookingNotificationsForUser,
} from './src/utils/bookingApprovalNotificationUtils';
import { preserveBookingApprovalProgression } from './src/services/cloudLeadState';
import { preservePermanentBookingTimestamps } from './src/utils/bookingDatesUtils';
import {
  AcceptedBookingLedgerEntry,
  buildAcceptedBookingLedgerEntry,
  isAcceptedBookingLead,
  mergeAcceptedBookingsLedger,
  rehydrateAcceptedBookingsIntoLeads,
} from './src/utils/acceptedBookingsLedger';
import {
  CrmTagItem,
  DEFAULT_CRM_TAGS,
  renameTagInLeadsCollection,
  sanitizeCrmTagList,
} from './src/utils/crmTagsUtils';
import {
  validateAndNormalizeIndianPhone,
  isValidIndianPhone
} from './src/utils/phoneValidation';

// Load environment variables
dotenv.config();

const app = express();
const PORT = Number(process.env.PORT) || 3000;

// Body parser middleware with generous limit for visual telemetry snapshots & 99acres XML/text payloads
app.use(express.json({ limit: '15mb' }));
app.use(express.urlencoded({ extended: true, limit: '15mb' }));
app.use(express.text({ type: ['text/xml', 'application/xml', 'text/plain'], limit: '15mb' }));

// Global Security Middleware: Strip any plain-text passwords or credentials from every API response
function stripSensitiveFields(obj: any): any {
  if (!obj || typeof obj !== 'object') return obj;
  if (Array.isArray(obj)) {
    return obj.map(stripSensitiveFields);
  }
  const clean: any = {};
  for (const [key, value] of Object.entries(obj)) {
    const lowerKey = key.toLowerCase();
    if (
      lowerKey === 'password' ||
      lowerKey === 'plaintextpassword' ||
      lowerKey === 'rawpassword' ||
      lowerKey === 'userpassword'
    ) {
      continue; // Never return plain-text passwords in API responses
    }
    clean[key] = stripSensitiveFields(value);
  }
  return clean;
}

app.use((req, res, next) => {
  const originalJson = res.json;
  res.json = function (body) {
    if (body && typeof body === 'object') {
      body = stripSensitiveFields(body);
    }
    return originalJson.call(this, body);
  };
  next();
});

// ── GLOBAL SERVER-SIDE ROLE AND PERMISSION CHECK MIDDLEWARE ──
// Enforces centralized role checks across every view and API endpoint in Growmore CRM.
app.use((req, res, next) => {
  const p = req.path.toLowerCase();

  // 1. Skip non-application static assets & Vite internals
  if (
    p.startsWith('/@') ||
    p.startsWith('/src/') ||
    p.startsWith('/node_modules/') ||
    p.startsWith('/assets/') ||
    p.endsWith('.js') ||
    p.endsWith('.css') ||
    p.endsWith('.svg') ||
    p.endsWith('.png') ||
    p.endsWith('.jpg') ||
    p.endsWith('.jpeg') ||
    p.endsWith('.ico') ||
    p.endsWith('.woff') ||
    p.endsWith('.woff2') ||
    p.endsWith('.ttf')
  ) {
    return next();
  }

  const user = extractUserFromRequest(req);

  // 2. Protect API Endpoints (/api/...)
  if (p.startsWith('/api')) {
    // Whitelist public webhook receivers, health check, and error telemetry submission
    if (
      p === '/api/health' ||
      p.startsWith('/api/webhooks') ||
      (p === '/api/bugs' && req.method === 'POST') ||
      p === '/api/leads/pending-webhooks' ||
      p === '/api/campaigns/pending-webhooks'
    ) {
      return next();
    }

    const endpointCheck = canAccessEndpoint(user, req.method, req.path);
    if (!endpointCheck.allowed) {
      const userRole = user ? getNormalizedStaffRole(user) : 'Unauthenticated';
      console.warn(`[Security 403] Blocked API ${req.method} ${req.path} for role '${userRole}': ${endpointCheck.reason}`);
      return res.status(403).json({
        error: 'Access Restricted',
        message: endpointCheck.reason,
        code: 403,
        allowed: false,
        role: userRole
      });
    }

    return next();
  }

  // 3. Protect View Routes (GET requests on view paths or with ?view= query parameter)
  if (req.method === 'GET') {
    let targetView = '';
    if (req.query.view && typeof req.query.view === 'string') {
      targetView = req.query.view.trim();
    } else if (
      p === '/settings/users' ||
      p.startsWith('/settings/') ||
      p === '/reports/revenue' ||
      p.startsWith('/reports/') ||
      p === '/admin/bugs' ||
      p === '/bugs' ||
      p === '/kpm' ||
      p.startsWith('/bookings/')
    ) {
      targetView = p.replace(/^\/+/, '');
    }

    if (targetView) {
      const viewCheck = canAccessView(user, targetView);
      if (!viewCheck.allowed) {
        const userRole = user ? getNormalizedStaffRole(user) : 'Unauthenticated';
        console.warn(`[Security 403] Blocked view navigation '${targetView}' for role '${userRole}': ${viewCheck.reason}`);

        // If client explicitly requested JSON
        if (req.xhr || req.headers.accept?.includes('application/json')) {
          return res.status(403).json({
            error: 'Access Restricted',
            message: viewCheck.reason,
            code: 403,
            allowed: false,
            view: targetView,
            role: userRole
          });
        }

        // Return beautiful 403 Access Restricted HTML page
        return res.status(403).send(renderAccessRestrictedHtml(targetView, viewCheck.reason));
      }
    }
  }

  next();
});

// Persistent Bug Storage file path
const BUGS_DATA_DIR = path.join(process.cwd(), 'data');
const BUGS_DATA_FILE = path.join(BUGS_DATA_DIR, 'bugs.json');

function ensureBugStorage() {
  try {
    if (!fs.existsSync(BUGS_DATA_DIR)) {
      fs.mkdirSync(BUGS_DATA_DIR, { recursive: true });
    }
    if (!fs.existsSync(BUGS_DATA_FILE)) {
      fs.writeFileSync(BUGS_DATA_FILE, JSON.stringify([], null, 2), 'utf8');
    }
  } catch (err) {
    console.warn('Could not initialize bugs file storage:', err);
  }
}

function readBugsFromFile(): any[] {
  try {
    ensureBugStorage();
    if (fs.existsSync(BUGS_DATA_FILE)) {
      const raw = fs.readFileSync(BUGS_DATA_FILE, 'utf8');
      return JSON.parse(raw);
    }
  } catch (err) {
    console.error('Error reading bugs.json:', err);
  }
  return [];
}

function writeBugsToFile(bugs: any[]) {
  try {
    ensureBugStorage();
    fs.writeFileSync(BUGS_DATA_FILE, JSON.stringify(bugs, null, 2), 'utf8');
  } catch (err) {
    console.error('Error writing bugs.json:', err);
  }
}

// In-memory cache synced with disk
let cachedBugs: any[] = readBugsFromFile();

// ── SECURITY & AUDIT ENDPOINTS ──

// POST /api/auth/impersonate - Super Admin Impersonation Security Check & Audit Logging
app.post('/api/auth/impersonate', (req, res) => {
  try {
    const { adminId, adminName, targetUserId, targetUserName, timestamp } = req.body;
    
    // Validate Super Admin authorization
    const isSuperAdmin = 
      adminId === 'emp_1' || 
      adminId === 'emp_2' || 
      String(adminName || '').toLowerCase().includes('sandeep sharma') ||
      String(adminName || '').toLowerCase().includes('hemlata sharma');

    if (!isSuperAdmin) {
      console.warn(`[SECURITY VIOLATION] Unauthorized impersonation attempt by ID: ${adminId}, Name: ${adminName}`);
      return res.status(403).json({
        success: false,
        error: 'Forbidden',
        message: 'Only Super Admin is authorized to switch accounts or impersonate employees.'
      });
    }

    const logMsg = `[SECURITY AUDIT] Super Admin '${adminName}' (${adminId}) switched to account '${targetUserName}' (${targetUserId}) at ${timestamp || new Date().toISOString()}`;
    console.log(logMsg);

    return res.status(200).json({
      success: true,
      message: 'Impersonation authorized and logged to audit trail.',
      impersonator: adminName,
      target: targetUserName
    });
  } catch (err: any) {
    console.error('Error logging impersonation:', err);
    return res.status(500).json({ error: 'Internal server error', message: err.message });
  }
});

// ── BUG REPORTING & TELEMETRY REST ENDPOINTS ──

// Ingest new bug report
app.post('/api/bugs', (req, res) => {
  try {
    const {
      title,
      description,
      severity = 'medium',
      url,
      routeHistory = [],
      deviceInfo = {},
      consoleErrors = [],
      screenshotBase64,
      reportedBy,
    } = req.body;

    if (!title || typeof title !== 'string') {
      return res.status(400).json({ error: 'Issue title is required.' });
    }
    if (!description || typeof description !== 'string') {
      return res.status(400).json({ error: 'Issue description is required.' });
    }

    const newBug = {
      id: `bug_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`,
      title: title.trim().slice(0, 255),
      description: description.trim(),
      severity,
      status: 'OPEN',
      url: url || '',
      routeHistory,
      deviceInfo,
      consoleErrors,
      screenshotBase64,
      reportedBy: reportedBy || 'CRM Tester',
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };

    cachedBugs.unshift(newBug);
    writeBugsToFile(cachedBugs);

    console.log(`[Telemetry] Logged bug report #${newBug.id}: "${newBug.title}" (Severity: ${severity})`);

    return res.status(201).json({
      success: true,
      message: 'Bug report logged successfully',
      bugId: newBug.id,
      bug: newBug,
    });
  } catch (err: any) {
    console.error('[Telemetry] Error logging bug:', err);
    return res.status(500).json({ error: 'Failed to process bug report', message: err.message });
  }
});

// Fetch bug reports
app.get('/api/bugs', (req, res) => {
  const { status, severity } = req.query;
  let results = [...cachedBugs];

  if (status && status !== 'ALL') {
    results = results.filter((b) => b.status === status);
  }
  if (severity && severity !== 'ALL') {
    results = results.filter((b) => b.severity === severity);
  }

  return res.json({ bugs: results, count: results.length });
});

// Update bug status
app.patch('/api/bugs/:id', (req, res) => {
  const { id } = req.params;
  const { status, severity } = req.body;

  const bug = cachedBugs.find((b) => b.id === id);
  if (!bug) {
    return res.status(404).json({ error: 'Bug record not found' });
  }

  if (status) bug.status = status;
  if (severity) bug.severity = severity;
  bug.updatedAt = new Date().toISOString();

  writeBugsToFile(cachedBugs);
  return res.json({ success: true, bug });
});

// Clear all bug reports
app.delete('/api/bugs/all', (req, res) => {
  const user = extractUserFromRequest(req);
  if (!user || !canAccessModule(user, 'DeleteBugs')) {
    const role = user ? getNormalizedStaffRole(user) : 'Anonymous';
    return res.status(403).json({
      error: 'Access Restricted',
      message: `Access Restricted: Role '${role}' does not have permission to delete bug reports.`,
      code: 403
    });
  }

  cachedBugs = [];
  writeBugsToFile([]);
  console.log('[Telemetry] All bug reports cleared from backend.');
  return res.json({ success: true, message: 'All bug reports cleared' });
});

// Delete single bug report
app.delete('/api/bugs/:id', (req, res) => {
  const user = extractUserFromRequest(req);
  if (!user || !canAccessModule(user, 'DeleteBugs')) {
    const role = user ? getNormalizedStaffRole(user) : 'Anonymous';
    return res.status(403).json({
      error: 'Access Restricted',
      message: `Access Restricted: Role '${role}' does not have permission to delete bug reports.`,
      code: 403
    });
  }

  const { id } = req.params;
  const initialLen = cachedBugs.length;
  cachedBugs = cachedBugs.filter((b) => b.id !== id);

  if (cachedBugs.length === initialLen) {
    return res.status(404).json({ error: 'Bug record not found' });
  }

  writeBugsToFile(cachedBugs);
  return res.json({ success: true, message: 'Bug report deleted' });
});

// Initialize Gemini API Client lazily and safely
let ai: GoogleGenAI | null = null;
function getGeminiClient(): GoogleGenAI {
  if (!ai) {
    const key = process.env.GEMINI_API_KEY;
    if (!key) {
      console.warn('GEMINI_API_KEY environment variable is not defined. AI features will fallback to local calculations.');
    }
    ai = new GoogleGenAI({
      apiKey: key || 'MOCK_KEY',
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build',
        },
      },
    });
  }
  return ai;
}

// ── META FACEBOOK LEAD ADS & CAMPAIGN WEBHOOK INGESTION ──
const META_APP_ID = process.env.META_APP_ID || '1114883490919154';
const META_APP_SECRET = process.env.META_APP_SECRET || '89404e1c512ff8c241a3ca22e5a70fcf';
let pendingWebhookLeads: any[] = [];
let pendingWebhookCampaignEvents: any[] = [];

// Meta webhook subscription verification (challenge handshake)
app.get('/api/webhooks/meta', (req, res) => {
  const mode = req.query['hub.mode'];
  const token = req.query['hub.verify_token'];
  const challenge = req.query['hub.challenge'];

  const expectedToken = process.env.META_VERIFY_TOKEN || 'growmore_meta_lead_webhook_2026';

  if (mode === 'subscribe' && token === expectedToken) {
    console.log('[Meta Webhook] Successfully verified handshake challenge.');
    return res.status(200).send(challenge);
  }
  console.warn('[Meta Webhook] Verification token mismatch:', { mode, token });
  return res.status(403).send('Forbidden');
});

// Meta real-time notification receiver (Leads & Campaign Status shifts)
app.post('/api/webhooks/meta', (req, res) => {
  try {
    const body = req.body;
    if (body?.object === 'page') {
      body.entry?.forEach((entry: any) => {
        entry.changes?.forEach((change: any) => {
          if (change.field === 'leadgen') {
            console.log('[Meta Webhook] Live leadgen event received:', change.value);
            const rawCreatedTime = change.value?.created_time;
            const clampedCreatedTime = clampDateToCurrentIST(rawCreatedTime).formatted.utcIso;
            pendingWebhookLeads.push({
              leadgenId: change.value?.leadgen_id,
              formId: change.value?.form_id,
              createdTime: clampedCreatedTime,
              pageId: change.value?.page_id,
              adId: change.value?.ad_id,
              receivedAt: new Date().toISOString()
            });
          }
        });
      });
    } else if (body?.object === 'ad_account' || body?.entry) {
      body.entry?.forEach((entry: any) => {
        entry.changes?.forEach((change: any) => {
          console.log('[Meta Webhook] Campaign/Ad account event received:', change);
          pendingWebhookCampaignEvents.push({
            field: change.field,
            value: change.value,
            receivedAt: new Date().toISOString()
          });
        });
      });
    }
    return res.status(200).send('EVENT_RECEIVED');
  } catch (err: any) {
    console.error('[Meta Webhook] Processing error:', err);
    return res.status(500).send('INTERNAL_ERROR');
  }
});

// Endpoint for frontend to fetch any pending webhook events
app.get('/api/leads/pending-webhooks', (req, res) => {
  const current = [...pendingWebhookLeads];
  pendingWebhookLeads = [];
  return res.json({ leads: current, count: current.length });
});

// Endpoint for frontend to fetch any pending campaign status webhook events
app.get('/api/campaigns/pending-webhooks', (req, res) => {
  const current = [...pendingWebhookCampaignEvents];
  pendingWebhookCampaignEvents = [];
  return res.json({ events: current, count: current.length });
});

// ── PERSISTENT LEADS STORAGE & REST ENDPOINTS (with server-side sorting & pagination) ──
const LEADS_DATA_DIR = path.join(process.cwd(), 'data');
const LEADS_DATA_FILE = path.join(LEADS_DATA_DIR, 'leads.json');
const LEAD_COUNTER_FILE = path.join(LEADS_DATA_DIR, 'lead_sequence_counter.txt');
const leadCacheEpoch = Date.now().toString(36);
let leadDataRevision = 0;

function normalizePhone10Digits(phone: any): string {
  const digits = String(phone || '').replace(/\D/g, '');
  return digits.length >= 10 ? digits.slice(-10) : digits;
}

function attachDuplicateEnquiryToExisting(
  existing: any,
  incoming: { projectInterested?: string; source?: string; campaign?: string; stage?: string; status?: string; notes?: string }
) {
  const nowIso = new Date().toISOString();
  const projectName = incoming.projectInterested || existing.projectInterested || 'Growmore Property';
  const sourceName = incoming.source || existing.source || 'Direct';
  const stageName = incoming.stage || incoming.status || existing.stage || existing.status || 'New Lead';
  const prevLogs = Array.isArray(existing.changeLogs) ? existing.changeLogs : [];
  const prevSecondaries = Array.isArray(existing.secondaryEnquiries) ? existing.secondaryEnquiries : [];

  return {
    ...existing,
    isReEnquired: true,
    reEnquiryCount: (existing.reEnquiryCount || 0) + 1,
    lastReEnquiredAt: nowIso,
    lastReEnquiredProject: projectName,
    lastReEnquiredCampaign: incoming.campaign || sourceName,
    lastReEnquiredStage: stageName,
    secondaryEnquiries: [
      ...prevSecondaries,
      {
        projectInterested: projectName,
        source: sourceName,
        campaign: incoming.campaign || sourceName,
        stage: stageName,
        receivedTime: nowIso
      }
    ],
    changeLogs: [
      {
        id: `log_reenq_${Date.now()}_${Math.floor(Math.random() * 1000)}`,
        timestamp: nowIso,
        user: 'CRM Dedupe Engine',
        role: 'System',
        action: 'Duplicate Phone — Re-Enquiry Attached',
        details: `Same phone matched Lead #${existing.displayId || existing.id}. Kept same Lead ID; new enquiry from ${sourceName} for "${projectName}" (Stage: ${stageName}).`
      },
      ...prevLogs
    ].slice(0, 50)
  };
}

function getNextLeadSequenceNumber(): number {
  let maxSeq = 0;
  if (Array.isArray(cachedServerLeads)) {
    for (const l of cachedServerLeads) {
      if (typeof l.seqNumber === 'number' && l.seqNumber > 0 && l.seqNumber < 1000000) {
        if (l.seqNumber > maxSeq) maxSeq = l.seqNumber;
      }
      const rawNum = parseInt(String(l.displayId || l.id || '').replace(/\D/g, ''), 10);
      if (!isNaN(rawNum) && rawNum > 0 && rawNum < 1000000 && rawNum > maxSeq) {
        maxSeq = rawNum;
      }
    }
  }
  if (fs.existsSync(LEAD_COUNTER_FILE)) {
    try {
      const saved = parseInt(fs.readFileSync(LEAD_COUNTER_FILE, 'utf8').trim(), 10);
      if (!isNaN(saved) && saved > maxSeq && saved < 1000000) {
        maxSeq = saved;
      }
    } catch {}
  }
  const nextSeq = Math.max(maxSeq, (cachedServerLeads || []).length) + 1;
  try {
    fs.writeFileSync(LEAD_COUNTER_FILE, `${nextSeq}\n`, 'utf8');
  } catch {}
  return nextSeq;
}

function ensureLeadStorage() {
  try {
    if (!fs.existsSync(LEADS_DATA_DIR)) {
      fs.mkdirSync(LEADS_DATA_DIR, { recursive: true });
    }
    if (!fs.existsSync(LEADS_DATA_FILE)) {
      const seedLeads = (REAL_FACEBOOK_LEADS || []).slice(0, 500).map((l, idx) => {
        const seqNum = idx + 1;
        const seqStr = String(seqNum).padStart(4, '0');
        return {
          ...l,
          displayId: `# ${seqStr}`,
          displayIdCompact: `#${seqStr}`,
          seqNumber: seqNum,
          seqStr
        };
      });
      fs.writeFileSync(LEADS_DATA_FILE, JSON.stringify(seedLeads, null, 2), 'utf8');
      console.log(`[Storage] Initialized leads.json with ${seedLeads.length} records.`);
    }
  } catch (err) {
    console.warn('Could not initialize leads storage:', err);
  }
}

function sanitizeLeadStorageRecord(raw: any): { lead: any; modified: boolean } {
  if (!raw || typeof raw !== 'object') return { lead: raw, modified: false };
  let modified = false;
  const lead = { ...raw };

  // Strip redundant Supabase `lead.data` nested wrapper (which duplicates full lead + changeLogs)
  if (lead.data && typeof lead.data === 'object' && !Array.isArray(lead.data)) {
    for (const [k, v] of Object.entries(lead.data)) {
      if (k === 'data') continue;
      if (lead[k] === undefined && v !== undefined) {
        lead[k] = v;
      } else if ((k === 'changeLogs' || k === 'activityHistory' || k === 'followUpHistory' || k === 'visitHistory') && Array.isArray(v) && (!Array.isArray(lead[k]) || lead[k].length < v.length)) {
        lead[k] = v;
      }
    }
    delete lead.data;
    modified = true;
  }

  for (const [k, v] of Object.entries(lead)) {
    if (v && typeof v === 'object' && ((v as any)._methodName || Object.keys(v).includes('_methodName'))) {
      delete lead[k];
      modified = true;
    }
  }

  return { lead, modified };
}

function readLeadsFromFile(): any[] {
  try {
    ensureLeadStorage();
    const deletedIds = readDeletedLeadIdsFromFile();
    if (fs.existsSync(LEADS_DATA_FILE)) {
      const raw = fs.readFileSync(LEADS_DATA_FILE, 'utf8');
      const leads = JSON.parse(raw);
      if (Array.isArray(leads)) {
        let needsCompactRewrite = false;
        const filteredLeads: any[] = [];
        for (const l of leads) {
          if (!l || typeof l !== 'object') continue;
          if ((l.id && deletedIds.has(String(l.id))) || (l.displayId && deletedIds.has(String(l.displayId)))) {
            needsCompactRewrite = true;
            continue;
          }
          const sanitized = sanitizeLeadStorageRecord(l);
          if (sanitized.modified) needsCompactRewrite = true;
          filteredLeads.push(sanitized.lead);
        }
        if (needsCompactRewrite) {
          try {
            fs.writeFileSync(LEADS_DATA_FILE, JSON.stringify(filteredLeads), 'utf8');
            console.log('[Storage Server] Compacted leads.json and stripped redundant nested data blobs.');
          } catch {}
        }
        return filteredLeads;
      }
    }
  } catch (err) {
    console.error('Error reading leads.json:', err);
  }
  return [];
}

function writeLeadsToFile(leads: any[]) {
  leadDataRevision++;
  try {
    ensureLeadStorage();
    const cleaned = (Array.isArray(leads) ? leads : []).map(l => sanitizeLeadStorageRecord(l).lead);
    fs.writeFileSync(LEADS_DATA_FILE, JSON.stringify(cleaned), 'utf8');
  } catch (err) {
    console.error('Error writing leads.json:', err);
  }
}

const DELETED_LEADS_FILE = path.join(LEADS_DATA_DIR, 'deleted_leads.json');
const TARGETS_DATA_FILE = path.join(LEADS_DATA_DIR, 'targets.json');
const LEAD_SOURCES_DATA_FILE = path.join(LEADS_DATA_DIR, 'lead_sources.json');
const UNQUALIFIED_REASONS_DATA_FILE = path.join(LEADS_DATA_DIR, 'unqualified_reasons.json');
const LOST_REASONS_DATA_FILE = path.join(LEADS_DATA_DIR, 'lost_reasons.json');
const CUSTOM_FIELDS_DATA_FILE = path.join(LEADS_DATA_DIR, 'custom_fields.json');
const PIPELINE_STAGES_DATA_FILE = path.join(LEADS_DATA_DIR, 'pipeline_stages.json');
const TASKS_DATA_FILE = path.join(LEADS_DATA_DIR, 'tasks.json');
const BOOKING_NOTIFICATIONS_FILE = path.join(LEADS_DATA_DIR, 'booking_notifications.json');
const ACCEPTED_BOOKINGS_FILE = path.join(LEADS_DATA_DIR, 'accepted_bookings.json');
const TAGS_DATA_FILE = path.join(LEADS_DATA_DIR, 'tags.json');

interface PersistedTasksState {
  tasks: TaskItem[];
  deletedIds: string[];
}

function readTasksStateFromFile(): PersistedTasksState {
  try {
    ensureLeadStorage();
    if (fs.existsSync(TASKS_DATA_FILE)) {
      const parsed = JSON.parse(fs.readFileSync(TASKS_DATA_FILE, 'utf8'));
      const deletedIds = Array.isArray(parsed?.deletedIds)
        ? parsed.deletedIds.map((id: any) => String(id).trim()).filter(Boolean)
        : [];
      const deletedSet = new Set(deletedIds);
      const rawTasks = Array.isArray(parsed?.tasks) ? parsed.tasks : Array.isArray(parsed) ? parsed : [];
      const tasks = sanitizeTaskList(rawTasks).filter(t => !deletedSet.has(t.id));
      return { tasks, deletedIds };
    }
  } catch (err) {
    console.warn('Error reading tasks.json:', err);
  }
  return { tasks: [], deletedIds: [] };
}

function writeTasksStateToFile(state: PersistedTasksState): PersistedTasksState {
  const deletedIds = Array.from(new Set((state.deletedIds || []).map(id => String(id).trim()).filter(Boolean))).slice(-500);
  const deletedSet = new Set(deletedIds);
  const tasks = sanitizeTaskList(state.tasks || []).filter(t => !deletedSet.has(t.id));
  const next: PersistedTasksState = { tasks, deletedIds };
  try {
    ensureLeadStorage();
    fs.writeFileSync(TASKS_DATA_FILE, JSON.stringify(next, null, 2), 'utf8');
  } catch (err) {
    console.error('Error writing tasks.json:', err);
  }
  return next;
}

interface StoredSettingsEnvelope<T> {
  value: T;
  isAuthoritative: boolean;
  updatedAt: string | null;
}

function readSettingsFile<T>(
  filePath: string,
  sanitize: (raw: unknown) => T,
  isValidNonEmpty: (val: T) => boolean,
  getDefault: () => T
): StoredSettingsEnvelope<T> {
  try {
    ensureLeadStorage();
    if (fs.existsSync(filePath)) {
      const parsed = JSON.parse(fs.readFileSync(filePath, 'utf8'));
      const rawItems = Array.isArray(parsed) ? parsed : parsed?.items;
      const updatedAt = !Array.isArray(parsed) && typeof parsed?.updatedAt === 'string'
        ? parsed.updatedAt
        : fs.statSync(filePath).mtime.toISOString();
      const cleaned = sanitize(rawItems);
      if (isValidNonEmpty(cleaned)) {
        return { value: cleaned, isAuthoritative: true, updatedAt };
      }
    }
  } catch (err) {
    console.warn(`Error reading ${path.basename(filePath)}:`, err);
  }
  return { value: getDefault(), isAuthoritative: false, updatedAt: null };
}

function writeSettingsFile<T>(
  filePath: string,
  raw: unknown,
  sanitize: (raw: unknown) => T,
  isValidNonEmpty: (val: T) => boolean,
  getDefault: () => T,
  updatedAtInput?: unknown
): { value: T; updatedAt: string } {
  const cleaned = sanitize(raw);
  const next = isValidNonEmpty(cleaned) ? cleaned : getDefault();
  const updatedAt = typeof updatedAtInput === 'string' && updatedAtInput.trim()
    ? updatedAtInput.trim()
    : new Date().toISOString();
  try {
    ensureLeadStorage();
    fs.writeFileSync(filePath, JSON.stringify({ items: next, updatedAt }, null, 2), 'utf8');
  } catch (err) {
    console.error(`Error writing ${path.basename(filePath)}:`, err);
  }
  return { value: next, updatedAt };
}

function propagateLeadFieldRenameToServerStorage(
  renameFn: (leads: any[], oldName: string, newName: string) => { updatedLeads: any[]; changedLeads: any[] },
  renameFrom: unknown,
  renameTo: unknown
): any[] {
  const oldClean = typeof renameFrom === 'string' ? renameFrom.replace(/\s+/g, ' ').trim() : '';
  const newClean = typeof renameTo === 'string' ? renameTo.replace(/\s+/g, ' ').trim() : '';
  if (!oldClean || !newClean || oldClean === newClean) return [];

  const currentLeads = cachedServerLeads.length > 0 ? cachedServerLeads : readLeadsFromFile();
  const { updatedLeads, changedLeads } = renameFn(currentLeads, oldClean, newClean);
  if (changedLeads.length > 0) {
    cachedServerLeads = updatedLeads;
    writeLeadsToFile(updatedLeads);
    broadcastSSE({
      type: 'LEADS_BATCH_UPDATED',
      leads: changedLeads,
      count: changedLeads.length,
      timestamp: new Date().toISOString(),
    });
  }

  // Also keep accepted_bookings.json snapshot synchronized with renamed sources/stages/reasons
  const ledger = readAcceptedBookingsFromFile();
  const ledgerKeys = Object.keys(ledger);
  if (ledgerKeys.length > 0) {
    const ledgerArray = ledgerKeys.map((k) => ({ ...ledger[k], _ledgerKey: k }));
    const { updatedLeads: updatedEntries, changedLeads: changedEntries } = renameFn(
      ledgerArray,
      oldClean,
      newClean
    );
    if (changedEntries.length > 0) {
      const nextLedger: Record<string, AcceptedBookingLedgerEntry> = { ...ledger };
      updatedEntries.forEach((entry: any) => {
        const key = entry._ledgerKey;
        if (!key) return;
        const { _ledgerKey, ...rest } = entry;
        nextLedger[key] = rest as AcceptedBookingLedgerEntry;
      });
      writeAcceptedBookingsToFile(nextLedger);
    }
  }

  return changedLeads;
}

function readBookingNotificationsFromFile(): BookingApprovalNotification[] {
  try {
    ensureLeadStorage();
    if (fs.existsSync(BOOKING_NOTIFICATIONS_FILE)) {
      const parsed = JSON.parse(fs.readFileSync(BOOKING_NOTIFICATIONS_FILE, 'utf8'));
      if (Array.isArray(parsed)) {
        return parsed
          .map(sanitizeBookingNotification)
          .filter((n): n is BookingApprovalNotification => n !== null);
      }
    }
  } catch (err) {
    console.warn('Error reading booking_notifications.json:', err);
  }
  return [];
}

function writeBookingNotificationsToFile(
  notifications: BookingApprovalNotification[]
): BookingApprovalNotification[] {
  const merged = mergeBookingApprovalNotifications([], notifications);
  try {
    ensureLeadStorage();
    fs.writeFileSync(BOOKING_NOTIFICATIONS_FILE, JSON.stringify(merged, null, 2), 'utf8');
  } catch (err) {
    console.error('Error writing booking_notifications.json:', err);
  }
  return merged;
}

function syncAndBroadcastBookingNotificationForLead(lead: any): BookingApprovalNotification | null {
  if (!lead || !lead.id) return null;
  const existingList = readBookingNotificationsFromFile();
  const prev = existingList.find(n => n.leadId === lead.id) || null;
  const built = buildBookingApprovalNotificationFromLead(lead, prev);
  if (!built) return null;
  const saved = writeBookingNotificationsToFile(
    mergeBookingApprovalNotifications(existingList, [built])
  );
  const syncedItem = saved.find(n => n.leadId === lead.id) || built;
  broadcastSSE({
    type: prev ? 'BOOKING_NOTIFICATION_UPDATED' : 'BOOKING_NOTIFICATION_CREATED',
    notification: syncedItem,
    timestamp: new Date().toISOString(),
  });
  return syncedItem;
}

function reconcileAndSaveBookingNotificationsFromLeads(leads: any[]): BookingApprovalNotification[] {
  const existing = readBookingNotificationsFromFile();
  const { notifications, changed } = reconcileBookingApprovalNotifications(existing, leads || []);
  if (!changed) return existing;
  const saved = writeBookingNotificationsToFile(notifications);
  broadcastSSE({
    type: 'BOOKING_NOTIFICATIONS_SYNCED',
    notifications: saved,
    timestamp: new Date().toISOString(),
  });
  return saved;
}

function readAcceptedBookingsFromFile(): Record<string, AcceptedBookingLedgerEntry> {
  try {
    ensureLeadStorage();
    if (fs.existsSync(ACCEPTED_BOOKINGS_FILE)) {
      const parsed = JSON.parse(fs.readFileSync(ACCEPTED_BOOKINGS_FILE, 'utf8'));
      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
        return parsed;
      }
    }
  } catch (err) {
    console.warn('Error reading accepted_bookings.json:', err);
  }
  return {};
}

function writeAcceptedBookingsToFile(
  ledger: Record<string, AcceptedBookingLedgerEntry>
): Record<string, AcceptedBookingLedgerEntry> {
  try {
    ensureLeadStorage();
    fs.writeFileSync(ACCEPTED_BOOKINGS_FILE, JSON.stringify(ledger, null, 2), 'utf8');
  } catch (err) {
    console.error('Error writing accepted_bookings.json:', err);
  }
  return ledger;
}

function readTagsFromFile(): { tags: CrmTagItem[]; isAuthoritative: boolean } {
  try {
    ensureLeadStorage();
    if (fs.existsSync(TAGS_DATA_FILE)) {
      const parsed = JSON.parse(fs.readFileSync(TAGS_DATA_FILE, 'utf8'));
      if (Array.isArray(parsed)) {
        return { tags: sanitizeCrmTagList(parsed), isAuthoritative: true };
      }
    }
  } catch (err) {
    console.warn('Error reading tags.json:', err);
  }
  return { tags: DEFAULT_CRM_TAGS.map(t => ({ ...t })), isAuthoritative: false };
}

function writeTagsToFile(tags: CrmTagItem[]): CrmTagItem[] {
  const clean = sanitizeCrmTagList(tags);
  try {
    ensureLeadStorage();
    fs.writeFileSync(TAGS_DATA_FILE, JSON.stringify(clean, null, 2), 'utf8');
  } catch (err) {
    console.error('Error writing tags.json:', err);
  }
  return clean;
}

function syncAcceptedBookingLedgerForLead(lead: any): Record<string, AcceptedBookingLedgerEntry> {
  const current = readAcceptedBookingsFromFile();
  if (!lead || !lead.id) return current;
  const entry = isAcceptedBookingLead(lead) ? buildAcceptedBookingLedgerEntry(lead) : null;
  const next = mergeAcceptedBookingsLedger(current, entry ? [entry] : [], [lead]);
  if (JSON.stringify(next) !== JSON.stringify(current)) {
    writeAcceptedBookingsToFile(next);
  }
  return next;
}

function reconcileServerLeadsWithAcceptedLedger(leads: any[]): any[] {
  const current = readAcceptedBookingsFromFile();
  const entries: AcceptedBookingLedgerEntry[] = [];
  for (const lead of leads || []) {
    if (isAcceptedBookingLead(lead)) {
      const built = buildAcceptedBookingLedgerEntry(lead);
      if (built) entries.push(built);
    }
  }
  const nextLedger = mergeAcceptedBookingsLedger(current, entries, leads);
  if (JSON.stringify(nextLedger) !== JSON.stringify(current)) {
    writeAcceptedBookingsToFile(nextLedger);
  }
  const { leads: rehydrated } = rehydrateAcceptedBookingsIntoLeads(leads || [], nextLedger);
  return rehydrated;
}

interface PersistedTargetsState {
  branchTargets: Record<string, any>;
  branchUpdatedAt: number;
  employeeTargets: Record<string, any>;
  employeeUpdatedAt: number;
}

function readTargetsFromFile(): PersistedTargetsState {
  try {
    ensureLeadStorage();
    if (fs.existsSync(TARGETS_DATA_FILE)) {
      const parsed = JSON.parse(fs.readFileSync(TARGETS_DATA_FILE, 'utf8'));
      if (parsed && typeof parsed === 'object') {
        return {
          branchTargets: parsed.branchTargets && typeof parsed.branchTargets === 'object' ? parsed.branchTargets : {},
          branchUpdatedAt: Number(parsed.branchUpdatedAt) || 0,
          employeeTargets: parsed.employeeTargets && typeof parsed.employeeTargets === 'object' ? parsed.employeeTargets : {},
          employeeUpdatedAt: Number(parsed.employeeUpdatedAt) || 0,
        };
      }
    }
  } catch (err) {
    console.warn('Error reading targets.json:', err);
  }
  return { branchTargets: {}, branchUpdatedAt: 0, employeeTargets: {}, employeeUpdatedAt: 0 };
}

function writeTargetsToFile(state: PersistedTargetsState): void {
  try {
    ensureLeadStorage();
    fs.writeFileSync(TARGETS_DATA_FILE, JSON.stringify(state, null, 2), 'utf8');
  } catch (err) {
    console.error('Error writing targets.json:', err);
  }
}

function readDeletedLeadIdsFromFile(): Set<string> {
  try {
    if (fs.existsSync(DELETED_LEADS_FILE)) {
      const parsed = JSON.parse(fs.readFileSync(DELETED_LEADS_FILE, 'utf8'));
      if (Array.isArray(parsed)) {
        return new Set(parsed.filter(v => typeof v === 'string' && v.trim()).map(v => v.trim()));
      }
    }
  } catch {}
  return new Set<string>();
}

function recordDeletedLeadIdsToFile(ids: string[]): Set<string> {
  const deletedSet = readDeletedLeadIdsFromFile();
  ids.forEach(id => {
    if (id && String(id).trim()) deletedSet.add(String(id).trim());
  });
  try {
    ensureLeadStorage();
    fs.writeFileSync(DELETED_LEADS_FILE, JSON.stringify(Array.from(deletedSet), null, 2), 'utf8');
  } catch (err) {
    console.error('Error writing deleted_leads.json:', err);
  }
  return deletedSet;
}

const ROUTING_RULES_FILE = path.join(LEADS_DATA_DIR, 'routing_rules.json');

function readRoutingRulesFromFile(): any[] {
  try {
    ensureLeadStorage();
    if (fs.existsSync(ROUTING_RULES_FILE)) {
      const raw = fs.readFileSync(ROUTING_RULES_FILE, 'utf8');
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) return parsed;
    }
  } catch (err) {
    console.error('Error reading routing_rules.json:', err);
  }
  return [];
}

function writeRoutingRulesToFile(rules: any[]) {
  try {
    ensureLeadStorage();
    fs.writeFileSync(ROUTING_RULES_FILE, JSON.stringify(rules, null, 2), 'utf8');
  } catch (err) {
    console.error('Error writing routing_rules.json:', err);
  }
}

let cachedServerLeads: any[] = (() => {
  const fileLeads = readLeadsFromFile();
  const healed = fixExistingFutureDatedLeads(fileLeads);
  const rehydrated = reconcileServerLeadsWithAcceptedLedger(healed.fixedLeads);
  if (healed.fixedCount > 0) {
    console.log(`[Storage Server] Healed ${healed.fixedCount} future-dated leads from leads.json on startup.`);
    writeLeadsToFile(rehydrated);
  }
  return rehydrated;
})();

// ── REAL-TIME SERVER-SENT EVENTS (SSE) SYNCHRONIZATION POOL ──
interface SseClientSession {
  res: express.Response;
  user: any | null;
}

const sseClients = new Set<SseClientSession>();

export function broadcastSSE(data: { type: string; [key: string]: any }) {
  for (const client of sseClients) {
    if (!client.user) continue;
    const targetedEvent = filterSSEEventForRecipient(client.user, data, RAW_STAFF_LIST);
    if (!targetedEvent) continue;
    try {
      client.res.write(`data: ${JSON.stringify(targetedEvent)}\n\n`);
    } catch {
      sseClients.delete(client);
    }
  }
}

// Keep SSE connections active with a 20-second heartbeat
setInterval(() => {
  const heartbeat = `: heartbeat\n\n`;
  for (const client of sseClients) {
    try {
      client.res.write(heartbeat);
    } catch {
      sseClients.delete(client);
    }
  }
}, 20000);

// SSE stream endpoint for instant multi-device synchronization (scoped strictly per authenticated user & role)
app.get('/api/events', (req, res) => {
  const user = extractUserFromRequest(req);
  res.setHeader('Vary', 'Cookie, x-user-id, x-user-role');
  if (!user) {
    return res.status(403).json({
      error: 'Access Restricted',
      message: 'Authentication required to subscribe to real-time CRM lead events.',
      code: 403,
      allowed: false
    });
  }

  res.setHeader('Content-Type', 'text/event-stream');
  res.setHeader('Cache-Control', 'no-cache, no-transform');
  res.setHeader('Connection', 'keep-alive');
  res.setHeader('X-Accel-Buffering', 'no');
  res.flushHeaders();

  const clientSession: SseClientSession = { res, user };
  res.write(`data: ${JSON.stringify({ type: 'CONNECTED', userId: user.id, role: user.role, timestamp: new Date().toISOString() })}\n\n`);
  sseClients.add(clientSession);

  req.on('close', () => {
    sseClients.delete(clientSession);
  });
});

// ── 99ACRES REAL ESTATE LEADS WEBHOOK INGESTION ──
// Accepts GET (verification/ping) and POST (live lead delivery from 99acres)
app.get(['/api/webhooks/99acres', '/api/webhooks/99acres/'], (req, res) => {
  return res.status(200).json({
    status: 'active',
    portal: '99acres',
    service: 'Growmore CRM 99acres Webhook Gateway',
    timestamp: new Date().toISOString(),
    message: '99acres Webhook receiver is active and ready to receive real-time leads via POST.'
  });
});

app.post(['/api/webhooks/99acres', '/api/webhooks/99acres/'], (req, res) => {
  try {
    let payload: any = req.body && typeof req.body === 'object' ? req.body : {};
    const query = req.query || {};

    // Support raw XML body or urlencoded `xml` field from 99acres My99acres / XML push
    const rawXmlString =
      typeof req.body === 'string' && req.body.includes('<')
        ? req.body
        : (typeof payload.xml === 'string' ? payload.xml : (typeof payload.XML === 'string' ? payload.XML : ''));

    const extractXmlTag = (xml: string, tags: string[]): string => {
      if (!xml) return '';
      for (const tag of tags) {
        const re = new RegExp(`<${tag}[^>]*>(?:<!\\[CDATA\\[)?([\\s\\S]*?)(?:\\]\\]>)?<\\/${tag}>`, 'i');
        const m = xml.match(re);
        if (m && m[1] && m[1].trim()) return m[1].trim();
      }
      return '';
    };

    if (rawXmlString) {
      payload = {
        ...payload,
        name: payload.name || extractXmlTag(rawXmlString, ['Name', 'ClientName', 'CustomerName', 'LeadName']),
        email: payload.email || extractXmlTag(rawXmlString, ['Email', 'EmailId', 'UserEmail']),
        phone: payload.phone || extractXmlTag(rawXmlString, ['Phone', 'Mobile', 'ContactNo', 'ContactNumber', 'MobileNo', 'Tel']),
        notes: payload.notes || extractXmlTag(rawXmlString, ['Comments', 'Notes', 'Remark', 'Description', 'Query']),
        project_name: payload.project_name || extractXmlTag(rawXmlString, ['ProjectName', 'ProjName', 'PropertyName', 'Project']),
        address: payload.address || extractXmlTag(rawXmlString, ['Address', 'City', 'Location']),
        query_id: payload.query_id || extractXmlTag(rawXmlString, ['QueryId', 'QryId', 'LeadId', 'Id']),
        budget: payload.budget || extractXmlTag(rawXmlString, ['Budget', 'Price']),
        property: payload.property || extractXmlTag(rawXmlString, ['PropertyType', 'BHK', 'PropType']),
        projectid: payload.projectid || extractXmlTag(rawXmlString, ['ProjectId', 'ProjId']),
        propertyid: payload.propertyid || extractXmlTag(rawXmlString, ['PropertyId', 'PropId'])
      };
    }

    // 99acres can deliver fields via JSON, XML, form-data, or urlencoded query
    const rawName = payload.name || payload.client_name || payload.customer_name || payload.userName || payload.lead_name || payload.CntctDtl?.Name || query.name || '99acres Inquirer';
    const rawEmail = payload.email || payload.user_email || payload.email_id || payload.CntctDtl?.Email || query.email || '';

    const rawNotes = payload.notes || payload.about || payload.requirement || payload.comments || payload.remark || payload.details || payload.message || payload.query || '';
    const rawAddress = payload.address || payload.city || payload.location || '';
    const rawPropertyType = payload.property || payload.propertyType || payload.bhk || '1 BHK';
    const rawProjectId = payload.projectid || payload.projectId || '';
    const rawPropertyId = payload.propertyid || payload.propertyId || '';

    // Collect nested/array/object phone candidates safely
    const cntctArrFirst = Array.isArray(payload.CntctDtl) ? payload.CntctDtl[0] : payload.CntctDtl;
    const candidatePhones: any[] = [
      payload.mobile,
      payload.contact_no,
      payload.contactNo,
      payload.contact_number,
      payload.contactNumber,
      payload.phone_no,
      payload.phoneNo,
      payload.phone_number,
      payload.phoneNumber,
      payload.mobile_no,
      payload.mobileNo,
      payload.mobile_number,
      payload.mobileNumber,
      payload.user_mobile,
      payload.userMobile,
      payload.user_phone,
      payload.userPhone,
      payload.sender_phone,
      payload.senderPhone,
      payload.client_mobile,
      payload.clientMobile,
      payload.client_phone,
      payload.clientPhone,
      payload.customer_mobile,
      payload.customerMobile,
      payload.customer_phone,
      payload.customerPhone,
      payload.buyer_mobile,
      payload.buyerMobile,
      payload.buyer_phone,
      payload.buyerPhone,
      payload.enquirer_mobile,
      payload.enquirer_phone,
      payload.lead_mobile,
      payload.leadMobile,
      payload.lead_phone,
      payload.leadPhone,
      payload.whatsapp,
      payload.whatsapp_no,
      payload.whatsappNo,
      payload.alternate_phone,
      payload.alternatePhone,
      payload.alt_phone,
      payload.altPhone,
      payload.contact,
      payload.Contact,
      payload.Mobile,
      payload.Phone,
      payload.Tel,
      payload.tel,
      payload.mob,
      payload.lead_details?.mobile,
      payload.lead_details?.phone,
      payload.lead_details?.sender_phone,
      payload.lead_details?.contact_no,
      cntctArrFirst?.Phone,
      cntctArrFirst?.Mobile,
      cntctArrFirst?.phone,
      cntctArrFirst?.mobile,
      cntctArrFirst?.Mob,
      cntctArrFirst?.Tel,
      cntctArrFirst?.Contact,
      payload.contact_details?.phone,
      payload.contact_details?.mobile,
      payload.contactDetails?.phone,
      payload.contactDetails?.mobile,
      payload.data?.mobile,
      payload.data?.phone,
      payload.data?.contact_no,
      payload.data?.contactNo,
      payload.lead?.mobile,
      payload.lead?.phone,
      payload.enquiry?.mobile,
      payload.enquiry?.phone,
      payload.user?.mobile,
      payload.user?.phone,
      payload.buyer?.mobile,
      payload.buyer?.phone,
      payload.response?.CntctDtl?.Phone,
      payload.response?.CntctDtl?.Mobile,
      query.mobile,
      query.phone,
      query.contact_no,
      query.contactNo,
      payload.phone
    ];

    // Deep recursive fallback: scan any key matching phone/mobile/contact/tel/whatsapp/mob
    const collectPhoneCandidates = (obj: any, depth = 0) => {
      if (!obj || typeof obj !== 'object' || depth > 4) return;
      if (Array.isArray(obj)) {
        for (const item of obj) collectPhoneCandidates(item, depth + 1);
        return;
      }
      for (const [k, v] of Object.entries(obj)) {
        if (!v) continue;
        if (typeof v === 'object') {
          collectPhoneCandidates(v, depth + 1);
        } else if (/phone|mobile|contact|cell|tel|whatsapp|mob/i.test(k) && !/name|person|email|id|status|type|time|date|masked/i.test(k)) {
          candidatePhones.push(v);
        }
      }
    };
    collectPhoneCandidates(payload);
    collectPhoneCandidates(query);

    const extractPhoneString = (cand: any): string => {
      if (!cand) return '';
      if (Array.isArray(cand)) {
        for (const item of cand) {
          const res = extractPhoneString(item);
          if (res) return res;
        }
        return '';
      }
      if (typeof cand === 'object') {
        const code = cand.code || cand.countryCode || cand.country_code || cand.isd || '';
        const num = cand.number || cand.phone || cand.mobile || cand.value || cand.no || '';
        return `${code}${num}`;
      }
      return String(cand).trim();
    };

    let normalizedPhone = '';
    let fallbackInternationalOrLandline = '';
    for (const cand of candidatePhones) {
      const rawStr = extractPhoneString(cand);
      if (!rawStr) continue;
      const clean = rawStr.replace(/\D/g, '');
      if (clean.length >= 10) {
        const last10 = clean.slice(-10);
        if (/^[6-9]\d{9}$/.test(last10)) {
          normalizedPhone = `+91 ${last10.slice(0, 5)} ${last10.slice(5)}`;
          break;
        }
      }
      // Preserve valid international (e.g. +971..., +1..., +44...) or landline/virtual numbers (>= 7 digits)
      if (!fallbackInternationalOrLandline && clean.length >= 7 && clean.length <= 15) {
        fallbackInternationalOrLandline = rawStr.startsWith('+') ? `+${clean}` : (clean.length > 10 ? `+${clean}` : clean);
      }
    }

    // Fallback 1: Extract 10-digit mobile from email (e.g. 9004360865@99acres.com)
    if (!normalizedPhone && rawEmail) {
      const emailMatch = String(rawEmail).match(/([6-9]\d{9})/);
      if (emailMatch) {
        const p10 = emailMatch[1];
        normalizedPhone = `+91 ${p10.slice(0, 5)} ${p10.slice(5)}`;
      }
    }

    // Fallback 2: Extract 10-digit mobile from notes (supports spaces/hyphens inside digits)
    if (!normalizedPhone && rawNotes) {
      const notesMatch = String(rawNotes).match(/(?:phone|mobile|contact|call|cell|tel|wa)?[:\s\-]*((?:\+?91[\s\-]?)?[6-9](?:[\s\-]?\d){9})/i);
      if (notesMatch) {
        const p10 = notesMatch[1].replace(/\D/g, '').slice(-10);
        if (/^[6-9]\d{9}$/.test(p10)) {
          normalizedPhone = `+91 ${p10.slice(0, 5)} ${p10.slice(5)}`;
        }
      }
    }

    if (!normalizedPhone && fallbackInternationalOrLandline) {
      normalizedPhone = fallbackInternationalOrLandline;
    }

    let rawProject = payload.project_name || payload.projectName || payload.property_name || payload.project || payload.prop_name || payload.propertyName || query.project || '';
    if (!rawProject || rawProject === 'Boisar Township') {
      const match = typeof rawNotes === 'string' && rawNotes.match(/(?:Sale in|Inquiry for|Project:?)\s+([^,]+)/i);
      if (match) {
        rawProject = match[1].trim();
      } else if (rawAddress) {
        rawProject = String(rawAddress).trim();
      } else {
        rawProject = 'Boisar Township';
      }
    }

    const rawBudget = payload.budget || payload.price || '₹ 15 L - 25 L';
    const externalQueryId = payload.query_id || payload.lead_id || payload.queryId || payload.id || `99a_${Date.now()}`;

    const noteParts: string[] = [];
    if (rawNotes) noteParts.push(String(rawNotes));
    if (rawAddress) noteParts.push(`Address: ${rawAddress}`);
    if (rawProjectId) noteParts.push(`Project ID: ${rawProjectId}`);
    if (rawPropertyId) noteParts.push(`Property ID: ${rawPropertyId}`);
    const fullNotes = noteParts.length > 0 ? `${noteParts.join(' | ')} (Query ID: ${externalQueryId})` : `Registered lead via 99acres (Query ID: ${externalQueryId})`;

    console.log('[99acres Webhook] Incoming lead received:', {
      externalQueryId,
      name: rawName,
      phone: normalizedPhone,
      email: rawEmail,
      project: rawProject,
      notes: rawNotes
    });

    let currentServerLeads = [...cachedServerLeads];
    if (currentServerLeads.length === 0) {
      currentServerLeads = readLeadsFromFile();
    }

    // Deduplication check: if same 99acres query_id already exists without a phone, backfill phone instead of ignoring
    const existingByQueryIdx = currentServerLeads.findIndex(
      l =>
        (l.externalQueryId && String(l.externalQueryId) === String(externalQueryId)) ||
        (l.data?.externalQueryId && String(l.data.externalQueryId) === String(externalQueryId))
    );
    if (existingByQueryIdx !== -1) {
      const existingLead = currentServerLeads[existingByQueryIdx];
      const existingDigits = String(existingLead.phone || '').replace(/\D/g, '');
      if (normalizedPhone && existingDigits.length < 7) {
        const updatedLead = {
          ...existingLead,
          phone: normalizedPhone,
          isInvalidPhone: false,
          phoneValidationStatus: 'VALID',
          data: existingLead.data
            ? {
                ...existingLead.data,
                phone: normalizedPhone,
                isInvalidPhone: false,
                phoneValidationStatus: 'VALID'
              }
            : existingLead.data
        };
        currentServerLeads[existingByQueryIdx] = updatedLead;
        cachedServerLeads = currentServerLeads;
        writeLeadsToFile(currentServerLeads);
        broadcastSSE({
          type: 'LEAD_UPDATED',
          lead: updatedLead,
          timestamp: new Date().toISOString()
        });
        console.log(`[99acres Webhook] Backfilled missing phone ${normalizedPhone} for existing lead ${updatedLead.id} (Query ID ${externalQueryId})`);
        return res.status(200).json({
          success: true,
          status: 'SUCCESS',
          code: 200,
          message: 'Phone number updated on existing lead',
          leadId: updatedLead.id
        });
      }
      console.log(`[99acres Webhook] Duplicate lead ignored for query ID ${externalQueryId}`);
      return res.status(200).json({
        success: true,
        status: 'SUCCESS',
        code: 200,
        message: 'Lead already ingested'
      });
    }

    const isRecentPhoneDup = currentServerLeads.some(l =>
      normalizedPhone && l.phone === normalizedPhone && l.source === '99acres' && Date.now() - new Date(l.createdAt || l.createdDate || 0).getTime() < 5 * 60 * 1000
    );
    if (isRecentPhoneDup) {
      console.log(`[99acres Webhook] Recent duplicate phone ignored for query ID ${externalQueryId}`);
      return res.status(200).json({
        success: true,
        status: 'SUCCESS',
        code: 200,
        message: 'Lead already ingested'
      });
    }

    // Same phone number: keep existing Lead ID & attach new project/stage instead of creating a new ID
    const norm10 = normalizePhone10Digits(normalizedPhone);
    const existingIdx = norm10.length === 10
      ? currentServerLeads.findIndex(l => normalizePhone10Digits(l.phone || l.contactNo) === norm10)
      : -1;
    if (existingIdx !== -1) {
      const resolvedProj = rawProject || '99acres Enquiry';
      const updatedExisting = attachDuplicateEnquiryToExisting(currentServerLeads[existingIdx], {
        projectInterested: resolvedProj,
        source: '99acres',
        campaign: '99acres Webhook',
        stage: 'New Lead'
      });
      currentServerLeads[existingIdx] = updatedExisting;
      cachedServerLeads = currentServerLeads;
      writeLeadsToFile(currentServerLeads);
      return res.status(200).json({
        success: true,
        status: 'SUCCESS',
        code: 200,
        lead: updatedExisting,
        reEnquired: true,
        message: `Existing phone matched Lead #${updatedExisting.displayId || updatedExisting.id}; kept same ID and recorded project ${resolvedProj}.`
      });
    }

    const seqNum = getNextLeadSequenceNumber();
    const seqStr = String(seqNum);
    const newId = seqStr;

    const newLead = sanitizeLeadInsertTimestamps({
      id: newId,
      displayId: seqStr,
      displayIdCompact: seqStr,
      seqNumber: seqNum,
      seqStr,
      externalQueryId: String(externalQueryId),
      name: String(rawName).trim(),
      phone: normalizedPhone,
      email: rawEmail ? String(rawEmail).trim() : '',
      city: rawAddress ? String(rawAddress).trim() : 'Palghar / Boisar',
      propertyType: String(rawPropertyType).trim(),
      transactionType: 'Buy',
      projectInterested: rawProject,
      source: '99acres',
      budget: rawBudget,
      status: 'New Lead',
      subStatus: 'Warm',
      priority: 'High',
      createdDate: new Date().toISOString().split('T')[0],
      assignedStaffId: 'unassigned',
      assignedTo: 'Unassigned',
      notes: fullNotes,
      visitHistory: [],
      followUpHistory: []
    });

    currentServerLeads.unshift(newLead);
    cachedServerLeads = currentServerLeads;
    writeLeadsToFile(currentServerLeads);

    broadcastSSE({
      type: 'LEAD_CREATED',
      lead: newLead,
      timestamp: new Date().toISOString()
    });

    console.log(`[99acres Webhook] Successfully ingested lead ${newLead.id} (${newLead.name}, ${newLead.phone}) for project ${newLead.projectInterested}`);

    return res.status(200).json({
      success: true,
      status: 'SUCCESS',
      code: 200,
      message: 'Lead received and processed successfully',
      leadId: newLead.id
    });
  } catch (err: any) {
    console.error('[99acres Webhook] Error processing 99acres lead:', err);
    return res.status(500).json({
      success: false,
      error: 'Internal server error processing 99acres webhook',
      message: err?.message
    });
  }
});

const getSortedLeadView = createLeadSortCache<any>();

// GET /api/leads - Server-side sorting across full dataset with pagination
app.get('/api/leads', (req, res) => {
  try {
    // Authorization middleware runs first. Revalidate every request against the
    // current authority; unchanged refreshes avoid sorting/serializing all leads.
    const reqUser = extractUserFromRequest(req);
    const reqScopeKey = reqUser ? `${reqUser.id || 'user'}:${reqUser.role || ''}` : 'anon';
    const queryHash = createHash('sha256').update(`${reqScopeKey}|${req.originalUrl}`).digest('hex').slice(0, 24);
    const etag = `W/"leads-${leadCacheEpoch}-${leadDataRevision}-${queryHash}"`;
    res.setHeader('Cache-Control', 'private, no-cache');
    res.setHeader('Vary', 'Cookie, x-user-id, x-user-role');
    res.setHeader('ETag', etag);
    if ((req.get('If-None-Match') || '').split(',').map(value => value.trim()).includes(etag)) {
      return res.status(304).end();
    }
    const {
      sortBy = 'id',
      sortOrder = 'asc',
      order,
      page = '1',
      limit = '25',
      pageSize,
      search = '',
      q,
      status = 'All',
      project = '',
      branch = '',
      all = 'false'
    } = req.query;

    if (reqUser && branch && String(branch).toLowerCase() !== 'all') {
      const branchAccess = validateBookingBranchQueryAccess(reqUser, String(branch), RAW_STAFF_LIST);
      if (!branchAccess.allowed) {
        return res.status(403).json({
          error: 'Access Restricted',
          message: branchAccess.reason,
          code: 403,
          allowed: false
        });
      }
    }

    let results = cachedServerLeads;
    if (results.length === 0) {
      results = readLeadsFromFile();
      cachedServerLeads = results;
    }

    // Apply branch & role scoping when an authenticated CRM user is identified
    if (reqUser && !canUserViewAllBranchBookings(reqUser)) {
      results = getUserScopedLeads(results, reqUser, false).filter(l => {
        if (isLeadBookingOrCancelledRecord(l)) {
          return canUserAccessBookingRecord(reqUser, l, RAW_STAFF_LIST);
        }
        return true;
      });
    }

    if (branch && String(branch).toLowerCase() !== 'all') {
      const targetBranchLower = normalizeBookingBranchName(String(branch)).toLowerCase();
      results = results.filter(l => resolveBookingRecordBranchAndOwners(l, RAW_STAFF_LIST).branch.toLowerCase() === targetBranchLower);
    }

    // Status filter
    if (status && status !== 'All') {
      const st = String(status).toLowerCase().trim();
      if (st === 'follow-up' || st === 'follow up' || st === 'followup' || st === 'followups' || st === 'followup scheduled') {
        results = results.filter(l => isLeadEligibleForFollowupList(l));
      } else {
        results = results.filter(l => (l.status || '').toLowerCase() === st);
      }
    }

    // Project filter
    if (project) {
      const pr = String(project).toLowerCase();
      results = results.filter(l => (l.projectInterested || l.project || '').toLowerCase().includes(pr));
    }

    // Search query
    const searchQuery = String(search || q || '').toLowerCase().trim();
    if (searchQuery) {
      results = results.filter(l =>
        (l.name || '').toLowerCase().includes(searchQuery) ||
        (l.phone || '').includes(searchQuery) ||
        (l.id || '').toLowerCase().includes(searchQuery) ||
        (l.displayId || '').toLowerCase().includes(searchQuery) ||
        (l.email || '').toLowerCase().includes(searchQuery) ||
        (l.projectInterested || '').toLowerCase().includes(searchQuery)
      );
    }

    // Sorting across full dataset
    const effectiveOrder = String(order || sortOrder).toLowerCase();
    const isAsc = effectiveOrder !== 'desc';
    const field = String(sortBy).toLowerCase();

    const unfiltered = !searchQuery && !project && !branch && (!status || status === 'All') && (!reqUser || canUserViewAllBranchBookings(reqUser));
    const compareLeads = (a: any, b: any) => {
      if (field === 'name') {
        const nameA = (a.name || '').trim().toLowerCase();
        const nameB = (b.name || '').trim().toLowerCase();
        const cmp = nameA.localeCompare(nameB);
        return isAsc ? cmp : -cmp;
      }
      if (field === 'id' || field === 'leadid' || field === 'lead_id') {
        const numA = (a.seqNumber !== undefined ? a.seqNumber : parseInt(String(a.displayId || a.id || '').replace(/\D/g, '') || '0', 10));
        const numB = (b.seqNumber !== undefined ? b.seqNumber : parseInt(String(b.displayId || b.id || '').replace(/\D/g, '') || '0', 10));
        if (numA !== numB) {
          return isAsc ? numA - numB : numB - numA;
        }
        return isAsc ? String(a.id || '').localeCompare(String(b.id || '')) : String(b.id || '').localeCompare(String(a.id || ''));
      }
      if (field === 'date' || field === 'createddate' || field === 'created_date' || field === 'received' || field === 'received_on') {
        const timeA = new Date(a.createdDate || a.createdAt || a.fetchedAt || 0).getTime();
        const timeB = new Date(b.createdDate || b.createdAt || b.fetchedAt || 0).getTime();
        return isAsc ? timeA - timeB : timeB - timeA;
      }
      return 0;
    };
    results = unfiltered
      ? getSortedLeadView(results, `${field}:${isAsc}`, compareLeads)
      : [...results].sort(compareLeads);

    const total = results.length;

    // Full dataset hydration for authoritative client synchronization
    if (all === 'true' || limit === 'all' || pageSize === 'all') {
      return res.json({
        success: true,
        leads: results,
        total,
        page: 1,
        limit: total,
        totalPages: 1,
        sortBy: field,
        sortOrder: isAsc ? 'asc' : 'desc'
      });
    }

    const pageNum = Math.max(1, parseInt(String(page), 10) || 1);
    const effectiveLimit = Math.max(1, parseInt(String(pageSize || limit), 10) || 25);
    const totalPages = Math.ceil(total / effectiveLimit) || 1;
    const startIndex = (pageNum - 1) * effectiveLimit;
    const paginated = results.slice(startIndex, startIndex + effectiveLimit);

    return res.json({
      success: true,
      leads: paginated,
      total,
      page: pageNum,
      limit: effectiveLimit,
      totalPages,
      sortBy: field,
      sortOrder: isAsc ? 'asc' : 'desc'
    });
  } catch (err: any) {
    console.error('Error in /api/leads:', err);
    return res.status(500).json({ error: 'Failed to retrieve leads', message: err.message });
  }
});

// POST /api/leads/validate-phone - Backend helper for validating Indian mobile numbers
app.post('/api/leads/validate-phone', (req, res) => {
  const { phone } = req.body || {};
  const check = validateAndNormalizeIndianPhone(phone);
  if (!check.isValid) {
    return res.status(400).json({
      error: 'Invalid phone number',
      message: check.error,
      isValid: false,
      field: 'phone'
    });
  }
  return res.json({
    success: true,
    isValid: true,
    normalized: check.normalized,
    phone10: check.phone10
  });
});

// POST /api/leads - Create new lead with server-side Indian phone validation & normalization
app.post('/api/leads', (req, res) => {
  try {
    const {
      name,
      phone,
      email,
      projectInterested,
      propertyType,
      transactionType,
      budget,
      source,
      assignedStaffId,
      assignedTo,
      notes
    } = req.body;

    if (!name || typeof name !== 'string' || !name.trim()) {
      return res.status(400).json({ error: 'Lead name is required', field: 'name' });
    }

    if (!phone || typeof phone !== 'string' || !phone.trim()) {
      return res.status(400).json({
        error: 'Invalid phone number',
        message: 'Phone number is required.',
        field: 'phone'
      });
    }

    // Server-side Phone Validation: 10-digit Indian mobile starting with 6-9, with optional +91 prefix
    const phoneCheck = validateAndNormalizeIndianPhone(phone);
    if (!phoneCheck.isValid) {
      return res.status(400).json({
        error: 'Invalid phone number',
        message: phoneCheck.error,
        field: 'phone'
      });
    }

    // Normalize phone before saving
    const normalizedPhone = phoneCheck.normalized;

    // Extract requesting user to enforce role-based assignee restrictions on server
    const requestingUser = extractUserFromRequest(req) || (req.body.currentUser ? req.body.currentUser : null);

    // Enforce Assignee permissions on the server:
    // Telecallers and Sales Executives can assign only to themselves or to their branch team (NEVER to the MD / Super Admin)
    if (requestingUser) {
      const authCheck = isLeadAssigneeAllowed(requestingUser, assignedStaffId, RAW_STAFF_LIST);
      if (!authCheck.allowed) {
        return res.status(403).json({
          error: 'Forbidden',
          message: authCheck.reason || 'You do not have permission to assign leads to this executive.',
          field: 'assignedStaffId'
        });
      }
    }

    // Resolve final staff assignment:
    // If not specified by telecaller/sales exec, default to themselves rather than MD Sandeep Sharma!
    let finalAssignedStaffId = assignedStaffId;
    let finalAssignedTo = assignedTo;

    if (!finalAssignedStaffId) {
      if (requestingUser && !isSuperAdminOrDirector(requestingUser)) {
        finalAssignedStaffId = requestingUser.id;
        finalAssignedTo = requestingUser.name;
      } else {
        finalAssignedStaffId = 'emp_1';
        finalAssignedTo = 'Sandeep Sharma';
      }
    } else if (!finalAssignedTo) {
      const match = RAW_STAFF_LIST.find(s => s.id === finalAssignedStaffId);
      finalAssignedTo = match ? match.name : 'Assigned Staff';
    }

    let currentServerLeads = [...cachedServerLeads];
    if (currentServerLeads.length === 0) {
      currentServerLeads = readLeadsFromFile();
    }

    // Same phone number: keep existing Lead ID & attach new project/stage instead of creating a new ID
    const norm10 = normalizePhone10Digits(normalizedPhone);
    const existingIdx = norm10.length === 10
      ? currentServerLeads.findIndex(l => normalizePhone10Digits(l.phone || l.contactNo) === norm10)
      : -1;
    if (existingIdx !== -1) {
      const incomingSource = normalizeLeadSourceValue(source ?? req.body.leadSource, { fallback: 'Walk-in' });
      const updatedExisting = attachDuplicateEnquiryToExisting(currentServerLeads[existingIdx], {
        projectInterested: projectInterested || 'Boisar Township',
        source: incomingSource,
        stage: req.body.stage || req.body.status || 'New Lead'
      });
      currentServerLeads[existingIdx] = updatedExisting;
      cachedServerLeads = currentServerLeads;
      writeLeadsToFile(currentServerLeads);
      return res.status(200).json({
        success: true,
        lead: updatedExisting,
        reEnquired: true,
        message: `Existing phone matched Lead #${updatedExisting.displayId || updatedExisting.id}; kept same ID.`
      });
    }

    const seqNum = getNextLeadSequenceNumber();
    const seqStr = String(seqNum);
    const newId = req.body.id && !/^L-\d{6,}/.test(req.body.id) && !/^fb_\d{6,}/.test(req.body.id) ? req.body.id : seqStr;

    const canonicalSource = normalizeLeadSourceValue(source ?? req.body.leadSource, { fallback: 'Walk-in' });
    const newLead = sanitizeLeadInsertTimestamps({
      id: newId,
      displayId: seqStr,
      displayIdCompact: seqStr,
      seqNumber: seqNum,
      seqStr,
      name: name.trim(),
      phone: normalizedPhone,
      email: email ? String(email).trim() : '',
      city: 'Palghar / Boisar',
      propertyType: propertyType || '1 BHK',
      transactionType: transactionType || 'Buy',
      projectInterested: projectInterested || 'Boisar Township',
      source: canonicalSource,
      leadSource: canonicalSource,
      budget: budget || '₹ 15 L - 25 L',
      status: 'New Lead',
      subStatus: 'Warm',
      priority: 'High',
      createdDate: new Date().toISOString().split('T')[0],
      assignedStaffId: finalAssignedStaffId,
      assignedTo: finalAssignedTo,
      isManuallyAssigned: true,
      transferLocked: true,
      notes: notes || `Directly registered lead with validated Indian phone ${normalizedPhone}`,
      visitHistory: [],
      followUpHistory: []
    });

    currentServerLeads.unshift(newLead);
    cachedServerLeads = currentServerLeads;
    writeLeadsToFile(currentServerLeads);

    broadcastSSE({
      type: 'LEAD_CREATED',
      lead: newLead,
      timestamp: new Date().toISOString()
    });

    console.log(`[Leads API] Saved lead #${newLead.id} with normalized phone ${normalizedPhone}`);

    return res.status(201).json({
      success: true,
      message: 'Lead created successfully',
      lead: newLead
    });
  } catch (err: any) {
    console.error('Error creating lead:', err);
    return res.status(500).json({ error: 'Failed to create lead', message: err.message });
  }
});

// GET /api/bookings - Branch & role restricted list of bookings (active + cancelled)
app.get('/api/bookings', (req, res) => {
  try {
    const reqUser = extractUserFromRequest(req);
    const { branch, status, search = '' } = req.query;
    const requestedBranch = branch ? String(branch) : undefined;

    const branchAccess = validateBookingBranchQueryAccess(reqUser, requestedBranch, RAW_STAFF_LIST);
    if (!branchAccess.allowed) {
      return res.status(branchAccess.status || 403).json({
        error: 'Access Restricted',
        message: branchAccess.reason,
        code: 403,
        allowed: false,
        userBranch: branchAccess.userBranch
      });
    }

    let sourceLeads = [...cachedServerLeads];
    if (sourceLeads.length === 0) {
      sourceLeads = readLeadsFromFile();
      cachedServerLeads = sourceLeads;
    }

    const allBookingLeads = sourceLeads.filter(l => isLeadBookingOrCancelledRecord(l));
    let scopedBookings = scopeBookingRecordsForUser(allBookingLeads, reqUser, RAW_STAFF_LIST);

    if (requestedBranch && normalizeBookingBranchName(requestedBranch) !== 'All') {
      const targetLower = normalizeBookingBranchName(requestedBranch).toLowerCase();
      scopedBookings = scopedBookings.filter(
        b => resolveBookingRecordBranchAndOwners(b, RAW_STAFF_LIST).branch.toLowerCase() === targetLower
      );
    }

    if (status && String(status).toLowerCase() !== 'all') {
      const stFilter = String(status).toLowerCase().trim();
      scopedBookings = scopedBookings.filter(b => {
        const bSt = String(b.bookingApprovalStatus || b.bookingStatus || b.status || '').toLowerCase();
        return bSt.includes(stFilter);
      });
    }

    const q = String(search || '').toLowerCase().trim();
    if (q) {
      scopedBookings = scopedBookings.filter(b =>
        String(b.bookingCustomerName || b.name || '').toLowerCase().includes(q) ||
        String(b.id || '').toLowerCase().includes(q) ||
        String(b.bookingProjectName || b.projectInterested || '').toLowerCase().includes(q) ||
        String(b.assignedTo || b.bookingApprovalRequestedBy || '').toLowerCase().includes(q) ||
        String(b.invoiceNumber || '').toLowerCase().includes(q)
      );
    }

    const enriched = scopedBookings.map(b => ({
      ...b,
      resolvedBranch: resolveBookingRecordBranchAndOwners(b, RAW_STAFF_LIST).branch
    }));

    return res.json({
      success: true,
      bookings: enriched,
      total: enriched.length,
      userBranch: getUserBookingBranch(reqUser, RAW_STAFF_LIST),
      scope: canUserViewAllBranchBookings(reqUser) ? 'all_branches' : 'branch_restricted'
    });
  } catch (err: any) {
    console.error('Error in GET /api/bookings:', err);
    return res.status(500).json({ error: 'Failed to retrieve bookings', message: err.message });
  }
});

// GET /api/bookings/:id - Branch & role restricted single booking lookup
app.get('/api/bookings/:id', (req, res) => {
  try {
    const reqUser = extractUserFromRequest(req);
    if (!reqUser) {
      return res.status(403).json({
        error: 'Access Restricted',
        message: 'Authentication required to view booking details.',
        code: 403,
        allowed: false
      });
    }

    let sourceLeads = [...cachedServerLeads];
    if (sourceLeads.length === 0) {
      sourceLeads = readLeadsFromFile();
      cachedServerLeads = sourceLeads;
    }

    const rawParam = String(req.params.id || '').trim();
    const cleanId = rawParam.replace(/^BK-/i, '').replace(/^#/, '').trim();
    const found = sourceLeads.find(l =>
      isLeadBookingOrCancelledRecord(l) &&
      (String(l.id || '') === rawParam ||
        String(l.id || '').replace(/^#/, '') === cleanId ||
        String(l.displayId || '').replace(/^#/, '') === cleanId)
    );

    if (!found) {
      return res.status(404).json({ error: 'Booking not found', id: rawParam });
    }

    if (!canUserAccessBookingRecord(reqUser, found, RAW_STAFF_LIST)) {
      const bookingBranch = resolveBookingRecordBranchAndOwners(found, RAW_STAFF_LIST).branch;
      const userBranch = getUserBookingBranch(reqUser, RAW_STAFF_LIST);
      return res.status(403).json({
        error: 'Access Restricted',
        message: `Access Restricted: Booking belongs to ${bookingBranch} Branch. Your access is limited to ${userBranch} Branch.`,
        code: 403,
        allowed: false
      });
    }

    return res.json({
      success: true,
      booking: {
        ...found,
        resolvedBranch: resolveBookingRecordBranchAndOwners(found, RAW_STAFF_LIST).branch
      }
    });
  } catch (err: any) {
    console.error('Error in GET /api/bookings/:id:', err);
    return res.status(500).json({ error: 'Failed to retrieve booking details', message: err.message });
  }
});

// POST /api/bookings - Submit a booking with backend validation for mandatory Carpet Area & Other Charges
app.post('/api/bookings', (req, res) => {
  try {
    const reqUser = extractUserFromRequest(req);
    const branchAccess = validateBookingBranchQueryAccess(reqUser, req.body?.branch, RAW_STAFF_LIST);
    if (!branchAccess.allowed) {
      return res.status(branchAccess.status || 403).json({
        error: 'Access Restricted',
        message: branchAccess.reason,
        code: 403,
        allowed: false,
      });
    }

    const payload = req.body?.booking || req.body?.lead || req.body;
    if (!payload || (!payload.id && !payload.leadId && !payload.displayId)) {
      return res.status(400).json({ error: 'Booking payload with lead id is required' });
    }

    if (reqUser && (isBookingAccountantUser(reqUser) || !canUserEditBookingForm(reqUser, payload, RAW_STAFF_LIST))) {
      const earlyBookingAccess = validateBookingFormEditAccess(reqUser, 'create_or_submit', null, payload, RAW_STAFF_LIST);
      if (!earlyBookingAccess.allowed) {
        return res.status(earlyBookingAccess.status || 403).json({
          error: 'Access Restricted',
          message: earlyBookingAccess.reason,
          code: 403,
          allowed: false,
        });
      }
    }

    const validation = validateBookingMandatoryFields(payload);
    const tokenValidation = validateBookingTokenFieldsIfPresent(payload, { required: false });
    if (!validation.valid || !tokenValidation.valid) {
      return res.status(400).json({
        error: 'Validation Error',
        message: [validation.message, tokenValidation.error].filter(Boolean).join(' '),
        fieldErrors: {
          ...validation.errors,
          ...(tokenValidation.error ? { tokenAmount: tokenValidation.error } : {}),
        },
        code: 400,
      });
    }

    let currentServerLeads = [...cachedServerLeads];
    if (currentServerLeads.length === 0) {
      currentServerLeads = readLeadsFromFile();
    }

    const rawId = payload.leadId || payload.id || payload.displayId;
    const cleanId = String(rawId).replace(/^BK-/i, '').replace(/^#/, '').trim();
    const idx = currentServerLeads.findIndex(
      l =>
        String(l.id || '') === String(rawId) ||
        String(l.id || '').replace(/^#/, '') === cleanId ||
        String(l.displayId || '').replace(/^#/, '') === cleanId
    );
    const existingLead = idx !== -1 ? currentServerLeads[idx] : null;
    if (reqUser) {
      const bookingEditAccess = validateBookingFormEditAccess(
        reqUser,
        'create_or_submit',
        existingLead,
        { ...(existingLead || {}), ...payload },
        RAW_STAFF_LIST
      );
      if (!bookingEditAccess.allowed) {
        return res.status(bookingEditAccess.status || 403).json({
          error: 'Access Restricted',
          message: bookingEditAccess.reason,
          code: 403,
          allowed: false,
        });
      }
    }
    const requestedStage = payload.bookingStage || payload.bookingOfferCategory || payload.bookingConfirmationStage || payload.bookingStatus;
    const stagePatch = requestedStage ? buildBookingStageFields(requestedStage) : {};
    const tokenAppliedPayload =
      tokenValidation.numericValue !== null
        ? applyCanonicalTokenAmountFields(payload, tokenValidation.numericValue)
        : preserveBookingTokenAmountOnMerge(existingLead, payload);
    const officialAgRaw = resolveOfficialAgreementValueRaw(tokenAppliedPayload);
    const agSyncPatch =
      officialAgRaw !== undefined
        ? { bookingAgreementValue: officialAgRaw, agreementValue: officialAgRaw }
        : {};
    const mergedCandidate = applyCanonicalBookingDetailAliases(
      { ...(existingLead || {}), ...tokenAppliedPayload, ...agSyncPatch, ...stagePatch, status: payload.status || 'Booked' },
      validation.carpetArea,
      validation.otherCharges
    );

    if (reqUser && !canUserViewAllBranchBookings(reqUser) && !canUserAccessBookingRecord(reqUser, mergedCandidate, RAW_STAFF_LIST)) {
      return res.status(403).json({
        error: 'Access Restricted',
        message: 'You do not have permission to submit bookings for another branch.',
        code: 403,
        allowed: false,
      });
    }

    const stabilizedCandidate = {
      ...preservePermanentBookingTimestamps(
        existingLead,
        existingLead ? preserveBookingApprovalProgression(existingLead, mergedCandidate) : mergedCandidate
      ),
      _cleanSlateVersion: '20261127_v8',
    };

    if (idx !== -1) {
      currentServerLeads[idx] = stabilizedCandidate;
    } else {
      currentServerLeads.unshift(stabilizedCandidate);
    }

    cachedServerLeads = currentServerLeads;
    writeLeadsToFile(currentServerLeads);

    syncAcceptedBookingLedgerForLead(stabilizedCandidate);
    const bookingNotification = syncAndBroadcastBookingNotificationForLead(stabilizedCandidate);

    broadcastSSE({
      type: 'LEAD_UPDATED',
      lead: stabilizedCandidate,
      timestamp: new Date().toISOString(),
    });

    return res.status(200).json({ success: true, booking: stabilizedCandidate, bookingNotification });
  } catch (err: any) {
    console.error('Error in POST /api/bookings:', err);
    return res.status(500).json({ error: 'Failed to submit booking', message: err.message });
  }
});

// POST /api/leads/update - Authoritative update of single lead record across all devices
app.post('/api/leads/update', (req, res) => {
  try {
    const reqUser = extractUserFromRequest(req);
    const { lead } = req.body;
    if (!lead || (!lead.id && !lead.displayId)) {
      return res.status(400).json({ error: 'Lead object with id is required' });
    }

    let currentServerLeads = [...cachedServerLeads];
    if (currentServerLeads.length === 0) {
      currentServerLeads = readLeadsFromFile();
    }

    const leadId = lead.id || lead.displayId;
    const cleanId = String(leadId).replace('#', '').trim();
    const idx = currentServerLeads.findIndex(l => 
      l.id === leadId || 
      l.id === cleanId || 
      (l.displayId && l.displayId === leadId) ||
      (l.displayIdCompact && l.displayIdCompact === leadId)
    );

    const existingLead = idx !== -1 ? currentServerLeads[idx] : null;
    if (reqUser) {
      const leadBookingEditAccess = validateBookingFormEditAccess(
        reqUser,
        'lead_update',
        existingLead,
        lead,
        RAW_STAFF_LIST
      );
      if (!leadBookingEditAccess.allowed) {
        return res.status(leadBookingEditAccess.status || 403).json({
          error: 'Access Restricted',
          message: leadBookingEditAccess.reason,
          code: 403,
          allowed: false,
        });
      }
    }
    if (
      reqUser &&
      !canUserViewAllBranchBookings(reqUser) &&
      ((existingLead && isLeadBookingOrCancelledRecord(existingLead) && !canUserAccessBookingRecord(reqUser, existingLead, RAW_STAFF_LIST)) ||
        (isLeadBookingOrCancelledRecord(lead) && !canUserAccessBookingRecord(reqUser, { ...(existingLead || {}), ...lead }, RAW_STAFF_LIST)))
    ) {
      return res.status(403).json({
        error: 'Access Restricted',
        message: 'You do not have permission to access or modify bookings from another branch.',
        code: 403,
        allowed: false
      });
    }

    if (existingLead && isLockedTerminalLeadStage(existingLead)) {
      const requestedStatus = lead.status ?? lead.stage ?? existingLead.status;
      if (!reqUser) {
        lead.status = existingLead.status;
        lead.stage = (existingLead as any).stage ?? existingLead.status;
      } else {
        const perm = canAuthorizedUserChangeTerminalStage(reqUser, existingLead, requestedStatus, RAW_STAFF_LIST);
        if (!perm.allowed) {
          return res.status(403).json({
            error: 'Access Restricted',
            message: perm.reason || 'This lead stage is locked and can only be changed by an authorized Admin or Branch Head.',
            code: 403,
            allowed: false,
          });
        }
      }
    }

    if (shouldEnforceBookingMandatoryValidationOnUpdate(lead, existingLead)) {
      const bookingValidation = validateBookingMandatoryFields({
        carpetArea: lead.carpetAreaSqft ?? lead.carpetArea ?? existingLead?.carpetAreaSqft ?? existingLead?.carpetArea,
        otherCharges: lead.otherCharges ?? lead.otherThings ?? existingLead?.otherCharges ?? existingLead?.otherThings,
      });
      const tokenValidation = validateBookingTokenFieldsIfPresent(lead, { required: false });
      if (!bookingValidation.valid || !tokenValidation.valid) {
        return res.status(400).json({
          error: 'Validation Error',
          message: [bookingValidation.message, tokenValidation.error].filter(Boolean).join(' '),
          fieldErrors: {
            ...bookingValidation.errors,
            ...(tokenValidation.error ? { tokenAmount: tokenValidation.error } : {}),
          },
          code: 400,
        });
      }
      Object.assign(
        lead,
        applyCanonicalBookingDetailAliases({}, bookingValidation.carpetArea, bookingValidation.otherCharges)
      );
      if (tokenValidation.numericValue !== null) {
        Object.assign(lead, applyCanonicalTokenAmountFields({}, tokenValidation.numericValue));
      }
    } else if ('bookingTokenAmount' in lead || 'tokenAmount' in lead || 'tokenPaid' in lead) {
      const tokenValidation = validateBookingTokenFieldsIfPresent(lead, { required: false });
      if (!tokenValidation.valid) {
        return res.status(400).json({
          error: 'Validation Error',
          message: tokenValidation.error || 'Invalid Token Amount.',
          fieldErrors: { tokenAmount: tokenValidation.error },
          code: 400,
        });
      }
      if (tokenValidation.numericValue !== null) {
        Object.assign(lead, applyCanonicalTokenAmountFields({}, tokenValidation.numericValue));
      }
    }

    const requestedSourceRaw = lead.source ?? lead.leadSource;
    const requestedSource = sanitizeLeadSourceName(requestedSourceRaw);
    if (requestedSource) {
      lead.source = requestedSource;
      lead.leadSource = requestedSource;
    } else if (existingLead) {
      const preservedSrc = getEffectiveLeadSource(existingLead, '');
      if (preservedSrc) {
        lead.source = preservedSrc;
        lead.leadSource = preservedSrc;
      }
    }

    let updatedLead: any;
    const applyClearedScheduleFields = (target: any, incoming: any) => {
      if (!target || !incoming) return target;
      const fupStopped = String(incoming.followUpNotificationStatus || '').toLowerCase().trim() === 'stopped';
      if (('nextFollowUpDate' in incoming && !incoming.nextFollowUpDate) || (fupStopped && !incoming.nextFollowUpDate)) {
        delete target.nextFollowUpDate;
        delete target.scheduledDate;
        delete target.followUpDate;
      }
      const svStopped =
        incoming.siteVisitDone === true ||
        String(incoming.siteVisitNotificationStatus || '').toLowerCase().trim() === 'stopped';
      if (('siteVisitScheduledAt' in incoming && !incoming.siteVisitScheduledAt) || (svStopped && !incoming.siteVisitScheduledAt)) {
        delete target.siteVisitScheduledAt;
      }
      return target;
    };

    if (idx !== -1) {
      updatedLead = preserveBookingTokenAmountOnMerge(
        currentServerLeads[idx],
        preservePermanentBookingTimestamps(
          currentServerLeads[idx],
          preserveBookingApprovalProgression(currentServerLeads[idx], { ...currentServerLeads[idx], ...lead })
        )
      );
      applyClearedScheduleFields(updatedLead, lead);
      if (isLeadBookedOrTerminalForFollowUp(updatedLead)) {
        updatedLead = { ...updatedLead, ...buildTerminalLeadStageCleanupPatch(updatedLead, updatedLead.status) };
        delete updatedLead.nextFollowUpDate;
        delete updatedLead.scheduledDate;
        delete updatedLead.followUpDate;
        delete updatedLead.siteVisitScheduledAt;
      }
      currentServerLeads[idx] = updatedLead;
    } else {
      updatedLead = applyClearedScheduleFields({ ...lead }, lead);
      if (isLeadBookedOrTerminalForFollowUp(updatedLead)) {
        updatedLead = { ...updatedLead, ...buildTerminalLeadStageCleanupPatch(updatedLead, updatedLead.status) };
        delete updatedLead.nextFollowUpDate;
        delete updatedLead.scheduledDate;
        delete updatedLead.followUpDate;
        delete updatedLead.siteVisitScheduledAt;
      }
      currentServerLeads.unshift(updatedLead);
    }

    cachedServerLeads = currentServerLeads;
    writeLeadsToFile(currentServerLeads);

    syncAcceptedBookingLedgerForLead(updatedLead);
    syncAndBroadcastBookingNotificationForLead(updatedLead);

    broadcastSSE({
      type: 'LEAD_UPDATED',
      lead: updatedLead,
      timestamp: new Date().toISOString()
    });

    return res.json({ success: true, lead: updatedLead });
  } catch (err: any) {
    console.error('Error in /api/leads/update:', err);
    return res.status(500).json({ error: 'Failed to update lead', message: err.message });
  }
});

// PUT /api/leads/:id - Authoritative REST update of single lead by ID
app.put('/api/leads/:id', (req, res) => {
  try {
    const reqUser = extractUserFromRequest(req);
    const leadId = req.params.id;
    const updateData = req.body;
    if (!updateData || typeof updateData !== 'object') {
      return res.status(400).json({ error: 'Update payload is required' });
    }

    let currentServerLeads = [...cachedServerLeads];
    if (currentServerLeads.length === 0) {
      currentServerLeads = readLeadsFromFile();
    }

    const cleanId = String(leadId).replace('#', '').trim();
    const idx = currentServerLeads.findIndex(l => 
      l.id === leadId || 
      l.id === cleanId || 
      (l.displayId && l.displayId === leadId)
    );

    const existingLead = idx !== -1 ? currentServerLeads[idx] : null;
    if (reqUser) {
      const putBookingEditAccess = validateBookingFormEditAccess(
        reqUser,
        'lead_update',
        existingLead,
        updateData,
        RAW_STAFF_LIST
      );
      if (!putBookingEditAccess.allowed) {
        return res.status(putBookingEditAccess.status || 403).json({
          error: 'Access Restricted',
          message: putBookingEditAccess.reason,
          code: 403,
          allowed: false,
        });
      }
    }
    if (
      reqUser &&
      !canUserViewAllBranchBookings(reqUser) &&
      ((existingLead && isLeadBookingOrCancelledRecord(existingLead) && !canUserAccessBookingRecord(reqUser, existingLead, RAW_STAFF_LIST)) ||
        (isLeadBookingOrCancelledRecord(updateData) && !canUserAccessBookingRecord(reqUser, { ...(existingLead || {}), ...updateData }, RAW_STAFF_LIST)))
    ) {
      return res.status(403).json({
        error: 'Access Restricted',
        message: 'You do not have permission to access or modify bookings from another branch.',
        code: 403,
        allowed: false
      });
    }

    if (existingLead && isLockedTerminalLeadStage(existingLead)) {
      const requestedStatus = updateData.status ?? updateData.stage ?? existingLead.status;
      if (!reqUser) {
        updateData.status = existingLead.status;
        updateData.stage = (existingLead as any).stage ?? existingLead.status;
      } else {
        const perm = canAuthorizedUserChangeTerminalStage(reqUser, existingLead, requestedStatus, RAW_STAFF_LIST);
        if (!perm.allowed) {
          return res.status(403).json({
            error: 'Access Restricted',
            message: perm.reason || 'This lead stage is locked and can only be changed by an authorized Admin or Branch Head.',
            code: 403,
            allowed: false,
          });
        }
      }
    }

    if (shouldEnforceBookingMandatoryValidationOnUpdate(updateData, existingLead)) {
      const bookingValidation = validateBookingMandatoryFields({
        carpetArea: updateData.carpetAreaSqft ?? updateData.carpetArea ?? existingLead?.carpetAreaSqft ?? existingLead?.carpetArea,
        otherCharges: updateData.otherCharges ?? updateData.otherThings ?? existingLead?.otherCharges ?? existingLead?.otherThings,
      });
      const tokenValidation = validateBookingTokenFieldsIfPresent(updateData, { required: false });
      if (!bookingValidation.valid || !tokenValidation.valid) {
        return res.status(400).json({
          error: 'Validation Error',
          message: [bookingValidation.message, tokenValidation.error].filter(Boolean).join(' '),
          fieldErrors: {
            ...bookingValidation.errors,
            ...(tokenValidation.error ? { tokenAmount: tokenValidation.error } : {}),
          },
          code: 400,
        });
      }
      Object.assign(
        updateData,
        applyCanonicalBookingDetailAliases({}, bookingValidation.carpetArea, bookingValidation.otherCharges)
      );
      if (tokenValidation.numericValue !== null) {
        Object.assign(updateData, applyCanonicalTokenAmountFields({}, tokenValidation.numericValue));
      }
    } else if ('bookingTokenAmount' in updateData || 'tokenAmount' in updateData || 'tokenPaid' in updateData) {
      const tokenValidation = validateBookingTokenFieldsIfPresent(updateData, { required: false });
      if (!tokenValidation.valid) {
        return res.status(400).json({
          error: 'Validation Error',
          message: tokenValidation.error || 'Invalid Token Amount.',
          fieldErrors: { tokenAmount: tokenValidation.error },
          code: 400,
        });
      }
      if (tokenValidation.numericValue !== null) {
        Object.assign(updateData, applyCanonicalTokenAmountFields({}, tokenValidation.numericValue));
      }
    }

    const requestedPutSource = sanitizeLeadSourceName(updateData.source ?? updateData.leadSource);
    if (requestedPutSource) {
      updateData.source = requestedPutSource;
      updateData.leadSource = requestedPutSource;
    } else if (existingLead) {
      const preservedSrc = getEffectiveLeadSource(existingLead, '');
      if (preservedSrc) {
        updateData.source = preservedSrc;
        updateData.leadSource = preservedSrc;
      }
    }

    let updatedLead: any;
    const clearClearedDatesOnPut = (target: any, incoming: any) => {
      if (!target || !incoming) return target;
      const fupStopped = String(incoming.followUpNotificationStatus || '').toLowerCase().trim() === 'stopped';
      if (('nextFollowUpDate' in incoming && !incoming.nextFollowUpDate) || (fupStopped && !incoming.nextFollowUpDate)) {
        delete target.nextFollowUpDate;
        delete target.scheduledDate;
        delete target.followUpDate;
      }
      const svStopped =
        incoming.siteVisitDone === true ||
        String(incoming.siteVisitNotificationStatus || '').toLowerCase().trim() === 'stopped';
      if (('siteVisitScheduledAt' in incoming && !incoming.siteVisitScheduledAt) || (svStopped && !incoming.siteVisitScheduledAt)) {
        delete target.siteVisitScheduledAt;
      }
      return target;
    };

    if (idx !== -1) {
      updatedLead = preserveBookingTokenAmountOnMerge(
        currentServerLeads[idx],
        preservePermanentBookingTimestamps(
          currentServerLeads[idx],
          preserveBookingApprovalProgression(currentServerLeads[idx], { ...currentServerLeads[idx], ...updateData })
        )
      );
      clearClearedDatesOnPut(updatedLead, updateData);
      if (isLeadBookedOrTerminalForFollowUp(updatedLead)) {
        updatedLead = { ...updatedLead, ...buildTerminalLeadStageCleanupPatch(updatedLead, updatedLead.status) };
        delete updatedLead.nextFollowUpDate;
        delete updatedLead.scheduledDate;
        delete updatedLead.followUpDate;
        delete updatedLead.siteVisitScheduledAt;
      }
      currentServerLeads[idx] = updatedLead;
    } else {
      updatedLead = clearClearedDatesOnPut({ id: leadId, ...updateData }, updateData);
      if (isLeadBookedOrTerminalForFollowUp(updatedLead)) {
        updatedLead = { ...updatedLead, ...buildTerminalLeadStageCleanupPatch(updatedLead, updatedLead.status) };
        delete updatedLead.nextFollowUpDate;
        delete updatedLead.scheduledDate;
        delete updatedLead.followUpDate;
        delete updatedLead.siteVisitScheduledAt;
      }
      currentServerLeads.unshift(updatedLead);
    }

    cachedServerLeads = currentServerLeads;
    writeLeadsToFile(currentServerLeads);

    syncAcceptedBookingLedgerForLead(updatedLead);
    syncAndBroadcastBookingNotificationForLead(updatedLead);

    broadcastSSE({
      type: 'LEAD_UPDATED',
      lead: updatedLead,
      timestamp: new Date().toISOString()
    });

    return res.json({ success: true, lead: updatedLead });
  } catch (err: any) {
    console.error('Error in PUT /api/leads/:id:', err);
    return res.status(500).json({ error: 'Failed to update lead', message: err.message });
  }
});

// POST /api/leads/batch-update - Batch update multiple leads with single disk write and real-time broadcast
app.post('/api/leads/batch-update', (req, res) => {
  try {
    const reqUser = extractUserFromRequest(req);
    const { leads: batchLeads } = req.body;
    if (!Array.isArray(batchLeads) || batchLeads.length === 0) {
      return res.status(400).json({ error: 'Array of leads is required' });
    }

    let currentServerLeads = [...cachedServerLeads];
    if (currentServerLeads.length === 0) {
      currentServerLeads = readLeadsFromFile();
    }

    const leadMap = new Map<string, any>(currentServerLeads.map(l => [l.id, l]));
    if (reqUser) {
      for (const item of batchLeads) {
        if (!item || !item.id) continue;
        const existingLead = leadMap.get(item.id);
        const batchEditAccess = validateBookingFormEditAccess(
          reqUser,
          'lead_update',
          existingLead,
          item,
          RAW_STAFF_LIST
        );
        if (!batchEditAccess.allowed) {
          return res.status(batchEditAccess.status || 403).json({
            error: 'Access Restricted',
            message: batchEditAccess.reason,
            code: 403,
            allowed: false,
          });
        }
      }
    }
    if (reqUser && !canUserViewAllBranchBookings(reqUser)) {
      for (const incoming of batchLeads) {
        if (!incoming || !incoming.id) continue;
        const existing = leadMap.get(incoming.id);
        if (
          (existing && isLeadBookingOrCancelledRecord(existing) && !canUserAccessBookingRecord(reqUser, existing, RAW_STAFF_LIST)) ||
          (isLeadBookingOrCancelledRecord(incoming) && !canUserAccessBookingRecord(reqUser, { ...(existing || {}), ...incoming }, RAW_STAFF_LIST))
        ) {
          return res.status(403).json({
            error: 'Access Restricted',
            message: 'You do not have permission to access or modify bookings from another branch.',
            code: 403,
            allowed: false
          });
        }
      }
    }
    const updatedItems: any[] = [];

    batchLeads.forEach(incoming => {
      if (!incoming || !incoming.id) return;
      const existing = leadMap.get(incoming.id);
      let merged: any = existing ? { ...existing, ...incoming } : { ...incoming };
      if (('nextFollowUpDate' in incoming && !incoming.nextFollowUpDate) || (String(incoming.followUpNotificationStatus || '').toLowerCase().trim() === 'stopped' && !incoming.nextFollowUpDate)) {
        delete merged.nextFollowUpDate;
        delete merged.scheduledDate;
        delete merged.followUpDate;
      }
      if (('siteVisitScheduledAt' in incoming && !incoming.siteVisitScheduledAt) || ((incoming.siteVisitDone === true || String(incoming.siteVisitNotificationStatus || '').toLowerCase().trim() === 'stopped') && !incoming.siteVisitScheduledAt)) {
        delete merged.siteVisitScheduledAt;
      }
      if (isLeadBookedOrTerminalForFollowUp(merged)) {
        merged = { ...merged, ...buildTerminalLeadStageCleanupPatch(merged, merged.status) };
        delete merged.nextFollowUpDate;
        delete merged.scheduledDate;
        delete merged.followUpDate;
        delete merged.siteVisitScheduledAt;
      }
      leadMap.set(incoming.id, merged);
      updatedItems.push(merged);
    });

    const newLeadsList = Array.from(leadMap.values());
    cachedServerLeads = newLeadsList;
    writeLeadsToFile(newLeadsList);

    broadcastSSE({
      type: 'LEADS_BATCH_UPDATED',
      leads: updatedItems,
      timestamp: new Date().toISOString()
    });

    return res.json({ success: true, count: updatedItems.length });
  } catch (err: any) {
    console.error('Error in /api/leads/batch-update:', err);
    return res.status(500).json({ error: 'Failed to batch update leads', message: err.message });
  }
});

// DELETE /api/leads/:id - Authoritative deletion of lead from server database
app.delete('/api/leads/:id', (req, res) => {
  try {
    const leadId = req.params.id;
    let currentServerLeads = [...cachedServerLeads];
    if (currentServerLeads.length === 0) {
      currentServerLeads = readLeadsFromFile();
    }

    const matched = currentServerLeads.find(l => l.id === leadId || l.displayId === leadId);
    const aliases = [leadId, matched?.id, matched?.displayId].filter((v): v is string => Boolean(v));
    recordDeletedLeadIdsToFile(aliases);

    const filtered = currentServerLeads.filter(l => l.id !== leadId && l.displayId !== leadId);
    if (filtered.length !== currentServerLeads.length) {
      cachedServerLeads = filtered;
      writeLeadsToFile(filtered);

      broadcastSSE({
        type: 'LEAD_DELETED',
        id: leadId,
        lead: matched,
        timestamp: new Date().toISOString()
      });
    }

    return res.json({ success: true, message: `Lead ${leadId} deleted` });
  } catch (err: any) {
    console.error('Error in DELETE /api/leads/:id:', err);
    return res.status(500).json({ error: 'Failed to delete lead', message: err.message });
  }
});

// Sync leads from frontend or external ingestion (smart merge preserving existing dataset with phone normalization)
app.post('/api/leads/sync', (req, res) => {
  try {
    const { leads } = req.body;
    if (Array.isArray(leads) && leads.length > 0) {
      const deletedIds = readDeletedLeadIdsFromFile();
      const sanitizedLeads = leads
        .filter(l => l && !deletedIds.has(String(l.id || '')) && !deletedIds.has(String(l.displayId || '')))
        .map(l => {
          const sanitized = sanitizeLeadInsertTimestamps(l);
          // Normalize Indian phone numbers if valid
          if (sanitized && sanitized.phone) {
            const check = validateAndNormalizeIndianPhone(sanitized.phone);
            if (check.isValid) {
              sanitized.phone = check.normalized;
            }
          }
          return sanitized;
        });
      
      let currentServerLeads = [...cachedServerLeads];
      if (currentServerLeads.length === 0) {
        currentServerLeads = readLeadsFromFile();
      }

      const serverMap = new Map<string, any>(
        currentServerLeads
          .filter(l => l && !deletedIds.has(String(l.id || '')) && !deletedIds.has(String(l.displayId || '')))
          .map(l => [l.id, l])
      );
      sanitizedLeads.forEach(incoming => {
        if (!incoming || !incoming.id) return;
        const existing = serverMap.get(incoming.id);
        if (existing) {
          let mergedRecord: any = preserveBookingTokenAmountOnMerge(
            existing,
            preservePermanentBookingTimestamps(
              existing,
              preserveBookingApprovalProgression(existing, { ...existing, ...incoming })
            )
          );
          if (isLockedTerminalLeadStage(existing) && !isLockedTerminalLeadStage(incoming)) {
            mergedRecord.status = existing.status;
            mergedRecord.stage = (existing as any).stage ?? existing.status;
          }
          if (isLeadBookedOrTerminalForFollowUp(mergedRecord)) {
            mergedRecord = { ...mergedRecord, ...buildTerminalLeadStageCleanupPatch(mergedRecord, mergedRecord.status) };
            delete mergedRecord.nextFollowUpDate;
            delete mergedRecord.scheduledDate;
            delete mergedRecord.followUpDate;
            delete mergedRecord.siteVisitScheduledAt;
          }
          serverMap.set(incoming.id, mergedRecord);
        } else {
          let nextIncoming: any = incoming;
          if (isLeadBookedOrTerminalForFollowUp(nextIncoming)) {
            nextIncoming = { ...nextIncoming, ...buildTerminalLeadStageCleanupPatch(nextIncoming, nextIncoming.status) };
            delete nextIncoming.nextFollowUpDate;
            delete nextIncoming.scheduledDate;
            delete nextIncoming.followUpDate;
            delete nextIncoming.siteVisitScheduledAt;
          }
          serverMap.set(incoming.id, nextIncoming);
        }
      });

      const merged = reconcileServerLeadsWithAcceptedLedger(Array.from(serverMap.values()));
      cachedServerLeads = merged;
      writeLeadsToFile(merged);
      reconcileAndSaveBookingNotificationsFromLeads(merged);

      broadcastSSE({
        type: 'LEADS_SYNCED',
        count: merged.length,
        timestamp: new Date().toISOString()
      });

      return res.json({ success: true, count: merged.length });
    }
    return res.status(400).json({ error: 'Array of leads is required' });
  } catch (err: any) {
    return res.status(500).json({ error: 'Failed to sync leads', message: err.message });
  }
});

// ── PERSISTENT TASK ALLOCATION API ──
app.get('/api/tasks', (_req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  const state = readTasksStateFromFile();
  return res.json({ tasks: state.tasks, deletedIds: state.deletedIds });
});

app.post('/api/tasks', (req, res) => {
  try {
    const body = req.body || {};
    const current = readTasksStateFromFile();
    const incomingDeleted = Array.isArray(body.deletedIds)
      ? body.deletedIds.map((id: any) => String(id).trim()).filter(Boolean)
      : [];
    const deletedIds = Array.from(new Set([...current.deletedIds, ...incomingDeleted]));

    let incomingTasks: TaskItem[] = [];
    if (Array.isArray(body.tasks)) {
      incomingTasks = sanitizeTaskList(body.tasks);
    } else if (body.task && typeof body.task === 'object') {
      const clean = sanitizeTaskItem(body.task);
      if (clean) incomingTasks = [clean];
    } else if (body.id && body.title) {
      const clean = sanitizeTaskItem(body);
      if (clean) incomingTasks = [clean];
    }

    const merged = mergeTasksCollections(incomingTasks, current.tasks, deletedIds);
    const saved = writeTasksStateToFile({ tasks: merged, deletedIds });
    broadcastSSE({
      type: 'TASKS_UPDATED',
      count: saved.tasks.length,
      timestamp: new Date().toISOString(),
    });
    return res.json({ success: true, tasks: saved.tasks, deletedIds: saved.deletedIds });
  } catch (err: any) {
    return res.status(500).json({ error: 'Failed to save tasks', message: err.message });
  }
});

app.put('/api/tasks/:id', (req, res) => {
  try {
    const id = String(req.params.id || '').trim();
    if (!id) return res.status(400).json({ error: 'Task id is required' });
    const current = readTasksStateFromFile();
    const existing = current.tasks.find(t => t.id === id);
    const patch = sanitizeTaskItem({ ...(existing || {}), ...(req.body || {}), id, updatedAt: new Date().toISOString() });
    if (!patch) {
      return res.status(400).json({ error: 'Invalid task payload' });
    }
    const deletedIds = current.deletedIds.filter(d => d !== id);
    const merged = mergeTasksCollections([patch], current.tasks, deletedIds);
    const saved = writeTasksStateToFile({ tasks: merged, deletedIds });
    broadcastSSE({
      type: 'TASKS_UPDATED',
      taskId: id,
      timestamp: new Date().toISOString(),
    });
    return res.json({ success: true, task: patch, tasks: saved.tasks });
  } catch (err: any) {
    return res.status(500).json({ error: 'Failed to update task', message: err.message });
  }
});

app.delete('/api/tasks/:id', (req, res) => {
  try {
    const id = String(req.params.id || '').trim();
    if (!id) return res.status(400).json({ error: 'Task id is required' });
    const current = readTasksStateFromFile();
    const deletedIds = Array.from(new Set([...current.deletedIds, id]));
    const nextTasks = current.tasks.filter(t => t.id !== id);
    const saved = writeTasksStateToFile({ tasks: nextTasks, deletedIds });
    broadcastSSE({
      type: 'TASKS_UPDATED',
      deletedTaskId: id,
      timestamp: new Date().toISOString(),
    });
    return res.json({ success: true, tasks: saved.tasks, deletedIds: saved.deletedIds });
  } catch (err: any) {
    return res.status(500).json({ error: 'Failed to delete task', message: err.message });
  }
});

// ── PERMANENT ACCEPTED BOOKINGS LEDGER API ──
app.get('/api/accepted-bookings', (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('Vary', 'Cookie, x-user-id, x-user-role');
  const reqUser = extractUserFromRequest(req);
  const currentLeads = cachedServerLeads.length > 0 ? cachedServerLeads : readLeadsFromFile();
  reconcileServerLeadsWithAcceptedLedger(currentLeads);
  const ledger = readAcceptedBookingsFromFile();
  const entries = Object.values(ledger);
  const scopedEntries = reqUser
    ? entries.filter(e => canUserViewAllBranchBookings(reqUser) || canUserAccessBookingRecord(reqUser, e.lead, RAW_STAFF_LIST))
    : entries;
  const scopedLedger: Record<string, AcceptedBookingLedgerEntry> = {};
  for (const e of scopedEntries) {
    scopedLedger[e.leadId] = e;
  }
  return res.json({ ledger: scopedLedger, total: scopedEntries.length });
});

app.post('/api/accepted-bookings/sync', (req, res) => {
  try {
    const reqUser = extractUserFromRequest(req);
    const { entries } = req.body || {};
    if (!Array.isArray(entries)) {
      return res.status(400).json({ error: 'entries array is required' });
    }
    const existing = readAcceptedBookingsFromFile();
    const currentLeads = cachedServerLeads.length > 0 ? cachedServerLeads : readLeadsFromFile();
    const nextLedger = writeAcceptedBookingsToFile(
      mergeAcceptedBookingsLedger(existing, entries, currentLeads)
    );
    const rehydrated = reconcileServerLeadsWithAcceptedLedger(currentLeads);
    if (rehydrated.length > 0) {
      cachedServerLeads = rehydrated;
      writeLeadsToFile(rehydrated);
    }
    const allEntries = Object.values(nextLedger);
    const scopedEntries = reqUser
      ? allEntries.filter(e => canUserViewAllBranchBookings(reqUser) || canUserAccessBookingRecord(reqUser, e.lead, RAW_STAFF_LIST))
      : allEntries;
    const scopedLedger: Record<string, AcceptedBookingLedgerEntry> = {};
    for (const e of scopedEntries) {
      scopedLedger[e.leadId] = e;
    }
    return res.json({ success: true, ledger: scopedLedger, total: scopedEntries.length });
  } catch (err: any) {
    return res.status(500).json({ error: 'Failed to sync accepted bookings', message: err.message });
  }
});

// ── PERSISTENT BOOKING APPROVAL NOTIFICATIONS API ──
app.get('/api/booking-notifications', (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('Vary', 'Cookie, x-user-id, x-user-role');
  const reqUser = extractUserFromRequest(req);
  const currentLeads = cachedServerLeads.length > 0 ? cachedServerLeads : readLeadsFromFile();
  const reconciled = reconcileAndSaveBookingNotificationsFromLeads(currentLeads);
  const scoped = reqUser ? scopeBookingNotificationsForUser(reconciled, reqUser, RAW_STAFF_LIST) : reconciled;
  return res.json({ notifications: scoped });
});

app.post('/api/booking-notifications/sync', (req, res) => {
  try {
    const reqUser = extractUserFromRequest(req);
    const { notifications } = req.body || {};
    if (!Array.isArray(notifications)) {
      return res.status(400).json({ error: 'notifications array is required' });
    }
    const existing = readBookingNotificationsFromFile();
    const merged = writeBookingNotificationsToFile(
      mergeBookingApprovalNotifications(existing, notifications)
    );
    broadcastSSE({
      type: 'BOOKING_NOTIFICATIONS_SYNCED',
      notifications: merged,
      timestamp: new Date().toISOString(),
    });
    const scoped = reqUser ? scopeBookingNotificationsForUser(merged, reqUser, RAW_STAFF_LIST) : merged;
    return res.json({ success: true, notifications: scoped });
  } catch (err: any) {
    return res.status(500).json({ error: 'Failed to sync booking notifications', message: err.message });
  }
});

app.post('/api/booking-notifications/read', (req, res) => {
  try {
    const reqUser = extractUserFromRequest(req);
    const { ids } = req.body || {};
    const targetIds: string[] | 'all' = ids === 'all' ? 'all' : Array.isArray(ids) ? ids.map(String) : [];
    const existing = readBookingNotificationsFromFile();
    const updated = writeBookingNotificationsToFile(markBookingNotificationsRead(existing, targetIds));
    broadcastSSE({
      type: 'BOOKING_NOTIFICATIONS_SYNCED',
      notifications: updated,
      timestamp: new Date().toISOString(),
    });
    const scoped = reqUser ? scopeBookingNotificationsForUser(updated, reqUser, RAW_STAFF_LIST) : updated;
    return res.json({ success: true, notifications: scoped });
  } catch (err: any) {
    return res.status(500).json({ error: 'Failed to mark booking notifications as read', message: err.message });
  }
});

app.post('/api/booking-notifications/dismiss', (req, res) => {
  try {
    const reqUser = extractUserFromRequest(req);
    const { ids } = req.body || {};
    const targetIds: string[] | 'handled' =
      ids === 'handled' ? 'handled' : Array.isArray(ids) ? ids.map(String) : [];
    const existing = readBookingNotificationsFromFile();
    const updated = writeBookingNotificationsToFile(dismissBookingNotifications(existing, targetIds));
    broadcastSSE({
      type: 'BOOKING_NOTIFICATIONS_SYNCED',
      notifications: updated,
      timestamp: new Date().toISOString(),
    });
    const scoped = reqUser ? scopeBookingNotificationsForUser(updated, reqUser, RAW_STAFF_LIST) : updated;
    return res.json({ success: true, notifications: scoped });
  } catch (err: any) {
    return res.status(500).json({ error: 'Failed to dismiss booking notifications', message: err.message });
  }
});

// ── PERSISTENT CRM TAGS API ──
app.get('/api/tags', (_req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  const { tags, isAuthoritative } = readTagsFromFile();
  return res.json({ tags, isAuthoritative });
});

app.post('/api/tags', (req, res) => {
  try {
    const { tags, renameFrom, renameTo } = req.body || {};
    if (!Array.isArray(tags)) {
      return res.status(400).json({ error: 'tags array is required' });
    }
    const saved = writeTagsToFile(tags);

    if (typeof renameFrom === 'string' && typeof renameTo === 'string' && renameFrom.trim() && renameTo.trim() && renameFrom.trim() !== renameTo.trim()) {
      const currentLeads = cachedServerLeads.length > 0 ? cachedServerLeads : readLeadsFromFile();
      const { updatedLeads, changedLeads } = renameTagInLeadsCollection(currentLeads, renameFrom, renameTo);
      if (changedLeads.length > 0) {
        cachedServerLeads = updatedLeads;
        writeLeadsToFile(updatedLeads);
        broadcastSSE({
          type: 'LEADS_BATCH_UPDATED',
          leads: changedLeads,
          count: changedLeads.length,
          timestamp: new Date().toISOString(),
        });
      }
    }

    broadcastSSE({
      type: 'CRM_TAGS_UPDATED',
      tags: saved,
      allowEmpty: saved.length === 0,
      timestamp: new Date().toISOString(),
    });
    return res.json({ success: true, tags: saved, isAuthoritative: true });
  } catch (err: any) {
    return res.status(500).json({ error: 'Failed to save tags', message: err.message });
  }
});

// ── PERSISTENT CRM SETTINGS APIS (LEAD SOURCES, REASONS, CUSTOM FIELDS, PIPELINE STAGES) ──
const CRM_SETTINGS_RESOURCES: Array<{
  route: string;
  filePath: string;
  responseField: string;
  sseEventType: string;
  allowEmpty?: boolean;
  sanitize: (raw: unknown) => any[];
  getDefault: () => any[];
  renameFn?: (leads: any[], oldName: string, newName: string) => { updatedLeads: any[]; changedLeads: any[] };
}> = [
  {
    route: '/api/lead-sources',
    filePath: LEAD_SOURCES_DATA_FILE,
    responseField: 'sources',
    sseEventType: 'LEAD_SOURCES_UPDATED',
    sanitize: (raw) => deduplicateLeadSources(Array.isArray(raw) ? raw : []),
    getDefault: () => [...DEFAULT_LEAD_SOURCES],
    renameFn: renameLeadSourceInLeadsCollection,
  },
  {
    route: '/api/unqualified-reasons',
    filePath: UNQUALIFIED_REASONS_DATA_FILE,
    responseField: 'reasons',
    sseEventType: 'UNQUALIFIED_REASONS_UPDATED',
    sanitize: (raw) => deduplicateUnqualifiedReasons(raw),
    getDefault: () => [...DEFAULT_UNQUALIFIED_REASONS],
    renameFn: renameUnqualifiedReasonInLeadsCollection,
  },
  {
    route: '/api/lost-reasons',
    filePath: LOST_REASONS_DATA_FILE,
    responseField: 'reasons',
    sseEventType: 'LOST_REASONS_UPDATED',
    sanitize: (raw) => deduplicateLostReasons(raw),
    getDefault: () => [...DEFAULT_LOST_REASONS],
    renameFn: renameLostReasonInLeadsCollection,
  },
  {
    route: '/api/custom-fields',
    filePath: CUSTOM_FIELDS_DATA_FILE,
    responseField: 'fields',
    sseEventType: 'CUSTOM_FIELDS_UPDATED',
    allowEmpty: true,
    sanitize: (raw) => sanitizeCustomFieldsList(raw),
    getDefault: () => DEFAULT_CUSTOM_FIELDS.map(f => ({ ...f })),
  },
  {
    route: '/api/pipeline-stages',
    filePath: PIPELINE_STAGES_DATA_FILE,
    responseField: 'stages',
    sseEventType: 'PIPELINE_STAGES_UPDATED',
    sanitize: (raw) => sanitizePipelineStagesList(raw),
    getDefault: () => DEFAULT_PIPELINE_STAGES.map(s => ({ ...s })),
    renameFn: renamePipelineStageInLeadsCollection,
  },
];

for (const cfg of CRM_SETTINGS_RESOURCES) {
  const isValidNonEmpty = (val: any[]) => (cfg.allowEmpty ? Array.isArray(val) : Array.isArray(val) && val.length > 0);

  app.get(cfg.route, (_req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    const env = readSettingsFile(cfg.filePath, cfg.sanitize, isValidNonEmpty, cfg.getDefault);
    return res.json({
      [cfg.responseField]: env.value,
      isAuthoritative: env.isAuthoritative,
      updatedAt: env.updatedAt,
    });
  });

  app.post(cfg.route, (req, res) => {
    try {
      const payload = req.body?.[cfg.responseField];
      if (!Array.isArray(payload) || (!cfg.allowEmpty && payload.length === 0)) {
        return res.status(400).json({ error: `Valid ${cfg.responseField} array is required` });
      }
      const written = writeSettingsFile(
        cfg.filePath,
        payload,
        cfg.sanitize,
        isValidNonEmpty,
        cfg.getDefault,
        req.body?.updatedAt
      );
      if (cfg.renameFn && req.body?.renameFrom && req.body?.renameTo) {
        propagateLeadFieldRenameToServerStorage(cfg.renameFn, req.body.renameFrom, req.body.renameTo);
      }
      broadcastSSE({
        type: cfg.sseEventType,
        [cfg.responseField]: written.value,
        updatedAt: written.updatedAt,
        timestamp: new Date().toISOString(),
      });
      return res.json({
        success: true,
        [cfg.responseField]: written.value,
        isAuthoritative: true,
        updatedAt: written.updatedAt,
      });
    } catch (err: any) {
      return res.status(500).json({ error: `Failed to save ${cfg.responseField}`, message: err.message });
    }
  });
}

// ── PERSISTENT BRANCH & EMPLOYEE TARGETS API ──
app.get('/api/targets', (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('Vary', 'Cookie, x-user-id, x-user-role');
  const reqUser = extractUserFromRequest(req);
  const rawTargets = readTargetsFromFile();
  return res.json(scopeTargetsForUser(rawTargets, reqUser, RAW_STAFF_LIST));
});

app.post('/api/targets/branch', (req, res) => {
  try {
    const reqUser = extractUserFromRequest(req);
    if (reqUser && !isSuperAdminOrDirector(reqUser)) {
      return res.status(403).json({
        error: 'Access Restricted',
        message: 'Only authorized Admins can modify branch targets.',
        code: 403,
      });
    }
    const { targets, updatedAt } = req.body || {};
    if (!targets || typeof targets !== 'object' || Array.isArray(targets) || Object.keys(targets).length === 0) {
      return res.status(400).json({ error: 'Invalid branch targets payload' });
    }
    const current = readTargetsFromFile();
    const incomingTs = Number(updatedAt) || Date.now();
    if (incomingTs >= current.branchUpdatedAt) {
      const nextState: PersistedTargetsState = {
        ...current,
        branchTargets: targets,
        branchUpdatedAt: incomingTs,
      };
      writeTargetsToFile(nextState);
      return res.json({ success: true, branchTargets: nextState.branchTargets, branchUpdatedAt: nextState.branchUpdatedAt });
    }
    return res.json({ success: true, staleIgnored: true, branchTargets: current.branchTargets, branchUpdatedAt: current.branchUpdatedAt });
  } catch (err: any) {
    return res.status(500).json({ error: 'Failed to save branch targets', message: err.message });
  }
});

app.post('/api/targets/employee', (req, res) => {
  try {
    const reqUser = extractUserFromRequest(req);
    if (reqUser && !isSuperAdminOrDirector(reqUser)) {
      return res.status(403).json({
        error: 'Access Restricted',
        message: 'Only authorized Admins can modify employee targets.',
        code: 403,
      });
    }
    const { targets, updatedAt } = req.body || {};
    if (!targets || typeof targets !== 'object' || Array.isArray(targets)) {
      return res.status(400).json({ error: 'Invalid employee targets payload' });
    }
    const current = readTargetsFromFile();
    if (Object.keys(targets).length === 0 && Object.keys(current.employeeTargets || {}).length > 0) {
      return res.status(400).json({ error: 'Refusing empty employee targets overwrite' });
    }
    const incomingTs = Number(updatedAt) || Date.now();
    if (incomingTs >= current.employeeUpdatedAt) {
      const nextState: PersistedTargetsState = {
        ...current,
        employeeTargets: targets,
        employeeUpdatedAt: incomingTs,
      };
      writeTargetsToFile(nextState);
      return res.json({ success: true, employeeTargets: nextState.employeeTargets, employeeUpdatedAt: nextState.employeeUpdatedAt });
    }
    return res.json({ success: true, staleIgnored: true, employeeTargets: current.employeeTargets, employeeUpdatedAt: current.employeeUpdatedAt });
  } catch (err: any) {
    return res.status(500).json({ error: 'Failed to save employee targets', message: err.message });
  }
});

// POST /api/leads/merge - Execute server-side merge of a master and secondary lead pair
app.post('/api/leads/merge', (req, res) => {
  try {
    const { masterId, secondaryId, overrides, mergedBy } = req.body;
    if (!masterId || !secondaryId) {
      return res.status(400).json({ error: 'masterId and secondaryId are required' });
    }
    let leads = [...cachedServerLeads];
    if (leads.length === 0) {
      leads = readLeadsFromFile();
    }
    const masterLead = leads.find(l => l.id === masterId || l.displayId === masterId);
    const secondaryLead = leads.find(l => l.id === secondaryId || l.displayId === secondaryId);

    if (!masterLead || !secondaryLead) {
      return res.status(404).json({ error: 'Master or secondary lead not found' });
    }

    const mergeResult = mergeLeadPair(masterLead, secondaryLead, overrides, mergedBy || 'Admin Sandeep Sharma');
    const updated = leads
      .filter(l => l.id !== mergeResult.removedSecondaryId && l.id !== secondaryLead.id)
      .map(l => (l.id === mergeResult.mergedMaster.id || l.id === masterLead.id) ? mergeResult.mergedMaster : l);

    cachedServerLeads = updated;
    writeLeadsToFile(updated);

    return res.json({
      success: true,
      mergedMaster: mergeResult.mergedMaster,
      removedSecondaryId: mergeResult.removedSecondaryId,
      auditDetails: mergeResult.auditDetails
    });
  } catch (err: any) {
    console.error('Error in /api/leads/merge:', err);
    return res.status(500).json({ error: 'Failed to merge leads', message: err.message });
  }
});

// POST /api/leads/batch-merge - Auto-merge clean duplicate phone pairs across the CRM
app.post('/api/leads/batch-merge', (req, res) => {
  try {
    const { mergedBy } = req.body || {};
    let leads = [...cachedServerLeads];
    if (leads.length === 0) {
      leads = readLeadsFromFile();
    }
    const batchResult = batchMergeCleanPhoneDuplicates(leads, mergedBy || 'Admin Sandeep Sharma');
    if (batchResult.mergedCount > 0) {
      cachedServerLeads = batchResult.mergedLeads;
      writeLeadsToFile(batchResult.mergedLeads);
    }
    return res.json({
      success: true,
      mergedCount: batchResult.mergedCount,
      details: batchResult.details
    });
  } catch (err: any) {
    console.error('Error in /api/leads/batch-merge:', err);
    return res.status(500).json({ error: 'Failed to batch merge duplicate leads', message: err.message });
  }
});

// ── 15-MINUTE UNASSIGNED SLA AUTO-ASSIGNMENT SCHEDULED WORKER ──
interface SlaWorkerTelemetry {
  totalRuns: number;
  lastRunTimestamp: string;
  lastRunLeadsChecked: number;
  lastRunUnassignedCount: number;
  lastRunSlaBreachedCount: number;
  lastRunAssignedCount: number;
  totalAssignedCount: number;
  lastAssignedLeadIds: string[];
}

const slaWorkerTelemetry: SlaWorkerTelemetry = {
  totalRuns: 0,
  lastRunTimestamp: '',
  lastRunLeadsChecked: 0,
  lastRunUnassignedCount: 0,
  lastRunSlaBreachedCount: 0,
  lastRunAssignedCount: 0,
  totalAssignedCount: 0,
  lastAssignedLeadIds: []
};

function runUnassignedSlaJob(): { assignedCount: number; assignedLeadIds: string[] } {
  const isoNow = new Date().toISOString();
  try {
    let leads = [...cachedServerLeads];
    if (leads.length === 0) {
      leads = readLeadsFromFile();
      cachedServerLeads = leads;
    }

    const now = Date.now();
    const unassignedLeads = leads.filter(l => isLeadActuallyUnassigned(l, RAW_STAFF_LIST));
    const breachedLeads = unassignedLeads.filter(l => getLeadUnassignedDurationMs(l, now) >= 15 * 60 * 1000);

    const result = process15MinuteUnassignedLeads(leads);

    slaWorkerTelemetry.totalRuns++;
    slaWorkerTelemetry.lastRunTimestamp = isoNow;
    slaWorkerTelemetry.lastRunLeadsChecked = leads.length;
    slaWorkerTelemetry.lastRunUnassignedCount = unassignedLeads.length;
    slaWorkerTelemetry.lastRunSlaBreachedCount = breachedLeads.length;
    slaWorkerTelemetry.lastRunAssignedCount = result.assignedCount;
    slaWorkerTelemetry.totalAssignedCount += result.assignedCount;
    slaWorkerTelemetry.lastAssignedLeadIds = result.assignedLeadIds;

    // MANDATORY SLA LOGGING: Log every run in production
    console.log(
      `[Server SLA Worker] [${isoNow}] SLA check ran (Run #${slaWorkerTelemetry.totalRuns}): checked ${leads.length} leads, ${unassignedLeads.length} unassigned (${breachedLeads.length} breached >15m SLA), auto-assigned ${result.assignedCount} lead(s).`
    );

    if (result.assignedCount > 0) {
      console.log(`[Server SLA Worker] Auto-assigned lead IDs: ${result.assignedLeadIds.join(', ')}`);
      cachedServerLeads = result.updatedLeads;
      writeLeadsToFile(result.updatedLeads);
    }

    return { assignedCount: result.assignedCount, assignedLeadIds: result.assignedLeadIds };
  } catch (err: any) {
    console.error(`[Server SLA Worker] [${isoNow}] Error executing SLA job:`, err);
    return { assignedCount: 0, assignedLeadIds: [] };
  }
}

function runEndOfDayMissedRolloverJob() {
  try {
    let serverLeads = [...cachedServerLeads];
    if (serverLeads.length === 0) {
      serverLeads = readLeadsFromFile();
      cachedServerLeads = serverLeads;
    }
    const { updatedLeads, rolledOverCount } = rolloverEndOfDayMissedTasks(serverLeads);
    if (rolledOverCount > 0) {
      const updateMap = new Map(updatedLeads.map(l => [l.id, l]));
      const nextServerLeads = serverLeads.map(l => updateMap.get(l.id) || l);
      cachedServerLeads = nextServerLeads;
      writeLeadsToFile(nextServerLeads);
      broadcastSSE({
        type: 'LEADS_BATCH_UPDATED',
        leads: updatedLeads,
        timestamp: new Date().toISOString()
      });
      console.log(`[Server EOD Worker] Rolled over ${rolledOverCount} uncompleted task(s) to Missed Follow-up.`);
    }
  } catch (err: any) {
    console.error('[Server EOD Worker] Error rolling over missed tasks:', err);
  }
}

// Run immediately on boot
runUnassignedSlaJob();
runEndOfDayMissedRolloverJob();

// Recurring cron/queue scheduled worker (every 60 seconds)
const slaCronTimer = setInterval(() => {
  runUnassignedSlaJob();
  runEndOfDayMissedRolloverJob();
}, 60000);
if (slaCronTimer.unref) {
  slaCronTimer.unref();
}

// GET /api/leads/sla-status - Telemetry & Health of 15-Minute Unassigned SLA Worker
app.get('/api/leads/sla-status', (req, res) => {
  return res.json({
    status: 'ACTIVE',
    intervalSeconds: 60,
    slaThresholdMinutes: 15,
    telemetry: slaWorkerTelemetry
  });
});

// POST /api/leads/process-unassigned-sla - Explicit On-demand SLA Trigger
app.post('/api/leads/process-unassigned-sla', (req, res) => {
  try {
    const result = runUnassignedSlaJob();
    return res.json({
      success: true,
      assignedCount: result.assignedCount,
      assignedLeadIds: result.assignedLeadIds,
      telemetry: slaWorkerTelemetry
    });
  } catch (err: any) {
    console.error('Error in /api/leads/process-unassigned-sla:', err);
    return res.status(500).json({ error: 'Failed to process 15-min unassigned SLA leads', message: err.message });
  }
});

// GET /api/leads/:id - Authoritative single lead lookup supporting internal ID, displayId, and strict role scoping
app.get('/api/leads/:id', (req, res) => {
  try {
    const reqUser = extractUserFromRequest(req);
    if (!reqUser) {
      return res.status(403).json({
        error: 'Access Restricted',
        message: 'Authentication required to open lead details.',
        code: 403,
        allowed: false,
      });
    }

    let sourceLeads = cachedServerLeads;
    if (sourceLeads.length === 0) {
      sourceLeads = readLeadsFromFile();
      cachedServerLeads = sourceLeads;
    }

    const found = resolveLeadByIdentifier(sourceLeads, req.params.id);
    if (!found) {
      return res.status(404).json({
        success: false,
        error: 'Lead not found',
        id: req.params.id,
      });
    }

    const isBookingAccessible =
      isLeadBookingOrCancelledRecord(found) &&
      canAccessModule(reqUser, 'Bookings') &&
      (canUserViewAllBranchBookings(reqUser) || canUserAccessBookingRecord(reqUser, found, RAW_STAFF_LIST));

    if (!canUserAccessFollowupLead(reqUser, found) && !isBookingAccessible) {
      return res.status(403).json({
        error: 'Access Restricted',
        message: 'You are not authorized to access this lead record.',
        code: 403,
        allowed: false,
      });
    }

    return res.json({
      success: true,
      lead: found,
    });
  } catch (err: any) {
    console.error('Error in GET /api/leads/:id:', err);
    return res.status(500).json({ error: 'Failed to retrieve lead details', message: err.message });
  }
});

// GET /api/followups - Eligible follow-up leads scoped cleanly by user role with authoritative lead ID mapping
app.get('/api/followups', (req, res) => {
  try {
    const reqUser = extractUserFromRequest(req);
    if (!reqUser || !canAccessModule(reqUser, 'Leads')) {
      return res.status(403).json({
        error: 'Access Restricted',
        message: 'You do not have permission to access follow-up leads.',
        code: 403,
        allowed: false,
      });
    }

    const { branch = '', status = 'All', search = '', q = '', page = '1', limit = '50', all = 'false' } = req.query;

    if (branch && String(branch).toLowerCase() !== 'all') {
      const branchAccess = validateBookingBranchQueryAccess(reqUser, String(branch), RAW_STAFF_LIST);
      if (!branchAccess.allowed) {
        return res.status(403).json({
          error: 'Access Restricted',
          message: branchAccess.reason,
          code: 403,
          allowed: false,
        });
      }
    }

    let sourceLeads = cachedServerLeads;
    if (sourceLeads.length === 0) {
      sourceLeads = readLeadsFromFile();
      cachedServerLeads = sourceLeads;
    }

    let eligible = sourceLeads.filter(
      (l) => isLeadEligibleForFollowupList(l) && canUserAccessFollowupLead(reqUser, l)
    );

    if (branch && String(branch).toLowerCase() !== 'all') {
      const bLower = normalizeBookingBranchName(String(branch)).toLowerCase();
      eligible = eligible.filter(
        (l) => resolveBookingRecordBranchAndOwners(l, RAW_STAFF_LIST).branch.toLowerCase() === bLower
      );
    }

    const searchQuery = String(search || q || '').toLowerCase().trim();
    if (searchQuery) {
      eligible = eligible.filter(
        (l) =>
          String(l.id || '').toLowerCase().includes(searchQuery) ||
          String(l.displayId || '').toLowerCase().includes(searchQuery) ||
          String(l.name || '').toLowerCase().includes(searchQuery) ||
          String(l.phone || '').includes(searchQuery) ||
          String(l.projectInterested || '').toLowerCase().includes(searchQuery)
      );
    }

    const mapped = eligible.map((l) => {
      const history = Array.isArray(l.followUpHistory) ? l.followUpHistory : [];
      const pendingItem = history.find((f: any) => f.status === 'Pending' || f.status === 'Scheduled');
      const latestItem = pendingItem || history[history.length - 1];
      const fupStatus = latestItem?.status || (l.status === 'Missed Followup' ? 'Missed' : 'Pending');
      return {
        id: l.id,
        rawLeadId: l.id,
        leadId: l.id,
        displayId: l.displayId || (l as any).seqStr || String((l as any).seqNumber || l.id),
        leadName: l.name,
        phone: l.phone,
        project: l.projectInterested || (l as any).project || 'General Inquiry',
        branch: resolveBookingRecordBranchAndOwners(l, RAW_STAFF_LIST).branch,
        assignedTo: l.assignedTo || 'Unassigned',
        assignedStaffId: l.assignedStaffId || 'unassigned',
        status: fupStatus,
        dueOn: latestItem?.nextFollowUpDate || latestItem?.date || l.nextFollowUpDate || 'Today',
        nextFollowUpDate: l.nextFollowUpDate || latestItem?.nextFollowUpDate || null,
        notes: latestItem?.notes || l.notes || '',
        lead: l,
      };
    });

    const stFilter = String(status || 'All').toLowerCase().trim();
    const filteredByStatus =
      stFilter === 'all'
        ? mapped
        : mapped.filter((item) => String(item.status || '').toLowerCase() === stFilter);

    const total = filteredByStatus.length;
    if (all === 'true' || limit === 'all') {
      return res.json({
        success: true,
        followups: filteredByStatus,
        total,
        page: 1,
        limit: total,
        totalPages: 1,
      });
    }

    const pageNum = Math.max(1, parseInt(String(page), 10) || 1);
    const effectiveLimit = Math.max(1, parseInt(String(limit), 10) || 50);
    const totalPages = Math.ceil(total / effectiveLimit) || 1;
    const startIndex = (pageNum - 1) * effectiveLimit;
    const paginated = filteredByStatus.slice(startIndex, startIndex + effectiveLimit);

    return res.json({
      success: true,
      followups: paginated,
      total,
      page: pageNum,
      limit: effectiveLimit,
      totalPages,
    });
  } catch (err: any) {
    console.error('Error in GET /api/followups:', err);
    return res.status(500).json({ error: 'Failed to retrieve follow-up leads', message: err.message });
  }
});

// GET /api/routing-rules - Fetch Stored Routing Rules
app.get('/api/routing-rules', (req, res) => {
  const rules = readRoutingRulesFromFile();
  return res.json({ success: true, rules });
});

// POST /api/routing-rules - Persist Stored Routing Rules
app.post('/api/routing-rules', (req, res) => {
  try {
    const { rules } = req.body;
    if (!Array.isArray(rules)) {
      return res.status(400).json({ error: 'rules must be an array' });
    }
    writeRoutingRulesToFile(rules);
    return res.json({ success: true, count: rules.length });
  } catch (err: any) {
    return res.status(500).json({ error: 'Failed to save routing rules', message: err.message });
  }
});

// ── UNIFIED CRM METRICS REST ENDPOINTS ──
app.get('/api/metrics', (req, res) => {
  try {
    const { branch, period = 'Monthly', role, user, timeWindow } = req.query;
    let leads = [...cachedServerLeads];
    if (leads.length === 0) {
      leads = readLeadsFromFile();
      cachedServerLeads = leads;
    }
    const reqUser = extractUserFromRequest(req);
    const currentUser = reqUser ? {
      name: reqUser.name || (user ? String(user) : undefined),
      role: reqUser.role || (role ? String(role) : undefined),
      location: branch ? String(branch) : (reqUser.location || reqUser.branch)
    } : (user || role ? { name: user ? String(user) : 'User', role: role ? String(role) : 'Sales Executive' } : undefined);

    const sharedMetrics = getSharedCrmMetrics(leads, {
      currentUser,
      userRole: reqUser?.role || (role ? String(role) : undefined),
      branch: branch ? String(branch) : (reqUser?.location || reqUser?.branch),
      timeWindow: timeWindow ? (String(timeWindow) as any) : undefined
    });

    const metrics = getUnifiedCrmMetrics(leads, undefined, {
      branch: branch ? String(branch) : undefined,
    });
    return res.json({ success: true, metrics, sharedMetrics });
  } catch (err: any) {
    console.error('Error in /api/metrics:', err);
    return res.status(500).json({ error: 'Failed to calculate CRM metrics', message: err.message });
  }
});

app.get('/api/metrics/shared', (req, res) => {
  try {
    const { branch, role, user, timeWindow } = req.query;
    let leads = [...cachedServerLeads];
    if (leads.length === 0) {
      leads = readLeadsFromFile();
      cachedServerLeads = leads;
    }
    const reqUser = extractUserFromRequest(req);
    const currentUser = reqUser ? {
      name: reqUser.name || (user ? String(user) : undefined),
      role: reqUser.role || (role ? String(role) : undefined),
      location: branch ? String(branch) : (reqUser.location || reqUser.branch)
    } : (user || role ? { name: user ? String(user) : 'User', role: role ? String(role) : 'Sales Executive' } : undefined);

    const sharedMetrics = getSharedCrmMetrics(leads, {
      currentUser,
      userRole: reqUser?.role || (role ? String(role) : undefined),
      branch: branch ? String(branch) : (reqUser?.location || reqUser?.branch),
      timeWindow: timeWindow ? (String(timeWindow) as any) : undefined
    });

    return res.json({ success: true, ...sharedMetrics });
  } catch (err: any) {
    console.error('Error in /api/metrics/shared:', err);
    return res.status(500).json({ error: 'Failed to calculate shared CRM metrics', message: err.message });
  }
});

app.post('/api/metrics/calculate', (req, res) => {
  try {
    const { leads = cachedServerLeads, branch, period = 'Monthly', staff, role, user, timeWindow } = req.body;
    const reqUser = extractUserFromRequest(req);
    const currentUser = reqUser ? {
      name: reqUser.name || (user ? String(user) : undefined),
      role: reqUser.role || (role ? String(role) : undefined),
      location: branch ? String(branch) : (reqUser.location || reqUser.branch)
    } : (user || role ? { name: user ? String(user) : 'User', role: role ? String(role) : 'Sales Executive' } : undefined);

    const sharedMetrics = getSharedCrmMetrics(leads, {
      currentUser,
      userRole: reqUser?.role || (role ? String(role) : undefined),
      branch: branch ? String(branch) : (reqUser?.location || reqUser?.branch),
      timeWindow: timeWindow ? (String(timeWindow) as any) : undefined
    });

    const metrics = getUnifiedCrmMetrics(leads, staff, {
      branch: branch ? String(branch) : undefined,
    });
    return res.json({ success: true, metrics, sharedMetrics });
  } catch (err: any) {
    console.error('Error in /api/metrics/calculate:', err);
    return res.status(500).json({ error: 'Failed to calculate CRM metrics', message: err.message });
  }
});

// GET /api/metrics/validate - Diagnostic and verification endpoint for CRM data accuracy
app.get('/api/metrics/validate', (req, res) => {
  try {
    let leads = [...cachedServerLeads];
    if (leads.length === 0) {
      leads = readLeadsFromFile();
      cachedServerLeads = leads;
    }

    const shared = getSharedCrmMetrics(leads, { isAdmin: true });
    
    // Check ID uniqueness
    const seenIds = new Set<string>();
    const duplicateIds: string[] = [];
    leads.forEach(l => {
      if (seenIds.has(l.id)) duplicateIds.push(l.id);
      seenIds.add(l.id);
    });

    // Check status consistency
    const statusSum = Object.values(shared.statusWise).reduce((a: number, b: number) => a + b, 0);
    const statusConsistent = statusSum === leads.length;

    // Check assignment consistency
    const assignmentSum = shared.assignedLeads.count + shared.unassignedLeads.count;
    const assignmentConsistent = assignmentSum === leads.length;

    const validationReport = {
      timestampIST: new Date().toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' }),
      totalLeads: leads.length,
      metrics: {
        totalLeads: shared.totalLeads.count,
        newLeadsIn: shared.newEnquiries.count,
        noFutureActivity: shared.noFutureActivity.count,
        todayFollowups: shared.todayFollowups.count,
        upcomingFollowups: shared.upcomingFollowups.count,
        overdueFollowups: shared.overdueFollowups.count,
        assignedLeads: shared.assignedLeads.count,
        unassignedLeads: shared.unassignedLeads.count,
        convertedLeads: shared.convertedLeads.count,
        lostLeads: shared.lostLeads.count,
        facebookLeads: shared.facebookLeads.count,
        totalActivities: shared.totalActivities.count,
        siteVisitsConducted: shared.siteVisits.conductedCount,
        siteVisitsScheduled: shared.siteVisits.scheduledCount,
        duplicatesCases: shared.duplicates.conflictCasesCount,
      },
      checks: {
        uniqueIdsPass: duplicateIds.length === 0,
        duplicateIdsCount: duplicateIds.length,
        statusSumConsistent: statusConsistent,
        statusSum: statusSum,
        assignmentSumConsistent: assignmentConsistent,
        assignmentSum: assignmentSum,
        noFutureActivityIntegrityPass: shared.noFutureActivity.count + shared.convertedLeads.count + shared.upcomingFollowups.count >= leads.length - 100
      },
      isAuthoritativeAndConsistent: duplicateIds.length === 0 && statusConsistent && assignmentConsistent
    };

    return res.json({ success: true, validation: validationReport });
  } catch (err: any) {
    console.error('Error in /api/metrics/validate:', err);
    return res.status(500).json({ error: 'Failed to validate metrics', message: err.message });
  }
});

// ── PERSISTENT SITE VISITS STORAGE & REST ENDPOINTS ──
const SITE_VISITS_DATA_DIR = path.join(process.cwd(), 'data');
const SITE_VISITS_DATA_FILE = path.join(SITE_VISITS_DATA_DIR, 'site_visits.json');

function ensureSiteVisitStorage() {
  try {
    if (!fs.existsSync(SITE_VISITS_DATA_DIR)) {
      fs.mkdirSync(SITE_VISITS_DATA_DIR, { recursive: true });
    }
    if (!fs.existsSync(SITE_VISITS_DATA_FILE)) {
      fs.writeFileSync(SITE_VISITS_DATA_FILE, JSON.stringify([], null, 2), 'utf8');
    }
  } catch (err) {
    console.warn('Could not initialize site visits storage:', err);
  }
}

function readSiteVisitsFromFile(): any[] {
  try {
    ensureSiteVisitStorage();
    if (fs.existsSync(SITE_VISITS_DATA_FILE)) {
      const raw = fs.readFileSync(SITE_VISITS_DATA_FILE, 'utf8');
      return JSON.parse(raw);
    }
  } catch (err) {
    console.error('Error reading site_visits.json:', err);
  }
  return [];
}

function writeSiteVisitsToFile(visits: any[]) {
  try {
    ensureSiteVisitStorage();
    fs.writeFileSync(SITE_VISITS_DATA_FILE, JSON.stringify(visits, null, 2), 'utf8');
  } catch (err) {
    console.error('Error writing site_visits.json:', err);
  }
}

let cachedSiteVisits: any[] = readSiteVisitsFromFile();

// Record a new Site Visit
app.post('/api/site-visits', (req, res) => {
  try {
    const {
      leadId,
      leadName,
      propertyIds = [],
      properties = [],
      conductorId,
      conductorName,
      notes = '',
      visitDate,
      stage = 'Visit done',
      currentUser,
    } = req.body;

    if (!leadId) {
      return res.status(400).json({ error: 'Lead ID is required to record a site visit.' });
    }

    const propList = properties.length > 0 ? properties : propertyIds;
    if (!propList || propList.length === 0) {
      return res.status(400).json({ error: 'At least one property must be selected for the site visit.' });
    }

    const newRecord = {
      id: `sv_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`,
      leadId: String(leadId),
      leadName: leadName || '',
      propertyIds: Array.isArray(propertyIds) ? propertyIds : [propertyIds],
      properties: Array.isArray(propList) ? propList : [propList],
      conductorId: conductorId || currentUser?.id || 'unassigned',
      conductorName: conductorName || currentUser?.name || 'Staff Member',
      notes: notes || '',
      status: 'Conducted',
      stage: stage || 'Visit done',
      visitDate: visitDate || new Date().toISOString(),
      createdAt: new Date().toISOString(),
    };

    cachedSiteVisits.unshift(newRecord);
    writeSiteVisitsToFile(cachedSiteVisits);

    console.log(`[SiteVisit] Successfully recorded site visit #${newRecord.id} for lead ${leadId} (${propList.join(', ')})`);

    return res.status(201).json({
      success: true,
      message: 'Site visit recorded successfully',
      siteVisit: newRecord,
    });
  } catch (err: any) {
    console.error('[SiteVisit] Error saving site visit:', err);
    return res.status(500).json({ error: 'Failed to record site visit', message: err.message });
  }
});

// Retrieve Site Visits
app.get('/api/site-visits', (req, res) => {
  const { leadId } = req.query;
  let results = [...cachedSiteVisits];
  if (leadId) {
    const clean = String(leadId).replace('#', '').trim().toLowerCase();
    results = results.filter(
      (v) => String(v.leadId).replace('#', '').trim().toLowerCase() === clean
    );
  }
  return res.json({ siteVisits: results, count: results.length });
});

// 0. API: Health Check
app.get('/api/health', (req, res) => {
  res.json({ status: 'ok', service: 'GrowmoreCRM Server', timestamp: new Date().toISOString() });
});

// 1. API: Lead scoring, next steps, and message drafts
app.post('/api/ai/score-lead', async (req, res) => {
  const { name, budget, projectInterested, propertyType, status, priority, notes, visitHistory, followUpHistory } = req.body;

  if (!name) {
    return res.status(400).json({ error: 'Lead name is required' });
  }

  const isMock = !process.env.GEMINI_API_KEY;

  if (isMock) {
    // Elegant realistic fallback calculations
    let score = 50;
    if (priority === 'High') score += 25;
    if (status === 'Opportunity') score += 15;
    if (status === 'Site Visit') score += 10;
    if (status === 'Booked') score = 98;
    if (status === 'Lost') score = 5;
    if (notes?.toLowerCase().includes('very interested') || notes?.toLowerCase().includes('budget matches')) score += 10;

    score = Math.min(100, Math.max(0, score));

    const mockSummary = `[SIMULATED FEEDBACK] Lead ${name} shows solid purchase intent for the ${propertyType} in ${projectInterested}. Since the current status is "${status}", they are in an active consideration cycle. Budget level (${budget}) aligns perfectly with current configurations.`;
    const mockAction = `Schedule a direct face-to-face walkthrough or coordinate with their family members to address structural layouts.`;
    const mockDraft = `Hi ${name},\n\nHope you are doing well! This is in reference to your interest in our ${propertyType} units at ${projectInterested}. We have some exciting updates regarding payment options and custom floor layouts that fit your budget (${budget}) perfectly. Let me know when you would be free for a brief call tomorrow.\n\nWarm regards,\nGrowMore Housing Team`;

    return res.json({
      aiScore: score,
      aiSummary: mockSummary,
      followUpAction: mockAction,
      emailDraft: mockDraft,
      isMocked: true
    });
  }

  try {
    const client = getGeminiClient();
    const prompt = `Analyze this real estate sales lead details and provide qualification scoring, recommendations, and email draft.
Lead Name: ${name}
Project: ${projectInterested}
Property Type: ${propertyType}
Budget: ${budget}
Status: ${status}
Priority: ${priority}
Staff Notes: ${notes}
Site Visit History: ${JSON.stringify(visitHistory || [])}
Follow-up History: ${JSON.stringify(followUpHistory || [])}

Perform deep assessment:
1. Calculate a buy-intent score (0-100) where high score means they are ready to book.
2. Provide a 2-3 sentence strategic summary and next steps.
3. Suggest a concrete follow-up action plan.
4. Craft a beautiful, polite, personalized email/WhatsApp message draft matching their exact budget and property type interest.

Return the result as a raw JSON object matching the requested schema exactly.`;

    const response = await client.models.generateContent({
      model: 'gemini-2.5-flash',
      contents: prompt,
      config: {
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            aiScore: {
              type: Type.INTEGER,
              description: 'A percentage score (0 to 100) representing qualification/readiness to purchase.'
            },
            aiSummary: {
              type: Type.STRING,
              description: 'Strategic summary explaining the rating and evaluating their core preferences/needs.'
            },
            followUpAction: {
              type: Type.STRING,
              description: 'Clear actionable advice for the assigned executive.'
            },
            emailDraft: {
              type: Type.STRING,
              description: 'Personalized outreach email or WhatsApp text template formatted beautifully with newlines.'
            }
          },
          required: ['aiScore', 'aiSummary', 'followUpAction', 'emailDraft']
        }
      }
    });

    const text = response.text || '{}';
    const parsed = JSON.parse(text);
    return res.json({ ...parsed, isMocked: false });
  } catch (error: any) {
    console.error('Gemini API Error:', error);
    return res.status(500).json({ error: 'AI generation failed', message: error.message });
  }
});

// 2. API: CRM analytics report and business recommendations
app.post('/api/ai/business-insights', async (req, res) => {
  const { leads, bookings, properties } = req.body;
  const isMock = !process.env.GEMINI_API_KEY;

  if (isMock) {
    return res.json({
      overallHealth: "Excellent. Conversion rates are solid with 'Organic' and 'Referral' leads leading the charts. 'Meta Ads' are delivering high volumes but require stricter screening.",
      recommendations: [
        "Focus telecalling efforts heavily on Meta Ads leads under 3 days old to capture high intent.",
        "Highlight 'Plot 15' in upcoming weekend walk-ins since Plot 12 is on Hold.",
        "Launch an exclusive early-bird down-payment incentive for verified leads in Opportunity stage."
      ],
      marketTrend: "High buyer demand in premium villa layouts and compact 2BHK units. Rising interest rates may spark urgency among mid-range budgets.",
      isMocked: true
    });
  }

  try {
    const client = getGeminiClient();
    const prompt = `You are an elite Real Estate CRM Analyst. Analyze the following project data:
Leads summary: ${JSON.stringify(leads || [])}
Bookings summary: ${JSON.stringify(bookings || [])}
Properties status: ${JSON.stringify(properties || [])}

Provide strategic real estate intelligence inside a JSON object:
- "overallHealth": Quick expert review of sales health and campaign ROI.
- "recommendations": Array of 3 highly actionable, concrete directives for the sales managers/telecallers.
- "marketTrend": General market demand insight based on these project statistics.

Return only the valid JSON matching this schema structure.`;

    const response = await client.models.generateContent({
      model: 'gemini-2.5-flash',
      contents: prompt,
      config: {
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            overallHealth: { type: Type.STRING },
            recommendations: {
              type: Type.ARRAY,
              items: { type: Type.STRING }
            },
            marketTrend: { type: Type.STRING }
          },
          required: ['overallHealth', 'recommendations', 'marketTrend']
        }
      }
    });

    const parsed = JSON.parse(response.text || '{}');
    return res.json({ ...parsed, isMocked: false });
  } catch (error: any) {
    console.error('Insights API Error:', error);
    return res.status(500).json({ error: 'Failed to generate insights', message: error.message });
  }
});

// Serve static assets or mount Vite dev middleware
async function setupVite() {
  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        watch: {
          ignored: [
            '**/data/**',
            '**/data/leads.json',
            '**/data/routing_rules.json',
            '**/*.log',
            '**/.git/**',
            '**/dist/**'
          ]
        }
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), 'dist');
    app.use(express.static(distPath));
    app.get('*', (req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }
}

function startServer(port: number, maxRetries = 10) {
  const server = app.listen(port, '0.0.0.0', () => {
    console.log(`Server successfully started on http://localhost:${port}`);
  });

  server.on('error', (err: any) => {
    if (err.code === 'EADDRINUSE') {
      if (maxRetries > 0) {
        console.warn(`⚠️  Port ${port} is in use. Trying port ${port + 1}...`);
        startServer(port + 1, maxRetries - 1);
      } else {
        console.error(`\n❌ Could not find an open port starting from ${PORT}.`);
        console.error(`💡 Tip: You can kill the process using port ${port} with: npx kill-port ${port}\n`);
        process.exit(1);
      }
    } else {
      console.error('Server error:', err);
    }
  });
}

setupVite().then(() => {
  startServer(PORT);
}).catch((err) => {
  console.error('Vite initialization error:', err);
});

