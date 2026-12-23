import {
  Bar,
  BarChart,
  CartesianGrid,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import type { CommitWeek } from '../../api/analytics'
import { useI18n } from '../../i18n/context'
import { countTicks, monthTicks } from '../../lib/chartData'
import { ChartTooltip } from './ChartTooltip'
import {
  AXIS,
  GRID,
  HOVER,
  MUTED,
  SERIES,
  SERIES_ACTIVE,
  SERIES_QUIET,
  SUBTLE,
} from './chartTheme'

interface Props {
  weeks: CommitWeek[]
  average: number
}

export default function CommitActivityChart({ weeks, average }: Props) {
  const { t, format } = useI18n()
  const ticks = countTicks(Math.max(...weeks.map((week) => week.commits)))
  const data = weeks.map((week) => ({
    ...week,
    // Recharts draws each bar in the fill of its own data.
    fill: week.commits > average ? SERIES : SERIES_QUIET,
  }))

  return (
    <ResponsiveContainer width="100%" height="100%">
      <BarChart
        data={data}
        margin={{ top: 8, right: 0, bottom: 0, left: 0 }}
        barCategoryGap="16%"
        aria-label={t.activity.chartLabel}
      >
        <CartesianGrid vertical={false} stroke={GRID} />
        <XAxis
          dataKey="week_start"
          ticks={monthTicks(weeks)}
          tickFormatter={format.formatMonth}
          interval="preserveStart"
          minTickGap={12}
          tickLine={false}
          tickMargin={8}
          axisLine={{ stroke: AXIS }}
          tick={{ fill: SUBTLE, fontSize: 12 }}
        />
        <YAxis
          ticks={ticks}
          domain={[0, ticks[ticks.length - 1]]}
          interval={0}
          width="auto"
          tickFormatter={format.formatNumber}
          tickLine={false}
          axisLine={false}
          tick={{ fill: SUBTLE, fontSize: 12 }}
        />
        <Tooltip
          cursor={{ fill: HOVER, stroke: 'none' }}
          content={({ active, payload }) => {
            const week = payload?.[0]?.payload as (typeof data)[number] | undefined
            if (!active || !week) return null
            const difference = week.commits - average
            const distance = format.formatDecimal(Math.abs(difference))
            return (
              <ChartTooltip
                title={t.activity.weekOf(format.formatWeek(week.week_start))}
                value={t.activity.commits(week.commits, format.formatNumber(week.commits))}
                detail={
                  difference > 0
                    ? t.activity.differenceAbove(distance)
                    : t.activity.differenceBelow(distance)
                }
                color={week.fill}
              />
            )
          }}
        />
        <Bar
          dataKey="commits"
          maxBarSize={24}
          radius={[3, 3, 0, 0]}
          activeBar={{ fill: SERIES_ACTIVE }}
          isAnimationActive={false}
        />
        <ReferenceLine y={average} stroke={MUTED} strokeWidth={1.5} strokeDasharray="6 4" />
      </BarChart>
    </ResponsiveContainer>
  )
}
