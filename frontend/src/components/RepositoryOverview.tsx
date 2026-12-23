import type { ReactNode } from 'react'
import type { RepositoryOverview as Repository } from '../api/repositories'
import { useI18n } from '../i18n/context'
import { BranchIcon, CalendarIcon, CodeIcon, CommitIcon, LinkIcon, ScaleIcon } from './icons'
import { MetricCards } from './MetricCards'

interface Props {
  repository: Repository
  /** When the data arrived, in milliseconds. */
  fetchedAt: number
}

/** The description, details and key metrics. RepositoryTitle shows the name. */
export function RepositoryOverview({ repository, fetchedAt }: Props) {
  const { t, format } = useI18n()
  const badges = [
    repository.is_archived && t.overview.archived,
    repository.is_fork && t.overview.fork,
  ].filter((badge) => badge !== false)

  return (
    <section aria-label={t.overview.label} className="animate-enter">
      <p className="mt-4 max-w-3xl text-muted text-pretty wrap-anywhere">
        {repository.description ?? t.overview.noDescription}
      </p>

      {(badges.length > 0 || repository.topics.length > 0) && (
        <div className="mt-3 flex flex-wrap items-center gap-1.5 text-xs">
          {badges.map((badge) => (
            <span
              key={badge}
              className="rounded-md border border-warn/40 px-2 py-0.5 font-medium text-warn"
            >
              {badge}
            </span>
          ))}
          {repository.topics.length > 0 && (
            <ul aria-label={t.overview.topics} className="contents">
              {repository.topics.map((topic) => (
                <li key={topic} className="rounded-md bg-raised px-2 py-0.5 text-muted">
                  {topic}
                </li>
              ))}
            </ul>
          )}
        </div>
      )}

      <dl className="mt-5 grid grid-cols-2 gap-x-6 gap-y-3 border-t border-line pt-4 text-sm sm:flex sm:flex-wrap sm:gap-x-8">
        <Detail icon={<CodeIcon />} label={t.overview.mainLanguage}>
          {repository.primary_language ?? t.overview.noLanguage}
        </Detail>
        <Detail icon={<ScaleIcon />} label={t.overview.license}>
          {repository.license ?? t.overview.noLicense}
        </Detail>
        <Detail icon={<BranchIcon />} label={t.overview.defaultBranch}>
          {repository.default_branch}
        </Detail>
        <Detail icon={<CalendarIcon />} label={t.overview.created}>
          {format.formatDay(repository.created_at)}
        </Detail>
        <Detail icon={<CommitIcon />} label={t.overview.lastPush}>
          {repository.pushed_at
            ? format.formatDay(repository.pushed_at)
            : t.overview.neverPushed}
        </Detail>
        {repository.homepage && (
          <Detail icon={<LinkIcon />} label={t.overview.website}>
            <a
              href={repository.homepage}
              target="_blank"
              rel="noreferrer"
              className="text-link underline-offset-4 hover:underline"
            >
              {repository.homepage.replace(/^https?:\/\/|\/$/g, '')}
            </a>
          </Detail>
        )}
      </dl>

      {repository.is_empty && (
        <p className="mt-5 rounded-xl border border-line bg-surface px-4 py-3 text-muted">
          {t.overview.empty}
        </p>
      )}

      <MetricCards repository={repository} fetchedAt={fetchedAt} />
    </section>
  )
}

function Detail({ icon, label, children }: { icon: ReactNode; label: string; children: ReactNode }) {
  return (
    <div className="min-w-0">
      <dt className="flex items-center gap-1.5 text-xs text-subtle">
        {icon}
        {label}
      </dt>
      <dd className="mt-1 wrap-anywhere">{children}</dd>
    </div>
  )
}
