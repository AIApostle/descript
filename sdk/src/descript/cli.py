from __future__ import annotations

import argparse
import json
from pathlib import Path

from .client import Descript
from .config import DEVELOPMENT_BASE_URL, PRODUCTION_BASE_URL, Environment
from .crypto import generate_keypair, verify_bytecript_signature


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(prog="descript", description="Descript AI Agent Identity CLI")
    sub = parser.add_subparsers(dest="command", required=True)

    health_p = sub.add_parser("health", help="Check Descript API and database health")
    health_p.add_argument("--base-url", default=PRODUCTION_BASE_URL)
    health_p.add_argument(
        "--dev", action="store_true", help=f"Target local dev backend ({DEVELOPMENT_BASE_URL})"
    )

    keygen_p = sub.add_parser("keygen", help="Generate a new Ed25519 keypair locally")
    keygen_p.add_argument("--out", help="Write PKCS#8 private key PEM to file (chmod 600)")
    keygen_p.add_argument(
        "--show-private",
        action="store_true",
        help="Print private key PEM to stdout (only use in interactive setup)",
    )

    lookup_p = sub.add_parser("lookup", help="Fetch public Bytecript profile for an agent ID")
    lookup_p.add_argument("agent_id")
    lookup_p.add_argument("--base-url", default=PRODUCTION_BASE_URL)
    lookup_p.add_argument(
        "--dev", action="store_true", help=f"Target local dev backend ({DEVELOPMENT_BASE_URL})"
    )

    verify_p = sub.add_parser("verify-bytecript", help="Verify an exported Bytecript JSON file offline")
    verify_p.add_argument("file")

    args = parser.parse_args(argv)

    if args.command == "health":
        target_url = DEVELOPMENT_BASE_URL if args.dev else args.base_url
        env: Environment | None = "development" if args.dev else None
        with Descript(base_url=target_url, environment=env) as client:
            status = client.health()
            print(json.dumps(status.model_dump(mode="json"), indent=2))
            return 0 if status.status == "ok" and status.databaseConnected else 1

    if args.command == "keygen":
        kp = generate_keypair()
        if args.out:
            out_path = kp.save_pem(args.out)
            print(f"Saved private key to {out_path} (chmod 600)")
        elif args.show_private:
            print(kp.export_private_key_pem())
        else:
            print("Private key NOT printed. Pass --out <file.pem> or --show-private to export it.")
        print(f"Public Key (Base64): {kp.public_key}")
        print(f"Fingerprint (SHA256): {kp.formatted_fingerprint}")
        return 0

    if args.command == "lookup":
        target_url = DEVELOPMENT_BASE_URL if args.dev else args.base_url
        env_lookup: Environment | None = "development" if args.dev else None
        with Descript(base_url=target_url, environment=env_lookup) as client:
            agent = client.agents.get_public(args.agent_id)
            print(json.dumps(agent.model_dump(mode="json"), indent=2))
        return 0

    if args.command == "verify-bytecript":
        doc = json.loads(Path(args.file).read_text(encoding="utf-8"))
        valid = verify_bytecript_signature(doc)
        print("Signature valid:" if valid else "Signature INVALID!", valid)
        return 0 if valid else 1

    return 1
