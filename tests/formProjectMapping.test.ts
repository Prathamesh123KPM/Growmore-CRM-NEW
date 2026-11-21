import test from 'node:test';
import assert from 'node:assert/strict';
import {
  getStoredFormMappings,
  saveFormMappings,
  addOrUpdateFormMapping,
  deleteFormMapping,
  getCanonicalProjectForForm,
  cleanExistingLeadRecords,
  DEFAULT_FORM_PROJECT_MAPPINGS
} from '../src/services/formProjectMappingService';
import type { Lead } from '../src/types';

// Mock localStorage for node environment
const localStorageMock = (() => {
  let store: Record<string, string> = {};
  return {
    getItem: (key: string) => store[key] || null,
    setItem: (key: string, value: string) => {
      store[key] = value.toString();
    },
    removeItem: (key: string) => {
      delete store[key];
    },
    clear: () => {
      store = {};
    }
  };
})();

(globalThis as any).localStorage = localStorageMock;

test('Form ID Mapping Table: Default mappings load properly', () => {
  localStorageMock.clear();
  const mappings = getStoredFormMappings();
  assert.ok(mappings.length >= 8);
  assert.ok(mappings.some(m => m.formId === '982718371045395' && m.projectName === 'Decent Skyrise'));
  assert.ok(mappings.some(m => m.formId === '884102941058204' && m.projectName === 'Fair Township'));
  assert.ok(mappings.some(m => m.formId === '661928401928472' && m.projectName === 'Vishwanath Casa City'));
});

test('Form ID Mapping Table: Admins can add and edit form mappings', () => {
  localStorageMock.clear();
  // Add a new mapping
  const added = addOrUpdateFormMapping({
    formId: '123456789012345',
    formName: 'Custom Luxury Tower Promo',
    projectName: 'Joyville virar',
    notes: 'Virar luxury residential campaign'
  });

  assert.equal(added.formId, '123456789012345');
  assert.equal(added.projectName, 'Joyville virar');
  assert.equal(added.isActive, true);

  // Ingest resolution should now use this mapped project
  const resolution = getCanonicalProjectForForm('123456789012345', 'Custom Luxury Tower Promo');
  assert.equal(resolution.project, 'Joyville virar');
  assert.equal(resolution.rawFormName, 'Custom Luxury Tower Promo');
  assert.equal(resolution.isMapped, true);

  // Edit the mapping to change target project
  addOrUpdateFormMapping({
    id: added.id,
    formId: '123456789012345',
    projectName: 'Decent Skyrise'
  });

  const updatedResolution = getCanonicalProjectForForm('123456789012345', 'Custom Luxury Tower Promo');
  assert.equal(updatedResolution.project, 'Decent Skyrise');

  // Delete the mapping
  deleteFormMapping(added.id);
  const postDeleteMappings = getStoredFormMappings();
  assert.ok(!postDeleteMappings.some(m => m.formId === '123456789012345'));
});

test('Ingest: Resolves canonical project from Form ID and preserves raw form name', () => {
  localStorageMock.clear();

  // Test known form 884102941058204 -> Fair Township
  const res1 = getCanonicalProjectForForm('884102941058204', 'Fair Towanship (Updated) Lead Form');
  assert.equal(res1.project, 'Fair Township');
  assert.equal(res1.rawFormName, 'Fair Towanship (Updated) Lead Form');
  assert.equal(res1.isMapped, true);

  // Test known form 551029481920491 -> Prithvi Anand Kuber
  const res2 = getCanonicalProjectForForm('551029481920491', 'Prithavi Anand Kuber (Updated) Form');
  assert.equal(res2.project, 'Prithvi Anand Kuber');
  assert.equal(res2.rawFormName, 'Prithavi Anand Kuber (Updated) Form');
  assert.equal(res2.isMapped, true);
});

test('Ingest: Normalizes non-canonical legacy project names via dictionary', () => {
  localStorageMock.clear();

  // "Viswanath casa City Video Campagin" -> "Vishwanath Casa City"
  const res1 = getCanonicalProjectForForm(undefined, 'Viswanath casa City Video Campagin');
  assert.equal(res1.project, 'Vishwanath Casa City');
  assert.equal(res1.rawFormName, 'Viswanath casa City Video Campagin');

  // "Jeevika Heights Ads (Updated)" -> "Fia Jeevika Heights"
  const res2 = getCanonicalProjectForForm(undefined, 'Jeevika Heights Ads (Updated)');
  assert.equal(res2.project, 'Fia Jeevika Heights');

  // "Decent Form-copy" -> "Decent Skyrise"
  const res3 = getCanonicalProjectForForm(undefined, 'Decent Form-copy');
  assert.equal(res3.project, 'Decent Skyrise');
});

test('Cleanup: Cleans existing records into canonical project names and preserves rawFormName', () => {
  localStorageMock.clear();

  const dirtyLeads: Lead[] = [
    {
      id: 'lead_1',
      name: 'Rohan Sharma',
      phone: '+919820011111',
      email: 'rohan@example.com',
      city: 'Boisar',
      source: 'Facebook',
      formId: '884102941058204',
      campaign: 'Fair Towanship (Updated)',
      projectInterested: 'FairTowanship (Updated)',
      propertyType: '1 BHK',
      budget: '₹25 L - ₹35 L',
      assignedStaffId: 'unassigned',
      status: 'New Lead',
      priority: 'High',
      createdDate: '2026-10-14'
    } as Lead,
    {
      id: 'lead_2',
      name: 'Anjali Verma',
      phone: '+919820022222',
      email: 'anjali@example.com',
      city: 'Palghar',
      source: 'Facebook',
      formId: '661928401928472',
      campaign: 'Viswanath casa City Video Campagin',
      projectInterested: 'Viswanath casa City',
      propertyType: '2 BHK',
      budget: '₹35 L - ₹50 L',
      assignedStaffId: 'unassigned',
      status: 'New Lead',
      priority: 'High',
      createdDate: '2026-10-14'
    } as Lead,
    {
      id: 'lead_3',
      name: 'Vikas Dubey',
      phone: '+919820033333',
      email: 'vikas@example.com',
      city: 'Boisar',
      source: 'Facebook',
      campaign: 'Jeevika Heights',
      projectInterested: 'Jeevika Heights Ads (Updated)',
      propertyType: '1 BHK',
      budget: '₹20 L - ₹30 L',
      assignedStaffId: 'unassigned',
      status: 'New Lead',
      priority: 'High',
      createdDate: '2026-10-14'
    } as Lead
  ];

  const result = cleanExistingLeadRecords(dirtyLeads);

  assert.equal(result.cleanedCount, 3);
  assert.equal(result.totalScanned, 3);

  // Check lead 1: Fair Township
  const cleanLead1 = result.updatedLeads[0];
  assert.equal(cleanLead1.project, 'Fair Township');
  assert.equal(cleanLead1.projectInterested, 'Fair Township');
  assert.equal(cleanLead1.rawFormName, 'Fair Towanship (Updated)');
  assert.ok(cleanLead1.changeLogs && cleanLead1.changeLogs.length > 0);

  // Check lead 2: Vishwanath Casa City
  const cleanLead2 = result.updatedLeads[1];
  assert.equal(cleanLead2.project, 'Vishwanath Casa City');
  assert.equal(cleanLead2.projectInterested, 'Vishwanath Casa City');
  assert.equal(cleanLead2.rawFormName, 'Viswanath casa City Video Campagin');

  // Check lead 3: Fia Jeevika Heights
  const cleanLead3 = result.updatedLeads[2];
  assert.equal(cleanLead3.project, 'Fia Jeevika Heights');
  assert.equal(cleanLead3.projectInterested, 'Fia Jeevika Heights');
  assert.equal(cleanLead3.rawFormName, 'Jeevika Heights');
});
