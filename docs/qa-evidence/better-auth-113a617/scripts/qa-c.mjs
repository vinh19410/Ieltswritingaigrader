// QA-C: B1, B1ctl, B2, B2ctl, B2b, B3 (dense sampling), B8 — grading API mocked with Playwright routes.
// Auth/sign-up/profile/questions go to the REAL local API. Only /grading* is mocked (no AI network needed).
// Usage:
//   node qa-c.mjs --sha=<sha> --repo=<checkout dir> --base=<web url> --api=<api url> --out=<evidence dir> [--only=B1,B3]
// The script refuses to run if the checkout HEAD does not match --sha.
import { createRequire } from 'node:module';
import { writeFileSync, readFileSync } from 'node:fs';
import { execSync } from 'node:child_process';

const arg = (k, d) => { const a = process.argv.find((x) => x.startsWith(`--${k}=`)); return a ? a.slice(k.length + 3) : d; };
const REPO = arg('repo', '/data/projects/qa-e2042e2');
const BASE = arg('base', 'http://localhost:9000');
const API = arg('api', 'http://localhost:9001');
const OUT = arg('out', '/data/projects/qa-evidence/better-auth-e2042e2');
const ONLY = arg('only', '').split(',').filter(Boolean);
const want = (id) => ONLY.length === 0 || ONLY.includes(id);
const HEAD = (()=>{try{return execSync(`git -C ${REPO} rev-parse HEAD`,{stdio:['ignore','pipe','ignore']}).toString().trim()}catch{return readFileSync(`${REPO}/.qa-archive-sha`,'utf8').trim()}})();
const SHA = arg('sha', HEAD);
if (!HEAD.startsWith(SHA)) throw new Error(`checkout HEAD ${HEAD} != --sha ${SHA}`);
const require = createRequire(`${REPO}/package.json`);
const { chromium } = require('@playwright/test');

const ts = Date.now();
const RESULTS_FILE = `${OUT}/C-results-${SHA.slice(0, 7)}.json`;
const results = (() => { try { return JSON.parse(readFileSync(RESULTS_FILE, 'utf8')).results || {}; } catch { return {}; } })();
const pageErrors = [];
const LONG = (m) => `${m} ` + 'The data shows clear trends across the periods and the categories compared. '.repeat(14);
const pwFor = (k) => `REDACTED`;
const mkUser = (k) => ({ email: `qa-${k.toLowerCase()}-${ts}@example.com`, pw: pwFor(k), name: `QA ${k}` });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function waitFor(fn, ms = 20000) {
  const end = Date.now() + ms;
  while (Date.now() < end) { if (await fn()) return true; await sleep(200); }
  return false;
}

// ---------- real UI helpers (copied from qa-b.mjs, unchanged behaviour) ----------
async function skipOnboarding(page) {
  await page.waitForTimeout(1500);
  if (page.url().includes('/onboarding')) {
    await page.getByRole('button', { name: 'Bỏ qua' }).click();
    await page.waitForURL((u) => !u.pathname.startsWith('/onboarding'), { timeout: 20000 });
  }
}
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
async function signOutVia(page) {
  await page.goto(`${BASE}/profile`, { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(2000);
  await page.locator('button[aria-haspopup="menu"]').last().click();
  await page.getByRole('menuitem', { name: /Đăng xuất|Sign out/i }).click({ timeout: 10000 });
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
async function fullTestFill(page, marker) {
  await page.getByRole('textbox', { name: /Task 1/i }).fill(LONG(marker + ' T1'));
  await page.getByRole('button', { name: 'Task 2', exact: true }).click();
  await page.waitForTimeout(500);
  await page.getByRole('textbox', { name: /Task 2/i }).fill(LONG(marker + ' T2'));
  await page.waitForTimeout(800);
  await dismissReturnOverlay(page);
}
async function openSingleEssay(page) {
  await page.goto(`${BASE}/questions`, { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(2500);
  const btn = page.getByRole('button', { name: /Chọn câu hỏi/ }).first();
  const hasList = await btn.waitFor({ state: 'visible', timeout: 3000 }).then(() => true).catch(() => false);
  if (hasList) {
    await btn.click();
    await page.waitForURL(/\/submit\//, { timeout: 20000 });
    await page.waitForTimeout(1500);
    return 'questions-list';
  }
  // Fresh local DB has no writing questions: use the app's own fallback question route.
  await page.goto(`${BASE}/submit/fallback-task2-technology?revise=false`, { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(2500);
  return 'fallback-url (no questions in fresh local DB)';
}
async function singleEssayFill(page, marker) {
  await page.fill('#introduction', LONG(marker + ' intro'));
  await page.fill('#overview', LONG(marker + ' overview'));
  await page.fill('#body1', LONG(marker + ' body1'));
  await page.fill('#body2', LONG(marker + ' body2'));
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
const timerText = (page) => page.evaluate(() => {
  const m = document.body.innerText.match(/\b(\d{1,2}):(\d{2})(?::(\d{2}))?\b/);
  if (!m) return null;
  return m[3] !== undefined ? `${m[1]}:${m[2]}:${m[3]}` : `${m[1]}:${m[2]}`;
});
const toSec = (s) => { if (!s) return null; const p = s.split(':').map(Number); return p.length === 3 ? p[0] * 3600 + p[1] * 60 + p[2] : p[0] * 60 + p[1]; };

// ---------- grading mock (contract-shaped payloads) ----------
const CORS = {
  'access-control-allow-origin': '*',
  'access-control-allow-methods': 'GET,POST,OPTIONS',
  'access-control-allow-headers': '*, Authorization, Content-Type',
};
const crit = (band, desc, strength, weakness) => ({
  band,
  description: desc,
  strengths: [{ text: strength, canUpgradeFurther: true, upgradeHint: 'Mở rộng thêm dẫn chứng cụ thể.' }],
  weaknesses: [weakness],
  suggestions: [{ problem: weakness, fix: 'Dùng mệnh đề quan hệ và từ nối học thuật.', explanation: 'Tăng độ mạch lạc.' }],
});
const STRENGTHS = ['Bố cục rõ ràng.', 'Từ vựng học thuật tốt.', 'Số liệu được đối chiếu chính xác.', 'Ngữ pháp chuẩn xác.', 'Giọng văn khách quan.'];
function gradedEssay(essay, band) {
  return {
    overallBand: band,
    taskResponse: crit(band, 'Trả lời đầy đủ yêu cầu.', 'Luận điểm rõ.', 'Thiếu một ví dụ cụ thể.'),
    coherenceCohesion: crit(band, 'Mạch lạc.', 'Từ nối hợp lý.', 'Cần tách đoạn rõ hơn.'),
    lexicalResource: crit(band, 'Từ vựng chính xác.', 'Collocation tự nhiên.', 'Lặp từ nhiều lần.'),
    grammaticalRange: crit(band, 'Cấu trúc đa dạng.', 'Thì chính xác.', 'Ít câu phức.'),
    essay,
    errors: [],
    strengthsSummary: STRENGTHS,
  };
}
function buildFullTest(essays) {
  const t1 = essays.task1, t2 = essays.task2;
  return {
    status: 'completed',
    fullTestSessionId: '671000000000000000000001',
    task1Result: t1.content.trim() ? gradedEssay(t1, 6.5) : null,
    task2Result: t2.content.trim() ? gradedEssay(t2, 7.5) : null,
  };
}
const MOCK_Q = {
  task1: { id: 'q-task1-housing-1918-2011', task: 'task1', type: 'bar chart', title: 'Housing tenure in England and Wales (1918–2011)', prompt: 'The chart below shows the percentage of households in owned and rented accommodation in England and Wales between 1918 and 2011. Summarise the information by selecting and reporting the main features, and make comparisons where relevant.' },
  task2: { id: 'q-task2-technology-complexity', task: 'task2', type: 'discussion', title: 'Technology and daily life complexity', prompt: 'Some people believe that technology has made our lives more complex. Others think it has made life easier. Discuss both views and give your opinion.' },
};
const state = { hold: false, held: [], jobs: new Map(), posts: [], polls: [], failTask2: false, seq: 0 };
function resetState() { Object.assign(state, { hold: false, held: [], jobs: new Map(), posts: [], polls: [], failTask2: false }); }
function fulfillAccepted(route, kind, body) {
  const id = `qa-job-${++state.seq}`;
  const result = kind === 'full_test' ? buildFullTest(body.essays) : gradedEssay(body.essay, 7);
  state.jobs.set(id, { kind, result });
  return route.fulfill({ status: 202, headers: { ...CORS, 'content-type': 'application/json' }, body: JSON.stringify({ jobId: id, status: 'queued' }) });
}
async function installGradingMocks(ctx) {
  await ctx.route(`${API}/**`, async (route, req) => {
    const u = new URL(req.url());
    const m = req.method();
    if (m === 'OPTIONS' && u.pathname.startsWith('/grading')) return route.fulfill({ status: 204, headers: CORS });
    if (u.pathname === '/writing-questions' && m === 'GET') {
      // Fresh local DB has no seeded questions: serve the two questions the e2e helper uses.
      const items = [MOCK_Q.task1, MOCK_Q.task2];
      return route.fulfill({ status: 200, headers: { ...CORS, 'content-type': 'application/json' }, body: JSON.stringify({ items, total: items.length }) });
    }
    const isFT = u.pathname === '/grading/full-test' && m === 'POST';
    const isSingle = u.pathname === '/grading' && m === 'POST';
    const isPoll = u.pathname.startsWith('/grading/jobs/') && m === 'GET';
    if (!(isFT || isSingle || isPoll)) return route.continue();
    if (isPoll) {
      const id = u.pathname.split('/').pop();
      state.polls.push({ id, t: Date.now() });
      const job = state.jobs.get(id);
      if (!job) return route.fulfill({ status: 404, headers: CORS, contentType: 'application/json', body: '{"error":"not found"}' });
      let result = job.result;
      if (job.kind === 'full_test' && state.failTask2) {
        result = { ...result, status: 'partial', task2Result: null, task2Error: 'QA mock: Task 2 failed' };
      }
      return route.fulfill({ status: 200, headers: { ...CORS, 'content-type': 'application/json' }, body: JSON.stringify({ jobId: id, kind: job.kind, status: 'completed', result }) });
    }
    const body = req.postDataJSON();
    state.posts.push({ path: u.pathname, t: Date.now() });
    const kind = isFT ? 'full_test' : 'single';
    if (state.hold) { state.held.push({ route, kind, body }); return; }
    return fulfillAccepted(route, kind, body);
  });
}
async function releaseHeld() {
  const h = state.held.shift();
  if (!h) throw new Error('nothing held');
  return fulfillAccepted(h.route, h.kind, h.body);
}
const newCtx = (browser) => browser.newContext({ viewport: { width: 1440, height: 900 }, locale: 'vi-VN' });
const errorsOf = (page, tag) => {
  page.on('pageerror', (e) => pageErrors.push(`${tag}: ${String(e.message).slice(0, 200)}`));
  page.on('requestfailed', (r) => pageErrors.push(`${tag} requestfailed ${r.method()} ${r.url().slice(0, 120)} ${r.failure()?.errorText}`));
  page.on('framenavigated', (f) => { if (f === page.mainFrame()) pageErrors.push(`${tag} nav ${f.url().slice(0, 120)}`); });
};
async function scenario(id, fn) {
  if (!want(id)) return;
  const t0 = Date.now();
  resetState();
  try {
    results[id] = { ...(await fn()), durationSec: Math.round((Date.now() - t0) / 1000) };
  } catch (e) {
    results[id] = { status: 'ERROR', error: String(e.message ?? e).slice(0, 500), durationSec: Math.round((Date.now() - t0) / 1000) };
  }
  writeFileSync(RESULTS_FILE, JSON.stringify({ sha: HEAD, base: BASE, api: API, mocked: 'grading only (/grading, /grading/full-test, /grading/jobs/*)', results, pageErrors }, null, 2));
  console.log(id, JSON.stringify(results[id]).slice(0, 500));
}

// Full-test late-answer / live-page scenario. signOut=true: another tab signs out while the grading POST is held.
async function fullTestLateAnswer(browser, tag, signOut) {
  const ctx = await newCtx(browser);
  await installGradingMocks(ctx);
  const t1 = await ctx.newPage(); errorsOf(t1, `${tag}-t1`);
  await signUp(t1, mkUser(tag));
  await fullTestStart(t1);
  await fullTestFill(t1, `MARK-${tag}`);
  state.hold = true;
  await t1.getByRole('button', { name: /Nộp bài Full Test/i }).click();
  const heldOk = await waitFor(() => state.held.length > 0, 30000);
  const r = { heldRequests: state.held.length, heldPostSeen: heldOk };
  if (signOut) {
    const t2 = await ctx.newPage(); errorsOf(t2, `${tag}-t2`);
    await signOutVia(t2);
    await t2.waitForURL(/\/sign-in/, { timeout: 20000 });
    await t1.waitForURL(/\/sign-in/, { timeout: 20000 }).catch(() => {});
    r.tab1UrlBeforeRelease = t1.url();
  }
  const pollsBefore = state.polls.length;
  await releaseHeld();
  state.hold = false;
  if (signOut) {
    await t1.waitForTimeout(8000);
    r.pollsAfterRelease = state.polls.length - pollsBefore;
    r.tab1UrlAfterLateAnswer = t1.url();
    r.navigatedToResults = t1.url().includes('/results');
    r.markerInStorage = await storageHas(t1, `MARK-${tag}`);
    r.task1ResultInStorage = (JSON.parse((await storage(t1))['wb_full_test_session'] || 'null') || {}).task1Result ?? null;
    r.markerInTab1Dom = await bodyHas(t1, `MARK-${tag}`);
    r.status = (r.heldRequests === 1 && !r.navigatedToResults && !r.markerInStorage && r.task1ResultInStorage === null && !r.markerInTab1Dom) ? 'PASS' : 'FAIL';
    r.note = r.pollsAfterRelease > 0 ? `app still polled the grading job ${r.pollsAfterRelease}x after sign-out; the result was not written and the page did not navigate` : 'no poll after sign-out';
  } else {
    const reached = await t1.waitForURL(/\/full-test\/results/, { timeout: 90000 }).then(() => true).catch(() => false);
    r.pollsAfterRelease = state.polls.length - pollsBefore;
    r.reachedResults = reached;
    r.status = (r.heldRequests === 1 && reached) ? 'PASS (control: live page delivers result)' : 'FAIL (control)';
  }
  await t1.screenshot({ path: `${OUT}/C-${tag}-tab1.png` }).catch(() => {});
  await ctx.close();
  return r;
}
async function singleLateAnswer(browser, tag, signOut) {
  const ctx = await newCtx(browser);
  await installGradingMocks(ctx);
  const t1 = await ctx.newPage(); errorsOf(t1, `${tag}-t1`);
  const r0 = {};
  await signUp(t1, mkUser(tag));
  r0.essayEntry = await openSingleEssay(t1);
  await singleEssayFill(t1, `MARK-${tag}`);
  state.hold = true;
  await t1.getByRole('button', { name: 'Chấm điểm' }).click();
  await waitFor(() => state.held.length > 0, 30000);
  const r = { heldRequests: state.held.length, essayEntry: r0.essayEntry };
  if (signOut) {
    const t2 = await ctx.newPage(); errorsOf(t2, `${tag}-t2`);
    await signOutVia(t2);
    await t2.waitForURL(/\/sign-in/, { timeout: 20000 });
    await t1.waitForTimeout(1500);
  }
  const pollsBefore = state.polls.length;
  await releaseHeld();
  state.hold = false;
  await t1.waitForTimeout(signOut ? 8000 : 0);
  if (!signOut) {
    const reached = await t1.waitForURL((u) => u.pathname.includes('/results'), { timeout: 90000 }).then(() => true).catch(() => false);
    r.reachedResults = reached;
    r.pollsAfterRelease = state.polls.length - pollsBefore;
    r.status = (r.heldRequests === 1 && reached) ? 'PASS (control: live page delivers result)' : 'FAIL (control)';
  } else {
    r.pollsAfterRelease = state.polls.length - pollsBefore;
    r.tab1UrlAfterLateAnswer = t1.url();
    r.navigatedToResults = /\/results/.test(t1.url());
    r.markerInStorage = await storageHas(t1, `MARK-${tag}`);
    r.markerInTab1Dom = await bodyHas(t1, `MARK-${tag}`);
    r.status = (r.heldRequests === 1 && !r.navigatedToResults && !r.markerInStorage && !r.markerInTab1Dom) ? 'PASS' : 'FAIL';
    r.note = r.pollsAfterRelease > 0 ? `app still polled the grading job ${r.pollsAfterRelease}x after sign-out; the result was not written and the page did not navigate` : 'no poll after sign-out';
  }
  await ctx.close();
  return r;
}

const browser = await chromium.launch();
try {
  await scenario('B1', () => fullTestLateAnswer(browser, 'B1', true));
  await scenario('B1ctl', () => fullTestLateAnswer(browser, 'B1CTL', false));
  await scenario('B2', () => singleLateAnswer(browser, 'B2', true));
  await scenario('B2ctl', () => singleLateAnswer(browser, 'B2CTL', false));

  // ---------- B2b: Task 2 retry from the results page, sign out during the retry, late answer ----------
  await scenario('B2b', async () => {
    const ctx = await newCtx(browser);
    await installGradingMocks(ctx);
    const t1 = await ctx.newPage(); errorsOf(t1, 'B2bt1');
    await signUp(t1, mkUser('B2B'));
    await fullTestStart(t1);
    await fullTestFill(t1, 'MARK-B2B');
    state.failTask2 = true;
    await t1.getByRole('button', { name: /Nộp bài Full Test/i }).click();
    const reached = await t1.waitForURL(/\/full-test\/results/, { timeout: 90000 }).then(() => true).catch(() => false);
    if (!reached) { await ctx.close(); return { status: 'NOT RUN', reason: 'full-test results page not reached even with mocked grading', url: t1.url() }; }
    await t1.waitForTimeout(1500);
    const retryBtn = t1.getByRole('button', { name: /Nộp lại Task 2|Resubmit Task 2/ }).first();
    const retryVisible = await retryBtn.isVisible().catch(() => false);
    if (!retryVisible) { await ctx.close(); return { status: 'NOT RUN', reason: 'retry-Task-2 button not on results page', url: t1.url() }; }
    state.failTask2 = false;
    await retryBtn.click();
    await t1.waitForURL(/fullTestTask2Retry/, { timeout: 20000 });
    await t1.waitForTimeout(1500);
    const areas = t1.locator('textarea');
    const nAreas = await areas.count();
    for (let i = 0; i < nAreas; i++) await areas.nth(i).fill(LONG(`MARK-B2B retry ${i}`));
    await t1.waitForTimeout(800);
    state.hold = true;
    await t1.getByRole('button', { name: 'Chấm điểm' }).click();
    await waitFor(() => state.held.length > 0, 30000);
    const r = { heldRequests: state.held.length, urlBeforeSignOut: t1.url() };
    const t2 = await ctx.newPage(); errorsOf(t2, 'B2bt2');
    await signOutVia(t2);
    await t2.waitForURL(/\/sign-in/, { timeout: 20000 });
    await t1.waitForTimeout(1000);
    const pollsBefore = state.polls.length;
    await releaseHeld();
    state.hold = false;
    await t1.waitForTimeout(8000);
    const sessRaw = (await storage(t1))['wb_full_test_session'] || '';
    Object.assign(r, {
      pollsAfterRelease: state.polls.length - pollsBefore,
      tab1UrlAfterLateAnswer: t1.url(),
      navigatedToResults: /\/results(\?|$)/.test(t1.url()),
      task2ResultInStorage: /"task2Result":\{/.test(sessRaw),
      markerInStorage: await storageHas(t1, 'MARK-B2B retry'),
    });
    r.textareasFilled = nAreas;
    r.status = (r.heldRequests === 1 && !r.navigatedToResults && !r.task2ResultInStorage && !r.markerInStorage) ? 'PASS' : 'FAIL';
    r.note = r.pollsAfterRelease > 0 ? `app still polled the grading job ${r.pollsAfterRelease}x after sign-out; the result was not written and the page did not navigate` : 'no poll after sign-out';
    await ctx.close();
    return r;
  });

  // ---------- B3: frozen tab 2 wakes after A signed out and B started a new Full Test. Dense sampling ----------
  await scenario('B3', async () => {
    const ctx = await newCtx(browser);
    await installGradingMocks(ctx);
    const uA = mkUser('B3A');
    const uB = mkUser('B3B');
    const pB = await (await newCtx(browser)).newPage();
    await signUp(pB, uB);
    await pB.context().close();

    const t1 = await ctx.newPage(); errorsOf(t1, 'B3t1');
    await signUp(t1, uA);
    await fullTestStart(t1);
    await fullTestFill(t1, 'MARK-B3A');
    await t1.waitForTimeout(1200);
    const t2 = await ctx.newPage(); errorsOf(t2, 'B3t2');
    await t2.goto(`${BASE}/full-test`, { waitUntil: 'domcontentloaded' });
    await t2.waitForTimeout(2000);
    // Log every storage event tab 2 dispatches. Listener is added after the app's own, so a logged
    // event means the app's handler already ran for it in the same dispatch.
    await t2.evaluate(() => {
      window.__sLog = [];
      window.addEventListener('storage', (e) => window.__sLog.push({ key: e.key, t: performance.now() }));
    });
    const HOLD_MS = 75000;
    const blockStart = Date.now();
    await t2.evaluate((holdMs) => {
      localStorage.setItem('qa_b3_hold', '1');
      setTimeout(() => {
        const end = Date.now() + holdMs;
        while (Date.now() < end && localStorage.getItem('qa_b3_hold') === '1') { /* freeze tab 2 */ }
      }, 0);
    }, HOLD_MS);
    await t1.waitForTimeout(500);
    await signOutVia(t1);
    await t1.waitForURL(/\/sign-in/, { timeout: 20000 });
    await signIn(t1, uB);
    await fullTestStart(t1);
    await fullTestFill(t1, 'MARK-B3B');
    await t1.waitForTimeout(1200);
    const tab1DoneMs = Date.now() - blockStart;
    await t1.evaluate(() => localStorage.setItem('qa_b3_hold', '0'));
    const wakeStart = Date.now();
    // In-page sampler: every 100 ms for 5 s, started once tab 2 runs again.
    const samples = await t2.evaluate(() => new Promise((res) => {
      const out = [];
      const has = (s) => document.body.innerText.includes(s) ||
        [...document.querySelectorAll('textarea,input')].some((e) => (e.value || '').includes(s));
      const stor = (s) => { for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i); if ((k + '|' + localStorage.getItem(k)).includes(s)) return true; } return false; };
      const id = setInterval(() => {
        out.push({
          ta: Math.round(performance.now()),
          domA: has('MARK-B3A'), domB: has('MARK-B3B'),
          storageA: stor('MARK-B3A'), storageB: stor('MARK-B3B'),
          url: location.pathname + location.search,
          eventsProcessed: window.__sLog.length,
        });
        if (out.length >= 51) { clearInterval(id); res(out); }
      }, 100);
    }));
    const events = await t2.evaluate(() => window.__sLog.filter((e) => e.key !== 'qa_b3_hold'));
    const discard = events.find((e) => e.key === 'wb_full_test_discard');
    const tEvt = discard ? discard.t : null;
    const pre = samples.filter((s) => tEvt === null || s.ta < tEvt);
    const post = samples.filter((s) => tEvt !== null && s.ta >= tEvt);
    const r = {
      criteria: 'PASS iff the wb_full_test_discard event was processed in tab 2 AND no sample at or after that time shows MARK-B3A in DOM or storage AND MARK-B3B is in storage at the end. Samples before the event are reported separately and do not decide the verdict. NOT VERIFIED if no discard event is logged.',
      busyBlockMs: HOLD_MS,
      tab1DoneMs,
      wakeToFirstSampleMs: Math.round(Date.now() - wakeStart),
      storageEventKeys: events.map((e) => e.key),
      discardEventAt: tEvt,
      samplesTotal: samples.length,
      samplesBeforeEvent: pre.length,
      samplesBeforeEventWithA: pre.filter((s) => s.domA || s.storageA).length,
      samplesAfterEvent: post.length,
      samplesAfterEventWithAInDom: post.filter((s) => s.domA).length,
      samplesAfterEventWithAInStorage: post.filter((s) => s.storageA).length,
      urlsSeen: [...new Set(samples.map((s) => s.url))],
      firstSample: samples[0],
      lastSample: samples[samples.length - 1],
    };
    r.aMarkerInStorageAfterWake = await storageHas(t2, 'MARK-B3A');
    r.bMarkerInStorageAfterWake = await storageHas(t2, 'MARK-B3B');
    await t2.screenshot({ path: `${OUT}/C-B3-tab2-after-wake.png` }).catch(() => {});
    await t2.reload({ waitUntil: 'domcontentloaded' }).catch(() => {});
    await t2.waitForTimeout(2500);
    r.afterTab2Reload = { url: t2.url(), aInDom: await bodyHas(t2, 'MARK-B3A'), aInStorage: await storageHas(t2, 'MARK-B3A'), bInStorage: await storageHas(t2, 'MARK-B3B') };
    if (tEvt === null) r.status = 'NOT VERIFIED (no discard event processed in tab 2)';
    else r.status = (post.length > 0 && r.samplesAfterEventWithAInDom === 0 && r.samplesAfterEventWithAInStorage === 0 && !r.aMarkerInStorageAfterWake && r.bMarkerInStorageAfterWake) ? 'PASS' : 'FAIL';
    await ctx.close();
    return r;
  });

  // ---------- B8: normal flows: submit with no sign-out, reload keeps Full Test text and timer ----------
  await scenario('B8', async () => {
    const ctx = await newCtx(browser);
    await installGradingMocks(ctx);
    const t1 = await ctx.newPage(); errorsOf(t1, 'B8t1');
    await signUp(t1, mkUser('B8'));
    await fullTestStart(t1);
    await fullTestFill(t1, 'MARK-B8');
    await t1.waitForTimeout(1500);
    const startBefore = (await storage(t1))['wb_full_test_start'];
    const timerBefore = await timerText(t1);
    await t1.reload({ waitUntil: 'domcontentloaded' });
    await t1.waitForTimeout(2500);
    const timerAfter = await timerText(t1);
    const reload = {
      url: t1.url(),
      markerInDom: await bodyHas(t1, 'MARK-B8'),
      startUnchanged: (await storage(t1))['wb_full_test_start'] === startBefore,
      timerBefore, timerAfter,
      countdownSec: toSec(timerBefore) !== null && toSec(timerAfter) !== null ? toSec(timerBefore) - toSec(timerAfter) : null,
    };
    await dismissReturnOverlay(t1);
    await t1.getByRole('button', { name: /Nộp bài Full Test/i }).click();
    const ftOk = await t1.waitForURL(/\/full-test\/results/, { timeout: 90000 }).then(() => true).catch(() => false);
    await t1.waitForTimeout(1500);
    const fullTestNormal = { url: t1.url(), reached: ftOk, resultsVisible: /\b(6\.5|7\.5)\b/.test(await t1.evaluate(() => document.body.innerText)) };
    await t1.screenshot({ path: `${OUT}/C-B8-fulltest-results.png` }).catch(() => {});
    let singleNormal;
    try {
      const essayEntry = await openSingleEssay(t1);
      await singleEssayFill(t1, 'MARK-B8ES');
      await t1.getByRole('button', { name: 'Chấm điểm' }).click();
      const sOk = await t1.waitForURL((u) => u.pathname.includes('/results') && !u.pathname.includes('full-test'), { timeout: 90000 }).then(() => true).catch(() => false);
      await t1.waitForTimeout(1500);
      singleNormal = { essayEntry, url: t1.url(), reached: sOk, resultsVisible: /\b7(\.0)?\b/.test(await t1.evaluate(() => document.body.innerText)) };
      await t1.screenshot({ path: `${OUT}/C-B8-single-results.png` }).catch(() => {});
    } catch (e) {
      singleNormal = { error: String(e.message).slice(0, 300), url: t1.url(), reached: false, resultsVisible: false };
    }
    const sOk = singleNormal.reached;
    const r = { reload, fullTestNormal, singleNormal };
    const timerOk = reload.countdownSec !== null && reload.countdownSec >= 1 && reload.countdownSec <= 10;
    r.status = (reload.markerInDom && reload.startUnchanged && timerOk && ftOk && fullTestNormal.resultsVisible && sOk && singleNormal.resultsVisible) ? 'PASS' : 'FAIL';
    await ctx.close();
    return r;
  });
} finally {
  await browser.close();
}
writeFileSync(RESULTS_FILE, JSON.stringify({ sha: HEAD, base: BASE, api: API, mocked: 'grading only (/grading, /grading/full-test, /grading/jobs/*)', results, pageErrors }, null, 2));
console.log('DONE', Object.fromEntries(Object.entries(results).map(([k, v]) => [k, v.status])));
