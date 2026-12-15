-- ============================================================================
-- 0006_access_invalidation_and_permissions.sql
-- Adds configurable upload/download permissions, recursive private-parent
-- folder protection in RLS, and server-side access code version tracking
-- so rotating or removing any access code invalidates existing sessions.
-- ============================================================================

-- 1. Configurable upload and download permissions on site_settings
ALTER TABLE public.site_settings
  ADD COLUMN IF NOT EXISTS uploads_enabled BOOLEAN NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS contributor_uploads_enabled BOOLEAN NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS public_downloads_enabled BOOLEAN NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS contributor_downloads_enabled BOOLEAN NOT NULL DEFAULT true;

-- 2. Server-only access version registry for immediate session/grant invalidation
CREATE TABLE IF NOT EXISTS public.access_versions (
  scope_key TEXT PRIMARY KEY,
  version BIGINT NOT NULL DEFAULT 1,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE public.access_versions ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.access_versions FROM PUBLIC, anon, authenticated;
GRANT ALL ON public.access_versions TO service_role;

INSERT INTO public.access_versions (scope_key, version) VALUES
  ('admin', 1),
  ('contributor', 1)
ON CONFLICT (scope_key) DO NOTHING;

CREATE OR REPLACE FUNCTION public.bump_access_version(p_scope_key TEXT)
RETURNS BIGINT
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_next BIGINT;
BEGIN
  INSERT INTO public.access_versions (scope_key, version, updated_at)
  VALUES (p_scope_key, 2, now())
  ON CONFLICT (scope_key) DO UPDATE
  SET version = public.access_versions.version + 1,
      updated_at = now()
  RETURNING version INTO v_next;
  RETURN v_next;
END;
$$;

REVOKE ALL ON FUNCTION public.bump_access_version(TEXT) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.bump_access_version(TEXT) TO service_role;

-- 3. Recursive check: a folder is public ONLY if itself, every ancestor folder,
--    and any linked workshop are all public.
CREATE OR REPLACE FUNCTION public.is_folder_effectively_public(p_folder_id UUID)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  WITH RECURSIVE ancestors AS (
    SELECT id, parent_id, workshop_id, is_public, 0 AS depth
    FROM public.folders
    WHERE id = p_folder_id
    UNION ALL
    SELECT p.id, p.parent_id, p.workshop_id, p.is_public, a.depth + 1
    FROM public.folders p
    JOIN ancestors a ON a.parent_id = p.id
    WHERE a.depth < 32
  )
  SELECT
    EXISTS (SELECT 1 FROM ancestors WHERE id = p_folder_id)
    AND NOT EXISTS (SELECT 1 FROM ancestors WHERE is_public = false)
    AND NOT EXISTS (
      SELECT 1
      FROM ancestors a
      JOIN public.workshops w ON w.id = a.workshop_id
      WHERE w.is_public = false
    );
$$;

GRANT EXECUTE ON FUNCTION public.is_folder_effectively_public(UUID) TO anon, authenticated, service_role;

-- 4. Enforce recursive private-parent folder protection in RLS SELECT policies
DROP POLICY IF EXISTS "Public read public folders" ON public.folders;
CREATE POLICY "Public read public folders"
  ON public.folders FOR SELECT
  TO anon, authenticated
  USING (public.is_folder_effectively_public(id));

DROP POLICY IF EXISTS "Public read active public files" ON public.files;
CREATE POLICY "Public read active public files"
  ON public.files FOR SELECT
  TO anon, authenticated
  USING (
    is_public = true
    AND status = 'active'
    AND public.is_folder_effectively_public(folder_id)
  );

-- 5. Update restricted stubs RPC so descendant folders under private parents
--    also show as locked nodes without exposing files or hashes.
CREATE OR REPLACE FUNCTION public.get_restricted_access_stubs()
RETURNS JSONB
LANGUAGE sql
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT jsonb_build_object(
    'restricted_workshops', COALESCE((
      SELECT jsonb_agg(jsonb_build_object(
        'id', w.id,
        'slug', w.slug,
        'title', w.title,
        'workshop_date', w.workshop_date,
        'is_public', w.is_public,
        'root_folder_id', w.root_folder_id,
        'has_access_code', EXISTS (
          SELECT 1 FROM public.workshop_access_codes wac WHERE wac.workshop_id = w.id
        )
      ) ORDER BY w.created_at DESC)
      FROM public.workshops w
      WHERE w.is_public = false
    ), '[]'::jsonb),
    'restricted_folders', COALESCE((
      SELECT jsonb_agg(jsonb_build_object(
        'id', f.id,
        'parent_id', f.parent_id,
        'workshop_id', f.workshop_id,
        'name', f.name,
        'path', f.path,
        'is_public', false,
        'sort_order', f.sort_order,
        'created_at', f.created_at,
        'updated_at', f.updated_at,
        'has_access_code', EXISTS (
          SELECT 1 FROM public.folder_access_codes fac WHERE fac.folder_id = f.id
        )
      ) ORDER BY f.sort_order ASC, f.name ASC)
      FROM public.folders f
      WHERE NOT public.is_folder_effectively_public(f.id)
    ), '[]'::jsonb),
    'protected_workshop_ids', COALESCE((
      SELECT jsonb_agg(wac.workshop_id)
      FROM public.workshop_access_codes wac
    ), '[]'::jsonb),
    'protected_folder_ids', COALESCE((
      SELECT jsonb_agg(fac.folder_id)
      FROM public.folder_access_codes fac
    ), '[]'::jsonb)
  );
$$;

GRANT EXECUTE ON FUNCTION public.get_restricted_access_stubs() TO anon, authenticated, service_role;
