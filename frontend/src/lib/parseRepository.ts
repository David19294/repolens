export interface RepositoryRef {
  owner: string
  repo: string
}

const OWNER = /^[A-Za-z0-9][A-Za-z0-9-]{0,38}$/
const REPO = /^[A-Za-z0-9._-]{1,100}$/
const GITHUB_PREFIX = /^(?:https?:\/\/(?:www\.)?github\.com\/|(?:www\.)?github\.com\/|git@github\.com:)/i

/** Reads `owner/repository` or a GitHub URL. Returns null if it is neither. */
export function parseRepository(input: string): RepositoryRef | null {
  const value = input.trim()
  const path = value.replace(GITHUB_PREFIX, '')
  const isGitHubUrl = path !== value

  const [owner = '', name = '', ...rest] = path.split(/[?#]/)[0].split('/')
  // Only URLs may continue past the name, as in /owner/repo/issues.
  if (!isGitHubUrl && rest.some(Boolean)) return null

  const repo = name.replace(/\.git$/i, '')
  if (!OWNER.test(owner) || !REPO.test(repo)) return null
  if (repo === '.' || repo === '..') return null
  return { owner, repo }
}
