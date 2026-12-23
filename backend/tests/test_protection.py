"""Rate limits, client addresses, CORS, headers and settings."""

import logging
from collections.abc import Callable
from typing import Any

import pytest
import uvicorn
from fastapi.testclient import TestClient
from pydantic import ValidationError
from starlette.requests import Request
from uvicorn.middleware.proxy_headers import ProxyHeadersMiddleware

from app import server
from app.config import Settings
from app.errors import GitHubError
from app.main import create_app
from app.rate_limit import RateLimiter
from app.routes import get_github_client
from tests.conftest import FakeGitHub, repository_json

URL = "/api/repos/pallets/flask"
SITE = "https://repolens.example"
PROXY = "10.0.0.7"

production = {"environment": "production", "cors_allowed_origins": SITE}


@pytest.fixture(autouse=True)
def clean_environment(monkeypatch: pytest.MonkeyPatch) -> None:
    for name in Settings.model_fields:
        monkeypatch.delenv(name.upper(), raising=False)


# Rate limit


def test_normal_traffic_is_allowed(github: FakeGitHub, api: TestClient) -> None:
    github.reply(json=repository_json())

    assert {api.get(URL).status_code for _ in range(30)} == {200}


def test_too_many_requests(
    github: FakeGitHub, make_api: Callable[..., TestClient]
) -> None:
    github.reply(json=repository_json())
    api = make_api(settings=Settings(rate_limit_per_minute=3, **production))
    for _ in range(3):
        assert api.get(URL).status_code == 200

    response = api.get(f"{URL}/commits", headers={"origin": SITE})

    assert response.status_code == 429
    body = response.json()
    assert set(body) == {"code", "message", "retry_after"}
    assert body["code"] == "too_many_requests"
    assert 1 <= body["retry_after"] <= 60
    assert response.headers["retry-after"] == str(body["retry_after"])
    # Without this header the site could not read the error.
    assert response.headers["access-control-allow-origin"] == SITE
    assert len(github.requests) == 1
    # Invalid names count too, and the health check never does.
    assert api.get("/api/repos/-/x").status_code == 429
    assert {api.get("/api/health").status_code for _ in range(10)} == {200}


def request_from(peer: str | None, *headers: tuple[str, str]) -> Request:
    return Request(
        {
            "type": "http",
            "client": (peer, 1234) if peer else None,
            "headers": [(name.encode(), value.encode()) for name, value in headers],
        }
    )


def is_limited(limiter: RateLimiter, request: Request) -> bool:
    try:
        limiter.check(request)
    except GitHubError as error:
        assert error.status_code == 429
        return True
    return False


def cloudflare(address: str) -> tuple[str, str]:
    return ("cf-connecting-ip", address)


def test_limit_resets_after_a_minute() -> None:
    now = 0.0
    limiter = RateLimiter(1, 100, timer=lambda: now)
    client = request_from("203.0.113.1")
    assert not is_limited(limiter, client)
    now = 59.0
    assert is_limited(limiter, client)
    assert not is_limited(limiter, request_from("203.0.113.2"))
    now = 60.0
    assert not is_limited(limiter, client)


def seconds_to_wait(limiter: RateLimiter, request: Request) -> int:
    with pytest.raises(GitHubError) as caught:
        limiter.check(request)
    assert (caught.value.status_code, caught.value.code) == (429, "too_many_requests")
    assert caught.value.retry_after is not None
    return caught.value.retry_after


def test_the_minute_is_rolling() -> None:
    now = 0.0
    limiter = RateLimiter(2, 100, timer=lambda: now)
    client = request_from("203.0.113.1")
    for now in (0.0, 50.0):
        limiter.check(client)

    now = 55.0
    assert seconds_to_wait(limiter, client) == 5
    now = 60.0
    limiter.check(client)
    # The request at 50 still counts, so there is no double allowance here.
    assert seconds_to_wait(limiter, client) == 50


def test_hourly_limit_is_rolling() -> None:
    now = 0.0
    limiter = RateLimiter(100, 3, timer=lambda: now)
    client = request_from("203.0.113.1")
    for now in (0.0, 1200.0, 2400.0):
        limiter.check(client)

    now = 3000.0
    assert seconds_to_wait(limiter, client) == 600
    limiter.check(request_from("203.0.113.2"))
    now = 3599.0
    assert seconds_to_wait(limiter, client) == 1
    # Only the first request has expired, so there is room for one more.
    now = 3600.0
    limiter.check(client)
    assert seconds_to_wait(limiter, client) == 1200


def test_steady_use_is_remembered_for_the_whole_hour() -> None:
    now = 0.0
    limiter = RateLimiter(30, 180, timer=lambda: now)
    client = request_from("203.0.113.1")
    allowed = 0
    # One request every 10 seconds for 3 hours: always within the minute limit.
    for step in range(3 * 360):
        now = step * 10.0
        allowed += not is_limited(limiter, client)

    assert allowed == 3 * 180


def test_minute_and_hour_limits_work_together() -> None:
    now = 0.0
    limiter = RateLimiter(30, 180, timer=lambda: now)
    client = request_from("203.0.113.1")
    for minute in range(6):
        now = minute * 60.0
        assert [is_limited(limiter, client) for _ in range(31)] == [False] * 30 + [True]
        # Until the hour is used up, waiting for the next minute is enough.
        if minute < 5:
            assert seconds_to_wait(limiter, client) == 60

    # Both limits are reached: the longer wait is the honest one.
    assert seconds_to_wait(limiter, client) == 3600 - 300
    now = 360.0
    assert seconds_to_wait(limiter, client) == 3600 - 360
    # Refused requests were not counted, so the first 30 return on time.
    now = 3600.0
    assert [is_limited(limiter, client) for _ in range(31)] == [False] * 30 + [True]


def test_cached_and_uncached_requests_count_equally(
    github: FakeGitHub, make_api: Callable[..., TestClient]
) -> None:
    api = make_api(settings=Settings(rate_limit_per_hour=4, **production))
    github.reply(json=repository_json())
    github.reply(404)
    assert api.get(URL).status_code == 200
    assert api.get(URL).status_code == 200
    assert api.get("/api/repos/pallets/missing").status_code == 404
    assert api.get("/api/repos/-/x").status_code == 422

    for path in (URL, "/api/repos/psf/requests"):
        response = api.get(path)
        assert response.status_code == 429
        body = response.json()
        assert set(body) == {"code", "message", "retry_after"}
        assert body["code"] == "too_many_requests"
        assert 3590 <= body["retry_after"] <= 3600
        assert response.headers["retry-after"] == str(body["retry_after"])
    # Refused requests never reach GitHub or use its budget.
    assert len(github.requests) == 2
    assert api.get("/api/health").status_code == 200


def test_remembered_clients_are_bounded() -> None:
    limiter = RateLimiter(1, 100, max_clients=10)
    for number in range(50):
        limiter.check(request_from(f"203.0.113.{number}"))

    assert len(limiter._times) == 10


def test_visitors_behind_render_are_separate() -> None:
    limiter = RateLimiter(1, 100, behind_render=True)
    assert not is_limited(limiter, request_from(PROXY, cloudflare("203.0.113.1")))
    assert not is_limited(limiter, request_from(PROXY, cloudflare("203.0.113.2")))
    assert is_limited(limiter, request_from(PROXY, cloudflare("203.0.113.1")))


@pytest.mark.parametrize("header", ["x-forwarded-for", "x-real-ip", "true-client-ip"])
@pytest.mark.parametrize("behind_render", [True, False])
def test_spoofed_headers_do_not_avoid_the_limit(
    header: str, behind_render: bool
) -> None:
    limiter = RateLimiter(1, 100, behind_render=behind_render)
    real = [cloudflare("203.0.113.1")]
    assert not is_limited(limiter, request_from(PROXY, *real, (header, "1.1.1.1")))
    assert is_limited(limiter, request_from(PROXY, *real, (header, "2.2.2.2")))


@pytest.mark.parametrize(
    ("peer", "behind_render"),
    [
        # Not on Render, nobody has checked the header.
        (PROXY, False),
        # On Render, visitors never connect from a public address directly.
        ("8.8.8.8", True),
    ],
)
def test_cloudflare_header_needs_the_render_proxy(
    peer: str, behind_render: bool
) -> None:
    limiter = RateLimiter(1, 100, behind_render=behind_render)
    assert not is_limited(limiter, request_from(peer, cloudflare("203.0.113.1")))
    assert is_limited(limiter, request_from(peer, cloudflare("203.0.113.2")))


def test_missing_and_malformed_addresses_share_one_limit(
    caplog: pytest.LogCaptureFixture,
) -> None:
    limiter = RateLimiter(1, 100, behind_render=True)
    assert not is_limited(limiter, request_from(PROXY))
    for headers in [
        [cloudflare("")],
        [cloudflare("not-an-ip")],
        [cloudflare("203.0.113.1, 203.0.113.2")],
        [cloudflare("203.0.113.1:80")],
        [cloudflare("fe80::1%a")],
        [cloudflare("1" * 5000)],
        [cloudflare("203.0.113.1"), cloudflare("203.0.113.2")],
    ]:
        assert is_limited(limiter, request_from(PROXY, *headers))
    assert len(caplog.records) == 1
    assert "203.0.113" not in caplog.text


def test_unknown_peers_share_one_limit() -> None:
    limiter = RateLimiter(1, 100)
    assert not is_limited(limiter, request_from(None))
    assert is_limited(limiter, request_from("not-an-ip"))


@pytest.mark.parametrize(
    ("first", "second"),
    [
        ("2001:db8:1:2::1", "2001:db8:1:2:ffff::9"),
        ("::ffff:203.0.113.1", "203.0.113.1"),
        ("2001:DB8:1:2::1", "2001:db8:1:2:0:0:0:1"),
    ],
)
def test_forms_of_one_address_share_one_limit(first: str, second: str) -> None:
    limiter = RateLimiter(1, 100, behind_render=True)
    assert not is_limited(limiter, request_from(PROXY, cloudflare(first)))
    assert is_limited(limiter, request_from(PROXY, cloudflare(second)))


def _always(value: Any) -> Callable[[], Any]:
    return lambda: value


def test_app_uses_the_cloudflare_header_only_on_render() -> None:
    render = Settings(render=True, rate_limit_per_minute=1, **production)
    for settings, expected in [
        (render, [404, 404, 429]),
        (Settings(rate_limit_per_minute=1), [404, 429, 429]),
    ]:
        app = create_app(settings)
        github = FakeGitHub()
        for _ in range(3):
            github.reply(404)
        client = github.client()
        app.dependency_overrides[get_github_client] = _always(client)
        api = TestClient(app, client=(PROXY, 1))
        statuses = [
            api.get(URL, headers=dict([cloudflare(address)])).status_code
            for address in ("203.0.113.1", "203.0.113.2", "203.0.113.1")
        ]
        assert statuses == expected


def test_spoofed_forwarded_chains_share_one_limit() -> None:
    # The form Render delivers: whatever the visitor sent, then the real addresses.
    app = create_app(Settings(render=True, rate_limit_per_minute=2, **production))
    app.dependency_overrides[get_github_client] = _always(FakeGitHub().client())
    api = TestClient(app, client=(PROXY, 1))
    statuses = [
        api.get(
            "/api/repos/-/x",
            headers={
                "x-forwarded-for": f"{fake}, 203.0.113.1, 172.71.0.1, {PROXY}",
                "forwarded": f"for={fake}",
                "cf-connecting-ip": "203.0.113.1",
            },
        ).status_code
        for fake in ("192.0.2.1", "192.0.2.2", "192.0.2.3")
    ]
    assert statuses == [422, 422, 429]


# CORS


@pytest.mark.parametrize(
    ("values", "origin", "is_allowed"),
    [
        ({}, "http://localhost:5173", True),
        ({}, "http://127.0.0.1:5173", True),
        ({}, SITE, False),
        (production, SITE, True),
        (production, "http://repolens.example", False),
        (production, "https://repolens.example.evil.example", False),
        (production, "https://preview.repolens.example", False),
        (production, "http://localhost:5173", False),
        (production, "null", False),
    ],
)
def test_cors(values: dict[str, Any], origin: str, is_allowed: bool) -> None:
    api = TestClient(create_app(Settings(**values)))
    response = api.get("/api/health", headers={"origin": origin})

    allowed = response.headers.get("access-control-allow-origin")
    assert allowed == (origin if is_allowed else None)
    assert "access-control-allow-credentials" not in response.headers
    if is_allowed:
        assert "origin" in response.headers["vary"].lower()


def test_cors_preflight_allows_only_reading() -> None:
    api = TestClient(create_app(Settings(**production)))

    def preflight(method: str) -> int:
        headers = {"origin": SITE, "access-control-request-method": method}
        return api.options(URL, headers=headers).status_code

    assert preflight("GET") == 200
    assert preflight("POST") == 400


# Security headers


@pytest.mark.parametrize("path", ["/api/health", "/api/missing", "/api/repos/-/x"])
def test_security_headers(path: str) -> None:
    headers = TestClient(create_app(Settings(**production))).get(path).headers

    assert headers["x-content-type-options"] == "nosniff"
    assert headers["x-frame-options"] == "DENY"
    assert headers["content-security-policy"] == "frame-ancestors 'none'"
    assert headers["referrer-policy"] == "no-referrer"
    assert "camera=()" in headers["permissions-policy"]
    assert headers["strict-transport-security"] == "max-age=31536000"


def test_no_hsts_in_development(api: TestClient) -> None:
    assert "strict-transport-security" not in api.get("/api/health").headers


def test_unexpected_errors_are_safe_and_readable(
    caplog: pytest.LogCaptureFixture,
) -> None:
    class Broken:
        async def get_json(self, *_args: Any, **_kwargs: Any) -> Any:
            raise RuntimeError("internal detail")

    app = create_app(Settings(**production))
    app.dependency_overrides[get_github_client] = Broken
    response = TestClient(app).get(URL, headers={"origin": SITE})

    assert response.status_code == 500
    assert response.json()["code"] == "internal_error"
    assert "internal detail" not in response.text
    assert response.headers["access-control-allow-origin"] == SITE
    assert response.headers["x-content-type-options"] == "nosniff"
    assert "Unexpected error" in caplog.text


# API documentation

DOCS = ["/docs", "/redoc", "/openapi.json", "/docs/oauth2-redirect"]


@pytest.mark.parametrize("path", DOCS)
def test_docs_are_available_in_development(api: TestClient, path: str) -> None:
    assert api.get(path).status_code == 200


@pytest.mark.parametrize("path", DOCS)
def test_docs_are_disabled_in_production(path: str) -> None:
    api = TestClient(create_app(Settings(**production)))

    assert api.get(path).status_code == 404
    health = api.get("/api/health")
    assert (health.status_code, health.json()) == (200, {"status": "ok"})


# Settings


@pytest.mark.parametrize(
    "origins",
    [
        "",
        "*",
        "https://*.vercel.app",
        "http://repolens.example",
        "https://localhost:5173",
        "https://repolens.example/",
        "https://repolens.example/path",
        "https://Repolens.example",
        "https://user@repolens.example",
        "https://repolens.example:port",
        "repolens.example",
        f"{SITE},*",
    ],
)
def test_unsafe_production_origins_stop_the_app(origins: str) -> None:
    with pytest.raises(ValidationError):
        Settings(environment="production", cors_allowed_origins=origins)


def test_wildcard_is_refused_in_development_too() -> None:
    with pytest.raises(ValidationError):
        Settings(cors_allowed_origins="*")


def test_settings_come_from_the_environment(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setenv("ENVIRONMENT", "production")
    monkeypatch.setenv("CORS_ALLOWED_ORIGINS", f"{SITE}, https://other.example")
    assert Settings().allowed_origins == [SITE, "https://other.example"]
    assert Settings().requests_per_minute == 30
    assert Settings().requests_per_hour == 180

    monkeypatch.setenv("RATE_LIMIT_PER_MINUTE", "12")
    monkeypatch.setenv("RATE_LIMIT_PER_HOUR", "34")
    assert Settings().requests_per_minute == 12
    assert Settings().requests_per_hour == 34


def test_render_requires_production(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setenv("RENDER", "true")
    with pytest.raises(ValidationError, match="ENVIRONMENT=production"):
        Settings()


@pytest.mark.parametrize(
    "values",
    [
        {"rate_limit_per_minute": 0},
        {"rate_limit_per_hour": 0},
        {"rate_limit_per_hour": 10_001},
        {"github_hourly_budget": 4501},
        {"github_max_concurrency": 0},
        {"github_max_response_bytes": 0},
    ],
)
def test_limits_cannot_be_disabled(values: dict[str, int]) -> None:
    with pytest.raises(ValidationError):
        Settings(**values)


def test_invalid_settings_never_print_the_token() -> None:
    with pytest.raises(ValidationError) as caught:
        Settings(environment="production", github_token="example-token")

    assert "example-token" not in str(caught.value)
    assert "example-token" not in repr(caught.value)


# Production server


@pytest.mark.parametrize(("port", "expected"), [("8123", 8123), (None, 10000)])
def test_production_server(
    monkeypatch: pytest.MonkeyPatch, port: str | None, expected: int
) -> None:
    options: dict[str, Any] = {}
    monkeypatch.setattr(uvicorn, "run", lambda _app, **kwargs: options.update(kwargs))
    monkeypatch.delenv("PORT", raising=False)
    if port:
        monkeypatch.setenv("PORT", port)

    server.main()

    assert options["host"] == "0.0.0.0"
    assert options["port"] == expected
    assert options["workers"] == 1
    assert options["proxy_headers"] is False


def test_render_cannot_make_uvicorn_trust_every_proxy(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    # Render sets both of these for every Python service.
    monkeypatch.setenv("FORWARDED_ALLOW_IPS", "*")
    monkeypatch.setenv("WEB_CONCURRENCY", "4")
    options: dict[str, Any] = {}
    monkeypatch.setattr(uvicorn, "run", lambda _app, **kwargs: options.update(kwargs))
    server.main()

    app = create_app(Settings())
    config = uvicorn.Config(app, **options)
    config.load()

    assert config.workers == 1
    assert not isinstance(config.loaded_app, ProxyHeadersMiddleware)


def test_app_logs_do_not_contain_the_token(caplog: pytest.LogCaptureFixture) -> None:
    caplog.set_level(logging.DEBUG)
    with TestClient(create_app(Settings(github_token="example-token"))) as api:
        api.get("/api/health")

    assert "example-token" not in caplog.text
