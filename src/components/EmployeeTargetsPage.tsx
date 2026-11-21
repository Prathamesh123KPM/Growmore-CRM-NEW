import React, { useState, useMemo } from 'react';
import PageHeader from './pages/PageHeader';
import { Target, Users, Search, Building2, CheckCircle2, Edit3, Save, X, Shield, Sparkles, Calendar, ChevronLeft, ChevronRight } from 'lucide-react';
import { Staff, Lead } from '../types';
import { INITIAL_STAFF, updateStoredStaff } from '../data';
import { 
  getStoredEmployeeTargets, 
  saveStoredEmployeeTargets, 
  subscribeToEmployeeTargets, 
  getStoredBranchTargets, 
  saveStoredBranchTargets,
  subscribeToBranchTargets,
  calculateBranchEmployeeTargetSum,
  getBranchTargetComparison
} from '../services/targetService';
import { BranchTargetConfig, DEFAULT_BRANCH_TARGETS } from './BranchesView';
import { parseAgreementValue, isSiteVisitCompleted, isBookingConfirmed } from '../leadRouting';
import { isLeadSiteVisitConducted, isLeadBookingConfirmed } from '../services/crmMetricsService';
import { formatINRCompact } from '../utils/formatUtils';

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

  // Load employee targets map from storage/targetService (strictly excluding Accounts)
  const [targetsMap, setTargetsMap] = useState<Record<string, EmployeeTargetConfig>>(() => {
    const saved = getStoredEmployeeTargets();
    if (saved && Object.keys(saved).length > 0) {
      const cleaned = { ...saved };
      Object.keys(cleaned).forEach(key => {
        if (key.includes('emp_accounts') || key.includes('emp_20') || key.includes('nandani jha')) {
          delete cleaned[key];
        }
      });
      return cleaned;
    }

    const initialMap: Record<string, EmployeeTargetConfig> = {};
    allStaff.forEach(s => {
      if (isAccountStaff(s)) return;
      const def = DEFAULT_EMPLOYEE_TARGETS[s.id] || {};
      initialMap[s.id] = {
        staffId: s.id,
        staffName: s.name,
        targetMonth: `${defaultYear}-${defaultMonthId}`,
        revenueTarget: def.revenueTarget || 15000000,
        bookingUnitsTarget: def.bookingUnitsTarget || 4,
        siteVisitsTarget: def.siteVisitsTarget || 15,
        callsTargetPerDay: def.callsTargetPerDay || 40,
        cashCollectionsTarget: Math.round((def.revenueTarget || 15000000) * 0.3)
      };
    });
    return initialMap;
  });

  // Automatically cleanse any historical targets stored for Account personnel
  React.useEffect(() => {
    try {
      const saved = getStoredEmployeeTargets();
      let changed = false;
      const cleaned = { ...saved };
      ['emp_accounts', 'emp_20', 'nandani jha', 'nandani.jha@growmore.com', 'accounts@growmore.com'].forEach(id => {
        if (cleaned[id]) {
          delete cleaned[id];
          changed = true;
        }
      });
      Object.keys(cleaned).forEach(k => {
        if (k.includes('emp_accounts') || k.includes('emp_20') || k.includes('nandani jha')) {
          delete cleaned[k];
          changed = true;
        }
      });
      if (changed) {
        saveStoredEmployeeTargets(cleaned);
        setTargetsMap(cleaned);
      }
    } catch (e) {}
  }, []);

  React.useEffect(() => {
    return subscribeToEmployeeTargets((updated) => {
      const cleaned = { ...updated };
      Object.keys(cleaned).forEach(k => {
        if (k.includes('emp_accounts') || k.includes('emp_20') || k.includes('nandani jha')) {
          delete cleaned[k];
        }
      });
      setTargetsMap(prev => ({ ...prev, ...cleaned }));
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
  const [editSalesTarget, setEditSalesTarget] = useState<string | number>('25000000');
  const [editRevTarget, setEditRevTarget] = useState<string | number>('7500000');
  const [editUnitsTarget, setEditUnitsTarget] = useState<string | number>('4');
  const [editVisitsTarget, setEditVisitsTarget] = useState<string | number>('15');
  const [editCallsTarget, setEditCallsTarget] = useState<string | number>('40');
  const [toastMsg, setToastMsg] = useState('');

  const isAdminSandeep = currentUser?.role === 'Super Admin' ||
    currentUser?.role === 'Director' ||
    currentUser?.id === 'emp_1' ||
    (currentUser?.name || '').toLowerCase().includes('sandeep sharma');

  const activePeriodTitle = useMemo(() => {
    const mObj = CALENDAR_MONTHS.find(m => m.id === selectedMonthId);
    if (mObj) return `${mObj.name} ${selectedYear}`;
    const qObj = QUARTER_PERIODS.find(q => q.id === selectedMonthId);
    if (qObj) return `${qObj.name} ${selectedYear}`;
    return `${selectedMonthId} ${selectedYear}`;
  }, [selectedMonthId, selectedYear]);

  // Save targets map to localStorage and broadcast
  const saveTargets = (updatedMap: Record<string, EmployeeTargetConfig>) => {
    setTargetsMap(updatedMap);
    saveStoredEmployeeTargets(updatedMap);
  };

  const getStaffTargetForPeriod = (staffId: string): EmployeeTargetConfig => {
    const sObj = fullStaffList.find(s => s.id === staffId);
    if (isAccountStaff(sObj)) {
      return {
        staffId,
        staffName: sObj?.name || '',
        targetMonth: `${selectedYear}-${selectedMonthId}`,
        salesTarget: 0,
        revenueTarget: 0,
        bookingUnitsTarget: 0,
        siteVisitsTarget: 0,
        callsTargetPerDay: 0,
        cashCollectionsTarget: 0
      };
    }

    const key = `${selectedYear}-${selectedMonthId}_${staffId}`;
    if (targetsMap[key]) return targetsMap[key];
    if (targetsMap[staffId]) return targetsMap[staffId];

    const def = DEFAULT_EMPLOYEE_TARGETS[staffId] || {};
    return {
      staffId,
      staffName: '',
      targetMonth: `${selectedYear}-${selectedMonthId}`,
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
    const sl = currentT.salesTarget || currentT.revenueTarget || 20000000;
    const rv = currentT.cashCollectionsTarget || Math.round(sl * 0.3);
    setEditingStaff(staff);
    setEditSalesTarget(String(sl));
    setEditRevTarget(String(rv));
    setEditUnitsTarget(currentT.bookingUnitsTarget != null ? String(currentT.bookingUnitsTarget) : '4');
    setEditVisitsTarget(currentT.siteVisitsTarget != null ? String(currentT.siteVisitsTarget) : '15');
    setEditCallsTarget(currentT.callsTargetPerDay != null ? String(currentT.callsTargetPerDay) : '40');
  };

  const handleSaveStaffTarget = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingStaff) return;

    const periodKey = `${selectedYear}-${selectedMonthId}_${editingStaff.id}`;
    const nowKey = `${defaultYear}-${defaultMonthId}_${editingStaff.id}`;

    const numSales = Number(editSalesTarget) || Number(editRevTarget) || 0;
    const numRev = Number(editRevTarget) || Math.round(numSales * 0.3);
    const numUnits = Number(editUnitsTarget) || 0;
    const numVisits = Number(editVisitsTarget) || 0;
    const numCalls = Number(editCallsTarget) || 0;

    const updated: EmployeeTargetConfig = {
      staffId: editingStaff.id,
      staffName: editingStaff.name,
      targetMonth: `${selectedYear}-${selectedMonthId}`,
      salesTarget: numSales,
      revenueTarget: numSales,
      bookingUnitsTarget: numUnits,
      siteVisitsTarget: numVisits,
      callsTargetPerDay: numCalls,
      cashCollectionsTarget: numRev
    };

    const newMap = {
      ...targetsMap,
      [periodKey]: updated,
      [nowKey]: updated,
      [editingStaff.id]: updated,
      [(editingStaff.name || '').toLowerCase()]: updated
    };

    saveTargets(newMap);

    // CRITICAL: Saving an employee target must NEVER overwrite the branch record.
    // Branch targets are stored separately from employee targets.

    const updatedStaffMember = {
      ...editingStaff,
      salesTarget: numSales,
      siteVisitsCount: numVisits,
      targetLeads: numUnits,
    };
    if (onUpdateStaff) onUpdateStaff(updatedStaffMember);
    updateStoredStaff(updatedStaffMember);

    setToastMsg(`Target updated for ${editingStaff.name} (${activePeriodTitle})!`);
    setTimeout(() => setToastMsg(''), 3500);
    setEditingStaff(null);
  };

  // Combine allStaff with INITIAL_STAFF to guarantee 100% complete employee list
  const fullStaffList = useMemo(() => {
    const existing = new Map(allStaff.map(s => [s.id, s]));
    INITIAL_STAFF.forEach(s => {
      if (!existing.has(s.id)) {
        existing.set(s.id, s);
      }
    });
    return Array.from(existing.values());
  }, [allStaff]);

  const handleApplyBaselineAll = () => {
    if (!window.confirm(`Apply baseline target (₹1.50 Cr Revenue, 4 Units, 15 Site Visits, 40 Calls/Day) to all sales employees for ${activePeriodTitle}?`)) return;

    const newMap = { ...targetsMap };
    fullStaffList
      .filter(s => s.id !== 'emp_1' && !s.name.toLowerCase().includes('sandeep sharma') && !isAccountStaff(s))
      .forEach(s => {
        const key = `${selectedYear}-${selectedMonthId}_${s.id}`;
        newMap[key] = {
          staffId: s.id,
          staffName: s.name,
          targetMonth: `${selectedYear}-${selectedMonthId}`,
          revenueTarget: 15000000,
          bookingUnitsTarget: 4,
          siteVisitsTarget: 15,
          callsTargetPerDay: 40,
          cashCollectionsTarget: 4500000
        };
      });

    saveTargets(newMap);
    setToastMsg(`Applied standard baseline target to all sales employees for ${activePeriodTitle}!`);
    setTimeout(() => setToastMsg(''), 3500);
  };

  // Staff Performance Calculations derived from leads for the selected period
  const staffPerformanceMap = useMemo(() => {
    const perf: Record<string, { revenue: number; units: number; visits: number; calls: number }> = {};

    fullStaffList.forEach(s => {
      perf[s.id] = { revenue: 0, units: 0, visits: 0, calls: 0 };
    });

    leads.forEach(l => {
      const assignedName = (l.assignedTo || l.siteVisitConductedByName || '').toLowerCase();
      const matchStaff = fullStaffList.find(s => s.name.toLowerCase() === assignedName || s.id === l.assignedStaffId);

      if (matchStaff) {
        const staffId = matchStaff.id;
        const p = perf[staffId] || { revenue: 0, units: 0, visits: 0, calls: 0 };

        if (isLeadBookingConfirmed(l) || isBookingConfirmed(l)) {
          const val = parseAgreementValue(l.bookingAgreementValue || l.bookingValue || l.budget) || 4500000;
          p.revenue += val;
          p.units += 1;
        }

        // Count strictly per conducted site visit (not scheduled, not entire assigned pool, not per activity row)
        if (isLeadSiteVisitConducted(l) || isSiteVisitCompleted(l)) {
          p.visits += 1;
        }

        p.calls += (l.callLogCount || Math.floor(Math.random() * 25) + 15);
      }
    });

    return perf;
  }, [fullStaffList, leads]);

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
        const q = searchTerm.toLowerCase().trim();
        const name = s.name.toLowerCase();
        const role = (s.role || s.designation || '').toLowerCase();
        const loc = (s.location || '').toLowerCase();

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
  }, [fullStaffList, searchTerm, branchFilter, roleFilter, isAdminSandeep, userAssignedBranch, currentUser]);

  // Total Target Aggregations for selected period (Excluding non-sales Accounts staff)
  const totalAggregates = useMemo(() => {
    let totalRevenue = 0;
    let totalUnits = 0;
    let totalVisits = 0;

    const employeeStaff = fullStaffList.filter(s => s.id !== 'emp_1' && !s.name.toLowerCase().includes('sandeep sharma') && !isAccountStaff(s));

    employeeStaff.forEach(s => {
      const t = getStaffTargetForPeriod(s.id);
      totalRevenue += t.revenueTarget || 0;
      totalUnits += t.bookingUnitsTarget || 0;
      totalVisits += t.siteVisitsTarget || 0;
    });

    return {
      totalRevenue,
      totalUnits,
      totalVisits,
      totalStaff: employeeStaff.length
    };
  }, [targetsMap, fullStaffList, selectedYear, selectedMonthId]);

  // Compare official branch targets against the sum of its employees' targets
  const branchComparisons = useMemo(() => {
    const branchNames = ['Boisar', 'Virar', 'Palghar', 'Saphale'];
    const curPeriod = `${selectedYear}-${selectedMonthId}`;
    return branchNames.map(bName => {
      const bTarget = branchTargetsMap[bName] || DEFAULT_BRANCH_TARGETS[bName] || { svTarget: 50, bookingTarget: 10, salesTarget: 45000000, revenueTarget: 13500000 };
      const empSum = calculateBranchEmployeeTargetSum(bName, fullStaffList, targetsMap, curPeriod);
      return getBranchTargetComparison(bName, bTarget, empSum);
    });
  }, [branchTargetsMap, fullStaffList, targetsMap, selectedYear, selectedMonthId]);

  const formatRupees = (amt: number) => {
    return formatINRCompact(amt);
  };

  if (!isAdminSandeep) {
    return (
      <div className="p-12 text-center bg-white rounded-3xl border border-slate-200 shadow-xs space-y-3 font-sans my-8">
        <div className="w-14 h-14 rounded-2xl bg-rose-100 text-rose-600 flex items-center justify-center font-bold text-2xl mx-auto">🔒</div>
        <h3 className="text-base font-black text-slate-900">Access Restricted to Admin Sandeep Sharma</h3>
        <p className="text-xs text-slate-500 max-w-md mx-auto font-medium">
          The Staff & Employee Target Assignment portal is strictly reserved for Admin Sandeep Sharma. Please log in as Sandeep Sharma Admin to assign and manage targets for employees.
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
        title="Employee Target Assignment & Calendar Matrix"
        subtitle="Set, allocate, and monitor monthly/yearly sales revenue targets, property unit quotas, site visits, and daily calls for all CRM staff"
        breadcrumbs={[{ label: 'Settings' }, { label: 'Employee Targets' }]}
        badge={{ text: 'Sandeep Admin Portal', variant: 'rose' }}
        icon={<Target className="w-5 h-5 text-rose-500" />}
      />

      {/* Target Period & Controls Header Banner */}
      <div className="bg-gradient-to-r from-slate-900 via-slate-900 to-indigo-950 p-5 rounded-2xl border border-indigo-500/30 text-white flex flex-col lg:flex-row items-start lg:items-center justify-between gap-4 shadow-xl">
        <div className="flex items-center gap-3">
          <div className="w-11 h-11 rounded-2xl bg-indigo-500/20 border border-indigo-500/40 flex items-center justify-center shrink-0">
            <Shield className="w-6 h-6 text-indigo-400" />
          </div>
          <div>
            <h3 className="text-sm font-black tracking-tight text-white flex items-center gap-2">
              <span>Admin Employee Target Allocation</span>
              <span className="text-[10px] bg-indigo-500/30 text-indigo-300 px-2.5 py-0.5 rounded-full border border-indigo-500/40 font-mono">
                Sandeep Sharma Admin
              </span>
            </h3>
            <p className="text-xs text-slate-300 mt-0.5">
              Target period active: <strong className="text-amber-400 font-mono">{activePeriodTitle}</strong>. Targets automatically calculate live achievements across all branches.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          {/* Target Year Selector */}
          <div className="flex items-center gap-2 bg-slate-800/90 border border-slate-700 rounded-xl px-3 py-1.5 text-xs">
            <Calendar className="w-4 h-4 text-amber-400" />
            <span className="text-slate-400 font-medium">Year:</span>
            <select
              value={selectedYear}
              onChange={(e) => setSelectedYear(e.target.value)}
              className="bg-transparent text-white font-black text-sm focus:outline-none cursor-pointer"
            >
              {CALENDAR_YEARS.map(y => (
                <option key={y} value={y} className="bg-slate-900 text-white">{y}</option>
              ))}
            </select>
          </div>

          <button
            onClick={handleApplyBaselineAll}
            className="px-3.5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white font-bold text-xs transition-all flex items-center gap-1.5 cursor-pointer shadow-md"
          >
            <Sparkles className="w-3.5 h-3.5 text-amber-300" />
            <span>Apply Baseline for {activePeriodTitle}</span>
          </button>
        </div>
      </div>

      {/* 🗓️ MONTH & QUARTER CALENDAR STRIP */}
      <div className="bg-white p-3 rounded-2xl border border-slate-200 shadow-2xs space-y-2">
        <div className="flex items-center justify-between px-1">
          <span className="text-xs font-black text-slate-800 uppercase tracking-wider flex items-center gap-2">
            <Calendar className="w-4 h-4 text-indigo-600" />
            Select Month / Period Calendar ({selectedYear})
          </span>
          <span className="text-xs font-bold text-indigo-600 font-mono bg-indigo-50 px-2.5 py-0.5 rounded-full border border-indigo-100">
            Active: {activePeriodTitle}
          </span>
        </div>

        {/* Months Bar */}
        <div className="grid grid-cols-4 sm:grid-cols-6 lg:grid-cols-12 gap-1.5">
          {CALENDAR_MONTHS.map(m => {
            const isActive = selectedMonthId === m.id;
            return (
              <button
                key={m.id}
                type="button"
                onClick={() => setSelectedMonthId(m.id)}
                className={`py-2 px-2 rounded-xl text-xs font-bold transition-all cursor-pointer text-center flex flex-col items-center justify-center ${
                  isActive
                    ? 'bg-indigo-600 text-white shadow-md scale-105 ring-2 ring-indigo-300'
                    : 'bg-slate-50 text-slate-700 hover:bg-slate-100 hover:text-slate-900 border border-slate-200/70'
                }`}
              >
                <span className="text-[11px] font-black">{m.short}</span>
                <span className={`text-[9px] font-mono mt-0.5 ${isActive ? 'text-indigo-200' : 'text-slate-400'}`}>
                  {selectedYear}
                </span>
              </button>
            );
          })}
        </div>

        {/* Quarters & Annual Strip */}
        <div className="flex flex-wrap items-center gap-1.5 pt-1 border-t border-slate-100">
          <span className="text-[10px] font-black text-slate-400 uppercase tracking-wider mr-1">Quarters & Annual:</span>
          {QUARTER_PERIODS.map(q => {
            const isActive = selectedMonthId === q.id;
            return (
              <button
                key={q.id}
                type="button"
                onClick={() => setSelectedMonthId(q.id)}
                className={`px-3 py-1 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                  isActive
                    ? 'bg-slate-900 text-white shadow-xs font-black'
                    : 'bg-slate-100 text-slate-600 hover:bg-slate-200 hover:text-slate-900'
                }`}
              >
                {q.name}
              </button>
            );
          })}
        </div>
      </div>

      {/* 4 Key Aggregation Summary Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white p-4.5 rounded-2xl border border-slate-200 shadow-2xs space-y-1 hover:border-indigo-500 transition-all">
          <span className="text-[10px] font-black text-slate-400 uppercase tracking-wider block">Total Allocated Revenue Target</span>
          <p className="text-xl font-black text-slate-900 font-mono">{formatRupees(totalAggregates.totalRevenue)}</p>
          <span className="text-[10px] text-indigo-600 font-bold block">Assigned across {totalAggregates.totalStaff} Employees</span>
        </div>

        <div className="bg-white p-4.5 rounded-2xl border border-slate-200 shadow-2xs space-y-1 hover:border-[#00AFD1] transition-all">
          <span className="text-[10px] font-black text-slate-400 uppercase tracking-wider block">Total Allocated Unit Bookings</span>
          <p className="text-xl font-black text-[#00AFD1] font-mono">{totalAggregates.totalUnits} Units</p>
          <span className="text-[10px] text-slate-400 font-bold block">Target property deals</span>
        </div>

        <div className="bg-white p-4.5 rounded-2xl border border-slate-200 shadow-2xs space-y-1 hover:border-emerald-500 transition-all">
          <span className="text-[10px] font-black text-slate-400 uppercase tracking-wider block">Total Site Visit Target</span>
          <p className="text-xl font-black text-emerald-600 font-mono">{totalAggregates.totalVisits} Walkthroughs</p>
          <span className="text-[10px] text-emerald-600 font-bold block">Client walkthrough quota</span>
        </div>

        <div className="bg-white p-4.5 rounded-2xl border border-slate-200 shadow-2xs space-y-1 hover:border-purple-500 transition-all">
          <span className="text-[10px] font-black text-slate-400 uppercase tracking-wider block">Target Period Calendar</span>
          <p className="text-xl font-black text-purple-700 font-mono">{activePeriodTitle}</p>
          <span className="text-[10px] text-slate-400 font-bold block">Active tracking period</span>
        </div>
      </div>

      {/* 🏢 BRANCH TARGETS VS EMPLOYEES TARGET SUM (ISOLATED COMPARISON MATRIX) */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-2xs p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-slate-100 pb-3">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-purple-50 text-purple-700 border border-purple-200 flex items-center justify-center font-bold text-sm">
              <Building2 className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-sm font-black text-slate-900 tracking-tight flex items-center gap-2">
                <span>Branch Targets vs Employees Target Sum</span>
                <span className="text-[10px] bg-purple-100 text-purple-700 px-2 py-0.5 rounded-full font-bold">
                  Separate Storage
                </span>
              </h3>
              <p className="text-xs text-slate-500 font-medium">
                Official branch targets are stored separately from employee targets. Updating employee targets will never overwrite branch records.
              </p>
            </div>
          </div>
          <div className="text-xs text-slate-500 font-medium">
            Active Period: <strong className="text-indigo-600 font-mono">{activePeriodTitle}</strong>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-3.5">
          {branchComparisons.map((comp) => {
            const isSelected = branchFilter === comp.branchName;
            return (
              <div 
                key={comp.branchName}
                onClick={() => setBranchFilter(prev => prev === comp.branchName ? 'All' : comp.branchName)}
                className={`p-4 rounded-xl border transition-all cursor-pointer space-y-2.5 ${
                  isSelected 
                    ? 'border-indigo-600 bg-indigo-50/40 ring-2 ring-indigo-200 shadow-xs' 
                    : 'border-slate-200 bg-slate-50/50 hover:bg-white hover:border-slate-300'
                }`}
              >
                <div className="flex items-center justify-between">
                  <span className="text-xs font-black text-slate-900 flex items-center gap-1.5">
                    <Building2 className="w-3.5 h-3.5 text-purple-600" />
                    {comp.branchName} Branch
                  </span>
                  <span className={`text-[9.5px] font-black px-2 py-0.5 rounded-full ${
                    comp.salesAllocatedPct >= 95 && comp.salesAllocatedPct <= 105
                      ? 'bg-emerald-100 text-emerald-800 border border-emerald-200'
                      : comp.salesAllocatedPct < 95
                      ? 'bg-amber-100 text-amber-800 border border-amber-200'
                      : 'bg-blue-100 text-blue-800 border border-blue-200'
                  }`}>
                    {comp.salesAllocatedPct}% Allocated
                  </span>
                </div>

                <div className="space-y-1.5 text-xs">
                  {/* Sales Target Comparison */}
                  <div className="bg-white p-2 rounded-lg border border-slate-200/70 space-y-0.5">
                    <span className="text-[9.5px] font-bold text-slate-400 uppercase tracking-wider block">Gross Sales</span>
                    <div className="flex items-center justify-between font-mono">
                      <span className="text-slate-500 text-[11px]">Branch Target:</span>
                      <strong className="text-purple-700 text-xs">{formatINRCompact(comp.branchTarget.salesTarget)}</strong>
                    </div>
                    <div className="flex items-center justify-between font-mono border-t border-slate-100 pt-0.5">
                      <span className="text-slate-500 text-[11px]">Employees Sum:</span>
                      <strong className="text-indigo-600 text-xs">{formatINRCompact(comp.employeeSum.totalSalesTarget)}</strong>
                    </div>
                  </div>

                  {/* Deals & SVs Comparison */}
                  <div className="grid grid-cols-2 gap-1.5 text-[11px] font-mono">
                    <div className="bg-white p-1.5 rounded-lg border border-slate-200/70 text-center">
                      <span className="text-[9px] font-bold text-slate-400 block font-sans uppercase">Deals Target</span>
                      <div className="mt-0.5">
                        <span className="text-blue-700 font-bold">{comp.branchTarget.bookingTarget}</span>
                        <span className="text-slate-400 mx-1">/</span>
                        <span className="text-indigo-600 font-bold">{comp.employeeSum.totalBookingUnitsTarget} Sum</span>
                      </div>
                    </div>
                    <div className="bg-white p-1.5 rounded-lg border border-slate-200/70 text-center">
                      <span className="text-[9px] font-bold text-slate-400 block font-sans uppercase">Site Visits</span>
                      <div className="mt-0.5">
                        <span className="text-purple-700 font-bold">{comp.branchTarget.svTarget}</span>
                        <span className="text-slate-400 mx-1">/</span>
                        <span className="text-indigo-600 font-bold">{comp.employeeSum.totalSiteVisitsTarget} Sum</span>
                      </div>
                    </div>
                  </div>
                </div>

                <div className="flex items-center justify-between pt-1 text-[10px] text-slate-500">
                  <span>{comp.employeeSum.employeeCount} Staff Members</span>
                  <span className="font-bold text-indigo-600 hover:underline">
                    {isSelected ? '✓ Filtered' : 'Filter by branch →'}
                  </span>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Staff Filter Toolbar & Table Card */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-2xs overflow-hidden">
        <div className="p-4 sm:p-5 border-b border-slate-100 flex flex-col md:flex-row md:items-center justify-between gap-3 bg-slate-50/50">
          <div>
            <h3 className="text-sm font-black text-slate-900 uppercase tracking-wide flex items-center gap-2">
              <Users className="w-4 h-4 text-indigo-600" />
              Employee Target Matrix — {activePeriodTitle} ({filteredStaff.length} Employees)
            </h3>
            <p className="text-xs text-slate-400">Click "Set Target" on any staff member to update individual sales revenue, unit, site visit, and call quotas for {activePeriodTitle}</p>
          </div>

          {/* Search & Filters */}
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
                const rawTarget = Number(target.salesTarget || target.revenueTarget) || 15000000;
                const targetInRupees = rawTarget > 0 && rawTarget < 100
                  ? rawTarget * 10000000
                  : (rawTarget >= 100 && rawTarget <= 10000 ? rawTarget * 100000 : rawTarget);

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
                        {staff.location || 'Palghar (HO)'}
                      </p>
                    </td>

                    <td className="px-4 py-3.5 text-right font-mono font-bold text-slate-900 dark:text-white">
                      <div>{formatRupees(target.salesTarget || target.revenueTarget)}</div>
                      <div className="text-[10px] text-emerald-600 dark:text-emerald-400 font-bold">
                        Rev: {formatRupees(target.cashCollectionsTarget || Math.round((target.revenueTarget || 0) * 0.3))}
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
                      <button
                        onClick={() => openEditModal(staff)}
                        className="px-3 py-1.5 rounded-xl bg-indigo-50 hover:bg-indigo-600 text-indigo-700 hover:text-white font-bold text-xs border border-indigo-200 transition-all cursor-pointer flex items-center gap-1 mx-auto"
                      >
                        <Edit3 className="w-3.5 h-3.5" />
                        <span>Set Target</span>
                      </button>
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
                  <p className="text-xs text-indigo-600 font-bold">Period: {activePeriodTitle} · {editingStaff.location}</p>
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
              <div>
                <label className="block font-bold text-slate-700 mb-1">Target Calendar Period</label>
                <input
                  type="text"
                  disabled
                  value={activePeriodTitle}
                  className="w-full bg-slate-100 border border-slate-200 rounded-xl px-3 py-2 text-slate-900 font-bold"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Sales Target (₹ Amount) *</label>
                  <input
                    type="text"
                    inputMode="numeric"
                    placeholder="e.g. 25000000"
                    value={editSalesTarget}
                    onChange={(e) => {
                      const val = e.target.value.replace(/[^0-9]/g, '');
                      setEditSalesTarget(val);
                      setEditRevTarget(String(Math.round((Number(val) || 0) * 0.3)));
                    }}
                    className="w-full bg-white border border-slate-200 rounded-xl px-3 py-2 text-slate-900 font-bold font-mono focus:outline-none focus:border-indigo-500"
                  />
                  <span className="text-[10px] text-indigo-600 font-bold block mt-0.5">
                    = {formatRupees(Number(editSalesTarget) || 0)}
                  </span>
                </div>

                <div>
                  <label className="block font-bold text-slate-700 mb-1">Revenue Target (₹ Amount) *</label>
                  <input
                    type="text"
                    inputMode="numeric"
                    placeholder="e.g. 7500000"
                    value={editRevTarget}
                    onChange={(e) => setEditRevTarget(e.target.value.replace(/[^0-9]/g, ''))}
                    className="w-full bg-white border border-slate-200 rounded-xl px-3 py-2 text-slate-900 font-bold font-mono focus:outline-none focus:border-emerald-500"
                  />
                  <span className="text-[10px] text-emerald-600 font-bold block mt-0.5">
                    = {formatRupees(Number(editRevTarget) || 0)}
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
                  {formatRupees(Number(editRevTarget) || 0)} (Collection & Revenue Quota)
                </p>
              </div>

              <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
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
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
