import { useQueryClient } from '@tanstack/react-query'
import { useEffect, useState } from 'react'
import {
  BrowserRouter,
  Route,
  Routes,
  useLocation,
  useNavigate,
  useNavigationType,
  useParams,
} from 'react-router'
import { repositoryKey } from './api/client'
import { Dashboard } from './components/Dashboard'
import { ErrorBoundary } from './components/ErrorBoundary'
import { Landing } from './components/Landing'
import { NotFound } from './components/NotFound'
import { LanguageProvider } from './i18n/LanguageProvider'
import { parseRepository, type RepositoryRef } from './lib/parseRepository'

/** Identifies a repository regardless of capitalization. */
const toId = (repository: RepositoryRef) => repositoryKey(repository).join('/')

function App() {
  return (
    <LanguageProvider>
      <ErrorBoundary>
        <BrowserRouter>
          <Pages />
        </BrowserRouter>
      </ErrorBoundary>
    </LanguageProvider>
  )
}

function Pages() {
  const navigate = useNavigate()
  const location = useLocation()
  const navigationType = useNavigationType()
  const [firstLocation] = useState(location)
  // Focus follows navigation, but the first page load should not move it.
  const hasNavigated = location !== firstLocation
  // The name each renamed repository was opened with, by the id of its current name.
  const [openedNames, setOpenedNames] = useState<Record<string, RepositoryRef>>({})

  // Start new pages at the top. The browser restores the position on Back.
  useEffect(() => {
    if (navigationType === 'PUSH') window.scrollTo({ top: 0, behavior: 'instant' })
  }, [location.pathname, navigationType])

  const openRepository = ({ owner, repo }: RepositoryRef) => void navigate(`/${owner}/${repo}`)
  const goHome = () => void navigate('/')

  return (
    <Routes>
      <Route path="/" element={<Landing onSearch={openRepository} autoFocus={hasNavigated} />} />
      <Route
        path="/:owner/:repo"
        element={
          <RepositoryPage
            onSearch={openRepository}
            onHome={goHome}
            moveFocus={hasNavigated}
            openedNames={openedNames}
            onRenamed={(current, opened) =>
              setOpenedNames((names) => ({ ...names, [toId(current)]: opened }))
            }
          />
        }
      />
      <Route path="*" element={<NotFound onSearch={openRepository} onHome={goHome} />} />
    </Routes>
  )
}

interface RepositoryPageProps {
  onSearch: (repository: RepositoryRef) => void
  onHome: () => void
  moveFocus: boolean
  openedNames: Record<string, RepositoryRef>
  onRenamed: (current: RepositoryRef, opened: RepositoryRef) => void
}

/** Reads the repository from the address, which may have been typed by hand. */
function RepositoryPage({
  onSearch,
  onHome,
  moveFocus,
  openedNames,
  onRenamed,
}: RepositoryPageProps) {
  const navigate = useNavigate()
  const location = useLocation()
  const queryClient = useQueryClient()
  const { owner, repo } = useParams()
  const addressed = parseRepository(`${owner}/${repo}`)
  if (!addressed) return <NotFound onSearch={onSearch} onHome={onHome} />

  // After a rename the address changes, but the page keeps the name it was opened
  // with. Its data and state stay in place, and nothing is requested again.
  const opened = openedNames[toId(addressed)]
  const isLoaded = opened && queryClient.getQueryData(repositoryKey(opened)) !== undefined
  const repository = isLoaded ? opened : addressed

  /** Puts GitHub's own name for the repository in the address. */
  function handleCanonicalName(fullName: string) {
    const canonical = parseRepository(fullName)
    if (!canonical) return
    const pathname = `/${canonical.owner}/${canonical.repo}`
    if (pathname === location.pathname) return
    // Another page may already be opening; leave its address alone.
    if (window.location.pathname !== location.pathname) return

    if (toId(canonical) !== toId(repository)) onRenamed(canonical, repository)
    void navigate(
      { pathname, search: location.search, hash: location.hash },
      { replace: true, state: location.state },
    )
  }

  function handleSearch(next: RepositoryRef) {
    const isSame = [repository, addressed].some((shown) => shown && toId(shown) === toId(next))
    // Searching again refreshes the overview and every analytics section.
    if (isSame) {
      void queryClient.refetchQueries({ queryKey: repositoryKey(repository), type: 'active' })
    } else onSearch(next)
  }

  return (
    <Dashboard
      // Each repository is a new page: focus, search text and lists start fresh.
      key={toId(repository)}
      repository={repository}
      onSearch={handleSearch}
      onHome={onHome}
      moveFocus={moveFocus}
      onCanonicalName={handleCanonicalName}
    />
  )
}

export default App
