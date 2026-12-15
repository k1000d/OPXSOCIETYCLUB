-- ============================================================================
-- 0004_storage_buckets.sql
-- Private storage bucket configuration. Zero public read/write policies:
-- all file access flows through Edge Functions generating short-lived signed URLs.
-- ============================================================================

INSERT INTO storage.buckets (id, name, public, file_size_limit)
VALUES (
  'collective-vault',
  'collective-vault',
  false,
  52428800 -- 50 MB hard ceiling at bucket level (app defaults to 30 MB, admin configurable)
)
ON CONFLICT (id) DO UPDATE SET
  public = false,
  file_size_limit = EXCLUDED.file_size_limit;
