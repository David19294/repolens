import { useState } from 'react'
import type { Language } from '../../api/analytics'
import { useI18n } from '../../i18n/context'
import { groupLanguages } from '../../lib/chartData'
import { ExpandableList } from './ExpandableList'
import { LanguageBar } from './LanguageBar'

const OTHER = 'var(--color-rank-other)'
const RANKS = [1, 2, 3, 4, 5].map((rank) => `var(--color-rank-${rank})`)

/** Selecting a language in the bar, or pointing at it in the list, highlights it in both. */
export function LanguageBreakdown({ languages }: { languages: Language[] }) {
  const { t, format } = useI18n()
  const [active, setActive] = useState<string | null>(null)
  const grouped = groupLanguages(languages, RANKS.length + 1, t.languages.other)
  const isGrouped = grouped.length < languages.length
  // The bar has five ranks; every other language belongs to its last segment.
  const color = (index: number) => RANKS[index] ?? OTHER
  const segment = (index: number) =>
    isGrouped && index >= RANKS.length ? grouped[RANKS.length].name : languages[index].name

  return (
    <>
      <LanguageBar
        languages={grouped}
        colors={grouped.map((_, index) => color(index))}
        active={active}
        onActiveChange={setActive}
      />
      <ExpandableList items={languages} limit={7} showAll={t.languages.showAll}>
        {(visible) => (
          <ul className="-mx-2">
            {visible.map((language, index) => (
              <li
                key={language.name}
                onPointerEnter={() => setActive(segment(index))}
                onPointerLeave={() => setActive(null)}
                className={`flex items-center gap-2.5 rounded-md px-2 py-2 text-sm transition-colors ${
                  active === segment(index) ? 'bg-raised' : ''
                }`}
              >
                <span
                  aria-hidden="true"
                  className="size-2.5 shrink-0 rounded-xs"
                  style={{ backgroundColor: color(index) }}
                />
                <span className="min-w-0 flex-1 wrap-anywhere">{language.name}</span>
                <span className="text-xs text-subtle tabular-nums">
                  {t.languages.bytes(format.formatNumber(language.bytes))}
                </span>
                <span className="w-14 text-right font-medium tabular-nums">
                  {format.formatPercentage(language.percentage)}
                </span>
              </li>
            ))}
          </ul>
        )}
      </ExpandableList>
    </>
  )
}
