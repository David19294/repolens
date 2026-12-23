import { useI18n } from '../i18n/context'
import { BranchIcon, ForkIcon, StarIcon } from './icons'

const weeks = [
  5, 8, 6, 11, 9, 14, 7, 4, 10, 13, 17, 12, 8, 6, 9, 15, 19, 14, 11, 7, 5, 9, 12, 16, 21, 18,
  13, 10, 15, 22, 17, 12,
]
const average = weeks.reduce((sum, week) => sum + week, 0) / weeks.length

const languages = [
  { name: 'TypeScript', share: 62, color: 'bg-rank-1' },
  { name: 'Rust', share: 24, color: 'bg-rank-2' },
  { name: 'CSS', share: 14, color: 'bg-rank-3' },
]

/** An illustration of the dashboard, labeled as sample data. */
export function LandingPreview() {
  const { t, format } = useI18n()

  return (
    <div aria-hidden="true" className="relative select-none">
      {/* A second layer behind the card, for depth. */}
      <div className="absolute inset-x-6 -top-3 h-12 rounded-xl border border-line bg-surface/60" />
      <div className="relative overflow-hidden rounded-xl border border-line-strong bg-surface shadow-2xl shadow-black/50">
        <div className="flex items-center gap-2.5 border-b border-line px-4 py-3 text-sm">
          <span className="grid size-6 place-items-center rounded-md bg-raised font-mono text-xs text-link">
            o
          </span>
          <span>
            <span className="text-muted">acme/</span>
            <span className="font-semibold">orbit</span>
          </span>
          <span className="ml-auto rounded-full border border-line-strong px-2 py-0.5 text-xs text-muted">
            {t.landing.sampleData}
          </span>
        </div>

        <div className="grid grid-cols-3 divide-x divide-line border-b border-line">
          {[
            { icon: StarIcon, label: t.metrics.stars, value: 18204 },
            { icon: ForkIcon, label: t.metrics.forks, value: 1362 },
            { icon: BranchIcon, label: t.nav.commits, value: 372 },
          ].map(({ icon: ItemIcon, label, value }) => (
            <div key={label} className="px-4 py-3">
              <p className="flex items-center gap-1.5 text-xs text-muted">
                <ItemIcon className="size-3.5" />
                {label}
              </p>
              <p className="mt-1 text-xl font-semibold tracking-tight">
                {format.formatNumber(value)}
              </p>
            </div>
          ))}
        </div>

        <div className="flex h-36 items-end gap-1 px-4 pt-5">
          {weeks.map((week, index) => (
            <div
              key={index}
              className={`flex-1 rounded-t-xs ${week > average ? 'bg-series' : 'bg-series-quiet'}`}
              style={{ height: `${(week / 22) * 100}%` }}
            />
          ))}
        </div>

        <div className="border-t border-line p-4">
          <div className="flex h-2 gap-0.5">
            {languages.map(({ name, share, color }) => (
              <div key={name} className={`rounded-xs ${color}`} style={{ width: `${share}%` }} />
            ))}
          </div>
          <div className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted">
            {languages.map(({ name, share, color }) => (
              <span key={name} className="flex items-center gap-1.5">
                <span className={`size-2 rounded-xs ${color}`} />
                {name} {format.formatWholePercentage(share)}
              </span>
            ))}
          </div>
        </div>
      </div>
    </div>
  )
}
