import test from 'node:test';
import assert from 'node:assert/strict';

const utils = await import('../src/utils/accountantBookingUtils.ts');
const perms = await import('../src/auth/permissionService.ts');

test('isTrackedBookingRecord includes both active bookings and cancelled booking records', () => {
  const active: any = {
    id: 'l_active',
    name: 'Active Buyer',
    status: 'Booked',
    bookingValue: '4500000',
  };
  const cancelledByStatus: any = {
    id: 'l_cancel_1',
    name: 'Cancelled Buyer 1',
    status: 'Booking Cancelled',
    cancellationReason: 'Loan rejected',
    refundStatus: 'Full Refund',
  };
  const cancelledByApproval: any = {
    id: 'l_cancel_2',
    name: 'Cancelled Buyer 2',
    status: 'Follow-up',
    bookingApprovalStatus: 'Cancelled',
    cancelledAt: '2026-12-10T10:00:00Z',
  };
  const nonBookingLead: any = {
    id: 'l_plain',
    name: 'New Enquiry',
    status: 'New Lead',
  };

  assert.equal(utils.isCancelledBookingRecord(active), false);
  assert.equal(utils.isCancelledBookingRecord(cancelledByStatus), true);
  assert.equal(utils.isCancelledBookingRecord(cancelledByApproval), true);

  assert.equal(utils.isTrackedBookingRecord(active), true);
  assert.equal(utils.isTrackedBookingRecord(cancelledByStatus), true);
  assert.equal(utils.isTrackedBookingRecord(cancelledByApproval), true);
  assert.equal(utils.isTrackedBookingRecord(nonBookingLead), false);
});

test('applyBrokerageReceivedUpdate lets Accountant toggle Brokerage Received (Yes/No) without modifying other fields', () => {
  const accountant: any = { id: 'emp_accounts', name: 'Nandani Jha', role: 'Accountant' };
  const activeBooking: any = {
    id: 'l_bk_1',
    name: 'Rohan Mehta',
    status: 'Booked',
    bookingApprovalStatus: 'Approved',
    bookingValue: '₹55,00,000',
    agreementStatus: 'Registered',
    loanStatus: 'Sanctioned',
    brokerageStatus: 'Pending',
    changeLogs: [],
  };

  assert.equal(utils.getBrokerageReceivedYesNo(activeBooking), 'No');

  const updatedYes = utils.applyBrokerageReceivedUpdate(activeBooking, 'Yes', accountant);
  assert.equal(updatedYes.brokerageReceived, 'Yes');
  assert.equal(updatedYes.brokerageStatus, 'Fully Received');
  assert.equal(updatedYes.bookingValue, '₹55,00,000');
  assert.equal(updatedYes.agreementStatus, 'Registered');
  assert.equal(updatedYes.loanStatus, 'Sanctioned');
  assert.equal(updatedYes.changeLogs?.[0]?.action, 'Brokerage Received Status Updated');

  const updatedNo = utils.applyBrokerageReceivedUpdate(updatedYes, 'No', accountant);
  assert.equal(updatedNo.brokerageReceived, 'No');
  assert.equal(updatedNo.brokerageStatus, 'Pending');
  assert.equal(updatedNo.bookingValue, '₹55,00,000');
});

test('Cancelled bookings remain strictly view-only even if applyBrokerageReceivedUpdate is invoked', () => {
  const accountant: any = { id: 'emp_accounts', name: 'Nandani Jha', role: 'Accountant' };
  const cancelledBooking: any = {
    id: 'l_bk_cancelled',
    name: 'Cancelled Client',
    status: 'Booking Cancelled',
    bookingApprovalStatus: 'Cancelled',
    cancellationReason: 'Customer changed mind',
    brokerageReceived: 'No',
    brokerageStatus: 'Pending',
    changeLogs: [],
  };

  const attempted = utils.applyBrokerageReceivedUpdate(cancelledBooking, 'Yes', accountant);
  assert.equal(attempted, cancelledBooking);
  assert.equal(attempted.brokerageReceived, 'No');
  assert.equal(attempted.changeLogs?.length, 0);
});

test('Existing Accountant module permissions remain unchanged', () => {
  const accountant: any = { id: 'emp_accounts', name: 'Nandani Jha', role: 'Accountant' };
  assert.equal(perms.canAccessModule(accountant, 'Bookings'), true);
  assert.equal(perms.canAccessModule(accountant, 'Reports'), true);
  assert.equal(perms.canAccessModule(accountant, 'Leads'), false);
  assert.equal(perms.canAccessModule(accountant, 'Staff'), false);
  assert.equal(perms.canAccessModule(accountant, 'Settings'), false);
  assert.equal(perms.canAccessModule(accountant, 'AdminApprovals'), false);
  assert.equal(perms.canAccessRevenueReports(accountant).allowed, false);
});
