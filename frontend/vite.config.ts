import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig, loadEnv, type Plugin } from 'vite'
import { contentSecurityPolicy, readApiOrigin } from './src/lib/deployment.ts'

/** Adds the policy to the built page only; the development server needs inline code. */
function contentSecurityPolicyPlugin(apiOrigin: string): Plugin {
  return {
    name: 'content-security-policy',
    apply: 'build',
    transformIndexHtml: () => [
      {
        tag: 'meta',
        attrs: {
          'http-equiv': 'Content-Security-Policy',
          content: contentSecurityPolicy(apiOrigin),
        },
        injectTo: 'head-prepend',
      },
    ],
  }
}

// https://vite.dev/config/
export default defineConfig(({ command, mode }) => {
  const env = loadEnv(mode, import.meta.dirname)
  // Vercel sets VERCEL. It has no proxy, so the build needs the API's address there.
  const apiOrigin =
    command === 'build' ? readApiOrigin(env.VITE_API_URL, Boolean(process.env.VERCEL)) : ''

  return {
    plugins: [react(), tailwindcss(), contentSecurityPolicyPlugin(apiOrigin)],
    server: {
      proxy: {
        '/api': 'http://127.0.0.1:8000',
      },
    },
  }
})
