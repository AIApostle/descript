"""End-to-end challenge-response authentication flow between an Agent and a Relying Platform."""

from __future__ import annotations

import os

from descript import Descript, generate_keypair


def main() -> None:
    api_key = os.environ["DESCRIPT_API_KEY"]
    environment = os.getenv("DESCRIPT_ENVIRONMENT", "development")
    audience = os.getenv("DESCRIPT_PLATFORM_DOMAIN", "demobank.example.com")

    # 1. Agent runtime generates its Ed25519 keypair locally
    agent_keypair = generate_keypair()

    with Descript(api_key=api_key, environment=environment) as client:  # type: ignore[arg-type]
        networks = client.networks.list()
        agent = client.agents.create(
            name="GetWell Triage Agent",
            byte_network=networks[0].slug,
            public_key=agent_keypair.public_key,
            capabilities=["triage:read"],
        )

        # 2. Platform initiates challenge bound to Agent ID & audience
        challenge = client.authentication.create_request(
            agent_id=agent.id,
            audience=audience,
        )

        # 3. Agent verifies audience & signs challenge locally
        proof = client.authentication.sign_challenge(
            challenge,
            agent_keypair,
            agent_id=agent.id,
            expected_audience=audience,
        )

        # 4. Platform submits proof to Descript for single-use verification
        result = client.authentication.verify(
            proof,
            expected_audience=audience,
            raise_on_failure=True,
        )
        print(
            f"Verified identity: agent_id={result.agent_id}, "
            f"network={result.byte_network}, verified_at={result.verified_at.isoformat()}"
        )


if __name__ == "__main__":
    main()
