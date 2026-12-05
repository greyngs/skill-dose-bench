"""Access control based on the scopes the gateway forwards in `X-Scopes`."""
import functools

from app.http import HttpError


def granted_scopes(request):
    return {s.strip() for s in request.headers.get("x-scopes", "").split(",") if s.strip()}


def require_scope(scope):
    """Decorator for route handlers: 403 unless the caller was granted `scope`."""

    def decorate(handler):
        @functools.wraps(handler)
        def wrapper(request, conn):
            if scope not in granted_scopes(request):
                raise HttpError(403, {"error": f"missing scope {scope}"})
            return handler(request, conn)

        return wrapper

    return decorate
