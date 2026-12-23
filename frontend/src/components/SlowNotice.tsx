import { useEffect, useState } from 'react'
import { useI18n } from '../i18n/context'

const DELAY = 4000

/**
 * Explains a long wait, such as when free hosting starts the API after a pause.
 * It only watches a request that is already running, and never sends one.
 */
export function SlowNotice({ isWaiting }: { isWaiting: boolean }) {
  const { t } = useI18n()
  const [isSlow, setIsSlow] = useState(false)

  useEffect(() => {
    if (!isWaiting) return
    const timer = setTimeout(() => setIsSlow(true), DELAY)
    return () => {
      clearTimeout(timer)
      setIsSlow(false)
    }
  }, [isWaiting])

  return (
    // Always on the page, so that screen readers announce the text when it appears.
    <div
      role="status"
      className="pointer-events-none fixed inset-x-4 bottom-4 z-30 flex justify-center"
    >
      {isWaiting && isSlow && (
        <p className="flex max-w-md animate-enter items-start gap-3 rounded-xl border border-line-strong bg-raised px-4 py-3 text-sm text-muted shadow-lg shadow-black/40">
          <span
            aria-hidden="true"
            className="mt-1.5 size-2 shrink-0 animate-pulse rounded-full bg-series"
          />
          {t.common.slow}
        </p>
      )}
    </div>
  )
}
