from typing import Annotated, Any

from fastapi import APIRouter, Depends, Request

from app.github_client import GitHubClient
from app.rate_limit import enforce_rate_limit
from app.schemas import (
    Commit,
    CommitWeek,
    Contributor,
    ErrorResponse,
    HealthResponse,
    Language,
    OwnerName,
    RepoName,
    RepositoryOverview,
)
from app.services import (
    get_commit_activity,
    get_contributors,
    get_languages,
    get_recent_commits,
    get_repository_overview,
)

router = APIRouter(prefix="/api")
# Everything that may call GitHub is limited per client. The health check is not.
repositories = APIRouter(
    prefix="/repos/{owner}/{repo}", dependencies=[Depends(enforce_rate_limit)]
)

ERROR_RESPONSES: dict[int | str, dict[str, Any]] = {
    status: {"model": ErrorResponse} for status in (403, 404, 422, 429, 502, 504)
}


def get_github_client(request: Request) -> GitHubClient:
    return request.app.state.github_client


Client = Annotated[GitHubClient, Depends(get_github_client)]


@router.get("/health")
async def health() -> HealthResponse:
    return HealthResponse()


@repositories.get("", responses=ERROR_RESPONSES)
async def repository_overview(
    owner: OwnerName,
    repo: RepoName,
    client: Client,
) -> RepositoryOverview:
    return await get_repository_overview(client, owner, repo)


@repositories.get("/languages", responses=ERROR_RESPONSES)
async def languages(owner: OwnerName, repo: RepoName, client: Client) -> list[Language]:
    return await get_languages(client, owner, repo)


@repositories.get("/commits", responses=ERROR_RESPONSES)
async def recent_commits(
    owner: OwnerName, repo: RepoName, client: Client
) -> list[Commit]:
    return await get_recent_commits(client, owner, repo)


@repositories.get(
    "/commit-activity",
    responses={
        **ERROR_RESPONSES,
        202: {
            "model": ErrorResponse,
            "description": "GitHub is still computing the statistics; ask again.",
        },
    },
)
async def commit_activity(
    owner: OwnerName, repo: RepoName, client: Client
) -> list[CommitWeek]:
    return await get_commit_activity(client, owner, repo)


@repositories.get("/contributors", responses=ERROR_RESPONSES)
async def contributors(
    owner: OwnerName, repo: RepoName, client: Client
) -> list[Contributor]:
    return await get_contributors(client, owner, repo)


router.include_router(repositories)
