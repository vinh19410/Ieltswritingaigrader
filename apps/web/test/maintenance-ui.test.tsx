import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { beforeEach, describe, it } from 'node:test'
import React from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import i18next from 'i18next'
import { I18nextProvider, initReactI18next } from 'react-i18next'
import viMaintenance from '../src/i18n/locales/vi/maintenance.json' with { type: 'json' }
import enMaintenance from '../src/i18n/locales/en/maintenance.json' with { type: 'json' }
import { MaintenanceGate } from '../src/app/components/maintenance-gate.tsx'
import { MaintenancePage, type MaintenancePageProps } from '../src/app/components/maintenance-page.tsx'
import { parseMaintenanceEnv } from '../src/app/maintenance-config.ts'
import { useMaintenanceStore } from '../src/app/maintenance-store.ts'

;(globalThis as { React?: typeof React }).React = React

async function createTestI18n(lng: 'vi' | 'en') {
  const instance = i18next.createInstance().use(initReactI18next)
  await instance.init({
    lng,
    defaultNS: 'maintenance',
    resources: {
      vi: { maintenance: viMaintenance },
      en: { maintenance: enMaintenance },
    },
    interpolation: { escapeValue: false },
  })
  return instance
}

async function renderPage(lng: 'vi' | 'en', props: MaintenancePageProps = {}): Promise<string> {
  const instance = await createTestI18n(lng)
  return renderToStaticMarkup(
    <I18nextProvider i18n={instance}>
      <MaintenancePage {...props} />
    </I18nextProvider>,
  )
}

describe('Maintenance UI & route wiring', () => {
  beforeEach(() => {
    useMaintenanceStore.getState().clearRuntimeMaintenance()
  })

  it('WEB-10: renders VI/EN maintenance page, logo, hero SVG, 4 steps, ETA modes, and optional support block', async () => {
    const now = Date.parse('2026-12-18T08:00:00Z')
    const viHtml = await renderPage('vi', { endTimeIso: '2026-12-18T09:05:09Z', step: 2, initialNowMs: now })

    assert.match(viHtml, /#6366F1/)
    assert.match(viHtml, /dark:bg-\[#818CF8\] dark:text-\[#0B1120\] dark:hover:bg-\[#A5B4FC\]/)
    assert.match(viHtml, /<nav aria-label="Tiến độ chuyển đổi hạ tầng"[^>]*><ol class="/)
    assert.doesNotMatch(viHtml, /<ol[^>]*aria-label=/)
    assert.match(viHtml, /sm:hidden absolute left-\[13px\] top-8 bottom-1 w-0\.5/)
    assert.match(viHtml, /viewBox="0 0 360 128"/)
    assert.match(viHtml, /Hệ thống đang được nâng cấp lên Cloudflare/)
    assert.match(viHtml, /data-eta-mode="countdown"/)
    assert.match(viHtml, /01 : 05 : 09/)
    assert.equal(viHtml.match(/data-step-state="/g)?.length, 4)
    assert.match(viHtml, /HTTP 503/)
    assert.doesNotMatch(viHtml, /mailto:/)
    assert.doesNotMatch(viHtml, /support@writebuddy/)

    const enHtml = await renderPage('en', {
      endTimeIso: null,
      step: 3,
      supportEmail: 'help@writebuddy.io.vn',
      supportUrl: 'https://status.writebuddy.io.vn',
      initialNowMs: now,
    })
    assert.match(enHtml, /We&#x27;re upgrading to Cloudflare/)
    assert.match(enHtml, /data-eta-mode="no-eta"/)
    assert.match(enHtml, /mailto:help@writebuddy\.io\.vn/)
    assert.match(enHtml, /https:\/\/status\.writebuddy\.io\.vn/)
    assert.match(enHtml, /href="mailto:help@writebuddy\.io\.vn" class="[^"]*focus-visible:outline-2[^"]*dark:focus-visible:outline-\[#818CF8\]/)
    assert.match(enHtml, /href="https:\/\/status\.writebuddy\.io\.vn"[^>]*class="[^"]*focus-visible:outline-2[^"]*dark:focus-visible:outline-\[#818CF8\]/)

    const overrunHtml = await renderPage('vi', { endTimeIso: '2026-12-18T07:55:00Z', initialNowMs: now })
    assert.match(overrunHtml, /data-eta-mode="overrun"/)
    assert.match(overrunHtml, /Đang hoàn tất những bước cuối cùng/)

    const restoredHtml = await renderPage('vi', { initialRestored: true })
    assert.match(restoredHtml, /Đăng nhập ngay/)
    assert.match(restoredHtml, /Về trang chủ/)
  })

  it('WEB-11 & P1-01: MaintenanceGate blocks/allows children and executes zero side-effects during render', async () => {
    const instance = await createTestI18n('vi')
    const enabledEnv = parseMaintenanceEnv({ VITE_MAINTENANCE_MODE: 'true', VITE_MAINTENANCE_BYPASS_KEY: 'ops-key' })
    const disabledEnv = parseMaintenanceEnv({ VITE_MAINTENANCE_MODE: 'false' })

    const blockedMarkup = renderToStaticMarkup(
      <I18nextProvider i18n={instance}>
        <MaintenanceGate envConfigOverride={enabledEnv} bypassOverride={false}>
          <div>App Content</div>
        </MaintenanceGate>
      </I18nextProvider>,
    )
    assert.doesNotMatch(blockedMarkup, /App Content/)
    assert.match(blockedMarkup, /HTTP 503/)

    const openMarkup = renderToStaticMarkup(
      <I18nextProvider i18n={instance}>
        <MaintenanceGate envConfigOverride={disabledEnv} bypassOverride={false}>
          <div>App Content</div>
        </MaintenanceGate>
      </I18nextProvider>,
    )
    assert.match(openMarkup, /App Content/)

    // Render with query bypass + throwing sessionStorage: must NOT mutate history/storage during render
    let mutated = false
    const runtime = {
      location: { pathname: '/sign-in', search: '?maintenance_bypass=ops-key', hash: '' },
      history: { replaceState: () => { mutated = true } },
      sessionStorage: {
        getItem: () => null,
        setItem: () => { mutated = true; throw new Error('blocked') },
        removeItem: () => { mutated = true },
      },
    }
    const renderBypassed = () =>
      renderToStaticMarkup(
        <I18nextProvider i18n={instance}>
          <MaintenanceGate envConfigOverride={enabledEnv} bypassRuntimeOverride={runtime}>
            <div>App Content</div>
          </MaintenanceGate>
        </I18nextProvider>,
      )
    assert.match(renderBypassed(), /App Content/)
    assert.match(renderBypassed(), /App Content/)
    assert.equal(mutated, false)
  })

  it('WEB-12, P1-04 & P2-01: verifies route wiring, analytics bypass scrubbing, and /maintenance isBuildLocked', () => {
    const gatedRoutes = [
      '../src/routes/_auth.tsx',
      '../src/routes/_app.tsx',
      '../src/routes/_fullscreen.tsx',
      '../src/routes/onboarding.tsx',
      '../src/routes/admin.tsx',
      '../src/routes/shared.$shareToken.tsx',
      '../src/routes/index.tsx',
    ]
    for (const file of gatedRoutes) {
      const src = readFileSync(new URL(file, import.meta.url), 'utf8')
      assert.match(src, /<MaintenanceGate>/, `Expected MaintenanceGate in ${file}`)
    }

    for (const file of ['../src/routes/terms.tsx', '../src/routes/privacy.tsx']) {
      const src = readFileSync(new URL(file, import.meta.url), 'utf8')
      assert.doesNotMatch(src, /MaintenanceGate/, `Did not expect MaintenanceGate in ${file}`)
    }

    const previewRoute = readFileSync(new URL('../src/routes/maintenance.tsx', import.meta.url), 'utf8')
    assert.match(previewRoute, /createFileRoute\(['"]\/maintenance['"]\)/)
    assert.match(previewRoute, /isBuildLocked=\{envConfig\.enabled\}/)

    const indexHtml = readFileSync(new URL('../index.html', import.meta.url), 'utf8')
    assert.match(indexHtml, /searchParams\.delete\(['"]maintenance_bypass['"]\)/)

    const facebookPixel = readFileSync(new URL('../src/app/facebook-pixel.ts', import.meta.url), 'utf8')
    assert.match(facebookPixel, /!hasSecretInAddress\(/)

    const gateTsx = readFileSync(new URL('../src/app/components/maintenance-gate.tsx', import.meta.url), 'utf8')
    assert.match(gateTsx, /\[bypassOverride,\s*bypassRuntimeOverride,\s*bypassState\.action,\s*envConfig\.bypassKey\]/)
  })
})
