import type { RepositoryRef } from '../lib/parseRepository'
import { fetchRepositoryData } from './client'

// Mirrors RepositoryOverview in backend/app/schemas.py.
export interface RepositoryOverview {
  name: string
  full_name: string
  owner: { login: string; avatar_url: string; url: string }
  url: string
  description: string | null
  homepage: string | null
  stars: number
  forks: number
  watchers: number
  open_issues_and_prs: number
  primary_language: string | null
  license: string | null
  topics: string[]
  default_branch: string
  is_fork: boolean
  is_archived: boolean
  is_empty: boolean
  created_at: string
  pushed_at: string | null
}

export function fetchRepository(
  ref: RepositoryRef,
  signal?: AbortSignal,
): Promise<RepositoryOverview> {
  return fetchRepositoryData(ref, '', signal)
}
