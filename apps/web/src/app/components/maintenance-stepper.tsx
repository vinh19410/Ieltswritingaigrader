import { Check } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { cn } from './ui/utils'

interface MaintenanceStepperProps {
  activeStep: number
  restored?: boolean
}

const STEP_NUMBERS = [1, 2, 3, 4] as const

type StepState = 'completed' | 'active' | 'upcoming'

function getStepState(step: number, activeStep: number, restored: boolean): StepState {
  if (restored || step < activeStep) return 'completed'
  if (step === activeStep) return 'active'
  return 'upcoming'
}

export function MaintenanceStepper({ activeStep, restored = false }: MaintenanceStepperProps) {
  const { t } = useTranslation('maintenance')
  const clampedStep = Math.min(4, Math.max(1, Math.trunc(activeStep)))

  return (
    <nav aria-label={t('stepper.ariaLabel')} className="mb-6 w-full">
      <ol
        aria-label={t('stepper.ariaLabel')}
        className="flex flex-col gap-0 sm:grid sm:grid-cols-4 sm:gap-2"
      >
        {STEP_NUMBERS.map((step, index) => {
          const state = getStepState(step, clampedStep, restored)
          const isLast = index === STEP_NUMBERS.length - 1
          const nextState = !isLast
            ? getStepState(STEP_NUMBERS[index + 1], clampedStep, restored)
            : null
          const connectorDone = state === 'completed' && (nextState === 'completed' || nextState === 'active')

          return (
            <li
              key={step}
              data-step-state={state}
              aria-current={state === 'active' ? 'step' : undefined}
              className="relative flex items-start gap-3 sm:flex-col sm:items-center sm:gap-2 sm:text-center"
            >
              {/* Horizontal connector on >= 640px */}
              {!isLast && (
                <span
                  aria-hidden="true"
                  className={cn(
                    'hidden sm:block absolute top-3.5 left-[calc(50%+18px)] right-[calc(-50%+18px)] h-0.5',
                    connectorDone
                      ? 'bg-emerald-700 dark:bg-emerald-400'
                      : 'bg-slate-200 dark:bg-slate-700',
                  )}
                />
              )}

              {/* Left column for circle + vertical connector on < 640px */}
              <div className="flex flex-col items-center">
                <span
                  className={cn(
                    'relative z-10 flex size-7 shrink-0 items-center justify-center rounded-full text-xs font-semibold transition-colors',
                    state === 'completed' &&
                      'bg-emerald-700 text-white dark:bg-emerald-400 dark:text-emerald-950',
                    state === 'active' &&
                      'bg-[#4F46E5] text-white ring-4 ring-indigo-100 dark:bg-[#818CF8] dark:text-slate-950 dark:ring-indigo-950',
                    state === 'upcoming' &&
                      'border-[1.5px] border-slate-500 bg-white text-slate-600 dark:border-slate-500 dark:bg-slate-900 dark:text-slate-400',
                  )}
                >
                  {state === 'completed' ? (
                    <Check className="size-3.5 stroke-[2.5]" aria-hidden="true" />
                  ) : (
                    step
                  )}
                </span>

                {!isLast && (
                  <span
                    aria-hidden="true"
                    className={cn(
                      'my-1 h-5 w-0.5 sm:hidden',
                      connectorDone
                        ? 'bg-emerald-700 dark:bg-emerald-400'
                        : 'bg-slate-200 dark:bg-slate-700',
                    )}
                  />
                )}
              </div>

              {/* Step label & status */}
              <div className="min-w-0 pb-3 sm:pb-0">
                <span
                  className={cn(
                    'block text-sm leading-snug',
                    state === 'completed' && 'font-medium text-slate-900 dark:text-slate-100',
                    state === 'active' && 'font-semibold text-[#4F46E5] dark:text-[#A5B4FC]',
                    state === 'upcoming' && 'font-normal text-slate-600 dark:text-slate-400',
                  )}
                >
                  {t(`stepper.steps.${step}`)}
                </span>
                {state === 'active' ? (
                  <span className="mt-1 inline-block rounded-full bg-indigo-50 px-2 py-0.5 text-xs font-medium text-[#4338CA] dark:bg-indigo-950 dark:text-indigo-200">
                    {t('stepper.activeBadge')}
                  </span>
                ) : (
                  <span className="sr-only">
                    {state === 'completed' ? t('stepper.completedLabel') : t('stepper.upcomingLabel')}
                  </span>
                )}
              </div>
            </li>
          )
        })}
      </ol>
    </nav>
  )
}
