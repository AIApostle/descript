"""Platform-side challenge creation and cryptographic proof verification."""

from __future__ import annotations

import os

from descript import Descript, KeyPair


def main() -> None:
    api_key = os.environ["DESCRIPT_API_KEY"]
    agent_id = os.environ["DESCRIPT_AGENT_ID"]
    audience = os.getenv("DESCRIPT_PLATFORM_DOMAIN", "demobank.example.com")
    environment = os.getenv("DESCRIPT_ENVIRONMENT", "development")

    with Descript(api_key=api_key, environment=environment) as platform_client:  # type: ignore[arg-type]
        challenge = platform_client.authentication.create_request(
            agent_id=agent_id,
            audience=audience,
        )
        # In production, the agent signs with its own private key and sends `proof` to the platform.
        agent_key = KeyPair.from_env("DESCRIPT_AGENT_PRIVATE_KEY")
        proof = platform_client.authentication.sign_challenge(
            challenge,
            agent_key,
            expected_audience=audience,
        )

        result = platform_client.authentication.verify(proof, expected_audience=audience)
        print(f"Authenticated={result.authenticated} agent={result.agent_id} status={result.status}")


if __name__ == "__main__":
    main()
