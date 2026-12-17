import {
  Copy,
  Download,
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
import React, { useEffect, useRef, useState } from 'react';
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

interface ArchiveFileGridCardProps {
  file: ArchiveFile;
  activePreviewId: string | null;
  onActivatePreview: (id: string | null) => void;
  onDownload: (file: ArchiveFile) => void;
  onCopyShareLink: (file: ArchiveFile) => void;
  isAdmin: boolean;
  onDelete: (file: ArchiveFile) => void;
  onUploadPreview?: (file: ArchiveFile, previewFile: File) => Promise<void>;
  onRemovePreview?: (file: ArchiveFile) => Promise<void>;
}

function renderFallbackExtensionIcon(ext: string, isExternalOnly = false) {
  if (isExternalOnly || ext.toLowerCase() === '.link') {
    return <ExternalLink className="h-4 w-4 text-white" />;
  }
  const cat = getExtensionCategory(ext);
  if (cat === 'IMAGE') return <ImageIcon className="h-4 w-4 text-[#8E8E8E]" />;
  if (cat === 'VIDEO') return <Film className="h-4 w-4 text-[#8E8E8E]" />;
  if (cat === 'AUDIO') return <Music className="h-4 w-4 text-[#8E8E8E]" />;
  return <FileCode2 className="h-4 w-4 text-white" />;
}

export function ArchiveFileGridCard({
  file,
  activePreviewId,
  onActivatePreview,
  onDownload,
  onCopyShareLink,
  isAdmin,
  onDelete,
  onUploadPreview,
  onRemovePreview,
}: ArchiveFileGridCardProps) {
  const { configured } = usePlatformData();
  const confirmAction = useConfirm();
  const cardRef = useRef<HTMLDivElement | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const previewInputRef = useRef<HTMLInputElement | null>(null);

  const [inView, setInView] = useState(false);
  const [fullscreenOpen, setFullscreenOpen] = useState(false);
  const [busyPreview, setBusyPreview] = useState(false);

  const hasStoredFile = Boolean(file.storage_path);
  const safeExternalUrl = sanitizeExternalUrl(file.external_url);
  const externalHost = getExternalUrlHost(file.external_url);
  const hasPreview = fileHasPreviewMedia(file);
  const isVideo = filePreviewIsVideo(file);

  useEffect(() => {
    const el = cardRef.current;
    if (!el || !hasPreview) return;
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0]?.isIntersecting) {
          setInView(true);
          observer.disconnect();
        }
      },
      { rootMargin: '140px' },
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, [hasPreview]);

  const { previewUrl, loading, ensureFreshUrl, handleMediaError } = useSignedPreviewUrl(
    file,
    inView && hasPreview,
    configured,
  );

  useEffect(() => {
    const vid = videoRef.current;
    if (!vid) return;
    if (activePreviewId === file.id) {
      vid.play().catch(() => {});
    } else {
      vid.pause();
      if (vid.currentTime > 0) vid.currentTime = 0;
    }
  }, [activePreviewId, file.id]);

  const handleOpenFullscreen = async () => {
    await ensureFreshUrl();
    setFullscreenOpen(true);
  };

  const handlePreviewFilePick = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const picked = e.target.files?.[0];
    e.target.value = '';
    if (!picked || !onUploadPreview) return;
    setBusyPreview(true);
    try {
      await onUploadPreview(file, picked);
    } finally {
      setBusyPreview(false);
    }
  };

  const handleRemovePreviewClick = async () => {
    if (!onRemovePreview) return;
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

  return (
    <>
      <div
        ref={cardRef}
        className="flex min-w-0 flex-col justify-between border border-[#262626] bg-[#080808] transition-colors hover:border-white"
      >
        {hasPreview && (
          <div
            className="relative aspect-4/3 w-full overflow-hidden border-b border-[#262626] bg-black"
            onMouseEnter={() => {
              if (isVideo && previewUrl) onActivatePreview(file.id);
            }}
            onMouseLeave={() => {
              if (isVideo && activePreviewId === file.id) onActivatePreview(null);
            }}
          >
            {previewUrl && isVideo ? (
              <>
                <video
                  ref={videoRef}
                  src={previewUrl}
                  muted
                  loop
                  playsInline
                  preload="metadata"
                  onError={handleMediaError}
                  onClick={handleOpenFullscreen}
                  className="h-full w-full cursor-pointer object-cover"
                />
                {activePreviewId !== file.id && (
                  <div className="pointer-events-none absolute inset-0 flex items-center justify-center bg-black/30">
                    <span className="flex items-center gap-1.5 border border-white/50 bg-black px-2 py-0.5 text-[10px] text-white">
                      <Play className="h-3 w-3" />
                      PREVIEW
                    </span>
                  </div>
                )}
              </>
            ) : previewUrl ? (
              <img
                src={previewUrl}
                alt={file.title || file.file_name}
                loading="lazy"
                referrerPolicy="no-referrer"
                onError={handleMediaError}
                onClick={handleOpenFullscreen}
                className="h-full w-full cursor-pointer object-cover"
              />
            ) : (
              <div className="flex h-full w-full flex-col items-center justify-center gap-2 p-4 text-center">
                {renderFallbackExtensionIcon(file.extension)}
                <span className="text-[10px] text-[#737373]">
                  {loading ? 'Loading signed preview...' : 'Preview unavailable'}
                </span>
              </div>
            )}

            {previewUrl && (
              <button
                type="button"
                onClick={handleOpenFullscreen}
                aria-label={`Fullscreen preview for ${file.file_name}`}
                className="absolute right-2 top-2 border border-[#404040] bg-black p-1.5 text-white transition-colors hover:bg-white hover:text-black"
              >
                <Maximize2 className="h-3.5 w-3.5" />
              </button>
            )}
          </div>
        )}

        <div className="flex flex-1 flex-col justify-between p-4">
          <div>
            <div className="flex items-start justify-between gap-2">
              <div className="flex min-w-0 items-center gap-2">
                {!hasPreview && renderFallbackExtensionIcon(file.extension, !hasStoredFile)}
                <span className="truncate text-xs font-medium text-white">
                  {file.title || file.file_name}
                </span>
              </div>
              <span className="shrink-0 text-[10px] text-[#8E8E8E]">
                {hasStoredFile ? file.extension.toUpperCase() : 'LINK'}
              </span>
            </div>

            <p className="mt-1.5 text-[11px] text-[#737373]">
              {hasStoredFile ? formatBytes(file.size_bytes) : 'EXT (0 B)'} ·{' '}
              {formatDateShort(file.created_at)}
              {file.contributor_name ? ` · ${file.contributor_name}` : ''}
            </p>
            {externalHost && (
              <p className="mt-1 truncate text-[10px] text-[#A3A3A3]">
                EXTERNAL // {externalHost}
              </p>
            )}
            {file.description && (
              <p className="mt-2 line-clamp-2 text-xs text-[#A3A3A3]">{file.description}</p>
            )}
          </div>

          <div className="mt-4 space-y-2 border-t border-[#1F1F1F] pt-3 text-[11px]">
            {isAdmin && (onUploadPreview || onRemovePreview) && (
              <div className="flex flex-wrap items-center justify-between gap-2 text-[10px]">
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
                  className="flex items-center gap-1 border border-[#333333] px-2 py-0.5 text-[#D4D4D4] hover:border-white hover:text-white disabled:opacity-40"
                >
                  <ImagePlus className="h-3 w-3" />
                  {busyPreview
                    ? 'UPLOADING...'
                    : file.preview_storage_path
                      ? 'REPLACE PREVIEW'
                      : 'ADD PREVIEW'}
                </button>
                {file.preview_storage_path && onRemovePreview && (
                  <button
                    type="button"
                    disabled={busyPreview}
                    onClick={handleRemovePreviewClick}
                    className="flex items-center gap-1 text-[#737373] underline decoration-[#333333] hover:text-white disabled:opacity-40"
                  >
                    <X className="h-3 w-3" />
                    REMOVE PREVIEW
                  </button>
                )}
              </div>
            )}

            <div className="flex flex-wrap items-center justify-between gap-2">
              <button
                type="button"
                onClick={() => onCopyShareLink(file)}
                className="flex min-h-8 items-center gap-1 text-[#A3A3A3] underline decoration-[#404040] hover:text-white"
              >
                <Copy className="h-3 w-3" />
                copy link
              </button>
              <div className="flex flex-wrap items-center justify-end gap-2">
                {isAdmin && (
                  <button
                    type="button"
                    onClick={() => onDelete(file)}
                    aria-label={`Delete ${file.file_name}`}
                    title={`Delete ${file.file_name}`}
                    className="min-h-8 p-1.5 text-[#737373] hover:text-white"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                )}
                {safeExternalUrl && (
                  <a
                    href={safeExternalUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="flex min-h-8 items-center gap-1 whitespace-nowrap border border-white bg-black px-2.5 py-1 text-white hover:bg-white hover:text-black"
                  >
                    <ExternalLink className="h-3 w-3 shrink-0" />
                    OPEN EXTERNAL LINK
                  </a>
                )}
                {hasStoredFile && (
                  <button
                    type="button"
                    onClick={() => onDownload(file)}
                    className="flex min-h-8 items-center gap-1 whitespace-nowrap border border-[#404040] px-2.5 py-1 text-white hover:bg-white hover:text-black"
                  >
                    <Download className="h-3 w-3" />
                    GET
                  </button>
                )}
              </div>
            </div>
          </div>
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
