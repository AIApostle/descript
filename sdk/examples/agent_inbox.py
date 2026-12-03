"""Poll an agent's programmatic Descript Inbox for platform authentication requests."""

from __future__ import annotations

import os

from descript import Descript


def main() -> None:
    agent_id = os.environ["DESCRIPT_AGENT_ID"]
    private_key = os.environ["DESCRIPT_AGENT_PRIVATE_KEY"]
    environment = os.getenv("DESCRIPT_ENVIRONMENT", "production")

    with Descript(environment=environment) as client:  # type: ignore[arg-type]
        requests = client.inbox.list(agent_id, private_key, status="pending")
        print(f"Pending platform auth requests: {len(requests)}")
        for item in requests:
            challenge = item.to_challenge()
            print(
                f"  - {item.id}: platform={item.platformName} audience={item.audience} "
                f"purpose={challenge.purpose} expires={challenge.expiresAt.isoformat()}"
            )


if __name__ == "__main__":
    main()
