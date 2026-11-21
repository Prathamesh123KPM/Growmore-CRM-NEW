import React, { useState, useEffect, useMemo } from 'react';
import {
  Table,
  Plus,
  RefreshCw,
  Search,
  Filter,
  CheckCircle2,
  AlertTriangle,
  Copy,
  Check,
  Edit2,
  Trash2,
  Sparkles,
  Database,
  Building2,
  Layers,
  ArrowRight,
  ExternalLink,
  Info,
  ShieldCheck,
  ToggleLeft,
  ToggleRight,
  X,
  FileCheck2,
  Download
} from 'lucide-react';
import { FormProjectMapping, Lead, Staff } from '../types';
import {
  getStoredFormMappings,
  saveFormMappings,
  addOrUpdateFormMapping,
  deleteFormMapping,
  cleanExistingLeadRecords,
  discoverFormsFromMeta,
  LeadCleanupResult
} from '../services/formProjectMappingService';
import {
  MASTER_PROJECTS_LIST,
  getStoredMasterProjects,
  getProjectLocation,
  getProjectColor
} from '../projectsData';
import { syncAllLeadsToFirebase } from '../firebaseSync';

export interface FormProjectMappingTableProps {
  currentUser?: Staff;
  leads?: Lead[];
  onUpdateLeads?: (updatedLeads: Lead[]) => void;
  showCardWrapper?: boolean;
}

export const FormProjectMappingTable: React.FC<FormProjectMappingTableProps> = ({
  currentUser,
  leads = [],
  onUpdateLeads,
  showCardWrapper = true
}) => {
  const [mappings, setMappings] = useState<FormProjectMapping[]>(() => getStoredFormMappings());
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'ALL' | 'ACTIVE' | 'INACTIVE'>('ALL');
  const [copiedId, setCopiedId] = useState<string | null>(null);

  // Modal States
  const [isEditModalOpen, setIsEditModalOpen] = useState(false);
  const [editingMapping, setEditingMapping] = useState<Partial<FormProjectMapping> | null>(null);

  // Meta Discovery State
  const [isDiscovering, setIsDiscovering] = useState(false);
  const [discoveryNotice, setDiscoveryNotice] = useState<string | null>(null);

  // Cleanup State
  const [isCleaning, setIsCleaning] = useState(false);
  const [cleanupResult, setCleanupResult] = useState<LeadCleanupResult | null>(null);
  const [isCleanupModalOpen, setIsCleanupModalOpen] = useState(false);

  // Master Projects List for dropdowns
  const availableProjects = useMemo(() => {
    return Array.from(new Set([...getStoredMasterProjects(), ...MASTER_PROJECTS_LIST])).sort();
  }, []);

  // Listen to external updates
  useEffect(() => {
    const handleUpdate = () => {
      setMappings(getStoredFormMappings());
    };
    window.addEventListener('growmore_form_mappings_updated', handleUpdate);
    window.addEventListener('storage', handleUpdate);
    return () => {
      window.removeEventListener('growmore_form_mappings_updated', handleUpdate);
      window.removeEventListener('storage', handleUpdate);
    };
  }, []);

  // Filtered mappings
  const filteredMappings = useMemo(() => {
    return mappings.filter(m => {
      if (statusFilter === 'ACTIVE' && !m.isActive) return false;
      if (statusFilter === 'INACTIVE' && m.isActive) return false;

      if (!searchQuery.trim()) return true;
      const q = searchQuery.toLowerCase().trim();
      return (
        m.formId.toLowerCase().includes(q) ||
        (m.formName && m.formName.toLowerCase().includes(q)) ||
        m.projectName.toLowerCase().includes(q) ||
        (m.notes && m.notes.toLowerCase().includes(q))
      );
    });
  }, [mappings, searchQuery, statusFilter]);

  // Copy to clipboard helper
  const handleCopy = (text: string) => {
    navigator.clipboard.writeText(text);
    setCopiedId(text);
    setTimeout(() => setCopiedId(null), 2000);
  };

  // Toggle active state
  const handleToggleActive = (id: string) => {
    const updated = mappings.map(m => (m.id === id ? { ...m, isActive: !m.isActive, updatedAt: new Date().toISOString() } : m));
    setMappings(updated);
    saveFormMappings(updated);
  };

  // Open Edit/Add Modal
  const handleOpenAdd = () => {
    setEditingMapping({
      formId: '',
      formName: '',
      projectName: availableProjects[0] || 'Decent Skyrise',
      isActive: true,
      notes: ''
    });
    setIsEditModalOpen(true);
  };

  const handleOpenEdit = (mapping: FormProjectMapping) => {
    setEditingMapping({ ...mapping });
    setIsEditModalOpen(true);
  };

  const handleDelete = (id: string, formId: string) => {
    if (window.confirm(`Are you sure you want to remove Form Mapping for ID "${formId}"?`)) {
      deleteFormMapping(id);
      setMappings(getStoredFormMappings());
    }
  };

  // Save Modal
  const handleSaveModal = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingMapping || !editingMapping.formId?.trim() || !editingMapping.projectName?.trim()) {
      alert('Please provide both Form ID and a Target Canonical Project Name.');
      return;
    }

    addOrUpdateFormMapping({
      id: editingMapping.id,
      formId: editingMapping.formId.trim(),
      formName: editingMapping.formName?.trim() || `Meta Lead Form ${editingMapping.formId.trim()}`,
      projectName: editingMapping.projectName.trim(),
      pageId: editingMapping.pageId,
      pageName: editingMapping.pageName,
      isActive: editingMapping.isActive ?? true,
      notes: editingMapping.notes?.trim() || ''
    });

    setMappings(getStoredFormMappings());
    setIsEditModalOpen(false);
    setEditingMapping(null);
  };

  // Run Meta Auto-Discovery
  const handleDiscoverFromMeta = async () => {
    setIsDiscovering(true);
    setDiscoveryNotice(null);
    try {
      const result = await discoverFormsFromMeta();
      setMappings(getStoredFormMappings());
      if (result.newlyDiscovered.length > 0) {
        setDiscoveryNotice(`✅ Discovered and added ${result.newlyDiscovered.length} new Meta lead form(s) to the mapping table!`);
      } else {
        setDiscoveryNotice(`ℹ️ Checked Meta Graph API (${result.totalDiscovered} forms verified). All forms are already mapped!`);
      }
    } catch (err: any) {
      setDiscoveryNotice(`Discovery note: ${err?.message || err}`);
    } finally {
      setIsDiscovering(false);
      setTimeout(() => setDiscoveryNotice(null), 6000);
    }
  };

  // Run Clean Up Existing Records
  const handleCleanExistingRecords = async () => {
    setIsCleaning(true);
    try {
      // Get all leads from props or localStorage
      let currentLeads = leads;
      if (!currentLeads || currentLeads.length === 0) {
        try {
          const stored = localStorage.getItem('boss_crm_leads_v105_authoritative');
          if (stored) {
            const parsed = JSON.parse(stored);
            if (Array.isArray(parsed)) currentLeads = parsed;
          }
        } catch (e) {}
      }

      const result = cleanExistingLeadRecords(currentLeads);
      setCleanupResult(result);

      if (result.cleanedCount > 0) {
        // Notify parent state updater
        if (onUpdateLeads) {
          onUpdateLeads(result.updatedLeads);
        }

        // Sync to Firebase Cloud Firestore
        syncAllLeadsToFirebase(result.updatedLeads).catch(() => null);
      }

      setIsCleanupModalOpen(true);
    } catch (err: any) {
      alert(`Error cleaning records: ${err?.message || err}`);
    } finally {
      setIsCleaning(false);
    }
  };

  // Export Mappings JSON
  const handleExportMappings = () => {
    const dataStr = 'data:text/json;charset=utf-8,' + encodeURIComponent(JSON.stringify(mappings, null, 2));
    const dl = document.createElement('a');
    dl.setAttribute('href', dataStr);
    dl.setAttribute('download', `meta_form_project_mappings_${new Date().toISOString().split('T')[0]}.json`);
    document.body.appendChild(dl);
    dl.click();
    dl.remove();
  };

  const activeCount = mappings.filter(m => m.isActive).length;

  const content = (
    <div className="space-y-6 font-sans">
      {/* Header & Stats Banner */}
      <div className="bg-gradient-to-r from-slate-900 via-indigo-950 to-slate-900 rounded-3xl p-6 sm:p-7 text-white shadow-xl relative overflow-hidden border border-slate-800">
        <div className="absolute -right-10 -bottom-10 w-72 h-72 bg-[#00AFD1]/10 rounded-full blur-3xl pointer-events-none" />
        <div className="absolute right-40 -top-10 w-60 h-60 bg-indigo-500/10 rounded-full blur-2xl pointer-events-none" />

        <div className="relative z-10 flex flex-col lg:flex-row lg:items-center justify-between gap-6">
          <div className="space-y-2 max-w-2xl">
            <div className="flex flex-wrap items-center gap-2">
              <span className="px-3 py-1 rounded-full text-[11px] font-black uppercase tracking-wider bg-[#00AFD1] text-white shadow-sm flex items-center gap-1.5">
                <Table className="w-3.5 h-3.5" />
                Ingest Mapping Table
              </span>
              <span className="px-3 py-1 rounded-full text-[11px] font-bold bg-emerald-500/20 text-emerald-300 border border-emerald-400/30 flex items-center gap-1.5">
                <CheckCircle2 className="w-3.5 h-3.5" />
                {activeCount} Active Rules
              </span>
              <span className="px-3 py-1 rounded-full text-[11px] font-bold bg-indigo-500/20 text-indigo-300 border border-indigo-400/30 flex items-center gap-1.5">
                <ShieldCheck className="w-3.5 h-3.5" />
                Preserves rawFormName
              </span>
            </div>
            <h2 className="text-xl sm:text-2xl font-black text-white tracking-tight">
              Meta Form ID → Canonical Project Mapping
            </h2>
            <p className="text-slate-300 text-xs sm:text-sm leading-relaxed">
              When new leads are ingested from Meta Ads (Webhooks, Auto-Fetch, or Historical Backfill), their{' '}
              <code className="bg-slate-800 px-1.5 py-0.5 rounded text-cyan-300 font-mono text-xs">form_id</code> is looked up here to set the canonical{' '}
              <code className="bg-slate-800 px-1.5 py-0.5 rounded text-emerald-300 font-mono text-xs">lead.project</code>. The original Meta form name is preserved in{' '}
              <code className="bg-slate-800 px-1.5 py-0.5 rounded text-amber-300 font-mono text-xs">lead.rawFormName</code>.
            </p>
          </div>

          {/* Quick Action Buttons */}
          <div className="flex flex-wrap items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={handleDiscoverFromMeta}
              disabled={isDiscovering}
              className="px-4 py-2.5 rounded-xl text-xs font-bold bg-white/10 hover:bg-white/15 text-slate-200 border border-white/10 transition-all flex items-center gap-2 cursor-pointer disabled:opacity-50"
              title="Query Meta Graph API to find and map any new lead forms"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${isDiscovering ? 'animate-spin text-cyan-400' : ''}`} />
              {isDiscovering ? 'Checking Meta API...' : 'Auto-Discover from Meta'}
            </button>

            <button
              type="button"
              onClick={handleCleanExistingRecords}
              disabled={isCleaning}
              className="px-4 py-2.5 rounded-xl text-xs font-black bg-gradient-to-r from-amber-500 to-amber-600 hover:from-amber-600 hover:to-amber-700 text-slate-950 shadow-md transition-all flex items-center gap-2 cursor-pointer disabled:opacity-60"
              title="Standardize all historical and active records in CRM database to canonical projects"
            >
              <Sparkles className={`w-4 h-4 ${isCleaning ? 'animate-spin' : ''}`} />
              {isCleaning ? 'Cleaning Records...' : 'Clean Up Existing Records'}
            </button>

            <button
              type="button"
              onClick={handleOpenAdd}
              className="px-5 py-2.5 rounded-xl text-xs font-black bg-[#00AFD1] hover:bg-[#009bb8] text-white shadow-md shadow-[#00AFD1]/30 transition-all flex items-center gap-2 cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              Add Form Mapping
            </button>
          </div>
        </div>
      </div>

      {/* Discovery Notice Alert */}
      {discoveryNotice && (
        <div className="p-4 rounded-2xl bg-cyan-50 border border-cyan-200 text-cyan-900 text-xs font-semibold flex items-center justify-between gap-3 animate-in fade-in">
          <span>{discoveryNotice}</span>
          <button type="button" onClick={() => setDiscoveryNotice(null)} className="text-cyan-600 hover:text-cyan-800 cursor-pointer">
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Search, Filter & Bulk Controls */}
      <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-xs flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
        <div className="relative flex-1 max-w-md">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-3 pointer-events-none" />
          <input
            type="text"
            placeholder="Search by Form ID, Form Name, or Project..."
            value={searchQuery}
            onChange={e => setSearchQuery(e.target.value)}
            className="w-full bg-slate-50 border border-slate-200 rounded-xl pl-9.5 pr-4 py-2 text-xs font-medium text-slate-800 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-[#00AFD1] focus:bg-white transition-all"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => setSearchQuery('')}
              className="absolute right-3 top-2.5 text-slate-400 hover:text-slate-600 text-xs cursor-pointer"
            >
              ✕
            </button>
          )}
        </div>

        <div className="flex items-center gap-2.5 text-xs">
          <div className="flex items-center bg-slate-100 p-1 rounded-xl">
            <button
              type="button"
              onClick={() => setStatusFilter('ALL')}
              className={`px-3 py-1 rounded-lg font-bold transition-all cursor-pointer ${
                statusFilter === 'ALL' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-500 hover:text-slate-800'
              }`}
            >
              All ({mappings.length})
            </button>
            <button
              type="button"
              onClick={() => setStatusFilter('ACTIVE')}
              className={`px-3 py-1 rounded-lg font-bold transition-all cursor-pointer ${
                statusFilter === 'ACTIVE' ? 'bg-white text-emerald-700 shadow-xs' : 'text-slate-500 hover:text-slate-800'
              }`}
            >
              Active ({activeCount})
            </button>
            <button
              type="button"
              onClick={() => setStatusFilter('INACTIVE')}
              className={`px-3 py-1 rounded-lg font-bold transition-all cursor-pointer ${
                statusFilter === 'INACTIVE' ? 'bg-white text-rose-700 shadow-xs' : 'text-slate-500 hover:text-slate-800'
              }`}
            >
              Paused ({mappings.length - activeCount})
            </button>
          </div>

          <button
            type="button"
            onClick={handleExportMappings}
            className="px-3 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 font-bold flex items-center gap-1.5 cursor-pointer shadow-xs"
            title="Download Mappings JSON backup"
          >
            <Download className="w-3.5 h-3.5 text-slate-500" />
            <span className="hidden sm:inline">Export</span>
          </button>
        </div>
      </div>

      {/* Main Form Mapping Table */}
      <div className="bg-white rounded-3xl border border-slate-200 shadow-xs overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-100/70 text-slate-600 text-[10px] font-black uppercase tracking-wider border-b border-slate-200">
              <tr>
                <th className="py-3 px-4">Meta Form ID</th>
                <th className="py-3 px-4">Raw Form Name (Source)</th>
                <th className="py-3 px-4">Mapped Canonical Project</th>
                <th className="py-3 px-3 text-center">Status</th>
                <th className="py-3 px-4">Notes / Target Campaign</th>
                <th className="py-3 px-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredMappings.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-12 text-center text-slate-400">
                    <Table className="w-8 h-8 mx-auto mb-2 text-slate-300" />
                    <p className="font-bold text-slate-600">No form mappings match your search</p>
                    <p className="text-xs text-slate-400 mt-1">Click "Add Form Mapping" above to register a new form ID.</p>
                  </td>
                </tr>
              ) : (
                filteredMappings.map(item => {
                  const location = getProjectLocation(item.projectName);
                  const isCopied = copiedId === item.formId;

                  return (
                    <tr key={item.id} className="hover:bg-slate-50/70 transition-colors">
                      {/* Meta Form ID */}
                      <td className="py-3.5 px-4 font-mono">
                        <div className="flex items-center gap-2">
                          <code className="bg-slate-100 text-indigo-700 px-2 py-1 rounded-md font-bold text-[11px] border border-slate-200/80">
                            {item.formId}
                          </code>
                          <button
                            type="button"
                            onClick={() => handleCopy(item.formId)}
                            className="p-1 rounded text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition-colors cursor-pointer"
                            title="Copy Form ID"
                          >
                            {isCopied ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
                          </button>
                        </div>
                      </td>

                      {/* Raw Form Name */}
                      <td className="py-3.5 px-4 font-sans">
                        <div className="font-bold text-slate-900 text-xs">
                          {item.formName || <span className="text-slate-400 italic">Unlabeled Form</span>}
                        </div>
                        <div className="text-[10px] text-slate-400 flex items-center gap-1.5 mt-0.5">
                          <span>Page: {item.pageName || 'Growmore Realty'}</span>
                          {item.pageId && <span className="font-mono">({item.pageId})</span>}
                        </div>
                      </td>

                      {/* Mapped Canonical Project */}
                      <td className="py-3.5 px-4">
                        <div className="flex items-center gap-2">
                          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-xl text-xs font-black bg-emerald-50 text-emerald-800 border border-emerald-200 shadow-2xs">
                            <Building2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                            {item.projectName}
                          </span>
                          <span className="px-2 py-0.5 rounded-md text-[10px] font-bold bg-slate-100 text-slate-600 border border-slate-200">
                            {location}
                          </span>
                        </div>
                      </td>

                      {/* Status Toggle */}
                      <td className="py-3.5 px-3 text-center">
                        <button
                          type="button"
                          onClick={() => handleToggleActive(item.id)}
                          className="cursor-pointer inline-flex items-center gap-1"
                          title={item.isActive ? 'Click to Pause' : 'Click to Activate'}
                        >
                          {item.isActive ? (
                            <span className="px-2.5 py-0.5 rounded-full text-[10.5px] font-bold bg-emerald-100 text-emerald-800 border border-emerald-300">
                              Active
                            </span>
                          ) : (
                            <span className="px-2.5 py-0.5 rounded-full text-[10.5px] font-bold bg-slate-100 text-slate-500 border border-slate-200">
                              Paused
                            </span>
                          )}
                        </button>
                      </td>

                      {/* Notes / Description */}
                      <td className="py-3.5 px-4 text-xs text-slate-500 max-w-xs truncate">
                        {item.notes || <span className="text-slate-300 italic">—</span>}
                      </td>

                      {/* Actions */}
                      <td className="py-3.5 px-4 text-right">
                        <div className="flex items-center justify-end gap-1">
                          <button
                            type="button"
                            onClick={() => handleOpenEdit(item)}
                            className="p-1.5 rounded-lg text-slate-400 hover:text-indigo-600 hover:bg-indigo-50 transition-colors cursor-pointer"
                            title="Edit Mapping"
                          >
                            <Edit2 className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDelete(item.id, item.formId)}
                            className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition-colors cursor-pointer"
                            title="Delete Mapping"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        {/* Footer info note */}
        <div className="p-4 bg-slate-50/60 border-t border-slate-200 flex flex-col sm:flex-row items-center justify-between text-xs text-slate-500 gap-2">
          <div className="flex items-center gap-2">
            <Info className="w-4 h-4 text-indigo-500 shrink-0" />
            <span>
              Ingest Rule: Matching leads get <strong className="text-slate-700">lead.project = [Canonical Project]</strong> and{' '}
              <strong className="text-slate-700">lead.rawFormName = [Raw Form Name]</strong>.
            </span>
          </div>
          <span className="text-[11px] font-mono text-slate-400">Total Rules: {mappings.length}</span>
        </div>
      </div>

      {/* Edit / Add Mapping Modal */}
      {isEditModalOpen && editingMapping && (
        <div className="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-xs flex items-center justify-center p-4 animate-in fade-in duration-200">
          <div className="bg-white rounded-3xl max-w-lg w-full shadow-2xl border border-slate-200 overflow-hidden">
            <div className="px-6 py-4 bg-slate-900 text-white flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-xl bg-[#00AFD1] text-white flex items-center justify-center font-bold">
                  <Table className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="text-sm font-black text-white">
                    {editingMapping.id ? 'Edit Form ID Mapping' : 'Add New Form ID Mapping'}
                  </h3>
                  <p className="text-[11px] text-slate-400">Map a Meta Facebook Lead Form to a Canonical Project</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setIsEditModalOpen(false)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-white/10 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSaveModal} className="p-6 space-y-4 text-xs font-sans">
              <div>
                <label className="block font-bold text-slate-700 mb-1">
                  Meta Form ID <span className="text-rose-500">*</span>
                </label>
                <input
                  type="text"
                  required
                  placeholder="e.g. 982718371045395"
                  value={editingMapping.formId || ''}
                  onChange={e => setEditingMapping({ ...editingMapping, formId: e.target.value })}
                  className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3.5 py-2.5 font-mono text-slate-800 focus:outline-none focus:ring-2 focus:ring-[#00AFD1] focus:bg-white"
                />
                <p className="text-[10px] text-slate-400 mt-1">Unique numeric ID from Meta Graph API /{'{form_id}'}</p>
              </div>

              <div>
                <label className="block font-bold text-slate-700 mb-1">Raw Form Name (Descriptive)</label>
                <input
                  type="text"
                  placeholder="e.g. Decent Skyrise Lead Form"
                  value={editingMapping.formName || ''}
                  onChange={e => setEditingMapping({ ...editingMapping, formName: e.target.value })}
                  className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3.5 py-2.5 text-slate-800 focus:outline-none focus:ring-2 focus:ring-[#00AFD1] focus:bg-white"
                />
              </div>

              <div>
                <label className="block font-bold text-slate-700 mb-1">
                  Target Canonical Project <span className="text-rose-500">*</span>
                </label>
                <select
                  required
                  value={editingMapping.projectName || ''}
                  onChange={e => setEditingMapping({ ...editingMapping, projectName: e.target.value })}
                  className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3.5 py-2.5 font-bold text-slate-800 focus:outline-none focus:ring-2 focus:ring-[#00AFD1] focus:bg-white"
                >
                  <option value="">-- Select Canonical Project --</option>
                  {availableProjects.map(proj => (
                    <option key={proj} value={proj}>
                      {proj} ({getProjectLocation(proj)})
                    </option>
                  ))}
                </select>
                <p className="text-[10px] text-slate-400 mt-1">
                  Assigned location: <strong className="text-slate-700">{getProjectLocation(editingMapping.projectName || '')}</strong>
                </p>
              </div>

              <div>
                <label className="block font-bold text-slate-700 mb-1">Notes / Campaign Target</label>
                <textarea
                  rows={2}
                  placeholder="e.g. Active Meta video ad campaign targeting 1 BHK buyers in Boisar"
                  value={editingMapping.notes || ''}
                  onChange={e => setEditingMapping({ ...editingMapping, notes: e.target.value })}
                  className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3.5 py-2 text-slate-800 focus:outline-none focus:ring-2 focus:ring-[#00AFD1] focus:bg-white"
                />
              </div>

              <div className="flex items-center justify-between pt-2">
                <label className="flex items-center gap-2 cursor-pointer font-bold text-slate-700">
                  <input
                    type="checkbox"
                    checked={editingMapping.isActive ?? true}
                    onChange={e => setEditingMapping({ ...editingMapping, isActive: e.target.checked })}
                    className="w-4 h-4 rounded text-[#00AFD1]"
                  />
                  <span>Active in Lead Ingest Pipeline</span>
                </label>
              </div>

              <div className="flex items-center justify-end gap-2.5 pt-4 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setIsEditModalOpen(false)}
                  className="px-4 py-2 rounded-xl text-xs font-bold text-slate-600 hover:bg-slate-100 transition-colors cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-5 py-2.5 rounded-xl text-xs font-black bg-[#00AFD1] hover:bg-[#009bb8] text-white shadow-md transition-all cursor-pointer"
                >
                  Save Mapping
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Clean Up Existing Records Result Modal */}
      {isCleanupModalOpen && cleanupResult && (
        <div className="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-xs flex items-center justify-center p-4 animate-in fade-in duration-200">
          <div className="bg-white rounded-3xl max-w-3xl w-full max-h-[85vh] flex flex-col shadow-2xl border border-slate-200 overflow-hidden font-sans">
            <div className="px-6 py-4 bg-slate-900 text-white flex items-center justify-between shrink-0">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-xl bg-amber-500 text-slate-950 flex items-center justify-center font-bold">
                  <Sparkles className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="text-sm font-black text-white">Canonical Project Standardization Summary</h3>
                  <p className="text-[11px] text-slate-400">
                    Cleaned {cleanupResult.cleanedCount} out of {cleanupResult.totalScanned} scanned CRM lead records
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setIsCleanupModalOpen(false)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-white/10 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-6 overflow-y-auto space-y-4 text-xs">
              <div className="p-4 rounded-2xl bg-emerald-50 border border-emerald-200 flex items-center gap-3">
                <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0" />
                <div>
                  <h4 className="font-bold text-emerald-900">
                    {cleanupResult.cleanedCount > 0
                      ? `Standardized ${cleanupResult.cleanedCount} leads to canonical project names!`
                      : 'All records are already using canonical project names!'}
                  </h4>
                  <p className="text-emerald-700 text-[11px] mt-0.5">
                    Original raw form names were saved into <code className="bg-white px-1 py-0.5 rounded font-mono">lead.rawFormName</code>, and
                    locations were synchronized to match the canonical project locations.
                  </p>
                </div>
              </div>

              {cleanupResult.changesSummary.length > 0 && (
                <div className="space-y-2">
                  <h4 className="font-bold text-slate-800 text-[11px] uppercase tracking-wider">
                    Detailed Changes Log ({cleanupResult.changesSummary.length} Records)
                  </h4>
                  <div className="border border-slate-200 rounded-2xl overflow-hidden max-h-72 overflow-y-auto">
                    <table className="w-full text-left text-xs">
                      <thead className="bg-slate-100 text-slate-600 text-[10px] font-black uppercase sticky top-0">
                        <tr>
                          <th className="py-2.5 px-3">Lead</th>
                          <th className="py-2.5 px-3">Previous Project Name</th>
                          <th className="py-2.5 px-3 text-center">→</th>
                          <th className="py-2.5 px-3">Canonical Project Name</th>
                          <th className="py-2.5 px-3">Raw Form Preserved</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 text-[11px]">
                        {cleanupResult.changesSummary.slice(0, 100).map((c, i) => (
                          <tr key={i} className="hover:bg-slate-50">
                            <td className="py-2 px-3 font-semibold text-slate-900">
                              {c.name}
                              <div className="text-[10px] text-slate-400 font-mono">ID: {c.id}</div>
                            </td>
                            <td className="py-2 px-3 text-rose-700 line-through">{c.oldProject}</td>
                            <td className="py-2 px-3 text-center text-slate-400">→</td>
                            <td className="py-2 px-3 font-bold text-emerald-700">{c.newProject}</td>
                            <td className="py-2 px-3 text-slate-500 font-mono text-[10px] truncate max-w-[150px]">
                              {c.rawFormName}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}
            </div>

            <div className="px-6 py-3.5 bg-slate-50 border-t border-slate-200 flex justify-end shrink-0">
              <button
                type="button"
                onClick={() => setIsCleanupModalOpen(false)}
                className="px-5 py-2 rounded-xl text-xs font-black bg-slate-900 hover:bg-slate-800 text-white cursor-pointer shadow-xs"
              >
                Done
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );

  if (showCardWrapper) {
    return content;
  }

  return content;
};

export default FormProjectMappingTable;
