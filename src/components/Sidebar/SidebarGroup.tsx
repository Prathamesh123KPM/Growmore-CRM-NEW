import React, { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { MenuGroup, MenuItem } from './sidebarData';
import SidebarItem from './SidebarItem';
import { UserRole } from '../../types';
import { ChevronDown, ChevronRight, CircleDot } from 'lucide-react';

interface SidebarGroupProps {
  group: MenuGroup;
  currentView: string;
  onNavigate: (route: string) => void;
  userRole: UserRole;
  isCollapsed: boolean;
  searchQuery?: string;
  favorites: string[];
  onToggleFavorite: (itemId: string) => void;
}

// Badge variants for section headers
const SECTION_BADGE: Record<string, string> = {
  cyan:    'bg-[#00AFD1]/12 text-[#00AFD1] border-[#00AFD1]/25',
  emerald: 'bg-emerald-500/12 text-emerald-400 border-emerald-500/25',
  amber:   'bg-amber-500/12 text-amber-400 border-amber-500/25',
  rose:    'bg-rose-500/12 text-rose-400 border-rose-500/25',
  purple:  'bg-purple-500/12 text-purple-400 border-purple-500/25',
  indigo:  'bg-indigo-500/12 text-indigo-400 border-indigo-500/25',
};

function getBadgeStyle(variant?: string) {
  return SECTION_BADGE[variant ?? 'cyan'] ?? SECTION_BADGE.cyan;
}

export default function SidebarGroup({
  group,
  currentView,
  onNavigate,
  userRole,
  isCollapsed,
  searchQuery = '',
  favorites,
  onToggleFavorite,
}: SidebarGroupProps) {
  // Role guard
  if (group.roles && !group.roles.includes(userRole)) return null;

  // Recursive search filter
  const filterItems = (items: MenuItem[]): MenuItem[] => {
    if (!searchQuery.trim()) return items;
    const q = searchQuery.toLowerCase();
    return items.filter(item => {
      const matchLabel = item.label.toLowerCase().includes(q);
      const matchChildren = item.children?.some(c => c.label.toLowerCase().includes(q)) ?? false;
      return matchLabel || matchChildren;
    });
  };

  const visibleItems = filterItems(group.items);
  if (visibleItems.length === 0 && searchQuery.trim()) return null;

  // Determine if any child is active (for auto-expand and header highlight)
  const isChildActive = group.items.some(item => {
    const base = item.route.split('?')[0];
    if (base && (currentView === base || currentView.startsWith(base))) return true;
    return item.children?.some(child => {
      const cBase = child.route.split('?')[0];
      return cBase && (currentView === cBase || currentView.startsWith(cBase));
    }) ?? false;
  });

  const [isOpen, setIsOpen] = useState<boolean>(true);

  useEffect(() => {
    if (searchQuery.trim() || isChildActive) setIsOpen(true);
  }, [searchQuery, isChildActive]);

  const IconComponent = group.icon;

  // ─── COLLAPSED MODE: show group as icon-only button with tooltip ───
  if (isCollapsed) {
    return (
      <div className="mb-1 flex flex-col items-center">
        {/* Divider */}
        <div className="w-8 h-px bg-slate-800/70 my-1" />
        {/* Icon button */}
        <div className="relative group/ico">
          <button
            type="button"
            className={`flex items-center justify-center w-10 h-10 rounded-xl transition-all duration-200 cursor-pointer ${
              isChildActive
                ? 'bg-[#00AFD1]/12 text-[#00AFD1] shadow-[0_0_12px_rgba(0,175,209,0.15)]'
                : 'text-slate-500 hover:text-slate-200 hover:bg-white/[0.06]'
            }`}
            title={group.title}
          >
            <IconComponent className={`w-[18px] h-[18px] ${isChildActive ? 'drop-shadow-[0_0_6px_rgba(0,175,209,0.5)]' : ''}`} />
          </button>

          {/* Collapsed section tooltip */}
          <div className="sidebar-tooltip sidebar-glass-tooltip fixed left-[78px] z-[200] flex items-center gap-2 px-3 py-2 rounded-xl pointer-events-none whitespace-nowrap opacity-0 group-hover/ico:opacity-100 transition-opacity duration-150"
            style={{ top: 0, transform: 'translateY(-50%)' }}
          >
            <span className="absolute -left-[5px] top-1/2 -translate-y-1/2 w-2.5 h-2.5 rotate-45 bg-slate-900 border-l border-b border-[#00AFD1]/20" />
            <span className="text-xs font-semibold text-white">{group.title}</span>
            {group.badge && (
              <span className={`text-[9px] font-bold px-1.5 py-[2px] rounded-md border uppercase tracking-wider font-mono leading-none ${getBadgeStyle(group.badge.variant)}`}>
                {group.badge.text}
              </span>
            )}
          </div>
        </div>

        {/* Sub-items (collapsed, icon only) */}
        {visibleItems.map(item => {
          if (item.isHeader && item.children) {
            return item.children.map(child => (
              <SidebarItem
                key={child.id}
                item={child}
                currentView={currentView}
                onNavigate={onNavigate}
                userRole={userRole}
                isCollapsed={true}
                isFavorite={favorites.includes(child.id)}
                onToggleFavorite={onToggleFavorite}
              />
            ));
          }
          return (
            <SidebarItem
              key={item.id}
              item={item}
              currentView={currentView}
              onNavigate={onNavigate}
              userRole={userRole}
              isCollapsed={true}
              isFavorite={favorites.includes(item.id)}
              onToggleFavorite={onToggleFavorite}
            />
          );
        })}
      </div>
    );
  }

  // ─── EXPANDED MODE ───
  return (
    <div className="mb-1">
      {/* Section Divider + Label */}
      <div className="flex items-center gap-2 px-3 mb-1">
        <div className="sidebar-section-divider flex-1" />
      </div>

      <button
        type="button"
        onClick={() => setIsOpen(!isOpen)}
        className={`w-full flex items-center justify-between px-3 py-[7px] rounded-xl cursor-pointer transition-all duration-200 select-none group/header ${
          isChildActive
            ? 'text-[#00AFD1]'
            : 'text-slate-500 hover:text-slate-300'
        }`}
      >
        <div className="flex items-center gap-2 min-w-0">
          <IconComponent
            className={`shrink-0 transition-all duration-200 ${
              isChildActive
                ? 'w-3.5 h-3.5 text-[#00AFD1] drop-shadow-[0_0_6px_rgba(0,175,209,0.5)]'
                : 'w-3.5 h-3.5 text-slate-600 group-hover/header:text-slate-400'
            }`}
          />
          <span className="text-[10px] font-black uppercase tracking-[0.1em] truncate">
            {group.title}
          </span>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          {group.badge && (
            <span
              className={`sidebar-badge text-[9px] font-bold px-1.5 py-[2px] rounded-md border uppercase tracking-wider font-mono leading-none ${getBadgeStyle(group.badge.variant)}`}
            >
              {group.badge.text}
            </span>
          )}
          {group.notificationCount !== undefined && group.notificationCount > 0 && (
            <span className="text-[9px] font-black px-1.5 py-[2px] rounded-full bg-[#00AFD1] text-slate-950 leading-none shadow-[0_0_6px_rgba(0,175,209,0.4)] min-w-[18px] text-center">
              {group.notificationCount}
            </span>
          )}
          <ChevronDown
            className={`w-3.5 h-3.5 transition-transform duration-300 ease-out ${
              isOpen ? 'rotate-0' : '-rotate-90'
            }`}
          />
        </div>
      </button>

      {/* Accordion Content */}
      <AnimatePresence initial={false}>
        {isOpen && (
          <motion.div
            key="content"
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: 'auto', opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: 0.22, ease: [0.4, 0, 0.2, 1] }}
            className="overflow-hidden"
          >
            <div className="space-y-0.5 pb-1 pt-0.5">
              {visibleItems.map(item => {
                if (item.isHeader && item.children) {
                  return (
                    <NestedHeaderGroup
                      key={item.id}
                      headerItem={item}
                      currentView={currentView}
                      onNavigate={onNavigate}
                      userRole={userRole}
                      isCollapsed={false}
                      searchQuery={searchQuery}
                      favorites={favorites}
                      onToggleFavorite={onToggleFavorite}
                    />
                  );
                }
                return (
                  <SidebarItem
                    key={item.id}
                    item={item}
                    currentView={currentView}
                    onNavigate={onNavigate}
                    userRole={userRole}
                    isCollapsed={false}
                    isFavorite={favorites.includes(item.id)}
                    onToggleFavorite={onToggleFavorite}
                  />
                );
              })}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

// ─── Nested Sub-Section (Smart Lists, Pipeline Stages, Calls, Emails, WhatsApp…) ───
function NestedHeaderGroup({
  headerItem,
  currentView,
  onNavigate,
  userRole,
  isCollapsed,
  searchQuery,
  favorites,
  onToggleFavorite,
}: {
  headerItem: MenuItem;
  currentView: string;
  onNavigate: (route: string) => void;
  userRole: UserRole;
  isCollapsed: boolean;
  searchQuery: string;
  favorites: string[];
  onToggleFavorite: (itemId: string) => void;
}) {
  const [isExpanded, setIsExpanded] = useState<boolean>(true);
  const IconComp = headerItem.icon ?? CircleDot;

  const children = headerItem.children ?? [];
  const filteredChildren = searchQuery.trim()
    ? children.filter(c => c.label.toLowerCase().includes(searchQuery.toLowerCase()))
    : children;

  if (filteredChildren.length === 0 && searchQuery.trim()) return null;

  // Check if any child is active
  const hasActiveChild = filteredChildren.some(c => {
    const base = c.route.split('?')[0];
    return base && (currentView === base || currentView.startsWith(base));
  });

  return (
    <div className="mt-2 mb-1">
      {/* Sub-section header */}
      <button
        type="button"
        onClick={() => setIsExpanded(v => !v)}
        className="w-full flex items-center justify-between px-3 py-1 cursor-pointer select-none group/subhdr"
      >
        <div className="flex items-center gap-1.5">
          <IconComp
            className={`w-3 h-3 shrink-0 transition-colors ${
              hasActiveChild ? 'text-[#00AFD1]' : 'text-slate-600 group-hover/subhdr:text-[#00AFD1]/60'
            }`}
          />
          <span
            className={`text-[9.5px] font-bold uppercase tracking-[0.08em] transition-colors ${
              hasActiveChild ? 'text-[#00AFD1]/80' : 'text-slate-500 group-hover/subhdr:text-slate-400'
            }`}
          >
            {headerItem.label}
          </span>
        </div>
        <ChevronRight
          className={`w-3 h-3 transition-transform duration-200 ${
            isExpanded ? 'rotate-90' : 'rotate-0'
          } ${hasActiveChild ? 'text-[#00AFD1]/60' : 'text-slate-600'}`}
        />
      </button>

      {/* Children with vertical connector line */}
      <AnimatePresence initial={false}>
        {isExpanded && (
          <motion.div
            key="sub-content"
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: 'auto', opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: 0.18, ease: [0.4, 0, 0.2, 1] }}
            className="overflow-hidden"
          >
            <div className="relative ml-3 pl-3 border-l border-slate-800/50 space-y-0.5 py-0.5">
              {filteredChildren.map(child => (
                <SidebarItem
                  key={child.id}
                  item={child}
                  currentView={currentView}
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
