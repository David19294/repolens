/** A lens whose focus point and handle are two connected commits. */
export function BrandMark({ className = 'size-7' }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 32 32"
      fill="none"
      strokeWidth={2.5}
      strokeLinecap="round"
      aria-hidden="true"
      className={`shrink-0 ${className}`}
    >
      <path d="M23.2 18.3A10 10 0 1 0 18.3 23.2" className="stroke-ink" />
      <path d="m14 14 13 13" className="stroke-series" />
      <circle cx="14" cy="14" r="3.25" className="fill-series" />
      <circle cx="27" cy="27" r="3.25" className="fill-series" />
    </svg>
  )
}

export function Wordmark({ className = '' }: { className?: string }) {
  return (
    <span className={`font-semibold tracking-tight ${className}`}>
      Repo<span className="font-normal text-muted">Lens</span>
    </span>
  )
}
