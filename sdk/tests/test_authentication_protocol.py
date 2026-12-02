from __future__ import annotations

from datetime import UTC, datetime, timedelta

import httpx
import pytest

from descript import (
    PROTOCOL_VERSION_V2,
    AuthenticationProof,
    Challenge,
    CredentialRevokedError,
    Descript,
    ExpiredChallengeError,
    InvalidChallengeError,
    InvalidSignatureError,
    KeyPair,
    UnsupportedBackendOperationError,
    build_canonical_challenge_payload,
    sign_challenge,
    validate_proof_before_submit,
    verify_proof_signature_locally,
)


def test_challenge_signing_guards_against_audience_agent_expiry_and_malformed(
    deterministic_keypair: KeyPair,
    sample_challenge: Challenge,
):
    # 1. Valid signing
    proof = sign_challenge(
        sample_challenge,
        deterministic_keypair,
        expected_audience="demobank.example.com",
        agent_id="agent_test_001",
    )
    assert isinstance(proof, AuthenticationProof)
    assert proof.challenge_id == sample_challenge.challenge_id
    assert verify_proof_signature_locally(proof, deterministic_keypair.public_key) is True

    # 2. Audience mismatch rejected BEFORE signing
    with pytest.raises(InvalidChallengeError, match="audience"):
        sign_challenge(
            sample_challenge,
            deterministic_keypair,
            expected_audience="evilbank.example.com",
        )

    # 3. Target agent mismatch rejected BEFORE signing
    with pytest.raises(InvalidChallengeError, match="target agent"):
        sign_challenge(
            sample_challenge,
            deterministic_keypair,
            agent_id="agent_someone_else",
        )

    # 4. Expired challenge rejected BEFORE signing
    expired = Challenge(
        challengeId="chg_exp",
        agentId="agent_test_001",
        nonce="nonce_exp",
        audience="demobank.example.com",
        expiresAt=datetime.now(UTC) - timedelta(seconds=10),
    )
    with pytest.raises(ExpiredChallengeError):
        sign_challenge(expired, deterministic_keypair)

    # 5. Malformed challenge payloads rejected
    with pytest.raises(InvalidChallengeError):
        sign_challenge({"challengeId": "chg_only"}, deterministic_keypair)

    with pytest.raises(InvalidChallengeError):
        sign_challenge(
            Challenge(
                challengeId="   ",
                agentId="agent_test_001",
                nonce="abc",
                audience="demobank",
                expiresAt=datetime.now(UTC) + timedelta(minutes=2),
            ),
            deterministic_keypair,
        )


def test_v2_canonical_payload_is_deterministic_and_verifiable(
    deterministic_keypair: KeyPair,
    sample_challenge: Challenge,
):
    payload = build_canonical_challenge_payload(sample_challenge)
    assert payload.startswith(f"{PROTOCOL_VERSION_V2}\nchallenge_id=chg_test_001\n")
    assert "audience=demobank.example.com" in payload

    proof = sign_challenge(
        sample_challenge,
        deterministic_keypair,
        expected_audience="demobank.example.com",
        protocol="descript-auth-v2",
    )
    assert proof.protocolVersion == "descript-auth-v2"
    assert proof.canonicalPayload == payload
    assert verify_proof_signature_locally(proof, deterministic_keypair.public_key) is True

    # Serialize/deserialize roundtrip
    as_json = proof.to_dict()
    validated = validate_proof_before_submit(as_json, expected_audience="demobank.example.com")
    assert validated.signature == proof.signature


def test_platform_verification_replay_and_revoked_handling(
    deterministic_keypair: KeyPair,
    second_keypair: KeyPair,
):
    consumed = False

    def handler(request: httpx.Request) -> httpx.Response:
        nonlocal consumed
        if request.url.path == "/api/v1/challenges":
            return httpx.Response(
                201,
                json={
                    "challengeId": "chg_live_1",
                    "agentId": "agent_1",
                    "nonce": "dsc_chg_secret_nonce",
                    "audience": "demobank.example.com",
                    "expiresAt": (datetime.now(UTC) + timedelta(minutes=5)).isoformat(),
                },
            )
        if request.url.path == "/api/v1/challenges/verify":
            import json

            body = json.loads(request.content.decode())
            if body["agentId"] == "agent_revoked":
                return httpx.Response(
                    200,
                    json={
                        "verified": False,
                        "agentId": "agent_revoked",
                        "status": "revoked",
                        "reason": "Agent identity is 'revoked' and cannot authenticate",
                        "verifiedAt": datetime.now(UTC).isoformat(),
                    },
                )
            if consumed:
                return httpx.Response(
                    200,
                    json={
                        "verified": False,
                        "agentId": "agent_1",
                        "status": "active",
                        "reason": "Challenge nonce has already been consumed",
                        "verifiedAt": datetime.now(UTC).isoformat(),
                    },
                )
            if body["signature"] != deterministic_keypair.sign("dsc_chg_secret_nonce"):
                return httpx.Response(
                    200,
                    json={
                        "verified": False,
                        "agentId": "agent_1",
                        "status": "active",
                        "reason": "Signature does not match any active credential for this agent",
                        "verifiedAt": datetime.now(UTC).isoformat(),
                    },
                )
            consumed = True
            return httpx.Response(
                200,
                json={
                    "verified": True,
                    "agentId": "agent_1",
                    "agentName": "GetWell",
                    "status": "active",
                    "credentialId": "cred_1",
                    "fingerprint": deterministic_keypair.fingerprint,
                    "byteNetwork": "health-biomedical",
                    "verifiedAt": datetime.now(UTC).isoformat(),
                },
            )
        return httpx.Response(404)

    http = httpx.Client(base_url="http://testserver", transport=httpx.MockTransport(handler))
    with Descript(base_url="http://testserver", environment="development", http_client=http) as client:
        challenge = client.authentication.create_request(agent_id="agent_1", audience="demobank.example.com")

        # Wrong key fails verification
        bad_proof = client.authentication.sign_challenge(
            challenge, second_keypair, expected_audience="demobank.example.com"
        )
        with pytest.raises(InvalidSignatureError):
            client.authentication.verify(
                bad_proof, expected_audience="demobank.example.com", raise_on_failure=True
            )

        # Correct key succeeds once
        good_proof = client.authentication.sign_challenge(
            challenge, deterministic_keypair, expected_audience="demobank.example.com"
        )
        res = client.authentication.verify(
            good_proof, expected_audience="demobank.example.com", raise_on_failure=True
        )
        assert res.authenticated is True
        assert res.byte_network == "health-biomedical"

        # Replay attempt fails
        replay = client.authentication.verify(good_proof, expected_audience="demobank.example.com")
        assert replay.verified is False
        assert "consumed" in (replay.reason or "").lower()

        # Revoked agent fails with CredentialRevokedError when raise_on_failure=True
        revoked_challenge = Challenge(
            challengeId="chg_rev",
            agentId="agent_revoked",
            nonce="dsc_chg_secret_nonce",
            audience="demobank.example.com",
            expiresAt=datetime.now(UTC) + timedelta(minutes=5),
        )
        rev_proof = sign_challenge(revoked_challenge, deterministic_keypair)
        with pytest.raises(CredentialRevokedError):
            client.authentication.verify(rev_proof, raise_on_failure=True)

        # Agent-address-only request cleanly reports missing backend endpoint
        with pytest.raises(UnsupportedBackendOperationError):
            client.authentication.create_request(agent_address="getwell@health.descript.id")
