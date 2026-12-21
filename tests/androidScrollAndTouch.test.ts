import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const rootDir = path.resolve(process.cwd());

test('Global mobile layout CSS uses overflow-x: clip and pan-x pan-y instead of nested scroll traps on Android', () => {
  const indexCss = fs.readFileSync(path.join(rootDir, 'src/index.css'), 'utf8');
  const appTsx = fs.readFileSync(path.join(rootDir, 'src/App.tsx'), 'utf8');
  const sidebarTsx = fs.readFileSync(path.join(rootDir, 'src/components/Sidebar/EnterpriseSidebar.tsx'), 'utf8');

  // Document root and main container must allow single-finger vertical scrolling to chain cleanly on Android Chromium
  assert.match(indexCss, /html\s*\{[^}]*overflow-x:\s*clip;[^}]*touch-action:\s*pan-x pan-y;/s);
  assert.match(indexCss, /body,\s*#root\s*\{[^}]*overflow-x:\s*clip;[^}]*overflow-y:\s*visible;/s);
  assert.match(indexCss, /main\s*\{[^}]*touch-action:\s*pan-x pan-y;[^}]*overscroll-behavior-y:\s*auto;/s);
  assert.match(indexCss, /\.recharts-wrapper,\s*\.recharts-surface\s*\{[^}]*touch-action:\s*pan-y\s*!important;/s);

  // Mobile media query must not attach overscroll-behavior-y: contain to <main> or overflow-x: hidden to body/#root
  const mobileMediaMatch = indexCss.match(/@media\s*\(max-width:\s*768px\)\s*\{([\s\S]*)$/);
  assert.ok(mobileMediaMatch, 'Expected @media (max-width: 768px) block in src/index.css');
  const mobileBlock = mobileMediaMatch[1];
  assert.doesNotMatch(mobileBlock, /body,\s*#root\s*\{[^}]*overflow-x:\s*hidden/);
  assert.doesNotMatch(mobileBlock, /\.mobile-scroll-smooth,\s*\n\s*main,/);

  // App shell uses overflow-x-clip instead of overflow-x-hidden
  assert.match(appTsx, /min-h-screen overflow-x-clip/);
  assert.match(appTsx, /<main className="[^"]*overflow-x-clip/);

  // Closed off-screen mobile sidebar must not intercept touches
  assert.match(sidebarTsx, /-translate-x-full pointer-events-none md:translate-x-0 md:pointer-events-auto/);
});
