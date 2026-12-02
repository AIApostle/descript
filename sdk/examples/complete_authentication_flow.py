"""End-to-end challenge-response authentication flow between an Agent and a Relying Platform."""

from __future__ import annotations

import os
import uuid

from descript import Descript, generate_keypair


def main() -> None:
    api_key = os.environ["DESCRIPT_API_KEY"]
    environment = os.getenv("DESCRIPT_ENVIRONMENT", "development")
    audience = os.getenv("DESCRIPT_PLATFORM_DOMAIN", "demobank.example.com")
    platform_slug = os.getenv("DESCRIPT_PLATFORM_SLUG", "example-bank")

    # 1. Agent keypair and Residence are created locally and reserved by Descript.
    agent_keypair = generate_keypair()
    platform_credentials: tuple[str, str, str]

    with Descript(api_key=api_key, environment=environment) as client:  # type: ignore[arg-type]
        networks = client.networks.list()
        agent = client.agents.create(
            name="GetWell Triage Agent",
            byte_network=networks[0].slug,
            residence=f"getwell-{uuid.uuid4().hex[:8]}",
            public_key=agent_keypair.public_key,
            capabilities=["triage:read"],
        )

        platform, credential = client.platforms.create(
            name="Example Bank",
            slug=platform_slug,
            domain=audience,
            allowed_audiences=[audience],
        )
        if credential.clientSecret is None:
            raise RuntimeError("The platform secret was not returned")
        platform_credentials = (platform.id, credential.clientId, credential.clientSecret)

        # 2. The registered platform requests authentication with its own credentials.
        with Descript(
            environment=environment,  # type: ignore[arg-type]
            platform_id=platform.id,
            platform_client_id=credential.clientId,
            platform_client_secret=credential.clientSecret,
        ) as platform_client:
            challenge = platform_client.authentication.create_request(
                agent_address=agent.address,
                audience=audience,
                purpose="account_access",
            )

        # 3. Agent-owned credentials retrieve and sign the challenge from the Inbox.
        inbox_items = client.inbox.list_auth_requests(agent.id, agent_keypair)
        inbox_challenge = next(
            (item.to_challenge() for item in inbox_items if item.challengeId == challenge.challengeId),
            None,
        )
        if inbox_challenge is None:
            raise RuntimeError("Authentication challenge was not delivered to the agent Inbox")

        proof = client.authentication.sign_challenge(
            inbox_challenge,
            agent_keypair,
            agent_id=agent.id,
            expected_audience=audience,
            require_audience=True,
        )

    # 4. Platform credentials, not developer credentials, verify the proof.
    platform_id, client_id, client_secret = platform_credentials
    with Descript(
        environment=environment,  # type: ignore[arg-type]
        platform_id=platform_id,
        platform_client_id=client_id,
        platform_client_secret=client_secret,
    ) as platform_client:
        result = platform_client.authentication.verify(
            proof,
            expected_audience=audience,
            expected_agent_id=agent.id,
            raise_on_failure=True,
        )
    print(
        f"Verified identity: agent_id={result.agent_id}, "
        f"network={result.byte_network}, verified_at={result.verified_at.isoformat()}"
    )


if __name__ == "__main__":
    main()
