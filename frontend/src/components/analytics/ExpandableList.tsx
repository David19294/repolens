import { useId, useState, type ReactNode } from 'react'
import { useI18n } from '../../i18n/context'

interface Props<T> {
  items: T[]
  /** How many items to show before the list is expanded. */
  limit: number
  /** Labels the button that expands the list, as in "Show all 20 commits". */
  showAll: (count: string) => string
  children: (visible: T[]) => ReactNode
}

/** A list that starts short, so long sections do not push others off the screen. */
export function ExpandableList<T>({ items, limit, showAll, children }: Props<T>) {
  const { t, format } = useI18n()
  const [isExpanded, setIsExpanded] = useState(false)
  const listId = useId()

  return (
    <>
      <div id={listId}>{children(isExpanded ? items : items.slice(0, limit))}</div>
      {items.length > limit && (
        <div className="mt-auto pt-4">
          <button
            type="button"
            aria-expanded={isExpanded}
            aria-controls={listId}
            onClick={() => setIsExpanded(!isExpanded)}
            className="w-full rounded-lg border border-line bg-canvas/50 px-3 py-2 text-sm font-medium text-muted transition hover:border-line-strong hover:bg-raised hover:text-ink active:scale-[0.99]"
          >
            {isExpanded ? t.common.showFewer : showAll(format.formatNumber(items.length))}
          </button>
        </div>
      )}
    </>
  )
}
