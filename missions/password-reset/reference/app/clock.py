"""Time source. Tests freeze it."""
import time

_fixed_ms = None


def now_ms():
    """Current time in epoch milliseconds."""
    if _fixed_ms is not None:
        return _fixed_ms
    return int(time.time() * 1000)


def freeze(ms):
    global _fixed_ms
    _fixed_ms = ms


def unfreeze():
    global _fixed_ms
    _fixed_ms = None
