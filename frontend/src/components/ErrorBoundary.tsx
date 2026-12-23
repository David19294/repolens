import { Component, type ReactNode } from 'react'
import { useI18n } from '../i18n/context'
import { useDocumentTitle } from '../lib/useDocumentTitle'
import { BrandMark, Wordmark } from './Brand'
import { AlertIcon } from './icons'
import { LanguageSelector } from './LanguageSelector'

/** Shows a full page instead of a blank one when the interface fails unexpectedly. */
export class ErrorBoundary extends Component<{ children: ReactNode }, { hasFailed: boolean }> {
  state = { hasFailed: false }

  static getDerivedStateFromError() {
    return { hasFailed: true }
  }

  render() {
    return this.state.hasFailed ? <CrashPage /> : this.props.children
  }
}

/** Never shows the error itself. Both actions load the site again, with fresh data. */
function CrashPage() {
  const { t } = useI18n()
  useDocumentTitle(`${t.page.errorTitle} · RepoLens`)

  return (
    <div className="mx-auto flex min-h-svh max-w-6xl flex-col px-4 sm:px-6">
      <header className="flex items-center gap-2.5 py-5">
        <BrandMark className="size-8" />
        <Wordmark className="text-xl" />
        <div className="ml-auto">
          <LanguageSelector />
        </div>
      </header>
      <main className="flex flex-1 items-center justify-center pt-6 pb-24">
        <div className="w-full max-w-lg animate-enter rounded-xl border border-line-strong bg-surface p-6 sm:p-8">
          <AlertIcon className="size-7 text-danger" />
          <div role="alert">
            <h1 className="mt-4 text-2xl leading-tight font-semibold tracking-tight sm:text-3xl">
              {t.page.errorTitle}
            </h1>
            <p className="mt-3 text-muted text-pretty">{t.crash.text}</p>
          </div>
          <div className="mt-6 flex flex-wrap gap-3 text-sm font-medium">
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="rounded-lg bg-accent px-4 py-2 text-white transition-colors hover:bg-accent-hover"
            >
              {t.crash.reload}
            </button>
            <a
              href="/"
              className="rounded-lg border border-line-strong bg-raised px-4 py-2 transition-colors hover:border-muted hover:bg-line-strong"
            >
              {t.notFound.goHome}
            </a>
          </div>
        </div>
      </main>
    </div>
  )
}
