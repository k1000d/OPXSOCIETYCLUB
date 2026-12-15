import { createClient, SupabaseClient } from '@supabase/supabase-js';

const supabaseUrl = (import.meta.env.VITE_SUPABASE_URL as string | undefined)?.trim() || '';
const supabaseAnonKey = (import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined)?.trim() || '';

export const isSupabaseConfigured = Boolean(
  supabaseUrl &&
    supabaseAnonKey &&
    supabaseUrl.startsWith('https://') &&
    !supabaseUrl.includes('YOUR_PROJECT_REF'),
);

export const supabase: SupabaseClient | null = isSupabaseConfigured
  ? createClient(supabaseUrl, supabaseAnonKey, {
      auth: {
        persistSession: false,
        autoRefreshToken: false,
      },
    })
  : null;

export function getEdgeFunctionUrl(functionName: string): string {
  if (!supabaseUrl) return '';
  return `${supabaseUrl.replace(/\/$/, '')}/functions/v1/${functionName}`;
}

export function getAnonKey(): string {
  return supabaseAnonKey;
}

export interface DiagnosticCheck {
  id: string;
  label: string;
  status: 'ok' | 'missing' | 'error';
  detail: string;
}

export async function runSupabaseDiagnostics(
  sessionToken: string | null,
  sessionRole: string,
): Promise<DiagnosticCheck[]> {
  if (!sessionToken || sessionRole !== 'admin') {
    return [
      {
        id: 'admin-auth',
        label: 'Administrator Authorization',
        status: 'error',
        detail: 'Administrator session required to run system diagnostics.',
      },
    ];
  }

  const checks: DiagnosticCheck[] = [];

  const hasValidUrl =
    Boolean(supabaseUrl) &&
    supabaseUrl.startsWith('https://') &&
    !supabaseUrl.includes('YOUR_PROJECT_REF');

  checks.push({
    id: 'env-url',
    label: 'Backend Endpoint Configuration',
    status: hasValidUrl ? 'ok' : 'missing',
    detail: hasValidUrl ? 'Configured (TLS endpoint active).' : 'Backend URL is not configured.',
  });

  checks.push({
    id: 'env-key',
    label: 'Public Client Configuration',
    status: supabaseAnonKey ? 'ok' : 'missing',
    detail: supabaseAnonKey ? 'Configured.' : 'Public client credential is not configured.',
  });

  if (!supabase) {
    checks.push(
      {
        id: 'admin-auth',
        label: 'Server-Side Administrator Verification',
        status: 'missing',
        detail: 'Skipped — backend connection not configured.',
      },
      {
        id: 'db-schema',
        label: 'Database Schema & RPCs (site_settings, get_storage_stats)',
        status: 'missing',
        detail: 'Skipped — backend connection not configured.',
      },
      {
        id: 'db-seed',
        label: 'Seeded Directories (ARCHIVE & Workshops)',
        status: 'missing',
        detail: 'Skipped — backend connection not configured.',
      },
      {
        id: 'edge-functions',
        label: 'Edge Functions (6 required)',
        status: 'missing',
        detail: 'Skipped — backend connection not configured.',
      },
    );
    return checks;
  }

  // Enforce administrator authorization server-side before executing privileged diagnostic probes
  try {
    const verifyRes = await fetch(getEdgeFunctionUrl('auth-session'), {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        apikey: supabaseAnonKey,
        Authorization: `Bearer ${supabaseAnonKey}`,
        'x-collective-session': sessionToken,
      },
      body: JSON.stringify({ action: 'verify_session' }),
    });
    const verifyPayload = (await verifyRes.json().catch(() => ({}))) as {
      session?: { role?: string } | null;
      invalidated?: boolean;
      error?: string;
    };

    if (
      !verifyRes.ok ||
      verifyPayload.invalidated ||
      !verifyPayload.session ||
      verifyPayload.session.role !== 'admin'
    ) {
      window.dispatchEvent(new CustomEvent('collective-session-invalidated'));
      return [
        {
          id: 'admin-auth',
          label: 'Server-Side Administrator Verification',
          status: 'error',
          detail:
            verifyPayload.error ||
            'Administrator authorization rejected by server. Please sign in again.',
        },
      ];
    }

    checks.push({
      id: 'admin-auth',
      label: 'Server-Side Administrator Verification',
      status: 'ok',
      detail: 'Authenticated ADMIN session verified by server.',
    });
  } catch (err) {
    return [
      {
        id: 'admin-auth',
        label: 'Server-Side Administrator Verification',
        status: 'error',
        detail: err instanceof Error ? err.message : 'Failed to verify administrator session.',
      },
    ];
  }

  // Probe privileged browse-protected Edge Function with verified admin token
  try {
    const browseRes = await fetch(getEdgeFunctionUrl('browse-protected'), {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        apikey: supabaseAnonKey,
        Authorization: `Bearer ${supabaseAnonKey}`,
        'x-collective-session': sessionToken,
      },
      body: JSON.stringify({}),
    });
    const browsePayload = (await browseRes.json().catch(() => ({}))) as {
      workshops?: unknown[];
      folders?: unknown[];
      files?: unknown[];
      error?: string;
    };
    if (browseRes.status === 401) {
      window.dispatchEvent(new CustomEvent('collective-session-invalidated'));
    }
    checks.push({
      id: 'privileged-browse',
      label: 'Privileged Vault Read (browse-protected)',
      status: browseRes.ok ? 'ok' : 'error',
      detail: browseRes.ok
        ? `Verified (${browsePayload.workshops?.length ?? 0} workshops, ${browsePayload.folders?.length ?? 0} folders, ${browsePayload.files?.length ?? 0} files).`
        : browsePayload.error || `Rejected with HTTP ${browseRes.status}.`,
    });
  } catch (err) {
    checks.push({
      id: 'privileged-browse',
      label: 'Privileged Vault Read (browse-protected)',
      status: 'error',
      detail: err instanceof Error ? err.message : 'Privileged browse check failed.',
    });
  }

  // Probe database schema + get_storage_stats RPC
  try {
    const [{ error: settingsErr }, { data: stats, error: statsErr }] = await Promise.all([
      supabase.from('site_settings').select('id, collective_name, storage_quota_bytes').eq('id', 1).maybeSingle(),
      supabase.rpc('get_storage_stats'),
    ]);

    if (settingsErr || statsErr) {
      checks.push({
        id: 'db-schema',
        label: 'Database Schema & RPCs (site_settings, get_storage_stats)',
        status: 'error',
        detail: settingsErr?.message || statsErr?.message || 'Required database schema/RPC unavailable.',
      });
    } else {
      checks.push({
        id: 'db-schema',
        label: 'Database Schema & RPCs (site_settings, get_storage_stats)',
        status: 'ok',
        detail: `Connected. Quota: ${Math.round(((stats as { quota_bytes?: number })?.quota_bytes ?? 0) / (1024 * 1024))} MB, Files: ${(stats as { file_count?: number })?.file_count ?? 0}.`,
      });
    }
  } catch (err) {
    checks.push({
      id: 'db-schema',
      label: 'Database Schema & RPCs',
      status: 'error',
      detail: err instanceof Error ? err.message : 'Database probe failed.',
    });
  }

  // Probe seed directories
  try {
    const [{ data: folders }, { data: ws }] = await Promise.all([
      supabase.from('folders').select('id').limit(10),
      supabase.from('workshops').select('slug').eq('slug', 'arte-digital-touchdesigner-resolume').maybeSingle(),
    ]);
    checks.push({
      id: 'db-seed',
      label: 'Seeded Directories (ARCHIVE & Workshops)',
      status: folders && folders.length > 0 && ws ? 'ok' : 'error',
      detail:
        folders && folders.length > 0 && ws
          ? `Verified ${folders.length}+ seeded folders and initial workshop.`
          : 'Seed data missing.',
    });
  } catch (err) {
    checks.push({
      id: 'db-seed',
      label: 'Seeded Directories',
      status: 'error',
      detail: err instanceof Error ? err.message : 'Seed check failed.',
    });
  }

  // Probe Edge Functions reachability (OPTIONS check)
  const edgeNames = [
    'auth-session',
    'admin-manage',
    'browse-protected',
    'storage-sign-upload',
    'storage-complete-upload',
    'storage-sign-download',
  ];

  const reachable: string[] = [];
  const missing: string[] = [];

  await Promise.all(
    edgeNames.map(async (fn) => {
      try {
        const res = await fetch(getEdgeFunctionUrl(fn), {
          method: 'OPTIONS',
          headers: {
            apikey: supabaseAnonKey,
          },
        });
        if (res.ok || res.status === 204) {
          reachable.push(fn);
        } else {
          missing.push(`${fn} (${res.status})`);
        }
      } catch {
        missing.push(`${fn} (unreachable)`);
      }
    }),
  );

  checks.push({
    id: 'edge-functions',
    label: 'Edge Functions (6 required)',
    status: missing.length === 0 ? 'ok' : 'error',
    detail:
      missing.length === 0
        ? `All 6 Edge Functions reachable (${reachable.join(', ')}).`
        : `Deployed: ${reachable.length}/6. Missing or blocked: ${missing.join(', ')}.`,
  });

  // Probe restricted stubs & access helpers RPC
  try {
    const { error: stubErr } = await supabase.rpc('get_restricted_access_stubs');
    checks.push({
      id: 'db-permissions',
      label: 'Permissions & Restricted Stubs RPC',
      status: stubErr ? 'error' : 'ok',
      detail: stubErr
        ? stubErr.message
        : 'Permissions & restricted access stubs verified.',
    });
  } catch (err) {
    checks.push({
      id: 'db-permissions',
      label: 'Permissions & Restricted Stubs RPC',
      status: 'error',
      detail: err instanceof Error ? err.message : 'Permissions check failed.',
    });
  }

  return checks;
}
