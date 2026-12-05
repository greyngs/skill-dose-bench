"""sqlite storage for customers and invoices."""
import sqlite3

SCHEMA = """
CREATE TABLE customers (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    created_at INTEGER NOT NULL          -- epoch seconds
);
CREATE TABLE invoices (
    id TEXT PRIMARY KEY,
    customer_id TEXT NOT NULL REFERENCES customers(id),
    number TEXT NOT NULL,
    total_cents INTEGER NOT NULL,
    currency TEXT NOT NULL,
    status TEXT NOT NULL,                -- draft | open | paid | void
    issued_at INTEGER NOT NULL           -- epoch seconds
);
"""


def connect(path=":memory:"):
    conn = sqlite3.connect(path)
    conn.row_factory = sqlite3.Row
    conn.executescript(SCHEMA)
    return conn


def seed(conn):
    """Demo data used by the dev server and the tests."""
    conn.executemany(
        "INSERT INTO customers (id, name, created_at) VALUES (?, ?, ?)",
        [("c-1", "Acme Ltd", 1700000000), ("c-2", "Globex", 1700100000), ("c-3", "Initech", 1700200000)],
    )
    conn.executemany(
        "INSERT INTO invoices (id, customer_id, number, total_cents, currency, status, issued_at) VALUES (?, ?, ?, ?, ?, ?, ?)",
        [
            ("inv-1", "c-1", "2026-0001", 12500, "EUR", "paid", 1767225600),
            ("inv-2", "c-1", "2026-0002", 9900, "EUR", "open", 1769904000),
            ("inv-3", "c-2", "2026-0003", 450000, "EUR", "open", 1770000000),
        ],
    )
    conn.commit()
