import { Lead, LeadLog, Staff } from '../types';
import { getProjectLocation } from '../projectsData';
import { isCasaCityLead, isNeetuOrNitu, LeadRoutingRule } from '../leadRouting';
import { buildConsistentLeadAssignmentUpdate } from './leadAssignmentUtils';
import { isLeadDeleted } from './deletedRecords';
import { formatDateOnly, formatTimeOnly } from './formatUtils';

const WILDCARD_PATTERNS = [
  'all',
  'all projects',
  'all projects (wildcard)',
  'all real estate',
  'all real estate projects',
  'all campaigns',
  'all active',
  'all sources',
  'all lead sources',
  'wildcard',
  'direct portal webhook',
  'direct 99acres webhook',
];

function isWildcardToken(value?: string | null): boolean {
  const clean = String(value || '').toLowerCase().trim();
  if (!clean) return true;
  if (clean.includes('wildcard')) return true;
  return WILDCARD_PATTERNS.some(p => clean === p || clean.startsWith('all active') || clean.startsWith('all projects') || clean.startsWith('all sources') || clean.startsWith('all lead'));
}

function normalizeProjectToken(raw?: string | null): string {
  return String(raw || '')
    .toLowerCase()
    .replace(/^meta ads\s*[—\-:]\s*/i, '')
    .replace(/^fia\s+/i, '')
    .replace(/^shree\s+/i, '')
    .replace(/\(v\d+\)/gi, '')
    .replace(/\(wildcard\)/gi, '')
    .replace(/\([^)]*\)/g, ' ')
    .replace(/vis[hw]+n[an]+th/gi, 'viswanath')
    .replace(/campaign|campagin|leads|form|-copy/gi, '')
    .replace(/[—\-_()[\],.]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function isCasaCityText(value?: string | null): boolean {
  const str = String(value || '');
  return /vis[hw]+n[an]+th/i.test(str) || /casa\s*cit/i.test(str);
}

/**
 * Extracts explicit (non-wildcard) project names configured on a routing rule.
 */
export function extractRouteProjects(rule?: Partial<LeadRoutingRule> | null): string[] {
  if (!rule) return [];
  const rawList: string[] = [];
  if (Array.isArray(rule.projectNames)) {
    rule.projectNames.forEach(p => {
      if (typeof p === 'string') rawList.push(p);
    });
  }
  if (typeof rule.projectName === 'string' && rule.projectName.trim()) {
    rawList.push(rule.projectName);
  }

  const seen = new Set<string>();
  const result: string[] = [];
  for (const item of rawList) {
    const clean = item.trim();
    if (!clean || isWildcardToken(clean)) continue;
    const key = clean.toLowerCase();
    if (!seen.has(key)) {
      seen.add(key);
      result.push(clean);
    }
  }
  return result;
}

/**
 * Resolves the target Staff objects selected on a routing rule in exact order.
 */
export function extractRouteTargetStaff(
  rule?: Partial<LeadRoutingRule> | null,
  allStaff: Staff[] = []
): Staff[] {
  if (!rule) return [];
  const rawIds: string[] = [];
  if (Array.isArray(rule.assignedStaffIds) && rule.assignedStaffIds.length > 0) {
    rule.assignedStaffIds.forEach(id => {
      if (typeof id === 'string' && id.trim()) rawIds.push(id.trim());
    });
  } else if (typeof rule.assignedStaffId === 'string' && rule.assignedStaffId.trim()) {
    rawIds.push(rule.assignedStaffId.trim());
  }

  const rawNames: string[] = [];
  if (Array.isArray(rule.assignedStaffNames) && rule.assignedStaffNames.length > 0) {
    rule.assignedStaffNames.forEach(n => {
      if (typeof n === 'string' && n.trim()) rawNames.push(n.trim());
    });
  } else if (typeof rule.assignedStaffName === 'string' && rule.assignedStaffName.trim()) {
    rule.assignedStaffName
      .split(',')
      .map(n => n.trim())
      .filter(Boolean)
      .forEach(n => rawNames.push(n));
  }

  const seenIds = new Set<string>();
  const resolved: Staff[] = [];

  rawIds.forEach((id, idx) => {
    if (!id || id === 'unassigned' || seenIds.has(id)) return;
    seenIds.add(id);
    const found = allStaff.find(s => s.id === id);
    if (found) {
      resolved.push(found);
      return;
    }
    const fallbackName = rawNames[idx] || rawNames[0] || 'Assigned Employee';
    resolved.push({
      id,
      name: isNeetuOrNitu(fallbackName) ? 'Nitu Rajbhar' : fallbackName,
      email: '',
      role: 'Sales Executive',
      status: 'Active',
    });
  });

  if (resolved.length === 0 && rawNames.length > 0) {
    rawNames.forEach(name => {
      const lower = name.toLowerCase();
      const found = allStaff.find(s => s.name.toLowerCase().trim() === lower);
      if (found && !seenIds.has(found.id)) {
        seenIds.add(found.id);
        resolved.push(found);
      }
    });
  }

  return resolved;
}

/**
 * Checks whether an existing CRM lead belongs to any of the explicitly selected route projects.
 * Never matches deleted or merged leads.
 */
export function doesLeadBelongToRouteProjects(
  lead: Partial<Lead> | null | undefined,
  routeProjects: string[]
): boolean {
  if (!lead || isLeadDeleted(lead) || (lead as any)._mergedIntoLeadId) return false;
  if (String(lead.status || '').toLowerCase().trim() === 'duplicates') return false;
  if (!Array.isArray(routeProjects) || routeProjects.length === 0) return false;

  const rawLeadProj = String(lead.projectInterested || (lead as any).project || '').trim();
  if (!rawLeadProj) return false;

  const leadLower = rawLeadProj.toLowerCase();
  const leadNorm = normalizeProjectToken(rawLeadProj);
  const leadIsCasa = isCasaCityLead(lead) || isCasaCityText(rawLeadProj);

  return routeProjects.some(proj => {
    const cleanProj = String(proj || '').trim();
    if (!cleanProj || isWildcardToken(cleanProj)) return false;

    const projIsCasa = isCasaCityText(cleanProj);
    if (leadIsCasa || projIsCasa) {
      return leadIsCasa && projIsCasa;
    }

    const projLower = cleanProj.toLowerCase();
    if (leadLower === projLower) return true;

    const projNorm = normalizeProjectToken(cleanProj);
    if (projNorm && leadNorm && leadNorm === projNorm) return true;

    if (projNorm.length >= 4 && leadNorm.length >= 4) {
      if (leadNorm.includes(projNorm) || projNorm.includes(leadNorm)) {
        return true;
      }
    }
    return false;
  });
}

function matchesOptionalSourceFilter(lead: Partial<Lead>, rule: Partial<LeadRoutingRule>): boolean {
  const configuredSources = [
    ...(Array.isArray(rule.leadSources) ? rule.leadSources : []),
    ...(typeof rule.leadSource === 'string' && rule.leadSource.trim() ? [rule.leadSource] : []),
  ]
    .map(s => String(s || '').trim())
    .filter(s => s && !isWildcardToken(s));

  if (configuredSources.length === 0) return true;

  const leadSrc = String(lead.source || (lead as any).leadSource || '').toLowerCase().trim();
  if (!leadSrc) return false;

  const isMeta = (s: string) => s.includes('meta') || s.includes('facebook') || s.includes('fb') || s.includes('insta');
  return configuredSources.some(src => {
    const s = src.toLowerCase();
    if (s === leadSrc || leadSrc.includes(s) || s.includes(leadSrc)) return true;
    if (isMeta(s) && isMeta(leadSrc)) return true;
    if (s.includes('99acres') && leadSrc.includes('99acres')) return true;
    if (s.includes('housing') && leadSrc.includes('housing')) return true;
    if (s.includes('magic') && leadSrc.includes('magic')) return true;
    if (s.includes('google') && leadSrc.includes('google')) return true;
    if (s.includes('whatsapp') && leadSrc.includes('whatsapp')) return true;
    if ((s.includes('walk') || s.includes('offline')) && (leadSrc.includes('walk') || leadSrc.includes('offline'))) return true;
    if ((s.includes('channel') || s.includes('cp') || s.includes('partner')) && (leadSrc.includes('channel') || leadSrc.includes('partner'))) return true;
    return false;
  });
}

function matchesOptionalCampaignFilter(lead: Partial<Lead>, rule: Partial<LeadRoutingRule>): boolean {
  const configuredCampaigns = [
    ...(Array.isArray(rule.campaigns) ? rule.campaigns : []),
    ...(typeof rule.campaignOrProject === 'string' && rule.campaignOrProject.trim() ? [rule.campaignOrProject] : []),
  ]
    .map(c => String(c || '').trim())
    .filter(c => c && !isWildcardToken(c) && !c.toLowerCase().includes('webhook'));

  if (configuredCampaigns.length === 0) return true;

  const leadCamp = String((lead as any).campaign || lead.campaignName || '').toLowerCase().trim();
  if (!leadCamp) return false;

  return configuredCampaigns.some(camp => {
    const c = camp.toLowerCase();
    return leadCamp === c || leadCamp.includes(c) || c.includes(leadCamp);
  });
}

function matchesOptionalSubSourceFilter(lead: Partial<Lead>, rule: Partial<LeadRoutingRule>): boolean {
  const subSources = Array.isArray(rule.subSources)
    ? rule.subSources.map(s => String(s || '').trim()).filter(s => s && !isWildcardToken(s))
    : [];
  if (subSources.length === 0) return true;

  const leadSub = String((lead as any).subSource || (lead as any).formName || (lead as any).rawFormName || '').toLowerCase().trim();
  if (!leadSub) return false;
  return subSources.some(ss => {
    const target = ss.toLowerCase();
    return leadSub === target || leadSub.includes(target) || target.includes(leadSub);
  });
}

function matchesOptionalLocationFilter(lead: Partial<Lead>, rule: Partial<LeadRoutingRule>): boolean {
  const locs = [
    ...(Array.isArray(rule.locations) ? rule.locations : []),
    ...(typeof rule.location === 'string' && rule.location.trim() ? rule.location.split(',') : []),
  ]
    .map(l => String(l || '').trim())
    .filter(l => l && !isWildcardToken(l));

  if (locs.length === 0) return true;

  const leadProj = String(lead.projectInterested || (lead as any).project || '').trim();
  const leadLoc = String((lead as any).branch || (lead as any).city || (lead as any).location || '').toLowerCase().trim();
  const derivedLoc = (leadProj ? getProjectLocation(leadProj) : '').toLowerCase().trim();

  return locs.some(loc => {
    const l = loc.toLowerCase();
    return (
      (leadLoc && (leadLoc === l || leadLoc.includes(l) || l.includes(leadLoc))) ||
      (derivedLoc && (derivedLoc === l || derivedLoc.includes(l) || l.includes(derivedLoc)))
    );
  });
}

/**
 * Evaluates whether an existing CRM lead should be assigned by a newly added or activated project route.
 */
export function doesLeadMatchRouteForExistingAssignment(
  lead: Partial<Lead> | null | undefined,
  rule: LeadRoutingRule | null | undefined
): boolean {
  if (!lead || !rule || rule.status !== 'Active') return false;
  const routeProjects = extractRouteProjects(rule);
  if (routeProjects.length === 0) return false;
  if (!doesLeadBelongToRouteProjects(lead, routeProjects)) return false;
  if (!matchesOptionalSourceFilter(lead, rule)) return false;
  if (!matchesOptionalCampaignFilter(lead, rule)) return false;
  if (!matchesOptionalSubSourceFilter(lead, rule)) return false;
  if (!matchesOptionalLocationFilter(lead, rule)) return false;
  return true;
}

export interface AssignExistingLeadsForRouteResult {
  matchedLeads: Lead[];
  updatedLeads: Lead[];
  alreadyAssignedCount: number;
  projectNames: string[];
  staffNames: string[];
}

/**
 * Automatically assigns all existing CRM leads belonging to the selected route's project(s)
 * to the selected employee(s) without creating duplicates or losing existing lead data.
 */
export function assignExistingLeadsForRouteRule(params: {
  leads: Lead[];
  rule: LeadRoutingRule;
  allStaff: Staff[];
  currentUser?: Staff | null;
  nowMs?: number;
}): AssignExistingLeadsForRouteResult {
  const { leads = [], rule, allStaff = [], currentUser, nowMs = Date.now() } = params;

  const projectNames = extractRouteProjects(rule);
  const targetStaffList = extractRouteTargetStaff(rule, allStaff);
  const staffNames = targetStaffList.map(s => (isNeetuOrNitu(s.name) ? 'Nitu Rajbhar' : s.name));

  if (rule.status !== 'Active' || projectNames.length === 0 || targetStaffList.length === 0) {
    return {
      matchedLeads: [],
      updatedLeads: [],
      alreadyAssignedCount: 0,
      projectNames,
      staffNames,
    };
  }

  // Deduplicate input leads by id so we never process or emit duplicate lead records
  const seenIds = new Set<string>();
  const matchedLeads: Lead[] = [];
  for (const lead of leads) {
    if (!lead || !lead.id || seenIds.has(lead.id)) continue;
    if (doesLeadMatchRouteForExistingAssignment(lead, rule)) {
      seenIds.add(lead.id);
      matchedLeads.push(lead);
    }
  }

  const intervalMinutes = Math.max(0, Number(rule.intervalMinutes ?? 0));
  const actorName = currentUser?.name || 'System Admin';
  const actorRole = currentUser?.role || 'Super Admin';
  const updatedLeads: Lead[] = [];
  let alreadyAssignedCount = 0;

  matchedLeads.forEach((lead, idx) => {
    const rawTarget = targetStaffList[idx % targetStaffList.length];
    const normalizedTargetName = isNeetuOrNitu(rawTarget.name) ? 'Nitu Rajbhar' : rawTarget.name;
    const targetStaff: Staff =
      rawTarget.id === 'emp_9' || isNeetuOrNitu(rawTarget.name)
        ? { ...rawTarget, id: 'emp_9', name: 'Nitu Rajbhar' }
        : rawTarget;

    const existingRuleId = String((lead as any).routedRuleId || '');
    const isAlreadyAssignedToTarget =
      lead.assignedStaffId === targetStaff.id &&
      String(lead.assignedTo || '').trim().toLowerCase() === normalizedTargetName.toLowerCase();

    if (isAlreadyAssignedToTarget && existingRuleId === rule.id) {
      alreadyAssignedCount++;
      return;
    }

    const staggeredMs =
      targetStaffList.length > 1 && intervalMinutes > 0
        ? nowMs + idx * intervalMinutes * 60 * 1000
        : nowMs;
    const stampDate = new Date(staggeredMs);
    const dateStr = formatDateOnly(stampDate);
    const timeStr = formatTimeOnly(stampDate);

    const leadProject = String(lead.projectInterested || (lead as any).project || projectNames[0] || '').trim();
    const assignmentPatch = buildConsistentLeadAssignmentUpdate({
      baseLead: lead,
      projectInterested: leadProject,
      targetStaff,
      leadBranch: lead.branch,
    });

    const detailMsg = `Automatically assigned existing project lead (${leadProject || projectNames.join(', ')}) to ${normalizedTargetName} via route '${rule.routeName}'.`;

    const existingHistory = Array.isArray(lead.activityHistory) ? lead.activityHistory : [];
    const hasRecentSameRuleAct = existingHistory.some(
      h =>
        h &&
        String(h.action || '').includes('Route Assigned') &&
        String(h.details || '').includes(`'${rule.routeName}'`) &&
        String(h.details || '').includes(normalizedTargetName)
    );
    const nextActivityHistory = hasRecentSameRuleAct
      ? existingHistory
      : [
          {
            id: `act_route_${nowMs}_${idx}_${lead.id}`,
            date: dateStr,
            time: timeStr,
            action: 'Route Assigned (Project Rule)',
            user: actorName,
            details: detailMsg,
          },
          ...existingHistory,
        ];

    const existingChangeLogs: LeadLog[] = Array.isArray(lead.changeLogs) ? lead.changeLogs : [];
    const hasSameRuleChangeLog = existingChangeLogs.some(
      c =>
        c &&
        c.action === `Assigned to ${normalizedTargetName}` &&
        String(c.details || '').includes(`'${rule.routeName}'`)
    );
    const nextChangeLogs: LeadLog[] = hasSameRuleChangeLog
      ? existingChangeLogs
      : [
          {
            id: `log_route_${nowMs}_${idx}_${lead.id}`,
            timestamp: `${dateStr}, ${timeStr}`,
            user: actorName,
            role: actorRole,
            action: `Assigned to ${normalizedTargetName}`,
            details: detailMsg,
          },
          ...existingChangeLogs,
        ];

    // Preserve every existing property on the lead without truncating history, notes, visits, followups, or bookings
    const updatedLead: Lead = {
      ...lead,
      ...assignmentPatch,
      routedRuleId: rule.id,
      routedAtMs: staggeredMs,
      updatedAt: new Date(nowMs).toISOString(),
      activityHistory: nextActivityHistory,
      changeLogs: nextChangeLogs,
    };

    updatedLeads.push(updatedLead);
  });

  return {
    matchedLeads,
    updatedLeads,
    alreadyAssignedCount,
    projectNames,
    staffNames,
  };
}
