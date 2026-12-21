import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_PERM_MATRIX,
  getStoredRolePermissions,
  saveStoredRolePermissions,
  toggleRolePermission,
  getStoredIntegrationStates,
  saveStoredIntegrationStates,
  getStoredLostReasons,
  saveStoredLostReasons,
  getStoredCustomFields,
  saveStoredCustomFields,
  getStoredMessageTemplates,
  saveStoredMessageTemplates,
  getStoredNotificationPreferences,
  saveStoredNotificationPreferences,
  getStoredAuditLogs,
  appendAuditLog,
  normalizeStaffLocation,
  CustomFieldConfig,
  MessageTemplateConfig,
} from '../src/services/settingsStorageService';

const mockStore: Record<string, string> = {};
const mockLocalStorage = {
  getItem: (key: string) => (key in mockStore ? mockStore[key] : null),
  setItem: (key: string, val: string) => {
    mockStore[key] = String(val);
  },
  removeItem: (key: string) => {
    delete mockStore[key];
  },
  clear: () => {
    for (const k of Object.keys(mockStore)) delete mockStore[k];
  },
};

(globalThis as any).localStorage = mockLocalStorage;
(globalThis as any).window = {
  localStorage: mockLocalStorage,
  addEventListener: () => {},
  removeEventListener: () => {},
  dispatchEvent: () => true,
};

test('Role permission matrix toggles and persists across reload', () => {
  mockLocalStorage.clear();
  const initial = getStoredRolePermissions();
  assert.equal(initial['Sales Executive'].Bookings, DEFAULT_PERM_MATRIX['Sales Executive'].Bookings);

  const toggled = toggleRolePermission(initial, 'Sales Executive', 'Bookings');
  assert.equal(toggled['Sales Executive'].Bookings, true);
  saveStoredRolePermissions(toggled);

  const reloaded = getStoredRolePermissions();
  assert.equal(reloaded['Sales Executive'].Bookings, true);
  assert.equal(reloaded['Super Admin'].Settings, true);
});

test('Integration switches persist connection status', () => {
  mockLocalStorage.clear();
  const initial = getStoredIntegrationStates();
  assert.equal(initial['Zapier — Automation Connector'], false);

  const updated = { ...initial, 'Zapier — Automation Connector': true };
  saveStoredIntegrationStates(updated);

  const reloaded = getStoredIntegrationStates();
  assert.equal(reloaded['Zapier — Automation Connector'], true);
});

test('Lost reasons, custom fields, message templates, notifications, and audit logs persist', () => {
  mockLocalStorage.clear();

  const reasons = [...getStoredLostReasons(), 'Bank Loan Declined'];
  saveStoredLostReasons(reasons);
  assert.ok(getStoredLostReasons().includes('Bank Loan Declined'));

  const newField: CustomFieldConfig = {
    id: 'cf_test',
    label: 'Parking Preference',
    key: 'parking_preference',
    entity: 'Booking',
    type: 'select',
    options: ['Covered', 'Open'],
    required: true,
    active: true,
  };
  saveStoredCustomFields([...getStoredCustomFields(), newField]);
  assert.equal(getStoredCustomFields().some(f => f.key === 'parking_preference' && f.required), true);

  const newTpl: MessageTemplateConfig = {
    id: 'tpl_test',
    name: 'Booking Approved Note',
    channel: 'WhatsApp',
    category: 'Bookings',
    body: 'Hello {{name}}, your unit booking is approved.',
    active: true,
    updatedAt: '2026-12-21',
  };
  saveStoredMessageTemplates([...getStoredMessageTemplates(), newTpl]);
  assert.equal(getStoredMessageTemplates().some(t => t.id === 'tpl_test'), true);

  const prefs = getStoredNotificationPreferences();
  saveStoredNotificationPreferences({ ...prefs, siteVisitReminderMinutes: 60, soundEnabled: false });
  assert.equal(getStoredNotificationPreferences().siteVisitReminderMinutes, 60);
  assert.equal(getStoredNotificationPreferences().soundEnabled, false);

  const beforeLogs = getStoredAuditLogs().length;
  appendAuditLog('Sandeep Sharma', 'Tested settings audit persistence', 'Settings');
  const afterLogs = getStoredAuditLogs();
  assert.equal(afterLogs.length, beforeLogs + 1);
  assert.equal(afterLogs[0].action, 'Tested settings audit persistence');
});

test('normalizeStaffLocation normalizes Palghar (HO) and branch names cleanly', () => {
  assert.equal(normalizeStaffLocation('Palghar (HO)'), 'Palghar');
  assert.equal(normalizeStaffLocation(''), 'Palghar');
  assert.equal(normalizeStaffLocation('Virar'), 'Virar');
  assert.equal(normalizeStaffLocation('Head Office'), 'Head Office');
});
