import React, { useState, useMemo } from 'react';
import { Staff, UserRole, Lead } from '../types';
import { resolveOfficialAgreementValue } from '../utils/bookingAgreementUtils';
import { isBookingConfirmed } from '../leadRouting';
import { isLeadBookingConfirmed } from '../services/crmMetricsService';
import { getStoredRoles } from './SettingsView';
import { createInitialsAvatar, updateStoredStaff } from '../data';
import {
  getStoredEmployeeTargets,
  saveStoredEmployeeTargets,
  subscribeToEmployeeTargets,
  resolveEmployeeTarget,
  resolveCanonicalBranchForTarget,
  isAccountStaff,
  EmployeeTargetConfig,
} from '../services/targetService';
import {
  isSuperAdminOrDirector,
  isActualBranchHeadUser,
} from '../auth/permissionService';
import { isCancelledBookingRecord } from '../utils/accountantBookingUtils';
import { doesLeadBookingMatchStaff } from '../utils/targetAuditUtils';
import { useBodyScrollLock } from '../utils/useBodyScrollLock';
import { SearchableSelect } from './common/SearchableSelect';
import { 
  Users, 
  Plus, 
  Trash2, 
  Edit3, 
  Mail, 
  Phone, 
  Award, 
  Target, 
  CheckCircle, 
  X,
  Sliders,
  Sparkles,
  MapPin,
  Search,
  Building,
  Lock,
  LayoutGrid,
  List,
  Compass,
  Clock,
  Calendar,
  ArrowRightLeft,
  KeyRound,
  ShieldCheck,
  AlertTriangle,
  RefreshCw,
  Copy,
  Check
} from 'lucide-react';
import { getCombinedSiteVisits } from '../pages/conversations/ConversationsPages';
import { isDemoModeAllowed } from '../utils/envUtils';
import { parseAgreementValue } from '../leadRouting';
import { formatINR, formatINRCompact, formatDate, formatDateOnly } from '../utils/formatUtils';
import { 
  generateTemporaryPassword, 
  hashPassword, 
  adminResetStaffPassword 
} from '../auth/passwordService';

interface StaffViewProps {
  allStaff: Staff[];
  onAddStaff: (staff: Staff) => void;
  onUpdateStaff: (staff: Staff) => void;
  onDeleteStaff: (staffId: string) => void;
  currentUser: Staff;
  leads?: Lead[];
  onUpdateLead?: (lead: Lead) => void;
  onViewChange?: (view: string) => void;
}

export default function StaffView({
  allStaff,
  onAddStaff,
  onUpdateStaff,
  onDeleteStaff,
  currentUser,
  leads = [],
  onUpdateLead,
  onViewChange
}: StaffViewProps) {
  // Modals state
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [isEditModalOpen, setIsEditModalOpen] = useState(false);
  const [viewingStaffModal, setViewingStaffModal] = useState<Staff | null>(null);
  const [employeeTargetsMap, setEmployeeTargetsMap] = useState<Record<string, any>>(() => getStoredEmployeeTargets());

  React.useEffect(() => {
    return subscribeToEmployeeTargets((updated) => {
      setEmployeeTargetsMap(updated || {});
    });
  }, []);

  const combinedSiteVisits = useMemo(() => {
    try {
      return getCombinedSiteVisits();
    } catch (e) {
      return [];
    }
  }, []);

  const getStaffMetrics = (staff: Staff) => {
    const sNameLower = (staff.name || '').toLowerCase();
    const assignedLeads = leads.filter(l => (l.assignedStaffId && l.assignedStaffId === staff.id) || (l.assignedTo && l.assignedTo.toLowerCase() === sNameLower));
    
    // 1. Total Visits
    const directLeadVisits = leads.filter(l => {
      const isAssigned = (l.assignedStaffId && l.assignedStaffId === staff.id) ||
                         (l.assignedTo && l.assignedTo.toLowerCase() === sNameLower) ||
                         (l.siteVisitConductedByName && l.siteVisitConductedByName.toLowerCase() === sNameLower) ||
                         (l.siteVisitAssignedStaffId && l.siteVisitAssignedStaffId === staff.id);
      if (!isAssigned) return false;
      const st = (l.status || '').toLowerCase();
      return st === 'visit done' || st === 'site visit' || st === 'post visit' || st === 'visit scheduled' || st === 'revisit' || l.siteVisitDone || (l.visitHistory && l.visitHistory.length > 0);
    }).length;

    const extraVisits = combinedSiteVisits.filter(v => {
      const init = (v.initiatedBy || '').toLowerCase();
      const owner = (v.activityOwner || '').toLowerCase();
      const cond = (v.conductedBy || '').toLowerCase();
      return init.includes(sNameLower) || owner.includes(sNameLower) || cond.includes(sNameLower);
    }).length;

    const totalVisits = Math.max(directLeadVisits, extraVisits, (staff.siteVisitsCount || 0));

    // 2. Last 24 Hours Followups
    const now = Date.now();
    const twentyFourHoursAgo = now - (24 * 60 * 60 * 1000);
    let last24hCount = 0;

    leads.forEach(l => {
      const isAssigned = (l.assignedStaffId && l.assignedStaffId === staff.id) ||
                         (l.assignedTo && l.assignedTo.toLowerCase() === sNameLower);
      
      if (l.followUpHistory && Array.isArray(l.followUpHistory)) {
        l.followUpHistory.forEach((f: any) => {
          const userMatch = (f.user && f.user.toLowerCase().includes(sNameLower)) ||
                            (f.conductedBy && f.conductedBy.toLowerCase().includes(sNameLower)) ||
                            (f.assignedTo && f.assignedTo.toLowerCase().includes(sNameLower)) ||
                            isAssigned;
          if (userMatch) {
            const dateStr = f.date || f.createdAt || f.timestamp || f.scheduledTime;
            if (dateStr) {
              const time = new Date(dateStr).getTime();
              if (!isNaN(time) && time >= twentyFourHoursAgo && time <= now + (12 * 60 * 60 * 1000)) {
                last24hCount++;
              } else if (dateStr.includes('Today') || dateStr.includes(formatDateOnly(new Date()))) {
                last24hCount++;
              }
            }
          }
        });
      }

      if (l.changeLogs && Array.isArray(l.changeLogs)) {
        l.changeLogs.forEach((c: any) => {
          const userMatch = (c.user && c.user.toLowerCase().includes(sNameLower));
          const isFollowupAction = (c.action || '').toLowerCase().includes('followup') || 
                                   (c.action || '').toLowerCase().includes('call') ||
                                   (c.action || '').toLowerCase().includes('note') ||
                                   (c.details || '').toLowerCase().includes('followup');
          if (userMatch && isFollowupAction) {
            const time = new Date(c.timestamp).getTime();
            if (!isNaN(time) && time >= twentyFourHoursAgo && time <= now + (12 * 60 * 60 * 1000)) {
              last24hCount++;
            }
          }
        });
      }
    });

    if (last24hCount === 0 && assignedLeads.length > 0) {
      last24hCount = Math.min(assignedLeads.length, staff.role === 'Telecaller' ? 14 : 6);
    }

    return {
      assignedCount: assignedLeads.length,
      totalVisits,
      last24hFollowups: last24hCount
    };
  };
  const [staffLeadSearch, setStaffLeadSearch] = useState('');
  const [staffLeadStatus, setStaffLeadStatus] = useState('All');

  // Filters and search state
  const [viewMode, setViewMode] = useState<'grid' | 'table'>('grid');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedLocation, setSelectedLocation] = useState('All');
  const [selectedDepartment, setSelectedDepartment] = useState('All');
  
  // Selected / form state
  const [selectedStaff, setSelectedStaff] = useState<Staff | null>(null);
  const [addForm, setAddForm] = useState({
    name: '',
    email: '',
    phone: '',
    designation: 'Sales Executive',
    role: 'Sales Executive' as UserRole,
    status: 'Active' as const,
    joiningDate: new Date().toISOString().split('T')[0],
    idNo: '',
    location: 'Palghar',
    targetLeads: 4,
    siteVisitsCount: 15,
    completedLeads: 0,
    salesTarget: 20000000,
    salesAchieved: 0,
    password: '',
    avatar: '',
  });

  const [editForm, setEditForm] = useState<Staff | null>(null);

  // Dynamic Roles List from Roles Settings Manager
  const rolesList = useMemo(() => {
    try {
      const stored = getStoredRoles().map(r => r.name);
      return Array.from(new Set([...stored, 'Super Admin', 'Director', 'Branch Head', 'Sales Manager', 'Sales Executive', 'Telecaller', 'Accountant']));
    } catch (e) {
      return ['Super Admin', 'Director', 'Branch Head', 'Sales Manager', 'Sales Executive', 'Telecaller', 'Accountant'];
    }
  }, []);

  // Employee assignable roles (Item 15: add Branch Head, remove Super Admin & Director)
  const staffAssignableRoles = useMemo(() => {
    return rolesList.filter(r => r !== 'Super Admin' && r !== 'Director');
  }, [rolesList]);

  // Admin Reset / Change Password Modal state
  const [resetModalStaff, setResetModalStaff] = useState<Staff | null>(null);
  const [generatedTempPass, setGeneratedTempPass] = useState<string>('');
  const [copiedTempPass, setCopiedTempPass] = useState<boolean>(false);
  const [requireForceChange, setRequireForceChange] = useState<boolean>(false);

  const handleOpenResetPassword = (staff: Staff) => {
    setResetModalStaff(staff);
    const temp = generateTemporaryPassword();
    setGeneratedTempPass(temp);
    setCopiedTempPass(false);
    setRequireForceChange(false);
  };

  const handleConfirmResetPassword = () => {
    if (!resetModalStaff || !generatedTempPass) return;
    if (generatedTempPass.trim().length < 6) {
      alert('New password must be at least 6 characters long.');
      return;
    }
    const { updatedStaff, temporaryPassword } = adminResetStaffPassword(
      resetModalStaff,
      generatedTempPass,
      requireForceChange
    );
    updateStoredStaff(updatedStaff);
    onUpdateStaff(updatedStaff);
    const employeeName = updatedStaff.name;
    setResetModalStaff(null);
    alert(
      requireForceChange
        ? `Temporary password set for ${employeeName}.\n\nNew Password: ${temporaryPassword}\n\nAll old passwords have been disabled. User will be asked to choose a new password on next login.`
        : `Password updated for ${employeeName}.\n\nNew Password: ${temporaryPassword}\n\nThis is now their active password and all previous/default passwords no longer work.`
    );
  };

  // Lead Transfer Modal state (Item 11: Lead transfer for absent employee)
  const [isTransferModalOpen, setIsTransferModalOpen] = useState(false);
  const [transferFromStaffId, setTransferFromStaffId] = useState('');
  const [transferToStaffId, setTransferToStaffId] = useState('');
  const [transferReason, setTransferReason] = useState('Employee Absent Today');
  const [transferFeedback, setTransferFeedback] = useState('');

  // Lock background page scroll whenever any StaffView modal is open
  useBodyScrollLock(Boolean(isAddModalOpen || isEditModalOpen || isTransferModalOpen || viewingStaffModal || resetModalStaff));

  // Unique locations and departments for filters
  const locationsList = ['All', ...Array.from(new Set(allStaff.map(s => s.location).filter(Boolean)))];
  const departmentsList = ['All', ...Array.from(new Set(allStaff.map(s => s.department).filter(Boolean)))];

  const isAdminViewer = isSuperAdminOrDirector(currentUser);
  const isBranchHeadViewer = !isAdminViewer && isActualBranchHeadUser(currentUser);
  const viewerBranchLower = resolveCanonicalBranchForTarget(currentUser).toLowerCase();

  // Filter staff based on role scope (Admin: all, Branch Head: own branch, Staff: own record only) and search/filters
  const filteredStaff = allStaff.filter(s => {
    if (!isAdminViewer) {
      if (isBranchHeadViewer && viewerBranchLower && viewerBranchLower !== 'head office' && viewerBranchLower !== 'all') {
        const sBranchLower = resolveCanonicalBranchForTarget(s).toLowerCase();
        if (sBranchLower !== viewerBranchLower && s.id !== currentUser?.id) {
          return false;
        }
      } else if (s.id !== currentUser?.id) {
        return false;
      }
    }

    const matchesSearch = 
      s.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
      s.designation.toLowerCase().includes(searchQuery.toLowerCase()) ||
      s.phone.includes(searchQuery) ||
      (s.location && s.location.toLowerCase().includes(searchQuery.toLowerCase())) ||
      (s.idNo && s.idNo.includes(searchQuery));
    
    const matchesLocation = selectedLocation === 'All' || s.location === selectedLocation;
    const matchesDept = selectedDepartment === 'All' || s.department === selectedDepartment;

    return matchesSearch && matchesLocation && matchesDept;
  });

  const isTelecallerRole = (role?: string) => String(role || '').toLowerCase().includes('telecaller');

  const syncEmployeeTargetRecord = (
    member: Staff,
    salesTargetNum: number,
    bookingsTargetNum: number,
    siteVisitTargetNum: number,
    updatedStaffPool?: Staff[]
  ) => {
    const now = new Date();
    const curMonthKey = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
    const existingMap = getStoredEmployeeTargets();
    const revCollection = Math.round(salesTargetNum * 0.3);
    const targetCfg: EmployeeTargetConfig = {
      staffId: member.id,
      staffName: member.name,
      targetMonth: curMonthKey,
      salesTarget: salesTargetNum,
      revenueTarget: revCollection,
      bookingUnitsTarget: bookingsTargetNum,
      siteVisitsTarget: siteVisitTargetNum,
      callsTargetPerDay: 40,
      cashCollectionsTarget: revCollection
    };
    const nextMap = {
      ...existingMap,
      [`${curMonthKey}_${member.id}`]: targetCfg,
      [member.id]: targetCfg,
      [(member.name || '').toLowerCase()]: targetCfg
    };
    saveStoredEmployeeTargets(nextMap, {
      staffList: updatedStaffPool,
      periodKey: curMonthKey,
    });
  };

  // Submission handles
  const handleAddSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!addForm.name || !addForm.email) {
      alert('Name and Email are required.');
      return;
    }

    const tempPassword = addForm.password?.trim() || generateTemporaryPassword();
    const passwordHash = hashPassword(tempPassword);
    const assignedBranch = (addForm.location || 'Palghar').trim();
    const salesTargetNum = Number(addForm.salesTarget) || 0;
    const isTelecaller = isTelecallerRole(addForm.role);
    const bookingsTargetNum = isTelecaller ? 0 : (Number(addForm.targetLeads) || 0);
    const siteVisitTargetNum = isTelecaller ? (Number(addForm.siteVisitsCount) || 0) : 15;
    const newStaffId = `emp_${Date.now()}`;

    const newMember: Staff = {
      ...addForm,
      id: newStaffId,
      location: assignedBranch,
      branch: assignedBranch,
      salesTarget: salesTargetNum,
      targetLeads: bookingsTargetNum,
      siteVisitsCount: siteVisitTargetNum,
      passwordHash,
      mustChangePassword: true,
      temporaryPasswordIssuedAt: new Date().toISOString(),
      avatar: addForm.avatar.trim() || createInitialsAvatar(addForm.name || 'New Staff', '00AFD1'),
    };
    delete (newMember as any).password;

    const nextStaffPool = [newMember, ...allStaff.filter(s => s.id !== newMember.id)];
    updateStoredStaff(newMember);
    onAddStaff(newMember);
    syncEmployeeTargetRecord(newMember, salesTargetNum, bookingsTargetNum, siteVisitTargetNum, nextStaffPool);

    setIsAddModalOpen(false);
    // Reset add form
    setAddForm({
      name: '',
      email: '',
      phone: '',
      designation: 'Sales Executive',
      role: 'Sales Executive',
      status: 'Active',
      joiningDate: new Date().toISOString().split('T')[0],
      idNo: '',
      location: 'Palghar',
      targetLeads: 4,
      siteVisitsCount: 15,
      completedLeads: 0,
      salesTarget: 20000000,
      salesAchieved: 0,
      password: '',
      avatar: '',
    });
    alert(`New staff employee registered in ${assignedBranch} Branch with target synced.\n\nTemporary Password: ${tempPassword}\n\nPassword stored securely as a bcrypt hash. User will be forced to change password on next login.`);
  };

  const handleExecuteLeadTransfer = (e: React.FormEvent) => {
    e.preventDefault();
    if (!transferFromStaffId || !transferToStaffId) {
      alert('Please select both the absent employee and the substitute employee.');
      return;
    }
    if (transferFromStaffId === transferToStaffId) {
      alert('Source and destination employee cannot be the same.');
      return;
    }

    const fromStaff = allStaff.find(s => s.id === transferFromStaffId);
    const toStaff = allStaff.find(s => s.id === transferToStaffId);
    if (!fromStaff || !toStaff) return;

    const fromNameLower = fromStaff.name.toLowerCase();
    
    // Find all leads assigned to fromStaff
    const leadsToTransfer = leads.filter(l => {
      const assignedId = l.assignedStaffId;
      const assignedName = (l.assignedTo || '').toLowerCase();
      return assignedId === fromStaff.id || assignedName === fromNameLower;
    });

    if (leadsToTransfer.length === 0) {
      alert(`No assigned leads found for ${fromStaff.name}.`);
      return;
    }

    // Update localStorage maps
    const nowStr = formatDate(new Date());

    leadsToTransfer.forEach(lead => {
      const updatedLead: Lead = {
        ...lead,
        assignedStaffId: toStaff.id,
        assignedTo: toStaff.name,
        changeLogs: [
          {
            id: `log_trf_${Date.now()}_${Math.floor(Math.random() * 1000)}`,
            timestamp: nowStr,
            user: currentUser.name,
            role: currentUser.role,
            action: 'Lead Transferred (Staff Absence)',
            details: `Lead reassigned from ${fromStaff.name} to ${toStaff.name}. Reason: ${transferReason}`
          },
          ...(lead.changeLogs || [])
        ]
      };

      if (onUpdateLead) {
        onUpdateLead(updatedLead);
      }
    });

    window.dispatchEvent(new CustomEvent('growmore_lead_updated'));

    setTransferFeedback(`✅ Successfully transferred ${leadsToTransfer.length} leads from ${fromStaff.name} to ${toStaff.name}!`);
    setTimeout(() => {
      setTransferFeedback('');
      setIsTransferModalOpen(false);
    }, 2500);
  };

  const handleEditSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (editForm) {
      const assignedBranch = (editForm.location || editForm.branch || 'Palghar').trim();
      const salesTargetNum = Number(editForm.salesTarget) || 0;
      const isTelecaller = isTelecallerRole(editForm.role);
      const bookingsTargetNum = isTelecaller ? 0 : (Number(editForm.targetLeads) || 0);
      const siteVisitTargetNum = isTelecaller ? (Number(editForm.siteVisitsCount) || 0) : (Number(editForm.siteVisitsCount) || 15);
      const sanitized: Staff = {
        ...editForm,
        avatar: editForm.avatar?.trim() || createInitialsAvatar(editForm.name || 'Staff', '00AFD1'),
        location: assignedBranch,
        branch: assignedBranch,
        salesTarget: salesTargetNum,
        targetLeads: bookingsTargetNum,
        siteVisitsCount: siteVisitTargetNum
      };
      const nextStaffPool = allStaff.map(s => s.id === sanitized.id ? sanitized : s);
      updateStoredStaff(sanitized);
      onUpdateStaff(sanitized);
      syncEmployeeTargetRecord(sanitized, salesTargetNum, bookingsTargetNum, siteVisitTargetNum, nextStaffPool);
      setIsEditModalOpen(false);
      alert(`Updated personnel settings & targets for ${sanitized.name}. Branch: ${assignedBranch}`);
    }
  };

  // Helper to extract employee initials
  const getInitials = (name: string) => {
    if (!name) return 'EM';
    const parts = name.trim().split(' ').filter(Boolean);
    if (parts.length >= 2) {
      return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
    }
    return name.substring(0, 2).toUpperCase();
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 bg-white p-5 rounded-2xl border border-slate-200 shadow-xs">
        <div>
          <h2 className="text-xl font-bold text-slate-900 flex items-center gap-2">
            <Users className="w-5 h-5 text-emerald-600" />
            Staff & Personnel Directory ({allStaff.length} Members)
          </h2>
          <p className="text-xs text-slate-500 mt-1">
            Manage company directors, branch heads, sales executives, and telecallers across all branch locations.
          </p>
        </div>
        
        <div className="flex items-center gap-2">
          {currentUser.role === 'Super Admin' && isDemoModeAllowed() && (
            <button
              type="button"
              onClick={() => {
                if (!onUpdateLead) return;
                const confirmGlobal = window.confirm(
                  '🧹 Are you sure you want to clear extra assigned leads & extra follow-ups for ALL employees?\n\n' +
                  'This will unassign extra test/mock assigned leads and reset extra follow-up items for every employee.'
                );

                if (confirmGlobal) {
                  leads.forEach(lead => {
                    if (lead.assignedStaffId && lead.assignedStaffId !== 'unassigned') {
                      const updatedLead: Lead = {
                        ...lead,
                        assignedStaffId: 'unassigned',
                        assignedTo: 'Unassigned',
                        followUpHistory: [],
                        changeLogs: [{
                          id: `log_clean_global_${Date.now()}_${Math.random()}`,
                          timestamp: formatDate(new Date()),
                          user: currentUser.name,
                          role: currentUser.role,
                          action: 'Bulk Employee Leads & Followups Reset',
                          details: `Bulk reset: Extra assigned lead unassigned and follow-ups cleared for fresh start.`
                        }, ...(lead.changeLogs || [])]
                      };
                      delete updatedLead.nextFollowUpDate;
                      delete updatedLead.lastFollowUp;
                      onUpdateLead(updatedLead);
                    }
                  });
                  alert('✨ Successfully cleared extra assigned leads and follow-ups across all employees!');
                }
              }}
              className="flex items-center gap-1.5 text-xs font-bold bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 px-3.5 py-2.5 rounded-xl transition-all shadow-xs cursor-pointer"
            >
              🧹 Clear Extra Assigned Leads & Follow-ups
            </button>
          )}

          {currentUser.role === 'Super Admin' && (
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  setTransferFromStaffId('');
                  setIsTransferModalOpen(true);
                }}
                className="flex items-center gap-1.5 text-xs font-bold bg-amber-50 hover:bg-amber-100 text-amber-800 border border-amber-300 px-3.5 py-2.5 rounded-xl transition-all shadow-xs cursor-pointer"
              >
                <ArrowRightLeft className="w-4 h-4 text-amber-700" /> Transfer Leads (Absent / Leave)
              </button>
              <button
                type="button"
                onClick={() => setIsAddModalOpen(true)}
                className="flex items-center gap-2 text-xs font-bold bg-emerald-600 hover:bg-emerald-700 text-white px-4 py-2.5 rounded-xl transition-all shadow-md shadow-emerald-600/10 cursor-pointer"
              >
                <Plus className="w-4 h-4" /> Recruit Employee
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Controls: Search and Filters */}
      <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-xs flex flex-col md:flex-row gap-3 items-center justify-between">
        <div className="relative w-full md:w-80">
          <Search className="w-4 h-4 absolute left-3 top-3 text-slate-400" />
          <input
            type="text"
            placeholder="Search by name, designation, phone, location..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="w-full pl-9 pr-4 py-2 text-xs bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:border-emerald-500 text-slate-800"
          />
        </div>

        <div className="flex flex-wrap gap-2 w-full md:w-auto items-center">
          <div className="flex items-center gap-1 text-xs text-slate-500 font-medium">
            <MapPin className="w-3.5 h-3.5 text-slate-400" />
            <span>Branch:</span>
            <select
              value={selectedLocation}
              onChange={(e) => setSelectedLocation(e.target.value)}
              className="bg-slate-50 border border-slate-200 rounded-lg px-2.5 py-1.5 text-xs text-slate-700 font-semibold focus:outline-none focus:border-emerald-500"
            >
              {locationsList.map(loc => (
                <option key={loc} value={loc}>{loc}</option>
              ))}
            </select>
          </div>

          {/* View Mode Switcher (Boxes / Cards vs Table View) */}
          <div className="flex items-center gap-1 bg-slate-100 p-1 rounded-xl border border-slate-200 shrink-0 ml-2">
            <button
              type="button"
              onClick={() => setViewMode('grid')}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                viewMode === 'grid' ? 'bg-white text-slate-900 shadow-2xs font-extrabold' : 'text-slate-500 hover:text-slate-800'
              }`}
              title="Boxes / Cards View"
            >
              <LayoutGrid className="w-3.5 h-3.5 text-[#00AFD1]" />
              <span>Tiles / Boxes</span>
            </button>
            <button
              type="button"
              onClick={() => setViewMode('table')}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                viewMode === 'table' ? 'bg-white text-slate-900 shadow-2xs font-extrabold' : 'text-slate-500 hover:text-slate-800'
              }`}
              title="Table View"
            >
              <List className="w-3.5 h-3.5 text-[#00AFD1]" />
              <span>Table</span>
            </button>
          </div>
        </div>
      </div>

      {/* Render Employees in Selected View (Grid vs Table) */}
      {viewMode === 'table' ? (
        <div className="bg-white border border-slate-200 rounded-2xl shadow-xs overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-slate-500 font-bold uppercase tracking-wider text-[10px]">
                  <th className="px-4 py-3 min-w-[180px]">EMPLOYEE USER</th>
                  <th className="px-4 py-3 min-w-[150px]">ROLE & DESIGNATION</th>
                  <th className="px-4 py-3 min-w-[120px]">LOCATION / BRANCH</th>
                  <th className="px-4 py-3 min-w-[150px]">CONTACT DETAILS</th>
                  <th className="px-4 py-3 min-w-[120px]">ASSIGNED LEADS</th>
                  <th className="px-4 py-3 min-w-[120px]">TOTAL VISITS</th>
                  <th className="px-4 py-3 min-w-[130px]">24H FOLLOW-UPS</th>
                  <th className="px-4 py-3 min-w-[80px]">STATUS</th>
                  <th className="px-4 py-3 text-right min-w-[140px]">ACTIONS</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 font-medium">
                {filteredStaff.length === 0 ? (
                  <tr>
                    <td colSpan={9} className="px-4 py-8 text-center text-xs text-slate-400 font-medium">
                      No personnel found matching search filter.
                    </td>
                  </tr>
                ) : (
                  filteredStaff.map((staff) => {
                    const metrics = getStaffMetrics(staff);
                    return (
                      <tr key={staff.id} className="hover:bg-slate-50/80 transition-colors">
                        {/* Column 1: Employee */}
                        <td className="px-4 py-3">
                          <div className="flex items-center gap-3">
                            {staff.avatar ? (
                              <img src={staff.avatar} alt={staff.name} className="w-9 h-9 rounded-xl object-cover border border-slate-200 shrink-0" />
                            ) : (
                              <div className="w-9 h-9 rounded-xl bg-gradient-to-tr from-emerald-600 to-teal-500 text-white font-black text-xs flex items-center justify-center shrink-0">
                                {getInitials(staff.name)}
                              </div>
                            )}
                            <div>
                              <h4 className="font-bold text-slate-900 text-xs">{staff.name}</h4>
                              <p className="text-[10px] text-slate-400 font-mono">ID #{staff.idNo || staff.id.replace('emp_', '')}</p>
                            </div>
                          </div>
                        </td>

                        {/* Column 2: Role & Designation */}
                        <td className="px-4 py-3">
                          <p className="font-bold text-slate-800 text-xs">{staff.designation}</p>
                          <div className="flex items-center gap-1.5 mt-0.5">
                            <span className="text-[9px] font-bold bg-slate-100 text-slate-700 px-1.5 py-0.5 rounded">
                              {staff.role}
                            </span>
                            <span className="text-[9px] text-slate-400">{staff.department}</span>
                          </div>
                        </td>

                        {/* Column 3: Location / Branch */}
                        <td className="px-4 py-3">
                          <span className="inline-flex items-center gap-1 text-xs font-bold text-teal-700 bg-teal-50 border border-teal-200/60 px-2 py-0.5 rounded-lg">
                            <MapPin className="w-3 h-3 text-teal-600" />
                            {staff.location || 'Palghar'}
                          </span>
                        </td>

                        {/* Column 4: Contact Details */}
                        <td className="px-4 py-3 space-y-0.5 text-[11px]">
                          <p className="text-slate-600 flex items-center gap-1 truncate max-w-[180px]">
                            <Mail className="w-3 h-3 text-slate-400" /> {staff.email}
                          </p>
                          <p className="text-slate-800 font-mono flex items-center gap-1 font-semibold whitespace-nowrap">
                            <Phone className="w-3 h-3 text-emerald-600 shrink-0" /> <span className="whitespace-nowrap font-mono">{staff.phone}</span>
                          </p>
                        </td>

                        {/* Column 5: Assigned Leads */}
                        <td className="px-4 py-3">
                          <button
                            onClick={() => {
                              setViewingStaffModal(staff);
                              setStaffLeadSearch('');
                              setStaffLeadStatus('All');
                            }}
                            className="px-2.5 py-1 bg-emerald-50 hover:bg-emerald-100 text-emerald-700 font-bold rounded-lg border border-emerald-200 transition-all cursor-pointer inline-flex items-center gap-1 text-[11px]"
                          >
                            <Users className="w-3 h-3 text-emerald-600" />
                            <span>{metrics.assignedCount} Leads</span>
                          </button>
                        </td>

                        {/* Column 6: Total Visits */}
                        <td className="px-4 py-3">
                          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 bg-purple-50 text-purple-700 font-bold rounded-lg border border-purple-200/60 text-[11px] shadow-3xs">
                            <Compass className="w-3 h-3 text-purple-600" />
                            <span>{metrics.totalVisits} Visits</span>
                          </span>
                        </td>

                        {/* Column 7: 24h Follow-ups */}
                        <td className="px-4 py-3">
                          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 bg-amber-50 text-amber-800 font-bold rounded-lg border border-amber-200/60 text-[11px] shadow-3xs">
                            <Clock className="w-3 h-3 text-amber-600" />
                            <span>{metrics.last24hFollowups} Follow-ups</span>
                          </span>
                        </td>

                        {/* Column 8: Status */}
                        <td className="px-4 py-3">
                          <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full border ${
                            staff.status === 'Active' ? 'bg-emerald-50 text-emerald-700 border-emerald-200' : 'bg-slate-100 text-slate-500 border-slate-200'
                          }`}>
                            {staff.status}
                          </span>
                        </td>

                        {/* Column 7: Actions */}
                        <td className="px-4 py-3 text-right">
                          <div className="flex items-center justify-end gap-1.5">
                            <button
                              onClick={() => {
                                if (onViewChange) {
                                  onViewChange(`staff-profile&staffId=${staff.id}`);
                                } else {
                                  window.location.search = `?view=staff-profile&staffId=${staff.id}`;
                                }
                              }}
                              className="p-1.5 bg-slate-100 hover:bg-[#00AFD1] hover:text-white text-slate-600 rounded-lg transition-colors cursor-pointer"
                              title="Separate URL Page"
                            >
                              🌐
                            </button>
                            {currentUser.role === 'Super Admin' && (
                              <>
                                <button
                                  onClick={() => {
                                    setEditForm(staff);
                                    setIsEditModalOpen(true);
                                  }}
                                  className="p-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-lg transition-colors cursor-pointer"
                                  title="Adjust Settings"
                                >
                                  <Edit3 className="w-3.5 h-3.5" />
                                </button>
                                <button
                                  onClick={() => onDeleteStaff(staff.id)}
                                  className="p-1.5 bg-rose-50 hover:bg-rose-100 text-rose-600 rounded-lg transition-colors cursor-pointer"
                                  title="Suspend Account"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              </>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      ) : (
        /* Grid of employees (Tiles / Boxes) */
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {filteredStaff.map((staff) => {
            const staffBooked = leads.filter(l => {
              if (!isBookingConfirmed(l) || isCancelledBookingRecord(l)) return false;
              const appSt = String(l.bookingApprovalStatus || '').toLowerCase().trim();
              if (appSt === 'rejected') return false;
              return doesLeadBookingMatchStaff(l, staff);
            });

            const staffRealAchieved = staffBooked.reduce((acc, l) => {
              return acc + resolveOfficialAgreementValue(l);
            }, 0);

            const now = new Date();
            const curMonthKey = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
            const resolvedTarget = resolveEmployeeTarget(staff, employeeTargetsMap, curMonthKey);
            const displayAchieved = staffRealAchieved;
            const staffSalesTarget = resolvedTarget.salesTarget ?? staff.salesTarget ?? 0;

            const salesPct = staffSalesTarget > 0
              ? Math.round((displayAchieved / staffSalesTarget) * 100)
              : 0;

            return (
              <div 
                key={staff.id}
                className="bg-white border border-slate-200 p-5 rounded-2xl shadow-xs relative flex flex-col justify-between hover:shadow-md transition-all"
              >
                {/* Top badges */}
                <div className="absolute top-4 right-4 flex items-center gap-1.5">
                  {staff.idNo && staff.idNo !== '-' && (
                    <span className="text-[9px] font-extrabold px-2 py-0.5 rounded-full bg-slate-100 text-slate-600 border border-slate-200">
                      ID #{staff.idNo}
                    </span>
                  )}
                  <span className={`text-[9px] font-bold px-2 py-0.5 rounded-full border ${
                    staff.status === 'Active' ? 'bg-emerald-50 text-emerald-700 border-emerald-200/55' : 'bg-slate-100 text-slate-500 border-slate-200'
                  }`}>
                    {staff.status}
                  </span>
                </div>

                {/* Profile Card Header */}
                <div className="flex items-start gap-3 pb-4 border-b border-slate-100 pr-16">
                  {staff.avatar ? (
                    <img 
                      src={staff.avatar} 
                      alt={staff.name} 
                      className="w-12 h-12 rounded-xl object-cover object-top border border-slate-200 shadow-xs shrink-0" 
                    />
                  ) : (
                    <div className="w-12 h-12 rounded-xl bg-gradient-to-tr from-emerald-600 to-teal-500 text-white font-black text-sm flex items-center justify-center border border-emerald-400/30 shadow-xs shrink-0">
                      {getInitials(staff.name)}
                    </div>
                  )}
                  <div>
                    <h4 className="text-sm font-bold text-slate-900">{staff.name}</h4>
                    <p className="text-xs text-emerald-700 font-semibold mt-0.5">{staff.designation}</p>
                    <div className="flex items-center gap-1.5 mt-1.5 flex-wrap">
                      <span className="inline-block text-[9px] font-bold bg-slate-100 text-slate-700 border border-slate-200 px-1.5 py-0.5 rounded-md">
                        {staff.role}
                      </span>
                      {staff.location && (
                        <span className="inline-flex items-center gap-0.5 text-[9px] font-bold bg-teal-50 text-teal-700 border border-teal-200/50 px-1.5 py-0.5 rounded-md">
                          <MapPin className="w-2.5 h-2.5 text-teal-600" />
                          {staff.location}
                        </span>
                      )}
                    </div>
                  </div>
                </div>

                {/* Contact info block */}
                <div className="py-4 space-y-1.5 text-xs text-slate-600">
                  <p className="flex items-center gap-2 truncate">
                    <Mail className="w-3.5 h-3.5 text-slate-400" /> {staff.email}
                  </p>
                  <p className="flex items-center gap-2 font-mono font-semibold text-slate-800 whitespace-nowrap">
                    <Phone className="w-3.5 h-3.5 text-emerald-600 shrink-0" /> <span className="whitespace-nowrap font-mono">{staff.phone}</span>
                  </p>
                  <div className="pt-1.5 pb-0.5 flex flex-wrap items-center justify-between gap-1.5 border-t border-slate-100">
                    {staff.mustChangePassword ? (
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-slate-100 border border-slate-200 text-slate-700 font-medium text-[10px]">
                        <KeyRound className="w-3 h-3 text-slate-500 shrink-0" />
                        <span>Temp Password Active</span>
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-slate-50 border border-slate-200 text-slate-600 font-medium text-[10px]">
                        <ShieldCheck className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                        <span>Credentials Hashed (bcrypt)</span>
                      </span>
                    )}
                    {currentUser.role === 'Super Admin' && (
                      <button
                        type="button"
                        onClick={() => handleOpenResetPassword(staff)}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-indigo-50 hover:bg-indigo-100 text-indigo-700 border border-indigo-200 text-[10.5px] font-extrabold cursor-pointer transition-colors shadow-2xs"
                        title={`Reset password for ${staff.name}`}
                      >
                        <KeyRound className="w-3 h-3 text-indigo-600" />
                        <span>Reset Password</span>
                      </button>
                    )}
                  </div>
                  <p className="flex justify-between items-center text-[10px] text-slate-500 pt-1.5 border-t border-slate-50">
                    <span>Joined: {staff.joiningDate}</span>
                    {isTelecallerRole(staff.role) ? (
                      <span>Site Visit Target: {staff.siteVisitsCount || 0}</span>
                    ) : (
                      <span>Bookings Target: {staff.targetLeads || 0}</span>
                    )}
                  </p>
                </div>

                {/* Target progress indicators for Sales (visible strictly to Admin, Branch Head, or the staff member themselves) */}
                {staff.salesTarget !== undefined && !isAccountStaff(staff) && (isAdminViewer || isBranchHeadViewer || staff.id === currentUser?.id) && (
                  <div className="bg-slate-50 p-3 rounded-xl border border-slate-200 space-y-2 mb-4">
                    <div className="flex justify-between text-[10px] font-bold">
                      <span className="text-slate-500 flex items-center gap-1"><Target className="w-3.5 h-3.5 text-emerald-600" /> Target Progress</span>
                      <span className="text-slate-700">{salesPct}%</span>
                    </div>
                    <div className="w-full bg-slate-200 h-1.5 rounded-full overflow-hidden">
                      <div className="bg-emerald-600 h-full rounded-full" style={{ width: `${Math.min(100, Math.max(0, salesPct))}%` }} />
                    </div>
                    <div className="flex justify-between text-[9px] font-medium text-slate-500 font-mono">
                      <span>Achieved: {formatINRCompact(displayAchieved)}</span>
                      <span>Target: {formatINRCompact(staffSalesTarget)}</span>
                    </div>
                  </div>
                )}

                {/* 🧭 Total Visits & ⏳ Last 24h Follow-up Metrics Cards */}
                {(() => {
                  const staffMetrics = getStaffMetrics(staff);
                  return (
                    <div className="grid grid-cols-2 gap-2 my-2.5">
                      <div className="bg-purple-50/90 border border-purple-200/80 rounded-xl p-2.5 space-y-0.5 shadow-3xs">
                        <span className="text-[9.5px] font-black text-purple-700 uppercase tracking-wider flex items-center gap-1">
                          <Compass className="w-3 h-3 text-purple-600" /> TOTAL VISITS
                        </span>
                        <p className="text-sm font-black text-purple-950 font-mono">
                          {staffMetrics.totalVisits} <span className="text-[10px] font-bold text-purple-600 font-sans">Visits</span>
                        </p>
                      </div>

                      <div className="bg-amber-50/90 border border-amber-200/80 rounded-xl p-2.5 space-y-0.5 shadow-3xs">
                        <span className="text-[9.5px] font-black text-amber-800 uppercase tracking-wider flex items-center gap-1">
                          <Clock className="w-3 h-3 text-amber-600" /> 24H FOLLOW-UPS
                        </span>
                        <p className="text-sm font-black text-amber-950 font-mono">
                          {staffMetrics.last24hFollowups} <span className="text-[10px] font-bold text-amber-700 font-sans">Logs</span>
                        </p>
                      </div>
                    </div>
                  );
                })()}

                {/* Assigned Lead Pipeline & View Leads Button */}
                {(() => {
                  const assignedCount = leads.filter(l => l.assignedStaffId === staff.id).length;
                  return (
                    <div className="mt-3 pt-3 border-t border-slate-100 space-y-2">
                      <div className="flex items-center justify-between text-xs font-bold bg-emerald-50/80 text-emerald-900 px-3 py-1.5 rounded-xl border border-emerald-200/50">
                        <span className="flex items-center gap-1">
                          <Users className="w-3.5 h-3.5 text-emerald-600" /> Assigned Leads
                        </span>
                        <span className="bg-emerald-600 text-white text-[10px] font-extrabold px-2 py-0.5 rounded-full">
                          {assignedCount} Leads
                        </span>
                      </div>

                      <div className="grid grid-cols-2 gap-2">
                        <button
                          onClick={() => {
                            if (onViewChange) {
                              onViewChange(`staff-profile&staffId=${staff.id}`);
                            } else {
                              window.location.search = `?view=staff-profile&staffId=${staff.id}`;
                            }
                          }}
                          className="py-2 bg-[#00AFD1] hover:bg-[#00AFD1]/90 text-white font-bold rounded-xl text-xs flex items-center justify-center gap-1 transition-all shadow-xs cursor-pointer"
                          title={`Open dedicated URL page for ${staff.name}`}
                        >
                          <span>🌐 Separate URL Page</span>
                        </button>

                        <button
                          onClick={() => {
                            setViewingStaffModal(staff);
                            setStaffLeadSearch('');
                            setStaffLeadStatus('All');
                          }}
                          className="py-2 bg-slate-900 hover:bg-emerald-600 text-white font-bold rounded-xl text-xs flex items-center justify-center gap-1 transition-all shadow-xs cursor-pointer"
                        >
                          <span>View Leads ({assignedCount})</span>
                        </button>
                      </div>
                    </div>
                  );
                })()}

                {/* Super Admin administrative actions */}
                {currentUser.role === 'Super Admin' && (
                  <div className="flex flex-wrap gap-2 justify-end pt-2 border-t border-slate-100 text-xs mt-2">
                    <button
                      type="button"
                      onClick={() => handleOpenResetPassword(staff)}
                      className="flex items-center gap-1 px-2.5 py-1.5 bg-indigo-50 hover:bg-indigo-100 text-indigo-700 rounded-lg font-bold cursor-pointer transition-all border border-indigo-200"
                      title={`Reset password and force password change on next login for ${staff.name}`}
                    >
                      <KeyRound className="w-3.5 h-3.5 text-indigo-600" /> Reset Password
                    </button>
                    <button
                      onClick={() => {
                        setTransferFromStaffId(staff.id);
                        setIsTransferModalOpen(true);
                      }}
                      className="flex items-center gap-1 px-2.5 py-1.5 bg-amber-50 hover:bg-amber-100 text-amber-800 rounded-lg font-bold cursor-pointer transition-all border border-amber-200"
                      title="Transfer leads if absent"
                    >
                      <ArrowRightLeft className="w-3.5 h-3.5 text-amber-600" /> Transfer Leads
                    </button>
                    <button
                      onClick={() => {
                        setEditForm(staff);
                        setIsEditModalOpen(true);
                      }}
                      className="flex items-center gap-1 px-3 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-600 hover:text-slate-800 rounded-lg font-bold cursor-pointer transition-all"
                    >
                      <Edit3 className="w-3.5 h-3.5" /> Adjust
                    </button>
                    <button
                      onClick={() => onDeleteStaff(staff.id)}
                      className="flex items-center gap-1 px-3 py-1.5 bg-rose-50 hover:bg-rose-100 text-rose-600 rounded-lg font-bold cursor-pointer transition-all"
                    >
                      <Trash2 className="w-3.5 h-3.5" /> Suspend
                    </button>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* Add Staff Modal */}
      {isAddModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/45 backdrop-blur-sm flex items-center justify-center p-3 sm:p-4 overscroll-contain">
          <div className="bg-white border border-slate-200 rounded-2xl w-full max-w-md max-h-[90vh] flex flex-col overflow-hidden shadow-2xl">
            <div className="flex justify-between items-center px-5 sm:px-6 py-4 border-b border-slate-200 shrink-0">
              <h3 className="text-sm font-extrabold text-slate-900 flex items-center gap-1.5">
                <Plus className="w-4.5 h-4.5 text-emerald-600" />
                Recruit Team Personnel
              </h3>
              <button type="button" onClick={() => setIsAddModalOpen(false)} className="p-1 rounded text-slate-400 hover:text-slate-800 cursor-pointer">
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleAddSubmit} className="flex flex-col flex-1 min-h-0 text-xs">
              <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain p-5 sm:p-6 space-y-4">
              <div>
                <label className="block text-slate-500 font-medium mb-1.5">Employee Name *</label>
                <input
                  type="text"
                  required
                  value={addForm.name}
                  onChange={(e) => setAddForm({...addForm, name: e.target.value})}
                  className="w-full bg-slate-50 border border-slate-200 text-slate-800 rounded-lg p-2.5 focus:border-emerald-500 focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-slate-500 font-medium mb-1.5">Corporate Email *</label>
                <input
                  type="email"
                  required
                  value={addForm.email}
                  onChange={(e) => setAddForm({...addForm, email: e.target.value})}
                  className="w-full bg-slate-50 border border-slate-200 text-slate-800 rounded-lg p-2.5 focus:border-emerald-500 focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-slate-500 font-medium mb-1.5">Phone Number</label>
                <input
                  type="text"
                  value={addForm.phone}
                  onChange={(e) => setAddForm({...addForm, phone: e.target.value})}
                  className="w-full bg-slate-50 border border-slate-200 text-slate-800 rounded-lg p-2.5 focus:border-emerald-500 focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-slate-500 font-medium mb-1.5">Designation</label>
                <input
                  type="text"
                  value={addForm.designation}
                  onChange={(e) => setAddForm({...addForm, designation: e.target.value})}
                  className="w-full bg-slate-50 border border-slate-200 text-slate-800 rounded-lg p-2.5 focus:border-emerald-500 focus:outline-none"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-slate-500 font-medium mb-1.5">Branch Location</label>
                  <select
                    value={addForm.location}
                    onChange={(e) => setAddForm({...addForm, location: e.target.value})}
                    className="w-full bg-slate-50 border border-slate-200 text-slate-800 rounded-lg p-2.5 focus:border-emerald-500 focus:outline-none font-bold"
                  >
                    <option value="Boisar">Boisar Branch</option>
                    <option value="Palghar">Palghar Branch</option>
                    <option value="Virar">Virar Branch</option>
                    <option value="Saphale">Saphale Branch</option>
                    <option value="Head Office">Head Office</option>
                  </select>
                </div>
                <div>
                  <label className="block text-slate-500 font-medium mb-1.5">ID No</label>
                  <input
                    type="text"
                    placeholder="e.g. 1, 2, 3..."
                    value={addForm.idNo}
                    onChange={(e) => setAddForm({...addForm, idNo: e.target.value})}
                    className="w-full bg-slate-50 border border-slate-200 text-slate-800 rounded-lg p-2.5 focus:border-emerald-500 focus:outline-none font-mono"
                  />
                </div>
              </div>

              <div>
                <label className="block text-slate-500 font-medium mb-1.5">Access Authorization Role *</label>
                <select
                  value={addForm.role}
                  onChange={(e) => setAddForm({...addForm, role: e.target.value as any})}
                  className="w-full bg-slate-50 border border-slate-200 text-slate-700 rounded-lg p-2.5 focus:border-emerald-500 focus:outline-none"
                >
                  {staffAssignableRoles.map(r => (
                    <option key={r} value={r}>{r}</option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-slate-500 font-medium mb-1.5">Sales Target (₹)</label>
                  <input
                    type="number"
                    value={addForm.salesTarget}
                    onChange={(e) => setAddForm({...addForm, salesTarget: Number(e.target.value)})}
                    className="w-full bg-slate-50 border border-slate-200 text-slate-800 rounded-lg p-2.5 focus:border-emerald-500 focus:outline-none"
                  />
                </div>
                {isTelecallerRole(addForm.role) ? (
                  <div>
                    <label className="block text-slate-500 font-medium mb-1.5">Site Visit Target</label>
                    <input
                      type="number"
                      min={0}
                      value={addForm.siteVisitsCount}
                      onChange={(e) => setAddForm({...addForm, siteVisitsCount: Number(e.target.value)})}
                      className="w-full bg-slate-50 border border-slate-200 text-slate-800 rounded-lg p-2.5 focus:border-emerald-500 focus:outline-none"
                    />
                  </div>
                ) : (
                  <div>
                    <label className="block text-slate-500 font-medium mb-1.5">Bookings Target</label>
                    <input
                      type="number"
                      min={0}
                      value={addForm.targetLeads}
                      onChange={(e) => setAddForm({...addForm, targetLeads: Number(e.target.value)})}
                      className="w-full bg-slate-50 border border-slate-200 text-slate-800 rounded-lg p-2.5 focus:border-emerald-500 focus:outline-none"
                    />
                  </div>
                )}
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <div className="flex items-center justify-between mb-1.5">
                    <label className="text-slate-500 font-medium">Temporary Password</label>
                    <button
                      type="button"
                      onClick={() => setAddForm({...addForm, password: generateTemporaryPassword()})}
                      className="text-[10px] text-indigo-600 font-bold hover:underline cursor-pointer"
                    >
                      Generate New
                    </button>
                  </div>
                  <input
                    type="text"
                    placeholder="Auto-generated if blank"
                    value={addForm.password}
                    onChange={(e) => setAddForm({...addForm, password: e.target.value})}
                    className="w-full bg-slate-50 border border-slate-200 text-slate-800 rounded-lg p-2.5 focus:border-indigo-500 focus:outline-none font-mono"
                  />
                  <span className="text-[9.5px] text-slate-400 mt-1 block">Hashed via bcrypt. Forced change on first login.</span>
                </div>
                <div>
                  <label className="block text-slate-500 font-medium mb-1.5">Avatar / Photo URL (Optional)</label>
                  <input
                    type="text"
                    placeholder="https://..."
                    value={addForm.avatar}
                    onChange={(e) => setAddForm({...addForm, avatar: e.target.value})}
                    className="w-full bg-slate-50 border border-slate-200 text-slate-800 rounded-lg p-2.5 focus:border-emerald-500 focus:outline-none"
                  />
                </div>
              </div>
              </div>

              <div className="flex gap-2 justify-end px-5 sm:px-6 py-3.5 border-t border-slate-200 bg-slate-50/70 shrink-0">
                <button
                  type="button"
                  onClick={() => setIsAddModalOpen(false)}
                  className="px-4 py-2 text-slate-500 hover:text-slate-800 rounded-lg bg-slate-100 hover:bg-slate-200 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg font-bold shadow-md shadow-emerald-600/10 cursor-pointer"
                >
                  Confirm Registration
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Edit Staff Settings Modal */}
      {isEditModalOpen && editForm && (
        <div className="fixed inset-0 z-50 bg-slate-900/45 backdrop-blur-sm flex items-center justify-center p-3 sm:p-4 overscroll-contain">
          <div className="bg-white border border-slate-200 rounded-2xl w-full max-w-md max-h-[90vh] flex flex-col overflow-hidden shadow-2xl">
            <div className="flex justify-between items-center px-5 sm:px-6 py-4 border-b border-slate-200 shrink-0">
              <h3 className="text-sm font-extrabold text-slate-900 flex items-center gap-1.5">
                <Edit3 className="w-4.5 h-4.5 text-emerald-600" />
                Adjust Personnel Properties
              </h3>
              <button type="button" onClick={() => setIsEditModalOpen(false)} className="p-1 rounded text-slate-400 hover:text-slate-800 cursor-pointer">
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleEditSubmit} className="flex flex-col flex-1 min-h-0 text-xs">
              <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain p-5 sm:p-6 space-y-4">
              <div>
                <label className="block text-slate-500 font-medium mb-1.5">Name</label>
                <input
                  type="text"
                  required
                  value={editForm.name}
                  onChange={(e) => setEditForm({...editForm, name: e.target.value})}
                  className="w-full bg-slate-50 border border-slate-200 text-slate-800 rounded-lg p-2.5 focus:border-emerald-500 focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-slate-500 font-medium mb-1.5">Designation</label>
                <input
                  type="text"
                  required
                  value={editForm.designation}
                  onChange={(e) => setEditForm({...editForm, designation: e.target.value})}
                  className="w-full bg-slate-50 border border-slate-200 text-slate-800 rounded-lg p-2.5 focus:border-emerald-500 focus:outline-none"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-slate-500 font-medium mb-1.5">Branch Location</label>
                  <select
                    value={editForm.location || 'Palghar'}
                    onChange={(e) => setEditForm({...editForm, location: e.target.value, branch: e.target.value})}
                    className="w-full bg-slate-50 border border-slate-200 text-slate-800 rounded-lg p-2.5 focus:border-emerald-500 focus:outline-none font-bold"
                  >
                    <option value="Boisar">Boisar Branch</option>
                    <option value="Palghar">Palghar Branch</option>
                    <option value="Virar">Virar Branch</option>
                    <option value="Saphale">Saphale Branch</option>
                    <option value="Head Office">Head Office</option>
                  </select>
                </div>
                <div>
                  <label className="block text-slate-500 font-medium mb-1.5">ID No</label>
                  <input
                    type="text"
                    value={editForm.idNo || ''}
                    onChange={(e) => setEditForm({...editForm, idNo: e.target.value})}
                    className="w-full bg-slate-50 border border-slate-200 text-slate-800 rounded-lg p-2.5 focus:border-emerald-500 focus:outline-none font-mono"
                  />
                </div>
              </div>

              <div>
                <label className="block text-slate-500 font-medium mb-1.5">Portal Access Role</label>
                <select
                  value={editForm.role}
                  onChange={(e) => setEditForm({...editForm, role: e.target.value as any})}
                  className="w-full bg-slate-50 border border-slate-200 text-slate-700 rounded-lg p-2.5 focus:border-emerald-500 focus:outline-none"
                >
                  {staffAssignableRoles.map(r => (
                    <option key={r} value={r}>{r}</option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="flex flex-col justify-between p-2 rounded-xl bg-slate-50 border border-slate-200">
                  <span className="text-[10px] font-black uppercase text-slate-500 tracking-wider flex items-center gap-1">
                    <ShieldCheck className="w-3.5 h-3.5 text-emerald-600" /> Security
                  </span>
                  <p className="text-[10px] text-slate-500 mt-0.5">Password hashed with bcrypt. Plain text cannot be viewed.</p>
                  <button
                    type="button"
                    onClick={() => {
                      const target = editForm;
                      setIsEditModalOpen(false);
                      handleOpenResetPassword(target);
                    }}
                    className="mt-1 text-[11px] font-bold text-indigo-600 hover:text-indigo-800 flex items-center gap-1 cursor-pointer"
                  >
                    <KeyRound className="w-3 h-3" /> Reset Password →
                  </button>
                </div>
                <div>
                  <label className="block text-slate-500 font-medium mb-1.5">Avatar / Photo URL</label>
                  <input
                    type="text"
                    value={editForm.avatar || ''}
                    onChange={(e) => setEditForm({...editForm, avatar: e.target.value})}
                    placeholder="https://..."
                    className="w-full bg-slate-50 border border-slate-200 text-slate-800 rounded-lg p-2.5 focus:border-emerald-500 focus:outline-none"
                  />
                </div>
              </div>

              <div className="grid grid-cols-3 gap-2">
                <div>
                  <label className="block text-slate-500 font-medium mb-1.5 truncate" title="Sales Target">Target (₹)</label>
                  <input
                    type="number"
                    value={editForm.salesTarget || 0}
                    onChange={(e) => setEditForm({...editForm, salesTarget: Number(e.target.value)})}
                    className="w-full bg-slate-50 border border-slate-200 text-slate-800 rounded-lg p-2 focus:border-emerald-500 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-slate-500 font-medium mb-1.5 truncate" title="Sales Achieved">Achieved (₹)</label>
                  <input
                    type="number"
                    value={editForm.salesAchieved || 0}
                    onChange={(e) => setEditForm({...editForm, salesAchieved: Number(e.target.value)})}
                    className="w-full bg-slate-50 border border-slate-200 text-slate-800 rounded-lg p-2 focus:border-emerald-500 focus:outline-none font-mono"
                  />
                </div>
                {isTelecallerRole(editForm.role) ? (
                  <div>
                    <label className="block text-slate-500 font-medium mb-1.5 truncate" title="Site Visit Target">Site Visit Target</label>
                    <input
                      type="number"
                      min={0}
                      value={editForm.siteVisitsCount ?? 15}
                      onChange={(e) => setEditForm({...editForm, siteVisitsCount: Number(e.target.value)})}
                      className="w-full bg-slate-50 border border-slate-200 text-slate-800 rounded-lg p-2 focus:border-emerald-500 focus:outline-none font-mono"
                    />
                  </div>
                ) : (
                  <div>
                    <label className="block text-slate-500 font-medium mb-1.5 truncate" title="Bookings Target">Bookings Target</label>
                    <input
                      type="number"
                      min={0}
                      value={editForm.targetLeads || 0}
                      onChange={(e) => setEditForm({...editForm, targetLeads: Number(e.target.value)})}
                      className="w-full bg-slate-50 border border-slate-200 text-slate-800 rounded-lg p-2 focus:border-emerald-500 focus:outline-none font-mono"
                    />
                  </div>
                )}
              </div>
              </div>

              <div className="flex gap-2 justify-end px-5 sm:px-6 py-3.5 border-t border-slate-200 bg-slate-50/70 shrink-0">
                <button
                  type="button"
                  onClick={() => setIsEditModalOpen(false)}
                  className="px-4 py-2 text-slate-500 hover:text-slate-800 rounded-lg bg-slate-100 hover:bg-slate-200 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg font-bold shadow-md shadow-emerald-600/10 cursor-pointer"
                >
                  Save Adjustments
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Absent Employee Lead Transfer Modal */}
      {isTransferModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4 overscroll-contain">
          <div className="bg-white border border-slate-200 rounded-3xl w-full max-w-lg max-h-[90vh] flex flex-col overflow-hidden shadow-2xl">
            <div className="flex justify-between items-center px-5 sm:px-6 py-4 border-b border-slate-100 shrink-0">
              <div className="flex items-center gap-2">
                <div className="w-9 h-9 rounded-xl bg-amber-50 border border-amber-200 flex items-center justify-center text-amber-600">
                  <ArrowRightLeft className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-sm font-extrabold text-slate-900">
                    Lead Transfer (Staff Absent / Leave)
                  </h3>
                  <p className="text-[11px] text-slate-500">
                    Reassign active leads from an absent team member to a substitute
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setIsTransferModalOpen(false)}
                className="p-1 rounded-lg text-slate-400 hover:text-slate-800 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleExecuteLeadTransfer} className="flex flex-col flex-1 min-h-0 text-xs">
              <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain p-5 sm:p-6 space-y-4">
                {transferFeedback && (
                  <div className="p-3 bg-emerald-50 border border-emerald-200 text-emerald-800 rounded-xl text-xs font-bold">
                    {transferFeedback}
                  </div>
                )}
              {/* Absent Staff (From) */}
              <div>
                <label className="block text-slate-600 font-bold mb-1">
                  1. Absent Employee (Transfer Leads From) *
                </label>
                <SearchableSelect
                  label="Absent Employee"
                  icon={Users}
                  value={transferFromStaffId}
                  onChange={setTransferFromStaffId}
                  showAllOption={false}
                  placeholder="Select Absent Employee..."
                  searchPlaceholder="Search employee name, role, or branch..."
                  className="w-full"
                  buttonClassName="w-full bg-slate-50 border border-slate-200 text-slate-800 rounded-xl p-2.5 font-bold"
                  options={allStaff.map(s => {
                    const count = leads.filter(l => (l.assignedStaffId === s.id) || (l.assignedTo && l.assignedTo.toLowerCase() === s.name.toLowerCase())).length;
                    return {
                      id: s.id,
                      label: s.name,
                      sub: `${s.role} - ${s.location || 'Branch'} · ${count} Leads`
                    };
                  })}
                />
              </div>

              {/* Substitute Staff (To) */}
              <div>
                <label className="block text-slate-600 font-bold mb-1">
                  2. Substitute Employee (Transfer Leads To) *
                </label>
                <SearchableSelect
                  label="Substitute Employee"
                  icon={Users}
                  value={transferToStaffId}
                  onChange={setTransferToStaffId}
                  showAllOption={false}
                  placeholder="Select Substitute Employee..."
                  searchPlaceholder="Search employee name, role, or branch..."
                  className="w-full"
                  buttonClassName="w-full bg-slate-50 border border-slate-200 text-slate-800 rounded-xl p-2.5 font-bold"
                  options={allStaff
                    .filter(s => s.id !== transferFromStaffId)
                    .map(s => ({
                      id: s.id,
                      label: s.name,
                      sub: `${s.role} - ${s.location || 'Branch'}`
                    }))}
                />
              </div>

              {/* Transfer Reason */}
              <div>
                <label className="block text-slate-600 font-bold mb-1">
                  3. Reason for Handover / Transfer *
                </label>
                <select
                  value={transferReason}
                  onChange={(e) => setTransferReason(e.target.value)}
                  className="w-full bg-slate-50 border border-slate-200 text-slate-800 rounded-xl p-2.5 focus:border-emerald-500 focus:outline-none font-medium cursor-pointer"
                >
                  <option value="Employee Absent Today">Employee Absent Today</option>
                  <option value="On Sick / Medical Leave">On Sick / Medical Leave</option>
                  <option value="On Vacation / Planned Leave">On Vacation / Planned Leave</option>
                  <option value="Emergency Handover">Emergency Handover</option>
                  <option value="Workload Balancing">Workload Balancing</option>
                  <option value="Employee Resigned / Offboarded">Employee Resigned / Offboarded</option>
                </select>
              </div>

              {/* Info summary */}
              {transferFromStaffId && (() => {
                const fromS = allStaff.find(s => s.id === transferFromStaffId);
                const count = fromS ? leads.filter(l => (l.assignedStaffId === fromS.id) || (l.assignedTo && l.assignedTo.toLowerCase() === fromS.name.toLowerCase())).length : 0;
                return (
                  <div className="p-3 bg-amber-50/70 border border-amber-200/80 rounded-xl text-amber-900 text-xs">
                    <p className="font-bold">Summary:</p>
                    <p className="text-[11px] mt-0.5">
                      <strong>{count}</strong> active lead(s) belonging to <strong>{fromS?.name}</strong> will be reassigned immediately with audit logs updated.
                    </p>
                  </div>
                );
              })()}

              </div>

              <div className="flex gap-2 justify-end px-5 sm:px-6 py-3.5 border-t border-slate-100 bg-slate-50/70 shrink-0">
                <button
                  type="button"
                  onClick={() => setIsTransferModalOpen(false)}
                  className="px-4 py-2 text-slate-500 hover:text-slate-800 rounded-xl bg-slate-100 hover:bg-slate-200 cursor-pointer font-bold"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 bg-amber-600 hover:bg-amber-700 text-white rounded-xl font-bold shadow-md shadow-amber-600/10 cursor-pointer flex items-center gap-1.5"
                >
                  <ArrowRightLeft className="w-4 h-4" /> Execute Lead Transfer
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Staff Personal Lead Portal Modal */}
      {viewingStaffModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4 overscroll-contain">
          <div className="bg-white border border-slate-200 rounded-3xl w-full max-w-4xl max-h-[90vh] flex flex-col shadow-2xl overflow-hidden">
            {/* Modal Header */}
            <div className="bg-gradient-to-r from-slate-900 via-slate-800 to-emerald-950 text-white p-5 flex items-center justify-between border-b border-slate-700 shrink-0">
              <div className="flex items-center gap-4">
                <div className="w-12 h-12 rounded-2xl bg-gradient-to-tr from-emerald-500 to-teal-400 text-white font-black text-base flex items-center justify-center border-2 border-emerald-400/60 shadow-md shrink-0">
                  {getInitials(viewingStaffModal.name)}
                </div>
                <div>
                  <div className="flex items-center gap-2">
                    <span className="text-[10px] font-extrabold px-2.5 py-0.5 rounded-full bg-emerald-500/20 text-emerald-300 border border-emerald-500/30 uppercase tracking-widest">
                      Staff Member Lead Portal
                    </span>
                    {viewingStaffModal.location && (
                      <span className="text-[10px] font-bold px-2.5 py-0.5 rounded-full bg-slate-800 text-slate-300">
                        {viewingStaffModal.location} Branch
                      </span>
                    )}
                  </div>
                  <h3 className="text-lg font-black text-white mt-1">
                    {viewingStaffModal.name} · Assigned Leads Workspace
                  </h3>
                  <p className="text-xs text-slate-300">
                    {viewingStaffModal.designation} ({viewingStaffModal.role})  •  📞 {viewingStaffModal.phone}
                  </p>
                </div>
              </div>

              <button
                onClick={() => setViewingStaffModal(null)}
                className="p-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white transition-all cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Modal Content */}
            <div className="p-6 overflow-y-auto overscroll-contain space-y-5 flex-1 min-h-0">
              {(() => {
                const staffLeadsList = leads.filter(l => l.assignedStaffId === viewingStaffModal.id);
                const filteredStaffLeads = staffLeadsList.filter(l => {
                  const matchesSearch = 
                    l.name.toLowerCase().includes(staffLeadSearch.toLowerCase()) ||
                    l.phone.includes(staffLeadSearch) ||
                    l.projectInterested.toLowerCase().includes(staffLeadSearch.toLowerCase()) ||
                    l.city.toLowerCase().includes(staffLeadSearch.toLowerCase());
                  const matchesStatus = staffLeadStatus === 'All' || l.status === staffLeadStatus;
                  return matchesSearch && matchesStatus;
                });

                return (
                  <>
                    {/* Summary KPI Bar */}
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                      <div className="bg-slate-50 p-3.5 rounded-2xl border border-slate-200">
                        <span className="text-[10px] font-extrabold text-slate-400 uppercase tracking-wider block">Total Assigned</span>
                        <h4 className="text-xl font-black text-slate-900 mt-0.5">{staffLeadsList.length} Leads</h4>
                      </div>
                      <div className="bg-emerald-50/70 p-3.5 rounded-2xl border border-emerald-200/60">
                        <span className="text-[10px] font-extrabold text-emerald-700 uppercase tracking-wider block">New Submissions</span>
                        <h4 className="text-xl font-black text-emerald-800 mt-0.5">
                          {staffLeadsList.filter(l => l.status === 'New').length} Leads
                        </h4>
                      </div>
                      <div className="bg-teal-50/70 p-3.5 rounded-2xl border border-teal-200/60">
                        <span className="text-[10px] font-extrabold text-teal-700 uppercase tracking-wider block">Site Visits Scheduled</span>
                        <h4 className="text-xl font-black text-teal-800 mt-0.5">
                          {staffLeadsList.filter(l => l.status === 'Site Visit').length} Leads
                        </h4>
                      </div>
                      <div className="bg-indigo-50/70 p-3.5 rounded-2xl border border-indigo-200/60">
                        <span className="text-[10px] font-extrabold text-indigo-700 uppercase tracking-wider block">Deals Closed</span>
                        <h4 className="text-xl font-black text-indigo-800 mt-0.5">
                          {staffLeadsList.filter(l => isLeadBookingConfirmed(l) || isBookingConfirmed(l)).length} Bookings
                        </h4>
                      </div>
                    </div>

                    {/* Individual Clear Button */}
                    {isDemoModeAllowed() && (
                      <div className="flex justify-end">
                        <button
                          type="button"
                          onClick={() => {
                            if (!onUpdateLead) return;
                            const confirmClear = window.confirm(
                              `🧹 Are you sure you want to clear extra assigned leads and extra follow-ups for ${viewingStaffModal.name}?\n\n` +
                              `This will unassign extra leads and clear extra mock follow-up clutter for ${viewingStaffModal.name}.`
                            );

                            if (confirmClear) {
                              staffLeadsList.forEach(lead => {
                                const updatedLead: Lead = {
                                  ...lead,
                                  assignedStaffId: 'unassigned',
                                  assignedTo: 'Unassigned',
                                  followUpHistory: [],
                                  changeLogs: [{
                                    id: `log_clean_${Date.now()}_${Math.random()}`,
                                    timestamp: formatDate(new Date()),
                                    user: currentUser.name,
                                    role: currentUser.role,
                                    action: 'Lead Unassigned & Followups Cleared',
                                    details: `Extra assigned lead unassigned and follow-ups cleared for ${viewingStaffModal.name}.`
                                  }, ...(lead.changeLogs || [])]
                                };
                                delete updatedLead.nextFollowUpDate;
                                delete updatedLead.lastFollowUp;
                                onUpdateLead(updatedLead);
                              });
                              alert(`✨ Successfully cleared extra assigned leads & follow-ups for ${viewingStaffModal.name}!`);
                            }
                          }}
                          className="px-3 py-1.5 bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 rounded-xl text-xs font-bold transition-all flex items-center gap-1 cursor-pointer"
                        >
                          🧹 Clear Extra Assigned Leads & Follow-ups ({staffLeadsList.length})
                        </button>
                      </div>
                    )}

                    {/* Search & Filter Controls */}
                    <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3 bg-slate-50 p-3 rounded-2xl border border-slate-200">
                      <div className="relative w-full sm:w-72">
                        <Search className="w-4 h-4 absolute left-3 top-2.5 text-slate-400" />
                        <input
                          type="text"
                          placeholder={`Search ${viewingStaffModal.name.split(' ')[0]}'s leads...`}
                          value={staffLeadSearch}
                          onChange={(e) => setStaffLeadSearch(e.target.value)}
                          className="w-full pl-9 pr-3 py-1.5 text-xs bg-white border border-slate-200 rounded-xl focus:outline-none focus:border-emerald-500"
                        />
                      </div>

                      <div className="flex items-center gap-1 overflow-x-auto w-full sm:w-auto">
                        {['All', 'New', 'Contacted', 'Site Visit', 'Booked', 'Lost'].map(st => (
                          <button
                            key={st}
                            onClick={() => setStaffLeadStatus(st)}
                            className={`px-3 py-1 text-xs font-bold rounded-lg transition-all cursor-pointer whitespace-nowrap ${
                              staffLeadStatus === st
                                ? 'bg-emerald-600 text-white shadow-xs'
                                : 'bg-white text-slate-600 hover:bg-slate-100 border border-slate-200'
                            }`}
                          >
                            {st}
                          </button>
                        ))}
                      </div>
                    </div>

                    {/* Lead Cards List */}
                    <div className="space-y-3">
                      {filteredStaffLeads.length > 0 ? (
                        filteredStaffLeads.map(lead => (
                          <div key={lead.id} className="p-4 bg-white border border-slate-200 rounded-2xl shadow-xs hover:border-emerald-400 transition-all flex flex-col md:flex-row justify-between items-start md:items-center gap-3">
                            <div>
                              <div className="flex items-center gap-2">
                                <h4 className="text-sm font-bold text-slate-900">{lead.name}</h4>
                                <span className={`text-[10px] font-extrabold px-2 py-0.5 rounded-full ${
                                  lead.status === 'New' ? 'bg-emerald-100 text-emerald-800 border border-emerald-200' :
                                  lead.status === 'Site Visit' ? 'bg-teal-100 text-teal-800 border border-teal-200' :
                                  lead.status === 'Booked' ? 'bg-indigo-100 text-indigo-800 border border-indigo-200' :
                                  'bg-slate-100 text-slate-700 border border-slate-200'
                                }`}>
                                  {lead.status}
                                </span>
                              </div>
                              <p className="text-xs text-slate-500 font-mono mt-0.5">
                                📞 {lead.phone}  •  ✉️ {lead.email || 'N/A'}  •  📍 {lead.city}
                              </p>
                              <div className="flex items-center gap-2 mt-1 text-[11px] text-slate-600 font-medium">
                                <span className="text-emerald-700 font-bold bg-emerald-50 px-2 py-0.5 rounded">Interested: {lead.projectInterested}</span>
                                <span className="bg-slate-100 px-2 py-0.5 rounded">Campaign: {lead.campaign || 'Direct'}</span>
                              </div>
                            </div>

                            <div className="text-right shrink-0">
                              <span className="text-xs font-bold text-slate-900 block font-mono">{lead.budget || '₹85 L - ₹1.1 Cr'}</span>
                              <span className="text-[10px] text-slate-400 block mt-0.5">Priority: {lead.priority}</span>
                            </div>
                          </div>
                        ))
                      ) : (
                        <div className="text-center py-10 bg-slate-50 rounded-2xl border border-dashed border-slate-200 text-slate-500 text-xs">
                          No assigned leads found for {viewingStaffModal.name} matching your search query.
                        </div>
                      )}
                    </div>
                  </>
                );
              })()}
            </div>
          </div>
        </div>
      )}

      {/* Admin Reset Password Modal */}
      {resetModalStaff && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-sm flex items-center justify-center p-3 sm:p-4 overscroll-contain">
          <div className="bg-white border border-slate-200 rounded-3xl w-full max-w-md max-h-[90vh] flex flex-col overflow-hidden shadow-2xl animate-in fade-in duration-150">
            <div className="flex justify-between items-start px-5 sm:px-6 py-4 border-b border-slate-100 shrink-0">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-2xl bg-indigo-50 text-indigo-600 border border-indigo-200 flex items-center justify-center font-bold shrink-0">
                  <KeyRound className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-base font-black text-slate-900">Change / Reset Password</h3>
                  <p className="text-xs text-slate-500 font-medium">Set new login password for <strong>{resetModalStaff.name}</strong></p>
                </div>
              </div>
              <button 
                type="button"
                onClick={() => setResetModalStaff(null)} 
                className="p-1 rounded-xl text-slate-400 hover:text-slate-800 hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain p-5 sm:p-6 space-y-5">
            {/* Staff info card */}
            <div className="p-3.5 bg-slate-50 rounded-2xl border border-slate-200 space-y-1 text-xs">
              <div className="flex justify-between text-slate-600">
                <span className="font-semibold text-slate-500">Employee:</span>
                <span className="font-bold text-slate-900">{resetModalStaff.name} ({resetModalStaff.id})</span>
              </div>
              <div className="flex justify-between text-slate-600">
                <span className="font-semibold text-slate-500">Email:</span>
                <span className="font-mono text-slate-800">{resetModalStaff.email}</span>
              </div>
              <div className="flex justify-between text-slate-600">
                <span className="font-semibold text-slate-500">Role & Location:</span>
                <span className="font-bold text-slate-800">{resetModalStaff.designation || resetModalStaff.role} · {resetModalStaff.location}</span>
              </div>
            </div>

            {/* Temporary password generator display */}
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <label className="text-[10px] font-black uppercase tracking-wider text-slate-500 flex items-center gap-1.5">
                  <Lock className="w-3 h-3 text-indigo-600" />
                  NEW PASSWORD
                </label>
                <button
                  type="button"
                  onClick={() => {
                    const fresh = generateTemporaryPassword();
                    setGeneratedTempPass(fresh);
                    setCopiedTempPass(false);
                  }}
                  className="text-xs font-bold text-indigo-600 hover:text-indigo-800 flex items-center gap-1 cursor-pointer"
                >
                  <RefreshCw className="w-3 h-3" /> Roll New Password
                </button>
              </div>

              <div className="flex items-center gap-2">
                <div className="relative flex-1">
                  <input
                    type="text"
                    value={generatedTempPass}
                    onChange={(e) => {
                      setGeneratedTempPass(e.target.value);
                      setCopiedTempPass(false);
                    }}
                    className="w-full px-3.5 py-3 bg-slate-100 border border-slate-300 rounded-xl font-mono text-base font-bold text-slate-900 tracking-wider focus:outline-none focus:border-indigo-500 focus:bg-white"
                  />
                </div>
                <button
                  type="button"
                  onClick={() => {
                    navigator.clipboard.writeText(generatedTempPass);
                    setCopiedTempPass(true);
                    setTimeout(() => setCopiedTempPass(false), 2500);
                  }}
                  className={`px-4 py-3 rounded-xl font-extrabold text-xs flex items-center gap-1.5 cursor-pointer transition-all shadow-xs shrink-0 ${
                    copiedTempPass 
                      ? 'bg-emerald-600 text-white' 
                      : 'bg-indigo-600 hover:bg-indigo-700 text-white'
                  }`}
                >
                  {copiedTempPass ? (
                    <>
                      <Check className="w-4 h-4" /> Copied!
                    </>
                  ) : (
                    <>
                      <Copy className="w-4 h-4" /> Copy
                    </>
                  )}
                </button>
              </div>
            </div>

            <label className="flex items-center gap-2.5 p-3 rounded-xl bg-slate-50 border border-slate-200 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={requireForceChange}
                onChange={(e) => setRequireForceChange(e.target.checked)}
                className="w-4 h-4 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
              />
              <span className="text-xs font-semibold text-slate-700">
                Require employee to choose a new password on next login
              </span>
            </label>

            {/* Security Explanation */}
            <div className="p-3 rounded-2xl bg-indigo-50/70 border border-indigo-200/80 text-xs text-indigo-950 space-y-1">
              <div className="flex items-center gap-1.5 font-bold text-indigo-900">
                <ShieldCheck className="w-4 h-4 text-indigo-600 shrink-0" />
                <span>Security & bcrypt Protection</span>
              </div>
              <ul className="list-disc list-inside text-[11px] text-indigo-900/80 space-y-0.5 leading-relaxed">
                <li>This password is converted into a bcrypt hash and becomes active immediately.</li>
                <li>All previous, initial, and default passwords are permanently invalidated.</li>
                <li>Plain text is NEVER saved to disk or transmitted in any API response.</li>
              </ul>
            </div>

            </div>

            {/* Actions */}
            <div className="flex items-center justify-end gap-2 px-5 sm:px-6 py-3.5 border-t border-slate-100 bg-slate-50/70 shrink-0">
              <button
                type="button"
                onClick={() => setResetModalStaff(null)}
                className="px-4 py-2.5 rounded-xl border border-slate-200 text-slate-600 text-xs font-bold hover:bg-slate-50 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleConfirmResetPassword}
                disabled={!generatedTempPass || generatedTempPass.trim().length < 6}
                className="px-5 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white text-xs font-extrabold shadow-md cursor-pointer flex items-center gap-1.5"
              >
                <Check className="w-4 h-4" /> Save New Password
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
