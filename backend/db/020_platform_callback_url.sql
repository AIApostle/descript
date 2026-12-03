ALTER TABLE public.platforms
    ADD COLUMN IF NOT EXISTS callback_url VARCHAR(2048);
