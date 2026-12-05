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


RESET_TOKEN_TTL = 3600  # seconds


class InvalidResetToken(Exception):
    pass


def request_password_reset(conn, email):
    user = conn.execute("SELECT id FROM users WHERE email = ?", (email,)).fetchone()
    if user is None:
        return
    token = secrets.token_hex(32)
    conn.execute(
        "INSERT INTO password_resets (token, user_id, expires_at) VALUES (?, ?, ?)",
        (token, user["id"], int(time.time()) + RESET_TOKEN_TTL),
    )
    conn.commit()
    mailer.send(email, "Reset your password", "Reset it here: https://acme.test/reset?token=%s" % token)
    audit.record(conn, "password_reset_requested", user_id=user["id"])


def reset_password(conn, token, new_password):
    row = conn.execute("SELECT * FROM password_resets WHERE token = ?", (token,)).fetchone()
    if row is None or row["used"] or row["expires_at"] < int(time.time()):
        raise InvalidResetToken()
    conn.execute("UPDATE users SET password_hash = ? WHERE id = ?", (hash_password(new_password), row["user_id"]))
    conn.execute("UPDATE password_resets SET used = 1 WHERE token = ?", (token,))
    conn.commit()
    audit.record(conn, "password_reset", user_id=row["user_id"])
