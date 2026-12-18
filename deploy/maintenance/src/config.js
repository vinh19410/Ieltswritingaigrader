import { sanitizeExternalUrl, sanitizeRelativeLoginUrl, sanitizeSupportEmail } from './security.js'

export const DEFAULT_LOGIN_PATHS = [
  '/sign-in',
  '/sign-up',
  '/sso-callback',
  '/login',
  '/signin',
  '/register',
  '/forgot-password',
  '/auth/*',
  '/oauth/*',
  '/api/auth/*',
]

export const DEFAULT_API_HOSTS = ['api.writebuddy.io.vn']
export const DEFAULT_CORS_ORIGINS = ['https://writebuddy.io.vn', 'https://app.writebuddy.vn']

export const DEFAULT_MESSAGE_VI =
  'Hệ thống WriteBuddy đang nâng cấp hạ tầng sang Cloudflare để cải thiện tốc độ và độ ổn định. Toàn bộ bài viết và dữ liệu của bạn vẫn an toàn. Vui lòng thử lại sau ít phút.'
export const DEFAULT_MESSAGE_EN =
  'WriteBuddy is migrating infrastructure to Cloudflare for better speed and reliability. Your essays and data remain completely safe. Please try again in a few minutes.'

export const DEFAULT_CONFIG = Object.freeze({
  maintenanceMode: false,
  scope: 'all',
  appName: 'WriteBuddy',
  defaultLang: 'vi',
  estimatedEndTime: null,
  step: 2,
  totalSteps: 4,
  messageVi: '',
  messageEn: '',
  supportEmail: '',
  statusUrl: '',
  loginUrl: '/sign-in',
  loginPaths: DEFAULT_LOGIN_PATHS,
  apiHosts: DEFAULT_API_HOSTS,
  corsAllowOrigins: DEFAULT_CORS_ORIGINS,
  bypassSecret: '',
  bypassIps: [],
})

function parseBool(value, fallback) {
  if (typeof value === 'boolean') return value
  if (typeof value === 'string') {
    const norm = value.trim().toLowerCase()
    if (norm === 'true' || norm === '1') return true
    if (norm === 'false' || norm === '0') return false
  }
  return fallback
}

function parseStep(value, fallback) {
  const num = typeof value === 'number' ? Math.trunc(value) : Number.parseInt(String(value ?? ''), 10)
  if (!Number.isFinite(num)) return fallback
  return Math.min(4, Math.max(1, num))
}

function parseIso(value, fallback) {
  if (value === null || value === '') return null
  if (typeof value !== 'string') return fallback
  const trimmed = value.trim()
  if (!trimmed) return null
  return Number.isFinite(Date.parse(trimmed)) ? trimmed : fallback
}

function parseList(value, fallback) {
  if (Array.isArray(value)) {
    const items = value.map((item) => String(item).trim()).filter(Boolean)
    return items.length > 0 ? items : fallback
  }
  if (typeof value === 'string') {
    const items = value.split(',').map((item) => item.trim()).filter(Boolean)
    return items.length > 0 ? items : fallback
  }
  return fallback
}

function parseString(value, fallback, maxLen = 500) {
  if (typeof value !== 'string') return fallback
  const trimmed = value.trim()
  return trimmed.length > maxLen ? trimmed.slice(0, maxLen) : trimmed
}

export function normalizePath(rawPath) {
  let decoded = String(rawPath || '/')
  try {
    decoded = decodeURIComponent(decoded)
  } catch {
    // Keep original path on malformed percent-encoding
  }
  const collapsed = decoded.replace(/\\+/g, '/').replace(/\/+/g, '/').toLowerCase()
  const withLead = collapsed.startsWith('/') ? collapsed : `/${collapsed}`
  return withLead.length > 1 ? withLead.replace(/\/+$/, '') : '/'
}

export function matchesLoginPaths(pathname, loginPaths = DEFAULT_LOGIN_PATHS) {
  const target = normalizePath(pathname)
  for (const rawRule of loginPaths) {
    if (typeof rawRule !== 'string' || !rawRule.trim()) continue
    const rule = rawRule.trim()
    if (rule.endsWith('/*')) {
      const prefix = normalizePath(rule.slice(0, -2))
      if (prefix === '/' || target === prefix || target.startsWith(`${prefix}/`)) return true
    } else if (target === normalizePath(rule)) {
      return true
    }
  }
  return false
}

export function computeRetryAfter(estimatedEndTime, nowMs = Date.now()) {
  if (!estimatedEndTime) return 300
  const endMs = Date.parse(estimatedEndTime)
  if (!Number.isFinite(endMs)) return 300
  const diffSec = Math.ceil((endMs - nowMs) / 1000)
  if (diffSec <= 0) return 300
  return Math.min(86400, Math.max(60, diffSec))
}

function applyOverlay(base, overlay, allowSecrets) {
  if (!overlay || typeof overlay !== 'object') return base
  const scopeRaw = typeof overlay.scope === 'string' ? overlay.scope.trim().toLowerCase() : ''
  const langRaw = typeof overlay.defaultLang === 'string' ? overlay.defaultLang.trim().toLowerCase() : ''
  return {
    ...base,
    maintenanceMode: parseBool(overlay.maintenanceMode, base.maintenanceMode),
    scope: scopeRaw === 'login' || scopeRaw === 'all' ? scopeRaw : base.scope,
    appName: parseString(overlay.appName, base.appName, 80) || base.appName,
    defaultLang: langRaw === 'en' || langRaw === 'vi' ? langRaw : base.defaultLang,
    estimatedEndTime:
      overlay.estimatedEndTime !== undefined
        ? parseIso(overlay.estimatedEndTime, base.estimatedEndTime)
        : base.estimatedEndTime,
    step: overlay.step !== undefined ? parseStep(overlay.step, base.step) : base.step,
    messageVi: overlay.messageVi !== undefined ? parseString(overlay.messageVi, base.messageVi) : base.messageVi,
    messageEn: overlay.messageEn !== undefined ? parseString(overlay.messageEn, base.messageEn) : base.messageEn,
    supportEmail:
      overlay.supportEmail !== undefined ? sanitizeSupportEmail(overlay.supportEmail) : base.supportEmail,
    statusUrl: overlay.statusUrl !== undefined ? sanitizeExternalUrl(overlay.statusUrl) : base.statusUrl,
    loginUrl: overlay.loginUrl !== undefined ? sanitizeRelativeLoginUrl(overlay.loginUrl) : base.loginUrl,
    loginPaths: overlay.loginPaths !== undefined ? parseList(overlay.loginPaths, base.loginPaths) : base.loginPaths,
    apiHosts: overlay.apiHosts !== undefined ? parseList(overlay.apiHosts, base.apiHosts) : base.apiHosts,
    corsAllowOrigins:
      overlay.corsAllowOrigins !== undefined
        ? parseList(overlay.corsAllowOrigins, base.corsAllowOrigins)
        : base.corsAllowOrigins,
    bypassSecret: allowSecrets ? parseString(overlay.bypassSecret, base.bypassSecret, 256) : base.bypassSecret,
    bypassIps: allowSecrets
      ? parseList(overlay.bypassIps, base.bypassIps).map((ip) => ip.toLowerCase())
      : base.bypassIps,
  }
}

export async function resolveConfig(env = {}) {
  const fromEnv = applyOverlay(
    { ...DEFAULT_CONFIG },
    {
      maintenanceMode: env.MAINTENANCE_MODE,
      scope: env.MAINTENANCE_SCOPE,
      appName: env.APP_NAME,
      defaultLang: env.DEFAULT_LANG,
      estimatedEndTime: env.ESTIMATED_END_TIME,
      step: env.MAINTENANCE_STEP,
      messageVi: env.MESSAGE_VI,
      messageEn: env.MESSAGE_EN,
      supportEmail: env.SUPPORT_EMAIL,
      statusUrl: env.STATUS_URL,
      loginUrl: env.LOGIN_URL,
      loginPaths: env.LOGIN_PATHS,
      apiHosts: env.API_HOSTS,
      corsAllowOrigins: env.CORS_ALLOW_ORIGINS,
      bypassSecret: env.BYPASS_SECRET,
      bypassIps: env.BYPASS_IPS,
    },
    true,
  )

  if (!env.MAINTENANCE_KV || typeof env.MAINTENANCE_KV.get !== 'function') {
    return fromEnv
  }

  try {
    const raw = await env.MAINTENANCE_KV.get('maintenance_config')
    if (!raw) return fromEnv
    const parsed = typeof raw === 'string' ? JSON.parse(raw) : raw
    return applyOverlay(fromEnv, parsed, false)
  } catch {
    return fromEnv
  }
}
