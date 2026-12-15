-- ============================================================================
-- 0005_permissions_and_access_helpers.sql
-- Incremental permission fixes for Edge Functions & frontend without altering
-- existing tables, data, RLS policies, or private bucket settings.
-- ============================================================================

-- 1. Ensure schema & table privileges match RLS model
GRANT USAGE ON SCHEMA public TO anon, authenticated, service_role;

GRANT SELECT ON
  public.site_settings,
  public.folders,
  public.workshops,
  public.files,
  public.net_art_links,
  public.lab_projects
TO anon, authenticated;

-- Keep secret, rate-limit, access-code, and reservation tables strictly server-only
REVOKE ALL ON
  public.access_secrets,
  public.auth_attempts,
  public.workshop_access_codes,
  public.folder_access_codes,
  public.quota_reservations
FROM PUBLIC, anon, authenticated;

GRANT ALL ON ALL TABLES IN SCHEMA public TO service_role;
GRANT ALL ON ALL SEQUENCES IN SCHEMA public TO service_role;

-- 2. Restore EXECUTE on server-only RPCs for service_role
-- (0003 revoked PUBLIC without re-granting service_role, which is non-superuser in Supabase)
REVOKE ALL ON FUNCTION public.reserve_upload_quota(BIGINT, UUID) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.increment_download_count(UUID) FROM PUBLIC, anon, authenticated;

GRANT EXECUTE ON FUNCTION public.reserve_upload_quota(BIGINT, UUID) TO service_role;
GRANT EXECUTE ON FUNCTION public.increment_download_count(UUID) TO service_role;
GRANT EXECUTE ON FUNCTION public.get_storage_stats() TO anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.get_folder_sizes() TO anon, authenticated, service_role;

-- 3. Safe non-secret stubs so visitors can see locked folders/workshops and enter access codes,
--    and admins can see which folders/workshops have access codes configured (zero hashes exposed).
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
        'is_public', f.is_public,
        'sort_order', f.sort_order,
        'created_at', f.created_at,
        'updated_at', f.updated_at,
        'has_access_code', EXISTS (
          SELECT 1 FROM public.folder_access_codes fac WHERE fac.folder_id = f.id
        )
      ) ORDER BY f.sort_order ASC, f.name ASC)
      FROM public.folders f
      WHERE f.is_public = false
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
