interface Props {
  title: string
  value: string
  detail?: string
  /** Any CSS color; matches the mark that the tooltip describes. */
  color: string
}

export function ChartTooltip({ title, value, detail, color }: Props) {
  return (
    <div
      role="status"
      className="flex gap-2.5 rounded-lg border border-line-strong bg-raised py-2 pr-3.5 pl-2.5 shadow-xl shadow-black/50"
    >
      <span
        aria-hidden="true"
        className="w-0.75 shrink-0 rounded-full"
        style={{ backgroundColor: color }}
      />
      <div>
        <p className="text-xs text-muted">{title}</p>
        <p className="text-sm font-semibold text-ink">{value}</p>
        {detail && <p className="text-xs text-muted">{detail}</p>}
      </div>
    </div>
  )
}
