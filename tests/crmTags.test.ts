import test from 'node:test';
import assert from 'node:assert/strict';
import { Lead, Staff } from '../src/types';
import { canAccessEndpoint } from '../src/auth/permissionService';
import { filterSSEEventForRecipient } from '../src/utils/leadNotificationRouting';
import {
  DEFAULT_CRM_TAGS,
  mergeCrmTagLists,
  normalizeTagDisplayName,
  renameTagInLeadsCollection,
  sanitizeCrmTagList,
  validateTagSaveInput,
} from '../src/utils/crmTagsUtils';

const superAdmin: Staff = {
  id: 'emp_1',
  name: 'Sandeep Sharma',
  email: 'sandeep.sharma@growmore.com',
  role: 'Super Admin',
  branch: 'Head Office',
  status: 'Active',
  targetLeads: 0,
  completedLeads: 0,
  avatar: '',
};

const salesExec: Staff = {
  id: 'emp_11',
  name: 'Sonal Rana',
  email: 'sonal.rana@growmore.com',
  role: 'Sales Executive',
  branch: 'Virar',
  status: 'Active',
  targetLeads: 0,
  completedLeads: 0,
  avatar: '',
};

test('tag normalization preserves exact capitalization and spelling edits without forcing lowercase', () => {
  assert.equal(normalizeTagDisplayName('  Hot-lead  '), 'Hot-lead');
  assert.equal(normalizeTagDisplayName('  Hot   Lead '), 'Hot Lead');
  assert.equal(normalizeTagDisplayName('VIP Client'), 'VIP Client');

  const tags = sanitizeCrmTagList(DEFAULT_CRM_TAGS);
  // Case-only edit on index 0 ('hot-lead' -> 'Hot-lead') succeeds
  const caseOnlyEdit = validateTagSaveInput(tags, 'Hot-lead', 0);
  assert.equal(caseOnlyEdit.ok, true);
  if (caseOnlyEdit.ok) {
    assert.equal(caseOnlyEdit.cleanName, 'Hot-lead');
  }

  // Spelling + capitalization edit ('hot-lead' -> 'Hot Lead Priority') succeeds
  const spellingEdit = validateTagSaveInput(tags, 'Hot Lead Priority', 0);
  assert.equal(spellingEdit.ok, true);
  if (spellingEdit.ok) {
    assert.equal(spellingEdit.cleanName, 'Hot Lead Priority');
  }

  // Colliding case-insensitively with a DIFFERENT tag index is still blocked
  const collisionEdit = validateTagSaveInput(tags, 'Site-Visit', 0);
  assert.equal(collisionEdit.ok, false);
});

test('mergeCrmTagLists preserves newer edited spelling/capitalization over older cloud defaults and updates leads', () => {
  const olderDefaults = sanitizeCrmTagList(DEFAULT_CRM_TAGS);
  const edited = olderDefaults.map((t, idx) =>
    idx === 0
      ? { ...t, name: 'Hot-Lead', updatedAt: '2026-12-26T12:50:00.000Z' }
      : t
  );

  // Older default snapshot arriving later does not overwrite newer capitalized name
  const merged = mergeCrmTagLists(edited, olderDefaults);
  assert.equal(merged[0].name, 'Hot-Lead');

  // Lead tags (both array and string formats) update cleanly to the renamed capitalization
  const mockLeads: Array<Partial<Lead> & { tags?: any }> = [
    { id: 'l1', name: 'Asha', tags: ['hot-lead', 'site-visit'] },
    { id: 'l2', name: 'Vikram', tags: 'hot-lead, negotiation' as any },
    { id: 'l3', name: 'Riya', tags: ['booked'] },
  ];

  const { updatedLeads, changedLeads } = renameTagInLeadsCollection(
    mockLeads,
    'hot-lead',
    'Hot-Lead'
  );
  assert.equal(changedLeads.length, 2);
  assert.deepEqual(updatedLeads[0].tags, ['Hot-Lead', 'site-visit']);
  assert.equal(updatedLeads[1].tags, 'Hot-Lead, negotiation');
  assert.deepEqual(updatedLeads[2].tags, ['booked']);
});

test('CRM tag endpoints and SSE broadcasts enforce role permissions and propagate updates', () => {
  assert.equal(canAccessEndpoint(superAdmin, 'GET', '/api/tags').allowed, true);
  assert.equal(canAccessEndpoint(superAdmin, 'POST', '/api/tags').allowed, true);
  assert.equal(canAccessEndpoint(salesExec, 'GET', '/api/tags').allowed, true);
  assert.equal(canAccessEndpoint(salesExec, 'POST', '/api/tags').allowed, false);
  assert.equal(canAccessEndpoint(null, 'GET', '/api/tags').allowed, false);

  const sse = {
    type: 'CRM_TAGS_UPDATED',
    tags: [{ id: 'tag_hot_lead', name: 'Hot-Lead', color: '#ef4444', count: 124 }],
  };
  assert.ok(filterSSEEventForRecipient(superAdmin, sse, [superAdmin, salesExec]));
  assert.ok(filterSSEEventForRecipient(salesExec, sse, [superAdmin, salesExec]));
});
