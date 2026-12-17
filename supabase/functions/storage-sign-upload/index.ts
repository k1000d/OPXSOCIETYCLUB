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

const ALLOWED_PREVIEW_EXTENSIONS = new Set([".mp4", ".webm", ".gif", ".png", ".jpg", ".jpeg", ".webp"]);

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

async function isRoleSessionStillValid(supabase: SupabaseClient, session: SessionPayload): Promise<boolean> {
  const scopeKey = session.role === "admin" ? "admin" : session.role === "contributor" ? "contributor" : null;
  if (!scopeKey) return false;
  const { data, error } = await supabase
    .from("access_versions")
    .select("version")
    .eq("scope_key", scopeKey)
    .maybeSingle();
  if (error || !data) return true;
  const dbVer = Number(data.version ?? 1);
  const rawTokVer = scopeKey === "admin" ? session.versions?.admin : session.versions?.contributor;
  const tokVer = rawTokVer !== undefined ? Number(rawTokVer) : 1;
  return dbVer <= tokVer;
}

function sanitizeFileName(name: string): string {
  const base = name.split(/[/\\]/).pop() || "file";
  const cleaned = base
    .replace(/\.\./g, "")
    .replace(/[^a-zA-Z0-9._-]/g, "_")
    .replace(/^_+/, "");
  return cleaned || `upload_${Date.now()}`;
}

function sanitizeHttpUrl(raw: unknown): string | null {
  if (!raw) return null;
  const str = String(raw).trim();
  if (!str || str.length > 2048) return null;
  try {
    const parsed = new URL(str);
    if (parsed.protocol !== "http:" && parsed.protocol !== "https:") return null;
    return parsed.toString();
  } catch {
    return null;
  }
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }
  if (req.method !== "POST") {
    return errorResponse("Method not allowed", 405);
  }

  try {
    const session = await verifySessionToken(req.headers.get("x-collective-session"));
    if (!session || (session.role !== "contributor" && session.role !== "admin")) {
      return errorResponse("Contributor or Administrator access required to upload files", 401);
    }

    const supabase = getServiceClient();
    const validVersion = await isRoleSessionStillValid(supabase, session);
    if (!validVersion) {
      return errorResponse("Session invalidated because access credentials changed. Sign in again.", 401);
    }

    const { data: settings, error: settingsErr } = await supabase
      .from("site_settings")
      .select(
        "max_file_size_bytes, storage_quota_bytes, allowed_extensions, uploads_enabled, contributor_uploads_enabled",
      )
      .eq("id", 1)
      .single();

    if (settingsErr || !settings) {
      return errorResponse("Failed to load platform limits", 500);
    }

    if (settings.uploads_enabled === false) {
      return errorResponse("Uploads are currently disabled by administrator.", 403);
    }

    if (session.role === "contributor" && settings.contributor_uploads_enabled === false) {
      return errorResponse("Contributor uploads are currently restricted to administrators.", 403);
    }

    const body = await req.json();
    const folderId = String(body?.folderId || "");
    const rawFileName = String(body?.fileName || "").trim();
    const fileSize = Number(body?.fileSize || 0);
    const mimeType = String(body?.mimeType || "application/octet-stream");
    const rawTitle = String(body?.title || "").trim();
    const description = String(body?.description || "").trim();
    const contributorName = body?.contributorName ? String(body.contributorName).trim().slice(0, 80) : null;

    const rawExternalInput = body?.externalUrl !== undefined && body?.externalUrl !== null
      ? String(body.externalUrl).trim()
      : "";
    let validExternalUrl: string | null = null;
    if (rawExternalInput) {
      validExternalUrl = sanitizeHttpUrl(rawExternalInput);
      if (!validExternalUrl) {
        return errorResponse("Invalid external link. Only valid http:// and https:// URLs are permitted.", 400);
      }
    }

    const previewFileName = body?.previewFileName ? String(body.previewFileName) : null;
    const previewSize = Number(body?.previewSize || 0);
    const previewMimeType = body?.previewMimeType ? String(body.previewMimeType) : null;

    const isExternalOnly = !rawFileName && fileSize === 0 && Boolean(validExternalUrl);

    if (!folderId) {
      return errorResponse("Destination folder is required", 400);
    }
    if (!isExternalOnly && (!rawFileName || fileSize <= 0)) {
      return errorResponse("Select a local file or enter a valid external link", 400);
    }

    const { data: folder, error: folderErr } = await supabase
      .from("folders")
      .select("id, path, is_public, workshop_id")
      .eq("id", folderId)
      .single();

    if (folderErr || !folder) {
      return errorResponse("Destination folder not found", 404);
    }

    const { data: isPubEffective } = await supabase.rpc("is_folder_effectively_public", {
      p_folder_id: folder.id,
    });

    if (isExternalOnly && validExternalUrl) {
      const parsed = new URL(validExternalUrl);
      const urlSummary = `${parsed.hostname}${parsed.pathname && parsed.pathname !== "/" ? parsed.pathname : ""}`.slice(0, 120);
      const cleanTitle = (rawTitle || urlSummary).slice(0, 140);
      const safeLinkName = sanitizeFileName(rawTitle || parsed.hostname).slice(0, 120);
      const fileId = crypto.randomUUID();

      const { data: insertedFile, error: insertErr } = await supabase
        .from("files")
        .insert({
          id: fileId,
          folder_id: folder.id,
          title: cleanTitle,
          description: description.slice(0, 1200),
          contributor_name: contributorName,
          file_name: safeLinkName,
          extension: ".link",
          mime_type: "text/uri-list",
          size_bytes: 0,
          storage_provider: "external",
          storage_bucket: "external",
          storage_path: null,
          preview_storage_path: null,
          preview_mime_type: null,
          preview_size_bytes: 0,
          external_url: validExternalUrl,
          is_public: isPubEffective ?? folder.is_public,
          status: "active",
        })
        .select("*")
        .single();

      if (insertErr || !insertedFile) {
        return errorResponse(`Failed to save external link entry: ${insertErr?.message || "Unknown error"}`, 500);
      }

      const { data: stats } = await supabase.rpc("get_storage_stats");
      return jsonResponse({
        fileId,
        externalOnly: true,
        file: insertedFile,
        stats,
      });
    }

    const title = rawTitle || rawFileName;
    const safeFileName = sanitizeFileName(rawFileName);
    const extIdx = safeFileName.lastIndexOf(".");
    const extension = extIdx >= 0 ? safeFileName.slice(extIdx).toLowerCase() : "";

    if (!extension || !settings.allowed_extensions.includes(extension)) {
      return errorResponse(`File extension "${extension || "none"}" is not permitted`, 400);
    }

    if (fileSize > settings.max_file_size_bytes) {
      return errorResponse(
        `File exceeds maximum size limit (${Math.round(settings.max_file_size_bytes / (1024 * 1024))} MB)`,
        400,
      );
    }

    let safePreviewName: string | null = null;
    if (previewFileName && previewSize > 0) {
      safePreviewName = sanitizeFileName(previewFileName);
      const pExtIdx = safePreviewName.lastIndexOf(".");
      const pExt = pExtIdx >= 0 ? safePreviewName.slice(pExtIdx).toLowerCase() : "";
      if (!ALLOWED_PREVIEW_EXTENSIONS.has(pExt)) {
        return errorResponse(`Preview extension "${pExt}" must be mp4, webm, gif, png, jpg, jpeg, or webp`, 400);
      }
      if (previewSize > settings.max_file_size_bytes) {
        return errorResponse("Preview media exceeds maximum file size limit", 400);
      }
    }

    const fileId = crypto.randomUUID();
    const storagePath = `folders/${folder.id}/${fileId}/${safeFileName}`;
    const previewStoragePath = safePreviewName
      ? `previews/${folder.id}/${fileId}/${safePreviewName}`
      : null;

    const { error: insertErr } = await supabase.from("files").insert({
      id: fileId,
      folder_id: folder.id,
      title: title.slice(0, 140),
      description: description.slice(0, 1200),
      contributor_name: contributorName,
      file_name: safeFileName,
      extension,
      mime_type: mimeType,
      size_bytes: fileSize,
      storage_provider: "supabase",
      storage_bucket: "collective-vault",
      storage_path: storagePath,
      preview_storage_path: previewStoragePath,
      preview_mime_type: previewMimeType,
      preview_size_bytes: previewStoragePath ? previewSize : 0,
      external_url: validExternalUrl,
      is_public: isPubEffective ?? folder.is_public,
      status: "pending",
    });

    if (insertErr) {
      return errorResponse(`Failed to initialize file record: ${insertErr.message}`, 500);
    }

    const totalBytes = fileSize + (previewStoragePath ? previewSize : 0);
    const { data: quotaData, error: quotaErr } = await supabase.rpc("reserve_upload_quota", {
      p_bytes: totalBytes,
      p_file_id: fileId,
    });

    if (quotaErr) {
      await supabase.from("files").delete().eq("id", fileId);
      const isFull = quotaErr.message.includes("STORAGE_QUOTA_EXCEEDED");
      return errorResponse(
        isFull ? "Storage quota reached. Upload rejected by server." : quotaErr.message,
        isFull ? 507 : 500,
      );
    }

    const { data: mainUpload, error: mainSignErr } = await supabase.storage
      .from("collective-vault")
      .createSignedUploadUrl(storagePath);

    if (mainSignErr || !mainUpload) {
      await supabase.from("files").delete().eq("id", fileId);
      return errorResponse(mainSignErr?.message || "Failed to create signed upload URL", 500);
    }

    let previewUpload: { signedUrl: string; token: string; path: string } | null = null;
    if (previewStoragePath) {
      const { data: pUpload, error: pErr } = await supabase.storage
        .from("collective-vault")
        .createSignedUploadUrl(previewStoragePath);
      if (pErr || !pUpload) {
        await supabase.from("files").delete().eq("id", fileId);
        return errorResponse(pErr?.message || "Failed to create preview signed upload URL", 500);
      }
      previewUpload = pUpload;
    }

    return jsonResponse({
      fileId,
      reservationId: quotaData.reservation_id,
      mainUpload,
      previewUpload,
      quota: quotaData,
    });
  } catch (err) {
    return errorResponse(err instanceof Error ? err.message : "Upload signing error", 500);
  }
});
