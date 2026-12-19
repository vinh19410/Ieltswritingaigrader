import { normalizePath } from './config.js'
import { baseHeaders, getCorsHeaders } from './http-headers.js'

const EXEMPT_EXACT_PATHS = new Set([
  '/health',
  '/version',
  '/_maintenance/status',
  '/payment/webhook/sepay',
  '/clerk-webhook',
])

const SHARED_COMMENTS_RE = /^\/shared-submissions\/[^/]+\/comments(\/|$)/
const STRICT_COMMENT_METHODS = new Set(['POST', 'PATCH', 'DELETE'])
const DEFAULT_RETRY_AFTER_SEC = 60

export function isRateLimitExemptPath(pathname) {
  const path = normalizePath(pathname)
  if (EXEMPT_EXACT_PATHS.has(path)) return true
  return path === '/internal' || path.startsWith('/internal/')
}

export function isStrictRateLimitPath(pathname, method = 'GET') {
  const path = normalizePath(pathname)
  const upperMethod = String(method || '').toUpperCase()
  if (path === '/email-leads' || path.startsWith('/email-leads/')) {
    return upperMethod === 'POST'
  }
  if (SHARED_COMMENTS_RE.test(path)) {
    return STRICT_COMMENT_METHODS.has(upperMethod)
  }
  return false
}

function hasLimiter(binding) {
  return Boolean(binding && typeof binding.limit === 'function')
}

function resolveClientKey(request, scope) {
  const ip = (request.headers.get('CF-Connecting-IP') || '').trim().toLowerCase()
  return `${scope}:${ip || 'anonymous'}`
}

export async function checkEdgeRateLimit(request, url, env, config) {
  const method = request.method.toUpperCase()
  if (method === 'OPTIONS') return null
  if (isRateLimitExemptPath(url.pathname)) return null

  const strict = isStrictRateLimitPath(url.pathname, method)
  let limiter = null
  let scope = 'api'

  if (strict && hasLimiter(env.AUTH_STRICT_LIMITER)) {
    limiter = env.AUTH_STRICT_LIMITER
    scope = 'strict'
  } else if (hasLimiter(env.API_RATE_LIMITER)) {
    limiter = env.API_RATE_LIMITER
    scope = 'api'
  }

  if (!limiter) return null

  let outcome
  try {
    outcome = await limiter.limit({ key: resolveClientKey(request, scope) })
  } catch (err) {
    console.warn('Edge rate limiter failure (fail-open):', err instanceof Error ? err.message : String(err))
    return null
  }
  if (outcome?.success !== false) return null

  return new Response(
    JSON.stringify({
      error: 'TOO_MANY_REQUESTS',
      message: 'Rate limit exceeded. Please try again shortly.',
      retryAfter: DEFAULT_RETRY_AFTER_SEC,
    }),
    {
      status: 429,
      headers: baseHeaders({
        'Content-Type': 'application/json; charset=utf-8',
        'Retry-After': String(DEFAULT_RETRY_AFTER_SEC),
        Vary: 'Origin',
        ...getCorsHeaders(request, config),
      }),
    },
  )
}
