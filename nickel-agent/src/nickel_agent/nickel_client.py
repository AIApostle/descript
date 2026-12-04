from __future__ import annotations

from typing import Any

import httpx


class NickelClient:
    def __init__(self, base_url: str, agent_session: str | None = None) -> None:
        self.base_url = base_url.rstrip("/")
        self.agent_session = agent_session

    def _headers(self) -> dict[str, str]:
        return {"Authorization": f"Bearer {self.agent_session}"} if self.agent_session else {}

    def authenticate(self, proof: dict[str, Any]) -> dict[str, Any]:
        with httpx.Client(timeout=15) as client:
            response = client.post(
                f"{self.base_url}/api/v1/agents/authenticate/verify",
                json={"proof": proof},
            )
            response.raise_for_status()
            return response.json()

    def get(self, path: str) -> Any:
        with httpx.Client(timeout=15) as client:
            response = client.get(f"{self.base_url}{path}", headers=self._headers())
            response.raise_for_status()
            return response.json()

    def get_customer_tenant(self) -> str:
        session = self.get("/api/v1/agent/session")
        customer_id = session.get("customer_id") if isinstance(session, dict) else None
        if not isinstance(customer_id, str) or not customer_id:
            raise RuntimeError("Nickel returned an invalid agent session")
        return customer_id

    def post(self, path: str, body: dict[str, Any]) -> Any:
        with httpx.Client(timeout=15) as client:
            response = client.post(f"{self.base_url}{path}", json=body, headers=self._headers())
            response.raise_for_status()
            return response.json()
