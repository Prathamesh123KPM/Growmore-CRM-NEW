import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { canAccessView } from '../src/auth/permissionService';
import { Staff } from '../src/types';

const rootDir = path.resolve(process.cwd());

test('Booking notification Review Details navigates with leadId and auto-opens booking details dossier', () => {
  const appTsx = fs.readFileSync(path.join(rootDir, 'src/App.tsx'), 'utf8');
  const bookingsPagesTsx = fs.readFileSync(path.join(rootDir, 'src/pages/bookings/BookingsPages.tsx'), 'utf8');
  const bookingDetailsTsx = fs.readFileSync(path.join(rootDir, 'src/components/BookingDetailsView.tsx'), 'utf8');

  // changeView handles bookings routes with leadId extraParam instead of treating leadId as branch
  assert.match(appTsx, /view === 'bookings\/admin-approvals'/);
  assert.match(appTsx, /changeView\('bookings\/admin-approvals', lead\.id\)/);
  assert.match(appTsx, /initialReviewLeadId=\{appActiveLeadId\}/);

  // AdminBookingsPage accepts initialReviewLeadId and opens FullBookingModal (setSelectedLeadForReview)
  assert.match(bookingsPagesTsx, /initialReviewLeadId\?: string;/);
  assert.match(bookingsPagesTsx, /setSelectedLeadForReview\(matchedLead\)/);
  assert.match(bookingsPagesTsx, /onClearInitialReviewLeadId\?\.\(\)/);

  // BookingDetailsView supports initialSelectedLeadId fallback route
  assert.match(bookingDetailsTsx, /initialSelectedLeadId\?: string;/);
  assert.match(appTsx, /initialSelectedLeadId=\{appActiveLeadId\}/);

  // Both Super Admin and Director have access to bookings/admin-approvals matching notification bell
  const superAdmin = { id: 'emp_1', name: 'Sandeep Sharma', role: 'Super Admin', status: 'Active', email: 's@g.com' } as Staff;
  const director = { id: 'emp_2', name: 'Hemlata Sharma', role: 'Director', status: 'Active', email: 'h@g.com' } as Staff;
  assert.equal(canAccessView(superAdmin, 'bookings/admin-approvals').allowed, true);
  assert.equal(canAccessView(director, 'bookings/admin-approvals').allowed, true);
});
