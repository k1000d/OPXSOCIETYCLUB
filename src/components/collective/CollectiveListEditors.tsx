import { ArrowDown, ArrowUp, Plus, Trash2 } from 'lucide-react';
import React, { useState } from 'react';
import { sanitizeExternalUrl } from '../../lib/formatters';
import {
  CollectiveExhibition,
  CollectiveProjectItem,
  CollectiveResidencyItem,
  ExternalLinkItem,
  SocialLinkItem,
} from '../../types/platform';
import { useConfirm } from '../ConfirmDialogContext';

function moveItem<T>(list: T[], index: number, delta: -1 | 1): T[] {
  const next = index + delta;
  if (next < 0 || next >= list.length) return list;
  const copy = [...list];
  const [item] = copy.splice(index, 1);
  copy.splice(next, 0, item);
  return copy;
}

/* ---- Exhibitions Editor ---- */
export function ExhibitionsEditor({
  items,
  saving,
  onCancel,
  onSave,
}: {
  items: CollectiveExhibition[];
  saving: boolean;
  onCancel: () => void;
  onSave: (next: CollectiveExhibition[]) => Promise<void>;
}) {
  const confirmAction = useConfirm();
  const [draft, setDraft] = useState<CollectiveExhibition[]>(items);
  const [err, setErr] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    for (const ex of draft) {
      if (!ex.title.trim()) {
        setErr('Each exhibition entry requires a title.');
        return;
      }
      if (ex.url?.trim() && !sanitizeExternalUrl(ex.url)) {
        setErr(`Exhibition URL for "${ex.title}" must start with http:// or https://`);
        return;
      }
    }
    setErr(null);
    await onSave(
      draft.map((ex) => ({
        year: ex.year.trim(),
        title: ex.title.trim(),
        venue: ex.venue.trim(),
        url: ex.url?.trim() || '',
      })),
    );
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-3 pt-3">
      {err && (
        <div className="border border-red-500/60 bg-red-500/10 px-3 py-2 text-red-400">{err}</div>
      )}
      {draft.map((ex, i) => (
        <div key={i} className="space-y-2 border border-[#262626] bg-black p-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-[11px] text-[#737373]">ENTRY #{i + 1}</span>
            <div className="flex items-center gap-1">
              <button
                type="button"
                disabled={i === 0}
                onClick={() => setDraft((p) => moveItem(p, i, -1))}
                className="inline-flex min-h-8 min-w-8 items-center justify-center border border-[#262626] text-[#A3A3A3] hover:text-white disabled:opacity-30"
                aria-label="Move up"
              >
                <ArrowUp className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                disabled={i === draft.length - 1}
                onClick={() => setDraft((p) => moveItem(p, i, 1))}
                className="inline-flex min-h-8 min-w-8 items-center justify-center border border-[#262626] text-[#A3A3A3] hover:text-white disabled:opacity-30"
                aria-label="Move down"
              >
                <ArrowDown className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                onClick={async () => {
                  const ok = await confirmAction({
                    title: 'Delete Exhibition Entry',
                    message: `Remove "${ex.title || `Entry #${i + 1}`}" from Exhibitions & Performances?`,
                    confirmLabel: 'DELETE',
                  });
                  if (ok) setDraft((p) => p.filter((_, idx) => idx !== i));
                }}
                className="inline-flex min-h-8 min-w-8 items-center justify-center border border-[#262626] text-[#8E8E8E] hover:text-white"
                aria-label="Delete exhibition"
              >
                <Trash2 className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
          <div className="grid gap-2 sm:grid-cols-[100px_1fr]">
            <input
              type="text"
              value={ex.year}
              onChange={(e) =>
                setDraft((p) => p.map((x, idx) => (idx === i ? { ...x, year: e.target.value } : x)))
              }
              placeholder="Year"
              className="w-full border border-[#333333] bg-[#050505] px-2.5 py-1.5 text-white"
            />
            <input
              type="text"
              value={ex.title}
              onChange={(e) =>
                setDraft((p) => p.map((x, idx) => (idx === i ? { ...x, title: e.target.value } : x)))
              }
              placeholder="Exhibition or performance title"
              required
              className="w-full border border-[#333333] bg-[#050505] px-2.5 py-1.5 text-white"
            />
          </div>
          <input
            type="text"
            value={ex.venue}
            onChange={(e) =>
              setDraft((p) => p.map((x, idx) => (idx === i ? { ...x, venue: e.target.value } : x)))
            }
            placeholder="Venue / City"
            className="w-full border border-[#333333] bg-[#050505] px-2.5 py-1.5 text-white"
          />
          <input
            type="url"
            value={ex.url || ''}
            onChange={(e) =>
              setDraft((p) => p.map((x, idx) => (idx === i ? { ...x, url: e.target.value } : x)))
            }
            placeholder="Optional link (https://...)"
            className="w-full border border-[#333333] bg-[#050505] px-2.5 py-1.5 text-white"
          />
        </div>
      ))}
      <button
        type="button"
        onClick={() => setDraft((p) => [...p, { year: '', title: '', venue: '', url: '' }])}
        className="inline-flex min-h-8 items-center gap-1.5 border border-[#404040] px-3 py-1.5 text-white hover:bg-white hover:text-black"
      >
        <Plus className="h-3.5 w-3.5" />
        ADD EXHIBITION
      </button>
      <div className="flex flex-wrap gap-2 border-t border-[#262626] pt-3">
        <button
          type="submit"
          disabled={saving}
          className="min-h-9 bg-white px-4 py-1.5 font-semibold text-black disabled:opacity-50"
        >
          {saving ? 'SAVING...' : 'SAVE'}
        </button>
        <button
          type="button"
          onClick={onCancel}
          disabled={saving}
          className="min-h-9 border border-[#404040] px-4 py-1.5 text-white"
        >
          CANCEL
        </button>
      </div>
    </form>
  );
}

/* ---- Collaborations Editor ---- */
export function CollaborationsEditor({
  items,
  saving,
  onCancel,
  onSave,
}: {
  items: string[];
  saving: boolean;
  onCancel: () => void;
  onSave: (next: string[]) => Promise<void>;
}) {
  const confirmAction = useConfirm();
  const [draft, setDraft] = useState<string[]>(items);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    await onSave(draft.map((s) => s.trim()).filter(Boolean));
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-3 pt-3">
      {draft.map((col, i) => (
        <div key={i} className="flex flex-wrap items-center gap-1.5">
          <input
            type="text"
            value={col}
            onChange={(e) => setDraft((p) => p.map((x, idx) => (idx === i ? e.target.value : x)))}
            placeholder="Collaboration partner, festival, or collective"
            className="min-w-0 flex-1 border border-[#333333] bg-black px-2.5 py-1.5 text-white"
          />
          <button
            type="button"
            disabled={i === 0}
            onClick={() => setDraft((p) => moveItem(p, i, -1))}
            className="inline-flex min-h-8 min-w-8 items-center justify-center border border-[#262626] text-[#A3A3A3] hover:text-white disabled:opacity-30"
            aria-label="Move up"
          >
            <ArrowUp className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            disabled={i === draft.length - 1}
            onClick={() => setDraft((p) => moveItem(p, i, 1))}
            className="inline-flex min-h-8 min-w-8 items-center justify-center border border-[#262626] text-[#A3A3A3] hover:text-white disabled:opacity-30"
            aria-label="Move down"
          >
            <ArrowDown className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={async () => {
              const ok = await confirmAction({
                title: 'Delete Collaboration',
                message: `Remove "${col || `Entry #${i + 1}`}" from Collaborations?`,
                confirmLabel: 'DELETE',
              });
              if (ok) setDraft((p) => p.filter((_, idx) => idx !== i));
            }}
            className="inline-flex min-h-8 min-w-8 items-center justify-center border border-[#262626] text-[#8E8E8E] hover:text-white"
            aria-label="Delete collaboration"
          >
            <Trash2 className="h-3.5 w-3.5" />
          </button>
        </div>
      ))}
      <button
        type="button"
        onClick={() => setDraft((p) => [...p, ''])}
        className="inline-flex min-h-8 items-center gap-1.5 border border-[#404040] px-3 py-1.5 text-white hover:bg-white hover:text-black"
      >
        <Plus className="h-3.5 w-3.5" />
        ADD COLLABORATION
      </button>
      <div className="flex flex-wrap gap-2 border-t border-[#262626] pt-3">
        <button
          type="submit"
          disabled={saving}
          className="min-h-9 bg-white px-4 py-1.5 font-semibold text-black disabled:opacity-50"
        >
          {saving ? 'SAVING...' : 'SAVE'}
        </button>
        <button
          type="button"
          onClick={onCancel}
          disabled={saving}
          className="min-h-9 border border-[#404040] px-4 py-1.5 text-white"
        >
          CANCEL
        </button>
      </div>
    </form>
  );
}

/* ---- Collective Projects Editor ---- */
export function ProjectsEditor({
  items,
  saving,
  onCancel,
  onSave,
}: {
  items: CollectiveProjectItem[];
  saving: boolean;
  onCancel: () => void;
  onSave: (next: CollectiveProjectItem[]) => Promise<void>;
}) {
  const confirmAction = useConfirm();
  const [draft, setDraft] = useState<CollectiveProjectItem[]>(items);
  const [err, setErr] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    for (const pr of draft) {
      if (!pr.title.trim()) {
        setErr('Each project requires a title.');
        return;
      }
      if (pr.url?.trim() && !sanitizeExternalUrl(pr.url)) {
        setErr(`Project URL for "${pr.title}" must start with http:// or https://`);
        return;
      }
    }
    setErr(null);
    await onSave(
      draft.map((pr) => ({
        title: pr.title.trim(),
        year: pr.year?.trim() || '',
        description: pr.description?.trim() || '',
        url: pr.url?.trim() || '',
      })),
    );
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-3 pt-3">
      {err && (
        <div className="border border-red-500/60 bg-red-500/10 px-3 py-2 text-red-400">{err}</div>
      )}
      {draft.map((pr, i) => (
        <div key={i} className="space-y-2 border border-[#262626] bg-black p-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-[11px] text-[#737373]">PROJECT #{i + 1}</span>
            <div className="flex items-center gap-1">
              <button
                type="button"
                disabled={i === 0}
                onClick={() => setDraft((p) => moveItem(p, i, -1))}
                className="inline-flex min-h-8 min-w-8 items-center justify-center border border-[#262626] text-[#A3A3A3] hover:text-white disabled:opacity-30"
                aria-label="Move up"
              >
                <ArrowUp className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                disabled={i === draft.length - 1}
                onClick={() => setDraft((p) => moveItem(p, i, 1))}
                className="inline-flex min-h-8 min-w-8 items-center justify-center border border-[#262626] text-[#A3A3A3] hover:text-white disabled:opacity-30"
                aria-label="Move down"
              >
                <ArrowDown className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                onClick={async () => {
                  const ok = await confirmAction({
                    title: 'Delete Collective Project',
                    message: `Remove "${pr.title || `Project #${i + 1}`}"?`,
                    confirmLabel: 'DELETE',
                  });
                  if (ok) setDraft((p) => p.filter((_, idx) => idx !== i));
                }}
                className="inline-flex min-h-8 min-w-8 items-center justify-center border border-[#262626] text-[#8E8E8E] hover:text-white"
                aria-label="Delete project"
              >
                <Trash2 className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
          <div className="grid gap-2 sm:grid-cols-[1fr_100px]">
            <input
              type="text"
              value={pr.title}
              onChange={(e) =>
                setDraft((p) => p.map((x, idx) => (idx === i ? { ...x, title: e.target.value } : x)))
              }
              placeholder="Project title"
              required
              className="w-full border border-[#333333] bg-[#050505] px-2.5 py-1.5 text-white"
            />
            <input
              type="text"
              value={pr.year || ''}
              onChange={(e) =>
                setDraft((p) => p.map((x, idx) => (idx === i ? { ...x, year: e.target.value } : x)))
              }
              placeholder="Year"
              className="w-full border border-[#333333] bg-[#050505] px-2.5 py-1.5 text-white"
            />
          </div>
          <textarea
            rows={2}
            value={pr.description || ''}
            onChange={(e) =>
              setDraft((p) =>
                p.map((x, idx) => (idx === i ? { ...x, description: e.target.value } : x)),
              )
            }
            placeholder="Brief project description"
            className="w-full border border-[#333333] bg-[#050505] p-2 text-white"
          />
          <input
            type="url"
            value={pr.url || ''}
            onChange={(e) =>
              setDraft((p) => p.map((x, idx) => (idx === i ? { ...x, url: e.target.value } : x)))
            }
            placeholder="Optional URL (https://...)"
            className="w-full border border-[#333333] bg-[#050505] px-2.5 py-1.5 text-white"
          />
        </div>
      ))}
      <button
        type="button"
        onClick={() => setDraft((p) => [...p, { title: '', year: '', description: '', url: '' }])}
        className="inline-flex min-h-8 items-center gap-1.5 border border-[#404040] px-3 py-1.5 text-white hover:bg-white hover:text-black"
      >
        <Plus className="h-3.5 w-3.5" />
        ADD PROJECT
      </button>
      <div className="flex flex-wrap gap-2 border-t border-[#262626] pt-3">
        <button
          type="submit"
          disabled={saving}
          className="min-h-9 bg-white px-4 py-1.5 font-semibold text-black disabled:opacity-50"
        >
          {saving ? 'SAVING...' : 'SAVE'}
        </button>
        <button
          type="button"
          onClick={onCancel}
          disabled={saving}
          className="min-h-9 border border-[#404040] px-4 py-1.5 text-white"
        >
          CANCEL
        </button>
      </div>
    </form>
  );
}

/* ---- Artistic Residencies Editor ---- */
export function ResidenciesEditor({
  items,
  saving,
  onCancel,
  onSave,
}: {
  items: CollectiveResidencyItem[];
  saving: boolean;
  onCancel: () => void;
  onSave: (next: CollectiveResidencyItem[]) => Promise<void>;
}) {
  const confirmAction = useConfirm();
  const [draft, setDraft] = useState<CollectiveResidencyItem[]>(items);
  const [err, setErr] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    for (const rs of draft) {
      if (!rs.institution.trim()) {
        setErr('Each residency requires an institution or program name.');
        return;
      }
      if (rs.url?.trim() && !sanitizeExternalUrl(rs.url)) {
        setErr(`Residency URL for "${rs.institution}" must start with http:// or https://`);
        return;
      }
    }
    setErr(null);
    await onSave(
      draft.map((rs) => ({
        year: rs.year.trim(),
        institution: rs.institution.trim(),
        location: rs.location?.trim() || '',
        description: rs.description?.trim() || '',
        url: rs.url?.trim() || '',
      })),
    );
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-3 pt-3">
      {err && (
        <div className="border border-red-500/60 bg-red-500/10 px-3 py-2 text-red-400">{err}</div>
      )}
      {draft.map((rs, i) => (
        <div key={i} className="space-y-2 border border-[#262626] bg-black p-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-[11px] text-[#737373]">RESIDENCY #{i + 1}</span>
            <div className="flex items-center gap-1">
              <button
                type="button"
                disabled={i === 0}
                onClick={() => setDraft((p) => moveItem(p, i, -1))}
                className="inline-flex min-h-8 min-w-8 items-center justify-center border border-[#262626] text-[#A3A3A3] hover:text-white disabled:opacity-30"
                aria-label="Move up"
              >
                <ArrowUp className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                disabled={i === draft.length - 1}
                onClick={() => setDraft((p) => moveItem(p, i, 1))}
                className="inline-flex min-h-8 min-w-8 items-center justify-center border border-[#262626] text-[#A3A3A3] hover:text-white disabled:opacity-30"
                aria-label="Move down"
              >
                <ArrowDown className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                onClick={async () => {
                  const ok = await confirmAction({
                    title: 'Delete Artistic Residency',
                    message: `Remove "${rs.institution || `Residency #${i + 1}`}"?`,
                    confirmLabel: 'DELETE',
                  });
                  if (ok) setDraft((p) => p.filter((_, idx) => idx !== i));
                }}
                className="inline-flex min-h-8 min-w-8 items-center justify-center border border-[#262626] text-[#8E8E8E] hover:text-white"
                aria-label="Delete residency"
              >
                <Trash2 className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
          <div className="grid gap-2 sm:grid-cols-[100px_1fr]">
            <input
              type="text"
              value={rs.year}
              onChange={(e) =>
                setDraft((p) => p.map((x, idx) => (idx === i ? { ...x, year: e.target.value } : x)))
              }
              placeholder="Year"
              className="w-full border border-[#333333] bg-[#050505] px-2.5 py-1.5 text-white"
            />
            <input
              type="text"
              value={rs.institution}
              onChange={(e) =>
                setDraft((p) =>
                  p.map((x, idx) => (idx === i ? { ...x, institution: e.target.value } : x)),
                )
              }
              placeholder="Institution / Residency program"
              required
              className="w-full border border-[#333333] bg-[#050505] px-2.5 py-1.5 text-white"
            />
          </div>
          <input
            type="text"
            value={rs.location || ''}
            onChange={(e) =>
              setDraft((p) => p.map((x, idx) => (idx === i ? { ...x, location: e.target.value } : x)))
            }
            placeholder="Location (optional)"
            className="w-full border border-[#333333] bg-[#050505] px-2.5 py-1.5 text-white"
          />
          <textarea
            rows={2}
            value={rs.description || ''}
            onChange={(e) =>
              setDraft((p) =>
                p.map((x, idx) => (idx === i ? { ...x, description: e.target.value } : x)),
              )
            }
            placeholder="Residency focus / notes (optional)"
            className="w-full border border-[#333333] bg-[#050505] p-2 text-white"
          />
          <input
            type="url"
            value={rs.url || ''}
            onChange={(e) =>
              setDraft((p) => p.map((x, idx) => (idx === i ? { ...x, url: e.target.value } : x)))
            }
            placeholder="Optional URL (https://...)"
            className="w-full border border-[#333333] bg-[#050505] px-2.5 py-1.5 text-white"
          />
        </div>
      ))}
      <button
        type="button"
        onClick={() =>
          setDraft((p) => [...p, { year: '', institution: '', location: '', description: '', url: '' }])
        }
        className="inline-flex min-h-8 items-center gap-1.5 border border-[#404040] px-3 py-1.5 text-white hover:bg-white hover:text-black"
      >
        <Plus className="h-3.5 w-3.5" />
        ADD RESIDENCY
      </button>
      <div className="flex flex-wrap gap-2 border-t border-[#262626] pt-3">
        <button
          type="submit"
          disabled={saving}
          className="min-h-9 bg-white px-4 py-1.5 font-semibold text-black disabled:opacity-50"
        >
          {saving ? 'SAVING...' : 'SAVE'}
        </button>
        <button
          type="button"
          onClick={onCancel}
          disabled={saving}
          className="min-h-9 border border-[#404040] px-4 py-1.5 text-white"
        >
          CANCEL
        </button>
      </div>
    </form>
  );
}

/* ---- External & Social Links Editor ---- */
export function CollectiveLinksEditor({
  socialLinks,
  externalLinks,
  saving,
  onCancel,
  onSave,
}: {
  socialLinks: SocialLinkItem[];
  externalLinks: ExternalLinkItem[];
  saving: boolean;
  onCancel: () => void;
  onSave: (next: { socialLinks: SocialLinkItem[]; externalLinks: ExternalLinkItem[] }) => Promise<void>;
}) {
  const confirmAction = useConfirm();
  const [socials, setSocials] = useState<SocialLinkItem[]>(socialLinks);
  const [externals, setExternals] = useState<ExternalLinkItem[]>(externalLinks);
  const [err, setErr] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    for (const s of socials) {
      if ((s.label.trim() || s.url.trim()) && !sanitizeExternalUrl(s.url)) {
        setErr(`Social link "${s.label || s.url}" must start with http:// or https://`);
        return;
      }
    }
    for (const ext of externals) {
      if ((ext.label.trim() || ext.url.trim()) && !sanitizeExternalUrl(ext.url)) {
        setErr(`External link "${ext.label || ext.url}" must start with http:// or https://`);
        return;
      }
    }
    setErr(null);
    await onSave({
      socialLinks: socials
        .map((s) => ({ label: s.label.trim() || s.url.trim(), url: s.url.trim() }))
        .filter((s) => Boolean(s.url)),
      externalLinks: externals
        .map((x) => ({ label: x.label.trim() || x.url.trim(), url: x.url.trim() }))
        .filter((x) => Boolean(x.url)),
    });
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-4 pt-3">
      {err && (
        <div className="border border-red-500/60 bg-red-500/10 px-3 py-2 text-red-400">{err}</div>
      )}

      <div className="space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-[11px] text-[#8E8E8E]">SOCIAL MEDIA CHANNELS</p>
          <button
            type="button"
            onClick={() => setSocials((p) => [...p, { label: '', url: '' }])}
            className="inline-flex min-h-8 items-center gap-1 border border-[#404040] px-2.5 py-1 text-[11px] text-white hover:bg-white hover:text-black"
          >
            <Plus className="h-3 w-3" />
            ADD SOCIAL
          </button>
        </div>
        {socials.map((s, i) => (
          <div key={i} className="flex flex-wrap items-center gap-2">
            <input
              type="text"
              value={s.label}
              onChange={(e) =>
                setSocials((p) => p.map((x, idx) => (idx === i ? { ...x, label: e.target.value } : x)))
              }
              placeholder="Platform (e.g. Instagram)"
              className="w-full sm:w-36 border border-[#333333] bg-black px-2.5 py-1.5 text-white"
            />
            <input
              type="url"
              value={s.url}
              onChange={(e) =>
                setSocials((p) => p.map((x, idx) => (idx === i ? { ...x, url: e.target.value } : x)))
              }
              placeholder="https://..."
              className="min-w-0 flex-1 border border-[#333333] bg-black px-2.5 py-1.5 text-white"
            />
            <button
              type="button"
              onClick={async () => {
                const ok = await confirmAction({
                  title: 'Delete Social Link',
                  message: `Remove "${s.label || s.url || 'this link'}"?`,
                  confirmLabel: 'DELETE',
                });
                if (ok) setSocials((p) => p.filter((_, idx) => idx !== i));
              }}
              className="inline-flex min-h-8 min-w-8 items-center justify-center border border-[#262626] text-[#8E8E8E] hover:text-white"
              aria-label="Remove social link"
            >
              <Trash2 className="h-3.5 w-3.5" />
            </button>
          </div>
        ))}
      </div>

      <div className="space-y-2 border-t border-[#1F1F1F] pt-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-[11px] text-[#8E8E8E]">EXTERNAL WEBSITES</p>
          <button
            type="button"
            onClick={() => setExternals((p) => [...p, { label: '', url: '' }])}
            className="inline-flex min-h-8 items-center gap-1 border border-[#404040] px-2.5 py-1 text-[11px] text-white hover:bg-white hover:text-black"
          >
            <Plus className="h-3 w-3" />
            ADD WEBSITE
          </button>
        </div>
        {externals.map((ext, i) => (
          <div key={i} className="flex flex-wrap items-center gap-2">
            <input
              type="text"
              value={ext.label}
              onChange={(e) =>
                setExternals((p) =>
                  p.map((x, idx) => (idx === i ? { ...x, label: e.target.value } : x)),
                )
              }
              placeholder="Label (e.g. Archive)"
              className="w-full sm:w-36 border border-[#333333] bg-black px-2.5 py-1.5 text-white"
            />
            <input
              type="url"
              value={ext.url}
              onChange={(e) =>
                setExternals((p) =>
                  p.map((x, idx) => (idx === i ? { ...x, url: e.target.value } : x)),
                )
              }
              placeholder="https://..."
              className="min-w-0 flex-1 border border-[#333333] bg-black px-2.5 py-1.5 text-white"
            />
            <button
              type="button"
              onClick={async () => {
                const ok = await confirmAction({
                  title: 'Delete External Website',
                  message: `Remove "${ext.label || ext.url || 'this link'}"?`,
                  confirmLabel: 'DELETE',
                });
                if (ok) setExternals((p) => p.filter((_, idx) => idx !== i));
              }}
              className="inline-flex min-h-8 min-w-8 items-center justify-center border border-[#262626] text-[#8E8E8E] hover:text-white"
              aria-label="Remove external link"
            >
              <Trash2 className="h-3.5 w-3.5" />
            </button>
          </div>
        ))}
      </div>

      <div className="flex flex-wrap gap-2 border-t border-[#262626] pt-3">
        <button
          type="submit"
          disabled={saving}
          className="min-h-9 bg-white px-4 py-1.5 font-semibold text-black disabled:opacity-50"
        >
          {saving ? 'SAVING...' : 'SAVE'}
        </button>
        <button
          type="button"
          onClick={onCancel}
          disabled={saving}
          className="min-h-9 border border-[#404040] px-4 py-1.5 text-white"
        >
          CANCEL
        </button>
      </div>
    </form>
  );
}
