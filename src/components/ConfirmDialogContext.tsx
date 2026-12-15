import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { AlertTriangle, X } from 'lucide-react';

export interface ConfirmOptions {
  title?: string;
  message: string;
  confirmLabel?: string;
  cancelLabel?: string;
}

type ConfirmFn = (options: ConfirmOptions | string) => Promise<boolean>;

const ConfirmContext = createContext<ConfirmFn | null>(null);

export function ConfirmProvider({ children }: { children: React.ReactNode }) {
  const [request, setRequest] = useState<ConfirmOptions | null>(null);
  const resolverRef = useRef<((value: boolean) => void) | null>(null);

  const confirm = useCallback<ConfirmFn>((options) => {
    const normalized: ConfirmOptions =
      typeof options === 'string' ? { message: options } : options;

    if (resolverRef.current) {
      resolverRef.current(false);
    }

    setRequest(normalized);
    return new Promise<boolean>((resolve) => {
      resolverRef.current = resolve;
    });
  }, []);

  const finish = useCallback((accepted: boolean) => {
    const resolve = resolverRef.current;
    resolverRef.current = null;
    setRequest(null);
    if (resolve) resolve(accepted);
  }, []);

  useEffect(() => {
    if (!request) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') finish(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [request, finish]);

  return (
    <ConfirmContext.Provider value={confirm}>
      {children}

      {request && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 p-3 font-mono-tech sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="confirm-dialog-title"
          onClick={() => finish(false)}
        >
          <div
            className="max-h-[90vh] w-full max-w-md overflow-y-auto border border-white bg-black"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between gap-2 border-b border-[#262626] bg-[#0A0A0A] px-4 py-3 sm:px-5">
              <span
                id="confirm-dialog-title"
                className="flex min-w-0 items-center gap-2 wrap-break-word text-xs font-semibold text-white"
              >
                <AlertTriangle className="h-3.5 w-3.5 shrink-0 text-white" aria-hidden="true" />
                <span className="min-w-0 wrap-break-word">
                  {request.title || 'OPX_SYSTEM://CONFIRM_ACTION'}
                </span>
              </span>
              <button
                type="button"
                onClick={() => finish(false)}
                aria-label="Cancel confirmation"
                className="shrink-0 border border-[#333333] p-1.5 text-[#8E8E8E] hover:text-white"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>

            <div className="wrap-break-word p-4 text-xs leading-relaxed text-[#D4D4D4] sm:p-5">
              {request.message}
            </div>

            <div className="flex flex-wrap items-center justify-end gap-2 border-t border-[#262626] px-4 py-3 text-xs sm:px-5">
              <button
                type="button"
                onClick={() => finish(false)}
                className="min-h-9 border border-[#404040] bg-black px-4 py-1.5 text-[#D4D4D4] hover:border-white hover:text-white"
              >
                {request.cancelLabel || 'CANCEL'}
              </button>
              <button
                type="button"
                onClick={() => finish(true)}
                className="min-h-9 bg-white px-4 py-1.5 font-semibold text-black hover:bg-[#D4D4D4]"
              >
                {request.confirmLabel || 'CONFIRM'}
              </button>
            </div>
          </div>
        </div>
      )}
    </ConfirmContext.Provider>
  );
}

export function useConfirm(): ConfirmFn {
  const ctx = useContext(ConfirmContext);
  if (!ctx) throw new Error('useConfirm must be used inside ConfirmProvider');
  return ctx;
}
