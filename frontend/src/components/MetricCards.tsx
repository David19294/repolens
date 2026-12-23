import type { RepositoryOverview } from '../api/repositories'
import { useI18n } from '../i18n/context'
import { EyeIcon, ForkIcon, IssueIcon, StarIcon } from './icons'

interface Props {
  repository: RepositoryOverview
  /** When the data arrived, in milliseconds. */
  fetchedAt: number
}

const DAY = 24 * 60 * 60 * 1000

/** Stars lead; the rest are also shown relative to stars, to compare repositories. */
export function MetricCards({ repository, fetchedAt }: Props) {
  const { t, format } = useI18n()
  const { formatDecimal, formatNumber } = format
  const { stars } = repository
  const days = Math.max((fetchedAt - Date.parse(repository.created_at)) / DAY, 1)
  const perHundredStars = (value: number) =>
    stars > 0 ? t.metrics.perHundredStars(formatDecimal((value / stars) * 100)) : null

  const others = [
    { label: t.metrics.forks, value: repository.forks, icon: ForkIcon },
    { label: t.metrics.watchers, value: repository.watchers, icon: EyeIcon },
    { label: t.metrics.openIssues, value: repository.open_issues_and_prs, icon: IssueIcon },
  ]

  return (
    <dl className="mt-6 grid grid-cols-3 gap-2 sm:gap-4 lg:grid-cols-[1.35fr_1fr_1fr_1fr]">
      <div className="group relative col-span-3 overflow-hidden rounded-xl border border-line-strong bg-raised p-4 transition-colors hover:border-series sm:p-5 lg:col-span-1">
        <StarIcon className="absolute -right-5 -bottom-7 size-32 text-line-strong/60 transition-transform duration-500 group-hover:rotate-12" />
        <dt className="flex items-center gap-2 text-sm font-medium text-muted">
          <StarIcon className="size-4 text-link" />
          {t.metrics.stars}
        </dt>
        <dd className="relative mt-2">
          <span className="block text-4xl font-semibold tracking-tight">
            {formatNumber(stars)}
          </span>
          <span className="mt-1.5 block text-sm text-muted">
            {t.metrics.starsPerDay(
              formatDecimal(stars / days),
              String(new Date(repository.created_at).getUTCFullYear()),
            )}
          </span>
        </dd>
      </div>

      {others.map(({ label, value, icon: MetricIcon }) => (
        <div
          key={label}
          className="group flex min-w-0 flex-col rounded-xl border border-line bg-surface p-3 transition-colors hover:border-line-strong hover:bg-raised sm:p-5"
        >
          <dt className="flex items-start gap-2 text-xs text-muted sm:items-center sm:text-sm sm:font-medium">
            <MetricIcon className="hidden size-4 text-subtle transition-colors group-hover:text-link sm:block" />
            {label}
          </dt>
          <dd className="mt-auto pt-2">
            <span className="block text-xl font-semibold tracking-tight sm:text-3xl">
              {formatNumber(value)}
            </span>
            {perHundredStars(value) && (
              <span className="mt-1.5 hidden text-sm text-subtle sm:block">
                {perHundredStars(value)}
              </span>
            )}
          </dd>
        </div>
      ))}
    </dl>
  )
}
