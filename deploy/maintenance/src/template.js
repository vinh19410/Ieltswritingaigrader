import { DEFAULT_CONFIG, DEFAULT_MESSAGE_EN, DEFAULT_MESSAGE_VI } from './config.js'
import { escapeHtml, sanitizeExternalUrl, sanitizeRelativeLoginUrl, sanitizeSupportEmail } from './security.js'
import { I18N_DICTIONARY, renderClientScript } from './template-client-script.js'
import { TEMPLATE_STYLES } from './template-styles.js'

export const DEFAULT_TEMPLATE_CONFIG = Object.freeze({
  appName: DEFAULT_CONFIG.appName,
  defaultLang: DEFAULT_CONFIG.defaultLang,
  estimatedEndTime: DEFAULT_CONFIG.estimatedEndTime,
  step: DEFAULT_CONFIG.step,
  messageVi: '',
  messageEn: '',
  supportEmail: '',
  statusUrl: '',
  loginUrl: DEFAULT_CONFIG.loginUrl,
})

function renderHeroSvg() {
  return `<svg class="hero-svg" viewBox="0 0 360 128" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true" focusable="false">
  <rect x="28" y="24" width="76" height="80" rx="10" class="svg-rack-chassis"/>
  <rect x="35" y="36" width="62" height="14" rx="4" class="svg-rack-blade"/>
  <rect x="35" y="56" width="62" height="14" rx="4" class="svg-rack-blade"/>
  <rect x="35" y="76" width="62" height="14" rx="4" class="svg-rack-blade"/>
  <circle cx="43" cy="43" r="2.5" class="svg-led-brand"/>
  <circle cx="43" cy="63" r="2.5" class="svg-led-brand"/>
  <circle cx="43" cy="83" r="2.5" class="svg-led-amber"/>
  <line x1="52" y1="43" x2="88" y2="43" class="svg-vent"/>
  <line x1="52" y1="63" x2="88" y2="63" class="svg-vent"/>
  <line x1="52" y1="83" x2="88" y2="83" class="svg-vent"/>
  <path d="M112 64 H232" class="svg-track-base"/>
  <path d="M112 64 H230" class="svg-flow-line"/>
  <path d="M223 58 L231 64 L223 70" class="svg-arrow"/>
  <circle cx="138" cy="64" r="3.5" class="svg-packet"/>
  <circle cx="170" cy="64" r="3.5" class="svg-packet"/>
  <circle cx="202" cy="64" r="3.5" class="svg-packet"/>
  <circle cx="286" cy="64" r="42" class="svg-cloud-halo"/>
  <path d="M262 82 H310 C318.8 82 326 74.8 326 66 C326 57.7 319.7 50.9 311.6 50.1 C308.8 40.2 299.7 33 289 33 C277.3 33 267.6 41.5 265.7 52.6 C257.9 53.7 252 60.4 252 68.5 C252 76 256.5 82 262 82 Z" class="svg-cloud-body"/>
  <path d="M289 48 L299 52.5 V60.5 C299 67.2 294.7 72.8 289 75 C283.3 72.8 279 67.2 279 60.5 V52.5 L289 48 Z" class="svg-cloud-core"/>
  <path d="M289 55.5 L285.5 62.5 H289 L288 68.5 L293 60.5 H289.2 L289 55.5 Z" class="svg-core-mark svg-core-bolt"/>
  <path d="M284.5 61.5 L287.5 64.5 L294 58" class="svg-core-check"/>
</svg>`
}

function renderStepperItems(activeStep, dict) {
  return dict.steps
    .map((label, idx) => {
      const n = idx + 1
      const state = n < activeStep ? 'completed' : n === activeStep ? 'active' : 'upcoming'
      const currentAttr = state === 'active' ? ' aria-current="step"' : ''
      const srState = state === 'completed' ? dict.completedLabel : state === 'upcoming' ? dict.upcomingLabel : ''
      return `<li class="step-item" data-step-state="${state}"${currentAttr}>
        <span class="step-node" aria-hidden="true">
          <span class="step-num">${n}</span>
          <svg class="step-check-svg" viewBox="0 0 16 16" xmlns="http://www.w3.org/2000/svg" aria-hidden="true" focusable="false"><path d="M3.5 8.5 L6.5 11.5 L12.5 5" stroke-linecap="round" stroke-linejoin="round"/></svg>
        </span>
        <div>
          <span id="step-label-${n}" class="step-label">${escapeHtml(label)}</span>
          <span id="step-badge-${n}" class="step-active-badge">${escapeHtml(dict.activeBadge)}</span>
          <span id="step-sr-${n}" class="sr-only">${escapeHtml(srState)}</span>
        </div>
      </li>`
    })
    .join('\n')
}

export function renderMaintenanceHtml(rawConfig = {}, options = {}) {
  const appName = String(rawConfig.appName || DEFAULT_TEMPLATE_CONFIG.appName).trim().slice(0, 80) || 'WriteBuddy'
  const defaultLang = rawConfig.defaultLang === 'en' ? 'en' : 'vi'
  const dict = I18N_DICTIONARY[defaultLang]
  const step = Math.min(4, Math.max(1, Number.parseInt(String(rawConfig.step ?? 2), 10) || 2))
  const estimatedEndTime =
    typeof rawConfig.estimatedEndTime === 'string' && Number.isFinite(Date.parse(rawConfig.estimatedEndTime))
      ? rawConfig.estimatedEndTime.trim()
      : null
  const messageVi = typeof rawConfig.messageVi === 'string' ? rawConfig.messageVi.trim().slice(0, 500) : ''
  const messageEn = typeof rawConfig.messageEn === 'string' ? rawConfig.messageEn.trim().slice(0, 500) : ''
  const supportEmail = sanitizeSupportEmail(rawConfig.supportEmail ?? '')
  const statusUrl = sanitizeExternalUrl(rawConfig.statusUrl ?? '')
  const loginUrl = sanitizeRelativeLoginUrl(rawConfig.loginUrl ?? '/sign-in')
  const hasSupport = Boolean(supportEmail || statusUrl)
  const nonceAttr = options.nonce ? ` nonce="${escapeHtml(options.nonce)}"` : ''
  const etaMode = estimatedEndTime ? 'countdown' : 'no-eta'
  const initialBody =
    defaultLang === 'en' ? messageEn || DEFAULT_MESSAGE_EN : messageVi || DEFAULT_MESSAGE_VI

  const clientScript = renderClientScript({
    appName,
    defaultLang,
    estimatedEndTime,
    step,
    messageVi,
    messageEn,
    loginUrl,
  })

  return `<!DOCTYPE html>
<html lang="${defaultLang}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<meta name="robots" content="noindex, nofollow">
<title>${escapeHtml(dict.title.replace('{brand}', appName))}</title>
<style${nonceAttr}>${TEMPLATE_STYLES}</style>
</head>
<body>
<header class="site-header">
  <div class="brand-wrap">
    <svg class="brand-logo-svg" width="32" height="32" viewBox="0 0 32 32" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true" focusable="false">
      <rect width="32" height="32" rx="7" fill="#6366F1"/>
      <path d="M5.5 9L9.5 23L14 15L18.5 23L22.5 9" stroke="white" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"/>
    </svg>
    <div class="brand-text">
      <span class="brand-name">${escapeHtml(appName)}</span>
      <span class="brand-tagline">IELTS Writing</span>
    </div>
  </div>
  <div id="lang-switch" class="lang-switch" role="group" aria-label="${escapeHtml(dict.langLabel)}">
    <button type="button" class="lang-btn" data-lang="vi" aria-pressed="${defaultLang === 'vi' ? 'true' : 'false'}">VI</button>
    <button type="button" class="lang-btn" data-lang="en" aria-pressed="${defaultLang === 'en' ? 'true' : 'false'}">EN</button>
  </div>
</header>
<main id="maint-card" class="maintenance-card" data-state="idle">
  ${renderHeroSvg()}
  <span class="status-pill"><span class="status-dot" aria-hidden="true"></span><span id="status-pill-text">${escapeHtml(dict.statusMaint)}</span></span>
  <h1 id="hero-headline">${escapeHtml(dict.headline)}</h1>
  <p id="hero-body" class="hero-body">${escapeHtml(initialBody)}</p>
  <section id="eta-card" class="eta-card" data-eta-mode="${etaMode}" aria-label="${escapeHtml(dict.etaLabel)}">
    <div class="eta-pane eta-pane-countdown">
      <p id="eta-label" class="eta-label">${escapeHtml(dict.etaLabel)}</p>
      <p id="eta-digits" class="eta-digits" aria-live="off">-- : -- : --</p>
      <p id="eta-finish" class="eta-sub"></p>
    </div>
    <div class="eta-pane eta-pane-no-eta">
      <p id="eta-no-title" class="eta-title">${escapeHtml(dict.noEtaTitle)}</p>
      <p id="eta-no-desc" class="eta-sub">${escapeHtml(dict.noEtaDesc)}</p>
    </div>
    <div class="eta-pane eta-pane-overrun">
      <p id="eta-over-title" class="eta-title">${escapeHtml(dict.overrunTitle)}</p>
      <p id="eta-over-desc" class="eta-sub">${escapeHtml(dict.overrunDesc)}</p>
    </div>
  </section>
  <nav id="stepper-nav" aria-label="${escapeHtml(dict.stepperLabel)}">
    <ol id="stepper-list" class="stepper">
      ${renderStepperItems(step, dict)}
    </ol>
  </nav>
  <div class="action-area">
    <div class="restored-box" role="status" aria-live="polite" aria-atomic="true">
      <p id="restored-title" class="restored-title"></p>
      <p id="restored-body"></p>
    </div>
    <a id="signin-cta" class="btn-signin" href="${escapeHtml(loginUrl)}">
      <span id="signin-label">${escapeHtml(dict.signIn)}</span>
      <svg class="btn-icon" viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg" aria-hidden="true" focusable="false"><path d="M5 12h14M13 5l7 7-7 7" stroke-linecap="round" stroke-linejoin="round"/></svg>
    </a>
    <button type="button" id="check-status-btn" class="btn-check">
      <svg class="btn-icon icon-refresh" viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg" aria-hidden="true" focusable="false"><path d="M21 12a9 9 0 1 1-2.64-6.36M21 3v6h-6" stroke-linecap="round" stroke-linejoin="round"/></svg>
      <svg class="btn-icon icon-spinner" viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg" aria-hidden="true" focusable="false"><circle cx="12" cy="12" r="9" stroke-dasharray="42" stroke-dashoffset="12" stroke-linecap="round"/></svg>
      <span id="check-btn-label">${escapeHtml(dict.check)}</span>
    </button>
    <div id="feedback-region" class="feedback-region" role="status" aria-live="polite" aria-atomic="true"></div>
  </div>
  <noscript><p class="noscript-box">${escapeHtml(dict.noscript)}</p></noscript>
</main>
<footer class="site-footer${hasSupport ? '' : ' footer--centered'}">
  <div class="support-links${hasSupport ? '' : ' is-hidden'}">
    <span id="support-prefix">${escapeHtml(dict.supportPrefix)}</span>
    ${supportEmail ? `<a href="mailto:${escapeHtml(supportEmail)}">${escapeHtml(supportEmail)}</a>` : ''}
    ${supportEmail && statusUrl ? '<span aria-hidden="true">·</span>' : ''}
    ${statusUrl ? `<a id="support-link" href="${escapeHtml(statusUrl)}" target="_blank" rel="noopener noreferrer">${escapeHtml(dict.supportLink)}</a>` : ''}
  </div>
  <span class="http-badge">HTTP 503</span>
</footer>
<script${nonceAttr}>${clientScript}</script>
</body>
</html>`
}
