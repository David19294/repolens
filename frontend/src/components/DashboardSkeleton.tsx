import { ListSkeleton, Skeleton } from './Skeleton'

/** Matches the layout of the loaded dashboard. */
export function DashboardSkeleton() {
  return (
    <div>
      <Skeleton className="mt-5 h-4 w-full max-w-md" />
      <Skeleton className="mt-4 h-5 w-full max-w-sm" />
      <div className="mt-5 grid grid-cols-2 gap-x-6 gap-y-3 border-t border-line pt-4 sm:flex sm:gap-x-8">
        {['language', 'license', 'branch', 'created'].map((name) => (
          <Skeleton key={name} className="h-10 sm:w-24" />
        ))}
      </div>
      <div className="mt-6 grid grid-cols-3 gap-2 sm:gap-4 lg:grid-cols-[1.35fr_1fr_1fr_1fr]">
        <div className="col-span-3 rounded-xl border border-line bg-surface p-5 lg:col-span-1">
          <Skeleton className="h-4 w-16" />
          <Skeleton className="mt-3 h-9 w-36" />
          <Skeleton className="mt-3 h-4 w-44" />
        </div>
        {['forks', 'watchers', 'issues'].map((name) => (
          <div key={name} className="rounded-xl border border-line bg-surface p-3 sm:p-5">
            <Skeleton className="h-4 w-full max-w-20" />
            <Skeleton className="mt-4 h-7 w-full max-w-24" />
          </div>
        ))}
      </div>
      <div className="mt-4 grid gap-4 lg:grid-cols-3">
        <div className="panel p-4 sm:p-5 lg:col-span-2">
          <Skeleton className="h-5 w-36" />
          <Skeleton className="mt-5 h-72 w-full" />
        </div>
        <div className="panel p-4 sm:p-5">
          <Skeleton className="mb-6 h-5 w-28" />
          <ListSkeleton rows={6} />
        </div>
      </div>
    </div>
  )
}
