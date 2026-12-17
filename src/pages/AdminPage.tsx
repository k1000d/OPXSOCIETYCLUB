import {
  Activity,
  FolderPlus,
  ImagePlus,
  KeyRound,
  Layers,
  Lock,
  LogOut,
  Palette,
  Pencil,
  Save,
  Settings,
  ShieldCheck,
  Trash2,
  X,
} from 'lucide-react';
import React, { useEffect, useState } from 'react';
import { useConfirm } from '../components/ConfirmDialogContext';
import { StorageMonitor } from '../components/StorageMonitor';
import { SystemDiagnosticsPanel } from '../components/SystemDiagnosticsPanel';
import { formatBytes, getExternalUrlHost, sanitizeExternalUrl } from '../lib/formatters';
import { usePlatformData } from '../lib/platformDataContext';
import { useCollectiveSession } from '../lib/sessionContext';
import { callEdgeFunction, deleteFileFromVault, storageProvider } from '../lib/storageProvider';
import { ArchiveFile, FolderNode, RouteSection, SessionInfo, Workshop } from '../types/platform';

interface AdminPageProps {
  onOpenAccess: () => void;
  onNavigate: (section: RouteSection) => void;
}

type AdminTab = 'files' | 'workshops' | 'content' | 'storage' | 'access' | 'diagnostics';

const ACCENT_PRESETS = ['#FFFFFF', '#D4D4D4', '#A3A3A3', '#E5E5E5', '#737373'];

export function AdminPage({ onOpenAccess, onNavigate }: AdminPageProps) {
  const {
    configured,
    settings,
    folders,
    files,
    workshops,
    protectedFolderIds,
    protectedWorkshopIds,
    refreshAll,
    refreshStorageStats,
  } = usePlatformData();
  const { token, session, replaceSession, signOut } = useCollectiveSession();
  const confirmAction = useConfirm();

  const [tab, setTab] = useState<AdminTab>('files');
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [errMsg, setErrMsg] = useState<string | null>(null);

  const [newFolderParent, setNewFolderParent] = useState(folders[0]?.id || '');
  const [newFolderName, setNewFolderName] = useState('');
  const [newFolderPublic, setNewFolderPublic] = useState(true);
  const [newFolderCode, setNewFolderCode] = useState('');
  const [renameTargetId, setRenameTargetId] = useState('');
  const [renameValue, setRenameValue] = useState('');
  const [moveFileId, setMoveFileId] = useState('');
  const [moveTargetFolderId, setMoveTargetFolderId] = useState('');

  // Inline folder access code editor
  const [editingFolderCodeId, setEditingFolderCodeId] = useState<string | null>(null);
  const [folderCodeInput, setFolderCodeInput] = useState('');

  // Inline file editor
  const [editingFile, setEditingFile] = useState<ArchiveFile | null>(null);
  const [editFileTitle, setEditFileTitle] = useState('');
  const [editFileDesc, setEditFileDesc] = useState('');
  const [editFileExternalUrl, setEditFileExternalUrl] = useState('');
  const [editFilePublic, setEditFilePublic] = useState(true);

  // Workshop create
  const [wsTitle, setWsTitle] = useState('');
  const [wsDate, setWsDate] = useState('2026-12');
  const [wsDesc, setWsDesc] = useState('');
  const [wsCover, setWsCover] = useState('');
  const [wsPublic, setWsPublic] = useState(true);
  const [wsCode, setWsCode] = useState('');
  const [wsFoldersText, setWsFoldersText] = useState(
    '01_COURSE_MATERIALS\n02_TOUCHDESIGNER\n03_RESOLUME\n04_PARTICIPANT_PROJECTS\n05_TEXTURES_AND_RESOURCES\n06_EXPERIMENTS\n07_DOCUMENTATION',
  );

  // Inline workshop edit / publish / access code
  const [editingWs, setEditingWs] = useState<Workshop | null>(null);
  const [editWsTitle, setEditWsTitle] = useState('');
  const [editWsDate, setEditWsDate] = useState('');
  const [editWsDesc, setEditWsDesc] = useState('');
  const [editWsCover, setEditWsCover] = useState('');
  const [editWsPublic, setEditWsPublic] = useState(true);
  const [editWsCode, setEditWsCode] = useState('');

  // Content & Storage settings
  const [collectiveName, setCollectiveName] = useState(settings.collective_name);
  const [tagline, setTagline] = useState(settings.collective_tagline);
  const [description, setDescription] = useState(settings.collective_description);
  const [accentColor, setAccentColor] = useState(settings.accent_color);
  const [footerText, setFooterText] = useState(settings.footer_text);
  const [logoAscii, setLogoAscii] = useState(settings.logo_ascii);
  const [statement, setStatement] = useState(settings.collective_info.statement);
  const [contactEmail, setContactEmail] = useState(settings.collective_info.contact_email);

  const [maxFileMb, setMaxFileMb] = useState(Math.round(settings.max_file_size_bytes / (1024 * 1024)));
  const [quotaMb, setQuotaMb] = useState(Math.round(settings.storage_quota_bytes / (1024 * 1024)));
  const [extensionsText, setExtensionsText] = useState(settings.allowed_extensions.join(', '));

  const [newContributorCode, setNewContributorCode] = useState('');
  const [newAdminPassword, setNewAdminPassword] = useState('');

  // Upload & Download global permissions
  const [uploadsEnabled, setUploadsEnabled] = useState(settings.uploads_enabled);
  const [contributorUploadsEnabled, setContributorUploadsEnabled] = useState(
    settings.contributor_uploads_enabled,
  );
  const [publicDownloadsEnabled, setPublicDownloadsEnabled] = useState(
    settings.public_downloads_enabled,
  );
  const [contributorDownloadsEnabled, setContributorDownloadsEnabled] = useState(
    settings.contributor_downloads_enabled,
  );

  // Inline workshop code editor in Access tab
  const [editingWsCodeId, setEditingWsCodeId] = useState<string | null>(null);
  const [wsCodeInput, setWsCodeInput] = useState('');

  // Keep branding/storage/permissions fields synced when live settings load from Supabase
  useEffect(() => {
    setCollectiveName(settings.collective_name);
    setTagline(settings.collective_tagline);
    setDescription(settings.collective_description);
    setAccentColor(settings.accent_color);
    setFooterText(settings.footer_text);
    setLogoAscii(settings.logo_ascii);
    setStatement(settings.collective_info.statement);
    setContactEmail(settings.collective_info.contact_email);
    setMaxFileMb(Math.round(settings.max_file_size_bytes / (1024 * 1024)));
    setQuotaMb(Math.round(settings.storage_quota_bytes / (1024 * 1024)));
    setExtensionsText(settings.allowed_extensions.join(', '));
    setUploadsEnabled(settings.uploads_enabled);
    setContributorUploadsEnabled(settings.contributor_uploads_enabled);
    setPublicDownloadsEnabled(settings.public_downloads_enabled);
    setContributorDownloadsEnabled(settings.contributor_downloads_enabled);
  }, [settings]);

  useEffect(() => {
    if (!newFolderParent && folders.length > 0) {
      setNewFolderParent(folders[0].id);
    }
  }, [folders, newFolderParent]);

  const notify = (msg: string) => {
    setErrMsg(null);
    setStatusMsg(msg);
    window.setTimeout(() => setStatusMsg(null), 4000);
  };

  const fail = (err: unknown) => {
    setStatusMsg(null);
    setErrMsg(err instanceof Error ? err.message : 'Operation failed');
  };

  if (!configured) {
    return (
      <div className="border border-amber-500/40 bg-amber-500/10 p-5 sm:p-8 text-center font-mono-tech text-xs text-amber-200 wrap-break-word">
        <p className="text-sm font-semibold">SYSTEM_STATUS: CONFIGURATION_REQUIRED</p>
        <p className="mx-auto mt-2 max-w-lg text-amber-200/80">
          The Administration Panel mutates persistent Supabase database tables, storage buckets,
          and server-hashed access codes. Backend configuration is required before administrative
          tools can be unlocked.
        </p>
      </div>
    );
  }

  if (session.role !== 'admin' || !token) {
    return (
      <div className="border border-[#262626] bg-[#050505] p-6 sm:p-10 text-center font-mono-tech">
        <Lock className="mx-auto h-7 w-7 text-white" />
        <h1 className="mt-4 font-display text-2xl sm:text-3xl font-bold text-white wrap-break-word">
          Administrator Authentication Required
        </h1>
        <p className="mx-auto mt-2 max-w-md text-xs text-[#8E8E8E]">
          All administrative credentials are verified server-side via Supabase Edge Functions.
        </p>
        <button
          type="button"
          onClick={onOpenAccess}
          className="mt-5 min-h-9 bg-white px-5 py-2.5 text-xs font-semibold text-black hover:bg-[#D4D4D4]"
        >
          AUTHENTICATE ADMINISTRATOR
        </button>
      </div>
    );
  }

  const handleCreateFolder = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await callEdgeFunction(
        'admin-manage',
        {
          op: 'create_folder',
          parentId: newFolderParent || null,
          name: newFolderName,
          isPublic: newFolderPublic,
          accessCode: newFolderCode.trim() || undefined,
        },
        token,
      );
      setNewFolderName('');
      setNewFolderCode('');
      await refreshAll();
      notify('Folder created.');
    } catch (err) {
      fail(err);
    }
  };

  const handleRenameFolder = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!renameTargetId || !renameValue.trim()) return;
    try {
      await callEdgeFunction(
        'admin-manage',
        { op: 'rename_folder', folderId: renameTargetId, name: renameValue.trim() },
        token,
      );
      setRenameValue('');
      await refreshAll();
      notify('Folder renamed.');
    } catch (err) {
      fail(err);
    }
  };

  const handleMoveFile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!moveFileId || !moveTargetFolderId) return;
    try {
      await callEdgeFunction(
        'admin-manage',
        { op: 'move_file', fileId: moveFileId, targetFolderId: moveTargetFolderId },
        token,
      );
      await refreshAll();
      notify('File moved.');
    } catch (err) {
      fail(err);
    }
  };

  const handleSaveFileEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingFile) return;
    const trimmedExtUrl = editFileExternalUrl.trim();
    if (trimmedExtUrl && !sanitizeExternalUrl(trimmedExtUrl)) {
      fail(new Error('External link must be a valid http:// or https:// URL.'));
      return;
    }
    if (!editingFile.storage_path && !trimmedExtUrl) {
      fail(
        new Error(
          'External-link-only entries require a valid URL. Use Delete to remove this entry.',
        ),
      );
      return;
    }
    try {
      await callEdgeFunction(
        'admin-manage',
        {
          op: 'update_file',
          fileId: editingFile.id,
          title: editFileTitle.trim(),
          description: editFileDesc.trim(),
          externalUrl: trimmedExtUrl || null,
          isPublic: editFilePublic,
        },
        token,
      );
      setEditingFile(null);
      await refreshAll();
      notify('File metadata updated.');
    } catch (err) {
      fail(err);
    }
  };

  const handleToggleFileVisibility = async (file: ArchiveFile) => {
    try {
      await callEdgeFunction(
        'admin-manage',
        { op: 'update_file', fileId: file.id, isPublic: !file.is_public },
        token,
      );
      await refreshAll();
      notify(`File visibility set to ${!file.is_public ? 'PUBLIC' : 'RESTRICTED'}.`);
    } catch (err) {
      fail(err);
    }
  };

  const handleDeleteFile = async (fileId: string, name: string) => {
    const confirmed = await confirmAction({
      title: 'OPX_STORAGE://DELETE_FILE',
      message: `Permanently delete "${name}" and any attached preview media from Supabase Storage and database?`,
      confirmLabel: 'DELETE FILE',
    });
    if (!confirmed) return;
    try {
      await deleteFileFromVault(fileId, token);
      await Promise.all([refreshAll(), refreshStorageStats()]);
      notify(`Deleted ${name} and recalculated storage capacity.`);
    } catch (err) {
      fail(err);
    }
  };

  const handleToggleFolderVisibility = async (folderId: string, nextPublic: boolean) => {
    try {
      await callEdgeFunction(
        'admin-manage',
        { op: 'update_folder_visibility', folderId, isPublic: nextPublic },
        token,
      );
      await refreshAll();
      notify('Folder visibility updated.');
    } catch (err) {
      fail(err);
    }
  };

  const handleSaveFolderAccessCode = async (folderId: string, clear = false) => {
    try {
      await callEdgeFunction(
        'admin-manage',
        {
          op: 'set_folder_access_code',
          folderId,
          accessCode: clear ? undefined : folderCodeInput.trim(),
          clearAccessCode: clear,
        },
        token,
      );
      setEditingFolderCodeId(null);
      setFolderCodeInput('');
      await refreshAll();
      notify(clear ? 'Folder access code removed.' : 'Folder access code saved.');
    } catch (err) {
      fail(err);
    }
  };

  const isFolderEffectivelyPrivate = (folder: FolderNode): boolean => {
    let cursor: FolderNode | undefined = folder;
    const seen = new Set<string>();
    while (cursor && !seen.has(cursor.id)) {
      seen.add(cursor.id);
      if (!cursor.is_public) return true;
      if (cursor.workshop_id) {
        const ws = workshops.find((w) => w.id === cursor?.workshop_id);
        if (ws && !ws.is_public) return true;
      }
      cursor = cursor.parent_id ? folders.find((f) => f.id === cursor?.parent_id) : undefined;
    }
    return false;
  };

  const handleUploadPreview = async (file: ArchiveFile, previewFile: File) => {
    try {
      await storageProvider.uploadPreviewForFile(file.id, previewFile, token);
      await Promise.all([refreshAll(), refreshStorageStats()]);
      notify(`Preview media updated for ${file.file_name}.`);
    } catch (err) {
      fail(err);
    }
  };

  const handleRemovePreview = async (file: ArchiveFile) => {
    const confirmed = await confirmAction({
      title: 'OPX_STORAGE://REMOVE_PREVIEW',
      message: `Remove preview media for "${file.file_name}" from cloud storage?`,
      confirmLabel: 'REMOVE PREVIEW',
    });
    if (!confirmed) return;
    try {
      await storageProvider.removePreviewForFile(file.id, token);
      await Promise.all([refreshAll(), refreshStorageStats()]);
      notify(`Preview media removed for ${file.file_name}.`);
    } catch (err) {
      fail(err);
    }
  };

  const handleDeleteFolder = async (folderId: string, name: string) => {
    const hasChildDirs = folders.some((f) => f.parent_id === folderId);
    const hasFiles = files.some((fl) => fl.folder_id === folderId);
    const isEmpty = !hasChildDirs && !hasFiles;
    const promptMsg = isEmpty
      ? `Delete empty folder "${name}"?`
      : `Folder "${name}" is not empty. Permanently delete "${name}" and ALL nested folders/files from storage?`;
    const confirmed = await confirmAction({
      title: isEmpty ? 'OPX_STORAGE://DELETE_EMPTY_FOLDER' : 'OPX_STORAGE://DELETE_FOLDER_TREE',
      message: promptMsg,
      confirmLabel: 'DELETE FOLDER',
    });
    if (!confirmed) return;
    try {
      await callEdgeFunction(
        'admin-manage',
        { op: 'delete_folder', folderId, requireEmpty: isEmpty },
        token,
      );
      await Promise.all([refreshAll(), refreshStorageStats()]);
      notify(`Deleted folder ${name}`);
    } catch (err) {
      fail(err);
    }
  };

  const handleCreateWorkshop = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const folderNames = wsFoldersText
        .split('\n')
        .map((s) => s.trim())
        .filter(Boolean);
      await callEdgeFunction(
        'admin-manage',
        {
          op: 'create_workshop',
          title: wsTitle,
          workshopDate: wsDate,
          description: wsDesc,
          coverImageUrl: wsCover || null,
          isPublic: wsPublic,
          accessCode: wsCode.trim() || undefined,
          folders: folderNames,
        },
        token,
      );
      setWsTitle('');
      setWsDesc('');
      setWsCover('');
      setWsCode('');
      await refreshAll();
      notify('Workshop and directory structure created.');
    } catch (err) {
      fail(err);
    }
  };

  const handleToggleWorkshopPublish = async (ws: Workshop) => {
    try {
      await callEdgeFunction(
        'admin-manage',
        {
          op: 'update_workshop',
          workshopId: ws.id,
          isPublic: !ws.is_public,
        },
        token,
      );
      await refreshAll();
      notify(
        !ws.is_public
          ? `Workshop "${ws.title}" published (PUBLIC).`
          : `Workshop "${ws.title}" set to RESTRICTED.`,
      );
    } catch (err) {
      fail(err);
    }
  };

  const handleSaveWorkshopEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingWs) return;
    try {
      await callEdgeFunction(
        'admin-manage',
        {
          op: 'update_workshop',
          workshopId: editingWs.id,
          title: editWsTitle,
          workshopDate: editWsDate,
          description: editWsDesc,
          coverImageUrl: editWsCover || null,
          isPublic: editWsPublic,
          accessCode: editWsCode.trim() || undefined,
        },
        token,
      );
      setEditingWs(null);
      setEditWsCode('');
      await refreshAll();
      notify('Workshop updated.');
    } catch (err) {
      fail(err);
    }
  };

  const handleClearWorkshopCode = async (workshopId: string) => {
    try {
      await callEdgeFunction(
        'admin-manage',
        { op: 'update_workshop', workshopId, clearAccessCode: true },
        token,
      );
      await refreshAll();
      notify('Workshop access code removed.');
    } catch (err) {
      fail(err);
    }
  };

  const handleDeleteWorkshop = async (id: string, title: string) => {
    const confirmed = await confirmAction({
      title: 'OPX_STORAGE://DELETE_WORKSHOP',
      message: `Delete workshop "${title}" and all its nested folders and stored files?`,
      confirmLabel: 'DELETE WORKSHOP',
    });
    if (!confirmed) return;
    try {
      await callEdgeFunction('admin-manage', { op: 'delete_workshop', workshopId: id }, token);
      await Promise.all([refreshAll(), refreshStorageStats()]);
      notify('Workshop deleted.');
    } catch (err) {
      fail(err);
    }
  };

  const handleSaveContent = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await callEdgeFunction(
        'admin-manage',
        {
          op: 'update_site_settings',
          collective_name: collectiveName,
          collective_tagline: tagline,
          collective_description: description,
          accent_color: accentColor,
          footer_text: footerText,
          logo_ascii: logoAscii,
          collective_info: {
            ...settings.collective_info,
            statement,
            contact_email: contactEmail,
          },
        },
        token,
      );
      await refreshAll();
      notify('Website branding and content updated.');
    } catch (err) {
      fail(err);
    }
  };

  const handleSaveStorage = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const exts = extensionsText
        .split(',')
        .map((s) => s.trim().toLowerCase())
        .filter(Boolean)
        .map((s) => (s.startsWith('.') ? s : `.${s}`));
      await callEdgeFunction(
        'admin-manage',
        {
          op: 'update_site_settings',
          max_file_size_bytes: Math.max(1, Number(maxFileMb)) * 1024 * 1024,
          storage_quota_bytes: Math.max(10, Number(quotaMb)) * 1024 * 1024,
          allowed_extensions: exts,
        },
        token,
      );
      await refreshAll();
      notify('Upload limits and storage quota updated.');
    } catch (err) {
      fail(err);
    }
  };

  const handleSaveCodes = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newContributorCode.trim() && !newAdminPassword.trim()) return;
    try {
      const res = await callEdgeFunction<{
        ok: boolean;
        contributorInvalidated?: boolean;
        adminInvalidated?: boolean;
        refreshedToken?: string | null;
        refreshedSession?: SessionInfo | null;
      }>(
        'admin-manage',
        {
          op: 'update_access_codes',
          contributorCode: newContributorCode.trim() || undefined,
          adminPassword: newAdminPassword.trim() || undefined,
        },
        token,
      );
      setNewContributorCode('');
      setNewAdminPassword('');
      if (res.adminInvalidated) {
        if (res.refreshedToken && res.refreshedSession) {
          replaceSession(res.refreshedToken, res.refreshedSession);
          notify(
            res.contributorInvalidated
              ? 'Credentials updated. Your session stays active; other admin and contributor sessions were invalidated.'
              : 'Administrator password updated. Your session stays active; older admin sessions were invalidated.',
          );
          return;
        }
        signOut();
        return;
      }
      notify(
        res.contributorInvalidated
          ? 'Contributor code updated and active contributor sessions invalidated.'
          : 'Access codes hashed and updated securely on server.',
      );
    } catch (err) {
      fail(err);
    }
  };

  const handleSavePermissions = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await callEdgeFunction(
        'admin-manage',
        {
          op: 'update_site_settings',
          uploads_enabled: uploadsEnabled,
          contributor_uploads_enabled: contributorUploadsEnabled,
          public_downloads_enabled: publicDownloadsEnabled,
          contributor_downloads_enabled: contributorDownloadsEnabled,
        },
        token,
      );
      await refreshAll();
      notify('Upload and download permissions saved.');
    } catch (err) {
      fail(err);
    }
  };

  const handleSaveInlineWorkshopCode = async (workshopId: string, clear = false) => {
    try {
      await callEdgeFunction(
        'admin-manage',
        {
          op: 'update_workshop',
          workshopId,
          accessCode: clear ? undefined : wsCodeInput.trim(),
          clearAccessCode: clear,
        },
        token,
      );
      setEditingWsCodeId(null);
      setWsCodeInput('');
      await refreshAll();
      notify(clear ? 'Workshop access code removed.' : 'Workshop access code updated.');
    } catch (err) {
      fail(err);
    }
  };

  return (
    <div className="min-w-0 space-y-6 font-mono-tech">
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#262626] pb-4">
        <div className="min-w-0">
          <p className="flex items-center gap-1.5 text-[11px] text-[#8E8E8E]">
            <ShieldCheck className="h-3.5 w-3.5 shrink-0 text-white" />
            <span className="truncate">OPX_ADMIN://ROOT_CONSOLE</span>
          </p>
          <h1 className="mt-1 font-display text-3xl sm:text-4xl font-bold text-white">Administration</h1>
        </div>

        <div className="flex w-full lg:w-auto flex-wrap items-center gap-2">
          <div className="grid w-full sm:w-auto grid-cols-2 sm:flex sm:flex-wrap gap-1 border border-[#262626] bg-black p-1 text-[11px] sm:text-xs">
            {(
              [
                { id: 'files', label: 'FILES & DIRS', icon: FolderPlus },
                { id: 'workshops', label: 'WORKSHOPS', icon: Layers },
                { id: 'content', label: 'BRANDING', icon: Palette },
                { id: 'storage', label: 'STORAGE', icon: Settings },
                { id: 'access', label: 'ACCESS & CODES', icon: KeyRound },
                { id: 'diagnostics', label: 'DIAGNOSTICS', icon: Activity },
              ] as const
            ).map((item) => {
              const Icon = item.icon;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setTab(item.id)}
                  className={`flex min-h-9 items-center justify-center sm:justify-start gap-1.5 px-2.5 sm:px-3 py-1.5 transition-colors sm:whitespace-nowrap ${
                    tab === item.id
                      ? 'bg-white text-black font-semibold'
                      : 'text-[#8E8E8E] hover:text-white'
                  }`}
                >
                  <Icon className="h-3.5 w-3.5 shrink-0" />
                  <span className="truncate">{item.label}</span>
                </button>
              );
            })}
          </div>

          <button
            type="button"
            onClick={() => {
              signOut();
              onNavigate('home');
            }}
            className="flex min-h-9 items-center gap-1.5 border border-[#404040] bg-black px-3 py-2 text-xs text-white hover:bg-white hover:text-black"
          >
            <LogOut className="h-3.5 w-3.5 shrink-0" />
            LOG OUT
          </button>
        </div>
      </div>

      {statusMsg && (
        <div className="border border-white bg-white px-4 py-2 text-xs font-semibold text-black wrap-break-word">
          &gt; {statusMsg}
        </div>
      )}
      {errMsg && (
        <div className="border border-red-500/60 bg-red-500/10 px-4 py-2 text-xs text-red-400 wrap-break-word">
          ERROR: {errMsg}
        </div>
      )}

      {tab === 'files' && (
        <div className="min-w-0 space-y-6 text-xs">
          <div className="grid gap-6 lg:grid-cols-3">
            <form
              onSubmit={handleCreateFolder}
              className="min-w-0 space-y-3 border border-[#262626] bg-[#050505] p-4"
            >
              <h2 className="font-semibold text-white">CREATE FOLDER</h2>
              <select
                value={newFolderParent}
                onChange={(e) => setNewFolderParent(e.target.value)}
                className="w-full max-w-full min-w-0 border border-[#333333] bg-black px-2.5 py-2 text-white"
              >
                <option value="">Root Level</option>
                {folders.map((f) => (
                  <option key={f.id} value={f.id}>
                    {f.path}
                  </option>
                ))}
              </select>
              <input
                type="text"
                value={newFolderName}
                onChange={(e) => setNewFolderName(e.target.value)}
                placeholder="FOLDER_NAME"
                className="w-full border border-[#333333] bg-black px-2.5 py-2 text-white"
                required
              />
              <label className="flex items-center gap-2 text-[#A3A3A3]">
                <input
                  type="checkbox"
                  checked={newFolderPublic}
                  onChange={(e) => setNewFolderPublic(e.target.checked)}
                />
                Publicly visible
              </label>
              {!newFolderPublic && (
                <input
                  type="text"
                  value={newFolderCode}
                  onChange={(e) => setNewFolderCode(e.target.value)}
                  placeholder="Optional folder access code"
                  className="w-full border border-[#333333] bg-black px-2.5 py-2 text-white"
                />
              )}
              <button type="submit" className="min-h-9 w-full bg-white py-2 font-semibold text-black">
                CREATE
              </button>
            </form>

            <form
              onSubmit={handleRenameFolder}
              className="min-w-0 space-y-3 border border-[#262626] bg-[#050505] p-4"
            >
              <h2 className="font-semibold text-white">RENAME FOLDER</h2>
              <select
                value={renameTargetId}
                onChange={(e) => setRenameTargetId(e.target.value)}
                className="w-full max-w-full min-w-0 border border-[#333333] bg-black px-2.5 py-2 text-white"
                required
              >
                <option value="">Select folder...</option>
                {folders.map((f) => (
                  <option key={f.id} value={f.id}>
                    {f.path}
                  </option>
                ))}
              </select>
              <input
                type="text"
                value={renameValue}
                onChange={(e) => setRenameValue(e.target.value)}
                placeholder="NEW_NAME"
                className="w-full min-w-0 border border-[#333333] bg-black px-2.5 py-2 text-white"
                required
              />
              <button
                type="submit"
                className="min-h-9 w-full border border-[#404040] py-2 text-white hover:bg-white hover:text-black"
              >
                RENAME
              </button>
            </form>

            <form
              onSubmit={handleMoveFile}
              className="min-w-0 space-y-3 border border-[#262626] bg-[#050505] p-4"
            >
              <h2 className="font-semibold text-white">MOVE FILE</h2>
              <select
                value={moveFileId}
                onChange={(e) => setMoveFileId(e.target.value)}
                className="w-full max-w-full min-w-0 border border-[#333333] bg-black px-2.5 py-2 text-white"
                required
              >
                <option value="">Select file...</option>
                {files.map((fl) => (
                  <option key={fl.id} value={fl.id}>
                    {fl.file_name}
                  </option>
                ))}
              </select>
              <select
                value={moveTargetFolderId}
                onChange={(e) => setMoveTargetFolderId(e.target.value)}
                className="w-full max-w-full min-w-0 border border-[#333333] bg-black px-2.5 py-2 text-white"
                required
              >
                <option value="">Destination folder...</option>
                {folders.map((f) => (
                  <option key={f.id} value={f.id}>
                    {f.path}
                  </option>
                ))}
              </select>
              <button
                type="submit"
                className="min-h-9 w-full border border-[#404040] py-2 text-white hover:bg-white hover:text-black"
              >
                MOVE
              </button>
            </form>
          </div>

          <div className="min-w-0 border border-[#262626] bg-[#050505] p-4">
            <h2 className="mb-3 font-semibold text-white">DIRECTORY VISIBILITY, CODES &amp; CLEANUP</h2>
            <div className="md:hidden max-h-96 space-y-2 overflow-y-auto">
              {folders.map((f) => {
                const hasCode = Boolean(f.has_access_code) || protectedFolderIds.includes(f.id);
                const isEditingCode = editingFolderCodeId === f.id;
                return (
                  <div key={f.id} className="space-y-2 border border-[#1F1F1F] bg-black p-3">
                    <div className="flex items-start justify-between gap-2">
                      <p className="min-w-0 flex-1 break-all font-semibold text-white">{f.path}</p>
                      <button
                        type="button"
                        onClick={() => handleDeleteFolder(f.id, f.name)}
                        className="inline-flex min-h-8 min-w-8 shrink-0 items-center justify-center border border-[#262626] text-[#8E8E8E] hover:text-white"
                        aria-label={`Delete folder ${f.name}`}
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() => handleToggleFolderVisibility(f.id, !f.is_public)}
                        className={`min-h-8 border px-2.5 py-1 text-[11px] ${
                          f.is_public
                            ? 'border-[#404040] text-white'
                            : 'border-amber-500/50 text-amber-300'
                        }`}
                      >
                        {f.is_public ? 'PUBLIC' : 'RESTRICTED'}
                      </button>
                      {!isEditingCode && (
                        <button
                          type="button"
                          onClick={() => {
                            setEditingFolderCodeId(f.id);
                            setFolderCodeInput('');
                          }}
                          className="min-h-8 border border-[#333333] px-2.5 py-1 text-[11px] text-[#D4D4D4] hover:border-white hover:text-white"
                        >
                          {hasCode ? '[CODE SET · EDIT]' : '[SET CODE]'}
                        </button>
                      )}
                    </div>
                    {isEditingCode && (
                      <div className="flex flex-wrap items-center gap-1.5 pt-1">
                        <input
                          type="password"
                          value={folderCodeInput}
                          onChange={(e) => setFolderCodeInput(e.target.value)}
                          placeholder="New code"
                          className="w-full sm:w-36 border border-[#404040] bg-[#050505] px-2.5 py-1.5 text-[11px] text-white"
                        />
                        <button
                          type="button"
                          onClick={() => handleSaveFolderAccessCode(f.id, false)}
                          disabled={!folderCodeInput.trim()}
                          className="min-h-8 bg-white px-2.5 py-1 text-[11px] font-semibold text-black disabled:opacity-40"
                        >
                          SAVE
                        </button>
                        {hasCode && (
                          <button
                            type="button"
                            onClick={() => handleSaveFolderAccessCode(f.id, true)}
                            className="min-h-8 border border-[#404040] px-2.5 py-1 text-[11px] text-[#A3A3A3] hover:text-white"
                          >
                            CLEAR
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => {
                            setEditingFolderCodeId(null);
                            setFolderCodeInput('');
                          }}
                          className="min-h-8 px-2 text-[11px] text-[#737373] hover:text-white"
                        >
                          cancel
                        </button>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>

            <div className="hidden md:block max-h-80 overflow-x-auto overflow-y-auto border border-[#1F1F1F]">
              <table className="w-full text-left">
                <thead className="border-b border-[#262626] bg-black text-[#8E8E8E]">
                  <tr>
                    <th className="px-3 py-2">PATH</th>
                    <th className="px-3 py-2">VISIBILITY</th>
                    <th className="px-3 py-2">ACCESS CODE</th>
                    <th className="px-3 py-2 text-right">DELETE</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#1A1A1A]">
                  {folders.map((f) => {
                    const hasCode = Boolean(f.has_access_code) || protectedFolderIds.includes(f.id);
                    const isEditingCode = editingFolderCodeId === f.id;
                    return (
                      <tr key={f.id}>
                        <td className="px-3 py-2 text-white">{f.path}</td>
                        <td className="px-3 py-2">
                          <button
                            type="button"
                            onClick={() => handleToggleFolderVisibility(f.id, !f.is_public)}
                            className={`border px-2 py-0.5 text-[11px] ${
                              f.is_public
                                ? 'border-[#404040] text-white'
                                : 'border-amber-500/50 text-amber-300'
                            }`}
                          >
                            {f.is_public ? 'PUBLIC' : 'RESTRICTED'}
                          </button>
                        </td>
                        <td className="px-3 py-2">
                          {isEditingCode ? (
                            <div className="flex flex-wrap items-center gap-1.5">
                              <input
                                type="password"
                                value={folderCodeInput}
                                onChange={(e) => setFolderCodeInput(e.target.value)}
                                placeholder="New code"
                                className="w-32 border border-[#404040] bg-black px-2 py-1 text-[11px] text-white"
                              />
                              <button
                                type="button"
                                onClick={() => handleSaveFolderAccessCode(f.id, false)}
                                disabled={!folderCodeInput.trim()}
                                className="bg-white px-2 py-1 text-[11px] font-semibold text-black disabled:opacity-40"
                              >
                                SAVE
                              </button>
                              {hasCode && (
                                <button
                                  type="button"
                                  onClick={() => handleSaveFolderAccessCode(f.id, true)}
                                  className="border border-[#404040] px-2 py-1 text-[11px] text-[#A3A3A3] hover:text-white"
                                >
                                  CLEAR
                                </button>
                              )}
                              <button
                                type="button"
                                onClick={() => {
                                  setEditingFolderCodeId(null);
                                  setFolderCodeInput('');
                                }}
                                className="px-1.5 text-[11px] text-[#737373] hover:text-white"
                              >
                                cancel
                              </button>
                            </div>
                          ) : (
                            <button
                              type="button"
                              onClick={() => {
                                setEditingFolderCodeId(f.id);
                                setFolderCodeInput('');
                              }}
                              className="border border-[#333333] px-2 py-0.5 text-[11px] text-[#D4D4D4] hover:border-white hover:text-white"
                            >
                              {hasCode ? '[CODE SET · EDIT]' : '[SET CODE]'}
                            </button>
                          )}
                        </td>
                        <td className="px-3 py-2 text-right">
                          <button
                            type="button"
                            onClick={() => handleDeleteFolder(f.id, f.name)}
                            className="text-[#8E8E8E] hover:text-white"
                            aria-label={`Delete folder ${f.name}`}
                          >
                            <Trash2 className="inline h-3.5 w-3.5" />
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>

          {editingFile && (
            <form
              onSubmit={handleSaveFileEdit}
              className="min-w-0 space-y-3 border border-white bg-[#080808] p-4"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="min-w-0 break-all font-semibold text-white">
                  EDIT FILE: {editingFile.file_name}
                </h3>
                <button
                  type="button"
                  onClick={() => setEditingFile(null)}
                  className="shrink-0 text-[#8E8E8E] hover:text-white"
                >
                  [CLOSE]
                </button>
              </div>
              <div className="grid gap-3 sm:grid-cols-2">
                <input
                  type="text"
                  value={editFileTitle}
                  onChange={(e) => setEditFileTitle(e.target.value)}
                  placeholder="File title"
                  className="w-full min-w-0 border border-[#333333] bg-black px-3 py-2 text-white"
                  required
                />
                <label className="flex items-center gap-2 text-[#D4D4D4]">
                  <input
                    type="checkbox"
                    checked={editFilePublic}
                    onChange={(e) => setEditFilePublic(e.target.checked)}
                  />
                  Publicly accessible
                </label>
              </div>
              <div className="min-w-0 space-y-1">
                <label className="block text-[11px] text-[#8E8E8E]">
                  {editingFile.storage_path
                    ? 'EXTERNAL LINK (OPTIONAL)'
                    : 'EXTERNAL LINK (REQUIRED FOR LINK-ONLY ENTRY)'}
                </label>
                <div className="flex flex-wrap items-center gap-2">
                  <input
                    type="url"
                    value={editFileExternalUrl}
                    onChange={(e) => setEditFileExternalUrl(e.target.value)}
                    placeholder="https://drive.google.com/... (leave blank to remove)"
                    className="min-w-0 flex-1 border border-[#333333] bg-black px-3 py-2 text-white"
                  />
                  {editingFile.storage_path && editFileExternalUrl && (
                    <button
                      type="button"
                      onClick={() => setEditFileExternalUrl('')}
                      className="min-h-9 border border-[#333333] px-3 py-1.5 text-[11px] text-[#A3A3A3] hover:border-white hover:text-white"
                    >
                      REMOVE LINK
                    </button>
                  )}
                </div>
              </div>
              <textarea
                rows={2}
                value={editFileDesc}
                onChange={(e) => setEditFileDesc(e.target.value)}
                placeholder="Description"
                className="w-full border border-[#333333] bg-black p-2.5 text-white"
              />
              <button type="submit" className="min-h-9 bg-white px-4 py-1.5 font-semibold text-black">
                SAVE FILE CHANGES
              </button>
            </form>
          )}

          <div className="min-w-0 border border-[#262626] bg-[#050505] p-4">
            <h2 className="mb-3 font-semibold text-white">ALL STORED FILES ({files.length})</h2>
            <div className="md:hidden max-h-96 space-y-2 overflow-y-auto">
              {files.map((fl) => (
                <div key={fl.id} className="space-y-2 border border-[#1F1F1F] bg-black p-3">
                  <div className="min-w-0">
                    <p className="font-semibold text-white wrap-break-word">{fl.title || fl.file_name}</p>
                    <p className="mt-0.5 break-all text-[10px] text-[#737373]">
                      {fl.storage_path ? fl.file_name : 'EXTERNAL LINK ENTRY'}
                      {fl.external_url ? ` · ${getExternalUrlHost(fl.external_url) || fl.external_url}` : ''}
                      {fl.preview_storage_path
                        ? ` · preview attached (${formatBytes(fl.preview_size_bytes)})`
                        : ''}
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#8E8E8E]">
                    <span>
                      {fl.storage_path
                        ? formatBytes(fl.size_bytes + (fl.preview_size_bytes || 0))
                        : 'EXT (0 B)'}{' '}
                      · {fl.download_count} gets
                    </span>
                    <button
                      type="button"
                      onClick={() => handleToggleFileVisibility(fl)}
                      className={`min-h-8 border px-2 py-0.5 text-[11px] ${
                        fl.is_public
                          ? 'border-[#404040] text-white'
                          : 'border-amber-500/50 text-amber-300'
                      }`}
                    >
                      {fl.is_public ? 'PUBLIC' : 'RESTRICTED'}
                    </button>
                  </div>
                  <div className="flex flex-wrap items-center gap-2 border-t border-[#141414] pt-2">
                    <label
                      title={fl.preview_storage_path ? 'Replace preview media' : 'Attach preview media'}
                      className="inline-flex min-h-8 cursor-pointer items-center gap-1 border border-[#262626] px-2 text-[10px] text-[#8E8E8E] hover:text-white"
                    >
                      <ImagePlus className="h-3.5 w-3.5" />
                      <span>PREVIEW</span>
                      <input
                        type="file"
                        accept="video/mp4,video/webm,image/gif,image/png,image/jpeg,image/webp"
                        className="hidden"
                        onChange={(e) => {
                          const f = e.target.files?.[0];
                          e.target.value = '';
                          if (f) handleUploadPreview(fl, f);
                        }}
                      />
                    </label>
                    {fl.preview_storage_path && (
                      <button
                        type="button"
                        onClick={() => handleRemovePreview(fl)}
                        title="Remove preview media"
                        aria-label={`Remove preview for ${fl.file_name}`}
                        className="inline-flex min-h-8 items-center gap-1 border border-[#262626] px-2 text-[10px] text-[#8E8E8E] hover:text-white"
                      >
                        <X className="h-3.5 w-3.5" />
                        <span>CLR PRV</span>
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => {
                        setEditingFile(fl);
                        setEditFileTitle(fl.title);
                        setEditFileDesc(fl.description);
                        setEditFileExternalUrl(fl.external_url || '');
                        setEditFilePublic(fl.is_public);
                      }}
                      className="inline-flex min-h-8 min-w-8 items-center justify-center border border-[#262626] px-2 text-[#8E8E8E] hover:text-white"
                      aria-label={`Edit ${fl.file_name}`}
                    >
                      <Pencil className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDeleteFile(fl.id, fl.file_name)}
                      className="inline-flex min-h-8 min-w-8 items-center justify-center border border-[#262626] px-2 text-[#8E8E8E] hover:text-white"
                      aria-label={`Delete ${fl.file_name}`}
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>

            <div className="hidden md:block max-h-72 overflow-x-auto overflow-y-auto border border-[#1F1F1F]">
              <table className="w-full text-left">
                <thead className="border-b border-[#262626] bg-black text-[#8E8E8E]">
                  <tr>
                    <th className="px-3 py-2">FILE</th>
                    <th className="px-3 py-2">VISIBILITY</th>
                    <th className="px-3 py-2">SIZE</th>
                    <th className="px-3 py-2">GETS</th>
                    <th className="px-3 py-2 text-right">ACTIONS</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#1A1A1A]">
                  {files.map((fl) => (
                    <tr key={fl.id}>
                      <td className="px-3 py-2">
                        <p className="text-white">{fl.title || fl.file_name}</p>
                        <p className="text-[10px] text-[#737373]">
                          {fl.storage_path ? fl.file_name : 'EXTERNAL LINK ENTRY'}
                          {fl.external_url
                            ? ` · ${getExternalUrlHost(fl.external_url) || fl.external_url}`
                            : ''}
                          {fl.preview_storage_path
                            ? ` · preview attached (${formatBytes(fl.preview_size_bytes)})`
                            : ''}
                        </p>
                      </td>
                      <td className="px-3 py-2">
                        <button
                          type="button"
                          onClick={() => handleToggleFileVisibility(fl)}
                          className={`border px-2 py-0.5 text-[11px] ${
                            fl.is_public
                              ? 'border-[#404040] text-white'
                              : 'border-amber-500/50 text-amber-300'
                          }`}
                        >
                          {fl.is_public ? 'PUBLIC' : 'RESTRICTED'}
                        </button>
                      </td>
                      <td className="px-3 py-2 text-[#8E8E8E]">
                        {fl.storage_path
                          ? formatBytes(fl.size_bytes + (fl.preview_size_bytes || 0))
                          : 'EXT (0 B)'}
                      </td>
                      <td className="px-3 py-2 text-[#8E8E8E]">{fl.download_count}</td>
                      <td className="px-3 py-2 text-right">
                        <div className="inline-flex items-center gap-2">
                          <label
                            title={fl.preview_storage_path ? 'Replace preview media' : 'Attach preview media'}
                            className="cursor-pointer text-[#8E8E8E] hover:text-white"
                          >
                            <ImagePlus className="inline h-3.5 w-3.5" />
                            <input
                              type="file"
                              accept="video/mp4,video/webm,image/gif,image/png,image/jpeg,image/webp"
                              className="hidden"
                              onChange={(e) => {
                                const f = e.target.files?.[0];
                                e.target.value = '';
                                if (f) handleUploadPreview(fl, f);
                              }}
                            />
                          </label>
                          {fl.preview_storage_path && (
                            <button
                              type="button"
                              onClick={() => handleRemovePreview(fl)}
                              title="Remove preview media"
                              aria-label={`Remove preview for ${fl.file_name}`}
                              className="text-[#8E8E8E] hover:text-white"
                            >
                              <X className="inline h-3.5 w-3.5" />
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => {
                              setEditingFile(fl);
                              setEditFileTitle(fl.title);
                              setEditFileDesc(fl.description);
                              setEditFileExternalUrl(fl.external_url || '');
                              setEditFilePublic(fl.is_public);
                            }}
                            className="text-[#8E8E8E] hover:text-white"
                            aria-label={`Edit ${fl.file_name}`}
                          >
                            <Pencil className="inline h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDeleteFile(fl.id, fl.file_name)}
                            className="text-[#8E8E8E] hover:text-white"
                            aria-label={`Delete ${fl.file_name}`}
                          >
                            <Trash2 className="inline h-3.5 w-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {tab === 'workshops' && (
        <div className="grid min-w-0 gap-6 lg:grid-cols-2 text-xs">
          <form
            onSubmit={handleCreateWorkshop}
            className="min-w-0 space-y-4 border border-[#262626] bg-[#050505] p-4 sm:p-5"
          >
            <h2 className="font-semibold text-white">CREATE WORKSHOP</h2>
            <input
              type="text"
              value={wsTitle}
              onChange={(e) => setWsTitle(e.target.value)}
              placeholder="Workshop Title"
              className="w-full min-w-0 border border-[#333333] bg-black px-3 py-2 text-white"
              required
            />
            <div className="grid gap-3 sm:grid-cols-2">
              <input
                type="text"
                value={wsDate}
                onChange={(e) => setWsDate(e.target.value)}
                placeholder="Date (e.g. 2026-12)"
                className="w-full min-w-0 border border-[#333333] bg-black px-3 py-2 text-white"
              />
              <input
                type="url"
                value={wsCover}
                onChange={(e) => setWsCover(e.target.value)}
                placeholder="Optional cover image URL"
                className="w-full min-w-0 border border-[#333333] bg-black px-3 py-2 text-white"
              />
            </div>
            <textarea
              rows={3}
              value={wsDesc}
              onChange={(e) => setWsDesc(e.target.value)}
              placeholder="Workshop description"
              className="w-full border border-[#333333] bg-black p-3 text-white"
            />
            <div>
              <label className="block text-[#8E8E8E]">
                SUBFOLDER TEMPLATE (ONE PER LINE)
              </label>
              <textarea
                rows={7}
                value={wsFoldersText}
                onChange={(e) => setWsFoldersText(e.target.value)}
                className="mt-1.5 w-full border border-[#333333] bg-black p-3 text-white"
              />
            </div>
            <label className="flex items-center gap-2 text-[#A3A3A3]">
              <input
                type="checkbox"
                checked={wsPublic}
                onChange={(e) => setWsPublic(e.target.checked)}
              />
              Publish Workshop (Publicly visible)
            </label>
            {!wsPublic && (
              <input
                type="text"
                value={wsCode}
                onChange={(e) => setWsCode(e.target.value)}
                placeholder="Optional workshop access code"
                className="w-full min-w-0 border border-[#333333] bg-black px-3 py-2 text-white"
              />
            )}
            <button type="submit" className="min-h-9 bg-white px-4 py-2 font-semibold text-black">
              CREATE WORKSHOP
            </button>
          </form>

          <div className="min-w-0 space-y-4 border border-[#262626] bg-[#050505] p-4 sm:p-5">
            <h2 className="font-semibold text-white">EXISTING WORKSHOPS ({workshops.length})</h2>
            <ul className="divide-y divide-[#1F1F1F]">
              {workshops.map((w) => {
                const hasCode = Boolean(w.has_access_code) || protectedWorkshopIds.includes(w.id);
                return (
                  <li key={w.id} className="space-y-2 py-3">
                    <div className="flex flex-wrap items-start justify-between gap-2 sm:gap-3">
                      <div className="min-w-0 flex-1">
                        <p className="font-semibold text-white wrap-break-word">{w.title}</p>
                        <p className="mt-0.5 text-[#737373] wrap-break-word">
                          {w.workshop_date} · {w.is_public ? 'PUBLISHED (PUBLIC)' : 'RESTRICTED'}
                          {hasCode ? ' · [CODE SET]' : ''}
                        </p>
                      </div>
                      <div className="flex flex-wrap items-center gap-2 shrink-0">
                        <button
                          type="button"
                          onClick={() => handleToggleWorkshopPublish(w)}
                          className={`min-h-8 border px-2 py-1 text-[11px] ${
                            w.is_public
                              ? 'border-[#404040] text-white hover:bg-white hover:text-black'
                              : 'border-amber-500/60 text-amber-300 hover:bg-amber-400/10'
                          }`}
                        >
                          {w.is_public ? 'SET RESTRICTED' : 'PUBLISH'}
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setEditingWs(w);
                            setEditWsTitle(w.title);
                            setEditWsDate(w.workshop_date);
                            setEditWsDesc(w.description);
                            setEditWsCover(w.cover_image_url || '');
                            setEditWsPublic(w.is_public);
                            setEditWsCode('');
                          }}
                          className="inline-flex min-h-8 min-w-8 items-center justify-center p-1 text-[#8E8E8E] hover:text-white"
                          aria-label={`Edit workshop ${w.title}`}
                        >
                          <Pencil className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeleteWorkshop(w.id, w.title)}
                          className="inline-flex min-h-8 min-w-8 items-center justify-center p-1 text-[#8E8E8E] hover:text-white"
                          aria-label={`Delete workshop ${w.title}`}
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>
                    </div>
                  </li>
                );
              })}
            </ul>

            {editingWs && (
              <form
                onSubmit={handleSaveWorkshopEdit}
                className="min-w-0 space-y-3 border border-white bg-black p-4"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="font-semibold text-white">EDIT WORKSHOP</p>
                  <button
                    type="button"
                    onClick={() => setEditingWs(null)}
                    className="text-[#8E8E8E] hover:text-white"
                  >
                    [CLOSE]
                  </button>
                </div>
                <input
                  type="text"
                  value={editWsTitle}
                  onChange={(e) => setEditWsTitle(e.target.value)}
                  className="w-full min-w-0 border border-[#333333] bg-black px-3 py-2 text-white"
                  required
                />
                <div className="grid gap-2 sm:grid-cols-2">
                  <input
                    type="text"
                    value={editWsDate}
                    onChange={(e) => setEditWsDate(e.target.value)}
                    placeholder="YYYY-MM"
                    className="w-full min-w-0 border border-[#333333] bg-black px-3 py-2 text-white"
                  />
                  <input
                    type="url"
                    value={editWsCover}
                    onChange={(e) => setEditWsCover(e.target.value)}
                    placeholder="Optional cover URL"
                    className="w-full min-w-0 border border-[#333333] bg-black px-3 py-2 text-white"
                  />
                </div>
                <textarea
                  rows={2}
                  value={editWsDesc}
                  onChange={(e) => setEditWsDesc(e.target.value)}
                  className="w-full border border-[#333333] bg-black p-2.5 text-white"
                />
                <label className="flex items-center gap-2 text-[#D4D4D4]">
                  <input
                    type="checkbox"
                    checked={editWsPublic}
                    onChange={(e) => setEditWsPublic(e.target.checked)}
                  />
                  Published (Publicly accessible)
                </label>
                <input
                  type="password"
                  value={editWsCode}
                  onChange={(e) => setEditWsCode(e.target.value)}
                  placeholder="Set or rotate workshop access code (optional)"
                  className="w-full min-w-0 border border-[#333333] bg-black px-3 py-2 text-white"
                />
                <div className="flex flex-wrap items-center gap-2">
                  <button type="submit" className="min-h-9 bg-white px-4 py-1.5 font-semibold text-black">
                    SAVE WORKSHOP
                  </button>
                  {protectedWorkshopIds.includes(editingWs.id) && (
                    <button
                      type="button"
                      onClick={() => handleClearWorkshopCode(editingWs.id)}
                      className="min-h-9 border border-[#404040] px-3 py-1.5 text-[#A3A3A3] hover:text-white"
                    >
                      REMOVE ACCESS CODE
                    </button>
                  )}
                </div>
              </form>
            )}
          </div>
        </div>
      )}

      {tab === 'content' && (
        <form
          onSubmit={handleSaveContent}
          className="min-w-0 space-y-4 border border-[#262626] bg-[#050505] p-4 sm:p-6 text-xs"
        >
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="min-w-0">
              <label className="block text-[#8E8E8E]">COLLECTIVE NAME</label>
              <input
                type="text"
                value={collectiveName}
                onChange={(e) => setCollectiveName(e.target.value)}
                className="mt-1.5 w-full min-w-0 border border-[#333333] bg-black px-3 py-2 text-sm text-white"
              />
            </div>
            <div className="min-w-0">
              <label className="block text-[#8E8E8E]">TAGLINE</label>
              <input
                type="text"
                value={tagline}
                onChange={(e) => setTagline(e.target.value)}
                className="mt-1.5 w-full min-w-0 border border-[#333333] bg-black px-3 py-2 text-white"
              />
            </div>
          </div>

          <div>
            <label className="block text-[#8E8E8E]">HOME DESCRIPTION</label>
            <textarea
              rows={2}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              className="mt-1.5 w-full border border-[#333333] bg-black p-3 text-white"
            />
          </div>

          <div>
            <label className="block text-[#8E8E8E]">COLLECTIVE ARTISTIC STATEMENT</label>
            <textarea
              rows={3}
              value={statement}
              onChange={(e) => setStatement(e.target.value)}
              className="mt-1.5 w-full border border-[#333333] bg-black p-3 text-white"
            />
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div className="min-w-0">
              <label className="block text-[#8E8E8E]">ASCII LOGO MARK</label>
              <textarea
                rows={3}
                value={logoAscii}
                onChange={(e) => setLogoAscii(e.target.value)}
                className="mt-1.5 w-full border border-[#333333] bg-black p-3 text-white"
              />
            </div>
            <div className="min-w-0 space-y-3">
              <div>
                <label className="block text-[#8E8E8E]">MONOCHROME / ACCENT TONE</label>
                <div className="mt-1.5 flex flex-wrap items-center gap-2">
                  {ACCENT_PRESETS.map((hex) => (
                    <button
                      key={hex}
                      type="button"
                      onClick={() => setAccentColor(hex)}
                      aria-label={`Select accent color ${hex}`}
                      className={`h-8 w-8 border ${
                        accentColor === hex ? 'border-white scale-110' : 'border-[#333333]'
                      }`}
                      style={{ backgroundColor: hex }}
                    />
                  ))}
                  <input
                    type="text"
                    value={accentColor}
                    onChange={(e) => setAccentColor(e.target.value)}
                    className="w-28 border border-[#333333] bg-black px-2.5 py-1.5 text-white"
                  />
                </div>
              </div>

              <div>
                <label className="block text-[#8E8E8E]">CONTACT EMAIL</label>
                <input
                  type="email"
                  value={contactEmail}
                  onChange={(e) => setContactEmail(e.target.value)}
                  className="mt-1.5 w-full min-w-0 border border-[#333333] bg-black px-3 py-2 text-white"
                />
              </div>
            </div>
          </div>

          <div>
            <label className="block text-[#8E8E8E]">FOOTER TEXT</label>
            <input
              type="text"
              value={footerText}
              onChange={(e) => setFooterText(e.target.value)}
              className="mt-1.5 w-full min-w-0 border border-[#333333] bg-black px-3 py-2 text-white"
            />
          </div>

          <button
            type="submit"
            className="flex min-h-9 items-center gap-2 bg-white px-5 py-2.5 font-semibold text-black"
          >
            <Save className="h-3.5 w-3.5" />
            SAVE SETTINGS
          </button>
        </form>
      )}

      {tab === 'storage' && (
        <div className="min-w-0 space-y-6 text-xs">
          <StorageMonitor />

          <form
            onSubmit={handleSaveStorage}
            className="min-w-0 space-y-4 border border-[#262626] bg-[#050505] p-4 sm:p-6"
          >
            <h2 className="font-semibold text-white">UPLOAD LIMITS &amp; QUOTA</h2>
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="min-w-0">
                <label className="block text-[#8E8E8E]">MAX FILE SIZE (MB)</label>
                <input
                  type="number"
                  min={1}
                  max={50}
                  value={maxFileMb}
                  onChange={(e) => setMaxFileMb(Number(e.target.value))}
                  className="mt-1.5 w-full min-w-0 border border-[#333333] bg-black px-3 py-2 text-sm text-white"
                />
              </div>
              <div className="min-w-0">
                <label className="block text-[#8E8E8E]">
                  TOTAL STORAGE QUOTA (MB — 1024 MB = 1 GB)
                </label>
                <input
                  type="number"
                  min={100}
                  value={quotaMb}
                  onChange={(e) => setQuotaMb(Number(e.target.value))}
                  className="mt-1.5 w-full min-w-0 border border-[#333333] bg-black px-3 py-2 text-sm text-white"
                />
              </div>
            </div>
            <div>
              <label className="block text-[#8E8E8E]">
                ALLOWED EXTENSIONS (COMMA-SEPARATED)
              </label>
              <textarea
                rows={3}
                value={extensionsText}
                onChange={(e) => setExtensionsText(e.target.value)}
                className="mt-1.5 w-full border border-[#333333] bg-black p-3 text-white"
              />
            </div>
            <button
              type="submit"
              className="flex min-h-9 items-center gap-2 bg-white px-5 py-2.5 font-semibold text-black"
            >
              <Save className="h-3.5 w-3.5" />
              SAVE LIMITS
            </button>
          </form>
        </div>
      )}

      {tab === 'access' && (
        <div className="min-w-0 space-y-6 text-xs">
          <div className="grid min-w-0 gap-6 lg:grid-cols-2">
            <form
              onSubmit={handleSaveCodes}
              className="min-w-0 space-y-4 border border-[#262626] bg-[#050505] p-4 sm:p-6"
            >
              <h2 className="font-semibold text-white">ADMINISTRATOR &amp; CONTRIBUTOR CREDENTIALS</h2>
              <p className="text-[#8E8E8E]">
                Codes are hashed with PBKDF2-SHA256 inside the Edge Function and stored strictly in
                server-only tables. Updating a credential immediately invalidates existing sessions
                for that role.
              </p>
              <div>
                <label className="block text-[#8E8E8E]">NEW SHARED CONTRIBUTOR CODE</label>
                <input
                  type="password"
                  value={newContributorCode}
                  onChange={(e) => setNewContributorCode(e.target.value)}
                  placeholder="Leave blank to keep current"
                  className="mt-1.5 w-full min-w-0 border border-[#333333] bg-black px-3 py-2 text-white"
                />
              </div>
              <div>
                <label className="block text-[#8E8E8E]">NEW ADMINISTRATOR PASSWORD</label>
                <input
                  type="password"
                  value={newAdminPassword}
                  onChange={(e) => setNewAdminPassword(e.target.value)}
                  placeholder="Changing password signs out active admin sessions"
                  className="mt-1.5 w-full min-w-0 border border-[#333333] bg-black px-3 py-2 text-white"
                />
              </div>
              <button
                type="submit"
                className="flex min-h-9 items-center gap-2 bg-white px-5 py-2.5 font-semibold text-black"
              >
                <KeyRound className="h-3.5 w-3.5" />
                UPDATE CREDENTIALS
              </button>
            </form>

            <form
              onSubmit={handleSavePermissions}
              className="min-w-0 space-y-4 border border-[#262626] bg-[#050505] p-4 sm:p-6"
            >
              <h2 className="font-semibold text-white">SERVER-ENFORCED UPLOAD &amp; DOWNLOAD PERMISSIONS</h2>
              <p className="text-[#8E8E8E]">
                Enforced directly inside Edge Functions before issuing signed upload or download
                URLs. Administrators always retain full upload and download access.
              </p>
              <div className="space-y-3 border-t border-[#1F1F1F] pt-3">
                <label className="flex items-center justify-between gap-3 border border-[#1F1F1F] bg-black px-3 py-2.5 text-white">
                  <span className="min-w-0 wrap-break-word">MASTER UPLOADS ENABLED</span>
                  <input
                    type="checkbox"
                    checked={uploadsEnabled}
                    onChange={(e) => setUploadsEnabled(e.target.checked)}
                    className="h-4 w-4 shrink-0"
                  />
                </label>
                <label className="flex items-center justify-between gap-3 border border-[#1F1F1F] bg-black px-3 py-2.5 text-white">
                  <span className="min-w-0 wrap-break-word">ALLOW CONTRIBUTOR UPLOADS</span>
                  <input
                    type="checkbox"
                    checked={contributorUploadsEnabled}
                    onChange={(e) => setContributorUploadsEnabled(e.target.checked)}
                    className="h-4 w-4 shrink-0"
                  />
                </label>
                <label className="flex items-center justify-between gap-3 border border-[#1F1F1F] bg-black px-3 py-2.5 text-white">
                  <span className="min-w-0 wrap-break-word">ALLOW PUBLIC DOWNLOADS (PUBLIC FILES)</span>
                  <input
                    type="checkbox"
                    checked={publicDownloadsEnabled}
                    onChange={(e) => setPublicDownloadsEnabled(e.target.checked)}
                    className="h-4 w-4 shrink-0"
                  />
                </label>
                <label className="flex items-center justify-between gap-3 border border-[#1F1F1F] bg-black px-3 py-2.5 text-white">
                  <span className="min-w-0 wrap-break-word">ALLOW CONTRIBUTOR DOWNLOADS</span>
                  <input
                    type="checkbox"
                    checked={contributorDownloadsEnabled}
                    onChange={(e) => setContributorDownloadsEnabled(e.target.checked)}
                    className="h-4 w-4 shrink-0"
                  />
                </label>
              </div>
              <button
                type="submit"
                className="flex min-h-9 items-center gap-2 bg-white px-5 py-2.5 font-semibold text-black"
              >
                <Save className="h-3.5 w-3.5" />
                SAVE PERMISSIONS
              </button>
            </form>
          </div>

          <div className="min-w-0 border border-[#262626] bg-[#050505] p-4 sm:p-5">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <h2 className="font-semibold text-white">WORKSHOP VISIBILITY &amp; ACCESS CODES</h2>
              <span className="text-[11px] text-[#8E8E8E]">
                PROTECTED WITH CODES: {protectedWorkshopIds.length}
              </span>
            </div>

            <div className="md:hidden space-y-2">
              {workshops.map((w) => {
                const hasCode = Boolean(w.has_access_code) || protectedWorkshopIds.includes(w.id);
                const isEditing = editingWsCodeId === w.id;
                return (
                  <div key={w.id} className="space-y-2 border border-[#1F1F1F] bg-black p-3">
                    <div>
                      <p className="font-semibold text-white wrap-break-word">{w.title}</p>
                      <p className="mt-0.5 text-[10px] text-[#737373]">{w.workshop_date}</p>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() => handleToggleWorkshopPublish(w)}
                        className={`min-h-8 border px-2.5 py-1 text-[11px] ${
                          w.is_public
                            ? 'border-[#404040] text-white'
                            : 'border-amber-500/60 text-amber-300'
                        }`}
                      >
                        {w.is_public ? 'PUBLIC' : 'PRIVATE [PROTECTED]'}
                      </button>
                      {w.is_public && hasCode && (
                        <span className="text-[10px] text-[#8E8E8E]">
                          [SET PRIVATE TO ENFORCE CODE]
                        </span>
                      )}
                    </div>
                    {isEditing ? (
                      <div className="flex flex-wrap items-center gap-1.5 pt-1">
                        <input
                          type="password"
                          value={wsCodeInput}
                          onChange={(e) => setWsCodeInput(e.target.value)}
                          placeholder="New code"
                          className="w-full sm:w-36 border border-[#404040] bg-[#050505] px-2.5 py-1.5 text-[11px] text-white"
                        />
                        <button
                          type="button"
                          disabled={!wsCodeInput.trim()}
                          onClick={() => handleSaveInlineWorkshopCode(w.id, false)}
                          className="min-h-8 bg-white px-2.5 py-1 text-[11px] font-semibold text-black disabled:opacity-40"
                        >
                          SAVE
                        </button>
                        {hasCode && (
                          <button
                            type="button"
                            onClick={() => handleSaveInlineWorkshopCode(w.id, true)}
                            className="min-h-8 border border-[#404040] px-2.5 py-1 text-[11px] text-[#A3A3A3] hover:text-white"
                          >
                            REMOVE CODE
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => {
                            setEditingWsCodeId(null);
                            setWsCodeInput('');
                          }}
                          className="min-h-8 px-2 text-[11px] text-[#737373] hover:text-white"
                        >
                          cancel
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => {
                          setEditingWsCodeId(w.id);
                          setWsCodeInput('');
                        }}
                        className="min-h-8 border border-[#333333] px-2.5 py-1 text-[11px] text-[#D4D4D4] hover:border-white hover:text-white"
                      >
                        {hasCode ? '[CODE SET · REPLACE/REMOVE]' : '[SET ACCESS CODE]'}
                      </button>
                    )}
                  </div>
                );
              })}
            </div>

            <div className="hidden md:block overflow-x-auto border border-[#1F1F1F]">
              <table className="w-full text-left">
                <thead className="border-b border-[#262626] bg-black text-[#8E8E8E]">
                  <tr>
                    <th className="px-3 py-2">WORKSHOP</th>
                    <th className="px-3 py-2">STATUS</th>
                    <th className="px-3 py-2">ACCESS CODE</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#1A1A1A]">
                  {workshops.map((w) => {
                    const hasCode = Boolean(w.has_access_code) || protectedWorkshopIds.includes(w.id);
                    const isEditing = editingWsCodeId === w.id;
                    return (
                      <tr key={w.id}>
                        <td className="px-3 py-2 text-white">
                          <span>{w.title}</span>
                          <span className="ml-2 text-[10px] text-[#737373]">{w.workshop_date}</span>
                        </td>
                        <td className="px-3 py-2">
                          <div className="flex flex-wrap items-center gap-2">
                            <button
                              type="button"
                              onClick={() => handleToggleWorkshopPublish(w)}
                              className={`border px-2 py-0.5 text-[11px] ${
                                w.is_public
                                  ? 'border-[#404040] text-white'
                                  : 'border-amber-500/60 text-amber-300'
                              }`}
                            >
                              {w.is_public ? 'PUBLIC' : 'PRIVATE [PROTECTED]'}
                            </button>
                            {w.is_public && hasCode && (
                              <span className="text-[10px] text-[#8E8E8E]">
                                [SET PRIVATE TO ENFORCE CODE]
                              </span>
                            )}
                          </div>
                        </td>
                        <td className="px-3 py-2">
                          {isEditing ? (
                            <div className="flex flex-wrap items-center gap-1.5">
                              <input
                                type="password"
                                value={wsCodeInput}
                                onChange={(e) => setWsCodeInput(e.target.value)}
                                placeholder="New code"
                                className="w-36 border border-[#404040] bg-black px-2 py-1 text-[11px] text-white"
                              />
                              <button
                                type="button"
                                disabled={!wsCodeInput.trim()}
                                onClick={() => handleSaveInlineWorkshopCode(w.id, false)}
                                className="bg-white px-2 py-1 text-[11px] font-semibold text-black disabled:opacity-40"
                              >
                                SAVE
                              </button>
                              {hasCode && (
                                <button
                                  type="button"
                                  onClick={() => handleSaveInlineWorkshopCode(w.id, true)}
                                  className="border border-[#404040] px-2 py-1 text-[11px] text-[#A3A3A3] hover:text-white"
                                >
                                  REMOVE CODE
                                </button>
                              )}
                              <button
                                type="button"
                                onClick={() => {
                                  setEditingWsCodeId(null);
                                  setWsCodeInput('');
                                }}
                                className="px-1.5 text-[11px] text-[#737373] hover:text-white"
                              >
                                cancel
                              </button>
                            </div>
                          ) : (
                            <button
                              type="button"
                              onClick={() => {
                                setEditingWsCodeId(w.id);
                                setWsCodeInput('');
                              }}
                              className="border border-[#333333] px-2 py-0.5 text-[11px] text-[#D4D4D4] hover:border-white hover:text-white"
                            >
                              {hasCode ? '[CODE SET · REPLACE/REMOVE]' : '[SET ACCESS CODE]'}
                            </button>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>

          <div className="min-w-0 border border-[#262626] bg-[#050505] p-4 sm:p-5">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <h2 className="font-semibold text-white">FOLDER VISIBILITY &amp; ACCESS CODES</h2>
              <span className="text-[11px] text-[#8E8E8E] wrap-break-word">
                PROTECTED WITH CODES: {protectedFolderIds.length} (PRIVATE PARENTS PROTECT ALL DESCENDANTS)
              </span>
            </div>

            <div className="md:hidden max-h-96 space-y-2 overflow-y-auto">
              {folders.map((f) => {
                const hasCode = Boolean(f.has_access_code) || protectedFolderIds.includes(f.id);
                const isEditing = editingFolderCodeId === f.id;
                const effectivelyPrivate = isFolderEffectivelyPrivate(f);
                return (
                  <div key={f.id} className="space-y-2 border border-[#1F1F1F] bg-black p-3">
                    <p className="break-all font-semibold text-white">{f.path}</p>
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() => handleToggleFolderVisibility(f.id, !f.is_public)}
                        className={`min-h-8 border px-2.5 py-1 text-[11px] ${
                          f.is_public
                            ? 'border-[#404040] text-white'
                            : 'border-amber-500/60 text-amber-300'
                        }`}
                      >
                        {f.is_public ? 'PUBLIC' : 'PRIVATE [PROTECTED]'}
                      </button>
                      {f.is_public && effectivelyPrivate && (
                        <span className="border border-amber-500/40 px-2 py-0.5 text-[10px] text-amber-300">
                          PROTECTED VIA PARENT
                        </span>
                      )}
                      {f.is_public && !effectivelyPrivate && hasCode && (
                        <span className="text-[10px] text-[#8E8E8E]">
                          [SET PRIVATE TO ENFORCE CODE]
                        </span>
                      )}
                    </div>
                    {isEditing ? (
                      <div className="flex flex-wrap items-center gap-1.5 pt-1">
                        <input
                          type="password"
                          value={folderCodeInput}
                          onChange={(e) => setFolderCodeInput(e.target.value)}
                          placeholder="New code"
                          className="w-full sm:w-36 border border-[#404040] bg-[#050505] px-2.5 py-1.5 text-[11px] text-white"
                        />
                        <button
                          type="button"
                          onClick={() => handleSaveFolderAccessCode(f.id, false)}
                          disabled={!folderCodeInput.trim()}
                          className="min-h-8 bg-white px-2.5 py-1 text-[11px] font-semibold text-black disabled:opacity-40"
                        >
                          SAVE
                        </button>
                        {hasCode && (
                          <button
                            type="button"
                            onClick={() => handleSaveFolderAccessCode(f.id, true)}
                            className="min-h-8 border border-[#404040] px-2.5 py-1 text-[11px] text-[#A3A3A3] hover:text-white"
                          >
                            REMOVE CODE
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => {
                            setEditingFolderCodeId(null);
                            setFolderCodeInput('');
                          }}
                          className="min-h-8 px-2 text-[11px] text-[#737373] hover:text-white"
                        >
                          cancel
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => {
                          setEditingFolderCodeId(f.id);
                          setFolderCodeInput('');
                        }}
                        className="min-h-8 border border-[#333333] px-2.5 py-1 text-[11px] text-[#D4D4D4] hover:border-white hover:text-white"
                      >
                        {hasCode ? '[CODE SET · REPLACE/REMOVE]' : '[SET ACCESS CODE]'}
                      </button>
                    )}
                  </div>
                );
              })}
            </div>

            <div className="hidden md:block max-h-96 overflow-x-auto overflow-y-auto border border-[#1F1F1F]">
              <table className="w-full text-left">
                <thead className="border-b border-[#262626] bg-black text-[#8E8E8E]">
                  <tr>
                    <th className="px-3 py-2">FOLDER PATH</th>
                    <th className="px-3 py-2">VISIBILITY / INHERITANCE</th>
                    <th className="px-3 py-2">ACCESS CODE</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#1A1A1A]">
                  {folders.map((f) => {
                    const hasCode = Boolean(f.has_access_code) || protectedFolderIds.includes(f.id);
                    const isEditing = editingFolderCodeId === f.id;
                    const effectivelyPrivate = isFolderEffectivelyPrivate(f);
                    return (
                      <tr key={f.id}>
                        <td className="px-3 py-2 text-white">{f.path}</td>
                        <td className="px-3 py-2">
                          <div className="flex flex-wrap items-center gap-2">
                            <button
                              type="button"
                              onClick={() => handleToggleFolderVisibility(f.id, !f.is_public)}
                              className={`border px-2 py-0.5 text-[11px] ${
                                f.is_public
                                  ? 'border-[#404040] text-white'
                                  : 'border-amber-500/60 text-amber-300'
                              }`}
                            >
                              {f.is_public ? 'PUBLIC' : 'PRIVATE [PROTECTED]'}
                            </button>
                            {f.is_public && effectivelyPrivate && (
                              <span className="border border-amber-500/40 px-2 py-0.5 text-[10px] text-amber-300">
                                PROTECTED VIA PARENT
                              </span>
                            )}
                            {f.is_public && !effectivelyPrivate && hasCode && (
                              <span className="text-[10px] text-[#8E8E8E]">
                                [SET PRIVATE TO ENFORCE CODE]
                              </span>
                            )}
                          </div>
                        </td>
                        <td className="px-3 py-2">
                          {isEditing ? (
                            <div className="flex flex-wrap items-center gap-1.5">
                              <input
                                type="password"
                                value={folderCodeInput}
                                onChange={(e) => setFolderCodeInput(e.target.value)}
                                placeholder="New code"
                                className="w-36 border border-[#404040] bg-black px-2 py-1 text-[11px] text-white"
                              />
                              <button
                                type="button"
                                onClick={() => handleSaveFolderAccessCode(f.id, false)}
                                disabled={!folderCodeInput.trim()}
                                className="bg-white px-2 py-1 text-[11px] font-semibold text-black disabled:opacity-40"
                              >
                                SAVE
                              </button>
                              {hasCode && (
                                <button
                                  type="button"
                                  onClick={() => handleSaveFolderAccessCode(f.id, true)}
                                  className="border border-[#404040] px-2 py-1 text-[11px] text-[#A3A3A3] hover:text-white"
                                >
                                  REMOVE CODE
                                </button>
                              )}
                              <button
                                type="button"
                                onClick={() => {
                                  setEditingFolderCodeId(null);
                                  setFolderCodeInput('');
                                }}
                                className="px-1.5 text-[11px] text-[#737373] hover:text-white"
                              >
                                cancel
                              </button>
                            </div>
                          ) : (
                            <button
                              type="button"
                              onClick={() => {
                                setEditingFolderCodeId(f.id);
                                setFolderCodeInput('');
                              }}
                              className="border border-[#333333] px-2 py-0.5 text-[11px] text-[#D4D4D4] hover:border-white hover:text-white"
                            >
                              {hasCode ? '[CODE SET · REPLACE/REMOVE]' : '[SET ACCESS CODE]'}
                            </button>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {tab === 'diagnostics' && <SystemDiagnosticsPanel />}
    </div>
  );
}
