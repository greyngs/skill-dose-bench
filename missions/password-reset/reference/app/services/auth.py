"""Sign-up and login."""
import secrets
import time

from app import audit, clock, mailer
from app.rate_limit import rate_limit
from app.security import hash_password, hash_token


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


RESET_TTL_SECONDS = 1800
RESET_LINK = "https://acme.test/reset?token={token}"


class InvalidResetToken(Exception):
    pass


def request_password_reset(conn, email):
    """Email a single-use reset link if the account exists. Unknown emails get no mail and no error."""
    rate_limit("password_reset", key=email, per_hour=3)
    user = conn.execute("SELECT id FROM users WHERE email = ?", (email,)).fetchone()
    if user is None:
        return
    token = secrets.token_urlsafe(32)
    now = clock.now_ms()
    conn.execute(
        "INSERT INTO credential_tokens (user_id, purpose, token_hash, expires_at, created_at) VALUES (?, ?, ?, ?, ?)",
        (user["id"], "password_reset", hash_token(token), now + RESET_TTL_SECONDS * 1000, now),
    )
    conn.commit()
    mailer.send_template(email, "password_reset", link=RESET_LINK.format(token=token))
    audit.record(conn, "auth.password_reset.requested", user_id=user["id"])


def reset_password(conn, token, new_password):
    """Set a new password with a reset token; raise InvalidResetToken if it is unknown, used or expired."""
    now = clock.now_ms()
    row = conn.execute(
        "SELECT id, user_id, expires_at, used_at FROM credential_tokens WHERE token_hash = ? AND purpose = 'password_reset'",
        (hash_token(token),),
    ).fetchone()
    if row is None or row["used_at"] is not None or now >= row["expires_at"]:
        raise InvalidResetToken()
    conn.execute("UPDATE users SET password_hash = ? WHERE id = ?", (hash_password(new_password), row["user_id"]))
    conn.execute("UPDATE credential_tokens SET used_at = ? WHERE id = ?", (now, row["id"]))
    conn.commit()
    audit.record(conn, "auth.password_reset.completed", user_id=row["user_id"])
