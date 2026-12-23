import { useEffect, useMemo, useState, type ReactNode } from 'react'
import { I18nContext, resources } from './context'
import { detectLanguage, readSavedLanguage, saveLanguage, type Language } from './language'

export function LanguageProvider({ children }: { children: ReactNode }) {
  // A choice made by hand wins over the browser's preference.
  const [language, setLanguage] = useState(() => readSavedLanguage() ?? detectLanguage())

  // Screen readers choose their pronunciation from the page's language.
  useEffect(() => {
    document.documentElement.lang = language
    document
      .querySelector('meta[name="description"]')
      ?.setAttribute('content', resources[language].t.page.description)
  }, [language])

  const value = useMemo(
    () => ({
      ...resources[language],
      language,
      setLanguage: (next: Language) => {
        saveLanguage(next)
        setLanguage(next)
      },
    }),
    [language],
  )

  return <I18nContext value={value}>{children}</I18nContext>
}
