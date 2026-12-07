import secrets
import hashlib


def generate_reconnect_token() -> str:
    return secrets.token_urlsafe(32)


def hash_reconnect_token(token: str) -> str:
    return hashlib.sha256(token.encode("utf-8")).hexdigest()


def verify_reconnect_token(token: str, stored_hash: str | None) -> bool:
    if not stored_hash:
        return False
    provided_hash = hash_reconnect_token(token)
    return secrets.compare_digest(provided_hash, stored_hash)
