import { db, collection, getDocs, writeBatch, doc } from '../src/firebase';
import { supabase } from '../src/supabase';

/**
 * Permanently deletes all leads from Firebase Firestore and Supabase
 * so the CRM starts with an empty lead database.
 */
async function deleteAllLeads() {
  console.log('Fetching leads from Firebase Firestore...');
  const snapshot = await getDocs(collection(db, 'leads'));
  console.log(`Found ${snapshot.docs.length} leads in Firestore.`);

  const batchSize = 400;
  let deleted = 0;
  for (let i = 0; i < snapshot.docs.length; i += batchSize) {
    const chunk = snapshot.docs.slice(i, i + batchSize);
    const batch = writeBatch(db);
    for (const d of chunk) {
      batch.delete(doc(db, 'leads', d.id));
    }
    await batch.commit();
    deleted += chunk.length;
    console.log(`Firestore deleted ${deleted}/${snapshot.docs.length}`);
  }

  try {
    const { error } = await supabase.from('leads').delete().neq('id', '');
    if (error) throw error;
    console.log('Supabase: deleted all leads.');
  } catch (err: any) {
    console.warn('Supabase delete skipped/restricted:', err?.message || err);
  }
}

deleteAllLeads()
  .then(() => process.exit(0))
  .catch((err) => {
    console.error('Failed to delete leads:', err);
    process.exit(1);
  });
