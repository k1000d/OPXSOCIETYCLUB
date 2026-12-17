import { Download, ExternalLink, RefreshCw, X } from 'lucide-react';
import { useEffect } from 'react';
import { formatBytes, filePreviewIsVideo, sanitizeExternalUrl } from '../lib/formatters';
import { ArchiveFile } from '../types/platform';

interface FullscreenPreviewModalProps {
  file: ArchiveFile;
  previewUrl: string | null;
  loading: boolean;
  onRefreshUrl: () => void;
  onMediaError: () => void;
  onDownload: (file: ArchiveFile) => void;
  onClose: () => void;
}

export function FullscreenPreviewModal({
  file,
  previewUrl,
  loading,
  onRefreshUrl,
  onMediaError,
  onDownload,
  onClose,
}: FullscreenPreviewModalProps) {
  const isVideo = filePreviewIsVideo(file);
  const safeExternalUrl = sanitizeExternalUrl(file.external_url);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  return (
    <div
      className="fixed inset-0 z-50 flex flex-col bg-black/95 p-3 font-mono-tech sm:p-8"
      role="dialog"
      aria-modal="true"
      aria-label={`Fullscreen preview: ${file.title}`}
    >
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#262626] pb-3">
        <div className="min-w-0 flex-1">
          <p className="truncate font-display text-base font-bold text-white sm:text-lg">
            {file.title}
          </p>
          <p className="break-all text-xs text-[#8E8E8E]">
            {file.file_name} · {formatBytes(file.size_bytes)}
            {file.preview_size_bytes > 0 ? ` (+${formatBytes(file.preview_size_bytes)} preview)` : ''}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={onRefreshUrl}
            title="Refresh temporary signed URL"
            className="flex min-h-8 items-center gap-1.5 border border-[#333333] px-2.5 py-1.5 text-xs text-[#A3A3A3] hover:border-white hover:text-white"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
            REFRESH URL
          </button>
          {safeExternalUrl && (
            <a
              href={safeExternalUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="flex min-h-8 items-center gap-1.5 border border-white px-3 py-1.5 text-xs text-white hover:bg-white hover:text-black"
            >
              <ExternalLink className="h-3.5 w-3.5" />
              OPEN EXTERNAL LINK
            </a>
          )}
          {file.storage_path && (
            <button
              type="button"
              onClick={() => onDownload(file)}
              className="flex min-h-8 items-center gap-1.5 border border-[#404040] px-3 py-1.5 text-xs text-white hover:bg-white hover:text-black"
            >
              <Download className="h-3.5 w-3.5" />
              DOWNLOAD
            </button>
          )}
          <button
            type="button"
            onClick={onClose}
            aria-label="Close fullscreen preview"
            className="flex min-h-8 items-center justify-center border border-[#404040] p-1.5 text-white hover:bg-white hover:text-black"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      </div>

      <div className="flex flex-1 items-center justify-center overflow-hidden pt-4">
        {!previewUrl ? (
          <p className="text-xs text-[#8E8E8E]">
            {loading ? 'Generating temporary signed media URL...' : 'Preview unavailable.'}
          </p>
        ) : isVideo ? (
          <video
            src={previewUrl}
            controls
            autoPlay
            loop
            playsInline
            onError={onMediaError}
            className="max-h-full max-w-full border border-[#262626]"
          />
        ) : (
          <img
            src={previewUrl}
            alt={file.title}
            referrerPolicy="no-referrer"
            onError={onMediaError}
            className="max-h-full max-w-full border border-[#262626] object-contain"
          />
        )}
      </div>
    </div>
  );
}
