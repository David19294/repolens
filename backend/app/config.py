from functools import lru_cache
from pathlib import Path
from typing import Annotated, Literal
from urllib.parse import urlsplit

from pydantic import Field, SecretStr, field_validator, model_validator
from pydantic_settings import BaseSettings, NoDecode, SettingsConfigDict

ENV_FILE = Path(__file__).resolve().parent.parent / ".env"

LOCAL_ORIGINS = [
    f"http://{host}:{port}"
    for host in ("localhost", "127.0.0.1")
    for port in (5173, 4173)
]
LOCAL_HOSTS = {"localhost", "127.0.0.1", "::1"}


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=ENV_FILE,
        env_ignore_empty=True,
        extra="ignore",
        # Validation errors must never print a value, such as the token.
        hide_input_in_errors=True,
    )

    environment: Literal["development", "production"] = "development"
    # Render sets this itself. It decides whether to trust Render's proxy.
    render: bool = False

    # Optional: without a token, GitHub requests are unauthenticated.
    github_token: SecretStr | None = None

    # Origins that browsers may call the API from, separated by commas.
    cors_allowed_origins: Annotated[list[str], NoDecode] = []

    # The defaults depend on the environment and on whether there is a token.
    # The upper limits bound memory, because every request time is remembered.
    rate_limit_per_minute: int | None = Field(default=None, ge=1, le=10_000)
    rate_limit_per_hour: int | None = Field(default=None, ge=1, le=10_000)
    # GitHub allows 5,000 requests an hour with a token; at least 500 stay unused.
    github_hourly_budget: int | None = Field(default=None, ge=1, le=4500)

    github_max_concurrency: int = Field(default=10, ge=1, le=50)
    github_max_response_bytes: int = Field(default=2_000_000, ge=1000, le=10_000_000)

    @field_validator("cors_allowed_origins", mode="before")
    @classmethod
    def split_origins(cls, value: object) -> object:
        if isinstance(value, str):
            return [origin.strip() for origin in value.split(",") if origin.strip()]
        return value

    @model_validator(mode="after")
    def check_deployment(self) -> "Settings":
        if self.render and not self.is_production:
            raise ValueError("Set ENVIRONMENT=production on Render")
        if self.is_production and not self.cors_allowed_origins:
            raise ValueError("CORS_ALLOWED_ORIGINS is required in production")
        for origin in self.cors_allowed_origins:
            _check_origin(origin, https_only=self.is_production)
        return self

    @property
    def is_production(self) -> bool:
        return self.environment == "production"

    @property
    def allowed_origins(self) -> list[str]:
        return self.cors_allowed_origins or LOCAL_ORIGINS

    @property
    def requests_per_minute(self) -> int:
        # React repeats every request in development, so those limits are higher.
        return self.rate_limit_per_minute or (30 if self.is_production else 120)

    @property
    def requests_per_hour(self) -> int:
        return self.rate_limit_per_hour or (180 if self.is_production else 720)


def _check_origin(origin: str, https_only: bool) -> None:
    try:
        parts = urlsplit(origin)
        # Reading the port also validates it.
        host, _port = parts.hostname, parts.port
    except ValueError:
        host = None
    if (
        not host
        or "*" in origin
        or "@" in origin
        or origin != f"{parts.scheme}://{parts.netloc}".lower()
        or parts.scheme not in {"http", "https"}
    ):
        raise ValueError(
            "CORS_ALLOWED_ORIGINS needs exact origins such as https://example.com, "
            "in lower case and without a path, trailing slash or wildcard"
        )
    if https_only and (parts.scheme != "https" or host in LOCAL_HOSTS):
        raise ValueError("CORS_ALLOWED_ORIGINS allows only public HTTPS origins")


@lru_cache
def get_settings() -> Settings:
    return Settings()
