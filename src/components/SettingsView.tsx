import {
  getStoredUnqualifiedReasons,
  persistUnqualifiedReasonsToCloudAndServer,
  renameUnqualifiedReasonInLeadsCollection,
  subscribeToUnqualifiedReasons,
} from '../services/unqualifiedReasonsService';
import {
  CrmTagItem,
  DEFAULT_CRM_TAGS,
  getStoredTagsList as getSyncedTagsList,
  persistCrmTagsToCloudAndServer,
  renameTagInLeadsCollection,
  subscribeToCrmTags,
  validateTagSaveInput,
} from '../services/crmTagsService';
import { saveCompanyProfileToCloud, subscribeToCompanyProfile, syncAllLeadsToFirebase } from '../firebaseSync';
import React, { useState, useEffect } from 'react';
import {
  Building2, Users, UsersRound, Shield, Lock, Database,
  Tag, GitBranch, MessageSquare, Plug, Code2, Activity,
  ChevronRight, ChevronUp, ChevronDown, Check, X, Plus, Edit3, Trash2, Save,
  Upload, Search, Bell, Globe, Phone, Mail, Key, UserX,
  RefreshCw, Download, Eye, ToggleLeft, ToggleRight, Settings2,
  CreditCard, Sliders, Target, FileText, Repeat, Smartphone, LayoutGrid, CheckSquare, CheckCircle, CheckCircle2, Layers, HelpCircle, ArrowUpRight, ArrowDownLeft, Sparkles, Zap, Flame, Table as TableIcon
} from 'lucide-react';
import { Badge } from './shared/Badge';
import { Modal, Field, inputCls, selectCls, textareaCls } from './shared/Modal';
import { useBodyScrollLock } from '../utils/useBodyScrollLock';
import { Lead, Staff } from '../types';
import { RAW_STAFF_LIST, INITIAL_BRANCHES, updateStoredStaff, getStoredStaffList } from '../data';
import { isStaffDeleted, recordDeletedStaffTombstone } from '../utils/deletedRecords';
import { getStoredEmployeeTargets, syncBranchTargetsFromEmployeeTargets } from '../services/targetService';
import {
  DEFAULT_PERM_MODULES,
  DEFAULT_PERM_ROLES,
  DEFAULT_PERM_MATRIX,
  DEFAULT_INTEGRATIONS,
  DEFAULT_AUDIT_LOGS,
  CustomFieldConfig,
  MessageTemplateConfig,
  NotificationPreferencesConfig,
  AuditLogEntry,
  getStoredRolePermissions,
  saveStoredRolePermissions,
  toggleRolePermission,
  getStoredIntegrationStates,
  saveStoredIntegrationStates,
  getStoredLostReasons,
  persistLostReasonsToCloudAndServer,
  renameLostReasonInLeadsCollection,
  subscribeToLostReasons,
  getStoredCustomFields,
  persistCustomFieldsToCloudAndServer,
  subscribeToCustomFields,
  getStoredMessageTemplates,
  saveStoredMessageTemplates,
  getStoredNotificationPreferences,
  saveStoredNotificationPreferences,
  getStoredAuditLogs,
  appendAuditLog,
  normalizeStaffLocation,
} from '../services/settingsStorageService';
import { MetaTokenHealthBanner } from './MetaTokenHealthBanner';
import FormProjectMappingTable from './FormProjectMappingTable';
import { lazy as reactLazy, Suspense as ReactSuspense } from 'react';
import { formatINR, formatINRCompact, formatDate } from '../utils/formatUtils';
import { getStoredBranchTargets, saveStoredBranchTargets, subscribeToBranchTargets } from '../services/targetService';
import { getLeadBranch } from '../leadRouting';
import { getSharedCrmMetrics } from '../services/crmMetricsService';
import { exportDataToCSV } from '../utils/exportUtils';
import { SearchableSelect } from './common/SearchableSelect';
import {
  LeadDownloadConfig,
  LeadDownloadScope,
  LeadExecutiveExportMode,
  DEFAULT_LEAD_DOWNLOAD_CONFIG,
  getStoredLeadDownloadConfig,
  saveStoredLeadDownloadConfig,
  subscribeToLeadDownloadConfig,
  getLeadCampaignValue,
  getLeadProjectValue,
  getLeadSourceValue,
  buildSalesExecutiveOptions,
  partitionLeadsForDownload,
  groupLeadsBySalesExecutive,
  getLeadsForDownloadScope,
  buildLeadExportCSVPayload,
} from '../utils/leadDownloadUtils';
const LeadAssignmentPage = reactLazy(() =>
  import('../pages/leads/LeadsPages').then(m => ({ default: m.LeadAssignmentPage }))
);

// ── Settings Tabs ──────────────────────────────────────────────────────────────
type SettingsTab =
  | 'overview' | 'company' | 'users' | 'teams' | 'roles' | 'permissions'
  | 'custom-fields' | 'lead-sources' | 'tags' | 'pipeline-stages' | 'unqualified-reasons' | 'lost-reasons'
  | 'templates' | 'api' | 'audit-logs' | 'auto-assignment' | 'form-mapping' | 'download-leads' | 'lead-download-settings';

const SETTINGS_TABS: { key: SettingsTab; label: string; icon: React.ReactNode; group: string }[] = [
  { key: 'overview', label: 'Settings Hub', icon: <LayoutGrid className="w-4 h-4" />, group: 'Overview' },
  { key: 'company', label: 'Company Profile', icon: <Building2 className="w-4 h-4" />, group: 'Organisation' },
  { key: 'users', label: 'Users', icon: <Users className="w-4 h-4" />, group: 'Organisation' },
  { key: 'teams', label: 'Teams', icon: <UsersRound className="w-4 h-4" />, group: 'Organisation' },
  { key: 'roles', label: 'Roles', icon: <Shield className="w-4 h-4" />, group: 'Organisation' },
  { key: 'permissions', label: 'Permissions', icon: <Lock className="w-4 h-4" />, group: 'Organisation' },
  { key: 'form-mapping', label: 'Form ID Mapping', icon: <TableIcon className="w-4 h-4 text-[#00AFD1]" />, group: 'CRM Config' },
  { key: 'lead-download-settings', label: 'Lead Download Settings', icon: <Sliders className="w-4 h-4 text-indigo-600" />, group: 'CRM Config' },
  { key: 'download-leads', label: 'Download Leads', icon: <Download className="w-4 h-4 text-emerald-600" />, group: 'CRM Config' },
  { key: 'auto-assignment', label: 'Lead Routing', icon: <Zap className="w-4 h-4 text-amber-500" />, group: 'CRM Config' },
  { key: 'custom-fields', label: 'Custom Fields', icon: <Database className="w-4 h-4" />, group: 'CRM Config' },
  { key: 'lead-sources', label: 'Lead Sources', icon: <Globe className="w-4 h-4" />, group: 'CRM Config' },
  { key: 'tags', label: 'Tags', icon: <Tag className="w-4 h-4" />, group: 'CRM Config' },
  { key: 'pipeline-stages', label: 'Pipeline Stages', icon: <GitBranch className="w-4 h-4" />, group: 'CRM Config' },
  { key: 'unqualified-reasons', label: 'Unqualified Reasons', icon: <UserX className="w-4 h-4" />, group: 'CRM Config' },
  { key: 'lost-reasons', label: 'Lead Lost Reasons', icon: <Flame className="w-4 h-4 text-rose-500" />, group: 'CRM Config' },
  { key: 'templates', label: 'Message Templates', icon: <MessageSquare className="w-4 h-4" />, group: 'CRM Config' },
  { key: 'api', label: 'API & Webhooks', icon: <Code2 className="w-4 h-4" />, group: 'Technical' },
  { key: 'audit-logs', label: 'Audit Logs', icon: <Activity className="w-4 h-4" />, group: 'Technical' },
];

// ── All 19 Company Employees Data ──────────────────────────────────────────────
const MOCK_USERS = RAW_STAFF_LIST.filter(staff => !isStaffDeleted(staff)).map((staff, idx) => ({
  id: staff.id,
  name: staff.name,
  email: staff.email,
  role: staff.role,
  designation: staff.designation,
  status: staff.status || 'Active',
  lastLogin: idx === 0 ? '2026-08-06 09:30' : idx % 2 === 0 ? '2026-08-06 08:45' : '2026-08-05 17:15',
  location: staff.location,
}));

const ROLES = [
  { id: 'r1', name: 'Super Admin', description: 'Full system access, all branches and settings', members: 1, color: 'bg-violet-50 text-violet-700' },
  { id: 'r2', name: 'Director', description: 'Executive-level read access to all reports', members: 0, color: 'bg-rose-50 text-rose-700' },
  { id: 'r3', name: 'Sales Manager', description: 'Manage team, leads, pipeline and bookings', members: 1, color: 'bg-amber-50 text-amber-700' },
  { id: 'r4', name: 'Sales Executive', description: 'Own assigned leads, site visits, follow-ups', members: 3, color: 'bg-blue-50 text-blue-700' },
  { id: 'r5', name: 'Telecaller', description: 'New lead calls, qualification, appointment booking', members: 1, color: 'bg-cyan-50 text-cyan-700' },
  { id: 'r6', name: 'Accountant', description: 'View bookings and payment data only', members: 1, color: 'bg-emerald-50 text-emerald-700' },
  { id: 'r7', name: 'Read-only', description: 'View-only access, no create/edit actions', members: 0, color: 'bg-slate-100 text-slate-600' },
];

import {
  DEFAULT_PIPELINE_STAGES,
  PIPELINE_STAGE_COLOR_PALETTE,
  getStoredPipelineStages,
  saveStoredPipelineStages,
  subscribeToPipelineStages,
  normalizeHexColor,
  getNextAvailableStageColor,
  assignUniqueStageColors,
  PipelineStageConfig,
  migrateAllLeads,
  renamePipelineStageInLeadsCollection,
} from '../services/pipelineStagesService';

import {
  DEFAULT_LEAD_SOURCES,
  getStoredLeadSources,
  addLeadSourceOption,
  renameLeadSourceOption,
  deleteLeadSourceOption,
  renameLeadSourceInLeadsCollection,
  subscribeToLeadSources,
} from '../services/leadSourcesService';

const PIPELINE_STAGES = DEFAULT_PIPELINE_STAGES;

const LEAD_SOURCES = DEFAULT_LEAD_SOURCES;

const TAG_LIST = DEFAULT_CRM_TAGS;

const INTEGRATIONS = DEFAULT_INTEGRATIONS;

const AUDIT_LOGS = DEFAULT_AUDIT_LOGS;

// ── PERMISSION MATRIX ─────────────────────────────────────────────────────────
const PERM_MODULES = [...DEFAULT_PERM_MODULES];
const PERM_ROLES = [...DEFAULT_PERM_ROLES];
const PERM_MATRIX: Record<string, Record<string, boolean>> = DEFAULT_PERM_MATRIX;

// ── Sub-tabs ──────────────────────────────────────────────────────────────────
interface CompanyProfile {
  name: string;
  reraNo: string;
  phone: string;
  email: string;
  city: string;
  industry: string;
  address: string;
  primaryColor: string;
  logo: string;
  gstNo: string;
  website: string;
}

const DEFAULT_COMPANY_PROFILE: CompanyProfile = {
  name: 'Growmore Developers Pvt. Ltd.',
  reraNo: 'P51700029384',
  phone: '+91 98765 00000',
  email: 'info@growmore.in',
  city: 'Palghar, Maharashtra',
  industry: 'Real Estate',
  address: 'Survey No. 120, Palghar-Boisar Road, Palghar, Maharashtra — 401 404',
  primaryColor: '#00AFD1',
  logo: '',
  gstNo: '27AAACG1234F1Z5',
  website: 'https://growmorecrm.com',
};

function CompanyTab() {
  const [profile, setProfile] = useState<CompanyProfile>(() => {
    try {
      const saved = localStorage.getItem('growmore_company_profile');
      return saved ? { ...DEFAULT_COMPANY_PROFILE, ...JSON.parse(saved) } : DEFAULT_COMPANY_PROFILE;
    } catch {
      return DEFAULT_COMPANY_PROFILE;
    }
  });

  const [savedSuccess, setSavedSuccess] = useState(false);

  useEffect(() => {
    return subscribeToCompanyProfile((cloudProfile) => {
      setProfile(prev => {
        const merged = { ...DEFAULT_COMPANY_PROFILE, ...prev, ...cloudProfile };
        try {
          localStorage.setItem('growmore_company_profile', JSON.stringify(merged));
        } catch {}
        return merged;
      });
    });
  }, []);

  const handleChange = (field: keyof CompanyProfile, value: string) => {
    setProfile(prev => ({ ...prev, [field]: value }));
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      localStorage.setItem('growmore_company_profile', JSON.stringify(profile));
      await saveCompanyProfileToCloud(profile);
      setSavedSuccess(true);
      setTimeout(() => setSavedSuccess(false), 3000);
    } catch (err) {
      console.error('Failed to save company profile:', err);
    }
  };

  return (
    <form onSubmit={handleSave} className="space-y-5 max-w-4xl">
      {savedSuccess && (
        <div className="flex items-center gap-2 p-3.5 bg-emerald-50 border border-emerald-200 text-emerald-800 rounded-xl text-xs font-semibold animate-in fade-in duration-200">
          <Check className="w-4 h-4 text-emerald-600 shrink-0" />
          <span>Company Profile saved successfully! All changes are now active.</span>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <Field label="Company Name">
          <input
            className={inputCls}
            value={profile.name}
            onChange={e => handleChange('name', e.target.value)}
            placeholder="e.g. Growmore Developers Pvt. Ltd."
            required
          />
        </Field>

        <Field label="RERA Registration No.">
          <input
            className={inputCls}
            value={profile.reraNo}
            onChange={e => handleChange('reraNo', e.target.value)}
            placeholder="e.g. P51700029384"
          />
        </Field>

        <Field label="Primary Phone">
          <input
            className={inputCls}
            value={profile.phone}
            onChange={e => handleChange('phone', e.target.value)}
            placeholder="e.g. +91 98765 00000"
          />
        </Field>

        <Field label="Primary Email">
          <input
            type="email"
            className={inputCls}
            value={profile.email}
            onChange={e => handleChange('email', e.target.value)}
            placeholder="e.g. info@growmore.in"
          />
        </Field>

        <Field label="GST / Tax ID">
          <input
            className={inputCls}
            value={profile.gstNo}
            onChange={e => handleChange('gstNo', e.target.value)}
            placeholder="e.g. 27AAACG1234F1Z5"
          />
        </Field>

        <Field label="Website URL">
          <input
            type="url"
            className={inputCls}
            value={profile.website}
            onChange={e => handleChange('website', e.target.value)}
            placeholder="https://..."
          />
        </Field>

        <Field label="Registered City">
          <input
            className={inputCls}
            value={profile.city}
            onChange={e => handleChange('city', e.target.value)}
            placeholder="e.g. Palghar, Maharashtra"
          />
        </Field>

        <Field label="Industry">
          <select
            className={selectCls}
            value={profile.industry}
            onChange={e => handleChange('industry', e.target.value)}
          >
            <option value="Real Estate">Real Estate</option>
            <option value="Construction & Infrastructure">Construction & Infrastructure</option>
            <option value="Property Management">Property Management</option>
            <option value="Financial Services">Financial Services</option>
            <option value="Other">Other</option>
          </select>
        </Field>
      </div>

      <Field label="Company Address">
        <textarea
          className={textareaCls}
          rows={2}
          value={profile.address}
          onChange={e => handleChange('address', e.target.value)}
          placeholder="Complete office or corporate address"
        />
      </Field>



      <div className="flex justify-end gap-3 pt-2">
        <button
          type="submit"
          className={`flex items-center gap-2 px-5 py-2.5 rounded-xl text-sm font-bold text-white transition-all cursor-pointer shadow-sm ${
            savedSuccess
              ? 'bg-emerald-600 hover:bg-emerald-700'
              : 'bg-[#00AFD1] hover:bg-[#0098b8]'
          }`}
        >
          {savedSuccess ? (
            <>
              <Check className="w-4 h-4" />
              Saved!
            </>
          ) : (
            <>
              <Save className="w-4 h-4" />
              Save Changes
            </>
          )}
        </button>
      </div>
    </form>
  );
}

interface UsersTabProps {
  allStaff?: Staff[];
  onAddStaff?: (staff: Partial<Staff>) => void;
  onUpdateStaff?: (staff: Staff) => void;
  onDeleteStaff?: (id: string) => void;
}

export function UsersTab({ allStaff = [], onAddStaff, onUpdateStaff, onDeleteStaff }: UsersTabProps) {
  const [storedStaffSnapshot, setStoredStaffSnapshot] = useState<Staff[]>(() => getStoredStaffList());

  useEffect(() => {
    const refresh = () => setStoredStaffSnapshot(getStoredStaffList());
    window.addEventListener('growmore_staff_updated', refresh);
    window.addEventListener('storage', refresh);
    return () => {
      window.removeEventListener('growmore_staff_updated', refresh);
      window.removeEventListener('storage', refresh);
    };
  }, []);

  const displayStaff = (allStaff.length > 0 ? allStaff : storedStaffSnapshot).filter(s => s && !isStaffDeleted(s));
  const [search, setSearch] = useState('');
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingUser, setEditingUser] = useState<any>(null);
  const [toastMsg, setToastMsg] = useState('');

  const [formData, setFormData] = useState({
    name: '',
    email: '',
    phone: '',
    role: 'Sales Executive',
    designation: 'Sales Executive',
    location: 'Palghar',
    status: 'Active',
  });

  const handleOpenAdd = () => {
    setEditingUser(null);
    setFormData({
      name: '',
      email: '',
      phone: '',
      role: 'Sales Executive',
      designation: 'Sales Executive',
      location: 'Palghar',
      status: 'Active',
    });
    setIsModalOpen(true);
  };

  const handleOpenEdit = (u: any) => {
    setEditingUser(u);
    setFormData({
      name: u.name || '',
      email: u.email || '',
      phone: u.phone || '',
      role: u.role || 'Sales Executive',
      designation: u.designation || '',
      location: normalizeStaffLocation(u.location || u.branch),
      status: u.status || 'Active',
    });
    setIsModalOpen(true);
  };

  const handleSaveUser = (e: React.FormEvent) => {
    e.preventDefault();
    if (!formData.name.trim() || !formData.email.trim()) return;
    const normalizedLocation = normalizeStaffLocation(formData.location);

    if (editingUser) {
      const updatedStaff: Staff = {
        ...editingUser,
        name: formData.name.trim(),
        email: formData.email.trim(),
        phone: formData.phone || editingUser.phone || '',
        role: formData.role as any,
        designation: formData.designation || formData.role,
        location: normalizedLocation,
        branch: normalizedLocation,
        status: formData.status as any,
      };
      updateStoredStaff(updatedStaff);
      const nextStaffList = displayStaff.map(s => s.id === updatedStaff.id ? updatedStaff : s);
      syncBranchTargetsFromEmployeeTargets(getStoredEmployeeTargets(), nextStaffList);
      appendAuditLog('Super Admin', `Updated employee ${updatedStaff.name} (${updatedStaff.role}, ${normalizedLocation}, ${updatedStaff.status})`, 'Users');
      if (onUpdateStaff) {
        onUpdateStaff(updatedStaff);
      }
      showToast(`Updated employee details for ${formData.name}`);
    } else {
      const newStaffObj: Staff = {
        id: `emp_${Date.now()}`,
        name: formData.name.trim(),
        email: formData.email.trim(),
        phone: formData.phone || '+91 98200 00000',
        role: formData.role as any,
        designation: formData.designation || formData.role,
        department: formData.role.includes('Sales') ? 'Sales' : formData.role === 'Telecaller' ? 'Telecalling' : 'Management',
        location: normalizedLocation,
        branch: normalizedLocation,
        status: formData.status as any,
        joiningDate: new Date().toISOString().split('T')[0],
        avatar: `https://ui-avatars.com/api/?name=${encodeURIComponent(formData.name)}&background=00AFD1&color=fff`,
        salesTarget: 0,
        salesAchieved: 0,
        targetLeads: 0,
        completedLeads: 0,
      };
      if (onAddStaff) {
        onAddStaff(newStaffObj);
      } else {
        updateStoredStaff(newStaffObj);
        syncBranchTargetsFromEmployeeTargets(getStoredEmployeeTargets(), [newStaffObj, ...displayStaff]);
      }
      appendAuditLog('Super Admin', `Added employee ${newStaffObj.name} (${newStaffObj.role}, ${normalizedLocation})`, 'Users');
      showToast(`Added new employee: ${formData.name}`);
    }

    setIsModalOpen(false);
  };

  const handleDeleteUser = (id: string, name: string) => {
    if (onDeleteStaff) {
      onDeleteStaff(id);
      return;
    }
    if (!window.confirm(`Are you sure you want to remove ${name}?`)) return;
    const target = displayStaff.find(s => s.id === id);
    recordDeletedStaffTombstone(id, target?.email);
    const updatedList = displayStaff.filter(s => s.id !== id);
    try {
      localStorage.setItem('boss_crm_staff_v4', JSON.stringify(updatedList));
      window.dispatchEvent(new CustomEvent('growmore_staff_updated'));
      window.dispatchEvent(new Event('storage'));
    } catch {}
    syncBranchTargetsFromEmployeeTargets(getStoredEmployeeTargets(), updatedList);
    appendAuditLog('Super Admin', `Removed employee ${name}`, 'Users');
    showToast(`Removed employee ${name}`);
  };

  const showToast = (msg: string) => {
    setToastMsg(msg);
    setTimeout(() => setToastMsg(''), 3500);
  };

  const filtered = displayStaff.filter(u =>
    u.name.toLowerCase().includes(search.toLowerCase()) ||
    u.email.toLowerCase().includes(search.toLowerCase()) ||
    (u.designation && u.designation.toLowerCase().includes(search.toLowerCase())) ||
    u.role.toLowerCase().includes(search.toLowerCase()) ||
    (u.location && u.location.toLowerCase().includes(search.toLowerCase()))
  );

  const roleColors: Record<string, string> = {
    'Branch Head': 'bg-purple-50 text-purple-700 border-purple-200',
    'Super Admin': 'bg-violet-50 text-violet-700 border-violet-200',
    'Director': 'bg-rose-50 text-rose-700 border-rose-200',
    'Sales Manager': 'bg-amber-50 text-amber-700 border-amber-200',
    'Sales Executive': 'bg-blue-50 text-blue-700 border-blue-200',
    'Telecaller': 'bg-cyan-50 text-cyan-700 border-cyan-200',
    'Accountant': 'bg-emerald-50 text-emerald-700 border-emerald-200',
  };

  return (
    <div className="space-y-3">
      {toastMsg && (
        <div className="flex items-center gap-2 p-3 bg-emerald-50 border border-emerald-200 text-emerald-800 rounded-xl text-xs font-semibold animate-in fade-in duration-200">
          <Check className="w-4 h-4 text-emerald-600 shrink-0" />
          <span>{toastMsg}</span>
        </div>
      )}

      <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
        <div className="relative flex-1">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-slate-400" />
          <input
            type="text"
            value={search}
            onChange={e => setSearch(e.target.value)}
            placeholder="Search users by name, role, designation, branch or email..."
            className="w-full pl-9 pr-3 py-2 rounded-xl border border-slate-200 text-xs focus:outline-none focus:border-[#00AFD1] bg-slate-50"
          />
        </div>
        <button
          type="button"
          onClick={handleOpenAdd}
          className="flex items-center gap-1.5 px-4 py-2 bg-[#00AFD1] text-white rounded-xl text-xs font-bold cursor-pointer hover:bg-[#0098b8] shadow-sm transition-all"
        >
          <Plus className="w-4 h-4" />
          Add Employee
        </button>
      </div>

      <div className="rounded-2xl border border-slate-200 overflow-x-auto">
        <table className="w-full text-xs min-w-[640px]">
          <thead>
            <tr className="bg-slate-50 border-b border-slate-100">
              {['User', 'Role & Designation', 'Location', 'Status', 'Last Login', 'Actions'].map(h => (
                <th key={h} className="text-left px-4 py-2.5 font-bold text-slate-500 uppercase tracking-wide text-[9.5px]">{h}</th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-50">
            {filtered.map(u => (
              <tr key={u.id} className="hover:bg-slate-50 group">
                <td className="px-4 py-3">
                  <div className="flex items-center gap-2.5">
                    <div className="w-8 h-8 rounded-xl bg-gradient-to-br from-slate-200 to-slate-300 flex items-center justify-center font-bold text-slate-600 text-xs">
                      {u.name.split(' ').map((p: string) => p[0]).join('').slice(0, 2)}
                    </div>
                    <div>
                      <p className="font-semibold text-slate-800">{u.name}</p>
                      <p className="text-[10px] text-slate-400">{u.email}</p>
                    </div>
                  </div>
                </td>
                <td className="px-4 py-3">
                  <div className="flex flex-col items-start gap-0.5">
                    <span className={`text-[10.5px] font-bold px-2 py-0.5 rounded border ${roleColors[u.role] ?? 'bg-slate-100 text-slate-600 border-slate-200'}`}>{u.role}</span>
                    {u.designation && <span className="text-[10px] text-slate-500 font-medium">{u.designation}</span>}
                  </div>
                </td>
                <td className="px-4 py-3">
                  <select
                    value={normalizeStaffLocation(u.location || u.branch)}
                    onChange={(e) => {
                      const newBranch = e.target.value;
                      const updatedStaff: Staff = { ...u, location: newBranch, branch: newBranch };
                      updateStoredStaff(updatedStaff);
                      syncBranchTargetsFromEmployeeTargets(
                        getStoredEmployeeTargets(),
                        displayStaff.map(s => s.id === updatedStaff.id ? updatedStaff : s)
                      );
                      appendAuditLog('Super Admin', `Transferred ${u.name} to ${newBranch} Branch`, 'Users');
                      if (onUpdateStaff) onUpdateStaff(updatedStaff);
                      showToast(`Transferred ${u.name} to ${newBranch} Branch!`);
                    }}
                    title="Change Employee Branch"
                    className="px-2 py-1 bg-slate-50 hover:bg-slate-100 border border-slate-200 rounded-lg text-xs font-bold text-slate-800 cursor-pointer focus:outline-none focus:border-[#00AFD1]"
                  >
                    <option value="Boisar">Boisar</option>
                    <option value="Palghar">Palghar</option>
                    <option value="Virar">Virar</option>
                    <option value="Saphale">Saphale</option>
                    <option value="Head Office">Head Office</option>
                  </select>
                </td>
                <td className="px-4 py-3">
                  <span className={`text-[10.5px] font-bold px-2 py-0.5 rounded ${u.status === 'Active' ? 'bg-emerald-50 text-emerald-700' : 'bg-slate-100 text-slate-500'}`}>{u.status}</span>
                </td>
                <td className="px-4 py-3 text-slate-400">{(u as any).lastLogin || '2026-08-06 09:00'}</td>
                <td className="px-4 py-3">
                  <div className="flex items-center gap-1 opacity-100 sm:opacity-0 sm:group-hover:opacity-100 sm:focus-within:opacity-100 transition-opacity">
                    <button
                      type="button"
                      onClick={() => handleOpenEdit(u)}
                      className="p-1.5 rounded hover:bg-slate-100 text-slate-400 hover:text-slate-700 cursor-pointer"
                      title="Edit Employee"
                    >
                      <Edit3 className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDeleteUser(u.id, u.name)}
                      className="p-1.5 rounded hover:bg-rose-100 text-slate-400 hover:text-rose-600 cursor-pointer"
                      title="Remove Employee"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {isModalOpen && (
        <Modal
          isOpen={isModalOpen}
          title={editingUser ? `Edit Employee — ${editingUser.name}` : "Add New Company Employee"}
          subtitle="Create a new employee user account and assign role, branch, and designation"
          onClose={() => setIsModalOpen(false)}
        >
          <form onSubmit={handleSaveUser} className="space-y-4 text-xs">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <Field label="Full Name">
                <input
                  className={inputCls}
                  value={formData.name}
                  onChange={e => setFormData({ ...formData, name: e.target.value })}
                  placeholder="e.g. Rajesh Kumar"
                  required
                />
              </Field>
              <Field label="Work Email">
                <input
                  type="email"
                  className={inputCls}
                  value={formData.email}
                  onChange={e => setFormData({ ...formData, email: e.target.value })}
                  placeholder="e.g. rajesh@growmore.com"
                  required
                />
              </Field>
              <Field label="Phone Number">
                <input
                  className={inputCls}
                  value={formData.phone}
                  onChange={e => setFormData({ ...formData, phone: e.target.value })}
                  placeholder="e.g. +91 98200 12345"
                />
              </Field>
              <Field label="Role">
                <select
                  className={selectCls}
                  value={formData.role}
                  onChange={e => setFormData({ ...formData, role: e.target.value })}
                >
                  <option value="Branch Head">Branch Head</option>
                  <option value="Sales Manager">Sales Manager</option>
                  <option value="Sales Executive">Sales Executive</option>
                  <option value="Telecaller">Telecaller</option>
                  <option value="Accountant">Accountant</option>
                </select>
              </Field>
              <Field label="Designation">
                <input
                  className={inputCls}
                  value={formData.designation}
                  onChange={e => setFormData({ ...formData, designation: e.target.value })}
                  placeholder="e.g. Senior Executive, Branch Lead"
                />
              </Field>
              <Field label="Branch Location">
                <select
                  className={selectCls}
                  value={normalizeStaffLocation(formData.location)}
                  onChange={e => setFormData({ ...formData, location: e.target.value })}
                >
                  <option value="Palghar">Palghar</option>
                  <option value="Boisar">Boisar</option>
                  <option value="Virar">Virar</option>
                  <option value="Saphale">Saphale</option>
                  <option value="Head Office">Head Office</option>
                </select>
              </Field>
              <Field label="Account Status">
                <select
                  className={selectCls}
                  value={formData.status}
                  onChange={e => setFormData({ ...formData, status: e.target.value })}
                >
                  <option value="Active">Active</option>
                  <option value="Inactive">Inactive</option>
                </select>
              </Field>
            </div>

            <div className="flex justify-end gap-2 pt-3 border-t border-slate-100">
              <button
                type="button"
                onClick={() => setIsModalOpen(false)}
                className="px-4 py-2 border rounded-xl font-semibold text-slate-600 hover:bg-slate-50 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="flex items-center gap-1.5 px-5 py-2 bg-[#00AFD1] text-white font-bold rounded-xl hover:bg-[#0098b8] cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                {editingUser ? "Update Employee" : "Add Employee"}
              </button>
            </div>
          </form>
        </Modal>
      )}
    </div>
  );
}

function TeamsTab({ allStaff = [] }: { allStaff?: Staff[] }) {
  const staffList = (allStaff.length > 0 ? allStaff : getStoredStaffList()).filter(s => s && !isStaffDeleted(s) && s.status !== 'Inactive');

  const [branches, setBranches] = useState(() => {
    try {
      const saved = localStorage.getItem('growmore_teams_branches');
      return saved ? JSON.parse(saved) : INITIAL_BRANCHES;
    } catch {
      return INITIAL_BRANCHES;
    }
  });

  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingBranch, setEditingBranch] = useState<any>(null);
  const [toastMsg, setToastMsg] = useState('');

  const [formData, setFormData] = useState({
    name: '',
    headName: '',
    phone: '',
    email: '',
    address: '',
    targetSales: 50000000,
    status: 'Active',
  });

  const handleOpenAdd = () => {
    setEditingBranch(null);
    setFormData({
      name: '',
      headName: '',
      phone: '+91 98200 00000',
      email: '',
      address: '',
      targetSales: 50000000,
      status: 'Active',
    });
    setIsModalOpen(true);
  };

  const handleOpenEdit = (b: any) => {
    setEditingBranch(b);
    setFormData({
      name: b.name || '',
      headName: b.headName || '',
      phone: b.phone || '',
      email: b.email || '',
      address: b.address || '',
      targetSales: b.targetSales || 50000000,
      status: b.status || 'Active',
    });
    setIsModalOpen(true);
  };

  const handleSaveBranch = (e: React.FormEvent) => {
    e.preventDefault();
    if (!formData.name.trim()) return;

    let updated: any[];
    if (editingBranch) {
      updated = branches.map((b: any) => b.id === editingBranch.id ? { ...b, ...formData } : b);
      showToast(`Updated ${formData.name} branch team settings.`);
    } else {
      const newBranch = {
        id: `br_${Date.now()}`,
        ...formData,
        achievedSales: 0,
      };
      updated = [...branches, newBranch];
      showToast(`Added new ${formData.name} branch team.`);
    }

    setBranches(updated);
    try {
      localStorage.setItem('growmore_teams_branches', JSON.stringify(updated));
    } catch (err) {
      console.error('Failed to save branch team:', err);
    }
    setIsModalOpen(false);
  };

  const handleDeleteBranch = (id: string, name: string) => {
    if (window.confirm(`Are you sure you want to delete the ${name} branch team?`)) {
      const updated = branches.filter((b: any) => b.id !== id);
      setBranches(updated);
      try {
        localStorage.setItem('growmore_teams_branches', JSON.stringify(updated));
      } catch (err) {
        console.error('Failed to delete branch team:', err);
      }
      showToast(`Deleted ${name} branch team.`);
    }
  };

  const showToast = (msg: string) => {
    setToastMsg(msg);
    setTimeout(() => setToastMsg(''), 3500);
  };

  const formatCurrency = (val: number) => {
    return formatINRCompact(val);
  };

  return (
    <div className="space-y-4">
      {toastMsg && (
        <div className="flex items-center gap-2 p-3 bg-emerald-50 border border-emerald-200 text-emerald-800 rounded-xl text-xs font-semibold animate-in fade-in duration-200">
          <Check className="w-4 h-4 text-emerald-600 shrink-0" />
          <span>{toastMsg}</span>
        </div>
      )}

      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h3 className="text-sm font-bold text-slate-800">Branch Teams & Regional Offices</h3>
          <p className="text-xs text-slate-500">Manage all four company branch teams (Boisar, Palghar, Virar, Saphale) and staff allocation.</p>
        </div>
        <button
          type="button"
          onClick={handleOpenAdd}
          className="flex items-center gap-1.5 px-3.5 py-2 bg-[#00AFD1] text-white rounded-xl text-xs font-bold hover:bg-[#0098b8] cursor-pointer shadow-sm self-start sm:self-auto shrink-0"
        >
          <Plus className="w-3.5 h-3.5" />
          New Branch Team
        </button>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {branches.map((b: any) => {
          const members = staffList.filter((s: any) => {
            const loc = (s.location || '').toLowerCase();
            const bName = (b.name || '').toLowerCase();
            return loc.includes(bName) || (bName.includes('palghar') && loc.includes('head office'));
          });

          const rawAchieved = b.achievedSales || 0;
          const achievedInRupees = rawAchieved > 0 && rawAchieved < 100
            ? rawAchieved * 10000000
            : (rawAchieved >= 100 && rawAchieved <= 10000 ? rawAchieved * 100000 : rawAchieved);

          const rawTarget = b.targetSales || 0;
          const targetInRupees = rawTarget > 0 && rawTarget < 100
            ? rawTarget * 10000000
            : (rawTarget >= 100 && rawTarget <= 10000 ? rawTarget * 100000 : rawTarget);

          const pct = targetInRupees > 0 ? Math.round((achievedInRupees / targetInRupees) * 100) : 0;

          return (
            <div key={b.id} className="bg-white rounded-2xl border border-slate-200 p-5 hover:shadow-md transition-all space-y-4">
              <div className="flex items-start justify-between">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-xl bg-[#00AFD1]/10 text-[#00AFD1] flex items-center justify-center font-black text-sm">
                    <Building2 className="w-5 h-5" />
                  </div>
                  <div>
                    <h4 className="font-bold text-slate-800 text-sm">{b.name} Branch Team</h4>
                    <p className="text-xs text-slate-500 font-medium">Head: {b.headName || 'Branch Manager'}</p>
                  </div>
                </div>
                <div className="flex items-center gap-1">
                  <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-emerald-50 text-emerald-700 border border-emerald-200">
                    {b.status || 'Active'}
                  </span>
                  <button
                    type="button"
                    onClick={() => handleOpenEdit(b)}
                    className="p-1.5 rounded-lg hover:bg-slate-100 text-slate-400 hover:text-slate-700 cursor-pointer ml-1"
                    title="Edit Branch Team"
                  >
                    <Edit3 className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDeleteBranch(b.id, b.name)}
                    className="p-1.5 rounded-lg hover:bg-rose-100 text-slate-400 hover:text-rose-600 cursor-pointer"
                    title="Delete Branch Team"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>

              <div className="space-y-1.5 text-xs text-slate-600 bg-slate-50 p-3 rounded-xl">
                <p className="truncate"><strong className="text-slate-700">Address:</strong> {b.address}</p>
                <div className="flex items-center gap-4 text-[11px]">
                  <span><strong className="text-slate-700">Phone:</strong> {b.phone}</span>
                  <span className="truncate"><strong className="text-slate-700">Email:</strong> {b.email}</span>
                </div>
              </div>

              {/* Target & Achieved Progress */}
              <div className="space-y-1.5">
                <div className="flex items-center justify-between text-xs font-semibold">
                  <span className="text-slate-600">Sales Target vs Achieved</span>
                  <span className="text-[#00AFD1] font-bold">{formatCurrency(achievedInRupees)} / {formatCurrency(targetInRupees)} ({pct}%)</span>
                </div>
                <div className="w-full bg-slate-100 h-2 rounded-full overflow-hidden">
                  <div className="bg-[#00AFD1] h-full rounded-full transition-all duration-300" style={{ width: `${Math.min(100, Math.max(0, pct))}%` }} />
                </div>
              </div>

              {/* Team Members List */}
              <div className="pt-2 border-t border-slate-100 flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Users className="w-4 h-4 text-slate-400" />
                  <span className="text-xs font-bold text-slate-700">{members.length} Team Members</span>
                </div>
                <div className="flex -space-x-2 overflow-hidden">
                  {members.slice(0, 5).map((m: any) => (
                    <div
                      key={m.id}
                      className="w-7 h-7 rounded-full bg-slate-200 border-2 border-white flex items-center justify-center text-[9px] font-bold text-slate-700 shrink-0"
                      title={`${m.name} (${m.role})`}
                    >
                      {m.name.split(' ').map((p: string) => p[0]).join('').slice(0, 2)}
                    </div>
                  ))}
                  {members.length > 5 && (
                    <div className="w-7 h-7 rounded-full bg-slate-100 border-2 border-white flex items-center justify-center text-[9px] font-bold text-slate-500 shrink-0">
                      +{members.length - 5}
                    </div>
                  )}
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {/* Add / Edit Branch Team Modal */}
      {isModalOpen && (
        <Modal
          isOpen={isModalOpen}
          title={editingBranch ? `Edit ${editingBranch.name} Branch Team` : "Create New Branch Team"}
          subtitle="Configure regional branch office details, target, and team leader"
          onClose={() => setIsModalOpen(false)}
        >
          <form onSubmit={handleSaveBranch} className="space-y-4 text-xs">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <Field label="Branch Name">
                <input
                  className={inputCls}
                  value={formData.name}
                  onChange={e => setFormData({ ...formData, name: e.target.value })}
                  placeholder="e.g. Virar, Boisar, Palghar, Saphale"
                  required
                />
              </Field>

              <Field label="Branch Head Name">
                <input
                  className={inputCls}
                  value={formData.headName}
                  onChange={e => setFormData({ ...formData, headName: e.target.value })}
                  placeholder="e.g. Arvind Sharma"
                  required
                />
              </Field>

              <Field label="Branch Phone">
                <input
                  className={inputCls}
                  value={formData.phone}
                  onChange={e => setFormData({ ...formData, phone: e.target.value })}
                  placeholder="+91 80073 66707"
                />
              </Field>

              <Field label="Branch Email">
                <input
                  type="email"
                  className={inputCls}
                  value={formData.email}
                  onChange={e => setFormData({ ...formData, email: e.target.value })}
                  placeholder="branch@growmore.com"
                />
              </Field>

              <Field label="Sales Target (₹)">
                <input
                  type="number"
                  className={inputCls}
                  value={formData.targetSales}
                  onChange={e => setFormData({ ...formData, targetSales: Number(e.target.value) })}
                  placeholder="50000000"
                />
              </Field>

              <Field label="Branch Status">
                <select
                  className={selectCls}
                  value={formData.status}
                  onChange={e => setFormData({ ...formData, status: e.target.value })}
                >
                  <option value="Active">Active</option>
                  <option value="Inactive">Inactive</option>
                </select>
              </Field>
            </div>

            <Field label="Office Address">
              <textarea
                className={textareaCls}
                rows={2}
                value={formData.address}
                onChange={e => setFormData({ ...formData, address: e.target.value })}
                placeholder="Full branch office address"
              />
            </Field>

            <div className="flex justify-end gap-2 pt-3 border-t border-slate-100">
              <button
                type="button"
                onClick={() => setIsModalOpen(false)}
                className="px-4 py-2 border rounded-xl font-semibold text-slate-600 hover:bg-slate-50 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="flex items-center gap-1.5 px-5 py-2 bg-[#00AFD1] text-white font-bold rounded-xl hover:bg-[#0098b8] cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                {editingBranch ? "Save Branch Team" : "Create Branch Team"}
              </button>
            </div>
          </form>
        </Modal>
      )}
    </div>
  );
}

export interface RoleItem {
  id: string;
  name: string;
  description: string;
  color: string;
  isSystem?: boolean;
  permissions: {
    viewAllBranchLeads: boolean;
    reassignLeads: boolean;
    exportReports: boolean;
    viewUnmaskedPhones: boolean;
    accessMarketing: boolean;
    approveBookings: boolean;
    manageStaff: boolean;
  };
}

export const INITIAL_ROLES_LIST: RoleItem[] = [
  {
    id: 'r_super_admin',
    name: 'Super Admin',
    description: 'Full system access, all branches, administrative controls, and system configuration',
    color: 'bg-purple-100 text-purple-800 border-purple-200',
    isSystem: true,
    permissions: {
      viewAllBranchLeads: true,
      reassignLeads: true,
      exportReports: true,
      viewUnmaskedPhones: true,
      accessMarketing: true,
      approveBookings: true,
      manageStaff: true
    }
  },
  {
    id: 'r_director',
    name: 'Director',
    description: 'Executive overview, multi-branch revenue tracking, and strategic analytics access',
    color: 'bg-rose-100 text-rose-800 border-rose-200',
    isSystem: true,
    permissions: {
      viewAllBranchLeads: true,
      reassignLeads: true,
      exportReports: true,
      viewUnmaskedPhones: true,
      accessMarketing: true,
      approveBookings: true,
      manageStaff: false
    }
  },
  {
    id: 'r_branch_head',
    name: 'Branch Head',
    description: 'Branch-level lead routing, team performance oversight, and continuous ringing transfer',
    color: 'bg-amber-100 text-amber-800 border-amber-200',
    isSystem: true,
    permissions: {
      viewAllBranchLeads: true,
      reassignLeads: true,
      exportReports: true,
      viewUnmaskedPhones: true,
      accessMarketing: false,
      approveBookings: true,
      manageStaff: false
    }
  },
  {
    id: 'r_sales_manager',
    name: 'Sales Manager',
    description: 'Team lead distribution, pipeline tracking, site visit auditing, and target oversight',
    color: 'bg-indigo-100 text-indigo-800 border-indigo-200',
    isSystem: true,
    permissions: {
      viewAllBranchLeads: true,
      reassignLeads: true,
      exportReports: true,
      viewUnmaskedPhones: false,
      accessMarketing: false,
      approveBookings: false,
      manageStaff: false
    }
  },
  {
    id: 'r_sales_exec',
    name: 'Sales Executive',
    description: 'Primary lead ownership, site visit walkthroughs, deal negotiations, and follow-up logging',
    color: 'bg-blue-100 text-blue-800 border-blue-200',
    isSystem: true,
    permissions: {
      viewAllBranchLeads: false,
      reassignLeads: false,
      exportReports: false,
      viewUnmaskedPhones: false,
      accessMarketing: false,
      approveBookings: false,
      manageStaff: false
    }
  },
  {
    id: 'r_telecaller',
    name: 'Telecaller',
    description: 'Inbound enquiry calls, quick lead qualification, and scheduling site visit appointments',
    color: 'bg-cyan-100 text-cyan-800 border-cyan-200',
    isSystem: true,
    permissions: {
      viewAllBranchLeads: false,
      reassignLeads: false,
      exportReports: false,
      viewUnmaskedPhones: false,
      accessMarketing: false,
      approveBookings: false,
      manageStaff: false
    }
  },
  {
    id: 'r_accountant',
    name: 'Accountant',
    description: 'Financial ledger verification, token payments audit, and booking agreement confirmation',
    color: 'bg-emerald-100 text-emerald-800 border-emerald-200',
    isSystem: true,
    permissions: {
      viewAllBranchLeads: true,
      reassignLeads: false,
      exportReports: true,
      viewUnmaskedPhones: false,
      accessMarketing: false,
      approveBookings: true,
      manageStaff: false
    }
  }
];

export function getStoredRoles(): RoleItem[] {
  try {
    const saved = localStorage.getItem('boss_crm_roles_v1');
    if (saved) {
      const parsed = JSON.parse(saved);
      if (Array.isArray(parsed) && parsed.length > 0) return parsed;
    }
  } catch (e) {}
  return INITIAL_ROLES_LIST;
}

export function saveStoredRoles(roles: RoleItem[]) {
  try {
    localStorage.setItem('boss_crm_roles_v1', JSON.stringify(roles));
  } catch (e) {}
}

export function RolesTab() {
  const [rolesList, setRolesList] = useState<RoleItem[]>(getStoredRoles);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingRole, setEditingRole] = useState<RoleItem | null>(null);
  useBodyScrollLock(isModalOpen);

  // Form states
  const [roleName, setRoleName] = useState('');
  const [roleDescription, setRoleDescription] = useState('');
  const [roleColor, setRoleColor] = useState('bg-indigo-100 text-indigo-800 border-indigo-200');
  const [permissions, setPermissions] = useState({
    viewAllBranchLeads: false,
    reassignLeads: false,
    exportReports: false,
    viewUnmaskedPhones: false,
    accessMarketing: false,
    approveBookings: false,
    manageStaff: false,
  });

  const handleOpenAddModal = () => {
    setEditingRole(null);
    setRoleName('');
    setRoleDescription('');
    setRoleColor('bg-indigo-100 text-indigo-800 border-indigo-200');
    setPermissions({
      viewAllBranchLeads: false,
      reassignLeads: false,
      exportReports: false,
      viewUnmaskedPhones: false,
      accessMarketing: false,
      approveBookings: false,
      manageStaff: false,
    });
    setIsModalOpen(true);
  };

  const handleOpenEditModal = (role: RoleItem) => {
    setEditingRole(role);
    setRoleName(role.name);
    setRoleDescription(role.description);
    setRoleColor(role.color);
    setPermissions(role.permissions || {
      viewAllBranchLeads: false,
      reassignLeads: false,
      exportReports: false,
      viewUnmaskedPhones: false,
      accessMarketing: false,
      approveBookings: false,
      manageStaff: false,
    });
    setIsModalOpen(true);
  };

  const handleSaveRole = (e: React.FormEvent) => {
    e.preventDefault();
    if (!roleName.trim()) return;

    let updatedRoles: RoleItem[];
    if (editingRole) {
      updatedRoles = rolesList.map(r => r.id === editingRole.id ? {
        ...r,
        name: roleName.trim(),
        description: roleDescription.trim() || 'Custom system role',
        color: roleColor,
        permissions
      } : r);
    } else {
      const newRoleItem: RoleItem = {
        id: `role_${Date.now()}`,
        name: roleName.trim(),
        description: roleDescription.trim() || 'Custom system role',
        color: roleColor,
        isSystem: false,
        permissions
      };
      updatedRoles = [...rolesList, newRoleItem];
    }

    setRolesList(updatedRoles);
    saveStoredRoles(updatedRoles);
    setIsModalOpen(false);
  };

  const handleDeleteRole = (id: string, name: string) => {
    if (confirm(`Are you sure you want to delete the role "${name}"?`)) {
      const updated = rolesList.filter(r => r.id !== id);
      setRolesList(updated);
      saveStoredRoles(updated);
    }
  };

  return (
    <div className="space-y-5 font-sans">
      {/* Top Action Bar */}
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3 bg-white p-4 rounded-2xl border border-slate-200 shadow-2xs">
        <div>
          <h3 className="text-sm font-black text-slate-900 flex items-center gap-2">
            <Shield className="w-4 h-4 text-indigo-600" /> System Roles & Access Control ({rolesList.length} Active Roles)
          </h3>
          <p className="text-xs text-slate-500 font-medium mt-0.5">
            Add custom roles, edit existing roles, and assign feature access permissions for Growmore CRM staff.
          </p>
        </div>
        <button
          type="button"
          onClick={handleOpenAddModal}
          className="flex items-center gap-1.5 px-4 py-2 bg-gradient-to-r from-indigo-600 to-purple-600 hover:from-indigo-700 hover:to-purple-700 text-white rounded-xl text-xs font-black shadow-md cursor-pointer transition-all hover:scale-[1.02] shrink-0"
        >
          <Plus className="w-4 h-4" />
          Add Custom Role
        </button>
      </div>

      {/* Roles Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {rolesList.map(role => (
          <div key={role.id} className="bg-white rounded-2xl border border-slate-200 p-5 space-y-4 hover:shadow-md transition-all flex flex-col justify-between">
            <div>
              <div className="flex items-center justify-between gap-2">
                <span className={`text-xs font-black px-3 py-1 rounded-lg border ${role.color}`}>
                  {role.name}
                </span>
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => handleOpenEditModal(role)}
                    className="p-1.5 rounded-lg hover:bg-slate-100 text-slate-600 hover:text-indigo-600 cursor-pointer transition-colors"
                    title="Edit Role & Permissions"
                  >
                    <Edit3 className="w-4 h-4" />
                  </button>
                  {!role.isSystem && (
                    <button
                      type="button"
                      onClick={() => handleDeleteRole(role.id, role.name)}
                      className="p-1.5 rounded-lg hover:bg-rose-50 text-slate-400 hover:text-rose-600 cursor-pointer transition-colors"
                      title="Delete Custom Role"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  )}
                </div>
              </div>

              <p className="text-xs text-slate-600 font-medium mt-2 leading-relaxed">
                {role.description}
              </p>
            </div>

            {/* Active Permissions List */}
            <div className="pt-3 border-t border-slate-100 space-y-2">
              <span className="text-[10px] font-black text-slate-400 uppercase tracking-widest block">
                ENABLED PERMISSIONS:
              </span>
              <div className="flex flex-wrap gap-1.5">
                {role.permissions.viewAllBranchLeads && <span className="px-2 py-0.5 bg-slate-100 text-slate-700 text-[10px] font-bold rounded">✓ All Branch Leads</span>}
                {role.permissions.reassignLeads && <span className="px-2 py-0.5 bg-slate-100 text-slate-700 text-[10px] font-bold rounded">✓ Reassign Leads</span>}
                {role.permissions.exportReports && <span className="px-2 py-0.5 bg-slate-100 text-slate-700 text-[10px] font-bold rounded">✓ Export Reports</span>}
                {role.permissions.viewUnmaskedPhones && <span className="px-2 py-0.5 bg-emerald-50 text-emerald-700 border border-emerald-200 text-[10px] font-bold rounded">✓ Phone Unmasking</span>}
                {role.permissions.accessMarketing && <span className="px-2 py-0.5 bg-purple-50 text-purple-700 border border-purple-200 text-[10px] font-bold rounded">✓ Meta Marketing</span>}
                {role.permissions.approveBookings && <span className="px-2 py-0.5 bg-amber-50 text-amber-700 border border-amber-200 text-[10px] font-bold rounded">✓ Approve Bookings</span>}
                {role.permissions.manageStaff && <span className="px-2 py-0.5 bg-rose-50 text-rose-700 border border-rose-200 text-[10px] font-bold rounded">✓ Staff Admin</span>}
              </div>
            </div>
          </div>
        ))}
      </div>

      {/* Add / Edit Role Modal */}
      {isModalOpen && (
        <div className="fixed inset-0 z-[9999] bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4 overscroll-contain">
          <div className="bg-white border border-slate-200 rounded-3xl w-full max-w-lg max-h-[92vh] flex flex-col shadow-2xl overflow-hidden font-sans animate-in zoom-in-95 duration-150">
            <div className="bg-gradient-to-r from-slate-900 via-indigo-900 to-slate-900 p-4 sm:p-5 text-white flex justify-between items-center shrink-0">
              <div>
                <span className="text-[10px] font-black uppercase tracking-wider bg-white/10 px-2.5 py-0.5 rounded-full inline-block mb-1 text-emerald-300">
                  Role Management
                </span>
                <h3 className="text-sm sm:text-base font-black text-white flex items-center gap-2">
                  <Shield className="w-4 h-4 text-emerald-400" />
                  {editingRole ? `Edit Role: ${editingRole.name}` : 'Add New System Role'}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setIsModalOpen(false)}
                className="p-1.5 text-slate-400 hover:text-white rounded-full hover:bg-white/10 transition-colors cursor-pointer shrink-0"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSaveRole} className="p-4 sm:p-5 space-y-4 text-xs overflow-y-auto overscroll-contain">
              <div>
                <label className="block text-[10px] font-black text-slate-500 uppercase tracking-widest mb-1">
                  ROLE TITLE <span className="text-rose-500">*</span>
                </label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Channel Partner Manager / Pre-Sales Executive"
                  value={roleName}
                  onChange={(e) => setRoleName(e.target.value)}
                  className="w-full bg-slate-50 border border-slate-200 rounded-xl p-2.5 text-xs font-bold text-slate-900 focus:outline-none focus:border-indigo-500"
                />
              </div>

              <div>
                <label className="block text-[10px] font-black text-slate-500 uppercase tracking-widest mb-1">
                  DESCRIPTION / SCOPE RESPONSIBILITIES
                </label>
                <input
                  type="text"
                  placeholder="e.g. Oversees Channel Partner onboardings & commission ledgers"
                  value={roleDescription}
                  onChange={(e) => setRoleDescription(e.target.value)}
                  className="w-full bg-slate-50 border border-slate-200 rounded-xl p-2.5 text-xs font-medium text-slate-900 focus:outline-none focus:border-indigo-500"
                />
              </div>

              <div>
                <label className="block text-[10px] font-black text-slate-500 uppercase tracking-widest mb-1.5">
                  BADGE COLOR THEME
                </label>
                <div className="flex flex-wrap gap-2">
                  {[
                    { label: '🟣 Purple', val: 'bg-purple-100 text-purple-800 border-purple-200' },
                    { label: '🔵 Blue', val: 'bg-blue-100 text-blue-800 border-blue-200' },
                    { label: '🟢 Emerald', val: 'bg-emerald-100 text-emerald-800 border-emerald-200' },
                    { label: '🟡 Amber', val: 'bg-amber-100 text-amber-800 border-amber-200' },
                    { label: '🔴 Rose', val: 'bg-rose-100 text-rose-800 border-rose-200' },
                    { label: '🩵 Cyan', val: 'bg-cyan-100 text-cyan-800 border-cyan-200' },
                  ].map(item => (
                    <button
                      key={item.val}
                      type="button"
                      onClick={() => setRoleColor(item.val)}
                      className={`px-3 py-1.5 rounded-xl text-xs font-bold border transition-all cursor-pointer ${roleColor === item.val ? 'ring-2 ring-indigo-500 font-extrabold scale-102' : ''} ${item.val}`}
                    >
                      {item.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="space-y-2 pt-2 border-t border-slate-100">
                <label className="block text-[10px] font-black text-slate-500 uppercase tracking-widest">
                  ACCESS & FEATURE PERMISSIONS
                </label>

                {[
                  { key: 'viewAllBranchLeads', label: 'View All Branch Leads (Global Access)' },
                  { key: 'reassignLeads', label: 'Reassign & Transfer Leads Across Staff' },
                  { key: 'exportReports', label: 'Export CSV Performance Reports & Analytics' },
                  { key: 'viewUnmaskedPhones', label: 'View Full Unmasked Customer Phone Numbers' },
                  { key: 'accessMarketing', label: 'Access Marketing & Meta Lead Ad Campaigns' },
                  { key: 'approveBookings', label: 'Approve Property Bookings & Token Payments' },
                  { key: 'manageStaff', label: 'Manage Staff Accounts, Roles & Passwords' },
                ].map(perm => (
                  <label key={perm.key} className="flex items-center gap-2.5 p-2 bg-slate-50 hover:bg-indigo-50/50 rounded-xl border border-slate-200/80 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={(permissions as any)[perm.key]}
                      onChange={(e) => setPermissions({ ...permissions, [perm.key]: e.target.checked })}
                      className="w-4 h-4 rounded text-indigo-600 focus:ring-indigo-500 cursor-pointer"
                    />
                    <span className="font-bold text-slate-800 text-xs">{perm.label}</span>
                  </label>
                ))}
              </div>

              <div className="flex gap-2 justify-end pt-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  className="px-4 py-2 text-slate-600 hover:text-slate-800 rounded-xl bg-slate-100 font-bold transition-colors cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 bg-gradient-to-r from-indigo-600 to-purple-600 hover:from-indigo-700 hover:to-purple-700 text-white font-extrabold rounded-xl shadow-md cursor-pointer transition-all flex items-center gap-1.5"
                >
                  <Check className="w-4 h-4" /> Save Role & Permissions
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

import { getStoredPhoneMaskingConfig, savePhoneMaskingConfig, PhoneMaskingConfig } from '../utils/phonePrivacy';

function PermissionsTab() {
  const [maskingConfig, setMaskingConfig] = useState<PhoneMaskingConfig>(getStoredPhoneMaskingConfig);
  const [newCampaignInput, setNewCampaignInput] = useState('');
  const [savedNotice, setSavedNotice] = useState('');
  const [permMatrix, setPermMatrix] = useState<Record<string, Record<string, boolean>>>(() => getStoredRolePermissions());
  const [matrixNotice, setMatrixNotice] = useState('');

  const handleToggleMatrixPermission = (role: string, mod: string) => {
    const updated = toggleRolePermission(permMatrix, role, mod);
    setPermMatrix(updated);
    saveStoredRolePermissions(updated);
    const enabled = Boolean(updated[role]?.[mod]);
    appendAuditLog('Super Admin', `${enabled ? 'Enabled' : 'Disabled'} ${mod} module access for ${role}`, 'Permissions');
    setMatrixNotice(`${role} → ${mod} access ${enabled ? 'enabled' : 'disabled'} & saved.`);
    setTimeout(() => setMatrixNotice(''), 3000);
  };

  const handleResetMatrixDefaults = () => {
    const reset = { ...DEFAULT_PERM_MATRIX };
    setPermMatrix(reset);
    saveStoredRolePermissions(reset);
    appendAuditLog('Super Admin', 'Reset module permission matrix to default configuration', 'Permissions');
    setMatrixNotice('Module permissions reset to factory defaults.');
    setTimeout(() => setMatrixNotice(''), 3000);
  };

  const updateConfig = (newConfig: PhoneMaskingConfig) => {
    setMaskingConfig(newConfig);
    savePhoneMaskingConfig(newConfig);
    setSavedNotice('✅ Lead phone masking configuration saved!');
    setTimeout(() => setSavedNotice(''), 3000);
  };

  const toggleCampaignMask = (campaignName: string) => {
    const isCurrentlyMasked = maskingConfig.maskedCampaigns.some(
      c => c.toLowerCase().trim() === campaignName.toLowerCase().trim()
    );

    let updatedCampaigns: string[];
    if (isCurrentlyMasked) {
      updatedCampaigns = maskingConfig.maskedCampaigns.filter(
        c => c.toLowerCase().trim() !== campaignName.toLowerCase().trim()
      );
    } else {
      updatedCampaigns = [...maskingConfig.maskedCampaigns, campaignName];
    }

    updateConfig({
      ...maskingConfig,
      maskedCampaigns: updatedCampaigns
    });
  };

  const handleAddCustomCampaignMask = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newCampaignInput.trim()) return;
    const name = newCampaignInput.trim();
    if (!maskingConfig.maskedCampaigns.includes(name)) {
      updateConfig({
        ...maskingConfig,
        maskedCampaigns: [...maskingConfig.maskedCampaigns, name]
      });
    }
    setNewCampaignInput('');
  };

  const ALL_CAMPAIGNS_LIST = [
    'Meta Ads Campaign',
    'Facebook Ads',
    'Instagram Leads',
    'Google PPC Ads',
    'Housing.com',
    'MagicBricks',
    'Walk-in Direct',
    'Cold Calling Campaign',
    'Newspaper & Hoarding'
  ];

  return (
    <div className="space-y-6 font-sans">
      
      {/* Lead Phone Privacy & Campaign Masking Admin Panel */}
      <div className="bg-gradient-to-r from-amber-500/10 via-amber-500/5 to-white border border-amber-300/80 rounded-2xl p-5 shadow-xs space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-amber-200/60">
          <div>
            <div className="flex items-center gap-2">
              <Shield className="w-5 h-5 text-amber-600" />
              <h3 className="text-sm font-black text-slate-900">Admin Lead Phone Number Privacy & Campaign Masking Access</h3>
            </div>
            <p className="text-xs text-slate-500 font-medium mt-0.5">
              Control whether telecallers and sales executives can view full 10-digit lead phone numbers or see masked numbers (+91 98*** **345) based on campaign.
            </p>
          </div>
          {savedNotice && (
            <span className="text-xs font-extrabold text-emerald-700 bg-emerald-100 border border-emerald-300 px-3 py-1 rounded-xl animate-in fade-in">
              {savedNotice}
            </span>
          )}
        </div>

        {/* Global Staff Masking Master Switch */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          <div className={`p-4 rounded-xl border transition-all ${
            maskingConfig.enableGlobalStaffMasking ? 'bg-amber-100/70 border-amber-400' : 'bg-white border-slate-200'
          }`}>
            <div className="flex items-start justify-between gap-2">
              <div>
                <span className="text-xs font-black text-slate-900 block">Global Staff Phone Masking</span>
                <p className="text-[11px] text-slate-500 mt-0.5">
                  When enabled, all non-admin staff (Telecallers & Sales Executives) will see masked phone numbers across all leads.
                </p>
              </div>
              <button
                type="button"
                onClick={() => updateConfig({ ...maskingConfig, enableGlobalStaffMasking: !maskingConfig.enableGlobalStaffMasking })}
                className="cursor-pointer"
              >
                {maskingConfig.enableGlobalStaffMasking ? (
                  <ToggleRight className="w-8 h-8 text-amber-600" />
                ) : (
                  <ToggleLeft className="w-8 h-8 text-slate-300" />
                )}
              </button>
            </div>
          </div>

          <div className={`p-4 rounded-xl border transition-all ${
            maskingConfig.maskAllCampaigns ? 'bg-purple-100/70 border-purple-400' : 'bg-white border-slate-200'
          }`}>
            <div className="flex items-start justify-between gap-2">
              <div>
                <span className="text-xs font-black text-slate-900 block">Mask All Campaign Leads</span>
                <p className="text-[11px] text-slate-500 mt-0.5">
                  Mask contact numbers for leads generated from ANY active marketing campaign.
                </p>
              </div>
              <button
                type="button"
                onClick={() => updateConfig({ ...maskingConfig, maskAllCampaigns: !maskingConfig.maskAllCampaigns })}
                className="cursor-pointer"
              >
                {maskingConfig.maskAllCampaigns ? (
                  <ToggleRight className="w-8 h-8 text-purple-600" />
                ) : (
                  <ToggleLeft className="w-8 h-8 text-slate-300" />
                )}
              </button>
            </div>
          </div>
        </div>

        {/* Campaign-Specific Phone Masking Selectors */}
        <div className="space-y-2 pt-2">
          <span className="text-[11px] font-black uppercase text-slate-500 tracking-wider block">
            Campaign-Based Phone Masking Controls (Select campaigns to mask lead contact numbers):
          </span>

          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-2">
            {ALL_CAMPAIGNS_LIST.map(camp => {
              const isMasked = maskingConfig.maskedCampaigns.some(c => c.toLowerCase().trim() === camp.toLowerCase().trim());
              return (
                <label
                  key={camp}
                  className={`flex items-center justify-between p-2.5 rounded-xl border cursor-pointer text-xs font-bold transition-all ${
                    isMasked ? 'bg-amber-500 text-white border-amber-600 shadow-2xs' : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                  }`}
                >
                  <span className="truncate">{camp}</span>
                  <input
                    type="checkbox"
                    checked={isMasked}
                    onChange={() => toggleCampaignMask(camp)}
                    className="accent-white cursor-pointer w-4 h-4"
                  />
                </label>
              );
            })}
          </div>

          {/* Custom Campaign Masking Form */}
          <form onSubmit={handleAddCustomCampaignMask} className="flex flex-col sm:flex-row gap-2 pt-2">
            <input
              type="text"
              value={newCampaignInput}
              onChange={(e) => setNewCampaignInput(e.target.value)}
              placeholder="Type specific campaign name to mask phone (e.g. Boisar Site Visit Ad)..."
              className="flex-1 bg-white border border-slate-300 rounded-xl px-3 py-2 text-xs font-bold text-slate-800 focus:outline-none focus:border-amber-500"
            />
            <button
              type="submit"
              disabled={!newCampaignInput.trim()}
              className="px-4 py-2 bg-amber-600 hover:bg-amber-700 text-white font-extrabold text-xs rounded-xl shadow-2xs transition-colors disabled:opacity-50 cursor-pointer shrink-0"
            >
              + Mask Campaign Phone
            </button>
          </form>

        </div>
      </div>

      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
        <div className="space-y-1">
          <h4 className="text-xs font-black text-slate-800 uppercase tracking-wider">Module Access Permissions</h4>
          <p className="text-xs text-slate-500">Click any cell below to toggle module access by role. Changes persist immediately.</p>
        </div>
        <button
          type="button"
          onClick={handleResetMatrixDefaults}
          className="px-3 py-1.5 rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 text-xs font-bold text-slate-600 cursor-pointer self-start sm:self-auto shrink-0"
        >
          Reset Defaults
        </button>
      </div>

      {matrixNotice && (
        <div className="flex items-center gap-2 p-3 bg-emerald-50 border border-emerald-200 text-emerald-800 rounded-xl text-xs font-semibold animate-in fade-in duration-200">
          <Check className="w-4 h-4 text-emerald-600 shrink-0" />
          <span>{matrixNotice}</span>
        </div>
      )}

      <div className="rounded-2xl border border-slate-200 overflow-auto">
        <table className="text-xs min-w-full">
          <thead>
            <tr className="bg-slate-50 border-b border-slate-100">
              <th className="text-left px-4 py-3 font-bold text-slate-500 uppercase tracking-wide text-[9.5px] w-36 sticky left-0 bg-slate-50">Module</th>
              {PERM_ROLES.map(r => (
                <th key={r} className="px-3 py-3 font-bold text-slate-500 uppercase tracking-wide text-[9px] text-center whitespace-nowrap">{r}</th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-50">
            {PERM_MODULES.map(mod => (
              <tr key={mod} className="hover:bg-slate-50">
                <td className="px-4 py-3 font-semibold text-slate-700 sticky left-0 bg-white">{mod}</td>
                {PERM_ROLES.map(role => {
                  const allowed = Boolean(permMatrix[role]?.[mod]);
                  return (
                    <td key={role} className="px-3 py-3 text-center">
                      <button
                        type="button"
                        onClick={() => handleToggleMatrixPermission(role, mod)}
                        aria-label={`Toggle ${mod} for ${role}`}
                        title={`Toggle ${mod} for ${role}`}
                        className={`w-7 h-7 rounded-lg flex items-center justify-center mx-auto cursor-pointer transition-all ${allowed
                            ? 'bg-emerald-50 border border-emerald-200 text-emerald-600 hover:bg-emerald-100'
                            : 'bg-slate-50 border border-slate-200 text-slate-300 hover:bg-slate-100 hover:text-slate-500'
                          }`}
                      >
                        {allowed ? <Check className="w-3.5 h-3.5" /> : <X className="w-3.5 h-3.5" />}
                      </button>
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

export function PipelineStagesTab({ leads = [], onUpdateLeads }: { leads?: Lead[]; onUpdateLeads?: (updated: Lead[]) => void }) {
  const [stages, setStages] = useState<PipelineStageConfig[]>(() => {
    return getStoredPipelineStages();
  });

  useEffect(() => {
    return subscribeToPipelineStages((updated) => {
      setStages(updated);
    });
  }, []);

  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingStageIndex, setEditingStageIndex] = useState<number | null>(null);
  useBodyScrollLock(isModalOpen);
  const [nameInput, setNameInput] = useState('');
  const [colorInput, setColorInput] = useState(() => getNextAvailableStageColor(getStoredPipelineStages()));
  const [rottingInput, setRottingInput] = useState(3);
  const [toastMsg, setToastMsg] = useState('');

  // Track which colors are used by each stage for conflict detection and unique-color indicators
  const colorOwnersMap = React.useMemo(() => {
    const map: Record<string, { stageName: string; index: number }[]> = {};
    stages.forEach((st, idx) => {
      const hex = normalizeHexColor(st.color);
      if (!map[hex]) map[hex] = [];
      map[hex].push({ stageName: st.name, index: idx });
    });
    return map;
  }, [stages]);

  const hasDuplicateStageColors = React.useMemo(
    () => Object.values(colorOwnersMap).some(owners => owners.length > 1),
    [colorOwnersMap]
  );

  const normalizedSelectedColor = normalizeHexColor(colorInput);
  const conflictingStageOwner = React.useMemo(() => {
    const owners = colorOwnersMap[normalizedSelectedColor] || [];
    return owners.find(o => o.index !== editingStageIndex) || null;
  }, [colorOwnersMap, normalizedSelectedColor, editingStageIndex]);
  const selectedColorOption = React.useMemo(
    () => PIPELINE_STAGE_COLOR_PALETTE.find(c => normalizeHexColor(c.hex) === normalizedSelectedColor) || null,
    [normalizedSelectedColor]
  );

  const saveStagesList = (
    newList: PipelineStageConfig[],
    renameMeta?: { oldName: string; newName: string }
  ) => {
    saveStoredPipelineStages(newList, renameMeta ? { renameMeta } : undefined);
    const updated = getStoredPipelineStages();
    setStages(updated);
    if (leads.length > 0) {
      let nextLeads = leads;
      let renameChangedCount = 0;
      if (renameMeta?.oldName && renameMeta?.newName && renameMeta.oldName !== renameMeta.newName) {
        const res = renamePipelineStageInLeadsCollection(nextLeads, renameMeta.oldName, renameMeta.newName);
        nextLeads = res.updatedLeads;
        renameChangedCount = res.changedLeads.length;
      }
      const migrated = migrateAllLeads(nextLeads, updated);
      const changed = migrated.filter((m, idx) => m !== leads[idx]);
      onUpdateLeads?.(migrated);
      if (changed.length > 0 || renameChangedCount > 0) {
        syncAllLeadsToFirebase(changed.length > 0 ? changed : migrated).catch(() => {});
      }
    }
  };

  const showToast = (msg: string) => {
    setToastMsg(msg);
    setTimeout(() => setToastMsg(''), 3500);
  };

  const handleMigrateAllLeads = () => {
    const currentStages = getStoredPipelineStages();
    const migrated = migrateAllLeads(leads, currentStages);
    if (onUpdateLeads) {
      onUpdateLeads(migrated);
    }
    try {
      localStorage.setItem('boss_crm_leads_v4', JSON.stringify(migrated));
    } catch {}
    showToast(`Successfully migrated ${migrated.length} leads to configured pipeline stages!`);
  };

  const getStageCount = (stageName: string) => {
    return leads.filter(l => {
      const st = l.status || (l as any).stage;
      return (st || '').toLowerCase() === stageName.toLowerCase();
    }).length;
  };

  const handleOpenAdd = () => {
    setEditingStageIndex(null);
    setNameInput('');
    setColorInput(getNextAvailableStageColor(stages));
    setRottingInput(3);
    setIsModalOpen(true);
  };

  const handleOpenEdit = (index: number) => {
    setEditingStageIndex(index);
    const target = stages[index];
    if (target) {
      setNameInput(target.name);
      setColorInput(normalizeHexColor(target.color));
      setRottingInput(target.rotting || 0);
    }
    setIsModalOpen(true);
  };

  const handleSaveStage = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = nameInput.trim();
    if (!cleanName) return;
    const finalColor = normalizeHexColor(colorInput);

    if (editingStageIndex !== null) {
      const previousStage = stages[editingStageIndex];
      const oldName = previousStage?.name || '';
      const updated = [...stages];
      updated[editingStageIndex] = {
        ...updated[editingStageIndex],
        name: cleanName,
        color: finalColor,
        rotting: Number(rottingInput) || 0
      };
      const renamed = Boolean(oldName && oldName !== cleanName);
      saveStagesList(updated, renamed ? { oldName, newName: cleanName } : undefined);
      showToast(`Pipeline stage "${cleanName}" updated successfully!`);
    } else {
      const newStage = {
        id: `ps_${Date.now()}`,
        name: cleanName,
        color: finalColor,
        position: stages.length + 1,
        rotting: Number(rottingInput) || 0
      };
      const updated = [...stages, newStage];
      saveStagesList(updated);
      showToast(`New pipeline stage "${cleanName}" created successfully!`);
    }

    setIsModalOpen(false);
  };

  const handleAssignUniqueColors = () => {
    const updated = assignUniqueStageColors(stages);
    saveStagesList(updated);
    showToast('Assigned distinct unique colors to all pipeline stages!');
  };

  const handleDeleteStage = (index: number) => {
    const target = stages[index];
    if (!target) return;
    if (window.confirm(`Are you sure you want to delete pipeline stage "${target.name}"?`)) {
      const updated = stages.filter((_, i) => i !== index);
      saveStagesList(updated);
      showToast(`Removed pipeline stage "${target.name}"`);
    }
  };

  const handleMoveUp = (index: number) => {
    if (index === 0) return;
    const updated = [...stages];
    const temp = updated[index];
    updated[index] = updated[index - 1];
    updated[index - 1] = temp;
    saveStagesList(updated);
  };

  const handleMoveDown = (index: number) => {
    if (index === stages.length - 1) return;
    const updated = [...stages];
    const temp = updated[index];
    updated[index] = updated[index + 1];
    updated[index + 1] = temp;
    saveStagesList(updated);
  };

  return (
    <div className="space-y-4 max-w-3xl font-sans">
      {toastMsg && (
        <div className="flex items-center gap-2 p-3.5 bg-emerald-500 text-white rounded-2xl text-xs font-bold shadow-lg animate-in fade-in slide-in-from-top duration-200">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{toastMsg}</span>
        </div>
      )}

      <div className="flex flex-col sm:flex-row sm:justify-between sm:items-center gap-3 bg-slate-50 p-3.5 px-4 rounded-xl border border-slate-200">
        <div>
          <span className="text-xs font-extrabold text-slate-800 uppercase tracking-wider block">
            {stages.length} Configured Pipeline Stages (Live Synchronized)
          </span>
          <span className="text-[11px] text-slate-400 font-medium">Add, reorder, or customize rotting thresholds for your CRM sales pipeline</span>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleMigrateAllLeads}
            className="flex items-center gap-1.5 px-3 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-bold cursor-pointer transition-all shadow-xs shrink-0"
            title="Migrate all existing CRM leads to strictly use the configured pipeline stages"
          >
            <Sparkles className="w-3.5 h-3.5" />
            Migrate Existing Leads ({leads.length})
          </button>
          <button
            type="button"
            onClick={handleOpenAdd}
            className="flex items-center gap-1.5 px-3.5 py-2 bg-[#00AFD1] hover:bg-[#0098b8] text-white rounded-xl text-xs font-bold cursor-pointer transition-all shadow-xs shrink-0"
          >
            <Plus className="w-4 h-4" />
            Add Stage
          </button>
        </div>
      </div>

      {hasDuplicateStageColors && (
        <div className="flex flex-wrap items-center justify-between gap-2 p-3 bg-amber-50 border border-amber-200 rounded-2xl text-xs">
          <div className="text-amber-900 font-semibold">
            Some pipeline stages currently share the same color. Assign unique colors so filter pills remain easy to distinguish.
          </div>
          <button
            type="button"
            onClick={handleAssignUniqueColors}
            className="px-3 py-1.5 bg-amber-600 hover:bg-amber-700 text-white font-bold rounded-xl text-xs cursor-pointer transition-colors shrink-0"
          >
            Assign Unique Colors
          </button>
        </div>
      )}

      <div className="space-y-2.5">
        {stages.map((stage, idx) => {
          const count = getStageCount(stage.name);
          const stageHex = normalizeHexColor(stage.color);
          const isSharedColor = (colorOwnersMap[stageHex]?.length || 0) > 1;

          return (
            <div key={stage.id || idx} className="bg-white rounded-2xl border border-slate-200 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:shadow-md transition-all">
              <div className="flex items-center gap-3">
                <span className="text-xs text-slate-400 w-6 font-mono font-bold">{idx + 1}.</span>
                <div className="w-4 h-4 rounded-full shrink-0 shadow-2xs border border-black/10" style={{ backgroundColor: stageHex }} />
                <div>
                  <div className="flex items-center gap-2 flex-wrap">
                    <h4 className="text-sm font-extrabold text-slate-900">{stage.name}</h4>
                    <span
                      className="px-2 py-0.5 rounded-full text-[10px] font-bold uppercase font-mono border"
                      style={{
                        backgroundColor: `${stageHex}18`,
                        borderColor: `${stageHex}55`,
                        color: stageHex
                      }}
                    >
                      {stageHex}
                    </span>
                    {isSharedColor && (
                      <span className="px-1.5 py-0.5 rounded-md bg-amber-100 text-amber-800 border border-amber-300 text-[10px] font-bold">
                        Shared color
                      </span>
                    )}
                  </div>
                  <p className="text-[11px] text-slate-400 font-normal">
                    {stage.rotting > 0 ? `Rotting Threshold: ${stage.rotting} days` : 'Terminal Stage'}
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2">
                <span className="px-3 py-1 rounded-full bg-indigo-50 border border-indigo-200 text-[#6366f1] font-black text-xs font-mono mr-1">
                  {count} Leads
                </span>

                {/* Move Up / Down Controls */}
                <div className="flex items-center gap-0.5 border-r border-slate-200 pr-1.5 mr-1">
                  <button
                    type="button"
                    disabled={idx === 0}
                    onClick={() => handleMoveUp(idx)}
                    className="p-1 rounded-lg hover:bg-slate-100 text-slate-400 hover:text-slate-700 disabled:opacity-30 cursor-pointer"
                    title="Move stage up"
                  >
                    <ChevronUp className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    disabled={idx === stages.length - 1}
                    onClick={() => handleMoveDown(idx)}
                    className="p-1 rounded-lg hover:bg-slate-100 text-slate-400 hover:text-slate-700 disabled:opacity-30 cursor-pointer"
                    title="Move stage down"
                  >
                    <ChevronDown className="w-4 h-4" />
                  </button>
                </div>

                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => handleOpenEdit(idx)}
                    className="p-1.5 rounded-lg hover:bg-slate-100 text-slate-500 cursor-pointer"
                    title="Edit stage name & color"
                  >
                    <Edit3 className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDeleteStage(idx)}
                    className="p-1.5 rounded-lg hover:bg-rose-100 text-slate-500 hover:text-rose-600 cursor-pointer"
                    title="Delete stage"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {/* Add / Edit Pipeline Stage Modal */}
      {isModalOpen && (
        <div className="fixed inset-0 bg-slate-950/70 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4 z-50 animate-in fade-in duration-150 overscroll-contain">
          <div className="bg-white rounded-3xl border border-slate-200 shadow-2xl max-w-md w-full max-h-[92vh] overflow-y-auto overscroll-contain p-4 sm:p-6 space-y-4 font-sans">
            <div className="flex justify-between items-center border-b border-slate-100 pb-3">
              <h3 className="text-base font-black text-slate-900 flex items-center gap-2">
                <GitBranch className="w-5 h-5 text-[#00AFD1]" />
                {editingStageIndex !== null ? 'Edit Pipeline Stage' : 'Add New Pipeline Stage'}
              </h3>
              <button
                type="button"
                onClick={() => setIsModalOpen(false)}
                className="w-8 h-8 rounded-full hover:bg-slate-100 text-slate-400 hover:text-slate-700 flex items-center justify-center cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSaveStage} className="space-y-4 text-xs">
              <div>
                <label className="block font-bold text-slate-700 mb-1">Stage Name</label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Token Received, Loan Sanctioned, Site Visit Done"
                  value={nameInput}
                  onChange={(e) => setNameInput(e.target.value)}
                  className="w-full bg-white border border-slate-200 rounded-xl px-3 py-2.5 text-slate-900 font-semibold focus:outline-none focus:border-[#00AFD1]"
                />
              </div>

              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label className="block font-bold text-slate-700">Stage Color</label>
                  <span
                    className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-bold border"
                    style={{
                      backgroundColor: `${normalizedSelectedColor}1f`,
                      borderColor: `${normalizedSelectedColor}59`,
                      color: '#0f172a'
                    }}
                  >
                    <span className="w-2 h-2 rounded-full shrink-0" style={{ backgroundColor: normalizedSelectedColor }} />
                    {nameInput.trim() || 'Stage Preview'}
                  </span>
                </div>

                <div className="flex items-center justify-between gap-2 mb-2.5 bg-slate-50 border border-slate-200 rounded-xl px-2.5 py-1.5">
                  <div className="flex items-center gap-2">
                    <input
                      type="color"
                      value={normalizedSelectedColor}
                      onChange={(e) => setColorInput(normalizeHexColor(e.target.value))}
                      className="w-8 h-8 rounded-lg border border-slate-200 p-0.5 cursor-pointer bg-white"
                      aria-label="Pick custom stage color"
                    />
                    <div className="leading-tight">
                      <span className="font-bold text-slate-800 block text-[11px]">
                        {selectedColorOption ? selectedColorOption.name : 'Custom Color'}
                      </span>
                      <span className="font-mono text-slate-500 font-bold uppercase text-[10px]">
                        {normalizedSelectedColor}
                      </span>
                    </div>
                  </div>
                  {conflictingStageOwner && (
                    <button
                      type="button"
                      onClick={() => setColorInput(getNextAvailableStageColor(stages, editingStageIndex))}
                      className="px-2.5 py-1 rounded-lg bg-indigo-50 hover:bg-indigo-100 text-indigo-700 border border-indigo-200 font-bold text-[10px] cursor-pointer transition-colors"
                    >
                      Pick Unused Color
                    </button>
                  )}
                </div>

                <div className="grid grid-cols-7 gap-2 pt-1" role="radiogroup" aria-label="Stage color presets">
                  {PIPELINE_STAGE_COLOR_PALETTE.map(({ hex, name }) => {
                    const normHex = normalizeHexColor(hex);
                    const isSelected = normalizedSelectedColor === normHex;
                    const usedByOther = (colorOwnersMap[normHex] || []).find(o => o.index !== editingStageIndex);
                    return (
                      <button
                        key={hex}
                        type="button"
                        onClick={() => setColorInput(normHex)}
                        aria-label={`${name} (${normHex})${usedByOther ? ` - in use by ${usedByOther.stageName}` : ''}`}
                        title={`${name} (${normHex})${usedByOther ? ` — In use by "${usedByOther.stageName}"` : ' — Available'}`}
                        className={`relative w-8 h-8 mx-auto rounded-full border-2 transition-all cursor-pointer flex items-center justify-center ${
                          isSelected
                            ? 'scale-110 border-slate-900 ring-2 ring-slate-900/20 shadow-md'
                            : usedByOther
                              ? 'border-white opacity-75 hover:opacity-100 hover:scale-105'
                              : 'border-white shadow-xs hover:scale-110'
                        }`}
                        style={{ backgroundColor: normHex }}
                      >
                        {isSelected ? (
                          <Check className="w-4 h-4 text-white drop-shadow-[0_1px_1px_rgba(0,0,0,0.7)]" />
                        ) : usedByOther ? (
                          <span className="w-2 h-2 rounded-full bg-white/90 shadow-2xs ring-1 ring-black/20" />
                        ) : null}
                      </button>
                    );
                  })}
                </div>

                <div className="flex items-center justify-between text-[10px] text-slate-400 mt-2">
                  <span>{PIPELINE_STAGE_COLOR_PALETTE.length} distinct preset shades • White dot = in use by another stage</span>
                </div>
                {conflictingStageOwner && (
                  <p className="mt-1.5 text-[11px] text-amber-700 bg-amber-50 border border-amber-200 rounded-lg px-2.5 py-1.5 font-medium">
                    Currently used by <strong>{conflictingStageOwner.stageName}</strong>. Select an unmarked dot for a unique filter color.
                  </p>
                )}
              </div>

              <div>
                <label className="block font-bold text-slate-700 mb-1">Rotting Threshold (Days)</label>
                <input
                  type="number"
                  min="0"
                  max="60"
                  value={rottingInput}
                  onChange={(e) => setRottingInput(Number(e.target.value))}
                  className="w-full bg-white border border-slate-200 rounded-xl px-3 py-2.5 text-slate-900 font-semibold focus:outline-none focus:border-[#00AFD1]"
                />
                <span className="text-[10px] text-slate-400 block mt-1">
                  Number of days before a lead in this stage is flagged as idle (0 = Terminal / no rotting)
                </span>
              </div>

              <div className="flex justify-end gap-2 pt-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  className="px-4 py-2 rounded-xl border border-slate-200 text-slate-600 font-bold hover:bg-slate-50 transition-colors cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 rounded-xl bg-[#00AFD1] hover:bg-[#0098b8] text-white font-bold transition-colors cursor-pointer shadow-md flex items-center gap-1.5"
                >
                  <Save className="w-4 h-4" /> Save Stage
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

function IntegrationsTab() {
  const [states, setStates] = useState<Record<string, boolean>>(() => getStoredIntegrationStates());
  const [toastMsg, setToastMsg] = useState('');

  const handleToggleIntegration = (name: string) => {
    setStates(prev => {
      const next = { ...prev, [name]: !prev[name] };
      saveStoredIntegrationStates(next);
      appendAuditLog('Super Admin', `${next[name] ? 'Connected' : 'Disconnected'} integration: ${name}`, 'Integrations');
      setToastMsg(`${name} ${next[name] ? 'connected' : 'disconnected'} & saved.`);
      setTimeout(() => setToastMsg(''), 3000);
      return next;
    });
  };

  return (
    <div className="space-y-6 max-w-3xl">
      {toastMsg && (
        <div className="flex items-center gap-2 p-3 bg-emerald-50 border border-emerald-200 text-emerald-800 rounded-xl text-xs font-semibold animate-in fade-in duration-200">
          <Check className="w-4 h-4 text-emerald-600 shrink-0" />
          <span>{toastMsg}</span>
        </div>
      )}

      <div>
        <h4 className="text-xs font-black uppercase tracking-wider text-slate-500 mb-2">Meta Ads Graph API & System User Health</h4>
        <MetaTokenHealthBanner variant="full" />
      </div>

      <div className="space-y-3">
        <h4 className="text-xs font-black uppercase tracking-wider text-slate-500">Connected Services & Webhook Gateways</h4>
        {INTEGRATIONS.map(intg => (
        <div key={intg.name} className="bg-white rounded-xl border border-slate-200 px-4 sm:px-5 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:shadow-sm transition-all">
          <div className="flex items-center gap-3">
            <span className="text-2xl shrink-0">{intg.icon}</span>
            <div>
              <p className="text-sm font-semibold text-slate-800">{intg.name}</p>
              <p className="text-xs text-slate-500 mt-0.5">{intg.description}</p>
            </div>
          </div>
          <div className="flex items-center justify-between sm:justify-end gap-3 shrink-0 pt-2 sm:pt-0 border-t sm:border-t-0 border-slate-100">
            <span className={`text-[10.5px] font-bold ${states[intg.name] ? 'text-emerald-600' : 'text-slate-400'}`}>
              {states[intg.name] ? 'Connected' : 'Disconnected'}
            </span>
            <button
              type="button"
              onClick={() => handleToggleIntegration(intg.name)}
              aria-label={`Toggle ${intg.name}`}
              className="cursor-pointer"
            >
              {states[intg.name]
                ? <ToggleRight className="w-8 h-8 text-[#00AFD1]" />
                : <ToggleLeft className="w-8 h-8 text-slate-300" />
              }
            </button>
          </div>
        </div>
      ))}
      </div>

      <div className="pt-6 border-t border-slate-200">
        <FormProjectMappingTable showCardWrapper={false} />
      </div>
    </div>
  );
}

function LeadSourcesTab({
  leads = [],
  onUpdateLeads,
}: {
  leads?: Lead[];
  onUpdateLeads?: (updated: Lead[]) => void;
}) {
  const [sources, setSources] = useState<string[]>(() => getStoredLeadSources());
  const [sourceError, setSourceError] = useState<string | null>(null);

  useEffect(() => {
    return subscribeToLeadSources((updated) => {
      setSources(updated);
    });
  }, []);

  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingSourceIndex, setEditingSourceIndex] = useState<number | null>(null);
  const [sourceInput, setSourceInput] = useState('');
  const [toastMsg, setToastMsg] = useState('');

  const showToast = (msg: string) => {
    setToastMsg(msg);
    setTimeout(() => setToastMsg(''), 3500);
  };

  const handleOpenAdd = () => {
    setEditingSourceIndex(null);
    setSourceInput('');
    setSourceError(null);
    setIsModalOpen(true);
  };

  const handleOpenEdit = (index: number) => {
    setEditingSourceIndex(index);
    setSourceInput(sources[index] || '');
    setSourceError(null);
    setIsModalOpen(true);
  };

  const handleDeleteSource = (index: number) => {
    const targetName = sources[index];
    if (window.confirm(`Are you sure you want to remove lead source "${targetName}"?`)) {
      const result = deleteLeadSourceOption(index, sources);
      if (!result.ok) {
        alert(result.error || 'Could not remove lead source.');
        return;
      }
      setSources(result.sources);
      showToast(`Removed lead source "${targetName}"`);
    }
  };

  const handleSaveSource = (e: React.FormEvent) => {
    e.preventDefault();
    if (editingSourceIndex !== null) {
      const result = renameLeadSourceOption(editingSourceIndex, sourceInput, sources);
      if (!result.ok) {
        setSourceError(result.error || 'Invalid lead source name.');
        return;
      }
      setSources(result.sources);
      if (result.oldName && result.newName && result.oldName !== result.newName) {
        appendAuditLog('Super Admin', `Renamed lead source "${result.oldName}" -> "${result.newName}"`, 'Lead Sources');
        if (leads && leads.length > 0) {
          const { updatedLeads, changedLeads } = renameLeadSourceInLeadsCollection(
            leads,
            result.oldName,
            result.newName
          );
          if (changedLeads.length > 0) {
            onUpdateLeads?.(updatedLeads);
            syncAllLeadsToFirebase(changedLeads).catch(() => {});
          }
        }
      }
      showToast(`Updated lead source from "${result.oldName}" to "${result.newName}"`);
    } else {
      const result = addLeadSourceOption(sourceInput, sources);
      if (!result.ok) {
        setSourceError(result.error || 'Invalid lead source name.');
        return;
      }
      setSources(result.sources);
      if (result.added) {
        appendAuditLog('Super Admin', `Added lead source "${result.added}"`, 'Lead Sources');
      }
      showToast(`Added new lead source: "${result.added}"`);
    }

    setSourceError(null);
    setIsModalOpen(false);
    setSourceInput('');
  };

  return (
    <div className="space-y-4 max-w-2xl font-sans">
      {toastMsg && (
        <div className="flex items-center gap-2 p-3 bg-emerald-50 border border-emerald-200 text-emerald-800 rounded-xl text-xs font-semibold animate-in fade-in duration-200">
          <Check className="w-4 h-4 text-emerald-600 shrink-0" />
          <span>{toastMsg}</span>
        </div>
      )}

      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-slate-50 p-3.5 rounded-2xl border border-slate-200">
        <div>
          <h3 className="text-xs font-extrabold text-slate-800 uppercase tracking-wider">Configured Lead Sources ({sources.length})</h3>
          <p className="text-[11px] text-slate-400 font-medium">Add, edit or organize lead origin channels for attribution tracking</p>
        </div>
        <button
          type="button"
          onClick={handleOpenAdd}
          className="flex items-center gap-1.5 px-4 py-2 bg-[#00AFD1] text-white rounded-xl text-xs font-bold cursor-pointer hover:bg-[#0098b8] shadow-xs active:scale-95 transition-all self-start sm:self-auto shrink-0"
        >
          <Plus className="w-4 h-4" />
          Add Source
        </button>
      </div>

      <div className="space-y-2">
        {sources.map((src, index) => (
          <div
            key={`${src}_${index}`}
            className="flex items-center justify-between bg-white rounded-2xl border border-slate-200/90 px-4 py-3 hover:shadow-xs transition-all group"
          >
            <div className="flex items-center gap-3">
              <div className="w-2.5 h-2.5 rounded-full bg-[#00AFD1] shrink-0" />
              <span className="text-xs font-extrabold text-slate-800">{src}</span>
            </div>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => handleOpenEdit(index)}
                className="p-1.5 rounded-lg hover:bg-slate-100 text-slate-400 hover:text-slate-700 cursor-pointer transition-colors"
                title={`Edit ${src}`}
              >
                <Edit3 className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => handleDeleteSource(index)}
                className="p-1.5 rounded-lg hover:bg-rose-100 text-slate-400 hover:text-rose-600 cursor-pointer transition-colors"
                title={`Delete ${src}`}
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        ))}
      </div>

      {isModalOpen && (
        <Modal
          isOpen={isModalOpen}
          title={editingSourceIndex !== null ? `Edit Lead Source` : `Add New Lead Source`}
          subtitle="Configure marketing channel or lead origin source name"
          onClose={() => setIsModalOpen(false)}
        >
          <form onSubmit={handleSaveSource} className="space-y-4 text-xs">
            <div>
              <label className="block text-slate-700 font-bold mb-1.5">
                Lead Source Name *
              </label>
              <input
                type="text"
                required
                placeholder="e.g. YouTube Ads, Print Media, Exhibition 2026..."
                value={sourceInput}
                onChange={(e) => {
                  setSourceInput(e.target.value);
                  if (sourceError) setSourceError(null);
                }}
                className={`w-full bg-slate-50 border text-slate-800 font-semibold text-xs rounded-xl p-3 focus:outline-none ${sourceError ? 'border-rose-400 focus:border-rose-500' : 'border-slate-200 focus:border-[#00AFD1]'}`}
                autoFocus
              />
              {sourceError && (
                <p className="mt-1.5 text-[11px] font-bold text-rose-600">{sourceError}</p>
              )}
            </div>

            <div className="flex justify-end gap-2 pt-3 border-t border-slate-100">
              <button
                type="button"
                onClick={() => setIsModalOpen(false)}
                className="px-4 py-2 border rounded-xl font-semibold text-slate-600 hover:bg-slate-50 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="flex items-center gap-1.5 px-5 py-2 bg-[#00AFD1] text-white font-extrabold rounded-xl hover:bg-[#0098b8] cursor-pointer shadow-xs active:scale-95"
              >
                <Plus className="w-4 h-4" />
                {editingSourceIndex !== null ? 'Save Changes' : 'Create Lead Source'}
              </button>
            </div>
          </form>
        </Modal>
      )}
    </div>
  );
}

export function getStoredTagsList(): CrmTagItem[] {
  return getSyncedTagsList();
}

function TagsTab({
  leads = [],
  onUpdateLeads,
}: {
  leads?: Lead[];
  onUpdateLeads?: (updated: Lead[]) => void;
}) {
  const [tags, setTags] = useState<CrmTagItem[]>(getSyncedTagsList);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingIndex, setEditingIndex] = useState<number | null>(null);
  const [tagName, setTagName] = useState('');
  const [tagColor, setTagColor] = useState('#6366f1');
  const [tagCount, setTagCount] = useState<number>(0);
  const [toastMsg, setToastMsg] = useState('');

  useEffect(() => {
    return subscribeToCrmTags(setTags);
  }, []);

  const showToast = (msg: string) => {
    setToastMsg(msg);
    setTimeout(() => setToastMsg(''), 3000);
  };

  const saveTags = (
    newList: CrmTagItem[],
    renameMeta?: { oldName: string; newName: string }
  ) => {
    setTags(newList);
    persistCrmTagsToCloudAndServer(newList, renameMeta).catch(() => {});
  };

  const handleOpenAddModal = () => {
    setEditingIndex(null);
    setTagName('');
    setTagColor('#6366f1');
    setTagCount(0);
    setIsModalOpen(true);
  };

  const handleOpenEditModal = (idx: number) => {
    const target = tags[idx];
    setEditingIndex(idx);
    setTagName(target.name);
    setTagColor(target.color);
    setTagCount(target.count || 0);
    setIsModalOpen(true);
  };

  const handleDeleteTag = (idx: number) => {
    const target = tags[idx];
    if (confirm(`Are you sure you want to delete tag "${target.name}"?`)) {
      const updated = tags.filter((_, i) => i !== idx);
      saveTags(updated);
      showToast(`Tag "${target.name}" deleted successfully.`);
    }
  };

  const handleColorChange = (idx: number, newColor: string) => {
    const nowIso = new Date().toISOString();
    const updated = tags.map((t, i) =>
      i === idx ? { ...t, color: newColor, updatedAt: nowIso } : t
    );
    saveTags(updated);
  };

  const handleSaveSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const validation = validateTagSaveInput(tags, tagName, editingIndex);
    if (validation.ok === false) {
      alert(validation.error);
      return;
    }
    const cleanName = validation.cleanName;
    const nowIso = new Date().toISOString();

    if (editingIndex === null) {
      const newTag: CrmTagItem = {
        id: `tag_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        name: cleanName,
        color: tagColor,
        count: Number(tagCount) || 0,
        createdAt: nowIso,
        updatedAt: nowIso,
      };
      const updated = [...tags, newTag];
      saveTags(updated);
      showToast(`Tag "${cleanName}" created successfully!`);
    } else {
      const previousTag = tags[editingIndex];
      const oldName = previousTag?.name || '';
      const updated = tags.map((t, i) =>
        i === editingIndex
          ? {
              ...t,
              name: cleanName,
              color: tagColor,
              count: Number(tagCount) || 0,
              updatedAt: nowIso,
            }
          : t
      );
      const renamed = Boolean(oldName && oldName !== cleanName);
      saveTags(updated, renamed ? { oldName, newName: cleanName } : undefined);
      if (renamed && leads && leads.length > 0) {
        const { updatedLeads, changedLeads } = renameTagInLeadsCollection(
          leads,
          oldName,
          cleanName
        );
        if (changedLeads.length > 0) {
          onUpdateLeads?.(updatedLeads);
          syncAllLeadsToFirebase(changedLeads).catch(() => {});
        }
      }
      showToast(`Tag "${cleanName}" updated successfully!`);
    }
    setIsModalOpen(false);
  };

  const PRESET_COLORS = ['#ef4444', '#f97316', '#f59e0b', '#22c55e', '#06b6d4', '#3b82f6', '#6366f1', '#8b5cf6', '#ec4899', '#94a3b8'];

  return (
    <div className="space-y-4 max-w-2xl font-sans">
      {/* Toast Notification */}
      {toastMsg && (
        <div className="flex items-center gap-2 p-3.5 bg-emerald-50 border border-emerald-200 text-emerald-900 rounded-xl text-xs font-bold shadow-sm animate-in fade-in">
          <CheckCircle className="w-4 h-4 text-emerald-600 shrink-0" />
          <span>{toastMsg}</span>
        </div>
      )}

      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-slate-50 border border-slate-200 p-4 rounded-2xl">
        <div>
          <h3 className="text-sm font-extrabold text-slate-900">CRM Tag Management</h3>
          <p className="text-xs text-slate-500">Create, edit and organize tags for lead classification across Growmore CRM</p>
        </div>
        <button
          type="button"
          onClick={handleOpenAddModal}
          className="flex items-center gap-1.5 px-4 py-2 bg-[#00AFD1] hover:bg-[#0098b8] text-white rounded-xl text-xs font-extrabold cursor-pointer shadow-xs active:scale-95 transition-all self-start sm:self-auto shrink-0"
        >
          <Plus className="w-4 h-4" />
          <span>Add Tag</span>
        </button>
      </div>

      <div className="space-y-2.5">
        {tags.map((tag, idx) => (
          <div key={tag.id || `tag_row_${idx}`} className="flex items-center justify-between bg-white rounded-xl border border-slate-200 p-3.5 hover:border-slate-300 hover:shadow-sm transition-all">
            <div className="flex items-center gap-3">
              <div className="w-3.5 h-3.5 rounded-full shrink-0 shadow-2xs" style={{ backgroundColor: tag.color }} />
              <span className="text-sm font-semibold text-slate-800 tracking-tight">{tag.name}</span>
              <span className="text-[10px] font-bold text-slate-500 bg-slate-100 border border-slate-200 px-2 py-0.5 rounded-full">
                {tag.count} leads
              </span>
            </div>
            <div className="flex items-center gap-2">
              <input
                type="color"
                value={tag.color}
                onChange={(e) => handleColorChange(idx, e.target.value)}
                className="w-7 h-7 rounded cursor-pointer border-0 bg-transparent p-0"
                title="Click to quick change tag color"
              />
              <button
                type="button"
                onClick={() => handleOpenEditModal(idx)}
                className="p-1.5 rounded-lg hover:bg-slate-100 text-slate-500 hover:text-slate-900 transition-colors cursor-pointer"
                title={`Edit tag ${tag.name}`}
              >
                <Edit3 className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => handleDeleteTag(idx)}
                className="p-1.5 rounded-lg hover:bg-rose-100 text-slate-400 hover:text-rose-600 transition-colors cursor-pointer"
                title={`Delete tag ${tag.name}`}
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        ))}
      </div>

      {/* Add / Edit Tag Modal */}
      {isModalOpen && (
        <Modal
          isOpen={isModalOpen}
          onClose={() => setIsModalOpen(false)}
          title={editingIndex !== null ? `Edit Tag "${tags[editingIndex]?.name}"` : 'Create New Tag'}
        >
          <form onSubmit={handleSaveSubmit} className="space-y-4">
            <div>
              <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5">Tag Name</label>
              <input
                type="text"
                required
                placeholder="e.g. Hot-Lead, VIP Client, Site Visit..."
                value={tagName}
                onChange={(e) => setTagName(e.target.value)}
                className="w-full text-xs rounded-xl bg-slate-50 border border-slate-200 p-2.5 font-semibold text-slate-800 focus:border-[#00AFD1] focus:outline-none"
              />
              <p className="text-[11px] text-slate-400 mt-1">Spelling and capitalization are preserved exactly as entered (e.g. &quot;Hot-lead&quot; or &quot;Hot Lead&quot;).</p>
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5">Tag Color</label>
              <div className="flex items-center gap-3">
                <input
                  type="color"
                  value={tagColor}
                  onChange={(e) => setTagColor(e.target.value)}
                  className="w-10 h-10 rounded-xl border border-slate-200 cursor-pointer p-0.5 bg-white"
                />
                <div className="flex items-center gap-1.5 flex-wrap">
                  {PRESET_COLORS.map(c => (
                    <button
                      key={c}
                      type="button"
                      onClick={() => setTagColor(c)}
                      className={`w-6 h-6 rounded-full border-2 transition-all cursor-pointer ${tagColor === c ? 'border-slate-900 scale-110 shadow-sm' : 'border-transparent hover:scale-105'}`}
                      style={{ backgroundColor: c }}
                    />
                  ))}
                </div>
              </div>
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5">Assigned Lead Count (Initial)</label>
              <input
                type="number"
                min="0"
                value={tagCount}
                onChange={(e) => setTagCount(Number(e.target.value))}
                className="w-full text-xs rounded-xl bg-slate-50 border border-slate-200 p-2.5 font-bold text-slate-800 focus:border-[#00AFD1] focus:outline-none"
              />
            </div>

            <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-100">
              <button
                type="button"
                onClick={() => setIsModalOpen(false)}
                className="px-4 py-2 rounded-xl text-xs font-bold text-slate-600 hover:bg-slate-100 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="flex items-center gap-1.5 px-5 py-2 bg-[#00AFD1] hover:bg-[#0098b8] text-white font-extrabold text-xs rounded-xl cursor-pointer shadow-xs active:scale-95 transition-all"
              >
                <Check className="w-4 h-4" />
                <span>{editingIndex !== null ? 'Save Changes' : 'Create Tag'}</span>
              </button>
            </div>
          </form>
        </Modal>
      )}
    </div>
  );
}

export {
  DEFAULT_UNQUALIFIED_REASONS,
  getStoredUnqualifiedReasons
} from '../services/unqualifiedReasonsService';

function UnqualifiedReasonsTab({
  leads = [],
  onUpdateLeads,
}: {
  leads?: Lead[];
  onUpdateLeads?: (updated: Lead[]) => void;
}) {
  const [reasons, setReasons] = useState<string[]>(getStoredUnqualifiedReasons);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingIndex, setEditingIndex] = useState<number | null>(null);
  const [reasonInput, setReasonInput] = useState('');
  const [toastMsg, setToastMsg] = useState('');

  useEffect(() => {
    return subscribeToUnqualifiedReasons(setReasons);
  }, []);

  const showToast = (msg: string) => {
    setToastMsg(msg);
    setTimeout(() => setToastMsg(''), 3000);
  };

  const saveReasons = (
    newList: string[],
    renameMeta?: { oldName: string; newName: string }
  ) => {
    setReasons(newList);
    persistUnqualifiedReasonsToCloudAndServer(newList, renameMeta).catch(() => {});
  };

  const handleOpenAddModal = () => {
    setEditingIndex(null);
    setReasonInput('');
    setIsModalOpen(true);
  };

  const handleOpenEditModal = (idx: number) => {
    setEditingIndex(idx);
    setReasonInput(reasons[idx]);
    setIsModalOpen(true);
  };

  const handleDeleteReason = (idx: number) => {
    const target = reasons[idx];
    if (confirm(`Are you sure you want to remove unqualified reason "${target}"?`)) {
      const updated = reasons.filter((_, i) => i !== idx);
      saveReasons(updated);
      showToast(`Removed unqualified reason "${target}"`);
    }
  };

  const handleSaveSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const clean = reasonInput.replace(/\s+/g, ' ').trim();
    if (!clean) return;

    if (editingIndex === null) {
      if (reasons.some(r => r.toLowerCase() === clean.toLowerCase())) {
        alert(`Unqualified reason "${clean}" already exists!`);
        return;
      }
      const updated = [...reasons, clean];
      saveReasons(updated);
      appendAuditLog('Super Admin', `Created unqualified reason "${clean}"`, 'Unqualified Reasons');
      showToast(`Created unqualified reason "${clean}"`);
    } else {
      const duplicateIdx = reasons.findIndex((r, i) => i !== editingIndex && r.toLowerCase() === clean.toLowerCase());
      if (duplicateIdx !== -1) {
        alert(`Unqualified reason "${clean}" already exists!`);
        return;
      }
      const oldName = reasons[editingIndex] || '';
      const updated = reasons.map((r, i) => i === editingIndex ? clean : r);
      const renamed = Boolean(oldName && oldName !== clean);
      saveReasons(updated, renamed ? { oldName, newName: clean } : undefined);
      if (renamed) {
        appendAuditLog('Super Admin', `Updated unqualified reason "${oldName}" -> "${clean}"`, 'Unqualified Reasons');
        if (leads && leads.length > 0) {
          const { updatedLeads, changedLeads } = renameUnqualifiedReasonInLeadsCollection(
            leads,
            oldName,
            clean
          );
          if (changedLeads.length > 0) {
            onUpdateLeads?.(updatedLeads);
            syncAllLeadsToFirebase(changedLeads).catch(() => {});
          }
        }
      }
      showToast(`Updated unqualified reason to "${clean}"`);
    }
    setIsModalOpen(false);
  };

  return (
    <div className="space-y-4 max-w-2xl font-sans">
      {toastMsg && (
        <div className="flex items-center gap-2 p-3.5 bg-emerald-50 border border-emerald-200 text-emerald-900 rounded-xl text-xs font-bold shadow-sm animate-in fade-in">
          <CheckCircle className="w-4 h-4 text-emerald-600 shrink-0" />
          <span>{toastMsg}</span>
        </div>
      )}

      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-slate-50 border border-slate-200 p-4 rounded-2xl">
        <div>
          <h3 className="text-sm font-extrabold text-slate-900">Lead Unqualified Reasons Config</h3>
          <p className="text-xs text-slate-500">Configure custom drop-down options when staff mark leads as Unqualified</p>
        </div>
        <button
          type="button"
          onClick={handleOpenAddModal}
          className="flex items-center gap-1.5 px-4 py-2 bg-[#00AFD1] hover:bg-[#0098b8] text-white rounded-xl text-xs font-extrabold cursor-pointer shadow-xs active:scale-95 transition-all self-start sm:self-auto shrink-0"
        >
          <Plus className="w-4 h-4" />
          <span>Add Unqualified Reason</span>
        </button>
      </div>

      <div className="space-y-2">
        {reasons.map((reason, idx) => (
          <div key={reason} className="flex items-center justify-between bg-white rounded-xl border border-slate-200 px-4 py-3 hover:shadow-sm transition-all">
            <div className="flex items-center gap-3">
              <span className="w-6 text-xs font-mono font-bold text-slate-400">{idx + 1}.</span>
              <span className="text-xs font-extrabold text-slate-800">{reason}</span>
            </div>
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => handleOpenEditModal(idx)}
                className="p-1.5 rounded-lg hover:bg-slate-100 text-slate-500 hover:text-slate-900 transition-colors cursor-pointer"
                title="Edit reason"
              >
                <Edit3 className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => handleDeleteReason(idx)}
                className="p-1.5 rounded-lg hover:bg-rose-100 text-slate-400 hover:text-rose-600 transition-colors cursor-pointer"
                title="Delete reason"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        ))}
      </div>

      {isModalOpen && (
        <Modal
          isOpen={isModalOpen}
          onClose={() => setIsModalOpen(false)}
          title={editingIndex !== null ? 'Edit Unqualified Reason' : 'Add New Unqualified Reason'}
        >
          <form onSubmit={handleSaveSubmit} className="space-y-4">
            <div>
              <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5">Unqualified Reason Name</label>
              <input
                type="text"
                required
                placeholder="e.g. Out of Budget, Invalid Number, Location Not Preferred..."
                value={reasonInput}
                onChange={(e) => setReasonInput(e.target.value)}
                className="w-full text-xs rounded-xl bg-slate-50 border border-slate-200 p-2.5 font-bold text-slate-800 focus:border-[#00AFD1] focus:outline-none"
              />
            </div>
            <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-100">
              <button
                type="button"
                onClick={() => setIsModalOpen(false)}
                className="px-4 py-2 rounded-xl text-xs font-bold text-slate-600 hover:bg-slate-100 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="flex items-center gap-1.5 px-5 py-2 bg-[#00AFD1] hover:bg-[#0098b8] text-white font-extrabold text-xs rounded-xl cursor-pointer shadow-xs active:scale-95 transition-all"
              >
                <Check className="w-4 h-4" />
                <span>{editingIndex !== null ? 'Save Changes' : 'Create Reason'}</span>
              </button>
            </div>
          </form>
        </Modal>
      )}
    </div>
  );
}

function LostReasonsTab({
  leads = [],
  onUpdateLeads,
}: {
  leads?: Lead[];
  onUpdateLeads?: (updated: Lead[]) => void;
}) {
  const [reasons, setReasons] = useState<string[]>(() => getStoredLostReasons());
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingIndex, setEditingIndex] = useState<number | null>(null);
  const [reasonInput, setReasonInput] = useState('');
  const [toastMsg, setToastMsg] = useState('');

  useEffect(() => {
    return subscribeToLostReasons(setReasons);
  }, []);

  const persistReasons = (
    updated: string[],
    renameMeta?: { oldName: string; newName: string }
  ) => {
    setReasons(updated);
    persistLostReasonsToCloudAndServer(updated, renameMeta).catch(() => {});
  };

  const showToast = (msg: string) => {
    setToastMsg(msg);
    setTimeout(() => setToastMsg(''), 3500);
  };

  const handleOpenAdd = () => {
    setEditingIndex(null);
    setReasonInput('');
    setIsModalOpen(true);
  };

  const handleOpenEdit = (idx: number) => {
    setEditingIndex(idx);
    setReasonInput(reasons[idx] || '');
    setIsModalOpen(true);
  };

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    const clean = reasonInput.replace(/\s+/g, ' ').trim();
    if (!clean) return;
    if (editingIndex === null) {
      if (reasons.some(r => r.toLowerCase() === clean.toLowerCase())) {
        alert(`Reason "${clean}" already exists.`);
        return;
      }
      persistReasons([...reasons, clean]);
      appendAuditLog('Super Admin', `Added lead lost reason "${clean}"`, 'Lost Reasons');
      showToast(`Added lead lost reason "${clean}".`);
    } else {
      const duplicateIdx = reasons.findIndex((r, i) => i !== editingIndex && r.toLowerCase() === clean.toLowerCase());
      if (duplicateIdx !== -1) {
        alert(`Reason "${clean}" already exists.`);
        return;
      }
      const oldName = reasons[editingIndex] || '';
      const updated = reasons.map((r, i) => (i === editingIndex ? clean : r));
      const renamed = Boolean(oldName && oldName !== clean);
      persistReasons(updated, renamed ? { oldName, newName: clean } : undefined);
      if (renamed) {
        appendAuditLog('Super Admin', `Updated lead lost reason "${oldName}" -> "${clean}"`, 'Lost Reasons');
        if (leads && leads.length > 0) {
          const { updatedLeads, changedLeads } = renameLostReasonInLeadsCollection(
            leads,
            oldName,
            clean
          );
          if (changedLeads.length > 0) {
            onUpdateLeads?.(updatedLeads);
            syncAllLeadsToFirebase(changedLeads).catch(() => {});
          }
        }
      } else {
        appendAuditLog('Super Admin', `Updated lead lost reason to "${clean}"`, 'Lost Reasons');
      }
      showToast(`Updated lead lost reason to "${clean}".`);
    }
    setIsModalOpen(false);
  };

  const handleDelete = (idx: number) => {
    const target = reasons[idx];
    if (!target) return;
    if (!window.confirm(`Remove lost reason "${target}"?`)) return;
    const updated = reasons.filter((_, i) => i !== idx);
    persistReasons(updated);
    appendAuditLog('Super Admin', `Removed lead lost reason "${target}"`, 'Lost Reasons');
    showToast(`Removed lead lost reason "${target}".`);
  };

  return (
    <div className="space-y-4 max-w-2xl font-sans">
      {toastMsg && (
        <div className="flex items-center gap-2 p-3.5 bg-emerald-50 border border-emerald-200 text-emerald-900 rounded-xl text-xs font-bold shadow-sm animate-in fade-in">
          <CheckCircle className="w-4 h-4 text-emerald-600 shrink-0" />
          <span>{toastMsg}</span>
        </div>
      )}

      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-slate-50 border border-slate-200 p-4 rounded-2xl">
        <div>
          <h3 className="text-sm font-extrabold text-slate-900">Lead Lost Reasons ({reasons.length})</h3>
          <p className="text-xs text-slate-500">Standardized reasons recorded when opportunities or deals are marked Lost</p>
        </div>
        <button
          type="button"
          onClick={handleOpenAdd}
          className="flex items-center gap-1.5 px-4 py-2 bg-[#00AFD1] hover:bg-[#0098b8] text-white rounded-xl text-xs font-extrabold cursor-pointer shadow-xs self-start sm:self-auto shrink-0"
        >
          <Plus className="w-4 h-4" />
          Add Lost Reason
        </button>
      </div>

      <div className="space-y-2">
        {reasons.map((reason, idx) => (
          <div key={`${reason}-${idx}`} className="flex items-center justify-between gap-3 bg-white rounded-xl border border-slate-200 px-4 py-3 hover:shadow-sm transition-all">
            <div className="flex items-center gap-3 min-w-0">
              <span className="w-6 text-xs font-mono font-bold text-slate-400 shrink-0">{idx + 1}.</span>
              <span className="text-xs font-extrabold text-slate-800 break-words">{reason}</span>
            </div>
            <div className="flex items-center gap-1 shrink-0">
              <button
                type="button"
                onClick={() => handleOpenEdit(idx)}
                className="p-1.5 rounded-lg hover:bg-slate-100 text-slate-500 hover:text-slate-900 cursor-pointer"
                title="Edit lost reason"
              >
                <Edit3 className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => handleDelete(idx)}
                className="p-1.5 rounded-lg hover:bg-rose-50 text-slate-400 hover:text-rose-600 cursor-pointer"
                title="Delete lost reason"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        ))}
      </div>

      {isModalOpen && (
        <Modal
          isOpen={isModalOpen}
          title={editingIndex === null ? 'Add Lead Lost Reason' : 'Edit Lead Lost Reason'}
          subtitle="Saved choices persist immediately across your organization."
          onClose={() => setIsModalOpen(false)}
        >
          <form onSubmit={handleSave} className="space-y-4 text-xs">
            <Field label="Reason Label">
              <input
                className={inputCls}
                value={reasonInput}
                onChange={e => setReasonInput(e.target.value)}
                placeholder="e.g. Pricing above budget"
                required
              />
            </Field>
            <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
              <button type="button" onClick={() => setIsModalOpen(false)} className="px-4 py-2 border border-slate-200 rounded-xl font-semibold text-slate-600 hover:bg-slate-50 cursor-pointer">
                Cancel
              </button>
              <button type="submit" className="px-5 py-2 bg-[#00AFD1] hover:bg-[#0098b8] text-white font-bold rounded-xl cursor-pointer">
                Save Reason
              </button>
            </div>
          </form>
        </Modal>
      )}
    </div>
  );
}

function CustomFieldsTab() {
  const [fields, setFields] = useState<CustomFieldConfig[]>(() => getStoredCustomFields());
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [toastMsg, setToastMsg] = useState('');

  useEffect(() => {
    return subscribeToCustomFields(setFields);
  }, []);
  const [formState, setFormState] = useState<{
    label: string;
    key: string;
    entity: 'Lead' | 'Booking' | 'Project';
    type: 'text' | 'number' | 'select' | 'date';
    optionsText: string;
    required: boolean;
  }>({
    label: '',
    key: '',
    entity: 'Lead',
    type: 'text',
    optionsText: '',
    required: false,
  });

  const persistFields = (updated: CustomFieldConfig[]) => {
    setFields(updated);
    persistCustomFieldsToCloudAndServer(updated).catch(() => {});
  };

  const showToast = (msg: string) => {
    setToastMsg(msg);
    setTimeout(() => setToastMsg(''), 3500);
  };

  const toSlugKey = (label: string) =>
    label.toLowerCase().trim().replace(/[^a-z0-9]+/g, '_').replace(/^_+|_+$/g, '') || `field_${Date.now()}`;

  const handleOpenAdd = () => {
    setEditingId(null);
    setFormState({ label: '', key: '', entity: 'Lead', type: 'text', optionsText: '', required: false });
    setIsModalOpen(true);
  };

  const handleOpenEdit = (cf: CustomFieldConfig) => {
    setEditingId(cf.id);
    setFormState({
      label: cf.label,
      key: cf.key,
      entity: cf.entity,
      type: cf.type,
      optionsText: (cf.options || []).join(', '),
      required: cf.required,
    });
    setIsModalOpen(true);
  };

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanLabel = formState.label.trim();
    if (!cleanLabel) return;
    const cleanKey = (formState.key.trim() || toSlugKey(cleanLabel));
    const options = formState.type === 'select'
      ? formState.optionsText.split(',').map(s => s.trim()).filter(Boolean)
      : undefined;

    if (editingId) {
      const updated = fields.map(f => f.id === editingId ? {
        ...f,
        label: cleanLabel,
        key: cleanKey,
        entity: formState.entity,
        type: formState.type,
        options,
        required: formState.required,
      } : f);
      persistFields(updated);
      appendAuditLog('Super Admin', `Updated custom field "${cleanLabel}" (${formState.entity})`, 'Custom Fields');
      showToast(`Updated custom field "${cleanLabel}".`);
    } else {
      const created: CustomFieldConfig = {
        id: `cf_${Date.now()}`,
        label: cleanLabel,
        key: cleanKey,
        entity: formState.entity,
        type: formState.type,
        options,
        required: formState.required,
        active: true,
      };
      persistFields([...fields, created]);
      appendAuditLog('Super Admin', `Added custom field "${cleanLabel}" (${formState.entity})`, 'Custom Fields');
      showToast(`Added custom field "${cleanLabel}".`);
    }
    setIsModalOpen(false);
  };

  const handleToggleActive = (id: string) => {
    const updated = fields.map(f => f.id === id ? { ...f, active: !f.active } : f);
    persistFields(updated);
    const target = updated.find(f => f.id === id);
    if (target) showToast(`Custom field "${target.label}" ${target.active ? 'enabled' : 'disabled'}.`);
  };

  const handleDelete = (id: string, label: string) => {
    if (!window.confirm(`Delete custom field "${label}"?`)) return;
    persistFields(fields.filter(f => f.id !== id));
    appendAuditLog('Super Admin', `Deleted custom field "${label}"`, 'Custom Fields');
    showToast(`Deleted custom field "${label}".`);
  };

  return (
    <div className="space-y-4 max-w-3xl font-sans">
      {toastMsg && (
        <div className="flex items-center gap-2 p-3 bg-emerald-50 border border-emerald-200 text-emerald-800 rounded-xl text-xs font-semibold animate-in fade-in duration-200">
          <Check className="w-4 h-4 text-emerald-600 shrink-0" />
          <span>{toastMsg}</span>
        </div>
      )}

      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-slate-50 border border-slate-200 p-4 rounded-2xl">
        <div>
          <h3 className="text-sm font-extrabold text-slate-900">Custom Fields Configuration ({fields.length})</h3>
          <p className="text-xs text-slate-500">Define organization-specific capture fields for Leads, Bookings, and Projects</p>
        </div>
        <button
          type="button"
          onClick={handleOpenAdd}
          className="flex items-center gap-1.5 px-4 py-2 bg-[#00AFD1] hover:bg-[#0098b8] text-white rounded-xl text-xs font-bold cursor-pointer shadow-xs self-start sm:self-auto shrink-0"
        >
          <Plus className="w-4 h-4" />
          Add Custom Field
        </button>
      </div>

      <div className="space-y-2.5">
        {fields.map(cf => (
          <div key={cf.id} className="bg-white rounded-xl border border-slate-200 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:shadow-sm transition-all">
            <div className="space-y-1 min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-sm font-bold text-slate-800">{cf.label}</span>
                <span className="px-2 py-0.5 rounded bg-cyan-50 text-[#00AFD1] border border-cyan-200 text-[10px] font-bold uppercase">{cf.entity}</span>
                <span className="px-2 py-0.5 rounded bg-slate-100 text-slate-600 text-[10px] font-mono uppercase">{cf.type}</span>
                {cf.required && <span className="px-2 py-0.5 rounded bg-rose-50 text-rose-600 border border-rose-200 text-[10px] font-bold">Required</span>}
              </div>
              <p className="text-[11px] text-slate-500 font-mono">
                Key: {cf.key} {cf.options && cf.options.length > 0 ? `• Options: ${cf.options.join(', ')}` : ''}
              </p>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => handleToggleActive(cf.id)}
                className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border cursor-pointer ${cf.active ? 'bg-emerald-50 text-emerald-700 border-emerald-200' : 'bg-slate-100 text-slate-500 border-slate-200'}`}
              >
                {cf.active ? 'Active' : 'Disabled'}
              </button>
              <button type="button" onClick={() => handleOpenEdit(cf)} className="p-1.5 rounded-lg hover:bg-slate-100 text-slate-500 hover:text-slate-900 cursor-pointer" title="Edit Custom Field">
                <Edit3 className="w-3.5 h-3.5" />
              </button>
              <button type="button" onClick={() => handleDelete(cf.id, cf.label)} className="p-1.5 rounded-lg hover:bg-rose-50 text-slate-400 hover:text-rose-600 cursor-pointer" title="Delete Custom Field">
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        ))}
      </div>

      {isModalOpen && (
        <Modal
          isOpen={isModalOpen}
          title={editingId ? 'Edit Custom Field' : 'Add Custom Field'}
          subtitle="Custom fields are saved locally and available across lead & booking workflows."
          onClose={() => setIsModalOpen(false)}
        >
          <form onSubmit={handleSave} className="space-y-4 text-xs">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <Field label="Field Label">
                <input
                  className={inputCls}
                  value={formState.label}
                  onChange={e => setFormState({
                    ...formState,
                    label: e.target.value,
                    key: editingId ? formState.key : toSlugKey(e.target.value),
                  })}
                  placeholder="e.g. Occupation Type"
                  required
                />
              </Field>
              <Field label="Field Key">
                <input
                  className={inputCls}
                  value={formState.key}
                  onChange={e => setFormState({ ...formState, key: e.target.value })}
                  placeholder="occupation_type"
                  required
                />
              </Field>
              <Field label="Module Entity">
                <select className={selectCls} value={formState.entity} onChange={e => setFormState({ ...formState, entity: e.target.value as any })}>
                  <option value="Lead">Lead</option>
                  <option value="Booking">Booking</option>
                  <option value="Project">Project</option>
                </select>
              </Field>
              <Field label="Input Type">
                <select className={selectCls} value={formState.type} onChange={e => setFormState({ ...formState, type: e.target.value as any })}>
                  <option value="text">Text</option>
                  <option value="number">Number</option>
                  <option value="select">Dropdown Select</option>
                  <option value="date">Date Picker</option>
                </select>
              </Field>
            </div>
            {formState.type === 'select' && (
              <Field label="Dropdown Options (comma separated)">
                <input
                  className={inputCls}
                  value={formState.optionsText}
                  onChange={e => setFormState({ ...formState, optionsText: e.target.value })}
                  placeholder="e.g. Salaried, Business, NRI"
                />
              </Field>
            )}
            <label className="flex items-center gap-2 font-semibold text-slate-700 cursor-pointer">
              <input
                type="checkbox"
                checked={formState.required}
                onChange={e => setFormState({ ...formState, required: e.target.checked })}
                className="w-4 h-4 accent-[#00AFD1]"
              />
              Mark as required field
            </label>
            <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
              <button type="button" onClick={() => setIsModalOpen(false)} className="px-4 py-2 border border-slate-200 rounded-xl font-semibold text-slate-600 hover:bg-slate-50 cursor-pointer">
                Cancel
              </button>
              <button type="submit" className="px-5 py-2 bg-[#00AFD1] hover:bg-[#0098b8] text-white font-bold rounded-xl cursor-pointer">
                Save Field
              </button>
            </div>
          </form>
        </Modal>
      )}
    </div>
  );
}

function MessageTemplatesTab() {
  const [templates, setTemplates] = useState<MessageTemplateConfig[]>(() => getStoredMessageTemplates());
  const [channelFilter, setChannelFilter] = useState<'All' | 'WhatsApp' | 'Email' | 'SMS'>('All');
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [toastMsg, setToastMsg] = useState('');
  const [formState, setFormState] = useState<{
    name: string;
    channel: 'WhatsApp' | 'Email' | 'SMS';
    category: string;
    subject: string;
    body: string;
  }>({
    name: '',
    channel: 'WhatsApp',
    category: 'Follow-up',
    subject: '',
    body: '',
  });

  const persistTemplates = (updated: MessageTemplateConfig[]) => {
    setTemplates(updated);
    saveStoredMessageTemplates(updated);
  };

  const showToast = (msg: string) => {
    setToastMsg(msg);
    setTimeout(() => setToastMsg(''), 3500);
  };

  const handleOpenAdd = () => {
    setEditingId(null);
    setFormState({ name: '', channel: 'WhatsApp', category: 'Follow-up', subject: '', body: '' });
    setIsModalOpen(true);
  };

  const handleOpenEdit = (tpl: MessageTemplateConfig) => {
    setEditingId(tpl.id);
    setFormState({
      name: tpl.name,
      channel: tpl.channel,
      category: tpl.category,
      subject: tpl.subject || '',
      body: tpl.body,
    });
    setIsModalOpen(true);
  };

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = formState.name.trim();
    const cleanBody = formState.body.trim();
    if (!cleanName || !cleanBody) return;
    const today = new Date().toISOString().split('T')[0];

    if (editingId) {
      const updated = templates.map(t => t.id === editingId ? {
        ...t,
        name: cleanName,
        channel: formState.channel,
        category: formState.category.trim() || 'General',
        subject: formState.channel === 'Email' ? formState.subject.trim() : undefined,
        body: cleanBody,
        updatedAt: today,
      } : t);
      persistTemplates(updated);
      appendAuditLog('Super Admin', `Updated ${formState.channel} template "${cleanName}"`, 'Templates');
      showToast(`Updated template "${cleanName}".`);
    } else {
      const created: MessageTemplateConfig = {
        id: `tpl_${Date.now()}`,
        name: cleanName,
        channel: formState.channel,
        category: formState.category.trim() || 'General',
        subject: formState.channel === 'Email' ? formState.subject.trim() : undefined,
        body: cleanBody,
        active: true,
        updatedAt: today,
      };
      persistTemplates([...templates, created]);
      appendAuditLog('Super Admin', `Created ${formState.channel} template "${cleanName}"`, 'Templates');
      showToast(`Added template "${cleanName}".`);
    }
    setIsModalOpen(false);
  };

  const handleDelete = (id: string, name: string) => {
    if (!window.confirm(`Delete template "${name}"?`)) return;
    persistTemplates(templates.filter(t => t.id !== id));
    appendAuditLog('Super Admin', `Deleted message template "${name}"`, 'Templates');
    showToast(`Deleted template "${name}".`);
  };

  const handleCopyBody = async (tpl: MessageTemplateConfig) => {
    try {
      await navigator.clipboard.writeText(tpl.body);
      showToast(`Copied "${tpl.name}" template to clipboard.`);
    } catch {
      showToast(`Template "${tpl.name}" ready to copy.`);
    }
  };

  const visibleTemplates = templates.filter(t => channelFilter === 'All' || t.channel === channelFilter);

  return (
    <div className="space-y-4 max-w-3xl font-sans">
      {toastMsg && (
        <div className="flex items-center gap-2 p-3 bg-emerald-50 border border-emerald-200 text-emerald-800 rounded-xl text-xs font-semibold animate-in fade-in duration-200">
          <Check className="w-4 h-4 text-emerald-600 shrink-0" />
          <span>{toastMsg}</span>
        </div>
      )}

      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-slate-50 border border-slate-200 p-4 rounded-2xl">
        <div>
          <h3 className="text-sm font-extrabold text-slate-900">Message Templates ({templates.length})</h3>
          <p className="text-xs text-slate-500">Reusable WhatsApp, Email, and SMS templates with dynamic lead variables ({'{{name}}'}, {'{{project}}'})</p>
        </div>
        <button
          type="button"
          onClick={handleOpenAdd}
          className="flex items-center gap-1.5 px-4 py-2 bg-[#00AFD1] hover:bg-[#0098b8] text-white rounded-xl text-xs font-bold cursor-pointer shadow-xs self-start sm:self-auto shrink-0"
        >
          <Plus className="w-4 h-4" />
          Add Template
        </button>
      </div>

      <div className="flex flex-wrap gap-2">
        {(['All', 'WhatsApp', 'Email', 'SMS'] as const).map(ch => (
          <button
            key={ch}
            type="button"
            onClick={() => setChannelFilter(ch)}
            className={`px-3 py-1.5 rounded-xl text-xs font-bold border cursor-pointer transition-colors ${channelFilter === ch ? 'bg-[#00AFD1] text-white border-[#00AFD1]' : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'}`}
          >
            {ch}
          </button>
        ))}
      </div>

      <div className="space-y-3">
        {visibleTemplates.map(tpl => (
          <div key={tpl.id} className="bg-white rounded-2xl border border-slate-200 p-4 space-y-2.5 hover:shadow-sm transition-all">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-2">
                <h4 className="text-sm font-extrabold text-slate-800">{tpl.name}</h4>
                <span className="px-2 py-0.5 rounded bg-emerald-50 text-emerald-700 border border-emerald-200 text-[10px] font-bold">{tpl.channel}</span>
                <span className="px-2 py-0.5 rounded bg-slate-100 text-slate-600 text-[10px] font-semibold">{tpl.category}</span>
              </div>
              <div className="flex items-center gap-1 shrink-0">
                <button type="button" onClick={() => handleCopyBody(tpl)} className="px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 text-[11px] font-bold cursor-pointer">
                  Copy
                </button>
                <button type="button" onClick={() => handleOpenEdit(tpl)} className="p-1.5 rounded-lg hover:bg-slate-100 text-slate-500 hover:text-slate-900 cursor-pointer" title="Edit template">
                  <Edit3 className="w-3.5 h-3.5" />
                </button>
                <button type="button" onClick={() => handleDelete(tpl.id, tpl.name)} className="p-1.5 rounded-lg hover:bg-rose-50 text-slate-400 hover:text-rose-600 cursor-pointer" title="Delete template">
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
            {tpl.subject && <p className="text-xs font-semibold text-slate-700">Subject: {tpl.subject}</p>}
            <p className="text-xs text-slate-600 whitespace-pre-line bg-slate-50 rounded-xl p-3 border border-slate-100">{tpl.body}</p>
          </div>
        ))}
      </div>

      {isModalOpen && (
        <Modal
          isOpen={isModalOpen}
          title={editingId ? 'Edit Message Template' : 'Create Message Template'}
          subtitle="Templates persist immediately and can be copied into WhatsApp or Email outreach."
          onClose={() => setIsModalOpen(false)}
        >
          <form onSubmit={handleSave} className="space-y-4 text-xs">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <Field label="Template Name">
                <input className={inputCls} value={formState.name} onChange={e => setFormState({ ...formState, name: e.target.value })} placeholder="e.g. Booking Reminder" required />
              </Field>
              <Field label="Channel">
                <select className={selectCls} value={formState.channel} onChange={e => setFormState({ ...formState, channel: e.target.value as any })}>
                  <option value="WhatsApp">WhatsApp</option>
                  <option value="Email">Email</option>
                  <option value="SMS">SMS</option>
                </select>
              </Field>
              <Field label="Category">
                <input className={inputCls} value={formState.category} onChange={e => setFormState({ ...formState, category: e.target.value })} placeholder="e.g. Follow-up, Site Visit" />
              </Field>
              {formState.channel === 'Email' && (
                <Field label="Email Subject">
                  <input className={inputCls} value={formState.subject} onChange={e => setFormState({ ...formState, subject: e.target.value })} placeholder="Email subject line" />
                </Field>
              )}
            </div>
            <Field label="Message Body">
              <textarea className={textareaCls} rows={4} value={formState.body} onChange={e => setFormState({ ...formState, body: e.target.value })} placeholder="Use {{name}}, {{project}}, {{date}} placeholders..." required />
            </Field>
            <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
              <button type="button" onClick={() => setIsModalOpen(false)} className="px-4 py-2 border border-slate-200 rounded-xl font-semibold text-slate-600 hover:bg-slate-50 cursor-pointer">
                Cancel
              </button>
              <button type="submit" className="px-5 py-2 bg-[#00AFD1] hover:bg-[#0098b8] text-white font-bold rounded-xl cursor-pointer">
                Save Template
              </button>
            </div>
          </form>
        </Modal>
      )}
    </div>
  );
}

function AuditLogsTab() {
  const [logs] = useState<AuditLogEntry[]>(() => getStoredAuditLogs());
  const [search, setSearch] = useState('');

  const filteredLogs = logs.filter(log => {
    const q = search.trim().toLowerCase();
    if (!q) return true;
    return (
      log.user.toLowerCase().includes(q) ||
      log.action.toLowerCase().includes(q) ||
      (log.category || '').toLowerCase().includes(q)
    );
  });

  const handleExportLogs = () => {
    exportDataToCSV(
      'crm_audit_logs',
      ['User', 'Category', 'Action', 'Timestamp', 'Source / IP'],
      filteredLogs.map(log => [log.user, log.category || 'Settings', log.action, log.time, log.ip]),
      search.trim() ? `Filtered: ${search.trim()}` : 'All Audit Logs'
    );
  };

  return (
    <div className="space-y-3">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
        <div className="relative flex-1 max-w-md">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-slate-400" />
          <input
            type="text"
            value={search}
            onChange={e => setSearch(e.target.value)}
            placeholder="Search audit logs by user, action, or module..."
            className="w-full pl-9 pr-3 py-2 rounded-xl border border-slate-200 text-xs focus:outline-none focus:border-[#00AFD1] bg-slate-50"
          />
        </div>
        <button
          type="button"
          onClick={handleExportLogs}
          className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer self-start sm:self-auto shrink-0"
        >
          <Download className="w-3.5 h-3.5" />
          Export Logs ({filteredLogs.length})
        </button>
      </div>
      <div className="rounded-2xl border border-slate-200 overflow-x-auto">
        <table className="w-full text-xs min-w-[600px]">
          <thead>
            <tr className="bg-slate-50 border-b border-slate-100">
              {['User', 'Action', 'Timestamp', 'Source / IP'].map(h => (
                <th key={h} className="text-left px-4 py-2.5 font-bold text-slate-500 uppercase tracking-wide text-[9.5px]">{h}</th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-50">
            {filteredLogs.length === 0 ? (
              <tr>
                <td colSpan={4} className="px-4 py-8 text-center text-slate-400">No audit log entries match your search.</td>
              </tr>
            ) : (
              filteredLogs.map(log => (
                <tr key={log.id} className="hover:bg-slate-50">
                  <td className="px-4 py-3 font-semibold text-slate-700 whitespace-nowrap">{log.user}</td>
                  <td className="px-4 py-3 text-slate-600">{log.action}</td>
                  <td className="px-4 py-3 text-slate-400 whitespace-nowrap font-mono text-[10.5px]">{log.time}</td>
                  <td className="px-4 py-3 text-slate-400 font-mono text-[10.5px] whitespace-nowrap">{log.ip}</td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}

// ── Sell.Do Inspired Settings Management Overview Hub ──────────────────────────
function SettingsOverviewHub({
  onNavigate,
  onOpenAppView,
  leads = [],
  allStaff = [],
}: {
  onNavigate: (tab: SettingsTab) => void;
  onOpenAppView?: (view: string) => void;
  leads?: Lead[];
  allStaff?: Staff[];
}) {
  const [activeHubModal, setActiveHubModal] = useState<'billing' | 'notifications' | 'import' | 'tour' | null>(null);
  const [notifPrefs, setNotifPrefs] = useState<NotificationPreferencesConfig>(() => getStoredNotificationPreferences());
  const [notifSavedMsg, setNotifSavedMsg] = useState('');

  const activeUsersCount = (allStaff.length > 0 ? allStaff : getStoredStaffList()).filter(
    s => s && !isStaffDeleted(s) && s.status !== 'Inactive'
  ).length;

  const handleSaveNotifPrefs = (e: React.FormEvent) => {
    e.preventDefault();
    saveStoredNotificationPreferences(notifPrefs);
    appendAuditLog('Super Admin', 'Updated Notification Settings preferences', 'Notifications');
    setNotifSavedMsg('Notification preferences saved successfully.');
    setTimeout(() => setNotifSavedMsg(''), 3000);
  };

  const handleDownloadBillingCSV = () => {
    exportDataToCSV(
      'growmore_billing_invoices',
      ['Invoice No', 'Billing Period', 'Amount (INR)', 'Status', 'Issue Date'],
      [
        ['INV-GM-2026-02', 'Feb 2026 Enterprise CRM Suite', formatINR(11076), 'Paid', formatDate('2026-02-14T09:44:00+05:30')],
        ['INV-GM-2026-01', 'Jan 2026 Enterprise CRM Suite', formatINR(11076), 'Paid', formatDate('2026-01-14T09:44:00+05:30')],
      ],
      'Growmore CRM Account Billing'
    );
  };

  const cards: { id: string; title: string; description: string; badge?: string; icon: React.ReactNode; action: () => void }[] = [
    {
      id: 'users',
      title: 'User Management',
      description: 'Add users, manage their teams and hierarchy.',
      icon: <Users className="w-8 h-8 text-[#00AFD1]" />,
      action: () => onNavigate('users')
    },
    {
      id: 'billing',
      title: 'Billing',
      description: 'Download your Invoices & check your dues.',
      icon: <CreditCard className="w-8 h-8 text-[#00AFD1]" />,
      action: () => setActiveHubModal('billing')
    },
    {
      id: 'lead-settings',
      title: 'Lead Settings',
      description: 'Customise Lead forms, pipeline stages, manage lead access & more.',
      icon: <Sliders className="w-8 h-8 text-[#00AFD1]" />,
      action: () => onNavigate('pipeline-stages')
    },
    {
      id: 'import',
      title: 'Import',
      description: 'Import your data in bulk & map Meta lead forms.',
      icon: <ArrowDownLeft className="w-8 h-8 text-[#00AFD1]" />,
      action: () => setActiveHubModal('import')
    },
    {
      id: 'export',
      title: 'Download Leads',
      description: 'Download unique, duplicate, or combined CRM leads as CSV.',
      icon: <ArrowUpRight className="w-8 h-8 text-[#00AFD1]" />,
      action: () => onNavigate('download-leads')
    },
    {
      id: 'lead-download-settings',
      title: 'Lead Download Settings',
      description: 'Configure filters for Sales Executive, Campaign, Project, Source & CSV separation.',
      icon: <Sliders className="w-8 h-8 text-indigo-600" />,
      action: () => onNavigate('lead-download-settings')
    },
    {
      id: 'notifications',
      title: 'Notification Settings',
      description: 'Manage your Notification Settings.',
      icon: <Bell className="w-8 h-8 text-[#00AFD1]" />,
      action: () => setActiveHubModal('notifications')
    },
    {
      id: 'custom-fields',
      title: 'Custom Fields',
      description: 'Customise your account with custom fields.',
      icon: <CheckSquare className="w-8 h-8 text-[#00AFD1]" />,
      action: () => onNavigate('custom-fields')
    },
    {
      id: 'company',
      title: 'Company Details',
      description: 'Manage your common company details.',
      icon: <Building2 className="w-8 h-8 text-[#00AFD1]" />,
      action: () => onNavigate('company')
    },
    {
      id: 'booking-lists',
      title: 'Booking Lists',
      description: 'Smart Lists for your customers & confirmed bookings.',
      icon: <FileText className="w-8 h-8 text-[#00AFD1]" />,
      action: () => {
        if (onOpenAppView) {
          onOpenAppView('bookings');
        } else {
          onNavigate('download-leads');
        }
      }
    },
    {
      id: 'routing',
      title: 'Lead Routing',
      description: 'Manage automatic lead distribution, 1-min interval staggered round-robin & transfers',
      badge: 'Admin SLA',
      icon: <Zap className="w-8 h-8 text-amber-500" />,
      action: () => onNavigate('auto-assignment')
    },
    {
      id: 'field-audit',
      title: 'Field View Audit',
      description: 'Review system change history and export audit logs.',
      icon: <Eye className="w-8 h-8 text-[#00AFD1]" />,
      action: () => onNavigate('audit-logs')
    }
  ];

  return (
    <div className="space-y-6 font-sans">
      {/* Top Breadcrumb & Tour Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-slate-100/70 p-3.5 px-5 rounded-2xl border border-slate-200/80 text-xs">
        <div className="flex items-center gap-2 font-medium text-slate-500">
          <span>Home</span>
          <ChevronRight className="w-3.5 h-3.5 text-slate-400" />
          <span className="font-bold text-slate-800">Settings Management</span>
        </div>
        <button
          type="button"
          onClick={() => setActiveHubModal('tour')}
          className="px-4 py-2 bg-[#00AFD1] hover:bg-[#009bb8] text-white font-bold rounded-xl shadow-xs transition-colors cursor-pointer text-xs self-start sm:self-auto"
        >
          Take a tour
        </button>
      </div>

      {/* Quick Module Directory */}
      <div className="bg-white p-3.5 rounded-2xl border border-slate-200 shadow-2xs space-y-2">
        <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block">Quick Jump to All Configuration Sections</span>
        <div className="flex flex-wrap gap-1.5">
          {SETTINGS_TABS.filter(t => t.key !== 'overview').map(tab => (
            <button
              key={tab.key}
              type="button"
              onClick={() => onNavigate(tab.key)}
              className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-slate-50 hover:bg-cyan-50 hover:text-[#00AFD1] hover:border-cyan-200 border border-slate-200 text-[11px] font-bold text-slate-700 transition-colors cursor-pointer"
            >
              {tab.icon}
              <span>{tab.label}</span>
            </button>
          ))}
        </div>
      </div>

      {/* Split View (Left: 4x4 Cards Grid, Right: Status & App Widgets) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">

        {/* Left Column: 14 Cards Grid (9 Cols) */}
        <div className="lg:col-span-9 grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-4 text-xs">
          {cards.map(card => (
            <div
              key={card.id}
              onClick={card.action}
              className="bg-white p-5 rounded-2xl border border-slate-200 shadow-2xs hover:shadow-md hover:border-[#00AFD1] transition-all cursor-pointer flex flex-col justify-between space-y-4 group relative overflow-hidden"
            >
              {card.badge && (
                <span className="absolute top-3 right-3 px-2 py-0.5 rounded-full bg-purple-600 text-white font-bold text-[10px] uppercase tracking-wider">
                  {card.badge}
                </span>
              )}
              <div className="space-y-3">
                <div className="w-12 h-12 rounded-xl bg-cyan-50 flex items-center justify-center group-hover:scale-105 transition-transform">
                  {card.icon}
                </div>
                <h3 className="font-extrabold text-sm text-slate-800 group-hover:text-[#00AFD1] transition-colors">
                  {card.title}
                </h3>
                <p className="text-slate-500 text-xs leading-relaxed font-normal">
                  {card.description}
                </p>
              </div>
            </div>
          ))}
        </div>

        {/* Right Column: Widgets (3 Cols) */}
        <div className="lg:col-span-3 space-y-4 text-xs">

          {/* Activity Widget */}
          <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-2xs space-y-3">
            <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block">
              LIVE SYSTEM SNAPSHOT
            </span>
            <div className="space-y-1 font-bold text-slate-800 text-xs">
              <p className="text-sm font-black text-slate-900">{activeUsersCount} Active Users</p>
              <p className="text-sm font-black text-emerald-600">{leads.length.toLocaleString('en-IN')} Total Leads</p>
            </div>
          </div>

          {/* Last Invoice Widget */}
          <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-2xs space-y-2">
            <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block">
              LAST INVOICE
            </span>
            <p className="text-[11.5px] text-slate-600 font-medium leading-normal">
              Your Last Invoice For {formatINR(11076)} Was Raised On {formatDate('2026-02-14T09:44:00+05:30')}.
            </p>
            <button
              type="button"
              onClick={() => setActiveHubModal('billing')}
              className="text-[11px] font-bold text-[#00AFD1] hover:underline cursor-pointer"
            >
              View Invoices & Billing →
            </button>
          </div>

        </div>

      </div>

      {activeHubModal === 'billing' && (
        <Modal
          isOpen
          title="Billing & Subscription Invoices"
          subtitle="Growmore CRM Enterprise Plan — Active Subscription"
          onClose={() => setActiveHubModal(null)}
        >
          <div className="space-y-4 text-xs">
            <div className="rounded-xl bg-emerald-50 border border-emerald-200 p-3.5 flex items-center justify-between">
              <div>
                <p className="font-bold text-emerald-900">Account Status: Paid & Active</p>
                <p className="text-emerald-700 text-[11px]">Next renewal on {formatDate('2027-02-14T09:44:00+05:30')}</p>
              </div>
              <span className="px-2.5 py-1 rounded-lg bg-white text-emerald-700 font-black border border-emerald-200">₹0 Due</span>
            </div>
            <div className="border border-slate-200 rounded-xl overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 border-b border-slate-200 text-[10px] uppercase text-slate-500">
                  <tr>
                    <th className="px-3 py-2">Invoice #</th>
                    <th className="px-3 py-2">Description</th>
                    <th className="px-3 py-2">Amount</th>
                    <th className="px-3 py-2">Date</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  <tr>
                    <td className="px-3 py-2.5 font-mono font-bold">INV-GM-2026-02</td>
                    <td className="px-3 py-2.5">Enterprise CRM Suite</td>
                    <td className="px-3 py-2.5 font-bold">{formatINR(11076)}</td>
                    <td className="px-3 py-2.5 text-slate-500">{formatDate('2026-02-14T09:44:00+05:30')}</td>
                  </tr>
                  <tr>
                    <td className="px-3 py-2.5 font-mono font-bold">INV-GM-2026-01</td>
                    <td className="px-3 py-2.5">Enterprise CRM Suite</td>
                    <td className="px-3 py-2.5 font-bold">{formatINR(11076)}</td>
                    <td className="px-3 py-2.5 text-slate-500">{formatDate('2026-01-14T09:44:00+05:30')}</td>
                  </tr>
                </tbody>
              </table>
            </div>
            <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
              <button type="button" onClick={() => setActiveHubModal(null)} className="px-4 py-2 border border-slate-200 rounded-xl font-semibold text-slate-600 cursor-pointer">
                Close
              </button>
              <button type="button" onClick={handleDownloadBillingCSV} className="flex items-center gap-1.5 px-4 py-2 bg-[#00AFD1] hover:bg-[#0098b8] text-white font-bold rounded-xl cursor-pointer">
                <Download className="w-3.5 h-3.5" />
                Download Invoice CSV
              </button>
            </div>
          </div>
        </Modal>
      )}

      {activeHubModal === 'notifications' && (
        <Modal
          isOpen
          title="Notification Settings"
          subtitle="Configure real-time alerts and reminder timing for CRM activity"
          onClose={() => setActiveHubModal(null)}
        >
          <form onSubmit={handleSaveNotifPrefs} className="space-y-3 text-xs">
            {notifSavedMsg && (
              <div className="flex items-center gap-2 p-2.5 bg-emerald-50 border border-emerald-200 text-emerald-800 rounded-xl font-semibold">
                <Check className="w-4 h-4 text-emerald-600 shrink-0" />
                <span>{notifSavedMsg}</span>
              </div>
            )}
            {[
              { key: 'newLeadBrowserAlert', label: 'New Lead Arrival Desktop/Mobile Alert' },
              { key: 'missedFollowupAlert', label: 'Overdue & Missed Follow-up Alerts' },
              { key: 'whatsappInstantAlert', label: 'WhatsApp Incoming Message Alerts' },
              { key: 'dailyDigestEmail', label: 'Daily Evening Summary Email' },
              { key: 'soundEnabled', label: 'Play Subtle Alert Sound' },
            ].map(item => {
              const checked = Boolean(notifPrefs[item.key as keyof NotificationPreferencesConfig]);
              return (
                <label key={item.key} className="flex items-center justify-between p-3 rounded-xl border border-slate-200 bg-slate-50/50 cursor-pointer">
                  <span className="font-semibold text-slate-800">{item.label}</span>
                  <input
                    type="checkbox"
                    checked={checked}
                    onChange={e => setNotifPrefs(prev => ({ ...prev, [item.key]: e.target.checked }))}
                    className="w-4 h-4 accent-[#00AFD1] cursor-pointer"
                  />
                </label>
              );
            })}
            <Field label="Site Visit Reminder Before Scheduled Time">
              <select
                className={selectCls}
                value={notifPrefs.siteVisitReminderMinutes}
                onChange={e => setNotifPrefs(prev => ({ ...prev, siteVisitReminderMinutes: Number(e.target.value) }))}
              >
                <option value={15}>15 Minutes Before</option>
                <option value={30}>30 Minutes Before</option>
                <option value={60}>1 Hour Before</option>
              </select>
            </Field>
            <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
              <button type="button" onClick={() => setActiveHubModal(null)} className="px-4 py-2 border border-slate-200 rounded-xl font-semibold text-slate-600 cursor-pointer">
                Close
              </button>
              <button type="submit" className="px-5 py-2 bg-[#00AFD1] hover:bg-[#0098b8] text-white font-bold rounded-xl cursor-pointer">
                Save Preferences
              </button>
            </div>
          </form>
        </Modal>
      )}

      {activeHubModal === 'import' && (
        <Modal
          isOpen
          title="Import & Data Sync Tools"
          subtitle="Choose how you want to bring leads and Meta campaigns into Growmore CRM"
          onClose={() => setActiveHubModal(null)}
        >
          <div className="space-y-3 text-xs">
            <button
              type="button"
              onClick={() => { setActiveHubModal(null); onNavigate('form-mapping'); }}
              className="w-full p-3.5 rounded-xl border border-slate-200 hover:border-[#00AFD1] bg-slate-50/70 text-left space-y-1 cursor-pointer transition-colors"
            >
              <p className="font-bold text-slate-800">Meta Form ID & Project Mapping →</p>
              <p className="text-slate-500">Map Facebook/Instagram lead forms automatically to CRM projects & clean old records.</p>
            </button>
            <button
              type="button"
              onClick={() => {
                setActiveHubModal(null);
                if (onOpenAppView) onOpenAppView('leads');
              }}
              className="w-full p-3.5 rounded-xl border border-slate-200 hover:border-[#00AFD1] bg-slate-50/70 text-left space-y-1 cursor-pointer transition-colors"
            >
              <p className="font-bold text-slate-800">Upload Bulk Leads CSV (Leads View) →</p>
              <p className="text-slate-500">Open Leads Manager and use “Upload Bulk Leads” to import spreadsheets with instant validation.</p>
            </button>
            <div className="flex justify-end pt-2 border-t border-slate-100">
              <button type="button" onClick={() => setActiveHubModal(null)} className="px-4 py-2 border border-slate-200 rounded-xl font-semibold text-slate-600 cursor-pointer">
                Close
              </button>
            </div>
          </div>
        </Modal>
      )}

      {activeHubModal === 'tour' && (
        <Modal
          isOpen
          title="Growmore CRM Settings Guide"
          subtitle="Everything in your Settings Management Hub saves live and works across desktop & mobile"
          onClose={() => setActiveHubModal(null)}
        >
          <div className="space-y-2.5 text-xs text-slate-600">
            <p><strong className="text-slate-800">• Organisation:</strong> Configure Company Profile, Users, Branch Teams, Roles, and interactive Module Permissions.</p>
            <p><strong className="text-slate-800">• Pipeline & Data Config:</strong> Customize Pipeline Stages & distinct filter colors, Lead Sources, Tags, Unqualified & Lost Reasons, Custom Fields, and Message Templates.</p>
            <p><strong className="text-slate-800">• Automation & Audits:</strong> Tune staggered Lead Routing, Meta Form ID Mapping, Integrations, Export Center, and searchable Audit Logs.</p>
            <div className="flex justify-end pt-3 border-t border-slate-100">
              <button type="button" onClick={() => setActiveHubModal(null)} className="px-5 py-2 bg-[#00AFD1] text-white font-bold rounded-xl cursor-pointer">
                Got it
              </button>
            </div>
          </div>
        </Modal>
      )}
    </div>
  );
}

function LeadDownloadSettingsTab({
  leads,
  allStaff = [],
  onOpenDownloadPage,
}: {
  leads: Lead[];
  allStaff?: Staff[];
  onOpenDownloadPage?: () => void;
}) {
  const staffPool = React.useMemo(
    () => (allStaff && allStaff.length > 0 ? allStaff : getStoredStaffList()).filter(s => s && !isStaffDeleted(s)),
    [allStaff]
  );

  const [config, setConfig] = useState<LeadDownloadConfig>(() => getStoredLeadDownloadConfig());
  const [savedNotice, setSavedNotice] = useState('');

  React.useEffect(() => {
    return subscribeToLeadDownloadConfig((next) => setConfig(next));
  }, []);

  const campaignOptions = React.useMemo(() => {
    const set = new Set<string>();
    leads.forEach(l => {
      const c = getLeadCampaignValue(l);
      if (c) set.add(c);
    });
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [leads]);

  const projectOptions = React.useMemo(() => {
    const set = new Set<string>();
    leads.forEach(l => {
      const p = getLeadProjectValue(l);
      if (p) set.add(p);
    });
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [leads]);

  const sourceOptions = React.useMemo(() => {
    const set = new Set<string>();
    leads.forEach(l => {
      const s = getLeadSourceValue(l);
      if (s) set.add(s);
    });
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [leads]);

  const executiveOptions = React.useMemo(
    () => buildSalesExecutiveOptions(leads, staffPool),
    [leads, staffPool]
  );

  const previewPartition = React.useMemo(
    () => partitionLeadsForDownload(leads, config, staffPool),
    [leads, config, staffPool]
  );

  const updateAndSaveConfig = (patch: Partial<LeadDownloadConfig>, message?: string) => {
    setConfig(prev => {
      const next = saveStoredLeadDownloadConfig({ ...prev, ...patch });
      if (message) {
        setSavedNotice(message);
        setTimeout(() => setSavedNotice(''), 2500);
      }
      return next;
    });
  };

  const handleResetAllFilters = () => {
    const reset = saveStoredLeadDownloadConfig({ ...DEFAULT_LEAD_DOWNLOAD_CONFIG });
    setConfig(reset);
    setSavedNotice('All lead download filters and configuration options reset to defaults.');
    setTimeout(() => setSavedNotice(''), 2500);
  };

  const executiveBreakdown = React.useMemo(
    () => groupLeadsBySalesExecutive(getLeadsForDownloadScope(previewPartition, config.defaultScope), staffPool),
    [previewPartition, config.defaultScope, staffPool]
  );

  const hasCustomFilters =
    config.selectedCampaign !== 'All' ||
    config.selectedProject !== 'All' ||
    config.selectedSource !== 'All' ||
    config.selectedExecutive !== 'All' ||
    config.executiveMode !== 'combined' ||
    config.defaultScope !== 'both' ||
    !config.includeRecordTypeColumn;

  return (
    <div className="space-y-5">
      <div className="rounded-xl border border-indigo-200 bg-indigo-50/60 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <p className="text-xs font-bold text-indigo-950">Lead Download Filters &amp; Export Configuration</p>
          <p className="text-[11px] text-indigo-700 mt-0.5">
            All filters (Sales Executive, Campaign, Project, Source) and separation settings are managed here. Changes sync live to the Lead Download page.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {hasCustomFilters && (
            <button
              type="button"
              onClick={handleResetAllFilters}
              className="px-3 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-xs font-bold text-slate-700 cursor-pointer"
            >
              Reset Filters
            </button>
          )}
          {onOpenDownloadPage && (
            <button
              type="button"
              onClick={onOpenDownloadPage}
              className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold flex items-center gap-1.5 shadow-xs cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Go to Download Leads →</span>
            </button>
          )}
        </div>
      </div>

      {savedNotice && (
        <div className="flex items-center gap-2 p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-bold">
          <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
          <span>{savedNotice}</span>
        </div>
      )}

      {/* Filters & Executive Configuration Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-3 bg-slate-50/80 border border-slate-200 rounded-xl p-4">
        <div className="space-y-1">
          <label className="text-[11px] font-bold uppercase tracking-wider text-slate-500">Sales Executive</label>
          <SearchableSelect
            ariaLabel="Filter by Sales Executive"
            label="Sales Executive"
            icon={Users}
            value={config.selectedExecutive}
            onChange={(val) => updateAndSaveConfig({ selectedExecutive: val }, 'Sales Executive filter saved.')}
            options={executiveOptions.map(opt => ({ id: opt.value, label: opt.label }))}
            allOptionLabel="All Sales Executives"
            placeholder="All Sales Executives"
            searchPlaceholder="Search sales executive..."
            className="w-full"
            buttonClassName="w-full justify-between bg-white"
          />
        </div>

        <div className="space-y-1">
          <label className="text-[11px] font-bold uppercase tracking-wider text-slate-500">Campaign</label>
          <SearchableSelect
            label="Campaign"
            value={config.selectedCampaign}
            onChange={(val) => updateAndSaveConfig({ selectedCampaign: val }, 'Campaign filter saved.')}
            options={campaignOptions}
            allOptionLabel="All Campaigns"
            placeholder="Search campaign..."
            className="w-full"
            buttonClassName="w-full justify-between bg-white"
          />
        </div>

        <div className="space-y-1">
          <label className="text-[11px] font-bold uppercase tracking-wider text-slate-500">Project</label>
          <SearchableSelect
            label="Project"
            value={config.selectedProject}
            onChange={(val) => updateAndSaveConfig({ selectedProject: val }, 'Project filter saved.')}
            options={projectOptions}
            allOptionLabel="All Projects"
            placeholder="Search project..."
            className="w-full"
            buttonClassName="w-full justify-between bg-white"
          />
        </div>

        <div className="space-y-1">
          <label className="text-[11px] font-bold uppercase tracking-wider text-slate-500">Source</label>
          <SearchableSelect
            label="Source"
            value={config.selectedSource}
            onChange={(val) => updateAndSaveConfig({ selectedSource: val }, 'Source filter saved.')}
            options={sourceOptions}
            allOptionLabel="All Sources"
            placeholder="Search source..."
            className="w-full"
            buttonClassName="w-full justify-between bg-white"
          />
        </div>
      </div>

      {/* Export Mode & Default Lead Classification Settings */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="p-4 rounded-xl border border-slate-200 bg-white space-y-3">
          <h4 className="text-xs font-extrabold uppercase tracking-wider text-slate-700">
            Sales Executive Separation Mode
          </h4>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            {([
              { id: 'combined', title: 'Single Combined File', desc: 'Export all matching leads into one CSV file.' },
              { id: 'separate_by_executive', title: 'Separate by Sales Executive', desc: 'Split downloads into separate files/lists per Sales Executive.' },
            ] as { id: LeadExecutiveExportMode; title: string; desc: string }[]).map(mode => {
              const active = config.executiveMode === mode.id;
              return (
                <button
                  key={mode.id}
                  type="button"
                  onClick={() => updateAndSaveConfig({ executiveMode: mode.id }, 'Executive export mode saved.')}
                  className={`p-3 rounded-xl border text-left transition-all cursor-pointer ${
                    active
                      ? 'border-indigo-500 bg-indigo-50/70 ring-1 ring-indigo-300'
                      : 'border-slate-200 bg-slate-50/50 hover:bg-slate-50'
                  }`}
                >
                  <p className="text-xs font-bold text-slate-900">{mode.title}</p>
                  <p className="text-[11px] text-slate-500 mt-0.5">{mode.desc}</p>
                </button>
              );
            })}
          </div>
        </div>

        <div className="p-4 rounded-xl border border-slate-200 bg-white space-y-3">
          <h4 className="text-xs font-extrabold uppercase tracking-wider text-slate-700">
            Default Lead Set &amp; CSV Columns
          </h4>
          <div className="grid grid-cols-3 gap-2">
            {([
              { id: 'unique', label: 'Unique Leads' },
              { id: 'duplicate', label: 'Duplicate Leads' },
              { id: 'both', label: 'Both (Unique + Dup)' },
            ] as { id: LeadDownloadScope; label: string }[]).map(opt => (
              <button
                key={opt.id}
                type="button"
                onClick={() => updateAndSaveConfig({ defaultScope: opt.id }, 'Default download option saved.')}
                className={`px-2.5 py-2 rounded-xl border text-xs font-bold transition-all cursor-pointer ${
                  config.defaultScope === opt.id
                    ? 'border-emerald-600 bg-emerald-50 text-emerald-800'
                    : 'border-slate-200 bg-slate-50 text-slate-600 hover:bg-slate-100'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          <label className="flex items-center gap-2.5 pt-1 text-xs font-semibold text-slate-700 cursor-pointer">
            <input
              type="checkbox"
              checked={config.includeRecordTypeColumn}
              onChange={(e) =>
                updateAndSaveConfig({ includeRecordTypeColumn: e.target.checked }, 'CSV column preference saved.')
              }
              className="rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
            />
            <span>Include Record Type (Unique / Duplicate) and Master Lead ID columns in exported CSV</span>
          </label>
        </div>
      </div>

      {/* Live Preview Summary in Settings */}
      <div className="border border-slate-200 rounded-xl overflow-hidden bg-white">
        <div className="px-4 py-3 bg-slate-50 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2 text-xs">
          <span className="font-bold text-slate-800">Filtered Dataset Breakdown</span>
          <div className="flex flex-wrap items-center gap-2 font-mono font-bold">
            <span className="px-2.5 py-1 rounded-lg bg-emerald-50 text-emerald-800 border border-emerald-200">
              Unique: {previewPartition.uniqueLeads.length}
            </span>
            <span className="px-2.5 py-1 rounded-lg bg-amber-50 text-amber-800 border border-amber-200">
              Duplicate: {previewPartition.duplicateLeads.length}
            </span>
            <span className="px-2.5 py-1 rounded-lg bg-indigo-50 text-indigo-800 border border-indigo-200">
              Both Combined: {previewPartition.bothLeads.length}
            </span>
          </div>
        </div>
        {executiveBreakdown.length > 0 && (
          <div className="p-3 flex flex-wrap gap-2">
            {executiveBreakdown.map(bucket => (
              <span
                key={bucket.executiveKey}
                className="px-2.5 py-1 rounded-lg bg-slate-50 border border-slate-200 text-[11px] font-semibold text-slate-700"
              >
                {bucket.executiveLabel}: <strong className="text-slate-900">{bucket.leads.length}</strong>
              </span>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

function DownloadLeadsTab({
  leads,
  allStaff = [],
  onOpenSettingsConfig,
}: {
  leads: Lead[];
  allStaff?: Staff[];
  onOpenSettingsConfig?: () => void;
}) {
  const staffPool = React.useMemo(
    () => (allStaff && allStaff.length > 0 ? allStaff : getStoredStaffList()).filter(s => s && !isStaffDeleted(s)),
    [allStaff]
  );

  const [config, setConfig] = useState<LeadDownloadConfig>(() => getStoredLeadDownloadConfig());
  const [downloadStatusMsg, setDownloadStatusMsg] = useState('');

  React.useEffect(() => {
    return subscribeToLeadDownloadConfig((next) => setConfig(next));
  }, []);

  const partitioned = React.useMemo(
    () => partitionLeadsForDownload(leads, config, staffPool),
    [leads, config, staffPool]
  );

  const triggerDownload = (scope: LeadDownloadScope, singleExecutiveKey?: string) => {
    const scopeLeads = getLeadsForDownloadScope(partitioned, scope);
    if (scopeLeads.length === 0) return;

    if (singleExecutiveKey) {
      const buckets = groupLeadsBySalesExecutive(scopeLeads, staffPool);
      const targetBucket = buckets.find(b => b.executiveKey === singleExecutiveKey);
      if (!targetBucket || targetBucket.leads.length === 0) return;
      const payload = buildLeadExportCSVPayload({
        records: targetBucket.leads,
        metaByLeadId: partitioned.metaByLeadId,
        config,
        staffList: staffPool,
        scope,
        executiveLabelOverride: targetBucket.executiveLabel,
      });
      exportDataToCSV(payload.filename, payload.headers, payload.rows, payload.filterSummary);
      setDownloadStatusMsg(
        `Downloaded ${payload.rows.length} ${scope} lead(s) for ${targetBucket.executiveLabel}.`
      );
      setTimeout(() => setDownloadStatusMsg(''), 3500);
      return;
    }

    if (config.executiveMode === 'separate_by_executive') {
      const buckets = groupLeadsBySalesExecutive(scopeLeads, staffPool);
      let totalExported = 0;
      buckets.forEach(bucket => {
        if (bucket.leads.length === 0) return;
        const payload = buildLeadExportCSVPayload({
          records: bucket.leads,
          metaByLeadId: partitioned.metaByLeadId,
          config,
          staffList: staffPool,
          scope,
          executiveLabelOverride: bucket.executiveLabel,
        });
        exportDataToCSV(payload.filename, payload.headers, payload.rows, payload.filterSummary);
        totalExported += payload.rows.length;
      });
      setDownloadStatusMsg(
        `Downloaded ${totalExported} lead(s) separated into ${buckets.length} Sales Executive CSV file(s).`
      );
      setTimeout(() => setDownloadStatusMsg(''), 3500);
      return;
    }

    const payload = buildLeadExportCSVPayload({
      records: scopeLeads,
      metaByLeadId: partitioned.metaByLeadId,
      config,
      staffList: staffPool,
      scope,
    });
    exportDataToCSV(payload.filename, payload.headers, payload.rows, payload.filterSummary);
    setDownloadStatusMsg(
      `Downloaded ${payload.rows.length} lead(s) (${scope === 'both' ? 'Unique + Duplicate' : scope}).`
    );
    setTimeout(() => setDownloadStatusMsg(''), 3500);
  };

  const selectedExecLabel = React.useMemo(() => {
    if (config.selectedExecutive === 'All') return 'All Sales Executives';
    if (config.selectedExecutive === 'Unassigned') return 'Unassigned Leads';
    const found = staffPool.find(s => s.id === config.selectedExecutive);
    return found?.name || config.selectedExecutive;
  }, [config.selectedExecutive, staffPool]);

  const defaultScopeBuckets = React.useMemo(
    () =>
      config.executiveMode === 'separate_by_executive'
        ? groupLeadsBySalesExecutive(getLeadsForDownloadScope(partitioned, config.defaultScope), staffPool)
        : [],
    [config.executiveMode, config.defaultScope, partitioned, staffPool]
  );

  return (
    <div className="space-y-5">
      {/* Compact Read-only Active Settings Strip */}
      <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-slate-600">
          <span className="font-bold text-slate-800 mr-1">Active Export Filters:</span>
          <span className="px-2 py-0.5 rounded-md bg-white border border-slate-200 font-semibold">
            Executive: {selectedExecLabel}
          </span>
          <span className="px-2 py-0.5 rounded-md bg-white border border-slate-200 font-semibold">
            Mode: {config.executiveMode === 'separate_by_executive' ? 'Separate per Executive' : 'Single Combined CSV'}
          </span>
          {config.selectedProject !== 'All' && (
            <span className="px-2 py-0.5 rounded-md bg-white border border-slate-200 font-semibold">
              Project: {config.selectedProject}
            </span>
          )}
          {config.selectedCampaign !== 'All' && (
            <span className="px-2 py-0.5 rounded-md bg-white border border-slate-200 font-semibold">
              Campaign: {config.selectedCampaign}
            </span>
          )}
          {config.selectedSource !== 'All' && (
            <span className="px-2 py-0.5 rounded-md bg-white border border-slate-200 font-semibold">
              Source: {config.selectedSource}
            </span>
          )}
        </div>
        {onOpenSettingsConfig && (
          <button
            type="button"
            onClick={onOpenSettingsConfig}
            className="px-3 py-1.5 rounded-xl bg-white hover:bg-indigo-50 text-indigo-700 border border-indigo-200 text-xs font-bold shrink-0 cursor-pointer transition-colors"
          >
            Configure Filters in Settings
          </button>
        )}
      </div>

      {downloadStatusMsg && (
        <div className="flex items-center gap-2 p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-bold">
          <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
          <span>{downloadStatusMsg}</span>
        </div>
      )}

      {/* Three Clean Required Download Actions */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="p-5 rounded-2xl border border-emerald-200 bg-emerald-50/40 flex flex-col justify-between gap-4">
          <div>
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-sm font-black text-emerald-950">Unique Leads</h3>
              <span className="px-2.5 py-0.5 rounded-full bg-white border border-emerald-200 text-xs font-mono font-bold text-emerald-800">
                {partitioned.uniqueLeads.length.toLocaleString('en-IN')}
              </span>
            </div>
            <p className="text-xs text-emerald-800/80 mt-1">
              One primary record per unique phone number without duplicate copies.
            </p>
          </div>
          <button
            type="button"
            onClick={() => triggerDownload('unique')}
            disabled={partitioned.uniqueLeads.length === 0}
            className="w-full px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:bg-slate-200 disabled:text-slate-400 text-white text-xs font-bold flex items-center justify-center gap-2 shadow-xs transition-all cursor-pointer disabled:cursor-not-allowed"
          >
            <Download className="w-4 h-4" />
            <span>Download Unique Leads ({partitioned.uniqueLeads.length})</span>
          </button>
        </div>

        <div className="p-5 rounded-2xl border border-amber-200 bg-amber-50/40 flex flex-col justify-between gap-4">
          <div>
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-sm font-black text-amber-950">Duplicate Leads</h3>
              <span className="px-2.5 py-0.5 rounded-full bg-white border border-amber-200 text-xs font-mono font-bold text-amber-800">
                {partitioned.duplicateLeads.length.toLocaleString('en-IN')}
              </span>
            </div>
            <p className="text-xs text-amber-900/80 mt-1">
              Repeated / secondary enquiries sharing an already registered phone number.
            </p>
          </div>
          <button
            type="button"
            onClick={() => triggerDownload('duplicate')}
            disabled={partitioned.duplicateLeads.length === 0}
            className="w-full px-4 py-2.5 rounded-xl bg-amber-600 hover:bg-amber-700 disabled:bg-slate-200 disabled:text-slate-400 text-white text-xs font-bold flex items-center justify-center gap-2 shadow-xs transition-all cursor-pointer disabled:cursor-not-allowed"
          >
            <Download className="w-4 h-4" />
            <span>Download Duplicate Leads ({partitioned.duplicateLeads.length})</span>
          </button>
        </div>

        <div className="p-5 rounded-2xl border border-indigo-200 bg-indigo-50/40 flex flex-col justify-between gap-4">
          <div>
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-sm font-black text-indigo-950">Both (Unique + Duplicate)</h3>
              <span className="px-2.5 py-0.5 rounded-full bg-white border border-indigo-200 text-xs font-mono font-bold text-indigo-800">
                {partitioned.bothLeads.length.toLocaleString('en-IN')}
              </span>
            </div>
            <p className="text-xs text-indigo-900/80 mt-1">
              Complete filtered set combining all unique and duplicate leads together.
            </p>
          </div>
          <button
            type="button"
            onClick={() => triggerDownload('both')}
            disabled={partitioned.bothLeads.length === 0}
            className="w-full px-4 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 disabled:bg-slate-200 disabled:text-slate-400 text-white text-xs font-bold flex items-center justify-center gap-2 shadow-xs transition-all cursor-pointer disabled:cursor-not-allowed"
          >
            <Download className="w-4 h-4" />
            <span>Download Both ({partitioned.bothLeads.length})</span>
          </button>
        </div>
      </div>

      {/* Per-Executive Quick Download Rows when "Separate by Sales Executive" is configured in Settings */}
      {config.executiveMode === 'separate_by_executive' && defaultScopeBuckets.length > 0 && (
        <div className="border border-slate-200 rounded-xl overflow-hidden bg-white">
          <div className="px-4 py-2.5 bg-slate-50 border-b border-slate-200 flex items-center justify-between">
            <span className="text-xs font-bold text-slate-800">
              Individual Sales Executive Downloads ({config.defaultScope === 'both' ? 'Unique + Duplicate' : config.defaultScope})
            </span>
            <span className="text-[11px] text-slate-500">
              {defaultScopeBuckets.length} Sales Executive file(s)
            </span>
          </div>
          <div className="divide-y divide-slate-100">
            {defaultScopeBuckets.map(bucket => (
              <div key={bucket.executiveKey} className="px-4 py-2.5 flex items-center justify-between gap-3 text-xs">
                <div className="min-w-0">
                  <span className="font-bold text-slate-800">{bucket.executiveLabel}</span>
                  <span className="ml-2 text-slate-500 font-mono">({bucket.leads.length} leads)</span>
                </div>
                <button
                  type="button"
                  onClick={() => triggerDownload(config.defaultScope, bucket.executiveKey)}
                  className="px-3 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-white font-bold text-[11px] flex items-center gap-1.5 cursor-pointer shrink-0"
                >
                  <Download className="w-3 h-3" />
                  <span>Download CSV</span>
                </button>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

interface SettingsViewProps {
  currentView?: string;
  onViewChange?: (view: string) => void;
  leads?: Lead[];
  allStaff?: Staff[];
  onAddStaff?: (staff: Partial<Staff>) => void;
  onUpdateStaff?: (staff: Staff) => void;
  onDeleteStaff?: (id: string) => void;
  onUpdateLeads?: (leads: Lead[]) => void;
}

const parseSettingsTabFromRoute = (viewStr?: string): SettingsTab => {
  let v = viewStr || '';
  if (!v && typeof window !== 'undefined') {
    const params = new URLSearchParams(window.location.search);
    v = params.get('view') || '';
  }

  if (v.startsWith('settings/')) {
    const sub = v.replace('settings/', '').trim().toLowerCase();
    if (sub === 'form-mapping' || sub === 'form_mapping' || sub === 'form-project-mapping' || sub === 'mappings') return 'form-mapping';
    if (sub === 'lead-download-settings' || sub === 'lead_download_settings' || sub === 'download-config' || sub === 'download-settings') return 'lead-download-settings';
    if (sub === 'download-leads' || sub === 'download_leads') return 'download-leads';
    if (sub === 'auto-assignment' || sub === 'auto_assignment' || sub === 'assignment' || sub === 'routing' || sub === 'lead-assignment') return 'auto-assignment';
    if (sub === 'goals' || sub === 'goals_targets' || sub === 'goals-targets' || sub === 'overview' || sub === 'hub') return 'overview';
    if (sub === 'company' || sub === 'company-profile' || sub === 'company_settings') return 'company';
    if (sub === 'users' || sub === 'staff' || sub === 'users_staff') return 'users';
    if (sub === 'teams') return 'teams';
    if (sub === 'roles' || sub === 'roles_permissions') return 'roles';
    if (sub === 'permissions') return 'permissions';
    if (sub === 'custom-fields' || sub === 'custom_fields') return 'custom-fields';
    if (sub === 'lead-sources' || sub === 'lead_sources') return 'lead-sources';
    if (sub === 'tags') return 'tags';
    if (sub === 'pipeline-stages' || sub === 'pipeline_config' || sub === 'pipeline') return 'pipeline-stages';
    if (sub === 'unqualified-reasons' || sub === 'unqualified_reasons') return 'unqualified-reasons';
    if (sub === 'lost-reasons' || sub === 'lost_reasons' || sub === 'lead-lost-reasons') return 'lost-reasons';
    if (sub === 'templates' || sub === 'message-templates') return 'templates';
    if (sub === 'api' || sub === 'webhooks' || sub === 'integrations') return 'api';
    if (sub === 'audit-logs' || sub === 'audit') return 'audit-logs';
  }

  return 'overview';
};

// ── Main Component ─────────────────────────────────────────────────────────────
export default function SettingsView({
  currentView,
  onViewChange,
  leads = [],
  allStaff = [],
  onAddStaff,
  onUpdateStaff,
  onDeleteStaff,
  onUpdateLeads
}: SettingsViewProps) {
  const [activeTab, setActiveTab] = useState<SettingsTab>(() => parseSettingsTabFromRoute(currentView));

  useEffect(() => {
    const targetTab = parseSettingsTabFromRoute(currentView);
    if (targetTab !== activeTab) {
      setActiveTab(targetTab);
    }
  }, [currentView]);

  const handleTabSelect = (tabKey: SettingsTab) => {
    setActiveTab(tabKey);
    const targetRoute = tabKey === 'overview' ? 'settings' : `settings/${tabKey}`;
    if (onViewChange) {
      onViewChange(targetRoute);
    } else if (typeof window !== 'undefined') {
      window.history.pushState({}, '', `?view=${targetRoute}`);
      window.dispatchEvent(new Event('popstate'));
    }
  };

  const renderTab = () => {
    switch (activeTab) {
      case 'overview':
        return (
          <SettingsOverviewHub
            onNavigate={handleTabSelect}
            onOpenAppView={onViewChange}
            leads={leads}
            allStaff={allStaff}
          />
        );
      case 'company': return <CompanyTab />;
      case 'users': return <UsersTab allStaff={allStaff} onAddStaff={onAddStaff} onUpdateStaff={onUpdateStaff} onDeleteStaff={onDeleteStaff} />;
      case 'roles': return <RolesTab />;
      case 'permissions': return <PermissionsTab />;
      case 'pipeline-stages': return <PipelineStagesTab leads={leads} onUpdateLeads={onUpdateLeads} />;
      case 'form-mapping': return <FormProjectMappingTable leads={leads} onUpdateLeads={onUpdateLeads} />;
      case 'lead-download-settings':
        return (
          <LeadDownloadSettingsTab
            leads={leads}
            allStaff={allStaff}
            onOpenDownloadPage={() => handleTabSelect('download-leads')}
          />
        );
      case 'download-leads':
        return (
          <DownloadLeadsTab
            leads={leads}
            allStaff={allStaff}
            onOpenSettingsConfig={() => handleTabSelect('lead-download-settings')}
          />
        );
      case 'unqualified-reasons': return <UnqualifiedReasonsTab leads={leads} onUpdateLeads={onUpdateLeads} />;
      case 'lost-reasons': return <LostReasonsTab leads={leads} onUpdateLeads={onUpdateLeads} />;
      case 'lead-sources': return <LeadSourcesTab leads={leads} onUpdateLeads={onUpdateLeads} />;
      case 'tags': return <TagsTab leads={leads} onUpdateLeads={onUpdateLeads} />;
      case 'audit-logs': return <AuditLogsTab />;
      case 'auto-assignment':
        return (
          <ReactSuspense fallback={<div className="p-8 text-center text-xs text-slate-400">Loading Lead Routing...</div>}>
            <LeadAssignmentPage
              currentUser={allStaff.find(s => s.id === (typeof window !== 'undefined' ? localStorage.getItem('boss_crm_user_id') : 'emp_1')) || allStaff[0]}
              leads={leads}
              allStaff={allStaff}
              onUpdateLead={(updatedLead) => {
                if (typeof window !== 'undefined') {
                  const ev = new CustomEvent('updateLead', { detail: updatedLead });
                  window.dispatchEvent(ev);
                }
              }}
            />
          </ReactSuspense>
        );
      case 'teams': return <TeamsTab allStaff={allStaff} />;
      case 'custom-fields': return <CustomFieldsTab />;
      case 'templates': return <MessageTemplatesTab />;
      case 'api': return <IntegrationsTab />;
      default: return <SettingsOverviewHub onNavigate={handleTabSelect} onOpenAppView={onViewChange} leads={leads} allStaff={allStaff} />;
    }
  };

  return (
    <div className="animate-in fade-in duration-200 font-sans space-y-4">
      {activeTab !== 'overview' && (
        <div className="bg-white rounded-2xl border border-slate-200 p-2.5 sm:px-4 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 shadow-2xs">
          <div className="flex items-center gap-2 min-w-0">
            <button
              type="button"
              onClick={() => handleTabSelect('overview')}
              className="px-3 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold cursor-pointer shrink-0 transition-colors"
            >
              ← Settings Hub
            </button>
            <ChevronRight className="w-3.5 h-3.5 text-slate-400 shrink-0" />
            <span className="text-xs font-extrabold text-slate-900 truncate">
              {SETTINGS_TABS.find(t => t.key === activeTab)?.label || activeTab}
            </span>
          </div>
          <div className="flex items-center gap-2">
            <select
              aria-label="Switch Settings Section"
              value={activeTab}
              onChange={e => handleTabSelect(e.target.value as SettingsTab)}
              className="w-full sm:w-56 px-3 py-1.5 rounded-xl border border-slate-200 bg-slate-50 text-xs font-bold text-slate-800 focus:outline-none focus:border-[#00AFD1] cursor-pointer"
            >
              {SETTINGS_TABS.map(tab => (
                <option key={tab.key} value={tab.key}>
                  {tab.label}
                </option>
              ))}
            </select>
          </div>
        </div>
      )}

      {/* Content Area */}
      <div className="w-full min-w-0">
        {activeTab === 'auto-assignment' || activeTab === 'overview' ? (
          renderTab()
        ) : (
          <div className="bg-white rounded-2xl border border-slate-200 shadow-xs p-4 sm:p-6">
            <div className="mb-5 pb-4 border-b border-slate-100">
              <h2 className="text-base font-bold text-slate-900">
                {SETTINGS_TABS.find(t => t.key === activeTab)?.label}
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                {activeTab === 'download-leads'
                  ? 'Download unique, duplicate, or combined leads using the filters and preferences configured in Settings'
                  : `Manage ${SETTINGS_TABS.find(t => t.key === activeTab)?.label.toLowerCase()} settings for Growmore CRM`}
              </p>
            </div>
            {renderTab()}
          </div>
        )}
      </div>
    </div>
  );
}
