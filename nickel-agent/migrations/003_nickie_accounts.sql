CREATE TABLE nickie.users (
    id text PRIMARY KEY,
    tenant_id text NOT NULL UNIQUE CHECK (tenant_id = id),
    name text NOT NULL,
    email text NOT NULL UNIQUE,
    password_hash text NOT NULL,
    created_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE nickie.users ENABLE ROW LEVEL SECURITY;
ALTER TABLE nickie.users FORCE ROW LEVEL SECURITY;
CREATE POLICY users_tenant_isolation ON nickie.users
    USING (
        tenant_id = nickie.current_tenant_id()
        OR email = NULLIF(current_setting('app.auth_email', true), '')
    )
    WITH CHECK (tenant_id = nickie.current_tenant_id());

GRANT SELECT, INSERT ON nickie.users TO nickie_runtime;
