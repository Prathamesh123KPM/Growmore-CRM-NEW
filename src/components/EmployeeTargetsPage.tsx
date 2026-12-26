import React, { useState, useMemo } from 'react';
import PageHeader from './pages/PageHeader';
import { Target, Users, Search, Building2, CheckCircle2, Edit3, Save, X, Shield, Sparkles, Calendar, ChevronLeft, ChevronRight, Trash2 } from 'lucide-react';
import { Staff, Lead } from '../types';
import { updateStoredStaff, useLiveStaff } from '../data';
import { 
  getStoredEmployeeTargets, 
  saveStoredEmployeeTargets, 
  subscribeToEmployeeTargets, 
  getStoredBranchTargets, 
  saveStoredBranchTargets,
  subscribeToBranchTargets,
  calculateBranchEmployeeTargetSum,
  getBranchTargetComparison,
  resolveEmployeeTarget,
  removeEmployeeTarget,
  scaleBranchTargetForPeriod,
  getMonthsForTargetPeriod,
  sanitizeEmployeeTargetsMap,
  SaveEmployeeTargetsOptions
} from '../services/targetService';
import { doesLeadBookingMatchStaff } from '../utils/targetAuditUtils';
import { isCancelledBookingRecord } from '../utils/accountantBookingUtils';
import { BranchTargetConfig, DEFAULT_BRANCH_TARGETS } from './BranchesView';
import { parseAgreementValue, isSiteVisitCompleted, isBookingConfirmed, isActualBranchHead } from '../leadRouting';
import { isLeadSiteVisitConducted, isLeadBookingConfirmed } from '../services/crmMetricsService';
import { formatINRCompact } from '../utils/formatUtils';
import { resolveOfficialAgreementValue } from '../utils/bookingAgreementUtils';

export interface EmployeeTargetConfig {
  staffId: string;
  staffName: string;
  targetMonth: string; // e.g. '2026-08', '2026-Q3'
  revenueTarget: number; // ₹ Amount, e.g., 15000000 (1.5 Cr)
  salesTarget?: number; // Alias for revenueTarget
  bookingUnitsTarget: number; // e.g., 4 units
  siteVisitsTarget: number; // e.g., 15 site visits
  callsTargetPerDay: number; // e.g., 40 calls/day
  cashCollectionsTarget: number; // ₹ Amount
}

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
  emp_accounts: { revenueTarget: 0, salesTarget: 0, bookingUnitsTarget: 0, siteVisitsTarget: 0, callsTargetPerDay: 0, cashCollectionsTarget: 0 }, // Nandani Jha (Accounts - No targets)
};

const CALENDAR_MONTHS = [
  { id: '01', name: 'January', short: 'Jan' },
  { id: '02', name: 'February', short: 'Feb' },
  { id: '03', name: 'March', short: 'Mar' },
  { id: '04', name: 'April', short: 'Apr' },
  { id: '05', name: 'May', short: 'May' },
  { id: '06', name: 'June', short: 'Jun' },
  { id: '07', name: 'July', short: 'Jul' },
  { id: '08', name: 'August', short: 'Aug' },
  { id: '09', name: 'September', short: 'Sep' },
  { id: '10', name: 'October', short: 'Oct' },
  { id: '11', name: 'November', short: 'Nov' },
  { id: '12', name: 'December', short: 'Dec' },
];

const QUARTER_PERIODS = [
  { id: 'Q1', name: 'Q1 (Jan-Mar)', short: 'Q1' },
  { id: 'Q2', name: 'Q2 (Apr-Jun)', short: 'Q2' },
  { id: 'Q3', name: 'Q3 (Jul-Sep)', short: 'Q3' },
  { id: 'Q4', name: 'Q4 (Oct-Dec)', short: 'Q4' },
  { id: 'Annual', name: 'Full Year Target', short: 'Annual' },
];

const CALENDAR_YEARS = ['2025', '2026', '2027', '2028'];

export function EmployeeTargetsPage({
  allStaff,
  leads = [],
  currentUser,
  onViewChange,
  onUpdateStaff
}: {
  allStaff: Staff[];
  leads?: Lead[];
  currentUser?: Staff;
  onViewChange?: (view: string, extraParam?: string) => void;
  onUpdateStaff?: (staff: Staff) => void;
}) {
  const currentNow = new Date();
  const defaultMonthId = String(currentNow.getMonth() + 1).padStart(2, '0');
  const defaultYear = String(currentNow.getFullYear());

  const [selectedYear, setSelectedYear] = useState(defaultYear);
  const [selectedMonthId, setSelectedMonthId] = useState(defaultMonthId);
  const [searchTerm, setSearchTerm] = useState('');
  const [branchFilter, setBranchFilter] = useState('All');
  const [roleFilter, setRoleFilter] = useState('All');

  // Load employee targets map from storage/targetService (strictly excluding Accounts in-memory without overwriting DB)
  const [targetsMap, setTargetsMap] = useState<Record<string, EmployeeTargetConfig>>(() => {
    const saved = sanitizeEmployeeTargetsMap(getStoredEmployeeTargets());
    if (saved && Object.keys(saved).length > 0) {
      return saved;
    }

    const initialMap: Record<string, EmployeeTargetConfig> = {};
    allStaff.forEach(s => {
      if (isAccountStaff(s)) return;
      const def = DEFAULT_EMPLOYEE_TARGETS[s.id] || {};
      initialMap[s.id] = {
        staffId: s.id,
        staffName: s.name,
        targetMonth: `${defaultYear}-${defaultMonthId}`,
        salesTarget: def.revenueTarget || 15000000,
        revenueTarget: def.revenueTarget || 15000000,
        bookingUnitsTarget: def.bookingUnitsTarget || 4,
        siteVisitsTarget: def.siteVisitsTarget || 15,
        callsTargetPerDay: def.callsTargetPerDay || 40,
        cashCollectionsTarget: Math.round((def.revenueTarget || 15000000) * 0.3)
      };
    });
    return initialMap;
  });

  React.useEffect(() => {
    return subscribeToEmployeeTargets((updated) => {
      setTargetsMap(sanitizeEmployeeTargetsMap(updated));
    });
  }, []);

  // Branch Targets Storage State (stored separately from employee targets)
  const [branchTargetsMap, setBranchTargetsMap] = useState<Record<string, BranchTargetConfig>>(() => getStoredBranchTargets());

  React.useEffect(() => {
    return subscribeToBranchTargets((updated) => {
      setBranchTargetsMap(updated);
    });
  }, []);

  // Target Editing Modal State
  const [editingStaff, setEditingStaff] = useState<Staff | null>(null);
  const [targetUnit, setTargetUnit] = useState<'lakhs' | 'cr'>('lakhs');
  const [editSalesTarget, setEditSalesTarget] = useState<string | number>('25000000');
  const [editRevTarget, setEditRevTarget] = useState<string | number>('7500000');
  const [editUnitsTarget, setEditUnitsTarget] = useState<string | number>('4');
  const [editVisitsTarget, setEditVisitsTarget] = useState<string | number>('15');
  const [editCallsTarget, setEditCallsTarget] = useState<string | number>('40');
  const [toastMsg, setToastMsg] = useState('');

  const isAdminSandeep = currentUser?.role === 'Super Admin' ||
    currentUser?.role === 'Director' ||
    currentUser?.id === 'emp_1' ||
    currentUser?.id === 'emp_2' ||
    (currentUser?.name || '').toLowerCase().includes('sandeep sharma');

  const isBranchHeadViewer = !isAdminSandeep && (
    isActualBranchHead(currentUser) ||
    String(currentUser?.role || '').toLowerCase() === 'branch head' ||
    String(currentUser?.designation || '').toLowerCase().includes('branch head')
  );
  const isAccountantViewer = isAccountStaff(currentUser);
  const isPersonalStaffViewer = Boolean(currentUser) && !isAdminSandeep && !isBranchHeadViewer && !isAccountantViewer;

  const activePeriodTitle = useMemo(() => {
    const mObj = CALENDAR_MONTHS.find(m => m.id === selectedMonthId);
    if (mObj) return `${mObj.name} ${selectedYear}`;
    const qObj = QUARTER_PERIODS.find(q => q.id === selectedMonthId);
    if (qObj) return `${qObj.name} ${selectedYear}`;
    return `${selectedMonthId} ${selectedYear}`;
  }, [selectedMonthId, selectedYear]);

  // Save targets map to localStorage, broadcast, and auto-recalculate branch total targets
  const saveTargets = (updatedMap: Record<string, any>, options?: SaveEmployeeTargetsOptions) => {
    setTargetsMap(updatedMap);
    saveStoredEmployeeTargets(updatedMap, options);
  };

  const getStaffTargetForPeriod = (staffId: string): EmployeeTargetConfig => {
    const periodKey = `${selectedYear}-${selectedMonthId}`;
    const sObj = fullStaffList.find(s => s.id === staffId);
    if (sObj) {
      const resolved = resolveEmployeeTarget(sObj, targetsMap, periodKey);
      return {
        ...resolved,
        targetMonth: resolved.targetMonth || periodKey,
        callsTargetPerDay: resolved.callsTargetPerDay ?? 40,
        cashCollectionsTarget: resolved.cashCollectionsTarget ?? Math.round((resolved.salesTarget || resolved.revenueTarget || 0) * 0.3),
      };
    }

    const key = `${periodKey}_${staffId}`;
    if (targetsMap[key]) return targetsMap[key];
    if (targetsMap[staffId]) return targetsMap[staffId];

    const def = DEFAULT_EMPLOYEE_TARGETS[staffId] || {};
    return {
      staffId,
      staffName: '',
      targetMonth: periodKey,
      salesTarget: def.revenueTarget || 15000000,
      revenueTarget: def.revenueTarget || 15000000,
      bookingUnitsTarget: def.bookingUnitsTarget || 4,
      siteVisitsTarget: def.siteVisitsTarget || 15,
      callsTargetPerDay: def.callsTargetPerDay || 40,
      cashCollectionsTarget: Math.round((def.revenueTarget || 15000000) * 0.3)
    };
  };

  const openEditModal = (staff: Staff) => {
    if (isAccountStaff(staff)) {
      setEditingStaff(staff);
      setEditSalesTarget('0');
      setEditRevTarget('0');
      setEditUnitsTarget('0');
      setEditVisitsTarget('0');
      setEditCallsTarget('0');
      return;
    }
    const currentT = getStaffTargetForPeriod(staff.id);
    const sl = currentT.salesTarget ?? currentT.revenueTarget ?? 15000000;
    const rv = currentT.cashCollectionsTarget ?? Math.round(sl * 0.3);
    const nextUnit: 'lakhs' | 'cr' = sl >= 10000000 && sl % 1000000 === 0 ? 'cr' : 'lakhs';
    const div = nextUnit === 'lakhs' ? 100000 : 10000000;
    setTargetUnit(nextUnit);
    setEditingStaff(staff);
    setEditSalesTarget(String(Number((sl / div).toFixed(2))));
    setEditRevTarget(String(Number((rv / div).toFixed(2))));
    setEditUnitsTarget(currentT.bookingUnitsTarget != null ? String(currentT.bookingUnitsTarget) : '4');
    setEditVisitsTarget(currentT.siteVisitsTarget != null ? String(currentT.siteVisitsTarget) : '15');
    setEditCallsTarget(currentT.callsTargetPerDay != null ? String(currentT.callsTargetPerDay) : '40');
  };

  const handleSaveStaffTarget = (e: React.FormEvent) => {
    e.preventDefault();
    if (!isAdminSandeep || !editingStaff) return;

    const selectedPeriod = `${selectedYear}-${selectedMonthId}`;
    const currentPeriod = `${defaultYear}-${defaultMonthId}`;
    const nameLower = (editingStaff.name || '').trim().toLowerCase();
    const periodKey = `${selectedPeriod}_${editingStaff.id}`;
    const periodNameKey = `${selectedPeriod}_${nameLower}`;

    const mult = targetUnit === 'lakhs' ? 100000 : 10000000;
    const numSales = Math.round((Number(editSalesTarget) || 0) * mult);
    const numRev = editRevTarget !== '' ? Math.round((Number(editRevTarget) || 0) * mult) : Math.round(numSales * 0.3);
    const numUnits = Number(editUnitsTarget) || 0;
    const numVisits = Number(editVisitsTarget) || 0;
    const numCalls = Number(editCallsTarget) || 0;

    const updated: EmployeeTargetConfig = {
      staffId: editingStaff.id,
      staffName: editingStaff.name,
      targetMonth: selectedPeriod,
      salesTarget: numSales,
      revenueTarget: numRev,
      bookingUnitsTarget: numUnits,
      siteVisitsTarget: numVisits,
      callsTargetPerDay: numCalls,
      cashCollectionsTarget: numRev
    };

    const baseMap = {
      ...getStoredEmployeeTargets(),
      ...targetsMap,
    };

    const newMap: Record<string, EmployeeTargetConfig> = {
      ...baseMap,
      [periodKey]: updated,
      ...(nameLower ? { [periodNameKey]: updated } : {})
    };

    if (selectedPeriod === currentPeriod) {
      newMap[editingStaff.id] = updated;
      if (nameLower) newMap[nameLower] = updated;
    }

    const nextStaffPool = selectedPeriod === currentPeriod
      ? fullStaffList.map(s => s.id === editingStaff.id ? {
          ...editingStaff,
          salesTarget: numSales,
          siteVisitsCount: numVisits,
          targetLeads: numUnits,
        } : s)
      : fullStaffList;

    if (selectedPeriod === currentPeriod) {
      const updatedStaffMember: Staff = {
        ...editingStaff,
        salesTarget: numSales,
        siteVisitsCount: numVisits,
        targetLeads: numUnits,
      };
      if (onUpdateStaff) onUpdateStaff(updatedStaffMember);
      updateStoredStaff(updatedStaffMember);
    }

    saveTargets(newMap, {
      staffList: nextStaffPool,
      periodKey: selectedPeriod === currentPeriod ? selectedPeriod : undefined,
      skipBranchSync: selectedPeriod !== currentPeriod,
    });

    setToastMsg(`Target updated for ${editingStaff.name} (${activePeriodTitle}) & synced to ${editingStaff.branch || editingStaff.location} branch total!`);
    setTimeout(() => setToastMsg(''), 3500);
    setEditingStaff(null);
  };

  const handleRemoveStaffTarget = (staff: Staff) => {
    if (!isAdminSandeep) return;
    const selectedPeriod = `${selectedYear}-${selectedMonthId}`;
    const currentPeriod = `${defaultYear}-${defaultMonthId}`;
    const updatedStaffMember: Staff = {
      ...staff,
      salesTarget: 0,
      targetLeads: 0,
      siteVisitsCount: 0,
    };
    const nextStaffPool = selectedPeriod === currentPeriod
      ? fullStaffList.map(s => s.id === staff.id ? updatedStaffMember : s)
      : fullStaffList;

    if (selectedPeriod === currentPeriod && onUpdateStaff) {
      onUpdateStaff(updatedStaffMember);
    }

    const updatedMap = removeEmployeeTarget(staff, selectedPeriod, nextStaffPool);
    setTargetsMap(updatedMap);
    setEditingStaff(null);
    setToastMsg(`Removed assigned target for ${staff.name} (${activePeriodTitle}) and updated branch total!`);
    setTimeout(() => setToastMsg(''), 3500);
  };

  const liveStaff = useLiveStaff(allStaff && allStaff.length > 0 ? allStaff : undefined);
  const fullStaffList = useMemo(() => liveStaff, [liveStaff]);

  const handleApplyBaselineAll = () => {
    if (!isAdminSandeep) return;
    if (!window.confirm(`Apply baseline target (₹1.50 Cr Sales, 4 Units, 15 Site Visits, 40 Calls/Day) to all sales employees for ${activePeriodTitle}?`)) return;

    const selectedPeriod = `${selectedYear}-${selectedMonthId}`;
    const currentPeriod = `${defaultYear}-${defaultMonthId}`;
    const newMap = { ...getStoredEmployeeTargets(), ...targetsMap };
    fullStaffList
      .filter(s => s.id !== 'emp_1' && !s.name.toLowerCase().includes('sandeep sharma') && !isAccountStaff(s))
      .forEach(s => {
        const nameLower = (s.name || '').trim().toLowerCase();
        const key = `${selectedPeriod}_${s.id}`;
        const baselineRecord: EmployeeTargetConfig = {
          staffId: s.id,
          staffName: s.name,
          targetMonth: selectedPeriod,
          salesTarget: 15000000,
          revenueTarget: 4500000,
          bookingUnitsTarget: 4,
          siteVisitsTarget: 15,
          callsTargetPerDay: 40,
          cashCollectionsTarget: 4500000
        };
        newMap[key] = baselineRecord;
        if (nameLower) newMap[`${selectedPeriod}_${nameLower}`] = baselineRecord;
        if (selectedPeriod === currentPeriod) {
          newMap[s.id] = baselineRecord;
          if (nameLower) newMap[nameLower] = baselineRecord;
          const updatedStaffMember: Staff = {
            ...s,
            salesTarget: 15000000,
            siteVisitsCount: 15,
            targetLeads: 4,
          };
          if (onUpdateStaff) onUpdateStaff(updatedStaffMember);
          updateStoredStaff(updatedStaffMember);
        }
      });

    const nextStaffPool = fullStaffList.map(s => {
      if (s.id === 'emp_1' || s.name.toLowerCase().includes('sandeep sharma') || isAccountStaff(s) || selectedPeriod !== currentPeriod) {
        return s;
      }
      return {
        ...s,
        salesTarget: 15000000,
        siteVisitsCount: 15,
        targetLeads: 4,
      };
    });

    saveTargets(newMap, {
      staffList: nextStaffPool,
      periodKey: selectedPeriod === currentPeriod ? selectedPeriod : undefined,
      skipBranchSync: selectedPeriod !== currentPeriod,
    });
    setToastMsg(`Applied standard baseline target to all sales employees for ${activePeriodTitle}!`);
    setTimeout(() => setToastMsg(''), 3500);
  };

  // Staff Performance Calculations derived from leads strictly filtered by the selected Month / Quarter / Full Year
  const staffPerformanceMap = useMemo(() => {
    const perf: Record<string, { revenue: number; units: number; visits: number; calls: number }> = {};

    fullStaffList.forEach(s => {
      perf[s.id] = { revenue: 0, units: 0, visits: 0, calls: 0 };
    });

    const periodKey = `${selectedYear}-${selectedMonthId}`;
    const targetMonths = getMonthsForTargetPeriod(periodKey) || [periodKey];
    const targetMonthsSet = new Set(targetMonths);

    const toIstYYYYMM = (dateVal: unknown): string | null => {
      if (!dateVal) return null;
      const str = String(dateVal).trim();
      if (/^\d{4}-\d{2}/.test(str)) return str.slice(0, 7);
      const d = new Date(str);
      if (Number.isNaN(d.getTime())) return null;
      try {
        return new Intl.DateTimeFormat('en-CA', {
          timeZone: 'Asia/Kolkata',
          year: 'numeric',
          month: '2-digit',
        }).format(d);
      } catch {
        return d.toISOString().slice(0, 7);
      }
    };

    const matchesSelectedPeriod = (dateVal: unknown): boolean => {
      const ym = toIstYYYYMM(dateVal);
      if (!ym) return false;
      return targetMonthsSet.has(ym);
    };

    leads.forEach(l => {
      const matchedMembers = fullStaffList.filter(s => doesLeadBookingMatchStaff(l, s));
      const fallbackVisitStaff =
        l.siteVisitConductedByName
          ? fullStaffList.find(s => s.name.toLowerCase() === String(l.siteVisitConductedByName).trim().toLowerCase())
          : undefined;
      const targetStaff = matchedMembers[0] || fallbackVisitStaff;

      if (targetStaff) {
        const staffId = targetStaff.id;
        const p = perf[staffId] || { revenue: 0, units: 0, visits: 0, calls: 0 };

        if (!isCancelledBookingRecord(l) && (isLeadBookingConfirmed(l) || isBookingConfirmed(l))) {
          const bookingDate =
            (l as any).bookingSubmittedAt ||
            l.bookedAt ||
            l.bookingApprovalRequestedAt ||
            l.createdDate ||
            l.createdAt;
          if (matchesSelectedPeriod(bookingDate)) {
            const val = resolveOfficialAgreementValue(l);
            p.revenue += val;
            p.units += 1;
          }
        }

        // Count strictly per conducted site visit within the selected Month / Quarter / Year
        if (isLeadSiteVisitConducted(l) || isSiteVisitCompleted(l)) {
          const visitDate = l.siteVisitCompletedAt || l.nextFollowUpDate || l.createdDate || l.createdAt;
          if (matchesSelectedPeriod(visitDate)) {
            p.visits += 1;
          }
        }

        if (matchesSelectedPeriod((l as any).lastCallAt || l.createdDate || l.createdAt)) {
          p.calls += Number(l.callLogCount) || 0;
        }
        perf[staffId] = p;
      }
    });

    return perf;
  }, [fullStaffList, leads, selectedYear, selectedMonthId]);

  // Filtered staff list (Strictly excluding Sandeep Sharma as Admin, and strictly excluding Accounts & Finance staff)
  const userAssignedBranch = useMemo(() => {
    if (isAdminSandeep) return 'All';
    const nameLower = (currentUser?.name || '').toLowerCase();
    const locLower = (currentUser?.location || '').toLowerCase();

    if (nameLower.includes('pooja') || locLower.includes('boisar')) return 'Boisar';
    if (nameLower.includes('nandani') || locLower.includes('saphale')) return 'Saphale';
    if (nameLower.includes('arvind') || locLower.includes('virar')) return 'Virar';
    if (nameLower.includes('shubham') || locLower.includes('palghar')) return 'Palghar';

    return currentUser?.location ? currentUser.location.split(' ')[0] : 'All';
  }, [currentUser, isAdminSandeep]);



  const filteredStaff = useMemo(() => {
    return fullStaffList
      .filter(s => s.id !== 'emp_1' && !s.name.toLowerCase().includes('sandeep sharma') && !isAccountStaff(s))
      .filter(s => {
        // Non-Admin, non-Branch-Head staff strictly view ONLY their own assigned targets
        if (isPersonalStaffViewer) {
          return s.id === currentUser?.id;
        }

        const q = searchTerm.toLowerCase().trim();
        const name = s.name.toLowerCase();
        const role = (s.role || s.designation || '').toLowerCase();
        const loc = (s.branch || s.location || '').toLowerCase();

        // Non-superadmin branch manager is strictly scoped to their branch staff
        if (!isAdminSandeep && userAssignedBranch !== 'All') {
          const bLower = userAssignedBranch.toLowerCase();
          if (!loc.includes(bLower) && s.id !== currentUser?.id) {
            return false;
          }
        }

        const matchesSearch = !q || name.includes(q) || role.includes(q) || loc.includes(q);
        const matchesBranch = branchFilter === 'All' || loc.includes(branchFilter.toLowerCase());
        const matchesRole = roleFilter === 'All' || role.includes(roleFilter.toLowerCase());

        return matchesSearch && matchesBranch && matchesRole;
      });
  }, [fullStaffList, searchTerm, branchFilter, roleFilter, isAdminSandeep, isPersonalStaffViewer, userAssignedBranch, currentUser]);

  // Total Target Aggregations for selected period & branch scope (Excluding non-sales Accounts staff)
  const totalAggregates = useMemo(() => {
    let totalRevenue = 0;
    let totalUnits = 0;
    let totalVisits = 0;
    let totalAchievedRevenue = 0;

    const scopedEmployees = (isBranchHeadViewer || isPersonalStaffViewer)
      ? filteredStaff
      : fullStaffList.filter(s => {
          if (s.id === 'emp_1' || s.name.toLowerCase().includes('sandeep sharma') || isAccountStaff(s)) return false;
          if (branchFilter !== 'All') {
            const loc = (s.branch || s.location || '').toLowerCase();
            return loc.includes(branchFilter.toLowerCase());
          }
          return true;
        });

    scopedEmployees.forEach(s => {
      const t = getStaffTargetForPeriod(s.id);
      totalRevenue += t.salesTarget || t.revenueTarget || 0;
      totalUnits += t.bookingUnitsTarget || 0;
      totalVisits += t.siteVisitsTarget || 0;
      totalAchievedRevenue += staffPerformanceMap[s.id]?.revenue || 0;
    });

    return {
      totalRevenue,
      totalUnits,
      totalVisits,
      totalAchievedRevenue,
      totalStaff: scopedEmployees.length
    };
  }, [targetsMap, fullStaffList, filteredStaff, branchFilter, isBranchHeadViewer, isPersonalStaffViewer, selectedYear, selectedMonthId, staffPerformanceMap]);

  // Compare official branch targets (visible strictly to Admin and respective Branch Head)
  const branchComparisons = useMemo(() => {
    if (!isAdminSandeep && !isBranchHeadViewer) {
      return [];
    }
    const branchNames =
      isBranchHeadViewer && userAssignedBranch !== 'All'
        ? [userAssignedBranch]
        : ['Boisar', 'Virar', 'Palghar', 'Saphale'];
    const curPeriod = `${selectedYear}-${selectedMonthId}`;
    return branchNames.map(bName => {
      const empSum = calculateBranchEmployeeTargetSum(bName, fullStaffList, targetsMap, curPeriod);
      const baseBranchTarget = branchTargetsMap[bName] || DEFAULT_BRANCH_TARGETS[bName] || {
        svTarget: empSum.totalSiteVisitsTarget || 50,
        bookingTarget: empSum.totalBookingUnitsTarget || 10,
        salesTarget: empSum.totalSalesTarget || 45000000,
        revenueTarget: empSum.totalRevenueTarget || 13500000,
      };
      const scaledBranchTarget = scaleBranchTargetForPeriod(baseBranchTarget, curPeriod);
      return getBranchTargetComparison(bName, scaledBranchTarget, empSum);
    });
  }, [branchTargetsMap, fullStaffList, targetsMap, selectedYear, selectedMonthId, isAdminSandeep, isBranchHeadViewer, userAssignedBranch]);

  const formatRupees = (amt: number) => {
    return formatINRCompact(amt);
  };

  if (!currentUser || isAccountantViewer) {
    return (
      <div className="p-12 text-center bg-white rounded-3xl border border-slate-200 shadow-xs space-y-3 font-sans my-8">
        <div className="w-14 h-14 rounded-2xl bg-rose-100 text-rose-600 flex items-center justify-center font-bold text-2xl mx-auto">🔒</div>
        <h3 className="text-base font-black text-slate-900">Access Restricted</h3>
        <p className="text-xs text-slate-500 max-w-md mx-auto font-medium">
          Sales targets are not applicable for Accounts &amp; Finance profiles.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-6 animate-in fade-in duration-200 font-sans pb-12">
      {toastMsg && (
        <div className="flex items-center gap-2 p-3.5 bg-emerald-500 text-white rounded-2xl text-xs font-bold shadow-lg animate-in fade-in slide-in-from-top duration-200">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{toastMsg}</span>
        </div>
      )}

      {/* Page Header */}
      <PageHeader
        title={isPersonalStaffViewer ? 'My Assigned Targets' : 'Employee Target Assignment'}
        subtitle={
          isPersonalStaffViewer
            ? `View your monthly or yearly sales, unit, and site visit targets for ${activePeriodTitle}`
            : `Allocate and monitor monthly or yearly sales, unit, and site visit targets for ${activePeriodTitle}`
        }
        breadcrumbs={[{ label: 'Settings' }, { label: isPersonalStaffViewer ? 'My Targets' : 'Employee Targets' }]}
        icon={<Target className="w-5 h-5 text-indigo-600" />}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <div className="flex items-center gap-1.5 bg-slate-100 border border-slate-200 rounded-xl px-3 py-1.5 text-xs">
              <Calendar className="w-3.5 h-3.5 text-indigo-600" />
              <span className="text-slate-500 font-semibold">Year:</span>
              <select
                value={selectedYear}
                onChange={(e) => setSelectedYear(e.target.value)}
                className="bg-transparent text-slate-900 font-extrabold text-xs focus:outline-none cursor-pointer"
              >
                {CALENDAR_YEARS.map(y => (
                  <option key={y} value={y}>{y}</option>
                ))}
              </select>
            </div>
            {isAdminSandeep && (
              <button
                onClick={handleApplyBaselineAll}
                className="px-3.5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-xs transition-all flex items-center gap-1.5 cursor-pointer shadow-xs"
              >
                <Sparkles className="w-3.5 h-3.5 text-amber-200" />
                <span>Apply Baseline ({activePeriodTitle})</span>
              </button>
            )}
          </div>
        }
      />

      {/* Compact Period Selector */}
      <div className="bg-white p-3.5 rounded-2xl border border-slate-200 shadow-2xs space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-1.5">
            {CALENDAR_MONTHS.map(m => {
              const isActive = selectedMonthId === m.id;
              return (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => setSelectedMonthId(m.id)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                    isActive
                      ? 'bg-indigo-600 text-white shadow-xs'
                      : 'bg-slate-50 text-slate-600 hover:bg-slate-100 hover:text-slate-900 border border-slate-200/70'
                  }`}
                >
                  {m.short}
                </button>
              );
            })}
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            {QUARTER_PERIODS.map(q => {
              const isActive = selectedMonthId === q.id;
              return (
                <button
                  key={q.id}
                  type="button"
                  onClick={() => setSelectedMonthId(q.id)}
                  className={`px-2.5 py-1.5 rounded-lg text-[11px] font-bold transition-all cursor-pointer ${
                    isActive
                      ? 'bg-indigo-600 text-white shadow-xs ring-2 ring-indigo-200'
                      : 'bg-slate-100 text-slate-600 hover:bg-slate-200 hover:text-slate-900'
                  }`}
                >
                  {q.name}
                </button>
              );
            })}
          </div>
        </div>
        {(selectedMonthId.startsWith('Q') || selectedMonthId === 'Annual') && (
          <div className="flex items-center justify-between gap-2 pt-2 border-t border-slate-100 text-[11px] text-indigo-700 font-semibold">
            <span>
              Viewing <strong>{activePeriodTitle}</strong> — aggregating monthly targets &amp; live performance across{' '}
              {selectedMonthId === 'Annual' ? 'all 12 months (Jan–Dec)' : activePeriodTitle.replace(/\s+\d{4}$/, '')}.
            </span>
          </div>
        )}
      </div>

      {/* 3 Clean Summary KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-2xs flex items-center justify-between">
          <div>
            <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">Allocated Revenue Target</span>
            <p className="text-xl font-black text-slate-900 font-mono mt-0.5">{formatRupees(totalAggregates.totalRevenue)}</p>
            <span className="text-[11px] text-indigo-600 font-semibold block mt-0.5">
              {totalAggregates.totalStaff} Employees · {formatRupees(totalAggregates.totalAchievedRevenue)} Achieved
            </span>
          </div>
          <div className="w-10 h-10 rounded-xl bg-indigo-50 text-indigo-600 flex items-center justify-center shrink-0">
            <Target className="w-5 h-5" />
          </div>
        </div>

        <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-2xs flex items-center justify-between">
          <div>
            <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">Allocated Unit Bookings</span>
            <p className="text-xl font-black text-[#00AFD1] font-mono mt-0.5">{totalAggregates.totalUnits} Units</p>
            <span className="text-[11px] text-slate-500 font-medium block mt-0.5">Target property deals</span>
          </div>
          <div className="w-10 h-10 rounded-xl bg-cyan-50 text-[#00AFD1] flex items-center justify-center shrink-0">
            <Building2 className="w-5 h-5" />
          </div>
        </div>

        <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-2xs flex items-center justify-between">
          <div>
            <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">Total Site Visit Target</span>
            <p className="text-xl font-black text-emerald-600 font-mono mt-0.5">{totalAggregates.totalVisits} Visits</p>
            <span className="text-[11px] text-slate-500 font-medium block mt-0.5">Walkthrough quota</span>
          </div>
          <div className="w-10 h-10 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center shrink-0">
            <Users className="w-5 h-5" />
          </div>
        </div>
      </div>

      {/* Clean Branch Targets vs Employees Sum Strip (Admin & respective Branch Head only) */}
      {(isAdminSandeep || isBranchHeadViewer) && branchComparisons.length > 0 && (
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3">
          {branchComparisons.map((comp) => {
            const isSelected = branchFilter === comp.branchName;
            return (
              <button
                key={comp.branchName}
                type="button"
                onClick={() => setBranchFilter(prev => prev === comp.branchName ? 'All' : comp.branchName)}
                className={`text-left p-4 rounded-2xl border transition-all cursor-pointer space-y-2.5 ${
                  isSelected
                    ? 'border-indigo-600 bg-indigo-50/40 ring-2 ring-indigo-200 shadow-xs'
                    : 'border-slate-200 bg-white hover:border-slate-300 shadow-2xs'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-black text-slate-900 flex items-center gap-1.5">
                    <Building2 className="w-3.5 h-3.5 text-indigo-600" />
                    {comp.branchName}
                  </span>
                  <span className={`text-[10px] font-extrabold px-2 py-0.5 rounded-full ${
                    comp.salesAllocatedPct >= 95 && comp.salesAllocatedPct <= 105
                      ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                      : comp.salesAllocatedPct < 95
                      ? 'bg-amber-50 text-amber-700 border border-amber-200'
                      : 'bg-blue-50 text-blue-700 border border-blue-200'
                  }`}>
                    {comp.salesAllocatedPct}% Allocated
                  </span>
                </div>

                <div className="flex items-baseline justify-between text-xs font-mono pt-1 border-t border-slate-100">
                  <div>
                    <span className="text-[10px] font-sans text-slate-400 block">Branch Target</span>
                    <strong className="text-slate-900">{formatINRCompact(comp.branchTarget.salesTarget)}</strong>
                  </div>
                  <div className="text-right">
                    <span className="text-[10px] font-sans text-slate-400 block">Staff Sum ({comp.employeeSum.employeeCount})</span>
                    <strong className="text-indigo-600">{formatINRCompact(comp.employeeSum.totalSalesTarget)}</strong>
                  </div>
                </div>

                <div className="flex items-center justify-between text-[11px] text-slate-500 font-mono">
                  <span>Deals: <strong className="text-slate-800">{comp.employeeSum.totalBookingUnitsTarget}/{comp.branchTarget.bookingTarget}</strong></span>
                  <span>Visits: <strong className="text-slate-800">{comp.employeeSum.totalSiteVisitsTarget}/{comp.branchTarget.svTarget}</strong></span>
                </div>
              </button>
            );
          })}
        </div>
      )}

      {/* Staff Filter Toolbar & Table Card */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-2xs overflow-hidden">
        <div className="p-4 sm:p-5 border-b border-slate-100 flex flex-col md:flex-row md:items-center justify-between gap-3 bg-slate-50/50">
          <div>
            <h3 className="text-sm font-black text-slate-900 uppercase tracking-wide flex items-center gap-2">
              <Users className="w-4 h-4 text-indigo-600" />
              {isPersonalStaffViewer
                ? `My Target Summary — ${activePeriodTitle}`
                : `Employee Target Matrix — ${activePeriodTitle} (${filteredStaff.length} Employees)`}
            </h3>
            <p className="text-xs text-slate-400">
              {isPersonalStaffViewer
                ? `Your assigned sales revenue, booking unit, site visit, and daily call quotas for ${activePeriodTitle}`
                : `Click "Set Target" on any staff member to update individual sales revenue, unit, site visit, and call quotas for ${activePeriodTitle}`}
            </p>
          </div>

          {/* Search & Filters (hidden for personal single-employee view) */}
          {!isPersonalStaffViewer && (
            <div className="flex flex-wrap items-center gap-2">
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-2.5" />
                <input
                  type="text"
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  placeholder="Search staff name..."
                  className="pl-8 pr-3 py-1.5 text-xs border border-slate-200 rounded-xl focus:outline-none focus:border-indigo-500 bg-white"
                />
              </div>

              {isAdminSandeep && (
                <select
                  value={branchFilter}
                  onChange={(e) => setBranchFilter(e.target.value)}
                  className="text-xs border border-slate-200 rounded-xl px-2.5 py-1.5 bg-white font-semibold text-slate-700 focus:outline-none focus:border-indigo-500"
                >
                  <option value="All">All Locations</option>
                  <option value="Palghar">Palghar (HO)</option>
                  <option value="Boisar">Boisar</option>
                  <option value="Virar">Virar</option>
                  <option value="Saphale">Saphale</option>
                </select>
              )}

              <select
                value={roleFilter}
                onChange={(e) => setRoleFilter(e.target.value)}
                className="text-xs border border-slate-200 rounded-xl px-2.5 py-1.5 bg-white font-semibold text-slate-700 focus:outline-none focus:border-indigo-500"
              >
                <option value="All">All Roles</option>
                <option value="Sales Executive">Sales Executives</option>
                <option value="Telecaller">Telecallers</option>
                <option value="Manager">Managers & Heads</option>
              </select>
            </div>
          )}
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-xs text-left">
            <thead className="bg-slate-100/70 text-slate-500 uppercase tracking-wider text-[10px] font-black border-b border-slate-200">
              <tr>
                <th className="px-4 py-3.5">Employee Name</th>
                <th className="px-4 py-3.5">Designation & Location</th>
                <th className="px-4 py-3.5 text-right">Sales Target ({activePeriodTitle})</th>
                <th className="px-4 py-3.5 text-center">Unit Target</th>
                <th className="px-4 py-3.5 text-center">Site Visit Target</th>
                <th className="px-4 py-3.5 text-center">Daily Call Quota</th>
                <th className="px-4 py-3.5">Achievement Progress</th>
                <th className="px-4 py-3.5 text-center">Admin Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredStaff.map((staff) => {
                const target = getStaffTargetForPeriod(staff.id);
                const perf = staffPerformanceMap[staff.id] || { revenue: 0, units: 0, visits: 0, calls: 0 };
                
                const achievedInRupees = perf.revenue;
                const targetInRupees = Number(target.salesTarget ?? target.revenueTarget ?? 0) || 0;

                const realPct = targetInRupees > 0 ? Math.round((achievedInRupees / targetInRupees) * 100) : 0;

                return (
                  <tr key={staff.id} className="hover:bg-slate-50 transition-colors">
                    <td className="px-4 py-3.5">
                      <div className="flex items-center gap-2.5">
                        <img
                          src={staff.avatar || `https://ui-avatars.com/api/?name=${encodeURIComponent(staff.name)}&background=00AFD1&color=fff`}
                          alt={staff.name}
                          className="w-8 h-8 rounded-full border border-slate-200 object-cover shrink-0"
                        />
                        <div>
                          <p className="font-bold text-slate-800">{staff.name}</p>
                          <p className="text-[10px] text-slate-400 font-mono">{staff.email}</p>
                        </div>
                      </div>
                    </td>

                    <td className="px-4 py-3.5">
                      <p className="font-semibold text-slate-700 dark:text-slate-200">{staff.designation || staff.role}</p>
                      <p className="text-[10px] font-bold text-indigo-600 dark:text-indigo-300 flex items-center gap-1 mt-0.5">
                        <Building2 className="w-3 h-3 text-indigo-400" />
                        {staff.branch || staff.location || 'Palghar (HO)'}
                      </p>
                    </td>

                    <td className="px-4 py-3.5 text-right font-mono font-bold text-slate-900 dark:text-white">
                      <div>{formatRupees(target.salesTarget ?? target.revenueTarget ?? 0)}</div>
                      <div className="text-[10px] text-emerald-600 dark:text-emerald-400 font-bold">
                        Rev: {formatRupees(target.cashCollectionsTarget ?? Math.round((target.salesTarget ?? target.revenueTarget ?? 0) * 0.3))}
                      </div>
                    </td>

                    <td className="px-4 py-3.5 text-center font-bold text-slate-700 dark:text-slate-200">
                      <span className="px-2 py-0.5 rounded-md bg-blue-50 text-blue-700 border border-blue-200 dark:bg-blue-950/70 dark:text-blue-300 dark:border-blue-700/60">
                        {target.bookingUnitsTarget} Units
                      </span>
                    </td>

                    <td className="px-4 py-3.5 text-center font-bold text-slate-700 dark:text-slate-200">
                      <span className="px-2 py-0.5 rounded-md bg-emerald-50 text-emerald-700 border border-emerald-200 dark:bg-emerald-950/70 dark:text-emerald-300 dark:border-emerald-700/60">
                        {target.siteVisitsTarget} Visits
                      </span>
                    </td>

                    <td className="px-4 py-3.5 text-center font-bold text-slate-700 dark:text-slate-200 font-mono">
                      {target.callsTargetPerDay} Calls/Day
                    </td>

                    <td className="px-4 py-3.5 min-w-[170px]">
                      <div className="space-y-1">
                        <div className="flex justify-between items-center text-[10px] font-bold">
                          <span className="text-slate-600 dark:text-slate-300 font-mono">{formatRupees(achievedInRupees)} Achieved</span>
                          <span className="text-indigo-600 dark:text-indigo-300">{realPct}%</span>
                        </div>
                        <div className="w-full bg-slate-200 rounded-full h-2 overflow-hidden">
                          <div
                            className={`h-full rounded-full transition-all duration-300 ${
                              realPct >= 80 ? 'bg-emerald-500' : realPct >= 50 ? 'bg-amber-500' : 'bg-indigo-500'
                            }`}
                            style={{ width: `${Math.min(100, Math.max(0, realPct))}%` }}
                          />
                        </div>
                        <div className="flex justify-between text-[9px] text-slate-400 font-mono">
                          <span>{perf.units} / {target.bookingUnitsTarget} Units</span>
                          <span>{perf.visits} / {target.siteVisitsTarget} SV</span>
                        </div>
                      </div>
                    </td>

                    <td className="px-4 py-3.5 text-center">
                      {isAdminSandeep ? (
                        <div className="flex items-center justify-center gap-1.5">
                          <button
                            onClick={() => openEditModal(staff)}
                            className="px-3 py-1.5 rounded-xl bg-indigo-50 hover:bg-indigo-600 text-indigo-700 hover:text-white font-bold text-xs border border-indigo-200 transition-all cursor-pointer flex items-center gap-1"
                          >
                            <Edit3 className="w-3.5 h-3.5" />
                            <span>Set Target</span>
                          </button>
                          {!isAccountStaff(staff) && (target.salesTarget > 0 || target.bookingUnitsTarget > 0 || target.siteVisitsTarget > 0) && (
                            <button
                              type="button"
                              onClick={() => handleRemoveStaffTarget(staff)}
                              className="p-1.5 rounded-xl bg-rose-50 hover:bg-rose-600 text-rose-600 hover:text-white border border-rose-200 transition-all cursor-pointer"
                              title={`Remove target for ${staff.name}`}
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      ) : (
                        <span className="px-2.5 py-1 rounded-lg bg-slate-100 text-slate-500 text-[11px] font-bold">
                          View Only
                        </span>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* Target Edit Modal */}
      {editingStaff && (
        <div className="fixed inset-0 bg-slate-950/70 backdrop-blur-xs flex items-center justify-center p-4 z-50 animate-in fade-in duration-150">
          <div className="bg-white rounded-3xl border border-slate-200 shadow-2xl max-w-lg w-full p-6 space-y-5 font-sans">
            <div className="flex justify-between items-center border-b border-slate-100 pb-4">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-2xl bg-indigo-50 border border-indigo-100 flex items-center justify-center text-indigo-600 shrink-0 font-bold">
                  <Target className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-base font-black text-slate-900">Set Targets: {editingStaff.name}</h3>
                  <p className="text-xs text-indigo-600 font-bold">Period: {activePeriodTitle} · {editingStaff.branch || editingStaff.location}</p>
                </div>
              </div>

              <button
                onClick={() => setEditingStaff(null)}
                className="w-8 h-8 rounded-full hover:bg-slate-100 text-slate-400 hover:text-slate-700 flex items-center justify-center transition-colors cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {isAccountStaff(editingStaff) && (
              <div className="p-3.5 bg-rose-50 border border-rose-200 rounded-2xl text-xs space-y-2">
                <div className="flex items-center gap-2 text-rose-800 font-black">
                  <Shield className="w-4 h-4 text-rose-600" />
                  <span>Accounts & Finance Role — Target Bookings & Quotas Exempt</span>
                </div>
                <p className="text-rose-700 text-[11px] leading-relaxed">
                  Employees in Accounts & Finance ({editingStaff.name}) handle payment ledgers and finance, not property sales. All target bookings, sales revenue quotas, site visits, and calls are strictly set to 0.
                </p>
                <button
                  type="button"
                  onClick={() => {
                    setEditSalesTarget('0');
                    setEditRevTarget('0');
                    setEditUnitsTarget('0');
                    setEditVisitsTarget('0');
                    setEditCallsTarget('0');
                  }}
                  className="px-3 py-1.5 bg-rose-600 hover:bg-rose-700 text-white rounded-xl text-xs font-bold transition-all shadow-xs cursor-pointer"
                >
                  Clear All Targets to 0 (Exempt)
                </button>
              </div>
            )}

            <form onSubmit={handleSaveStaffTarget} className="space-y-4 text-xs">
              <div className="flex items-end justify-between gap-3">
                <div className="flex-1">
                  <label className="block font-bold text-slate-700 mb-1">Target Calendar Period</label>
                  <input
                    type="text"
                    disabled
                    value={activePeriodTitle}
                    className="w-full bg-slate-100 border border-slate-200 rounded-xl px-3 py-2 text-slate-900 font-bold"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Input Unit</label>
                  <div className="flex items-center bg-slate-100 p-0.5 rounded-xl border border-slate-200">
                    <button
                      type="button"
                      onClick={() => {
                        if (targetUnit !== 'lakhs') {
                          setEditSalesTarget(v => v ? String(Number(((Number(v) || 0) * 100).toFixed(2))) : '0');
                          setEditRevTarget(v => v ? String(Number(((Number(v) || 0) * 100).toFixed(2))) : '0');
                          setTargetUnit('lakhs');
                        }
                      }}
                      className={`px-2.5 py-1.5 rounded-lg text-[11px] font-black cursor-pointer transition-all ${
                        targetUnit === 'lakhs' ? 'bg-indigo-600 text-white shadow-xs' : 'text-slate-600'
                      }`}
                    >
                      Lakhs (L)
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        if (targetUnit !== 'cr') {
                          setEditSalesTarget(v => v ? String(Number(((Number(v) || 0) / 100).toFixed(2))) : '0');
                          setEditRevTarget(v => v ? String(Number(((Number(v) || 0) / 100).toFixed(2))) : '0');
                          setTargetUnit('cr');
                        }
                      }}
                      className={`px-2.5 py-1.5 rounded-lg text-[11px] font-black cursor-pointer transition-all ${
                        targetUnit === 'cr' ? 'bg-indigo-600 text-white shadow-xs' : 'text-slate-600'
                      }`}
                    >
                      Crores (Cr)
                    </button>
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">
                    Sales Target ({targetUnit === 'lakhs' ? 'in ₹ Lakhs' : 'in ₹ Cr'}) *
                  </label>
                  <input
                    type="text"
                    inputMode="decimal"
                    placeholder={targetUnit === 'lakhs' ? 'e.g. 50 (50L) or 200 (2 Cr)' : 'e.g. 2.5'}
                    value={editSalesTarget}
                    onChange={(e) => {
                      const val = e.target.value.replace(/[^0-9.]/g, '');
                      setEditSalesTarget(val);
                      setEditRevTarget(val ? String(Number(((Number(val) || 0) * 0.3).toFixed(2))) : '');
                    }}
                    className="w-full bg-white border border-slate-200 rounded-xl px-3 py-2 text-slate-900 font-bold font-mono focus:outline-none focus:border-indigo-500"
                  />
                  <span className="text-[10px] text-indigo-600 font-bold block mt-0.5">
                    = {formatINRCompact((Number(editSalesTarget) || 0) * (targetUnit === 'lakhs' ? 100000 : 10000000))} ({formatRupees(Math.round((Number(editSalesTarget) || 0) * (targetUnit === 'lakhs' ? 100000 : 10000000)))})
                  </span>
                </div>

                <div>
                  <label className="block font-bold text-slate-700 mb-1">
                    Revenue Target ({targetUnit === 'lakhs' ? 'in ₹ Lakhs' : 'in ₹ Cr'}) *
                  </label>
                  <input
                    type="text"
                    inputMode="decimal"
                    placeholder={targetUnit === 'lakhs' ? 'e.g. 15 (15L) or 60 (60L)' : 'e.g. 0.75'}
                    value={editRevTarget}
                    onChange={(e) => setEditRevTarget(e.target.value.replace(/[^0-9.]/g, ''))}
                    className="w-full bg-white border border-slate-200 rounded-xl px-3 py-2 text-slate-900 font-bold font-mono focus:outline-none focus:border-emerald-500"
                  />
                  <span className="text-[10px] text-emerald-600 font-bold block mt-0.5">
                    = {formatINRCompact((Number(editRevTarget) || 0) * (targetUnit === 'lakhs' ? 100000 : 10000000))} ({formatRupees(Math.round((Number(editRevTarget) || 0) * (targetUnit === 'lakhs' ? 100000 : 10000000)))})
                  </span>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Booked Units Target *</label>
                  <input
                    type="text"
                    inputMode="numeric"
                    placeholder="e.g. 6"
                    value={editUnitsTarget}
                    onChange={(e) => setEditUnitsTarget(e.target.value.replace(/[^0-9]/g, ''))}
                    className="w-full bg-white border border-slate-200 rounded-xl px-3 py-2 text-slate-900 font-bold font-mono focus:outline-none focus:border-indigo-500"
                  />
                  <span className="text-[10px] text-slate-500 font-medium block mt-0.5">
                    {Number(editUnitsTarget) || 0} Closed Deals
                  </span>
                </div>

                <div>
                  <label className="block font-bold text-slate-700 mb-1">Site Visits Target *</label>
                  <input
                    type="text"
                    inputMode="numeric"
                    placeholder="e.g. 20"
                    value={editVisitsTarget}
                    onChange={(e) => setEditVisitsTarget(e.target.value.replace(/[^0-9]/g, ''))}
                    className="w-full bg-white border border-slate-200 rounded-xl px-3 py-2 text-slate-900 font-bold font-mono focus:outline-none focus:border-indigo-500"
                  />
                  <span className="text-[10px] text-slate-500 font-medium block mt-0.5">
                    {Number(editVisitsTarget) || 0} Completed SVs
                  </span>
                </div>

                <div>
                  <label className="block font-bold text-slate-700 mb-1">Daily Call Quota *</label>
                  <input
                    type="text"
                    inputMode="numeric"
                    placeholder="e.g. 40"
                    value={editCallsTarget}
                    onChange={(e) => setEditCallsTarget(e.target.value.replace(/[^0-9]/g, ''))}
                    className="w-full bg-white border border-slate-200 rounded-xl px-3 py-2 text-slate-900 font-bold font-mono focus:outline-none focus:border-indigo-500"
                  />
                  <span className="text-[10px] text-slate-500 font-medium block mt-0.5">
                    {Number(editCallsTarget) || 0} Calls/Day
                  </span>
                </div>
              </div>

              <div className="bg-emerald-50/70 p-3 rounded-2xl border border-emerald-100 space-y-1">
                <p className="text-[11px] font-bold text-emerald-900 flex items-center gap-1.5">
                  <Shield className="w-3.5 h-3.5 text-emerald-600" />
                  Estimated Cash Collection Target
                </p>
                <p className="text-xs text-emerald-700 font-mono font-bold">
                  {formatRupees(Math.round((Number(editRevTarget) || 0) * (targetUnit === 'lakhs' ? 100000 : 10000000)))} (Collection & Revenue Quota)
                </p>
              </div>

              <div className="flex justify-between items-center gap-2 pt-2 border-t border-slate-100">
                {!isAccountStaff(editingStaff) ? (
                  <button
                    type="button"
                    onClick={() => handleRemoveStaffTarget(editingStaff)}
                    className="px-3 py-2 rounded-xl bg-rose-50 hover:bg-rose-100 border border-rose-200 text-rose-700 font-bold flex items-center gap-1.5 transition-colors cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>Remove Target</span>
                  </button>
                ) : <div />}
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setEditingStaff(null)}
                    className="px-4 py-2 rounded-xl border border-slate-200 text-slate-600 font-bold hover:bg-slate-50 transition-colors cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className="px-5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white font-bold flex items-center gap-1.5 transition-colors cursor-pointer shadow-md"
                  >
                  <Save className="w-4 h-4" /> Save Target for {activePeriodTitle}
                  </button>
                </div>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
