import { db } from '../src/firebase';
import { collection, getDocsFromServer, terminate } from 'firebase/firestore';
import fs from 'node:fs/promises';
const timeout = setTimeout(() => { console.error('Cloud audit timed out'); process.exit(2); }, 30000);
try {
  const snapshot = await getDocsFromServer(collection(db, 'leads'));
  const cloud = new Map(snapshot.docs.map(doc => [doc.id, { ...doc.data(), id: doc.id }]));
  const local = JSON.parse(await fs.readFile('public/data/leads.json', 'utf8'));
  const shipped = new Map<string, any>(local.map((lead: any) => [lead.id, lead]));
  const onlyInCloud = [...cloud.keys()].filter(id => !shipped.has(id)).sort();
  const onlyInStatic = [...shipped.keys()].filter(id => !cloud.has(id)).sort();
  const fields = ['status', 'assignedStaffId', 'assignedTo', 'nextFollowUpDate', 'bookingApprovalStatus'];
  const differing = [...cloud].flatMap(([id, lead]) => {
    const other = shipped.get(id);
    if (!other) return [];
    const changedFields = fields.filter(field => JSON.stringify(lead[field] ?? null) !== JSON.stringify(other[field] ?? null));
    return changedFields.length ? [{ id, fields: changedFields }] : [];
  });
  const statusCounts = (leads: any[]) => leads.reduce((counts, lead) => {
    const status = String(lead.status || '(missing)'); counts[status] = (counts[status] || 0) + 1; return counts;
  }, {} as Record<string, number>);
  const report = { checkedAt: new Date().toISOString(), project: db.app.options.projectId,
    cloudCount: cloud.size, staticCount: shipped.size, onlyInCloud, onlyInStatic, differing,
    cloudStatusCounts: statusCounts([...cloud.values()]), staticStatusCounts: statusCounts([...shipped.values()]) };
  await fs.writeFile('docs/CLOUD_CONSISTENCY_AUDIT.json', JSON.stringify(report, null, 2));
  console.log(JSON.stringify({ cloudCount: cloud.size, staticCount: shipped.size, onlyInCloud: onlyInCloud.length,
    onlyInStatic: onlyInStatic.length, differentRecords: differing.length, cloudStatusCounts: report.cloudStatusCounts,
    staticStatusCounts: report.staticStatusCounts }, null, 2));
} finally { clearTimeout(timeout); await terminate(db); }
