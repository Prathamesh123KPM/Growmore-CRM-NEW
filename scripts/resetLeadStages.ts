import { db, collection, getDocs, writeBatch, doc } from '../src/firebase';
import { supabase } from '../src/supabase';

function needsReset(raw: Record<string, any>): boolean {
  if (!raw) return false;
  const status = String(raw.status || '').trim();
  const stage = String(raw.stage || '').trim();
  if ((status && status !== 'New Lead') || (stage && stage !== 'New Lead')) return true;
  if (raw.subStatus) return true;
  if (raw.nextFollowUpDate || raw.lastFollowUp || raw.siteVisitScheduledAt) return true;
  if (raw.bookingDetails || raw.bookingValue || raw.bookingStatus || raw.bookingApprovalStatus || raw.isBooked || raw.bookedAt || raw.dealClosedAt) return true;
  if (raw.cancelledAt || raw.cancellationReason || raw.unqualifiedReason || raw.lostReason) return true;
  if (Array.isArray(raw.followUpHistory) && raw.followUpHistory.length > 0) return true;
  if (Array.isArray(raw.visitHistory) && raw.visitHistory.length > 0) return true;
  if (raw.siteVisitsCount && raw.siteVisitsCount > 0) return true;
  return false;
}

function sanitizeResetLeadData(raw: Record<string, any>) {
  const existingData: Record<string, any> = { ...(raw || {}) };
  existingData.status = 'New Lead';
  existingData.stage = 'New Lead';
  delete existingData.subStatus;
  delete existingData.nextFollowUpDate;
  delete existingData.lastFollowUp;
  delete existingData.siteVisitScheduledAt;
  delete existingData.bookingDetails;
  delete existingData.bookingValue;
  delete existingData.bookingStatus;
  delete existingData.bookingApprovalStatus;
  delete existingData.bookingApprovalRequestedBy;
  delete existingData.bookingApprovalRequestedAt;
  delete existingData.cancelledAt;
  delete existingData.cancellationReason;
  delete existingData.isBooked;
  delete existingData.bookedAt;
  delete existingData.dealClosedAt;
  delete existingData.unqualifiedReason;
  delete existingData.lostReason;
  delete existingData.whatsappConnected;
  delete existingData.whatsappContactedDate;
  existingData.followUpHistory = [];
  existingData.visitHistory = [];
  existingData.changeLogs = [];
  existingData.callsCount = 0;
  existingData.siteVisitsCount = 0;
  return existingData;
}

/**
 * Resets only leads in Firebase Firestore (and Supabase if active) that have
 * non-'New Lead' stages or activity/followup/visit/booking history.
 */
async function resetAllLeadStages() {
  console.log('Fetching leads from Firebase Firestore...');
  const snapshot = await getDocs(collection(db, 'leads'));
  const dirtyDocs = snapshot.docs.filter((d) => needsReset(d.data()));
  console.log(`Found ${snapshot.docs.length} total leads; ${dirtyDocs.length} need stage/activity reset.`);

  if (dirtyDocs.length > 0) {
    const batchSize = 50;
    let firestoreUpdated = 0;
    for (let i = 0; i < dirtyDocs.length; i += batchSize) {
      const chunk = dirtyDocs.slice(i, i + batchSize);
      const batch = writeBatch(db);
      for (const d of chunk) {
        batch.set(doc(db, 'leads', d.id), sanitizeResetLeadData(d.data()));
      }
      await batch.commit();
      firestoreUpdated += chunk.length;
      console.log(`Firestore progress: ${firestoreUpdated}/${dirtyDocs.length}`);
    }
    console.log(`Firestore: successfully reset ${firestoreUpdated} leads to 'New Lead' stage.`);
  } else {
    console.log('All leads in Firestore are already at clean New Lead stage.');
  }

  try {
    const { data, error } = await supabase.from('leads').select('id, status, stage, data');
    if (error) throw error;
    const dirtyRows = (data || []).filter((r: any) => needsReset({ ...(r.data || {}), status: r.status, stage: r.stage }));
    const nowIso = new Date().toISOString();
    for (let i = 0; i < dirtyRows.length; i += 50) {
      const chunk = dirtyRows.slice(i, i + 50).map((row: any) => ({
        id: row.id,
        status: 'New Lead',
        stage: 'New Lead',
        data: sanitizeResetLeadData(row.data || {}),
        updated_at: nowIso,
      }));
      const { error: upErr } = await supabase.from('leads').upsert(chunk, { onConflict: 'id' });
      if (upErr) throw upErr;
    }
    console.log(`Supabase: successfully reset ${dirtyRows.length} leads.`);
  } catch (err: any) {
    console.warn('Supabase reset skipped/restricted:', err?.message || err);
  }
}

resetAllLeadStages()
  .then(() => process.exit(0))
  .catch((err) => {
    console.error('Failed to reset lead stages:', err);
    process.exit(1);
  });
