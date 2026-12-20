import assert from 'node:assert/strict'
import { beforeEach, describe, it } from 'node:test'
import { detectMaintenanceResponse } from '../src/app/api-client.ts'
import { checkMaintenanceRecovery, extractModuleScriptSrcFromHtml } from '../src/app/maintenance-recovery.ts'
import { useMaintenanceStore } from '../src/app/maintenance-store.ts'

describe('maintenance API detection & recovery', () => {
  beforeEach(() => {
    useMaintenanceStore.getState().clearRuntimeMaintenance()
  })

  it('WEB-06: ignores ordinary Task 2 business 503 without maintenance header/flag and preserves body stream', async () => {
    const res = new Response(
      JSON.stringify({ statusCode: 503, message: 'Sample essay generation failed' }),
      { status: 503, headers: { 'Content-Type': 'application/json' } },
    )
    assert.equal(await detectMaintenanceResponse(res), null)
    assert.equal(useMaintenanceStore.getState().runtimeActive, false)

    const callerBody = (await res.json()) as { statusCode: number; message: string }
    assert.equal(callerBody.statusCode, 503)
    assert.equal(callerBody.message, 'Sample essay generation failed')
  })

  it('WEB-07: returns null without throwing for 200, 401, 500, 502, and non-flagged 503 HTML', async () => {
    const cases = [
      new Response(JSON.stringify({ ok: true }), { status: 200, headers: { 'Content-Type': 'application/json' } }),
      new Response(JSON.stringify({ message: 'Unauthorized' }), { status: 401, headers: { 'Content-Type': 'application/json' } }),
      new Response(JSON.stringify({ message: 'Server error' }), { status: 500, headers: { 'Content-Type': 'application/json' } }),
      new Response('Bad Gateway', { status: 502, headers: { 'Content-Type': 'text/plain' } }),
      new Response('<html><body>503 Upstream Error</body></html>', { status: 503, headers: { 'Content-Type': 'text/html' } }),
    ]
    for (const res of cases) {
      assert.equal(await detectMaintenanceResponse(res), null)
    }
  })

  it('WEB-08: detects 503 by header or JSON maintenance flag, activates store, and clears cleanly', async () => {
    const headerRes = new Response('maintenance', {
      status: 503,
      headers: { 'X-WriteBuddy-Maintenance': '1', 'Retry-After': '180' },
    })
    const fromHeader = await detectMaintenanceResponse(headerRes)
    assert.ok(fromHeader)
    assert.equal(fromHeader.retryAfterSeconds, 180)
    useMaintenanceStore.getState().activateRuntimeMaintenance(fromHeader)
    assert.equal(useMaintenanceStore.getState().runtimeActive, true)
    assert.equal(useMaintenanceStore.getState().retryAfterSeconds, 180)

    useMaintenanceStore.getState().clearRuntimeMaintenance()
    assert.equal(useMaintenanceStore.getState().runtimeActive, false)

    const bodyRes = new Response(
      JSON.stringify({
        maintenance: true,
        step: 3,
        estimatedEndTime: '2026-12-18T12:00:00Z',
        message: 'Đang kiểm tra hệ thống',
        messageEn: 'Verifying system',
        retryAfter: 240,
      }),
      { status: 503, headers: { 'Content-Type': 'application/json' } },
    )
    const fromBody = await detectMaintenanceResponse(bodyRes)
    assert.ok(fromBody)
    useMaintenanceStore.getState().activateRuntimeMaintenance(fromBody)

    const state = useMaintenanceStore.getState()
    assert.equal(state.runtimeActive, true)
    assert.equal(state.step, 3)
    assert.equal(state.estimatedEndTime, '2026-12-18T12:00:00Z')
    assert.equal(state.messageVi, 'Đang kiểm tra hệ thống')
    assert.equal(state.messageEn, 'Verifying system')
    assert.equal(state.retryAfterSeconds, 240)

    state.clearRuntimeMaintenance()
    assert.equal(useMaintenanceStore.getState().runtimeActive, false)
    assert.equal(useMaintenanceStore.getState().step, null)
  })

  it('WEB-09: checks recovery across healthy, disconnected mongo, 503, network error, and external abort', async () => {
    const okFetch = async () => new Response(JSON.stringify({ ok: true, mongo: 'connected' }), { status: 200 })
    assert.equal((await checkMaintenanceRecovery({ apiBaseUrl: 'https://api.writebuddy.io.vn', fetchImpl: okFetch })).status, 'restored')

    const disFetch = async () => new Response(JSON.stringify({ ok: true, mongo: 'disconnected' }), { status: 200 })
    assert.equal((await checkMaintenanceRecovery({ apiBaseUrl: 'https://api.writebuddy.io.vn', fetchImpl: disFetch })).status, 'still_maintenance')

    const d1OkFetch = async () => new Response(JSON.stringify({ status: 'ok', db: 'd1' }), { status: 200 })
    assert.equal((await checkMaintenanceRecovery({ apiBaseUrl: 'https://api.writebuddy.io.vn', fetchImpl: d1OkFetch })).status, 'restored')

    const d1Err200Fetch = async () => new Response(JSON.stringify({ status: 'error', db: 'd1' }), { status: 200 })
    assert.equal((await checkMaintenanceRecovery({ apiBaseUrl: 'https://api.writebuddy.io.vn', fetchImpl: d1Err200Fetch })).status, 'still_maintenance')

    const d1Err503Fetch = async () => new Response(JSON.stringify({ status: 'error', db: 'd1' }), { status: 503 })
    assert.equal((await checkMaintenanceRecovery({ apiBaseUrl: 'https://api.writebuddy.io.vn', fetchImpl: d1Err503Fetch })).status, 'still_maintenance')

    const maintResult = await checkMaintenanceRecovery({
      apiBaseUrl: 'https://api.writebuddy.io.vn',
      fetchImpl: async () =>
        new Response(JSON.stringify({ maintenance: true, step: 3 }), {
          status: 503,
          headers: { 'Content-Type': 'application/json', 'X-WriteBuddy-Maintenance': '1' },
        }),
    })
    assert.equal(maintResult.status, 'still_maintenance')
    assert.equal(maintResult.payload?.step, 3)

    const netResult = await checkMaintenanceRecovery({
      apiBaseUrl: 'https://api.writebuddy.io.vn',
      fetchImpl: async () => { throw new Error('ECONNREFUSED') },
    })
    assert.equal(netResult.status, 'network_error')

    const controller = new AbortController()
    controller.abort()
    const aborted = await checkMaintenanceRecovery({
      apiBaseUrl: 'https://api.writebuddy.io.vn',
      signal: controller.signal,
      fetchImpl: async (_url, init) => {
        if (init?.signal?.aborted) throw new Error('Aborted')
        return okFetch()
      },
    })
    assert.equal(aborted.status, 'network_error')
  })

  it('P2-01 & QA Note #1: locked-bundle anti-bounce prefers /assets/, fails closed on null/503/network error, restores on new bundle', async () => {
    const htmlWithTwoModules =
      '<!doctype html><script type="module" src="/ext/injected.js"></script><script type="module" src="/assets/index-FRESH.js"></script>'
    assert.equal(extractModuleScriptSrcFromHtml(htmlWithTwoModules), '/assets/index-FRESH.js')

    const healthyApi = new Response(JSON.stringify({ ok: true, mongo: 'connected' }), { status: 200 })

    // Fail-closed when currentBundleSrc is null
    const nullSrc = await checkMaintenanceRecovery({
      apiBaseUrl: 'https://api.writebuddy.io.vn',
      requireNewBundle: true,
      currentBundleSrc: null,
      fetchImpl: async () => healthyApi.clone(),
    })
    assert.equal(nullSrc.status, 'still_maintenance')

    // Same bundle stays still_maintenance
    const sameBundle = await checkMaintenanceRecovery({
      apiBaseUrl: 'https://api.writebuddy.io.vn',
      requireNewBundle: true,
      currentBundleSrc: '/assets/index-LOCKED.js',
      fetchImpl: async (input) =>
        String(input).endsWith('/health')
          ? healthyApi.clone()
          : new Response('<!doctype html><script type="module" src="/assets/index-LOCKED.js"></script>', { status: 200 }),
    })
    assert.equal(sameBundle.status, 'still_maintenance')

    // GET / returns 503 -> still_maintenance
    const root503 = await checkMaintenanceRecovery({
      apiBaseUrl: 'https://api.writebuddy.io.vn',
      requireNewBundle: true,
      currentBundleSrc: '/assets/index-LOCKED.js',
      fetchImpl: async (input) =>
        String(input).endsWith('/health') ? healthyApi.clone() : new Response('Maintenance', { status: 503 }),
    })
    assert.equal(root503.status, 'still_maintenance')

    // GET / throws network error -> still_maintenance
    const rootErr = await checkMaintenanceRecovery({
      apiBaseUrl: 'https://api.writebuddy.io.vn',
      requireNewBundle: true,
      currentBundleSrc: '/assets/index-LOCKED.js',
      fetchImpl: async (input) => {
        if (String(input).endsWith('/health')) return healthyApi.clone()
        throw new Error('Network down')
      },
    })
    assert.equal(rootErr.status, 'still_maintenance')

    // New /assets/ bundle -> restored
    const newBundle = await checkMaintenanceRecovery({
      apiBaseUrl: 'https://api.writebuddy.io.vn',
      requireNewBundle: true,
      currentBundleSrc: '/assets/index-LOCKED.js',
      fetchImpl: async (input) =>
        String(input).endsWith('/health') ? healthyApi.clone() : new Response(htmlWithTwoModules, { status: 200 }),
    })
    assert.equal(newBundle.status, 'restored')
  })
})
