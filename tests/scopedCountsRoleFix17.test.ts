import test from 'node:test';
import assert from 'node:assert/strict';
import {
  scopeLeadsByRoleAndBranch,
  getMissedFollowupsMetric,
  getDuplicatesMetric,
  getOverdueFollowups,
  getMissedCalls,
  getNewEnquiries24h,
  getUntouchedLeads
} from '../src/services/crmMetricsService';

// Sample mixed company leads dataset
const mockCompanyLeads: any[] = [
  // Boisar Branch leads (Pooja Pandey - Branch Head emp_3)
  {
    id: 'lead_b1',
    name: 'Rohan Sharma',
    phone: '9820011111',
    branch: 'Boisar',
    assignedStaffId: 'emp_3',
    assignedTo: 'Pooja Pandey',
    status: 'Overdue',
    nextFollowUpDate: '2026-01-01T10:00:00.000Z'
  },
  {
    id: 'lead_b2',
    name: 'Rohan Sharma', // Duplicate of lead_b1
    phone: '9820011111',
    branch: 'Boisar',
    assignedStaffId: 'emp_7',
    assignedTo: 'Manoj Boisar Staff',
    status: 'Scheduled',
    nextFollowUpDate: '2026-12-01T10:00:00.000Z'
  },
  // Virar Branch leads (Arvind Sharma - Branch Head emp_4)
  {
    id: 'lead_v1',
    name: 'Sneha Patil',
    phone: '9820022222',
    branch: 'Virar',
    assignedStaffId: 'emp_4',
    assignedTo: 'Arvind Sharma',
    status: 'Overdue',
    nextFollowUpDate: '2026-01-01T10:00:00.000Z'
  },
  // Telecaller A (emp_10, Nikita, has 2 assigned leads)
  {
    id: 'lead_t1',
    name: 'Ajay Verma',
    phone: '9820033333',
    branch: 'Palghar',
    assignedStaffId: 'emp_10',
    assignedTo: 'Nikita Telecaller',
    status: 'Overdue',
    nextFollowUpDate: '2026-01-01T10:00:00.000Z'
  },
  {
    id: 'lead_t2',
    name: 'Ajay Verma', // Duplicate of lead_t1
    phone: '9820033333',
    branch: 'Palghar',
    assignedStaffId: 'emp_10',
    assignedTo: 'Nikita Telecaller',
    status: 'Scheduled',
    nextFollowUpDate: '2026-12-01T10:00:00.000Z'
  },
  // Telecaller B (emp_99, Neha Telecaller, has 0 assigned leads)
];

test('1. Telecaller / Sales Exec with 0 leads sees strictly 0 counts and badges', () => {
  const telecallerZeroLeads = {
    id: 'emp_99',
    name: 'Neha ZeroLeads',
    role: 'Telecaller',
    location: 'Palghar'
  };

  const scoped = scopeLeadsByRoleAndBranch(mockCompanyLeads, { currentUser: telecallerZeroLeads });
  assert.equal(scoped.length, 0, 'Telecaller with 0 leads must have 0 scoped leads');

  const overdueMetric = getMissedFollowupsMetric(mockCompanyLeads, { currentUser: telecallerZeroLeads });
  assert.equal(overdueMetric.count, 0, 'Telecaller with 0 leads must see 0 overdue followups, not company-wide 51');

  const dupMetric = getDuplicatesMetric(mockCompanyLeads, { currentUser: telecallerZeroLeads });
  assert.equal(dupMetric.conflictCasesCount, 0, 'Telecaller with 0 leads must see 0 duplicate conflicts, not company-wide 20');

  const missedCalls = getMissedCalls(scoped);
  assert.equal(missedCalls.count, 0, 'Missed calls for 0 leads must be 0');

  const newEnq = getNewEnquiries24h(scoped);
  assert.equal(newEnq.count, 0, 'New enquiries for 0 leads must be 0');
});

test('2. Telecaller / Sales Exec with assigned leads sees strictly their own leads, overdue follow-ups, and duplicates', () => {
  const telecallerActive = {
    id: 'emp_10',
    name: 'Nikita Telecaller',
    role: 'Telecaller',
    location: 'Palghar'
  };

  const scoped = scopeLeadsByRoleAndBranch(mockCompanyLeads, { currentUser: telecallerActive });
  assert.equal(scoped.length, 2, 'Nikita must see exactly her 2 assigned leads');

  const overdueMetric = getMissedFollowupsMetric(mockCompanyLeads, { currentUser: telecallerActive });
  assert.equal(overdueMetric.count, 1, 'Nikita must see only her 1 overdue lead (lead_t1)');

  const dupMetric = getDuplicatesMetric(mockCompanyLeads, { currentUser: telecallerActive });
  assert.equal(dupMetric.conflictCasesCount, 1, 'Nikita must see only her 1 duplicate group (lead_t1 & lead_t2)');
});

test('3. Branch Head sees strictly their own branch leads, overdue follow-ups, and duplicates', () => {
  const boisarBranchHead = {
    id: 'emp_3',
    name: 'Pooja Pandey',
    role: 'Branch Head',
    designation: 'Branch Head - Boisar',
    location: 'Boisar'
  };

  const scoped = scopeLeadsByRoleAndBranch(mockCompanyLeads, { currentUser: boisarBranchHead });
  assert.equal(scoped.length, 2, 'Pooja must see all 2 Boisar leads');

  const overdueMetric = getMissedFollowupsMetric(mockCompanyLeads, { currentUser: boisarBranchHead });
  assert.equal(overdueMetric.count, 1, 'Pooja must see only Boisar overdue leads (lead_b1)');

  const dupMetric = getDuplicatesMetric(mockCompanyLeads, { currentUser: boisarBranchHead });
  assert.equal(dupMetric.conflictCasesCount, 1, 'Pooja must see only Boisar duplicate cases (lead_b1 & lead_b2)');
});

test('4. Super Admin / Director sees company-wide counts across all branches and staff', () => {
  const adminUser = {
    id: 'emp_1',
    name: 'Sandeep Sharma',
    role: 'Super Admin',
    location: 'Head Office'
  };

  const scoped = scopeLeadsByRoleAndBranch(mockCompanyLeads, { currentUser: adminUser });
  assert.equal(scoped.length, 5, 'Admin must see all 5 company leads');

  const overdueMetric = getMissedFollowupsMetric(mockCompanyLeads, { currentUser: adminUser });
  assert.equal(overdueMetric.count, 3, 'Admin sees company-wide 3 overdue leads across all branches');

  const dupMetric = getDuplicatesMetric(mockCompanyLeads, { currentUser: adminUser });
  assert.equal(dupMetric.conflictCasesCount, 2, 'Admin sees all 2 duplicate cases across company');
});

test('5. LeadsView duplicate detection logic on userVisibleLeads produces 0 for staff with 0 leads', () => {
  // Replicating LeadsView duplicate detection logic
  function computeDuplicateStats(visibleLeads: any[]) {
    const namePhoneMap = new Map<string, string[]>();
    visibleLeads.forEach(lead => {
      const rawName = (lead.name || '').trim().toLowerCase();
      const rawPhoneDigits = (lead.phone || '').replace(/\D/g, '');
      const normPhone = rawPhoneDigits.length >= 10 ? rawPhoneDigits.slice(-10) : rawPhoneDigits;
      if (rawName && normPhone && normPhone.length >= 10) {
        const npKey = `${rawName}____${normPhone}`;
        if (!namePhoneMap.has(npKey)) namePhoneMap.set(npKey, []);
        namePhoneMap.get(npKey)!.push(lead.id);
      }
    });

    const dupNameAndPhoneLeadIds = new Set<string>();
    namePhoneMap.forEach(ids => {
      if (ids.length > 1) {
        ids.forEach(id => dupNameAndPhoneLeadIds.add(id));
      }
    });

    return {
      totalDuplicateNameAndPhoneCount: dupNameAndPhoneLeadIds.size
    };
  }

  // When staff has 0 leads:
  const staffZeroLeads: any[] = [];
  const statsZero = computeDuplicateStats(staffZeroLeads);
  assert.equal(statsZero.totalDuplicateNameAndPhoneCount, 0, 'Duplicate count must be 0 for staff with 0 leads');
  assert.equal(statsZero.totalDuplicateNameAndPhoneCount > 0 ? `(${statsZero.totalDuplicateNameAndPhoneCount})` : '', '', 'Pill must NOT display (20)');

  // When staff has 2 duplicate leads:
  const staffWithDup = [
    { id: '1', name: 'John Doe', phone: '9820011111' },
    { id: '2', name: 'John Doe', phone: '9820011111' }
  ];
  const statsDup = computeDuplicateStats(staffWithDup);
  assert.equal(statsDup.totalDuplicateNameAndPhoneCount, 2, 'Duplicate count must be 2');
  assert.equal(statsDup.totalDuplicateNameAndPhoneCount > 0 ? `(${statsDup.totalDuplicateNameAndPhoneCount})` : '', '(2)');
});
