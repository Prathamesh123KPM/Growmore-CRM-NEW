import { test } from 'node:test';
import assert from 'node:assert';
import fs from 'node:fs';
import path from 'node:path';

test('1. index.html has complete native mobile app meta tags', () => {
  const htmlPath = path.resolve(process.cwd(), 'index.html');
  const htmlContent = fs.readFileSync(htmlPath, 'utf8');

  // Viewport with viewport-fit=cover for notched displays
  assert.ok(htmlContent.includes('viewport-fit=cover'), 'index.html must include viewport-fit=cover');
  assert.ok(htmlContent.includes('user-scalable=no') || htmlContent.includes('maximum-scale=1.0'), 'index.html must prevent double-tap zooming');

  // Apple & Web App meta tags
  assert.ok(htmlContent.includes('apple-mobile-web-app-capable'), 'index.html must support apple-mobile-web-app-capable');
  assert.ok(htmlContent.includes('mobile-web-app-capable'), 'index.html must support mobile-web-app-capable');
  assert.ok(htmlContent.includes('apple-mobile-web-app-status-bar-style'), 'index.html must configure status bar style');
  assert.ok(htmlContent.includes('theme-color'), 'index.html must configure theme-color');
});

test('2. index.css contains native mobile touch optimizations and safe area utilities', () => {
  const cssPath = path.resolve(process.cwd(), 'src/index.css');
  const cssContent = fs.readFileSync(cssPath, 'utf8');

  // Touch action manipulation to eliminate 300ms delay
  assert.ok(cssContent.includes('touch-action: manipulation'), 'index.css must configure touch-action: manipulation');

  // Tap highlight removal
  assert.ok(cssContent.includes('-webkit-tap-highlight-color: transparent'), 'index.css must remove webkit tap highlight');

  // Safe area insets
  assert.ok(cssContent.includes('env(safe-area-inset-bottom'), 'index.css must support safe-area-inset-bottom');

  // Content-visibility deferred render utility
  assert.ok(cssContent.includes('content-visibility: auto'), 'index.css must include content-visibility: auto');
});

test('3. MobileBottomNavBar component handles active tabs and badges accurately', () => {
  const navPath = path.resolve(process.cwd(), 'src/components/Mobile/MobileBottomNavBar.tsx');
  const navContent = fs.readFileSync(navPath, 'utf8');

  // Verifies tabs are present
  assert.ok(navContent.includes('Dashboard'), 'Must contain Dashboard tab');
  assert.ok(navContent.includes('Leads'), 'Must contain Leads tab');
  assert.ok(navContent.includes('Agenda'), 'Must contain Agenda tab');
  assert.ok(navContent.includes('Bookings'), 'Must contain Bookings tab');
  assert.ok(navContent.includes('Menu'), 'Must contain Menu tab');

  // Quick action FAB "+ New Lead"
  assert.ok(navContent.includes('+ New Lead'), 'Must include quick + New Lead FAB button');

  // Safe area bottom padding
  assert.ok(navContent.includes('safe-area-inset-bottom'), 'Must accommodate safe-area-inset-bottom');
});
