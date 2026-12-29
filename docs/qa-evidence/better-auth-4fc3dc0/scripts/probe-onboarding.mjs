// Diagnostic only: lists visible buttons and body text at each onboarding step (no assertions).
import { createRequire } from 'node:module';
const REPO = process.argv[2], BASE = 'http://localhost:9000';
const require = createRequire(`${REPO}/package.json`);
const { chromium } = require('@playwright/test');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const ts = Date.now();
const u = { email: `qa-probe-${ts}@example.com`, pw: `REDACTED`, name: 'QA PROBE' };
const browser = await chromium.launch();
const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, locale: 'vi-VN' });
const page = await ctx.newPage();
await page.goto(`${BASE}/sign-up`, { waitUntil: 'domcontentloaded' });
await page.fill('#signup-name', u.name); await page.fill('#signup-email', u.email);
await page.fill('#signup-password', u.pw); await page.fill('#confirm-password', u.pw);
await page.locator('#terms').click();
await page.getByRole('button', { name: 'Tạo tài khoản' }).click();
await page.waitForURL((x) => !x.pathname.startsWith('/sign-up'), { timeout: 30000 });
for (let i = 0; i < 8; i++) {
  await sleep(1500);
  const buttons = await page.getByRole('button').allInnerTexts();
  const body = (await page.evaluate(() => document.body.innerText)).replace(/\s+/g, ' ').slice(0, 160);
  console.log(`STEP ${i} url=${new URL(page.url()).pathname}${new URL(page.url()).search}`);
  console.log('  buttons:', JSON.stringify(buttons.map((b) => b.trim()).filter(Boolean)).slice(0, 400));
  console.log('  body:', body);
  const clicked = await page.getByRole("button", { name: /Bắt đầu|Chọn band|Tôi đã biết band|^5\.5$|^6\.0$|Hoàn thành|Tiếp theo/ }).first();
  if (await clicked.isVisible().catch(() => false)) {
    console.log('  click:', await clicked.innerText());
    await clicked.click(); continue;
  }
  break;
}
await browser.close();
