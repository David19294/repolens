import { Bar, BarChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import type { Language } from '../../api/analytics'
import { useI18n } from '../../i18n/context'
import { ChartTooltip } from './ChartTooltip'
import { SURFACE } from './chartTheme'

interface Props {
  languages: Language[]
  /** One CSS color for each language. */
  colors: string[]
  /** The language to emphasize; the others fade. */
  active: string | null
  onActiveChange: (name: string | null) => void
}

// Smaller segments would vanish; the tooltip and the list show the real share.
const MIN_SEGMENT = 1.2

/** One bar split by language. LanguageBar adds the keyboard support. */
export default function LanguageChart({ languages, colors, active, onActiveChange }: Props) {
  const { t, format } = useI18n()

  return (
    <ResponsiveContainer width="100%" height="100%">
      <BarChart
        data={[{}]}
        layout="vertical"
        margin={{ top: 0, right: 0, bottom: 0, left: 0 }}
        barCategoryGap={0}
        accessibilityLayer={false}
      >
        <XAxis type="number" hide domain={[0, 'dataMax']} />
        <YAxis type="category" hide />
        <Tooltip
          shared={false}
          cursor={false}
          allowEscapeViewBox={{ y: true }}
          // Above the bar, to keep the list below it readable.
          position={{ y: -78 }}
          wrapperStyle={{ zIndex: 10 }}
          content={({ active: isActive, payload }) => {
            const index = languages.findIndex(({ name }) => name === payload?.[0]?.name)
            if (!isActive || index < 0) return null
            const language = languages[index]
            return (
              <ChartTooltip
                title={language.name}
                value={format.formatPercentage(language.percentage)}
                detail={t.languages.bytes(format.formatNumber(language.bytes))}
                color={colors[index]}
              />
            )
          }}
        />
        {languages.map((language, index) => (
          <Bar
            key={language.name}
            name={language.name}
            dataKey={() => Math.max(language.percentage, MIN_SEGMENT)}
            stackId="languages"
            fill={colors[index]}
            fillOpacity={active === null || active === language.name ? 1 : 0.3}
            // The gap between segments is drawn in the color behind them.
            stroke={SURFACE}
            strokeWidth={2}
            radius={4}
            isAnimationActive={false}
            onMouseEnter={() => onActiveChange(language.name)}
            onMouseLeave={() => onActiveChange(null)}
            className="transition-[fill-opacity]"
          />
        ))}
      </BarChart>
    </ResponsiveContainer>
  )
}
