"""Nickel's initial API: customer auth, simulated accounts, and an auditable ledger."""

from __future__ import annotations

import hashlib
import hmac
import json
import logging
import os
import secrets
import sqlite3
import time
import uuid
from contextlib import contextmanager
from contextvars import ContextVar
from pathlib import Path
from typing import Annotated, AsyncIterator, Iterator

from fastapi import Depends, FastAPI, Header, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, EmailStr, Field
from descript import AuthenticationProof, Descript
from dotenv import load_dotenv
import psycopg
from psycopg.pq import TransactionStatus
from psycopg.rows import dict_row
from starlette.concurrency import run_in_threadpool
from starlette.responses import JSONResponse


logger = logging.getLogger(__name__)
ROOT = Path(__file__).resolve().parents[2]
load_dotenv(Path(__file__).resolve().parents[1] / ".env")
DB_PATH = Path(os.getenv("NICKEL_DATABASE_PATH", ROOT / "nickel.sqlite3"))
DATABASE_URL = os.getenv("NICKEL_DATABASE_URL", "")
TOKEN_SECRET = os.getenv("NICKEL_TOKEN_SECRET", "").encode()
INITIAL_BALANCE = 2_500_000  # ₦25,000.00 in kobo
DESCRIPT_AUDIENCE = os.getenv("NICKEL_DESCRIPT_AUDIENCE", "nickel.example.com")
DESCRIPT_PLATFORM_ID = os.getenv("DESCRIPT_PLATFORM_ID")
DESCRIPT_PLATFORM_CLIENT_ID = os.getenv("DESCRIPT_PLATFORM_CLIENT_ID")
DESCRIPT_PLATFORM_CLIENT_SECRET = os.getenv("DESCRIPT_PLATFORM_CLIENT_SECRET")
DESCRIPT_ENVIRONMENT = os.getenv("DESCRIPT_ENVIRONMENT", "development")
DESCRIPT_API_URL = os.getenv("DESCRIPT_API_URL")
INTEGRITY_ERRORS = (sqlite3.IntegrityError, psycopg.IntegrityError)
_current_tenant: ContextVar[str | None] = ContextVar("nickel_tenant", default=None)
_current_agent: ContextVar[str | None] = ContextVar("nickel_agent", default=None)
_current_agent_session: ContextVar[str | None] = ContextVar("nickel_agent_session", default=None)
_auth_lookup_email: ContextVar[str | None] = ContextVar("nickel_auth_lookup_email", default=None)


class PostgresConnection:
    def __init__(self, connection: psycopg.Connection, context: dict[str, str]) -> None:
        self._connection = connection
        self._context = context
        self._apply_context()

    def _apply_context(self) -> None:
        self._connection.execute("SET LOCAL search_path TO nickel")
        for setting, value in self._context.items():
            self._connection.execute("SELECT set_config(%s, %s, true)", (setting, value))

    def execute(self, query: str, parameters: tuple = ()):
        if query.strip().upper() == "BEGIN IMMEDIATE":
            query = "BEGIN"
        if query.strip().upper() == "BEGIN":
            if self._connection.info.transaction_status == TransactionStatus.IDLE:
                self._connection.execute("BEGIN")
                self._apply_context()
            return self._connection.cursor()
        return self._connection.execute(query.replace("?", "%s"), parameters)

    def commit(self) -> None:
        self._connection.commit()
        self._apply_context()

    def rollback(self) -> None:
        self._connection.rollback()
        self._apply_context()

    def close(self) -> None:
        if self._connection.info.transaction_status != TransactionStatus.IDLE:
            self._connection.commit()
        self._connection.close()


@contextmanager
def db():
    if DATABASE_URL:
        context = {
            "app.current_tenant": _current_tenant.get() or "",
            "app.current_agent": _current_agent.get() or "",
            "app.agent_session_id": _current_agent_session.get() or "",
            "app.auth_email": _auth_lookup_email.get() or "",
        }
        raw_connection = psycopg.connect(DATABASE_URL, row_factory=dict_row)
        connection = PostgresConnection(raw_connection, context)
        try:
            yield connection
        except Exception:
            connection.rollback()
            raise
        finally:
            connection.close()
    else:
        connection = sqlite3.connect(DB_PATH, timeout=15, isolation_level=None)
        connection.row_factory = sqlite3.Row
        connection.execute("PRAGMA foreign_keys = ON")
        try:
            yield connection
        finally:
            connection.close()


@contextmanager
def tenant_scope(tenant_id: str):
    token = _current_tenant.set(tenant_id)
    try:
        yield
    finally:
        _current_tenant.reset(token)


@contextmanager
def agent_scope(agent_id: str):
    token = _current_agent.set(agent_id)
    try:
        yield
    finally:
        _current_agent.reset(token)


@contextmanager
def auth_lookup_scope(email: str):
    token = _auth_lookup_email.set(email)
    try:
        yield
    finally:
        _auth_lookup_email.reset(token)


@contextmanager
def agent_session_scope(session_id: str):
    token = _current_agent_session.set(session_id)
    try:
        yield
    finally:
        _current_agent_session.reset(token)


def init_db() -> None:
    if DATABASE_URL:
        with db() as conn:
            conn.execute("SELECT 1")
        return
    DB_PATH.parent.mkdir(parents=True, exist_ok=True)
    with db() as conn:
        conn.executescript("""
        PRAGMA journal_mode = WAL;
        CREATE TABLE IF NOT EXISTS customers (
          id TEXT PRIMARY KEY, name TEXT NOT NULL, email TEXT NOT NULL UNIQUE,
          password_hash TEXT NOT NULL, created_at INTEGER NOT NULL
        );
        CREATE TABLE IF NOT EXISTS accounts (
          id TEXT PRIMARY KEY, customer_id TEXT NOT NULL REFERENCES customers(id),
          number TEXT NOT NULL UNIQUE, name TEXT NOT NULL, currency TEXT NOT NULL DEFAULT 'NGN',
          status TEXT NOT NULL DEFAULT 'active', created_at INTEGER NOT NULL
        );
        CREATE TABLE IF NOT EXISTS ledger_transactions (
          id TEXT PRIMARY KEY, reference TEXT NOT NULL UNIQUE, description TEXT NOT NULL,
          actor_type TEXT NOT NULL, actor_id TEXT NOT NULL, created_at INTEGER NOT NULL
        );
        CREATE TABLE IF NOT EXISTS ledger_entries (
          id TEXT PRIMARY KEY, transaction_id TEXT NOT NULL REFERENCES ledger_transactions(id),
          account_id TEXT NOT NULL REFERENCES accounts(id), customer_id TEXT NOT NULL REFERENCES customers(id),
          amount_kobo INTEGER NOT NULL,
          created_at INTEGER NOT NULL
        );
        CREATE TABLE IF NOT EXISTS beneficiaries (
          id TEXT PRIMARY KEY, customer_id TEXT NOT NULL REFERENCES customers(id),
          account_id TEXT NOT NULL REFERENCES accounts(id), nickname TEXT NOT NULL,
          created_at INTEGER NOT NULL, UNIQUE(customer_id, account_id)
        );
        CREATE TABLE IF NOT EXISTS transfers (
          id TEXT PRIMARY KEY, reference TEXT NOT NULL UNIQUE, customer_id TEXT NOT NULL REFERENCES customers(id),
          source_account_id TEXT NOT NULL REFERENCES accounts(id), destination_account_id TEXT NOT NULL REFERENCES accounts(id),
          amount_kobo INTEGER NOT NULL CHECK(amount_kobo > 0), description TEXT NOT NULL,
          status TEXT NOT NULL, actor_type TEXT NOT NULL, created_at INTEGER NOT NULL
        );
        CREATE TABLE IF NOT EXISTS idempotency (
          customer_id TEXT NOT NULL REFERENCES customers(id), key TEXT NOT NULL,
          transfer_id TEXT NOT NULL REFERENCES transfers(id), PRIMARY KEY(customer_id, key)
        );
        CREATE TABLE IF NOT EXISTS agent_sessions (
          id TEXT PRIMARY KEY, agent_id TEXT NOT NULL, agent_address TEXT,
          customer_id TEXT NOT NULL REFERENCES customers(id), expires_at INTEGER NOT NULL,
          created_at INTEGER NOT NULL
        );
        CREATE TABLE IF NOT EXISTS agent_grants (
          id TEXT PRIMARY KEY, customer_id TEXT NOT NULL REFERENCES customers(id),
          agent_id TEXT NOT NULL, agent_address TEXT, scopes TEXT NOT NULL,
          revoked_at INTEGER, created_at INTEGER NOT NULL
        );
        CREATE TABLE IF NOT EXISTS agent_auth_requests (
          challenge_id TEXT PRIMARY KEY, agent_id TEXT NOT NULL,
          customer_id TEXT NOT NULL REFERENCES customers(id),
          expires_at INTEGER NOT NULL, consumed_at INTEGER
        );
        CREATE TABLE IF NOT EXISTS agent_account_auth_requests (
          challenge_id TEXT PRIMARY KEY, agent_id TEXT NOT NULL,
          agent_address TEXT, expires_at INTEGER NOT NULL, consumed_at INTEGER
        );
        CREATE TABLE IF NOT EXISTS agent_accounts (
          id TEXT PRIMARY KEY, agent_id TEXT NOT NULL UNIQUE,
          agent_address TEXT NOT NULL, number TEXT NOT NULL UNIQUE,
          name TEXT NOT NULL, currency TEXT NOT NULL DEFAULT 'NGN',
          status TEXT NOT NULL DEFAULT 'active', balance_kobo INTEGER NOT NULL DEFAULT 0,
          created_at INTEGER NOT NULL
        );
        CREATE TABLE IF NOT EXISTS agent_account_activity (
          id TEXT PRIMARY KEY, agent_id TEXT NOT NULL,
          account_id TEXT NOT NULL REFERENCES agent_accounts(id),
          operation TEXT NOT NULL, created_at INTEGER NOT NULL
        );
        CREATE TABLE IF NOT EXISTS agent_activity (
          id TEXT PRIMARY KEY, customer_id TEXT NOT NULL REFERENCES customers(id),
          agent_id TEXT NOT NULL, operation TEXT NOT NULL, resource_id TEXT,
          result TEXT NOT NULL, created_at INTEGER NOT NULL
        );
        CREATE TABLE IF NOT EXISTS transfer_approvals (
          id TEXT PRIMARY KEY, transfer_id TEXT NOT NULL UNIQUE REFERENCES transfers(id),
          customer_id TEXT NOT NULL REFERENCES customers(id),
          status TEXT NOT NULL DEFAULT 'pending',
          expires_at INTEGER NOT NULL, transfer_fingerprint TEXT NOT NULL,
          created_at INTEGER NOT NULL, resolved_at INTEGER
        );
        CREATE INDEX IF NOT EXISTS idx_entries_account ON ledger_entries(account_id, created_at);
        CREATE INDEX IF NOT EXISTS idx_transfers_customer ON transfers(customer_id, created_at);
        """)


app = FastAPI(title="Nickel API", version="0.1.0", description="Simulated banking with a double-entry ledger")
cors_origins = [
    origin.strip()
    for origin in os.getenv(
        "NICKEL_CORS_ORIGINS",
        "http://localhost:5173,https://usenickel.vercel.app",
    ).split(",")
    if origin.strip()
]
app.add_middleware(CORSMiddleware, allow_origins=cors_origins, allow_methods=["*"], allow_headers=["*"])


@app.on_event("startup")
def startup() -> None:
    init_db()


class RegisterBody(BaseModel):
    name: str = Field(min_length=2, max_length=100)
    email: EmailStr
    password: str = Field(min_length=10, max_length=200)


class LoginBody(BaseModel):
    email: EmailStr
    password: str


class BeneficiaryBody(BaseModel):
    account_number: str = Field(min_length=10, max_length=16)
    nickname: str = Field(min_length=1, max_length=80)


class TransferBody(BaseModel):
    source_account_id: str
    beneficiary_id: str
    amount_kobo: int = Field(gt=0, le=100_000_000)
    description: str = Field(default="Transfer", min_length=1, max_length=140)


class AgentGrantBody(BaseModel):
    agent_id: str = Field(min_length=3)
    agent_address: str | None = None
    scopes: list[str] = Field(min_length=1)


class AgentAuthStartBody(BaseModel):
    agent_id: str = Field(min_length=3)
    agent_address: str | None = None
    customer_id: str | None = None


class AgentProofBody(BaseModel):
    proof: dict


class AgentAccountOpenBody(BaseModel):
    agent_id: str = Field(min_length=3, max_length=200)
    agent_address: str | None = Field(default=None, max_length=250)


def password_hash(password: str, salt: bytes | None = None) -> str:
    salt = salt or secrets.token_bytes(16)
    digest = hashlib.scrypt(password.encode(), salt=salt, n=2**14, r=8, p=1)
    return f"{salt.hex()}:{digest.hex()}"


def check_password(password: str, stored: str) -> bool:
    salt_hex, digest_hex = stored.split(":", 1)
    return hmac.compare_digest(password_hash(password, bytes.fromhex(salt_hex)).split(":")[1], digest_hex)


def _require_token_secret() -> bytes:
    if len(TOKEN_SECRET) < 32:
        raise HTTPException(503, "Configure NICKEL_TOKEN_SECRET with at least 32 random characters")
    return TOKEN_SECRET


def issue_token(customer_id: str) -> str:
    secret = _require_token_secret()
    payload = json.dumps({"sub": customer_id, "exp": int(time.time()) + 60 * 60 * 24 * 7}, separators=(",", ":")).encode()
    body = secrets.base64.urlsafe_b64encode(payload).rstrip(b"=") if hasattr(secrets, "base64") else None
    # Keep the token format compact and dependency free.
    import base64
    body = base64.urlsafe_b64encode(payload).rstrip(b"=")
    signature = hmac.new(secret, body, hashlib.sha256).digest()
    return (body + b"." + base64.urlsafe_b64encode(signature).rstrip(b"=")).decode()


async def current_customer(
    authorization: Annotated[str | None, Header()] = None,
) -> AsyncIterator[dict]:
    secret = _require_token_secret()
    if not authorization or not authorization.startswith("Bearer "):
        raise HTTPException(401, "Sign in to continue")
    import base64
    try:
        body, signature = authorization[7:].encode().split(b".", 1)
        expected = hmac.new(secret, body, hashlib.sha256).digest()
        if not hmac.compare_digest(base64.urlsafe_b64decode(signature + b"=" * (-len(signature) % 4)), expected):
            raise ValueError
        payload = json.loads(base64.urlsafe_b64decode(body + b"=" * (-len(body) % 4)))
        if payload["exp"] < time.time():
            raise ValueError
    except (ValueError, KeyError, json.JSONDecodeError):
        raise HTTPException(401, "Session expired or invalid") from None
    tenant_token = _current_tenant.set(payload["sub"])
    try:
        customer = await run_in_threadpool(_get_customer_for_request, payload["sub"])
        if customer is None:
            raise HTTPException(401, "Customer account not found")
        yield dict(customer)
    finally:
        _current_tenant.reset(tenant_token)


Customer = Annotated[dict, Depends(current_customer)]


def issue_agent_token(session_id: str) -> str:
    secret = _require_token_secret()
    payload = json.dumps({"sid": session_id, "exp": int(time.time()) + 60 * 30}, separators=(",", ":")).encode()
    import base64
    body = base64.urlsafe_b64encode(payload).rstrip(b"=")
    signature = hmac.new(secret, body, hashlib.sha256).digest()
    return (body + b"." + base64.urlsafe_b64encode(signature).rstrip(b"=")).decode()


def _get_customer_for_request(customer_id: str):
    with db() as conn:
        return conn.execute(
            "SELECT id,name,email FROM customers WHERE id=?",
            (customer_id,),
        ).fetchone()


async def current_agent(
    authorization: Annotated[str | None, Header()] = None,
) -> AsyncIterator[dict]:
    secret = _require_token_secret()
    if not authorization or not authorization.startswith("Bearer "):
        raise HTTPException(401, "Descript-authenticated agent session required")
    import base64
    try:
        body, signature = authorization[7:].encode().split(b".", 1)
        expected = hmac.new(secret, body, hashlib.sha256).digest()
        if not hmac.compare_digest(base64.urlsafe_b64decode(signature + b"=" * (-len(signature) % 4)), expected):
            raise ValueError
        payload = json.loads(base64.urlsafe_b64decode(body + b"=" * (-len(body) % 4)))
        if payload["exp"] < time.time():
            raise ValueError
    except (ValueError, KeyError, json.JSONDecodeError):
        raise HTTPException(401, "Agent session expired or invalid") from None
    session_token = _current_agent_session.set(payload["sid"])
    try:
        session = await run_in_threadpool(_get_agent_session_for_request, payload["sid"])
    finally:
        _current_agent_session.reset(session_token)
    if session is None:
        raise HTTPException(401, "Agent session is no longer active")
    tenant_token = _current_tenant.set(session["customer_id"])
    agent_token = _current_agent.set(session["agent_id"])
    session_token = _current_agent_session.set(payload["sid"])
    try:
        yield dict(session)
    finally:
        _current_agent_session.reset(session_token)
        _current_agent.reset(agent_token)
        _current_tenant.reset(tenant_token)


def _get_agent_session_for_request(session_id: str):
    with db() as conn:
        return conn.execute(
            "SELECT * FROM agent_sessions WHERE id=? AND expires_at>?",
            (session_id, int(time.time())),
        ).fetchone()


Agent = Annotated[dict, Depends(current_agent)]


def balance(conn: sqlite3.Connection, account_id: str) -> int:
    row = conn.execute("SELECT COALESCE(SUM(amount_kobo),0) AS amount FROM ledger_entries WHERE account_id=?", (account_id,)).fetchone()
    return int(row["amount"])


def account_json(conn: sqlite3.Connection, row: sqlite3.Row) -> dict:
    return {"id": row["id"], "number": row["number"], "name": row["name"], "currency": row["currency"], "status": row["status"], "balance_kobo": balance(conn, row["id"])}


@app.get("/health")
@app.get("/healthz", include_in_schema=False)
@app.get("/readyz", include_in_schema=False)
def health():
    started_at = time.perf_counter()
    database = "postgres" if DATABASE_URL else "sqlite"
    table = "nickel.customers" if DATABASE_URL else "customers"
    detail = None

    try:
        with db() as conn:
            conn.execute(f"SELECT 1 FROM {table} LIMIT 0")
    except (sqlite3.Error, psycopg.Error) as exc:
        logger.warning("Nickel readiness check failed: %s", exc.__class__.__name__)
        detail = f"Database readiness check failed: {exc.__class__.__name__}"

    connected = detail is None
    payload = {
        "status": "ok" if connected else "degraded",
        "service": "nickel",
        "database": database,
        "databaseConnected": connected,
        "latencyMs": round((time.perf_counter() - started_at) * 1000, 2),
        "detail": detail,
    }
    return JSONResponse(status_code=200 if connected else 503, content=payload)


@app.post("/api/v1/auth/register", status_code=201)
def register(body: RegisterBody):
    _require_token_secret()
    customer_id, account_id, now = str(uuid.uuid4()), str(uuid.uuid4()), int(time.time())
    number = "10" + str(secrets.randbelow(10**8)).zfill(8)
    with tenant_scope(customer_id), db() as conn:
        conn.execute("BEGIN IMMEDIATE")
        try:
            conn.execute("INSERT INTO customers VALUES (?,?,?,?,?)", (customer_id, body.name.strip(), body.email.lower(), password_hash(body.password), now))
            conn.execute("INSERT INTO accounts VALUES (?,?,?,?,?,?,?)", (account_id, customer_id, number, "Everyday account", "NGN", "active", now))
            txid, reference = str(uuid.uuid4()), "NIK-" + secrets.token_hex(6).upper()
            conn.execute("INSERT INTO ledger_transactions VALUES (?,?,?,?,?,?)", (txid, reference, "Opening balance", "system", "nickel", now))
            conn.execute("INSERT INTO ledger_entries VALUES (?,?,?,?,?,?)", (str(uuid.uuid4()), txid, account_id, customer_id, INITIAL_BALANCE, now))
            conn.commit()
        except INTEGRITY_ERRORS as exc:
            conn.rollback()
            if "email" in str(exc):
                raise HTTPException(409, "An account with this email already exists") from None
            raise
        account = conn.execute("SELECT * FROM accounts WHERE id=?", (account_id,)).fetchone()
        customer = conn.execute("SELECT id,name,email FROM customers WHERE id=?", (customer_id,)).fetchone()
        return {"access_token": issue_token(customer_id), "token_type": "bearer", "customer": dict(customer), "account": account_json(conn, account)}


@app.post("/api/v1/auth/login")
def login(body: LoginBody):
    _require_token_secret()
    with auth_lookup_scope(body.email.lower()), db() as conn:
        row = conn.execute("SELECT * FROM customers WHERE email=?", (body.email.lower(),)).fetchone()
        if row is None or not check_password(body.password, row["password_hash"]):
            raise HTTPException(401, "Email or password is incorrect")
        return {"access_token": issue_token(row["id"]), "token_type": "bearer", "customer": {"id": row["id"], "name": row["name"], "email": row["email"]}}


@app.get("/api/v1/auth/me")
def me(customer: Customer):
    return customer


@app.get("/api/v1/accounts")
def accounts(customer: Customer):
    with db() as conn:
        rows = conn.execute("SELECT * FROM accounts WHERE customer_id=? ORDER BY created_at", (customer["id"],)).fetchall()
        return [account_json(conn, row) for row in rows]


@app.get("/api/v1/accounts/{account_id}")
def account_detail(account_id: str, customer: Customer):
    with db() as conn:
        row = conn.execute(
            "SELECT * FROM accounts WHERE id=? AND customer_id=?",
            (account_id, customer["id"]),
        ).fetchone()
        if row is None:
            raise HTTPException(404, "Account not found")
        return account_json(conn, row)


@app.get("/api/v1/accounts/{account_id}/balance")
def account_balance_endpoint(account_id: str, customer: Customer):
    with db() as conn:
        row = conn.execute(
            "SELECT * FROM accounts WHERE id=? AND customer_id=?",
            (account_id, customer["id"]),
        ).fetchone()
        if row is None:
            raise HTTPException(404, "Account not found")
        return {
            "account_id": account_id,
            "balance_kobo": balance(conn, account_id),
            "currency": row["currency"],
        }


@app.get("/api/v1/transactions")
def transactions(customer: Customer, limit: int = 25):
    limit = max(1, min(limit, 100))
    with db() as conn:
        rows = conn.execute("""SELECT t.*, e.account_id, e.amount_kobo, a.number AS account_number
          FROM ledger_entries e JOIN ledger_transactions t ON t.id=e.transaction_id
          JOIN accounts a ON a.id=e.account_id WHERE a.customer_id=? ORDER BY t.created_at DESC LIMIT ?""", (customer["id"], limit)).fetchall()
        return [{"id": r["id"], "reference": r["reference"], "description": r["description"], "actor_type": r["actor_type"], "actor_id": r["actor_id"], "account_id": r["account_id"], "account_number": r["account_number"], "amount_kobo": r["amount_kobo"], "created_at": r["created_at"]} for r in rows]


@app.get("/api/v1/beneficiaries")
def list_beneficiaries(customer: Customer):
    with db() as conn:
        rows = conn.execute("""SELECT b.id,b.nickname,a.id AS account_id,a.number,a.name,a.currency
          FROM beneficiaries b JOIN accounts a ON a.id=b.account_id WHERE b.customer_id=? ORDER BY b.created_at DESC""", (customer["id"],)).fetchall()
        return [dict(row) for row in rows]


@app.post("/api/v1/beneficiaries", status_code=201)
def add_beneficiary(body: BeneficiaryBody, customer: Customer):
    with db() as conn:
        if DATABASE_URL:
            account = conn.execute(
                "SELECT id,customer_id FROM lookup_active_account(?)",
                (body.account_number,),
            ).fetchone()
        else:
            account = conn.execute(
                "SELECT id,customer_id FROM accounts WHERE number=? AND status='active'",
                (body.account_number,),
            ).fetchone()
        if account is None or account["customer_id"] == customer["id"]:
            raise HTTPException(404, "Choose an active Nickel account belonging to another customer")
        beneficiary_id = str(uuid.uuid4())
        try:
            conn.execute("INSERT INTO beneficiaries VALUES (?,?,?,?,?)", (beneficiary_id, customer["id"], account["id"], body.nickname.strip(), int(time.time())))
        except INTEGRITY_ERRORS:
            raise HTTPException(409, "That account is already saved") from None
        return {"id": beneficiary_id, "nickname": body.nickname.strip(), "account_number": body.account_number}


@app.delete("/api/v1/beneficiaries/{beneficiary_id}", status_code=204)
def delete_beneficiary(beneficiary_id: str, customer: Customer):
    with db() as conn:
        result = conn.execute("DELETE FROM beneficiaries WHERE id=? AND customer_id=?", (beneficiary_id, customer["id"]))
        if result.rowcount == 0:
            raise HTTPException(404, "Beneficiary not found")


@app.get("/api/v1/transfers")
def list_transfers(customer: Customer):
    with db() as conn:
        rows = conn.execute("""SELECT t.*,s.number AS source_number,d.number AS destination_number
          FROM transfers t JOIN accounts s ON s.id=t.source_account_id JOIN accounts d ON d.id=t.destination_account_id
          WHERE t.customer_id=? ORDER BY t.created_at DESC LIMIT 100""", (customer["id"],)).fetchall()
        return [dict(row) for row in rows]


@app.post("/api/v1/transfers", status_code=201)
def transfer(body: TransferBody, customer: Customer, idempotency_key: Annotated[str | None, Header(alias="Idempotency-Key")] = None):
    if not idempotency_key or len(idempotency_key) > 120:
        raise HTTPException(400, "Provide an Idempotency-Key header")
    now, transfer_id = int(time.time()), str(uuid.uuid4())
    reference = "NIK-" + secrets.token_hex(6).upper()
    with db() as conn:
        conn.execute("BEGIN IMMEDIATE")
        existing = conn.execute("SELECT t.* FROM idempotency i JOIN transfers t ON t.id=i.transfer_id WHERE i.customer_id=? AND i.key=?", (customer["id"], idempotency_key)).fetchone()
        if existing:
            conn.commit()
            return dict(existing)
        source = conn.execute("SELECT * FROM accounts WHERE id=? AND customer_id=? AND status='active'", (body.source_account_id, customer["id"])).fetchone()
        target = conn.execute("""SELECT a.* FROM beneficiaries b JOIN accounts a ON a.id=b.account_id
          WHERE b.id=? AND b.customer_id=? AND a.status='active'""", (body.beneficiary_id, customer["id"])).fetchone()
        if source is None or target is None:
            conn.rollback()
            raise HTTPException(404, "Source account or beneficiary not found")
        if source["id"] == target["id"]:
            conn.rollback()
            raise HTTPException(400, "Choose a different destination account")
        if source["currency"] != target["currency"]:
            conn.rollback()
            raise HTTPException(400, "Source and destination currencies must match")
        if balance(conn, source["id"]) < body.amount_kobo:
            conn.rollback()
            raise HTTPException(400, "Insufficient funds")
        txid = str(uuid.uuid4())
        conn.execute("INSERT INTO ledger_transactions VALUES (?,?,?,?,?,?)", (txid, reference, body.description.strip(), "customer", customer["id"], now))
        conn.execute("INSERT INTO ledger_entries VALUES (?,?,?,?,?,?)", (str(uuid.uuid4()), txid, source["id"], customer["id"], -body.amount_kobo, now))
        conn.execute("INSERT INTO ledger_entries VALUES (?,?,?,?,?,?)", (str(uuid.uuid4()), txid, target["id"], target["customer_id"], body.amount_kobo, now))
        conn.execute("INSERT INTO transfers VALUES (?,?,?,?,?,?,?,?,?,?)", (transfer_id, reference, customer["id"], source["id"], target["id"], body.amount_kobo, body.description.strip(), "completed", "customer", now))
        conn.execute("INSERT INTO idempotency VALUES (?,?,?)", (customer["id"], idempotency_key, transfer_id))
        conn.commit()
        return dict(conn.execute("SELECT * FROM transfers WHERE id=?", (transfer_id,)).fetchone())


@app.get("/api/v1/agent/transfers")
def agent_list_transfers(agent: Agent):
    agent_scope_grant(agent, "transfers:read")
    with db() as conn:
        rows = conn.execute(
            """SELECT * FROM transfers
               WHERE customer_id=? AND actor_type='agent'
               ORDER BY created_at DESC LIMIT 100""",
            (agent["customer_id"],),
        ).fetchall()
        return [dict(row) for row in rows]


@app.get("/api/v1/agent/transfers/{transfer_id}")
def agent_transfer_status(transfer_id: str, agent: Agent):
    agent_scope_grant(agent, "transfers:read")
    with db() as conn:
        row = conn.execute(
            """SELECT * FROM transfers
               WHERE id=? AND customer_id=? AND actor_type='agent'""",
            (transfer_id, agent["customer_id"]),
        ).fetchone()
        if row is None:
            raise HTTPException(404, "Transfer not found")
        return dict(row)


@app.get("/api/v1/customer/agent-grants")
def list_agent_grants(customer: Customer):
    with db() as conn:
        rows = conn.execute(
            """SELECT * FROM agent_grants
               WHERE customer_id=? ORDER BY created_at DESC""",
            (customer["id"],),
        ).fetchall()
        return [
            {
                "id": row["id"],
                "agent_id": row["agent_id"],
                "agent_address": row["agent_address"],
                "scopes": json.loads(row["scopes"]),
                "revoked_at": row["revoked_at"],
            }
            for row in rows
        ]


@app.delete("/api/v1/customer/agent-grants/{grant_id}")
def revoke_agent_grant(grant_id: str, customer: Customer):
    now = int(time.time())
    with db() as conn:
        row = conn.execute(
            "SELECT * FROM agent_grants WHERE id=? AND customer_id=?",
            (grant_id, customer["id"]),
        ).fetchone()
        if row is None:
            raise HTTPException(404, "Agent grant not found")
        if row["revoked_at"] is not None:
            return {"id": grant_id, "revoked_at": row["revoked_at"]}
        conn.execute(
            "UPDATE agent_grants SET revoked_at=? WHERE id=?",
            (now, grant_id),
        )
        conn.execute(
            "INSERT INTO agent_activity VALUES (?,?,?,?,?,?,?)",
            (
                str(uuid.uuid4()),
                customer["id"],
                row["agent_id"],
                "agent_grant:revoke",
                grant_id,
                "revoked",
                now,
            ),
        )
    return {"id": grant_id, "revoked_at": now}


@app.get("/api/v1/customer/connected-agents")
def connected_agents(customer: Customer):
    with db() as conn:
        rows = conn.execute(
            """SELECT DISTINCT agent_id,agent_address,revoked_at,created_at
               FROM agent_grants WHERE customer_id=? ORDER BY created_at DESC""",
            (customer["id"],),
        ).fetchall()
        return [dict(row) for row in rows]


@app.get("/api/v1/customer/agent-activity")
def customer_agent_activity(customer: Customer, limit: int = 100):
    limit = max(1, min(limit, 200))
    with db() as conn:
        rows = conn.execute(
            """SELECT * FROM agent_activity
               WHERE customer_id=? ORDER BY created_at DESC LIMIT ?""",
            (customer["id"], limit),
        ).fetchall()
        return [dict(row) for row in rows]


@app.get("/api/v1/customer/approvals")
def list_transfer_approvals(customer: Customer):
    now = int(time.time())
    with db() as conn:
        conn.execute(
            """UPDATE transfer_approvals
               SET status='expired', resolved_at=?
               WHERE customer_id=? AND status='pending' AND expires_at<=?""",
            (now, customer["id"], now),
        )
        conn.execute(
            """UPDATE transfers SET status='expired'
               WHERE customer_id=? AND status='pending_approval'
               AND id IN (
                 SELECT transfer_id FROM transfer_approvals
                 WHERE customer_id=? AND status='expired'
               )""",
            (customer["id"], customer["id"]),
        )
        rows = conn.execute(
            """SELECT a.*,t.reference,t.source_account_id,t.destination_account_id,
                      t.amount_kobo,t.description,t.status AS transfer_status
               FROM transfer_approvals a JOIN transfers t ON t.id=a.transfer_id
               WHERE a.customer_id=? ORDER BY a.created_at DESC""",
            (customer["id"],),
        ).fetchall()
        return [dict(row) for row in rows]


@app.get("/api/v1/customer/approvals/{approval_id}")
def get_transfer_approval(approval_id: str, customer: Customer):
    with db() as conn:
        row = conn.execute(
            """SELECT a.*,t.reference,t.source_account_id,t.destination_account_id,
                      t.amount_kobo,t.description,t.status AS transfer_status
               FROM transfer_approvals a JOIN transfers t ON t.id=a.transfer_id
               WHERE a.id=? AND a.customer_id=?""",
            (approval_id, customer["id"]),
        ).fetchone()
        if row is None:
            raise HTTPException(404, "Approval not found")
        return dict(row)


@app.post("/api/v1/customer/approvals/{approval_id}/approve")
def approve_transfer(approval_id: str, customer: Customer):
    now = int(time.time())
    with db() as conn:
        conn.execute("BEGIN IMMEDIATE")
        approval = conn.execute(
            """SELECT * FROM transfer_approvals
               WHERE id=? AND customer_id=?""",
            (approval_id, customer["id"]),
        ).fetchone()
        if approval is None:
            conn.rollback()
            raise HTTPException(404, "Approval not found")
        if approval["status"] != "pending":
            conn.rollback()
            raise HTTPException(409, f"Approval is already {approval['status']}")
        if approval["expires_at"] <= now:
            conn.execute(
                "UPDATE transfer_approvals SET status='expired',resolved_at=? WHERE id=?",
                (now, approval_id),
            )
            conn.execute(
                "UPDATE transfers SET status='expired' WHERE id=?",
                (approval["transfer_id"],),
            )
            conn.commit()
            raise HTTPException(410, "Approval expired")

        transfer = conn.execute(
            "SELECT * FROM transfers WHERE id=?",
            (approval["transfer_id"],),
        ).fetchone()
        if transfer is None or transfer["status"] != "pending_approval":
            conn.rollback()
            raise HTTPException(409, "Transfer is not pending approval")

        source = conn.execute(
            "SELECT * FROM accounts WHERE id=? AND customer_id=? AND status='active'",
            (transfer["source_account_id"], customer["id"]),
        ).fetchone()
        destination = conn.execute(
            "SELECT * FROM accounts WHERE id=? AND status='active'",
            (transfer["destination_account_id"],),
        ).fetchone()
        if source is None or destination is None:
            conn.rollback()
            raise HTTPException(409, "Transfer accounts are unavailable")
        if source["currency"] != destination["currency"]:
            conn.rollback()
            raise HTTPException(409, "Transfer currency mismatch")
        if balance(conn, source["id"]) < transfer["amount_kobo"]:
            conn.rollback()
            raise HTTPException(409, "Insufficient funds")

        fingerprint = hashlib.sha256(
            f"{transfer['source_account_id']}|{transfer['destination_account_id']}|"
            f"{transfer['amount_kobo']}|{source['currency']}".encode()
        ).hexdigest()
        if fingerprint != approval["transfer_fingerprint"]:
            conn.rollback()
            raise HTTPException(409, "Transfer details changed")

        txid, reference = str(uuid.uuid4()), "NIK-" + secrets.token_hex(6).upper()
        conn.execute(
            "INSERT INTO ledger_transactions VALUES (?,?,?,?,?,?)",
            (
                txid,
                reference,
                transfer["description"],
                "customer",
                customer["id"],
                now,
            ),
        )
        conn.execute(
            "INSERT INTO ledger_entries VALUES (?,?,?,?,?,?)",
            (str(uuid.uuid4()), txid, source["id"], customer["id"], -transfer["amount_kobo"], now),
        )
        conn.execute(
            "INSERT INTO ledger_entries VALUES (?,?,?,?,?,?)",
            (
                str(uuid.uuid4()),
                txid,
                destination["id"],
                destination["customer_id"],
                transfer["amount_kobo"],
                now,
            ),
        )
        entries = conn.execute(
            "SELECT amount_kobo FROM ledger_entries WHERE transaction_id=?",
            (txid,),
        ).fetchall()
        if sum(row["amount_kobo"] for row in entries) != 0:
            conn.rollback()
            raise HTTPException(500, "Ledger integrity check failed")

        conn.execute(
            "UPDATE transfer_approvals SET status='approved',resolved_at=? WHERE id=?",
            (now, approval_id),
        )
        conn.execute(
            "UPDATE transfers SET status='completed' WHERE id=?",
            (transfer["id"],),
        )
        conn.execute(
            "INSERT INTO agent_activity VALUES (?,?,?,?,?,?,?)",
            (
                str(uuid.uuid4()),
                customer["id"],
                "",
                "transfer:approve",
                transfer["id"],
                "approved",
                now,
            ),
        )
        conn.commit()
        return {"id": transfer["id"], "status": "completed", "ledger_transaction_id": txid}


@app.post("/api/v1/customer/approvals/{approval_id}/reject")
def reject_transfer(approval_id: str, customer: Customer):
    now = int(time.time())
    with db() as conn:
        approval = conn.execute(
            "SELECT * FROM transfer_approvals WHERE id=? AND customer_id=?",
            (approval_id, customer["id"]),
        ).fetchone()
        if approval is None:
            raise HTTPException(404, "Approval not found")
        if approval["status"] != "pending":
            raise HTTPException(409, f"Approval is already {approval['status']}")
        conn.execute(
            "UPDATE transfer_approvals SET status='rejected',resolved_at=? WHERE id=?",
            (now, approval_id),
        )
        conn.execute(
            "UPDATE transfers SET status='rejected' WHERE id=?",
            (approval["transfer_id"],),
        )
        conn.commit()
        return {"id": approval["transfer_id"], "status": "rejected"}


def platform_descript_client() -> Descript:
    if not all((DESCRIPT_PLATFORM_ID, DESCRIPT_PLATFORM_CLIENT_ID, DESCRIPT_PLATFORM_CLIENT_SECRET)):
        raise HTTPException(
            503,
            "Nickel Descript platform credentials are not configured",
        )
    kwargs = {
        "platform_id": DESCRIPT_PLATFORM_ID,
        "platform_client_id": DESCRIPT_PLATFORM_CLIENT_ID,
        "platform_client_secret": DESCRIPT_PLATFORM_CLIENT_SECRET,
        "environment": DESCRIPT_ENVIRONMENT,
    }
    if DESCRIPT_API_URL:
        kwargs["base_url"] = DESCRIPT_API_URL
    return Descript(
        **kwargs,
    )


def agent_scope_grant(agent: dict, scope: str) -> dict:
    with db() as conn:
        grant = conn.execute(
            """SELECT * FROM agent_grants
               WHERE customer_id=? AND agent_id=? AND revoked_at IS NULL
               ORDER BY created_at DESC LIMIT 1""",
            (agent["customer_id"], agent["agent_id"]),
        ).fetchone()
    if grant is None or scope not in json.loads(grant["scopes"]):
        raise HTTPException(403, f"Nickel agent authorization does not include {scope}")
    return dict(grant)


@app.post("/api/v1/customer/agent-grants", status_code=201)
def create_agent_grant(body: AgentGrantBody, customer: Customer):
    supported = {
        "accounts:read",
        "balances:read",
        "transactions:read",
        "transactions:analyze",
        "beneficiaries:read",
        "transfers:prepare",
        "transfers:read",
    }
    unsupported = set(body.scopes) - supported
    if unsupported:
        raise HTTPException(400, f"Unsupported agent scopes: {', '.join(sorted(unsupported))}")
    grant_id = str(uuid.uuid4())
    now = int(time.time())
    with db() as conn:
        conn.execute(
            "INSERT INTO agent_grants VALUES (?,?,?,?,?,?,?)",
            (
                grant_id,
                customer["id"],
                body.agent_id,
                body.agent_address,
                json.dumps(sorted(set(body.scopes))),
                None,
                now,
            ),
        )
    return {
        "id": grant_id,
        "agent_id": body.agent_id,
        "agent_address": body.agent_address,
        "scopes": sorted(set(body.scopes)),
        "customer_id": customer["id"],
    }


@app.post("/api/v1/agents/authenticate/start")
def start_agent_authentication(body: AgentAuthStartBody):
    with agent_scope(body.agent_id), db() as conn:
        grants = conn.execute(
            """SELECT customer_id FROM agent_grants
               WHERE agent_id=? AND revoked_at IS NULL
               ORDER BY created_at DESC""",
            (body.agent_id,),
        ).fetchall()
    if body.customer_id:
        if not any(row["customer_id"] == body.customer_id for row in grants):
            raise HTTPException(403, "The agent has no active Nickel grant for this customer")
        customer_id = body.customer_id
    elif len(grants) == 1:
        customer_id = grants[0]["customer_id"]
    elif not grants:
        raise HTTPException(403, "The agent has no active Nickel authorization grant")
    else:
        raise HTTPException(409, "Choose the Nickel customer account to authenticate")

    with platform_descript_client() as client:
        challenge = client.authentication.create_request(
            agent_id=body.agent_id,
            audience=DESCRIPT_AUDIENCE,
            purpose="nickel-agent-authentication",
            context={"customer_id": customer_id},
        )
    with agent_scope(body.agent_id), db() as conn:
        conn.execute(
            "INSERT INTO agent_auth_requests VALUES (?,?,?,?,NULL)",
            (
                challenge.challengeId,
                body.agent_id,
                customer_id,
                int(challenge.expiresAt.timestamp()),
            ),
        )
    return challenge.model_dump(mode="json", by_alias=True)


@app.post("/api/v1/agents/authenticate/verify")
def verify_agent_authentication(body: AgentProofBody):
    proof = AuthenticationProof.model_validate(body.proof)
    now = int(time.time())
    with agent_scope(proof.agentId), db() as conn:
        auth_request = conn.execute(
            """SELECT * FROM agent_auth_requests
               WHERE challenge_id=? AND agent_id=? AND expires_at>? AND consumed_at IS NULL""",
            (proof.challengeId, proof.agentId, now),
        ).fetchone()
        if auth_request is None:
            raise HTTPException(401, "Nickel authentication request is missing, expired, or already used")
        grant = conn.execute(
            """SELECT * FROM agent_grants
               WHERE customer_id=? AND agent_id=? AND revoked_at IS NULL
               ORDER BY created_at DESC LIMIT 1""",
            (auth_request["customer_id"], proof.agentId),
        ).fetchone()
        if grant is None:
            raise HTTPException(403, "The agent's Nickel authorization grant is no longer active")

    with platform_descript_client() as client:
        result = client.authentication.verify(
            proof,
            expected_audience=DESCRIPT_AUDIENCE,
            expected_agent_id=auth_request["agent_id"],
            raise_on_failure=True,
        )
    if not result.verified or result.agentId != auth_request["agent_id"]:
        raise HTTPException(401, "Descript could not verify the requested agent identity")

    with tenant_scope(auth_request["customer_id"]), agent_scope(proof.agentId), db() as conn:
        claimed = conn.execute(
            """UPDATE agent_auth_requests SET consumed_at=?
               WHERE challenge_id=? AND consumed_at IS NULL AND expires_at>?""",
            (now, proof.challengeId, now),
        )
        if claimed.rowcount != 1:
            raise HTTPException(401, "Nickel authentication request is missing, expired, or already used")
        customer = conn.execute(
            "SELECT id,name,email FROM customers WHERE id=?",
            (auth_request["customer_id"],),
        ).fetchone()
        if customer is None:
            raise HTTPException(403, "The grant is bound to an unavailable customer")
        session_id = str(uuid.uuid4())
        expires_at = int(time.time()) + 60 * 30
        conn.execute(
            "INSERT INTO agent_sessions VALUES (?,?,?,?,?,?)",
            (
                session_id,
                proof.agentId,
                result.address or "",
                auth_request["customer_id"],
                expires_at,
                int(time.time()),
            ),
        )
    return {
        "verified": result.verified,
        "agent_id": proof.agentId,
        "customer_id": customer["id"],
        "access_token": issue_agent_token(session_id),
        "token_type": "bearer",
        "expires_in": 1800,
    }


@app.get("/api/v1/agent/session")
def agent_session(agent: Agent):
    return {"customer_id": agent["customer_id"], "agent_id": agent["agent_id"]}


@app.post("/api/v1/agents/accounts/open/start")
def start_agent_account_open(body: AgentAccountOpenBody):
    with platform_descript_client() as client:
        challenge = client.authentication.create_request(
            agent_id=body.agent_id,
            audience=DESCRIPT_AUDIENCE,
            purpose="nickel-agent-account-opening",
            context={"account_type": "agent-owned"},
        )
    with agent_scope(body.agent_id), db() as conn:
        conn.execute(
            "INSERT INTO agent_account_auth_requests VALUES (?,?,?,?,NULL)",
            (
                challenge.challengeId,
                body.agent_id,
                body.agent_address,
                int(challenge.expiresAt.timestamp()),
            ),
        )
    return challenge.model_dump(mode="json", by_alias=True)


@app.post("/api/v1/agents/accounts/open/verify", status_code=201)
def verify_agent_account_open(body: AgentProofBody):
    proof = AuthenticationProof.model_validate(body.proof)
    now = int(time.time())
    with agent_scope(proof.agentId), db() as conn:
        auth_request = conn.execute(
            """SELECT * FROM agent_account_auth_requests
               WHERE challenge_id=? AND agent_id=? AND expires_at>? AND consumed_at IS NULL""",
            (proof.challengeId, proof.agentId, now),
        ).fetchone()
    if auth_request is None:
        raise HTTPException(401, "Nickel account-opening request is missing, expired, or already used")

    with platform_descript_client() as client:
        result = client.authentication.verify(
            proof,
            expected_audience=DESCRIPT_AUDIENCE,
            expected_agent_id=auth_request["agent_id"],
            raise_on_failure=True,
        )
    if not result.verified or result.agentId != auth_request["agent_id"]:
        raise HTTPException(401, "Descript could not verify the requested agent identity")

    with agent_scope(proof.agentId), db() as conn:
        conn.execute("BEGIN IMMEDIATE")
        claimed = conn.execute(
            """UPDATE agent_account_auth_requests SET consumed_at=?
               WHERE challenge_id=? AND consumed_at IS NULL AND expires_at>?""",
            (now, proof.challengeId, now),
        )
        if claimed.rowcount != 1:
            conn.rollback()
            raise HTTPException(401, "Nickel account-opening request is missing, expired, or already used")

        account = conn.execute(
            "SELECT * FROM agent_accounts WHERE agent_id=?",
            (proof.agentId,),
        ).fetchone()
        created = account is None
        if created:
            account_id = str(uuid.uuid4())
            for _ in range(10):
                number = "20" + str(secrets.randbelow(10**8)).zfill(8)
                try:
                    conn.execute(
                        "INSERT INTO agent_accounts VALUES (?,?,?,?,?,'NGN','active',0,?)",
                        (
                            account_id,
                            proof.agentId,
                            result.address or auth_request["agent_address"] or "",
                            number,
                            "Agent operating account",
                            now,
                        ),
                    )
                    break
                except INTEGRITY_ERRORS as exc:
                    if "number" not in str(exc):
                        conn.rollback()
                        raise HTTPException(409, "A Nickel agent account already exists") from None
            else:
                conn.rollback()
                raise HTTPException(503, "Nickel could not allocate an account number")
            conn.execute(
                "INSERT INTO agent_account_activity VALUES (?,?,?,?,?)",
                (str(uuid.uuid4()), proof.agentId, account_id, "account:open", now),
            )
            account = conn.execute(
                "SELECT * FROM agent_accounts WHERE id=?",
                (account_id,),
            ).fetchone()

        conn.commit()
        return {
            "created": created,
            "account": {
                "id": account["id"],
                "agent_id": account["agent_id"],
                "agent_address": account["agent_address"],
                "number": account["number"],
                "name": account["name"],
                "currency": account["currency"],
                "status": account["status"],
                "balance_kobo": account["balance_kobo"],
            },
        }


@app.get("/api/v1/agent/accounts")
def agent_accounts(agent: Agent):
    agent_scope_grant(agent, "accounts:read")
    with db() as conn:
        rows = conn.execute(
            "SELECT * FROM accounts WHERE customer_id=? AND status='active'",
            (agent["customer_id"],),
        ).fetchall()
        return [account_json(conn, row) for row in rows]


@app.get("/api/v1/agent/accounts/{account_id}/balance")
def agent_account_balance(account_id: str, agent: Agent):
    agent_scope_grant(agent, "balances:read")
    with db() as conn:
        row = conn.execute(
            "SELECT * FROM accounts WHERE id=? AND customer_id=? AND status='active'",
            (account_id, agent["customer_id"]),
        ).fetchone()
        if row is None:
            raise HTTPException(404, "Authorized account not found")
        return {"account_id": account_id, "balance_kobo": balance(conn, account_id), "currency": row["currency"]}


@app.get("/api/v1/agent/transactions")
def agent_transactions(agent: Agent, limit: int = 25):
    agent_scope_grant(agent, "transactions:read")
    limit = max(1, min(limit, 100))
    with db() as conn:
        rows = conn.execute(
            """SELECT t.*, e.account_id, e.amount_kobo
               FROM ledger_entries e
               JOIN ledger_transactions t ON t.id=e.transaction_id
               JOIN accounts a ON a.id=e.account_id
               WHERE a.customer_id=? ORDER BY t.created_at DESC LIMIT ?""",
            (agent["customer_id"], limit),
        ).fetchall()
        return [
            {
                "id": row["id"],
                "reference": row["reference"],
                "description": row["description"],
                "account_id": row["account_id"],
                "amount_kobo": row["amount_kobo"],
                "created_at": row["created_at"],
            }
            for row in rows
        ]


@app.get("/api/v1/agent/beneficiaries")
def agent_beneficiaries(agent: Agent):
    agent_scope_grant(agent, "beneficiaries:read")
    with db() as conn:
        rows = conn.execute(
            """SELECT b.id,b.nickname,a.id AS account_id,a.number,a.name,a.currency
               FROM beneficiaries b JOIN accounts a ON a.id=b.account_id
               WHERE b.customer_id=? ORDER BY b.created_at DESC""",
            (agent["customer_id"],),
        ).fetchall()
        return [dict(row) for row in rows]


@app.post("/api/v1/agent/transfers", status_code=201)
def prepare_agent_transfer(body: TransferBody, agent: Agent, idempotency_key: Annotated[str | None, Header(alias="Idempotency-Key")] = None):
    agent_scope_grant(agent, "transfers:prepare")
    idempotency_key = idempotency_key or f"agent:{uuid.uuid4()}"
    now = int(time.time())
    transfer_id = str(uuid.uuid4())
    reference = "NIK-" + secrets.token_hex(6).upper()
    with db() as conn:
        conn.execute("BEGIN IMMEDIATE")
        existing = conn.execute(
            "SELECT t.* FROM idempotency i JOIN transfers t ON t.id=i.transfer_id WHERE i.customer_id=? AND i.key=?",
            (agent["customer_id"], idempotency_key),
        ).fetchone()
        if existing:
            conn.commit()
            return dict(existing)
        source = conn.execute(
            "SELECT * FROM accounts WHERE id=? AND customer_id=? AND status='active'",
            (body.source_account_id, agent["customer_id"]),
        ).fetchone()
        target = conn.execute(
            """SELECT a.* FROM beneficiaries b JOIN accounts a ON a.id=b.account_id
               WHERE b.id=? AND b.customer_id=? AND a.status='active'""",
            (body.beneficiary_id, agent["customer_id"]),
        ).fetchone()
        if source is None or target is None:
            conn.rollback()
            raise HTTPException(404, "Source account or beneficiary not found")
        if source["id"] == target["id"]:
            conn.rollback()
            raise HTTPException(400, "Choose a different destination account")
        if source["currency"] != target["currency"]:
            conn.rollback()
            raise HTTPException(400, "Source and destination currencies must match")
        if balance(conn, source["id"]) < body.amount_kobo:
            conn.rollback()
            raise HTTPException(400, "Insufficient funds")
        conn.execute(
            "INSERT INTO transfers VALUES (?,?,?,?,?,?,?,?,?,?)",
            (
                transfer_id,
                reference,
                agent["customer_id"],
                source["id"],
                target["id"],
                body.amount_kobo,
                body.description.strip(),
                "pending_approval",
                "agent",
                now,
            ),
        )
        fingerprint = hashlib.sha256(
            f"{source['id']}|{target['id']}|{body.amount_kobo}|{source['currency']}".encode()
        ).hexdigest()
        conn.execute(
            "INSERT INTO transfer_approvals VALUES (?,?,?,?,?,?,?,?)",
            (
                str(uuid.uuid4()),
                transfer_id,
                agent["customer_id"],
                "pending",
                now + 30 * 60,
                fingerprint,
                now,
                None,
            ),
        )
        conn.execute("INSERT INTO idempotency VALUES (?,?,?)", (agent["customer_id"], idempotency_key, transfer_id))
        conn.execute(
            "INSERT INTO agent_activity VALUES (?,?,?,?,?,?,?)",
            (
                str(uuid.uuid4()),
                agent["customer_id"],
                agent["agent_id"],
                "transfers:prepare",
                transfer_id,
                "pending_approval",
                now,
            ),
        )
        conn.commit()
        return dict(conn.execute("SELECT * FROM transfers WHERE id=?", (transfer_id,)).fetchone())
