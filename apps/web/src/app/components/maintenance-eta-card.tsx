import { useTranslation } from 'react-i18next'
import type { MaintenanceEtaSnapshot } from '../maintenance-config'

interface MaintenanceEtaCardProps {
  eta: MaintenanceEtaSnapshot
  locale: 'vi' | 'en'
}

function formatLocalEndTime(endTimeIso: string | null, locale: 'vi' | 'en'): string | null {
  if (!endTimeIso) return null
  const ms = Date.parse(endTimeIso)
  if (!Number.isFinite(ms)) return null
  try {
    return new Intl.DateTimeFormat(locale === 'vi' ? 'vi-VN' : 'en-US', {
      hour: '2-digit',
      minute: '2-digit',
      day: '2-digit',
      month: '2-digit',
      timeZoneName: 'short',
    }).format(new Date(ms))
  } catch {
    return endTimeIso
  }
}

export function MaintenanceEtaCard({ eta, locale }: MaintenanceEtaCardProps) {
  const { t } = useTranslation('maintenance')
  const formattedEnd = eta.mode === 'countdown' ? formatLocalEndTime(eta.endTimeIso, locale) : null

  return (
    <section
      data-eta-mode={eta.mode}
      aria-label={t('eta.label')}
      className="mb-6 rounded-xl border border-slate-200 bg-slate-100/90 px-4 py-4 text-center sm:px-5 dark:border-slate-800 dark:bg-slate-800/80"
    >
      {eta.mode === 'countdown' && (
        <>
          <p className="text-xs font-semibold uppercase tracking-[0.06em] text-slate-600 dark:text-slate-400">
            {t('eta.label')}
          </p>
          <p
            className="mt-1.5 font-mono text-[clamp(1.75rem,1.4rem+1.6vw,2.25rem)] font-bold leading-tight tracking-[0.04em] text-slate-900 tabular-nums dark:text-slate-50"
            aria-live="off"
          >
            {eta.hours} : {eta.minutes} : {eta.seconds}
          </p>
          {formattedEnd && (
            <p className="mt-1.5 text-[13px] text-slate-600 dark:text-slate-300">
              {t('eta.finishAt', { eta: formattedEnd })}
            </p>
          )}
        </>
      )}

      {eta.mode === 'no-eta' && (
        <>
          <p className="text-[15px] font-semibold text-slate-900 dark:text-slate-50">
            {t('eta.noEtaTitle')}
          </p>
          <p className="mt-1 text-[13px] leading-relaxed text-slate-600 dark:text-slate-300">
            {t('eta.noEtaDesc')}
          </p>
        </>
      )}

      {eta.mode === 'overrun' && (
        <>
          <p className="text-[15px] font-semibold text-slate-900 dark:text-slate-50">
            {t('eta.overrunTitle')}
          </p>
          <p className="mt-1 text-[13px] leading-relaxed text-slate-600 dark:text-slate-300">
            {t('eta.overrunDesc')}
          </p>
        </>
      )}
    </section>
  )
}
