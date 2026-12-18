export const MAINTENANCE_BYPASS_STORAGE_KEY = 'wb_maintenance_bypass'
export const MAINTENANCE_BYPASS_QUERY_PARAM = 'maintenance_bypass'

const EMAIL_RE = /^[^\s@<>"]+@[^\s@<>"]+\.[^\s@<>"]+$/
const MAX_MESSAGE_LEN = 500
let inMemoryBypassKey: string | null = null

export interface MaintenanceEnvConfig {
  enabled: boolean
  endTimeIso: string | null
  step: number
  messageVi: string
  messageEn: string
  supportEmail: string
  supportUrl: string
  bypassKey: string
}

export type MaintenanceEtaMode = 'no-eta' | 'countdown' | 'overrun'

export interface MaintenanceEtaSnapshot {
  mode: MaintenanceEtaMode
  hours: string
  minutes: string
  seconds: string
  endTimeIso: string | null
}

export interface MaintenanceBypassRuntime {
  location?: Pick<Location, 'pathname' | 'search' | 'hash'>
  history?: Pick<History, 'replaceState'>
  sessionStorage?: Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>
}

export interface MaintenanceBypassEvaluation {
  active: boolean
  action: 'persist' | 'clear' | 'none'
}

function readTrimmedString(value: unknown, maxLen?: number): string {
  if (typeof value !== 'string') return ''
  const trimmed = value.trim()
  return maxLen && trimmed.length > maxLen ? trimmed.slice(0, maxLen) : trimmed
}

export function clampMaintenanceStep(value: unknown, fallback = 2): number {
  const parsed =
    typeof value === 'number'
      ? Math.trunc(value)
      : typeof value === 'string' && value.trim().length > 0
        ? Number.parseInt(value.trim(), 10)
        : Number.NaN
  return Number.isFinite(parsed) ? Math.min(4, Math.max(1, parsed)) : fallback
}

export function sanitizeIsoTimestamp(value: unknown): string | null {
  const trimmed = readTrimmedString(value)
  return trimmed && Number.isFinite(Date.parse(trimmed)) ? trimmed : null
}

export function sanitizeSupportEmail(value: unknown): string {
  const trimmed = readTrimmedString(value, 254)
  return EMAIL_RE.test(trimmed) ? trimmed : ''
}

export function sanitizeSupportUrl(value: unknown): string {
  const trimmed = readTrimmedString(value, 1024)
  if (!trimmed) return ''
  try {
    const parsed = new URL(trimmed)
    return parsed.protocol === 'https:' || parsed.protocol === 'http:' ? parsed.toString() : ''
  } catch {
    return ''
  }
}

export function parseMaintenanceEnv(env: Record<string, unknown> = {}): MaintenanceEnvConfig {
  const rawMode = env.VITE_MAINTENANCE_MODE
  const enabled =
    rawMode === true || (typeof rawMode === 'string' && rawMode.trim().toLowerCase() === 'true')
  return {
    enabled,
    endTimeIso: sanitizeIsoTimestamp(env.VITE_MAINTENANCE_END_TIME),
    step: clampMaintenanceStep(env.VITE_MAINTENANCE_STEP, 2),
    messageVi: readTrimmedString(env.VITE_MAINTENANCE_MESSAGE_VI, MAX_MESSAGE_LEN),
    messageEn: readTrimmedString(env.VITE_MAINTENANCE_MESSAGE_EN, MAX_MESSAGE_LEN),
    supportEmail: sanitizeSupportEmail(env.VITE_MAINTENANCE_SUPPORT_EMAIL),
    supportUrl: sanitizeSupportUrl(env.VITE_MAINTENANCE_SUPPORT_URL),
    bypassKey: readTrimmedString(env.VITE_MAINTENANCE_BYPASS_KEY, 256),
  }
}

export function getMaintenanceEnvConfig(): MaintenanceEnvConfig {
  const rawEnv =
    typeof import.meta !== 'undefined' && import.meta.env
      ? (import.meta.env as Record<string, unknown>)
      : {}
  return parseMaintenanceEnv(rawEnv)
}

function getRuntimeHandles(runtime?: MaintenanceBypassRuntime) {
  const win = typeof window !== 'undefined' ? window : undefined
  let storage: Pick<Storage, 'getItem' | 'setItem' | 'removeItem'> | undefined
  try {
    storage = runtime?.sessionStorage ?? win?.sessionStorage
  } catch {
    storage = undefined
  }
  return { loc: runtime?.location ?? win?.location, hist: runtime?.history ?? win?.history, storage }
}

function stripBypassQueryParam(
  loc?: Pick<Location, 'pathname' | 'search' | 'hash'>,
  hist?: Pick<History, 'replaceState'>,
): void {
  if (!loc || !hist || typeof hist.replaceState !== 'function') return
  const params = new URLSearchParams(loc.search)
  if (!params.has(MAINTENANCE_BYPASS_QUERY_PARAM)) return
  params.delete(MAINTENANCE_BYPASS_QUERY_PARAM)
  const qs = params.toString()
  try {
    hist.replaceState(null, '', `${loc.pathname}${qs ? `?${qs}` : ''}${loc.hash ?? ''}`)
  } catch { /* ignore history restrictions */ }
}

export function readMaintenanceBypass(
  config: Pick<MaintenanceEnvConfig, 'bypassKey'>,
  runtime?: MaintenanceBypassRuntime,
): MaintenanceBypassEvaluation {
  const expectedKey = config.bypassKey.trim()
  if (expectedKey.length === 0) return { active: false, action: 'none' }

  const { loc, storage } = getRuntimeHandles(runtime)
  if (loc) {
    const queryValue = new URLSearchParams(loc.search).get(MAINTENANCE_BYPASS_QUERY_PARAM)
    if (queryValue !== null) {
      if (queryValue === 'clear') return { active: false, action: 'clear' }
      if (queryValue === expectedKey) return { active: true, action: 'persist' }
      return { active: false, action: 'none' }
    }
  }
  if (!runtime && inMemoryBypassKey === expectedKey) return { active: true, action: 'none' }
  try {
    return { active: storage?.getItem(MAINTENANCE_BYPASS_STORAGE_KEY) === expectedKey, action: 'none' }
  } catch {
    return { active: false, action: 'none' }
  }
}

export function applyMaintenanceBypassEffect(
  config: Pick<MaintenanceEnvConfig, 'bypassKey'>,
  action: MaintenanceBypassEvaluation['action'],
  runtime?: MaintenanceBypassRuntime,
): void {
  if (action === 'none') return
  const expectedKey = config.bypassKey.trim()
  if (expectedKey.length === 0) return
  if (!runtime) inMemoryBypassKey = action === 'persist' ? expectedKey : null
  const { loc, hist, storage } = getRuntimeHandles(runtime)
  try {
    if (action === 'clear') storage?.removeItem(MAINTENANCE_BYPASS_STORAGE_KEY)
    if (action === 'persist') storage?.setItem(MAINTENANCE_BYPASS_STORAGE_KEY, expectedKey)
  } catch { /* ignore storage quota / private-browsing errors */ }
  stripBypassQueryParam(loc, hist)
}

export function resolveMaintenanceBypass(
  config: Pick<MaintenanceEnvConfig, 'bypassKey'>,
  runtime?: MaintenanceBypassRuntime,
): boolean {
  const result = readMaintenanceBypass(config, runtime)
  applyMaintenanceBypassEffect(config, result.action, runtime)
  return result.active
}

export function computeMaintenanceEta(
  endTimeIso: string | null,
  nowMs: number = Date.now(),
): MaintenanceEtaSnapshot {
  const endMs = endTimeIso ? Date.parse(endTimeIso) : Number.NaN
  if (!endTimeIso || !Number.isFinite(endMs)) {
    return { mode: 'no-eta', hours: '00', minutes: '00', seconds: '00', endTimeIso: null }
  }
  const remainingMs = endMs - nowMs
  if (remainingMs <= 0) {
    return { mode: 'overrun', hours: '00', minutes: '00', seconds: '00', endTimeIso }
  }
  const totalSec = Math.ceil(remainingMs / 1000)
  return {
    mode: 'countdown',
    hours: String(Math.floor(totalSec / 3600)).padStart(2, '0'),
    minutes: String(Math.floor((totalSec % 3600) / 60)).padStart(2, '0'),
    seconds: String(totalSec % 60).padStart(2, '0'),
    endTimeIso,
  }
}
