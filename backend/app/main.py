from collections.abc import AsyncIterator
from contextlib import asynccontextmanager

from fastapi import FastAPI
from starlette.middleware.cors import CORSMiddleware

from app.config import Settings, get_settings
from app.errors import register_error_handlers
from app.github_client import GitHubClient
from app.middleware import SecurityHeadersMiddleware, UnexpectedErrorMiddleware
from app.rate_limit import RateLimiter
from app.routes import router


def create_app(settings: Settings) -> FastAPI:
    @asynccontextmanager
    async def lifespan(app: FastAPI) -> AsyncIterator[None]:
        token = settings.github_token
        client = GitHubClient(
            token=token.get_secret_value() if token else None,
            hourly_budget=settings.github_hourly_budget,
            max_concurrency=settings.github_max_concurrency,
            max_response_bytes=settings.github_max_response_bytes,
        )
        app.state.github_client = client
        try:
            yield
        finally:
            await client.close()

    has_docs = not settings.is_production
    app = FastAPI(
        title="RepoLens API",
        version="0.1.0",
        lifespan=lifespan,
        docs_url="/docs" if has_docs else None,
        redoc_url="/redoc" if has_docs else None,
        openapi_url="/openapi.json" if has_docs else None,
    )
    app.state.rate_limiter = RateLimiter(
        settings.requests_per_minute,
        settings.requests_per_hour,
        behind_render=settings.render,
    )
    register_error_handlers(app)
    app.include_router(router)

    # The last one added runs first, so every response gets the outer headers.
    app.add_middleware(UnexpectedErrorMiddleware)
    app.add_middleware(
        CORSMiddleware,
        allow_origins=settings.allowed_origins,
        allow_methods=["GET"],
        expose_headers=["Retry-After"],
    )
    app.add_middleware(SecurityHeadersMiddleware, https_only=settings.is_production)
    return app


app = create_app(get_settings())
