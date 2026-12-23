import { describe, expect, it } from 'vitest'
import { parseRepository } from './parseRepository'

describe('parseRepository', () => {
  it.each([
    'pallets/flask',
    '  pallets/flask/  ',
    'https://github.com/pallets/flask',
    'http://www.github.com/pallets/flask/',
    'HTTPS://GitHub.com/pallets/flask',
    'github.com/pallets/flask',
    'https://github.com/pallets/flask.git',
    'git@github.com:pallets/flask.git',
    'https://github.com/pallets/flask/tree/main/src?tab=readme#top',
  ])('accepts %s', (input) => {
    expect(parseRepository(input)).toEqual({ owner: 'pallets', repo: 'flask' })
  })

  it('keeps dots in repository names', () => {
    expect(parseRepository('vercel/next.js')?.repo).toBe('next.js')
  })

  it.each([
    '',
    'flask',
    'pallets/',
    'pallets/..',
    'pallets/flask/issues',
    'https://github.com/pallets',
    'https://gitlab.com/pallets/flask',
    'https://github.com.evil.example/pallets/flask',
    'https://evil.example/github.com/pallets/flask',
    'https://github.com@evil.example/pallets/flask',
    '-bad/flask',
    'pallets/fl ask',
    'pallets/fl%2Fask',
  ])('rejects "%s"', (input) => {
    expect(parseRepository(input)).toBeNull()
  })
})
