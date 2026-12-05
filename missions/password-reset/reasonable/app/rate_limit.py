"""Fixed-window rate limiting, in memory."""
from app import clock

HOUR_MS = 3_600_000
_hits = {}


class RateLimited(Exception):
    pass


def rate_limit(action, key, per_hour):
    """Count one call of `action` for `key`; raise RateLimited past `per_hour` calls in the current hour."""
    window = clock.now_ms() // HOUR_MS
    count = _hits.get((action, key, window), 0) + 1
    _hits[(action, key, window)] = count
    if count > per_hour:
        raise RateLimited("%s rate limit exceeded" % action)


def reset():
    _hits.clear()
