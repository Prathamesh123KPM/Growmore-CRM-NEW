import { cleanupDuplicateOrphanBookings, BookingRecord } from '../src/utils/bookingCleanupUtils';
import { REAL_FACEBOOK_LEADS } from '../src/realLeads';
import { Lead } from '../src/types';

/**
 * Growmore CRM - Duplicate & Orphan Bookings Cleanup Script
 * 
 * Usage:
 *   npx tsx scripts/cleanupDuplicateOrphanBookings.ts
 */
export async function runScriptCleanup(
  customLeads?: Lead[],
  customBookings?: BookingRecord[]
) {
  console.log('=====================================================');
  console.log('🏢 Growmore CRM - Booking Deduplication & Cleanup Run');
  console.log('=====================================================');

  const leads = customLeads || REAL_FACEBOOK_LEADS;
  console.log(`Loaded ${leads.length} CRM Leads.`);

  // Simulated or input bookings
  const bookings: BookingRecord[] = customBookings || [
    // Duplicate submissions for the same lead and unit
    {
      id: 'BK-101',
      leadId: '# 101',
      unitNumber: '101',
      bookingName: 'Fia Aangan Unit 101',
      applicantName: 'Rohan Sharma',
      projectUnit: 'Fia Aangan - Flat #101',
      stage: 'Confirmed',
      source: 'Facebook Ads',
      bookedBySales: 'Sandeep Sharma',
      bookedOn: '2026-10-14',
      agreementValue: '₹25.0 Lakh', // Hardcoded default
      amountNumber: 2500000
    },
    {
      id: 'BK-lead_101',
      leadId: '#lead_101',
      unitNumber: '101',
      bookingName: 'Fia Aangan Unit 101',
      applicantName: 'Rohan Sharma',
      projectUnit: 'Fia Aangan - Flat #101',
      stage: 'Confirmed',
      source: 'Facebook Ads',
      bookedBySales: 'Sandeep Sharma',
      bookedOn: '2026-10-14',
      agreementValue: '₹38,00,000', // Actual entered value
      amountNumber: 3800000
    },
    // Orphan booking with fake ID
    {
      id: 'BK-99999',
      leadId: '# 31200',
      unitNumber: '502',
      bookingName: 'Unknown Project Unit 502',
      applicantName: 'Ghost Client',
      projectUnit: 'Unknown - Unit 502',
      stage: 'Confirmed',
      source: 'Meta Ads',
      bookedBySales: 'Sales Exec',
      bookedOn: '2026-10-14',
      agreementValue: '₹25.0 Lakh',
      amountNumber: 2500000
    }
  ];

  console.log(`Processing ${bookings.length} bookings for analysis...`);
  const result = cleanupDuplicateOrphanBookings(leads, bookings);

  console.log('\n--- Cleanup Summary ---');
  console.log(`✅ Duplicates Removed: ${result.duplicatesRemoved}`);
  console.log(`✅ Orphans Removed:    ${result.orphansRemoved}`);
  console.log(`✅ Amounts Corrected:  ${result.fixedAmounts}`);
  console.log(`✅ Clean Bookings Left:${result.cleanedBookings.length}`);
  console.log('\n--- Details ---');
  result.details.forEach(d => console.log(` • ${d}`));
  console.log('=====================================================\n');

  return result;
}

// Execute directly if run via CLI
if (import.meta.url === `file://${process.argv[1]}`) {
  runScriptCleanup()
    .then(() => process.exit(0))
    .catch(err => {
      console.error('Error during cleanup:', err);
      process.exit(1);
    });
}
