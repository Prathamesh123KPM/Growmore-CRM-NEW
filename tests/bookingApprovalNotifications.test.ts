import test from 'node:test';
import assert from 'node:assert/strict';
import { Lead, Staff } from '../src/types';
import { canAccessEndpoint } from '../src/auth/permissionService';
import { filterSSEEventForRecipient } from '../src/utils/leadNotificationRouting';
import { applyCloudLeadChanges, preserveBookingApprovalProgression } from '../src/services/cloudLeadState';
import { applyCleanSlateBaseline, CLEAN_SLATE_VERSION } from '../src/services/cloudLeadStore';
import {
  buildBookingApprovalNotificationFromLead,
  dismissBookingNotifications,
  markBookingNotificationsRead,
  mergeBookingApprovalNotifications,
  reconcileBookingApprovalNotifications,
  scopeBookingNotificationsForUser,
} from '../src/utils/bookingApprovalNotificationUtils';

const superAdmin: Staff = {
  id: 'emp_1',
  name: 'Sandeep Sharma',
  email: 'sandeep.sharma@growmore.com',
  role: 'Super Admin',
  branch: 'Head Office',
  status: 'Active',
  targetLeads: 0,
  completedLeads: 0,
  avatar: '',
};

const virarBranchHead: Staff = {
  ...superAdmin,
  id: 'emp_4',
  name: 'Arvind Sharma',
  email: 'arvind.sharma@growmore.com',
  role: 'Branch Head',
  branch: 'Virar',
};

const boisarBranchHead: Staff = {
  ...superAdmin,
  id: 'emp_3',
  name: 'Pooja Pandey',
  email: 'pooja.pandey@growmore.com',
  role: 'Branch Head',
  branch: 'Boisar',
};

const virarStaff: Staff = {
  ...superAdmin,
  id: 'emp_11',
  name: 'Sonal Rana',
  email: 'sonal.rana@growmore.com',
  role: 'Sales Executive',
  branch: 'Virar',
};

const accountant: Staff = {
  ...superAdmin,
  id: 'emp_accounts',
  name: 'Nandani Jha',
  email: 'nandani.jha@growmore.com',
  role: 'Accountant',
  branch: 'Head Office',
};

const staffList = [superAdmin, virarBranchHead, boisarBranchHead, virarStaff, accountant];

function makePendingBookingLead(overrides: Partial<Lead> = {}): Lead {
  return {
    id: 'lead_bk_1',
    displayId: 'LD-501',
    name: 'Ramesh Patel',
    phone: '+91 9876543210',
    email: 'ramesh@example.com',
    status: 'Booked',
    stage: 'Booked',
    priority: 'High',
    budget: '4500000',
    projectInterested: 'Super Home Virar',
    branch: 'Virar',
    assignedStaffId: virarStaff.id,
    assignedTo: virarStaff.name,
    bookingCustomerName: 'Ramesh Patel',
    bookingProjectName: 'Super Home Virar',
    bookingAgreementValue: '4500000',
    bookingValue: '4500000',
    bookingApprovalRequestedBy: virarStaff.name,
    bookingApprovalRequestedById: virarStaff.id,
    bookingApprovalStatus: 'Pending Approval',
    bookingSubmittedAt: '2026-12-26T10:00:00.000Z',
    bookingApprovalRequestedAt: '2026-12-26T10:00:00.000Z',
    bookedAt: '2026-12-26T10:00:00.000Z',
    updatedAt: '2026-12-26T10:00:00.000Z',
    createdAt: '2026-12-25T09:00:00.000Z',
    ...overrides,
  } as Lead;
}

test('creates persistent Pending Approval notification and preserves it even if stale lead sync drops booking fields', () => {
  const lead = makePendingBookingLead();
  const initial = reconcileBookingApprovalNotifications([], [lead], '2026-12-26T10:01:00.000Z');
  assert.equal(initial.changed, true);
  assert.equal(initial.notifications.length, 1);
  assert.equal(initial.notifications[0].status, 'Pending Approval');
  assert.equal(initial.notifications[0].read, false);
  assert.equal(initial.notifications[0].dismissed, false);

  // Stale cloud sync delivers the same lead without booking fields -> notification MUST remain
  const staleLead: Lead = {
    ...lead,
    status: 'Site Visit',
    bookingApprovalStatus: undefined,
    bookingSubmittedAt: undefined,
    bookingApprovalRequestedAt: undefined,
    bookedAt: undefined,
  };
  const afterStale = reconcileBookingApprovalNotifications(
    initial.notifications,
    [staleLead],
    '2026-12-26T10:02:00.000Z'
  );
  assert.equal(afterStale.notifications.length, 1);
  assert.equal(afterStale.notifications[0].status, 'Pending Approval');
  assert.equal(afterStale.notifications[0].submittedAt, '2026-12-26T10:00:00.000Z');
});

test('pending notification cannot be dismissed prematurely, while handled notification remains until explicitly dismissed', () => {
  const lead = makePendingBookingLead();
  const pendingNotif = buildBookingApprovalNotificationFromLead(lead, null, '2026-12-26T10:00:00.000Z')!;

  // Pending notifications stay until handled
  const attemptedDismiss = dismissBookingNotifications([pendingNotif], [pendingNotif.id]);
  assert.equal(attemptedDismiss[0].dismissed, false);

  // Mark read preserves notification visibility while setting read flag
  const afterRead = markBookingNotificationsRead(attemptedDismiss, [pendingNotif.id], '2026-12-26T10:05:00.000Z');
  assert.equal(afterRead[0].read, true);
  assert.equal(afterRead[0].dismissed, false);

  // Admin approves booking -> notification transitions to Approved synchronously
  const approvedLead: Lead = {
    ...lead,
    bookingApprovalStatus: 'Approved',
    bookingApprovedAt: '2026-12-26T11:00:00.000Z',
    bookingApprovedBy: 'Sandeep Sharma',
    updatedAt: '2026-12-26T11:00:00.000Z',
  };
  const syncedAfterApprove = reconcileBookingApprovalNotifications(afterRead, [approvedLead], '2026-12-26T11:00:05.000Z');
  assert.equal(syncedAfterApprove.notifications[0].status, 'Approved');
  assert.equal(syncedAfterApprove.notifications[0].resolvedBy, 'Sandeep Sharma');
  assert.equal(syncedAfterApprove.notifications[0].dismissed, false);

  // Stale Pending Approval snapshot cannot regress Approved notification back to Pending Approval
  const regressedAttempt = buildBookingApprovalNotificationFromLead(lead, syncedAfterApprove.notifications[0]);
  assert.equal(regressedAttempt?.status, 'Approved');

  // Explicit dismissal persists after approval and survives subsequent syncs
  const dismissed = dismissBookingNotifications(syncedAfterApprove.notifications, [pendingNotif.id], '2026-12-26T11:05:00.000Z');
  assert.equal(dismissed[0].dismissed, true);
  const reSynced = mergeBookingApprovalNotifications(dismissed, [syncedAfterApprove.notifications[0]]);
  assert.equal(reSynced[0].dismissed, true);
});

test('preserveBookingApprovalProgression and applyCloudLeadChanges protect active Pending Approval and Approved records during initial cloud sync', () => {
  const localPending = makePendingBookingLead({ updatedAt: '2026-12-26T10:00:00.000Z' });
  const staleNonBookingCloud: Lead = {
    ...localPending,
    status: 'Site Visit',
    bookingApprovalStatus: undefined,
    bookingSubmittedAt: undefined,
    bookingApprovalRequestedAt: undefined,
    bookedAt: undefined,
    updatedAt: '2026-12-26T09:50:00.000Z',
  };

  const preserved = preserveBookingApprovalProgression(localPending, staleNonBookingCloud);
  assert.equal(preserved.bookingApprovalStatus, 'Pending Approval');
  assert.equal(preserved.bookingSubmittedAt, '2026-12-26T10:00:00.000Z');

  // Initial cloud snapshot merge still respects newer local Pending Approval / Approved state
  const mergedOnInitial = applyCloudLeadChanges(
    [localPending],
    [{ type: 'modified', id: localPending.id, lead: staleNonBookingCloud }],
    true
  );
  assert.equal(mergedOnInitial.length, 1);
  assert.equal(mergedOnInitial[0].bookingApprovalStatus, 'Pending Approval');

  // applyCleanSlateBaseline does not strip booking fields from post-cutoff bookings lacking _cleanSlateVersion
  const unversionedPostCutoff = { ...localPending } as any;
  delete unversionedPostCutoff._cleanSlateVersion;
  const cleaned = applyCleanSlateBaseline(unversionedPostCutoff);
  assert.equal(cleaned.bookingApprovalStatus, 'Pending Approval');
  assert.equal((cleaned as any)._cleanSlateVersion, CLEAN_SLATE_VERSION);
});

test('booking approval notification SSE events, API endpoint permissions, and scoping enforce role & branch access', () => {
  const notif = buildBookingApprovalNotificationFromLead(makePendingBookingLead())!;

  // Endpoint permissions
  assert.equal(canAccessEndpoint(superAdmin, 'GET', '/api/booking-notifications').allowed, true);
  assert.equal(canAccessEndpoint(virarBranchHead, 'POST', '/api/booking-notifications/read').allowed, true);
  assert.equal(canAccessEndpoint(accountant, 'GET', '/api/booking-notifications').allowed, false);
  assert.equal(canAccessEndpoint(null, 'GET', '/api/booking-notifications').allowed, false);

  // Scoped visibility
  assert.equal(scopeBookingNotificationsForUser([notif], superAdmin, staffList).length, 1);
  assert.equal(scopeBookingNotificationsForUser([notif], virarBranchHead, staffList).length, 1);
  assert.equal(scopeBookingNotificationsForUser([notif], boisarBranchHead, staffList).length, 0);
  assert.equal(scopeBookingNotificationsForUser([notif], virarStaff, staffList).length, 1);
  assert.equal(scopeBookingNotificationsForUser([notif], accountant, staffList).length, 0);

  // SSE event scoping
  const sseEvent = { type: 'BOOKING_NOTIFICATION_CREATED', notification: notif };
  assert.ok(filterSSEEventForRecipient(superAdmin, sseEvent, staffList));
  assert.ok(filterSSEEventForRecipient(virarBranchHead, sseEvent, staffList));
  assert.equal(filterSSEEventForRecipient(boisarBranchHead, sseEvent, staffList), null);
  assert.ok(filterSSEEventForRecipient(virarStaff, sseEvent, staffList));
  assert.equal(filterSSEEventForRecipient(accountant, sseEvent, staffList), null);
});
