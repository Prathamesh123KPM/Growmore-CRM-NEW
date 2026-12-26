/**
 * Lead Deduplication & Admin Merge Utilities
 *
 * Implements strict, ordered deduplication for incoming Facebook leads:
 * 1. leadgen_id check first (exact duplicate submission -> skip / idempotent).
 * 2. Normalized phone number (+91 10-digit) check second (existing customer enquiry ->
 *    attach enquiry as activity on existing lead, flag as re-enquired, do NOT create new row).
 * 3. Comprehensive admin merge tool for consolidating existing duplicate pairs.
 */

import { Lead, LeadLog } from '../types';
import { formatUtcToAsiaKolkata, sanitizeLeadInsertTimestamps } from './metaTimestampUtils';
import { isLeadBookedOrTerminalForFollowUp } from './followUpNotificationUtils';

/**
/**
 * Normalizes any phone number on ingest:
 * 1. Strips spaces, symbols, and non-digit characters.
 * 2. Strips a leading 0 and the 91/+91 prefix.
 * 3. If valid (10 digits starting with 6-9), stores as +91XXXXXXXXXX.
 * 4. If invalid (not 10 digits starting with 6-9), flags as 'Invalid phone'
 *    for telecallers to review, instead of dropping.
 */
export interface PhoneNormalizationResult {
  storedPhone: string; // e.g. "+91XXXXXXXXXX"
  phone10: string; // 10-digit base number
  isValid: boolean; // Exactly 10 digits starting with 6-9
  flag: 'Valid phone' | 'Invalid phone';
  reason?: string;
}

export function normalizeAndValidateIngestPhone(phone?: string | null): PhoneNormalizationResult {
  if (!phone || !String(phone).trim()) {
    return {
      storedPhone: '',
      phone10: '',
      isValid: false,
      flag: 'Invalid phone',
      reason: 'Missing phone number'
    };
  }

  // 1. Strip spaces, symbols, punctuation (leave only digits)
  let digits = String(phone).replace(/\D/g, '');

  // 2. Strip leading 0 and 91 / +91 prefix
  // Handles "+91", "91", "0", "091", "+91 0", etc.
  let changed = true;
  while (changed && digits.length > 10) {
    changed = false;
    if (digits.startsWith('0')) {
      digits = digits.replace(/^0+/, '');
      changed = true;
    } else if (digits.startsWith('91') && digits.length === 12) {
      digits = digits.slice(2);
      changed = true;
    }
  }
  // Strip any remaining leading 0 (e.g. 09820012345 -> 9820012345)
  if (digits.startsWith('0')) {
    digits = digits.replace(/^0+/, '');
  }

  // 3. Validation rule: 10 digits starting with 6-9
  const isValid = /^[6-9]\d{9}$/.test(digits);

  if (isValid) {
    return {
      storedPhone: `+91${digits}`,
      phone10: digits,
      isValid: true,
      flag: 'Valid phone'
    };
  }

  // 4. Invalid phone (not 10 digits starting with 6-9):
  // Flag as 'Invalid phone' for telecallers to review, instead of dropping!
  let reason = 'Phone number is not a valid 10-digit mobile number';
  if (digits.length === 10 && !/^[6-9]/.test(digits)) {
    reason = `10-digit number starts with '${digits[0]}' (must start with 6, 7, 8, or 9)`;
  } else if (digits.length < 10) {
    reason = `Phone number has only ${digits.length} digits (expected 10 digits starting with 6-9)`;
  } else if (digits.length > 10) {
    reason = `Phone number has ${digits.length} digits (expected 10 digits starting with 6-9)`;
  }

  const storedPhone = digits.length === 10
    ? `+91${digits}`
    : (digits ? (digits.startsWith('91') ? `+${digits}` : `+91${digits}`) : String(phone).trim());

  return {
    storedPhone,
    phone10: digits.length >= 10 ? digits.slice(-10) : digits,
    isValid: false,
    flag: 'Invalid phone',
    reason
  };
}

export function normalizePhone10(phone?: string | null): string {
  const res = normalizeAndValidateIngestPhone(phone);
  return res.phone10;
}

/**
 * Formats a phone number as +91XXXXXXXXXX
 */
export function formatPhoneWithPlus91(phone?: string | null): string {
  const res = normalizeAndValidateIngestPhone(phone);
  if (res.storedPhone) {
    return res.storedPhone;
  }
  return phone || '';
}

/**
 * Checks whether two phone numbers represent the same normalized 10-digit mobile number
 */
export function isSameLeadPhone(phoneA?: string | null, phoneB?: string | null): boolean {
  const a = normalizePhone10(phoneA);
  const b = normalizePhone10(phoneB);
  return Boolean(a && b && a.length === 10 && a === b);
}

export type DedupeIncomingAction = 'DUPLICATE_LEADGEN_SKIPPED' | 'RE_ENQUIRY_ATTACHED' | 'INSERT';

export interface DedupeIncomingResult {
  action: DedupeIncomingAction;
  lead: Lead;
  updatedMasterLead?: Lead; // Alias for lead when action is RE_ENQUIRY_ATTACHED
  sanitizedLead?: Lead;     // Alias for lead when action is INSERT
  existingLeadId?: string;
  message: string;
}

/**
 * Deduplicates an incoming Facebook lead against an existing leads collection:
 * - Checks leadgen_id first (drops exact duplicate submissions)
 * - Checks normalized 10-digit phone number second (attaches as activity on existing lead, flags as re-enquired)
 * - Normalizes phone to +91XXXXXXXXXX
 * - Flags non-10 digit numbers not starting with 6-9 as 'Invalid phone' for telecallers to review, instead of dropping
 */
export function deduplicateIncomingLead(
  incomingLead: Lead,
  existingLeads: Lead[],
  options?: { now?: Date; actorName?: string }
): DedupeIncomingResult {
  const incomingLeadgenId = (incomingLead.leadgenId || (incomingLead as any).leadgen_id || '').trim();
  const phoneNorm = normalizeAndValidateIngestPhone(incomingLead.phone);
  const now = options?.now || new Date();
  const actor = options?.actorName || 'Meta Ads Ingestion Engine';

  // ── STEP 1: Dedupe on leadgen_id first ──
  if (incomingLeadgenId) {
    const existingByLeadgen = existingLeads.find(l => {
      if (!l) return false;
      const existingLid = (l.leadgenId || (l as any).leadgen_id || '').trim();
      if (existingLid && existingLid === incomingLeadgenId) return true;
      if (l.id === `lead_live_${incomingLeadgenId}` || l.id === incomingLeadgenId) return true;
      return false;
    });

    if (existingByLeadgen) {
      return {
        action: 'DUPLICATE_LEADGEN_SKIPPED',
        lead: existingByLeadgen,
        existingLeadId: existingByLeadgen.id,
        message: `Duplicate leadgen_id "${incomingLeadgenId}" skipped (already registered as lead #${existingByLeadgen.id}).`
      };
    }
  }

  // ── STEP 2: Dedupe on normalized phone number (+91 10-digit) second ──
  if (phoneNorm.phone10 && phoneNorm.phone10.length === 10) {
    const existingByPhoneIndex = existingLeads.findIndex(l => {
      if (!l) return false;
      const p = normalizePhone10(l.phone || (l as any).contactNo);
      return p === phoneNorm.phone10;
    });

    if (existingByPhoneIndex !== -1) {
      const existing = { ...existingLeads[existingByPhoneIndex] };
      const istTime = formatUtcToAsiaKolkata(
        incomingLead.created_time || incomingLead.createdAt || now
      ).istFullDisplay;

      const campaignName = incomingLead.campaign || incomingLead.campaignName || 'Meta Ads';
      const projectName = incomingLead.projectInterested || incomingLead.project || 'Growmore Property';
      const formName = incomingLead.formId || projectName;
      const budgetText = incomingLead.budget ? ` | Budget: ${incomingLead.budget}` : '';
      const propertyText = incomingLead.propertyType ? ` | Unit: ${incomingLead.propertyType}` : '';

      // Create new activity log entry for the re-enquiry
      const reEnquiryLog: LeadLog = {
        id: `log_reenquiry_${Date.now()}_${Math.floor(Math.random() * 1000)}`,
        timestamp: istTime,
        user: actor,
        role: 'System',
        action: 'Meta Ad Re-Enquiry Received',
        details: `Customer re-enquired via Meta Ad Campaign: "${campaignName}" (Form: ${formName}${incomingLeadgenId ? ` | Leadgen ID: ${incomingLeadgenId}` : ''}). Interested in: ${projectName}${propertyText}${budgetText}.`
      };

      // Flag as re-enquired
      const previousLogs = Array.isArray(existing.changeLogs) ? existing.changeLogs : [];
      const previousSecondaries = Array.isArray(existing.secondaryEnquiries) ? existing.secondaryEnquiries : [];

      // Guard: If this exact incomingLeadgenId was already recorded in secondary enquiries or logs, do not duplicate
      if (incomingLeadgenId && previousSecondaries.some(s => s && s.leadgenId === incomingLeadgenId)) {
        return {
          action: 'DUPLICATE_LEADGEN_SKIPPED',
          lead: existing,
          existingLeadId: existing.id,
          message: `Duplicate leadgen_id "${incomingLeadgenId}" already recorded in secondary enquiries for lead #${existing.id}.`
        };
      }

      const updatedExisting: Lead = {
        ...existing,
        isReEnquired: true,
        reEnquiryCount: (existing.reEnquiryCount || 0) + 1,
        lastReEnquiredAt: istTime,
        lastReEnquiredCampaign: campaignName,
        lastReEnquiredProject: projectName,
        // Preserve locked terminal stage/subStatus (Lost, Unqualified, Booked) unless explicitly changed by an authorized user
        subStatus: existing.subStatus || (isLeadBookedOrTerminalForFollowUp(existing) || existing.status === 'Dead / No Response' ? existing.subStatus : 'Warm'),
        changeLogs: [reEnquiryLog, ...previousLogs].slice(0, 50),
        secondaryEnquiries: [
          ...previousSecondaries,
          {
            leadgenId: incomingLeadgenId || undefined,
            formId: incomingLead.formId || incomingLead.form_id,
            form_id: incomingLead.form_id || incomingLead.formId,
            campaign_id: incomingLead.campaign_id || incomingLead.campaignId,
            campaignId: incomingLead.campaign_id || incomingLead.campaignId,
            adset_id: incomingLead.adset_id || incomingLead.adsetId,
            adsetId: incomingLead.adset_id || incomingLead.adsetId,
            ad_id: incomingLead.ad_id || incomingLead.adId,
            adId: incomingLead.ad_id || incomingLead.adId,
            rawFormName: incomingLead.rawFormName || formName,
            campaign: campaignName,
            projectInterested: projectName,
            propertyType: incomingLead.propertyType,
            budget: incomingLead.budget,
            receivedTime: istTime
          }
        ]
      };

      return {
        action: 'RE_ENQUIRY_ATTACHED',
        lead: updatedExisting,
        updatedMasterLead: updatedExisting,
        existingLeadId: existing.id,
        message: `Existing phone (+91 ${phoneNorm.phone10}) matched lead #${existing.id}. New enquiry for "${projectName}" attached as activity log and flagged as re-enquired.`
      };
    }
  }

  // ── STEP 3: Truly new unique lead (DO NOT DROP INVALID NUMBERS) ──
  const sanitized = sanitizeLeadInsertTimestamps(incomingLead, now);
  // Store normalized phone as +91XXXXXXXXXX
  sanitized.phone = phoneNorm.storedPhone;

  // Flag numbers that aren't 10 digits starting with 6-9 as 'Invalid phone' for telecallers to review
  if (!phoneNorm.isValid) {
    sanitized.isInvalidPhone = true;
    sanitized.phoneValidationStatus = 'INVALID';
    sanitized.phoneReviewReason = phoneNorm.reason;
    sanitized.subStatus = 'Invalid phone';

    const phoneFlagLog: LeadLog = {
      id: `log_invalidphone_${Date.now()}_${Math.floor(Math.random() * 1000)}`,
      timestamp: formatUtcToAsiaKolkata(now).istFullDisplay,
      user: actor,
      role: 'System',
      action: 'Invalid Phone Flagged',
      details: `Phone "${incomingLead.phone || 'N/A'}" flagged as "Invalid phone" for telecaller review: ${phoneNorm.reason}. Stored as: ${phoneNorm.storedPhone}.`
    };
    sanitized.changeLogs = [phoneFlagLog, ...(sanitized.changeLogs || [])];
  } else {
    sanitized.isInvalidPhone = false;
    sanitized.phoneValidationStatus = 'VALID';
  }

  return {
    action: 'INSERT',
    lead: sanitized,
    sanitizedLead: sanitized,
    message: phoneNorm.isValid
      ? `New unique lead registered for "${sanitized.name}" (${sanitized.phone}).`
      : `New lead registered for "${sanitized.name}" with Invalid phone (${sanitized.phone}) flagged for telecaller review.`
  };
}

/**
 * Process a batch of incoming leads against existing CRM leads:
 * - Drops duplicate leadgen_ids
 * - Attaches new enquiries to existing phone numbers
 * - Inserts brand new leads (preserving invalid phones flagged for telecaller review)
 */
export function processIncomingLeadsBatch(
  incomingBatch: Lead[],
  currentLeads: Lead[],
  options?: { now?: Date; actorName?: string }
): {
  insertedLeads: Lead[];
  updatedLeads: Lead[];
  allLeads: Lead[];
  duplicateCount: number;
  reEnquiryCount: number;
  newInsertCount: number;
  insertedCount: number;
  reEnquiredCount: number;
  logSummary: string[];
} {
  const leadMap = new Map<string, Lead>();
  currentLeads.forEach(l => {
    if (l && l.id) leadMap.set(l.id, l);
  });

  const insertedLeads: Lead[] = [];
  const updatedLeads: Lead[] = [];
  const logSummary: string[] = [];

  let duplicateCount = 0;
  let reEnquiryCount = 0;
  let newInsertCount = 0;

  for (const incoming of incomingBatch) {
    const activeList = Array.from(leadMap.values());
    const res = deduplicateIncomingLead(incoming, activeList, options);

    if (res.action === 'DUPLICATE_LEADGEN_SKIPPED') {
      duplicateCount++;
      logSummary.push(`[Idempotent Duplicate] ${res.message}`);
    } else if (res.action === 'RE_ENQUIRY_ATTACHED') {
      reEnquiryCount++;
      leadMap.set(res.lead.id, res.lead);
      updatedLeads.push(res.lead);
      logSummary.push(`[Re-Enquiry] ${res.message}`);
    } else {
      newInsertCount++;
      leadMap.set(res.lead.id, res.lead);
      insertedLeads.push(res.lead);
      logSummary.push(`[New Insert] ${res.message}`);
    }
  }

  return {
    insertedLeads,
    updatedLeads,
    allLeads: Array.from(leadMap.values()),
    duplicateCount,
    reEnquiryCount,
    newInsertCount,
    insertedCount: newInsertCount,
    reEnquiredCount: reEnquiryCount,
    logSummary
  };
}

/**
 * Merges a duplicate lead pair (Master vs Secondary) field-by-field:
 * - Retains Master lead as primary row
 * - Merges all activity logs, visit histories, followups, and notes from secondary
 * - Marks master lead as re-enquired with audit log
 * - Removes secondary lead from active dataset
 */
export function mergeLeadPair(
  masterLead: Lead,
  secondaryLead: Lead,
  fieldOverrides?: Partial<Lead>,
  mergedBy: string = 'Admin Sandeep Sharma'
): {
  mergedMaster: Lead;
  removedSecondaryId: string;
  auditDetails: string;
} {
  const istNow = formatUtcToAsiaKolkata(new Date()).istFullDisplay;

  // 1. Merge changeLogs (no duplicate IDs)
  const masterLogs = Array.isArray(masterLead.changeLogs) ? masterLead.changeLogs : [];
  const secondaryLogs = Array.isArray(secondaryLead.changeLogs) ? secondaryLead.changeLogs : [];
  const seenLogIds = new Set(masterLogs.map(l => l.id));
  const newLogs = [...masterLogs];

  secondaryLogs.forEach(sl => {
    if (!seenLogIds.has(sl.id)) {
      seenLogIds.add(sl.id);
      newLogs.push({
        ...sl,
        details: `[From Merged Lead #${secondaryLead.displayId || secondaryLead.id}] ${sl.details}`
      });
    }
  });

  // 2. Merge visitHistory
  const masterVisits = Array.isArray(masterLead.visitHistory) ? masterLead.visitHistory : [];
  const secondaryVisits = Array.isArray(secondaryLead.visitHistory) ? secondaryLead.visitHistory : [];
  const combinedVisits = [...masterVisits];
  secondaryVisits.forEach(sv => {
    const isDup = combinedVisits.some(mv => mv.date === sv.date && mv.propertyName === sv.propertyName);
    if (!isDup) combinedVisits.push(sv);
  });

  // 3. Merge followUpHistory
  const masterFollowUps = Array.isArray(masterLead.followUpHistory) ? masterLead.followUpHistory : [];
  const secondaryFollowUps = Array.isArray(secondaryLead.followUpHistory) ? secondaryLead.followUpHistory : [];
  const combinedFollowUps = [...masterFollowUps];
  secondaryFollowUps.forEach(sf => {
    const isDup = combinedFollowUps.some(mf => mf.date === sf.date && mf.time === sf.time && mf.notes === sf.notes);
    if (!isDup) combinedFollowUps.push(sf);
  });

  // 4. Combine notes
  let combinedNotes = masterLead.notes || '';
  if (secondaryLead.notes && !combinedNotes.includes(secondaryLead.notes)) {
    combinedNotes = combinedNotes
      ? `${combinedNotes}\n[Merged Note from #${secondaryLead.displayId || secondaryLead.id}]: ${secondaryLead.notes}`
      : `[Merged Note from #${secondaryLead.displayId || secondaryLead.id}]: ${secondaryLead.notes}`;
  }

  // 5. Combine secondaryEnquiries
  const masterSecondaries = Array.isArray(masterLead.secondaryEnquiries) ? masterLead.secondaryEnquiries : [];
  const secondarySecondaries = Array.isArray(secondaryLead.secondaryEnquiries) ? secondaryLead.secondaryEnquiries : [];
  const combinedSecondaries = [...masterSecondaries, ...secondarySecondaries];
  combinedSecondaries.push({
    leadgenId: secondaryLead.leadgenId,
    formId: secondaryLead.formId,
    campaign: secondaryLead.campaign,
    projectInterested: secondaryLead.projectInterested,
    propertyType: secondaryLead.propertyType,
    budget: secondaryLead.budget,
    receivedTime: secondaryLead.receivedTime || secondaryLead.createdDate
  });

  const auditDetails = `Merged duplicate record #${secondaryLead.displayId || secondaryLead.id} (${secondaryLead.name} | ${secondaryLead.source}) into Master Lead #${masterLead.displayId || masterLead.id} (${masterLead.name}). All activity logs, followups, and visits consolidated.`;

  // 6. Audit changelog entry
  newLogs.unshift({
    id: `log_merge_${Date.now()}_${Math.floor(Math.random() * 1000)}`,
    timestamp: istNow,
    user: mergedBy,
    role: 'Admin Merge Tool',
    action: 'Duplicate Lead Record Consolidated',
    details: auditDetails
  });

  const mergedMaster: Lead = {
    ...masterLead,
    // Fill in any blanks from secondary if master was empty
    email: masterLead.email || secondaryLead.email || '',
    budget: masterLead.budget || secondaryLead.budget || '',
    propertyType: masterLead.propertyType || secondaryLead.propertyType,
    isReEnquired: true,
    reEnquiryCount: (masterLead.reEnquiryCount || 0) + 1,
    notes: combinedNotes,
    visitHistory: combinedVisits,
    followUpHistory: combinedFollowUps,
    changeLogs: newLogs,
    secondaryEnquiries: combinedSecondaries,
    ...(fieldOverrides || {})
  };

  return {
    mergedMaster,
    removedSecondaryId: secondaryLead.id,
    auditDetails
  };
}

/**
 * Automatically merges all clean duplicate pairs in the CRM where phone number (+91 10-digit)
 * matches across multiple records. Keeps the earliest/most completed lead as master.
 */
export function batchMergeCleanPhoneDuplicates(
  leads: Lead[],
  mergedBy: string = 'Admin Sandeep Sharma'
): {
  mergedLeads: Lead[];
  mergedCount: number;
  details: Array<{ phone: string; masterId: string; secondaryId: string; name: string }>;
} {
  const phoneMap = new Map<string, Lead[]>();

  leads.forEach(l => {
    if (!l) return;
    const p10 = normalizePhone10(l.phone || (l as any).contactNo);
    if (p10 && p10.length === 10) {
      if (!phoneMap.has(p10)) phoneMap.set(p10, []);
      phoneMap.get(p10)!.push(l);
    }
  });

  const toRemoveIds = new Set<string>();
  const updatedMasters = new Map<string, Lead>();
  const details: Array<{ phone: string; masterId: string; secondaryId: string; name: string }> = [];

  phoneMap.forEach((duplicates, phoneKey) => {
    if (duplicates.length <= 1) return;

    // Pick Master: Prefer lead with Booking > Site Visit > earliest createdDate
    const sorted = [...duplicates].sort((a, b) => {
      const aIsBooked = a.status === 'Booked' ? 10 : 0;
      const bIsBooked = b.status === 'Booked' ? 10 : 0;
      if (aIsBooked !== bIsBooked) return bIsBooked - aIsBooked;

      const aVisits = (a.visitHistory || []).length;
      const bVisits = (b.visitHistory || []).length;
      if (aVisits !== bVisits) return bVisits - aVisits;

      const aLogs = (a.changeLogs || []).length;
      const bLogs = (b.changeLogs || []).length;
      if (aLogs !== bLogs) return bLogs - aLogs;

      const aDate = new Date(a.createdDate || a.createdAt || 0).getTime();
      const bDate = new Date(b.createdDate || b.createdAt || 0).getTime();
      return aDate - bDate;
    });

    let currentMaster = sorted[0];

    for (let i = 1; i < sorted.length; i++) {
      const secondary = sorted[i];
      const mergeRes = mergeLeadPair(currentMaster, secondary, undefined, mergedBy);
      currentMaster = mergeRes.mergedMaster;
      toRemoveIds.add(secondary.id);

      details.push({
        phone: phoneKey,
        masterId: currentMaster.id,
        secondaryId: secondary.id,
        name: currentMaster.name
      });
    }

    updatedMasters.set(currentMaster.id, currentMaster);
  });

  const mergedLeads = leads
    .filter(l => !toRemoveIds.has(l.id))
    .map(l => (updatedMasters.has(l.id) ? updatedMasters.get(l.id)! : l));

  return {
    mergedLeads,
    mergedCount: details.length,
    details
  };
}

export interface MergeHistoryRecord {
  mergeId?: string;
  masterId: string;
  secondaryId: string;
  clientName: string;
  mergedBy: string;
  date: string;
  status: 'Consolidated';
  details?: string;
}

const STORAGE_KEY_MERGE_HISTORY = 'boss_crm_lead_merge_history_v1';

export function getStoredMergeHistory(): MergeHistoryRecord[] {
  try {
    if (typeof localStorage === 'undefined') return [];
    const raw = localStorage.getItem(STORAGE_KEY_MERGE_HISTORY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) return parsed;
    }
  } catch (e) {}
  return [
    { mergeId: 'MERGE-801', masterId: 'L-30237', secondaryId: 'L-30288', clientName: 'Pragya Verma', mergedBy: 'Nilesh Bhagat', date: 'Jul 24, 2026 at 11:20 AM', status: 'Consolidated', details: 'Combined Meta Ads & Housing.com duplicate submissions' },
    { mergeId: 'MERGE-794', masterId: 'L-3012', secondaryId: 'L-3049', clientName: 'Ramesh Shah', mergedBy: 'Nilesh Bhagat', date: 'Jul 22, 2026 at 3:45 PM', status: 'Consolidated', details: 'Walk-in enquiry merged into existing Meta Ads record' },
    { mergeId: 'MERGE-780', masterId: 'L-28580', secondaryId: 'L-29104', clientName: 'Kantilal Solanki', mergedBy: 'Nilesh Bhagat', date: 'Jul 15, 2026 at 5:10 PM', status: 'Consolidated', details: 'CP duplicate lead consolidated into organic master' }
  ];
}

export function addStoredMergeHistory(record: MergeHistoryRecord): MergeHistoryRecord {
  const current = getStoredMergeHistory();
  const newRecord: MergeHistoryRecord = {
    mergeId: record.mergeId || `MERGE-${Math.floor(820 + Math.random() * 900)}`,
    ...record
  };
  const updated = [newRecord, ...current].slice(0, 50);
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(STORAGE_KEY_MERGE_HISTORY, JSON.stringify(updated));
    }
  } catch (e) {}
  return newRecord;
}

