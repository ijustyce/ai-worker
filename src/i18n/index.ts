import { useTranslation as useTranslationOriginal } from 'react-i18next'
import './config' // Ensure the global i18next instance is initialized on import.

export { default as i18n } from './config'
export { supportedLngs, languageName } from './config'

/**
 * Wrapped `useTranslation` that defaults every namespace to `common`, so callers
 * can write `t('create')` instead of `t('create', { ns: 'common' })`.
 * Pass a namespace string to read from another namespace.
 */
export function useTranslation(ns?: string) {
  return useTranslationOriginal(ns || 'common')
}
