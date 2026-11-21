import test from 'node:test';
import assert from 'node:assert/strict';
import {
  META_GRAPH_API_VERSION,
  META_GRAPH_BASE_URL,
  META_REQUIRED_PERMISSIONS,
  DEFAULT_META_PAGE_ID,
  getMetaAccessToken,
  setMetaAccessToken,
  debugMetaToken,
  fetchUserAccounts,
  subscribePageToLeadgenWebhook,
  checkPageWebhookSubscription,
  checkMetaTokenHealth,
  getStoredTokenHealth
} from '../src/services/metaApiService';

test('Meta Graph API version is upgraded to v26.0', () => {
  assert.equal(META_GRAPH_API_VERSION, 'v26.0');
  assert.equal(META_GRAPH_BASE_URL, 'https://graph.facebook.com/v26.0');
});

test('Required permissions include exact 6 Meta Business Manager permissions', () => {
  const expectedPermissions = [
    'leads_retrieval',
    'pages_manage_metadata',
    'pages_read_engagement',
    'pages_show_list',
    'ads_read',
    'business_management'
  ];
  assert.deepEqual([...META_REQUIRED_PERMISSIONS], expectedPermissions);
});

test('debugMetaToken uses /debug_token without deprecated fields and checks all 6 scopes', async () => {
  const originalFetch = globalThis.fetch;
  let requestedUrl = '';

  globalThis.fetch = async (url: any) => {
    requestedUrl = String(url);
    return new Response(JSON.stringify({
      data: {
        app_id: '123456789',
        type: 'SYSTEM_USER',
        application: 'Growmore CRM System User',
        is_valid: true,
        scopes: [
          'leads_retrieval',
          'pages_manage_metadata',
          'pages_read_engagement',
          'pages_show_list',
          'ads_read',
          'business_management'
        ],
        expires_at: 0
      }
    }), { status: 200, headers: { 'Content-Type': 'application/json' } });
  };

  try {
    const debug = await debugMetaToken('mock_system_user_token');
    assert.ok(requestedUrl.includes('/v26.0/debug_token'));
    assert.ok(!requestedUrl.includes('permissions'));
    assert.ok(!requestedUrl.includes('tasks'));
    assert.equal(debug.isValid, true);
    assert.equal(debug.missingScopes.length, 0);
    assert.equal(debug.expiresAt, 0);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('fetchUserAccounts queries /me/accounts without deprecated "tasks" field', async () => {
  const originalFetch = globalThis.fetch;
  let requestedUrl = '';

  globalThis.fetch = async (url: any) => {
    requestedUrl = String(url);
    return new Response(JSON.stringify({
      data: [
        {
          id: DEFAULT_META_PAGE_ID,
          name: 'Sandeep Sharma (Growmore)',
          access_token: 'page_token_abc',
          category: 'Real Estate Company',
          is_published: true
        }
      ]
    }), { status: 200, headers: { 'Content-Type': 'application/json' } });
  };

  try {
    const { accounts, error } = await fetchUserAccounts('mock_token');
    assert.equal(error, undefined);
    assert.ok(requestedUrl.includes('/v26.0/me/accounts'));
    assert.ok(!requestedUrl.includes('tasks'));
    assert.equal(accounts.length, 1);
    assert.equal(accounts[0].id, DEFAULT_META_PAGE_ID);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('subscribePageToLeadgenWebhook calls POST /{page_id}/subscribed_apps with subscribed_fields=leadgen', async () => {
  const originalFetch = globalThis.fetch;
  let requestedUrl = '';
  let requestMethod = '';

  globalThis.fetch = async (url: any, options: any) => {
    requestedUrl = String(url);
    requestMethod = options?.method || 'GET';
    return new Response(JSON.stringify({ success: true }), {
      status: 200,
      headers: { 'Content-Type': 'application/json' }
    });
  };

  try {
    const res = await subscribePageToLeadgenWebhook(DEFAULT_META_PAGE_ID, 'mock_token');
    assert.equal(res.success, true);
    assert.equal(requestMethod, 'POST');
    assert.ok(requestedUrl.includes(`/v26.0/${DEFAULT_META_PAGE_ID}/subscribed_apps`));
    assert.ok(requestedUrl.includes('subscribed_fields=leadgen'));
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('checkMetaTokenHealth alerts admins when token is expired or close to expiring (< 7 days)', async () => {
  const originalFetch = globalThis.fetch;
  const nowSec = Math.floor(Date.now() / 1000);
  const expiringSoonSec = nowSec + (3 * 86400); // 3 days remaining

  globalThis.fetch = async (url: any) => {
    const urlStr = String(url);
    if (urlStr.includes('/debug_token')) {
      return new Response(JSON.stringify({
        data: {
          is_valid: true,
          scopes: ['leads_retrieval', 'pages_manage_metadata', 'pages_read_engagement', 'pages_show_list', 'ads_read', 'business_management'],
          expires_at: expiringSoonSec,
          type: 'SYSTEM_USER'
        }
      }), { status: 200, headers: { 'Content-Type': 'application/json' } });
    }
    if (urlStr.includes('/subscribed_apps')) {
      return new Response(JSON.stringify({
        data: [{ subscribed_fields: ['leadgen'] }]
      }), { status: 200, headers: { 'Content-Type': 'application/json' } });
    }
    return new Response(JSON.stringify({ data: [] }), { status: 200 });
  };

  try {
    const health = await checkMetaTokenHealth('mock_expiring_token', true);
    assert.equal(health.status, 'warning');
    assert.ok(health.errorMessage?.includes('expire in 3 day(s)'));
    assert.equal(health.daysUntilExpiration, 3);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('checkMetaTokenHealth alerts admins with explicit error message when token is invalid', async () => {
  const originalFetch = globalThis.fetch;

  globalThis.fetch = async (url: any) => {
    return new Response(JSON.stringify({
      error: {
        message: 'Error validating access token: Session has expired on Monday, 10-Jul-26 03:00:00 PDT.',
        type: 'OAuthException',
        code: 190,
        error_subcode: 463
      }
    }), { status: 400, headers: { 'Content-Type': 'application/json' } });
  };

  try {
    const health = await checkMetaTokenHealth('mock_invalid_token', true);
    assert.equal(health.status, 'error');
    assert.equal(health.isValid, false);
    assert.ok(health.errorMessage?.includes('Error validating access token'));
    assert.ok(health.errorMessage?.includes('190'));
  } finally {
    globalThis.fetch = originalFetch;
  }
});
