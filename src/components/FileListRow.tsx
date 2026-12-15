import {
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
} from '../lib/formatters';
import { usePlatformData } from '../lib/platformDataContext';
import { useSignedPreviewUrl } from '../lib/useSignedPreviewUrl';
import { ArchiveFile } from '../types/platform';
import { useConfirm } from './ConfirmDialogContext';
import { FullscreenPreviewModal } from './FullscreenPreviewModal';

interface FileListRowProps {
  file: ArchiveFile;
  isAdmin: boolean;
  onDownload: (file: ArchiveFile) => void;
  onCopyShareLink: (file: ArchiveFile) => void;
  onDelete: (file: ArchiveFile) => void;
  onUploadPreview: (file: ArchiveFile, previewFile: File) => Promise<void>;
  onRemovePreview: (file: ArchiveFile) => Promise<void>;
}

function renderExtensionIcon(ext: string) {
  const cat = getExtensionCategory(ext);
  if (cat === 'IMAGE') return <ImageIcon className="h-3.5 w-3.5 text-[#8E8E8E]" />;
  if (cat === 'VIDEO') return <Film className="h-3.5 w-3.5 text-[#8E8E8E]" />;
  if (cat === 'AUDIO') return <Music className="h-3.5 w-3.5 text-[#8E8E8E]" />;
  return <FileCode2 className="h-3.5 w-3.5 text-white" />;
}

export function FileListRow({
  file,
  isAdmin,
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

  const hasPreview = fileHasPreviewMedia(file);
  const isVideo = filePreviewIsVideo(file);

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

  return (
    <>
      <tr className="hover:bg-[#121212]">
        <td className="px-3 py-2">
          <div className="flex items-center gap-2.5">
            {hasPreview ? (
              <button
                type="button"
                onClick={handleOpenFullscreen}
                title="Open fullscreen preview"
                aria-label={`Open preview for ${file.file_name}`}
                className="relative flex h-9 w-12 shrink-0 items-center justify-center overflow-hidden border border-[#333333] bg-black hover:border-white"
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
              <span className="flex h-9 w-12 shrink-0 items-center justify-center border border-[#1F1F1F] bg-[#050505]">
                {renderExtensionIcon(file.extension)}
              </span>
            )}

            <div className="min-w-0">
              <button
                type="button"
                onClick={() => (hasPreview ? handleOpenFullscreen() : onDownload(file))}
                className="text-left text-white underline decoration-[#404040] hover:decoration-white"
              >
                {file.file_name}
              </button>
              {file.description && (
                <p className="line-clamp-1 text-[11px] text-[#737373]">{file.description}</p>
              )}
            </div>
          </div>
        </td>
        <td className="px-3 py-2 text-[#8E8E8E]">{file.extension.toUpperCase()}</td>
        <td className="px-3 py-2 text-[#D4D4D4]">{formatBytes(file.size_bytes)}</td>
        <td className="px-3 py-2 text-[#8E8E8E]">{file.contributor_name || '—'}</td>
        <td className="px-3 py-2 text-[#8E8E8E]">{formatDateShort(file.created_at)}</td>
        <td className="px-3 py-2">
          <div className="flex items-center justify-end gap-2">
            {hasPreview && (
              <button
                type="button"
                onClick={handleOpenFullscreen}
                title="Fullscreen preview"
                aria-label={`Fullscreen preview for ${file.file_name}`}
                className="border border-[#333333] p-1 text-[#D4D4D4] hover:border-white hover:text-white"
              >
                <Maximize2 className="h-3 w-3" />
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
                  className="border border-[#333333] p-1 text-[#A3A3A3] hover:border-white hover:text-white disabled:opacity-40"
                >
                  <ImagePlus className="h-3 w-3" />
                </button>
                {file.preview_storage_path && (
                  <button
                    type="button"
                    disabled={busyPreview}
                    onClick={handleRemovePreviewClick}
                    title="Remove attached preview media"
                    aria-label={`Remove preview for ${file.file_name}`}
                    className="border border-[#333333] p-1 text-[#737373] hover:border-white hover:text-white disabled:opacity-40"
                  >
                    <X className="h-3 w-3" />
                  </button>
                )}
              </>
            )}

            <button
              type="button"
              onClick={() => onCopyShareLink(file)}
              title="Copy shareable link"
              aria-label={`Copy shareable link for ${file.file_name}`}
              className="text-[#8E8E8E] underline decoration-[#404040] hover:text-white"
            >
              [link]
            </button>
            <button
              type="button"
              onClick={() => onDownload(file)}
              title="Download file"
              aria-label={`Download ${file.file_name}`}
              className="border border-[#404040] px-2 py-0.5 text-white hover:bg-white hover:text-black"
            >
              GET ({file.download_count})
            </button>
            {isAdmin && (
              <button
                type="button"
                onClick={() => onDelete(file)}
                title="Delete file from storage"
                aria-label={`Delete ${file.file_name}`}
                className="p-1 text-[#737373] hover:text-white"
              >
                <Trash2 className="h-3.5 w-3.5" />
              </button>
            )}
          </div>
        </td>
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
