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
const ALLOWED_COLLECTIVE_IMAGE_EXTENSIONS = new Set([".png", ".jpg", ".jpeg", ".webp", ".gif"]);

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

function toBase64Url(bytes: Uint8Array): string {
  let str = "";
  for (let i = 0; i < bytes.length; i++) str += String.fromCharCode(bytes[i]);
  return btoa(str).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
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

async function signSessionToken(payload: SessionPayload): Promise<string> {
  const secretBytes = new TextEncoder().encode(getSigningSecret());
  const key = await crypto.subtle.importKey(
    "raw",
    secretBytes,
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  const data = toBase64Url(new TextEncoder().encode(JSON.stringify(payload)));
  const sig = await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(data));
  return `${data}.${toBase64Url(new Uint8Array(sig))}`;
}

async function verifyAdminVersion(supabase: SupabaseClient, session: SessionPayload): Promise<boolean> {
  const { data, error } = await supabase
    .from("access_versions")
    .select("version")
    .eq("scope_key", "admin")
    .maybeSingle();
  if (error || !data) return true;
  const dbVer = Number(data.version ?? 1);
  const tokVer = session.versions?.admin !== undefined ? Number(session.versions.admin) : 1;
  return dbVer <= tokVer;
}

async function bumpAccessVersion(supabase: SupabaseClient, scopeKey: string): Promise<number> {
  const { data, error } = await supabase.rpc("bump_access_version", { p_scope_key: scopeKey });
  if (error) {
    throw new Error(`Failed to bump access version for ${scopeKey}: ${error.message}`);
  }
  return Number(data ?? 2);
}

async function hashSecret(plain: string): Promise<string> {
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const key = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(plain),
    "PBKDF2",
    false,
    ["deriveBits"],
  );
  const derived = await crypto.subtle.deriveBits(
    { name: "PBKDF2", salt, iterations: 120000, hash: "SHA-256" },
    key,
    256,
  );
  return `pbkdf2$${toBase64Url(salt)}$${toBase64Url(new Uint8Array(derived))}`;
}

function sanitizeFileName(name: string): string {
  const base = name.split(/[/\\]/).pop() || "file";
  const cleaned = base
    .replace(/\.\./g, "")
    .replace(/[^a-zA-Z0-9._-]/g, "_")
    .replace(/^_+/, "");
  return cleaned || `upload_${Date.now()}`;
}

function sanitizeFolderName(name: string): string {
  const cleaned = name
    .trim()
    .replace(/[/\\]/g, "")
    .replace(/\.\./g, "")
    .replace(/[^a-zA-Z0-9._ -]/g, "_")
    .replace(/\s+/g, "_");
  if (!cleaned || cleaned === "." || cleaned === "..") {
    throw new Error("Invalid folder name");
  }
  return cleaned;
}

function sanitizeHttpUrl(raw: unknown): string | null {
  if (!raw) return null;
  const str = String(raw).trim();
  if (!str) return null;
  try {
    const parsed = new URL(str);
    if (parsed.protocol !== "http:" && parsed.protocol !== "https:") return null;
    return parsed.toString();
  } catch {
    return null;
  }
}

function isValidCollectiveStoragePath(raw: unknown): string | null {
  if (!raw) return null;
  const cleaned = String(raw).replace(/^\/+/, "").trim();
  if (!cleaned || cleaned.includes("..")) return null;
  if (!cleaned.startsWith("collective/logo/") && !cleaned.startsWith("collective/members/")) {
    return null;
  }
  return cleaned;
}

function collectCollectiveMediaPaths(info: Record<string, unknown> | null | undefined): Set<string> {
  const paths = new Set<string>();
  if (!info || typeof info !== "object") return paths;
  const logoPath = isValidCollectiveStoragePath(info.logo_image_path);
  if (logoPath) paths.add(logoPath);
  if (Array.isArray(info.members)) {
    for (const m of info.members) {
      if (m && typeof m === "object") {
        const mp = isValidCollectiveStoragePath((m as Record<string, unknown>).image_path);
        if (mp) paths.add(mp);
      }
    }
  }
  return paths;
}

function sumCollectiveMediaBytes(info: Record<string, unknown> | null | undefined): number {
  if (!info || typeof info !== "object") return 0;
  let total = 0;
  if (isValidCollectiveStoragePath(info.logo_image_path)) {
    total += Math.max(0, Number(info.logo_size_bytes || 0));
  }
  if (Array.isArray(info.members)) {
    for (const m of info.members) {
      if (m && typeof m === "object") {
        const rec = m as Record<string, unknown>;
        if (isValidCollectiveStoragePath(rec.image_path)) {
          total += Math.max(0, Number(rec.image_size_bytes || 0));
        }
      }
    }
  }
  return total;
}

function sanitizeLinkItems(raw: unknown, maxItems = 30): Array<{ label: string; url: string }> {
  if (!Array.isArray(raw)) return [];
  const out: Array<{ label: string; url: string }> = [];
  for (const item of raw.slice(0, maxItems)) {
    if (!item || typeof item !== "object") continue;
    const rec = item as Record<string, unknown>;
    const safeUrl = sanitizeHttpUrl(rec.url);
    if (!safeUrl) continue;
    const label = String(rec.label || "").trim().slice(0, 80) || safeUrl;
    out.push({ label, url: safeUrl });
  }
  return out;
}

function sanitizeCollectiveInfo(raw: unknown): Record<string, unknown> {
  const input = raw && typeof raw === "object" ? (raw as Record<string, unknown>) : {};
  const logoImagePath = isValidCollectiveStoragePath(input.logo_image_path);
  const logoImageUrl = sanitizeHttpUrl(input.logo_image_url);

  const members: Array<Record<string, unknown>> = [];
  if (Array.isArray(input.members)) {
    for (const item of input.members.slice(0, 100)) {
      if (!item || typeof item !== "object") continue;
      const m = item as Record<string, unknown>;
      const name = String(m.name || "").trim().slice(0, 120);
      if (!name) continue;
      const imagePath = isValidCollectiveStoragePath(m.image_path);
      const imageUrl = sanitizeHttpUrl(m.image_url);
      members.push({
        id: m.id ? String(m.id).trim().slice(0, 64) : crypto.randomUUID(),
        name,
        role: String(m.role || "").trim().slice(0, 160),
        bio: m.bio ? String(m.bio).trim().slice(0, 1200) : "",
        link: sanitizeHttpUrl(m.link) ?? "",
        social_links: sanitizeLinkItems(m.social_links, 15),
        image_path: imagePath,
        image_size_bytes: imagePath ? Math.max(0, Number(m.image_size_bytes || 0)) : 0,
        image_url: imageUrl,
      });
    }
  }

  const exhibitions: Array<Record<string, unknown>> = [];
  if (Array.isArray(input.exhibitions)) {
    for (const item of input.exhibitions.slice(0, 100)) {
      if (!item || typeof item !== "object") continue;
      const ex = item as Record<string, unknown>;
      const title = String(ex.title || "").trim().slice(0, 180);
      if (!title) continue;
      exhibitions.push({
        year: String(ex.year || "").trim().slice(0, 32),
        title,
        venue: String(ex.venue || "").trim().slice(0, 180),
        url: sanitizeHttpUrl(ex.url) ?? "",
      });
    }
  }

  const collaborations: string[] = [];
  if (Array.isArray(input.collaborations)) {
    for (const item of input.collaborations.slice(0, 100)) {
      const text = String(item || "").trim().slice(0, 240);
      if (text) collaborations.push(text);
    }
  }

  const projects: Array<Record<string, unknown>> = [];
  if (Array.isArray(input.projects)) {
    for (const item of input.projects.slice(0, 100)) {
      if (!item || typeof item !== "object") continue;
      const pr = item as Record<string, unknown>;
      const title = String(pr.title || "").trim().slice(0, 180);
      if (!title) continue;
      projects.push({
        title,
        year: String(pr.year || "").trim().slice(0, 32),
        description: String(pr.description || "").trim().slice(0, 1000),
        url: sanitizeHttpUrl(pr.url) ?? "",
      });
    }
  }

  const residencies: Array<Record<string, unknown>> = [];
  if (Array.isArray(input.residencies)) {
    for (const item of input.residencies.slice(0, 100)) {
      if (!item || typeof item !== "object") continue;
      const rs = item as Record<string, unknown>;
      const institution = String(rs.institution || "").trim().slice(0, 180);
      if (!institution) continue;
      residencies.push({
        year: String(rs.year || "").trim().slice(0, 32),
        institution,
        location: String(rs.location || "").trim().slice(0, 160),
        description: String(rs.description || "").trim().slice(0, 1000),
        url: sanitizeHttpUrl(rs.url) ?? "",
      });
    }
  }

  return {
    statement: String(input.statement || "").trim().slice(0, 3000),
    secondary_description: String(input.secondary_description || "").trim().slice(0, 3000),
    logo_image_path: logoImagePath,
    logo_size_bytes: logoImagePath ? Math.max(0, Number(input.logo_size_bytes || 0)) : 0,
    logo_image_url: logoImageUrl,
    members,
    collaborations,
    exhibitions,
    projects,
    residencies,
    contact_email: String(input.contact_email || "").trim().slice(0, 160),
    social_links: sanitizeLinkItems(input.social_links, 30),
    external_links: sanitizeLinkItems(input.external_links, 30),
  };
}

function collectDescendantFolderIds(
  rootId: string,
  allFolders: { id: string; parent_id: string | null }[],
): string[] {
  const result = new Set<string>([rootId]);
  let added = true;
  while (added) {
    added = false;
    for (const f of allFolders) {
      if (f.parent_id && result.has(f.parent_id) && !result.has(f.id)) {
        result.add(f.id);
        added = true;
      }
    }
  }
  return Array.from(result);
}

async function removeAndVerifyStorageObjects(
  supabase: SupabaseClient,
  bucket: string,
  rawPaths: (string | null | undefined)[],
): Promise<{ ok: true; removedPaths: string[] } | { ok: false; error: string }> {
  const paths = Array.from(
    new Set(
      rawPaths
        .map((p) => String(p || "").replace(/^\/+/, "").trim())
        .filter(Boolean),
    ),
  );
  if (paths.length === 0) return { ok: true, removedPaths: [] };

  const { error: storageErr } = await supabase.storage.from(bucket).remove(paths);
  if (storageErr) {
    return { ok: false, error: `Storage deletion failed: ${storageErr.message}` };
  }

  // Verify no target objects remain in the bucket to prevent orphaned files
  for (const path of paths) {
    const parts = path.split("/");
    const objName = parts.pop() || "";
    const prefix = parts.join("/");
    if (!objName) continue;

    const { data: listed, error: listErr } = await supabase.storage
      .from(bucket)
      .list(prefix, { limit: 100, search: objName });

    if (listErr) {
      return { ok: false, error: `Storage verification failed: ${listErr.message}` };
    }

    if (listed?.some((item) => item.name === objName)) {
      const { error: retryErr } = await supabase.storage.from(bucket).remove([path]);
      if (retryErr) {
        return { ok: false, error: `Storage deletion failed for ${path}: ${retryErr.message}` };
      }
      const { data: recheck, error: recheckErr } = await supabase.storage
        .from(bucket)
        .list(prefix, { limit: 100, search: objName });
      if (recheckErr || recheck?.some((item) => item.name === objName)) {
        return {
          ok: false,
          error: recheckErr
            ? `Storage verification failed: ${recheckErr.message}`
            : `Storage object remained in bucket after deletion: ${path}`,
        };
      }
    }
  }

  return { ok: true, removedPaths: paths };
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
    if (!session || session.role !== "admin") {
      return errorResponse("Administrator session required", 401);
    }

    const supabase = getServiceClient();
    const stillValid = await verifyAdminVersion(supabase, session);
    if (!stillValid) {
      return errorResponse("Administrator session invalidated after password change. Please sign in again.", 401);
    }

    const body = await req.json();
    const op = String(body?.op || "");

    // ---- FOLDERS ----
    if (op === "create_folder") {
      const parentId = body?.parentId ? String(body.parentId) : null;
      const name = sanitizeFolderName(String(body?.name || ""));
      const isPublic = body?.isPublic !== false;

      let parentPath = "";
      let inheritedWorkshopId: string | null = null;
      if (parentId) {
        const { data: parent, error: pErr } = await supabase
          .from("folders")
          .select("path, workshop_id")
          .eq("id", parentId)
          .single();
        if (pErr || !parent) return errorResponse("Parent folder not found", 404);
        parentPath = parent.path;
        inheritedWorkshopId = parent.workshop_id ?? null;
      }

      const workshopId = body?.workshopId ? String(body.workshopId) : inheritedWorkshopId;
      const path = `${parentPath}/${name}`;
      const { data, error } = await supabase
        .from("folders")
        .insert({ parent_id: parentId, workshop_id: workshopId, name, path, is_public: isPublic })
        .select("*")
        .single();
      if (error || !data) return errorResponse(error?.message || "Failed to create folder", 400);

      const accessCode = body?.accessCode ? String(body.accessCode).trim() : "";
      if (accessCode) {
        const codeHash = await hashSecret(accessCode);
        const { error: codeErr } = await supabase
          .from("folder_access_codes")
          .upsert({ folder_id: data.id, code_hash: codeHash, updated_at: new Date().toISOString() });
        if (codeErr) return errorResponse(codeErr.message, 500);
        await bumpAccessVersion(supabase, `folder:${data.id}`);
      }
      return jsonResponse({ folder: data });
    }

    if (op === "rename_folder") {
      const folderId = String(body?.folderId || "");
      const newName = sanitizeFolderName(String(body?.name || ""));
      const { data: existing } = await supabase.from("folders").select("*").eq("id", folderId).single();
      if (!existing) return errorResponse("Folder not found", 404);

      const parts = existing.path.split("/");
      parts[parts.length - 1] = newName;
      const newPath = parts.join("/");

      const { error: upErr } = await supabase
        .from("folders")
        .update({ name: newName, path: newPath, updated_at: new Date().toISOString() })
        .eq("id", folderId);
      if (upErr) return errorResponse(upErr.message, 400);

      const { data: allFolders } = await supabase.from("folders").select("id, parent_id, path");
      const descendantIds = collectDescendantFolderIds(folderId, allFolders ?? []).filter((id) => id !== folderId);
      for (const dId of descendantIds) {
        const dRow = (allFolders ?? []).find((f) => f.id === dId);
        if (dRow && dRow.path.startsWith(existing.path + "/")) {
          await supabase
            .from("folders")
            .update({ path: newPath + dRow.path.slice(existing.path.length), updated_at: new Date().toISOString() })
            .eq("id", dId);
        }
      }
      return jsonResponse({ ok: true });
    }

    if (op === "update_folder_visibility") {
      const folderId = String(body?.folderId || "");
      if (!folderId) return errorResponse("folderId required", 400);

      if (body?.isPublic !== undefined) {
        const isPublic = Boolean(body.isPublic);
        const { error: fErr } = await supabase
          .from("folders")
          .update({ is_public: isPublic, updated_at: new Date().toISOString() })
          .eq("id", folderId);
        if (fErr) return errorResponse(fErr.message, 400);

        const { data: allFolders } = await supabase.from("folders").select("id, parent_id");
        const impactedIds = collectDescendantFolderIds(folderId, allFolders ?? []);
        for (const id of impactedIds) {
          await bumpAccessVersion(supabase, `folder:${id}`);
        }
      }

      const accessCode = body?.accessCode ? String(body.accessCode).trim() : "";
      if (accessCode) {
        const codeHash = await hashSecret(accessCode);
        const { error: cErr } = await supabase
          .from("folder_access_codes")
          .upsert({ folder_id: folderId, code_hash: codeHash, updated_at: new Date().toISOString() });
        if (cErr) return errorResponse(cErr.message, 500);
        await bumpAccessVersion(supabase, `folder:${folderId}`);
      } else if (body?.clearAccessCode === true) {
        await supabase.from("folder_access_codes").delete().eq("folder_id", folderId);
        await bumpAccessVersion(supabase, `folder:${folderId}`);
      }

      return jsonResponse({ ok: true });
    }

    if (op === "set_folder_access_code") {
      const folderId = String(body?.folderId || "");
      if (!folderId) return errorResponse("folderId required", 400);
      const accessCode = body?.accessCode ? String(body.accessCode).trim() : "";
      if (body?.clearAccessCode === true) {
        const { error: delErr } = await supabase.from("folder_access_codes").delete().eq("folder_id", folderId);
        if (delErr) return errorResponse(delErr.message, 500);
        await bumpAccessVersion(supabase, `folder:${folderId}`);
        return jsonResponse({ ok: true, hasCode: false });
      }
      if (!accessCode) {
        return errorResponse("Access code cannot be empty", 400);
      }
      const codeHash = await hashSecret(accessCode);
      const { error: cErr } = await supabase
        .from("folder_access_codes")
        .upsert({ folder_id: folderId, code_hash: codeHash, updated_at: new Date().toISOString() });
      if (cErr) return errorResponse(cErr.message, 500);
      await bumpAccessVersion(supabase, `folder:${folderId}`);
      return jsonResponse({ ok: true, hasCode: true });
    }

    if (op === "delete_folder") {
      const folderId = String(body?.folderId || "");
      const requireEmpty = Boolean(body?.requireEmpty);
      const { data: folder } = await supabase.from("folders").select("id, path").eq("id", folderId).single();
      if (!folder) return errorResponse("Folder not found", 404);

      const { data: allFolders } = await supabase.from("folders").select("id, parent_id");
      const folderIds = collectDescendantFolderIds(folderId, allFolders ?? []);

      if (requireEmpty) {
        const hasChildren = folderIds.length > 1;
        const { count: fileCount } = await supabase
          .from("files")
          .select("*", { count: "exact", head: true })
          .eq("folder_id", folderId);
        if (hasChildren || (fileCount ?? 0) > 0) {
          return errorResponse("Folder is not empty. Delete nested files and subfolders first.", 400);
        }
      }

      if (folderIds.length > 0) {
        const { data: filesToRemove } = await supabase
          .from("files")
          .select("storage_bucket, storage_path, preview_storage_path")
          .in("folder_id", folderIds);

        const pathsByBucket = new Map<string, string[]>();
        for (const f of filesToRemove ?? []) {
          const bucket = f.storage_bucket || "collective-vault";
          const list = pathsByBucket.get(bucket) ?? [];
          if (f.storage_path) list.push(f.storage_path);
          if (f.preview_storage_path) list.push(f.preview_storage_path);
          pathsByBucket.set(bucket, list);
        }

        for (const [bucket, paths] of pathsByBucket.entries()) {
          const storageRes = await removeAndVerifyStorageObjects(supabase, bucket, paths);
          if (!storageRes.ok) {
            return errorResponse(storageRes.error, 500);
          }
        }
      }

      const { error: delErr } = await supabase.from("folders").delete().eq("id", folderId);
      if (delErr) return errorResponse(delErr.message, 400);
      for (const id of folderIds) {
        await bumpAccessVersion(supabase, `folder:${id}`);
      }
      const { data: stats } = await supabase.rpc("get_storage_stats");
      return jsonResponse({ ok: true, stats });
    }

    // ---- FILES & PREVIEWS ----
    if (op === "move_file") {
      const fileId = String(body?.fileId || "");
      const targetFolderId = String(body?.targetFolderId || "");
      const { data: folder } = await supabase.from("folders").select("id, is_public").eq("id", targetFolderId).single();
      if (!folder) return errorResponse("Target folder not found", 404);
      const { error: mErr } = await supabase
        .from("files")
        .update({ folder_id: targetFolderId, is_public: folder.is_public, updated_at: new Date().toISOString() })
        .eq("id", fileId);
      if (mErr) return errorResponse(mErr.message, 400);
      return jsonResponse({ ok: true });
    }

    if (op === "update_file") {
      const fileId = String(body?.fileId || "");
      if (!fileId) return errorResponse("fileId required", 400);
      const updates: Record<string, unknown> = { updated_at: new Date().toISOString() };
      if (body?.title !== undefined) {
        const cleanTitle = String(body.title).trim().slice(0, 140);
        if (!cleanTitle) return errorResponse("File title cannot be empty", 400);
        updates.title = cleanTitle;
      }
      if (body?.description !== undefined) {
        updates.description = String(body.description).trim().slice(0, 1200);
      }
      if (body?.contributorName !== undefined) {
        updates.contributor_name = body.contributorName ? String(body.contributorName).trim().slice(0, 80) : null;
      }
      if (body?.isPublic !== undefined) {
        updates.is_public = Boolean(body.isPublic);
      }
      if (body?.externalUrl !== undefined) {
        const rawUrl = body.externalUrl === null ? "" : String(body.externalUrl).trim();
        if (!rawUrl) {
          const { data: existingRow } = await supabase
            .from("files")
            .select("storage_path")
            .eq("id", fileId)
            .single();
          if (!existingRow?.storage_path) {
            return errorResponse(
              "Cannot remove external link from a link-only entry. Provide a valid URL or delete the entry.",
              400,
            );
          }
          updates.external_url = null;
        } else {
          if (rawUrl.length > 2048) {
            return errorResponse("External URL is too long", 400);
          }
          const safeUrl = sanitizeHttpUrl(rawUrl);
          if (!safeUrl) {
            return errorResponse("External link must be a valid http:// or https:// URL", 400);
          }
          updates.external_url = safeUrl;
        }
      }
      const { data: updated, error: uErr } = await supabase
        .from("files")
        .update(updates)
        .eq("id", fileId)
        .select("*")
        .single();
      if (uErr) return errorResponse(uErr.message, 400);
      return jsonResponse({ ok: true, file: updated });
    }

    if (op === "delete_file") {
      const fileId = String(body?.fileId || "").trim();
      if (!fileId) return errorResponse("Missing fileId", 400);

      const { data: fileRow, error: fetchErr } = await supabase
        .from("files")
        .select("id, storage_bucket, storage_path, preview_storage_path")
        .eq("id", fileId)
        .single();
      if (fetchErr || !fileRow) {
        return errorResponse(fetchErr?.message || "File record not found", 404);
      }

      const bucket = fileRow.storage_bucket || "collective-vault";
      const storageRes = await removeAndVerifyStorageObjects(supabase, bucket, [
        fileRow.storage_path,
        fileRow.preview_storage_path,
      ]);
      if (!storageRes.ok) {
        return errorResponse(storageRes.error, 500);
      }

      const { data: deletedRows, error: delErr } = await supabase
        .from("files")
        .delete()
        .eq("id", fileId)
        .select("id");
      if (delErr) {
        return errorResponse(`Database deletion failed: ${delErr.message}`, 500);
      }
      if (!deletedRows || deletedRows.length === 0) {
        return errorResponse("Database deletion failed: file row was not removed", 500);
      }

      const { data: stats, error: statsErr } = await supabase.rpc("get_storage_stats");
      if (statsErr) {
        return errorResponse(`Storage stats refresh failed: ${statsErr.message}`, 500);
      }
      return jsonResponse({
        ok: true,
        deletedFileId: fileId,
        deletedPaths: storageRes.removedPaths,
        stats,
      });
    }

    if (op === "sign_preview_upload") {
      const fileId = String(body?.fileId || "");
      const rawPreviewName = String(body?.previewFileName || "");
      const previewSize = Number(body?.previewSize || 0);
      if (!fileId || !rawPreviewName || previewSize <= 0) {
        return errorResponse("Invalid preview upload metadata", 400);
      }

      const safePreviewName = sanitizeFileName(rawPreviewName);
      const pExtIdx = safePreviewName.lastIndexOf(".");
      const pExt = pExtIdx >= 0 ? safePreviewName.slice(pExtIdx).toLowerCase() : "";
      if (!ALLOWED_PREVIEW_EXTENSIONS.has(pExt)) {
        return errorResponse("Preview media must be PNG, JPG, WEBP, GIF, MP4, or WebM", 400);
      }

      const { data: settings } = await supabase
        .from("site_settings")
        .select("max_file_size_bytes")
        .eq("id", 1)
        .single();

      const maxBytes = settings?.max_file_size_bytes ?? 31457280;
      if (previewSize > maxBytes) {
        return errorResponse(
          `Preview media exceeds maximum file size limit (${Math.round(maxBytes / (1024 * 1024))} MB)`,
          400,
        );
      }

      const { data: fileRow, error: fErr } = await supabase
        .from("files")
        .select("*")
        .eq("id", fileId)
        .single();
      if (fErr || !fileRow) return errorResponse("File record not found", 404);

      const deltaBytes = Math.max(0, previewSize - Number(fileRow.preview_size_bytes || 0));
      let quotaData: unknown = null;
      if (deltaBytes > 0) {
        const { data: qData, error: qErr } = await supabase.rpc("reserve_upload_quota", {
          p_bytes: deltaBytes,
          p_file_id: fileId,
        });
        if (qErr) {
          const isFull = qErr.message.includes("STORAGE_QUOTA_EXCEEDED");
          return errorResponse(
            isFull ? "Storage quota reached. Preview rejected by server." : qErr.message,
            isFull ? 507 : 500,
          );
        }
        quotaData = qData;
      }

      const previewStoragePath = `previews/${fileRow.folder_id}/${fileRow.id}/${Date.now()}_${safePreviewName}`;
      const { data: previewUpload, error: signErr } = await supabase.storage
        .from(fileRow.storage_bucket || "collective-vault")
        .createSignedUploadUrl(previewStoragePath);

      if (signErr || !previewUpload) {
        await supabase.from("quota_reservations").delete().eq("file_id", fileId);
        return errorResponse(signErr?.message || "Failed to create signed preview upload URL", 500);
      }

      return jsonResponse({ previewUpload, previewStoragePath, quota: quotaData });
    }

    if (op === "complete_preview_upload") {
      const fileId = String(body?.fileId || "");
      const previewStoragePath = String(body?.previewStoragePath || "");
      const previewMimeType = body?.previewMimeType ? String(body.previewMimeType) : null;
      const fallbackSize = Number(body?.previewSize || 0);
      const aborted = Boolean(body?.aborted);

      if (!fileId) return errorResponse("fileId required", 400);

      const { data: fileRow, error: fErr } = await supabase
        .from("files")
        .select("*")
        .eq("id", fileId)
        .single();
      if (fErr || !fileRow) return errorResponse("File record not found", 404);

      const bucket = fileRow.storage_bucket || "collective-vault";

      if (aborted) {
        if (previewStoragePath) {
          await supabase.storage.from(bucket).remove([previewStoragePath]);
        }
        await supabase.from("quota_reservations").delete().eq("file_id", fileId);
        const { data: stats } = await supabase.rpc("get_storage_stats");
        return jsonResponse({ aborted: true, stats });
      }

      if (!previewStoragePath) return errorResponse("previewStoragePath required", 400);

      const prefix = previewStoragePath.split("/").slice(0, -1).join("/");
      const objName = previewStoragePath.split("/").pop();
      const { data: objects, error: listErr } = await supabase.storage.from(bucket).list(prefix);
      const uploadedObj = !listErr && objects ? objects.find((o) => o.name === objName) : undefined;
      if (!uploadedObj) {
        await supabase.from("quota_reservations").delete().eq("file_id", fileId);
        return errorResponse("Uploaded preview object not found in storage bucket", 400);
      }

      const realPreviewSize = Number(uploadedObj.metadata?.size ?? fallbackSize);

      if (fileRow.preview_storage_path && fileRow.preview_storage_path !== previewStoragePath) {
        const { error: rmErr } = await supabase.storage.from(bucket).remove([fileRow.preview_storage_path]);
        if (rmErr) {
          return errorResponse(`Failed to remove previous preview from storage: ${rmErr.message}`, 500);
        }
      }

      const { data: updatedFile, error: upErr } = await supabase
        .from("files")
        .update({
          preview_storage_path: previewStoragePath,
          preview_mime_type: previewMimeType,
          preview_size_bytes: realPreviewSize,
          updated_at: new Date().toISOString(),
        })
        .eq("id", fileId)
        .select("*")
        .single();

      if (upErr) return errorResponse(upErr.message, 500);

      await supabase.from("quota_reservations").delete().eq("file_id", fileId);
      const { data: stats } = await supabase.rpc("get_storage_stats");
      return jsonResponse({ ok: true, file: updatedFile, stats });
    }

    if (op === "remove_file_preview") {
      const fileId = String(body?.fileId || "");
      if (!fileId) return errorResponse("fileId required", 400);

      const { data: fileRow, error: fErr } = await supabase
        .from("files")
        .select("*")
        .eq("id", fileId)
        .single();
      if (fErr || !fileRow) return errorResponse("File record not found", 404);

      if (fileRow.preview_storage_path) {
        const storageRes = await removeAndVerifyStorageObjects(
          supabase,
          fileRow.storage_bucket || "collective-vault",
          [fileRow.preview_storage_path],
        );
        if (!storageRes.ok) {
          return errorResponse(storageRes.error, 500);
        }
      }

      const { data: updatedFile, error: upErr } = await supabase
        .from("files")
        .update({
          preview_storage_path: null,
          preview_mime_type: null,
          preview_size_bytes: 0,
          updated_at: new Date().toISOString(),
        })
        .eq("id", fileId)
        .select("*")
        .single();
      if (upErr) return errorResponse(upErr.message, 500);

      const { data: stats } = await supabase.rpc("get_storage_stats");
      return jsonResponse({ ok: true, file: updatedFile, stats });
    }

    // ---- WORKSHOPS ----
    if (op === "create_workshop") {
      const title = String(body?.title || "").trim();
      const workshopDate = String(body?.workshopDate || "").trim();
      const description = String(body?.description || "").trim();
      const isPublic = body?.isPublic !== false;
      const coverImageUrl = sanitizeHttpUrl(body?.coverImageUrl);
      const customFolders = Array.isArray(body?.folders) && body.folders.length > 0
        ? body.folders.map((n: string) => sanitizeFolderName(String(n)))
        : [
            "01_COURSE_MATERIALS",
            "02_TOUCHDESIGNER",
            "03_RESOLUME",
            "04_PARTICIPANT_PROJECTS",
            "05_TEXTURES_AND_RESOURCES",
            "06_EXPERIMENTS",
            "07_DOCUMENTATION",
          ];
      if (!title) return errorResponse("Workshop title required", 400);

      const slugBase = title
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/^-|-$/g, "") || "workshop";
      const slug = `${slugBase}-${Date.now().toString(36).slice(-4)}`;

      const { data: workshopsRoot } = await supabase.from("folders").select("id").eq("path", "/WORKSHOPS").maybeSingle();

      const { data: ws, error: wsErr } = await supabase
        .from("workshops")
        .insert({
          slug,
          title,
          workshop_date: workshopDate || new Date().toISOString().slice(0, 7),
          description,
          cover_image_url: coverImageUrl,
          is_public: isPublic,
        })
        .select("*")
        .single();
      if (wsErr || !ws) return errorResponse(wsErr?.message || "Failed to create workshop", 400);

      const rootName = sanitizeFolderName(title.toUpperCase());
      const rootPath = `/WORKSHOPS/${slug}`;
      const { data: wsRoot } = await supabase
        .from("folders")
        .insert({
          parent_id: workshopsRoot?.id ?? null,
          workshop_id: ws.id,
          name: rootName,
          path: rootPath,
          is_public: isPublic,
        })
        .select("*")
        .single();

      if (wsRoot) {
        await supabase.from("workshops").update({ root_folder_id: wsRoot.id }).eq("id", ws.id);
        for (let i = 0; i < customFolders.length; i++) {
          const fname = customFolders[i];
          await supabase.from("folders").insert({
            parent_id: wsRoot.id,
            workshop_id: ws.id,
            name: fname,
            path: `${rootPath}/${fname}`,
            is_public: isPublic,
            sort_order: i + 1,
          });
        }
      }

      const accessCode = body?.accessCode ? String(body.accessCode).trim() : "";
      if (accessCode) {
        const codeHash = await hashSecret(accessCode);
        await supabase
          .from("workshop_access_codes")
          .upsert({ workshop_id: ws.id, code_hash: codeHash, updated_at: new Date().toISOString() });
        await bumpAccessVersion(supabase, `workshop:${ws.id}`);
      }
      return jsonResponse({ workshop: ws });
    }

    if (op === "update_workshop") {
      const workshopId = String(body?.workshopId || "");
      if (!workshopId) return errorResponse("workshopId required", 400);

      const updates: Record<string, unknown> = { updated_at: new Date().toISOString() };
      if (body?.title !== undefined) {
        const t = String(body.title).trim();
        if (!t) return errorResponse("Workshop title cannot be empty", 400);
        updates.title = t;
      }
      if (body?.workshopDate !== undefined) updates.workshop_date = String(body.workshopDate).trim();
      if (body?.description !== undefined) updates.description = String(body.description).trim();
      if (body?.coverImageUrl !== undefined) updates.cover_image_url = sanitizeHttpUrl(body.coverImageUrl);
      if (body?.isPublic !== undefined) updates.is_public = Boolean(body.isPublic);

      const { data: updatedWs, error: wsErr } = await supabase
        .from("workshops")
        .update(updates)
        .eq("id", workshopId)
        .select("*")
        .single();
      if (wsErr) return errorResponse(wsErr.message, 400);

      if (body?.isPublic !== undefined) {
        const nextPublic = Boolean(body.isPublic);
        const { data: wsFolders } = await supabase
          .from("folders")
          .select("id")
          .eq("workshop_id", workshopId);
        const allWsFolderIds = (wsFolders ?? []).map((f) => f.id as string);

        let folderIdsToUpdate = allWsFolderIds;
        if (nextPublic && allWsFolderIds.length > 0) {
          // Keep subfolders that have their own dedicated folder access code private unless it's the workshop root
          const { data: codedFolders } = await supabase
            .from("folder_access_codes")
            .select("folder_id")
            .in("folder_id", allWsFolderIds);
          const codedSet = new Set(
            (codedFolders ?? [])
              .map((r) => r.folder_id as string)
              .filter((id) => id !== updatedWs?.root_folder_id),
          );
          folderIdsToUpdate = allWsFolderIds.filter((id) => !codedSet.has(id));
        }

        if (folderIdsToUpdate.length > 0) {
          await supabase
            .from("folders")
            .update({ is_public: nextPublic, updated_at: new Date().toISOString() })
            .in("id", folderIdsToUpdate);
          await supabase
            .from("files")
            .update({ is_public: nextPublic, updated_at: new Date().toISOString() })
            .in("folder_id", folderIdsToUpdate);
          for (const fId of folderIdsToUpdate) {
            await bumpAccessVersion(supabase, `folder:${fId}`);
          }
        }
        await bumpAccessVersion(supabase, `workshop:${workshopId}`);
      }

      const accessCode = body?.accessCode ? String(body.accessCode).trim() : "";
      if (accessCode) {
        const codeHash = await hashSecret(accessCode);
        const { error: codeErr } = await supabase
          .from("workshop_access_codes")
          .upsert({ workshop_id: workshopId, code_hash: codeHash, updated_at: new Date().toISOString() });
        if (codeErr) return errorResponse(codeErr.message, 500);
        await bumpAccessVersion(supabase, `workshop:${workshopId}`);
      } else if (body?.clearAccessCode === true) {
        const { error: delCodeErr } = await supabase
          .from("workshop_access_codes")
          .delete()
          .eq("workshop_id", workshopId);
        if (delCodeErr) return errorResponse(delCodeErr.message, 500);
        await bumpAccessVersion(supabase, `workshop:${workshopId}`);
      }

      return jsonResponse({ ok: true, workshop: updatedWs });
    }

    if (op === "delete_workshop") {
      const workshopId = String(body?.workshopId || "");
      const { data: wsFolders } = await supabase.from("folders").select("id").eq("workshop_id", workshopId);
      const ids = (wsFolders ?? []).map((f) => f.id);
      if (ids.length > 0) {
        const { data: filesToRemove } = await supabase
          .from("files")
          .select("storage_bucket, storage_path, preview_storage_path")
          .in("folder_id", ids);
        const paths = (filesToRemove ?? [])
          .flatMap((f) => [f.storage_path, f.preview_storage_path])
          .filter(Boolean) as string[];
        const storageRes = await removeAndVerifyStorageObjects(supabase, "collective-vault", paths);
        if (!storageRes.ok) {
          return errorResponse(storageRes.error, 500);
        }
      }
      const { error: delErr } = await supabase.from("workshops").delete().eq("id", workshopId);
      if (delErr) return errorResponse(delErr.message, 400);
      await bumpAccessVersion(supabase, `workshop:${workshopId}`);
      const { data: stats } = await supabase.rpc("get_storage_stats");
      return jsonResponse({ ok: true, stats });
    }

    // ---- NET ART LINKS ----
    if (op === "upsert_net_art") {
      const safeExternal = sanitizeHttpUrl(body?.externalUrl);
      if (!safeExternal) return errorResponse("Valid http/https externalUrl required", 400);
      const payload = {
        id: body?.id || undefined,
        title: String(body?.title || "").trim(),
        artist_name: String(body?.artistName || "").trim(),
        description: String(body?.description || "").trim(),
        external_url: safeExternal,
        thumbnail_url: sanitizeHttpUrl(body?.thumbnailUrl),
        category: String(body?.category || "Net Art").trim(),
        tags: Array.isArray(body?.tags) ? body.tags.map((t: unknown) => String(t).trim()).filter(Boolean) : [],
      };
      const { data, error } = await supabase.from("net_art_links").upsert(payload).select("*").single();
      if (error) return errorResponse(error.message, 400);
      return jsonResponse({ link: data });
    }

    if (op === "delete_net_art") {
      const { error } = await supabase.from("net_art_links").delete().eq("id", String(body?.id || ""));
      if (error) return errorResponse(error.message, 400);
      return jsonResponse({ ok: true });
    }

    // ---- LAB PROJECTS ----
    if (op === "upsert_lab_project") {
      const projectType = String(body?.projectType || "html");
      const allowedTypes = new Set(["html", "glsl", "webgl", "visualizer", "external"]);
      if (!allowedTypes.has(projectType)) return errorResponse("Invalid lab project type", 400);
      const externalUrl = projectType === "external" ? sanitizeHttpUrl(body?.externalUrl) : null;
      if (projectType === "external" && !externalUrl) {
        return errorResponse("Valid http/https externalUrl required for external project", 400);
      }

      const payload = {
        id: body?.id || undefined,
        title: String(body?.title || "").trim(),
        creator_name: body?.creatorName ? String(body.creatorName).trim() : null,
        description: String(body?.description || "").trim(),
        project_type: projectType,
        source_code: body?.sourceCode ?? null,
        external_url: externalUrl,
        is_public: body?.isPublic !== false,
      };
      const { data, error } = await supabase.from("lab_projects").upsert(payload).select("*").single();
      if (error) return errorResponse(error.message, 400);
      return jsonResponse({ project: data });
    }

    if (op === "delete_lab_project") {
      const { error } = await supabase.from("lab_projects").delete().eq("id", String(body?.id || ""));
      if (error) return errorResponse(error.message, 400);
      return jsonResponse({ ok: true });
    }

    // ---- COLLECTIVE MEDIA (PRIVATE STORAGE) ----
    if (op === "sign_collective_media_upload") {
      const scope = String(body?.scope || "member");
      if (scope !== "logo" && scope !== "member") {
        return errorResponse("Invalid collective media scope", 400);
      }
      const rawFileName = String(body?.fileName || "");
      const fileSize = Number(body?.fileSize || 0);
      const memberIdRaw = String(body?.memberId || crypto.randomUUID());
      const replacingPath = isValidCollectiveStoragePath(body?.replacingPath);

      if (!rawFileName || fileSize <= 0) {
        return errorResponse("Invalid collective image metadata", 400);
      }

      const safeFileName = sanitizeFileName(rawFileName);
      const extIdx = safeFileName.lastIndexOf(".");
      const ext = extIdx >= 0 ? safeFileName.slice(extIdx).toLowerCase() : "";
      if (!ALLOWED_COLLECTIVE_IMAGE_EXTENSIONS.has(ext)) {
        return errorResponse("Collective images must be PNG, JPG, WEBP, or GIF", 400);
      }

      const { data: settingsRow } = await supabase
        .from("site_settings")
        .select("max_file_size_bytes, storage_quota_bytes, collective_info")
        .eq("id", 1)
        .single();

      const maxBytes = Number(settingsRow?.max_file_size_bytes ?? 31457280);
      const quotaBytes = Number(settingsRow?.storage_quota_bytes ?? 1073741824);
      if (fileSize > maxBytes) {
        return errorResponse(
          `Image exceeds maximum file size limit (${Math.round(maxBytes / (1024 * 1024))} MB)`,
          400,
        );
      }

      await supabase.from("quota_reservations").delete().lt("expires_at", new Date().toISOString());

      const [{ data: activeFiles }, { data: activeRes }] = await Promise.all([
        supabase.from("files").select("size_bytes, preview_size_bytes").eq("status", "active"),
        supabase.from("quota_reservations").select("reserved_bytes"),
      ]);

      const filesUsed = (activeFiles ?? []).reduce(
        (acc, f) => acc + Number(f.size_bytes || 0) + Number(f.preview_size_bytes || 0),
        0,
      );
      const reservedUsed = (activeRes ?? []).reduce(
        (acc, r) => acc + Number(r.reserved_bytes || 0),
        0,
      );
      const infoObj = (settingsRow?.collective_info ?? {}) as Record<string, unknown>;
      const collectiveUsed = sumCollectiveMediaBytes(infoObj);

      let replacedBytes = 0;
      if (replacingPath) {
        if (infoObj.logo_image_path === replacingPath) {
          replacedBytes = Math.max(0, Number(infoObj.logo_size_bytes || 0));
        } else if (Array.isArray(infoObj.members)) {
          const found = infoObj.members.find(
            (m) => m && typeof m === "object" && (m as Record<string, unknown>).image_path === replacingPath,
          ) as Record<string, unknown> | undefined;
          if (found) replacedBytes = Math.max(0, Number(found.image_size_bytes || 0));
        }
      }

      const deltaBytes = Math.max(0, fileSize - replacedBytes);
      if (filesUsed + collectiveUsed + reservedUsed + deltaBytes > quotaBytes) {
        return errorResponse("Storage quota reached. Image rejected by server.", 507);
      }

      let reservationId: string | null = null;
      if (deltaBytes > 0) {
        const { data: resRow, error: resErr } = await supabase
          .from("quota_reservations")
          .insert({
            file_id: null,
            reserved_bytes: deltaBytes,
            expires_at: new Date(Date.now() + 15 * 60 * 1000).toISOString(),
          })
          .select("id")
          .single();
        if (resErr) return errorResponse(resErr.message, 500);
        reservationId = resRow?.id ?? null;
      }

      const safeMemberKey = sanitizeFolderName(memberIdRaw).slice(0, 64);
      const storagePath =
        scope === "logo"
          ? `collective/logo/${Date.now()}_${safeFileName}`
          : `collective/members/${safeMemberKey}/${Date.now()}_${safeFileName}`;

      const { data: signedUpload, error: signErr } = await supabase.storage
        .from("collective-vault")
        .createSignedUploadUrl(storagePath);

      if (signErr || !signedUpload) {
        if (reservationId) {
          await supabase.from("quota_reservations").delete().eq("id", reservationId);
        }
        return errorResponse(signErr?.message || "Failed to create signed upload URL", 500);
      }

      return jsonResponse({ signedUpload, storagePath, reservationId });
    }

    if (op === "complete_collective_media_upload") {
      const storagePath = isValidCollectiveStoragePath(body?.storagePath);
      const reservationId = body?.reservationId ? String(body.reservationId) : null;
      const fallbackSize = Number(body?.fileSize || 0);
      const aborted = Boolean(body?.aborted);

      if (reservationId) {
        await supabase.from("quota_reservations").delete().eq("id", reservationId);
      }

      if (aborted) {
        if (storagePath) {
          await supabase.storage.from("collective-vault").remove([storagePath]);
        }
        return jsonResponse({ aborted: true });
      }

      if (!storagePath) {
        return errorResponse("Invalid collective storagePath", 400);
      }

      const prefix = storagePath.split("/").slice(0, -1).join("/");
      const objName = storagePath.split("/").pop();
      const { data: objects, error: listErr } = await supabase.storage
        .from("collective-vault")
        .list(prefix, { limit: 100, search: objName });
      const uploadedObj = !listErr && objects ? objects.find((o) => o.name === objName) : undefined;
      if (!uploadedObj) {
        return errorResponse("Uploaded collective image not found in storage bucket", 400);
      }

      const realSize = Number(uploadedObj.metadata?.size ?? fallbackSize);
      return jsonResponse({ ok: true, storagePath, sizeBytes: realSize });
    }

    // ---- SITE SETTINGS & PERMISSIONS ----
    if (op === "update_site_settings") {
      const { data: existingSettings } = await supabase
        .from("site_settings")
        .select("collective_info")
        .eq("id", 1)
        .maybeSingle();

      const updates: Record<string, unknown> = { updated_at: new Date().toISOString() };
      if (body?.collective_name !== undefined) updates.collective_name = String(body.collective_name).trim().slice(0, 140);
      if (body?.collective_tagline !== undefined) updates.collective_tagline = String(body.collective_tagline).trim().slice(0, 240);
      if (body?.collective_description !== undefined) updates.collective_description = String(body.collective_description).trim().slice(0, 2000);
      if (body?.accent_color !== undefined) updates.accent_color = String(body.accent_color).trim().slice(0, 32);
      if (body?.footer_text !== undefined) updates.footer_text = String(body.footer_text).trim().slice(0, 240);
      if (body?.logo_ascii !== undefined) updates.logo_ascii = String(body.logo_ascii).slice(0, 1000);
      if (body?.max_file_size_bytes !== undefined) {
        const mb = Number(body.max_file_size_bytes);
        updates.max_file_size_bytes = Math.min(52428800, Math.max(1048576, Math.round(mb)));
      }
      if (body?.storage_quota_bytes !== undefined) {
        const qb = Number(body.storage_quota_bytes);
        updates.storage_quota_bytes = Math.max(10485760, Math.round(qb));
      }
      if (Array.isArray(body?.allowed_extensions)) updates.allowed_extensions = body.allowed_extensions;

      let removedCollectivePaths: string[] = [];
      if (body?.collective_info !== undefined) {
        const sanitizedInfo = sanitizeCollectiveInfo(body.collective_info);
        const oldPaths = collectCollectiveMediaPaths(
          existingSettings?.collective_info as Record<string, unknown> | undefined,
        );
        const newPaths = collectCollectiveMediaPaths(sanitizedInfo);
        removedCollectivePaths = Array.from(oldPaths).filter((p) => !newPaths.has(p));
        updates.collective_info = sanitizedInfo;
      }

      if (body?.uploads_enabled !== undefined) updates.uploads_enabled = Boolean(body.uploads_enabled);
      if (body?.contributor_uploads_enabled !== undefined) {
        updates.contributor_uploads_enabled = Boolean(body.contributor_uploads_enabled);
      }
      if (body?.public_downloads_enabled !== undefined) {
        updates.public_downloads_enabled = Boolean(body.public_downloads_enabled);
      }
      if (body?.contributor_downloads_enabled !== undefined) {
        updates.contributor_downloads_enabled = Boolean(body.contributor_downloads_enabled);
      }

      const { data, error } = await supabase
        .from("site_settings")
        .update(updates)
        .eq("id", 1)
        .select("*")
        .single();
      if (error) return errorResponse(error.message, 400);

      if (removedCollectivePaths.length > 0) {
        await removeAndVerifyStorageObjects(supabase, "collective-vault", removedCollectivePaths);
      }

      const { data: stats } = await supabase.rpc("get_storage_stats");
      return jsonResponse({ settings: data, stats });
    }

    if (op === "update_access_codes") {
      const contributorCode = body?.contributorCode ? String(body.contributorCode).trim() : "";
      const adminPassword = body?.adminPassword ? String(body.adminPassword).trim() : "";
      if (!contributorCode && !adminPassword) {
        return errorResponse("Provide a new contributor code or administrator password", 400);
      }

      let contributorInvalidated = false;
      let adminInvalidated = false;
      let refreshedToken: string | null = null;
      let refreshedSession: SessionPayload | null = null;

      if (contributorCode) {
        const hash = await hashSecret(contributorCode);
        const { error: cErr } = await supabase.from("access_secrets").upsert({
          key: "contributor_code",
          secret_hash: hash,
          updated_at: new Date().toISOString(),
        });
        if (cErr) return errorResponse(cErr.message, 500);
        await bumpAccessVersion(supabase, "contributor");
        contributorInvalidated = true;
      }

      if (adminPassword) {
        const hash = await hashSecret(adminPassword);
        const { error: aErr } = await supabase.from("access_secrets").upsert({
          key: "admin_password",
          secret_hash: hash,
          updated_at: new Date().toISOString(),
        });
        if (aErr) return errorResponse(aErr.message, 500);
        const nextAdminVer = await bumpAccessVersion(supabase, "admin");
        adminInvalidated = true;

        // Re-issue a fresh token for the current administrator so other admin sessions are invalidated without locking out the acting admin
        refreshedSession = {
          ...session,
          iat: Date.now(),
          exp: Date.now() + 4 * 60 * 60 * 1000,
          versions: {
            ...(session.versions ?? {}),
            admin: nextAdminVer,
          },
        };
        refreshedToken = await signSessionToken(refreshedSession);
      }

      return jsonResponse({
        ok: true,
        contributorInvalidated,
        adminInvalidated,
        refreshedToken,
        refreshedSession,
      });
    }

    return errorResponse("Unknown admin operation", 400);
  } catch (err) {
    return errorResponse(err instanceof Error ? err.message : "Admin operation failed", 500);
  }
});
