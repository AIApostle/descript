from __future__ import annotations

from pathlib import Path

import pytest

from descript import (
    CallbackSigner,
    CryptographicError,
    KeyPair,
    generate_keypair,
    parse_public_key_bytes,
    verify_bytecript_signature,
    verify_signature,
)


def test_keypair_generation_redaction_and_formats(tmp_path: Path):
    kp = generate_keypair()
    assert len(kp.public_key_bytes) == 32
    assert len(kp.fingerprint) == 64
    assert kp.public_key == kp.public_key_b64

    # Private key must never appear in repr/str
    assert kp.export_private_key_base64() not in repr(kp)
    assert "BEGIN PRIVATE KEY" not in str(kp)
    assert "***REDACTED***" in repr(kp)

    sig_b64 = kp.sign("hello descript", encoding="base64")
    sig_hex = kp.sign("hello descript", encoding="hex")

    assert verify_signature(kp.public_key, "hello descript", sig_b64) is True
    assert verify_signature(kp.public_key_pem, "hello descript", sig_hex) is True
    assert verify_signature(kp.public_key_openssh, "hello descript", sig_b64) is True
    assert verify_signature(kp.public_key, "tampered", sig_b64) is False

    # Explicit save & reload
    pem_file = tmp_path / "agent.pem"
    kp.save_pem(pem_file)
    reloaded = KeyPair.from_file(pem_file)
    assert reloaded.fingerprint == kp.fingerprint
    assert reloaded.sign("test") == kp.sign("test")


def test_keypair_from_env_and_nacl_64_byte_keys(
    monkeypatch: pytest.MonkeyPatch, deterministic_keypair: KeyPair
):
    monkeypatch.setenv("TEST_AGENT_KEY", deterministic_keypair.export_private_key_pem())
    loaded = KeyPair.from_env("TEST_AGENT_KEY")
    assert loaded.fingerprint == deterministic_keypair.fingerprint

    # 64-byte NaCl format (seed + pub)
    nacl_bytes = deterministic_keypair.export_private_key_bytes() + deterministic_keypair.public_key_bytes
    loaded_nacl = KeyPair.from_bytes(nacl_bytes)
    assert loaded_nacl.fingerprint == deterministic_keypair.fingerprint

    with pytest.raises(CryptographicError):
        KeyPair.from_env("MISSING_ENV_VAR_XYZ")

    with pytest.raises(CryptographicError):
        KeyPair.from_base64("not-valid-key")

    with pytest.raises(CryptographicError):
        parse_public_key_bytes("invalid-pub-key")


def test_callback_signer_and_bytecript_verification(deterministic_keypair: KeyPair):
    signer = CallbackSigner(
        public_key=deterministic_keypair.public_key,
        sign_fn=lambda data: deterministic_keypair.sign_bytes(data),
    )
    assert signer.fingerprint == deterministic_keypair.fingerprint
    sig = signer.sign("payload-bytes")
    assert verify_signature(signer.public_key, "payload-bytes", sig) is True

    # Offline Bytecript signature verification
    import json

    unsigned = {
        "type": "Bytecript",
        "version": 1,
        "agentId": "agent_1",
        "agentName": "Test Agent",
        "byteNetwork": "developer-devtools",
        "residence": "devtools.descript.id",
        "status": "active",
        "credentials": [],
        "issuedAt": "2026-12-02T12:00:00Z",
        "controllerVerified": True,
    }
    canonical = json.dumps(unsigned, sort_keys=True, separators=(",", ":"), ensure_ascii=False)
    doc = {
        **unsigned,
        "issuerPublicKey": deterministic_keypair.public_key,
        "signature": deterministic_keypair.sign(canonical, encoding="hex"),
    }
    assert verify_bytecript_signature(doc) is True
    tampered = dict(doc, status="revoked")
    assert verify_bytecript_signature(tampered) is False
