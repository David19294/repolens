import type { RepositoryOverview } from '../api/repositories'
import { useI18n } from '../i18n/context'
import type { RepositoryRef } from '../lib/parseRepository'
import { BrandMark, Wordmark } from './Brand'
import { ExternalIcon, GitHubIcon } from './icons'
import { LanguageSelector } from './LanguageSelector'
import { RepositorySearch } from './RepositorySearch'

interface Props {
  repository: RepositoryOverview | undefined
  onSearch: (repository: RepositoryRef) => void
  onHome: () => void
}

/** On phones this is one row: home, search, GitHub and language. The page shows the name. */
export function DashboardHeader({ repository, onSearch, onHome }: Props) {
  const { t } = useI18n()

  return (
    <header className="relative z-20 border-b border-line bg-canvas/90 backdrop-blur-md sm:sticky sm:top-0">
      <div className="mx-auto flex h-14 max-w-7xl items-center gap-2 px-4 sm:h-16 sm:gap-4 sm:px-6">
        <button
          type="button"
          onClick={onHome}
          aria-label={t.header.home}
          className="group flex shrink-0 items-center gap-2 rounded-lg"
        >
          <BrandMark className="size-7 transition-transform duration-300 group-hover:rotate-12" />
          <Wordmark className="hidden text-lg lg:inline" />
        </button>

        {repository && (
          <div className="hidden min-w-0 animate-enter items-center gap-2.5 border-l border-line-strong pl-4 md:flex">
            <img
              src={repository.owner.avatar_url}
              alt=""
              width={24}
              height={24}
              className="size-6 shrink-0 rounded-md"
            />
            <p className="truncate text-sm font-medium">{repository.full_name}</p>
          </div>
        )}

        <div className="flex min-w-0 flex-1 items-center justify-end gap-2 sm:gap-3">
          <div className="w-full min-w-0 sm:max-w-72 lg:max-w-80">
            <RepositorySearch onSearch={onSearch} size="compact" />
          </div>
          {repository && (
            <a
              href={repository.url}
              target="_blank"
              rel="noreferrer"
              aria-label={t.header.viewOnGitHub}
              className="group flex h-9.5 shrink-0 items-center gap-2 rounded-lg border border-line-strong bg-surface px-2.5 text-sm font-medium transition hover:border-muted hover:bg-raised sm:px-3"
            >
              <GitHubIcon />
              <span className="hidden sm:inline">GitHub</span>
              <ExternalIcon className="hidden size-3.5 text-subtle transition group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:text-ink sm:block" />
            </a>
          )}
          <LanguageSelector />
        </div>
      </div>
    </header>
  )
}
