// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import App from './App'

const overview = {
  name: 'flask',
  full_name: 'pallets/flask',
  owner: {
    login: 'pallets',
    avatar_url: 'https://avatars.githubusercontent.com/u/16748505',
    url: 'https://github.com/pallets',
  },
  url: 'https://github.com/pallets/flask',
  description: 'The Python micro framework.',
  homepage: null,
  stars: 73648,
  forks: 17394,
  watchers: 2196,
  open_issues_and_prs: 4,
  primary_language: 'Python',
  license: null,
  topics: ['wsgi'],
  default_branch: 'main',
  is_fork: false,
  is_archived: true,
  is_empty: false,
  created_at: '2010-04-06T11:11:59Z',
  pushed_at: null,
}

const commits = Array.from({ length: 20 }, (_, index) => ({
  sha: `sha-${index}`,
  short_sha: `s${index}`,
  message: `Change ${index}`,
  author: 'davidism',
  date: null,
  url: `https://github.com/pallets/flask/commit/${index}`,
}))

let requests: string[]
let replyToOverview: () => Response

beforeEach(() => {
  window.history.replaceState(null, '', '/')
  localStorage.clear()
  vi.stubGlobal('scrollTo', () => {})
  requests = []
  replyToOverview = () => Response.json(overview)
  vi.stubGlobal('fetch', async (path: string) => {
    requests.push(path)
    if (path.endsWith('/commits')) return Response.json(commits)
    if (path.split('/').length > 5) return Response.json([])
    return replyToOverview()
  })
})

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

function renderApp(path = '/') {
  window.history.replaceState(null, '', path)
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  render(
    <QueryClientProvider client={client}>
      <App />
    </QueryClientProvider>,
  )
}

function search(value: string) {
  fireEvent.change(screen.getByLabelText('GitHub repository'), { target: { value } })
  fireEvent.click(screen.getByRole('button', { name: 'Search' }))
}

it('starts on a landing page that makes no requests', () => {
  renderApp()

  expect(screen.getByRole('heading', { level: 1 }).textContent).toContain('GitHub repository')
  expect(screen.getByRole('search')).toBeTruthy()
  expect(requests).toEqual([])
})

it('opens an example repository', async () => {
  renderApp()
  fireEvent.click(screen.getByRole('button', { name: 'pallets/flask' }))

  // The name and a loading message appear before the data does.
  const heading = screen.getByRole('heading', { level: 1, name: 'pallets/flask' })
  expect(document.activeElement).toBe(heading)
  expect(screen.getByText('Loading pallets/flask…')).toBeTruthy()

  const details = within(await screen.findByRole('region', { name: 'Repository overview' }))
  expect(details.getByText('73,648')).toBeTruthy()
  expect(details.getByText('Archived')).toBeTruthy()
  expect(details.getByText('None detected')).toBeTruthy()
  expect(screen.getByRole('link', { name: 'View on GitHub' }).getAttribute('href')).toBe(
    'https://github.com/pallets/flask',
  )
  expect(requests[0]).toBe('/api/repos/pallets/flask')
})

it('explains invalid input without searching', () => {
  renderApp()
  search('not a repository')

  const input = screen.getByLabelText('GitHub repository')
  expect(input.getAttribute('aria-invalid')).toBe('true')
  expect(input.getAttribute('aria-describedby')).toBe(screen.getByRole('alert').id)
  expect(requests).toEqual([])
})

it('recovers from an error by searching again from the header', async () => {
  replyToOverview = () =>
    Response.json(
      { code: 'repository_not_found', message: 'Repository not found.', retry_after: null },
      { status: 404 },
    )
  renderApp()
  search('pallets/missing')
  expect((await screen.findByRole('alert')).textContent).toContain('Repository not found')

  replyToOverview = () => Response.json(overview)
  search('pallets/flask')
  expect(await screen.findByText('The Python micro framework.')).toBeTruthy()
  expect(screen.queryByRole('alert')).toBeNull()
})

it('refreshes every section when the same repository is searched again', async () => {
  renderApp()
  search('pallets/flask')
  await screen.findByText('Change 0')
  requests = []

  search('Pallets/Flask')
  await vi.waitFor(() => expect(requests).toHaveLength(5))
})

it('returns to the landing page', async () => {
  renderApp()
  search('pallets/flask')
  await screen.findByText('Change 0')

  fireEvent.click(screen.getByRole('button', { name: 'RepoLens home' }))
  expect(screen.getByText('Try an example')).toBeTruthy()
  expect(document.activeElement).toBe(screen.getByLabelText('GitHub repository'))
})

it('does not load analytics for an empty repository', async () => {
  replyToOverview = () => Response.json({ ...overview, is_empty: true })
  renderApp()
  search('pallets/flask')

  expect(await screen.findByText(/This repository is empty/)).toBeTruthy()
  expect(requests).toHaveLength(1)
})

it('expands and collapses long lists', async () => {
  renderApp()
  search('pallets/flask')
  await screen.findByText('Change 0')
  expect(screen.queryByText('Change 19')).toBeNull()

  const button = screen.getByRole('button', { name: 'Show all 20 commits' })
  expect(button.getAttribute('aria-expanded')).toBe('false')
  fireEvent.click(button)
  expect(screen.getByText('Change 19')).toBeTruthy()

  fireEvent.click(screen.getByRole('button', { name: 'Show fewer' }))
  expect(screen.queryByText('Change 19')).toBeNull()
})

it('focuses the search with a keyboard shortcut', async () => {
  renderApp()
  search('pallets/flask')
  await screen.findByText('Change 0')

  fireEvent.keyDown(window, { key: 'k', ctrlKey: true })
  expect(document.activeElement).toBe(screen.getByLabelText('GitHub repository'))
})

it('compares metrics with the number of stars', async () => {
  replyToOverview = () => Response.json({ ...overview, stars: 200, forks: 50 })
  renderApp()
  search('pallets/flask')
  expect(await screen.findByText('25 per 100 stars')).toBeTruthy()
})

it('leaves out comparisons when there are no stars', async () => {
  replyToOverview = () => Response.json({ ...overview, stars: 0 })
  renderApp()
  search('pallets/flask')
  await screen.findByText('Change 0')
  expect(screen.queryByText(/per 100 stars/)).toBeNull()
})

// Addresses

const go = (delta: number) =>
  act(async () => {
    const moved = new Promise((resolve) =>
      window.addEventListener('popstate', resolve, { once: true }),
    )
    window.history.go(delta)
    await moved
  })
const heading = () => screen.getByRole('heading', { level: 1 }).textContent

it.each([
  ['/pallets/flask', '/api/repos/pallets/flask'],
  ['/pallets/flask/', '/api/repos/pallets/flask'],
  ['/vercel/next.js', '/api/repos/vercel/next.js'],
  ['/pallets/flask.git', '/api/repos/pallets/flask'],
])('loads the repository in the address %s', async (path, request) => {
  renderApp(path)

  expect(await screen.findByText('Change 0')).toBeTruthy()
  expect(requests[0]).toBe(request)
  // Opening a link should not move focus past the header.
  expect(document.activeElement).toBe(document.body)
})

it.each([
  '/pallets',
  '/pallets/flask/issues',
  '/-bad/flask',
  '/pallets/fl%20ask',
  '/pallets/a%2Fb',
  '/pallets/%E0%A4%A',
])('explains the invalid address %s without a request', (path) => {
  vi.spyOn(console, 'warn').mockImplementation(() => {})
  renderApp(path)

  expect(heading()).toBe('Page not found')
  expect(requests).toEqual([])

  fireEvent.click(screen.getByRole('button', { name: 'Go to the home page' }))
  expect(window.location.pathname).toBe('/')
  expect(screen.getByText('Try an example')).toBeTruthy()
})

it('can search from an invalid address', async () => {
  renderApp('/pallets')
  search('pallets/flask')

  expect(await screen.findByText('Change 0')).toBeTruthy()
  expect(window.location.pathname).toBe('/pallets/flask')
})

it('follows Back and Forward', async () => {
  replyToOverview = () => {
    const [, , , owner, name] = requests.at(-1)!.split('/')
    return Response.json({
      ...overview,
      name,
      full_name: `${owner}/${name}`,
      owner: { ...overview.owner, login: owner },
    })
  }
  renderApp()
  search('pallets/flask')
  await screen.findByText('Change 0')
  expect(window.location.pathname).toBe('/pallets/flask')
  expect(document.title).toBe('pallets/flask · RepoLens')

  search('psf/requests')
  await screen.findByText('Change 0')
  expect(window.location.pathname).toBe('/psf/requests')
  expect(heading()).toBe('psf/requests')

  await go(-1)
  expect(heading()).toBe('pallets/flask')
  await go(-1)
  expect(screen.getByText('Try an example')).toBeTruthy()
  expect(document.title).toBe('RepoLens')
  await go(2)
  expect(heading()).toBe('psf/requests')
  expect(document.title).toBe('psf/requests · RepoLens')
})

it('does not add a history entry when the same repository is searched again', async () => {
  renderApp('/pallets/flask')
  await screen.findByText('Change 0')
  const { length } = window.history

  search('Pallets/Flask')
  expect(window.history.length).toBe(length)
  expect(window.location.pathname).toBe('/pallets/flask')
})

it('moves focus to the name of every repository that opens', async () => {
  renderApp('/pallets/flask')
  await screen.findByText('Change 0')

  for (const name of ['psf/requests', 'pallets/click']) {
    search(name)
    const title = screen.getByRole('heading', { level: 1, name })
    expect(document.activeElement).toBe(title)
    expect(screen.getByLabelText<HTMLInputElement>('GitHub repository').value).toBe('')
    await screen.findByText('Change 0')
  }
})

it('collapses expanded lists when another repository opens', async () => {
  renderApp()
  search('pallets/flask')
  await screen.findByText('Change 0')
  fireEvent.click(screen.getByRole('button', { name: 'Show all 20 commits' }))

  search('psf/requests')
  expect(await screen.findByRole('button', { name: 'Show all 20 commits' })).toBeTruthy()
})

// Canonical addresses

/** Answers like GitHub: facebook/react is now react/react, and names have one spelling. */
function replyWithCanonicalNames() {
  replyToOverview = () => {
    const [, , , owner, name] = requests.at(-1)!.toLowerCase().split('/')
    const login = owner === 'facebook' ? 'react' : owner
    return Response.json({
      ...overview,
      name,
      full_name: `${login}/${name}`,
      owner: { ...overview.owner, login },
    })
  }
}
const address = () => window.location.pathname + window.location.search + window.location.hash
const overviewRequests = () => requests.filter((path) => path.split('/').length === 5)

it('replaces the address of a renamed repository without loading it again', async () => {
  replyWithCanonicalNames()
  const pushState = vi.spyOn(window.history, 'pushState')
  renderApp('/facebook/react?tab=code&x=a%20b#languages')
  const { length } = window.history
  const title = screen.getByRole('heading', { level: 1 })
  const input = screen.queryByLabelText<HTMLInputElement>('GitHub repository')!
  input.focus()
  fireEvent.change(input, { target: { value: 'half-typed' } })

  await screen.findByText('Change 0')
  expect(address()).toBe('/react/react?tab=code&x=a%20b#languages')
  expect(heading()).toBe('react/react')
  expect(document.title).toBe('react/react · RepoLens')

  expect(pushState).not.toHaveBeenCalled()
  expect(window.history.length).toBe(length)
  expect(requests).toHaveLength(5)
  expect(overviewRequests()).toEqual(['/api/repos/facebook/react'])
  // The page is the same one: its elements, text and focus are untouched.
  expect(screen.getByRole('heading', { level: 1 })).toBe(title)
  expect(screen.queryByText(/^Loading/)).toBeNull()
  expect(document.activeElement).toBe(input)
  expect(input.value).toBe('half-typed')
  pushState.mockRestore()
})

it.each([
  ['/Pallets/FLASK?a=1#commits', '/pallets/flask?a=1#commits'],
  ['/pallets/flask/', '/pallets/flask'],
  ['/pallets/flask.git', '/pallets/flask'],
])('normalizes the address %s', async (path, expected) => {
  replyWithCanonicalNames()
  renderApp(path)
  await screen.findByText('Change 0')

  expect(address()).toBe(expected)
  expect(requests).toHaveLength(5)
  expect(document.activeElement).toBe(document.body)
})

it('goes Back and Forward past a renamed repository', async () => {
  replyWithCanonicalNames()
  renderApp()
  search('facebook/react')
  await screen.findByText('Change 0')
  expect(address()).toBe('/react/react')
  search('psf/requests')
  await screen.findByText('Change 0')
  requests = []

  await go(-1)
  expect(address()).toBe('/react/react')
  expect(heading()).toBe('react/react')
  // One step reaches the start: the old address is not in the history.
  await go(-1)
  expect(address()).toBe('/')
  expect(screen.getByText('Try an example')).toBeTruthy()
  await go(1)
  expect(address()).toBe('/react/react')
  expect(heading()).toBe('react/react')
  expect(screen.getByText('Change 0')).toBeTruthy()
  await go(1)
  expect(address()).toBe('/psf/requests')
  expect(requests.filter((path) => path.includes('react/react'))).toEqual([])
})

it.each(['facebook/react', 'React/React'])(
  'refreshes a renamed repository when %s is searched again',
  async (name) => {
    replyWithCanonicalNames()
    renderApp('/facebook/react')
    await screen.findByText('Change 0')
    fireEvent.click(screen.getByRole('button', { name: 'Show all 20 commits' }))
    const { length } = window.history
    requests = []

    search(name)
    await vi.waitFor(() => expect(requests).toHaveLength(5))
    expect(overviewRequests()).toHaveLength(1)
    expect(address()).toBe('/react/react')
    expect(window.history.length).toBe(length)
    expect(screen.getByText('Change 19')).toBeTruthy()
  },
)

it('leaves the address alone when the repository does not load', async () => {
  replyToOverview = () =>
    Response.json(
      { code: 'repository_not_found', message: 'Repository not found.', retry_after: null },
      { status: 404 },
    )
  renderApp('/Pallets/Missing?a=1#commits')
  await screen.findByRole('alert')
  expect(address()).toBe('/Pallets/Missing?a=1#commits')
})

it('offers react/react as an example', () => {
  renderApp()
  expect(screen.getByRole('button', { name: 'react/react' })).toBeTruthy()
  expect(screen.queryByRole('button', { name: 'facebook/react' })).toBeNull()
})
