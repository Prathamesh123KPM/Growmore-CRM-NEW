import React, { useState } from 'react';
import { Staff } from '../../types';
import {
  ChevronDown,
  Check,
  Settings,
  User,
  Zap,
  Shield,
  Sun,
  Moon,
  Search,
  X,
} from 'lucide-react';

interface SidebarFooterProps {
  currentUser: Staff;
  allStaff: Staff[];
  onUserChange: (userId: string) => void;
  isCollapsed: boolean;
  onToggleCollapse?: () => void;
  themeMode?: 'light' | 'dark';
  onToggleTheme?: () => void;
  onViewChange?: (view: string) => void;
  isImpersonating?: boolean;
  onSwitchBackToAdmin?: () => void;
}

function getInitials(name: string): string {
  if (!name) return 'EM';
  const parts = name.trim().split(' ').filter(Boolean);
  if (parts.length >= 2) return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
  return name.substring(0, 2).toUpperCase();
}

function getRoleGradient(role: string): string {
  switch (role) {
    case 'Super Admin': return 'from-violet-500 to-purple-600';
    case 'Director':    return 'from-rose-500 to-pink-600';
    case 'Sales Manager': return 'from-amber-500 to-orange-500';
    case 'Sales Executive': return 'from-[#00AFD1] to-cyan-600';
    case 'Telecaller':  return 'from-emerald-500 to-teal-600';
    case 'Accountant':  return 'from-indigo-500 to-blue-600';
    default:            return 'from-[#00AFD1] to-teal-500';
  }
}

function getRoleIcon(role: string) {
  switch (role) {
    case 'Super Admin': return Shield;
    case 'Director':    return Zap;
    default:            return User;
  }
}

export default function SidebarFooter({
  currentUser,
  allStaff,
  onUserChange,
  isCollapsed,
  onToggleCollapse,
  themeMode = 'dark',
  onToggleTheme,
  onViewChange,
  isImpersonating = false,
  onSwitchBackToAdmin,
}: SidebarFooterProps) {
  const [isPersonaOpen, setIsPersonaOpen] = useState(false);
  const [personaSearchQuery, setPersonaSearchQuery] = useState('');
  const initials = getInitials(currentUser.name);
  const gradient = getRoleGradient(currentUser.role);
  const RoleIcon = getRoleIcon(currentUser.role);

  // ── COLLAPSED MODE ──
  if (isCollapsed) {
    return (
      <div className="p-3 border-t border-slate-800/60 shrink-0 flex flex-col items-center gap-2">
        {/* Theme Toggle Button */}
        {onToggleTheme && (
          <button
            type="button"
            onClick={onToggleTheme}
            className="w-10 h-10 rounded-xl flex items-center justify-center text-slate-400 hover:text-white hover:bg-slate-800/60 transition-all cursor-pointer"
            title={`Switch to ${themeMode === 'dark' ? 'Light' : 'Dark'} Mode`}
          >
            {themeMode === 'dark' ? <Sun className="w-4 h-4 text-amber-400" /> : <Moon className="w-4 h-4 text-[#00AFD1]" />}
          </button>
        )}

        {/* Avatar */}
        <div
          role="button"
          onClick={() => onToggleCollapse?.()}
          className={`relative w-10 h-10 rounded-xl bg-gradient-to-br ${gradient} flex items-center justify-center font-black text-white text-xs cursor-pointer hover:scale-105 transition-transform duration-200 select-none shadow-lg`}
          title={`${currentUser.name} (${currentUser.role}) — Click to expand`}
          style={{ boxShadow: '0 0 0 2px rgba(0,175,209,0.25), 0 4px 12px rgba(0,0,0,0.4)' }}
        >
          {initials}
          <span className="absolute -bottom-0.5 -right-0.5 w-2.5 h-2.5 rounded-full bg-emerald-400 border-2 border-[#0D1117] sidebar-status-dot" />
        </div>
      </div>
    );
  }

  const isSuperAdmin = currentUser.role === 'Super Admin' || currentUser.role === 'Director' || currentUser.id === 'emp_1' || currentUser.id === 'emp_2' || (currentUser.name || '').toLowerCase().includes('sandeep sharma') || (currentUser.name || '').toLowerCase().includes('hemlata sharma');
  
  const userAssignedBranch = React.useMemo(() => {
    const nameLower = (currentUser.name || '').toLowerCase();
    const locLower = (currentUser.location || '').toLowerCase();
    if (nameLower.includes('pooja') || locLower.includes('boisar')) return 'Boisar';
    if (nameLower.includes('nandani') || locLower.includes('saphale')) return 'Saphale';
    if (nameLower.includes('arvind') || locLower.includes('virar')) return 'Virar';
    if (nameLower.includes('shubham') || locLower.includes('palghar')) return 'Palghar';
    return 'Boisar';
  }, [currentUser]);

  const isBranchHead = !isSuperAdmin && (
    ['emp_3', 'emp_4', 'emp_5', 'emp_6'].includes(currentUser.id) ||
    (currentUser.designation || '').toLowerCase().includes('branch head') ||
    (currentUser.name || '').toLowerCase().includes('pooja pandey') ||
    (currentUser.name || '').toLowerCase().includes('arvind sharma') ||
    (currentUser.name || '').toLowerCase().includes('shubham pandey') ||
    (currentUser.name || '').toLowerCase().includes('nandani yadav')
  );

  const canSwitchPersona = isSuperAdmin || isBranchHead || isImpersonating;

  const availableStaff = React.useMemo(() => {
    if (isSuperAdmin) return allStaff;
    // Branch Head / Manager: Switch between branch team members + head office management
    return allStaff.filter(s => {
      const loc = (s.location || '').toLowerCase();
      const desig = (s.designation || '').toLowerCase();
      const bLower = userAssignedBranch.toLowerCase();
      return loc === bLower || loc.includes(bLower) || desig.includes(bLower);
    });
  }, [allStaff, isSuperAdmin, userAssignedBranch]);

  const filteredStaff = availableStaff.filter(s =>
    !personaSearchQuery.trim() ||
    s.name.toLowerCase().includes(personaSearchQuery.toLowerCase()) ||
    s.role.toLowerCase().includes(personaSearchQuery.toLowerCase()) ||
    (s.department || '').toLowerCase().includes(personaSearchQuery.toLowerCase()) ||
    (s.designation || '').toLowerCase().includes(personaSearchQuery.toLowerCase())
  );

  // ── EXPANDED MODE ──
  return (
    <div className="shrink-0 border-t border-slate-800/60 bg-gradient-to-b from-transparent to-[#080B12]/60">
      {/* User card */}
      <div className="p-3 flex items-center gap-3">
        {/* Avatar */}
        <div className="relative shrink-0">
          <div
            className={`w-9 h-9 rounded-xl bg-gradient-to-br ${gradient} flex items-center justify-center font-black text-white text-xs select-none shadow-md`}
            style={{ boxShadow: '0 0 0 1.5px rgba(0,175,209,0.3), 0 4px 10px rgba(0,0,0,0.4)' }}
          >
            {initials}
          </div>
          <span className="absolute -bottom-0.5 -right-0.5 w-2.5 h-2.5 rounded-full bg-emerald-400 border-2 border-[#0D1117] sidebar-status-dot" />
        </div>

        {/* Name + Role */}
        <div className="flex-1 min-w-0">
          <p className="text-[12px] font-bold text-white truncate leading-tight" title={currentUser.name}>{currentUser.name}</p>
          <div className="flex items-center gap-1 mt-0.5">
            <RoleIcon className="w-2.5 h-2.5 text-[#00AFD1] shrink-0" />
            <span className="text-[10px] font-semibold text-[#00AFD1]/80 truncate" title={currentUser.designation || currentUser.role}>{currentUser.designation || currentUser.role}</span>
          </div>
        </div>

        {/* Actions: Theme Toggle + Settings */}
        <div className="flex items-center gap-1 shrink-0">
          {onToggleTheme && (
            <button
              type="button"
              onClick={onToggleTheme}
              className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800/60 transition-all cursor-pointer"
              title={`Switch to ${themeMode === 'dark' ? 'Light' : 'Dark'} Mode`}
            >
              {themeMode === 'dark' ? <Sun className="w-3.5 h-3.5 text-amber-400" /> : <Moon className="w-3.5 h-3.5 text-[#00AFD1]" />}
            </button>
          )}
          {(isSuperAdmin || isImpersonating) && (
            <button
              type="button"
              onClick={() => onViewChange?.('settings/company')}
              className="p-1.5 rounded-lg text-slate-500 hover:text-slate-200 hover:bg-slate-800/60 transition-all cursor-pointer"
              title="Account Settings (Super Admin Only)"
            >
              <Settings className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      </div>

      {/* Persona Switcher (Available to Admin and Branch Heads) */}
      {canSwitchPersona && (
        <div className="px-3 pb-3 relative">
        <button
          type="button"
          onClick={() => {
            setIsPersonaOpen(v => !v);
            setPersonaSearchQuery('');
          }}
          className={`w-full flex items-center justify-between gap-2 px-3 py-2 rounded-xl text-[11px] font-semibold transition-all duration-200 cursor-pointer border ${
            isPersonaOpen
              ? 'border-[#00AFD1]/35 bg-[#00AFD1]/8 text-[#00AFD1]'
              : 'border-slate-700/50 bg-slate-800/40 text-slate-400 hover:text-slate-200 hover:border-slate-600/60 hover:bg-slate-800/70'
          }`}
        >
          <span className="flex items-center gap-2 min-w-0">
            <User className="w-3.5 h-3.5 shrink-0" />
            <span className="truncate">{isSuperAdmin ? 'Switch Employees' : `Switch ${userAssignedBranch} Team ID`}</span>
          </span>
          <ChevronDown
            className={`w-3.5 h-3.5 shrink-0 transition-transform duration-200 ${isPersonaOpen ? 'rotate-180' : ''}`}
          />
        </button>

        {/* Dropdown panel */}
        {isPersonaOpen && (
          <div className="absolute bottom-full left-3 right-3 mb-2 rounded-xl border border-slate-700/60 overflow-hidden z-50 shadow-2xl"
            style={{
              background: 'rgba(13, 17, 23, 0.97)',
              backdropFilter: 'blur(16px)',
              boxShadow: '0 -4px 24px rgba(0,0,0,0.5), 0 0 0 1px rgba(0,175,209,0.08)',
            }}
          >
            <div className="px-3 py-2 border-b border-slate-800/60 flex items-center justify-between">
              <span className="text-[9.5px] font-black text-slate-500 uppercase tracking-widest">
                {isSuperAdmin ? 'Select Persona' : `${userAssignedBranch} Team Accounts`}
              </span>
              <span className="text-[9px] text-slate-600 font-mono">{filteredStaff.length} users</span>
            </div>

            {/* Search Input Box */}
            <div className="p-2 border-b border-slate-800/60 relative">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-4.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                autoFocus
                value={personaSearchQuery}
                onChange={(e) => setPersonaSearchQuery(e.target.value)}
                placeholder="Search staff name or role..."
                style={{ color: '#ffffff', WebkitTextFillColor: '#ffffff', backgroundColor: '#0f172a', caretColor: '#00AFD1' }}
                className="w-full pl-8 pr-7 py-1.5 bg-slate-900 border border-slate-700/80 rounded-lg text-white placeholder-slate-400 text-xs font-semibold focus:outline-none focus:border-[#00AFD1] focus:ring-1 focus:ring-[#00AFD1] shadow-inner sidebar-search-input"
              />
              {personaSearchQuery && (
                <button
                  type="button"
                  onClick={() => setPersonaSearchQuery('')}
                  className="absolute right-4 top-1/2 -translate-y-1/2 text-slate-400 hover:text-white p-0.5 cursor-pointer"
                  title="Clear search"
                >
                  <X className="w-3 h-3" />
                </button>
              )}
            </div>

            <div className="max-h-56 overflow-y-auto sidebar-scrollbar py-1">
              {filteredStaff.map(s => {
                const isSelected = currentUser.id === s.id;
                const sGradient = getRoleGradient(s.role);
                return (
                  <button
                    key={s.id}
                    type="button"
                    onClick={() => {
                      onUserChange(s.id);
                      setIsPersonaOpen(false);
                      setPersonaSearchQuery('');
                    }}
                    className={`w-full text-left flex items-center gap-2.5 px-3 py-2 text-xs cursor-pointer transition-all duration-150 group ${
                      isSelected
                        ? 'bg-[#00AFD1]/15 text-white'
                        : 'text-slate-300 hover:bg-slate-800/80 hover:text-white'
                    }`}
                  >
                    <div className={`w-7 h-7 rounded-lg bg-gradient-to-br ${sGradient} flex items-center justify-center font-bold text-white text-[9px] shrink-0 shadow`}>
                      {getInitials(s.name)}
                    </div>
                    <div className="flex-1 min-w-0">
                      <p className={`font-semibold truncate text-[11.5px] ${isSelected ? 'text-white font-bold' : 'text-slate-200 group-hover:text-white'}`} title={s.name}>{s.name}</p>
                      <p className="text-[9.5px] text-slate-400 truncate" title={s.role}>{s.role}</p>
                    </div>
                    {isSelected && <Check className="w-3.5 h-3.5 text-[#00AFD1] shrink-0" />}
                  </button>
                );
              })}
              {filteredStaff.length === 0 && (
                <p className="p-4 text-xs text-slate-400 font-medium text-center">No employee found matching "{personaSearchQuery}"</p>
              )}
            </div>
          </div>
        )}
      </div>
      )}

      {/* Status footer */}
      <div className="px-3 pb-3">
        <div className="flex items-center justify-between mt-1 px-0.5">
          <span className="flex items-center gap-1.5 text-[9.5px] font-mono font-bold text-slate-500">
            <span className="w-1.5 h-1.5 rounded-full bg-[#00AFD1] sidebar-status-dot shadow-[0_0_6px_#00AFD1]" />
            GROWMORE ENTERPRISE
          </span>
          <span className="text-[9px] font-mono text-slate-600">v3.2</span>
        </div>
      </div>
    </div>
  );
}
