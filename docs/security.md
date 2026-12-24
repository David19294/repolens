# Security

[Back to the README](../README.md)

- [Overview](#overview)
- [Token handling](#token-handling)
- [CORS](#cors)
- [Limits](#limits)
- [How visitors are told apart](#how-visitors-are-told-apart)
- [Production verification](#production-verification)

## Overview

- **The GitHub token stays on the server.** It never reaches the browser, the logs or an error message.
- **Only public data.** Private repositories are reported as not found, even if the token could read them. Email addresses are removed from commits.
- **Requests go only to GitHub's API.** Names are strictly checked, and redirects to other hosts are refused.
- **Links are checked.** GitHub's own links and images must use HTTPS, and a project's website must be an `http` or `https` address.
- **The browser is restricted** by a Content Security Policy, an exact list of allowed origins (CORS) and other security headers.
- **Use is limited** per visitor and in total; see [Limits](#limits). The limits are in memory and reset on restart. They protect the token and the service, but many addresses working together could still use up the hourly budget.

## Token handling

- In production, use a fine-grained token with read-only access to public repositories and no other permissions.
- Use a separate token from the one on your computer, and note when it expires.
- Secrets belong only in Render's environment variables. Everything named `VITE_*` is public.
- Never commit `.env` files.

## CORS

`CORS_ALLOWED_ORIGINS` lists the exact sites that may call the API. In production, wildcards, HTTP and local addresses stop the API from starting. Vercel's preview deployments have other addresses, so the API refuses them unless you add their exact origins.

See [Environment variables on Render](deployment.md#environment-variables-on-render) for the format.

## Limits

| Limit | Default |
|---|---|
| Requests in any 60 seconds from one address | 30 in production, 120 in development |
| Requests in any 60 minutes from one address | 180 in production, 720 in development |
| Requests to GitHub per hour | 4,500 with a token, 54 without; about 10% of GitHub's limit stays unused |
| Requests to GitHub at the same time | 10 |
| Size of one GitHub response | 2 MB |
| Total time for one GitHub request, including retries | 20 seconds |

Opening a repository takes 5 API requests, or more while GitHub computes its statistics. So 180 requests are about 36 repositories an hour. Every request counts, whether or not its answer is cached; refused requests do not. `/api/health` is not limited.

Going over a limit returns `429` with `Retry-After` and one of these codes:

| Code | Limit |
|---|---|
| `too_many_requests` | One visitor |
| `github_budget_exhausted` | RepoLens's own hourly budget |
| `rate_limited` | GitHub's limit |

The cache and all counters are in the memory of **one process**. They start empty after every restart, and a second instance or worker would have its own, so run exactly one. GitHub's own count of used requests is also checked, which keeps the hourly budget correct after a restart.

Some limits can be changed with [environment variables](development.md#environment-variables).

## How visitors are told apart

The limits use the `CF-Connecting-IP` header, which Cloudflare sets in front of Render. [Render recommends it](https://render.com/articles/host-pocketbase-on-render) for public services. `X-Forwarded-For` is ignored: it keeps whatever a visitor put in it, and [reading it safely](https://render.com/articles/how-to-proxy-analytics-through-your-own-domain) needs a verified list of Render's proxies, which Render does not publish. For the same reason, do not start uvicorn with `--proxy-headers` or `--forwarded-allow-ips`.

A request without a usable header shares one limit with all others like it. That is safe, but strict.

Render sets the `RENDER` variable itself. Do not set it anywhere else: it makes the API trust the visitor address reported by Render's proxy.

## Production verification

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
