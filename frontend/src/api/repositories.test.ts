import { afterEach, expect, it, vi } from 'vitest'
import { fetchRepository } from './repositories'

const ref = { owner: 'pallets', repo: 'flask' }

afterEach(() => {
  vi.unstubAllGlobals()
  vi.unstubAllEnvs()
})

it('returns the overview', async () => {
  const fetchMock = vi.fn(async () => Response.json({ name: 'flask' }))
  vi.stubGlobal('fetch', fetchMock)

  await expect(fetchRepository(ref)).resolves.toEqual({ name: 'flask' })
  expect(fetchMock).toHaveBeenCalledWith('/api/repos/pallets/flask', {
    signal: undefined,
  })
})

it('exposes API errors', async () => {
  const body = { code: 'rate_limited', message: 'Limit reached.', retry_after: 30 }
  vi.stubGlobal('fetch', async () => Response.json(body, { status: 429 }))

  await expect(fetchRepository(ref)).rejects.toMatchObject({
    code: 'rate_limited',
    message: 'Limit reached.',
    retryAfter: 30,
  })
})

it('handles a proxy error without a body', async () => {
  vi.stubGlobal('fetch', async () => new Response('', { status: 500 }))

  await expect(fetchRepository(ref)).rejects.toMatchObject({
    code: 'api_unreachable',
  })
})

it('handles a network failure', async () => {
  vi.stubGlobal('fetch', async () => {
    throw new TypeError('Failed to fetch')
  })

  await expect(fetchRepository(ref)).rejects.toMatchObject({
    code: 'api_unreachable',
  })
})

it.each(['https://api.example.com', 'https://api.example.com/'])(
  'calls the API at %s when it is configured',
  async (address) => {
    vi.stubEnv('VITE_API_URL', address)
    const fetchMock = vi.fn(async () => Response.json({}))
    vi.stubGlobal('fetch', fetchMock)

    await fetchRepository(ref)
    expect(fetchMock).toHaveBeenCalledWith(
      'https://api.example.com/api/repos/pallets/flask',
      expect.anything(),
    )
  },
)
