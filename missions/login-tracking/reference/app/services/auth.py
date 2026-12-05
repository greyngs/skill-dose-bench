"""Sign-up and login."""
import hashlib
import secrets
import time

from app import clock
from app.repo import sessions, users


class InvalidCredentials(Exception):
    pass


def hash_password(password):
    return hashlib.sha256(password.encode("utf-8")).hexdigest()


def sign_up(conn, email, password):
    return users.create(conn, email, hash_password(password), int(time.time()))


def login(conn, email, password):
    """Return a new session token, or raise InvalidCredentials."""
    user = users.get_by_email(conn, email)
    if user is None or user["password_hash"] != hash_password(password):
        raise InvalidCredentials()
    token = secrets.token_hex(16)
    sessions.create(conn, user["id"], token, int(time.time()))
    users.record_login(conn, user["id"], clock.now_ms())
    return token
