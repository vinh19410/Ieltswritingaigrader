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
async function B1(browser, tag) {
  const ctx = await newCtx(browser);
  const rec = await guardAnalytics(ctx);
  const page = await ctx.newPage(); errorsOf(page, tag);
  const steps = [];
  const go = async (name, url) => {
    await page.goto(url, { waitUntil: 'domcontentloaded' }).catch(() => {});
    await sleep(2500);
    steps.push({ name, path: pathOf(page.url()).replace(SHARE_TOKEN, '<SHARE>'), bodyChars: (await pageHealth(page)).bodyChars, requestsSoFar: rec.length });
  };
  await go('shared-anon', `${BASE}/shared/${SHARE_TOKEN}`);
  await go('sign-in-with-returnUrl', `${BASE}/sign-in?returnUrl=${enc('/shared/' + SHARE_TOKEN)}`);
  await go('sign-up-with-returnUrl', `${BASE}/sign-up?returnUrl=${enc('/shared/' + SHARE_TOKEN)}`);
  await go('sign-in-direct', `${BASE}/sign-in?returnUrl=%2Fshared%2F${SHARE_TOKEN}`);
  await go('shared-maintenance', `${BASE}/shared/${SHARE_TOKEN}?maintenance_bypass=${MK}`);
  await go('sign-in-maintenance', `${BASE}/sign-in?returnUrl=${enc('/shared/' + SHARE_TOKEN + '?maintenance_bypass=' + MK)}`);
  await sleep(1500);
  const hits = leakHits(rec);
  const pv = pageViewsOf(rec);
  const maskedSeen = pv.filter((p) => p && p.includes('/shared/:shareToken')).length;
  const pixelRequests = rec.filter((x) => /facebook/.test(x.host)).length;
  await ctx.close();
  return { steps, requestsToAnalyticsOrSentry: rec.length, leakingRequests: hits.map((h) => ({ host: h.host, path: h.path })), leakCount: hits.length,
    pageViewPaths: pv, maskedSharedPageViews: maskedSeen, facebookRequests: pixelRequests,
    note: 'gtag.js and fbevents.js were loaded from the network; collect requests were answered 204 and recorded. Share code is a random unmatched code, so the shared page shows not-found.',
    criteria: 'PASS iff leakCount = 0 (no request URL, body or referer contains the share code or the maintenance key, in plain or encoded form) and at least one page_view for the shared page was sent with the masked path /shared/:shareToken.',
    status: hits.length === 0 && maskedSeen > 0 ? 'PASS' : 'FAIL' };
}
// B1b: page_view per visit. Full page loads must each send one clean page_view (in order, no loss, no duplicate).
// SPA route changes are recorded too: index.html only sends page_view on them after a secret was seen, so 0 is the
// expected baseline there. Compare the SPA sequence with the 4fc3dc0 run.
async function B1b(browser, tag) {
  const { ctx, page } = await lateSetup(browser, tag);
  const rec = await guardAnalytics(ctx);
  const loads = ['/questions', '/submissions', '/questions?tab=full-test', '/profile', '/questions'];
  for (const v of loads) { await page.goto(`${BASE}${v}`, { waitUntil: 'domcontentloaded' }).catch(() => {}); await sleep(2500); }
  const mark = rec.length;
  const spaVisits = ['/submissions', '/questions', '/profile'];
  for (const v of spaVisits) { await spaGo(page, v); await sleep(1500); }
  await sleep(1000);
  const pvLoads = pageViewsOf(rec.slice(0, mark));
  const pvSpa = pageViewsOf(rec.slice(mark));
  await ctx.close();
  const expected = loads.map((v) => v.replace(/^\/\?/, '/'));
  return { loads, pageViewLoads: pvLoads, spaVisits, pageViewSpa: pvSpa, spaCollectRequests: rec.length - mark,
    criteria: 'PASS iff each of the 5 full page loads sends exactly one page_view, in order, with its own path (no loss, no duplicate). CLARIFICATION (run 2): the first load of /questions was redirected to /onboarding (new user who had not finished onboarding); that redirect page_view is app behaviour and is listed separately, not counted as a load. SPA counts are reported and compared with 4fc3dc0.',
    status: JSON.stringify(pvLoads.filter((x) => !x.startsWith('/onboarding'))) === JSON.stringify(loads) ? 'PASS' : 'FAIL' };
}
// B2a: Full Test submitted -> Back -> wait for the notice to close -> Forward -> results; no second submission.
async function B2a(browser, tag) {
  const { ctx, page } = await lateSetup(browser, tag);
  await fullTestStartInApp(page);
  await fullTestFill(page, `MARK-${tag}`);
  await page.getByRole('button', { name: /Nộp bài Full Test/i }).click();
  const onResults = await page.waitForURL(/\/full-test\/results/, { timeout: 60000 }).then(() => true).catch(() => false);
  await page.goBack({ waitUntil: 'domcontentloaded' }).catch(() => {});
  await sleep(1500);
  const afterBack = pathOf(page.url());
  const submitVisibleAfterBack = await page.getByRole('button', { name: /Nộp bài Full Test/i }).isVisible().catch(() => false);
  if (submitVisibleAfterBack) { await page.getByRole('button', { name: /Nộp bài Full Test/i }).click().catch(() => {}); await sleep(2000); }
  const postsAfterBackTry = state.ftPosts;
  await sleep(22000);
  await page.goForward({ waitUntil: 'domcontentloaded' }).catch(() => {});
  await sleep(2500);
  const afterForward = pathOf(page.url());
  const postsAfterForward = state.ftPosts;
  // a new Full Test from the results page
  await page.goto(`${BASE}/full-test/results`, { waitUntil: 'domcontentloaded' }).catch(() => {});
  await sleep(2000);
  const retryNew = page.getByRole('button', { name: 'Làm lại', exact: true }).first();
  let newEmpty = null, newSubmitted = false, postsAfterNew = null, newResultsReached = false;
  if (await retryNew.isVisible().catch(() => false)) {
    await retryNew.click();
    await page.waitForURL(/\/questions/, { timeout: 20000 }).catch(() => {});
    await page.getByRole('button', { name: /Bắt đầu Full Test/i }).click({ timeout: 20000 }).catch(() => {});
    await page.getByText('Xác nhận đề thi').waitFor({ timeout: 20000 }).catch(() => {});
    await page.getByRole('button', { name: /Bắt đầu Full Test/i }).click().catch(() => {});
    await page.waitForURL(/\/full-test$/, { timeout: 20000 }).catch(() => {});
    await sleep(1500);
    newEmpty = (await page.getByRole('textbox', { name: /Task 1/i }).inputValue().catch(() => 'x')) === '';
    await fullTestFill(page, `MARK-${tag}-NEW`);
    await page.getByRole('button', { name: /Nộp bài Full Test/i }).click();
    newResultsReached = await page.waitForURL(/\/full-test\/results/, { timeout: 60000 }).then(() => true).catch(() => false);
    postsAfterNew = state.ftPosts;
    newSubmitted = newResultsReached;
  }
  await ctx.close();
  return { onResults, afterBack, submitVisibleAfterBack, postsAfterBackTry, afterForward, postsAfterForward,
    newFullTestEmpty: newEmpty, newResultsReached, postsAfterNew,
    criteria: 'PASS iff the first submission reached results; Forward returns to /full-test/results; the submit count stays 1 after Back and Forward (no second submission from Back); and a new Full Test from results opens an empty essay and submits (count 2).',
    status: onResults && postsAfterBackTry === 1 && postsAfterForward === 1 && afterForward.startsWith('/full-test/results') && newEmpty === true && newSubmitted && postsAfterNew === 2 ? 'PASS' : 'FAIL' };
}
// B2c: Task 2 fails -> retry button is there -> reload keeps it -> retry runs and the result reaches results.
// CHANGED in run 10: Task 2 forms have ids introduction/body1/body2/conclusion (no #overview); retry pages are Task 2, so fill the 4 textareas by position.
async function singleFillByIndex(page, marker) {
  const tas = page.locator('textarea');
  const n = await tas.count();
  if (n < 4) throw new Error(`expected 4 essay textareas, found ${n}`);
  const parts = ['intro', 'part1', 'part2', 'final'];
  for (let i = 0; i < 4; i++) await tas.nth(i).fill(LONG(`${marker} ${parts[i]}`));
  await sleep(800);
}
async function B2c(browser, tag) {
  const { ctx, page } = await lateSetup(browser, tag);
  await fullTestStartInApp(page);
  await fullTestFill(page, `MARK-${tag}`);
  state.failTask2 = true;
  await page.getByRole('button', { name: /Nộp bài Full Test/i }).click();
  const onResults = await page.waitForURL(/\/full-test\/results/, { timeout: 60000 }).then(() => true).catch(() => false);
  state.failTask2 = false;
  const retryBtn = page.getByRole('button', { name: 'Nộp lại Task 2' });
  const retryBefore = await retryBtn.waitFor({ state: 'visible', timeout: 8000 }).then(() => true).catch(() => false);
  await page.reload({ waitUntil: 'domcontentloaded' });
  await sleep(2500);
  const retryAfterReload = await retryBtn.waitFor({ state: 'visible', timeout: 8000 }).then(() => true).catch(() => false);
  let retryDone = false;
  if (retryAfterReload) {
    await retryBtn.click();
    await page.waitForURL(/\/submit\//, { timeout: 20000 }).catch(() => {});
    await sleep(1200);
    await singleFillByIndex(page, `MARK-${tag}-R`);
    await page.getByRole('button', { name: 'Chấm điểm' }).click();
    retryDone = await page.waitForURL(/\/full-test\/results/, { timeout: 60000 }).then(() => true).catch(() => false);
  }
  const t2 = await page.locator('body').innerText().then((t) => (t.match(/Task 2\s+([0-9.]+|-)/) || [])[1] ?? null).catch(() => null);
  await ctx.close();
  return { onResults, retryBefore, retryAfterReload, retryDone, task2BandShown: t2, singlePosts: state.singlePosts,
    criteria: 'PASS iff the retry button is shown before and after a reload, the retry result returns to /full-test/results, and the Task 2 band is shown after it.',
    status: onResults && retryBefore && retryAfterReload && retryDone && t2 && t2 !== '-' ? 'PASS' : 'FAIL' };
}
// B3: Full Test submitted, user leaves, edits Task 1 before the result returns: the edit must not be overwritten.
// JSON paths (names only, never values) of string fields containing the marker, inside one localStorage key.
async function pathsWith(page, key, marker) {
  return page.evaluate(({ k, m }) => {
    const out = [];
    const walk = (v, p) => {
      if (typeof v === 'string') { if (v.includes(m)) out.push(p); }
      else if (v && typeof v === 'object') for (const [kk, vv] of Object.entries(v)) walk(vv, p ? `${p}.${kk}` : kk);
    };
    try { walk(JSON.parse(localStorage.getItem(k) ?? 'null'), ''); } catch { out.push('<not-json>'); }
    return out;
  }, { k: key, m: marker }).catch(() => ['<eval-failed>']);
}
async function keysWith(page, marker) {
  return page.evaluate((m) => Object.keys(localStorage).filter((k) => String(localStorage.getItem(k) ?? '').includes(m)), marker).catch(() => ['<eval-failed>']);
}
async function B3(browser, tag) {
  const { ctx, page } = await lateSetup(browser, tag);
  await fullTestStartInApp(page);
  await fullTestFill(page, `MARK-${tag}-OLD`);
  state.hold = true;
  await page.getByRole('button', { name: /Nộp bài Full Test/i }).click();
  const held = await waitFor(() => state.held.length > 0, 30000);
  await spaGo(page, '/questions');
  await sleep(1500);
  await spaGo(page, '/full-test');
  await sleep(1500);
  const reopened = pathOf(page.url());
  await page.getByRole('textbox', { name: /Task 1/i }).fill(LONG(`MARK-${tag}-EDIT T1`));
  await sleep(1500);
  state.hold = false;
  releaseHeld();
  await sleep(6000);
  const urlAfter = pathOf(page.url());
  const editInStorage = await storageHas(page, `MARK-${tag}-EDIT`);
  const editInBody = await bodyHas(page, `MARK-${tag}-EDIT`);
  const oldInStorage = await storageHas(page, `MARK-${tag}-OLD`);
  const oldKeys = await keysWith(page, `MARK-${tag}-OLD`);
  const oldPaths = await pathsWith(page, 'wb_full_test_session', `MARK-${tag}-OLD`);
  const editPaths = await pathsWith(page, 'wb_full_test_session', `MARK-${tag}-EDIT`);
  const editKeys = await keysWith(page, `MARK-${tag}-EDIT`);
  const oldInBody = await bodyHas(page, `MARK-${tag}-OLD`);
  const toast = await page.getByText(LATE_TOAST).first().isVisible().catch(() => false);
  await ctx.close();
  return { held, reopened, urlAfter, toast, editInStorage, editInBody, oldInStorage, oldKeys, editKeys, oldPaths, editPaths, oldInBody,
    criteria: 'PASS iff the reopened test keeps the edited Task 1 text after the late result arrives, and the OLD Task 1 text is not in the open test. CHANGED in run 6: the old check looked for the OLD marker anywhere in wb_full_test_session, but the untouched Task 2 text (same marker) is legitimately there; the check now looks only at the task1EssayContent path.',
    status: held && reopened === '/full-test' && editInStorage && !oldPaths.includes('task1EssayContent') && editPaths.includes('task1EssayContent') ? 'PASS' : 'FAIL' };
}
// B4: Task 2 retried twice; the first (older) retry answers last; the saved result must be the newer one (8.0).
async function B4(browser, tag) {
  const { ctx, page } = await lateSetup(browser, tag);
  await fullTestStartInApp(page);
  await fullTestFill(page, `MARK-${tag}`);
  state.failTask2 = true;
  await page.getByRole('button', { name: /Nộp bài Full Test/i }).click();
  await page.waitForURL(/\/full-test\/results/, { timeout: 60000 }).catch(() => {});
  state.failTask2 = false;
  const retryBtn = page.getByRole('button', { name: 'Nộp lại Task 2' });
  await retryBtn.waitFor({ state: 'visible', timeout: 8000 }).catch(() => {});
  state.bands = [5.5, 8];
  state.hold = true;
  await retryBtn.click();
  await page.waitForURL(/\/submit\//, { timeout: 20000 }).catch(() => {});
  await sleep(1200);
  const r1Url = pathOf(page.url());
  if (!(await page.locator('textarea').first().waitFor({ state: 'visible', timeout: 15000 }).then(() => true).catch(() => false))) {
    await page.screenshot({ path: `${OUT}/B4-diag-R1.png` }).catch(() => {});
    throw new Error(`B4 diag: no essay form after retry 1; url=${r1Url}; retryBtnVisible=${await retryBtn.isVisible().catch(() => false)}`);
  }
  await singleFillByIndex(page, `MARK-${tag}-R1`);
  await page.getByRole('button', { name: 'Chấm điểm' }).click();
  const held1 = await waitFor(() => state.held.length > 0, 30000);
  await spaGo(page, '/full-test/results');
  await sleep(1500);
  state.hold = false;
  const retry2 = await retryBtn.waitFor({ state: 'visible', timeout: 8000 }).then(() => true).catch(() => false);
  await retryBtn.click();
  await page.waitForURL(/\/submit\//, { timeout: 20000 }).catch(() => {});
  await sleep(1200);
  await singleFillByIndex(page, `MARK-${tag}-R2`);
  await page.getByRole('button', { name: 'Chấm điểm' }).click();
  const retry2Done = await page.waitForURL(/\/full-test\/results/, { timeout: 60000 }).then(() => true).catch(() => false);
  await sleep(1500);
  const bandBeforeOld = await page.locator('body').innerText().then((t) => (t.match(/Task 2\s+([0-9.]+|-)/) || [])[1] ?? null).catch(() => null);
  releaseHeld();
  await sleep(6000);
  // CHANGED in run 6: the notice is checked and pressed BEFORE the reload (the old order reloaded first, so the toast was gone).
  const bandBeforeReload = await page.locator('body').innerText().then((t) => (t.match(/Task 2\s+([0-9.]+|-)/) || [])[1] ?? null).catch(() => null);
  const toast = await page.getByText(LATE_TOAST).first().isVisible().catch(() => false);
  let linkTarget = null;
  if (toast) {
    const popupP = ctx.waitForEvent('page', { timeout: 5000 }).catch(() => null);
    const clicked = await page.locator('[data-sonner-toast]').getByRole('button', { name: LATE_LINK }).first().click({ timeout: 5000 }).then(() => true).catch(() => false);
    const p = await popupP;
    if (p) { await sleep(1500); linkTarget = pathOf(p.url()); await p.close().catch(() => {}); }
    else if (clicked) { await sleep(1500); linkTarget = pathOf(page.url()); }
  }
  await page.goto(`${BASE}/full-test/results`, { waitUntil: 'domcontentloaded' }).catch(() => {});
  await sleep(2500);
  const bandAfterOld = await page.locator('body').innerText().then((t) => (t.match(/Task 2\s+([0-9.]+|-)/) || [])[1] ?? null).catch(() => null);
  await ctx.close();
  return { held1, retry2, retry2Done, bandBeforeOld, bandAfterOld, toast, linkTarget, singlePosts: state.singlePosts,
    criteria: 'PASS iff the saved Task 2 band after the older retry answers and a reload is 8 (the newer retry), not 5.5. The notice link must lead to a page showing that result (/full-test/results or /submissions/<id>).',
    criteria2: 'CHANGED in run 6: band is compared as a number (the page shows "8.0", not "8"); the notice must show and its link must lead to a result page.',
    status: held1 && retry2Done && Number(bandAfterOld) === 8 && toast && /^\/(submissions\/|full-test\/results)/.test(linkTarget ?? '') ? 'PASS' : 'FAIL' };
}
// B5: custom question tab with only a prompt or only a file; a late result link must not lose it.
async function B5(browser, tag, kind) {
  const { ctx, page } = await lateSetup(browser, tag);
  await openSingleFromQuestions(page);
  await singleFill(page, `MARK-${tag}-A`);
  state.hold = true;
  await page.getByRole('button', { name: 'Chấm điểm' }).click();
  const held = await waitFor(() => state.held.length > 0, 30000);
  await spaGo(page, '/questions?tab=custom');
  await sleep(1500);
  const PROMPT = `MARK-${tag}-PROMPT IELTS custom question for the draft check`;
  const fname = `qa-fixture-${tag}.png`;
  let uploadErr = null;
  if (kind === 'prompt') {
    await page.getByPlaceholder('Dán hoặc nhập câu hỏi IELTS vào đây…').fill(PROMPT);
  } else {
    writeFileSync(`${OUT}/${fname}`, Buffer.from(PNG_B64, 'base64'));
    await page.locator('input[type=file]').first().setInputFiles(`${OUT}/${fname}`).catch((e) => { uploadErr = String(e.message).slice(0, 160); });
    await sleep(2000);
  }
  await sleep(1000);
  const draftNow = kind === 'prompt'
    ? await page.getByPlaceholder('Dán hoặc nhập câu hỏi IELTS vào đây…').inputValue().then((v) => v.includes(`MARK-${tag}-PROMPT`)).catch(() => false)
    : await bodyHas(page, fname);
  state.hold = false;
  releaseHeld();
  await sleep(4000);
  const toast = await page.getByText(LATE_TOAST).first().isVisible().catch(() => false);
  let linkTarget = null;
  if (toast) {
    const popupP = ctx.waitForEvent('page', { timeout: 5000 }).catch(() => null);
    await page.locator('[data-sonner-toast]').getByRole('button', { name: LATE_LINK }).first().click({ timeout: 5000 }).catch(() => {});
    const p = await popupP;
    if (p) { await sleep(1500); linkTarget = pathOf(p.url()); await p.close().catch(() => {}); }
    await sleep(2000);
    linkTarget = linkTarget ?? pathOf(page.url());
  }
  const afterLinkUrl = pathOf(page.url());
  const draftAfterLink = kind === 'prompt'
    ? await page.getByPlaceholder('Dán hoặc nhập câu hỏi IELTS vào đây…').inputValue().then((v) => v.includes(`MARK-${tag}-PROMPT`)).catch(() => false)
    : await bodyHas(page, fname);
  // Same-tab link case only: history Back returns to the earlier page, so reopen the custom tab explicitly (informational).
  if (!afterLinkUrl.startsWith('/questions')) {
    await page.goBack({ waitUntil: 'domcontentloaded' }).catch(() => {});
    await sleep(2000);
    await spaGo(page, '/questions?tab=custom');
    await sleep(1500);
  }
  const backUrl = pathOf(page.url());
  const draftAfterBack = kind === 'prompt'
    ? await page.getByPlaceholder('Dán hoặc nhập câu hỏi IELTS vào đây…').inputValue().then((v) => v.includes(`MARK-${tag}-PROMPT`)).catch(() => false)
    : await bodyHas(page, fname);
  await ctx.close();
  return { held, kind, uploadErr, draftBeforeRelease: draftNow, toast, linkTarget, afterLinkUrl, draftAfterLink, backUrl, draftAfterBack,
    criteria: 'PASS iff the custom draft (prompt text, or the uploaded file name) is still there before the result arrives and right after the notice link is pressed (the learner stays on the custom tab when the link opens a new tab; CHANGED in run 4: the check moved from history Back, which left the custom tab and unmounted the draft, to the page right after the link), and the link leads to a result page. draftAfterBack is informational.',
    status: held && draftNow && toast && draftAfterLink && linkTarget && /^\/(submissions|full-test\/results|results)/.test(linkTarget) ? 'PASS' : 'FAIL' };
}
// B6: tab 1 on a route, tab 2 signs out -> tab 1 must go to /sign-in with no returnUrl.
// Controls: signed-out visitors and a revoked session keep the returnUrl.
async function B6(browser, tag) {
  const ROUTES = ['/submit/q-task1-housing-1918-2011', '/submit/custom', '/full-test', '/full-test/results', `/shared/${SHARE_TOKEN}`];
  const u = mkUser(tag);
  const rows = [];
  {
    const ctx0 = await newCtx(browser);
    const p0 = await ctx0.newPage(); await signUpUI(p0, u); await ctx0.close();
  }
  for (const r of ROUTES) {
    const ctx = await newCtx(browser);
    const t1 = await ctx.newPage(); errorsOf(t1, `${tag}t1`);
    await signInUI(t1, u);
    const t2 = await ctx.newPage(); errorsOf(t2, `${tag}t2`);
    await t1.goto(`${BASE}${r}`, { waitUntil: 'domcontentloaded' }).catch(() => {});
    await sleep(2500);
    await signOutVia(t2);
    await t1.waitForURL((x) => x.pathname.startsWith('/sign-in'), { timeout: 30000 }).catch(() => {});
    await sleep(1500);
    const after = pathOf(t1.url());
    rows.push({ route: r.replace(SHARE_TOKEN, '<SHARE>'), tab1After: after.replace(SHARE_TOKEN, '<SHARE>'), hasReturnUrl: /returnUrl/.test(after), ok: after.startsWith('/sign-in') && !/returnUrl/.test(after) });
    await ctx.close();
  }
  const controls = [];
  for (const r of ROUTES.slice(0, 3)) {
    const ctx = await newCtx(browser);
    const t = await ctx.newPage(); errorsOf(t, `${tag}ctl`);
    await t.goto(`${BASE}${r}`, { waitUntil: 'domcontentloaded' }).catch(() => {});
    await t.waitForURL((x) => x.pathname.startsWith('/sign-in'), { timeout: 30000 }).catch(() => {});
    await sleep(1000);
    const a = pathOf(t.url());
    controls.push({ kind: 'signed-out', route: r, after: a, hasReturnUrl: /returnUrl/.test(a) });
    await ctx.close();
  }
  {
    const ctx = await newCtx(browser);
    const t1 = await ctx.newPage(); errorsOf(t1, `${tag}rev`);
    await signInUI(t1, u);
    await t1.goto(`${BASE}/full-test`, { waitUntil: 'domcontentloaded' }).catch(() => {});
    await sleep(2000);
    const tok = await t1.evaluate(() => localStorage.getItem('wb_auth_token'));
    const revoke = await t1.evaluate(async ({ api, tok }) => {
      const res = await fetch(`${api}/api/auth/sign-out`, { method: 'POST', credentials: 'include', headers: { authorization: `Bearer ${tok}`, 'content-type': 'application/json' }, body: '{}' });
      return res.status;
    }, { api: API, tok }).catch(() => 'err');
    await t1.reload({ waitUntil: 'domcontentloaded' }).catch(() => {});
    await t1.waitForURL((x) => x.pathname.startsWith('/sign-in'), { timeout: 30000 }).catch(() => {});
    await sleep(1000);
    const a = pathOf(t1.url());
    controls.push({ kind: 'revoked-session', route: '/full-test', revokeStatus: revoke, after: a, hasReturnUrl: /returnUrl/.test(a), tokenFound: !!tok });
    await ctx.close();
  }
  const allRows = rows.every((x) => x.ok);
  const controlsOk = controls.every((c) => c.hasReturnUrl);
  return { rows, controls,
    criteria: 'PASS iff for every route tab 1 ends on /sign-in with no returnUrl after tab 2 signs out, AND the controls (signed-out visitor on 3 routes, and a session revoked through the API) end on /sign-in WITH returnUrl.',
    status: allRows && controlsOk ? 'PASS' : 'FAIL' };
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

const browser = await chromium.launch();
try {
  await scenario('B1-share-analytics-leak', () => B1(browser, 'B1S'));
  await scenario('B1b-pageview-per-visit', () => B1b(browser, 'B1P'));
  await scenario('B2a-fulltest-back-forward', () => B2a(browser, 'B2A'));
  await scenario('B2c-task2-fail-reload-retry', () => B2c(browser, 'B2C'));
  await scenario('B3-edit-while-grading', () => B3(browser, 'B3E'));
  await scenario('B4-task2-retry-order', () => B4(browser, 'B4R'));
  await scenario('B5a-custom-prompt-link', () => B5(browser, 'B5P', 'prompt'));
  await scenario('B5b-custom-file-link', () => B5(browser, 'B5F', 'file'));
  await scenario('B6-tabs-signout-returnurl', () => B6(browser, 'B6T'));
} finally {
  await browser.close();
}
console.log('pageErrors', pageErrors.length);
