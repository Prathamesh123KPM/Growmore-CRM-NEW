import type { Lead, Staff } from '../types';
import { formatDate } from './formatUtils';

export function isAccountantUser(user?: Staff | null): boolean {
  if (!user) return false;
  const role = String(user.role || '').toLowerCase().trim();
  const id = String(user.id || '').toLowerCase().trim();
  const dept = String(user.department || '').toLowerCase().trim();
  return role === 'accountant' || id === 'emp_accounts' || dept === 'accounts';
}

export function isCancelledBookingRecord(lead: Lead | any): boolean {
  if (!lead) return false;
  const status = String(lead.status || '').toLowerCase().trim();
  const approval = String(lead.bookingApprovalStatus || '').toLowerCase().trim();
  const bookingStatus = String(lead.bookingStatus || '').toLowerCase().trim();
  return (
    status === 'booking cancelled' ||
    status === 'cancelled' ||
    approval === 'cancelled' ||
    bookingStatus === 'booking cancelled' ||
    bookingStatus === 'cancelled' ||
    Boolean(lead.cancelledAt) ||
    Boolean(lead.cancellationReason)
  );
}

export function isTrackedBookingRecord(lead: Lead | any): boolean {
  if (!lead) return false;
  const status = String(lead.status || '').toLowerCase().trim();
  const stage = String(lead.stage || '').toLowerCase().trim();
  return (
    isCancelledBookingRecord(lead) ||
    status === 'booked' ||
    status === 'deal closed' ||
    status === 'won' ||
    stage === 'booked' ||
    stage === 'booking' ||
    stage === 'deal closed' ||
    Boolean(lead.bookingValue) ||
    Boolean(lead.bookingAgreementValue) ||
    Boolean(lead.bookingCustomerName) ||
    Boolean(lead.bookingApprovalStatus) ||
    Boolean(lead.bookedAt)
  );
}

export function getBrokerageReceivedYesNo(lead: Lead | any): 'Yes' | 'No' {
  if (!lead) return 'No';
  if (lead.brokerageReceived === 'Yes') return 'Yes';
  if (lead.brokerageReceived === 'No') return 'No';
  return lead.brokerageStatus === 'Fully Received' ? 'Yes' : 'No';
}

export function applyBrokerageReceivedUpdate(
  lead: Lead,
  nextValue: 'Yes' | 'No',
  actor?: Staff | null
): Lead {
  // Cancelled bookings must remain strictly view-only
  if (isCancelledBookingRecord(lead)) {
    return lead;
  }

  const nowStr = formatDate(new Date());
  const nextBrokerageStatus: Lead['brokerageStatus'] =
    nextValue === 'Yes'
      ? 'Fully Received'
      : lead.brokerageStatus === 'Fully Received'
      ? 'Pending'
      : (lead.brokerageStatus || 'Pending');

  return {
    ...lead,
    brokerageReceived: nextValue,
    brokerageStatus: nextBrokerageStatus,
    brokerageReceivedDate:
      nextValue === 'Yes'
        ? (lead.brokerageReceivedDate || new Date().toISOString().split('T')[0])
        : '',
    changeLogs: [
      {
        id: `log_brokerage_${Date.now()}_${lead.id}`,
        timestamp: nowStr,
        user: actor?.name || 'Accountant',
        role: actor?.role || 'Accountant',
        action: 'Brokerage Received Status Updated',
        details: `Brokerage Received set to ${nextValue} by ${actor?.name || 'Accountant'}.`,
      },
      ...(lead.changeLogs || []),
    ],
  };
}
