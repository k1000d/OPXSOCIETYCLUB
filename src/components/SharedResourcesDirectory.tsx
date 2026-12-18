import {
  ArrowDown,
  ArrowUp,
  ExternalLink,
  FolderPlus,
  Pencil,
  Plus,
  Trash2,
  X,
} from 'lucide-react';
import React, { useMemo, useState } from 'react';
import { getExternalUrlHost, sanitizeExternalUrl } from '../lib/formatters';
import { usePlatformData } from '../lib/platformDataContext';
import { useCollectiveSession } from '../lib/sessionContext';
import { callEdgeFunction } from '../lib/storageProvider';
import { SharedResourceCategory, SharedResourceItem } from '../types/platform';
import { useConfirm } from './ConfirmDialogContext';

export function SharedResourcesDirectory() {
  const {
    configured,
    sharedResourceDirectory,
    sharedResourceCategories,
    sharedResources,
    refreshSharedResources,
  } = usePlatformData();
  const { token, session } = useCollectiveSession();
  const confirmAction = useConfirm();

  const isAdmin = session.role === 'admin' && Boolean(token);
  const canEditLinks = (session.role === 'admin' || session.role === 'contributor') && Boolean(token);

  const [busy, setBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [noticeMsg, setNoticeMsg] = useState<string | null>(null);

  // Directory header editor (ADMIN only)
  const [editingDir, setEditingDir] = useState(false);
  const [dirTitle, setDirTitle] = useState('');
  const [dirDesc, setDirDesc] = useState('');
  const [dirAscii, setDirAscii] = useState('');

  // Category add/edit form (ADMIN only)
  const [catFormOpen, setCatFormOpen] = useState(false);
  const [editingCategory, setEditingCategory] = useState<SharedResourceCategory | null>(null);
  const [catTitle, setCatTitle] = useState('');
  const [catDesc, setCatDesc] = useState('');
  const [catAscii, setCatAscii] = useState('');

  // Resource add/edit form (ADMIN + CONTRIBUTOR)
  const [resFormOpen, setResFormOpen] = useState(false);
  const [editingResource, setEditingResource] = useState<SharedResourceItem | null>(null);
  const [resCategoryId, setResCategoryId] = useState('');
  const [resTitle, setResTitle] = useState('');
  const [resUrl, setResUrl] = useState('');
  const [resDesc, setResDesc] = useState('');
  const [resContributor, setResContributor] = useState('');

  const sortedCategories = useMemo(
    () =>
      [...sharedResourceCategories].sort(
        (a, b) => a.sort_order - b.sort_order || a.created_at.localeCompare(b.created_at),
      ),
    [sharedResourceCategories],
  );

  const resourcesByCategory = useMemo(() => {
    const map = new Map<string, SharedResourceItem[]>();
    for (const cat of sortedCategories) {
      map.set(cat.id, []);
    }
    for (const item of sharedResources) {
      const bucket = map.get(item.category_id);
      if (bucket) bucket.push(item);
    }
    for (const [key, list] of map.entries()) {
      list.sort((a, b) => a.sort_order - b.sort_order || a.created_at.localeCompare(b.created_at));
      map.set(key, list);
    }
    return map;
  }, [sortedCategories, sharedResources]);

  const showNotice = (msg: string) => {
    setErrorMsg(null);
    setNoticeMsg(msg);
    window.setTimeout(() => setNoticeMsg(null), 3500);
  };

  const openDirectoryEditor = () => {
    setDirTitle(sharedResourceDirectory.title || 'Shared Resources');
    setDirDesc(sharedResourceDirectory.description || '');
    setDirAscii(sharedResourceDirectory.ascii_art || '');
    setEditingDir(true);
    setCatFormOpen(false);
    setResFormOpen(false);
  };

  const openNewCategoryForm = () => {
    setEditingCategory(null);
    setCatTitle('');
    setCatDesc('');
    setCatAscii('');
    setCatFormOpen(true);
    setEditingDir(false);
    setResFormOpen(false);
  };

  const openEditCategoryForm = (cat: SharedResourceCategory) => {
    setEditingCategory(cat);
    setCatTitle(cat.title);
    setCatDesc(cat.description);
    setCatAscii(cat.ascii_art);
    setCatFormOpen(true);
    setEditingDir(false);
    setResFormOpen(false);
  };

  const openNewResourceForm = (defaultCategoryId?: string) => {
    setEditingResource(null);
    setResCategoryId(defaultCategoryId || sortedCategories[0]?.id || '');
    setResTitle('');
    setResUrl('');
    setResDesc('');
    setResContributor('');
    setResFormOpen(true);
    setEditingDir(false);
    setCatFormOpen(false);
  };

  const openEditResourceForm = (item: SharedResourceItem) => {
    setEditingResource(item);
    setResCategoryId(item.category_id);
    setResTitle(item.title);
    setResUrl(item.url);
    setResDesc(item.description);
    setResContributor(item.contributor_name || '');
    setResFormOpen(true);
    setEditingDir(false);
    setCatFormOpen(false);
  };

  const handleSaveDirectory = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isAdmin || !token || !configured) return;
    setBusy(true);
    setErrorMsg(null);
    try {
      await callEdgeFunction(
        'shared-resources-manage',
        {
          op: 'update_directory',
          title: dirTitle.trim() || 'Shared Resources',
          description: dirDesc.trim(),
          asciiArt: dirAscii,
        },
        token,
      );
      setEditingDir(false);
      await refreshSharedResources();
      showNotice('Directory header updated.');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to update directory');
    } finally {
      setBusy(false);
    }
  };

  const handleSaveCategory = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isAdmin || !token || !configured || !catTitle.trim()) return;
    setBusy(true);
    setErrorMsg(null);
    try {
      if (editingCategory) {
        await callEdgeFunction(
          'shared-resources-manage',
          {
            op: 'update_category',
            categoryId: editingCategory.id,
            title: catTitle.trim(),
            description: catDesc.trim(),
            asciiArt: catAscii,
          },
          token,
        );
        showNotice(`Updated category "${catTitle.trim()}".`);
      } else {
        await callEdgeFunction(
          'shared-resources-manage',
          {
            op: 'create_category',
            title: catTitle.trim(),
            description: catDesc.trim(),
            asciiArt: catAscii,
          },
          token,
        );
        showNotice(`Created category "${catTitle.trim()}".`);
      }
      setCatFormOpen(false);
      setEditingCategory(null);
      await refreshSharedResources();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to save category');
    } finally {
      setBusy(false);
    }
  };

  const handleDeleteCategory = async (cat: SharedResourceCategory) => {
    if (!isAdmin || !token || !configured) return;
    const confirmed = await confirmAction({
      title: 'SHARED_RESOURCES://DELETE_CATEGORY',
      message: `Delete category "${cat.title}" and all links inside it?`,
      confirmLabel: 'DELETE CATEGORY',
    });
    if (!confirmed) return;

    setBusy(true);
    setErrorMsg(null);
    try {
      await callEdgeFunction(
        'shared-resources-manage',
        { op: 'delete_category', categoryId: cat.id },
        token,
      );
      await refreshSharedResources();
      showNotice(`Deleted category "${cat.title}".`);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to delete category');
    } finally {
      setBusy(false);
    }
  };

  const handleMoveCategory = async (catIndex: number, direction: -1 | 1) => {
    if (!isAdmin || !token || !configured) return;
    const targetIdx = catIndex + direction;
    if (targetIdx < 0 || targetIdx >= sortedCategories.length) return;
    const nextOrder = [...sortedCategories];
    const [moved] = nextOrder.splice(catIndex, 1);
    nextOrder.splice(targetIdx, 0, moved);

    setBusy(true);
    setErrorMsg(null);
    try {
      await callEdgeFunction(
        'shared-resources-manage',
        { op: 'reorder_categories', orderedIds: nextOrder.map((c) => c.id) },
        token,
      );
      await refreshSharedResources();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to reorder categories');
    } finally {
      setBusy(false);
    }
  };

  const handleSaveResource = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canEditLinks || !token || !configured) return;
    const safeUrl = sanitizeExternalUrl(resUrl);
    if (!safeUrl) {
      setErrorMsg('Please enter a valid http:// or https:// URL.');
      return;
    }
    if (!resCategoryId) {
      setErrorMsg('Select a category for this link.');
      return;
    }

    setBusy(true);
    setErrorMsg(null);
    try {
      if (editingResource) {
        await callEdgeFunction(
          'shared-resources-manage',
          {
            op: 'update_resource',
            resourceId: editingResource.id,
            categoryId: resCategoryId,
            title: resTitle.trim(),
            url: safeUrl,
            description: resDesc.trim(),
            contributorName: resContributor.trim() || null,
          },
          token,
        );
        showNotice(`Updated "${resTitle.trim()}".`);
      } else {
        await callEdgeFunction(
          'shared-resources-manage',
          {
            op: 'create_resource',
            categoryId: resCategoryId,
            title: resTitle.trim(),
            url: safeUrl,
            description: resDesc.trim(),
            contributorName: resContributor.trim() || null,
          },
          token,
        );
        showNotice(`Added "${resTitle.trim()}" to directory.`);
      }
      setResFormOpen(false);
      setEditingResource(null);
      await refreshSharedResources();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to save resource link');
    } finally {
      setBusy(false);
    }
  };

  const handleDeleteResource = async (item: SharedResourceItem) => {
    if (!isAdmin || !token || !configured) return;
    const confirmed = await confirmAction({
      title: 'SHARED_RESOURCES://DELETE_LINK',
      message: `Remove "${item.title}" from Shared Resources?`,
      confirmLabel: 'DELETE LINK',
    });
    if (!confirmed) return;

    setBusy(true);
    setErrorMsg(null);
    try {
      await callEdgeFunction(
        'shared-resources-manage',
        { op: 'delete_resource', resourceId: item.id },
        token,
      );
      await refreshSharedResources();
      showNotice(`Removed "${item.title}".`);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to delete resource');
    } finally {
      setBusy(false);
    }
  };

  const handleMoveResource = async (
    categoryId: string,
    items: SharedResourceItem[],
    index: number,
    direction: -1 | 1,
  ) => {
    if (!canEditLinks || !token || !configured) return;
    const targetIdx = index + direction;
    if (targetIdx < 0 || targetIdx >= items.length) return;
    const nextOrder = [...items];
    const [moved] = nextOrder.splice(index, 1);
    nextOrder.splice(targetIdx, 0, moved);

    setBusy(true);
    setErrorMsg(null);
    try {
      await callEdgeFunction(
        'shared-resources-manage',
        {
          op: 'reorder_resources',
          categoryId,
          orderedIds: nextOrder.map((i) => i.id),
        },
        token,
      );
      await refreshSharedResources();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to reorder links');
    } finally {
      setBusy(false);
    }
  };

  return (
    <section
      aria-labelledby="shared-resources-heading"
      className="space-y-6 border-t border-[#262626] pt-8 font-mono-tech"
    >
      {/* Minimalist Old-Internet Directory Header */}
      <div className="flex flex-col gap-4 border border-[#262626] bg-[#050505] p-4 sm:p-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="min-w-0 flex-1 space-y-2">
            <p className="text-[11px] text-[#8E8E8E]">
              GLOBAL HYPERLINK DIRECTORY // {sortedCategories.length} CATEGORIES ·{' '}
              {sharedResources.length} LINKS
            </p>
            <h2
              id="shared-resources-heading"
              className="font-display text-2xl font-bold text-white sm:text-3xl"
            >
              {sharedResourceDirectory.title || 'Shared Resources'}
            </h2>
            {sharedResourceDirectory.description && (
              <p className="max-w-3xl text-xs leading-relaxed text-[#A3A3A3]">
                {sharedResourceDirectory.description}
              </p>
            )}
          </div>

          {sharedResourceDirectory.ascii_art && (
            <pre className="max-w-full overflow-x-auto border border-[#1F1F1F] bg-black px-3 py-2 text-[10px] leading-tight text-[#D4D4D4] whitespace-pre">
              {sharedResourceDirectory.ascii_art}
            </pre>
          )}
        </div>

        {(isAdmin || canEditLinks) && (
          <div className="flex flex-wrap items-center gap-2 border-t border-[#1F1F1F] pt-3 text-xs">
            {canEditLinks && (
              <button
                type="button"
                disabled={busy || !configured || sortedCategories.length === 0}
                onClick={() => openNewResourceForm()}
                className="inline-flex min-h-8 items-center gap-1.5 bg-white px-3 py-1 font-semibold text-black hover:bg-[#D4D4D4] disabled:opacity-40"
              >
                <Plus className="h-3.5 w-3.5" />
                ADD LINK
              </button>
            )}
            {isAdmin && (
              <>
                <button
                  type="button"
                  disabled={busy || !configured}
                  onClick={openNewCategoryForm}
                  className="inline-flex min-h-8 items-center gap-1.5 border border-[#404040] bg-black px-3 py-1 text-white hover:border-white disabled:opacity-40"
                >
                  <FolderPlus className="h-3.5 w-3.5" />
                  ADD CATEGORY
                </button>
                <button
                  type="button"
                  disabled={busy || !configured}
                  onClick={openDirectoryEditor}
                  className="inline-flex min-h-8 items-center gap-1.5 border border-[#333333] bg-black px-3 py-1 text-[#D4D4D4] hover:border-white hover:text-white disabled:opacity-40"
                >
                  <Pencil className="h-3.5 w-3.5" />
                  EDIT DIRECTORY HEADER
                </button>
              </>
            )}
            {!configured && (
              <span className="text-[11px] text-[#737373]">
                [Connect Supabase to save changes]
              </span>
            )}
          </div>
        )}
      </div>

      {noticeMsg && (
        <div className="border border-white bg-white px-4 py-2 text-xs font-semibold text-black">
          &gt; {noticeMsg}
        </div>
      )}

      {errorMsg && (
        <div className="flex items-center justify-between gap-3 border border-red-500/60 bg-red-500/10 px-4 py-2 text-xs text-red-400">
          <span>ERROR: {errorMsg}</span>
          <button
            type="button"
            onClick={() => setErrorMsg(null)}
            className="shrink-0 underline hover:text-white"
          >
            [dismiss]
          </button>
        </div>
      )}

      {/* Admin: Edit Directory Title / Description / ASCII Art */}
      {isAdmin && editingDir && (
        <form
          onSubmit={handleSaveDirectory}
          className="space-y-3 border border-white bg-[#080808] p-4 text-xs sm:p-5"
        >
          <div className="flex items-center justify-between border-b border-[#262626] pb-2">
            <h3 className="font-semibold text-white">EDIT_DIRECTORY://SHARED_RESOURCES</h3>
            <button
              type="button"
              onClick={() => setEditingDir(false)}
              aria-label="Close directory editor"
              className="p-1 text-[#8E8E8E] hover:text-white"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="min-w-0">
              <label className="block text-[11px] text-[#8E8E8E]">TITLE</label>
              <input
                type="text"
                value={dirTitle}
                onChange={(e) => setDirTitle(e.target.value)}
                className="mt-1 w-full border border-[#333333] bg-black px-3 py-2 text-white focus:border-white focus:outline-none"
                required
              />
            </div>
            <div className="min-w-0">
              <label className="block text-[11px] text-[#8E8E8E]">DESCRIPTION</label>
              <input
                type="text"
                value={dirDesc}
                onChange={(e) => setDirDesc(e.target.value)}
                placeholder="Short directory description"
                className="mt-1 w-full border border-[#333333] bg-black px-3 py-2 text-white focus:border-white focus:outline-none"
              />
            </div>
          </div>
          <div>
            <label className="block text-[11px] text-[#8E8E8E]">ASCII ART (OPTIONAL)</label>
            <textarea
              rows={4}
              value={dirAscii}
              onChange={(e) => setDirAscii(e.target.value)}
              placeholder="Monospace ASCII art header..."
              className="mt-1 w-full border border-[#333333] bg-black p-2.5 font-mono text-[11px] text-white focus:border-white focus:outline-none"
            />
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              type="submit"
              disabled={busy}
              className="min-h-9 bg-white px-4 py-1.5 font-semibold text-black disabled:opacity-40"
            >
              {busy ? 'SAVING...' : 'SAVE HEADER'}
            </button>
            <button
              type="button"
              onClick={() => setEditingDir(false)}
              className="min-h-9 border border-[#333333] px-4 py-1.5 text-[#A3A3A3] hover:text-white"
            >
              CANCEL
            </button>
          </div>
        </form>
      )}

      {/* Admin: Create / Edit Category */}
      {isAdmin && catFormOpen && (
        <form
          onSubmit={handleSaveCategory}
          className="space-y-3 border border-white bg-[#080808] p-4 text-xs sm:p-5"
        >
          <div className="flex items-center justify-between border-b border-[#262626] pb-2">
            <h3 className="font-semibold text-white">
              {editingCategory
                ? `EDIT_CATEGORY:// ${editingCategory.title}`
                : 'NEW_CATEGORY://SHARED_RESOURCES'}
            </h3>
            <button
              type="button"
              onClick={() => {
                setCatFormOpen(false);
                setEditingCategory(null);
              }}
              aria-label="Close category form"
              className="p-1 text-[#8E8E8E] hover:text-white"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="min-w-0">
              <label className="block text-[11px] text-[#8E8E8E]">CATEGORY HEADING</label>
              <input
                type="text"
                value={catTitle}
                onChange={(e) => setCatTitle(e.target.value)}
                placeholder="e.g. TouchDesigner / Shaders"
                className="mt-1 w-full border border-[#333333] bg-black px-3 py-2 text-white focus:border-white focus:outline-none"
                required
              />
            </div>
            <div className="min-w-0">
              <label className="block text-[11px] text-[#8E8E8E]">DESCRIPTION (OPTIONAL)</label>
              <input
                type="text"
                value={catDesc}
                onChange={(e) => setCatDesc(e.target.value)}
                placeholder="Category notes..."
                className="mt-1 w-full border border-[#333333] bg-black px-3 py-2 text-white focus:border-white focus:outline-none"
              />
            </div>
          </div>
          <div>
            <label className="block text-[11px] text-[#8E8E8E]">CATEGORY ASCII ART (OPTIONAL)</label>
            <textarea
              rows={3}
              value={catAscii}
              onChange={(e) => setCatAscii(e.target.value)}
              placeholder="Optional ASCII divider or glyph..."
              className="mt-1 w-full border border-[#333333] bg-black p-2.5 font-mono text-[11px] text-white focus:border-white focus:outline-none"
            />
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              type="submit"
              disabled={busy}
              className="min-h-9 bg-white px-4 py-1.5 font-semibold text-black disabled:opacity-40"
            >
              {busy ? 'SAVING...' : editingCategory ? 'SAVE CATEGORY' : 'CREATE CATEGORY'}
            </button>
            <button
              type="button"
              onClick={() => {
                setCatFormOpen(false);
                setEditingCategory(null);
              }}
              className="min-h-9 border border-[#333333] px-4 py-1.5 text-[#A3A3A3] hover:text-white"
            >
              CANCEL
            </button>
          </div>
        </form>
      )}

      {/* Admin + Contributor: Add / Edit Resource Link */}
      {canEditLinks && resFormOpen && (
        <form
          onSubmit={handleSaveResource}
          className="space-y-3 border border-white bg-[#080808] p-4 text-xs sm:p-5"
        >
          <div className="flex items-center justify-between border-b border-[#262626] pb-2">
            <h3 className="font-semibold text-white">
              {editingResource ? `EDIT_LINK:// ${editingResource.title}` : 'ADD_LINK://SHARED_RESOURCES'}
            </h3>
            <button
              type="button"
              onClick={() => {
                setResFormOpen(false);
                setEditingResource(null);
              }}
              aria-label="Close link form"
              className="p-1 text-[#8E8E8E] hover:text-white"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="min-w-0">
              <label className="block text-[11px] text-[#8E8E8E]">CATEGORY</label>
              <select
                value={resCategoryId}
                onChange={(e) => setResCategoryId(e.target.value)}
                className="mt-1 w-full max-w-full border border-[#333333] bg-black px-3 py-2 text-white focus:border-white focus:outline-none"
                required
              >
                {sortedCategories.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.title}
                  </option>
                ))}
              </select>
            </div>
            <div className="min-w-0">
              <label className="block text-[11px] text-[#8E8E8E]">LINK TITLE</label>
              <input
                type="text"
                value={resTitle}
                onChange={(e) => setResTitle(e.target.value)}
                placeholder="Resource name"
                className="mt-1 w-full border border-[#333333] bg-black px-3 py-2 text-white focus:border-white focus:outline-none"
                required
              />
            </div>
            <div className="min-w-0">
              <label className="block text-[11px] text-[#8E8E8E]">URL (HTTP/HTTPS)</label>
              <input
                type="url"
                value={resUrl}
                onChange={(e) => setResUrl(e.target.value)}
                placeholder="https://..."
                className="mt-1 w-full border border-[#333333] bg-black px-3 py-2 text-white focus:border-white focus:outline-none"
                required
              />
            </div>
            <div className="min-w-0">
              <label className="block text-[11px] text-[#8E8E8E]">CONTRIBUTOR (OPTIONAL)</label>
              <input
                type="text"
                value={resContributor}
                onChange={(e) => setResContributor(e.target.value)}
                placeholder="Alias or collective node"
                className="mt-1 w-full border border-[#333333] bg-black px-3 py-2 text-white focus:border-white focus:outline-none"
              />
            </div>
          </div>
          <div>
            <label className="block text-[11px] text-[#8E8E8E]">DESCRIPTION (OPTIONAL)</label>
            <textarea
              rows={2}
              value={resDesc}
              onChange={(e) => setResDesc(e.target.value)}
              placeholder="Brief notes on what this link contains..."
              className="mt-1 w-full border border-[#333333] bg-black p-2.5 text-white focus:border-white focus:outline-none"
            />
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              type="submit"
              disabled={busy}
              className="min-h-9 bg-white px-4 py-1.5 font-semibold text-black disabled:opacity-40"
            >
              {busy ? 'SAVING...' : editingResource ? 'SAVE LINK' : 'ADD LINK'}
            </button>
            <button
              type="button"
              onClick={() => {
                setResFormOpen(false);
                setEditingResource(null);
              }}
              className="min-h-9 border border-[#333333] px-4 py-1.5 text-[#A3A3A3] hover:text-white"
            >
              CANCEL
            </button>
          </div>
        </form>
      )}

      {/* Multi-Column Old-Internet Hyperlink Directory */}
      {sortedCategories.length === 0 ? (
        <div className="border border-[#262626] bg-[#050505] p-6 text-xs text-[#737373]">
          &gt; No resource categories added yet.
          {isAdmin && ' Click ADD CATEGORY above to create the first section.'}
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
          {sortedCategories.map((cat, catIdx) => {
            const items = resourcesByCategory.get(cat.id) ?? [];
            return (
              <div
                key={cat.id}
                className="flex min-w-0 flex-col border border-[#262626] bg-[#050505] text-xs"
              >
                {/* Category Header */}
                <div className="border-b border-[#262626] bg-[#0A0A0A] p-4">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0 flex-1">
                      <span className="text-[10px] text-[#737373]">
                        [{String(catIdx + 1).padStart(2, '0')}] // {items.length}{' '}
                        {items.length === 1 ? 'LINK' : 'LINKS'}
                      </span>
                      <h3 className="mt-1 wrap-break-word font-display text-lg font-bold text-white">
                        {cat.title}
                      </h3>
                    </div>

                    <div className="flex shrink-0 items-center gap-1">
                      {canEditLinks && (
                        <button
                          type="button"
                          disabled={busy || !configured}
                          onClick={() => openNewResourceForm(cat.id)}
                          title={`Add link to ${cat.title}`}
                          aria-label={`Add link to ${cat.title}`}
                          className="min-h-7 border border-[#333333] px-2 py-0.5 text-[10px] text-white hover:bg-white hover:text-black disabled:opacity-40"
                        >
                          +LINK
                        </button>
                      )}
                      {isAdmin && (
                        <>
                          <button
                            type="button"
                            disabled={busy || catIdx === 0 || !configured}
                            onClick={() => handleMoveCategory(catIdx, -1)}
                            title="Move category up"
                            aria-label={`Move category ${cat.title} up`}
                            className="p-1 text-[#737373] hover:text-white disabled:opacity-25"
                          >
                            <ArrowUp className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            disabled={
                              busy || catIdx === sortedCategories.length - 1 || !configured
                            }
                            onClick={() => handleMoveCategory(catIdx, 1)}
                            title="Move category down"
                            aria-label={`Move category ${cat.title} down`}
                            className="p-1 text-[#737373] hover:text-white disabled:opacity-25"
                          >
                            <ArrowDown className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            disabled={busy || !configured}
                            onClick={() => openEditCategoryForm(cat)}
                            title={`Edit category ${cat.title}`}
                            aria-label={`Edit category ${cat.title}`}
                            className="p-1 text-[#737373] hover:text-white disabled:opacity-40"
                          >
                            <Pencil className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            disabled={busy || !configured}
                            onClick={() => handleDeleteCategory(cat)}
                            title={`Delete category ${cat.title}`}
                            aria-label={`Delete category ${cat.title}`}
                            className="p-1 text-[#737373] hover:text-white disabled:opacity-40"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </>
                      )}
                    </div>
                  </div>

                  {cat.ascii_art && (
                    <pre className="mt-2 max-w-full overflow-x-auto border border-[#1F1F1F] bg-black px-2.5 py-1.5 text-[10px] leading-tight text-[#A3A3A3] whitespace-pre">
                      {cat.ascii_art}
                    </pre>
                  )}

                  {cat.description && (
                    <p className="mt-2 wrap-break-word text-[11px] leading-relaxed text-[#A3A3A3]">
                      {cat.description}
                    </p>
                  )}
                </div>

                {/* Hyperlink List */}
                <ul className="flex-1 divide-y divide-[#1A1A1A]">
                  {items.length === 0 ? (
                    <li className="px-4 py-4 text-[11px] text-[#737373]">
                      &gt; Empty category.
                    </li>
                  ) : (
                    items.map((item, idx) => {
                      const safeUrl = sanitizeExternalUrl(item.url);
                      const host = getExternalUrlHost(item.url);
                      return (
                        <li
                          key={item.id}
                          className="group flex flex-col gap-1.5 px-4 py-3 hover:bg-[#0A0A0A]"
                        >
                          <div className="flex items-start justify-between gap-2">
                            <div className="min-w-0 flex-1">
                              {safeUrl ? (
                                <a
                                  href={safeUrl}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="inline-flex max-w-full items-start gap-1.5 wrap-break-word font-semibold text-white underline decoration-[#525252] underline-offset-3 hover:decoration-white"
                                >
                                  <span className="shrink-0 text-[11px] text-[#737373] no-underline">
                                    [{String(idx + 1).padStart(2, '0')}]
                                  </span>
                                  <span className="min-w-0 wrap-break-word">{item.title}</span>
                                  <ExternalLink className="mt-0.5 h-3 w-3 shrink-0 text-[#8E8E8E]" />
                                </a>
                              ) : (
                                <span className="font-semibold text-[#A3A3A3]">
                                  [{String(idx + 1).padStart(2, '0')}] {item.title}
                                </span>
                              )}

                              {host && (
                                <p className="mt-0.5 break-all text-[10px] text-[#737373]">
                                  {host}
                                  {item.contributor_name ? ` · added by ${item.contributor_name}` : ''}
                                </p>
                              )}
                            </div>

                            {(canEditLinks || isAdmin) && (
                              <div className="flex shrink-0 items-center gap-0.5">
                                {canEditLinks && (
                                  <>
                                    <button
                                      type="button"
                                      disabled={busy || idx === 0 || !configured}
                                      onClick={() => handleMoveResource(cat.id, items, idx, -1)}
                                      title="Move link up"
                                      aria-label={`Move ${item.title} up`}
                                      className="p-1 text-[#737373] hover:text-white disabled:opacity-25"
                                    >
                                      <ArrowUp className="h-3 w-3" />
                                    </button>
                                    <button
                                      type="button"
                                      disabled={busy || idx === items.length - 1 || !configured}
                                      onClick={() => handleMoveResource(cat.id, items, idx, 1)}
                                      title="Move link down"
                                      aria-label={`Move ${item.title} down`}
                                      className="p-1 text-[#737373] hover:text-white disabled:opacity-25"
                                    >
                                      <ArrowDown className="h-3 w-3" />
                                    </button>
                                    <button
                                      type="button"
                                      disabled={busy || !configured}
                                      onClick={() => openEditResourceForm(item)}
                                      title={`Edit ${item.title}`}
                                      aria-label={`Edit ${item.title}`}
                                      className="p-1 text-[#737373] hover:text-white disabled:opacity-40"
                                    >
                                      <Pencil className="h-3 w-3" />
                                    </button>
                                  </>
                                )}
                                {isAdmin && (
                                  <button
                                    type="button"
                                    disabled={busy || !configured}
                                    onClick={() => handleDeleteResource(item)}
                                    title={`Delete ${item.title}`}
                                    aria-label={`Delete ${item.title}`}
                                    className="p-1 text-[#737373] hover:text-white disabled:opacity-40"
                                  >
                                    <Trash2 className="h-3 w-3" />
                                  </button>
                                )}
                              </div>
                            )}
                          </div>

                          {item.description && (
                            <p className="wrap-break-word text-[11px] leading-relaxed text-[#A3A3A3]">
                              {item.description}
                            </p>
                          )}
                        </li>
                      );
                    })
                  )}
                </ul>
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}
