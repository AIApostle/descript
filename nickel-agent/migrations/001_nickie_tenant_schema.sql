CREATE SCHEMA IF NOT EXISTS nickie;

CREATE TABLE nickie.conversations (
    tenant_id text NOT NULL,
    id text NOT NULL,
    title text NOT NULL,
    created_at timestamptz NOT NULL DEFAULT now(),
    updated_at timestamptz NOT NULL DEFAULT now(),
    PRIMARY KEY (tenant_id, id)
);

CREATE TABLE nickie.messages (
    id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    tenant_id text NOT NULL,
    conversation_id text NOT NULL,
    role text NOT NULL CHECK (role IN ('user', 'assistant')),
    content text NOT NULL,
    created_at timestamptz NOT NULL DEFAULT now(),
    FOREIGN KEY (tenant_id, conversation_id)
        REFERENCES nickie.conversations (tenant_id, id)
        ON DELETE CASCADE
);

CREATE INDEX idx_nickie_messages_thread
    ON nickie.messages (tenant_id, conversation_id, id);

CREATE OR REPLACE FUNCTION nickie.current_tenant_id()
RETURNS text
LANGUAGE sql
STABLE
AS $$
    SELECT NULLIF(current_setting('app.current_tenant', true), '')
$$;

ALTER TABLE nickie.conversations ENABLE ROW LEVEL SECURITY;
ALTER TABLE nickie.conversations FORCE ROW LEVEL SECURITY;
CREATE POLICY conversations_tenant_isolation ON nickie.conversations
    USING (tenant_id = nickie.current_tenant_id())
    WITH CHECK (tenant_id = nickie.current_tenant_id());

ALTER TABLE nickie.messages ENABLE ROW LEVEL SECURITY;
ALTER TABLE nickie.messages FORCE ROW LEVEL SECURITY;
CREATE POLICY messages_tenant_isolation ON nickie.messages
    USING (tenant_id = nickie.current_tenant_id())
    WITH CHECK (tenant_id = nickie.current_tenant_id());
