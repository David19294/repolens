import { useI18n } from '../../i18n/context'

const sections = ['activity', 'languages', 'commits', 'contributors'] as const

/** On phones the sections are stacked, so this bar stays in view to jump between them. */
export function SectionNav() {
  const { t } = useI18n()

  return (
    <nav
      aria-label={t.nav.label}
      className="sticky top-0 z-10 -mx-4 mt-5 border-y border-line bg-canvas/95 px-2 backdrop-blur-md sm:hidden"
    >
      <ul className="grid grid-cols-4">
        {sections.map((id) => (
          <li key={id}>
            <a
              href={`#${id}`}
              className="block rounded-md py-3 text-center text-sm font-medium text-muted transition-colors hover:text-ink active:text-link"
            >
              {t.nav[id]}
            </a>
          </li>
        ))}
      </ul>
    </nav>
  )
}
