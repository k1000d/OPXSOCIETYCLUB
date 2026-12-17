import { AlertTriangle, CheckCircle2, FileUp, Trash2, Upload, X } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { formatMB, sanitizeExternalUrl } from '../lib/formatters';
import { usePlatformData } from '../lib/platformDataContext';
import { useCollectiveSession } from '../lib/sessionContext';
import { storageProvider } from '../lib/storageProvider';
import { FolderNode } from '../types/platform';

interface FileUploadModalProps {
  open: boolean;
  defaultFolderId: string;
  onClose: () => void;
  onOpenAccess: () => void;
}

interface QueuedItem {
  id: string;
  file: File;
  previewFile: File | null;
  status: 'queued' | 'uploading' | 'done' | 'error';
  progress: number;
  error?: string;
}

export function FileUploadModal({
  open,
  defaultFolderId,
  onClose,
  onOpenAccess,
}: FileUploadModalProps) {
  const { configured, settings, folders, storageStats, refreshAll } = usePlatformData();
  const { token, session } = useCollectiveSession();
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [folderId, setFolderId] = useState(defaultFolderId);
  const [contributorName, setContributorName] = useState('');
  const [projectTitle, setProjectTitle] = useState('');
  const [description, setDescription] = useState('');
  const [externalUrl, setExternalUrl] = useState('');
  const [queue, setQueue] = useState<QueuedItem[]>([]);
  const [isDragging, setIsDragging] = useState(false);
  const [uploadingAll, setUploadingAll] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [submitSuccess, setSubmitSuccess] = useState<string | null>(null);

  useEffect(() => {
    if (open && defaultFolderId) {
      setFolderId(defaultFolderId);
    }
    if (open) {
      setSubmitError(null);
      setSubmitSuccess(null);
    }
  }, [open, defaultFolderId]);

  const effectiveFolderId = folderId || folders[0]?.id || '';

  const totalSelectedBytes = useMemo(
    () =>
      queue.reduce(
        (acc, item) => acc + item.file.size + (item.previewFile ? item.previewFile.size : 0),
        0,
      ),
    [queue],
  );

  const availableBytes = storageStats?.remaining_bytes ?? 0;
  const estimatedRemaining = availableBytes - totalSelectedBytes;
  const quotaExceeded = Boolean(storageStats && estimatedRemaining < 0);
  const storageFull = Boolean(storageStats && storageStats.remaining_bytes <= 0);
  const canUploadSession = session.role === 'contributor' || session.role === 'admin';
  const uploadsBlockedByPolicy =
    !settings.uploads_enabled ||
    (session.role === 'contributor' && !settings.contributor_uploads_enabled);

  const queuedFilesCount = queue.filter((q) => q.status === 'queued').length;
  const hasQueuedFiles = queuedFilesCount > 0;
  const trimmedExternalUrl = externalUrl.trim();
  const hasExternalUrl = trimmedExternalUrl.length > 0;

  if (!open) return null;

  const validateFile = (f: File): string | null => {
    const idx = f.name.lastIndexOf('.');
    const ext = idx >= 0 ? f.name.slice(idx).toLowerCase() : '';
    if (!ext || !settings.allowed_extensions.includes(ext)) {
      return `Extension "${ext || 'none'}" is not permitted`;
    }
    if (f.size > settings.max_file_size_bytes) {
      return `Exceeds max file size (${formatMB(settings.max_file_size_bytes)})`;
    }
    return null;
  };

  const addFiles = (filesList: FileList | null) => {
    if (!filesList) return;
    setSubmitError(null);
    setSubmitSuccess(null);
    const next: QueuedItem[] = [];
    Array.from(filesList).forEach((f) => {
      const validationErr = validateFile(f);
      next.push({
        id: `${f.name}-${f.size}-${Math.random().toString(36).slice(2, 7)}`,
        file: f,
        previewFile: null,
        status: validationErr ? 'error' : 'queued',
        progress: 0,
        error: validationErr ?? undefined,
      });
    });
    setQueue((prev) => [...prev, ...next]);
  };

  const attachPreview = (itemId: string, filesList: FileList | null) => {
    const pFile = filesList?.[0];
    if (!pFile) return;
    setQueue((prev) =>
      prev.map((q) => (q.id === itemId ? { ...q, previewFile: pFile } : q)),
    );
  };

  const startUpload = async () => {
    if (!token || !canUploadSession || !effectiveFolderId) return;
    if (!hasQueuedFiles && !hasExternalUrl) return;
    if (hasQueuedFiles && (quotaExceeded || storageFull)) return;

    setSubmitError(null);
    setSubmitSuccess(null);

    let safeExternalUrl: string | null = null;
    if (hasExternalUrl) {
      safeExternalUrl = sanitizeExternalUrl(trimmedExternalUrl);
      if (!safeExternalUrl) {
        setSubmitError(
          'External link must be a valid http:// or https:// URL (e.g. Google Drive, Dropbox, OneDrive, WeTransfer, GitHub).',
        );
        return;
      }
    }

    setUploadingAll(true);

    try {
      if (!hasQueuedFiles && safeExternalUrl) {
        await storageProvider.createExternalLinkEntry({
          folderId: effectiveFolderId,
          externalUrl: safeExternalUrl,
          title: projectTitle.trim() || undefined,
          description: description.trim(),
          contributorName: contributorName.trim() || undefined,
          sessionToken: token,
        });
        await refreshAll();
        setProjectTitle('');
        setDescription('');
        setExternalUrl('');
        setSubmitSuccess('External link entry saved to archive (0 B storage quota used).');
        return;
      }

      let anyFailed = false;
      for (const item of queue) {
        if (item.status === 'done' || item.status === 'error') continue;
        setQueue((prev) =>
          prev.map((q) => (q.id === item.id ? { ...q, status: 'uploading', progress: 0 } : q)),
        );
        try {
          await storageProvider.uploadFile({
            folderId: effectiveFolderId,
            file: item.file,
            title:
              queuedFilesCount === 1 && projectTitle.trim()
                ? projectTitle.trim()
                : item.file.name,
            description: description.trim(),
            contributorName: contributorName.trim() || undefined,
            externalUrl: safeExternalUrl,
            previewFile: item.previewFile,
            sessionToken: token,
            onProgress: (pct) => {
              setQueue((prev) =>
                prev.map((q) => (q.id === item.id ? { ...q, progress: pct } : q)),
              );
            },
          });
          setQueue((prev) =>
            prev.map((q) => (q.id === item.id ? { ...q, status: 'done', progress: 100 } : q)),
          );
        } catch (err) {
          anyFailed = true;
          setQueue((prev) =>
            prev.map((q) =>
              q.id === item.id
                ? {
                    ...q,
                    status: 'error',
                    error: err instanceof Error ? err.message : 'Upload failed',
                  }
                : q,
            ),
          );
        }
      }

      await refreshAll();
      if (!anyFailed && safeExternalUrl) {
        setExternalUrl('');
      }
    } catch (err) {
      setSubmitError(err instanceof Error ? err.message : 'Submission failed');
    } finally {
      setUploadingAll(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 p-2 font-mono-tech sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="upload-modal-title"
    >
      <div className="flex max-h-[92vh] w-full max-w-2xl flex-col border border-white bg-black">
        <div className="flex items-center justify-between gap-2 border-b border-[#262626] px-4 py-3 sm:px-6 sm:py-3.5">
          <h2 id="upload-modal-title" className="min-w-0 truncate text-xs font-semibold text-white">
            OPX_STORAGE://UPLOAD_DISPATCHER
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close upload dialog"
            className="shrink-0 border border-[#333333] p-1.5 text-[#8E8E8E] hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="flex-1 space-y-4 overflow-y-auto p-4 text-xs sm:space-y-5 sm:p-6">
          {!configured ? (
            <div className="border border-amber-500/40 bg-amber-500/10 p-4 text-amber-200">
              <p className="font-semibold">CONFIGURATION_REQUIRED</p>
              <p className="mt-1 text-amber-200/80">
                Supabase Storage is not connected. Uploads cannot proceed until environment
                variables are configured.
              </p>
            </div>
          ) : !canUploadSession ? (
            <div className="flex flex-wrap items-center justify-between gap-3 border border-[#404040] bg-[#080808] p-4">
              <p className="text-white">
                Contributor code or Administrator session required to upload files.
              </p>
              <button
                type="button"
                onClick={onOpenAccess}
                className="bg-white px-3 py-1.5 font-semibold text-black"
              >
                ENTER CODE
              </button>
            </div>
          ) : uploadsBlockedByPolicy ? (
            <div className="border border-amber-500/40 bg-amber-500/10 p-4 text-amber-200">
              {!settings.uploads_enabled
                ? 'UPLOADS_DISABLED: Administrator has temporarily disabled all uploads.'
                : 'CONTRIBUTOR_UPLOADS_RESTRICTED: Only administrators can currently upload files.'}
            </div>
          ) : null}

          <div className="grid grid-cols-2 gap-3 border border-[#262626] bg-[#050505] p-3 sm:grid-cols-4">
            <div>
              <span className="block text-[10px] text-[#737373]">AVAILABLE</span>
              <span className="text-white">{configured ? formatMB(availableBytes) : '—'}</span>
            </div>
            <div>
              <span className="block text-[10px] text-[#737373]">SELECTED</span>
              <span className="text-white">{formatMB(totalSelectedBytes)}</span>
            </div>
            <div>
              <span className="block text-[10px] text-[#737373]">EST. REMAINING</span>
              <span className={quotaExceeded ? 'text-red-400' : 'text-white'}>
                {configured ? formatMB(Math.max(0, estimatedRemaining)) : '—'}
              </span>
            </div>
            <div>
              <span className="block text-[10px] text-[#737373]">MAX FILE LIMIT</span>
              <span className="text-white">{formatMB(settings.max_file_size_bytes)}</span>
            </div>
          </div>

          {(storageFull || quotaExceeded) && configured && (
            <div className="flex items-center gap-2 border border-red-500/50 bg-red-500/10 p-3 text-red-400">
              <AlertTriangle className="h-4 w-4 shrink-0" />
              <span>
                {storageFull
                  ? 'Collective storage is at maximum capacity for local files. External links can still be submitted without consuming quota.'
                  : 'Selected files exceed remaining storage capacity.'}
              </span>
            </div>
          )}

          {submitError && (
            <div className="border border-red-500/60 bg-red-500/10 p-3 text-red-400 wrap-break-word">
              ERROR: {submitError}
            </div>
          )}

          {submitSuccess && (
            <div className="border border-white bg-white px-3 py-2 font-semibold text-black wrap-break-word">
              &gt; {submitSuccess}
            </div>
          )}

          <div className="grid gap-4 sm:grid-cols-2">
            <div className="min-w-0">
              <label className="block text-[#8E8E8E]">DESTINATION FOLDER</label>
              <select
                value={effectiveFolderId}
                onChange={(e) => setFolderId(e.target.value)}
                className="mt-1.5 w-full max-w-full min-w-0 border border-[#333333] bg-black px-3 py-2 text-white focus:border-white focus:outline-none"
              >
                {folders.map((f: FolderNode) => (
                  <option key={f.id} value={f.id}>
                    {f.path}
                  </option>
                ))}
              </select>
            </div>

            <div className="min-w-0">
              <label className="block text-[#8E8E8E]">CONTRIBUTOR NAME (OPTIONAL)</label>
              <input
                type="text"
                value={contributorName}
                onChange={(e) => setContributorName(e.target.value)}
                placeholder="Artist name or alias"
                className="mt-1.5 w-full border border-[#333333] bg-black px-3 py-2 text-white focus:border-white focus:outline-none"
              />
            </div>

            <div className="min-w-0 sm:col-span-2">
              <label className="block text-[#8E8E8E]">PROJECT TITLE (OPTIONAL)</label>
              <input
                type="text"
                value={projectTitle}
                onChange={(e) => setProjectTitle(e.target.value)}
                placeholder="Used when submitting a single project or external link"
                className="mt-1.5 w-full border border-[#333333] bg-black px-3 py-2 text-white focus:border-white focus:outline-none"
              />
            </div>

            <div className="min-w-0">
              <label className="block text-[#8E8E8E]">DESCRIPTION (OPTIONAL)</label>
              <input
                type="text"
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Notes, build version, dependencies..."
                className="mt-1.5 w-full border border-[#333333] bg-black px-3 py-2 text-white focus:border-white focus:outline-none"
              />
            </div>

            <div className="min-w-0">
              <label className="block text-[#8E8E8E]">EXTERNAL LINK (OPTIONAL)</label>
              <input
                type="url"
                value={externalUrl}
                onChange={(e) => {
                  setExternalUrl(e.target.value);
                  if (submitError) setSubmitError(null);
                  if (submitSuccess) setSubmitSuccess(null);
                }}
                placeholder="https://drive.google.com/... (Drive, Dropbox, GitHub...)"
                className="mt-1.5 w-full border border-[#333333] bg-black px-3 py-2 text-white focus:border-white focus:outline-none"
              />
            </div>
          </div>

          <div
            onDragOver={(e) => {
              e.preventDefault();
              setIsDragging(true);
            }}
            onDragLeave={() => setIsDragging(false)}
            onDrop={(e) => {
              e.preventDefault();
              setIsDragging(false);
              addFiles(e.dataTransfer.files);
            }}
            className={`border border-dashed p-6 text-center transition-colors ${
              isDragging ? 'border-white bg-[#121212]' : 'border-[#404040] bg-[#050505]'
            }`}
          >
            <Upload className="mx-auto h-5 w-5 text-[#8E8E8E]" aria-hidden="true" />
            <p className="mt-2 text-white">DRAG &amp; DROP FILES OR SELECT FROM DEVICE</p>
            <p className="mt-1 wrap-break-word text-[11px] text-[#737373]">
              ACCEPTED: {settings.allowed_extensions.join(' ')}
            </p>
            <input
              ref={fileInputRef}
              type="file"
              multiple
              onChange={(e) => addFiles(e.target.files)}
              className="hidden"
            />
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="mt-4 min-h-9 border border-[#404040] bg-black px-4 py-1.5 text-white hover:bg-white hover:text-black"
            >
              BROWSE FILES
            </button>
          </div>

          {queue.length > 0 && (
            <div className="space-y-2">
              <p className="text-[#8E8E8E]">QUEUE ({queue.length})</p>
              {queue.map((item) => {
                const isProjectMediaCapable = !/\.(png|jpg|jpeg|webp|gif|mp4|webm)$/i.test(
                  item.file.name,
                );
                return (
                  <div key={item.id} className="min-w-0 border border-[#262626] bg-[#080808] p-3">
                    <div className="flex items-center justify-between gap-2">
                      <span className="min-w-0 flex-1 truncate text-white">{item.file.name}</span>
                      <div className="flex items-center gap-3 shrink-0">
                        <span className="text-[#8E8E8E]">{formatMB(item.file.size)}</span>
                        {item.status === 'done' && (
                          <CheckCircle2 className="h-4 w-4 text-white" />
                        )}
                        {item.status !== 'uploading' && (
                          <button
                            type="button"
                            onClick={() =>
                              setQueue((prev) => prev.filter((q) => q.id !== item.id))
                            }
                            aria-label={`Remove ${item.file.name}`}
                            className="p-1 text-[#737373] hover:text-white"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        )}
                      </div>
                    </div>

                    {isProjectMediaCapable && item.status === 'queued' && (
                      <div className="mt-2 flex flex-wrap items-center justify-between gap-2 border-t border-[#1F1F1F] pt-2 text-[11px] text-[#8E8E8E]">
                        <span className="min-w-0 break-all">
                          PREVIEW MEDIA (MP4/WEBM/GIF/IMG):{' '}
                          {item.previewFile ? item.previewFile.name : 'NONE'}
                        </span>
                        <label className="cursor-pointer border border-[#404040] px-2.5 py-1 text-white hover:bg-white hover:text-black shrink-0">
                          ATTACH PREVIEW
                          <input
                            type="file"
                            accept="video/mp4,video/webm,image/gif,image/png,image/jpeg,image/webp"
                            onChange={(e) => attachPreview(item.id, e.target.files)}
                            className="hidden"
                          />
                        </label>
                      </div>
                    )}

                    {item.status === 'uploading' && (
                      <div className="mt-2">
                        <div className="h-1.5 w-full bg-[#1F1F1F]">
                          <div
                            className="h-full bg-white transition-all"
                            style={{ width: `${item.progress}%` }}
                          />
                        </div>
                        <span className="mt-1 block text-[10px] text-white">
                          UPLOADING... {item.progress}%
                        </span>
                      </div>
                    )}

                    {item.error && <p className="mt-1.5 text-[11px] text-red-400">{item.error}</p>}
                  </div>
                );
              })}
            </div>
          )}
        </div>

        <div className="flex flex-wrap items-center justify-end gap-2 border-t border-[#262626] px-4 py-3 sm:gap-3 sm:px-6 sm:py-3.5 text-xs">
          <button
            type="button"
            onClick={onClose}
            className="min-h-9 border border-[#333333] px-4 py-1.5 text-[#8E8E8E] hover:text-white"
          >
            CLOSE
          </button>
          <button
            type="button"
            disabled={
              uploadingAll ||
              !configured ||
              !canUploadSession ||
              uploadsBlockedByPolicy ||
              (!hasQueuedFiles && !hasExternalUrl) ||
              (hasQueuedFiles && (quotaExceeded || storageFull))
            }
            onClick={startUpload}
            className="flex min-h-9 items-center gap-2 bg-white px-4 py-1.5 font-semibold text-black disabled:opacity-40"
          >
            <FileUp className="h-3.5 w-3.5" />
            {uploadingAll ? 'UPLOADING...' : 'START UPLOAD'}
          </button>
        </div>
      </div>
    </div>
  );
}
