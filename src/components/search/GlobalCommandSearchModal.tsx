import React, { useState, useEffect, useMemo, useRef } from 'react';
import { 
  Search, 
  X, 
  User, 
  Phone, 
  Calendar, 
  ArrowRight, 
  Sparkles, 
  Command, 
  CornerDownLeft, 
  Tag, 
  Clock, 
  ExternalLink,
  ChevronRight,
  Filter,
  Layers,
  LayoutDashboard,
  CheckCircle2
} from 'lucide-react';
import { Lead, Staff } from '../../types';
import { ENTERPRISE_SIDEBAR_GROUPS, MenuItem } from '../Sidebar/sidebarData';
import { formatDate, formatINR } from '../../utils/formatUtils';
import { canAccessModule } from '../../auth/permissionService';

interface GlobalCommandSearchModalProps {
  isOpen: boolean;
  onClose: () => void;
  leads: Lead[];
  onSelectLead: (lead: Lead) => void;
  onNavigate: (route: string) => void;
  currentUser: Staff;
}

interface FlattenedMenuItem {
  id: string;
  label: string;
  groupTitle: string;
  route: string;
  icon?: any;
  badge?: string;
}

export const GlobalCommandSearchModal: React.FC<GlobalCommandSearchModalProps> = ({
  isOpen,
  onClose,
  leads = [],
  onSelectLead,
  onNavigate,
  currentUser
}) => {
  const [query, setQuery] = useState('');
  const [activeTab, setActiveTab] = useState<'all' | 'leads' | 'menus'>('all');
  const [selectedIndex, setSelectedIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLDivElement>(null);

  // Focus input automatically whenever modal opens
  useEffect(() => {
    if (isOpen) {
      if (typeof document !== 'undefined' && document.activeElement && document.activeElement !== document.body) {
        (document.activeElement as HTMLElement)?.blur?.();
      }
      setQuery('');
      setSelectedIndex(0);
      setActiveTab('all');
      requestAnimationFrame(() => {
        inputRef.current?.focus();
        inputRef.current?.select();
      });
    }
  }, [isOpen]);

  // Flatten all enterprise menus that this user is authorized to view
  const authorizedMenus = useMemo(() => {
    const list: FlattenedMenuItem[] = [];
    const userRole = currentUser?.role || 'Sales Executive';

    ENTERPRISE_SIDEBAR_GROUPS.forEach(group => {
      // Check group roles
      if (group.roles && !group.roles.includes(userRole as any)) {
        return;
      }

      group.items.forEach(item => {
        if (item.roles && !item.roles.includes(userRole as any)) {
          return;
        }

        list.push({
          id: item.id,
          label: item.label,
          groupTitle: group.title,
          route: item.route,
          icon: item.icon,
          badge: item.badge?.text
        });

        // Sub items if any
        if (item.children && Array.isArray(item.children)) {
          item.children.forEach(sub => {
            if (sub.roles && !sub.roles.includes(userRole as any)) {
              return;
            }
            list.push({
              id: sub.id,
              label: `${item.label} › ${sub.label}`,
              groupTitle: group.title,
              route: sub.route,
              icon: sub.icon || item.icon,
              badge: sub.badge?.text
            });
          });
        }
      });
    });

    return list;
  }, [currentUser]);

  // Filtered Leads across ALL dates (no date restriction)
  const matchingLeads = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) {
      // If empty query, show top 6 recent leads as quick suggestions
      return leads.slice(0, 6);
    }

    const qDigits = q.replace(/\D/g, '');

    return leads.filter(lead => {
      if (!lead) return false;
      const name = (lead.name || '').toLowerCase();
      const phone = (lead.phone || '').toLowerCase();
      const phoneDigits = (lead.phone || '').replace(/\D/g, '');
      const id = (lead.id || '').toLowerCase();
      const displayId = ((lead as any).displayId || '').toLowerCase();
      const project = (lead.projectInterested || (lead as any).property || '').toLowerCase();
      const email = (lead.email || '').toLowerCase();
      const location = ((lead as any).location || (lead as any).city || '').toLowerCase();
      const status = (lead.status || '').toLowerCase();

      // Check name match
      if (name.includes(q)) return true;

      // Check phone match (raw or digits)
      if (phone.includes(q)) return true;
      if (qDigits && qDigits.length >= 3 && phoneDigits.includes(qDigits)) return true;

      // Check ID match
      if (id.includes(q) || displayId.includes(q) || `#${displayId}`.includes(q) || `#${id}`.includes(q)) return true;
      if (q.startsWith('#') && (id.includes(q.slice(1)) || displayId.includes(q.slice(1)))) return true;

      // Check project / email / location / status
      if (project.includes(q)) return true;
      if (email.includes(q)) return true;
      if (location.includes(q)) return true;
      if (status.includes(q)) return true;

      return false;
    }).slice(0, 40); // Cap at 40 for optimal performance
  }, [leads, query]);

  // Filtered Menus
  const matchingMenus = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) {
      // Suggest top common pages when query is empty
      const quickSuggestions = ['dashboard', 'leads', 'bookings', 'branches/targets', 'settings/employee-targets', 'reports/all', 'settings/company'];
      return authorizedMenus.filter(m => quickSuggestions.includes(m.route)).slice(0, 6);
    }

    return authorizedMenus.filter(item => {
      const label = item.label.toLowerCase();
      const group = item.groupTitle.toLowerCase();
      const route = item.route.toLowerCase();
      return label.includes(q) || group.includes(q) || route.includes(q);
    }).slice(0, 15);
  }, [authorizedMenus, query]);

  // Combined Results list based on active tab
  const combinedResults = useMemo(() => {
    if (activeTab === 'leads') {
      return matchingLeads.map(l => ({ type: 'lead' as const, data: l }));
    }
    if (activeTab === 'menus') {
      return matchingMenus.map(m => ({ type: 'menu' as const, data: m }));
    }
    // 'all' tab: Menus first if few, then leads
    return [
      ...matchingMenus.slice(0, 4).map(m => ({ type: 'menu' as const, data: m })),
      ...matchingLeads.map(l => ({ type: 'lead' as const, data: l }))
    ];
  }, [activeTab, matchingLeads, matchingMenus]);

  // Reset selected index when combinedResults changes
  useEffect(() => {
    setSelectedIndex(0);
  }, [combinedResults.length, activeTab]);

  // Keyboard navigation
  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setSelectedIndex(prev => (prev < combinedResults.length - 1 ? prev + 1 : 0));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setSelectedIndex(prev => (prev > 0 ? prev - 1 : combinedResults.length - 1));
    } else if (e.key === 'Enter') {
      e.preventDefault();
      const selected = combinedResults[selectedIndex];
      if (selected) {
        if (selected.type === 'lead') {
          onSelectLead(selected.data);
          onClose();
        } else {
          onNavigate(selected.data.route);
          onClose();
        }
      }
    } else if (e.key === 'Escape') {
      e.preventDefault();
      onClose();
    }
  };

  // Scroll active item into view
  useEffect(() => {
    if (!listRef.current) return;
    const activeEl = listRef.current.querySelector(`[data-search-index="${selectedIndex}"]`);
    if (activeEl) {
      activeEl.scrollIntoView({ block: 'nearest' });
    }
  }, [selectedIndex]);

  if (!isOpen) return null;

  return (
    <div 
      className="fixed inset-0 z-[99999] flex items-start justify-center pt-12 sm:pt-20 p-3 sm:p-4 bg-slate-950/80 backdrop-blur-md animate-in fade-in duration-150 font-sans"
      onClick={onClose}
    >
      <div 
        className="w-full max-w-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-2xl overflow-hidden flex flex-col text-slate-900 dark:text-slate-100 max-h-[85vh] animate-in zoom-in-95 duration-150"
        onClick={(e) => e.stopPropagation()}
        onKeyDown={handleKeyDown}
      >
        {/* Search Header Input */}
        <div className="relative flex items-center px-4 py-3.5 border-b border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-950/50">
          <Search className="w-5 h-5 text-[#00AFD1] shrink-0" />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => {
              e.stopPropagation();
              setQuery(e.target.value);
            }}
            onKeyDown={(e) => {
              e.stopPropagation();
              handleKeyDown(e);
            }}
            onKeyUp={(e) => e.stopPropagation()}
            onKeyPress={(e) => e.stopPropagation()}
            placeholder="Search leads across all dates by name, phone, or ID, or jump to menus..."
            className="w-full px-3 py-1 bg-transparent text-sm sm:text-base font-semibold text-slate-900 dark:text-white placeholder-slate-400 focus:outline-none"
          />
          {query ? (
            <button
              type="button"
              onClick={() => {
                setQuery('');
                inputRef.current?.focus();
              }}
              className="p-1 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 rounded-lg cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          ) : (
            <span className="flex items-center gap-1 text-[11px] font-mono px-2 py-0.5 rounded bg-slate-200/80 dark:bg-slate-800 text-slate-600 dark:text-slate-400 border border-slate-300 dark:border-slate-700 font-bold shrink-0">
              ESC to exit
            </span>
          )}
        </div>

        {/* Filter Tabs & Quick Badge */}
        <div className="flex items-center justify-between px-4 py-2 border-b border-slate-100 dark:border-slate-800/80 bg-white dark:bg-slate-900 text-xs">
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => setActiveTab('all')}
              className={`px-3 py-1 rounded-lg font-bold transition-colors cursor-pointer ${
                activeTab === 'all'
                  ? 'bg-[#00AFD1] text-white shadow-2xs'
                  : 'text-slate-500 hover:text-slate-800 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800'
              }`}
            >
              All Results ({matchingLeads.length + matchingMenus.length})
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('leads')}
              className={`px-3 py-1 rounded-lg font-bold transition-colors cursor-pointer flex items-center gap-1 ${
                activeTab === 'leads'
                  ? 'bg-[#00AFD1] text-white shadow-2xs'
                  : 'text-slate-500 hover:text-slate-800 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800'
              }`}
            >
              <User className="w-3 h-3" />
              <span>Leads ({matchingLeads.length})</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('menus')}
              className={`px-3 py-1 rounded-lg font-bold transition-colors cursor-pointer flex items-center gap-1 ${
                activeTab === 'menus'
                  ? 'bg-[#00AFD1] text-white shadow-2xs'
                  : 'text-slate-500 hover:text-slate-800 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800'
              }`}
            >
              <LayoutDashboard className="w-3 h-3" />
              <span>Menus ({matchingMenus.length})</span>
            </button>
          </div>

          <span className="text-[11px] text-emerald-600 dark:text-emerald-400 font-semibold hidden sm:flex items-center gap-1">
            <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
            Full Database (All Dates)
          </span>
        </div>

        {/* Results List */}
        <div ref={listRef} className="flex-1 overflow-y-auto p-2 space-y-1 max-h-[58vh] divide-y divide-slate-100 dark:divide-slate-800/60">
          {combinedResults.length === 0 ? (
            <div className="py-12 px-4 text-center space-y-2">
              <Search className="w-8 h-8 text-slate-300 dark:text-slate-600 mx-auto" />
              <p className="text-sm font-bold text-slate-700 dark:text-slate-300">
                No matching leads or menus found
              </p>
              <p className="text-xs text-slate-400 max-w-sm mx-auto">
                We searched across all historical lead dates by name, phone number, and ID. Try searching for a customer phone number (e.g. 9820) or section name.
              </p>
            </div>
          ) : (
            combinedResults.map((item, idx) => {
              const isSelected = idx === selectedIndex;

              if (item.type === 'menu') {
                const menu = item.data as FlattenedMenuItem;
                const IconComp = menu.icon || LayoutDashboard;

                return (
                  <div
                    key={`menu_${menu.id}_${idx}`}
                    data-search-index={idx}
                    onClick={() => {
                      onNavigate(menu.route);
                      onClose();
                    }}
                    onMouseEnter={() => setSelectedIndex(idx)}
                    className={`pt-1 first:pt-0 p-2.5 rounded-xl flex items-center justify-between gap-3 cursor-pointer transition-all ${
                      isSelected
                        ? 'bg-indigo-50 dark:bg-indigo-950/40 border border-indigo-200 dark:border-indigo-800 text-indigo-950 dark:text-indigo-200'
                        : 'hover:bg-slate-50 dark:hover:bg-slate-800/50 text-slate-700 dark:text-slate-200'
                    }`}
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <div className={`p-2 rounded-xl shrink-0 ${
                        isSelected
                          ? 'bg-indigo-600 text-white shadow-xs'
                          : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
                      }`}>
                        <IconComp className="w-4 h-4" />
                      </div>
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <span className="text-[10px] uppercase font-bold text-slate-400 dark:text-slate-500 tracking-wider">
                            {menu.groupTitle}
                          </span>
                          {menu.badge && (
                            <span className="text-[9px] font-black px-1.5 py-0.2 rounded bg-indigo-500/15 text-indigo-500">
                              {menu.badge}
                            </span>
                          )}
                        </div>
                        <h4 className="text-xs font-bold truncate mt-0.5">{menu.label}</h4>
                      </div>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      <span className="text-[11px] font-mono text-slate-400 hidden sm:inline">
                        ?view={menu.route}
                      </span>
                      <CornerDownLeft className={`w-3.5 h-3.5 ${isSelected ? 'text-indigo-600 dark:text-indigo-400' : 'text-slate-400'}`} />
                    </div>
                  </div>
                );
              }

              // Lead Result Card
              const lead = item.data as Lead;
              const displayId = (lead as any).displayId || lead.id;

              return (
                <div
                  key={`lead_${lead.id}_${idx}`}
                  data-search-index={idx}
                  onClick={() => {
                    onSelectLead(lead);
                    onClose();
                  }}
                  onMouseEnter={() => setSelectedIndex(idx)}
                  className={`pt-1 first:pt-0 p-3 rounded-xl cursor-pointer transition-all ${
                    isSelected
                      ? 'bg-cyan-50 dark:bg-cyan-950/40 border border-cyan-200 dark:border-cyan-800 text-slate-900 dark:text-white'
                      : 'hover:bg-slate-50 dark:hover:bg-slate-800/50 text-slate-800 dark:text-slate-200'
                  }`}
                >
                  <div className="flex items-start justify-between gap-3">
                    {/* Left: Avatar + Details */}
                    <div className="flex items-start gap-3 min-w-0">
                      <div className={`w-9 h-9 rounded-xl flex items-center justify-center font-black text-xs shrink-0 mt-0.5 ${
                        lead.status === 'Booked' 
                          ? 'bg-emerald-500 text-white'
                          : String(lead.status || '').toLowerCase().includes('visit')
                          ? 'bg-purple-600 text-white'
                          : 'bg-gradient-to-br from-[#00AFD1] to-teal-600 text-white shadow-2xs'
                      }`}>
                        {(lead.name || 'L').charAt(0).toUpperCase()}
                      </div>

                      <div className="min-w-0 space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <h4 className="text-xs sm:text-sm font-extrabold text-slate-900 dark:text-white truncate">
                            {lead.name || 'Unnamed Lead'}
                          </h4>
                          <span className="px-1.5 py-0.5 rounded text-[10px] font-mono font-bold bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-700">
                            ID: {displayId}
                          </span>
                          <span className={`px-2 py-0.5 rounded-full text-[10px] font-black uppercase ${
                            lead.status === 'Booked'
                              ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20'
                              : lead.status === 'Lost'
                              ? 'bg-rose-500/15 text-rose-600 dark:text-rose-400'
                              : 'bg-cyan-500/15 text-[#00AFD1]'
                          }`}>
                            {lead.status || 'New'}
                          </span>
                        </div>

                        {/* Phone & Project Details */}
                        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-slate-500 dark:text-slate-400">
                          <span className="flex items-center gap-1 font-semibold text-slate-700 dark:text-slate-300">
                            <Phone className="w-3 h-3 text-[#00AFD1]" />
                            {lead.phone || 'No phone'}
                          </span>
                          {lead.projectInterested && (
                            <span>
                              &bull; <strong className="text-slate-700 dark:text-slate-200">{lead.projectInterested}</strong>
                            </span>
                          )}
                          {lead.budget && (
                            <span className="font-mono text-emerald-600 dark:text-emerald-400 font-bold">
                              &bull; {formatINR(lead.budget)}
                            </span>
                          )}
                          {lead.assignedTo && (
                            <span className="text-[10px] text-slate-400">
                              &bull; Assigned: {lead.assignedTo}
                            </span>
                          )}
                        </div>
                      </div>
                    </div>

                    {/* Right: Date & Select action */}
                    <div className="flex flex-col items-end gap-1 shrink-0 text-right">
                      <span className="text-[10px] text-slate-400 flex items-center gap-1">
                        <Clock className="w-3 h-3" />
                        {lead.createdDate ? formatDate(lead.createdDate, { dateOnly: true }) : 'Historical'}
                      </span>
                      <span className="inline-flex items-center gap-1 text-[11px] font-bold text-[#00AFD1]">
                        <span>Open Profile</span>
                        <ArrowRight className="w-3 h-3" />
                      </span>
                    </div>
                  </div>
                </div>
              );
            })
          )}
        </div>

        {/* Modal Footer Keyboard Guide */}
        <div className="px-4 py-2.5 border-t border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/70 text-[11px] text-slate-500 dark:text-slate-400 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-3">
            <span className="flex items-center gap-1">
              <span className="font-mono bg-slate-200 dark:bg-slate-800 px-1 rounded text-[10px]">↑</span>
              <span className="font-mono bg-slate-200 dark:bg-slate-800 px-1 rounded text-[10px]">↓</span> to navigate
            </span>
            <span className="flex items-center gap-1">
              <span className="font-mono bg-slate-200 dark:bg-slate-800 px-1 rounded text-[10px]">↵ Enter</span> to select
            </span>
            <span className="flex items-center gap-1">
              <span className="font-mono bg-slate-200 dark:bg-slate-800 px-1 rounded text-[10px]">Esc</span> to close
            </span>
          </div>

          <span className="font-medium text-slate-400">
            Searches all leads across all dates
          </span>
        </div>
      </div>
    </div>
  );
};
