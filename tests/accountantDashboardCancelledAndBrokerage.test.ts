import test from 'node:test';
import assert from 'node:assert/strict';

const utils = await import('../src/utils/accountantBookingUtils.ts');
const perms = await import('../src/auth/permissionService.ts');
const routing = await import('../src/leadRouting.ts');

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

test('Only Accountant role can edit Brokerage Received (Yes/No) status', () => {
  const accountant: any = { id: 'emp_accounts', name: 'Nandani Jha', role: 'Accountant' };
  const superAdmin: any = { id: 'emp_1', name: 'Sandeep Sharma', role: 'Super Admin' };
  const salesManager: any = { id: 'emp_mgr', name: 'Arvind Sharma', role: 'Sales Manager' };
  const salesExec: any = { id: 'emp_exec', name: 'Pooja Pandey', role: 'Sales Executive' };
  const telecaller: any = { id: 'emp_tel', name: 'Khushi Singh', role: 'Telecaller' };

  assert.equal(utils.canEditBrokerageReceivedStatus(accountant), true);
  assert.equal(utils.canEditBrokerageReceivedStatus(superAdmin), false);
  assert.equal(utils.canEditBrokerageReceivedStatus(salesManager), false);
  assert.equal(utils.canEditBrokerageReceivedStatus(salesExec), false);
  assert.equal(utils.canEditBrokerageReceivedStatus(telecaller), false);
  assert.equal(utils.canEditBrokerageReceivedStatus(null), false);

  const activeBooking: any = {
    id: 'l_bk_role_guard',
    name: 'Rohan Mehta',
    status: 'Booked',
    bookingApprovalStatus: 'Approved',
    bookingValue: '₹55,00,000',
    bookingRevenue: 150000,
    brokerageAmount: '150000',
    agreementStatus: 'Registered',
    loanStatus: 'Sanctioned',
    brokerageReceived: 'No',
    brokerageStatus: 'Pending',
    changeLogs: [],
  };

  // Non-Accountants cannot toggle Brokerage Received (Yes/No)
  for (const actor of [superAdmin, salesManager, salesExec, telecaller, undefined]) {
    const blocked = utils.applyBrokerageReceivedUpdate(activeBooking, 'Yes', actor);
    assert.equal(blocked, activeBooking);
    assert.equal(blocked.brokerageReceived, 'No');
    assert.equal(blocked.changeLogs.length, 0);
  }

  // Accountant updates ONLY Brokerage Received (Yes/No), preserving amounts/revenue/booking details
  const updatedYes = utils.applyBrokerageReceivedUpdate(activeBooking, 'Yes', accountant);
  assert.equal(updatedYes.brokerageReceived, 'Yes');
  assert.equal(updatedYes.brokerageStatus, 'Fully Received');
  assert.equal(updatedYes.bookingValue, '₹55,00,000');
  assert.equal(updatedYes.bookingRevenue, 150000);
  assert.equal(updatedYes.brokerageAmount, '150000');
  assert.equal(updatedYes.agreementStatus, 'Registered');
  assert.equal(updatedYes.loanStatus, 'Sanctioned');
  assert.equal(updatedYes.changeLogs?.[0]?.action, 'Brokerage Received Status Updated');
});

test('applyBookingInvoiceUpdate rejects Accountant edits and saves unique invoiceNumber & invoiceDate for Admin/Staff', () => {
  const accountant: any = { id: 'emp_accounts', name: 'Nandani Jha', role: 'Accountant' };
  const admin: any = { id: 'emp_1', name: 'Sandeep Sharma', role: 'Super Admin' };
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

  // Accountant cannot edit invoice fields (read-only for Accountant)
  const accAttempt = utils.applyBookingInvoiceUpdate(
    booking1,
    'INV/2026/002',
    '2026-12-21',
    [booking1, booking2],
    accountant
  );
  assert.ok(accAttempt.error);
  assert.equal(accAttempt.lead, undefined);

  // Rejects duplicate invoice number assigned to another booking
  const dupAttempt = utils.applyBookingInvoiceUpdate(
    booking1,
    ' inv/2026/001 ',
    '2026-12-21',
    [booking1, booking2],
    admin
  );
  assert.ok(dupAttempt.error);
  assert.equal(dupAttempt.lead, undefined);

  // Rejects empty invoice number or date
  const missingDate = utils.applyBookingInvoiceUpdate(booking1, 'INV/2026/002', '', [booking1, booking2], admin);
  assert.ok(missingDate.error);

  // Saves valid unique invoice number and issue date for Admin
  const saved = utils.applyBookingInvoiceUpdate(
    booking1,
    'INV/2026/002',
    '2026-12-21',
    [booking1, booking2],
    admin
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
    admin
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

test('Accountant Employee Filter and Booking Report summary compute per-employee counts cleanly', () => {
  const staffList: any[] = [
    { id: 'emp_1', name: 'Sandeep Sharma', role: 'Super Admin', location: 'Head Office', status: 'Active' },
    { id: 'emp_accounts', name: 'Nandani Jha', role: 'Accountant', location: 'Palghar', status: 'Active' },
    { id: 'emp_pooja', name: 'Pooja Pandey', role: 'Sales Executive', location: 'Boisar', status: 'Active' },
    { id: 'emp_shubham', name: 'Shubham Pandey', role: 'Sales Executive', location: 'Palghar', status: 'Active' },
    { id: 'emp_inactive', name: 'Old Staff', role: 'Sales Executive', location: 'Virar', status: 'Inactive' },
  ];

  const bookings: any[] = [
    {
      id: 'ab_1',
      name: 'Client A',
      status: 'Booked',
      bookingApprovalStatus: 'Approved',
      assignedTo: 'Pooja Pandey',
      assignedStaffId: 'emp_pooja',
      projectInterested: 'Boisar Pride',
      bookingAgreementValue: '4000000',
      bookingTokenAmount: '100000',
      brokerageReceived: 'Yes',
    },
    {
      id: 'ab_2',
      name: 'Client B',
      status: 'Booked',
      bookingApprovalStatus: 'Pending Approval',
      assignedTo: 'Pooja Pandey',
      assignedStaffId: 'emp_pooja',
      projectInterested: 'Boisar Pride',
      bookingAgreementValue: '5000000',
      bookingTokenAmount: '150000',
      brokerageReceived: 'No',
    },
    {
      id: 'ab_3',
      name: 'Client C',
      status: 'Booking Cancelled',
      bookingApprovalStatus: 'Cancelled',
      cancellationReason: 'Loan rejected',
      assignedTo: 'Shubham Pandey',
      assignedStaffId: 'emp_shubham',
      projectInterested: 'Palghar Greens',
      bookingAgreementValue: '6000000',
      brokerageReceived: 'No',
    },
  ];

  const allEmpOptions = utils.buildAccountantEmployeeOptions(bookings, staffList, 'All');
  assert.equal(allEmpOptions.some((e: any) => e.name === 'Nandani Jha' || e.name === 'Sandeep Sharma' || e.name === 'Old Staff'), false);
  const poojaOpt = allEmpOptions.find((e: any) => e.name === 'Pooja Pandey');
  assert.equal(poojaOpt?.bookingsCount, 2);

  const boisarEmpOptions = utils.buildAccountantEmployeeOptions(bookings, staffList, 'Boisar');
  assert.deepEqual(boisarEmpOptions.map((e: any) => e.name), ['Pooja Pandey']);

  const poojaFiltered = utils.filterAccountantBookingRecords(bookings, staffList, {
    employee: 'Pooja Pandey',
    bookingStatus: 'Active',
  });
  assert.deepEqual(poojaFiltered.map((b: any) => b.id), ['ab_1', 'ab_2']);

  const poojaBrokerageYes = utils.filterAccountantBookingRecords(bookings, staffList, {
    employee: 'Pooja Pandey',
    brokerageReceived: 'Yes',
  });
  assert.deepEqual(poojaBrokerageYes.map((b: any) => b.id), ['ab_1']);

  const fullSummary = utils.computeAccountantBookingReportSummary(bookings, staffList);
  assert.equal(fullSummary.totalRecords, 3);
  assert.equal(fullSummary.activeCount, 2);
  assert.equal(fullSummary.cancelledCount, 1);
  assert.equal(fullSummary.brokerageYesCount, 1);
  assert.equal(fullSummary.brokerageNoCount, 1);
  assert.equal(fullSummary.totalAgreementValue, 9000000); // Cancelled ab_3 excluded from active Agreement Value

  const poojaSummary = fullSummary.employeeBreakdown.find((r: any) => r.staffName === 'Pooja Pandey');
  assert.equal(poojaSummary?.activeBookings, 2);
  assert.equal(poojaSummary?.cancelledBookings, 0);
  assert.equal(poojaSummary?.brokerageYesCount, 1);
  assert.equal(poojaSummary?.brokerageNoCount, 1);
  assert.equal(poojaSummary?.agreementValue, 9000000);

  const shubhamSummary = fullSummary.employeeBreakdown.find((r: any) => r.staffName === 'Shubham Pandey');
  assert.equal(shubhamSummary?.activeBookings, 0);
  assert.equal(shubhamSummary?.cancelledBookings, 1);
  assert.equal(shubhamSummary?.agreementValue, 0);
});

test('computeSelectedEmployeeAccountantOverview computes completed bookings, count, revenue, agreement value, and target achievement %', () => {
  const staffList: any[] = [
    { id: 'emp_pooja', name: 'Pooja Pandey', role: 'Sales Executive', designation: 'Senior Executive', location: 'Boisar', status: 'Active' },
  ];
  const bookings: any[] = [
    {
      id: 'bk_e1',
      name: 'Customer 1',
      status: 'Booked',
      bookingApprovalStatus: 'Approved',
      assignedTo: 'Pooja Pandey',
      assignedStaffId: 'emp_pooja',
      bookingAgreementValue: '4500000',
      bookingRevenue: 90000,
      brokerageReceived: 'Yes',
    },
    {
      id: 'bk_e2',
      name: 'Customer 2',
      status: 'Booked',
      bookingApprovalStatus: 'Approved',
      assignedTo: 'Pooja Pandey',
      assignedStaffId: 'emp_pooja',
      bookingAgreementValue: '5500000',
      bookingRevenue: 110000,
      brokerageReceived: 'No',
    },
    {
      id: 'bk_e3_cancelled',
      name: 'Customer 3 (Cancelled)',
      status: 'Booking Cancelled',
      bookingApprovalStatus: 'Cancelled',
      cancellationReason: 'Loan rejected',
      assignedTo: 'Pooja Pandey',
      assignedStaffId: 'emp_pooja',
      bookingAgreementValue: '8000000',
      bookingRevenue: 160000,
      brokerageReceived: 'No',
    },
  ];

  // 'All' returns null
  assert.equal(
    utils.computeSelectedEmployeeAccountantOverview({
      bookings,
      employeeSelection: 'All',
      staffList,
    }),
    null
  );

  const overview = utils.computeSelectedEmployeeAccountantOverview({
    bookings,
    employeeSelection: 'Pooja Pandey',
    staffList,
    targetConfig: {
      salesTarget: 20000000, // ₹2 Cr assigned
      bookingUnitsTarget: 4,
    },
  });

  assert.ok(overview);
  assert.equal(overview.employeeName, 'Pooja Pandey');
  assert.equal(overview.branch, 'Boisar');
  assert.deepEqual(overview.completedBookings.map((b: any) => b.id), ['bk_e1', 'bk_e2']);
  assert.equal(overview.totalBookingCount, 2);
  assert.equal(overview.cancelledBookingCount, 1);
  assert.equal(overview.totalRevenue, 200000); // Cancelled bk_e3 excluded
  assert.equal(overview.totalAgreementValue, 10000000); // 45L + 55L = 1 Cr
  assert.equal(overview.targetAssigned, 20000000);
  assert.equal(overview.targetAchieved, 10000000);
  assert.equal(overview.achievementPercentage, 50); // 1 Cr / 2 Cr = 50%
  assert.equal(overview.unitTargetAssigned, 4);
  assert.equal(overview.unitAchievementPercentage, 50); // 2 / 4 = 50%
  assert.equal(overview.brokerageYesCount, 1);
  assert.equal(overview.brokerageNoCount, 1);
});

test('Employee + Date filters automatically recalculate all Accountant figures, counts, revenue, agreement value, and target achievement', () => {
  const fixedNow = new Date('2026-12-21T10:00:00+05:30');
  const staffList: any[] = [
    { id: 'emp_pooja', name: 'Pooja Pandey', role: 'Sales Executive', location: 'Boisar', status: 'Active' },
    { id: 'emp_arvind', name: 'Arvind Sharma', role: 'Sales Executive', location: 'Virar', status: 'Active' },
  ];

  const decToday = '2026-12-21T06:00:00.000Z';
  const novPast = '2026-11-15T06:00:00.000Z';

  const bookings: any[] = [
    {
      id: 'df_1',
      name: 'Today Deal Pooja',
      status: 'Booked',
      bookingApprovalStatus: 'Approved',
      assignedTo: 'Pooja Pandey',
      assignedStaffId: 'emp_pooja',
      bookingSubmittedAt: decToday,
      bookingAgreementValue: '5000000',
      bookingRevenue: 100000,
      bookingTokenAmount: '100000',
      brokerageReceived: 'Yes',
    },
    {
      id: 'df_2',
      name: 'Nov Deal Pooja',
      status: 'Booked',
      bookingApprovalStatus: 'Approved',
      assignedTo: 'Pooja Pandey',
      assignedStaffId: 'emp_pooja',
      bookingSubmittedAt: novPast,
      bookingAgreementValue: '7000000',
      bookingRevenue: 140000,
      bookingTokenAmount: '200000',
      brokerageReceived: 'No',
    },
    {
      id: 'df_3',
      name: 'Today Deal Arvind',
      status: 'Booked',
      bookingApprovalStatus: 'Approved',
      assignedTo: 'Arvind Sharma',
      assignedStaffId: 'emp_arvind',
      bookingSubmittedAt: decToday,
      bookingAgreementValue: '4000000',
      bookingRevenue: 80000,
      bookingTokenAmount: '100000',
      brokerageReceived: 'Yes',
    },
  ];

  // Date filter helper checks IST day/month/custom range accurately
  assert.equal(utils.matchesAccountantDateFilter(bookings[0], 'Today', undefined, undefined, fixedNow), true);
  assert.equal(utils.matchesAccountantDateFilter(bookings[1], 'Today', undefined, undefined, fixedNow), false);
  assert.equal(utils.matchesAccountantDateFilter(bookings[1], 'Last month', undefined, undefined, fixedNow), true);
  assert.equal(utils.matchesAccountantDateFilter(bookings[0], 'Custom date range', '2026-12-20', '2026-12-21', fixedNow), true);
  assert.equal(utils.matchesAccountantDateFilter(bookings[1], 'Custom date range', '2026-12-20', '2026-12-21', fixedNow), false);

  // Filter by Employee = Pooja Pandey AND Custom Date Range = December 2026 only
  const filteredPoojaDec = utils.filterAccountantBookingRecords(bookings, staffList, {
    employee: 'Pooja Pandey',
    dateFilterOption: 'Custom date range',
    customStartDate: '2026-12-01',
    customEndDate: '2026-12-31',
  });
  assert.deepEqual(filteredPoojaDec.map((b: any) => b.id), ['df_1']);

  const summaryDec = utils.computeAccountantBookingReportSummary(filteredPoojaDec, staffList);
  assert.equal(summaryDec.totalRecords, 1);
  assert.equal(summaryDec.totalAgreementValue, 5000000);
  assert.equal(summaryDec.brokerageYesCount, 1);
  assert.equal(summaryDec.brokerageNoCount, 0);

  const overviewDec = utils.computeSelectedEmployeeAccountantOverview({
    bookings: filteredPoojaDec,
    employeeSelection: 'Pooja Pandey',
    staffList,
    targetConfig: { salesTarget: 10000000, bookingUnitsTarget: 2 },
  });
  assert.ok(overviewDec);
  assert.equal(overviewDec.totalBookingCount, 1);
  assert.equal(overviewDec.totalRevenue, 100000);
  assert.equal(overviewDec.totalAgreementValue, 5000000);
  assert.equal(overviewDec.achievementPercentage, 50); // 50L / 1Cr = 50%

  // When Date Range widens to include Nov + Dec (All dates), Pooja's figures automatically update
  const filteredPoojaAll = utils.filterAccountantBookingRecords(bookings, staffList, {
    employee: 'Pooja Pandey',
    dateFilterOption: 'All',
  });
  const overviewAll = utils.computeSelectedEmployeeAccountantOverview({
    bookings: filteredPoojaAll,
    employeeSelection: 'Pooja Pandey',
    staffList,
    targetConfig: { salesTarget: 10000000, bookingUnitsTarget: 2 },
  });
  assert.ok(overviewAll);
  assert.equal(overviewAll.totalBookingCount, 2);
  assert.equal(overviewAll.totalRevenue, 240000); // 100k + 140k
  assert.equal(overviewAll.totalAgreementValue, 12000000); // 50L + 70L = 1.2 Cr
  assert.equal(overviewAll.achievementPercentage, 120); // 1.2Cr / 1Cr = 120%
});

test('computeAccountantDashboardStats uses actual booking data without synthetic fallbacks and excludes cancelled bookings from totals', () => {
  const bookings: any[] = [
    {
      id: 'act_1',
      name: 'Actual Buyer 1',
      status: 'Booked',
      bookingApprovalStatus: 'Approved',
      bookingAgreementValue: '3200000',
      bookingRevenue: 64000,
      bookingTokenAmount: '200000',
      assignedTo: 'Pooja Pandey',
      assignedStaffId: 'emp_pooja',
    },
    {
      id: 'act_2_empty_amounts',
      name: 'Actual Buyer 2 (No Value Entered Yet)',
      status: 'Booked',
      bookingApprovalStatus: 'Pending Approval',
      // Intentionally omit bookingAgreementValue & bookingTokenAmount -> must contribute 0, NOT 45L / 1L
      assignedTo: 'Pooja Pandey',
      assignedStaffId: 'emp_pooja',
    },
    {
      id: 'canc_1',
      name: 'Cancelled Buyer',
      status: 'Booking Cancelled',
      bookingApprovalStatus: 'Cancelled',
      cancellationReason: 'Loan declined',
      bookingAgreementValue: '9500000',
      bookingRevenue: 190000,
      bookingTokenAmount: '500000',
      assignedTo: 'Shubham Pandey',
      assignedStaffId: 'emp_shubham',
    },
  ];

  const stats = utils.computeAccountantDashboardStats(bookings);
  assert.equal(stats.bookedUnitsCount, 2); // Cancelled excluded
  assert.equal(stats.cancelledUnitsCount, 1); // Cancelled tracked separately
  assert.equal(stats.totalAgreementValue, 3200000); // Exact actual data, no fake 45L fallback
  assert.equal(stats.totalCommissionRevenue, 64000); // Cancelled 190k excluded
  assert.equal(stats.totalCollected, 200000); // Exact token received, no fake 1L + 40% fallback
  assert.equal(stats.pendingBalance, 3000000); // 32L - 2L
  assert.equal(stats.pendingApprovalsCount, 1);

  const staffList: any[] = [
    { id: 'emp_pooja', name: 'Pooja Pandey', role: 'Sales Executive', location: 'Boisar', status: 'Active' },
    { id: 'emp_shubham', name: 'Shubham Pandey', role: 'Branch Head', location: 'Palghar', status: 'Active' },
  ];
  const empOptions = utils.buildAccountantEmployeeOptions(bookings, staffList, 'All');
  const poojaOpt = empOptions.find((e: any) => e.name === 'Pooja Pandey');
  const shubhamOpt = empOptions.find((e: any) => e.name === 'Shubham Pandey');
  assert.equal(poojaOpt?.bookingsCount, 2);
  assert.equal(shubhamOpt?.bookingsCount, 0); // Cancelled booking not counted in Shubham's successful count
  assert.equal(shubhamOpt?.cancelledCount, 1); // Separately visible
});

test('Accountant Nandani Jha can view all branch bookings and filter by All Branches or specific branch', () => {
  const nandaniAccountant: any = {
    id: 'emp_accounts',
    name: 'Nandani Jha',
    role: 'Accountant',
    department: 'Accounts',
    location: 'Palghar',
  };
  assert.equal(utils.isAccountantUser(nandaniAccountant), true);

  const staffList: any[] = [
    { id: 'emp_3', name: 'Pooja Pandey', role: 'Branch Head', location: 'Boisar', branch: 'Boisar' },
    { id: 'emp_4', name: 'Arvind Sharma', role: 'Branch Head', location: 'Virar', branch: 'Virar' },
    { id: 'emp_5', name: 'Shubham Pandey', role: 'Branch Head', location: 'Palghar', branch: 'Palghar' },
    { id: 'emp_6', name: 'Nandani Yadav', role: 'Branch Head', location: 'Saphale', branch: 'Saphale' },
  ];

  const multiBranchBookings: any[] = [
    { id: 'bk_boisar', name: 'Boisar Buyer', status: 'Booked', assignedStaffId: 'emp_3', assignedTo: 'Pooja Pandey', branch: 'Boisar', projectInterested: 'Boisar Heights' },
    { id: 'bk_virar', name: 'Virar Buyer', status: 'Booked', assignedStaffId: 'emp_4', assignedTo: 'Arvind Sharma', branch: 'Virar', projectInterested: 'Virar Garden' },
    { id: 'bk_palghar', name: 'Palghar Buyer', status: 'Booked', assignedStaffId: 'emp_5', assignedTo: 'Shubham Pandey', branch: 'Palghar', projectInterested: 'Palghar Residency' },
    { id: 'bk_saphale', name: 'Saphale Buyer', status: 'Booked', assignedStaffId: 'emp_6', assignedTo: 'Nandani Yadav', branch: 'Saphale', projectInterested: 'Saphale Park' },
  ];

  // Accountant scope must include ALL 4 branches (not restricted to Palghar or Saphale)
  const scopedForAccountant = routing.getUserScopedLeads(multiBranchBookings, nandaniAccountant, false);
  assert.equal(scopedForAccountant.length, 4);
  assert.deepEqual(scopedForAccountant.map((b: any) => b.id), ['bk_boisar', 'bk_virar', 'bk_palghar', 'bk_saphale']);

  // Branch options reflect every branch accurately
  const branchOpts = utils.buildAccountantBranchOptions(multiBranchBookings, staffList);
  assert.equal(branchOpts.find((o: any) => o.name === 'Boisar')?.count, 1);
  assert.equal(branchOpts.find((o: any) => o.name === 'Virar')?.count, 1);
  assert.equal(branchOpts.find((o: any) => o.name === 'Palghar')?.count, 1);
  assert.equal(branchOpts.find((o: any) => o.name === 'Saphale')?.count, 1);

  // 'All' and 'All Branches' show all 4 branch bookings; specific branch filters cleanly
  assert.equal(multiBranchBookings.filter((b: any) => utils.matchesAccountantBranchFilter(b, 'All', staffList)).length, 4);
  assert.equal(multiBranchBookings.filter((b: any) => utils.matchesAccountantBranchFilter(b, 'All Branches', staffList)).length, 4);
  assert.deepEqual(
    multiBranchBookings.filter((b: any) => utils.matchesAccountantBranchFilter(b, 'Virar', staffList)).map((b: any) => b.id),
    ['bk_virar']
  );
});
