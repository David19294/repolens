import type { Commit, CommitWeek, Language } from '../api/analytics'

/** Keeps the largest languages and combines the rest, so the chart stays readable. */
export function groupLanguages(
  languages: Language[],
  limit: number,
  otherName: (count: number) => string,
): Language[] {
  if (languages.length <= limit) return languages
  const rest = languages.slice(limit - 1)
  return [
    ...languages.slice(0, limit - 1),
    {
      name: otherName(rest.length),
      bytes: rest.reduce((sum, language) => sum + language.bytes, 0),
      percentage: rest.reduce((sum, language) => sum + language.percentage, 0),
    },
  ]
}

/** Returns the first week that starts in each new month, for axis labels. */
export function monthTicks(weeks: CommitWeek[]): string[] {
  const month = (week: CommitWeek) => week.week_start.slice(0, 7)
  return weeks
    .filter((week, index) => index > 0 && month(week) !== month(weeks[index - 1]))
    .map((week) => week.week_start)
}

/** Returns round axis values from 0 to just above the maximum, at most 6 of them. */
export function countTicks(max: number): number[] {
  const roughStep = Math.max(max / 5, 1)
  const magnitude = 10 ** Math.floor(Math.log10(roughStep))
  const step = [1, 2, 5, 10].find((factor) => factor * magnitude >= roughStep)! * magnitude
  const intervals = Math.max(Math.ceil(max / step), 1)
  return Array.from({ length: intervals + 1 }, (_, index) => index * step)
}

/** Summarizes a year of commits. Needs at least one week. */
export function summarizeWeeks(weeks: CommitWeek[]) {
  const total = weeks.reduce((sum, week) => sum + week.commits, 0)
  return {
    total,
    average: total / weeks.length,
    active: weeks.filter((week) => week.commits > 0).length,
    busiest: weeks.reduce((best, week) => (week.commits > best.commits ? week : best)),
  }
}

/** Groups consecutive commits that share a label, such as their formatted date. */
export function groupCommits(commits: Commit[], label: (commit: Commit) => string) {
  const groups: { label: string; commits: Commit[] }[] = []
  for (const commit of commits) {
    const last = groups.at(-1)
    if (last?.label === label(commit)) last.commits.push(commit)
    else groups.push({ label: label(commit), commits: [commit] })
  }
  return groups
}

/** Splits a trailing pull request number, as in "Fix routing (#123)". */
export function splitPullRequest(message: string): [text: string, reference: string] {
  const match = /^(.+?) \((#\d+)\)$/.exec(message)
  return match ? [match[1], match[2]] : [message, '']
}
