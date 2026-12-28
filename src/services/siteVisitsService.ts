import { getCloudLeads } from './cloudLeadState';
import { Lead } from '../types';
import { PRIMARY_LEADS_KEY } from '../utils/crmStorage';
import { formatLeadId } from '../utils/formatUtils';
import { isDateExceeded, parseDateSafe } from '../utils/dateUtils';
import { isBookedLead } from '../leadRouting';
import { isLeadBookedOrTerminalForFollowUp } from '../utils/followUpNotificationUtils';
import { isLeadDeleted } from '../utils/deletedRecords';
import { resolveScheduledSiteVisitDate } from '../utils/dashboardScheduleSummaryUtils';

export interface SiteVisitRecord {
  leadId: string;
  leadName: string;
  phone?: string;
  project: string;
  initiatedBy: string;
  status: 'Pending' | 'Conducted' | 'Scheduled' | 'Missed' | 'Cancelled' | 'Lost' | 'Unqualified' | 'Did Not Visit' | 'Booked';
  activityOwner: string;
  scheduledOn: string;
  createdAt: string;
  conductedOn?: string;
  conductedBy?: string;
  scheduledTime?: string;
  date?: string;
  rawDate: string;
  notes?: string;
  campaign?: string;
  source?: string;
  realLeadId?: string;
  branch?: string;
  location?: string;
  conductedById?: string;
  initiatedById?: string;
}

const MASTER_SITE_VISITS_DATA: SiteVisitRecord[] = [];

export function getSiteVisitBranch(v: SiteVisitRecord): string {
  const explicitBranch = ((v as any).branch || (v as any).location || '').toLowerCase().trim();
  if (explicitBranch) {
    if (explicitBranch.includes('boisar')) return 'Boisar';
    if (explicitBranch.includes('saphale')) return 'Saphale';
    if (explicitBranch.includes('virar')) return 'Virar';
    if (explicitBranch.includes('palghar')) return 'Palghar HO';
  }
  const proj = (v.project || '').toLowerCase();
  const staffName = (v.initiatedBy || v.activityOwner || v.conductedBy || '').toLowerCase();
  const notes = (v.notes || '').toLowerCase();

  if (proj.includes('boisar') || staffName.includes('pooja') || staffName.includes('yogesh') || notes.includes('boisar')) return 'Boisar';
  if (proj.includes('saphale') || staffName.includes('nandani') || notes.includes('saphale')) return 'Saphale';
  if (proj.includes('virar') || staffName.includes('arvind') || staffName.includes('sonal') || notes.includes('virar')) return 'Virar';
  if (proj.includes('palghar') || staffName.includes('shubham') || staffName.includes('sandeep') || staffName.includes('hemlata') || notes.includes('palghar')) return 'Palghar HO';

  // Heuristic mapping for Naigoan / Greenvelly / Smart City
  if (proj.includes('decent') || proj.includes('smart city')) return 'Boisar';
  if (proj.includes('naigoan') || proj.includes('sky') || proj.includes('unique')) return 'Virar';
  if (proj.includes('rajlaxmi') || proj.includes('park')) return 'Saphale';

  return 'Palghar HO';
}

function getStoredCrmLeadsFallback(): Lead[] { return getCloudLeads(); }

function getScheduledSiteVisitDate(lead: any): string | null {
  if (!lead) return null;
  const st = String(lead.status || lead.stage || '').toLowerCase().trim();
  const svNotifLower = String(lead.siteVisitNotificationStatus || '').toLowerCase().trim();
  if (svNotifLower === 'stopped' || svNotifLower === 'completed' || svNotifLower === 'cancelled' || svNotifLower === 'canceled' || svNotifLower === 'conducted') {
    if (!lead.siteVisitScheduledAt) return null;
  }
  return (
    lead.siteVisitScheduledAt ||
    lead.followUpHistory?.find((f: any) => f && f.type === 'Site Visit' && !f.completed && !f.resolved && !f.cancelled && !['cancelled', 'canceled', 'conducted', 'completed', 'done', 'stopped'].includes(String(f.status || '').toLowerCase().trim()))?.nextFollowUpDate ||
    lead.visitHistory?.find((v: any) => v && (v.status === 'Scheduled' || !v.status))?.date ||
    (st === 'visit scheduled' || st === 'site visit' ? lead.nextFollowUpDate : null) ||
    null
  );
}

/**
 * Shared canonical Missed Site Visit predicate matching Dashboard's MISSED SITE VISIT bucket.
 */
export function isLeadMissedSiteVisit(lead: any, now: Date = new Date()): boolean {
  if (!lead || isLeadDeleted(lead) || (lead as any)._mergedIntoLeadId) return false;
  if (isBookedLead(lead) || isLeadBookedOrTerminalForFollowUp(lead)) return false;

  const st = String(lead.status || lead.stage || '').toLowerCase().trim();
  const isTerminalOrDone =
    lead.siteVisitDone === true ||
    st === 'booked' ||
    st === 'deal closed' ||
    st === 'visit done' ||
    st === 'post visit' ||
    st === 'sv done' ||
    st === 'completed' ||
    st === 'did not visit' ||
    st === 'visit cancelled' ||
    st === 'site visit cancelled';
  if (isTerminalOrDone) return false;

  const latestVisitStatus =
    Array.isArray(lead.visitHistory) && lead.visitHistory.length > 0
      ? String(lead.visitHistory[0]?.status || '').toLowerCase().trim()
      : '';
  if (latestVisitStatus === 'conducted' || latestVisitStatus === 'completed' || latestVisitStatus === 'cancelled' || latestVisitStatus === 'canceled' || latestVisitStatus === 'did not visit') {
    return false;
  }

  if (st === 'missed visit' || st === 'missed site visit') return true;
  if (st === 'missed' && (lead.siteVisitScheduledAt || (Array.isArray(lead.visitHistory) && lead.visitHistory.length > 0))) {
    return true;
  }

  const scheduledVisitDate = getScheduledSiteVisitDate(lead);
  if (scheduledVisitDate && isDateExceeded(scheduledVisitDate, now)) {
    return true;
  }
  // Active scheduled site visit (counted on Dashboard Site Visit Schedule) is NOT missed
  if (resolveScheduledSiteVisitDate(lead, now)) {
    return false;
  }

  if (
    Array.isArray(lead.visitHistory) &&
    lead.visitHistory.some(
      (v: any) => v && (v.status === 'Missed' || ((v.status === 'Scheduled' || !v.status) && v.date && isDateExceeded(v.date, now)))
    )
  ) {
    return true;
  }

  if (
    Array.isArray(lead.followUpHistory) &&
    lead.followUpHistory.some(
      (f: any) =>
        f &&
        f.type === 'Site Visit' &&
        !f.completed &&
        !f.resolved &&
        !f.cancelled &&
        (f.status === 'Missed' ||
          (isDateExceeded(f.nextFollowUpDate || f.date, now) &&
            f.status !== 'Conducted' &&
            f.status !== 'Completed' &&
            f.status !== 'Cancelled'))
    )
  ) {
    return true;
  }

  return false;
}

export function getCombinedSiteVisits(
  memoryOverrides?: Record<string, Partial<SiteVisitRecord>>,
  customLeads?: any[],
  now: Date = new Date()
): SiteVisitRecord[] {
  let combined = [...MASTER_SITE_VISITS_DATA];

  try {
    const indexMap = new Map<string, number>();
    combined.forEach((c, idx) => {
      if (c.leadId) indexMap.set(c.leadId.replace('#', '').trim().toLowerCase(), idx);
      if (c.leadName) indexMap.set(c.leadName.trim().toLowerCase(), idx);
    });

    const leadsArray = (customLeads !== undefined) ? customLeads : getStoredCrmLeadsFallback();
    if (Array.isArray(leadsArray)) {
      for (let i = 0; i < leadsArray.length; i++) {
        const rawLead = leadsArray[i];
        if (!rawLead || isLeadDeleted(rawLead) || rawLead._mergedIntoLeadId) continue;
        try {
          const merged = { ...rawLead };

          const staffName = merged.siteVisitConductedByName || merged.assignedTo || merged.user || merged.executive || 'Sandeep Sharma';
          const staffId = merged.assignedStaffId || merged.siteVisitConductedBy;

          const st = String(merged.status || merged.stage || '').toLowerCase().trim();
          const isTerminalNonBookedLead = isLeadBookedOrTerminalForFollowUp(merged) && !isBookedLead(merged);
          const hasSiteVisitHistory = (merged.visitHistory && merged.visitHistory.length > 0) ||
            (merged.followUpHistory && merged.followUpHistory.some((f: any) => f.type === 'Site Visit' || (f.notes || '').toLowerCase().includes('site visit')));

          const activeScheduledDate = isTerminalNonBookedLead ? null : resolveScheduledSiteVisitDate(merged, now);
          const scheduledVisitDate = isTerminalNonBookedLead ? null : (activeScheduledDate || getScheduledSiteVisitDate(merged));
          const isMissedVisit = isLeadMissedSiteVisit(merged, now);

          const isVisitDone = Boolean(activeScheduledDate) || merged.siteVisitDone || st === 'visit done' || st === 'site visit' || st === 'post visit' || st === 'sv done' || st === 'visit scheduled' || isMissedVisit || hasSiteVisitHistory || (!isTerminalNonBookedLead && !!merged.siteVisitScheduledAt);

          if (isVisitDone && !isBookedLead(merged)) {
            const leadName = merged.name || merged.leadName || '';
            if (leadName) {
              const displayLeadId = formatLeadId(merged);

              const latestVisitStatus = Array.isArray(merged.visitHistory) && merged.visitHistory.length > 0
                ? String(merged.visitHistory[0]?.status || '').toLowerCase().trim()
                : '';
              const isExplicitlyConducted =
                !activeScheduledDate &&
                (merged.siteVisitDone === true ||
                  st === 'visit done' ||
                  st === 'sv done' ||
                  latestVisitStatus === 'conducted' ||
                  latestVisitStatus === 'completed' ||
                  (!isMissedVisit && Array.isArray(merged.visitHistory) && merged.visitHistory.some((v: any) => v.status === 'Conducted' || v.status === 'Completed')));
              const isExplicitlyCancelled =
                !activeScheduledDate &&
                !isExplicitlyConducted &&
                !isMissedVisit &&
                (latestVisitStatus === 'cancelled' || latestVisitStatus === 'canceled' || st === 'visit cancelled' || st === 'site visit cancelled');

              let visitStatus: SiteVisitRecord['status'] = 'Pending';
              if (st === 'lost') {
                visitStatus = 'Lost';
              } else if (st === 'unqualified' || st === 'not interested' || st === 'dead / no response') {
                visitStatus = 'Unqualified';
              } else if (isTerminalNonBookedLead) {
                visitStatus = 'Cancelled';
              } else if (activeScheduledDate) {
                visitStatus = 'Pending';
              } else if (isExplicitlyConducted) {
                visitStatus = 'Conducted';
              } else if (isExplicitlyCancelled) {
                visitStatus = 'Cancelled';
              } else if (isMissedVisit) {
                visitStatus = 'Missed';
              } else if (st === 'did not visit' || st === 'cancelled' || latestVisitStatus === 'did not visit') {
                visitStatus = 'Did Not Visit';
              } else if (st === 'booked') {
                visitStatus = 'Booked';
              } else {
                visitStatus = 'Pending';
              }

              const parsedScheduled =
                parseDateSafe(scheduledVisitDate) ||
                (typeof scheduledVisitDate === 'string' && scheduledVisitDate.trim().toLowerCase() === 'today' ? now : null);
              const parsedFallback = parseDateSafe(merged.rawDate) || parseDateSafe(merged.createdAt) || new Date();
              const safeRawDate = (parsedScheduled || parsedFallback).toISOString();

              const visitItem: SiteVisitRecord = {
                leadId: displayLeadId,
                leadName,
                phone: merged.phone || merged.contactNo || '',
                project: merged.projectInterested || merged.project || merged.propertyName || 'Rajlaxmi Park 2025',
                initiatedBy: staffName,
                status: visitStatus,
                activityOwner: staffName,
                conductedBy: staffName,
                scheduledOn: scheduledVisitDate || merged.siteVisitCompletedAt || merged.receivedOn || merged.createdAt || 'Aug 10, 2026',
                createdAt: merged.createdAt || '2026-08-10',
                conductedOn: merged.siteVisitCompletedAt || merged.receivedOn || 'Aug 10, 2026',
                rawDate: safeRawDate,
                notes: merged.notes || merged.requirement || (isMissedVisit ? 'Site visit was scheduled but not conducted on date.' : 'Site visit record (Pending).'),
                campaign: merged.campaign || merged.campaignName || 'Direct Meta Ads',
                source: merged.source || 'Meta Ads',
                realLeadId: rawLead.id || merged.id,
                branch: merged.branch || merged.city || undefined,
                location: merged.location || merged.city || undefined,
                ...({ assignedTo: staffName, assignedStaff: staffName, assignedStaffId: staffId, employee: staffName, telecallerStaffId: merged.telecallerStaffId, telecallerName: merged.telecallerName, realLeadId: rawLead.id || merged.id } as any)
              };

              const keyId = displayLeadId.replace('#', '').trim().toLowerCase();
              const keyName = leadName.trim().toLowerCase();
              const existingIdx = indexMap.has(keyId) ? indexMap.get(keyId)! : (indexMap.has(keyName) ? indexMap.get(keyName)! : -1);

              if (existingIdx >= 0) {
                combined[existingIdx] = { ...combined[existingIdx], ...visitItem };
              } else {
                combined.unshift(visitItem);
                indexMap.set(keyId, 0);
              }
            }
          }
        } catch {}
      }
    }
  } catch (e) { }

  try {
    const overridesMap: Record<string, Partial<SiteVisitRecord>> = memoryOverrides || {};
    if (overridesMap && typeof overridesMap === 'object') {
      Object.keys(overridesMap).forEach(key => {
        const item = overridesMap[key];
        if (item) {
          const cleanKey = key.replace('#', '').trim().toLowerCase();
          const itemLeadIdClean = (item.leadId || '').replace('#', '').trim().toLowerCase();
          const itemNameClean = (item.leadName || '').trim().toLowerCase();

          const existingIdx = combined.findIndex(c => {
            const cId = (c.leadId || '').replace('#', '').trim().toLowerCase();
            const cName = (c.leadName || '').trim().toLowerCase();
            return cId === cleanKey || (itemLeadIdClean && cId === itemLeadIdClean) || (itemNameClean && cName === itemNameClean);
          });

          if (existingIdx === -1 && item.leadId) {
            combined.unshift(item as SiteVisitRecord);
          } else if (existingIdx >= 0) {
            combined[existingIdx] = { ...combined[existingIdx], ...item };
          }
        }
      });
    }
  } catch (e) { }

  const allCrmLeads = (customLeads !== undefined) ? customLeads : getStoredCrmLeadsFallback();
  // Build fast lookup sets of booked & Lost/Unqualified lead identifiers
  const bookedLeadKeys = new Set<string>();
  const terminalStatusByKey = new Map<string, 'Lost' | 'Unqualified' | 'Cancelled'>();
  const addLeadKey = (key: any, terminalLabel?: 'Lost' | 'Unqualified' | 'Cancelled') => {
    const clean = String(key || '').replace('#', '').trim().toLowerCase();
    if (!clean) return;
    if (terminalLabel) {
      terminalStatusByKey.set(clean, terminalLabel);
    } else {
      bookedLeadKeys.add(clean);
    }
  };
  allCrmLeads.forEach((l: any) => {
    if (isBookedLead(l)) {
      addLeadKey(l.id);
      addLeadKey(l.displayId);
      addLeadKey(l.name);
      return;
    }
    if (isLeadBookedOrTerminalForFollowUp(l)) {
      const stLower = String(l.status || l.stage || '').toLowerCase().trim();
      const label: 'Lost' | 'Unqualified' | 'Cancelled' =
        stLower === 'lost'
          ? 'Lost'
          : stLower === 'unqualified' || stLower === 'not interested' || stLower === 'dead / no response'
            ? 'Unqualified'
            : 'Cancelled';
      addLeadKey(l.id, label);
      addLeadKey(l.displayId, label);
      addLeadKey(l.name, label);
      const phone10 = String(l.phone || '').replace(/\D/g, '').slice(-10);
      if (phone10) terminalStatusByKey.set(phone10, label);
    }
  });

  return combined
    .filter(v => {
      if (v.status === 'Booked') return false;
      const cleanId = (v.leadId || '').replace('#', '').trim().toLowerCase();
      const realId = ((v as any).realLeadId || '').replace('#', '').trim().toLowerCase();
      const cleanName = (v.leadName || '').trim().toLowerCase();
      return !bookedLeadKeys.has(cleanId) && !bookedLeadKeys.has(realId) && !bookedLeadKeys.has(cleanName);
    })
    .map(v => {
      const cleanId = (v.leadId || '').replace('#', '').trim().toLowerCase();
      const realId = ((v as any).realLeadId || '').replace('#', '').trim().toLowerCase();
      const cleanName = (v.leadName || '').trim().toLowerCase();
      const phone10 = String(v.phone || '').replace(/\D/g, '').slice(-10);
      const terminalLabel =
        terminalStatusByKey.get(realId) ||
        terminalStatusByKey.get(cleanId) ||
        (phone10 ? terminalStatusByKey.get(phone10) : undefined) ||
        terminalStatusByKey.get(cleanName);
      if (terminalLabel) {
        const vStatusLower = String(v.status || '').toLowerCase().trim();
        if (['pending', 'scheduled', 'missed', 'upcoming', ''].includes(vStatusLower)) {
          return { ...v, status: terminalLabel };
        }
      }
      return v;
    });
}
