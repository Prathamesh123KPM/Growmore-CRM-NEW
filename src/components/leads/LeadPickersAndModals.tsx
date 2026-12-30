import React, { useState, useMemo, useRef, useEffect } from 'react';
import {
  Search,
  User,
  Users,
  X,
  ChevronDown,
  Check,
  Building2,
  RefreshCw,
} from 'lucide-react';
import { Lead, Staff } from '../../types';
import { getStoredStaffList } from '../../data';
import {
  isAdminStaff,
  isLeadAssignedToAdmin,
  getLeadAssignedStaff,
  getLeadAssignedName,
  isLeadActuallyUnassigned,
  isNeetuOrNitu,
  getLeastLoadedAssignee,
} from '../../leadRouting';
import { getProjectLocation } from '../../projectsData';
import { formatDate, formatDateOnly, formatTimeOnly } from '../../utils/formatUtils';
import { markLeadWhatsAppConnected } from '../../utils/whatsappUtils';
import { isBookingAccountantUser } from '../../utils/bookingAccessUtils';
import { isStaffDeleted } from '../../utils/deletedRecords';

export function SearchableStaffPicker({
  value,
  onChange,
  staffList,
  placeholder,
  icon: Icon
}: {
  value: string;
  onChange: (id: string) => void;
  staffList: any[];
  placeholder: string;
  icon?: any;
}) {
  const [isOpen, setIsOpen] = useState(false);
  const [search, setSearch] = useState('');
  const wrapperRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (wrapperRef.current && !wrapperRef.current.contains(event.target as Node)) {
        setIsOpen(false);
      }
    }
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const operationalStaffList = useMemo(() => {
    return (staffList || []).filter(
      s => s && !isAdminStaff(s) && !isBookingAccountantUser(s) && !isStaffDeleted(s) && s.status !== 'Inactive'
    );
  }, [staffList]);

  const selectedStaff = operationalStaffList.find(s => s.id === value);
  const filteredStaff = operationalStaffList.filter(s => {
    const q = search.toLowerCase().trim();
    if (!q) return true;
    return (
      s.name.toLowerCase().includes(q) ||
      (s.role || '').toLowerCase().includes(q) ||
      (s.designation || '').toLowerCase().includes(q) ||
      (s.location || '').toLowerCase().includes(q)
    );
  });

  const groupedStaffByBranch = useMemo(() => {
    const groups: Record<string, typeof staffList> = {
      'Boisar Branch': [],
      'Virar Branch': [],
      'Palghar Branch': [],
      'Saphale Branch': [],
      'Head Office': []
    };

    filteredStaff.forEach(s => {
      const loc = (s.location || '').toLowerCase();
      if (loc.includes('boisar')) {
        groups['Boisar Branch'].push(s);
      } else if (loc.includes('virar')) {
        groups['Virar Branch'].push(s);
      } else if (loc.includes('palghar')) {
        groups['Palghar Branch'].push(s);
      } else if (loc.includes('saphale')) {
        groups['Saphale Branch'].push(s);
      } else {
        groups['Head Office'].push(s);
      }
    });

    return Object.entries(groups).filter(([_, list]) => list.length > 0);
  }, [filteredStaff]);

  return (
    <div ref={wrapperRef} className="relative w-full">
      <button
        type="button"
        onClick={() => setIsOpen(!isOpen)}
        className="w-full bg-white border border-indigo-300 rounded-xl p-2.5 text-xs text-slate-800 font-bold focus:border-indigo-500 focus:outline-none cursor-pointer flex items-center justify-between gap-2 shadow-2xs hover:bg-slate-50 transition-colors"
      >
        <span className="flex items-center gap-2 truncate">
          {Icon ? <Icon className="w-3.5 h-3.5 text-indigo-600 shrink-0" /> : <User className="w-3.5 h-3.5 text-indigo-600 shrink-0" />}
          <span className="truncate text-left">
            {selectedStaff ? `${selectedStaff.name} (${selectedStaff.designation || selectedStaff.role || 'Staff'}) — ${selectedStaff.location || 'Head Office'}` : <span className="text-slate-400 font-normal">{placeholder}</span>}
          </span>
        </span>
        <ChevronDown className={`w-3.5 h-3.5 text-slate-400 shrink-0 transition-transform ${isOpen ? 'rotate-180' : ''}`} />
      </button>

      {isOpen && (
        <div className="absolute top-full left-0 right-0 mt-1.5 bg-white border border-slate-200 rounded-2xl shadow-2xl z-50 p-2.5 space-y-2 animate-in fade-in zoom-in-95 duration-150 font-sans max-h-72 flex flex-col">
          <div className="relative shrink-0">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              autoFocus
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Type name to search staff..."
              className="w-full pl-8 pr-7 py-2 text-xs bg-slate-50 border border-slate-200 rounded-xl text-slate-800 font-semibold focus:outline-none focus:border-indigo-500 transition-all"
            />
            {search && (
              <button
                type="button"
                onClick={() => setSearch('')}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 cursor-pointer"
              >
                <X className="w-3 h-3" />
              </button>
            )}
          </div>

          <div className="overflow-y-auto max-h-48 space-y-2 divide-y divide-slate-100 sidebar-scrollbar pr-1">
            {groupedStaffByBranch.length === 0 ? (
              <p className="text-xs text-slate-400 p-3 text-center">No staff found matching "{search}"</p>
            ) : (
              groupedStaffByBranch.map(([branchName, staffMembers]) => (
                <div key={branchName} className="pt-1.5 first:pt-0 space-y-1">
                  <div className="sticky top-0 bg-slate-100/95 backdrop-blur-xs px-2.5 py-1 rounded-lg text-[9.5px] font-black uppercase text-slate-600 tracking-wider flex items-center justify-between border-y border-slate-200/60 z-10">
                    <span>🏢 {branchName}</span>
                    <span className="font-mono text-[9px] text-slate-400 font-bold">({staffMembers.length})</span>
                  </div>
                  <div className="space-y-0.5">
                    {staffMembers.map(s => {
                      const isSelected = s.id === value;
                      return (
                        <button
                          key={s.id}
                          type="button"
                          onClick={() => {
                            onChange(s.id);
                            setIsOpen(false);
                            setSearch('');
                          }}
                          className={`w-full text-left p-2 rounded-xl text-xs flex items-center justify-between cursor-pointer transition-colors ${
                            isSelected ? 'bg-indigo-50 text-indigo-900 font-bold border border-indigo-200' : 'hover:bg-slate-50 text-slate-700'
                          }`}
                        >
                          <div>
                            <span className="block font-bold text-slate-900">{s.name}</span>
                            <span className="text-[10px] text-slate-400 font-normal block">
                              {s.designation || s.role} • {s.location || 'Head Office'}
                            </span>
                          </div>
                          {isSelected && <Check className="w-3.5 h-3.5 text-indigo-600 shrink-0 stroke-[3]" />}
                        </button>
                      );
                    })}
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      )}
    </div>
  );
}

// Compact Searchable Executive Assignment Dropdown for Leads Table
export function TableAssignExecutiveDropdown({
  lead,
  allStaff,
  currentUser,
  onUpdateLead
}: {
  lead: Lead;
  allStaff: Staff[];
  currentUser: Staff;
  onUpdateLead?: (lead: Lead) => void;
}) {
  const [isOpen, setIsOpen] = useState(false);
  const [search, setSearch] = useState('');
  const [dropdownPos, setDropdownPos] = useState<{ top: number; left: number; width: number; openUpward: boolean } | null>(null);
  const btnRef = useRef<HTMLButtonElement>(null);
  const dropdownRef = useRef<HTMLDivElement>(null);

  const staffMembers = useMemo(() => {
    const sourceStaff = (allStaff && allStaff.length > 0) ? allStaff : getStoredStaffList();
    const map = new Map<string, Staff>();
    sourceStaff.forEach(s => {
      if (s && s.id && !isAdminStaff(s)) map.set(s.id, s);
    });
    return Array.from(map.values()).sort((a, b) => a.name.localeCompare(b.name));
  }, [allStaff]);

  const isAssignedToAdmin = isLeadAssignedToAdmin(lead);

  const assignedStaff = useMemo(() => {
    if (isAssignedToAdmin) return null;
    return getLeadAssignedStaff(lead, staffMembers);
  }, [staffMembers, lead, isAssignedToAdmin]);

  const assignedName = useMemo(() => {
    if (isAssignedToAdmin) return 'Unassigned';
    return getLeadAssignedName(lead, staffMembers);
  }, [staffMembers, lead, isAssignedToAdmin]);

  const isUnassigned = useMemo(() => {
    if (isAssignedToAdmin) return true;
    return isLeadActuallyUnassigned(lead, staffMembers);
  }, [staffMembers, lead, isAssignedToAdmin]);

  const filteredStaff = useMemo(() => {
    const q = search.toLowerCase().trim();
    if (!q) return staffMembers;
    const isSearchingNeetu = q.includes('neetu') || q.includes('nitu');
    return staffMembers.filter(s =>
      s.name.toLowerCase().includes(q) ||
      (isSearchingNeetu && (s.id === 'emp_9' || isNeetuOrNitu(s.name))) ||
      (s.location || '').toLowerCase().includes(q) ||
      (s.designation || '').toLowerCase().includes(q) ||
      (s.role || '').toLowerCase().includes(q) ||
      (s.department || '').toLowerCase().includes(q)
    );
  }, [staffMembers, search]);

  const handleToggle = (e: React.MouseEvent) => {
    e.stopPropagation();
    if (isOpen) {
      setIsOpen(false);
      return;
    }
    if (btnRef.current) {
      const rect = btnRef.current.getBoundingClientRect();
      const spaceBelow = window.innerHeight - rect.bottom;
      const openUpward = spaceBelow < 300 && rect.top > 300;
      const top = openUpward ? Math.max(10, rect.top - 290) : rect.bottom + 4;
      const left = Math.max(10, Math.min(rect.left, window.innerWidth - 300));
      setDropdownPos({
        top,
        left,
        width: Math.max(rect.width, 270),
        openUpward
      });
      setIsOpen(true);
      setSearch('');
    }
  };

  useEffect(() => {
    if (!isOpen) return;

    function handleClickOutside(event: MouseEvent) {
      if (
        btnRef.current && !btnRef.current.contains(event.target as Node) &&
        dropdownRef.current && !dropdownRef.current.contains(event.target as Node)
      ) {
        setIsOpen(false);
      }
    }

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        setIsOpen(false);
      }
    }

    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleKeyDown);

    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [isOpen]);

  const handleSelectStaff = (targetStaffId: string) => {
    const isUnassigning = targetStaffId === 'unassigned' || !targetStaffId;
    const targetStaff = staffMembers.find(s => s.id === targetStaffId);
    const targetName = isUnassigning ? 'Unassigned' : (targetStaff ? targetStaff.name : 'Unassigned');
    const isTelecaller = targetStaff && (
      targetStaff.role === 'Telecaller' ||
      (targetStaff.designation || '').toLowerCase().includes('telecaller') ||
      targetStaff.id === 'emp_9' ||
      isNeetuOrNitu(targetName)
    );
    const nowStr = formatDate(new Date());

    if (onUpdateLead) {
      onUpdateLead({
        ...lead,
        assignedStaffId: isUnassigning ? '' : targetStaffId,
        assignedTo: targetName,
        telecallerStaffId: isTelecaller ? targetStaffId : (isUnassigning ? '' : (lead.telecallerStaffId || targetStaffId)),
        telecallerName: isTelecaller ? targetName : (isUnassigning ? '' : (lead.telecallerName || targetName)),
        branch: targetStaff?.location || lead.branch,
        isManuallyAssigned: !isUnassigning,
        transferLocked: !isUnassigning,
        changeLogs: [
          {
            id: `log_assign_${Date.now()}`,
            timestamp: nowStr,
            user: `${currentUser.name} (${currentUser.role || 'Branch Head'})`,
            action: isUnassigning ? 'Lead Unassigned' : 'Lead Transferred / Reassigned',
            details: isUnassigning
              ? `Lead unassigned by ${currentUser.name}`
              : `Lead assigned to ${targetName} by ${currentUser.name}`
          },
          ...(lead.changeLogs || [])
        ]
      });
    }
    setIsOpen(false);
    setSearch('');
  };

  return (
    <div className="relative w-full" onClick={(e) => e.stopPropagation()}>
      <button
        ref={btnRef}
        type="button"
        onClick={handleToggle}
        className="text-[11px] bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 hover:border-[#00AFD1] focus:border-[#00AFD1] text-slate-800 dark:text-slate-100 font-extrabold rounded-xl px-2.5 py-1.5 flex items-center justify-between gap-1 w-full cursor-pointer transition-all shadow-3xs"
        title="Click to search and assign executive from all staff members"
      >
        <span className="truncate flex items-center gap-1.5 text-left">
          <span>{isUnassigned ? '📋' : '👤'}</span>
          <span className="truncate">
            {assignedName}{assignedStaff?.location ? ` (${assignedStaff.location})` : ''}
          </span>
        </span>
        <ChevronDown className={`w-3.5 h-3.5 text-slate-400 shrink-0 transition-transform duration-150 ${isOpen ? 'rotate-180' : ''}`} />
      </button>

      {isOpen && dropdownPos && (
        <div
          ref={dropdownRef}
          style={{
            position: 'fixed',
            top: `${dropdownPos.top}px`,
            left: `${dropdownPos.left}px`,
            width: `${dropdownPos.width}px`,
            zIndex: 99999
          }}
          onClick={(e) => e.stopPropagation()}
          className="bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-2xl shadow-2xl p-2.5 space-y-2 font-sans animate-in fade-in zoom-in-95 duration-150 text-slate-800 dark:text-slate-100 max-h-[320px] flex flex-col"
        >
          <div className="relative shrink-0">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              autoFocus
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search all staff (name, branch)..."
              className="w-full text-xs bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl pl-8 pr-7 py-1.5 text-slate-800 dark:text-slate-100 font-bold focus:outline-none focus:border-[#00AFD1] focus:ring-1 focus:ring-[#00AFD1]"
            />
            {search && (
              <button
                type="button"
                onClick={() => setSearch('')}
                className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 p-0.5"
              >
                <X className="w-3 h-3" />
              </button>
            )}
          </div>

          <div className="flex items-center justify-between px-1 text-[10px] font-black uppercase tracking-wider text-slate-400">
            <span>All Staff ({staffMembers.length})</span>
            {search && <span className="text-[#00AFD1]">Matches: {filteredStaff.length}</span>}
          </div>

          <div className="overflow-y-auto max-h-52 space-y-1 sidebar-scrollbar pr-0.5 divide-y divide-slate-100 dark:divide-slate-700/50">
            {(!search || 'unassigned'.includes(search.toLowerCase())) && (
              <button
                type="button"
                onClick={() => handleSelectStaff('unassigned')}
                className={`w-full text-left px-2.5 py-1.5 rounded-lg text-xs font-bold transition-colors flex items-center justify-between cursor-pointer ${
                  isUnassigned
                    ? 'bg-amber-50 dark:bg-amber-950/40 text-amber-900 dark:text-amber-200 border border-amber-200 dark:border-amber-800'
                    : 'hover:bg-slate-50 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300'
                }`}
              >
                <span className="flex items-center gap-1.5">
                  <span>📋</span>
                  <span>Unassigned</span>
                </span>
                {isUnassigned && <Check className="w-3.5 h-3.5 text-amber-600" />}
              </button>
            )}

            <div className="pt-1 space-y-0.5">
              {filteredStaff.map(s => {
                const isSelected = assignedStaff?.id === s.id;
                return (
                  <button
                    key={s.id}
                    type="button"
                    onClick={() => handleSelectStaff(s.id)}
                    className={`w-full text-left px-2.5 py-1.5 rounded-lg text-xs transition-colors flex items-center justify-between cursor-pointer ${
                      isSelected
                        ? 'bg-[#00AFD1]/10 text-[#00AFD1] font-black border border-[#00AFD1]/30'
                        : 'hover:bg-slate-50 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-200'
                    }`}
                  >
                    <div className="truncate pr-1">
                      <span className="font-extrabold block truncate">
                        👤 {s.name}
                      </span>
                      <span className="text-[10px] text-slate-400 font-medium block truncate">
                        {s.location || 'Branch'} • {s.designation || s.role}
                      </span>
                    </div>
                    {isSelected && <Check className="w-3.5 h-3.5 text-[#00AFD1] shrink-0" />}
                  </button>
                );
              })}
            </div>

            {filteredStaff.length === 0 && search && (
              <p className="text-[11px] text-slate-400 p-3 text-center">No staff found matching "{search}"</p>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

export function LeadAssignmentDistributionMatrix({
  leads,
  allStaff,
  onUpdateLead,
  currentUser
}: {
  leads: Lead[];
  allStaff: Staff[];
  onUpdateLead?: (lead: Lead) => void;
  currentUser?: Staff;
}) {
  const operationalStaff = useMemo(() => allStaff.filter(s => !isAdminStaff(s)), [allStaff]);
  const [activePool, setActivePool] = useState<Record<string, boolean>>({
    emp_3: true, emp_4: true, emp_5: true,
    emp_6: true, emp_7: true, emp_8: true, emp_9: true, emp_10: true,
  });

  const [dailyCaps, setDailyCaps] = useState<Record<string, number>>({
    emp_3: 30, emp_4: 30, emp_5: 30,
    emp_6: 25, emp_7: 20, emp_8: 20, emp_9: 20, emp_10: 20,
  });

  const unassignedLeads = useMemo(() => {
    return leads.filter(l => isLeadAssignedToAdmin(l) || !l.assignedStaffId || l.assignedStaffId === 'unassigned' || l.assignedStaffId === '');
  }, [leads]);

  const handleAutoDistributeNow = () => {
    const enabledStaff = operationalStaff.filter(s => activePool[s.id] !== false && s.status !== 'Inactive');
    if (enabledStaff.length === 0) {
      alert('Please enable at least 1 active staff member in the Round Robin pool.');
      return;
    }
    if (unassignedLeads.length === 0) {
      alert('ℹ️ All leads are currently assigned! No unassigned leads in queue.');
      return;
    }

    const nowFmt = formatDate(new Date());
    let distributedCount = 0;

    unassignedLeads.forEach((lead) => {
      const leadBranch = lead.branch || getProjectLocation(lead.projectInterested || (lead as any).project) || '';
      const branchStaff = enabledStaff.filter(s => !leadBranch || s.location === leadBranch || (s as any).branch === leadBranch);
      const pool = branchStaff.length > 0 ? branchStaff : enabledStaff;

      const staff = getLeastLoadedAssignee(pool, leads) || pool[distributedCount % pool.length];
      distributedCount++;

      if (onUpdateLead) {
        onUpdateLead({
          ...lead,
          assignedStaffId: staff.id,
          assignedTo: staff.name,
          branch: leadBranch || staff.location || lead.branch,
          activityHistory: [
            {
              id: `act_${Date.now()}_${distributedCount}`,
              date: formatDateOnly(new Date()),
              time: formatTimeOnly(new Date()),
              action: 'Auto-Distributed (Round Robin)',
              user: currentUser?.name || 'Super Admin',
              details: `Lead assigned via Round Robin to ${staff.name} (${staff.designation || staff.role}, ${staff.location || ''})`
            },
            ...(lead.activityHistory || [])
          ],
          changeLogs: [
            ...(lead.changeLogs || []),
            {
              id: `log_${Date.now()}_${distributedCount}`,
              timestamp: nowFmt,
              user: currentUser?.name || 'Super Admin',
              role: currentUser?.role || 'Admin',
              action: `Assigned to ${staff.name}`,
              details: `Lead assigned via Round Robin least-loaded pool to ${staff.name} (${staff.designation || staff.role}) on ${nowFmt}`
            }
          ]
        });
      }
    });

    alert(`✅ Successfully auto-distributed ${unassignedLeads.length} leads across ${enabledStaff.length} active staff members!`);
  };

  return (
    <div className="space-y-6 font-sans animate-in fade-in duration-200">
      <div className="bg-gradient-to-r from-slate-900 via-slate-800 to-indigo-950 text-white p-6 rounded-2xl border border-slate-800 shadow-xl flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
        <div className="space-y-1.5">
          <div className="flex items-center gap-2.5">
            <span className="px-2.5 py-1 rounded-full bg-emerald-500/20 text-emerald-300 font-extrabold text-xs border border-emerald-500/30 flex items-center gap-1.5">
              <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
              ROUND ROBIN ACTIVE
            </span>
            <span className="text-xs text-slate-400 font-bold">• Automatic Auto-Routing</span>
          </div>
          <h2 className="text-lg font-black tracking-tight text-white">Lead Assignment & Distribution Matrix</h2>
          <p className="text-xs text-slate-400">Manage Round Robin rules, daily lead caps, and branch-specific auto-assignment algorithms</p>
        </div>

        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={handleAutoDistributeNow}
            className="px-5 py-2.5 bg-[#00AFD1] hover:bg-[#0098b8] text-white font-extrabold text-xs rounded-xl shadow-lg cursor-pointer transition-all flex items-center gap-2 hover:scale-[1.02] active:scale-95"
          >
            <RefreshCw className="w-4 h-4" />
            Distribute Unassigned Queue Now ({unassignedLeads.length})
          </button>
        </div>
      </div>

      <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-xs space-y-4">
        <div className="flex items-center justify-between">
          <h3 className="font-black text-slate-900 text-xs uppercase tracking-wider flex items-center gap-2">
            <Building2 className="w-4 h-4 text-[#00AFD1]" />
            Branch Head Auto-Routing Rules (4 Branches)
          </h3>
          <span className="text-[11px] font-bold text-slate-500">Auto-routes matching ads & locations</span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
          <div className="p-3.5 rounded-xl border border-slate-200 bg-slate-50/70 space-y-2">
            <div className="flex justify-between items-center">
              <span className="font-extrabold text-slate-900">Palghar Branch</span>
              <span className="px-1.5 py-0.5 rounded-md bg-emerald-100 text-emerald-800 font-bold text-[10px]">Active</span>
            </div>
            <p className="text-[11px] text-[#6b52d1] font-bold">Branch Head: Shubham Pandey</p>
            <p className="text-[10.5px] text-slate-500 leading-tight">Auto-assigns leads tagged Palghar or Palghar Facebook Ads</p>
          </div>

          <div className="p-3.5 rounded-xl border border-slate-200 bg-slate-50/70 space-y-2">
            <div className="flex justify-between items-center">
              <span className="font-extrabold text-slate-900">Boisar Branch</span>
              <span className="px-1.5 py-0.5 rounded-md bg-emerald-100 text-emerald-800 font-bold text-[10px]">Active</span>
            </div>
            <p className="text-[11px] text-[#6b52d1] font-bold">Branch Head: Pooja Pandey</p>
            <p className="text-[10.5px] text-slate-500 leading-tight">Auto-assigns leads tagged Boisar or Boisar Facebook Ads</p>
          </div>

          <div className="p-3.5 rounded-xl border border-slate-200 bg-slate-50/70 space-y-2">
            <div className="flex justify-between items-center">
              <span className="font-extrabold text-slate-900">Saphale Branch</span>
              <span className="px-1.5 py-0.5 rounded-md bg-emerald-100 text-emerald-800 font-bold text-[10px]">Active</span>
            </div>
            <p className="text-[11px] text-[#6b52d1] font-bold">Branch Head: Nandani Yadav</p>
            <p className="text-[10.5px] text-slate-500 leading-tight">Auto-assigns leads tagged Saphale or Saphale Facebook Ads</p>
          </div>

          <div className="p-3.5 rounded-xl border border-slate-200 bg-slate-50/70 space-y-2">
            <div className="flex justify-between items-center">
              <span className="font-extrabold text-slate-900">Virar Branch</span>
              <span className="px-1.5 py-0.5 rounded-md bg-emerald-100 text-emerald-800 font-bold text-[10px]">Active</span>
            </div>
            <p className="text-[11px] text-[#6b52d1] font-bold">Branch Head: Arvind Sharma</p>
            <p className="text-[10.5px] text-slate-500 leading-tight">Auto-assigns leads tagged Virar or Virar Facebook Ads</p>
          </div>
        </div>
      </div>

      <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
        <div className="p-4 px-6 bg-slate-50 border-b border-slate-200 flex justify-between items-center text-xs">
          <div className="flex items-center gap-2 font-black text-slate-900 uppercase tracking-wider">
            <Users className="w-4 h-4 text-[#00AFD1]" />
            Staff Member Round Robin Distribution Matrix ({operationalStaff.length})
          </div>
          <span className="text-slate-500 font-bold">Super Admin Override Controls</span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-100 text-slate-600 font-extrabold uppercase text-[10px] tracking-wider border-b border-slate-200">
              <tr>
                <th className="py-3 px-4">Staff Member / Branch Head</th>
                <th className="py-3 px-4">Role & Branch</th>
                <th className="py-3 px-4 text-center">Round Robin Status</th>
                <th className="py-3 px-4 text-center">Daily Lead Cap</th>
                <th className="py-3 px-4 text-center">Weightage %</th>
                <th className="py-3 px-4 text-center">Assigned Leads</th>
                <th className="py-3 px-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 font-medium text-slate-700">
              {operationalStaff.map(s => {
                const assignedCount = leads.filter(l => l.assignedStaffId === s.id || (l.assignedTo || '').toLowerCase() === s.name.toLowerCase()).length;
                const isEnabled = activePool[s.id] !== false;
                const cap = dailyCaps[s.id] || 25;

                return (
                  <tr key={s.id} className="hover:bg-slate-50/80 transition-colors">
                    <td className="py-3 px-4">
                      <div className="flex items-center gap-2.5">
                        <img src={s.avatar} alt={s.name} className="w-8 h-8 rounded-full object-cover object-top border border-slate-200" />
                        <div>
                          <span className="font-extrabold text-slate-900 block text-xs">{s.name}</span>
                          <span className="text-[10px] text-slate-400 font-normal">{s.email}</span>
                        </div>
                      </div>
                    </td>

                    <td className="py-3 px-4">
                      <span className="font-bold text-slate-800 block">{s.designation}</span>
                      <span className="text-[10.5px] text-slate-400">{s.department} • {s.location || 'Head Office'}</span>
                    </td>

                    <td className="py-3 px-4 text-center">
                      <button
                        type="button"
                        onClick={() => setActivePool(prev => ({ ...prev, [s.id]: !isEnabled }))}
                        className={`px-3 py-1 rounded-full text-[10.5px] font-black cursor-pointer transition-all ${isEnabled
                            ? 'bg-emerald-100 text-emerald-800 border border-emerald-300 shadow-2xs'
                            : 'bg-slate-100 text-slate-400 border border-slate-200'
                          }`}
                      >
                        {isEnabled ? '🟢 Active Pool' : '⚪ Paused'}
                      </button>
                    </td>

                    <td className="py-3 px-4 text-center font-mono">
                      <input
                        type="number"
                        value={cap}
                        onChange={(e) => setDailyCaps(prev => ({ ...prev, [s.id]: parseInt(e.target.value, 10) || 0 }))}
                        className="w-16 bg-slate-50 border border-slate-200 rounded-lg p-1 text-center font-bold text-slate-800 text-xs focus:border-[#00AFD1] focus:outline-none"
                      />
                    </td>

                    <td className="py-3 px-4 text-center font-mono font-bold text-slate-700">
                      100%
                    </td>

                    <td className="py-3 px-4 text-center">
                      <span className="px-2.5 py-1 rounded-full bg-purple-100 text-purple-800 font-extrabold text-xs font-mono">
                        {assignedCount} Leads
                      </span>
                    </td>

                    <td className="py-3 px-4 text-right">
                      <button
                        type="button"
                        onClick={() => {
                          const targetLead = unassignedLeads[0];
                          if (!targetLead) {
                            alert('No unassigned lead in queue to assign.');
                            return;
                          }
                          if (onUpdateLead) {
                            onUpdateLead({
                              ...targetLead,
                              assignedStaffId: s.id,
                              assignedTo: s.name,
                            });
                            alert(`✅ Assigned lead ${targetLead.name} directly to ${s.name}!`);
                          }
                        }}
                        className="px-2.5 py-1.5 bg-slate-100 hover:bg-[#00AFD1] hover:text-white text-slate-700 font-bold text-[11px] rounded-lg transition-all cursor-pointer"
                      >
                        + Assign Next Lead
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

export function WhatsAppLogModal({
  lead,
  onClose,
  onSave
}: {
  lead: Lead | null;
  onClose: () => void;
  onSave: (logData: { date: string; time: string; notes: string }) => void;
}) {
  if (!lead) return null;

  const [date, setDate] = useState(new Date().toISOString().split('T')[0]);
  const [time, setTime] = useState(formatTimeOnly(new Date()));
  const [notes, setNotes] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  const QUICK_TEMPLATES = [
    'Shared project brochure & pricing breakdown on WhatsApp',
    'Sent 2BHK floor plans & site layout images',
    'Shared RERA details & location video tour',
    'Discussed budget limits — customer requested callback',
    'Shared payment schedule & bank loan checklist',
    'Customer confirmed interest for weekend site visit'
  ];

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setIsSubmitting(true);
    markLeadWhatsAppConnected(lead.id, notes || 'Contacted via WhatsApp');
    setTimeout(() => {
      setIsSubmitting(false);
      onSave({ date, time, notes: notes || 'Contacted lead via WhatsApp' });
      onClose();
    }, 200);
  };

  return (
    <div className="fixed inset-0 z-[999999] overflow-y-auto bg-slate-900/65 backdrop-blur-xs flex items-center justify-center p-2 sm:p-4 my-auto animate-in fade-in duration-200 font-sans">
      <div className="bg-white rounded-2xl sm:rounded-3xl shadow-2xl border border-slate-200 w-full max-w-lg max-h-[92vh] flex flex-col overflow-hidden animate-in zoom-in-95 duration-200">
        <div className="bg-gradient-to-r from-emerald-900 via-emerald-800 to-teal-900 text-white p-4 sm:p-5 flex items-center justify-between border-b border-emerald-700/50 shrink-0">
          <div className="flex items-center gap-2.5 sm:gap-3">
            <div className="w-9 h-9 sm:w-10 sm:h-10 rounded-2xl bg-emerald-500/20 border border-emerald-400/30 flex items-center justify-center text-emerald-300 font-bold text-lg sm:text-xl shadow-inner shrink-0">
              💬
            </div>
            <div>
              <h3 className="text-sm sm:text-base font-extrabold text-white">Log WhatsApp Discussion</h3>
              <p className="text-[11px] sm:text-xs text-emerald-200 font-medium">Record date, time & conversation notes for {lead.name}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-8 h-8 rounded-full bg-white/10 hover:bg-white/20 text-white flex items-center justify-center transition-colors cursor-pointer shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="bg-emerald-50/70 p-3.5 sm:p-4 border-b border-emerald-100 flex items-center justify-between text-xs font-medium text-emerald-900 shrink-0">
          <div>
            <span className="font-bold text-emerald-950 block text-sm">{lead.name}</span>
            <span className="font-mono text-emerald-700 font-bold text-xs">{lead.phone}</span>
          </div>
          <div className="text-right">
            <span className="px-2 py-0.5 rounded-full bg-emerald-200 text-emerald-900 font-bold text-[10px]">
              {lead.status || 'Active Lead'}
            </span>
            <span className="block text-[10px] text-slate-500 mt-0.5">{lead.projectInterested || 'Township'}</span>
          </div>
        </div>

        <form onSubmit={handleSubmit} className="p-4 sm:p-6 space-y-4 sm:space-y-5 text-xs text-slate-800 overflow-y-auto">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 sm:gap-4">
            <div>
              <label className="block text-[11px] font-extrabold uppercase text-slate-500 tracking-wider mb-1.5">
                📅 WhatsApp Contact Date *
              </label>
              <input
                type="date"
                required
                value={date}
                onChange={(e) => setDate(e.target.value)}
                className="w-full px-3 py-2.5 sm:py-2 rounded-xl border border-slate-200 bg-slate-50 text-slate-900 font-mono font-bold text-xs focus:outline-none focus:border-emerald-600"
              />
            </div>
            <div>
              <label className="block text-[11px] font-extrabold uppercase text-slate-500 tracking-wider mb-1.5">
                ⏰ Time *
              </label>
              <input
                type="text"
                required
                placeholder="10:30 AM"
                value={time}
                onChange={(e) => setTime(e.target.value)}
                className="w-full px-3 py-2.5 sm:py-2 rounded-xl border border-slate-200 bg-slate-50 text-slate-900 font-mono font-bold text-xs focus:outline-none focus:border-emerald-600"
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <label className="block text-[11px] font-extrabold uppercase text-slate-500 tracking-wider">
              💬 What did you talk on WhatsApp? / Discussion Notes *
            </label>

            <div className="flex flex-wrap gap-1 pb-1">
              {QUICK_TEMPLATES.map((tmpl, i) => (
                <button
                  key={i}
                  type="button"
                  onClick={() => setNotes(prev => prev ? `${prev}. ${tmpl}` : tmpl)}
                  className="text-[10px] bg-slate-100 hover:bg-emerald-50 hover:text-emerald-800 text-slate-600 px-2 py-1 rounded-lg border border-slate-200 transition-colors cursor-pointer text-left truncate max-w-full sm:max-w-[210px]"
                  title={tmpl}
                >
                  + {tmpl}
                </button>
              ))}
            </div>

            <textarea
              required
              rows={3}
              placeholder="Enter details of your WhatsApp conversation, customer feedback, floor plans sent, or agreed next steps..."
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              className="w-full p-3 rounded-xl sm:rounded-2xl border border-slate-200 bg-slate-50 text-slate-900 text-xs focus:outline-none focus:border-emerald-600 font-medium leading-relaxed"
            />
          </div>

          <div className="flex flex-col-reverse sm:flex-row items-stretch sm:items-center justify-end gap-2 sm:gap-3 pt-3 border-t border-slate-100 shrink-0">
            <button
              type="button"
              onClick={onClose}
              className="w-full sm:w-auto px-4 py-2.5 rounded-xl border border-slate-200 text-slate-600 hover:bg-slate-100 font-bold text-xs transition-all cursor-pointer text-center"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isSubmitting}
              className="w-full sm:w-auto px-6 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white font-extrabold text-xs rounded-xl shadow-md shadow-emerald-600/20 transition-all cursor-pointer flex items-center justify-center gap-2 active:scale-95 disabled:opacity-50"
            >
              <span>💬 Save WhatsApp Log</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
