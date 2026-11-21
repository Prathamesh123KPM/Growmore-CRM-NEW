/**
 * Ingestion script to fetch all latest live Meta leads and sync to data/leads.json and local server
 */
import fs from 'fs';
import path from 'path';
import { SYSTEM_META_ACCESS_TOKEN, fetchLiveMetaLeadForms, fetchLiveLeadsFromForm } from '../src/services/metaApiService';
import { getCanonicalProjectForForm } from '../src/services/formProjectMappingService';
import { getProjectLocation } from '../src/projectsData';
import { formatUtcToAsiaKolkata, sanitizeLeadInsertTimestamps } from '../src/utils/metaTimestampUtils';
import { deduplicateIncomingLead } from '../src/utils/leadDedupeAndMergeUtils';
import { Lead } from '../src/types';

async function main() {
  console.log('--- Starting Meta Leads Ingestion with Token ---');
  const token = SYSTEM_META_ACCESS_TOKEN;
  console.log('Using Token:', token.slice(0, 15) + '...' + token.slice(-10));

  const LEADS_DATA_FILE = path.join(process.cwd(), 'data', 'leads.json');
  let existingLeads: Lead[] = [];
  if (fs.existsSync(LEADS_DATA_FILE)) {
    try {
      existingLeads = JSON.parse(fs.readFileSync(LEADS_DATA_FILE, 'utf8'));
    } catch (e) {
      console.error('Error reading existing leads.json:', e);
    }
  }
  console.log(`Currently loaded ${existingLeads.length} leads from data/leads.json`);

  // Discover forms
  console.log('Discovering lead forms from Meta Graph API...');
  const allForms = await fetchLiveMetaLeadForms(token);
  console.log(`Discovered ${allForms.length} total forms across connected accounts.`);

  const activeForms = allForms.filter(f => f.leads_count === undefined || f.leads_count > 0 || f.status === 'ACTIVE');
  console.log(`Found ${activeForms.length} active forms with leads.`);

  const newIngestedLeads: Lead[] = [];
  let skippedDups = 0;
  let reEnquiries = 0;

  for (let i = 0; i < activeForms.length; i++) {
    const form = activeForms[i];
    process.stdout.write(`Fetching leads for form [${i + 1}/${activeForms.length}] "${form.name}" (ID: ${form.id})... `);
    try {
      const parsedLeads = await fetchLiveLeadsFromForm(form.id, form.name, token, 10);
      console.log(`${parsedLeads.length} leads retrieved.`);

      for (const rl of parsedLeads) {
        if (!rl.id) continue;
        const cleanLeadgenId = rl.id.replace('lead_live_', '');
        const metaUtcCreated = rl.createdTime || new Date().toISOString();
        const timeFormat = formatUtcToAsiaKolkata(metaUtcCreated);
        const syncedAtIso = new Date().toISOString();
        const syncedAtFormatted = formatUtcToAsiaKolkata(syncedAtIso).istFullDisplay;

        const rawFormName = form.name || 'Meta Form';
        const { project: canonicalProject } = getCanonicalProjectForForm(form.id, rawFormName, form.name);
        const campaign = rl.campaignName || form.name || canonicalProject;
        const branch = getProjectLocation(canonicalProject);

        const candidateLead: Lead = {
          id: rl.id.startsWith('lead_live_') ? rl.id : `lead_live_${cleanLeadgenId}`,
          leadgenId: cleanLeadgenId,
          formId: form.id,
          form_id: form.id,
          campaign_id: rl.campaign_id || rl.campaignId,
          campaignId: rl.campaign_id || rl.campaignId,
          adset_id: rl.adset_id || rl.adsetId,
          adsetId: rl.adset_id || rl.adsetId,
          ad_id: rl.ad_id || rl.adId,
          adId: rl.ad_id || rl.adId,
          rawFormName: rawFormName,
          name: rl.name || 'New Meta Lead',
          phone: rl.phone || '',
          email: rl.email || '',
          city: rl.city || branch || 'Palghar / Virar',
          branch: branch,
          source: 'Facebook',
          campaign: campaign,
          projectInterested: canonicalProject,
          project: canonicalProject,
          propertyType: (rl.propertyType || '1 BHK') as any,
          budget: rl.budget || '₹25 L - ₹45 L',
          assignedStaffId: 'unassigned',
          assignedTo: 'Unassigned',
          status: 'New Lead',
          priority: 'High',
          created_time: timeFormat.utcIso,
          createdAt: timeFormat.utcIso,
          createdDate: timeFormat.istDateStr,
          receivedTime: timeFormat.istFullDisplay,
          synced_at: syncedAtIso,
          syncedAt: syncedAtFormatted,
          fetchedAt: syncedAtFormatted,
          notes: `Live lead from Facebook Form: ${form.name}`,
          visitHistory: [],
          followUpHistory: [],
          changeLogs: [{
            id: `log_ingest_${cleanLeadgenId}`,
            timestamp: timeFormat.istFullDisplay,
            user: 'Meta Graph API v21.0',
            role: 'System',
            action: 'Lead Ingested from Meta Ads',
            details: `Ingested from Form: ${form.name} (ID: ${form.id})`
          }]
        };

        const currentCombined = [...newIngestedLeads, ...existingLeads];
        const dedupeResult = deduplicateIncomingLead(candidateLead, currentCombined, {
          actorName: 'Meta Ingestion Script'
        });

        if (dedupeResult.action === 'DUPLICATE_LEADGEN_SKIPPED') {
          skippedDups++;
          continue;
        }

        if (dedupeResult.action === 'RE_ENQUIRY_ATTACHED') {
          reEnquiries++;
          const updatedMaster = dedupeResult.updatedMasterLead || dedupeResult.lead;
          const exIdx = existingLeads.findIndex(l => l.id === updatedMaster.id);
          if (exIdx !== -1) {
            existingLeads[exIdx] = updatedMaster;
          }
          continue;
        }

        let newLead = dedupeResult.sanitizedLead || dedupeResult.lead;
        newLead = sanitizeLeadInsertTimestamps(newLead);
        newIngestedLeads.push(newLead);
      }
    } catch (err: any) {
      console.error(`Error processing form ${form.name}:`, err.message);
    }
  }

  console.log(`\n=== INGESTION SUMMARY ===`);
  console.log(`Fresh New Leads added: ${newIngestedLeads.length}`);
  console.log(`Duplicates skipped (already in CRM): ${skippedDups}`);
  console.log(`Re-enquiries attached to existing leads: ${reEnquiries}`);

  if (newIngestedLeads.length > 0) {
    // Sort combined dataset descending by creation timestamp (newest first)
    const combinedLeads = [...newIngestedLeads, ...existingLeads].sort((a, b) => {
      const timeA = new Date(a.created_time || a.createdAt || a.createdDate || 0).getTime();
      const timeB = new Date(b.created_time || b.createdAt || b.createdDate || 0).getTime();
      return timeB - timeA;
    });

    // Write to data/leads.json
    fs.writeFileSync(LEADS_DATA_FILE, JSON.stringify(combinedLeads, null, 2), 'utf8');
    console.log(`Successfully wrote ${combinedLeads.length} leads to ${LEADS_DATA_FILE}`);

    // Update server via /api/leads/sync
    try {
      const res = await fetch('http://localhost:3000/api/leads/sync', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ leads: combinedLeads })
      });
      if (res.ok) {
        console.log('✅ Synchronized with active server memory on http://localhost:3000');
      }
    } catch (e) {
      console.log('Server not reachable for sync call, leads saved on disk.');
    }

    console.log('\nTop 5 newest leads ingested:');
    combinedLeads.slice(0, 5).forEach((l, idx) => {
      console.log(`${idx + 1}. [${l.createdDate} ${l.receivedTime}] ${l.name} (${l.phone}) - Project: ${l.projectInterested} - Form: ${l.rawFormName || l.notes}`);
    });
  }
}

main().catch(console.error);
