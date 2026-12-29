// QA-7FB: brief for PR #318 (7fb9004). Derived from qa-b-new.mjs (same helpers and grading mock, plus band control and submit counters).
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
// CHANGED in run 16: a checkout made with git archive has no .git; it records its commit in .qa-archive-sha.
const HEAD = (() => { try { return execSync(`git -C ${REPO} rev-parse HEAD`, { stdio: ['ignore', 'pipe', 'ignore'] }).toString().trim(); } catch { return readFileSync(`${REPO}/.qa-archive-sha`, 'utf8').trim(); } })();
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
function resetState() { Object.assign(state, { hold: false, held: [], jobs: new Map(), polls: [], failTask2: false, releasedCount: 0, ftPosts: 0, singlePosts: 0, bands: [] }); }
function fulfillAccepted(route, kind, body, band = 7) {
  const n = ++state.seq;
  const id = `qa-job-${n}`;
  const result = kind === 'full_test'
    ? buildFullTest(body.essays)
    : { ...gradedEssay(body.essay, band), submissionId: `67100000000000000000${String(n).padStart(4, '0')}` };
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
    if (isFT) state.ftPosts += 1; else state.singlePosts += 1;
    const band = isFT ? undefined : (state.bands.shift() ?? 7);
    if (state.hold) { state.held.push({ route, kind, body, band }); return; }
    return fulfillAccepted(route, kind, body, band);
  });
}
async function releaseHeld() {
  const h = state.held.shift();
  if (!h) throw new Error('nothing held');
  state.releasedCount = (state.releasedCount ?? 0) + 1;
  return fulfillAccepted(h.route, h.kind, h.body, h.band);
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


// ---------- PR #318 (7fb9004) brief scenarios ----------
const SECRETS = [];
const clean = (s) => SECRETS.reduce((a, x) => a.split(x).join('<redacted>'), s);
const SHARE_TOKEN = `QA-SHARE-${ts.toString(36)}`; // a random code with no matching share row
const MK = `QA-MK-${ts.toString(36)}`;               // a random maintenance key (not the real one)
SECRETS.push(SHARE_TOKEN, MK);
const LEAK_HOSTS = /google-analytics|analytics\.google|googletagmanager|facebook|connect\.facebook|sentry/i;
const forms = (s) => { const e1 = encodeURIComponent(s); return [s, e1, encodeURIComponent(e1), s.toLowerCase()]; };
const LEAK_NEEDLES = [...forms(SHARE_TOKEN), ...forms(MK), ...forms(`/shared/${SHARE_TOKEN}`), ...forms(`maintenance_bypass=${MK}`)];
const PNG_B64 = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==';
const LATE_LINK = 'Xem kết quả';
// Lets the analytics/Pixel scripts load, blocks and records every request to their collect endpoints.
async function guardAnalytics(ctx) {
  const rec = [];
  ctx.on('request', (r) => {
    if (!LEAK_HOSTS.test(r.url())) return;
    let host = '', p = '';
    try { const x = new URL(r.url()); host = x.host; p = x.pathname; } catch {}
    rec.push({ host, path: p, url: r.url(), post: r.postData() || '', referer: r.headers()['referer'] || '' });
  });
  await ctx.route(LEAK_HOSTS, (route) => {
    if (/\/gtag\/js|fbevents\.js/.test(route.request().url())) return route.continue();
    return route.fulfill({ status: 204, body: '' });
  });
  return rec;
}
const leakHits = (rec) => rec.filter((x) => LEAK_NEEDLES.some((n) => x.url.includes(n) || x.post.includes(n) || x.referer.includes(n)));
const pageViewsOf = (rec) => rec
  .filter((x) => /\/g\/collect|\/collect/.test(x.path) && /(^|[?&])en=page_view(&|$)/.test(x.url + '&'))
  .map((x) => { try { const dl = new URL(new URLSearchParams(x.url.split('?')[1] || '').get('dl') || 'http://none'); return dl.pathname + dl.search; } catch { return null; } });

// B1: share code and maintenance key must not reach analytics, error reports, referrers or bodies.


const FREEZE_MS = Number(process.env.B1_FREEZE_MS || 12000);

// Enter a real page the way a learner does, from inside the app (no page.goto after sign-in).
async function enterRoute(page, route, marker) {
  if (route === '/full-test') {
    await fullTestStartInApp(page);
    await fullTestFill(page, marker);
  } else if (route === '/full-test/results') {
    await fullTestStartInApp(page);
    await fullTestFill(page, marker);
    await page.getByRole('button', { name: /Nộp bài Full Test/i }).click({ timeout: 20000 });
    await page.waitForURL(/\/full-test\/results/, { timeout: 30000 }).catch(() => {});
    await sleep(2000);
  } else if (route === '/submit/custom') {
    await spaGo(page, '/questions?tab=custom');
    await sleep(1500);
    await page.getByPlaceholder('Dán hoặc nhập câu hỏi IELTS vào đây…').fill(`${marker} custom prompt IELTS question`);
    await sleep(500);
    await page.locator('textarea').nth(1).fill(LONG(`${marker} essay`));
    await sleep(800);
    await page.getByRole('button', { name: 'Chấm bài', exact: true }).click({ timeout: 20000 });
    await page.waitForURL(/\/submit\/custom/, { timeout: 30000 }).catch(() => {});
    await sleep(2000);
  } else {
    throw new Error('unknown route ' + route);
  }
  const pathname = pathOf(page.url()).split('?')[0];
  const h = await pageHealth(page);
  const markerSeen = await bodyHas(page, marker);
  return { pathname, bodyChars: h.bodyChars, markerSeen, ok: pathname === route && h.bodyChars > 200 };
}

// B1 v2: tab A sits on a real page; tab A's main thread is frozen; tab B signs out and signs in
// (same or other account) via the UI; tab A must end on /questions, not blank, with no earlier person's name.
async function B1v2(browser, tag, route, mode) {
  const u1 = mkUser(`${tag}1`), u2 = mkUser(`${tag}2`);
  await prepare(browser, u1); await prepare(browser, u2);
  const ctx = await newCtx(browser);
  await installGradingMocks(ctx);
  const pageA = await ctx.newPage(); errorsOf(pageA, tag);
  await signInUI(pageA, u1);
  const marker = `MARK-${tag}`;
  const pre = await enterRoute(pageA, route, marker);
  if (!pre.ok) { await ctx.close(); return { route, mode, pre, status: 'INVALID', reason: 'tab A did not reach the target page' }; }
  let busyEndNode = null;
  await pageA.exposeFunction('qaBusyEnd', () => { busyEndNode = Date.now(); });
  const tFreeze = Date.now();
  await pageA.evaluate((ms) => { setTimeout(() => { const e = Date.now() + ms; while (Date.now() < e) { /* frozen */ } window.qaBusyEnd(); }, 0); }, FREEZE_MS);
  await sleep(300);
  const pageB = await ctx.newPage(); errorsOf(pageB, `${tag}B`);
  await pageB.goto(`${BASE}/questions`, { waitUntil: 'domcontentloaded' }).catch(() => {});
  await signOutVia(pageB);
  await pageB.waitForURL((x) => x.pathname.startsWith('/sign-in'), { timeout: 30000 }).catch(() => {});
  const tOut = Date.now();
  await signInUI(pageB, mode === 'same' ? u1 : u2);
  const tIn = Date.now();
  await sleep(FREEZE_MS + 6000);
  const timing = { freezeMs: FREEZE_MS, freezeStartToSignOutMs: tOut - tFreeze, freezeStartToSignInMs: tIn - tFreeze,
    tabAUnfrozenAfterMs: busyEndNode ? busyEndNode - tFreeze : null };
  const valid = timing.tabAUnfrozenAfterMs !== null && timing.tabAUnfrozenAfterMs > timing.freezeStartToSignInMs;
  const urlAfter = pathOf(pageA.url());
  const health = await pageHealth(pageA);
  const otherName = mode === 'other' ? await bodyHas(pageA, u1.name) : false;
  const pathname = urlAfter.split('?')[0];
  await ctx.close();
  let status;
  if (!valid) status = 'INVALID';
  else status = pathname === '/questions' && health.bodyChars > 0 && !otherName ? 'PASS' : 'FAIL';
  return { route, mode, pre, timing, before: pre.pathname, urlAfter, bodyChars: health.bodyChars, otherAccountNameVisible: otherName,
    status,
    criteria: 'INVALID unless tab A reached the route (path + >200 chars) and was unfrozen only after the tab-B sign-in. PASS iff tab A path is /questions, body > 0 chars, and (other account) the first account name is not shown.' };
}

// B2 v2: sign out only in tab B; tab A on a real page must end on /sign-in without returnUrl.
// Control: a revoked session (expiry-like, sign-out API call from tab A) on /full-test keeps returnUrl.
async function B2v2(browser, tag, route) {
  const u = mkUser(tag);
  await prepare(browser, u);
  const ctx = await newCtx(browser);
  await installGradingMocks(ctx);
  const t1 = await ctx.newPage(); errorsOf(t1, tag);
  await signInUI(t1, u);
  const pre = await enterRoute(t1, route, `MARK-${tag}`);
  if (!pre.ok) { await ctx.close(); return { route, pre, status: 'INVALID' }; }
  const t2 = await ctx.newPage(); errorsOf(t2, `${tag}B`);
  await t2.goto(`${BASE}/questions`, { waitUntil: 'domcontentloaded' }).catch(() => {});
  await signOutVia(t2);
  await t1.waitForURL((x) => x.pathname.startsWith('/sign-in'), { timeout: 30000 }).catch(() => {});
  await sleep(1500);
  const after = pathOf(t1.url());
  await ctx.close();
  return { route, pre: pre.pathname, after, hasReturnUrl: /returnUrl/.test(after), status: after.startsWith('/sign-in') && !/returnUrl/.test(after) ? 'PASS' : 'FAIL' };
}

async function B2rev(browser, tag) {
  const u = mkUser(tag);
  await prepare(browser, u);
  const ctx = await newCtx(browser);
  const t1 = await ctx.newPage(); errorsOf(t1, tag);
  await signInUI(t1, u);
  const pre = await enterRoute(t1, '/full-test', `MARK-${tag}`);
  if (!pre.ok) { await ctx.close(); return { pre, status: 'INVALID' }; }
  const tok = await t1.evaluate(() => localStorage.getItem('wb_auth_token'));
  const revoke = await t1.evaluate(async ({ api, tok }) => {
    const res = await fetch(`${api}/api/auth/sign-out`, { method: 'POST', credentials: 'include', headers: { authorization: `Bearer ${tok}`, 'content-type': 'application/json' }, body: '{}' });
    return res.status;
  }, { api: API, tok }).catch(() => 'err');
  await t1.reload({ waitUntil: 'domcontentloaded' }).catch(() => {});
  await t1.waitForURL((x) => x.pathname.startsWith('/sign-in'), { timeout: 30000 }).catch(() => {});
  await sleep(1000);
  const after = pathOf(t1.url());
  await ctx.close();
  return { pre: pre.pathname, revokeStatus: revoke, tokenFound: !!tok, after, hasReturnUrl: /returnUrl/.test(after), status: /returnUrl=/.test(after) ? 'PASS (control: returnUrl kept)' : 'FAIL' };
}


async function scenario(id, fn) {
  if (!want(id)) return;
  const t0 = Date.now();
  resetState();
  try {
    results[id] = { ...(await fn()), durationSec: Math.round((Date.now() - t0) / 1000) };
  } catch (e) {
    results[id] = { status: 'ERROR', error: String(e.message ?? e).slice(0, 500), durationSec: Math.round((Date.now() - t0) / 1000) };
  }
  writeFileSync(RESULTS_FILE, clean(JSON.stringify({ sha: HEAD, base: BASE, api: API, mocked: 'grading only (/grading, /grading/full-test, /grading/jobs/*, /writing-questions); analytics collect answered 204', results, pageErrors }, null, 2)));
  console.log(id, clean(JSON.stringify(results[id])).slice(0, 900));
}

const ROUTES_B1 = ['/full-test', '/full-test/results', '/submit/custom'];
const browser = await chromium.launch();
try {
  for (const route of ROUTES_B1) {
    for (const mode of ['same', 'other']) {
      const id = `B1v2-${route.replace(/\//g, '_')}-${mode}`;
      await scenario(id, () => B1v2(browser, `G${Math.random().toString(36).slice(2, 6)}`, route, mode));
    }
  }
  for (const route of ROUTES_B1) {
    await scenario(`B2v2-${route.replace(/\//g, '_')}`, () => B2v2(browser, `H${Math.random().toString(36).slice(2, 6)}`, route));
  }
  await scenario('B2v2-control-revoked-full-test', () => B2rev(browser, `R${Math.random().toString(36).slice(2, 6)}`));
} finally {
  await browser.close();
}
console.log('pageErrors', pageErrors.length);
