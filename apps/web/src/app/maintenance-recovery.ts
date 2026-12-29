import type { RuntimeMaintenancePayload } from './maintenance-store'

// Keep this a plain `||`: the bundler then drops the local address from release builds.
const DEFAULT_API_BASE_URL = import.meta.env?.VITE_API_URL || 'http://localhost:9201'
const DEFAULT_TIMEOUT_MS = 5000

export type MaintenanceRecoveryResult =
  | { status: 'restored' }
  | { status: 'still_maintenance'; payload?: RuntimeMaintenancePayload }
  | { status: 'network_error' }

export interface CheckMaintenanceRecoveryOptions {
  apiBaseUrl?: string
  fetchImpl?: typeof fetch
  timeoutMs?: number
  signal?: AbortSignal
  requireNewBundle?: boolean
  currentBundleSrc?: string | null
  appOriginUrl?: string
}

function extractPayload(body: Record<string, unknown> | null): RuntimeMaintenancePayload | undefined {
  if (!body) return undefined
  const estimatedEndTime = typeof body.estimatedEndTime === 'string' ? body.estimatedEndTime : null
  const step = typeof body.step === 'number' ? body.step : null
  const messageVi = typeof body.message === 'string' ? body.message : null
  const messageEn = typeof body.messageEn === 'string' ? body.messageEn : null
  const retryAfterSeconds = typeof body.retryAfter === 'number' ? body.retryAfter : null
  if (!estimatedEndTime && step === null && !messageVi && !messageEn && retryAfterSeconds === null) {
    return undefined
  }
  return { estimatedEndTime, step, messageVi, messageEn, retryAfterSeconds }
}

function pickPreferredBundleSrc(candidates: string[]): string | null {
  if (candidates.length === 0) return null
  const assetMatch = candidates.find((src) => src.includes('/assets/'))
  return assetMatch ?? candidates[0]
}

export function getCurrentModuleScriptSrc(): string | null {
  if (typeof document === 'undefined') return null
  const candidates: string[] = []
  for (const el of document.querySelectorAll('script[type="module"][src]')) {
    const src = el.getAttribute('src')?.trim()
    if (src) candidates.push(src)
  }
  return pickPreferredBundleSrc(candidates)
}

export function extractModuleScriptSrcFromHtml(html: string): string | null {
  const candidates: string[] = []
  for (const tag of html.match(/<script\b[^>]*>/gi) ?? []) {
    if (!/\btype\s*=\s*["']module["']/i.test(tag)) continue
    const match = tag.match(/\bsrc\s*=\s*["']([^"']+)["']/i)
    if (match?.[1]) candidates.push(match[1].trim())
  }
  return pickPreferredBundleSrc(candidates)
}

async function fetchWithTimeout(
  fetchImpl: typeof fetch,
  url: string,
  init: RequestInit,
  timeoutMs: number,
  externalSignal?: AbortSignal,
): Promise<Response> {
  const controller = new AbortController()
  const onExternalAbort = () => controller.abort()
  if (externalSignal) {
    if (externalSignal.aborted) {
      controller.abort()
    } else {
      externalSignal.addEventListener('abort', onExternalAbort, { once: true })
    }
  }
  const timer = setTimeout(() => controller.abort(), timeoutMs)
  try {
    return await fetchImpl(url, { ...init, signal: controller.signal })
  } finally {
    clearTimeout(timer)
    externalSignal?.removeEventListener('abort', onExternalAbort)
  }
}

export async function checkMaintenanceRecovery(
  options: CheckMaintenanceRecoveryOptions = {},
): Promise<MaintenanceRecoveryResult> {
  const baseUrl = (options.apiBaseUrl ?? DEFAULT_API_BASE_URL).replace(/\/+$/, '')
  const fetchImpl = options.fetchImpl ?? globalThis.fetch
  const timeoutMs = options.timeoutMs ?? DEFAULT_TIMEOUT_MS

  let res: Response
  try {
    res = await fetchWithTimeout(
      fetchImpl,
      `${baseUrl}/health`,
      {
        method: 'GET',
        cache: 'no-store',
        headers: { Accept: 'application/json', 'ngrok-skip-browser-warning': '1' },
      },
      timeoutMs,
      options.signal,
    )
  } catch {
    return { status: 'network_error' }
  }

  const hasMaintHeader = res.headers.get('X-WriteBuddy-Maintenance') === '1'
  let body: Record<string, unknown> | null = null
  try {
    const parsed: unknown = await res.json()
    if (parsed && typeof parsed === 'object') body = parsed as Record<string, unknown>
  } catch {
    body = null
  }

  const payload = extractPayload(body)
  if (res.status === 503 || hasMaintHeader || body?.maintenance === true) {
    return { status: 'still_maintenance', payload }
  }
  const isLegacyHealthy = body?.ok === true && body?.mongo === 'connected'
  const isWorkerHealthy = body?.status === 'ok' && body?.db === 'd1'
  if (!res.ok || (!isLegacyHealthy && !isWorkerHealthy)) {
    return { status: 'still_maintenance', payload }
  }

  if (options.requireNewBundle) {
    const currentSrc =
      options.currentBundleSrc !== undefined ? options.currentBundleSrc : getCurrentModuleScriptSrc()
    if (!currentSrc) return { status: 'still_maintenance' }
    try {
      const htmlRes = await fetchWithTimeout(
        fetchImpl,
        options.appOriginUrl ?? '/',
        { method: 'GET', cache: 'no-store', headers: { Accept: 'text/html' } },
        timeoutMs,
        options.signal,
      )
      if (!htmlRes.ok || htmlRes.headers.get('X-WriteBuddy-Maintenance') === '1') {
        return { status: 'still_maintenance' }
      }
      const nextSrc = extractModuleScriptSrcFromHtml(await htmlRes.text())
      if (!nextSrc || nextSrc === currentSrc) return { status: 'still_maintenance' }
    } catch {
      return { status: 'still_maintenance' }
    }
  }

  return { status: 'restored' }
}
