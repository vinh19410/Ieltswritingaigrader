import { normalizePath } from './config.js'
import { baseHeaders, getCorsHeaders } from './http-headers.js'

const LEGACY_SEPAY_PATH = '/sepay-payment'

export function isLegacySepayWebhookRequest(request, url) {
  return (
    request.method.toUpperCase() === 'POST' &&
    normalizePath(url.pathname) === LEGACY_SEPAY_PATH
  )
}

export function maybeBlockLegacyWebhook(request, url, config) {
  if (!isLegacySepayWebhookRequest(request, url)) {
    return null
  }

  return new Response(
    JSON.stringify({
      error: 'GONE',
      message: 'Legacy /sepay-payment webhook has been permanently removed. Use /payment/webhook/sepay.',
    }),
    {
      status: 410,
      headers: baseHeaders({
        'Content-Type': 'application/json; charset=utf-8',
        Vary: 'Origin',
        ...getCorsHeaders(request, config),
      }),
    },
  )
}
