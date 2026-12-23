import type { Commit } from '../../api/analytics'
import { useI18n } from '../../i18n/context'
import { groupCommits, splitPullRequest } from '../../lib/chartData'
import { ExpandableList } from './ExpandableList'

// The API writes this in place of an email address.
const HIDDEN_EMAIL = '[email hidden]'

/** A timeline of commits, grouped by day. */
export function CommitList({ commits }: { commits: Commit[] }) {
  const { t, format } = useI18n()
  const day = ({ date }: Commit) => (date ? format.formatDay(date) : t.commits.unknownDate)

  return (
    <ExpandableList items={commits} limit={7} showAll={t.commits.showAll}>
      {(visible) => (
        // The rail runs behind the markers of every day and commit.
        <ol className="relative space-y-4 before:absolute before:inset-y-2 before:left-[5px] before:w-px before:bg-line-strong">
          {groupCommits(visible, day).map((group) => (
            <li key={group.commits[0].sha}>
              <h3 className="flex items-center gap-3 text-xs font-medium text-muted">
                <span
                  aria-hidden="true"
                  className="relative size-[11px] rounded-full border-2 border-series bg-surface"
                />
                {group.label}
              </h3>
              <ul className="mt-1.5 -mr-2 pl-4 sm:pl-6">
                {group.commits.map((commit) => (
                  <CommitRow key={commit.sha} commit={commit} />
                ))}
              </ul>
            </li>
          ))}
        </ol>
      )}
    </ExpandableList>
  )
}

function CommitRow({ commit }: { commit: Commit }) {
  const { t, format } = useI18n()
  const translate = (text: string) => text.replaceAll(HIDDEN_EMAIL, t.commits.emailHidden)
  const [message, pullRequest] = splitPullRequest(translate(commit.message))

  return (
    <li className="group relative flex items-start gap-3 rounded-lg px-2 py-2 transition-colors hover:bg-raised">
      <span
        aria-hidden="true"
        className="mt-0.5 grid size-7 shrink-0 place-items-center rounded-md bg-raised text-xs font-semibold text-muted uppercase transition-colors group-hover:bg-line-strong group-hover:text-ink"
      >
        {commit.author.charAt(0)}
      </span>
      <div className="min-w-0 flex-1">
        <a
          href={commit.url}
          target="_blank"
          rel="noreferrer"
          // The link covers the row, so all of it can be clicked.
          className="text-sm leading-snug font-medium wrap-anywhere after:absolute after:inset-0 after:rounded-lg focus-visible:outline-none focus-visible:after:outline-2 focus-visible:after:outline-link"
        >
          {message || t.commits.noMessage}
          {pullRequest && <span className="font-normal text-subtle"> {pullRequest}</span>}
        </a>
        <p className="mt-0.5 flex flex-wrap gap-x-1.5 text-xs text-subtle">
          <span className="text-muted wrap-anywhere">{translate(commit.author)}</span>
          {commit.date && (
            <>
              <span aria-hidden="true">·</span>
              <time dateTime={commit.date}>{format.formatTime(commit.date)}</time>
            </>
          )}
        </p>
      </div>
      <code className="mt-0.5 shrink-0 font-mono text-xs text-subtle transition-colors group-hover:text-link">
        {commit.short_sha}
      </code>
    </li>
  )
}
