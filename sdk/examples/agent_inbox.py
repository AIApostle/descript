"""Poll an agent's programmatic Descript inbox for messages and pending auth requests."""

from __future__ import annotations

import os

from descript import Descript


def main() -> None:
    api_key = os.environ["DESCRIPT_API_KEY"]
    agent_id = os.environ["DESCRIPT_AGENT_ID"]
    environment = os.getenv("DESCRIPT_ENVIRONMENT", "development")

    with Descript(api_key=api_key, environment=environment) as client:  # type: ignore[arg-type]
        pending_auth = client.inbox.list_pending_auth_requests(agent_id=agent_id)
        print(f"Pending platform auth requests: {len(pending_auth)}")
        for req in pending_auth:
            print(f"  - {req.user_code} from {req.platformName} ({req.platformDomain})")

        messages = client.inbox.list_messages(agent_id=agent_id, box="inbox")
        print(f"Inbox messages: {len(messages)}")
        for msg in messages:
            print(f"  - [{msg.status}] {msg.id}: {msg.subject or '(no subject)'}")


if __name__ == "__main__":
    main()
