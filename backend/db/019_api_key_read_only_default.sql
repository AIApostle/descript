-- New API keys should grant read access only unless the developer requests more.
ALTER TABLE public.api_keys
    ALTER COLUMN scopes SET DEFAULT '["agents:read"]'::jsonb;
