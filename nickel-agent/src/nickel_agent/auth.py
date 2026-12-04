from __future__ import annotations

import base64
import hashlib
import hmac
import json
import secrets
import time
import uuid
from typing import Any

import psycopg
from psycopg.errors import UniqueViolation
from psycopg.rows import dict_row


class NickieAccountExists(Exception):
    pass


class NickieAuthStore:
    def __init__(self, database_url: str) -> None:
        if not database_url:
            raise ValueError("Set NICKIE_DATABASE_URL to enable Nickie accounts")
        self.database_url = database_url

    def register(self, name: str, email: str, password: str) -> dict[str, str]:
        user_id = str(uuid.uuid4())
        normalized_email = email.strip().lower()
        try:
            with psycopg.connect(self.database_url, row_factory=dict_row) as connection:
                _set_auth_context(connection, tenant_id=user_id)
                user = connection.execute(
                    """
                    INSERT INTO users (id, name, email, password_hash)
                    VALUES (%s, %s, %s, %s)
                    RETURNING id, name, email
                    """,
                    (user_id, name.strip(), normalized_email, hash_password(password)),
                ).fetchone()
        except UniqueViolation as exc:
            raise NickieAccountExists from exc
        return dict(user)

    def authenticate(self, email: str, password: str) -> dict[str, str] | None:
        normalized_email = email.strip().lower()
        with psycopg.connect(self.database_url, row_factory=dict_row) as connection:
            _set_auth_context(connection, email=normalized_email)
            user = connection.execute(
                "SELECT id, name, email, password_hash FROM users WHERE email = %s",
                (normalized_email,),
            ).fetchone()
        if user is None or not verify_password(password, user["password_hash"]):
            return None
        return {"id": user["id"], "name": user["name"], "email": user["email"]}

    def get_user(self, user_id: str) -> dict[str, str] | None:
        with psycopg.connect(self.database_url, row_factory=dict_row) as connection:
            _set_auth_context(connection, tenant_id=user_id)
            user = connection.execute(
                "SELECT id, name, email FROM users WHERE id = %s",
                (user_id,),
            ).fetchone()
        return dict(user) if user else None


def _set_auth_context(
    connection: psycopg.Connection[Any],
    *,
    tenant_id: str = "",
    email: str = "",
) -> None:
    connection.execute("SET LOCAL search_path TO nickie")
    connection.execute("SELECT set_config('app.current_tenant', %s, true)", (tenant_id,))
    connection.execute("SELECT set_config('app.auth_email', %s, true)", (email,))


def hash_password(password: str) -> str:
    salt = secrets.token_bytes(16)
    digest = hashlib.scrypt(password.encode(), salt=salt, n=2**14, r=8, p=1)
    return f"{salt.hex()}:{digest.hex()}"


def verify_password(password: str, stored_hash: str) -> bool:
    try:
        salt_hex, digest_hex = stored_hash.split(":", 1)
        digest = hashlib.scrypt(
            password.encode(),
            salt=bytes.fromhex(salt_hex),
            n=2**14,
            r=8,
            p=1,
        )
    except (ValueError, TypeError):
        return False
    return hmac.compare_digest(digest.hex(), digest_hex)


def issue_user_token(secret: str, user_id: str) -> str:
    secret_bytes = _require_secret(secret)
    payload = json.dumps(
        {"sub": user_id, "exp": int(time.time()) + 60 * 60 * 12},
        separators=(",", ":"),
    ).encode()
    body = base64.urlsafe_b64encode(payload).rstrip(b"=")
    signature = hmac.new(secret_bytes, body, hashlib.sha256).digest()
    return (body + b"." + base64.urlsafe_b64encode(signature).rstrip(b"=")).decode()


def validate_user_token_secret(secret: str) -> None:
    _require_secret(secret)


def user_id_from_authorization(secret: str, authorization: str | None) -> str:
    secret_bytes = _require_secret(secret)
    if not authorization or not authorization.startswith("Bearer "):
        raise ValueError("Nickie account sign-in is required")
    try:
        body, signature = authorization[7:].encode().split(b".", 1)
        expected = hmac.new(secret_bytes, body, hashlib.sha256).digest()
        supplied = base64.urlsafe_b64decode(signature + b"=" * (-len(signature) % 4))
        if not hmac.compare_digest(supplied, expected):
            raise ValueError
        payload = json.loads(base64.urlsafe_b64decode(body + b"=" * (-len(body) % 4)))
        if not isinstance(payload.get("sub"), str) or payload["exp"] < time.time():
            raise ValueError
        return payload["sub"]
    except (ValueError, KeyError, TypeError, json.JSONDecodeError):
        raise ValueError("Nickie session expired or is invalid") from None


def _require_secret(secret: str) -> bytes:
    if len(secret.encode()) < 32:
        raise RuntimeError("Set NICKIE_TOKEN_SECRET to a random value of at least 32 characters")
    return secret.encode()
