import { createRequire } from 'node:module';
import { writeFileSync } from 'node:fs';
const require = createRequire('/data/projects/wt-better-auth/package.json');
const { chromium } = require('@playwright/test');
const OUT = process.argv[2];
const BASE = 'http://localhost:9000';
const ts = Date.now();
const A = { email: `qa-a-${ts}@example.com`, pw: 'REDACTED', name: 'QA Alpha', marker: `MARKER-ALPHA-${ts}` };
const B = { email: `qa-b-${ts}@example.com`, pw: 'REDACTED', name: 'QA Bravo', marker: `MARKER-BRAVO-${ts}` };
const log = [];
const step = (s) => { log.push(s); console.log(s); };
const shot = async (p, name) => p.screenshot({ path: `${OUT}/${name}.png`, fullPage: false });

const skipOnboarding = async (page) => {
  await page.waitForTimeout(1500);
  if (page.url().includes('/onboarding')) {
    await page.getByRole('button', { name: 'Bỏ qua' }).click();
    await page.waitForURL((u) => !u.pathname.startsWith('/onboarding'), { timeout: 20000 });
  }
};
async function signUp(page, u) {
  await page.goto(`${BASE}/sign-up`, { waitUntil: 'domcontentloaded' });
  await page.fill('#signup-name', u.name);
  await page.fill('#signup-email', u.email);
  await page.fill('#signup-password', u.pw);
  await page.fill('#confirm-password', u.pw);
  await page.locator('#terms').click();
  await page.getByRole('button', { name: 'Tạo tài khoản' }).click();
  await page.waitForURL((url) => !url.pathname.startsWith('/sign-up'), { timeout: 30000 });
  await skipOnboarding(page);
}
async function signIn(page, u) {
  await page.goto(`${BASE}/sign-in`, { waitUntil: 'domcontentloaded' });
  await page.locator('#email').fill(u.email);
  await page.locator('#password').fill(u.pw);
  await page.locator('form button[type=submit]').first().click();
  await page.waitForURL((url) => !url.pathname.startsWith('/sign-in'), { timeout: 30000 });
  await skipOnboarding(page);
}
const sessionEmail = (page) => page.evaluate(async () => {
  const tok = localStorage.getItem('wb_auth_token');
  if (!tok) return null;
  const r = await fetch('http://localhost:9001/api/auth/get-session', { headers: { Authorization: 'Bearer ' + tok } });
  const j = await r.json().catch(() => null);
  return j?.user?.email ?? null;
});
const pageHasText = (page, t) => page.evaluate((t) => document.body.innerText.includes(t) || [...document.querySelectorAll('textarea,input')].some(e => (e.value||'').includes(t)), t);
const storageHas = (page, t) => page.evaluate((t) => {
  for (const s of [localStorage, sessionStorage]) for (let i = 0; i < s.length; i++) {
    const k = s.key(i); if ((k + '|' + s.getItem(k)).includes(t)) return true;
  } return false;
}, t);

const browser = await chromium.launch();
const ctxA = await browser.newContext({ viewport: { width: 1440, height: 900 } });
const ctxB = await browser.newContext({ viewport: { width: 1440, height: 900 } });
const results = {};
try {
  // 0. create account B in its own browser session (other person)
  const pB0 = await ctxB.newPage();
  await signUp(pB0, B);
  results.B_created = await sessionEmail(pB0);
  step(`B created: ${results.B_created}`);
  await ctxB.close();

  // 1. Tab 1: sign up A, start Full Test, type marker essay
  const tab1 = await ctxA.newPage();
  await signUp(tab1, A);
  results.A_session = await sessionEmail(tab1);
  step(`A signed in tab1: ${results.A_session}`);
  await tab1.goto(`${BASE}/questions?tab=full-test`, { waitUntil: 'domcontentloaded' });
  await tab1.getByRole('button', { name: /Bắt đầu Full Test/i }).click({ timeout: 20000 });
  await tab1.getByText('Xác nhận đề thi').waitFor({ timeout: 20000 });
  await tab1.getByRole('button', { name: /Bắt đầu Full Test/i }).click();
  await tab1.waitForURL(/\/full-test$/, { timeout: 20000 });
  const ta = tab1.getByRole('textbox', { name: /Task 1/i });
  await ta.fill(`${A.marker} This is alpha account essay text for Task 1.`);
  await shot(tab1, '03a-tab1-alpha-full-test-with-marker');
  results.tab1_has_marker = await pageHasText(tab1, A.marker);
  step(`tab1 shows A marker: ${results.tab1_has_marker}`);

  // 2. Tab 2 in the same browser (same account A, logged in)
  const tab2 = await ctxA.newPage();
  await tab2.goto(`${BASE}/full-test`, { waitUntil: 'domcontentloaded' });
  await tab2.waitForTimeout(2000);
  results.tab2_before_signout_email = await sessionEmail(tab2);
  results.tab2_before_signout_marker = await pageHasText(tab2, A.marker);
  step(`tab2 before signout: ${results.tab2_before_signout_email}, marker=${results.tab2_before_signout_marker}`);
  await shot(tab2, '03b-tab2-alpha-before-signout');

  // 3. Sign out from tab 2
  await tab2.goto(`${BASE}/profile`, { waitUntil: 'domcontentloaded' });
  await tab2.waitForTimeout(2000);
  await tab2.locator('button[aria-haspopup="menu"]').last().click();
  await tab2.getByRole('menuitem', { name: /Đăng xuất|Sign out/i }).click({ timeout: 10000 });
  await tab2.waitForTimeout(4000);
  results.after_signout_session = await sessionEmail(tab2);
  step(`after signout tab2 session: ${results.after_signout_session}`);
  await shot(tab2, '04-tab2-after-signout');

  // 4. Tab 1 (other tab) must have discarded the Full Test
  await tab1.waitForTimeout(2000);
  results.tab1_marker_after_signout_live = await pageHasText(tab1, A.marker);
  results.tab1_storage_has_marker_after_signout = await storageHas(tab1, A.marker);
  await tab1.reload({ waitUntil: 'domcontentloaded' }).catch(() => {});
  await tab1.waitForTimeout(2500);
  results.tab1_url_after_reload = tab1.url();
  results.tab1_marker_after_reload = await pageHasText(tab1, A.marker);
  results.tab1_storage_has_marker_after_reload = await storageHas(tab1, A.marker);
  await shot(tab1, '05-tab1-after-signout-reload');
  step(`tab1 after signout: live=${results.tab1_marker_after_signout_live} reload=${results.tab1_marker_after_reload} storage=${results.tab1_storage_has_marker_after_reload} url=${results.tab1_url_after_reload}`);

  // 5. Sign in as B from tab 2
  await signIn(tab2, B);
  results.B_session_in_tab2 = await sessionEmail(tab2);
  step(`B signed in tab2: ${results.B_session_in_tab2}`);
  await tab2.goto(`${BASE}/full-test`, { waitUntil: 'domcontentloaded' });
  await tab2.waitForTimeout(2500);
  results.B_fulltest_url = tab2.url();
  results.B_sees_A_marker_fulltest = await pageHasText(tab2, A.marker);
  results.B_storage_has_A_marker = await storageHas(tab2, A.marker);
  await shot(tab2, '06-tab2-B-fulltest');
  await tab2.goto(`${BASE}/submissions`, { waitUntil: 'domcontentloaded' });
  await tab2.waitForTimeout(3000);
  results.B_sees_A_marker_submissions = await pageHasText(tab2, A.marker);
  results.B_submissions_text_sample = (await tab2.evaluate(() => document.body.innerText)).slice(0, 300);
  await shot(tab2, '07-tab2-B-submissions');
  step(`B fulltest url=${results.B_fulltest_url} sees A marker=${results.B_sees_A_marker_fulltest} storage=${results.B_storage_has_A_marker} submissions sees A=${results.B_sees_A_marker_submissions}`);

  // 6. Tab 1 (still open) after B signs in: does it see A data or B's session?
  await tab1.reload({ waitUntil: 'domcontentloaded' }).catch(() => {});
  await tab1.waitForTimeout(2500);
  results.tab1_session_now = await sessionEmail(tab1);
  results.tab1_marker_now = await pageHasText(tab1, A.marker);
  step(`tab1 now: session=${results.tab1_session_now} marker=${results.tab1_marker_now}`);
} catch (e) {
  results.error = String(e.message ?? e).slice(0, 800);
  step('ERROR ' + results.error);
  for (const p of browser.contexts().flatMap((c) => c.pages())) {
    await p.screenshot({ path: `${OUT}/error-${Date.now()}.png` }).catch(() => {});
  }
} finally {
  writeFileSync(`${OUT}/isolation-results.json`, JSON.stringify({ A: A.email, B: B.email, results }, null, 2));
  await browser.close();
}
console.log(JSON.stringify(results, null, 2));
