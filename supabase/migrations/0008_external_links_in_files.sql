-- ============================================================================
-- 0008_external_links_in_files.sql
-- Adds optional external_url support to public.files and allows storage_path
-- to be NULL for external-link-only project entries (0 storage bytes used).
-- ============================================================================

ALTER TABLE public.files
  ADD COLUMN IF NOT EXISTS external_url TEXT NULL;

ALTER TABLE public.files
  ALTER COLUMN storage_path DROP NOT NULL;
