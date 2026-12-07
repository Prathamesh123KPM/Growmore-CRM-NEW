import { useCloudLeads } from '../../services/useCloudLeads';
import React, { useState, useMemo, useEffect } from 'react';
import PageHeader from '../../components/pages/PageHeader';
import { Building2, Layers, ShieldCheck, FileCheck, FileText, Sliders, Box, Plus, Flame, Sparkles, Filter, X, Check, MapPin, DollarSign, TrendingUp, Trophy, Edit3, Edit, Lock, Eye, Compass, Hash, Table as TableIcon } from 'lucide-react';
import { Badge } from '../../components/shared/Badge';
import { isBookingConfirmed } from '../../leadRouting';
import { isLeadBookingConfirmed } from '../../services/crmMetricsService';
import {
  MASTER_PROJECTS_LIST,
  TOP_PERFORMING_PROJECTS,
  getStoredMasterProjects,
  addMasterProject,
  getStoredProjectLocations,
  updateProjectLocation,
  getProjectLocation,
  getEmployeeLocation,
  getStoredProjectReras,
  saveProjectReras,
  getStoredProjectLayouts,
  saveProjectLayouts,
  formatProjectLayout,
  ProjectBhkLayouts,
  getProjectReraNumber,
  updateProjectFullDetails,
  isUserAdmin,
  isUserBranchHead,
  canUserAddProject,
  isUserStaff
} from '../../projectsData';

export { TOP_PERFORMING_PROJECTS } from '../../projectsData';

export function ProductManagementPage() {
  const [configs, setConfigs] = useState([
    { id: 'cfg-1', typology: '1 BHK Compact', carpetArea: '450 sq.ft', superBuiltup: '650 sq.ft', baseRate: '₹3,800 / sq.ft', approxPrice: '₹24.7 L', availableUnits: 42, active: true },
    { id: 'cfg-2', typology: '1 BHK Master Suite', carpetArea: '520 sq.ft', superBuiltup: '740 sq.ft', baseRate: '₹3,950 / sq.ft', approxPrice: '₹29.2 L', availableUnits: 28, active: true },
    { id: 'cfg-3', typology: '2 BHK Classic', carpetArea: '685 sq.ft', superBuiltup: '985 sq.ft', baseRate: '₹4,200 / sq.ft', approxPrice: '₹41.3 L', availableUnits: 36, active: true },
    { id: 'cfg-4', typology: '2 BHK Deck & Balcony', carpetArea: '760 sq.ft', superBuiltup: '1,090 sq.ft', baseRate: '₹4,400 / sq.ft', approxPrice: '₹47.9 L', availableUnits: 19, active: true },
    { id: 'cfg-5', typology: '3 BHK Grande Sky Residence', carpetArea: '1,020 sq.ft', superBuiltup: '1,450 sq.ft', baseRate: '₹4,850 / sq.ft', approxPrice: '₹70.3 L', availableUnits: 12, active: true },
    { id: 'cfg-6', typology: 'Commercial Retail Shop', carpetArea: '320 sq.ft', superBuiltup: '480 sq.ft', baseRate: '₹8,500 / sq.ft', approxPrice: '₹40.8 L', availableUnits: 6, active: true },
  ]);

  const [isModalOpen, setIsModalOpen] = useState(false);
  const [newCfg, setNewCfg] = useState({ typology: '', carpetArea: '', superBuiltup: '', baseRate: '', approxPrice: '', availableUnits: 10 });

  const handleAdd = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newCfg.typology) return;
    setConfigs(prev => [...prev, {
      id: `cfg-${Date.now()}`,
      typology: newCfg.typology,
      carpetArea: newCfg.carpetArea || '500 sq.ft',
      superBuiltup: newCfg.superBuiltup || '720 sq.ft',
      baseRate: newCfg.baseRate || '₹4,000 / sq.ft',
      approxPrice: newCfg.approxPrice || '₹30.0 L',
      availableUnits: Number(newCfg.availableUnits),
      active: true,
    }]);
    setIsModalOpen(false);
    alert(`✨ Typology "${newCfg.typology}" added to configuration catalog!`);
  };

  return (
    <div className="space-y-5 animate-in fade-in duration-200 font-sans">
      <PageHeader
        title="Product & Configuration Catalog"
        subtitle="Manage residential unit configurations (1BHK, 2BHK, 3BHK, Villa, Commercial shops), base price matrix, and specifications"
        breadcrumbs={[{ label: 'Products & Services', href: '?view=projects' }, { label: 'Product Management' }]}
        icon={<Layers className="w-5 h-5 text-indigo-600" />}
        actions={
          <button
            type="button"
            onClick={() => setIsModalOpen(true)}
            className="px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold rounded-xl transition-all flex items-center gap-1.5 shadow-xs cursor-pointer active:scale-95 whitespace-nowrap shrink-0"
          >
            <Plus className="w-3.5 h-3.5 shrink-0" />
            <span className="whitespace-nowrap">Add Unit Configuration</span>
          </button>
        }
      />

      {/* Grid of typologies */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
        {configs.map(cfg => (
          <div key={cfg.id} className="bg-white rounded-2xl border border-slate-200 p-5 shadow-2xs space-y-3 hover:border-indigo-300 transition-all">
            <div className="flex items-start justify-between">
              <div>
                <span className="text-[10px] font-bold text-indigo-600 bg-indigo-50 px-2 py-0.5 rounded-md uppercase tracking-wider">Configuration</span>
                <h4 className="text-base font-black text-slate-800 mt-1">{cfg.typology}</h4>
              </div>
              <span className="text-xs font-black text-emerald-700 bg-emerald-50 px-2.5 py-1 rounded-xl">
                {cfg.approxPrice}
              </span>
            </div>

            <div className="grid grid-cols-2 gap-2 text-xs py-2 border-y border-slate-100">
              <div>
                <span className="text-[10.5px] text-slate-400 block">Carpet Area</span>
                <span className="font-bold text-slate-700">{cfg.carpetArea}</span>
              </div>
              <div>
                <span className="text-[10.5px] text-slate-400 block">Super Builtup</span>
                <span className="font-bold text-slate-700">{cfg.superBuiltup}</span>
              </div>
              <div>
                <span className="text-[10.5px] text-slate-400 block">Base Rate</span>
                <span className="font-bold text-indigo-600">{cfg.baseRate}</span>
              </div>
              <div>
                <span className="text-[10.5px] text-slate-400 block">Available Units</span>
                <span className="font-bold text-slate-800">{cfg.availableUnits} units</span>
              </div>
            </div>

            <div className="flex items-center justify-between pt-1">
              <button
                type="button"
                onClick={() => alert(`Floor plan brochure for ${cfg.typology} selected.`)}
                className="text-xs font-bold text-slate-600 hover:text-slate-900 cursor-pointer"
              >
                View Layout Plan
              </button>
              <button
                type="button"
                onClick={() => alert(`Edit configuration for ${cfg.typology}`)}
                className="text-xs font-bold text-indigo-600 hover:text-indigo-800 hover:underline cursor-pointer"
              >
                Edit Specs
              </button>
            </div>
          </div>
        ))}
      </div>

      {/* Modal */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4">
          <div className="bg-white rounded-3xl max-w-md w-full max-h-[92vh] overflow-y-auto border border-slate-200 shadow-2xl p-4 sm:p-6 space-y-4 animate-in zoom-in-95 font-sans">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h3 className="font-bold text-slate-900 text-sm">Add New Unit Typology</h3>
              <button onClick={() => setIsModalOpen(false)} className="p-1 text-slate-400 hover:text-slate-700 cursor-pointer">✕</button>
            </div>
            <form onSubmit={handleAdd} className="space-y-3 text-xs">
              <div>
                <label className="block font-bold text-slate-700 mb-1">Typology Title</label>
                <input
                  type="text"
                  required
                  placeholder="e.g. 2.5 BHK Luxury Deck"
                  value={newCfg.typology}
                  onChange={e => setNewCfg({ ...newCfg, typology: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Carpet Area</label>
                  <input
                    type="text"
                    placeholder="e.g. 820 sq.ft"
                    value={newCfg.carpetArea}
                    onChange={e => setNewCfg({ ...newCfg, carpetArea: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Base Rate</label>
                  <input
                    type="text"
                    placeholder="e.g. ₹4,500 / sq.ft"
                    value={newCfg.baseRate}
                    onChange={e => setNewCfg({ ...newCfg, baseRate: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200"
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Approx Ticket Price</label>
                  <input
                    type="text"
                    placeholder="e.g. ₹52.5 L"
                    value={newCfg.approxPrice}
                    onChange={e => setNewCfg({ ...newCfg, approxPrice: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Available Units</label>
                  <input
                    type="number"
                    value={newCfg.availableUnits}
                    onChange={e => setNewCfg({ ...newCfg, availableUnits: Number(e.target.value) })}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200"
                  />
                </div>
              </div>
              <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
                <button type="button" onClick={() => setIsModalOpen(false)} className="px-4 py-2 border border-slate-200 rounded-xl font-bold cursor-pointer">Cancel</button>
                <button type="submit" className="px-5 py-2 bg-indigo-600 text-white rounded-xl font-bold cursor-pointer">Save Typology</button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

export function ProjectsPage({ currentUser }: { currentUser?: any }) {
  const [projectsList, setProjectsList] = useState<string[]>(() => getStoredMasterProjects());
  const [projectLocationsMap, setProjectLocationsMap] = useState<Record<string, string>>(() => getStoredProjectLocations());
  const [projectRerasMap, setProjectRerasMap] = useState<Record<string, string>>(() => getStoredProjectReras());
  const [projectLayoutsMap, setProjectLayoutsMap] = useState<Record<string, ProjectBhkLayouts>>(() => getStoredProjectLayouts());
  const [searchQuery, setSearchQuery] = useState('');
  const [currentPage, setCurrentPage] = useState(1);
  const [itemsPerPage, setItemsPerPage] = useState(48);
  const [viewMode, setViewMode] = useState<'grid' | 'list'>('grid');

  const isAdmin = useMemo(() => isUserAdmin(currentUser), [currentUser]);
  const isBranchHead = useMemo(() => isUserBranchHead(currentUser), [currentUser]);
  const canAddProject = useMemo(() => canUserAddProject(currentUser), [currentUser]);
  const isStaff = !canAddProject;

  const empLocation = useMemo(() => getEmployeeLocation(currentUser) || 'Boisar', [currentUser]);
  const isOwnerOrAdmin = isAdmin && (empLocation === 'All Locations' || !currentUser?.location || currentUser?.location === 'All' || currentUser?.location === 'Head Office');

  const [activeFilter, setActiveFilter] = useState<string>('All');

  useEffect(() => {
    setActiveFilter('All');
  }, [currentUser, empLocation, isOwnerOrAdmin]);

  // Add New Project Modal State
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [newProjectName, setNewProjectName] = useState('');
  const [newProjectAddress, setNewProjectAddress] = useState('');
  const defaultProjectLocation = isOwnerOrAdmin ? 'Boisar East' : `${empLocation} East`;
  const [newProjectLocation, setNewProjectLocation] = useState(defaultProjectLocation);

  useEffect(() => {
    setNewProjectLocation(isOwnerOrAdmin ? 'Boisar' : empLocation);
  }, [currentUser, isOwnerOrAdmin, empLocation]);
  const [newProjectPriceRange, setNewProjectPriceRange] = useState('₹25 Lakhs - ₹45 Lakhs');
  const [newProjectRera, setNewProjectRera] = useState('');
  const [newProjectLayout, setNewProjectLayout] = useState('');
  const [locationZone, setLocationZone] = useState<'East' | 'West' | 'Central'>('East');
  const [isMarkedTopPerforming, setIsMarkedTopPerforming] = useState(false);
  const [customTopProjects, setCustomTopProjects] = useState<string[]>([]);
  const [addedNotice, setAddedNotice] = useState<string | null>(null);

  // Edit Property & RERA Modal State
  const [isEditModalOpen, setIsEditModalOpen] = useState(false);
  const [editingOriginalName, setEditingOriginalName] = useState<string>('');
  const [editingNameInput, setEditingNameInput] = useState<string>('');
  const [editingLocInput, setEditingLocInput] = useState<string>('Boisar');
  const [editingCustomLocInput, setEditingCustomLocInput] = useState<string>('');
  const [editingReraInput, setEditingReraInput] = useState<string>('');
  const [editingLayoutInput, setEditingLayoutInput] = useState<string>('');
  const [editingIsTop, setEditingIsTop] = useState<boolean>(false);

  const availableLocations = ['Boisar', 'Virar', 'Palghar', 'Saphale', 'Naigaon', 'Vasai', 'Nalasopara', 'Head Office'];

  const cloudLeads = useCloudLeads();

  const projectBookingsCount = useMemo(() => {
    const map: Record<string, number> = {};
    const addProjectCount = (rawProj: string) => {
      const p = String(rawProj || '').trim();
      if (!p) return;
      map[p] = (map[p] || 0) + 1;
      const pLower = p.toLowerCase();
      if (pLower !== p) map[pLower] = (map[pLower] || 0) + 1;
      if (pLower.includes('bafna')) map['Bafna Bungalows'] = (map['Bafna Bungalows'] || 0) + 1;
      if (pLower.includes('mahavir kalp')) map['Mahavir Kalp'] = (map['Mahavir Kalp'] || 0) + 1;
    };

    try {
      (cloudLeads || []).forEach((l: any) => {
        if (isLeadBookingConfirmed(l) || isBookingConfirmed(l)) {
          addProjectCount(l.projectInterested || l.project || '');
        }
      });
    } catch (e) {}
    return map;
  }, [cloudLeads]);

  const getProjectBookingCount = (projName: string) => {
    return projectBookingsCount[projName] || projectBookingsCount[projName.toLowerCase().trim()] || 0;
  };

  const scopedBaseProjects = useMemo(() => {
    if (isOwnerOrAdmin) return projectsList;
    return projectsList.filter(p => {
      const pLoc = (projectLocationsMap[p] || getProjectLocation(p) || '').toLowerCase();
      return pLoc === empLocation.toLowerCase() || pLoc.includes(empLocation.toLowerCase());
    });
  }, [projectsList, projectLocationsMap, isOwnerOrAdmin, empLocation]);

  const allTopProjects = useMemo(() => {
    return [...scopedBaseProjects]
      .filter(p => getProjectBookingCount(p) > 0)
      .sort((a, b) => getProjectBookingCount(b) - getProjectBookingCount(a))
      .slice(0, 15);
  }, [scopedBaseProjects, projectBookingsCount]);

  const scopedTopProjects = allTopProjects;

  const projectInquiriesCount = useMemo(() => {
    const map: Record<string, number> = {};
    try {
      const list = cloudLeads;
      if (Array.isArray(list)) {
        list.forEach((l: any) => {
          const p = l.projectInterested || l.project || '';
          if (p) {
            map[p] = (map[p] || 0) + 1;
            const pNorm = p.toLowerCase().trim();
            if (pNorm.includes('bafna')) map['Bafna Bungalows'] = (map['Bafna Bungalows'] || 0) + 1;
            if (pNorm.includes('mahavir kalp')) map['Mahavir Kalp'] = (map['Mahavir Kalp'] || 0) + 1;
          }
        });
      }
    } catch (e) {}
    return map;
  }, [cloudLeads]);

  const filteredProjects = useMemo(() => {
    if (activeFilter === 'Top Performing') {
      return allTopProjects.filter(p => p.toLowerCase().includes(searchQuery.toLowerCase()));
    }

    return scopedBaseProjects.filter(p => {
      const matchesSearch = p.toLowerCase().includes(searchQuery.toLowerCase());
      if (!matchesSearch) return false;

      const pLoc = (projectLocationsMap[p] || getProjectLocation(p)).toLowerCase();

      if (isOwnerOrAdmin && activeFilter !== 'All') {
        const af = activeFilter.toLowerCase();
        return pLoc === af || pLoc.startsWith(af + ' ') || pLoc.includes(af);
      }

      return true;
    });
  }, [scopedBaseProjects, searchQuery, activeFilter, allTopProjects, projectLocationsMap, isOwnerOrAdmin]);

  const totalPages = itemsPerPage >= 999 ? 1 : (Math.ceil(filteredProjects.length / itemsPerPage) || 1);
  const paginatedProjects = useMemo(() => {
    if (itemsPerPage >= 999) return filteredProjects;
    const start = (currentPage - 1) * itemsPerPage;
    return filteredProjects.slice(start, start + itemsPerPage);
  }, [filteredProjects, currentPage, itemsPerPage]);

  const handleOpenAddModal = () => {
    if (!canAddProject) {
      alert('Permission Denied: Staff members cannot add new projects. Only System Admin and Branch Heads are authorized to add projects.');
      return;
    }
    setNewProjectLocation(defaultProjectLocation);
    setLocationZone('East');
    setIsAddModalOpen(true);
  };

  const handleAddProjectSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!canAddProject) {
      alert('Permission Denied: Staff members cannot add new projects. Only System Admin and Branch Heads are authorized to add projects.');
      setIsAddModalOpen(false);
      return;
    }
    if (!newProjectName.trim()) return;

    const trimmed = newProjectName.trim();
    const updated = addMasterProject(trimmed, newProjectLocation, currentUser);
    setProjectsList(updated);
    setProjectLocationsMap(getStoredProjectLocations());

    if (newProjectRera.trim()) {
      const currentReras = getStoredProjectReras();
      currentReras[trimmed] = newProjectRera.trim();
      saveProjectReras(currentReras);
      setProjectRerasMap(currentReras);
    }

    if (newProjectLayout.trim()) {
      const currentLayouts = getStoredProjectLayouts();
      currentLayouts[trimmed] = newProjectLayout.trim();
      saveProjectLayouts(currentLayouts);
      setProjectLayoutsMap(currentLayouts);
    }

    if (isMarkedTopPerforming) {
      setCustomTopProjects(prev => Array.from(new Set([...prev, trimmed])));
    }

    setIsAddModalOpen(false);
    setNewProjectName('');
    setNewProjectLocation(defaultProjectLocation);
    setLocationZone('East');
    setNewProjectAddress('');
    setNewProjectRera('');
    setNewProjectLayout('');
    setIsMarkedTopPerforming(false);

    setAddedNotice(`🎉 Successfully added "${trimmed}" to Master Real Estate Projects (${newProjectLocation})!`);
    setTimeout(() => setAddedNotice(null), 5000);
  };

  const handleOpenEditProject = (pName: string, idx: number) => {
    if (!canAddProject) {
      alert('Permission Denied: Staff members cannot edit project details. Project management is restricted to Admin and Branch Heads.');
      return;
    }
    setEditingOriginalName(pName);
    setEditingNameInput(pName);
    const currentLoc = projectLocationsMap[pName] || getProjectLocation(pName);
    if (availableLocations.includes(currentLoc)) {
      setEditingLocInput(currentLoc);
      setEditingCustomLocInput('');
    } else {
      setEditingLocInput('Custom');
      setEditingCustomLocInput(currentLoc);
    }
    const currentRera = projectRerasMap[pName] || getProjectReraNumber(pName, idx);
    setEditingReraInput(currentRera);
    setEditingLayoutInput(formatProjectLayout(projectLayoutsMap[pName]));
    const isTop = allTopProjects.some(tp => pName.toLowerCase().includes(tp.toLowerCase()) || tp.toLowerCase().includes(pName.toLowerCase()));
    setEditingIsTop(isTop);
    setIsEditModalOpen(true);
  };

  const handleSaveProjectSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!canAddProject) {
      alert('Permission Denied: Only Admin and Branch Heads can modify project configurations.');
      setIsEditModalOpen(false);
      return;
    }
    if (!editingOriginalName || !editingNameInput.trim()) return;

    const newName = editingNameInput.trim();
    const targetLoc = editingLocInput === 'Custom' ? (editingCustomLocInput.trim() || 'Boisar') : editingLocInput;
    const targetRera = editingReraInput.trim();

    const result = updateProjectFullDetails(editingOriginalName, {
      name: newName,
      location: targetLoc,
      reraNumber: targetRera
    });

    setProjectsList(result.projects);
    setProjectLocationsMap(result.locations);
    setProjectRerasMap(result.reras);

    const updatedLayouts = { ...getStoredProjectLayouts() };
    if (editingOriginalName !== newName && updatedLayouts[editingOriginalName]) {
      delete updatedLayouts[editingOriginalName];
    }
    if (editingLayoutInput.trim()) {
      updatedLayouts[newName] = editingLayoutInput.trim();
    } else {
      delete updatedLayouts[newName];
    }
    saveProjectLayouts(updatedLayouts);
    setProjectLayoutsMap(updatedLayouts);

    if (editingIsTop) {
      setCustomTopProjects(prev => Array.from(new Set([...prev.filter(p => p !== editingOriginalName), newName])));
    } else {
      setCustomTopProjects(prev => prev.filter(p => p !== editingOriginalName && p !== newName));
    }

    setIsEditModalOpen(false);
    setAddedNotice(`✅ Successfully updated "${newName}" (Location: ${targetLoc}, RERA: ${targetRera || 'Updated'})!`);
    setTimeout(() => setAddedNotice(null), 5000);
  };

  return (
    <div className="space-y-5 animate-in fade-in duration-200 font-sans">
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 bg-white p-5 rounded-2xl border border-slate-200 shadow-xs">
        <div>
          <div className="flex items-center gap-2 mb-1">
            <span className="px-2.5 py-0.5 rounded-full bg-purple-100 text-purple-800 text-[10px] font-black uppercase tracking-wider">
              {isOwnerOrAdmin ? `${projectsList.length} Real Estate Projects` : `${scopedBaseProjects.length} Real Estate Projects (${empLocation} Branch)`}
            </span>
            <span className="px-2.5 py-0.5 rounded-full bg-amber-100 text-amber-800 text-[10px] font-black uppercase tracking-wider flex items-center gap-1">
              <Flame className="w-3 h-3 text-amber-600" />
              {isOwnerOrAdmin ? `${allTopProjects.length} Top Performing` : `${scopedTopProjects.length} Top Performing (${empLocation})`}
            </span>
          </div>
          <h2 className="text-xl font-black text-slate-900 flex items-center gap-2">
            <Building2 className="w-6 h-6 text-purple-600" />
            Real Estate Projects Directory
          </h2>
          <p className="text-xs text-slate-500 mt-1">
            Master registry of real estate projects, townships, residential towers, and top-performing property portfolios.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {isAdmin && (
            <button
              type="button"
              onClick={() => {
                if (typeof window !== 'undefined') {
                  window.history.pushState({}, '', '?view=settings/form-mapping');
                  window.dispatchEvent(new Event('popstate'));
                }
              }}
              className="px-4 py-2.5 bg-cyan-50 hover:bg-cyan-100 text-cyan-800 border border-cyan-200 font-bold text-xs rounded-xl shadow-xs cursor-pointer transition-all flex items-center gap-1.5 hover:scale-[1.02] active:scale-95"
              title="Manage Form ID -> Project Mapping Table"
            >
              <TableIcon className="w-4 h-4 text-cyan-600" />
              <span>Form ID Mappings</span>
            </button>
          )}

          {canAddProject ? (
            <button
              type="button"
              onClick={handleOpenAddModal}
              className="px-5 py-2.5 bg-gradient-to-r from-purple-600 to-indigo-600 hover:from-purple-700 hover:to-indigo-700 text-white font-extrabold text-xs rounded-xl shadow-lg shadow-purple-600/20 cursor-pointer transition-all flex items-center gap-2 hover:scale-[1.02] active:scale-95"
            >
              <Plus className="w-4 h-4" />
              <Sparkles className="w-3.5 h-3.5 text-amber-300" />
              Add New Project
            </button>
          ) : (
            <div
              onClick={() => alert('Access Restricted: Only Admin and Branch Heads have permission to add new projects. Staff members have read-only catalog access.')}
              className="px-4 py-2.5 bg-slate-100 hover:bg-slate-200/80 border border-slate-200 rounded-xl flex items-center gap-2 text-xs font-bold text-slate-500 shadow-2xs cursor-not-allowed select-none transition-colors"
              title="Project creation is restricted to Admin and Branch Heads only. Staff members cannot add projects."
            >
              <Lock className="w-4 h-4 text-slate-400" />
              Add Project (Locked)
            </div>
          )}
        </div>
      </div>

      {isAdmin ? (
        <div className="p-3 bg-indigo-50 dark:bg-indigo-950/40 border border-indigo-200 dark:border-indigo-800 rounded-2xl flex items-center justify-between text-xs text-indigo-900 dark:text-indigo-200 font-medium animate-in fade-in">
          <div className="flex items-center gap-2">
            <Compass className="w-4 h-4 text-indigo-600 dark:text-indigo-400 shrink-0" />
            <span>Admin Scope Active: Viewing all <strong>{projectsList.length}</strong> real estate projects across Boisar, Virar, Palghar, Saphale, Naigaon, Vasai, & Nalasopara. You have full permission to add and edit projects system-wide.</span>
          </div>
          <span className="bg-indigo-600 text-white text-[10px] font-black px-2.5 py-0.5 rounded-full uppercase tracking-wider shrink-0">
            System Admin Access
          </span>
        </div>
      ) : isBranchHead ? (
        <div className="p-3.5 bg-gradient-to-r from-purple-900 via-indigo-900 to-slate-900 text-white rounded-2xl border border-purple-700/50 shadow-md flex items-center justify-between text-xs font-sans animate-in fade-in">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-xl bg-purple-500/20 border border-purple-400/40 flex items-center justify-center shrink-0">
              <MapPin className="w-4 h-4 text-amber-300" />
            </div>
            <div>
              <p className="font-extrabold text-white text-xs flex items-center gap-1.5">
                <span>🏢 Branch Head Workspace: {currentUser?.name || 'Branch Head'} ({empLocation} Branch)</span>
                <span className="bg-amber-400 text-slate-950 text-[10px] font-black px-2 py-0.5 rounded-full uppercase tracking-wider">
                  {filteredProjects.length} Projects
                </span>
              </p>
              <p className="text-[11px] text-purple-200 mt-0.5">
                Authorized to register and manage real estate projects for your assigned {empLocation} branch territory.
              </p>
            </div>
          </div>
          <div className="hidden sm:flex items-center gap-1.5 bg-white/10 px-3 py-1.5 rounded-xl border border-white/10 text-[11px] font-bold text-purple-200">
            <ShieldCheck className="w-3.5 h-3.5 text-emerald-400" />
            <span>Branch Head Authority</span>
          </div>
        </div>
      ) : (
        <div className="p-3.5 bg-slate-50 border border-slate-200 rounded-2xl flex items-center justify-between text-xs text-slate-700 font-sans shadow-2xs animate-in fade-in">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-xl bg-slate-200 border border-slate-300 flex items-center justify-center shrink-0 text-slate-600">
              <Eye className="w-4 h-4" />
            </div>
            <div>
              <p className="font-extrabold text-slate-900 text-xs flex items-center gap-1.5">
                <span>👤 Staff Directory View: {currentUser?.name || 'Employee'} ({empLocation} Branch)</span>
                <span className="bg-slate-200 text-slate-700 text-[10px] font-bold px-2 py-0.5 rounded-full uppercase tracking-wider">
                  {filteredProjects.length} Projects Catalog
                </span>
              </p>
              <p className="text-[11px] text-slate-500 mt-0.5">
                Read-only directory catalog access to browse property brochures, pricing, and MahaRERA details. Adding new projects is restricted to Admin and Branch Heads.
              </p>
            </div>
          </div>
          <div className="hidden sm:flex items-center gap-1 bg-amber-50 border border-amber-200 text-amber-800 px-3 py-1.5 rounded-xl text-[11px] font-bold">
            <Lock className="w-3.5 h-3.5 text-amber-600" />
            <span>Staff: Add Access Restricted</span>
          </div>
        </div>
      )}

      {addedNotice && (
        <div className="p-4 bg-emerald-50 text-emerald-900 border border-emerald-200 rounded-2xl text-xs font-bold flex items-center justify-between shadow-xs animate-in fade-in">
          <span>{addedNotice}</span>
          <button onClick={() => setAddedNotice(null)} className="text-emerald-700 hover:text-emerald-900">
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Filter Tabs & Search Header */}
      <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-xs space-y-3 text-xs">
        <div className="flex items-center gap-2 overflow-x-auto pb-1 scrollbar-none">
          <button
            onClick={() => { setActiveFilter('All'); setCurrentPage(1); }}
            className={`px-4 py-2 rounded-xl text-xs font-bold cursor-pointer transition-all whitespace-nowrap flex items-center gap-1.5 ${
              activeFilter === 'All'
                ? 'bg-slate-900 text-white shadow-sm'
                : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
            }`}
          >
            <Building2 className="w-3.5 h-3.5" />
            {isOwnerOrAdmin ? `All Projects (${projectsList.length})` : `All ${empLocation} Projects (${scopedBaseProjects.length})`}
          </button>

          <button
            onClick={() => { setActiveFilter('Top Performing'); setCurrentPage(1); }}
            className={`px-4 py-2 rounded-xl text-xs font-black cursor-pointer transition-all whitespace-nowrap flex items-center gap-1.5 ${
              activeFilter === 'Top Performing'
                ? 'bg-gradient-to-r from-amber-500 to-orange-500 text-white shadow-md shadow-amber-500/20'
                : 'bg-amber-50 text-amber-800 border border-amber-200 hover:bg-amber-100'
            }`}
          >
            <Flame className="w-4 h-4 text-amber-300 animate-pulse fill-amber-300" />
            🔥 Top Performing Projects ({isOwnerOrAdmin ? allTopProjects.length : scopedTopProjects.length})
          </button>

          {isOwnerOrAdmin && ['Boisar', 'Virar', 'Palghar', 'Saphale', 'Naigaon', 'Vasai', 'Nalasopara'].map((loc) => (
            <button
              key={loc}
              onClick={() => { setActiveFilter(loc); setCurrentPage(1); }}
              className={`px-3.5 py-2 rounded-xl text-xs font-bold cursor-pointer transition-all whitespace-nowrap ${
                activeFilter === loc
                  ? 'bg-purple-600 text-white shadow-xs'
                  : 'bg-slate-50 text-slate-600 hover:bg-slate-100 border border-slate-200'
              }`}
            >
              📍 {loc} Region
            </button>
          ))}
        </div>

        <div className="flex flex-col sm:flex-row items-center justify-between gap-3 pt-2 border-t border-slate-100">
          <div className="flex items-center gap-3 w-full sm:w-auto flex-wrap">
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => {
                setSearchQuery(e.target.value);
                setCurrentPage(1);
              }}
              placeholder={`Search ${filteredProjects.length} ${isOwnerOrAdmin ? '' : empLocation + ' '}real estate projects...`}
              className="w-full sm:w-80 px-3.5 py-2 rounded-xl bg-slate-50 border border-slate-200 font-medium text-slate-800 focus:outline-none focus:border-purple-500"
            />

            <div className="flex items-center gap-1.5 shrink-0">
              <span className="text-slate-500 font-medium whitespace-nowrap">Show:</span>
              <select
                value={itemsPerPage}
                onChange={(e) => {
                  setItemsPerPage(Number(e.target.value));
                  setCurrentPage(1);
                }}
                className="px-3 py-2 rounded-xl bg-slate-50 border border-slate-200 font-bold text-slate-700 cursor-pointer focus:outline-none focus:border-purple-500"
              >
                <option value={24}>24 / page</option>
                <option value={48}>48 / page</option>
                <option value={96}>96 / page</option>
                <option value={999}>All ({filteredProjects.length})</option>
              </select>
            </div>

            <div className="flex items-center bg-slate-100 p-1 rounded-xl border border-slate-200 shrink-0">
              <button
                type="button"
                onClick={() => setViewMode('grid')}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all flex items-center gap-1.5 cursor-pointer ${
                  viewMode === 'grid'
                    ? 'bg-white text-purple-700 shadow-xs font-black'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
                title="Grid Card View"
              >
                <Box className="w-3.5 h-3.5" />
                <span>Grid View</span>
              </button>
              <button
                type="button"
                onClick={() => setViewMode('list')}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all flex items-center gap-1.5 cursor-pointer ${
                  viewMode === 'list'
                    ? 'bg-white text-purple-700 shadow-xs font-black'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
                title="Table / List View"
              >
                <Layers className="w-3.5 h-3.5" />
                <span>List View</span>
              </button>
            </div>
          </div>

          <div className="flex items-center gap-3 font-bold text-slate-700 shrink-0">
            <span className="bg-purple-50 text-purple-800 px-3 py-1.5 rounded-xl border border-purple-200">
              Showing {paginatedProjects.length} of {filteredProjects.length} Projects
            </span>
          </div>
        </div>
      </div>

      {viewMode === 'list' ? (
        <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-[10.5px] font-black uppercase text-slate-500 tracking-wider">
                  <th className="px-4 py-3.5 w-12 text-center">#</th>
                  <th className="px-5 py-3.5 min-w-[200px]">Project Name</th>
                  <th className="px-5 py-3.5 min-w-[160px]">Branch Location</th>
                  <th className="px-5 py-3.5 min-w-[160px]">RERA Registration</th>
                  <th className="px-5 py-3.5 min-w-[140px]">Configurations</th>
                  <th className="px-5 py-3.5 min-w-[170px]">Market Demand</th>
                  <th className="px-5 py-3.5 text-right min-w-[150px]">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 font-semibold text-slate-800">
                {paginatedProjects.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="px-6 py-10 text-center text-slate-400 font-bold">
                      No real estate projects found matching your search.
                    </td>
                  </tr>
                ) : (
                  paginatedProjects.map((projectName, idx) => {
                    const isTop = allTopProjects.includes(projectName);
                    const projLocation = projectLocationsMap[projectName] || getProjectLocation(projectName);
                    const projRera = projectRerasMap[projectName] || getProjectReraNumber(projectName, idx);
                    const itemNum = (currentPage - 1) * (itemsPerPage >= 999 ? 0 : itemsPerPage) + idx + 1;

                    return (
                      <tr key={projectName} className="hover:bg-purple-50/40 transition-colors">
                        <td className="px-4 py-3.5 text-center text-slate-400 font-mono text-[11px] font-bold">
                          {itemNum}
                        </td>
                        <td className="px-5 py-3.5">
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className="font-extrabold text-slate-900 text-xs">{projectName}</span>
                            {isTop && (
                              <span className="bg-amber-100 text-amber-900 text-[9.5px] font-black px-2 py-0.5 rounded-md border border-amber-300 inline-flex items-center gap-1">
                                <Flame className="w-3 h-3 fill-amber-500 text-amber-500" /> TOP PERFORMER
                              </span>
                            )}
                          </div>
                        </td>
                        <td className="px-5 py-3.5">
                          <span className="inline-flex items-center gap-1 text-slate-700 font-bold bg-slate-100 px-2.5 py-1 rounded-lg border border-slate-200 text-[11px]">
                            <MapPin className="w-3.5 h-3.5 text-purple-600" />
                            <span>{projLocation} Branch</span>
                          </span>
                        </td>
                        <td className="px-5 py-3.5 font-mono text-purple-800 font-bold text-[11px]">
                          <span className="bg-purple-50 px-2.5 py-1 rounded-lg border border-purple-200">
                            {projRera}
                          </span>
                        </td>
                        <td className="px-5 py-3.5 text-slate-600 text-[11px]">
                          {formatProjectLayout(projectLayoutsMap[projectName]) || '1BHK • 2BHK • 3BHK'}
                        </td>
                        <td className="px-5 py-3.5">
                          {(() => {
                            const bookingsCount = getProjectBookingCount(projectName);
                            const inqCount = projectInquiriesCount[projectName] || 0;
                            return (
                              <Badge variant={isTop || bookingsCount > 0 ? 'warning' : 'cyan'}>
                                {bookingsCount > 0
                                  ? `🔥 ${bookingsCount} Booking${bookingsCount > 1 ? 's' : ''}`
                                  : (isTop ? (inqCount > 0 ? `🔥 High Demand (${inqCount} Inquiries)` : '🔥 High Demand') : 'Active Listing')}
                              </Badge>
                            );
                          })()}
                        </td>
                        <td className="px-5 py-3.5 text-right">
                          {canAddProject ? (
                            <button
                              type="button"
                              onClick={() => handleOpenEditProject(projectName, idx)}
                              className="px-2.5 py-1 rounded-lg bg-purple-50 hover:bg-purple-100 text-purple-700 font-bold text-[11px] inline-flex items-center gap-1 border border-purple-200 cursor-pointer transition-colors shadow-2xs active:scale-95"
                            >
                              <Edit3 className="w-3 h-3 text-purple-600" />
                              <span>Edit Property & RERA</span>
                            </button>
                          ) : (
                            <span className="text-[11px] font-semibold text-slate-400 inline-flex items-center gap-1">
                              <Eye className="w-3 h-3 text-slate-400" /> Verified Listing
                            </span>
                          )}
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
        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4 text-xs">
          {paginatedProjects.map((projectName, idx) => {
            const isTop = allTopProjects.includes(projectName);
            const projLocation = projectLocationsMap[projectName] || getProjectLocation(projectName);
            const projRera = projectRerasMap[projectName] || getProjectReraNumber(projectName, idx);

            return (
              <div
                key={projectName}
                className={`bg-white p-4.5 rounded-2xl border transition-all space-y-2.5 relative overflow-hidden ${
                  isTop
                    ? 'border-amber-300 shadow-md shadow-amber-500/5 bg-gradient-to-b from-amber-50/20 to-white'
                    : 'border-slate-200 shadow-xs hover:border-purple-300'
                }`}
              >
                {isTop && (
                  <div className="absolute top-0 right-0 bg-gradient-to-l from-amber-500 to-orange-500 text-white text-[9.5px] font-black px-2.5 py-0.5 rounded-bl-xl shadow-xs uppercase tracking-wider flex items-center gap-1">
                    <Flame className="w-3 h-3 fill-amber-200 text-amber-200" />
                    Top Performer
                  </div>
                )}

                <div className="flex justify-between items-start gap-2 pt-1">
                  <h3 className="font-extrabold text-xs text-slate-900 leading-snug pr-16">
                    {projectName}
                  </h3>
                </div>

                <div className="space-y-1.5 text-slate-500 text-[11px]">
                  <div className="flex items-center justify-between font-medium">
                    <span className="flex items-center gap-1 text-slate-700 font-bold">
                      <MapPin className="w-3.5 h-3.5 text-purple-600 shrink-0" />
                      <span>{projLocation} Region</span>
                    </span>

                    {canAddProject ? (
                      <button
                        type="button"
                        onClick={() => handleOpenEditProject(projectName, idx)}
                        className="px-2 py-0.5 rounded-lg bg-purple-50 hover:bg-purple-100 text-purple-700 font-bold text-[10.5px] flex items-center gap-1 transition-colors cursor-pointer border border-purple-200 shrink-0 shadow-2xs active:scale-95"
                        title={`Edit property details and RERA for "${projectName}"`}
                      >
                        <Edit3 className="w-3 h-3 text-purple-600" />
                        <span>Edit Property & RERA</span>
                      </button>
                    ) : (
                      <span className="text-[10.5px] font-semibold text-slate-400 inline-flex items-center gap-0.5">
                        <Eye className="w-3 h-3 text-slate-400" /> Verified
                      </span>
                    )}
                  </div>

                  <div className="flex items-center gap-1.5 font-mono text-[10.5px] text-purple-800 font-bold">
                    <span className="text-slate-400 font-normal">RERA:</span>
                    <span className="bg-purple-50 px-1.5 py-0.5 rounded border border-purple-200/80">{projRera}</span>
                  </div>
                </div>

                {isTop && (
                  <div className="bg-amber-50/80 dark:bg-amber-950/20 p-2 rounded-xl border border-amber-200/60 flex items-center justify-between text-[10px] font-black text-amber-900">
                    <span className="flex items-center gap-1">
                      <Trophy className="w-3 h-3 text-amber-600" />
                      {(() => {
                        const bCount = getProjectBookingCount(projectName);
                        return bCount > 0 ? 'Confirmed Bookings' : 'High Sales Velocity';
                      })()}
                    </span>
                    <span className="text-amber-700 font-mono">
                      {(() => {
                        const bCount = getProjectBookingCount(projectName);
                        const inqCount = projectInquiriesCount[projectName] || 0;
                        if (bCount > 0) return `${bCount} Booking${bCount > 1 ? 's' : ''}`;
                        if (inqCount > 0) return `${inqCount} Inquiries`;
                        return 'High Demand';
                      })()}
                    </span>
                  </div>
                )}

                <div className="pt-2 border-t border-slate-100 flex items-center justify-between">
                  <Badge variant={isTop ? 'warning' : 'cyan'}>
                    {isTop ? '🔥 High Demand' : 'Active Listing'}
                  </Badge>
                  <span className="text-[10px] font-bold text-slate-400">
                    1BHK &bull; 2BHK &bull; 3BHK
                  </span>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {totalPages > 1 && (
        <div className="flex justify-center items-center gap-2 pt-2 text-xs font-bold text-slate-600">
          <button
            disabled={currentPage === 1}
            onClick={() => setCurrentPage(prev => Math.max(prev - 1, 1))}
            className="px-3 py-1.5 rounded-xl bg-white border border-slate-200 disabled:opacity-40 cursor-pointer hover:bg-slate-50"
          >
            Previous
          </button>
          <span>Page {currentPage} of {totalPages}</span>
          <button
            disabled={currentPage === totalPages}
            onClick={() => setCurrentPage(prev => Math.min(prev + 1, totalPages))}
            className="px-3 py-1.5 rounded-xl bg-white border border-slate-200 disabled:opacity-40 cursor-pointer hover:bg-slate-50"
          >
            Next
          </button>
        </div>
      )}

      {isAddModalOpen && canAddProject && (
        <div className="fixed inset-0 z-[9999] flex items-center justify-center p-3 sm:p-4 bg-slate-950/60 backdrop-blur-md animate-in fade-in">
          <div className="bg-white dark:bg-slate-900 rounded-3xl shadow-2xl border border-slate-200 dark:border-slate-800 w-full max-w-lg max-h-[92vh] flex flex-col overflow-hidden font-sans">
            <div className="bg-gradient-to-r from-purple-600 via-indigo-600 to-teal-600 p-4 sm:p-5 text-white flex justify-between items-center shrink-0">
              <div>
                <span className="text-[10px] font-black uppercase tracking-wider bg-white/20 px-2.5 py-0.5 rounded-full inline-block mb-1">
                  {isBranchHead ? `${empLocation} Branch Head Project Creator` : 'Master Project Creator (Admin)'}
                </span>
                <h3 className="text-base sm:text-lg font-black text-white flex items-center gap-2">
                  <Building2 className="w-5 h-5" /> Add New Real Estate Project
                </h3>
              </div>
              <button
                onClick={() => setIsAddModalOpen(false)}
                className="p-1.5 rounded-full bg-white/10 hover:bg-white/20 text-white cursor-pointer transition-colors shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleAddProjectSubmit} className="p-4 sm:p-6 space-y-4 text-xs overflow-y-auto">
              <div>
                <label className="block text-slate-700 dark:text-slate-300 font-bold mb-1">
                  Project Name <span className="text-rose-500">*</span>
                </label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Decent Skyrise Phase 3, Fair Township Tower B..."
                  value={newProjectName}
                  onChange={(e) => setNewProjectName(e.target.value)}
                  className="w-full bg-slate-50 border border-slate-200 rounded-xl p-3 font-semibold text-slate-900 focus:outline-none focus:border-purple-500"
                />
              </div>

              <div>
                <label className="block text-slate-700 dark:text-slate-300 font-bold mb-1.5 flex items-center justify-between">
                  <span>Station / Location Direction (East vs West) <span className="text-rose-500">*</span></span>
                  <span className="text-[10px] text-purple-600 font-mono">Zone Orientation</span>
                </label>
                <div className="grid grid-cols-3 gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setLocationZone('East');
                      if (/\s+west$/i.test(newProjectLocation)) {
                        setNewProjectLocation(newProjectLocation.replace(/\s+west$/i, ' East'));
                      }
                    }}
                    className={`py-2.5 px-3 rounded-xl font-black text-xs flex items-center justify-center gap-1.5 transition-all cursor-pointer border ${
                      locationZone === 'East'
                        ? 'bg-amber-500 text-white border-amber-600 shadow-md shadow-amber-500/20 scale-[1.02]'
                        : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                    }`}
                  >
                    <span>🌅</span>
                    <span>East Side</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setLocationZone('West');
                      if (/\s+east$/i.test(newProjectLocation)) {
                        setNewProjectLocation(newProjectLocation.replace(/\s+east$/i, ' West'));
                      }
                    }}
                    className={`py-2.5 px-3 rounded-xl font-black text-xs flex items-center justify-center gap-1.5 transition-all cursor-pointer border ${
                      locationZone === 'West'
                        ? 'bg-indigo-600 text-white border-indigo-700 shadow-md shadow-indigo-600/20 scale-[1.02]'
                        : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                    }`}
                  >
                    <span>🌇</span>
                    <span>West Side</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setLocationZone('Central');
                    }}
                    className={`py-2.5 px-3 rounded-xl font-black text-xs flex items-center justify-center gap-1.5 transition-all cursor-pointer border ${
                      locationZone === 'Central'
                        ? 'bg-purple-600 text-white border-purple-700 shadow-md shadow-purple-600/20 scale-[1.02]'
                        : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                    }`}
                  >
                    <span>🎯</span>
                    <span>Central / Highway</span>
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-slate-700 dark:text-slate-300 font-bold mb-1">
                    Location Area / Station <span className="text-rose-500">*</span>
                  </label>
                  <select
                    value={newProjectLocation}
                    onChange={(e) => setNewProjectLocation(e.target.value)}
                    className="w-full bg-slate-50 border border-slate-200 rounded-xl p-3 font-semibold text-slate-900 focus:outline-none focus:border-purple-500 cursor-pointer"
                  >
                    <optgroup label="Boisar Region">
                      <option value="Boisar East">Boisar East (MIDC / Station)</option>
                      <option value="Boisar West">Boisar West (Tarapur / Coastal)</option>
                    </optgroup>
                    <optgroup label="Virar Region">
                      <option value="Virar East">Virar East (Highway Side / Phoolpada)</option>
                      <option value="Virar West">Virar West (Arnala / City / Agashi)</option>
                    </optgroup>
                    <optgroup label="Palghar Region">
                      <option value="Palghar East">Palghar East (Station East / Manor Road)</option>
                      <option value="Palghar West">Palghar West (Collector Office / Kelva)</option>
                    </optgroup>
                    <optgroup label="Saphale Region">
                      <option value="Saphale East">Saphale East (Tandulwadi)</option>
                      <option value="Saphale West">Saphale West (Kelva Beach Road)</option>
                    </optgroup>
                    <optgroup label="Naigaon Region">
                      <option value="Naigaon East">Naigaon East (Juchandra / Mittal)</option>
                      <option value="Naigaon West">Naigaon West (Amol Nagar)</option>
                    </optgroup>
                    <optgroup label="Vasai Region">
                      <option value="Vasai East">Vasai East (Evershine / Highway)</option>
                      <option value="Vasai West">Vasai West (Station Road / Koliwada)</option>
                    </optgroup>
                    <optgroup label="Nallasopara Region">
                      <option value="Nallasopara East">Nallasopara East (Achole / Central Park)</option>
                      <option value="Nallasopara West">Nallasopara West (Patankar Park / Sriprastha)</option>
                    </optgroup>
                    <optgroup label="Dahanu Region">
                      <option value="Dahanu East">Dahanu East (Gholvad / Bordi Road)</option>
                      <option value="Dahanu West">Dahanu West (Beach / Fort Road)</option>
                    </optgroup>
                    <optgroup label="Mira Road & Bhayandar">
                      <option value="Mira Road East">Mira Road East (Beverly Park / Shanti Park)</option>
                      <option value="Mira Road West">Mira Road West (Poonam Sagar)</option>
                      <option value="Bhayandar East">Bhayandar East (Navghar / Station)</option>
                      <option value="Bhayandar West">Bhayandar West (Maxus Mall / Uttan)</option>
                    </optgroup>
                    <optgroup label="Western Suburbs Mumbai">
                      <option value="Borivali East">Borivali East (National Park)</option>
                      <option value="Borivali West">Borivali West (IC Colony / Shimpoli)</option>
                      <option value="Kandivali East">Kandivali East (Lokhandwala)</option>
                      <option value="Kandivali West">Kandivali West (Mahavir Nagar)</option>
                      <option value="Malad East">Malad East (Dindoshi)</option>
                      <option value="Malad West">Malad West (Link Road / Mindspace)</option>
                      <option value="Andheri East">Andheri East (MIDC / Marol)</option>
                      <option value="Andheri West">Andheri West (Lokhandwala / Versova)</option>
                    </optgroup>
                  </select>
                </div>

                <div>
                  <label className="block text-slate-700 dark:text-slate-300 font-bold mb-1">
                    Property Range
                  </label>
                  <input
                    type="text"
                    placeholder="e.g. ₹25 Lakhs - ₹50 Lakhs / 1 BHK - 3 BHK"
                    value={newProjectPriceRange}
                    onChange={(e) => setNewProjectPriceRange(e.target.value)}
                    className="w-full bg-slate-50 border border-slate-200 rounded-xl p-3 font-semibold text-slate-900 focus:outline-none focus:border-purple-500"
                  />
                </div>
              </div>

              <div>
                <label className="block text-slate-700 dark:text-slate-300 font-bold mb-1">
                  RERA Registration Number (Optional)
                </label>
                <input
                  type="text"
                  placeholder="e.g. P51700049281"
                  value={newProjectRera}
                  onChange={(e) => setNewProjectRera(e.target.value)}
                  className="w-full bg-slate-50 border border-slate-200 rounded-xl p-3 font-mono text-slate-900 focus:outline-none focus:border-purple-500"
                />
              </div>

              <div>
                <label className="block text-slate-700 dark:text-slate-300 font-bold mb-1">
                  Layout / Configuration (Optional)
                </label>
                <input
                  type="text"
                  placeholder="e.g. 1 BHK, 2 BHK, 3 BHK, Bungalow, Row House..."
                  value={newProjectLayout}
                  onChange={(e) => setNewProjectLayout(e.target.value)}
                  className="w-full bg-slate-50 border border-slate-200 rounded-xl p-3 font-semibold text-slate-900 focus:outline-none focus:border-purple-500"
                />
              </div>

              <div className="bg-amber-50/80 p-3.5 rounded-2xl border border-amber-200 flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Flame className="w-5 h-5 text-amber-600 shrink-0" />
                  <div>
                    <span className="font-bold text-amber-950 block">Mark as Top Performing Project</span>
                    <span className="text-[10.5px] text-amber-800">Highlight with flame badge & prioritize in filters</span>
                  </div>
                </div>
                <input
                  type="checkbox"
                  checked={isMarkedTopPerforming}
                  onChange={(e) => setIsMarkedTopPerforming(e.target.checked)}
                  className="w-4 h-4 accent-amber-600 rounded cursor-pointer"
                />
              </div>

              <div className="flex gap-2 justify-end pt-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setIsAddModalOpen(false)}
                  className="px-4 py-2.5 text-slate-600 hover:text-slate-800 rounded-xl bg-slate-100 font-bold transition-colors cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={!newProjectName.trim()}
                  className="px-5 py-2.5 bg-gradient-to-r from-purple-600 to-indigo-600 hover:from-purple-700 hover:to-indigo-700 text-white font-extrabold rounded-xl shadow-lg shadow-purple-600/20 cursor-pointer transition-all flex items-center gap-1.5 disabled:opacity-50"
                >
                  <Check className="w-4 h-4" />
                  Save Project
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {isEditModalOpen && canAddProject && (
        <div className="fixed inset-0 z-[9999] flex items-center justify-center p-3 sm:p-4 bg-slate-950/60 backdrop-blur-md animate-in fade-in">
          <div className="bg-white rounded-3xl shadow-2xl border border-slate-200 w-full max-w-lg max-h-[92vh] flex flex-col overflow-hidden font-sans text-xs">
            <div className="bg-gradient-to-r from-purple-700 via-indigo-700 to-[#6b52d1] p-4 sm:p-5 text-white flex justify-between items-center shrink-0">
              <div>
                <span className="text-[10px] font-black uppercase tracking-wider bg-white/20 px-2.5 py-0.5 rounded-full inline-block mb-1">
                  Property & RERA Editor
                </span>
                <h3 className="text-sm sm:text-base font-black text-white flex items-center gap-2">
                  <Edit3 className="w-4 h-4 text-amber-300" /> Edit Real Estate Property
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setIsEditModalOpen(false)}
                className="p-1.5 rounded-full bg-white/10 hover:bg-white/20 text-white cursor-pointer transition-colors shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSaveProjectSubmit} className="p-4 sm:p-6 space-y-4 text-xs overflow-y-auto">
              <div>
                <label className="block font-bold text-slate-700 mb-1">
                  Property / Project Name <span className="text-rose-500">*</span>
                </label>
                <input
                  type="text"
                  required
                  value={editingNameInput}
                  onChange={(e) => setEditingNameInput(e.target.value)}
                  placeholder="e.g. Kinjal Complex II"
                  className="w-full bg-white border border-slate-300 rounded-xl px-3.5 py-2.5 font-extrabold text-slate-900 focus:outline-none focus:border-purple-500 shadow-2xs"
                />
              </div>

              <div>
                <label className="block font-bold text-slate-700 mb-1">
                  RERA Registration Number <span className="text-purple-600">*</span>
                </label>
                <div className="relative">
                  <input
                    type="text"
                    required
                    value={editingReraInput}
                    onChange={(e) => setEditingReraInput(e.target.value)}
                    placeholder="e.g. P51700030000"
                    className="w-full bg-white border border-purple-300 rounded-xl px-3.5 py-2.5 font-mono font-bold text-purple-900 focus:outline-none focus:border-purple-600 shadow-2xs pl-8"
                  />
                  <Hash className="w-4 h-4 text-purple-500 absolute left-2.5 top-3" />
                </div>
                <p className="text-[10px] text-slate-400 mt-1">Official MahaRERA registration number for this property project.</p>
              </div>

              <div>
                <label className="block font-bold text-slate-700 mb-1">Assigned Region / Branch Location</label>
                <select
                  value={editingLocInput}
                  onChange={(e) => setEditingLocInput(e.target.value)}
                  className="w-full bg-white border border-slate-300 rounded-xl px-3.5 py-2.5 text-slate-900 font-extrabold focus:outline-none focus:border-purple-500 cursor-pointer shadow-2xs"
                >
                  <option value="Boisar">Boisar Region</option>
                  <option value="Virar">Virar Region</option>
                  <option value="Palghar">Palghar Region</option>
                  <option value="Saphale">Saphale Region</option>
                  <option value="Naigaon">Naigaon Region</option>
                  <option value="Vasai">Vasai Region</option>
                  <option value="Nalasopara">Nalasopara Region</option>
                  <option value="Head Office">Head Office / Corporate</option>
                  <option value="Custom">Custom Location (Specify below)</option>
                </select>
              </div>

              {editingLocInput === 'Custom' && (
                <div className="animate-in fade-in">
                  <label className="block font-bold text-slate-700 mb-1">Custom Location Name</label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. Borivali, Dahanu, Manor, etc."
                    value={editingCustomLocInput}
                    onChange={(e) => setEditingCustomLocInput(e.target.value)}
                    className="w-full bg-white border border-slate-300 rounded-xl px-3.5 py-2.5 text-slate-900 font-semibold focus:outline-none focus:border-purple-500"
                  />
                </div>
              )}

              <div>
                <label className="block font-bold text-slate-700 mb-1">Layout / Configuration (Optional)</label>
                <input
                  type="text"
                  placeholder="e.g. 1 BHK, 2 BHK, 3 BHK, Bungalow, Row House..."
                  value={editingLayoutInput}
                  onChange={(e) => setEditingLayoutInput(e.target.value)}
                  className="w-full bg-white border border-slate-300 rounded-xl px-3.5 py-2.5 text-slate-900 font-semibold focus:outline-none focus:border-purple-500"
                />
              </div>

              <div className="bg-amber-50/80 p-3.5 rounded-2xl border border-amber-200 flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Flame className="w-5 h-5 text-amber-600 shrink-0" />
                  <div>
                    <span className="font-bold text-amber-950 block">Mark as Top Performing Project</span>
                    <span className="text-[10.5px] text-amber-800">Highlight with flame badge & high sales velocity</span>
                  </div>
                </div>
                <input
                  type="checkbox"
                  checked={editingIsTop}
                  onChange={(e) => setEditingIsTop(e.target.checked)}
                  className="w-4 h-4 accent-amber-600 rounded cursor-pointer"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setIsEditModalOpen(false)}
                  className="px-4 py-2.5 rounded-xl border border-slate-200 text-slate-600 font-bold hover:bg-slate-50 transition-colors cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={!editingNameInput.trim()}
                  className="px-5 py-2.5 rounded-xl bg-[#6b52d1] hover:bg-[#583ebf] text-white font-extrabold transition-all cursor-pointer shadow-md flex items-center gap-1.5 active:scale-95 disabled:opacity-50"
                >
                  <Check className="w-4 h-4" /> Save Property & RERA
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

export function ProjectUnitApprovalPage() {
  const [requests, setRequests] = useState([
    { id: 'hold-1', clientName: 'Gaurav Mehta', executive: 'Pooja Patil', project: 'Boisar Township', unit: 'Tower A - 304 (2BHK)', tokenAmount: '₹50,000', holdHours: '48 Hours', requestedAt: '2026-07-24 09:30 AM', status: 'Pending Approval' },
    { id: 'hold-2', clientName: 'Anita Rao', executive: 'Arvind Arvind', project: 'Virar Skyrise', unit: 'Tower B - 902 (3BHK)', tokenAmount: '₹1,00,000', holdHours: '72 Hours', requestedAt: '2026-07-24 10:15 AM', status: 'Pending Approval' },
    { id: 'hold-3', clientName: 'Suresh Chauhan', executive: 'Nandani Yadav', project: 'Saphale Heights', unit: 'Wing C - 105 (1BHK)', tokenAmount: '₹25,000', holdHours: '24 Hours', requestedAt: '2026-07-23 04:00 PM', status: 'Approved' },
  ]);

  const [isModalOpen, setIsModalOpen] = useState(false);
  const [newHold, setNewHold] = useState({ clientName: '', project: 'Boisar Township', unit: '', tokenAmount: '₹50,000', executive: 'Pooja Patil' });

  const handleApprove = (id: string) => {
    setRequests(prev => prev.map(r => r.id === id ? { ...r, status: 'Approved' } : r));
    alert('✅ Unit hold successfully approved! Inventory locked for customer.');
  };

  const handleReject = (id: string) => {
    setRequests(prev => prev.map(r => r.id === id ? { ...r, status: 'Rejected' } : r));
    alert('❌ Unit hold rejected. Unit released back to available pool.');
  };

  const handleCreateHold = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newHold.clientName || !newHold.unit) return;
    setRequests(prev => [{
      id: `hold-${Date.now()}`,
      clientName: newHold.clientName,
      executive: newHold.executive,
      project: newHold.project,
      unit: newHold.unit,
      tokenAmount: newHold.tokenAmount,
      holdHours: '48 Hours',
      requestedAt: 'Just now',
      status: 'Pending Approval',
    }, ...prev]);
    setIsModalOpen(false);
    alert(`⏳ Hold request for unit ${newHold.unit} submitted for Manager approval!`);
  };

  return (
    <div className="space-y-5 animate-in fade-in duration-200 font-sans">
      <PageHeader
        title="Project Unit Hold & Approval Workflow"
        subtitle="Manage sales executive requests to place units on hold, verify token payment, and lock inventory"
        breadcrumbs={[{ label: 'Products & Services', href: '?view=projects' }, { label: 'Approvals' }, { label: 'Unit Approval' }]}
        icon={<FileCheck className="w-5 h-5 text-indigo-600" />}
        actions={
          <button
            type="button"
            onClick={() => setIsModalOpen(true)}
            className="px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold rounded-xl transition-all flex items-center gap-1.5 shadow-xs cursor-pointer active:scale-95 whitespace-nowrap shrink-0"
          >
            <Plus className="w-3.5 h-3.5 shrink-0" />
            <span className="whitespace-nowrap">Request Unit Hold</span>
          </button>
        }
      />

      <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
        <div className="p-4 border-b border-slate-100 flex items-center justify-between">
          <h3 className="font-bold text-slate-800 text-xs">Pending & Recent Unit Hold Requests</h3>
          <span className="text-xs text-amber-600 font-semibold">{requests.filter(r => r.status === 'Pending Approval').length} Pending Decisions</span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-xs text-left border-collapse">
            <thead>
              <tr className="bg-slate-50/80 border-b border-slate-200 text-[10.5px] uppercase font-extrabold text-slate-400 tracking-wider">
                <th className="p-3.5">Prospect Name</th>
                <th className="p-3.5">Project & Unit</th>
                <th className="p-3.5">Executive</th>
                <th className="p-3.5">Token Deposit</th>
                <th className="p-3.5">Duration</th>
                <th className="p-3.5">Requested At</th>
                <th className="p-3.5 text-center">Status</th>
                <th className="p-3.5 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-slate-700 font-medium">
              {requests.map(r => (
                <tr key={r.id} className="hover:bg-slate-50/80 transition-colors">
                  <td className="p-3.5 font-bold text-slate-900 whitespace-nowrap">{r.clientName}</td>
                  <td className="p-3.5 whitespace-nowrap">
                    <div className="font-bold text-slate-800">{r.unit}</div>
                    <div className="text-[11px] text-slate-400">{r.project}</div>
                  </td>
                  <td className="p-3.5 whitespace-nowrap text-slate-600">{r.executive}</td>
                  <td className="p-3.5 whitespace-nowrap font-bold text-emerald-700">{r.tokenAmount}</td>
                  <td className="p-3.5 whitespace-nowrap">{r.holdHours}</td>
                  <td className="p-3.5 whitespace-nowrap text-[11px] text-slate-400">{r.requestedAt}</td>
                  <td className="p-3.5 whitespace-nowrap text-center">
                    <span className={`px-2.5 py-0.5 rounded-full text-[10.5px] font-bold ${
                      r.status === 'Approved'
                        ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                        : r.status === 'Rejected'
                        ? 'bg-rose-50 text-rose-700 border border-rose-200'
                        : 'bg-amber-50 text-amber-700 border border-amber-200'
                    }`}>
                      {r.status}
                    </span>
                  </td>
                  <td className="p-3.5 whitespace-nowrap text-right">
                    {r.status === 'Pending Approval' ? (
                      <div className="flex items-center justify-end gap-1.5">
                        <button
                          type="button"
                          onClick={() => handleApprove(r.id)}
                          className="px-2.5 py-1 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-xs font-bold cursor-pointer"
                        >
                          Approve
                        </button>
                        <button
                          type="button"
                          onClick={() => handleReject(r.id)}
                          className="px-2.5 py-1 border border-rose-200 text-rose-600 hover:bg-rose-50 rounded-lg text-xs font-bold cursor-pointer"
                        >
                          Reject
                        </button>
                      </div>
                    ) : (
                      <span className="text-slate-400 text-xs">Archived</span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {isModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4">
          <div className="bg-white rounded-3xl max-w-md w-full max-h-[92vh] overflow-y-auto border border-slate-200 shadow-2xl p-4 sm:p-6 space-y-4 animate-in zoom-in-95 font-sans">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h3 className="font-bold text-slate-900 text-sm">Request Unit Hold</h3>
              <button onClick={() => setIsModalOpen(false)} className="p-1 text-slate-400 hover:text-slate-700 cursor-pointer">✕</button>
            </div>
            <form onSubmit={handleCreateHold} className="space-y-3 text-xs">
              <div>
                <label className="block font-bold text-slate-700 mb-1">Prospect / Client Name</label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Gaurav Mehta"
                  value={newHold.clientName}
                  onChange={e => setNewHold({ ...newHold, clientName: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Project</label>
                  <select
                    value={newHold.project}
                    onChange={e => setNewHold({ ...newHold, project: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-white"
                  >
                    <option value="Boisar Township">Boisar Township</option>
                    <option value="Virar Skyrise">Virar Skyrise</option>
                    <option value="Saphale Heights">Saphale Heights</option>
                    <option value="Palghar Residency">Palghar Residency</option>
                  </select>
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Unit Number</label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. Tower B - 402"
                    value={newHold.unit}
                    onChange={e => setNewHold({ ...newHold, unit: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Token Amount</label>
                  <input
                    type="text"
                    required
                    value={newHold.tokenAmount}
                    onChange={e => setNewHold({ ...newHold, tokenAmount: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Executive</label>
                  <input
                    type="text"
                    value={newHold.executive}
                    onChange={e => setNewHold({ ...newHold, executive: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  />
                </div>
              </div>
              <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
                <button type="button" onClick={() => setIsModalOpen(false)} className="px-4 py-2 border border-slate-200 rounded-xl font-bold cursor-pointer">Cancel</button>
                <button type="submit" className="px-5 py-2 bg-indigo-600 text-white rounded-xl font-bold cursor-pointer">Submit Hold Request</button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

export function CreditNoteApprovalPage() {
  const [creditNotes, setCreditNotes] = useState([
    { id: 'cn-1', clientName: 'Manoj Kamble', project: 'Boisar Township', unit: 'Tower A - 201', agreementValue: '₹34,00,000', discountRequested: '₹40,000', reason: 'Festival booking discount waiver', status: 'Authorized' },
    { id: 'cn-2', clientName: 'Vandana Kulkarni', project: 'Virar Skyrise', unit: 'Tower B - 1102', agreementValue: '₹68,00,000', discountRequested: '₹1,00,000', reason: 'Bulk family unit booking discount', status: 'Pending Director Approval' },
    { id: 'cn-3', clientName: 'Santosh Jadhav', project: 'Saphale Heights', unit: 'Wing C - 302', agreementValue: '₹26,50,000', discountRequested: '₹25,000', reason: 'Special corporate spot booking concession', status: 'Authorized' },
  ]);

  const handleAuthorize = (id: string) => {
    setCreditNotes(prev => prev.map(c => c.id === id ? { ...c, status: 'Authorized' } : c));
    alert('✅ Credit note concession authorized!');
  };

  return (
    <div className="space-y-5 animate-in fade-in duration-200 font-sans">
      <PageHeader
        title="Credit Note & Discount Approval Workflow"
        subtitle="Manage special discount authorizations, festival concessions, and financial credit note issuance"
        breadcrumbs={[{ label: 'Products & Services', href: '?view=projects' }, { label: 'Approvals' }, { label: 'Credit Note' }]}
        badge={{ text: 'Active Ledger', variant: 'indigo' }}
        icon={<FileText className="w-5 h-5 text-indigo-600" />}
        actions={
          <button
            type="button"
            onClick={() => alert('Director discount authorization threshold: Up to ₹1,50,000. Super Admin approval required beyond ₹1.5L.')}
            className="px-3.5 py-2 border border-slate-200 text-slate-700 bg-white hover:bg-slate-50 text-xs font-bold rounded-xl transition-all shadow-2xs cursor-pointer whitespace-nowrap shrink-0"
          >
            Policy Guidelines
          </button>
        }
      />

      <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
        <div className="p-4 border-b border-slate-100 flex items-center justify-between">
          <h3 className="font-bold text-slate-800 text-xs">Credit Note Requests & Concession Ledger</h3>
          <span className="text-xs text-slate-500">Threshold: ₹50,000 max without Director sign-off</span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-xs text-left border-collapse">
            <thead>
              <tr className="bg-slate-50/80 border-b border-slate-200 text-[10.5px] uppercase font-extrabold text-slate-400 tracking-wider">
                <th className="p-3.5">Allottee Client</th>
                <th className="p-3.5">Project & Unit</th>
                <th className="p-3.5">Agreement Value</th>
                <th className="p-3.5">Concession / Discount</th>
                <th className="p-3.5">Justification Reason</th>
                <th className="p-3.5 text-center">Status</th>
                <th className="p-3.5 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-slate-700 font-medium">
              {creditNotes.map(cn => (
                <tr key={cn.id} className="hover:bg-slate-50/80 transition-colors">
                  <td className="p-3.5 font-bold text-slate-900 whitespace-nowrap">{cn.clientName}</td>
                  <td className="p-3.5 whitespace-nowrap">
                    <div className="font-bold text-slate-800">{cn.unit}</div>
                    <div className="text-[11px] text-slate-400">{cn.project}</div>
                  </td>
                  <td className="p-3.5 whitespace-nowrap font-bold text-slate-800">{cn.agreementValue}</td>
                  <td className="p-3.5 whitespace-nowrap font-black text-rose-600">{cn.discountRequested}</td>
                  <td className="p-3.5 text-slate-600 text-xs max-w-xs">{cn.reason}</td>
                  <td className="p-3.5 whitespace-nowrap text-center">
                    <span className={`px-2.5 py-0.5 rounded-full text-[10.5px] font-bold ${
                      cn.status === 'Authorized'
                        ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                        : 'bg-amber-50 text-amber-700 border border-amber-200'
                    }`}>
                      {cn.status}
                    </span>
                  </td>
                  <td className="p-3.5 whitespace-nowrap text-right">
                    {cn.status !== 'Authorized' ? (
                      <button
                        type="button"
                        onClick={() => handleAuthorize(cn.id)}
                        className="px-2.5 py-1 bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg text-xs font-bold cursor-pointer"
                      >
                        Authorize
                      </button>
                    ) : (
                      <span className="text-emerald-600 text-xs font-bold">✓ Approved</span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

export function PriceRevisionPage() {
  const [revisions, setRevisions] = useState([
    { id: 'pr-1', project: 'Boisar Township', currentRate: '₹3,800 / sq.ft', proposedRate: '₹4,000 / sq.ft', hike: '+₹200 / sq.ft (+5.2%)', effectiveDate: '2026-08-01', status: 'Scheduled' },
    { id: 'pr-2', project: 'Virar Skyrise', currentRate: '₹4,400 / sq.ft', proposedRate: '₹4,650 / sq.ft', hike: '+₹250 / sq.ft (+5.6%)', effectiveDate: '2026-08-15', status: 'Scheduled' },
    { id: 'pr-3', project: 'Saphale Heights', currentRate: '₹3,200 / sq.ft', proposedRate: '₹3,350 / sq.ft', hike: '+₹150 / sq.ft (+4.6%)', effectiveDate: '2026-07-01', status: 'Implemented' },
  ]);

  const handleApplyNow = (id: string) => {
    setRevisions(prev => prev.map(r => r.id === id ? { ...r, status: 'Implemented' } : r));
    alert('📈 Rate escalation activated live across master cost sheets & sales brochures!');
  };

  return (
    <div className="space-y-5 animate-in fade-in duration-200 font-sans">
      <PageHeader
        title="Price Revision & Rate Escalation Manager"
        subtitle="Manage upcoming sq.ft base rate hikes, developmental charge revisions, and scheduled escalation dates"
        breadcrumbs={[{ label: 'Products & Services', href: '?view=projects' }, { label: 'Approvals' }, { label: 'Price Revision' }]}
        icon={<Sliders className="w-5 h-5 text-[#00AFD1]" />}
        actions={
          <button
            type="button"
            onClick={() => alert('Schedule new price escalation hike modal opened.')}
            className="px-4 py-2 bg-[#00AFD1] hover:bg-[#009bb8] text-white text-xs font-bold rounded-xl transition-all flex items-center gap-1.5 shadow-xs cursor-pointer active:scale-95 whitespace-nowrap shrink-0"
          >
            <Plus className="w-3.5 h-3.5 shrink-0" />
            <span className="whitespace-nowrap">Schedule Rate Revision</span>
          </button>
        }
      />

      <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
        <div className="p-4 border-b border-slate-100 flex items-center justify-between">
          <h3 className="font-bold text-slate-800 text-xs">Project Price Escalation Matrix</h3>
          <span className="text-xs text-slate-500">Auto-updates CRM price estimates & WhatsApp cost sheets</span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-xs text-left border-collapse">
            <thead>
              <tr className="bg-slate-50/80 border-b border-slate-200 text-[10.5px] uppercase font-extrabold text-slate-400 tracking-wider">
                <th className="p-3.5">Project Name</th>
                <th className="p-3.5">Current Base Rate</th>
                <th className="p-3.5">Proposed Revision</th>
                <th className="p-3.5">Escalation Hike</th>
                <th className="p-3.5">Effective Date</th>
                <th className="p-3.5 text-center">Status</th>
                <th className="p-3.5 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-slate-700 font-medium">
              {revisions.map(r => (
                <tr key={r.id} className="hover:bg-slate-50/80 transition-colors">
                  <td className="p-3.5 font-bold text-slate-900 whitespace-nowrap">{r.project}</td>
                  <td className="p-3.5 whitespace-nowrap text-slate-600">{r.currentRate}</td>
                  <td className="p-3.5 whitespace-nowrap font-bold text-indigo-700">{r.proposedRate}</td>
                  <td className="p-3.5 whitespace-nowrap font-black text-emerald-700">{r.hike}</td>
                  <td className="p-3.5 whitespace-nowrap text-[11px] text-slate-500">{r.effectiveDate}</td>
                  <td className="p-3.5 whitespace-nowrap text-center">
                    <span className={`px-2.5 py-0.5 rounded-full text-[10.5px] font-bold ${
                      r.status === 'Implemented'
                        ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                        : 'bg-amber-50 text-amber-700 border border-amber-200'
                    }`}>
                      {r.status}
                    </span>
                  </td>
                  <td className="p-3.5 whitespace-nowrap text-right">
                    {r.status !== 'Implemented' ? (
                      <button
                        type="button"
                        onClick={() => handleApplyNow(r.id)}
                        className="px-2.5 py-1 bg-[#00AFD1] hover:bg-[#009bb8] text-white rounded-lg text-xs font-bold cursor-pointer"
                      >
                        Apply Now
                      </button>
                    ) : (
                      <span className="text-slate-400 text-xs">Live in CRM</span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
