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
  assert.equal(perms.canAccessEndpoint(accountant, 'GET', '/api/leads').allowed, true);
  assert.equal(perms.canAccessEndpoint(accountant, 'POST', '/api/leads/update').allowed, true);
});

test('applyBookingInvoiceUpdate saves unique invoiceNumber & invoiceDate linked to booking and project', () => {
  const accountant: any = { id: 'emp_accounts', name: 'Nandani Jha', role: 'Accountant' };
  const booking1: any = {
    id: 'bk_inv_1',
    name: 'Karan Patil',
    bookingCustomerName: 'Karan Patil',
    status: 'Booked',
    projectInterested: 'GrowMore Imperial Palms',
    bookingProjectName: 'GrowMore Imperial Palms',
    bookingUnitNo: 'A-402',
    brokerageStatus: 'Pending',
    changeLogs: [],
  };
  const booking2: any = {
    id: 'bk_inv_2',
    name: 'Sneha Joshi',
    bookingCustomerName: 'Sneha Joshi',
    status: 'Booked',
    projectInterested: 'Rajlaxmi Park',
    bookingProjectName: 'Rajlaxmi Park',
    bookingUnitNo: 'B-101',
    brokerageStatus: 'Pending',
    invoiceNumber: 'INV/2026/001',
    invoiceDate: '2026-12-18',
    changeLogs: [],
  };
  const cancelledBooking: any = {
    id: 'bk_inv_cancelled',
    name: 'Cancelled Client',
    status: 'Booking Cancelled',
    bookingApprovalStatus: 'Cancelled',
    projectInterested: 'Fia Woods',
    changeLogs: [],
  };

  // Rejects duplicate invoice number assigned to another booking
  const dupAttempt = utils.applyBookingInvoiceUpdate(
    booking1,
    ' inv/2026/001 ',
    '2026-12-21',
    [booking1, booking2],
    accountant
  );
  assert.ok(dupAttempt.error);
  assert.equal(dupAttempt.lead, undefined);

  // Rejects empty invoice number or date
  const missingDate = utils.applyBookingInvoiceUpdate(booking1, 'INV/2026/002', '', [booking1, booking2], accountant);
  assert.ok(missingDate.error);

  // Saves valid unique invoice number and issue date
  const saved = utils.applyBookingInvoiceUpdate(
    booking1,
    'INV/2026/002',
    '2026-12-21',
    [booking1, booking2],
    accountant
  );
  assert.equal(saved.error, undefined);
  assert.ok(saved.lead);
  assert.equal(saved.lead.invoiceNumber, 'INV/2026/002');
  assert.equal(saved.lead.invoiceDate, '2026-12-21');
  assert.equal(saved.lead.bookingProjectName, 'GrowMore Imperial Palms');
  assert.equal(saved.lead.brokerageStatus, 'Invoice Raised');
  assert.equal(saved.lead.changeLogs?.[0]?.action, 'Invoice Record Updated');

  // Cancelled booking rejects invoice edits
  const cancelAttempt = utils.applyBookingInvoiceUpdate(
    cancelledBooking,
    'INV/2026/003',
    '2026-12-21',
    [booking1, booking2, cancelledBooking],
    accountant
  );
  assert.ok(cancelAttempt.error);
});

test('filterBookingInvoiceRecords filters accurately by Invoice Number, Invoice Date, and Project Name', () => {
  const b1: any = {
    id: 'b1',
    name: 'Karan Patil',
    projectInterested: 'GrowMore Imperial Palms',
    invoiceNumber: 'INV/2026/101',
    invoiceDate: '2026-12-20',
  };
  const b2: any = {
    id: 'b2',
    name: 'Sneha Joshi',
    bookingProjectName: 'Rajlaxmi Park',
    projectInterested: 'Rajlaxmi Park',
    invoiceNumber: 'INV/2026/102',
    invoiceDate: '2026-12-21',
  };
  const b3: any = {
    id: 'b3',
    name: 'Amit Verma',
    projectInterested: 'GrowMore Imperial Palms',
    invoiceNumber: 'INV/2026/103',
    invoiceDate: '2026-12-21',
  };
  const list = [b1, b2, b3];

  assert.deepEqual(
    utils.filterBookingInvoiceRecords(list, { invoiceNumber: '102' }).map((x: any) => x.id),
    ['b2']
  );
  assert.deepEqual(
    utils.filterBookingInvoiceRecords(list, { invoiceDate: '2026-12-21' }).map((x: any) => x.id),
    ['b2', 'b3']
  );
  assert.deepEqual(
    utils.filterBookingInvoiceRecords(list, { projectName: 'GrowMore Imperial Palms' }).map((x: any) => x.id),
    ['b1', 'b3']
  );
  assert.deepEqual(
    utils.filterBookingInvoiceRecords(list, {
      projectName: 'GrowMore Imperial Palms',
      invoiceDate: '2026-12-21',
      invoiceNumber: 'INV/2026/'
    }).map((x: any) => x.id),
    ['b3']
  );
});
