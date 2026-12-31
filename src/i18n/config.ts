import i18n from 'i18next'
import { initReactI18next } from 'react-i18next'
import { resources } from './resources'

export const supportedLngs = Object.keys(resources) as (keyof typeof resources)[]

/** Human-readable label shown for each supported language. */
export const languageName: Record<string, string> = {
  en: 'English',
  zh: '中文',
}

// Initialize i18next with the merged locale resources.
// `lng` is left undefined so react-i18next falls back to `fallbackLng` (English).
// The app's LanguageProvider calls `changeLanguage()` to switch (default: Chinese).
i18n
  .use(initReactI18next)
  .init({
    resources,
    lng: undefined,
    fallbackLng: 'en',
    supportedLngs,
    interpolation: {
      escapeValue: false, // React already escapes; no need for HTML escaping.
    },
  })

export default i18n
