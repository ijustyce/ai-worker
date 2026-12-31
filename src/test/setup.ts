// Ensures the global i18next instance is initialized before any test renders.
// Without a LanguageProvider in tests, i18next stays at its fallback language
// (English), so existing English-only tests keep passing unchanged.
import '@/i18n'
