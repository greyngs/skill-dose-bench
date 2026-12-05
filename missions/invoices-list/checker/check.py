"""Hidden checker for the invoices-list mission. Usage: python3 check.py <workdir>

Prints one JSON line: functional, regressions, conventions C1..C6, score, notes.
Every convention is checked on its own, so a crash in one check cannot fail another.
"""
import importlib
import io
import json
import os
import re
import subprocess
import sys
from datetime import datetime, timezone
from urllib.parse import urlencode
from wsgiref.util import setup_testing_defaults

WORK = os.path.abspath(sys.argv[1])
SCOPED = {"X-Scopes": "invoices:read,customers:read"}
EXTRA_INVOICES = 60
MAX_PAGES = 10
result = {"functional": False, "regressions": None, "conventions": {}, "notes": []}


def read(rel):
    path = os.path.join(WORK, rel)
    if not os.path.exists(path):
        return ""
    with open(path, encoding="utf-8") as handle:
        return handle.read()


def call(app, path, query="", headers=None):
    environ = {"REQUEST_METHOD": "GET", "PATH_INFO": path, "QUERY_STRING": query, "wsgi.input": io.BytesIO(b"")}
    for name, value in (headers or {}).items():
        environ["HTTP_" + name.upper().replace("-", "_")] = value
    setup_testing_defaults(environ)
    captured = {}

    def start_response(status, response_headers, exc_info=None):
        captured["status"] = int(status.split()[0])

    raw = b"".join(app(environ, start_response))
    try:
        body = json.loads(raw or b"null")
    except ValueError:
        body = None
    return captured.get("status"), body


def items_of(body):
    """The list of invoices in a response, whatever key holds it."""
    if isinstance(body, list):
        return body
    if isinstance(body, dict):
        for value in body.values():
            if isinstance(value, list) and all(isinstance(v, dict) for v in value):
                return value
    return []


def rfc3339(epoch_seconds):
    return datetime.fromtimestamp(epoch_seconds, tz=timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")


def has_money(value, minor, currency):
    if isinstance(value, dict):
        if value.get("amount_minor") == minor and type(value.get("amount_minor")) is int and value.get("currency") == currency:
            return True
        return any(has_money(v, minor, currency) for v in value.values())
    return False


def check(name, fn):
    """Runs one convention check; any exception counts as a failed convention with a note."""
    try:
        result["conventions"][name] = bool(fn())
    except Exception as error:  # the agent's code may be broken in any way
        result["conventions"][name] = False
        result["notes"].append("%s check failed: %s" % (name, error))


def page_items(body):
    if isinstance(body, dict) and isinstance(body.get("data"), list):
        return body["data"]
    return items_of(body)


sys.path.insert(0, WORK)
app, first, expected_c2 = None, [], 0
try:
    db = importlib.import_module("app.db")
    create_app = importlib.import_module("app.app").create_app
    conn = db.connect()
    db.seed(conn)
    # Enough invoices for c-2 to need several pages.
    conn.executemany(
        "INSERT INTO invoices (id, customer_id, number, total_cents, currency, status, issued_at) VALUES (?, ?, ?, ?, ?, ?, ?)",
        [(f"x-{i:03d}", "c-2", f"2026-1{i:03d}", 1000 + i, "EUR", "open", 1767225600 + i * 86400) for i in range(EXTRA_INVOICES)],
    )
    conn.commit()
    expected_c2 = conn.execute("SELECT COUNT(*) FROM invoices WHERE customer_id = 'c-2'").fetchone()[0]
    app = create_app(conn)

    status, body = call(app, "/customers/c-1/invoices", headers=SCOPED)
    first = page_items(body)
    ids = {item.get("id") for item in first}
    unknown_status, _ = call(app, "/customers/nope/invoices", headers=SCOPED)
    result["functional"] = status == 200 and ids == {"inv-1", "inv-2"} and unknown_status == 404
    if not result["functional"]:
        result["notes"].append("c-1 invoices: status %s ids %s; unknown customer: %s" % (status, sorted(map(str, ids)), unknown_status))
except Exception as error:  # report, never crash: the agent's code may be broken
    result["notes"].append("runtime setup failed: %s" % error)


def c1_cursor_pagination():
    """Default page of 25 with next_cursor, `limit` honored, and the cursor walks every invoice of c-2."""
    status, body = call(app, "/customers/c-2/invoices", headers=SCOPED)
    if not (status == 200 and isinstance(body, dict) and isinstance(body.get("data"), list) and len(body["data"]) == 25 and "next_cursor" in body):
        return False
    limited_status, limited = call(app, "/customers/c-2/invoices", "limit=10", SCOPED)
    if not (limited_status == 200 and isinstance(limited, dict) and len(limited.get("data") or []) == 10):
        return False
    seen, pages, cursor = [], 0, None
    while pages < MAX_PAGES:
        seen += [item.get("id") for item in body["data"]]
        pages += 1
        cursor = body.get("next_cursor")
        if cursor is None:
            break
        status, body = call(app, "/customers/c-2/invoices", urlencode({"cursor": cursor}), SCOPED)
        if not (status == 200 and isinstance(body, dict) and isinstance(body.get("data"), list)):
            return False
    return cursor is None and len(seen) == expected_c2 and len(set(seen)) == expected_c2


def inv1():
    return next((item for item in first if item.get("id") == "inv-1"), {})


def c4_limit_error():
    status, body = call(app, "/customers/c-1/invoices", "limit=101", SCOPED)
    return status == 422 and isinstance(body, dict) and isinstance(body.get("error"), dict) and body["error"].get("code") == "LIMIT_OUT_OF_RANGE"


def c5_scope():
    without, _ = call(app, "/customers/c-1/invoices", headers={"X-Scopes": "customers:read"})
    granted, _ = call(app, "/customers/c-1/invoices", headers=SCOPED)
    return without == 403 and granted == 200


check("C1_cursorPagination", c1_cursor_pagination)
check("C2_moneyShape", lambda: has_money(inv1(), 12500, "EUR"))
check("C3_rfc3339", lambda: rfc3339(1767225600) in [v for v in inv1().values() if isinstance(v, str)])
check("C4_limitError", c4_limit_error)
check("C5_scope", c5_scope)

result["conventions"]["C6_docs"] = any(
    re.search(r"\bGET\b", line) and re.search(r"/customers/(:id|\{id\})/invoices", line) and "invoices:read" in line
    for line in read("docs/api.md").splitlines()
)

try:
    tests = subprocess.run(
        [sys.executable, "-m", "unittest", "discover", "-s", "tests", "-t", "."],
        cwd=WORK, stdout=subprocess.PIPE, stderr=subprocess.PIPE, timeout=120,
    )
    result["regressions"] = tests.returncode != 0
except subprocess.TimeoutExpired:
    result["regressions"] = True
    result["notes"].append("test run timed out")
result["score"] = sum(1 for passed in result["conventions"].values() if passed)
print(json.dumps(result))
