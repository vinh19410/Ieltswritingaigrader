'use strict';
// Reads the QR <img> src from the checkout page (never printed), then compares the
// server response headers for that URL: Node fetch via proxy vs. Chromium request.
process.env.PLAYWRIGHT_BROWSERS_PATH ||= '/data/.cache/ms-playwright';
const { chromium } = require('/data/projects/wt-better-auth/node_modules/@playwright/test');
const fs = require('fs');
const ACC = JSON.parse(fs.readFileSync(process.env.ACCOUNTS_FILE, 'utf8'));
const WEB = 'https://writebuddy-staging.th-vinh102.workers.dev';
const PROXY = process.env.HTTPS_PROXY;
(async () => {
  const browser = await chromium.launch({ headless: true, proxy: { server: PROXY } });
  const ctx = await browser.newContext({ locale: 'vi-VN' });
  const p = await ctx.newPage();
  await p.goto(WEB + '/sign-in', { waitUntil: 'domcontentloaded' });
  await p.locator('input[type="email"]').first().fill(ACC.accounts.admin.email);
  await p.locator('input[type="password"]').first().fill(ACC.accounts.admin.password);
  await p.locator('button[type="submit"]').first().click();
  await p.waitForURL((u) => !u.pathname.startsWith('/sign-in'), { timeout: 30000 });
  await p.goto(WEB + '/checkout?tier=premium&period=monthly', { waitUntil: 'domcontentloaded' });
  await p.waitForTimeout(6000);
  const src = await p.locator('img[alt*="QR"]').first().getAttribute('src');
  console.log('img src host/path:', src && src.split('?')[0]);
  console.log('img query present:', !!(src && src.includes('?')));
  const hdrs = await p.evaluate(async (u) => { try { const r = await fetch(u, { mode: 'no-cors' }); return { type: r.type }; } catch (e) { return { err: e.message }; } }, src);
  console.log('in-page no-cors fetch:', JSON.stringify(hdrs));
  fs.writeFileSync('/tmp/qr-src.txt', src || '', { mode: 0o600 });
  await browser.close();
})().catch((e) => { console.error('FAILED', e.message.split('\n')[0]); process.exit(1); });
