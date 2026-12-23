export const languages = ['es', 'en'] as const
export type Language = (typeof languages)[number]

export const STORAGE_KEY = 'repolens.language'

const isLanguage = (value: unknown): value is Language =>
  languages.some((language) => language === value)

/** Spanish when it is the browser's preferred language; otherwise English. */
export function detectLanguage(preferences: readonly string[] = navigator.languages): Language {
  return /^es(-|$)/i.test(preferences[0] ?? '') ? 'es' : 'en'
}

/** The language chosen by hand, if any. Browsers may block access to storage. */
export function readSavedLanguage(): Language | null {
  try {
    const saved = localStorage.getItem(STORAGE_KEY)
    return isLanguage(saved) ? saved : null
  } catch {
    return null
  }
}

export function saveLanguage(language: Language) {
  try {
    localStorage.setItem(STORAGE_KEY, language)
  } catch {
    // The choice still applies until the page closes.
  }
}
