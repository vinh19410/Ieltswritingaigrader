const EMAIL_RE = /^[^\s@<>"]+@[^\s@<>"]+\.[^\s@<>"]+$/
const HTML_ESCAPE_MAP = {
  '&': '&amp;',
  '<': '&lt;',
  '>': '&gt;',
  '"': '&quot;',
  "'": '&#39;',
  '`': '&#96;',
}

export function escapeHtml(value) {
  return String(value ?? '').replace(/[&<>"'`]/g, (ch) => HTML_ESCAPE_MAP[ch])
}

export function serializeJsonForScript(value) {
  return JSON.stringify(value)
    .replace(/</g, '\\u003c')
    .replace(/>/g, '\\u003e')
    .replace(/&/g, '\\u0026')
    .replace(/\u2028/g, '\\u2028')
    .replace(/\u2029/g, '\\u2029')
}

export function sanitizeExternalUrl(raw) {
  if (typeof raw !== 'string') return ''
  const trimmed = raw.trim()
  if (!trimmed) return ''
  try {
    const parsed = new URL(trimmed)
    return parsed.protocol === 'https:' || parsed.protocol === 'http:' ? parsed.toString() : ''
  } catch {
    return ''
  }
}

export function sanitizeSupportEmail(raw) {
  if (typeof raw !== 'string') return ''
  const trimmed = raw.trim()
  return EMAIL_RE.test(trimmed) ? trimmed : ''
}

export function sanitizeRelativeLoginUrl(raw) {
  if (typeof raw !== 'string') return '/sign-in'
  const trimmed = raw.trim()
  if (
    !trimmed ||
    /[\u0000-\u001f\u007f\\]/.test(trimmed) ||
    !trimmed.startsWith('/') ||
    trimmed.startsWith('//')
  ) {
    return '/sign-in'
  }
  try {
    const parsed = new URL(trimmed, 'https://writebuddy.invalid')
    if (parsed.origin !== 'https://writebuddy.invalid' || parsed.pathname.startsWith('//')) {
      return '/sign-in'
    }
    return `${parsed.pathname}${parsed.search}${parsed.hash}`
  } catch {
    return '/sign-in'
  }
}

export function generateCspNonce() {
  const bytes = new Uint8Array(16)
  crypto.getRandomValues(bytes)
  let binary = ''
  for (let i = 0; i < bytes.length; i += 1) {
    binary += String.fromCharCode(bytes[i])
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '')
}

async function sha256Bytes(text) {
  const data = new TextEncoder().encode(text)
  const digest = await crypto.subtle.digest('SHA-256', data)
  return new Uint8Array(digest)
}

export async function sha256Hex(text) {
  const bytes = await sha256Bytes(text)
  let hex = ''
  for (let i = 0; i < bytes.length; i += 1) {
    hex += bytes[i].toString(16).padStart(2, '0')
  }
  return hex
}

export async function timingSafeEqualString(candidate, expected) {
  if (
    typeof candidate !== 'string' ||
    typeof expected !== 'string' ||
    expected.trim().length === 0 ||
    candidate.length === 0
  ) {
    return false
  }
  const [hashA, hashB] = await Promise.all([sha256Bytes(candidate), sha256Bytes(expected)])
  let diff = 0
  for (let i = 0; i < hashA.length; i += 1) {
    diff |= hashA[i] ^ hashB[i]
  }
  return diff === 0
}

export async function deriveBypassCookieToken(secret) {
  if (typeof secret !== 'string' || secret.trim().length === 0) return ''
  return sha256Hex(`wb-maintenance-bypass-v1:${secret}`)
}

export function parseCookieHeader(cookieHeader) {
  const cookies = new Map()
  if (typeof cookieHeader !== 'string' || !cookieHeader) return cookies
  for (const part of cookieHeader.split(';')) {
    const idx = part.indexOf('=')
    if (idx <= 0) continue
    const name = part.slice(0, idx).trim()
    const rawVal = part.slice(idx + 1).trim()
    if (!name) continue
    try {
      cookies.set(name, decodeURIComponent(rawVal))
    } catch {
      cookies.set(name, rawVal)
    }
  }
  return cookies
}

export function sanitizeSameOriginLocation(rawPathname, searchParams, bypassParamName = 'maintenance_bypass') {
  const cleanedPath = String(rawPathname || '/')
    .replace(/\\/g, '/')
    .replace(/^\/+/, '/')
  const safePath = cleanedPath.startsWith('/') ? cleanedPath : `/${cleanedPath}`
  const nextParams = new URLSearchParams(searchParams)
  nextParams.delete(bypassParamName)
  const qs = nextParams.toString()
  return qs ? `${safePath}?${qs}` : safePath
}
