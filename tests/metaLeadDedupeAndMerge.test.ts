import test from 'node:test';
import assert from 'node:assert/strict';

import {
  normalizeAndValidateIngestPhone,
  normalizePhone10,
  formatPhoneWithPlus91,
  deduplicateIncomingLead,
  processIncomingLeadsBatch,
  mergeLeadPair,
  batchMergeCleanPhoneDuplicates
} from '../src/utils/leadDedupeAndMergeUtils.js';
import { Lead } from '../src/types.js';

test('1. Phone Normalization on Ingest - Valid 10-digit Indian numbers starting with 6-9', () => {
  // Standard +91 formatted number with spaces and symbols
  const res1 = normalizeAndValidateIngestPhone('+91 98200 12345');
  assert.equal(res1.isValid, true);
  assert.equal(res1.storedPhone, '+919820012345');
  assert.equal(res1.phone10, '9820012345');

  // Leading 0 (e.g. 09820012345)
  const res2 = normalizeAndValidateIngestPhone('09820012345');
  assert.equal(res2.isValid, true);
  assert.equal(res2.storedPhone, '+919820012345');
  assert.equal(res2.phone10, '9820012345');

  // Prefix 91 without plus (e.g. 919820012345)
  const res3 = normalizeAndValidateIngestPhone('919820012345');
  assert.equal(res3.isValid, true);
  assert.equal(res3.storedPhone, '+919820012345');
  assert.equal(res3.phone10, '9820012345');

  // Prefix 091 (e.g. 0919820012345)
  const res4 = normalizeAndValidateIngestPhone('0919820012345');
  assert.equal(res4.isValid, true);
  assert.equal(res4.storedPhone, '+919820012345');
  assert.equal(res4.phone10, '9820012345');

  // Starts with 6, 7, 8, 9
  assert.equal(normalizeAndValidateIngestPhone('+91 61234 56789').isValid, true);
  assert.equal(normalizeAndValidateIngestPhone('+91 71234 56789').isValid, true);
  assert.equal(normalizeAndValidateIngestPhone('+91 81234 56789').isValid, true);
  assert.equal(normalizeAndValidateIngestPhone('+91 91234 56789').isValid, true);
});

test('2. Phone Normalization on Ingest - Invalid phone numbers are flagged for review and NOT dropped', () => {
  // 10 digits starting with 1-5 (not starting with 6-9)
  const invalidLeading = normalizeAndValidateIngestPhone('+91 12345 67890');
  assert.equal(invalidLeading.isValid, false);
  assert.equal(invalidLeading.flag, 'Invalid phone');
  assert.match(invalidLeading.reason || '', /starts with '1'/);

  // Less than 10 digits (e.g. 98200)
  const shortNum = normalizeAndValidateIngestPhone('98200');
  assert.equal(shortNum.isValid, false);
  assert.equal(shortNum.flag, 'Invalid phone');
  assert.match(shortNum.reason || '', /5 digits/);

  // Missing or empty
  const emptyNum = normalizeAndValidateIngestPhone('');
  assert.equal(emptyNum.isValid, false);
  assert.equal(emptyNum.flag, 'Invalid phone');
});

test('3. Deduplication on leadgen_id FIRST - exact duplicate dropped idempotently', () => {
  const existingLead: Lead = {
    id: 'lead_live_1001',
    leadgenId: '1001',
    name: 'Existing Customer',
    phone: '+919820012345',
    email: 'test@example.com',
    city: 'Mumbai',
    source: 'Facebook',
    projectInterested: 'Mahadev Complex',
    propertyType: '1 BHK',
    budget: '₹35 L',
    assignedStaffId: 'staff_1',
    assignedTo: 'Nilesh Bhagat',
    status: 'New Lead',
    priority: 'High',
    createdDate: '2026-10-12',
    notes: 'Initial enquiry',
    visitHistory: [],
    followUpHistory: [],
    changeLogs: []
  };

  const incomingExactDuplicate: Lead = {
    id: 'lead_live_1001',
    leadgenId: '1001',
    name: 'Existing Customer',
    phone: '+919820012345',
    email: 'test@example.com',
    city: 'Mumbai',
    source: 'Facebook',
    projectInterested: 'Mahadev Complex',
    propertyType: '1 BHK',
    budget: '₹35 L',
    assignedStaffId: 'unassigned',
    assignedTo: 'Unassigned',
    status: 'New Lead',
    priority: 'High',
    createdDate: '2026-10-12',
    notes: 'Same submission again',
    visitHistory: [],
    followUpHistory: [],
    changeLogs: []
  };

  const result = deduplicateIncomingLead(incomingExactDuplicate, [existingLead]);
  assert.equal(result.action, 'DUPLICATE_LEADGEN_SKIPPED');
  assert.equal(result.lead.id, 'lead_live_1001');
});

test('4. Deduplication on phone number SECOND - attaches new enquiry as activity and flags re-enquired (NO new row)', () => {
  const existingLead: Lead = {
    id: 'lead_live_1001',
    leadgenId: '1001',
    name: 'Rahul Sharma',
    phone: '+919820012345',
    email: 'rahul@example.com',
    city: 'Palghar',
    source: 'Facebook',
    projectInterested: 'Mahadev Complex',
    propertyType: '1 BHK',
    budget: '₹30 L',
    assignedStaffId: 'staff_1',
    assignedTo: 'Nilesh Bhagat',
    status: 'Lost',
    subStatus: 'Cold',
    priority: 'Medium',
    createdDate: '2026-10-01',
    notes: 'First enquiry 2 weeks ago',
    visitHistory: [],
    followUpHistory: [],
    changeLogs: []
  };

  // New enquiry from different Meta leadgen_id and campaign, but SAME customer phone (e.g. formatted with 0 or +91)
  const incomingReEnquiry: Lead = {
    id: 'lead_live_2002',
    leadgenId: '2002', // different leadgen_id!
    name: 'Rahul S.',
    phone: '098200 12345', // same normalized 10-digit number!
    email: 'rahul.work@example.com',
    city: 'Palghar',
    source: 'Facebook',
    campaign: 'Shree Super Homez Festive Launch',
    projectInterested: 'Shree Super Homez',
    propertyType: '2 BHK',
    budget: '₹65 L',
    assignedStaffId: 'unassigned',
    assignedTo: 'Unassigned',
    status: 'New Lead',
    priority: 'High',
    createdDate: '2026-10-14',
    notes: 'Second submission for new project',
    visitHistory: [],
    followUpHistory: [],
    changeLogs: []
  };

  const result = deduplicateIncomingLead(incomingReEnquiry, [existingLead]);

  // Must NOT create a new row
  assert.equal(result.action, 'RE_ENQUIRY_ATTACHED');
  assert.equal(result.lead.id, 'lead_live_1001'); // Attached to existing lead!
  assert.equal(result.lead.isReEnquired, true);
  assert.equal(result.lead.reEnquiryCount, 1);
  assert.equal(result.lead.lastReEnquiredProject, 'Shree Super Homez');
  assert.equal(result.lead.lastReEnquiredCampaign, 'Shree Super Homez Festive Launch');

  // Activity log was appended to changeLogs
  assert.ok(result.lead.changeLogs && result.lead.changeLogs.length > 0);
  const reEnquiryLog = result.lead.changeLogs[0];
  assert.equal(reEnquiryLog.action, 'Meta Ad Re-Enquiry Received');
  assert.match(reEnquiryLog.details, /Shree Super Homez/);

  // Secondary enquiry details preserved
  assert.ok(result.lead.secondaryEnquiries && result.lead.secondaryEnquiries.length === 1);
  assert.equal(result.lead.secondaryEnquiries[0].leadgenId, '2002');
});

test('5. Invalid phone numbers are stored as +91XXXXXXXXXX or raw, flagged as "Invalid phone", and NEVER dropped', () => {
  const incomingBadPhone: Lead = {
    id: 'lead_live_3003',
    leadgenId: '3003',
    name: 'Incomplete Phone Lead',
    phone: '12345', // only 5 digits
    email: 'badphone@example.com',
    city: 'Virar',
    source: 'Facebook',
    projectInterested: 'Mahadev Complex',
    propertyType: '1 BHK',
    budget: '₹25 L',
    assignedStaffId: 'unassigned',
    assignedTo: 'Unassigned',
    status: 'New Lead',
    priority: 'High',
    createdDate: '2026-10-14',
    notes: 'Test lead with invalid phone',
    visitHistory: [],
    followUpHistory: [],
    changeLogs: []
  };

  const result = deduplicateIncomingLead(incomingBadPhone, []);
  assert.equal(result.action, 'INSERT'); // NOT DROPPED!
  assert.equal(result.lead.isInvalidPhone, true);
  assert.equal(result.lead.phoneValidationStatus, 'INVALID');
  assert.equal(result.lead.subStatus, 'Invalid phone');
  assert.ok(result.lead.phoneReviewReason);

  // Change log added for telecallers to review
  const flagLog = (result.lead.changeLogs || []).find(l => l.action === 'Invalid Phone Flagged');
  assert.ok(flagLog);
});

test('6. Batch Processing: processes batch with duplicate leadgen, re-enquiry, invalid phone, and clean new lead', () => {
  const existingMaster: Lead = {
    id: 'lead_live_1',
    leadgenId: '100',
    name: 'Pooja Patil',
    phone: '+919876543210',
    email: 'pooja@example.com',
    city: 'Palghar',
    source: 'Facebook',
    projectInterested: 'Mahadev Complex',
    propertyType: '1 BHK',
    budget: '₹30 L',
    assignedStaffId: 'staff_2',
    assignedTo: 'Neetu Sharma',
    status: 'Prospect',
    priority: 'Medium',
    createdDate: '2026-10-10',
    notes: 'Existing lead',
    visitHistory: [],
    followUpHistory: [],
    changeLogs: []
  };

  const incomingBatch: Lead[] = [
    // 1. Exact duplicate leadgen_id
    {
      id: 'lead_live_1',
      leadgenId: '100',
      name: 'Pooja Patil',
      phone: '+919876543210',
      email: 'pooja@example.com',
      city: 'Palghar',
      source: 'Facebook',
      projectInterested: 'Mahadev Complex',
      propertyType: '1 BHK',
      budget: '₹30 L',
      assignedStaffId: 'unassigned',
      assignedTo: 'Unassigned',
      status: 'New Lead',
      priority: 'High',
      createdDate: '2026-10-14',
      notes: 'Repeat leadgen',
      visitHistory: [],
      followUpHistory: [],
      changeLogs: []
    },
    // 2. Re-enquiry for Pooja (different leadgen 101, same phone)
    {
      id: 'lead_live_2',
      leadgenId: '101',
      name: 'Pooja Patil',
      phone: '09876543210',
      email: 'pooja@example.com',
      city: 'Palghar',
      source: 'Facebook',
      campaign: 'Mahadev Phase 2',
      projectInterested: 'Mahadev Phase 2',
      propertyType: '2 BHK',
      budget: '₹55 L',
      assignedStaffId: 'unassigned',
      assignedTo: 'Unassigned',
      status: 'New Lead',
      priority: 'High',
      createdDate: '2026-10-14',
      notes: 'Re-enquiry submission',
      visitHistory: [],
      followUpHistory: [],
      changeLogs: []
    },
    // 3. Brand new lead with clean valid phone
    {
      id: 'lead_live_3',
      leadgenId: '102',
      name: 'Amit Deshmukh',
      phone: '+91 88888 99999',
      email: 'amit@example.com',
      city: 'Boisar',
      source: 'Facebook',
      projectInterested: 'Vinay Unique Sky',
      propertyType: '2 BHK',
      budget: '₹45 L',
      assignedStaffId: 'unassigned',
      assignedTo: 'Unassigned',
      status: 'New Lead',
      priority: 'High',
      createdDate: '2026-10-14',
      notes: 'Fresh lead',
      visitHistory: [],
      followUpHistory: [],
      changeLogs: []
    },
    // 4. Brand new lead with invalid phone (flagged, not dropped)
    {
      id: 'lead_live_4',
      leadgenId: '103',
      name: 'Suresh Raina',
      phone: '022-2889911', // Landline / 8 digits
      email: 'suresh@example.com',
      city: 'Mumbai',
      source: 'Facebook',
      projectInterested: 'Vinay Unique Sky',
      propertyType: '1 BHK',
      budget: '₹35 L',
      assignedStaffId: 'unassigned',
      assignedTo: 'Unassigned',
      status: 'New Lead',
      priority: 'High',
      createdDate: '2026-10-14',
      notes: 'Landline number',
      visitHistory: [],
      followUpHistory: [],
      changeLogs: []
    }
  ];

  const batchRes = processIncomingLeadsBatch(incomingBatch, [existingMaster]);

  assert.equal(batchRes.duplicateCount, 1); // 1 leadgen skipped
  assert.equal(batchRes.reEnquiryCount, 1); // 1 re-enquiry attached
  assert.equal(batchRes.newInsertCount, 2); // 2 inserted (1 valid phone, 1 invalid phone flagged for review)

  // Total database leads after batch = 1 (existing) + 2 (inserted) = 3 rows! (No duplicate row for re-enquiry)
  assert.equal(batchRes.allLeads.length, 3);

  // Check updated master in batch
  const updatedMaster = batchRes.allLeads.find(l => l.id === 'lead_live_1');
  assert.ok(updatedMaster?.isReEnquired);
  assert.equal(updatedMaster?.reEnquiryCount, 1);

  // Check valid phone was normalized to +91XXXXXXXXXX
  const amit = batchRes.allLeads.find(l => l.id === 'lead_live_3');
  assert.equal(amit?.phone, '+918888899999');
  assert.equal(amit?.isInvalidPhone, false);

  // Check invalid phone was flagged for telecaller review
  const suresh = batchRes.allLeads.find(l => l.id === 'lead_live_4');
  assert.equal(suresh?.isInvalidPhone, true);
  assert.equal(suresh?.subStatus, 'Invalid phone');
});

test('7. Admin Merge Tool - mergeLeadPair consolidates activity logs and secondary enquiries', () => {
  const master: Lead = {
    id: 'lead_A',
    displayId: '30237',
    name: 'Pragya (Owner)',
    phone: '+919833144552',
    email: 'pragya.v@gmail.com',
    city: 'Palghar',
    source: 'Housing Campaigns',
    projectInterested: 'Shree Super Homez',
    propertyType: '2 BHK',
    budget: '₹65 L',
    assignedStaffId: 'staff_1',
    assignedTo: 'Nilesh Bhagat',
    status: 'Prospect',
    priority: 'High',
    createdDate: '2026-07-20',
    notes: 'Interested in garden facing unit',
    visitHistory: [{ date: '2026-07-22', status: 'Completed', feedback: 'Liked location' }],
    followUpHistory: [{ date: '2026-07-21', notes: 'Discussed loan options' }],
    changeLogs: [{ id: 'log_1', timestamp: '2026-07-20 10:00 AM', action: 'Lead Created', details: 'Initial record' }]
  };

  const secondary: Lead = {
    id: 'lead_B',
    displayId: '30288',
    name: 'Pragya Verma',
    phone: '09833144552',
    email: 'pragya.verma@gmail.com',
    city: 'Palghar',
    source: 'Meta Ads',
    campaign: 'Festive Home Offer',
    projectInterested: 'Shree Super Homez',
    propertyType: '2 BHK',
    budget: '₹65 L',
    assignedStaffId: 'unassigned',
    assignedTo: 'Unassigned',
    status: 'New Lead',
    priority: 'High',
    createdDate: '2026-07-24',
    notes: 'Secondary enquiry note',
    visitHistory: [{ date: '2026-07-25', status: 'Scheduled', feedback: 'Second visit with family' }],
    followUpHistory: [{ date: '2026-07-24', notes: 'Call regarding festive discount' }],
    changeLogs: [{ id: 'log_2', timestamp: '2026-07-24 11:20 AM', action: 'Lead Ingested', details: 'Meta Form' }]
  };

  const mergeResult = mergeLeadPair(master, secondary, { name: 'Pragya Verma' }, 'Admin Sandeep Sharma');

  assert.equal(mergeResult.mergedMaster.id, 'lead_A');
  assert.equal(mergeResult.removedSecondaryId, 'lead_B');
  assert.equal(mergeResult.mergedMaster.name, 'Pragya Verma'); // Override applied
  assert.equal(mergeResult.mergedMaster.isReEnquired, true); // Flagged re-enquired

  // Check combined visits & followups
  assert.equal(mergeResult.mergedMaster.visitHistory.length, 2);
  assert.equal(mergeResult.mergedMaster.followUpHistory.length, 2);

  // Check changelogs include both + consolidation audit log
  assert.ok(mergeResult.mergedMaster.changeLogs && mergeResult.mergedMaster.changeLogs.length >= 3);
  const auditLog = mergeResult.mergedMaster.changeLogs[0];
  assert.equal(auditLog.action, 'Duplicate Lead Record Consolidated');
  assert.match(auditLog.details, /30288/);
});

test('8. Batch Merge Clean Duplicate Phone Pairs Across CRM', () => {
  const leads: Lead[] = [
    {
      id: 'L1',
      displayId: '1001',
      name: 'Kantilal Solanki',
      phone: '+919769988112',
      email: 'kanti@example.com',
      city: 'Palghar',
      source: 'Organic',
      projectInterested: 'Vinay Unique Sky',
      propertyType: '1 BHK',
      budget: '₹35 L',
      assignedStaffId: 'staff_1',
      assignedTo: 'Nilesh Bhagat',
      status: 'Prospect',
      priority: 'High',
      createdDate: '2026-07-15',
      notes: 'Master record',
      visitHistory: [{ date: '2026-07-16', status: 'Done' }],
      followUpHistory: [],
      changeLogs: []
    },
    {
      id: 'L2',
      displayId: '1002',
      name: 'Kantilal S',
      phone: '097699 88112', // duplicate phone!
      email: 'kantilal.s@example.com',
      city: 'Palghar',
      source: 'Meta Ads',
      projectInterested: 'Vinay Unique Sky',
      propertyType: '1 BHK',
      budget: '₹35 L',
      assignedStaffId: 'unassigned',
      assignedTo: 'Unassigned',
      status: 'New Lead',
      priority: 'High',
      createdDate: '2026-07-18',
      notes: 'Duplicate record',
      visitHistory: [],
      followUpHistory: [],
      changeLogs: []
    },
    {
      id: 'L3',
      displayId: '1003',
      name: 'Unique Person',
      phone: '+91 99999 11111',
      email: 'unique@example.com',
      city: 'Palghar',
      source: 'Meta Ads',
      projectInterested: 'Mahadev Complex',
      propertyType: '1 BHK',
      budget: '₹30 L',
      assignedStaffId: 'staff_2',
      assignedTo: 'Neetu Sharma',
      status: 'New Lead',
      priority: 'Medium',
      createdDate: '2026-07-19',
      notes: 'No duplicates',
      visitHistory: [],
      followUpHistory: [],
      changeLogs: []
    }
  ];

  const batchResult = batchMergeCleanPhoneDuplicates(leads, 'Admin Sandeep Sharma');
  assert.equal(batchResult.mergedCount, 1);
  assert.equal(batchResult.mergedLeads.length, 2); // L2 merged into L1, L3 untouched!
  assert.ok(batchResult.mergedLeads.find(l => l.id === 'L1'));
  assert.equal(batchResult.mergedLeads.find(l => l.id === 'L2'), undefined);
});
