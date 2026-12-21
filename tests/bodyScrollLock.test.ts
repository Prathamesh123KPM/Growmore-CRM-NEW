import { test } from 'node:test';
import assert from 'node:assert/strict';
import { lockDocumentScroll } from '../src/utils/useBodyScrollLock.ts';

test('lockDocumentScroll locks html & body overflow/overscroll and restores cleanly after nested unlocks', () => {
  const prevDoc = (globalThis as any).document;
  const mockHtml = { style: { overflow: 'auto', overscrollBehavior: 'auto' } };
  const mockBody = { style: { overflow: '', overscrollBehavior: '' } };

  (globalThis as any).document = {
    documentElement: mockHtml,
    body: mockBody,
  };

  try {
    const releaseFirst = lockDocumentScroll();
    assert.equal(mockHtml.style.overflow, 'hidden');
    assert.equal(mockHtml.style.overscrollBehavior, 'none');
    assert.equal(mockBody.style.overflow, 'hidden');
    assert.equal(mockBody.style.overscrollBehavior, 'none');

    // Nested modal opens
    const releaseSecond = lockDocumentScroll();
    assert.equal(mockHtml.style.overflow, 'hidden');
    assert.equal(mockBody.style.overflow, 'hidden');

    // Closing first modal keeps scroll locked while second is still open
    releaseFirst();
    assert.equal(mockHtml.style.overflow, 'hidden');
    assert.equal(mockBody.style.overflow, 'hidden');

    // Double-releasing is idempotent
    releaseFirst();
    assert.equal(mockHtml.style.overflow, 'hidden');

    // Closing last modal restores previous styles
    releaseSecond();
    assert.equal(mockHtml.style.overflow, 'auto');
    assert.equal(mockHtml.style.overscrollBehavior, 'auto');
    assert.equal(mockBody.style.overflow, '');
    assert.equal(mockBody.style.overscrollBehavior, '');
  } finally {
    (globalThis as any).document = prevDoc;
  }
});
