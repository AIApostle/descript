from __future__ import annotations

import asyncio
import base64
import ipaddress
import json
import logging
import socket
from datetime import UTC, datetime
from urllib.parse import urlsplit
from uuid import uuid4

import httpx
from cryptography.hazmat.primitives.asymmetric.ed25519 import Ed25519PrivateKey

from ..config import get_settings
from ..crypto import get_issuer_public_key_bytes, public_key_fingerprint

logger = logging.getLogger(__name__)


async def _check_public_destination(url: str) -> None:
    parsed = urlsplit(url)
    host = parsed.hostname or ""
    settings = get_settings()
    if settings.environment.lower() in {"development", "test", "local"} and host in {
        "localhost",
        "127.0.0.1",
        "::1",
    }:
        return
    try:
        addresses = await asyncio.to_thread(
            socket.getaddrinfo,
            host,
            parsed.port or 443,
            0,
            socket.SOCK_STREAM,
        )
    except OSError as exc:
        raise ValueError("Callback host could not be resolved") from exc
    if not addresses:
        raise ValueError("Callback host has no address")
    for address in {item[4][0] for item in addresses}:
        ip = ipaddress.ip_address(address)
        if not ip.is_global:
            raise ValueError("Callback URLs cannot resolve to private or reserved network addresses")


async def deliver_webhook(callback_url: str, event_type: str, data: dict) -> bool:
    """POST a signed event to a configured App callback, retrying transient failures briefly."""
    try:
        await _check_public_destination(callback_url)
        created_at = datetime.now(UTC).replace(microsecond=0).isoformat().replace("+00:00", "Z")
        envelope = {"id": f"wh_{uuid4().hex}", "type": event_type, "createdAt": created_at, "data": data}
        body = json.dumps(envelope, separators=(",", ":"), sort_keys=True, ensure_ascii=False).encode("utf-8")
        timestamp = str(int(datetime.now(UTC).timestamp()))
        signing_input = f"{timestamp}.".encode("ascii") + body
        settings = get_settings()
        signature = Ed25519PrivateKey.from_private_bytes(settings.resolved_issuer_seed()).sign(signing_input)
        public_key_id = public_key_fingerprint(get_issuer_public_key_bytes(settings.resolved_issuer_seed()))
        headers = {
            "Content-Type": "application/json",
            "X-Descript-Webhook-Event": event_type,
            "X-Descript-Webhook-Id": envelope["id"],
            "X-Descript-Webhook-Timestamp": timestamp,
            "X-Descript-Webhook-Key-Id": public_key_id,
            "X-Descript-Webhook-Signature": f"ed25519={base64.b64encode(signature).decode('ascii')}",
        }
        async with httpx.AsyncClient(timeout=5.0, follow_redirects=False, trust_env=False) as client:
            for attempt in range(3):
                try:
                    async with client.stream("POST", callback_url, content=body, headers=headers) as response:
                        if 200 <= response.status_code < 300:
                            return True
                        if response.status_code < 500:
                            logger.warning("Webhook %s rejected with status %s", envelope["id"], response.status_code)
                            return False
                        if attempt == 2:
                            logger.warning("Webhook %s failed with status %s", envelope["id"], response.status_code)
                except (httpx.HTTPError, ValueError) as exc:
                    if attempt == 2:
                        logger.warning("Webhook %s delivery failed: %s", envelope["id"], type(exc).__name__)
                        return False
                if attempt < 2:
                    await asyncio.sleep(2**attempt)
    except (ValueError, OSError) as exc:
        logger.warning("Webhook delivery skipped: %s", str(exc))
        return False
    return False
