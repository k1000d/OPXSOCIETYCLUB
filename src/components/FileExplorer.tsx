import {
  ArrowUpDown,
  Folder,
  FolderPlus,
  Grid,
  List,
  Lock,
  Search,
  Trash2,
  Upload,
} from 'lucide-react';
import React, { useEffect, useMemo, useState } from 'react';
import { formatBytes } from '../lib/formatters';
import { usePlatformData } from '../lib/platformDataContext';
import { useCollectiveSession } from '../lib/sessionContext';
import { callEdgeFunction, deleteFileFromVault, storageProvider } from '../lib/storageProvider';
import { ArchiveFile, FolderNode } from '../types/platform';
import { ArchiveFileGridCard } from './ArchiveFileGridCard';
import { useConfirm } from './ConfirmDialogContext';
import { FileListRow } from './FileListRow';
import { TouchDesignerViewer } from './TouchDesignerViewer';

interface FileExplorerProps {
  rootFolderPathPrefix?: string;
  initialFolderId?: string | null;
  onOpenUpload: (folderId: string) => void;
  onOpenAccess: () => void;
}

type SortField = 'name' | 'size' | 'date' | 'type';

export function FileExplorer({
  rootFolderPathPrefix,
  initialFolderId = null,
  onOpenUpload,
  onOpenAccess,
}: FileExplorerProps) {
  const {
    configured,
    settings,
    workshops,
    folders,
    files,
    folderSizes,
    protectedFolderIds,
    refreshAll,
    refreshStorageStats,
  } = usePlatformData();
  const { token, session, unlockFolder, unlockWorkshop } = useCollectiveSession();
  const confirmAction = useConfirm();
  const isAdmin = session.role === 'admin' && Boolean(token);

  const scopedFolders = useMemo(() => {
    if (!rootFolderPathPrefix) return folders;
    return folders.filter(
      (f) => f.path === rootFolderPathPrefix || f.path.startsWith(rootFolderPathPrefix + '/'),
    );
  }, [folders, rootFolderPathPrefix]);

  const defaultRoot = useMemo(() => {
    if (initialFolderId && scopedFolders.some((f) => f.id === initialFolderId)) {
      return initialFolderId;
    }
    if (rootFolderPathPrefix) {
      return scopedFolders.find((f) => f.path === rootFolderPathPrefix)?.id ?? scopedFolders[0]?.id ?? null;
    }
    return scopedFolders.find((f) => f.parent_id === null)?.id ?? scopedFolders[0]?.id ?? null;
  }, [initialFolderId, rootFolderPathPrefix, scopedFolders]);

  const [currentFolderId, setCurrentFolderId] = useState<string | null>(defaultRoot);
  const [viewMode, setViewMode] = useState<'list' | 'grid'>('list');
  const [searchQuery, setSearchQuery] = useState('');
  const [sortField, setSortField] = useState<SortField>('name');
  const [sortAsc, setSortAsc] = useState(true);
  const [page, setPage] = useState(1);
  const [activePreviewId, setActivePreviewId] = useState<string | null>(null);
  const [toastMsg, setToastMsg] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [newFolderName, setNewFolderName] = useState('');
  const [creatingFolder, setCreatingFolder] = useState(false);
  const [folderAccessCode, setFolderAccessCode] = useState('');
  const [unlockingFolder, setUnlockingFolder] = useState(false);
  const [unlockError, setUnlockError] = useState<string | null>(null);
  const [isMdUp, setIsMdUp] = useState<boolean>(() =>
    typeof window !== 'undefined' ? window.matchMedia('(min-width: 768px)').matches : true,
  );

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const mq = window.matchMedia('(min-width: 768px)');
    const onChange = () => setIsMdUp(mq.matches);
    onChange();
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);

  const activeFolderId =
    currentFolderId && scopedFolders.some((f) => f.id === currentFolderId)
      ? currentFolderId
      : defaultRoot;

  const currentFolder = scopedFolders.find((f) => f.id === activeFolderId) ?? null;

  const breadcrumbs = useMemo(() => {
    const chain: FolderNode[] = [];
    let cursor = currentFolder;
    while (cursor) {
      chain.unshift(cursor);
      cursor = scopedFolders.find((f) => f.id === cursor?.parent_id) ?? null;
    }
    return chain;
  }, [currentFolder, scopedFolders]);

  const isFolderUnlocked = useMemo(() => {
    if (!currentFolder) return true;
    const isEffectivelyPublic = breadcrumbs.every((b) => {
      if (!b.is_public) return false;
      if (b.workshop_id) {
        const ws = workshops.find((w) => w.id === b.workshop_id);
        if (ws && !ws.is_public) return false;
      }
      return true;
    });
    if (isEffectivelyPublic) return true;
    if (session.role === 'admin' || session.role === 'contributor') return true;
    return breadcrumbs.some(
      (b) =>
        session.unlockedFolders.includes(b.id) ||
        (b.workshop_id ? session.unlockedWorkshops.includes(b.workshop_id) : false),
    );
  }, [currentFolder, breadcrumbs, workshops, session]);

  const childFolders = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (q) {
      return scopedFolders.filter((f) => f.name.toLowerCase().includes(q));
    }
    return scopedFolders.filter((f) => f.parent_id === activeFolderId);
  }, [scopedFolders, activeFolderId, searchQuery]);

  const visibleFiles = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const scopedFolderIds = new Set(scopedFolders.map((f) => f.id));
    let list = files.filter((fl) =>
      q
        ? scopedFolderIds.has(fl.folder_id) &&
          (fl.title.toLowerCase().includes(q) ||
            fl.file_name.toLowerCase().includes(q) ||
            fl.description.toLowerCase().includes(q) ||
            (fl.external_url || '').toLowerCase().includes(q) ||
            (fl.contributor_name || '').toLowerCase().includes(q))
        : fl.folder_id === activeFolderId,
    );

    list = [...list].sort((a, b) => {
      let cmp = 0;
      if (sortField === 'name') cmp = a.file_name.localeCompare(b.file_name);
      else if (sortField === 'size') cmp = a.size_bytes - b.size_bytes;
      else if (sortField === 'date') cmp = a.created_at.localeCompare(b.created_at);
      else if (sortField === 'type') cmp = a.extension.localeCompare(b.extension);
      return sortAsc ? cmp : -cmp;
    });

    return list;
  }, [files, scopedFolders, activeFolderId, searchQuery, sortField, sortAsc]);

  const pageSize = 24;
  const totalPages = Math.max(1, Math.ceil(visibleFiles.length / pageSize));
  const pagedFiles = visibleFiles.slice((page - 1) * pageSize, page * pageSize);

  const showNotice = (msg: string) => {
    setToastMsg(msg);
    window.setTimeout(() => setToastMsg(null), 3500);
  };

  const handleUnlockCurrentFolder = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentFolder || !folderAccessCode.trim()) return;
    setUnlockingFolder(true);
    setUnlockError(null);
    const code = folderAccessCode.trim();
    const hasOwnCode =
      Boolean(currentFolder.has_access_code) || protectedFolderIds.includes(currentFolder.id);
    try {
      if (hasOwnCode) {
        await unlockFolder(currentFolder.id, code);
      } else if (currentFolder.workshop_id) {
        await unlockWorkshop(currentFolder.workshop_id, code);
      } else {
        await unlockFolder(currentFolder.id, code);
      }
      setFolderAccessCode('');
      await refreshAll();
      showNotice(`Unlocked ${currentFolder.name}`);
    } catch (err) {
      // Fallback: if folder has both or workshop code was entered
      if (hasOwnCode && currentFolder.workshop_id) {
        try {
          await unlockWorkshop(currentFolder.workshop_id, code);
          setFolderAccessCode('');
          await refreshAll();
          showNotice(`Unlocked ${currentFolder.name}`);
          return;
        } catch {
          // fall through to show original error
        }
      }
      setUnlockError(err instanceof Error ? err.message : 'Invalid access code');
    } finally {
      setUnlockingFolder(false);
    }
  };

  const handleDownload = async (file: ArchiveFile) => {
    if (!configured) {
      showNotice('Configuration required: connect Supabase Storage to download files.');
      return;
    }
    try {
      const res = await storageProvider.getSignedAccess(file.id, 'download', token);
      if (res.downloadUrl) {
        const a = document.createElement('a');
        a.href = res.downloadUrl;
        a.download = file.file_name;
        a.rel = 'noopener noreferrer';
        document.body.appendChild(a);
        a.click();
        a.remove();
        showNotice(`Download started: ${file.file_name}`);
        refreshAll();
      }
    } catch (err) {
      showNotice(err instanceof Error ? err.message : 'Download failed');
    }
  };

  const handleCopyShareLink = async (file: ArchiveFile) => {
    const shareUrl = `${window.location.origin}${window.location.pathname}#/archive?folder=${file.folder_id}&file=${file.id}`;
    await navigator.clipboard.writeText(shareUrl).catch(() => {});
    showNotice('Shareable archive link copied to clipboard.');
  };

  const handleCreateFolder = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newFolderName.trim() || !token || session.role !== 'admin') return;
    try {
      await callEdgeFunction(
        'admin-manage',
        {
          op: 'create_folder',
          parentId: activeFolderId,
          workshopId: currentFolder?.workshop_id ?? null,
          name: newFolderName.trim(),
          isPublic: currentFolder?.is_public ?? true,
        },
        token,
      );
      setNewFolderName('');
      setCreatingFolder(false);
      await refreshAll();
      showNotice('Folder created.');
    } catch (err) {
      showNotice(err instanceof Error ? err.message : 'Failed to create folder');
    }
  };

  const handleDeleteFile = async (file: ArchiveFile) => {
    setActionError(null);
    if (!token || session.role !== 'admin') {
      setActionError('Administrator session required to delete files.');
      return;
    }
    const confirmed = await confirmAction({
      title: 'OPX_STORAGE://DELETE_FILE',
      message: `Permanently delete "${file.file_name}"${file.preview_storage_path ? ' and its associated preview media' : ''} from the collective-vault bucket and database?`,
      confirmLabel: 'DELETE FILE',
    });
    if (!confirmed) return;

    try {
      await deleteFileFromVault(file.id, token);
      await Promise.all([refreshAll(), refreshStorageStats()]);
      showNotice(`Deleted ${file.file_name} and reclaimed storage capacity.`);
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'File deletion failed');
    }
  };

  const handleUploadPreview = async (file: ArchiveFile, previewFile: File) => {
    setActionError(null);
    if (!token || session.role !== 'admin') return;
    try {
      await storageProvider.uploadPreviewForFile(file.id, previewFile, token);
      await Promise.all([refreshAll(), refreshStorageStats()]);
      showNotice(`Preview media saved for ${file.file_name}`);
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Failed to upload preview');
    }
  };

  const handleRemovePreview = async (file: ArchiveFile) => {
    setActionError(null);
    if (!token || session.role !== 'admin') return;
    try {
      await storageProvider.removePreviewForFile(file.id, token);
      await Promise.all([refreshAll(), refreshStorageStats()]);
      showNotice(`Removed preview media for ${file.file_name}`);
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Failed to remove preview');
    }
  };

  const handleDeleteFolder = async (folder: FolderNode) => {
    setActionError(null);
    if (!token || session.role !== 'admin') {
      setActionError('Administrator session required to delete folders.');
      return;
    }
    const confirmed = await confirmAction({
      title: 'OPX_STORAGE://DELETE_EMPTY_FOLDER',
      message: `Delete empty folder "${folder.name}"?`,
      confirmLabel: 'DELETE FOLDER',
    });
    if (!confirmed) return;
    try {
      await callEdgeFunction(
        'admin-manage',
        { op: 'delete_folder', folderId: folder.id, requireEmpty: true },
        token,
      );
      if (activeFolderId === folder.id) {
        setCurrentFolderId(folder.parent_id);
      }
      await Promise.all([refreshAll(), refreshStorageStats()]);
      showNotice(`Deleted empty folder ${folder.name}`);
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Delete folder failed');
    }
  };

  return (
    <div className="border border-[#333333] bg-black font-mono-tech">
      {/* Retro OS Window Title Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#333333] bg-[#0A0A0A] px-3 py-1.5 text-[11px]">
        <span className="font-semibold text-white">OPX_OS://FILE_EXPLORER</span>
        <span className="text-[#737373]">
          [{scopedFolders.length} DIRS · {files.length} OBJECTS]
        </span>
      </div>

      {/* Command & Breadcrumb Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#262626] px-3 py-2.5 sm:px-4">
        {/* Breadcrumbs */}
        <div className="flex min-w-0 flex-wrap items-center gap-1 text-xs">
          <span className="text-[#737373]">PATH:</span>
          {breadcrumbs.map((b, idx) => (
            <React.Fragment key={b.id}>
              {idx > 0 && <span className="text-[#525252]">/</span>}
              <button
                type="button"
                onClick={() => {
                  setCurrentFolderId(b.id);
                  setPage(1);
                }}
                className={`max-w-full break-all px-1.5 py-0.5 text-left transition-colors ${
                  idx === breadcrumbs.length - 1
                    ? 'bg-white text-black font-semibold'
                    : 'text-[#D4D4D4] underline decoration-[#525252] hover:text-white'
                }`}
              >
                {b.name}
              </button>
            </React.Fragment>
          ))}
        </div>

        {/* Controls */}
        <div className="flex w-full min-w-0 flex-wrap items-center gap-2 lg:w-auto">
          <div className="relative min-w-0 flex-1 sm:flex-initial">
            <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#737373]" />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => {
                setSearchQuery(e.target.value);
                setPage(1);
              }}
              placeholder="grep files..."
              className="min-h-8 w-full border border-[#333333] bg-black py-1 pl-8 pr-2.5 text-xs text-white focus:border-white focus:outline-none sm:w-52"
            />
          </div>

          <select
            aria-label="Sort files by"
            value={sortField}
            onChange={(e) => setSortField(e.target.value as SortField)}
            className="min-h-8 border border-[#333333] bg-black px-2 py-1 text-xs text-white"
          >
            <option value="name">SORT: NAME</option>
            <option value="size">SORT: SIZE</option>
            <option value="date">SORT: DATE</option>
            <option value="type">SORT: EXT</option>
          </select>

          <button
            type="button"
            onClick={() => setSortAsc((v) => !v)}
            aria-label="Toggle sort order"
            className="flex min-h-8 min-w-8 items-center justify-center border border-[#333333] bg-black p-1.5 text-white hover:bg-white hover:text-black"
          >
            <ArrowUpDown className="h-3.5 w-3.5" />
          </button>

          <div className="flex border border-[#333333] bg-black">
            <button
              type="button"
              onClick={() => setViewMode('list')}
              aria-label="List view"
              className={`min-h-8 p-1.5 ${viewMode === 'list' ? 'bg-white text-black' : 'text-[#8E8E8E]'}`}
            >
              <List className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={() => setViewMode('grid')}
              aria-label="Grid view"
              className={`min-h-8 p-1.5 ${viewMode === 'grid' ? 'bg-white text-black' : 'text-[#8E8E8E]'}`}
            >
              <Grid className="h-3.5 w-3.5" />
            </button>
          </div>

          {session.role === 'admin' && configured && (
            <button
              type="button"
              onClick={() => setCreatingFolder((v) => !v)}
              className="flex min-h-8 items-center gap-1.5 border border-[#404040] bg-black px-2.5 py-1 text-xs text-white hover:bg-white hover:text-black"
            >
              <FolderPlus className="h-3.5 w-3.5" />
              MKDIR
            </button>
          )}

          <button
            type="button"
            onClick={() => {
              if (!settings.uploads_enabled) {
                showNotice('Uploads are currently disabled by administrator.');
                return;
              }
              if (session.role === 'contributor' && !settings.contributor_uploads_enabled) {
                showNotice('Contributor uploads are currently restricted to administrators.');
                return;
              }
              if (session.role === 'contributor' || session.role === 'admin') {
                onOpenUpload(activeFolderId || '');
              } else {
                onOpenAccess();
              }
            }}
            className="flex min-h-8 items-center gap-1.5 bg-white px-3 py-1 text-xs font-semibold text-black hover:bg-[#D4D4D4] whitespace-nowrap shrink-0"
          >
            <Upload className="h-3.5 w-3.5" />
            UPLOAD
          </button>
        </div>
      </div>

      {creatingFolder && (
        <form
          onSubmit={handleCreateFolder}
          className="flex flex-wrap items-center gap-2 border-b border-[#262626] bg-[#080808] px-3 py-2.5 sm:px-4"
        >
          <span className="text-xs text-[#8E8E8E]">mkdir</span>
          <input
            type="text"
            value={newFolderName}
            onChange={(e) => setNewFolderName(e.target.value)}
            placeholder="NEW_FOLDER_NAME"
            className="min-w-0 flex-1 border border-[#404040] bg-black px-3 py-1.5 text-xs text-white sm:flex-initial"
            required
          />
          <button
            type="submit"
            className="min-h-8 bg-white px-3 py-1 text-xs font-semibold text-black"
          >
            CREATE
          </button>
          <button
            type="button"
            onClick={() => setCreatingFolder(false)}
            className="min-h-8 px-2 py-1 text-xs text-[#8E8E8E] underline"
          >
            cancel
          </button>
        </form>
      )}

      {toastMsg && (
        <div className="border-b border-[#262626] bg-white px-4 py-1.5 text-xs font-medium text-black">
          &gt; {toastMsg}
        </div>
      )}

      {actionError && (
        <div className="flex items-center justify-between gap-3 border-b border-red-500/60 bg-red-500/10 px-4 py-2 text-xs text-red-400">
          <span>ERROR: {actionError}</span>
          <button
            type="button"
            onClick={() => setActionError(null)}
            className="text-red-300 underline hover:text-white"
          >
            [dismiss]
          </button>
        </div>
      )}

      <div className="grid min-w-0 lg:grid-cols-[270px_1fr]">
        {/* Left Retro Directory Tree */}
        <aside className="min-w-0 border-b border-[#262626] bg-[#050505] p-3 lg:border-b-0 lg:border-r">
          <p className="mb-2 border-b border-[#1F1F1F] pb-1.5 text-[11px] text-[#737373]">
            MOUNT://TREE
          </p>
          <ul className="max-h-52 space-y-0.5 overflow-y-auto text-xs lg:max-h-none">
            {scopedFolders.map((f) => {
              const depth = Math.max(0, f.path.split('/').length - 2);
              const sizeEntry = folderSizes[f.id];
              const isSelected = f.id === activeFolderId;
              return (
                <li key={f.id}>
                  <button
                    type="button"
                    onClick={() => {
                      setCurrentFolderId(f.id);
                      setSearchQuery('');
                      setPage(1);
                    }}
                    style={{ paddingLeft: `${6 + Math.min(depth, 5) * 10}px` }}
                    className={`flex w-full items-center justify-between gap-2 py-1.5 pr-2 text-left transition-colors ${
                      isSelected
                        ? 'bg-white text-black font-semibold'
                        : 'text-[#A3A3A3] hover:bg-[#141414] hover:text-white'
                    }`}
                  >
                    <span className="flex min-w-0 items-center gap-1.5 truncate">
                      <span className={isSelected ? 'text-black' : 'text-[#525252]'}>
                        {depth > 0 ? '├─' : '■'}
                      </span>
                      {!f.is_public && <Lock className="h-3 w-3 shrink-0" />}
                      <span className="truncate">{f.name}</span>
                    </span>
                    <span
                      className={`shrink-0 text-[10px] ${
                        isSelected ? 'text-black' : 'text-[#525252]'
                      }`}
                    >
                      {sizeEntry ? formatBytes(sizeEntry.total_bytes) : '0 B'}
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
        </aside>

        {/* Right File & Subdirectory Viewport */}
        <div className="min-w-0 min-h-[320px] p-3 sm:min-h-[380px] sm:p-4">
          {childFolders.length > 0 && (
            <div className="mb-6">
              <p className="mb-2 text-[11px] text-[#737373]">
                SUBDIRECTORIES ({childFolders.length})
              </p>
              <div className="grid gap-2 sm:grid-cols-2 xl:grid-cols-3">
                {childFolders.map((folder) => {
                  const stats = folderSizes[folder.id];
                  return (
                    <div
                      key={folder.id}
                      className="flex items-center justify-between border border-[#262626] bg-[#080808] px-3 py-2 hover:border-white"
                    >
                      <button
                        type="button"
                        onClick={() => {
                          setCurrentFolderId(folder.id);
                          setSearchQuery('');
                          setPage(1);
                        }}
                        className="flex min-w-0 flex-1 items-center gap-2 text-left"
                      >
                        <Folder className="h-3.5 w-3.5 shrink-0 text-white" />
                        <div className="min-w-0">
                          <p className="truncate text-xs text-white underline decoration-[#404040]">
                            {folder.name}/
                          </p>
                          <p className="text-[10px] text-[#737373]">
                            {stats
                              ? `${formatBytes(stats.total_bytes)} · ${stats.direct_file_count} files`
                              : '0 B'}
                          </p>
                        </div>
                      </button>
                      {isAdmin && configured && (
                        <button
                          type="button"
                          onClick={() => handleDeleteFolder(folder)}
                          title="Delete empty folder"
                          aria-label={`Delete empty folder ${folder.name}`}
                          className="ml-2 p-1 text-[#737373] hover:text-white"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          <div className="mb-2 flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#737373]">
            <span>OBJECTS ({visibleFiles.length})</span>
            {currentFolder && folderSizes[currentFolder.id] && (
              <span>DIR_ACCUMULATED_SIZE: {formatBytes(folderSizes[currentFolder.id].total_bytes)}</span>
            )}
          </div>

          {!isFolderUnlocked && currentFolder ? (
            <div className="border border-[#404040] bg-[#080808] p-4 text-xs sm:p-6">
              <div className="flex items-center gap-2 font-semibold text-white">
                <Lock className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>RESTRICTED DIRECTORY // ACCESS CODE REQUIRED</span>
              </div>
              <p className="mt-2 wrap-break-word text-[#A3A3A3]">
                Folder <span className="break-all text-white">{currentFolder.path}</span> is protected. Enter
                the folder or workshop access code, or unlock Contributor/Admin access.
              </p>
              <form onSubmit={handleUnlockCurrentFolder} className="mt-4 flex flex-wrap gap-2">
                <input
                  type="password"
                  value={folderAccessCode}
                  onChange={(e) => setFolderAccessCode(e.target.value)}
                  placeholder="Enter access code"
                  className="w-full border border-[#404040] bg-black px-3 py-2 text-white focus:border-white focus:outline-none sm:w-auto"
                  required
                />
                <button
                  type="submit"
                  disabled={unlockingFolder}
                  className="min-h-9 bg-white px-4 py-1.5 font-semibold text-black hover:bg-[#D4D4D4] disabled:opacity-50"
                >
                  {unlockingFolder ? 'VERIFYING...' : 'UNLOCK DIRECTORY'}
                </button>
                <button
                  type="button"
                  onClick={onOpenAccess}
                  className="min-h-9 border border-[#404040] px-3 py-1.5 text-[#D4D4D4] hover:border-white hover:text-white"
                >
                  CONTRIBUTOR / ADMIN LOGIN
                </button>
              </form>
              {unlockError && <p className="mt-2 text-red-400">ERROR: {unlockError}</p>}
            </div>
          ) : pagedFiles.length === 0 ? (
            <div className="border border-[#262626] bg-[#050505] p-8 text-center text-xs text-[#737373]">
              {configured
                ? '> Directory empty.'
                : '> Connect Supabase Storage to upload and browse persistent files.'}
            </div>
          ) : viewMode === 'grid' ? (
            <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
              {pagedFiles.map((file) =>
                file.extension === '.toe' || file.extension === '.tox' ? (
                  <TouchDesignerViewer
                    key={file.id}
                    file={file}
                    activePreviewId={activePreviewId}
                    onActivatePreview={setActivePreviewId}
                    onDownload={handleDownload}
                    isAdmin={isAdmin}
                    onDelete={handleDeleteFile}
                    onUploadPreview={handleUploadPreview}
                    onRemovePreview={handleRemovePreview}
                  />
                ) : (
                  <ArchiveFileGridCard
                    key={file.id}
                    file={file}
                    activePreviewId={activePreviewId}
                    onActivatePreview={setActivePreviewId}
                    onDownload={handleDownload}
                    onCopyShareLink={handleCopyShareLink}
                    isAdmin={isAdmin}
                    onDelete={handleDeleteFile}
                    onUploadPreview={handleUploadPreview}
                    onRemovePreview={handleRemovePreview}
                  />
                ),
              )}
            </div>
          ) : isMdUp ? (
            <div className="overflow-x-auto border border-[#262626]">
              <table className="w-full border-collapse text-left text-xs">
                <thead>
                  <tr className="border-b border-[#262626] bg-[#0A0A0A] text-[11px] text-[#8E8E8E]">
                    <th className="px-3 py-2 font-medium">[NAME]</th>
                    <th className="px-3 py-2 font-medium">[EXT]</th>
                    <th className="px-3 py-2 font-medium">[SIZE]</th>
                    <th className="px-3 py-2 font-medium">[CONTRIBUTOR]</th>
                    <th className="px-3 py-2 font-medium">[DATE]</th>
                    <th className="px-3 py-2 font-medium text-right">[CMD]</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#1A1A1A]">
                  {pagedFiles.map((file) => (
                    <FileListRow
                      key={file.id}
                      file={file}
                      isAdmin={isAdmin}
                      onDownload={handleDownload}
                      onCopyShareLink={handleCopyShareLink}
                      onDelete={handleDeleteFile}
                      onUploadPreview={handleUploadPreview}
                      onRemovePreview={handleRemovePreview}
                    />
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <div className="space-y-2">
              {pagedFiles.map((file) => (
                <FileListRow
                  key={file.id}
                  file={file}
                  isAdmin={isAdmin}
                  mobileCard
                  onDownload={handleDownload}
                  onCopyShareLink={handleCopyShareLink}
                  onDelete={handleDeleteFile}
                  onUploadPreview={handleUploadPreview}
                  onRemovePreview={handleRemovePreview}
                />
              ))}
            </div>
          )}

          {totalPages > 1 && (
            <div className="mt-4 flex items-center justify-between text-xs text-[#8E8E8E]">
              <span>
                PAGE {page} / {totalPages}
              </span>
              <div className="flex gap-2">
                <button
                  type="button"
                  disabled={page <= 1}
                  onClick={() => setPage((p) => p - 1)}
                  className="border border-[#333333] px-3 py-1 disabled:opacity-40 hover:border-white"
                >
                  PREV
                </button>
                <button
                  type="button"
                  disabled={page >= totalPages}
                  onClick={() => setPage((p) => p + 1)}
                  className="border border-[#333333] px-3 py-1 disabled:opacity-40 hover:border-white"
                >
                  NEXT
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
