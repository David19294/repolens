/** A placeholder shape. The section that shows it announces loading in text. */
export function Skeleton({ className, isRound }: { className: string; isRound?: boolean }) {
  return (
    <div
      aria-hidden="true"
      className={`animate-pulse bg-line ${isRound ? 'rounded-full' : 'rounded-md'} ${className}`}
    />
  )
}

export function ListSkeleton({ rows }: { rows: number }) {
  return (
    <div className="space-y-4">
      {Array.from({ length: rows }, (_, index) => (
        <div key={index} className="flex items-center gap-3">
          <Skeleton isRound className="size-8 shrink-0" />
          <div className="flex-1 space-y-2">
            <Skeleton className="h-3.5 w-3/4" />
            <Skeleton className="h-3 w-1/3" />
          </div>
        </div>
      ))}
    </div>
  )
}
