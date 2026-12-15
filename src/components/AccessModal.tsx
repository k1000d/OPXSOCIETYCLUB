import { AlertTriangle, Lock, LogOut, ShieldCheck, Unlock, X } from 'lucide-react';
import React, { useState } from 'react';
import { usePlatformData } from '../lib/platformDataContext';
import { useCollectiveSession } from '../lib/sessionContext';

interface AccessModalProps {
  open: boolean;
  onClose: () => void;
  onNavigateAdmin: () => void;
}

export function AccessModal({
  open,
  onClose,
  onNavigateAdmin,
}: AccessModalProps) {
  const { configured } = usePlatformData();
  const { session, unlockContributor, unlockAdmin, signOut } = useCollectiveSession();
  const [mode, setMode] = useState<'contributor' | 'admin'>('contributor');
  const [secretInput, setSecretInput] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!open) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!secretInput.trim()) return;
    setBusy(true);
    setError(null);
    try {
      if (mode === 'contributor') {
        await unlockContributor(secretInput.trim());
        setSecretInput('');
        onClose();
      } else {
        await unlockAdmin(secretInput.trim());
        setSecretInput('');
        onClose();
        onNavigateAdmin();
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Verification failed');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 p-3 font-mono-tech sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="access-modal-title"
    >
      <div className="max-h-[90vh] w-full max-w-md overflow-y-auto border border-white bg-black p-4 sm:p-6">
        <div className="flex items-center justify-between gap-2 border-b border-[#262626] pb-3">
          <h2 id="access-modal-title" className="min-w-0 truncate text-xs font-semibold text-white">
            OPX_SESSION://ACCESS_CONTROL
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close access dialog"
            className="shrink-0 border border-[#333333] p-1.5 text-[#8E8E8E] hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="mt-4 border border-[#262626] bg-[#080808] p-3 text-xs">
          <div className="flex items-center justify-between">
            <span className="text-[#8E8E8E]">ACTIVE ROLE:</span>
            <span className="font-semibold text-white uppercase">[{session.role}]</span>
          </div>
          {session.role !== 'public' && (
            <button
              type="button"
              onClick={() => {
                signOut();
                onClose();
              }}
              className="mt-2 flex w-full items-center justify-center gap-2 border border-[#404040] py-1.5 text-white hover:bg-white hover:text-black transition-colors"
            >
              <LogOut className="h-3.5 w-3.5" />
              LOCK SESSION (SIGN OUT)
            </button>
          )}
        </div>

        {!configured ? (
          <div className="mt-4 border border-amber-500/40 bg-amber-500/10 p-4 text-xs text-amber-200">
            <div className="flex items-start gap-2">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-300" />
              <div className="space-y-2">
                <p className="font-semibold">CONFIGURATION_REQUIRED</p>
                <p className="text-amber-200/80">
                  Access codes are verified server-side. Connect backend infrastructure to unlock
                  Contributor or Administrator access.
                </p>
              </div>
            </div>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="mt-5 space-y-4">
            <div className="grid grid-cols-2 border border-[#333333] bg-black p-0.5 text-xs">
              <button
                type="button"
                onClick={() => {
                  setMode('contributor');
                  setError(null);
                }}
                className={`flex items-center justify-center gap-1.5 py-2 transition-colors ${
                  mode === 'contributor' ? 'bg-white text-black font-semibold' : 'text-[#8E8E8E]'
                }`}
              >
                <Unlock className="h-3.5 w-3.5" />
                CONTRIBUTOR
              </button>
              <button
                type="button"
                onClick={() => {
                  setMode('admin');
                  setError(null);
                }}
                className={`flex items-center justify-center gap-1.5 py-2 transition-colors ${
                  mode === 'admin' ? 'bg-white text-black font-semibold' : 'text-[#8E8E8E]'
                }`}
              >
                <ShieldCheck className="h-3.5 w-3.5" />
                ADMIN
              </button>
            </div>

            <div>
              <label htmlFor="access-secret-input" className="block text-xs text-[#8E8E8E]">
                {mode === 'contributor' ? 'SHARED CONTRIBUTOR CODE' : 'ADMINISTRATOR PASSWORD'}
              </label>
              <input
                id="access-secret-input"
                type="password"
                value={secretInput}
                onChange={(e) => setSecretInput(e.target.value)}
                placeholder={mode === 'contributor' ? 'Enter contributor code' : 'Enter admin password'}
                autoComplete="off"
                className="mt-1.5 w-full border border-[#404040] bg-black px-3 py-2 text-sm text-white focus:border-white focus:outline-none"
                required
              />
            </div>

            {error && (
              <p className="border border-white/40 bg-[#141414] px-3 py-2 text-xs text-white">
                ERROR: {error}
              </p>
            )}

            <button
              type="submit"
              disabled={busy}
              className="flex w-full items-center justify-center gap-2 bg-white px-4 py-2.5 text-xs font-semibold text-black hover:bg-[#D4D4D4] disabled:opacity-50"
            >
              <Lock className="h-3.5 w-3.5" />
              {busy
                ? 'VERIFYING ON SERVER...'
                : mode === 'contributor'
                  ? 'UNLOCK CONTRIBUTOR UPLOAD'
                  : 'AUTHENTICATE ADMINISTRATOR'}
            </button>
          </form>
        )}
      </div>
    </div>
  );
}
