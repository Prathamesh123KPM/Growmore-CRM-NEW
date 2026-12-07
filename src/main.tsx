import './polyfill';
import { initGlobalFetchAuthInterceptor } from './auth/clientAuth';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App.tsx';
import './index.css';

// One-time client storage reset for clean scratch start requested by admin
const CLEAN_SLATE_KEY = 'boss_crm_clean_slate_20261127_v8';
if (typeof window !== 'undefined' && !localStorage.getItem(CLEAN_SLATE_KEY)) {
  try {
    localStorage.setItem(CLEAN_SLATE_KEY, 'true');
    localStorage.setItem('meta_lead_fetch_cutoff_timestamp', String(Date.now()));
    localStorage.removeItem('boss_crm_leads_v105_authoritative');
    localStorage.removeItem('boss_crm_leads_cache_v1');
    localStorage.removeItem('boss_crm_leads_meta_v1');
    localStorage.removeItem('boss_crm_assigned_leads_map_v1');
    localStorage.removeItem('boss_crm_lead_overrides_v1');
    localStorage.removeItem('boss_crm_routing_rules_v1');
    localStorage.removeItem('growmore_followup_records_v1');
    localStorage.removeItem('growmore_site_visit_records_v1');
    localStorage.removeItem('boss_crm_scheduled_reminders');
    localStorage.removeItem('boss_crm_bookings_v1');
    localStorage.removeItem('boss_crm_bookings_v2');
    localStorage.removeItem('boss_crm_activity_v1');
    if (window.indexedDB) {
      indexedDB.deleteDatabase('boss_crm_db');
    }
  } catch (e) {}
}

// One-time reset of stale 5-digit lead display ID registries so IDs stay strictly sequential (1, 2, 3...)
const SEQ_RESET_KEY = 'boss_crm_seq_reset_20261128_v1';
if (typeof window !== 'undefined' && !localStorage.getItem(SEQ_RESET_KEY)) {
  try {
    localStorage.setItem(SEQ_RESET_KEY, 'true');
    localStorage.removeItem('boss_crm_permanent_lead_digit_ids');
    localStorage.removeItem('boss_crm_lead_max_digit_seq');
    localStorage.removeItem('boss_crm_permanent_lead_display_ids');
    localStorage.removeItem('boss_crm_lead_max_seq');
  } catch (e) {}
}

// Initialize global authenticated fetch interceptor
initGlobalFetchAuthInterceptor();

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
