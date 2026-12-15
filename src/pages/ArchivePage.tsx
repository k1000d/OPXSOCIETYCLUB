import { Upload } from 'lucide-react';
import { useState } from 'react';
import { useConfirm } from '../components/ConfirmDialogContext';
import { FileExplorer } from '../components/FileExplorer';
import { StorageMonitor } from '../components/StorageMonitor';
import { TouchDesignerViewer } from '../components/TouchDesignerViewer';
import { usePlatformData } from '../lib/platformDataContext';
import { useCollectiveSession } from '../lib/sessionContext';
import { deleteFileFromVault, storageProvider } from '../lib/storageProvider';
import { ArchiveFile } from '../types/platform';

interface ArchivePageProps {
  onOpenUpload: (folderId: string) => void;
  onOpenAccess: () => void;
}

export function ArchivePage({
  onOpenUpload,
  onOpenAccess,
}: ArchivePageProps) {
  const { configured, settings, files, folders, refreshAll, refreshStorageStats } =
    usePlatformData();
  const { token, session } = useCollectiveSession();
  const confirmAction = useConfirm();
  const [tab, setTab] = useState<'explorer' | 'touchdesigner'>('explorer');
  const [activePreviewId, setActivePreviewId] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  const isAdmin = session.role === 'admin' && Boolean(token);
  const tdFiles = files.filter((f) => f.extension === '.toe' || f.extension === '.tox');

  const handleDownload = async (file: ArchiveFile) => {
    if (!configured) return;
    setActionError(null);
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
        refreshAll();
      }
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Download failed');
    }
  };

  const handleDeleteFile = async (file: ArchiveFile) => {
    setActionError(null);
    if (!token || !isAdmin) {
      setActionError('Administrator session required to delete files.');
      return;
    }
    const confirmed = await confirmAction({
      title: 'OPX_STORAGE://DELETE_FILE',
      message: `Permanently delete "${file.file_name}"${file.preview_storage_path ? ' and its preview media' : ''} from cloud storage and database?`,
      confirmLabel: 'DELETE FILE',
    });
    if (!confirmed) return;
    try {
      await deleteFileFromVault(file.id, token);
      await Promise.all([refreshAll(), refreshStorageStats()]);
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Delete failed');
    }
  };

  const handleUploadPreview = async (file: ArchiveFile, previewFile: File) => {
    if (!token || !isAdmin) return;
    setActionError(null);
    try {
      await storageProvider.uploadPreviewForFile(file.id, previewFile, token);
      await refreshAll();
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Preview upload failed');
    }
  };

  const handleRemovePreview = async (file: ArchiveFile) => {
    if (!token || !isAdmin) return;
    setActionError(null);
    try {
      await storageProvider.removePreviewForFile(file.id, token);
      await refreshAll();
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Preview removal failed');
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-[#262626] pb-5">
        <div className="min-w-0">
          <p className="font-mono-tech text-[11px] text-[#8E8E8E]">
            TD.BIO + OPX SOCIETY CLUB://ARCHIVE
          </p>
          <h1 className="mt-1 font-display text-3xl font-bold text-white sm:text-4xl">Archive</h1>
        </div>

        <div className="flex w-full flex-wrap items-center gap-2 font-mono-tech text-xs sm:w-auto sm:gap-3">
          <div className="flex flex-wrap border border-[#333333] bg-black p-0.5">
            <button
              type="button"
              onClick={() => setTab('explorer')}
              className={`min-h-8 px-2.5 py-1.5 transition-colors sm:px-3 ${
                tab === 'explorer' ? 'bg-white text-black font-semibold' : 'text-[#8E8E8E] hover:text-white'
              }`}
            >
              [OS_EXPLORER]
            </button>
            <button
              type="button"
              onClick={() => setTab('touchdesigner')}
              className={`min-h-8 px-2.5 py-1.5 transition-colors sm:px-3 ${
                tab === 'touchdesigner'
                  ? 'bg-white text-black font-semibold'
                  : 'text-[#8E8E8E] hover:text-white'
              }`}
            >
              [TOUCHDESIGNER ({tdFiles.length})]
            </button>
          </div>

          <button
            type="button"
            onClick={() => {
              if (!settings.uploads_enabled) {
                setActionError('Uploads are currently disabled by administrator.');
                return;
              }
              if (session.role === 'contributor' && !settings.contributor_uploads_enabled) {
                setActionError('Contributor uploads are currently restricted to administrators.');
                return;
              }
              if (session.role === 'contributor' || session.role === 'admin') {
                onOpenUpload(folders[0]?.id || '');
              } else {
                onOpenAccess();
              }
            }}
            className="flex min-h-9 items-center gap-2 bg-white px-4 py-2 font-semibold text-black hover:bg-[#D4D4D4]"
          >
            <Upload className="h-3.5 w-3.5" />
            UPLOAD FILES
          </button>
        </div>
      </div>

      <StorageMonitor compact />

      {actionError && (
        <div className="border border-red-500/60 bg-red-500/10 px-4 py-2 font-mono-tech text-xs text-red-400">
          ERROR: {actionError}
        </div>
      )}

      {tab === 'explorer' ? (
        <FileExplorer onOpenUpload={onOpenUpload} onOpenAccess={onOpenAccess} />
      ) : (
        <div className="space-y-4 font-mono-tech text-xs">
          <div className="border border-[#262626] bg-[#080808] p-4 text-[#A3A3A3]">
            TouchDesigner Project Viewer renders attached visual output previews (MP4/WebM/GIF/Image).
            Original .toe / .tox patches download intact for local TouchDesigner execution.
          </div>

          {tdFiles.length === 0 ? (
            <div className="border border-[#262626] bg-[#050505] p-8 text-center text-[#737373]">
              {configured
                ? '> No .toe or .tox patches uploaded yet.'
                : '> Connect Supabase Storage to upload .toe / .tox networks with video previews.'}
            </div>
          ) : (
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {tdFiles.map((file) => (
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
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
