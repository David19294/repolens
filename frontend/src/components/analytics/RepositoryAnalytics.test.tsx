// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { MAX_PENDING_RETRIES } from '../../api/analytics'
import { RepositoryAnalytics } from './RepositoryAnalytics'

const pending = () =>
  Response.json(
    { code: 'statistics_pending', message: 'Still computing.', retry_after: null },
    { status: 202 },
  )
const failure = () =>
  Response.json(
    { code: 'github_unavailable', message: 'GitHub is down.', retry_after: null },
    { status: 502 },
  )

let replies: Record<string, () => Response>
let requests: string[]

beforeEach(() => {
  vi.useFakeTimers()
  requests = []
  replies = {
    languages: () => Response.json([{ name: 'Python', bytes: 1200, percentage: 100 }]),
    commits: () =>
      Response.json([
        {
          sha: 'abcdef1234',
          short_sha: 'abcdef1',
          message: 'Fix routing',
          author: 'davidism',
          date: '2026-10-30T15:05:22Z',
          url: 'https://github.com/pallets/flask/commit/abcdef1234',
        },
      ]),
    'commit-activity': () => Response.json([{ week_start: '2026-10-04', commits: 4 }]),
    contributors: () =>
      Response.json([
        {
          login: 'mitsuhiko',
          avatar_url: 'https://avatars.githubusercontent.com/u/7396',
          url: 'https://github.com/mitsuhiko',
          contributions: 1189,
        },
      ]),
  }
  vi.stubGlobal('fetch', async (path: string) => {
    const section = path.split('/').at(-1)!
    requests.push(section)
    return replies[section]()
  })
  // jsdom has no ResizeObserver, which Recharts uses to follow its container.
  vi.stubGlobal(
    'ResizeObserver',
    class {
      observe() {}
      unobserve() {}
      disconnect() {}
    },
  )
})

afterEach(() => {
  cleanup()
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

const wait = (ms: number) => act(() => vi.advanceTimersByTimeAsync(ms))
const section = (name: string) => within(screen.getByRole('region', { name }))
const activityRequests = () => requests.filter((name) => name === 'commit-activity').length

async function renderAnalytics() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  render(
    <QueryClientProvider client={client}>
      <RepositoryAnalytics repository={{ owner: 'pallets', repo: 'flask' }} />
    </QueryClientProvider>,
  )
  expect(screen.getByText('Loading languages…')).toBeTruthy()
  await wait(10)
}

it('shows every section', async () => {
  await renderAnalytics()

  const commits = section('Recent commits')
  expect(commits.getByRole('link', { name: 'Fix routing' }).getAttribute('href')).toBe(
    'https://github.com/pallets/flask/commit/abcdef1234',
  )
  expect(commits.getByText('davidism')).toBeTruthy()
  expect(commits.getByText('abcdef1')).toBeTruthy()

  const contributors = section('Top contributors')
  expect(contributors.getByRole('link', { name: 'mitsuhiko' }).getAttribute('href')).toBe(
    'https://github.com/mitsuhiko',
  )
  expect(contributors.getByText('1,189 contributions')).toBeTruthy()

  expect(section('Languages').getByText('Python')).toBeTruthy()
  expect(section('Commit activity').getByText(/^4 commits/)).toBeTruthy()
})

it('keeps other sections when one fails, and can retry it', async () => {
  const working = replies.contributors
  replies.contributors = failure
  await renderAnalytics()

  const contributors = section('Top contributors')
  expect(contributors.getByRole('alert').textContent).toContain('GitHub is having problems')
  expect(screen.getAllByRole('alert')).toHaveLength(1)
  expect(screen.getByRole('link', { name: 'Fix routing' })).toBeTruthy()

  replies.contributors = working
  fireEvent.click(contributors.getByRole('button', { name: 'Try again' }))
  await wait(10)
  expect(contributors.getByRole('link', { name: 'mitsuhiko' })).toBeTruthy()
  expect(screen.queryByRole('alert')).toBeNull()
})

it('shows empty states', async () => {
  replies = {
    languages: () => Response.json([]),
    commits: () => Response.json([]),
    contributors: () => Response.json([]),
    'commit-activity': () => Response.json([{ week_start: '2026-10-04', commits: 0 }]),
  }
  await renderAnalytics()

  expect(screen.getByText('GitHub did not detect any languages.')).toBeTruthy()
  expect(screen.getByText('This repository has no commits yet.')).toBeTruthy()
  expect(screen.getByText('No contributors found.')).toBeTruthy()
  expect(screen.getByText('No commits in the last year.')).toBeTruthy()
})

it('polls until pending statistics are ready', async () => {
  const ready = replies['commit-activity']
  replies['commit-activity'] = pending
  await renderAnalytics()
  expect(screen.getByText(/GitHub is computing these statistics/)).toBeTruthy()

  replies['commit-activity'] = ready
  await wait(2000)
  expect(section('Commit activity').getByText(/^4 commits/)).toBeTruthy()
  expect(activityRequests()).toBe(2)
})

it('stops polling after the limit', async () => {
  replies['commit-activity'] = pending
  await renderAnalytics()

  await wait(120_000)
  expect(activityRequests()).toBe(MAX_PENDING_RETRIES + 1)
  expect(section('Commit activity').getByRole('alert').textContent).toContain('still computing')
})

it('does not retry other commit activity errors', async () => {
  replies['commit-activity'] = failure
  await renderAnalytics()

  await wait(120_000)
  expect(activityRequests()).toBe(1)
})
