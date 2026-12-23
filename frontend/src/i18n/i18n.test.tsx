// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import App from '../App'
import { createFormatters } from '../lib/format'
import { en } from './en'
import { es } from './es'
import { detectLanguage, STORAGE_KEY } from './language'

describe('detectLanguage', () => {
  it.each([
    [['es'], 'es'],
    [['es-MX', 'en'], 'es'],
    [['ES-es'], 'es'],
    [['en-US', 'es'], 'en'],
    [['fr', 'es'], 'en'],
    [['est'], 'en'],
    [[], 'en'],
  ])('chooses from %j', (preferences, expected) => {
    expect(detectLanguage(preferences)).toBe(expected)
  })
})

describe('dictionaries', () => {
  /** Lists every key with its kind of value, as in "search.submit: string". */
  const describeKeys = (value: object, path = ''): string[] =>
    Object.entries(value).flatMap(([key, child]) =>
      typeof child === 'object'
        ? describeKeys(child, `${path}${key}.`)
        : `${path}${key}: ${typeof child}`,
    )

  const texts = (value: object): unknown[] =>
    Object.values(value).flatMap((child) => (typeof child === 'object' ? texts(child) : [child]))

  it('have the same keys', () => {
    expect(describeKeys(es).sort()).toEqual(describeKeys(en).sort())
  })

  it.each([
    ['en', en],
    ['es', es],
  ])('have no empty text in %s', (_language, messages) => {
    for (const text of texts(messages)) {
      const shown = typeof text === 'function' ? text(2, '2') : text
      expect(String(shown).trim()).not.toBe('')
      expect(String(shown)).not.toContain('undefined')
    }
  })

  it('use the singular for one', () => {
    expect(en.activity.summary(1, '1')).toBe('1 commit in the last year')
    expect(es.languages.summary(1, '1')).toBe('1 lenguaje por porcentaje de código')
    expect(es.contributors.contributions(1, '1')).toBe('1 contribución')
  })
})

it('formats numbers and dates for Spanish', () => {
  const format = createFormatters('es')
  // Intl puts a no-break space before the percent sign.
  const plain = (text: string) => text.replace(/\s/g, ' ')

  expect(format.formatNumber(251545)).toBe('251.545')
  expect(format.formatDecimal(14.44)).toBe('14,4')
  expect(format.formatDecimal(0.02)).toBe('<0,1')
  expect(plain(format.formatPercentage(48.66))).toBe('48,7 %')
  expect(plain(format.formatPercentage(0.003))).toBe('<0,1 %')
  expect(plain(format.formatWholePercentage(62))).toBe('62 %')
  expect(format.formatWeek('2026-10-04')).toBe('4 oct 2026')
})

describe('interface', () => {
  const overview = {
    name: 'flask',
    full_name: 'pallets/flask',
    owner: { login: 'pallets', avatar_url: 'https://example.com/a.png', url: '#' },
    url: 'https://github.com/pallets/flask',
    description: 'The Python micro framework.',
    homepage: null,
    stars: 73648,
    forks: 17394,
    watchers: 2196,
    open_issues_and_prs: 4,
    primary_language: null,
    license: null,
    topics: ['wsgi'],
    default_branch: 'main',
    is_fork: false,
    is_archived: true,
    is_empty: false,
    created_at: '2010-04-06T11:11:59Z',
    pushed_at: null,
  }
  const commit = {
    sha: 'abc',
    short_sha: 'abc',
    message: 'Show all commits from [email hidden]',
    author: 'davidism',
    date: '2026-10-30T12:00:00Z',
    url: '#',
  }
  let replies: Record<string, () => Response>

  const fail = (code: string, status: number, retry_after: number | null = null) =>
    Response.json({ code, message: 'English from the API.', retry_after }, { status })

  const setBrowserLanguages = (...languages: string[]) =>
    vi.spyOn(navigator, 'languages', 'get').mockReturnValue(languages)

  beforeEach(() => {
    localStorage.clear()
    replies = {
      flask: () => Response.json(overview),
      languages: () => Response.json([{ name: 'Python', bytes: 1200, percentage: 100 }]),
      commits: () => Response.json([commit]),
      'commit-activity': () => Response.json([{ week_start: '2026-10-04', commits: 4 }]),
      contributors: () =>
        Response.json([
          { login: 'mitsuhiko', avatar_url: 'https://example.com/b.png', url: '#', contributions: 1 },
        ]),
    }
    vi.stubGlobal('scrollTo', () => {})
    vi.stubGlobal('fetch', async (path: string) => replies[path.split('/').at(-1)!]())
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
    vi.unstubAllGlobals()
    vi.restoreAllMocks()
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

  const choose = (name: 'Español' | 'English') =>
    fireEvent.click(screen.getByRole('button', { name }))
  const isPressed = (name: string) =>
    screen.getByRole('button', { name }).getAttribute('aria-pressed')
  const title = () => screen.getByRole('heading', { level: 1 }).textContent

  it('follows a Spanish browser without saving a choice', () => {
    setBrowserLanguages('es-ES', 'en')
    renderApp()

    expect(title()).toBe(es.landing.title)
    expect(screen.getByLabelText('Repositorio de GitHub')).toBeTruthy()
    expect(document.documentElement.lang).toBe('es')
    expect(isPressed('Español')).toBe('true')
    expect(isPressed('English')).toBe('false')
    expect(localStorage.getItem(STORAGE_KEY)).toBeNull()
  })

  it('uses English in any other browser', () => {
    setBrowserLanguages('de-DE', 'es')
    renderApp()

    expect(title()).toBe(en.landing.title)
    expect(document.documentElement.lang).toBe('en')
  })

  it('switches at once, both ways, and saves the choice', () => {
    setBrowserLanguages('en-US')
    renderApp()

    choose('Español')
    expect(title()).toBe(es.landing.title)
    expect(screen.getByRole('group', { name: 'Idioma' })).toBeTruthy()
    expect(document.documentElement.lang).toBe('es')
    expect(localStorage.getItem(STORAGE_KEY)).toBe('es')

    choose('English')
    expect(title()).toBe(en.landing.title)
    expect(localStorage.getItem(STORAGE_KEY)).toBe('en')
  })

  it('prefers the saved choice over the browser', () => {
    setBrowserLanguages('es-ES')
    localStorage.setItem(STORAGE_KEY, 'en')
    renderApp()

    expect(title()).toBe(en.landing.title)
  })

  it('ignores a saved value that is not a language', () => {
    setBrowserLanguages('es-ES')
    localStorage.setItem(STORAGE_KEY, 'constructor')
    renderApp()

    expect(title()).toBe(es.landing.title)
  })

  it('still works when the browser blocks storage', () => {
    setBrowserLanguages('en-US')
    vi.stubGlobal('localStorage', {
      getItem: () => {
        throw new Error('Blocked')
      },
      setItem: () => {
        throw new Error('Blocked')
      },
    })
    renderApp()

    choose('Español')
    expect(title()).toBe(es.landing.title)
  })

  it('keeps the language while navigating', async () => {
    setBrowserLanguages('en-US')
    renderApp()
    choose('Español')

    fireEvent.click(screen.getByRole('button', { name: 'pallets/flask' }))
    expect(await screen.findByText('73.648')).toBeTruthy()

    fireEvent.click(screen.getByRole('button', { name: 'Inicio de RepoLens' }))
    expect(title()).toBe(es.landing.title)

    await act(async () => {
      const moved = new Promise((resolve) =>
        window.addEventListener('popstate', resolve, { once: true }),
      )
      window.history.back()
      await moved
    })
    expect(window.location.pathname).toBe('/pallets/flask')
    expect(screen.getByRole('region', { name: 'Resumen del repositorio' })).toBeTruthy()
  })

  it('translates the dashboard but not the content from GitHub', async () => {
    setBrowserLanguages('es')
    renderApp('/pallets/flask')
    await screen.findByText('davidism')

    const overviewRegion = within(screen.getByRole('region', { name: 'Resumen del repositorio' }))
    expect(overviewRegion.getByText('Estrellas')).toBeTruthy()
    expect(overviewRegion.getByText('Archivado')).toBeTruthy()
    expect(overviewRegion.getByText('6 abr 2010')).toBeTruthy()
    expect(overviewRegion.getByText('The Python micro framework.')).toBeTruthy()

    const activity = within(screen.getByRole('region', { name: 'Actividad de commits' }))
    expect(activity.getByText('4 commits en el último año')).toBeTruthy()
    expect(activity.getByRole('list', { name: 'Leyenda' })).toBeTruthy()

    const languages = within(screen.getByRole('region', { name: 'Lenguajes' }))
    const chart = languages.getByRole('application', { name: /^Gráfico de barras/ })
    fireEvent.keyDown(chart, { key: 'ArrowRight' })
    expect(languages.getByText(/^Python: 100,0\s%, 1200 bytes$/)).toBeTruthy()

    const commits = within(screen.getByRole('region', { name: 'Commits recientes' }))
    // Only the marker that RepoLens added is translated.
    expect(commits.getByText('Show all commits from [correo oculto]')).toBeTruthy()
    expect(commits.getByText('30 oct 2026')).toBeTruthy()

    const people = within(screen.getByRole('region', { name: 'Principales colaboradores' }))
    expect(people.getByText('1 contribución')).toBeTruthy()
  })

  it('translates errors by code, with the time in the right format', async () => {
    setBrowserLanguages('es')
    replies.commits = () => fail('rate_limited', 429, 60)
    renderApp('/pallets/flask')

    const alert = await screen.findByRole('alert')
    expect(alert.textContent).toContain(es.errors.rate_limited)
    expect(alert.textContent).toMatch(/esta hora: \d{1,2}:\d{2}\./)
    expect(within(alert).getByRole('button', { name: 'Reintentar' })).toBeTruthy()

    choose('English')
    expect(screen.getByRole('alert').textContent).toContain(en.errors.rate_limited)
  })

  it.each(['too_many_requests', 'github_budget_exhausted'] as const)(
    'explains the limit %s',
    async (code) => {
      setBrowserLanguages('es')
      replies.flask = () => fail(code, 429, 60)
      renderApp('/pallets/flask')

      const alert = await screen.findByRole('alert')
      expect(alert.textContent).toContain(es.errors[code])
      expect(alert.textContent).toMatch(/esta hora: \d{1,2}:\d{2}\./)
    },
  )

  it("shows the API's message for a code without a translation", async () => {
    setBrowserLanguages('es')
    replies.flask = () => fail('brand_new_code', 500)
    renderApp('/pallets/flask')

    expect((await screen.findByRole('alert')).textContent).toContain('English from the API.')
  })

  it('translates validation and the page for invalid addresses', () => {
    setBrowserLanguages('es')
    renderApp('/pallets')
    expect(title()).toBe('Página no encontrada')
    expect(document.title).toBe('Página no encontrada · RepoLens')

    fireEvent.change(screen.getByLabelText('Repositorio de GitHub'), { target: { value: 'x' } })
    fireEvent.click(screen.getByRole('button', { name: 'Buscar' }))
    expect(screen.getByRole('alert').textContent).toBe(es.search.invalid)
  })
})
