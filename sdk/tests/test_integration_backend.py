from __future__ import annotations

import json
from pathlib import Path

import httpx
import pytest

from descript import (
    AsyncDescript,
    AuthorizationError,
    ConflictError,
    verify_bytecript_signature,
)

pytestmark = pytest.mark.integration


@pytest.mark.asyncio
async def test_async_sdk_against_fastapi_backend(tmp_path: Path, monkeypatch: pytest.MonkeyPatch):
    """Run full SDK E2E verification against an in-process Descript FastAPI app if available."""
    import sys

    backend_src = Path(__file__).resolve().parents[2] / "backend" / "src"
    if not backend_src.exists():
        pytest.skip("Descript backend source tree not present")
    sys.path.insert(0, str(backend_src))

    pytest.importorskip("fastapi")
    pytest.importorskip("sqlalchemy")
    pytest.importorskip("aiosqlite")

    from backend.config import reset_settings_cache
    from backend.database import init_db, reset_database_engine
    from backend.main import create_app

    db_file = tmp_path / "sdk_e2e.db"
    monkeypatch.setenv("DATABASE_URL", f"sqlite+aiosqlite:///{db_file}")
    monkeypatch.setenv("JWT_SECRET", "sdk-e2e-secret-key-at-least-32-characters")
    reset_settings_cache()
    reset_database_engine(f"sqlite+aiosqlite:///{db_file}")
    await init_db()

    app = create_app()
    transport = httpx.ASGITransport(app=app)
    async with (
        httpx.AsyncClient(transport=transport, base_url="http://testserver") as http,
        AsyncDescript(base_url="http://testserver", environment="development", http_client=http) as client,
    ):
        health = await client.health()
        assert health.status == "ok"
        assert health.database_connected is True

        session = await client.auth.signup("sdk@example.com", "SuperSecurePass123!", name="SDK User")
        assert session.user.email == "sdk@example.com"

        api_key = await client.credentials.create_api_key("CI Runner")
        assert api_key.secret is not None
        client.set_token(None)
        client.set_api_key(api_key.secret)

        networks = await client.networks.list()
        assert len(networks) >= 1
        target_network = networks[0].slug

        agent, kp1 = await client.agents.create_with_generated_key(
            name="SDK Bot",
            description="Created from reworked Python SDK",
            byte_network=target_network,
            residence="sdk-bot",
            capabilities=["sign", "verify"],
        )
        assert agent.id.startswith("agent_")
        assert agent.bytecript is not None
        assert verify_bytecript_signature(agent.bytecript) is True
        assert json.loads(agent.bytecript.model_dump_json())["agentId"] == agent.id

        with pytest.raises(ConflictError):
            await client.agents.create(
                name="SDK Bot",
                public_key=kp1.public_key,
                byte_network=target_network,
                residence="sdk-bot",
            )

        platform, plt_cred = await client.platforms.create(
            name="Bytebank",
            slug="bytebank",
            allowed_audiences=["bytebank"],
        )
        async with AsyncDescript(
            base_url="http://testserver",
            environment="development",
            platform_client_id=plt_cred.clientId,
            platform_client_secret=plt_cred.clientSecret,
            http_client=http,
        ) as platform_client:
            auth_res = await platform_client.authentication.authenticate_with_platform(
                agent.id, kp1, audience="bytebank"
            )
            assert auth_res.authenticated is True
            assert auth_res.platformId == platform.id

            cred2, kp2 = await client.credentials.rotate_with_generated_key(agent.id)
            assert cred2.status == "active"

            assert (
                await platform_client.authentication.authenticate_with_platform(
                    agent.id, kp1, audience="bytebank"
                )
            ).verified is False
            assert (
                await platform_client.authentication.authenticate_with_platform(
                    agent.id, kp2, audience="bytebank"
                )
            ).verified is True

            bc_res = await client.authentication.verify_bytecript(agent.bytecript)
            assert bc_res.verified is True
            assert bc_res.liveStatus == "active"

            await client.agents.suspend(agent.id, reason="Maintenance")
            with pytest.raises(AuthorizationError):
                await platform_client.authentication.create_request(
                    agent_id=agent.id, audience="bytebank"
                )
