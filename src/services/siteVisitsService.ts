import { getCloudLeads } from './cloudLeadState';
import { Lead } from '../types';
import { PRIMARY_LEADS_KEY } from '../utils/crmStorage';
import { formatLeadId } from '../utils/formatUtils';
import { isDateExceeded } from '../utils/dateUtils';
import { isBookedLead } from '../leadRouting';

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

export function getCombinedSiteVisits(memoryOverrides?: Record<string, Partial<SiteVisitRecord>>, customLeads?: any[]): SiteVisitRecord[] {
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
        const merged = { ...rawLead };

        const staffName = merged.siteVisitConductedByName || merged.assignedTo || merged.user || merged.executive || 'Sandeep Sharma';
        const staffId = merged.assignedStaffId || merged.siteVisitConductedBy;

        const st = (merged.status || merged.stage || '').toLowerCase();
        const hasSiteVisitHistory = (merged.visitHistory && merged.visitHistory.length > 0) ||
          (merged.followUpHistory && merged.followUpHistory.some((f: any) => f.type === 'Site Visit' || (f.notes || '').toLowerCase().includes('site visit')));

        const scheduledVisitDate = 
          merged.siteVisitScheduledAt ||
          merged.followUpHistory?.find((f: any) => f.type === 'Site Visit' && f.status !== 'Cancelled')?.nextFollowUpDate || 
          merged.visitHistory?.find((v: any) => v.status === 'Scheduled' || !v.status)?.date || 
          (st === 'visit scheduled' || st === 'site visit' ? merged.nextFollowUpDate : null);

        const isPastScheduled = isDateExceeded(scheduledVisitDate);

        const isVisitStage = st === 'visit scheduled' || st === 'site visit' || st === 'missed visit' || st === 'missed site visit';
        const isMissedVisit = (st === 'missed visit' || st === 'missed site visit' || st === 'missed') || 
          (isVisitStage && !merged.siteVisitDone && isPastScheduled);

        const isVisitDone = merged.siteVisitDone || st === 'visit done' || st === 'site visit' || st === 'post visit' || st === 'sv done' || st === 'visit scheduled' || isMissedVisit || hasSiteVisitHistory || !!merged.siteVisitScheduledAt;

        if (isVisitDone && !isBookedLead(merged)) {
          const leadName = merged.name || merged.leadName || '';
          if (leadName) {
            const displayLeadId = formatLeadId(merged);

            const latestVisitStatus = Array.isArray(merged.visitHistory) && merged.visitHistory.length > 0
              ? String(merged.visitHistory[0]?.status || '').toLowerCase().trim()
              : '';
            const isExplicitlyConducted =
              merged.siteVisitDone === true ||
              st === 'visit done' ||
              st === 'sv done' ||
              latestVisitStatus === 'conducted' ||
              latestVisitStatus === 'completed' ||
              (Array.isArray(merged.visitHistory) && merged.visitHistory.some((v: any) => v.status === 'Conducted' || v.status === 'Completed'));
            const isExplicitlyCancelled =
              !isExplicitlyConducted &&
              (latestVisitStatus === 'cancelled' || latestVisitStatus === 'canceled' || st === 'visit cancelled' || st === 'site visit cancelled');

            let visitStatus: SiteVisitRecord['status'] = 'Pending';
            if (isExplicitlyConducted) {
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
              rawDate: (scheduledVisitDate ? new Date(scheduledVisitDate).toISOString() : null) || merged.rawDate || new Date().toISOString(),
              notes: merged.notes || merged.requirement || (isMissedVisit ? 'Site visit was scheduled but not conducted on date.' : 'Site visit record (Pending).'),
              campaign: merged.campaign || merged.campaignName || 'Direct Meta Ads',
              source: merged.source || 'Meta Ads',
              realLeadId: rawLead.id || merged.id,
              ...({ assignedTo: staffName, assignedStaff: staffName, assignedStaffId: staffId, employee: staffName, realLeadId: rawLead.id || merged.id } as any)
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
  // Build a fast lookup set of booked lead identifiers for O(1) checks instead of O(N*M)
  const bookedLeadKeys = new Set<string>();
  allCrmLeads.forEach((l: any) => {
    if (isBookedLead(l)) {
      if (l.id) bookedLeadKeys.add(String(l.id).replace('#', '').trim().toLowerCase());
      if (l.displayId) bookedLeadKeys.add(String(l.displayId).replace('#', '').trim().toLowerCase());
      if (l.name) bookedLeadKeys.add(String(l.name).trim().toLowerCase());
    }
  });

  return combined.filter(v => {
    if (v.status === 'Booked') return false;
    const cleanId = (v.leadId || '').replace('#', '').trim().toLowerCase();
    const cleanName = (v.leadName || '').trim().toLowerCase();
    return !bookedLeadKeys.has(cleanId) && !bookedLeadKeys.has(cleanName);
  });
}
