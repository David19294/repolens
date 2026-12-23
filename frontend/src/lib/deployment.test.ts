import { expect, it } from 'vitest'
import vercel from '../../vercel.json'
import { contentSecurityPolicy, readApiOrigin } from './deployment'

it.each(['https://api.example.com', 'https://api.example.com/', ' https://api.example.com '])(
  'accepts the API address "%s"',
  (value) => expect(readApiOrigin(value, true)).toBe('https://api.example.com'),
)

it.each([
  'http://api.example.com',
  'api.example.com',
  '//api.example.com',
  'https://api.example.com/api',
  'https://api.example.com?x=1',
  'https://user:pass@api.example.com',
  "https://api.example.com; script-src 'unsafe-inline'",
  'javascript:alert(1)',
])('stops the build for the API address "%s"', (value) => {
  expect(() => readApiOrigin(value, false)).toThrow('must be an HTTPS address')
})

it('needs an API address only where there is no proxy', () => {
  expect(readApiOrigin(undefined, false)).toBe('')
  expect(() => readApiOrigin(' ', true)).toThrow('Set VITE_API_URL')
})

it('allows requests only to the API', () => {
  expect(contentSecurityPolicy('https://api.example.com')).toContain(
    "connect-src 'self' https://api.example.com;",
  )
  expect(contentSecurityPolicy('')).toContain("connect-src 'self';")
  expect(contentSecurityPolicy('')).not.toMatch(/unsafe|\*/)
})

it('configures Vercel for client-side routes and security headers', () => {
  const [rewrite] = vercel.rewrites
  expect(rewrite.destination).toBe('/index.html')
  const servesPage = (path: string) => new RegExp(`^${rewrite.source}$`).test(path)
  // "assets" could also be the owner of a repository.
  for (const path of ['/', '/pallets/flask', '/vercel/next.js', '/assets/logo.js', '/assets/icons']) {
    expect(servesPage(path), path).toBe(true)
  }
  // A built file that no longer exists must not be answered with the page.
  for (const path of ['/assets/index-as8XH7LB.js', '/assets/Chart-qoX_x-Pz.css']) {
    expect(servesPage(path), path).toBe(false)
  }

  const [{ source, headers }] = vercel.headers
  expect(source).toBe('/(.*)')
  expect(Object.fromEntries(headers.map(({ key, value }) => [key, value]))).toMatchObject({
    'Content-Security-Policy': "frame-ancestors 'none'",
    'Referrer-Policy': 'strict-origin-when-cross-origin',
    'Strict-Transport-Security': 'max-age=31536000',
    'X-Content-Type-Options': 'nosniff',
    'X-Frame-Options': 'DENY',
  })
})
