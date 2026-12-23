import { lazy, useState, type KeyboardEvent } from 'react'
import type { Language } from '../../api/analytics'
import { useI18n } from '../../i18n/context'
import { ChartFrame } from './ChartFrame'
import { ChartTooltip } from './ChartTooltip'

const LanguageChart = lazy(() => import('./LanguageChart'))

interface Props {
  languages: Language[]
  /** One CSS color for each language. */
  colors: string[]
  /** The language to emphasize; the others fade. */
  active: string | null
  onActiveChange: (name: string | null) => void
}

/**
 * The language chart with keyboard support. Recharts moves between categories,
 * but this chart has a single one, so the arrow keys are handled here.
 */
export function LanguageBar({ languages, colors, active, onActiveChange }: Props) {
  const { t, format } = useI18n()
  const [selected, setSelected] = useState<number | null>(null)
  const language = selected === null ? null : languages[selected]
  const share = language ? format.formatPercentage(language.percentage) : ''
  const bytes = language ? t.languages.bytes(format.formatNumber(language.bytes)) : ''

  function select(index: number | null) {
    setSelected(index)
    onActiveChange(index === null ? null : languages[index].name)
  }

  function handleKeyDown(event: KeyboardEvent) {
    if (event.ctrlKey || event.metaKey || event.altKey) return
    const last = languages.length - 1
    const targets: Record<string, number | null> = {
      ArrowRight: selected === null ? 0 : Math.min(selected + 1, last),
      ArrowLeft: selected === null ? last : Math.max(selected - 1, 0),
      Home: 0,
      End: last,
      Escape: null,
    }
    if (!(event.key in targets)) return
    event.preventDefault()
    select(targets[event.key])
  }

  // The middle of the selected segment, as a percentage of the bar.
  const center =
    selected === null
      ? 0
      : languages.slice(0, selected).reduce((sum, { percentage }) => sum + percentage, 0) +
        languages[selected].percentage / 2

  return (
    <div className="relative mb-4">
      <div
        role="application"
        tabIndex={0}
        aria-label={t.languages.chartLabel}
        onKeyDown={handleKeyDown}
        onBlur={() => select(null)}
        // The pointer has its own tooltip.
        onPointerEnter={() => setSelected(null)}
        className="rounded-sm"
      >
        <ChartFrame height={18}>
          <LanguageChart
            languages={languages}
            colors={colors}
            active={active}
            onActiveChange={onActiveChange}
          />
        </ChartFrame>
      </div>
      <p role="status" className="sr-only">
        {language && `${language.name}: ${share}, ${bytes}`}
      </p>
      {language && selected !== null && (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute bottom-full z-10 mb-2 w-max -translate-x-1/2"
          // Keeps the tooltip inside the panel at both ends of the bar.
          style={{ left: `clamp(4.5rem, ${center}%, 100% - 4.5rem)` }}
        >
          <ChartTooltip
            title={language.name}
            value={share}
            detail={bytes}
            color={colors[selected]}
          />
        </div>
      )}
    </div>
  )
}
