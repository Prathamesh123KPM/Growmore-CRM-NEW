import { BranchTargetConfig, DEFAULT_BRANCH_TARGETS } from '../components/BranchesView';
import { 
  subscribeToFirebaseBranchTargets, 
  syncBranchTargetsToFirebase,
  subscribeToFirebaseEmployeeTargets,
  syncEmployeeTargetsToFirebase
} from '../firebaseSync';
import { Staff } from '../types';

export const TARGETS_STORAGE_KEY = 'boss_crm_branch_targets_v3_fixed';
export const EMPLOYEE_TARGETS_STORAGE_KEY = 'boss_crm_employee_targets_v1';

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
        cleanBranchMap[key] = val;
      }
    }
    const merged = { ...DEFAULT_BRANCH_TARGETS, ...cleanBranchMap };
    const str = JSON.stringify(merged);
    localStorage.setItem(TARGETS_STORAGE_KEY, str);
    localStorage.setItem('boss_crm_branch_targets_v2', str);
    localStorage.setItem('growmore_branch_targets_v1', str);

    // 1. Broadcast to other tabs on same machine
    if (targetBroadcastChannel) {
      targetBroadcastChannel.postMessage({ type: 'TARGETS_UPDATED', data: merged });
    }

    // 2. Dispatch local custom event
    window.dispatchEvent(new CustomEvent('branch_targets_updated', { detail: merged }));
    window.dispatchEvent(new Event('storage'));

    // 3. Sync to Firebase Cloud Firestore for ALL user IDs, laptops, phones & remote devices
    syncBranchTargetsToFirebase(merged).catch((err) => {
      console.warn('Firebase branch targets sync warning:', err);
    });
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
      callback({ ...DEFAULT_BRANCH_TARGETS, ...msg.data.data });
    }
  };

  window.addEventListener('storage', handleUpdate);
  window.addEventListener('branch_targets_updated', handleCustomEvent);
  if (targetBroadcastChannel) {
    targetBroadcastChannel.addEventListener('message', handleBroadcast);
  }

  const unsubscribeFirebase = subscribeToFirebaseBranchTargets((fbTargets) => {
    if (fbTargets && typeof fbTargets === 'object') {
      const merged = { ...DEFAULT_BRANCH_TARGETS, ...fbTargets };
      try {
        localStorage.setItem(TARGETS_STORAGE_KEY, JSON.stringify(merged));
      } catch (e) { }
      callback(merged);
    }
  });

  return () => {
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

/**
 * Save updated employee targets locally, broadcast cross-tab, AND sync to Firebase Cloud Firestore.
 * 
 * CRITICAL INVARIANT: Saving an employee target must NEVER overwrite or mutate branch targets!
 */
export function saveStoredEmployeeTargets(updatedMap: Record<string, any>): void {
  if (typeof window === 'undefined') return;
  try {
    lastLocalEmployeeTargetSaveAt = Date.now();
    const str = JSON.stringify(updatedMap);
    localStorage.setItem(EMPLOYEE_TARGETS_STORAGE_KEY, str);

    if (targetBroadcastChannel) {
      targetBroadcastChannel.postMessage({ type: 'EMPLOYEE_TARGETS_UPDATED', data: updatedMap });
    }

    window.dispatchEvent(new CustomEvent('employee_targets_updated', { detail: updatedMap }));
    window.dispatchEvent(new Event('storage'));

    // Sync to Firebase Cloud Firestore for all user accounts and devices
    syncEmployeeTargetsToFirebase(updatedMap).catch((err) => {
      console.warn('Firebase employee targets sync warning:', err);
    });
  } catch (err) {}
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
      callback(msg.data.data);
    }
  };

  window.addEventListener('storage', handleUpdate);
  window.addEventListener('employee_targets_updated', handleCustomEvent);
  if (targetBroadcastChannel) {
    targetBroadcastChannel.addEventListener('message', handleBroadcast);
  }

  const unsubscribeFirebase = subscribeToFirebaseEmployeeTargets((fbTargets) => {
    if (fbTargets && typeof fbTargets === 'object') {
      const localTargets = getStoredEmployeeTargets();
      // Prevent an in-flight/stale cloud snapshot right after a local save from reverting edited targets
      const merged = (Date.now() - lastLocalEmployeeTargetSaveAt < 5000)
        ? { ...fbTargets, ...localTargets }
        : { ...localTargets, ...fbTargets };
      try {
        localStorage.setItem(EMPLOYEE_TARGETS_STORAGE_KEY, JSON.stringify(merged));
      } catch (e) {}
      callback(merged);
    }
  });

  return () => {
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
 * Filter all non-director staff members assigned to a specific branch location.
 */
export function getBranchStaff(branchName: string, staffList: Staff[]): Staff[] {
  const bLower = (branchName || '').trim().toLowerCase();
  return (staffList || []).filter(s => {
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
 * Resolve the target configuration for an individual employee for a given period.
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
  const nameKey = (staff.name || '').toLowerCase();
  const periodStaffKey = periodKey ? `${periodKey}_${staffKey}` : '';
  const periodNameKey = periodKey ? `${periodKey}_${nameKey}` : '';

  const tObj = 
    (periodStaffKey && targetsMap[periodStaffKey]) ||
    targetsMap[staffKey] ||
    (periodNameKey && targetsMap[periodNameKey]) ||
    targetsMap[nameKey] ||
    null;

  const def = DEFAULT_EMPLOYEE_TARGETS[staffKey] || {};

  const sl = Number(tObj?.salesTarget ?? tObj?.revenueTarget ?? staff.salesTarget ?? def.revenueTarget ?? 15000000) || 0;
  const rv = Number(tObj?.cashCollectionsTarget ?? tObj?.revenueTarget ?? Math.round(sl * 0.3)) || 0;
  const bu = Number(tObj?.bookingUnitsTarget ?? staff.targetLeads ?? def.bookingUnitsTarget ?? 4) || 0;
  const sv = Number(tObj?.siteVisitsTarget ?? staff.siteVisitsCount ?? def.siteVisitsTarget ?? 15) || 0;
  const calls = Number(tObj?.callsTargetPerDay ?? def.callsTargetPerDay ?? 40) || 0;

  return {
    staffId: staff.id,
    staffName: staff.name,
    targetMonth: periodKey || '',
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
