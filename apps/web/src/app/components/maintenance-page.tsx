import { useEffect, useRef, useState } from 'react'
import { ArrowRight, CheckCircle2, Home, Loader2, RefreshCw } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { computeMaintenanceEta, type MaintenanceEtaSnapshot } from '../maintenance-config'
import { checkMaintenanceRecovery } from '../maintenance-recovery'
import { MaintenanceEtaCard } from './maintenance-eta-card'
import { MaintenanceHeroSvg } from './maintenance-hero-svg'
import { MaintenanceStepper } from './maintenance-stepper'
import { WriteBuddyLogo } from './writebuddy-logo'
import { cn } from './ui/utils'

export type MaintenanceUiState = 'idle' | 'checking' | 'still_maintenance' | 'restored'

export interface MaintenancePageProps {
  endTimeIso?: string | null
  step?: number
  messageVi?: string
  messageEn?: string
  supportEmail?: string
  supportUrl?: string
  isBuildLocked?: boolean
  onClearRuntime?: () => void
  initialNowMs?: number
  initialRestored?: boolean
}

function formatCheckTime(locale: 'vi' | 'en'): string {
  try {
    return new Intl.DateTimeFormat(locale === 'vi' ? 'vi-VN' : 'en-US', {
      hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false,
    }).format(new Date())
  } catch {
    return new Date().toTimeString().slice(0, 8)
  }
}

export function MaintenancePage({
  endTimeIso = null, step = 2, messageVi = '', messageEn = '',
  supportEmail = '', supportUrl = '', isBuildLocked = false,
  onClearRuntime, initialNowMs, initialRestored = false,
}: MaintenancePageProps) {
  const { t, i18n } = useTranslation('maintenance')
  const lang: 'vi' | 'en' = i18n.language?.toLowerCase().startsWith('en') ? 'en' : 'vi'

  const [uiState, setUiState] = useState<MaintenanceUiState>(initialRestored ? 'restored' : 'idle')
  const [liveEndTime, setLiveEndTime] = useState<string | null>(endTimeIso)
  const [liveStep, setLiveStep] = useState<number>(step)
  const [feedback, setFeedback] = useState<string>('')
  const [eta, setEta] = useState<MaintenanceEtaSnapshot>(() =>
    computeMaintenanceEta(endTimeIso, initialNowMs ?? Date.now()),
  )
  const inFlightRef = useRef(false)
  const mountedRef = useRef(true)
  const abortRef = useRef<AbortController | null>(null)
  const prevTitleRef = useRef<string | null>(null)

  const isRestored = uiState === 'restored'
  const isChecking = uiState === 'checking'
  const customBody = lang === 'en' ? messageEn.trim() : messageVi.trim()
  const hasSupport = Boolean(supportEmail || supportUrl)

  useEffect(() => { setLiveEndTime(endTimeIso); setLiveStep(step) }, [endTimeIso, step])

  useEffect(() => {
    mountedRef.current = true
    return () => {
      mountedRef.current = false
      abortRef.current?.abort()
      if (typeof document !== 'undefined' && prevTitleRef.current !== null) {
        document.title = prevTitleRef.current
      }
    }
  }, [])

  useEffect(() => {
    if (typeof document === 'undefined') return
    if (prevTitleRef.current === null) prevTitleRef.current = document.title
    document.documentElement.lang = lang
    document.title = isRestored ? t('meta.titleRestored') : t('meta.title')
  }, [isRestored, lang, t])

  useEffect(() => {
    const next = computeMaintenanceEta(liveEndTime, Date.now())
    setEta(next)
    if (isRestored || next.mode !== 'countdown') return
    const timer = setInterval(() => {
      const snap = computeMaintenanceEta(liveEndTime, Date.now())
      setEta(snap)
      if (snap.mode !== 'countdown') clearInterval(timer)
    }, 1000)
    return () => clearInterval(timer)
  }, [isRestored, liveEndTime])

  function handleLanguageChange(nextLang: 'vi' | 'en') {
    try { window.localStorage.setItem('locale', nextLang) } catch { /* ignore private mode */ }
    void i18n.changeLanguage(nextLang)
  }

  async function handleCheckStatus() {
    if (inFlightRef.current) return
    inFlightRef.current = true
    const controller = new AbortController()
    abortRef.current = controller
    setUiState('checking')
    try {
      const result = await checkMaintenanceRecovery({ requireNewBundle: isBuildLocked, signal: controller.signal })
      if (!mountedRef.current) return
      const time = formatCheckTime(lang)
      if (result.status === 'restored') { setFeedback(''); setUiState('restored'); return }
      if (result.status === 'still_maintenance' && result.payload) {
        if (result.payload.estimatedEndTime !== undefined) setLiveEndTime(result.payload.estimatedEndTime ?? null)
        if (typeof result.payload.step === 'number') setLiveStep(result.payload.step)
      }
      setFeedback(t(result.status === 'network_error' ? 'state.networkFallback' : 'state.stillMaintenance', { time }))
      setUiState('still_maintenance')
    } finally {
      inFlightRef.current = false
      if (abortRef.current === controller) abortRef.current = null
    }
  }

  function handleSignInClick(event: React.MouseEvent<HTMLAnchorElement>) {
    onClearRuntime?.()
    if (isBuildLocked && typeof window !== 'undefined') { event.preventDefault(); window.location.assign('/sign-in') }
  }

  return (
    <div className="relative flex min-h-dvh w-full flex-col items-center justify-center overflow-x-clip bg-slate-50 px-3 py-4 text-slate-900 sm:px-6 sm:py-10 dark:bg-[#0B1120] dark:text-slate-50">
      <div aria-hidden="true" className="pointer-events-none fixed inset-0 bg-[radial-gradient(circle_at_20%_10%,rgba(99,102,241,0.10),transparent_45%),radial-gradient(circle_at_85%_85%,rgba(217,119,6,0.07),transparent_45%)] dark:bg-[radial-gradient(circle_at_20%_10%,rgba(129,140,248,0.14),transparent_45%),radial-gradient(circle_at_85%_85%,rgba(245,158,11,0.09),transparent_45%)]" />
      <header className="relative z-10 mb-4 flex w-full max-w-[640px] items-center justify-between gap-3">
        <WriteBuddyLogo size={32} />
        <div role="group" aria-label={t('lang.groupLabel')} className="inline-flex items-center rounded-xl border border-slate-200 bg-slate-100 p-0.5 dark:border-slate-800 dark:bg-slate-800">
          {(['vi', 'en'] as const).map((code) => (
            <button key={code} type="button" aria-pressed={lang === code} onClick={() => handleLanguageChange(code)} className={cn('min-h-[36px] min-w-[44px] cursor-pointer rounded-lg px-2.5 text-xs uppercase transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#4F46E5]', lang === code ? 'bg-white font-semibold text-[#4F46E5] shadow-xs dark:bg-slate-900 dark:text-[#818CF8]' : 'bg-transparent font-medium text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white')}>
              {code.toUpperCase()}
            </button>
          ))}
        </div>
      </header>

      <main data-state={uiState} className="relative z-10 w-full max-w-[640px] rounded-2xl border border-slate-200 bg-white px-4 py-5 shadow-[0_1px_2px_rgba(15,23,42,0.04),0_12px_32px_-8px_rgba(15,23,42,0.08)] sm:rounded-[20px] sm:px-10 sm:py-9 dark:border-slate-800 dark:bg-slate-900 dark:shadow-[0_1px_2px_rgba(0,0,0,0.35),0_16px_40px_-12px_rgba(0,0,0,0.55)]">
        <MaintenanceHeroSvg restored={isRestored} />
        <div className="text-center">
          <span className={cn('inline-flex items-center gap-2 rounded-full px-3.5 py-1.5 text-xs font-semibold', isRestored ? 'bg-emerald-50 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-200' : 'bg-amber-100 text-amber-900 dark:bg-amber-950 dark:text-amber-200')}>
            <span aria-hidden="true" className={cn('size-2 rounded-full', isRestored ? 'bg-emerald-600 dark:bg-emerald-400' : 'bg-amber-600 animate-pulse motion-reduce:animate-none dark:bg-amber-400')} />
            {isRestored ? t('status.restored') : t('status.maintenance')}
          </span>
          <h1 className="mt-4 text-[clamp(1.375rem,1.15rem+1.1vw,1.875rem)] font-bold leading-tight tracking-[-0.02em] text-slate-900 dark:text-slate-50">{t('hero.headline')}</h1>
          <p className="mx-auto mt-2.5 mb-6 max-w-[52ch] text-[15px] leading-relaxed text-slate-600 sm:text-base dark:text-slate-300">{customBody || t('hero.body')}</p>
        </div>
        {!isRestored && <MaintenanceEtaCard eta={eta} locale={lang} />}
        <MaintenanceStepper activeStep={liveStep} restored={isRestored} />
        {isRestored ? (
          <div className="space-y-4">
            <div role="status" aria-live="polite" aria-atomic="true" className="flex items-start gap-3 rounded-xl border border-emerald-700/40 bg-emerald-50 px-4 py-3.5 text-left text-sm text-emerald-900 dark:border-emerald-400/40 dark:bg-emerald-950/70 dark:text-emerald-100">
              <CheckCircle2 className="mt-0.5 size-5 shrink-0 text-emerald-700 dark:text-emerald-400" aria-hidden="true" />
              <div><p className="font-semibold">{t('state.restoredTitle')}</p><p className="mt-0.5 text-emerald-800 dark:text-emerald-200">{t('state.restoredBody')}</p></div>
            </div>
            <div className="flex flex-col justify-center gap-2.5 sm:flex-row">
              <a href="/sign-in" onClick={handleSignInClick} className="inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-lg bg-emerald-700 px-6 text-[15px] font-semibold text-white transition-colors hover:bg-emerald-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-600 sm:w-auto sm:min-w-[200px] dark:bg-emerald-400 dark:text-emerald-950 dark:hover:bg-emerald-300">{t('action.signIn')}<ArrowRight className="size-4" aria-hidden="true" /></a>
              <a href="/" onClick={() => onClearRuntime?.()} className="inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-lg border border-slate-300 bg-white px-5 text-[15px] font-medium text-slate-700 transition-colors hover:bg-slate-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#4F46E5] sm:w-auto dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"><Home className="size-4" aria-hidden="true" />{t('action.goHome')}</a>
            </div>
          </div>
        ) : (
          <div className="flex flex-col items-center gap-3">
            <button type="button" disabled={isChecking} aria-busy={isChecking} onClick={() => void handleCheckStatus()} className="inline-flex min-h-12 w-full cursor-pointer items-center justify-center gap-2 rounded-lg bg-[#4F46E5] px-6 text-[15px] font-semibold text-white transition-colors hover:bg-[#4338CA] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#4F46E5] disabled:cursor-wait disabled:opacity-80 sm:w-auto sm:min-w-[240px] dark:bg-[#818CF8] dark:text-[#0B1120] dark:hover:bg-[#A5B4FC]">
              {isChecking ? <Loader2 className="size-4 animate-spin motion-reduce:animate-none" aria-hidden="true" /> : <RefreshCw className="size-4" aria-hidden="true" />}
              {isChecking ? t('action.checking') : t('action.check')}
            </button>
            <div role="status" aria-live="polite" aria-atomic="true" className="min-h-6 w-full text-center">
              {feedback && <p className="rounded-lg border border-slate-200 bg-slate-100 px-3.5 py-2.5 text-[13px] text-slate-700 dark:border-slate-800 dark:bg-slate-800 dark:text-slate-300">{feedback}</p>}
            </div>
          </div>
        )}
      </main>

      <footer className={cn('relative z-10 mt-4 flex w-full max-w-[640px] flex-wrap items-center gap-3 text-xs text-slate-600 dark:text-slate-400', hasSupport ? 'justify-between' : 'justify-center')}>
        {hasSupport && (
          <div className="flex flex-wrap items-center gap-1.5">
            <span>{t('footer.supportPrefix')}</span>
            {supportEmail && <a href={`mailto:${supportEmail}`} className="rounded-sm font-medium text-[#4F46E5] underline-offset-2 hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#4F46E5] dark:text-[#818CF8] dark:focus-visible:outline-[#818CF8]">{supportEmail}</a>}
            {supportEmail && supportUrl && <span aria-hidden="true">·</span>}
            {supportUrl && <a href={supportUrl} target="_blank" rel="noopener noreferrer" className="rounded-sm font-medium text-[#4F46E5] underline-offset-2 hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#4F46E5] dark:text-[#818CF8] dark:focus-visible:outline-[#818CF8]">{t('footer.supportLink')}</a>}
          </div>
        )}
        <span className="rounded-full border border-slate-200 bg-slate-100 px-2.5 py-0.5 font-mono text-xs text-slate-600 dark:border-slate-800 dark:bg-slate-800 dark:text-slate-400">{t('footer.httpBadge')}</span>
      </footer>
    </div>
  )
}
