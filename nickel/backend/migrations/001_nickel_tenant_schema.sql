CREATE SCHEMA IF NOT EXISTS nickel;

CREATE TABLE nickel.customers (
    id text PRIMARY KEY,
    name text NOT NULL,
    email text NOT NULL UNIQUE,
    password_hash text NOT NULL,
    created_at bigint NOT NULL
);

CREATE TABLE nickel.accounts (
    id text PRIMARY KEY,
    customer_id text NOT NULL REFERENCES nickel.customers(id),
    number text NOT NULL UNIQUE,
    name text NOT NULL,
    currency text NOT NULL DEFAULT 'NGN',
    status text NOT NULL DEFAULT 'active',
    created_at bigint NOT NULL
);

CREATE TABLE nickel.ledger_transactions (
    id text PRIMARY KEY,
    reference text NOT NULL UNIQUE,
    description text NOT NULL,
    actor_type text NOT NULL,
    actor_id text NOT NULL,
    created_at bigint NOT NULL
);

CREATE TABLE nickel.ledger_entries (
    id text PRIMARY KEY,
    transaction_id text NOT NULL REFERENCES nickel.ledger_transactions(id),
    account_id text NOT NULL REFERENCES nickel.accounts(id),
    customer_id text NOT NULL REFERENCES nickel.customers(id),
    amount_kobo bigint NOT NULL,
    created_at bigint NOT NULL
);

CREATE TABLE nickel.beneficiaries (
    id text PRIMARY KEY,
    customer_id text NOT NULL REFERENCES nickel.customers(id),
    account_id text NOT NULL REFERENCES nickel.accounts(id),
    nickname text NOT NULL,
    created_at bigint NOT NULL,
    UNIQUE (customer_id, account_id)
);

CREATE TABLE nickel.transfers (
    id text PRIMARY KEY,
    reference text NOT NULL UNIQUE,
    customer_id text NOT NULL REFERENCES nickel.customers(id),
    source_account_id text NOT NULL REFERENCES nickel.accounts(id),
    destination_account_id text NOT NULL REFERENCES nickel.accounts(id),
    amount_kobo bigint NOT NULL CHECK (amount_kobo > 0),
    description text NOT NULL,
    status text NOT NULL,
    actor_type text NOT NULL,
    created_at bigint NOT NULL
);

CREATE TABLE nickel.idempotency (
    customer_id text NOT NULL REFERENCES nickel.customers(id),
    key text NOT NULL,
    transfer_id text NOT NULL REFERENCES nickel.transfers(id),
    PRIMARY KEY (customer_id, key)
);

CREATE TABLE nickel.agent_sessions (
    id text PRIMARY KEY,
    agent_id text NOT NULL,
    agent_address text,
    customer_id text NOT NULL REFERENCES nickel.customers(id),
    expires_at bigint NOT NULL,
    created_at bigint NOT NULL
);

CREATE TABLE nickel.agent_grants (
    id text PRIMARY KEY,
    customer_id text NOT NULL REFERENCES nickel.customers(id),
    agent_id text NOT NULL,
    agent_address text,
    scopes text NOT NULL,
    revoked_at bigint,
    created_at bigint NOT NULL
);

CREATE TABLE nickel.agent_auth_requests (
    challenge_id text PRIMARY KEY,
    agent_id text NOT NULL,
    customer_id text NOT NULL REFERENCES nickel.customers(id),
    expires_at bigint NOT NULL,
    consumed_at bigint
);

CREATE TABLE nickel.agent_account_auth_requests (
    challenge_id text PRIMARY KEY,
    agent_id text NOT NULL,
    agent_address text,
    expires_at bigint NOT NULL,
    consumed_at bigint
);

CREATE TABLE nickel.agent_accounts (
    id text PRIMARY KEY,
    agent_id text NOT NULL UNIQUE,
    agent_address text NOT NULL,
    number text NOT NULL UNIQUE,
    name text NOT NULL,
    currency text NOT NULL DEFAULT 'NGN',
    status text NOT NULL DEFAULT 'active',
    balance_kobo bigint NOT NULL DEFAULT 0,
    created_at bigint NOT NULL
);

CREATE TABLE nickel.agent_account_activity (
    id text PRIMARY KEY,
    agent_id text NOT NULL,
    account_id text NOT NULL REFERENCES nickel.agent_accounts(id),
    operation text NOT NULL,
    created_at bigint NOT NULL
);

CREATE TABLE nickel.agent_activity (
    id text PRIMARY KEY,
    customer_id text NOT NULL REFERENCES nickel.customers(id),
    agent_id text NOT NULL,
    operation text NOT NULL,
    resource_id text,
    result text NOT NULL,
    created_at bigint NOT NULL
);

CREATE TABLE nickel.transfer_approvals (
    id text PRIMARY KEY,
    transfer_id text NOT NULL UNIQUE REFERENCES nickel.transfers(id),
    customer_id text NOT NULL REFERENCES nickel.customers(id),
    status text NOT NULL DEFAULT 'pending',
    expires_at bigint NOT NULL,
    transfer_fingerprint text NOT NULL,
    created_at bigint NOT NULL,
    resolved_at bigint
);

CREATE INDEX idx_entries_account ON nickel.ledger_entries(account_id, created_at);
CREATE INDEX idx_entries_customer ON nickel.ledger_entries(customer_id, created_at);
CREATE INDEX idx_transfers_customer ON nickel.transfers(customer_id, created_at);

CREATE OR REPLACE FUNCTION nickel.current_tenant_id()
RETURNS text
LANGUAGE sql
STABLE
AS $$
    SELECT NULLIF(current_setting('app.current_tenant', true), '')
$$;

CREATE OR REPLACE FUNCTION nickel.current_agent_id()
RETURNS text
LANGUAGE sql
STABLE
AS $$
    SELECT NULLIF(current_setting('app.current_agent', true), '')
$$;

CREATE OR REPLACE FUNCTION nickel.current_auth_email()
RETURNS text
LANGUAGE sql
STABLE
AS $$
    SELECT NULLIF(current_setting('app.auth_email', true), '')
$$;

CREATE OR REPLACE FUNCTION nickel.lookup_active_account(account_number text)
RETURNS TABLE (id text, customer_id text, number text, name text, currency text)
LANGUAGE sql
SECURITY DEFINER
SET search_path = nickel, pg_temp
AS $$
    SELECT a.id, a.customer_id, a.number, a.name, a.currency
    FROM nickel.accounts AS a
    WHERE a.number = account_number AND a.status = 'active'
    LIMIT 1
$$;

ALTER TABLE nickel.customers ENABLE ROW LEVEL SECURITY;
ALTER TABLE nickel.customers FORCE ROW LEVEL SECURITY;
CREATE POLICY customers_tenant_isolation ON nickel.customers
    USING (id = nickel.current_tenant_id() OR email = nickel.current_auth_email())
    WITH CHECK (id = nickel.current_tenant_id());

ALTER TABLE nickel.accounts ENABLE ROW LEVEL SECURITY;
ALTER TABLE nickel.accounts FORCE ROW LEVEL SECURITY;
CREATE POLICY accounts_tenant_isolation ON nickel.accounts
    USING (
        customer_id = nickel.current_tenant_id()
        OR EXISTS (
            SELECT 1
            FROM nickel.beneficiaries AS b
            WHERE b.account_id = accounts.id
              AND b.customer_id = nickel.current_tenant_id()
        )
    )
    WITH CHECK (customer_id = nickel.current_tenant_id());

ALTER TABLE nickel.ledger_transactions ENABLE ROW LEVEL SECURITY;
ALTER TABLE nickel.ledger_transactions FORCE ROW LEVEL SECURITY;
CREATE POLICY ledger_transactions_tenant_isolation ON nickel.ledger_transactions
    USING (
        EXISTS (
            SELECT 1
            FROM nickel.ledger_entries AS e
            WHERE e.transaction_id = ledger_transactions.id
              AND e.customer_id = nickel.current_tenant_id()
        )
    )
    WITH CHECK (nickel.current_tenant_id() IS NOT NULL);

ALTER TABLE nickel.ledger_entries ENABLE ROW LEVEL SECURITY;
ALTER TABLE nickel.ledger_entries FORCE ROW LEVEL SECURITY;
CREATE POLICY ledger_entries_tenant_isolation ON nickel.ledger_entries
    USING (customer_id = nickel.current_tenant_id())
    WITH CHECK (
        customer_id = nickel.current_tenant_id()
        OR EXISTS (
            SELECT 1
            FROM nickel.beneficiaries AS b
            WHERE b.account_id = ledger_entries.account_id
              AND b.customer_id = nickel.current_tenant_id()
        )
    );

ALTER TABLE nickel.beneficiaries ENABLE ROW LEVEL SECURITY;
ALTER TABLE nickel.beneficiaries FORCE ROW LEVEL SECURITY;
CREATE POLICY beneficiaries_tenant_isolation ON nickel.beneficiaries
    USING (customer_id = nickel.current_tenant_id())
    WITH CHECK (customer_id = nickel.current_tenant_id());

ALTER TABLE nickel.transfers ENABLE ROW LEVEL SECURITY;
ALTER TABLE nickel.transfers FORCE ROW LEVEL SECURITY;
CREATE POLICY transfers_tenant_isolation ON nickel.transfers
    USING (customer_id = nickel.current_tenant_id())
    WITH CHECK (customer_id = nickel.current_tenant_id());

ALTER TABLE nickel.idempotency ENABLE ROW LEVEL SECURITY;
ALTER TABLE nickel.idempotency FORCE ROW LEVEL SECURITY;
CREATE POLICY idempotency_tenant_isolation ON nickel.idempotency
    USING (customer_id = nickel.current_tenant_id())
    WITH CHECK (customer_id = nickel.current_tenant_id());

ALTER TABLE nickel.agent_sessions ENABLE ROW LEVEL SECURITY;
ALTER TABLE nickel.agent_sessions FORCE ROW LEVEL SECURITY;
CREATE POLICY agent_sessions_tenant_isolation ON nickel.agent_sessions
    USING (
        customer_id = nickel.current_tenant_id()
        OR id = NULLIF(current_setting('app.agent_session_id', true), '')
    )
    WITH CHECK (
        customer_id = nickel.current_tenant_id()
        OR agent_id = nickel.current_agent_id()
    );

ALTER TABLE nickel.agent_grants ENABLE ROW LEVEL SECURITY;
ALTER TABLE nickel.agent_grants FORCE ROW LEVEL SECURITY;
CREATE POLICY agent_grants_tenant_isolation ON nickel.agent_grants
    USING (
        customer_id = nickel.current_tenant_id()
        OR agent_id = nickel.current_agent_id()
    )
    WITH CHECK (
        customer_id = nickel.current_tenant_id()
        OR agent_id = nickel.current_agent_id()
    );

ALTER TABLE nickel.agent_auth_requests ENABLE ROW LEVEL SECURITY;
ALTER TABLE nickel.agent_auth_requests FORCE ROW LEVEL SECURITY;
CREATE POLICY agent_auth_requests_tenant_isolation ON nickel.agent_auth_requests
    USING (
        customer_id = nickel.current_tenant_id()
        OR agent_id = nickel.current_agent_id()
    )
    WITH CHECK (
        customer_id = nickel.current_tenant_id()
        OR agent_id = nickel.current_agent_id()
    );

ALTER TABLE nickel.agent_account_auth_requests ENABLE ROW LEVEL SECURITY;
ALTER TABLE nickel.agent_account_auth_requests FORCE ROW LEVEL SECURITY;
CREATE POLICY agent_account_requests_agent_isolation ON nickel.agent_account_auth_requests
    USING (agent_id = nickel.current_agent_id())
    WITH CHECK (agent_id = nickel.current_agent_id());

ALTER TABLE nickel.agent_accounts ENABLE ROW LEVEL SECURITY;
ALTER TABLE nickel.agent_accounts FORCE ROW LEVEL SECURITY;
CREATE POLICY agent_accounts_agent_isolation ON nickel.agent_accounts
    USING (agent_id = nickel.current_agent_id())
    WITH CHECK (agent_id = nickel.current_agent_id());

ALTER TABLE nickel.agent_account_activity ENABLE ROW LEVEL SECURITY;
ALTER TABLE nickel.agent_account_activity FORCE ROW LEVEL SECURITY;
CREATE POLICY agent_account_activity_agent_isolation ON nickel.agent_account_activity
    USING (agent_id = nickel.current_agent_id())
    WITH CHECK (agent_id = nickel.current_agent_id());

ALTER TABLE nickel.agent_activity ENABLE ROW LEVEL SECURITY;
ALTER TABLE nickel.agent_activity FORCE ROW LEVEL SECURITY;
CREATE POLICY agent_activity_tenant_isolation ON nickel.agent_activity
    USING (customer_id = nickel.current_tenant_id())
    WITH CHECK (customer_id = nickel.current_tenant_id());

ALTER TABLE nickel.transfer_approvals ENABLE ROW LEVEL SECURITY;
ALTER TABLE nickel.transfer_approvals FORCE ROW LEVEL SECURITY;
CREATE POLICY transfer_approvals_tenant_isolation ON nickel.transfer_approvals
    USING (customer_id = nickel.current_tenant_id())
    WITH CHECK (customer_id = nickel.current_tenant_id());

REVOKE ALL ON FUNCTION nickel.lookup_active_account(text) FROM PUBLIC;
