"""Register an AI agent using a locally generated Ed25519 keypair."""

from __future__ import annotations

import os
import uuid

from descript import Descript, generate_keypair


def main() -> None:
    api_key = os.environ["DESCRIPT_API_KEY"]
    environment = os.getenv("DESCRIPT_ENVIRONMENT", "development")

    # Generate keypair locally; private key stays in this process/environment
    keypair = generate_keypair()

    with Descript(api_key=api_key, environment=environment) as client:  # type: ignore[arg-type]
        networks = client.networks.list()
        if not networks:
            raise RuntimeError("No Byte Networks found on Descript server")

        network_slug = networks[0].slug
        agent = client.agents.create(
            name="Example Worker Agent",
            byte_network=network_slug,
            residence=os.getenv(
                "DESCRIPT_AGENT_RESIDENCE",
                f"example-worker-{uuid.uuid4().hex[:8]}",
            ),
            public_key=keypair.public_key,
            description="Registered via descript-sdk",
            capabilities=["tools:execute", "auth:challenge"],
        )
        print(f"Agent created: id={agent.id} network={agent.byte_network} residence={agent.residence}")
        print(f"Public key fingerprint: {keypair.formatted_fingerprint}")


if __name__ == "__main__":
    main()
