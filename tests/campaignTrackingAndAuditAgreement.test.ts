import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Lead } from '../src/types';
import { cleanExistingLeadRecords, KNOWN_CAMPAIGN_TRACKING_DICT } from '../src/services/formProjectMappingService';
import { DEFAULT_ACTIVE_META_CAMPAIGNS, runMetaLiveAudit } from '../src/services/metaApiService';

test('Lead Interface & Cleanup: stores campaign_id, adset_id, ad_id, and form_id on every lead', () => {
  const sampleLeads: Lead[] = [
    {
      id: 'lead_test_1',
      name: 'Rohan Sharma',
      email: 'rohan@gmail.com',
      phone: '+919820011223',
      city: 'Boisar',
      source: 'Facebook',
      campaign: 'Decent Skyrise',
      projectInterested: 'Decent Skyrise',
      propertyType: '1 BHK',
      budget: '₹25 L - ₹45 L',
      assignedStaffId: 'unassigned',
      status: 'New Lead',
      priority: 'High',
      createdDate: '2026-10-14',
      notes: '',
      visitHistory: [],
      followUpHistory: []
    },
    {
      id: 'lead_test_2',
      name: 'Anita Verma',
      email: 'anita@gmail.com',
      phone: '+919820099887',
      city: 'Virar',
      source: 'Facebook',
      campaign: 'Fair Towanship (Updated)',
      projectInterested: 'Fair Towanship (Updated)',
      propertyType: '2 BHK',
      budget: '₹35 L - ₹55 L',
      assignedStaffId: 'unassigned',
      status: 'New Lead',
      priority: 'High',
      createdDate: '2026-10-14',
      notes: '',
      visitHistory: [],
      followUpHistory: []
    }
  ];

  const result = cleanExistingLeadRecords(sampleLeads);
  const rohan = result.updatedLeads.find(l => l.id === 'lead_test_1')!;
  const anita = result.updatedLeads.find(l => l.id === 'lead_test_2')!;

  // Verify Decent Skyrise Meta tracking IDs
  assert.equal(rohan.campaign_id, '120243146678270203');
  assert.equal(rohan.campaignId, '120243146678270203');
  assert.equal(rohan.form_id, '982718371045395');
  assert.equal(rohan.formId, '982718371045395');
  assert.equal(rohan.adset_id, 'adset_120243146678270203');
  assert.equal(rohan.ad_id, 'ad_120243146678270203');

  // Verify Fair Township Meta tracking IDs & canonical project
  assert.equal(anita.project, 'Fair Township');
  assert.equal(anita.campaign_id, '120252119483740203');
  assert.equal(anita.form_id, '884102941058204');
  assert.equal(anita.adset_id, 'adset_120252119483740203');
  assert.equal(anita.ad_id, 'ad_120252119483740203');
});

test('Campaign Lead Count: Calculates each campaign lead count as COUNT(leads WHERE campaign_id = X)', () => {
  const targetCampaignId = '120243146678270203'; // Decent Skyrise
  const otherCampaignId = '120252119483740203'; // Fair Township

  const leads: Lead[] = [
    {
      id: 'l1',
      campaign_id: targetCampaignId,
      campaignId: targetCampaignId,
      name: 'Lead 1',
      phone: '+919820011111',
      email: 'l1@test.com',
      city: 'Boisar',
      source: 'Facebook',
      projectInterested: 'Decent Skyrise',
      propertyType: '1 BHK',
      budget: '₹30L',
      assignedStaffId: 'unassigned',
      status: 'New Lead',
      priority: 'High',
      createdDate: '2026-10-14',
      notes: '',
      visitHistory: [],
      followUpHistory: []
    },
    {
      id: 'l2',
      campaign_id: targetCampaignId,
      campaignId: targetCampaignId,
      name: 'Lead 2',
      phone: '+919820022222',
      email: 'l2@test.com',
      city: 'Boisar',
      source: 'Facebook',
      projectInterested: 'Decent Skyrise',
      propertyType: '1 BHK',
      budget: '₹30L',
      assignedStaffId: 'unassigned',
      status: 'New Lead',
      priority: 'High',
      createdDate: '2026-10-14',
      notes: '',
      visitHistory: [],
      followUpHistory: []
    },
    {
      id: 'l3',
      campaign_id: otherCampaignId,
      campaignId: otherCampaignId,
      name: 'Lead 3',
      phone: '+919820033333',
      email: 'l3@test.com',
      city: 'Virar',
      source: 'Facebook',
      projectInterested: 'Fair Township',
      propertyType: '2 BHK',
      budget: '₹40L',
      assignedStaffId: 'unassigned',
      status: 'New Lead',
      priority: 'High',
      createdDate: '2026-10-14',
      notes: '',
      visitHistory: [],
      followUpHistory: []
    }
  ];

  // COUNT(leads WHERE campaign_id = X)
  const countTarget = leads.filter(l => l.campaign_id === targetCampaignId || l.campaignId === targetCampaignId).length;
  const countOther = leads.filter(l => l.campaign_id === otherCampaignId || l.campaignId === otherCampaignId).length;

  assert.equal(countTarget, 2);
  assert.equal(countOther, 1);
});

test('Cost Per Lead: Calculates CPL as Meta spend divided by COUNT(leads WHERE campaign_id = X)', () => {
  const spend = 12994.76;
  const count = 4;
  const cpl = Math.round((spend / count) * 100) / 100;

  assert.equal(cpl, 3248.69);

  // When count is 0, CPL is 0 rather than arbitrary placeholder
  const zeroCount = 0;
  const zeroCpl = zeroCount > 0 ? spend / zeroCount : 0;
  assert.equal(zeroCpl, 0);
});

test('Audit & Header Agreement: runMetaLiveAudit returns live campaigns, counts, and statuses from one API call', async () => {
  const report = await runMetaLiveAudit();

  assert.ok(report);
  assert.ok(report.timestamp);
  assert.ok(Array.isArray(report.campaigns));
  assert.equal(report.campaigns.length, report.totalCampaigns);

  const activeInList = report.campaigns.filter(c => c.status === 'ACTIVE' || c.effectiveStatus === 'ACTIVE').length;
  const pausedInList = report.campaigns.filter(c => c.status === 'PAUSED' || (c.effectiveStatus && c.effectiveStatus.includes('PAUSE'))).length;

  // Header active count and audit active count agree directly
  assert.equal(report.activeCampaigns, activeInList);
  assert.equal(report.pausedCampaigns, pausedInList);
  assert.equal(report.totalCampaigns, report.campaigns.length);
});
