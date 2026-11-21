import React, { useState, useMemo, useEffect } from 'react';
import {
  Filter, Sliders, CheckCircle2, AlertCircle, ArrowUp, ArrowDown, Plus, Trash2, X,
  Users, Building2, Sparkles, Share2, Eye, RefreshCw, GitBranch, Clock, ChevronRight,
  Check, Search, Info, Shield, Layers, HelpCircle, ArrowRight, UserCheck, Flame, Zap,
  Megaphone, Globe, MessageSquare, MapPin, Radio, CheckSquare, Square
} from 'lucide-react';
import { Lead, Staff, LeadLog } from '../../types';
import { LeadRoutingRule, isAdminStaff, isActualBranchHead, getStoredRoutingRules, saveStoredRoutingRules } from '../../leadRouting';
import { getStoredMasterProjects, getProjectLocation } from '../../projectsData';
import { formatDate } from '../../utils/formatUtils';
import { syncAllLeadsToFirebase } from '../../firebaseSync';

/**
 * Persists selected projects and sources into the authoritative CRM routing engine
 * so that any future incoming lead matching these criteria will automatically route
 * to the selected employees in round-robin or sequential order.
 */
export function saveRouteTransferAsPersistentRoutingRules({
  sources,
  projects,
  staffIds,
  allStaff,
  intervalMinutes,
  currentUser
}: {
  sources: string[];
  projects: string[];
  staffIds: string[];
  allStaff: Staff[];
  intervalMinutes: number;
  currentUser?: Staff;
}): LeadRoutingRule[] {
  const existingRules = getStoredRoutingRules();
  const targetStaffObjects = allStaff.filter(s => staffIds.includes(s.id));
  const validStaffList = targetStaffObjects.length > 0 ? targetStaffObjects : [allStaff[0]];
  const targetStaffIds = validStaffList.map(s => s.id);
  const targetStaffNames = validStaffList.map(s => s.name);
  const primaryId = targetStaffIds[0] || 'emp_1';
  const formattedNames = targetStaffNames.join(', ');

  const effectiveProjects = (!projects || projects.length === 0 || projects.includes('all'))
    ? ['All Projects (Wildcard)']
    : projects;

  const effectiveSources = (!sources || sources.length === 0 || sources.includes('all'))
    ? ['All Lead Sources (Wildcard)']
    : sources;

  const newRules: LeadRoutingRule[] = [];
  const baseTime = Date.now();

  effectiveProjects.forEach((proj, pIdx) => {
    effectiveSources.forEach((src, sIdx) => {
      const is99 = src.toLowerCase().includes('99acres');
      const isMeta = src.toLowerCase().includes('meta') || src.toLowerCase().includes('facebook');

      const effectiveCampaign = is99
        ? 'Direct 99acres Webhook'
        : isMeta
          ? (proj.includes('Wildcard') ? 'All Active Facebook Campaigns (Wildcard)' : `Meta Ads — ${proj}`)
          : (proj.includes('Wildcard') ? `${src} (All Campaigns)` : `${src} — ${proj}`);

      const ruleName = `[Route Transfer] ${proj.replace(' (Wildcard)', '')} (${src.replace(' (Wildcard)', '')})`;
      const derivedLocation = proj.includes('Wildcard') ? 'All' : (getProjectLocation(proj) || 'All');

      const rule: LeadRoutingRule = {
        id: `route_transfer_${baseTime}_${pIdx}_${sIdx}`,
        routeName: ruleName,
        projectName: proj,
        projectNames: effectiveProjects,
        campaignOrProject: effectiveCampaign,
        leadSource: src,
        leadSources: effectiveSources,
        location: derivedLocation,
        assignedStaffId: primaryId,
        assignedStaffName: formattedNames,
        assignedStaffIds: targetStaffIds,
        assignedStaffNames: targetStaffNames,
        intervalMinutes: intervalMinutes > 0 ? intervalMinutes : 60,
        status: 'Active',
        createdAt: formatDate(new Date(baseTime)),
        updatedAt: baseTime + (pIdx * 10) + sIdx
      };

      newRules.push(rule);
    });
  });

  // Filter out any previous older duplicate route transfer rules for the exact same project & source
  const existingFiltered = existingRules.filter(er => {
    const isDup = newRules.some(nr => 
      nr.projectName?.toLowerCase() === (er.projectName || '').toLowerCase() &&
      nr.leadSource?.toLowerCase() === (er.leadSource || '').toLowerCase()
    );
    return !isDup;
  });

  const updatedRules = [...newRules, ...existingFiltered];
  saveStoredRoutingRules(updatedRules);
  return newRules;
}

export type MatchingCriterion = 'Campaign' | 'Project' | 'Source';

export interface MatchingPriorityRow {
  id: string;
  priorityNumber: number;
  criteria: MatchingCriterion[];
}

export const DEFAULT_MATCHING_PRIORITIES: MatchingPriorityRow[] = [
  { id: 'p_1', priorityNumber: 1, criteria: ['Campaign', 'Project', 'Source'] },
  { id: 'p_2', priorityNumber: 2, criteria: ['Project', 'Source'] },
  { id: 'p_3', priorityNumber: 3, criteria: ['Project'] }
];

export interface LeadSourceDefinition {
  id: string;
  name: string;
  subtitle: string;
  category: 'Portal' | 'Ad Platform' | 'Direct' | 'Offline' | 'Referral';
  badgeColor: string;
  badgeBg: string;
  badgeBorder: string;
  aliases: string[];
}

export const KNOWN_LEAD_SOURCES: LeadSourceDefinition[] = [
  {
    id: '99acres',
    name: '99acres Portal',
    subtitle: 'Direct webhook & portal inquirer leads',
    category: 'Portal',
    badgeColor: 'text-emerald-800',
    badgeBg: 'bg-emerald-50',
    badgeBorder: 'border-emerald-300',
    aliases: ['99acres', '99 acres', '99', '99s']
  },
  {
    id: 'Meta Ads',
    name: 'Meta Ads (Facebook & Instagram)',
    subtitle: 'Facebook lead generation & Instagram forms',
    category: 'Ad Platform',
    badgeColor: 'text-blue-800',
    badgeBg: 'bg-blue-50',
    badgeBorder: 'border-blue-300',
    aliases: ['meta', 'facebook', 'instagram', 'meta ads', 'facebook ads', 'instagram ads', 'fb', 'insta']
  },
  {
    id: 'Housing.com',
    name: 'Housing.com',
    subtitle: 'Housing verified real estate buyer leads',
    category: 'Portal',
    badgeColor: 'text-indigo-800',
    badgeBg: 'bg-indigo-50',
    badgeBorder: 'border-indigo-300',
    aliases: ['housing', 'housing.com', 'housing campaigns']
  },
  {
    id: 'MagicBricks',
    name: 'MagicBricks',
    subtitle: 'Magicbricks portal inquiries & buyer leads',
    category: 'Portal',
    badgeColor: 'text-amber-800',
    badgeBg: 'bg-amber-50',
    badgeBorder: 'border-amber-300',
    aliases: ['magicbrick', 'magicbricks', 'magic bricks', 'magicbricks portal']
  },
  {
    id: 'Google Ads',
    name: 'Google Ads',
    subtitle: 'Google Search, Display & Performance Max',
    category: 'Ad Platform',
    badgeColor: 'text-cyan-800',
    badgeBg: 'bg-cyan-50',
    badgeBorder: 'border-cyan-300',
    aliases: ['google', 'google ads', 'google search ads']
  },
  {
    id: 'WhatsApp Campaign',
    name: 'WhatsApp Campaign',
    subtitle: 'Direct inbound WhatsApp inquiries & broadcasts',
    category: 'Direct',
    badgeColor: 'text-teal-800',
    badgeBg: 'bg-teal-50',
    badgeBorder: 'border-teal-300',
    aliases: ['whatsapp', 'whatsapp campaign']
  },
  {
    id: 'Website Organic',
    name: 'Website Organic',
    subtitle: 'Direct website landing page & organic search',
    category: 'Direct',
    badgeColor: 'text-purple-800',
    badgeBg: 'bg-purple-50',
    badgeBorder: 'border-purple-300',
    aliases: ['website', 'organic', 'web', 'website organic', 'organic search']
  },
  {
    id: 'Walk-in Form',
    name: 'Walk-in / Offline',
    subtitle: 'Direct site office visits & walk-in forms',
    category: 'Offline',
    badgeColor: 'text-slate-800',
    badgeBg: 'bg-slate-50',
    badgeBorder: 'border-slate-300',
    aliases: ['walk-in', 'walkin', 'site walk-in', 'walk-in form', 'offline']
  },
  {
    id: 'Channel Partner',
    name: 'Channel Partner (CP)',
    subtitle: 'Brokers, CP networks & referral agents',
    category: 'Referral',
    badgeColor: 'text-orange-800',
    badgeBg: 'bg-orange-50',
    badgeBorder: 'border-orange-300',
    aliases: ['channel partner', 'cp', 'channel', 'partner', 'referral', 'customer referral']
  }
];

export function matchLeadToSourceId(rawSource?: string): string {
  if (!rawSource) return 'Other';
  const clean = rawSource.toLowerCase().trim();
  for (const def of KNOWN_LEAD_SOURCES) {
    if (def.aliases.some(a => clean.includes(a) || a.includes(clean))) {
      return def.id;
    }
  }
  return rawSource;
}

export function matchesSourceKey(leadSourceRaw: string | undefined, selectedSourceKey: string): boolean {
  if (!leadSourceRaw) return false;
  const ls = leadSourceRaw.toLowerCase().trim();
  const sk = selectedSourceKey.toLowerCase().trim();

  if (sk === '99acres') {
    return ls.includes('99acres') || ls.includes('99 acres') || ls.includes('99s');
  }
  if (sk === 'meta ads' || sk === 'facebook' || sk === 'instagram') {
    return ls.includes('meta') || ls.includes('facebook') || ls.includes('fb') || ls.includes('instagram') || ls.includes('insta');
  }
  if (sk === 'housing.com' || sk === 'housing') {
    return ls.includes('housing');
  }
  if (sk === 'magicbricks' || sk === 'magic bricks') {
    return ls.includes('magicbrick') || ls.includes('magic brick');
  }
  if (sk === 'google ads' || sk === 'google') {
    return ls.includes('google');
  }
  if (sk === 'whatsapp campaign' || sk === 'whatsapp') {
    return ls.includes('whatsapp');
  }
  if (sk === 'website organic' || sk === 'organic') {
    return ls.includes('website') || ls.includes('organic') || ls.includes('web');
  }
  if (sk === 'walk-in' || sk === 'walk-in form') {
    return ls.includes('walk-in') || ls.includes('walkin') || ls.includes('site');
  }
  if (sk === 'channel partner') {
    return ls.includes('channel') || ls.includes('partner') || ls.includes('cp');
  }
  return ls === sk || ls.includes(sk) || sk.includes(ls);
}

const STORAGE_KEY_PRIORITIES = 'growmore_matching_priorities_v1';
const STORAGE_KEY_SOURCES = 'growmore_matching_sources_v1';
const STORAGE_KEY_PROJECTS = 'growmore_matching_projects_v1';
const STORAGE_KEY_STAFF = 'growmore_matching_staff_v1';
const STORAGE_KEY_INTERVAL = 'growmore_matching_interval_v1';
const STORAGE_KEY_SCOPE = 'growmore_matching_scope_v1';

export interface RouteTransferMatchingPriorityProps {
  currentUser?: Staff;
  leads: Lead[];
  routingRules: LeadRoutingRule[];
  allStaff: Staff[];
  onBatchUpdateLeads?: (leads: Lead[]) => void;
  onNavigateTab?: (tab: string) => void;
  showToast: (msg: string) => void;
}

export interface MatchedLeadItem {
  lead: Lead;
  priorityNumber: number;
  matchedCriteria: MatchingCriterion[];
  matchedRuleName?: string;
  matchedProject?: string;
  matchedCampaign?: string;
  matchedSource?: string;
}

export default function RouteTransferMatchingPriority({
  currentUser,
  leads = [],
  routingRules = [],
  allStaff = [],
  onBatchUpdateLeads,
  onNavigateTab,
  showToast
}: RouteTransferMatchingPriorityProps) {
  // Stepper state: 1: Priority, 2: Rules, 3: Projects, 4: Employees, 5: Review & Transfer
  const [currentStep, setCurrentStep] = useState<number>(1);

  // ── Step 1: Matching Priorities State ─────────────────────────────────────
  const [priorities, setPriorities] = useState<MatchingPriorityRow[]>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY_PRIORITIES);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed) && parsed.length > 0) {
          return parsed.map((p, idx) => ({
            id: p.id || `p_${Date.now()}_${idx}`,
            priorityNumber: idx + 1,
            criteria: Array.isArray(p.criteria) ? p.criteria : ['Project']
          }));
        }
      }
    } catch (e) {
      console.error('Failed to load saved matching priorities', e);
    }
    return DEFAULT_MATCHING_PRIORITIES;
  });

  const [newRowCriteria, setNewRowCriteria] = useState<MatchingCriterion[]>(['Campaign', 'Project', 'Source']);

  // ── Step 2: Selected Sources & Routing Rules ──────────────────────────────
  const [selectedSources, setSelectedSources] = useState<string[]>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY_SOURCES);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed) && parsed.length > 0) return parsed;
      }
    } catch {}
    // Default: All known sources active
    return KNOWN_LEAD_SOURCES.map(s => s.id);
  });
  const [step2SubTab, setStep2SubTab] = useState<'sources' | 'rules'>('sources');
  const [sourceSearchQuery, setSourceSearchQuery] = useState('');

  const [selectedRuleIds, setSelectedRuleIds] = useState<string[]>(() => {
    return routingRules.filter(r => r.status === 'Active').map(r => r.id);
  });
  const [ruleSearchQuery, setRuleSearchQuery] = useState('');

  // Dynamic source counts derived from actual database leads
  const allAvailableSources = useMemo(() => {
    const counts: Record<string, number> = {};
    KNOWN_LEAD_SOURCES.forEach(s => { counts[s.id] = 0; });

    leads.forEach(l => {
      const raw = (l.source || (l as any).leadSource || '').trim();
      const matchedId = matchLeadToSourceId(raw);
      counts[matchedId] = (counts[matchedId] || 0) + 1;
    });

    const list = KNOWN_LEAD_SOURCES.map(s => ({
      ...s,
      count: counts[s.id] || 0
    }));

    // Add any unknown sources found in database
    Object.keys(counts).forEach(k => {
      if (!KNOWN_LEAD_SOURCES.some(s => s.id === k) && k !== 'Other' && counts[k] > 0) {
        list.push({
          id: k,
          name: k,
          subtitle: 'CRM Database Source',
          category: 'Direct' as const,
          badgeColor: 'text-slate-800',
          badgeBg: 'bg-slate-50',
          badgeBorder: 'border-slate-300',
          aliases: [k.toLowerCase()],
          count: counts[k]
        });
      }
    });

    return list;
  }, [leads]);

  // ── Step 3: Selected Real Estate Projects ──────────────────────────────────
  const masterProjects = useMemo(() => getStoredMasterProjects(), []);
  const [selectedProjects, setSelectedProjects] = useState<string[]>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY_PROJECTS);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed) && parsed.length > 0) return parsed;
      }
    } catch {}
    return masterProjects.slice(0, 10);
  });
  const [projectSearchQuery, setProjectSearchQuery] = useState('');

  // ── Step 4: Selected Target Employees ──────────────────────────────────────
  const eligibleStaff = useMemo(() => {
    return allStaff.filter(s => !isAdminStaff(s));
  }, [allStaff]);

  const [selectedStaffIds, setSelectedStaffIds] = useState<string[]>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY_STAFF);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed) && parsed.length > 0) return parsed;
      }
    } catch {}
    return eligibleStaff.length > 0 ? [eligibleStaff[0].id] : [];
  });
  const [staffSearchQuery, setStaffSearchQuery] = useState('');

  const [intervalMinutes, setIntervalMinutes] = useState<number>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY_INTERVAL);
      if (saved !== null) {
        const parsed = Number(saved);
        if (!isNaN(parsed)) return parsed;
      }
    } catch {}
    return 1; // Default 1 min gap
  });
  const [distributionMode, setDistributionMode] = useState<'round-robin' | 'instant'>('round-robin');

  // ── Transfer Scope Options (Auto-persisted) ────────────────────────────────
  const [transferScope, setTransferScope] = useState<'unassigned' | 'all' | 'uncontacted'>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY_SCOPE);
      if (saved === 'unassigned' || saved === 'all' || saved === 'uncontacted') return saved;
    } catch {}
    return 'all'; // Default to 'all' so matching leads are always visible immediately
  });
  const [previewFilterPriority, setPreviewFilterPriority] = useState<number | 'all'>('all');
  const [previewSearchQuery, setPreviewSearchQuery] = useState('');

  // Execution state
  const [isExecuting, setIsExecuting] = useState(false);
  const [transferSuccessCount, setTransferSuccessCount] = useState<number | null>(null);

  // ── Reactive Auto-Persistence: Keeps state preserved across reloads & sessions ──
  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY_PRIORITIES, JSON.stringify(priorities));
    } catch {}
  }, [priorities]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY_SOURCES, JSON.stringify(selectedSources));
    } catch {}
  }, [selectedSources]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY_PROJECTS, JSON.stringify(selectedProjects));
    } catch {}
  }, [selectedProjects]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY_STAFF, JSON.stringify(selectedStaffIds));
    } catch {}
  }, [selectedStaffIds]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY_INTERVAL, String(intervalMinutes));
    } catch {}
  }, [intervalMinutes]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY_SCOPE, transferScope);
    } catch {}
  }, [transferScope]);

  // Save priorities & selected sources to localStorage and persist active routing rule
  const handleSavePriorities = () => {
    try {
      localStorage.setItem(STORAGE_KEY_PRIORITIES, JSON.stringify(priorities));
      localStorage.setItem(STORAGE_KEY_SOURCES, JSON.stringify(selectedSources));
      localStorage.setItem(STORAGE_KEY_PROJECTS, JSON.stringify(selectedProjects));
      localStorage.setItem(STORAGE_KEY_STAFF, JSON.stringify(selectedStaffIds));
      localStorage.setItem(STORAGE_KEY_INTERVAL, String(intervalMinutes));
      localStorage.setItem(STORAGE_KEY_SCOPE, transferScope);

      if (selectedStaffIds.length > 0) {
        saveRouteTransferAsPersistentRoutingRules({
          sources: selectedSources,
          projects: selectedProjects,
          staffIds: selectedStaffIds,
          allStaff,
          intervalMinutes,
          currentUser
        });
      }

      showToast('✅ Route transfer settings & active routing rules saved and synchronized successfully!');
    } catch (e) {
      showToast('❌ Failed to save priorities to local storage');
    }
  };

  // Reset to standard Sell.Do defaults
  const handleResetDefaults = () => {
    setPriorities(DEFAULT_MATCHING_PRIORITIES);
    setSelectedSources(KNOWN_LEAD_SOURCES.map(s => s.id));
    setSelectedProjects(masterProjects.slice(0, 10));
    setIntervalMinutes(1);
    setTransferScope('all');
    try {
      localStorage.setItem(STORAGE_KEY_PRIORITIES, JSON.stringify(DEFAULT_MATCHING_PRIORITIES));
      localStorage.setItem(STORAGE_KEY_SOURCES, JSON.stringify(KNOWN_LEAD_SOURCES.map(s => s.id)));
      localStorage.setItem(STORAGE_KEY_PROJECTS, JSON.stringify(masterProjects.slice(0, 10)));
      localStorage.setItem(STORAGE_KEY_INTERVAL, '1');
      localStorage.setItem(STORAGE_KEY_SCOPE, 'all');
    } catch {}
    showToast('🔄 Route Transfer settings reset to standard Sell.Do defaults!');
  };

  // Add new Priority row (max 5)
  const handleAddPriority = () => {
    if (priorities.length >= 5) {
      showToast('Maximum 5 routing priorities allowed');
      return;
    }
    const newCriteria: MatchingCriterion[] = newRowCriteria.length > 0 ? [...newRowCriteria] : ['Project', 'Source'];
    const newRow: MatchingPriorityRow = {
      id: `p_${Date.now()}_${priorities.length + 1}`,
      priorityNumber: priorities.length + 1,
      criteria: newCriteria
    };
    const updated = [...priorities, newRow];
    setPriorities(updated);
    try {
      localStorage.setItem(STORAGE_KEY_PRIORITIES, JSON.stringify(updated));
    } catch {}
    showToast(`Priority ${newRow.priorityNumber} added!`);
  };

  // Remove entire priority row
  const handleRemovePriority = (rowId: string) => {
    if (priorities.length <= 1) {
      showToast('At least 1 matching priority is required');
      return;
    }
    const filtered = priorities.filter(p => p.id !== rowId).map((p, idx) => ({
      ...p,
      priorityNumber: idx + 1
    }));
    setPriorities(filtered);
    try {
      localStorage.setItem(STORAGE_KEY_PRIORITIES, JSON.stringify(filtered));
    } catch {}
  };

  // Move priority row up or down
  const handleMovePriority = (index: number, direction: 'up' | 'down') => {
    const targetIndex = direction === 'up' ? index - 1 : index + 1;
    if (targetIndex < 0 || targetIndex >= priorities.length) return;

    const copy = [...priorities];
    const temp = copy[index];
    copy[index] = copy[targetIndex];
    copy[targetIndex] = temp;

    const renumbered = copy.map((p, idx) => ({
      ...p,
      priorityNumber: idx + 1
    }));
    setPriorities(renumbered);
    try {
      localStorage.setItem(STORAGE_KEY_PRIORITIES, JSON.stringify(renumbered));
    } catch {}
  };

  // Remove individual criterion chip from a priority row
  const handleRemoveCriterion = (rowId: string, crit: MatchingCriterion) => {
    const updated = priorities.map(p => {
      if (p.id !== rowId) return p;
      const newCrit = p.criteria.filter(c => c !== crit);
      if (newCrit.length === 0) {
        return p; // Keep at least one criterion
      }
      return { ...p, criteria: newCrit };
    });
    setPriorities(updated);
    try {
      localStorage.setItem(STORAGE_KEY_PRIORITIES, JSON.stringify(updated));
    } catch {}
  };

  // Add individual criterion chip to a priority row
  const handleAddCriterionToRow = (rowId: string, crit: MatchingCriterion) => {
    const updated = priorities.map(p => {
      if (p.id !== rowId) return p;
      if (p.criteria.includes(crit)) return p; // Prevent duplicates
      return { ...p, criteria: [...p.criteria, crit] };
    });
    setPriorities(updated);
    try {
      localStorage.setItem(STORAGE_KEY_PRIORITIES, JSON.stringify(updated));
    } catch {}
  };

  // Helper matching clean string
  const cleanStr = (s?: string) => (s || '').toLowerCase().trim();

  // Helper to check if lead matches a rule
  const doesLeadMatchRule = (lead: Lead, rule: LeadRoutingRule): boolean => {
    const leadProj = cleanStr(lead.project || lead.projectInterested);
    const leadCamp = cleanStr(lead.campaign || lead.campaignName);
    const leadSrc = cleanStr(lead.source || lead.leadSource);

    const ruleProj = cleanStr(rule.projectName);
    const ruleCamp = cleanStr(rule.campaignOrProject);
    const ruleSrc = cleanStr(rule.leadSource);

    const isWildcardProj = !ruleProj || ruleProj.includes('all project') || ruleProj.includes('wildcard');
    const isWildcardCamp = !ruleCamp || ruleCamp.includes('all campaign') || ruleCamp.includes('all active') || ruleCamp.includes('wildcard') || ruleCamp.includes('webhook');
    const isWildcardSrc = !ruleSrc || ruleSrc.includes('all source') || ruleSrc.includes('wildcard');

    const projMatch = isWildcardProj || (Boolean(leadProj) && (leadProj.includes(ruleProj) || ruleProj.includes(leadProj)));
    const campMatch = isWildcardCamp || (Boolean(leadCamp) && (leadCamp.includes(ruleCamp) || ruleCamp.includes(leadCamp)));
    const srcMatch = isWildcardSrc || (Boolean(leadSrc) && (
      leadSrc === ruleSrc || leadSrc.includes(ruleSrc) || ruleSrc.includes(leadSrc) ||
      ((leadSrc.includes('facebook') || leadSrc.includes('meta')) && (ruleSrc.includes('facebook') || ruleSrc.includes('meta')))
    ));

    return projMatch && campMatch && srcMatch;
  };

  // ── THE MATCHING ENGINE ──────────────────────────────────────────────────
  // Evaluates leads against the configured priorities in exact order (Priority 1 first, then 2, etc.)
  const { matchedLeads, priorityBreakdown, totalEligibleCount, unassignedEligibleCount, assignedEligibleCount } = useMemo(() => {
    const selectedRulesObj = routingRules.filter(r => selectedRuleIds.includes(r.id));
    const selectedProjectsSet = new Set(selectedProjects.map(cleanStr));
    const selectedSourcesSet = new Set(selectedSources);

    const results: MatchedLeadItem[] = [];
    const breakdown: Record<number, number> = { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 };

    let totalEligible = 0;
    let unassignedEligible = 0;
    let assignedEligible = 0;

    // Filter leads by selected projects, selected sources & transfer scope
    for (const lead of leads) {
      // 1. Project Filter
      const leadProjClean = cleanStr(lead.project || lead.projectInterested);
      const isProjectSelected = selectedProjectsSet.size === 0 || selectedProjectsSet.has(leadProjClean) ||
        Array.from(selectedProjectsSet).some(p => p && (leadProjClean.includes(p) || p.includes(leadProjClean)));

      if (!isProjectSelected) continue;

      // 2. Source Filter (99acres, Meta Ads, Housing.com, MagicBricks, etc.)
      const rawSource = (lead.source || (lead as any).leadSource || '').trim();
      const matchedSourceId = matchLeadToSourceId(rawSource);
      const isSourceSelected = selectedSourcesSet.size === 0 || selectedSourcesSet.has(matchedSourceId) ||
        Array.from(selectedSourcesSet).some(s => matchesSourceKey(rawSource, s));

      if (!isSourceSelected) continue;

      // 3. Assignment / Scope Filter
      const isUnassigned = !lead.assignedStaffId || lead.assignedStaffId === 'unassigned' || !lead.assignedTo || cleanStr(lead.assignedTo) === 'unassigned';

      if (transferScope === 'unassigned' && !isUnassigned) {
        continue;
      }
      if (transferScope === 'uncontacted') {
        const isWorked = Boolean((lead as any).callAttempts > 0) || lead.whatsappContacted === true;
        if (isWorked) continue;
      }

      totalEligible++;
      if (isUnassigned) unassignedEligible++;
      else assignedEligible++;

      // 4. Now evaluate Matching Priorities in exact order: 1 -> 2 -> 3 -> 4 -> 5
      let matched = false;
      const leadCampClean = cleanStr(lead.campaign || lead.campaignName);
      const is99Portal = matchedSourceId === '99acres' || rawSource.toLowerCase().includes('99acres');

      for (const priorityRow of priorities) {
        const critSet = new Set(priorityRow.criteria);

        const needsCamp = critSet.has('Campaign');
        const needsProj = critSet.has('Project');
        const needsSrc = critSet.has('Source');

        const projOk = !needsProj || isProjectSelected;
        const srcOk = !needsSrc || isSourceSelected;

        let campOk = true;
        let matchedRuleName = '';

        if (needsCamp) {
          if (is99Portal) {
            // 99acres portal leads arrive directly via webhook with no Facebook campaigns
            campOk = true;
            matchedRuleName = '99acres Direct Portal';
          } else if (leadCampClean) {
            const matchingRule = selectedRulesObj.find(r => {
              const ruleCamp = cleanStr(r.campaignOrProject);
              return !ruleCamp || ruleCamp.includes('all') || leadCampClean.includes(ruleCamp) || ruleCamp.includes(leadCampClean);
            });
            if (matchingRule) {
              campOk = true;
              matchedRuleName = matchingRule.routeName;
            } else {
              campOk = true;
            }
          } else if (selectedRulesObj.length > 0) {
            const matchingRule = selectedRulesObj.find(r => {
              const ruleSrc = cleanStr(r.leadSource);
              return !ruleSrc || ruleSrc.includes('all') || matchesSourceKey(rawSource, ruleSrc);
            });
            if (matchingRule) {
              campOk = true;
              matchedRuleName = matchingRule.routeName;
            } else {
              campOk = false;
            }
          } else {
            campOk = true;
          }
        }

        if (projOk && srcOk && campOk) {
          results.push({
            lead,
            priorityNumber: priorityRow.priorityNumber,
            matchedCriteria: priorityRow.criteria,
            matchedRuleName: matchedRuleName || (is99Portal ? '99acres Direct Portal' : `${matchedSourceId} Route Match`),
            matchedProject: lead.project || lead.projectInterested || 'All Projects',
            matchedCampaign: lead.campaign || lead.campaignName || (is99Portal ? '99acres Webhook' : 'Portal / Ad Campaign'),
            matchedSource: rawSource || matchedSourceId
          });
          breakdown[priorityRow.priorityNumber] = (breakdown[priorityRow.priorityNumber] || 0) + 1;
          matched = true;
          break; // Stop evaluating lower priorities for this lead!
        }
      }

      // Safe Fallback: keep lead if it matched project & source & scope
      if (!matched && priorities.length > 0) {
        const fallbackPriority = priorities[priorities.length - 1];
        results.push({
          lead,
          priorityNumber: fallbackPriority.priorityNumber,
          matchedCriteria: fallbackPriority.criteria,
          matchedRuleName: is99Portal ? '99acres Portal Fallback' : `${matchedSourceId} Matching Fallback`,
          matchedProject: lead.project || lead.projectInterested || 'All Projects',
          matchedCampaign: lead.campaign || lead.campaignName || (is99Portal ? '99acres Webhook' : 'Direct Source'),
          matchedSource: rawSource || matchedSourceId
        });
        breakdown[fallbackPriority.priorityNumber] = (breakdown[fallbackPriority.priorityNumber] || 0) + 1;
      }
    }

    return {
      matchedLeads: results,
      priorityBreakdown: breakdown,
      totalEligibleCount: totalEligible,
      unassignedEligibleCount: unassignedEligible,
      assignedEligibleCount: assignedEligible
    };
  }, [leads, priorities, selectedSources, selectedRuleIds, selectedProjects, transferScope, routingRules]);

  // Filtered Preview Leads
  const previewLeads = useMemo(() => {
    return matchedLeads.filter(item => {
      if (previewFilterPriority !== 'all' && item.priorityNumber !== previewFilterPriority) {
        return false;
      }
      if (!previewSearchQuery) return true;
      const q = previewSearchQuery.toLowerCase();
      const l = item.lead;
      return (
        (l.name && l.name.toLowerCase().includes(q)) ||
        (l.phone && l.phone.includes(q)) ||
        (l.id && l.id.toLowerCase().includes(q)) ||
        (item.matchedProject && item.matchedProject.toLowerCase().includes(q)) ||
        (item.matchedRuleName && item.matchedRuleName.toLowerCase().includes(q))
      );
    });
  }, [matchedLeads, previewFilterPriority, previewSearchQuery]);

  // Execute Route Transfer and persist routing rules for future incoming leads
  const handleExecuteTransfer = async () => {
    if (selectedStaffIds.length === 0) {
      showToast('Please select at least one target employee.');
      return;
    }

    setIsExecuting(true);
    try {
      const selectedStaffObjects = allStaff.filter(s => selectedStaffIds.includes(s.id));
      const targetStaffList = selectedStaffObjects.length > 0 ? selectedStaffObjects : [allStaff[0]];

      // 1. Persist routing rules in the CRM routing engine so all future incoming leads automatically route here
      saveRouteTransferAsPersistentRoutingRules({
        sources: selectedSources,
        projects: selectedProjects,
        staffIds: selectedStaffIds,
        allStaff,
        intervalMinutes,
        currentUser
      });

      if (matchedLeads.length === 0) {
        showToast(`✅ Persistent route saved! All future incoming leads for selected projects & sources will automatically route to ${targetStaffList.map(s => s.name).join(', ')}.`);
        setIsExecuting(false);
        return;
      }

      const baseTimeMs = Date.now();
      const updatedLeads: Lead[] = [];

      matchedLeads.forEach((item, idx) => {
        const targetStaff = targetStaffList[idx % targetStaffList.length];
        const staggeredMs = distributionMode === 'round-robin' && intervalMinutes > 0
          ? baseTimeMs + (idx * intervalMinutes * 60 * 1000)
          : baseTimeMs;

        const auditEntry: LeadLog = {
          id: `log_match_transfer_${Date.now()}_${idx}`,
          timestamp: formatDate(new Date(staggeredMs)),
          user: currentUser?.name || 'Admin',
          role: currentUser?.role || 'Super Admin',
          action: `Route Transfer (Priority #${item.priorityNumber})`,
          details: `Transferred via Sell.Do Matching Priority #${item.priorityNumber} (${item.matchedCriteria.join(' + ')}) to ${targetStaff.name}. Rule: ${item.matchedRuleName || 'Custom Priority'}`
        };

        const isTelecaller = (targetStaff.role || '').toLowerCase().includes('telecaller') || (targetStaff.designation || '').toLowerCase().includes('telecaller');

        updatedLeads.push({
          ...item.lead,
          assignedStaffId: targetStaff.id,
          assignedTo: targetStaff.name,
          telecallerStaffId: isTelecaller ? targetStaff.id : (item.lead.telecallerStaffId || targetStaff.id),
          telecallerName: isTelecaller ? targetStaff.name : (item.lead.telecallerName || targetStaff.name),
          isManuallyAssigned: true,
          transferLocked: true,
          routedAtMs: staggeredMs,
          changeLogs: [auditEntry, ...(item.lead.changeLogs || [])]
        });
      });

      // 2. Update in parent state and memory
      if (onBatchUpdateLeads) {
        onBatchUpdateLeads(updatedLeads);
      }

      // 3. Authoritative local storage cache update (ensures instant persistence across refreshes)
      try {
        const raw = localStorage.getItem('boss_crm_leads_v105_authoritative') || localStorage.getItem('boss_crm_leads_cache_v1');
        if (raw) {
          const parsed = JSON.parse(raw);
          if (Array.isArray(parsed)) {
            const updateMap = new Map(updatedLeads.map(l => [l.id, l]));
            const merged = parsed.map((l: Lead) => updateMap.get(l.id) || l);
            localStorage.setItem('boss_crm_leads_v105_authoritative', JSON.stringify(merged));
            localStorage.setItem('boss_crm_leads_cache_v1', JSON.stringify(merged));
          }
        }
      } catch (storageErr) {
        console.warn('LocalStorage cache update warning:', storageErr);
      }

      // 4. Multi-tab and broadcast synchronization
      if (typeof window !== 'undefined') {
        window.dispatchEvent(new CustomEvent('boss_crm_leads_updated', { detail: { leads: updatedLeads } }));
        window.dispatchEvent(new CustomEvent('crm_leads_updated', { detail: { count: updatedLeads.length } }));
      }

      // 5. Cloud synchronization to Firebase
      await syncAllLeadsToFirebase(updatedLeads);

      setTransferSuccessCount(updatedLeads.length);
      showToast(`🎉 Successfully transferred ${updatedLeads.length} lead(s) & saved permanent auto-routing rule! Future incoming leads will automatically assign to ${targetStaffList.map(s => s.name).join(', ')}.`);
    } catch (err: any) {
      console.error('Error executing transfer:', err);
      showToast(`❌ Transfer failed: ${err.message || 'Unknown error'}`);
    } finally {
      setIsExecuting(false);
    }
  };

  return (
    <div className="space-y-6 animate-in fade-in duration-200 font-sans text-slate-900">
      {/* ── SELL.DO STYLE TOP BREADCRUMB & HEADER ── */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-white p-4 rounded-2xl border border-slate-200 shadow-2xs">
        <div className="space-y-1">
          <div className="flex items-center gap-2 text-xs font-semibold text-slate-400">
            <span>Home</span>
            <ChevronRight className="w-3.5 h-3.5" />
            <span>Settings Management</span>
            <ChevronRight className="w-3.5 h-3.5" />
            <span>Routing Setup</span>
            <ChevronRight className="w-3.5 h-3.5" />
            <span className="text-[#00AFD1] font-bold">Routing Configuration & Transfer</span>
          </div>
          <h2 className="text-lg font-black text-slate-900 flex items-center gap-2">
            <Sliders className="w-5 h-5 text-[#00AFD1]" />
            <span>Matching Priority System · Route Transfer</span>
            <span className="text-[10px] font-black uppercase px-2 py-0.5 rounded-full bg-indigo-50 text-indigo-700 border border-indigo-200">
              Sell.Do Workflow
            </span>
          </h2>
        </div>

        <div className="flex items-center gap-2">
          {onNavigateTab && (
            <button
              type="button"
              onClick={() => onNavigateTab('auto-routing')}
              className="px-3 py-1.5 rounded-xl border border-slate-200 text-xs font-bold text-slate-600 hover:bg-slate-50 transition-all cursor-pointer flex items-center gap-1.5"
            >
              <Zap className="w-3.5 h-3.5 text-amber-500" />
              <span>Back to Rule Matrix</span>
            </button>
          )}
        </div>
      </div>

      {/* ── WORKFLOW STEPPER BAR ── */}
      <div className="bg-white p-2 rounded-2xl border border-slate-200 shadow-2xs">
        <div className="grid grid-cols-2 sm:grid-cols-5 gap-1.5">
          {[
            { step: 1, title: 'Matching Priority', sub: `${priorities.length} Active Levels`, icon: Filter },
            { step: 2, title: 'Sources & Rules', sub: `${selectedSources.length} Sources · ${selectedRuleIds.length} Rules`, icon: GitBranch },
            { step: 3, title: 'Select Projects', sub: `${selectedProjects.length} Selected`, icon: Building2 },
            { step: 4, title: 'Select Staff', sub: `${selectedStaffIds.length} Selected`, icon: Users },
            { step: 5, title: 'Review & Transfer', sub: `${matchedLeads.length} Matches`, icon: UserCheck }
          ].map(s => {
            const isDone = s.step < currentStep;
            const isCurrent = s.step === currentStep;
            const IconComp = s.icon;

            return (
              <button
                key={s.step}
                type="button"
                onClick={() => setCurrentStep(s.step)}
                className={`p-2.5 rounded-xl text-left transition-all cursor-pointer border ${
                  isCurrent
                    ? 'bg-[#00AFD1] text-white border-[#00AFD1] shadow-xs'
                    : isDone
                      ? 'bg-emerald-50 text-emerald-950 border-emerald-200 hover:bg-emerald-100'
                      : 'bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100'
                }`}
              >
                <div className="flex items-center justify-between">
                  <span className={`text-[10px] font-black uppercase tracking-wider px-1.5 py-0.2 rounded ${
                    isCurrent ? 'bg-white/20 text-white' : isDone ? 'bg-emerald-200 text-emerald-800' : 'bg-slate-200 text-slate-600'
                  }`}>
                    Step {s.step}
                  </span>
                  <IconComp className="w-3.5 h-3.5 opacity-80" />
                </div>
                <p className="font-extrabold text-xs mt-1 truncate">{s.title}</p>
                <p className={`text-[10px] font-medium truncate ${isCurrent ? 'text-cyan-100' : 'text-slate-400'}`}>
                  {s.sub}
                </p>
              </button>
            );
          })}
        </div>
      </div>

      {/* ──────────────────────────────────────────────────────────────────────── */}
      {/* ── STEP 1: MATCHING PRIORITY SECTION (SELL.DO REFERENCE IMPLEMENTATION) ── */}
      {/* ──────────────────────────────────────────────────────────────────────── */}
      {currentStep === 1 && (
        <div className="bg-white rounded-3xl border border-slate-200/90 shadow-xs p-6 space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-100 pb-4">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-2xl bg-indigo-50 border border-indigo-200/60 flex items-center justify-center text-indigo-600 shadow-2xs">
                <Filter className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-base font-black text-slate-900 flex items-center gap-2">
                  <span>Matching Priority</span>
                  <span className="text-[10px] font-black uppercase px-2 py-0.5 rounded-full bg-slate-100 text-slate-600 border border-slate-200">
                    Priority 1 to 5
                  </span>
                </h3>
                <p className="text-xs text-slate-500 font-medium">
                  ROUTING PRIORITY <Info className="w-3.5 h-3.5 inline text-slate-400" /> YOU CAN ADD UP TO 5 ROUTING PRIORITIES.
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleResetDefaults}
                className="px-3.5 py-2 border border-slate-200 text-slate-600 hover:bg-slate-50 rounded-xl text-xs font-bold transition-all cursor-pointer flex items-center gap-1.5"
                title="Reset to standard Sell.Do 3-priority defaults"
              >
                <RefreshCw className="w-3.5 h-3.5 text-slate-400" />
                <span>Reset Defaults</span>
              </button>
              <button
                type="button"
                onClick={handleSavePriorities}
                className="px-4 py-2 bg-indigo-900 hover:bg-indigo-950 text-white rounded-xl text-xs font-bold transition-all shadow-xs cursor-pointer flex items-center gap-1.5"
              >
                <Check className="w-4 h-4 text-emerald-400" />
                <span>Save Priorities</span>
              </button>
              <button
                type="button"
                onClick={() => setCurrentStep(2)}
                className="px-4 py-2 bg-[#00AFD1] hover:bg-[#0098b8] text-white rounded-xl text-xs font-bold transition-all shadow-xs cursor-pointer flex items-center gap-1.5"
              >
                <span>Next: Sources & Rules</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* Add Priority Bar matching Sell.Do reference */}
          <div className="bg-slate-50 p-4 rounded-2xl border border-slate-200 space-y-3">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <label className="block text-xs font-extrabold text-slate-800">
                  Add New Routing Priority
                </label>
                <p className="text-[11px] text-slate-500 font-medium">
                  Select criteria chips below and click the &quot;+&quot; button to create a new priority row (max 5).
                </p>
              </div>

              {/* Criteria toggle chips for the next row */}
              <div className="flex items-center gap-2 flex-wrap">
                {(['Campaign', 'Project', 'Source'] as MatchingCriterion[]).map(crit => {
                  const isSelected = newRowCriteria.includes(crit);
                  return (
                    <button
                      key={crit}
                      type="button"
                      onClick={() => {
                        if (isSelected) {
                          if (newRowCriteria.length > 1) {
                            setNewRowCriteria(newRowCriteria.filter(c => c !== crit));
                          }
                        } else {
                          setNewRowCriteria([...newRowCriteria, crit]);
                        }
                      }}
                      className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer border ${
                        isSelected
                          ? 'bg-indigo-100 text-indigo-900 border-indigo-300 shadow-2xs'
                          : 'bg-white text-slate-500 border-slate-200 hover:bg-slate-100'
                      }`}
                    >
                      {isSelected ? '✓ ' : '+ '}
                      {crit}
                    </button>
                  );
                })}

                <button
                  type="button"
                  onClick={handleAddPriority}
                  disabled={priorities.length >= 5}
                  title="Add Priority Row"
                  className="w-9 h-9 rounded-xl bg-indigo-900 hover:bg-indigo-950 text-white flex items-center justify-center font-bold shadow-xs transition-all cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  <Plus className="w-5 h-5" />
                </button>
              </div>
            </div>
          </div>

          {/* Configured Priorities Rows (matching Sell.Do design) */}
          <div className="space-y-3">
            {priorities.map((row, index) => {
              const isFirst = index === 0;
              const isLast = index === priorities.length - 1;

              return (
                <div
                  key={row.id}
                  className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-3.5 bg-white border border-slate-200 rounded-2xl hover:border-indigo-300 hover:shadow-2xs transition-all"
                >
                  {/* Left: Priority Number & Criteria Chips */}
                  <div className="flex items-center gap-4 flex-wrap">
                    {/* Priority Number */}
                    <div className="flex items-center gap-2">
                      <span className="w-7 h-7 rounded-xl bg-slate-100 border border-slate-200 text-slate-800 font-black text-xs flex items-center justify-center shrink-0">
                        {row.priorityNumber}
                      </span>
                      <span className="text-xs font-bold text-slate-400 sm:hidden">Priority {row.priorityNumber}</span>
                    </div>

                    {/* Criteria Chips with removable X */}
                    <div className="flex items-center gap-2 flex-wrap">
                      {row.criteria.map(crit => {
                        const isCamp = crit === 'Campaign';
                        const isProj = crit === 'Project';
                        const isSrc = crit === 'Source';

                        return (
                          <span
                            key={crit}
                            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold border shadow-2xs transition-all ${
                              isCamp
                                ? 'bg-blue-50 text-blue-800 border-blue-200'
                                : isProj
                                  ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                                  : 'bg-purple-50 text-purple-800 border-purple-200'
                            }`}
                          >
                            <span>{crit}</span>
                            <button
                              type="button"
                              onClick={() => handleRemoveCriterion(row.id, crit)}
                              title={`Remove ${crit}`}
                              className="w-4 h-4 rounded-full hover:bg-black/10 flex items-center justify-center cursor-pointer text-slate-500 hover:text-slate-800"
                            >
                              <X className="w-3 h-3" />
                            </button>
                          </span>
                        );
                      })}

                      {/* Add missing criterion drop-pill */}
                      {(['Campaign', 'Project', 'Source'] as MatchingCriterion[])
                        .filter(c => !row.criteria.includes(c))
                        .map(missingCrit => (
                          <button
                            key={missingCrit}
                            type="button"
                            onClick={() => handleAddCriterionToRow(row.id, missingCrit)}
                            className="px-2 py-1 rounded-lg border border-dashed border-slate-300 text-slate-500 hover:text-indigo-600 hover:border-indigo-300 text-[11px] font-bold transition-all cursor-pointer"
                          >
                            + Add {missingCrit}
                          </button>
                        ))}
                    </div>
                  </div>

                  {/* Right: Row Actions (Move Up, Move Down, Delete) */}
                  <div className="flex items-center gap-1.5 self-end sm:self-center">
                    <button
                      type="button"
                      disabled={isFirst}
                      onClick={() => handleMovePriority(index, 'up')}
                      title="Move Priority Up"
                      className="p-1.5 rounded-lg border border-slate-200 text-slate-500 hover:bg-slate-100 disabled:opacity-30 disabled:cursor-not-allowed cursor-pointer"
                    >
                      <ArrowUp className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      disabled={isLast}
                      onClick={() => handleMovePriority(index, 'down')}
                      title="Move Priority Down"
                      className="p-1.5 rounded-lg border border-slate-200 text-slate-500 hover:bg-slate-100 disabled:opacity-30 disabled:cursor-not-allowed cursor-pointer"
                    >
                      <ArrowDown className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleRemovePriority(row.id)}
                      title="Delete this Priority Row"
                      className="p-1.5 rounded-lg border border-rose-200 text-rose-500 hover:bg-rose-50 cursor-pointer transition-all ml-1"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>

          <div className="p-3.5 bg-indigo-50/70 border border-indigo-200 rounded-2xl text-xs text-indigo-950 font-medium leading-relaxed">
            <span className="font-bold text-indigo-900">Priority Order Rule:</span> Priority 1 has the highest matching preference. When identifying leads, the engine attempts to match Priority 1 criteria first. If no matching record is found, it automatically falls back to Priority 2, then Priority 3, and so on.
          </div>
        </div>
      )}

      {/* ──────────────────────────────────────────────────────────────────────── */}
      {/* ── STEP 2: SELECT SOURCES & ROUTING RULES ────────────────────────────── */}
      {/* ──────────────────────────────────────────────────────────────────────── */}
      {currentStep === 2 && (
        <div className="bg-white rounded-3xl border border-slate-200/90 shadow-xs p-6 space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-100 pb-4">
            <div>
              <h3 className="text-base font-black text-slate-900 flex items-center gap-2">
                <GitBranch className="w-5 h-5 text-[#00AFD1]" />
                <span>Select Sources & Routing Rules</span>
                <span className="text-[10px] font-black uppercase px-2 py-0.5 rounded-full bg-cyan-50 text-cyan-800 border border-cyan-200">
                  {selectedSources.length} of {allAvailableSources.length} Sources Selected
                </span>
                <span className="text-[10px] font-black uppercase px-2 py-0.5 rounded-full bg-slate-100 text-slate-700 border border-slate-200">
                  {selectedRuleIds.length} Rules Active
                </span>
              </h3>
              <p className="text-xs text-slate-500 font-medium">
                Choose which lead sources (e.g. <strong>99acres</strong>, <strong>Meta Ads</strong>, <strong>Housing.com</strong>) and routing rules participate in this transfer.
              </p>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setCurrentStep(1)}
                className="px-3.5 py-2 border border-slate-200 text-slate-600 rounded-xl text-xs font-bold hover:bg-slate-50 cursor-pointer"
              >
                Back: Priorities
              </button>
              <button
                type="button"
                onClick={() => setCurrentStep(3)}
                className="px-4 py-2 bg-[#00AFD1] hover:bg-[#0098b8] text-white rounded-xl text-xs font-bold transition-all shadow-xs cursor-pointer flex items-center gap-1.5"
              >
                <span>Next: Select Projects</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* Sub-Tab Navigation: Lead Sources vs Routing Rules */}
          <div className="flex items-center gap-2 p-1 bg-slate-100/80 rounded-2xl border border-slate-200 max-w-md">
            <button
              type="button"
              onClick={() => setStep2SubTab('sources')}
              className={`flex-1 py-2 px-3 rounded-xl text-xs font-extrabold transition-all cursor-pointer flex items-center justify-center gap-2 ${
                step2SubTab === 'sources'
                  ? 'bg-white text-slate-900 shadow-xs border border-slate-200/80'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Zap className="w-3.5 h-3.5 text-amber-500" />
              <span>Lead Sources ({selectedSources.length})</span>
            </button>
            <button
              type="button"
              onClick={() => setStep2SubTab('rules')}
              className={`flex-1 py-2 px-3 rounded-xl text-xs font-extrabold transition-all cursor-pointer flex items-center justify-center gap-2 ${
                step2SubTab === 'rules'
                  ? 'bg-white text-slate-900 shadow-xs border border-slate-200/80'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <GitBranch className="w-3.5 h-3.5 text-[#00AFD1]" />
              <span>Routing Rules ({selectedRuleIds.length})</span>
            </button>
          </div>

          {/* ── SUB-TAB 1: PRIMARY LEAD SOURCES (99acres, Meta Ads, Housing, etc.) ── */}
          {step2SubTab === 'sources' && (
            <div className="space-y-4">
              {/* Quick Filter & Search Bar */}
              <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 bg-slate-50 p-3 rounded-2xl border border-slate-200">
                <div className="relative flex-1">
                  <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="text"
                    placeholder="Search sources (99acres, Meta Ads, Housing.com, etc.)..."
                    value={sourceSearchQuery}
                    onChange={e => setSourceSearchQuery(e.target.value)}
                    className="w-full pl-9 pr-3 py-2 bg-white border border-slate-200 rounded-xl text-xs font-semibold text-slate-900 focus:outline-none focus:border-[#00AFD1]"
                  />
                </div>

                <div className="flex items-center gap-1.5 flex-wrap">
                  <button
                    type="button"
                    onClick={() => setSelectedSources(allAvailableSources.map(s => s.id))}
                    className="px-2.5 py-1.5 rounded-xl bg-white border border-slate-200 text-slate-700 hover:bg-slate-100 text-xs font-bold cursor-pointer"
                  >
                    Select All ({allAvailableSources.length})
                  </button>
                  <button
                    type="button"
                    onClick={() => setSelectedSources([])}
                    className="px-2.5 py-1.5 rounded-xl bg-white border border-slate-200 text-slate-600 hover:bg-slate-100 text-xs font-bold cursor-pointer"
                  >
                    Clear All
                  </button>
                  <div className="h-5 w-px bg-slate-300 mx-1 hidden sm:block" />
                  <button
                    type="button"
                    onClick={() => setSelectedSources(['99acres'])}
                    className="px-2.5 py-1.5 rounded-xl bg-emerald-50 border border-emerald-300 text-emerald-800 hover:bg-emerald-100 text-xs font-black cursor-pointer flex items-center gap-1 shadow-2xs"
                  >
                    <Zap className="w-3 h-3 text-emerald-600" />
                    <span>99acres Only</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setSelectedSources(['Meta Ads'])}
                    className="px-2.5 py-1.5 rounded-xl bg-blue-50 border border-blue-300 text-blue-800 hover:bg-blue-100 text-xs font-black cursor-pointer flex items-center gap-1 shadow-2xs"
                  >
                    <Megaphone className="w-3 h-3 text-blue-600" />
                    <span>Meta Ads Only</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setSelectedSources(['99acres', 'Housing.com', 'MagicBricks'])}
                    className="px-2.5 py-1.5 rounded-xl bg-indigo-50 border border-indigo-300 text-indigo-800 hover:bg-indigo-100 text-xs font-bold cursor-pointer flex items-center gap-1"
                  >
                    <Building2 className="w-3 h-3 text-indigo-600" />
                    <span>All Portals</span>
                  </button>
                </div>
              </div>

              {/* Source Cards Grid */}
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                {allAvailableSources
                  .filter(s => {
                    if (!sourceSearchQuery) return true;
                    const q = sourceSearchQuery.toLowerCase();
                    return s.name.toLowerCase().includes(q) || s.subtitle.toLowerCase().includes(q) || s.category.toLowerCase().includes(q);
                  })
                  .map(source => {
                    const isSelected = selectedSources.includes(source.id);
                    const is99 = source.id === '99acres';
                    const isMeta = source.id === 'Meta Ads';

                    return (
                      <div
                        key={source.id}
                        onClick={() => {
                          if (isSelected) {
                            setSelectedSources(selectedSources.filter(id => id !== source.id));
                          } else {
                            setSelectedSources([...selectedSources, source.id]);
                          }
                        }}
                        className={`p-4 rounded-2xl border transition-all cursor-pointer flex flex-col justify-between gap-3 ${
                          isSelected
                            ? is99
                              ? 'bg-emerald-50/70 border-emerald-400 shadow-xs ring-2 ring-emerald-400/40'
                              : isMeta
                                ? 'bg-blue-50/70 border-blue-400 shadow-xs ring-2 ring-blue-400/40'
                                : 'bg-cyan-50/60 border-[#00AFD1] shadow-xs ring-2 ring-[#00AFD1]/30'
                            : 'bg-white border-slate-200 hover:border-slate-300'
                        }`}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="flex items-center gap-2.5 min-w-0">
                            <input
                              type="checkbox"
                              checked={isSelected}
                              onChange={() => {}} // handled by parent div
                              className={`w-4 h-4 rounded cursor-pointer shrink-0 ${
                                is99 ? 'text-emerald-600 focus:ring-0' : isMeta ? 'text-blue-600 focus:ring-0' : 'text-[#00AFD1] focus:ring-0'
                              }`}
                            />
                            <div className="min-w-0">
                              <div className="flex items-center gap-1.5 flex-wrap">
                                <span className={`text-[9px] font-black uppercase px-1.5 py-0.2 rounded border ${
                                  source.category === 'Portal' ? 'bg-amber-50 text-amber-800 border-amber-200' :
                                  source.category === 'Ad Platform' ? 'bg-blue-50 text-blue-800 border-blue-200' :
                                  'bg-slate-100 text-slate-700 border-slate-200'
                                }`}>
                                  {source.category}
                                </span>
                              </div>
                              <p className="font-extrabold text-xs text-slate-900 mt-0.5 truncate">{source.name}</p>
                            </div>
                          </div>

                          <span className={`px-2 py-0.5 rounded-lg text-[10.5px] font-black shrink-0 border ${
                            source.count > 0
                              ? is99
                                ? 'bg-emerald-100 text-emerald-900 border-emerald-300 font-extrabold'
                                : isMeta
                                  ? 'bg-blue-100 text-blue-900 border-blue-300 font-extrabold'
                                  : 'bg-slate-100 text-slate-800 border-slate-200'
                              : 'bg-slate-100/60 text-slate-400 border-slate-200'
                          }`}>
                            {source.count} Leads
                          </span>
                        </div>

                        <p className="text-[11px] text-slate-500 font-medium leading-tight">
                          {source.subtitle}
                        </p>

                        <div className="pt-2 border-t border-slate-100 flex items-center justify-between text-[10.5px]">
                          <span className={`font-bold ${isSelected ? (is99 ? 'text-emerald-700' : isMeta ? 'text-blue-700' : 'text-[#00AFD1]') : 'text-slate-400'}`}>
                            {isSelected ? '✓ Participating in Transfer' : '✕ Excluded'}
                          </span>
                          <span className="text-slate-400 font-mono text-[9.5px]">ID: {source.id}</span>
                        </div>
                      </div>
                    );
                  })}
              </div>

              <div className="p-3 bg-cyan-50/70 border border-cyan-200 rounded-2xl text-xs text-cyan-950 font-medium flex items-start gap-2">
                <Info className="w-4 h-4 text-[#00AFD1] shrink-0 mt-0.5" />
                <span>
                  <strong>Lead Source Matching:</strong> Only leads from the selected sources (e.g. <strong>99acres</strong> portal leads or <strong>Meta Ads</strong> Facebook campaigns) will be eligible for transfer. The priority criteria configured in Step 1 will evaluate within these sources.
                </span>
              </div>
            </div>
          )}

          {/* ── SUB-TAB 2: PRE-CONFIGURED ROUTING RULES MATRIX ── */}
          {step2SubTab === 'rules' && (
            <div className="space-y-4">
              {/* Search & Bulk Select Toolbar */}
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-slate-50 p-3 rounded-2xl border border-slate-200">
                <div className="relative flex-1">
                  <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="text"
                    placeholder="Search rule name, project, campaign, source, or staff..."
                    value={ruleSearchQuery}
                    onChange={e => setRuleSearchQuery(e.target.value)}
                    className="w-full pl-9 pr-3 py-2 bg-white border border-slate-200 rounded-xl text-xs font-semibold text-slate-900 focus:outline-none focus:border-[#00AFD1]"
                  />
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setSelectedRuleIds(routingRules.map(r => r.id))}
                    className="px-3 py-1.5 rounded-xl bg-white border border-slate-200 text-slate-700 hover:bg-slate-100 text-xs font-bold cursor-pointer"
                  >
                    Select All ({routingRules.length})
                  </button>
                  <button
                    type="button"
                    onClick={() => setSelectedRuleIds([])}
                    className="px-3 py-1.5 rounded-xl bg-white border border-slate-200 text-slate-600 hover:bg-slate-100 text-xs font-bold cursor-pointer"
                  >
                    Clear All
                  </button>
                </div>
              </div>

              {/* Rules List / Cards */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3 max-h-[500px] overflow-y-auto pr-1">
                {routingRules
                  .filter(r => {
                    if (!ruleSearchQuery) return true;
                    const q = ruleSearchQuery.toLowerCase();
                    return (
                      r.routeName.toLowerCase().includes(q) ||
                      (r.projectName && r.projectName.toLowerCase().includes(q)) ||
                      (r.campaignOrProject && r.campaignOrProject.toLowerCase().includes(q)) ||
                      (r.leadSource && r.leadSource.toLowerCase().includes(q)) ||
                      (r.assignedStaffName && r.assignedStaffName.toLowerCase().includes(q))
                    );
                  })
                  .map(rule => {
                    const isSelected = selectedRuleIds.includes(rule.id);
                    const is99 = (rule.leadSource || '').toLowerCase().includes('99acres');

                    return (
                      <div
                        key={rule.id}
                        onClick={() => {
                          if (isSelected) setSelectedRuleIds(selectedRuleIds.filter(id => id !== rule.id));
                          else setSelectedRuleIds([...selectedRuleIds, rule.id]);
                        }}
                        className={`p-4 rounded-2xl border transition-all cursor-pointer space-y-2.5 ${
                          isSelected
                            ? 'bg-cyan-50/60 border-[#00AFD1] shadow-2xs ring-1 ring-[#00AFD1]/30'
                            : 'bg-white border-slate-200 hover:border-slate-300'
                        }`}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="flex items-center gap-2.5">
                            <input
                              type="checkbox"
                              checked={isSelected}
                              onChange={() => {}} // handled by div onClick
                              className="w-4 h-4 rounded text-[#00AFD1] focus:ring-0 cursor-pointer"
                            />
                            <div>
                              <p className="font-extrabold text-xs text-slate-900">{rule.routeName}</p>
                              <p className="text-[10px] text-slate-400 font-mono">ID: {rule.id.replace('route_', '')}</p>
                            </div>
                          </div>

                          <span className={`px-2 py-0.5 rounded-full text-[10px] font-black uppercase ${
                            rule.status === 'Active' ? 'bg-emerald-100 text-emerald-800' : 'bg-slate-100 text-slate-500'
                          }`}>
                            {rule.status}
                          </span>
                        </div>

                        <div className="flex items-center gap-1.5 flex-wrap text-[11px]">
                          <span className="px-2 py-0.5 rounded-lg bg-slate-100 text-slate-700 font-bold border border-slate-200/80">
                            🏢 {rule.projectName || 'All Projects'}
                          </span>
                          <span className={`px-2 py-0.5 rounded-lg font-bold border ${
                            is99 ? 'bg-emerald-50 text-emerald-800 border-emerald-200' : 'bg-blue-50 text-blue-700 border-blue-200'
                          }`}>
                            {is99 ? '⚡ 99acres Direct' : `🎯 ${rule.campaignOrProject || 'All Campaigns'}`}
                          </span>
                          <span className="px-2 py-0.5 rounded-lg bg-purple-50 text-purple-700 font-bold border border-purple-200">
                            {rule.leadSource || 'All Sources'}
                          </span>
                        </div>

                        <div className="flex items-center justify-between pt-1 border-t border-slate-100 text-[10.5px] text-slate-500">
                          <span>Assigned: <strong className="text-slate-800">{rule.assignedStaffName}</strong></span>
                          <span className="text-indigo-600 font-bold">{rule.intervalMinutes || 60}m SLA gap</span>
                        </div>
                      </div>
                    );
                  })}
              </div>
            </div>
          )}
        </div>
      )}

      {/* ──────────────────────────────────────────────────────────────────────── */}
      {/* ── STEP 3: SELECT REAL ESTATE PROJECTS ───────────────────────────────── */}
      {/* ──────────────────────────────────────────────────────────────────────── */}
      {currentStep === 3 && (
        <div className="bg-white rounded-3xl border border-slate-200/90 shadow-xs p-6 space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-100 pb-4">
            <div>
              <h3 className="text-base font-black text-slate-900 flex items-center gap-2">
                <Building2 className="w-5 h-5 text-emerald-600" />
                <span>Select Target Real Estate Projects</span>
                <span className="text-[10px] font-black uppercase px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-800 border border-emerald-200">
                  {selectedProjects.length} of {masterProjects.length} Selected
                </span>
              </h3>
              <p className="text-xs text-slate-500 font-medium">
                Only leads corresponding to the selected real estate projects will be eligible for matching and transfer.
              </p>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setCurrentStep(2)}
                className="px-3.5 py-2 border border-slate-200 text-slate-600 rounded-xl text-xs font-bold hover:bg-slate-50 cursor-pointer"
              >
                Back: Rules
              </button>
              <button
                type="button"
                onClick={() => setCurrentStep(4)}
                className="px-4 py-2 bg-[#00AFD1] hover:bg-[#0098b8] text-white rounded-xl text-xs font-bold transition-all shadow-xs cursor-pointer flex items-center gap-1.5"
              >
                <span>Next: Select Employees</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* Search & Bulk Select Toolbar */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-slate-50 p-3 rounded-2xl border border-slate-200">
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                placeholder="Search real estate project by name..."
                value={projectSearchQuery}
                onChange={e => setProjectSearchQuery(e.target.value)}
                className="w-full pl-9 pr-3 py-2 bg-white border border-slate-200 rounded-xl text-xs font-semibold text-slate-900 focus:outline-none focus:border-[#00AFD1]"
              />
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setSelectedProjects(masterProjects)}
                className="px-3 py-1.5 rounded-xl bg-white border border-slate-200 text-slate-700 hover:bg-slate-100 text-xs font-bold cursor-pointer"
              >
                Select All ({masterProjects.length})
              </button>
              <button
                type="button"
                onClick={() => setSelectedProjects([])}
                className="px-3 py-1.5 rounded-xl bg-white border border-slate-200 text-slate-600 hover:bg-slate-100 text-xs font-bold cursor-pointer"
              >
                Clear All
              </button>
            </div>
          </div>

          {/* Projects Grid */}
          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3 max-h-[500px] overflow-y-auto pr-1">
            {masterProjects
              .filter(p => !projectSearchQuery || p.toLowerCase().includes(projectSearchQuery.toLowerCase()))
              .map(proj => {
                const isSelected = selectedProjects.includes(proj);
                const loc = getProjectLocation(proj) || 'Palghar';
                const projLeadsCount = leads.filter(l => {
                  const pName = (l.project || l.projectInterested || '').toLowerCase();
                  return pName.includes(proj.toLowerCase()) || proj.toLowerCase().includes(pName);
                }).length;

                return (
                  <div
                    key={proj}
                    onClick={() => {
                      if (isSelected) setSelectedProjects(selectedProjects.filter(p => p !== proj));
                      else setSelectedProjects([...selectedProjects, proj]);
                    }}
                    className={`p-3.5 rounded-2xl border transition-all cursor-pointer flex items-center justify-between gap-3 ${
                      isSelected
                        ? 'bg-emerald-50/70 border-emerald-400 shadow-2xs ring-1 ring-emerald-400/30'
                        : 'bg-white border-slate-200 hover:border-slate-300'
                    }`}
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <input
                        type="checkbox"
                        checked={isSelected}
                        onChange={() => {}} // handled by parent div
                        className="w-4 h-4 rounded text-emerald-600 focus:ring-0 cursor-pointer shrink-0"
                      />
                      <div className="min-w-0">
                        <p className="font-extrabold text-xs text-slate-900 truncate">{proj}</p>
                        <p className="text-[10px] text-slate-400 font-semibold">{loc} Branch</p>
                      </div>
                    </div>

                    <span className="px-2 py-0.5 rounded-lg bg-slate-100 text-slate-700 font-black text-[10.5px] shrink-0 border border-slate-200">
                      {projLeadsCount} Leads
                    </span>
                  </div>
                );
              })}
          </div>
        </div>
      )}

      {/* ──────────────────────────────────────────────────────────────────────── */}
      {/* ── STEP 4: SELECT TARGET EMPLOYEES (REUSE SELL LEADS PATTERNS) ───────── */}
      {/* ──────────────────────────────────────────────────────────────────────── */}
      {currentStep === 4 && (
        <div className="bg-white rounded-3xl border border-slate-200/90 shadow-xs p-6 space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-100 pb-4">
            <div>
              <h3 className="text-base font-black text-slate-900 flex items-center gap-2">
                <Users className="w-5 h-5 text-indigo-600" />
                <span>Select Target Employees / Staff Group</span>
                <span className="text-[10px] font-black uppercase px-2 py-0.5 rounded-full bg-indigo-50 text-indigo-800 border border-indigo-200">
                  {selectedStaffIds.length} Selected
                </span>
              </h3>
              <p className="text-xs text-slate-500 font-medium">
                Choose one or multiple sales executives / telecallers to receive matched leads in sequential round-robin order.
              </p>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setCurrentStep(3)}
                className="px-3.5 py-2 border border-slate-200 text-slate-600 rounded-xl text-xs font-bold hover:bg-slate-50 cursor-pointer"
              >
                Back: Projects
              </button>
              <button
                type="button"
                onClick={() => setCurrentStep(5)}
                className="px-4 py-2 bg-[#00AFD1] hover:bg-[#0098b8] text-white rounded-xl text-xs font-bold transition-all shadow-xs cursor-pointer flex items-center gap-1.5"
              >
                <span>Next: Review & Transfer</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* Transfer Settings: Gap Interval & Distribution Mode */}
          <div className="p-4 bg-slate-50 rounded-2xl border border-slate-200 grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-bold text-slate-800 mb-1 flex items-center gap-1.5">
                <Clock className="w-4 h-4 text-[#00AFD1]" />
                <span>Sequential Transfer Gap Interval</span>
              </label>
              <div className="flex items-center gap-1.5 flex-wrap">
                {[
                  { mins: 0, label: 'Instant (0m)' },
                  { mins: 1, label: '1 Min' },
                  { mins: 5, label: '5 Mins' },
                  { mins: 15, label: '15 Mins' },
                  { mins: 60, label: '1 Hour' }
                ].map(p => (
                  <button
                    key={p.mins}
                    type="button"
                    onClick={() => {
                      setIntervalMinutes(p.mins);
                      setDistributionMode(p.mins === 0 ? 'instant' : 'round-robin');
                    }}
                    className={`px-2.5 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer border ${
                      intervalMinutes === p.mins
                        ? 'bg-[#00AFD1] text-white border-[#00AFD1] shadow-2xs'
                        : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-100'
                    }`}
                  >
                    {p.label}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-800 mb-1">
                Leads Eligibility Scope
              </label>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setTransferScope('unassigned')}
                  className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer border flex-1 text-center ${
                    transferScope === 'unassigned'
                      ? 'bg-indigo-600 text-white border-indigo-600 shadow-2xs'
                      : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-100'
                  }`}
                >
                  Unassigned Only ({unassignedEligibleCount})
                </button>
                <button
                  type="button"
                  onClick={() => setTransferScope('all')}
                  className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer border flex-1 text-center ${
                    transferScope === 'all'
                      ? 'bg-indigo-600 text-white border-indigo-600 shadow-2xs'
                      : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-100'
                  }`}
                >
                  All Matching ({totalEligibleCount})
                </button>
              </div>
              {unassignedEligibleCount === 0 && totalEligibleCount > 0 && transferScope === 'unassigned' && (
                <div className="mt-2.5 p-2.5 bg-amber-50/90 border border-amber-300 rounded-xl text-xs text-amber-950 font-medium flex items-center justify-between gap-2 shadow-2xs">
                  <span>💡 0 leads in unassigned queue. <strong>{totalEligibleCount} assigned leads</strong> are available for reassignment.</span>
                  <button
                    type="button"
                    onClick={() => setTransferScope('all')}
                    className="px-2.5 py-1 bg-amber-600 hover:bg-amber-700 text-white rounded-lg text-xs font-black shrink-0 cursor-pointer shadow-2xs"
                  >
                    Switch to Reassign All ({totalEligibleCount})
                  </button>
                </div>
              )}
            </div>
          </div>

          {/* Search Staff Toolbar */}
          <div className="flex items-center justify-between gap-3 bg-slate-50 p-3 rounded-2xl border border-slate-200">
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                placeholder="Search staff by name, role, designation, or branch..."
                value={staffSearchQuery}
                onChange={e => setStaffSearchQuery(e.target.value)}
                className="w-full pl-9 pr-3 py-2 bg-white border border-slate-200 rounded-xl text-xs font-semibold text-slate-900 focus:outline-none focus:border-[#00AFD1]"
              />
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setSelectedStaffIds(eligibleStaff.map(s => s.id))}
                className="px-3 py-1.5 rounded-xl bg-white border border-slate-200 text-slate-700 hover:bg-slate-100 text-xs font-bold cursor-pointer"
              >
                Select All
              </button>
              <button
                type="button"
                onClick={() => setSelectedStaffIds([])}
                className="px-3 py-1.5 rounded-xl bg-white border border-slate-200 text-slate-600 hover:bg-slate-100 text-xs font-bold cursor-pointer"
              >
                Clear
              </button>
            </div>
          </div>

          {/* Staff Grid */}
          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3 max-h-[500px] overflow-y-auto pr-1">
            {eligibleStaff
              .filter(s => {
                if (!staffSearchQuery) return true;
                const q = staffSearchQuery.toLowerCase();
                return (
                  s.name.toLowerCase().includes(q) ||
                  (s.role && s.role.toLowerCase().includes(q)) ||
                  (s.designation && s.designation.toLowerCase().includes(q)) ||
                  (s.location && s.location.toLowerCase().includes(q))
                );
              })
              .map(staff => {
                const isSelected = selectedStaffIds.includes(staff.id);
                const assignedCount = leads.filter(l => l.assignedStaffId === staff.id || l.assignedTo === staff.name).length;
                const initials = staff.name.split(' ').map(n => n[0]).slice(0, 2).join('').toUpperCase();

                return (
                  <div
                    key={staff.id}
                    onClick={() => {
                      if (isSelected) {
                        if (selectedStaffIds.length > 1) {
                          setSelectedStaffIds(selectedStaffIds.filter(id => id !== staff.id));
                        }
                      } else {
                        setSelectedStaffIds([...selectedStaffIds, staff.id]);
                      }
                    }}
                    className={`p-3.5 rounded-2xl border transition-all cursor-pointer flex items-center justify-between gap-3 ${
                      isSelected
                        ? 'bg-indigo-50/70 border-indigo-400 shadow-2xs ring-1 ring-indigo-400/30'
                        : 'bg-white border-slate-200 hover:border-slate-300'
                    }`}
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <input
                        type="checkbox"
                        checked={isSelected}
                        onChange={() => {}} // handled by div
                        className="w-4 h-4 rounded text-indigo-600 focus:ring-0 cursor-pointer shrink-0"
                      />

                      <div className="w-8 h-8 rounded-full bg-gradient-to-br from-[#00AFD1] to-cyan-700 text-white font-extrabold text-[10px] flex items-center justify-center shrink-0 shadow-2xs">
                        {initials}
                      </div>

                      <div className="min-w-0">
                        <p className="font-extrabold text-xs text-slate-900 truncate">{staff.name}</p>
                        <p className="text-[10px] text-slate-500 font-medium truncate">
                          {staff.designation || staff.role} · {staff.location || 'Palghar'}
                        </p>
                      </div>
                    </div>

                    <span className="px-2 py-0.5 rounded-lg bg-slate-100 text-slate-700 font-bold text-[10.5px] shrink-0 border border-slate-200">
                      {assignedCount} Leads
                    </span>
                  </div>
                );
              })}
          </div>
        </div>
      )}

      {/* ──────────────────────────────────────────────────────────────────────── */}
      {/* ── STEP 5: REVIEW MATCHING LEADS & EXECUTE TRANSFER ──────────────────── */}
      {/* ──────────────────────────────────────────────────────────────────────── */}
      {currentStep === 5 && (
        <div className="bg-white rounded-3xl border border-slate-200/90 shadow-xs p-6 space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-100 pb-4">
            <div>
              <h3 className="text-base font-black text-slate-900 flex items-center gap-2">
                <CheckCircle2 className="w-5 h-5 text-emerald-600" />
                <span>Final Transfer Summary & Matching Preview</span>
              </h3>
              <p className="text-xs text-slate-500 font-medium">
                Verify the configured matching priorities, target rules, projects, and target employees before executing.
              </p>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setCurrentStep(4)}
                className="px-3.5 py-2 border border-slate-200 text-slate-600 rounded-xl text-xs font-bold hover:bg-slate-50 cursor-pointer"
              >
                Back: Staff
              </button>
              <button
                type="button"
                disabled={isExecuting || selectedStaffIds.length === 0}
                onClick={handleExecuteTransfer}
                className="px-6 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-black transition-all shadow-md cursor-pointer flex items-center gap-2 disabled:opacity-50 disabled:cursor-not-allowed"
              >
                {isExecuting ? (
                  <>
                    <RefreshCw className="w-4 h-4 animate-spin" />
                    <span>Executing & Saving Route...</span>
                  </>
                ) : matchedLeads.length > 0 ? (
                  <>
                    <UserCheck className="w-4 h-4" />
                    <span>Confirm Transfer ({matchedLeads.length} Leads) & Save Persistent Route</span>
                  </>
                ) : (
                  <>
                    <Zap className="w-4 h-4" />
                    <span>Save Active Route Rule for Future Incoming Leads</span>
                  </>
                )}
              </button>
            </div>
          </div>

          {/* Persistent Lead Routing Rule Activation Banner */}
          <div className="bg-gradient-to-r from-emerald-50 via-teal-50 to-cyan-50 border border-emerald-200 p-4 rounded-2xl flex items-start gap-3 shadow-2xs">
            <div className="w-9 h-9 rounded-xl bg-emerald-500 text-white flex items-center justify-center shrink-0 shadow-xs">
              <Zap className="w-5 h-5 text-amber-300" />
            </div>
            <div className="space-y-1">
              <h4 className="text-xs font-black text-emerald-950 flex items-center gap-2">
                <span>Persistent Lead Routing Rule Active</span>
                <span className="text-[9.5px] uppercase font-black px-1.5 py-0.2 rounded bg-emerald-200 text-emerald-900 border border-emerald-300">
                  Auto-Enforced in CRM Engine
                </span>
              </h4>
              <p className="text-[11.5px] text-emerald-900 leading-relaxed font-medium">
                Executing this transfer automatically saves permanent active routing rules into the CRM engine. Any <strong>future incoming leads</strong> from Meta Ads, 99acres, Housing.com, or direct webhooks matching <strong>{selectedProjects.length > 0 ? (selectedProjects.includes('all') ? 'All Projects' : selectedProjects.slice(0, 3).join(', ') + (selectedProjects.length > 3 ? ` +${selectedProjects.length - 3} more` : '')) : 'All Projects'}</strong> and <strong>{selectedSources.length > 0 ? (selectedSources.includes('all') ? 'All Sources' : selectedSources.join(', ')) : 'All Sources'}</strong> will always be automatically assigned to <strong>{selectedStaffIds.map(id => allStaff.find(s => s.id === id)?.name || id).join(', ') || 'Selected Staff'}</strong>.
              </p>
            </div>
          </div>

          {/* 4 Summary Metric Cards */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div className="bg-gradient-to-br from-indigo-50 to-indigo-100/50 p-4 rounded-2xl border border-indigo-200 space-y-1">
              <p className="text-[10.5px] font-black uppercase text-indigo-600 tracking-wider">Matching Leads</p>
              <p className="text-2xl font-black text-indigo-950">{matchedLeads.length}</p>
              <p className="text-[11px] text-indigo-700 font-medium">Derived from CRM database</p>
            </div>

            <div className="bg-gradient-to-br from-cyan-50 to-cyan-100/50 p-4 rounded-2xl border border-cyan-200 space-y-1">
              <p className="text-[10.5px] font-black uppercase text-cyan-700 tracking-wider">Target Staff Group</p>
              <p className="text-2xl font-black text-cyan-950">{selectedStaffIds.length} Members</p>
              <p className="text-[11px] text-cyan-700 font-medium">{intervalMinutes > 0 ? `${intervalMinutes}m gap sequential` : 'Instant transfer'}</p>
            </div>

            <div className="bg-gradient-to-br from-emerald-50 to-emerald-100/50 p-4 rounded-2xl border border-emerald-200 space-y-1">
              <p className="text-[10.5px] font-black uppercase text-emerald-700 tracking-wider">Active Priorities</p>
              <p className="text-2xl font-black text-emerald-950">{priorities.length} Levels</p>
              <p className="text-[11px] text-emerald-700 font-medium">Sell.Do Matching Engine</p>
            </div>

            <div className="bg-gradient-to-br from-purple-50 to-purple-100/50 p-4 rounded-2xl border border-purple-200 space-y-1">
              <p className="text-[10.5px] font-black uppercase text-purple-700 tracking-wider">Sources & Projects</p>
              <p className="text-2xl font-black text-purple-950">{selectedSources.length} S / {selectedProjects.length} P</p>
              <p className="text-[11px] text-purple-700 font-medium">{selectedRuleIds.length} Rules Enforced</p>
            </div>
          </div>

          {/* Priority & Source Breakdown Filter Pills */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-slate-50 p-3.5 rounded-2xl border border-slate-200">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="text-xs font-bold text-slate-700 mr-1">Filter Priority:</span>
              <button
                type="button"
                onClick={() => setPreviewFilterPriority('all')}
                className={`px-3 py-1 rounded-xl text-xs font-bold cursor-pointer transition-all ${
                  previewFilterPriority === 'all'
                    ? 'bg-slate-900 text-white shadow-2xs'
                    : 'bg-white border border-slate-200 text-slate-600 hover:bg-slate-100'
                }`}
              >
                All ({matchedLeads.length})
              </button>
              {priorities.map(p => (
                <button
                  key={p.priorityNumber}
                  type="button"
                  onClick={() => setPreviewFilterPriority(p.priorityNumber)}
                  className={`px-3 py-1 rounded-xl text-xs font-bold cursor-pointer transition-all ${
                    previewFilterPriority === p.priorityNumber
                      ? 'bg-[#00AFD1] text-white shadow-2xs'
                      : 'bg-white border border-slate-200 text-slate-600 hover:bg-slate-100'
                  }`}
                >
                  Priority {p.priorityNumber} ({priorityBreakdown[p.priorityNumber] || 0})
                </button>
              ))}
            </div>

            <div className="flex items-center gap-1.5 flex-wrap">
              <span className="text-xs font-bold text-slate-700 mr-1">Active Sources:</span>
              {selectedSources.slice(0, 4).map(sId => {
                const is99 = sId.toLowerCase().includes('99acres');
                const isMeta = sId.toLowerCase().includes('meta');
                return (
                  <span
                    key={sId}
                    className={`px-2 py-0.5 rounded-lg text-[10.5px] font-black border ${
                      is99 ? 'bg-emerald-50 text-emerald-800 border-emerald-300' :
                      isMeta ? 'bg-blue-50 text-blue-800 border-blue-300' :
                      'bg-white text-slate-700 border-slate-200'
                    }`}
                  >
                    {is99 ? '⚡ 99acres' : isMeta ? '📱 Meta Ads' : sId}
                  </span>
                );
              })}
              {selectedSources.length > 4 && (
                <span className="text-[10px] text-slate-500 font-bold">
                  +{selectedSources.length - 4} more
                </span>
              )}
            </div>
          </div>

          {/* Preview Leads Table */}
          <div className="space-y-3">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <h4 className="font-extrabold text-xs text-slate-800 flex items-center gap-2">
                <Eye className="w-4 h-4 text-[#00AFD1]" />
                <span>Matching Leads Preview List ({previewLeads.length} leads shown)</span>
              </h4>

              <div className="relative w-full sm:w-64">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  placeholder="Filter preview leads..."
                  value={previewSearchQuery}
                  onChange={e => setPreviewSearchQuery(e.target.value)}
                  className="w-full pl-8 pr-2.5 py-1.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-semibold focus:outline-none focus:border-[#00AFD1]"
                />
              </div>
            </div>

            <div className="border border-slate-200 rounded-2xl overflow-hidden shadow-2xs max-h-[420px] overflow-y-auto">
              <table className="w-full text-left text-xs border-collapse">
                <thead className="bg-slate-100/80 sticky top-0 border-b border-slate-200 text-slate-600 font-extrabold uppercase text-[10px] tracking-wider z-10">
                  <tr>
                    <th className="p-3">Priority Level</th>
                    <th className="p-3">Lead Name & Phone</th>
                    <th className="p-3">Project</th>
                    <th className="p-3">Campaign / Source</th>
                    <th className="p-3">Current Assignee</th>
                    <th className="p-3">Rule Scope</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 font-medium">
                  {previewLeads.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="p-8 text-center text-slate-400">
                        No leads match the selected priorities, projects, or scope. Try adjusting criteria in Step 1, 2, or 3.
                      </td>
                    </tr>
                  ) : (
                    previewLeads.map((item, idx) => {
                      const l = item.lead;
                      const isUnassigned = !l.assignedStaffId || l.assignedStaffId === 'unassigned' || !l.assignedTo || l.assignedTo === 'Unassigned';

                      return (
                        <tr key={l.id || idx} className="hover:bg-slate-50/80 transition-colors">
                          <td className="p-3 align-middle">
                            <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-lg bg-indigo-50 text-indigo-700 font-black text-[11px] border border-indigo-200">
                              <span>Priority {item.priorityNumber}</span>
                            </span>
                          </td>
                          <td className="p-3 align-middle">
                            <p className="font-bold text-slate-900">{l.name || 'Unnamed Lead'}</p>
                            <p className="text-[11px] text-slate-500 font-mono">{l.phone || 'N/A'}</p>
                          </td>
                          <td className="p-3 align-middle text-slate-700 font-bold">
                            {item.matchedProject || l.projectInterested || 'All Projects'}
                          </td>
                          <td className="p-3 align-middle">
                            <p className="text-slate-800 font-semibold truncate max-w-[180px]">{item.matchedCampaign || 'Portal Webhook'}</p>
                            {(() => {
                              const s = item.matchedSource || l.source || '';
                              const is99 = s.toLowerCase().includes('99acres');
                              const isMeta = s.toLowerCase().includes('meta') || s.toLowerCase().includes('facebook');
                              const isHousing = s.toLowerCase().includes('housing');
                              const isMagic = s.toLowerCase().includes('magic');
                              return (
                                <span className={`inline-flex items-center gap-1 mt-0.5 px-2 py-0.5 rounded text-[10px] font-black uppercase border ${
                                  is99 ? 'bg-emerald-50 text-emerald-800 border-emerald-300' :
                                  isMeta ? 'bg-blue-50 text-blue-800 border-blue-300' :
                                  isHousing ? 'bg-indigo-50 text-indigo-800 border-indigo-300' :
                                  isMagic ? 'bg-amber-50 text-amber-800 border-amber-300' :
                                  'bg-slate-100 text-slate-700 border-slate-200'
                                }`}>
                                  {is99 && <Zap className="w-2.5 h-2.5 text-emerald-600" />}
                                  {isMeta && <Megaphone className="w-2.5 h-2.5 text-blue-600" />}
                                  <span>{s || 'Direct Portal'}</span>
                                </span>
                              );
                            })()}
                          </td>
                          <td className="p-3 align-middle">
                            {isUnassigned ? (
                              <span className="px-2 py-0.5 rounded-full bg-amber-50 text-amber-700 font-bold text-[10px] border border-amber-200">
                                Unassigned
                              </span>
                            ) : (
                              <span className="text-slate-700 font-semibold truncate max-w-[140px] inline-block">
                                {l.assignedTo}
                              </span>
                            )}
                          </td>
                          <td className="p-3 align-middle text-[11px] text-slate-500 truncate max-w-[140px]">
                            {item.matchedRuleName || 'Custom'}
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
