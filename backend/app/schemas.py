import re
from datetime import date, datetime
from typing import Annotated, Literal
from urllib.parse import urlsplit

from pydantic import AfterValidator, BaseModel

OWNER_PATTERN = re.compile(r"[A-Za-z0-9][A-Za-z0-9-]{0,38}")
REPO_PATTERN = re.compile(r"[A-Za-z0-9._-]{1,100}")


def validate_owner(value: str) -> str:
    if not OWNER_PATTERN.fullmatch(value):
        raise ValueError("Invalid GitHub owner")
    return value


def validate_repo(value: str) -> str:
    # "." and ".." would change the path of the GitHub request.
    if value in {".", ".."} or not REPO_PATTERN.fullmatch(value):
        raise ValueError("Invalid GitHub repository name")
    return value


def validate_https_url(value: str) -> str:
    parts = urlsplit(value)
    if parts.scheme != "https" or not parts.hostname:
        raise ValueError("Not an HTTPS address")
    return value


OwnerName = Annotated[str, AfterValidator(validate_owner)]
RepoName = Annotated[str, AfterValidator(validate_repo)]
# GitHub's own links and images, which visitors' browsers will open.
HttpsUrl = Annotated[str, AfterValidator(validate_https_url)]


class HealthResponse(BaseModel):
    status: Literal["ok"] = "ok"


class ErrorResponse(BaseModel):
    code: str
    message: str
    retry_after: int | None = None


# The parts of GitHub's response that RepoLens reads.


class GitHubOwner(BaseModel):
    login: str
    avatar_url: HttpsUrl
    html_url: HttpsUrl


class GitHubLicense(BaseModel):
    name: str


class GitHubRepository(BaseModel):
    name: str
    full_name: str
    private: bool
    owner: GitHubOwner
    html_url: HttpsUrl
    description: str | None
    homepage: str | None
    stargazers_count: int
    forks_count: int
    # GitHub's watchers_count is the star count; this is the real watcher count.
    subscribers_count: int
    open_issues_count: int
    language: str | None
    license: GitHubLicense | None
    topics: list[str] = []
    default_branch: str
    size: int
    fork: bool
    archived: bool
    created_at: datetime
    pushed_at: datetime | None


# Commit models leave out email addresses, so they never enter a response.


class GitHubCommitAuthor(BaseModel):
    name: str | None = None
    date: datetime | None = None


class GitHubCommitDetails(BaseModel):
    message: str
    author: GitHubCommitAuthor | None


class GitHubCommitUser(BaseModel):
    # GitHub may send an empty object instead of a user.
    login: str | None = None


class GitHubCommit(BaseModel):
    sha: str
    html_url: HttpsUrl
    commit: GitHubCommitDetails
    # None when the author's email is not linked to a GitHub account.
    author: GitHubCommitUser | None


class GitHubCommitWeek(BaseModel):
    # Unix timestamp of the Sunday that starts the week, in UTC.
    week: int
    total: int


class GitHubContributor(BaseModel):
    login: str
    avatar_url: HttpsUrl
    html_url: HttpsUrl
    contributions: int


# RepoLens API responses.


class RepositoryOwner(BaseModel):
    login: str
    avatar_url: str
    url: str


class RepositoryOverview(BaseModel):
    name: str
    full_name: str
    owner: RepositoryOwner
    url: str
    description: str | None
    homepage: str | None
    stars: int
    forks: int
    watchers: int
    open_issues_and_prs: int
    primary_language: str | None
    license: str | None
    topics: list[str]
    default_branch: str
    is_fork: bool
    is_archived: bool
    is_empty: bool
    created_at: datetime
    pushed_at: datetime | None


class Language(BaseModel):
    name: str
    bytes: int
    percentage: float


class Commit(BaseModel):
    sha: str
    short_sha: str
    # Only the first line of the commit message.
    message: str
    author: str
    date: datetime | None
    url: str


class CommitWeek(BaseModel):
    week_start: date
    commits: int


class Contributor(BaseModel):
    login: str
    avatar_url: str
    url: str
    contributions: int
