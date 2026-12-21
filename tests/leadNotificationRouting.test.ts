import test from 'node:test';
import assert from 'node:assert/strict';
import {
  filterLeadsForNotificationRecipient,
  filterSSEEventForRecipient,
  isFollowUpReminderAuthorizedForUser,
  isNotificationRecipientAuthorized,
} from '../src/utils/leadNotificationRouting';
import type { Staff } from '../src/types';

const sandeepAdmin: Staff = {
  id: 'emp_1',
  name: 'Sandeep Sharma',
  email: 'sandeep.sharma@growmore.com',
  role: 'Super Admin',
  designation: 'MD & CEO',
  location: 'Head Office',
  status: 'Active',
};

const poojaBoisarHead: Staff = {
  id: 'emp_3',
  name: 'Pooja Pandey',
  email: 'pooja.pandey@growmore.com',
  role: 'Branch Head',
  designation: 'Branch Head Boisar',
  location: 'Boisar',
  branch: 'Boisar',
  status: 'Active',
};

const arvindVirarHead: Staff = {
  id: 'emp_4',
  name: 'Arvind Sharma',
  email: 'arvind.sharma@growmore.com',
  role: 'Branch Head',
  designation: 'Branch Head Virar',
  location: 'Virar',
  branch: 'Virar',
  status: 'Active',
};

const shubhamPalgharHead: Staff = {
  id: 'emp_5',
  name: 'Shubham Pandey',
  email: 'shubham.pandey@growmore.com',
  role: 'Branch Head',
  designation: 'Branch Head Palghar',
  location: 'Palghar',
  branch: 'Palghar',
  status: 'Active',
};

const nandaniSaphaleHead: Staff = {
  id: 'emp_6',
  name: 'Nandani Yadav',
  email: 'nandani.yadav@growmore.com',
  role: 'Branch Head',
  designation: 'Branch Head Saphale',
  location: 'Saphale',
  branch: 'Saphale',
  status: 'Active',
};

const gauravBoisarExec: Staff = {
  id: 'emp_13',
  name: 'Gaurav Sharma',
  email: 'gaurav@growmore.com',
  role: 'Sales Executive',
  location: 'Boisar',
  branch: 'Boisar',
  status: 'Active',
};

const yogeshBoisarExec: Staff = {
  id: 'emp_7',
  name: 'Yogesh Sharma',
  email: 'yogesh@growmore.com',
  role: 'Sales Executive',
  location: 'Boisar',
  branch: 'Boisar',
  status: 'Active',
};

const nituPalgharTelecaller: Staff = {
  id: 'emp_9',
  name: 'Nitu Rajbhar',
  email: 'nitu@growmore.com',
  role: 'Telecaller',
  location: 'Palghar',
  branch: 'Palghar',
  status: 'Active',
};

const nandaniAccountant: Staff = {
  id: 'emp_accounts',
  name: 'Nandani Jha',
  email: 'accounts@growmore.com',
  role: 'Accountant',
  department: 'Accounts',
  location: 'Head Office',
  status: 'Active',
};

const staffPool = [
  sandeepAdmin,
  poojaBoisarHead,
  arvindVirarHead,
  shubhamPalgharHead,
  nandaniSaphaleHead,
  gauravBoisarExec,
  yogeshBoisarExec,
  nituPalgharTelecaller,
  nandaniAccountant,
];

test('Pooja Pandey lead notification is delivered only to Pooja Pandey, never to other Branch Heads or unrelated online staff', () => {
  const poojasLead = {
    id: 'L-POOJA-1',
    name: 'Aarti Kulkarni',
    phone: '9820111000',
    status: 'Follow-up',
    assignedStaffId: 'emp_3',
    assignedTo: 'Pooja Pandey',
    branch: 'Boisar',
    projectInterested: 'Casa City Boisar',
    nextFollowUpDate: '2026-12-22 11:00 AM',
  };

  assert.equal(isNotificationRecipientAuthorized(poojaBoisarHead, poojasLead, staffPool), true);

  // Other Branch Heads must NOT receive Pooja's lead notifications
  assert.equal(isNotificationRecipientAuthorized(arvindVirarHead, poojasLead, staffPool), false);
  assert.equal(isNotificationRecipientAuthorized(shubhamPalgharHead, poojasLead, staffPool), false);
  assert.equal(isNotificationRecipientAuthorized(nandaniSaphaleHead, poojasLead, staffPool), false);

  // Other colleagues (even in Boisar) and other roles must NOT receive Pooja's lead notifications
  assert.equal(isNotificationRecipientAuthorized(gauravBoisarExec, poojasLead, staffPool), false);
  assert.equal(isNotificationRecipientAuthorized(yogeshBoisarExec, poojasLead, staffPool), false);
  assert.equal(isNotificationRecipientAuthorized(nituPalgharTelecaller, poojasLead, staffPool), false);
  assert.equal(isNotificationRecipientAuthorized(nandaniAccountant, poojasLead, staffPool), false);
  assert.equal(isNotificationRecipientAuthorized(sandeepAdmin, poojasLead, staffPool), false);
});

test('Assigned staff member lead notification reaches only assigned owner and authorized branch head', () => {
  const gauravsLead = {
    id: 'L-GAURAV-2',
    name: 'Vikram Joshi',
    phone: '9820222000',
    status: 'Follow-up',
    assignedStaffId: 'emp_13',
    assignedTo: 'Gaurav Sharma',
    branch: 'Boisar',
    nextFollowUpDate: '2026-12-23 02:00 PM',
  };

  // Authorized: assigned employee + own branch head
  assert.equal(isNotificationRecipientAuthorized(gauravBoisarExec, gauravsLead, staffPool), true);
  assert.equal(isNotificationRecipientAuthorized(poojaBoisarHead, gauravsLead, staffPool), true);

  // Unauthorized: colleague in Boisar + all other Branch Heads + Palghar telecaller
  assert.equal(isNotificationRecipientAuthorized(yogeshBoisarExec, gauravsLead, staffPool), false);
  assert.equal(isNotificationRecipientAuthorized(arvindVirarHead, gauravsLead, staffPool), false);
  assert.equal(isNotificationRecipientAuthorized(shubhamPalgharHead, gauravsLead, staffPool), false);
  assert.equal(isNotificationRecipientAuthorized(nandaniSaphaleHead, gauravsLead, staffPool), false);
  assert.equal(isNotificationRecipientAuthorized(nituPalgharTelecaller, gauravsLead, staffPool), false);
});

test('SSE event filtering delivers lead updates only to authorized recipients and drops unrelated online clients', () => {
  const poojaUpdateEvent = {
    type: 'LEAD_UPDATED',
    lead: {
      id: 'L-POOJA-SSE',
      name: 'Snehal More',
      assignedStaffId: 'emp_3',
      assignedTo: 'Pooja Pandey',
      branch: 'Boisar',
      status: 'Prospect',
    },
  };

  const toPooja = filterSSEEventForRecipient(poojaBoisarHead, poojaUpdateEvent, staffPool);
  assert.ok(toPooja);
  assert.equal(toPooja?.recipientUserId, 'emp_3');

  assert.equal(filterSSEEventForRecipient(arvindVirarHead, poojaUpdateEvent, staffPool), null);
  assert.equal(filterSSEEventForRecipient(shubhamPalgharHead, poojaUpdateEvent, staffPool), null);
  assert.equal(filterSSEEventForRecipient(gauravBoisarExec, poojaUpdateEvent, staffPool), null);
  assert.equal(filterSSEEventForRecipient(nituPalgharTelecaller, poojaUpdateEvent, staffPool), null);
  assert.equal(filterSSEEventForRecipient(null, poojaUpdateEvent, staffPool), null);

  // Batch SSE updates strip unrelated leads per recipient
  const batchEvent = {
    type: 'LEADS_BATCH_UPDATED',
    leads: [
      poojaUpdateEvent.lead,
      {
        id: 'L-GAURAV-SSE',
        name: 'Mahesh Raut',
        assignedStaffId: 'emp_13',
        assignedTo: 'Gaurav Sharma',
        branch: 'Boisar',
      },
    ],
  };

  const gauravBatch = filterSSEEventForRecipient(gauravBoisarExec, batchEvent, staffPool);
  assert.ok(gauravBatch);
  assert.deepEqual(gauravBatch?.leads.map((l: any) => l.id), ['L-GAURAV-SSE']);

  const arvindBatch = filterSSEEventForRecipient(arvindVirarHead, batchEvent, staffPool);
  assert.equal(arvindBatch, null);
});

test('Scheduled follow-up reminder authorization prevents duplicate cross-user popups', () => {
  const leads = [
    {
      id: 'L-10',
      name: 'Pooja Client',
      phone: '9820333444',
      assignedStaffId: 'emp_3',
      assignedTo: 'Pooja Pandey',
      branch: 'Boisar',
      nextFollowUpDate: '2026-12-24 11:00 AM',
    },
    {
      id: 'L-11',
      name: 'Nitu Client',
      phone: '9820555666',
      assignedStaffId: 'emp_9',
      assignedTo: 'Nitu Rajbhar',
      branch: 'Palghar',
      nextFollowUpDate: '2026-12-24 12:00 PM',
    },
  ];

  const poojaReminder = {
    id: 'rem_10',
    leadId: 'L-10',
    leadName: 'Pooja Client',
    leadPhone: '9820333444',
    user: 'Pooja Pandey',
    assignedTo: 'Pooja Pandey',
    scheduledTime: '2026-12-24 11:00 AM',
  };

  assert.equal(isFollowUpReminderAuthorizedForUser(poojaReminder, poojaBoisarHead, leads, staffPool), true);
  assert.equal(isFollowUpReminderAuthorizedForUser(poojaReminder, arvindVirarHead, leads, staffPool), false);
  assert.equal(isFollowUpReminderAuthorizedForUser(poojaReminder, shubhamPalgharHead, leads, staffPool), false);
  assert.equal(isFollowUpReminderAuthorizedForUser(poojaReminder, gauravBoisarExec, leads, staffPool), false);
  assert.equal(isFollowUpReminderAuthorizedForUser(poojaReminder, nituPalgharTelecaller, leads, staffPool), false);

  const poojaFeed = filterLeadsForNotificationRecipient(leads, poojaBoisarHead, staffPool);
  assert.deepEqual(poojaFeed.map(l => l.id), ['L-10']);

  const nituFeed = filterLeadsForNotificationRecipient(leads, nituPalgharTelecaller, staffPool);
  assert.deepEqual(nituFeed.map(l => l.id), ['L-11']);
});
