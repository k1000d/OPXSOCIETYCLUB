-- ============================================================================
-- 0007_collective_media_quota.sql
-- Includes private-storage collective logo & member portrait byte sizes in
-- get_storage_stats() and reserve_upload_quota(), and clears unmodified
-- initial placeholder member/contact records from collective_info.
-- Zero new tables or schema columns are added.
-- ============================================================================

CREATE OR REPLACE FUNCTION public.get_collective_media_bytes()
RETURNS BIGINT
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT COALESCE((
    SELECT
      CASE
        WHEN NULLIF(collective_info->>'logo_image_path', '') IS NOT NULL
          THEN COALESCE(NULLIF(collective_info->>'logo_size_bytes', '')::BIGINT, 0)
        ELSE 0
      END
      +
      COALESCE((
        SELECT SUM(
          CASE
            WHEN NULLIF(elem->>'image_path', '') IS NOT NULL
              THEN COALESCE(NULLIF(elem->>'image_size_bytes', '')::BIGINT, 0)
            ELSE 0
          END
        )
        FROM jsonb_array_elements(COALESCE(collective_info->'members', '[]'::jsonb)) AS elem
      ), 0)
    FROM public.site_settings
    WHERE id = 1
  ), 0)::BIGINT;
$$;

REVOKE ALL ON FUNCTION public.get_collective_media_bytes() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.get_collective_media_bytes() TO service_role;

CREATE OR REPLACE FUNCTION public.get_storage_stats()
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_quota BIGINT;
  v_files_used BIGINT;
  v_collective_bytes BIGINT;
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
  INTO v_files_used, v_file_count, v_project_count, v_last_updated
  FROM public.files
  WHERE status = 'active';

  v_collective_bytes := public.get_collective_media_bytes();
  v_used := v_files_used + v_collective_bytes;

  SELECT COALESCE(SUM(reserved_bytes), 0) INTO v_reserved FROM public.quota_reservations;

  RETURN jsonb_build_object(
    'quota_bytes', COALESCE(v_quota, 1073741824),
    'used_bytes', v_used,
    'collective_media_bytes', v_collective_bytes,
    'reserved_bytes', v_reserved,
    'remaining_bytes', GREATEST(COALESCE(v_quota, 1073741824) - v_used - v_reserved, 0),
    'file_count', v_file_count,
    'project_count', v_project_count,
    'last_updated', v_last_updated
  );
END;
$$;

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
  v_files_used BIGINT;
  v_collective_bytes BIGINT;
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
  INTO v_files_used
  FROM public.files
  WHERE status = 'active';

  v_collective_bytes := public.get_collective_media_bytes();
  v_used := v_files_used + v_collective_bytes;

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
    'collective_media_bytes', v_collective_bytes,
    'reserved_bytes', v_reserved + p_bytes,
    'remaining_bytes', GREATEST(v_quota - (v_used + v_reserved + p_bytes), 0)
  );
END;
$$;

REVOKE ALL ON FUNCTION public.reserve_upload_quota(BIGINT, UUID) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.reserve_upload_quota(BIGINT, UUID) TO service_role;
GRANT EXECUTE ON FUNCTION public.get_storage_stats() TO anon, authenticated, service_role;

-- Clear unmodified seed placeholder members & contact email if still untouched
UPDATE public.site_settings
SET collective_info = (
  collective_info
  || CASE
       WHEN collective_info->>'contact_email' = 'archive@opxsociety.club'
       THEN jsonb_build_object('contact_email', '')
       ELSE '{}'::jsonb
     END
  || CASE
       WHEN collective_info->'members' = '[
         {"name": "M. Valenzuela", "role": "TouchDesigner / Systems", "link": ""},
         {"name": "S. Kurosawa", "role": "GLSL / Shader Synthesis", "link": ""},
         {"name": "A. Lindqvist", "role": "Resolume / Live Stage", "link": ""},
         {"name": "C. Mendoza", "role": "Net Art / Spatial Audio", "link": ""}
       ]'::jsonb
       THEN jsonb_build_object('members', '[]'::jsonb)
       ELSE '{}'::jsonb
     END
)
WHERE id = 1;
