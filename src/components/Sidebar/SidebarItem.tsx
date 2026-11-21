import React, { useState, useRef, useEffect } from 'react';
import { MenuItem } from './sidebarData';
import { UserRole } from '../../types';
import { Star, CircleDot } from 'lucide-react';

export function isMenuItemActive(
  item: MenuItem,
  currentView: string,
  currentSearch?: string
): boolean {
  const cView = (currentView || '').trim();
  const itemRoute = (item.route || '').trim();
  const itemId = item.id || '';

  if (!itemRoute && !itemId) return false;

  const searchStr = currentSearch !== undefined ? currentSearch : (typeof window !== 'undefined' ? window.location.search : '');
  const currentParams = new URLSearchParams(searchStr);
  const currentStage = (currentParams.get('stage') || currentParams.get('status') || '').toLowerCase().trim();
  const currentSubView = (currentParams.get('subView') || '').toLowerCase().trim();
  const currentViewBase = cView.split(/[?&]/)[0].toLowerCase().trim();

  // 1. If itemRoute contains query parameters (e.g. 'leads?stage=New%20Lead' or 'leads&subView=branch_staff')
  const hasQuery = itemRoute.includes('?') || itemRoute.includes('&');
  if (hasQuery) {
    const itemQueryStr = itemRoute.includes('?')
      ? itemRoute.slice(itemRoute.indexOf('?') + 1)
      : itemRoute.slice(itemRoute.indexOf('&') + 1);
    const itemParams = new URLSearchParams(itemQueryStr);
    const itemBase = itemRoute.split(/[?&]/)[0].toLowerCase().trim();

    // Base route must match (e.g. 'leads')
    if (currentViewBase !== itemBase) {
      return false;
    }

    // Check specific 'stage' query parameter
    const itemStage = (itemParams.get('stage') || itemParams.get('status') || '').toLowerCase().trim();
    if (itemStage) {
      return currentStage === itemStage;
    }

    // Check specific 'subView' query parameter
    const itemSubView = (itemParams.get('subView') || '').toLowerCase().trim();
    if (itemSubView) {
      return currentSubView === itemSubView;
    }

    // Generic parameter check for other custom queries
    let allMatch = true;
    itemParams.forEach((val, key) => {
      const curVal = currentParams.get(key);
      if (!curVal || curVal.toLowerCase().trim() !== val.toLowerCase().trim()) {
        allMatch = false;
      }
    });
    return allMatch;
  }

  // 2. If item is "All Leads" (route: 'leads')
  if (itemRoute === 'leads' || itemId === 'all_leads') {
    // Should ONLY be active if on leads view and NO stage or subView is specified
    return (
      (currentViewBase === 'leads' || cView === 'leads') &&
      !currentStage &&
      !currentSubView &&
      !cView.includes('/') // not 'leads/import', 'leads/duplicate', etc.
    );
  }

  // 3. Campaign routes
  if (itemRoute === 'superadmin/active-campaigns' || itemRoute === 'active-campaigns') {
    return currentViewBase === 'superadmin/active-campaigns' || currentViewBase === 'active-campaigns';
  }

  // 4. Exact match on route or id
  if (cView === itemRoute || cView === itemId) {
    return true;
  }

  // 5. Hierarchical sub-path match (e.g. currentView is 'reports/revenue/deep' matching 'reports/revenue')
  if (itemRoute && cView.startsWith(itemRoute + '/')) {
    return true;
  }

  return false;
}

interface SidebarItemProps {
  item: MenuItem;
  currentView: string;
  currentSearch?: string;
  onNavigate: (route: string) => void;
  userRole: UserRole;
  isCollapsed: boolean;
  isFavorite?: boolean;
  onToggleFavorite?: (itemId: string) => void;
  depth?: number;
}

// Badge color map
const BADGE_STYLES: Record<string, string> = {
  emerald: 'bg-emerald-500/15 text-emerald-400 border-emerald-500/25 shadow-[0_0_8px_rgba(52,211,153,0.15)]',
  amber:   'bg-amber-500/15   text-amber-400   border-amber-500/25   shadow-[0_0_8px_rgba(251,191,36,0.15)]',
  rose:    'bg-rose-500/15    text-rose-400    border-rose-500/25    shadow-[0_0_8px_rgba(251,113,133,0.15)]',
  purple:  'bg-purple-500/15  text-purple-400  border-purple-500/25  shadow-[0_0_8px_rgba(192,132,252,0.15)]',
  indigo:  'bg-indigo-500/15  text-indigo-400  border-indigo-500/25  shadow-[0_0_8px_rgba(129,140,248,0.15)]',
  cyan:    'bg-[#00AFD1]/12   text-[#00AFD1]   border-[#00AFD1]/25   shadow-[0_0_8px_rgba(0,175,209,0.15)]',
};

function getBadgeStyle(variant?: string) {
  return BADGE_STYLES[variant ?? 'cyan'] ?? BADGE_STYLES.cyan;
}

export default function SidebarItem({
  item,
  currentView,
  currentSearch,
  onNavigate,
  userRole,
  isCollapsed,
  isFavorite = false,
  onToggleFavorite,
  depth = 0,
}: SidebarItemProps) {
  const [showTooltip, setShowTooltip] = useState(false);
  const [tooltipY, setTooltipY] = useState(0);
  const buttonRef = useRef<HTMLButtonElement>(null);

  // Role permission guard
  if (item.roles && !item.roles.includes(userRole)) return null;

  // Active state — precisely computed so only the active tab is selected
  const isActive = isMenuItemActive(item, currentView, currentSearch);

  const IconComponent = item.icon || CircleDot;

  const handleMouseEnter = () => {
    if (isCollapsed && buttonRef.current) {
      const rect = buttonRef.current.getBoundingClientRect();
      setTooltipY(rect.top + rect.height / 2);
    }
    setShowTooltip(true);
  };

  return (
    <div className="relative group">
      <button
        ref={buttonRef}
        type="button"
        onClick={() => onNavigate(item.route || item.id)}
        onMouseEnter={handleMouseEnter}
        onMouseLeave={() => setShowTooltip(false)}
        className={[
          'w-full flex items-center transition-all duration-150 ease-out cursor-pointer select-none',
          // collapsed vs expanded layout
          isCollapsed
            ? 'justify-center px-0 py-2.5 mx-auto rounded-xl'
            : depth > 0
              ? 'justify-between pl-3 pr-2 py-1.5 rounded-lg text-[11.5px]'
              : 'justify-between px-2.5 py-2 rounded-xl text-xs',
          // active vs default states
          isActive
            ? 'bg-slate-800 text-[#00AFD1] font-bold border-l-2 border-[#00AFD1] shadow-xs'
            : 'text-slate-400 hover:text-slate-100 hover:bg-slate-800/30 border-l-2 border-transparent',
        ].join(' ')}
        title={item.label}
      >
        {/* LEFT: Icon + Label */}
        <div className={`flex items-center min-w-0 flex-1 ${isCollapsed ? 'justify-center' : 'gap-2'}`}>
          {/* Active indicator dot (only for top-level non-collapsed items) */}
          {isActive && !isCollapsed && depth === 0 && (
            <span className="absolute left-0 top-1/2 -translate-y-1/2 w-0.5 h-4 rounded-r-full bg-[#00AFD1] shadow-[0_0_8px_#00AFD1]" />
          )}

          <div className="relative shrink-0">
            <IconComponent
              className={[
                'transition-all duration-200',
                isCollapsed ? 'w-[18px] h-[18px]' : depth > 0 ? 'w-3.5 h-3.5' : 'w-4 h-4',
                isActive
                  ? 'text-[#00AFD1] sidebar-item-active-icon'
                  : 'text-slate-500 group-hover:text-[#00AFD1]/80 group-hover:scale-105',
              ].join(' ')}
            />
            {/* Collapsed active dot */}
            {isActive && isCollapsed && (
              <span className="absolute -bottom-0.5 left-1/2 -translate-x-1/2 w-1 h-1 rounded-full bg-[#00AFD1] shadow-[0_0_4px_#00AFD1]" />
            )}
          </div>

          {!isCollapsed && (
            <span className={`truncate text-[11.5px] leading-tight tracking-[0.01em] pr-0.5 ${isActive ? 'font-bold text-white' : 'font-medium text-slate-400'}`}>
              {item.label}
            </span>
          )}
        </div>

        {/* RIGHT: badges + notification count + star */}
        {!isCollapsed && (
          <div className="flex items-center gap-1 shrink-0 ml-1">
            {item.badge && (
              <span
                className={`sidebar-badge text-[9px] font-bold px-1.5 py-[2px] rounded-md border uppercase tracking-wider font-mono leading-none ${getBadgeStyle(item.badge.variant)}`}
              >
                {item.badge.text}
              </span>
            )}
            {item.notificationCount !== undefined && item.notificationCount > 0 && (
              <span className="text-[9px] font-black px-1.5 py-[2px] rounded-full bg-[#00AFD1] text-slate-950 leading-none shadow-[0_0_6px_rgba(0,175,209,0.4)] min-w-[18px] text-center">
                {item.notificationCount > 99 ? '99+' : item.notificationCount}
              </span>
            )}
            {onToggleFavorite && (
              <span
                role="button"
                tabIndex={0}
                onClick={(e) => {
                  e.stopPropagation();
                  onToggleFavorite(item.id);
                }}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.stopPropagation();
                    onToggleFavorite(item.id);
                  }
                }}
                className="opacity-0 group-hover:opacity-100 p-0.5 rounded transition-all duration-150 hover:scale-110 cursor-pointer"
                title={isFavorite ? 'Unpin from Quick Access' : 'Pin to Quick Access'}
              >
                <Star
                  className={`w-3 h-3 transition-colors ${
                    isFavorite
                      ? 'fill-amber-400 text-amber-400 opacity-100'
                      : 'text-slate-600 hover:text-amber-400'
                  }`}
                />
              </span>
            )}
          </div>
        )}
      </button>

      {/* ─── Glassmorphism Floating Tooltip (collapsed mode only) ─── */}
      {isCollapsed && showTooltip && (
        <div
          className="sidebar-tooltip sidebar-glass-tooltip fixed left-[78px] z-[200] flex items-center gap-2 px-3 py-2 rounded-xl pointer-events-none whitespace-nowrap"
          style={{ top: tooltipY, transform: 'translateY(-50%)' }}
        >
          {/* Arrow nub */}
          <span className="absolute -left-[5px] top-1/2 -translate-y-1/2 w-2.5 h-2.5 rotate-45 bg-slate-900 border-l border-b border-[#00AFD1]/20" />
          <span className="text-xs font-semibold text-white">{item.label}</span>
          {item.badge && (
            <span
              className={`text-[9px] font-bold px-1.5 py-[2px] rounded-md border uppercase tracking-wider font-mono leading-none ${getBadgeStyle(item.badge.variant)}`}
            >
              {item.badge.text}
            </span>
          )}
          {item.notificationCount !== undefined && item.notificationCount > 0 && (
            <span className="text-[9px] font-black px-1.5 py-[2px] rounded-full bg-[#00AFD1] text-slate-950 leading-none min-w-[18px] text-center">
              {item.notificationCount}
            </span>
          )}
        </div>
      )}
    </div>
  );
}
