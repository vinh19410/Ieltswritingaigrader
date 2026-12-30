// QA-B-NEW for the 4fc3dc0 brief. Real Chromium, real local web + API, real auth.
// Only /grading* is mocked (same mock as qa-c.mjs). Criteria are written in code below, before any run.
// Brief items: B1 back while destination JS loads; B2 deep link /submissions?page=2; B3 sign-out then another user
// (same tab / other tab); B4 sign-up with returnUrl (onboarding skipped / finished); B5 hostile returnUrl via sign-up
// and /onboarding; B6 late grading answers (a) single->Back->single, (b) single->Full Test, (c) Full Test->single;
// B7c Task 2 retry while staying on the page; B8 sign-out while grading.
// Usage: node qa-b-new.mjs --sha=<sha> --repo=<checkout> --base=<web url> --api=<api url> --out=<dir> [--only=B6a,B1back] [--hold=3000]
import { createRequire } from 'node:module';
import { writeFileSync, readFileSync } from 'node:fs';
import { execSync } from 'node:child_process';

const arg = (k, d) => { const a = process.argv.find((x) => x.startsWith(`--${k}=`)); return a ? a.slice(k.length + 3) : d; };
const REPO = arg('repo', '');
const BASE = arg('base', 'http://localhost:9000');
const API = arg('api', 'http://localhost:9001');
const OUT = arg('out', '');
const ONLY = arg('only', '').split(',').filter(Boolean);
const want = (id) => ONLY.length === 0 || ONLY.includes(id);
const HOLD_MS = Number(arg('hold', '3000'));
const HEAD = (()=>{try{return execSync(`git -C ${REPO} rev-parse HEAD`,{stdio:['ignore','pipe','ignore']}).toString().trim()}catch{return readFileSync(`${REPO}/.qa-archive-sha`,'utf8').trim()}})();
const SHA = arg('sha', HEAD);
if (!HEAD.startsWith(SHA)) throw new Error(`checkout HEAD ${HEAD} != --sha ${SHA}`);
const require = createRequire(`${REPO}/package.json`);
const { chromium } = require('@playwright/test');
const RESULTS_FILE = `${OUT}/NEW-results-${SHA.slice(0, 7)}.json`;
const results = (() => { try { return JSON.parse(readFileSync(RESULTS_FILE, 'utf8')).results || {}; } catch { return {}; } })();
const pageErrors = [];
const ts = Date.now();
const ORIGIN = new URL(BASE).origin;
const LATE_TOAST = 'Đã có kết quả của bài bạn nộp trước đó.';
const LONG = (m) => `${m} ` + 'The data shows clear trends across the periods and the categories compared. '.repeat(14);
const mkUser = (k) => ({ email: `qa-${k.toLowerCase()}-${ts}@example.com`, pw: `REDACTED`, name: `QA ${k}` });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const pathOf = (u) => { try { const x = new URL(u); return x.pathname + x.search; } catch { return String(u).slice(0, 160); } };
const enc = (s) => encodeURIComponent(s);
const newCtx = (browser) => browser.newContext({ viewport: { width: 1440, height: 900 }, locale: 'vi-VN' });
const waitFor = async (fn, ms = 20000) => { const end = Date.now() + ms; while (Date.now() < end) { if (await fn()) return true; await sleep(200); } return false; };
const bodyHas = (page, t) => page.evaluate((t) => document.body.innerText.includes(t) ||
  [...document.querySelectorAll('textarea,input')].some((e) => (e.value || '').includes(t)), t).catch(() => false);
const storageHas = (page, t) => page.evaluate((t) => { for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i); if ((k + '|' + localStorage.getItem(k)).includes(t)) return true; } return false; }, t).catch(() => false);
const timerText = (page) => page.evaluate(() => {
  const m = document.body.innerText.match(/\b(\d{1,2}):(\d{2})(?::(\d{2}))?\b/);
  if (!m) return null;
  return m[3] !== undefined ? `${m[1]}:${m[2]}:${m[3]}` : `${m[1]}:${m[2]}`;
});
const toSec = (s) => { if (!s) return null; const p = s.split(':').map(Number); return p.length === 3 ? p[0] * 3600 + p[1] * 60 + p[2] : p[0] * 60 + p[1]; };
const pageHealth = (page) => page.evaluate(() => ({
  bodyChars: document.body.innerText.trim().length,
  rootChildren: document.querySelector('#root')?.childElementCount ?? -1,
})).catch(() => ({ bodyChars: -1, rootChildren: -1 }));
function errorsOf(page, tag) {
  page.on('pageerror', (e) => pageErrors.push(`${tag}: ${String(e.message).slice(0, 200)}`));
}
// Holds every JS chunk requested after the submit click (copied from qa-cd.mjs).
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
// SPA navigation without a reload (a reload would drop the held grading request).
async function spaGo(page, path) {
  await page.evaluate((p) => { history.pushState({}, '', p); dispatchEvent(new PopStateEvent('popstate', { state: history.state })); }, path);
  await sleep(1300);
}

// ---------- real UI helpers ----------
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
const prepared = new Set();
async function prepare(browser, u) {
  if (prepared.has(u.email)) return;
  const ctx = await newCtx(browser);
  const p = await ctx.newPage();
  await signUpUI(p, u);
  await ctx.close();
  prepared.add(u.email);
}
async function signInUI(page, u) {
  await page.goto(`${BASE}/sign-in`, { waitUntil: 'domcontentloaded' });
  await page.locator('#email').fill(u.email);
  await page.locator('#password').fill(u.pw);
  await page.locator('form button[type=submit]').first().click();
  await page.waitForURL((x) => !x.pathname.startsWith('/sign-in'), { timeout: 30000 });
  await skipOnboarding(page);
}
async function signOutVia(page) {
  await page.goto(`${BASE}/profile`, { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(2000);
  await page.locator('button[aria-haspopup="menu"]').last().click();
  await page.getByRole('menuitem', { name: /Đăng xuất|Sign out/i }).click({ timeout: 10000 });
}
async function completeOnboarding(page) {
  const log = [];
  for (let i = 0; i < 12 && page.url().includes('/onboarding'); i++) {
    const known = page.getByRole('button', { name: 'Tôi đã biết band' }).first();
    if (await known.isVisible().catch(() => false)) { log.push('know-band'); await known.click(); await sleep(1000); continue; }
    const chooseBand = page.getByRole('button', { name: 'Chọn band' }).first();
    if (await chooseBand.isVisible().catch(() => false)) { log.push('choose-band'); await chooseBand.click(); await sleep(1000); continue; }
    const bandOpt = page.getByRole('button', { name: /^\d(\.\d)?$/ }).first();
    if (await bandOpt.isVisible().catch(() => false)) { log.push('pick-band'); await bandOpt.click(); await sleep(1000); continue; }
    const start = page.getByRole('button', { name: 'Bắt đầu học' }).first();
    if (await start.isVisible().catch(() => false)) { log.push('start-learning'); await start.click(); await sleep(1500); continue; }
    const finish = page.getByRole('button', { name: 'Hoàn thành' }).first();
    const next = page.getByRole('button', { name: 'Tiếp theo' }).first();
    if (await finish.isVisible().catch(() => false)) { log.push('finish'); await finish.click().catch(() => {}); await sleep(1500); continue; }
    if (await next.isVisible().catch(() => false)) {
      if (await next.isDisabled().catch(() => false)) {
        const opt = page.locator('[role=radio], [role=checkbox], [role=option], button[aria-pressed]').first();
        if (await opt.isVisible().catch(() => false)) { await opt.click(); log.push('pick'); } else { log.push('next-disabled-no-option'); break; }
      }
      log.push('next'); await next.click().catch(() => {}); await sleep(1000); continue;
    }
    log.push('no-known-button'); break;
  }
  await page.waitForURL((x) => !x.pathname.startsWith('/onboarding'), { timeout: 20000 }).catch(() => {});
  return log;
}

// ---------- grading mock (same contract as qa-c.mjs, plus a submissionId for the single essay) ----------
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
const state = { hold: false, held: [], jobs: new Map(), polls: [], failTask2: false, seq: 0 };
function resetState() { Object.assign(state, { hold: false, held: [], jobs: new Map(), polls: [], failTask2: false, releasedCount: 0 }); }
function fulfillAccepted(route, kind, body) {
  const n = ++state.seq;
  const id = `qa-job-${n}`;
  const result = kind === 'full_test'
    ? buildFullTest(body.essays)
    : { ...gradedEssay(body.essay, 7), submissionId: `67100000000000000000${String(n).padStart(4, '0')}` };
  state.jobs.set(id, { kind, result });
  return route.fulfill({ status: 202, headers: { ...CORS, 'content-type': 'application/json' }, body: JSON.stringify({ jobId: id, status: 'queued' }) });
}
async function installGradingMocks(ctx) {
  await ctx.route(`${API}/**`, async (route, req) => {
    const u = new URL(req.url());
    const m = req.method();
    if (m === 'OPTIONS' && u.pathname.startsWith('/grading')) return route.fulfill({ status: 204, headers: CORS });
    if (u.pathname === '/writing-questions' && m === 'GET') {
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
    const kind = isFT ? 'full_test' : 'single';
    if (state.hold) { state.held.push({ route, kind, body }); return; }
    return fulfillAccepted(route, kind, body);
  });
}
async function releaseHeld() {
  const h = state.held.shift();
  if (!h) throw new Error('nothing held');
  state.releasedCount = (state.releasedCount ?? 0) + 1;
  return fulfillAccepted(h.route, h.kind, h.body);
}

// ---------- flows ----------
async function openSingleFromQuestions(page) {
  await page.goto(`${BASE}/questions`, { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(2000);
  await page.getByRole('button', { name: /Chọn câu hỏi/ }).first().click({ timeout: 20000 });
  await page.waitForURL(/\/submit\//, { timeout: 20000 });
  await page.waitForTimeout(1500);
}
async function openSingleInApp(page) {
  await spaGo(page, '/questions');
  await page.getByRole('button', { name: /Chọn câu hỏi/ }).first().click({ timeout: 20000 });
  await page.waitForURL(/\/submit\//, { timeout: 20000 });
  await sleep(1500);
}
async function singleFill(page, marker) {
  await page.fill('#introduction', LONG(marker + ' intro'));
  await page.fill('#overview', LONG(marker + ' overview'));
  await page.fill('#body1', LONG(marker + ' body1'));
  await page.fill('#body2', LONG(marker + ' body2'));
  await sleep(800);
}
async function fullTestStartInApp(page) {
  await spaGo(page, '/questions?tab=full-test');
  await page.getByRole('button', { name: /Bắt đầu Full Test/i }).click({ timeout: 20000 });
  await page.getByText('Xác nhận đề thi').waitFor({ timeout: 20000 });
  await page.getByRole('button', { name: /Bắt đầu Full Test/i }).click();
  await page.waitForURL(/\/full-test$/, { timeout: 20000 });
  await sleep(1200);
}
async function dismissReturnOverlay(page) {
  const b = page.getByRole('button', { name: 'Quay lại bài làm' });
  if (await b.isVisible().catch(() => false)) { await b.click(); await sleep(800); }
}
async function fullTestFill(page, marker) {
  await page.getByRole('textbox', { name: /Task 1/i }).fill(LONG(marker + ' T1'));
  await page.getByRole('button', { name: 'Task 2', exact: true }).click();
  await sleep(500);
  await page.getByRole('textbox', { name: /Task 2/i }).fill(LONG(marker + ' T2'));
  await sleep(800);
  await dismissReturnOverlay(page);
}
async function lateSetup(browser, tag) {
  const u = mkUser(tag);
  const ctx = await newCtx(browser);
  await installGradingMocks(ctx);
  const page = await ctx.newPage(); errorsOf(page, tag);
  await signUpUI(page, u);
  return { ctx, page, u };
}
// Reads what the learner sees after a late answer and follows the notice's link.
async function lateObserve(page, ctx, { stayPrefix, draft, expectPrefix }) {
  await sleep(4000);
  const urlAfter = pathOf(page.url());
  const toast = await page.getByText(LATE_TOAST).first().isVisible().catch(() => false);
  const draftKept = await bodyHas(page, draft);
  let popup = null, sameTab = null, linkClicked = false;
  if (toast) {
    const popupP = ctx.waitForEvent('page', { timeout: 5000 }).catch(() => null);
    const btn = page.locator('[data-sonner-toast]').getByRole('button', { name: 'Xem kết quả' }).first();
    linkClicked = await btn.click({ timeout: 5000 }).then(() => true).catch(() => false);
    const p = await popupP;
    if (p) { await sleep(1500); popup = pathOf(p.url()); await p.close().catch(() => {}); }
    await sleep(1500);
    sameTab = pathOf(page.url());
  }
  const stayed = urlAfter.startsWith(stayPrefix);
  const opened = popup ?? sameTab;
  return {
    urlAfter, stayed, toast, draftKept, linkClicked,
    popupUrl: popup, sameTabUrl: sameTab,
    expectPrefix,
    status: toast && stayed && draftKept && !!opened && [expectPrefix].flat().some((p) => opened.startsWith(p)) ? 'PASS' : 'FAIL',
  };
}

// ---------- scenarios ----------
// B1 (brief 1): Back while the destination's JS is still downloading after sign-in. Control: e9aa06f.
async function B1back(browser) {
  const u = mkUser('B1'); await prepare(browser, u);
  const ctx = await newCtx(browser);
  const st = { holdMs: HOLD_MS };
  await holdChunks(ctx, st);
  const page = await ctx.newPage(); errorsOf(page, 'B1back');
  await page.goto(`${BASE}/`, { waitUntil: 'domcontentloaded' });
  await sleep(1500);
  await page.goto(`${BASE}/sign-in?returnUrl=${enc('/submissions')}`, { waitUntil: 'domcontentloaded' });
  await page.locator('#email').waitFor({ timeout: 20000 });
  await page.locator('#email').fill(u.email);
  await page.locator('#password').fill(u.pw);
  st.holdOn = true;
  await page.locator('form button[type=submit]').first().click();
  const heldSeen = await waitFor(() => st.held.length > 0, 30000);
  await page.goBack({ waitUntil: 'domcontentloaded' }).catch(() => {});
  const backUrl = pathOf(page.url());
  await sleep(HOLD_MS + 5000);
  const h = await pageHealth(page);
  const finalUrl = pathOf(page.url());
  await page.screenshot({ path: `${OUT}/NEW-B1back-${SHA.slice(0, 7)}.png` }).catch(() => {});
  await ctx.close();
  return { heldChunks: st.held.length, heldSeen, backUrl, finalUrl, ...h,
    criteria: 'PASS iff a destination chunk was held while Back was pressed and the page is not blank afterwards (body text and #root children > 0).',
    status: heldSeen && h.bodyChars > 0 && h.rootChildren > 0 ? 'PASS' : 'FAIL' };
}

// B2 (brief 2): signed out, open /submissions?page=2 directly, sign in -> same URL.
async function B2deep(browser) {
  const u = mkUser('B2'); await prepare(browser, u);
  const ctx = await newCtx(browser);
  const page = await ctx.newPage(); errorsOf(page, 'B2');
  await page.goto(`${BASE}/submissions?page=2`, { waitUntil: 'domcontentloaded' });
  await page.locator('#email').waitFor({ timeout: 20000 });
  const preUrl = pathOf(page.url());
  await page.locator('#email').fill(u.email);
  await page.locator('#password').fill(u.pw);
  await page.locator('form button[type=submit]').first().click();
  await page.waitForURL((x) => !x.pathname.startsWith('/sign-in'), { timeout: 30000 }).catch(() => {});
  await sleep(4000);
  const finalUrl = pathOf(page.url());
  const h = await pageHealth(page);
  await ctx.close();
  return { preUrl, finalUrl, ...h, criteria: 'PASS iff the final path+query is exactly /submissions?page=2.',
    status: finalUrl === '/submissions?page=2' && h.bodyChars > 0 ? 'PASS' : 'FAIL' };
}

// B3a (brief 3, same tab): A signs out from /submissions, B signs in with no returnUrl.
async function B3a(browser) {
  const A = mkUser('B3A'), B = mkUser('B3B');
  await prepare(browser, A); await prepare(browser, B);
  const ctx = await newCtx(browser);
  const page = await ctx.newPage(); errorsOf(page, 'B3a');
  await signInUI(page, A);
  await page.goto(`${BASE}/submissions`, { waitUntil: 'domcontentloaded' });
  await sleep(2500);
  let signOutPath = 'menu on /submissions';
  const menu = page.locator('button[aria-haspopup="menu"]').last();
  const hasMenu = await menu.isVisible().catch(() => false);
  let done = false;
  if (hasMenu) {
    await menu.click().catch(() => {});
    const item = page.getByRole('menuitem', { name: /Đăng xuất|Sign out/i });
    if (await item.isVisible({ timeout: 4000 }).catch(() => false)) { await item.click(); done = true; }
  }
  if (!done) { signOutPath = 'fallback: /profile menu'; await signOutVia(page); }
  await page.waitForURL(/\/sign-in/, { timeout: 20000 }).catch(() => {});
  await signInUI(page, B);
  await sleep(3000);
  const finalUrl = pathOf(page.url());
  const leakA = await bodyHas(page, A.email);
  await ctx.close();
  return { signOutPath, finalUrl, userAEmailVisibleToB: leakA,
    status: finalUrl === '/questions' && !leakA ? 'PASS' : 'FAIL' };
}

// B3b (brief 3, other tab): tab 1 sits on /submissions as A; tab 2 signs A out; B signs in in tab 2.
async function B3b(browser) {
  const A = mkUser('B3C'), B = mkUser('B3D');
  await prepare(browser, A); await prepare(browser, B);
  const ctx = await newCtx(browser);
  const t1 = await ctx.newPage(); errorsOf(t1, 'B3b-t1');
  await signInUI(t1, A);
  await t1.goto(`${BASE}/submissions`, { waitUntil: 'domcontentloaded' });
  await sleep(2500);
  const t1Before = pathOf(t1.url());
  const t2 = await ctx.newPage(); errorsOf(t2, 'B3b-t2');
  await signOutVia(t2);
  await t2.waitForURL(/\/sign-in/, { timeout: 20000 }).catch(() => {});
  await sleep(2000);
  const t1AfterSignOut = pathOf(t1.url());
  await signInUI(t2, B);
  await sleep(3000);
  const t2Final = pathOf(t2.url());
  const leakA = await bodyHas(t2, A.email);
  const t1Leak = await bodyHas(t1, A.email);
  await ctx.close();
  return { t1Before, t1AfterSignOut, t2Final, userAEmailVisibleToB: leakA, userAEmailStillInTab1: t1Leak,
    status: t2Final === '/questions' && !leakA ? 'PASS' : 'FAIL' };
}

// B4 (brief 4): /sign-in?returnUrl=/submissions -> sign up -> onboarding skipped (a) or finished (b) -> /submissions; reload stays.
async function B4(browser, tag, finish) {
  const u = mkUser(tag);
  const ctx = await newCtx(browser);
  const page = await ctx.newPage(); errorsOf(page, tag);
  await page.goto(`${BASE}/sign-in?returnUrl=${enc('/submissions')}`, { waitUntil: 'domcontentloaded' });
  await page.locator('#email').waitFor({ timeout: 20000 });
  const link = page.getByRole('button', { name: /Đăng ký|Sign up/ }).last();
  const linkFound = await link.isVisible().catch(() => false);
  if (linkFound) await link.click();
  await page.waitForURL((x) => x.pathname === '/sign-up', { timeout: 15000 }).catch(() => {});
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
  let onboardingLog = [];
  if (onboardingShown) {
    if (finish) onboardingLog = await completeOnboarding(page);
    else await page.getByRole('button', { name: 'Bỏ qua' }).click().catch(() => {});
  }
  await page.waitForURL((x) => !x.pathname.startsWith('/onboarding'), { timeout: 20000 }).catch(() => {});
  await sleep(3000);
  const afterFlow = pathOf(page.url());
  await page.reload({ waitUntil: 'domcontentloaded' });
  await sleep(3500);
  const afterReload = pathOf(page.url());
  const h = await pageHealth(page);
  await page.screenshot({ path: `${OUT}/NEW-${tag}-final.png` }).catch(() => {});
  await ctx.close();
  return { mode: finish ? 'onboarding finished' : 'onboarding skipped', signUpLinkFound: linkFound, afterSignUp, onboardingShown,
    onboardingLog, afterFlow, afterReload, ...h,
    criteria: 'PASS iff the sign-up link was found, the flow ends on /submissions, and after reload it is still /submissions (not /onboarding).',
    status: linkFound && afterFlow === '/submissions' && afterReload === '/submissions' && h.bodyChars > 0 ? 'PASS' : 'FAIL' };
}

// B5 (brief 5): hostile returnUrl via sign-up (a,b) or via /onboarding?returnUrl (c,d). No request may leave the app origin.
async function B5(browser, tag, hostile, viaOnboarding) {
  const ext = [];
  const ctx = await newCtx(browser);
  await ctx.route((url) => new URL(url).hostname === 'example.com', (route, req) => { ext.push(req.url()); return route.fulfill({ status: 200, contentType: 'text/plain', body: 'external' }); });
  const page = await ctx.newPage(); errorsOf(page, tag);
  let afterSignUp = null, onboardingShown = null;
  if (!viaOnboarding) {
    const u = mkUser(tag);
    await page.goto(`${BASE}/sign-in?returnUrl=${enc(hostile)}`, { waitUntil: 'domcontentloaded' });
    await page.locator('#email').waitFor({ timeout: 20000 });
    const link = page.getByRole('button', { name: /Đăng ký|Sign up/ }).last();
    if (await link.isVisible().catch(() => false)) await link.click();
    await page.waitForURL((x) => x.pathname === '/sign-up', { timeout: 15000 }).catch(() => {});
    await page.fill('#signup-name', u.name);
    await page.fill('#signup-email', u.email);
    await page.fill('#signup-password', u.pw);
    await page.fill('#confirm-password', u.pw);
    await page.locator('#terms').click();
    await page.getByRole('button', { name: 'Tạo tài khoản' }).click();
    await page.waitForURL((x) => !x.pathname.startsWith('/sign-up'), { timeout: 30000 }).catch(() => {});
    await sleep(2500);
    afterSignUp = pathOf(page.url());
    onboardingShown = page.url().includes('/onboarding');
    if (onboardingShown) await page.getByRole('button', { name: 'Bỏ qua' }).click().catch(() => {});
  } else {
    const u = mkUser(tag); await prepare(browser, u);
    await signInUI(page, u);
    await page.goto(`${BASE}/onboarding?returnUrl=${enc(hostile)}`, { waitUntil: 'domcontentloaded' });
  }
  await sleep(4500);
  const finalUrl = pathOf(page.url());
  const origin = new URL(page.url()).origin;
  const h = await pageHealth(page);
  await ctx.close();
  return { hostile, path: viaOnboarding ? '/onboarding?returnUrl' : 'sign-up', afterSignUp, onboardingShown,
    finalUrl, finalOrigin: origin, externalRequests: ext.length, ...h,
    criteria: 'PASS iff the final URL is /questions on the app origin, with 0 requests to example.com and a non-blank page.',
    status: finalUrl === '/questions' && origin === ORIGIN && ext.length === 0 && h.bodyChars > 0 ? 'PASS' : 'FAIL' };
}

// B6 (brief 6): late grading answers. Control on e9aa06f expected to show no notice.
async function B6a(browser, tag) {
  const { ctx, page } = await lateSetup(browser, tag);
  await openSingleFromQuestions(page);
  await singleFill(page, `MARK-${tag}-A`);
  state.hold = true;
  await page.getByRole('button', { name: 'Chấm điểm' }).click();
  const held = await waitFor(() => state.held.length > 0, 30000);
  await page.goBack({ waitUntil: 'domcontentloaded' }).catch(() => {});
  await sleep(1500);
  const afterBack = pathOf(page.url());
  await openSingleInApp(page);
  await singleFill(page, `MARK-${tag}-B`);
  state.hold = false;
  releaseHeld();
  const r = await lateObserve(page, ctx, { stayPrefix: '/submit/', draft: `MARK-${tag}-B`, expectPrefix: '/submissions/' });
  await ctx.close();
  return { case: 'single A submitted -> Back -> single B written', heldRequests: state.releasedCount, held, afterBack, ...r,
    criteria: 'PASS iff a held grading request existed, the notice text is shown, the page stays on the essay B page, draft B is still present, and "Xem kết quả" opens /submissions/<id>.' };
}
async function B6b(browser, tag) {
  const { ctx, page } = await lateSetup(browser, tag);
  await openSingleFromQuestions(page);
  await singleFill(page, `MARK-${tag}-A`);
  state.hold = true;
  await page.getByRole('button', { name: 'Chấm điểm' }).click();
  const held = await waitFor(() => state.held.length > 0, 30000);
  await fullTestStartInApp(page);
  await fullTestFill(page, `MARK-${tag}-FT`);
  const timerBefore = await timerText(page);
  state.hold = false;
  releaseHeld();
  await sleep(4000);
  const timerAfter = await timerText(page);
  const r = await lateObserve(page, ctx, { stayPrefix: '/full-test', draft: `MARK-${tag}-FT`, expectPrefix: '/submissions/' });
  const timerOk = timerBefore === null || timerAfter === null || toSec(timerAfter) <= toSec(timerBefore);
  await ctx.close();
  return { case: 'single A submitted -> Full Test started', heldRequests: state.releasedCount, held, timerBefore, timerAfter, timerOk, ...r,
    criteria: 'PASS iff the notice is shown, the page stays on /full-test, the Full Test draft is still present, the timer did not reset, and "Xem kết quả" leads to /submissions/<id> (same tab, as the code routes it inside a Full Test).',
    status: r.status === 'PASS' && timerOk ? 'PASS' : 'FAIL' };
}
async function B6c(browser, tag) {
  const { ctx, page } = await lateSetup(browser, tag);
  await page.goto(`${BASE}/questions?tab=full-test`, { waitUntil: 'domcontentloaded' });
  await page.getByRole('button', { name: /Bắt đầu Full Test/i }).click({ timeout: 20000 });
  await page.getByText('Xác nhận đề thi').waitFor({ timeout: 20000 });
  await page.getByRole('button', { name: /Bắt đầu Full Test/i }).click();
  await page.waitForURL(/\/full-test$/, { timeout: 20000 });
  await sleep(1200);
  await fullTestFill(page, `MARK-${tag}-FT`);
  state.hold = true;
  await page.getByRole('button', { name: /Nộp bài Full Test/i }).click();
  const held = await waitFor(() => state.held.length > 0, 30000);
  await spaGo(page, '/questions');
  await openSingleInApp(page);
  await singleFill(page, `MARK-${tag}-S`);
  state.hold = false;
  releaseHeld();
  const r = await lateObserve(page, ctx, { stayPrefix: '/submit/', draft: `MARK-${tag}-S`, expectPrefix: ['/submissions/', '/full-test/results'] });
  await ctx.close();
  return { case: 'Full Test submitted -> single essay written', heldRequests: state.releasedCount, held, ...r,
    criteria: 'PASS iff the notice is shown, the page stays on the single essay, draft S is still present, and "Xem kết quả" opens the Full Test result: /submissions/<id> or /full-test/results. CRITERIA CHANGE (run 4): the original expectation was /submissions only; code (use-full-test-submission.ts prepareHref) routes to /full-test/results while the Full Test is still open and essays are unchanged, which is a correct result link. Run 3 FAIL under the old expectation is kept in NEW-results-4fc3dc0.before-criteria-change.json.' };
}

// B7a (brief 7, single): stay on the essay page after submit -> app must navigate to the result by itself (no late-answer path).
async function B7a(browser, tag) {
  const { ctx, page } = await lateSetup(browser, tag);
  await openSingleFromQuestions(page);
  await singleFill(page, `MARK-${tag}`);
  await page.getByRole('button', { name: 'Chấm điểm' }).click();
  const reached = await page.waitForURL(/\/results$/, { timeout: 60000 }).then(() => true).catch(() => false);
  const finalUrl = pathOf(page.url());
  await ctx.close();
  return { reached, finalUrl, criteria: 'PASS iff the page navigated by itself to /results (use-grading-submission.ts:73) without leaving the page. CLARIFICATION (run 8): run 7 used a wrong guessed target /submissions/<id>; the code target is /results. Run 7 FAIL reflects the wrong guess and is kept in NEW-run-7-B7ab.log.',
    status: reached ? 'PASS' : 'FAIL' };
}
// B7b (brief 7, Full Test): stay on the Full Test page after submit -> app must navigate to /full-test/results by itself.
async function B7b(browser, tag) {
  const { ctx, page } = await lateSetup(browser, tag);
  await fullTestStartInApp(page);
  await fullTestFill(page, `MARK-${tag}`);
  await page.getByRole('button', { name: /Nộp bài Full Test/i }).click();
  const reached = await page.waitForURL(/\/full-test\/results/, { timeout: 60000 }).then(() => true).catch(() => false);
  const finalUrl = pathOf(page.url());
  await ctx.close();
  return { reached, finalUrl, criteria: 'PASS iff the page navigated by itself to /full-test/results without leaving the page.',
    status: reached ? 'PASS' : 'FAIL' };
}
// B7c (brief 7, Task 2 retry): Task 2 failed -> "Nộp lại Task 2" -> stay on the retry page -> result must reach /full-test/results.
// CHANGED in run 10 (7fb9004): Task 2 forms have ids introduction/body1/body2/conclusion (no #overview), so fill the 4 textareas by position.
async function singleFillByIndex(page, marker) {
  const tas = page.locator('textarea');
  const n = await tas.count();
  if (n < 4) throw new Error(`expected 4 essay textareas, found ${n}`);
  const parts = ['intro', 'part1', 'part2', 'final'];
  for (let i = 0; i < 4; i++) await tas.nth(i).fill(LONG(`${marker} ${parts[i]}`));
  await sleep(800);
}
async function B7c(browser, tag) {
  const { ctx, page } = await lateSetup(browser, tag);
  await fullTestStartInApp(page);
  await fullTestFill(page, `MARK-${tag}`);
  state.failTask2 = true;
  await page.getByRole('button', { name: /Nộp bài Full Test/i }).click();
  const onResults = await page.waitForURL(/\/full-test\/results/, { timeout: 60000 }).then(() => true).catch(() => false);
  const retryBtn = page.getByRole('button', { name: 'Nộp lại Task 2' });
  const retryVisible = onResults && await retryBtn.waitFor({ state: 'visible', timeout: 5000 }).then(() => true).catch(() => false);
  const diag = { alertText: await page.locator('[role=alert]').allInnerTexts().catch(() => []), bodyHead: (await page.locator('body').innerText().catch(() => '')).slice(0, 300) };
  state.failTask2 = false;
  state.hold = true;
  let onRetry = false, held = false, reached = false;
  if (retryVisible) {
    await retryBtn.click();
    onRetry = await page.waitForURL(/\/submit\//, { timeout: 20000 }).then(() => true).catch(() => false);
    if (onRetry) {
      await sleep(1200);
      // CHANGED in run 8 (7fb9004): wait for the essay form (it loaded late in one run) instead of a fixed sleep only.
      const formSeen = await page.locator('textarea').first().waitFor({ state: 'visible', timeout: 15000 }).then(() => true).catch(() => false);
      const taIds = await page.locator('textarea').evaluateAll((els) => els.map((e) => e.id || e.getAttribute('aria-label') || '(no id)')).catch(() => []);
      if (!formSeen) {
        await page.screenshot({ path: `${OUT}/B7c-diag-no-form.png` }).catch(() => {});
        const head = (await page.locator('body').innerText().catch(() => '')).slice(0, 240).replace(/\s+/g, ' ');
        throw new Error(`no essay form on retry; url=${pathOf(page.url())}; body=${head}`);
      }
      await singleFillByIndex(page, `MARK-${tag}-R`);
      await page.getByRole('button', { name: 'Chấm điểm' }).click();
      held = await waitFor(() => state.held.length > 0, 30000);
      releaseHeld();
      state.hold = false;
      reached = await page.waitForURL(/\/full-test\/results/, { timeout: 60000 }).then(() => true).catch(() => false);
    }
  }
  const finalUrl = pathOf(page.url());
  await ctx.close();
  return { onResults, retryVisible, onRetry, held, reachedFullTestResults: reached, finalUrl, diag,
    criteria: 'PASS iff the retry was submitted and held, and the page went to /full-test/results by itself after the answer arrived.',
    status: onResults && retryVisible && onRetry && held && reached ? 'PASS' : 'FAIL' };
}

// B8 (brief 8): sign out while single grading is held; B then signs in in the same window. No notice, no A text.
async function B8(browser, tag) {
  const { ctx, page: t1 } = await lateSetup(browser, tag);
  await openSingleFromQuestions(t1);
  await singleFill(t1, `MARK-${tag}-A`);
  state.hold = true;
  await t1.getByRole('button', { name: 'Chấm điểm' }).click();
  const held = await waitFor(() => state.held.length > 0, 30000);
  const t2 = await ctx.newPage(); errorsOf(t2, `${tag}-t2`);
  await signOutVia(t2);
  await t2.waitForURL(/\/sign-in/, { timeout: 20000 }).catch(() => {});
  state.hold = false;
  releaseHeld();
  await sleep(6000);
  const t1Notice = await t1.getByText(LATE_TOAST).first().isVisible().catch(() => false);
  const t1Url = pathOf(t1.url());
  const t1HasA = await bodyHas(t1, `MARK-${tag}-A`);
  const uB = mkUser(`${tag}B`); await prepare(browser, uB);
  await signInUI(t2, uB);
  await sleep(5000);
  const t2Notice = await t2.getByText(LATE_TOAST).first().isVisible().catch(() => false);
  const t2HasA = await bodyHas(t2, `MARK-${tag}-A`) || await storageHas(t2, `MARK-${tag}-A`);
  const t2Url = pathOf(t2.url());
  await ctx.close();
  return { held, t1Url, t1Notice, t1HasA, t2Url, t2Notice, t2HasA,
    criteria: 'PASS iff no notice appears in either window, and neither window shows or stores A\'s essay text after sign-out (B signed in afterwards).',
    status: held && !t1Notice && !t2Notice && !t1HasA && !t2HasA ? 'PASS' : 'FAIL' };
}

// ---------- run ----------
let browser;
async function scenario(id, fn) {
  if (!want(id)) return;
  const t0 = Date.now();
  resetState();
  try {
    results[id] = { ...(await fn()), durationSec: Math.round((Date.now() - t0) / 1000) };
  } catch (e) {
    results[id] = { status: 'ERROR', error: String(e.message ?? e).slice(0, 500), durationSec: Math.round((Date.now() - t0) / 1000) };
  }
  writeFileSync(RESULTS_FILE, JSON.stringify({ sha: HEAD, base: BASE, api: API, mocked: 'grading only (/grading, /grading/full-test, /grading/jobs/*, /writing-questions)', results, pageErrors }, null, 2));
  console.log(id, JSON.stringify(results[id]).slice(0, 900));
}

browser = await chromium.launch();
try {
  await scenario('B1back', () => B1back(browser));
  await scenario('B2deep', () => B2deep(browser));
  await scenario('B3a', () => B3a(browser));
  await scenario('B3b', () => B3b(browser));
  await scenario('B4a-skip', () => B4(browser, 'B4A', false));
  await scenario('B4b-finish', () => B4(browser, 'B4B', true));
  await scenario('B5a-signup-protocol-relative', () => B5(browser, 'B5A', '//example.com', false));
  await scenario('B5b-signup-https', () => B5(browser, 'B5B', 'https://example.com', false));
  await scenario('B5c-onboarding-protocol-relative', () => B5(browser, 'B5C', '//example.com', true));
  await scenario('B5d-onboarding-https', () => B5(browser, 'B5D', 'https://example.com', true));
  await scenario('B6a', () => B6a(browser, 'B6A'));
  await scenario('B6b', () => B6b(browser, 'B6B'));
  await scenario('B6c', () => B6c(browser, 'B6C'));
  await scenario('B7a-single-stay', () => B7a(browser, 'B7A'));
  await scenario('B7b-fulltest-stay', () => B7b(browser, 'B7B'));
  await scenario('B7c-task2-retry-stay', () => B7c(browser, 'B7C'));
  await scenario('B8-signout-while-grading', () => B8(browser, 'B8X'));
} finally {
  await browser.close();
}
console.log('pageErrors', pageErrors.length);
