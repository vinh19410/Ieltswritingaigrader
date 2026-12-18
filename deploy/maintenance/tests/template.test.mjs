import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { describe, it } from 'node:test'
import { buildStaticMaintenanceHtml } from '../scripts/build-html.mjs'
import { DEFAULT_MESSAGE_EN, DEFAULT_MESSAGE_VI } from '../src/config.js'
import { sanitizeRelativeLoginUrl } from '../src/security.js'
import { I18N_DICTIONARY } from '../src/template-client-script.js'
import { DEFAULT_TEMPLATE_CONFIG, renderMaintenanceHtml } from '../src/template.js'

describe('Maintenance HTML Template & Caddyfile (EDGE-16..EDGE-19 + P1-02 + P2-02 + P3-01)', () => {
  it('EDGE-16 & P1-02: escapes HTML/script XSS, strips unsafe URL schemes, and blocks control-char open redirects', () => {
    assert.equal(sanitizeRelativeLoginUrl('/\t/evil.com'), '/sign-in')
    assert.equal(sanitizeRelativeLoginUrl('/\n/evil.com'), '/sign-in')
    assert.equal(sanitizeRelativeLoginUrl('/\r/evil.com'), '/sign-in')
    assert.equal(sanitizeRelativeLoginUrl('//evil.com/login'), '/sign-in')
    assert.equal(sanitizeRelativeLoginUrl('/\\evil.com/login'), '/sign-in')
    assert.equal(sanitizeRelativeLoginUrl('/sign-in?next=%2Fquestions#top'), '/sign-in?next=%2Fquestions#top')

    const html = renderMaintenanceHtml({
      appName: '<script>alert(1)</script>',
      messageVi: '</script><img src=x onerror=alert(1)>',
      statusUrl: 'javascript:alert(1)',
      supportEmail: 'bad<email>@x',
      loginUrl: '/\t/evil.com',
    })

    assert.doesNotMatch(html, /<script>alert\(1\)<\/script>/)
    assert.doesNotMatch(html, /<\/script><img/i)
    assert.doesNotMatch(html, /javascript:alert/i)
    assert.match(html, /&lt;script&gt;alert\(1\)&lt;\/script&gt;/)
    assert.match(html, /\\u003c\/script\\u003e\\u003cimg/)
    assert.match(html, /id="signin-cta" class="btn-signin" href="\/sign-in"/)
  })

  it('EDGE-17 & P3-01: uses WriteBuddy #6366F1 W logo, has no fake email, and renders SSR EN when defaultLang=en', () => {
    const html = renderMaintenanceHtml(DEFAULT_TEMPLATE_CONFIG)
    assert.match(html, /fill="#6366F1"/)
    assert.match(html, /M5\.5 9L9\.5 23L14 15L18\.5 23L22\.5 9/)
    assert.doesNotMatch(html, /support@writebuddy/i)
    assert.doesNotMatch(html, /mailto:/)
    assert.match(html, /class="site-footer footer--centered"/)
    assert.match(html, /class="support-links is-hidden"/)

    const enHtml = renderMaintenanceHtml({ defaultLang: 'en' })
    assert.match(enHtml, /<html lang="en">/)
    assert.match(enHtml, /<title>Scheduled Maintenance — WriteBuddy<\/title>/)
    assert.match(enHtml, /<h1 id="hero-headline">We&#39;re upgrading to Cloudflare<\/h1>/)
    assert.match(enHtml, /JavaScript is disabled\./)
    assert.match(enHtml, /id="check-btn-label">Check Status<\/span>/)
  })

  it('EDGE-18 & P2-03: static public/maintenance.html matches generator, passes CSP/offline audit, and manages timer lifecycle', () => {
    const fileUrl = new URL('../public/maintenance.html', import.meta.url)
    const actual = readFileSync(fileUrl, 'utf8')
    const expected = buildStaticMaintenanceHtml()

    assert.equal(actual, expected)
    assert.ok(actual.startsWith('<!DOCTYPE html>'))
    assert.ok(Buffer.byteLength(actual, 'utf8') <= 60 * 1024)
    assert.match(actual, /if\(state==='restored'\)\{stopTimer\(\)/)
    assert.match(actual, /if\(!timer\)\{timer=setInterval\(updateEta,1000\);\}/)

    const markupOnly = actual
      .replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, '')
      .replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi, '')
    const htmlNoXmlns = actual.replace(/xmlns="http:\/\/www\.w3\.org\/2000\/svg"/g, '')

    assert.doesNotMatch(htmlNoXmlns, /<script[^>]+src=/i)
    assert.doesNotMatch(htmlNoXmlns, /<link[^>]+rel=["']?stylesheet/i)
    assert.doesNotMatch(htmlNoXmlns, /https?:\/\/[^\s"'<>]+/i)
    assert.doesNotMatch(htmlNoXmlns, /@import\s+url\(/i)
    assert.doesNotMatch(markupOnly, /\bon[a-z]+\s*=/i)
    assert.doesNotMatch(markupOnly, /\bstyle\s*=\s*["']/i)
  })

  it('EDGE-19 & P2-02: Caddyfile.maintenance.example hoists matchers for Caddy v2.0+ and includes all required directives', () => {
    const caddy = readFileSync(new URL('../Caddyfile.maintenance.example', import.meta.url), 'utf8')
    const requiredSnippets = [
      'api.writebuddy.io.vn',
      'maintenance.flag',
      'X-WriteBuddy-Maintenance',
      'Access-Control-Expose-Headers',
      'Cache-Control',
      'no-store',
      '"maintenance":true',
      '/_maintenance/status',
      '503',
      'trusted_proxies',
      'Permissions-Policy',
    ]
    for (const snippet of requiredSnippets) {
      assert.ok(caddy.includes(snippet), `Missing Caddyfile directive: ${snippet}`)
    }
    assert.match(caddy, /^\s{2}@flag_exists \{/m)
    assert.match(caddy, /^\s{2}@preflight \{/m)
    assert.match(caddy, /v2\.4\+/)
    assert.match(caddy, /v2\.5\.1\+/)
  })

  it('R1-P2 & R1-P3: syncs VI/EN body copy with apps/web i18n and enforces Edge a11y + restored Hero SVG + hover CSS', () => {
    const webVi = JSON.parse(readFileSync(new URL('../../../apps/web/src/i18n/locales/vi/maintenance.json', import.meta.url), 'utf8'))
    const webEn = JSON.parse(readFileSync(new URL('../../../apps/web/src/i18n/locales/en/maintenance.json', import.meta.url), 'utf8'))

    assert.equal(DEFAULT_MESSAGE_VI, webVi.hero.body)
    assert.equal(DEFAULT_MESSAGE_EN, webEn.hero.body)
    assert.equal(I18N_DICTIONARY.vi.body, webVi.hero.body)
    assert.equal(I18N_DICTIONARY.en.body, webEn.hero.body)

    const viHtml = renderMaintenanceHtml({ defaultLang: 'vi', step: 2 })
    assert.ok(viHtml.includes(webVi.hero.body))
    assert.match(viHtml, /<p id="eta-digits" class="eta-digits" aria-live="off">/)
    assert.match(viHtml, /<nav id="stepper-nav" aria-label="Tiến độ chuyển đổi hạ tầng">\s*<ol id="stepper-list" class="stepper">/)
    assert.doesNotMatch(viHtml, /<ol[^>]*aria-label=/)
    assert.match(viHtml, /\.sr-only\s*\{[^}]*clip-path:\s*inset\(50%\)/)
    assert.match(viHtml, /<span id="step-sr-1" class="sr-only">Hoàn thành<\/span>/)
    assert.match(viHtml, /<span id="step-sr-2" class="sr-only"><\/span>/)
    assert.match(viHtml, /<span id="step-sr-3" class="sr-only">Sắp tới<\/span>/)
    assert.match(viHtml, /<div class="restored-box" role="status" aria-live="polite" aria-atomic="true">\s*<p id="restored-title" class="restored-title"><\/p>\s*<p id="restored-body"><\/p>\s*<\/div>/)
    assert.doesNotMatch(viHtml, /\.restored-box\s*\{\s*display:\s*none/)
    assert.match(viHtml, /class="svg-core-mark svg-core-bolt"/)
    assert.match(viHtml, /class="svg-core-check"/)
    assert.match(viHtml, /\[data-state="restored"\] \.svg-core-bolt\s*\{\s*display:\s*none;?\s*\}/)
    assert.match(viHtml, /\[data-state="restored"\] \.svg-core-check\s*\{\s*display:\s*inline;?\s*\}/)
    assert.match(viHtml, /\[data-state="restored"\] \.svg-cloud-halo\s*\{\s*fill:\s*var\(--status-ok-bg\);\s*animation:\s*none;?\s*\}/)
    assert.match(viHtml, /\[data-state="restored"\] \.svg-cloud-core,\s*\[data-state="restored"\] \.svg-led-amber,\s*\[data-state="restored"\] \.svg-packet\s*\{\s*fill:\s*var\(--status-ok-solid\);\s*animation:\s*none;?\s*\}/)
    assert.match(viHtml, /\[data-state="restored"\] \.svg-flow-line,\s*\[data-state="restored"\] \.svg-arrow,\s*\[data-state="restored"\] \.svg-cloud-body\s*\{\s*stroke:\s*var\(--status-ok-solid\);\s*animation:\s*none;?\s*\}/)
    assert.match(viHtml, /\.btn-signin:hover\s*\{\s*background:\s*var\(--status-ok-hover\);?\s*\}/)

    const enHtml = renderMaintenanceHtml({ defaultLang: 'en', step: 2 })
    assert.ok(enHtml.includes(webEn.hero.body))
    assert.match(enHtml, /<nav id="stepper-nav" aria-label="Migration progress">/)
    assert.match(enHtml, /<span id="step-sr-1" class="sr-only">Completed<\/span>/)
    assert.match(enHtml, /<span id="step-sr-3" class="sr-only">Upcoming<\/span>/)
  })
})
