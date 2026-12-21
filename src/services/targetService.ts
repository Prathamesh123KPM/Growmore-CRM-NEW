import { BranchTargetConfig, DEFAULT_BRANCH_TARGETS } from '../components/BranchesView';
import { Staff } from '../types';
import { getStoredStaffList, updateStoredStaff } from '../data';
import { isStaffDeleted } from '../utils/deletedRecords';

function shouldSkipCloudTargetSync(): boolean {
  return Boolean((globalThis as any).__DISABLE_CLOUD_SYNC__);
}

export const TARGETS_STORAGE_KEY = 'boss_crm_branch_targets_v3_fixed';
export const BRANCH_TARGETS_META_KEY = 'boss_crm_branch_targets_meta_v1';
export const EMPLOYEE_TARGETS_STORAGE_KEY = 'boss_crm_employee_targets_v1';
export const EMPLOYEE_TARGETS_META_KEY = 'boss_crm_employee_targets_meta_v1';

function readMetaTimestamp(metaKey: string): number {
  if (typeof window === 'undefined' || !window.localStorage) return 0;
  try {
    const raw = window.localStorage.getItem(metaKey);
    if (!raw) return 0;
    const parsed = JSON.parse(raw);
    const ts = Number(parsed?.updatedAt);
    return Number.isFinite(ts) ? ts : 0;
  } catch {
    return 0;
  }
}

function writeMetaTimestamp(metaKey: string, ts: number): void {
  if (typeof window === 'undefined' || !window.localStorage) return;
  try {
    window.localStorage.setItem(metaKey, JSON.stringify({ updatedAt: ts }));
  } catch {}
}

// BroadcastChannel for instant cross-tab live synchronization on same machine
let targetBroadcastChannel: BroadcastChannel | null = null;
try {
  if (typeof window !== 'undefined' && 'BroadcastChannel' in window) {
    targetBroadcastChannel = new BroadcastChannel('growmore_crm_targets_sync');
    if (targetBroadcastChannel && typeof (targetBroadcastChannel as any).unref === 'function') {
      (targetBroadcastChannel as any).unref();
    }
  }
} catch (e) { }

// ── 1. BRANCH TARGET STORAGE & SUBSCRIPTIONS (ISOLATED) ──

/**
 * Check if a staff member is an accountant or non-sales staff with no targets.
 */
export function isAccountStaff(staff: Staff | { role?: string; department?: string; designation?: string; id?: string; name?: string } | null | undefined): boolean {
  if (!staff) return false;
  const role = (staff.role || '').toLowerCase();
  const dept = (staff.department || '').toLowerCase();
  const desig = (staff.designation || '').toLowerCase();
  const id = (staff.id || '').toLowerCase();
  const name = (staff.name || '').toLowerCase();

  return (
    role === 'accountant' ||
    role.includes('account') ||
    dept.includes('account') ||
    dept.includes('finance') ||
    desig.includes('account') ||
    id === 'emp_accounts' ||
    name.includes('nandani jha')
  );
}

export interface EmployeeTargetConfig {
  staffId: string;
  staffName: string;
  targetMonth?: string;
  salesTarget: number;
  revenueTarget: number;
  bookingUnitsTarget: number;
  siteVisitsTarget: number;
  callsTargetPerDay?: number;
  cashCollectionsTarget?: number;
}

export const DEFAULT_EMPLOYEE_TARGETS: Record<string, Partial<EmployeeTargetConfig>> = {
  emp_1: { revenueTarget: 50000000, bookingUnitsTarget: 12, siteVisitsTarget: 30, callsTargetPerDay: 50 }, // Sandeep Sharma
  emp_2: { revenueTarget: 35000000, bookingUnitsTarget: 8, siteVisitsTarget: 25, callsTargetPerDay: 40 }, // Hemlata Sharma
  emp_3: { revenueTarget: 25000000, bookingUnitsTarget: 6, siteVisitsTarget: 20, callsTargetPerDay: 45 }, // Pooja Pandey (Boisar Head)
  emp_4: { revenueTarget: 25000000, bookingUnitsTarget: 6, siteVisitsTarget: 20, callsTargetPerDay: 45 }, // Arvind Sharma (Virar Head)
  emp_5: { revenueTarget: 25000000, bookingUnitsTarget: 6, siteVisitsTarget: 20, callsTargetPerDay: 45 }, // Shubham Pandey (Palghar Head)
  emp_6: { revenueTarget: 25000000, bookingUnitsTarget: 6, siteVisitsTarget: 20, callsTargetPerDay: 45 }, // Nandani Yadav (Saphale Head)
  emp_7: { revenueTarget: 25000000, bookingUnitsTarget: 6, siteVisitsTarget: 20, callsTargetPerDay: 45 }, // Yogesh Sharma (Sales Head)
  emp_8: { revenueTarget: 15000000, bookingUnitsTarget: 4, siteVisitsTarget: 15, callsTargetPerDay: 40 }, // Shashank Tiwari
  emp_9: { revenueTarget: 15000000, bookingUnitsTarget: 4, siteVisitsTarget: 15, callsTargetPerDay: 40 }, // Nitu Rajbhar
  emp_10: { revenueTarget: 15000000, bookingUnitsTarget: 4, siteVisitsTarget: 15, callsTargetPerDay: 40 }, // Nilesh Bhagat
  emp_11: { revenueTarget: 15000000, bookingUnitsTarget: 4, siteVisitsTarget: 15, callsTargetPerDay: 40 }, // Sneha Tiwari
  emp_12: { revenueTarget: 15000000, bookingUnitsTarget: 4, siteVisitsTarget: 15, callsTargetPerDay: 40 }, // Tanvi Jadhav
  emp_13: { revenueTarget: 15000000, bookingUnitsTarget: 4, siteVisitsTarget: 15, callsTargetPerDay: 40 }, // Gaurav Sharma
  emp_14: { revenueTarget: 15000000, bookingUnitsTarget: 4, siteVisitsTarget: 15, callsTargetPerDay: 40 }, // Naveen Padihar
  emp_15: { revenueTarget: 15000000, bookingUnitsTarget: 4, siteVisitsTarget: 15, callsTargetPerDay: 40 }, // Pinki Sahani
  emp_16: { revenueTarget: 15000000, bookingUnitsTarget: 4, siteVisitsTarget: 15, callsTargetPerDay: 40 }, // Vaibhavi Mehar
  emp_17: { revenueTarget: 15000000, bookingUnitsTarget: 4, siteVisitsTarget: 15, callsTargetPerDay: 40 }, // Devanshi Dhotre
  emp_18: { revenueTarget: 15000000, bookingUnitsTarget: 4, siteVisitsTarget: 15, callsTargetPerDay: 40 }, // Puspa Gupta
  emp_19: { revenueTarget: 15000000, bookingUnitsTarget: 4, siteVisitsTarget: 15, callsTargetPerDay: 40 }, // Sonal Rana
  emp_accounts: { revenueTarget: 0, salesTarget: 0, bookingUnitsTarget: 0, siteVisitsTarget: 0, callsTargetPerDay: 0, cashCollectionsTarget: 0 },
};

/**
 * Get all current branch targets with defaults guaranteed for all 4 branches (Total: ₹15.00 Cr).
 * Sanitizes to ensure employee IDs or personal targets never pollute branch records.
 */
export function getStoredBranchTargets(): Record<string, BranchTargetConfig> {
  if (typeof window === 'undefined') return DEFAULT_BRANCH_TARGETS;
  try {
    const saved = localStorage.getItem(TARGETS_STORAGE_KEY) || localStorage.getItem('boss_crm_branch_targets_v2') || localStorage.getItem('growmore_branch_targets_v1');
    if (saved) {
      const parsed = JSON.parse(saved);
      // Clean up any accidental employee keys that might have slipped into branch targets
      const cleanBranchMap: Record<string, BranchTargetConfig> = {};
      for (const [key, val] of Object.entries(parsed)) {
        if (!key.startsWith('emp_') && !key.includes('_') && typeof val === 'object' && val !== null) {
          cleanBranchMap[key] = val as BranchTargetConfig;
        }
      }
      return {
        ...DEFAULT_BRANCH_TARGETS,
        ...cleanBranchMap
      };
    }
  } catch (err) { }
  return DEFAULT_BRANCH_TARGETS;
}

/**
 * Save updated branch targets locally, broadcast cross-tab, AND sync to Firebase Cloud Firestore.
 * Does NOT alter employee targets.
 */
export function saveStoredBranchTargets(updatedMap: Record<string, BranchTargetConfig>): void {
  if (typeof window === 'undefined') return;
  try {
    // Filter to ensure only true branch names (e.g. Boisar, Virar, Palghar, Saphale) are stored
    const cleanBranchMap: Record<string, BranchTargetConfig> = {};
    for (const [key, val] of Object.entries(updatedMap)) {
      if (!key.startsWith('emp_') && !key.includes('_') && typeof val === 'object' && val !== null) {
        const sv = Number(val.svTarget ?? 0) || 0;
        const bk = Number(val.bookingTarget ?? 0) || 0;
        const sl = Number(val.salesTarget ?? 0) || 0;
        const rv = Number(val.revenueTarget ?? Math.round(sl * 0.3)) || 0;
        cleanBranchMap[key] = {
          ...val,
          svTarget: sv,
          bookingTarget: bk,
          salesTarget: sl,
          revenueTarget: rv,
          yearlySvTarget: val.yearlySvTarget !== undefined ? Number(val.yearlySvTarget) || 0 : sv * 12,
          yearlyBookingTarget: val.yearlyBookingTarget !== undefined ? Number(val.yearlyBookingTarget) || 0 : bk * 12,
          yearlySalesTarget: val.yearlySalesTarget !== undefined ? Number(val.yearlySalesTarget) || 0 : sl * 12,
          yearlyRevenueTarget: val.yearlyRevenueTarget !== undefined ? Number(val.yearlyRevenueTarget) || 0 : rv * 12,
        };
      }
    }
    const merged = { ...DEFAULT_BRANCH_TARGETS, ...cleanBranchMap };
    const updatedAt = Math.max(Date.now(), readMetaTimestamp(BRANCH_TARGETS_META_KEY) + 1);
    writeMetaTimestamp(BRANCH_TARGETS_META_KEY, updatedAt);

    const str = JSON.stringify(merged);
    localStorage.setItem(TARGETS_STORAGE_KEY, str);
    localStorage.setItem('boss_crm_branch_targets_v2', str);
    localStorage.setItem('growmore_branch_targets_v1', str);

    // 1. Broadcast to other tabs on same machine
    if (targetBroadcastChannel) {
      targetBroadcastChannel.postMessage({ type: 'TARGETS_UPDATED', data: merged, updatedAt });
    }

    // 2. Dispatch local custom event
    window.dispatchEvent(new CustomEvent('branch_targets_updated', { detail: merged }));
    window.dispatchEvent(new Event('storage'));

    // 3. Sync to Firebase Cloud Firestore, Supabase & local server
    if (!shouldSkipCloudTargetSync()) {
      import('../firebaseSync')
        .then(({ syncBranchTargetsToFirebase }) => syncBranchTargetsToFirebase(merged, updatedAt))
        .catch((err) => {
          console.warn('Firebase branch targets sync warning:', err);
        });
    }
  } catch (err) { }
}

export function subscribeToBranchTargets(callback: (targets: Record<string, BranchTargetConfig>) => void): () => void {
  if (typeof window === 'undefined') return () => { };

  const handleUpdate = () => {
    callback(getStoredBranchTargets());
  };

  const handleCustomEvent = (e: Event) => {
    const detail = (e as CustomEvent).detail;
    if (detail) {
      callback({ ...DEFAULT_BRANCH_TARGETS, ...detail });
    } else {
      callback(getStoredBranchTargets());
    }
  };

  const handleBroadcast = (msg: MessageEvent) => {
    if (msg.data?.type === 'TARGETS_UPDATED' && msg.data?.data) {
      const localTs = readMetaTimestamp(BRANCH_TARGETS_META_KEY);
      const msgTs = Number(msg.data?.updatedAt) || Date.now();
      if (msgTs >= localTs) {
        writeMetaTimestamp(BRANCH_TARGETS_META_KEY, msgTs);
        const merged = { ...DEFAULT_BRANCH_TARGETS, ...msg.data.data };
        try {
          localStorage.setItem(TARGETS_STORAGE_KEY, JSON.stringify(merged));
        } catch {}
        callback(merged);
      }
    }
  };

  window.addEventListener('storage', handleUpdate);
  window.addEventListener('branch_targets_updated', handleCustomEvent);
  if (targetBroadcastChannel) {
    targetBroadcastChannel.addEventListener('message', handleBroadcast);
  }

  let unsubscribed = false;
  let unsubscribeFirebase: (() => void) | null = null;
  if (!shouldSkipCloudTargetSync()) {
    import('../firebaseSync').then(({ subscribeToFirebaseBranchTargets, syncBranchTargetsToFirebase }) => {
      if (unsubscribed) return;
      unsubscribeFirebase = subscribeToFirebaseBranchTargets((fbTargets, cloudUpdatedAt = 0) => {
        if (fbTargets && typeof fbTargets === 'object') {
          const localTs = readMetaTimestamp(BRANCH_TARGETS_META_KEY);
          const localTargets = getStoredBranchTargets();

          // If local storage has a strictly newer saved change than the incoming cloud snapshot, keep local and re-push to heal cloud
          if (localTs > 0 && cloudUpdatedAt < localTs) {
            syncBranchTargetsToFirebase(localTargets, localTs).catch(() => {});
            return;
          }

          const nextTs = cloudUpdatedAt > 0 ? cloudUpdatedAt : Math.max(localTs, Date.now());
          writeMetaTimestamp(BRANCH_TARGETS_META_KEY, nextTs);

          const cleanCloudMap: Record<string, BranchTargetConfig> = {};
          for (const [key, val] of Object.entries(fbTargets)) {
            if (!key.startsWith('emp_') && !key.includes('_') && typeof val === 'object' && val !== null) {
              cleanCloudMap[key] = val as BranchTargetConfig;
            }
          }
          const merged = { ...DEFAULT_BRANCH_TARGETS, ...cleanCloudMap };
          try {
            const str = JSON.stringify(merged);
            localStorage.setItem(TARGETS_STORAGE_KEY, str);
            localStorage.setItem('boss_crm_branch_targets_v2', str);
            localStorage.setItem('growmore_branch_targets_v1', str);
          } catch (e) { }
          callback(merged);
        }
      });
    }).catch(() => {});
  }

  return () => {
    unsubscribed = true;
    window.removeEventListener('storage', handleUpdate);
    window.removeEventListener('branch_targets_updated', handleCustomEvent);
    if (targetBroadcastChannel) {
      targetBroadcastChannel.removeEventListener('message', handleBroadcast);
    }
    if (unsubscribeFirebase) {
      unsubscribeFirebase();
    }
  };
}

// ── 2. EMPLOYEE TARGET STORAGE & SUBSCRIPTIONS (ISOLATED) ──

/**
 * Get all current employee targets.
 */
export function getStoredEmployeeTargets(): Record<string, any> {
  if (typeof window === 'undefined') return {};
  try {
    const saved = localStorage.getItem(EMPLOYEE_TARGETS_STORAGE_KEY) || localStorage.getItem('boss_crm_employee_targets_map_v1');
    if (saved) return JSON.parse(saved);
  } catch (err) {}
  return {};
}

let lastLocalEmployeeTargetSaveAt = 0;

function getCurrentMonthPeriodKey(): string {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
}

export interface SaveEmployeeTargetsOptions {
  staffList?: Staff[];
  periodKey?: string;
  skipBranchSync?: boolean;
}

/**
 * Recalculates every branch's total targets as the exact sum of all ACTIVE employees'
 * assigned targets in that branch, and persists/broadcasts the updated branch targets.
 */
export function syncBranchTargetsFromEmployeeTargets(
  employeeTargetsMap: Record<string, any> = getStoredEmployeeTargets(),
  staffList?: Staff[],
  periodKey?: string
): Record<string, BranchTargetConfig> {
  const pool = (staffList && staffList.length > 0 ? staffList : getStoredStaffList())
    .filter(s => s && !isStaffDeleted(s));
  const activePeriodKey = periodKey || getCurrentMonthPeriodKey();

  const existingBranches = typeof window !== 'undefined' ? getStoredBranchTargets() : DEFAULT_BRANCH_TARGETS;
  const branchSet = new Set<string>([
    ...Object.keys(DEFAULT_BRANCH_TARGETS),
    ...Object.keys(existingBranches),
  ]);

  pool.forEach(s => {
    const loc = String(s.location || s.branch || '').trim();
    if (!loc) return;
    const lower = loc.toLowerCase();
    if (
      lower === 'head office' ||
      lower === 'company hq' ||
      lower === 'hq' ||
      lower === 'all' ||
      lower === 'all branch' ||
      lower === 'all locations' ||
      lower === 'unassigned'
    ) {
      return;
    }
    branchSet.add(loc);
  });

  const nextBranchMap: Record<string, BranchTargetConfig> = {};
  branchSet.forEach(branchName => {
    const sum = calculateBranchEmployeeTargetSum(branchName, pool, employeeTargetsMap, activePeriodKey);
    nextBranchMap[branchName] = {
      svTarget: sum.totalSiteVisitsTarget,
      bookingTarget: sum.totalBookingUnitsTarget,
      salesTarget: sum.totalSalesTarget,
      revenueTarget: sum.totalRevenueTarget,
      yearlySvTarget: sum.totalSiteVisitsTarget * 12,
      yearlyBookingTarget: sum.totalBookingUnitsTarget * 12,
      yearlySalesTarget: sum.totalSalesTarget * 12,
      yearlyRevenueTarget: sum.totalRevenueTarget * 12,
    };
  });

  saveStoredBranchTargets(nextBranchMap);
  return nextBranchMap;
}

/**
 * Save updated employee targets locally, broadcast cross-tab, sync to cloud,
 * AND automatically recalculate each branch's total target as the sum of active employees' targets.
 */
export function saveStoredEmployeeTargets(
  updatedMap: Record<string, any>,
  options?: SaveEmployeeTargetsOptions
): void {
  if (typeof window === 'undefined') return;
  try {
    lastLocalEmployeeTargetSaveAt = Date.now();
    const updatedAt = Math.max(lastLocalEmployeeTargetSaveAt, readMetaTimestamp(EMPLOYEE_TARGETS_META_KEY) + 1);
    writeMetaTimestamp(EMPLOYEE_TARGETS_META_KEY, updatedAt);

    const str = JSON.stringify(updatedMap);
    localStorage.setItem(EMPLOYEE_TARGETS_STORAGE_KEY, str);
    localStorage.setItem('boss_crm_employee_targets_map_v1', str);

    if (targetBroadcastChannel) {
      targetBroadcastChannel.postMessage({ type: 'EMPLOYEE_TARGETS_UPDATED', data: updatedMap, updatedAt });
    }

    window.dispatchEvent(new CustomEvent('employee_targets_updated', { detail: updatedMap }));
    window.dispatchEvent(new Event('storage'));

    // Auto-recalculate branch total targets from active employees' assigned targets
    if (!options?.skipBranchSync) {
      syncBranchTargetsFromEmployeeTargets(updatedMap, options?.staffList, options?.periodKey);
    }

    // Sync to Firebase Cloud Firestore, Supabase & local server
    if (!shouldSkipCloudTargetSync()) {
      import('../firebaseSync')
        .then(({ syncEmployeeTargetsToFirebase }) => syncEmployeeTargetsToFirebase(updatedMap, updatedAt))
        .catch((err) => {
          console.warn('Firebase employee targets sync warning:', err);
        });
    }
  } catch (err) {}
}

/**
 * Removes/clears an individual employee's assigned target (sets quota to 0)
 * and updates their branch's total target immediately.
 */
export function removeEmployeeTarget(
  staff: Staff,
  periodKey?: string,
  staffList?: Staff[]
): Record<string, any> {
  const activePeriodKey = periodKey || getCurrentMonthPeriodKey();
  const currentPeriodKey = getCurrentMonthPeriodKey();
  const nameLower = (staff.name || '').trim().toLowerCase();

  const clearedRecord: EmployeeTargetConfig & { removed?: boolean } = {
    staffId: staff.id,
    staffName: staff.name,
    targetMonth: activePeriodKey,
    salesTarget: 0,
    revenueTarget: 0,
    bookingUnitsTarget: 0,
    siteVisitsTarget: 0,
    callsTargetPerDay: 0,
    cashCollectionsTarget: 0,
    removed: true,
  };

  const nextMap: Record<string, any> = {
    ...getStoredEmployeeTargets(),
    [`${activePeriodKey}_${staff.id}`]: clearedRecord,
    ...(nameLower ? { [`${activePeriodKey}_${nameLower}`]: clearedRecord } : {}),
  };

  if (activePeriodKey === currentPeriodKey) {
    nextMap[staff.id] = clearedRecord;
    if (nameLower) nextMap[nameLower] = clearedRecord;
    updateStoredStaff({
      ...staff,
      salesTarget: 0,
      targetLeads: 0,
      siteVisitsCount: 0,
    });
  }

  saveStoredEmployeeTargets(nextMap, {
    staffList,
    periodKey: activePeriodKey === currentPeriodKey ? activePeriodKey : undefined,
  });
  return nextMap;
}

export function subscribeToEmployeeTargets(callback: (targets: Record<string, any>) => void): () => void {
  if (typeof window === 'undefined') return () => {};

  const handleUpdate = () => {
    callback(getStoredEmployeeTargets());
  };

  const handleCustomEvent = (e: Event) => {
    const detail = (e as CustomEvent).detail;
    if (detail) {
      callback(detail);
    } else {
      callback(getStoredEmployeeTargets());
    }
  };

  const handleBroadcast = (msg: MessageEvent) => {
    if (msg.data?.type === 'EMPLOYEE_TARGETS_UPDATED' && msg.data?.data) {
      const localTs = readMetaTimestamp(EMPLOYEE_TARGETS_META_KEY);
      const msgTs = Number(msg.data?.updatedAt) || Date.now();
      if (msgTs >= localTs) {
        writeMetaTimestamp(EMPLOYEE_TARGETS_META_KEY, msgTs);
        try {
          localStorage.setItem(EMPLOYEE_TARGETS_STORAGE_KEY, JSON.stringify(msg.data.data));
        } catch {}
        callback(msg.data.data);
      }
    }
  };

  window.addEventListener('storage', handleUpdate);
  window.addEventListener('employee_targets_updated', handleCustomEvent);
  if (targetBroadcastChannel) {
    targetBroadcastChannel.addEventListener('message', handleBroadcast);
  }

  let unsubscribed = false;
  let unsubscribeFirebase: (() => void) | null = null;
  if (!shouldSkipCloudTargetSync()) {
    import('../firebaseSync').then(({ subscribeToFirebaseEmployeeTargets, syncEmployeeTargetsToFirebase }) => {
      if (unsubscribed) return;
      unsubscribeFirebase = subscribeToFirebaseEmployeeTargets((fbTargets, cloudUpdatedAt = 0) => {
        if (fbTargets && typeof fbTargets === 'object') {
          const localTargets = getStoredEmployeeTargets();
          const localTs = readMetaTimestamp(EMPLOYEE_TARGETS_META_KEY);
          const hasRecentSave = Date.now() - lastLocalEmployeeTargetSaveAt < 5000;

          // Never overwrite strictly newer local edits (persists across reloads via EMPLOYEE_TARGETS_META_KEY)
          if (hasRecentSave || (localTs > 0 && cloudUpdatedAt < localTs && Object.keys(localTargets).length > 0)) {
            const mergedNewerLocal = { ...fbTargets, ...localTargets };
            const pushTs = Math.max(localTs, Date.now());
            writeMetaTimestamp(EMPLOYEE_TARGETS_META_KEY, pushTs);
            try {
              localStorage.setItem(EMPLOYEE_TARGETS_STORAGE_KEY, JSON.stringify(mergedNewerLocal));
            } catch {}
            syncEmployeeTargetsToFirebase(mergedNewerLocal, pushTs).catch(() => {});
            callback(mergedNewerLocal);
            return;
          }

          const nextTs = cloudUpdatedAt > 0 ? cloudUpdatedAt : Math.max(localTs, Date.now());
          writeMetaTimestamp(EMPLOYEE_TARGETS_META_KEY, nextTs);
          const merged = { ...localTargets, ...fbTargets };
          try {
            const str = JSON.stringify(merged);
            localStorage.setItem(EMPLOYEE_TARGETS_STORAGE_KEY, str);
            localStorage.setItem('boss_crm_employee_targets_map_v1', str);
          } catch (e) { }
          callback(merged);
        }
      });
    }).catch(() => {});
  }

  return () => {
    unsubscribed = true;
    window.removeEventListener('storage', handleUpdate);
    window.removeEventListener('employee_targets_updated', handleCustomEvent);
    if (targetBroadcastChannel) {
      targetBroadcastChannel.removeEventListener('message', handleBroadcast);
    }
    if (unsubscribeFirebase) {
      unsubscribeFirebase();
    }
  };
}

// ── 3. BRANCH-TO-EMPLOYEES CALCULATION & COMPARISON ENGINE ──

export interface BranchEmployeeSum {
  branchName: string;
  employeeCount: number;
  totalSalesTarget: number;
  totalRevenueTarget: number;
  totalBookingUnitsTarget: number;
  totalSiteVisitsTarget: number;
  totalCallsTarget: number;
  employees: Array<{
    staff: Staff;
    target: EmployeeTargetConfig;
  }>;
}

export interface BranchTargetComparison {
  branchName: string;
  branchTarget: BranchTargetConfig;
  employeeSum: BranchEmployeeSum;
  salesGap: number; // employeeSum - branchTarget
  bookingGap: number;
  svGap: number;
  revenueGap: number;
  salesAllocatedPct: number;
  bookingAllocatedPct: number;
  svAllocatedPct: number;
  isFullyAllocated: boolean;
}

/**
 * Filter all ACTIVE non-director staff members assigned to a specific branch location.
 */
export function getBranchStaff(branchName: string, staffList: Staff[]): Staff[] {
  const bLower = (branchName || '').trim().toLowerCase();
  return (staffList || []).filter(s => {
    if (!s || isStaffDeleted(s)) return false;
    if (s.status && String(s.status).trim().toLowerCase() !== 'active') return false;

    const nameLower = (s.name || '').toLowerCase();
    const roleLower = (s.role || '').toLowerCase();
    const desigLower = (s.designation || '').toLowerCase();
    const locLower = (s.location || s.branch || '').toLowerCase();

    // Exclude Top Management / Directors & Accounts staff with 0 quotas
    if (
      nameLower.includes('sandeep sharma') ||
      nameLower.includes('hemlata sharma') ||
      roleLower.includes('super admin') ||
      roleLower.includes('director') ||
      desigLower.includes('md & ceo') ||
      isAccountStaff(s)
    ) {
      return false;
    }

    if (locLower === bLower || locLower.includes(bLower)) return true;
    if (desigLower.includes(bLower)) return true;
    return false;
  });
}

/**
 * Expands a target period key (single month '2026-07', quarter '2026-Q1'..'2026-Q4',
 * or full year '2026-Annual') into its constituent 'YYYY-MM' month keys.
 * Returns null for single-month or non-standard keys.
 */
export function getMonthsForTargetPeriod(periodKey?: string): string[] | null {
  const raw = String(periodKey || '').trim();
  const qMatch = raw.match(/^(\d{4})-Q([1-4])$/i);
  if (qMatch) {
    const year = qMatch[1];
    const q = Number(qMatch[2]);
    const startMonth = (q - 1) * 3 + 1;
    return [0, 1, 2].map(offset => `${year}-${String(startMonth + offset).padStart(2, '0')}`);
  }
  const aMatch = raw.match(/^(\d{4})-Annual$/i);
  if (aMatch) {
    const year = aMatch[1];
    return Array.from({ length: 12 }, (_, idx) => `${year}-${String(idx + 1).padStart(2, '0')}`);
  }
  return null;
}

/**
 * Scales a monthly BranchTargetConfig to match quarterly (Q1-Q4 = 3x) or
 * annual (Full Year = yearly* or 12x) comparison views.
 */
export function scaleBranchTargetForPeriod(
  branchTarget: BranchTargetConfig,
  periodKey?: string
): BranchTargetConfig {
  const raw = String(periodKey || '').trim();
  if (/^\d{4}-Q[1-4]$/i.test(raw)) {
    const mult = 3;
    const sv = (branchTarget.svTarget || 0) * mult;
    const bk = (branchTarget.bookingTarget || 0) * mult;
    const sl = (branchTarget.salesTarget || 0) * mult;
    const rv = (branchTarget.revenueTarget ?? Math.round((branchTarget.salesTarget || 0) * 0.3)) * mult;
    return {
      ...branchTarget,
      svTarget: sv,
      bookingTarget: bk,
      salesTarget: sl,
      revenueTarget: rv,
    };
  }
  if (/^\d{4}-Annual$/i.test(raw)) {
    const sv = branchTarget.yearlySvTarget ?? (branchTarget.svTarget || 0) * 12;
    const bk = branchTarget.yearlyBookingTarget ?? (branchTarget.bookingTarget || 0) * 12;
    const sl = branchTarget.yearlySalesTarget ?? (branchTarget.salesTarget || 0) * 12;
    const rv =
      branchTarget.yearlyRevenueTarget ??
      (branchTarget.revenueTarget ?? Math.round((branchTarget.salesTarget || 0) * 0.3)) * 12;
    return {
      ...branchTarget,
      svTarget: sv,
      bookingTarget: bk,
      salesTarget: sl,
      revenueTarget: rv,
    };
  }
  return branchTarget;
}

/**
 * Resolve the target configuration for an individual employee for a given period.
 * Supports single months ('2026-07'), quarters ('2026-Q1'..'2026-Q4'), and full year ('2026-Annual').
 */
export function resolveEmployeeTarget(
  staff: Staff,
  targetsMap: Record<string, any>,
  periodKey?: string
): EmployeeTargetConfig {
  if (isAccountStaff(staff)) {
    return {
      staffId: staff.id,
      staffName: staff.name,
      targetMonth: periodKey || '',
      salesTarget: 0,
      revenueTarget: 0,
      bookingUnitsTarget: 0,
      siteVisitsTarget: 0,
      callsTargetPerDay: 0,
      cashCollectionsTarget: 0
    };
  }

  const staffKey = staff.id;
  const nameKey = (staff.name || '').trim().toLowerCase();
  const activePeriodKey = periodKey || getCurrentMonthPeriodKey();
  const periodStaffKey = `${activePeriodKey}_${staffKey}`;
  const periodNameKey = nameKey ? `${activePeriodKey}_${nameKey}` : '';

  const safeMap = targetsMap && typeof targetsMap === 'object' ? targetsMap : {};

  // Check for an explicit override saved specifically for this period (month, Q1..Q4, or Annual)
  const explicitPeriodObj =
    safeMap[periodStaffKey] ||
    (periodNameKey ? safeMap[periodNameKey] : undefined) ||
    null;

  // For multi-month periods (Q1-Q4 or Annual), roll up across each constituent month unless overridden explicitly
  const aggregateMonths = getMonthsForTargetPeriod(activePeriodKey);
  if (aggregateMonths && !explicitPeriodObj) {
    let sumSales = 0;
    let sumRevenue = 0;
    let sumCash = 0;
    let sumUnits = 0;
    let sumVisits = 0;
    let sumCalls = 0;

    for (const mKey of aggregateMonths) {
      const mTarget = resolveEmployeeTarget(staff, safeMap, mKey);
      sumSales += mTarget.salesTarget || 0;
      sumRevenue += mTarget.revenueTarget || 0;
      sumCash += mTarget.cashCollectionsTarget || 0;
      sumUnits += mTarget.bookingUnitsTarget || 0;
      sumVisits += mTarget.siteVisitsTarget || 0;
      sumCalls += mTarget.callsTargetPerDay || 0;
    }

    const avgCalls = aggregateMonths.length > 0 ? Math.round(sumCalls / aggregateMonths.length) : 0;
    return {
      staffId: staff.id,
      staffName: staff.name,
      targetMonth: activePeriodKey,
      salesTarget: sumSales,
      revenueTarget: sumRevenue,
      bookingUnitsTarget: sumUnits,
      siteVisitsTarget: sumVisits,
      callsTargetPerDay: avgCalls,
      cashCollectionsTarget: sumCash,
    };
  }

  const tObj =
    explicitPeriodObj ||
    safeMap[staffKey] ||
    (nameKey ? safeMap[nameKey] : undefined) ||
    null;

  if (tObj?.removed === true) {
    return {
      staffId: staff.id,
      staffName: staff.name,
      targetMonth: activePeriodKey,
      salesTarget: 0,
      revenueTarget: 0,
      bookingUnitsTarget: 0,
      siteVisitsTarget: 0,
      callsTargetPerDay: 0,
      cashCollectionsTarget: 0
    };
  }

  const def = DEFAULT_EMPLOYEE_TARGETS[staffKey] || {};

  const rawSales = tObj?.salesTarget ?? tObj?.revenueTarget ?? staff.salesTarget ?? def.salesTarget ?? def.revenueTarget ?? 15000000;
  const sl = Number.isFinite(Number(rawSales)) ? Number(rawSales) : 15000000;

  let rawCollection: unknown;
  if (tObj?.cashCollectionsTarget !== undefined && tObj?.cashCollectionsTarget !== null) {
    rawCollection = tObj.cashCollectionsTarget;
  } else if (
    tObj?.revenueTarget !== undefined &&
    tObj?.revenueTarget !== null &&
    tObj?.salesTarget !== undefined &&
    Number(tObj.revenueTarget) !== Number(tObj.salesTarget)
  ) {
    rawCollection = tObj.revenueTarget;
  } else {
    rawCollection = Math.round(sl * 0.3);
  }
  const rv = Number.isFinite(Number(rawCollection)) ? Number(rawCollection) : Math.round(sl * 0.3);

  const rawBu = tObj?.bookingUnitsTarget ?? staff.targetLeads ?? def.bookingUnitsTarget ?? 4;
  const bu = Number.isFinite(Number(rawBu)) ? Number(rawBu) : 4;

  const rawSv = tObj?.siteVisitsTarget ?? staff.siteVisitsCount ?? def.siteVisitsTarget ?? 15;
  const sv = Number.isFinite(Number(rawSv)) ? Number(rawSv) : 15;

  const rawCalls = tObj?.callsTargetPerDay ?? def.callsTargetPerDay ?? 40;
  const calls = Number.isFinite(Number(rawCalls)) ? Number(rawCalls) : 40;

  return {
    staffId: staff.id,
    staffName: staff.name,
    targetMonth: activePeriodKey,
    salesTarget: sl,
    revenueTarget: rv,
    bookingUnitsTarget: bu,
    siteVisitsTarget: sv,
    callsTargetPerDay: calls,
    cashCollectionsTarget: rv
  };
}

/**
 * Calculate the exact sum of all employee targets for a branch without mutating any branch records.
 */
export function calculateBranchEmployeeTargetSum(
  branchName: string,
  staffList: Staff[],
  employeeTargetsMap: Record<string, any>,
  periodKey?: string
): BranchEmployeeSum {
  const branchStaff = getBranchStaff(branchName, staffList);
  let totalSalesTarget = 0;
  let totalRevenueTarget = 0;
  let totalBookingUnitsTarget = 0;
  let totalSiteVisitsTarget = 0;
  let totalCallsTarget = 0;

  const employees = branchStaff.map(s => {
    const target = resolveEmployeeTarget(s, employeeTargetsMap, periodKey);
    totalSalesTarget += target.salesTarget;
    totalRevenueTarget += target.revenueTarget;
    totalBookingUnitsTarget += target.bookingUnitsTarget;
    totalSiteVisitsTarget += target.siteVisitsTarget;
    totalCallsTarget += target.callsTargetPerDay || 0;
    return { staff: s, target };
  });

  return {
    branchName,
    employeeCount: branchStaff.length,
    totalSalesTarget,
    totalRevenueTarget,
    totalBookingUnitsTarget,
    totalSiteVisitsTarget,
    totalCallsTarget,
    employees
  };
}

/**
 * Compare the official branch target against the sum of its employees' targets.
 */
export function getBranchTargetComparison(
  branchName: string,
  branchTarget: BranchTargetConfig,
  employeeSum: BranchEmployeeSum
): BranchTargetComparison {
  const slTarget = branchTarget.salesTarget || 0;
  const bkTarget = branchTarget.bookingTarget || 0;
  const svTarget = branchTarget.svTarget || 0;
  const rvTarget = branchTarget.revenueTarget || Math.round(slTarget * 0.3);

  const salesGap = employeeSum.totalSalesTarget - slTarget;
  const bookingGap = employeeSum.totalBookingUnitsTarget - bkTarget;
  const svGap = employeeSum.totalSiteVisitsTarget - svTarget;
  const revenueGap = employeeSum.totalRevenueTarget - rvTarget;

  const salesAllocatedPct = slTarget > 0 ? Math.round((employeeSum.totalSalesTarget / slTarget) * 100) : 100;
  const bookingAllocatedPct = bkTarget > 0 ? Math.round((employeeSum.totalBookingUnitsTarget / bkTarget) * 100) : 100;
  const svAllocatedPct = svTarget > 0 ? Math.round((employeeSum.totalSiteVisitsTarget / svTarget) * 100) : 100;

  return {
    branchName,
    branchTarget,
    employeeSum,
    salesGap,
    bookingGap,
    svGap,
    revenueGap,
    salesAllocatedPct,
    bookingAllocatedPct,
    svAllocatedPct,
    isFullyAllocated: salesAllocatedPct >= 95 && bookingAllocatedPct >= 95
  };
}
