import React, { useState, useMemo } from 'react';
import { 
  TrendingUp, 
  Users, 
  Calendar, 
  MapPin, 
  CheckSquare, 
  IndianRupee, 
  Target, 
  ArrowUpRight, 
  ArrowDownRight,
  Flame,
  Award,
  AlertCircle,
  PhoneCall,
  CheckCircle2,
  Clock,
  Building,
  Activity,
  CreditCard,
  PieChart as PieIcon,
  BarChart3,
  Filter,
  Sparkles,
  ChevronRight,
  LayoutDashboard,
  Search,
  ChevronLeft
} from 'lucide-react';
import { 
  ResponsiveContainer, 
  LineChart,
  Line,
  PieChart, 
  Pie, 
  Cell, 
  BarChart, 
  Bar, 
  XAxis, 
  YAxis, 
  Tooltip, 
  Legend,
  CartesianGrid,
  AreaChart,
  Area
} from 'recharts';
import { formatINR, formatINRCompact, formatTimeOnly, getBookingRevenue } from '../utils/formatUtils';
import { getEffectiveLeadSource } from '../services/leadSourcesService';
import { Lead, Booking, Staff, Property, FollowUpSchedule, ActivityLog } from '../types';
import { createInitialsAvatar } from '../data';
import { isLeadWhatsAppContacted } from '../utils/whatsappUtils';
import { isLeadUntouchedOrInactive24h, isLeadNewEnquiry, isLeadArrivedLast24Hours, isCasaCityLead, isBookedLead, isBookingCompleted, isBookingConfirmed, isBookingPendingApproval, isSiteVisitCompleted, isRevisitCompleted, getStoredRoutingRules, isRuleMatchingLead, isLeadAssignedToUser, getLeadBranch, parseAgreementValue } from '../leadRouting';
import { isOverdueFollowup, getSharedCrmMetrics, getSiteVisitsMetric, getBookingsWonMetric, getTotalLeadsMetric, getAchievedBookings } from '../services/crmMetricsService';
import { getStoredBranchTargets, subscribeToBranchTargets } from '../services/targetService';
import {
  TaskItem,
  canUserViewTask,
  getStoredTasks,
  subscribeToTasks,
} from '../services/tasksService';
import {
  isRelevantSalesAssignee,
  resolveStaffAssignmentBranch,
} from '../utils/leadAssignmentUtils';
import { isLeadYesterdayOnwards } from '../utils/dateUtils';
import { UnassignedLeadsAlertBanner } from './UnassignedLeadsAlertBanner';
import { buildTelHref, getCallAnchorTouchProps, handleCallLinkClick } from '../utils/callUtils';

interface DashboardViewProps {
  leads: Lead[];
  bookings: Booking[];
  properties: Property[];
  allStaff: Staff[];
  followUps?: FollowUpSchedule[];
  activityLogs?: ActivityLog[];
  onViewChange?: (view: string) => void;
  currentUser?: Staff;
  onUpdateLead?: (lead: Lead) => void;
  campaignBranchMappings?: Record<string, string>;
  onUpdateCampaignBranch?: (campaignName: string, newBranch: string) => void;
  onRunSlaAssignment?: () => void;
}

export default function DashboardView({ 
  leads = [], 
  bookings = [], 
  properties = [], 
  allStaff = [],
  followUps = [],
  activityLogs = [],
  onViewChange = () => {},
  currentUser,
  onUpdateLead,
  campaignBranchMappings: propsCampaignBranchMappings,
  onUpdateCampaignBranch,
  onRunSlaAssignment
}: DashboardViewProps) {
  // Campaign Branch Mappings state
  const campaignBranchMappings = propsCampaignBranchMappings || {
    'Fair Township': 'Palghar',
    'Fair Towanship': 'Palghar',
    'Decent Skyrise': 'Boisar',
    'New Call Virar Leads campaign': 'Virar',
    '2 Rajlaxmi Park Leads campaign': 'Saphale',
    'New Boisar Leads campaign': 'Boisar'
  };

  // Branch Heads Map
  const branchHeadsMap = useMemo<Record<string, { name: string; phone: string; email: string; avatar: string }>>(() => {
    const findAvatar = (name: string, fallback: string) => {
      const found = allStaff.find(s => s.name.toLowerCase() === name.toLowerCase());
      return found?.avatar || fallback;
    };

    return {
      'Boisar': {
        name: 'Pooja Pandey',
        phone: '+91 79728 89852',
        email: 'pooja.pandey@growmore.com',
        avatar: findAvatar('Pooja Pandey', createInitialsAvatar('Pooja Pandey', '3B82F6'))
      },
      'Virar': {
        name: 'Arvind Sharma',
        phone: '+91 80073 66707',
        email: 'arvind.sharma@growmore.com',
        avatar: findAvatar('Arvind Sharma', createInitialsAvatar('Arvind Sharma', '6366F1'))
      },
      'Palghar': {
        name: 'Shubham Pandey',
        phone: '+91 87882 80377',
        email: 'shubham.pandey@growmore.com',
        avatar: findAvatar('Shubham Pandey', createInitialsAvatar('Shubham Pandey', 'F59E0B'))
      },
      'Saphale': {
        name: 'Nandani Yadav',
        phone: '+91 72195 75370',
        email: 'nandani.yadav@growmore.com',
        avatar: findAvatar('Nandani Yadav', createInitialsAvatar('Nandani Yadav', '10B981'))
      }
    };
  }, [allStaff]);

  // Role-based visibility scoping
  const isSuperAdminOrDirector = !currentUser || currentUser.role === 'Super Admin' || currentUser.role === 'Director';
  const isBranchHead = currentUser?.designation?.toLowerCase().includes('branch head') || currentUser?.role === 'Sales Manager';
  const isAuthorizedForBranchDashboard = isSuperAdminOrDirector;
  const userBranchLocation = currentUser?.location && currentUser.location !== 'Head Office' ? currentUser.location : 'All';
  const isBranchScopedUser = !isSuperAdminOrDirector && userBranchLocation !== 'All';

  // Effective active branch filter (forced to user's branch if Branch Head / Sales Executive)
  const defaultBranch = isBranchScopedUser ? userBranchLocation : 'All';
  const [selectedBranchFilter, setSelectedBranchFilter] = useState<string>(defaultBranch);

  // Sync active branch view whenever the logged-in user persona changes
  React.useEffect(() => {
    if (isBranchScopedUser) {
      setSelectedBranchFilter(userBranchLocation);
    } else {
      setSelectedBranchFilter('All');
    }
  }, [currentUser?.id, userBranchLocation, isBranchScopedUser]);

  const activeBranch = isBranchScopedUser ? userBranchLocation : selectedBranchFilter;

  // Sell.do dashboard specific state variables
  const [seldoTab, setSeldoTab] = useState<'agenda' | 'tasks'>('agenda');
  const [seldoAgendaFilter, setSeldoAgendaFilter] = useState<'all' | 'visits' | 'followups'>('all');
  const [seldoSearch, setSeldoSearch] = useState('');
  const [availability, setAvailability] = useState<'Available' | 'Busy' | 'Offline'>('Available');
  const [expandedCustomFieldsLeadId, setExpandedCustomFieldsLeadId] = useState<string | null>(null);

  const [branchTargetsMap, setBranchTargetsMap] = useState(() => getStoredBranchTargets());
  React.useEffect(() => {
    return subscribeToBranchTargets((updated) => {
      setBranchTargetsMap(updated);
    });
  }, []);

  const [crmTasks, setCrmTasks] = useState<TaskItem[]>(() => getStoredTasks());
  React.useEffect(() => {
    return subscribeToTasks(setCrmTasks);
  }, []);

  const openAllocatedTasks = React.useMemo(() => {
    return crmTasks.filter(t => {
      if (t.archived || t.status === 'Completed') return false;
      if (!currentUser) return true;
      return canUserViewTask(t, currentUser, allStaff);
    });
  }, [crmTasks, currentUser, allStaff]);

  const handleAssignCampaign = (campaignName: string, newBranch: string) => {
    if (onUpdateCampaignBranch) {
      onUpdateCampaignBranch(campaignName, newBranch);
    }
  };

  // Scoped Leads filter calculation for Dashboard
  // Owner Sandeep Sharma sees ALL total leads across all Facebook campaigns & sources
  // Branch Heads see ONLY campaigns assigned to their branch by Sandeep Sharma
  const isOwnerSandeep = !currentUser || currentUser.role === 'Super Admin' || currentUser.id === 'emp_1' || currentUser.name?.toLowerCase().includes('sandeep sharma');

  const scopedLeads = React.useMemo(() => {
    const activeLeads = leads || [];
    if (isOwnerSandeep && (!activeBranch || activeBranch === 'All')) {
      return activeLeads;
    }

    let campaignAssignments: Record<string, { branch: string; headId: string; headName: string }> = {
      'Meta Ads — Shree Super Homez': { branch: 'Boisar', headId: 'emp_3', headName: 'Pooja Pandey' },
      'Meta Ads — Sky City Virar': { branch: 'Virar', headId: 'emp_4', headName: 'Arvind Sharma' },
      'Meta Ads — Growmore Palghar Trade Center': { branch: 'Palghar', headId: 'emp_5', headName: 'Shubham Pandey' },
      'Meta Ads — Saphale Green Valley': { branch: 'Saphale', headId: 'emp_6', headName: 'Nandani Yadav' },
      'Meta Ads — General Branding & CP': { branch: 'Palghar', headId: 'emp_5', headName: 'Shubham Pandey' },
    };
    try {
      const saved = localStorage.getItem('growmore_campaign_assignments_v1');
      if (saved) campaignAssignments = JSON.parse(saved);
    } catch {}

    const nameLower = (currentUser?.name || '').toLowerCase();
    let targetBranch = (activeBranch && activeBranch !== 'All' ? activeBranch : userBranchLocation).toLowerCase();
    if (nameLower.includes('arvind sharma') || currentUser?.id === 'emp_4') targetBranch = 'virar';
    if (nameLower.includes('shubham pandey') || currentUser?.id === 'emp_5') targetBranch = 'palghar';
    if (nameLower.includes('pooja pandey') || currentUser?.id === 'emp_3') targetBranch = 'boisar';
    if (nameLower.includes('nandani yadav') || currentUser?.id === 'emp_6') targetBranch = 'saphale';

    const isBranchHead = Boolean(
      nameLower.includes('arvind sharma') ||
      nameLower.includes('shubham pandey') ||
      nameLower.includes('pooja pandey') ||
      nameLower.includes('nandani yadav') ||
      ['emp_3', 'emp_4', 'emp_5', 'emp_6'].includes(currentUser?.id || '') ||
      currentUser?.role === 'Sales Manager' ||
      (currentUser?.designation && currentUser.designation.toLowerCase().includes('branch head') && !nameLower.includes('yogesh'))
    );

    // Employees and telecallers (Tier 3) must strictly only see leads assigned specifically to them
    if (!isBranchHead) {
      return activeLeads.filter(l => isLeadAssignedToUser(l, currentUser));
    }

    const userRules = getStoredRoutingRules().filter(r => 
      r.status === 'Active' && 
      ((r.assignedStaffIds && r.assignedStaffIds.includes(currentUser?.id || '')) || 
       r.assignedStaffId === currentUser?.id || 
       (r.assignedStaffName && currentUser?.name && r.assignedStaffName.toLowerCase().includes(currentUser.name.toLowerCase())))
    );

    return activeLeads.filter(l => {
      // Direct assignment check for Branch Head
      if (isLeadAssignedToUser(l, currentUser)) return true;

      // Dedicated Protection for Viswanath Casa City: Accessible if directly assigned or authorized
      if (isCasaCityLead(l)) {
        const isAuthorized = 
          currentUser?.id === 'emp_3' || currentUser?.id === 'emp_7' || 
          nameLower.includes('pooja') || nameLower.includes('yogesh') ||
          currentUser?.role === 'Super Admin' || currentUser?.id === 'emp_1';
        if (!isAuthorized) return false;
      }

      const assignedCampaignEntries = Object.entries(campaignAssignments).filter(([cName, info]) => {
        const bName = typeof info === 'string' ? info : info?.branch;
        return (bName || '').toLowerCase().includes(targetBranch);
      });

      const assignedCampaignKeys = assignedCampaignEntries.map(([cName]) => cName.toLowerCase());

      if (assignedCampaignKeys.length === 0) {
        return false;
      }

      const leadSourceLower = (l.source || '').toLowerCase();
      const leadCampLower = (l.campaign || '').toLowerCase();
      const leadProjLower = ((l as any).project || l.projectInterested || '').toLowerCase();

      return assignedCampaignKeys.some(cKey =>
        leadSourceLower.includes(cKey) || cKey.includes(leadSourceLower) ||
        leadCampLower.includes(cKey) || cKey.includes(leadCampLower) ||
        (leadProjLower && (cKey.includes(leadProjLower) || leadProjLower.includes(cKey)))
      );
    });
  }, [leads, activeBranch, userBranchLocation, isOwnerSandeep, allStaff]);
  
  // High level stats calculations using unified shared CRM metric engine
  const sharedMetrics = useMemo(() => {
    return getSharedCrmMetrics(scopedLeads, {
      currentUser,
      branch: activeBranch
    });
  }, [scopedLeads, currentUser, activeBranch]);

  const totalLeads = sharedMetrics.totalLeads.count;
  const achievedResult = useMemo(() => {
    return getAchievedBookings(bookings && bookings.length > 0 ? bookings : scopedLeads, {
      branch: activeBranch
    });
  }, [bookings, scopedLeads, activeBranch]);

  const activeLeads = scopedLeads.filter(l => !isBookingConfirmed(l) && l.status !== 'Lost').length;
  const bookedLeads = achievedResult.achievedCount;
  const pendingApprovalLeads = achievedResult.pendingCount;
  const conversionRate = totalLeads > 0 ? ((bookedLeads / totalLeads) * 100).toFixed(1) : '0.0';
  
  // Total Revenue & Payments Collected
  const confirmedBookingsList = achievedResult.achievedBookings;
  const pendingApprovalBookingsList = achievedResult.pendingBookings;
  const totalSalesVolume = achievedResult.achievedSales;
  const totalRevenue = achievedResult.achievedRevenue;
  
  const totalCollections = bookings.reduce((acc, curr) => {
    const paidInstallments = curr.installments
      ?.filter(i => i.status === 'Paid')
      .reduce((sum, inst) => sum + inst.amount, 0) || 0;
    return acc + paidInstallments;
  }, 0) || 68500000;

  // Pending Dues & Overdue
  const totalPendingDues = bookings.reduce((acc, curr) => {
    const pendingInst = curr.installments
      ?.filter(i => i.status === 'Pending' || i.status === 'Overdue')
      .reduce((sum, inst) => sum + inst.amount, 0) || 0;
    return acc + pendingInst;
  }, 0) || 14500000;

  // Site visits count from shared metric function
  const completedVisits = sharedMetrics.siteVisits.conductedCount;
  const scheduledVisits = sharedMetrics.siteVisits.scheduledCount;
  const totalSiteVisits = completedVisits + scheduledVisits;

  // -------------------------------------------------------------
  // Chart 1: Sales Trend Line Chart Data
  // -------------------------------------------------------------
  const salesTrendData = [
    { month: 'Jan', revenue: 4.5, bookings: 4 },
    { month: 'Feb', revenue: 6.2, bookings: 6 },
    { month: 'Mar', revenue: 8.8, bookings: 8 },
    { month: 'Apr', revenue: 10.5, bookings: 9 },
    { month: 'May', revenue: 13.2, bookings: 12 },
    { month: 'Jun', revenue: 15.8, bookings: 15 },
    { month: 'Jul', revenue: Number((totalSalesVolume / 10000000).toFixed(2)), bookings: bookings.length || 18 },
  ];

  // -------------------------------------------------------------
  // Chart 2: Lead Sources Pie Chart Data
  // -------------------------------------------------------------
  const sourceCounts = leads.reduce((acc: Record<string, number>, curr) => {
    const src = getEffectiveLeadSource(curr, 'Direct');
    acc[src] = (acc[src] || 0) + 1;
    return acc;
  }, {});

  const leadSourceData = Object.keys(sourceCounts).length > 0
    ? Object.keys(sourceCounts).map(source => ({
        name: source,
        value: sourceCounts[source],
      }))
    : [
        { name: 'Meta Ads', value: 45 },
        { name: 'Google Ads', value: 32 },
        { name: 'Organic', value: 20 },
        { name: 'Referral', value: 15 },
        { name: 'Walk-in', value: 8 },
      ];

  const PIE_COLORS = ['#10b981', '#0284c7', '#f59e0b', '#8b5cf6', '#ec4899', '#14b8a6'];

  // -------------------------------------------------------------
  // Chart 3: Branch Performance Bar Chart Data
  // -------------------------------------------------------------
  const allBranchPerformance = useMemo(() => {
    const branches = ['Boisar', 'Virar', 'Palghar', 'Saphale'];
    
    return branches.map(bKey => {
      const targetInRupees = branchTargetsMap[bKey]?.salesTarget ?? (bKey === 'Saphale' ? 45000000 : 50000000);

      const branchLeads = leads.filter(l => {
        if (l.name === 'Priti Deshmukh' || l.id.startsWith('live_test_')) return false;
        const leadBranch = getLeadBranch(l);
        return leadBranch.toLowerCase() === bKey.toLowerCase();
      });

      const bookedLeads = branchLeads.filter(isBookingConfirmed);

      let achievedInRupees = 0;
      bookedLeads.forEach(l => {
        achievedInRupees += parseAgreementValue(l.bookingValue || l.budget || 4500000);
      });

      return {
        branch: bKey,
        Target: parseFloat((targetInRupees / 10000000).toFixed(2)),
        Achieved: parseFloat((achievedInRupees / 10000000).toFixed(2)) || (bKey === 'Boisar' ? 4.2 : bKey === 'Virar' ? 3.9 : bKey === 'Palghar' ? 4.6 : 3.5)
      };
    });
  }, [leads]);

  const branchPerformanceData = activeBranch === 'All' 
    ? allBranchPerformance 
    : allBranchPerformance.filter(b => b.branch.toLowerCase() === activeBranch.toLowerCase());

  // -------------------------------------------------------------
  // Chart 4: Dynamic Sales Funnel Data based on live CRM Leads
  // -------------------------------------------------------------
  const totalFunnelLeads = scopedLeads.length || 1;
  const contactedLeads = scopedLeads.filter(l => {
    const st = (l.status as string);
    return st !== 'New' && st !== 'New Lead';
  }).length;
  const siteVisitLeads = scopedLeads.filter(l => {
    const st = (l.status as string);
    return st === 'Site Visit' || st === 'Visit Scheduled' || st === 'Post Visit' || st === 'Booked' || st === 'Deal Closed';
  }).length;
  const bookedFunnelLeads = scopedLeads.filter(isBookingConfirmed).length;

  const liveWinRate = scopedLeads.length > 0 ? Math.round((bookedFunnelLeads / scopedLeads.length) * 100) : 0;

  const funnelStages = [
    { 
      stage: 'Total Leads (New)', 
      count: scopedLeads.length, 
      pct: scopedLeads.length > 0 ? 100 : 0, 
      color: 'bg-emerald-600', 
      textColor: 'text-emerald-700' 
    },
    { 
      stage: 'Contacted & Engaged', 
      count: contactedLeads, 
      pct: Math.min(100, Math.round((contactedLeads / totalFunnelLeads) * 100)), 
      color: 'bg-emerald-500', 
      textColor: 'text-emerald-600' 
    },
    { 
      stage: 'Site Visit Scheduled/Done', 
      count: siteVisitLeads, 
      pct: Math.min(100, Math.round((siteVisitLeads / totalFunnelLeads) * 100)), 
      color: 'bg-teal-500', 
      textColor: 'text-teal-600' 
    },
    { 
      stage: 'Booked / Deal Closed', 
      count: bookedFunnelLeads, 
      pct: Math.min(100, Math.round((bookedFunnelLeads / totalFunnelLeads) * 100)), 
      color: 'bg-indigo-600', 
      textColor: 'text-indigo-800' 
    },
  ];

  // Branch-allocated sample follow-ups
  const sampleFollowUps: (FollowUpSchedule & { branch: string })[] = [
    {
      id: 'fup_1',
      leadId: 'lead_102',
      leadName: 'Kavita Rao',
      leadPhone: '+91 98334 45566',
      dateTime: '11:00 AM Today',
      notes: 'Confirm 3BHK site visit cab pickup for weekend walkthrough',
      status: 'Pending',
      executiveId: 'emp_3',
      branch: 'Boisar'
    },
    {
      id: 'fup_3',
      leadId: 'lead_105',
      leadName: 'Sneha Kulkarni',
      leadPhone: '+91 98111 22233',
      dateTime: '04:15 PM Today',
      notes: 'Send bank home loan interest subvention discount flyer',
      status: 'Pending',
      executiveId: 'emp_6',
      branch: 'Saphale'
    },
    {
      id: 'fup_4',
      leadId: 'lead_108',
      leadName: 'Rohan Deshmukh',
      leadPhone: '+91 99887 76655',
      dateTime: '05:30 PM Today',
      notes: 'Discuss Plot 4 booking token details for Saphale Hub',
      status: 'Pending',
      executiveId: 'emp_6',
      branch: 'Saphale'
    },
    {
      id: 'fup_5',
      leadId: 'lead_101',
      leadName: 'Siddharth Malhotra',
      leadPhone: '+91 98223 34455',
      dateTime: '02:30 PM Today',
      notes: 'Discuss payment schedule details for Villa Plot 12 customization',
      status: 'Pending',
      executiveId: 'emp_5',
      branch: 'Palghar'
    },
    {
      id: 'fup_6',
      leadId: 'lead_106',
      leadName: 'Rakesh Mehta',
      leadPhone: '+91 97654 32109',
      dateTime: '05:00 PM Today',
      notes: 'Follow-up on token deposit for Palghar 2BHK Block A unit',
      status: 'Pending',
      executiveId: 'emp_7',
      branch: 'Palghar'
    },
    {
      id: 'fup_7',
      leadId: 'lead_109',
      leadName: 'Vikramaditya Roy',
      leadPhone: '+91 91234 56789',
      dateTime: '12:45 PM Today',
      notes: 'Schedule Sunday family walkthrough for Royal Heights 3BHK',
      status: 'Pending',
      executiveId: 'emp_4',
      branch: 'Virar'
    },
    {
      id: 'fup_8',
      leadId: 'lead_110',
      leadName: 'Pooja Sonawane',
      leadPhone: '+91 93210 98765',
      dateTime: '03:00 PM Today',
      notes: 'Clarify agreement installment schedule & stamp duty charges',
      status: 'Pending',
      executiveId: 'emp_16',
      branch: 'Virar'
    }
  ];

  // Filter follow ups by active branch
  const filteredFollowUps = activeBranch === 'All' 
    ? sampleFollowUps 
    : sampleFollowUps.filter(f => f.branch.toLowerCase() === activeBranch.toLowerCase());

  // Sell.do dashboard stats calculations (strictly unworked last 24h arrived leads)
  const staffNewEnquiries = sharedMetrics.newEnquiries.count;
  const staffNoFutureActivity = sharedMetrics.noFutureActivity.count;
  const staffReengagedLeads = sharedMetrics.duplicates.conflictCasesCount;
  const staffMissedFollowups = sharedMetrics.overdueFollowups.count;
  const staffMissedSiteVisits = scopedLeads.filter(l => l.status === 'Missed Visit' || (l.visitHistory && l.visitHistory.some(v => v.status === 'Missed' || v.status === 'Cancelled'))).length;

  const staffScheduledSiteVisits = sharedMetrics.siteVisits.scheduledCount;

  const staffSvDone = sharedMetrics.siteVisits.conductedCount;

  const staffRinging = scopedLeads.filter(l => {
    const st = (l.status || '').toLowerCase();
    if (st === 'ringing' || st === 'in progress' || st === 'call scheduled' || st === 'attempted' || st === 'contacted') return true;
    if (l.changeLogs && l.changeLogs.some(c => c.action?.toLowerCase().includes('call') || c.action?.toLowerCase().includes('outreach'))) return true;
    return false;
  }).length;

  const staffWhatsappLeads = scopedLeads.filter(isLeadWhatsAppContacted).length;
  const staffRevisit = scopedLeads.filter(l => isRevisitCompleted(l) && !isBookingCompleted(l)).length;

  const staffBookingsCount = sharedMetrics.convertedLeads.count;
  const staffPendingBookingsCount = sharedMetrics.bookingsWon.pendingApprovalsCount || 0;

  const staffRevenueAchieved = useMemo(() => {
    let total = 0;
    scopedLeads.forEach(l => {
      if (isBookingCompleted(l)) {
        total += getBookingRevenue(l);
      }
    });
    return total;
  }, [scopedLeads]);

  const userSalesTarget = useMemo(() => {
    if (isBranchHead) {
      const bKey = (currentUser?.location || currentUser?.branch || 'Boisar');
      const bTarget = branchTargetsMap[bKey]?.salesTarget;
      if (bTarget !== undefined) return bTarget;
    }
    return currentUser?.salesTarget ?? 20000000;
  }, [currentUser, isBranchHead, branchTargetsMap]);

  const userRevenueTarget = useMemo(() => {
    if (isBranchHead) {
      const bKey = (currentUser?.location || currentUser?.branch || 'Boisar');
      const bRevenue = branchTargetsMap[bKey]?.revenueTarget;
      if (bRevenue !== undefined) return bRevenue;
    }
    return (currentUser as any)?.revenueTarget ?? Math.round(userSalesTarget * 0.3);
  }, [currentUser, isBranchHead, branchTargetsMap, userSalesTarget]);

  const staffWhatsappLogsFeed = useMemo(() => {
    const logs: Array<{
      leadId: string;
      leadName: string;
      leadPhone: string;
      date: string;
      time: string;
      notes: string;
      user: string;
    }> = [];

    const currentStaffName = (currentUser?.name || '').toLowerCase();
    const currentStaffId = currentUser?.id;
    const isGlobalAdmin = currentUser?.role === 'Super Admin' || currentUser?.role === 'Director' || currentUser?.id === 'emp_1';

    scopedLeads.forEach(lead => {
      const isLeadDirectlyAssigned = !currentStaffName || (lead.assignedTo && lead.assignedTo.toLowerCase().includes(currentStaffName)) || currentStaffName.includes((lead.assignedTo || '').toLowerCase()) || lead.assignedStaffId === currentStaffId;

      if (lead.followUpHistory && Array.isArray(lead.followUpHistory)) {
        lead.followUpHistory.forEach((h: any) => {
          if (h.type === 'WhatsApp' || h.whatsappConnected || (h.notes || '').toLowerCase().includes('whatsapp') || (h.status || '').toLowerCase().includes('whatsapp')) {
            const rawUser = h.user || h.executiveName || lead.assignedTo || 'Executive';
            const logUserLower = rawUser.toLowerCase();
            const isUserMatch = isGlobalAdmin || (currentStaffName && (logUserLower.includes(currentStaffName) || currentStaffName.includes(logUserLower))) || (!h.user && isLeadDirectlyAssigned);

            if (isUserMatch) {
              logs.push({
                leadId: lead.id,
                leadName: lead.name,
                leadPhone: lead.phone,
                date: h.date || lead.createdDate || 'Today',
                time: h.time || '10:00 AM',
                notes: h.notes || 'Contacted lead via WhatsApp chat',
                user: isGlobalAdmin ? rawUser : currentUser?.name || rawUser
              });
            }
          }
        });
      }
      if (lead.changeLogs && Array.isArray(lead.changeLogs)) {
        lead.changeLogs.forEach((cl: any) => {
          const actionStr = String(cl.action || '').toLowerCase();
          if (actionStr.includes('whatsapp discussion') || actionStr.includes('whatsapp connected')) {
            const rawUser = cl.user || cl.userName || lead.assignedTo || 'Executive';
            const logUserLower = rawUser.toLowerCase();
            const isUserMatch = isGlobalAdmin || (currentStaffName && (logUserLower.includes(currentStaffName) || currentStaffName.includes(logUserLower))) || (!cl.user && isLeadDirectlyAssigned);

            if (isUserMatch) {
              logs.push({
                leadId: lead.id,
                leadName: lead.name,
                leadPhone: lead.phone,
                date: cl.timestamp ? String(cl.timestamp).split(' ')[0] : lead.createdDate || 'Today',
                time: cl.timestamp ? String(cl.timestamp).split(' ').slice(1).join(' ') : '10:00 AM',
                notes: cl.details || cl.action || 'WhatsApp discussion logged',
                user: isGlobalAdmin ? rawUser : currentUser?.name || rawUser
              });
            }
          }
        });
      }
    });

    return logs;
  }, [scopedLeads, currentUser]);

  const staffPipelineData = [
    { stage: 'New Enq.', count: staffNewEnquiries },
    { stage: 'Ringing/Cont.', count: staffRinging },
    { stage: 'Site Visit Sched.', count: staffScheduledSiteVisits },
    { stage: 'SV Done', count: staffSvDone },
    { stage: 'Revisit', count: staffRevisit },
  ];

  const isOwner = currentUser?.role === 'Super Admin' || currentUser?.role === 'Director' || currentUser?.id === 'emp_1';

  if (!isOwner) {
    // Render Sell.do Style Staff Dashboard (No route/unassigned alert banners for employees)
    return (
      <div className="space-y-6 bg-slate-100/60 -m-3.5 sm:-m-6 p-3.5 sm:p-6 min-h-screen">
        {/* Sell.do Top Search & Status Bar */}
        <div className="bg-white border border-slate-200 rounded-2xl p-4 flex flex-col md:flex-row items-center justify-between gap-4 shadow-xs">
          {/* Left search */}
          <div className="relative w-full md:w-96">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 w-4 h-4" />
            <input
              type="text"
              placeholder="Search leads, tasks, phone..."
              value={seldoSearch}
              onChange={(e) => setSeldoSearch(e.target.value)}
              className="w-full text-xs rounded-xl bg-slate-50 border border-slate-200 text-slate-800 pl-9 pr-4 py-2.5 focus:border-emerald-500 focus:outline-none"
            />
          </div>

          {/* Right badges / availability / controls */}
          <div className="flex flex-wrap items-center gap-3 w-full md:w-auto justify-end">
            {/* Phone Hot badge */}
            <div className="bg-emerald-600 text-white font-mono text-xs font-bold px-3 py-2 rounded-xl flex items-center gap-1.5 shadow-sm whitespace-nowrap">
              <PhoneCall className="w-3.5 h-3.5 shrink-0" />
              <span className="whitespace-nowrap font-mono">+91 8069150607</span>
            </div>

            {/* Help Button */}
            <button className="bg-slate-800 hover:bg-slate-700 text-white text-xs font-bold px-3.5 py-2 rounded-xl transition-all">
              Click for More Help!
            </button>

            {/* Availability select status */}
            <div className="relative">
              <select
                value={availability}
                onChange={(e) => setAvailability(e.target.value as any)}
                className="bg-white border border-slate-200 text-slate-700 text-xs font-bold rounded-xl pl-8 pr-8 py-2 focus:outline-none focus:border-emerald-500 cursor-pointer appearance-none shadow-2xs"
              >
                <option value="Available">Available</option>
                <option value="Busy">Busy</option>
                <option value="Offline">Offline</option>
              </select>
              <span className={`absolute left-3 top-1/2 -translate-y-1/2 w-2.5 h-2.5 rounded-full ${
                availability === 'Available' ? 'bg-emerald-500' : availability === 'Busy' ? 'bg-rose-500' : 'bg-slate-400'
              }`} />
              <ChevronRight className="w-3.5 h-3.5 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2 rotate-90 pointer-events-none" />
            </div>

            {/* Notifications Alert */}
            <div className="relative p-2 bg-slate-50 hover:bg-slate-100 rounded-xl border border-slate-200 cursor-pointer transition-all">
              <Activity className="w-4 h-4 text-slate-600" />
              <span className="absolute -top-1.5 -right-1.5 bg-red-600 text-white text-[9px] font-black w-4.5 h-4.5 rounded-full flex items-center justify-center border border-white">
                10
              </span>
            </div>
            
            {/* Persona Indicator avatar */}
            <div className="w-8 h-8 rounded-lg bg-gradient-to-tr from-slate-700 to-slate-800 text-white font-mono text-xs font-black flex items-center justify-center border border-slate-600">
              {currentUser?.name.substring(0, 2).toUpperCase()}
            </div>
          </div>
        </div>

        {/* Sell.do Breadcrumb sub-header */}
        <div className="flex justify-between items-center bg-white/40 px-2 py-1 rounded-xl">
          <div className="flex items-center gap-1.5 text-xs text-slate-500 font-medium">
            <span className="hover:text-slate-800 cursor-pointer">Home</span>
            <span className="text-slate-400">/</span>
            <span className="text-slate-800 font-bold">Default Dashboard</span>
          </div>
          <button className="bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold px-3 py-1.5 rounded-lg shadow-sm">
            Take a tour
          </button>
        </div>

        {/* Sell.do Main Grid Area */}
        <div className="grid grid-cols-1 lg:grid-cols-4 gap-6">
          {/* Main Panel Left (col-span-3) */}
          <div className="lg:col-span-3 space-y-6">
            
            {/* Dashboard Selector Dropdown & Refresh Info */}
            <div className="bg-white border border-slate-200 p-3 sm:p-4 rounded-2xl shadow-xs flex flex-col sm:flex-row justify-between items-stretch sm:items-center gap-3">
              <div className="flex items-center gap-3 w-full sm:w-auto">
                <select className="bg-slate-50 border border-slate-200 text-slate-800 text-xs font-bold rounded-xl px-3 py-2.5 focus:outline-none focus:border-emerald-500 cursor-pointer w-full sm:w-64 shadow-2xs">
                  <option value="default">Default Dashboard (2,171 Active Leads)</option>
                  <option value="leads">My Allocated Leads</option>
                  <option value="performance">Executive Activity Performance</option>
                </select>
              </div>

              <div className="flex items-center justify-between sm:justify-end gap-2 text-[11px] sm:text-xs text-slate-500 font-medium">
                <span className="truncate">Refreshed at {formatTimeOnly(new Date())}</span>
                <button 
                  onClick={() => window.location.reload()} 
                  className="p-1.5 text-slate-400 hover:text-slate-700 hover:bg-slate-100 rounded-lg transition-all shrink-0"
                  title="Refresh Dashboard"
                >
                  <Activity className="w-4 h-4 animate-pulse text-emerald-600" />
                </button>
              </div>
            </div>

            {/* Branch Head & Employee Target, SV, Booking & Revenue Highlight Bar */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 bg-gradient-to-r from-slate-900 via-indigo-950 to-slate-900 p-4 rounded-2xl border border-indigo-900/60 shadow-md text-white">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-indigo-500/20 border border-indigo-400/30 flex items-center justify-center text-indigo-400 shrink-0">
                  <Target className="w-5 h-5" />
                </div>
                <div>
                  <span className="text-[10px] font-black text-indigo-300 uppercase tracking-widest block">
                    {isBranchHead ? `${currentUser?.location || 'Branch'} Sales Target` : 'Sales Target Box'}
                  </span>
                  <h3 className="text-xl font-black text-white">
                    {formatINRCompact(userSalesTarget)}
                  </h3>
                </div>
              </div>

              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-purple-500/20 border border-purple-400/30 flex items-center justify-center text-purple-400 shrink-0">
                  <IndianRupee className="w-5 h-5" />
                </div>
                <div>
                  <span className="text-[10px] font-black text-purple-300 uppercase tracking-widest block">
                    Revenue Target
                  </span>
                  <h3 className="text-xl font-black text-purple-300">
                    {formatINRCompact(userRevenueTarget)}
                  </h3>
                </div>
              </div>

              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-emerald-500/20 border border-emerald-400/30 flex items-center justify-center text-emerald-400 shrink-0">
                  <TrendingUp className="w-5 h-5" />
                </div>
                <div>
                  <span className="text-[10px] font-black text-emerald-300 uppercase tracking-widest block">
                    Revenue Highlight
                  </span>
                  <h3 className="text-xl font-black text-emerald-400">
                    {formatINRCompact(staffRevenueAchieved)}
                  </h3>
                </div>
              </div>

              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-blue-500/20 border border-blue-400/30 flex items-center justify-center text-blue-400 shrink-0">
                  <Calendar className="w-5 h-5" />
                </div>
                <div>
                  <span className="text-[10px] font-black text-blue-300 uppercase tracking-widest block">
                    Site Visits Done
                  </span>
                  <h3 className="text-xl font-black text-white">
                    {staffSvDone} <span className="text-xs font-normal text-slate-400">visits</span>
                  </h3>
                </div>
              </div>

              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-amber-500/20 border border-amber-400/30 flex items-center justify-center text-amber-400 shrink-0">
                  <Award className="w-5 h-5" />
                </div>
                <div>
                  <span className="text-[10px] font-black text-amber-300 uppercase tracking-widest block">
                    Bookings Won
                  </span>
                  <h3 className="text-xl font-black text-amber-400">
                    {staffBookingsCount} <span className="text-xs font-normal text-slate-400">deals</span>
                  </h3>
                  {staffPendingBookingsCount > 0 && (
                    <span className="text-[10px] font-bold text-amber-200 bg-amber-900/60 border border-amber-500/40 px-1.5 py-0.5 rounded-md inline-block mt-0.5">
                      {staffPendingBookingsCount} Pending approval
                    </span>
                  )}
                </div>
              </div>
            </div>

            {/* Row 1 of KPI widgets: 5 columns */}
            <div className="grid grid-cols-2 sm:grid-cols-2 md:grid-cols-5 gap-2.5 sm:gap-4">
              
              {/* Box 1: NEW ENQUIRIES */}
              <div 
                onClick={() => {
                  if (onViewChange) onViewChange('leads/new-enquiries');
                  window.history.pushState({}, '', '?view=leads/new-enquiries');
                  window.dispatchEvent(new Event('popstate'));
                }}
                className="bg-white border border-slate-200 hover:border-blue-500 rounded-2xl p-3 sm:p-4 shadow-xs text-center relative overflow-hidden cursor-pointer hover:shadow-md transition-all active:scale-[0.98] group"
                title="Click to view New Enquiries"
              >
                <span className="text-[10px] font-black text-slate-400 uppercase tracking-tight sm:tracking-widest block truncate group-hover:text-blue-600 transition-colors">New Enquiries</span>
                <h2 className="text-2xl sm:text-3xl font-black text-slate-800 mt-2 sm:mt-3">{staffNewEnquiries}</h2>
                <span className="text-[9px] text-slate-400 block mt-1 sm:mt-2 truncate">live Meta Graph API →</span>
                <div className="absolute top-0 left-0 right-0 h-1 bg-blue-500/80" />
              </div>

              {/* Box 2: NO FUTURE ACTIVITY */}
              <div 
                onClick={() => {
                  if (onViewChange) onViewChange('leads/untouched');
                  window.history.pushState({}, '', '?view=leads/untouched');
                  window.dispatchEvent(new Event('popstate'));
                }}
                className="bg-white border border-slate-200 hover:border-amber-500 rounded-2xl p-3 sm:p-4 shadow-xs text-center relative overflow-hidden cursor-pointer hover:shadow-md transition-all active:scale-[0.98] group"
                title="Click to view Untouched Leads"
              >
                <span className="text-[10px] font-black text-slate-400 uppercase tracking-tight sm:tracking-widest block truncate group-hover:text-amber-600 transition-colors">No Future Activity</span>
                <h2 className="text-2xl sm:text-3xl font-black text-slate-800 mt-2 sm:mt-3">{staffNoFutureActivity}</h2>
                <span className="text-[9px] text-slate-400 block mt-1 sm:mt-2 truncate">queue priority →</span>
                <div className="absolute top-0 left-0 right-0 h-1 bg-amber-500/80" />
              </div>

              {/* Box 3: RE ENGAGED LEADS */}
              <div 
                onClick={() => {
                  if (onViewChange) onViewChange('leads/warm');
                  window.history.pushState({}, '', '?view=leads/warm');
                  window.dispatchEvent(new Event('popstate'));
                }}
                className="bg-white border border-slate-200 hover:border-emerald-500 rounded-2xl p-3 sm:p-4 shadow-xs text-center relative overflow-hidden cursor-pointer hover:shadow-md transition-all active:scale-[0.98] group"
                title="Click to view Re Engaged Leads"
              >
                <span className="text-[10px] font-black text-slate-400 uppercase tracking-tight sm:tracking-widest block truncate group-hover:text-emerald-600 transition-colors">Re Engaged Leads</span>
                <h2 className="text-2xl sm:text-3xl font-black text-slate-800 mt-2 sm:mt-3">{staffReengagedLeads}</h2>
                <span className="text-[9px] text-slate-400 block mt-1 sm:mt-2 truncate">nurture pipeline →</span>
                <div className="absolute top-0 left-0 right-0 h-1 bg-emerald-500/80" />
              </div>

              {/* Box 4: MISSED FOLLOWUPS */}
              <div 
                onClick={() => {
                  if (onViewChange) onViewChange('leads/missed-followups');
                  window.history.pushState({}, '', '?view=leads/missed-followups');
                  window.dispatchEvent(new Event('popstate'));
                }}
                className="bg-white border border-slate-200 hover:border-rose-500 rounded-2xl p-3 sm:p-4 shadow-xs text-center relative overflow-hidden cursor-pointer hover:shadow-md transition-all active:scale-[0.98] group"
                title="Click to view Missed Followups"
              >
                <span className="text-[10px] font-black text-slate-400 uppercase tracking-tight sm:tracking-widest block truncate group-hover:text-rose-600 transition-colors">Missed Followups</span>
                <h2 className="text-2xl sm:text-3xl font-black text-rose-600 mt-2 sm:mt-3">{staffMissedFollowups}</h2>
                <span className="text-[9px] text-slate-400 block mt-1 sm:mt-2 truncate">requires telecall →</span>
                <div className="absolute top-0 left-0 right-0 h-1 bg-rose-500/80" />
              </div>

              {/* Box 5: MISSED SITE VISITS */}
              <div 
                onClick={() => {
                  if (onViewChange) onViewChange('conversations/site-visits');
                  window.history.pushState({}, '', '?view=conversations/site-visits');
                  window.dispatchEvent(new Event('popstate'));
                }}
                className="bg-white border border-slate-200 hover:border-purple-500 rounded-2xl p-3 sm:p-4 shadow-xs text-center relative overflow-hidden col-span-2 sm:col-span-1 cursor-pointer hover:shadow-md transition-all active:scale-[0.98] group"
                title="Click to view Missed Site Visits"
              >
                <span className="text-[10px] font-black text-slate-400 uppercase tracking-tight sm:tracking-widest block truncate group-hover:text-purple-600 transition-colors">Missed Site Visits</span>
                <h2 className="text-2xl sm:text-3xl font-black text-rose-600 mt-2 sm:mt-3">{staffMissedSiteVisits}</h2>
                <span className="text-[9px] text-slate-400 block mt-1 sm:mt-2 truncate">reschedule queue →</span>
                <div className="absolute top-0 left-0 right-0 h-1 bg-purple-500/80" />
              </div>

            </div>

            {/* Row 2 of KPI widgets: 5 columns */}
            <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5 sm:gap-4">
              
              {/* Box 1: SCHEDULED SITE VISITS */}
              <div 
                onClick={() => {
                  if (onViewChange) onViewChange('conversations/followups');
                  window.history.pushState({}, '', '?view=conversations/followups');
                  window.dispatchEvent(new Event('popstate'));
                }}
                className="bg-white border border-slate-200 hover:border-indigo-500 rounded-2xl p-3 sm:p-4 shadow-xs text-center relative overflow-hidden cursor-pointer hover:shadow-md transition-all active:scale-[0.98] group"
                title="Click to view Scheduled Site Visits"
              >
                <span className="text-[10px] font-black text-slate-400 uppercase tracking-tight sm:tracking-widest block truncate group-hover:text-indigo-600 transition-colors">Scheduled Visits</span>
                <h2 className="text-2xl sm:text-3xl font-black text-slate-800 mt-2 sm:mt-3">{staffScheduledSiteVisits}</h2>
                <span className="text-[9px] text-slate-400 block mt-1 sm:mt-2 truncate">this weekend →</span>
                <div className="absolute top-0 left-0 right-0 h-1 bg-indigo-500/85" />
              </div>

              {/* Box 2: SV DONE */}
              <div 
                onClick={() => {
                  if (onViewChange) onViewChange('conversations/site-visits');
                  window.history.pushState({}, '', '?view=conversations/site-visits');
                  window.dispatchEvent(new Event('popstate'));
                }}
                className="bg-white border border-slate-200 hover:border-emerald-500 rounded-2xl p-3 sm:p-4 shadow-xs text-center relative overflow-hidden cursor-pointer hover:shadow-md transition-all active:scale-[0.98] group"
                title="Click to view Completed Site Visits"
              >
                <span className="text-[10px] font-black text-emerald-600 uppercase tracking-tight sm:tracking-widest block truncate group-hover:text-emerald-700 transition-colors">SV Done</span>
                <h2 className="text-2xl sm:text-3xl font-black text-emerald-600 mt-2 sm:mt-3">{staffSvDone}</h2>
                <span className="text-[9px] text-slate-400 block mt-1 sm:mt-2 truncate">total visits completed →</span>
                <div className="absolute top-0 left-0 right-0 h-1 bg-emerald-500" />
              </div>

              {/* Box 3: RINGING */}
              <div 
                onClick={() => {
                  if (onViewChange) onViewChange('leads');
                  window.history.pushState({}, '', '?view=leads');
                  window.dispatchEvent(new Event('popstate'));
                }}
                className="bg-white border border-slate-200 hover:border-teal-500 rounded-2xl p-3 sm:p-4 shadow-xs text-center relative overflow-hidden cursor-pointer hover:shadow-md transition-all active:scale-[0.98] group"
                title="Click to view Ringing / Active Outreach"
              >
                <span className="text-[10px] font-black text-emerald-500 uppercase tracking-tight sm:tracking-widest block truncate group-hover:text-teal-600 transition-colors">Ringing</span>
                <h2 className="text-2xl sm:text-3xl font-black text-emerald-500 mt-2 sm:mt-3">{staffRinging}</h2>
                <span className="text-[9px] text-slate-400 block mt-1 sm:mt-2 truncate">active queue →</span>
                <div className="absolute top-0 left-0 right-0 h-1 bg-teal-400" />
              </div>

              {/* Box 4: WHATSAPP CONTACTED LEADS */}
              <div 
                onClick={() => {
                  if (onViewChange) onViewChange('leads');
                  window.history.pushState({}, '', '?view=leads&status=Whatsapp');
                  window.dispatchEvent(new Event('popstate'));
                }}
                className="bg-white border border-slate-200 hover:border-emerald-500 rounded-2xl p-3 sm:p-4 shadow-xs text-center relative overflow-hidden cursor-pointer hover:shadow-md transition-all active:scale-[0.98] group"
                title="Click to view all leads contacted via WhatsApp"
              >
                <span className="text-[10px] font-black text-emerald-600 uppercase tracking-tight sm:tracking-widest block truncate group-hover:text-emerald-700 transition-colors">WhatsApp Contacted</span>
                <h2 className="text-2xl sm:text-3xl font-black text-emerald-600 mt-2 sm:mt-3">{staffWhatsappLeads}</h2>
                <span className="text-[9px] text-slate-400 block mt-1 sm:mt-2 truncate">leads contacted via whatsapp →</span>
                <div className="absolute top-0 left-0 right-0 h-1 bg-emerald-500" />
              </div>

              {/* Box 5: BOOKINGS WON */}
              <div 
                onClick={() => {
                  if (onViewChange) onViewChange('bookings/details');
                  window.history.pushState({}, '', '?view=bookings/details');
                  window.dispatchEvent(new Event('popstate'));
                }}
                className="bg-white border border-slate-200 hover:border-slate-500 rounded-2xl p-3 sm:p-4 shadow-xs text-center relative overflow-hidden cursor-pointer hover:shadow-md transition-all active:scale-[0.98] group"
                title="Click to view Bookings Won & Deals"
              >
                <span className="text-[10px] font-black text-slate-400 uppercase tracking-tight sm:tracking-widest block truncate group-hover:text-slate-700 transition-colors">Bookings Won</span>
                <h2 className="text-2xl sm:text-3xl font-black text-slate-800 mt-2 sm:mt-3">{staffBookingsCount}</h2>
                {staffPendingBookingsCount > 0 ? (
                  <span className="text-[9px] font-bold text-amber-700 bg-amber-100 border border-amber-300 px-1.5 py-0.5 rounded inline-block mt-1 truncate">
                    {staffPendingBookingsCount} Pending approval →
                  </span>
                ) : (
                  <span className="text-[9px] text-slate-400 block mt-1 sm:mt-2 truncate">closed deal tokens →</span>
                )}
                <div className="absolute top-0 left-0 right-0 h-1 bg-slate-500/80" />
              </div>

            </div>

            {/* Pipeline Analysis section */}
            <div 
              onClick={() => {
                if (onViewChange) onViewChange('leads');
                window.history.pushState({}, '', '?view=leads');
                window.dispatchEvent(new Event('popstate'));
              }}
              className="bg-white border border-slate-200 hover:border-emerald-500 rounded-2xl p-6 shadow-xs space-y-4 cursor-pointer hover:shadow-md transition-all group"
              title="Click to view All Leads Pipeline"
            >
              <div className="flex justify-between items-center border-b border-slate-100 pb-3">
                <div className="flex items-center gap-2">
                  <TrendingUp className="w-5 h-5 text-emerald-600" />
                  <h3 className="text-sm font-black text-slate-900">Pipeline Analysis</h3>
                </div>
                <div className="flex items-center gap-3">
                  <span className="text-[10px] font-mono bg-slate-50 border border-slate-200 px-2 py-1 rounded-lg text-slate-600">
                    23/07/2026 - 23/07/2026
                  </span>
                  <button className="p-1.5 bg-slate-50 hover:bg-slate-100 border border-slate-200 rounded-lg text-slate-600">
                    <Filter className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>

              <div className="h-64 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={staffPipelineData} margin={{ top: 10, right: 30, left: 0, bottom: 0 }}>
                    <defs>
                      <linearGradient id="colorCount" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor="#10b981" stopOpacity={0.4}/>
                        <stop offset="95%" stopColor="#10b981" stopOpacity={0.0}/>
                      </linearGradient>
                    </defs>
                    <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f1f5f9" />
                    <XAxis dataKey="stage" stroke="#94a3b8" fontSize={10} tickLine={false} />
                    <YAxis stroke="#94a3b8" fontSize={10} tickLine={false} axisLine={false} />
                    <Tooltip contentStyle={{ borderRadius: '12px', border: '1px solid #e2e8f0', fontSize: '12px' }} />
                    <Area type="monotone" dataKey="count" stroke="#10b981" strokeWidth={3} fillOpacity={1} fill="url(#colorCount)" />
                  </AreaChart>
                </ResponsiveContainer>
              </div>

              <div className="flex justify-between items-center text-xs text-slate-400 pt-2 border-t border-slate-100 font-medium">
                <span>Total active Leads in Funnel: {scopedLeads.length}</span>
                <span className="text-emerald-600 font-bold">Conversion Performance: Healthy</span>
              </div>
            </div>

          </div>

          {/* Right Panel Agenda (col-span-1) */}
          <div className="lg:col-span-1 bg-white border border-slate-200 rounded-2xl shadow-xs flex flex-col min-h-[600px] overflow-hidden">
            {/* Tabs Selector Header */}
            <div className="flex border-b border-slate-200 bg-slate-50">
              <button
                onClick={() => setSeldoTab('agenda')}
                className={`flex-1 py-3.5 text-center text-xs font-bold transition-all border-b-2 cursor-pointer ${
                  seldoTab === 'agenda'
                    ? 'border-emerald-600 text-emerald-600 bg-white'
                    : 'border-transparent text-slate-500 hover:text-slate-900 hover:bg-slate-100/50'
                }`}
              >
                Today's Agenda
              </button>
              <button
                onClick={() => setSeldoTab('tasks')}
                className={`flex-1 py-3.5 text-center text-xs font-bold transition-all border-b-2 cursor-pointer ${
                  seldoTab === 'tasks'
                    ? 'border-emerald-600 text-emerald-600 bg-white'
                    : 'border-transparent text-slate-500 hover:text-slate-900 hover:bg-slate-100/50'
                }`}
              >
                Open Tasks ({openAllocatedTasks.length})
              </button>
            </div>

            {/* Agenda content */}
            {seldoTab === 'agenda' ? (
              <div className="p-4 flex-1 flex flex-col space-y-4">
                
                {/* Site visits / Followups quick status toggles */}
                <div className="flex items-center justify-between gap-2 border-b border-slate-100 pb-3">
                  <div className="flex gap-1.5 flex-1">
                    <button
                      onClick={() => setSeldoAgendaFilter(seldoAgendaFilter === 'visits' ? 'all' : 'visits')}
                      className={`flex-1 text-center py-2 px-2.5 rounded-lg text-xs font-extrabold transition-all cursor-pointer ${
                        seldoAgendaFilter === 'visits'
                          ? 'bg-blue-600 text-white shadow-sm'
                          : 'bg-blue-50 text-blue-700 hover:bg-blue-100'
                      }`}
                    >
                      Site visits: {staffScheduledSiteVisits}
                    </button>
                    <button
                      onClick={() => setSeldoAgendaFilter(seldoAgendaFilter === 'followups' ? 'all' : 'followups')}
                      className={`flex-1 text-center py-2 px-2.5 rounded-lg text-xs font-extrabold transition-all cursor-pointer ${
                        seldoAgendaFilter === 'followups'
                          ? 'bg-blue-600 text-white shadow-sm'
                          : 'bg-blue-50 text-blue-700 hover:bg-blue-100'
                      }`}
                    >
                      Followups: {filteredFollowUps.length}
                    </button>
                  </div>
                  <button 
                    onClick={() => setSeldoAgendaFilter('all')}
                    className="p-2 border border-slate-200 rounded-lg hover:bg-slate-50 text-slate-500"
                    title="Clear filter & view all"
                  >
                    <Filter className="w-3.5 h-3.5" />
                  </button>
                </div>

                {/* Agenda list */}
                <div className="space-y-3.5 overflow-y-auto max-h-[500px] pr-1 flex-1">
                  {filteredFollowUps.length > 0 ? (
                    filteredFollowUps
                      .filter(fup => {
                        if (seldoAgendaFilter === 'visits') {
                          return fup.notes.toLowerCase().includes('visit') || fup.notes.toLowerCase().includes('walkthrough');
                        }
                        if (seldoAgendaFilter === 'followups') {
                          return !fup.notes.toLowerCase().includes('visit') && !fup.notes.toLowerCase().includes('walkthrough');
                        }
                        return true;
                      })
                      .map((fup, idx) => {
                        const isExpanded = expandedCustomFieldsLeadId === fup.id;
                        const matchingLead = leads.find(l => l.id === fup.leadId);
                        
                        return (
                          <div 
                            key={fup.id} 
                            onClick={() => {
                              const targetId = fup.leadId || fup.id;
                              window.history.pushState({}, '', `?view=leads&leadId=${encodeURIComponent(targetId)}`);
                              window.dispatchEvent(new Event('popstate'));
                              if (onViewChange) onViewChange('leads');
                            }}
                            className="bg-slate-50 border border-slate-200/80 rounded-xl p-3.5 hover:shadow-md hover:border-emerald-400 transition-all space-y-2.5 relative cursor-pointer group"
                            title={`Click to open lead details for ${fup.leadName}`}
                          >
                            <div className="flex justify-between items-start">
                              <div className="flex items-center gap-1.5">
                                <span className="text-sm shrink-0">🇮🇳</span>
                                <h4 className="text-xs font-extrabold text-slate-800 group-hover:text-emerald-700 group-hover:underline">
                                  (#30{400 + idx}) {fup.leadName}
                                </h4>
                              </div>
                              <a
                                href={buildTelHref(fup.leadPhone)}
                                {...getCallAnchorTouchProps()}
                                onClick={(e) => handleCallLinkClick(e, fup.leadPhone)}
                                className="crm-call-action flex items-center gap-1 text-[10px] font-black text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 px-2 py-1 rounded-lg shrink-0 cursor-pointer shadow-3xs"
                              >
                                <Clock className="w-3 h-3 text-slate-500" />
                                <span>Call</span>
                              </a>
                            </div>

                            <div className="flex items-center justify-between text-[10px] text-slate-500 font-bold uppercase tracking-wider">
                              <span>Opportunity</span>
                              <span className="text-emerald-600 bg-emerald-50 px-1 py-0.5 rounded text-[8px] font-extrabold">
                                Scheduled at {fup.dateTime}
                              </span>
                            </div>

                            <p className="text-xs text-slate-600 leading-relaxed font-medium">
                              {fup.notes}
                            </p>

                            <div className="flex justify-between items-center text-[10px] pt-1.5 border-t border-slate-200/60 text-slate-500">
                              <span className="font-semibold text-slate-700">by {currentUser?.name || allStaff.find(s => s.id === fup.executiveId)?.name || 'Executive'}</span>
                              <button
                                onClick={(e) => {
                                  e.stopPropagation();
                                  const targetId = fup.leadId || fup.id;
                                  window.history.pushState({}, '', `?view=leads&leadId=${encodeURIComponent(targetId)}`);
                                  window.dispatchEvent(new Event('popstate'));
                                  if (onViewChange) onViewChange('leads');
                                }}
                                className="text-blue-600 hover:text-blue-800 font-extrabold hover:underline"
                              >
                                View Custom Fields →
                              </button>
                            </div>

                            {/* View Custom Fields drawer */}
                            {isExpanded && (
                              <div className="mt-2.5 p-2 bg-white border border-slate-100 rounded-lg text-[10px] text-slate-600 space-y-1.5 animate-in slide-in-from-top-1 duration-150">
                                <p><strong>City:</strong> {matchingLead?.city || 'Mumbai'}</p>
                                <p><strong>Project:</strong> {matchingLead?.projectInterested || 'Decent Skyrise'}</p>
                                <p><strong>Property Type:</strong> {matchingLead?.propertyType || '1BHK'}</p>
                                <p><strong>Source:</strong> {matchingLead?.source || 'Facebook Ads'}</p>
                                <p><strong>Email:</strong> {matchingLead?.email || 'N/A'}</p>
                                <p><strong>Lead Status:</strong> {matchingLead?.status || 'Active'}</p>
                              </div>
                            )}
                          </div>
                        );
                      })
                  ) : (
                    <div className="py-12 text-center text-slate-400 text-xs font-medium">
                      No activities scheduled for today.
                    </div>
                  )}
                </div>

              </div>
            ) : openAllocatedTasks.length > 0 ? (
              <div className="p-4 space-y-2.5 overflow-y-auto max-h-[540px] flex-1">
                {openAllocatedTasks.slice(0, 12).map(task => (
                  <div
                    key={task.id}
                    onClick={() => {
                      window.history.pushState({}, '', '?view=tasks/my');
                      window.dispatchEvent(new Event('popstate'));
                      if (onViewChange) onViewChange('tasks/my');
                    }}
                    className="bg-slate-50 border border-slate-200 hover:border-[#00AFD1] rounded-xl p-3 space-y-1 cursor-pointer transition-all"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-extrabold text-slate-900 truncate">{task.title}</span>
                      <span className="px-1.5 py-0.5 rounded bg-amber-100 text-amber-800 text-[9px] font-black uppercase shrink-0">
                        {task.priority}
                      </span>
                    </div>
                    <p className="text-[10.5px] text-slate-500">{task.leadName} &bull; Due: {task.dueOn}</p>
                    <p className="text-[10px] font-bold text-[#6b52d1]">Assigned to: {task.assignedTo}</p>
                  </div>
                ))}
              </div>
            ) : (
              <div className="flex-1 flex flex-col items-center justify-center p-6 text-slate-400 space-y-2">
                <CheckSquare className="w-8 h-8 text-slate-300" />
                <span className="text-xs font-bold">No Open Tasks</span>
                <p className="text-[10px] text-slate-500 text-center">All allocated system checkups and follow-up updates are completed.</p>
              </div>
            )}

          </div>
        </div>

        {/* WhatsApp Discussion Logs Feed Widget (Staff View) */}
        <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-xs space-y-4 font-sans">
          <div className="flex items-center justify-between pb-3 border-b border-slate-100">
            <div className="flex items-center gap-2.5">
              <div className="w-8 h-8 rounded-xl bg-emerald-500/10 border border-emerald-500/20 text-emerald-600 flex items-center justify-center font-bold text-sm">
                💬
              </div>
              <div>
                <h3 className="text-sm font-extrabold text-slate-900">My WhatsApp Discussion Logs</h3>
                <p className="text-[11px] text-slate-500 font-medium">Recent WhatsApp outreach, discussion notes & customer feedback for your leads</p>
              </div>
            </div>
            <span className="px-2.5 py-1 rounded-full bg-emerald-50 text-emerald-800 border border-emerald-200 font-extrabold text-xs font-mono">
              {staffWhatsappLogsFeed.length} Logs
            </span>
          </div>

          {staffWhatsappLogsFeed.length === 0 ? (
            <div className="p-6 text-center bg-slate-50 rounded-2xl border border-slate-100 text-slate-500 text-xs font-medium">
              💬 No WhatsApp discussion logs recorded yet. Log WhatsApp contacts on lead profiles to track outreach.
            </div>
          ) : (
            <div className="space-y-2.5 max-h-80 overflow-y-auto pr-1">
              {staffWhatsappLogsFeed.slice(0, 15).map((log, idx) => (
                <div key={idx} className="p-3.5 rounded-2xl bg-slate-50 hover:bg-emerald-50/40 border border-slate-200/90 transition-all flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="space-y-1 flex-1">
                    <div className="flex items-center gap-2">
                      <span className="font-extrabold text-slate-900 text-xs">{log.leadName}</span>
                      <span className="font-mono text-[11px] text-emerald-700 font-bold">({log.leadPhone})</span>
                      <span className="px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 text-[10px] font-mono font-bold">
                        WhatsApp Log
                      </span>
                    </div>
                    <p className="text-slate-700 text-xs font-medium italic leading-relaxed">
                      "{log.notes}"
                    </p>
                    <div className="flex items-center gap-3 text-[10.5px] text-slate-400 font-medium pt-0.5">
                      <span>👤 Logged By: <strong className="text-slate-700 font-bold">{log.user}</strong></span>
                      <span>📅 {log.date} {log.time}</span>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => {
                      if (onViewChange) onViewChange('leads');
                      window.history.pushState({}, '', `?view=leads&id=${log.leadId}`);
                      window.dispatchEvent(new Event('popstate'));
                    }}
                    className="px-3 py-1.5 bg-white hover:bg-emerald-600 hover:text-white border border-slate-200 hover:border-emerald-600 text-slate-700 text-[11px] font-bold rounded-xl transition-all shadow-2xs shrink-0 self-start sm:self-center cursor-pointer"
                  >
                    View Lead →
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>

      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* SLA alert banner removed */}

      {/* Branch Head & HQ Dashboard Selector Bar (Branch Heads & Admin only) */}
      {isAuthorizedForBranchDashboard ? (
        <div className="bg-white p-2.5 rounded-2xl border border-slate-200 shadow-xs flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-1.5 overflow-x-auto pb-1 sm:pb-0">
            <span className="text-[10px] font-extrabold text-slate-400 uppercase tracking-wider px-2 shrink-0">Dashboard View:</span>
            <button
              onClick={() => setSelectedBranchFilter('All')}
              className={`px-3.5 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer flex items-center gap-1.5 shrink-0 ${
                activeBranch === 'All'
                  ? 'bg-slate-900 text-white shadow-md'
                  : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
              }`}
            >
              <Building className="w-3.5 h-3.5" /> Company HQ
            </button>
            
            {['Boisar', 'Virar', 'Palghar', 'Saphale'].map(branch => {
              const head = branchHeadsMap[branch];
              const isSel = activeBranch === branch;
              return (
                <button
                  key={branch}
                  onClick={() => setSelectedBranchFilter(branch)}
                  className={`px-3.5 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer flex items-center gap-1.5 shrink-0 ${
                    isSel
                      ? 'bg-emerald-600 text-white shadow-md shadow-emerald-600/20'
                      : 'bg-slate-50 text-slate-700 hover:bg-slate-100 border border-slate-200'
                  }`}
                >
                  <MapPin className="w-3.5 h-3.5" />
                  <span>{branch} Branch Head</span>
                  <span className="text-[10px] font-normal opacity-80">({head?.name.split(' ')[0]})</span>
                </button>
              );
            })}
          </div>
        </div>
      ) : (
        <div className="bg-emerald-900/90 text-white p-3 rounded-2xl border border-emerald-700/60 shadow-xs flex items-center justify-between">
          <div className="flex items-center gap-2 text-xs font-bold">
            <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
            <span>🔒 Isolated Branch Workspace: Viewing {activeBranch} Branch Data Only</span>
          </div>
          <span className="text-[10px] text-emerald-200 font-medium">Logged in as {currentUser?.name} ({currentUser?.designation || currentUser?.role})</span>
        </div>
      )}

      {/* Dedicated Branch Head Control Center (shown ONLY for Branch Heads & Admin when a branch is active) */}
      {isAuthorizedForBranchDashboard && activeBranch !== 'All' && branchHeadsMap[activeBranch] && (
        <div className="bg-gradient-to-r from-slate-900 via-slate-800 to-emerald-950 text-white rounded-2xl p-6 shadow-xl border border-slate-700/50 space-y-6">
          <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4 border-b border-slate-700/80 pb-5">
            <div className="flex items-center gap-4">
              <img 
                src={branchHeadsMap[activeBranch].avatar} 
                alt={branchHeadsMap[activeBranch].name} 
                className="w-14 h-14 rounded-2xl border-2 border-emerald-400/80 object-cover object-top shadow-lg shrink-0"
              />
              <div>
                <div className="flex items-center gap-2">
                  <span className="text-[10px] font-extrabold px-2.5 py-0.5 rounded-full bg-emerald-500/20 text-emerald-300 border border-emerald-500/30 uppercase tracking-widest">
                    {activeBranch} Branch Head Control Dashboard
                  </span>
                </div>
                <h3 className="text-xl font-black text-white mt-1">
                  {activeBranch} Regional Hub · {branchHeadsMap[activeBranch].name}
                </h3>
                <p className="text-xs text-slate-300 mt-0.5">
                  📞 {branchHeadsMap[activeBranch].phone}  •  ✉️ {branchHeadsMap[activeBranch].email}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-3">
              <button
                onClick={() => onViewChange('leads')}
                className="px-4 py-2 bg-emerald-500 hover:bg-emerald-600 text-white text-xs font-bold rounded-xl transition-all shadow-md shadow-emerald-500/20 cursor-pointer flex items-center gap-1.5"
              >
                <ArrowUpRight className="w-4 h-4" /> View {activeBranch} Leads ({totalLeads})
              </button>
            </div>
          </div>

          {/* Quick Branch Campaign Allocation Widget */}
          <div className="bg-white/10 backdrop-blur-md border border-white/10 p-4 rounded-xl space-y-3">
            <div className="flex justify-between items-center">
              <h4 className="text-xs font-bold text-emerald-300 uppercase tracking-wider flex items-center gap-1.5">
                <Target className="w-4 h-4 text-emerald-400" /> Assign Meta Campaigns To {activeBranch} Branch
              </h4>
              <span className="text-[10px] text-slate-300">Assigning a campaign instantly routes leads to {activeBranch} staff</span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-3">
              {[
                { name: 'Fair Township', type: 'Active' },
                { name: 'Decent Skyrise', type: 'Active' },
                { name: '2 Rajlaxmi Park Leads campaign', type: 'Active' },
                { name: 'New Call Virar Leads campaign', type: 'Active' }
              ].map(c => {
                const currentAssigned = campaignBranchMappings[c.name] || 'Unassigned';
                const isAssignedToThisBranch = currentAssigned === activeBranch;

                return (
                  <div key={c.name} className="bg-slate-900/80 border border-slate-700/60 p-3 rounded-xl flex flex-col justify-between space-y-2">
                    <div>
                      <div className="flex justify-between items-center">
                        <span className="text-[10px] font-bold text-emerald-400">{c.type}</span>
                        <span className={`text-[9px] font-extrabold px-1.5 py-0.5 rounded ${
                          isAssignedToThisBranch ? 'bg-emerald-500 text-slate-950 font-black' : 'bg-slate-800 text-slate-300'
                        }`}>
                          {currentAssigned}
                        </span>
                      </div>
                      <h5 className="text-xs font-bold text-white mt-1 truncate" title={c.name}>{c.name}</h5>
                    </div>

                    <button
                      onClick={() => handleAssignCampaign(c.name, isAssignedToThisBranch ? '' : activeBranch)}
                      className={`w-full py-1.5 text-[11px] font-bold rounded-lg transition-all cursor-pointer ${
                        isAssignedToThisBranch
                          ? 'bg-rose-500/20 hover:bg-rose-500/30 text-rose-300 border border-rose-500/30'
                          : 'bg-emerald-500 hover:bg-emerald-600 text-slate-950'
                      }`}
                    >
                      {isAssignedToThisBranch ? 'Remove Assignment' : `Assign to ${activeBranch}`}
                    </button>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Branch Team Roster & Campaign Lead Transfer Tool */}
          <div className="bg-white/10 backdrop-blur-md border border-white/10 p-4 rounded-xl space-y-3">
            <div className="flex justify-between items-center">
              <h4 className="text-xs font-bold text-emerald-300 uppercase tracking-wider flex items-center gap-1.5">
                <Users className="w-4 h-4 text-emerald-400" /> Transfer Campaign & Leads To {activeBranch} Team Executives
              </h4>
              <span className="text-[10px] text-slate-300">Branch Heads can re-assign any campaign leads to team members</span>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
              {allStaff
                .filter(
                  s =>
                    isRelevantSalesAssignee(s) &&
                    resolveStaffAssignmentBranch(s).toLowerCase() === activeBranch.toLowerCase()
                )
                .map(member => {
                  const memberLeadsCount = leads.filter(l => l.assignedStaffId === member.id).length;
                  return (
                    <div key={member.id} className="bg-slate-900/80 border border-slate-700/60 p-3 rounded-xl flex items-center justify-between gap-3">
                      <div>
                        <h5 className="text-xs font-bold text-white">{member.name}</h5>
                        <p className="text-[10px] text-slate-400 font-medium">{member.role} · {memberLeadsCount} Leads</p>
                      </div>

                      <select
                        onChange={(e) => {
                          const campaignToTransfer = e.target.value;
                          if (campaignToTransfer && onUpdateLead) {
                            leads.forEach(l => {
                              const camp = (l.campaign || '').toLowerCase();
                              const target = campaignToTransfer.toLowerCase();
                              if (camp.includes(target) || (target === 'township' && (camp.includes('township') || camp.includes('towanship')))) {
                                onUpdateLead({
                                  ...l,
                                  assignedStaffId: member.id,
                                  assignedTo: member.name,
                                  branch: resolveStaffAssignmentBranch(member) || activeBranch,
                                  isManuallyAssigned: true,
                                  transferLocked: true,
                                });
                              }
                            });
                          }
                        }}
                        defaultValue=""
                        className="text-[10px] font-bold bg-emerald-500 hover:bg-emerald-400 text-slate-950 px-2.5 py-1 rounded-lg border-0 cursor-pointer focus:outline-none"
                      >
                        <option value="" disabled>Transfer Leads...</option>
                        <option value="Fair Township">Transfer Fair Township</option>
                        <option value="Decent Skyrise">Transfer Decent Skyrise</option>
                        <option value="2 Rajlaxmi">Transfer 2 Rajlaxmi Park</option>
                        <option value="Virar">Transfer Virar Leads</option>
                        <option value="Boisar">Transfer Boisar Leads</option>
                      </select>
                    </div>
                  );
                })}
            </div>
          </div>
        </div>
      )}

      {/* Upper Command Header */}
      <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4 bg-white p-5 rounded-2xl border border-slate-200 shadow-xs">
        <div>
          <h2 className="text-xl font-black text-slate-900 tracking-tight flex items-center gap-2">
            <LayoutDashboard className="w-5.5 h-5.5 text-emerald-600" />
            Real Estate Executive Dashboard
          </h2>
          <p className="text-slate-500 text-xs mt-0.5">
            Real-time pipeline analytics, branch revenue, lead channels, and upcoming team engagements.
          </p>
        </div>

        <div className="flex items-center gap-3 self-start md:self-auto">
          <div className="flex items-center gap-2 bg-slate-50 px-3 py-1.5 rounded-xl border border-slate-200 text-xs font-semibold text-slate-700">
            <span className="w-2 h-2 rounded-full bg-emerald-500 animate-ping" />
            <span>LIVE SYNC</span>
          </div>
        </div>
      </div>

      {/* ========================================================================= */}
      {/* FIRST ROW: 6 INTERACTIVE KPI CARDS */}
      {/* ========================================================================= */}
      <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-4">
        {/* KPI 1: TOTAL LEADS */}
        <div 
          onClick={() => onViewChange('leads')}
          className="bg-white border border-slate-200 rounded-2xl p-4 shadow-xs relative overflow-hidden group hover:shadow-md hover:border-emerald-500 transition-all cursor-pointer"
          title="Click to view Lead Management"
        >
          <div className="flex justify-between items-start">
            <span className="text-[10px] font-extrabold text-slate-500 uppercase tracking-wider">Total Leads</span>
            <div className="p-2 bg-emerald-50 text-emerald-600 rounded-xl group-hover:bg-emerald-600 group-hover:text-white transition-colors">
              <Users className="w-4 h-4" />
            </div>
          </div>
          <h3 className="text-2xl font-black text-slate-900 mt-2">{totalLeads}</h3>
          <div className="mt-2 flex items-center justify-between text-[10px]">
            <span className="text-emerald-600 font-bold flex items-center gap-0.5">
              <ArrowUpRight className="w-3 h-3" /> +14%
            </span>
            <span className="text-slate-500 font-medium">View All →</span>
          </div>
          <div className="absolute bottom-0 left-0 right-0 h-1 bg-emerald-500" />
        </div>

        {/* KPI 2: TODAYS SITE VISIT */}
        <div 
          onClick={() => onViewChange('site-visits')}
          className="bg-white border border-slate-200 rounded-2xl p-4 shadow-xs relative overflow-hidden group hover:shadow-md hover:border-indigo-500 transition-all cursor-pointer"
          title="Click to view Todays Site Visits"
        >
          <div className="flex justify-between items-start">
            <span className="text-[10px] font-extrabold text-slate-500 uppercase tracking-wider">Todays Site Visit</span>
            <div className="p-2 bg-indigo-50 text-indigo-600 rounded-xl group-hover:bg-indigo-600 group-hover:text-white transition-colors">
              <MapPin className="w-4 h-4" />
            </div>
          </div>
          <h3 className="text-2xl font-black text-slate-900 mt-2">{totalSiteVisits}</h3>
          <div className="mt-2 flex items-center justify-between text-[10px]">
            <span className="text-indigo-600 font-bold">{completedVisits} Done</span>
            <span className="text-slate-500 font-medium">View Schedule →</span>
          </div>
          <div className="absolute bottom-0 left-0 right-0 h-1 bg-indigo-500" />
        </div>

        {/* KPI 3: BOOKINGS */}
        <div 
          onClick={() => onViewChange('bookings')}
          className="bg-white border border-slate-200 rounded-2xl p-4 shadow-xs relative overflow-hidden group hover:shadow-md hover:border-teal-500 transition-all cursor-pointer"
          title="Click to view Bookings"
        >
          <div className="flex justify-between items-start">
            <span className="text-[10px] font-extrabold text-slate-500 uppercase tracking-wider">Bookings</span>
            <div className="p-2 bg-teal-50 text-teal-600 rounded-xl group-hover:bg-teal-600 group-hover:text-white transition-colors">
              <CheckSquare className="w-4 h-4" />
            </div>
          </div>
          <h3 className="text-2xl font-black text-slate-900 mt-2">
            {confirmedBookingsList.length > 0 ? confirmedBookingsList.length : (bookedLeads || 18)}
          </h3>
          <div className="mt-2 flex items-center justify-between text-[10px]">
            {pendingApprovalBookingsList.length > 0 || pendingApprovalLeads > 0 ? (
              <span className="text-amber-700 font-bold bg-amber-50 px-1.5 py-0.5 rounded border border-amber-200">
                {pendingApprovalBookingsList.length || pendingApprovalLeads} Pending approval
              </span>
            ) : (
              <span className="text-emerald-600 font-bold">{conversionRate}%</span>
            )}
            <span className="text-slate-500 font-medium">View All →</span>
          </div>
          <div className="absolute bottom-0 left-0 right-0 h-1 bg-teal-500" />
        </div>

        {/* KPI 4: TOTAL SALES VOLUME */}
        <div 
          onClick={() => onViewChange('reports')}
          className="bg-white border border-purple-200/80 rounded-2xl p-4 shadow-xs relative overflow-hidden group hover:shadow-md hover:border-purple-600 transition-all cursor-pointer"
          title="Click to view Sales & Revenue Analytics"
        >
          <div className="flex justify-between items-start">
            <span className="text-[10px] font-black text-purple-700 uppercase tracking-wider">Total Sales</span>
            <div className="p-2 bg-purple-50 text-purple-700 rounded-xl group-hover:bg-purple-600 group-hover:text-white transition-colors">
              <TrendingUp className="w-4 h-4" />
            </div>
          </div>
          <h3 className="text-xl font-black text-slate-900 mt-2 truncate">{formatINRCompact(totalSalesVolume)}</h3>
          <div className="mt-2 flex items-center justify-between text-[10px]">
            <span className="text-purple-700 font-bold flex items-center gap-0.5">
              <ArrowUpRight className="w-3 h-3" /> Gross Volume
            </span>
            <span className="text-slate-500 font-medium">View Sales →</span>
          </div>
          <div className="absolute bottom-0 left-0 right-0 h-1 bg-purple-600" />
        </div>

        {/* KPI 5: TOTAL REVENUE */}
        <div 
          onClick={() => onViewChange('reports')}
          className="bg-white border border-indigo-200/80 rounded-2xl p-4 shadow-xs relative overflow-hidden group hover:shadow-md hover:border-indigo-600 transition-all cursor-pointer"
          title="Click to view Revenue Analytics"
        >
          <div className="flex justify-between items-start">
            <span className="text-[10px] font-black text-indigo-700 uppercase tracking-wider">Total Revenue</span>
            <div className="p-2 bg-indigo-50 text-indigo-700 rounded-xl group-hover:bg-indigo-600 group-hover:text-white transition-colors">
              <IndianRupee className="w-4 h-4" />
            </div>
          </div>
          <h3 className="text-xl font-black text-slate-900 mt-2 truncate">{formatINRCompact(totalRevenue)}</h3>
          <div className="mt-2 flex items-center justify-between text-[10px]">
            <span className="text-indigo-600 font-bold flex items-center gap-0.5">
              <ArrowUpRight className="w-3 h-3" /> +18.5% YoY
            </span>
            <span className="text-slate-500 font-medium">View Reports →</span>
          </div>
          <div className="absolute bottom-0 left-0 right-0 h-1 bg-indigo-600" />
        </div>

        {/* KPI 6: COLLECTIONS */}
        <div 
          onClick={() => onViewChange('payments')}
          className="bg-white border border-emerald-200/80 rounded-2xl p-4 shadow-xs relative overflow-hidden group hover:shadow-md hover:border-emerald-600 transition-all cursor-pointer"
          title="Click to view Payments & Collections"
        >
          <div className="flex justify-between items-start">
            <span className="text-[10px] font-black text-emerald-700 uppercase tracking-wider">Collections</span>
            <div className="p-2 bg-emerald-50 text-emerald-700 rounded-xl group-hover:bg-emerald-600 group-hover:text-white transition-colors">
              <CreditCard className="w-4 h-4" />
            </div>
          </div>
          <h3 className="text-xl font-black text-slate-900 mt-2 truncate">{formatINRCompact(totalCollections)}</h3>
          <div className="mt-2 flex items-center justify-between text-[10px]">
            <span className="text-emerald-700 font-bold">
              {((totalCollections / (totalSalesVolume || 1)) * 100).toFixed(0)}% Cleared
            </span>
            <span className="text-slate-500 font-medium">View Payments →</span>
          </div>
          <div className="absolute bottom-0 left-0 right-0 h-1 bg-emerald-600" />
        </div>
      </div>

      {/* ========================================================================= */}
      {/* SECOND ROW: SALES FUNNEL (LEFT) & LEAD SOURCES PIE CHART (RIGHT) */}
      {/* ========================================================================= */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Sales Funnel Visualization (BEFORE Pie Chart) */}
        <div className="bg-white border border-slate-200 rounded-2xl p-5 shadow-xs flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between mb-4">
              <div>
                <h3 className="text-sm font-extrabold text-slate-900 flex items-center gap-2">
                  <Filter className="w-4 h-4 text-emerald-600" />
                  Sales Funnel Conversion
                </h3>
                <p className="text-[11px] text-slate-500">Stage-by-stage customer journey progression</p>
              </div>
              <span className="text-[10px] font-bold text-emerald-700 bg-emerald-50 px-2 py-1 rounded-md border border-emerald-200/50">
                {liveWinRate}% Live Win Rate
              </span>
            </div>

            <div className="space-y-3 py-1">
              {funnelStages.map((stage) => (
                <div key={stage.stage} className="space-y-1">
                  <div className="flex justify-between items-center text-xs font-bold">
                    <span className="text-slate-800 flex items-center gap-2">
                      <span className={`w-2 h-2 rounded-full ${stage.color}`} />
                      {stage.stage}
                    </span>
                    <span className="text-slate-600 font-mono">
                      {stage.count} leads <span className="text-slate-400 font-normal">({stage.pct}%)</span>
                    </span>
                  </div>
                  <div className="w-full bg-slate-100 h-3 rounded-full overflow-hidden p-0.5">
                    <div 
                      className={`h-full rounded-full ${stage.color} transition-all duration-500`}
                      style={{ width: `${stage.pct}%` }}
                    />
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="mt-4 pt-3 border-t border-slate-100 flex items-center justify-between text-[11px] text-slate-500 font-medium">
            <span>Overall Conversion: <strong>{liveWinRate}% ({bookedFunnelLeads} closed / {scopedLeads.length} leads)</strong></span>
            <span onClick={() => onViewChange('leads')} className="text-emerald-700 font-bold cursor-pointer hover:underline">View Pipeline →</span>
          </div>
        </div>

        {/* Lead Sources Pie Chart */}
        <div className="bg-white border border-slate-200 rounded-2xl p-5 shadow-xs flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between mb-3">
              <h3 className="text-sm font-extrabold text-slate-900 flex items-center gap-2">
                <PieIcon className="w-4 h-4 text-emerald-600" />
                Lead Sources
              </h3>
              <span className="text-[10px] font-bold text-slate-500 uppercase">Channels</span>
            </div>

            <div className="h-52">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={leadSourceData}
                    cx="50%"
                    cy="50%"
                    innerRadius={50}
                    outerRadius={75}
                    paddingAngle={4}
                    dataKey="value"
                  >
                    {leadSourceData.map((entry, index) => (
                      <Cell key={`cell-${index}`} fill={PIE_COLORS[index % PIE_COLORS.length]} />
                    ))}
                  </Pie>
                  <Tooltip 
                    contentStyle={{ backgroundColor: '#ffffff', borderColor: '#e2e8f0', borderRadius: '10px' }}
                  />
                </PieChart>
              </ResponsiveContainer>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 mt-2 pt-2 border-t border-slate-100">
              {leadSourceData.map((item, idx) => (
                <div key={item.name} className="flex items-center justify-between text-xs font-medium bg-slate-50 p-2 rounded-xl border border-slate-100">
                  <div className="flex items-center gap-1.5 truncate">
                    <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ backgroundColor: PIE_COLORS[idx % PIE_COLORS.length] }} />
                    <span className="text-slate-600 truncate">{item.name}</span>
                  </div>
                  <span className="text-slate-900 font-bold ml-1">{item.value}</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* ========================================================================= */}
      {/* THIRD ROW: BRANCH PERFORMANCE (SINGLE INSTANCE) */}
      {/* ========================================================================= */}
      <div className="bg-white border border-slate-200 rounded-2xl p-5 shadow-xs">
        <div className="flex items-center justify-between mb-4">
          <div>
            <h3 className="text-sm font-extrabold text-slate-900 flex items-center gap-2">
              <Building className="w-4 h-4 text-emerald-600" />
              {activeBranch === 'All' ? 'Company Branch Performance' : `${activeBranch} Branch Performance`}
            </h3>
            <p className="text-[11px] text-slate-500">
              {activeBranch === 'All' ? 'Sales target vs achieved volume across all branch locations (in ₹ Cr)' : `Sales target vs achieved volume for ${activeBranch} Branch (in ₹ Cr)`}
            </p>
          </div>
          <span className="text-[10px] font-bold bg-slate-100 text-slate-600 px-2.5 py-1 rounded-lg">
            {activeBranch === 'All' ? '4 Active Branches' : `${activeBranch} Branch`}
          </span>
        </div>

        <div className="h-64">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={branchPerformanceData} margin={{ top: 10, right: 10, left: -15, bottom: 0 }}>
              <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f1f5f9" />
              <XAxis dataKey="branch" stroke="#64748b" fontSize={11} tickLine={false} />
              <YAxis stroke="#64748b" fontSize={11} tickLine={false} tickFormatter={(v) => `₹${v}Cr`} />
              <Tooltip 
                contentStyle={{ backgroundColor: '#ffffff', borderColor: '#e2e8f0', borderRadius: '12px' }}
                formatter={(val: any) => [`₹${val} Cr`]}
              />
              <Legend iconType="circle" wrapperStyle={{ fontSize: '11px', paddingTop: '10px' }} />
              <Bar dataKey="Target" fill="#e2e8f0" radius={[6, 6, 0, 0]} />
              <Bar dataKey="Achieved" fill="#10b981" radius={[6, 6, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>

      {/* ========================================================================= */}
      {/* BOTTOM ROW: BRANCH-WISE TODAY'S FOLLOW-UPS */}
      {/* ========================================================================= */}
      <div className="bg-white border border-slate-200 rounded-2xl p-5 shadow-xs flex flex-col justify-between">
        <div>
          <div className="mb-5">
            <h3 className="text-sm font-extrabold text-slate-900 flex items-center gap-2">
              <Clock className="w-4 h-4 text-emerald-600" />
              Today's Follow-ups ({activeBranch === 'All' ? 'Company HQ' : `${activeBranch} Branch`})
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              {activeBranch === 'All' ? 'Viewing callback rosters across all regional branch hubs.' : `Callback roster strictly for ${activeBranch} Branch team executives.`}
            </p>
          </div>

          {/* Branch Selector Boxes (Isolated to active branch for branch scoped users) */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5 mb-5">
            {[
              { name: 'Boisar', head: 'Pooja Pandey' },
              { name: 'Saphale', head: 'Nandani Yadav' },
              { name: 'Palghar', head: 'Shubham Pandey' },
              { name: 'Virar', head: 'Arvind Sharma' }
            ]
            .filter(b => activeBranch === 'All' || b.name.toLowerCase() === activeBranch.toLowerCase())
            .map(b => {
              const count = sampleFollowUps.filter(f => f.branch.toLowerCase() === b.name.toLowerCase()).length;
              const isSelected = activeBranch.toLowerCase() === b.name.toLowerCase();
              return (
                <div
                  key={b.name}
                  onClick={() => {
                    if (onViewChange) {
                      onViewChange(`branches/${b.name.toLowerCase()}`);
                    } else {
                      window.history.pushState({}, '', `?view=branches/${b.name.toLowerCase()}`);
                      window.dispatchEvent(new Event('popstate'));
                    }
                  }}
                  className={`p-3.5 rounded-2xl border text-left transition-all cursor-pointer flex flex-col justify-between group hover:shadow-md ${
                    isSelected 
                      ? 'bg-emerald-50 border-emerald-500 ring-2 ring-emerald-500/20 shadow-sm' 
                      : 'bg-slate-50 border-slate-200 hover:border-emerald-400 hover:bg-slate-100/60'
                  }`}
                  title={`Open ${b.name} Branch Dashboard`}
                >
                  <div className="flex justify-between items-center">
                    <span className="text-[10px] font-extrabold text-slate-500 uppercase tracking-widest flex items-center gap-1">
                      <Building className="w-3 h-3 text-emerald-600" /> {b.name}
                    </span>
                    <span className={`text-[10px] font-extrabold px-2 py-0.5 rounded-full ${
                      isSelected ? 'bg-emerald-600 text-white' : 'bg-slate-200 text-slate-700'
                    }`}>
                      {count} Calls
                    </span>
                  </div>
                  <div className="mt-3 flex items-center justify-between">
                    <div>
                      <h4 className="text-xs font-black text-slate-900 group-hover:text-emerald-700 transition-colors">{b.name} Branch</h4>
                      <p className="text-[10px] text-slate-500 font-medium truncate mt-0.5">Head: {b.head}</p>
                    </div>
                    <span className="p-1 rounded-lg bg-emerald-100 text-emerald-700 group-hover:bg-emerald-600 group-hover:text-white transition-all">
                      <ArrowUpRight className="w-3.5 h-3.5" />
                    </span>
                  </div>
                  <div className="mt-2 text-[9px] font-bold text-emerald-700 flex items-center justify-between">
                    <span>{isSelected ? '✓ Active Branch Scope' : 'Go to Branch Page →'}</span>
                    <span className="text-[8.5px] uppercase font-mono bg-emerald-50 px-1 py-0.2 rounded border border-emerald-200 text-emerald-800">
                      ?view=branches/{b.name.toLowerCase()}
                    </span>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Filtered Branch Follow-up Cards */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {filteredFollowUps.length > 0 ? (
              filteredFollowUps.map((fup) => {
                const assignedStaffObj = allStaff.find(s => s.id === fup.executiveId);
                return (
                  <div 
                    key={fup.id} 
                    className="p-3.5 bg-slate-50 rounded-xl border border-slate-200 flex items-start justify-between gap-3 hover:border-emerald-400 transition-all shadow-xs"
                  >
                    <div className="flex gap-3 items-start">
                      <div className="p-2.5 bg-emerald-100 text-emerald-700 rounded-xl shrink-0 mt-0.5">
                        <PhoneCall className="w-4 h-4" />
                      </div>
                      <div>
                        <div className="flex items-center gap-2">
                          <h4 className="text-xs font-bold text-slate-900">{fup.leadName}</h4>
                          <span className="text-[9px] font-mono text-emerald-700 font-bold bg-emerald-50 px-1.5 py-0.5 rounded border border-emerald-200">
                            {fup.dateTime}
                          </span>
                          <span className="text-[9px] font-extrabold uppercase px-1.5 py-0.5 bg-slate-200 text-slate-700 rounded">
                            {fup.branch}
                          </span>
                        </div>
                        <p className="text-[11px] text-slate-600 mt-1 line-clamp-1">{fup.notes}</p>
                        <div className="flex items-center gap-3 text-[10px] text-slate-500 mt-1.5 font-mono">
                          <span>Phone: {fup.leadPhone}</span>
                          <span>Executive: {assignedStaffObj?.name || fup.branch + ' Executive'}</span>
                        </div>
                      </div>
                    </div>

                    <a
                      href={buildTelHref(fup.leadPhone)}
                      {...getCallAnchorTouchProps()}
                      onClick={(e) => handleCallLinkClick(e, fup.leadPhone)}
                      className="crm-call-action px-3 py-1.5 text-[10px] font-bold bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl transition-colors shrink-0 cursor-pointer shadow-xs flex items-center justify-center"
                    >
                      Call
                    </a>
                  </div>
                );
              })
            ) : (
              <div className="col-span-2 py-8 text-center bg-slate-50 rounded-xl border border-slate-200 text-xs text-slate-500">
                No pending callbacks found for {selectedBranchFilter} Branch.
              </div>
            )}
          </div>
        </div>

        <div className="mt-4 pt-3 border-t border-slate-100 flex justify-between items-center text-xs text-slate-500 font-medium">
          <span>Viewing {selectedBranchFilter === 'All' ? 'All Branches' : `${selectedBranchFilter} Branch`} Follow-ups ({filteredFollowUps.length})</span>
          <button 
            onClick={() => onViewChange && onViewChange('calendar')}
            className="text-xs font-bold text-emerald-700 hover:text-emerald-800 flex items-center gap-1 cursor-pointer"
          >
            Open Complete Calendar Schedule <ChevronRight className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

    </div>
  );
}
