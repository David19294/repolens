# Deployment

[Back to the README](../README.md)

- [Order](#order)
- [Backend on Render](#backend-on-render)
- [Frontend on Vercel](#frontend-on-vercel)
- [Deploy only code that passes](#deploy-only-code-that-passes)
- [After deploying](#after-deploying)

The current deployment:

| Part | Host | Address |
|---|---|---|
| Frontend | Vercel | https://repolens-kappa-nine.vercel.app |
| Backend | Render | `https://repolens-api-01sp.onrender.com` ([health check](https://repolens-api-01sp.onrender.com/api/health)) |

## Order

The backend and frontend each need the other's address. Deploy the backend first, with the address you expect the site to have. Then deploy the frontend with the backend's address. If the site gets a different address, correct `CORS_ALLOWED_ORIGINS` in Render.

**Secrets belong only in Render's environment variables.** Everything named `VITE_*` is public. Never commit `.env` files.

## Backend on Render

`render.yaml` describes the service. In Render, choose **New > Blueprint**, select the repository, and enter `CORS_ALLOWED_ORIGINS` and `GITHUB_TOKEN` when asked. To create a web service by hand instead, use:

| Setting | Value |
|---|---|
| Root directory | `backend` |
| Build command | `uv sync --locked` |
| Start command | `uv run --no-sync python -m app.server` |
| Health check path | `/api/health` |
| Instances | 1 |
| Environment variables | Those below, plus `PYTHON_VERSION`, `UV_VERSION` and `UV_PYTHON_DOWNLOADS` from `render.yaml` |

Run exactly one instance and one worker, because [the cache and all counters are in memory](security.md#limits).

`/docs`, `/redoc` and `/openapi.json` are disabled in production.

A free service stops after 15 minutes without traffic, and the next visit takes about a minute. The site explains this after 4 seconds of waiting.

### Environment variables on Render

The [variables for local development](development.md#environment-variables) work here too. These matter most:

| Variable | Required | Value |
|---|---|---|
| `ENVIRONMENT` | Yes | `production`. On Render, the API does not start without it. |
| `CORS_ALLOWED_ORIGINS` | Yes | The exact address of the site, such as `https://repolens-kappa-nine.vercel.app`, without a trailing slash. Wildcards, HTTP and local addresses stop the API from starting. |
| `GITHUB_TOKEN` | Yes, in practice | A fine-grained token with read-only access to public repositories and no other permissions. The API starts without one, but can then load only about 10 new repositories an hour for all visitors together. Use a separate token from the one on your computer, and note when it expires. |

Render sets `PORT` and `RENDER` itself. Do not set `RENDER` anywhere else: it makes the API trust the visitor address reported by Render's proxy.

## Frontend on Vercel

Import the repository and set the root directory to `frontend`, the Node.js version to 24.x and `VITE_API_URL`. `frontend/vercel.json` has the remaining settings, including the `index.html` fallback for addresses such as `/pallets/flask` and the security headers. The build adds a Content Security Policy that allows only the site itself, `VITE_API_URL` and GitHub avatars.

Preview deployments have other addresses, so the API refuses them unless you add their exact origins to `CORS_ALLOWED_ORIGINS`.

### Environment variables on Vercel

| Variable | Required | Value |
|---|---|---|
| `VITE_API_URL` | Yes | The HTTPS address of the API without a path, such as `https://repolens-api-01sp.onrender.com`. |

It is read during the build, so redeploy after changing it.

### Routing

Routing happens in the browser. A production host must therefore serve `index.html` for every path that is not a built file or under `/api`, including paths with a dot such as `/vercel/next.js`. Built files that no longer exist should be a 404.

## Deploy only code that passes

Vercel and Render do not wait for the [CI checks](development.md#continuous-integration) by default. To deploy only code that passes, set [Auto-Deploy](https://render.com/docs/deploys) in Render to **After CI Checks Pass**, and merge into the main branch only through pull requests that require both jobs.

## After deploying

Run the [production verification](security.md#production-verification) before sharing the site, and again after adding a custom domain or another proxy.
