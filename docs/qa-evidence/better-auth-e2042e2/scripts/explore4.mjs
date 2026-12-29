import { createRequire } from 'node:module';
const require = createRequire('/data/projects/wt-better-auth/package.json');
const { chromium } = require('@playwright/test');
const BASE = 'http://localhost:9000';
const ts = Date.now();
const browser = await chromium.launch();
for (const locale of ['vi-VN', 'en-US']) {
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, locale });
  const p2 = await ctx.newPage();
  await p2.route('**/api/auth/sign-up/email', (route, req) => req.method() === 'POST' ? route.fulfill({ status: 400, contentType: 'application/json', body: JSON.stringify({ code: 'FAILED_TO_CREATE_USER', message: 'Failed to create user' }) }) : route.continue());
  await p2.goto(`${BASE}/sign-up`, { waitUntil: 'domcontentloaded' });
  await p2.waitForTimeout(1500);
  console.log(locale, 'start url', p2.url());
  await p2.fill('#signup-name', 'QA E'); await p2.fill('#signup-email', `qa-e-${ts}-${locale}@example.com`);
  await p2.fill('#signup-password', 'REDACTED'); await p2.fill('#confirm-password', 'REDACTED');
  await p2.locator('#terms').click();
  const submitBtns = await p2.evaluate(() => [...document.querySelectorAll('button[type=submit], form button')].map(b => b.innerText.trim()));
  console.log('submit buttons', JSON.stringify(submitBtns));
  await p2.locator('form button[type=submit]').first().click();
  await p2.waitForTimeout(3000);
  console.log('SIGNUP url', p2.url());
  console.log('links', JSON.stringify(await p2.evaluate(() => [...document.querySelectorAll('a[href]')].map(a => ({t: a.innerText.trim().slice(0,50), href: a.getAttribute('href')})))));
  console.log('alerts', JSON.stringify(await p2.evaluate(() => [...document.querySelectorAll('[role=alert], .text-destructive, [class*=error], [class*=destructive]')].map(e => e.innerText.trim().slice(0,300)))));
  await p2.screenshot({ path: `/data/projects/qa-evidence/better-auth-e2042e2/explore-signup-${locale}.png` });
  await ctx.close();
}
await browser.close();
