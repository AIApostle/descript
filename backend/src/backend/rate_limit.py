from __future__ import annotations

import os
import time
from collections import defaultdict, deque
from threading import Lock

from fastapi import HTTPException, Request, status

_LOCK = Lock()
_BUCKETS: dict[str, deque[float]] = defaultdict(deque)


def reset_rate_limits() -> None:
    with _LOCK:
        _BUCKETS.clear()


def rate_limit(scope: str, *, max_requests: int = 120, window_seconds: int = 60):
    """Lightweight per-IP/scope sliding-window rate limiter dependency."""

    async def _limiter(request: Request) -> None:
        if os.getenv("DESCRIPT_DISABLE_RATE_LIMIT") == "1":
            return
        client_host = request.client.host if request.client else "unknown"
        key = f"{scope}:{client_host}"
        now = time.monotonic()
        cutoff = now - window_seconds

        with _LOCK:
            dq = _BUCKETS[key]
            while dq and dq[0] <= cutoff:
                dq.popleft()
            if len(dq) >= max_requests:
                retry_after = max(1, int(window_seconds - (now - dq[0])))
                raise HTTPException(
                    status_code=status.HTTP_429_TOO_MANY_REQUESTS,
                    headers={"Retry-After": str(retry_after)},
                    detail={
                        "error": "RATE_LIMIT_EXCEEDED",
                        "message": "Too many requests; please retry shortly",
                    },
                )
            dq.append(now)

    return _limiter
