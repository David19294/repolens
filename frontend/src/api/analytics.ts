import type { RepositoryRef } from '../lib/parseRepository'
import { ApiError, fetchRepositoryData } from './client'

// These mirror the response models in backend/app/schemas.py.
export interface Language {
  name: string
  bytes: number
  percentage: number
}

export interface Commit {
  sha: string
  short_sha: string
  message: string
  author: string
  date: string | null
  url: string
}

export interface CommitWeek {
  /** The Sunday that starts the week, as YYYY-MM-DD. */
  week_start: string
  commits: number
}

export interface Contributor {
  login: string
  avatar_url: string
  url: string
  contributions: number
}

export const fetchLanguages = (ref: RepositoryRef, signal?: AbortSignal) =>
  fetchRepositoryData<Language[]>(ref, '/languages', signal)

export const fetchCommits = (ref: RepositoryRef, signal?: AbortSignal) =>
  fetchRepositoryData<Commit[]>(ref, '/commits', signal)

export const fetchCommitActivity = (ref: RepositoryRef, signal?: AbortSignal) =>
  fetchRepositoryData<CommitWeek[]>(ref, '/commit-activity', signal)

export const fetchContributors = (ref: RepositoryRef, signal?: AbortSignal) =>
  fetchRepositoryData<Contributor[]>(ref, '/contributors', signal)

/** How many more times to ask while GitHub is computing statistics. */
export const MAX_PENDING_RETRIES = 5

export const isStatisticsPending = (error: Error | null) =>
  error instanceof ApiError && error.code === 'statistics_pending'

/** Query options that poll while statistics are pending, for about 34 seconds. */
export const pendingRetry = {
  retry: (failureCount: number, error: Error) =>
    isStatisticsPending(error) && failureCount < MAX_PENDING_RETRIES,
  retryDelay: (failureCount: number) => Math.min(2000 * 2 ** failureCount, 10_000),
}
