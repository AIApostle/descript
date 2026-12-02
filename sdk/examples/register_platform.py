"""Demonstrate platform registration check and live OTP session initiation."""

from __future__ import annotations

import os

from descript import Descript, UnsupportedBackendOperationError


def main() -> None:
    api_key = os.environ["DESCRIPT_API_KEY"]
    environment = os.getenv("DESCRIPT_ENVIRONMENT", "development")
    platform_name = os.getenv("DESCRIPT_PLATFORM_NAME", "DemoBank")
    platform_domain = os.getenv("DESCRIPT_PLATFORM_DOMAIN", "demobank.example.com")

    with Descript(api_key=api_key, environment=environment) as client:  # type: ignore[arg-type]
        # 1. Persistent /api/v1/platforms registration (pending backend dependency)
        try:
            client.platforms.create(name=platform_name, slug="demobank", domain=platform_domain)
        except UnsupportedBackendOperationError as exc:
            print(f"[Backend dependency] {exc}")

        # 2. Live /api/v1/auth/platform/code/request session initiation
        session = client.authentication.request_code(
            platform_name=platform_name,
            platform_domain=platform_domain,
            scopes=["account:read"],
            agent_id=os.getenv("DESCRIPT_AGENT_ID"),
        )
        print(f"Created OTP auth session: id={session.auth_session_id} code={session.user_code}")


if __name__ == "__main__":
    main()
