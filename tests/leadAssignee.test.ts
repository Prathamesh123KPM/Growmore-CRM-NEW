import { test } from 'node:test';
import assert from 'node:assert/strict';
import { matchesLeadAssignee, matchesLeadVisitParticipant, getUserScopedLeads } from '../src/leadRouting';
import type { Lead, Staff } from '../src/types';
const pooja = { id: 'emp_3', name: 'Pooja Pandey', role: 'Sales Manager', designation: 'Branch Head Boisar', location: 'Boisar' } as Staff;
const yogesh = { id: 'emp_7', name: 'Yogesh Sharma', role: 'Sales Executive', location: 'Boisar' } as Staff;
const lead = (fields: Partial<Lead>) => ({ id: 'test', name: 'Synthetic', branch: 'Boisar', ...fields } as Lead);
test('explicit Pooja filter excludes Yogesh despite Pooja activity attribution', () => {
  assert.equal(matchesLeadAssignee(lead({assignedStaffId: yogesh.id, assignedTo: yogesh.name, telecallerStaffId: pooja.id, telecallerName: pooja.name, salesExecutiveStaffId: pooja.id}), pooja), false);
});
test('authoritative current assignee ID overrides conflicting names', () => {
  assert.equal(matchesLeadAssignee(lead({assignedStaffId: yogesh.id, assignedTo: pooja.name}), pooja), false);
  assert.equal(matchesLeadAssignee(lead({assignedStaffId: pooja.id, assignedTo: yogesh.name}), pooja), true);
});
test('legacy full names normalize case, spaces and designation only', () => {
  assert.equal(matchesLeadAssignee(lead({assignedTo: ' POOJA  PANDEY (Boisar) '}), pooja), true);
  for (const name of ['', 'Pooja', 'Pooja Pandey Other', 'Unassigned', 'Unassigned Queue']) assert.equal(matchesLeadAssignee(lead({assignedTo: name}), pooja), false);
});
test('unassigned IDs and telecaller-only leads do not match explicit assignee', () => {
  assert.equal(matchesLeadAssignee(lead({assignedStaffId:'unassigned', assignedTo: pooja.name}), pooja), false);
  assert.equal(matchesLeadAssignee(lead({telecallerStaffId: pooja.id}), pooja), false);
  assert.equal(matchesLeadAssignee(null, pooja), false);
});
test('known Neetu/Nitu full-name alias is retained without broad alias matching', () => {
  const nitu = {id:'emp_9',name:'Nitu Rajbhar'};
  assert.equal(matchesLeadAssignee(lead({assignedTo:'Neetu Rajbhar'}), nitu), true);
  assert.equal(matchesLeadAssignee(lead({assignedTo:'Neetu Other'}), nitu), false);
});

test('branch visibility and explicit assignee are separate scopes', () => {
  const team = [lead({id:'yogesh', assignedStaffId:yogesh.id, assignedTo:yogesh.name}), lead({id:'pooja', assignedStaffId:pooja.id, assignedTo:pooja.name})];
  const visible = getUserScopedLeads(team, pooja);
  assert.equal(visible.length, 2);
  assert.deepEqual(visible.filter(l => matchesLeadAssignee(l, pooja)).map(l => l.id), ['pooja']);
});

test('completed visits do not gain ownership through blank or partial names', () => {
  for (const assignedTo of ['', 'Pooja']) {
    const visit = lead({status:'Visit done',assignedTo});
    assert.equal(matchesLeadVisitParticipant(visit, pooja), false);
    assert.equal(getUserScopedLeads([visit], pooja).length, 0);
  }
});
test('completed visit current assignee and recorded conductor retain ownership', () => {
  assert.equal(matchesLeadVisitParticipant(lead({assignedStaffId:pooja.id}), pooja), true);
  assert.equal(matchesLeadVisitParticipant(lead({assignedStaffId:yogesh.id,siteVisitConductedBy:pooja.id}), pooja), true);
  assert.equal(matchesLeadVisitParticipant(lead({assignedStaffId:yogesh.id,assignedTo:pooja.name}), pooja), false);
  assert.equal(matchesLeadVisitParticipant(lead({}), {id:'',name:''}), false);
});
