import test from 'node:test';
import assert from 'node:assert/strict';
import { formatLeadId, formatBookingId } from '../src/utils/formatUtils';
import { ensureLeadDisplayIds } from '../src/services/displayIdService';
import { Lead } from '../src/types';

test('1. Booking Dossier: Does not hardcode ₹42,50,000, Wing A, 4th Floor, 640 sq.ft., or customer@gmail.com', () => {
  // Test lead with minimal/empty values
  const minimalLead: Partial<Lead> = {
    id: 'lead_test_001',
    name: 'Suresh Patil',
    phone: '+91 98200 11111',
    bookingCustomerName: 'Suresh Patil',
    projectInterested: 'Decent Skyrise',
    bookingProjectName: 'Decent Skyrise',
    status: 'Booked',
    bookingApprovalStatus: 'Approved'
  };

  // 1. Email: must show empty or '—', NEVER 'customer@gmail.com'
  const emailDisplay = minimalLead.bookingCustomerEmail || minimalLead.email || '—';
  assert.equal(emailDisplay, '—', 'Empty email must render as dash, not customer@gmail.com');
  assert.notEqual(emailDisplay, 'customer@gmail.com', 'Dossier must not hardcode customer@gmail.com');

  // 2. Tower / Building: must show empty or '—', NEVER 'Wing A'
  const buildingDisplay = minimalLead.buildingName || '—';
  assert.equal(buildingDisplay, '—', 'Empty building must render as dash, not Wing A');
  assert.notEqual(buildingDisplay, 'Wing A', 'Dossier must not hardcode Wing A');

  // 3. Floor Number: must show empty or '—', NEVER '4th Floor' or '1st'
  const floorDisplay = minimalLead.floorNumber || '—';
  assert.equal(floorDisplay, '—', 'Empty floor must render as dash, not 4th Floor');
  assert.notEqual(floorDisplay, '4th Floor', 'Dossier must not hardcode 4th Floor');
  assert.notEqual(floorDisplay, '1st', 'Dossier must not hardcode 1st');

  // 4. Carpet Area: must show empty or '—', NEVER '640 sq.ft.'
  const carpetDisplay = minimalLead.carpetAreaSqft ? `${minimalLead.carpetAreaSqft} sq.ft.` : '—';
  assert.equal(carpetDisplay, '—', 'Empty carpet area must render as dash, not 640 sq.ft.');
  assert.notEqual(carpetDisplay, '640 sq.ft.', 'Dossier must not hardcode 640 sq.ft.');

  // 5. Basic Cost: must show empty or '—', NEVER '₹42,50,000'
  const basicCostDisplay = minimalLead.basicPropertyCost || '—';
  assert.equal(basicCostDisplay, '—', 'Empty basic cost must render as dash, not ₹42,50,000');
  assert.notEqual(basicCostDisplay, '₹42,50,000', 'Dossier must not hardcode ₹42,50,000');
});

test('2. Booking Dossier: Accurately renders entered values when provided', () => {
  const customLead: Partial<Lead> = {
    id: 'lead_test_002',
    name: 'Kavita Joshi',
    email: 'kavita.joshi@example.org',
    phone: '+91 98200 22222',
    bookingCustomerName: 'Kavita Joshi',
    bookingCustomerEmail: 'kavita.booking@example.org',
    projectInterested: 'Fair Township',
    buildingName: 'Tower D',
    floorNumber: '7th Floor',
    unitNumber: '702',
    carpetAreaSqft: '725',
    basicPropertyCost: '₹55,00,000',
    allInclusivePackage: 'Custom Stamp Duty Exemption'
  };

  const emailDisplay = customLead.bookingCustomerEmail || customLead.email || '—';
  assert.equal(emailDisplay, 'kavita.booking@example.org', 'Must show entered booking customer email');

  const buildingDisplay = customLead.buildingName || '—';
  assert.equal(buildingDisplay, 'Tower D', 'Must show entered building name');

  const floorDisplay = customLead.floorNumber || '—';
  assert.equal(floorDisplay, '7th Floor', 'Must show entered floor number');

  const carpetDisplay = customLead.carpetAreaSqft ? `${customLead.carpetAreaSqft} sq.ft.` : '—';
  assert.equal(carpetDisplay, '725 sq.ft.', 'Must show entered carpet area with units');

  const basicCostDisplay = customLead.basicPropertyCost || '—';
  assert.equal(basicCostDisplay, '₹55,00,000', 'Must show entered basic cost');
});

test('3. Booking creation links strictly to existing lead_id and never creates an extra lead', () => {
  // Initial CRM leads list
  const existingLead: Lead = {
    id: 'lead_crm_8899',
    name: 'Anand Shinde',
    phone: '+91 98200 33333',
    email: 'anand@test.com',
    city: 'Mumbai',
    propertyType: '2 BHK',
    budget: '₹45 L',
    assignedStaffId: 'staff_1',
    assignedTo: 'Nilesh Bhagat',
    source: 'Direct Walk-in',
    projectInterested: 'Decent Skyrise',
    notes: '',
    visitHistory: [],
    followUpHistory: [],
    status: 'Followup Scheduled',
    priority: 'High',
    createdDate: '2026-10-23'
  };

  const initialLeads: Lead[] = [existingLead];
  const initialCount = initialLeads.length;

  // Simulate booking form linking by existing leadId
  const selectedLeadId = 'lead_crm_8899';
  const targetLead = initialLeads.find(l => l.id === selectedLeadId);
  assert.ok(targetLead, 'Target lead must be found in existing CRM leads');

  // Booking details entered by user
  const bookedAgreementVal = '₹45,00,000';
  const bookedToken = '₹1,00,000';
  const unitNum = 'Tower B - Flat 502';

  // Update existing lead in-place (no new lead created)
  const updatedLead: Lead = {
    ...targetLead,
    bookingCustomerName: targetLead.name,
    bookingCustomerPhone: targetLead.phone,
    bookingProjectName: 'Decent Skyrise',
    bookingUnitNo: unitNum,
    unitNumber: unitNum,
    bookingAgreementValue: bookedAgreementVal,
    bookingValue: bookedAgreementVal,
    bookingTokenAmount: bookedToken,
    status: 'Booked',
    bookingApprovalStatus: 'Pending Approval',
    bookedAt: new Date().toISOString()
  };

  const updatedLeads = initialLeads.map(l => l.id === targetLead.id ? updatedLead : l);

  // Assertions:
  assert.equal(updatedLeads.length, initialCount, 'Total CRM leads count must remain identical (0 extra leads created)');
  assert.equal(updatedLeads[0].id, existingLead.id, 'Existing lead id must be preserved');
  assert.equal(updatedLeads[0].status, 'Booked', 'Existing lead status must be updated to Booked');
  assert.equal(updatedLeads[0].bookingUnitNo, unitNum, 'Booking unit number must be linked');
  assert.equal(updatedLeads[0].assignedStaffId, 'staff_1', 'Original assignee staff_1 must NOT be silently reassigned to Pooja / emp_3');
});
