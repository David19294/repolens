import type { CommitWeek } from '../../api/analytics'
import { useI18n } from '../../i18n/context'
import { summarizeWeeks } from '../../lib/chartData'

export function ActivityLegend() {
  const { t } = useI18n()

  return (
    <ul aria-label={t.activity.legend} className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted">
      <li className="flex items-center gap-1.5">
        <span aria-hidden="true" className="size-2.5 rounded-xs bg-series" />
        {t.activity.aboveAverage}
      </li>
      <li className="flex items-center gap-1.5">
        <span aria-hidden="true" className="size-2.5 rounded-xs bg-series-quiet" />
        {t.activity.belowAverage}
      </li>
      <li className="flex items-center gap-1.5">
        <span aria-hidden="true" className="w-4 border-t-2 border-dashed border-muted" />
        {t.activity.average}
      </li>
    </ul>
  )
}

/** The three numbers that explain the chart. */
export function ActivityStats({ weeks }: { weeks: CommitWeek[] }) {
  const { t, format } = useI18n()
  const { formatDecimal, formatNumber, formatWeek } = format
  const { average, active, busiest } = summarizeWeeks(weeks)
  const stats = [
    {
      label: t.activity.weeklyAverage,
      value: formatDecimal(average),
      note: t.activity.weeklyAverageUnit,
    },
    {
      label: t.activity.busiestWeek,
      value: formatNumber(busiest.commits),
      note: formatWeek(busiest.week_start),
    },
    {
      label: t.activity.activeWeeks,
      value: formatNumber(active),
      note: t.activity.activeWeeksOf(formatNumber(weeks.length)),
    },
  ]

  return (
    <dl className="mb-5 grid grid-cols-3 divide-x divide-line rounded-lg border border-line bg-canvas/50">
      {stats.map(({ label, value, note }) => (
        <div key={label} className="min-w-0 px-3 py-2.5 sm:px-4">
          <dt className="text-xs text-subtle">{label}</dt>
          <dd className="mt-0.5 flex flex-wrap items-baseline gap-x-1.5">
            <span className="text-lg font-semibold tracking-tight">{value}</span>
            <span className="text-xs text-subtle">{note}</span>
          </dd>
        </div>
      ))}
    </dl>
  )
}
