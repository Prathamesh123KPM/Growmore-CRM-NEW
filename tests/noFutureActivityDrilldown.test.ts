import test from 'node:test';
import assert from 'node:assert/strict';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { SmartListLeadsPage } from '../src/pages/leads/LeadsPages';
import { getSharedCrmMetrics, getUntouchedLeadsMetric } from '../src/services/crmMetricsService';
import { getUserScopedLeads } from '../src/leadRouting';
import { RAW_STAFF_LIST } from '../src/data';
import type { Lead } from '../src/types';
const admin = RAW_STAFF_LIST.find(staff => staff.id === 'emp_1')!;
const lead = (id: string, extra = {}) => ({ id, name: id, phone: '9820012345', status: 'Attempted', createdAt: '2026-01-01T00:00:00Z', ...extra }) as Lead;

test('dashboard and rendered No Future Activity drilldown both include all 3,100 eligible leads, including historical records', () => {
  const records = Array.from({ length: 3100 }, (_, index) => lead(`eligible_${index}`, {
    createdAt: index < 71 ? new Date().toISOString() : '2026-01-01T00:00:00Z'
  }));
  records.push(lead('booked', { status: 'Booked' }), lead('won', { status: 'Deal Closed' }),
    lead('future_followup', { nextFollowUpDate: '2099-01-01T10:00:00+05:30' }),
    lead('future_visit', { status: 'Visit Scheduled', nextFollowUpDate: '2099-01-01T10:00:00+05:30' }));
  const dashboard = getSharedCrmMetrics(records, { currentUser: admin }).noFutureActivity;
  const drilldown = getUntouchedLeadsMetric(getUserScopedLeads(records, admin, true));
  assert.equal(dashboard.count, 3100);
  assert.deepEqual(drilldown.leadIds, dashboard.leadIds);
  assert.ok(drilldown.leadIds.has('eligible_3099'), 'Historical leads must not be hidden');
  const html = renderToStaticMarkup(React.createElement(SmartListLeadsPage, {
    type: 'untouched', title: 'No Feature Activity', description: '', currentUser: admin, leads: records
  }));
  assert.match(html, /3100 Leads/);
  assert.doesNotMatch(html, /71 Leads/);
});

test('the drilldown keeps employee authorization and excludes booked/future activity records', () => {
  const employee = RAW_STAFF_LIST.find(staff => staff.role === 'Telecaller')!;
  assert.ok(employee);
  const records = [
    lead('old_owned', { assignedStaffId: employee.id, assignedTo: employee.name }),
    lead('old_other', { assignedStaffId: 'another_employee', assignedTo: 'Another Employee' }),
    lead('owned_booked', { assignedStaffId: employee.id, assignedTo: employee.name, status: 'Booked' }),
    lead('owned_scheduled', { assignedStaffId: employee.id, assignedTo: employee.name, nextFollowUpDate: '2099-01-01' })
  ];
  const dashboard = getSharedCrmMetrics(records, { currentUser: employee }).noFutureActivity;
  const drilldown = getUntouchedLeadsMetric(getUserScopedLeads(records, employee, false));
  assert.deepEqual(drilldown.leadIds, dashboard.leadIds);
  assert.deepEqual([...drilldown.leadIds], ['old_owned']);
});
