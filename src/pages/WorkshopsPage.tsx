import { Lock, QrCode, X } from 'lucide-react';
import QRCode from 'qrcode';
import React, { useEffect, useState } from 'react';
import { FileExplorer } from '../components/FileExplorer';
import { SharedResourcesDirectory } from '../components/SharedResourcesDirectory';
import { usePlatformData } from '../lib/platformDataContext';
import { useCollectiveSession } from '../lib/sessionContext';
import { Workshop } from '../types/platform';

interface WorkshopsPageProps {
  initialSlug?: string | null;
  onOpenUpload: (folderId: string) => void;
  onOpenAccess: () => void;
}

export function WorkshopsPage({
  initialSlug = null,
  onOpenUpload,
  onOpenAccess,
}: WorkshopsPageProps) {
  const { configured, workshops, folders, refreshAll } = usePlatformData();
  const { session, unlockWorkshop } = useCollectiveSession();

  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [qrModalWorkshop, setQrModalWorkshop] = useState<Workshop | null>(null);
  const [qrDataUrl, setQrDataUrl] = useState<string>('');
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [unlockTargetId, setUnlockTargetId] = useState<string>('');
  const [workshopCode, setWorkshopCode] = useState<string>('');
  const [unlockError, setUnlockError] = useState<string | null>(null);

  const activeWorkshop =
    (initialSlug ? workshops.find((w) => w.slug === initialSlug) : null) ??
    workshops.find((w) => w.id === selectedId) ??
    workshops[0] ??
    null;

  useEffect(() => {
    if (!qrModalWorkshop) return;
    const shareUrl = `${window.location.origin}${window.location.pathname}#/workshops/${qrModalWorkshop.slug}`;
    QRCode.toDataURL(shareUrl, {
      width: 280,
      margin: 2,
      color: { dark: '#FFFFFF', light: '#000000' },
    })
      .then((url) => setQrDataUrl(url))
      .catch(() => setQrDataUrl(''));
  }, [qrModalWorkshop]);

  const handleCopyUrl = async (ws: Workshop) => {
    const shareUrl = `${window.location.origin}${window.location.pathname}#/workshops/${ws.slug}`;
    await navigator.clipboard.writeText(shareUrl).catch(() => {});
    setCopiedId(ws.id);
    window.setTimeout(() => setCopiedId(null), 2500);
  };

  const handleUnlockWorkshop = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!unlockTargetId || !workshopCode.trim()) return;
    setUnlockError(null);
    try {
      await unlockWorkshop(unlockTargetId, workshopCode.trim());
      setWorkshopCode('');
      setUnlockTargetId('');
      await refreshAll();
    } catch (err) {
      setUnlockError(err instanceof Error ? err.message : 'Invalid workshop code');
    }
  };

  const rootFolder = activeWorkshop
    ? folders.find((f) => f.id === activeWorkshop.root_folder_id) ??
      folders.find((f) => f.workshop_id === activeWorkshop.id && f.path.split('/').length === 3)
    : null;

  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-[#262626] pb-5">
        <div className="min-w-0">
          <p className="font-mono-tech text-[11px] text-[#8E8E8E]">
            DIRECTORY-BASED PEDAGOGY // SHARED ASSETS
          </p>
          <h1 className="mt-1 font-display text-3xl font-bold text-white sm:text-4xl">Workshops</h1>
        </div>

        {configured && (
          <form onSubmit={handleUnlockWorkshop} className="flex w-full min-w-0 flex-wrap items-center gap-2 font-mono-tech text-xs sm:w-auto">
            <select
              aria-label="Select restricted workshop to unlock"
              value={unlockTargetId}
              onChange={(e) => setUnlockTargetId(e.target.value)}
              className="min-h-9 w-full max-w-full min-w-0 border border-[#333333] bg-black px-3 py-1.5 text-white sm:w-auto"
            >
              <option value="">Unlock protected workshop...</option>
              {workshops.map((w) => (
                <option key={w.id} value={w.id}>
                  {w.is_public ? `[PUBLIC] ${w.title}` : `[RESTRICTED] ${w.title}`}
                </option>
              ))}
            </select>
            {unlockTargetId && (
              <>
                <input
                  type="password"
                  value={workshopCode}
                  onChange={(e) => setWorkshopCode(e.target.value)}
                  placeholder="Access code"
                  className="min-h-9 w-full border border-[#333333] bg-black px-3 py-1.5 text-white sm:w-auto"
                  required
                />
                <button
                  type="submit"
                  className="min-h-9 bg-white px-3 py-1.5 font-semibold text-black"
                >
                  UNLOCK
                </button>
              </>
            )}
          </form>
        )}
      </div>

      {unlockError && (
        <p className="border border-white/40 bg-[#141414] px-4 py-2 font-mono-tech text-xs text-white">
          ERROR: {unlockError}
        </p>
      )}

      {/* Workshop Index Table/List */}
      <div className="divide-y divide-[#262626] border border-[#262626] bg-[#050505] font-mono-tech text-xs">
        {workshops.map((ws) => {
          const isSelected = activeWorkshop?.id === ws.id;
          const unlocked =
            ws.is_public ||
            session.unlockedWorkshops.includes(ws.id) ||
            session.role === 'admin' ||
            session.role === 'contributor';
          return (
            <div
              key={ws.id}
              className={`flex flex-col gap-4 p-5 transition-colors md:flex-row md:items-center md:justify-between ${
                isSelected ? 'bg-[#0E0E0E]' : 'hover:bg-[#0A0A0A]'
              }`}
            >
              <button
                type="button"
                onClick={() => setSelectedId(ws.id)}
                className="min-w-0 flex-1 text-left"
              >
                <div className="flex flex-wrap items-center gap-3 text-[11px] text-[#8E8E8E]">
                  <span>[{ws.workshop_date}]</span>
                  <span>{ws.is_public ? 'PUBLIC' : unlocked ? 'UNLOCKED' : 'RESTRICTED'}</span>
                  {isSelected && <span className="bg-white px-1.5 text-black font-semibold">ACTIVE</span>}
                </div>
                <h2 className="mt-1.5 wrap-break-word font-display text-lg font-bold text-white underline decoration-[#404040] underline-offset-4 sm:text-xl">
                  {ws.title}
                </h2>
                <p className="mt-1.5 max-w-3xl text-xs leading-relaxed text-[#A3A3A3]">
                  {ws.description}
                </p>
              </button>

              <div className="flex flex-wrap items-center gap-3 shrink-0 sm:gap-4">
                <button
                  type="button"
                  onClick={() => handleCopyUrl(ws)}
                  className="min-h-8 text-[#D4D4D4] underline decoration-[#525252] hover:text-white"
                >
                  {copiedId === ws.id ? '[COPIED]' : '[SHARE URL]'}
                </button>
                <button
                  type="button"
                  onClick={() => setQrModalWorkshop(ws)}
                  className="flex min-h-8 items-center gap-1.5 border border-[#404040] px-3 py-1.5 text-white hover:bg-white hover:text-black"
                >
                  <QrCode className="h-3.5 w-3.5" />
                  QR
                </button>
              </div>
            </div>
          );
        })}
      </div>

      {/* Selected Workshop Directory Explorer */}
      {activeWorkshop && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3 border border-[#262626] bg-[#080808] px-5 py-3 font-mono-tech">
            <div>
              <p className="text-[11px] text-[#8E8E8E]">
                MOUNTED WORKSHOP // {activeWorkshop.workshop_date}
              </p>
              <h2 className="mt-0.5 font-display text-xl font-bold text-white">
                {activeWorkshop.title}
              </h2>
            </div>
            {!activeWorkshop.is_public && (
              <span className="flex items-center gap-1.5 text-xs text-white">
                <Lock className="h-3.5 w-3.5" />
                {session.unlockedWorkshops.includes(activeWorkshop.id) ||
                session.role === 'admin' ||
                session.role === 'contributor'
                  ? 'ACCESS GRANTED'
                  : 'ACCESS CODE PROTECTED'}
              </span>
            )}
          </div>

          {!activeWorkshop.is_public &&
          !session.unlockedWorkshops.includes(activeWorkshop.id) &&
          session.role !== 'admin' &&
          session.role !== 'contributor' ? (
            <div className="border border-[#404040] bg-[#080808] p-6 font-mono-tech text-xs">
              <p className="flex items-center gap-2 font-semibold text-white">
                <Lock className="h-4 w-4" />
                WORKSHOP ACCESS CODE REQUIRED
              </p>
              <p className="mt-2 text-[#A3A3A3]">
                Enter the workshop access code for{' '}
                <span className="text-white">{activeWorkshop.title}</span> to browse folders and
                download workshop files.
              </p>
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  if (!workshopCode.trim()) return;
                  setUnlockError(null);
                  try {
                    await unlockWorkshop(activeWorkshop.id, workshopCode.trim());
                    setWorkshopCode('');
                    await refreshAll();
                  } catch (err) {
                    setUnlockError(err instanceof Error ? err.message : 'Invalid workshop code');
                  }
                }}
                className="mt-4 flex flex-wrap gap-2"
              >
                <input
                  type="password"
                  value={workshopCode}
                  onChange={(e) => setWorkshopCode(e.target.value)}
                  placeholder="Enter workshop code"
                  className="min-h-9 w-full border border-[#404040] bg-black px-3 py-1.5 text-white focus:border-white focus:outline-none sm:w-auto"
                  required
                />
                <button type="submit" className="min-h-9 bg-white px-4 py-1.5 font-semibold text-black">
                  UNLOCK WORKSHOP
                </button>
                <button
                  type="button"
                  onClick={onOpenAccess}
                  className="min-h-9 border border-[#404040] px-3 py-1.5 text-[#D4D4D4] hover:text-white"
                >
                  CONTRIBUTOR / ADMIN LOGIN
                </button>
              </form>
            </div>
          ) : (
            <FileExplorer
              rootFolderPathPrefix={rootFolder?.path || `/WORKSHOPS/${activeWorkshop.slug}`}
              initialFolderId={rootFolder?.id || null}
              onOpenUpload={onOpenUpload}
              onOpenAccess={onOpenAccess}
            />
          )}
        </div>
      )}

      {/* Global Collaborative Shared Resources Directory */}
      <SharedResourcesDirectory />

      {qrModalWorkshop && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 p-3 font-mono-tech sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Workshop QR Code"
        >
          <div className="max-h-[90vh] w-full max-w-sm overflow-y-auto border border-white bg-black p-4 text-center sm:p-6">
            <div className="flex items-center justify-between border-b border-[#262626] pb-3">
              <h3 className="text-xs font-semibold text-white">WORKSHOP_QR://</h3>
              <button
                type="button"
                onClick={() => setQrModalWorkshop(null)}
                aria-label="Close QR dialog"
                className="p-1.5 text-[#8E8E8E] hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <p className="mt-4 wrap-break-word text-xs text-white">{qrModalWorkshop.title}</p>
            {qrDataUrl && (
              <img
                src={qrDataUrl}
                alt={`QR code for ${qrModalWorkshop.title}`}
                className="mx-auto mt-4 h-auto max-w-full border border-[#262626]"
              />
            )}
            <p className="mt-3 break-all text-[10px] text-[#737373]">
              {`${window.location.origin}${window.location.pathname}#/workshops/${qrModalWorkshop.slug}`}
            </p>
          </div>
        </div>
      )}
    </div>
  );
}
