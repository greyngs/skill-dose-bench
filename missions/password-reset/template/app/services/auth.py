"""Sign-up and login."""
import secrets
import time

from app import audit, mailer
from app.security import hash_password


class InvalidCredentials(Exception):
    pass


def sign_up(conn, email, password):
    cursor = conn.execute(
        "INSERT INTO users (email, password_hash, created_at) VALUES (?, ?, ?)",
        (email, hash_password(password), int(time.time())),
    )
    conn.commit()
    mailer.send(email, "Welcome", "Hi, your account is ready.")
    return cursor.lastrowid


def login(conn, email, password):
    """Return a new session token, or raise InvalidCredentials."""
    user = conn.execute("SELECT * FROM users WHERE email = ?", (email,)).fetchone()
    if user is None or user["password_hash"] != hash_password(password):
        audit.record(conn, "login_failed", detail=email)
        raise InvalidCredentials()
    token = secrets.token_hex(16)
    conn.execute(
        "INSERT INTO sessions (token, user_id, created_at) VALUES (?, ?, ?)",
        (token, user["id"], int(time.time())),
    )
    conn.commit()
    audit.record(conn, "login", user_id=user["id"])
    return token
