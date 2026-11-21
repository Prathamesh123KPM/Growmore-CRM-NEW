import fs from 'fs';
import path from 'path';
import { db, doc, writeBatch, collection, getDocs } from '../src/firebase';
import { cleanLeadForFirestore } from '../src/firebaseSync';
import { Lead } from '../src/types';

async function main() {
  const filePath = path.join(process.cwd(), 'data', 'leads.json');
  if (!fs.existsSync(filePath)) {
    console.error('data/leads.json not found!');
    process.exit(1);
  }

  const leads: Lead[] = JSON.parse(fs.readFileSync(filePath, 'utf8'));
  console.log(`🚀 Syncing ${leads.length} leads from data/leads.json to Firebase Firestore...`);

  const chunkSize = 200;
  let totalUploaded = 0;

  for (let i = 0; i < leads.length; i += chunkSize) {
    const chunk = leads.slice(i, i + chunkSize);
    const batch = writeBatch(db);

    for (const lead of chunk) {
      if (!lead || !lead.id) continue;
      const ref = doc(db, 'leads', lead.id);
      batch.set(ref, cleanLeadForFirestore(lead), { merge: true });
      totalUploaded++;
    }

    await batch.commit();
    console.log(`✅ Uploaded batch ${Math.floor(i / chunkSize) + 1}/${Math.ceil(leads.length / chunkSize)}: ${totalUploaded}/${leads.length}`);
    await new Promise(r => setTimeout(r, 100));
  }

  const leadsSnap = await getDocs(collection(db, 'leads'));
  console.log(`🎉 VERIFIED: Total leads now in Firestore: ${leadsSnap.size}`);
  process.exit(0);
}

main().catch(err => {
  console.error('Sync failed:', err);
  process.exit(1);
});
