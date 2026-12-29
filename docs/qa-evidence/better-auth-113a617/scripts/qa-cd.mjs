// QA-CD: C1–C7 (where the app lands after sign-in with returnUrl) and D (sign-out signal across tabs).
// Real Chromium, real local web + API, real auth. NO mocks in this file.
// Criteria are fixed in the code below, before any run.
// Usage: node qa-cd.mjs --sha=<sha> --repo=<checkout> --base=<web url> --api=<api url> --out=<evidence dir> [--only=C1,D] [--hold=2000]
import { createRequire } from 'node:module';
import { writeFileSync, readFileSync } from 'node:fs';
import { execSync } from 'node:child_process';

const arg = (k, d) => { const a = process.argv.find((x) => x.startsWith(`--${k}=`)); return a ? a.slice(k.length + 3) : d; };
const REPO = arg('repo', '/data/projects/qa-8ab5c0a');
const BASE = arg('base', 'http://localhost:9000');
const API = arg('api', 'http://localhost:9001');
const OUT = arg('out', '/data/projects/qa-evidence/better-auth-8ab5c0a');
const ONLY = arg('only', '').split(',').filter(Boolean);
const want = (id) => ONLY.length === 0 || ONLY.includes(id);
const HOLD_MS = Number(arg('hold', '2000'));
const HEAD = (()=>{try{return execSync(`git -C ${REPO} rev-parse HEAD`,{stdio:['ignore','pipe','ignore']}).toString().trim()}catch{return readFileSync(`${REPO}/.qa-archive-sha`,'utf8').trim()}})();
const SHA = arg('sha', HEAD);
if (!HEAD.startsWith(SHA)) throw new Error(`checkout HEAD ${HEAD} != --sha ${SHA}`);
const require = createRequire(`${REPO}/package.json`);
const { chromium } = require('@playwright/test');
const RESULTS_FILE = `${OUT}/CD-results-${SHA.slice(0, 7)}.json`;
const results = (() => { try { return JSON.parse(readFileSync(RESULTS_FILE, 'utf8')).results || {}; } catch { return {}; } })();
const pageErrors = [];
const ts = Date.now();
const ORIGIN = new URL(BASE).origin;

const mkUser = (k) => ({ email: `qa-${k.toLowerCase()}-${ts}@example.com`, pw: `REDACTED`, name: `QA ${k}` });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const pathOf = (u) => { try { const x = new URL(u); return x.pathname + x.search; } catch { return String(u).slice(0, 160); } };
const newCtx = (browser) => browser.newContext({ viewport: { width: 1440, height: 900 }, locale: 'vi-VN' });
const visited = (list, p) => list.some((x) => x === p || x.startsWith(`${p}?`));

// Logs every URL change inside the page (pushState / replaceState / popstate), per document.
const URL_LOG_INIT = `(() => {
  const log = (window.__urlLog = window.__urlLog || []);
  const push = () => { const p = location.pathname + location.search; if (log[log.length - 1] !== p) log.push(p); };
  const ps = history.pushState, rs = history.replaceState;
  history.pushState = function (...a) { const r = ps.apply(this, a); push(); return r; };
  history.replaceState = function (...a) { const r = rs.apply(this, a); push(); return r; };
  addEventListener('popstate', push); push();
})();`;

function track(page, tag) {
  page.navs = [];
  page.on('pageerror', (e) => pageErrors.push(`${tag}: ${String(e.message).slice(0, 200)}`));
  page.on('framenavigated', (f) => { if (f === page.mainFrame()) page.navs.push(pathOf(f.url())); });
}

// Holds every JS chunk the page requests after the submit click (chunks seen before it pass at once).
async function holdChunks(ctx, state) {
  state.seen = new Set(); state.holdOn = false; state.held = []; state.holdMs = state.holdMs ?? 0;
  await ctx.route(/\/assets\/[^?]*\.js(\?.*)?$/, async (route, req) => {
    const u = req.url();
    const isNew = !state.seen.has(u);
    state.seen.add(u);
    if (state.holdOn && isNew && state.holdMs > 0) {
      state.held.push(u.split('/').pop().slice(0, 60));
      await sleep(state.holdMs);
    }
    await route.continue();
  });
}

async function snapshot(page) {
  const spa = await page.evaluate(() => window.__urlLog || []).catch(() => []);
  const bodyChars = await page.evaluate(() => document.body.innerText.trim().length).catch(() => -1);
  return {
    finalUrl: pathOf(page.url()),
    origin: new URL(page.url()).origin,
    navs: [...page.navs],
    spa: [...new Set(spa)],
    bodyChars,
  };
}

async function skipOnboarding(page) {
  await page.waitForTimeout(1500);
  if (page.url().includes('/onboarding')) {
    await page.getByRole('button', { name: 'Bỏ qua' }).click();
    await page.waitForURL((u) => !u.pathname.startsWith('/onboarding'), { timeout: 20000 });
  }
}
async function signUpUI(page, u) {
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
// Creates the account in a throwaway context so the test context starts signed out.
const prepared = new Set();
async function prepare(browser, u) {
  if (prepared.has(u.email)) return;
  const ctx = await newCtx(browser);
  const p = await ctx.newPage();
  await signUpUI(p, u);
  await ctx.close();
  prepared.add(u.email);
}
async function fullTestStart(page) {
  await page.goto(`${BASE}/questions?tab=full-test`, { waitUntil: 'domcontentloaded' });
  await page.getByRole('button', { name: /Bắt đầu Full Test/i }).click({ timeout: 20000 });
  await page.getByText('Xác nhận đề thi').waitFor({ timeout: 20000 });
  await page.getByRole('button', { name: /Bắt đầu Full Test/i }).click();
  await page.waitForURL(/\/full-test$/, { timeout: 20000 });
  await page.waitForTimeout(1200);
}
const LONG = (m) => `${m} ` + 'The data shows clear trends across the periods and the categories compared. '.repeat(14);
async function fullTestFill(page, marker) {
  await page.getByRole('textbox', { name: /Task 1/i }).fill(LONG(marker + ' T1'));
  await page.waitForTimeout(800);
}
const storage = (page) => page.evaluate(() => {
  const out = {};
  for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i); out[k] = localStorage.getItem(k); }
  return out;
});
const storageHas = async (page, t) => {
  const s = await storage(page);
  return Object.entries(s).some(([k, v]) => (k + '|' + v).includes(t));
};
const bodyHas = (page, t) => page.evaluate((t) => document.body.innerText.includes(t) ||
  [...document.querySelectorAll('textarea,input')].some((e) => (e.value || '').includes(t)), t);

// Sign-in run. Opens `pre` first (e.g. a protected page while signed out) or /sign-in with returnUrl.
async function loginRun(browser, id, { u, returnUrl, pre, dest, hold = false, external = false }) {
  const ctx = await newCtx(browser);
  const state = { holdMs: hold ? HOLD_MS : 0 };
  await holdChunks(ctx, state);
  await ctx.addInitScript(URL_LOG_INIT);
  const ext = [];
  if (external) {
    // Match by hostname only: the app's own URL carries "example.com" inside its returnUrl query.
    await ctx.route((url) => new URL(url).hostname === 'example.com', (route, req) => { ext.push(req.url()); return route.fulfill({ status: 200, contentType: 'text/plain', body: 'external' }); });
  }
  const page = await ctx.newPage();
  track(page, id);
  const q = returnUrl === undefined ? '' : `?returnUrl=${encodeURIComponent(returnUrl)}`;
  const first = pre ?? `/sign-in${q}`;
  await page.goto(`${BASE}${first}`, { waitUntil: 'domcontentloaded' });
  const preUrl = pre ? (await sleep(2500), pathOf(page.url())) : null;
  await page.locator('#email').waitFor({ timeout: 20000 });
  await page.locator('#email').fill(u.email);
  await page.locator('#password').fill(u.pw);
  state.holdOn = true;
  const t0 = Date.now();
  await page.locator('form button[type=submit]').first().click();
  const reached = await page.waitForURL((x) => x.pathname === dest, { timeout: 30000 }).then(() => true).catch(() => false);
  const reachedMs = Date.now() - t0;
  await sleep(4000);
  const s = await snapshot(page);
  await page.screenshot({ path: `${OUT}/CD-${id}-final.png` }).catch(() => {});
  await ctx.close();
  const qVisited = visited(s.navs, '/questions') || visited(s.spa, '/questions');
  const r = {
    returnUrl: returnUrl ?? '(none)',
    preVisit: pre ?? null,
    urlAfterPreVisit: preUrl,
    dest,
    reached,
    reachedMs,
    finalUrl: s.finalUrl,
    navTimeline: [...new Set(s.navs)],
    spaTimeline: s.spa,
    questionsVisited: qVisited,
    heldChunks: state.held.length,
    heldChunkNames: state.held,
    bodyChars: s.bodyChars,
    externalRequests: ext.length,
  };
  r.status = reached && s.finalUrl.split('?')[0] === dest && s.origin === ORIGIN && (dest === '/questions' || !qVisited) && s.bodyChars > 0 && ext.length === 0 ? 'PASS' : 'FAIL';
  return r;
}

// C4: sign-in page with returnUrl -> "Đăng ký" link -> new account. Records real behaviour.
async function C4(browser) {
  const u = mkUser('C4');
  const ctx = await newCtx(browser);
  await ctx.addInitScript(URL_LOG_INIT);
  const state = { holdMs: 0 };
  await holdChunks(ctx, state);
  const page = await ctx.newPage(); track(page, 'C4');
  await page.goto(`${BASE}/sign-in?returnUrl=${encodeURIComponent('/submissions')}`, { waitUntil: 'domcontentloaded' });
  await page.locator('#email').waitFor({ timeout: 20000 });
  const signupLink = page.getByRole('button', { name: /Đăng ký|Sign up/ }).last();
  const linkFound = await signupLink.isVisible().catch(() => false);
  if (linkFound) await signupLink.click();
  await page.waitForURL((x) => x.pathname === '/sign-up', { timeout: 15000 }).catch(() => {});
  const signUpUrl = pathOf(page.url());
  await page.fill('#signup-name', u.name);
  await page.fill('#signup-email', u.email);
  await page.fill('#signup-password', u.pw);
  await page.fill('#confirm-password', u.pw);
  await page.locator('#terms').click();
  await page.getByRole('button', { name: 'Tạo tài khoản' }).click();
  await page.waitForURL((x) => !x.pathname.startsWith('/sign-up'), { timeout: 30000 }).catch(() => {});
  await sleep(2500);
  const afterSignUp = pathOf(page.url());
  const onboardingShown = page.url().includes('/onboarding');
  if (onboardingShown) await page.getByRole('button', { name: 'Bỏ qua' }).click().catch(() => {});
  await sleep(4000);
  const s = await snapshot(page);
  await page.screenshot({ path: `${OUT}/CD-C4-final.png` }).catch(() => {});
  await ctx.close();
  const qVisited = visited(s.navs, '/questions') || visited(s.spa, '/questions');
  const r = {
    returnUrl: '/submissions',
    signUpLinkFound: linkFound,
    signUpUrl,
    afterSignUp,
    onboardingShown,
    finalUrl: s.finalUrl,
    navTimeline: [...new Set(s.navs)],
    spaTimeline: s.spa,
    questionsVisited: qVisited,
    bodyChars: s.bodyChars,
    criteria: 'PASS iff final path is /submissions. Recorded as observed behaviour; no fix assumed.',
  };
  r.status = linkFound && s.finalUrl.split('?')[0] === '/submissions' && s.bodyChars > 0 ? 'PASS' : 'FAIL';
  return r;
}

// C7: already signed in, open /sign-in?returnUrl=/submissions.
async function C7(browser, u) {
  const ctx = await newCtx(browser);
  await ctx.addInitScript(URL_LOG_INIT);
  const state = { holdMs: 0 };
  await holdChunks(ctx, state);
  const page = await ctx.newPage(); track(page, 'C7');
  await page.goto(`${BASE}/sign-in`, { waitUntil: 'domcontentloaded' });
  await page.locator('#email').fill(u.email);
  await page.locator('#password').fill(u.pw);
  await page.locator('form button[type=submit]').first().click();
  await page.waitForURL((x) => !x.pathname.startsWith('/sign-in'), { timeout: 30000 });
  await sleep(2000);
  // Fresh document from here: the SPA log starts at this navigation.
  await page.goto(`${BASE}/sign-in?returnUrl=${encodeURIComponent('/submissions')}`, { waitUntil: 'domcontentloaded' });
  const t0 = Date.now();
  const reached = await page.waitForURL((x) => x.pathname === '/submissions', { timeout: 15000 }).then(() => true).catch(() => false);
  const reachedMs = Date.now() - t0;
  await sleep(5000);
  const s = await snapshot(page);
  await page.screenshot({ path: `${OUT}/CD-C7-final.png` }).catch(() => {});
  await ctx.close();
  const qVisited = visited(s.spa, '/questions');
  const r = {
    returnUrl: '/submissions',
    reached, reachedMs,
    finalUrl: s.finalUrl,
    spaTimeline: s.spa,
    navTimeline: [...new Set(s.navs)],
    questionsVisited: qVisited,
    bodyChars: s.bodyChars,
    criteria: 'PASS iff within 15 s the path is /submissions, the page shows text after 5 s (not blank), and /questions was never visited.',
  };
  r.status = reached && s.bodyChars > 0 && !qVisited ? 'PASS' : 'FAIL';
  return r;
}

// D: tab 1 is writing a Full Test as user A. Tab 2 removes the token and the Full Test data, then writes "1" to wb_full_test_discard.
async function D(browser) {
  const uA = mkUser('DA');
  const uB = mkUser('DB');
  await prepare(browser, uA);
  await prepare(browser, uB);
  const ctx = await newCtx(browser);
  const t1 = await ctx.newPage(); track(t1, 'D-t1');
  await t1.goto(`${BASE}/sign-in`, { waitUntil: 'domcontentloaded' });
  await t1.locator('#email').fill(uA.email);
  await t1.locator('#password').fill(uA.pw);
  await t1.locator('form button[type=submit]').first().click();
  await t1.waitForURL((x) => !x.pathname.startsWith('/sign-in'), { timeout: 30000 });
  await fullTestStart(t1);
  await fullTestFill(t1, 'MARK-D-A');
  await t1.waitForTimeout(1500);
  const before = { url: pathOf(t1.url()), domA: await bodyHas(t1, 'MARK-D-A'), storageA: await storageHas(t1, 'MARK-D-A') };

  const t2 = await ctx.newPage(); track(t2, 'D-t2');
  await t2.goto(`${BASE}/questions`, { waitUntil: 'domcontentloaded' });
  await t2.waitForTimeout(2000);
  const removed = await t2.evaluate(() => {
    const out = [];
    for (const k of ['wb_auth_token', 'wb_full_test_start', 'wb_full_test_session']) {
      if (localStorage.getItem(k) !== null) { localStorage.removeItem(k); out.push(k); }
    }
    localStorage.setItem('wb_full_test_discard', '1');
    return out;
  });

  const samples = [];
  const t0 = Date.now();
  for (let i = 0; i < 20; i++) {
    await sleep(500);
    samples.push({
      ms: Date.now() - t0,
      url: pathOf(t1.url()),
      domA: await bodyHas(t1, 'MARK-D-A'),
      storageA: await storageHas(t1, 'MARK-D-A'),
    });
  }
  const cleanAt = samples.find((s) => !s.domA && !s.storageA);
  const afterSignal = { cleanAtMs: cleanAt ? cleanAt.ms : null, last: samples[samples.length - 1] };

  await signInAs(t1, uB);
  await sleep(2500);
  const bLanding = { url: pathOf(t1.url()), domA: await bodyHas(t1, 'MARK-D-A'), storageA: await storageHas(t1, 'MARK-D-A') };
  await fullTestStart(t1).catch(() => {});
  await t1.waitForTimeout(1500);
  const bFullTest = { url: pathOf(t1.url()), domA: await bodyHas(t1, 'MARK-D-A'), storageA: await storageHas(t1, 'MARK-D-A') };
  await t1.screenshot({ path: `${OUT}/CD-D-tab1-userB.png` }).catch(() => {});
  await ctx.close();

  const r = {
    criteria: 'PASS iff (sanity) A has MARK-D-A in DOM or storage before the signal, AND tab 1 is free of MARK-D-A in DOM and storage within 10 s after the signal and at the last sample, AND B has no MARK-D-A in DOM or storage after signing in and after starting a Full Test.',
    tokenAndDataRemovedInTab2: removed,
    before,
    afterSignal,
    samplesAfterSignal: samples.map((s) => ({ ms: s.ms, url: s.url, domA: s.domA, storageA: s.storageA })),
    bLanding,
    bFullTest,
  };
  const sane = before.domA || before.storageA;
  const gone = afterSignal.cleanAtMs !== null && afterSignal.last && !afterSignal.last.domA && !afterSignal.last.storageA;
  const bClean = !bLanding.domA && !bLanding.storageA && !bFullTest.domA && !bFullTest.storageA;
  r.status = sane && gone && bClean ? 'PASS' : 'FAIL';
  return r;
}
// Signs in on an existing page that may already be on /sign-in.
async function signInAs(page, u) {
  await page.goto(`${BASE}/sign-in`, { waitUntil: 'domcontentloaded' });
  await page.locator('#email').fill(u.email);
  await page.locator('#password').fill(u.pw);
  await page.locator('form button[type=submit]').first().click();
  await page.waitForURL((x) => !x.pathname.startsWith('/sign-in'), { timeout: 30000 });
  await skipOnboarding(page);
}

function save() {
  writeFileSync(RESULTS_FILE, JSON.stringify({ sha: HEAD, base: BASE, api: API, results, pageErrors }, null, 2));
}
async function scenario(id, fn) {
  if (!want(id)) return;
  const t0 = Date.now();
  try {
    results[id] = { ...(await fn()), durationSec: Math.round((Date.now() - t0) / 1000) };
  } catch (e) {
    // CHANGED in run 14: keep the first stack frames in the scenario's own file (location of the failing step).
    const where = String(e.stack ?? '').split('\n').filter((l) => l.includes('qa-cd.mjs')).slice(0, 2).map((l) => l.trim()).join(' | ');
    results[id] = { status: 'ERROR', error: String(e.message ?? e).slice(0, 500), where, durationSec: Math.round((Date.now() - t0) / 1000) };
  }
  save();
  console.log(id, JSON.stringify(results[id]).slice(0, 700));
}

const browser = await chromium.launch();
try {
  const uL = mkUser('CL');
  const needShared = ['C1', 'C2', 'C3', 'C5', 'C6a', 'C6b', 'C7'].some(want);
  if (needShared) await prepare(browser, uL);

  // C1: signed out, returnUrl to another app page (/submissions), password sign-in.
  await scenario('C1', () => loginRun(browser, 'C1', { u: uL, returnUrl: '/submissions', dest: '/submissions' }));
  // C2: same as C1, destination JS chunks held 2 s after the submit click.
  await scenario('C2', () => loginRun(browser, 'C2', { u: uL, returnUrl: '/submissions', dest: '/submissions', hold: true }));
  // C3: shared link. A signed-out visit to /shared/<token> must come back to that link after sign-in.
  //     No real shared submission is created here, so the token is a placeholder (see report).
  await scenario('C3', () => loginRun(browser, 'C3', { u: uL, pre: '/shared/QA-NO-SUCH-TOKEN', dest: '/shared/QA-NO-SUCH-TOKEN' }));
  // C4: returnUrl on the sign-in page, then sign-up through the page's own link.
  await scenario('C4', () => C4(browser));
  // C5: no returnUrl -> /questions.
  await scenario('C5', () => loginRun(browser, 'C5', { u: uL, dest: '/questions' }));
  // C6: hostile returnUrl values must stay on the app origin (and never request example.com).
  await scenario('C6a', () => loginRun(browser, 'C6a', { u: uL, returnUrl: '//example.com', dest: '/questions', external: true }));
  await scenario('C6b', () => loginRun(browser, 'C6b', { u: uL, returnUrl: 'https://example.com', dest: '/questions', external: true }));
  // C7: already signed in, open /sign-in?returnUrl=/submissions.
  await scenario('C7', () => C7(browser, uL));
  // D: sign-out signal across tabs.
  await scenario('D', () => D(browser));
} finally {
  await browser.close();
}
save();
console.log('DONE', Object.fromEntries(Object.entries(results).map(([k, v]) => [k, v.status])));
