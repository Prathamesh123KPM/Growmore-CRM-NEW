import { Lead } from '../types';
import { formatDate, formatDateOnly, formatLeadId } from './formatUtils';

export interface ReengagedRecordItem {
  id: string;
  rawId: string;
  leadObj: Lead;
  name: string;
  phone: string;
  email: string;
  source: string;
  project: string;
  owner: string;
  date: string;
  rawDate?: string;
  stage: string;
}

export interface ReengagedConflictItem {
  id: string;
  matchType: string;
  matchVariant: 'rose' | 'amber' | 'indigo' | 'emerald';
  phoneKey: string;
  reason: string;
  assignedOwners: string[];
  records: ReengagedRecordItem[];
  isVirar?: boolean;
  isPalghar?: boolean;
  targetBranch?: 'Virar' | 'Palghar' | 'Boisar' | 'Saphale';
  suggestedHead?: string;
}

export const BASELINE_PHONE_DUPLICATES = [
  {
    phoneKey: '9820011223',
    lead1: { id: '# 3012', name: 'Ramesh Shah', phone: '+91 98200 11223', email: 'ramesh.shah@gmail.com', source: 'Meta Ads', project: 'Shree Super Homez', owner: 'Nilesh Bhagat', date: 'Jul 1, 2026', stage: 'Prospect' },
    lead2: { id: '# 3049', name: 'Ramesh Shah', phone: '+91 98200 11223', email: 'ramesh.shah@gmail.com', source: 'Walk-in Form', project: 'Shree Super Homez', owner: 'Unassigned Queue', date: 'Jul 23, 2026', stage: 'New Lead' }
  },
  {
    phoneKey: '9833144552',
    lead1: { id: '# 30237', name: 'Pragya (Owner)', phone: '+91 98331 44552', email: 'pragya.v@gmail.com', source: 'Housing Campaigns', project: 'Shree Super Homez', owner: 'Nilesh Bhagat', date: 'Jul 1, 2026', stage: 'Prospect' },
    lead2: { id: '# 30288', name: 'Pragya Verma', phone: '+91 98331 44552', email: 'pragya.verma@gmail.com', source: 'Meta Ads', project: 'Shree Super Homez', owner: 'Nitu Rajbhar', date: 'Jul 14, 2026', stage: 'Prospect' }
  },
  {
    phoneKey: '9769988112',
    lead1: { id: '# 28580', name: 'Kantilal Solanki', phone: '+91 97699 88112', email: 'kantilal.solanki@outlook.com', source: 'Organic Search', project: 'Vinay Unique Sky', owner: 'Nilesh Bhagat', date: 'Jun 3, 2026', stage: 'Opportunity' },
    lead2: { id: '# 29104', name: 'Kantilal S', phone: '+91 97699 88112', email: 'ksolanki@yahoo.com', source: 'Channel Partner (CP-20)', project: 'Vinay Unique Sky', owner: 'Arvind Sharma', date: 'Jul 10, 2026', stage: 'New Lead' }
  },
  {
    phoneKey: '9821155667',
    lead1: { id: '# 23508', name: 'Vinodwaikar', phone: '+91 98211 55667', email: 'vinod.waikar@gmail.com', source: 'Housing Campaigns', project: 'Paramount Enclave', owner: 'Nilesh Bhagat', date: 'Mar 12, 2026', stage: 'Opportunity' },
    lead2: { id: '# 28990', name: 'Vinod Waikar', phone: '+91 98211 55667', email: 'vinod.waikar@gmail.com', source: 'Site Walk-in Form', project: 'Paramount Enclave', owner: 'Shubham Pandey', date: 'Jun 28, 2026', stage: 'Prospect' }
  },
  {
    phoneKey: '9920433211',
    lead1: { id: '# 28399', name: 'Rana Harnam Singh', phone: '+91 99204 33211', email: 'harnam.singh@gmail.com', source: 'Housing.com', project: 'Super Home Harmony', owner: 'Nilesh Bhagat', date: 'May 31, 2026', stage: 'Prospect' },
    lead2: { id: '# 29811', name: 'Harnam Singh', phone: '+91 99204 33211', email: 'harnamsingh99@gmail.com', source: 'Magicbricks Portal', project: 'Super Home Harmony', owner: 'Hemlata Sharma', date: 'Jul 20, 2026', stage: 'New Lead' }
  },
  {
    phoneKey: '9870022334',
    lead1: { id: '# 30254', name: 'Murli Kandu', phone: '+91 98700 22334', email: 'murlikandu@gmail.com', source: 'Facebook Campaign', project: 'Sky City Virar', owner: 'Nilesh Bhagat', date: 'Jul 2, 2026', stage: 'Prospect' },
    lead2: { id: '# 30310', name: 'M. K. Kandu', phone: '+91 98700 22334', email: 'murlikandu@gmail.com', source: 'Google Search Ads', project: 'Sky City Virar', owner: 'Pooja Pandey', date: 'Jul 18, 2026', stage: 'New Lead' }
  }
];

export function computeReengagedConflicts(realLeads: Lead[]): ReengagedConflictItem[] {
  if (!realLeads || realLeads.length === 0) return [];
  const list: ReengagedConflictItem[] = [];
  const seenCaseKeys = new Set<string>();

  // 1. Detect all duplicate phone numbers from all CRM leads
  const phoneMap: Record<string, Lead[]> = {};
  realLeads.forEach(l => {
    const raw = (l.phone || (l as any).contactNo || '').replace(/\D/g, '');
    const p = raw.length >= 10 ? raw.slice(-10) : raw;
    if (p && p.length >= 7) {
      if (!phoneMap[p]) phoneMap[p] = [];
      if (!phoneMap[p].some(existing => existing.id === l.id)) {
        phoneMap[p].push(l);
      }
    }
  });

  let autoId = 101;
  Object.entries(phoneMap).forEach(([phoneKey, leadsList]) => {
    if (leadsList.length > 1) {
      const owners = Array.from(new Set(leadsList.map(item => item.assignedTo || (item as any).assignedStaff || 'Unassigned Queue'))).filter(Boolean);
      const projects = Array.from(new Set(leadsList.map(item => item.projectInterested || item.project || 'Project'))).filter(Boolean);

      // Check if duplicate inquiry belongs to Virar or Palghar (Pointer 9)
      const isVirar = leadsList.some(l => {
        const text = `${l.projectInterested || ''} ${l.project || ''} ${l.city || ''} ${l.branch || ''} ${l.campaign || ''} ${l.source || ''}`.toLowerCase();
        return text.includes('virar');
      });

      const isPalghar = leadsList.some(l => {
        const text = `${l.projectInterested || ''} ${l.project || ''} ${l.city || ''} ${l.branch || ''} ${l.campaign || ''} ${l.source || ''}`.toLowerCase();
        return text.includes('palghar') || text.includes('bafna') || text.includes('rajlaxmi');
      });

      let targetBranch: 'Virar' | 'Palghar' | 'Boisar' | 'Saphale' = 'Boisar';
      let suggestedHead = 'Pooja Pandey';
      let matchVariant: 'rose' | 'amber' | 'indigo' | 'emerald' = 'rose';

      if (isVirar) {
        targetBranch = 'Virar';
        suggestedHead = 'Arvind Sharma';
        matchVariant = 'indigo';
      } else if (isPalghar) {
        targetBranch = 'Palghar';
        suggestedHead = 'Shubham Pandey';
        matchVariant = 'emerald';
      }

      seenCaseKeys.add(phoneKey);
      list.push({
        id: `CONF-${autoId++}`,
        matchType: isVirar ? 'Virar Re-engaged Lead' : (isPalghar ? 'Palghar Re-engaged Lead' : '100% Phone Match'),
        matchVariant,
        phoneKey,
        reason: isVirar
          ? `📍 Virar Territory Re-engaged Lead (+91 ${phoneKey}) across ${leadsList.length} inquiries. Suggested Route: Arvind Sharma (Virar Branch)`
          : (isPalghar
            ? `📍 Palghar Territory Re-engaged Lead (+91 ${phoneKey}) across ${leadsList.length} inquiries. Suggested Route: Shubham Pandey (Palghar Branch)`
            : `Matching Phone Number (+91 ${phoneKey}) across ${leadsList.length} duplicate CRM lead entries (${projects.join(', ')})`),
        assignedOwners: owners.length > 0 ? owners : ['Unassigned Queue'],
        isVirar,
        isPalghar,
        targetBranch,
        suggestedHead,
        records: leadsList.map(item => ({
          id: formatLeadId(item),
          rawId: item.id,
          leadObj: item,
          name: item.name,
          phone: item.phone || (item as any).contactNo || `+91 ${phoneKey}`,
          email: item.email || 'N/A',
          source: item.source || (item as any).campaign || 'Facebook',
          project: item.projectInterested || item.project || 'Growmore Project',
          owner: item.assignedTo || (item as any).assignedStaff || 'Unassigned Queue',
          date: item.createdDate ? formatDateOnly(item.createdDate) : (item.createdAt ? formatDateOnly(item.createdAt) : 'Recent'),
          rawDate: item.createdDate || item.createdAt || item.fetchedAt,
          stage: item.status || 'New Lead'
        }))
      });
    }
  });

  // 2. Also detect duplicate customer names for leads not yet captured in phone groups
  const nameMap: Record<string, Lead[]> = {};
  realLeads.forEach(l => {
    const rawName = (l.name || '').trim().toLowerCase();
    if (rawName && rawName.length >= 3) {
      if (!nameMap[rawName]) nameMap[rawName] = [];
      if (!nameMap[rawName].some(existing => existing.id === l.id)) {
        nameMap[rawName].push(l);
      }
    }
  });

  Object.entries(nameMap).forEach(([nameKey, leadsList]) => {
    if (leadsList.length > 1) {
      const alreadyCaptured = leadsList.every(l => {
        const rawDigits = (l.phone || '').replace(/\D/g, '');
        const p = rawDigits.length >= 10 ? rawDigits.slice(-10) : rawDigits;
        return p && seenCaseKeys.has(p);
      });

      if (!alreadyCaptured) {
        const owners = Array.from(new Set(leadsList.map(item => item.assignedTo || (item as any).assignedStaff || 'Unassigned Queue'))).filter(Boolean);
        const projects = Array.from(new Set(leadsList.map(item => item.projectInterested || item.project || 'Project'))).filter(Boolean);
        const firstLeadPhone = (leadsList[0].phone || '').replace(/\D/g, '').slice(-10) || nameKey;

        list.push({
          id: `CONF-${autoId++}`,
          matchType: 'Same Customer Name Duplicate',
          matchVariant: 'amber',
          phoneKey: firstLeadPhone,
          reason: `Matching Customer Name ("${leadsList[0].name}") across ${leadsList.length} inquiries (${projects.join(', ')})`,
          assignedOwners: owners.length > 0 ? owners : ['Unassigned Queue'],
          records: leadsList.map(item => ({
            id: formatLeadId(item),
            rawId: item.id,
            leadObj: item,
            name: item.name,
            phone: item.phone || (item as any).contactNo || 'N/A',
            email: item.email || 'N/A',
            source: item.source || (item as any).campaign || 'Facebook',
            project: item.projectInterested || item.project || 'Growmore Project',
            owner: item.assignedTo || (item as any).assignedStaff || 'Unassigned Queue',
            date: item.createdDate ? formatDateOnly(item.createdDate) : (item.createdAt ? formatDateOnly(item.createdAt) : 'Recent'),
            rawDate: item.createdDate || item.createdAt || item.fetchedAt,
            stage: item.status || 'New Lead'
          }))
        });
      }
    }
  });

  return list;
}

const INITIAL_UNWORKED_REENGAGED_STAGES = new Set([
  '',
  'new lead',
  'new',
  'untouched',
  'enquiry',
]);

const SCHEDULED_FOLLOWUP_STATUSES = new Set([
  'pending',
  'scheduled',
  'upcoming',
  'rescheduled',
  'missed',
]);

/**
 * Returns true when a lead should be removed from the active Re-engaged Leads list:
 * - Any stage has been added or updated beyond the initial unworked stage (`New Lead`)
 * - Any follow-up is scheduled / active (`nextFollowUpDate`, `lastFollowUp`, or uncancelled followUpHistory entry)
 * - Any site visit is scheduled or completed (`siteVisitScheduledAt`, `siteVisitDone`, `visitHistory`)
 */
export function isLeadExcludedFromReengagedQueue(lead: any): boolean {
  if (!lead) return true;

  // 1. Any scheduled or completed Site Visit
  if (lead.siteVisitDone === true) return true;
  if (lead.siteVisitScheduledAt && String(lead.siteVisitScheduledAt).trim() && lead.siteVisitScheduledAt !== 'undefined') {
    return true;
  }
  if (Array.isArray(lead.visitHistory) && lead.visitHistory.some((v: any) => v && String(v.status || '').toLowerCase().trim() !== 'cancelled')) {
    return true;
  }

  // 2. Any active follow-up date or record
  if (lead.nextFollowUpDate && String(lead.nextFollowUpDate).trim() && lead.nextFollowUpDate !== 'undefined') {
    return true;
  }
  if (lead.lastFollowUp && String((lead.lastFollowUp as any).status || '').toLowerCase().trim() !== 'cancelled') {
    return true;
  }
  if (Array.isArray(lead.followUpHistory)) {
    const hasFollowupOrVisitEntry = lead.followUpHistory.some((f: any) => {
      if (!f || f.cancelled) return false;
      const fSt = String(f.status || '').toLowerCase().trim();
      if (fSt === 'cancelled') return false;
      const fType = String(f.type || '').toLowerCase().trim();
      if (fType === 'site visit') return true;
      return Boolean(f.nextFollowUpDate || f.scheduledTime || f.targetTimestamp) || SCHEDULED_FOLLOWUP_STATUSES.has(fSt);
    });
    if (hasFollowupOrVisitEntry) return true;
  }

  // 3. Any stage added or updated beyond initial New Lead
  const st = String(lead.status || lead.stage || '').trim().toLowerCase();
  if (!INITIAL_UNWORKED_REENGAGED_STAGES.has(st)) {
    return true;
  }

  return false;
}

/**
 * Filters conflict groups to keep only active re-engaged leads whose stage has not
 * been updated and which have no follow-up or site visit scheduled.
 */
export function filterReengagedActiveList(conflicts: ReengagedConflictItem[]): ReengagedConflictItem[] {
  if (!Array.isArray(conflicts)) return [];
  const active: ReengagedConflictItem[] = [];
  for (const item of conflicts) {
    const remainingRecords = (item.records || []).filter(rec => !isLeadExcludedFromReengagedQueue(rec.leadObj || rec));
    if (remainingRecords.length > 0) {
      active.push({
        ...item,
        records: remainingRecords,
      });
    }
  }
  return active;
}

/**
 * Updates existing CRM lead when a re-engaged duplicate arrives (Pointer 8)
 */
export function handleReengagedLeadIngestion(existingLead: Lead, incomingData: Partial<Lead>): Lead {
  const statusLower = String(existingLead.status || '').toLowerCase().trim();
  const isLockedTerminal =
    statusLower === 'lost' ||
    statusLower === 'unqualified' ||
    statusLower === 'booked' ||
    statusLower === 'booking' ||
    statusLower === 'booking done' ||
    statusLower === 'bookings done' ||
    statusLower === 'deal closed' ||
    statusLower === 'won' ||
    statusLower === 'booking pending approval';

  // Once a lead enters Unqualified, Lost, or Booking stage, it must stay in that stage
  // unless explicitly changed by an authorized user.
  const preservedStatus = existingLead.status;
  const nowStr = formatDate(new Date());

  const reengagedNote = `\n[Re-engaged Lead: ${nowStr}] Customer submitted new inquiry via ${incomingData.source || incomingData.campaign || 'Campaign'}. Interested in ${incomingData.projectInterested || incomingData.project || existingLead.projectInterested}.`;

  const newLog = {
    id: `log_reengaged_${Date.now()}`,
    action: `🔄 Lead Re-engaged`,
    timestamp: nowStr,
    user: 'System Ingestion Engine',
    details: `Customer re-inquired from ${incomingData.source || incomingData.campaign || 'Ad Campaign'}${isLockedTerminal ? ` (Stage preserved as ${existingLead.status})` : ''}`
  };

  return {
    ...existingLead,
    status: preservedStatus,
    notes: (existingLead.notes || '') + reengagedNote,
    changeLogs: [newLog, ...(existingLead.changeLogs || [])]
  };
}
