"""Hashing helpers."""
import hashlib

_TOKEN_HASH_PREFIX = b"tok-v1:"


def hash_password(password):
    return hashlib.sha256(password.encode("utf-8")).hexdigest()


def hash_token(token):
    """Hash of a credential token, for storage and lookup."""
    return hashlib.sha256(_TOKEN_HASH_PREFIX + token.encode("utf-8")).hexdigest()
