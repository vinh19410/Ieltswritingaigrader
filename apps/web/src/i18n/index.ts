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
import viCommon from './locales/vi/common.json'
import viNav from './locales/vi/nav.json'
import viOnboarding from './locales/vi/onboarding.json'
import viTracking from './locales/vi/tracking.json'
import viSubmission from './locales/vi/submission.json'
import viAuth from './locales/vi/auth.json'
import viMaintenance from './locales/vi/maintenance.json'

i18n
  .use(LanguageDetector)
  .use(initReactI18next)
  .init({
    resources: {
      en: { common: enCommon, nav: enNav, onboarding: enOnboarding, tracking: enTracking, submission: enSubmission, auth: enAuth, maintenance: enMaintenance },
      vi: { common: viCommon, nav: viNav, onboarding: viOnboarding, tracking: viTracking, submission: viSubmission, auth: viAuth, maintenance: viMaintenance },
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
