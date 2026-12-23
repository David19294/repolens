import type { RepositoryRef } from '../lib/parseRepository'

export class ApiError extends Error {
  readonly code: string
  readonly retryAfter: number | null

  constructor(code: string, message: string, retryAfter: number | null = null) {
    super(message)
    this.name = 'ApiError'
    this.code = code
    this.retryAfter = retryAfter
  }
}

const unreachable = () =>
  new ApiError('api_unreachable', 'Could not reach the RepoLens server.')

/** Where the API is. Empty means this site's own address, as in development. */
const apiUrl = () => (import.meta.env.VITE_API_URL ?? '').trim().replace(/\/$/, '')

/** The query key shared by everything about one repository. */
export function repositoryKey(ref: RepositoryRef | null) {
  // GitHub treats names as case-insensitive.
  return ['repository', ref?.owner.toLowerCase(), ref?.repo.toLowerCase()]
}

/** Fetches a repository endpoint, such as `/languages`, or the overview for ''. */
export async function fetchRepositoryData<T>(
  { owner, repo }: RepositoryRef,
  section: string,
  signal?: AbortSignal,
): Promise<T> {
  const url = `${apiUrl()}/api/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}${section}`

  let response: Response
  try {
    response = await fetch(url, { signal })
  } catch (error) {
    if (signal?.aborted) throw error
    throw unreachable()
  }
  // 202 has no data yet; its body has the same format as an error.
  if (response.ok && response.status !== 202) return (await response.json()) as T

  // A proxy error has no JSON body when the backend is not running.
  const body = await response.json().catch(() => null)
  if (typeof body?.code !== 'string' || typeof body.message !== 'string') {
    throw unreachable()
  }
  throw new ApiError(body.code, body.message, body.retry_after ?? null)
}
