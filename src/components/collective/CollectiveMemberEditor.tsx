import { ImagePlus, Plus, Trash2, X } from 'lucide-react';
import React, { useEffect, useState } from 'react';
import { sanitizeExternalUrl } from '../../lib/formatters';
import { CollectiveMember, SocialLinkItem } from '../../types/platform';

interface CollectiveMemberEditorProps {
  initialMember: CollectiveMember | null;
  signedUrlMap: Record<string, string>;
  saving: boolean;
  onCancel: () => void;
  onSave: (payload: {
    member: CollectiveMember;
    pendingFile: File | null;
    clearStoredImage: boolean;
  }) => Promise<void>;
}

export function CollectiveMemberEditor({
  initialMember,
  signedUrlMap,
  saving,
  onCancel,
  onSave,
}: CollectiveMemberEditorProps) {
  const [name, setName] = useState(initialMember?.name || '');
  const [role, setRole] = useState(initialMember?.role || '');
  const [bio, setBio] = useState(initialMember?.bio || '');
  const [link, setLink] = useState(initialMember?.link || '');
  const [socialLinks, setSocialLinks] = useState<SocialLinkItem[]>(
    initialMember?.social_links ?? [],
  );
  const [imageUrl, setImageUrl] = useState(initialMember?.image_url || '');
  const [existingImagePath, setExistingImagePath] = useState<string | null>(
    initialMember?.image_path ?? null,
  );
  const [existingImageSize, setExistingImageSize] = useState<number>(
    initialMember?.image_size_bytes ?? 0,
  );
  const [pendingFile, setPendingFile] = useState<File | null>(null);
  const [pendingPreviewUrl, setPendingPreviewUrl] = useState<string | null>(null);
  const [localError, setLocalError] = useState<string | null>(null);

  useEffect(() => {
    if (!pendingFile) {
      setPendingPreviewUrl(null);
      return;
    }
    const url = URL.createObjectURL(pendingFile);
    setPendingPreviewUrl(url);
    return () => URL.revokeObjectURL(url);
  }, [pendingFile]);

  const activePreviewSrc =
    pendingPreviewUrl ||
    (existingImagePath ? signedUrlMap[existingImagePath] : null) ||
    sanitizeExternalUrl(imageUrl);

  const handleAddSocial = () => {
    setSocialLinks((prev) => [...prev, { label: '', url: '' }]);
  };

  const handleRemoveSocial = (idx: number) => {
    setSocialLinks((prev) => prev.filter((_, i) => i !== idx));
  };

  const handleClearImage = () => {
    setPendingFile(null);
    setExistingImagePath(null);
    setExistingImageSize(0);
    setImageUrl('');
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedName = name.trim();
    if (!trimmedName) {
      setLocalError('Artist name or alias is required.');
      return;
    }
    if (link.trim() && !sanitizeExternalUrl(link)) {
      setLocalError('Website URL must start with http:// or https://');
      return;
    }
    if (imageUrl.trim() && !sanitizeExternalUrl(imageUrl)) {
      setLocalError('External image URL must start with http:// or https://');
      return;
    }
    for (const s of socialLinks) {
      if ((s.label.trim() || s.url.trim()) && !sanitizeExternalUrl(s.url)) {
        setLocalError(`Social link "${s.label || s.url}" must start with http:// or https://`);
        return;
      }
    }

    setLocalError(null);
    const cleanSocials = socialLinks
      .map((s) => ({ label: s.label.trim() || s.url.trim(), url: s.url.trim() }))
      .filter((s) => Boolean(s.url));

    await onSave({
      member: {
        id: initialMember?.id || crypto.randomUUID(),
        name: trimmedName,
        role: role.trim(),
        bio: bio.trim(),
        link: link.trim(),
        social_links: cleanSocials,
        image_path: pendingFile ? existingImagePath : existingImagePath,
        image_size_bytes: pendingFile ? existingImageSize : existingImageSize,
        image_url: pendingFile ? null : imageUrl.trim() || null,
      },
      pendingFile,
      clearStoredImage: !pendingFile && !existingImagePath && Boolean(initialMember?.image_path),
    });
  };

  return (
    <form
      onSubmit={handleSubmit}
      className="min-w-0 space-y-4 border border-white bg-black p-4 font-mono-tech text-xs"
    >
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#262626] pb-2">
        <p className="font-semibold text-white">
          {initialMember ? `EDIT MEMBER // ${initialMember.name}` : 'ADD NEW MEMBER'}
        </p>
        <button
          type="button"
          onClick={onCancel}
          className="min-h-8 px-2 text-[#8E8E8E] hover:text-white"
        >
          [CANCEL]
        </button>
      </div>

      {localError && (
        <div className="border border-red-500/60 bg-red-500/10 px-3 py-2 text-red-400 wrap-break-word">
          {localError}
        </div>
      )}

      <div className="grid gap-3 sm:grid-cols-2">
        <div className="min-w-0">
          <label className="block text-[#8E8E8E]">ARTIST NAME OR ALIAS *</label>
          <input
            type="text"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Name or alias"
            required
            className="mt-1 w-full min-w-0 border border-[#333333] bg-[#050505] px-3 py-2 text-white focus:border-white focus:outline-none"
          />
        </div>
        <div className="min-w-0">
          <label className="block text-[#8E8E8E]">DISCIPLINE / ROLE</label>
          <input
            type="text"
            value={role}
            onChange={(e) => setRole(e.target.value)}
            placeholder="e.g. TouchDesigner / Sound Synthesis"
            className="mt-1 w-full min-w-0 border border-[#333333] bg-[#050505] px-3 py-2 text-white focus:border-white focus:outline-none"
          />
        </div>
      </div>

      <div>
        <label className="block text-[#8E8E8E]">BIOGRAPHY (OPTIONAL)</label>
        <textarea
          rows={3}
          value={bio}
          onChange={(e) => setBio(e.target.value)}
          placeholder="Short artist biography or technical practice notes"
          className="mt-1 w-full border border-[#333333] bg-[#050505] p-2.5 text-white focus:border-white focus:outline-none"
        />
      </div>

      <div className="space-y-2 border border-[#1F1F1F] bg-[#050505] p-3">
        <p className="text-[#8E8E8E]">PROFILE IMAGE (OPTIONAL · PRIVATE STORAGE OR URL)</p>
        <div className="flex flex-wrap items-center gap-3">
          {activePreviewSrc && (
            <img
              src={activePreviewSrc}
              alt="Member profile preview"
              className="h-14 w-14 shrink-0 border border-[#404040] object-cover grayscale"
            />
          )}
          <label className="inline-flex min-h-9 cursor-pointer items-center gap-1.5 border border-[#404040] bg-black px-3 py-1.5 text-white hover:bg-white hover:text-black">
            <ImagePlus className="h-3.5 w-3.5" />
            <span>{pendingFile ? pendingFile.name : 'UPLOAD IMAGE'}</span>
            <input
              type="file"
              accept="image/png,image/jpeg,image/webp,image/gif"
              className="hidden"
              onChange={(e) => {
                const file = e.target.files?.[0] ?? null;
                e.target.value = '';
                if (file) {
                  setPendingFile(file);
                  setImageUrl('');
                }
              }}
            />
          </label>
          {(activePreviewSrc || existingImagePath) && (
            <button
              type="button"
              onClick={handleClearImage}
              className="inline-flex min-h-9 items-center gap-1 border border-[#333333] px-2.5 py-1.5 text-[#A3A3A3] hover:text-white"
            >
              <X className="h-3.5 w-3.5" />
              REMOVE IMAGE
            </button>
          )}
        </div>
        {!pendingFile && !existingImagePath && (
          <input
            type="url"
            value={imageUrl}
            onChange={(e) => setImageUrl(e.target.value)}
            placeholder="Or external image URL (https://...)"
            className="w-full min-w-0 border border-[#333333] bg-black px-3 py-1.5 text-white focus:border-white focus:outline-none"
          />
        )}
      </div>

      <div>
        <label className="block text-[#8E8E8E]">PERSONAL WEBSITE (OPTIONAL)</label>
        <input
          type="url"
          value={link}
          onChange={(e) => setLink(e.target.value)}
          placeholder="https://..."
          className="mt-1 w-full min-w-0 border border-[#333333] bg-[#050505] px-3 py-2 text-white focus:border-white focus:outline-none"
        />
      </div>

      <div className="space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <label className="text-[#8E8E8E]">SOCIAL MEDIA LINKS</label>
          <button
            type="button"
            onClick={handleAddSocial}
            className="inline-flex min-h-8 items-center gap-1 border border-[#333333] px-2 py-1 text-[11px] text-white hover:border-white"
          >
            <Plus className="h-3 w-3" />
            ADD SOCIAL
          </button>
        </div>
        {socialLinks.map((s, idx) => (
          <div key={idx} className="flex flex-wrap items-center gap-2">
            <input
              type="text"
              value={s.label}
              onChange={(e) =>
                setSocialLinks((prev) =>
                  prev.map((item, i) => (i === idx ? { ...item, label: e.target.value } : item)),
                )
              }
              placeholder="Platform (e.g. Instagram)"
              className="w-full sm:w-36 border border-[#333333] bg-[#050505] px-2.5 py-1.5 text-white"
            />
            <input
              type="url"
              value={s.url}
              onChange={(e) =>
                setSocialLinks((prev) =>
                  prev.map((item, i) => (i === idx ? { ...item, url: e.target.value } : item)),
                )
              }
              placeholder="https://..."
              className="min-w-0 flex-1 border border-[#333333] bg-[#050505] px-2.5 py-1.5 text-white"
            />
            <button
              type="button"
              onClick={() => handleRemoveSocial(idx)}
              className="inline-flex min-h-8 min-w-8 items-center justify-center border border-[#333333] text-[#8E8E8E] hover:text-white"
              aria-label="Remove social link"
            >
              <Trash2 className="h-3.5 w-3.5" />
            </button>
          </div>
        ))}
      </div>

      <div className="flex flex-wrap items-center gap-2 border-t border-[#262626] pt-3">
        <button
          type="submit"
          disabled={saving}
          className="min-h-9 bg-white px-4 py-1.5 font-semibold text-black hover:bg-[#D4D4D4] disabled:opacity-50"
        >
          {saving ? 'SAVING...' : 'SAVE MEMBER'}
        </button>
        <button
          type="button"
          onClick={onCancel}
          disabled={saving}
          className="min-h-9 border border-[#404040] px-4 py-1.5 text-white hover:bg-[#1A1A1A]"
        >
          CANCEL
        </button>
      </div>
    </form>
  );
}
