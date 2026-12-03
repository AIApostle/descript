from __future__ import annotations

import builtins
from typing import Any
from urllib.parse import quote

from .crypto.keys import KeyPair, parse_public_key_bytes
from .exceptions import ValidationError
from .models.agent import Agent, AgentStatus, AuditEvent, Bytecript
from .models.residence import ResidenceAvailability, normalize_residence
from .transport.http import AsyncTransport, SyncTransport


def _validate_agent_create_inputs(
    *,
    name: str,
    public_key: str,
    byte_network: str,
    residence: str,
) -> None:
    _validate_agent_identity_inputs(name=name, byte_network=byte_network, residence=residence)
    parse_public_key_bytes(public_key)


def _validate_agent_identity_inputs(*, name: str, byte_network: str, residence: str) -> None:
    if not name or not name.strip():
        raise ValidationError("Agent display name is required", code="INVALID_AGENT_NAME")
    if not byte_network or not byte_network.strip():
        raise ValidationError("byte_network slug is required", code="INVALID_NETWORK")
    normalize_residence(residence)


def _reject_immutable_update_fields(extra_kwargs: dict[str, Any]) -> None:
    forbidden = {"residence", "byte_network", "byteNetwork", "network", "id", "agent_id"}
    present = forbidden.intersection(extra_kwargs.keys())
    if present:
        joined = ", ".join(sorted(present))
        raise ValidationError(
            f"Cannot update immutable agent identity field(s): {joined}. "
            "An agent's ID, Network, and Residence are permanently bound at registration.",
            code="IMMUTABLE_IDENTITY_FIELD",
        )
    if extra_kwargs:
        unknown = ", ".join(sorted(extra_kwargs.keys()))
        raise TypeError(f"update() got unexpected keyword argument(s): {unknown}")


class SyncAgentsResource:
    """Manage AI Agent identities, credentials, statuses, and Bytecript records."""

    def __init__(self, transport: SyncTransport) -> None:
        self._t = transport

    def list(
        self,
        *,
        status: AgentStatus | None = None,
        byte_network: str | None = None,
        search: str | None = None,
    ) -> list[Agent]:
        params = {
            k: v
            for k, v in {"status": status, "byteNetwork": byte_network, "search": search}.items()
            if v is not None
        }
        rows = self._t.request("GET", "/agents", params=params)
        return [Agent.model_validate(row) for row in rows]

    def get(self, agent_id: str) -> Agent:
        return Agent.model_validate(self._t.request("GET", f"/agents/{agent_id}"))

    def get_public(self, agent_id: str) -> Agent:
        return Agent.model_validate(self._t.request("GET", f"/public/agents/{agent_id}"))

    def resolve(self, address: str) -> Agent:
        """Resolve an agent by permanent address (e.g. ``getwell@atlas.descript.id``)."""
        if not address or "@" not in address:
            raise ValidationError(
                "Agent address must be formatted as '<residence>@<network-domain>'",
                code="INVALID_AGENT_ADDRESS",
            )
        return Agent.model_validate(
            self._t.request("GET", "/agents/resolve", params={"address": address.strip()})
        )

    def check_residence(self, byte_network: str, residence: str) -> ResidenceAvailability:
        """Check whether a Residence is available in the requested Network."""
        if not byte_network.strip():
            raise ValidationError("byte_network slug is required", code="INVALID_NETWORK")
        return ResidenceAvailability.model_validate(
            self._t.request(
                "GET",
                f"/networks/{quote(byte_network.strip(), safe='')}/residences/availability",
                params={"name": normalize_residence(residence)},
            )
        )

    def create(
        self,
        *,
        name: str,
        public_key: str,
        byte_network: str,
        residence: str,
        description: str | None = None,
        agent_type: str | None = None,
        framework: str | None = None,
        capabilities: builtins.list[str] | None = None,
        public_metadata: dict[str, Any] | None = None,
        credential_label: str | None = "Primary Key",
        idempotency_key: str | None = None,
    ) -> Agent:
        """Register a new AI agent with an externally controlled Ed25519 public key.

        Only the public key is transmitted; private keys must remain with the agent/controller.
        """
        _validate_agent_create_inputs(
            name=name,
            public_key=public_key,
            byte_network=byte_network,
            residence=residence,
        )
        payload: dict[str, Any] = {
            "name": name,
            "description": description,
            "byteNetwork": byte_network,
            "publicKey": public_key,
            "algorithm": "ed25519",
            "agentType": agent_type,
            "framework": framework,
            "capabilities": capabilities or [],
            "publicMetadata": public_metadata or {},
            "credentialLabel": credential_label,
        }
        payload["residence"] = normalize_residence(residence)

        return Agent.model_validate(
            self._t.request("POST", "/agents", json=payload, idempotency_key=idempotency_key)
        )

    def create_with_generated_key(
        self,
        *,
        name: str,
        byte_network: str,
        residence: str,
        description: str | None = None,
        agent_type: str | None = None,
        framework: str | None = None,
        capabilities: builtins.list[str] | None = None,
        public_metadata: dict[str, Any] | None = None,
        idempotency_key: str | None = None,
    ) -> tuple[Agent, KeyPair]:
        """Generate an Ed25519 keypair locally and register only the public key with Descript."""
        keypair = KeyPair.generate()
        agent = self.create(
            name=name,
            public_key=keypair.public_key,
            byte_network=byte_network,
            residence=residence,
            description=description,
            agent_type=agent_type,
            framework=framework,
            capabilities=capabilities,
            public_metadata=public_metadata,
            idempotency_key=idempotency_key,
        )
        return agent, keypair

    def create_with_server_generated_key(
        self,
        *,
        name: str,
        byte_network: str,
        residence: str,
        description: str | None = None,
        agent_type: str | None = None,
        framework: str | None = None,
        capabilities: builtins.list[str] | None = None,
        public_metadata: dict[str, Any] | None = None,
    ) -> tuple[Agent, KeyPair]:
        """Create an identity, then provision a key server-side and return it once.

        Local key generation via :meth:`create_with_generated_key` is preferred for
        production agents. This convenience flow uses the backend's one-time
        private-key response and never stores the private key server-side.
        """
        _validate_agent_identity_inputs(name=name, byte_network=byte_network, residence=residence)
        payload = {
            "name": name,
            "description": description,
            "byteNetwork": byte_network,
            "residence": normalize_residence(residence),
            "agentType": agent_type,
            "framework": framework,
            "capabilities": capabilities or [],
            "publicMetadata": public_metadata or {},
        }
        result = self._t.request("POST", "/agents/register", json=payload)
        return Agent.model_validate(result["agent"]), KeyPair.from_pem(result["privateKeyPem"])

    def update(
        self,
        agent_id: str,
        *,
        name: str | None = None,
        description: str | None = None,
        agent_type: str | None = None,
        framework: str | None = None,
        capabilities: builtins.list[str] | None = None,
        public_metadata: dict[str, Any] | None = None,
        **extra_kwargs: Any,
    ) -> Agent:
        """Update mutable agent metadata. Name, Network, Residence, and IDs remain permanent."""
        if name is not None:
            raise ValidationError(
                "Cannot update immutable agent identity field: name. Agent name is bound to its Residence.",
                code="IMMUTABLE_IDENTITY_FIELD",
            )
        _reject_immutable_update_fields(extra_kwargs)
        payload = {
            k: v
            for k, v in {
                "name": name,
                "description": description,
                "agentType": agent_type,
                "framework": framework,
                "capabilities": capabilities,
                "publicMetadata": public_metadata,
            }.items()
            if v is not None
        }
        return Agent.model_validate(self._t.request("PATCH", f"/agents/{agent_id}", json=payload))

    def set_status(self, agent_id: str, status: AgentStatus, *, reason: str | None = None) -> Agent:
        return Agent.model_validate(
            self._t.request("PATCH", f"/agents/{agent_id}/status", json={"status": status, "reason": reason})
        )

    def suspend(self, agent_id: str, *, reason: str | None = None) -> Agent:
        return self.set_status(agent_id, "suspended", reason=reason)

    def reactivate(self, agent_id: str, *, reason: str | None = None) -> Agent:
        return self.set_status(agent_id, "active", reason=reason)

    def revoke(self, agent_id: str, *, reason: str | None = None) -> Agent:
        return self.set_status(agent_id, "revoked", reason=reason)

    def delete(self, agent_id: str) -> None:
        self._t.request("DELETE", f"/agents/{agent_id}")

    def get_bytecript(self, agent_id: str) -> Bytecript:
        return Bytecript.model_validate(self._t.request("GET", f"/agents/{agent_id}/bytecript"))

    def get_audit(self, agent_id: str) -> builtins.list[AuditEvent]:
        rows = self._t.request("GET", f"/agents/{agent_id}/audit")
        return [AuditEvent.model_validate(row) for row in rows]


class AsyncAgentsResource:
    """Asynchronous manager for AI Agent identities, credentials, and statuses."""

    def __init__(self, transport: AsyncTransport) -> None:
        self._t = transport

    async def list(
        self,
        *,
        status: AgentStatus | None = None,
        byte_network: str | None = None,
        search: str | None = None,
    ) -> list[Agent]:
        params = {
            k: v
            for k, v in {"status": status, "byteNetwork": byte_network, "search": search}.items()
            if v is not None
        }
        rows = await self._t.request("GET", "/agents", params=params)
        return [Agent.model_validate(row) for row in rows]

    async def get(self, agent_id: str) -> Agent:
        return Agent.model_validate(await self._t.request("GET", f"/agents/{agent_id}"))

    async def get_public(self, agent_id: str) -> Agent:
        return Agent.model_validate(await self._t.request("GET", f"/public/agents/{agent_id}"))

    async def resolve(self, address: str) -> Agent:
        """Resolve an agent by permanent address (e.g. ``getwell@atlas.descript.id``)."""
        if not address or "@" not in address:
            raise ValidationError(
                "Agent address must be formatted as '<residence>@<network-domain>'",
                code="INVALID_AGENT_ADDRESS",
            )
        return Agent.model_validate(
            await self._t.request("GET", "/agents/resolve", params={"address": address.strip()})
        )

    async def check_residence(self, byte_network: str, residence: str) -> ResidenceAvailability:
        if not byte_network.strip():
            raise ValidationError("byte_network slug is required", code="INVALID_NETWORK")
        data = await self._t.request(
            "GET",
            f"/networks/{quote(byte_network.strip(), safe='')}/residences/availability",
            params={"name": normalize_residence(residence)},
        )
        return ResidenceAvailability.model_validate(data)

    async def create(
        self,
        *,
        name: str,
        public_key: str,
        byte_network: str,
        residence: str,
        description: str | None = None,
        agent_type: str | None = None,
        framework: str | None = None,
        capabilities: builtins.list[str] | None = None,
        public_metadata: dict[str, Any] | None = None,
        credential_label: str | None = "Primary Key",
        idempotency_key: str | None = None,
    ) -> Agent:
        _validate_agent_create_inputs(
            name=name,
            public_key=public_key,
            byte_network=byte_network,
            residence=residence,
        )
        payload: dict[str, Any] = {
            "name": name,
            "description": description,
            "byteNetwork": byte_network,
            "publicKey": public_key,
            "algorithm": "ed25519",
            "agentType": agent_type,
            "framework": framework,
            "capabilities": capabilities or [],
            "publicMetadata": public_metadata or {},
            "credentialLabel": credential_label,
        }
        payload["residence"] = normalize_residence(residence)

        return Agent.model_validate(
            await self._t.request("POST", "/agents", json=payload, idempotency_key=idempotency_key)
        )

    async def create_with_generated_key(
        self,
        *,
        name: str,
        byte_network: str,
        residence: str,
        description: str | None = None,
        agent_type: str | None = None,
        framework: str | None = None,
        capabilities: builtins.list[str] | None = None,
        public_metadata: dict[str, Any] | None = None,
        idempotency_key: str | None = None,
    ) -> tuple[Agent, KeyPair]:
        keypair = KeyPair.generate()
        agent = await self.create(
            name=name,
            public_key=keypair.public_key,
            byte_network=byte_network,
            residence=residence,
            description=description,
            agent_type=agent_type,
            framework=framework,
            capabilities=capabilities,
            public_metadata=public_metadata,
            idempotency_key=idempotency_key,
        )
        return agent, keypair

    async def create_with_server_generated_key(
        self,
        *,
        name: str,
        byte_network: str,
        residence: str,
        description: str | None = None,
        agent_type: str | None = None,
        framework: str | None = None,
        capabilities: builtins.list[str] | None = None,
        public_metadata: dict[str, Any] | None = None,
    ) -> tuple[Agent, KeyPair]:
        """Create an identity, then provision a key server-side and return it once.

        Local key generation via :meth:`create_with_generated_key` is preferred for
        production agents. This convenience flow uses the backend's one-time
        private-key response and never stores the private key server-side.
        """
        _validate_agent_identity_inputs(name=name, byte_network=byte_network, residence=residence)
        payload = {
            "name": name,
            "description": description,
            "byteNetwork": byte_network,
            "residence": normalize_residence(residence),
            "agentType": agent_type,
            "framework": framework,
            "capabilities": capabilities or [],
            "publicMetadata": public_metadata or {},
        }
        result = await self._t.request("POST", "/agents/register", json=payload)
        return Agent.model_validate(result["agent"]), KeyPair.from_pem(result["privateKeyPem"])

    async def update(
        self,
        agent_id: str,
        *,
        name: str | None = None,
        description: str | None = None,
        agent_type: str | None = None,
        framework: str | None = None,
        capabilities: builtins.list[str] | None = None,
        public_metadata: dict[str, Any] | None = None,
        **extra_kwargs: Any,
    ) -> Agent:
        if name is not None:
            raise ValidationError(
                "Cannot update immutable agent identity field: name. Agent name is bound to its Residence.",
                code="IMMUTABLE_IDENTITY_FIELD",
            )
        _reject_immutable_update_fields(extra_kwargs)
        payload = {
            k: v
            for k, v in {
                "name": name,
                "description": description,
                "agentType": agent_type,
                "framework": framework,
                "capabilities": capabilities,
                "publicMetadata": public_metadata,
            }.items()
            if v is not None
        }
        return Agent.model_validate(await self._t.request("PATCH", f"/agents/{agent_id}", json=payload))

    async def set_status(self, agent_id: str, status: AgentStatus, *, reason: str | None = None) -> Agent:
        return Agent.model_validate(
            await self._t.request(
                "PATCH", f"/agents/{agent_id}/status", json={"status": status, "reason": reason}
            )
        )

    async def suspend(self, agent_id: str, *, reason: str | None = None) -> Agent:
        return await self.set_status(agent_id, "suspended", reason=reason)

    async def reactivate(self, agent_id: str, *, reason: str | None = None) -> Agent:
        return await self.set_status(agent_id, "active", reason=reason)

    async def revoke(self, agent_id: str, *, reason: str | None = None) -> Agent:
        return await self.set_status(agent_id, "revoked", reason=reason)

    async def delete(self, agent_id: str) -> None:
        await self._t.request("DELETE", f"/agents/{agent_id}")

    async def get_bytecript(self, agent_id: str) -> Bytecript:
        return Bytecript.model_validate(await self._t.request("GET", f"/agents/{agent_id}/bytecript"))

    async def get_audit(self, agent_id: str) -> builtins.list[AuditEvent]:
        rows = await self._t.request("GET", f"/agents/{agent_id}/audit")
        return [AuditEvent.model_validate(row) for row in rows]
