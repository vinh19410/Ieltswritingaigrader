import { normalizePath } from './config.js'

export const NO_STORE = 'no-store, no-cache, must-revalidate, max-age=0'

export const CORS_EXPOSE_HEADERS =
  'X-RateLimit-Remaining, X-RateLimit-Reset, X-RateLimit-Limit, X-WriteBuddy-Maintenance, Retry-After'

export const CORS_ALLOW_HEADERS =
  'Authorization, Content-Type, Idempotency-Key, X-Maintenance-Bypass, ngrok-skip-browser-warning, x-captcha-response'

export function baseHeaders(extra = {}) {
  return {
    'Cache-Control': NO_STORE,
    Pragma: 'no-cache',
    Expires: '0',
    'X-Content-Type-Options': 'nosniff',
    'X-Frame-Options': 'DENY',
    'Referrer-Policy': 'no-referrer',
    'Permissions-Policy': 'camera=(), microphone=(), geolocation=()',
    ...extra,
  }
}

export function getCorsHeaders(request, config, isPreflight = false) {
  const origin = request.headers.get('Origin')
  if (!origin || !config.corsAllowOrigins.some((o) => o.toLowerCase() === origin.toLowerCase())) {
    return {}
  }
  const headers = {
    'Access-Control-Allow-Origin': origin,
    'Access-Control-Allow-Credentials': 'true',
    'Access-Control-Expose-Headers': CORS_EXPOSE_HEADERS,
  }
  if (isPreflight) {
    headers['Access-Control-Allow-Methods'] = 'GET, POST, PUT, PATCH, DELETE, OPTIONS'
    headers['Access-Control-Allow-Headers'] = CORS_ALLOW_HEADERS
  }
  return headers
}

export function wantsJsonResponse(request, url, config) {
  const host = url.hostname.toLowerCase()
  if (config.apiHosts.some((h) => h.toLowerCase() === host)) return true
  const method = request.method.toUpperCase()
  if (method !== 'GET' && method !== 'HEAD') return true
  const path = normalizePath(url.pathname)
  if (path === '/api' || path.startsWith('/api/')) return true
  if ((request.headers.get('X-Requested-With') || '').toLowerCase() === 'xmlhttprequest') return true
  const dest = (request.headers.get('Sec-Fetch-Dest') || '').toLowerCase()
  const mode = (request.headers.get('Sec-Fetch-Mode') || '').toLowerCase()
  if (dest === 'empty' && (mode === 'cors' || mode === 'same-origin')) return true
  const accept = (request.headers.get('Accept') || '').toLowerCase()
  const jsonIdx = accept.search(/application\/json|\+json/)
  if (jsonIdx !== -1) {
    const htmlIdx = accept.indexOf('text/html')
    if (htmlIdx === -1 || jsonIdx < htmlIdx) return true
  }
  return false
}

export function buildCspHeader(nonce) {
  return [
    "default-src 'none'",
    `style-src 'nonce-${nonce}'`,
    `script-src 'nonce-${nonce}'`,
    "img-src 'self' data:",
    "connect-src 'self'",
    "frame-ancestors 'none'",
    "base-uri 'none'",
    "form-action 'none'",
  ].join('; ')
}
