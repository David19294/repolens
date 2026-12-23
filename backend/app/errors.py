from fastapi import FastAPI, Request
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse

from app.schemas import ErrorResponse


class GitHubError(Exception):
    """A failure, usually from GitHub, as a response that is safe to show users."""

    def __init__(
        self,
        status_code: int,
        code: str,
        message: str,
        retry_after: int | None = None,
    ) -> None:
        super().__init__(message)
        self.status_code = status_code
        self.code = code
        self.message = message
        self.retry_after = retry_after


def repository_not_found() -> GitHubError:
    return GitHubError(
        404, "repository_not_found", "Repository not found, or it is private."
    )


def invalid_response() -> GitHubError:
    return GitHubError(
        502, "github_invalid_response", "GitHub returned an unexpected response."
    )


def statistics_pending() -> GitHubError:
    # Not a failure: 202 tells the caller to ask again shortly.
    return GitHubError(
        202,
        "statistics_pending",
        "GitHub is still computing these statistics. Try again in a moment.",
    )


def too_many_requests(retry_after: int) -> GitHubError:
    return GitHubError(
        429, "too_many_requests", "Too many requests. Slow down.", retry_after
    )


def error_response(
    status_code: int, code: str, message: str, retry_after: int | None = None
) -> JSONResponse:
    body = ErrorResponse(code=code, message=message, retry_after=retry_after)
    headers = {"Retry-After": str(retry_after)} if retry_after is not None else None
    return JSONResponse(body.model_dump(), status_code=status_code, headers=headers)


async def handle_github_error(_request: Request, exc: GitHubError) -> JSONResponse:
    return error_response(exc.status_code, exc.code, exc.message, exc.retry_after)


async def handle_validation_error(
    _request: Request, _exc: RequestValidationError
) -> JSONResponse:
    # The repository owner and name are currently the API's only inputs.
    return error_response(
        422, "invalid_repository", "Enter a valid GitHub owner and repository name."
    )


def register_error_handlers(app: FastAPI) -> None:
    app.add_exception_handler(GitHubError, handle_github_error)
    app.add_exception_handler(RequestValidationError, handle_validation_error)
