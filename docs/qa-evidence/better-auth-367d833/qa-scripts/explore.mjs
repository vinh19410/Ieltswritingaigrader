import { createRequire } from 'node:module';
const require = createRequire('/data/projects/wt-better-auth/package.json');
const { chromium } = require('@playwright/test');
const browser = await chromium.launch();
const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
const page = await ctx.newPage();
await page.goto('http://localhost:9000/sign-up', { waitUntil: 'domcontentloaded' });
await page.waitForTimeout(3000);
const info = await page.evaluate(() => ({
  url: location.href,
  inputs: [...document.querySelectorAll('input,button')].map(e => ({ tag: e.tagName, type: e.type, name: e.name, id: e.id, ph: e.placeholder, txt: (e.innerText||'').slice(0,40) })),
}));
console.log(JSON.stringify(info, null, 1));
await page.screenshot({ path: process.argv[2] + '/signup-explore.png' });
await browser.close();
