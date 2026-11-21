import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  canAccessView,
  canAccessEndpoint,
  canAccessRevenueReports,
  renderAccessRestrictedHtml,
  extractUserFromRequest,
  CENTRAL_PERMISSION_MATRIX
} from '../src/auth/permissionService';
import type { Staff } from '../src/types';

// Mock staff members
const superAdmin: Staff = {
  id: 'emp_1',
  name: 'Sandeep Sharma',
  role: 'Super Admin',
  email: 'sandeep@growmore.com',
  phone: '9876543210',
  branch: 'Boisar',
  status: 'Active',
  department: 'Management'
};

const director: Staff = {
  id: 'emp_2',
  name: 'Hemlata Sharma',
  role: 'Director',
  email: 'hemlata@growmore.com',
  phone: '9876543211',
  branch: 'Boisar',
  status: 'Active',
  department: 'Management'
};

const salesExec: Staff = {
  id: 'emp_8',
  name: 'Shashank Tiwari',
  role: 'Sales Executive',
  email: 'shashank@growmore.com',
  phone: '9876543212',
  branch: 'Boisar',
  status: 'Active',
  department: 'Sales'
};

const telecaller: Staff = {
  id: 'emp_9',
  name: 'Nitu Rajbhar',
  role: 'Telecaller',
  email: 'nitu@growmore.com',
  phone: '9876543213',
  branch: 'Boisar',
  status: 'Active',
  department: 'Telecalling'
};

test('CENTRAL_PERMISSION_MATRIX forbids restricted modules for Telecaller and Sales Executive', () => {
  const restrictedModules = ['Staff', 'Settings', 'RevenueReports', 'BugTracking', 'DeleteBugs'] as const;

  for (const mod of restrictedModules) {
    assert.equal(
      CENTRAL_PERMISSION_MATRIX['Telecaller'][mod],
      false,
      `Telecaller should not have access to ${mod}`
    );
    assert.equal(
      CENTRAL_PERMISSION_MATRIX['Sales Executive'][mod],
      false,
      `Sales Executive should not have access to ${mod}`
    );
  }

  // Super Admin has access
  for (const mod of restrictedModules) {
    assert.equal(
      CENTRAL_PERMISSION_MATRIX['Super Admin'][mod],
      true,
      `Super Admin should have access to ${mod}`
    );
  }
});

test('canAccessView restricts settings/users, reports/revenue, and admin/bugs for Telecaller & Sales Exec', () => {
  const restrictedViews = ['settings/users', 'reports/revenue', 'admin/bugs'];

  for (const view of restrictedViews) {
    // Telecaller
    const telecallerRes = canAccessView(telecaller, view);
    assert.equal(telecallerRes.allowed, false, `Telecaller should not access ${view}`);
    assert.equal(telecallerRes.status, 403);
    assert.match(telecallerRes.reason, /Access Restricted/i);

    // Sales Executive
    const salesRes = canAccessView(salesExec, view);
    assert.equal(salesRes.allowed, false, `Sales Executive should not access ${view}`);
    assert.equal(salesRes.status, 403);
    assert.match(salesRes.reason, /Access Restricted/i);

    // Super Admin is allowed
    const adminRes = canAccessView(superAdmin, view);
    assert.equal(adminRes.allowed, true, `Super Admin should access ${view}`);
    assert.equal(adminRes.status, 200);

    // Director is allowed
    const directorRes = canAccessView(director, view);
    assert.equal(directorRes.allowed, true, `Director should access ${view}`);
    assert.equal(directorRes.status, 200);
  }

  // Standard views should be allowed for Telecaller and Sales Exec
  assert.equal(canAccessView(telecaller, 'leads').allowed, true);
  assert.equal(canAccessView(salesExec, 'leads').allowed, true);
});

test('canAccessEndpoint denies bug deletion and reading to Telecaller and Sales Executive', () => {
  const restrictedBugEndpoints = [
    { method: 'DELETE', path: '/api/bugs/bug_123' },
    { method: 'DELETE', path: '/api/bugs/all' },
    { method: 'GET', path: '/api/bugs' },
    { method: 'PATCH', path: '/api/bugs/bug_123' },
  ];

  for (const ep of restrictedBugEndpoints) {
    const telecallerRes = canAccessEndpoint(telecaller, ep.method, ep.path);
    assert.equal(telecallerRes.allowed, false, `Telecaller should be denied ${ep.method} ${ep.path}`);
    assert.equal(telecallerRes.status, 403);
    assert.match(telecallerRes.reason, /Access Restricted/i);

    const salesRes = canAccessEndpoint(salesExec, ep.method, ep.path);
    assert.equal(salesRes.allowed, false, `Sales Exec should be denied ${ep.method} ${ep.path}`);
    assert.equal(salesRes.status, 403);
    assert.match(salesRes.reason, /Access Restricted/i);
  }

  // Telemetry bug submission (POST /api/bugs) is open for staff reporting errors
  assert.equal(canAccessEndpoint(telecaller, 'POST', '/api/bugs').allowed, true);
  assert.equal(canAccessEndpoint(salesExec, 'POST', '/api/bugs').allowed, true);

  // Super Admin can perform DELETE /api/bugs/:id and DELETE /api/bugs/all
  assert.equal(canAccessEndpoint(superAdmin, 'DELETE', '/api/bugs/bug_123').allowed, true);
  assert.equal(canAccessEndpoint(superAdmin, 'DELETE', '/api/bugs/all').allowed, true);
  assert.equal(canAccessEndpoint(superAdmin, 'GET', '/api/bugs').allowed, true);
});

test('canAccessRevenueReports allows only authorized management roles', () => {
  assert.equal(canAccessRevenueReports(telecaller).allowed, false);
  assert.equal(canAccessRevenueReports(salesExec).allowed, false);
  assert.equal(canAccessRevenueReports(superAdmin).allowed, true);
  assert.equal(canAccessRevenueReports(director).allowed, true);
});

test('extractUserFromRequest extracts credentials accurately', () => {
  // Test from headers
  const reqWithHeaders = {
    headers: {
      'x-user-id': 'emp_9',
      'x-user-role': 'Telecaller'
    }
  };
  const userFromHeaders = extractUserFromRequest(reqWithHeaders);
  assert.equal(userFromHeaders.id, 'emp_9');
  assert.equal(userFromHeaders.role, 'Telecaller');

  // Test from cookies
  const reqWithCookies = {
    headers: {
      cookie: 'crm_user_id=emp_8; crm_user_role=Sales%20Executive'
    }
  };
  const userFromCookies = extractUserFromRequest(reqWithCookies);
  assert.equal(userFromCookies.id, 'emp_8');
  assert.equal(userFromCookies.role, 'Sales Executive');
});

test('renderAccessRestrictedHtml produces valid 403 HTML with informative reason', () => {
  const html = renderAccessRestrictedHtml('settings/users', 'Access Restricted: You lack staff management privileges.');
  assert.match(html, /403 - Access Restricted/);
  assert.match(html, /settings\/users/);
  assert.match(html, /Access Restricted: You lack staff management privileges/);
  assert.match(html, /Return to CRM Dashboard/);
});
