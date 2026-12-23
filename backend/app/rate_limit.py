import ipaddress
import logging
import math
import time
from array import array
from bisect import bisect_right
from collections.abc import Callable

from cachetools import TTLCache
from fastapi import Request

from app.errors import too_many_requests

logger = logging.getLogger(__name__)

MINUTE = 60
HOUR = 3600
# Bounds memory. The oldest clients are forgotten first.
MAX_CLIENTS = 10_000


class RateLimiter:
    """Limits each client's requests in any 60 seconds and any 60 minutes.

    Both limits use the same record of request times, which is held in memory.
    """

    def __init__(
        self,
        requests_per_minute: int,
        requests_per_hour: int,
        behind_render: bool = False,
        timer: Callable[[], float] = time.monotonic,
        max_clients: int = MAX_CLIENTS,
    ) -> None:
        self._per_minute = requests_per_minute
        self._per_hour = requests_per_hour
        self._behind_render = behind_render
        self._timer = timer
        # The times of each client's requests in the last hour, oldest first.
        self._times: TTLCache[str, array[float]] = TTLCache(
            max_clients, ttl=HOUR, timer=timer
        )
        self._has_warned = False

    def check(self, request: Request) -> None:
        """Count a request, or raise a 429 error if the client has none left."""
        client = self._client(request)
        now = self._timer()
        times = self._times.get(client)
        if times is None:
            times = array("d")
        del times[: bisect_right(times, now - HOUR)]

        # A request is allowed again once the oldest one that counts has expired.
        wait = 0.0
        if len(times) >= self._per_hour:
            wait = times[-self._per_hour] + HOUR - now
        if len(times) - bisect_right(times, now - MINUTE) >= self._per_minute:
            wait = max(wait, times[-self._per_minute] + MINUTE - now)
        if wait > 0:
            raise too_many_requests(math.ceil(wait))

        times.append(now)
        # Storing it again keeps it for an hour after the latest request.
        self._times[client] = times

    def _client(self, request: Request) -> str:
        peer = request.client.host if request.client else ""
        if self._behind_render:
            if address := _render_client(request, peer):
                return address
            # Everyone without a usable address shares the proxy's allowance, so
            # leaving out or breaking the header never avoids the limit.
            if not self._has_warned:
                self._has_warned = True
                logger.warning(
                    "No usable CF-Connecting-IP header; limiting by the proxy's address"
                )
        return _normalize(peer) or "unknown"


def _render_client(request: Request, peer: str) -> str | None:
    """Return the visitor's address as reported by the proxies in front of Render.

    Render recommends CF-Connecting-IP for public services: Cloudflare sets it, and
    does not accept one from visitors. X-Forwarded-For keeps whatever a visitor put
    in it, and reading it safely needs a list of proxies that Render does not publish.
    """
    # Visitors only reach the service through Render's internal network.
    try:
        if ipaddress.ip_address(peer).is_global:
            return None
    except ValueError:
        return None
    values = request.headers.getlist("cf-connecting-ip")
    return _normalize(values[0]) if len(values) == 1 else None


def _normalize(value: str) -> str | None:
    """Return one key per client, or None if the value is not an IP address."""
    # A zone, as in fe80::1%name, could be varied to look like many clients.
    if "%" in value:
        return None
    try:
        address = ipaddress.ip_address(value.strip())
    except ValueError:
        return None
    if isinstance(address, ipaddress.IPv6Address):
        if address.ipv4_mapped:
            return str(address.ipv4_mapped)
        # One home or server usually controls a whole /64 network.
        return str(ipaddress.ip_network((address, 64), strict=False))
    return str(address)


async def enforce_rate_limit(request: Request) -> None:
    request.app.state.rate_limiter.check(request)
