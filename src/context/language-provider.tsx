import { createContext, useContext, useEffect, useState } from 'react'
import { getCookie, setCookie, removeCookie } from '@/lib/cookies'
import { i18n } from '@/i18n'

const DEFAULT_LANG = 'zh'
const LANG_COOKIE_NAME = 'language'
const LANG_COOKIE_MAX_AGE = 60 * 60 * 24 * 365 // 1 year

type Language = 'en' | 'zh'

type LanguageContextType = {
  lang: Language
  setLang: (lang: Language) => void
  resetLang: () => void
}

const initialState: LanguageContextType = {
  lang: DEFAULT_LANG,
  setLang: () => null,
  resetLang: () => null,
}

const LanguageContext = createContext<LanguageContextType>(initialState)

export function LanguageProvider({ children }: { children: React.ReactNode }) {
  const [lang, setLangState] = useState<Language>(
    () => ((getCookie(LANG_COOKIE_NAME) as Language) || DEFAULT_LANG)
  )

  useEffect(() => {
    i18n.changeLanguage(lang)
    document.documentElement.setAttribute('lang', lang)
  }, [lang])

  const setLang = (next: Language) => {
    setLangState(next)
    setCookie(LANG_COOKIE_NAME, next, LANG_COOKIE_MAX_AGE)
  }

  const resetLang = () => {
    setLangState(DEFAULT_LANG)
    removeCookie(LANG_COOKIE_NAME)
  }

  return (
    <LanguageContext.Provider
      value={{ lang, setLang, resetLang }}
    >
      {children}
    </LanguageContext.Provider>
  )
}

// eslint-disable-next-line react-refresh/only-export-components
export function useLanguage() {
  return useContext(LanguageContext)
}
