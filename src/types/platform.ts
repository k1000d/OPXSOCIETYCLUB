export type RouteSection =
  | 'home'
  | 'archive'
  | 'workshops'
  | 'lab'
  | 'net-art'
  | 'collective'
  | 'admin';

export interface SocialLinkItem {
  label: string;
  url: string;
}

export interface CollectiveMember {
  id?: string;
  name: string;
  role: string;
  bio?: string;
  link?: string;
  social_links?: SocialLinkItem[];
  image_path?: string | null;
  image_size_bytes?: number;
  image_url?: string | null;
}

export interface CollectiveExhibition {
  year: string;
  title: string;
  venue: string;
  url?: string;
}

export interface CollectiveProjectItem {
  title: string;
  year?: string;
  description?: string;
  url?: string;
}

export interface CollectiveResidencyItem {
  year: string;
  institution: string;
  location?: string;
  description?: string;
  url?: string;
}

export interface ExternalLinkItem {
  label: string;
  url: string;
}

export interface CollectiveInfo {
  statement: string;
  secondary_description?: string;
  logo_image_path?: string | null;
  logo_size_bytes?: number;
  logo_image_url?: string | null;
  members: CollectiveMember[];
  collaborations: string[];
  exhibitions: CollectiveExhibition[];
  projects?: CollectiveProjectItem[];
  residencies?: CollectiveResidencyItem[];
  contact_email: string;
  social_links?: SocialLinkItem[];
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
  storage_path: string | null;
  preview_storage_path: string | null;
  preview_mime_type: string | null;
  preview_size_bytes: number;
  external_url?: string | null;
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
  collective_media_bytes?: number;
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

export interface SharedResourceDirectorySettings {
  id: number;
  title: string;
  description: string;
  ascii_art: string;
  updated_at: string;
}

export interface SharedResourceCategory {
  id: string;
  title: string;
  description: string;
  ascii_art: string;
  sort_order: number;
  created_at: string;
  updated_at: string;
}

export interface SharedResourceItem {
  id: string;
  category_id: string;
  title: string;
  url: string;
  description: string;
  contributor_name: string | null;
  sort_order: number;
  created_at: string;
  updated_at: string;
}

export type SessionRole = 'public' | 'workshop' | 'contributor' | 'admin';

export interface SessionInfo {
  role: SessionRole;
  unlockedWorkshops: string[];
  unlockedFolders: string[];
  exp: number;
}
