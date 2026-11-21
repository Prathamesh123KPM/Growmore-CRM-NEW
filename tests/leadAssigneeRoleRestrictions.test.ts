import { test } from 'node:test';
import assert from 'node:assert/strict';
import { getAllowedAssignees, isLeadAssigneeAllowed, isSuperAdminOrDirector } from '../src/auth/permissionService';
import { RAW_STAFF_LIST } from '../src/data';
import type { Staff } from '../src/types';

// Representative staff profiles
const mdSandeep: Staff = {
  id: 'emp_1',
  name: 'Sandeep Sharma',
  role: 'Super Admin',
  designation: 'MD & CEO',
  location: 'Head Office',
  email: 'sandeep@growmore.com',
  status: 'Active'
};

const dirHemlata: Staff = {
  id: 'emp_2',
  name: 'Hemlata Sharma',
  role: 'Director',
  designation: 'Director',
  location: 'Head Office',
  email: 'hemlata.sharma@growmore.com',
  status: 'Active'
};

// Boisar Branch Staff
const boiserTelecallerPuspa: Staff = {
  id: 'emp_18',
  name: 'Puspa Gupta',
  role: 'Telecaller',
  designation: 'Telecaller',
  location: 'Boisar',
  email: 'puspa@growmore.com',
  status: 'Active'
};

const boiserSalesExecYogesh: Staff = {
  id: 'emp_7',
  name: 'Yogesh Sharma',
  role: 'Sales Executive',
  designation: 'Sales Executive',
  location: 'Boisar',
  email: 'yogesh@growmore.com',
  status: 'Active'
};

// Virar Branch Staff
const virarTelecallerVaibhavi: Staff = {
  id: 'emp_16',
  name: 'Vaibhavi Mehar',
  role: 'Telecaller',
  designation: 'Telecaller',
  location: 'Virar',
  email: 'vaibhavi@growmore.com',
  status: 'Active'
};

test('Telecaller dropdown excludes MD Sandeep Sharma and Director Hemlata Sharma', () => {
  const allowed = getAllowedAssignees(boiserTelecallerPuspa, RAW_STAFF_LIST, true);
  const ids = allowed.map(s => s.id);

  // Must include self
  assert.ok(ids.includes(boiserTelecallerPuspa.id), 'Must include telecaller self');

  // Must include same branch colleague (Yogesh in Boisar)
  assert.ok(ids.includes(boiserSalesExecYogesh.id), 'Must include same branch colleague in Boisar');

  // Must NOT include MD or Director
  assert.ok(!ids.includes(mdSandeep.id), 'Telecaller must NEVER be able to select MD Sandeep Sharma');
  assert.ok(!ids.includes(dirHemlata.id), 'Telecaller must NEVER be able to select Director Hemlata Sharma');

  // Must NOT include staff from other branches (e.g. Virar)
  assert.ok(!ids.includes(virarTelecallerVaibhavi.id), 'Telecaller must not see other branch staff');
});

test('Sales Executive dropdown excludes MD and other branches', () => {
  const allowed = getAllowedAssignees(boiserSalesExecYogesh, RAW_STAFF_LIST, true);
  const ids = allowed.map(s => s.id);

  assert.ok(ids.includes(boiserSalesExecYogesh.id), 'Must include sales exec self');
  assert.ok(ids.includes(boiserTelecallerPuspa.id), 'Must include same branch colleague (Puspa)');
  assert.ok(!ids.includes(mdSandeep.id), 'Sales exec must NEVER be able to select MD');
  assert.ok(!ids.includes(dirHemlata.id), 'Sales exec must NEVER be able to select Director');
  assert.ok(!ids.includes(virarTelecallerVaibhavi.id), 'Sales exec must not see other branch staff');
});

test('Super Admin has unrestricted assignment to any staff member', () => {
  const allowed = getAllowedAssignees(mdSandeep, RAW_STAFF_LIST, true);
  assert.equal(allowed.length, RAW_STAFF_LIST.length, 'Super Admin should see all staff');
  assert.ok(allowed.some(s => s.id === boiserTelecallerPuspa.id));
  assert.ok(allowed.some(s => s.id === virarTelecallerVaibhavi.id));
});

test('isLeadAssigneeAllowed strictly forbids Telecaller from assigning to MD or Director', () => {
  // Telecaller to self -> allowed
  const selfCheck = isLeadAssigneeAllowed(boiserTelecallerPuspa, boiserTelecallerPuspa.id, RAW_STAFF_LIST);
  assert.equal(selfCheck.allowed, true);

  // Telecaller to same branch colleague (Puspa -> Yogesh in Boisar) -> allowed
  const branchColleagueCheck = isLeadAssigneeAllowed(boiserTelecallerPuspa, boiserSalesExecYogesh.id, RAW_STAFF_LIST);
  assert.equal(branchColleagueCheck.allowed, true);

  // Telecaller to MD Sandeep Sharma -> FORBIDDEN
  const mdCheck = isLeadAssigneeAllowed(boiserTelecallerPuspa, mdSandeep.id, RAW_STAFF_LIST);
  assert.equal(mdCheck.allowed, false);
  assert.ok(mdCheck.reason?.includes('Managing Director'), 'Must provide descriptive reason for blocking MD assignment');

  // Telecaller to Director Hemlata Sharma -> FORBIDDEN
  const dirCheck = isLeadAssigneeAllowed(boiserTelecallerPuspa, dirHemlata.id, RAW_STAFF_LIST);
  assert.equal(dirCheck.allowed, false);

  // Telecaller to other branch colleague (Puspa in Boisar -> Vaibhavi in Virar) -> FORBIDDEN
  const otherBranchCheck = isLeadAssigneeAllowed(boiserTelecallerPuspa, virarTelecallerVaibhavi.id, RAW_STAFF_LIST);
  assert.equal(otherBranchCheck.allowed, false);
});

test('isLeadAssigneeAllowed permits Super Admin to assign to anyone', () => {
  assert.equal(isLeadAssigneeAllowed(mdSandeep, mdSandeep.id, RAW_STAFF_LIST).allowed, true);
  assert.equal(isLeadAssigneeAllowed(mdSandeep, boiserTelecallerPuspa.id, RAW_STAFF_LIST).allowed, true);
  assert.equal(isLeadAssigneeAllowed(mdSandeep, virarTelecallerVaibhavi.id, RAW_STAFF_LIST).allowed, true);
});
