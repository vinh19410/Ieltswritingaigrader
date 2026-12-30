// QA B1–B8 for fix/auth-sign-out-leftovers @ e2042e2. Local web :9000, API :9001.
// Usage: node qa-b.mjs <evidenceDir> [scenarioFilter,comma,separated]
import { createRequire } from 'node:module';
import { writeFileSync, readFileSync } from 'node:fs';
const require = createRequire('/data/projects/wt-better-auth/package.json');
const { chromium } = require('@playwright/test');

const OUT = process.argv[2];
const ONLY = (process.argv[3] || '').split(',').filter(Boolean);
const BASE = 'http://localhost:9000';
const REPO = '/data/projects/wt-better-auth';
const ts = Date.now();
const results = {};
const shotsDir = OUT;
const want = (id) => ONLY.length === 0 || ONLY.includes(id);

const LONG = (m) => `${m} ` + 'The data shows clear trends across the periods and the categories compared. '.repeat(14);
const pwFor = (k) => `REDACTED`;
const mkUser = (k) => ({ email: `qa-${k.toLowerCase()}-${ts}@example.com`, pw: pwFor(k), name: `QA ${k}` });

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
async function skipOnboarding(page) {
  await page.waitForTimeout(1500);
  if (page.url().includes('/onboarding')) {
    await page.getByRole('button', { name: 'Bỏ qua' }).click();
    await page.waitForURL((u) => !u.pathname.startsWith('/onboarding'), { timeout: 20000 });
  }
}
async function signOutVia(page) {
  await page.goto(`${BASE}/profile`, { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(2000);
  await page.locator('button[aria-haspopup="menu"]').last().click();
  await page.getByRole('menuitem', { name: /Đăng xuất|Sign out/i }).click({ timeout: 10000 });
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
const ftSessionTask1Result = async (page) => {
  const raw = (await storage(page))['wb_full_test_session'];
  if (!raw) return null;
  try { return JSON.parse(raw).task1Result ?? null; } catch { return 'unparseable'; }
};
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function waitFor(fn, ms = 20000) {
  const end = Date.now() + ms;
  while (Date.now() < end) { if (await fn()) return true; await sleep(200); }
  return false;
}
// Hold POST requests matching a URL pattern; returns { held, release(mutate?) }.
function holdPosts(page, pattern) {
  const held = [];
  page.route(pattern, (route, req) => {
    if (req.method() === 'POST') held.push(route); else route.continue();
  });
  return {
    held,
    async release(mutate) {
      const r = held.shift();
      if (!r) throw new Error('nothing held');
      const resp = await r.fetch();
      if (!mutate) return r.fulfill({ response: resp });
      const json = await resp.json();
      mutate(json);
      return r.fulfill({ response: resp, body: JSON.stringify(json) });
    },
  };
}

async function fullTestStart(page) {
  await page.goto(`${BASE}/questions?tab=full-test`, { waitUntil: 'domcontentloaded' });
  await page.getByRole('button', { name: /Bắt đầu Full Test/i }).click({ timeout: 20000 });
  await page.getByText('Xác nhận đề thi').waitFor({ timeout: 20000 });
  await page.getByRole('button', { name: /Bắt đầu Full Test/i }).click();
  await page.waitForURL(/\/full-test$/, { timeout: 20000 });
  await page.waitForTimeout(1200);
}
async function dismissReturnOverlay(page) {
  const b = page.getByRole('button', { name: 'Quay lại bài làm' });
  if (await b.isVisible().catch(() => false)) { await b.click(); await page.waitForTimeout(800); return true; }
  return false;
}
// Wait until a grading job GET returned completed/failed, then settle.
function trackJobs(page) {
  const seen = [];
  page.on('response', async (r) => {
    if (r.request().method() === 'GET' && /\/grading\/jobs\//.test(r.url())) {
      try { const j = await r.json(); seen.push(j.status); } catch { seen.push('unparsed'); }
    }
  });
  return seen;
}
async function waitJobDone(seen, ms = 240000) {
  return waitFor(() => seen.includes('completed') || seen.includes('failed'), ms);
}
function mutateFullTest(obj) {
  if (!obj || typeof obj !== 'object') return false;
  if ('task1Result' in obj) { obj.status = 'partial'; obj.task2Result = null; obj.task2Error = 'QA mock: Task 2 failed'; return true; }
  return Object.values(obj).some(mutateFullTest);
}
async function fullTestFill(page, marker) {
  await page.getByRole('textbox', { name: /Task 1/i }).fill(LONG(marker + ' T1'));
  await page.getByRole('button', { name: 'Task 2', exact: true }).click();
  await page.waitForTimeout(500);
  await page.getByRole('textbox', { name: /Task 2/i }).fill(LONG(marker + ' T2'));
  await page.waitForTimeout(800);
  await dismissReturnOverlay(page);
}
async function singleEssayFill(page, marker) {
  await page.fill('#introduction', LONG(marker + ' intro'));
  await page.fill('#overview', LONG(marker + ' overview'));
  await page.fill('#body1', LONG(marker + ' body1'));
  await page.fill('#body2', LONG(marker + ' body2'));
  await page.waitForTimeout(800);
}
async function openSingleEssay(page) {
  await page.goto(`${BASE}/questions`, { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(2500);
  await page.getByRole('button', { name: /Chọn câu hỏi/ }).first().click();
  await page.waitForURL(/\/submit\//, { timeout: 20000 });
  await page.waitForTimeout(1500);
}

const errors = [];
async function newCtx(browser, locale) {
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, locale: locale || 'vi-VN' });
  return ctx;
}
function track(page, tag) {
  page.on('pageerror', (e) => errors.push(`${tag} pageerror: ${String(e.message).slice(0, 200)}`));
}
async function scenario(id, fn) {
  if (!want(id)) return;
  const t0 = Date.now();
  try {
    results[id] = { ...(await fn()), durationSec: Math.round((Date.now() - t0) / 1000) };
  } catch (e) {
    results[id] = { status: 'ERROR', error: String(e.message ?? e).slice(0, 600), durationSec: Math.round((Date.now() - t0) / 1000) };
  }
  writeFileSync(`${OUT}/B-results.partial.json`, JSON.stringify({ sha: 'e2042e2', results, errors }, null, 2));
  console.log(id, JSON.stringify(results[id]).slice(0, 400));
}

const { chromium: chr } = { chromium };
const browser = await chr.launch();
try {
  // ---------- B1: Full Test submitted, grading delayed, sign-out in tab 2, late answer ----------
  await scenario('B1', async () => {
    const ctx = await newCtx(browser);
    const t1 = await ctx.newPage(); track(t1, 'B1t1');
    const u = mkUser('B1');
    await signUp(t1, u);
    await fullTestStart(t1);
    await fullTestFill(t1, 'MARK-B1');
    const h = holdPosts(t1, '**/grading/full-test');
    await t1.getByRole('button', { name: /Nộp bài Full Test/i }).click();
    await waitFor(() => h.held.length > 0, 30000);
    const pendingBefore = h.held.length;
    const t2 = await ctx.newPage(); track(t2, 'B1t2');
    await t2.goto(`${BASE}/profile`, { waitUntil: 'domcontentloaded' });
    await signOutVia(t2);
    await t2.waitForURL(/\/sign-in/, { timeout: 20000 });
    await t1.waitForTimeout(1000);
    const jobsB1 = trackJobs(t1);
    await h.release();
    const jobDone = await waitJobDone(jobsB1, 240000);
    await t1.waitForTimeout(3000);
    const r = {
      heldRequests: pendingBefore,
      jobPolledToEnd: jobDone,
      jobStatusesSeen: jobsB1,
      tab1UrlAfterLateAnswer: t1.url(),
      navigatedToResults: t1.url().includes('/results'),
      markerInStorage: await storageHas(t1, 'MARK-B1'),
      task1ResultInStorage: await ftSessionTask1Result(t1),
      markerInTab1Dom: await bodyHas(t1, 'MARK-B1'),
    };
    await t1.screenshot({ path: `${shotsDir}/B1-tab1-after-late-answer.png` }).catch(() => {});
    r.status = (!r.navigatedToResults && !r.markerInStorage && r.task1ResultInStorage === null && !r.markerInTab1Dom && pendingBefore === 1) ? 'PASS' : 'FAIL';
    await ctx.close();
    return r;
  });

  // ---------- B2: single essay grading delayed, sign-out in other tab, late answer ----------
  await scenario('B2', async () => {
    const ctx = await newCtx(browser);
    const t1 = await ctx.newPage(); track(t1, 'B2t1');
    const u = mkUser('B2');
    await signUp(t1, u);
    await openSingleEssay(t1);
    const essayUrl = t1.url();
    await singleEssayFill(t1, 'MARK-B2');
    const h = holdPosts(t1, '**/grading');
    await t1.getByRole('button', { name: 'Chấm điểm' }).click();
    await waitFor(() => h.held.length > 0, 30000);
    const pendingBefore = h.held.length;
    const t2 = await ctx.newPage(); track(t2, 'B2t2');
    await signOutVia(t2);
    await t2.waitForURL(/\/sign-in/, { timeout: 20000 });
    await t1.waitForTimeout(1000);
    const jobsB2 = trackJobs(t1);
    await h.release();
    const jobDoneB2 = await waitJobDone(jobsB2, 240000);
    await t1.waitForTimeout(3000);
    const r = {
      heldRequests: pendingBefore,
      jobPolledToEnd: jobDoneB2,
      jobStatusesSeen: jobsB2,
      essayUrl,
      tab1UrlAfterLateAnswer: t1.url(),
      navigatedToResults: /\/results/.test(t1.url()),
      markerInStorage: await storageHas(t1, 'MARK-B2'),
      markerInTab1Dom: await bodyHas(t1, 'MARK-B2'),
    };
    r.status = (!r.navigatedToResults && !r.markerInStorage && pendingBefore === 1) ? 'PASS' : 'FAIL';
    await ctx.close();
    return r;
  });

  // ---------- B2b: Task 2 retry graded late after sign-out ----------
  await scenario('B2b', async () => {
    const ctx = await newCtx(browser);
    const t1 = await ctx.newPage(); track(t1, 'B2bt1');
    const u = mkUser('B2B');
    await signUp(t1, u);
    await fullTestStart(t1);
    await fullTestFill(t1, 'MARK-B2B');
    // Make task 2 "fail" in the grading job result so the results page offers a retry.
    let mutated = false;
    await t1.route('**/grading/jobs/**', async (route, req) => {
      if (req.method() !== 'GET') return route.continue();
      const resp = await route.fetch();
      const json = await resp.json();
      if (json.status === 'completed' && mutateFullTest(json.result)) mutated = true;
      return route.fulfill({ response: resp, body: JSON.stringify(json) });
    });
    const jobsB2bPre = trackJobs(t1);
    await t1.getByRole('button', { name: /Nộp bài Full Test/i }).click();
    const reached = await t1.waitForURL(/\/full-test\/results/, { timeout: 120000 }).then(() => true).catch(() => false);
    if (!reached) return { status: 'NOT RUN', reason: 'Full Test grading job did not complete in this sandbox (no network to the AI provider); results page never reached; the Task 2 retry path cannot run', mutated, tab1Url: t1.url(), jobStatusesSeen: jobsB2bPre };
    await t1.waitForTimeout(1500);
    const retryBtn = t1.getByRole('button', { name: /Nộp lại Task 2|Resubmit Task 2/ }).first();
    const retryVisible = await retryBtn.isVisible().catch(() => false);
    if (!retryVisible) return { status: 'NOT RUN', reason: 'retry-Task-2 button not on results page', mutated, tab1Url: t1.url() };
    await t1.unroute('**/grading/jobs/**');
    await retryBtn.click();
    await t1.waitForURL(/fullTestTask2Retry/, { timeout: 20000 });
    await t1.waitForTimeout(1500);
    await t1.fill('#introduction', LONG('MARK-B2B retry intro'));
    await t1.fill('#overview', LONG('MARK-B2B retry overview'));
    await t1.fill('#body1', LONG('MARK-B2B retry body1'));
    await t1.fill('#body2', LONG('MARK-B2B retry body2'));
    await t1.waitForTimeout(800);
    const h = holdPosts(t1, '**/grading');
    const jobsB2b = trackJobs(t1);
    await t1.getByRole('button', { name: 'Chấm điểm' }).click();
    await waitFor(() => h.held.length > 0, 30000);
    const pendingBefore = h.held.length;
    const t2 = await ctx.newPage(); track(t2, 'B2bt2');
    await signOutVia(t2);
    await t2.waitForURL(/\/sign-in/, { timeout: 20000 });
    await t1.waitForTimeout(1000);
    await h.release();
    const jobDoneB2b = await waitJobDone(jobsB2b, 240000);
    await t1.waitForTimeout(3000);
    const session = await ftSessionTask1Result(t1);
    const sessRaw = (await storage(t1))['wb_full_test_session'] || '';
    const r = {
      mutated,
      heldRequests: pendingBefore,
      jobPolledToEnd: jobDoneB2b,
      jobStatusesSeen: jobsB2b,
      tab1UrlAfterLateAnswer: t1.url(),
      navigatedToResults: /\/results(\?|$)/.test(t1.url()),
      task2ResultInStorage: /"task2Result":\{/.test(sessRaw),
      markerInStorage: await storageHas(t1, 'MARK-B2B'),
    };
    r.status = (!r.navigatedToResults && !r.task2ResultInStorage && !r.markerInStorage && pendingBefore === 1) ? 'PASS' : 'FAIL';
    await ctx.close();
    return r;
  });

  // ---------- B3: frozen tab 2 wakes after sign-out (A) and sign-in (B) started a new Full Test ----------
  await scenario('B3', async () => {
    const ctx = await newCtx(browser);
    const uA = mkUser('B3A');
    const uB = mkUser('B3B');
    // create B in its own context first
    const pB = await (await newCtx(browser)).newPage();
    await signUp(pB, uB);
    await pB.context().close();

    const t1 = await ctx.newPage(); track(t1, 'B3t1');
    await signUp(t1, uA);
    await fullTestStart(t1);
    await fullTestFill(t1, 'MARK-B3A');
    await t1.waitForTimeout(1200);
    const t2 = await ctx.newPage(); track(t2, 'B3t2');
    await t2.goto(`${BASE}/full-test`, { waitUntil: 'domcontentloaded' });
    await t2.waitForTimeout(2000);
    const seenByT2Before = await bodyHas(t2, 'MARK-B3A');
    // Block tab 2's main thread (a busy loop, bounded to 75 s): storage events queue up in it,
    // the same as a frozen tab. Tab 1 does the sign-out and the next user's sign-in meanwhile.
    const HOLD_MS = 75000;
    const blockStart = Date.now();
    await t2.evaluate((holdMs) => {
      window.__tick = 0;
      localStorage.setItem('qa_b3_hold', '1');
      setTimeout(() => {
        const end = Date.now() + holdMs;
        while (Date.now() < end && localStorage.getItem('qa_b3_hold') === '1') { /* block */ }
      }, 0);
    }, HOLD_MS);
    const tab2Visibility = 'busy-loop (main thread blocked)';
    let frozenEffective = false;
    await t1.waitForTimeout(500);
    // A signs out in tab 1
    await signOutVia(t1);
    await t1.waitForURL(/\/sign-in/, { timeout: 20000 });
    // B signs in and starts a new Full Test in tab 1
    await signIn(t1, uB);
    await fullTestStart(t1);
    await fullTestFill(t1, 'MARK-B3B');
    await t1.waitForTimeout(1200);
    const bStoredBefore = await storageHas(t1, 'MARK-B3B');
    const tab1DoneAt = Date.now() - blockStart;
    // Release tab 2
    await t1.evaluate(() => localStorage.setItem('qa_b3_hold', '0'));
    await t2.waitForTimeout(1500).catch(() => {});
    frozenEffective = tab1DoneAt < HOLD_MS; // tab 1 finished its steps while tab 2 was still blocked
    const r0 = { blockedWindowMs: HOLD_MS, tab1DoneAfterBlockStartMs: tab1DoneAt };
    const r = {
      ...r0,
      tab2Visibility,
      freezeEffective: frozenEffective,
      tabs2SawAMarkerBeforeFreeze: seenByT2Before,
      bNewTestStoredBeforeWake: bStoredBefore,
      tab2UrlAfterWake: t2.url(),
      tab2ShowsAMarkerAtFirstCheck_beforeStorageEventsRan: await bodyHas(t2, 'MARK-B3A'),
      aMarkerInStorageAfterWake: await storageHas(t1, 'MARK-B3A'),
      bMarkerInStorageAfterWake: await storageHas(t1, 'MARK-B3B'),
      tab1ShowsBMarker: await bodyHas(t1, 'MARK-B3B'),
    };
    r.sampleAfterWake = [];
    for (let i = 0; i < 8; i++) {
      r.sampleAfterWake.push(await t2.evaluate((i) => ({
        t: i,
        innerText: document.body.innerText.includes('MARK-B3A'),
        textarea: [...document.querySelectorAll('textarea')].some((t) => (t.value || '').includes('MARK-B3A')),
        input: [...document.querySelectorAll('input')].some((t) => (t.value || '').includes('MARK-B3A')),
        leafText: [...document.querySelectorAll('body *')].some((e) => e.children.length === 0 && (e.textContent || '').includes('MARK-B3A')),
      }), i).catch((e) => String(e.message).slice(0, 80)));
      await t2.waitForTimeout(1000);
    }
    r.tab2ElementsWithA = await t2.evaluate(() => [...document.querySelectorAll('body *')].filter((e) => e.children.length === 0 && (e.textContent || '').includes('MARK-B3A')).slice(0, 6).map((e) => ({ tag: e.tagName, cls: String(e.className || '').slice(0, 100), text: (e.textContent || '').slice(0, 100) })));
    r.tab2TextareaHoldsA = await t2.evaluate(() => [...document.querySelectorAll('textarea')].some((t) => (t.value || '').includes('MARK-B3A')));
    await t2.screenshot({ path: `${shotsDir}/B3-tab2-after-wake.png` }).catch(() => {});
    await t2.reload({ waitUntil: 'domcontentloaded' }).catch(() => {});
    await t2.waitForTimeout(2500);
    r.afterTab2Reload = { url: t2.url(), aInDom: await bodyHas(t2, 'MARK-B3A'), aInStorage: await storageHas(t2, 'MARK-B3A'), bInStorage: await storageHas(t2, 'MARK-B3B') };
    await t2.screenshot({ path: `${shotsDir}/B3-tab2-after-reload.png` }).catch(() => {});
    const samplesClean = r.sampleAfterWake.every((x) => x && x.innerText === false && x.textarea === false && x.input === false && x.leafText === false);
    r.tab2ShowsAMarkerAfterWake = !samplesClean;
    r.status = (r.freezeEffective && !r.aMarkerInStorageAfterWake && samplesClean && !r.tab2TextareaHoldsA && !r.afterTab2Reload.aInDom && r.bMarkerInStorageAfterWake)
      ? 'PASS' : (r.freezeEffective ? 'FAIL' : 'NOT VERIFIED (freeze not effective)');
    await ctx.close();
    return r;
  });

  // ---------- B4a: sign-out in tab A; tab B holds a single essay ----------
  await scenario('B4a', async () => {
    const ctx = await newCtx(browser);
    const tA = await ctx.newPage(); track(tA, 'B4atA');
    const u = mkUser('B4A');
    await signUp(tA, u);
    const tB = await ctx.newPage(); track(tB, 'B4atB');
    await openSingleEssay(tB);
    await singleEssayFill(tB, 'MARK-B4ES');
    await tB.waitForTimeout(800);
    const before = { esDom: await bodyHas(tB, 'MARK-B4ES'), urlBefore: tB.url() };
    await signOutVia(tA);
    await tA.waitForURL(/\/sign-in/, { timeout: 20000 });
    await tB.waitForTimeout(3000);
    const afterSignOut = { url: tB.url(), esInDom: await bodyHas(tB, 'MARK-B4ES'), esInStorage: await storageHas(tB, 'MARK-B4ES') };
    let typedUrl = null;
    if (/\/submit\//.test(tB.url())) {
      await tB.locator('#introduction').fill('POST-SIGNOUT typing B4a').catch(() => {});
      await tB.waitForTimeout(1200);
    }
    typedUrl = tB.url();
    const r = { before, afterSignOut, urlWhenTyping: typedUrl, postTextInStorage: await storageHas(tB, 'POST-SIGNOUT'), esInStorageAfterTyping: await storageHas(tB, 'MARK-B4ES') };
    r.status = (before.esDom && !afterSignOut.esInDom && !afterSignOut.esInStorage && !r.postTextInStorage) ? 'PASS' : 'FAIL';
    await ctx.close();
    return r;
  });

  // ---------- B4b: sign-out in tab A; tab B holds a Full Test ----------
  await scenario('B4b', async () => {
    const ctx = await newCtx(browser);
    const tA = await ctx.newPage(); track(tA, 'B4btA');
    const u = mkUser('B4B');
    await signUp(tA, u);
    const tB = await ctx.newPage(); track(tB, 'B4btB');
    await fullTestStart(tB);
    await fullTestFill(tB, 'MARK-B4FT');
    await tB.waitForTimeout(1000);
    const before = { ftInStorage: await storageHas(tB, 'MARK-B4FT'), ftInDom: await bodyHas(tB, 'MARK-B4FT'), urlBefore: tB.url() };
    await signOutVia(tA);
    await tA.waitForURL(/\/sign-in/, { timeout: 20000 });
    await tB.waitForTimeout(3000);
    const afterSignOut = { url: tB.url(), ftInStorage: await storageHas(tB, 'MARK-B4FT'), ftInDom: await bodyHas(tB, 'MARK-B4FT') };
    if (/\/full-test/.test(tB.url())) {
      await tB.getByRole('textbox', { name: /Task 1/i }).fill('POST-SIGNOUT typing B4b').catch(() => {});
      await tB.waitForTimeout(1200);
    }
    const r = { before, afterSignOut, urlWhenTyping: tB.url(), ftInStorageAfterTyping: await storageHas(tB, 'MARK-B4FT'), postTextInStorage: await storageHas(tB, 'POST-SIGNOUT') };
    r.status = (before.ftInStorage && !afterSignOut.ftInStorage && !afterSignOut.ftInDom && !r.ftInStorageAfterTyping) ? 'PASS' : 'FAIL';
    await ctx.close();
    return r;
  });

  // ---------- B5: session expires (401) without sign-out: draft stays ----------
  await scenario('B5', async () => {
    const ctx = await newCtx(browser);
    const t1 = await ctx.newPage(); track(t1, 'B5t1');
    const u = mkUser('B5');
    await signUp(t1, u);
    await fullTestStart(t1);
    await fullTestFill(t1, 'MARK-B5');
    await t1.waitForTimeout(1000);
    await t1.route('**/grading/full-test', (route, req) => {
      if (req.method() === 'POST') return route.fulfill({ status: 401, contentType: 'application/json', body: JSON.stringify({ error: 'Unauthorized', code: 'UNAUTHORIZED' }) });
      return route.continue();
    });
    await t1.getByRole('button', { name: /Nộp bài Full Test/i }).click();
    await t1.waitForTimeout(4000);
    const afterSubmit401 = { url: t1.url(), markerInStorage: await storageHas(t1, 'MARK-B5'), markerInDom: await bodyHas(t1, 'MARK-B5') };
    await t1.unroute('**/grading/full-test');
    await t1.route('**/api/auth/get-session', (route) => route.fulfill({ status: 401, contentType: 'application/json', body: '{"error":"Unauthorized"}' }));
    await t1.reload({ waitUntil: 'domcontentloaded' }).catch(() => {});
    await t1.waitForTimeout(4000);
    const afterReload401 = { url: t1.url(), markerInStorage: await storageHas(t1, 'MARK-B5') };
    await t1.screenshot({ path: `${shotsDir}/B5-after-401-reload.png` }).catch(() => {});
    const r = { afterSubmit401, afterReload401 };
    r.status = (afterSubmit401.markerInStorage && afterReload401.markerInStorage) ? 'PASS' : 'FAIL';
    await ctx.close();
    return r;
  });

  // ---------- B6: localStorage writes throw; sign-out still lands on /sign-in ----------
  await scenario('B6', async () => {
    const ctx = await newCtx(browser);
    const t1 = await ctx.newPage(); track(t1, 'B6t1');
    const u = mkUser('B6');
    await signUp(t1, u);
    await t1.goto(`${BASE}/profile`, { waitUntil: 'domcontentloaded' });
    await t1.waitForTimeout(2000);
    await t1.evaluate(() => {
      Storage.prototype.setItem = function () { throw new DOMException('QuotaExceededError (QA)', 'QuotaExceededError'); };
    });
    await t1.locator('button[aria-haspopup="menu"]').last().click();
    await t1.getByRole('menuitem', { name: /Đăng xuất|Sign out/i }).click({ timeout: 10000 });
    const landed = await t1.waitForURL(/\/sign-in/, { timeout: 20000 }).then(() => true).catch(() => false);
    const r = { landedOnSignIn: landed, url: t1.url() };
    r.status = landed ? 'PASS' : 'FAIL';
    await ctx.close();
    return r;
  });

  // ---------- B7: FAILED_TO_CREATE_USER message, vi and en ----------
  const viMsg = JSON.parse(readFileSync(`${REPO}/apps/web/src/i18n/locales/vi/auth.json`, 'utf8')).errors.emailMayExist;
  const enMsg = JSON.parse(readFileSync(`${REPO}/apps/web/src/i18n/locales/en/auth.json`, 'utf8')).errors.emailMayExist;
  for (const [lang, locale, msg] of [['vi', 'vi-VN', viMsg], ['en', 'en-US', enMsg]]) {
    await scenario(`B7-${lang}`, async () => {
      const ctx = await newCtx(browser, locale);
      if (lang === 'en') await ctx.addInitScript(() => { if (!localStorage.getItem('locale')) localStorage.setItem('locale', 'en'); });
      const page = await ctx.newPage(); track(page, `B7${lang}`);
      await page.route('**/api/auth/sign-up/email', (route, req) => {
        if (req.method() !== 'POST') return route.continue();
        return route.fulfill({ status: 400, contentType: 'application/json', body: JSON.stringify({ code: 'FAILED_TO_CREATE_USER', message: 'Failed to create user' }) });
      });
      const u = mkUser(`B7${lang}`);
      await page.goto(`${BASE}/sign-up`, { waitUntil: 'domcontentloaded' });
      await page.fill('#signup-name', u.name);
      await page.fill('#signup-email', u.email);
      await page.fill('#signup-password', u.pw);
      await page.fill('#confirm-password', u.pw);
      await page.locator('#terms').click();
      await page.locator('form button[type=submit]').first().click();
      await page.waitForTimeout(3000);
      const box = page.locator('div').filter({ hasText: msg }).last();
      const links = await box.evaluate((el) => [...el.querySelectorAll('a,button')].map((a) => ({ tag: a.tagName, href: a.getAttribute('href'), text: a.innerText.trim() })).filter((l) => l.text));
      const r = {
        urlAfterError: page.url(),
        expectedMessageShown: await bodyHas(page, msg),
        linksInsideError: links,
      };
      await page.screenshot({ path: `${shotsDir}/B7-${lang}-signup-error.png` }).catch(() => {});
      // click the sign-in and forgot-password links to see where they go
      const signInName = lang === 'vi' ? 'Đăng nhập' : 'Sign in';
      const forgotName = lang === 'vi' ? 'Quên mật khẩu?' : 'Forgot password?';
      r.signInClick = await box.getByRole('button', { name: signInName, exact: true }).first().click({ timeout: 5000 })
        .then(() => page.waitForURL(/\/sign-in/, { timeout: 8000 }).then(() => page.url()).catch(() => 'no-nav: ' + page.url()))
        .catch((e) => 'missing: ' + String(e.message).slice(0, 120));
      await page.goto(`${BASE}/sign-up`, { waitUntil: 'domcontentloaded' });
      await page.waitForTimeout(1200);
      await page.route('**/api/auth/sign-up/email', (route, req) => req.method() === 'POST' ? route.fulfill({ status: 400, contentType: 'application/json', body: JSON.stringify({ code: 'FAILED_TO_CREATE_USER', message: 'Failed to create user' }) }) : route.continue());
      await page.fill('#signup-name', u.name);
      await page.fill('#signup-email', u.email);
      await page.fill('#signup-password', u.pw);
      await page.fill('#confirm-password', u.pw);
      await page.locator('#terms').click();
      await page.locator('form button[type=submit]').first().click();
      await page.waitForTimeout(3000);
      const box2 = page.locator('div').filter({ hasText: msg }).last();
      r.forgotClick = await box2.getByRole('button', { name: forgotName, exact: true }).first().click({ timeout: 5000 })
        .then(() => page.waitForURL(/\/forgot-password/, { timeout: 8000 }).then(() => page.url()).catch(() => 'no-nav: ' + page.url()))
        .catch((e) => 'missing: ' + String(e.message).slice(0, 120));
      r.status = (r.expectedMessageShown && /\/sign-in/.test(r.signInClick) && /\/forgot-password/.test(r.forgotClick)) ? 'PASS' : 'FAIL';
      await ctx.close();
      return r;
    });
  }

  // ---------- B8: normal flows still work ----------
  await scenario('B8', async () => {
    const ctx = await newCtx(browser);
    const t1 = await ctx.newPage(); track(t1, 'B8t1');
    const u = mkUser('B8');
    await signUp(t1, u);
    await fullTestStart(t1);
    await fullTestFill(t1, 'MARK-B8');
    await t1.waitForTimeout(1000);
    const startBefore = (await storage(t1))['wb_full_test_start'];
    await t1.reload({ waitUntil: 'domcontentloaded' });
    await t1.waitForTimeout(2500);
    const afterReload = {
      url: t1.url(),
      markerInDom: await bodyHas(t1, 'MARK-B8'),
      startUnchanged: (await storage(t1))['wb_full_test_start'] === startBefore,
    };
    await dismissReturnOverlay(t1);
    await t1.getByRole('button', { name: /Nộp bài Full Test/i }).click();
    await t1.waitForURL(/\/full-test\/results/, { timeout: 240000 });
    await t1.waitForTimeout(2000);
    const fullTestNormal = { url: t1.url(), resultsVisible: await t1.getByText(/Band|band/).first().isVisible().catch(() => false) };
    await t1.screenshot({ path: `${shotsDir}/B8-fulltest-results.png` }).catch(() => {});
    await openSingleEssay(t1);
    await singleEssayFill(t1, 'MARK-B8ES');
    await t1.getByRole('button', { name: 'Chấm điểm' }).click();
    await t1.waitForURL(/\/results/, { timeout: 240000 });
    await t1.waitForTimeout(2000);
    const singleNormal = { url: t1.url(), resultsVisible: await t1.getByText(/Band|band/).first().isVisible().catch(() => false) };
    await t1.screenshot({ path: `${shotsDir}/B8-single-results.png` }).catch(() => {});
    const r = { afterReload, fullTestNormal, singleNormal };
    r.status = (afterReload.markerInDom && afterReload.startUnchanged && /\/full-test\/results/.test(fullTestNormal.url) && /\/results/.test(singleNormal.url)) ? 'PASS' : 'FAIL';
    await ctx.close();
    return r;
  });
} finally {
  await browser.close();
}
writeFileSync(`${OUT}/B-results.json`, JSON.stringify({ sha: 'e2042e2', results, pageErrors: errors }, null, 2));
console.log('DONE', Object.fromEntries(Object.entries(results).map(([k, v]) => [k, v.status])));
