# RepoLens

An analytics dashboard for public GitHub repositories. Enter `owner/repository` or a GitHub URL, and RepoLens shows how active the project is, what it is written in and who works on it. No sign-in needed.

**[Open the live demo](https://repolens-kappa-nine.vercel.app)**, or go straight to an example: [pallets/flask](https://repolens-kappa-nine.vercel.app/pallets/flask).

> The API runs on a free Render service that stops when idle, so the first visit can take about a minute to load.

![RepoLens dashboard](docs/screenshot.png)

## Features

- **Overview:** stars, forks, watchers, open issues and pull requests, license, topics and dates
- **Commit activity:** a year of commits by week, with the average and the busiest week
- **Languages:** the share of code in each language
- **Recent commits and top contributors,** linked to GitHub
- **Shareable addresses** such as `/pallets/flask`, which follow renamed repositories
- **Spanish and English,** with numbers and dates in each language's format
- **Accessible and responsive:** keyboard support, a table for the activity chart, and layouts from phone to desktop
- **Clear waiting and failure states:** each section loads and fails on its own, and a notice explains when the server is waking up

## Stack

- **Frontend:** React, TypeScript, Vite, Tailwind CSS, React Router, TanStack Query, Recharts
- **Backend:** Python, FastAPI, Pydantic, HTTPX
- **Quality:** Vitest, Testing Library, ESLint, pytest, Ruff, GitHub Actions
- **Hosting:** Vercel (frontend) and Render (backend)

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

## Quick start

You need Node.js 24.15+ (24.x) and Python 3.14.11; see [all supported versions](docs/development.md#prerequisites); see [all supported versions](docs/development.md#prerequisites). The commands use PowerShell and start from the repository root. No configuration is required.

**Backend**

```powershell
cd backend
uv sync --locked --extra dev
uv run --no-sync python -m uvicorn app.main:app --reload
```

**Frontend,** in a second terminal:

```powershell
cd frontend
npm ci
npm run dev
```

Open http://localhost:5173. The [development guide](docs/development.md) covers macOS and Linux, exact package versions with uv, environment variables and tests.

## API

| Endpoint                                        | Description                             |
| ----------------------------------------------- | --------------------------------------- |
| `GET /api/health`                               | Health check                            |
| `GET /api/repos/{owner}/{repo}`                 | Repository overview                     |
| `GET /api/repos/{owner}/{repo}/languages`       | Languages by share of code              |
| `GET /api/repos/{owner}/{repo}/commits`         | Latest 20 commits on the default branch |
| `GET /api/repos/{owner}/{repo}/commit-activity` | Weekly commit counts for the last year  |
| `GET /api/repos/{owner}/{repo}/contributors`    | Up to 20 top contributors               |

See [API behavior](docs/development.md#api-behavior) for errors, caching and pending statistics.

## Security

- **The GitHub token stays on the server.** It never reaches the browser, the logs or an error message.
- **Only public data.** Private repositories are reported as not found, and email addresses are removed from commits.
- **Requests go only to GitHub's API,** with strictly checked names.
- **The browser is restricted** by a Content Security Policy, an exact list of allowed origins (CORS) and other security headers.
- **Use is limited** per visitor and in total.

[Security](docs/security.md) explains the details, the known limitations and how to verify a deployment.

## Documentation

- [Development](docs/development.md): setup, environment variables, API behavior, dependencies, tests and CI
- [Deployment](docs/deployment.md): Render and Vercel
- [Security](docs/security.md): limits, visitor identification, CORS, token handling and production checks

## License

[MIT](LICENSE)
