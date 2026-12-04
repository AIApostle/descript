from __future__ import annotations

import os
from dataclasses import dataclass

from dotenv import load_dotenv

load_dotenv()


@dataclass(frozen=True)
class Settings:
    nickel_api_url: str
    nickel_audience: str
    descript_api_key: str
    descript_api_url: str | None
    descript_agent_id: str
    descript_agent_address: str
    descript_private_key: str
    descript_environment: str
    descript_auto_register: bool
    descript_network: str
    descript_residence: str
    google_api_key: str
    gemini_default_model: str
    descript_private_key_file: str = ".nickel-agent/agent-key.pem"
    descript_identity_file: str = ".nickel-agent/identity.json"
    nickie_database_url: str = ""
    nickie_token_secret: str = ""
    nickie_cors_origins: tuple[str, ...] = ()

    @classmethod
    def from_env(cls) -> "Settings":
        return cls(
            nickel_api_url=os.getenv("NICKEL_API_URL", "http://localhost:8001").rstrip("/"),
            nickel_audience=os.getenv("NICKEL_AUDIENCE", "nickel.example.com"),
            descript_api_key=os.getenv("DESCRIPT_API_KEY", ""),
            descript_api_url=os.getenv("DESCRIPT_API_URL") or None,
            descript_agent_id=os.getenv("DESCRIPT_AGENT_ID", ""),
            descript_agent_address=os.getenv("DESCRIPT_AGENT_ADDRESS", ""),
            descript_private_key=os.getenv("DESCRIPT_AGENT_PRIVATE_KEY", ""),
            descript_environment=os.getenv("DESCRIPT_ENVIRONMENT", "development"),
            descript_auto_register=os.getenv("DESCRIPT_AUTO_REGISTER", "false").lower() == "true",
            descript_network=os.getenv("DESCRIPT_NETWORK", "atlas"),
            descript_residence=os.getenv("DESCRIPT_RESIDENCE", "nickel-assistant"),
            google_api_key=os.getenv("GOOGLE_API_KEY", "") or os.getenv("GEMINI_API_KEY", ""),
            gemini_default_model=os.getenv("GEMINI_DEFAULT_MODEL", ""),
            nickie_database_url=os.getenv("NICKIE_DATABASE_URL", ""),
            nickie_token_secret=os.getenv("NICKIE_TOKEN_SECRET", ""),
            nickie_cors_origins=tuple(
                origin.strip()
                for origin in os.getenv(
                    "NICKIE_CORS_ORIGINS",
                    "http://localhost:5174,http://127.0.0.1:5174,http://localhost:3000,http://127.0.0.1:3000,https://usenickie.vercel.app",
                ).split(",")
                if origin.strip()
            ),
            descript_private_key_file=os.getenv(
                "DESCRIPT_AGENT_PRIVATE_KEY_FILE",
                ".nickel-agent/agent-key.pem",
            ),
            descript_identity_file=os.getenv(
                "DESCRIPT_AGENT_IDENTITY_FILE",
                ".nickel-agent/identity.json",
            ),
        )
