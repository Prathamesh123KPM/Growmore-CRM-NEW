import test from 'node:test';
import assert from 'node:assert/strict';
import {
  canUserEditBookingForm,
  isBrokerageReceivedStatusOnlyPayload,
  validateBookingFormEditAccess,
} from '../src/utils/bookingAccessUtils';
import {
  canEditBookingForms,
  canAccessEndpoint,
  canAccessModule,
} from '../src/auth/permissionService';
import {
  applyBrokerageReceivedUpdate,
  canEditBrokerageReceivedStatus,
  isAccountantUser,
} from '../src/utils/accountantBookingUtils';

const STAFF_LIST: any[] = [
  { id: 'emp_1', name: 'Sandeep Sharma', role: 'Super Admin', location: 'Head Office' },
  { id: 'emp_bh_boisar', name: 'Pooja Pandey', role: 'Branch Head', designation: 'Branch Head Boisar', location: 'Boisar' },
  { id: 'emp_bh_virar', name: 'Arvind Sharma', role: 'Branch Head', designation: 'Branch Head Virar', location: 'Virar' },
  { id: 'emp_acc', name: 'Nandani Jha', role: 'Accountant', designation: 'Accountant', location: 'Head Office' },
  { id: 'emp_sales_boisar', name: 'Rohan Patil', role: 'Sales Executive', location: 'Boisar' },
  { id: 'emp_tc_boisar', name: 'Sneha Verma', role: 'Telecaller', location: 'Boisar' },
  { id: 'emp_ro', name: 'Viewer', role: 'Read-only', location: 'Boisar' },
];

const BOISAR_BOOKING: any = {
  id: 'lead_101',
  name: 'Ramesh Nair',
  status: 'Booked',
  stage: 'Booked',
  branch: 'Boisar',
  assignedTo: 'Rohan Patil',
  salesExecutiveStaffId: 'emp_sales_boisar',
  bookingProjectName: 'Boisar Heights',
  unitNumber: 'B-204',
  carpetAreaSqft: '650 sq.ft.',
  otherCharges: 'Parking ₹1,00,000',
  agreementValue: '4500000',
  bookingTokenAmount: '100000',
  bookingRevenue: 90000,
  brokerageReceived: 'No',
  brokerageStatus: 'Pending',
  bookingApprovalStatus: 'Approved',
};

const VIRAR_BOOKING: any = {
  id: 'lead_102',
  name: 'Kiran Deshmukh',
  status: 'Booked',
  stage: 'Booked',
  branch: 'Virar',
  assignedTo: 'Arvind Sharma',
  salesExecutiveStaffId: 'emp_bh_virar',
  bookingProjectName: 'Virar Plaza',
  unitNumber: 'V-501',
  agreementValue: '5500000',
  bookingTokenAmount: '150000',
  bookingApprovalStatus: 'Pending Approval',
};

const CANCELLED_BOOKING: any = {
  ...BOISAR_BOOKING,
  id: 'lead_103',
  status: 'Booking Cancelled',
  bookingApprovalStatus: 'Cancelled',
  cancellationReason: 'Loan rejected',
};

const UNBOOKED_LEAD: any = {
  id: 'lead_201',
  name: 'Fresh Prospect',
  status: 'Site Visit Scheduled',
  branch: 'Boisar',
  assignedTo: 'Rohan Patil',
};

test('canUserEditBookingForm allows strictly Admin and own-branch Branch Head', () => {
  const admin = STAFF_LIST[0];
  const bhBoisar = STAFF_LIST[1];
  const bhVirar = STAFF_LIST[2];
  const accountant = STAFF_LIST[3];
  const sales = STAFF_LIST[4];
  const telecaller = STAFF_LIST[5];
  const readOnly = STAFF_LIST[6];

  assert.equal(canUserEditBookingForm(admin, BOISAR_BOOKING, STAFF_LIST), true);
  assert.equal(canUserEditBookingForm(admin, VIRAR_BOOKING, STAFF_LIST), true);
  assert.equal(canEditBookingForms(admin), true);

  assert.equal(canUserEditBookingForm(bhBoisar, BOISAR_BOOKING, STAFF_LIST), true);
  assert.equal(canUserEditBookingForm(bhBoisar, VIRAR_BOOKING, STAFF_LIST), false);
  assert.equal(canUserEditBookingForm(bhVirar, VIRAR_BOOKING, STAFF_LIST), true);
  assert.equal(canUserEditBookingForm(bhVirar, BOISAR_BOOKING, STAFF_LIST), false);
  assert.equal(canEditBookingForms(bhBoisar), true);

  assert.equal(canUserEditBookingForm(accountant, BOISAR_BOOKING, STAFF_LIST), false);
  assert.equal(canUserEditBookingForm(accountant, VIRAR_BOOKING, STAFF_LIST), false);
  assert.equal(canUserEditBookingForm(accountant, undefined, STAFF_LIST), false);
  assert.equal(canEditBookingForms(accountant), false);

  assert.equal(canUserEditBookingForm(sales, BOISAR_BOOKING, STAFF_LIST), false);
  assert.equal(canUserEditBookingForm(telecaller, BOISAR_BOOKING, STAFF_LIST), false);
  assert.equal(canUserEditBookingForm(readOnly, BOISAR_BOOKING, STAFF_LIST), false);
  assert.equal(canEditBookingForms(sales), false);
});

test('canAccessEndpoint blocks Accountant from booking form write APIs while preserving view & report access', () => {
  const admin = STAFF_LIST[0];
  const bhBoisar = STAFF_LIST[1];
  const accountant = STAFF_LIST[3];
  const sales = STAFF_LIST[4];

  // Accountant GET bookings & reports stay allowed (200)
  assert.equal(canAccessEndpoint(accountant, 'GET', '/api/bookings').allowed, true);
  assert.equal(canAccessEndpoint(accountant, 'GET', '/api/bookings/bk_101').allowed, true);
  assert.equal(canAccessEndpoint(accountant, 'GET', '/api/reports/booking').allowed, true);
  assert.equal(canAccessModule(accountant, 'Bookings'), true);
  assert.equal(canAccessModule(accountant, 'Reports'), true);
  assert.equal(isAccountantUser(accountant), true);
  assert.equal(canEditBrokerageReceivedStatus(accountant), true);

  // Accountant write methods on /api/bookings* are strictly 403
  assert.equal(canAccessEndpoint(accountant, 'POST', '/api/bookings').status, 403);
  assert.equal(canAccessEndpoint(accountant, 'PUT', '/api/bookings/bk_101').status, 403);
  assert.equal(canAccessEndpoint(accountant, 'PATCH', '/api/bookings/bk_101').status, 403);
  assert.equal(canAccessEndpoint(accountant, 'DELETE', '/api/bookings/bk_101').status, 403);

  // Admin & Branch Head retain booking form write endpoint access
  assert.equal(canAccessEndpoint(admin, 'POST', '/api/bookings').allowed, true);
  assert.equal(canAccessEndpoint(admin, 'PUT', '/api/bookings/bk_101').allowed, true);
  assert.equal(canAccessEndpoint(bhBoisar, 'POST', '/api/bookings').allowed, true);
  assert.equal(canAccessEndpoint(bhBoisar, 'PUT', '/api/bookings/bk_101').allowed, true);

  // Sales Exec denied direct booking edit endpoints (PUT/PATCH/DELETE)
  assert.equal(canAccessEndpoint(sales, 'PUT', '/api/bookings/bk_101').status, 403);
  assert.equal(canAccessEndpoint(sales, 'PATCH', '/api/bookings/bk_101').status, 403);
});

test('validateBookingFormEditAccess blocks Accountant edits everywhere except Brokerage Received Yes/No toggle', () => {
  const admin = STAFF_LIST[0];
  const bhBoisar = STAFF_LIST[1];
  const accountant = STAFF_LIST[3];
  const sales = STAFF_LIST[4];

  // Accountant cannot submit/create booking forms
  const accSubmit = validateBookingFormEditAccess(
    accountant,
    'create_or_submit',
    UNBOOKED_LEAD,
    { ...UNBOOKED_LEAD, status: 'Booked', agreementValue: '4000000' },
    STAFF_LIST
  );
  assert.equal(accSubmit.allowed, false);
  assert.equal(accSubmit.status, 403);

  // Accountant cannot edit existing booking form details (Agreement Value, Revenue, Token, Unit, Carpet Area, etc.)
  const accEditAgreement = validateBookingFormEditAccess(
    accountant,
    'lead_update',
    BOISAR_BOOKING,
    { ...BOISAR_BOOKING, agreementValue: '5000000', bookingRevenue: 150000 },
    STAFF_LIST
  );
  assert.equal(accEditAgreement.allowed, false);
  assert.equal(accEditAgreement.status, 403);

  const accEditAction = validateBookingFormEditAccess(
    accountant,
    'edit',
    BOISAR_BOOKING,
    { agreementValue: '5000000' },
    STAFF_LIST
  );
  assert.equal(accEditAction.allowed, false);
  assert.equal(accEditAction.status, 403);

  // Accountant CAN still toggle ONLY Brokerage Received (Yes/No) on active non-cancelled booking
  const brokerageTogglePayload = applyBrokerageReceivedUpdate(BOISAR_BOOKING, 'Yes', accountant);
  assert.equal(isBrokerageReceivedStatusOnlyPayload(brokerageTogglePayload, BOISAR_BOOKING), true);
  const accBrokerageOnly = validateBookingFormEditAccess(
    accountant,
    'lead_update',
    BOISAR_BOOKING,
    brokerageTogglePayload,
    STAFF_LIST
  );
  assert.equal(accBrokerageOnly.allowed, true);
  assert.equal(accBrokerageOnly.status, 200);

  // Accountant CANNOT even toggle brokerage on a cancelled booking (cancelled records stay strictly view-only)
  const cancelledTogglePayload = applyBrokerageReceivedUpdate(CANCELLED_BOOKING, 'Yes', accountant);
  const accCancelled = validateBookingFormEditAccess(
    accountant,
    'lead_update',
    CANCELLED_BOOKING,
    cancelledTogglePayload,
    STAFF_LIST
  );
  assert.equal(accCancelled.allowed, false);
  assert.equal(accCancelled.status, 403);

  // Sales Executive cannot edit existing booking details
  const salesEditExisting = validateBookingFormEditAccess(
    sales,
    'lead_update',
    BOISAR_BOOKING,
    { ...BOISAR_BOOKING, agreementValue: '4900000' },
    STAFF_LIST
  );
  assert.equal(salesEditExisting.allowed, false);
  assert.equal(salesEditExisting.status, 403);

  // Admin & own-branch Branch Head retain full booking form edit permissions
  const adminEdit = validateBookingFormEditAccess(
    admin,
    'lead_update',
    VIRAR_BOOKING,
    { ...VIRAR_BOOKING, agreementValue: '5800000' },
    STAFF_LIST
  );
  assert.equal(adminEdit.allowed, true);

  const bhOwnEdit = validateBookingFormEditAccess(
    bhBoisar,
    'lead_update',
    BOISAR_BOOKING,
    { ...BOISAR_BOOKING, agreementValue: '4700000' },
    STAFF_LIST
  );
  assert.equal(bhOwnEdit.allowed, true);

  const bhOtherBranchEdit = validateBookingFormEditAccess(
    bhBoisar,
    'lead_update',
    VIRAR_BOOKING,
    { ...VIRAR_BOOKING, agreementValue: '5800000' },
    STAFF_LIST
  );
  assert.equal(bhOtherBranchEdit.allowed, false);
  assert.equal(bhOtherBranchEdit.status, 403);
});
