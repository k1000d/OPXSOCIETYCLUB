import { ImagePlus, Plus, Trash2, X } from 'lucide-react';
import React, { useEffect, useState } from 'react';
import { sanitizeExternalUrl } from '../../lib/formatters';
import { ExternalLinkItem, SiteSettings, SocialLinkItem } from '../../types/platform';

interface CollectiveIdentityEditorProps {
  settings: SiteSettings;
  signedUrlMap: Record<string, string>;
  saving: boolean;
  onCancel: () => void;
  onSave: (payload: {
    collectiveName: string;
    collectiveDescription: string;
    logoAscii: string;
    statement: string;
    secondaryDescription: string;
    contactEmail: string;
    logoImagePath: string | null;
    logoSizeBytes: number;
    logoImageUrl: string | null;
    socialLinks: SocialLinkItem[];
    externalLinks: ExternalLinkItem[];
    pendingLogoFile: File | null;
  }) => Promise<void>;
}

export function CollectiveIdentityEditor({
  settings,
  signedUrlMap,
  saving,
  onCancel,
  onSave,
}: CollectiveIdentityEditorProps) {
  const info = settings.collective_info;

  const [collectiveName, setCollectiveName] = useState(settings.collective_name);
  const [statement, setStatement] = useState(info.statement);
  const [collectiveDescription, setCollectiveDescription] = useState(
    settings.collective_description,
  );
  const [secondaryDescription, setSecondaryDescription] = useState(
    info.secondary_description || '',
  );
  const [contactEmail, setContactEmail] = useState(info.contact_email || '');
  const [logoAscii, setLogoAscii] = useState(settings.logo_ascii || ':)');
  const [logoImagePath, setLogoImagePath] = useState<string | null>(info.logo_image_path ?? null);
  const [logoSizeBytes, setLogoSizeBytes] = useState<number>(info.logo_size_bytes ?? 0);
  const [logoImageUrl, setLogoImageUrl] = useState<string>(info.logo_image_url || '');
  const [socialLinks, setSocialLinks] = useState<SocialLinkItem[]>(info.social_links ?? []);
  const [externalLinks, setExternalLinks] = useState<ExternalLinkItem[]>(info.external_links ?? []);
  const [pendingLogoFile, setPendingLogoFile] = useState<File | null>(null);
  const [pendingPreviewUrl, setPendingPreviewUrl] = useState<string | null>(null);
  const [localError, setLocalError] = useState<string | null>(null);

  useEffect(() => {
    if (!pendingLogoFile) {
      setPendingPreviewUrl(null);
      return;
    }
    const url = URL.createObjectURL(pendingLogoFile);
    setPendingPreviewUrl(url);
    return () => URL.revokeObjectURL(url);
  }, [pendingLogoFile]);

  const activeLogoPreview =
    pendingPreviewUrl ||
    (logoImagePath ? signedUrlMap[logoImagePath] : null) ||
    sanitizeExternalUrl(logoImageUrl);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!collectiveName.trim()) {
      setLocalError('Collective name cannot be empty.');
      return;
    }
    const trimmedEmail = contactEmail.trim();
    if (trimmedEmail && !/^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$/.test(trimmedEmail)) {
      setLocalError('Enter a valid contact email address or leave blank.');
      return;
    }
    if (logoImageUrl.trim() && !sanitizeExternalUrl(logoImageUrl)) {
      setLocalError('Collective logo URL must start with http:// or https://');
      return;
    }
    for (const s of socialLinks) {
      if ((s.label.trim() || s.url.trim()) && !sanitizeExternalUrl(s.url)) {
        setLocalError(`Social link "${s.label || s.url}" must start with http:// or https://`);
        return;
      }
    }
    for (const ext of externalLinks) {
      if ((ext.label.trim() || ext.url.trim()) && !sanitizeExternalUrl(ext.url)) {
        setLocalError(`Website link "${ext.label || ext.url}" must start with http:// or https://`);
        return;
      }
    }

    setLocalError(null);
    await onSave({
      collectiveName: collectiveName.trim(),
      collectiveDescription: collectiveDescription.trim(),
      logoAscii: logoAscii || ':)',
      statement: statement.trim(),
      secondaryDescription: secondaryDescription.trim(),
      contactEmail: trimmedEmail,
      logoImagePath: pendingLogoFile ? logoImagePath : logoImagePath,
      logoSizeBytes: pendingLogoFile ? logoSizeBytes : logoSizeBytes,
      logoImageUrl: pendingLogoFile ? null : logoImageUrl.trim() || null,
      socialLinks: socialLinks
        .map((s) => ({ label: s.label.trim() || s.url.trim(), url: s.url.trim() }))
        .filter((s) => Boolean(s.url)),
      externalLinks: externalLinks
        .map((x) => ({ label: x.label.trim() || x.url.trim(), url: x.url.trim() }))
        .filter((x) => Boolean(x.url)),
      pendingLogoFile,
    });
  };

  return (
    <form
      onSubmit={handleSubmit}
      className="min-w-0 space-y-4 border border-white bg-black p-4 font-mono-tech text-xs sm:p-5"
    >
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#262626] pb-2">
        <p className="font-semibold text-white">EDIT COLLECTIVE IDENTITY &amp; STATEMENT</p>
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
          <label className="block text-[#8E8E8E]">COLLECTIVE NAME *</label>
          <input
            type="text"
            value={collectiveName}
            onChange={(e) => setCollectiveName(e.target.value)}
            required
            className="mt-1 w-full min-w-0 border border-[#333333] bg-[#050505] px-3 py-2 text-white focus:border-white focus:outline-none"
          />
        </div>
        <div className="min-w-0">
          <label className="block text-[#8E8E8E]">CONTACT EMAIL (OPTIONAL)</label>
          <input
            type="email"
            value={contactEmail}
            onChange={(e) => setContactEmail(e.target.value)}
            placeholder="contact@domain.org"
            className="mt-1 w-full min-w-0 border border-[#333333] bg-[#050505] px-3 py-2 text-white focus:border-white focus:outline-none"
          />
        </div>
      </div>

      <div>
        <label className="block text-[#8E8E8E]">ARTISTIC STATEMENT</label>
        <textarea
          rows={3}
          value={statement}
          onChange={(e) => setStatement(e.target.value)}
          className="mt-1 w-full border border-[#333333] bg-[#050505] p-2.5 text-white focus:border-white focus:outline-none"
        />
      </div>

      <div className="grid gap-3 sm:grid-cols-2">
        <div className="min-w-0">
          <label className="block text-[#8E8E8E]">MAIN DESCRIPTION</label>
          <textarea
            rows={3}
            value={collectiveDescription}
            onChange={(e) => setCollectiveDescription(e.target.value)}
            className="mt-1 w-full border border-[#333333] bg-[#050505] p-2.5 text-white focus:border-white focus:outline-none"
          />
        </div>
        <div className="min-w-0">
          <label className="block text-[#8E8E8E]">SECONDARY DESCRIPTION (OPTIONAL)</label>
          <textarea
            rows={3}
            value={secondaryDescription}
            onChange={(e) => setSecondaryDescription(e.target.value)}
            placeholder="Additional collective practice notes or archive context"
            className="mt-1 w-full border border-[#333333] bg-[#050505] p-2.5 text-white focus:border-white focus:outline-none"
          />
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <div className="min-w-0 space-y-2 border border-[#1F1F1F] bg-[#050505] p-3">
          <p className="text-[#8E8E8E]">COLLECTIVE LOGO / IMAGE (PRIVATE STORAGE OR URL)</p>
          <div className="flex flex-wrap items-center gap-3">
            {activeLogoPreview && (
              <img
                src={activeLogoPreview}
                alt="Collective logo preview"
                className="h-14 max-w-[140px] border border-[#404040] object-contain bg-black p-1"
              />
            )}
            <label className="inline-flex min-h-9 cursor-pointer items-center gap-1.5 border border-[#404040] bg-black px-3 py-1.5 text-white hover:bg-white hover:text-black">
              <ImagePlus className="h-3.5 w-3.5" />
              <span>{pendingLogoFile ? pendingLogoFile.name : 'UPLOAD LOGO'}</span>
              <input
                type="file"
                accept="image/png,image/jpeg,image/webp,image/gif"
                className="hidden"
                onChange={(e) => {
                  const file = e.target.files?.[0] ?? null;
                  e.target.value = '';
                  if (file) {
                    setPendingLogoFile(file);
                    setLogoImageUrl('');
                  }
                }}
              />
            </label>
            {(activeLogoPreview || logoImagePath) && (
              <button
                type="button"
                onClick={() => {
                  setPendingLogoFile(null);
                  setLogoImagePath(null);
                  setLogoSizeBytes(0);
                  setLogoImageUrl('');
                }}
                className="inline-flex min-h-9 items-center gap-1 border border-[#333333] px-2.5 py-1.5 text-[#A3A3A3] hover:text-white"
              >
                <X className="h-3.5 w-3.5" />
                REMOVE IMAGE
              </button>
            )}
          </div>
          {!pendingLogoFile && !logoImagePath && (
            <input
              type="url"
              value={logoImageUrl}
              onChange={(e) => setLogoImageUrl(e.target.value)}
              placeholder="Or external logo image URL (https://...)"
              className="w-full min-w-0 border border-[#333333] bg-black px-3 py-1.5 text-white focus:border-white focus:outline-none"
            />
          )}
        </div>

        <div className="min-w-0">
          <label className="block text-[#8E8E8E]">FALLBACK ASCII EMBLEM</label>
          <textarea
            rows={4}
            value={logoAscii}
            onChange={(e) => setLogoAscii(e.target.value)}
            className="mt-1 w-full border border-[#333333] bg-[#050505] p-2.5 text-white focus:border-white focus:outline-none"
          />
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <div className="min-w-0 space-y-2 border border-[#1F1F1F] bg-[#050505] p-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <label className="text-[#8E8E8E]">SOCIAL MEDIA LINKS</label>
            <button
              type="button"
              onClick={() => setSocialLinks((p) => [...p, { label: '', url: '' }])}
              className="inline-flex min-h-8 items-center gap-1 border border-[#333333] px-2 py-1 text-[11px] text-white hover:border-white"
            >
              <Plus className="h-3 w-3" />
              ADD SOCIAL
            </button>
          </div>
          {socialLinks.map((s, i) => (
            <div key={i} className="flex flex-wrap items-center gap-1.5">
              <input
                type="text"
                value={s.label}
                onChange={(e) =>
                  setSocialLinks((p) =>
                    p.map((x, idx) => (idx === i ? { ...x, label: e.target.value } : x)),
                  )
                }
                placeholder="Platform"
                className="w-full sm:w-28 border border-[#333333] bg-black px-2 py-1.5 text-white"
              />
              <input
                type="url"
                value={s.url}
                onChange={(e) =>
                  setSocialLinks((p) =>
                    p.map((x, idx) => (idx === i ? { ...x, url: e.target.value } : x)),
                  )
                }
                placeholder="https://..."
                className="min-w-0 flex-1 border border-[#333333] bg-black px-2 py-1.5 text-white"
              />
              <button
                type="button"
                onClick={() => setSocialLinks((p) => p.filter((_, idx) => idx !== i))}
                className="inline-flex min-h-8 min-w-8 items-center justify-center border border-[#333333] text-[#8E8E8E] hover:text-white"
                aria-label="Remove social link"
              >
                <Trash2 className="h-3.5 w-3.5" />
              </button>
            </div>
          ))}
        </div>

        <div className="min-w-0 space-y-2 border border-[#1F1F1F] bg-[#050505] p-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <label className="text-[#8E8E8E]">EXTERNAL WEBSITES</label>
            <button
              type="button"
              onClick={() => setExternalLinks((p) => [...p, { label: '', url: '' }])}
              className="inline-flex min-h-8 items-center gap-1 border border-[#333333] px-2 py-1 text-[11px] text-white hover:border-white"
            >
              <Plus className="h-3 w-3" />
              ADD WEBSITE
            </button>
          </div>
          {externalLinks.map((ext, i) => (
            <div key={i} className="flex flex-wrap items-center gap-1.5">
              <input
                type="text"
                value={ext.label}
                onChange={(e) =>
                  setExternalLinks((p) =>
                    p.map((x, idx) => (idx === i ? { ...x, label: e.target.value } : x)),
                  )
                }
                placeholder="Site label"
                className="w-full sm:w-28 border border-[#333333] bg-black px-2 py-1.5 text-white"
              />
              <input
                type="url"
                value={ext.url}
                onChange={(e) =>
                  setExternalLinks((p) =>
                    p.map((x, idx) => (idx === i ? { ...x, url: e.target.value } : x)),
                  )
                }
                placeholder="https://..."
                className="min-w-0 flex-1 border border-[#333333] bg-black px-2 py-1.5 text-white"
              />
              <button
                type="button"
                onClick={() => setExternalLinks((p) => p.filter((_, idx) => idx !== i))}
                className="inline-flex min-h-8 min-w-8 items-center justify-center border border-[#333333] text-[#8E8E8E] hover:text-white"
                aria-label="Remove external website"
              >
                <Trash2 className="h-3.5 w-3.5" />
              </button>
            </div>
          ))}
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2 border-t border-[#262626] pt-3">
        <button
          type="submit"
          disabled={saving}
          className="min-h-9 bg-white px-5 py-2 font-semibold text-black hover:bg-[#D4D4D4] disabled:opacity-50"
        >
          {saving ? 'SAVING...' : 'SAVE'}
        </button>
        <button
          type="button"
          onClick={onCancel}
          disabled={saving}
          className="min-h-9 border border-[#404040] px-5 py-2 text-white hover:bg-[#1A1A1A]"
        >
          CANCEL
        </button>
      </div>
    </form>
  );
}
