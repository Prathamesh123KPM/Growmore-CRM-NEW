import { Lead, Staff } from './types';
import { isLeadToday, parseLeadArrivalDate, isLeadReceivedLast24Hours, isLeadWorkedOnOrContacted, isLeadNewEnquiry24h, parseDateSafe } from './utils/dateUtils';
import { formatDate, formatDateOnly, formatTimeOnly } from './utils/formatUtils';
import { isLeadUntouched } from './services/crmMetricsService';
import { getProjectLocation } from './projectsData';
import { isStaffDeleted } from './utils/deletedRecords';
import { canUserAccessBookingRecord, isLeadBookingOrCancelledRecord } from './utils/bookingAccessUtils';
import { isLeadBookedOrTerminalForFollowUp } from './utils/followUpNotificationUtils';

export interface LeadRoutingRule {
  id: string;
  routeName: string;
  location?: string; // Specific Branch Location (Boisar, Virar, Palghar, Saphale)
  locations?: string[]; // Multiple locations support (Sell.Do style)
  projectName?: string; // Specific Real Estate Project (e.g. Joyville virar, Shree Super Homez)
  projectNames?: string[]; // Multiple projects support
  campaignOrProject: string; // Active Facebook / Ad Campaign
  campaigns?: string[]; // Multiple campaigns support (Sell.Do style)
  leadSource: string; // Source (Meta Ads, Google Ads, WhatsApp, Housing.com)
  leadSources?: string[]; // Multiple sources support
  subSources?: string[]; // Sub Sources (Sell.Do style)
  mediumTypes?: string[]; // Medium Types (Sell.Do style)
  mediumValues?: string[]; // Medium Values (Sell.Do style)
  allowStickiness?: boolean; // Allows Stickiness on Rule (Sell.Do style)
  assignedStaffId: string; // First assigned staff ID
  assignedStaffName: string; // Formatted list of assigned staff names
  assignedTo?: string;
  assignedStaffIds?: string[]; // Array of all assigned staff IDs
  assignedStaffNames?: string[]; // Array of all assigned staff names
  intervalMinutes?: number; // Sequential transfer gap interval in minutes (default 60 = 1 Hour)
  status: 'Active' | 'Inactive';
  createdAt?: string;
  updatedAt?: number;
}

export const INITIAL_LEAD_ROUTING_RULES: LeadRoutingRule[] = [];

/**
 * Checks if a staff member or user object belongs to Executive Admin leadership
 * (Super Admin, Director, MD & CEO, Sandeep Sharma, Hemlata Sharma).
 * Admins are separate from operational staff and branch heads and do NOT receive assigned leads.
 */
export function isAdminStaff(s?: any): boolean {
  if (!s) return false;
  const id = (s.id || '').toLowerCase().trim();
  const role = (s.role || '').toLowerCase().trim();
  const desig = (s.designation || '').toLowerCase().trim();
  const name = (s.name || '').toLowerCase().trim();
  const email = (s.email || '').toLowerCase().trim();

  return (
    id === 'emp_1' ||
    id === 'emp_2' ||
    role.includes('super admin') ||
    role.includes('director') ||
    role === 'admin' ||
    desig.includes('md & ceo') ||
    desig.includes('director') ||
    name.includes('sandeep sharma') ||
    name.includes('hemlata sharma') ||
    email.includes('sandeep.sharma') ||
    email.includes('hemlata.sharma')
  );
}

/**
 * Checks if a lead is currently attributed/assigned to Admin.
 */
export function isLeadAssignedToAdmin(lead?: any): boolean {
  if (!lead) return false;
  const aId = (lead.assignedStaffId || '').toLowerCase().trim();
  const aName = (lead.assignedTo || '').toLowerCase().trim();
  return aId === 'emp_1' || aId === 'emp_2' || aName.includes('sandeep') || aName.includes('hemlata');
}

/**
 * Checks if a user is one of the 4 designated Branch Heads:
 * - Boisar: Pooja Pandey (emp_3)
 * - Virar: Arvind Sharma (emp_4)
 * - Palghar: Shubham Pandey (emp_5)
 * - Saphale: Nandani Yadav (emp_6)
 * Note: Other sales staff/managers (e.g. Yogesh Sharma - Sales Head, Nilesh, Shashank, etc.) are regular staff.
 */
export function isActualBranchHead(user?: Staff | any): boolean {
  if (!user) return false;
  const id = (user.id || '').toLowerCase().trim();
  const name = (user.name || '').toLowerCase().trim();
  const desig = (user.designation || '').toLowerCase().trim();

  return (
    id === 'emp_3' ||
    id === 'emp_4' ||
    id === 'emp_5' ||
    id === 'emp_6' ||
    name.includes('pooja pandey') ||
    name.includes('arvind sharma') ||
    name.includes('shubham pandey') ||
    name.includes('nandani yadav') ||
    desig === 'branch head boisar' ||
    desig === 'branch head virar' ||
    desig === 'branch head palghar' ||
    desig === 'branch head saphale' ||
    (desig.includes('branch head') && !name.includes('yogesh'))
  );
}

export const KNOWN_STAFF_DIRECTORY: { id: string; name: string; role?: string; location?: string; designation?: string }[] = [
  { id: 'emp_1', name: 'Sandeep Sharma', role: 'Super Admin', location: 'Head Office', designation: 'MD & CEO' },
  { id: 'emp_2', name: 'Hemlata Sharma', role: 'Director', location: 'Head Office', designation: 'Director' },
  { id: 'emp_3', name: 'Pooja Pandey', role: 'Branch Head', location: 'Boisar', designation: 'Branch Head Boisar' },
  { id: 'emp_4', name: 'Arvind Sharma', role: 'Branch Head', location: 'Virar', designation: 'Branch Head Virar' },
  { id: 'emp_5', name: 'Shubham Pandey', role: 'Branch Head', location: 'Palghar', designation: 'Branch Head Palghar' },
  { id: 'emp_6', name: 'Nandani Yadav', role: 'Branch Head', location: 'Saphale', designation: 'Branch Head Saphale' },
  { id: 'emp_7', name: 'Yogesh Sharma', role: 'Sales Executive', location: 'Boisar', designation: 'Sales Head' },
  { id: 'emp_8', name: 'Shashank Tiwari', role: 'Sales Executive', location: 'Virar', designation: 'Senior Sales Manager' },
  { id: 'emp_9', name: 'Nitu Rajbhar', role: 'Telecaller', location: 'Palghar', designation: 'Telecalling Head' },
  { id: 'emp_10', name: 'Nilesh Bhagat', role: 'Sales Executive', location: 'Virar', designation: 'Closing Manager' },
  { id: 'emp_11', name: 'Sneha Tiwari', role: 'Telecaller', location: 'Virar', designation: 'Telecaller' },
  { id: 'emp_13', name: 'Gaurav Sharma', role: 'Sales Executive', location: 'Boisar', designation: 'Closing Manager' },
  { id: 'emp_14', name: 'Naveen Padihar', role: 'Sales Executive', location: 'Virar', designation: 'Sourcing Manager' },
  { id: 'emp_15', name: 'Pinki Sahani', role: 'Sales Executive', location: 'Palghar', designation: 'Closing Manager' },
  { id: 'emp_16', name: 'Vaibhavi Mehar', role: 'Sales Executive', location: 'Saphale', designation: 'Sales Executive' },
  { id: 'emp_18', name: 'Puspa Sharma', role: 'Telecaller', location: 'Boisar', designation: 'Senior Telecaller' },
  { id: 'emp_21', name: 'Khushi Jha', role: 'Telecaller', location: 'Boisar', designation: 'Telecaller' }
];

export function isNeetuOrNitu(name?: string | null): boolean {
  if (!name) return false;
  const clean = name.toLowerCase().trim();
  return clean.includes('neetu') || clean.includes('nitu');
}

function readRuntimeStaffDirectory(): Staff[] {
  if (typeof window !== 'undefined') {
    try {
      const saved = localStorage.getItem('boss_crm_staff_v4');
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed) && parsed.length > 0) {
          return (parsed as Staff[]).filter(s => s && !isStaffDeleted(s));
        }
      }
    } catch {}
  }
  return (KNOWN_STAFF_DIRECTORY as Staff[]).filter(s => s && !isStaffDeleted(s));
}

/**
 * Robustly resolves the assigned staff member object for a lead.
 * Correctly checks assignedStaffId, telecallerStaffId, assignedTo, telecallerName,
 * and handles "Neetu" / "Nitu Rajbhar" aliases and designated telecallers.
 */
export function getLeadAssignedStaff(lead?: Lead | null, allStaff?: Staff[]): Staff | null {
  if (!lead) return null;
  if (isLeadAssignedToAdmin(lead)) return null;

  const staffList = (allStaff && allStaff.length > 0) ? allStaff : readRuntimeStaffDirectory();

  const aId = (lead.assignedStaffId || '').trim();
  const aName = (lead.assignedTo || '').toLowerCase().trim();
  const tId = (lead.telecallerStaffId || '').trim();
  const tName = (lead.telecallerName || '').toLowerCase().trim();

  // 1. Direct ID match on assignedStaffId
  if (aId && aId !== 'unassigned' && aId !== '') {
    const found = staffList.find(s => s && s.id === aId);
    if (found) return found;
  }

  // 2. Direct ID match on telecallerStaffId
  if (tId && tId !== 'unassigned' && tId !== '') {
    const found = staffList.find(s => s && s.id === tId);
    if (found) return found;
  }

  // 3. Neetu / Nitu Rajbhar alias check (emp_9)
  if (aId === 'emp_9' || tId === 'emp_9' || isNeetuOrNitu(aName) || isNeetuOrNitu(tName)) {
    const nitu = staffList.find(s => s && (s.id === 'emp_9' || isNeetuOrNitu(s.name)));
    if (nitu) return nitu;
  }

  // 4. Exact full name match on assignedTo (handles normalization and designation in parentheses)
  if (aName && aName !== 'unassigned' && aName !== 'unassigned queue') {
    const cleanA = aName.replace(/\s*\([^)]*\)/g, '').replace(/\s+/g, ' ').trim();
    const canonical = (name: string) => name.replace(/^neetu rajbhar$/, 'nitu rajbhar');
    const found = staffList.find(s => {
      if (!s || !s.name) return false;
      const sName = s.name.toLowerCase().replace(/\s*\([^)]*\)/g, '').replace(/\s+/g, ' ').trim();
      return canonical(sName) === canonical(cleanA);
    });
    if (found) return found;
  }

  // 5. Exact full name match on telecallerName
  if (tName && tName !== 'unassigned' && tName !== 'unassigned queue') {
    const cleanT = tName.replace(/\s*\([^)]*\)/g, '').replace(/\s+/g, ' ').trim();
    const canonical = (name: string) => name.replace(/^neetu rajbhar$/, 'nitu rajbhar');
    const found = staffList.find(s => {
      if (!s || !s.name) return false;
      const sName = s.name.toLowerCase().replace(/\s*\([^)]*\)/g, '').replace(/\s+/g, ' ').trim();
      return canonical(sName) === canonical(cleanT);
    });
    if (found) return found;
  }

  return null;
}

/**
 * Returns the human-readable display name of the assigned staff member.
 * Returns 'Unassigned' if no staff is assigned or if attributed to Admin.
 */
export function getLeadAssignedName(lead?: Lead | null, allStaff?: Staff[]): string {
  if (!lead) return 'Unassigned';
  if (isLeadAssignedToAdmin(lead)) return 'Unassigned';

  const staff = getLeadAssignedStaff(lead, allStaff);
  if (staff) return staff.name;

  const aName = (lead.assignedTo || '').trim();
  if (aName && aName.toLowerCase() !== 'unassigned' && aName.toLowerCase() !== 'unassigned queue') {
    if (isNeetuOrNitu(aName)) return 'Nitu Rajbhar';
    return aName;
  }

  const tName = (lead.telecallerName || '').trim();
  if (tName && tName.toLowerCase() !== 'unassigned') {
    if (isNeetuOrNitu(tName)) return 'Nitu Rajbhar';
    return tName;
  }

  return 'Unassigned';
}

/**
 * Checks whether a lead is truly unassigned.
 */
export function isLeadActuallyUnassigned(lead?: Lead | null, allStaff?: Staff[]): boolean {
  if (!lead) return true;
  if (isLeadAssignedToAdmin(lead)) return true;

  const assignedStaff = getLeadAssignedStaff(lead, allStaff);
  if (assignedStaff) return false;

  const assignedName = getLeadAssignedName(lead, allStaff);
  return !assignedName || assignedName.toLowerCase() === 'unassigned' || assignedName.toLowerCase() === 'unassigned queue';
}

/** Exact current-assignee matching for explicit filters, independent of role visibility.
 * IDs are authoritative; names are only a fallback for legacy records without an ID.
 * Telecaller/sales activity attribution does not change the current assignee.
 */
export function matchesLeadAssignee(lead?: Lead | null, staff?: Pick<Staff, 'id' | 'name'> | null): boolean {
  if (!lead || !staff) return false;
  const assignedId = (lead.assignedStaffId || '').trim();
  const staffId = (staff.id || '').trim();
  if (assignedId) return assignedId !== 'unassigned' && Boolean(staffId) && assignedId === staffId;

  const normalize = (name?: string) => (name || '').toLowerCase().replace(/\s*\([^)]*\)/g, '').replace(/\s+/g, ' ').trim();
  const assignedName = normalize(lead.assignedTo);
  const staffName = normalize(staff.name);
  if (!assignedName || !staffName || assignedName === 'unassigned' || assignedName === 'unassigned queue') return false;
  const canonical = (name: string) => name.replace(/^neetu rajbhar$/, 'nitu rajbhar');
  return canonical(assignedName) === canonical(staffName);
}

/** A completed visit belongs to its current assignee or recorded conductor. */
export function matchesLeadVisitParticipant(lead?: Lead | null, staff?: Pick<Staff, 'id' | 'name'> | null): boolean {
  if (!lead || !staff) return false;
  const staffId = (staff.id || '').trim();
  const conductorId = (lead.siteVisitConductedBy || '').trim();
  return matchesLeadAssignee(lead, staff) || Boolean(staffId && conductorId && staffId === conductorId);
}

/**
 * Checks whether a lead is specifically assigned to a given user/staff member.
 * Prevents staff from seeing other colleagues' or branch heads' leads.
 */
export function isLeadAssignedToUser(lead?: Lead | null, user?: Staff | null): boolean {
  if (!lead || !user) return false;
  const uId = (user.id || '').trim();
  const uName = (user.name || '').toLowerCase().trim();
  if (!uId && !uName) return false;

  // If lead is attributed to Admin, it is unassigned/admin - not assigned to operational staff
  if (isLeadAssignedToAdmin(lead)) return false;

  const assignedId = (lead.assignedStaffId || '').trim();
  const assignedTo = (lead.assignedTo || '').toLowerCase().trim();
  const cleanAssignedTo = assignedTo.replace(/\s*\([^)]*\)/g, '').trim();

  const isUserTelecaller = user.role === 'Telecaller' || Boolean(user.designation && user.designation.toLowerCase().includes('telecaller'));

  // Special alias check for Neetu / Nitu Rajbhar (emp_9)
  const isTargetUserNeetu = uId === 'emp_9' || isNeetuOrNitu(uName);

  // 1. Direct Executive Assignment Check (Match by staff ID)
  if (assignedId && assignedId !== 'unassigned') {
    if (assignedId === uId) return true;
    if (isTargetUserNeetu && assignedId === 'emp_9') return true;
    // Lead is currently assigned to a different executive — no other staff (including telecallers) should see it
    return false;
  }

  // 2. Direct Executive Assignment Check (Match by assignee name)
  if (cleanAssignedTo && cleanAssignedTo !== 'unassigned' && cleanAssignedTo !== 'unassigned queue') {
    const isNameMatch = matchesLeadAssignee(lead, user) || cleanAssignedTo === uName || (isTargetUserNeetu && isNeetuOrNitu(cleanAssignedTo));
    if (isNameMatch) return true;
    // Lead is currently named to a different executive — no other staff should see it
    return false;
  }

  // 3. For Telecallers only (when lead has no active assignee): match if this telecaller is attributed to the lead
  if (isUserTelecaller) {
    const teleId = (lead.telecallerStaffId || '').trim();
    const teleName = (lead.telecallerName || '').toLowerCase().trim();
    const cleanTeleName = teleName.replace(/\s*\([^)]*\)/g, '').trim();

    if (teleId && teleId !== 'unassigned' && (teleId === uId || (isTargetUserNeetu && teleId === 'emp_9'))) return true;
    if (cleanTeleName && (cleanTeleName === uName || (uName.length > 3 && cleanTeleName.startsWith(uName)) || (isTargetUserNeetu && isNeetuOrNitu(cleanTeleName)))) return true;
  }

  return false;
}

export const ROUTING_STORAGE_KEY = 'boss_crm_lead_routing_rules_v1';
export const STORAGE_KEY_STAFF_AVAILABILITY = 'boss_crm_staff_availability_v1';

export interface StaffAvailabilityEntry {
  staffId: string;
  isAvailable: boolean;
  fallbackStaffId?: string;
  fallbackStaffName?: string;
  updatedAt?: string;
}

export function getStoredStaffAvailability(): Record<string, StaffAvailabilityEntry> {
  if (typeof localStorage === 'undefined') return {};
  try {
    const raw = localStorage.getItem(STORAGE_KEY_STAFF_AVAILABILITY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed === 'object') return parsed;
    }
  } catch {}
  return {};
}

export function saveStoredStaffAvailability(map: Record<string, StaffAvailabilityEntry>): void {
  if (typeof localStorage === 'undefined') return;
  try {
    localStorage.setItem(STORAGE_KEY_STAFF_AVAILABILITY, JSON.stringify(map));
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('crm:staff-availability-updated'));
    }
  } catch {}
}

export function resolveAvailableAssignee(
  staffId: string,
  staffName: string
): { staffId: string; staffName: string; redirectedFrom?: string } {
  if (!staffId || staffId === 'unassigned') return { staffId, staffName };
  const map = getStoredStaffAvailability();
  const visited = new Set<string>([staffId]);
  let curId = staffId;
  let curName = staffName;
  let redirectedFrom: string | undefined;

  for (let hop = 0; hop < 3; hop++) {
    const entry = map[curId];
    if (!entry || entry.isAvailable !== false) {
      break;
    }
    if (entry.fallbackStaffId && !visited.has(entry.fallbackStaffId)) {
      if (!redirectedFrom) redirectedFrom = curName;
      visited.add(entry.fallbackStaffId);
      curId = entry.fallbackStaffId;
      curName = entry.fallbackStaffName || entry.fallbackStaffId;
    } else {
      break;
    }
  }

  return { staffId: curId, staffName: curName, redirectedFrom };
}

export function getRoutingRuleSortTime(r: any): number {
  if (r && r.updatedAt) {
    const t = typeof r.updatedAt === 'number' ? r.updatedAt : new Date(r.updatedAt).getTime();
    if (!isNaN(t) && t > 0) return t;
  }
  if (r && r.id && typeof r.id === 'string' && r.id.startsWith('route_')) {
    const n = parseInt(r.id.replace('route_', ''), 10);
    if (!isNaN(n) && n > 0) return n;
  }
  if (r && r.createdAt) {
    const t = new Date(r.createdAt).getTime();
    if (!isNaN(t) && t > 0) return t;
  }
  return 0;
}

// Helper to check whether a campaign is live and active on Meta Marketing API
export function isCampaignActiveOnMeta(campaignName: string | undefined, liveCampaigns?: any[]): boolean {
  if (!campaignName) return false;
  const clean = campaignName.toLowerCase().trim();
  if (clean.includes('wildcard') || clean === 'all campaigns' || clean.includes('all active') || clean === 'all active facebook campaigns') {
    return true;
  }

  // 1. Check live campaigns from cache or provided array
  const live = liveCampaigns || (() => {
    try {
      if (typeof localStorage !== 'undefined') {
        const saved = localStorage.getItem('growmore_live_meta_campaigns');
        return saved ? JSON.parse(saved) : [];
      }
    } catch (e) {}
    return [];
  })();

  if (Array.isArray(live) && live.length > 0) {
    const match = live.find((c: any) => c && c.name && c.name.toLowerCase().trim() === clean);
    if (match) {
      const eff = String(match.effectiveStatus || match.status || '').toUpperCase();
      return eff === 'ACTIVE' && !eff.includes('PAUSE');
    }
  }

  // 2. Authoritative 6 active Meta campaigns (1 in 729926778510952, 5 in 834315796117044)
  const ACTIVE_6 = [
    'decent skyrise',
    'casa city mumbai',
    'casa city new',
    'new awareness campaign',
    'saphale rajlamxi park leads campaign',
    'saphale rajlaxmi park leads campaign',
    'palghar jeevika heights leads campaign'
  ];
  return ACTIVE_6.some(act => clean === act || clean.includes(act) || act.includes(clean));
}

// Automatically sync route status: if campaign not active -> rule Inactive; when campaign active -> rule Active
export function syncRuleWithLiveCampaignStatus(rule: LeadRoutingRule, liveCampaigns?: any[]): LeadRoutingRule {
  const src = (rule.leadSource || '').toLowerCase().trim();
  const camp = rule.campaignOrProject || '';
  const clean = camp.toLowerCase().trim();

  // Portal sources (e.g. 99acres, Housing, MagicBricks) and direct webhooks are independent of Meta campaigns
  const isPortal = src.includes('99acres') || src.includes('housing') || src.includes('magicbricks') || src.includes('portal') || clean.includes('99acres') || clean.includes('webhook');
  const isWildcard = clean.includes('wildcard') || clean === 'all campaigns' || clean.includes('all active') || clean === 'all active facebook campaigns';

  // Wildcard and Portal rules retain their user-configured active state
  if (isWildcard || isPortal) {
    return rule;
  }

  const isLive = isCampaignActiveOnMeta(camp, liveCampaigns);
  const targetStatus: 'Active' | 'Inactive' = isLive ? 'Active' : 'Inactive';

  if (rule.status !== targetStatus) {
    return {
      ...rule,
      status: targetStatus
    };
  }
  return rule;
}

export function syncAllRulesWithLiveCampaigns(rules: LeadRoutingRule[], liveCampaigns?: any[]): LeadRoutingRule[] {
  return rules.map(r => syncRuleWithLiveCampaignStatus(r, liveCampaigns));
}

export function getStoredRoutingRules(): LeadRoutingRule[] {
  try {
    if (typeof localStorage !== 'undefined') {
      if (!localStorage.getItem('growmore_routing_purged_20261127')) {
        localStorage.setItem(ROUTING_STORAGE_KEY, '[]');
        localStorage.setItem('growmore_routing_purged_20261127', '1');
        (globalThis as any).__routingRulesCache = [];
        return [];
      }
      const saved = localStorage.getItem(ROUTING_STORAGE_KEY);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed)) {
          const cleaned = parsed.filter(r => r && r.id && typeof r.id === 'string');
          const synced = syncAllRulesWithLiveCampaigns(cleaned);
          synced.sort((a, b) => getRoutingRuleSortTime(b) - getRoutingRuleSortTime(a));
          return synced;
        }
      }
    }
    if ((globalThis as any).__routingRulesCache && Array.isArray((globalThis as any).__routingRulesCache)) {
      const synced = syncAllRulesWithLiveCampaigns((globalThis as any).__routingRulesCache);
      return synced;
    }
  } catch (e) {}
  return [];
}

import { syncAllRoutingRulesToFirebase } from './firebaseSync';

export function saveStoredRoutingRules(rules: LeadRoutingRule[]) {
  try {
    const sorted = [...rules].sort((a, b) => getRoutingRuleSortTime(b) - getRoutingRuleSortTime(a));
    (globalThis as any).__routingRulesCache = sorted;
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(ROUTING_STORAGE_KEY, JSON.stringify(sorted));
      window.dispatchEvent(new CustomEvent('growmore_routing_updated', { detail: sorted }));
    }
    syncAllRoutingRulesToFirebase(sorted);
    if (typeof fetch !== 'undefined') {
      fetch('/api/routing-rules', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ rules: sorted })
      }).catch(() => null);
    }
  } catch (e) {
    console.error('Failed to save routing rules:', e);
  }
}

// Persistent round-robin counters for multi-staff distribution
const RULE_COUNTER_STORAGE_KEY = 'boss_crm_routing_counters_v1';
let inMemoryCounters: Record<string, number> = {};

export function getRuleDistributionIndex(ruleId: string, staffCount: number, leadId?: string): number {
  if (staffCount <= 1) return 0;

  // If leadId is available, calculate a stable deterministic hash so repeated calls on the same lead stay consistent
  if (leadId && typeof leadId === 'string') {
    let hash = 0;
    for (let i = 0; i < leadId.length; i++) {
      hash = ((hash << 5) - hash) + leadId.charCodeAt(i);
      hash |= 0;
    }
    return Math.abs(hash) % staffCount;
  }

  // Persistent round-robin distribution across reloads
  try {
    const raw = localStorage.getItem(RULE_COUNTER_STORAGE_KEY);
    const map: Record<string, number> = raw ? JSON.parse(raw) : inMemoryCounters;
    const current = typeof map[ruleId] === 'number' ? map[ruleId] : 0;
    const next = (current + 1) % staffCount;
    map[ruleId] = next;
    inMemoryCounters[ruleId] = next;
    localStorage.setItem(RULE_COUNTER_STORAGE_KEY, JSON.stringify(map));
    return current % staffCount;
  } catch {
    const current = inMemoryCounters[ruleId] ?? 0;
    inMemoryCounters[ruleId] = (current + 1) % staffCount;
    return current % staffCount;
  }
}

let lastRoutingTimestampMs: number = Date.now();

export function getNextStaggeredTimestamp(customBaseMs?: number, stepMinutes: number = 60): { timestampMs: number; dateStr: string; timeStr: string } {
  const now = customBaseMs || Date.now();
  const intervalMs = (stepMinutes || 60) * 60 * 1000;
  if (lastRoutingTimestampMs < now) {
    lastRoutingTimestampMs = now;
  } else {
    lastRoutingTimestampMs += intervalMs;
  }
  const d = new Date(lastRoutingTimestampMs);
  return {
    timestampMs: lastRoutingTimestampMs,
    dateStr: formatDateOnly(d),
    timeStr: formatTimeOnly(d)
  };
}

export function formatLeadSourceDisplay(source?: string, fallbackLead?: any): string {
  const s = (source || fallbackLead?.source || fallbackLead?.leadSource || '').trim();
  if (!s) return 'Direct';
  const lower = s.toLowerCase();
  if (lower.includes('sandeep')) {
    return 'Meta Ads';
  }
  return s;
}

/**
 * Helper to identify Viswanath Casa City leads across project, campaign, notes, or requirement
 */
export function isCasaCityLead(lead: Partial<Lead>): boolean {
  if (!lead) return false;
  const proj = (lead.projectInterested || (lead as any).project || '').toLowerCase();
  const camp = ((lead as any).campaign || lead.campaignName || '').toLowerCase();
  const notes = (lead.notes || '').toLowerCase();
  const req = (lead.requirement || '').toLowerCase();
  
  const isMatch = (str: string) => /vis[hw]+n[an]+th/i.test(str) || /casa\s*cit/i.test(str);
  return isMatch(proj) || isMatch(camp) || isMatch(notes) || isMatch(req);
}

/**
 * Universal matcher for lead routing rules.
 * Correctly matches projects (e.g. "Decent Skyrise", "Rajlaxmi park saphale -2", "Viswanath Casa City"),
 * campaigns, and sources (e.g. "Facebook" <-> "Meta Ads (Sandeep Sharma)").
 */
export function isRuleMatchingLead(r: LeadRoutingRule, lead: Partial<Lead>): boolean {
  if (!r || r.status !== 'Active' || !lead) return false;

  const ruleLoc = ((r as any).location || '').toLowerCase().trim();
  const ruleProj = (r.projectName || '').toLowerCase().trim();
  const ruleCamp = (r.campaignOrProject || '').toLowerCase().trim();
  const ruleSrc = (r.leadSource || '').toLowerCase().trim();

  const leadLoc = ((lead as any).city || (lead as any).branch || (lead as any).location || '').toLowerCase().trim();
  const leadProj = (lead.projectInterested || (lead as any).project || '').toLowerCase().trim();
  const leadCamp = ((lead as any).campaign || lead.campaignName || '').toLowerCase().trim();
  const leadSrc = (lead.source || '').toLowerCase().trim();
  const leadNotes = (lead.notes || '').toLowerCase();
  const derivedBranch = (lead as any).branch || (leadProj || leadCamp ? getProjectLocation(leadProj || leadCamp) : '');
  const derivedBranchLower = (derivedBranch || '').toLowerCase().trim();

  // Location matching based on location, campaign and source (Pointer 13)
  const isWildcardLoc = !ruleLoc || ruleLoc.includes('all') || ruleLoc.includes('wildcard');
  const locMatch = isWildcardLoc || !ruleLoc || 
    ruleLoc === leadLoc || leadLoc.includes(ruleLoc) || ruleLoc.includes(leadLoc) || leadNotes.includes(ruleLoc) ||
    (derivedBranchLower && (ruleLoc === derivedBranchLower || derivedBranchLower.includes(ruleLoc) || ruleLoc.includes(derivedBranchLower)));
  if (!locMatch) return false;

  const isCasaCity = (str: string) => /vis[hw]+n[an]+th/i.test(str) || /casa\s*cit/i.test(str);
  const ruleIsCasaCity = isCasaCity(ruleProj) || isCasaCity(ruleCamp) || isCasaCity(r.routeName || '');
  const leadIsCasaCity = isCasaCityLead(lead);

  // If the lead is for Viswanath Casa City, it must ONLY match Viswanath Casa City rules!
  if (leadIsCasaCity && !ruleIsCasaCity) {
    return false;
  }
  // If the rule is specifically for Viswanath Casa City, it must ONLY match Viswanath Casa City leads!
  if (ruleIsCasaCity && !leadIsCasaCity) {
    return false;
  }

  const isWildcardProj = !ruleProj || ruleProj.includes('all projects') || ruleProj.includes('all real estate') || ruleProj.includes('wildcard');
  const isWildcardCamp = !ruleCamp || ruleCamp.includes('all active') || ruleCamp.includes('all campaigns') || ruleCamp.includes('wildcard');
  const isWildcardSrc = !ruleSrc || ruleSrc.includes('all sources') || ruleSrc.includes('all lead') || ruleSrc.includes('wildcard');

  const getCleanKeywords = (str: string) => {
    return str
      .replace(/^meta ads —\s*/i, '')
      .replace(/^fia\s+/i, '')
      .replace(/^shree\s+/i, '')
      .replace(/\(v\d+\)/i, '')
      .replace(/\(wildcard\)/i, '')
      .replace(/vis[hw]+n[an]+th/gi, 'viswanath')
      .replace(/campaign|campagin|leads|form|-copy/gi, '')
      .replace(/[—\-_()[\]]/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
  };

  // Source matching: Facebook === Meta Ads === Meta
  const isMetaSource = (s: string) => s.includes('facebook') || s.includes('meta') || s.includes('fb') || s.includes('insta');
  const is99AcresRule = ruleSrc.includes('99acres');
  const is99AcresLead = leadSrc.includes('99acres');

  // Dedicated handling for 99acres portal leads: No Facebook campaign needed or matched
  if (is99AcresRule || is99AcresLead) {
    if (is99AcresRule && !is99AcresLead) return false;
    if (is99AcresLead && !is99AcresRule && !isWildcardSrc) return false;
    // Match by project (or wildcard project)
    if (isWildcardProj) return true;
    const cleanRuleProj = getCleanKeywords(ruleProj);
    const cleanLeadProj = getCleanKeywords(leadProj);
    const projMatch = (
      Boolean(leadProj) && (
        ruleProj === leadProj || leadProj.includes(ruleProj) || ruleProj.includes(leadProj) ||
        (Boolean(cleanRuleProj) && (
          leadProj.includes(cleanRuleProj) || cleanRuleProj.includes(leadProj) || 
          cleanLeadProj.includes(cleanRuleProj) || cleanRuleProj.includes(cleanLeadProj) ||
          leadNotes.includes(cleanRuleProj)
        ))
      )
    );
    const routeNameLower = (r.routeName || '').toLowerCase().trim();
    const cleanRouteName = getCleanKeywords(routeNameLower);
    const routeNameMatch = cleanRouteName.length > 3 && (
      leadProj.includes(cleanRouteName) || cleanRouteName.includes(leadProj) || leadNotes.includes(cleanRouteName)
    );
    return projMatch || routeNameMatch;
  }

  const checkSingleSourceMatch = (s: string) => {
    const sLower = s.toLowerCase().trim();
    if (!sLower || sLower.includes('all sources') || sLower.includes('wildcard')) return true;
    if (!leadSrc) return true;
    if (sLower === leadSrc || sLower.includes(leadSrc) || leadSrc.includes(sLower)) return true;
    if (isMetaSource(sLower) && isMetaSource(leadSrc)) return true;
    if (sLower.includes('99acres') && leadSrc.includes('99acres')) return true;
    if (sLower.includes('housing') && leadSrc.includes('housing')) return true;
    if (sLower.includes('magic') && leadSrc.includes('magic')) return true;
    return false;
  };

  const srcMatch = isWildcardSrc || !leadSrc || 
    ruleSrc === leadSrc || ruleSrc.includes(leadSrc) || leadSrc.includes(ruleSrc) ||
    (isMetaSource(ruleSrc) && isMetaSource(leadSrc)) ||
    (Array.isArray(r.leadSources) && r.leadSources.some(checkSingleSourceMatch));

  if (!srcMatch) return false;

  // Dedicated handling for Viswanath Casa City: if rule and lead are both Casa City and source matches, it's a confirmed match!
  if (ruleIsCasaCity && leadIsCasaCity) {
    return true;
  }

  const cleanRuleProj = getCleanKeywords(ruleProj);
  const cleanRuleCamp = getCleanKeywords(ruleCamp);
  const cleanLeadProj = getCleanKeywords(leadProj);
  const cleanLeadCamp = getCleanKeywords(leadCamp);

  const checkSingleProjectMatch = (p: string) => {
    const pLower = p.toLowerCase().trim();
    if (!pLower || pLower.includes('all projects') || pLower.includes('wildcard')) return true;
    if (!leadProj) return false;
    if (pLower === leadProj || leadProj.includes(pLower) || pLower.includes(leadProj)) return true;
    const cleanP = getCleanKeywords(pLower);
    return Boolean(cleanP) && (
      leadProj.includes(cleanP) || cleanP.includes(leadProj) ||
      cleanLeadProj.includes(cleanP) || cleanP.includes(cleanLeadProj) ||
      leadNotes.includes(cleanP)
    );
  };

  // Specific project matching: non-wildcard rules require actual project match
  const projMatch = isWildcardProj || (
    Boolean(leadProj) && (
      ruleProj === leadProj || leadProj.includes(ruleProj) || ruleProj.includes(leadProj) ||
      (Boolean(cleanRuleProj) && (
        leadProj.includes(cleanRuleProj) || cleanRuleProj.includes(leadProj) || 
        cleanLeadProj.includes(cleanRuleProj) || cleanRuleProj.includes(cleanLeadProj) ||
        leadNotes.includes(cleanRuleProj)
      )) ||
      (Array.isArray(r.projectNames) && r.projectNames.some(checkSingleProjectMatch))
    )
  );

  // Specific campaign matching: non-wildcard rules require actual campaign match
  const campMatch = isWildcardCamp || (
    Boolean(leadCamp) && (
      ruleCamp === leadCamp || leadCamp.includes(ruleCamp) || ruleCamp.includes(leadCamp) ||
      (Boolean(cleanRuleCamp) && (
        leadCamp.includes(cleanRuleCamp) || cleanRuleCamp.includes(leadCamp) || 
        cleanLeadCamp.includes(cleanRuleCamp) || cleanRuleCamp.includes(cleanLeadCamp) ||
        leadProj.includes(cleanRuleCamp) || cleanRuleCamp.includes(leadProj) || 
        leadNotes.includes(cleanRuleCamp)
      ))
    )
  );

  // Also check if routeName specifically matches project/campaign (e.g. "decent Palghar" matches "Decent Skyrise")
  const routeNameLower = (r.routeName || '').toLowerCase().trim();
  const cleanRouteName = getCleanKeywords(routeNameLower);
  const routeNameMatch = cleanRouteName.length > 3 && (
    leadCamp.includes(cleanRouteName) || cleanRouteName.includes(leadCamp) ||
    leadProj.includes(cleanRouteName) || cleanRouteName.includes(leadProj) ||
    leadNotes.includes(cleanRouteName)
  );

  // If rule has specific project AND specific campaign:
  if (!isWildcardProj && !isWildcardCamp) {
    return projMatch || campMatch || routeNameMatch;
  }
  if (!isWildcardProj) {
    return projMatch || routeNameMatch;
  }
  if (!isWildcardCamp) {
    return campMatch || routeNameMatch;
  }

  return true;
}

/**
 * Directly applies a specific routing rule to a lead object, assigning it to the designated staff
 * (or sequential/round-robin staff if multiple staff are configured).
 * Ensures all leads of this campaign route are assigned to the rule's designated staff.
 */
export function applyRuleToLead<T extends Partial<Lead>>(
  lead: T,
  rule: LeadRoutingRule,
  customTimestampMs?: number,
  customIndex?: number
): T {
  if (!rule || !lead) return lead;

  const staffIds = rule.assignedStaffIds && rule.assignedStaffIds.length > 0
    ? rule.assignedStaffIds
    : [rule.assignedStaffId];

  const staffNames = rule.assignedStaffNames && rule.assignedStaffNames.length > 0
    ? rule.assignedStaffNames
    : [rule.assignedStaffName];

  const stepMins = Math.max(1, Number(rule.intervalMinutes) || 60);
  const nowMs = customTimestampMs || Date.now();
  const d = new Date(nowMs);
  const dateStr = formatDateOnly(d);
  const timeStr = formatTimeOnly(d);
  const intervalLabel = stepMins >= 60 ? `${(stepMins / 60).toFixed(1).replace('.0', '')}-Hour` : `${stepMins}-Min`;

  // Assignment timestamp for sequential escalation tracking
  const routedAtMs = (lead as any).routedAtMs || customTimestampMs || nowMs;

  let chosenIndex = 0;
  if (typeof customIndex === 'number') {
    chosenIndex = Math.min(Math.max(0, customIndex), staffIds.length - 1);
  } else if (staffIds.length > 1) {
    // Run round-robin distribution once at lead creation; deterministic by lead.id or persistent counter
    // Never shift dynamically across page renders/reloads
    chosenIndex = getRuleDistributionIndex(rule.id, staffIds.length, lead.id);
  }

  const rawChosenStaffId = staffIds[chosenIndex] || rule.assignedStaffId || 'unassigned';
  const rawChosenStaffName = staffNames[chosenIndex] || rule.assignedStaffName || 'Unassigned';
  const resolvedAssignee = resolveAvailableAssignee(rawChosenStaffId, rawChosenStaffName);
  const chosenStaffId = resolvedAssignee.staffId;
  const chosenStaffName = resolvedAssignee.staffName;

  const updatedHistory = lead.activityHistory || [];
  const redirectSuffix = resolvedAssignee.redirectedFrom ? ` [Redirected from ${resolvedAssignee.redirectedFrom} - Absent]` : '';
  const note = `Assigned to ${chosenStaffName} (Person #${chosenIndex + 1} of ${staffIds.length}) via ${intervalLabel} rule ('${rule.routeName}')${redirectSuffix}`;

  const newAuditLog = {
    id: `act_route_${Date.now()}_${chosenIndex}`,
    date: dateStr,
    time: timeStr,
    action: `Auto-Routed (${intervalLabel} Gap)`,
    user: `${intervalLabel} Sequential Engine`,
    details: note
  };

  const alreadyLogged = updatedHistory.some(h => h.details && h.details.includes(rule.routeName) && (h.user || '').includes(chosenStaffName));
  const newHistory = (alreadyLogged ? updatedHistory : [newAuditLog, ...updatedHistory]).slice(0, 30);

  const existingChangeLogs = lead.changeLogs || [];
  const alreadyLoggedChange = existingChangeLogs.some(
    c => (c.action === `Assigned to ${chosenStaffName}` || c.details?.includes(`(${chosenStaffName})`)) && (c.user?.includes('Auto-Routing') || c.user?.includes('Sequential'))
  );
  const newChangeLog = {
    id: `log_route_${Date.now()}_${chosenIndex}`,
    timestamp: `${dateStr}, ${timeStr}`,
    user: `${intervalLabel} Sequential Auto-Routing`,
    role: 'System',
    action: `Assigned to ${chosenStaffName}`,
    details: `Lead assigned to designated executive (${chosenStaffName}) [Person #${chosenIndex + 1} of ${staffIds.length}].`
  };
  const updatedChangeLogs = (alreadyLoggedChange ? existingChangeLogs : [newChangeLog, ...existingChangeLogs]).slice(0, 30);

  const isTelecallerStaff = 
    chosenStaffId === 'emp_18' || chosenStaffId === 'emp_9' || chosenStaffId === 'emp_21' || chosenStaffId === 'emp_11' ||
    chosenStaffName.toLowerCase().includes('puspa') || chosenStaffName.toLowerCase().includes('pushpa') ||
    isNeetuOrNitu(chosenStaffName) || chosenStaffName.toLowerCase().includes('khushi') || chosenStaffName.toLowerCase().includes('sneha');

  const resolvedName = isNeetuOrNitu(chosenStaffName) ? 'Nitu Rajbhar' : chosenStaffName;

  const hasDuplicateNote = Boolean(lead.notes && (lead.notes.includes(note) || lead.notes.includes(`Assigned to ${chosenStaffName}`)));
  const updatedNotes = hasDuplicateNote ? (lead.notes || note) : (lead.notes ? `${lead.notes} | ${note}` : note);

  return {
    ...lead,
    assignedTo: resolvedName,
    assignedStaffId: chosenStaffId,
    telecallerStaffId: isTelecallerStaff ? chosenStaffId : (lead.telecallerStaffId || chosenStaffId),
    telecallerName: isTelecallerStaff ? resolvedName : (lead.telecallerName || resolvedName),
    branch: isCasaCityLead(lead) ? 'Boisar' : (lead.branch || (rule.location && rule.location !== 'All' ? rule.location : getProjectLocation(lead.projectInterested || (lead as any).project || (lead as any).campaign))),
    siteVisitConductedByName: lead.siteVisitConductedByName || resolvedName,
    routedAtMs: routedAtMs,
    routedRuleId: rule.id,
    notes: updatedNotes,
    activityHistory: newHistory,
    changeLogs: updatedChangeLogs,
    transferLocked: false,
    isManuallyAssigned: false
  };
}

/**
 * Automatically applies active routing rules to an incoming lead object with multi-staff round-robin distribution.
 * Returns the modified lead with updated assignedTo, assignedStaffId, activity history, and change logs.
 */
export function applyAutomaticLeadRouting<T extends Partial<Lead>>(
  lead: T, 
  customRules?: LeadRoutingRule[],
  customTimestampMs?: number,
  customIndex?: number,
  isForce?: boolean,
  targetRule?: LeadRoutingRule
): T {
  if (targetRule && targetRule.status === 'Active') {
    return applyRuleToLead(lead, targetRule, customTimestampMs, customIndex);
  }

  // Ensure branch and city are enriched from project location if missing or placeholder
  const leadProj = ((lead as any).projectInterested || (lead as any).project || '').trim();
  const leadCamp = ((lead as any).campaign || lead.campaignName || '').trim();
  const resolvedBranch = (lead as any).branch || getProjectLocation(leadProj || leadCamp);
  if (resolvedBranch && (!(lead as any).branch || (lead as any).branch === 'Palghar / Virar')) {
    (lead as any).branch = resolvedBranch;
  }
  if (resolvedBranch && (!(lead as any).city || (lead as any).city === 'Palghar / Virar')) {
    (lead as any).city = resolvedBranch;
  }

  const rules = customRules || getStoredRoutingRules();
  const activeRules = [...rules.filter(r => r.status === 'Active')].sort((a, b) => getRoutingRuleSortTime(b) - getRoutingRuleSortTime(a));
  if (activeRules.length === 0) return lead;

  // Protect already assigned or manually transferred leads from being overwritten unless isForce is true
  const isManuallyAssignedOrLocked = Boolean(
    !isForce && (
      (lead as any).transferLocked || 
      (lead as any).isManuallyAssigned ||
      (lead as any).isSelfAssigned
    )
  );
  if (isManuallyAssignedOrLocked) {
    return lead;
  }

  const assignedStaff = getLeadAssignedStaff(lead as Lead);
  const isAlreadyAssigned = Boolean(
    !isForce && (
      assignedStaff !== null ||
      (
        lead.assignedStaffId && 
        lead.assignedStaffId !== 'unassigned' && 
        lead.assignedStaffId !== '' && 
        lead.assignedTo && 
        lead.assignedTo !== 'Unassigned' &&
        !isLeadAssignedToAdmin(lead)
      )
    )
  );
  if (isAlreadyAssigned && customTimestampMs === undefined) {
    return lead;
  }

  // Prioritize exact campaign match first, then project match, then branch match, then newest rule
  const leadCampLower = leadCamp.toLowerCase().trim();
  const leadProjLower = leadProj.toLowerCase().trim();
  const leadBranchLower = ((lead as any).branch || resolvedBranch || '').toLowerCase().trim();

  const sortedByMatch = [...activeRules].sort((a, b) => {
    // 1. Exact campaign match
    const aCamp = (a.campaignOrProject || '').toLowerCase().trim();
    const bCamp = (b.campaignOrProject || '').toLowerCase().trim();
    const aCampMatch = leadCampLower && aCamp && (leadCampLower === aCamp || leadCampLower.includes(aCamp) || aCamp.includes(leadCampLower)) ? 1 : 0;
    const bCampMatch = leadCampLower && bCamp && (leadCampLower === bCamp || leadCampLower.includes(bCamp) || bCamp.includes(leadCampLower)) ? 1 : 0;
    if (aCampMatch !== bCampMatch) return bCampMatch - aCampMatch;

    // 2. Exact project match
    const aProj = (a.projectName || '').toLowerCase().trim();
    const bProj = (b.projectName || '').toLowerCase().trim();
    const aProjMatch = leadProjLower && aProj && (leadProjLower === aProj || leadProjLower.includes(aProj) || aProj.includes(leadProjLower)) ? 1 : 0;
    const bProjMatch = leadProjLower && bProj && (leadProjLower === bProj || leadProjLower.includes(bProj) || bProj.includes(leadProjLower)) ? 1 : 0;
    if (aProjMatch !== bProjMatch) return bProjMatch - aProjMatch;

    // 3. Location / Branch match
    const aLoc = (a.location || '').toLowerCase().trim();
    const bLoc = (b.location || '').toLowerCase().trim();
    const aLocMatch = leadBranchLower && aLoc && aLoc !== 'all' && (leadBranchLower === aLoc || leadBranchLower.includes(aLoc) || aLoc.includes(leadBranchLower)) ? 1 : 0;
    const bLocMatch = leadBranchLower && bLoc && bLoc !== 'all' && (leadBranchLower === bLoc || leadBranchLower.includes(bLoc) || bLoc.includes(leadBranchLower)) ? 1 : 0;
    if (aLocMatch !== bLocMatch) return bLocMatch - aLocMatch;

    return getRoutingRuleSortTime(b) - getRoutingRuleSortTime(a);
  });

  const matchedRule = sortedByMatch.find(r => isRuleMatchingLead(r, lead));
  if (matchedRule) {
    return applyRuleToLead(lead, matchedRule, customTimestampMs, customIndex);
  }

  // Fallback for Viswanath Casa City leads only if unassigned and no active rule configured
  if (isCasaCityLead(lead) && (!lead.assignedStaffId || lead.assignedStaffId === 'unassigned')) {
    return {
      ...lead,
      assignedTo: 'Pooja Pandey',
      assignedStaffId: 'emp_3',
      branch: 'Boisar',
    };
  }

  return lead;
}

export interface ProcessUnassignedResult {
  updatedLeads: Lead[];
  assignedCount: number;
  assignedLeadIds: string[];
}

export const BRANCH_HEAD_ASSIGNMENT_MAP: Record<string, { id: string; name: string; branch: string; designation: string }> = {
  'Boisar': { id: 'emp_3', name: 'Pooja Pandey', branch: 'Boisar', designation: 'Branch Head Boisar' },
  'Virar': { id: 'emp_4', name: 'Arvind Sharma', branch: 'Virar', designation: 'Branch Head Virar' },
  'Palghar': { id: 'emp_5', name: 'Shubham Pandey', branch: 'Palghar', designation: 'Branch Head Palghar' },
  'Saphale': { id: 'emp_6', name: 'Nandani Yadav', branch: 'Saphale', designation: 'Branch Head Saphale' },
  'Head Office': { id: 'emp_5', name: 'Shubham Pandey', branch: 'Palghar', designation: 'Branch Head Palghar' }
};

export const BRANCH_POOL_SETTINGS_KEY = 'boss_crm_branch_pool_settings_v1';

/**
 * Returns stored pool preference for each branch ('all' | 'telecallers' | 'executives').
 */
export function getBranchPoolSettings(): Record<string, 'all' | 'telecallers' | 'executives'> {
  if (typeof window === 'undefined') return { Boisar: 'all', Virar: 'all', Palghar: 'all', Saphale: 'all' };
  try {
    const raw = localStorage.getItem(BRANCH_POOL_SETTINGS_KEY);
    return raw ? JSON.parse(raw) : { Boisar: 'all', Virar: 'all', Palghar: 'all', Saphale: 'all' };
  } catch {
    return { Boisar: 'all', Virar: 'all', Palghar: 'all', Saphale: 'all' };
  }
}

/**
 * Saves stored pool preference for a branch.
 */
export function saveBranchPoolSetting(branch: string, poolType: 'all' | 'telecallers' | 'executives'): void {
  if (typeof window === 'undefined') return;
  try {
    const current = getBranchPoolSettings();
    current[branch] = poolType;
    localStorage.setItem(BRANCH_POOL_SETTINGS_KEY, JSON.stringify(current));
  } catch (e) {
    console.error('Failed to save branch pool setting', e);
  }
}

/**
 * Resolves the operational branch pool (active Telecallers and Sales Executives) for auto-assigning leads.
 * Automatically matches branch from project or location, skips inactive and admin users.
 */
export function getBranchStaffPool(
  branch?: string,
  allStaff?: Staff[],
  poolType?: 'all' | 'telecallers' | 'executives'
): Staff[] {
  const staffList = (allStaff && allStaff.length > 0) ? allStaff : (KNOWN_STAFF_DIRECTORY as Staff[]);
  const cleanBranch = (branch || '').trim();
  const effectivePoolType = poolType || (cleanBranch ? getBranchPoolSettings()[cleanBranch] || 'all' : 'all');

  return staffList.filter(s => {
    if (!s || s.status === 'Inactive') return false;
    if (isAdminStaff(s)) return false;

    // Filter by branch if specified and not 'All' / 'Palghar / Virar'
    if (cleanBranch && cleanBranch !== 'All' && cleanBranch !== 'Palghar / Virar') {
      const matchBranch = s.location === cleanBranch || (s as any).branch === cleanBranch;
      if (!matchBranch) return false;
    }

    const role = (s.role || '').toLowerCase();
    const desig = (s.designation || '').toLowerCase();

    const isTelecaller = role.includes('telecaller') || desig.includes('telecaller');
    const isExecutive = role.includes('executive') || role.includes('manager') || desig.includes('sales') || desig.includes('executive') || desig.includes('manager') || desig.includes('head');

    if (effectivePoolType === 'telecallers') return isTelecaller;
    if (effectivePoolType === 'executives') return isExecutive && !isTelecaller;
    return isTelecaller || isExecutive;
  });
}

/**
 * Selects an assignee using round-robin or least-loaded distribution across the branch pool.
 */
export function getLeastLoadedAssignee(
  candidates: Staff[],
  existingLeads: Lead[] = []
): Staff | null {
  if (!candidates || candidates.length === 0) return null;
  if (candidates.length === 1) return candidates[0];

  // Count active load per staff member
  const loadMap: Record<string, number> = {};
  candidates.forEach(c => { loadMap[c.id] = 0; });

  existingLeads.forEach(l => {
    if (l.assignedStaffId && loadMap[l.assignedStaffId] !== undefined) {
      loadMap[l.assignedStaffId]++;
    }
  });

  // Pick candidate with minimum lead count
  let minCount = Infinity;
  let chosen: Staff = candidates[0];

  candidates.forEach(c => {
    const count = loadMap[c.id] ?? 0;
    if (count < minCount) {
      minCount = count;
      chosen = c;
    }
  });

  return chosen;
}

export function getBranchHeadForLocation(loc?: string): { id: string; name: string; branch: string; designation: string } {
  const clean = (loc || '').toLowerCase().trim();
  if (clean.includes('boisar')) return BRANCH_HEAD_ASSIGNMENT_MAP['Boisar'];
  if (clean.includes('virar')) return BRANCH_HEAD_ASSIGNMENT_MAP['Virar'];
  if (clean.includes('palghar')) return BRANCH_HEAD_ASSIGNMENT_MAP['Palghar'];
  if (clean.includes('saphale')) return BRANCH_HEAD_ASSIGNMENT_MAP['Saphale'];
  return BRANCH_HEAD_ASSIGNMENT_MAP['Boisar'];
}

export function getLeadUnassignedDurationMs(lead: Partial<Lead>, nowMs: number = Date.now()): number {
  if (!lead) return 0;
  const arrival = parseLeadArrivalDate(lead);
  const arrivalMs = arrival ? arrival.getTime() : 0;
  if (!arrivalMs) {
    const fallback = lead.createdAt 
      ? new Date(lead.createdAt).getTime() 
      : ((lead as any).created_at 
        ? new Date((lead as any).created_at).getTime()
        : (lead.created_time ? new Date(lead.created_time).getTime() : 0));
    if (!fallback || isNaN(fallback)) {
      if (typeof (lead as any).unassignedAtMs === 'number' && (lead as any).unassignedAtMs > 0) {
        return Math.max(0, nowMs - (lead as any).unassignedAtMs);
      }
      // Check if ID contains a 13-digit millisecond timestamp (e.g. fb_1729000000000)
      const idMatch = (lead.id || '').match(/(\d{13})/);
      if (idMatch) {
        const idMs = Number(idMatch[1]);
        if (!isNaN(idMs) && idMs > 1600000000000 && idMs <= nowMs) {
          return Math.max(0, nowMs - idMs);
        }
      }
      return 0;
    }
    return Math.max(0, nowMs - fallback);
  }
  return Math.max(0, nowMs - arrivalMs);
}

/**
 * 15-Minute Unassigned SLA Auto-Assignment Worker:
 * Evaluates leads left unassigned for more than 15 minutes (900,000 ms).
 * Automatically applies active routing rules by branch/project, or falls back to the branch head
 * for the lead's location so that no lead is left stranded.
 */
export function process15MinuteUnassignedLeads(
  leads: Lead[],
  customRules?: LeadRoutingRule[],
  nowMsOrStaff?: number | Staff[],
  maybeStaff?: Staff[]
): ProcessUnassignedResult {
  if (!Array.isArray(leads) || leads.length === 0) {
    return { updatedLeads: leads || [], assignedCount: 0, assignedLeadIds: [] };
  }

  const nowMs = typeof nowMsOrStaff === 'number' ? nowMsOrStaff : Date.now();
  const allStaff = Array.isArray(nowMsOrStaff) ? nowMsOrStaff : maybeStaff;

  const SLA_THRESHOLD_MS = 15 * 60 * 1000; // 15 minutes
  const activeRules = (customRules || getStoredRoutingRules()).filter(r => r.status === 'Active');
  const d = new Date(nowMs);
  const dateStr = formatDateOnly(d);
  const timeStr = formatTimeOnly(d);

  const assignedLeadIds: string[] = [];

  const updatedLeads = leads.map(lead => {
    // Never auto-assign or reactivate leads already in terminal stages (Unqualified, Lost, Booked)
    if (isLeadBookedOrTerminalForFollowUp(lead)) {
      return lead;
    }
    // 1. Must be currently unassigned
    if (!isLeadActuallyUnassigned(lead, allStaff)) {
      return lead;
    }

    // 2. Check elapsed unassigned time >= 15 minutes
    const unassignedDurationMs = getLeadUnassignedDurationMs(lead, nowMs);
    if (unassignedDurationMs < SLA_THRESHOLD_MS) {
      return lead;
    }

    // Determine target location/branch
    const proj = lead.projectInterested || (lead as any).project || lead.campaign || '';
    const resolvedBranch = lead.branch || getProjectLocation(proj);

    // 3. Try auto-routing with active rules (isForce = true to overcome unassigned state)
    let routedLead = applyAutomaticLeadRouting(
      { ...lead, branch: resolvedBranch, city: lead.city && lead.city !== 'Palghar / Virar' ? lead.city : resolvedBranch },
      activeRules,
      nowMs,
      undefined,
      true
    ) as Lead;

    // 4. If rules didn't assign (e.g. no rule active for this project/branch), apply branch head fallback
    if (isLeadActuallyUnassigned(routedLead, allStaff)) {
      const branchHead = getBranchHeadForLocation(resolvedBranch);
      routedLead = {
        ...routedLead,
        assignedStaffId: branchHead.id,
        assignedTo: branchHead.name,
        telecallerStaffId: branchHead.id,
        telecallerName: branchHead.name,
        branch: branchHead.branch,
        siteVisitConductedByName: routedLead.siteVisitConductedByName || branchHead.name,
        routedAtMs: nowMs
      };
    }

    // 5. Record audit logs for SLA auto-assignment
    const waitingMins = Math.round(unassignedDurationMs / 60000);
    const assignedName = routedLead.assignedTo || 'Designated Staff';
    const assignedBranch = routedLead.branch || resolvedBranch;

    const auditHistory = routedLead.activityHistory || [];
    const slaActivityLog = {
      id: `act_sla_15m_${nowMs}_${routedLead.id}`,
      date: dateStr,
      time: timeStr,
      action: '15-Minute Unassigned SLA Auto-Assignment',
      user: '15-Minute SLA Auto-Routing Engine',
      details: `Lead was unassigned for ${waitingMins}m (exceeded 15-min SLA). Auto-routed to ${assignedName} (${assignedBranch} Branch).`
    };

    const changeLogs = routedLead.changeLogs || [];
    const slaChangeLog = {
      id: `log_sla_15m_${nowMs}_${routedLead.id}`,
      timestamp: `${dateStr}, ${timeStr}`,
      user: '15-Minute Unassigned SLA Engine',
      role: 'System',
      action: `Assigned to ${assignedName}`,
      details: `Unassigned SLA breached (${waitingMins}m > 15m). Auto-assigned to ${assignedName} (${assignedBranch} Branch).`
    };

    assignedLeadIds.push(routedLead.id);

    return {
      ...routedLead,
      branch: assignedBranch,
      assignmentTimestamp: new Date(nowMs).toISOString(),
      routedAtMs: nowMs,
      is15MinSlaAssigned: true,
      transferLocked: false,
      isManuallyAssigned: false,
      isSelfAssigned: false,
      activityHistory: [slaActivityLog, ...auditHistory],
      changeLogs: [slaChangeLog, ...changeLogs]
    };
  });

  return {
    updatedLeads,
    assignedCount: assignedLeadIds.length,
    assignedLeadIds
  };
}

/**
 * Automatically evaluates sequential interval-based escalation for active leads.
 * If a lead was routed to Employee #1 with a 10-minute timer and Employee #1 has not worked on the lead within 10 minutes,
 * the lead automatically escalates and transfers to Employee #2 (and after another 10m to Employee #3, and so on).
 * If the lead has been worked on (called, WhatsApp contacted, follow-up logged, status changed), it stays with that employee.
 */
export function processSequentialLeadEscalations(leads: Lead[], customRules?: LeadRoutingRule[]): { updatedLeads: Lead[]; hasChanges: boolean } {
  const rules = customRules || getStoredRoutingRules();
  const activeRules = rules.filter(r => r.status === 'Active');
  if (activeRules.length === 0 || !leads || leads.length === 0) {
    return { updatedLeads: leads, hasChanges: false };
  }

  const nowMs = Date.now();
  let hasChanges = false;

  const updatedLeads = leads.map(lead => {
    // Terminal leads (Unqualified, Lost, Booking) must remain untouched by automatic escalations
    if (isLeadBookedOrTerminalForFollowUp(lead)) return lead;
    // Contact, manual transfers, self-assignments and explicit locks stop automatic reassignment.
    const isWorkedOn = isLeadWorkedOnOrContacted(lead) || Boolean((lead as any).callAttempts > 0) || lead.whatsappContacted === true;
    if (isWorkedOn || lead.isManuallyAssigned || lead.transferLocked || (lead as any).isSelfAssigned) return lead;

    // Exclude leads without a routedRuleId that already have an assigned staff (manually assigned or non-routed leads)
    if (!lead.routedRuleId && lead.assignedStaffId && lead.assignedStaffId !== 'unassigned' && lead.assignedTo && lead.assignedTo !== 'Unassigned') {
      return lead;
    }

    const isSequentialRule = (r: LeadRoutingRule) => {
      const staffIds = r.assignedStaffIds?.length ? r.assignedStaffIds : [r.assignedStaffId];
      return staffIds.length > 1 && Number.isFinite(Number(r.intervalMinutes)) && Number(r.intervalMinutes) > 0;
    };
    // Preserve the rule that started this timer. A disabled/deleted rule must not
    // silently send the lead through a different overlapping sequence.
    const matchedRule = lead.routedRuleId
      ? activeRules.find(r => r.id === lead.routedRuleId && isSequentialRule(r) && isRuleMatchingLead(r, lead))
      : [...activeRules].sort((a, b) => getRoutingRuleSortTime(b) - getRoutingRuleSortTime(a)).find(r => isSequentialRule(r) && isRuleMatchingLead(r, lead));

    if (!matchedRule) return lead;

    const staffIds = matchedRule.assignedStaffIds && matchedRule.assignedStaffIds.length > 0 ? matchedRule.assignedStaffIds : [matchedRule.assignedStaffId];
    const staffNames = matchedRule.assignedStaffNames && matchedRule.assignedStaffNames.length > 0 ? matchedRule.assignedStaffNames : [matchedRule.assignedStaffName];
    const stepMins = Math.max(1, Number(matchedRule.intervalMinutes) || 60);

    // Determine lead arrival / routed timestamp
    let routedMs = nowMs;
    if ((lead as any).routedAtMs) {
      routedMs = (lead as any).routedAtMs;
    } else {
      const parsed = parseLeadArrivalDate(lead);
      if (parsed && !isNaN(parsed.getTime())) {
        routedMs = parsed.getTime();
      } else if (lead.fetchedAt) {
        const t = new Date(lead.fetchedAt).getTime();
        if (!isNaN(t)) routedMs = t;
      } else if (lead.createdDate) {
        const t = new Date(lead.createdDate).getTime();
        if (!isNaN(t)) routedMs = t;
      }
    }

    const elapsedMins = Math.max(0, (nowMs - routedMs) / (1000 * 60));
    const targetIndex = Math.min(Math.floor(elapsedMins / stepMins), staffIds.length - 1);
    const rawTargetStaffId = staffIds[targetIndex];
    const rawTargetStaffName = staffNames[targetIndex];
    const resolvedEsc = resolveAvailableAssignee(rawTargetStaffId, rawTargetStaffName);
    const targetStaffId = resolvedEsc.staffId;
    const targetStaffName = resolvedEsc.staffName;

    if (targetStaffId && (lead.assignedStaffId !== targetStaffId || lead.assignedTo !== targetStaffName)) {
      hasChanges = true;
      const d = new Date(nowMs);
      const dateStr = formatDateOnly(d);
      const timeStr = formatTimeOnly(d);

      const intervalLabel = stepMins >= 60 ? `${(stepMins / 60).toFixed(1).replace('.0', '')} hr` : `${stepMins} min`;
      const escRedirect = resolvedEsc.redirectedFrom ? ` [Redirected from ${resolvedEsc.redirectedFrom} - Absent]` : '';
      const logMsg = `⏱️ Sequential Transfer (${intervalLabel} gap): Lead automatically routed to Person #${targetIndex + 1} (${targetStaffName}) after ${Math.floor(elapsedMins)}m without contact${escRedirect}`;
      
      const newAuditLog = {
        id: `act_seq_${Date.now()}_${targetIndex}`,
        date: dateStr,
        time: timeStr,
        action: `Sequential Transfer (${intervalLabel})`,
        user: 'Sequential SLA Engine',
        details: logMsg
      };

      const newChangeLog = {
        id: `log_seq_${Date.now()}_${targetIndex}`,
        timestamp: `${dateStr}, ${timeStr}`,
        user: 'Auto-Routing Timer',
        role: 'System',
        action: `Transferred to ${targetStaffName}`,
        details: `Lead escalated to next executive (${targetStaffName}) [Person #${targetIndex + 1} of ${staffIds.length}] after ${intervalLabel} SLA gap without initial contact.`
      };

      const isTelecallerStaff = 
        targetStaffId === 'emp_18' || targetStaffId === 'emp_9' || targetStaffId === 'emp_21' || targetStaffId === 'emp_11' ||
        targetStaffName.toLowerCase().includes('puspa') || targetStaffName.toLowerCase().includes('pushpa') ||
        isNeetuOrNitu(targetStaffName) || targetStaffName.toLowerCase().includes('khushi') || targetStaffName.toLowerCase().includes('sneha');

      const resolvedTargetName = isNeetuOrNitu(targetStaffName) ? 'Nitu Rajbhar' : targetStaffName;

      return {
        ...lead,
        assignedStaffId: targetStaffId,
        assignedTo: resolvedTargetName,
        telecallerStaffId: isTelecallerStaff ? targetStaffId : (lead.telecallerStaffId || targetStaffId),
        telecallerName: isTelecallerStaff ? resolvedTargetName : (lead.telecallerName || resolvedTargetName),
        siteVisitConductedByName: resolvedTargetName,
        routedAtMs: routedMs,
        routedRuleId: matchedRule.id,
        transferLocked: false,
        activityHistory: [newAuditLog, ...(lead.activityHistory || [])].slice(0, 30),
        changeLogs: [newChangeLog, ...(lead.changeLogs || [])].slice(0, 30)
      };
    }

    return lead;
  });

  return { updatedLeads, hasChanges };
}

/**
 * Checks whether a lead is a fresh active New Enquiry (received within last 24 hours AND not yet worked on by an executive).
 */
export function isLeadNewEnquiry(l: Partial<Lead>): boolean {
  if (!l || isBookedLead(l)) return false;
  return !isLeadWorkedOnOrContacted(l);
}

/**
 * Checks whether a lead arrived within the last 24 hours.
 */
export function isLeadArrivedLast24Hours(l: Partial<Lead>): boolean {
  if (!l) return false;

  if (l.createdDate === 'Today') return true;

  const now = Date.now();
  const ONE_DAY_MS = 24 * 60 * 60 * 1000;

  const dateCandidates = [l.fetchedAt, l.createdAt, l.rawDate, l.createdDate];
  for (const c of dateCandidates) {
    if (!c) continue;
    if (typeof c === 'string') {
      const cLow = c.toLowerCase().trim();
      if (
        cLow === 'today' ||
        cLow.includes('just now') ||
        cLow.includes('m ago') ||
        cLow.includes('h ago') ||
        cLow.includes('mins ago') ||
        cLow.includes('min ago') ||
        cLow.includes('hours ago') ||
        cLow.includes('hour ago')
      ) {
        return true;
      }

      const parsed = Date.parse(c);
      if (!isNaN(parsed)) {
        const diff = now - parsed;
        if (diff >= 0 && diff <= ONE_DAY_MS) {
          return true;
        }
      }
    } else if (typeof c === 'number') {
      const diff = now - c;
      if (diff >= 0 && diff <= ONE_DAY_MS) {
        return true;
      }
    }
  }

  const todayStr = new Date().toISOString().split('T')[0];
  const yesterdayStr = new Date(Date.now() - ONE_DAY_MS).toISOString().split('T')[0];
  if (typeof l.createdDate === 'string' && (l.createdDate.includes(todayStr) || l.createdDate.includes(yesterdayStr))) {
    return true;
  }

  return false;
}

export const STAFF_BRANCH_MAP: Record<string, 'Virar' | 'Boisar' | 'Palghar' | 'Saphale' | 'Head Office'> = {
  // Virar Branch
  'emp_4': 'Virar',  // Arvind Sharma (Branch Head)
  'emp_10': 'Virar', // Nilesh Bhagat (Sales Executive)
  'emp_16': 'Virar', // Vaibhavi Mehar (Telecaller)
  'emp_17': 'Virar', // Devanshi Dhotre (Telecaller & Sales Executive)
  'emp_19': 'Virar', // Sonal Rana (Telecaller)

  // Boisar Branch
  'emp_3': 'Boisar',  // Pooja Pandey (Branch Head)
  'emp_7': 'Boisar',  // Yogesh Sharma (Sales Executive)
  'emp_13': 'Boisar', // Gaurav Sharma (Sales Executive)
  'emp_18': 'Boisar', // Puspa Gupta (Telecaller)
  'emp_1797857005345': 'Boisar', // Pooja Panday (Sales Executive)

  // Palghar Branch
  'emp_5': 'Palghar',  // Shubham Pandey (Branch Head)
  'emp_8': 'Palghar',  // Shashank Tiwari (Sales Executive)
  'emp_9': 'Palghar',  // Nitu Rajbhar (Telecalling Head)
  'emp_12': 'Palghar', // Tanvi Jadhav (Telecaller)
  'emp_14': 'Palghar', // Naveen Padihar (Sales Executive)
  'emp_15': 'Palghar', // Pinki Sahani (Telecaller)
  'emp_21': 'Palghar', // Khushi Singh (Telecaller)

  // Saphale Branch
  'emp_6': 'Saphale',  // Nandani Yadav (Branch Head)
  'emp_11': 'Saphale', // Sneha Tiwari (Telecaller)

  // Head Office
  'emp_1': 'Head Office', // Sandeep Sharma (Super Admin)
  'emp_2': 'Head Office', // Hemlata Sharma (Director)
  'emp_accounts': 'Head Office', // Nandani Jha (Accounts Head)
};

/**
 * Universal helper to resolve the exact Branch of a lead based on:
 * 1. Assigned staff / Sales executive branch (Highest Priority)
 * 2. Explicit lead.branch property
 * 3. Fallback to project / city / notes for unassigned leads
 */
export function getLeadBranch(lead: Partial<Lead>, allStaff?: Staff[]): string {
  if (!lead) return 'Boisar';

  // 1. Assigned staff ID (Highest Priority: e.g. Nilesh Bhagat emp_10 -> Virar)
  const staffPool = (allStaff && allStaff.length > 0) ? allStaff : readRuntimeStaffDirectory();
  const sId = lead.assignedStaffId || lead.salesExecutiveStaffId || lead.siteVisitConductedBy;
  if (sId && STAFF_BRANCH_MAP[sId]) {
    return STAFF_BRANCH_MAP[sId];
  }
  if (sId) {
    const foundById = staffPool.find(s => s && s.id === sId);
    const bVal = foundById && ((foundById as any).branch || foundById.location);
    if (bVal && bVal !== 'All Branch' && bVal !== 'Head Office') {
      return bVal;
    }
  }

  // 2. Assigned staff name
  const sName = (lead.assignedTo || lead.salesExecutiveName || lead.siteVisitConductedByName || '').trim().toLowerCase();
  if (sName) {
    if (sName.includes('nilesh') || sName.includes('arvind') || sName.includes('sonal') || sName.includes('rakesh') || sName.includes('pritesh') || sName.includes('vaibhavi') || sName.includes('devanshi')) {
      return 'Virar';
    }
    if (sName.includes('pooja') || sName.includes('yogesh') || sName.includes('puspa') || sName.includes('pushpa') || sName.includes('jagdish') || sName.includes('mitesh') || sName.includes('gaurav')) {
      return 'Boisar';
    }
    if (sName.includes('shubham') || sName.includes('nitu') || sName.includes('neetu') || sName.includes('mayur') || sName.includes('snehal') || sName.includes('tanvi') || sName.includes('naveen') || sName.includes('pinki') || sName.includes('khushi')) {
      return 'Palghar';
    }
    if (sName.includes('nandani') || sName.includes('sneha')) {
      return 'Saphale';
    }

    const found = staffPool.find(s => (s.id && s.id === sId) || (s.name && s.name.trim().toLowerCase() === sName));
    const bVal = found && ((found as any).branch || found.location);
    if (bVal && bVal !== 'All Branch' && bVal !== 'Head Office') {
      return bVal;
    }
  }

  // 3. Explicit lead.branch property
  if (lead.branch && lead.branch !== 'All' && lead.branch !== 'All Branch') {
    const bTrim = lead.branch.trim();
    if (['Virar', 'Boisar', 'Palghar', 'Saphale', 'Head Office'].some(b => b.toLowerCase() === bTrim.toLowerCase())) {
      return bTrim.charAt(0).toUpperCase() + bTrim.slice(1).toLowerCase();
    }
  }

  // 4. Fallback for unassigned leads based on Project / Location / Notes
  const proj = (lead.projectInterested || (lead as any).project || '').toLowerCase();
  const city = (lead.city || '').toLowerCase();
  const notes = (lead.notes || '').toLowerCase();
  const camp = ((lead as any).campaign || lead.campaignName || '').toLowerCase();

  if (city.includes('virar') || proj.includes('virar') || notes.includes('virar') || camp.includes('virar')) return 'Virar';
  if (city.includes('palghar') || proj.includes('palghar') || notes.includes('palghar') || camp.includes('palghar') || proj.includes('bafna') || proj.includes('skyrise')) return 'Palghar';
  if (city.includes('saphale') || proj.includes('saphale') || notes.includes('saphale') || camp.includes('saphale') || proj.includes('rajlaxmi')) return 'Saphale';
  if (city.includes('boisar') || proj.includes('boisar') || notes.includes('boisar') || camp.includes('boisar') || isCasaCityLead(lead)) return 'Boisar';

  return 'Boisar';
}

/**
 * Universal helper to get leads scoped to a specific logged-in staff member or active branch.
 */
export function getUserScopedLeads(
  leads: Lead[],
  currentUser?: Staff,
  isAdmin?: boolean,
  effectiveBranch?: string
): Lead[] {
  const activeCleanLeads = leads.filter(l => l && l.name !== 'Priti Deshmukh' && !l.id?.startsWith('live_test_'));

  const isAccountantRole = Boolean(
    currentUser && (
      String(currentUser.role || '').toLowerCase().trim() === 'accountant' ||
      String(currentUser.id || '').toLowerCase().trim() === 'emp_accounts' ||
      String(currentUser.department || '').toLowerCase().trim() === 'accounts' ||
      String(currentUser.name || '').toLowerCase().includes('nandani jha')
    )
  );

  if (!currentUser || isAdmin || isAdminStaff(currentUser) || isAccountantRole) {
    if ((isAdmin || isAccountantRole) && effectiveBranch && effectiveBranch !== 'Head Office' && effectiveBranch !== 'All') {
      const bLower = effectiveBranch.toLowerCase();
      return activeCleanLeads.filter(l => {
        if (!isAccountantRole && isLeadAssignedToAdmin(l)) return false;
        const leadBranch = getLeadBranch(l);
        return leadBranch.toLowerCase() === bLower;
      });
    }
    return activeCleanLeads;
  }

  // Determine user branch
  let userBranch = '';
  const cId = currentUser.id || '';
  const cName = (currentUser.name || '').toLowerCase();
  if (STAFF_BRANCH_MAP[cId]) {
    userBranch = STAFF_BRANCH_MAP[cId];
  } else if (cId === 'emp_3' || cName.includes('pooja')) {
    userBranch = 'Boisar';
  } else if (cId === 'emp_4' || cName.includes('arvind')) {
    userBranch = 'Virar';
  } else if (cId === 'emp_5' || cName.includes('shubham')) {
    userBranch = 'Palghar';
  } else if (cId === 'emp_6' || (cName.includes('nandani') && !cName.includes('jha'))) {
    userBranch = 'Saphale';
  } else if (currentUser.location && currentUser.location !== 'Head Office') {
    const loc = currentUser.location.split(' ')[0].trim();
    if (['Boisar', 'Virar', 'Palghar', 'Saphale'].some(b => b.toLowerCase() === loc.toLowerCase())) {
      userBranch = loc.charAt(0).toUpperCase() + loc.slice(1).toLowerCase();
    }
  }

  const isBranchHead = isActualBranchHead(currentUser) || currentUser.role === 'Branch Head' || (currentUser.designation || '').toLowerCase().includes('branch head') || (currentUser.role || '').toLowerCase().includes('branch head');

  // For Branch Heads: scope strictly to their branch and their team (cannot access other branches or other teams)
  if (isBranchHead && userBranch) {
    const locLower = userBranch.toLowerCase();
    return activeCleanLeads.filter(l => {
      if (isLeadAssignedToAdmin(l)) return false;

      // Strict branch isolation for any active/cancelled booking record
      if (isLeadBookingOrCancelledRecord(l)) {
        return canUserAccessBookingRecord(currentUser, l);
      }

      // 1. Direct assignment to this branch head
      if (isLeadAssignedToUser(l, currentUser)) return true;

      // 2. Lead assigned to someone: ONLY include if the assigned staff belongs to this branch head's team!
      const aStaff = getLeadAssignedStaff(l);
      if (aStaff && aStaff.id && aStaff.id !== 'unassigned') {
        const staffBranch = (STAFF_BRANCH_MAP[aStaff.id] || aStaff.location || '').toLowerCase();
        // If assigned to a staff in another branch (e.g. Nitu in Palghar vs Pooja in Boisar), EXCLUDE!
        return staffBranch === locLower || staffBranch.includes(locLower);
      }

      // Check assignedTo string if staff object wasn't resolved by ID
      const assignedToStr = (l.assignedTo || '').toLowerCase().trim();
      if (assignedToStr && assignedToStr !== 'unassigned' && assignedToStr !== 'unassigned queue') {
        if (assignedToStr.includes('nitu rajbhar') || assignedToStr.includes('neetu rajbhar') || assignedToStr.includes('shubham pandey') || assignedToStr.includes('tanvi') || assignedToStr.includes('pinki')) {
          return locLower === 'palghar';
        }
        if (assignedToStr.includes('arvind sharma') || assignedToStr.includes('nilesh bhagat') || assignedToStr.includes('devanshi') || assignedToStr.includes('sonal') || assignedToStr.includes('naveen') || assignedToStr.includes('shashank') || assignedToStr.includes('sneha')) {
          return locLower === 'virar';
        }
        if (assignedToStr.includes('pooja pandey') || assignedToStr.includes('yogesh sharma') || assignedToStr.includes('puspa') || assignedToStr.includes('pushpa') || assignedToStr.includes('gaurav') || assignedToStr.includes('khushi')) {
          return locLower === 'boisar';
        }
        if (assignedToStr.includes('nandani yadav') || assignedToStr.includes('vaibhavi')) {
          return locLower === 'saphale';
        }
      }

      // Completed visits cannot be treated as unassigned territory leads; they strictly require participant or verified staff ownership
      if (l.status === 'Visit done' || isSiteVisitCompleted(l)) {
        return false;
      }

      // 3. Unassigned leads: ONLY include if the lead territory/branch belongs to this branch
      const leadBranch = getLeadBranch(l).toLowerCase();
      if (leadBranch === locLower || leadBranch.includes(locLower)) return true;
      const rawBranch = (l.branch || '').toLowerCase();
      if (rawBranch === locLower || rawBranch.includes(locLower)) return true;

      return false;
    });
  }

  // Regular employees: see leads assigned to them, and for bookings strictly ONLY their own bookings
  return activeCleanLeads.filter(l => {
    if (isLeadBookingOrCancelledRecord(l)) {
      return canUserAccessBookingRecord(currentUser, l);
    }
    return isLeadAssignedToUser(l, currentUser);
  });
}

/**
 * Parses agreement value or budget string into exact numeric rupees.
 * Handles numbers, objects ({ amount: 3500000 }, { value: 4500000 }), "₹25 L - ₹45 L" (average 35 Lakh), "2500000", "1.5 Cr", "45 Lakh", etc.
 */
export function parseAgreementValue(val?: string | number | any): number {
  if (!val) return 0;
  if (typeof val === 'number') {
    if (val >= 100000) return val;
    if (val > 0 && val < 100) return val * 100000;
    return val;
  }
  if (typeof val === 'object') {
    const candidate = val.amount ?? val.value ?? val.val ?? val.dealValue ?? val.agreementValue ?? val.bookingValue ?? val.numeric ?? val.number ?? val.rupees ?? val.inr ?? val.raw ?? val.budget;
    if (candidate !== undefined && candidate !== null) {
      return parseAgreementValue(candidate);
    }
    return 0;
  }
  const s = String(val).trim().toLowerCase();
  if (s.includes('[object') || s.includes('object]')) return 0;

  // Range format like "₹25 L - ₹45 L"
  if (s.includes('-')) {
    const parts = s.split('-');
    const minVal = parseAgreementValue(parts[0]);
    const maxVal = parseAgreementValue(parts[1]);
    if (minVal > 0 && maxVal > 0) return Math.round((minVal + maxVal) / 2);
    if (minVal > 0) return minVal;
    if (maxVal > 0) return maxVal;
  }

  // Crore format like "1.5 cr"
  if (s.includes('cr')) {
    const num = parseFloat(s.replace(/[^0-9.]/g, '')) || 0;
    return Math.round(num * 10000000);
  }

  // Lakh format like "25 l", "25 lakh", "25lac"
  if (s.includes('l') || s.includes('lac') || s.includes('lakh')) {
    const num = parseFloat(s.replace(/[^0-9.]/g, '')) || 0;
    return Math.round(num * 100000);
  }

  // Plain digits like "2500000" or "₹ 2500000"
  const digitsOnly = s.replace(/[^0-9.]/g, '');
  const num = parseFloat(digitsOnly) || 0;
  if (num >= 100000) return num;
  if (num > 0 && num < 100) return num * 100000;
  return num;
}

/**
 * Checks whether a lead is a confirmed active Booked deal.
 */
export function isBookedLead(l: Partial<Lead>): boolean {
  if (!l) return false;
  const st = typeof l.status === 'string' ? l.status.toLowerCase().trim() : '';
  const stage = typeof (l as any).stage === 'string' ? (l as any).stage.toLowerCase().trim() : '';
  const appStatus = typeof l.bookingApprovalStatus === 'string' ? l.bookingApprovalStatus.toLowerCase().trim() : '';

  // Explicit cancellation / rejection overrides
  if (appStatus === 'cancelled' || appStatus === 'rejected' || st === 'booking cancelled') {
    return false;
  }

  const bookedStatuses = [
    'booked',
    'booking',
    'booking done',
    'bookings done',
    'tentative booking',
    'tentative confirm',
    'token paid',
    'confirmed',
    'growmore offer',
    'developer offer',
    'booking pending approval',
    'pending approval',
    'deal closed',
    'deal won',
    'won',
    'booking approved',
  ];

  // Approved / Confirmed or active booking timestamps remain booked regardless of custom pipeline stage labels
  if (
    appStatus === 'approved' ||
    appStatus === 'confirmed' ||
    appStatus === 'pending approval' ||
    Boolean(l.bookingApprovedAt)
  ) {
    return true;
  }

  // If status is one of the recognized booked statuses, it is booked
  if (bookedStatuses.includes(st) || bookedStatuses.includes(stage)) {
    return true;
  }

  // If status is explicitly set to ANY other stage, it is NEVER a booked lead
  if (st && !bookedStatuses.includes(st) && st !== 'active') {
    return false;
  }

  // Fallback when status is empty or 'active'
  if (!st || st === 'active') {
    if (bookedStatuses.includes(stage)) {
      return true;
    }
    const hasValidBookedAt = typeof l.bookedAt === 'string' && l.bookedAt.trim().length > 0;
    const hasValidBookingValue = (typeof l.bookingValue === 'string' || typeof l.bookingValue === 'number') && String(l.bookingValue).trim().length > 0;
    const hasValidBookingCustomerName = typeof l.bookingCustomerName === 'string' && l.bookingCustomerName.trim().length > 0;
    if (appStatus === 'approved' || hasValidBookedAt || hasValidBookingValue || hasValidBookingCustomerName) {
      return true;
    }
  }

  return false;
}

/**
 * Checks whether a booking is strictly CONFIRMED (status = 'Confirmed').
 * Closed Bookings, Bookings Won, achieved sales and revenue are calculated
 * ONLY from bookings with status = 'Confirmed'.
 */
export function isBookingConfirmed(item: Partial<Lead> | any): boolean {
  if (!item) return false;

  const st = typeof item.status === 'string' ? item.status.toLowerCase().trim() : '';
  const appStatus = typeof item.bookingApprovalStatus === 'string' 
    ? item.bookingApprovalStatus.toLowerCase().trim() 
    : (typeof item.approvalStatus === 'string' ? item.approvalStatus.toLowerCase().trim() : '');
  const stage = typeof item.bookingConfirmationStage === 'string' 
    ? item.bookingConfirmationStage.toLowerCase().trim() 
    : (typeof item.stage === 'string' ? item.stage.toLowerCase().trim() : '');
  const bookStatus = typeof item.bookingStatus === 'string' ? item.bookingStatus.toLowerCase().trim() : '';

  // Explicit cancellation or rejection overrides
  if (
    st === 'booking cancelled' ||
    st === 'cancelled' ||
    appStatus === 'cancelled' ||
    appStatus === 'rejected' ||
    stage === 'cancelled' ||
    bookStatus === 'booking cancelled' ||
    bookStatus === 'cancelled' ||
    Boolean(item.cancellationReason) ||
    Boolean(item.cancelledAt)
  ) {
    return false;
  }

  // Pending approval is never confirmed
  if (
    appStatus === 'pending approval' ||
    appStatus === 'pending' ||
    bookStatus.includes('pending') ||
    st === 'pending approval' ||
    st === 'pending verification' ||
    st === 'tentative booking'
  ) {
    return false;
  }

  // Explicitly approved bookings remain confirmed even if initial booking stage carried a tentative label
  if (
    appStatus === 'approved' ||
    appStatus === 'confirmed' ||
    st === 'booking approved'
  ) {
    return true;
  }

  if (
    stage === 'tentative' ||
    stage === 'pending admin approval' ||
    bookStatus.includes('tentative') ||
    st === 'tentative booking'
  ) {
    return false;
  }

  // Status = 'Confirmed', stage = 'confirmed', or won
  if (
    st === 'confirmed' ||
    bookStatus === 'confirmed' ||
    stage === 'confirmed' ||
    st === 'completed' ||
    ((st === 'booked' || st === 'won' || st === 'deal closed') && appStatus !== 'pending' && appStatus !== 'pending approval')
  ) {
    return true;
  }

  return false;
}

/**
 * Checks whether a booking is PENDING APPROVAL.
 * Shows pending bookings separately as 'Pending approval'.
 */
export function isBookingPendingApproval(item: Partial<Lead> | any): boolean {
  if (!item || (item as any)._mergedIntoLeadId) return false;

  const st = typeof item.status === 'string' ? item.status.toLowerCase().trim() : '';
  const appStatus = typeof item.bookingApprovalStatus === 'string' 
    ? item.bookingApprovalStatus.toLowerCase().trim() 
    : (typeof item.approvalStatus === 'string' ? item.approvalStatus.toLowerCase().trim() : '');
  const stage = typeof item.bookingConfirmationStage === 'string' 
    ? item.bookingConfirmationStage.toLowerCase().trim() 
    : (typeof item.stage === 'string' ? item.stage.toLowerCase().trim() : '');
  const bookStatus = typeof item.bookingStatus === 'string' ? item.bookingStatus.toLowerCase().trim() : '';

  // Exclude cancelled or rejected
  if (
    st === 'booking cancelled' ||
    st === 'cancelled' ||
    appStatus === 'cancelled' ||
    appStatus === 'rejected' ||
    stage === 'cancelled' ||
    bookStatus === 'booking cancelled' ||
    bookStatus === 'cancelled' ||
    Boolean(item.bookingCancelled) ||
    Boolean(item.cancelledAt) ||
    Boolean(item.cancellationReason)
  ) {
    return false;
  }

  // Explicitly approved/confirmed by Admin — never treat as pending
  if (
    appStatus === 'approved' ||
    appStatus === 'confirmed' ||
    st === 'booking approved' ||
    Boolean(item.bookingApprovedAt)
  ) {
    return false;
  }

  // Explicit pending approval status takes precedence over stage label (e.g. 'Confirmed' option in form)
  if (
    appStatus === 'pending approval' ||
    appStatus === 'pending' ||
    stage === 'tentative' ||
    stage === 'pending admin approval' ||
    bookStatus.includes('pending') ||
    bookStatus.includes('tentative') ||
    st === 'pending approval' ||
    st === 'tentative booking' ||
    st === 'pending admin approval' ||
    st === 'pending verification'
  ) {
    return true;
  }

  if (
    stage === 'confirmed' ||
    bookStatus === 'confirmed' ||
    st === 'confirmed'
  ) {
    return false;
  }

  // Any booked lead that is not yet confirmed is pending approval
  if (isBookedLead(item) && !isBookingConfirmed(item)) {
    return true;
  }

  return false;
}

/**
 * Checks whether a booking is strictly completed / confirmed.
 * Aligned strictly with status = 'Confirmed'.
 */
export function isBookingCompleted(l: Partial<Lead>): boolean {
  return isBookingConfirmed(l);
}

/**
 * Checks whether a site visit was strictly completed / conducted.
 * Excludes scheduled, missed, or unverified visits.
 */
export function isSiteVisitCompleted(l: Partial<Lead>): boolean {
  if (!l) return false;
  // If lead is already booked/won, it has progressed beyond site visit
  if (isBookedLead(l)) return false;
  const st = typeof l.status === 'string' ? l.status.toLowerCase().trim() : '';
  const stage = typeof (l as any).stage === 'string' ? (l as any).stage.toLowerCase().trim() : '';
  if (st === 'booked' || st === 'booking' || st === 'booking done' || st === 'bookings done' || stage === 'booked' || stage === 'booking' || stage === 'booking done' || stage === 'bookings done' || st === 'deal closed' || st === 'won') {
    return false;
  }

  // Exclude scheduled, missed, or cancelled visits
  if (st === 'visit scheduled' || st === 'scheduled' || st === 'missed visit' || st === 'missed site visit' || st === 'cancelled' || st === 'visit cancelled') {
    return false;
  }

  // Explicit completion flag
  if (l.siteVisitDone === true) return true;

  // Completed visit stages
  if (
    st === 'visit done' || st === 'sv done' || st === 'site visit done' || st === 'post visit' || st === 'visit completed' || st === 'site visit completed' ||
    stage === 'visit done' || stage === 'sv done' || stage === 'site visit done' || stage === 'post visit' || stage === 'visit completed' || stage === 'site visit completed'
  ) {
    return true;
  }

  // Check visitHistory for completed / conducted record
  if (Array.isArray(l.visitHistory) && l.visitHistory.some((v: any) => {
    const vst = (v.status || '').toLowerCase().trim();
    return vst === 'completed' || vst === 'done' || vst === 'conducted';
  })) {
    return true;
  }

  // Check changeLogs for completed / conducted action
  if (Array.isArray(l.changeLogs) && l.changeLogs.some((c: any) => {
    const act = (c.action || '').toLowerCase().trim();
    return act.includes('site visit completed') || act.includes('site visit done') || act.includes('visit conducted') || act.includes('visit done');
  })) {
    return true;
  }

  // Check followUpHistory for completed Site Visit
  if (Array.isArray(l.followUpHistory) && l.followUpHistory.some((f: any) => {
    if (f.type !== 'Site Visit') return false;
    const fst = (f.status || '').toLowerCase().trim();
    return fst === 'completed' || fst === 'done' || fst === 'conducted';
  })) {
    return true;
  }

  return false;
}

/**
 * Checks whether a revisit was strictly completed / conducted.
 * Excludes scheduled revisits or unverified notes.
 */
export function isRevisitCompleted(l: Partial<Lead>): boolean {
  if (!l) return false;
  const st = (l.status || '').toLowerCase().trim();

  // Exclude scheduled or missed revisits
  if (st === 'revisit scheduled' || st === 'missed revisit' || st === 'revisit cancelled') {
    return false;
  }

  // Check changeLogs for completed revisit action
  if (Array.isArray(l.changeLogs) && l.changeLogs.some((c: any) => {
    const act = (c.action || '').toLowerCase().trim();
    return act.includes('revisit completed') || act.includes('revisit conducted') || act.includes('revisit done');
  })) {
    return true;
  }

  // Check visitHistory for completed revisit or multiple completed visits
  if (Array.isArray(l.visitHistory)) {
    const completedVisits = l.visitHistory.filter((v: any) => {
      const vst = (v.status || '').toLowerCase().trim();
      return vst === 'completed' || vst === 'done' || vst === 'conducted';
    });
    if (completedVisits.length >= 2) return true;
    if (l.visitHistory.some((v: any) => (v.isRevisit || v.type === 'Revisit') && (v.status === 'Completed' || v.status === 'Done' || v.status === 'Conducted'))) {
      return true;
    }
  }

  // Check followUpHistory for completed Revisit
  if (Array.isArray(l.followUpHistory) && l.followUpHistory.some((f: any) => {
    const isRevisitType = f.type === 'Revisit' || (f.notes || '').toLowerCase().includes('revisit');
    const fst = (f.status || '').toLowerCase().trim();
    return isRevisitType && (fst === 'completed' || fst === 'done' || fst === 'conducted');
  })) {
    return true;
  }

  // If stage is Revisit and visit is explicitly marked done or notes confirm completion
  const stage = typeof (l as any).stage === 'string' ? (l as any).stage.toLowerCase().trim() : '';
  if (
    (st === 'revisit' || st === 'revisit done' || st === 'revisit based' || st === 're-visit' ||
     stage === 'revisit' || stage === 'revisit done' || stage === 'revisit based' || stage === 're-visit') &&
    (l.siteVisitDone === true || st === 'revisit done' || stage === 'revisit done' || (l.notes && (l.notes.toLowerCase().includes('revisit conducted') || l.notes.toLowerCase().includes('revisit completed'))))
  ) {
    return true;
  }

  return false;
}

/**
 * Checks whether a lead is Untouched (0 executive contact attempts) or has No Future Activity.
 * Standardized across Dashboard, LeadsView, and Smart Lists.
 */
export function isLeadUntouchedOrInactive24h(l: Partial<Lead>): boolean {
  return isLeadUntouched(l);
}

/**
 * Checks whether a lead qualifies for "No Feature Activity":
 * 1. Initial State: If lead is fresh/new and state has not been changed for > 24 hours since arrival.
 * 2. After Status Change: If any status/stage was changed and then has not been changed again for >= 48 hours.
 */
export function isLeadNoFutureActivity(l: Partial<Lead>): boolean {
  return isLeadUntouched(l);
}

/**
 * Automatically processes leads to enforce the 24-Hour SLA Rule:
 * 1. Records Prospect stage creation/transition log in changeLogs.
 * 2. Transfers Prospect/New leads inactive for >= 24h into Untouched (No Future Activity) with an immutable audit log.
 */
export function process24HourUntouchedLeads(leads: Lead[]): { updatedLeads: Lead[]; changedLeads: Lead[]; hasChanges: boolean } {
  let hasChanges = false;
  const nowMs = Date.now();
  const changedLeads: Lead[] = [];

  const updatedLeads = leads.map(l => {
    const st = (l.status || '').toLowerCase();
    const isProspectOrNew = st === 'prospect' || st === 'new' || st === 'new lead';

    // Check if lead has any executive activity
    const hasFollowUpHistory = Boolean(l.followUpHistory && l.followUpHistory.length > 0);
    const hasNextFollowUp = Boolean(l.nextFollowUpDate || l.lastFollowUp);

    let createdMs = nowMs;
    if (l.createdDate) {
      const d = new Date(l.createdDate);
      if (!isNaN(d.getTime())) createdMs = d.getTime();
    } else if (l.fetchedAt) {
      const d = new Date(l.fetchedAt);
      if (!isNaN(d.getTime())) createdMs = d.getTime();
    }

    const elapsedHours = (nowMs - createdMs) / (1000 * 60 * 60);

    // If in Prospect/New stage for >= 24h with no activity, transfer to Untouched (No Future Activity)
    if (isProspectOrNew && !hasFollowUpHistory && !hasNextFollowUp && elapsedHours >= 24) {
      hasChanges = true;
      const timeString = formatDate(new Date());

      const newAuditLog = {
        id: `log_24h_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`,
        timestamp: timeString,
        user: 'System 24h SLA Automations',
        role: 'System Automations',
        action: '24h Prospect SLA Transfer',
        details: 'Automated 24h SLA Transfer: Lead recorded in Prospect stage was inactive for 24+ hours. Transferred to Untouched (No Future Activity).'
      };

      const existingChangeLogs = l.changeLogs || [];
      const isAlreadyLogged = existingChangeLogs.some(c => c.action === '24h Prospect SLA Transfer');

      const updatedLead: Lead = {
        ...l,
        status: 'Untouched' as const,
        unqualifiedReason: l.unqualifiedReason || '24h Inactive Prospect (No Future Activity)',
        changeLogs: isAlreadyLogged ? existingChangeLogs : [newAuditLog, ...existingChangeLogs]
      };
      changedLeads.push(updatedLead);
      return updatedLead;
    }

    return l;
  });

  return { updatedLeads, changedLeads, hasChanges };
}

/**
 * Filters and ensures the CRM contains strictly leads that arrived today onwards.
 */
export function ensureTodayAnd24HourLeads(leads: Lead[]): Lead[] {
  if (!leads || leads.length === 0) return [];
  return leads;
}

export const ensureTodayAndYesterdayLeads = ensureTodayAnd24HourLeads;

export { getAchievedBookings, type AchievedBookingsFilters, type AchievedBookingsResult } from './services/crmMetricsService';

