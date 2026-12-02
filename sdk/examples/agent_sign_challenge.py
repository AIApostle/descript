"""Sign a Descript authentication challenge locally using the agent's Ed25519 private key."""

from __future__ import annotations

import os

from descript import Descript, KeyPair


def main() -> None:
    api_key = os.environ["DESCRIPT_API_KEY"]
    agent_id = os.environ["DESCRIPT_AGENT_ID"]
    keypair = KeyPair.from_env("DESCRIPT_AGENT_PRIVATE_KEY")
    environment = os.getenv("DESCRIPT_ENVIRONMENT", "development")
    audience = os.getenv("DESCRIPT_PLATFORM_DOMAIN", "demobank.example.com")

    with Descript(api_key=api_key, environment=environment) as client:  # type: ignore[arg-type]
        challenge = client.authentication.create_request(agent_id=agent_id, audience=audience)
        proof = client.authentication.sign_challenge(
            challenge,
            keypair,
            agent_id=agent_id,
            expected_audience=audience,
        )
        print("Signed proof JSON ready for platform submission:")
        print(proof.to_json())


if __name__ == "__main__":
    main()
