import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { computeRetryAfter } from '../src/config.js'
import { CORS_EXPOSE_HEADERS } from '../src/http-headers.js'
import { handleMaintenanceRequest } from '../src/worker.js'

const ORIGIN_OK = async (req) => new Response(`origin:${req.method}:${new URL(req.url).pathname}`, { status: 200 })
const run = (url, env = {}, init) => handleMaintenanceRequest(new Request(url, init), env, ORIGIN_OK)

describe('Cloudflare Maintenance Worker (EDGE-01..EDGE-15 + P1-03 + P3-02)', () => {
  it('EDGE-01: passes through to origin when MAINTENANCE_MODE=false', async () => {
    const res = await run('https://writebuddy.io.vn/sign-in', { MAINTENANCE_MODE: 'false' })
    assert.equal(res.status, 200)
    assert.equal(await res.text(), 'origin:GET:/sign-in')
  })

  it('EDGE-02: overlays KV config over env vars', async () => {
    const kv = { get: async () => JSON.stringify({ maintenanceMode: true, step: 3 }) }
    const res = await run('https://api.writebuddy.io.vn/health', { MAINTENANCE_MODE: 'false', MAINTENANCE_KV: kv })
    assert.equal(res.status, 503)
    const body = await res.json()
    assert.equal(body.maintenance, true)
    assert.equal(body.step, 3)
  })

  it('EDGE-03: handles corrupt/throwing/undefined KV safely without 500', async () => {
    const kvs = [
      { get: async () => '{bad-json' },
      { get: async () => { throw new Error('KV timeout') } },
      { get: async () => undefined },
    ]
    for (const kv of kvs) {
      assert.equal((await run('https://writebuddy.io.vn/sign-in', { MAINTENANCE_MODE: 'true', MAINTENANCE_KV: kv })).status, 503)
    }
  })

  it('EDGE-04: ignores bypassSecret and bypassIps inside KV', async () => {
    const kv = { get: async () => JSON.stringify({ maintenanceMode: true, bypassSecret: 'hacked', bypassIps: ['203.0.113.99'] }) }
    assert.equal((await run('https://writebuddy.io.vn/sign-in', { MAINTENANCE_MODE: 'false', MAINTENANCE_KV: kv }, { headers: { 'X-Maintenance-Bypass': 'hacked' } })).status, 503)
    assert.equal((await run('https://writebuddy.io.vn/sign-in', { MAINTENANCE_MODE: 'false', MAINTENANCE_KV: kv }, { headers: { 'CF-Connecting-IP': '203.0.113.99' } })).status, 503)
  })

  it('EDGE-05: enforces login scope with percent-decoding and path boundaries', async () => {
    const env = { MAINTENANCE_MODE: 'true', MAINTENANCE_SCOPE: 'login' }
    for (const path of ['/sign-in', '/sign-up', '/sso-callback', '/%73ign-in', '/auth/callback']) {
      assert.equal((await run(`https://writebuddy.io.vn${path}`, env)).status, 503, `Expected 503 for ${path}`)
    }
    for (const path of ['/questions', '/authorize', '/sign-in-guide']) {
      assert.equal((await run(`https://writebuddy.io.vn${path}`, env)).status, 200, `Expected 200 for ${path}`)
    }
  })

  it('EDGE-06: serves GET/HEAD /_maintenance/status with exact 5 keys and no-store', async () => {
    for (const mode of ['true', 'false']) {
      const res = await run('https://writebuddy.io.vn/_maintenance/status', {
        MAINTENANCE_MODE: mode,
        BYPASS_SECRET: 'top-secret',
        BYPASS_IPS: '1.2.3.4',
      })
      assert.equal(res.status, 200)
      assert.match(res.headers.get('Cache-Control') || '', /no-store/)
      const body = await res.json()
      assert.deepEqual(Object.keys(body).sort(), ['estimatedEndTime', 'maintenance', 'serverTime', 'step', 'totalSteps'])
      assert.equal(body.maintenance, mode === 'true')
    }
    const headRes = await run('https://writebuddy.io.vn/_maintenance/status', { MAINTENANCE_MODE: 'true' }, { method: 'HEAD' })
    assert.equal(headRes.status, 200)
    assert.equal(await headRes.text(), '')
  })

  it('EDGE-07 & EDGE-08: negotiates JSON/HTML/HEAD and sets mandatory anti-cache & security headers', async () => {
    const env = { MAINTENANCE_MODE: 'true' }
    const jsonChecks = [
      ['https://api.writebuddy.io.vn/health', undefined],
      ['https://writebuddy.io.vn/sign-in', { method: 'POST' }],
      ['https://writebuddy.io.vn/api/auth/session', undefined],
      ['https://writebuddy.io.vn/sign-in', { headers: { 'X-Requested-With': 'XMLHttpRequest' } }],
      ['https://writebuddy.io.vn/sign-in', { headers: { 'Sec-Fetch-Dest': 'empty', 'Sec-Fetch-Mode': 'cors' } }],
    ]
    for (const [url, init] of jsonChecks) {
      const res = await run(url, env, init)
      assert.equal(res.status, 503)
      assert.equal(res.headers.get('X-WriteBuddy-Maintenance'), '1')
      assert.match(res.headers.get('Content-Type') || '', /application\/json/)
      assert.equal(res.headers.get('Cache-Control'), 'no-store, no-cache, must-revalidate, max-age=0')
      assert.equal(res.headers.get('X-Robots-Tag'), 'noindex, nofollow')
      assert.equal(res.headers.get('X-Content-Type-Options'), 'nosniff')
      assert.equal(res.headers.get('X-Frame-Options'), 'DENY')
      assert.equal(res.headers.get('Referrer-Policy'), 'no-referrer')
      assert.equal(res.headers.get('Vary'), 'Accept, Origin')
      assert.equal((await res.json()).maintenance, true)
    }

    const htmlRes = await run('https://writebuddy.io.vn/sign-in', env, { headers: { Accept: 'text/html' } })
    assert.equal(htmlRes.status, 503)
    const nonce = (htmlRes.headers.get('Content-Security-Policy') || '').match(/script-src 'nonce-([^']+)'/)?.[1]
    assert.ok(nonce, 'Expected CSP nonce')
    const html = await htmlRes.text()
    assert.ok(html.includes(`<style nonce="${nonce}">`) && html.includes(`<script nonce="${nonce}">`))

    const headRes = await run('https://writebuddy.io.vn/sign-in', env, { method: 'HEAD', headers: { Accept: 'text/html' } })
    assert.equal(headRes.status, 503)
    assert.equal(await headRes.text(), '')
  })

  it('EDGE-09: computes Retry-After clamped to [60, 86400] with 300 fallback', () => {
    const now = Date.parse('2026-12-18T08:00:00Z')
    assert.equal(computeRetryAfter(new Date(now + 900_000).toISOString(), now), 900)
    assert.equal(computeRetryAfter(new Date(now + 10_000).toISOString(), now), 60)
    assert.equal(computeRetryAfter(new Date(now + 200_000_000).toISOString(), now), 86400)
    assert.equal(computeRetryAfter(new Date(now - 60_000).toISOString(), now), 300)
    assert.equal(computeRetryAfter(null, now), 300)
  })

  it('EDGE-10, EDGE-11 & P1-03: CORS preflight passes through for non-login scope & BYPASS_IPS, intercepts in-scope', async () => {
    const env = { MAINTENANCE_MODE: 'true' }
    const allowedPre = await run('https://api.writebuddy.io.vn/quota', env, {
      method: 'OPTIONS',
      headers: { Origin: 'https://writebuddy.io.vn' },
    })
    assert.equal(allowedPre.status, 204)
    assert.equal(allowedPre.headers.get('Access-Control-Allow-Origin'), 'https://writebuddy.io.vn')
    assert.equal(allowedPre.headers.get('Access-Control-Allow-Credentials'), 'true')
    assert.equal(allowedPre.headers.get('Access-Control-Expose-Headers'), CORS_EXPOSE_HEADERS)

    const deniedPre = await run('https://api.writebuddy.io.vn/quota', env, {
      method: 'OPTIONS',
      headers: { Origin: 'https://evil.example' },
    })
    assert.equal(deniedPre.status, 204)
    assert.equal(deniedPre.headers.get('Access-Control-Allow-Origin'), null)

    const apiRes = await run('https://api.writebuddy.io.vn/quota', env, {
      headers: { Origin: 'https://app.writebuddy.vn' },
    })
    assert.equal(apiRes.status, 503)
    assert.equal(apiRes.headers.get('Access-Control-Expose-Headers'), CORS_EXPOSE_HEADERS)

    // P1-03: OPTIONS to non-login endpoint when scope=login passes through to origin
    const loginScopePre = await run(
      'https://api.writebuddy.io.vn/questions',
      { MAINTENANCE_MODE: 'true', MAINTENANCE_SCOPE: 'login' },
      { method: 'OPTIONS', headers: { Origin: 'https://writebuddy.io.vn' } },
    )
    assert.equal(loginScopePre.status, 200)
    assert.equal(await loginScopePre.text(), 'origin:OPTIONS:/questions')

    // P1-03: OPTIONS from BYPASS_IPS passes through to origin
    const bypassIpPre = await run(
      'https://api.writebuddy.io.vn/quota',
      { MAINTENANCE_MODE: 'true', BYPASS_IPS: '203.0.113.10' },
      { method: 'OPTIONS', headers: { Origin: 'https://writebuddy.io.vn', 'CF-Connecting-IP': '203.0.113.10' } },
    )
    assert.equal(bypassIpPre.status, 200)
    assert.equal(await bypassIpPre.text(), 'origin:OPTIONS:/quota')
  })

  it('EDGE-12..EDGE-15, P3-02 & QA Note #2: enforces empty-secret guards, bypass flow, open-redirect & IPv6 case-insensitivity', async () => {
    for (const secret of ['', '   ']) {
      const env = { MAINTENANCE_MODE: 'true', BYPASS_SECRET: secret }
      assert.equal((await run('https://writebuddy.io.vn/sign-in?maintenance_bypass=', env)).status, 503)
      assert.equal((await run('https://writebuddy.io.vn/sign-in', env, { headers: { Cookie: 'wb_maintenance_bypass=' } })).status, 503)
      assert.equal((await run('https://writebuddy.io.vn/sign-in', env, { headers: { 'X-Maintenance-Bypass': '' } })).status, 503)
      assert.equal(
        (await run('https://writebuddy.io.vn/sign-in', env, { headers: { Cookie: 'wb_maintenance_bypass=', 'X-Maintenance-Bypass': '   ' } })).status,
        503,
      )
    }

    const env = { MAINTENANCE_MODE: 'true', BYPASS_SECRET: 's3cr3t-ops-key', BYPASS_IPS: '203.0.113.10,2001:DB8::1' }
    const redirectRes = await run('https://writebuddy.io.vn/sign-in?maintenance_bypass=s3cr3t-ops-key&next=/questions', env)
    assert.equal(redirectRes.status, 302)
    assert.equal(redirectRes.headers.get('Location'), '/sign-in?next=%2Fquestions')
    assert.equal(redirectRes.headers.get('Referrer-Policy'), 'no-referrer')
    const setCookie = redirectRes.headers.get('Set-Cookie') || ''
    assert.match(setCookie, /^wb_maintenance_bypass=[a-f0-9]{64}; HttpOnly; Secure; SameSite=Lax; Path=\/; Max-Age=3600$/)
    assert.ok(!setCookie.includes('s3cr3t-ops-key'))

    assert.equal((await run('https://writebuddy.io.vn/sign-in', env, { headers: { Cookie: setCookie.split(';')[0] } })).status, 200)
    assert.equal((await run('https://writebuddy.io.vn/sign-in?maintenance_bypass=wrong', env)).status, 503)

    const evilRedirect = await run('https://writebuddy.io.vn//evil.com/sign-in?maintenance_bypass=s3cr3t-ops-key', env)
    assert.equal(evilRedirect.status, 302)
    const loc = evilRedirect.headers.get('Location') || ''
    assert.ok(loc.startsWith('/') && !loc.startsWith('//'), `Unsafe Location: ${loc}`)

    assert.equal((await run('https://writebuddy.io.vn/sign-in', env, { headers: { 'X-Maintenance-Bypass': 's3cr3t-ops-key' } })).status, 200)
    assert.equal((await run('https://writebuddy.io.vn/sign-in', env, { headers: { 'CF-Connecting-IP': '203.0.113.10' } })).status, 200)
    assert.equal((await run('https://writebuddy.io.vn/sign-in', env, { headers: { 'CF-Connecting-IP': '2001:db8::1' } })).status, 200)
    assert.equal((await run('https://writebuddy.io.vn/sign-in', env, { headers: { 'X-Forwarded-For': '203.0.113.10' } })).status, 503)
  })
})
