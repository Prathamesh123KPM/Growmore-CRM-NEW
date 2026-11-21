// Global polyfill for crypto.randomUUID in HTTP / non-secure contexts (0.0.0.0, IP addresses)
function generateFallbackUUID(): `${string}-${string}-${string}-${string}-${string}` {
  try {
    if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
      return '10000000-1000-4000-8000-100000000000'.replace(/[018]/g, (c: any) =>
        (c ^ (crypto.getRandomValues(new Uint8Array(1))[0] & (15 >> (c / 4)))).toString(16)
      ) as `${string}-${string}-${string}-${string}-${string}`;
    }
  } catch {}
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, function (c) {
    const r = (Math.random() * 16) | 0;
    const v = c === 'x' ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  }) as `${string}-${string}-${string}-${string}-${string}`;
}

const targets = [
  typeof window !== 'undefined' ? window : null,
  typeof self !== 'undefined' ? self : null,
  typeof globalThis !== 'undefined' ? globalThis : null,
].filter(Boolean);

targets.forEach((target: any) => {
  if (target) {
    if (!target.crypto) {
      try {
        target.crypto = {};
      } catch (e) {}
    }
    if (target.crypto && typeof target.crypto.randomUUID !== 'function') {
      try {
        target.crypto.randomUUID = generateFallbackUUID;
      } catch (e) {
        try {
          Object.defineProperty(target.crypto, 'randomUUID', {
            value: generateFallbackUUID,
            configurable: true,
            writable: true
          });
        } catch (err) {}
      }
    }
  }
});

if (typeof Crypto !== 'undefined' && Crypto.prototype && typeof Crypto.prototype.randomUUID !== 'function') {
  try {
    Object.defineProperty(Crypto.prototype, 'randomUUID', {
      value: generateFallbackUUID,
      configurable: true,
      writable: true,
    });
  } catch (e) {}
}

// Automatic cleanup of legacy storage keys to guarantee single source of truth across all devices
if (typeof window !== 'undefined' && typeof window.localStorage !== 'undefined') {
  try {
    const legacyKeysToPurge = [
      'boss_crm_leads',
      'boss_crm_leads_v1',
      'boss_crm_leads_v2',
      'boss_crm_leads_v4',
      'boss_crm_leads_v50_real_fb_2171',
      'boss_crm_leads_v70_clean_live_only',
      'boss_crm_leads_v80_clean_zero_fb',
      'boss_crm_leads_v100_today_only',
      'boss_crm_leads_v101_today_24h_only',
      'boss_crm_leads_v102_today_yesterday',
      'boss_crm_lead_overrides_v1',
      'boss_crm_assigned_leads_map_v1',
      'boss_crm_leads_cleared'
    ];
    legacyKeysToPurge.forEach((k) => {
      try {
        localStorage.removeItem(k);
      } catch (_) {}
    });
  } catch {}
}

export {};
