import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { Staff } from '../../types';
import { ENTERPRISE_SIDEBAR_GROUPS, MenuGroup, MenuItem } from './sidebarData';
import { canAccessRevenueReports, canAccessModule, getNormalizedStaffRole, isSuperAdminOrDirector, isActualBranchHeadUser } from '../../auth/permissionService';
import {
  getOverdueFollowups,
  scopeLeadsByRoleAndBranch,
  getDuplicatesMetric,
  getNewEnquiries24h,
  getMissedCalls,
  getUntouchedLeads,
  isLeadYesterdayOnwards
} from '../../services/crmMetricsService';
import SidebarItem, { isMenuItemActive } from './SidebarItem';
import SidebarFooter from './SidebarFooter';
import { filterReengagedActiveList } from '../../utils/reengagedUtils';
import {
  Building2,
  PanelLeftClose,
  PanelLeftOpen,
  Star,
  Sparkles,
  X,
  ChevronRight,
  ChevronDown,
  Clock,
  Search,
  Filter,
  CircleDot,
  Users,
  ArrowRightLeft,
  ShieldCheck,
} from 'lucide-react';

export interface EnterpriseSidebarProps {
  currentView: string;
  onViewChange: (view: string) => void;
  currentUser: Staff;
  allStaff: Staff[];
  onUserChange: (userId: string) => void;
  isSidebarOpen: boolean;
  setIsSidebarOpen: (isOpen: boolean) => void;
  isCollapsed?: boolean;
  onToggleCollapse?: () => void;
  themeMode?: 'light' | 'dark';
  onToggleTheme?: () => void;
  isImpersonating?: boolean;
  onSwitchBackToAdmin?: () => void;
  leads?: any[];
  overdueFollowupsCount?: number;
}

const MAX_RECENT = 5;

function getMemberInitials(name: string): string {
  if (!name) return 'EM';
  const parts = name.trim().split(' ').filter(Boolean);
  if (parts.length >= 2) return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
  return name.substring(0, 2).toUpperCase();
}

// Section badge styling
const BADGE_STYLES: Record<string, string> = {
  cyan:    'bg-[#00AFD1]/15 text-[#00AFD1] border-[#00AFD1]/30 shadow-[0_0_8px_rgba(0,175,209,0.15)]',
  emerald: 'bg-emerald-500/15 text-emerald-400 border-emerald-500/30',
  amber:   'bg-amber-500/15 text-amber-400 border-amber-500/30',
  rose:    'bg-rose-500/15 text-rose-400 border-rose-500/30',
  purple:  'bg-purple-500/15 text-purple-400 border-purple-500/30',
  indigo:  'bg-indigo-500/15 text-indigo-400 border-indigo-500/30',
};

// ── Nested Accordion Header Component ──
function NestedHeaderSection({
  headerItem,
  currentView,
  currentSearch,
  onNavigate,
  userRole,
  searchQuery,
  favorites,
  onToggleFavorite,
  currentUser,
}: {
  headerItem: MenuItem;
  currentView: string;
  currentSearch?: string;
  onNavigate: (route: string) => void;
  userRole: Staff['role'];
  searchQuery: string;
  favorites: string[];
  onToggleFavorite: (id: string) => void;
  currentUser?: Staff;
}) {
  const [isExpanded, setIsExpanded] = useState(true);
  const IconComp = headerItem.icon ?? CircleDot;

  const normalizedRole = currentUser ? getNormalizedStaffRole(currentUser) : userRole;
  const authorizedChildren = (headerItem.children ?? []).filter(c => {
    if (c.id === 'revenue_reports_rep' || c.route === 'reports/revenue') {
      return canAccessRevenueReports(currentUser).allowed;
    }
    if (!c.roles) return true;
    return c.roles.includes(userRole) || c.roles.includes(normalizedRole);
  });

  const filteredChildren = searchQuery.trim()
    ? authorizedChildren.filter(c => c.label.toLowerCase().includes(searchQuery.toLowerCase()))
    : authorizedChildren;

  if (filteredChildren.length === 0) return null;

  const hasActiveChild = filteredChildren.some(c => isMenuItemActive(c, currentView, currentSearch));

  return (
    <div className="mt-2.5 mb-1">
      {/* Sub-section accordion header */}
      <button
        type="button"
        onClick={() => setIsExpanded(v => !v)}
        className="w-full flex items-center justify-between px-2.5 py-1 rounded-lg cursor-pointer select-none group/subhdr hover:bg-slate-800/40 transition-colors"
      >
        <div className="flex items-center gap-1.5 min-w-0">
          <IconComp
            className={`w-3.5 h-3.5 shrink-0 transition-colors ${
              hasActiveChild ? 'text-[#00AFD1]' : 'text-slate-500 group-hover/subhdr:text-[#00AFD1]'
            }`}
          />
          <span
            className={`text-[10px] font-extrabold uppercase tracking-wider truncate transition-colors ${
              hasActiveChild ? 'text-[#00AFD1]' : 'text-slate-400 group-hover/subhdr:text-slate-200'
            }`}
          >
            {headerItem.label}
          </span>
        </div>
        <ChevronRight
          className={`w-3.5 h-3.5 shrink-0 transition-transform duration-200 ${
            isExpanded ? 'rotate-90 text-[#00AFD1]' : 'rotate-0 text-slate-500'
          }`}
        />
      </button>

      {/* Children list with connector guide line */}
      <AnimatePresence initial={false}>
        {isExpanded && (
          <motion.div
            key="sub-tree"
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: 'auto', opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: 0.2, ease: [0.4, 0, 0.2, 1] }}
            className="overflow-hidden"
          >
            <div className="relative ml-3 pl-2.5 border-l border-slate-800/70 space-y-0.5 py-1">
              {filteredChildren.map(child => (
                <SidebarItem
                  key={child.id}
                  item={child}
                  currentView={currentView}
                  currentSearch={currentSearch}
                  onNavigate={onNavigate}
                  userRole={userRole}
                  isCollapsed={false}
                  depth={1}
                  isFavorite={favorites.includes(child.id)}
                  onToggleFavorite={onToggleFavorite}
                />
              ))}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

export default function EnterpriseSidebar({
  currentView,
  onViewChange,
  currentUser,
  allStaff,
  onUserChange,
  isSidebarOpen,
  setIsSidebarOpen,
  isCollapsed = false,
  onToggleCollapse,
  themeMode = 'dark',
  onToggleTheme,
  isImpersonating = false,
  onSwitchBackToAdmin,
  leads,
  overdueFollowupsCount
}: EnterpriseSidebarProps) {
  const scopedUserLeads = useMemo(() => {
    return scopeLeadsByRoleAndBranch(leads || [], { currentUser });
  }, [leads, currentUser]);

  const effectiveOverdueCount = useMemo(() => {
    if (overdueFollowupsCount !== undefined) return overdueFollowupsCount;
    return getOverdueFollowups(scopedUserLeads).count;
  }, [overdueFollowupsCount, scopedUserLeads]);

  // Determine active group based on currentView
  const initialGroup = useMemo(() => {
    const matched = ENTERPRISE_SIDEBAR_GROUPS.find(g =>
      g.items.some(i => {
        const base = i.route.split('?')[0];
        if (base && (currentView === base || currentView.startsWith(base))) return true;
        return i.children?.some(c => {
          const cBase = c.route.split('?')[0];
          return cBase && (currentView === cBase || currentView.startsWith(cBase));
        });
      })
    );
    return matched?.id ?? 'dashboard';
  }, [currentView]);

  const [activeGroupId, setActiveGroupId] = useState<string>(initialGroup);
  const [quickFind, setQuickFind] = useState('');
  const [recentRoutes, setRecentRoutes] = useState<MenuItem[]>([]);
  const [hoveredGroupId, setHoveredGroupId] = useState<string | null>(null);
  const hoverTimeoutRef = React.useRef<ReturnType<typeof setTimeout> | null>(null);
  const [currentSearch, setCurrentSearch] = useState(() => (typeof window !== 'undefined' ? window.location.search : ''));

  useEffect(() => {
    const handleUrlChange = () => {
      setCurrentSearch(window.location.search);
    };
    window.addEventListener('popstate', handleUrlChange);
    window.addEventListener('growmore_nav_history_updated', handleUrlChange);
    return () => {
      window.removeEventListener('popstate', handleUrlChange);
      window.removeEventListener('growmore_nav_history_updated', handleUrlChange);
    };
  }, []);

  useEffect(() => {
    setActiveGroupId(initialGroup);
  }, [initialGroup]);

  // Favorites state
  const [favorites, setFavorites] = useState<string[]>(() => {
    try {
      const saved = localStorage.getItem('crm_sidebar_favorites_v2');
      return saved ? JSON.parse(saved) : ['dashboard_main', 'all_leads', 'bookings_all', 'projects_all'];
    } catch {
      return ['dashboard_main', 'all_leads', 'bookings_all', 'projects_all'];
    }
  });

  const handleToggleFavorite = useCallback((itemId: string) => {
    setFavorites(prev => prev.includes(itemId) ? prev.filter(id => id !== itemId) : [...prev, itemId]);
  }, []);

  // Keyboard shortcuts
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'b') {
        e.preventDefault();
        onToggleCollapse?.();
      }
      if (e.key === 'Escape' && isSidebarOpen) {
        setIsSidebarOpen(false);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [onToggleCollapse, isSidebarOpen, setIsSidebarOpen]);

  // Flatten menu items for lookup
  const allMenuItems = useMemo(() => {
    const list: MenuItem[] = [];
    const normalizedRole = getNormalizedStaffRole(currentUser);
    ENTERPRISE_SIDEBAR_GROUPS.forEach(g => {
      if (g.id === 'reports' && !canAccessModule(currentUser, 'Reports')) return;
      if (g.roles && !g.roles.includes(currentUser.role) && !g.roles.includes(normalizedRole)) return;
      g.items.forEach(i => {
        if (i.isHeader && i.children) {
          const authChildren = i.children.filter(c => {
            if (c.id === 'revenue_reports_rep' || c.route === 'reports/revenue') {
              return canAccessRevenueReports(currentUser).allowed;
            }
            if (!c.roles) return true;
            return c.roles.includes(currentUser.role) || c.roles.includes(normalizedRole);
          });
          list.push(...authChildren);
        } else if (!i.isHeader) {
          if (i.id === 'revenue_reports_rep' || i.route === 'reports/revenue') {
            if (!canAccessRevenueReports(currentUser).allowed) return;
          }
          if (i.roles && !i.roles.includes(currentUser.role) && !i.roles.includes(normalizedRole)) return;
          list.push(i);
        }
      });
    });
    return list;
  }, [currentUser]);

  const handleNavigate = useCallback((route: string) => {
    if (!route) return;
    const viewBase = route.split(/[?&]/)[0] || route;
    onViewChange(viewBase);

    const queryPart = route.includes('?') ? route.slice(route.indexOf('?') + 1) : route.includes('&') ? route.slice(route.indexOf('&') + 1) : '';
    const fullUrl = queryPart ? `?view=${viewBase}&${queryPart}` : `?view=${viewBase}`;
    window.history.pushState({}, '', fullUrl);
    window.dispatchEvent(new Event('popstate'));
    setCurrentSearch(queryPart ? `?view=${viewBase}&${queryPart}` : `?view=${viewBase}`);

    const item = allMenuItems.find(m => m.route === route || m.route.startsWith(route));
    if (item) {
      setRecentRoutes(prev => [item, ...prev.filter(r => r.id !== item.id)].slice(0, MAX_RECENT));
    }
    setIsSidebarOpen(false);
    // Close hover flyout in collapsed mode
    if (isCollapsed) setHoveredGroupId(null);
  }, [onViewChange, setIsSidebarOpen, allMenuItems, isCollapsed]);

  // Role-filtered groups for current user
  const visibleGroups = useMemo(() => {
    const normalizedRole = getNormalizedStaffRole(currentUser);

    return ENTERPRISE_SIDEBAR_GROUPS.map(g => {
      if (g.id === 'conversations') {
        return {
          ...g,
          notificationCount: effectiveOverdueCount > 0 ? effectiveOverdueCount : undefined,
          badge: effectiveOverdueCount > 0 ? { text: String(effectiveOverdueCount), variant: 'rose' as const } : g.badge
        };
      }
      if (g.id === 'leads') {
        const count = scopedUserLeads.length;
        const text = count >= 1000 ? `${(count / 1000).toFixed(1)}k` : `${count}`;
        return {
          ...g,
          badge: { text, variant: 'cyan' as const }
        };
      }
      return g;
    }).filter(g => {
      if (g.id === 'reports') {
        return canAccessModule(currentUser, 'Reports');
      }
      if (!g.roles) return true;
      return g.roles.includes(currentUser.role) || g.roles.includes(normalizedRole);
    });
  }, [currentUser, effectiveOverdueCount, scopedUserLeads]);

  // Selected group object
  const activeGroup = visibleGroups.find(g => g.id === activeGroupId) ?? visibleGroups[0];

  const isAdminSandeep = currentUser.role === 'Super Admin' || currentUser.id === 'emp_1' || currentUser.name.toLowerCase().includes('sandeep sharma');

  const userAssignedBranch = useMemo(() => {
    const nameLower = (currentUser.name || '').toLowerCase();
    const locLower = (currentUser.location || '').toLowerCase();

    if (nameLower.includes('pooja') || locLower.includes('boisar')) return 'Boisar';
    if (nameLower.includes('nandani') || locLower.includes('saphale')) return 'Saphale';
    if (nameLower.includes('arvind') || locLower.includes('virar')) return 'Virar';
    if (nameLower.includes('shubham') || locLower.includes('palghar')) return 'Palghar';

    return 'Palghar';
  }, [currentUser]);

  const isSuperAdmin = useMemo(() => isSuperAdminOrDirector(currentUser), [currentUser]);

  const isBranchHead = useMemo(() => {
    if (!currentUser || isSuperAdmin) return false;
    return isActualBranchHeadUser(currentUser);
  }, [currentUser, isSuperAdmin]);

  const isBranchHeadOrAdmin = isSuperAdmin || isBranchHead;
  const isManagerOrAdmin = isBranchHeadOrAdmin;

  // Quick Find & Branch filtering inside current module
  const filteredModuleItems = useMemo(() => {
    const normalizedRole = getNormalizedStaffRole(currentUser);
    let items: MenuItem[] = (activeGroup?.items || []).filter(item => {
      if (item.id === 'revenue_reports_rep' || item.route === 'reports/revenue') {
        return canAccessRevenueReports(currentUser).allowed;
      }
      if (!item.roles) return true;
      return item.roles.includes(currentUser.role) || item.roles.includes(normalizedRole);
    }).map(item => {
      if (item.id === 'conv_followups') {
        return {
          ...item,
          notificationCount: effectiveOverdueCount > 0 ? effectiveOverdueCount : undefined,
          badge: effectiveOverdueCount > 0 ? { text: `${effectiveOverdueCount} Overdue`, variant: 'rose' as const } : undefined
        };
      }
      if (item.id === 'duplicate_leads') {
        const dupCount = filterReengagedActiveList(getDuplicatesMetric(scopedUserLeads).conflicts).length;
        return {
          ...item,
          badge: dupCount > 0 ? { text: `${dupCount}`, variant: 'amber' as const } : undefined
        };
      }
      if (item.children) {
        return {
          ...item,
          children: item.children.map(c => {
            if (c.id === 'missed_followups') {
              return {
                ...c,
                notificationCount: effectiveOverdueCount > 0 ? effectiveOverdueCount : undefined,
                badge: effectiveOverdueCount > 0 ? { text: `${effectiveOverdueCount} Overdue`, variant: 'rose' as const } : undefined
              };
            }
            if (c.id === 'new_enquiries') {
              const newEnqCount = getNewEnquiries24h(scopedUserLeads).count;
              return {
                ...c,
                badge: newEnqCount > 0 ? { text: `${newEnqCount} New`, variant: 'rose' as const } : undefined
              };
            }
            if (c.id === 'missed_calls') {
              const mcCount = getMissedCalls(scopedUserLeads).count;
              return {
                ...c,
                badge: mcCount > 0 ? { text: `${mcCount} Missed`, variant: 'rose' as const } : undefined
              };
            }
            if (c.id === 'untouched_leads') {
              const untouchedCount = getUntouchedLeads(scopedUserLeads).count;
              return {
                ...c,
                badge: untouchedCount > 0 ? { text: `${untouchedCount} Untouched`, variant: 'amber' as const } : undefined
              };
            }
            return c;
          })
        };
      }
      return item;
    });

    // Staff Task / To-Do List sidebar re-labeling for non-managers (keep only 1 main entry: My To-Do List)
    if (activeGroup.id === 'tasks' && !isManagerOrAdmin) {
      items = items
        .filter(item => item.id !== 'new_task')
        .map(item => {
          if (item.id === 'all_tasks') return { ...item, label: 'My To-Do List' };
          if (item.id === 'completed_tasks') return { ...item, label: 'Completed To-Do' };
          return item;
        });
    }
    
    // Non-admin branch target item restriction
    if (!isAdminSandeep) {
      items = items.filter(item => {
        if (item.id === 'branch_targets_all') return false;
        if (item.id.startsWith('branch_')) {
          return item.id.includes(userAssignedBranch.toLowerCase());
        }
        return true;
      });
    }

    if (!quickFind.trim()) return items;
    const q = quickFind.toLowerCase();
    return items.filter(item => {
      const matchLabel = item.label.toLowerCase().includes(q);
      const matchChildren = item.children?.some(c => c.label.toLowerCase().includes(q)) ?? false;
      return matchLabel || matchChildren;
    });
  }, [activeGroup, quickFind, isAdminSandeep, userAssignedBranch, isManagerOrAdmin, effectiveOverdueCount, scopedUserLeads]);

  // Effective panel visibility — Tier 2 sub-drawer strictly expands when sidebar is not collapsed, or on mobile screens
  const [isMobileScreen, setIsMobileScreen] = useState(() => (typeof window !== 'undefined' ? window.innerWidth < 768 : false));

  useEffect(() => {
    const handleResize = () => setIsMobileScreen(window.innerWidth < 768);
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, []);

  const showSubDrawer = isMobileScreen || !isCollapsed || (isCollapsed && hoveredGroupId !== null);
  const displayGroup = (isCollapsed && hoveredGroupId !== null)
    ? (visibleGroups.find(g => g.id === hoveredGroupId) ?? activeGroup)
    : activeGroup;

  const currentBranchName = useMemo(() => {
    if (!isAdminSandeep) return userAssignedBranch;
    if (currentView.includes('boisar')) return 'Boisar';
    if (currentView.includes('virar')) return 'Virar';
    if (currentView.includes('saphale')) return 'Saphale';
    if (currentView.includes('palghar')) return 'Palghar';
    return userAssignedBranch || 'Boisar';
  }, [isAdminSandeep, userAssignedBranch, currentView]);

  const branchTeamMembers = useMemo(() => {
    const bLower = currentBranchName.toLowerCase();
    return allStaff.filter(s => {
      const nameLower = (s.name || '').toLowerCase();
      const roleLower = (s.role || '').toLowerCase();
      const desigLower = (s.designation || '').toLowerCase();
      const locLower = (s.location || '').toLowerCase();

      if (nameLower.includes('sandeep sharma') || nameLower.includes('hemlata sharma') || roleLower.includes('super admin') || roleLower.includes('director')) {
        return false;
      }
      return locLower === bLower || locLower.includes(bLower) || desigLower.includes(bLower);
    });
  }, [allStaff, currentBranchName]);

  const filteredBranchTeamMembers = useMemo(() => {
    if (!quickFind.trim()) return branchTeamMembers;
    const q = quickFind.toLowerCase();
    return branchTeamMembers.filter(s =>
      s.name.toLowerCase().includes(q) ||
      (s.designation || '').toLowerCase().includes(q) ||
      s.role.toLowerCase().includes(q)
    );
  }, [branchTeamMembers, quickFind]);

  return (
    <>
      {/* Mobile Backdrop */}
      <AnimatePresence>
        {isSidebarOpen && (
          <motion.div
            key="backdrop"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.2 }}
            onClick={() => setIsSidebarOpen(false)}
            className="fixed inset-0 z-40 md:hidden"
            style={{ background: 'rgba(0,0,0,0.65)', backdropFilter: 'blur(4px)' }}
          />
        )}
      </AnimatePresence>

      {/* ══════════════════════════════════════════════════════════════════════════
          SELL.DO DUAL-TIER SIDEBAR ARCHITECTURE
          Tier 1: Left Icon Rail (70px)
          Tier 2: Slide-Out Submenu Drawer Panel (210px) -> Total 280px
          ══════════════════════════════════════════════════════════════════════════ */}
      <aside
        id="enterprise-crm-sidebar"
        className={[
          'fixed top-0 left-0 z-40 h-screen flex',
          'transition-[transform] duration-300 ease-in-out',
          isSidebarOpen ? 'translate-x-0 pointer-events-auto' : '-translate-x-full pointer-events-none md:translate-x-0 md:pointer-events-auto',
        ].join(' ')}
      >
        {/* ── TIER 1: PRIMARY ICON RAIL (70px) ── */}
        <div
          className="w-[70px] shrink-0 h-full flex flex-col justify-between border-r border-white/5 z-20 backdrop-blur-2xl"
          style={{ background: 'linear-gradient(180deg, rgba(9, 12, 18, 0.92) 0%, rgba(6, 8, 13, 0.97) 100%)' }}
        >
          {/* Top Logo */}
          <div className="flex flex-col items-center py-2.5 border-b border-slate-800/60">
            <button
              type="button"
              onClick={() => { setActiveGroupId('dashboard'); handleNavigate('dashboard'); }}
              className="relative w-11 h-11 rounded-xl flex items-center justify-center cursor-pointer transition-transform hover:scale-105 overflow-hidden bg-white p-1 shadow-md border border-white/80"
              title="GROWMORE CRM — Dashboard"
            >
              <img src="/gm-logo.png" alt="Growmore CRM Logo" className="w-full h-full object-contain" />
              <span className="absolute -bottom-0.5 -right-0.5 w-2.5 h-2.5 rounded-full bg-emerald-400 border-2 border-white sidebar-status-dot" />
            </button>
            <span className="text-[9px] font-black text-[#00AFD1] tracking-widest uppercase mt-1">GROWMORE</span>
          </div>

          {/* Module Icons Navigation */}
          <div className="flex-1 overflow-y-auto sidebar-scrollbar py-2 px-2 space-y-1">
            {visibleGroups.map(group => {
              const IconComp = group.icon;
              const isSelected = activeGroupId === group.id;
              const isHovered = hoveredGroupId === group.id;

              return (
                <div
                  key={group.id}
                  className="relative group/railitem"
                  onMouseEnter={() => {
                    if (isCollapsed) {
                      if (hoverTimeoutRef.current) clearTimeout(hoverTimeoutRef.current);
                      setHoveredGroupId(group.id);
                      setActiveGroupId(group.id);
                    }
                  }}
                  onMouseLeave={() => {
                    if (isCollapsed) {
                      hoverTimeoutRef.current = setTimeout(() => setHoveredGroupId(null), 200);
                    }
                  }}
                >
                  <button
                    type="button"
                    onClick={() => {
                      setActiveGroupId(group.id);
                      // In collapsed mode, don't expand - hover handles flyout
                    }}
                    className={`relative w-full h-11 rounded-xl flex items-center justify-center transition-all duration-200 cursor-pointer ${
                      isSelected
                        ? 'bg-[#00AFD1]/15 text-[#00AFD1] shadow-[0_0_16px_rgba(0,175,209,0.2)]'
                        : 'text-slate-400 hover:text-slate-100 hover:bg-slate-800/60'
                    }`}
                    title={group.title}
                  >
                    {/* Selected Active Pill Bar */}
                    {isSelected && (
                      <span className="absolute left-0 top-1/2 -translate-y-1/2 w-1 h-5 rounded-r-full bg-[#00AFD1] shadow-[0_0_8px_#00AFD1]" />
                    )}

                    <IconComp className={`w-5 h-5 transition-transform group-hover/railitem:scale-110 ${isSelected ? 'text-[#00AFD1] drop-shadow-[0_0_6px_rgba(0,175,209,0.6)]' : ''}`} />

                    {/* Count / Badge Dot */}
                    {group.notificationCount !== undefined && group.notificationCount > 0 && (
                      <span className="absolute -top-0.5 -right-0.5 w-4 h-4 rounded-full bg-[#00AFD1] text-slate-950 font-black text-[9px] flex items-center justify-center shadow-[0_0_6px_#00AFD1]">
                        {group.notificationCount}
                      </span>
                    )}

                    {group.badge && group.notificationCount === undefined && (
                      <span className="absolute top-1 right-1 w-2 h-2 rounded-full bg-[#00AFD1] shadow-[0_0_4px_#00AFD1] sidebar-status-dot" />
                    )}
                  </button>

                  {/* Icon Rail Floating Tooltip (when collapsed) */}
                  {isCollapsed && (
                    <div className="sidebar-tooltip sidebar-glass-tooltip fixed left-[78px] z-[300] hidden group-hover/railitem:flex items-center gap-2 px-3 py-1.5 rounded-xl whitespace-nowrap pointer-events-none shadow-xl border border-slate-700/60 bg-slate-900/95 text-white" style={{ marginTop: '-36px' }}>
                      <span className="text-xs font-bold text-white">{group.title}</span>
                      {group.badge && (
                        <span className={`text-[9px] font-bold px-1.5 py-0.5 rounded border uppercase font-mono ${BADGE_STYLES[group.badge.variant ?? 'cyan']}`}>
                          {group.badge.text}
                        </span>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>

          {/* Rail Bottom Actions */}
          <div className="p-2 border-t border-slate-800/60 flex flex-col items-center gap-2">
            {onToggleCollapse && (
              <button
                type="button"
                onClick={onToggleCollapse}
                className="w-10 h-10 rounded-xl flex items-center justify-center text-slate-500 hover:text-slate-200 hover:bg-slate-800/60 transition-all cursor-pointer"
                title={`${isCollapsed ? 'Expand' : 'Collapse'} Sidebar (⌘B)`}
              >
                {isCollapsed ? <PanelLeftOpen className="w-4 h-4" /> : <PanelLeftClose className="w-4 h-4" />}
              </button>
            )}
          </div>
        </div>

        {/* ── TIER 2: SLIDE-OUT SUBMENU DRAWER PANEL (210px) ── */}
        <AnimatePresence mode="wait">
          {showSubDrawer && (
            <motion.div
              key={displayGroup.id}
              initial={{ width: 0, opacity: 0, x: -16 }}
              animate={{ width: isMobileScreen && typeof window !== 'undefined' ? Math.min(240, Math.max(180, window.innerWidth - 75)) : 240, opacity: 1, x: 0 }}
              exit={{ width: 0, opacity: 0, x: -16 }}
              transition={{ duration: 0.22, ease: [0.4, 0, 0.2, 1] }}
              className={`h-full flex flex-col border-r border-white/5 overflow-hidden shrink-0 z-10 backdrop-blur-2xl max-w-[calc(100vw-70px)] ${isCollapsed && hoveredGroupId !== null ? 'fixed left-[70px] top-0 z-[60]' : ''}`}
              style={{
                background: 'linear-gradient(180deg, rgba(13, 17, 23, 0.90) 0%, rgba(10, 13, 20, 0.96) 100%)',
                boxShadow: '10px 0 35px rgba(0,0,0,0.45)',
              }}
              onMouseEnter={() => {
                if (isCollapsed && hoveredGroupId) {
                  if (hoverTimeoutRef.current) clearTimeout(hoverTimeoutRef.current);
                }
              }}
              onMouseLeave={() => {
                if (isCollapsed) {
                  hoverTimeoutRef.current = setTimeout(() => setHoveredGroupId(null), 200);
                }
              }}
            >
              {/* Drawer Top Header — Active Module Title */}
              <div className="shrink-0 px-3.5 py-3 border-b border-slate-800/60 flex items-center justify-between min-h-[60px]"
                style={{ background: 'linear-gradient(135deg, #080B10 0%, #0D1117 100%)' }}
              >
                <div className="truncate min-w-0">
                  <span className="text-[11px] font-black uppercase tracking-widest text-[#00AFD1] flex items-center gap-1.5 truncate">
                    {displayGroup.id === 'tasks' && !isManagerOrAdmin ? 'TO DO LIST' : displayGroup.title}
                  </span>
                  <p className="text-[9px] text-slate-500 font-mono mt-0.5 truncate">
                    Growmore Enterprise
                  </p>
                </div>

                <div className="flex items-center gap-1.5 shrink-0">
                  {displayGroup.badge && (
                    <span className={`text-[9px] font-bold px-1.5 py-0.5 rounded-md border uppercase font-mono shrink-0 ${BADGE_STYLES[displayGroup.badge.variant ?? 'cyan']}`}>
                      {displayGroup.badge.text}
                    </span>
                  )}
                  {/* Mobile Direct Close Button */}
                  <button
                    type="button"
                    onClick={() => setIsSidebarOpen(false)}
                    className="md:hidden p-1 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition-colors cursor-pointer"
                    title="Close Navigation"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              </div>

              {/* Quick Find Search Box inside Menu */}
              <div className="px-3 py-2 border-b border-slate-800/40">
                <div className="relative flex items-center">
                  <Search className="absolute left-2.5 w-3 h-3 text-slate-500 pointer-events-none" />
                  <input
                    type="text"
                    value={quickFind}
                    onChange={e => setQuickFind(e.target.value)}
                    placeholder="Quick Find..."
                    style={{ color: '#f1f5f9', WebkitTextFillColor: '#f1f5f9', caretColor: '#00AFD1' }}
                    className="w-full pl-7 pr-2 py-1.5 rounded-lg bg-slate-800/60 border border-slate-700/50 text-[11px] text-slate-200 placeholder-slate-500 focus:outline-none focus:border-[#00AFD1]/50 transition-all sidebar-search-input"
                  />
                  {quickFind && (
                    <button type="button" onClick={() => setQuickFind('')} className="absolute right-2 text-slate-500 hover:text-white">
                      <X className="w-3 h-3" />
                    </button>
                  )}
                </div>
              </div>

              {/* Drawer Submenu Navigation List */}
              <div className="flex-1 overflow-y-auto sidebar-scrollbar px-2.5 py-2 space-y-0.5">
                  {filteredModuleItems.map(item => {
                    if (item.isHeader && item.children) {
                      return (
                        <NestedHeaderSection
                          key={item.id}
                          headerItem={item}
                          currentView={currentView}
                          currentSearch={currentSearch}
                          onNavigate={handleNavigate}
                          userRole={currentUser.role}
                          searchQuery={quickFind}
                          favorites={favorites}
                          onToggleFavorite={handleToggleFavorite}
                          currentUser={currentUser}
                        />
                      );
                    }
                    return (
                      <SidebarItem
                        key={item.id}
                        item={item}
                        currentView={currentView}
                        currentSearch={currentSearch}
                        onNavigate={handleNavigate}
                        userRole={currentUser.role}
                        isCollapsed={false}
                        isFavorite={favorites.includes(item.id)}
                        onToggleFavorite={handleToggleFavorite}
                      />
                    );
                  })}

                {/* ── BRANCH TEAMS & SWITCH ID SECTION (Visible ONLY to Branch Head & Admin) ── */}
                {displayGroup.id === 'branch_targets' && isBranchHeadOrAdmin && (
                  <div className="mt-3 pt-3 border-t border-slate-800/80 space-y-1.5 animate-in fade-in duration-200">
                    <div className="flex items-center justify-between px-2.5 py-1">
                      <span className="text-[10px] font-black uppercase tracking-wider text-[#00AFD1] flex items-center gap-1.5 truncate">
                        <Users className="w-3.5 h-3.5 text-[#00AFD1] shrink-0" />
                        <span>{currentBranchName} Teams ({filteredBranchTeamMembers.length})</span>
                      </span>
                      <span className="text-[9px] font-mono text-slate-400 bg-slate-800/80 px-1.5 py-0.5 rounded border border-slate-700/60 shrink-0">
                        Switch ID
                      </span>
                    </div>

                    <div className="space-y-1">
                      {filteredBranchTeamMembers.map(member => {
                        const isCurrent = currentUser.id === member.id;
                        const isHead = (member.name || '').toLowerCase().includes('pooja') ||
                          (member.name || '').toLowerCase().includes('shubham') ||
                          (member.name || '').toLowerCase().includes('arvind') ||
                          (member.name || '').toLowerCase().includes('nandani') ||
                          (member.designation || '').toLowerCase().includes('head') ||
                          (member.designation || '').toLowerCase().includes('manager');

                        return (
                          <div
                            key={member.id}
                            className={`group relative flex items-center justify-between p-2 rounded-xl transition-all duration-150 border ${
                              isCurrent
                                ? 'bg-[#00AFD1]/15 border-[#00AFD1]/40 shadow-[0_0_12px_rgba(0,175,209,0.15)]'
                                : 'bg-slate-800/30 hover:bg-slate-800/70 border-slate-700/40 hover:border-slate-600/60'
                            }`}
                          >
                            <div className="flex items-center gap-2 min-w-0 flex-1">
                              <div className={`w-6 h-6 rounded-lg text-[9px] font-black flex items-center justify-center shrink-0 ${
                                isHead ? 'bg-purple-600 text-white shadow-xs' : 'bg-[#00AFD1] text-white shadow-xs'
                              }`}>
                                {getMemberInitials(member.name)}
                              </div>
                              <div className="min-w-0 flex-1">
                                <div className="flex items-center gap-1">
                                  <p className="text-[11.5px] font-bold text-slate-200 group-hover:text-white truncate">
                                    {member.name}
                                  </p>
                                  {isHead && (
                                    <span className="text-[8.5px] font-black uppercase px-1 py-0.2 rounded bg-purple-500/20 text-purple-300 border border-purple-500/30 shrink-0">
                                      Head
                                    </span>
                                  )}
                                </div>
                                <p className="text-[9.5px] text-slate-400 truncate">
                                  {member.designation || member.role}
                                </p>
                              </div>
                            </div>

                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                onUserChange(member.id);
                              }}
                              className={`shrink-0 ml-1.5 px-2 py-1 rounded-lg text-[9.5px] font-bold flex items-center gap-1 transition-all cursor-pointer active:scale-95 ${
                                isCurrent
                                  ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/30 pointer-events-none'
                                  : 'bg-[#00AFD1]/15 hover:bg-[#00AFD1] text-[#00AFD1] hover:text-slate-950 border border-[#00AFD1]/30 hover:border-[#00AFD1]'
                              }`}
                              title={isCurrent ? 'Current Active User Account' : `Switch to ${member.name}'s ID & Account`}
                            >
                              <ArrowRightLeft className="w-2.5 h-2.5" />
                              <span>{isCurrent ? 'Active' : 'Switch'}</span>
                            </button>
                          </div>
                        );
                      })}

                      {filteredBranchTeamMembers.length === 0 && (
                        <p className="text-[10px] text-slate-500 text-center py-2 italic">
                          No team members found
                        </p>
                      )}
                    </div>
                  </div>
                )}

                {filteredModuleItems.length === 0 && displayGroup.id !== 'branch_targets' && (
                  <div className="py-8 text-center">
                    <p className="text-[11px] text-slate-500">No menus found</p>
                  </div>
                )}
              </div>

              {/* Drawer Footer — Persona Switcher */}
              <SidebarFooter
                currentUser={currentUser}
                allStaff={allStaff}
                onUserChange={onUserChange}
                isCollapsed={false}
                themeMode={themeMode}
                onToggleTheme={onToggleTheme}
                onViewChange={handleNavigate}
                isImpersonating={isImpersonating}
                onSwitchBackToAdmin={onSwitchBackToAdmin}
              />
            </motion.div>
          )}
        </AnimatePresence>
      </aside>
    </>
  );
}
