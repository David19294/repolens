import { useI18n } from '../i18n/context'
import type { RepositoryRef } from '../lib/parseRepository'
import { useDocumentTitle } from '../lib/useDocumentTitle'
import { BrandMark, Wordmark } from './Brand'
import { ActivityIcon, ArrowIcon, CodeIcon, PeopleIcon } from './icons'
import { LandingPreview } from './LandingPreview'
import { LanguageSelector } from './LanguageSelector'
import { RepositorySearch } from './RepositorySearch'

interface Props {
  onSearch: (repository: RepositoryRef) => void
  autoFocus: boolean
}

const examples: RepositoryRef[] = [
  { owner: 'react', repo: 'react' },
  { owner: 'fastapi', repo: 'fastapi' },
  { owner: 'vercel', repo: 'next.js' },
  { owner: 'pallets', repo: 'flask' },
]

export function Landing({ onSearch, autoFocus }: Props) {
  const { t } = useI18n()
  useDocumentTitle('RepoLens')

  const features = [
    { icon: ActivityIcon, title: t.landing.activityTitle, text: t.landing.activityText },
    { icon: CodeIcon, title: t.landing.languagesTitle, text: t.landing.languagesText },
    { icon: PeopleIcon, title: t.landing.contributorsTitle, text: t.landing.contributorsText },
  ]

  return (
    <div className="mx-auto flex min-h-svh max-w-6xl flex-col px-4 sm:px-6">
      <header className="flex items-center gap-2.5 py-5">
        <BrandMark className="size-8" />
        <Wordmark className="text-xl" />
        <div className="ml-auto">
          <LanguageSelector />
        </div>
      </header>

      <main className="flex flex-1 flex-col justify-center gap-12 py-8 lg:gap-16">
        <div className="grid items-center gap-12 lg:grid-cols-[1.15fr_1fr] lg:gap-14">
          <div className="min-w-0 animate-enter">
            <h1 className="text-4xl leading-[1.1] font-semibold tracking-tight text-balance sm:text-5xl">
              {t.landing.title}
            </h1>
            <p className="mt-4 mb-8 max-w-lg text-muted text-pretty sm:text-lg">
              {t.landing.intro}
            </p>

            <RepositorySearch onSearch={onSearch} autoFocus={autoFocus} />

            <p id="examples-label" className="mt-5 text-sm text-subtle">
              {t.landing.examples}
            </p>
            <ul
              aria-labelledby="examples-label"
              className="mt-2 grid grid-cols-2 gap-2 sm:flex sm:flex-wrap"
            >
              {examples.map((example) => (
                <li key={example.repo}>
                  <button
                    type="button"
                    onClick={() => onSearch(example)}
                    className="group flex w-full items-center justify-between gap-2 rounded-lg border border-line-strong bg-surface px-3 py-1.5 text-sm transition hover:border-series hover:bg-raised active:scale-[0.98]"
                  >
                    {example.owner}/{example.repo}
                    <ArrowIcon className="size-3.5 text-subtle transition group-hover:translate-x-0.5 group-hover:text-link" />
                  </button>
                </li>
              ))}
            </ul>
          </div>
          <LandingPreview />
        </div>

        <ul className="grid border-t border-line sm:grid-cols-3 sm:divide-x sm:divide-line max-sm:divide-y max-sm:divide-line">
          {features.map(({ icon: FeatureIcon, title, text }) => (
            <li key={title} className="py-5 sm:px-6 sm:first:pl-0 sm:last:pr-0">
              <h2 className="flex items-center gap-2 text-sm font-semibold">
                <FeatureIcon className="size-4 text-link" />
                {title}
              </h2>
              <p className="mt-1.5 text-sm text-muted text-pretty">{text}</p>
            </li>
          ))}
        </ul>
      </main>
    </div>
  )
}
