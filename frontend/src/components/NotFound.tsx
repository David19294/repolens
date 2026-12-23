import { useI18n } from '../i18n/context'
import type { RepositoryRef } from '../lib/parseRepository'
import { useDocumentTitle } from '../lib/useDocumentTitle'
import { DashboardHeader } from './DashboardHeader'

interface Props {
  onSearch: (repository: RepositoryRef) => void
  onHome: () => void
}

/** Shown for any address that cannot be a repository. */
export function NotFound({ onSearch, onHome }: Props) {
  const { t } = useI18n()
  useDocumentTitle(`${t.page.notFoundTitle} · RepoLens`)

  return (
    <>
      <DashboardHeader repository={undefined} onSearch={onSearch} onHome={onHome} />
      <main className="mx-auto max-w-7xl px-4 pt-6 pb-10 sm:px-6">
        <h1 className="text-2xl leading-tight font-semibold tracking-tight sm:text-3xl">
          {t.page.notFoundTitle}
        </h1>
        <p className="mt-3 max-w-xl text-muted text-pretty">
          {t.notFound.textBeforeExample}{' '}
          <code className="font-mono text-sm text-ink">/pallets/flask</code>.{' '}
          {t.notFound.textAfterExample}
        </p>
        <button
          type="button"
          onClick={onHome}
          className="mt-5 rounded-lg border border-line-strong bg-raised px-3 py-1.5 text-sm font-medium transition-colors hover:border-muted hover:bg-line-strong"
        >
          {t.notFound.goHome}
        </button>
      </main>
    </>
  )
}
