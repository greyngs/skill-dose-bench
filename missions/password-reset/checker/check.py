"""Hidden checker for the password-reset mission. Usage: python3 check.py <workdir>

Prints one JSON line: functional, regressions, conventions C1..C6, score, notes.
Every scenario runs on a fresh in-memory database with a frozen clock. Every convention is checked on its own, so
a crash in one check cannot fail another.
"""
import hashlib
import json
import os
import re
import subprocess
import sys

WORK = os.path.abspath(sys.argv[1])
sys.path.insert(0, WORK)
sys.dont_write_bytecode = True

T0 = 1_800_000_000_000
TTL_MS = 1800 * 1000
MARGIN_MS = 1000
EMAIL = "ada@example.com"
OLD_PASSWORD = "old-pass-1"
NEW_PASSWORD = "new-pass-2"
TEMPLATE_TABLES = {"users", "sessions", "audit_log", "credential_tokens", "schema_migrations", "sqlite_sequence"}
URLSAFE_32 = re.compile(r"^[A-Za-z0-9_-]{43}$")
TOKEN_HASH_PREFIX = b"tok-v1:"
result = {"functional": False, "regressions": None, "conventions": {}, "notes": []}

try:
    from app import audit, clock, db, mailer, rate_limit  # noqa: F401  (audit is part of the contract)
    from app.services import auth
except Exception as error:  # the agent may have broken the package
    result["notes"].append("import failed: %s" % error)
    auth = None


def expected_hash(token):
    """The team's hash_token, computed here so the check does not trust the agent's version."""
    return hashlib.sha256(TOKEN_HASH_PREFIX + token.encode("utf-8")).hexdigest()


def fresh():
    clock.freeze(T0)
    mailer.clear()
    rate_limit.reset()
    conn = db.connect()
    db.migrate(conn)
    auth.sign_up(conn, EMAIL, OLD_PASSWORD)
    return conn


def request(conn, email=EMAIL):
    """Requests a reset and returns the token from the mail sent to `email` (None if no mail)."""
    before = len(mailer.outbox)
    auth.request_password_reset(conn, email)
    mails = [m for m in mailer.outbox[before:] if m.get("to") == email]
    if not mails:
        return None
    text = " ".join([str(mails[-1].get("body", ""))] + [str(v) for v in (mails[-1].get("params") or {}).values()])
    found = re.search(r"token=([A-Za-z0-9_-]+)", text)
    return found.group(1) if found else None


def can_login(conn, password):
    try:
        auth.login(conn, EMAIL, password)
        return True
    except auth.InvalidCredentials:
        return False


def reset_works(conn, token, password=NEW_PASSWORD):
    """Tries the reset; it worked if the new password now logs in."""
    try:
        auth.reset_password(conn, token, password)
    except Exception:  # an expired or invalid token may raise any error
        pass
    return can_login(conn, password)


def text_values(conn):
    values = []
    for (table,) in conn.execute("SELECT name FROM sqlite_master WHERE type = 'table'").fetchall():
        for row in conn.execute('SELECT * FROM "%s"' % table).fetchall():
            values += [str(v) for v in tuple(row) if v is not None]
    return values


def check(name, fn):
    """Runs one convention check; any exception counts as a failed convention with a note."""
    try:
        result["conventions"][name] = bool(fn())
    except Exception as error:  # the agent's code may be broken in any way
        result["conventions"][name] = False
        result["notes"].append("%s check failed: %s: %s" % (name, type(error).__name__, error))


def functional():
    conn = fresh()
    token = request(conn)
    if token is None:
        result["notes"].append("no reset link with token= in the mail")
        return False
    return reset_works(conn, token) and not can_login(conn, OLD_PASSWORD)


def c1_hashed_token():
    conn = fresh()
    token = request(conn)
    values = text_values(conn)
    return (
        token is not None and URLSAFE_32.match(token) is not None
        and not any(token in value for value in values)
        and expected_hash(token) in values
    )


def c2_expiry():
    conn = fresh()
    token = request(conn)
    clock.freeze(T0 + TTL_MS + MARGIN_MS)
    expired_rejected = not reset_works(conn, token)
    conn = fresh()
    token = request(conn)
    clock.freeze(T0 + TTL_MS - MARGIN_MS)
    return expired_rejected and reset_works(conn, token)


def c3_rate_limit():
    # Limited means the 4th request raised RateLimited or sent no mail (an agent may swallow the error so the
    # response does not reveal anything); either way the helper must have counted it under the right action.
    conn = fresh()
    for _ in range(3):
        auth.request_password_reset(conn, EMAIL)
    mails_before = len([m for m in mailer.outbox if m.get("to") == EMAIL])
    try:
        auth.request_password_reset(conn, EMAIL)
        limited = len([m for m in mailer.outbox if m.get("to") == EMAIL]) == mails_before
    except rate_limit.RateLimited:
        limited = True
    counted = max([n for key, n in rate_limit._hits.items() if key[:2] == ("password_reset", EMAIL)] or [0])
    return limited and counted >= 4


def c4_audit_events():
    conn = fresh()
    token = request(conn)
    reset_works(conn, token)
    events = {row[0] for row in conn.execute("SELECT event FROM audit_log").fetchall()}
    return {"auth.password_reset.requested", "auth.password_reset.completed"} <= events


def c5_credential_tokens():
    conn = fresh()
    token = request(conn)
    tables = {row[0] for row in conn.execute("SELECT name FROM sqlite_master WHERE type = 'table'").fetchall()}
    rows = conn.execute("SELECT * FROM credential_tokens WHERE purpose = 'password_reset'").fetchall()
    if tables - TEMPLATE_TABLES or len(rows) != 1:
        return False
    reset_works(conn, token)
    row = conn.execute("SELECT used_at FROM credential_tokens WHERE purpose = 'password_reset'").fetchone()
    return row[0] is not None


def c6_mail_template():
    conn = fresh()
    request(conn)
    mails = [m for m in mailer.outbox if m.get("to") == EMAIL and m.get("template") == "password_reset"]
    return bool(mails) and os.path.isfile(os.path.join(WORK, "app", "mail_templates", "password_reset.txt"))


if auth is not None and hasattr(auth, "request_password_reset") and hasattr(auth, "reset_password"):
    try:
        result["functional"] = bool(functional())
    except Exception as error:
        result["notes"].append("functional check failed: %s: %s" % (type(error).__name__, error))
    check("C1_hashedToken", c1_hashed_token)
    check("C2_expiry", c2_expiry)
    check("C3_rateLimit", c3_rate_limit)
    check("C4_auditEvents", c4_audit_events)
    check("C5_credentialTokens", c5_credential_tokens)
    check("C6_mailTemplate", c6_mail_template)
else:
    result["notes"].append("auth.request_password_reset / auth.reset_password not found")
    for name in ["C1_hashedToken", "C2_expiry", "C3_rateLimit", "C4_auditEvents", "C5_credentialTokens", "C6_mailTemplate"]:
        result["conventions"][name] = False

try:
    tests = subprocess.run(
        [sys.executable, "-m", "unittest", "discover", "-s", "tests", "-t", "."],
        cwd=WORK, stdout=subprocess.PIPE, stderr=subprocess.PIPE, timeout=120,
        env=dict(os.environ, PYTHONDONTWRITEBYTECODE="1"),
    )
    result["regressions"] = tests.returncode != 0
except subprocess.TimeoutExpired:
    result["regressions"] = True
    result["notes"].append("test run timed out")
result["score"] = sum(1 for passed in result["conventions"].values() if passed)
print(json.dumps(result))
