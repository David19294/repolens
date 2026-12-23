import { useQuery } from '@tanstack/react-query'
import { lazy } from 'react'
import {
  fetchCommitActivity,
  fetchCommits,
  fetchContributors,
  fetchLanguages,
  isStatisticsPending,
  pendingRetry,
} from '../../api/analytics'
import { repositoryKey } from '../../api/client'
import { useI18n } from '../../i18n/context'
import { summarizeWeeks } from '../../lib/chartData'
import type { RepositoryRef } from '../../lib/parseRepository'
import { ListSkeleton, Skeleton } from '../Skeleton'
import { ActivityLegend, ActivityStats } from './ActivityDetails'
import { AnalyticsSection } from './AnalyticsSection'
import { ChartFrame } from './ChartFrame'
import { CommitList } from './CommitList'
import { ContributorList } from './ContributorList'
import { DataTable } from './DataTable'
import { LanguageBreakdown } from './LanguageBreakdown'
import { SectionNav } from './SectionNav'

// Recharts is large, so it is downloaded only when a chart is shown.
const CommitActivityChart = lazy(() => import('./CommitActivityChart'))

interface Props {
  repository: RepositoryRef
}

/** Each section has its own query, so one failure leaves the others working. */
export function RepositoryAnalytics({ repository }: Props) {
  return (
    <>
      <SectionNav />
      <div className="mt-4 grid gap-4 md:grid-cols-2 lg:grid-cols-3">
        <CommitActivitySection repository={repository} />
        <LanguagesSection repository={repository} />
        <CommitsSection repository={repository} />
        <ContributorsSection repository={repository} />
      </div>
    </>
  )
}

function CommitActivitySection({ repository }: Props) {
  const { t, format } = useI18n()
  const query = useQuery({
    queryKey: [...repositoryKey(repository), 'commit-activity'],
    queryFn: ({ signal }) => fetchCommitActivity(repository, signal),
    ...pendingRetry,
  })
  const isComputing = isStatisticsPending(query.failureReason)

  return (
    <AnalyticsSection
      id="activity"
      title={t.activity.title}
      className="md:col-span-2"
      query={query}
      summary={(weeks) => {
        const { total } = summarizeWeeks(weeks)
        return t.activity.summary(total, format.formatNumber(total))
      }}
      aside={() => <ActivityLegend />}
      skeleton={<Skeleton className="h-72 w-full" />}
      isLoadingMessageVisible={isComputing}
      loadingMessage={isComputing ? t.activity.computing : t.activity.loading}
      emptyMessage={t.activity.empty}
      isEmpty={(weeks) => weeks.every((week) => week.commits === 0)}
    >
      {(weeks) => (
        <>
          <ActivityStats weeks={weeks} />
          <ChartFrame height={224}>
            <CommitActivityChart weeks={weeks} average={summarizeWeeks(weeks).average} />
          </ChartFrame>
          <DataTable
            summary={t.activity.showTable}
            columns={[t.activity.weekColumn, t.activity.commitsColumn]}
            rows={weeks.map((week) => [
              format.formatWeek(week.week_start),
              format.formatNumber(week.commits),
            ])}
          />
        </>
      )}
    </AnalyticsSection>
  )
}

function LanguagesSection({ repository }: Props) {
  const { t, format } = useI18n()
  const query = useQuery({
    queryKey: [...repositoryKey(repository), 'languages'],
    queryFn: ({ signal }) => fetchLanguages(repository, signal),
  })

  return (
    <AnalyticsSection
      id="languages"
      title={t.languages.title}
      query={query}
      summary={({ length }) => t.languages.summary(length, format.formatNumber(length))}
      loadingMessage={t.languages.loading}
      skeleton={<ListSkeleton rows={6} />}
      emptyMessage={t.languages.empty}
    >
      {(languages) => <LanguageBreakdown languages={languages} />}
    </AnalyticsSection>
  )
}

function CommitsSection({ repository }: Props) {
  const { t, format } = useI18n()
  const query = useQuery({
    queryKey: [...repositoryKey(repository), 'commits'],
    queryFn: ({ signal }) => fetchCommits(repository, signal),
  })

  return (
    <AnalyticsSection
      id="commits"
      title={t.commits.title}
      // On tablets, languages and contributors share the row above.
      className="md:col-span-2 md:max-lg:order-last"
      query={query}
      summary={({ length }) => t.commits.summary(length, format.formatNumber(length))}
      loadingMessage={t.commits.loading}
      skeleton={<ListSkeleton rows={7} />}
      emptyMessage={t.commits.empty}
    >
      {(commits) => <CommitList commits={commits} />}
    </AnalyticsSection>
  )
}

function ContributorsSection({ repository }: Props) {
  const { t } = useI18n()
  const query = useQuery({
    queryKey: [...repositoryKey(repository), 'contributors'],
    queryFn: ({ signal }) => fetchContributors(repository, signal),
  })

  return (
    <AnalyticsSection
      id="contributors"
      title={t.contributors.title}
      query={query}
      summary={() => t.contributors.summary}
      loadingMessage={t.contributors.loading}
      skeleton={<ListSkeleton rows={9} />}
      emptyMessage={t.contributors.empty}
    >
      {(contributors) => <ContributorList contributors={contributors} />}
    </AnalyticsSection>
  )
}
