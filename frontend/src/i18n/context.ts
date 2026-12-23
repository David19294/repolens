import { createContext, useContext } from 'react'
import { createFormatters, type Formatters } from '../lib/format'
import { en, type Messages } from './en'
import { es } from './es'
import type { Language } from './language'

interface Resources {
  /** The texts, as in `t.search.submit`. */
  t: Messages
  format: Formatters
}

export const resources: Record<Language, Resources> = {
  en: { t: en, format: createFormatters('en') },
  es: { t: es, format: createFormatters('es') },
}

interface I18n extends Resources {
  language: Language
  setLanguage: (language: Language) => void
}

export const I18nContext = createContext<I18n>({
  language: 'en',
  setLanguage: () => {},
  ...resources.en,
})

/** The texts and formatters for the current language. */
export const useI18n = () => useContext(I18nContext)
