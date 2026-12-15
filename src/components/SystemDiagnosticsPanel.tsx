import { AlertTriangle, CheckCircle2, RefreshCw, XCircle } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { useCollectiveSession } from '../lib/sessionContext';
import { DiagnosticCheck, isSupabaseConfigured, runSupabaseDiagnostics } from '../lib/supabaseClient';

export function SystemDiagnosticsPanel() {
  const { token, session } = useCollectiveSession();
  const [checks, setChecks] = useState<DiagnosticCheck[]>([]);
  const [running, setRunning] = useState(false);

  const isAuthorizedAdmin = session.role === 'admin' && Boolean(token);

  const runChecks = useCallback(async () => {
    if (!isAuthorizedAdmin) {
      setChecks([
        {
          id: 'admin-auth',
          label: 'Administrator Authorization',
          status: 'error',
          detail: 'Administrator session required.',
        },
      ]);
      return;
    }
    setRunning(true);
    try {
      const results = await runSupabaseDiagnostics(token, session.role);
      setChecks(results);
    } finally {
      setRunning(false);
    }
  }, [isAuthorizedAdmin, session.role, token]);

  useEffect(() => {
    runChecks();
  }, [runChecks]);

  if (!isAuthorizedAdmin) {
    return (
      <div className="border border-red-500/60 bg-red-500/10 p-6 font-mono-tech text-xs text-red-400">
        ERROR: Administrator authorization is required to access System Diagnostics.
      </div>
    );
  }

  return (
    <div className="space-y-6 font-mono-tech">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-[#262626] pb-4">
        <div>
          <p className="text-[11px] text-[#8E8E8E]">
            ADMIN_ONLY // INFRASTRUCTURE HEALTH &amp; CONNECTION PROBE
          </p>
          <h2 className="mt-1 font-display text-2xl font-bold text-white">System Diagnostics</h2>
        </div>

        <button
          type="button"
          onClick={runChecks}
          disabled={running}
          className="flex items-center gap-2 border border-[#404040] bg-black px-3.5 py-2 text-xs text-white hover:bg-white hover:text-black disabled:opacity-50"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${running ? 'animate-spin' : ''}`} />
          {running ? 'PROBING...' : 'RE-RUN DIAGNOSTICS'}
        </button>
      </div>

      <div className="border border-[#333333] bg-[#050505] p-4 text-xs sm:p-5">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#262626] pb-3">
          <span className="font-semibold text-white">DIAGNOSTIC_REPORT://BACKEND</span>
          {isSupabaseConfigured ? (
            <span className="flex items-center gap-1.5 text-white">
              <CheckCircle2 className="h-4 w-4 shrink-0" />
              BACKEND CONNECTED
            </span>
          ) : (
            <span className="flex items-center gap-1.5 text-amber-300">
              <AlertTriangle className="h-4 w-4 shrink-0" />
              SYSTEM_STATUS: CONFIGURATION_REQUIRED
            </span>
          )}
        </div>

        <ul className="divide-y divide-[#1F1F1F]">
          {checks.map((c) => (
            <li
              key={c.id}
              className="flex min-w-0 flex-col gap-1 py-3 sm:flex-row sm:items-center sm:justify-between sm:gap-4"
            >
              <div className="flex min-w-0 items-center gap-2.5">
                {c.status === 'ok' ? (
                  <CheckCircle2 className="h-4 w-4 shrink-0 text-white" />
                ) : c.status === 'missing' ? (
                  <AlertTriangle className="h-4 w-4 shrink-0 text-amber-300" />
                ) : (
                  <XCircle className="h-4 w-4 shrink-0 text-red-400" />
                )}
                <span className="wrap-break-word font-semibold text-white">{c.label}</span>
              </div>
              <span className="min-w-0 wrap-break-word text-[#A3A3A3] sm:text-right">
                {c.detail}
              </span>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}
