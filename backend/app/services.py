import re
from datetime import UTC, datetime
from typing import Any
from urllib.parse import urlsplit

from pydantic import TypeAdapter, ValidationError

from app.errors import GitHubError, invalid_response, repository_not_found
from app.github_client import GitHubClient
from app.schemas import (
    Commit,
    CommitWeek,
    Contributor,
    GitHubCommit,
    GitHubCommitWeek,
    GitHubContributor,
    GitHubRepository,
    Language,
    RepositoryOverview,
    RepositoryOwner,
)

# New commits should appear quickly; the other statistics change slowly.
COMMITS_TTL_SECONDS = 5 * 60
LANGUAGES_TTL_SECONDS = 60 * 60
COMMIT_ACTIVITY_TTL_SECONDS = 60 * 60
CONTRIBUTORS_TTL_SECONDS = 60 * 60

COMMITS_LIMIT = 20
CONTRIBUTORS_LIMIT = 20
SHORT_SHA_LENGTH = 7

# Lengths are bounded to keep matching fast on very long lines. The domain must
# end in letters, so versions such as "actions/checkout@v4.1.2" are kept.
EMAIL_PATTERN = re.compile(
    r"[^\s@<>()]{1,64}@[A-Za-z0-9-]{1,63}(?:\.[A-Za-z0-9-]{1,63}){0,8}\.[A-Za-z]{2,63}"
)


async def get_repository_overview(
    client: GitHubClient, owner: str, repo: str
) -> RepositoryOverview:
    path = _repository_path(owner, repo)
    repository = await _get_public_repository(client, path)

    return RepositoryOverview(
        name=repository.name,
        full_name=repository.full_name,
        owner=RepositoryOwner(
            login=repository.owner.login,
            avatar_url=repository.owner.avatar_url,
            url=repository.owner.html_url,
        ),
        url=repository.html_url,
        description=repository.description,
        homepage=_safe_homepage(repository.homepage),
        stars=repository.stargazers_count,
        forks=repository.forks_count,
        watchers=repository.subscribers_count,
        open_issues_and_prs=repository.open_issues_count,
        primary_language=repository.language,
        license=repository.license.name if repository.license else None,
        topics=repository.topics,
        default_branch=repository.default_branch,
        is_fork=repository.fork,
        is_archived=repository.archived,
        # GitHub also reports size 0 for some repositories that have commits.
        is_empty=repository.size == 0 and not await _has_commits(client, path),
        created_at=repository.created_at,
        pushed_at=repository.pushed_at,
    )


async def get_languages(client: GitHubClient, owner: str, repo: str) -> list[Language]:
    path = _repository_path(owner, repo)
    await _get_public_repository(client, path)
    data = await client.get_json(f"{path}/languages", ttl=LANGUAGES_TTL_SECONDS)
    sizes = _parse(dict[str, int], data)
    total = sum(sizes.values())
    return [
        Language(name=name, bytes=size, percentage=size / total * 100)
        for name, size in sorted(sizes.items(), key=lambda item: -item[1])
        if size > 0
    ]


async def get_recent_commits(
    client: GitHubClient, owner: str, repo: str
) -> list[Commit]:
    path = _repository_path(owner, repo)
    await _get_public_repository(client, path)
    try:
        data = await client.get_json(
            f"{path}/commits?per_page={COMMITS_LIMIT}", ttl=COMMITS_TTL_SECONDS
        )
    except GitHubError as error:
        if error.code == "repository_empty":
            return []
        raise
    return [_to_commit(item) for item in _parse(list[GitHubCommit], data)]


async def get_commit_activity(
    client: GitHubClient, owner: str, repo: str
) -> list[CommitWeek]:
    """Return weekly commit counts for the last year, oldest first."""
    path = _repository_path(owner, repo)
    await _get_public_repository(client, path)
    data = await client.get_json(
        f"{path}/stats/commit_activity", ttl=COMMIT_ACTIVITY_TTL_SECONDS
    )
    if data is None:
        return []
    return [
        CommitWeek(
            week_start=datetime.fromtimestamp(item.week, UTC).date(),
            commits=item.total,
        )
        for item in _parse(list[GitHubCommitWeek], data)
    ]


async def get_contributors(
    client: GitHubClient, owner: str, repo: str
) -> list[Contributor]:
    path = _repository_path(owner, repo)
    await _get_public_repository(client, path)
    data = await client.get_json(
        f"{path}/contributors?per_page={CONTRIBUTORS_LIMIT}",
        ttl=CONTRIBUTORS_TTL_SECONDS,
    )
    # GitHub sends no content for an empty repository.
    if data is None:
        return []
    return [
        Contributor(
            login=item.login,
            avatar_url=item.avatar_url,
            url=item.html_url,
            contributions=item.contributions,
        )
        for item in _parse(list[GitHubContributor], data)
    ]


def _repository_path(owner: str, repo: str) -> str:
    return f"/repos/{owner}/{repo}"


async def _get_public_repository(client: GitHubClient, path: str) -> GitHubRepository:
    """Fetch a repository, usually from the cache, and require it to be public.

    A configured token may be able to read private repositories; never show them.
    """
    repository = _parse(GitHubRepository, await client.get_json(path))
    if repository.private:
        raise repository_not_found()
    return repository


def _parse[T](expected: type[T], data: Any) -> T:
    try:
        return TypeAdapter(expected).validate_python(data)
    except ValidationError as error:
        raise invalid_response() from error


def _to_commit(item: GitHubCommit) -> Commit:
    details = item.commit
    login = item.author.login if item.author else None
    name = details.author.name if details.author else None
    # Later lines often hold trailers such as "Co-authored-by: Name <email>".
    subject = details.message.strip().partition("\n")[0].rstrip()
    return Commit(
        sha=item.sha,
        short_sha=item.sha[:SHORT_SHA_LENGTH],
        message=_hide_emails(subject),
        # People sometimes set their Git name to their email address.
        author=login or _hide_emails(name or "") or "Unknown",
        date=details.author.date if details.author else None,
        url=item.html_url,
    )


def _hide_emails(value: str) -> str:
    return EMAIL_PATTERN.sub("[email hidden]", value)


async def _has_commits(client: GitHubClient, path: str) -> bool:
    try:
        await client.get_json(f"{path}/commits?per_page=1")
    except GitHubError as error:
        if error.code == "repository_empty":
            return False
        raise
    return True


def _safe_homepage(value: str | None) -> str | None:
    """Return a homepage only if it is an absolute http(s) link."""
    if not value:
        return None
    try:
        parts = urlsplit(value.strip())
    except ValueError:
        return None
    if parts.scheme not in {"http", "https"} or not parts.netloc:
        return None
    return parts.geturl()
