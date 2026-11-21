import { db, collection, doc, writeBatch, getDocs } from '../src/firebase';
import { cleanLeadForFirestore, cleanForFirestore } from '../src/firebaseSync';
import { REAL_FACEBOOK_LEADS } from '../src/realLeads';
import { INITIAL_LEAD_ROUTING_RULES } from '../src/leadRouting';

async function seed() {
  console.log(`🚀 Starting Firestore seeding with ${REAL_FACEBOOK_LEADS.length} leads and ${INITIAL_LEAD_ROUTING_RULES.length} routing rules...`);

  // 1. Seed Leads
  const chunkSize = 250;
  let totalUploaded = 0;

  for (let i = 0; i < REAL_FACEBOOK_LEADS.length; i += chunkSize) {
    const chunk = REAL_FACEBOOK_LEADS.slice(i, i + chunkSize);
    const batch = writeBatch(db);

    for (const lead of chunk) {
      if (!lead || !lead.id) continue;
      const ref = doc(db, 'leads', lead.id);
      batch.set(ref, cleanLeadForFirestore(lead), { merge: true });
      totalUploaded++;
    }

    await batch.commit();
    console.log(`✅ Uploaded batch ${Math.floor(i / chunkSize) + 1}: ${totalUploaded} / ${REAL_FACEBOOK_LEADS.length} leads to Firestore`);
  }

  // 2. Seed Routing Rules
  if (INITIAL_LEAD_ROUTING_RULES.length > 0) {
    const rulesBatch = writeBatch(db);
    for (const rule of INITIAL_LEAD_ROUTING_RULES) {
      if (!rule || !rule.id) continue;
      const ref = doc(db, 'routing_rules', rule.id);
      rulesBatch.set(ref, cleanForFirestore(rule), { merge: true });
    }
    await rulesBatch.commit();
    console.log(`✅ Uploaded ${INITIAL_LEAD_ROUTING_RULES.length} routing rules to Firestore`);
  }

  // 3. Verify
  const leadsSnap = await getDocs(collection(db, 'leads'));
  console.log(`🎉 VERIFIED: Total leads now live in Firestore: ${leadsSnap.size}`);
  const rulesSnap = await getDocs(collection(db, 'routing_rules'));
  console.log(`🎉 VERIFIED: Total routing rules live in Firestore: ${rulesSnap.size}`);

  process.exit(0);
}

seed().catch(err => {
  console.error('❌ Seeding error:', err);
  process.exit(1);
});
