export type RouteSection =
  | 'home'
  | 'archive'
  | 'workshops'
  | 'lab'
  | 'net-art'
  | 'collective'
  | 'admin';

export interface CollectiveMember {
  name: string;
  role: string;
  link?: string;
}

export interface CollectiveExhibition {
  year: string;
  title: string;
  venue: string;
}

export interface ExternalLinkItem {
  label: string;
  url: string;
}

export interface CollectiveInfo {
  statement: string;
  members: CollectiveMember[];
  collaborations: string[];
  exhibitions: CollectiveExhibition[];
  contact_email: string;
  external_links: ExternalLinkItem[];
}

export interface SiteSettings {
  id: number;
  collective_name: string;
  collective_tagline: string;
  collective_description: string;
  accent_color: string;
  footer_text: string;
  logo_ascii: string;
  max_file_size_bytes: number;
  storage_quota_bytes: number;
  allowed_extensions: string[];
  uploads_enabled: boolean;
  contributor_uploads_enabled: boolean;
  public_downloads_enabled: boolean;
  contributor_downloads_enabled: boolean;
  collective_info: CollectiveInfo;
  updated_at: string;
}

export interface FolderNode {
  id: string;
  parent_id: string | null;
  workshop_id: string | null;
  name: string;
  path: string;
  is_public: boolean;
  sort_order: number;
  created_at: string;
  updated_at: string;
  has_access_code?: boolean;
}

export interface ArchiveFile {
  id: string;
  folder_id: string;
  title: string;
  description: string;
  contributor_name: string | null;
  file_name: string;
  extension: string;
  mime_type: string;
  size_bytes: number;
  storage_provider: string;
  storage_bucket: string;
  storage_path: string;
  preview_storage_path: string | null;
  preview_mime_type: string | null;
  preview_size_bytes: number;
  is_public: boolean;
  download_count: number;
  status: 'pending' | 'active';
  created_at: string;
  updated_at: string;
}

export interface Workshop {
  id: string;
  slug: string;
  title: string;
  workshop_date: string;
  description: string;
  cover_image_url: string | null;
  is_public: boolean;
  root_folder_id: string | null;
  created_at: string;
  updated_at: string;
  has_access_code?: boolean;
}

export interface NetArtLink {
  id: string;
  title: string;
  artist_name: string;
  description: string;
  external_url: string;
  thumbnail_url: string | null;
  category: string;
  tags: string[];
  created_at: string;
}

export interface LabProject {
  id: string;
  title: string;
  creator_name: string | null;
  description: string;
  project_type: 'html' | 'glsl' | 'webgl' | 'visualizer' | 'external';
  source_code: string | null;
  external_url: string | null;
  is_public: boolean;
  created_at: string;
}

export interface StorageStats {
  quota_bytes: number;
  used_bytes: number;
  reserved_bytes: number;
  remaining_bytes: number;
  file_count: number;
  project_count: number;
  last_updated: string;
}

export interface FolderSizeEntry {
  folder_id: string;
  total_bytes: number;
  direct_file_count: number;
}

export type SessionRole = 'public' | 'workshop' | 'contributor' | 'admin';

export interface SessionInfo {
  role: SessionRole;
  unlockedWorkshops: string[];
  unlockedFolders: string[];
  exp: number;
}
