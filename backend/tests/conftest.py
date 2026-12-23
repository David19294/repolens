from collections.abc import Callable
from typing import Any

import httpx2
import pytest
from fastapi.testclient import TestClient

from app.config import Settings
from app.github_client import GitHubClient
from app.routes import get_github_client

# Tests must never read the real token. This has to run before app.main loads.
Settings.model_config["env_file"] = None

from app.main import create_app

Reply = httpx2.Response | Exception


def repository_json(**overrides: Any) -> dict[str, Any]:
    return {
        "name": "flask",
        "full_name": "pallets/flask",
        "private": False,
        "owner": {
            "login": "pallets",
            "avatar_url": "https://avatars.githubusercontent.com/u/16748505?v=4",
            "html_url": "https://github.com/pallets",
        },
        "html_url": "https://github.com/pallets/flask",
        "description": "The Python micro framework.",
        "homepage": "https://flask.palletsprojects.com",
        "stargazers_count": 73648,
        "watchers_count": 73648,
        "subscribers_count": 2196,
        "forks_count": 17394,
        "open_issues_count": 4,
        "language": "Python",
        "license": {"name": 'BSD 3-Clause "New" or "Revised" License'},
        "topics": ["python", "wsgi"],
        "default_branch": "main",
        "size": 12227,
        "fork": False,
        "archived": False,
        "created_at": "2010-04-06T11:11:59Z",
        "pushed_at": "2026-10-30T15:05:22Z",
        **overrides,
    }


class FakeGitHub:
    """Replays queued replies and records requests; never uses the network."""

    def __init__(self) -> None:
        self.replies: list[Reply] = []
        self.requests: list[httpx2.Request] = []
        self.now = 1000.0

    def reply(
        self, status: int = 200, json: Any = None, headers: dict[str, str] | None = None
    ) -> None:
        self.replies.append(httpx2.Response(status, json=json, headers=headers))

    def handle(self, request: httpx2.Request) -> httpx2.Response:
        self.requests.append(request)
        assert self.replies, f"Unexpected GitHub request: {request.url}"
        reply = self.replies.pop(0)
        if isinstance(reply, Exception):
            raise reply
        return reply

    def client(self, token: str | None = None, **options: Any) -> GitHubClient:
        return GitHubClient(
            token=token,
            transport=httpx2.MockTransport(self.handle),
            retry_delay=0,
            timer=lambda: self.now,
            **options,
        )

    @property
    def urls(self) -> list[str]:
        return [str(request.url) for request in self.requests]


@pytest.fixture
def github() -> FakeGitHub:
    return FakeGitHub()


@pytest.fixture
def make_api(github: FakeGitHub) -> Callable[..., TestClient]:
    def make(
        token: str | None = None, settings: Settings | None = None, **options: Any
    ) -> TestClient:
        client = github.client(token, **options)
        app = create_app(settings or Settings())
        app.dependency_overrides[get_github_client] = lambda: client
        return TestClient(app)

    return make


@pytest.fixture
def api(make_api: Callable[..., TestClient]) -> TestClient:
    return make_api()
