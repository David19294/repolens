import { useEffect, useId, useRef, useState, type SubmitEvent } from 'react'
import { useI18n } from '../i18n/context'
import { parseRepository, type RepositoryRef } from '../lib/parseRepository'
import { ArrowIcon, SearchIcon } from './icons'

interface Props {
  onSearch: (repository: RepositoryRef) => void
  /** `large` is the main search; `compact` fits in the header. */
  size?: 'large' | 'compact'
  autoFocus?: boolean
}

const shortcut = /Mac|iPhone|iPad/.test(navigator.userAgent) ? '⌘K' : 'Ctrl K'

export function RepositorySearch({ onSearch, size = 'large', autoFocus }: Props) {
  const { t } = useI18n()
  const [value, setValue] = useState('')
  const [isInvalid, setIsInvalid] = useState(false)
  const inputRef = useRef<HTMLInputElement>(null)
  const inputId = useId()
  const errorId = useId()
  const isLarge = size === 'large'

  useEffect(() => {
    function handleKeyDown(event: KeyboardEvent) {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault()
        inputRef.current?.focus()
        inputRef.current?.select()
      }
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [])

  function handleSubmit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault()
    const repository = parseRepository(value)
    setIsInvalid(repository === null)
    if (repository) onSearch(repository)
  }

  return (
    <form role="search" onSubmit={handleSubmit} noValidate className="relative w-full">
      <label htmlFor={inputId} className="sr-only">
        {t.search.label}
      </label>
      <div
        className={`group flex items-center border bg-surface transition focus-within:border-link focus-within:ring-3 focus-within:ring-link/20 ${
          isInvalid ? 'border-danger' : 'border-control hover:border-muted'
        } ${isLarge ? 'gap-3 rounded-xl p-1.5 pl-4' : 'gap-2 rounded-lg p-1 pl-2.5'}`}
      >
        <SearchIcon
          className={`text-subtle transition-colors group-focus-within:text-link ${isLarge ? 'size-5' : 'size-4'}`}
        />
        <input
          ref={inputRef}
          id={inputId}
          value={value}
          onChange={(event) => {
            setValue(event.target.value)
            setIsInvalid(false)
          }}
          placeholder={isLarge ? t.search.placeholder : t.search.shortPlaceholder}
          autoCapitalize="none"
          autoComplete="off"
          autoFocus={autoFocus}
          spellCheck={false}
          aria-invalid={isInvalid}
          aria-describedby={isInvalid ? errorId : undefined}
          aria-keyshortcuts="Control+K Meta+K"
          // The wrapper shows the focus ring. Text under 16px makes iOS zoom in.
          className={`min-w-0 flex-1 bg-transparent text-ink text-ellipsis outline-none placeholder:text-subtle ${
            isLarge ? 'py-2 text-base' : 'text-base sm:text-sm'
          }`}
        />
        <kbd
          aria-hidden="true"
          className="hidden shrink-0 rounded-md border border-line-strong px-1.5 py-0.5 font-sans text-xs text-subtle group-focus-within:hidden lg:block"
        >
          {shortcut}
        </kbd>
        {isLarge ? (
          <button
            type="submit"
            className="rounded-lg bg-accent px-5 py-2 font-medium text-white transition hover:bg-accent-hover active:scale-[0.98]"
          >
            {t.search.submit}
          </button>
        ) : (
          <button
            type="submit"
            aria-label={t.search.submit}
            className="grid size-7 shrink-0 place-items-center rounded-md bg-raised text-muted transition hover:bg-line-strong hover:text-ink active:scale-95"
          >
            <ArrowIcon />
          </button>
        )}
      </div>
      {isInvalid && (
        <p
          id={errorId}
          role="alert"
          className={`text-sm text-danger ${
            isLarge
              ? 'mt-3'
              : 'absolute top-full left-0 z-10 w-64 wrap-anywhere sm:w-full mt-2 rounded-lg border border-danger-line bg-danger-surface p-3 shadow-lg shadow-black/40'
          }`}
        >
          {t.search.invalid}
        </p>
      )}
    </form>
  )
}
