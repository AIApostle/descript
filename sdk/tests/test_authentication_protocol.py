from __future__ import annotations

import json
from datetime import UTC, datetime, timedelta

import httpx
import pytest

from descript import (
    PROTOCOL_VERSION_V2,
    PROTOCOL_VERSION_V2_1,
    AuthenticationError,
    AuthenticationProof,
    Challenge,
    CredentialRevokedError,
    Descript,
    ExpiredChallengeError,
    InvalidChallengeError,
    InvalidSignatureError,
    KeyPair,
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


def test_v2_1_canonical_payload_binds_purpose_context_and_issue_time(
    deterministic_keypair: KeyPair,
):
    challenge = Challenge(
        challengeId="chg_v2_1",
        requestId="req_v2_1",
        agentId="agent_1",
        platformId="plt_1",
        audience="bank.example.com",
        purpose="account_access",
        contextHash="a" * 64,
        issuedAt=datetime(2026, 12, 2, 12, 0, tzinfo=UTC),
        nonce="nonce_v2_1",
        protocolVersion=PROTOCOL_VERSION_V2_1,
        expiresAt=datetime.now(UTC) + timedelta(minutes=5),
    )
    proof = sign_challenge(challenge, deterministic_keypair)
    assert proof.protocolVersion == PROTOCOL_VERSION_V2_1
    assert "purpose=account_access" in proof.canonicalPayload
    assert f"context_hash={'a' * 64}" in proof.canonicalPayload
    assert "issued_at=2026-12-02T12:00:00Z" in proof.canonicalPayload
    assert verify_proof_signature_locally(proof, deterministic_keypair.public_key)


def test_platform_verification_replay_and_revoked_handling(
    deterministic_keypair: KeyPair,
    second_keypair: KeyPair,
):
    consumed = False
    issued = datetime.now(UTC).replace(microsecond=0)
    expires = issued + timedelta(minutes=5)

    def handler(request: httpx.Request) -> httpx.Response:
        nonlocal consumed
        if request.url.path == "/api/v1/authentication/requests":
            return httpx.Response(
                201,
                json={
                    "challengeId": "chg_live_1",
                    "requestId": "req_live_1",
                    "agentId": "agent_1",
                    "platformId": "plt_1",
                    "platformName": "DemoBank",
                    "audience": "demobank.example.com",
                    "purpose": "authentication",
                    "nonce": "dsc_chg_secret_nonce",
                    "protocolVersion": "descript-auth-v2.1",
                    "issuedAt": issued.isoformat(),
                    "expiresAt": expires.isoformat(),
                },
            )
        if request.url.path == "/api/v1/authentication/verify":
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
            from descript.authentication.challenge import build_canonical_challenge_payload

            expected_challenge = Challenge(
                challengeId="chg_live_1",
                requestId="req_live_1",
                agentId="agent_1",
                platformId="plt_1",
                audience="demobank.example.com",
                purpose="authentication",
                nonce="dsc_chg_secret_nonce",
                protocolVersion="descript-auth-v2.1",
                issuedAt=issued,
                expiresAt=expires,
            )
            expected_sig = deterministic_keypair.sign(build_canonical_challenge_payload(expected_challenge))
            if body["signature"] != expected_sig:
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
    with Descript(
        base_url="http://testserver",
        environment="development",
        platform_client_id="dsc_plt_1",
        platform_client_secret="dsc_sec_1",
        http_client=http,
    ) as client:
        challenge = client.authentication.create_request(
            agent_id="agent_1", audience="demobank.example.com"
        )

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
            requestId="req_rev",
            agentId="agent_revoked",
            platformId="plt_1",
            nonce="dsc_chg_secret_nonce",
            audience="demobank.example.com",
            protocolVersion="descript-auth-v2.1",
            issuedAt=issued,
            expiresAt=expires,
        )
        rev_proof = sign_challenge(revoked_challenge, deterministic_keypair)
        with pytest.raises(CredentialRevokedError):
            client.authentication.verify(rev_proof, raise_on_failure=True)

    # Missing platform credentials raises AuthenticationError
    with (
        Descript(base_url="http://testserver", environment="development", http_client=http) as unauth,
        pytest.raises(AuthenticationError, match="platform_client_id"),
    ):
        unauth.authentication.create_request(agent_address="getwell@health.descript.id")


def test_platform_bound_v2_1_request_and_verify_use_scoped_credentials(
    deterministic_keypair: KeyPair,
):
    issued = datetime.now(UTC).replace(microsecond=0)
    expires = issued + timedelta(minutes=5)
    issued_text = issued.isoformat().replace("+00:00", "Z")
    expires_text = expires.isoformat().replace("+00:00", "Z")
    context_hash = "b" * 64
    expected_canonical = "\n".join(
        [
            "descript-auth-v2.1",
            "challenge_id=chg_platform",
            "request_id=req_platform",
            "agent_id=agent_1",
            "platform_id=plt_1",
            "audience=bank.example.com",
            "purpose=account_access",
            f"context_hash={context_hash}",
            f"issued_at={issued_text}",
            "nonce=nonce_platform",
            f"expires_at={expires_text}",
        ]
    )
    observed_paths: list[str] = []

    def handler(request: httpx.Request) -> httpx.Response:
        observed_paths.append(request.url.path)
        if request.url.path == "/api/v1/health":
            assert request.headers.get("X-Descript-Platform-Client-Id") is None
            assert request.headers.get("X-Descript-Platform-Secret") is None
            return httpx.Response(
                200,
                json={
                    "status": "ok",
                    "service": "descript-api",
                    "version": "0.1.0",
                    "environment": "development",
                    "database": "sqlite",
                    "databaseConnected": True,
                    "latencyMs": 1,
                    "timestamp": issued_text,
                },
            )
        if request.url.path == "/api/v1/authentication/requests":
            assert request.headers["X-Descript-Platform-Client-Id"] == "client_1"
            assert request.headers["X-Descript-Platform-Secret"] == "secret_1"
            body = json.loads(request.content.decode())
            assert body["agentAddress"] == "agent@atlas.descript.id"
            assert body["purpose"] == "account_access"
            assert body["context"] == {"account": "business"}
            return httpx.Response(
                201,
                json={
                    "challengeId": "chg_platform",
                    "requestId": "req_platform",
                    "agentId": "agent_1",
                    "platformId": "plt_1",
                    "platformName": "Northstar",
                    "audience": "bank.example.com",
                    "purpose": "account_access",
                    "nonce": "nonce_platform",
                    "status": "delivered",
                    "protocolVersion": "descript-auth-v2.1",
                    "contextHash": context_hash,
                    "issuedAt": issued_text,
                    "expiresAt": expires_text,
                },
            )
        if request.url.path == "/api/v1/authentication/verify":
            assert request.headers["X-Descript-Platform-Client-Id"] == "client_1"
            assert request.headers["X-Descript-Platform-Secret"] == "secret_1"
            body = json.loads(request.content.decode())
            assert body["canonicalPayload"] == expected_canonical
            assert body["signature"] == deterministic_keypair.sign(expected_canonical)
            assert body["contextHash"] == context_hash
            return httpx.Response(
                200,
                json={
                    "authenticated": True,
                    "verified": True,
                    "agentId": "agent_1",
                    "agentName": "Agent One",
                    "platformId": "plt_1",
                    "audience": "bank.example.com",
                    "status": "active",
                    "address": "agent@atlas.descript.id",
                    "verifiedAt": issued_text,
                },
            )
        return httpx.Response(404)

    http = httpx.Client(base_url="http://testserver", transport=httpx.MockTransport(handler))
    with Descript(
        base_url="http://testserver",
        environment="development",
        platform_id="plt_1",
        platform_client_id="client_1",
        platform_client_secret="secret_1",
        http_client=http,
    ) as client:
        client.health()
        challenge = client.authentication.create_request(
            agent_address="agent@atlas.descript.id",
            audience="bank.example.com",
            purpose="account_access",
            context={"account": "business"},
            platform_id="plt_1",
        )
        proof = client.authentication.sign_challenge(
            challenge,
            deterministic_keypair,
            agent_id="agent_1",
            expected_audience="bank.example.com",
            require_audience=True,
        )
        result = client.authentication.verify(
            proof,
            expected_audience="bank.example.com",
            expected_agent_id="agent_1",
            raise_on_failure=True,
        )
        assert result.authenticated
        assert observed_paths == [
            "/api/v1/health",
            "/api/v1/authentication/requests",
            "/api/v1/authentication/verify",
        ]
