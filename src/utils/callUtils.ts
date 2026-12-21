import type React from 'react';
import { handleProtectedCallClick } from './phonePrivacy';

/**
 * Strip spaces, dashes, and formatting characters so Android Chrome / WebView,
 * iOS Safari, and desktop browsers all receive a valid RFC-3966 `tel:` URI.
 */
export function sanitizePhoneForTel(phone?: string | null): string {
  if (!phone) return '';
  const trimmed = String(phone).trim();
  if (!trimmed || trimmed === 'N/A') return '';
  const hasPlus = trimmed.startsWith('+');
  const digitsOnly = trimmed.replace(/[^0-9]/g, '');
  if (!digitsOnly) return '';
  return hasPlus ? `+${digitsOnly}` : digitsOnly;
}

/**
 * Build a safe `tel:` href or blocked placeholder when masked.
 */
export function buildTelHref(phone?: string | null, isMasked: boolean = false): string {
  if (isMasked) return 'javascript:void(0);';
  const cleaned = sanitizePhoneForTel(phone);
  return cleaned ? `tel:${cleaned}` : 'javascript:void(0);';
}

/**
 * Prevent enclosing interactive cards (e.g., `role="button"` or `active:scale`) from
 * intercepting touchstart/pointerdown/mousedown before a single-tap Call link fires on Android.
 */
export function stopCallGesturePropagation(e: { stopPropagation: () => void }): void {
  e.stopPropagation();
}

/**
 * Handle Call click cleanly across Android, iPhone, and Desktop.
 * Returns true if the call was blocked/handled manually, false if normal `<a href="tel:...">` navigation should proceed.
 */
export function handleCallLinkClick(
  e: Pick<React.MouseEvent<HTMLElement>, 'preventDefault' | 'stopPropagation'>,
  phone?: string | null,
  isMasked: boolean = false,
  onAfterTrigger?: () => void
): boolean {
  e.stopPropagation();
  if (handleProtectedCallClick(e, isMasked)) {
    return true;
  }
  const cleaned = sanitizePhoneForTel(phone);
  if (!cleaned) {
    e.preventDefault();
    return true;
  }
  if (onAfterTrigger) {
    onAfterTrigger();
  }
  return false;
}

/**
 * Spread onto `<a className="... crm-call-action">` elements so touch events never
 * leak into parent cards on Android Chrome/WebView while keeping desktop & iOS untouched.
 */
export function getCallAnchorTouchProps() {
  return {
    onTouchStart: stopCallGesturePropagation,
    onPointerDown: stopCallGesturePropagation,
    onMouseDown: stopCallGesturePropagation,
  };
}
