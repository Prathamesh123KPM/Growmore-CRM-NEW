import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const callUtils = await import('../src/utils/callUtils.ts');

test('sanitizePhoneForTel and buildTelHref produce valid Android/iOS RFC-3966 tel URIs', () => {
  assert.equal(callUtils.sanitizePhoneForTel('+91 81697 99362'), '+918169799362');
  assert.equal(callUtils.sanitizePhoneForTel('(022) 2890-1234'), '02228901234');
  assert.equal(callUtils.sanitizePhoneForTel('N/A'), '');

  assert.equal(callUtils.buildTelHref('+91 98200 11223', false), 'tel:+919820011223');
  assert.equal(callUtils.buildTelHref('+91 98200 11223', true), 'javascript:void(0);');
  assert.equal(callUtils.buildTelHref('', false), 'javascript:void(0);');
});

test('handleCallLinkClick isolates event propagation and allows single-tap navigation when unmasked', () => {
  let propagated = false;
  let prevented = false;
  let callbackInvoked = false;

  const blocked = callUtils.handleCallLinkClick(
    {
      stopPropagation: () => { propagated = true; },
      preventDefault: () => { prevented = true; },
    },
    '+91 98200 11223',
    false,
    () => { callbackInvoked = true; }
  );

  assert.equal(blocked, false);
  assert.equal(propagated, true);
  assert.equal(prevented, false);
  assert.equal(callbackInvoked, true);

  // Masked number blocks navigation and prevents default
  let maskedPrevented = false;
  (globalThis as any).alert = () => {};
  const blockedMasked = callUtils.handleCallLinkClick(
    {
      stopPropagation: () => {},
      preventDefault: () => { maskedPrevented = true; },
    },
    '+91 98200 11223',
    true
  );
  assert.equal(blockedMasked, true);
  assert.equal(maskedPrevented, true);
});

test('getCallAnchorTouchProps isolates touchstart, pointerdown, and mousedown from parent cards', () => {
  const props = callUtils.getCallAnchorTouchProps();
  let stops = 0;
  const fakeEvent = { stopPropagation: () => { stops += 1; } };
  props.onTouchStart(fakeEvent);
  props.onPointerDown(fakeEvent);
  props.onMouseDown(fakeEvent);
  assert.equal(stops, 3);
});

test('CSS and call triggers include Android single-tap coarse-pointer safeguards', () => {
  const css = fs.readFileSync(path.join(process.cwd(), 'src/index.css'), 'utf8');
  assert.match(css, /\.crm-call-action/);
  assert.match(css, /\.crm-call-action \*\s*\{\s*pointer-events:\s*none;/);
  assert.match(css, /content-visibility:\s*visible;/);

  const leadsView = fs.readFileSync(path.join(process.cwd(), 'src/components/LeadsView.tsx'), 'utf8');
  assert.match(leadsView, /className=\{`crm-call-action /);
});
