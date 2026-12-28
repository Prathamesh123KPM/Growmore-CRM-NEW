import test from 'node:test';
import assert from 'node:assert/strict';

(globalThis as any).__DISABLE_CLOUD_SYNC__ = true;

import { validateAndNormalizeIndianPhone } from '../src/utils/phoneValidation';
import {
  DEFAULT_LEAD_SOURCES,
  getAllLeadSourceOptions,
} from '../src/services/leadSourcesService';
import {
  isBookedLead,
  isBookingConfirmed,
  isBookingPendingApproval,
} from '../src/leadRouting';
import {
  applyCloudLeadChanges,
  preserveBookingApprovalProgression,
} from '../src/services/cloudLeadState';
import {
  getBookingsWonMetric,
  getSharedCrmMetrics,
  resolveMissedLeadState,
} from '../src/services/crmMetricsService';
import {
  canUserAccessBookingRecord,
  canUserEditBookingForm,
  scopeBookingRecordsForUser,
} from '../src/utils/bookingAccessUtils';
import {
  validateBookingMandatoryFields,
  validateBookingTokenFieldsIfPresent,
} from '../src/utils/bookingValidationUtils';
import {
  buildBookingSubmissionMetadata,
  resolveBookingApprovedAt,
  resolveBookingSubmittedAt,
} from '../src/utils/bookingDatesUtils';
import { buildBookingStageFields } from '../src/utils/bookingStageUtils';
import { buildBookingApprovalNotificationFromLead } from '../src/utils/bookingApprovalNotificationUtils';
import {
  buildTerminalLeadStageCleanupPatch,
  isLeadBookedOrTerminalForFollowUp,
} from '../src/utils/followUpNotificationUtils';
import { applyCanonicalTokenAmountFields, applyCanonicalBookingDetailAliases } from '../src/utils/bookingValidationUtils';

const SALES_EXEC = {
  id: 'emp_8',
  name: 'Shashank Tiwari',
  role: 'Sales Executive' as const,
  designation: 'Sales Executive',
  department: 'Sales',
  location: 'Palghar',
  email: 'shashank.tiwari@growmore.com',
  phone: '+91 91721 44932',
  status: 'Active' as const,
  joiningDate: '2024-04-01',
  avatar: '',
};

const SUPER_ADMIN = {
  id: 'emp_1',
  name: 'Sandeep Sharma',
  role: 'Super Admin' as const,
  designation: 'MD & CEO',
  department: 'Management',
  location: 'Head Office',
  email: 'sandeep.sharma@growmore.com',
  phone: '+91 91582 56144',
  status: 'Active' as const,
  joiningDate: '2023-01-01',
  avatar: '',
};

const ACCOUNTANT = {
  id: 'emp_14',
  name: 'Nandani Jha',
  role: 'Accountant' as const,
  designation: 'Accountant',
  department: 'Accounts',
  location: 'Head Office',
  email: 'nandani.jha@growmore.com',
  phone: '+91 90000 00014',
  status: 'Active' as const,
  joiningDate: '2024-05-01',
  avatar: '',
};

const OTHER_BRANCH_HEAD = {
  id: 'emp_4',
  name: 'Arvind Sharma',
  role: 'Sales Manager' as const,
  designation: 'Branch Head Virar',
  department: 'Sales',
  location: 'Virar',
  email: 'arvind.sharma@growmore.com',
  phone: '+91 80073 66707',
  status: 'Active' as const,
  joiningDate: '2024-02-01',
  avatar: '',
};

const TEST_STAFF = [SUPER_ADMIN, SALES_EXEC, ACCOUNTANT, OTHER_BRANCH_HEAD];

test('CRM End-to-End Lead Lifecycle reaches Pending Approval without auto-approving and preserves existing confirmed bookings', () => {
  // 1. Validate test lead creation inputs
  assert.ok(DEFAULT_LEAD_SOURCES.includes('Manual Entry'));
  assert.ok(getAllLeadSourceOptions([], DEFAULT_LEAD_SOURCES).includes('Manual Entry'));

  const phoneCheck = validateAndNormalizeIndianPhone('9999999999');
  assert.equal(phoneCheck.isValid, true);
  assert.equal(phoneCheck.normalized, '+91 99999 99999');

  const existingConfirmedLead: any = {
    id: 'REAL-100',
    name: 'Real Customer',
    phone: '+91 98200 11111',
    status: 'Booked',
    stage: 'Booked',
    bookingApprovalStatus: 'Approved',
    bookingSubmittedAt: '2026-12-20T10:00:00.000Z',
    bookingApprovedAt: '2026-12-20T11:00:00.000Z',
    bookingApprovedBy: 'Sandeep Sharma',
    bookingAgreementValue: '₹ 40,00,000',
    agreementValue: '₹ 40,00,000',
    assignedStaffId: 'emp_4',
    assignedTo: 'Arvind Sharma',
    branch: 'Virar',
    carpetAreaSqft: '600',
    otherCharges: '100000',
  };

  let lead: any = {
    id: 'TEST-E2E-1',
    displayId: 'TEST-E2E-1',
    name: 'CRM Test Lead',
    firstName: 'CRM Test',
    lastName: 'Lead',
    phone: phoneCheck.normalized,
    email: 'crmtest@example.com',
    source: 'Manual Entry',
    leadSource: 'Manual Entry',
    projectInterested: 'Fair Township',
    branch: 'Palghar',
    city: 'Palghar',
    assignedStaffId: SALES_EXEC.id,
    assignedTo: SALES_EXEC.name,
    status: 'New Lead',
    stage: 'New Lead',
    isTestLead: true,
    tags: [],
    followUpHistory: [],
    visitHistory: [],
    changeLogs: [],
    createdDate: '2026-12-28',
    createdAt: '2026-12-28T06:00:00.000Z',
    updatedAt: '2026-12-28T06:00:00.000Z',
  };

  // Baseline dashboard count with 1 existing confirmed booking
  const baselineWon = getBookingsWonMetric([existingConfirmedLead, lead]).count;
  assert.equal(baselineWon, 1);

  // 2. Lifecycle progression through configured stages + follow-up + tag + site visit + revisit
  const activeStages = ['Attempted', 'Details Send', 'Opportunity'];
  for (const st of activeStages) {
    lead = {
      ...resolveMissedLeadState({ ...lead, status: st, stage: st }, st),
      updatedAt: new Date().toISOString(),
      changeLogs: [
        {
          id: `log_${st}`,
          timestamp: '28 Dec 2026, 12:30 PM',
          user: SALES_EXEC.name,
          role: SALES_EXEC.role,
          action: `Stage Changed to ${st}`,
          details: `Moved to ${st} during lifecycle check`,
        },
        ...lead.changeLogs,
      ],
    };
    assert.equal(lead.status, st);
    assert.equal(lead.assignedStaffId, SALES_EXEC.id);
    assert.equal(lead.name, 'CRM Test Lead');
  }

  // Schedule and complete follow-up + attach CRM Tag
  lead = {
    ...lead,
    tags: ['hot-lead'],
    nextFollowUpDate: '2026-12-29T11:00:00.000Z',
    followUpNotificationStatus: 'Pending',
    followUpHistory: [
      {
        id: 'fup_e2e_1',
        type: 'Call',
        date: '28 Dec 2026',
        nextFollowUpDate: '2026-12-29T11:00:00.000Z',
        status: 'Scheduled',
        notes: 'Callback requested for floor plan',
      },
      ...lead.followUpHistory,
    ],
  };
  assert.deepEqual(lead.tags, ['hot-lead']);

  // Site Visit done -> Revisit Done
  for (const visitStage of ['Site Visit done', 'Revisit Done']) {
    lead = {
      ...lead,
      status: visitStage,
      stage: visitStage,
      siteVisitDone: true,
      nextFollowUpDate: undefined,
      followUpNotificationStatus: 'Stopped',
      siteVisitNotificationStatus: 'Stopped',
      visitHistory: [
        {
          date: '28 Dec 2026',
          propertyName: 'Fair Township',
          status: 'Completed',
          feedback: `${visitStage} feedback recorded`,
        },
        ...lead.visitHistory,
      ],
    };
    assert.equal(lead.status, visitStage);
  }

  // 3. Booking mandatory validations
  const missingMandatory = validateBookingMandatoryFields({ carpetArea: '', otherCharges: '' });
  assert.equal(missingMandatory.valid, false);
  assert.ok(missingMandatory.errors.carpetArea);
  assert.ok(missingMandatory.errors.otherCharges);

  const emptyToken = validateBookingTokenFieldsIfPresent({ tokenAmount: '' }, { required: true });
  assert.equal(emptyToken.valid, false);
  assert.ok(emptyToken.error);

  const negativeToken = validateBookingTokenFieldsIfPresent({ tokenAmount: '-500' }, { required: true });
  assert.equal(negativeToken.valid, false);
  assert.ok(negativeToken.error);

  const validMandatory = validateBookingMandatoryFields({
    carpetArea: '650 Sq.Ft',
    otherCharges: 'Parking + Society ₹1,50,000',
  });
  const validToken = validateBookingTokenFieldsIfPresent({ tokenAmount: '100000' }, { required: true });
  assert.equal(validMandatory.valid, true);
  assert.equal(validToken.valid, true);
  assert.equal(validToken.numericValue, 100000);

  // 4. Submit booking into Pending Approval (NEVER auto-approved)
  const submitIso = new Date(Date.now() + 1000).toISOString();
  const stageFields = buildBookingStageFields('Growmore Offer');
  const submissionMeta = buildBookingSubmissionMetadata({
    existingLead: lead,
    submittedBy: SALES_EXEC.name,
    nowIso: submitIso,
  });
  const bookedLead: any = applyCanonicalBookingDetailAliases(
    applyCanonicalTokenAmountFields(
      {
        ...lead,
        ...submissionMeta,
        ...stageFields,
        status: 'Booking Done',
        stage: 'Booking Done',
        bookingApprovalStatus: 'Pending Approval',
        bookingCustomerName: 'CRM Test Lead',
        bookingCustomerPhone: '+91 99999 99999',
        bookingProjectName: 'Fair Township',
        bookingUnitNo: 'B-402',
        unitNumber: 'B-402',
        bookingAgreementValue: '₹ 42,50,000',
        agreementValue: '₹ 42,50,000',
        bookingValue: '₹ 42,50,000',
        brokerageAmount: '85000',
        updatedAt: submitIso,
      },
      validToken.numericValue
    ),
    validMandatory.carpetArea,
    validMandatory.otherCharges
  );

  // Terminal cleanup stops pending reminders without approving
  const finalPendingLead: any = {
    ...bookedLead,
    ...(isLeadBookedOrTerminalForFollowUp(bookedLead)
      ? buildTerminalLeadStageCleanupPatch(bookedLead, bookedLead.status)
      : {}),
  };

  assert.equal(finalPendingLead.status, 'Booking Done');
  assert.equal(finalPendingLead.bookingApprovalStatus, 'Pending Approval');
  assert.equal(isBookedLead(finalPendingLead), true);
  assert.equal(isBookingPendingApproval(finalPendingLead), true);
  assert.equal(isBookingConfirmed(finalPendingLead), false);
  assert.ok(resolveBookingSubmittedAt(finalPendingLead));
  assert.equal(resolveBookingApprovedAt(finalPendingLead), undefined);
  assert.equal(finalPendingLead.bookingApprovedBy, undefined);

  // SSE / Cloud state merge preserves Pending Approval without regressing
  const synced = applyCloudLeadChanges(
    [existingConfirmedLead, lead],
    [{ type: 'modified', id: finalPendingLead.id, lead: finalPendingLead }]
  );
  const storedTest = synced.find(l => l.id === finalPendingLead.id)!;
  assert.equal(storedTest.bookingApprovalStatus, 'Pending Approval');
  assert.equal(isBookingConfirmed(preserveBookingApprovalProgression(storedTest, storedTest)), false);

  // Notification created for Admin review (Status: Pending Approval)
  const notif = buildBookingApprovalNotificationFromLead(finalPendingLead);
  assert.ok(notif);
  assert.equal(notif!.status, 'Pending Approval');

  // Metrics & Role-Based Visibility:
  // Confirmed Bookings Won must stay 1 (only existingConfirmedLead), while booking approvals pending is 1
  const metrics = getSharedCrmMetrics([existingConfirmedLead, finalPendingLead]);
  assert.equal(metrics.bookingsWon.count, 1);

  assert.equal(canUserAccessBookingRecord(SUPER_ADMIN, finalPendingLead, TEST_STAFF), true);
  assert.equal(canUserAccessBookingRecord(SALES_EXEC, finalPendingLead, TEST_STAFF), true);
  assert.equal(canUserAccessBookingRecord(OTHER_BRANCH_HEAD, finalPendingLead, TEST_STAFF), false);
  assert.equal(canUserEditBookingForm(ACCOUNTANT, finalPendingLead, TEST_STAFF), false);
  assert.equal(scopeBookingRecordsForUser([existingConfirmedLead, finalPendingLead], ACCOUNTANT, TEST_STAFF).length, 2);
});
