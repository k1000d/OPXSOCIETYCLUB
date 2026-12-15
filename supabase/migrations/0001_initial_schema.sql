-- ============================================================================
-- 0001_initial_schema.sql
-- Experimental Audiovisual Collective Platform — Core Relational Schema
-- ============================================================================

CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- 1. Site Settings (Singleton row id = 1)
CREATE TABLE IF NOT EXISTS public.site_settings (
  id INTEGER PRIMARY KEY DEFAULT 1 CHECK (id = 1),
  collective_name TEXT NOT NULL DEFAULT 'TD.BIO + OPX SOCIETY CLUB',
  collective_tagline TEXT NOT NULL DEFAULT 'EXPERIMENTAL AUDIOVISUAL ARCHIVE // NET ART PORTAL // DIGITAL OS',
  collective_description TEXT NOT NULL DEFAULT 'Independent experimental audiovisual collective dedicated to real-time visual synthesis, net art, spatial sound, open technical pedagogy, and collective digital archiving.',
  accent_color TEXT NOT NULL DEFAULT '#FFFFFF',
  footer_text TEXT NOT NULL DEFAULT 'TD.BIO + OPX SOCIETY CLUB — INDEPENDENT EXPERIMENTAL CYBERSPACE',
  logo_ascii TEXT NOT NULL DEFAULT '┌─┐┌─┐─┐ ┬\n│ │├─┘┌┴┬┘\n└─┘┴  ┴ └─',
  max_file_size_bytes BIGINT NOT NULL DEFAULT 31457280, -- 30 MB
  storage_quota_bytes BIGINT NOT NULL DEFAULT 1073741824, -- 1 GB
  allowed_extensions TEXT[] NOT NULL DEFAULT ARRAY[
    '.toe', '.tox', '.avc', '.avp', '.zip', '.rar', '.pdf', '.txt',
    '.html', '.glsl', '.js', '.png', '.jpg', '.webp', '.gif',
    '.mp4', '.webm', '.mov', '.wav', '.mp3', '.obj', '.fbx', '.glb'
  ],
  collective_info JSONB NOT NULL DEFAULT '{
    "statement": "Founded by independent media artists, sound designers, and creative coders, TD.BIO + OPX SOCIETY CLUB operates as an autonomous digital cyberspace for shared tools, live visual patches, and experimental internet culture.",
    "members": [
      {"name": "M. Valenzuela", "role": "TouchDesigner / Systems", "link": ""},
      {"name": "S. Kurosawa", "role": "GLSL / Shader Synthesis", "link": ""},
      {"name": "A. Lindqvist", "role": "Resolume / Live Stage", "link": ""},
      {"name": "C. Mendoza", "role": "Net Art / Spatial Audio", "link": ""}
    ],
    "collaborations": [
      "Laboratorio de Arte Sonoro — Buenos Aires",
      "Transmediale Off-Grid Signal Exchange",
      "Taller Experimental de Síntesis Visual"
    ],
    "exhibitions": [
      {"year": "2026", "title": "SIGNAL_DECAY_04", "venue": "Centro Cultural Metropolitano"},
      {"year": "2025", "title": "MONOCHROME VECTOR STUDY", "venue": "Galeria Subterranea"}
    ],
    "contact_email": "archive@opxsociety.club",
    "external_links": [
      {"label": "GitHub Repository", "url": "https://github.com"},
      {"label": "Are.na Research Channel", "url": "https://www.are.na"}
    ]
  }'::jsonb,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 2. Server-Only Secrets & Auth Rate Limiting (NEVER exposed to anon)
CREATE TABLE IF NOT EXISTS public.access_secrets (
  key TEXT PRIMARY KEY,
  secret_hash TEXT NOT NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.auth_attempts (
  id BIGSERIAL PRIMARY KEY,
  client_key TEXT NOT NULL,
  scope TEXT NOT NULL,
  attempted_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_auth_attempts_lookup
  ON public.auth_attempts (client_key, scope, attempted_at DESC);

-- 3. Workshops & Folders
CREATE TABLE IF NOT EXISTS public.folders (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  parent_id UUID REFERENCES public.folders(id) ON DELETE CASCADE,
  workshop_id UUID NULL,
  name TEXT NOT NULL,
  path TEXT NOT NULL UNIQUE,
  is_public BOOLEAN NOT NULL DEFAULT true,
  sort_order INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_folders_parent ON public.folders(parent_id);
CREATE INDEX IF NOT EXISTS idx_folders_workshop ON public.folders(workshop_id);

CREATE TABLE IF NOT EXISTS public.workshops (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  slug TEXT NOT NULL UNIQUE,
  title TEXT NOT NULL,
  workshop_date TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  cover_image_url TEXT NULL,
  is_public BOOLEAN NOT NULL DEFAULT true,
  root_folder_id UUID REFERENCES public.folders(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE public.folders
  DROP CONSTRAINT IF EXISTS fk_folders_workshop;
ALTER TABLE public.folders
  ADD CONSTRAINT fk_folders_workshop
  FOREIGN KEY (workshop_id) REFERENCES public.workshops(id) ON DELETE CASCADE;

-- Separate private tables for workshop & folder access code hashes (zero anon RLS)
CREATE TABLE IF NOT EXISTS public.workshop_access_codes (
  workshop_id UUID PRIMARY KEY REFERENCES public.workshops(id) ON DELETE CASCADE,
  code_hash TEXT NOT NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.folder_access_codes (
  folder_id UUID PRIMARY KEY REFERENCES public.folders(id) ON DELETE CASCADE,
  code_hash TEXT NOT NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 4. Files & Atomic Quota Reservations
CREATE TABLE IF NOT EXISTS public.files (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  folder_id UUID NOT NULL REFERENCES public.folders(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  contributor_name TEXT NULL,
  file_name TEXT NOT NULL,
  extension TEXT NOT NULL,
  mime_type TEXT NOT NULL DEFAULT 'application/octet-stream',
  size_bytes BIGINT NOT NULL CHECK (size_bytes >= 0),
  storage_provider TEXT NOT NULL DEFAULT 'supabase',
  storage_bucket TEXT NOT NULL DEFAULT 'collective-vault',
  storage_path TEXT NOT NULL UNIQUE,
  preview_storage_path TEXT NULL,
  preview_mime_type TEXT NULL,
  preview_size_bytes BIGINT NOT NULL DEFAULT 0 CHECK (preview_size_bytes >= 0),
  is_public BOOLEAN NOT NULL DEFAULT true,
  download_count INTEGER NOT NULL DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'active')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_files_folder ON public.files(folder_id);
CREATE INDEX IF NOT EXISTS idx_files_status_created ON public.files(status, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_files_extension ON public.files(extension);

CREATE TABLE IF NOT EXISTS public.quota_reservations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  file_id UUID REFERENCES public.files(id) ON DELETE CASCADE,
  reserved_bytes BIGINT NOT NULL CHECK (reserved_bytes >= 0),
  expires_at TIMESTAMPTZ NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 5. Net Art Directory
CREATE TABLE IF NOT EXISTS public.net_art_links (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  title TEXT NOT NULL,
  artist_name TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  external_url TEXT NOT NULL,
  thumbnail_url TEXT NULL,
  category TEXT NOT NULL DEFAULT 'Net Art',
  tags TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 6. Experimental Audiovisual Lab Projects
CREATE TABLE IF NOT EXISTS public.lab_projects (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  title TEXT NOT NULL,
  creator_name TEXT NULL,
  description TEXT NOT NULL DEFAULT '',
  project_type TEXT NOT NULL CHECK (project_type IN ('html', 'glsl', 'webgl', 'visualizer', 'external')),
  source_code TEXT NULL,
  external_url TEXT NULL,
  is_public BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
