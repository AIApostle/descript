"""Register a platform and show its one-time server-side credential."""

from __future__ import annotations

import os

from descript import Descript


def main() -> None:
    api_key = os.environ["DESCRIPT_API_KEY"]
    environment = os.getenv("DESCRIPT_ENVIRONMENT", "development")
    platform_name = os.getenv("DESCRIPT_PLATFORM_NAME", "DemoBank")
    platform_domain = os.getenv("DESCRIPT_PLATFORM_DOMAIN", "demobank.example.com")
    platform_slug = os.getenv("DESCRIPT_PLATFORM_SLUG", "demobank")

    with Descript(api_key=api_key, environment=environment) as client:  # type: ignore[arg-type]
        platform, credential = client.platforms.create(
            name=platform_name,
            slug=platform_slug,
            domain=platform_domain,
            allowed_audiences=[platform_domain],
            scopes=["challenges:create", "challenges:verify"],
        )
        if credential.client_secret is None:
            raise RuntimeError("The platform secret was not returned")

        print(f"Platform registered: {platform.id}")
        print(f"Client ID: {credential.client_id}")
        print("Save this client secret in a server-side secret manager. It will not be shown again:")
        print(credential.client_secret)


if __name__ == "__main__":
    main()
