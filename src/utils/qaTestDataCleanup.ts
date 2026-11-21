/**
 * Utility to purge QA test records from CRM LocalStorage & In-Memory Stores
 * Target items:
 * - L-1244 'QA TEST ShortPhone'
 * - L-1245 'QA TEST Self Assign'
 * - L-1246 'QA TEST Booking Buyer'
 * - Pending 'QA TEST Booking Buyer' booking
 * - 'QA TEST task - ignore' task
 * - QA site visit and follow-up
 */

const QA_TEST_LEAD_IDS = new Set(['l-1244', '1244', 'l-1245', '1245', 'l-1246', '1246']);
const QA_TEST_NAMES = [
  'qa test shortphone',
  'qa test self assign',
  'qa test booking buyer',
  'qa test task - ignore'
];

export function isQaTestLead(lead: any): boolean {
  if (!lead) return false;
  const id = String(lead.id || lead.displayId || '').toLowerCase().replace('#', '').trim();
  if (QA_TEST_LEAD_IDS.has(id)) return true;
  const name = String(lead.name || lead.applicantName || lead.customerName || '').toLowerCase().trim();
  if (QA_TEST_NAMES.some(qaName => name.includes(qaName))) return true;
  if (name.startsWith('qa test')) return true;
  return false;
}

export function isQaTestBooking(booking: any): boolean {
  if (!booking) return false;
  const leadId = String(booking.leadId || booking.id || '').toLowerCase().replace('#', '').trim();
  if (QA_TEST_LEAD_IDS.has(leadId)) return true;
  const name = String(booking.bookingName || booking.applicantName || booking.customerName || '').toLowerCase().trim();
  if (QA_TEST_NAMES.some(qaName => name.includes(qaName))) return true;
  if (name.startsWith('qa test')) return true;
  return false;
}

export function isQaTestTask(task: any): boolean {
  if (!task) return false;
  const title = String(task.title || task.taskName || task.task || task.name || task.description || '').toLowerCase().trim();
  if (title.includes('qa test task - ignore') || title.startsWith('qa test')) return true;
  const leadId = String(task.leadId || '').toLowerCase().replace('#', '').trim();
  if (QA_TEST_LEAD_IDS.has(leadId)) return true;
  return false;
}

export function isQaTestRecordKey(key: string, record?: any): boolean {
  const k = String(key || '').toLowerCase().replace('#', '').trim();
  if (QA_TEST_LEAD_IDS.has(k)) return true;
  if (record) {
    if (isQaTestLead(record)) return true;
    const name = String(record.name || record.leadName || record.customerName || record.notes || '').toLowerCase();
    if (QA_TEST_NAMES.some(qa => name.includes(qa))) return true;
    if (name.startsWith('qa test')) return true;
  }
  return false;
}

export interface CleanupQaTestDataResult {
  leadsPurged: number;
  bookingsPurged: number;
  tasksPurged: number;
  visitsPurged: number;
  followupsPurged: number;
}

export function purgeQaTestDataFromStorage(storageOverride?: Storage): CleanupQaTestDataResult {
  const result: CleanupQaTestDataResult = {
    leadsPurged: 0,
    bookingsPurged: 0,
    tasksPurged: 0,
    visitsPurged: 0,
    followupsPurged: 0
  };

  const storage = storageOverride || (typeof localStorage !== 'undefined' ? localStorage : null);
  if (!storage) return result;

  try {
    // 1. Purge QA Test Leads across all current and legacy lead storage keys
    const leadStorageKeys = [
      'boss_crm_leads_v105_authoritative',
      'boss_crm_leads_v100_today_only',
      'boss_crm_leads_v102_today_yesterday',
      'boss_crm_leads_v101_today_24h_only',
      'boss_crm_leads_v80_clean_zero_fb',
      'boss_crm_leads_v70_clean_live_only',
      'boss_crm_leads_v50_real_fb_2171',
      'boss_crm_leads_v4',
      'boss_crm_leads_v2',
      'boss_crm_leads_v1',
      'boss_crm_leads'
    ];
    leadStorageKeys.forEach(k => {
      const raw = storage.getItem(k);
      if (raw) {
        try {
          const list = JSON.parse(raw);
          if (Array.isArray(list)) {
            const cleaned = list.filter(l => !isQaTestLead(l));
            if (cleaned.length !== list.length) {
              result.leadsPurged += (list.length - cleaned.length);
              storage.setItem(k, JSON.stringify(cleaned));
            }
          }
        } catch (e) {}
      }
    });

    // 2. Purge Legacy Lead Overrides & Assigned Maps
    ['boss_crm_lead_overrides_v1', 'boss_crm_assigned_leads_map_v1'].forEach(k => {
      try { storage.removeItem(k); } catch (_) {}
    });

    // 3. Purge Bookings
    ['boss_crm_bookings_v2', 'boss_crm_bookings_v1'].forEach(k => {
      const raw = storage.getItem(k);
      if (raw) {
        try {
          const list = JSON.parse(raw);
          if (Array.isArray(list)) {
            const cleaned = list.filter(b => !isQaTestBooking(b));
            if (cleaned.length !== list.length) {
              result.bookingsPurged += (list.length - cleaned.length);
              storage.setItem(k, JSON.stringify(cleaned));
            }
          }
        } catch (e) {}
      }
    });

    // 4. Purge Tasks
    ['boss_crm_tasks_v30', 'boss_crm_tasks_v1', 'boss_crm_tasks'].forEach(k => {
      const taskRaw = storage.getItem(k);
      if (taskRaw) {
        try {
          const list = JSON.parse(taskRaw);
          if (Array.isArray(list)) {
            const cleaned = list.filter(t => !isQaTestTask(t));
            if (cleaned.length !== list.length) {
              result.tasksPurged += (list.length - cleaned.length);
              storage.setItem(k, JSON.stringify(cleaned));
            }
          }
        } catch (e) {}
      }
    });

    // 5. Purge Site Visits & Follow-up records
    ['growmore_site_visit_records_v1', 'growmore_followup_records_v1'].forEach(k => {
      const raw = storage.getItem(k);
      if (raw) {
        try {
          const map = JSON.parse(raw);
          let changed = false;
          Object.keys(map).forEach(key => {
            if (isQaTestRecordKey(key, map[key])) {
              delete map[key];
              changed = true;
              if (k.includes('site_visit')) result.visitsPurged++;
              else result.followupsPurged++;
            }
          });
          if (changed) {
            storage.setItem(k, JSON.stringify(map));
          }
        } catch (e) {}
      }
    });

    // 6. Purge Follow-ups list
    const fupRaw = storage.getItem('boss_crm_followups_v1');
    if (fupRaw) {
      try {
        const list = JSON.parse(fupRaw);
        if (Array.isArray(list)) {
          const cleaned = list.filter(f => !isQaTestLead(f));
          if (cleaned.length !== list.length) {
            result.followupsPurged += (list.length - cleaned.length);
            storage.setItem('boss_crm_followups_v1', JSON.stringify(cleaned));
          }
        }
      } catch (e) {}
    }

  } catch (err) {
    console.error('[QA Data Cleanup] Error running storage cleanup:', err);
  }

  return result;
}
