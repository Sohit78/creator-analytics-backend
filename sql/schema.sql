-- UUID setup
CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- Dev reset to enforce UUID IDs (remove DROP statements if you need non-destructive migration)
DROP TABLE IF EXISTS public.analytics CASCADE;
DROP TABLE IF EXISTS public.creators CASCADE;
DROP TABLE IF EXISTS public.users CASCADE;

CREATE TABLE public.users (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name VARCHAR(120) NOT NULL,
  email VARCHAR(190) NOT NULL UNIQUE,
  password_hash VARCHAR(255) NOT NULL,
  role TEXT NOT NULL DEFAULT 'user' CHECK (role IN ('user', 'admin')),
  is_disabled BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE public.creators (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  name VARCHAR(120) NOT NULL,
  platform TEXT NOT NULL CHECK (platform IN ('Instagram', 'YouTube', 'X')),
  username VARCHAR(120) NOT NULL,
  profile_image_url TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT uq_creator_platform_username UNIQUE (platform, username)
);

CREATE TABLE public.analytics (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  creator_id UUID NOT NULL UNIQUE REFERENCES public.creators(id) ON DELETE CASCADE,
  followers INTEGER NOT NULL CHECK (followers >= 0),
  engagement_rate NUMERIC(5,2) NOT NULL CHECK (engagement_rate >= 0),
  avg_likes INTEGER NOT NULL CHECK (avg_likes >= 0),
  avg_comments INTEGER NOT NULL CHECK (avg_comments >= 0),
  historical_data JSONB NOT NULL DEFAULT '[]'::jsonb,
  last_updated TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_creators_user_id ON public.creators(user_id);
CREATE INDEX idx_analytics_creator_id ON public.analytics(creator_id);

-- Backend-only access grants (Express server uses service role key)
GRANT USAGE ON SCHEMA public TO service_role;
GRANT ALL PRIVILEGES ON TABLE public.users TO service_role;
GRANT ALL PRIVILEGES ON TABLE public.creators TO service_role;
GRANT ALL PRIVILEGES ON TABLE public.analytics TO service_role;

-- Optional: if RLS was enabled previously, disable for these backend-managed tables
ALTER TABLE public.users DISABLE ROW LEVEL SECURITY;
ALTER TABLE public.creators DISABLE ROW LEVEL SECURITY;
ALTER TABLE public.analytics DISABLE ROW LEVEL SECURITY;

-- Optional admin seed user (replace password hash before using in production)
-- INSERT INTO public.users (name, email, password_hash, role)
-- VALUES ('Admin', 'admin@example.com', '$2a$12$PLACEHOLDER_HASH', 'admin');
