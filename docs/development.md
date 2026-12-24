# Development

[Back to the README](../README.md)

- [Project structure](#project-structure)
- [Prerequisites](#prerequisites)
- [Setup](#setup)
- [Environment variables](#environment-variables)
- [Addresses](#addresses)
- [Languages](#languages)
- [API behavior](#api-behavior)
- [Python dependencies](#python-dependencies)
- [Tests and checks](#tests-and-checks)
- [Continuous integration](#continuous-integration)

## Project structure

```
.github/      Checks that run on every push and pull request
frontend/     React application
backend/      FastAPI application and tests
docs/         Guides and the screenshot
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

## Environment variables

Nothing is required for local development. To change a setting, copy `backend/.env.example` to `backend/.env` and restart the backend.

| Variable | Description |
|---|---|
| `GITHUB_TOKEN` | Raises GitHub's limit from 60 to 5,000 requests per hour. |
| `RATE_LIMIT_PER_MINUTE` | Requests in any 60 seconds from one address. |
| `RATE_LIMIT_PER_HOUR` | Requests in any 60 minutes from one address. |
| `GITHUB_HOURLY_BUDGET` | Requests to GitHub per hour, at most 4,500. |
| `GITHUB_MAX_CONCURRENCY` | Requests to GitHub at the same time, at most 50. |
| `GITHUB_MAX_RESPONSE_BYTES` | Largest GitHub response accepted. |
| `CORS_ALLOWED_ORIGINS` | Sites that may call the API, separated by commas. Default: local addresses on ports 5173 and 4173. |

The defaults are in [Limits](security.md#limits). Never commit `.env` files. For production, see the variables for [Render](deployment.md#environment-variables-on-render) and [Vercel](deployment.md#environment-variables-on-vercel).

## Addresses

| Address | Page |
|---|---|
| `/` | Search |
| `/{owner}/{repo}` | Dashboard for a repository, such as `/pallets/flask` |

Routing happens in the browser, which [affects hosting](deployment.md#routing).

## Languages

The interface is available in Spanish and English. It follows the browser's preferred language, with English as the fallback, until someone uses the ES / EN selector. That choice is saved in `localStorage`.

The texts are in `frontend/src/i18n/en.ts` and `es.ts`. `en.ts` defines the keys, and TypeScript reports any that another language is missing. Content from GitHub is never translated.

## API behavior

The endpoints are listed in the [README](../README.md#api).

Errors from these endpoints share one format: `{ "code", "message", "retry_after" }`. The codes for exceeded limits are in [Limits](security.md#limits).

GitHub computes commit activity on demand. Until it is ready, `commit-activity` responds with `202` and the code `statistics_pending`; the frontend asks again up to 5 times.

Commit responses never include email addresses. Only the first line of each message is returned, and any email address in it is hidden.

Responses are cached in memory: commits for 5 minutes, the overview for 10 minutes, and the other sections for 1 hour. Without a token, GitHub allows 60 requests per hour per IP address, and a new repository uses at least 5. Set `GITHUB_TOKEN` for regular use. A missing repository is remembered for 1 minute.

## Python dependencies

`backend/uv.lock` fixes every version, and `backend/.python-version` fixes the Python version. After changing `pyproject.toml`, run `uv lock` in `backend/`; `uv lock --upgrade` updates all versions. A production build fails if the lockfile is out of date. With [uv](https://docs.astral.sh/uv/) installed, `uv sync --extra dev` sets up the same versions locally.

To change the Python or uv version, update `backend/.python-version`, `render.yaml` and `.github/workflows/ci.yml` together.

## Tests and checks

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

## Continuous integration

`.github/workflows/ci.yml` runs the same checks on every push and pull request, with the locked dependencies, Node.js 24, Python 3.14.11 and uv 0.13.16. It needs no secrets: the tests simulate GitHub and never read `backend/.env`.

Vercel and Render do not wait for these checks by default; see [Deploy only code that passes](deployment.md#deploy-only-code-that-passes).
