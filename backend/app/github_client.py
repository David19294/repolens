import asyncio
import json
import logging
import math
import time
from collections.abc import Callable
from typing import Any, NamedTuple

import httpx2
from cachetools import TLRUCache, TTLCache

from app.errors import (
    GitHubError,
    invalid_response,
    repository_not_found,
    statistics_pending,
)

logger = logging.getLogger(__name__)

GITHUB_API_URL = httpx2.URL("https://api.github.com")
TIMEOUT_SECONDS = 8.0
MAX_REDIRECTS = 3
MAX_ATTEMPTS = 2
# One request includes waiting for its turn, retries and redirects.
TOTAL_TIMEOUT_SECONDS = 20.0
# Counts the size of the JSON text; decoded data takes several times as much.
CACHE_MAX_BYTES = 24_000_000
CACHE_ENTRY_MIN_BYTES = 1000
CACHE_TTL_SECONDS = 600
NOT_FOUND_CACHE_SIZE = 1000
NOT_FOUND_TTL_SECONDS = 60
# GitHub's guidance when a rate-limit response doesn't say how long to wait.
DEFAULT_RETRY_AFTER_SECONDS = 60

BUDGET_WINDOW_SECONDS = 3600
# GitHub's hourly limits are 5,000 with a token and 60 without; 10% is reserved.
BUDGET_WITH_TOKEN = 4500
BUDGET_WITHOUT_TOKEN = 54


class CacheEntry(NamedTuple):
    value: Any
    ttl: float
    size: int


class Reply(NamedTuple):
    status: int
    headers: httpx2.Headers
    body: bytes

    @property
    def message(self) -> str:
        return self.body.decode(errors="replace").lower()


class GitHubClient:
    """Fetches JSON from the GitHub API with caching, limits and consistent errors.

    The cache, budget and rate-limit state are held in memory, per process.
    """

    def __init__(
        self,
        token: str | None = None,
        transport: httpx2.AsyncBaseTransport | None = None,
        retry_delay: float = 0.5,
        timer: Callable[[], float] = time.monotonic,
        hourly_budget: int | None = None,
        max_concurrency: int = 10,
        max_response_bytes: int = 2_000_000,
        total_timeout: float = TOTAL_TIMEOUT_SECONDS,
    ) -> None:
        headers = {
            "Accept": "application/vnd.github+json",
            "X-GitHub-Api-Version": "2026-03-10",
        }
        if token:
            headers["Authorization"] = f"Bearer {token}"
        self._http = httpx2.AsyncClient(
            headers=headers,
            timeout=TIMEOUT_SECONDS,
            transport=transport,
            follow_redirects=False,
        )
        self._retry_delay = retry_delay
        self._timer = timer
        self._max_response_bytes = max_response_bytes
        self._total_timeout = total_timeout
        self._slots = asyncio.Semaphore(max_concurrency)

        self._blocked_until = 0.0
        self._budget = hourly_budget or (
            BUDGET_WITH_TOKEN if token else BUDGET_WITHOUT_TOKEN
        )
        self._budget_used = 0
        self._budget_resets_at = 0.0
        self._budget_blocked_until = 0.0

        self._cache: TLRUCache[str, CacheEntry] = TLRUCache(
            CACHE_MAX_BYTES,
            ttu=_expires_at,
            timer=timer,
            getsizeof=lambda entry: entry.size,
        )
        # Separate, so that made-up names cannot push out real repositories.
        self._not_found: TTLCache[str, bool] = TTLCache(
            NOT_FOUND_CACHE_SIZE, ttl=NOT_FOUND_TTL_SECONDS, timer=timer
        )
        self._in_flight: dict[str, asyncio.Task[Any]] = {}

    async def close(self) -> None:
        for task in list(self._in_flight.values()):
            task.cancel()
        await self._http.aclose()

    async def get_json(self, path: str, ttl: float = CACHE_TTL_SECONDS) -> Any:
        """Return the JSON at an API path such as ``/repos/owner/name``.

        The result is None when GitHub responds with 204 No Content.
        Callers must only build paths from validated values.
        """
        # GitHub treats owner and repository names as case-insensitive.
        key = path.lower()
        cached = self._cache.get(key)
        if cached is not None:
            return cached.value
        if key in self._not_found:
            raise repository_not_found()

        task = self._in_flight.get(key)
        if task is None:
            task = asyncio.create_task(self._load(key, path, ttl))
            self._in_flight[key] = task
            task.add_done_callback(lambda done: self._finish(key, done))
        # The request is shared, so one caller leaving must not cancel it.
        return await asyncio.shield(task)

    def _finish(self, key: str, task: asyncio.Task[Any]) -> None:
        if self._in_flight.get(key) is task:
            del self._in_flight[key]
        # Marks the error as seen, in case every caller has left.
        if not task.cancelled():
            task.exception()

    async def _load(self, key: str, path: str, ttl: float) -> Any:
        try:
            async with asyncio.timeout(self._total_timeout):
                data, size = await self._fetch(path)
        except TimeoutError as error:
            raise _timed_out() from error
        except GitHubError as error:
            if error.status_code == 404:
                self._not_found[key] = True
            raise
        size = max(size, CACHE_ENTRY_MIN_BYTES)
        if size <= CACHE_MAX_BYTES:
            self._cache[key] = CacheEntry(data, ttl, size)
        return data

    async def _fetch(self, path: str) -> tuple[Any, int]:
        url = GITHUB_API_URL.join(path)
        for _ in range(MAX_REDIRECTS + 1):
            reply = await self._send(url)
            if reply.status not in {301, 302, 307, 308}:
                self._raise_for_status(reply)
                if reply.status == 204:
                    return None, 0
                try:
                    return json.loads(reply.body), len(reply.body)
                except ValueError as error:
                    raise invalid_response() from error
            url = _redirect_target(url, reply.headers.get("location"))
        logger.warning("Too many GitHub redirects for %s", path)
        raise invalid_response()

    async def _send(self, url: httpx2.URL) -> Reply:
        """Send a request, retrying once on timeouts and server errors."""
        attempt = 1
        while True:
            failure: GitHubError
            try:
                async with self._slots:
                    # Checked after waiting for a turn, when it may have changed.
                    self._spend_budget()
                    reply = await self._read(url)
            except httpx2.TimeoutException:
                failure = _timed_out()
            except httpx2.TransportError:
                failure = GitHubError(
                    502, "github_unreachable", "Could not connect to GitHub."
                )
            else:
                self._follow_quota(reply.headers)
                if reply.status < 500:
                    return reply
                failure = GitHubError(
                    502, "github_unavailable", "GitHub is having problems right now."
                )

            if attempt == MAX_ATTEMPTS:
                logger.warning("GitHub request failed: %s", failure.code)
                raise failure
            attempt += 1
            await asyncio.sleep(self._retry_delay)

    async def _read(self, url: httpx2.URL) -> Reply:
        """Read a response, giving up as soon as it is too large."""
        async with self._http.stream("GET", url) as response:
            body = bytearray()
            declared = response.headers.get("content-length", "")
            is_too_large = (
                declared.isdecimal() and int(declared) > self._max_response_bytes
            )
            if not is_too_large:
                # Counts decompressed bytes, which the header does not include.
                async for chunk in response.aiter_bytes():
                    body += chunk
                    if len(body) > self._max_response_bytes:
                        is_too_large = True
                        break
            if is_too_large:
                logger.warning("GitHub response exceeded the size limit")
                raise GitHubError(
                    502, "response_too_large", "GitHub returned too much data."
                )
            return Reply(response.status_code, response.headers, bytes(body))

    def _spend_budget(self) -> None:
        """Count a request to GitHub, or raise if none may be sent now."""
        now = self._timer()
        # Continuing to call GitHub while limited can extend the limit.
        if now < self._blocked_until:
            raise _rate_limited(math.ceil(self._blocked_until - now))
        if now < self._budget_blocked_until:
            raise _budget_exhausted(math.ceil(self._budget_blocked_until - now))
        if now >= self._budget_resets_at:
            self._budget_used = 0
            self._budget_resets_at = now + BUDGET_WINDOW_SECONDS
        if self._budget_used >= self._budget:
            raise _budget_exhausted(math.ceil(self._budget_resets_at - now))
        self._budget_used += 1

    def _follow_quota(self, headers: httpx2.Headers) -> None:
        """Pause when GitHub's own count reaches the budget.

        That count survives restarts and includes other uses of the same token.
        """
        if headers.get("x-ratelimit-resource", "core") != "core":
            return
        try:
            limit = int(headers["x-ratelimit-limit"])
            remaining = int(headers["x-ratelimit-remaining"])
            reset = int(headers["x-ratelimit-reset"])
        except (KeyError, ValueError):
            return
        if remaining <= 0 or limit - remaining >= self._budget:
            wait = min(max(1.0, reset - time.time()), BUDGET_WINDOW_SECONDS)
            self._budget_blocked_until = self._timer() + wait

    def _raise_for_status(self, reply: Reply) -> None:
        status = reply.status
        if status in {200, 204}:
            return
        if status == 202:
            raise statistics_pending()
        if _is_rate_limited(reply):
            retry_after = _retry_after(reply.headers)
            self._blocked_until = self._timer() + retry_after
            raise _rate_limited(retry_after)
        if status == 404:
            raise repository_not_found()
        if status == 409:
            raise GitHubError(409, "repository_empty", "This repository is empty.")
        if status == 403 and "too large" in reply.message:
            raise GitHubError(
                403,
                "repository_too_large",
                "This repository is too large for GitHub to provide this data.",
            )
        if status in {403, 451}:
            raise GitHubError(
                403,
                "repository_unavailable",
                "GitHub has restricted access to this repository.",
            )
        if status == 401:
            logger.error("GitHub rejected the configured GITHUB_TOKEN")
            raise GitHubError(
                502, "github_auth_failed", "The server could not sign in to GitHub."
            )
        logger.warning("Unexpected GitHub status: %s", status)
        raise invalid_response()


def _expires_at(_key: str, entry: CacheEntry, now: float) -> float:
    return now + entry.ttl


def _redirect_target(url: httpx2.URL, location: str | None) -> httpx2.URL:
    """Resolve a redirect, refusing to leave the GitHub API."""
    if not location:
        raise invalid_response()
    try:
        target = url.join(location)
    except httpx2.InvalidURL as error:
        raise invalid_response() from error
    if (target.scheme, target.netloc) != (GITHUB_API_URL.scheme, GITHUB_API_URL.netloc):
        logger.warning("Blocked a GitHub redirect to another host")
        raise invalid_response()
    return target


def _is_rate_limited(reply: Reply) -> bool:
    if reply.status == 429:
        return True
    return reply.status == 403 and (
        reply.headers.get("x-ratelimit-remaining") == "0"
        or "retry-after" in reply.headers
        or "rate limit" in reply.message
    )


def _retry_after(headers: httpx2.Headers) -> int:
    try:
        if "retry-after" in headers:
            return max(1, int(headers["retry-after"]))
        if headers.get("x-ratelimit-remaining") == "0":
            reset = int(headers["x-ratelimit-reset"])
            return max(1, math.ceil(reset - time.time()))
    except (KeyError, ValueError):
        pass
    return DEFAULT_RETRY_AFTER_SECONDS


def _rate_limited(retry_after: int) -> GitHubError:
    return GitHubError(
        429, "rate_limited", "GitHub's request limit has been reached.", retry_after
    )


def _budget_exhausted(retry_after: int) -> GitHubError:
    return GitHubError(
        429,
        "github_budget_exhausted",
        "RepoLens has used its GitHub requests for now.",
        retry_after,
    )


def _timed_out() -> GitHubError:
    return GitHubError(504, "github_timeout", "GitHub took too long to respond.")
