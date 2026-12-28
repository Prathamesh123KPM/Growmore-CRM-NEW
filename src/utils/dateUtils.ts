// Date utility helpers for Growmore CRM
import { getLeadArrivalBucketIST, getAsiaKolkataYMD, getAsiaKolkataYesterdayYMD, getAsiaKolkataDayBoundaries, formatUtcToAsiaKolkata } from './metaTimestampUtils';
export { getAsiaKolkataDayBoundaries };

export function parseDateSafe(dateVal?: string | number | null): Date | null {
  if (!dateVal) return null;
  if (typeof dateVal === 'number') {
    const d = new Date(dateVal);
    return isNaN(d.getTime()) ? null : d;
  }
  const str = String(dateVal).trim();
  if (!str) return null;
  const lower = str.toLowerCase();
  const now = new Date();

  if (lower === 'today' || lower.startsWith('today')) {
    const timeMatch = str.match(/(\d{1,2}):(\d{2})(?::(\d{2}))?\s*(am|pm)?/i);
    let hours = 23;
    let minutes = 59;
    if (timeMatch) {
      hours = Number(timeMatch[1]);
      minutes = Number(timeMatch[2]);
      const meridiem = timeMatch[4]?.toLowerCase();
      if (meridiem === 'pm' && hours < 12) hours += 12;
      if (meridiem === 'am' && hours === 12) hours = 0;
    }
    return new Date(now.getFullYear(), now.getMonth(), now.getDate(), hours, minutes, 0);
  }
  if (lower === 'tomorrow' || lower.startsWith('tomorrow')) {
    const d = new Date(now);
    d.setDate(d.getDate() + 1);
    const timeMatch = str.match(/(\d{1,2}):(\d{2})(?::(\d{2}))?\s*(am|pm)?/i);
    let hours = 12;
    let minutes = 0;
    if (timeMatch) {
      hours = Number(timeMatch[1]);
      minutes = Number(timeMatch[2]);
      const meridiem = timeMatch[4]?.toLowerCase();
      if (meridiem === 'pm' && hours < 12) hours += 12;
      if (meridiem === 'am' && hours === 12) hours = 0;
    }
    return new Date(d.getFullYear(), d.getMonth(), d.getDate(), hours, minutes, 0);
  }
  if (lower === 'yesterday' || lower.startsWith('yesterday')) {
    const d = new Date(now);
    d.setDate(d.getDate() - 1);
    const timeMatch = str.match(/(\d{1,2}):(\d{2})(?::(\d{2}))?\s*(am|pm)?/i);
    let hours = 12;
    let minutes = 0;
    if (timeMatch) {
      hours = Number(timeMatch[1]);
      minutes = Number(timeMatch[2]);
      const meridiem = timeMatch[4]?.toLowerCase();
      if (meridiem === 'pm' && hours < 12) hours += 12;
      if (meridiem === 'am' && hours === 12) hours = 0;
    }
    return new Date(d.getFullYear(), d.getMonth(), d.getDate(), hours, minutes, 0);
  }

  // Standard ISO-8601 strings (e.g. 2026-10-12T06:00:00.000Z or with timezone offset)
  if (str.includes('T')) {
    const parsedIso = new Date(str);
    if (!isNaN(parsedIso.getTime())) return parsedIso;
  }

  // Handle DD/MM/YYYY or DD-MM-YYYY with optional time
  const dmyMatch = str.match(/^(\d{1,2})[\/\-](\d{1,2})[\/\-](\d{4})(.*)$/);
  if (dmyMatch) {
    const [, day, month, year, timePart] = dmyMatch;
    let hours = 0;
    let minutes = 0;
    if (timePart && timePart.trim()) {
      const timeMatch = timePart.match(/(\d{1,2}):(\d{2})(?::(\d{2}))?\s*(am|pm)?/i);
      if (timeMatch) {
        hours = Number(timeMatch[1]);
        minutes = Number(timeMatch[2]);
        const meridiem = timeMatch[4]?.toLowerCase();
        if (meridiem === 'pm' && hours < 12) hours += 12;
        if (meridiem === 'am' && hours === 12) hours = 0;
      }
    }
    const d = new Date(Number(year), Number(month) - 1, Number(day), hours, minutes);
    if (!isNaN(d.getTime())) return d;
  }

  // Handle YYYY-MM-DD with optional time
  const ymdMatch = str.match(/^(\d{4})[\/\-](\d{1,2})[\/\-](\d{1,2})(.*)$/);
  if (ymdMatch) {
    const [, year, month, day, timePart] = ymdMatch;
    let hours = 0;
    let minutes = 0;
    if (timePart && timePart.trim()) {
      const timeMatch = timePart.match(/(\d{1,2}):(\d{2})(?::(\d{2}))?\s*(am|pm)?/i);
      if (timeMatch) {
        hours = Number(timeMatch[1]);
        minutes = Number(timeMatch[2]);
        const meridiem = timeMatch[4]?.toLowerCase();
        if (meridiem === 'pm' && hours < 12) hours += 12;
        if (meridiem === 'am' && hours === 12) hours = 0;
      }
    }
    const d = new Date(Number(year), Number(month) - 1, Number(day), hours, minutes);
    if (!isNaN(d.getTime())) return d;
  }

  // Remove ordinal suffixes e.g. "9th Sept" -> "9 Sept" and connector " at " (e.g. "21 Dec 2026 at 11:00 AM")
  const cleaned = str.replace(/(\d+)(st|nd|rd|th)/gi, '$1').replace(/\s+at\s+/gi, ' ');
  const parsed = new Date(cleaned);
  if (!isNaN(parsed.getTime())) {
    return parsed;
  }

  // Handle day-only input like "18" or "18th"
  const dayOnlyMatch = str.match(/^(\d{1,2})(st|nd|rd|th)?$/i);
  if (dayOnlyMatch) {
    const dayNum = Number(dayOnlyMatch[1]);
    if (dayNum >= 1 && dayNum <= 31) {
      let targetMonth = now.getMonth();
      let targetYear = now.getFullYear();
      if (dayNum < now.getDate()) {
        targetMonth += 1;
        if (targetMonth > 11) {
          targetMonth = 0;
          targetYear += 1;
        }
      }
      return new Date(targetYear, targetMonth, dayNum, 12, 0, 0);
    }
  }

  return null;
}

/**
 * Checks if a date value is today or in the future (not in the past).
 */
export function isDateTodayOrFuture(dateVal?: string | number | null): boolean {
  if (!dateVal) return false;
  const lower = String(dateVal).trim().toLowerCase();
  if (lower === 'today' || lower === 'tomorrow') return true;
  if (lower === 'yesterday') return false;

  const parsed = parseDateSafe(dateVal);
  if (!parsed) return false;

  const now = new Date();
  const todayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 0, 0, 0, 0);
  return parsed.getTime() >= todayStart.getTime();
}

/**
 * Checks if a date value is in the future (strictly after today).
 */
export function isDateInFuture(dateVal?: string | number | null): boolean {
  if (!dateVal) return false;
  const lower = String(dateVal).trim().toLowerCase();
  if (lower === 'tomorrow') return true;
  if (lower === 'today' || lower === 'yesterday') return false;

  const parsed = parseDateSafe(dateVal);
  if (!parsed) return false;

  const now = new Date();
  const todayEnd = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 23, 59, 59, 999);
  return parsed.getTime() > todayEnd.getTime();
}

/**
 * Returns number of days from today (positive for future, 0 for today, negative for past).
 */
export function getDaysDifferenceFromToday(dateVal?: string | number | null): number | null {
  const parsed = parseDateSafe(dateVal);
  if (!parsed) return null;

  const now = new Date();
  const todayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const targetStart = new Date(parsed.getFullYear(), parsed.getMonth(), parsed.getDate());

  const diffMs = targetStart.getTime() - todayStart.getTime();
  return Math.round(diffMs / (1000 * 60 * 60 * 24));
}

/**
 * Formats a Date object into human-friendly heading and badge tags.
 */
export function formatDateHeading(date?: Date | null): { heading: string; badge: string; ymd: string; dayNum: number } {
  const safeDate = (date && date instanceof Date && !isNaN(date.getTime())) ? date : new Date();
  const now = new Date();
  const todayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const targetStart = new Date(safeDate.getFullYear(), safeDate.getMonth(), safeDate.getDate());
  const diffDays = Math.round((targetStart.getTime() - todayStart.getTime()) / (1000 * 60 * 60 * 24));

  const ymd = `${safeDate.getFullYear()}-${String(safeDate.getMonth() + 1).padStart(2, '0')}-${String(safeDate.getDate()).padStart(2, '0')}`;
  const dayName = safeDate.toLocaleDateString('en-US', { weekday: 'short' });
  const monthName = safeDate.toLocaleDateString('en-US', { month: 'short' });
  const dayNum = safeDate.getDate();

  const getOrdinal = (n: number) => {
    const s = ['th', 'st', 'nd', 'rd'];
    const v = n % 100;
    return n + (s[(v - 20) % 10] || s[v] || s[0]);
  };

  let badge = `In ${diffDays} days`;
  if (diffDays === 0) badge = 'Today';
  else if (diffDays === 1) badge = 'Tomorrow';
  else if (diffDays === 2) badge = 'In 2 days';
  else if (diffDays < 0) badge = `${Math.abs(diffDays)} days ago`;

  const heading = `${dayName}, ${getOrdinal(dayNum)} ${monthName} ${safeDate.getFullYear()}`;

  return { heading, badge, ymd, dayNum };
}

/**
 * Checks if a scheduled date has exceeded (i.e. is overdue / in the past relative to today in Asia/Kolkata).
 */
export function isDateExceeded(dateVal?: string | number | null, nowDate: any = new Date()): boolean {
  if (!dateVal) return false;
  const safeNow = (nowDate instanceof Date && !isNaN(nowDate.getTime())) ? nowDate : new Date();
  const lower = String(dateVal).trim().toLowerCase();
  if (lower === 'tomorrow') return false;
  if (lower === 'yesterday') return true;

  const parsed = parseDateSafe(dateVal);
  if (!parsed) return false;

  const boundaries = getAsiaKolkataDayBoundaries(safeNow);

  // If before today's start of day in Asia/Kolkata, strictly in the past / exceeded
  if (parsed.getTime() < boundaries.startUtcMs) {
    return true;
  }

  // If today and has specific time that has already passed in IST
  const str = String(dateVal);
  if (str.includes(':') && parsed.getTime() < safeNow.getTime()) {
    return true;
  }

  return false;
}

/**
 * Checks whether a date or timestamp is in the future in Asia/Kolkata (IST).
 */
export function isFutureDateIST(dateVal?: string | number | null, nowDate: any = new Date()): boolean {
  if (!dateVal) return false;
  const safeNow = (nowDate instanceof Date && !isNaN(nowDate.getTime())) ? nowDate : new Date();
  const str = String(dateVal).trim().toLowerCase();
  if (str === 'tomorrow' || str.startsWith('in ') || str.includes('tomorrow')) return true;
  if (str === 'yesterday' || str === 'today' || str.startsWith('today')) return false;

  const boundaries = getAsiaKolkataDayBoundaries(safeNow);
  const parsed = parseDateSafe(dateVal);
  if (!parsed) return false;

  // If it has explicit time and is strictly in the future
  if (str.includes(':')) {
    return parsed.getTime() > safeNow.getTime();
  }

  // If it's a date-only string, it is future if after end of today in IST
  return parsed.getTime() > boundaries.endUtcMs;
}

/**
 * Checks whether a scheduled follow-up is due before now in Asia/Kolkata (IST).
 * Supports ISO timestamps, YYYY-MM-DD, DD/MM/YYYY, 'Today', 'Yesterday', relative strings,
 * and handles separate or combined time strings (e.g. 14:00, 11:30 AM).
 */
export function isDueBeforeNowIST(
  dateVal?: string | number | null,
  timeVal?: string | null,
  rawIsoVal?: string | null,
  nowDate: Date = new Date()
): boolean {
  const nowMs = nowDate.getTime();

  // 1. Raw ISO timestamp or numeric timestamp (UTC/instant based)
  if (rawIsoVal && typeof rawIsoVal === 'string' && rawIsoVal.includes('T')) {
    const parsedIso = new Date(rawIsoVal);
    if (!isNaN(parsedIso.getTime())) {
      return parsedIso.getTime() < nowMs;
    }
  }

  if (typeof dateVal === 'number') {
    return dateVal < nowMs;
  }

  if (!dateVal) return false;
  const str = String(dateVal).trim();
  if (!str) return false;

  // 2. Direct ISO timestamp in dateVal
  if (str.includes('T')) {
    const parsedIso = new Date(str);
    if (!isNaN(parsedIso.getTime())) {
      return parsedIso.getTime() < nowMs;
    }
  }

  const lower = str.toLowerCase();
  if (lower === 'tomorrow' || lower.startsWith('tomorrow')) return false;
  if (lower === 'yesterday' || lower.startsWith('yesterday')) return true;

  const now = nowDate;
  const currentIstYmd = getAsiaKolkataYMD(now); // "YYYY-MM-DD" in Asia/Kolkata

  // Extract explicit time component if available
  let timeStr = timeVal ? String(timeVal).trim() : '';
  const embeddedTimeMatch = str.match(/(\d{1,2}):(\d{2})(?::(\d{2}))?\s*(am|pm)?/i);
  if (embeddedTimeMatch && !timeStr) {
    timeStr = embeddedTimeMatch[0];
  }

  let hours = 0;
  let minutes = 0;
  let hasTime = false;

  if (timeStr) {
    const timeMatch = timeStr.match(/(\d{1,2}):(\d{2})(?::(\d{2}))?\s*(am|pm)?/i);
    if (timeMatch) {
      hours = Number(timeMatch[1]);
      minutes = Number(timeMatch[2]);
      const meridiem = timeMatch[4]?.toLowerCase();
      if (meridiem === 'pm' && hours < 12) hours += 12;
      if (meridiem === 'am' && hours === 12) hours = 0;
      hasTime = true;
    }
  }

  // 3. Keyword "today"
  if (lower === 'today' || lower.startsWith('today')) {
    if (!hasTime) {
      // Due today with no time specified is not overdue until day ends
      return false;
    }
    const [y, m, d] = currentIstYmd.split('-').map(Number);
    const targetUtcMs = Date.UTC(y, m - 1, d, hours - 5, minutes - 30, 0);
    return targetUtcMs < now.getTime();
  }

  // 4. YYYY-MM-DD
  const ymdMatch = str.match(/^(\d{4})[\/\-](\d{1,2})[\/\-](\d{1,2})/);
  if (ymdMatch) {
    const itemYmd = `${ymdMatch[1]}-${String(Number(ymdMatch[2])).padStart(2, '0')}-${String(Number(ymdMatch[3])).padStart(2, '0')}`;
    if (itemYmd < currentIstYmd) return true;
    if (itemYmd > currentIstYmd) return false;
    if (!hasTime) return false;
    const [y, m, d] = itemYmd.split('-').map(Number);
    const targetUtcMs = Date.UTC(y, m - 1, d, hours - 5, minutes - 30, 0);
    return targetUtcMs < now.getTime();
  }

  // 5. DD/MM/YYYY
  const dmyMatch = str.match(/^(\d{1,2})[\/\-](\d{1,2})[\/\-](\d{4})/);
  if (dmyMatch) {
    const itemYmd = `${dmyMatch[3]}-${String(Number(dmyMatch[2])).padStart(2, '0')}-${String(Number(dmyMatch[1])).padStart(2, '0')}`;
    if (itemYmd < currentIstYmd) return true;
    if (itemYmd > currentIstYmd) return false;
    if (!hasTime) return false;
    const [y, m, d] = itemYmd.split('-').map(Number);
    const targetUtcMs = Date.UTC(y, m - 1, d, hours - 5, minutes - 30, 0);
    return targetUtcMs < now.getTime();
  }

  // 6. Fallback parseDateSafe
  const parsed = parseDateSafe(str);
  if (parsed) {
    const parsedYmd = getAsiaKolkataYMD(parsed);
    if (parsedYmd < currentIstYmd) return true;
    if (parsedYmd > currentIstYmd) return false;
    if (hasTime || str.includes(':')) {
      return parsed.getTime() < now.getTime();
    }
  }

  return false;
}

/**
 * Checks if a date matches the target calendar date in Asia/Kolkata (IST).
 */
export function isScheduledForTargetDate(dateVal?: string | number | null, targetDate: Date = new Date()): boolean {
  if (!dateVal) return false;

  const targetBoundaries = getAsiaKolkataDayBoundaries(targetDate);
  const nowBoundaries = getAsiaKolkataDayBoundaries(new Date());
  const isTodayTarget = targetBoundaries.ymd === nowBoundaries.ymd;

  const str = String(dateVal).trim();
  if (!str) return false;
  const lower = str.toLowerCase();

  // Keyword "today"
  if (isTodayTarget && (lower === 'today' || lower.startsWith('today') || lower.includes('today'))) {
    return true;
  }

  // Keyword "tomorrow"
  if (lower === 'tomorrow' || lower.startsWith('tomorrow')) {
    const tomorrowBoundaries = getAsiaKolkataDayBoundaries(new Date(nowBoundaries.startUtcMs + 86400000 + 3600000));
    return targetBoundaries.ymd === tomorrowBoundaries.ymd;
  }

  // Exact YMD string match
  const ymdMatch = str.match(/^(\d{4})[\/\-](\d{1,2})[\/\-](\d{1,2})/);
  if (ymdMatch) {
    const itemYmd = `${ymdMatch[1]}-${String(Number(ymdMatch[2])).padStart(2, '0')}-${String(Number(ymdMatch[3])).padStart(2, '0')}`;
    return itemYmd === targetBoundaries.ymd;
  }

  const parsed = parseDateSafe(dateVal);
  if (parsed) {
    const parsedMs = parsed.getTime();
    return parsedMs >= targetBoundaries.startUtcMs && parsedMs <= targetBoundaries.endUtcMs;
  }

  return false;
}

export function isScheduledForToday(dateVal?: string | number | null): boolean {
  return isScheduledForTargetDate(dateVal, new Date());
}

/**
 * Accurately parses arrival timestamp of a Lead (checking fetchedAt, createdDate, createdAt, timestamp, receivedOn, etc.)
 */
export function parseLeadArrivalDate(lead: any): Date | null {
  if (!lead) return null;

  // 1. Meta Graph API raw created_time is AUTHORITATIVE (UTC converted to local)
  if (lead.created_time) {
    const direct = parseDateSafe(lead.created_time);
    if (direct) return direct;
  }

  // 2. Try createdAt / created_at / receivedTime / timestamp / rawDate / receivedOn / entryDate / date / unassignedAtMs
  const detailedCandidates = [lead.createdAt, lead.created_at, lead.receivedTime, lead.timestamp, lead.rawDate, lead.receivedOn, lead.entryDate, lead.date, lead.unassignedAtMs];
  for (const c of detailedCandidates) {
    if (!c) continue;
    const direct = parseDateSafe(c);
    if (direct) return direct;
  }

  // 3. Try createdDate (e.g. "2026-09-26") - NEVER default to 12:00 PM!
  if (typeof lead.createdDate === 'string' && lead.createdDate.trim()) {
    const s = lead.createdDate.trim();
    if (/^\d{4}-\d{2}-\d{2}$/.test(s)) {
      const [y, m, d] = s.split('-').map(Number);
      return new Date(y, m - 1, d, 0, 0, 0); // Start-of-day, NEVER 12:00 PM
    }
    const direct = parseDateSafe(s);
    if (direct) return direct;
  }

  // 4. Try earliest changeLog timestamp (oldest log representing creation/ingestion)
  if (lead.changeLogs && lead.changeLogs.length > 0) {
    const oldestLog = lead.changeLogs[lead.changeLogs.length - 1];
    if (oldestLog?.timestamp) {
      const direct = parseDateSafe(oldestLog.timestamp);
      if (direct) return direct;
    }
  }

  // 5. Try bookedAt
  if (lead.bookedAt) {
    const direct = parseDateSafe(lead.bookedAt);
    if (direct) return direct;
  }

  // 6. Last resort fallback: fetchedAt / synced_at (strictly fallback when no creation time recorded)
  if (typeof lead.fetchedAt === 'string') {
    const trimmed = lead.fetchedAt.trim();
    if (trimmed) {
      const direct = parseDateSafe(trimmed);
      if (direct) return direct;
    }
  }

  return null;
}

/**
 * Checks whether a lead arrived from yesterday onwards (all of yesterday, today, and future/upcoming)
 * OR is an upcoming lead (scheduled follow-up, upcoming site visit in future).
 * Filters out leads that arrived before yesterday ("leads from too long ago").
 */
export function isLeadYesterdayOnwards(lead: any, now: any = new Date()): boolean {
  if (!lead) return false;

  const safeNow = (now instanceof Date && !isNaN(now.getTime())) ? now : new Date();
  const yestBoundaries = getAsiaKolkataDayBoundaries(new Date(safeNow.getTime() - 86400000));
  const todayBoundaries = getAsiaKolkataDayBoundaries(safeNow);
  const yestStartMs = yestBoundaries.startUtcMs;
  const yestYMD = yestBoundaries.ymd;
  const todayYMD = todayBoundaries.ymd;

  // 1. Upcoming activities / leads: future follow-up, future site visit, future booking
  if (lead.nextFollowUpDate && isDateTodayOrFuture(lead.nextFollowUpDate)) {
    return true;
  }
  if (lead.scheduledDate && isDateTodayOrFuture(lead.scheduledDate)) {
    return true;
  }
  if (lead.visitDate && isDateTodayOrFuture(lead.visitDate)) {
    return true;
  }
  if (lead.followUpDate && isDateTodayOrFuture(lead.followUpDate)) {
    return true;
  }

  // Check visit history for upcoming visits
  if (Array.isArray(lead.visitHistory) && lead.visitHistory.some((v: any) => v && (v.status === 'Scheduled' || isDateTodayOrFuture(v.date)))) {
    return true;
  }

  // Check followUpHistory for upcoming follow-ups
  if (Array.isArray(lead.followUpHistory) && lead.followUpHistory.some((f: any) => f && (f.status === 'Scheduled' || isDateTodayOrFuture(f.date)))) {
    return true;
  }

  // 2. String keyword checks
  const checkStr = (val?: any): boolean | null => {
    if (!val || typeof val !== 'string') return null;
    const s = val.trim();
    if (!s) return null;
    const lower = s.toLowerCase();
    if (lower.includes('today') || lower.includes('yesterday') || lower.includes('tomorrow')) {
      return true;
    }
    const m = s.match(/^(\d{4}-\d{2}-\d{2})/);
    if (m) {
      return m[1] >= yestYMD;
    }
    return null;
  };

  for (const field of [lead.createdDate, lead.createdAt, lead.fetchedAt, lead.receivedOn, lead.createdTime]) {
    const res = checkStr(field);
    if (res !== null) return res;
  }

  // 3. Parsed arrival timestamp
  const leadDate = parseLeadArrivalDate(lead);
  if (leadDate) {
    return leadDate.getTime() >= yestStartMs;
  }

  return false;
}

/**
 * Checks whether a lead arrived today or yesterday (all of yesterday + today) or upcoming.
 */
export function isLeadTodayOrYesterday(lead: any, now: any = new Date()): boolean {
  if (!lead) return false;
  const safeNow = (now instanceof Date && !isNaN(now.getTime())) ? now : new Date();
  const bucket = getLeadArrivalBucketIST(lead, safeNow);
  return bucket === 'Today' || bucket === 'Yesterday';
}

/**
 * Checks whether a lead arrived today (strictly today in Asia/Kolkata).
 */
export function isLeadToday(lead: any, now: any = new Date()): boolean {
  if (!lead) return false;
  const safeNow = (now instanceof Date && !isNaN(now.getTime())) ? now : new Date();
  return getLeadArrivalBucketIST(lead, safeNow) === 'Today';
}

/**
 * Checks whether a lead arrived yesterday (strictly yesterday in Asia/Kolkata).
 */
export function isLeadYesterday(lead: any, now: any = new Date()): boolean {
  if (!lead) return false;
  const safeNow = (now instanceof Date && !isNaN(now.getTime())) ? now : new Date();
  return getLeadArrivalBucketIST(lead, safeNow) === 'Yesterday';
}

/**
 * Checks whether a lead arrived today or in the last 24 hours.
 */
export function isLeadTodayOrLast24Hours(lead: any, now: any = new Date()): boolean {
  return isLeadReceivedLast24Hours(lead, now);
}

/**
 * Checks whether an enquiry was received within the last 24 hours from current time.
 */
export function isLeadReceivedLast24Hours(lead: any, now: any = new Date()): boolean {
  if (!lead) return false;
  const safeNow = (now instanceof Date && !isNaN(now.getTime())) ? now : new Date();

  // 1. If explicit keyword 'today'
  const strCheck = (val?: any): boolean | null => {
    if (!val || typeof val !== 'string') return null;
    const s = val.toLowerCase().trim();
    if (
      s === 'today' ||
      s.startsWith('today') ||
      s.includes('just now') ||
      s.includes('m ago') ||
      s.includes('min ago') ||
      s.includes('mins ago') ||
      s.includes('hour ago') ||
      s.includes('hours ago') ||
      s.includes('h ago')
    ) {
      return true;
    }
    return null;
  };

  for (const f of [lead.createdDate, lead.fetchedAt, lead.createdAt, lead.receivedOn]) {
    if (strCheck(f) === true) return true;
  }

  // 2. Exact timestamp difference (within 24 hours)
  const parsed = parseLeadArrivalDate(lead);
  if (parsed) {
    const diffMs = now.getTime() - parsed.getTime();
    const diffHours = diffMs / (1000 * 60 * 60);
    // Allow up to 1h in the future for slight timezone/clock discrepancies, and up to 24h in the past
    if (diffHours >= -1 && diffHours <= 24) {
      return true;
    }
  }

  // 3. Fallback: Calendar day check if today
  if (isLeadToday(lead, now)) {
    return true;
  }

  return false;
}

/**
 * Checks whether a lead has been worked on, contacted, completed, or progressed.
 * If true, the lead is no longer a fresh unworked lead.
 */
export function isLeadWorkedOnOrContacted(lead: any): boolean {
  if (!lead) return false;

  // 1. Status check: Any status other than pristine 'New' / 'New Lead' / empty / 'Untouched' means worked on
  const st = String(lead.status || '').trim().toLowerCase();
  const unworkedStatuses = ['new', 'new lead', 'untouched', 'enquiry', ''];
  if (!unworkedStatuses.includes(st)) {
    return true;
  }

  // 2. Follow-up history or scheduled next follow-up
  if (Array.isArray(lead.followUpHistory) && lead.followUpHistory.length > 0) {
    return true;
  }
  if (lead.nextFollowUpDate || lead.lastFollowUp || lead.followUpDate) {
    return true;
  }

  // 3. Site visit scheduled or completed
  if (Array.isArray(lead.visitHistory) && lead.visitHistory.length > 0) {
    return true;
  }
  if (lead.siteVisitDone || lead.siteVisitCompletedAt || lead.siteVisitScheduledAt || lead.visitDate || lead.scheduledDate) {
    return true;
  }

  // 4. Calls attempted / logged / ringing tracked
  if (
    (lead.callCount && lead.callCount > 0) ||
    (lead.totalCalls && lead.totalCalls > 0) ||
    (lead.callLogCount && lead.callLogCount > 0) ||
    Boolean(lead.lastRingingDate)
  ) {
    return true;
  }

  // 5. Contacted via WhatsApp
  if (lead.whatsappConnected === true || Boolean(lead.whatsappContactedDate)) {
    return true;
  }

  // 6. Booking completed or approved
  if (lead.bookingApprovalStatus === 'Approved' || lead.bookingStatus === 'Conducted' || Boolean(lead.bookedAt)) {
    return true;
  }

  // 7. Audit change logs indicate outreach or contact
  if (Array.isArray(lead.changeLogs) && lead.changeLogs.some((c: any) => {
    const act = String(c.action || '').toLowerCase();
    const det = String(c.details || '').toLowerCase();
    return (
      act.includes('call') ||
      act.includes('contact') ||
      act.includes('whatsapp') ||
      act.includes('follow-up') ||
      act.includes('followup') ||
      act.includes('visit') ||
      act.includes('status changed') ||
      act.includes('stage changed') ||
      det.includes('called') ||
      det.includes('contacted') ||
      det.includes('whatsapp')
    );
  })) {
    return true;
  }

  return false;
}

/**
 * Checks whether a lead is a pristine New Lead:
 * 1. Received within the last 24 hours.
 * 2. Unworked, uncontacted, and not completed.
 */
export function isLeadNewEnquiry24h(lead: any, now: Date = new Date()): boolean {
  if (!lead) return false;
  return isLeadReceivedLast24Hours(lead, now) && !isLeadWorkedOnOrContacted(lead);
}

/**
 * Checks whether a lead arrived on a previous date (strictly prior to today: yesterday or earlier).
 */
export function isLeadPrevious(lead: any, now: Date = new Date()): boolean {
  if (!lead) return false;
  return getLeadArrivalBucketIST(lead, now) === 'Previous';
}

/**
 * Checks whether a lead's enquiry date falls within a selected date range.
 */
export function isLeadInDateRange(lead: any, startDateStr?: string, endDateStr?: string): boolean {
  if (!lead) return false;
  if (!startDateStr && !endDateStr) return true;

  const parsed = parseLeadArrivalDate(lead);
  let leadYMD = '';
  if (parsed) {
    leadYMD = `${parsed.getFullYear()}-${String(parsed.getMonth() + 1).padStart(2, '0')}-${String(parsed.getDate()).padStart(2, '0')}`;
  } else {
    const s = String(lead.createdDate || lead.createdAt || lead.fetchedAt || '').trim();
    const m = s.match(/^(\d{4}-\d{2}-\d{2})/);
    if (m) leadYMD = m[1];
  }
  if (!leadYMD) return false;

  const start = startDateStr?.trim();
  const end = endDateStr?.trim();

  if (start && end) {
    const minD = start <= end ? start : end;
    const maxD = start <= end ? end : start;
    return leadYMD >= minD && leadYMD <= maxD;
  }
  if (start) {
    return leadYMD >= start;
  }
  if (end) {
    return leadYMD <= end;
  }
  return true;
}

/**
 * Resolves a lead's authoritative arrival date string formatted as YYYY-MM-DD in Asia/Kolkata (IST).
 * Clamps future dates to today's Asia/Kolkata date.
 */
export function getLeadArrivalDateYMDIST(lead: any, now: Date = new Date()): string | null {
  if (!lead) return null;
  const todayYMD = getAsiaKolkataYMD(now);

  let leadYMD = '';

  // 1. Meta Graph API raw created_time is authoritative UTC timestamp
  if (lead.created_time) {
    try {
      leadYMD = formatUtcToAsiaKolkata(lead.created_time).istDateStr;
    } catch (_) {}
  }

  // 2. Direct YYYY-MM-DD check on createdDate
  if (!leadYMD && typeof lead.createdDate === 'string') {
    const trimmed = lead.createdDate.trim();
    if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) {
      leadYMD = trimmed;
    } else if (/^\d{4}-\d{2}-\d{2}/.test(trimmed)) {
      leadYMD = trimmed.substring(0, 10);
    }
  }

  // 3. createdAt timestamp
  if (!leadYMD && lead.createdAt) {
    try {
      leadYMD = formatUtcToAsiaKolkata(lead.createdAt).istDateStr;
    } catch (_) {}
  }

  // 4. Other arrival fields or parseLeadArrivalDate
  if (!leadYMD) {
    const parsed = parseLeadArrivalDate(lead);
    if (parsed) {
      leadYMD = getAsiaKolkataYMD(parsed);
    }
  }

  if (!leadYMD) return null;

  // Clamp future dates to today's IST date
  if (leadYMD > todayYMD) {
    leadYMD = todayYMD;
  }

  return leadYMD;
}

/**
 * Checks whether a lead matches a report date filter option (Today, Yesterday, Last 7 days, etc.)
 * strictly based on Asia/Kolkata arrival date.
 */
export function isLeadMatchingReportDateFilter(
  lead: any,
  option: string = 'Today',
  customStart?: string,
  customEnd?: string
): boolean {
  if (!lead) return false;
  if (!option) return true;

  const now = new Date();
  const todayYMD = getAsiaKolkataYMD(now);

  if (option === 'Today') {
    return isLeadToday(lead, now);
  }

  if (option === 'Yesterday') {
    return isLeadYesterday(lead, now);
  }

  const leadYMD = getLeadArrivalDateYMDIST(lead, now);
  if (!leadYMD) return false;

  switch (option) {
    case 'Last 7 days': {
      const past = new Date(now.getTime() - 6 * 86400000);
      const pastYMD = getAsiaKolkataYMD(past);
      return leadYMD >= pastYMD && leadYMD <= todayYMD;
    }
    case 'Last 30 days': {
      const past = new Date(now.getTime() - 29 * 86400000);
      const pastYMD = getAsiaKolkataYMD(past);
      return leadYMD >= pastYMD && leadYMD <= todayYMD;
    }
    case 'This month': {
      const [curY, curM] = todayYMD.split('-');
      return leadYMD.startsWith(`${curY}-${curM}`);
    }
    case 'Last month': {
      const curY = parseInt(todayYMD.split('-')[0], 10);
      const curM = parseInt(todayYMD.split('-')[1], 10);
      const lastY = curM === 1 ? curY - 1 : curY;
      const lastM = curM === 1 ? 12 : curM - 1;
      const prefix = `${lastY}-${String(lastM).padStart(2, '0')}`;
      return leadYMD.startsWith(prefix);
    }
    case 'Quaterly': {
      const curY = parseInt(todayYMD.split('-')[0], 10);
      const curM = parseInt(todayYMD.split('-')[1], 10);
      const qStartMonth = Math.floor((curM - 1) / 3) * 3 + 1;
      const qEndMonth = qStartMonth + 2;
      const leadY = parseInt(leadYMD.split('-')[0], 10);
      const leadM = parseInt(leadYMD.split('-')[1], 10);
      return leadY === curY && leadM >= qStartMonth && leadM <= qEndMonth;
    }
    case 'Six months': {
      const past = new Date(now.getTime() - 180 * 86400000);
      const pastYMD = getAsiaKolkataYMD(past);
      return leadYMD >= pastYMD && leadYMD <= todayYMD;
    }
    case 'Yearly': {
      const curY = todayYMD.split('-')[0];
      return leadYMD.startsWith(`${curY}-`);
    }
    case 'Custom date range': {
      const start = customStart?.trim();
      const end = customEnd?.trim();
      if (start && end) {
        const minD = start <= end ? start : end;
        const maxD = start <= end ? end : start;
        return leadYMD >= minD && leadYMD <= maxD;
      }
      if (start) return leadYMD >= start;
      if (end) return leadYMD <= end;
      return true;
    }
    default:
      return true;
  }
}

/**
 * Checks whether a lead arrived today onwards (today or newer).
 */
export function isLeadTodayOnwards(lead: any, now: Date = new Date()): boolean {
  if (!lead) return false;
  const todayY = now.getFullYear();
  const todayM = now.getMonth();
  const todayD = now.getDate();
  const todayYMD = `${todayY}-${String(todayM + 1).padStart(2, '0')}-${String(todayD).padStart(2, '0')}`;

  const checkStr = (val?: any) => {
    if (!val || typeof val !== 'string') return false;
    const s = val.trim();
    if (s.startsWith(todayYMD)) return true;
    const m = s.match(/^(\d{4}-\d{2}-\d{2})/);
    if (m && m[1] >= todayYMD) return true;
    if (s.toLowerCase().includes('today')) return true;
    return false;
  };

  if (checkStr(lead.createdDate) || checkStr(lead.createdAt) || checkStr(lead.fetchedAt) || checkStr(lead.receivedOn) || checkStr(lead.createdTime)) {
    return true;
  }

  const leadDate = parseLeadArrivalDate(lead);
  if (leadDate) {
    const leadYMD = `${leadDate.getFullYear()}-${String(leadDate.getMonth() + 1).padStart(2, '0')}-${String(leadDate.getDate()).padStart(2, '0')}`;
    return leadYMD >= todayYMD;
  }

  return false;
}

// Re-export formatting helpers for convenient shared access
export {
  formatINR,
  formatINRCompact,
  formatDate,
  formatDateOnly,
  formatTimeOnly,
  formatNumber,
  formatLeadId,
  formatBookingId,
  getLeadAdminTooltip,
  getBookingAdminTooltip,
} from './formatUtils';
export type { FormatINROptions, FormatDateOptions } from './formatUtils';
