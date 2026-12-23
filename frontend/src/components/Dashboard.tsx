import { useQuery } from '@tanstack/react-query'
import { useEffect } from 'react'
import { repositoryKey } from '../api/client'
import { fetchRepository } from '../api/repositories'
import { useI18n } from '../i18n/context'
import type { RepositoryRef } from '../lib/parseRepository'
import { useDocumentTitle } from '../lib/useDocumentTitle'
import { RepositoryAnalytics } from './analytics/RepositoryAnalytics'
import { DashboardHeader } from './DashboardHeader'
import { DashboardSkeleton } from './DashboardSkeleton'
import { ErrorMessage } from './ErrorMessage'
import { RepositoryOverview } from './RepositoryOverview'
import { RepositoryTitle } from './RepositoryTitle'
import { SlowNotice } from './SlowNotice'

interface Props {
  repository: RepositoryRef
  onSearch: (repository: RepositoryRef) => void
  onHome: () => void
  /** Whether to move focus to the repository name when this page opens. */
  moveFocus: boolean
  /** Receives the name that GitHub uses, which may differ from the requested one. */
  onCanonicalName: (fullName: string) => void
}

export function Dashboard({
  repository,
  onSearch,
  onHome,
  moveFocus,
  onCanonicalName,
}: Props) {
  const { t } = useI18n()
  const name = `${repository.owner}/${repository.repo}`
  const { data, dataUpdatedAt, error, errorUpdatedAt, isFetching, isPending, refetch } =
    useQuery({
      queryKey: repositoryKey(repository),
      queryFn: ({ signal }) => fetchRepository(repository, signal),
    })

  const canonicalName = data?.full_name
  useEffect(() => {
    if (canonicalName) onCanonicalName(canonicalName)
  }, [canonicalName, onCanonicalName])

  useDocumentTitle(`${data?.full_name ?? name} · RepoLens`)

  return (
    <>
      <DashboardHeader repository={data} onSearch={onSearch} onHome={onHome} />
      <main className="mx-auto max-w-7xl px-4 pt-6 pb-10 sm:px-6">
        <p role="status" className="sr-only">
          {isPending ? t.overview.loading(name) : ''}
        </p>
        <RepositoryTitle
          requested={repository}
          repository={data}
          isLoading={isPending}
          moveFocus={moveFocus}
        />
        {isPending && <DashboardSkeleton />}
        {error && !isFetching && (
          <div className="mt-5 max-w-xl">
            <ErrorMessage
              error={error}
              occurredAt={errorUpdatedAt}
              onRetry={() => void refetch()}
            />
          </div>
        )}
        {data && <RepositoryOverview repository={data} fetchedAt={dataUpdatedAt} />}
        {data && !data.is_empty && <RepositoryAnalytics repository={repository} />}
      </main>
      {/* The sections load after this request, when the API is already awake. */}
      <SlowNotice isWaiting={isFetching} />
    </>
  )
}
