import { Pencil, Plus, Search, Trash2 } from 'lucide-react';
import React, { useMemo, useState } from 'react';
import { useConfirm } from '../components/ConfirmDialogContext';
import { VirtualPetWidget } from '../components/VirtualPetWidget';
import { formatDateShort, sanitizeExternalUrl } from '../lib/formatters';
import { usePlatformData } from '../lib/platformDataContext';
import { useCollectiveSession } from '../lib/sessionContext';
import { callEdgeFunction } from '../lib/storageProvider';
import { NetArtLink } from '../types/platform';

export function NetArtPage() {
  const { configured, netArtLinks, refreshAll } = usePlatformData();
  const { token, session } = useCollectiveSession();
  const confirmAction = useConfirm();

  const [query, setQuery] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('ALL');
  const [editing, setEditing] = useState<Partial<NetArtLink> | null>(null);
  const [error, setError] = useState<string | null>(null);

  const categories = useMemo(() => {
    const set = new Set<string>(['ALL']);
    netArtLinks.forEach((l) => set.add(l.category));
    return Array.from(set);
  }, [netArtLinks]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return netArtLinks.filter((l) => {
      const catOk = categoryFilter === 'ALL' || l.category === categoryFilter;
      const qOk =
        !q ||
        l.title.toLowerCase().includes(q) ||
        l.artist_name.toLowerCase().includes(q) ||
        l.description.toLowerCase().includes(q) ||
        l.tags.some((t) => t.toLowerCase().includes(q));
      return catOk && qOk;
    });
  }, [netArtLinks, query, categoryFilter]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editing || !token || session.role !== 'admin') return;
    setError(null);
    const safeUrl = sanitizeExternalUrl(editing.external_url);
    if (!safeUrl) {
      setError('External URL must start with http:// or https://');
      return;
    }

    try {
      await callEdgeFunction(
        'admin-manage',
        {
          op: 'upsert_net_art',
          id: editing.id,
          title: editing.title,
          artistName: editing.artist_name,
          description: editing.description,
          externalUrl: safeUrl,
          thumbnailUrl: sanitizeExternalUrl(editing.thumbnail_url) || null,
          category: editing.category || 'Net Art',
          tags: Array.isArray(editing.tags)
            ? editing.tags
            : String(editing.tags || '')
                .split(',')
                .map((s) => s.trim())
                .filter(Boolean),
        },
        token,
      );
      setEditing(null);
      await refreshAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Save failed');
    }
  };

  const handleDelete = async (id: string) => {
    if (!token || session.role !== 'admin') return;
    const confirmed = await confirmAction({
      title: 'OPX_NETART://REMOVE_ENTRY',
      message: 'Remove this Net Art entry from the directory?',
      confirmLabel: 'REMOVE',
    });
    if (!confirmed) return;
    try {
      await callEdgeFunction('admin-manage', { op: 'delete_net_art', id }, token);
      await refreshAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Delete failed');
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-[#262626] pb-5">
        <div>
          <p className="font-mono-tech text-[11px] text-[#8E8E8E]">
            HYPERTEXT DIRECTORY // WEBSITES, ARTISTS & ONLINE WORKS
          </p>
          <h1 className="mt-1 font-display text-4xl font-bold text-white">Net Art</h1>
        </div>

        {session.role === 'admin' && configured && (
          <button
            type="button"
            onClick={() =>
              setEditing({
                title: '',
                artist_name: '',
                description: '',
                external_url: '',
                thumbnail_url: '',
                category: 'Net Art',
                tags: [],
              })
            }
            className="flex items-center gap-2 bg-white px-4 py-2 font-mono-tech text-xs font-semibold text-black"
          >
            <Plus className="h-3.5 w-3.5" />
            ADD LINK
          </button>
        )}
      </div>

      {/* Filters */}
      <div className="flex flex-wrap items-center justify-between gap-3 font-mono-tech text-xs">
        <div className="flex w-full flex-wrap gap-1 border border-[#262626] bg-black p-1 sm:w-auto">
          {categories.map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => setCategoryFilter(cat)}
              className={`min-h-8 px-3 py-1 transition-colors whitespace-nowrap shrink-0 ${
                categoryFilter === cat
                  ? 'bg-white text-black font-semibold'
                  : 'text-[#8E8E8E] hover:text-white'
              }`}
            >
              [{cat}]
            </button>
          ))}
        </div>

        <div className="relative w-full sm:w-auto">
          <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#737373]" />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="filter directory..."
            className="min-h-9 w-full border border-[#333333] bg-black py-1.5 pl-8 pr-3 text-xs text-white focus:border-white focus:outline-none sm:w-60"
          />
        </div>
      </div>

      {editing && (
        <form
          onSubmit={handleSave}
          className="space-y-4 border border-[#404040] bg-[#080808] p-5 font-mono-tech text-xs"
        >
          <h2 className="font-semibold text-white">
            {editing.id ? 'EDIT NET ART ENTRY' : 'ADD NET ART ENTRY'}
          </h2>
          <div className="grid gap-4 sm:grid-cols-2">
            <input
              type="text"
              value={editing.title || ''}
              onChange={(e) => setEditing({ ...editing, title: e.target.value })}
              placeholder="Title"
              className="border border-[#333333] bg-black px-3 py-2 text-white"
              required
            />
            <input
              type="text"
              value={editing.artist_name || ''}
              onChange={(e) => setEditing({ ...editing, artist_name: e.target.value })}
              placeholder="Artist or collective"
              className="border border-[#333333] bg-black px-3 py-2 text-white"
              required
            />
            <input
              type="url"
              value={editing.external_url || ''}
              onChange={(e) => setEditing({ ...editing, external_url: e.target.value })}
              placeholder="https://..."
              className="border border-[#333333] bg-black px-3 py-2 text-white"
              required
            />
            <input
              type="text"
              value={editing.category || ''}
              onChange={(e) => setEditing({ ...editing, category: e.target.value })}
              placeholder="Category"
              className="border border-[#333333] bg-black px-3 py-2 text-white"
            />
            <input
              type="url"
              value={editing.thumbnail_url || ''}
              onChange={(e) => setEditing({ ...editing, thumbnail_url: e.target.value })}
              placeholder="Optional thumbnail URL (https://...)"
              className="border border-[#333333] bg-black px-3 py-2 text-white"
            />
            <input
              type="text"
              value={
                Array.isArray(editing.tags)
                  ? editing.tags.join(', ')
                  : (editing.tags as unknown as string) || ''
              }
              onChange={(e) =>
                setEditing({
                  ...editing,
                  tags: e.target.value.split(',').map((s) => s.trim()),
                })
              }
              placeholder="Tags (comma-separated)"
              className="border border-[#333333] bg-black px-3 py-2 text-white"
            />
          </div>
          <textarea
            rows={3}
            value={editing.description || ''}
            onChange={(e) => setEditing({ ...editing, description: e.target.value })}
            placeholder="Description"
            className="w-full border border-[#333333] bg-black p-3 text-white"
          />
          {error && <p className="text-white">ERROR: {error}</p>}
          <div className="flex gap-2">
            <button type="submit" className="bg-white px-4 py-2 font-semibold text-black">
              SAVE
            </button>
            <button
              type="button"
              onClick={() => setEditing(null)}
              className="border border-[#333333] px-4 py-2 text-[#8E8E8E]"
            >
              CANCEL
            </button>
          </div>
        </form>
      )}

      {/* Raw Net-Art Index Rows + NODE_001 Virtual Pet */}
      <div className="grid min-w-0 gap-6 lg:grid-cols-[1fr_auto] lg:items-start">
        <div className="min-w-0 divide-y divide-[#262626] border border-[#262626] bg-[#050505] font-mono-tech text-xs">
          {filtered.length === 0 ? (
            <div className="p-6 text-[#737373]">&gt; 0 matching Net Art entries.</div>
          ) : (
            filtered.map((item, idx) => {
              const safeUrl = sanitizeExternalUrl(item.external_url);
              const safeThumb = sanitizeExternalUrl(item.thumbnail_url);
          return (
            <article
              key={item.id}
              className="grid min-w-0 gap-4 p-4 hover:bg-[#0B0B0B] sm:p-5 md:grid-cols-[80px_1fr_auto] md:items-start"
            >
              <span className="text-[#525252]">[{String(idx + 1).padStart(2, '0')}]</span>

              <div className="min-w-0 space-y-1.5">
                <div className="flex flex-wrap items-center gap-2 text-[11px] text-[#8E8E8E] sm:gap-3">
                  <span>{item.category}</span>
                  <span aria-hidden="true">/</span>
                  <span>{formatDateShort(item.created_at)}</span>
                  <span aria-hidden="true">/</span>
                  <span className="text-[#D4D4D4]">{item.artist_name}</span>
                </div>

                <h2 className="wrap-break-word font-display text-xl font-bold text-white">
                  {safeUrl ? (
                    <a
                      href={safeUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="underline decoration-[#525252] underline-offset-4 hover:bg-white hover:text-black hover:no-underline"
                    >
                      {item.title} ↗
                    </a>
                  ) : (
                    item.title
                  )}
                </h2>

                <p className="max-w-2xl wrap-break-word text-xs leading-relaxed text-[#A3A3A3]">
                  {item.description}
                </p>

                {item.tags.length > 0 && (
                  <p className="pt-1 text-[11px] text-[#666666]">{item.tags.join(' · ')}</p>
                )}

                {safeThumb && (
                  <img
                    src={safeThumb}
                    alt={item.title}
                    loading="lazy"
                    referrerPolicy="no-referrer"
                    className="mt-3 max-h-40 max-w-full border border-[#262626] object-cover"
                  />
                )}
              </div>

              <div className="flex flex-wrap items-center gap-3 shrink-0">
                {safeUrl && (
                  <a
                    href={safeUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="min-h-8 inline-flex items-center border border-[#404040] px-3 py-1 text-white hover:bg-white hover:text-black"
                  >
                    VISIT ↗
                  </a>
                )}
                {session.role === 'admin' && configured && (
                  <>
                    <button
                      type="button"
                      onClick={() => setEditing(item)}
                      aria-label={`Edit ${item.title}`}
                      className="min-h-8 p-1.5 text-[#8E8E8E] hover:text-white"
                    >
                      <Pencil className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDelete(item.id)}
                      aria-label={`Delete ${item.title}`}
                      className="min-h-8 p-1.5 text-[#8E8E8E] hover:text-white"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </>
                )}
                </div>
              </article>
            );
          })
          )}
        </div>

        <div className="flex min-w-0 justify-center lg:sticky lg:top-20 lg:justify-end">
          <VirtualPetWidget />
        </div>
      </div>
    </div>
  );
}
