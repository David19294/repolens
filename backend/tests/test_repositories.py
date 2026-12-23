import time
from collections.abc import Callable
from typing import Any

import httpx2
import pytest
from fastapi.testclient import TestClient

from app.github_client import CACHE_TTL_SECONDS, NOT_FOUND_TTL_SECONDS, GitHubClient
from app.main import app
from app.schemas import validate_owner, validate_repo
from tests.conftest import FakeGitHub, repository_json

URL = "/api/repos/pallets/flask"
GITHUB_URL = "https://api.github.com/repos/pallets/flask"


def assert_error(response: httpx2.Response, status: int, code: str) -> dict[str, Any]:
    assert response.status_code == status
    body = response.json()
    assert set(body) == {"code", "message", "retry_after"}
    assert body["code"] == code
    return body


# Overview


def test_overview_maps_github_fields(github: FakeGitHub, api: TestClient) -> None:
    github.reply(json=repository_json())

    response = api.get(URL)

    assert response.status_code == 200
    assert response.json() == {
        "name": "flask",
        "full_name": "pallets/flask",
        "owner": {
            "login": "pallets",
            "avatar_url": "https://avatars.githubusercontent.com/u/16748505?v=4",
            "url": "https://github.com/pallets",
        },
        "url": "https://github.com/pallets/flask",
        "description": "The Python micro framework.",
        "homepage": "https://flask.palletsprojects.com",
        "stars": 73648,
        "forks": 17394,
        "watchers": 2196,
        "open_issues_and_prs": 4,
        "primary_language": "Python",
        "license": 'BSD 3-Clause "New" or "Revised" License',
        "topics": ["python", "wsgi"],
        "default_branch": "main",
        "is_fork": False,
        "is_archived": False,
        "is_empty": False,
        "created_at": "2010-04-06T11:11:59Z",
        "pushed_at": "2026-10-30T15:05:22Z",
    }
    assert github.urls == [GITHUB_URL]


def test_overview_accepts_missing_metadata(github: FakeGitHub, api: TestClient) -> None:
    github.reply(
        json=repository_json(
            description=None, homepage=None, language=None, license=None, topics=[]
        )
    )

    body = api.get(URL).json()

    assert body["description"] is None
    assert body["license"] is None


@pytest.mark.parametrize(
    "homepage", ["", "javascript:alert(1)", "example.com", "http://", "http://[bad"]
)
def test_unsafe_homepages_are_dropped(
    github: FakeGitHub, api: TestClient, homepage: str
) -> None:
    github.reply(json=repository_json(homepage=homepage))

    assert api.get(URL).json()["homepage"] is None


@pytest.mark.parametrize(
    "url",
    [
        "",
        "javascript:alert(1)",
        "http://github.com/a",
        "//github.com/a",
        "https://[bad",
    ],
)
def test_unsafe_github_links_are_refused(
    github: FakeGitHub, api: TestClient, url: str
) -> None:
    github.reply(json=repository_json(html_url=url))

    assert_error(api.get(URL), 502, "github_invalid_response")


def test_private_repositories_are_hidden(github: FakeGitHub, api: TestClient) -> None:
    github.reply(json=repository_json(private=True))

    assert_error(api.get(URL), 404, "repository_not_found")


# Empty repositories


def test_empty_repository(github: FakeGitHub, api: TestClient) -> None:
    github.reply(json=repository_json(size=0))
    github.reply(409, json={"message": "Git Repository is empty."})

    response = api.get(URL)

    assert response.status_code == 200
    assert response.json()["is_empty"] is True
    assert github.urls[1] == f"{GITHUB_URL}/commits?per_page=1"


def test_size_zero_with_commits_is_not_empty(
    github: FakeGitHub, api: TestClient
) -> None:
    github.reply(json=repository_json(size=0))
    github.reply(json=[{"sha": "abc"}])

    assert api.get(URL).json()["is_empty"] is False


# Validation


@pytest.mark.parametrize("value", ["pallets", "a", "a-b", "A1", "a" * 39])
def test_valid_owners(value: str) -> None:
    assert validate_owner(value) == value


@pytest.mark.parametrize(
    "value", ["", "-a", "a" * 40, "a.b", "a/b", "a b", "é", "a\n", "a@evil.com", ".."]
)
def test_invalid_owners(value: str) -> None:
    with pytest.raises(ValueError):
        validate_owner(value)


@pytest.mark.parametrize("value", ["flask", ".github", "a_b-c.d", "...", "a" * 100])
def test_valid_repos(value: str) -> None:
    assert validate_repo(value) == value


@pytest.mark.parametrize(
    "value", ["", ".", "..", "a" * 101, "a/b", "a?b", "a#b", "a%2e", "é", "a\n"]
)
def test_invalid_repos(value: str) -> None:
    with pytest.raises(ValueError):
        validate_repo(value)


@pytest.mark.parametrize(
    "path", ["-bad/flask", "pallets/fl%20ask", "pallets/a%3Fb", "a%40evil.com/flask"]
)
def test_invalid_input_never_reaches_github(
    github: FakeGitHub, api: TestClient, path: str
) -> None:
    assert_error(api.get(f"/api/repos/{path}"), 422, "invalid_repository")
    assert github.requests == []


# Redirects


def test_renamed_repository_is_followed(github: FakeGitHub, api: TestClient) -> None:
    target = "https://api.github.com/repositories/596892"
    github.reply(301, headers={"location": target})
    github.reply(json=repository_json())

    response = api.get("/api/repos/mitsuhiko/flask")

    assert response.json()["full_name"] == "pallets/flask"
    assert github.urls[1] == target


@pytest.mark.parametrize(
    "location",
    [
        "https://evil.example/repos/a/b",
        "//evil.example/a",
        "http://api.github.com/repositories/1",
        "https://api.github.com:8443/repositories/1",
        "https://api.github.com@evil.example/",
    ],
)
def test_redirects_cannot_leave_github(
    github: FakeGitHub, make_api: Callable[..., TestClient], location: str
) -> None:
    github.reply(301, headers={"location": location})

    response = make_api(token="secret").get(URL)

    assert_error(response, 502, "github_invalid_response")
    assert github.urls == [GITHUB_URL]


def test_redirect_loops_stop(github: FakeGitHub, api: TestClient) -> None:
    for _ in range(4):
        github.reply(301, headers={"location": GITHUB_URL})

    assert_error(api.get(URL), 502, "github_invalid_response")
    assert len(github.requests) == 4


# GitHub errors


def test_missing_repository_is_cached_briefly(
    github: FakeGitHub, api: TestClient
) -> None:
    github.reply(404, json={"message": "Not Found"})
    assert_error(api.get(URL), 404, "repository_not_found")
    assert_error(api.get(URL), 404, "repository_not_found")
    assert len(github.requests) == 1

    github.now += NOT_FOUND_TTL_SECONDS + 1
    github.reply(json=repository_json())
    assert api.get(URL).status_code == 200


def test_primary_rate_limit_pauses_requests(
    github: FakeGitHub, api: TestClient
) -> None:
    reset = str(int(time.time()) + 120)
    github.reply(
        403, headers={"x-ratelimit-remaining": "0", "x-ratelimit-reset": reset}
    )

    response = api.get(URL)
    body = assert_error(response, 429, "rate_limited")
    assert 110 <= body["retry_after"] <= 120
    assert response.headers["retry-after"] == str(body["retry_after"])

    # Another repository must not reach GitHub until the limit resets.
    assert_error(api.get("/api/repos/psf/requests"), 429, "rate_limited")
    assert len(github.requests) == 1

    github.now += 121
    github.reply(json=repository_json())
    assert api.get(URL).status_code == 200


def test_cached_repositories_work_while_rate_limited(
    github: FakeGitHub, api: TestClient
) -> None:
    github.reply(json=repository_json())
    github.reply(429, headers={"retry-after": "30"})
    api.get(URL)
    api.get("/api/repos/psf/requests")

    assert api.get(URL).status_code == 200


@pytest.mark.parametrize(
    ("status", "headers", "message", "expected"),
    [
        (429, {"retry-after": "30"}, "Slow down", 30),
        (403, {"retry-after": "45"}, "Slow down", 45),
        (403, {}, "You have exceeded a secondary rate limit.", 60),
        (429, {"retry-after": "soon"}, "Slow down", 60),
    ],
)
def test_other_rate_limits(
    github: FakeGitHub,
    api: TestClient,
    status: int,
    headers: dict[str, str],
    message: str,
    expected: int,
) -> None:
    github.reply(status, json={"message": message}, headers=headers)

    body = assert_error(api.get(URL), 429, "rate_limited")
    assert body["retry_after"] == expected


@pytest.mark.parametrize("status", [403, 451])
def test_blocked_repository(github: FakeGitHub, api: TestClient, status: int) -> None:
    github.reply(status, json={"message": "Repository access blocked"})

    assert_error(api.get(URL), 403, "repository_unavailable")


@pytest.mark.parametrize(
    ("failure", "status", "code"),
    [
        (httpx2.ReadTimeout("slow"), 504, "github_timeout"),
        (httpx2.ConnectError("down"), 502, "github_unreachable"),
        (httpx2.Response(503), 502, "github_unavailable"),
    ],
)
def test_temporary_failures_are_retried_once(
    github: FakeGitHub,
    api: TestClient,
    failure: httpx2.Response | Exception,
    status: int,
    code: str,
) -> None:
    github.replies = [failure, failure]
    assert_error(api.get(URL), status, code)
    assert len(github.requests) == 2

    github.replies = [failure, httpx2.Response(200, json=repository_json())]
    assert api.get(URL).status_code == 200


def test_unexpected_json_shape(github: FakeGitHub, api: TestClient) -> None:
    github.reply(json={"unexpected": True})

    assert_error(api.get(URL), 502, "github_invalid_response")


def test_response_that_is_not_json(github: FakeGitHub, api: TestClient) -> None:
    github.replies = [httpx2.Response(200, text="<html>")]

    assert_error(api.get(URL), 502, "github_invalid_response")


# Caching


def test_overview_is_cached_until_it_expires(
    github: FakeGitHub, api: TestClient
) -> None:
    github.reply(json=repository_json())
    api.get(URL)
    api.get("/api/repos/Pallets/Flask")
    assert len(github.requests) == 1

    github.now += CACHE_TTL_SECONDS + 1
    github.reply(json=repository_json(stargazers_count=1))
    assert api.get(URL).json()["stars"] == 1


# Token


def test_requests_are_unauthenticated_by_default(
    github: FakeGitHub, api: TestClient
) -> None:
    github.reply(json=repository_json())
    api.get(URL)

    assert "authorization" not in github.requests[0].headers


def test_token_is_sent_only_to_github(
    github: FakeGitHub, make_api: Callable[..., TestClient]
) -> None:
    github.reply(json=repository_json())
    response = make_api(token="secret").get(URL)

    assert github.requests[0].headers["authorization"] == "Bearer secret"
    assert "secret" not in response.text


def test_rejected_token(
    github: FakeGitHub, make_api: Callable[..., TestClient]
) -> None:
    github.reply(401, json={"message": "Bad credentials"})

    response = make_api(token="secret").get(URL)

    assert_error(response, 502, "github_auth_failed")
    assert "secret" not in response.text


def test_app_creates_a_client_on_startup() -> None:
    with TestClient(app):
        assert isinstance(app.state.github_client, GitHubClient)
