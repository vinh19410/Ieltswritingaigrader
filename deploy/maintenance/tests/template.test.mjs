import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { describe, it } from 'node:test'
import { buildStaticMaintenanceHtml } from '../scripts/build-html.mjs'
import { sanitizeRelativeLoginUrl } from '../src/security.js'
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
  })
})
