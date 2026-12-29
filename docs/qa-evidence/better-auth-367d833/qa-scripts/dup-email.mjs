import { createRequire } from 'node:module';
import { execFileSync } from 'node:child_process';
import { writeFileSync } from 'node:fs';
const require = createRequire('/data/projects/wt-better-auth/package.json');
const { chromium } = require('@playwright/test');
const OUT = process.argv[2];
const API = 'http://localhost:9001', BASE = 'http://localhost:9000';
const API_DIR = '/data/projects/wt-better-auth/apps/api-worker';
const emailA = process.argv[3]; // existing account created in mục 3
const pwOld = 'REDACTED';
const pwNew = 'REDACTED';
const out = {};
const counts = () => {
  const q = "SELECT (SELECT count(*) FROM auth_users) AS users, (SELECT count(*) FROM auth_accounts) AS accounts, (SELECT count(*) FROM auth_sessions) AS sessions, (SELECT count(*) FROM auth_users WHERE email='" + emailA + "') AS users_with_A_email, (SELECT count(*) FROM auth_sessions s JOIN auth_users u ON s.user_id=u.id WHERE u.email='" + emailA + "') AS sessions_of_A;";
  const raw = execFileSync('npx', ['wrangler', 'd1', 'execute', 'DB', '--local', '--json', '--command', q], { cwd: API_DIR, encoding: 'utf8', timeout: 300000 });
  const j = JSON.parse(raw.slice(raw.indexOf('[')));
  return j[0].results[0];
};
out.before = counts();
console.log('BEFORE', JSON.stringify(out.before));

// API: duplicate email, different password
const r1 = await fetch(API + '/api/auth/sign-up/email', { method: 'POST', headers: { 'Content-Type': 'application/json', Origin: BASE }, body: JSON.stringify({ name: 'QA Dup', email: emailA, password: pwNew }) });
out.api_dup_signup = { status: r1.status, body: (await r1.text()).slice(0, 300) };
out.after_api_dup = counts();
console.log('API_DUP', JSON.stringify(out.api_dup_signup), 'AFTER', JSON.stringify(out.after_api_dup));

// API: old password still signs in (creates one normal session, expected); new password must fail
const r2 = await fetch(API + '/api/auth/sign-in/email', { method: 'POST', headers: { 'Content-Type': 'application/json', Origin: BASE }, body: JSON.stringify({ email: emailA, password: pwNew }) });
out.api_signin_newpw = { status: r2.status };
const r3 = await fetch(API + '/api/auth/sign-in/email', { method: 'POST', headers: { 'Content-Type': 'application/json', Origin: BASE }, body: JSON.stringify({ email: emailA, password: pwOld }) });
out.api_signin_oldpw = { status: r3.status };
out.after_signins = counts();
console.log('SIGNIN newpw', r2.status, 'oldpw', r3.status, 'AFTER', JSON.stringify(out.after_signins));

// UI: same duplicate sign-up through the sign-up form
const browser = await chromium.launch();
const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
const page = await ctx.newPage();
await page.goto(BASE + '/sign-up', { waitUntil: 'domcontentloaded' });
await page.fill('#signup-name', 'QA Dup UI');
await page.fill('#signup-email', emailA);
await page.fill('#signup-password', pwNew);
await page.fill('#confirm-password', pwNew);
await page.locator('#terms').click();
await page.getByRole('button', { name: 'Tạo tài khoản' }).click();
await page.waitForTimeout(5000);
out.ui_dup_url = page.url();
out.ui_dup_text = (await page.evaluate(() => document.body.innerText)).match(/.*(đã|tồn tại|exist|already|lỗi|error|sai).*/gi)?.slice(0, 5) ?? [];
await page.screenshot({ path: OUT + '/item4-ui-duplicate-signup.png' });
out.ui_dup_has_session = await page.evaluate(() => !!localStorage.getItem('wb_auth_token'));
await browser.close();
out.after_ui = counts();
console.log('UI', JSON.stringify({ url: out.ui_dup_url, msgs: out.ui_dup_text, token: out.ui_dup_has_session }), 'AFTER_UI', JSON.stringify(out.after_ui));
writeFileSync(OUT + '/item4-results.json', JSON.stringify(out, null, 2));
