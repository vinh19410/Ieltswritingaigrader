import i18n from 'i18next'
import { initReactI18next } from 'react-i18next'
import LanguageDetector from 'i18next-browser-languagedetector'
import enCommon from './locales/en/common.json'
import enNav from './locales/en/nav.json'
import enOnboarding from './locales/en/onboarding.json'
import enTracking from './locales/en/tracking.json'
import enSubmission from './locales/en/submission.json'
import enAuth from './locales/en/auth.json'
import enMaintenance from './locales/en/maintenance.json'
import enShell from './locales/en/shell.json'
import enQuestions from './locales/en/questions.json'
import enStudio from './locales/en/studio.json'
import enResults from './locales/en/results.json'
import enExam from './locales/en/exam.json'
import enProgress from './locales/en/progress.json'
import enBilling from './locales/en/billing.json'
import enLanding from './locales/en/landing.json'
import enAccount from './locales/en/account.json'
import enLearn from './locales/en/learn.json'
import enStreak from './locales/en/streak.json'
import viCommon from './locales/vi/common.json'
import viNav from './locales/vi/nav.json'
import viOnboarding from './locales/vi/onboarding.json'
import viTracking from './locales/vi/tracking.json'
import viSubmission from './locales/vi/submission.json'
import viAuth from './locales/vi/auth.json'
import viMaintenance from './locales/vi/maintenance.json'
import viShell from './locales/vi/shell.json'
import viQuestions from './locales/vi/questions.json'
import viStudio from './locales/vi/studio.json'
import viResults from './locales/vi/results.json'
import viExam from './locales/vi/exam.json'
import viProgress from './locales/vi/progress.json'
import viBilling from './locales/vi/billing.json'
import viLanding from './locales/vi/landing.json'
import viAccount from './locales/vi/account.json'
import viLearn from './locales/vi/learn.json'
import viStreak from './locales/vi/streak.json'

/** Screen readers and the browser's translate prompt read the page language from <html lang>. */
function syncDocumentLanguage(language: string) {
  if (typeof document === 'undefined') return
  // An unknown saved locale falls back to English copy, so report what is actually shown.
  document.documentElement.lang = i18n.resolvedLanguage ?? language
}

// Registered before init so the first language is applied too.
i18n.on('languageChanged', syncDocumentLanguage)

i18n
  .use(LanguageDetector)
  .use(initReactI18next)
  .init({
    resources: {
      en: { common: enCommon, nav: enNav, onboarding: enOnboarding, tracking: enTracking, submission: enSubmission, auth: enAuth, maintenance: enMaintenance, shell: enShell, questions: enQuestions, studio: enStudio, results: enResults, exam: enExam, progress: enProgress, billing: enBilling, landing: enLanding, account: enAccount, learn: enLearn, streak: enStreak },
      vi: { common: viCommon, nav: viNav, onboarding: viOnboarding, tracking: viTracking, submission: viSubmission, auth: viAuth, maintenance: viMaintenance, shell: viShell, questions: viQuestions, studio: viStudio, results: viResults, exam: viExam, progress: viProgress, billing: viBilling, landing: viLanding, account: viAccount, learn: viLearn, streak: viStreak },
    },
    defaultNS: 'common',
    fallbackLng: 'en',
    detection: {
      order: ['localStorage'],
      lookupLocalStorage: 'locale',
      caches: ['localStorage'],
    },
    lng: localStorage.getItem('locale') ?? 'vi',
    interpolation: { escapeValue: false },
  })

export default i18n
