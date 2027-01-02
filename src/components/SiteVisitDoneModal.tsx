import React, { useState, useMemo, useEffect } from 'react';
import { createPortal } from 'react-dom';
import { motion, AnimatePresence } from 'motion/react';
import { Building2, CheckCircle2, ShieldCheck, UserCheck, X, Lock, Sparkles, MapPin, Calendar, FileText, Search, Plus, Check, User } from 'lucide-react';
import { Lead, Staff } from '../types';
import { getStoredMasterProjects, getUserScopedProjects, addMasterProject } from '../projectsData';
import { SearchableSelect } from './common/SearchableSelect';

interface SiteVisitDoneModalProps {
  isOpen: boolean;
  onClose: () => void;
  lead: Lead | null;
  conductorName?: string;
  conductorAvatar?: string;
  propertiesList?: string;
  notes?: string;
  allStaff?: Staff[];
  currentUser?: Staff;
  targetStage?: string;
  onSaveVisitedProperties?: (properties: string[], notes: string, conductorId?: string, visitDate?: string, targetStage?: string) => boolean | void | Promise<boolean | void>;
}

export default function SiteVisitDoneModal({
  isOpen,
  onClose,
  lead,
  conductorName = '',
  propertiesList = '',
  notes = '',
  allStaff = [],
  currentUser,
  targetStage = 'Visit done',
  onSaveVisitedProperties
}: SiteVisitDoneModalProps) {
  const isRevisit = (targetStage || '').toLowerCase().includes('revisit');
  const displayStageLabel = targetStage || (isRevisit ? 'Revisit Done' : 'Site Visit done');

  const masterProjects = useMemo(() => getUserScopedProjects(currentUser), [currentUser]);
  
  const initialSelected = useMemo(() => {
    if (lead?.visitedProperties && lead.visitedProperties.length > 0) {
      return lead.visitedProperties;
    }
    if (propertiesList) {
      return propertiesList.split(',').map(p => p.trim()).filter(Boolean);
    }
    if (lead?.projectInterested) {
      return [lead.projectInterested];
    }
    if (lead?.project) {
      return [lead.project];
    }
    return [masterProjects[0] || 'Decent Skyrise'];
  }, [lead?.visitedProperties, lead?.projectInterested, lead?.project, propertiesList, masterProjects]);

  const [selectedProperties, setSelectedProperties] = useState<string[]>(initialSelected);
  const [searchQuery, setSearchQuery] = useState('');
  const [customPropertyInput, setCustomPropertyInput] = useState('');
  const [isCustomMode, setIsCustomMode] = useState(false);
  const [feedbackNotes, setFeedbackNotes] = useState(notes || '');
  const [notesError, setNotesError] = useState('');
  const [isSaving, setIsSaving] = useState(false);
  const [selectedConductorId, setSelectedConductorId] = useState<string>(() => {
    return lead?.siteVisitConductedBy || lead?.assignedStaffId || currentUser?.id || allStaff[0]?.id || '';
  });
  const [visitDate, setVisitDate] = useState<string>(() => {
    const now = new Date();
    return now.toISOString().slice(0, 16); // YYYY-MM-DDTHH:mm
  });

  // Track modal open/close transitions to ONLY initialize on initial open.
  // Never re-initialize while modal is open, to prevent wiping typed notes or newly added custom properties!
  const prevOpenRef = React.useRef(false);
  const prevLeadIdRef = React.useRef<string | null>(null);

  useEffect(() => {
    const leadId = lead?.id || null;
    const isOpening = isOpen && Boolean(lead) && (!prevOpenRef.current || prevLeadIdRef.current !== leadId);
    
    if (isOpening) {
      setSelectedProperties(initialSelected);
      setFeedbackNotes(notes || '');
      setNotesError('');
      setIsSaving(false);
      setSelectedConductorId(lead?.siteVisitConductedBy || lead?.assignedStaffId || currentUser?.id || allStaff[0]?.id || '');
      const now = new Date();
      setVisitDate(now.toISOString().slice(0, 16));
      setSearchQuery('');
      setCustomPropertyInput('');
      setIsCustomMode(false);
    }
    
    prevOpenRef.current = isOpen;
    prevLeadIdRef.current = leadId;
  }, [isOpen, lead?.id]);

  const filteredProjects = useMemo(() => {
    if (!searchQuery.trim()) return masterProjects;
    const q = searchQuery.toLowerCase();
    return masterProjects.filter(p => p.toLowerCase().includes(q));
  }, [masterProjects, searchQuery]);

  if (!isOpen || !lead) return null;

  const toggleProperty = (proj: string) => {
    setSelectedProperties(prev => 
      prev.includes(proj) ? prev.filter(p => p !== proj) : [...prev, proj]
    );
  };

  const handleAddProjectByName = (name: string) => {
    if (!name || !name.trim()) return;
    const trimmed = name.trim();
    setSelectedProperties(prev => {
      if (!prev.includes(trimmed)) {
        return [...prev, trimmed];
      }
      return prev;
    });

    try {
      addMasterProject(trimmed, currentUser?.location || 'Boisar', currentUser);
    } catch (e) {}

    setSearchQuery('');
    setCustomPropertyInput('');
    setIsCustomMode(false);
  };

  const handleAddCustomProperty = (e: React.FormEvent) => {
    e.preventDefault();
    if (!customPropertyInput.trim()) return;
    handleAddProjectByName(customPropertyInput);
  };

  const handleConfirmSave = async () => {
    if (isSaving) return;
    if (!feedbackNotes.trim()) {
      setNotesError(isRevisit ? 'Revisit notes are compulsory. Please add remarks before marking as done.' : 'Site visit notes are compulsory. Please add remarks before marking as Visit Done.');
      return;
    }
    const finalProps = selectedProperties.length > 0 ? selectedProperties : [lead.projectInterested || lead.project || 'Primary Project Site'];
    setIsSaving(true);
    try {
      if (onSaveVisitedProperties) {
        const result = await onSaveVisitedProperties(finalProps, feedbackNotes.trim(), selectedConductorId, visitDate, targetStage);
        if (result === false) {
          return;
        }
      }
      onClose();
    } finally {
      setIsSaving(false);
    }
  };

  const activeConductor = allStaff.find(s => s.id === selectedConductorId) || currentUser;

  const modalContent = (
    <AnimatePresence>
      <div className="fixed inset-0 z-[9999] flex items-center justify-center p-4 overflow-y-auto bg-slate-950/65 backdrop-blur-md font-sans">
        <motion.div
          initial={{ opacity: 0, scale: 0.92, y: 15 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          exit={{ opacity: 0, scale: 0.95, y: 10 }}
          transition={{ type: "spring", duration: 0.3, bounce: 0.2 }}
          className="relative w-full max-w-xl bg-white rounded-3xl shadow-2xl border border-purple-200 overflow-hidden flex flex-col max-h-[92vh]"
        >
          {/* Top Decorative Gradient Header */}
          <div className="bg-gradient-to-r from-purple-700 via-indigo-600 to-teal-600 p-5 text-white relative shrink-0">
            <button
              onClick={onClose}
              className="absolute top-4 right-4 p-1.5 rounded-full bg-white/10 hover:bg-white/20 text-white transition-colors cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>

            <div className="flex items-center gap-2 mb-1.5">
              <span className="inline-flex items-center gap-1.5 px-3 py-0.5 rounded-full bg-white/20 text-white text-[10px] font-black tracking-wider uppercase backdrop-blur-md">
                <Sparkles className="w-3.5 h-3.5 text-amber-300 animate-pulse" />
                {isRevisit ? 'Record Revisit' : 'Record Site Visit'}
              </span>
              <span className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-extrabold backdrop-blur-md border ${
                isRevisit ? 'bg-fuchsia-500/30 text-fuchsia-100 border-fuchsia-400/30' : 'bg-emerald-500/30 text-emerald-100 border-emerald-400/30'
              }`}>
                <Lock className={`w-3 h-3 ${isRevisit ? 'text-fuchsia-300' : 'text-emerald-300'}`} /> Stage: {displayStageLabel}
              </span>
            </div>

            <h3 className="text-lg font-black tracking-tight text-white flex items-center gap-2">
              <Building2 className="w-5 h-5 text-purple-200 shrink-0" />
              Which Property Did {lead.name} {isRevisit ? 'Revisit' : 'Visit'}?
            </h3>
            <p className="text-xs text-purple-100 font-medium mt-0.5">
              {isRevisit
                ? 'Select or search the revisited property and record walkthrough details before marking revisit.'
                : 'Select or search the visited property and record walkthrough details before marking visit done.'}
            </p>
          </div>

          {/* Scrollable Form Body */}
          <div className="p-5 space-y-4 overflow-y-auto flex-1 text-xs text-slate-800">

            {/* Customer Info Card */}
            <div className="bg-purple-50/70 p-3.5 rounded-2xl border border-purple-200 flex items-center justify-between">
              <div>
                <span className="text-[10px] font-black uppercase tracking-wider text-purple-700 block">
                  Lead Customer
                </span>
                <p className="text-xs font-black text-slate-900">
                  {lead.name} <span className="text-slate-600 font-mono text-[11px] font-bold">({lead.phone})</span>
                </p>
                <p className="text-[11px] font-semibold text-slate-600 mt-0.5">
                  Interested in: <strong className="text-purple-900">{lead.projectInterested || lead.project || 'Property Inquiry'}</strong>
                </p>
              </div>
              <span className="text-[10px] font-black bg-emerald-100 text-emerald-900 border border-emerald-300 px-2.5 py-1 rounded-full flex items-center gap-1 shrink-0">
                <ShieldCheck className="w-3.5 h-3.5 text-emerald-700" /> Ownership Claim
              </span>
            </div>

            {/* CONDUCTOR & VISIT DATE SECTION */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 bg-slate-50 p-3.5 rounded-2xl border border-slate-200">
              <div>
                <label className="block text-[10px] font-black text-slate-700 uppercase tracking-widest mb-1 flex items-center gap-1">
                  <User className="w-3 h-3 text-indigo-600" /> CONDUCTED BY (STAFF) <span className="text-rose-500">*</span>
                </label>
                <SearchableSelect
                  label="Conductor Staff"
                  icon={User}
                  value={selectedConductorId}
                  onChange={setSelectedConductorId}
                  showAllOption={false}
                  placeholder="Select staff..."
                  searchPlaceholder="Search employee name or branch..."
                  className="w-full"
                  buttonClassName="w-full bg-white border border-slate-300 rounded-xl p-2.5 text-xs text-slate-800 font-bold"
                  options={allStaff.map(s => ({
                    id: s.id,
                    label: s.name,
                    sub: `${s.location || s.role || 'Staff'}${s.designation ? ` • ${s.designation}` : ''}`
                  }))}
                />
              </div>

              <div>
                <label className="block text-[10px] font-black text-slate-700 uppercase tracking-widest mb-1 flex items-center gap-1">
                  <Calendar className="w-3 h-3 text-purple-600" /> VISIT DATE & TIME <span className="text-rose-500">*</span>
                </label>
                <input
                  type="datetime-local"
                  value={visitDate}
                  onChange={(e) => setVisitDate(e.target.value)}
                  className="w-full bg-white border border-slate-300 rounded-xl p-2 text-xs text-slate-800 font-bold focus:border-purple-500 focus:outline-none"
                />
              </div>
            </div>

            {/* PROPERTY SEARCH & SELECTION SECTION */}
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <label className="block text-[10px] font-black text-slate-900 uppercase tracking-widest flex items-center gap-1">
                  <MapPin className="w-3.5 h-3.5 text-purple-600" /> SELECT VISITED PROPERTY / PROJECT ({selectedProperties.length} Selected) <span className="text-rose-500">*</span>
                </label>
                <button
                  type="button"
                  onClick={() => {
                    if (!isCustomMode && searchQuery.trim()) {
                      setCustomPropertyInput(searchQuery.trim());
                    }
                    setIsCustomMode(!isCustomMode);
                  }}
                  className="text-[10px] font-black text-purple-700 hover:text-purple-900 hover:underline cursor-pointer flex items-center gap-0.5"
                >
                  {isCustomMode ? '📋 Pick from List' : '➕ Type Custom Project'}
                </button>
              </div>

              {isCustomMode ? (
                <div className="flex gap-2 animate-in fade-in duration-150">
                  <input
                    type="text"
                    placeholder="Enter custom property name (e.g. Fia Aangan - Wing B)..."
                    value={customPropertyInput}
                    onChange={(e) => setCustomPropertyInput(e.target.value)}
                    className="flex-1 bg-white border border-purple-300 rounded-xl px-3 py-2 text-xs font-bold text-slate-900 focus:outline-none focus:border-purple-600"
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        handleAddCustomProperty(e);
                      }
                    }}
                  />
                  <button
                    type="button"
                    onClick={handleAddCustomProperty}
                    className="px-3.5 py-2 bg-purple-600 hover:bg-purple-700 text-white font-bold text-xs rounded-xl shadow-xs cursor-pointer shrink-0"
                  >
                    + Add Property
                  </button>
                </div>
              ) : (
                <div className="relative">
                  <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    placeholder="Search or type property name (press Enter to add)..."
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        if (searchQuery.trim()) {
                          const match = filteredProjects.find(p => p.toLowerCase() === searchQuery.trim().toLowerCase());
                          handleAddProjectByName(match || searchQuery.trim());
                        }
                      }
                    }}
                    className="w-full bg-slate-50 border border-slate-300 rounded-xl pl-9 pr-24 py-2.5 text-xs font-bold text-slate-900 focus:outline-none focus:border-purple-600 focus:bg-white"
                  />
                  {searchQuery.trim() && (
                    <div className="absolute right-2 top-1/2 -translate-y-1/2 flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => handleAddProjectByName(searchQuery)}
                        className="px-2.5 py-1 bg-purple-600 hover:bg-purple-700 text-white text-[10px] font-extrabold rounded-lg cursor-pointer shadow-2xs flex items-center gap-0.5"
                      >
                        <Plus className="w-3 h-3" /> Add
                      </button>
                      <button
                        type="button"
                        onClick={() => setSearchQuery('')}
                        className="text-slate-400 hover:text-slate-600 text-xs font-bold p-1 cursor-pointer"
                      >
                        ✕
                      </button>
                    </div>
                  )}
                </div>
              )}

              {/* Selected Properties Chips */}
              {selectedProperties.length > 0 && (
                <div className="flex flex-wrap gap-1.5 p-2 bg-purple-50 rounded-xl border border-purple-200">
                  <span className="text-[10px] font-bold text-purple-900 self-center mr-1">Visited:</span>
                  {selectedProperties.map(p => (
                    <span key={p} className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-purple-600 text-white font-extrabold text-[10px] shadow-2xs">
                      <Check className="w-3 h-3 text-emerald-300" /> {p}
                      <button type="button" onClick={() => toggleProperty(p)} className="ml-1 hover:text-rose-200 cursor-pointer font-bold">✕</button>
                    </span>
                  ))}
                </div>
              )}

              {/* Scrollable Project Cards List */}
              {!isCustomMode && (
                <div className="max-h-44 overflow-y-auto border border-slate-200 rounded-xl p-2 bg-slate-50 space-y-1 scrollbar-thin">
                  {searchQuery.trim() && !masterProjects.some(p => p.toLowerCase() === searchQuery.trim().toLowerCase()) && (
                    <div
                      onClick={() => handleAddProjectByName(searchQuery)}
                      className="p-2.5 rounded-xl border border-dashed border-purple-300 bg-purple-50/70 hover:bg-purple-100 text-purple-900 font-bold cursor-pointer flex items-center justify-between transition-colors mb-1"
                    >
                      <div className="flex items-center gap-2 truncate">
                        <Plus className="w-4 h-4 text-purple-600 shrink-0" />
                        <span className="text-xs truncate">Add custom: <strong>"{searchQuery.trim()}"</strong></span>
                      </div>
                      <span className="text-[10px] bg-purple-600 text-white px-2.5 py-1 rounded-lg font-black shrink-0 shadow-2xs">
                        + Add
                      </span>
                    </div>
                  )}

                  {filteredProjects.length === 0 ? (
                    <div className="p-4 text-center text-slate-600 text-xs space-y-2">
                      <p className="text-slate-500">No listed project found matching <strong>"{searchQuery}"</strong>.</p>
                      <button
                        type="button"
                        onClick={() => handleAddProjectByName(searchQuery)}
                        className="inline-flex items-center gap-1.5 px-4 py-2 bg-gradient-to-r from-purple-600 to-indigo-600 hover:from-purple-700 hover:to-indigo-700 text-white font-extrabold text-xs rounded-xl shadow-xs cursor-pointer transition-transform active:scale-95"
                      >
                        <Plus className="w-4 h-4" /> Add "{searchQuery.trim()}" as Visited Project
                      </button>
                    </div>
                  ) : (
                    filteredProjects.map(proj => {
                      const isSelected = selectedProperties.includes(proj);
                      return (
                        <div
                          key={proj}
                          onClick={() => toggleProperty(proj)}
                          className={`p-2 rounded-xl border transition-all cursor-pointer flex items-center justify-between ${
                            isSelected
                              ? 'bg-purple-600 text-white border-purple-600 shadow-xs font-bold'
                              : 'bg-white hover:bg-purple-50 border-slate-200 text-slate-800 font-semibold'
                          }`}
                        >
                          <div className="flex items-center gap-2 truncate pr-2">
                            <Building2 className={`w-3.5 h-3.5 shrink-0 ${isSelected ? 'text-purple-200' : 'text-purple-600'}`} />
                            <span className="text-xs truncate">{proj}</span>
                          </div>
                          {isSelected ? (
                            <span className="px-2 py-0.5 bg-white/20 text-white text-[10px] font-black rounded-md flex items-center gap-1 shrink-0">
                              <Check className="w-3 h-3 text-emerald-300" /> Visited
                            </span>
                          ) : (
                            <span className="text-[10px] text-slate-400 font-bold shrink-0">
                              + Select
                            </span>
                          )}
                        </div>
                      );
                    })
                  )}
                </div>
              )}
            </div>

            {/* CUSTOMER FEEDBACK & WALKTHROUGH NOTES */}
            <div>
              <label className="block text-[10px] font-black text-slate-900 uppercase tracking-widest mb-1 flex items-center gap-1">
                <FileText className="w-3.5 h-3.5 text-indigo-600" /> {isRevisit ? 'REVISIT REMARKS & FEEDBACK' : 'SITE VISIT REMARKS & FEEDBACK'} <span className="text-rose-600">*</span>
              </label>
              <textarea
                rows={2}
                required
                placeholder={isRevisit ? "Compulsory: Type remarks regarding customer revisit feedback, flat configuration preferences, or negotiation discussion..." : "Compulsory: Type remarks regarding customer feedback, flat configuration preferences, or budget discussion during the visit..."}
                value={feedbackNotes}
                onChange={(e) => {
                  setFeedbackNotes(e.target.value);
                  if (notesError && e.target.value.trim()) setNotesError('');
                }}
                className={`w-full bg-slate-50 border rounded-xl p-2.5 text-xs font-medium text-slate-900 focus:outline-none focus:bg-white ${
                  notesError ? 'border-rose-500 focus:border-rose-600 bg-rose-50/40' : 'border-slate-300 focus:border-purple-600'
                }`}
              />
              {notesError && (
                <p className="text-[11px] font-bold text-rose-600 mt-1">{notesError}</p>
              )}
            </div>

            {/* Privacy Ownership Callout */}
            <div className="bg-amber-50 p-2.5 rounded-xl border border-amber-200 flex items-center gap-2">
              <Lock className="w-4 h-4 text-amber-700 shrink-0" />
              <p className="text-[11px] text-amber-900 leading-snug">
                Lead ownership will be updated for <strong className="font-bold text-amber-950">{activeConductor?.name || 'Assigned Staff'}</strong> upon saving.
              </p>
            </div>

            {/* ACTION BUTTONS */}
            <div className="flex gap-2 justify-end pt-2 border-t border-slate-100">
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 text-slate-600 hover:bg-slate-100 rounded-xl font-bold transition-colors cursor-pointer text-xs"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={selectedProperties.length === 0 || isSaving}
                onClick={handleConfirmSave}
                className={`px-5 py-2.5 bg-gradient-to-r from-purple-600 via-indigo-600 to-teal-600 hover:from-purple-700 hover:to-teal-700 text-white font-black text-xs rounded-xl shadow-lg shadow-purple-600/20 cursor-pointer transition-all flex items-center gap-1.5 active:scale-95 ${
                  selectedProperties.length === 0 || isSaving ? 'opacity-50 cursor-not-allowed' : ''
                }`}
              >
                <CheckCircle2 className="w-4 h-4" />
                {isSaving ? 'Recording...' : (isRevisit ? `Record Revisit & Mark as ${displayStageLabel}` : `Record Visit & Mark as ${displayStageLabel}`)}
              </button>
            </div>
          </div>
        </motion.div>
      </div>
    </AnimatePresence>
  );

  return typeof document !== 'undefined' ? createPortal(modalContent, document.body) : modalContent;
}
