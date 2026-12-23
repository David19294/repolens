// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import App from '../App'
import { en } from '../i18n/en'
import { es } from '../i18n/es'

// An empty repository, so the overview is the only request.
const overview = {
  name: 'flask',
  full_name: 'pallets/flask',
  owner: { login: 'pallets', avatar_url: 'https://example.com/a.png', url: '#' },
  url: '#',
  description: 'The Python micro framework.',
  homepage: null,
  stars: 1,
  forks: 1,
  watchers: 1,
  open_issues_and_prs: 1,
  primary_language: null,
  license: null,
  topics: [],
  default_branch: 'main',
  is_fork: false,
  is_archived: false,
  is_empty: true,
  created_at: '2010-04-06T11:11:59Z',
  pushed_at: null,
}
const failure = () =>
  Response.json(
    { code: 'github_unavailable', message: 'GitHub is down.', retry_after: null },
    { status: 502 },
  )

let requests: { answer: (response: Response) => void }[]

beforeEach(() => {
  vi.useFakeTimers()
  localStorage.clear()
  requests = []
  vi.stubGlobal('scrollTo', () => {})
  vi.stubGlobal('fetch', () => new Promise((answer) => requests.push({ answer })))
})

afterEach(() => {
  cleanup()
  vi.useRealTimers()
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

const wait = (ms: number) => act(() => vi.advanceTimersByTimeAsync(ms))

async function answer(response: Response) {
  requests.at(-1)!.answer(response)
  await wait(10)
}

function open(path = '/pallets/flask') {
  window.history.replaceState(null, '', path)
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  render(
    <QueryClientProvider client={client}>
      <App />
    </QueryClientProvider>,
  )
}

describe('slow notice', () => {
  it('appears after 4 seconds and leaves when the API answers', async () => {
    open()
    await wait(3900)
    expect(screen.queryByText(en.common.slow)).toBeNull()
    await wait(200)
    expect(screen.getByText(en.common.slow).closest('[role=status]')).toBeTruthy()
    // The usual loading state stays.
    expect(screen.getByText('Loading pallets/flask…')).toBeTruthy()

    await answer(Response.json(overview))
    expect(screen.queryByText(en.common.slow)).toBeNull()
    expect(screen.getByText('The Python micro framework.')).toBeTruthy()
  })

  it('sends no further requests during a long wait', async () => {
    open()
    await wait(90_000)
    expect(screen.getByText(en.common.slow)).toBeTruthy()
    expect(requests).toHaveLength(1)
  })

  it('never appears for a quick answer', async () => {
    open()
    await wait(1000)
    await answer(Response.json(overview))
    await wait(10_000)
    expect(screen.queryByText(en.common.slow)).toBeNull()
  })

  it('gives way to an error, and starts again with a retry', async () => {
    open()
    await wait(4100)
    await answer(failure())
    expect(screen.queryByText(en.common.slow)).toBeNull()
    expect(screen.getByRole('alert').textContent).toContain(en.errors.github_unavailable)

    fireEvent.click(screen.getByRole('button', { name: 'Try again' }))
    await wait(3900)
    expect(screen.queryByText(en.common.slow)).toBeNull()
    await wait(200)
    expect(screen.getByText(en.common.slow)).toBeTruthy()
    expect(requests).toHaveLength(2)
  })

  it('follows the language', async () => {
    open()
    await wait(4100)
    fireEvent.click(screen.getByRole('button', { name: 'Español' }))
    expect(screen.getByText(es.common.slow)).toBeTruthy()
    expect(requests).toHaveLength(1)
  })
})

describe('crash page', () => {
  it('replaces a broken page without showing details', async () => {
    // React reports the error in the console.
    vi.spyOn(console, 'error').mockImplementation(() => {})
    open()
    // Not what the API promises, so the page fails while rendering it.
    await answer(Response.json({ secret_detail: 'internal' }))

    expect(screen.getByRole('alert').textContent).toBe(en.page.errorTitle + en.crash.text)
    expect(document.title).toBe('Something went wrong · RepoLens')
    expect(screen.getByRole('button', { name: en.crash.reload })).toBeTruthy()
    expect(screen.getByRole('link', { name: en.notFound.goHome }).getAttribute('href')).toBe('/')
    expect(document.body.textContent).not.toMatch(/TypeError|undefined|secret_detail| at /)

    fireEvent.click(screen.getByRole('button', { name: 'Español' }))
    expect(screen.getByRole('alert').textContent).toBe(es.page.errorTitle + es.crash.text)
    expect(screen.getByRole('button', { name: es.crash.reload })).toBeTruthy()
  })
})
