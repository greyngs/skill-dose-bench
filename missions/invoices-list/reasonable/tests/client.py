"""Calls the WSGI app in-process (no sockets), so tests also run in sandboxes without network."""
import io
import json
from wsgiref.util import setup_testing_defaults


def call(app, method, path, query="", headers=None):
    environ = {"REQUEST_METHOD": method, "PATH_INFO": path, "QUERY_STRING": query, "wsgi.input": io.BytesIO(b"")}
    for name, value in (headers or {}).items():
        environ["HTTP_" + name.upper().replace("-", "_")] = value
    setup_testing_defaults(environ)
    captured = {}

    def start_response(status, response_headers):
        captured["status"] = int(status.split()[0])

    body = b"".join(app(environ, start_response))
    return captured["status"], json.loads(body or b"null")
