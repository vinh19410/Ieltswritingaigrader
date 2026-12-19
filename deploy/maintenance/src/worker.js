import { maybeBlockLegacyWebhook } from './block-legacy-webhook.js'
import {
  DEFAULT_MESSAGE_EN,
  DEFAULT_MESSAGE_VI,
  computeRetryAfter,
  matchesLoginPaths,
  normalizePath,
  resolveConfig,
} from './config.js'
import { checkEdgeRateLimit } from './edge-rate-limit.js'
import { baseHeaders, buildCspHeader, getCorsHeaders, wantsJsonResponse } from './http-headers.js'
import {
  deriveBypassCookieToken,
  generateCspNonce,
  parseCookieHeader,
  sanitizeSameOriginLocation,
  timingSafeEqualString,
} from './security.js'
import { renderMaintenanceHtml } from './template.js'

const BYPASS_COOKIE = 'wb_maintenance_bypass'
const BYPASS_PARAM = 'maintenance_bypass'
const BYPASS_HEADER = 'x-maintenance-bypass'

function buildStatusResponse(request, config) {
  const body = JSON.stringify({
    maintenance: config.maintenanceMode,
    estimatedEndTime: config.estimatedEndTime,
    step: config.step,
    totalSteps: config.totalSteps,
    serverTime: new Date().toISOString(),
  })
  return new Response(request.method.toUpperCase() === 'HEAD' ? null : body, {
    status: 200,
    headers: baseHeaders({
      'Content-Type': 'application/json; charset=utf-8',
      Vary: 'Origin',
      ...getCorsHeaders(request, config),
    }),
  })
}

function isBypassIpAllowed(request, config) {
  const cfIp = (request.headers.get('CF-Connecting-IP') || '').trim().toLowerCase()
  return Boolean(cfIp && config.bypassIps.includes(cfIp))
}

async function checkTokenBypass(request, url, config) {
  const secret = config.bypassSecret.trim()
  if (url.searchParams.has(BYPASS_PARAM)) {
    const candidate = url.searchParams.get(BYPASS_PARAM) || ''
    if (secret && (await timingSafeEqualString(candidate, secret))) {
      const token = await deriveBypassCookieToken(secret)
      const location = sanitizeSameOriginLocation(url.pathname, url.searchParams, BYPASS_PARAM)
      return {
        action: 'redirect',
        response: new Response(null, {
          status: 302,
          headers: baseHeaders({
            Location: location,
            'Set-Cookie': `${BYPASS_COOKIE}=${token}; HttpOnly; Secure; SameSite=Lax; Path=/; Max-Age=3600`,
          }),
        }),
      }
    }
    return { action: 'deny' }
  }

  if (secret) {
    const cookieVal = parseCookieHeader(request.headers.get('Cookie') || '').get(BYPASS_COOKIE) || ''
    if (cookieVal && (await timingSafeEqualString(cookieVal, await deriveBypassCookieToken(secret)))) {
      return { action: 'allow' }
    }
    const headerVal = request.headers.get(BYPASS_HEADER) || ''
    if (headerVal && (await timingSafeEqualString(headerVal, secret))) {
      return { action: 'allow' }
    }
  }

  return { action: 'none' }
}

function buildMaintenance503(request, url, config) {
  const retryAfter = computeRetryAfter(config.estimatedEndTime)
  const isHead = request.method.toUpperCase() === 'HEAD'
  const headers = baseHeaders({
    'X-WriteBuddy-Maintenance': '1',
    'Retry-After': String(retryAfter),
    'X-Robots-Tag': 'noindex, nofollow',
    Vary: 'Accept, Origin',
    ...getCorsHeaders(request, config),
  })

  if (wantsJsonResponse(request, url, config)) {
    const payload = JSON.stringify({
      maintenance: true,
      status: 'maintenance',
      code: 'SERVICE_UNAVAILABLE',
      message: config.messageVi || DEFAULT_MESSAGE_VI,
      messageEn: config.messageEn || DEFAULT_MESSAGE_EN,
      estimatedEndTime: config.estimatedEndTime,
      retryAfter,
      step: config.step,
      totalSteps: config.totalSteps,
    })
    return new Response(isHead ? null : payload, {
      status: 503,
      headers: { ...headers, 'Content-Type': 'application/json; charset=utf-8' },
    })
  }

  const nonce = generateCspNonce()
  return new Response(isHead ? null : renderMaintenanceHtml(config, { nonce }), {
    status: 503,
    headers: {
      ...headers,
      'Content-Type': 'text/html; charset=utf-8',
      'Content-Security-Policy': buildCspHeader(nonce),
    },
  })
}

async function dispatchToBackend(request, url, env, config, originFetch) {
  const rateLimited = await checkEdgeRateLimit(request, url, env, config)
  if (rateLimited) return rateLimited

  if (config.activeBackend === 'hono' && env.HONO_API && typeof env.HONO_API.fetch === 'function') {
    return env.HONO_API.fetch(request)
  }

  return originFetch(request)
}

export async function handleMaintenanceRequest(request, env = {}, originFetch = fetch) {
  const url = new URL(request.url)
  const method = request.method.toUpperCase()
  const config = await resolveConfig(env)

  const legacyBlocked = maybeBlockLegacyWebhook(request, url, config)
  if (legacyBlocked) return legacyBlocked

  if (normalizePath(url.pathname) === '/_maintenance/status' && (method === 'GET' || method === 'HEAD')) {
    return buildStatusResponse(request, config)
  }
  if (!config.maintenanceMode) {
    return dispatchToBackend(request, url, env, config, originFetch)
  }

  // Allowlist Ops IPs (CF-Connecting-IP only) and out-of-scope login routes BEFORE CORS preflight interception
  if (isBypassIpAllowed(request, config)) {
    return dispatchToBackend(request, url, env, config, originFetch)
  }
  if (config.scope === 'login' && !matchesLoginPaths(url.pathname, config.loginPaths)) {
    return dispatchToBackend(request, url, env, config, originFetch)
  }

  if (method === 'OPTIONS') {
    return new Response(null, {
      status: 204,
      headers: baseHeaders({ Vary: 'Origin', ...getCorsHeaders(request, config, true) }),
    })
  }

  const bypass = await checkTokenBypass(request, url, config)
  if (bypass.action === 'redirect') return bypass.response
  if (bypass.action === 'allow') {
    return dispatchToBackend(request, url, env, config, originFetch)
  }
  if (bypass.action === 'deny') return buildMaintenance503(request, url, config)

  return buildMaintenance503(request, url, config)
}

export default {
  async fetch(request, env) {
    return handleMaintenanceRequest(request, env, fetch)
  },
}
