import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import {
  BLUEPRINT_ARTE_DIGITAL_WORKSHOP,
  BLUEPRINT_WORKSHOP_FOLDERS,
  BUILTIN_LAB_PROJECTS,
  BUILTIN_NET_ART_SEED,
  BUILTIN_SHARED_RESOURCE_CATEGORIES,
  BUILTIN_SHARED_RESOURCES,
  DEFAULT_SHARED_RESOURCE_DIRECTORY,
  DEFAULT_SITE_SETTINGS,
} from './defaultData';
import { useCollectiveSession } from './sessionContext';
import { callEdgeFunction, storageProvider } from './storageProvider';
import { isSupabaseConfigured, supabase } from './supabaseClient';
import {
  ArchiveFile,
  CollectiveInfo,
  FolderNode,
  FolderSizeEntry,
  LabProject,
  NetArtLink,
  SessionInfo,
  SharedResourceCategory,
  SharedResourceDirectorySettings,
  SharedResourceItem,
  SiteSettings,
  StorageStats,
  Workshop,
} from '../types/platform';

interface RestrictedStubsResponse {
  restricted_workshops?: Array<{
    id: string;
    slug: string;
    title: string;
    workshop_date: string;
    is_public: boolean;
    root_folder_id: string | null;
    has_access_code?: boolean;
  }>;
  restricted_folders?: Array<{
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
  }>;
  protected_workshop_ids?: string[];
  protected_folder_ids?: string[];
}

interface PlatformDataContextValue {
  configured: boolean;
  loading: boolean;
  statsRefreshing: boolean;
  error: string | null;
  storageError: string | null;
  settings: SiteSettings;
  workshops: Workshop[];
  folders: FolderNode[];
  files: ArchiveFile[];
  folderSizes: Record<string, FolderSizeEntry>;
  netArtLinks: NetArtLink[];
  labProjects: LabProject[];
  sharedResourceDirectory: SharedResourceDirectorySettings;
  sharedResourceCategories: SharedResourceCategory[];
  sharedResources: SharedResourceItem[];
  storageStats: StorageStats | null;
  protectedWorkshopIds: string[];
  protectedFolderIds: string[];
  collectiveMediaUrls: Record<string, string>;
  refreshAll: () => Promise<void>;
  refreshSharedResources: () => Promise<void>;
  refreshStorageStats: () => Promise<void>;
  refreshCollectiveMediaUrls: () => Promise<void>;
}

const PlatformDataContext = createContext<PlatformDataContextValue | null>(null);

function normalizeCollectiveInfo(raw: Partial<CollectiveInfo> | undefined): CollectiveInfo {
  const base = DEFAULT_SITE_SETTINGS.collective_info;
  return {
    statement: typeof raw?.statement === 'string' ? raw.statement : base.statement,
    secondary_description:
      typeof raw?.secondary_description === 'string' ? raw.secondary_description : '',
    logo_image_path: typeof raw?.logo_image_path === 'string' ? raw.logo_image_path : null,
    logo_size_bytes: Number(raw?.logo_size_bytes || 0),
    logo_image_url: typeof raw?.logo_image_url === 'string' ? raw.logo_image_url : null,
    members: Array.isArray(raw?.members) ? raw.members : [],
    collaborations: Array.isArray(raw?.collaborations) ? raw.collaborations : [],
    exhibitions: Array.isArray(raw?.exhibitions) ? raw.exhibitions : [],
    projects: Array.isArray(raw?.projects) ? raw.projects : [],
    residencies: Array.isArray(raw?.residencies) ? raw.residencies : [],
    contact_email: typeof raw?.contact_email === 'string' ? raw.contact_email : '',
    social_links: Array.isArray(raw?.social_links) ? raw.social_links : [],
    external_links: Array.isArray(raw?.external_links) ? raw.external_links : [],
  };
}

function getCollectiveMediaBytes(info: CollectiveInfo): number {
  let total = info.logo_image_path ? Math.max(0, Number(info.logo_size_bytes || 0)) : 0;
  for (const m of info.members) {
    if (m.image_path) {
      total += Math.max(0, Number(m.image_size_bytes || 0));
    }
  }
  return total;
}

function mergeStorageStatsWithCollectiveMedia(
  raw: StorageStats,
  info: CollectiveInfo,
): StorageStats {
  if (raw.collective_media_bytes !== undefined) {
    return raw;
  }
  const extra = getCollectiveMediaBytes(info);
  if (extra <= 0) return raw;
  const used = raw.used_bytes + extra;
  return {
    ...raw,
    used_bytes: used,
    collective_media_bytes: extra,
    remaining_bytes: Math.max(0, raw.quota_bytes - used - raw.reserved_bytes),
  };
}

export function PlatformDataProvider({ children }: { children: React.ReactNode }) {
  const { token, session, syncSessionFromServer } = useCollectiveSession();
  const [loading, setLoading] = useState<boolean>(isSupabaseConfigured);
  const [statsRefreshing, setStatsRefreshing] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);
  const [storageError, setStorageError] = useState<string | null>(null);

  const [settings, setSettings] = useState<SiteSettings>(DEFAULT_SITE_SETTINGS);
  const [workshops, setWorkshops] = useState<Workshop[]>(
    isSupabaseConfigured ? [] : [BLUEPRINT_ARTE_DIGITAL_WORKSHOP],
  );
  const [folders, setFolders] = useState<FolderNode[]>(
    isSupabaseConfigured ? [] : BLUEPRINT_WORKSHOP_FOLDERS,
  );
  const [files, setFiles] = useState<ArchiveFile[]>([]);
  const [folderSizes, setFolderSizes] = useState<Record<string, FolderSizeEntry>>({});
  const [netArtLinks, setNetArtLinks] = useState<NetArtLink[]>(
    isSupabaseConfigured ? [] : BUILTIN_NET_ART_SEED,
  );
  const [labProjects, setLabProjects] = useState<LabProject[]>(BUILTIN_LAB_PROJECTS);
  const [sharedResourceDirectory, setSharedResourceDirectory] =
    useState<SharedResourceDirectorySettings>(DEFAULT_SHARED_RESOURCE_DIRECTORY);
  const [sharedResourceCategories, setSharedResourceCategories] = useState<
    SharedResourceCategory[]
  >(isSupabaseConfigured ? [] : BUILTIN_SHARED_RESOURCE_CATEGORIES);
  const [sharedResources, setSharedResources] = useState<SharedResourceItem[]>(
    isSupabaseConfigured ? [] : BUILTIN_SHARED_RESOURCES,
  );
  const [storageStats, setStorageStats] = useState<StorageStats | null>(null);
  const [protectedWorkshopIds, setProtectedWorkshopIds] = useState<string[]>([]);
  const [protectedFolderIds, setProtectedFolderIds] = useState<string[]>([]);
  const [collectiveMediaUrls, setCollectiveMediaUrls] = useState<Record<string, string>>({});

  const refreshCollectiveMediaUrls = useCallback(async () => {
    if (!isSupabaseConfigured) return;
    try {
      const urls = await storageProvider.getCollectiveMediaUrls();
      setCollectiveMediaUrls(urls);
    } catch {
      // Non-fatal if Edge Function hasn't been deployed yet
    }
  }, []);

  const refreshSharedResources = useCallback(async () => {
    if (!supabase) return;
    try {
      const [{ data: dirRow, error: dirErr }, { data: catRows, error: catErr }, { data: itemRows, error: itemErr }] =
        await Promise.all([
          supabase.from('shared_resource_directory').select('*').eq('id', 1).maybeSingle(),
          supabase
            .from('shared_resource_categories')
            .select('*')
            .order('sort_order', { ascending: true })
            .order('created_at', { ascending: true }),
          supabase
            .from('shared_resources')
            .select('*')
            .order('sort_order', { ascending: true })
            .order('created_at', { ascending: true }),
        ]);

      if (!dirErr && dirRow) {
        setSharedResourceDirectory({
          ...DEFAULT_SHARED_RESOURCE_DIRECTORY,
          ...(dirRow as Partial<SharedResourceDirectorySettings>),
        });
      }
      if (!catErr && Array.isArray(catRows)) {
        setSharedResourceCategories(catRows as SharedResourceCategory[]);
      }
      if (!itemErr && Array.isArray(itemRows)) {
        setSharedResources(itemRows as SharedResourceItem[]);
      }
    } catch {
      // Graceful if 0009 migration has not been applied yet
    }
  }, []);

  const refreshStorageStats = useCallback(async () => {
    if (!supabase) return;
    setStatsRefreshing(true);
    try {
      const [{ data, error: statsErr }, { data: sizesData, error: sizesErr }] = await Promise.all([
        supabase.rpc('get_storage_stats'),
        supabase.rpc('get_folder_sizes'),
      ]);

      if (statsErr) {
        setStorageError(statsErr.message);
      } else if (data) {
        setStorageError(null);
        setStorageStats(
          mergeStorageStatsWithCollectiveMedia(data as StorageStats, settings.collective_info),
        );
      }

      if (!sizesErr && Array.isArray(sizesData)) {
        const map: Record<string, FolderSizeEntry> = {};
        for (const row of sizesData as FolderSizeEntry[]) {
          map[row.folder_id] = row;
        }
        setFolderSizes(map);
      }
    } catch (err) {
      setStorageError(err instanceof Error ? err.message : 'Storage telemetry query failed');
    } finally {
      setStatsRefreshing(false);
    }
  }, [settings.collective_info]);

  const refreshAll = useCallback(async () => {
    if (!supabase) {
      setLoading(false);
      return;
    }
    setLoading(true);
    setError(null);

    try {
      const [
        { data: settingsRow, error: settingsErr },
        { data: netArtRows },
        { data: statsData, error: statsErr },
        { data: sizesData },
      ] = await Promise.all([
        supabase.from('site_settings').select('*').eq('id', 1).maybeSingle(),
        supabase.from('net_art_links').select('*').order('created_at', { ascending: false }),
        supabase.rpc('get_storage_stats'),
        supabase.rpc('get_folder_sizes'),
      ]);

      void refreshSharedResources();

      if (settingsErr) {
        setError(settingsErr.message);
      }

      let currentCollectiveInfo = DEFAULT_SITE_SETTINGS.collective_info;
      if (settingsRow) {
        currentCollectiveInfo = normalizeCollectiveInfo(
          (settingsRow as Partial<SiteSettings>).collective_info,
        );
        const mergedSettings: SiteSettings = {
          ...DEFAULT_SITE_SETTINGS,
          ...(settingsRow as Partial<SiteSettings>),
          collective_info: currentCollectiveInfo,
        };
        setSettings(mergedSettings);
        document.documentElement.style.setProperty(
          '--accent',
          mergedSettings.accent_color || '#FFFFFF',
        );

        const hasStoredCollectiveImages =
          Boolean(currentCollectiveInfo.logo_image_path) ||
          currentCollectiveInfo.members.some((m) => Boolean(m.image_path));
        if (hasStoredCollectiveImages) {
          storageProvider
            .getCollectiveMediaUrls()
            .then((urls) => setCollectiveMediaUrls(urls))
            .catch(() => {});
        } else {
          setCollectiveMediaUrls({});
        }
      }

      if (netArtRows) setNetArtLinks(netArtRows as NetArtLink[]);

      if (statsErr) {
        setStorageError(statsErr.message);
      } else if (statsData) {
        setStorageError(null);
        setStorageStats(
          mergeStorageStatsWithCollectiveMedia(statsData as StorageStats, currentCollectiveInfo),
        );
      }

      if (Array.isArray(sizesData)) {
        const map: Record<string, FolderSizeEntry> = {};
        for (const row of sizesData as FolderSizeEntry[]) {
          map[row.folder_id] = row;
        }
        setFolderSizes(map);
      }

      // Fetch safe restricted access stubs (returns empty/ignored cleanly if 0005 migration not yet applied)
      const { data: stubsRaw } = await supabase.rpc('get_restricted_access_stubs');
      const stubs = (stubsRaw ?? {}) as RestrictedStubsResponse;
      const stubWsIds = Array.isArray(stubs.protected_workshop_ids) ? stubs.protected_workshop_ids : [];
      const stubFolderIds = Array.isArray(stubs.protected_folder_ids) ? stubs.protected_folder_ids : [];
      if (stubWsIds.length > 0 || stubs.protected_workshop_ids) {
        setProtectedWorkshopIds(stubWsIds);
      }
      if (stubFolderIds.length > 0 || stubs.protected_folder_ids) {
        setProtectedFolderIds(stubFolderIds);
      }

      // If caller holds a privileged or workshop session token, load authorized protected records via Edge Function
      if (token && session.role !== 'public') {
        try {
          const protectedData = await callEdgeFunction<{
            workshops: Workshop[];
            folders: FolderNode[];
            files: ArchiveFile[];
            labProjects: LabProject[];
            protectedWorkshopIds?: string[];
            protectedFolderIds?: string[];
            sessionInvalidated?: boolean;
            session?: SessionInfo | null;
            refreshedToken?: string | null;
          }>('browse-protected', {}, token);

          if (protectedData.sessionInvalidated || protectedData.refreshedToken) {
            syncSessionFromServer(protectedData.session ?? null, protectedData.refreshedToken);
            if (!protectedData.session) {
              setError('Session access expired or credentials were rotated by administrator.');
            }
          }

          const wsSet = new Set(protectedData.protectedWorkshopIds ?? stubWsIds);
          const fSet = new Set(protectedData.protectedFolderIds ?? stubFolderIds);

          const loadedWorkshops = (protectedData.workshops ?? []).map((w) => ({
            ...w,
            has_access_code: wsSet.has(w.id),
          }));
          const loadedFolders = (protectedData.folders ?? []).map((f) => ({
            ...f,
            has_access_code: fSet.has(f.id),
          }));

          // Merge locked stubs that aren't unlocked yet so users can still enter access codes
          const loadedWsIds = new Set(loadedWorkshops.map((w) => w.id));
          for (const rw of stubs.restricted_workshops ?? []) {
            if (!loadedWsIds.has(rw.id)) {
              loadedWorkshops.push({
                id: rw.id,
                slug: rw.slug,
                title: rw.title,
                workshop_date: rw.workshop_date,
                description: 'Restricted workshop — enter access code to view materials.',
                cover_image_url: null,
                is_public: false,
                root_folder_id: rw.root_folder_id,
                created_at: '',
                updated_at: '',
                has_access_code: Boolean(rw.has_access_code),
              });
            }
          }

          const loadedFolderIds = new Set(loadedFolders.map((f) => f.id));
          for (const rf of stubs.restricted_folders ?? []) {
            if (!loadedFolderIds.has(rf.id)) {
              loadedFolders.push({
                id: rf.id,
                parent_id: rf.parent_id,
                workshop_id: rf.workshop_id,
                name: rf.name,
                path: rf.path,
                is_public: false,
                sort_order: rf.sort_order,
                created_at: rf.created_at,
                updated_at: rf.updated_at,
                has_access_code: Boolean(rf.has_access_code),
              });
            }
          }

          setWorkshops(loadedWorkshops);
          setFolders(loadedFolders);
          setFiles(protectedData.files ?? []);
          setLabProjects(
            protectedData.labProjects?.length ? protectedData.labProjects : BUILTIN_LAB_PROJECTS,
          );
          if (protectedData.protectedWorkshopIds) {
            setProtectedWorkshopIds(protectedData.protectedWorkshopIds);
          }
          if (protectedData.protectedFolderIds) {
            setProtectedFolderIds(protectedData.protectedFolderIds);
          }
          return;
        } catch (browseErr) {
          setError(
            browseErr instanceof Error
              ? `Protected browse unavailable: ${browseErr.message}`
              : 'Failed to reach browse-protected Edge Function',
          );
          // Fall through to public anon queries so public data still loads cleanly
        }
      }

      const [{ data: wsRows }, { data: folderRows }, { data: fileRows }, { data: labRows }] =
        await Promise.all([
          supabase.from('workshops').select('*').order('created_at', { ascending: false }),
          supabase
            .from('folders')
            .select('*')
            .order('sort_order', { ascending: true })
            .order('name', { ascending: true }),
          supabase
            .from('files')
            .select('*')
            .eq('status', 'active')
            .order('created_at', { ascending: false }),
          supabase.from('lab_projects').select('*').order('created_at', { ascending: false }),
        ]);

      const wsList = ((wsRows ?? []) as Workshop[]).map((w) => ({
        ...w,
        has_access_code: stubWsIds.includes(w.id),
      }));
      const wsIds = new Set(wsList.map((w) => w.id));
      for (const rw of stubs.restricted_workshops ?? []) {
        if (!wsIds.has(rw.id)) {
          wsList.push({
            id: rw.id,
            slug: rw.slug,
            title: rw.title,
            workshop_date: rw.workshop_date,
            description: 'Restricted workshop — enter access code to view materials.',
            cover_image_url: null,
            is_public: false,
            root_folder_id: rw.root_folder_id,
            created_at: '',
            updated_at: '',
            has_access_code: Boolean(rw.has_access_code),
          });
        }
      }

      const folderList = ((folderRows ?? []) as FolderNode[]).map((f) => ({
        ...f,
        has_access_code: stubFolderIds.includes(f.id),
      }));
      const fIds = new Set(folderList.map((f) => f.id));
      for (const rf of stubs.restricted_folders ?? []) {
        if (!fIds.has(rf.id)) {
          folderList.push({
            id: rf.id,
            parent_id: rf.parent_id,
            workshop_id: rf.workshop_id,
            name: rf.name,
            path: rf.path,
            is_public: false,
            sort_order: rf.sort_order,
            created_at: rf.created_at,
            updated_at: rf.updated_at,
            has_access_code: Boolean(rf.has_access_code),
          });
        }
      }

      setWorkshops(wsList);
      setFolders(folderList);
      setFiles((fileRows ?? []) as ArchiveFile[]);
      setLabProjects(
        labRows && labRows.length > 0 ? (labRows as LabProject[]) : BUILTIN_LAB_PROJECTS,
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load collective archive');
    } finally {
      setLoading(false);
    }
  }, [token, session.role, syncSessionFromServer]);

  // Immediately purge protected cached data whenever session returns to public
  useEffect(() => {
    if (!token || session.role === 'public') {
      setFiles((prev) => prev.filter((fl) => fl.is_public));
      setFolders((prev) => prev.filter((f) => f.is_public));
      setWorkshops((prev) => prev.filter((w) => w.is_public));
      setLabProjects((prev) => prev.filter((lp) => lp.is_public));
    }
  }, [token, session.role]);

  useEffect(() => {
    document.documentElement.style.setProperty('--accent', settings.accent_color || '#FFFFFF');
  }, [settings.accent_color]);

  useEffect(() => {
    refreshAll();
  }, [refreshAll]);

  // Periodic live storage refresh every 20s + on window focus
  useEffect(() => {
    if (!isSupabaseConfigured) return;
    const timer = window.setInterval(() => {
      refreshStorageStats();
    }, 20000);
    const onFocus = () => {
      refreshStorageStats();
    };
    window.addEventListener('focus', onFocus);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener('focus', onFocus);
    };
  }, [refreshStorageStats]);

  return (
    <PlatformDataContext.Provider
      value={{
        configured: isSupabaseConfigured,
        loading,
        statsRefreshing,
        error,
        storageError,
        settings,
        workshops,
        folders,
        files,
        folderSizes,
        netArtLinks,
        labProjects,
        sharedResourceDirectory,
        sharedResourceCategories,
        sharedResources,
        storageStats,
        protectedWorkshopIds,
        protectedFolderIds,
        collectiveMediaUrls,
        refreshAll,
        refreshSharedResources,
        refreshStorageStats,
        refreshCollectiveMediaUrls,
      }}
    >
      {children}
    </PlatformDataContext.Provider>
  );
}

export function usePlatformData(): PlatformDataContextValue {
  const ctx = useContext(PlatformDataContext);
  if (!ctx) throw new Error('usePlatformData must be used inside PlatformDataProvider');
  return ctx;
}
