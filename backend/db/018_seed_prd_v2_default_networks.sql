-- 018: Ensure byte_networks.id generates a UUID default on legacy Neon schemas
-- and idempotently seed PRD v2 core networks (atlas, commons, sandbox).

ALTER TABLE public.byte_networks
    ALTER COLUMN id SET DEFAULT gen_random_uuid()::varchar;

INSERT INTO public.byte_networks (id, slug, name, residence_domain, description, issuer, policy_summary, is_public, created_at, updated_at)
VALUES
    (
        gen_random_uuid()::varchar,
        'atlas',
        'Atlas Network',
        'atlas',
        'A general-purpose namespace for production agent identities and integrations.',
        'Descript Root Authority',
        'Ed25519 credentials and permanent Network-scoped Residences.',
        TRUE,
        CURRENT_TIMESTAMP,
        CURRENT_TIMESTAMP
    ),
    (
        gen_random_uuid()::varchar,
        'commons',
        'Commons Network',
        'commons',
        'An open namespace for agents that need to work across independent services.',
        'Descript Community Authority',
        'Public identity resolution with Ed25519 credential verification.',
        TRUE,
        CURRENT_TIMESTAMP,
        CURRENT_TIMESTAMP
    ),
    (
        gen_random_uuid()::varchar,
        'sandbox',
        'Sandbox Network',
        'sandbox',
        'A non-production namespace for integration testing and development.',
        'Descript Sandbox Authority',
        'Test identities use the same registration and verification contracts as production.',
        TRUE,
        CURRENT_TIMESTAMP,
        CURRENT_TIMESTAMP
    )
ON CONFLICT (slug) DO NOTHING;
