import { ApiError } from '../api/client'
import { useI18n } from '../i18n/context'
import type { Messages } from '../i18n/en'
import { AlertIcon } from './icons'

interface Props {
  error: Error
  /** When the error happened, in milliseconds. */
  occurredAt: number
  onRetry: () => void
}

/** Translates an error by its code. A code we do not know keeps the API's message. */
function describe(error: Error, errors: Messages['errors']): string {
  if (!(error instanceof ApiError)) return errors.unknown
  return Object.hasOwn(errors, error.code)
    ? errors[error.code as keyof typeof errors]
    : error.message
}

export function ErrorMessage({ error, occurredAt, onRetry }: Props) {
  const { t, format } = useI18n()
  const retryAfter = error instanceof ApiError ? error.retryAfter : null

  return (
    <div
      role="alert"
      className="flex gap-3 rounded-xl border border-danger-line bg-danger-surface p-4"
    >
      <AlertIcon className="mt-0.5 size-5 text-danger" />
      <div className="min-w-0">
        <p className="text-ink">{describe(error, t.errors)}</p>
        {retryAfter !== null && (
          <p className="mt-1 text-sm text-muted">
            {t.common.tryAgainAfter(format.formatTime(occurredAt + retryAfter * 1000))}
          </p>
        )}
        <button
          type="button"
          onClick={onRetry}
          className="mt-3 rounded-lg border border-line-strong bg-raised px-3 py-1.5 text-sm font-medium transition-colors hover:border-muted hover:bg-line-strong"
        >
          {t.common.tryAgain}
        </button>
      </div>
    </div>
  )
}
