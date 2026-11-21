import fs from 'fs';
import path from 'path';
import { Client } from 'pg';
import { createClient } from '@supabase/supabase-js';
import { RAW_STAFF_LIST } from '../src/data';
import { DEFAULT_PIPELINE_STAGES } from '../src/services/pipelineStagesService';

const SUPABASE_URL = process.env.VITE_SUPABASE_URL || 'https://pvcymitlqoypixcskcvt.supabase.co';
const SUPABASE_KEY = process.env.VITE_SUPABASE_PUBLISHABLE_KEY || 'sb_publishable_8Pfst7GPOTUFEqeuVYAC-w_Mg4U7w1S';
const DB_HOST = 'aws-0-ap-northeast-2.pooler.supabase.com';
const DB_PORT = 5432;
const DB_USER = 'postgres.pvcymitlqoypixcskcvt';
const DB_PASS = 'notyourcrm@080';
const DB_NAME = 'postgres';

function stripNullBytes<T>(value: T): T {
  if (typeof value === 'string') {
    return value.replace(/\0/g, '') as any;
  }
  if (Array.isArray(value)) {
    return value.map(stripNullBytes) as any;
  }
  if (value !== null && typeof value === 'object') {
    const res: any = {};
    for (const [k, v] of Object.entries(value)) {
      res[k.replace(/\0/g, '')] = stripNullBytes(v);
    }
    return res;
  }
  return value;
}

async function main() {
  console.log('🚀 Starting Supabase Database Migration for Growmore CRM...');

  const pgClient = new Client({
    host: DB_HOST,
    port: DB_PORT,
    user: DB_USER,
    password: DB_PASS,
    database: DB_NAME,
    ssl: { rejectUnauthorized: false },
    connectionTimeoutMillis: 10000
  });

  console.log(`📡 Connecting to PostgreSQL at ${DB_HOST}:${DB_PORT}...`);
  await pgClient.connect();
  console.log('✅ Connected to Supabase PostgreSQL database.');

  // 1. Create Schema & Tables
  console.log('🔨 Step 1: Creating database schema and tables...');
  const schemaSql = `
    -- Leads Table
    CREATE TABLE IF NOT EXISTS public.leads (
      id TEXT PRIMARY KEY,
      name TEXT,
      phone TEXT,
      email TEXT,
      city TEXT,
      budget TEXT,
      status TEXT,
      stage TEXT,
      priority TEXT,
      assigned_staff_id TEXT,
      assigned_to TEXT,
      branch TEXT,
      project TEXT,
      source TEXT,
      campaign TEXT,
      created_at TIMESTAMPTZ,
      updated_at TIMESTAMPTZ DEFAULT NOW(),
      data JSONB NOT NULL DEFAULT '{}'::jsonb
    );

    -- Staff Table
    CREATE TABLE IF NOT EXISTS public.staff (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      email TEXT,
      phone TEXT,
      role TEXT NOT NULL,
      status TEXT DEFAULT 'Active',
      branch TEXT,
      data JSONB NOT NULL DEFAULT '{}'::jsonb,
      updated_at TIMESTAMPTZ DEFAULT NOW()
    );

    -- Routing Rules Table
    CREATE TABLE IF NOT EXISTS public.lead_routing_rules (
      id TEXT PRIMARY KEY,
      name TEXT,
      data JSONB NOT NULL DEFAULT '{}'::jsonb,
      updated_at TIMESTAMPTZ DEFAULT NOW()
    );

    -- Campaign Assignments Table
    CREATE TABLE IF NOT EXISTS public.campaign_assignments (
      id TEXT PRIMARY KEY,
      data JSONB NOT NULL DEFAULT '{}'::jsonb,
      updated_at TIMESTAMPTZ DEFAULT NOW()
    );

    -- CRM Settings Table (targets, pipeline stages, etc.)
    CREATE TABLE IF NOT EXISTS public.crm_settings (
      id TEXT PRIMARY KEY,
      data JSONB NOT NULL DEFAULT '{}'::jsonb,
      updated_at TIMESTAMPTZ DEFAULT NOW()
    );

    -- Bug Reports Table
    CREATE TABLE IF NOT EXISTS public.bug_reports (
      id TEXT PRIMARY KEY,
      title TEXT,
      severity TEXT DEFAULT 'medium',
      status TEXT DEFAULT 'OPEN',
      url TEXT,
      data JSONB NOT NULL DEFAULT '{}'::jsonb,
      created_at TIMESTAMPTZ DEFAULT NOW(),
      updated_at TIMESTAMPTZ DEFAULT NOW()
    );

    -- Performance Indexes
    CREATE INDEX IF NOT EXISTS idx_leads_phone ON public.leads(phone);
    CREATE INDEX IF NOT EXISTS idx_leads_status ON public.leads(status);
    CREATE INDEX IF NOT EXISTS idx_leads_stage ON public.leads(stage);
    CREATE INDEX IF NOT EXISTS idx_leads_assigned_staff ON public.leads(assigned_staff_id);
    CREATE INDEX IF NOT EXISTS idx_leads_created_at ON public.leads(created_at DESC);
    CREATE INDEX IF NOT EXISTS idx_leads_data ON public.leads USING gin(data);

    -- Set Replica Identity to FULL for Supabase Realtime subscriptions
    ALTER TABLE public.leads REPLICA IDENTITY FULL;
    ALTER TABLE public.staff REPLICA IDENTITY FULL;
    ALTER TABLE public.lead_routing_rules REPLICA IDENTITY FULL;
    ALTER TABLE public.campaign_assignments REPLICA IDENTITY FULL;
    ALTER TABLE public.crm_settings REPLICA IDENTITY FULL;
    ALTER TABLE public.bug_reports REPLICA IDENTITY FULL;

    -- Add tables to supabase_realtime publication
    DO $$
    BEGIN
      BEGIN
        ALTER PUBLICATION supabase_realtime ADD TABLE public.leads;
      EXCEPTION WHEN duplicate_object THEN END;

      BEGIN
        ALTER PUBLICATION supabase_realtime ADD TABLE public.staff;
      EXCEPTION WHEN duplicate_object THEN END;

      BEGIN
        ALTER PUBLICATION supabase_realtime ADD TABLE public.lead_routing_rules;
      EXCEPTION WHEN duplicate_object THEN END;

      BEGIN
        ALTER PUBLICATION supabase_realtime ADD TABLE public.campaign_assignments;
      EXCEPTION WHEN duplicate_object THEN END;

      BEGIN
        ALTER PUBLICATION supabase_realtime ADD TABLE public.crm_settings;
      EXCEPTION WHEN duplicate_object THEN END;

      BEGIN
        ALTER PUBLICATION supabase_realtime ADD TABLE public.bug_reports;
      EXCEPTION WHEN duplicate_object THEN END;
    END $$;

    -- Enable RLS and configure open policies for frontend client access
    ALTER TABLE public.leads ENABLE ROW LEVEL SECURITY;
    DROP POLICY IF EXISTS "Allow all access" ON public.leads;
    CREATE POLICY "Allow all access" ON public.leads FOR ALL TO public USING (true) WITH CHECK (true);

    ALTER TABLE public.staff ENABLE ROW LEVEL SECURITY;
    DROP POLICY IF EXISTS "Allow all access" ON public.staff;
    CREATE POLICY "Allow all access" ON public.staff FOR ALL TO public USING (true) WITH CHECK (true);

    ALTER TABLE public.lead_routing_rules ENABLE ROW LEVEL SECURITY;
    DROP POLICY IF EXISTS "Allow all access" ON public.lead_routing_rules;
    CREATE POLICY "Allow all access" ON public.lead_routing_rules FOR ALL TO public USING (true) WITH CHECK (true);

    ALTER TABLE public.campaign_assignments ENABLE ROW LEVEL SECURITY;
    DROP POLICY IF EXISTS "Allow all access" ON public.campaign_assignments;
    CREATE POLICY "Allow all access" ON public.campaign_assignments FOR ALL TO public USING (true) WITH CHECK (true);

    ALTER TABLE public.crm_settings ENABLE ROW LEVEL SECURITY;
    DROP POLICY IF EXISTS "Allow all access" ON public.crm_settings;
    CREATE POLICY "Allow all access" ON public.crm_settings FOR ALL TO public USING (true) WITH CHECK (true);

    ALTER TABLE public.bug_reports ENABLE ROW LEVEL SECURITY;
    DROP POLICY IF EXISTS "Allow all access" ON public.bug_reports;
    CREATE POLICY "Allow all access" ON public.bug_reports FOR ALL TO public USING (true) WITH CHECK (true);
  `;

  await pgClient.query(schemaSql);
  console.log('✅ Database schema, indexes, Realtime publications, and RLS policies created.');

  // 2. Migrate Staff
  console.log('👥 Step 2: Migrating Staff data...');
  if (Array.isArray(RAW_STAFF_LIST) && RAW_STAFF_LIST.length > 0) {
    for (const member of RAW_STAFF_LIST) {
      if (!member.id) continue;
      await pgClient.query(
        `INSERT INTO public.staff (id, name, email, phone, role, status, branch, data, updated_at)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, NOW())
         ON CONFLICT (id) DO UPDATE SET
           name = EXCLUDED.name,
           email = EXCLUDED.email,
           phone = EXCLUDED.phone,
           role = EXCLUDED.role,
           status = EXCLUDED.status,
           branch = EXCLUDED.branch,
           data = EXCLUDED.data,
           updated_at = NOW();`,
        [
          member.id,
          member.name,
          member.email || null,
          member.phone || null,
          member.role,
          member.status || 'Active',
          member.branch || (member as any).location || null,
          JSON.stringify(member)
        ]
      );
    }
    console.log(`✅ Migrated ${RAW_STAFF_LIST.length} staff records.`);
  }

  // 3. Migrate Routing Rules
  console.log('🔀 Step 3: Migrating Lead Routing Rules...');
  const rulesPath = path.join(process.cwd(), 'data', 'routing_rules.json');
  if (fs.existsSync(rulesPath)) {
    const rules = JSON.parse(fs.readFileSync(rulesPath, 'utf8'));
    if (Array.isArray(rules)) {
      for (const rule of rules) {
        if (!rule.id) continue;
        await pgClient.query(
          `INSERT INTO public.lead_routing_rules (id, name, data, updated_at)
           VALUES ($1, $2, $3, NOW())
           ON CONFLICT (id) DO UPDATE SET
             name = EXCLUDED.name,
             data = EXCLUDED.data,
             updated_at = NOW();`,
          [rule.id, rule.name || rule.ruleName || rule.id, JSON.stringify(rule)]
        );
      }
      console.log(`✅ Migrated ${rules.length} lead routing rules.`);
    }
  }

  // 4. Migrate Bug Reports
  console.log('🐛 Step 4: Migrating Bug Reports...');
  const bugsPath = path.join(process.cwd(), 'data', 'bugs.json');
  if (fs.existsSync(bugsPath)) {
    const bugs = JSON.parse(fs.readFileSync(bugsPath, 'utf8'));
    if (Array.isArray(bugs)) {
      for (const bug of bugs) {
        if (!bug.id) continue;
        await pgClient.query(
          `INSERT INTO public.bug_reports (id, title, severity, status, url, data, updated_at)
           VALUES ($1, $2, $3, $4, $5, $6, NOW())
           ON CONFLICT (id) DO UPDATE SET
             title = EXCLUDED.title,
             severity = EXCLUDED.severity,
             status = EXCLUDED.status,
             url = EXCLUDED.url,
             data = EXCLUDED.data,
             updated_at = NOW();`,
          [
            bug.id,
            bug.title || 'Bug Report',
            bug.severity || 'medium',
            bug.status || 'OPEN',
            bug.url || null,
            JSON.stringify(bug)
          ]
        );
      }
      console.log(`✅ Migrated ${bugs.length} bug reports.`);
    }
  }

  // 5. Seed CRM Settings
  console.log('⚙️ Step 5: Seeding CRM settings (pipeline stages, targets)...');
  await pgClient.query(
    `INSERT INTO public.crm_settings (id, data, updated_at)
     VALUES ('pipeline_stages', $1, NOW())
     ON CONFLICT (id) DO UPDATE SET data = EXCLUDED.data, updated_at = NOW();`,
    [JSON.stringify({ stages: DEFAULT_PIPELINE_STAGES })]
  );
  await pgClient.query(
    `INSERT INTO public.campaign_assignments (id, data, updated_at)
     VALUES ('global_map', '{}'::jsonb, NOW())
     ON CONFLICT (id) DO NOTHING;`
  );
  console.log('✅ Seeded pipeline stages and campaign assignments.');

  // 6. Migrate Leads
  console.log('📋 Step 6: Migrating Leads from data/leads.json...');
  const leadsPath = path.join(process.cwd(), 'data', 'leads.json');
  if (fs.existsSync(leadsPath)) {
    const leads = JSON.parse(fs.readFileSync(leadsPath, 'utf8'));
    console.log(`Found ${leads.length} leads in data/leads.json.`);

    const batchSize = 100;
    let migratedCount = 0;

    for (let i = 0; i < leads.length; i += batchSize) {
      const chunk = leads.slice(i, i + batchSize);
      
      await pgClient.query('BEGIN');
      try {
        for (const rawLead of chunk) {
          if (!rawLead || !rawLead.id) continue;
          const lead = stripNullBytes(rawLead);

          let createdAtDate: Date | null = null;
          const rawDate = lead.createdAt || lead.created_time || lead.createdDate;
          if (rawDate) {
            const d = new Date(rawDate);
            if (!isNaN(d.getTime())) createdAtDate = d;
          }

          await pgClient.query(
            `INSERT INTO public.leads (
               id, name, phone, email, city, budget, status, stage, priority,
               assigned_staff_id, assigned_to, branch, project, source, campaign,
               created_at, data, updated_at
             ) VALUES (
               $1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17, NOW()
             ) ON CONFLICT (id) DO UPDATE SET
               name = EXCLUDED.name,
               phone = EXCLUDED.phone,
               email = EXCLUDED.email,
               city = EXCLUDED.city,
               budget = EXCLUDED.budget,
               status = EXCLUDED.status,
               stage = EXCLUDED.stage,
               priority = EXCLUDED.priority,
               assigned_staff_id = EXCLUDED.assigned_staff_id,
               assigned_to = EXCLUDED.assigned_to,
               branch = EXCLUDED.branch,
               project = EXCLUDED.project,
               source = EXCLUDED.source,
               campaign = EXCLUDED.campaign,
               created_at = EXCLUDED.created_at,
               data = EXCLUDED.data,
               updated_at = NOW();`,
            [
              lead.id,
              lead.name || 'Unnamed',
              lead.phone || null,
              lead.email || null,
              lead.city || null,
              lead.budget || null,
              lead.status || 'New Lead',
              lead.stage || lead.status || 'New Lead',
              lead.priority || 'Medium',
              lead.assignedStaffId || 'unassigned',
              lead.assignedTo || 'Unassigned',
              lead.branch || null,
              lead.project || lead.projectInterested || null,
              lead.source || 'Facebook',
              lead.campaign || null,
              createdAtDate,
              JSON.stringify(lead)
            ]
          );
          migratedCount++;
        }
        await pgClient.query('COMMIT');
        console.log(`Progress: ${migratedCount} / ${leads.length} leads migrated.`);
      } catch (err) {
        await pgClient.query('ROLLBACK');
        console.error(`Error in batch ${i} - ${i + batchSize}:`, err);
        throw err;
      }
    }
    console.log(`✅ Successfully migrated all ${migratedCount} leads.`);
  }

  await pgClient.end();
  console.log('🔌 Closed direct Postgres connection.');

  // 7. Verify via Supabase Client REST API
  console.log('🧪 Step 7: Verifying Supabase REST API & Realtime client access...');
  const supabase = createClient(SUPABASE_URL, SUPABASE_KEY);

  const { count: leadCount, error: leadErr } = await supabase.from('leads').select('*', { count: 'exact', head: true });
  if (leadErr) throw new Error('Supabase REST error on leads: ' + leadErr.message);
  console.log(`🎉 Supabase REST API verified! Leads in database: ${leadCount}`);

  const { count: staffCount, error: staffErr } = await supabase.from('staff').select('*', { count: 'exact', head: true });
  if (staffErr) throw new Error('Supabase REST error on staff: ' + staffErr.message);
  console.log(`🎉 Supabase REST API verified! Staff in database: ${staffCount}`);

  const { count: ruleCount, error: ruleErr } = await supabase.from('lead_routing_rules').select('*', { count: 'exact', head: true });
  if (ruleErr) throw new Error('Supabase REST error on rules: ' + ruleErr.message);
  console.log(`🎉 Supabase REST API verified! Routing rules in database: ${ruleCount}`);

  const { count: bugCount, error: bugErr } = await supabase.from('bug_reports').select('*', { count: 'exact', head: true });
  if (bugErr) throw new Error('Supabase REST error on bugs: ' + bugErr.message);
  console.log(`🎉 Supabase REST API verified! Bug reports in database: ${bugCount}`);

  console.log('✨ All migrations and verifications completed successfully!');
}

main().catch(err => {
  console.error('❌ Migration failed:', err);
  process.exit(1);
});

