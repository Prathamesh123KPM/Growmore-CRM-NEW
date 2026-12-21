import React, { useState, useMemo } from 'react';
import { Branch, Staff, Lead } from '../types';
import { 
  Building, 
  Building2,
  MapPin, 
  Phone, 
  Mail, 
  User, 
  Users, 
  Target, 
  Plus, 
  Edit3, 
  Trash2, 
  X, 
  CheckCircle2, 
  ArrowUpRight,
  Sparkles,
  Search,
  Compass,
  BookOpen,
  IndianRupee,
  TrendingUp,
  Award,
  Calendar,
  Sliders,
  ShieldCheck,
  ArrowRightLeft,
  AlertTriangle
} from 'lucide-react';
import { getCombinedSiteVisits } from '../pages/conversations/ConversationsPages';
import { 
  getStoredBranchTargets, 
  saveStoredBranchTargets, 
  subscribeToBranchTargets, 
  getStoredEmployeeTargets, 
  saveStoredEmployeeTargets,
  subscribeToEmployeeTargets,
  calculateBranchEmployeeTargetSum,
  getBranchTargetComparison,
  resolveEmployeeTarget,
  syncBranchTargetsFromEmployeeTargets
} from '../services/targetService';
import { updateStoredStaff } from '../data';
import { isBookedLead, isBookingConfirmed, isBookingPendingApproval, parseAgreementValue, isSiteVisitCompleted, isActualBranchHead } from '../leadRouting';
import { isLeadSiteVisitConducted } from '../services/crmMetricsService';
import { formatINR, formatINRCompact, getBookingRevenue } from '../utils/formatUtils';
import { resolveOfficialAgreementValue } from '../utils/bookingAgreementUtils';
import { isCancelledBookingRecord } from '../utils/accountantBookingUtils';
import { doesLeadBookingMatchStaff } from '../utils/targetAuditUtils';
import { buildTelHref, getCallAnchorTouchProps, handleCallLinkClick } from '../utils/callUtils';
import { DEFAULT_EMPLOYEE_TARGETS } from './EmployeeTargetsPage';

export interface BranchTargetConfig {
  svTarget: number;             // Site Visit Target (Monthly)
  bookingTarget: number;        // Closed Booking Target (Monthly)
  salesTarget: number;          // Gross Sales Target in ₹ (Monthly)
  revenueTarget?: number;       // Net Revenue / Collection Target in ₹ (Monthly)
  yearlySvTarget?: number;      // Yearly Site Visit Target
  yearlyBookingTarget?: number; // Yearly Closed Booking Target
  yearlySalesTarget?: number;   // Yearly Gross Sales Target in ₹
  yearlyRevenueTarget?: number; // Yearly Revenue Collection Target in ₹
}

export const DEFAULT_BRANCH_TARGETS: Record<string, BranchTargetConfig> = {
  'Boisar': { svTarget: 50, bookingTarget: 10, salesTarget: 45000000, revenueTarget: 13500000, yearlySvTarget: 600, yearlyBookingTarget: 120, yearlySalesTarget: 540000000, yearlyRevenueTarget: 162000000 },
  'Virar': { svTarget: 45, bookingTarget: 9, salesTarget: 40000000, revenueTarget: 12000000, yearlySvTarget: 540, yearlyBookingTarget: 108, yearlySalesTarget: 480000000, yearlyRevenueTarget: 144000000 },
  'Palghar': { svTarget: 45, bookingTarget: 9, salesTarget: 40000000, revenueTarget: 12000000, yearlySvTarget: 540, yearlyBookingTarget: 108, yearlySalesTarget: 480000000, yearlyRevenueTarget: 144000000 },
  'Saphale': { svTarget: 30, bookingTarget: 6, salesTarget: 25000000, revenueTarget: 7500000, yearlySvTarget: 360, yearlyBookingTarget: 72, yearlySalesTarget: 300000000, yearlyRevenueTarget: 90000000 }
};

interface BranchesViewProps {
  branches: Branch[];
  allStaff: Staff[];
  leads?: Lead[];
  onAddBranch: (branch: Omit<Branch, 'id'>) => void;
  onUpdateBranch: (branch: Branch) => void;
  onDeleteBranch: (branchId: string) => void;
  onUpdateStaff?: (staff: Staff) => void;
  currentUser: Staff;
  currentView?: string;
  onViewChange?: (view: string, branchName?: string) => void;
  onUserChange?: (userId: string) => void;
}

export default function BranchesView({
  branches,
  allStaff,
  leads = [],
  onAddBranch,
  onUpdateBranch,
  onDeleteBranch,
  onUpdateStaff,
  currentUser,
  currentView = 'branches',
  onViewChange,
  onUserChange,
}: BranchesViewProps) {
  // Modals state
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [isEditModalOpen, setIsEditModalOpen] = useState(false);
  const [isTargetModalOpen, setIsTargetModalOpen] = useState(false);
  const [isTransferModalOpen, setIsTransferModalOpen] = useState(false);
  const [selectedBranch, setSelectedBranch] = useState<Branch | null>(null);
  const [transferStaffData, setTransferStaffData] = useState<{ staffId: string; targetBranch: string }>({ staffId: '', targetBranch: 'Boisar' });
  const [staffActionToast, setStaffActionToast] = useState('');

  // Target Horizon Period Filter State (Monthly / Quarterly / 6 Months / Yearly)
  const [targetPeriodFilter, setTargetPeriodFilter] = useState<'Monthly' | 'Quarterly' | '6 Months' | 'Yearly'>('Monthly');

  // Admin Target Storage State
  const [branchTargetsMap, setBranchTargetsMap] = useState<Record<string, BranchTargetConfig>>(() => getStoredBranchTargets());

  React.useEffect(() => {
    return subscribeToBranchTargets((updated) => {
      setBranchTargetsMap(updated);
    });
  }, []);

  // Employee Target Storage State (Stored separately from branch targets)
  const [employeeTargetsMap, setEmployeeTargetsMap] = useState<Record<string, any>>(() => getStoredEmployeeTargets());

  React.useEffect(() => {
    return subscribeToEmployeeTargets((updated) => {
      setEmployeeTargetsMap(updated);
    });
  }, []);

  const isSuperAdmin = currentUser.role === 'Super Admin' || currentUser.role === 'Director' || currentUser.id === 'emp_1' || currentUser.id === 'emp_2' || currentUser.name.toLowerCase().includes('sandeep sharma') || currentUser.name.toLowerCase().includes('hemlata sharma');
  const isAdminSandeep = isSuperAdmin;

  const isBranchHead = !isSuperAdmin && (
    ['emp_3', 'emp_4', 'emp_5', 'emp_6'].includes(currentUser.id) ||
    (currentUser.designation || '').toLowerCase().includes('branch head') ||
    (currentUser.name || '').toLowerCase().includes('pooja pandey') ||
    (currentUser.name || '').toLowerCase().includes('arvind sharma') ||
    (currentUser.name || '').toLowerCase().includes('shubham pandey') ||
    (currentUser.name || '').toLowerCase().includes('nandani yadav')
  );

  const isBranchHeadOrAdmin = isSuperAdmin || isBranchHead;

  // Helper to determine staff member's assigned branch
  const userAssignedBranch = useMemo(() => {
    const nameLower = (currentUser.name || '').toLowerCase();
    const locLower = (currentUser.location || '').toLowerCase();

    if (nameLower.includes('pooja') || locLower.includes('boisar')) return 'Boisar';
    if (nameLower.includes('nandani') || locLower.includes('saphale')) return 'Saphale';
    if (nameLower.includes('arvind') || locLower.includes('virar')) return 'Virar';
    if (nameLower.includes('shubham') || locLower.includes('palghar')) return 'Palghar';

    return 'Palghar';
  }, [currentUser]);

  // Active Branch Filter from Route / Tab
  const [activeTabBranch, setActiveTabBranch] = useState<string>(() => {
    if (!isAdminSandeep) return userAssignedBranch;
    if (currentView.includes('palghar')) return 'Palghar';
    if (currentView.includes('boisar')) return 'Boisar';
    if (currentView.includes('saphale')) return 'Saphale';
    if (currentView.includes('virar')) return 'Virar';
    return 'All';
  });

  // Target Editing State for Modal (4 Fields: SV, Bookings, Sales Target, Revenue Target)
  const [targetEditBranchName, setTargetEditBranchName] = useState('Palghar');
  const [targetInputMode, setTargetInputMode] = useState<'monthly' | 'yearly'>('yearly');
  const [targetEditUnit, setTargetEditUnit] = useState<'lakhs' | 'cr'>('lakhs');
  
  // Monthly Inputs (in Lakhs by default matching targetEditUnit = 'lakhs')
  const [targetEditSv, setTargetEditSv] = useState<string | number>(60);
  const [targetEditBooking, setTargetEditBooking] = useState<string | number>(12);
  const [targetEditSalesCr, setTargetEditSalesCr] = useState<string | number>(500);
  const [targetEditRevenueCr, setTargetEditRevenueCr] = useState<string | number>(150);

  // Yearly Inputs (in Lakhs by default matching targetEditUnit = 'lakhs')
  const [targetEditYearlySv, setTargetEditYearlySv] = useState<string | number>(720);
  const [targetEditYearlyBooking, setTargetEditYearlyBooking] = useState<string | number>(144);
  const [targetEditYearlySalesCr, setTargetEditYearlySalesCr] = useState<string | number>(6000);
  const [targetEditYearlyRevenueCr, setTargetEditYearlyRevenueCr] = useState<string | number>(1800);

  // Form states for branch create/edit
  const [addForm, setAddForm] = useState({
    name: 'Boisar',
    headName: '',
    phone: '',
    email: '',
    address: '',
    targetSales: 50000000,
    achievedSales: 0,
    status: 'Active' as const,
  });

  const [editForm, setEditForm] = useState<Branch | null>(null);
  const [searchQuery, setSearchQuery] = useState('');

  // Helper to extract employee initials
  const getInitials = (name: string) => {
    if (!name) return 'EM';
    const parts = name.trim().split(' ').filter(Boolean);
    if (parts.length >= 2) {
      return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
    }
    return name.substring(0, 2).toUpperCase();
  };

  // Combine site visits data for SV targets calculations
  const allSiteVisits = useMemo(() => getCombinedSiteVisits(), []);

  // Helper to scale target goals according to selected horizon period
  const getScaledTargets = React.useCallback((cfg: BranchTargetConfig) => {
    const mSv = cfg.svTarget ?? 0;
    const mBk = cfg.bookingTarget ?? 0;
    const mSl = cfg.salesTarget ?? 0;
    const mRv = cfg.revenueTarget ?? 0;

    const ySv = cfg.yearlySvTarget ?? (mSv * 12);
    const yBk = cfg.yearlyBookingTarget ?? (mBk * 12);
    const ySl = cfg.yearlySalesTarget ?? (mSl * 12);
    const yRv = cfg.yearlyRevenueTarget ?? (mRv * 12);

    if (targetPeriodFilter === 'Yearly') {
      return { 
        svTarget: ySv, 
        bookingTarget: yBk, 
        salesTarget: ySl, 
        revenueTarget: yRv,
        periodLabel: 'Yearly Target Goal',
        durationLabel: '12 Months'
      };
    } else if (targetPeriodFilter === '6 Months') {
      return { 
        svTarget: Math.round(ySv / 2), 
        bookingTarget: Math.round(yBk / 2), 
        salesTarget: Math.round(ySl / 2), 
        revenueTarget: Math.round(yRv / 2),
        periodLabel: '6-Month Target Goal',
        durationLabel: 'Half-Yearly'
      };
    } else if (targetPeriodFilter === 'Quarterly') {
      return { 
        svTarget: Math.round(ySv / 4), 
        bookingTarget: Math.round(yBk / 4), 
        salesTarget: Math.round(ySl / 4), 
        revenueTarget: Math.round(yRv / 4),
        periodLabel: 'Quarterly Target Goal',
        durationLabel: '3 Months'
      };
    } else {
      return { 
        svTarget: mSv, 
        bookingTarget: mBk, 
        salesTarget: mSl, 
        revenueTarget: mRv,
        periodLabel: 'Monthly Target Goal',
        durationLabel: '1 Month'
      };
    }
  }, [targetPeriodFilter]);

  // Compute Branch Metrics dynamically based on leads and site visits data
  const branchMetrics = useMemo(() => {
    const map: Record<string, { svConducted: number; bookingsClosed: number; bookingsPendingApproval: number; salesAchieved: number; revenueCollected: number; assignedLeadsCount: number }> = {
      'Palghar': { svConducted: 0, bookingsClosed: 0, bookingsPendingApproval: 0, salesAchieved: 0, revenueCollected: 0, assignedLeadsCount: 0 },
      'Boisar': { svConducted: 0, bookingsClosed: 0, bookingsPendingApproval: 0, salesAchieved: 0, revenueCollected: 0, assignedLeadsCount: 0 },
      'Saphale': { svConducted: 0, bookingsClosed: 0, bookingsPendingApproval: 0, salesAchieved: 0, revenueCollected: 0, assignedLeadsCount: 0 },
      'Virar': { svConducted: 0, bookingsClosed: 0, bookingsPendingApproval: 0, salesAchieved: 0, revenueCollected: 0, assignedLeadsCount: 0 }
    };

    const getBranchForLeadOrStaff = (l: Lead) => {
      const staffName = (l.assignedTo || l.siteVisitConductedByName || '').toLowerCase();
      const staffId = l.assignedStaffId || (l as any).staffId;
      const matchedStaff = allStaff.find(s => (staffId && s.id === staffId) || (staffName && s.name.toLowerCase() === staffName));

      if (matchedStaff && matchedStaff.location) {
        const loc = matchedStaff.location.toLowerCase();
        if (loc.includes('boisar')) return 'Boisar';
        if (loc.includes('saphale')) return 'Saphale';
        if (loc.includes('virar')) return 'Virar';
        if (loc.includes('palghar')) return 'Palghar';
      }

      const cityLower = (l.city || l.branch || '').toLowerCase();
      const projLower = (l.projectInterested || (l as any).project || (l as any).propertyName || '').toLowerCase();

      if (cityLower.includes('boisar') || staffName.includes('pooja') || projLower.includes('mahadev')) return 'Boisar';
      if (cityLower.includes('saphale') || staffName.includes('nandani') || projLower.includes('jeevika')) return 'Saphale';
      if (cityLower.includes('virar') || staffName.includes('arvind') || staffName.includes('nilesh') || projLower.includes('vinay') || projLower.includes('skyrise')) return 'Virar';
      return 'Palghar';
    };

    const countedSvLeadIds = new Set<string>();

    // 1. Calculate from active leads
    (leads || []).forEach(l => {
      if (!l) return;
      const bName = getBranchForLeadOrStaff(l);
      if (!map[bName]) {
        map[bName] = { svConducted: 0, bookingsClosed: 0, bookingsPendingApproval: 0, salesAchieved: 0, revenueCollected: 0, assignedLeadsCount: 0 };
      }
      map[bName].assignedLeadsCount += 1;

      // Check Site Visit Done (Strictly completed/conducted site visits only)
      const isSV = isLeadSiteVisitConducted(l) || isSiteVisitCompleted(l);
      if (isSV && !isBookedLead(l)) {
        countedSvLeadIds.add(l.id);
        map[bName].svConducted += 1;
      }

      // Check Booking Closed (Only confirmed non-cancelled bookings; revenue uses Agreement Value)
      if (isBookingConfirmed(l) && !isCancelledBookingRecord(l)) {
        map[bName].bookingsClosed += 1;
        const dealVal = resolveOfficialAgreementValue(l);
        map[bName].salesAchieved += dealVal;
        map[bName].revenueCollected += dealVal;
      } else if (isBookingPendingApproval(l) && !isCancelledBookingRecord(l)) {
        map[bName].bookingsPendingApproval += 1;
      }
    });

    // 2. Cross-check with all recorded site visits (e.g. from getCombinedSiteVisits)
    (allSiteVisits || []).forEach(v => {
      if (v.status === 'Conducted' && v.leadId && !countedSvLeadIds.has(v.leadId.replace('#', '').trim())) {
        const staffLower = (v.initiatedBy || '').toLowerCase();
        let bName = 'Palghar';
        if (staffLower.includes('pooja') || staffLower.includes('pushpa') || staffLower.includes('gaurav')) bName = 'Boisar';
        else if (staffLower.includes('nandani')) bName = 'Saphale';
        else if (staffLower.includes('arvind') || staffLower.includes('nilesh')) bName = 'Virar';
        else bName = 'Palghar';

        if (map[bName]) {
          map[bName].svConducted += 1;
          countedSvLeadIds.add(v.leadId.replace('#', '').trim());
        }
      }
    });

    return map;
  }, [leads, allStaff, allSiteVisits]);

  // Save Target Modal Submission
  const handleSaveTargetSubmit = (e: React.FormEvent) => {
    e.preventDefault();

    const mult = targetEditUnit === 'lakhs' ? 100000 : 10000000;
    const numSvM = Number(targetEditSv) || 0;
    const numBkM = Number(targetEditBooking) || 0;
    const numSlM = Math.round((Number(targetEditSalesCr) || 0) * mult);
    const numRvM = Math.round((Number(targetEditRevenueCr) || 0) * mult);

    const numSvY = Number(targetEditYearlySv) || 0;
    const numBkY = Number(targetEditYearlyBooking) || 0;
    const numSlY = Math.round((Number(targetEditYearlySalesCr) || 0) * mult);
    const numRvY = Math.round((Number(targetEditYearlyRevenueCr) || 0) * mult);

    let svM = numSvM;
    let bkM = numBkM;
    let slM = numSlM;
    let rvM = numRvM;

    let svY = numSvY;
    let bkY = numBkY;
    let slY = numSlY;
    let rvY = numRvY;

    if (targetInputMode === 'yearly') {
      svM = Math.round(svY / 12);
      bkM = Math.round(bkY / 12);
      slM = Math.round(slY / 12);
      rvM = Math.round(rvY / 12);
    } else {
      svY = svM * 12;
      bkY = bkM * 12;
      slY = slM * 12;
      rvY = rvM * 12;
    }

    const latestBranchMap = getStoredBranchTargets();
    const updatedMap = {
      ...latestBranchMap,
      [targetEditBranchName]: {
        svTarget: svM,
        bookingTarget: bkM,
        salesTarget: slM,
        revenueTarget: rvM,
        yearlySvTarget: svY,
        yearlyBookingTarget: bkY,
        yearlySalesTarget: slY,
        yearlyRevenueTarget: rvY
      }
    };
    setBranchTargetsMap(updatedMap);
    saveStoredBranchTargets(updatedMap);

    // Branch targets are stored strictly separate from employee targets.
    // Saving a branch target must never overwrite employee records.
    setIsTargetModalOpen(false);
    alert(`🎯 Admin Targets updated for ${targetEditBranchName} Branch successfully!`);
  };

  const handleOpenTargetModal = (bName: string) => {
    const currentT = branchTargetsMap[bName] || DEFAULT_BRANCH_TARGETS[bName] || { svTarget: 50, bookingTarget: 10, salesTarget: 50000000, revenueTarget: 15000000 };
    setTargetEditBranchName(bName);
    setTargetInputMode('yearly');
    setTargetEditSv(currentT.svTarget);
    setTargetEditBooking(currentT.bookingTarget);
    
    const ySl = currentT.yearlySalesTarget || (currentT.salesTarget * 12);
    const yRv = currentT.yearlyRevenueTarget || ((currentT.revenueTarget || 0) * 12);
    const mSl = currentT.salesTarget || Math.round(ySl / 12);
    const mRv = currentT.revenueTarget || Math.round(yRv / 12);

    const div = targetEditUnit === 'lakhs' ? 100000 : 10000000;
    const mSlCr = Number((mSl / div).toFixed(2));
    const mRvCr = Number((mRv / div).toFixed(2));
    const ySlCr = Number((ySl / div).toFixed(2));
    const yRvCr = Number((yRv / div).toFixed(2));

    setTargetEditSalesCr(mSlCr);
    setTargetEditRevenueCr(mRvCr);

    const ySv = currentT.yearlySvTarget || (currentT.svTarget * 12);
    const yBk = currentT.yearlyBookingTarget || (currentT.bookingTarget * 12);

    setTargetEditYearlySv(ySv);
    setTargetEditYearlyBooking(yBk);
    setTargetEditYearlySalesCr(ySlCr);
    setTargetEditYearlyRevenueCr(yRvCr);
    setIsTargetModalOpen(true);
  };

  // Sync activeTabBranch with currentView route changes for Admin
  React.useEffect(() => {
    if (isAdminSandeep) {
      if (currentView.includes('palghar')) setActiveTabBranch('Palghar');
      else if (currentView.includes('boisar')) setActiveTabBranch('Boisar');
      else if (currentView.includes('saphale')) setActiveTabBranch('Saphale');
      else if (currentView.includes('virar')) setActiveTabBranch('Virar');
    } else {
      setActiveTabBranch(userAssignedBranch);
    }
  }, [currentView, isAdminSandeep, userAssignedBranch]);

  // Filtered branches (Only Admin sees all; staff strictly see their own branch)
  const displayedBranches = useMemo(() => {
    return branches.filter(b => {
      if (!isAdminSandeep) {
        return b.name.toLowerCase() === userAssignedBranch.toLowerCase();
      }
      const matchesTab = activeTabBranch === 'All' || b.name.toLowerCase() === activeTabBranch.toLowerCase();
      const matchesSearch = !searchQuery.trim() ||
        b.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
        b.headName.toLowerCase().includes(searchQuery.toLowerCase()) ||
        b.address.toLowerCase().includes(searchQuery.toLowerCase());
      return matchesTab && matchesSearch;
    });
  }, [branches, activeTabBranch, searchQuery, isAdminSandeep, userAssignedBranch]);

  // Active branch selection context
  const effectiveActiveBranch = useMemo(() => {
    if (!isAdminSandeep) return userAssignedBranch;
    return activeTabBranch;
  }, [isAdminSandeep, userAssignedBranch, activeTabBranch]);

  // Aggregate Totals (Dynamic: Shows Combined All Branches when "All" is active, or specific Branch metrics when switched)
  const totalSvTarget = useMemo(() => {
    if (effectiveActiveBranch !== 'All') {
      const cfg = branchTargetsMap[effectiveActiveBranch] || DEFAULT_BRANCH_TARGETS[effectiveActiveBranch];
      return cfg ? getScaledTargets(cfg).svTarget : 0;
    }
    return Object.values(branchTargetsMap).reduce((acc, t) => acc + getScaledTargets(t).svTarget, 0);
  }, [effectiveActiveBranch, branchTargetsMap, getScaledTargets]);

  const totalSvConducted = useMemo(() => {
    if (effectiveActiveBranch !== 'All') {
      return branchMetrics[effectiveActiveBranch]?.svConducted || 0;
    }
    return Object.values(branchMetrics).reduce((acc, m) => acc + (m.svConducted || 0), 0);
  }, [effectiveActiveBranch, branchMetrics]);

  const totalBookingTarget = useMemo(() => {
    if (effectiveActiveBranch !== 'All') {
      const cfg = branchTargetsMap[effectiveActiveBranch] || DEFAULT_BRANCH_TARGETS[effectiveActiveBranch];
      return cfg ? getScaledTargets(cfg).bookingTarget : 0;
    }
    return Object.values(branchTargetsMap).reduce((acc, t) => acc + getScaledTargets(t).bookingTarget, 0);
  }, [effectiveActiveBranch, branchTargetsMap, getScaledTargets]);

  const totalBookingsClosed = useMemo(() => {
    if (effectiveActiveBranch !== 'All') {
      return branchMetrics[effectiveActiveBranch]?.bookingsClosed || 0;
    }
    return Object.values(branchMetrics).reduce((acc, m) => acc + (m.bookingsClosed || 0), 0);
  }, [effectiveActiveBranch, branchMetrics]);

  const totalBookingsPendingApproval = useMemo(() => {
    if (effectiveActiveBranch !== 'All') {
      return branchMetrics[effectiveActiveBranch]?.bookingsPendingApproval || 0;
    }
    return Object.values(branchMetrics).reduce((acc, m) => acc + (m.bookingsPendingApproval || 0), 0);
  }, [effectiveActiveBranch, branchMetrics]);

  const totalSalesTarget = useMemo(() => {
    if (effectiveActiveBranch !== 'All') {
      const cfg = branchTargetsMap[effectiveActiveBranch] || DEFAULT_BRANCH_TARGETS[effectiveActiveBranch];
      return cfg ? getScaledTargets(cfg).salesTarget : 0;
    }
    return Object.values(branchTargetsMap).reduce((acc, t) => acc + getScaledTargets(t).salesTarget, 0);
  }, [effectiveActiveBranch, branchTargetsMap, getScaledTargets]);

  const totalSalesAchieved = useMemo(() => {
    if (effectiveActiveBranch !== 'All') {
      return branchMetrics[effectiveActiveBranch]?.salesAchieved || 0;
    }
    return Object.values(branchMetrics).reduce((acc, m) => acc + (m.salesAchieved || 0), 0);
  }, [effectiveActiveBranch, branchMetrics]);

  const totalRevenueTarget = useMemo(() => {
    if (effectiveActiveBranch !== 'All') {
      const cfg = branchTargetsMap[effectiveActiveBranch] || DEFAULT_BRANCH_TARGETS[effectiveActiveBranch];
      return cfg ? getScaledTargets(cfg).revenueTarget : 0;
    }
    return Object.values(branchTargetsMap).reduce((acc, t) => acc + getScaledTargets(t).revenueTarget, 0);
  }, [effectiveActiveBranch, branchTargetsMap, getScaledTargets]);

  const totalRevenueAchieved = useMemo(() => {
    if (effectiveActiveBranch !== 'All') {
      return branchMetrics[effectiveActiveBranch]?.revenueCollected || 0;
    }
    return Object.values(branchMetrics).reduce((acc, m) => acc + (m.revenueCollected || 0), 0);
  }, [effectiveActiveBranch, branchMetrics]);

  const handleAddSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!addForm.name || !addForm.headName) {
      alert('Branch Name and Head Name are required.');
      return;
    }

    onAddBranch({
      ...addForm,
    });

    setIsAddModalOpen(false);
    setAddForm({
      name: 'Boisar',
      headName: '',
      phone: '',
      email: '',
      address: '',
      targetSales: 50000000,
      achievedSales: 0,
      status: 'Active',
    });
    alert('New branch added successfully.');
  };

  const handleEditSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (editForm) {
      onUpdateBranch(editForm);
      setIsEditModalOpen(false);
      alert('Branch details updated successfully.');
    }
  };

  return (
    <div className="space-y-4 animate-in fade-in duration-200 font-sans">
      {/* Top Minimal Header & Filter Bar */}
      <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-2xs flex flex-col md:flex-row items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <span className="px-2.5 py-0.5 rounded-full bg-purple-100 text-purple-800 dark:bg-purple-950/80 dark:text-purple-300 dark:border dark:border-purple-700/60 text-[10px] font-black uppercase tracking-wider">
              🎯 CRM BRANCH TARGETS
            </span>
            <span className="text-[11px] text-slate-500 dark:text-slate-400 font-bold">
              {effectiveActiveBranch === 'All' ? 'Showing combined totals across all 4 branches' : `Showing target metrics for ${effectiveActiveBranch} Branch`}
            </span>
          </div>
          <h2 className="text-lg font-black text-slate-900 mt-0.5 flex items-center gap-2">
            <Building2 className="w-5 h-5 text-[#00AFD1]" />
            {isAdminSandeep ? 'Branch Offices & Admin Target Matrix' : `${userAssignedBranch} Branch Targets & Performance`}
          </h2>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          {/* Horizon Period Filter Pills */}
          <div className="flex items-center gap-1 bg-slate-100 p-1 rounded-xl border border-slate-200/80">
            {[
              { id: 'Monthly', label: 'Monthly' },
              { id: 'Quarterly', label: 'Quarterly' },
              { id: '6 Months', label: '6 Months' },
              { id: 'Yearly', label: 'Yearly' }
            ].map(p => (
              <button
                key={p.id}
                type="button"
                onClick={() => setTargetPeriodFilter(p.id as any)}
                className={`px-3 py-1 rounded-lg text-xs font-extrabold transition-all cursor-pointer ${
                  targetPeriodFilter === p.id 
                    ? 'bg-purple-600 text-white shadow-2xs' 
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {p.label}
              </button>
            ))}
          </div>

          {isAdminSandeep && (
            <button
              onClick={() => handleOpenTargetModal(effectiveActiveBranch !== 'All' ? effectiveActiveBranch : (branches[0]?.name || 'Palghar'))}
              className="flex items-center gap-1.5 text-xs font-black bg-purple-600 hover:bg-purple-700 text-white px-3.5 py-2 rounded-xl transition-all shadow-2xs cursor-pointer active:scale-95"
            >
              <Sliders className="w-3.5 h-3.5" /> Set Targets
            </button>
          )}

          {currentUser.role === 'Super Admin' && (
            <button
              onClick={() => setIsAddModalOpen(true)}
              className="flex items-center gap-1.5 text-xs font-bold bg-[#00AFD1] hover:bg-[#0098b8] text-white px-3 py-2 rounded-xl transition-all shadow-2xs cursor-pointer active:scale-95"
            >
              <Plus className="w-3.5 h-3.5" /> Add Branch
            </button>
          )}
        </div>
      </div>

      {staffActionToast && (
        <div className="flex items-center gap-2 p-3 bg-emerald-50 border border-emerald-200 text-emerald-800 rounded-2xl text-xs font-bold shadow-2xs animate-in fade-in">
          <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
          <span>{staffActionToast}</span>
        </div>
      )}

      {/* Branch Target Label for Clarity */}
      <div className="flex items-center justify-between px-1">
        <span className="text-[11px] font-black uppercase tracking-wider text-slate-600">
          {effectiveActiveBranch === 'All' ? 'All Branches Combined Target' : `${effectiveActiveBranch} Branch Target (Team Total)`}
        </span>
      </div>

      {/* Aggregate Metric Summary Pills (4 Cards) */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        {/* Metric 1: Site Visits */}
        {(() => {
          const svPct = Math.round((totalSvConducted / (totalSvTarget || 1)) * 100);
          return (
            <div 
              onClick={() => {
                window.history.pushState({}, '', '?view=conversations/site-visits');
                window.dispatchEvent(new Event('popstate'));
              }}
              className="bg-white border border-slate-200/90 p-3.5 rounded-2xl shadow-2xs hover:border-purple-300 transition-all cursor-pointer group"
            >
              <div className="flex items-center justify-between">
                <span className="text-[10.5px] font-black text-slate-400 dark:text-slate-300 uppercase tracking-wider flex items-center gap-1 group-hover:text-purple-600">
                  <Compass className="w-3.5 h-3.5 text-purple-600" /> Site Visit (SV)
                </span>
                <span className="text-[10px] font-black text-purple-700 bg-purple-50 px-2 py-0.5 rounded-full border border-purple-200 dark:bg-purple-950/70 dark:text-purple-300 dark:border-purple-700/60">
                  {svPct}%
                </span>
              </div>
              <div className="mt-2 flex items-baseline justify-between font-mono">
                <h3 className="text-lg font-black text-slate-900">{totalSvConducted}</h3>
                <span className="text-xs text-slate-400 dark:text-slate-300 font-bold">/ {totalSvTarget} SVs</span>
              </div>
              <div className="w-full bg-slate-100 h-1.5 rounded-full overflow-hidden mt-2">
                <div className="bg-purple-600 h-full rounded-full transition-all duration-300" style={{ width: `${Math.min(100, Math.max(0, svPct))}%` }} />
              </div>
            </div>
          );
        })()}

        {/* Metric 2: Bookings */}
        {(() => {
          const bookingPct = Math.round((totalBookingsClosed / (totalBookingTarget || 1)) * 100);
          return (
            <div 
              onClick={() => {
                window.history.pushState({}, '', '?view=bookings/details');
                window.dispatchEvent(new Event('popstate'));
              }}
              className="bg-white border border-slate-200/90 p-3.5 rounded-2xl shadow-2xs hover:border-blue-300 transition-all cursor-pointer group"
            >
              <div className="flex items-center justify-between">
                <span className="text-[10.5px] font-black text-slate-400 dark:text-slate-300 uppercase tracking-wider flex items-center gap-1 group-hover:text-blue-600">
                  <BookOpen className="w-3.5 h-3.5 text-blue-600" /> Closed Bookings
                </span>
                <span className="text-[10px] font-black text-blue-700 bg-blue-50 px-2 py-0.5 rounded-full border border-blue-200 dark:bg-blue-950/70 dark:text-blue-300 dark:border-blue-700/60">
                  {bookingPct}%
                </span>
              </div>
              <div className="mt-2 flex items-baseline justify-between font-mono">
                <h3 className="text-lg font-black text-slate-900">{totalBookingsClosed}</h3>
                <span className="text-xs text-slate-400 dark:text-slate-300 font-bold">/ {totalBookingTarget} Deals</span>
              </div>
              {totalBookingsPendingApproval > 0 && (
                <div className="mt-1 flex items-center justify-between text-[10px]">
                  <span className="font-bold text-amber-700 bg-amber-50 border border-amber-200/80 px-1.5 py-0.5 rounded">
                    {totalBookingsPendingApproval} Pending approval
                  </span>
                </div>
              )}
              <div className="w-full bg-slate-100 h-1.5 rounded-full overflow-hidden mt-2">
                <div className="bg-blue-600 h-full rounded-full transition-all duration-300" style={{ width: `${Math.min(100, Math.max(0, bookingPct))}%` }} />
              </div>
            </div>
          );
        })()}

        {/* Metric 3: Sales Target */}
        {(() => {
          const salesPct = Math.round((totalSalesAchieved / (totalSalesTarget || 1)) * 100);
          return (
            <div 
              onClick={() => {
                window.history.pushState({}, '', '?view=bookings/details');
                window.dispatchEvent(new Event('popstate'));
              }}
              className="bg-white border border-slate-200/90 p-3.5 rounded-2xl shadow-2xs hover:border-cyan-300 transition-all cursor-pointer group"
            >
              <div className="flex items-center justify-between">
                <span className="text-[10.5px] font-black text-slate-400 dark:text-slate-300 uppercase tracking-wider flex items-center gap-1 group-hover:text-cyan-600">
                  <TrendingUp className="w-3.5 h-3.5 text-cyan-600" /> Sales Target
                </span>
                <span className="text-[10px] font-black text-cyan-700 bg-cyan-50 px-2 py-0.5 rounded-full border border-cyan-200 dark:bg-cyan-950/70 dark:text-cyan-300 dark:border-cyan-700/60">
                  {salesPct}%
                </span>
              </div>
              <div className="mt-2 flex items-baseline justify-between font-mono">
                <h3 className="text-base font-black text-slate-900">{formatINRCompact(totalSalesAchieved)}</h3>
                <span className="text-xs text-slate-400 dark:text-slate-300 font-bold font-sans">/ {formatINRCompact(totalSalesTarget)}</span>
              </div>
              <div className="w-full bg-slate-100 h-1.5 rounded-full overflow-hidden mt-2">
                <div className="bg-cyan-600 h-full rounded-full transition-all duration-300" style={{ width: `${Math.min(100, Math.max(0, salesPct))}%` }} />
              </div>
            </div>
          );
        })()}

        {/* Metric 4: Revenue Target */}
        {(() => {
          const revenuePct = Math.round((totalRevenueAchieved / (totalRevenueTarget || 1)) * 100);
          return (
            <div 
              onClick={() => {
                window.history.pushState({}, '', '?view=bookings/details');
                window.dispatchEvent(new Event('popstate'));
              }}
              className="bg-white border border-slate-200/90 p-3.5 rounded-2xl shadow-2xs hover:border-emerald-300 transition-all cursor-pointer group"
            >
              <div className="flex items-center justify-between">
                <span className="text-[10.5px] font-black text-slate-400 dark:text-slate-300 uppercase tracking-wider flex items-center gap-1 group-hover:text-emerald-600">
                  <IndianRupee className="w-3.5 h-3.5 text-emerald-600" /> Revenue Target
                </span>
                <span className="text-[10px] font-black text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded-full border border-emerald-200 dark:bg-emerald-950/70 dark:text-emerald-300 dark:border-emerald-700/60">
                  {revenuePct}%
                </span>
              </div>
              <div className="mt-2 flex items-baseline justify-between font-mono">
                <h3 className="text-base font-black text-slate-900">{formatINRCompact(totalRevenueAchieved)}</h3>
                <span className="text-xs text-slate-400 dark:text-slate-300 font-bold font-sans">/ {formatINRCompact(totalRevenueTarget)}</span>
              </div>
              <div className="w-full bg-slate-100 h-1.5 rounded-full overflow-hidden mt-2">
                <div className="bg-emerald-600 h-full rounded-full transition-all duration-300" style={{ width: `${Math.min(100, Math.max(0, revenuePct))}%` }} />
              </div>
            </div>
          );
        })()}
      </div>

      {/* Branch Head Separate Personal Target + Total of All Branch Targets */}
      {!isAdminSandeep && isActualBranchHead(currentUser) && (() => {
        const branchesList = ['Palghar', 'Boisar', 'Saphale', 'Virar'];
        const allScaled = branchesList.reduce(
          (acc, k) => {
            const cfg = branchTargetsMap[k] || DEFAULT_BRANCH_TARGETS[k] || { svTarget: 50, bookingTarget: 10, salesTarget: 50000000, revenueTarget: 15000000 };
            const s = getScaledTargets(cfg);
            acc.sv += s.svTarget;
            acc.bk += s.bookingTarget;
            acc.sales += s.salesTarget;
            acc.rev += s.revenueTarget;
            return acc;
          },
          { sv: 0, bk: 0, sales: 0, rev: 0 }
        );

        const mult = targetPeriodFilter === 'Yearly' ? 12 : targetPeriodFilter === '6 Months' ? 6 : targetPeriodFilter === 'Quarterly' ? 3 : 1;
        const now = new Date();
        const curMonthKey = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
        const personalCfg = resolveEmployeeTarget(currentUser, employeeTargetsMap, curMonthKey);

        const pSv = (Number(personalCfg.siteVisitsTarget) || 0) * mult;
        const pBk = (Number(personalCfg.bookingUnitsTarget) || 0) * mult;
        const pSales = (Number(personalCfg.salesTarget ?? personalCfg.revenueTarget) || 0) * mult;
        const pRev = (Number(personalCfg.cashCollectionsTarget) || Math.round((Number(personalCfg.salesTarget ?? personalCfg.revenueTarget) || 0) * 0.3)) * mult;

        const myOwnLeads = leads.filter(l => doesLeadBookingMatchStaff(l, currentUser));
        const mySvDone = myOwnLeads.filter(l => (isLeadSiteVisitConducted(l) || isSiteVisitCompleted(l)) && !isBookedLead(l)).length;
        const myConfirmed = myOwnLeads.filter(l => isBookingConfirmed(l) && !isCancelledBookingRecord(l));
        const myBkDone = myConfirmed.length;
        const mySalesDone = myConfirmed.reduce((sum, l) => sum + resolveOfficialAgreementValue(l), 0);
        const myRevDone = mySalesDone;

        return (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
            <div className="bg-indigo-50/70 border border-indigo-200 rounded-2xl p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div>
                <span className="text-[10px] font-black uppercase tracking-wider text-indigo-800 block">
                  My Personal Target ({currentUser.name})
                </span>
                <span className="text-[11px] text-indigo-600 font-medium">
                  Individual {targetPeriodFilter.toLowerCase()} goal (separate from branch)
                </span>
              </div>
              <div className="flex flex-wrap items-center gap-3 text-xs font-mono font-black text-indigo-950">
                <span>SV: {mySvDone}/{pSv}</span>
                <span>Deals: {myBkDone}/{pBk}</span>
                <span>Sales: {formatINRCompact(mySalesDone)}/{formatINRCompact(pSales)}</span>
                <span>Rev: {formatINRCompact(myRevDone)}/{formatINRCompact(pRev)}</span>
              </div>
            </div>

            <div className="bg-slate-50 border border-slate-200 rounded-2xl p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div>
                <span className="text-[10px] font-black uppercase tracking-wider text-slate-700 block">
                  Total of All Branch Targets (4 Branches)
                </span>
                <span className="text-[11px] text-slate-500 font-medium">
                  Combined Palghar + Boisar + Saphale + Virar ({targetPeriodFilter})
                </span>
              </div>
              <div className="flex flex-wrap items-center gap-3 text-xs font-mono font-black text-slate-900">
                <span>SV: {allScaled.sv}</span>
                <span>Deals: {allScaled.bk}</span>
                <span>Sales: {formatINRCompact(allScaled.sales)}</span>
                <span>Rev: {formatINRCompact(allScaled.rev)}</span>
              </div>
            </div>
          </div>
        );
      })()}

      {/* Branch Tab Selector Toolbar */}
      {isAdminSandeep ? (
        <div className="bg-white p-2.5 rounded-2xl border border-slate-200 shadow-2xs flex flex-col xl:flex-row items-stretch xl:items-center justify-between gap-3">
          <div className="flex items-center gap-1.5 overflow-x-auto min-w-0 flex-1 pb-1 xl:pb-0 scrollbar-thin">
            {[
              { id: 'All', label: 'All Branches (4)', icon: Building2 },
              { id: 'Palghar', label: 'Palghar (Shubham)', icon: MapPin },
              { id: 'Boisar', label: 'Boisar (Pooja)', icon: MapPin },
              { id: 'Saphale', label: 'Saphale (Nandani)', icon: MapPin },
              { id: 'Virar', label: 'Virar (Arvind)', icon: MapPin },
            ].map(tab => {
              const isActive = activeTabBranch.toLowerCase() === tab.id.toLowerCase();
              return (
                <button
                  key={tab.id}
                  onClick={() => setActiveTabBranch(tab.id)}
                  className={`px-3 py-1.5 rounded-xl text-xs font-black transition-all cursor-pointer whitespace-nowrap shrink-0 flex items-center gap-1.5 ${
                    isActive 
                      ? 'bg-[#00AFD1] text-white shadow-2xs' 
                      : 'text-slate-600 hover:bg-slate-100'
                  }`}
                >
                  <tab.icon className="w-3.5 h-3.5" />
                  <span>{tab.label}</span>
                </button>
              );
            })}
          </div>

          <div className="relative w-full md:w-56">
            <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              placeholder="Search branch..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full pl-8 pr-3 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:border-[#00AFD1] text-slate-800 font-medium"
            />
          </div>
        </div>
      ) : null}

      {/* Sleek Branch Cards Grid */}
      <div className={`grid gap-4 ${displayedBranches.length === 1 ? 'grid-cols-1' : 'grid-cols-1 lg:grid-cols-2'}`}>
        {displayedBranches.map((branch) => {
          const bName = branch.name;
          const targetCfg = branchTargetsMap[bName] || DEFAULT_BRANCH_TARGETS[bName] || { svTarget: 50, bookingTarget: 10, salesTarget: 50000000, revenueTarget: 15000000 };
          const scaledTargets = getScaledTargets(targetCfg);
          const metrics = branchMetrics[bName] || { svConducted: 0, bookingsClosed: 0, bookingsPendingApproval: 0, salesAchieved: 0, revenueCollected: 0, assignedLeadsCount: 0 };

          // Calculate sum of employees' targets for this branch (stored separately)
          const now = new Date();
          const curMonthKey = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
          const bEmpSum = calculateBranchEmployeeTargetSum(bName, allStaff, employeeTargetsMap, curMonthKey);
          const mult = targetPeriodFilter === 'Yearly' ? 12 : targetPeriodFilter === '6 Months' ? 6 : targetPeriodFilter === 'Quarterly' ? 3 : 1;
          const scaledEmpSum = {
            ...bEmpSum,
            totalSalesTarget: bEmpSum.totalSalesTarget * mult,
            totalRevenueTarget: bEmpSum.totalRevenueTarget * mult,
            totalBookingUnitsTarget: bEmpSum.totalBookingUnitsTarget * mult,
            totalSiteVisitsTarget: bEmpSum.totalSiteVisitsTarget * mult,
          };
          const comp = getBranchTargetComparison(bName, scaledTargets, scaledEmpSum);

          const svPct = Math.round((metrics.svConducted / (scaledTargets.svTarget || 1)) * 100);
          const bookingPct = Math.round((metrics.bookingsClosed / (scaledTargets.bookingTarget || 1)) * 100);
          const salesPct = Math.round((metrics.salesAchieved / (scaledTargets.salesTarget || 1)) * 100);
          const revenuePct = Math.round((metrics.revenueCollected / (scaledTargets.revenueTarget || 1)) * 100);

          const branchStaff = allStaff.filter(s => {
            const nameLower = (s.name || '').toLowerCase();
            const roleLower = (s.role || '').toLowerCase();
            const desigLower = (s.designation || '').toLowerCase();
            const locLower = (s.location || '').toLowerCase();
            const bLower = bName.toLowerCase();

            // Exclude Top Management / Directors / Sandeep Sharma & Hemlata Sharma
            if (nameLower.includes('sandeep sharma') || nameLower.includes('hemlata sharma') || roleLower.includes('super admin') || roleLower.includes('director') || desigLower.includes('md & ceo')) {
              return false;
            }

            // Direct location match
            if (locLower === bLower || locLower.includes(bLower)) return true;
            if (desigLower.includes(bLower)) return true;
            return false;
          });

          return (
            <div 
              key={branch.id} 
              className="bg-white border border-slate-200 rounded-2xl p-4.5 shadow-2xs hover:shadow-xs transition-all space-y-3 font-sans"
            >
              {/* Branch Header Strip */}
              <div className="flex items-center justify-between pb-3 border-b border-slate-100">
                <div className="flex items-center gap-2.5">
                  <div className="w-9 h-9 rounded-xl bg-[#00AFD1] text-white flex items-center justify-center font-bold text-sm shrink-0 shadow-2xs">
                    <MapPin className="w-5 h-5" />
                  </div>
                  <div>
                    <div className="flex items-center gap-2">
                      <h3 className="text-base font-black text-slate-900">{branch.name} Branch</h3>
                      <span className="text-[10px] font-black px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 dark:bg-emerald-950/70 dark:text-emerald-300 dark:border-emerald-700/60">
                        {branch.status}
                      </span>
                    </div>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400 font-medium">
                      Manager: <strong className="text-slate-800 dark:text-slate-200">{branch.headName}</strong> ({branch.phone})
                    </p>
                  </div>
                </div>

                {isAdminSandeep && (
                  <button
                    onClick={() => handleOpenTargetModal(branch.name)}
                    className="px-3 py-1.5 bg-purple-50 hover:bg-purple-100 text-purple-700 dark:bg-purple-950/70 dark:text-purple-300 dark:hover:bg-purple-900/80 border border-purple-200/80 dark:border-purple-700/60 font-extrabold text-xs rounded-xl cursor-pointer transition-all flex items-center gap-1 shadow-2xs active:scale-95"
                  >
                    <Sliders className="w-3.5 h-3.5" /> Edit Targets
                  </button>
                )}
              </div>

              {/* 🎯 Branch Target vs Employees Target Sum Comparison Strip */}
              <div className="bg-slate-50/90 dark:bg-slate-900/40 rounded-xl p-3 border border-slate-200/80 dark:border-slate-800 space-y-2">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-black text-slate-800 dark:text-slate-200 flex items-center gap-1.5">
                    <Target className="w-3.5 h-3.5 text-purple-600 shrink-0" />
                    <span>Branch Target vs Employees Target Sum</span>
                  </span>
                  <span className={`text-[10px] font-black px-2 py-0.5 rounded-full ${
                    comp.salesAllocatedPct >= 95 && comp.salesAllocatedPct <= 105
                      ? 'bg-emerald-100 text-emerald-800 border border-emerald-200 dark:bg-emerald-950 dark:text-emerald-300 dark:border-emerald-700'
                      : comp.salesAllocatedPct < 95
                      ? 'bg-amber-100 text-amber-800 border border-amber-200 dark:bg-amber-950 dark:text-amber-300 dark:border-amber-700'
                      : 'bg-blue-100 text-blue-800 border border-blue-200 dark:bg-blue-950 dark:text-blue-300 dark:border-blue-700'
                  }`}>
                    {comp.salesAllocatedPct}% Sales Allocated ({bEmpSum.employeeCount} Staff)
                  </span>
                </div>

                <div className="grid grid-cols-3 gap-2 text-center text-xs">
                  <div className="bg-white dark:bg-slate-800/90 p-2 rounded-lg border border-slate-200/60 dark:border-slate-700">
                    <span className="text-[10px] text-slate-400 font-bold block uppercase tracking-wider">Gross Sales</span>
                    <div className="font-mono text-xs font-black text-slate-900 dark:text-white mt-0.5">
                      <span className="text-[10px] text-slate-400 font-sans font-bold">Branch: </span>
                      <span className="text-purple-700 dark:text-purple-300">{formatINRCompact(scaledTargets.salesTarget)}</span>
                    </div>
                    <div className="font-mono text-[11px] font-bold text-slate-600 dark:text-slate-300 mt-0.5">
                      <span className="text-[10px] text-slate-400 font-sans">Emp Sum: </span>
                      <span className="text-indigo-600 dark:text-indigo-400 font-black">{formatINRCompact(scaledEmpSum.totalSalesTarget)}</span>
                    </div>
                  </div>

                  <div className="bg-white dark:bg-slate-800/90 p-2 rounded-lg border border-slate-200/60 dark:border-slate-700">
                    <span className="text-[10px] text-slate-400 font-bold block uppercase tracking-wider">Deals Target</span>
                    <div className="font-mono text-xs font-black text-slate-900 dark:text-white mt-0.5">
                      <span className="text-[10px] text-slate-400 font-sans font-bold">Branch: </span>
                      <span className="text-blue-700 dark:text-blue-300">{scaledTargets.bookingTarget} Deals</span>
                    </div>
                    <div className="font-mono text-[11px] font-bold text-slate-600 dark:text-slate-300 mt-0.5">
                      <span className="text-[10px] text-slate-400 font-sans">Emp Sum: </span>
                      <span className="text-indigo-600 dark:text-indigo-400 font-black">{scaledEmpSum.totalBookingUnitsTarget} Deals</span>
                    </div>
                  </div>

                  <div className="bg-white dark:bg-slate-800/90 p-2 rounded-lg border border-slate-200/60 dark:border-slate-700">
                    <span className="text-[10px] text-slate-400 font-bold block uppercase tracking-wider">Site Visits</span>
                    <div className="font-mono text-xs font-black text-slate-900 dark:text-white mt-0.5">
                      <span className="text-[10px] text-slate-400 font-sans font-bold">Branch: </span>
                      <span className="text-purple-700 dark:text-purple-300">{scaledTargets.svTarget} SVs</span>
                    </div>
                    <div className="font-mono text-[11px] font-bold text-slate-600 dark:text-slate-300 mt-0.5">
                      <span className="text-[10px] text-slate-400 font-sans">Emp Sum: </span>
                      <span className="text-indigo-600 dark:text-indigo-400 font-black">{scaledEmpSum.totalSiteVisitsTarget} SVs</span>
                    </div>
                  </div>
                </div>

                {comp.salesGap !== 0 && (
                  <div className="flex flex-wrap items-center justify-between p-2 rounded-lg bg-amber-50 dark:bg-amber-950/60 border border-amber-200 dark:border-amber-800 text-amber-900 dark:text-amber-200 text-xs font-bold gap-2">
                    <div className="flex items-center gap-1.5 min-w-0">
                      <AlertTriangle className="w-3.5 h-3.5 text-amber-600 shrink-0" />
                      <span className="truncate">
                        Target mismatch: Branch target ({formatINRCompact(scaledTargets.salesTarget)}) differs from sum of {bEmpSum.employeeCount} staff ({formatINRCompact(scaledEmpSum.totalSalesTarget)}).
                      </span>
                    </div>
                    {isAdminSandeep && (
                      <button
                        type="button"
                        onClick={() => {
                          const latestBranchMap = getStoredBranchTargets();
                          const updated = {
                            ...latestBranchMap,
                            [bName]: {
                              ...targetCfg,
                              salesTarget: bEmpSum.totalSalesTarget,
                              revenueTarget: bEmpSum.totalRevenueTarget,
                              bookingTarget: bEmpSum.totalBookingUnitsTarget,
                              svTarget: bEmpSum.totalSiteVisitsTarget,
                              yearlySalesTarget: bEmpSum.totalSalesTarget * 12,
                              yearlyRevenueTarget: bEmpSum.totalRevenueTarget * 12,
                              yearlyBookingTarget: bEmpSum.totalBookingUnitsTarget * 12,
                              yearlySvTarget: bEmpSum.totalSiteVisitsTarget * 12
                            }
                          };
                          saveStoredBranchTargets(updated);
                          setBranchTargetsMap(updated);
                          setStaffActionToast(`✅ Successfully calculated and synced ${bName} branch target as sum of its employees!`);
                        }}
                        className="px-2 py-1 bg-amber-600 hover:bg-amber-700 text-white rounded-md text-[10px] font-black cursor-pointer transition-colors shadow-2xs whitespace-nowrap ml-auto"
                        title="Set branch target directly to match the sum of its employee targets"
                      >
                        Sync Branch to Employees Sum
                      </button>
                    )}
                  </div>
                )}
              </div>

              {/* Minimal 2x2 Target Metrics Grid */}
              <div className="grid grid-cols-2 gap-2.5">
                {/* Tile 1: Site Visits */}
                <div 
                  onClick={() => {
                    window.history.pushState({}, '', '?view=conversations/site-visits');
                    window.dispatchEvent(new Event('popstate'));
                  }}
                  className="bg-slate-50/80 hover:bg-purple-50/60 border border-slate-200/80 hover:border-purple-300 p-3 rounded-xl transition-all cursor-pointer group"
                >
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-black text-slate-700 group-hover:text-purple-700 flex items-center gap-1">
                      <Compass className="w-3.5 h-3.5 text-purple-600 shrink-0" /> Site Visit (SV)
                    </span>
                    <span className="text-[10px] font-black text-purple-700 bg-purple-100/90 px-1.5 py-0.5 rounded-md">
                      {svPct}%
                    </span>
                  </div>
                  <div className="mt-1.5 flex items-baseline justify-between font-mono">
                    <span className="text-base font-black text-slate-900">{metrics.svConducted}</span>
                    <span className="text-xs text-slate-400 font-bold">/ {scaledTargets.svTarget} SVs</span>
                  </div>
                  <div className="mt-0.5 text-[10px] text-indigo-600 font-bold font-mono">
                    Employees Sum: {scaledEmpSum.totalSiteVisitsTarget} SVs
                  </div>
                  <div className="w-full bg-slate-200/80 h-1.5 rounded-full overflow-hidden mt-1.5">
                    <div className="bg-purple-600 h-full rounded-full transition-all duration-300" style={{ width: `${Math.min(100, Math.max(0, svPct))}%` }} />
                  </div>
                </div>

                {/* Tile 2: Closed Bookings */}
                <div 
                  onClick={() => {
                    window.history.pushState({}, '', '?view=bookings/details');
                    window.dispatchEvent(new Event('popstate'));
                  }}
                  className="bg-slate-50/80 hover:bg-blue-50/60 border border-slate-200/80 hover:border-blue-300 p-3 rounded-xl transition-all cursor-pointer group"
                >
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-black text-slate-700 group-hover:text-blue-700 flex items-center gap-1">
                      <BookOpen className="w-3.5 h-3.5 text-blue-600 shrink-0" /> Closed Bookings
                    </span>
                    <span className="text-[10px] font-black text-blue-700 bg-blue-100/90 px-1.5 py-0.5 rounded-md">
                      {bookingPct}%
                    </span>
                  </div>
                  <div className="mt-1.5 flex items-baseline justify-between font-mono">
                    <span className="text-base font-black text-slate-900">{metrics.bookingsClosed}</span>
                    <span className="text-xs text-slate-400 font-bold">/ {scaledTargets.bookingTarget} Deals</span>
                  </div>
                  <div className="mt-0.5 text-[10px] text-indigo-600 font-bold font-mono">
                    Employees Sum: {scaledEmpSum.totalBookingUnitsTarget} Deals
                  </div>
                  {metrics.bookingsPendingApproval > 0 && (
                    <div className="mt-1 flex items-center justify-between text-[10px]">
                      <span className="font-bold text-amber-700 bg-amber-50 border border-amber-200/80 px-1.5 py-0.5 rounded">
                        {metrics.bookingsPendingApproval} Pending approval
                      </span>
                    </div>
                  )}
                  <div className="w-full bg-slate-200/80 h-1.5 rounded-full overflow-hidden mt-1.5">
                    <div className="bg-blue-600 h-full rounded-full transition-all duration-300" style={{ width: `${Math.min(100, Math.max(0, bookingPct))}%` }} />
                  </div>
                </div>

                {/* Tile 3: Sales Target */}
                <div 
                  onClick={() => {
                    window.history.pushState({}, '', '?view=bookings/details');
                    window.dispatchEvent(new Event('popstate'));
                  }}
                  className="bg-slate-50/80 hover:bg-cyan-50/60 border border-slate-200/80 hover:border-cyan-300 p-3 rounded-xl transition-all cursor-pointer group"
                >
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-black text-slate-700 group-hover:text-cyan-700 flex items-center gap-1">
                      <TrendingUp className="w-3.5 h-3.5 text-cyan-600 shrink-0" /> Sales Target
                    </span>
                    <span className="text-[10px] font-black text-cyan-700 bg-cyan-100/90 px-1.5 py-0.5 rounded-md">
                      {salesPct}%
                    </span>
                  </div>
                  <div className="mt-1.5 flex items-baseline justify-between font-mono">
                    <span className="text-sm font-black text-slate-900">{formatINRCompact(metrics.salesAchieved)}</span>
                    <span className="text-[11px] text-slate-400 font-bold font-sans">/ {formatINRCompact(scaledTargets.salesTarget)}</span>
                  </div>
                  <div className="mt-0.5 text-[10px] text-indigo-600 font-bold font-mono">
                    Employees Sum: {formatINRCompact(scaledEmpSum.totalSalesTarget)}
                  </div>
                  <div className="w-full bg-slate-200/80 h-1.5 rounded-full overflow-hidden mt-1.5">
                    <div className="bg-cyan-600 h-full rounded-full transition-all duration-300" style={{ width: `${Math.min(100, Math.max(0, salesPct))}%` }} />
                  </div>
                </div>

                {/* Tile 4: Revenue Target */}
                <div 
                  onClick={() => {
                    window.history.pushState({}, '', '?view=bookings/details');
                    window.dispatchEvent(new Event('popstate'));
                  }}
                  className="bg-slate-50/80 hover:bg-emerald-50/60 border border-slate-200/80 hover:border-emerald-300 p-3 rounded-xl transition-all cursor-pointer group"
                >
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-black text-slate-700 group-hover:text-emerald-700 flex items-center gap-1">
                      <IndianRupee className="w-3.5 h-3.5 text-emerald-600 shrink-0" /> Revenue Target
                    </span>
                    <span className="text-[10px] font-black text-emerald-700 bg-emerald-100/90 px-1.5 py-0.5 rounded-md">
                      {revenuePct}%
                    </span>
                  </div>
                  <div className="mt-1.5 flex items-baseline justify-between font-mono">
                    <span className="text-sm font-black text-slate-900">{formatINRCompact(metrics.revenueCollected)}</span>
                    <span className="text-[11px] text-slate-400 font-bold font-sans">/ {formatINRCompact(scaledTargets.revenueTarget)}</span>
                  </div>
                  <div className="mt-0.5 text-[10px] text-indigo-600 font-bold font-mono">
                    Employees Sum: {formatINRCompact(scaledEmpSum.totalRevenueTarget)}
                  </div>
                  <div className="w-full bg-slate-200/80 h-1.5 rounded-full overflow-hidden mt-1.5">
                    <div className="bg-emerald-600 h-full rounded-full transition-all duration-300" style={{ width: `${Math.min(100, Math.max(0, revenuePct))}%` }} />
                  </div>
                </div>

                {comp.salesGap !== 0 && (
                  <div className="flex flex-wrap items-center justify-between p-2 rounded-lg bg-amber-50 dark:bg-amber-950/60 border border-amber-200 dark:border-amber-800 text-amber-900 dark:text-amber-200 text-xs font-bold gap-2">
                    <div className="flex items-center gap-1.5 min-w-0">
                      <AlertTriangle className="w-3.5 h-3.5 text-amber-600 shrink-0" />
                      <span className="truncate">
                        Target mismatch: Branch target ({formatINRCompact(scaledTargets.salesTarget)}) differs from sum of {bEmpSum.employeeCount} staff ({formatINRCompact(scaledEmpSum.totalSalesTarget)}).
                      </span>
                    </div>
                    {isAdminSandeep && (
                      <button
                        type="button"
                        onClick={() => {
                          const latestBranchMap = getStoredBranchTargets();
                          const updated = {
                            ...latestBranchMap,
                            [bName]: {
                              ...targetCfg,
                              salesTarget: bEmpSum.totalSalesTarget,
                              revenueTarget: bEmpSum.totalRevenueTarget,
                              bookingTarget: bEmpSum.totalBookingUnitsTarget,
                              svTarget: bEmpSum.totalSiteVisitsTarget,
                              yearlySalesTarget: bEmpSum.totalSalesTarget * 12,
                              yearlyRevenueTarget: bEmpSum.totalRevenueTarget * 12,
                              yearlyBookingTarget: bEmpSum.totalBookingUnitsTarget * 12,
                              yearlySvTarget: bEmpSum.totalSiteVisitsTarget * 12
                            }
                          };
                          saveStoredBranchTargets(updated);
                          setBranchTargetsMap(updated);
                          setStaffActionToast(`✅ Successfully calculated and synced ${bName} branch target as sum of its employees!`);
                        }}
                        className="px-2 py-1 bg-amber-600 hover:bg-amber-700 text-white rounded-md text-[10px] font-black cursor-pointer transition-colors shadow-2xs whitespace-nowrap ml-auto"
                        title="Set branch target directly to match the sum of its employee targets"
                      >
                        Sync Branch to Employees Sum
                      </button>
                    )}
                  </div>
                )}
              </div>

              {/* Branch Card Bottom Footer (Complete Staff Roster List) */}
              <div className="pt-3 border-t border-slate-100 space-y-2.5">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-1.5">
                    <Users className="w-3.5 h-3.5 text-[#00AFD1]" />
                    <span className="text-xs font-black text-slate-800 uppercase tracking-wider">
                      Branch Staff Roster ({branchStaff.length} Members)
                    </span>
                  </div>

                  <button
                    onClick={() => onViewChange && onViewChange('branch-leads', branch.name)}
                    className="flex items-center gap-1 px-3 py-1 bg-emerald-50 hover:bg-emerald-100 text-emerald-700 font-extrabold rounded-lg text-xs cursor-pointer transition-all border border-emerald-200/60"
                  >
                    <span>View Leads ({metrics.assignedLeadsCount || 0})</span>
                    <ArrowUpRight className="w-3.5 h-3.5" />
                  </button>
                </div>

                {/* List of All Staff assigned to this Branch */}
                {branchStaff.length > 0 ? (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    {branchStaff.map((m) => {
                      const isHead = (m.name || '').toLowerCase().includes((branch.headName || '').toLowerCase()) || (m.role || '').toLowerCase().includes('head') || (m.role || '').toLowerCase().includes('manager');
                      const now = new Date();
                      const curMonthKey = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
                      const mMult = targetPeriodFilter === 'Yearly' ? 12 : targetPeriodFilter === '6 Months' ? 6 : targetPeriodFilter === 'Quarterly' ? 3 : 1;
                      const mTarget = resolveEmployeeTarget(m, employeeTargetsMap, curMonthKey);
                      const mSalesTarget = (Number(mTarget.salesTarget ?? mTarget.revenueTarget) || 0) * mMult;
                      const mConfirmed = (leads || []).filter(l => doesLeadBookingMatchStaff(l, m) && isBookingConfirmed(l) && !isCancelledBookingRecord(l));
                      const mAchieved = mConfirmed.reduce((sum, l) => sum + resolveOfficialAgreementValue(l), 0);
                      const mIsAccountant = (m.role || '').toLowerCase().includes('accountant');
                      return (
                        <div 
                          key={m.id} 
                          className={`p-2.5 rounded-xl border flex items-center justify-between gap-2.5 transition-all ${
                            isHead ? 'bg-purple-50/70 border-purple-200' : 'bg-slate-50/80 border-slate-200/80 hover:bg-slate-100/80'
                          }`}
                        >
                          <div className="flex items-center gap-2.5 min-w-0 flex-1">
                            <div className={`w-7 h-7 rounded-lg font-black text-xs flex items-center justify-center shrink-0 shadow-2xs ${
                              isHead ? 'bg-purple-600 text-white' : 'bg-[#00AFD1] text-white'
                            }`}>
                              {getInitials(m.name)}
                            </div>

                            <div className="min-w-0 flex-1">
                              <div className="flex items-center gap-1.5">
                                <p className="text-xs font-black text-slate-900 truncate" title={m.name}>{m.name}</p>
                                {isHead && (
                                  <span className="text-[9px] font-black uppercase px-1.5 py-0.2 rounded bg-purple-200 text-purple-900 shrink-0">
                                    Head
                                  </span>
                                )}
                              </div>
                              <p className="text-[10px] text-slate-500 font-medium truncate">
                                <span className="font-extrabold text-indigo-600 dark:text-indigo-400">
                                  {m.department ? `${m.department} Team` : ((m.role || '').toLowerCase().includes('telecaller') ? 'Telecalling Team' : 'Sales Team')}
                                </span> • {m.designation || m.role || 'Sales Executive'}
                              </p>
                              {!mIsAccountant && (
                                <p className="text-[10px] text-slate-600 font-bold truncate mt-0.5 tabular-nums">
                                  Target: <span className="text-slate-900 font-black">{formatINRCompact(mSalesTarget)}</span> • Achieved: <span className="text-emerald-700 font-black">{formatINRCompact(mAchieved)}</span>
                                </p>
                              )}
                            </div>
                          </div>

                          <div className="flex items-center gap-1.5 shrink-0">
                            {onUserChange && isBranchHeadOrAdmin && (
                              <button
                                type="button"
                                onClick={() => {
                                  onUserChange(m.id);
                                  setStaffActionToast(`Switched account to ${m.name} (${m.role})!`);
                                  setTimeout(() => setStaffActionToast(''), 3500);
                                }}
                                className={`flex items-center gap-1 px-2.5 py-1 rounded-lg text-[10px] font-black cursor-pointer transition-all shadow-2xs ${
                                  currentUser.id === m.id
                                    ? 'bg-emerald-600 text-white'
                                    : 'bg-[#00AFD1]/10 hover:bg-[#00AFD1] text-[#00AFD1] hover:text-slate-950 border border-[#00AFD1]/30 hover:border-[#00AFD1] active:scale-95'
                                }`}
                                title={currentUser.id === m.id ? 'Currently active account' : `Switch to ${m.name}'s ID & Account`}
                              >
                                <ArrowRightLeft className="w-3 h-3" />
                                <span>{currentUser.id === m.id ? 'Active ID' : 'Switch ID'}</span>
                              </button>
                            )}

                            {isAdminSandeep && (
                              <select
                                value={m.location || branch.name}
                                onChange={(e) => {
                                  const targetBranch = e.target.value;
                                  const updated = { ...m, location: targetBranch };
                                  if (onUpdateStaff) onUpdateStaff(updated);
                                  updateStoredStaff(updated);
                                  const nextStaff = allStaff.map(s => s.id === updated.id ? updated : s);
                                  syncBranchTargetsFromEmployeeTargets(getStoredEmployeeTargets(), nextStaff);
                                  setStaffActionToast(`Transferred ${m.name} to ${targetBranch} Branch!`);
                                  setTimeout(() => setStaffActionToast(''), 3500);
                                }}
                                title="Change Branch Location"
                                className="text-[10px] font-bold bg-white hover:bg-slate-50 border border-slate-200 rounded-lg px-2 py-1 text-slate-700 cursor-pointer focus:outline-none focus:border-[#00AFD1] shadow-2xs"
                              >
                                <option value="Boisar">Boisar</option>
                                <option value="Palghar">Palghar</option>
                                <option value="Virar">Virar</option>
                                <option value="Saphale">Saphale</option>
                                <option value="Head Office">Head Office</option>
                              </select>
                            )}

                            {m.phone && (
                              <a
                                href={buildTelHref(m.phone)}
                                {...getCallAnchorTouchProps()}
                                onClick={(e) => handleCallLinkClick(e, m.phone)}
                                className="crm-call-action p-1.5 rounded-md text-slate-400 hover:text-emerald-600 hover:bg-emerald-50 transition-colors inline-flex items-center justify-center"
                                title={`Call ${m.name} (${m.phone})`}
                              >
                                <Phone className="w-3.5 h-3.5" />
                              </a>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                ) : (
                  <p className="text-xs text-slate-400 font-medium italic">No specific staff assigned to this branch.</p>
                )}
              </div>
            </div>
          );
        })}
      </div>

      {/* Admin Set Branch Targets Modal (4 Fields) */}
      {isTargetModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white border border-slate-200 rounded-3xl w-full max-w-md p-6 shadow-2xl space-y-4 animate-in zoom-in-95 font-sans max-h-[90vh] overflow-y-auto">
            <div className="flex justify-between items-center pb-3 border-b border-slate-200">
              <div className="flex items-center gap-2">
                <div className="p-2 bg-purple-100 text-purple-700 rounded-xl">
                  <Target className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-sm font-black text-slate-900">Set Admin Targets for {targetEditBranchName} Branch</h3>
                  <p className="text-[11px] text-slate-500 font-medium">Configure SV, booking, sales target, & revenue monthly updates</p>
                </div>
              </div>
              <button onClick={() => setIsTargetModalOpen(false)} className="p-1.5 rounded-lg text-slate-400 hover:text-slate-800 cursor-pointer">
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSaveTargetSubmit} className="space-y-4 text-xs font-sans">
              <div>
                <label className="block font-bold text-slate-700 mb-1">Select Target Branch *</label>
                <select
                  value={targetEditBranchName}
                  onChange={(e) => {
                    const b = e.target.value;
                    setTargetEditBranchName(b);
                    const cfg = branchTargetsMap[b] || DEFAULT_BRANCH_TARGETS[b];
                    if (cfg) {
                      setTargetEditSv(cfg.svTarget ?? 0);
                      setTargetEditBooking(cfg.bookingTarget ?? 0);
                      
                      const mSl = cfg.salesTarget ?? 0;
                      const mRv = cfg.revenueTarget ?? 0;
                      const ySl = cfg.yearlySalesTarget ?? (mSl * 12);
                      const yRv = cfg.yearlyRevenueTarget ?? (mRv * 12);

                      const div = targetEditUnit === 'lakhs' ? 100000 : 10000000;
                      const mSlCr = Number((mSl / div).toFixed(2));
                      const mRvCr = Number((mRv / div).toFixed(2));
                      const ySlCr = Number((ySl / div).toFixed(2));
                      const yRvCr = Number((yRv / div).toFixed(2));

                      setTargetEditSalesCr(mSlCr);
                      setTargetEditRevenueCr(mRvCr);

                      const ySv = cfg.yearlySvTarget ?? ((cfg.svTarget ?? 0) * 12);
                      const yBk = cfg.yearlyBookingTarget ?? ((cfg.bookingTarget ?? 0) * 12);

                      setTargetEditYearlySv(ySv);
                      setTargetEditYearlyBooking(yBk);
                      setTargetEditYearlySalesCr(ySlCr);
                      setTargetEditYearlyRevenueCr(yRvCr);
                    }
                  }}
                  className="w-full bg-slate-50 border border-slate-300 text-slate-800 rounded-xl p-2.5 font-bold cursor-pointer focus:outline-none focus:border-purple-600 text-xs"
                >
                  <option value="Palghar">Palghar Branch (Shubham Pandey)</option>
                  <option value="Boisar">Boisar Branch (Pooja Pandey)</option>
                  <option value="Saphale">Saphale Branch (Nandani Yadav)</option>
                  <option value="Virar">Virar Branch (Arvind Sharma)</option>
                </select>
              </div>

              {/* Mode Toggle Button Bar */}
              <div className="flex items-center justify-between bg-slate-100 p-1 rounded-2xl border border-slate-200">
                <button
                  type="button"
                  onClick={() => setTargetInputMode('yearly')}
                  className={`w-1/2 py-2 text-xs font-black rounded-xl transition-all cursor-pointer flex items-center justify-center gap-1.5 ${
                    targetInputMode === 'yearly'
                      ? 'bg-purple-600 text-white shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <Sliders className="w-3.5 h-3.5" />
                  <span>📆 Set Yearly Targets</span>
                </button>
                <button
                  type="button"
                  onClick={() => setTargetInputMode('monthly')}
                  className={`w-1/2 py-2 text-xs font-black rounded-xl transition-all cursor-pointer flex items-center justify-center gap-1.5 ${
                    targetInputMode === 'monthly'
                      ? 'bg-purple-600 text-white shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <Calendar className="w-3.5 h-3.5" />
                  <span>🗓️ Set Monthly Targets</span>
                </button>
              </div>

              {/* Amount Unit Toggle: Lakhs (L) vs Crores (Cr) */}
              <div className="flex items-center justify-between bg-slate-50 px-3 py-2 rounded-xl border border-slate-200">
                <span className="text-[11px] font-bold text-slate-700">Sales &amp; Revenue Unit</span>
                <div className="flex items-center bg-white p-0.5 rounded-lg border border-slate-200">
                  <button
                    type="button"
                    onClick={() => {
                      if (targetEditUnit !== 'lakhs') {
                        setTargetEditSalesCr(v => Number(((Number(v) || 0) * 100).toFixed(2)));
                        setTargetEditRevenueCr(v => Number(((Number(v) || 0) * 100).toFixed(2)));
                        setTargetEditYearlySalesCr(v => Number(((Number(v) || 0) * 100).toFixed(2)));
                        setTargetEditYearlyRevenueCr(v => Number(((Number(v) || 0) * 100).toFixed(2)));
                        setTargetEditUnit('lakhs');
                      }
                    }}
                    className={`px-2.5 py-1 rounded-md text-[11px] font-black cursor-pointer transition-all ${
                      targetEditUnit === 'lakhs' ? 'bg-purple-600 text-white shadow-xs' : 'text-slate-600'
                    }`}
                  >
                    Lakhs (L)
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      if (targetEditUnit !== 'cr') {
                        setTargetEditSalesCr(v => Number(((Number(v) || 0) / 100).toFixed(2)));
                        setTargetEditRevenueCr(v => Number(((Number(v) || 0) / 100).toFixed(2)));
                        setTargetEditYearlySalesCr(v => Number(((Number(v) || 0) / 100).toFixed(2)));
                        setTargetEditYearlyRevenueCr(v => Number(((Number(v) || 0) / 100).toFixed(2)));
                        setTargetEditUnit('cr');
                      }
                    }}
                    className={`px-2.5 py-1 rounded-md text-[11px] font-black cursor-pointer transition-all ${
                      targetEditUnit === 'cr' ? 'bg-purple-600 text-white shadow-xs' : 'text-slate-600'
                    }`}
                  >
                    Crores (Cr)
                  </button>
                </div>
              </div>

              {targetInputMode === 'yearly' ? (
                <>
                  {/* Field 1: Yearly Site Visit (SV) Target */}
                  <div>
                    <label className="block font-bold text-slate-700 mb-1">1. Yearly Site Visit (SV) Target *</label>
                    <div className="relative">
                      <Compass className="w-4 h-4 text-purple-600 absolute left-3 top-1/2 -translate-y-1/2" />
                      <input
                        type="text"
                        inputMode="numeric"
                        required
                        value={targetEditYearlySv}
                        onChange={(e) => {
                          const valStr = e.target.value;
                          setTargetEditYearlySv(valStr);
                          const num = Number(valStr);
                          if (!isNaN(num) && valStr !== '') {
                            setTargetEditSv(Math.round(num / 12));
                          }
                        }}
                        className="w-full pl-9 pr-3 py-2.5 bg-slate-50 border border-slate-300 rounded-xl text-slate-800 font-bold focus:outline-none focus:border-purple-600 text-xs"
                        placeholder="Type yearly SV target manually (e.g. 720)"
                      />
                    </div>
                    <span className="text-[10px] text-purple-700 font-extrabold mt-1 block">
                      💡 Monthly Breakdown: ~{Math.round((Number(targetEditYearlySv) || 0) / 12)} SVs | Quarterly ~{Math.round((Number(targetEditYearlySv) || 0) / 4)} SVs
                    </span>
                  </div>

                  {/* Field 2: Yearly Closed Bookings Target */}
                  <div>
                    <label className="block font-bold text-slate-700 mb-1">2. Yearly Closed Bookings Target *</label>
                    <div className="relative">
                      <BookOpen className="w-4 h-4 text-blue-600 absolute left-3 top-1/2 -translate-y-1/2" />
                      <input
                        type="text"
                        inputMode="numeric"
                        required
                        value={targetEditYearlyBooking}
                        onChange={(e) => {
                          const valStr = e.target.value;
                          setTargetEditYearlyBooking(valStr);
                          const num = Number(valStr);
                          if (!isNaN(num) && valStr !== '') {
                            setTargetEditBooking(Math.round(num / 12));
                          }
                        }}
                        className="w-full pl-9 pr-3 py-2.5 bg-slate-50 border border-slate-300 rounded-xl text-slate-800 font-bold focus:outline-none focus:border-purple-600 text-xs"
                        placeholder="Type yearly booking target manually (e.g. 144)"
                      />
                    </div>
                    <span className="text-[10px] text-blue-700 font-extrabold mt-1 block">
                      💡 Monthly Breakdown: ~{Math.round((Number(targetEditYearlyBooking) || 0) / 12)} Deals | Quarterly ~{Math.round((Number(targetEditYearlyBooking) || 0) / 4)} Deals
                    </span>
                  </div>

                  {/* Field 3: Yearly Sales Target */}
                  <div>
                    <label className="block font-bold text-slate-700 mb-1">
                      3. Yearly Sales Target ({targetEditUnit === 'lakhs' ? 'Gross Value in ₹ Lakhs' : 'Gross Value in ₹ Cr'}) *
                    </label>
                    <div className="relative">
                      <TrendingUp className="w-4 h-4 text-cyan-600 absolute left-3 top-1/2 -translate-y-1/2" />
                      <input
                        type="text"
                        inputMode="decimal"
                        required
                        value={targetEditYearlySalesCr}
                        onChange={(e) => {
                          const valStr = e.target.value;
                          setTargetEditYearlySalesCr(valStr);
                          const num = Number(valStr);
                          if (!isNaN(num) && valStr !== '') {
                            setTargetEditSalesCr(Number((num / 12).toFixed(2)));
                          }
                        }}
                        className="w-full pl-9 pr-3 py-2.5 bg-slate-50 border border-slate-300 rounded-xl text-slate-800 font-bold focus:outline-none focus:border-cyan-600 text-xs font-mono"
                        placeholder={targetEditUnit === 'lakhs' ? 'Type yearly sales in Lakhs (e.g. 6000 for 60 Cr)' : 'Type yearly sales in Cr (e.g. 60)'}
                      />
                    </div>
                    <span className="text-[10px] text-cyan-700 font-extrabold mt-1 block">
                      💡 Yearly Sales Goal: {formatINRCompact((Number(targetEditYearlySalesCr) || 0) * (targetEditUnit === 'lakhs' ? 100000 : 10000000))} (Monthly ~{formatINRCompact(((Number(targetEditYearlySalesCr) || 0) / 12) * (targetEditUnit === 'lakhs' ? 100000 : 10000000))})
                    </span>
                  </div>

                  {/* Field 4: Yearly Revenue Collection Target */}
                  <div>
                    <label className="block font-bold text-slate-700 mb-1">
                      4. Yearly Revenue Target ({targetEditUnit === 'lakhs' ? 'Collection in ₹ Lakhs' : 'Collection in ₹ Cr'}) *
                    </label>
                    <div className="relative">
                      <IndianRupee className="w-4 h-4 text-emerald-600 absolute left-3 top-1/2 -translate-y-1/2" />
                      <input
                        type="text"
                        inputMode="decimal"
                        required
                        value={targetEditYearlyRevenueCr}
                        onChange={(e) => {
                          const valStr = e.target.value;
                          setTargetEditYearlyRevenueCr(valStr);
                          const num = Number(valStr);
                          if (!isNaN(num) && valStr !== '') {
                            setTargetEditRevenueCr(Number((num / 12).toFixed(2)));
                          }
                        }}
                        className="w-full pl-9 pr-3 py-2.5 bg-slate-50 border border-slate-300 rounded-xl text-slate-800 font-bold focus:outline-none focus:border-emerald-600 text-xs font-mono"
                        placeholder={targetEditUnit === 'lakhs' ? 'Type yearly revenue in Lakhs (e.g. 1800 for 18 Cr)' : 'Type yearly revenue in Cr (e.g. 18)'}
                      />
                    </div>
                    <span className="text-[10px] text-emerald-700 font-extrabold mt-1 block">
                      💡 Yearly Revenue Goal: {formatINRCompact((Number(targetEditYearlyRevenueCr) || 0) * (targetEditUnit === 'lakhs' ? 100000 : 10000000))} (Monthly ~{formatINRCompact(((Number(targetEditYearlyRevenueCr) || 0) / 12) * (targetEditUnit === 'lakhs' ? 100000 : 10000000))})
                    </span>
                  </div>
                </>
              ) : (
                <>
                  {/* Field 1: Monthly Site Visit (SV) Target */}
                  <div>
                    <label className="block font-bold text-slate-700 mb-1">1. Monthly Site Visit (SV) Target *</label>
                    <div className="relative">
                      <Compass className="w-4 h-4 text-purple-600 absolute left-3 top-1/2 -translate-y-1/2" />
                      <input
                        type="text"
                        inputMode="numeric"
                        required
                        value={targetEditSv}
                        onChange={(e) => {
                          const valStr = e.target.value;
                          setTargetEditSv(valStr);
                          const num = Number(valStr);
                          if (!isNaN(num) && valStr !== '') {
                            setTargetEditYearlySv(num * 12);
                          }
                        }}
                        className="w-full pl-9 pr-3 py-2.5 bg-slate-50 border border-slate-300 rounded-xl text-slate-800 font-bold focus:outline-none focus:border-purple-600 text-xs"
                        placeholder="Type monthly SV target manually (e.g. 60)"
                      />
                    </div>
                    <span className="text-[10px] text-purple-700 font-extrabold mt-1 block">
                      💡 Projection: Yearly Goal = {(Number(targetEditSv) || 0) * 12} SVs | Quarterly ~{(Number(targetEditSv) || 0) * 3} SVs
                    </span>
                  </div>

                  {/* Field 2: Monthly Closed Bookings Target */}
                  <div>
                    <label className="block font-bold text-slate-700 mb-1">2. Monthly Closed Bookings Target *</label>
                    <div className="relative">
                      <BookOpen className="w-4 h-4 text-blue-600 absolute left-3 top-1/2 -translate-y-1/2" />
                      <input
                        type="text"
                        inputMode="numeric"
                        required
                        value={targetEditBooking}
                        onChange={(e) => {
                          const valStr = e.target.value;
                          setTargetEditBooking(valStr);
                          const num = Number(valStr);
                          if (!isNaN(num) && valStr !== '') {
                            setTargetEditYearlyBooking(num * 12);
                          }
                        }}
                        className="w-full pl-9 pr-3 py-2.5 bg-slate-50 border border-slate-300 rounded-xl text-slate-800 font-bold focus:outline-none focus:border-purple-600 text-xs"
                        placeholder="Type monthly booking target manually (e.g. 12)"
                      />
                    </div>
                    <span className="text-[10px] text-blue-700 font-extrabold mt-1 block">
                      💡 Projection: Yearly Goal = {(Number(targetEditBooking) || 0) * 12} Deals | Quarterly ~{(Number(targetEditBooking) || 0) * 3} Deals
                    </span>
                  </div>

                  {/* Field 3: Monthly Sales Target */}
                  <div>
                    <label className="block font-bold text-slate-700 mb-1">
                      3. Monthly Sales Target ({targetEditUnit === 'lakhs' ? 'Gross Value in ₹ Lakhs' : 'Gross Value in ₹ Cr'}) *
                    </label>
                    <div className="relative">
                      <TrendingUp className="w-4 h-4 text-cyan-600 absolute left-3 top-1/2 -translate-y-1/2" />
                      <input
                        type="text"
                        inputMode="decimal"
                        required
                        value={targetEditSalesCr}
                        onChange={(e) => {
                          const valStr = e.target.value;
                          setTargetEditSalesCr(valStr);
                          const num = Number(valStr);
                          if (!isNaN(num) && valStr !== '') {
                            setTargetEditYearlySalesCr(Number((num * 12).toFixed(2)));
                          }
                        }}
                        className="w-full pl-9 pr-3 py-2.5 bg-slate-50 border border-slate-300 rounded-xl text-slate-800 font-bold focus:outline-none focus:border-cyan-600 text-xs font-mono"
                        placeholder={targetEditUnit === 'lakhs' ? 'Type monthly sales in Lakhs (e.g. 500 for 5 Cr)' : 'Type monthly sales in Cr (e.g. 5)'}
                      />
                    </div>
                    <span className="text-[10px] text-cyan-700 font-extrabold mt-1 block">
                      💡 Monthly Goal: {formatINRCompact((Number(targetEditSalesCr) || 0) * (targetEditUnit === 'lakhs' ? 100000 : 10000000))} (Yearly Goal: {formatINRCompact((Number(targetEditSalesCr) || 0) * 12 * (targetEditUnit === 'lakhs' ? 100000 : 10000000))})
                    </span>
                  </div>

                  {/* Field 4: Monthly Revenue Target */}
                  <div>
                    <label className="block font-bold text-slate-700 mb-1">
                      4. Monthly Revenue Target ({targetEditUnit === 'lakhs' ? 'Collection in ₹ Lakhs' : 'Collection in ₹ Cr'}) *
                    </label>
                    <div className="relative">
                      <IndianRupee className="w-4 h-4 text-emerald-600 absolute left-3 top-1/2 -translate-y-1/2" />
                      <input
                        type="text"
                        inputMode="decimal"
                        required
                        value={targetEditRevenueCr}
                        onChange={(e) => {
                          const valStr = e.target.value;
                          setTargetEditRevenueCr(valStr);
                          const num = Number(valStr);
                          if (!isNaN(num) && valStr !== '') {
                            setTargetEditYearlyRevenueCr(Number((num * 12).toFixed(2)));
                          }
                        }}
                        className="w-full pl-9 pr-3 py-2.5 bg-slate-50 border border-slate-300 rounded-xl text-slate-800 font-bold focus:outline-none focus:border-emerald-600 text-xs font-mono"
                        placeholder={targetEditUnit === 'lakhs' ? 'Type monthly revenue in Lakhs (e.g. 150 for 1.5 Cr)' : 'Type monthly revenue in Cr (e.g. 1.5)'}
                      />
                    </div>
                    <span className="text-[10px] text-emerald-700 font-extrabold mt-1 block">
                      💡 Monthly Collection Goal: {formatINRCompact((Number(targetEditRevenueCr) || 0) * (targetEditUnit === 'lakhs' ? 100000 : 10000000))} (Yearly Goal: {formatINRCompact((Number(targetEditRevenueCr) || 0) * 12 * (targetEditUnit === 'lakhs' ? 100000 : 10000000))})
                    </span>
                  </div>
                </>
              )}

              <div className="flex gap-2 justify-end pt-3 border-t border-slate-200">
                <button
                  type="button"
                  onClick={() => setIsTargetModalOpen(false)}
                  className="px-4 py-2 text-slate-600 hover:text-slate-800 rounded-xl bg-slate-100 hover:bg-slate-200 font-bold cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 bg-purple-600 hover:bg-purple-700 text-white rounded-xl font-extrabold shadow-md cursor-pointer active:scale-95"
                >
                  Save Branch Target
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Edit Branch Basic Info Modal */}
      {isEditModalOpen && editForm && (
        <div className="fixed inset-0 z-50 bg-slate-900/45 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white border border-slate-200 rounded-2xl w-full max-w-sm p-6 shadow-2xl font-sans">
            <div className="flex justify-between items-center mb-5 pb-3 border-b border-slate-200">
              <h3 className="text-sm font-extrabold text-slate-900 flex items-center gap-1.5">
                <Edit3 className="w-4.5 h-4.5 text-[#00AFD1]" />
                Adjust Branch Information
              </h3>
              <button onClick={() => setIsEditModalOpen(false)} className="p-1 rounded text-slate-400 hover:text-slate-800 cursor-pointer">
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleEditSubmit} className="space-y-4 text-xs">
              <div>
                <label className="block text-slate-600 font-medium mb-1.5">Branch Name</label>
                <input
                  type="text"
                  required
                  value={editForm.name}
                  onChange={(e) => setEditForm({...editForm, name: e.target.value})}
                  className="w-full bg-slate-50 border border-slate-200 text-slate-800 rounded-lg p-2.5 focus:border-[#00AFD1] focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-slate-600 font-medium mb-1.5">Branch Head Name</label>
                <input
                  type="text"
                  required
                  value={editForm.headName}
                  onChange={(e) => setEditForm({...editForm, headName: e.target.value})}
                  className="w-full bg-slate-50 border border-slate-200 text-slate-800 rounded-lg p-2.5 focus:border-[#00AFD1] focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-slate-600 font-medium mb-1.5">Office Address</label>
                <textarea
                  value={editForm.address}
                  onChange={(e) => setEditForm({...editForm, address: e.target.value})}
                  rows={2}
                  className="w-full bg-slate-50 border border-slate-200 text-slate-800 rounded-lg p-2.5 focus:border-[#00AFD1] focus:outline-none resize-none"
                />
              </div>

              <div className="flex gap-2 justify-end pt-3 border-t border-slate-200">
                <button
                  type="button"
                  onClick={() => setIsEditModalOpen(false)}
                  className="px-4 py-2 text-slate-500 hover:text-slate-800 rounded-lg bg-slate-100 hover:bg-slate-200 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 bg-[#00AFD1] hover:bg-[#0098b8] text-white rounded-lg font-bold shadow-md cursor-pointer"
                >
                  Save Adjustments
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Add New Branch Modal */}
      {isAddModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/45 backdrop-blur-xs flex items-center justify-center p-4 animate-in fade-in duration-200">
          <div className="bg-white border border-slate-200 rounded-2xl w-full max-w-md p-6 shadow-2xl font-sans animate-in zoom-in-95 duration-150">
            <div className="flex justify-between items-center mb-5 pb-3 border-b border-slate-200">
              <h3 className="text-sm font-extrabold text-slate-900 flex items-center gap-1.5">
                <Plus className="w-4.5 h-4.5 text-[#00AFD1]" />
                Add New Regional Branch
              </h3>
              <button onClick={() => setIsAddModalOpen(false)} className="p-1 rounded text-slate-400 hover:text-slate-800 cursor-pointer">
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleAddSubmit} className="space-y-3.5 text-xs">
              <div>
                <label className="block text-slate-700 font-bold mb-1">Branch Name *</label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Dahanu Branch"
                  value={addForm.name}
                  onChange={(e) => setAddForm({...addForm, name: e.target.value})}
                  className="w-full bg-slate-50 border border-slate-200 text-slate-800 font-medium rounded-xl p-2.5 focus:border-[#00AFD1] focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-slate-700 font-bold mb-1">Branch Manager / Head Name *</label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Ramesh Patil"
                  value={addForm.headName}
                  onChange={(e) => setAddForm({...addForm, headName: e.target.value})}
                  className="w-full bg-slate-50 border border-slate-200 text-slate-800 font-medium rounded-xl p-2.5 focus:border-[#00AFD1] focus:outline-none"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-slate-700 font-bold mb-1">Manager Phone</label>
                  <input
                    type="tel"
                    placeholder="+91 98765 43210"
                    value={addForm.phone}
                    onChange={(e) => setAddForm({...addForm, phone: e.target.value})}
                    className="w-full bg-slate-50 border border-slate-200 text-slate-800 font-medium rounded-xl p-2.5 focus:border-[#00AFD1] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-slate-700 font-bold mb-1">Manager Email</label>
                  <input
                    type="email"
                    placeholder="branch@growmore.com"
                    value={addForm.email}
                    onChange={(e) => setAddForm({...addForm, email: e.target.value})}
                    className="w-full bg-slate-50 border border-slate-200 text-slate-800 font-medium rounded-xl p-2.5 focus:border-[#00AFD1] focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <label className="block text-slate-700 font-bold mb-1">Office Address</label>
                <textarea
                  value={addForm.address}
                  onChange={(e) => setAddForm({...addForm, address: e.target.value})}
                  rows={2}
                  placeholder="Enter full office street address, landmark, and pin code..."
                  className="w-full bg-slate-50 border border-slate-200 text-slate-800 font-medium rounded-xl p-2.5 focus:border-[#00AFD1] focus:outline-none resize-none"
                />
              </div>

              <div>
                <label className="block text-slate-700 font-bold mb-1">Monthly Sales Target (in ₹)</label>
                <input
                  type="number"
                  min={0}
                  step={100000}
                  value={addForm.targetSales}
                  onChange={(e) => setAddForm({...addForm, targetSales: Number(e.target.value)})}
                  className="w-full bg-slate-50 border border-slate-200 text-slate-800 font-mono font-bold rounded-xl p-2.5 focus:border-[#00AFD1] focus:outline-none"
                />
                <span className="text-[10px] text-emerald-700 font-bold mt-1 block">
                  Target Amount: {formatINR(addForm.targetSales || 0)}
                </span>
              </div>

              <div className="flex gap-2 justify-end pt-3 border-t border-slate-200">
                <button
                  type="button"
                  onClick={() => setIsAddModalOpen(false)}
                  className="px-4 py-2 text-slate-500 hover:text-slate-800 rounded-xl bg-slate-100 hover:bg-slate-200 font-bold cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 bg-[#00AFD1] hover:bg-[#0098b8] text-white rounded-xl font-extrabold shadow-md cursor-pointer active:scale-95"
                >
                  Create New Branch
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

