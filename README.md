# RepoLens

An analytics dashboard for public GitHub repositories. Enter `owner/repository` or a GitHub URL, and RepoLens shows how active the project is, what it is written in and who works on it. No sign-in needed.

## Features

- **Overview:** stars, forks, watchers, open issues and pull requests, license, topics and dates
- **Commit activity:** a year of commits by week, with the average and the busiest week
- **Languages:** the share of code in each language
- **Recent commits and top contributors,** linked to GitHub
- **Shareable addresses** such as `/pallets/flask`, which follow renamed repositories
- **Spanish and English,** with numbers and dates in each language's format
- **Accessible and responsive:** keyboard support, a table for the activity chart, and layouts from phone to desktop
- **Clear waiting and failure states:** each section loads and fails on its own, and a notice explains when the server is waking up

## Live demo

**[Open RepoLens](https://repolens-kappa-nine.vercel.app)**, or go straight to an example: [pallets/flask](https://repolens-kappa-nine.vercel.app/pallets/flask).

The API is hosted on a free service that stops when idle, so the first visit can take about a minute to load.

![RepoLens dashboard](docs/screenshot.png)

## Stack

- **Frontend:** React, TypeScript, Vite, Tailwind CSS, React Router, TanStack Query, Recharts
- **Backend:** Python, FastAPI, Pydantic, HTTPX
- **Quality:** Vitest, Testing Library, ESLint, pytest, Ruff, GitHub Actions
- **Hosting:** configured for Vercel (frontend) and Render (backend)

## Architecture

```mermaid
flowchart LR
    B[Browser<br>React app] -->|JSON| L[Limits per visitor]
    subgraph API[FastAPI, one process]
        L --> S[Services<br>check and reshape data]
        S --> C[GitHub client<br>cache, hourly budget, retries]
    end
    C -->|optional token| G[GitHub REST API]
```

The browser never talks to GitHub's API itself, so the token stays on the server. The backend checks what GitHub returns, and passes on only the fields that the site needs. There is no database.

```
.github/      Checks that run on every push and pull request
frontend/     React application
backend/      FastAPI application and tests
render.yaml   Settings for hosting the backend on Render
```

## Prerequisites

- Node.js 22.22.2+ (22.x), 24.15+ (24.x), or 26 or later
- Python 3.14.11, as in CI and production (the code supports 3.12 or later)
- Optional: [uv](https://docs.astral.sh/uv/) 0.13.16 or later, to install the exact Python packages used in production

## Setup

The commands below use PowerShell and start from the repository root.

### Backend

Install with uv, which also downloads the right Python version if needed:

```powershell
cd backend
uv sync --locked --extra dev
```

Or with pip, which installs the newest compatible packages instead of the locked ones:

```powershell
cd backend
python -m venv .venv
.\.venv\Scripts\python -m pip install -e ".[dev]"
```

Then start the API, still in `backend/`:

```powershell
.\.venv\Scripts\python -m uvicorn app.main:app --reload
```

On macOS or Linux, use `.venv/bin/python` instead of `.\.venv\Scripts\python`.

The API runs at http://127.0.0.1:8000:

- Health check: http://127.0.0.1:8000/api/health
- Interactive docs, in development only: http://127.0.0.1:8000/docs

### Frontend

In a second terminal:

```powershell
cd frontend
npm ci
npm run dev
```

Open http://localhost:5173. The development server forwards `/api` requests to the backend.

## Addresses

| Address | Page |
|---|---|
| `/` | Search |
| `/{owner}/{repo}` | Dashboard for a repository, such as `/pallets/flask` |

Routing happens in the browser. A production host must therefore serve `index.html` for every path that is not a built file or under `/api`, including paths with a dot such as `/vercel/next.js`. Built files that no longer exist should be a 404.

## Languages

The interface is available in Spanish and English. It follows the browser's preferred language, with English as the fallback, until someone uses the ES / EN selector. That choice is saved in `localStorage`.

The texts are in `frontend/src/i18n/en.ts` and `es.ts`. `en.ts` defines the keys, and TypeScript reports any that another language is missing. Content from GitHub is never translated.

## API

| Endpoint | Description |
|---|---|
| `GET /api/health` | Health check |
| `GET /api/repos/{owner}/{repo}` | Repository overview |
| `GET /api/repos/{owner}/{repo}/languages` | Languages by share of code |
| `GET /api/repos/{owner}/{repo}/commits` | Latest 20 commits on the default branch |
| `GET /api/repos/{owner}/{repo}/commit-activity` | Weekly commit counts for the last year |
| `GET /api/repos/{owner}/{repo}/contributors` | Up to 20 top contributors |

Errors from these endpoints share one format: `{ "code", "message", "retry_after" }`.

GitHub computes commit activity on demand. Until it is ready, `commit-activity` responds with `202` and the code `statistics_pending`; the frontend asks again up to 5 times.

Commit responses never include email addresses. Only the first line of each message is returned, and any email address in it is hidden.

Responses are cached in memory: commits for 5 minutes, the overview for 10 minutes, and the other sections for 1 hour. Without a token, GitHub allows 60 requests per hour per IP address, and a new repository uses at least 5. Set `GITHUB_TOKEN` for regular use. A missing repository is remembered for 1 minute.

## Limits

| Limit | Default |
|---|---|
| Requests in any 60 seconds from one address | 30 in production, 120 in development |
| Requests in any 60 minutes from one address | 180 in production, 720 in development |
| Requests to GitHub per hour | 4,500 with a token, 54 without; about 10% of GitHub's limit stays unused |
| Requests to GitHub at the same time | 10 |
| Size of one GitHub response | 2 MB |
| Total time for one GitHub request, including retries | 20 seconds |

Opening a repository takes 5 API requests, or more while GitHub computes its statistics. So 180 requests are about 36 repositories an hour. Every request counts, whether or not its answer is cached; refused requests do not. `/api/health` is not limited. Going over a limit returns `429` with `Retry-After` and the code `too_many_requests` (one visitor), `github_budget_exhausted` (RepoLens's own hourly budget) or `rate_limited` (GitHub's limit).

The cache and all counters are in the memory of **one process**. They start empty after every restart, and a second instance or worker would have its own, so run exactly one. GitHub's own count of used requests is also checked, which keeps the hourly budget correct after a restart.

## Environment variables

### Local development

Nothing is required. To change a setting, copy `backend/.env.example` to `backend/.env` and restart the backend.

| Variable | Description |
|---|---|
| `GITHUB_TOKEN` | Raises GitHub's limit from 60 to 5,000 requests per hour. |
| `RATE_LIMIT_PER_MINUTE` | Requests in any 60 seconds from one address. |
| `RATE_LIMIT_PER_HOUR` | Requests in any 60 minutes from one address. |
| `GITHUB_HOURLY_BUDGET` | Requests to GitHub per hour, at most 4,500. |
| `GITHUB_MAX_CONCURRENCY` | Requests to GitHub at the same time, at most 50. |
| `GITHUB_MAX_RESPONSE_BYTES` | Largest GitHub response accepted. |
| `CORS_ALLOWED_ORIGINS` | Sites that may call the API, separated by commas. Default: local addresses on ports 5173 and 4173. |

### Production backend (Render)

The variables above work here too. These matter most:

| Variable | Required | Value |
|---|---|---|
| `ENVIRONMENT` | Yes | `production`. On Render, the API does not start without it. |
| `CORS_ALLOWED_ORIGINS` | Yes | The exact address of the site, such as `https://repolens-kappa-nine.vercel.app`, without a trailing slash. Wildcards, HTTP and local addresses stop the API from starting. |
| `GITHUB_TOKEN` | Yes, in practice | A fine-grained token with read-only access to public repositories and no other permissions. The API starts without one, but can then load only about 10 new repositories an hour for all visitors together. Use a separate token from the one on your computer, and note when it expires. |

Render sets `PORT` and `RENDER` itself. Do not set `RENDER` anywhere else: it makes the API trust the visitor address reported by Render's proxy.

### Production frontend (Vercel)

| Variable | Required | Value |
|---|---|---|
| `VITE_API_URL` | Yes | The HTTPS address of the API without a path, such as `https://repolens-api-01sp.onrender.com`. |

It is read during the build, so redeploy after changing it.

**Secrets belong only in Render's environment variables.** Everything named `VITE_*` is public. Never commit `.env` files.

## Deployment

The backend and frontend each need the other's address. Deploy the backend first, with the address you expect the site to have. Then deploy the frontend with the backend's address. If the site gets a different address, correct `CORS_ALLOWED_ORIGINS` in Render.

### Backend on Render

`render.yaml` describes the service. In Render, choose **New > Blueprint**, select the repository, and enter `CORS_ALLOWED_ORIGINS` and `GITHUB_TOKEN` when asked. To create a web service by hand instead, use:

| Setting | Value |
|---|---|
| Root directory | `backend` |
| Build command | `uv sync --locked` |
| Start command | `uv run --no-sync python -m app.server` |
| Health check path | `/api/health` |
| Instances | 1 |
| Environment variables | Those above, plus `PYTHON_VERSION`, `UV_VERSION` and `UV_PYTHON_DOWNLOADS` from `render.yaml` |

`/docs`, `/redoc` and `/openapi.json` are disabled in production.

#### How visitors are told apart

The limits use the `CF-Connecting-IP` header, which Cloudflare sets in front of Render. [Render recommends it](https://render.com/articles/host-pocketbase-on-render) for public services. `X-Forwarded-For` is ignored: it keeps whatever a visitor put in it, and [reading it safely](https://render.com/articles/how-to-proxy-analytics-through-your-own-domain) needs a verified list of Render's proxies, which Render does not publish. For the same reason, do not start uvicorn with `--proxy-headers` or `--forwarded-allow-ips`.

A request without a usable header shares one limit with all others like it. That is safe, but strict.

#### Check after the first deployment

Only a real deployment can confirm this. Do it before sharing the site, and again after adding a custom domain or another proxy. In PowerShell, with your own address:

```powershell
$api = "https://repolens-api-01sp.onrender.com"
function Get-Status { curl.exe -s -o NUL -w "%{http_code} " @args }
```

The name `-bad` is invalid, so these requests count toward the limits but never reach GitHub.

| Step | Command | Expected |
|---|---|---|
| 1. The API is awake, and its docs are off | `Get-Status "$api/api/health"; Get-Status "$api/docs"; Get-Status "$api/openapi.json"` | `200 404 404` |
| 2. Use up the minute | `1..32 \| % { Get-Status "$api/api/repos/-bad/x" }` | 30 times `422`, then `429` |
| 3. Right away, fake `X-Forwarded-For` | `Get-Status -H "X-Forwarded-For: 192.0.2.1" "$api/api/repos/-bad/x"` | `429` |
| 4. Fake `True-Client-IP` | `Get-Status -H "True-Client-IP: 192.0.2.1" "$api/api/repos/-bad/x"` | `429` |
| 5. Fake `CF-Connecting-IP` | `Get-Status -H "CF-Connecting-IP: 192.0.2.1" "$api/api/repos/-bad/x"` | `403` from Cloudflare, or `429` |
| 6. Within the same minute, open `/api/repos/-bad/x` on a phone using mobile data | | The code `invalid_repository`, not `too_many_requests` |
| 7. Read the service's log in Render | | No line with `No usable CF-Connecting-IP header` |

If more than a minute passes during steps 2 to 6, repeat step 2 first. What a different result means:

- **`422` in step 3, 4 or 5:** visitors can avoid the limits. Suspend the service until this is fixed.
- **`too_many_requests` in step 6, or the line in step 7:** all visitors share one limit. The API is safe, but unusable for more than a few people.

A free service stops after 15 minutes without traffic, and the next visit takes about a minute. The site explains this after 4 seconds of waiting.

### Frontend on Vercel

Import the repository and set the root directory to `frontend`, the Node.js version to 24.x and `VITE_API_URL`. `frontend/vercel.json` has the remaining settings, including the `index.html` fallback for addresses such as `/pallets/flask` and the security headers. The build adds a Content Security Policy that allows only the site itself, `VITE_API_URL` and GitHub avatars.

Preview deployments have other addresses, so the API refuses them unless you add their exact origins to `CORS_ALLOWED_ORIGINS`.

### Python dependencies

`backend/uv.lock` fixes every version, and `backend/.python-version` fixes the Python version. After changing `pyproject.toml`, run `uv lock` in `backend/`; `uv lock --upgrade` updates all versions. A production build fails if the lockfile is out of date. With [uv](https://docs.astral.sh/uv/) installed, `uv sync --extra dev` sets up the same versions locally.

To change the Python or uv version, update `backend/.python-version`, `render.yaml` and `.github/workflows/ci.yml` together.

## Checks

```powershell
# From frontend/
npm run lint
npx tsc -b
npm test
npm run build

# From backend/
.\.venv\Scripts\python -m pytest
.\.venv\Scripts\python -m ruff check .
.\.venv\Scripts\python -m ruff format --check .
```

`.github/workflows/ci.yml` runs the same checks on every push and pull request, with the locked dependencies, Node.js 24, Python 3.14.11 and uv 0.13.16. It needs no secrets: the tests simulate GitHub and never read `backend/.env`.

Vercel and Render do not wait for these checks by default. To deploy only code that passes, set [Auto-Deploy](https://render.com/docs/deploys) in Render to **After CI Checks Pass**, and merge into the main branch only through pull requests that require both jobs.

## Security

- **The GitHub token stays on the server.** It never reaches the browser, the logs or an error message.
- **Only public data.** Private repositories are reported as not found, even if the token could read them. Email addresses are removed from commits.
- **Requests go only to GitHub's API.** Names are strictly checked, and redirects to other hosts are refused.
- **Links are checked.** GitHub's own links and images must use HTTPS, and a project's website must be an `http` or `https` address.
- **The browser is restricted** by a Content Security Policy, an exact list of allowed origins (CORS) and other security headers.
- **Use is limited** per visitor and in total; see [Limits](#limits). The limits are in memory and reset on restart. They protect the token and the service, but many addresses working together could still use up the hourly budget.

## License

[MIT](LICENSE)
