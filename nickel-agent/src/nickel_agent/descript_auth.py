from __future__ import annotations

import json
import os
from pathlib import Path
from typing import Any

from descript import Descript, KeyPair

from .config import Settings


class DescriptAgentAuthenticator:
    def __init__(self, settings: Settings) -> None:
        self.settings = settings

    def _client(self) -> Descript:
        kwargs: dict[str, Any] = {
            "api_key": self.settings.descript_api_key or None,
            "environment": self.settings.descript_environment,
        }
        if self.settings.descript_api_url:
            kwargs["base_url"] = self.settings.descript_api_url
        return Descript(**kwargs)

    def _keypair(self) -> KeyPair:
        if self.settings.descript_private_key:
            return KeyPair.from_string(self.settings.descript_private_key)
        key_file = Path(self.settings.descript_private_key_file).expanduser()
        if key_file.is_file():
            return KeyPair.from_file(key_file)
        raise RuntimeError(
            "Set DESCRIPT_AGENT_PRIVATE_KEY or enable auto-registration to create a local key"
        )

    def identity(self) -> dict[str, str]:
        if self.settings.descript_agent_id:
            return {
                "agent_id": self.settings.descript_agent_id,
                "agent_address": self.settings.descript_agent_address,
            }
        state_file = Path(self.settings.descript_identity_file).expanduser()
        if not state_file.is_file():
            raise RuntimeError("DESCRIPT_AGENT_ID is required unless auto-registration is enabled")
        try:
            state = json.loads(state_file.read_text(encoding="utf-8"))
            agent_id = state["agent_id"]
            agent_address = state["agent_address"]
        except (OSError, KeyError, json.JSONDecodeError) as exc:
            raise RuntimeError(f"Unable to read Descript identity state at {state_file}") from exc
        return {
            "agent_id": agent_id,
            "agent_address": agent_address,
        }

    def register_if_needed(self) -> dict[str, str]:
        if self.settings.descript_agent_id or Path(self.settings.descript_identity_file).expanduser().is_file():
            return self.identity()
        if not self.settings.descript_auto_register:
            raise RuntimeError("DESCRIPT_AGENT_ID is required unless auto-registration is enabled")

        key_file = Path(self.settings.descript_private_key_file).expanduser()
        if self.settings.descript_private_key or key_file.is_file():
            keypair = self._keypair()
        else:
            keypair = KeyPair.generate()
            key_file.parent.mkdir(mode=0o700, parents=True, exist_ok=True)
            keypair.save_pem(key_file)
            os.chmod(key_file, 0o600)
        with self._client() as client:
            agent = client.agents.create(
                name="Nickie",
                public_key=keypair.public_key,
                byte_network=self.settings.descript_network,
                residence=self.settings.descript_residence,
                description="Independent financial AI agent that uses Nickel as a banking provider.",
                agent_type="assistant",
                framework="strands",
                capabilities=[
                    "accounts:open",
                    "accounts:read",
                    "balances:read",
                    "transactions:read",
                    "beneficiaries:read",
                    "transfers:prepare",
                ],
            )
        identity = {"agent_id": agent.id, "agent_address": agent.address}
        identity_file = Path(self.settings.descript_identity_file).expanduser()
        identity_file.parent.mkdir(mode=0o700, parents=True, exist_ok=True)
        identity_file.write_text(json.dumps(identity), encoding="utf-8")
        os.chmod(identity_file, 0o600)
        return identity

    def authenticate_pending_requests(self, challenge_id: str) -> list[dict[str, Any]]:
        identity = self.identity()
        keypair = self._keypair()
        signed: list[dict[str, Any]] = []
        with self._client() as client:
            requests = client.inbox.list_auth_requests(identity["agent_id"], keypair, status="pending")
            for item in requests:
                if item.challengeId != challenge_id:
                    continue
                challenge = item.to_challenge()
                proof = client.authentication.sign_challenge(
                    challenge,
                    keypair,
                    agent_id=identity["agent_id"],
                    expected_audience=self.settings.nickel_audience,
                    require_audience=True,
                )
                signed.append(proof.model_dump(mode="json", by_alias=True))
        if len(signed) != 1:
            raise RuntimeError("The Nickel authentication challenge was not found in the agent Inbox")
        return signed
