import type { Contributor } from '../../api/analytics'
import { useI18n } from '../../i18n/context'
import { ExpandableList } from './ExpandableList'

/** Asks for a small image, at twice the displayed size for sharp screens. */
function smallAvatar(url: string, size: number) {
  const avatar = new URL(url)
  avatar.searchParams.set('s', String(size * 2))
  return avatar.href
}

// The link covers the row, so all of it can be clicked.
const linkClass =
  'wrap-anywhere after:absolute after:inset-0 after:rounded-lg focus-visible:outline-none focus-visible:after:outline-2 focus-visible:after:outline-link'

/** A ranking that opens with the person who has contributed the most. */
export function ContributorList({ contributors }: { contributors: Contributor[] }) {
  const { t, format } = useI18n()
  const lead = contributors[0]

  return (
    <ExpandableList items={contributors} limit={9} showAll={t.contributors.showAll}>
      {(visible) => (
        <ol>
          <li className="relative mb-3 flex items-center gap-3.5 rounded-lg border border-line-strong bg-raised p-3 transition-colors hover:border-series">
            <img
              src={smallAvatar(lead.avatar_url, 48)}
              alt=""
              width={48}
              height={48}
              loading="lazy"
              className="size-12 rounded-full ring-2 ring-series ring-offset-2 ring-offset-raised"
            />
            <div className="min-w-0">
              <p className="text-xs text-link">{t.contributors.lead}</p>
              <a
                href={lead.url}
                target="_blank"
                rel="noreferrer"
                className={`font-semibold tracking-tight ${linkClass}`}
              >
                {lead.login}
              </a>
              <p className="text-xs text-muted">
                {t.contributors.contributions(
                  lead.contributions,
                  format.formatNumber(lead.contributions),
                )}
              </p>
            </div>
          </li>
          {visible.slice(1).map((contributor, index) => (
            <li
              key={contributor.login}
              className="group relative -mx-2 flex items-center gap-3 rounded-lg px-2 py-1.5 transition-colors hover:bg-raised"
            >
              <span
                aria-hidden="true"
                className="w-5 text-right text-xs text-subtle tabular-nums"
              >
                {index + 2}
              </span>
              <img
                src={smallAvatar(contributor.avatar_url, 28)}
                alt=""
                width={28}
                height={28}
                loading="lazy"
                className="size-7 rounded-full bg-raised"
              />
              <a
                href={contributor.url}
                target="_blank"
                rel="noreferrer"
                className={`min-w-0 flex-1 text-sm font-medium ${linkClass}`}
              >
                {contributor.login}
              </a>
              <span
                aria-hidden="true"
                className="h-1 w-14 overflow-hidden rounded-full bg-raised transition-colors group-hover:bg-line-strong sm:w-16"
              >
                <span
                  className="block h-full min-w-0.5 rounded-full bg-series-quiet transition-colors group-hover:bg-series"
                  style={{ width: `${(contributor.contributions / lead.contributions) * 100}%` }}
                />
              </span>
              <span className="w-12 text-right text-xs text-muted tabular-nums">
                {format.formatNumber(contributor.contributions)}
                <span className="sr-only">
                  {' '}
                  {t.contributors.contributionsUnit(contributor.contributions)}
                </span>
              </span>
            </li>
          ))}
        </ol>
      )}
    </ExpandableList>
  )
}
