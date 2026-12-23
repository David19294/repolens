"""Budget, concurrency, shared requests, response size and cache limits."""

import asyncio
import gzip
import time
from collections.abc import Awaitable, Callable
from typing import Any

import httpx2
import pytest

from app import github_client
from app.errors import GitHubError
from app.github_client import (
    BUDGET_WINDOW_SECONDS,
    BUDGET_WITH_TOKEN,
    BUDGET_WITHOUT_TOKEN,
    GitHubClient,
)

Handler = Callable[[httpx2.Request], Awaitable[httpx2.Response]]


def quota(used: int, limit: int = 5000, **extra: str) -> dict[str, str]:
    return {
        "x-ratelimit-limit": str(limit),
        "x-ratelimit-remaining": str(limit - used),
        "x-ratelimit-reset": str(int(time.time()) + 600),
        **extra,
    }


class SlowGitHub:
    """Holds every request until it is released, to control overlap."""

    def __init__(self, reply: httpx2.Response | Exception | None = None) -> None:
        self.reply = reply or httpx2.Response(200, json={"ok": True})
        self.count = self.active = self.peak = 0
        self.release = asyncio.Event()

    async def __call__(self, _request: httpx2.Request) -> httpx2.Response:
        self.count += 1
        self.active += 1
        self.peak = max(self.peak, self.active)
        try:
            await self.release.wait()
        finally:
            self.active -= 1
        if isinstance(self.reply, Exception):
            raise self.reply
        return self.reply


def make(handler: Any, **options: Any) -> GitHubClient:
    transport = httpx2.MockTransport(handler)
    return GitHubClient(transport=transport, retry_delay=0, **options)


async def settle() -> None:
    for _ in range(20):
        await asyncio.sleep(0)


async def error_of(client: GitHubClient, path: str) -> GitHubError:
    with pytest.raises(GitHubError) as caught:
        await client.get_json(path)
    return caught.value


# Budget


def test_budget_stops_requests_until_the_hour_ends() -> None:
    now = 1000.0
    paths: list[str] = []

    def reply(request: httpx2.Request) -> httpx2.Response:
        paths.append(request.url.path)
        return httpx2.Response(200, json={})

    async def run() -> None:
        nonlocal now
        client = make(reply, hourly_budget=2, timer=lambda: now)
        await client.get_json("/a")
        await client.get_json("/b")

        now += 60
        error = await error_of(client, "/c")
        assert (error.status_code, error.code) == (429, "github_budget_exhausted")
        assert error.retry_after == BUDGET_WINDOW_SECONDS - 60
        # Cached data stays available and costs nothing.
        await client.get_json("/a")
        assert paths == ["/a", "/b"]

        now += BUDGET_WINDOW_SECONDS
        await client.get_json("/c")

    asyncio.run(run())


def test_retries_and_redirects_use_the_budget() -> None:
    replies = [
        httpx2.Response(503),
        httpx2.Response(301, headers={"location": "/moved"}),
    ]
    client = make(lambda _request: replies.pop(0), hourly_budget=2)

    error = asyncio.run(error_of(client, "/a"))
    assert error.code == "github_budget_exhausted"
    assert replies == []


def test_default_budgets_keep_a_reserve() -> None:
    assert GitHubClient(token="x")._budget == BUDGET_WITH_TOKEN <= 4500
    assert GitHubClient()._budget == BUDGET_WITHOUT_TOKEN < 60


@pytest.mark.parametrize(
    ("headers", "is_paused"),
    [
        (quota(4499), False),
        (quota(4500), True),
        (quota(5000), True),
        (quota(60, limit=60), True),
        (quota(4500, **{"x-ratelimit-resource": "search"}), False),
        ({**quota(4500), "x-ratelimit-remaining": "many"}, False),
        ({}, False),
    ],
)
def test_github_quota_headers_are_respected(
    headers: dict[str, str], is_paused: bool
) -> None:
    async def run() -> None:
        client = make(
            lambda _request: httpx2.Response(200, json={}, headers=headers),
            hourly_budget=4500,
        )
        await client.get_json("/a")
        if not is_paused:
            await client.get_json("/b")
            return
        error = await error_of(client, "/b")
        assert error.code == "github_budget_exhausted"
        assert error.retry_after is not None
        assert 590 <= error.retry_after <= 600

    asyncio.run(run())


# Shared requests and concurrency


def test_identical_requests_are_shared() -> None:
    async def run() -> None:
        github = SlowGitHub()
        client = make(github)
        calls = [
            asyncio.create_task(client.get_json(path)) for path in ["/a", "/A"] * 25
        ]
        await settle()
        assert len(client._in_flight) == 1
        github.release.set()

        assert await asyncio.gather(*calls) == [{"ok": True}] * 50
        assert github.count == 1
        assert client._in_flight == {}

    asyncio.run(run())


@pytest.mark.parametrize(
    ("reply", "code"),
    [
        (httpx2.Response(404), "repository_not_found"),
        (httpx2.Response(200, text="<html>"), "github_invalid_response"),
        (httpx2.ConnectError("down"), "github_unreachable"),
    ],
)
def test_shared_errors_clean_up(reply: httpx2.Response | Exception, code: str) -> None:
    async def run() -> None:
        github = SlowGitHub(reply)
        client = make(github)
        calls = [asyncio.create_task(client.get_json("/a")) for _ in range(5)]
        await settle()
        github.release.set()
        results = await asyncio.gather(*calls, return_exceptions=True)

        assert {getattr(result, "code", None) for result in results} == {code}
        assert client._in_flight == {}

    asyncio.run(run())


def test_unexpected_errors_clean_up() -> None:
    def broken(_request: httpx2.Request) -> httpx2.Response:
        raise RuntimeError("bug")

    async def run() -> None:
        client = make(broken)
        with pytest.raises(RuntimeError):
            await client.get_json("/a")
        assert client._in_flight == {}

    asyncio.run(run())


def test_one_caller_leaving_does_not_affect_the_others() -> None:
    async def run() -> None:
        github = SlowGitHub()
        client = make(github)
        first, second = (asyncio.create_task(client.get_json("/a")) for _ in range(2))
        await settle()
        first.cancel()
        await settle()
        assert first.cancelled()

        github.release.set()
        assert await second == {"ok": True}
        assert github.count == 1
        assert client._in_flight == {}

    asyncio.run(run())


def test_closing_cancels_requests() -> None:
    async def run() -> None:
        client = make(SlowGitHub())
        call = asyncio.create_task(client.get_json("/a"))
        await settle()
        await client.close()
        with pytest.raises(asyncio.CancelledError):
            await call
        assert client._in_flight == {}

    asyncio.run(run())


def test_concurrent_requests_are_limited() -> None:
    async def run() -> None:
        github = SlowGitHub()
        client = make(github, max_concurrency=3, hourly_budget=100)
        calls = [asyncio.create_task(client.get_json(f"/{n}")) for n in range(20)]
        await settle()
        assert github.count == 3
        github.release.set()
        await asyncio.gather(*calls)

        assert (github.count, github.peak) == (20, 3)

    asyncio.run(run())


def test_waiting_has_a_total_limit() -> None:
    async def run() -> None:
        github = SlowGitHub()
        client = make(github, max_concurrency=1, total_timeout=0.05)
        errors = await asyncio.gather(error_of(client, "/a"), error_of(client, "/b"))

        assert {error.code for error in errors} == {"github_timeout"}
        assert github.count == 1
        assert client._in_flight == {}
        # The place in the queue was given back.
        github.release.set()
        assert await client.get_json("/c") == {"ok": True}

    asyncio.run(run())


# Response size and cache


async def chunks(data: bytes, sent: list[int]) -> Any:
    for start in range(0, len(data), 100):
        sent.append(start)
        yield data[start : start + 100]


@pytest.mark.parametrize("kind", ["declared", "streamed", "compressed"])
def test_oversized_responses_are_rejected(kind: str) -> None:
    data = b'"' + b"x" * 50_000 + b'"'
    sent: list[int] = []
    requests = 0

    def reply(_request: httpx2.Request) -> httpx2.Response:
        nonlocal requests
        requests += 1
        if kind == "declared":
            return httpx2.Response(
                200, headers={"content-length": "50002"}, content=chunks(data, sent)
            )
        if kind == "streamed":
            return httpx2.Response(200, content=chunks(data, sent))
        return httpx2.Response(
            200, headers={"content-encoding": "gzip"}, content=gzip.compress(data)
        )

    async def run() -> None:
        client = make(reply, max_response_bytes=1000)
        error = await error_of(client, "/a")
        assert (error.status_code, error.code) == (502, "response_too_large")
        assert len(client._cache) == 0
        assert client._in_flight == {}

    asyncio.run(run())
    # It stops early and does not try again.
    assert requests == 1
    assert len(sent) <= 12


def test_response_at_the_size_limit_is_accepted() -> None:
    body = b'"' + b"x" * 998 + b'"'
    client = make(
        lambda _request: httpx2.Response(200, content=body), max_response_bytes=1000
    )
    assert asyncio.run(client.get_json("/a")) == "x" * 998


def test_missing_names_do_not_push_out_real_data() -> None:
    def reply(request: httpx2.Request) -> httpx2.Response:
        if request.url.path == "/real":
            return httpx2.Response(200, json={"ok": True})
        return httpx2.Response(404)

    async def run() -> None:
        client = make(reply, hourly_budget=4500)
        await client.get_json("/real")
        for number in range(github_client.NOT_FOUND_CACHE_SIZE + 200):
            await error_of(client, f"/missing{number}")

        assert len(client._not_found) == github_client.NOT_FOUND_CACHE_SIZE
        used = client._budget_used
        assert await client.get_json("/real") == {"ok": True}
        assert client._budget_used == used

    asyncio.run(run())


def test_cache_is_limited_by_size(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setattr(github_client, "CACHE_MAX_BYTES", 5000)
    client = make(
        lambda request: httpx2.Response(
            200, json="x" * (6000 if request.url.path == "/huge" else 1500)
        )
    )

    async def run() -> None:
        for number in range(10):
            await client.get_json(f"/{number}")
        assert len(client._cache) == 3
        assert client._cache.currsize <= 5000
        # Larger than the whole cache: returned, but not kept.
        assert len(await client.get_json("/huge")) == 6000
        assert "/huge" not in client._cache

    asyncio.run(run())
