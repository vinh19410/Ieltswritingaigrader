import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import {
  MAINTENANCE_BYPASS_STORAGE_KEY,
  applyMaintenanceBypassEffect,
  computeMaintenanceEta,
  parseMaintenanceEnv,
  readMaintenanceBypass,
  resolveMaintenanceBypass,
} from '../src/app/maintenance-config.ts'

function createMemoryStorage() {
  const store = new Map<string, string>()
  return {
    getItem: (key: string) => store.get(key) ?? null,
    setItem: (key: string, value: string) => { store.set(key, value) },
    removeItem: (key: string) => { store.delete(key) },
  }
}

describe('maintenance-config', () => {
  it('WEB-01: parses defaults and sanitizes invalid inputs without fake email', () => {
    const defaults = parseMaintenanceEnv({})
    assert.equal(defaults.enabled, false)
    assert.equal(defaults.step, 2)
    assert.equal(defaults.endTimeIso, null)
    assert.equal(defaults.supportEmail, '')
    assert.equal(defaults.supportUrl, '')
    assert.equal(defaults.bypassKey, '')

    const invalid = parseMaintenanceEnv({
      VITE_MAINTENANCE_MODE: 'yes',
      VITE_MAINTENANCE_STEP: '99',
      VITE_MAINTENANCE_END_TIME: 'bad-timestamp',
      VITE_MAINTENANCE_SUPPORT_EMAIL: 'not-an-email',
      VITE_MAINTENANCE_SUPPORT_URL: 'javascript:alert(1)',
      VITE_MAINTENANCE_BYPASS_KEY: '   ',
    })
    assert.equal(invalid.enabled, false)
    assert.equal(invalid.step, 4)
    assert.equal(invalid.endTimeIso, null)
    assert.equal(invalid.supportEmail, '')
    assert.equal(invalid.supportUrl, '')
    assert.equal(invalid.bypassKey, '')

    const valid = parseMaintenanceEnv({
      VITE_MAINTENANCE_MODE: 'TRUE',
      VITE_MAINTENANCE_STEP: '0',
      VITE_MAINTENANCE_END_TIME: '2026-12-18T10:00:00Z',
      VITE_MAINTENANCE_SUPPORT_EMAIL: 'ops@writebuddy.io.vn',
      VITE_MAINTENANCE_SUPPORT_URL: 'https://status.writebuddy.io.vn',
      VITE_MAINTENANCE_BYPASS_KEY: 'secret-key',
    })
    assert.equal(valid.enabled, true)
    assert.equal(valid.step, 1)
    assert.equal(valid.endTimeIso, '2026-12-18T10:00:00Z')
    assert.equal(valid.supportEmail, 'ops@writebuddy.io.vn')
    assert.equal(valid.supportUrl, 'https://status.writebuddy.io.vn/')
    assert.equal(valid.bypassKey, 'secret-key')
  })

  it('WEB-02: computes countdown for 1h05m09s and >99h durations', () => {
    const now = Date.parse('2026-12-18T08:00:00Z')
    const shortEta = computeMaintenanceEta('2026-12-18T09:05:09Z', now)
    assert.deepEqual([shortEta.mode, shortEta.hours, shortEta.minutes, shortEta.seconds], ['countdown', '01', '05', '09'])

    const longEnd = new Date(now + (105 * 3600 + 5 * 60 + 9) * 1000).toISOString()
    const longEta = computeMaintenanceEta(longEnd, now)
    assert.deepEqual([longEta.mode, longEta.hours, longEta.minutes, longEta.seconds], ['countdown', '105', '05', '09'])
  })

  it('WEB-03: handles null, empty, invalid, and overrun timestamps without negatives or NaN', () => {
    const now = Date.parse('2026-12-18T08:00:00Z')
    for (const bad of [null, '', 'not-a-date']) {
      const snap = computeMaintenanceEta(bad, now)
      assert.deepEqual([snap.mode, snap.hours, snap.minutes, snap.seconds], ['no-eta', '00', '00', '00'])
    }
    const overrun = computeMaintenanceEta(new Date(now - 60_000).toISOString(), now)
    assert.deepEqual([overrun.mode, overrun.hours, overrun.minutes, overrun.seconds], ['overrun', '00', '00', '00'])
  })

  it('WEB-04: rejects bypass when bypassKey is empty or whitespace', () => {
    const storage = createMemoryStorage()
    storage.setItem(MAINTENANCE_BYPASS_STORAGE_KEY, '')
    for (const bypassKey of ['', '   ']) {
      assert.equal(
        resolveMaintenanceBypass(
          { bypassKey },
          { location: { pathname: '/sign-in', search: '?maintenance_bypass=', hash: '' }, sessionStorage: storage },
        ),
        false,
      )
    }
  })

  it('WEB-05: activates bypass from query param, strips URL, persists session, and clears cleanly', () => {
    const storage = createMemoryStorage()
    const replacedUrls: string[] = []
    const history = {
      replaceState: (_data: unknown, _unused: string, url?: string | URL | null) => {
        replacedUrls.push(String(url ?? ''))
      },
    }

    assert.equal(
      resolveMaintenanceBypass(
        { bypassKey: 'secret-123' },
        { location: { pathname: '/sign-in', search: '?maintenance_bypass=wrong', hash: '' }, history, sessionStorage: storage },
      ),
      false,
    )
    assert.equal(storage.getItem(MAINTENANCE_BYPASS_STORAGE_KEY), null)
    assert.equal(replacedUrls.length, 0)

    assert.equal(
      resolveMaintenanceBypass(
        { bypassKey: 'secret-123' },
        { location: { pathname: '/sign-in', search: '?next=%2Fquestions&maintenance_bypass=secret-123', hash: '#top' }, history, sessionStorage: storage },
      ),
      true,
    )
    assert.equal(storage.getItem(MAINTENANCE_BYPASS_STORAGE_KEY), 'secret-123')
    assert.equal(replacedUrls[0], '/sign-in?next=%2Fquestions#top')

    assert.equal(
      resolveMaintenanceBypass(
        { bypassKey: 'secret-123' },
        { location: { pathname: '/questions', search: '', hash: '' }, history, sessionStorage: storage },
      ),
      true,
    )

    assert.equal(
      resolveMaintenanceBypass(
        { bypassKey: 'secret-123' },
        { location: { pathname: '/questions', search: '?tab=task2&maintenance_bypass=clear', hash: '' }, history, sessionStorage: storage },
      ),
      false,
    )
    assert.equal(storage.getItem(MAINTENANCE_BYPASS_STORAGE_KEY), null)
    assert.equal(replacedUrls[1], '/questions?tab=task2')
  })

  it('P1-01: readMaintenanceBypass is pure (no render side-effects) and survives StrictMode double-read with throwing sessionStorage', () => {
    let replaceCalls = 0
    let setCalls = 0
    const throwingStorage = {
      getItem: () => null,
      setItem: () => { setCalls += 1; throw new Error('QuotaExceededError') },
      removeItem: () => undefined,
    }
    const loc = { pathname: '/sign-in', search: '?maintenance_bypass=secret-123', hash: '' }
    const history = {
      replaceState: (_d: unknown, _u: string, url?: string | URL | null) => {
        replaceCalls += 1
        loc.search = String(url ?? '').includes('?') ? `?${String(url).split('?')[1]}` : ''
      },
    }
    const runtime = { location: loc, history, sessionStorage: throwingStorage }

    // Two StrictMode render reads before effect runs: zero side-effects, both return active=true
    const first = readMaintenanceBypass({ bypassKey: 'secret-123' }, runtime)
    const second = readMaintenanceBypass({ bypassKey: 'secret-123' }, runtime)
    assert.deepEqual(first, { active: true, action: 'persist' })
    assert.deepEqual(second, { active: true, action: 'persist' })
    assert.equal(replaceCalls, 0)
    assert.equal(setCalls, 0)

    // Effect runs after commit: swallows storage error and strips query param safely
    applyMaintenanceBypassEffect({ bypassKey: 'secret-123' }, first.action, runtime)
    assert.equal(setCalls, 1)
    assert.equal(replaceCalls, 1)
    assert.equal(loc.search, '')
  })
})
