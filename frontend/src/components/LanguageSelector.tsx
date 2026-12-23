import { useI18n } from '../i18n/context'
import { languages } from '../i18n/language'

// Each language is named in itself, so its speakers can always find it.
const names = { es: 'Español', en: 'English' }

export function LanguageSelector() {
  const { language, setLanguage, t } = useI18n()

  return (
    <div
      role="group"
      aria-label={t.language.label}
      className="flex shrink-0 rounded-lg border border-line-strong bg-surface p-0.5"
    >
      {languages.map((option) => (
        <button
          key={option}
          type="button"
          lang={option}
          aria-label={names[option]}
          aria-pressed={option === language}
          onClick={() => setLanguage(option)}
          className="rounded-md px-1.5 py-1.5 text-xs font-medium text-muted uppercase transition-colors hover:text-ink aria-pressed:bg-line-strong aria-pressed:text-ink sm:px-2"
        >
          {option}
        </button>
      ))}
    </div>
  )
}
