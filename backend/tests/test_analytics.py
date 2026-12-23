import time
from collections.abc import Callable
from typing import Any

import httpx2
import pytest
from fastapi.testclient import TestClient

from app.services import (
    COMMIT_ACTIVITY_TTL_SECONDS,
    COMMITS_TTL_SECONDS,
    CONTRIBUTORS_TTL_SECONDS,
    LANGUAGES_TTL_SECONDS,
    _hide_emails,
)
from tests.conftest import FakeGitHub, repository_json

URL = "/api/repos/pallets/flask"
GITHUB_URL = "https://api.github.com/repos/pallets/flask"
SECTIONS = ["languages", "commits", "commit-activity", "contributors"]


def commit_json(**overrides: Any) -> dict[str, Any]:
    return {
        "sha": "d04a0c15a83c78186cf31dc5d226b3110321b9e5",
        "html_url": "https://github.com/pallets/flask/commit/d04a0c15",
        "commit": {
            "message": "Fix routing\n\nCo-authored-by: Sam <sam@example.com>",
            "author": {
                "name": "David",
                "email": "david@example.com",
                "date": "2026-10-30T15:05:22Z",
            },
            "committer": {"name": "GitHub", "email": "noreply@github.com"},
        },
        "author": {"login": "davidism", "email": "david@example.com"},
        **overrides,
    }


def contributor_json() -> dict[str, Any]:
    return {
        "login": "davidism",
        "avatar_url": "https://avatars.githubusercontent.com/u/1242887?v=4",
        "html_url": "https://github.com/davidism",
        "contributions": 1865,
    }


@pytest.fixture
def repo(github: FakeGitHub) -> FakeGitHub:
    """GitHub with the public-repository check already answered."""
    github.reply(json=repository_json())
    return github


@pytest.mark.parametrize(
    ("section", "item"),
    [
        ("commits", commit_json(html_url="javascript:alert(1)")),
        ("contributors", contributor_json() | {"html_url": "javascript:alert(1)"}),
        ("contributors", contributor_json() | {"avatar_url": "data:text/html,x"}),
    ],
)
def test_unsafe_github_links_are_refused(
    repo: FakeGitHub, api: TestClient, section: str, item: dict[str, Any]
) -> None:
    repo.reply(json=[item])

    response = api.get(f"{URL}/{section}")

    assert response.status_code == 502
    assert response.json()["code"] == "github_invalid_response"


# Languages


def test_languages_are_sorted_with_percentages(
    repo: FakeGitHub, api: TestClient
) -> None:
    repo.reply(json={"HTML": 100, "Python": 300, "Empty": 0})

    response = api.get(f"{URL}/languages")

    assert response.status_code == 200
    assert response.json() == [
        {"name": "Python", "bytes": 300, "percentage": 75.0},
        {"name": "HTML", "bytes": 100, "percentage": 25.0},
    ]
    assert repo.urls == [GITHUB_URL, f"{GITHUB_URL}/languages"]


def test_no_languages(repo: FakeGitHub, api: TestClient) -> None:
    repo.reply(json={})

    assert api.get(f"{URL}/languages").json() == []


# Commits


def test_commits_map_github_fields(repo: FakeGitHub, api: TestClient) -> None:
    repo.reply(json=[commit_json()])

    response = api.get(f"{URL}/commits")

    assert response.json() == [
        {
            "sha": "d04a0c15a83c78186cf31dc5d226b3110321b9e5",
            "short_sha": "d04a0c1",
            "message": "Fix routing",
            "author": "davidism",
            "date": "2026-10-30T15:05:22Z",
            "url": "https://github.com/pallets/flask/commit/d04a0c15",
        }
    ]
    assert repo.urls[1] == f"{GITHUB_URL}/commits?per_page=20"


@pytest.mark.parametrize("user", [None, {}])
def test_commit_author_falls_back_to_git_name(
    repo: FakeGitHub, api: TestClient, user: dict[str, Any] | None
) -> None:
    repo.reply(json=[commit_json(author=user)])

    assert api.get(f"{URL}/commits").json()[0]["author"] == "David"


def test_commit_without_author_details(repo: FakeGitHub, api: TestClient) -> None:
    details = {"message": "", "author": None}
    repo.reply(json=[commit_json(author=None, commit=details)])

    commit = api.get(f"{URL}/commits").json()[0]

    assert (commit["author"], commit["date"], commit["message"]) == (
        "Unknown",
        None,
        "",
    )


def test_commits_never_expose_emails(repo: FakeGitHub, api: TestClient) -> None:
    details = {
        "message": "Merge work from sam@example.com\n\nSigned-off-by: <a@example.com>",
        "author": {"name": "david@example.com", "email": "david@example.com"},
    }
    repo.reply(json=[commit_json(), commit_json(author=None, commit=details)])

    response = api.get(f"{URL}/commits")

    assert "@" not in response.text
    assert response.json()[1]["message"] == "Merge work from [email hidden]"
    assert response.json()[1]["author"] == "[email hidden]"


@pytest.mark.parametrize(
    "value",
    ["Bump actions/checkout@v4.1.2", "Bump lodash@4.17.21", "Add @types/node", "a@b"],
)
def test_text_that_is_not_an_email_is_kept(value: str) -> None:
    assert _hide_emails(value) == value


def test_hiding_emails_is_fast_on_long_lines() -> None:
    started = time.perf_counter()
    for value in ("a" * 60_000, "a@" * 30_000, "a@" + "b." * 30_000):
        _hide_emails(value)
    assert time.perf_counter() - started < 2


def test_empty_repository_has_no_commits(repo: FakeGitHub, api: TestClient) -> None:
    repo.reply(409, json={"message": "Git Repository is empty."})

    response = api.get(f"{URL}/commits")

    assert (response.status_code, response.json()) == (200, [])


# Commit activity


def test_commit_activity(repo: FakeGitHub, api: TestClient) -> None:
    repo.reply(
        json=[
            {"week": 1791072000, "total": 4, "days": [0, 0, 4, 0, 0, 0, 0]},
            {"week": 1791676800, "total": 0, "days": [0] * 7},
        ]
    )

    assert api.get(f"{URL}/commit-activity").json() == [
        {"week_start": "2026-10-04", "commits": 4},
        {"week_start": "2026-10-11", "commits": 0},
    ]
    assert repo.urls[1] == f"{GITHUB_URL}/stats/commit_activity"


def test_pending_statistics_are_reported_and_not_cached(
    repo: FakeGitHub, api: TestClient
) -> None:
    repo.reply(202, json={})
    response = api.get(f"{URL}/commit-activity")
    assert response.status_code == 202
    assert response.json()["code"] == "statistics_pending"

    repo.reply(json=[{"week": 1791072000, "total": 4}])
    response = api.get(f"{URL}/commit-activity")
    assert response.status_code == 200
    assert len(response.json()) == 1


# Contributors


def test_contributors(repo: FakeGitHub, api: TestClient) -> None:
    repo.reply(json=[contributor_json()])

    assert api.get(f"{URL}/contributors").json() == [
        {
            "login": "davidism",
            "avatar_url": "https://avatars.githubusercontent.com/u/1242887?v=4",
            "url": "https://github.com/davidism",
            "contributions": 1865,
        }
    ]
    assert repo.urls[1] == f"{GITHUB_URL}/contributors?per_page=20"


def test_contributors_of_a_very_large_repository(
    repo: FakeGitHub, api: TestClient
) -> None:
    message = "The history or contributor list is too large to list contributors."
    repo.reply(403, json={"message": message})

    response = api.get(f"{URL}/contributors")

    assert response.status_code == 403
    assert response.json()["code"] == "repository_too_large"


@pytest.mark.parametrize("section", ["commit-activity", "contributors"])
def test_no_content_is_an_empty_list(
    repo: FakeGitHub, api: TestClient, section: str
) -> None:
    repo.replies.append(httpx2.Response(204))

    for _ in range(2):
        response = api.get(f"{URL}/{section}")
        assert (response.status_code, response.json()) == (200, [])
    assert len(repo.requests) == 2


# Shared behavior


@pytest.mark.parametrize("section", SECTIONS)
def test_private_repositories_are_hidden(
    github: FakeGitHub, make_api: Callable[..., TestClient], section: str
) -> None:
    github.reply(json=repository_json(private=True))

    response = make_api(token="secret").get(f"{URL}/{section}")

    assert response.status_code == 404
    assert response.json()["code"] == "repository_not_found"
    assert github.urls == [GITHUB_URL]


@pytest.mark.parametrize("section", SECTIONS)
def test_invalid_input_never_reaches_github(
    github: FakeGitHub, api: TestClient, section: str
) -> None:
    response = api.get(f"/api/repos/-bad/flask/{section}")

    assert response.status_code == 422
    assert response.json()["code"] == "invalid_repository"
    assert github.requests == []


@pytest.mark.parametrize("section", SECTIONS)
def test_unexpected_json_shape(repo: FakeGitHub, api: TestClient, section: str) -> None:
    repo.reply(json="unexpected")

    response = api.get(f"{URL}/{section}")

    assert response.status_code == 502
    assert response.json()["code"] == "github_invalid_response"


def test_one_failed_section_does_not_affect_another(
    repo: FakeGitHub, api: TestClient
) -> None:
    repo.reply(500)
    repo.reply(500)
    repo.reply(json={"Python": 1})

    assert api.get(f"{URL}/contributors").status_code == 502
    assert api.get(f"{URL}/languages").status_code == 200


@pytest.mark.parametrize(
    ("section", "data", "ttl"),
    [
        ("languages", {"Python": 1}, LANGUAGES_TTL_SECONDS),
        ("commits", [commit_json()], COMMITS_TTL_SECONDS),
        ("commit-activity", [], COMMIT_ACTIVITY_TTL_SECONDS),
        ("contributors", [contributor_json()], CONTRIBUTORS_TTL_SECONDS),
    ],
)
def test_sections_are_cached_for_their_own_ttl(
    repo: FakeGitHub, api: TestClient, section: str, data: Any, ttl: int
) -> None:
    def section_requests() -> int:
        return sum(url != GITHUB_URL for url in repo.urls)

    repo.reply(json=data)
    api.get(f"{URL}/{section}")

    # The repository itself may expire earlier and be checked again.
    repo.now += ttl - 1
    repo.reply(json=repository_json())
    assert api.get(f"{URL}/{section}").status_code == 200
    assert section_requests() == 1

    repo.replies.clear()
    repo.now += 2
    repo.reply(json=data)
    assert api.get(f"{URL}/{section}").status_code == 200
    assert section_requests() == 2
