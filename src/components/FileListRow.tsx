import {
  ExternalLink,
  FileCode2,
  Film,
  Image as ImageIcon,
  ImagePlus,
  Maximize2,
  Music,
  Play,
  Trash2,
  X,
} from 'lucide-react';
import React, { useRef, useState } from 'react';
import {
  fileHasPreviewMedia,
  filePreviewIsVideo,
  formatBytes,
  formatDateShort,
  getExtensionCategory,
  getExternalUrlHost,
  sanitizeExternalUrl,
} from '../lib/formatters';
import { usePlatformData } from '../lib/platformDataContext';
import { useSignedPreviewUrl } from '../lib/useSignedPreviewUrl';
import { ArchiveFile } from '../types/platform';
import { useConfirm } from './ConfirmDialogContext';
import { FullscreenPreviewModal } from './FullscreenPreviewModal';

interface FileListRowProps {
  file: ArchiveFile;
  isAdmin: boolean;
  mobileCard?: boolean;
  onDownload: (file: ArchiveFile) => void;
  onCopyShareLink: (file: ArchiveFile) => void;
  onDelete: (file: ArchiveFile) => void;
  onUploadPreview: (file: ArchiveFile, previewFile: File) => Promise<void>;
  onRemovePreview: (file: ArchiveFile) => Promise<void>;
}

function renderExtensionIcon(ext: string, isExternalOnly = false) {
  if (isExternalOnly || ext.toLowerCase() === '.link') {
    return <ExternalLink className="h-3.5 w-3.5 text-white" />;
  }
  const cat = getExtensionCategory(ext);
  if (cat === 'IMAGE') return <ImageIcon className="h-3.5 w-3.5 text-[#8E8E8E]" />;
  if (cat === 'VIDEO') return <Film className="h-3.5 w-3.5 text-[#8E8E8E]" />;
  if (cat === 'AUDIO') return <Music className="h-3.5 w-3.5 text-[#8E8E8E]" />;
  return <FileCode2 className="h-3.5 w-3.5 text-white" />;
}

export function FileListRow({
  file,
  isAdmin,
  mobileCard = false,
  onDownload,
  onCopyShareLink,
  onDelete,
  onUploadPreview,
  onRemovePreview,
}: FileListRowProps) {
  const { configured } = usePlatformData();
  const confirmAction = useConfirm();
  const previewInputRef = useRef<HTMLInputElement | null>(null);
  const [fullscreenOpen, setFullscreenOpen] = useState(false);
  const [busyPreview, setBusyPreview] = useState(false);

  const hasStoredFile = Boolean(file.storage_path);
  const safeExternalUrl = sanitizeExternalUrl(file.external_url);
  const externalHost = getExternalUrlHost(file.external_url);
  const hasPreview = fileHasPreviewMedia(file);
  const isVideo = filePreviewIsVideo(file);
  const displayName = !hasStoredFile ? file.title || file.file_name : file.file_name;

  const { previewUrl, loading, ensureFreshUrl, handleMediaError } = useSignedPreviewUrl(
    file,
    hasPreview,
    configured,
  );

  const handleOpenFullscreen = async () => {
    await ensureFreshUrl();
    setFullscreenOpen(true);
  };

  const handlePreviewFilePick = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const picked = e.target.files?.[0];
    e.target.value = '';
    if (!picked) return;
    setBusyPreview(true);
    try {
      await onUploadPreview(file, picked);
    } finally {
      setBusyPreview(false);
    }
  };

  const handleRemovePreviewClick = async () => {
    const confirmed = await confirmAction({
      title: 'OPX_STORAGE://REMOVE_PREVIEW',
      message: `Remove attached preview media for "${file.file_name}" from cloud storage?`,
      confirmLabel: 'REMOVE PREVIEW',
    });
    if (!confirmed) return;
    setBusyPreview(true);
    try {
      await onRemovePreview(file);
    } finally {
      setBusyPreview(false);
    }
  };

  const previewThumb = hasPreview ? (
    <button
      type="button"
      onClick={handleOpenFullscreen}
      title="Open fullscreen preview"
      aria-label={`Open preview for ${file.file_name}`}
      className="relative flex h-10 w-14 shrink-0 items-center justify-center overflow-hidden border border-[#333333] bg-black hover:border-white sm:h-9 sm:w-12"
    >
      {previewUrl && isVideo ? (
        <>
          <video
            src={previewUrl}
            muted
            playsInline
            preload="metadata"
            onError={handleMediaError}
            className="h-full w-full object-cover"
          />
          <span className="pointer-events-none absolute inset-0 flex items-center justify-center bg-black/35">
            <Play className="h-3 w-3 text-white" />
          </span>
        </>
      ) : previewUrl ? (
        <img
          src={previewUrl}
          alt={file.title || file.file_name}
          loading="lazy"
          referrerPolicy="no-referrer"
          onError={handleMediaError}
          className="h-full w-full object-cover"
        />
      ) : (
        <span className="text-[9px] text-[#737373]">{loading ? '...' : 'PRV'}</span>
      )}
    </button>
  ) : (
    <span className="flex h-10 w-14 shrink-0 items-center justify-center border border-[#1F1F1F] bg-[#050505] sm:h-9 sm:w-12">
      {renderExtensionIcon(file.extension, !hasStoredFile)}
    </span>
  );

  const actionControls = (
    <div className="flex flex-wrap items-center justify-end gap-2">
      {hasPreview && (
        <button
          type="button"
          onClick={handleOpenFullscreen}
          title="Fullscreen preview"
          aria-label={`Fullscreen preview for ${file.file_name}`}
          className="min-h-8 border border-[#333333] p-1.5 text-[#D4D4D4] hover:border-white hover:text-white"
        >
          <Maximize2 className="h-3.5 w-3.5" />
        </button>
      )}

      {isAdmin && (
        <>
          <input
            ref={previewInputRef}
            type="file"
            accept="video/mp4,video/webm,image/gif,image/png,image/jpeg,image/webp"
            onChange={handlePreviewFilePick}
            className="hidden"
          />
          <button
            type="button"
            disabled={busyPreview}
            onClick={() => previewInputRef.current?.click()}
            title={file.preview_storage_path ? 'Replace preview media' : 'Attach preview media'}
            aria-label={
              file.preview_storage_path
                ? `Replace preview for ${file.file_name}`
                : `Attach preview for ${file.file_name}`
            }
            className="min-h-8 border border-[#333333] p-1.5 text-[#A3A3A3] hover:border-white hover:text-white disabled:opacity-40"
          >
            <ImagePlus className="h-3.5 w-3.5" />
          </button>
          {file.preview_storage_path && (
            <button
              type="button"
              disabled={busyPreview}
              onClick={handleRemovePreviewClick}
              title="Remove attached preview media"
              aria-label={`Remove preview for ${file.file_name}`}
              className="min-h-8 border border-[#333333] p-1.5 text-[#737373] hover:border-white hover:text-white disabled:opacity-40"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          )}
        </>
      )}

      <button
        type="button"
        onClick={() => onCopyShareLink(file)}
        title="Copy shareable link"
        aria-label={`Copy shareable link for ${displayName}`}
        className="min-h-8 px-1 text-[#8E8E8E] underline decoration-[#404040] hover:text-white"
      >
        [link]
      </button>
      {safeExternalUrl && (
        <a
          href={safeExternalUrl}
          target="_blank"
          rel="noopener noreferrer"
          title={`Open external link (${externalHost || safeExternalUrl})`}
          className="inline-flex min-h-8 items-center gap-1 whitespace-nowrap border border-white bg-black px-2.5 py-1 text-white hover:bg-white hover:text-black"
        >
          <ExternalLink className="h-3 w-3 shrink-0" />
          OPEN EXTERNAL LINK
        </a>
      )}
      {hasStoredFile && (
        <button
          type="button"
          onClick={() => onDownload(file)}
          title="Download file"
          aria-label={`Download ${file.file_name}`}
          className="min-h-8 whitespace-nowrap border border-[#404040] px-2.5 py-1 text-white hover:bg-white hover:text-black"
        >
          GET ({file.download_count})
        </button>
      )}
      {isAdmin && (
        <button
          type="button"
          onClick={() => onDelete(file)}
          title="Delete file from storage"
          aria-label={`Delete ${displayName}`}
          className="min-h-8 p-1.5 text-[#737373] hover:text-white"
        >
          <Trash2 className="h-3.5 w-3.5" />
        </button>
      )}
    </div>
  );

  if (mobileCard) {
    return (
      <>
        <div className="min-w-0 space-y-2.5 border border-[#262626] bg-[#050505] p-3 text-xs">
          <div className="flex items-start gap-3">
            {previewThumb}
            <div className="min-w-0 flex-1">
              {hasPreview || hasStoredFile ? (
                <button
                  type="button"
                  onClick={() => (hasPreview ? handleOpenFullscreen() : onDownload(file))}
                  className="block max-w-full break-all text-left font-medium text-white underline decoration-[#404040] hover:decoration-white"
                >
                  {displayName}
                </button>
              ) : safeExternalUrl ? (
                <a
                  href={safeExternalUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="block max-w-full wrap-break-word text-left font-medium text-white underline decoration-[#404040] hover:decoration-white"
                >
                  {displayName}
                </a>
              ) : (
                <span className="block max-w-full wrap-break-word font-medium text-white">
                  {displayName}
                </span>
              )}
              <p className="mt-1 text-[11px] text-[#8E8E8E]">
                {hasStoredFile ? file.extension.toUpperCase() : 'LINK'} ·{' '}
                {hasStoredFile ? formatBytes(file.size_bytes) : 'EXT (0 B)'} ·{' '}
                {file.contributor_name || '—'} · {formatDateShort(file.created_at)}
              </p>
              {externalHost && (
                <p className="mt-0.5 truncate text-[10px] text-[#A3A3A3]">
                  EXTERNAL: {externalHost}
                </p>
              )}
              {file.description && (
                <p className="mt-1 line-clamp-2 text-[11px] text-[#737373]">{file.description}</p>
              )}
            </div>
          </div>
          <div className="flex items-center justify-end border-t border-[#1A1A1A] pt-2">
            {actionControls}
          </div>
        </div>

        {fullscreenOpen && (
          <FullscreenPreviewModal
            file={file}
            previewUrl={previewUrl}
            loading={loading}
            onRefreshUrl={() => {
              ensureFreshUrl();
            }}
            onMediaError={handleMediaError}
            onDownload={onDownload}
            onClose={() => setFullscreenOpen(false)}
          />
        )}
      </>
    );
  }

  return (
    <>
      <tr className="hover:bg-[#121212]">
        <td className="px-3 py-2">
          <div className="flex items-center gap-2.5">
            {previewThumb}

            <div className="min-w-0">
              {hasPreview || hasStoredFile ? (
                <button
                  type="button"
                  onClick={() => (hasPreview ? handleOpenFullscreen() : onDownload(file))}
                  className="text-left text-white underline decoration-[#404040] hover:decoration-white"
                >
                  {displayName}
                </button>
              ) : safeExternalUrl ? (
                <a
                  href={safeExternalUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-left text-white underline decoration-[#404040] hover:decoration-white"
                >
                  {displayName}
                </a>
              ) : (
                <span className="text-white">{displayName}</span>
              )}
              {externalHost && (
                <p className="text-[10px] text-[#A3A3A3]">EXTERNAL // {externalHost}</p>
              )}
              {file.description && (
                <p className="line-clamp-1 text-[11px] text-[#737373]">{file.description}</p>
              )}
            </div>
          </div>
        </td>
        <td className="px-3 py-2 text-[#8E8E8E]">
          {hasStoredFile ? file.extension.toUpperCase() : 'LINK'}
        </td>
        <td className="px-3 py-2 text-[#D4D4D4]">
          {hasStoredFile ? formatBytes(file.size_bytes) : 'EXT (0 B)'}
        </td>
        <td className="px-3 py-2 text-[#8E8E8E]">{file.contributor_name || '—'}</td>
        <td className="px-3 py-2 text-[#8E8E8E]">{formatDateShort(file.created_at)}</td>
        <td className="px-3 py-2">{actionControls}</td>
      </tr>

      {fullscreenOpen && (
        <FullscreenPreviewModal
          file={file}
          previewUrl={previewUrl}
          loading={loading}
          onRefreshUrl={() => {
            ensureFreshUrl();
          }}
          onMediaError={handleMediaError}
          onDownload={onDownload}
          onClose={() => setFullscreenOpen(false)}
        />
      )}
    </>
  );
}
