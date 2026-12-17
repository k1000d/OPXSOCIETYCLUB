import { Download, ExternalLink, ImagePlus, Maximize2, Play, Trash2, X } from 'lucide-react';
import React, { useEffect, useRef, useState } from 'react';
import {
  filePreviewIsVideo,
  formatBytes,
  formatDateShort,
  sanitizeExternalUrl,
} from '../lib/formatters';
import { usePlatformData } from '../lib/platformDataContext';
import { useSignedPreviewUrl } from '../lib/useSignedPreviewUrl';
import { ArchiveFile } from '../types/platform';
import { useConfirm } from './ConfirmDialogContext';
import { FullscreenPreviewModal } from './FullscreenPreviewModal';

interface TouchDesignerViewerProps {
  file: ArchiveFile;
  activePreviewId: string | null;
  onActivatePreview: (id: string | null) => void;
  onDownload: (file: ArchiveFile) => void;
  isAdmin?: boolean;
  onDelete?: (file: ArchiveFile) => void;
  onUploadPreview?: (file: ArchiveFile, previewFile: File) => Promise<void>;
  onRemovePreview?: (file: ArchiveFile) => Promise<void>;
}

export function TouchDesignerViewer({
  file,
  activePreviewId,
  onActivatePreview,
  onDownload,
  isAdmin = false,
  onDelete,
  onUploadPreview,
  onRemovePreview,
}: TouchDesignerViewerProps) {
  const { configured } = usePlatformData();
  const confirmAction = useConfirm();
  const containerRef = useRef<HTMLDivElement | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const previewInputRef = useRef<HTMLInputElement | null>(null);

  const [inView, setInView] = useState(false);
  const [fullscreenOpen, setFullscreenOpen] = useState(false);
  const [busyPreview, setBusyPreview] = useState(false);

  const isVideo = filePreviewIsVideo(file);
  const safeExternalUrl = sanitizeExternalUrl(file.external_url);

  useEffect(() => {
    const el = containerRef.current;
    if (!el || !file.preview_storage_path) return;
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0]?.isIntersecting) {
          setInView(true);
          observer.disconnect();
        }
      },
      { rootMargin: '120px' },
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, [file.preview_storage_path]);

  const { previewUrl, loading, ensureFreshUrl, handleMediaError } = useSignedPreviewUrl(
    file,
    inView && Boolean(file.preview_storage_path),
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
      message: `Remove attached preview media for "${file.title}" from cloud storage?`,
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
      <article
        ref={containerRef}
        className="flex min-w-0 flex-col border border-[#262626] bg-[#080808] font-mono-tech transition-colors hover:border-white"
      >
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
                <div className="pointer-events-none absolute inset-0 flex items-center justify-center bg-black/35">
                  <span className="flex items-center gap-1.5 border border-white/50 bg-black px-2.5 py-1 text-[11px] text-white">
                    <Play className="h-3 w-3" />
                    HOVER PLAY
                  </span>
                </div>
              )}
            </>
          ) : previewUrl ? (
            <img
              src={previewUrl}
              alt={`${file.title} visual output preview`}
              loading="lazy"
              referrerPolicy="no-referrer"
              onError={handleMediaError}
              onClick={handleOpenFullscreen}
              className="h-full w-full cursor-pointer object-cover"
            />
          ) : (
            <div className="flex h-full w-full flex-col items-center justify-center p-3 text-center sm:p-4">
              <pre className="max-w-full overflow-x-auto text-[10px] leading-tight text-[#737373] sm:text-[11px]" aria-hidden="true">
{`┌─────┐   ┌─────┐   ┌─────┐
│ TOP ├───┤ SOP ├───┤ OUT │
└─────┘   └─────┘   └─────┘`}
              </pre>
              <span className="mt-3 text-[11px] text-white">
                {file.extension.toUpperCase()} PATCH BINARY
              </span>
              <span className="mt-1 text-[10px] text-[#737373]">
                {file.preview_storage_path
                  ? loading
                    ? 'Loading preview...'
                    : 'Preview unavailable'
                  : 'No preview media attached'}
              </span>
            </div>
          )}

          {previewUrl && (
            <button
              type="button"
              onClick={handleOpenFullscreen}
              aria-label={`Fullscreen preview for ${file.title}`}
              className="absolute right-2 top-2 border border-[#404040] bg-black p-1.5 text-white transition-colors hover:bg-white hover:text-black"
            >
              <Maximize2 className="h-3.5 w-3.5" />
            </button>
          )}
        </div>

        <div className="flex flex-1 flex-col justify-between p-4">
          <div>
            <div className="flex items-start justify-between gap-2">
              <h3 className="line-clamp-1 text-sm font-semibold text-white">{file.title}</h3>
              <span className="shrink-0 text-[11px] text-[#A3A3A3]">
                {file.extension.toUpperCase()}
              </span>
            </div>

            <div className="mt-1 flex flex-wrap items-center gap-2 text-[11px] text-[#737373]">
              <span>{file.contributor_name || 'anonymous'}</span>
              <span aria-hidden="true">/</span>
              <span>{formatBytes(file.size_bytes)}</span>
              <span aria-hidden="true">/</span>
              <span>{formatDateShort(file.created_at)}</span>
            </div>

            {file.description && (
              <p className="mt-2 line-clamp-2 text-xs leading-relaxed text-[#A3A3A3]">
                {file.description}
              </p>
            )}
          </div>

          <div className="mt-4 space-y-2 border-t border-[#1F1F1F] pt-3">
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
                    ? 'SAVING PREVIEW...'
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
              <span className="text-[11px] text-[#737373]">{file.download_count} GETs</span>
              <div className="flex flex-wrap items-center gap-2">
                {isAdmin && onDelete && (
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
                    className="flex min-h-8 shrink-0 items-center gap-1.5 whitespace-nowrap border border-white bg-black px-2.5 py-1 text-xs text-white transition-colors hover:bg-white hover:text-black"
                  >
                    <ExternalLink className="h-3.5 w-3.5" />
                    OPEN EXTERNAL LINK
                  </a>
                )}
                {file.storage_path && (
                  <button
                    type="button"
                    onClick={() => onDownload(file)}
                    className="flex min-h-8 shrink-0 items-center gap-1.5 whitespace-nowrap border border-[#404040] bg-black px-3 py-1 text-xs text-white transition-colors hover:bg-white hover:text-black"
                  >
                    <Download className="h-3.5 w-3.5" />
                    DOWNLOAD {file.extension}
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>
      </article>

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
