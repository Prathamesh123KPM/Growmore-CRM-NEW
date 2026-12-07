import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeReengagedConflicts,
  filterReengagedActiveList,
  isLeadExcludedFromReengagedQueue,
} from '../src/utils/reengagedUtils';
import { Lead } from '../src/types';

function makeLead(overrides: Partial<Lead> & Record<string, any> = {}): Lead {
  return {
    id: overrides.id || 'L-1',
    name: overrides.name || 'Sushmita Dhasade',
    phone: overrides.phone || '+91 8169799362',
    email: 'test@example.com',
    budget: '₹50 L',
    propertyType: '2 BHK',
    projectInterested: 'Fia Woods',
    source: 'Facebook',
    assignedTo: 'Nitu Rajbhar',
    status: 'New Lead',
    subStatus: 'Warm',
    priority: 'Medium',
    createdDate: '2026-12-01',
    notes: '',
    followUpHistory: [],
    visitHistory: [],
    changeLogs: [],
    ...overrides,
  } as Lead;
}

test('unworked duplicate leads remain in Re-engaged Leads list until worked', () => {
  const leads = [
    makeLead({ id: 'L-5', status: 'New Lead' }),
    makeLead({ id: 'L-134', status: 'New Lead', projectInterested: 'Prithvi Anand Kuber' }),
  ];

  const conflicts = computeReengagedConflicts(leads);
  assert.equal(conflicts.length, 1);

  const active = filterReengagedActiveList(conflicts);
  assert.equal(active.length, 1);
  assert.equal(active[0].records.length, 2);
});

test('updating or adding any pipeline stage removes the lead from Re-engaged Leads', () => {
  const unworked = makeLead({ id: 'L-19', phone: '9970018028', status: 'New Lead' });
  const stageUpdated = makeLead({ id: 'L-48', phone: '9970018028', status: 'Attempted' });
  const customStageLead = makeLead({ id: 'L-49', phone: '9970018028', status: 'Custom Negotiation' as any });

  assert.equal(isLeadExcludedFromReengagedQueue(unworked), false);
  assert.equal(isLeadExcludedFromReengagedQueue(stageUpdated), true);
  assert.equal(isLeadExcludedFromReengagedQueue(customStageLead), true);

  const conflicts = computeReengagedConflicts([unworked, stageUpdated, customStageLead]);
  const active = filterReengagedActiveList(conflicts);
  assert.equal(active.length, 1);
  assert.equal(active[0].records.length, 1);
  assert.equal(active[0].records[0].rawId, 'L-19');
});

test('setting a follow-up or site visit removes the lead from Re-engaged Leads', () => {
  const baseLead = makeLead({ id: 'L-201', phone: '9820012345', status: 'New Lead' });

  const withFollowup = makeLead({
    id: 'L-202',
    phone: '9820012345',
    status: 'New Lead',
    nextFollowUpDate: '2026-12-08 11:00 AM',
  });

  const withSiteVisit = makeLead({
    id: 'L-203',
    phone: '9820012345',
    status: 'New Lead',
    siteVisitScheduledAt: '2026-12-09 02:00 PM',
  });

  assert.equal(isLeadExcludedFromReengagedQueue(baseLead), false);
  assert.equal(isLeadExcludedFromReengagedQueue(withFollowup), true);
  assert.equal(isLeadExcludedFromReengagedQueue(withSiteVisit), true);

  const activeOnlyAllWorked = filterReengagedActiveList(computeReengagedConflicts([withFollowup, withSiteVisit]));
  assert.equal(activeOnlyAllWorked.length, 0);
});
