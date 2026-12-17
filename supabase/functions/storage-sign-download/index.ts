import { createClient, SupabaseClient } from "https://esm.sh/@supabase/supabase-js@2.49.1";

type SessionRole = "public" | "workshop" | "contributor" | "admin";

interface SessionVersions {
  admin?: number;
  contributor?: number;
  workshops?: Record<string, number>;
  folders?: Record<string, number>;
}

interface SessionPayload {
  role: SessionRole;
  unlockedWorkshops: string[];
  unlockedFolders: string[];
  exp: number;
  iat?: number;
  versions?: SessionVersions;
}

const NATIVE_PREVIEW_EXTENSIONS = new Set([".png", ".jpg", ".jpeg", ".webp", ".gif", ".mp4", ".webm"]);

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type, x-collective-session",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

function jsonResponse(data: unknown, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

function errorResponse(message: string, status = 400) {
  return jsonResponse({ error: message }, status);
}

function getServiceClient(): SupabaseClient {
  const url = Deno.env.get("SUPABASE_URL");
  const key = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (!url || !key) {
    throw new Error("Missing SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY");
  }
  return createClient(url, key, { auth: { persistSession: false } });
}

function getSigningSecret(): string {
  const secret = Deno.env.get("SESSION_SIGNING_SECRET");
  if (!secret) throw new Error("Missing SESSION_SIGNING_SECRET");
  return secret;
}

function fromBase64Url(input: string): Uint8Array {
  const pad = input.length % 4 === 0 ? "" : "=".repeat(4 - (input.length % 4));
  const b64 = input.replace(/-/g, "+").replace(/_/g, "/") + pad;
  const bin = atob(b64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

async function verifySessionToken(token: string | null): Promise<SessionPayload | null> {
  if (!token || !token.includes(".")) return null;
  const parts = token.split(".");
  if (parts.length !== 2) return null;
  const [data, sig] = parts;
  if (!data || !sig) return null;

  const secretBytes = new TextEncoder().encode(getSigningSecret());
  const key = await crypto.subtle.importKey(
    "raw",
    secretBytes,
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["verify"],
  );
  const valid = await crypto.subtle.verify(
    "HMAC",
    key,
    fromBase64Url(sig).buffer as ArrayBuffer,
    new TextEncoder().encode(data),
  );
  if (!valid) return null;

  try {
    const parsed = JSON.parse(new TextDecoder().decode(fromBase64Url(data))) as SessionPayload;
    if (!parsed.exp || Date.now() > parsed.exp) return null;
    return parsed;
  } catch {
    return null;
  }
}

async function resolveActiveSession(
  supabase: SupabaseClient,
  rawSession: SessionPayload | null,
): Promise<SessionPayload | null> {
  if (!rawSession) return null;
  const { data: verRows, error } = await supabase.from("access_versions").select("scope_key, version");
  if (error || !Array.isArray(verRows)) return rawSession;

  const verMap = new Map<string, number>();
  for (const r of verRows) {
    verMap.set(String(r.scope_key), Number(r.version ?? 1));
  }

  let role = rawSession.role;
  const adminTokVer =
    rawSession.versions?.admin !== undefined ? Number(rawSession.versions.admin) : 1;
  const contribTokVer =
    rawSession.versions?.contributor !== undefined ? Number(rawSession.versions.contributor) : 1;

  if (role === "admin" && (verMap.get("admin") ?? 1) > adminTokVer) {
    role = "public";
  } else if (role === "contributor" && (verMap.get("contributor") ?? 1) > contribTokVer) {
    role = "public";
  }

  const unlockedWorkshops = (rawSession.unlockedWorkshops ?? []).filter((wId) => {
    const tokVer =
      rawSession.versions?.workshops?.[wId] !== undefined
        ? Number(rawSession.versions.workshops[wId])
        : 1;
    return (verMap.get(`workshop:${wId}`) ?? 0) <= tokVer;
  });
  const unlockedFolders = (rawSession.unlockedFolders ?? []).filter((fId) => {
    const tokVer =
      rawSession.versions?.folders?.[fId] !== undefined
        ? Number(rawSession.versions.folders[fId])
        : 1;
    return (verMap.get(`folder:${fId}`) ?? 0) <= tokVer;
  });

  if (role === "public" && unlockedWorkshops.length === 0 && unlockedFolders.length === 0) {
    return null;
  }

  return {
    ...rawSession,
    role: role === "public" ? "workshop" : role,
    unlockedWorkshops,
    unlockedFolders,
  };
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }
  if (req.method !== "POST") {
    return errorResponse("Method not allowed", 405);
  }

  try {
    const body = await req.json();
    const action = String(body?.action || "download");
    const supabase = getServiceClient();

    if (action === "collective_media_urls") {
      const { data: settingsRow, error: sErr } = await supabase
        .from("site_settings")
        .select("collective_info")
        .eq("id", 1)
        .maybeSingle();
      if (sErr) return errorResponse(sErr.message, 500);

      const info = (settingsRow?.collective_info ?? {}) as Record<string, unknown>;
      const activePaths = new Set<string>();
      const addIfValid = (raw: unknown) => {
        const cleaned = typeof raw === "string" ? raw.replace(/^\/+/, "").trim() : "";
        if (cleaned && !cleaned.includes("..") && (cleaned.startsWith("collective/logo/") || cleaned.startsWith("collective/members/"))) {
          activePaths.add(cleaned);
        }
      };
      addIfValid(info.logo_image_path);
      if (Array.isArray(info.members)) {
        for (const m of info.members) {
          if (m && typeof m === "object") {
            addIfValid((m as Record<string, unknown>).image_path);
          }
        }
      }

      const urls: Record<string, string> = {};
      await Promise.all(
        Array.from(activePaths).map(async (path) => {
          const { data: signed } = await supabase.storage
            .from("collective-vault")
            .createSignedUrl(path, 600);
          if (signed?.signedUrl) {
            urls[path] = signed.signedUrl;
          }
        }),
      );

      return jsonResponse({ urls, expiresInSeconds: 600 });
    }

    const fileId = String(body?.fileId || "");
    if (!fileId) return errorResponse("Missing fileId", 400);

    const rawSession = await verifySessionToken(req.headers.get("x-collective-session"));
    const session = await resolveActiveSession(supabase, rawSession);

    const [{ data: fileRow, error: fileErr }, { data: settings }] = await Promise.all([
      supabase.from("files").select("*").eq("id", fileId).eq("status", "active").single(),
      supabase
        .from("site_settings")
        .select("public_downloads_enabled, contributor_downloads_enabled")
        .eq("id", 1)
        .maybeSingle(),
    ]);

    if (fileErr || !fileRow) {
      return errorResponse("File not found", 404);
    }

    const [{ data: allFolders }, { data: allWorkshops }] = await Promise.all([
      supabase.from("folders").select("id, parent_id, is_public, workshop_id"),
      supabase.from("workshops").select("id, is_public"),
    ]);

    const folderMap = new Map((allFolders ?? []).map((f) => [f.id as string, f]));
    const workshopMap = new Map((allWorkshops ?? []).map((w) => [w.id as string, w]));

    const folder = folderMap.get(fileRow.folder_id);
    let effectivePublic = Boolean(folder) && Boolean(fileRow.is_public);
    let unlocked = session?.role === "admin" || session?.role === "contributor";

    const unlockedWorkshops = new Set(session?.unlockedWorkshops ?? []);
    const unlockedFolders = new Set(session?.unlockedFolders ?? []);

    let cursor = folder;
    const seen = new Set<string>();
    while (cursor && !seen.has(cursor.id)) {
      seen.add(cursor.id);
      if (!cursor.is_public) effectivePublic = false;
      if (cursor.workshop_id) {
        const ws = workshopMap.get(cursor.workshop_id);
        if (ws && !ws.is_public) effectivePublic = false;
      }
      if (unlockedFolders.has(cursor.id) || (cursor.workshop_id && unlockedWorkshops.has(cursor.workshop_id))) {
        unlocked = true;
      }
      cursor = cursor.parent_id ? folderMap.get(cursor.parent_id) : undefined;
    }

    if (!effectivePublic && !unlocked) {
      return errorResponse("Access code required to access this restricted file", 403);
    }

    // Download permission enforcement
    if (action === "download") {
      const publicDownloadsAllowed = settings?.public_downloads_enabled !== false;
      const contributorDownloadsAllowed = settings?.contributor_downloads_enabled !== false;

      if (!session && !publicDownloadsAllowed) {
        return errorResponse("Public downloads are currently disabled. Enter Contributor or Access code.", 403);
      }
      if (session?.role === "contributor" && !contributorDownloadsAllowed) {
        return errorResponse("Contributor downloads are currently restricted by administrator.", 403);
      }
    }

    let downloadUrl: string | null = null;
    let previewUrl: string | null = null;

    if (action === "download") {
      if (!fileRow.storage_path) {
        return errorResponse("This project uses an external link rather than a stored file.", 400);
      }
      const { data: signed, error: signErr } = await supabase.storage
        .from(fileRow.storage_bucket)
        .createSignedUrl(fileRow.storage_path, 300, { download: fileRow.file_name });
      if (signErr || !signed) {
        return errorResponse(signErr?.message || "Failed to generate temporary download URL", 500);
      }
      downloadUrl = signed.signedUrl;
      await supabase.rpc("increment_download_count", { p_file_id: fileId });
    }

    const previewTargetPath = fileRow.preview_storage_path
      ? fileRow.preview_storage_path
      : fileRow.storage_path && NATIVE_PREVIEW_EXTENSIONS.has(String(fileRow.extension || "").toLowerCase())
        ? fileRow.storage_path
        : null;

    if (previewTargetPath) {
      const { data: pSigned } = await supabase.storage
        .from(fileRow.storage_bucket)
        .createSignedUrl(previewTargetPath, 600);
      previewUrl = pSigned?.signedUrl ?? null;
    }

    return jsonResponse({
      downloadUrl,
      previewUrl,
      expiresInSeconds: action === "download" ? 300 : 600,
    });
  } catch (err) {
    return errorResponse(err instanceof Error ? err.message : "Download signing error", 500);
  }
});
