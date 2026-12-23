import { expect, it } from 'vitest'
import {
  countTicks,
  groupCommits,
  groupLanguages,
  monthTicks,
  splitPullRequest,
  summarizeWeeks,
} from './chartData'
import { en } from '../i18n/en'
import { createFormatters } from './format'

const { formatDecimal, formatPercentage, formatWeek } = createFormatters('en')
const otherName = en.languages.other

const languages = [50, 30, 15, 5].map((percentage, index) => ({
  name: `L${index}`,
  bytes: percentage * 10,
  percentage,
}))

it('combines the smallest languages beyond the limit', () => {
  expect(groupLanguages(languages, 4, otherName)).toEqual(languages)
  expect(groupLanguages(languages, 3, otherName)).toEqual([
    languages[0],
    languages[1],
    { name: 'Other (2)', bytes: 200, percentage: 20 },
  ])
})

it('labels the first week of each new month', () => {
  const weeks = ['2026-10-18', '2026-10-25', '2026-11-01', '2026-11-08', '2026-12-06']
  expect(monthTicks(weeks.map((week_start) => ({ week_start, commits: 0 })))).toEqual([
    '2026-11-01',
    '2026-12-06',
  ])
})

it('formats weeks without shifting them to another day', () => {
  expect(formatWeek('2026-10-04')).toBe('Oct 4, 2026')
})

it.each([
  [100, '100.0%'],
  [99.96, '>99.9%'],
  [12.34, '12.3%'],
  [0.1, '0.1%'],
  [0.003, '<0.1%'],
])('formats %d as %s', (value, expected) => {
  expect(formatPercentage(value)).toBe(expected)
})

it.each([
  [0, [0, 1]],
  [3, [0, 1, 2, 3]],
  [22, [0, 5, 10, 15, 20, 25]],
  [40, [0, 10, 20, 30, 40]],
  [2450, [0, 500, 1000, 1500, 2000, 2500]],
])('chooses round axis values up to %d', (max, expected) => {
  expect(countTicks(max)).toEqual(expected)
})

it('summarizes weekly commits', () => {
  const weeks = [2, 0, 7].map((commits, index) => ({ week_start: `2026-10-0${index + 1}`, commits }))
  expect(summarizeWeeks(weeks)).toEqual({ total: 9, average: 3, active: 2, busiest: weeks[2] })
})

it('groups consecutive commits by label', () => {
  const commits = ['Mon', 'Mon', 'Sun', 'Mon'].map((date, index) => ({
    sha: String(index),
    short_sha: '',
    message: '',
    author: '',
    date,
    url: '',
  }))
  const groups = groupCommits(commits, (commit) => commit.date ?? '')
  expect(groups.map((group) => [group.label, group.commits.length])).toEqual([
    ['Mon', 2],
    ['Sun', 1],
    ['Mon', 1],
  ])
})

it.each([
  ['Fix routing (#123)', ['Fix routing', '#123']],
  ['Fix routing', ['Fix routing', '']],
  ['Revert "Fix (#1)" again', ['Revert "Fix (#1)" again', '']],
  ['(#123)', ['(#123)', '']],
])('splits the pull request from "%s"', (message, expected) => {
  expect(splitPullRequest(message)).toEqual(expected)
})

it.each([
  [0, '0'],
  [0.02, '<0.1'],
  [14.44, '14.4'],
  [1234.56, '1,234.6'],
])('formats the derived value %d as %s', (value, expected) => {
  expect(formatDecimal(value)).toBe(expected)
})
