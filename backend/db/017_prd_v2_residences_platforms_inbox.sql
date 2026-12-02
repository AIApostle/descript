-- 017: PRD v2 alignment — permanent residence reservations, relying platforms,
-- platform credentials, v2 authentication challenges, and programmatic agent inbox.

-- 1. Agents permanent address & archive support
ALTER TABLE public.agents ADD COLUMN IF NOT EXISTS address VARCHAR(192);
ALTER TABLE public.agents ADD COLUMN IF NOT EXISTS archived_at TIMESTAMPTZ;
CREATE INDEX IF NOT EXISTS idx_agents_address ON public.agents(address);

-- 2. Permanent Residence reservations (must survive agent deletion/revocation)
CREATE TABLE IF NOT EXISTS public.residence_reservations (
    id VARCHAR(64) PRIMARY KEY,
    network_slug VARCHAR(64) NOT NULL REFERENCES public.byte_networks(slug) ON DELETE RESTRICT,
    normalized_residence VARCHAR(64) NOT NULL,
    display_residence VARCHAR(64) NOT NULL,
    agent_id VARCHAR(64),
    status VARCHAR(24) NOT NULL DEFAULT 'reserved',
    reserved_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT uq_residence_reservations_network_norm UNIQUE (network_slug, normalized_residence)
);

CREATE INDEX IF NOT EXISTS idx_residence_reservations_network ON public.residence_reservations(network_slug);
CREATE INDEX IF NOT EXISTS idx_residence_reservations_agent_id ON public.residence_reservations(agent_id);

-- 3. Relying Platforms & Platform Credentials
CREATE TABLE IF NOT EXISTS public.platforms (
    id VARCHAR(64) PRIMARY KEY,
    owner_id VARCHAR(64) NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
    name VARCHAR(128) NOT NULL,
    slug VARCHAR(64) UNIQUE NOT NULL,
    domain VARCHAR(128),
    description TEXT,
    allowed_audiences JSONB NOT NULL DEFAULT '[]'::jsonb,
    status VARCHAR(24) NOT NULL DEFAULT 'active',
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_platforms_owner_id ON public.platforms(owner_id);
CREATE INDEX IF NOT EXISTS idx_platforms_slug ON public.platforms(slug);
CREATE INDEX IF NOT EXISTS idx_platforms_status ON public.platforms(status);

CREATE TABLE IF NOT EXISTS public.platform_credentials (
    id VARCHAR(64) PRIMARY KEY,
    platform_id VARCHAR(64) NOT NULL REFERENCES public.platforms(id) ON DELETE CASCADE,
    client_id VARCHAR(64) UNIQUE NOT NULL,
    secret_prefix VARCHAR(24) NOT NULL,
    secret_hash VARCHAR(64) UNIQUE NOT NULL,
    scopes JSONB NOT NULL DEFAULT '["challenges:create", "challenges:verify"]'::jsonb,
    status VARCHAR(24) NOT NULL DEFAULT 'active',
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    rotated_at TIMESTAMPTZ,
    revoked_at TIMESTAMPTZ,
    last_used_at TIMESTAMPTZ
);

CREATE INDEX IF NOT EXISTS idx_platform_credentials_platform_id ON public.platform_credentials(platform_id);
CREATE INDEX IF NOT EXISTS idx_platform_credentials_client_id ON public.platform_credentials(client_id);

-- 4. Extend auth_challenges for v2 platform-bound requests & atomic consumption
ALTER TABLE public.auth_challenges ADD COLUMN IF NOT EXISTS platform_id VARCHAR(64);
ALTER TABLE public.auth_challenges ADD COLUMN IF NOT EXISTS request_id VARCHAR(64);
ALTER TABLE public.auth_challenges ADD COLUMN IF NOT EXISTS purpose VARCHAR(128);
ALTER TABLE public.auth_challenges ADD COLUMN IF NOT EXISTS context_hash VARCHAR(64);
ALTER TABLE public.auth_challenges ADD COLUMN IF NOT EXISTS protocol_version VARCHAR(32) NOT NULL DEFAULT 'v1-nonce';
ALTER TABLE public.auth_challenges ADD COLUMN IF NOT EXISTS status VARCHAR(24) NOT NULL DEFAULT 'created';
ALTER TABLE public.auth_challenges ADD COLUMN IF NOT EXISTS idempotency_key VARCHAR(128);

CREATE UNIQUE INDEX IF NOT EXISTS uq_auth_challenges_request_id
    ON public.auth_challenges(request_id) WHERE request_id IS NOT NULL;
CREATE UNIQUE INDEX IF NOT EXISTS uq_auth_challenges_platform_idempotency
    ON public.auth_challenges(platform_id, idempotency_key) WHERE idempotency_key IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_auth_challenges_platform_id ON public.auth_challenges(platform_id);

-- 5. Programmatic Agent Inbox messages (delivery target for v2 challenges)
CREATE TABLE IF NOT EXISTS public.inbox_messages (
    id VARCHAR(64) PRIMARY KEY,
    agent_id VARCHAR(64) NOT NULL REFERENCES public.agents(id) ON DELETE CASCADE,
    message_type VARCHAR(32) NOT NULL DEFAULT 'auth_challenge',
    challenge_id VARCHAR(64) REFERENCES public.auth_challenges(id) ON DELETE CASCADE,
    platform_id VARCHAR(64),
    platform_name VARCHAR(128),
    audience VARCHAR(128),
    payload JSONB NOT NULL DEFAULT '{}'::jsonb,
    status VARCHAR(24) NOT NULL DEFAULT 'pending',
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    retrieved_at TIMESTAMPTZ,
    expires_at TIMESTAMPTZ NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_inbox_messages_agent_id ON public.inbox_messages(agent_id);
CREATE INDEX IF NOT EXISTS idx_inbox_messages_status ON public.inbox_messages(status);
CREATE INDEX IF NOT EXISTS idx_inbox_messages_challenge_id ON public.inbox_messages(challenge_id);

-- 6. Allow platform & residence audit events without requiring non-null agent_id
ALTER TABLE public.audit_events ALTER COLUMN agent_id DROP NOT NULL;
ALTER TABLE public.audit_events ADD COLUMN IF NOT EXISTS resource_type VARCHAR(32);
ALTER TABLE public.audit_events ADD COLUMN IF NOT EXISTS resource_id VARCHAR(64);
CREATE INDEX IF NOT EXISTS idx_audit_events_resource ON public.audit_events(resource_type, resource_id);
