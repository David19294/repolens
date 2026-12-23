/** Checks that run during the build. vite.config.ts uses them; the app does not. */

/** Reads VITE_API_URL for a production build. Empty means the API is on the same host. */
export function readApiOrigin(value: string | undefined, isRequired: boolean): string {
  const text = value?.trim()
  if (!text) {
    if (isRequired) throw new Error('Set VITE_API_URL to the address of the API.')
    return ''
  }
  const url = URL.canParse(text) ? new URL(text) : null
  if (url?.protocol !== 'https:' || url.origin !== text.replace(/\/$/, '')) {
    throw new Error('VITE_API_URL must be an HTTPS address without a path, such as https://api.example.com.')
  }
  return url.origin
}

/** Allows only what the built app loads: its own files, the API and GitHub avatars. */
export function contentSecurityPolicy(apiOrigin: string): string {
  return [
    "default-src 'none'",
    "script-src 'self'",
    "style-src 'self'",
    "img-src 'self' https://avatars.githubusercontent.com",
    `connect-src 'self'${apiOrigin && ` ${apiOrigin}`}`,
    "base-uri 'none'",
    "form-action 'none'",
  ].join('; ')
}
