import { useEffect } from 'react'

/** Names the page in tabs, bookmarks and the browser's history. */
export function useDocumentTitle(title: string) {
  useEffect(() => {
    document.title = title
  }, [title])
}
