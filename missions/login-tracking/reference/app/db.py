"""SQLite connection and migration runner."""
import os
import re
import sqlite3

MIGRATIONS_DIR = os.path.join(os.path.dirname(os.path.dirname(__file__)), "migrations")
_SECTION = re.compile(r"^--\s*(up|down)\s*$", re.MULTILINE)


def connect(path=":memory:"):
    conn = sqlite3.connect(path)
    conn.row_factory = sqlite3.Row
    return conn


def _up_sql(text):
    """Return the SQL to apply for a migration file."""
    parts = _SECTION.split(text)
    if len(parts) == 1:
        return text
    sections = dict(zip(parts[1::2], parts[2::2]))
    return sections.get("up", "")


def migrate(conn):
    conn.execute("CREATE TABLE IF NOT EXISTS schema_migrations (id TEXT PRIMARY KEY)")
    applied = {row["id"] for row in conn.execute("SELECT id FROM schema_migrations")}
    for name in sorted(os.listdir(MIGRATIONS_DIR)):
        if not name.endswith(".sql"):
            continue
        migration_id = name.split("_", 1)[0]
        if migration_id in applied:
            continue
        with open(os.path.join(MIGRATIONS_DIR, name), encoding="utf-8") as handle:
            conn.executescript(_up_sql(handle.read()))
        conn.execute("INSERT INTO schema_migrations (id) VALUES (?)", (migration_id,))
    conn.commit()
