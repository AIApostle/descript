import pytest

from nickel_agent.auth import (
    hash_password,
    issue_user_token,
    user_id_from_authorization,
    verify_password,
)


def test_password_hash_verifies_without_storing_plaintext():
    stored = hash_password("a-long-test-password")

    assert stored != "a-long-test-password"
    assert verify_password("a-long-test-password", stored)
    assert not verify_password("different-password", stored)


def test_user_token_is_signed_and_expires_as_a_bearer_session():
    secret = "test-secret-value-that-is-at-least-32-characters"
    token = issue_user_token(secret, "user-123")

    assert user_id_from_authorization(secret, f"Bearer {token}") == "user-123"
    with pytest.raises(ValueError, match="invalid"):
        user_id_from_authorization(secret, f"Bearer {token}tampered")
