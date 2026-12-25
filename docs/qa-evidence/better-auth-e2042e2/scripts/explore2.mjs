import { createRequire } from 'node:module';
const require = createRequire('/data/projects/wt-better-auth/package.json');
const { chromium } = require('@playwright/test');
const BASE = 'http://localhost:9000';
const ts = Date.now();
const U = { email: `qa-y-${ts}@example.com`, pw: 'REDACTED', name: 'QA Yankee' };
const browser = await chromium.launch();
const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
const page = await ctx.newPage();
await page.goto(`${BASE}/sign-up`, { waitUntil: 'domcontentloaded' });
await page.fill('#signup-name', U.name); await page.fill('#signup-email', U.email);
await page.fill('#signup-password', U.pw); await page.fill('#confirm-password', U.pw);
await page.locator('#terms').click();
await page.getByRole('button', { name: 'Tạo tài khoản' }).click();
await page.waitForURL((u) => !u.pathname.startsWith('/sign-up'), { timeout: 30000 });
await page.waitForTimeout(1500);
if (page.url().includes('/onboarding')) { await page.getByRole('button', { name: 'Bỏ qua' }).click(); await page.waitForTimeout(1500); }
await page.goto(`${BASE}/questions`, { waitUntil: 'domcontentloaded' });
await page.waitForTimeout(2500);
await page.getByRole('button', { name: /Chọn câu hỏi/ }).first().click();
await page.waitForTimeout(3000);
console.log('url', page.url());
const info = await page.evaluate(() => ({
  tas: [...document.querySelectorAll('textarea')].map(t => ({ id: t.id, ph: t.placeholder, label: t.getAttribute('aria-label') })),
  btns: [...document.querySelectorAll('button')].map(b => b.innerText.trim()).filter(Boolean).slice(0, 40),
  body: document.body.innerText.slice(0, 300),
}));
console.log(JSON.stringify(info, null, 1));
await page.screenshot({ path: '/data/projects/qa-evidence/better-auth-e2042e2/explore-submit.png' });
await browser.close();
