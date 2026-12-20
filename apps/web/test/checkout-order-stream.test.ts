import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import type { OrderStatusResponse } from '@writebuddy/contracts'
import {
  CHECKOUT_FALLBACK_POLL_INTERVAL_MS,
  CHECKOUT_GRACE_POLL_INTERVAL_MS,
  CHECKOUT_POST_EXPIRY_GRACE_MS,
  watchCheckoutOrder,
} from '../src/app/checkout-order-stream.ts'

function streamFromChunks(chunks: Uint8Array[]): ReadableStream<Uint8Array> {
  let idx = 0
  return new ReadableStream({
    pull(controller) {
      if (idx < chunks.length) controller.enqueue(chunks[idx++])
      else controller.close()
    },
  })
}

const enc = new TextEncoder()

describe('checkout-order-stream', () => {
  it('enters fallback polling immediately when SSE returns non-2xx (!res.ok)', async () => {
    let bodyReadCalled = false
    let polls = 0
    let confirmed = 0
    let expired = 0
    const sleeps: number[] = []
    let nowMs = 1_000

    await watchCheckoutOrder({
      orderId: 'ord_1',
      expiresAt: new Date(nowMs + 60_000).toISOString(),
      streamUrl: 'https://api.test/payment/orders/ord_1/stream',
      getAuthHeaders: async () => ({ Authorization: 'Bearer tok' }),
      fetchImpl: async () => {
        const res = new Response('Service Unavailable', { status: 503 })
        Object.defineProperty(res, 'body', {
          get: () => ({
            getReader() {
              bodyReadCalled = true
              throw new Error('Should not read non-2xx body')
            },
          }),
        })
        return res
      },
      getOrderStatus: async (): Promise<OrderStatusResponse> => (++polls >= 2 ? { status: 'completed' } : { status: 'pending' }),
      onConfirmed: () => { confirmed += 1 },
      onExpired: () => { expired += 1 },
      now: () => nowMs,
      sleep: async (ms) => { sleeps.push(ms); nowMs += ms },
    })

    assert.equal(bodyReadCalled, false)
    assert.equal(polls, 2)
    assert.deepEqual(sleeps, [CHECKOUT_FALLBACK_POLL_INTERVAL_MS])
    assert.equal(confirmed, 1)
    assert.equal(expired, 0)
  })

  it('switches to fallback polling when SSE closes early (done: true) without terminal event', async () => {
    let polls = 0
    let confirmed = 0
    await watchCheckoutOrder({
      orderId: 'ord_eof',
      expiresAt: new Date(70_000).toISOString(),
      streamUrl: 'https://api.test/payment/orders/ord_eof/stream',
      getAuthHeaders: async () => ({}),
      fetchImpl: async () => new Response(streamFromChunks([enc.encode(': heartbeat\n\n')]), { status: 200 }),
      getOrderStatus: async () => ({ status: ++polls >= 1 ? 'completed' : 'pending' }),
      onConfirmed: () => { confirmed += 1 },
      onExpired: () => {},
      now: () => 10_000,
      sleep: async () => {},
    })
    assert.equal(polls, 1)
    assert.equal(confirmed, 1)
  })

  it('decodes split UTF-8 bytes and split SSE data frames across chunks without breaking', async () => {
    const payload = enc.encode('data: {"note":"Đơn hàng hợp lệ","event":"payment_confirmed"}\r\n')
    const chunks = [payload.slice(0, 18), payload.slice(18, 42), payload.slice(42)]
    let confirmed = 0
    let polls = 0

    await watchCheckoutOrder({
      orderId: 'ord_utf8',
      expiresAt: new Date(Date.now() + 60_000).toISOString(),
      streamUrl: 'https://api.test/payment/orders/ord_utf8/stream',
      getAuthHeaders: async () => ({}),
      fetchImpl: async () => new Response(streamFromChunks(chunks), { status: 200 }),
      getOrderStatus: async () => { polls += 1; return { status: 'pending' } },
      onConfirmed: () => { confirmed += 1 },
      onExpired: () => {},
    })

    assert.equal(confirmed, 1)
    assert.equal(polls, 0)
  })

  it('keeps polling during 10-minute post-countdown grace window after expired and flips to confirmed', async () => {
    const expiresMs = 1_000_000
    let nowMs = expiresMs
    let expiredCalls = 0
    let confirmedCalls = 0
    let polls = 0
    const sleeps: number[] = []

    await watchCheckoutOrder({
      orderId: 'ord_grace',
      expiresAt: new Date(expiresMs).toISOString(),
      streamUrl: 'https://api.test/payment/orders/ord_grace/stream',
      getAuthHeaders: async () => ({}),
      fetchImpl: async () => new Response(streamFromChunks([enc.encode('data: {"event":"expired"}\n\n')]), { status: 200 }),
      getOrderStatus: async (): Promise<OrderStatusResponse> => (++polls < 3 ? { status: 'expired' } : { status: 'completed' }),
      onConfirmed: () => { confirmedCalls += 1 },
      onExpired: () => { expiredCalls += 1 },
      now: () => nowMs,
      sleep: async (ms) => { sleeps.push(ms); nowMs += ms },
    })

    assert.equal(expiredCalls, 1)
    assert.equal(confirmedCalls, 1)
    assert.equal(polls, 3)
    assert.deepEqual(sleeps, [
      CHECKOUT_GRACE_POLL_INTERVAL_MS,
      CHECKOUT_GRACE_POLL_INTERVAL_MS,
      CHECKOUT_GRACE_POLL_INTERVAL_MS,
    ])
  })

  it('stops polling immediately on cancelled and stops once grace deadline elapses', async () => {
    const expiresMs = 500_000
    let nowMs = expiresMs
    let cancelledPolls = 0
    let expiredCount = 0

    await watchCheckoutOrder({
      orderId: 'ord_cancel',
      expiresAt: new Date(expiresMs).toISOString(),
      streamUrl: 'https://api.test/payment/orders/ord_cancel/stream',
      getAuthHeaders: async () => ({}),
      fetchImpl: async () => new Response('fail', { status: 502 }),
      getOrderStatus: async () => { cancelledPolls += 1; return { status: 'cancelled' } },
      onConfirmed: () => {},
      onExpired: () => { expiredCount += 1 },
      now: () => nowMs,
      sleep: async (ms) => { nowMs += ms },
    })
    assert.equal(cancelledPolls, 1)
    assert.equal(expiredCount, 1)

    let deadlineNow = expiresMs
    let deadlinePolls = 0
    assert.equal(CHECKOUT_POST_EXPIRY_GRACE_MS, 600_000)

    await watchCheckoutOrder({
      orderId: 'ord_timeout',
      expiresAt: new Date(expiresMs).toISOString(),
      streamUrl: 'https://api.test/payment/orders/ord_timeout/stream',
      getAuthHeaders: async () => ({}),
      fetchImpl: async () => new Response(streamFromChunks([enc.encode('data: {"event":"expired"}\n\n')]), { status: 200 }),
      getOrderStatus: async () => { deadlinePolls += 1; return { status: 'expired' } },
      onConfirmed: () => {},
      onExpired: () => {},
      now: () => deadlineNow,
      sleep: async (ms) => { deadlineNow += ms },
      graceWindowMs: 36_000,
    })
    assert.equal(deadlinePolls, 3)
    assert.equal(deadlineNow, expiresMs + 36_000)
  })
})
