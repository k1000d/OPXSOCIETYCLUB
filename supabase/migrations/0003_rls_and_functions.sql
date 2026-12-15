-- ============================================================================
-- 0003_rls_and_functions.sql
-- Strict Row Level Security policies, real storage aggregation, and atomic
-- quota reservation functions.
-- ============================================================================

-- Enable RLS on all tables
ALTER TABLE public.site_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.access_secrets ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.auth_attempts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.folders ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.workshops ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.workshop_access_codes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.folder_access_codes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.files ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.quota_reservations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.net_art_links ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.lab_projects ENABLE ROW LEVEL SECURITY;

-- Note: access_secrets, auth_attempts, workshop_access_codes, folder_access_codes,
-- and quota_reservations intentionally have NO anon/authenticated policies.
-- Only Edge Functions using service_role can read or mutate them.

-- Public Read-Only Policies
DROP POLICY IF EXISTS "Public read site settings" ON public.site_settings;
CREATE POLICY "Public read site settings"
  ON public.site_settings FOR SELECT
  TO anon, authenticated
  USING (true);

DROP POLICY IF EXISTS "Public read public folders" ON public.folders;
CREATE POLICY "Public read public folders"
  ON public.folders FOR SELECT
  TO anon, authenticated
  USING (is_public = true);

DROP POLICY IF EXISTS "Public read public workshops" ON public.workshops;
CREATE POLICY "Public read public workshops"
  ON public.workshops FOR SELECT
  TO anon, authenticated
  USING (is_public = true);

DROP POLICY IF EXISTS "Public read active public files" ON public.files;
CREATE POLICY "Public read active public files"
  ON public.files FOR SELECT
  TO anon, authenticated
  USING (is_public = true AND status = 'active');

DROP POLICY IF EXISTS "Public read net art links" ON public.net_art_links;
CREATE POLICY "Public read net art links"
  ON public.net_art_links FOR SELECT
  TO anon, authenticated
  USING (true);

DROP POLICY IF EXISTS "Public read public lab projects" ON public.lab_projects;
CREATE POLICY "Public read public lab projects"
  ON public.lab_projects FOR SELECT
  TO anon, authenticated
  USING (is_public = true);

-- ============================================================================
-- Real Storage Telemetry & Atomic Quota Functions
-- ============================================================================

CREATE OR REPLACE FUNCTION public.get_storage_stats()
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_quota BIGINT;
  v_used BIGINT;
  v_reserved BIGINT;
  v_file_count INTEGER;
  v_project_count INTEGER;
  v_last_updated TIMESTAMPTZ;
BEGIN
  SELECT storage_quota_bytes INTO v_quota FROM public.site_settings WHERE id = 1;

  -- Clean stale expired reservations
  DELETE FROM public.quota_reservations WHERE expires_at < now();

  SELECT
    COALESCE(SUM(size_bytes + preview_size_bytes), 0),
    COUNT(*),
    COUNT(*) FILTER (WHERE extension IN ('.toe', '.tox', '.avc', '.avp', '.zip', '.rar', '.html', '.glsl', '.js')),
    COALESCE(MAX(updated_at), now())
  INTO v_used, v_file_count, v_project_count, v_last_updated
  FROM public.files
  WHERE status = 'active';

  SELECT COALESCE(SUM(reserved_bytes), 0) INTO v_reserved FROM public.quota_reservations;

  RETURN jsonb_build_object(
    'quota_bytes', COALESCE(v_quota, 1073741824),
    'used_bytes', v_used,
    'reserved_bytes', v_reserved,
    'remaining_bytes', GREATEST(COALESCE(v_quota, 1073741824) - v_used - v_reserved, 0),
    'file_count', v_file_count,
    'project_count', v_project_count,
    'last_updated', v_last_updated
  );
END;
$$;

-- Recursive accumulated folder sizes (includes preview media size)
CREATE OR REPLACE FUNCTION public.get_folder_sizes()
RETURNS TABLE(folder_id UUID, total_bytes BIGINT, direct_file_count BIGINT)
LANGUAGE sql
SECURITY DEFINER
SET search_path = public
AS $$
  WITH RECURSIVE folder_tree AS (
    SELECT id AS root_id, id AS descendant_id
    FROM public.folders
    UNION ALL
    SELECT ft.root_id, f.id
    FROM folder_tree ft
    JOIN public.folders f ON f.parent_id = ft.descendant_id
  ),
  direct_counts AS (
    SELECT folder_id, COUNT(*) AS cnt
    FROM public.files
    WHERE status = 'active'
    GROUP BY folder_id
  )
  SELECT
    ft.root_id AS folder_id,
    COALESCE(SUM(fl.size_bytes + fl.preview_size_bytes), 0)::BIGINT AS total_bytes,
    COALESCE(dc.cnt, 0)::BIGINT AS direct_file_count
  FROM folder_tree ft
  LEFT JOIN public.files fl
    ON fl.folder_id = ft.descendant_id AND fl.status = 'active'
  LEFT JOIN direct_counts dc
    ON dc.folder_id = ft.root_id
  GROUP BY ft.root_id, dc.cnt;
$$;

-- Atomic server-side quota reservation (called strictly by Edge Functions)
CREATE OR REPLACE FUNCTION public.reserve_upload_quota(
  p_bytes BIGINT,
  p_file_id UUID
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_quota BIGINT;
  v_used BIGINT;
  v_reserved BIGINT;
  v_res_id UUID;
BEGIN
  IF p_bytes < 0 THEN
    RAISE EXCEPTION 'INVALID_BYTE_COUNT';
  END IF;

  -- Row lock serializes concurrent upload quota checks
  SELECT storage_quota_bytes INTO v_quota
  FROM public.site_settings
  WHERE id = 1
  FOR UPDATE;

  DELETE FROM public.quota_reservations WHERE expires_at < now();

  SELECT COALESCE(SUM(size_bytes + preview_size_bytes), 0)
  INTO v_used
  FROM public.files
  WHERE status = 'active';

  SELECT COALESCE(SUM(reserved_bytes), 0)
  INTO v_reserved
  FROM public.quota_reservations;

  IF (v_used + v_reserved + p_bytes) > v_quota THEN
    RAISE EXCEPTION 'STORAGE_QUOTA_EXCEEDED';
  END IF;

  INSERT INTO public.quota_reservations (file_id, reserved_bytes, expires_at)
  VALUES (p_file_id, p_bytes, now() + interval '15 minutes')
  RETURNING id INTO v_res_id;

  RETURN jsonb_build_object(
    'reservation_id', v_res_id,
    'quota_bytes', v_quota,
    'used_bytes', v_used,
    'reserved_bytes', v_reserved + p_bytes,
    'remaining_bytes', GREATEST(v_quota - (v_used + v_reserved + p_bytes), 0)
  );
END;
$$;

CREATE OR REPLACE FUNCTION public.increment_download_count(p_file_id UUID)
RETURNS VOID
LANGUAGE sql
SECURITY DEFINER
SET search_path = public
AS $$
  UPDATE public.files
  SET download_count = download_count + 1
  WHERE id = p_file_id AND status = 'active';
$$;

-- Lock down reserve_upload_quota and increment_download_count from direct anon RPC calls
REVOKE ALL ON FUNCTION public.reserve_upload_quota(BIGINT, UUID) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.increment_download_count(UUID) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.get_storage_stats() TO anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.get_folder_sizes() TO anon, authenticated, service_role;
