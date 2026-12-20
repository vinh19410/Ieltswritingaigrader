import type { OrderStatusResponse } from '@writebuddy/contracts'

export const CHECKOUT_FALLBACK_POLL_INTERVAL_MS = 5_000
export const CHECKOUT_GRACE_POLL_INTERVAL_MS = 12_000
export const CHECKOUT_POST_EXPIRY_GRACE_MS = 600_000 // 10 minutes

export interface CheckoutOrderStreamOptions {
  orderId: string
  expiresAt: string
  streamUrl: string
  getAuthHeaders: () => Promise<Record<string, string>>
  getOrderStatus: (orderId: string) => Promise<OrderStatusResponse>
  onConfirmed: () => void
  onExpired: () => void
  signal?: AbortSignal
  fetchImpl?: typeof fetch
  now?: () => number
  sleep?: (ms: number, signal?: AbortSignal) => Promise<void>
  pollIntervalMs?: number
  gracePollIntervalMs?: number
  graceWindowMs?: number
}

function defaultSleep(ms: number, signal?: AbortSignal): Promise<void> {
  if (signal?.aborted) return Promise.resolve()
  return new Promise((resolve) => {
    const onAbort = () => {
      clearTimeout(timer)
      resolve()
    }
    const timer = setTimeout(() => {
      signal?.removeEventListener('abort', onAbort)
      resolve()
    }, ms)
    signal?.addEventListener('abort', onAbort, { once: true })
  })
}

type LineOutcome = 'continue' | 'expired' | 'stop'

/**
 * Watches a checkout order via SSE with automatic fallback polling and a
 * post-countdown grace window for late VietQR webhooks (Binding Ruling #3 & #5).
 */
export async function watchCheckoutOrder(options: CheckoutOrderStreamOptions): Promise<void> {
  const {
    orderId,
    expiresAt,
    streamUrl,
    getAuthHeaders,
    getOrderStatus,
    onConfirmed,
    onExpired,
    signal,
    fetchImpl = globalThis.fetch,
    now = () => Date.now(),
    sleep = defaultSleep,
    pollIntervalMs = CHECKOUT_FALLBACK_POLL_INTERVAL_MS,
    gracePollIntervalMs = CHECKOUT_GRACE_POLL_INTERVAL_MS,
    graceWindowMs = CHECKOUT_POST_EXPIRY_GRACE_MS,
  } = options

  if (signal?.aborted) return

  const parsedExpiresMs = Date.parse(expiresAt)
  const expiresMs = Number.isFinite(parsedExpiresMs) ? parsedExpiresMs : now()
  const graceDeadlineMs = expiresMs + graceWindowMs

  let confirmed = false
  let cancelled = false
  let expiredNotified = false

  const notifyConfirmed = () => {
    if (!confirmed && !signal?.aborted) {
      confirmed = true
      onConfirmed()
    }
  }

  const notifyExpired = () => {
    if (!expiredNotified && !confirmed && !signal?.aborted) {
      expiredNotified = true
      onExpired()
    }
  }

  const processLines = (lines: string[]): LineOutcome => {
    for (const line of lines) {
      if (!line.startsWith('data:')) continue
      const raw = line.slice(5).trim()
      if (!raw) continue
      try {
        const data = JSON.parse(raw) as { event?: string }
        if (data.event === 'payment_confirmed') {
          notifyConfirmed()
          return 'stop'
        }
        if (data.event === 'cancelled') {
          cancelled = true
          notifyExpired()
          return 'stop'
        }
        if (data.event === 'expired') {
          notifyExpired()
          return 'expired'
        }
      } catch {
        // Ignore malformed SSE JSON payloads
      }
    }
    return 'continue'
  }

  let immediateFirstPoll = true

  try {
    const headers = await getAuthHeaders()
    const res = await fetchImpl(streamUrl, { headers, signal })

    if (res.ok && res.body) {
      const reader = res.body.getReader()
      const decoder = new TextDecoder()
      let buffer = ''
      try {
        while (!signal?.aborted) {
          const { done, value } = await reader.read()
          if (done) break
          buffer += decoder.decode(value, { stream: true })
          const lines = buffer.split(/\r?\n/)
          buffer = lines.pop() ?? ''
          const outcome = processLines(lines)
          if (outcome === 'stop') return
          if (outcome === 'expired') {
            immediateFirstPoll = false
            break
          }
        }
        if (!signal?.aborted && !confirmed && !cancelled) {
          buffer += decoder.decode()
          if (buffer.length > 0) {
            const outcome = processLines(buffer.split(/\r?\n/))
            if (outcome === 'stop') return
            if (outcome === 'expired') immediateFirstPoll = false
          }
        }
      } finally {
        reader.cancel().catch(() => {})
      }
    }
  } catch {
    if (signal?.aborted) return
  }

  // Fallback & post-countdown grace polling loop
  let runImmediately = immediateFirstPoll
  while (!signal?.aborted && !confirmed && !cancelled) {
    if (!runImmediately) {
      const current = now()
      if (current >= graceDeadlineMs) break
      const inGrace = expiredNotified || current >= expiresMs
      const interval = inGrace ? gracePollIntervalMs : pollIntervalMs
      await sleep(interval, signal)
      if (signal?.aborted) break
    }
    runImmediately = false

    try {
      const status = await getOrderStatus(orderId)
      if (signal?.aborted) break
      if (status.status === 'completed') {
        notifyConfirmed()
        return
      }
      if (status.status === 'cancelled') {
        cancelled = true
        notifyExpired()
        return
      }
      if (status.status === 'expired') {
        notifyExpired()
      }
    } catch {
      // Transient polling errors keep retrying until grace deadline or abort
    }

    if (now() >= graceDeadlineMs) break
  }
}
