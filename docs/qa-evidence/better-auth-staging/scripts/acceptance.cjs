'use strict';
// Better Auth Staging acceptance (items 12, 13, 14, 16, WebKit, QR).
// Usage: ACCOUNTS_FILE=<json> node acceptance.cjs <stage>
// Stages: s12 | s13 | s16 | webkit | qr
// Never prints passwords, tokens, reset links or nonces. URLs are redacted.
process.env.PLAYWRIGHT_BROWSERS_PATH ||= '/data/.cache/ms-playwright';
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { chromium, webkit } = require('/data/projects/wt-better-auth/node_modules/@playwright/test');

const EV = '/data/projects/qa-evidence/better-auth-staging';
const SECRET_DIR = '/data/projects/qa-secrets/better-auth-staging';
const WEB = 'https://writebuddy-staging.th-vinh102.workers.dev';
const API = 'https://writebuddy-api-worker-staging.th-vinh102.workers.dev';
const APIHOST = new URL(API).hostname;
const ACC = JSON.parse(fs.readFileSync(process.env.ACCOUNTS_FILE, 'utf8'));
const PROXY = process.env.HTTPS_PROXY || process.env.https_proxy;
const launchOpts = () => ({ headless: true, ...(PROXY ? { proxy: { server: PROXY } } : {}) });

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
function redact(u) {
  return String(u)
    .replace(/(\/reset-password\/)[^?#\s/]+/g, '$1<redacted>')
    .replace(/([?&#](?:token|ott|nonce|code)=)[^&#\s]+/gi, '$1<redacted>');
}
const interesting = (u) => u.startsWith(WEB) || u.startsWith(API) || /qr\.sepay\.vn|challenges\.cloudflare/.test(u);

function track(ctx, tag, log) {
  const t0 = Date.now();
  const rec = (o) => log.push({ t: Number(((Date.now() - t0) / 1000).toFixed(2)), tag, ...o });
  ctx.on('request', (r) => { if (interesting(r.url())) rec({ ev: 'request', m: r.method(), url: redact(r.url()), type: r.resourceType() }); });
  ctx.on('response', (r) => { if (interesting(r.url())) rec({ ev: 'response', status: r.status(), url: redact(r.url()) }); });
  ctx.on('requestfailed', (r) => { if (interesting(r.url())) rec({ ev: 'failed', url: redact(r.url()), err: r.failure() && r.failure().errorText }); });
  ctx.on('page', (p) => p.on('framenavigated', (f) => { if (f === p.mainFrame() && interesting(f.url())) rec({ ev: 'nav', url: redact(f.url()) }); }));
  return rec;
}

const hasToken = (page) => page.evaluate(() => !!localStorage.getItem('wb_auth_token')).catch(() => 'err');
const alerts = (page) => page.locator('[role="alert"]').allInnerTexts().catch(() => []);
const pathOf = (page) => { try { return new URL(page.url()).pathname; } catch { return 'n/a'; } };
const shot = (page, name) => page.screenshot({ path: path.join(EV, name) }).catch((e) => console.error('shot failed', name, e.message));
const save = (name, obj) => fs.writeFileSync(path.join(EV, name), JSON.stringify(obj, null, 2));

async function signIn(page, email, password, timeout = 30000) {
  await page.goto(WEB + '/sign-in', { waitUntil: 'domcontentloaded' });
  await page.locator('input[type="email"]').first().fill(email);
  await page.locator('input[type="password"]').first().fill(password);
  await page.locator('button[type="submit"]').first().click();
  const ok = await page.waitForURL((u) => !u.pathname.startsWith('/sign-in'), { timeout }).then(() => true, () => false);
  await sleep(1500);
  return { ok, path: pathOf(page), alerts: await alerts(page), token: await hasToken(page) };
}

async function s12(browser, out) {
  const A = ACC.accounts.userA;
  const log = [];
  const ctxA = await browser.newContext({ locale: 'vi-VN' }); track(ctxA, 'A', log);
  const pA = await ctxA.newPage();
  out.A_signin_before = await signIn(pA, A.email, A.password);

  const ctxB = await browser.newContext({ locale: 'vi-VN' }); track(ctxB, 'B', log);
  const pB = await ctxB.newPage();
  await pB.goto(WEB + '/forgot-password', { waitUntil: 'domcontentloaded' });
  await pB.locator('input[type="email"]').fill(A.email);
  let sent = false; let apiStatus = null; let attempts = 0;
  for (; attempts < 10 && !sent; attempts++) {
    const rp = pB.waitForResponse((r) => r.url().includes('/request-password-reset') && r.request().method() === 'POST', { timeout: 10000 }).catch(() => null);
    await pB.getByRole('button', { name: 'Gửi liên kết' }).click();
    const resp = await rp;
    if (resp) apiStatus = resp.status();
    sent = await pB.getByText('Kiểm tra email', { exact: true }).waitFor({ timeout: 8000 }).then(() => true, () => false);
    if (!sent && resp) break;
    if (!sent) await sleep(3000);
  }
  out.B_forgot = { attempts, api_status: apiStatus, neutral_screen_shown: sent, alerts: await alerts(pB) };
  await shot(pB, 'mục12-01-quen-mat-khau-trung-tinh.png');

  // Use reset link #1 once (links 2 and 3 are kept unused).
  await pB.goto(ACC.resetLinksForUserA[0], { waitUntil: 'domcontentloaded' }).catch((e) => { out.B_link_goto_error = e.message; });
  await pB.waitForURL((u) => u.pathname.startsWith('/reset-password'), { timeout: 30000 }).catch(() => {});
  await sleep(1000);
  out.B_link_landing = { path: pathOf(pB), reset_fields: await pB.locator('input[type="password"]').count() };

  const newPass = crypto.randomBytes(18).toString('base64url') + 'Aa1!';
  const secretPath = path.join(SECRET_DIR, 'userA-password-after-reset.txt');
  fs.writeFileSync(secretPath, newPass + '\n', { mode: 0o600 });
  fs.chmodSync(secretPath, 0o600);

  const rp2 = pB.waitForResponse((r) => r.url().includes('reset-password') && r.request().method() === 'POST', { timeout: 30000 }).catch(() => null);
  await pB.locator('input[type="password"]').nth(0).fill(newPass);
  await pB.locator('input[type="password"]').nth(1).fill(newPass);
  await pB.getByRole('button', { name: 'Lưu mật khẩu mới' }).click();
  const r2 = await rp2;
  await sleep(2000);
  out.B_reset_submit = { api_status: r2 ? r2.status() : null, path: pathOf(pB), alerts: await alerts(pB) };
  await shot(pB, 'mục12-02-dat-lai-mat-khau.png');

  // Old password must be refused (fresh context, no session).
  const ctxC = await browser.newContext({ locale: 'vi-VN' }); track(ctxC, 'C', log);
  const pC = await ctxC.newPage();
  out.C_old_password = await signIn(pC, A.email, A.password, 15000);
  await shot(pC, 'mục12-03-mat-khau-cu-bi-tu-choi.png');

  // New password must work (fresh context).
  const ctxN = await browser.newContext({ locale: 'vi-VN' }); track(ctxN, 'N', log);
  const pN = await ctxN.newPage();
  out.N_new_password = await signIn(pN, A.email, newPass);
  await shot(pN, 'mục12-04-mat-khau-moi-vao-duoc.png');

  // Reused link must be refused.
  const ctxR = await browser.newContext({ locale: 'vi-VN' }); track(ctxR, 'R', log);
  const pR = await ctxR.newPage();
  await pR.goto(ACC.resetLinksForUserA[0], { waitUntil: 'domcontentloaded' }).catch((e) => { out.R_goto_error = e.message; });
  await sleep(4000);
  out.R_reuse = { path: pathOf(pR), query_has_error: /error=/.test(pR.url()), reset_fields: await pR.locator('input[type="password"]').count(), alerts: await alerts(pR) };
  await shot(pR, 'mục12-05-link-da-dung-bi-tu-choi.png');

  // Item 14: tab A (token issued before reset) must be signed out.
  const signInNavs = [];
  pA.on('framenavigated', (f) => { if (f === pA.mainFrame() && f.url().includes('/sign-in')) signInNavs.push(Date.now()); });
  out.A_before_reload = { path: pathOf(pA), token: await hasToken(pA) };
  await pA.reload({ waitUntil: 'domcontentloaded' }).catch((e) => { out.A_reload_error = e.message; });
  const samples = [];
  for (let i = 1; i <= 12; i++) {
    await sleep(1000);
    samples.push({ s: i, path: pathOf(pA), token: await hasToken(pA) });
  }
  out.s14 = {
    sign_in_navigations: signInNavs.length,
    observed_seconds: samples.length,
    samples,
    token_removed: samples.at(-1).token === false,
    api_401_or_403_on_A: log.filter((e) => e.tag === 'A' && e.ev === 'response' && (e.status === 401 || e.status === 403)).length,
  };
  await shot(pA, 'mục14-01-tab-cu-sau-12s.png');

  save('mục12-14-dang-lai-mat-khau-va-tab-cu.json', { out, log });
  return out;
}

async function s13(browser, out) {
  const B = ACC.accounts.userB;
  const log = [];
  const ctx = await browser.newContext({ locale: 'vi-VN' }); track(ctx, 'E', log);
  const p = await ctx.newPage();
  out.signin = await signIn(p, B.email, B.password);
  await shot(p, 'mục13-01-dang-nhap-truoc-khi-chan.png');

  const pred = (u) => new URL(u).hostname === APIHOST;
  let aborted = 0;
  await ctx.route(pred, (route) => { aborted++; route.abort(); });
  await p.reload({ waitUntil: 'domcontentloaded' }).catch((e) => { out.blocked_reload_error = e.message; });
  const blocked = [];
  for (let i = 1; i <= 10; i++) { await sleep(1000); blocked.push({ s: i, path: pathOf(p), token: await hasToken(p) }); }
  out.blocked = { aborted_api_requests: aborted, samples: blocked, stayed_in_app: blocked.every((x) => !x.path.startsWith('/sign-in')), token_kept: blocked.every((x) => x.token === true), alerts: await alerts(p) };
  await shot(p, 'mục13-02-chan-api-tai-lai.png');

  await ctx.unroute(pred);
  const auto = [];
  for (let i = 1; i <= 10; i++) { await sleep(1000); auto.push({ s: i, path: pathOf(p), token: await hasToken(p) }); }
  out.after_unblock_auto = { samples: auto, back_in_app_without_action: auto.every((x) => !x.path.startsWith('/sign-in')) };
  if (!out.after_unblock_auto.back_in_app_without_action) {
    await p.reload({ waitUntil: 'domcontentloaded' }).catch(() => {});
    await sleep(3000);
    out.after_unblock_manual_reload = { path: pathOf(p), token: await hasToken(p) };
  }
  await shot(p, 'mục13-03-sau-bo-chan.png');
  out.api_failed_requests = log.filter((e) => e.ev === 'failed').length;
  save('mục13-chan-mang.json', { out, log });
  return out;
}

async function s16(browser, out) {
  const log = [];
  const ctx = await browser.newContext({ locale: 'vi-VN' }); track(ctx, 'F', log);
  const p = await ctx.newPage();
  await p.goto(WEB + '/sign-in', { waitUntil: 'domcontentloaded' });
  // A pending sign-in with a DIFFERENT nonce from the one in the callback hash.
  await p.evaluate(() => sessionStorage.setItem('wb_google_sign_in', JSON.stringify({ nonce: 'correct-nonce-0001', returnUrl: '/questions' })));
  const mark = log.length;
  await p.goto(WEB + '/sso-callback#ott=FAKE-OTT-0000000000&nonce=WRONG-NONCE-9999', { waitUntil: 'domcontentloaded' });
  await sleep(6000);
  const since = log.slice(mark);
  out.callback = {
    path: pathOf(p),
    alerts: await alerts(p),
    heading_failed_visible: await p.getByText('Đăng nhập Google thất bại', { exact: true }).count(),
    one_time_token_verify_requests: since.filter((e) => e.url && e.url.includes('one-time-token')).length,
    api_requests_since_load: since.filter((e) => e.ev === 'request' && e.url.startsWith(API)).length,
  };
  await shot(p, 'mục16-01-sso-nonce-sai.png');
  save('mục16-sso-nonce-sai.json', { out, log });
  return out;
}

async function sWebkit(out) {
  const B = ACC.accounts.userB;
  const log = [];
  let browser;
  try { browser = await webkit.launch(launchOpts()); } catch (e) { out.launch = 'KHÔNG CHẠY ĐƯỢC: ' + e.message.split('\n')[0]; return out; }
  out.engine = browser.version();
  const ctx = await browser.newContext({ locale: 'vi-VN' }); track(ctx, 'W', log);
  const p = await ctx.newPage();
  out.signin = await signIn(p, B.email, B.password);
  await p.reload({ waitUntil: 'domcontentloaded' });
  await sleep(3000);
  out.after_reload = { path: pathOf(p), token: await hasToken(p) };
  await shot(p, 'mục2-webkit-01-dang-nhap-tai-lai.png');
  try {
    const menu = p.getByRole('button', { name: /Đăng xuất/ }).or(p.getByText('Đăng xuất', { exact: true }));
    await menu.first().click({ timeout: 8000 });
    await sleep(3000);
    out.logout = { path: pathOf(p), token: await hasToken(p) };
  } catch (e) { out.logout = 'không tìm thấy nút đăng xuất: ' + e.message.split('\n')[0]; }
  await shot(p, 'mục2-webkit-02-sau-dang-xuat.png');
  await browser.close();
  save('mục2-webkit.json', { out, log });
  return out;
}

async function sQr(browser, out) {
  const Ad = ACC.accounts.admin;
  const log = [];
  const ctx = await browser.newContext({ locale: 'vi-VN' }); track(ctx, 'G', log);
  const p = await ctx.newPage();
  const qr = [];
  p.on('response', (r) => { if (/qr\.sepay\.vn/.test(r.url())) qr.push({ status: r.status(), host_path: r.url().split('?')[0] }); });
  p.on('requestfailed', (r) => { if (/qr\.sepay\.vn/.test(r.url())) qr.push({ failed: r.failure() && r.failure().errorText, host_path: r.url().split('?')[0] }); });
  out.signin = await signIn(p, Ad.email, Ad.password);
  await p.goto(WEB + '/checkout?tier=premium&period=monthly', { waitUntil: 'domcontentloaded' });
  await sleep(10000);
  out.qr_requests = qr;
  out.qr_img = await p.locator('img').evaluateAll((els) => els
    .filter((e) => /qr/i.test(e.alt || '') || /sepay/.test(e.src || ''))
    .map((e) => ({ alt: e.alt, loaded: e.complete && e.naturalWidth > 0, host_path: (e.src || '').split('?')[0] })));
  await shot(p, 'qr-thanh-toan-chromium.png');
  save('qr-thanh-toan.json', { out, qr, log: log.filter((e) => e.ev !== 'request' || e.url.includes('sepay')) });
  return out;
}

(async () => {
  const stage = process.argv[2];
  const out = {};
  if (stage === 'webkit') {
    await sWebkit(out);
    console.log(JSON.stringify(out, null, 2));
    return;
  }
  const browser = await chromium.launch(launchOpts());
  try {
    if (stage === 's12') await s12(browser, out);
    else if (stage === 's13') await s13(browser, out);
    else if (stage === 's16') await s16(browser, out);
    else if (stage === 'qr') await sQr(browser, out);
    else throw new Error('unknown stage ' + stage);
  } finally {
    await browser.close();
  }
  console.log(JSON.stringify(out, null, 2));
})().catch((e) => { console.error('FAILED:', e.message.split('\n')[0]); process.exitCode = 1; });
