import type { UseQueryResult } from '@tanstack/react-query'
import { useId, type ReactNode } from 'react'
import { ErrorMessage } from '../ErrorMessage'

interface Props<T> {
  /** The target of links in SectionNav. */
  id: string
  title: string
  query: UseQueryResult<T[]>
  /** A short line under the title, once there is data. */
  summary?: (data: T[]) => ReactNode
  /** Content beside the title, such as a legend, once there is data. */
  aside?: (data: T[]) => ReactNode
  loadingMessage: string
  /** Shows the loading message to everyone, not only to screen readers. */
  isLoadingMessageVisible?: boolean
  skeleton: ReactNode
  emptyMessage: string
  /** Overrides the check for an empty list. */
  isEmpty?: (data: T[]) => boolean
  className?: string
  children: (data: T[]) => ReactNode
}

/** A panel that shows the loading, error, empty or loaded state of one query. */
export function AnalyticsSection<T>({
  id,
  title,
  query,
  summary,
  aside,
  loadingMessage,
  isLoadingMessageVisible = false,
  skeleton,
  emptyMessage,
  isEmpty = (data) => data.length === 0,
  className = '',
  children,
}: Props<T>) {
  const titleId = useId()
  const { data, error, errorUpdatedAt, isFetching, isPending, refetch } = query
  const filled = data && !isEmpty(data) ? data : null

  return (
    <section
      id={id}
      aria-labelledby={titleId}
      aria-busy={isPending}
      className={`panel flex min-w-0 scroll-mt-16 flex-col p-4 sm:scroll-mt-20 sm:p-5 ${className}`}
    >
      <div className="mb-5 flex flex-wrap items-start justify-between gap-x-6 gap-y-3">
        <div>
          <h2 id={titleId} className="font-semibold tracking-tight">
            {title}
          </h2>
          {filled && summary && (
            <p className="mt-0.5 text-sm text-subtle">{summary(filled)}</p>
          )}
        </div>
        {filled && aside?.(filled)}
      </div>
      <p
        role="status"
        className={isPending && isLoadingMessageVisible ? 'mb-3 text-sm text-muted' : 'sr-only'}
      >
        {isPending ? loadingMessage : ''}
      </p>
      {isPending && skeleton}
      {filled && <div className="flex flex-1 animate-enter flex-col">{children(filled)}</div>}
      {data && !filled && (
        <p className="grid flex-1 place-items-center rounded-lg border border-dashed border-line-strong px-4 py-10 text-center text-sm text-muted">
          {emptyMessage}
        </p>
      )}
      {error && !isFetching && (
        <div className={data ? 'mt-4' : ''}>
          <ErrorMessage
            error={error}
            occurredAt={errorUpdatedAt}
            onRetry={() => void refetch()}
          />
        </div>
      )}
    </section>
  )
}
