import { initializeApp, deleteApp } from 'firebase/app';
import { getFirestore, collection, onSnapshot, terminate } from 'firebase/firestore';
import { createHash } from 'node:crypto';
import { writeFile } from 'node:fs/promises';
import { db } from '../src/firebase';
import { RAW_STAFF_LIST } from '../src/data';
import { scopeLeadsByRoleAndBranch, getSharedCrmMetrics } from '../src/services/crmMetricsService';
const appA = initializeApp(db.app.options, `consistency-a-${Date.now()}`);
const appB = initializeApp(db.app.options, `consistency-b-${Date.now()}`);
const databases = [getFirestore(appA), getFirestore(appB)];
const unsubscribe: (() => void)[] = [];
const timer = setTimeout(() => { console.error('Read-only consistency check timed out'); process.exit(2); }, 25000);
try {
  const snapshots = await Promise.all(databases.map(database => new Promise<any[]>((resolve, reject) => {
    unsubscribe.push(onSnapshot(collection(database, 'leads'), snapshot => {
      if (!snapshot.metadata.fromCache) resolve(snapshot.docs.map(doc => ({ ...doc.data(), id: doc.id })));
    }, reject));
  })));
  const identity = (leads: any[]) => leads.map(lead => JSON.stringify([lead.id, lead.status, lead.assignedStaffId, lead.assignedTo, lead.nextFollowUpDate])).sort();
  const signatures = snapshots.map(leads => createHash('sha256').update(identity(leads).join('\n')).digest('hex'));
  if (signatures[0] !== signatures[1]) throw new Error('Independent cloud snapshots differed; live concurrent writes may require another comparison.');
  const user = RAW_STAFF_LIST.find(staff => staff.id === 'emp_1')!;
  const now = new Date();
  const scopes = snapshots.map(leads => scopeLeadsByRoleAndBranch(leads, { currentUser: user }));
  const metrics = scopes.map(leads => getSharedCrmMetrics(leads, { currentUser: user, now }));
  const summary = metrics.map(metric => ({ totalLeads: metric.totalLeads.count, noFutureActivity: metric.noFutureActivity.count,
    newEnquiries: metric.newEnquiries.count, statusWise: metric.statusWise }));
  if (JSON.stringify(summary[0]) !== JSON.stringify(summary[1])) throw new Error('Same-account metrics differed.');
  const report = { checkedAt: now.toISOString(), project: db.app.options.projectId, mode: 'READ ONLY; two independent SDK clients, not physical-device/browser testing',
    counts: snapshots.map(leads => leads.length), signatures, sameAccount: user.id, metrics: summary, writesPerformed: 0 };
  await writeFile('docs/CLOUD_READONLY_VERIFICATION.json', JSON.stringify(report, null, 2));
  console.log(JSON.stringify(report, null, 2));
} finally {
  clearTimeout(timer); unsubscribe.forEach(stop => stop());
  await Promise.all(databases.map(database => terminate(database)));
  await Promise.all([deleteApp(appA), deleteApp(appB)]);
  await terminate(db);
}
