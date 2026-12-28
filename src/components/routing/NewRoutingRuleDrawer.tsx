import React, { useState, useEffect, useRef, useMemo } from 'react';
import { X, Info, ChevronDown, Check, Plus, Search, Clock, Users } from 'lucide-react';
import { LeadRoutingRule } from '../../leadRouting';
import { Lead, Staff } from '../../types';
import { formatDate } from '../../utils/formatUtils';
import { assignExistingLeadsForRouteRule } from '../../utils/routeLeadAssignmentUtils';

interface MultiSelectFieldProps {
  label: string;
  required?: boolean;
  infoTooltip?: string;
  placeholder: string;
  options: { value: string; label: string; sub?: string }[];
  selected: string[];
  onChange: (next: string[]) => void;
  allowCustom?: boolean;
}

function SellDoMultiSelectField({
  label,
  required,
  infoTooltip,
  placeholder,
  options,
  selected,
  onChange,
  allowCustom = false,
}: MultiSelectFieldProps) {
  const [isOpen, setIsOpen] = useState(false);
  const [query, setQuery] = useState('');
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setIsOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const filteredOptions = options.filter(
    o =>
      !query.trim() ||
      o.label.toLowerCase().includes(query.toLowerCase()) ||
      (o.sub && o.sub.toLowerCase().includes(query.toLowerCase()))
  );

  const toggleValue = (val: string) => {
    if (selected.includes(val)) {
      onChange(selected.filter(v => v !== val));
    } else {
      onChange([...selected, val]);
    }
    setQuery('');
  };

  const addCustomValue = () => {
    const trimmed = query.trim();
    if (!trimmed) return;
    if (!selected.includes(trimmed)) {
      onChange([...selected, trimmed]);
    }
    setQuery('');
  };

  const getOptionLabel = (val: string) => {
    return options.find(o => o.value === val)?.label || val;
  };

  return (
    <div ref={containerRef} className="relative">
      <div className="flex items-center gap-1.5 mb-1.5">
        <label className="text-[11px] font-bold uppercase tracking-wider text-slate-600">
          {label}
          {required && <span className="text-rose-500 ml-0.5">*</span>}
        </label>
        {infoTooltip && (
          <span title={infoTooltip} className="text-slate-400 hover:text-slate-600 cursor-help">
            <Info className="w-3.5 h-3.5" />
          </span>
        )}
      </div>

      {/* Input / Chips Box */}
      <div
        onClick={() => setIsOpen(true)}
        className={`min-h-[40px] px-3 py-1.5 bg-white border-b transition-colors cursor-text flex flex-wrap items-center gap-1.5 ${
          isOpen ? 'border-indigo-600' : 'border-slate-200 hover:border-slate-300'
        }`}
      >
        {selected.map(val => (
          <span
            key={val}
            className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-indigo-50 text-indigo-800 border border-indigo-200 text-xs font-semibold"
          >
            <span>{getOptionLabel(val)}</span>
            <button
              type="button"
              onClick={e => {
                e.stopPropagation();
                onChange(selected.filter(v => v !== val));
              }}
              className="text-indigo-500 hover:text-indigo-900 cursor-pointer"
            >
              <X className="w-3 h-3" />
            </button>
          </span>
        ))}

        <input
          type="text"
          value={query}
          onFocus={() => setIsOpen(true)}
          onChange={e => {
            setQuery(e.target.value);
            if (!isOpen) setIsOpen(true);
          }}
          onKeyDown={e => {
            if (e.key === 'Enter' && query.trim()) {
              e.preventDefault();
              if (filteredOptions.length > 0) {
                toggleValue(filteredOptions[0].value);
              } else if (allowCustom) {
                addCustomValue();
              }
            } else if (e.key === 'Backspace' && !query && selected.length > 0) {
              onChange(selected.slice(0, -1));
            }
          }}
          placeholder={selected.length === 0 ? placeholder : ''}
          className="flex-1 min-w-[110px] text-sm text-slate-800 placeholder-slate-400 bg-transparent focus:outline-none py-0.5"
        />

        <ChevronDown
          className={`w-4 h-4 text-slate-400 shrink-0 transition-transform ${isOpen ? 'rotate-180' : ''}`}
        />
      </div>

      {/* Dropdown Menu */}
      {isOpen && (
        <div className="absolute left-0 right-0 mt-1 bg-white border border-slate-200 rounded-xl shadow-lg z-30 max-h-52 overflow-y-auto py-1">
          {allowCustom && query.trim() && filteredOptions.length === 0 && (
            <button
              type="button"
              onClick={addCustomValue}
              className="w-full px-3 py-2 text-left text-xs font-bold text-indigo-700 hover:bg-indigo-50 flex items-center gap-1.5 border-b border-slate-100 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Add "{query.trim()}"</span>
            </button>
          )}

          {filteredOptions.length === 0 ? (
            <div className="px-3 py-2.5 text-xs text-slate-400 italic">
              {allowCustom ? 'Type and press Enter to add custom value' : 'No matching options'}
            </div>
          ) : (
            filteredOptions.map(opt => {
              const isSelected = selected.includes(opt.value);
              return (
                <button
                  key={opt.value}
                  type="button"
                  onClick={() => toggleValue(opt.value)}
                  className={`w-full px-3 py-2 text-left text-xs flex items-center justify-between gap-2 transition-colors cursor-pointer ${
                    isSelected ? 'bg-indigo-50/70 text-indigo-900 font-bold' : 'text-slate-700 hover:bg-slate-50 font-medium'
                  }`}
                >
                  <div className="min-w-0">
                    <div className="truncate">{opt.label}</div>
                    {opt.sub && <div className="text-[10px] text-slate-400 truncate">{opt.sub}</div>}
                  </div>
                  {isSelected && <Check className="w-3.5 h-3.5 text-indigo-600 shrink-0" />}
                </button>
              );
            })
          )}
        </div>
      )}
    </div>
  );
}

export interface NewRoutingRuleDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  onSave: (rule: LeadRoutingRule) => void;
  editingRule?: LeadRoutingRule | null;
  availableCampaigns: string[];
  availableProjects: string[];
  availableSources: { id: string; name: string }[];
  availableSubSources: string[];
  availableLocations: string[];
  eligibleStaff: Staff[];
  leads?: Lead[];
}

const DEFAULT_MEDIUM_TYPES = ['CPC', 'Social', 'Portal', 'Organic', 'Referral', 'Direct', 'WhatsApp', 'Email', 'SMS', 'Offline'];

export default function NewRoutingRuleDrawer({
  isOpen,
  onClose,
  onSave,
  editingRule,
  availableCampaigns,
  availableProjects,
  availableSources,
  availableSubSources,
  availableLocations,
  eligibleStaff,
  leads = [],
}: NewRoutingRuleDrawerProps) {
  const [name, setName] = useState('');
  const [campaigns, setCampaigns] = useState<string[]>([]);
  const [projects, setProjects] = useState<string[]>([]);
  const [sources, setSources] = useState<string[]>([]);
  const [subSources, setSubSources] = useState<string[]>([]);
  const [mediumTypes, setMediumTypes] = useState<string[]>([]);
  const [mediumValues, setMediumValues] = useState<string[]>([]);
  const [locations, setLocations] = useState<string[]>([]);
  const [salesStaffIds, setSalesStaffIds] = useState<string[]>([]);
  const [intervalMinutes, setIntervalMinutes] = useState<number>(60);
  const [allowStickiness, setAllowStickiness] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  const matchingExistingPreview = useMemo(() => {
    if (!isOpen || projects.length === 0 || salesStaffIds.length === 0 || !leads.length) {
      return null;
    }
    const selectedStaffObjects = salesStaffIds
      .map(id => eligibleStaff.find(s => s.id === id))
      .filter((s): s is Staff => Boolean(s));
    if (selectedStaffObjects.length === 0) return null;

    const previewRule: LeadRoutingRule = {
      id: editingRule?.id || 'route_rule_preview',
      routeName: name.trim() || 'New Route',
      campaigns,
      campaignOrProject: campaigns.length > 0 ? campaigns.join(', ') : 'All Campaigns',
      projectNames: projects,
      projectName: projects[0],
      leadSources: sources,
      leadSource: sources.length > 0 ? sources[0] : 'All Sources',
      subSources,
      mediumTypes,
      mediumValues,
      locations,
      location: locations.length > 0 ? locations.join(', ') : 'All',
      allowStickiness,
      assignedStaffId: salesStaffIds[0],
      assignedStaffName: selectedStaffObjects.map(s => s.name).join(', '),
      assignedStaffIds: salesStaffIds,
      assignedStaffNames: selectedStaffObjects.map(s => s.name),
      intervalMinutes,
      status: 'Active',
    };

    return assignExistingLeadsForRouteRule({
      leads,
      rule: previewRule,
      allStaff: eligibleStaff,
    });
  }, [
    isOpen,
    editingRule?.id,
    name,
    campaigns,
    projects,
    sources,
    subSources,
    mediumTypes,
    mediumValues,
    locations,
    salesStaffIds,
    intervalMinutes,
    allowStickiness,
    leads,
    eligibleStaff,
  ]);

  useEffect(() => {
    if (!isOpen) return;
    setErrorMsg('');
    if (editingRule) {
      setName(editingRule.routeName || '');
      setCampaigns(
        editingRule.campaigns && editingRule.campaigns.length > 0
          ? editingRule.campaigns
          : editingRule.campaignOrProject && !editingRule.campaignOrProject.toLowerCase().includes('all')
            ? [editingRule.campaignOrProject]
            : []
      );
      setProjects(
        editingRule.projectNames && editingRule.projectNames.length > 0
          ? editingRule.projectNames
          : editingRule.projectName && !editingRule.projectName.toLowerCase().includes('all')
            ? [editingRule.projectName]
            : []
      );
      setSources(
        editingRule.leadSources && editingRule.leadSources.length > 0
          ? editingRule.leadSources
          : editingRule.leadSource && !editingRule.leadSource.toLowerCase().includes('all')
            ? [editingRule.leadSource]
            : []
      );
      setSubSources(editingRule.subSources || []);
      setMediumTypes(editingRule.mediumTypes || []);
      setMediumValues(editingRule.mediumValues || []);
      setLocations(
        editingRule.locations && editingRule.locations.length > 0
          ? editingRule.locations
          : editingRule.location && editingRule.location !== 'All'
            ? [editingRule.location]
            : []
      );
      setSalesStaffIds(
        editingRule.assignedStaffIds && editingRule.assignedStaffIds.length > 0
          ? editingRule.assignedStaffIds
          : editingRule.assignedStaffId
            ? [editingRule.assignedStaffId]
            : []
      );
      setAllowStickiness(Boolean(editingRule.allowStickiness));
      setIntervalMinutes(
        typeof editingRule.intervalMinutes === 'number' && editingRule.intervalMinutes >= 0
          ? editingRule.intervalMinutes
          : 60
      );
    } else {
      setName('');
      setCampaigns([]);
      setProjects([]);
      setSources([]);
      setSubSources([]);
      setMediumTypes([]);
      setMediumValues([]);
      setLocations([]);
      setSalesStaffIds([]);
      setIntervalMinutes(60);
      setAllowStickiness(false);
    }
  }, [isOpen, editingRule]);

  if (!isOpen) return null;

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) {
      setErrorMsg('Please enter a Rule Name.');
      return;
    }
    if (salesStaffIds.length === 0) {
      setErrorMsg('Please select at least one Sales executive.');
      return;
    }

    const selectedStaffObjects = salesStaffIds
      .map(id => eligibleStaff.find(s => s.id === id))
      .filter((s): s is Staff => Boolean(s));
    const staffNames = selectedStaffObjects.map(s => s.name);
    const primaryStaffId = salesStaffIds[0];
    const formattedStaffNames = staffNames.join(', ');

    const now = Date.now();
    const rule: LeadRoutingRule = {
      id: editingRule?.id || `route_rule_${now}`,
      routeName: name.trim(),
      campaigns,
      campaignOrProject: campaigns.length > 0 ? campaigns.join(', ') : 'All Campaigns',
      projectNames: projects,
      projectName: projects.length > 0 ? projects[0] : 'All Projects',
      leadSources: sources,
      leadSource: sources.length > 0 ? sources[0] : 'All Sources',
      subSources,
      mediumTypes,
      mediumValues,
      locations,
      location: locations.length > 0 ? locations.join(', ') : 'All',
      allowStickiness,
      assignedStaffId: primaryStaffId,
      assignedStaffName: formattedStaffNames,
      assignedStaffIds: salesStaffIds,
      assignedStaffNames: staffNames,
      intervalMinutes,
      status: editingRule?.status || 'Active',
      createdAt: editingRule?.createdAt || formatDate(new Date(now)),
      updatedAt: now,
    };

    onSave(rule);
    onClose();
  };

  return (
    <div className="fixed inset-0 z-[120] flex justify-end">
      {/* Backdrop */}
      <div
        className="fixed inset-0 bg-slate-900/40 backdrop-blur-[1px] transition-opacity"
        onClick={onClose}
      />

      {/* Slide-Over Panel (Sell.Do Style) */}
      <form
        onSubmit={handleSave}
        className="relative z-10 w-full max-w-2xl bg-white h-full shadow-2xl flex flex-col animate-in slide-in-from-right duration-200"
      >
        {/* Header */}
        <div className="px-7 py-5 border-b border-slate-100 flex items-center justify-between shrink-0">
          <h2 className="text-xl font-semibold text-slate-800">
            {editingRule ? 'Edit Routing Rule' : 'New Routing Rule'}
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Form Body */}
        <div className="flex-1 overflow-y-auto px-7 py-6 space-y-6">
          {/* NAME * */}
          <div>
            <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-600 mb-1.5">
              NAME<span className="text-rose-500 ml-0.5">*</span>
            </label>
            <input
              type="text"
              value={name}
              onChange={e => setName(e.target.value)}
              placeholder="Name"
              className="w-full px-3 py-2 text-sm text-slate-800 placeholder-slate-400 bg-white border-b border-slate-200 focus:border-indigo-600 focus:outline-none transition-colors"
            />
          </div>

          {/* CAMPAIGN(S) */}
          <SellDoMultiSelectField
            label="CAMPAIGN(S)"
            placeholder="Campaign"
            options={availableCampaigns.map(c => ({ value: c, label: c }))}
            selected={campaigns}
            onChange={setCampaigns}
            allowCustom
          />

          {/* PROJECT(S) */}
          <SellDoMultiSelectField
            label="PROJECT(S)"
            placeholder="Projects"
            options={availableProjects.map(p => ({ value: p, label: p }))}
            selected={projects}
            onChange={setProjects}
          />

          {/* SOURCE(S) */}
          <SellDoMultiSelectField
            label="SOURCE(S)"
            placeholder="Sources"
            options={availableSources.map(s => ({ value: s.id, label: s.name }))}
            selected={sources}
            onChange={setSources}
            allowCustom
          />

          {/* SUB SOURCE(S) */}
          <SellDoMultiSelectField
            label="SUB SOURCE(S)"
            infoTooltip="Match specific sub-sources (e.g. Facebook Form Name, Portal Listing ID, Partner Name)"
            placeholder="Sub Sources"
            options={availableSubSources.map(s => ({ value: s, label: s }))}
            selected={subSources}
            onChange={setSubSources}
            allowCustom
          />

          {/* MEDIUM TYPE(S) */}
          <SellDoMultiSelectField
            label="MEDIUM TYPE(S)"
            placeholder="Medium Types"
            options={DEFAULT_MEDIUM_TYPES.map(m => ({ value: m, label: m }))}
            selected={mediumTypes}
            onChange={setMediumTypes}
            allowCustom
          />

          {/* MEDIUM VALUE(S) */}
          <SellDoMultiSelectField
            label="MEDIUM VALUE(S)"
            placeholder="Medium Values"
            options={[]}
            selected={mediumValues}
            onChange={setMediumValues}
            allowCustom
          />

          {/* LOCATION(S) */}
          <SellDoMultiSelectField
            label="LOCATION(S)"
            placeholder="Locations"
            options={availableLocations.map(l => ({ value: l, label: l }))}
            selected={locations}
            onChange={setLocations}
            allowCustom
          />

          {/* SALES * */}
          <SellDoMultiSelectField
            label="SALES (SELECT IN SERIES ORDER)"
            required
            placeholder="Select employees in transfer order..."
            options={eligibleStaff.map(s => ({
              value: s.id,
              label: s.name,
              sub: `${s.designation || s.role}${s.location ? ` · ${s.location}` : ''}`,
            }))}
            selected={salesStaffIds}
            onChange={setSalesStaffIds}
          />

          {/* LEAD TRANSFER DURATION (SERIES ROTATION) */}
          <div className="pt-1 space-y-2.5 bg-indigo-50/50 border border-indigo-100 rounded-xl p-3.5">
            <div className="flex items-center justify-between gap-2">
              <label className="text-[11px] font-bold uppercase tracking-wider text-indigo-900 flex items-center gap-1.5">
                <Clock className="w-3.5 h-3.5 text-indigo-600" />
                <span>Lead Transfer Duration</span>
              </label>
              <span className="text-[10px] font-bold text-indigo-600 bg-white px-2 py-0.5 rounded-full border border-indigo-200">
                {intervalMinutes === 60 ? '1 Hour Gap' : intervalMinutes === 0 ? 'Instant / No Gap' : `${intervalMinutes} Mins Gap`}
              </span>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 gap-1.5">
              {[
                { label: '1 Hour Gap', mins: 60 },
                { label: '30 Mins Gap', mins: 30 },
                { label: '2 Hours Gap', mins: 120 },
                { label: '4 Hours Gap', mins: 240 },
                { label: 'No Gap (Instant)', mins: 0 },
              ].map(opt => (
                <button
                  key={opt.mins}
                  type="button"
                  onClick={() => setIntervalMinutes(opt.mins)}
                  className={`px-2.5 py-1.5 rounded-lg text-[11px] font-bold border transition-all cursor-pointer ${
                    intervalMinutes === opt.mins
                      ? 'bg-indigo-600 text-white border-indigo-600 shadow-2xs'
                      : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>

            {salesStaffIds.length > 0 && intervalMinutes > 0 && (
              <div className="text-[11px] text-slate-600 bg-white/80 rounded-lg px-2.5 py-2 border border-indigo-100 space-y-1">
                <div className="font-bold text-indigo-900">
                  Series Rotation ({intervalMinutes === 60 ? '1 hour' : `${intervalMinutes} min`} gap per step):
                </div>
                <div className="flex flex-wrap items-center gap-1">
                  {salesStaffIds.map((id, idx) => {
                    const st = eligibleStaff.find(s => s.id === id);
                    if (!st) return null;
                    return (
                      <React.Fragment key={id}>
                        <span className="px-1.5 py-0.5 rounded bg-indigo-50 text-indigo-800 font-semibold border border-indigo-200">
                          {idx + 1}. {st.name}
                        </span>
                        {idx < salesStaffIds.length - 1 && (
                          <span className="text-[10px] font-bold text-slate-400">
                            → ({intervalMinutes === 60 ? '1h' : `${intervalMinutes}m`}) →
                          </span>
                        )}
                      </React.Fragment>
                    );
                  })}
                </div>
              </div>
            )}
          </div>

          {/* STICKINESS */}
          <div className="pt-1">
            <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-600 mb-2">
              STICKINESS
            </label>
            <label className="inline-flex items-center gap-2.5 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={allowStickiness}
                onChange={e => setAllowStickiness(e.target.checked)}
                className="w-4 h-4 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500 cursor-pointer"
              />
              <span className="text-sm text-slate-700 font-medium">Allows Stickiness on Rule</span>
              <span
                title="When enabled, repeat/re-engaged enquiries from an existing lead's phone number will stick to their previously assigned sales executive."
                className="text-slate-400 hover:text-slate-600"
              >
                <Info className="w-3.5 h-3.5" />
              </span>
            </label>
          </div>

          {matchingExistingPreview && (
            <div className="rounded-xl border border-emerald-200 bg-emerald-50/80 p-3.5 text-xs text-emerald-950 flex items-start gap-2.5">
              <Users className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
              <div className="space-y-0.5">
                <p className="font-bold">
                  {matchingExistingPreview.matchedLeads.length > 0
                    ? `${matchingExistingPreview.matchedLeads.length} existing CRM lead(s) found for ${matchingExistingPreview.projectNames.join(', ')}`
                    : `No existing CRM leads currently in ${matchingExistingPreview.projectNames.join(', ')}`}
                </p>
                <p className="text-[11px] text-emerald-800">
                  {matchingExistingPreview.matchedLeads.length > 0
                    ? `Saving this route will automatically assign ${matchingExistingPreview.updatedLeads.length} lead(s) to ${matchingExistingPreview.staffNames.join(', ')} without creating duplicates or overwriting existing lead history.`
                    : `All future incoming leads for ${matchingExistingPreview.projectNames.join(', ')} will automatically route to ${matchingExistingPreview.staffNames.join(', ')}.`}
                </p>
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="px-7 py-4 border-t border-slate-100 bg-white space-y-2.5 shrink-0">
          {errorMsg && (
            <div className="px-3.5 py-2 rounded-lg bg-rose-50 border border-rose-200 text-xs font-bold text-rose-700">
              {errorMsg}
            </div>
          )}
          <div className="flex items-center justify-end gap-3">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-50 text-sm font-semibold cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-6 py-2 rounded-lg bg-[#4338CA] hover:bg-[#3730A3] text-white text-sm font-semibold shadow-sm transition-colors cursor-pointer"
            >
              Save
            </button>
          </div>
        </div>
      </form>
    </div>
  );
}
