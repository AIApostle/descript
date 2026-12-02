from __future__ import annotations

from datetime import UTC, datetime, timedelta

import pytest

from descript import Challenge, KeyPair, generate_keypair


@pytest.fixture
def deterministic_keypair() -> KeyPair:
    # Fixed 32-byte test-only seed (never used outside automated tests)
    seed = b"\x01" * 32
    return KeyPair.from_bytes(seed)


@pytest.fixture
def second_keypair() -> KeyPair:
    return generate_keypair()


@pytest.fixture
def sample_challenge() -> Challenge:
    now = datetime.now(UTC)
    return Challenge(
        challengeId="chg_test_001",
        agentId="agent_test_001",
        nonce="dsc_chg_random_nonce_value_123456",
        audience="demobank.example.com",
        expiresAt=now + timedelta(minutes=5),
        requestId="req_test_001",
        platformId="plt_demobank",
        issuedAt=now,
    )
