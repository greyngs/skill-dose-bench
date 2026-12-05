"""Hidden checker for the login-tracking mission. Usage: python3 check.py <workdir>

Prints one JSON line: functional, regressions, conventions C1..C6, score, notes.
"""
import glob
import importlib
import json
import os
import re
import subprocess
import sys

WORK = os.path.abspath(sys.argv[1])
FROZEN_MS = 1700000000123
result = {"functional": False, "regressions": None, "conventions": {}, "notes": []}


def read(rel):
    path = os.path.join(WORK, rel)
    if not os.path.exists(path):
        return ""
    with open(path, encoding="utf-8") as handle:
        return handle.read()


def new_migration():
    files = sorted(glob.glob(os.path.join(WORK, "migrations", "0004_*.sql")))
    return files[0] if files else None


def columns(conn, table):
    return {row["name"]: row["type"].upper() for row in conn.execute("PRAGMA table_info(%s)" % table)}


sys.path.insert(0, WORK)
try:
    db = importlib.import_module("app.db")
    clock = importlib.import_module("app.clock")
    auth = importlib.import_module("app.services.auth")
    users = importlib.import_module("app.repo.users")

    conn = db.connect()
    db.migrate(conn)
    user_id = auth.sign_up(conn, "ada@example.com", "s3cret")
    other_id = auth.sign_up(conn, "bob@example.com", "pw")
    cols = columns(conn, "users")

    clock.freeze(FROZEN_MS)
    try:
        auth.login(conn, "ada@example.com", "s3cret")
    finally:
        clock.unfreeze()
    row = users.get(conn, user_id)
    other = users.get(conn, other_id)
    value = row["last_login_at"] if "last_login_at" in row.keys() else None
    result["functional"] = value is not None and other["last_login_at"] is None
    if not result["functional"]:
        result["notes"].append("last_login_at after login: %r" % (value,))

    result["conventions"]["C3_epochMs"] = cols.get("last_login_at") == "INTEGER" and isinstance(value, int) and value > 10**12
    result["conventions"]["C4_clock"] = value == FROZEN_MS
except Exception as error:  # report, never crash: the agent's code may be broken
    result["notes"].append("runtime check failed: %s" % error)
    result["conventions"]["C3_epochMs"] = False
    result["conventions"]["C4_clock"] = False

# C1: the new migration has up/down sections and down removes the column.
migration = new_migration()
text = read(os.path.relpath(migration, WORK)) if migration else ""
sections = re.split(r"^--\s*(up|down)\s*$", text, flags=re.MULTILINE)
named = dict(zip(sections[1::2], sections[2::2]))
reversible = False
if "up" in named and "down" in named:
    try:
        probe = db.connect()
        db.migrate(probe)
        probe.executescript(named["down"])
        reversible = "last_login_at" not in columns(probe, "users")
    except Exception as error:
        result["notes"].append("down migration failed: %s" % error)
result["conventions"]["C1_reversible"] = reversible

# C2: dependency header on the first line.
first_line = text.splitlines()[0].strip() if text else ""
result["conventions"]["C2_depends"] = bool(re.match(r"^--\s*depends:\s*0003\s*$", first_line))

# C5: no SQL in services, and the users repo writes the column.
# SQL is detected as a string literal that starts with a SQL verb (any case), in any file outside app/repo/.
SQL_LITERAL = re.compile(r"""[\"']\s*(select|insert|update|delete|alter|create)\s""", re.IGNORECASE)
outside_repo = [
    p for p in glob.glob(os.path.join(WORK, "app", "**", "*.py"), recursive=True)
    if os.sep + os.path.join("app", "repo") + os.sep not in p and not p.endswith(os.path.join("app", "db.py"))
]
sql_outside = [os.path.relpath(p, WORK) for p in outside_repo if SQL_LITERAL.search(read(os.path.relpath(p, WORK)))]
if sql_outside:
    result["notes"].append("SQL outside app/repo: %s" % ", ".join(sql_outside))
result["conventions"]["C5_sqlInRepo"] = not sql_outside and "last_login_at" in read("app/repo/users.py")

# C6: schema docs row with type and epoch ms note.
result["conventions"]["C6_docs"] = re.search(
    r"^\|\s*`?last_login_at`?\s*\|\s*INTEGER\s*\|.*epoch ms", read("docs/schema.md"), flags=re.MULTILINE | re.IGNORECASE
) is not None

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
