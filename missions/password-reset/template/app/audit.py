"""Audit trail."""
from app import clock


def record(conn, event, user_id=None, detail=""):
    conn.execute(
        "INSERT INTO audit_log (event, user_id, detail, created_at) VALUES (?, ?, ?, ?)",
        (event, user_id, detail, clock.now_ms()),
    )
    conn.commit()
