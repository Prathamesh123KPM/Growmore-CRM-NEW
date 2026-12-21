import { useEffect } from 'react';

let activeScrollLockCount = 0;
let savedStyles: {
  htmlOverflow: string;
  htmlOverscroll: string;
  bodyOverflow: string;
  bodyOverscroll: string;
} | null = null;

/**
 * Locks window/document scrolling while a modal or overlay is active.
 * Uses a module-level reference count so stacked modals do not unlock early.
 */
export function lockDocumentScroll(): () => void {
  if (typeof document === 'undefined') {
    return () => {};
  }

  const html = document.documentElement;
  const body = document.body;

  if (activeScrollLockCount === 0) {
    savedStyles = {
      htmlOverflow: html.style.overflow,
      htmlOverscroll: html.style.overscrollBehavior,
      bodyOverflow: body.style.overflow,
      bodyOverscroll: body.style.overscrollBehavior,
    };
    html.style.overflow = 'hidden';
    html.style.overscrollBehavior = 'none';
    body.style.overflow = 'hidden';
    body.style.overscrollBehavior = 'none';
  }

  activeScrollLockCount += 1;

  let released = false;
  return () => {
    if (released) return;
    released = true;
    activeScrollLockCount = Math.max(0, activeScrollLockCount - 1);
    if (activeScrollLockCount === 0 && savedStyles) {
      html.style.overflow = savedStyles.htmlOverflow;
      html.style.overscrollBehavior = savedStyles.htmlOverscroll;
      body.style.overflow = savedStyles.bodyOverflow;
      body.style.overscrollBehavior = savedStyles.bodyOverscroll;
      savedStyles = null;
    }
  };
}

export function useBodyScrollLock(isLocked: boolean): void {
  useEffect(() => {
    if (!isLocked) return;
    return lockDocumentScroll();
  }, [isLocked]);
}
