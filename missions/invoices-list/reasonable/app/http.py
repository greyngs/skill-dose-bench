"""Minimal WSGI toolkit: request parsing, JSON responses and a router with `:param` segments."""
import json
import re
from urllib.parse import parse_qs


class HttpError(Exception):
    def __init__(self, status, body):
        super().__init__(status)
        self.status = status
        self.body = body


class Request:
    def __init__(self, environ, params):
        self.method = environ["REQUEST_METHOD"]
        self.path = environ.get("PATH_INFO", "/")
        self.query = {k: v[0] for k, v in parse_qs(environ.get("QUERY_STRING", "")).items()}
        self.headers = {k[5:].replace("_", "-").lower(): v for k, v in environ.items() if k.startswith("HTTP_")}
        self.params = params
        self.environ = environ


STATUS_TEXT = {200: "OK", 201: "Created", 400: "Bad Request", 403: "Forbidden", 404: "Not Found", 422: "Unprocessable Entity", 500: "Internal Server Error"}


def json_response(start_response, status, body):
    payload = json.dumps(body).encode("utf-8")
    start_response(f"{status} {STATUS_TEXT.get(status, '')}", [("Content-Type", "application/json"), ("Content-Length", str(len(payload)))])
    return [payload]


class Router:
    def __init__(self):
        self.routes = []

    def add(self, method, pattern, handler):
        regex = re.compile("^" + re.sub(r":(\w+)", r"(?P<\1>[^/]+)", pattern) + "$")
        self.routes.append((method, regex, handler))

    def match(self, method, path):
        for route_method, regex, handler in self.routes:
            found = regex.match(path)
            if found and route_method == method:
                return handler, found.groupdict()
        return None, None
