-- ============================================================================
-- 0009_shared_resources.sql
-- Global collaborative hyperlink directory ("Shared Resources") rendered on the
-- main Workshops page (#/workshops) across all workshops.
-- ============================================================================

CREATE TABLE IF NOT EXISTS public.shared_resource_directory (
  id INTEGER PRIMARY KEY DEFAULT 1 CHECK (id = 1),
  title TEXT NOT NULL DEFAULT 'Shared Resources',
  description TEXT NOT NULL DEFAULT 'Collaborative hyperlink directory shared across collective workshops.',
  ascii_art TEXT NOT NULL DEFAULT '',
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.shared_resource_categories (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  title TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  ascii_art TEXT NOT NULL DEFAULT '',
  sort_order INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_shared_resource_categories_order
  ON public.shared_resource_categories (sort_order ASC, created_at ASC);

CREATE TABLE IF NOT EXISTS public.shared_resources (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  category_id UUID NOT NULL REFERENCES public.shared_resource_categories(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  url TEXT NOT NULL CHECK (url ~* '^https?://'),
  description TEXT NOT NULL DEFAULT '',
  contributor_name TEXT NULL,
  sort_order INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_shared_resources_category_order
  ON public.shared_resources (category_id, sort_order ASC, created_at ASC);

ALTER TABLE public.shared_resource_directory ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.shared_resource_categories ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.shared_resources ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Public read shared resource directory" ON public.shared_resource_directory;
CREATE POLICY "Public read shared resource directory"
  ON public.shared_resource_directory FOR SELECT
  TO anon, authenticated
  USING (true);

DROP POLICY IF EXISTS "Public read shared resource categories" ON public.shared_resource_categories;
CREATE POLICY "Public read shared resource categories"
  ON public.shared_resource_categories FOR SELECT
  TO anon, authenticated
  USING (true);

DROP POLICY IF EXISTS "Public read shared resources" ON public.shared_resources;
CREATE POLICY "Public read shared resources"
  ON public.shared_resources FOR SELECT
  TO anon, authenticated
  USING (true);

-- Seed singleton directory metadata row (id = 1)
INSERT INTO public.shared_resource_directory (id, title, description, ascii_art)
VALUES (
  1,
  'Shared Resources',
  'Collaborative hyperlink directory shared across collective workshops.',
  E'+------------------------------------------+\n| INDEX // SHARED_RESOURCES.DIR            |\n+------------------------------------------+'
)
ON CONFLICT (id) DO NOTHING;
