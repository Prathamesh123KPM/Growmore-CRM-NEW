import fs from 'fs';
import { Client } from 'pg';

async function main() {
  const leadsPath = 'data/leads.json';
  const allLeads = JSON.parse(fs.readFileSync(leadsPath, 'utf8'));
  const ninetyNine = allLeads.filter((l: any) => l.source === '99acres' && l.id && l.id.startsWith('L-'));

  console.log(`Syncing ${ninetyNine.length} 99acres leads to PostgreSQL...`);

  const pg = new Client({
    host: 'aws-0-ap-northeast-2.pooler.supabase.com',
    port: 5432,
    user: 'postgres.pvcymitlqoypixcskcvt',
    password: 'notyourcrm@080',
    database: 'postgres',
    ssl: { rejectUnauthorized: false }
  });

  await pg.connect();
  let count = 0;

  const queryText = `
    INSERT INTO public.leads (
      id, name, phone, email, city, budget, status, stage, priority,
      assigned_staff_id, assigned_to, branch, project, source, campaign,
      created_at, updated_at, data
    ) VALUES (
      $1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, NOW(), $17
    )
    ON CONFLICT (id) DO UPDATE SET
      updated_at = NOW(),
      name = EXCLUDED.name,
      data = EXCLUDED.data;
  `;

  for (const l of ninetyNine) {
    await pg.query(queryText, [
      l.id,
      l.name,
      l.phone || null,
      l.email || null,
      l.city || 'Palghar',
      l.budget || '',
      l.status || 'New Lead',
      l.stage || 'New Lead',
      l.priority || 'High',
      l.assignedStaffId || 'unassigned',
      l.assignedTo || 'Unassigned',
      l.branch || 'Palghar',
      l.project || l.projectInterested || '99acres Portal Project',
      '99acres',
      l.campaign || '99acres Direct Integration',
      l.createdAt || new Date().toISOString(),
      JSON.stringify(l)
    ]);
    count++;
  }

  await pg.end();
  console.log(`✅ Successfully synced ${count} 99acres leads to PostgreSQL!`);
}

main().catch(err => {
  console.error('PostgreSQL sync failed:', err);
  process.exit(1);
});
