import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { CORS_ALLOW_HEADERS, CORS_EXPOSE_HEADERS, getCorsHeaders } from '../src/http-headers.js'
import { resolveConfig } from '../src/config.js'
import { handleMaintenanceRequest } from '../src/worker.js'

const ORIGIN_OK = async (req) => new Response(`vps:${req.method}:${new URL(req.url).pathname}`, { status: 200 })

describe('Edge Gateway Security, Unified CORS, Rate Limit & Backend Routing', () => {
  it('returns 410 Gone for POST /sepay-payment (normalized paths) even when MAINTENANCE_MODE=false', async () => {
    let originCalled = false
    const origin = async () => {
      originCalled = true
      return new Response('should-not-hit', { status: 200 })
    }

    for (const path of ['/sepay-payment', '/sepay-payment/', '/SEPAY-PAYMENT', '/%73epay-payment', '//sepay-payment']) {
      const req = new Request(`https://api.writebuddy.io.vn${path}`, {
        method: 'POST',
        headers: { Origin: 'https://writebuddy.io.vn', 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: 1 }),
      })
      const res = await handleMaintenanceRequest(req, { MAINTENANCE_MODE: 'false' }, origin)
      assert.equal(res.status, 410, `Expected 410 for ${path}`)
      assert.equal(res.headers.get('Access-Control-Allow-Origin'), 'https://writebuddy.io.vn')
      assert.equal(res.headers.get('X-Content-Type-Options'), 'nosniff')
      const body = await res.json()
      assert.equal(body.error, 'GONE')
    }

    assert.equal(originCalled, false)
  })

  it('enforces Unified CORS: 5 exposed headers, Idempotency-Key allowed, no x-d1-bookmark, no wildcard', async () => {
    const config = await resolveConfig({})
    const req = new Request('https://api.writebuddy.io.vn/grading', {
      method: 'OPTIONS',
      headers: { Origin: 'https://writebuddy.io.vn' },
    })
    const headers = getCorsHeaders(req, config, true)

    assert.equal(headers['Access-Control-Allow-Origin'], 'https://writebuddy.io.vn')
    assert.notEqual(headers['Access-Control-Allow-Origin'], '*')
    assert.equal(headers['Access-Control-Allow-Credentials'], 'true')
    assert.equal(headers['Access-Control-Expose-Headers'], CORS_EXPOSE_HEADERS)
    assert.deepEqual(
      headers['Access-Control-Expose-Headers'].split(',').map((h) => h.trim()),
      [
        'X-RateLimit-Remaining',
        'X-RateLimit-Reset',
        'X-RateLimit-Limit',
        'X-WriteBuddy-Maintenance',
        'Retry-After',
      ],
    )
    assert.ok(headers['Access-Control-Allow-Headers'].includes('Idempotency-Key'))
    assert.equal(headers['Access-Control-Allow-Headers'], CORS_ALLOW_HEADERS)
    assert.doesNotMatch(JSON.stringify(headers), /x-d1-bookmark/i)
  })

  it('enforces API_RATE_LIMITER & AUTH_STRICT_LIMITER only when bound and exempts webhooks/health/internal', async () => {
    const apiKeys = []
    const strictKeys = []
    const env = {
      MAINTENANCE_MODE: 'false',
      API_RATE_LIMITER: {
        async limit({ key }) {
          apiKeys.push(key)
          return { success: false }
        },
      },
      AUTH_STRICT_LIMITER: {
        async limit({ key }) {
          strictKeys.push(key)
          return { success: false }
        },
      },
    }

    // General endpoint hits API_RATE_LIMITER -> 429 + Retry-After + CORS
    const limitedApi = await handleMaintenanceRequest(
      new Request('https://api.writebuddy.io.vn/quota', {
        headers: { Origin: 'https://writebuddy.io.vn', 'CF-Connecting-IP': '198.51.100.1' },
      }),
      env,
      ORIGIN_OK,
    )
    assert.equal(limitedApi.status, 429)
    assert.equal(limitedApi.headers.get('Retry-After'), '60')
    assert.equal(limitedApi.headers.get('Access-Control-Allow-Origin'), 'https://writebuddy.io.vn')
    assert.deepEqual(apiKeys, ['api:198.51.100.1'])

    // Strict routes hit AUTH_STRICT_LIMITER -> 429
    for (const path of ['/email-leads', '/shared-submissions/abc123/comments', '/telemetry/wait-events']) {
      const res = await handleMaintenanceRequest(
        new Request(`https://api.writebuddy.io.vn${path}`, {
          method: 'POST',
          headers: { 'CF-Connecting-IP': '198.51.100.2' },
        }),
        env,
        ORIGIN_OK,
      )
      assert.equal(res.status, 429, `Expected 429 for ${path}`)
    }
    assert.equal(strictKeys.length, 3)

    // Exempt paths bypass rate limiters completely
    const exemptPaths = [
      '/health',
      '/version',
      '/_maintenance/status',
      '/payment/webhook/sepay',
      '/clerk-webhook',
      '/internal/jobs',
    ]
    for (const path of exemptPaths) {
      const res = await handleMaintenanceRequest(
        new Request(`https://api.writebuddy.io.vn${path}`, { method: path.includes('webhook') ? 'POST' : 'GET' }),
        env,
        ORIGIN_OK,
      )
      assert.equal(res.status, 200, `Expected 200 exempt for ${path}`)
    }
    assert.equal(apiKeys.length, 1)
    assert.equal(strictKeys.length, 3)
  })

  it('routes to HONO_API.fetch when ACTIVE_BACKEND=hono (env or KV) without reading/mutating request.body', async () => {
    const rawPayload = '{"type":"user.created","data":{"id":"user_123"}}'
    let receivedBodyUsedBeforeRead = null
    let receivedRawText = null
    let vpsCalled = false

    const honoBinding = {
      async fetch(req) {
        receivedBodyUsedBeforeRead = req.bodyUsed
        receivedRawText = await req.text()
        return new Response('hono-ok', { status: 200 })
      },
    }
    const vpsOrigin = async () => {
      vpsCalled = true
      return new Response('vps-ok', { status: 200 })
    }

    // KV override ACTIVE_BACKEND -> hono
    const kv = { get: async () => JSON.stringify({ activeBackend: 'hono' }) }
    const webhookReq = new Request('https://api.writebuddy.io.vn/clerk-webhook', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'svix-signature': 'v1,sig' },
      body: rawPayload,
    })

    const honoRes = await handleMaintenanceRequest(
      webhookReq,
      { MAINTENANCE_MODE: 'false', ACTIVE_BACKEND: 'vps', MAINTENANCE_KV: kv, HONO_API: honoBinding },
      vpsOrigin,
    )
    assert.equal(honoRes.status, 200)
    assert.equal(await honoRes.text(), 'hono-ok')
    assert.equal(receivedBodyUsedBeforeRead, false)
    assert.equal(receivedRawText, rawPayload)
    assert.equal(vpsCalled, false)

    // Default ACTIVE_BACKEND=vps routes to VPS origin
    const vpsRes = await handleMaintenanceRequest(
      new Request('https://api.writebuddy.io.vn/quota'),
      { MAINTENANCE_MODE: 'false', HONO_API: honoBinding },
      vpsOrigin,
    )
    assert.equal(vpsRes.status, 200)
    assert.equal(await vpsRes.text(), 'vps-ok')
    assert.equal(vpsCalled, true)
  })
})
