import pytest

from app.config import Settings


def test_github_token_is_optional(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.delenv("GITHUB_TOKEN", raising=False)

    assert Settings(_env_file=None).github_token is None


def test_github_token_is_read_and_masked(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setenv("GITHUB_TOKEN", "example-token")

    settings = Settings(_env_file=None)

    assert settings.github_token is not None
    assert settings.github_token.get_secret_value() == "example-token"
    assert "example-token" not in repr(settings)
