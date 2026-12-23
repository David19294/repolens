import { useEffect, useRef, useState } from 'react'
import type { RepositoryOverview } from '../api/repositories'
import type { RepositoryRef } from '../lib/parseRepository'
import { Skeleton } from './Skeleton'

interface Props {
  /** The searched name, shown until the repository has loaded. */
  requested: RepositoryRef
  repository: RepositoryOverview | undefined
  isLoading: boolean
  /** Only matters when the page opens; later changes are ignored. */
  moveFocus: boolean
}

export function RepositoryTitle({ requested, repository, isLoading, moveFocus }: Props) {
  const headingRef = useRef<HTMLHeadingElement>(null)
  const owner = repository?.owner.login ?? requested.owner
  const name = repository?.name ?? requested.repo

  // The search that opened this view is gone, so move focus to the new content.
  const [focusOnOpen] = useState(moveFocus)
  useEffect(() => {
    if (focusOnOpen) headingRef.current?.focus({ preventScroll: true })
  }, [focusOnOpen])

  return (
    <div className="flex items-center gap-3.5">
      {repository && (
        <img
          src={repository.owner.avatar_url}
          alt=""
          width={44}
          height={44}
          className="size-11 shrink-0 rounded-xl ring-1 ring-line-strong"
        />
      )}
      {isLoading && <Skeleton className="size-11 shrink-0" />}
      <h1
        ref={headingRef}
        tabIndex={-1}
        className="min-w-0 text-2xl leading-tight font-semibold tracking-tight wrap-anywhere outline-none sm:text-3xl"
      >
        <span className="font-normal text-muted">{owner}</span>
        <span className="font-normal text-subtle">/</span>
        <span>{name}</span>
      </h1>
    </div>
  )
}
