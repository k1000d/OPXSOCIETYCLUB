import { AlertTriangle, CheckCircle2, HardDrive, OctagonAlert, RefreshCw } from 'lucide-react';
import { formatMB, formatTimestamp } from '../lib/formatters';
import { usePlatformData } from '../lib/platformDataContext';

interface StorageMonitorProps {
  compact?: boolean;
}

export function StorageMonitor({ compact = false }: StorageMonitorProps) {
  const { configured, storageStats, statsRefreshing, storageError, refreshStorageStats } =
    usePlatformData();

  if (!configured) {
    return (
      <div className="border border-[#333333] bg-[#050505] p-4 font-mono-tech text-xs">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#262626] pb-2">
          <span className="flex items-center gap-2 font-semibold text-white">
            <HardDrive className="h-3.5 w-3.5 text-[#8E8E8E]" aria-hidden="true" />
            COLLECTIVE_STORAGE://
          </span>
          <span className="flex items-center gap-1.5 text-amber-300">
            <AlertTriangle className="h-3.5 w-3.5" aria-hidden="true" />
            SYSTEM_STATUS: CONFIGURATION_REQUIRED
          </span>
        </div>
        <div className="mt-3 text-[#8E8E8E]">
          Cloud storage connection is not configured. Storage telemetry is not simulated.
        </div>
      </div>
    );
  }

  if (storageError && !storageStats) {
    return (
      <div className="border border-red-500/50 bg-red-500/10 p-4 font-mono-tech text-xs text-red-300">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span>COLLECTIVE_STORAGE:// TELEMETRY_ERROR: {storageError}</span>
          <button
            type="button"
            onClick={() => refreshStorageStats()}
            className="border border-red-400/50 px-2.5 py-1 text-white hover:bg-red-500/20"
          >
            RETRY
          </button>
        </div>
      </div>
    );
  }

  if (!storageStats) {
    return (
      <div className="border border-[#262626] bg-[#050505] p-4 font-mono-tech text-xs text-[#8E8E8E]">
        COLLECTIVE_STORAGE:// QUERYING CLOUD METADATA...
      </div>
    );
  }

  const quota = Math.max(storageStats.quota_bytes, 1);
  const used = storageStats.used_bytes + (storageStats.reserved_bytes || 0);
  const pct = Math.min(100, (used / quota) * 100);
  const isFull = storageStats.remaining_bytes <= 0 || pct >= 100;
  const isCritical = pct >= 95;
  const isWarning = pct >= 80 && pct < 95;

  const barColor = isCritical ? '#EF4444' : isWarning ? '#EAB308' : '#FFFFFF';

  const statusText = isFull
    ? 'STORAGE_FULL_UPLOADS_LOCKED'
    : isCritical
      ? 'STORAGE_CRITICAL_95_PLUS'
      : isWarning
        ? 'STORAGE_WARNING_80_PLUS'
        : 'STORAGE_AVAILABLE';

  const segmentsTotal = 28;
  const filledSegments = Math.round((pct / 100) * segmentsTotal);

  return (
    <div className="min-w-0 border border-[#333333] bg-[#050505] p-3 font-mono-tech text-xs sm:p-4">
      <div className="flex flex-wrap items-center justify-between gap-2 sm:gap-3">
        <div className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-1">
          <span className="font-semibold text-white">COLLECTIVE_STORAGE://</span>
          <span className="text-white">
            {formatMB(used)} / {formatMB(quota)}
          </span>
          <span className="text-[#A3A3A3]">USED: {pct.toFixed(1)}%</span>
          <span className="text-[#A3A3A3]">AVAILABLE: {formatMB(storageStats.remaining_bytes)}</span>
        </div>

        <div className="flex min-w-0 items-center gap-2 sm:gap-3">
          <span
            className="flex min-w-0 items-center gap-1.5 break-all font-medium sm:break-normal"
            style={{ color: barColor }}
          >
            {isCritical ? (
              <OctagonAlert className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            ) : isWarning ? (
              <AlertTriangle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            ) : (
              <CheckCircle2 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            )}
            <span>SYSTEM_STATUS: {statusText}</span>
          </span>
          <button
            type="button"
            onClick={() => refreshStorageStats()}
            disabled={statsRefreshing}
            title="Refresh cloud storage telemetry"
            aria-label="Refresh cloud storage telemetry"
            className="shrink-0 border border-[#333333] p-1.5 text-[#8E8E8E] transition-colors hover:border-white hover:text-white disabled:opacity-50"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${statsRefreshing ? 'animate-spin' : ''}`} />
          </button>
        </div>
      </div>

      {/* Retro terminal segmented progress bar */}
      <div
        className="mt-3 grid gap-0.5 sm:gap-1"
        style={{ gridTemplateColumns: `repeat(${segmentsTotal}, minmax(0, 1fr))` }}
        role="progressbar"
        aria-valuenow={Math.round(pct)}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-label="Collective storage utilization"
      >
        {Array.from({ length: segmentsTotal }).map((_, i) => {
          const active = i < filledSegments;
          return (
            <div
              key={i}
              className="h-2.5 border"
              style={{
                backgroundColor: active ? barColor : '#000000',
                borderColor: active ? barColor : '#262626',
              }}
            />
          );
        })}
      </div>

      {!compact && (
        <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-[#1F1F1F] pt-2.5 text-[11px] text-[#737373] sm:gap-3">
          <div className="flex flex-wrap items-center gap-4">
            <span>STORED FILES: {storageStats.file_count}</span>
            <span>PROJECTS: {storageStats.project_count}</span>
          </div>
          <span>LAST UPDATED: {formatTimestamp(storageStats.last_updated)}</span>
        </div>
      )}
    </div>
  );
}
